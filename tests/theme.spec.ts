import { devices, expect, test } from '@playwright/test'

test.use({ ...devices['Pixel 7'], colorScheme: 'dark', reducedMotion: 'reduce' })

test('the wordmark and scheduler follow the studio palette in both themes', async ({ page, request }, testInfo) => {
  await page.addInitScript(() => {
    localStorage.setItem('loam-v1:local-open', 'true')
    localStorage.setItem('loam-v1:tour', 'completed')
  })
  await page.goto('/')

  for (const [mode, ink] of [['Light', '#1F554E'], ['Dark', '#B7E4D2']] as const) {
    await page.getByRole('button', { name: 'Open navigation' }).click()
    await page.getByRole('button', { name: 'Open Settings' }).click()
    await page.getByRole('group', { name: 'Theme' }).getByRole('button', { name: mode, exact: true }).click()
    if (mode === 'Dark') {
      await page.getByRole('button', { name: /accent$/ }).nth(1).click()
    }
    await page.goto('/#calendar')
    const logo = page.locator('img.loam-header-wordmark')
    await expect(logo).toHaveJSProperty('complete', true)
    const logoAsset = await request.get((await logo.getAttribute('src'))!)
    expect(await logoAsset.text()).toContain(ink)

    await page.getByRole('button', { name: 'Plan a release' }).click()
    const planner = page.getByRole('dialog', { name: 'Plan a release' })
    await planner.getByLabel('Release title').fill('Outline the next creator update')
    const expectedAccent = await planner.evaluate(el => getComputedStyle(el).getPropertyValue('--studio-accent').trim())
    await expect(planner.getByRole('button', { name: 'Schedule release' })).toHaveCSS('background-color',
      `rgb(${expectedAccent.slice(1).match(/../g)!.map(channel => parseInt(channel, 16)).join(', ')})`)
    await page.screenshot({ path: testInfo.outputPath(`loam-palette-${mode.toLowerCase()}.png`) })
    await planner.getByRole('button', { name: 'Close scheduling' }).click()
  }
})

test('Android uses the same palettes for explicit and system themes', async ({ page, context }) => {
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setAutoDarkModeOverride', { enabled: true })
  await page.addInitScript(() => localStorage.setItem('loam-v1:local-open', 'true'))
  await page.goto('/')
  await page.addStyleTag({ content: '* { transition: none !important; }' })
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('button', { name: 'Open Settings' }).click()
  const theme = page.getByRole('group', { name: 'Theme' })
  const root = page.locator('html')
  const appearance = async (mode: 'light' | 'dark') => {
    await expect(root).toHaveAttribute('data-theme', mode)
    await expect(root).toHaveCSS('color-scheme', mode + ' only')
    await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'only ' + mode)
    return page.getByRole('region', { name: 'Appearance' }).evaluate(panel => {
      const css = getComputedStyle(panel)
      const logo = document.querySelector('.loam-header-wordmark img, img.loam-header-wordmark')
      return [css.backgroundColor, css.color, css.getPropertyValue('--loam-feature'), logo?.getAttribute('src')]
    })
  }

  await theme.getByRole('button', { name: 'Light', exact: true }).click()
  const light = await appearance('light')
  await theme.getByRole('button', { name: 'Dark', exact: true }).click()
  const dark = await appearance('dark')
  expect(dark).not.toEqual(light)
  await theme.getByRole('button', { name: 'System', exact: true }).click()
  expect(await appearance('dark')).toEqual(dark)
  await page.emulateMedia({ colorScheme: 'light' })
  expect(await appearance('light')).toEqual(light)
  await page.goto('/#settings')
  await page.reload()
  await page.addStyleTag({ content: '* { transition: none !important; }' })
  await appearance('light')
  await page.emulateMedia({ colorScheme: 'dark' })
  expect(await appearance('dark')).toEqual(dark)
})

test('Samsung Home Screen launch advertises both schemes and follows the device theme', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    ...devices['Pixel 7'], baseURL, colorScheme: 'dark',
    userAgent: devices['Pixel 7'].userAgent.replace('Chrome/', 'SamsungBrowser/29.0 Chrome/'),
  })
  try {
    const page = await context.newPage()
    await page.addInitScript(() => {
      localStorage.setItem('loam-v1:local-open', 'true')
      const matchMedia = window.matchMedia.bind(window)
      window.matchMedia = query => {
        const result = matchMedia(query)
        if (query.includes('display-mode: standalone')) {
          Object.defineProperty(result, 'matches', { value: true })
        }
        return result
      }
    })
    await page.goto('/#settings')
    const theme = page.getByRole('group', { name: 'Theme' })
    await theme.getByRole('button', { name: 'Light', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'light dark')
    await theme.getByRole('button', { name: 'System', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'light dark')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.emulateMedia({ colorScheme: 'light' })
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow')))
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  } finally {
    await context.close()
  }
})
