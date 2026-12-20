import { chromium, webkit, devices } from '@playwright/test'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import assert from 'node:assert/strict'

// Serve a real build so worker requests see the same failures as the page.
const root = resolve('dist')
const types = {'.css':'text/css','.js':'application/javascript','.html':'text/html; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json'}
let optionalFailures = 0
let stalled = true
const server = createServer((req,res)=>{
  const path = new URL(req.url,'http://localhost').pathname
  const file = resolve(root, '.'+(path==='/'?'/index.html':path))
  if (!file.startsWith(root+sep)) return res.writeHead(404).end()
  if (path.endsWith('.css') && stalled) { res.setTimeout(15000,()=>res.destroy()); return }
  if (path.includes('/TrashScreen-') && ++optionalFailures<=2) return res.writeHead(503).end()
  try {
    const body = readFileSync(file)
    res.writeHead(200,{'Content-Type':types[extname(file)] || 'application/octet-stream'})
    res.end(body)
  } catch { res.writeHead(404).end() }
})
await new Promise(done=>server.listen(0,'127.0.0.1',done))
const url='http://127.0.0.1:'+server.address().port
try {
  for(const engine of [chromium,webkit]){
    const browser=await engine.launch({timeout:90000})
    try {
      const p=await browser.newPage({...devices[engine===webkit?'iPhone 16':'Pixel 7']})
      p.setDefaultTimeout(60000)
      await p.route('https://**/*',route=>route.abort())
      stalled=true
      optionalFailures=0
      await p.goto(url,{waitUntil:'commit'})
      await p.locator('#boot-recovery').waitFor({state:'visible'})
      console.log(engine.name(),'recovery visible with stylesheet stalled')
      stalled=false
      await p.getByText('Reload app',{exact:true}).click()
      await p.locator('#boot-splash').waitFor({state:'detached'})
      await p.locator('#root button').first().waitFor()
      await p.waitForFunction(()=>!!navigator.serviceWorker.controller)
      console.log(engine.name(),'welcome and worker ready')
      for(let i=0;i<100 && optionalFailures<2;i++) await p.waitForTimeout(250)
      assert.ok(optionalFailures>=2)
      await p.evaluate(()=>window.dispatchEvent(new Event('online')))
      await p.waitForFunction(async()=> (await Promise.all((await caches.keys()).map(async name=>(await (await caches.open(name)).keys()).some(r=>r.url.includes('/TrashScreen-'))))).some(Boolean))
      await p.context().setOffline(true)
      await p.reload({waitUntil:'domcontentloaded'})
      await p.locator('#boot-splash').waitFor({state:'detached'})
      await p.locator('#root button').first().waitFor()
      console.log(engine.name(),'optional retry and offline reload passed')
    } finally {server.closeAllConnections();await browser.close()}
  }
} finally {server.closeAllConnections();server.close()}
