import { chromium, devices, expect, test, webkit } from '@playwright/test'

const accountId = '33bd31fc-633c-4dc3-b532-db01bcae8bfa'
const user = {
  id: accountId,
  email: 'home-screen-test@example.invalid',
  aud: 'authenticated',
  role: 'authenticated',
  user_metadata: { full_name: 'Home Screen Test' },
  app_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
}

for (const device of ['iPhone 16', 'Pixel 7'] as const) {
  test.describe(device, () => {
    for (const type of ['signup', 'recovery'] as const) {
      test(`handles the ${type} callback in standalone mode`, async ({ baseURL }) => {
        const browser = await (device === 'iPhone 16' ? webkit : chromium).launch()
        try {
          const page = await browser.newPage({ ...devices[device], baseURL })
          await page.addInitScript(({ apple, accountId }) => {
            if (apple) Object.defineProperty(navigator, 'standalone', { value: true })
            const matchMedia = window.matchMedia.bind(window)
            window.matchMedia = (query: string) => {
              const result = matchMedia(query)
              if (query.includes('display-mode: standalone')) {
                Object.defineProperty(result, 'matches', { value: true })
              }
              return result
            }
            localStorage.setItem(`loam-account:${accountId}:tour`, 'completed')
          }, { apple: device === 'iPhone 16', accountId })
          let passwordUpdates = 0
          await page.route('**/auth/v1/user', async route => {
            if (route.request().method() === 'PUT') passwordUpdates++
            await route.fulfill({ json: user })
          })
          await page.route('**/rest/v1/loam_workspaces**', route => route.fulfill({ json: [] }))
          await page.route('**/auth/v1/token**', route => route.abort())

          // These are fixture values. Supabase's client processes the same URL
          // fragment and auth event shape it receives after a real email link.
          const callback = new URLSearchParams({
            access_token: 'fixture-access', refresh_token: 'fixture-refresh',
            token_type: 'bearer', expires_in: '3600', type,
          })
          await page.goto(`/#${callback}`)
          await expect(page).not.toHaveURL(/access_token=/)
          if (type === 'recovery') {
            await expect(page.getByRole('heading', { name: 'Choose a new password' })).toBeVisible()
            await page.getByLabel('New password').fill('test-standalone-password')
            await page.getByRole('button', { name: 'Save password' }).click()
            await expect.poll(() => passwordUpdates).toBe(1)
          }
          await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible()
        } finally {
          await browser.close()
        }
      })
    }
  })
}
