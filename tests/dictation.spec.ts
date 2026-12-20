import {expect,test} from '@playwright/test'

test('dictation recovers from denial, previews interim text and saves the final words once',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('loam-v1:local-open','true')
    localStorage.setItem('loam-v1:tour','completed')
    let attempt=0
    const api=window as any
    api.SpeechRecognition=undefined
    api.webkitSpeechRecognition=class {
      onstart!:()=>void
      onresult!:(event:unknown)=>void
      onend!:()=>void
      start(){
        if(++attempt===1)throw new DOMException('Denied','NotAllowedError')
        this.onstart()
        const part=(transcript:string,isFinal:boolean)=>Object.assign([{transcript}],{isFinal})
        this.onresult({results:[part('One',true),part('tw',false)]})
        this.onresult({results:[part('One',true),part('two',false)]})
      }
      stop(){this.onend()}
    }
  })
  await page.goto('/')
  await page.getByLabel('Capture a new idea').click()
  const notes=page.getByRole('textbox',{name:'Notes',exact:true})
  await notes.fill('Prior')
  const speech=page.getByText('Speech to Text',{exact:true})
  await speech.click()
  await expect(page.getByText(/Allow microphone and speech/)).toBeVisible()
  await page.getByText('Open Notes',{exact:true}).click()
  await expect(notes).toBeFocused()
  await speech.click()
  await expect(page.getByText('two',{exact:true})).toBeVisible()
  await page.getByText('Stop dictation').click()
  await expect(notes).toHaveValue('Prior One two')
  await page.getByRole('button',{name:'Save',exact:true}).click()
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('loam-v1:ideas')||'[]')[0]?.note)).toBe('Prior One two')
})

test('Android continues after a productive pause and stays stopped after a tap',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('loam-v1:local-open','true')
    Object.defineProperty(navigator,'userAgent',{value:'Android'})
    const api=window as any
    api.starts=0
    api.SpeechRecognition=class {
      onstart!:()=>void
      onresult!:(event:unknown)=>void
      onend!:()=>void
      start(){
        this.onstart()
        const words=++api.starts===1?'First':'Second'
        this.onresult({results:[[{transcript:words}]]})
        if(api.starts===1)this.onend()
      }
      stop(){this.onend()}
    }
  })
  await page.goto('/')
  await page.getByLabel('Capture a new idea').click()
  await page.getByText('Speech to Text').click()
  await expect(page.getByRole('textbox',{name:'Notes',exact:true})).toHaveValue('First Second')
  await page.getByText('Stop dictation').click()
  await page.waitForTimeout(600)
  expect(await page.evaluate(()=>(window as any).starts)).toBe(2)
})

test('iPhone Home Screen opens keyboard dictation on Notes even from Script',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('loam-v1:local-open','true')
    Object.defineProperty(navigator,'userAgent',{value:'iPhone'})
    Object.defineProperty(navigator,'standalone',{value:true})
    Object.defineProperty(window,'webkitSpeechRecognition',{value:class {start(){throw Error('Unavailable')}}})
  })
  await page.goto('/')
  await page.getByLabel('Capture a new idea').click()
  await page.getByText('Script',{exact:true}).click()
  await page.getByText('Speech to Text').click()
  await expect(page.getByRole('textbox',{name:'Notes',exact:true})).toBeFocused()
  await expect(page.getByText(/Tap the microphone on your keyboard/)).toBeVisible()
})
