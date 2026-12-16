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
type State = 'loading'|'checking'|'synced'|'offline'|'failed'|'conflict'|'other-tab'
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
async function digest(data:Snapshot) {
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

export function useAccountSync(prefix:string,apply:(data:Snapshot)=>void, busy:boolean, blocked:boolean) {
  const client=supabase
  const enabled=prefix.startsWith('loam-account:') && !!client?.from
  const [fresh] = useState(()=>{
    try {return !['profile','ideas','chat_sessions','editing-draft','ai-composer'].some(k=>localStorage.getItem(prefix+':'+k)!==null)}
    catch {return false}
  })
  const owner=prefix.slice('loam-account:'.length)
  const [state,setState]=useState<State>(enabled?'loading':'offline')
  const [ready,setReady]=useState(!enabled)
  const [received,setReceived]=useState(0)
  const current=useRef({apply,busy,blocked})
  current.current={apply,busy,blocked}
  const backups=useRef<Row|null>(null)
  const download=(source:'cloud'|'local')=>{
    const data=source==='cloud'?backups.current?.payload:cache(prefix)
    if(!data) return
    const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
    const link=document.createElement('a')
    link.href=url
    link.download='loam-'+source+'-'+new Date().toISOString().slice(0,10)+'.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  const retry=useRef<(choice?:'cloud'|'local')=>Promise<boolean>>(async()=>true)

  useEffect(()=>{
    if(!enabled || !client) return
    let stopped=false, pending=false, running=false, otherTab=false
    let conflictRevision:number|undefined
    let timer=0
    const meta=prefix+':sync-v1'
    const schedule=(delay=450)=>{
      if(stopped || otherTab) return
      window.clearTimeout(timer)
      timer=window.setTimeout(()=>void sync(),delay)
    }
    const changed=()=>{ pending=true; if(!otherTab) setState('checking'); schedule() }
    const wake=()=>{ if(!document.hidden) schedule(0) }
    const storage=(e:StorageEvent)=>{
      if(e.key?.startsWith(prefix+':') && e.key!==meta){
        otherTab=true
        setState('other-tab')
      }
    }
    const sync=async(choice?:'cloud'|'local'):Promise<boolean>=>{
      if(stopped || otherTab) return false
      if(running){pending=true;return false}
      running=true
      pending=false
      const controller=new AbortController()
      const timeout=window.setTimeout(()=>controller.abort(),12000)
      try {

        if(current.current.blocked) throw Error('Unreadable cache')
        if(conflictRevision===undefined) setState(previous=>previous==='synced'?'synced':'checking')
        const local=cache(prefix)
        const localHash=await digest(local)
        if(fresh && !localStorage.getItem(meta) && !stopped) writeVerified(meta,JSON.stringify({hash:localHash}))
        if(!navigator.onLine){setState('offline');return false}
        const prior=JSON.parse(localStorage.getItem(meta) ?? 'null')
        const result=await client.from('loam_workspaces').select('revision,payload')
          .eq('owner_id',owner).abortSignal(controller.signal).maybeSingle()
        if(stopped || otherTab) return false
        if(result.error) throw result.error
        const row=result.data as Row|null
        if(row) validate(row.payload)
        const same=row && await digest(row.payload)===localHash
        if(stopped || otherTab) return false
        if(pending || canonical(cache(prefix))!==canonical(local)){pending=true;return false}
        let revision=row?.revision
        let hash=localHash
        const validChoice=choice && conflictRevision===revision
        if(row && !same && row.revision!==prior?.revision && !(validChoice && choice==='local')){
          if(prior?.hash!==localHash && !(validChoice && choice==='cloud')){
            backups.current=row
            conflictRevision=row.revision
            setState('conflict')
            return false
          }
          if(current.current.busy){schedule(2500);return false}
          hash=await digest(row.payload)
          if(stopped || otherTab || pending || current.current.busy || canonical(cache(prefix))!==canonical(local)){pending=true;return false}
          restore(prefix,row.payload)
          current.current.apply(row.payload)
          setReceived(n=>n+1)
        } else if(!same) {
          const table=client.from('loam_workspaces')
          const write=row ? table.update({revision:row.revision+1,payload:local})
            .eq('owner_id',owner).eq('revision',row.revision)
            : table.insert({owner_id:owner,payload:local})
          const saved=await write.select('revision').abortSignal(controller.signal).maybeSingle()
          if(stopped || otherTab) return false
          if(saved.error?.code==='23505' || (!saved.error && !saved.data)){pending=true;return false}
          if(saved.error) throw saved.error
          revision=saved.data!.revision
        }
        writeVerified(meta,JSON.stringify({revision,hash}))
        backups.current=null
        conflictRevision=undefined
        if(pending || await digest(cache(prefix))!==hash){pending=true;return false}
        if(!stopped) setState('synced')
        return true
      }catch{
        if(!stopped && !otherTab) setState(navigator.onLine?'failed':'offline')
        return false
      }finally{
        clearTimeout(timeout)
        running=false
        if(!stopped) setReady(true)
        if(pending) schedule()
      }
    }
    retry.current=sync
    window.addEventListener('loam-workspace-change',changed)
    window.addEventListener('online',wake)
    window.addEventListener('offline',wake)
    window.addEventListener('focus',wake)
    document.addEventListener('visibilitychange',wake)
    window.addEventListener('storage',storage)
    const interval=setInterval(()=>{if(!document.hidden && conflictRevision===undefined) schedule(0)},30000)
    schedule(0)
    return ()=>{
      stopped=true
      clearTimeout(timer)
      clearInterval(interval)
      window.removeEventListener('loam-workspace-change',changed)
      window.removeEventListener('online',wake)
      window.removeEventListener('offline',wake)
      window.removeEventListener('focus',wake)
      document.removeEventListener('visibilitychange',wake)
      window.removeEventListener('storage',storage)
    }
  },[enabled,client,owner,prefix,fresh])
  return {enabled,state,ready,received,download,retry:(choice?:'cloud'|'local')=>retry.current(choice)}
}
