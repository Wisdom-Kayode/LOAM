import { isAppleMobile } from './displayMode'
import { localSpeech } from './localSpeech'
import { recordedDictation } from './recordedDictation'
import { useEffect, useRef, useState } from 'react'

type Result = { isFinal?: boolean; 0?: {transcript:string} }
type Engine = {
  lang:string
  continuous:boolean
  interimResults:boolean
  start():void
  stop():void
  abort?():void
  onstart:()=>void
  onend:()=>void
  onerror:(event:{error:string})=>void
  onresult:(event:{results:ArrayLike<Result>})=>void
}
type Constructor = new () => Engine
const problems:Record<string,string> = {
  'not-allowed':'Allow microphone and speech recognition access in your browser settings, then try again.',
  'service-not-allowed':'This browser has blocked speech recognition.',
  'audio-capture':'The microphone is unavailable. Close other apps using it and try again.',
  network:'The speech service couldn’t connect. Check your connection and try again.',
  'no-speech':'No speech was detected. Try again and speak after Listening appears.',
  'language-not-supported':'The speech service doesn’t support this language.',
}

export function useDictation(append:(text:string)=>void) {
  const [phase,setPhase]=useState<'idle'|'preparing'|'starting'|'listening'|'finishing'>('idle')
  const [preview,setPreview]=useState('')
  const [problem,setProblem]=useState('')
  const session=useRef<{stop():void;cancel():void;keepListening?:boolean}|null>(null)
  useEffect(()=>{
    const pause=()=>{ if(document.hidden && !session.current?.keepListening) session.current?.stop() }
    document.addEventListener('visibilitychange',pause)
    return ()=>{
      document.removeEventListener('visibilitychange',pause)
      session.current?.cancel()
    }
  },[])

  const api=window as Window & {SpeechRecognition?:Constructor;webkitSpeechRecognition?:Constructor}
  const Speech=api.SpeechRecognition || api.webkitSpeechRecognition
  const shortEnds=useRef(0)

  function startLocal(){
    if(session.current || document.hidden)return
    setProblem('')
    setPhase('preparing')
    const local=localSpeech({
      append,partial:setPreview,
      listening:()=>{
        setPhase('listening')
        try{localStorage.setItem('loam-local-speech','1')}catch{ /* private mode */ }
      },
      finished:message=>{
        session.current=null
        setPhase('idle')
        setPreview('')
        setProblem(message || '')
      },
    })
    session.current={cancel:local.cancel,stop:()=>{setPhase('finishing');local.stop()}}
  }

  function toggle(resuming=false) {
    if(!resuming) shortEnds.current=0
    if(session.current){session.current.stop();return}
    if (!resuming && navigator.onLine && typeof navigator.mediaDevices?.getUserMedia === 'function' &&
        typeof MediaRecorder !== 'undefined' && typeof OfflineAudioContext !== 'undefined') {
      setProblem('')
      setPreview('')
      setPhase('starting')
      const recording = recordedDictation({
        listening: () => setPhase('listening'),
        progress: message => { setPreview(message); setPhase('finishing') },
        finished: (text, message) => {
          session.current = null
          if (text) append(text)
          setPhase('idle')
          setPreview('')
          setProblem(message ?? '')
        },
      }, () => {
        session.current = null
        setPreview('')
        startLocal()
      })
      session.current = { ...recording, keepListening: true }
      return
    }
    let local=false
    try{local=localStorage.getItem('loam-local-speech')==='1'}catch{ /* private mode */ }
    if(isAppleMobile() || !Speech || local || !navigator.onLine)return startLocal()
    setProblem('')
    setPhase('starting')
    let engine:Engine
    let done=false, stopping=false, received=false, committed=0, partial=''
    let startedAt=Date.now()
    let timer:number
    function cancel(){
      done=true
      window.clearTimeout(timer)
      session.current=null
      try { engine?.abort?.() } catch { /* Already closed. */ }
    }
    function finish(message=''){
      if(done)return
      cancel()
      if(partial) append(partial)
      setPreview('')
      setPhase('idle')
      setProblem(message || (!received && !partial && !stopping ? problems['no-speech'] : ''))
    }
    function stop(){
      if(stopping || done)return
      stopping=true
      setPhase('finishing')
      window.clearTimeout(timer)
      timer=window.setTimeout(finish,2500)
      try { engine.stop() } catch { finish() }
    }
    session.current={stop,cancel}
    try{
      engine=new Speech()
      engine.lang=navigator.language || 'en-US'
      engine.continuous=true
      engine.interimResults=true
      engine.onstart=()=>{
        if(done || stopping)return
        window.clearTimeout(timer)
        setPhase('listening')
        startedAt=Date.now()
      }
      engine.onresult=({results})=>{
        if(done)return
        const list=Array.from(results)
        const text=(r:Result)=>r[0]?.transcript.trim() || ''
        // Mobile browsers can replay the entire list on each interim update.
        while(committed<list.length && list[committed].isFinal!==false){
          const words=text(list[committed++])
          if(words){append(words);received=true}
        }
        partial=list.slice(committed).map(text).filter(Boolean).join(' ')
        setPreview(partial)

      }
      function resumeAfterPause(){
        if(done)return
        if(stopping || document.hidden){finish();return}
        // Don't loop forever if an unsupported engine immediately closes.
        shortEnds.current = received || partial || Date.now()-startedAt>1500 ? 0 : shortEnds.current+1
        if(shortEnds.current>=3){finish();startLocal();return}
        finish()
        setProblem('')
        setPhase('starting')
        const clear=()=>{
          window.clearTimeout(timer)
          session.current=null
        }
        session.current={cancel:clear,stop:()=>{clear();setPhase('idle')}}
        timer=window.setTimeout(()=>{
          clear()
          if(document.hidden)setPhase('idle')
          else toggle(true)
        },250)
      }
      engine.onend=resumeAfterPause
      engine.onerror=({error})=>{
        if(done)return
        if(!stopping && ['service-not-allowed','network','language-not-supported','aborted'].includes(error)){
          finish()
          startLocal()
          return
        }
        if(error==='no-speech')resumeAfterPause()
        else finish(stopping ? '' : problems[error] || 'Dictation stopped. Try again.')
      }
      timer=window.setTimeout(()=>{
        if(done || stopping)return
        finish()
        startLocal()
      },15000)
      engine.start()
    }catch(error){
      if(error instanceof Error && error.name==='NotAllowedError')finish(problems['not-allowed'])
      else {finish();startLocal()}
    }
  }
  return {phase,preview,problem,toggle}
}
