import './dictationPreview.css'
import { takeSpeechModel } from './lib/speechModel'

const record = document.querySelector<HTMLButtonElement>('#record')!
const stop = document.querySelector<HTMLButtonElement>('#stop')!
const file = document.querySelector<HTMLInputElement>('#file')!
const whisperRun = document.querySelector<HTMLButtonElement>('#whisper-run')!
const voskRun = document.querySelector<HTMLButtonElement>('#vosk-run')!
const status = document.querySelector<HTMLElement>('#status')!
const error = document.querySelector<HTMLElement>('#error')!
const whisper = document.querySelector<HTMLElement>('#whisper')!
const vosk = document.querySelector<HTMLElement>('#vosk')!
const sampleRate = 16000

let busy = false
let recorder: MediaRecorder | undefined
let mic: MediaStream | undefined
let audio: Float32Array | undefined
let worker: Worker | undefined

function controls() {
  record.disabled = file.disabled = busy || Boolean(recorder)
  stop.disabled = recorder?.state !== 'recording'
  whisperRun.disabled = voskRun.disabled = busy || Boolean(recorder) || !audio
}

function setError(message = '') {
  error.textContent = message
  error.hidden = !message
}

async function decode(clip: Blob) {
  const decoder = new OfflineAudioContext(1, 1, sampleRate)
  const input = await decoder.decodeAudioData(await clip.arrayBuffer())
  const target = new OfflineAudioContext(1, Math.max(1, Math.ceil(input.duration * sampleRate)), sampleRate)
  const source = target.createBufferSource()
  source.buffer = input
  source.connect(target.destination)
  source.start()
  return (await target.startRendering()).getChannelData(0)
}

function runWhisper(input: Float32Array) {
  status.textContent = 'Preparing Whisper Base. The first run downloads model files.'
  const engine = worker ??= new Worker(import.meta.env.BASE_URL + 'whisper-preview-worker.js', { type: 'module' })
  return new Promise<string>((resolve, reject) => {
    const timeout = window.setTimeout(fail, 240000)
    function cleanup() {
      window.clearTimeout(timeout)
      engine.onmessage = engine.onerror = null
    }
    function fail() {
      cleanup()
      engine.terminate()
      worker = undefined
      reject(new Error('Whisper failed'))
    }
    engine.onerror = fail
    engine.onmessage = ({ data }) => {
      if (data.type === 'download') status.textContent = 'Downloading Whisper Base for on-device use…'
      if (data.type === 'processing') status.textContent = 'Transcribing on this device…'
      if (data.type === 'error') fail()
      if (data.type === 'result') { cleanup(); resolve(data.text) }
    }
    const copy = input.slice()
    engine.postMessage(copy, [copy.buffer])
  })
}

async function runVosk(input: Float32Array) {
  status.textContent = 'Preparing Vosk Small and transcribing on this device…'
  const engine = await takeSpeechModel()
  try {
    const listener = new engine.KaldiRecognizer(sampleRate)
    return await new Promise<string>((resolve, reject) => {
      const timeout = window.setTimeout(fail, 120000)
      const parts: string[] = []
      let offset = 0
      let finalizing = false
      function fail() { window.clearTimeout(timeout); reject(new Error('Vosk failed')) }
      function feed() {
        if (offset >= input.length) {
          finalizing = true
          listener.retrieveFinalResult()
        } else {
          const next = Math.min(offset + 4096, input.length)
          listener.acceptWaveformFloat(input.slice(offset, next), sampleRate)
          offset = next
        }
      }
      listener.on('error', fail)
      engine.on('error', fail)
      listener.on('partialresult', () => { if (!finalizing) feed() })
      listener.on('result', message => {
        if (message.event !== 'result') return
        if (message.result.text.trim()) parts.push(message.result.text.trim())
        if (finalizing) { window.clearTimeout(timeout); resolve(parts.join(' ')) }
        else feed()
      })
      feed()
    })
  } finally { engine.terminate() }
}

async function transcribe(model: 'Whisper' | 'Vosk') {
  if (!audio || busy || recorder) return
  busy = true
  controls()
  setError()
  const output = model === 'Whisper' ? whisper : vosk
  output.textContent = ''
  try {
    const result = await (model === 'Whisper' ? runWhisper(audio) : runVosk(audio))
    output.textContent = result || 'No speech recognized.'
    status.textContent = 'Transcript ready. You can run the other model on the same clip.'
  } catch {
    setError(model + ' couldn’t finish on this device. Reconnect for any unfinished model downloads, then retry with the same clip.')
    status.textContent = 'Audio is ready to try again.'
  } finally { busy = false; controls() }
}

async function useClip(clip: Blob, autoRun = false) {
  busy = true
  controls()
  setError()
  audio = undefined
  whisper.textContent = vosk.textContent = ''
  status.textContent = 'Reading your clip on this device…'
  try {
    audio = await decode(clip)
    status.textContent = 'Clip ready · ' + (audio.length / sampleRate).toFixed(1) + ' seconds'
  } catch {
    setError('This audio couldn’t be opened. Try recording again or choose a WAV, M4A, or MP3 file.')
    status.textContent = 'Ready to record.'
  } finally { busy = false; controls() }
  if (audio && autoRun) void transcribe('Whisper')
}

record.onclick = async () => {
  if (busy || recorder) return
  busy = true
  controls()
  setError()
  status.textContent = 'Opening the microphone…'
  try {
    mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 }, video: false })
    const current = recorder = new MediaRecorder(mic)
    const chunks: Blob[] = []
    current.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
    let failed = false
    current.onerror = () => {
      failed = true
      setError('Recording was interrupted. Try starting the microphone again.')
    }
    current.onstop = () => {
      mic?.getTracks().forEach(track => track.stop())
      mic = undefined
      recorder = undefined
      if (chunks.length && !failed) void useClip(new Blob(chunks, { type: current.mimeType }), true)
      else { status.textContent = 'Ready to record.'; controls() }
    }
    current.start(1000)
    status.textContent = 'Listening. Tap Stop when you’re finished.'
  } catch {
    mic?.getTracks().forEach(track => track.stop())
    mic = undefined
    recorder = undefined
    setError('Couldn’t open the microphone. Check this site’s microphone permission and try again.')
    status.textContent = 'Ready to record.'
  } finally { busy = false; controls() }
}
stop.onclick = () => { if (recorder?.state === 'recording') { recorder.stop(); controls() } }
file.onchange = () => {
  const clip = file.files?.[0]
  file.value = ''
  if (clip && !busy && !recorder) void useClip(clip)
}
whisperRun.onclick = () => { void transcribe('Whisper') }
voskRun.onclick = () => { void transcribe('Vosk') }
window.addEventListener('pagehide', () => mic?.getTracks().forEach(track => track.stop()))
