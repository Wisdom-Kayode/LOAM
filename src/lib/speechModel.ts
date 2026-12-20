import type { Model } from 'vosk-browser'

// One in-flight download per page. Vosk persists the extracted model in
// IndexedDB. A recording takes ownership of the prepared worker.
let pending:Promise<Model> | undefined
let expiry:number
let prepared=false
let interactedWithSpeech=false

async function load(){
  const vosk=await import('vosk-browser')
  const url=new URL(import.meta.env.BASE_URL+'loam-en-0.15.tar.gz',location.href)
  return new Promise<Model>((resolve,reject)=>{
    const engine=new vosk.Model(url.href,-1)
    let settled=false
    function fail(){
      if(settled)return
      settled=true
      clearTimeout(timeout)
      engine.terminate()
      reject(new Error('Speech setup failed'))
    }
    const timeout=window.setTimeout(fail,240000)
    engine.on('error',fail)
    engine.on('load',message=>{
      if(settled)return
      if(message.event!=='load' || !message.result){fail();return}
      settled=true
      clearTimeout(timeout)
      prepared=true
      resolve(engine)
    })
  })
}

export function takeSpeechModel(){
  clearTimeout(expiry)
  interactedWithSpeech=true
  const model=pending ?? load()
  pending=undefined
  return model
}

export function prepareSpeechAfterInteraction(){
  let interacted=false
  let retry=0
  function prepare(){
    if(!interacted || interactedWithSpeech || prepared || pending || !navigator.onLine || document.hidden)return
    const current=load()
    pending=current
    current.then(engine=>{
      if(pending!==current)return
      expiry=window.setTimeout(()=>{
        if(pending===current){pending=undefined;engine.terminate()}
      },90000)
    },()=>{
      if(pending!==current)return
      pending=undefined
      if(retry<3)window.setTimeout(prepare,15000*2**retry++)
    })
  }
  function begin(){
    if(interacted)return
    interacted=true
    window.setTimeout(prepare,1500)
  }
  window.addEventListener('pointerdown',begin,{once:true,passive:true})
  window.addEventListener('keydown',begin,{once:true})
  window.addEventListener('online',prepare)
  document.addEventListener('visibilitychange',prepare)
}
