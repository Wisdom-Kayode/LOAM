// Run after npm run build. Supply the Vosk sample from
// https://github.com/alphacep/vosk-api/blob/master/python/example/test.wav
// as output/speech.wav. Set IOS=1 to exercise WebKit. When Web Audio is
// unavailable, only the transport is simulated, using decoded PCM frames.
import {chromium,webkit} from '@playwright/test'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {resolve,extname,sep} from 'node:path'
import assert from 'node:assert/strict'
const root=resolve('dist')
const types={'.js':'application/javascript','.css':'text/css','.html':'text/html','.gz':'application/octet-stream','.webp':'image/webp','.svg':'image/svg+xml'}
let downloads=0
let releaseModel
const gate=new Promise(resolve=>{releaseModel=resolve})
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost')
 if(url.pathname==='/api/home-screen-session')return res.writeHead(204).end()
 const file=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname))
 if(!file.startsWith(root+sep))return res.writeHead(404).end()
 try{
 const data=readFileSync(file)
 if(file.endsWith('.gz')){downloads++;await gate}
 if(file.includes('vosk-')||file.endsWith('.gz'))console.log(url.pathname)
 res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Content-Length':data.length})
 res.end(data)
 }catch{res.writeHead(404).end()}
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const browser=await (process.env.IOS?webkit:chromium).launch()
try{
 const p=await browser.newPage()
 p.on('pageerror',e=>console.log('error',e.message.slice(0,170)))
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,170))})
 await p.addInitScript(wav=>{
 localStorage.setItem('loam-v1:local-open','true')
 localStorage.setItem('loam-v1:tour','completed')
 Object.defineProperty(navigator,'userAgent',{value:'iPhone'})
 Object.defineProperty(navigator,'standalone',{value:true})
 Object.defineProperty(window,'SpeechRecognition',{value:class {start(){throw new Error('iPhone must bypass native speech')}}})
 window.micRequests=0
 Object.defineProperty(window,'webkitSpeechRecognition',{value:undefined})
 Object.defineProperty(window,'MediaRecorder',{value:undefined})
 const simulated=!window.AudioContext
 if(simulated){
   window.AudioContext=class {
    sampleRate=16000
    audioWorklet={addModule:async()=>{}}
    async resume(){}
    async close(){}
    createMediaStreamSource(){return {connect(){},disconnect(){}}}
   }
   window.AudioWorkletNode=class {
    constructor(){this.port=window.port={postMessage:()=>this.port.onmessage({data:null})}}
    connect(){}
    disconnect(){}
   }
 }
 if(!navigator.mediaDevices)Object.defineProperty(navigator,'mediaDevices',{value:{}}); navigator.mediaDevices.getUserMedia=async()=>{
 window.micRequests++
 if(simulated){
   window.playSample=()=>{
     const bytes=Uint8Array.from(atob(wav),c=>c.charCodeAt(0))
     const pcm=Float32Array.from(new Int16Array(bytes.buffer,44),x=>x/32768)
     for(let i=0;i<pcm.length;i+=4096)window.port.onmessage({data:pcm.slice(i,i+4096)})
   }
   return {getTracks:()=>[],getAudioTracks:()=>[{}]}
 }
 const audio=new AudioContext()
 await audio.resume()
 const dest=audio.createMediaStreamDestination()
 const src=audio.createBufferSource()
 src.buffer=await audio.decodeAudioData(Uint8Array.from(atob(wav),c=>c.charCodeAt(0)).buffer)
 src.connect(dest)
 window.playSample=()=>src.start()
 return dest.stream
 }
 },readFileSync('output/speech.wav').toString('base64'))
 p.setDefaultTimeout(60000)
 await p.route('https://**/*',r=>r.abort());await p.goto('http://127.0.0.1:'+server.address().port)
 console.log('checking worker');await p.waitForFunction(()=>navigator.serviceWorker.controller);console.log('ready')
 for(const offline of [false,true]){
 if(offline){await p.context().setOffline(true);await p.reload({waitUntil:'domcontentloaded'})}
 await p.getByLabel('Capture a new idea').click()
 if(!offline){
   for(let n=0;n<150 && !downloads;n++)await p.waitForTimeout(100)
   assert.equal(downloads,1)
   assert.equal(await p.evaluate(()=>window.micRequests),0)
 }
 await p.getByText('Speech to Text',{exact:true}).click()
 await p.waitForFunction(()=>/^Listening|couldn’t|Couldn’t|disconnected/.test(document.querySelector('.loam-dictation')?.textContent||''))
 const label=await p.locator('.loam-dictation').innerText()
 console.log(label)
 assert.match(label,/^Listening/)
 await p.evaluate(()=>window.playSample())
 await p.waitForTimeout(9400)
 await p.getByText('Stop dictation').click()
 releaseModel()
 await p.getByText('Speech to Text',{exact:true}).waitFor()
 const words=await p.locator('.loam-idea-notes').inputValue()
 console.log({offline,words,downloads})
 assert.match(words,/one zero/)
 assert.match(words,/eight zero three/)
 assert.equal(downloads,1)
 await p.getByRole('button',{name:'Save',exact:true}).click()
 }
}finally{server.closeAllConnections();server.close();await browser.close()}
