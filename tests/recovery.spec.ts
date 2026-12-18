import { test, expect } from '@playwright/test'

for (const width of [320, 390, 1200]) {
  test('first session tour at ' + width, async ({page}) => {
    test.setTimeout(60000)
    await page.setViewportSize({ width, height:width===320 ? 568 : 844 })
    await page.emulateMedia({reducedMotion:width===320?'reduce':'no-preference'})
    await page.route('**/src/lib/supabase.ts*', route=>route.fulfill({contentType:'application/javascript',body:`
      const user={id:'fresh',email:'new@example.invalid',user_metadata:{display_name:'Sam'},created_at:'2026-12-15T00:00:00Z',last_sign_in_at:'2026-12-15T00:00:01Z'}
      export const supabase={auth:{getSession:async()=>({data:{session:{user}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},functions:{invoke:()=>{window.aiCalled=true}}}
    `}))
    await page.addInitScript(()=>localStorage.setItem('loam-account:fresh:editing-draft','{"id":"private"}'))
    await page.goto('/')
    const tour=page.getByRole('dialog',{name:'Studio tour'})
    for(let n=1;n<=9;n++){
      await expect(tour.getByText(n+' of 9')).toBeVisible()
      if(n>1) await expect(tour.locator('.tour-ring')).toBeVisible({timeout:12000})
      await expect(page.locator('[aria-label="Install LOAM"]')).toHaveCount(0)
      await page.waitForTimeout(260)
      if(n===9) {
        const menu=page.locator('.loam-menu-dialog[data-preview]')
        await expect(menu).toHaveCSS('position','fixed')
        expect(await menu.evaluate(el=>Number(getComputedStyle(el).zIndex))).toBeGreaterThan(35)
      }
      if([2,4,7,9].includes(n)) await page.screenshot({path:'test-results/walk-'+width+'-'+n+'.png'})
      if(n>1) expect(await tour.evaluate(el=>{
        const a=el.querySelector('.tour-ring')!.getBoundingClientRect(),b=el.querySelector('.tour-bubble')!.getBoundingClientRect()
        return (a.bottom<=b.top || b.bottom<=a.top) && a.width>0 && b.top>=0 && b.bottom<=innerHeight+1
      }), 'layout step '+n).toBeTruthy()
      if(n===4) {
        await tour.getByText('Back').click()
        await tour.getByText('Next').click()
        await expect(tour.locator('.tour-ring')).toBeVisible()
      }
      await tour.getByText(n===9?'Finish':'Next',{exact:true}).click()
    }
    expect(await page.evaluate(()=>[localStorage.getItem('loam-account:fresh:editing-draft'),localStorage.getItem('loam-account:fresh:ideas'), 'aiCalled' in window])).toEqual(['{"id":"private"}','[]',false])
    await page.reload()
    await page.getByLabel('Open navigation').click()
    await page.getByLabel('Open Settings').click()
    await page.getByText('Replay studio tour').click()
    await tour.getByText('Skip').click()
    await expect(page.getByText('Replay studio tour')).toBeVisible()
    await page.reload()
    await expect(page.getByText('Replay studio tour')).toBeVisible()
    await expect(tour).toHaveCount(0)
  })
}

test('installation requires a user gesture and respects dismissal and installation',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('loam-v1:local-open','true'))
  await page.goto('/')
  await page.getByLabel('Open navigation').waitFor()
  const install=page.getByRole('button',{name:'Install LOAM',exact:true})
  await expect(install).toHaveCount(0)
  await page.evaluate(()=>{
    window.dispatchEvent(Object.assign(new Event('beforeinstallprompt',{cancelable:true}),{
      prompt:async()=>{document.title='Prompt invoked'},userChoice:Promise.resolve({outcome:'dismissed'})
    }))
  })
  await page.getByLabel('Dismiss installation').click()
  await expect(install).toHaveCount(0)
  await page.getByLabel('Open navigation').click()
  await page.getByLabel('Open Settings').click()
  await expect(page).not.toHaveTitle('Prompt invoked')
  await install.click()
  await expect(page).toHaveTitle('Prompt invoked')
  await expect(install).toHaveCount(0)
  await page.evaluate(()=>window.dispatchEvent(new Event('appinstalled')))
  await expect(page.locator('.loam-install-card')).toHaveCount(0)
})

test.describe('weekly publishing boundaries',()=>{
  test.use({timezoneId:'America/Los_Angeles'})
  test('Sunday rollover, historical targets and confirmed publications',async({page})=>{
    await page.clock.install({time:new Date('2026-03-09T06:59:45Z')})
    await page.addInitScript(()=>{
      if(localStorage.getItem('loam-v1:local-open')) return
      localStorage.setItem('loam-v1:local-open','true')
      localStorage.setItem('loam-v1:profile',JSON.stringify({name:'Sam',weeklyGoal:2,goalHistory:{'2026-02-23':1,'2026-03-02':2}}))
      const entries=[
        {postedAt:'2026-02-28'}, {postedAt:'2026-03-02'}, {postedAt:'2026-03-08'},
        {scheduledFor:'2026-03-08'}, {postedAt:'2026-03-08',status:'seed'},
        {postedAt:'2026-03-08',isDeleted:true}, {postedAt:'2026-03-12'},
        {scheduledFor:'2026-03-10',status:'scripted',title:'Planned only'}
      ]
      localStorage.setItem('loam-v1:ideas',JSON.stringify(entries.map((item,i)=>({id:'week-'+i,title:'Item',createdAt:'2026-03-08',note:'',tags:[],status:'posted',...item}))))
    })
    await page.goto('/')
    await page.getByRole('button',{name:/Publishing Rhythm/}).click()
    await expect(page.getByText('2 of 2 published')).toBeVisible()
    await expect(page.getByText('2 weeks in a row')).toBeVisible()
    await expect(page.getByText('Planned only')).toBeVisible()
    await page.clock.fastForward(20000)
    await expect(page.getByText('0 of 2 published')).toBeVisible()
    for (let count = 0; count < 3; count++) await page.getByRole('button', {name:'Increase weekly goal'}).click()
    await page.reload()
    await expect(page.getByText('0 of 5 published')).toBeVisible()
    await expect(page.getByText('2 weeks in a row')).toBeVisible()
    await expect(page.getByText('2 / 2 · Goal met')).toBeVisible()
    await expect(page.getByText('1 / 1 · Goal met')).toBeVisible()
    await page.clock.fastForward(7*86400000)
    await expect(page.getByText('2 weeks in a row')).toHaveCount(0)
    await page.getByLabel('Capture a new idea').click()
    await expect(page.getByLabel('Idea title')).toBeVisible()
  })
})

test('Safari installation guidance and cooldown',async({browser})=>{
  const page=await browser.newPage({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'})
  await page.addInitScript(()=>localStorage.setItem('loam-v1:local-open','true'))
  await page.goto('/')
  await page.getByText('How to install LOAM').click()
  await expect(page.getByText(/In Safari, tap Share/)).toBeVisible()
  await page.getByLabel('Dismiss installation').click()
  await page.reload()
  await page.getByLabel('Open navigation').waitFor()
  await expect(page.locator('.loam-install-card')).toHaveCount(0)
  await page.getByLabel('Open navigation').click()
  await page.getByLabel('Open Settings').click()
  await expect(page.getByText('How to install LOAM')).toBeVisible()
  await page.close()
})

test('successful registration opens the tour before installation',async({page})=>{
  await page.route('**/src/lib/supabase.ts*',route=>route.fulfill({contentType:'application/javascript',body:`
    let callback,session=null
    export const supabase={auth:{
      getSession:async()=>({data:{session}}),
      onAuthStateChange:fn=>{callback=fn;return {data:{subscription:{unsubscribe(){}}}}},
      signUp:async()=>{const user={id:'registered',email:'test@example.invalid',user_metadata:{display_name:'Ada'}}
        session={user};callback('SIGNED_IN',session);return {data:{session,user},error:null}}
    }}
  `}))
  await page.goto('/?entry=signup')
  await page.getByLabel('Display name',{exact:true}).fill('Ada')
  await page.getByLabel('Email address',{exact:true}).fill('test@example.invalid')
  await page.getByLabel('Password',{exact:true}).fill('Example-pass1234')
  await page.evaluate(()=>window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'),{prompt:()=>{}})))
  await page.getByRole('button',{name:'Create account',exact:true}).click()
  await expect(page.getByText(/Hey! Welcome to LOAM/)).toBeVisible()
  await expect(page.locator('.loam-install-card')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('.loam-install-card')).toBeVisible()
})

test('Android install acceptance stays distinct from completion',async({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,viewport:{width:360,height:800},userAgent:'Mozilla/5.0 (Linux; Android 14) SamsungBrowser/27.0'})
  await page.addInitScript(()=>localStorage.setItem('loam-v1:local-open','true'))
  await page.goto('/')
  const card=page.locator('.loam-install-card')
  await expect(card).toHaveCount(1)
  expect(await card.evaluate(el=>getComputedStyle(el).position)).toBe('fixed')
  await page.evaluate(()=>window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'),{
    prompt:async()=>{},userChoice:Promise.resolve({outcome:'accepted'})
  })))
  await page.getByRole('button',{name:'Install LOAM',exact:true}).click()
  await expect(card).toContainText('Installation requested')
  await page.evaluate(()=>window.dispatchEvent(new Event('appinstalled')))
  await expect(card).toHaveCount(0)
  await page.close()
})
