import { test, expect, chromium, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const sizes = [[360,800],[390,844],[768,1024],[1366,768],[1440,900]]
const gallery = process.env.LOAM_SCREENSHOTS
if (gallery) mkdirSync(gallery,{recursive:true})

async function controlledAccount(page: Page, reply = 'Open with the moment the workshop went quiet. Then explain what changed.') {
  await page.route('**/src/lib/supabase.ts*',route => route.fulfill({contentType:'application/javascript',body:`
    const user={id:'motion',email:'studio@example.invalid',user_metadata:{display_name:'Alex'}}
    let notify
    const session=()=>sessionStorage.getItem('fixture')==='yes'?{user}:null
    export const supabase={auth:{
      getSession:async()=>({data:{session:session()}}),
      onAuthStateChange(fn){notify=fn;return {data:{subscription:{unsubscribe(){}}}}},
      signInWithPassword:async()=>{sessionStorage.setItem('fixture','yes');notify('SIGNED_IN',session());return {data:{session:session()},error:null}},
      signOut:async()=>{sessionStorage.removeItem('fixture');notify('SIGNED_OUT',null);return {error:null}},
      updateUser:async({data})=>{user.user_metadata=data;return {error:null}}
    },functions:{invoke:async(name, options)=>{if(name==='delete-account'){sessionStorage.setItem('mock-delete', options.method);return {error:true}} await new Promise(r=>setTimeout(r,400));return {data:{text:${JSON.stringify(reply)}}}}}}
  `}))
}

for (const [width,height] of sizes) {
  test('studio journey and overlay geometry at '+width+'x'+height,async({page})=>{
    test.setTimeout(100000)
    const uncaught:string[]=[]
    page.on('pageerror',e=>uncaught.push(e.name))
    await page.setViewportSize({width,height})
    await controlledAccount(page)
    await page.addInitScript(()=>{
      if(sessionStorage.getItem('fixture'))return
      sessionStorage.setItem('fixture','yes')
      const date=new Date()
      const day=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
      const today=day(date)
      date.setDate(date.getDate()+2)
      const ideas=[
        {title:'What I noticed at the workshop',status:'sprouting',nextStep:'Write the opening line.'},
        {title:'How I plan a week of videos',status:'seed'},
        {title:'Lessons from my first project',status:'scripted',scheduledFor:day(date),scheduledTime:'16:30'},
        {title:'My first week filming',status:'posted',postedAt:today}]
      localStorage.setItem('loam-account:motion:ideas',JSON.stringify(ideas.map((idea,i)=>({id:'item-'+i,createdAt:today,tags:[],note:'',...idea}))))
    })
    const click=(name:string)=>page.getByRole('button',{name,exact:true}).click()
    const capture=async(name:string)=>{
      await page.evaluate(async()=>{
        await document.fonts.ready
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        await Promise.allSettled(document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).map(a=>a.finished))
      })
      const failures=await page.evaluate(()=>{
        const failed:string[]=[]
        if(document.documentElement.scrollWidth>innerWidth+1)failed.push('document overflow')
        for(const el of document.querySelectorAll<HTMLElement>('dialog[open],.loam-navigation,.loam-ai-float,.loam-header-wordmark')){
          const r=el.getBoundingClientRect()
          if(r.left < -1 || r.right>innerWidth+1 || r.bottom>innerHeight+1 || el.scrollWidth>el.clientWidth+2)failed.push(el.className)
          if(el instanceof HTMLImageElement && !el.naturalWidth)failed.push('logo decode')
        }
        const nav=document.querySelector('nav')!.getBoundingClientRect()
        const logo=document.querySelector('.loam-header-wordmark')!.getBoundingClientRect()
        if(nav.top<logo.bottom || nav.top<innerHeight*.75)failed.push('nav overlaps header')
        const avatar=document.querySelector('.loam-ai-float')?.getBoundingClientRect()
        if(avatar && nav.right>avatar.left)failed.push('avatar overlaps nav')
        return failed
      })
      if(gallery)await page.screenshot({path:join(gallery,width+'-'+name+'.png')})
      expect.soft(failures,name).toEqual([])
    }
    await page.goto('/')
    await page.getByRole('heading',{name:/Alex/}).waitFor()
    await capture('today')
    await click('Reminders')
    await expect(page.getByText(/No reminders yet/)).toBeVisible()
    await page.keyboard.press('Escape')
    await click('Open navigation')
    await capture('drawer')
    await page.keyboard.press('Escape')
    await expect(page.getByLabel('Open navigation')).toBeFocused()
    await click('Idea bank')
    await page.getByRole('heading',{name:'Idea bank',exact:true}).waitFor()
    await capture('ideas')
    await expect(page.locator('.swipe-action-reveal-right,.swipe-action-reveal-left')).toHaveCount(0)
    await click('Capture a new idea')
    await page.getByLabel('Idea title').fill('Camera notes')
    await expect(page.getByText('Draft saved on this device.')).toBeVisible()
    await capture('editor')
    await click('Save')
    await expect(page.getByText('Idea saved on this device')).toBeVisible()
    await page.getByText('Camera notes',{exact:true}).click()
    await page.getByLabel('Idea title').fill('Revised camera notes')
    await click('Save')
    await expect(page.getByText('Revised camera notes',{exact:true})).toBeVisible()
    await click('Calendar')
    await page.getByText('Scheduled releases').waitFor()
    await page.reload()
    await page.getByText('Scheduled releases').waitFor()
    await expect(page).toHaveURL(/#calendar$/)
    await capture('calendar')
    expect(await page.locator('.loam-calendar-days').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(7)
    await click('Rhythm')
    await page.getByText('Weekly activity').waitFor()
    await capture('rhythm')
    await click('Decrease weekly goal')
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuemax','2')
    await click('Open AI helper')
    await click('Start new session')
    await click('Start with a blank session')
    const message=page.getByLabel('Message',{exact:true})
    await message.fill('Help me open my workshop story.')
    await message.press('Enter')
    await expect(page.getByText(/Open with the moment/)).toBeVisible()
    await message.fill('Keep this draft')
    await capture('assistant')
    await click('Full screen')
    await capture('expanded')
    const sheet=page.getByRole('dialog',{name:'AI helper'})
    await expect(sheet).toHaveClass(/is-expanded/)
    expect((await sheet.boundingBox())!.width).toBeGreaterThanOrEqual(width-2)
    await click('Smaller view')
    await click('Minimize')
    await click('Open AI helper')
    await expect(message).toHaveValue('Keep this draft')
    await page.keyboard.press('Escape')
    await page.getByLabel('Open navigation').click()
    await click('Open Settings')
    await page.getByText('Your profile').waitFor()
    await capture('settings')
    await page.getByLabel('Display name').fill('AlexandriaLongNameWithoutSpaces'.repeat(2).slice(0,60))
    await click('Save name')
    await expect(page.getByText('Display name saved.')).toBeVisible()
    await page.getByRole('button',{name:'Dark',exact:true}).click()
    await click('Today')
    await capture('long-name-dark')
    await page.getByLabel('Open navigation').click()
    await click('Open Settings')
    await click('Sign out')
    await expect(page.getByLabel('Open navigation')).toHaveCount(0)
    await page.goto('/?entry=login')
    await page.getByLabel('Email address',{exact:true}).fill('studio@example.invalid')
    await page.getByLabel('Password',{exact:true}).fill('Controlled-test-only')
    await page.getByRole('button',{name:'Log in',exact:true}).first().click()
    await page.getByLabel('Open navigation').waitFor()
    await page.reload()
    await expect(page.getByLabel('Open navigation')).toBeVisible()
    expect(uncaught).toEqual([])
  })
}

test('browser MediaRecorder captures synthetic audio and speech events populate notes',async({baseURL})=>{
  const browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
  try {
    const page=await browser.newPage({baseURL,viewport:{width:390,height:844}})
    const errors:string[]=[]
    page.on('pageerror',e=>errors.push(e.name))
    await page.addInitScript(()=>{
      localStorage.setItem('loam-v1:local-open','true')
      Object.defineProperty(window,'OfflineAudioContext',{value:undefined})
      Object.defineProperty(window,'SpeechRecognition',{value:class {
        onstart?:()=>void
        onresult?:(event:unknown)=>void
        onend?:()=>void
        start(){this.onstart?.();this.onresult?.({resultIndex:0,results:[[{transcript:'Speech test in the studio'}]]});this.onend?.()}
        stop(){this.onend?.()}
      }})
    })
    await page.goto('/')
    await page.getByLabel('Capture a new idea').click()
    await page.getByText('Speech to Text').click()
    await expect(page.getByLabel('Idea title')).toHaveValue('Speech test in the studio')
    await page.getByText('Record Voice').click()
    const stop=page.getByRole('button',{name:/Stop \(/})
    await expect(stop).toBeVisible({timeout:20000})
    await page.waitForTimeout(850)
    await stop.click()
    await expect(page.locator('audio')).toHaveAttribute('src',/^data:audio\/.+base64,.{100,}/)
    await page.getByRole('button',{name:'Save',exact:true}).click()
    await page.reload()
    await page.getByRole('button',{name:'Idea bank',exact:true}).click()
    await expect(page.getByRole('group', { name: 'Voice recording' }).locator('audio')).toHaveAttribute('src',/^data:audio\//)
    expect(errors).toEqual([])
  } finally {await browser.close()}
})

test('navigation moves the selected pill and reduced motion stops transitions', async ({page})=>{
  await page.setViewportSize({width:390,height:844})
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.addInitScript(()=>localStorage.setItem('loam-v1:local-open','true'))
  await page.goto('/')
  const nav=page.locator('.loam-navigation')
  await expect(nav).toBeVisible()
  const pill=()=>nav.evaluate(el=>getComputedStyle(el,'::before').transform)
  const initial=await pill()
  await nav.evaluate(el=>el.addEventListener('transitionrun',event=>{
    if(event instanceof TransitionEvent && event.pseudoElement==='::before' && event.propertyName==='transform')el.setAttribute('data-moved','yes')
  }))
  await page.getByRole('button',{name:'Calendar',exact:true}).click()
  await expect(nav).toHaveAttribute('data-moved','yes')
  await expect.poll(pill).not.toBe(initial)
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect.poll(()=>nav.evaluate(el=>getComputedStyle(el,'::before').transitionDuration)).toBe('0s')
})


test('Today shortcuts open voice controls and import a local text draft',async ({page})=>{
  await page.addInitScript(()=>localStorage.setItem('loam-v1:local-open','true'))
  await page.goto('/')
  await expect.poll(()=>page.locator('.loam-ai-float img').evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBe(1254)
  await page.getByRole('button',{name:'Record',exact:true}).click()
  await expect(page.getByRole('button',{name:'Record Voice'})).toHaveAttribute('data-voice','true')
  await page.keyboard.press('Escape')
  const picker=page.getByLabel('Import text or Markdown')
  await picker.setInputFiles({name:'empty.md',mimeType:'text/markdown',buffer:Buffer.from('')})
  await expect(page.getByText(/Choose a nonempty/)).toBeVisible()
  await picker.setInputFiles({name:'Workshop.md',mimeType:'text/markdown',buffer:Buffer.from('First take')})
  await expect(page.getByLabel('Idea title')).toHaveValue('Workshop')
  await expect(page.getByText('Draft saved on this device.')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Notes', exact: true })).toHaveValue('First take')
  await page.getByRole('button',{name:'Save',exact:true}).click()
  await page.reload()
  await expect(page.getByText('Workshop',{exact:true})).toBeVisible()
})

test('denying the microphone leaves a usable text editor',async({page,context})=>{
  await context.grantPermissions([])
  await page.addInitScript(()=>localStorage.setItem('loam-v1:local-open','true'))
  await page.goto('/')
  await page.getByRole('button',{name:'Record',exact:true}).click()
  await page.getByRole('button',{name:'Record Voice'}).click()
  await expect(page.getByText(/could not access your microphone/)).toBeVisible({timeout:15000})
  await page.getByLabel('Idea title').fill('Typed instead')
  await page.getByRole('button',{name:'Save',exact:true}).click()
  await expect(page.getByText('Typed instead',{exact:true})).toBeVisible()
})

test('missing assistant service keeps the message and permits retry',async({page})=>{
  await page.route('**/src/lib/supabase.ts*',async route=>{
    const original=await route.fetch()
    const body=await original.text()
    const dependency=body.match(/from "([^"]*supabase_supabase-js[^"]*)"/)?.[1]
    if(!dependency) throw Error('Supabase client import unavailable')
    await route.fulfill({contentType:'application/javascript',body:`
      import {FunctionsHttpError} from "${dependency}"
      const user={id:'absent',email:'test@example.invalid',user_metadata:{display_name:'Alex'}}
      let count=0
      export const supabase={auth:{getSession:async()=>({data:{session:{user}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
        functions:{invoke:async()=>count++ ? {data:{text:'Service restored'}} : {error:new FunctionsHttpError(new Response(null,{status:404}))}}}`})
  })
  await page.goto('/')
  await page.getByRole('button',{name:'Open AI helper'}).click()
  await page.getByRole('button',{name:'Start new session'}).click()
  await page.getByRole('button',{name:'Start with a blank session'}).click()
  const message=page.getByLabel('Message',{exact:true})
  await message.fill('Test my introduction')
  await message.press('Enter')
  await expect(page.getByText(/AI is unavailable on this installation/)).toBeVisible()
  await expect(message).toHaveValue('Test my introduction')
  await page.getByRole('button',{name:/retry|try again/i}).click()
  await expect(page.getByText('Service restored')).toBeVisible()
})

for (const dark of [false, true]) {
  test(`Padi starters and structured replies are readable in ${dark ? 'dark' : 'light'} mode`, async ({page}, testInfo) => {
    await page.setViewportSize({width: 360, height: 800})
    const response = [
      '### Concept', 'Show how a single change made the workshop easier to follow.',
      '', '**Hook:** “I changed **one thing** about this workshop.”',
      '', 'Shot list:', '1. Start with the empty room.', '2. Show the before and after.',
      '', 'Next step: Record *one short take*.',
    ].join('\n')
    await controlledAccount(page, response)
    await page.addInitScript((theme) => {
      sessionStorage.setItem('fixture', 'yes')
      localStorage.setItem('loam-account:motion:profile', JSON.stringify({themeMode: theme}))
    }, dark ? 'dark' : 'light')
    await page.goto('/')
    await page.getByRole('button', {name: 'Open AI helper'}).click()
    const sheet = page.getByRole('dialog', {name: 'AI helper'})
    await expect(sheet.getByText(/Write an opening hook, plan what to film/)).toBeVisible({timeout: 15000})
    await expect(page.locator('html')).toHaveAttribute('data-theme', dark ? 'dark' : 'light')
    await sheet.getByRole('button', {name: 'Start a conversation'}).click()
    await sheet.getByRole('button', {name: 'Find an opening hook'}).click()
    const message = sheet.getByRole('textbox', {name: 'Message'})
    await expect(message).toHaveValue(/^Help me write an opening hook/)
    await expect(sheet.locator('.loam-chat-reply')).toHaveCount(0)
    await message.fill('Help me introduce the workshop.')
    await sheet.getByRole('button', {name: 'Send message'}).click()

    const reply = sheet.locator('.loam-chat-reply')
    await expect(reply.getByRole('heading', {name: 'Concept'})).toBeVisible()
    const hook = reply.locator('.loam-reply-hook')
    await expect(hook.getByRole('heading', {name: 'Opening hook'})).toBeVisible()
    await expect(hook.locator('strong')).toHaveText('one thing')
    await expect(reply.getByRole('listitem')).toHaveCount(2)
    await expect(reply.locator('em')).toHaveCSS('font-style', 'normal')
    await expect(reply.locator('li').first()).toHaveCSS('font-size', '16px')
    await expect(reply).not.toContainText('**')
    await expect.poll(() => sheet.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
    await sheet.getByRole('button', {name: 'Full screen'}).click()
    await page.screenshot({animations: 'disabled', path: testInfo.outputPath('padi-reply.png')})
    await page.reload()
    await page.getByRole('button', {name: 'Open AI helper'}).click()
    await expect(hook).toContainText('I changed one thing about this workshop.')
    await sheet.getByRole('button', {name: 'Open as script draft'}).click()
    const editor = page.getByRole('dialog', {name: 'New idea'})
    await editor.getByRole('button', {name: 'Script', exact: true}).click()
    await expect(editor.getByRole('textbox', {name: 'Script', exact: true})).toHaveValue(response)
  })
}

test('navigation closes on a left swipe and keeps the close button', async ({page, context, browserName}) => {
  await page.setViewportSize({width:390,height:844})
  await page.addInitScript(() => localStorage.setItem('loam-v1:local-open', 'true'))
  await page.goto('/')
  const opener = page.getByRole('button', {name:'Open navigation'})
  const drawer = page.getByRole('dialog', {name:'Studio navigation'})
  await expect(page.locator('#boot-splash')).toHaveCount(0)
  await opener.focus()
  await opener.click()
  await expect(drawer).toBeVisible()
  await expect.poll(async () => Math.round((await drawer.boundingBox())!.x)).toBe(0)
  const panel = drawer.locator('aside')
  const cdp = browserName === 'chromium' ? await context.newCDPSession(page) : null
  const swipe = async (dx: number, dy: number) => {
    if (cdp) {
      await cdp.send('Emulation.setTouchEmulationEnabled', {enabled:true})
      await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[{x:240,y:220}]})
      await cdp.send('Input.dispatchTouchEvent', {type:'touchMove', touchPoints:[{x:240+dx,y:220+dy}]})
      await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]})
    } else {
      const origin = {pointerType:'touch', pointerId:6, isPrimary:true, clientX:240, clientY:220, bubbles:true}
      await panel.dispatchEvent('pointerdown', origin)
      const end = {...origin, clientX:240+dx, clientY:220+dy}
      await panel.dispatchEvent('pointermove', end)
      await panel.dispatchEvent('pointerup', end)
    }
  }
  await swipe(-8, 80)
  await expect(drawer).toBeVisible()
  await swipe(-30, 2)
  await expect(drawer).toBeVisible()
  await swipe(-140, 5)
  await expect(drawer).toBeHidden()
  await expect(opener).toBeFocused()
  await opener.click()
  await drawer.getByRole('button', {name:'Close menu'}).click()
  await expect(drawer).toBeHidden()
})

test('account shortcut offers sign-out and confirmed deletion without opening Settings', async ({page}) => {
  await controlledAccount(page)
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('fixture-visited')) sessionStorage.setItem('fixture','yes')
    sessionStorage.setItem('fixture-visited','yes')
  })
  await page.goto('/')
  const openAccount = async () => {
    await page.getByRole('button', {name:'Open navigation'}).click()
    await page.getByRole('button', {name:'Alex Account actions'}).click()
  }
  await openAccount()
  const actions = page.getByRole('dialog', {name:'Account actions'})
  await expect(actions.getByRole('button', {name:'Sign out'})).toBeVisible()
  await expect(page.getByRole('heading', {name:'Settings',exact:true})).toHaveCount(0)
  const confirmation = page.getByRole('dialog', {name:'Delete your account'})
  await actions.getByRole('button', {name:'Delete account'}).click()
  await expect(confirmation).toBeVisible()
  await confirmation.getByRole('button', {name:'Cancel'}).click()
  expect(await page.evaluate(() => sessionStorage.getItem('mock-delete'))).toBeNull()
  await page.getByRole('button', {name:'Open navigation'}).click()
  await page.getByRole('button', {name:'Open Settings'}).click()
  await page.getByRole('button', {name:'Delete account',exact:true}).click()
  await confirmation.getByRole('button', {name:'Delete account'}).click()
  await expect(confirmation.getByRole('alert')).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.getItem('mock-delete'))).toBe('DELETE')
  await confirmation.getByRole('button', {name:'Cancel'}).click()
  await openAccount()
  await actions.getByRole('button', {name:'Sign out'}).click()
  await expect(page.getByText('Every idea needs a place to grow.')).toBeVisible()
  await page.goto('/?entry=login')
  await page.getByLabel('Email address').fill('fixture@example.invalid')
  await page.getByLabel('Password', {exact:true}).fill('Fixture password')
  await page.getByRole('button', {name:'Log in',exact:true}).click()
  await openAccount()
  await actions.getByRole('button', {name:'Switch account'}).click()
  await expect(page.getByRole('heading',{name:'Welcome back'})).toBeVisible()
  await expect(page).toHaveURL(/entry=login/)
})
test('record beyond 40 seconds, reopen and append clips, notes and files',async({baseURL})=>{
  test.setTimeout(120000)
  const browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
  try {
    const page=await browser.newPage({baseURL,viewport:{width:390,height:844}})
    await page.addInitScript(()=>localStorage.setItem('loam-v1:local-open','true'))
    await page.goto('/')
    await page.getByLabel('Capture a new idea').click()
    await page.getByLabel('Idea title').fill('Multi clip')
    const editor=page.locator('.loam-drawer')
    const save=editor.getByRole('button',{name:'Save',exact:true})
    for(const seconds of [62,2]){
      await editor.getByText('Record Voice').click()
      const stop=editor.getByRole('button',{name:/Stop \(/})
      await expect(stop).toBeVisible()
      await page.waitForTimeout(seconds*1000)
      await stop.click()
      await expect(editor.locator('audio')).toHaveCount(seconds===62?1:2)
      if(seconds===62){
        await save.click()
        await page.getByText('Multi clip',{exact:true}).first().click()
      }
    }
    await editor.getByText('+ Add note').click()
    await editor.getByLabel(/Additional note/).fill('Another angle')
    await editor.locator('input[type=file]').setInputFiles(['one','two'].map(name=>({name:name+'.txt',mimeType:'text/plain',buffer:Buffer.from(name)})))
    await expect(editor.locator('a[download]')).toHaveCount(2)
    await save.click()
    await page.reload()
    await page.getByText('Multi clip',{exact:true}).first().click()
    await expect(editor.getByLabel(/Additional note/)).toHaveValue('Another angle')
    await expect(editor.locator('a[download]')).toHaveCount(2)
    await expect(editor.locator('audio')).toHaveCount(2)
    for(const audio of await editor.locator('audio').all()) await audio.evaluate(async el=>{await el.play();el.pause()})
  }finally{await browser.close()}
})
