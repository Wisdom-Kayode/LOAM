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
  await reopened.getByRole('checkbox', { name: 'Starting point chosen' }).check()
  expect(await reopened.getByRole('checkbox', { name: 'Starting point chosen' }).evaluate(input => input.getBoundingClientRect().width)).toBeLessThan(24)
  await reopened.getByRole('button', { name: 'Close idea' }).click()
  await confirmation.getByRole('button', { name: 'Discard changes' }).click()
  await expect(reopened).toHaveCount(0)
})

test('scheduler fits long idea titles and can save a timed reminder', async ({ page }, testInfo) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Capture a new idea' }).click()
  const title = 'A very long title for an idea that must fit in the scheduler on a narrow phone '.repeat(2).trim()
  await page.getByLabel('Idea title').fill(title)
  expect((await page.getByLabel('Idea title').boundingBox())!.height).toBeGreaterThan(55)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'Calendar', exact: true }).click()
  await page.getByRole('button', { name: 'Plan a release' }).click()
  const planner = page.getByRole('dialog', { name: 'Plan a release' })
  await expect(planner.locator('select:not([aria-label]) option')).toHaveText(/…$/)
  const assertFits = async () => {
    await expect(planner.getByRole('button', { name: 'Schedule release' })).toBeInViewport()
    await expect.poll(() => planner.evaluate(el => ({ x: el.scrollWidth - el.clientWidth, y: el.scrollHeight - el.clientHeight }))).toEqual({ x: 0, y: 0 })
  }
  await assertFits()
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('schedule-existing-mobile.png') })
  await planner.getByRole('button', { name: 'New release' }).click()
  await assertFits()
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('schedule-new-mobile.png') })
  await planner.getByRole('button', { name: 'Use an idea' }).click()
  expect((await planner.locator('.loam-minute').boundingBox())!.width).toBeLessThanOrEqual(104)
  await planner.getByLabel('Hour',{exact:true}).selectOption('16')
  await planner.getByLabel('Minute',{exact:true}).selectOption('45')
  await expect(planner.getByText(/Reminders the day before/)).toBeVisible()
  await planner.getByRole('button', { name: 'Schedule release' }).click()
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
  await expect(page.locator('#boot-splash')).toHaveCSS('background-color', 'rgb(244, 247, 255)')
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
  await expect(page.locator('#boot-splash')).toHaveCSS('background-color', 'rgb(17, 27, 37)')
  await expect.poll(() => page.locator('#boot-splash img').evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  resume()
  await expect(page.locator('#boot-splash')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})

test('system dark is applied before the entry module runs', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    localStorage.setItem('loam-launch-theme', 'system')
    localStorage.setItem('loam-v1:profile', JSON.stringify({ themeMode: 'system' }))
  })
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route(/\/(src\/main\.tsx|assets\/index-[^/]+\.js)$/, async route => { await held; await route.continue() })
  await page.goto('/', { waitUntil: 'commit' })
  try {
    const boot = page.locator('#boot-splash')
    await expect(boot).toHaveCSS('background-color', 'rgb(17, 27, 37)')
    await expect(boot.locator('.padi-loading-balls span').first()).toHaveCSS('animation-name', 'none')
    await expect(page.locator('#root')).toBeEmpty()
  } finally { release() }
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
  const card = page.getByRole('button', { name: /Idea Bank 3 ideas 0 drafts ready/i })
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
    ['Draft ready', 'Ready for a take'], ['Published', 'Already published'],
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
  const time = editor.locator('.loam-minute')
  const a = await date.boundingBox()
  const b = await time.boundingBox()
  expect(a).not.toBeNull()
  expect(b!.width).toBeLessThanOrEqual(104)
  expect((await editor.boundingBox())!.x + (await editor.boundingBox())!.width - b!.x - b!.width).toBeGreaterThanOrEqual(15)
  expect(b!.x - (a!.x + a!.width)).toBeGreaterThanOrEqual(11)
  await page.screenshot({animations: 'disabled', path: testInfo.outputPath('capture-schedule.png')})
  await page.setViewportSize({ width: 320, height: 740 })
  const narrowDate = await date.boundingBox()
  const narrowTime = await time.boundingBox()
  expect(narrowTime!.y - (narrowDate!.y + narrowDate!.height)).toBeGreaterThanOrEqual(11)
})

test('monthly performance distinguishes both months and lets you inspect a date', async ({page}, testInfo) => {
  await page.clock.setFixedTime(new Date(2026, 11, 18, 12))
  await page.addInitScript(() => {
    localStorage.setItem('loam-v1:ideas', JSON.stringify([
      {id:'previous-post', title:'Previous month post', createdAt:'2026-11-03', postedAt:'2026-11-09', status:'posted', tags:[], note:'', rhythmWork:{days:['2026-11-03','2026-11-05','2026-11-09','2026-11-12']}},
      {id:'current-post', title:'Current month post', createdAt:'2026-12-02', postedAt:'2026-12-04', status:'posted', tags:[], note:'', rhythmWork:{days:['2026-12-02','2026-12-04','2026-12-12','2026-12-16']}},
    ]))
    localStorage.setItem('loam-v1:profile', JSON.stringify({weeklyGoal: 1, goalHistory: {'2026-11-02': 1}}))
  })
  await page.goto('/#streak')
  const chart = page.getByRole('region', {name: 'Monthly performance'})
  const plot = chart.getByRole('slider', {name: 'Monthly score by day'})
  const current = plot.locator('.rhythm-chart-current')
  const previous = plot.locator('.rhythm-chart-previous')
  if (process.env.LOAM_EXPECT_FLUTTER === '1') {
    await expect(plot.locator('[data-rendered="true"]')).toBeVisible({timeout: 25000})
  } else {
    await expect(current).toBeVisible()
    await expect(previous).toBeVisible()
  }
  expect(await current.evaluate(el => getComputedStyle(el).stroke)).not.toBe(await previous.evaluate(el => getComputedStyle(el).stroke))
  await plot.focus()
  await plot.press('Home')
  await expect(plot).toHaveAttribute('aria-valuenow', '1')
  await plot.press('ArrowRight')
  await expect(plot).toHaveAttribute('aria-valuenow', '2')
  const bounds = (await plot.boundingBox())!
  await plot.tap({position: {x: bounds.width / 2, y: bounds.height / 2}})
  await expect(plot).toHaveAttribute('aria-valuenow', /^(15|16)$/)
  await expect(plot).toHaveAttribute('aria-valuetext', new RegExp('Dec.+/100.+Nov.+/100'))
  await expect(plot.locator('.monthly-rhythm-cursor')).toBeVisible()
  await plot.blur()
  await chart.screenshot({animations:'disabled', path: testInfo.outputPath('monthly-performance.png')})
  const target = page.getByRole('button', {name:'Increase weekly goal'})
  expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  expect((await target.locator('svg').boundingBox())!.width).toBe(14)
})

test('touch focus has no ring and keyboard focus is visible', async ({page}) => {
  await page.goto('/')
  const opener = page.getByRole('button', {name:'Open navigation'})
  const close = page.getByRole('button', {name:'Close menu'})
  await opener.tap()
  await expect(close).toHaveCSS('outline-style','none')
  await close.tap()
  await expect(opener).toBeFocused()
  await expect(opener).toHaveCSS('outline-style','none')
  await opener.press('Enter')
  await expect(close).toBeFocused()
  await expect(close).toHaveCSS('outline-style','solid')
  await page.keyboard.press('Escape')
  await expect(opener).toBeFocused()
  await expect(opener).toHaveCSS('outline-style','solid')
  await opener.click()
  await expect(close).toHaveCSS('outline-style','none')
})

for (const theme of ['light', 'dark'] as const) {
  test(`touch typing keeps field borders steady in ${theme}`, async ({page}) => {
    await page.addInitScript(mode => {
      localStorage.setItem('loam-launch-theme', mode)
      localStorage.setItem('loam-v1:profile', JSON.stringify({ themeMode: mode, weeklyGoal: 3 }))
    }, theme)
    await page.goto('/')
    await page.getByRole('button', {name: 'Capture a new idea'}).tap()
    const editor = page.getByRole('dialog', {name: 'New idea'})
    const title = editor.getByRole('textbox', {name: 'Idea title'})
    const notes = editor.getByPlaceholder('What’s the idea?')
    const border = await notes.evaluate(el => getComputedStyle(el).borderTopColor)
    await notes.tap()
    await page.keyboard.insertText('Workshop notes')
    await page.keyboard.press('Backspace')
    await expect(notes).toHaveValue('Workshop note')
    await expect(notes).toHaveCSS('border-top-color', border)
    await expect(notes).toHaveCSS('outline-style', 'none')
    await expect(page.locator('html')).toHaveAttribute('data-loam-input', 'pointer')

    await title.tap()
    await page.keyboard.press('Tab')
    await expect(notes).toBeFocused()
    await expect(notes).toHaveCSS('outline-style', 'solid')
    await expect(notes).toHaveCSS('outline-color', theme === 'dark' ? 'rgb(181, 196, 217)' : 'rgb(71, 85, 116)')
    await expect(notes).toHaveCSS('border-top-color', border)

    await editor.getByRole('button', {name: 'Script', exact: true}).tap()
    const script = editor.getByRole('textbox', {name: 'Script', exact: true})
    await script.tap()
    await page.keyboard.press('a')
    await expect(script).toHaveValue('a')
    await expect(script).toHaveCSS('outline-style', 'none')
  })
}

test('forced colors retain keyboard focus visibility', async ({page}) => {
  test.skip(iphone, 'Forced-colors emulation is exercised in Chromium.')
  await page.emulateMedia({forcedColors: 'active'})
  await page.goto('/')
  await page.getByRole('button', {name: 'Capture a new idea'}).tap()
  await page.getByRole('textbox', {name: 'Idea title'}).tap()
  await page.keyboard.press('Tab')
  const notes = page.getByPlaceholder('What’s the idea?')
  await expect(notes).toBeFocused()
  await expect(notes).toHaveCSS('outline-style', 'solid')
  await expect(notes).toHaveCSS('outline-width', '2px')
})
test('typing through autosave keeps the editor still', async ({page})=>{
  await page.goto('/')
  await page.getByRole('button',{name:'Capture a new idea'}).click()
  const notes=page.locator('textarea.loam-idea-notes')
  await notes.fill('One thought\n'.repeat(16))
  await expect(page.getByText('Draft saved on this device.')).toBeVisible()
  const before=await notes.boundingBox()
  await notes.press('End')
  await notes.press('Enter')
  expect((await notes.boundingBox())!.y).toBe(before!.y)
})
