import { expect, test } from '@playwright/test'
import { withSchedule,remindersFor } from '../src/lib/reminders'
import type {Idea} from '../src/types'
const idea:Idea={id:'fixture',title:'Launch',note:'',createdAt:'2026-12-19',status:'seed',tags:[]}

for (const mode of ['direct', 'relay', 'samsung', 'samsung-cold', 'samsung-push-granted', 'samsung-stalled', 'samsung-callback']) test(`notification setup survives closing and can retry (${mode})`, async ({ page }) => {
  const relay = mode !== 'direct'
  const samsung = mode.startsWith('samsung')
  const cold = mode === 'samsung-cold'
  const pushGranted = mode === 'samsung-push-granted'
  await page.clock.install()
  await page.addInitScript(({ relay, samsung, cold, pushGranted, mode }) => {
    const account = 'notification-test'
    localStorage.setItem(`loam-account:${account}:tour`, 'completed')
    let permission = 'default'
    let workerReady = !cold
    if (samsung) Object.defineProperty(navigator, 'userAgent', {value:'Mozilla/5.0 (Linux; Android 15) SamsungBrowser/28.0'})
    window.addEventListener('fixture-permission-granted', () => { permission = 'granted' })
    let subscribed = sessionStorage.getItem('fixture-push-subscription') === 'yes'
    const subscription = { endpoint: 'https://example.invalid/push', toJSON: () => ({}), unsubscribe: async () => true }
    Object.defineProperty(window, 'Notification', { value: {
      get permission() { return subscribed ? 'granted' : permission },
      requestPermission: async (callback:NotificationPermissionCallback) => {
        if (mode === 'samsung-callback') { callback('granted'); permission = 'granted'; return new Promise(() => {}) }
        if (mode === 'samsung-stalled') return new Promise(() => {})
        if (pushGranted) return new Promise(() => {})
        if (samsung) {
          if (!navigator.userActivation.isActive) throw new Error('Permission requires a direct tap')
          permission = 'granted'
          return permission
        }
        if (relay) return new Promise(() => {})
        permission = 'granted'
        return permission
      },
    } })
    Object.defineProperty(window, 'PushManager', { value: class {} })
    const registration = {
      active: {}, showNotification: async () => {}, pushManager: {
        permissionState: async () => pushGranted ? 'granted' : 'prompt',
        getSubscription: async () => subscribed ? subscription : null,
        subscribe: async ({applicationServerKey}:{applicationServerKey:Uint8Array}) => {
          if (mode === 'samsung-stalled') {
            if (!navigator.userActivation.isActive || !(applicationServerKey instanceof Uint8Array)) throw new Error('Missing activation or binary key')
            permission = 'granted'
          }
          if ((permission !== 'granted' && !pushGranted) || !workerReady) throw new Error('Subscription requires permission and an active worker')
          subscribed = true
          sessionStorage.setItem('fixture-push-subscription','yes')
          return subscription
        },
      },
    }
    Object.defineProperty(navigator.serviceWorker, 'getRegistration', { value: async () => workerReady ? registration : undefined })
    Object.defineProperty(navigator.serviceWorker, 'ready', { value: cold ? new Promise(resolve => window.addEventListener('fixture-worker-ready', () => {
      workerReady = true
      resolve(registration)
    }, {once:true})) : Promise.resolve(registration) })
  }, {relay,samsung,cold,pushGranted,mode})
  await page.route('**/src/components/ReminderControls.tsx*', async route => {
    const response = await route.fetch()
    let source = (await response.text()).replaceAll('import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY', '"Zml4dHVyZQ"')
    if (relay) source = source.replace(/const useRegistrationRelay = [^;]+;/, 'const useRegistrationRelay = true;')
    await route.fulfill({ response, body: source })
  })
  let requests = 0
  let releaseFirstResponse!: () => void
  const firstResponse = new Promise<void>(resolve => { releaseFirstResponse = resolve })
  if (relay) await page.route('**/api/push-registration', async route => {
    expect(route.request().headers().authorization).toBe('Bearer fixture-token')
    expect(route.request().method()).toBe('POST')
    const attempt = ++requests
    // Drop the first request before the retry. The pending state should survive reopening.
    if (attempt === 1) await firstResponse
    await route.fulfill({status: attempt === 2 ? 200 : 503, json:{registered: attempt === 2}})
  })
  await page.route('**/src/lib/supabase.ts*', route => route.fulfill({ contentType: 'application/javascript', body: `
    export const supabase = {
      auth: {
        getSession: async () => ({data:{session:{access_token:'fixture-token',user:{id:'notification-test',email:'test@example.invalid',user_metadata:{display_name:'Tester'}}}}}),
        onAuthStateChange: () => ({data:{subscription:{unsubscribe(){}}}}),
      },
      functions: {invoke: async () => {
        await new Promise(resolve => window.addEventListener('fixture-push-registered',resolve,{once:true}))
        return {data:{registered:true}}
      }},
    };` }))
  await page.goto('/#calendar')
  await page.getByRole('button', { name: 'Plan a release' }).click()
  await page.getByLabel('Release title').fill('Draft a newsletter')
  await page.getByRole('button', { name: 'Schedule release' }).click()
  const setup = page.getByRole('dialog', { name: 'Publishing reminders' })
  await setup.getByRole('button', { name: 'Enable notifications' }).click()
  if (mode === 'samsung-stalled') {
    await page.clock.fastForward(5100)
    await setup.getByRole('button', {name:'Connect push'}).click()
  }
  if (cold) {
    await expect(setup.getByRole('status')).toContainText('Waiting for your browser')
    await expect.poll(() => page.evaluate(() => Notification.permission)).toBe('granted')
    await page.evaluate(() => window.dispatchEvent(new Event('fixture-worker-ready')))
  }
  if (relay && !samsung) {
    await expect(setup.getByRole('status')).toContainText('Waiting for your browser')
    await page.evaluate(()=>window.dispatchEvent(new Event('fixture-permission-granted')))
  }
  await expect(setup.getByRole('status')).toContainText('Registering this device')
  await setup.getByRole('button', {name:'Close',exact:true}).click()
  await expect(setup).toHaveCount(0)
  await page.getByRole('button', {name:/^Reminders( due)?$/}).click()
  const pending = page.getByRole('dialog',{name:'Reminders',exact:true})
  await expect(pending.getByRole('status')).toContainText('Registering this device')
  await expect(pending.getByRole('button',{name:'Enable notifications'})).toHaveCount(0)
  if (relay) releaseFirstResponse()
  else await page.clock.fastForward(13000)
  await expect(pending.getByRole('alert')).toContainText('could not confirm registration')
  await pending.getByRole('button',{name:'Try again'}).click()
  if (!relay) {
    await expect(pending.getByRole('status')).toContainText('Registering this device')
    await page.evaluate(()=>window.dispatchEvent(new Event('fixture-push-registered')))
  }
  await expect(pending.getByText('Notifications are on for this device.')).toBeVisible()
  await pending.getByRole('button',{name:'Close reminders'}).click()
  await expect(page.getByRole('heading', { name: 'Calendar', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Turn off notifications on this device' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('button', { name: 'Open Settings' }).click()
  await expect(page.getByRole('region', { name: 'Notifications' }).getByRole('button', { name: 'Turn off notifications on this device' })).toBeVisible()
  await page.getByRole('button', {name:/^Reminders( due)?$/}).click()
  const reminders = page.getByRole('dialog',{name:'Reminders',exact:true})
  await expect(reminders.getByText('Notifications are on for this device.')).toBeVisible()
  await expect(reminders.getByRole('button',{name:/checking notifications/i})).toHaveCount(0)
  if (mode === 'samsung') {
    await reminders.getByRole('button',{name:'Close reminders'}).click()
    await page.reload()
    await expect.poll(()=>requests).toBeGreaterThanOrEqual(3)
    await page.getByRole('button',{name:/^Reminders( due)?$/}).click()
    await expect(reminders.getByText('Notifications are on for this device.')).toBeVisible()
    await expect(reminders.getByRole('button',{name:'Try again'})).toHaveCount(0)
    await reminders.getByRole('button',{name:'Close reminders'}).click()
    const notifications=page.getByRole('region',{name:'Notifications'})
    await notifications.getByRole('button',{name:'Test notification on this device'}).click()
    await expect(notifications.getByRole('status')).toContainText('Check for “LOAM notification test”')
    return
  }
  await reminders.getByRole('button',{name:'Close reminders'}).click()
  await page.getByRole('button', {name:/^Reminders( due)?$/}).click()
  await expect(reminders.getByRole('button',{name:/checking notifications/i})).toHaveCount(0)
})
test('date-only posts use 9 AM and clearing the schedule cancels both alerts',()=>{
  const planned=withSchedule(idea,'2030-01-01')
  const [due,early]=remindersFor(planned)
  expect(new Date(due.at).getHours()).toBe(9)
  expect(new Date(early.at).getDate()).toBe(31)
  expect(remindersFor(withSchedule(planned))).toHaveLength(0)
  expect(remindersFor({...planned,status:'posted'})).toHaveLength(0)
  expect(remindersFor({...planned,isDeleted:true})).toHaveLength(0)
})

test.describe('schedule opened from a device in a different time zone', () => {
  test.use({ timezoneId: 'UTC' })

  test('keeps December 22 at 18:00 across Today and Reminders and can reschedule in UTC', async ({page}) => {
    await page.addInitScript((idea) => {
      localStorage.setItem('loam-v1:local-open', 'true')
      localStorage.setItem('loam-v1:ideas', JSON.stringify([{
        ...idea, scheduledFor:'2026-12-22', scheduledTime:'18:00',
        scheduleZone:'America/Los_Angeles', scheduledAlerts:{
          local:'2026-12-22T18:00', advance:'2026-12-22T02:00:00Z', due:'2026-12-23T02:00:00Z',
        },
      }]))
    }, idea)
    await page.clock.install({time:new Date('2026-12-22T17:30:00Z')})
    await page.goto('/')
    await expect(page.getByText(/Due .*22.*18:00.*Los Angeles/)).toBeVisible()
    await page.getByRole('button',{name:'Reminders due',exact:true}).click()
    const dialog=page.getByRole('dialog',{name:'Reminders'})
    await expect(dialog.getByText(/Due .*22.*18:00.*Los Angeles/)).toBeVisible()
    await dialog.getByRole('button',{name:/Launch.*Due/}).click()
    const editor=page.getByRole('dialog',{name:'Edit idea'})
    await editor.getByText('Schedule',{exact:true}).click()
    await editor.getByRole('button',{name:'Use this device’s time zone'}).click()
    await editor.getByRole('button',{name:'Save',exact:true}).click()
    await expect(page.getByText(/Due .*22.*18:00.*UTC/)).toBeVisible()
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('loam-v1:ideas')!)[0])
    expect(saved.scheduledAlerts.due).toBe('2026-12-22T18:00:00.000Z')
  })
})
test('New idea schedules both alerts without a separate switch and updates while open',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('loam-v1:local-open','true'))
  await page.clock.install({time:new Date(2030,0,1,10,28,57)})
  await page.goto('/')
  await page.getByLabel('Capture a new idea').click()
  await page.getByLabel('Idea title').fill('Launch')
  await page.getByText('Schedule',{exact:true}).click()
  await page.locator('input[type=date]').fill('2030-01-02')
  await page.getByLabel('Hour',{exact:true}).selectOption('10')
  await page.getByLabel('Minute',{exact:true}).selectOption('30')
  await page.getByRole('button',{name:'Save',exact:true}).click()
  await page.getByRole('button',{name:'Reminders',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Reminders'})
  await expect(dialog.getByText('Launch')).toHaveCount(2)
  await expect(dialog.getByText(/10:30 \(/)).toHaveCount(2)
  const entries = await dialog.locator('.loam-reminder-list button').all()
  const first = (await entries[0].boundingBox())!
  const second = (await entries[1].boundingBox())!
  expect(second.y).toBeGreaterThan(first.y + first.height)
  expect(await dialog.locator('.loam-reminder-list').evaluate(list => getComputedStyle(list).rowGap)).toBe('10px')
  await dialog.getByLabel('Close reminders').click()
  await page.clock.fastForward(70000)
  await expect(page.getByLabel('Reminders due')).toBeVisible()
})
