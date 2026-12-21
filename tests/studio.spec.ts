import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('loam-v1:local-open')) {
      localStorage.setItem('loam-v1:local-open', 'true')
      localStorage.setItem('loam-v1:profile', JSON.stringify({ name: 'Alex', handle: '', weeklyGoal: 3, dark: false, accent: 'sage', freezeCredits: 3, totalFreezes: 3, morningNudge: true, resurfaceSeeds: true }))
    }
  })
  await page.goto('/')
})

test('offline editing is honest and an unfinished draft survives refresh', async ({ page, context }) => {
  await page.getByRole('button', { name: 'Capture a new idea' }).click()
  await page.getByRole('textbox', { name: 'Idea title' }).fill('Recovered workshop idea')
  await expect(page.getByText('Draft saved on this device.', { exact: true })).toBeVisible()
  await context.setOffline(true)
  await expect(page.getByText(/You are offline. You can keep editing/)).toBeVisible()
  await page.getByRole('textbox', { name: 'Idea title' }).fill('Edited while offline')
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('loam-v1:editing-draft') || '{}').title)).toBe('Edited while offline')
  await context.setOffline(false)
  await page.reload()
  await page.getByRole('button', { name: 'Capture a new idea' }).click()
  await expect(page.getByRole('textbox', { name: 'Idea title' })).toHaveValue('Edited while offline')
  await page.getByRole('button', { name: 'Close idea', exact: true }).click()
  await page.getByRole('button', { name: 'Keep editing' }).click()
  await expect(page.getByRole('textbox', { name: 'Idea title' })).toHaveValue('Edited while offline')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Edit idea' })).not.toBeVisible()
  await page.getByRole('button', { name: 'Idea bank', exact: true }).click()
  await page.getByRole('searchbox').fill('Edited while offline')
  await expect(page.getByRole('heading', { name: 'Edited while offline' })).toBeVisible()
})

test('refresh preserves the current screen', async ({ page }) => {
  await page.getByRole('button', { name: 'Calendar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Calendar', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Calendar', exact: true })).toBeVisible()
})

test('assistant sheet minimizes and expands without duplicate floating controls', async ({ page }) => {
  const avatar = page.getByRole('button', { name: 'Open AI helper', exact: true })
  await avatar.click()
  const sheet = page.getByRole('dialog', { name: 'AI helper', exact: true })
  await expect(sheet).toBeVisible()
  await expect(avatar).toHaveCount(0)
  await sheet.getByRole('button', { name: 'Full screen', exact: true }).click()
  await expect(sheet).toHaveClass(/is-expanded/)
  await sheet.getByRole('button', { name: 'Minimize' }).click()
  await expect(avatar).toBeVisible()
  await avatar.click()
  await expect(sheet).toBeVisible()
})

test('drawer supports Escape and returns focus', async ({ page }) => {
  const trigger = page.getByRole('button', { name: 'Open navigation' })
  await trigger.click()
  await expect(page.getByRole('dialog', { name: 'Studio navigation' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Studio navigation' })).not.toBeVisible()
  await expect(trigger).toBeFocused()
})

test('compact settings work at 320px with reduced motion and both themes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByLabel('Open navigation').click()
  await page.getByRole('button', { name: 'Open Settings' }).click()
  await page.getByRole('button',{name:'Dark',exact:true}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Sky accent' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'slate')
  await page.getByRole('button', { name: 'Increase weekly goal' }).click()
  await expect(page.getByLabel('Posts per week')).toHaveText('4')
  await page.getByLabel('Content topics', { exact: true }).fill('Workshop stories')
  await page.getByRole('button', { name: 'Add topic', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Remove topic Workshop stories' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button',{name:'Light',exact:true}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('slow screen loading keeps navigation usable and reveals content', async ({ page }) => {
  await page.route('**/screens/SettingsScreen.tsx*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1800))
    await route.continue()
  })
  await page.getByLabel('Open navigation').click()
  await page.getByRole('button', { name: 'Open Settings' }).click()
  await expect(page.getByRole('status', { name: 'Loading your studio' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
  await expect(page.getByRole('status', { name: 'Loading your studio' })).not.toBeVisible()
})

test('failed screen module has recovery instead of an endless skeleton', async ({ page }) => {
  await page.route('**/screens/SettingsScreen.tsx*', (route) => route.abort('failed'))
  await page.getByLabel('Open navigation').click()
  await page.getByRole('button', { name: 'Open Settings' }).click()
  await expect(page.getByRole('heading', { name: 'This part of your studio could not open.' })).toBeVisible({ timeout: 15000 })
  await expect(page.getByRole('button', { name: 'Reload app', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Idea bank', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Idea bank', exact: true })).toBeVisible()
})

test('storage failure keeps the editor open instead of claiming a successful save', async ({ page }) => {
  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'loam-v1:ideas') throw new DOMException('Test quota', 'QuotaExceededError')
      return original.call(this, key, value)
    }
  })
  await page.getByRole('button', { name: 'Capture a new idea' }).click()
  await page.getByRole('textbox', { name: 'Idea title' }).fill('Do not lose this draft')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Idea title' })).toHaveValue('Do not lose this draft')
  await expect(page.getByRole('alert').filter({ hasText: 'Device storage is full.' })).toBeVisible()
  const downloadEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download draft' }).click()
  expect((await downloadEvent).suggestedFilename()).toBe('loam-idea-draft.json')
})

test('Save retries after releasing the current draft when storage is full', async ({ page }) => {
  await page.getByRole('button', { name: 'Capture a new idea' }).click()
  await page.getByLabel('Idea title').fill('Keep the recording draft')
  await expect(page.getByText('Draft saved on this device.')).toBeVisible()
  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'loam-v1:ideas' && this.getItem('loam-v1:editing-draft')) {
        throw new DOMException('Both copies exceed quota', 'QuotaExceededError')
      }
      return original.call(this, key, value)
    }
  })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'New idea' })).toHaveCount(0)
  await expect(page.getByText('Idea saved on this device')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Keep the recording draft', { exact: true }).first()).toBeVisible()
})

test('AI failure retains input and retry does not duplicate submissions', async ({ page }) => {
  // Controlled provider adapter: no real credentials, remote requests, or charges.
  await page.route('**/src/lib/supabase.ts*', (route) => route.fulfill({ contentType: 'application/javascript', body: `
    const session = { user: { id: 'test-user', email: 'test@example.invalid', user_metadata: { display_name: 'Alex' } } };
    export const supabase = {
      auth: { getSession: async () => ({data:{session}}), onAuthStateChange: () => ({data:{subscription:{unsubscribe(){}}}}) },
      functions: { invoke: async () => { window.__aiCalls = (window.__aiCalls || 0) + 1;
        await new Promise(resolve => setTimeout(resolve, 700));
        return window.__aiCalls === 1 ? {error:new Error('PRIVATE_INTERNAL_ERROR')} : {data:{text:'Try opening with the moment that surprised you.'}};
      } }
    };
  ` }))
  await page.reload()
  await page.getByRole('button', { name: 'Open AI helper', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'AI helper', exact: true })
  await sheet.getByRole('button', { name: 'Start new session' }).click()
  await page.getByRole('button', { name: 'Start with a blank session' }).click()
  await sheet.getByRole('textbox', { name: 'Message', exact: true }).fill('Help with my workshop story')
  await sheet.getByRole('button', { name: 'Send message' }).click()
  await expect(sheet.getByRole('status', { name: 'Writing a response' })).toBeVisible()
  await expect(sheet.getByText(/Your AI assistant could not respond right now/)).toBeVisible()
  await expect(sheet.getByRole('textbox', { name: 'Message', exact: true })).toHaveValue('Help with my workshop story')
  await expect(sheet.getByText('PRIVATE_INTERNAL_ERROR')).toHaveCount(0)
  await sheet.getByRole('button', { name: 'Try again', exact: true }).click()
  await sheet.getByRole('textbox', { name: 'Message', exact: true }).press('Enter')
  await expect(sheet.getByText('Try opening with the moment that surprised you.')).toBeVisible()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __aiCalls: number }).__aiCalls)).toBe(2)
  await sheet.getByRole('button', { name: 'Minimize' }).click()
  await page.getByRole('button', { name: 'Open AI helper', exact: true }).click()
  await expect(sheet.getByText('Try opening with the moment that surprised you.')).toBeVisible()
})

for (const [screen, trigger, restored] of [
  ['Calendar', 'Calendar', 'Scheduled releases'],
  ['Settings', 'Open Settings', 'Your profile'],
  ['Streak', 'Rhythm', 'Weekly activity'],
  ['Claude', 'Open AI helper', 'Go to sign in'],
]) {
  test(screen + ' recovers a rejected import without reload', async ({page}) => {
    const path = '**/screens/' + screen + 'Screen.tsx*'
    await page.route(path, route => route.abort('connectionrefused'))
    if (trigger === 'Open Settings') await page.getByLabel('Open navigation').click()
    await page.getByRole('button', {name:trigger, exact:true}).click()
    await expect(page.getByText('This part of your studio could not open.')).toBeVisible({timeout:15000})
    if (screen === 'Calendar') {
      await page.getByRole('button',{name:'Open AI helper',exact:true}).click()
      await expect(page.getByText('Go to sign in')).toBeVisible()
      await page.getByRole('button',{name:'Minimize'}).click()
    }
    await page.unroute(path)
    await page.getByText('Try again',{exact:true}).click()
    await expect(page.getByText(restored,{exact:true})).toBeVisible()
  })
}

test('calendar creates and reopens a scheduled post and tracks a posted edit',async({page})=>{
  const click = (name:string)=>page.getByRole('button',{name,exact:true}).click()
  await click('Calendar')
  await click('Next month')
  await click('Previous month')
  await click('Plan a release')
  await page.getByLabel('Release title').fill('Studio schedule test')
  await page.getByLabel('Hour',{exact:true}).selectOption('14')
  await page.getByLabel('Minute',{exact:true}).selectOption('30')
  await click('Schedule release')
  await expect(page.getByText('Studio schedule test')).toBeVisible()
  await page.reload()
  await page.getByText('Studio schedule test').click()
  await page.getByText('Schedule', {exact:true}).click()
  await expect(page.getByLabel('Hour',{exact:true})).toHaveValue('14')
  await expect(page.getByLabel('Minute',{exact:true})).toHaveValue('30')
  await page.getByLabel('Idea title').fill('Revised schedule')
  await page.getByRole('dialog').getByRole('combobox',{name:/stage/i}).selectOption('posted')
  await click('Save')
  await click('Idea bank')
  await expect(page.getByText('Revised schedule')).toBeVisible()
  await click('Rhythm')
  await expect(page.getByText('1 of 3 published')).toBeVisible()
  await click('Decrease weekly goal')
  await click('Decrease weekly goal')
  await expect(page.getByText('1 week in a row')).toBeVisible()
})

test('local profile and preferences persist through reload',async({page})=>{
  const click = (name:string)=>page.getByRole('button',{name,exact:true}).click()
  await page.getByLabel('Open navigation').click()
  await click('Open Settings')
  await page.getByLabel('Display name').fill('Robin')
  await click('Save name')
  await page.getByLabel('AI helper name').fill('Scout')
  await page.getByLabel('Studio name').fill('Field notes')
  await page.getByRole('button',{name:'System',exact:true}).click()
  await page.emulateMedia({colorScheme:'dark'})
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
  for(const item of await page.getByRole('switch').all()) {
    const before = await item.getAttribute('aria-checked')
    await item.click()
    await expect(item).toHaveAttribute('aria-checked',before==='true'?'false':'true')
  }
  for(const item of await page.locator('.loam-accent-option').all()){
    await item.click()
    await expect(item).toHaveAttribute('aria-pressed','true')
  }
  await click('Increase weekly goal')
  await page.getByLabel('Content topics').fill('Travel')
  await click('Add topic')
  await page.reload()
  await expect(page.getByLabel('Display name')).toHaveValue('Robin')
  await expect(page.getByLabel('AI helper name')).toHaveValue('Scout')
  await expect(page.getByLabel('Studio name')).toHaveValue('Field notes')
  await expect(page.getByLabel('Posts per week')).toHaveText('4')
  await click('Decrease weekly goal')
  await click('Remove topic Travel')
  await expect(page.getByText('Travel',{exact:true})).toHaveCount(0)
})

test('assistant keeps context and history when Calendar is unavailable', async ({page}) => {
  await page.route('**/src/lib/supabase.ts*', route => route.fulfill({contentType:'application/javascript',body:`
    const session={user:{id:'isolated',email:'demo@example.invalid',user_metadata:{display_name:'Demo'}}}
    export const supabase={
      auth:{getSession:async()=>({data:{session}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
      functions:{invoke:async(_,options)=>({data:{text:options.body.input.includes('Assistant: First reply') && options.body.input.includes('Idea title: Workshop') ? 'Follow-up received' : 'First reply'}})}
    }`}))
  await page.evaluate(()=>localStorage.setItem('loam-account:isolated:ideas',JSON.stringify([{id:'workshop',title:'Workshop',status:'seed',tags:[],note:'',createdAt:'2026-12-14'}])))
  await page.route('**/screens/CalendarScreen.tsx*',route=>route.abort())
  await page.goto('/?isolated=1#calendar')
  await expect(page.getByText('This part of your studio could not open.')).toBeVisible({timeout:15000})
  const click = (name:string)=>page.getByRole('button',{name,exact:true}).click()
  await click('Open AI helper')
  await click('Work on Workshop')
  await page.getByLabel('Message',{exact:true}).fill('Start')
  await click('Send message')
  await expect(page.getByText('First reply')).toBeVisible()
  await page.getByLabel('Message',{exact:true}).fill('Keep going')
  await click('Send message')
  await expect(page.getByText('Follow-up received')).toBeVisible()
  await page.reload()
  await click('Open AI helper')
  await expect(page.getByText('Follow-up received')).toBeVisible()
})

test('script persists and a trashed idea can be restored',async({page})=>{
  const click = (name:string)=>page.getByRole('button',{name,exact:true}).click()
  await click('Capture a new idea')
  await page.getByLabel('Idea title').fill('Test script')
  await page.getByText('Script',{exact:true}).first().click()
  await page.getByRole('dialog').locator('textarea').last().fill('Scene one')
  await click('Save')
  await click('Idea bank')
  await page.getByText('Test script',{exact:true}).click()
  await page.getByText('Script',{exact:true}).first().click()
  await expect(page.getByRole('dialog').locator('textarea').last()).toHaveValue('Scene one')
  await page.getByText('Details',{exact:true}).click()
  await page.getByText('Move to Trash').click()
  await click('Open trash')
  await click('Restore')
  await click('Idea bank')
  await expect(page.getByText('Test script',{exact:true})).toBeVisible()
})
