import { expect, test } from '@playwright/test'
import { withSchedule,remindersFor } from '../src/lib/reminders'
import type {Idea} from '../src/types'
const idea:Idea={id:'fixture',title:'Launch',note:'',createdAt:'2026-12-19',status:'seed',tags:[]}
test('date-only posts use 9 AM and clearing the schedule cancels both alerts',()=>{
  const planned=withSchedule(idea,'2030-01-01')
  const [due,early]=remindersFor(planned)
  expect(new Date(due.at).getHours()).toBe(9)
  expect(new Date(early.at).getDate()).toBe(31)
  expect(remindersFor(withSchedule(planned))).toHaveLength(0)
  expect(remindersFor({...planned,status:'posted'})).toHaveLength(0)
  expect(remindersFor({...planned,isDeleted:true})).toHaveLength(0)
})
test('New idea schedules both alerts without a separate switch and updates while open',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('loam-v1:local-open','true'))
  await page.clock.install({time:new Date(2030,0,1,10,28,57)})
  await page.goto('/')
  await page.getByLabel('Capture a new idea').click()
  await page.getByLabel('Idea title').fill('Launch')
  await page.getByText('Schedule',{exact:true}).click()
  await page.locator('input[type=date]').fill('2030-01-02')
  await page.locator('input[type=time]').fill('10:30')
  await page.getByRole('button',{name:'Save',exact:true}).click()
  await page.getByRole('button',{name:'Reminders',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Reminders'})
  await expect(dialog.getByText('Launch')).toHaveCount(2)
  await dialog.getByLabel('Close reminders').click()
  await page.clock.fastForward(70000)
  await expect(page.getByLabel('Reminders due')).toBeVisible()
})
