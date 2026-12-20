import { takeSpeechModel } from './speechModel'
import type { KaldiRecognizer, Model } from 'vosk-browser'

type Callbacks = {
  listening:()=>void
  partial:(text:string)=>void
  append:(text:string)=>void
  finished:(error?:string)=>void
}

// Capture immediately, even while the speech engine is being prepared.
export function localSpeech(callbacks:Callbacks) {
  let context:AudioContext | undefined
  let stream:MediaStream | undefined
  let model:Model | undefined
  let recognizer:KaldiRecognizer | undefined
  let node:AudioWorkletNode | undefined
  let source:MediaStreamAudioSourceNode | undefined
  let closed=false, stopping=false, draining=false
  let words='', heard=false
  let flushed=false
  // Vosk emits one partial or final result per frame. Wait for all frames
  // before requesting the final tail, including when Stop preceded setup.
  let outstanding=0
  const queued:Float32Array[]=[]
  let timer=window.setTimeout(()=>finish('Speech setup took too long. Check your connection and try again.'),240000)

  function releaseMic(){
    stream?.getTracks().forEach(track=>track.stop())
    source?.disconnect()
  }
  function cancel(){
    if(closed)return
    closed=true
    clearTimeout(timer)
    releaseMic()
    queued.length=0
    node?.disconnect()
    void context?.close().catch(()=>{})
    recognizer?.remove()
    model?.terminate()
  }
  function finish(error?:string){
    if(closed)return
    cancel()
    if(words)callbacks.append(words)
    callbacks.finished(error || (!heard && !words && draining ? 'No words were recognized. Please try again.' : ''))
  }
  function drain(){
    if(!flushed || outstanding || !recognizer || draining || closed)return
    draining=true
    clearTimeout(timer)
    timer=window.setTimeout(()=>finish(),10000)
    recognizer.retrieveFinalResult()
  }
  function stop(){
    if(stopping || closed)return
    stopping=true
    releaseMic()
    if(!node){finish();return}
    clearTimeout(timer)
    timer=window.setTimeout(()=>finish('Speech processing timed out. Check your connection.'),recognizer ? 30000 : 240000)
    node.port.postMessage('flush')
    window.setTimeout(()=>{if(!flushed){flushed=true;drain()}},500)
  }
  async function start(){
    try{
      const audio=context=new AudioContext()
      const resumed=audio.resume().catch(()=>{})
      const worklet=audio.audioWorklet.addModule(import.meta.env.BASE_URL+'speech-capture.js').then(()=>true,()=>false)
      const input=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true},video:false})
      if(closed){ input.getTracks().forEach(t=>t.stop());return }
      stream=input
      input.getAudioTracks()[0].onended=()=>finish('The microphone disconnected. Try again.')
      await resumed
      if(closed)return
      if(audio.state!=='running')await audio.resume()
      if(!await worklet)throw Error('Audio processor unavailable')
      if(closed)return
      const processor=node=new AudioWorkletNode(audio,'loam-speech')
      processor.port.onmessage=event=>{
        if(closed || flushed)return
        if(event.data===null){
          flushed=true
          drain()
        }else if(recognizer){
          outstanding++
          recognizer.acceptWaveformFloat(event.data,audio.sampleRate)
        }else{
          queued.push(event.data)
        }
      }
      source=audio.createMediaStreamSource(input)
      source.connect(processor)
      processor.connect(audio.destination)
      callbacks.listening()
      const engine=await takeSpeechModel()
      if(closed){engine.terminate();return}
      model=engine
      const fail=()=>finish('Transcription was interrupted. Please try again.')
      engine.on('error',fail)
      const listener=recognizer=new engine.KaldiRecognizer(audio.sampleRate)
      listener.on('error',fail)
      listener.on('partialresult',msg=>{
        if(closed || msg.event!=='partialresult')return
        outstanding--
        drain()
        words=msg.result.partial.trim()
        callbacks.partial(words)
      })
      listener.on('result',msg=>{
        if(closed || msg.event!=='result')return
        const text=msg.result.text.trim()
        if(text){callbacks.append(text);heard=true;words=''}
        if(draining){finish();return}
        outstanding--
        drain()
        callbacks.partial(words)
      })
      outstanding+=queued.length
      for(const frame of queued)listener.acceptWaveformFloat(frame,audio.sampleRate)
      queued.length=0
      if(!flushed)clearTimeout(timer)
      drain()
    }catch(e){
      finish(e instanceof Error && e.name==='NotAllowedError' ? 'Allow microphone access to dictate.' : 'On-device speech couldn’t start. Check the microphone and connection, then try again.')
    }
  }
  void start()
  return {stop,cancel}
}
