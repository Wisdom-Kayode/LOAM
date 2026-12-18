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

test('weekly goal uses touch controls and stays in sync with Settings', async ({ page }, testInfo) => {
  await page.goto('/#streak')
  const goal = page.getByRole('group', { name: 'Weekly goal' })
  const minus = goal.getByRole('button', { name: 'Decrease weekly goal' })
  const plus = goal.getByRole('button', { name: 'Increase weekly goal' })
  await expect(goal.getByLabel('Posts per week')).toHaveText('3')
  await expect(goal.locator('input, [contenteditable]')).toHaveCount(0)
  await plus.tap()
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '4')
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('publishing-goal.png') })
  await minus.tap()
  await minus.tap()
  await minus.tap()
  await expect(minus).toBeDisabled()
  await page.reload()
  await expect(goal.getByLabel('Posts per week')).toHaveText('1')
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('button', { name: 'Open Settings' }).click()
  await plus.tap()
  await expect(goal.getByLabel('Posts per week')).toHaveText('2')
  await page.goto('/#streak')
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '2')
})

test('Today places the Idea Bank title and counts together', async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('loam-v1:ideas', JSON.stringify([
    { id: 'test-idea-a', title: 'A short idea', note: '', tags: [], status: 'seed', createdAt: '2026-12-17' },
    { id: 'test-idea-b', title: 'Another idea', note: '', tags: [], status: 'sprouting', createdAt: '2026-12-17' },
    { id: 'test-idea-c', title: 'Idea three', note: '', tags: [], status: 'seed', createdAt: '2026-12-17' },
  ])))
  await page.goto('/')
  const card = page.getByRole('button', { name: /Idea Bank 3 ideas 0 ready to film/i })
  await expect(card).toBeVisible()
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('today-cards.png') })
  await card.tap()
  await expect(page.getByRole('heading', { name: 'Idea bank' })).toBeVisible()
})

test('Idea Bank keeps all five filters on one row and filters by stage', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.addInitScript(() => localStorage.setItem('loam-v1:ideas', JSON.stringify([
    { id: 'filter-a', title: 'Fresh thought', note: '', tags: [], status: 'seed', createdAt: '2026-12-17' },
    { id: 'filter-b', title: 'Work in progress', note: '', tags: [], status: 'sprouting', createdAt: '2026-12-17' },
    { id: 'filter-c', title: 'Ready for a take', note: '', tags: [], status: 'scripted', createdAt: '2026-12-17' },
    { id: 'filter-d', title: 'Already published', note: '', tags: [], status: 'posted', createdAt: '2026-12-17' },
  ])))
  await page.goto('/#ideas')
  const filters = page.getByRole('group', { name: 'Idea stage' })
  await expect(filters.getByRole('button')).toHaveCount(5)
  await expect(page.locator('.loam-idea-card')).toHaveCount(4)
  expect(await filters.getByRole('button').evaluateAll(buttons => new Set(buttons.map(button => button.getBoundingClientRect().top)).size)).toBe(1)
  expect(await filters.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('idea-bank-filters.png') })
  for (const [name, title] of [
    ['Seeds', 'Fresh thought'], ['Drafting', 'Work in progress'],
    ['Scripted', 'Ready for a take'], ['Posted', 'Already published'],
  ]) {
    const button = filters.getByRole('button', { name: name + ' 1' })
    await button.tap()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.loam-idea-card')).toHaveCount(1)
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
  }
  await filters.getByRole('button', { name: 'All ideas 4' }).tap()
  await expect(page.locator('.loam-idea-card')).toHaveCount(4)
})

test('Capture separates the native date and time fields on small screens', async ({page}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', {name: 'Capture a new idea'}).click()
  const editor = page.getByRole('dialog', {name: 'New idea'})
  await editor.getByText('Schedule', {exact: true}).click()
  const date = editor.locator('input[type="date"]')
  const time = editor.locator('input[type="time"]')
  const a = await date.boundingBox()
  const b = await time.boundingBox()
  expect(a).not.toBeNull()
  expect(b).not.toBeNull()
  expect(b!.x - (a!.x + a!.width)).toBeGreaterThanOrEqual(11)
  await page.screenshot({animations: 'disabled', path: testInfo.outputPath('capture-schedule.png')})
  await page.setViewportSize({ width: 320, height: 740 })
  const narrowDate = await date.boundingBox()
  const narrowTime = await time.boundingBox()
  expect(narrowTime!.y - (narrowDate!.y + narrowDate!.height)).toBeGreaterThanOrEqual(11)
})
