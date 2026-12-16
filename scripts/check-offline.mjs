// Run against an active Vite production preview. Uses an isolated Chromium profile.
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'

const browser = await chromium.launch()
try {
  for (const base of process.argv.slice(2).length ? process.argv.slice(2) : ['http://127.0.0.1:4173/']) {
    const page = await browser.newPage()
    try {
      await page.goto(base)
      await page.waitForFunction(() => navigator.serviceWorker.controller)
      await page.evaluate(() => localStorage.setItem('loam-v1:local-open', 'true'))
      await page.context().setOffline(true)
      await page.reload()
      await page.getByLabel('Open navigation').click()
      await page.getByLabel('Open Settings').click()
      for (const theme of ['dark', 'light']) {
        await page.getByRole('button',{name:theme[0].toUpperCase()+theme.slice(1),exact:true}).click()
        await page.waitForFunction(t => ['.loam-header-wordmark', '.loam-drawer-wordmark'].every(selector => {
          const logo = document.querySelector(selector)
          return logo?.src.endsWith('/logos/loam-wordmark-' + t + '.svg') && logo.naturalWidth > 0
        }), theme)
        await page.evaluate(async t => {
          const icon = new Image()
          icon.src = './logos/loam-icon-' + t + '.svg'
          await icon.decode()
        }, theme)
      }
      const avatar = page.locator('.loam-ai-float img')
      await avatar.evaluate(img => img.decode())
      assert.equal(await avatar.evaluate(img => img.naturalWidth), 1254)
      const start = await page.evaluate(async () => {
        const url = document.querySelector('link[rel=manifest]').href
        const manifest = await (await fetch(url)).json()
        const images = [...manifest.icons.map(icon => new URL(icon.src, url).href), './loam-assistant.svg', './favicon.svg']
        for (const src of images) {
          const image = new Image()
          image.src = src
          await image.decode()
        }
        return new URL(manifest.start_url, url).href
      })
      assert.equal(start, new URL(base).href)
      console.log('Offline reload and assets passed', base)
    } finally { await page.close() }
  }
} finally { await browser.close() }
