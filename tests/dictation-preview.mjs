// Build first, then run with a short, non-sensitive WAV sample:
// node tests/dictation-preview.mjs output/speech.wav
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { chromium } from '@playwright/test'

const sample = process.argv[2]
assert.ok(sample, 'Pass a WAV sample for the browser microphone fixture.')
const root = resolve('dist')
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }
const server = createServer(async (request, response) => {
  const file = resolve(root, '.' + new URL(request.url, 'http://localhost').pathname)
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
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  page.on('pageerror', error => console.error(error.message))
  await page.goto('http://127.0.0.1:' + server.address().port + '/dictation-preview.html')
  await page.getByRole('button', { name: 'Start dictation' }).click()
  await page.getByText('Listening. Tap Stop when you’re finished.').waitFor()
  // The sample contains pauses. Verify the browser keeps recording across them.
  await new Promise(resolve => setTimeout(resolve, 10000))
  assert.ok(await page.getByRole('button', { name: 'Stop', exact: true }).isEnabled())
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  for (const id of ['whisper', 'vosk']) {
    if (id === 'vosk') await page.getByRole('button', { name: 'Run Vosk' }).click()
    await page.waitForFunction(id => document.getElementById(id).textContent ||
      !document.getElementById('error').hidden, id, { timeout: 235000 })
    assert.ok(await page.locator('#error').isHidden(), await page.locator('#error').textContent())
    const result = await page.locator('#' + id).textContent()
    assert.ok(result && result !== 'No speech recognized.', id + ' should produce a transcript')
    console.log(id + ' sample transcript: ' + result)
  }
} finally {
  await browser?.close()
  server.close()
}
