import { chromium } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
const source = await readFile('public/logos/loam-icon-light.svg', 'base64')
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  for (const size of [180, 192, 512]) {
    const data = await page.evaluate(async ({ source, size }) => {
      const icon = new Image()
      icon.src = 'data:image/svg+xml;base64,' + source
      await icon.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      canvas.getContext('2d').drawImage(icon, 0, 0, size, size)
      return canvas.toDataURL().split(',')[1]
    }, { source, size })
    await writeFile('public/logos/loam-' + size + '.png', Buffer.from(data, 'base64'))
  }
} finally { await browser.close() }
