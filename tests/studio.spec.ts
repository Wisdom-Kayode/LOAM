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
  page.once('dialog', (dialog) => dialog.dismiss())
  await page.getByRole('button', { name: 'Close idea', exact: true }).click()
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
  await page.getByRole('button', { name: 'Open Settings' }).click()
  await page.getByLabel('Theme', { exact: true }).selectOption('dark')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Slate accent' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'slate')
  await page.getByRole('button', { name: 'Increase weekly target' }).click()
  await expect(page.getByLabel('Weekly posting target')).toHaveValue('4')
  await page.getByLabel('Content topics', { exact: true }).fill('Workshop stories')
  await page.getByRole('button', { name: 'Add topic', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Remove topic Workshop stories' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByLabel('Theme', { exact: true }).selectOption('light')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('slow screen loading keeps navigation usable and reveals content', async ({ page }) => {
  await page.route('**/screens/SettingsScreen.tsx*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1800))
    await route.continue()
  })
  await page.getByRole('button', { name: 'Open Settings' }).click()
  await expect(page.getByRole('status', { name: 'Loading your studio' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
  await expect(page.getByRole('status', { name: 'Loading your studio' })).not.toBeVisible()
})

test('failed screen module has recovery instead of an endless skeleton', async ({ page }) => {
  await page.route('**/screens/SettingsScreen.tsx*', (route) => route.abort('failed'))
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
  await expect(page.getByText('Could not save on this device. Keep your draft open and free some browser storage.')).toBeVisible()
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
