import { env, pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js'

env.allowLocalModels = false
env.backends.onnx.wasm.numThreads = 1
let engine

self.onmessage = async ({ data }) => {
  try {
    engine ??= await pipeline('automatic-speech-recognition', 'onnx-community/whisper-base.en', {
      revision: '51eefc0af78b103839eda9e7e4f4186acc6517fe',
      device: 'wasm',
      dtype: 'q8',
      progress_callback: update => {
        if (update.status === 'progress') self.postMessage({ type: 'download', progress: update.progress })
      },
    })
    self.postMessage({ type: 'processing' })
    const result = await engine(data, { chunk_length_s: 25, stride_length_s: 4 })
    self.postMessage({ type: 'result', text: result.text.trim() })
  } catch {
    self.postMessage({ type: 'error' })
  }
}
