import { useEffect, useRef, useState } from 'react'
import { isAppleMobile, isInstalledApp } from './displayMode'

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
  const [phase,setPhase]=useState<'idle'|'starting'|'listening'|'finishing'>('idle')
  const [preview,setPreview]=useState('')
  const [problem,setProblem]=useState('')
  const session=useRef<{stop():void;cancel():void}|null>(null)
  useEffect(()=>{
    const pause=()=>{ if(document.hidden) session.current?.stop() }
    document.addEventListener('visibilitychange',pause)
    return ()=>{
      document.removeEventListener('visibilitychange',pause)
      session.current?.cancel()
    }
  },[])

  const api=window as Window & {SpeechRecognition?:Constructor;webkitSpeechRecognition?:Constructor}
  const Speech=api.SpeechRecognition || api.webkitSpeechRecognition
  const keyboardOnly = !Speech || (isAppleMobile() && isInstalledApp())

  function toggle() {
    if(session.current){session.current.stop();return}
    if(!Speech){setProblem('This browser doesn’t support live dictation.');return}
    setProblem('')
    setPhase('starting')
    let engine:Engine
    let done=false, stopping=false, received=false, committed=0, partial=''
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
        timer=window.setTimeout(()=>finish(problems['no-speech']),20000)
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
        if(!stopping){
          window.clearTimeout(timer)
          timer=window.setTimeout(stop,30000)
        }
      }
      engine.onend=()=>{
        if(done)return
        // Android can end continuous recognition at the first pause. Only
        // resume a productive session, never a denial, silent loop or user stop.
        const resume = /Android/i.test(navigator.userAgent) && !stopping &&
          !document.hidden && Boolean(received || partial)
        finish()
        if(resume){
          setPhase('starting')
          const clear=()=>{
            window.clearTimeout(timer)
            session.current=null
          }
          session.current={cancel:clear,stop:()=>{clear();setPhase('idle')}}
          timer=window.setTimeout(()=>{
            clear()
            if(document.hidden)setPhase('idle')
            else toggle()
          },300)
        }
      }
      engine.onerror=({error})=>finish(stopping ? '' : problems[error] || 'Dictation stopped. Try again.')
      timer=window.setTimeout(()=>finish('Speech recognition didn’t start. Please try again.'),15000)
      engine.start()
    }catch(error){
      finish(error instanceof Error && error.name==='NotAllowedError' ? problems['not-allowed'] : 'Couldn’t start dictation. Try again.')
    }
  }
  return {phase,preview,problem,toggle,keyboardOnly}
}
