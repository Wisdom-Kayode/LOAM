import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers'

env.allowLocalModels = false
env.backends.onnx.wasm!.numThreads = 1
env.backends.onnx.wasm!.wasmPaths = {
  mjs: new URL('../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.mjs', import.meta.url).href,
  wasm: new URL('../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm', import.meta.url).href,
}

let loading: Promise<AutomaticSpeechRecognitionPipeline> | undefined
function recognizer() {
  return loading ??= pipeline<'automatic-speech-recognition'>('automatic-speech-recognition', 'onnx-community/whisper-base.en', {
    revision: '51eefc0af78b103839eda9e7e4f4186acc6517fe',
    device: 'wasm',
    dtype: 'q8',
  })
}

self.onmessage = async ({ data }: MessageEvent<{ type: 'prepare' } | { type: 'transcribe'; samples: Float32Array }>) => {
  try {
    const engine = await recognizer()
    if (data.type === 'prepare') {
      self.postMessage({ type: 'ready' })
      return
    }
    const result = await engine(data.samples, { chunk_length_s: 25, stride_length_s: 4 })
    if (Array.isArray(result)) throw new Error('Unexpected transcription result')
    self.postMessage({ type: 'result', text: result.text.trim() })
  } catch {
    self.postMessage({ type: 'failed' })
  }
}
