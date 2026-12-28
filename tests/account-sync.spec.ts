import { test,expect,webkit,type Page } from '@playwright/test'
import { profileDefault } from '../src/data'

// Independent browser profiles share a simulated PostgREST store. These tests
// exercise the actual Supabase query builder, without using any user sessions.
type Row = {owner_id:string;revision:number;payload:any}
// A fulfilled Playwright route bypasses context.setOffline. Simulate a
// transport outage separately from navigator.onLine, which can be stale.
const disconnected=new WeakSet<Page>()
async function setDisconnected(page:Page, offline:boolean){
  if(offline)disconnected.add(page)
  else disconnected.delete(page)
  await page.context().setOffline(offline)
}

function accountStore(){
  const rows=new Map<string,Row>()
  async function connect(page:Page,id:string,relay=false){
    await page.route('**/src/lib/supabase.ts*', async route=>{
      const source=await (await route.fetch({maxRetries:2})).text()
      const dep=source.match(/from "([^"]*supabase_supabase-js[^"]*)"/)?.[1]
      if(!dep)throw Error('Missing Supabase dependency')
      await route.fulfill({contentType:'application/javascript',body:`
        import {createClient} from "${dep}"
        import {workspaceFetch} from '/src/lib/workspaceFetch.ts'
        const client=createClient('https://fixture.supabase.co','test',{auth:{persistSession:false},
          ...(${relay} ? {global:{fetch:workspaceFetch('https://fixture.supabase.co')}} : {})})
        const user={id:'${id}',email:'fixture@example.invalid',user_metadata:{full_name:'Account Tester'}}
        export const supabase={from:client.from.bind(client),auth:{
          getSession:async()=>({data:{session:{user}}}),
          onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}}`})
    })
    await page.route('https://fixture.supabase.co/rest/v1/loam_workspaces**',async route=>{
      if(disconnected.has(page))return route.abort('internetdisconnected')
      const request=route.request(),url=new URL(request.url())
      const current=rows.get(id)
      const method=request.method()
      if(method!=='POST')expect(url.searchParams.get('owner_id')).toBe('eq.'+id)
      if(method==='GET')return route.fulfill({json:current?[current]:[]})
      const data=request.postDataJSON()
      if(method==='POST'){
        expect(data.owner_id).toBe(id)
        if(current)return route.fulfill({status:409,json:{code:'23505'}})
      }else{
        expect(method).toBe('PATCH')
        if(url.searchParams.get('revision')!=='eq.'+current?.revision)return route.fulfill({json:[]})
      }
      const revision=data.revision??1
      rows.set(id,{owner_id:id,payload:data.payload,revision})
      return route.fulfill({json:[{revision}]})
    })
  }
  return {rows,connect}
}
const click=(page:Page,name:string)=>page.getByRole('button',{name,exact:true}).click()
const synced=(page:Page)=>expect(page.getByText('Synced to account')).toBeVisible({timeout:15000})
async function create(page:Page,title:string){
  await click(page,'Capture a new idea')
  await page.getByLabel('Idea title').fill(title,{timeout:10000})
  await click(page,'Save')
  await expect(page.getByText(title,{exact:true}).first()).toBeVisible()
}

test('first workspace hydration uses the page loader until account content is ready', async ({page}) => {
  const {connect, rows} = accountStore()
  const owner = 'loading-account'
  rows.set(owner, {owner_id: owner, revision: 1, payload: {
    version: 1, profile: profileDefault, chat_sessions: [], drafts: {},
    ideas: [{id: 'ready-idea', status: 'seed', title: 'Loaded from account', tags: [], note: '', createdAt: '2026-12-22'}],
  }})
  await connect(page, owner)
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route('https://fixture.supabase.co/rest/v1/loam_workspaces**', async route => {
    if (route.request().method() === 'GET') await held
    await route.fallback()
  })
  await page.goto('/#ideas')
  try {
    const loader = page.locator('.loam-workspace-loading')
    await expect(loader.getByRole('status')).toHaveText('Opening your workspace…')
    await expect(loader.locator('.padi-loading-balls span').first()).toHaveCSS('width', '42px')
    await expect(page.locator('#boot-splash')).toHaveCount(0)
  } finally { release() }
  await expect(page.getByText('Loaded from account', {exact: true})).toBeVisible()
  await expect(page.locator('.loam-workspace-loading')).toHaveCount(0)
})

for (const failure of ['disconnected','stalled']) test('mobile catches up through LOAM with direct route '+failure+' and a stale offline signal',async({page})=>{
  const {connect,rows}=accountStore()
  await connect(page,'phone',true)
  await page.goto('/#ideas')
  await synced(page)
  const row=rows.get('phone')!
  let writes=0
  await page.route('**/api/workspace**',async route=>{
    const req=route.request()
    const params=new URL(req.url()).searchParams
    expect(params.get('owner_id')).toBe('eq.phone')
    expect(req.headers().authorization).toBe('Bearer test')
    expect(req.headers().cookie).toBeUndefined()
    if(req.method()==='PATCH'){
      expect(params.get('revision')).toBe('eq.'+row.revision)
      Object.assign(row,req.postDataJSON())
      writes++
    }
    return route.fulfill({json:[params.get('select')==='revision'?{revision:row.revision}:row]})
  })
  if(failure==='disconnected') disconnected.add(page)
  else await page.route('https://fixture.supabase.co/rest/v1/loam_workspaces**',async route=>{
    await new Promise(resolve=>setTimeout(resolve,14000))
    await route.abort().catch(()=>{})
  })
  row.payload.ideas.push({id:'new-cloud',status:'seed',title:'From laptop',tags:[],note:'',createdAt:'2026-12-22'})
  row.revision++
  await page.evaluate(()=>{
    Object.defineProperty(navigator,'onLine',{value:false})
    window.dispatchEvent(new Event('offline'))
  })
  await expect(page.getByText('From laptop',{exact:true})).toBeVisible({timeout:15000})
  await synced(page)
  await create(page,'From phone')
  await expect.poll(()=>row.payload.ideas.length).toBe(2)
  expect(writes).toBeGreaterThan(0)
})

test('a stalled schedule upload retries through LOAM without replaying the write blindly', async ({page})=>{
  const {rows,connect}=accountStore()
  await connect(page,'schedule-upload',true)
  await page.clock.install()
  await page.goto('/#ideas')
  await synced(page)
  await create(page,'Schedule upload')
  await expect.poll(()=>rows.get('schedule-upload')?.payload.ideas.length).toBe(1)
  await synced(page)
  const row=rows.get('schedule-upload')!
  let stalled=false
  let revisionRead=false
  let release!: ()=>void
  const hold=new Promise<void>(resolve=>{release=resolve})
  await page.route('https://fixture.supabase.co/rest/v1/loam_workspaces**',async route=>{
    if(stalled || route.request().method()!=='PATCH') return route.fallback()
    stalled=true
    await hold
    await route.abort().catch(()=>{})
  })
  await page.route('**/api/workspace**',async route=>{
    const request=route.request()
    const query=new URL(request.url()).searchParams
    if(request.method()==='GET') revisionRead=query.get('select')==='revision'
    if(request.method()==='PATCH'){
      expect(revisionRead).toBe(true)
      expect(query.get('revision')).toBe('eq.'+row.revision)
      Object.assign(row,request.postDataJSON())
    }
    return route.fulfill({json:[query.get('select')==='revision'?{revision:row.revision}:row]})
  })
  try {
    await page.getByRole('button',{name:'Schedule upload',exact:true}).click()
    await page.getByText('Schedule',{exact:true}).click()
    await page.locator('input[type=date]').fill('2030-01-02')
    await page.getByLabel('Hour',{exact:true}).selectOption('22')
    await page.getByLabel('Minute',{exact:true}).selectOption('50')
    await click(page,'Save')
    await expect.poll(()=>stalled).toBe(true)
    await page.clock.fastForward(16000)
    await expect.poll(()=>row.payload.ideas[0]?.scheduledTime,{timeout:6000}).toBe('22:50')
  } finally { release() }
})

test('rescheduling an imminent release gets past a stalled read and syncs to another device', async ({page,browser,baseURL})=>{
  const {rows,connect}=accountStore()
  await connect(page,'near-term')
  await page.goto('/#ideas')
  await synced(page)
  await create(page,'Timed release')
  await expect.poll(()=>rows.get('near-term')?.payload.ideas.length).toBe(1)
  await synced(page)
  const observer = await browser.newPage({baseURL})
  await connect(observer,'near-term')
  await observer.goto('/#calendar')
  await synced(observer)
  await page.getByRole('button',{name:'Timed release',exact:true}).click()
  await page.getByText('Schedule',{exact:true}).click()
  await page.locator('input[type=date]').fill('2030-01-02')
  await page.getByLabel('Hour',{exact:true}).selectOption('21')
  await page.getByLabel('Minute',{exact:true}).selectOption('11')
  let stalled=false
  let release!: ()=>void
  const hold=new Promise<void>(resolve=>{release=resolve})
  await page.route('https://fixture.supabase.co/rest/v1/loam_workspaces**',async route=>{
    if(stalled || route.request().method()!=='GET') return route.fallback()
    stalled=true
    await hold
    await route.abort().catch(()=>{})
  })
  try {
    await expect.poll(()=>stalled).toBe(true)
    await page.evaluate(()=>{
      const now=Date.now.bind(Date)
      Date.now=()=>now()+6000
    })
    await click(page,'Save')
    await expect.poll(()=>rows.get('near-term')?.payload.ideas[0]?.scheduledTime,{timeout:6000}).toBe('21:11')
    await expect(observer.getByText(/at 21:11/)).toBeVisible({timeout:12000})
  } finally { release(); await observer.close() }
})

test('WebKit restores a six-idea workspace with recordings and Unicode after a failed download', async ({baseURL}) => {
  test.setTimeout(60000)
  const browser = await webkit.launch()
  try {
    const phone = await browser.newPage({baseURL, viewport:{width:390,height:844}})
    const {rows,connect} = accountStore()
    await connect(phone,'mobile')
    const ideas = Array.from({length:6}, (_,index)=>({
      id:'sample-'+index, title:index ? 'Sample '+index : 'Linkedin Post',
      note:'It’s ready 🎵', tags:[], status:'seed', createdAt:new Date().toISOString(),
      ...(index===1 ? {audioRecording:{dataUrl:'data:audio/webm;base64,'+'A'.repeat(2789000),duration:60,recordedAt:new Date().toISOString()}} : {})
    }))
    rows.set('mobile',{owner_id:'mobile',revision:68,payload:{
      version:1,ideas,profile:{name:'Tester',weeklyGoal:3},chat_sessions:[],drafts:{},tour:'completed'
    }})
    await phone.addInitScript(()=>{
      const key = 'loam-account:mobile:ideas'
      if (!localStorage.getItem(key)) localStorage.setItem(key,'[]')
    })
    await phone.goto('/#ideas')
    await synced(phone)
    await expect(phone.getByText('6 ideas found')).toBeVisible()
    await expect(phone.getByText('Linkedin Post',{exact:true})).toBeVisible()
    await phone.reload()
    await synced(phone)
    const restored = await phone.evaluate(()=>JSON.parse(localStorage.getItem('loam-account:mobile:ideas')!))
    expect(restored[0].note).toBe(ideas[0].note)
    expect(restored[1].audioRecording.dataUrl.length).toBe(ideas[1].audioRecording!.dataUrl.length)
  } finally { await browser.close() }
})

test('two devices restore account data, protect offline edits and isolate owners',async({page,browser,baseURL})=>{
  test.setTimeout(90000)
  const {rows,connect}=accountStore()
  const second=await browser.newPage({baseURL})
  const third=await browser.newPage({baseURL})
  try{
    await connect(page,'owner')
    await page.goto('/')
    await synced(page)
    const payloadReads:string[]=[]
    page.on('request',request=>{
      if(request.method()==='GET' && new URL(request.url()).searchParams.get('select')?.includes('payload')) payloadReads.push(request.url())
    })
    await create(page,'Cross device notes')
    await synced(page)
    expect(payloadReads).toHaveLength(0)
    await click(page,'Open navigation')
    await click(page,'Open Settings')
    await click(page,'Dark')
    await synced(page)
    await connect(second,'owner')
    await second.goto('/')
    await synced(second)
    await expect(second.getByText('Cross device notes',{exact:true})).toBeVisible()
    await expect(second.locator('html')).toHaveAttribute('data-theme','dark')
    // Vite dev has no production precache worker. Load the editor chunk before going offline.
    await click(second,'Capture a new idea')
    await second.getByLabel('Idea title').waitFor()
    await second.keyboard.press('Escape')
    await setDisconnected(second,true)
    await click(second,'Idea bank')
    await create(second,'Offline addition')
    await expect(second.getByText('Waiting to sync. LOAM will retry automatically.')).toBeVisible()
    await setDisconnected(second,false)
    await expect.poll(()=>rows.get('owner')?.payload.ideas.length,{timeout:15000}).toBe(2)
    await click(page,'Close')
    await synced(page)
    await click(page,'Idea bank')
    await expect(page.getByText('Offline addition',{exact:true})).toBeVisible({timeout:20000})
    await connect(third,'other')
    await third.goto('/')
    await synced(third)
    expect(rows.get('other')?.payload.ideas).toEqual([])
    await setDisconnected(second,true)
    await create(second,'Unsynced change')
    await create(page,'Newer cloud version')
    await synced(page)
    await setDisconnected(second,false)
    await expect.poll(()=>rows.get('owner')?.payload.ideas.length,{timeout:15000}).toBe(4)
    await expect(second.getByText('Newer cloud version',{exact:true})).toBeVisible()
    await expect(page.getByText('Unsynced change',{exact:true})).toBeVisible({timeout:20000})
    await expect(second.getByText('Unsynced change',{exact:true})).toBeVisible()
  }finally{await second.close();await third.close()}
})

test('local work stays private until explicitly copied and retains embedded audio',async({page})=>{
  const {rows,connect}=accountStore()
  await connect(page,'owner')
  await page.addInitScript(()=>localStorage.setItem('loam-v1:ideas',JSON.stringify([{
    id:'local',title:'Local recording',status:'seed',tags:[],note:'Test',createdAt:'2026-12-15',
    scheduledFor:'2026-12-18',audioRecording:{dataUrl:'data:audio/webm;base64,AAAA',duration:1}
  }])))
  await page.goto('/')
  await synced(page)
  expect(rows.get('owner')?.payload.ideas).toEqual([])
  await click(page,'Open navigation')
  await click(page,'Open Settings')
  await click(page,'Copy local work into my account')
  await click(page,'Copy to account')
  await expect.poll(()=>rows.get('owner')?.payload.ideas[0]?.audioRecording?.dataUrl).toContain('data:audio/')
  expect(rows.get('owner')?.payload.ideas[0].scheduledFor).toBe('2026-12-18')
  expect(await page.evaluate(()=>localStorage.getItem('loam-v1:ideas'))).toContain('Local recording')
})

for(const entry of ['signup','login'])test('Google '+entry+' starts OAuth only when enabled',async({page})=>{
  await page.route('**/auth/v1/settings',r=>r.fulfill({json:{external:{google:true}}}))
  await page.route('**/auth/v1/authorize**',r=>r.fulfill({contentType:'text/html',body:'OAuth handoff'}))
  await page.goto('/?entry='+entry)
  await click(page,'Continue with Google')
  await expect(page.getByText('OAuth handoff')).toBeVisible()
  await page.goBack()
  await click(page,'Continue with Google')
  await expect(page.getByText('OAuth handoff')).toBeVisible()
  const url=new URL(page.url())
  expect(url.searchParams.get('provider')).toBe('google')
  expect(url.searchParams.get('redirect_to')).toBe(new URL('/',test.info().project.use.baseURL).href)
})


test('copy into a populated account keeps existing work and restores both sets on a clean browser',async({page,browser,baseURL})=>{
  test.setTimeout(65000)
  const {rows,connect}=accountStore()
  const idea={id:'original',title:'Earlier note',status:'seed',tags:[],note:'Keep me',createdAt:'2026-12-15'}
  const chat={id:'original-chat',title:'Earlier session',messages:[],createdAt:'2026-12-15',updatedAt:'2026-12-15'}
  const audio={dataUrl:'data:audio/webm;base64,AAAA',duration:1,recordedAt:'2026-12-15'}
  rows.set('owner',{owner_id:'owner',revision:3,payload:{version:1,profile:{name:'Account Tester',weeklyGoal:3},ideas:[idea],chat_sessions:[chat],drafts:{}}})
  await connect(page,'owner')
  await page.addInitScript(({idea,chat,audio})=>{
    localStorage.setItem('loam-v1:ideas',JSON.stringify([idea,...['First recording','Second recording'].map(title=>({...idea,id:title,title,audioRecording:audio}))]))
    localStorage.setItem('loam-v1:chat_sessions',JSON.stringify([chat,{...chat,id:'copied',title:'New session'}]))
  },{idea,chat,audio})
  await page.goto('/')
  await synced(page)
  await click(page,'Open navigation')
  await click(page,'Open Settings')
  await click(page,'Copy local work into my account')
  await click(page,'Copy to account')
  await expect.poll(()=>rows.get('owner')?.payload.ideas.length).toBe(3)
  const data=rows.get('owner')!.payload
  expect(data.ideas).toContainEqual(idea)
  expect(data.chat_sessions).toContainEqual(chat)
  expect(data.chat_sessions).toHaveLength(2)
  const fresh=await browser.newPage({baseURL})
  try{
    await connect(fresh,'owner')
    await fresh.goto('/#ideas')
    await synced(fresh)
    for(const title of ['Earlier note','First recording','Second recording'])await expect(fresh.getByText(title,{exact:true})).toBeVisible()
    await expect(fresh.getByLabel('Voice recording')).toHaveCount(2)
    await click(fresh,'Open AI helper')
    await click(fresh,'Sessions')
    await expect(fresh.getByText('Earlier session',{exact:true})).toBeVisible()
    await expect(fresh.getByText('New session',{exact:true})).toBeVisible()
  }finally{await fresh.close()}
})

test('an empty legacy cache recovers from a failed first read without user action',async({page})=>{
  const {rows,connect}=accountStore()
  await connect(page,'owner')
  const profile={name:'Account Tester',weeklyGoal:5}
  rows.set('owner',{owner_id:'owner',revision:8,payload:{version:1,profile,ideas:[{
    id:'saved',title:'Saved remotely',status:'seed',tags:[],createdAt:'2026-12-16'
  }],chat_sessions:[],drafts:{}}})
  await page.addInitScript(()=>localStorage.setItem('loam-account:owner:ideas','[]'))
  await page.route('**/rest/v1/loam_workspaces**',r=>r.fulfill({status:503,json:{message:'temporary'}}),{times:1})
  await page.goto('/#ideas')
  await expect(page.getByText('Saved remotely',{exact:true})).toBeVisible({timeout:20000})
  await expect(page.getByRole('button',{name:/sync|version|download .*copy/i})).toHaveCount(0)
  expect(rows.get('owner')?.payload.profile.weeklyGoal).toBe(5)
})

test('cancelled navigation never locks Google submission',async({page})=>{
  await page.route('**/auth/v1/settings',r=>r.fulfill({json:{external:{google:true}}}))
  await page.route('**/auth/v1/authorize**',r=>r.fulfill({contentType:'text/html',body:'OAuth retry'}))
  await page.goto('/?entry=login')
  const button=page.locator('.loam-google-button')
  await button.evaluate(el=>el.closest('form')!.addEventListener('submit',e=>e.preventDefault(),{once:true}))
  await button.click()
  await expect(button).toBeEnabled()
  await button.click()
  await expect(page.getByText('OAuth retry')).toBeVisible()
})

test('a synced workspace opens while its first cloud read is stalled', async ({page}) => {
  const {connect} = accountStore()
  await connect(page, 'owner')
  await page.goto('/')
  await synced(page)
  await create(page, 'Cached on this device')
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('loam-account:owner:sync-v1') ?? 'null')?.revision
  )).toBeGreaterThan(1)

  await page.goto('/#ideas')
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  await page.route('https://fixture.supabase.co/rest/v1/loam_workspaces**', async route => {
    await blocked
    await route.fallback()
  })
  try {
    await page.reload()
    await expect(page.getByText('Cached on this device', {exact: true}).first()).toBeVisible({timeout: 5000})
    await expect(page.getByText('Opening your account workspace…')).toHaveCount(0)
  } finally {
    release()
  }
})

test('a legacy voice idea keeps both devices’ new attachments after an offline edit',async({page,browser,baseURL})=>{
  test.setTimeout(90000)
  const {rows,connect}=accountStore()
  const second=await browser.newPage({baseURL})
  const title='Original recording'
  try {
    await page.addInitScript(()=>localStorage.setItem('loam-account:owner:ideas',JSON.stringify([{
      id:'old',title:'Original recording',note:'',tags:[],status:'seed',createdAt:'2026-12-18',
      audioRecording:{recordedAt:'2026-12-18',duration:1,dataUrl:'data:audio/webm;base64,AAAA'}
    }])))
    for(const device of [page,second]){
      await connect(device,'owner')
      await device.goto('/#ideas')
      await synced(device)
      await device.getByText(title,{exact:true}).first().click()
      await expect(device.locator('.loam-drawer audio')).toHaveCount(1)
    }
    await setDisconnected(second,true)
    await click(page,'+ Add note')
    await page.getByLabel(/Additional note/).fill('A different take')
    await click(page,'Save')
    await expect.poll(()=>Object.keys(rows.get('owner')?.payload.ideas[0]?.attachments??{}).length,{timeout:15000}).toBe(1)
    await second.locator('.loam-drawer input[type=file]').setInputFiles({name:'outline.txt',mimeType:'text/plain',buffer:Buffer.from('draft')})
    await expect(second.locator('a[download]')).toHaveCount(1)
    await click(second,'Save')
    await setDisconnected(second,false)
    await expect.poll(()=>Object.keys(rows.get('owner')?.payload.ideas[0]?.attachments??{}).length,{timeout:20000}).toBe(2)
    expect(rows.get('owner')?.payload.ideas[0].audioRecording.duration).toBe(1)
  }finally{await second.close()}
})

test('calendar catches up on resume and stale offline signals cannot block account sync',async({page,browser,baseURL})=>{
  test.setTimeout(90000)
  const {rows,connect}=accountStore()
  const android=await browser.newPage({baseURL})
  try{
    await connect(page,'calendar-owner')
    await page.goto('/#calendar')
    await synced(page)
    await connect(android,'calendar-owner')
    await android.goto('/#calendar')
    await synced(android)
    await android.evaluate(()=>{
      Object.defineProperty(navigator,'onLine',{configurable:true,value:false})
      window.dispatchEvent(new Event('offline'))
    })
    await click(page,'Plan a release')
    await page.getByLabel('Release title').fill('Calendar across devices')
    await click(page,'Schedule release')
    await expect.poll(()=>rows.get('calendar-owner')?.payload.ideas.length).toBe(1)
    await android.evaluate(()=>window.dispatchEvent(new Event('pageshow')))
    await expect(android.getByText('Calendar across devices',{exact:true})).toBeVisible({timeout:8000})
    await expect(android.getByText(/Offline. Sync|You are offline/)).toHaveCount(0)
    await android.addInitScript(()=>Object.defineProperty(navigator,'onLine',{value:false}))
    await android.reload()
    await synced(android)
    await android.locator('button[aria-current=date]').click()
    await click(android,'New release')
    await android.getByLabel('Release title').fill('Return trip')
    await click(android,'Schedule release')
    await expect(page.getByText('Return trip',{exact:true})).toBeVisible({timeout:12000})
    await click(page,'Close')
    await android.evaluate(()=>Object.defineProperty(document,'hidden',{configurable:true,value:true}))
    await setDisconnected(android,true)
    await android.evaluate(()=>window.dispatchEvent(new Event('offline')))
    await expect(android.getByText('Waiting to sync. LOAM will retry automatically.')).toHaveCount(1)
    await page.locator('button[aria-current=date]').click()
    await click(page,'New release')
    await page.getByLabel('Release title').fill('Background catch-up')
    await click(page,'Schedule release')
    await expect.poll(()=>rows.get('calendar-owner')?.payload.ideas.length).toBe(3)
    await setDisconnected(android,false)
    await android.evaluate(()=>window.dispatchEvent(new Event('online')))
    await expect(android.getByText('Background catch-up',{exact:true})).toHaveCount(1,{timeout:4000})
    // Returning from suspension must start a new read even if the old
    // network request never completed and no online event was dispatched.
    await android.evaluate(() => Object.defineProperty(document, 'hidden', {configurable:true,value:false}))
    let stalled = false
    let release!: () => void
    const hold = new Promise<void>(resolve => { release = resolve })
    await android.route('https://fixture.supabase.co/rest/v1/loam_workspaces**', async route => {
      if (stalled || route.request().method() !== 'GET') return route.fallback()
      stalled = true
      await hold
      await route.abort().catch(() => {})
    })
    try {
      await android.evaluate(() => window.dispatchEvent(new Event('pageshow')))
      await expect.poll(() => stalled).toBe(true)
      const caughtUp = android.waitForResponse(response => response.url().includes('/rest/v1/loam_workspaces') && response.ok(), {timeout:5000})
      await android.evaluate(() => {
        const previous = Date.now
        Date.now = () => previous() + 6000
        window.dispatchEvent(new Event('pageshow'))
      })
      await caughtUp
    } finally {
      release()
    }
  }finally{await android.close()}
})

test('a stale Samsung tab changing sort keeps the schedule saved by the installed app',async({page})=>{
  const {connect,rows}=accountStore()
  await connect(page,'schedule-race')
  await page.goto('/#ideas')
  await synced(page)
  await create(page,'Early release')
  await synced(page)
  // Both surfaces share storage. Simulate a write before this tab handles its storage event.
  await page.evaluate(()=>{
    const key='loam-account:schedule-race:ideas'
    const ideas=JSON.parse(localStorage.getItem(key)!)
    Object.assign(ideas[0],{scheduledFor:'2030-01-02',scheduledTime:'05:35',scheduleZone:'Africa/Freetown'})
    localStorage.setItem(key,JSON.stringify(ideas))
    const order=document.querySelector('option[value="oldest"]')!.parentElement as HTMLSelectElement
    order.value='oldest'
    order.dispatchEvent(new Event('change',{bubbles:true}))
  })
  await expect.poll(()=>rows.get('schedule-race')?.payload.profile.ideaOrder).toBe('oldest')
  expect(rows.get('schedule-race')?.payload.ideas[0].scheduledTime).toBe('05:35')
})
