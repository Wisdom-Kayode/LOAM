import { createClient } from 'npm:@supabase/supabase-js@2.89.0'
import webpush from 'npm:web-push@3.6.7'

const config:Record<string,string> = {PUSH_CONTACT:'https://loam-pearl.vercel.app'}
const env = (name:string) => config[name] || Deno.env.get(name) || ''
async function loadConfig() {
  if (env('PUSH_PRIVATE_KEY') && env('REMINDER_CRON_SECRET')) return
  let {data,error}=await admin.rpc('loam_push_config')
  if (!error && data?.secret && !data.pair) {
    const init=await admin.rpc('loam_push_config',{candidate:webpush.generateVAPIDKeys()})
    data=init.data
  }
  if (!data?.pair || !data.secret) throw Error('Push configuration unavailable')
  config.PUSH_PUBLIC_KEY=data.pair.publicKey
  config.PUSH_PRIVATE_KEY=data.pair.privateKey
  config.REMINDER_CRON_SECRET=data.secret
}
const admin = createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{
  auth:{persistSession:false,autoRefreshToken:false}
})
const cors = {
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
  'Cache-Control':'no-store',
}
const reply = (status:number,body:object={}) => Response.json(body,{status,headers:cors})

function endpointOK(value:string) {
  const url = new URL(value)
  return url.protocol==='https:' && !url.username && !url.password && !url.port &&
    (['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'].includes(url.hostname)
      || url.hostname.endsWith('.notify.windows.com') || url.hostname.endsWith('.push.apple.com'))
}
type Job = { endpoint:string; keys:{auth:string;p256dh:string}; idea_id:string; advance:boolean;
  due_at:string; zone:string; title:string; send_at:string }
async function deliver(job:Job) {
  if(!endpointOK(job.endpoint)) return false
  const identity = {endpoint:job.endpoint,idea_id:job.idea_id,advance:job.advance,due_at:job.due_at}
  const tag = 'loam-' + job.idea_id + '-' + job.send_at
  const time = new Date(job.due_at).toLocaleTimeString('en-US',{timeZone:job.zone,hour:'numeric',minute:'2-digit'})
  const body = job.title + (job.advance ? ' · Tomorrow at ' : ' · Due at ') + time
  const request = webpush.generateRequestDetails({endpoint:job.endpoint,keys:job.keys},
    JSON.stringify({body,advance:job.advance,tag}), {
      TTL:Math.max(1,1800-Math.floor((Date.now()-Date.parse(job.send_at))/1000)),
      urgency:'high',
      vapidDetails:{subject:env('PUSH_CONTACT'),publicKey:env('PUSH_PUBLIC_KEY'),privateKey:env('PUSH_PRIVATE_KEY')},
    })
  const result = await fetch(job.endpoint,{method:'POST',headers:new Headers(request.headers),
    body:request.body,redirect:'error',signal:AbortSignal.timeout(8000)})
  if(result.status===404 || result.status===410) {
    await admin.from('loam_devices').delete().eq('endpoint',job.endpoint)
    return false
  }
  if (!result.ok) return false
  const {error}=await admin.from('loam_alerts').update({sent:true}).match(identity)
  return !error
}

Deno.serve(async req=>{
  if(req.method==='OPTIONS') return new Response(null,{headers:cors})
  if(req.method!=='POST') return reply(405)
  try {
    if(req.headers.has('x-reminder-secret')){
      await loadConfig()
      if(!env('REMINDER_CRON_SECRET') || req.headers.get('x-reminder-secret')!==env('REMINDER_CRON_SECRET')) return reply(401)
      if (new URL(req.url).searchParams.has('probe')) {
        const request=webpush.generateRequestDetails({endpoint:'https://fcm.googleapis.com/fixture',keys:{
          p256dh:webpush.generateVAPIDKeys().publicKey,auth:'AAAAAAAAAAAAAAAAAAAAAA'
        }},'fixture',{vapidDetails:{subject:env('PUSH_CONTACT'),publicKey:env('PUSH_PUBLIC_KEY'),privateKey:env('PUSH_PRIVATE_KEY')}})
        return reply(request.body?.length ? 200 : 503,{ready:!!request.body?.length})
      }
      if(!env('PUSH_CONTACT') || !env('PUSH_PRIVATE_KEY') || !env('PUSH_PUBLIC_KEY')) return reply(503)
      const {data,error}=await admin.rpc('loam_claim_alerts')
      if(error) return reply(503)
      const results=await Promise.allSettled((data as Job[]).map(deliver))
      const sent=results.filter(r=>r.status==='fulfilled' && r.value).length
      return reply(sent===results.length ? 200 : 502,{sent,attempted:results.length})
    }
    const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
    if(!token) return reply(401)
    const {data:{user},error}=await admin.auth.getUser(token)
    if(error || !user) return reply(401)
    const {subscription,zone,remove}=await req.json()
    if(typeof remove==='string'){
      const {error}=await admin.from('loam_devices').delete().eq('owner_id',user.id).eq('endpoint',remove)
      return reply(error?503:200)
    }
    await loadConfig()
    if(!env('PUSH_PUBLIC_KEY') || !env('PUSH_PRIVATE_KEY') || !env('PUSH_CONTACT') || !env('REMINDER_CRON_SECRET')) return reply(503)
    const {endpoint,keys}=subscription??{}
    if(typeof endpoint!=='string' || endpoint.length>1500 || !endpointOK(endpoint) ||
      !/^[\w-]{87}$/.test(keys?.p256dh) || !/^[\w-]{22}$/.test(keys?.auth) || typeof zone!=='string') return reply(400)
    new Intl.DateTimeFormat('en',{timeZone:zone})
    const result=await admin.from('loam_devices').upsert({
      owner_id:user.id,endpoint,keys:{auth:keys.auth,p256dh:keys.p256dh},zone
    })
    if(result.error) return reply(503)
    return reply(200,{registered:true})
  } catch (error) { console.error('post-reminders',error instanceof Error ? error.name : 'unknown'); return reply(400) }
})
