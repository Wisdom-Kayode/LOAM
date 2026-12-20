import { useEffect, useState } from 'react'
import type { Idea } from '../types'

export function reminderTimeLabel(time?: string) {
  const match = time?.match(/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/)
  const hours = match ? Number(match[1]) : 9
  const minutes = match ? Number(match[2]) : 0
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString(undefined, {
    hour: 'numeric', minute: '2-digit',
  })
}

export function withSchedule(idea:Idea, date?:string, time?:string):Idea {
  const local = date ? date + 'T' + (time || '09:00') : undefined
  const result = {...idea, scheduledFor: date || undefined, scheduledTime: time || undefined,
    reminderAt:local, scheduledAlerts:undefined, scheduleZone:undefined}
  if (!local) return result
  const due = new Date(local)
  const advance = new Date(due)
  advance.setDate(advance.getDate()-1)
  return {...result, scheduleZone:Intl.DateTimeFormat().resolvedOptions().timeZone,
    scheduledAlerts:{local, advance:advance.toISOString(), due:due.toISOString()}}
}

export function remindersFor(item:Idea) {
  if (item.isDeleted || item.status === 'posted') return []
  const local = item.scheduledFor ? item.scheduledFor + 'T' + (item.scheduledTime || '09:00') : item.reminderAt
  if (!local) return []
  const fixed = item.scheduledAlerts?.local === local ? item.scheduledAlerts : null
  const due = Date.parse(fixed?.due || local)
  if (!Number.isFinite(due)) return []
  const dayBefore = new Date(due)
  dayBefore.setDate(dayBefore.getDate()-1)
  const alerts = [{item, at:due, due, advance:false}]
  if (item.scheduledFor) alerts.push({item, at:fixed ? Date.parse(fixed.advance) : dayBefore.getTime(), due, advance:true})
  return alerts
}

export function useReminderClock() {
  const [now,setNow] = useState(Date.now)
  useEffect(()=>{
    let timer:number
    const tick=()=>{
      window.clearTimeout(timer)
      setNow(Date.now())
      if (!document.hidden) timer=window.setTimeout(tick,60000-Date.now()%60000+10)
    }
    tick()
    document.addEventListener('visibilitychange',tick)
    return ()=>{ window.clearTimeout(timer); document.removeEventListener('visibilitychange',tick) }
  },[])
  return now
}
