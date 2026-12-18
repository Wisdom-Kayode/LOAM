import { devices, expect, test } from '@playwright/test'

const iphone = process.env.LOAM_FLUTTER_WEBKIT === '1'
test.use({
  ...devices[iphone ? 'iPhone 16' : 'Pixel 7'],
  browserName: iphone ? 'webkit' : 'chromium',
  viewport: { width: 360, height: 800 },
  colorScheme: 'dark',
  serviceWorkers: 'block',
})

test.setTimeout(60000)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('loam-v1:local-open', 'true')
    localStorage.setItem('loam-v1:tour', 'completed')
    localStorage.setItem('loam-install-after', String(Date.now() + 86400000))
  })
})

test('capture keeps the core controls in view and uses an in-app discard prompt', async ({ page }, testInfo) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Capture a new idea' }).click()
  const editor = page.getByRole('dialog', { name: 'New idea' })
  await expect(editor.getByLabel('Idea title')).toBeInViewport()
  await expect(editor.getByLabel('Notes', { exact: true })).toBeInViewport()
  await expect(editor.getByRole('button', { name: 'Record Voice' })).toBeInViewport()
  await expect(editor.getByRole('button', { name: 'Save', exact: true })).toBeInViewport()
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('capture-mobile.png') })

  const title = editor.getByLabel('Idea title')
  await title.fill('A capture worth keeping')
  await editor.getByRole('button', { name: 'Close idea' }).click()
  const confirmation = page.getByRole('dialog', { name: 'Discard changes?' })
  await expect(confirmation).toBeVisible()
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('discard-mobile.png') })
  await confirmation.getByRole('button', { name: 'Keep editing' }).click()
  await expect(title).toHaveValue('A capture worth keeping')
  await editor.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByText('A capture worth keeping', { exact: true }).first().click()
  const reopened = page.getByRole('dialog', { name: 'Edit idea' })
  await reopened.getByText('Develop this idea').click()
  await reopened.getByRole('checkbox', { name: 'Opening chosen' }).check()
  expect(await reopened.getByRole('checkbox', { name: 'Opening chosen' }).evaluate(input => input.getBoundingClientRect().width)).toBeLessThan(24)
  await reopened.getByRole('button', { name: 'Close idea' }).click()
  await confirmation.getByRole('button', { name: 'Discard changes' }).click()
  await expect(reopened).toHaveCount(0)
})

test('scheduler fits long idea titles and can save a timed reminder', async ({ page }, testInfo) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Capture a new idea' }).click()
  const title = 'A very long title for an idea that must fit in the scheduler on a narrow phone '.repeat(2).trim()
  await page.getByLabel('Idea title').fill(title)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'Calendar', exact: true }).click()
  await page.getByRole('button', { name: 'Plan a post' }).click()
  const planner = page.getByRole('dialog', { name: 'Schedule a post' })
  const assertFits = async () => {
    await expect(planner.getByRole('button', { name: 'Schedule post' })).toBeInViewport()
    await expect.poll(() => planner.evaluate(el => ({ x: el.scrollWidth - el.clientWidth, y: el.scrollHeight - el.clientHeight }))).toEqual({ x: 0, y: 0 })
  }
  await assertFits()
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('schedule-existing-mobile.png') })
  await planner.getByRole('button', { name: 'New post' }).click()
  await assertFits()
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('schedule-new-mobile.png') })
  await planner.getByRole('button', { name: 'Use an idea' }).click()
  await planner.getByLabel('Time (optional)').fill('16:45')
  await planner.getByRole('checkbox', { name: 'Remind me in LOAM' }).check()
  await planner.getByRole('button', { name: 'Schedule post' }).click()
  await expect(planner).toHaveCount(0)
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('loam-v1:ideas') ?? '[]'))
  expect(stored.find((idea: { title: string }) => idea.title === title)).toMatchObject({
    scheduledTime: '16:45', reminderAt: expect.stringMatching(/T16:45$/),
  })
})

test('the splash and workspace use the same saved theme from first paint', async ({ page }) => {
  let resume = () => {}
  const releaseBundle = new Promise<void>(resolve => { resume = resolve })
  await page.route(/\/(src\/main\.tsx|assets\/index-[^/]+\.js)$/, async route => { await releaseBundle; await route.continue() })
  await page.goto('/', { waitUntil: 'commit' })
  await expect(page.locator('#boot-splash')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  resume()
  await expect(page.locator('#boot-splash')).toHaveCount(0)

  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('button', { name: 'Open Settings' }).click()
  await page.getByRole('group', { name: 'Theme' }).getByRole('button', { name: 'Dark', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  const reloadBundle = new Promise<void>(resolve => { resume = resolve })
  await page.route(/\/(src\/main\.tsx|assets\/index-[^/]+\.js)$/, async route => { await reloadBundle; await route.continue() })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.reload({ waitUntil: 'commit' })
  await expect(page.locator('#boot-splash')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('#boot-splash .boot-logo-dark')).toBeVisible()
  resume()
  await expect(page.locator('#boot-splash')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})
