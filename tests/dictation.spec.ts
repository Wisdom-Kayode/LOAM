import {expect,test} from '@playwright/test'

test('dictation recovers from denial, previews interim text and saves the final words once',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('loam-v1:local-open','true')
    localStorage.setItem('loam-v1:tour','completed')
    let attempt=0
    const api=window as any
    api.MediaRecorder=undefined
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
  await expect(page.getByText('Open Notes',{exact:true})).toHaveCount(0)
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
    api.MediaRecorder=undefined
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

test('Browser recognition starts on the first tap, survives silence and cancels a pending restart',async({page})=>{
  await page.clock.install()
  await page.addInitScript(()=>{
    localStorage.setItem('loam-v1:local-open','true')
    Object.defineProperty(navigator,'userAgent',{value:'Android'})
    Object.defineProperty(navigator,'standalone',{value:true})
    const api=window as any
    api.MediaRecorder=undefined
    api.starts=0
    api.SpeechRecognition=undefined
    api.webkitSpeechRecognition=class {
      onstart!:()=>void
      onend!:()=>void
      start(){api.current=this;api.starts++;this.onstart()}
      stop(){this.onend()}
    }
  })
  await page.goto('/')
  await page.getByLabel('Capture a new idea').click()
  await page.getByText('Script',{exact:true}).click()
  await page.getByText('Speech to Text').click()
  const stop=page.getByText('Stop dictation')
  await expect(stop).toBeVisible()
  await page.clock.fastForward(45000)
  await page.evaluate(()=>(window as any).current.onerror({error:'no-speech'}))
  await page.clock.fastForward(500)
  expect(await page.evaluate(()=>(window as any).starts)).toBe(2)
  await page.evaluate(()=>(window as any).current.onresult({results:[[{transcript:'A thought'}]]}))
  await page.clock.fastForward(45000)
  await expect(stop).toBeVisible()
  await page.evaluate(()=>(window as any).current.onend())
  await stop.evaluate((button:HTMLElement)=>button.click())
  await page.clock.fastForward(1000)
  await expect(page.getByRole('textbox',{name:'Notes',exact:true})).toHaveValue('A thought')
  expect(await page.evaluate(()=>(window as any).starts)).toBe(2)
})
