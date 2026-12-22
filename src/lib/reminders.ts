import { useEffect, useState } from 'react'
import type { Idea } from '../types'

export function reminderDateTime(at:number, zone?:string) {
  const options: Intl.DateTimeFormatOptions = {
    dateStyle:'medium', timeStyle:'short', hourCycle:'h23',
  }
  try { return new Date(at).toLocaleString(undefined, {...options, timeZone:zone}) }
  catch { return new Date(at).toLocaleString(undefined, options) }
}

export function deviceScheduleZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

export function scheduleZoneLabel(zone = deviceScheduleZone()) {
  return zone === 'UTC' || zone === 'Etc/UTC' ? 'UTC' : zone.replace(/_/g, ' ')
}

export function reminderTimeLabel(time?: string) {
  const match = time?.match(/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/)
  return match ? match[1] + ':' + match[2] : '09:00'
}

export function scheduledTimeLabel(idea: Idea) {
  return reminderTimeLabel(idea.scheduledTime) + (idea.scheduleZone ? ' (' + scheduleZoneLabel(idea.scheduleZone) + ')' : '')
}

export function withSchedule(idea:Idea, date?:string, time?:string):Idea {
  time = time ? reminderTimeLabel(time) : undefined
  const local = date ? date + 'T' + (time || '09:00') : undefined
  const result = {...idea, scheduledFor: date || undefined, scheduledTime: time || undefined,
    reminderAt:local, scheduledAlerts:undefined, scheduleZone:undefined}
  if (!local) return result
  const due = new Date(local)
  const advance = new Date(due)
  advance.setDate(advance.getDate()-1)
  return {...result, scheduleZone:deviceScheduleZone(),
    scheduledAlerts:{local, advance:advance.toISOString(), due:due.toISOString()}}
}

export function remindersFor(item:Idea) {
  if (item.isDeleted || item.status === 'posted') return []
  const local = item.scheduledFor ? item.scheduledFor + 'T' + reminderTimeLabel(item.scheduledTime) : item.reminderAt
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
