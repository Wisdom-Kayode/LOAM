// Isolated sender and service-worker contract. No requests leave the test.
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {stripTypeScriptTypes} from 'node:module'
import assert from 'node:assert/strict'
const require=createRequire(process.cwd()+'/output/reminder-tools/package.json')
const push=require('web-push')
const vapid=push.generateVAPIDKeys()
const keys={PUSH_CONTACT:'https://loam-pearl.vercel.app',PUSH_PUBLIC_KEY:vapid.publicKey,PUSH_PRIVATE_KEY:vapid.privateKey,REMINDER_CRON_SECRET:'fixture'}
let handler,message,sent=false,notification,opened
const job={endpoint:'https://fcm.googleapis.com/fake',keys:{auth:'AAAAAAAAAAAAAAAAAAAAAA',p256dh:push.generateVAPIDKeys().publicKey},
  idea_id:'fixture',advance:true,due_at:'2030-01-02T12:00:00Z',send_at:'2030-01-01T12:00:00Z',title:'Demo',zone:'UTC'}
const admin={rpc:async()=>({data:[job]}),from:()=>({update:()=>({match:()=>{sent=true;return {}}})})}
const source=readFileSync('supabase/functions/post-reminders/index.ts','utf8').replace(/^.*import .*$/gm,'')
vm.runInNewContext(stripTypeScriptTypes(source),{
  console, Deno:{env:{get:k=>keys[k]},serve:fn=>handler=fn},createClient:()=>admin,Response,URL,Headers,AbortSignal,
  webpush:{generateRequestDetails:(sub,data,options)=>{
    message=JSON.parse(data)
    return push.generateRequestDetails(sub,data,options)
  }},
  fetch:async(url,opts)=>{
    assert.equal(url,job.endpoint)
    assert.ok(opts.body.length>0)
    assert.ok(opts.headers.has('authorization'))
    return new Response(null,{status:201})
  }
})
const request=secret=>new Request('https://example.invalid',{method:'POST',headers:{'x-reminder-secret':secret}})
assert.equal((await handler(request('bad'))).status,401)
assert.equal((await handler(request('fixture'))).status,200)
assert.ok(sent)
const listeners={}
const self={registration:{scope:'https://example.invalid/',showNotification:(title,data)=>notification={title,...data}},
  addEventListener:(name,fn)=>listeners[name]=fn,
  clients:{matchAll:async()=>[],openWindow:url=>opened=url}}
vm.runInNewContext(readFileSync('public/sw.js','utf8'),{self,URL})
listeners.push({data:{json:()=>message},waitUntil:()=>{}})
assert.match(notification.body,/Demo.*Tomorrow/)
let promise
listeners.notificationclick({notification:{close(){}},waitUntil:p=>promise=p})
await promise
assert.equal(opened,'https://example.invalid/#calendar')
console.log('Sender authentication, Web Push payload, notification and Calendar routing passed')
