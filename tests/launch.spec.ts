import { expect, test, type Page } from '@playwright/test'

async function local(page: Page) {
  await page.addInitScript(() => localStorage.setItem('loam-v1:local-open', 'true'))
}
async function session(page: Page, read: string, invoke = 'async()=>({data:{text:"Ready"}})') {
  await page.route('**/src/lib/supabase.ts*',route=>route.fulfill({contentType:'application/javascript',body:`
    const session={user:{id:'launch-test',email:'test@example.invalid',user_metadata:{display_name:'Sam'}}}
    let notify
    export const supabase={auth:{getSession:${read},onAuthStateChange:fn=>{
      notify=fn;return {data:{subscription:{unsubscribe(){}}}}
    }},functions:{invoke:${invoke}}}
  `}))
}

test('one continuous splash restores session and route on refresh only', async ({page})=>{
  await session(page,'async()=>{await new Promise(r=>setTimeout(r,1400));return {data:{session}}}')
  await page.goto('/#settings',{waitUntil:'domcontentloaded'})
  await expect(page.getByText('Opening LOAM…',{exact:true})).toBeVisible()
  const art = page.locator('#boot-splash .padi-loading-art')
  await expect.poll(() => art.locator('img').evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  const geometry = await art.evaluate(el => {
    const avatar = el.querySelector('img')!
    const balls = Array.from(el.querySelectorAll('.padi-loading-balls span'))
    const animations = balls.map(ball => ball.getAnimations()[0])
    const rest = balls.map(ball => ball.getBoundingClientRect())
    const avatarTop = avatar.getBoundingClientRect().top
    const frames = [270,870,1470].map(time => {
      for (const animation of animations) { animation.pause(); animation.currentTime = time }
      return balls.map(ball => new DOMMatrixReadOnly(getComputedStyle(ball).transform).m42)
    })
    return {
      frames,
      sizes: rest.map(rect => rect.width),
      gaps: [rest[1].left-rest[0].right,rest[2].left-rest[1].right],
      avatarShift: avatar.getBoundingClientRect().top - avatarTop,
    }
  })
  expect(geometry).toMatchObject({frames:[[-12,0,0],[0,-12,0],[0,0,-12]], sizes:[42,42,42], avatarShift:0})
  expect(geometry.gaps.every(gap => gap > 0)).toBe(true)
  await expect(page.getByText('Your profile')).toBeVisible()
  await expect(page.getByLabel('Display name')).toHaveValue('Sam')
  await expect(page.locator('#boot-splash')).toHaveCount(0)
  await page.getByRole('button',{name:'Calendar',exact:true}).click()
  await expect(page.getByText('Scheduled releases')).toBeVisible()
  await expect(page.locator('#boot-splash')).toHaveCount(0)
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  await page.reload({waitUntil:'domcontentloaded'})
  await expect(page.getByText('Opening LOAM…',{exact:true})).toBeVisible()
  await expect(page.locator('#boot-splash .padi-loading-balls span').first()).toHaveCSS('animation-name','none')
  await expect(page.getByText('Scheduled releases')).toBeVisible()
  await expect(page).toHaveURL(/#calendar$/)
})

test('a hanging session gives recovery without a false storage guarantee',async({page})=>{
  await page.clock.install()
  await session(page,'()=>new Promise(()=>{})')
  await page.goto('/')
  await page.waitForFunction(()=>document.querySelector<HTMLLinkElement>('#loam-fonts')?.media==='all')
  await page.waitForTimeout(150)
  await page.clock.fastForward(2300)
  await expect(page.getByText('LOAM is having trouble connecting')).toBeVisible()
  await expect(page.getByText(/still on this device/)).toHaveCount(0)
  await page.unrouteAll()
  await page.getByRole('button',{name:'Try again'}).click()
  await expect(page.getByText('Every idea needs a place to grow.')).toBeVisible()
})

test('failed entry bundle offers a real reload before React starts',async({page})=>{
  await local(page)
  await page.route('**/src/main.tsx*',route=>route.abort())
  await page.goto('/#calendar')
  await expect(page.locator('#boot-recovery')).toBeVisible({timeout:18000})
  await page.unrouteAll()
  await page.getByText('Reload app').click()
  await expect(page.getByText('Scheduled releases')).toBeVisible()
})

test('malformed idea storage is preserved and an independent section still works',async({page})=>{
  await local(page)
  await page.addInitScript(()=>localStorage.setItem('loam-v1:ideas','{bad-json'))
  await page.goto('/#ideas')
  await expect(page.getByText(/some records could not be read/)).toBeVisible()
  await page.getByLabel('Open navigation').click()
  await page.getByLabel('Open Settings').click()
  await expect(page.getByText('Your profile')).toBeVisible()
  expect(await page.evaluate(()=>localStorage.getItem('loam-v1:ideas'))).toBe('{bad-json')
})

test('silent write failure cannot display a saved confirmation',async({page})=>{
  await local(page)
  await page.goto('/')
  await page.getByLabel('Capture a new idea').click()
  await page.evaluate(()=>{
    const set=Storage.prototype.setItem
    Storage.prototype.setItem=function(key,value){if(!/editing-draft|:ideas/.test(key))set.call(this,key,value)}
  })
  await page.getByLabel('Idea title').fill('Keep this thought')
  await expect(page.getByText(/Could not save this draft/)).toBeVisible()
  await page.getByRole('button',{name:'Save',exact:true}).click()
  await expect(page.getByLabel('Idea title')).toHaveValue('Keep this thought')
  await expect(page.getByText('Idea saved on this device')).toHaveCount(0)
})

test('recording shows a listening expression in the editor and success settles to idle',async({page})=>{
  await local(page)
  await page.addInitScript(()=>{
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>({getTracks:()=>[]})})
    Object.defineProperty(window,'MediaRecorder',{value:class {
      state='inactive'
      mimeType='audio/webm'
      onstop?:()=>void
      start(){this.state='recording'}
      stop(){this.state='inactive';this.onstop?.()}
    }})
  })
  await page.goto('/')
  await expect(page.locator('.loam-ai-float')).toHaveAttribute('data-state','idle')
  await page.getByLabel('Capture a new idea').click()
  await page.getByText('Record Voice').click()
  await expect(page.locator('.loam-editor-avatar [data-expression=listening]')).toBeVisible()
  await page.getByRole('button',{name:/Stop \(/}).click()
  await page.getByLabel('Idea title').fill('Recorded thought')
  await page.getByRole('button',{name:'Save',exact:true}).click()
  await expect(page.locator('.loam-ai-float')).toHaveAttribute('data-state','success')
  await expect(page.locator('.loam-ai-float')).toHaveAttribute('data-state','idle')
  await page.context().setOffline(true)
  await expect(page.locator('.loam-ai-float')).toHaveAttribute('data-state','offline')
})

test('assistant deadline clears the compact loader, retains text and supports retry',async({page})=>{
  await page.clock.install()
  await session(page,'async()=>({data:{session}})','async()=>{if(!window.called){window.called=true; return new Promise(()=>{})} await new Promise(r=>setTimeout(r,300));return {data:{text:"Recovered reply"}}}')
  await page.goto('/')
  await page.getByLabel('Open AI helper',{exact:true}).click()
  await page.getByLabel('Start new session').click()
  await page.getByText('Start with a blank session').click()
  const input=page.getByLabel('Message',{exact:true})
  await input.fill('Keep this message')
  await page.getByLabel('Send message').click()
  await expect(page.locator('.loam-sheet-avatar')).toHaveAttribute('data-state','thinking')
  const loader=page.locator('.loam-ai-loading .padi-loading')
  await expect(loader.getByRole('status')).toHaveText('Writing a response…')
  await expect(loader.locator('.padi-loading-balls span').first()).toHaveCSS('width','20px')
  await expect(page.locator('.loam-sheet-avatar')).toBeHidden()
  await expect(input).toBeEditable()
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect(loader.locator('.padi-loading-balls span').first()).toHaveCSS('animation-name','none')
  await page.clock.fastForward(41000)
  await expect(loader).toHaveCount(0)
  await expect(input).toHaveValue('Keep this message')
  await expect(page.locator('.loam-sheet-avatar')).toHaveAttribute('data-state','error')
  await page.getByRole('button',{name:'Try again'}).click()
  await expect(page.getByText('Recovered reply')).toBeVisible()
  await expect(page.locator('.loam-sheet-avatar')).toHaveAttribute('data-state','responding')
})

test('a held script request keeps feedback within the editor action', async ({page}) => {
  await session(page, 'async()=>({data:{session}})', `()=>new Promise(resolve=>{
    window.addEventListener('release-script',()=>resolve({data:{text:'Open the workshop door.'}}),{once:true})
  })`)
  await page.goto('/')
  await page.getByRole('button', {name: 'Capture a new idea'}).click()
  const editor = page.getByRole('dialog', {name: 'New idea'})
  await editor.getByLabel('Idea title').fill('Workshop sketch')
  await editor.getByRole('button', {name: 'Script', exact: true}).click()
  await editor.getByRole('button', {name: /Draft a 30-second script/}).click()
  const draft = editor.getByRole('button', {name: /Drafting…/})
  await expect(draft).toBeDisabled()
  await expect(draft.locator('.padi-loading-balls span')).toHaveCount(3)
  await expect(editor.getByLabel('Idea title')).toBeEditable()
  await page.evaluate(() => window.dispatchEvent(new Event('release-script')))
  await expect(editor.getByRole('textbox', {name: 'Script', exact: true})).toHaveValue('Open the workshop door.')
  await expect(draft).toHaveCount(0)
})

test('editor recovery actions share a row and close returns to Today',async({page})=>{
  await local(page)
  await page.setViewportSize({width:360,height:800})
  await page.route('**/IdeaDrawer.tsx*',route=>route.fulfill({contentType:'application/javascript',body:'export function IdeaDrawer(){throw Error("test render failure")}'}))
  await page.goto('/')
  await page.getByRole('button',{name:'Capture a new idea'}).click()
  const close=page.getByRole('button',{name:'Close editor'})
  await expect(close).toBeVisible()
  const left=await close.boundingBox()
  const right=await page.getByRole('button',{name:'Reload app'}).boundingBox()
  expect(left!.y).toBe(right!.y)
  expect(left!.x+left!.width).toBeLessThan(right!.x)
  await close.click()
  await expect(close).toHaveCount(0)
})

test('Today resumes the featured idea directly',async({page})=>{
  await local(page)
  await page.addInitScript(()=>localStorage.setItem('loam-v1:ideas',JSON.stringify([{
    id:'sample',title:'Garden notes',note:'Plant basil',tags:[],status:'seed',createdAt:new Date().toISOString()
  }])))
  await page.goto('/')
  const card=page.getByRole('button',{name:/Pick up where you left off.*Garden notes/})
  await expect(card).toBeVisible()
  await expect(page.getByText('I have five minutes')).toHaveCount(0)
  await card.click()
  await expect(page.getByLabel('Idea title',{exact:true})).toHaveValue('Garden notes')
})

test('capture after losing the network on Today',async({page})=>{
  await local(page)
  await page.setViewportSize({width:360,height:800})
  await page.goto('/')
  const capture=page.getByRole('button',{name:'Capture a new idea'})
  await expect(capture).toBeVisible()
  await page.route('**/*',route=>route.abort('internetdisconnected'))
  await page.context().setOffline(true)
  await capture.click()
  await expect(page.getByText('Record Voice',{exact:true})).toBeVisible()
})

test('the requested screen uses a section loader and the assistant remains independent',async({page})=>{
  await local(page)
  await page.goto('/')
  for(const [moduleName,action,variant,content] of [
    ['CalendarScreen','Calendar','calendar','Scheduled releases'],
    ['SettingsScreen','Open Settings','settings','Your profile'],
    ['StreakScreen','Rhythm','rhythm','Weekly activity'],
    ['ClaudeScreen','Open AI helper','assistant','Go to sign in']
  ]){
    let release!:()=>void
    const hold=new Promise<void>(resolve=>{release=resolve})
    const path='**/'+moduleName+'.tsx*'
    await page.route(path,async route=>{await hold;await route.continue()})
    if (action === 'Open Settings') await page.getByLabel('Open navigation').click()
    await page.getByRole('button',{name:action,exact:true}).click()
    try {
      await expect(page.locator('[data-loading='+variant+'] .padi-loading')).toBeVisible()
      await expect(page.locator('[data-loading='+variant+'] .padi-loading-balls span')).toHaveCount(3)
      await expect(page.locator('#boot-splash')).toHaveCount(0)
    } finally {release()}
    await expect(page.getByText(content,{exact:true})).toBeVisible()
    await page.unroute(path)
    if(variant==='assistant') await page.getByRole('button',{name:'Minimize'}).click()
  }
})

test('animation pauses while hidden, respects reduced motion and stays off for navigation',async({page})=>{
  await local(page)
  await page.goto('/')
  const avatar=page.locator('.loam-ai-float .loam-avatar-svg')
  await expect(avatar).toHaveCSS('animation-name','loam-breathe')
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(avatar).toHaveCSS('animation-play-state','paused')
  await page.evaluate(()=>{
    Reflect.deleteProperty(document,'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect(avatar).toHaveCSS('animation-name','none')
  await page.getByRole('button',{name:'Idea bank',exact:true}).click()
  await expect(page.getByText('Capture your first idea')).toBeVisible()
  await expect(page.locator('#boot-splash')).toHaveCount(0)
})

test('a late initial session result cannot replace a newer authenticated session',async({page})=>{
  await session(page,"async()=>{setTimeout(()=>notify('SIGNED_IN',session),100);await new Promise(r=>setTimeout(r,600));return {data:{session:null}}}")
  await page.goto('/#settings')
  await expect(page.getByText('Your profile')).toBeVisible()
  await page.waitForTimeout(750)
  await expect(page.getByLabel('Display name')).toHaveValue('Sam')
  await expect(page).toHaveURL(/#settings$/)
})

test('startup can exit even when neither script executes',async({browser})=>{
  const page=await browser.newPage({javaScriptEnabled:false,reducedMotion:'reduce'})
  try {
    await page.goto('/#ideas')
    await expect(page.locator('#boot-backup')).toBeVisible({timeout:21000})
    await expect(page.locator('#boot-splash .padi-loading')).toBeHidden()
  } finally {await page.close()}
})

test('Trash uses its own loader and an explicit empty state',async({page})=>{
  await local(page)
  let release!:()=>void
  const hold=new Promise<void>(resolve=>{release=resolve})
  await page.route('**/TrashScreen.tsx*',async route=>{await hold;await route.continue()})
  await page.goto('/#trash',{waitUntil:'domcontentloaded'})
  try {await expect(page.locator('[data-loading=trash]')).toBeVisible()}
  finally {release()}
  await expect(page.getByText('Your trash is empty.')).toBeVisible()
})

test('offline launch can use an account cache before its first successful cloud sync', async ({page, request}) => {
  const appModule = await (await request.get('/src/lib/supabase.ts')).text()
  const target = appModule.match(/"VITE_SUPABASE_URL"\s*:\s*"([^"]+)"/)?.[1]
  test.skip(!target, 'Requires the configured Vite dev app')
  const authKey = 'sb-' + new URL(target!).hostname.split('.')[0] + '-auth-token'
  await session(page, `async()=>navigator.onLine
    ? {data:{session:{user:{id:'9218bbd7-4dc1-408d-8682-0192e33dedb5', email:'offline@example.invalid', user_metadata:{}}}}}
    : new Promise(()=>{})`)
  await page.addInitScript((key) => {
    Object.defineProperty(navigator, 'onLine', {configurable: true, value: false})
    const id = '9218bbd7-4dc1-408d-8682-0192e33dedb5'
    const prefix = 'loam-account:' + id
    localStorage.setItem(key, JSON.stringify({user: {id}, expires_at: 1}))
    localStorage.setItem(prefix + ':profile', JSON.stringify({name: 'Offline tester', weeklyGoal: 3}))
    localStorage.setItem(prefix + ':ideas', JSON.stringify([
      {id:'cached-idea', title:'Available offline', note:'Saved on this phone', tags:[], createdAt:'2026-12-15', status:'seed'},
    ]))
  }, authKey)
  await page.goto('/#ideas')
  await expect(page.getByText('Available offline',{exact:true})).toBeVisible()
  await expect(page.getByText(/sync will resume after sign-in is restored/i)).toBeVisible()
  await expect(page.locator('#boot-splash')).toHaveCount(0)
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', {configurable: true, value: true})
    window.dispatchEvent(new Event('online'))
  })
  await expect(page.getByText(/sync will resume after sign-in is restored/i)).toHaveCount(0)
  await expect(page.getByText('Available offline',{exact:true})).toBeVisible()
})

test('a remembered workspace opens while a falsely online connection stalls auth', async ({page}) => {
  await session(page, '()=>new Promise(()=>{})')
  await page.addInitScript(() => {
    const owner = '9218bbd7-4dc1-408d-8682-0192e33dedb5'
    localStorage.setItem('loam-v1:last-workspace-owner', owner)
    localStorage.setItem('loam-account:' + owner + ':ideas', JSON.stringify([
      {id: 'remembered', title: 'Available on this phone', note: '', tags: [], createdAt: '2026-12-15', status: 'seed'},
    ]))
  })
  await page.goto('/#ideas', {waitUntil: 'domcontentloaded'})
  await expect(page.getByText('Available on this phone', {exact: true})).toBeVisible({timeout: 2000})
  await expect(page.locator('#boot-splash')).toHaveCount(0)
})

test('offline without an identified cache shows immediate recovery and retries when online', async ({page}) => {
  await session(page, 'async()=>navigator.onLine ? {data:{session}} : {data:{session:null},error:new TypeError()}')
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'onLine', {configurable: true, value: false})
    localStorage.setItem('loam-account:other-owner:ideas', JSON.stringify([
      {id: 'private', title: 'Another account’s idea', note: '', tags: [], createdAt: '2026-12-15', status: 'seed'},
    ]))
  })
  await page.goto('/#settings', {waitUntil: 'domcontentloaded'})
  await expect(page.getByRole('heading', {name: 'You’re offline'})).toBeVisible({timeout: 2000})
  await expect(page.getByText('Another account’s idea')).toHaveCount(0)
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', {configurable: true, value: true})
    window.dispatchEvent(new Event('online'))
  })
  await expect(page.getByLabel('Display name')).toHaveValue('Sam')
  await expect(page).toHaveURL(/#settings$/)
})
test('Home Screen retries a failed handoff and restores without another login',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'standalone',{value:true})
    Object.defineProperty(navigator,'userAgent',{value:'iPhone'})
  })
  await page.route('**/src/lib/homeScreenSession.ts*',async r=>{
    const body=await (await r.fetch()).text()
    await r.fulfill({contentType:'application/javascript',body:body.replaceAll('import.meta.env.PROD','true')})
  })
  await page.route('**/src/lib/supabase.ts*',r=>r.fulfill({contentType:'application/javascript',body:`
    export const supabase={auth:{
      getSession:async()=>({data:{session:null}}),
      setSession:async()=>({data:{session:{user:{id:'handoff',user_metadata:{full_name:'Test'}}}}}),
      onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})
    }}`}))
  let requests=0
  await page.route('**/api/home-screen-session',r=>++requests===1?r.fulfill({status:503}):r.fulfill({json:{access_token:'fixture',refresh_token:'fixture'}}))
  await page.goto('/')
  await expect(page.getByLabel('Capture a new idea')).toBeVisible({timeout:15000})
  expect(requests).toBe(2)
})
