import { chromium, devices } from '@playwright/test'
import assert from 'node:assert/strict'
const browser = await chromium.launch()
try {
  for (const base of process.argv.slice(2)) {
    for (const device of ['Desktop Chrome', 'Pixel 7']) {
      const page = await browser.newPage(devices[device])
      const client = await page.context().newCDPSession(page)
      await client.send('Page.enable')
      await page.addInitScript(() => {
        localStorage.setItem('loam-v1:local-open','true')
        window.addEventListener('beforeinstallprompt', () => { window.receivedPrompt = true })
      })
      await page.goto(base)
      await page.waitForFunction(() => navigator.serviceWorker.controller)
      const result = await client.send('Page.getAppManifest')
      assert.deepEqual(result.errors, [])
      const manifest = JSON.parse(result.data)
      assert.equal(manifest.display, 'standalone')
      assert.equal(manifest.short_name, 'LOAM')
      assert.equal(new URL(manifest.scope, result.url).href, base)
      assert.equal(new URL(manifest.start_url, result.url).href, base)
      for (const icon of manifest.icons) {
        const size = await page.evaluate(async src => {
          const img = new Image()
          img.src = src
          await img.decode()
          return img.naturalWidth + 'x' + img.naturalHeight
        }, new URL(icon.src, result.url).href)
        if (icon.sizes !== 'any') assert.equal(size, icon.sizes)
      }
      await page.getByLabel('Open navigation').waitFor()
      const errors = (await client.send('Page.getInstallabilityErrors')).installabilityErrors
      console.log(base, device, 'eligibility', JSON.stringify(errors), 'native event', await page.evaluate(() => !!window.receivedPrompt))
      if (errors.length) process.exitCode = 1
      // Headless Chromium does not provide an installed app window. Exercise
      // the standalone branch with controlled media state, never report an install.
      await page.addInitScript(() => {
        const original = window.matchMedia.bind(window)
        window.matchMedia = query => query.includes('display-mode: standalone') ? original('all') : original(query)
      })
      await page.reload()
      await page.getByLabel('Open navigation').click()
      await page.getByLabel('Open Settings').click()
      await page.locator('#theme-mode').waitFor()
      assert.equal(await page.evaluate(() => matchMedia('(display-mode: standalone)').matches), true)
      assert.equal(await page.getByText('Take LOAM with you').count(),0)
      await page.getByRole('button',{name:'Rhythm',exact:true}).click()
      await page.getByRole('heading',{name:'Publishing Rhythm'}).waitFor()
      await page.close()
    }
  }
} finally { await browser.close() }
