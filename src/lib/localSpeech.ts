import type { KaldiRecognizer, Model } from 'vosk-browser'

type Callbacks = {
  listening:()=>void
  partial:(text:string)=>void
  append:(text:string)=>void
  finished:(error?:string)=>void
}

// Do not import the WASM runtime or load the English model during startup.
export function localSpeech(callbacks:Callbacks) {
  let context:AudioContext | undefined
  let stream:MediaStream | undefined
  let model:Model | undefined
  let recognizer:KaldiRecognizer | undefined
  let node:AudioWorkletNode | undefined
  let source:MediaStreamAudioSourceNode | undefined
  let closed=false, stopping=false, draining=false
  let words='', heard=false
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
  function stop(){
    if(stopping || closed)return
    stopping=true
    releaseMic()
    if(!node || !recognizer){finish();return}
    clearTimeout(timer)
    timer=window.setTimeout(()=>finish(),4000)
    node.port.postMessage('flush')
  }
  async function start(){
    try{
      const audio=context=new AudioContext()
      const resumed=audio.resume()
      const input=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true},video:false})
      if(closed){ input.getTracks().forEach(t=>t.stop());return }
      stream=input
      input.getAudioTracks()[0].onended=()=>finish('The microphone disconnected. Try again.')
      const [, , vosk]=await Promise.all([resumed,audio.audioWorklet.addModule(import.meta.env.BASE_URL+'speech-capture.js'),import('vosk-browser')])
      if(closed)return
      const engine=model=new vosk.Model(new URL(import.meta.env.BASE_URL+'loam-en-0.15.tar.gz',location.href).href,-1)
      const fail=()=>finish('Couldn’t load English dictation. Check your connection and available storage, then try again.')
      engine.on('error',fail)
      engine.on('load',message=>{
        if(closed)return
        if(message.event!=='load' || !message.result){ fail();return }
        try{
          const listener=recognizer=new engine.KaldiRecognizer(audio.sampleRate)
          listener.on('error',fail)
          listener.on('partialresult',msg=>{
            if(closed || msg.event!=='partialresult')return
            words=msg.result.partial.trim()
            callbacks.partial(words)
          })
          listener.on('result',msg=>{
            if(closed || msg.event!=='result')return
            const text=msg.result.text.trim()
            if(text){callbacks.append(text);heard=true;words=''}
            if(draining){finish();return}
            callbacks.partial(words)
          })
          const processor=node=new AudioWorkletNode(audio,'loam-speech')
          processor.port.onmessage=event=>{
            if(closed)return
            if(event.data===null){
              draining=true
              listener.retrieveFinalResult()
            } else listener.acceptWaveformFloat(event.data,audio.sampleRate)
          }
          source=audio.createMediaStreamSource(input)
          source.connect(processor)
          processor.connect(audio.destination)
          clearTimeout(timer)
          callbacks.listening()
        }catch{fail()}
      })
    }catch(e){
      finish(e instanceof Error && e.name==='NotAllowedError' ? 'Allow microphone access to dictate.' : 'On-device speech couldn’t start. Check the microphone and connection, then try again.')
    }
  }
  void start()
  return {stop,cancel}
}
