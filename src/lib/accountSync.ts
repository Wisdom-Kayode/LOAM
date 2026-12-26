import { useEffect, useRef, useState } from 'react'
import type { Idea, ChatSession, Profile } from '../types'
import { supabase } from './supabase'
import { writeVerified } from './recovery'

type Snapshot = {
  version: 1
  profile: Profile
  ideas: Idea[]
  chat_sessions: ChatSession[]
  drafts: Record<string,string>
  tour?: string
}
type Row = { revision: number; payload: Snapshot }
type State = 'loading'|'checking'|'synced'|'storage'|'failed'
const draftKey = (key:string) => key === 'ai-composer' || /^editing-draft(:[^:]+)?$/.test(key)

function validate(data:Snapshot) {
  if (data.version !== 1 || !data.profile || typeof data.profile.name !== 'string' ||
      !Number.isInteger(data.profile.weeklyGoal) || data.profile.weeklyGoal < 1 || data.profile.weeklyGoal > 99 ||
      !Array.isArray(data.ideas) || !Array.isArray(data.chat_sessions) ||
      !data.ideas.every(i=>typeof i.id==='string' && typeof i.title==='string' && Array.isArray(i.tags)) ||
      !data.chat_sessions.every(c=>typeof c.id==='string' && Array.isArray(c.messages)) ||
      !data.drafts || Object.entries(data.drafts).some(([key,value])=>!draftKey(key) || typeof value!=='string')) {
    throw Error('Invalid workspace')
  }
  return data
}

function cache(prefix:string):Snapshot {
  const get=(key:string)=>localStorage.getItem(prefix+':'+key)
  const drafts:Record<string,string>={}
  for(const key of Object.keys(localStorage)){
    if(!key.startsWith(prefix+':')) continue
    const part=key.slice(prefix.length+1)
    if(draftKey(part) && get(part)) drafts[part]=get(part)!
  }
  const tour=get('tour')
  return validate({version:1, profile:JSON.parse(get('profile') || 'null'),
    ideas:JSON.parse(get('ideas') ?? '[]'),chat_sessions:JSON.parse(get('chat_sessions') ?? '[]'),
    drafts, ...(tour ? {tour} : {})})
}

// JSONB may reorder fields. A stable hash lets a device identify an unchanged
// offline cache without storing a second copy of every recording.
function canonical(value:unknown) {
  return JSON.stringify(value,(_,v)=>v && typeof v==='object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v)
}
async function digest(data:unknown) {
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(data)))
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
function restore(prefix:string, data:Snapshot) {
  validate(data)
  const updates=new Map<string,string|null>()
  for(const key of ['profile','ideas','chat_sessions'] as const) updates.set(key,JSON.stringify(data[key]))
  updates.set('tour',data.tour ?? null)
  for(const full of Object.keys(localStorage)){
    if(full.startsWith(prefix+':') && draftKey(full.slice(prefix.length+1))) updates.set(full.slice(prefix.length+1),null)
  }
  for(const [key,value] of Object.entries(data.drafts)) updates.set(key,value)
  const undo=new Map<string,string|null>()
  try {
    for(const [key,value] of updates) {
      const full=prefix+':'+key
      undo.set(full,localStorage.getItem(full))
      if(value===null) localStorage.removeItem(full)
      else writeVerified(full,value)
    }
  } catch(error) {
    for(const [key,value] of Array.from(undo).reverse()) {
      if(value===null) localStorage.removeItem(key)
      else localStorage.setItem(key,value)
    }
    throw error
  }
}

// Keep per-field fingerprints, never a second local copy of large recordings.
type Marks = Record<string,string>
async function fingerprints(data:Snapshot) {
  const fields: Record<string,unknown> = {}
  function add(path:string, value:object) {
    for(const [key,v] of Object.entries(value)) fields[JSON.stringify([path,key])]=v
  }
  add('profile',data.profile)
  add('drafts',data.drafts)
  add('root',{tour:data.tour})
  for(const idea of data.ideas) {
    add('idea/'+idea.id,idea)
    if (idea.attachments) add('attachments/'+idea.id,idea.attachments)
  }
  for(const chat of data.chat_sessions) add('chat/'+chat.id,chat)
  return Object.fromEntries(await Promise.all(Object.entries(fields).map(async ([key,v])=>[key,await digest(v)]))) as Marks
}

async function reconcile(local:Snapshot, remote:Snapshot, base?:Marks):Promise<Snapshot> {
  const [here,there]=await Promise.all([fingerprints(local),fingerprints(remote)])
  function merge<T extends object>(path:string,a:T,b:T):T {
    const out={...b}
    for(const key of Object.keys({...a,...b}) as (keyof T)[]){
      const id=JSON.stringify([path,key])
      // Legacy caches have no field history. Preserve account preferences.
      if(!base ? !(key in b) : here[id]!==base[id]){
        if(key in a) out[key]=a[key]
        else delete out[key]
      }
    }
    return out
  }
  function records<T extends {id:string}>(kind:string,a:T[],b:T[]){
    const left=new Map(a.map(x=>[x.id,x]))
    const right=new Map(b.map(x=>[x.id,x]))
    const result:T[]=[]
    for(const id of new Set([...left.keys(),...right.keys()])){
      const l=left.get(id), r=right.get(id)
      const path=kind+'/'+id
      if(l && r){
        const item=merge(path,l,r)
        // A date, time and its two instants must travel together during offline merges.
        if (kind==='idea' && base) {
          const fields=['scheduledFor','scheduledTime','reminderAt','scheduledAlerts','scheduleZone']
          if (fields.some(k=>here[JSON.stringify([path,k])]!==base[JSON.stringify([path,k])])) {
            for(const key of fields) {
              if (key in l) Object.assign(item,{[key]:l[key as keyof T]})
              else Reflect.deleteProperty(item,key)
            }
          }
        }
        if (kind==='idea' && ('attachments' in l || 'attachments' in r)) {
          const attachments = merge('attachments/'+id, (l as unknown as Idea).attachments ?? {}, (r as unknown as Idea).attachments ?? {})
          Object.assign(item, {attachments})
        }
        if ('rhythmWork' in l && 'rhythmWork' in r) {
          const first = l.rhythmWork as Idea['rhythmWork']
          const second = r.rhythmWork as Idea['rhythmWork']
          if (first && second) Object.assign(item, { rhythmWork: {
            days: [...new Set([...first.days, ...second.days])].sort(),
            signatures: [...new Set([...first.signatures, ...second.signatures])].sort(),
            stage: Math.max(first.stage, second.stage),
          } })
        }
        if('messages' in l && 'messages' in r && Array.isArray(l.messages) && Array.isArray(r.messages)){
          const k=JSON.stringify([path,'messages'])
          if(here[k]!==base?.[k] && there[k]!==base?.[k]){
            Object.assign(item,{messages:Array.from(new Map([...r.messages,...l.messages].map(m=>[m.id,m])).values())})
          }
        }
        result.push(item)
      }else{
        const only=(l??r)!
        const marks=l?here:there
        // Propagate removal of unchanged records. Retain edits racing a removal.
        if(!base || Object.keys(only).some(key=>{
          const k=JSON.stringify([path,key])
          return marks[k]!==base[k]
        })) result.push(only)
      }
    }
    return result
  }
  const profile = merge('profile',local.profile,remote.profile)
  if (local.profile.monthlyGoalLocks || remote.profile.monthlyGoalLocks) {
    const locks = { ...remote.profile.monthlyGoalLocks }
    for (const [week, goal] of Object.entries(local.profile.monthlyGoalLocks ?? {})) {
      locks[week] = Math.max(locks[week] ?? 0, goal)
    }
    profile.monthlyGoalLocks = locks
  }
  return validate({version:1,profile,
    drafts:merge('drafts',local.drafts,remote.drafts),
    ideas:records('idea',local.ideas,remote.ideas),
    chat_sessions:records('chat',local.chat_sessions,remote.chat_sessions),
    tour:remote.tour && remote.tour!=='pending' ? remote.tour : local.tour ?? remote.tour})
}

export function useAccountSync(prefix:string,apply:(data:Snapshot)=>void, busy:boolean, blocked:boolean, paused=false) {
  const client=supabase
  const enabled=!paused && prefix.startsWith('loam-account:') && !!client?.from
  const [fresh] = useState(()=>{
    try {return !['profile','ideas','chat_sessions','editing-draft','ai-composer'].some(k=>localStorage.getItem(prefix+':'+k)!==null)}
    catch {return false}
  })
  const owner=prefix.slice('loam-account:'.length)
  const [state,setState]=useState<State>(enabled?'loading':'checking')
  const [ready,setReady]=useState(()=>{
    if (!enabled) return true
    try {
      // The first successful sync may still be pending for offline-created work.
      // Render the account cache immediately while revision checks run.
      if (fresh || !localStorage.getItem(prefix + ':ideas')) return false
      cache(prefix)
      return true
    } catch {
      return false
    }
  })
  const [received,setReceived]=useState(0)
  const current=useRef({apply,busy,blocked})
  current.current={apply,busy,blocked}
  const retry=useRef<()=>Promise<boolean>>(async()=>true)
  useEffect(()=>{
    if(!enabled || !client) return
    setState('checking')
    let activeRead:AbortController|undefined
    let readStartedAt=0
    let stopped=false, pending=false, running=false, external=false, recheck=false
    let timer=0, failures=0, known=0, connected=false
    const meta=prefix+':sync-v1'
    const schedule=(delay=250)=>{
      if(stopped) return
      window.clearTimeout(timer)
      timer=window.setTimeout(()=>void sync(),delay)
    }
    const changed=()=>{
      pending=true
      setState('checking')
      // A stalled read should not hold up edits, especially a release due soon.
      // Writes clear activeRead before starting and are allowed to finish.
      if(activeRead && Date.now()-readStartedAt>=5000) reconnect()
      else schedule()
    }
    const wake=()=>{
      if(running) recheck=true
      else schedule(0)
    }
    const reconnect=()=>{
      // A request started on the previous network can otherwise block the
      // new connection for the entire transfer timeout. Never abort a write.
      activeRead?.abort()
      wake()
    }
    const resume=()=>{
      if(document.hidden) {
        // Start pending saves before mobile suspension freezes debounce timers.
        if(pending && !running) {
          window.clearTimeout(timer)
          void sync()
        }
        return
      }
      // A mobile browser can freeze a request during suspension without
      // dispatching an online event when it returns.
      if(activeRead && Date.now()-readStartedAt>=5000) activeRead.abort()
      wake()
    }
    const storage=(e:StorageEvent)=>{
      if(e.key?.startsWith(prefix+':')){
        external=true
        schedule()
      }
    }
    const sync=async():Promise<boolean>=>{
      if(stopped) return false
      if(running){pending=true;return false}
      running=true
      pending=false
      const controller=new AbortController()
      activeRead=controller
      readStartedAt=Date.now()
      // Allow slow transfers without keeping the first visit behind a loader.
      const reveal=window.setTimeout(()=>{if(!stopped)setReady(true)},12000)
      const timeout=window.setTimeout(()=>controller.abort(),90000)
      try {
        if(current.current.blocked) throw Error('Unreadable cache')
        const local=cache(prefix)
        const localHash=await digest(local)
        if(stopped) return false
        if(fresh && !localStorage.getItem(meta)) writeVerified(meta,JSON.stringify({hash:localHash,fields:await fingerprints(local)}))
        // navigator.onLine can remain false after a mobile network switch.
        // Probe the authenticated workspace even when that hint is stale.
        const prior=JSON.parse(localStorage.getItem(meta) ?? 'null')
        const read=()=>client.from('loam_workspaces')
        const clean=prior?.hash===localHash
        // An unchanged revision means we already have the merge base. Avoid
        // downloading all recordings before uploading a local edit.
        let sameRevision=false
        if(prior?.revision && !external){
          // Our reconnect loop owns retries, including on mobile handoffs.
          const check=await read().select('revision').eq('owner_id',owner).abortSignal(controller.signal).maybeSingle().retry(false)
          if(check.error) throw check.error
          if(stopped) return false
          sameRevision=check.data?.revision===prior.revision
          if(clean && sameRevision && !pending && !external){
            known=prior.revision
            failures=0
            setState('synced')
            return true
          }
        }
        const result=sameRevision ? null : await read().select('revision,payload')
          .eq('owner_id',owner).abortSignal(controller.signal).maybeSingle().retry(false)
        if(stopped) return false
        if(result?.error) throw result.error
        const row=(result?.data ?? null) as Row|null
        if(row) validate(row.payload)
        const remoteHash=sameRevision ? prior.hash : row && await digest(row.payload)
        let next=local
        if(row && remoteHash!==localHash && row.revision!==prior?.revision){
          next=clean ? row.payload : await reconcile(local,row.payload,prior?.fields)
        }
        const hash=next===local ? localHash : await digest(next)
        const fields=await fingerprints(next)
        const stale=()=>pending || canonical(cache(prefix))!==canonical(local)
        if(stopped || stale()){pending=true;return false}
        let revision=sameRevision ? prior.revision : row?.revision
        if(remoteHash!==hash){
          activeRead=undefined
          const write=revision ? read().update({revision:revision+1,payload:next})
            .eq('owner_id',owner).eq('revision',revision)
            : read().insert({owner_id:owner,payload:next})
          const saved=await write.select('revision').abortSignal(controller.signal).maybeSingle()
          if(stopped) return false
          if(saved.error?.code==='23505' || (!saved.error && !saved.data)){pending=true;return false}
          if(saved.error) throw saved.error
          revision=saved.data!.revision
        }
        if(stale()){pending=true;return false}
        if(hash!==localHash || external){
          if(current.current.busy){schedule(1000);return false}
          const externalComposer=external || local.drafts['ai-composer']!==next.drafts['ai-composer']
          if(hash!==localHash) restore(prefix,next)
          external=false
          current.current.apply(next)
          if(externalComposer) setReceived(n=>n+1)
        }
        known=revision!
        const metadata=JSON.stringify({revision,hash,fields})
        if(localStorage.getItem(meta)!==metadata) writeVerified(meta,metadata)
        failures=0
        setState('synced')
        return true
      }catch(error){
        if(controller.signal.aborted && recheck) return false
        if(!stopped){
          const storageFailure = current.current.blocked || error instanceof SyntaxError ||
            (error instanceof DOMException && ['QuotaExceededError','SecurityError'].includes(error.name)) ||
            (error instanceof Error && error.message === 'Storage verification failed')
          setState(storageFailure ? 'storage' : 'failed')
          if(!failures && !storageFailure && navigator.serviceWorker?.controller) {
            void navigator.serviceWorker.ready.then(registration=>{
              const manager=(registration as ServiceWorkerRegistration & {sync?:{register:(tag:string)=>Promise<void>}}).sync
              return manager?.register('loam-account-reconnect')
            }).catch(()=>{}) // Optional on browsers without background sync.
          }
          schedule(Math.min(15000,1000*2**failures++))
        }
        return false
      }finally{
        activeRead=undefined
        clearTimeout(timeout)
        clearTimeout(reveal)
        running=false
        if(!stopped) setReady(true)
        if(pending || recheck) schedule()
        recheck=false
      }
    }
    retry.current=sync
    const channel=client.channel?.('workspace-'+owner)
      .on('postgres_changes',{event:'*',schema:'public',table:'loam_workspaces',filter:'owner_id=eq.'+owner},change=>{
        if(!('revision' in change.new) || change.new.revision>known) wake()
      }).subscribe(status=>{
        connected=status==='SUBSCRIBED'
        if(connected) wake()
      })
    window.addEventListener('loam-workspace-change',changed)
    window.addEventListener('online',reconnect)
    window.addEventListener('pageshow',resume)
    document.addEventListener('resume',resume)
    navigator.serviceWorker?.addEventListener('message',background)
    function background(event:MessageEvent){
      if(event.data==='loam-resume-sync')wake()
    }
    window.addEventListener('offline',wake)
    window.addEventListener('focus',resume)
    document.addEventListener('visibilitychange',resume)
    window.addEventListener('storage',storage)
    let ticks=0
    const interval=setInterval(()=>{
      // Realtime is primary. Check for missed events after sleep or a silent
      // socket disconnect, backing off when the account request actually fails.
      const cadence=document.hidden ? 20 : connected ? 2 : 1
      if(!running && !failures && ++ticks%cadence===0) wake()
    },3000)
    schedule(0)
    return ()=>{
      stopped=true
      if(channel) void client.removeChannel(channel)
      clearTimeout(timer)
      clearInterval(interval)
      window.removeEventListener('loam-workspace-change',changed)
      window.removeEventListener('online',reconnect)
      window.removeEventListener('pageshow',resume)
      document.removeEventListener('resume',resume)
      navigator.serviceWorker?.removeEventListener('message',background)
      activeRead?.abort()
      window.removeEventListener('offline',wake)
      window.removeEventListener('focus',resume)
      document.removeEventListener('visibilitychange',resume)
      window.removeEventListener('storage',storage)
    }
  },[enabled,client,owner,prefix,fresh])
  return {enabled,state,ready,received,retry:()=>retry.current()}
}
