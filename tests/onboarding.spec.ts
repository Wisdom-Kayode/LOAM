import { test, expect } from '@playwright/test'

test('email throttling is explained inline without blaming connectivity', async ({ page }) => {
  await page.route('**/src/lib/supabase.ts*', (route) => route.fulfill({ contentType: 'application/javascript', body: `export const supabase={auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),resetPasswordForEmail:async()=>({error:{code:'over_email_send_rate_limit',status:429}})}};` }))
  await page.goto('/?entry=login')
  await page.getByLabel('Email address', { exact: true }).fill('creator@example.invalid')
  await page.getByRole('button', { name: 'Forgot password?' }).click()
  await page.getByRole('button', { name: 'Send reset link' }).click()
  const error = page.getByRole('alert')
  await expect(error).toContainText('temporarily paused sending')
  await expect(error).not.toContainText('Check your connection')
  const bounds = await error.boundingBox()
  const submit = await page.getByRole('button', { name: 'Send reset link' }).boundingBox()
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(submit!.y)
})

test('welcome leads to signup, password visibility, login, and recovery', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?entry=welcome')
  await expect(page.getByRole('heading', { name: 'Every idea needs a place to grow.' })).toBeVisible()
  await page.getByRole('button', { name: 'Get started' }).click()
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
  await page.getByRole('textbox', { name: 'Display name', exact: true }).fill('Alex')
  await page.getByLabel('Password', { exact: true }).fill('example-password')
  await page.getByRole('button', { name: 'Show password' }).click()
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Hide password' }).click()
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'password')
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await page.getByRole('button', { name: 'Forgot password?' }).click()
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible()
})

test('reviewing onboarding preserves the local workspace', async ({ page }) => {
  await page.goto('/?entry=login')
  await page.evaluate(() => localStorage.setItem('loam-v1:ideas', JSON.stringify([{ id: 'test-preserve', title: 'My saved idea', note: '', tags: [], status: 'seed', createdAt: '2026-12-09' }])))
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Explore local studio' })).toHaveCount(0)
  await page.evaluate(() => localStorage.setItem('loam-v1:local-open', 'true'))
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible()
  await expect(page).not.toHaveURL(/entry=/)
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('loam-v1:ideas') || '[]')[0]?.title)).toBe('My saved idea')
})


test('authentication theme works even with an existing local workspace', async ({ page }) => {
  await page.goto('/?entry=login')
  await page.evaluate(() => localStorage.setItem('loam-v1:local-open', 'true'))
  await page.reload()
  await expect(page.getByPlaceholder('Enter Email Address')).toBeVisible()
  await expect(page.getByPlaceholder('Enter Password')).toBeVisible()
  await page.getByRole('button', { name: 'Use dark theme' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Use light theme' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.getByLabel('Email address', { exact: true }).fill('creator@example.invalid')
  await page.getByRole('button', { name: 'Forgot password?' }).click()
  await expect(page.getByLabel('Email address', { exact: true })).toHaveValue('creator@example.invalid')
})

test('configured authentication sends reset email and enters the workspace after login', async ({ page }) => {
  await page.route('**/src/lib/supabase.ts*', (route) => route.fulfill({ contentType: 'application/javascript', body: `
    let callback; let session = null;
    export const supabase = {auth:{
      getSession:async()=>({data:{session}}),
      onAuthStateChange:(fn)=>{callback=fn;return {data:{subscription:{unsubscribe(){}}}}},
      resetPasswordForEmail:async(email)=>{window.__resetEmail=email;return {error:null}},
      signInWithPassword:async()=>{session={user:{id:'auth-test',email:'creator@example.invalid',user_metadata:{display_name:'Alex'}}};callback('SIGNED_IN',session);return {data:{session},error:null}}
    }};
  ` }))
  await page.goto('/?entry=login')
  await page.getByLabel('Email address', { exact: true }).fill('creator@example.invalid')
  await page.getByRole('button', { name: 'Forgot password?' }).click()
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(page.getByRole('status').filter({hasText:'If this email has an account'})).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await expect(page.getByLabel('Email address')).toHaveValue('creator@example.invalid')
  await page.getByLabel('Email address').focus()
  await expect(page.getByLabel('Email address')).toHaveCSS('outline-style', 'none')
  await expect.poll(() => page.evaluate(() => (window as unknown as { __resetEmail: string }).__resetEmail)).toBe('creator@example.invalid')
  await page.getByLabel('Password', { exact: true }).fill('test-password-only')
  await page.getByRole('button', { name: 'Log in', exact: true }).first().click()
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible()
  await expect(page).not.toHaveURL(/entry=/)
})

test('Google shows a checking state until provider discovery finishes', async ({ page }) => {
  let finish!: () => void
  const pending = new Promise<void>(resolve => { finish = resolve })
  await page.route('**/auth/v1/settings', async route => {
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'apikey',
    }
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers })
      return
    }
    await pending
    await route.fulfill({ headers, json: { external: { google: true } } })
  })
  try {
    await page.goto('/?entry=login')
    await expect(page.getByText('Checking Google sign-in…')).toBeVisible()
    await expect(page.getByText('Google sign-in is unavailable')).toHaveCount(0)
  } finally {
    finish()
  }
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeEnabled()
})

test('the optional display name is collected in the welcome tour and editable in Settings', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('loam-v1:local-open', 'true')
    if (!localStorage.getItem('loam-v1:tour')) localStorage.setItem('loam-v1:tour', 'pending')
  })
  await page.goto('/')
  const tour = page.getByRole('dialog', { name: 'Studio tour' })
  await tour.getByLabel('Display name').fill('Robin')
  await tour.getByRole('button', { name: 'Save name' }).click()
  await expect(tour.getByLabel('Display name')).toHaveCount(0)
  for (let step = 1; step <= 9; step++) {
    await expect(tour.getByText(step + ' of 9')).toBeVisible()
    await tour.getByRole('button', { name: step === 9 ? 'Finish' : 'Next', exact: true }).click()
  }
  await page.reload()
  await page.getByLabel('Open navigation').click()
  await page.getByRole('button', { name: 'Open Settings' }).click()
  await expect(page.getByLabel('Display name')).toHaveValue('Robin')
  await expect(page.getByLabel('Display name')).toHaveCount(1)
  await page.getByText('Replay studio tour').click()
  await expect(tour).toBeVisible()
  await tour.getByRole('button', { name: 'Skip' }).click()
  await expect(tour).toHaveCount(0)
})

test('interrupted discovery still permits a Google redirect after reconnecting', async ({ page, context }) => {
  await page.route('**/auth/v1/settings', route => route.abort())
  await page.route('**/auth/v1/authorize?**', route => route.fulfill({ body: 'Redirect received' }))
  await page.goto('/?entry=login')
  await expect(page.getByText(/Could not check Google availability/)).toBeVisible()
  const google = page.getByRole('button', { name: 'Continue with Google' })
  await context.setOffline(true)
  await google.click()
  await expect(page.getByText(/You’re offline/)).toBeVisible()
  await context.setOffline(false)
  await google.click()
  await expect(page).toHaveURL(/authorize\?provider=google.*prompt=select_account/)
})

test('the avatar keeps its space through a failed download and reconnect', async ({ page }) => {
  let blocked = true
  await page.route(/assistant.*\.png/, route =>
    blocked && route.request().resourceType() === 'image' ? route.abort() : route.continue())
  await page.goto('/?entry=welcome')
  const avatar = page.locator('.loam-auth-hero-avatar .loam-avatar-svg')
  await expect(avatar.locator('img')).toHaveCSS('visibility', 'hidden')
  const before = await avatar.boundingBox()
  blocked = false
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(avatar.locator('img')).toBeVisible()
  expect((await avatar.boundingBox())?.height).toEqual(before?.height)
})

test('Google guidance preserves the email and only offers an existing local studio',async({page})=>{
  await page.route('**/auth/v1/settings',route=>route.fulfill({json:{external:{google:false}}}))
  await page.goto('/?entry=login')
  await expect(page.getByText('Resume local ideas on this browser')).toHaveCount(0)
  await page.getByLabel('Email address',{exact:true}).fill('creator@example.invalid')
  await page.getByText('Google sign-in is unavailable',{exact:true}).click()
  await page.getByText('Reset my LOAM password').click()
  await expect(page.getByLabel('Email address',{exact:true})).toHaveValue('creator@example.invalid')
  await page.evaluate(()=>{
    localStorage.setItem('loam-account:other:ideas','[{"id":"different"}]')
    localStorage.setItem('seedspace-v2.1:ideas',JSON.stringify([{id:'legacy',title:'Earlier work',status:'seed',tags:[],note:'',createdAt:'2026-12-09'}]))
  })
  await page.goto('/?entry=login')
  await page.getByText('Resume local ideas on this browser').click()
  await expect(page.getByText('Earlier work',{exact:true}).first()).toBeVisible()
  expect(await page.evaluate(()=>localStorage.getItem('loam-account:other:ideas'))).toBe('[{"id":"different"}]')
})

test('signup email throttling leaves Google available before the email form', async ({page}) => {
  await page.route('**/auth/v1/settings', route => route.fulfill({json:{external:{google:true}}}))
  await page.route('**/src/lib/supabase.ts*', route => route.fulfill({contentType:'application/javascript',body:`
    export const supabase={auth:{
      getSession:async()=>({data:{session:null}}),
      onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
      signUp:async()=>({error:{code:'over_email_send_rate_limit',status:429}})
    }};
  `}))
  await page.goto('/?entry=signup')
  const google=page.getByRole('button',{name:'Continue with Google'})
  const email=page.getByLabel('Email address')
  await expect(google).toBeVisible()
  expect((await google.boundingBox())!.y).toBeLessThan((await email.boundingBox())!.y)
  await page.getByLabel('Display name').fill('Release test')
  await email.fill('signup-test@example.invalid')
  await page.getByLabel('Password',{exact:true}).fill('A fixture password')
  await page.getByRole('button',{name:'Create account',exact:true}).click()
  await expect(page.getByRole('alert')).toContainText('Continue with Google above')
})
