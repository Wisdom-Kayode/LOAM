// Run after npm run build with a WAV clip containing spoken words.
// node tests/recorded-dictation.mjs output/speech.wav
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { chromium } from '@playwright/test'

const sample = process.argv[2]
assert.ok(sample, 'Pass a WAV sample for the browser microphone fixture.')
const root = resolve('dist')
const types = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript',
  '.wasm': 'application/wasm', '.css': 'text/css', '.svg': 'image/svg+xml' }
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname
  const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname))
  if (!file.startsWith(root + sep)) return response.writeHead(404).end()
  try {
    const info = await stat(file)
    if (!info.isFile()) return response.writeHead(404).end()
    response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Content-Length': info.size })
    createReadStream(file).pipe(response)
  } catch { response.writeHead(404).end() }
})

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
let browser
try {
  browser = await chromium.launch({
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
      '--use-file-for-fake-audio-capture=' + resolve(sample)],
  })
  for (const fallback of [false, true]) {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } })
    const page = await context.newPage()
    const origin = 'http://127.0.0.1:' + server.address().port
    let workerRequested = false
    const unexpectedWrites = []
    await page.addInitScript(() => {
      localStorage.setItem('loam-v1:local-open', 'true')
      localStorage.setItem('loam-v1:tour', 'completed')
      const getMic = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
      Object.defineProperty(window, 'fixtureMicRequests', { value: 0, writable: true })
      navigator.mediaDevices.getUserMedia = (...args) => { window.fixtureMicRequests++; return getMic(...args) }
    })
    await page.route('**/assets/whisper.worker-*.js', route => {
      workerRequested = true
      return fallback ? route.abort() : route.continue()
    })
    page.on('request', request => {
      if (/^https?:/.test(request.url()) && !['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
        unexpectedWrites.push(new URL(request.url()).pathname)
      }
    })
    await page.goto(origin)
    await page.getByLabel('Capture a new idea').click()
    const notes = page.getByRole('textbox', { name: 'Notes', exact: true })
    await notes.fill('Existing note.')
    await page.getByText('Speech to Text', { exact: true }).click()
    await page.getByText('Listening… Speak now.').waitFor()
    await new Promise(resolve => setTimeout(resolve, 10000))
    const stop = page.getByText('Stop dictation', { exact: true })
    assert.ok(await stop.isEnabled())
    assert.equal(await notes.inputValue(), 'Existing note.')
    await stop.click()
    if (fallback) await page.getByText('Using offline dictation…').waitFor()
    else await page.getByText('Transcribing on this device…').waitFor()
    await page.getByText('Speech to Text', { exact: true }).waitFor({ timeout: 270000 })
    const text = await notes.inputValue()
    assert.ok(workerRequested)
    assert.ok((await page.locator('.loam-dictation').count()) === 0)
    assert.equal(await page.evaluate(() => window.fixtureMicRequests), 1)
    assert.ok(text.startsWith('Existing note. ') && text.length > 25, text)
    assert.deepEqual(unexpectedWrites, [])
    console.log(fallback ? 'Vosk saved the same capture after forced Whisper failure' : 'Whisper appended a transcript after Stop')
    await context.close()
  }
} finally {
  await browser?.close()
  server.closeAllConnections()
  server.close()
}
