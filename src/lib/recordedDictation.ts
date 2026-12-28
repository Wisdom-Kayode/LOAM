import { takeSpeechModel } from './speechModel'

const sampleRate = 16000
type Feedback = {
  listening(): void
  progress(message: string): void
  finished(text: string, problem?: string): void
}

async function decode(clip: Blob) {
  const decoder = new OfflineAudioContext(1, 1, sampleRate)
  const input = await decoder.decodeAudioData(await clip.arrayBuffer())
  const output = new OfflineAudioContext(1, Math.max(1, Math.ceil(input.duration * sampleRate)), sampleRate)
  const source = output.createBufferSource()
  source.buffer = input
  source.connect(output.destination)
  source.start()
  return (await output.startRendering()).getChannelData(0)
}

function prepareWhisper() {
  const worker = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' })
  let failed = false
  let onFailure: (() => void) | undefined
  function fail() { failed = true; onFailure?.() }
  worker.onerror = fail
  worker.onmessageerror = fail
  worker.onmessage = ({ data }) => { if (data.type === 'failed') fail() }
  worker.postMessage({ type: 'prepare' })
  return {
    close() { fail(); worker.terminate() },
    transcribe(samples: Float32Array) {
      if (failed) return Promise.reject(new Error('Whisper unavailable'))
      return new Promise<string>((resolve, reject) => {
        function finish(text?: string) {
          window.clearTimeout(timer)
          onFailure = undefined
          if (text === undefined) reject(new Error('Whisper did not finish'))
          else resolve(text)
        }
        const timer = window.setTimeout(() => finish(), 120000)
        onFailure = () => finish()
        worker.onmessage = ({ data }) => {
          if (data.type === 'failed') fail()
          if (data.type === 'result') finish(data.text)
        }
        const copy = samples.slice()
        worker.postMessage({ type: 'transcribe', samples: copy }, [copy.buffer])
      })
    },
  }
}

async function transcribeWithVosk(samples: Float32Array, signal: AbortSignal) {
  const engine = await takeSpeechModel()
  try {
    signal.throwIfAborted()
    const listener = new engine.KaldiRecognizer(sampleRate)
    return await new Promise<string>((resolve, reject) => {
      const parts: string[] = []
      let offset = 0
      let finalizing = false
      const timer = window.setTimeout(fail, 120000)
      function cleanup() {
        window.clearTimeout(timer)
        signal.removeEventListener('abort', fail)
      }
      function fail() { cleanup(); reject(new Error('Vosk did not finish')) }
      function feed() {
        if (offset >= samples.length) {
          finalizing = true
          listener.retrieveFinalResult()
          return
        }
        const next = Math.min(offset + 4096, samples.length)
        listener.acceptWaveformFloat(samples.slice(offset, next), sampleRate)
        offset = next
      }
      signal.addEventListener('abort', fail, { once: true })
      engine.on('error', fail)
      listener.on('error', fail)
      listener.on('partialresult', () => { if (!finalizing) feed() })
      listener.on('result', message => {
        if (message.event !== 'result') return
        if (message.result.text.trim()) parts.push(message.result.text.trim())
        if (finalizing) { cleanup(); resolve(parts.join(' ')) }
        else feed()
      })
      feed()
    })
  } finally { engine.terminate() }
}

export function recordedDictation(feedback: Feedback, unavailable: () => void) {
  const controller = new AbortController()
  let mic: MediaStream | undefined
  let recorder: MediaRecorder | undefined
  let whisper: ReturnType<typeof prepareWhisper> | undefined
  let stopping = false
  let interrupted = false
  let stopTimer: number | undefined
  const chunks: Blob[] = []

  function release() {
    whisper?.close()
    whisper = undefined
    mic?.getTracks().forEach(track => track.stop())
    window.clearTimeout(stopTimer)
  }
  function finish(text: string, problem?: string) {
    if (controller.signal.aborted) return
    controller.abort()
    release()
    feedback.finished(text, problem)
  }

  async function transcribe() {
    window.clearTimeout(stopTimer)
    mic?.getTracks().forEach(track => track.stop())
    if (controller.signal.aborted) return
    if (!chunks.length) {
      finish('', interrupted ? 'The microphone disconnected. Try dictating again.' : 'No audio was captured. Try speaking after Listening appears.')
      return
    }
    feedback.progress('Transcribing on this device…')
    try {
      const samples = await decode(new Blob(chunks, { type: recorder?.mimeType || chunks[0].type }))
      chunks.length = 0
      controller.signal.throwIfAborted()
      let text = ''
      try {
        text = await whisper?.transcribe(samples) ?? ''
      } catch { /* The same recording is available to the fallback. */ }
      whisper?.close()
      whisper = undefined
      controller.signal.throwIfAborted()
      if (!text) {
        feedback.progress('Using offline dictation…')
        text = await transcribeWithVosk(samples, controller.signal)
      }
      finish(text, interrupted ? 'The microphone disconnected. Any recognized words are in Notes.'
        : text ? undefined : 'No words were recognized. Please try again.')
    } catch {
      finish('', 'Could not transcribe this audio. Check your connection or try a shorter dictation.')
    }
  }

  function stop() {
    if (stopping || controller.signal.aborted) return
    stopping = true
    if (recorder && recorder.state !== 'inactive') {
      feedback.progress('Finishing the recording…')
      try {
        recorder.stop()
        stopTimer = window.setTimeout(() => finish('', 'The browser did not finish the recording. Please try again.'), 8000)
      } catch { finish('', 'The browser could not finish the recording. Please try again.') }
    } else if (!recorder) {
      controller.abort()
      release()
      feedback.finished('')
    }
  }

  async function start() {
    try {
      const input = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 }, video: false })
      if (controller.signal.aborted) { input.getTracks().forEach(track => track.stop()); return }
      mic = input
      recorder = new MediaRecorder(input)
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      recorder.onstop = () => void transcribe()
      recorder.onerror = () => { interrupted = true; stop() }
      input.getAudioTracks().forEach(track => { track.onended = () => { interrupted = true; stop() } })
      recorder.start(1000)
      feedback.listening()
      try { whisper = prepareWhisper() } catch { /* Vosk can handle this recording. */ }
    } catch (error) {
      if (controller.signal.aborted) return
      release()
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        feedback.finished('', 'Allow microphone access in your browser settings, then try again.')
      } else unavailable()
    }
  }
  void start()
  return {
    stop,
    cancel() {
      controller.abort()
      try { if (recorder && recorder.state !== 'inactive') recorder.stop() }
      catch { /* Release the microphone even if the browser already tore down the recorder. */ }
      chunks.length = 0
      release()
    },
  }
}
