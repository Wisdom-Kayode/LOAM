import { expect, test } from '@playwright/test'

test('rapid sign-up submissions call auth once and show a friendly error', async ({page}) => {
  await page.route('**/src/lib/supabase.ts*', route => route.fulfill({
    contentType:'application/javascript',
    body:`export const supabase={auth:{
      getSession:async()=>({data:{session:null}}),
      onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
      signUp:async()=>{
        sessionStorage.setItem('fixture-signups',String(Number(sessionStorage.getItem('fixture-signups'))+1))
        await new Promise(resolve=>setTimeout(resolve,150))
        return {error:{message:'Fixture low-level database error'}}
      }
    }}`,
  }))
  await page.goto('/?entry=signup')
  await page.getByRole('textbox',{name:'Display name'}).fill('Test creator')
  await page.getByRole('textbox',{name:'Email address'}).fill('fixture@example.invalid')
  await page.getByLabel('Password',{exact:true}).fill('fixture-password')
  await page.getByRole('button',{name:'Create account',exact:true}).evaluate(button => {
    const form = (button as HTMLButtonElement).form!
    form.requestSubmit()
    form.requestSubmit()
  })
  await expect(page.getByRole('alert')).toContainText('Could not create your account')
  await expect(page.getByText('Fixture low-level database error')).toHaveCount(0)
  expect(await page.evaluate(()=>sessionStorage.getItem('fixture-signups'))).toBe('1')
  await page.getByRole('button',{name:'Back to welcome'}).click()
  await page.getByRole('button',{name:'Get started'}).click()
  await expect(page.getByRole('textbox',{name:'Display name'})).toHaveValue('Test creator')
  await expect(page.getByLabel('Password',{exact:true})).toHaveValue('fixture-password')
})

for (const dark of [false, true]) test(`mobile form guards and draft recovery in ${dark ? 'dark' : 'light'} mode`, async ({page}) => {
  await page.setViewportSize({width:360,height:800})
  await page.addInitScript(isDark => {
    localStorage.setItem('loam-account:fixture:tour', 'completed')
    localStorage.setItem('loam-account:fixture:profile', JSON.stringify({
      name:'Fixture', weeklyGoal:3, themeMode:isDark ? 'dark' : 'light',
    }))
  }, dark)
  await page.route('**/src/lib/supabase.ts*', route => route.fulfill({
    contentType:'application/javascript',
    body:`export const supabase={auth:{getSession:async()=>({data:{session:{user:{id:'fixture',email:'fixture@example.invalid'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}}`,
  }))
  await page.goto('/#calendar')
  await expect(page.locator('html')).toHaveAttribute('data-theme', dark ? 'dark' : 'light')
  await page.getByRole('button',{name:'Plan a release',exact:true}).click()
  const planner = page.getByRole('dialog',{name:'Plan a release'})
  const title = planner.getByRole('textbox',{name:'Release title'})
  await title.fill('Keep this release')
  await planner.getByRole('textbox',{name:'Notes or hook (optional)'}).fill('Keep these notes')
  await planner.getByRole('button',{name:'Close scheduling'}).click()
  await page.getByRole('button',{name:'Plan a release',exact:true}).click()
  await expect(title).toHaveValue('Keep this release')
  const notes = planner.getByRole('textbox',{name:'Notes or hook (optional)'})
  await expect(notes).toHaveValue('Keep these notes')
  await notes.focus()
  await page.evaluate(() => {
    // Desktop automation has no mobile keyboard. Simulate its visual viewport.
    Object.defineProperty(window.visualViewport,'height',{configurable:true,value:380})
    window.visualViewport!.dispatchEvent(new Event('resize'))
  })
  await expect(page.locator('html')).toHaveAttribute('data-keyboard-visible','')
  await expect.poll(async () => {
    const box = await notes.boundingBox()
    return box ? box.y + box.height : 800
  }).toBeLessThan(380)
  await planner.locator('form').evaluate((form: HTMLFormElement) => {
    form.requestSubmit()
    form.requestSubmit()
  })
  await expect(page.getByRole('button',{name:/Keep this release/})).toHaveCount(1)
  const reminders = page.getByRole('dialog',{name:'Publishing reminders'})
  if (await reminders.isVisible()) await reminders.getByRole('button',{name:'Close',exact:true}).click()
  await page.getByRole('button',{name:'Capture',exact:false}).click()
  const editor = page.getByRole('dialog',{name:'New idea'})
  await editor.getByRole('textbox',{name:'Idea title'}).fill('Keep this idea')
  await editor.getByRole('button',{name:'Close idea'}).click()
  await page.getByRole('button',{name:'Keep draft and close'}).click()
  await page.getByRole('button',{name:'Capture',exact:false}).click()
  await expect(editor.getByRole('textbox',{name:'Idea title'})).toHaveValue('Keep this idea')
  await editor.getByRole('button',{name:'Close idea'}).click()
  await page.getByRole('button',{name:'Keep draft and close'}).click()
  await page.getByRole('button',{name:'Open navigation'}).click()
  await page.getByRole('button',{name:'Open Settings'}).click()
  await page.getByRole('textbox',{name:'Display name'}).fill('Unsaved profile name')
  await page.getByPlaceholder('Add a topic').fill('Unsaved topic')
  await page.getByRole('button',{name:'Close',exact:true}).click()
  await page.getByRole('button',{name:'Open navigation'}).click()
  await page.getByRole('button',{name:'Open Settings'}).click()
  await expect(page.getByRole('textbox',{name:'Display name'})).toHaveValue('Unsaved profile name')
  await expect(page.getByPlaceholder('Add a topic')).toHaveValue('Unsaved topic')
})
