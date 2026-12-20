// Send mono PCM to the recognizer without blocking the recording thread.
class SpeechCapture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.samples = new Float32Array(4096)
    this.offset = 0
    this.port.onmessage = () => {
      if (this.offset) this.port.postMessage(this.samples.slice(0,this.offset))
      this.port.postMessage(null)
      this.closed = true
    }
  }
  process(inputs) {
    if (this.closed) return false
    const channel = inputs[0]?.[0]
    if (!channel) return true
    for (const sample of channel) {
      this.samples[this.offset++] = sample
      if (this.offset === this.samples.length) {
        this.port.postMessage(this.samples)
        this.offset = 0
      }
    }
    return true
  }
}
registerProcessor('loam-speech', SpeechCapture)
