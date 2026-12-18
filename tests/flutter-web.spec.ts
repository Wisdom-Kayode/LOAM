import { devices, expect, test } from '@playwright/test'

test.skip(process.env.LOAM_EXPECT_FLUTTER !== '1', 'Requires the Flutter Web preview build')

const safari = process.env.LOAM_FLUTTER_WEBKIT === '1'
test.use({ ...devices[safari ? 'iPhone 16' : 'Pixel 7'], browserName: safari ? 'webkit' : 'chromium', serviceWorkers: 'block' })

test.beforeEach(async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('loam-v1:local-open', 'true')
    localStorage.setItem('loam-v1:tour', 'completed')
    localStorage.setItem('loam-install-after', String(Date.now() + 86400000))
    const matchMedia = window.matchMedia.bind(window)
    window.matchMedia = (query) => {
      const media = matchMedia(query)
      if (query.includes('display-mode: standalone')) {
        Object.defineProperty(media, 'matches', { value: true })
      }
      return media
    }
  })
})

test('Flutter paints both charts while PWA navigation and capture remain usable', async ({page}, testInfo) => {
  test.setTimeout(60000)
  const errors: Error[] = []
  page.on('pageerror', (error) => errors.push(error))
  await page.goto('/')
  const mini = page.getByRole('region', {name:'Publishing Rhythm preview'})
  await expect(mini.locator('[data-rendered="true"]')).toBeVisible({timeout:25000})
  await mini.getByRole('button', {name:/Monthly performance/}).click()
  const details = page.getByRole('region', {name:'Monthly performance'})
  await expect(details.locator('[data-rendered="true"]')).toBeVisible()
  await expect(details.getByText('Your comparison starts next month.')).toBeVisible()
  await page.screenshot({path: testInfo.outputPath('publishing-rhythm.png')})
  await page.getByRole('button', {name:'Calendar',exact:true}).click()
  await expect(page.getByRole('region', {name:'Publishing calendar'})).toBeVisible()
  await page.getByRole('button', {name:'Today',exact:true}).click()
  await expect(mini.locator('[data-rendered="true"]')).toBeVisible()
  await page.getByRole('button', {name:'Capture a new idea'}).click()
  await page.getByLabel('Idea title').fill('Flutter preview smoke')
  await page.getByRole('button', {name:'Save',exact:true}).click()
  await expect(page.getByText('Flutter preview smoke',{exact:true}).first()).toBeVisible()
  expect(errors).toEqual([])
})

test('blocked Flutter downloads leave the SVG chart and install metadata intact', async ({page,request}) => {
  await page.route('**/flutter-ui/**', route => route.abort())
  await page.goto('/')
  const mini = page.getByRole('region', {name:'Publishing Rhythm preview'})
  await expect(mini.locator('svg.rhythm-chart')).toBeVisible()
  await mini.getByRole('button', {name:/Monthly performance/}).click()
  await expect(page.getByRole('region', {name:'Monthly performance'}).locator('svg.rhythm-chart')).toBeVisible()
  const manifest = await request.get('/manifest.webmanifest')
  expect(manifest.ok()).toBe(true)
  expect(await manifest.json()).toMatchObject({display:'standalone',start_url:'./'})
})

test('installed shell reloads offline with the SVG chart', async ({ browser, baseURL }) => {
  test.skip(safari, 'The service-worker offline check runs in Chromium')
  const context = await browser.newContext({ ...devices['Pixel 7'], baseURL, serviceWorkers: 'allow' })
  try {
    const page = await context.newPage()
    await page.addInitScript(() => {
      localStorage.setItem('loam-v1:local-open', 'true')
      localStorage.setItem('loam-install-after', String(Date.now() + 86400000))
    })
    await page.route('**/flutter-ui/**', route => route.abort())
    await page.goto('/#streak')
    await expect(page.getByRole('region', { name: 'Monthly performance' })).toBeVisible()
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByRole('region', { name: 'Monthly performance' }).locator('svg.rhythm-chart')).toBeVisible()
    await expect(page.getByText(/You are offline/)).toBeVisible()
  } finally {
    await context.close()
  }
})
