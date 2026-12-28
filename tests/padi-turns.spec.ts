import { expect, test } from '@playwright/test'

test('Padi keeps greetings separate, saves both chats, and keeps an over-limit draft', async ({page}) => {
  await page.route('**/src/lib/supabase.ts*', async route => {
    const source = await (await route.fetch()).text()
    const library = source.match(/from "([^"]*supabase_supabase-js[^"]*)"/)?.[1]
    if (!library) throw new Error('Supabase test dependency did not resolve')
    await route.fulfill({ contentType: 'application/javascript', body: `
      import { FunctionsHttpError } from ${JSON.stringify(library)}
      import { padiGreetingReply } from '/supabase/functions/_shared/padi-turn.ts'
      const session = { user: { id: 'padi-fixture', email: 'ordinary@example.invalid' } }
      export const supabase = {
        auth: { getSession: async () => ({ data: { session } }),
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
        functions: { invoke: async (_name, {body}) => {
          const calls = JSON.parse(sessionStorage.getItem('padi-calls') ?? '[]')
          sessionStorage.setItem('padi-calls', JSON.stringify([...calls, body]))
          if (body.input === 'Hi, help me draft an opening hook.') {
            await new Promise(resolve => window.addEventListener('complete-padi-fixture', resolve, {once: true}))
            return { data: { text: 'Open with a useful surprise.' } }
          }
          if (body.input === 'Keep this unfinished thought') return { error: new FunctionsHttpError(
            Response.json({ reason: 'token_limit', reset_at: '2030-01-01T00:00:00Z' }, {status: 429})
          ) }
          return { data: { text: padiGreetingReply(body) } }
        } }
      }
    ` })
  })
  await page.addInitScript(() => {
    if (!localStorage.getItem('loam-account:padi-fixture:chat_sessions')) {
      localStorage.setItem('loam-account:padi-fixture:chat_sessions', JSON.stringify([
        { id: 'project', title: 'Camera Bag Reset', ideaId: 'camera-idea', ideaTitle: 'Camera Bag Reset',
          createdAt: '2026-12-28', updatedAt: 'Just now', messages: [
            {id: 'first', sender: 'claude', text: 'Unfinished shot list details.', timestamp: '10:00'},
          ] },
        { id: 'standalone', title: 'Open chat', createdAt: '2026-12-28', updatedAt: 'Just now', messages: [] },
        { id: 'fresh', title: 'Fresh idea chat', ideaId: 'fresh-idea', ideaTitle: 'Fresh idea',
          createdAt: '2026-12-28', updatedAt: 'Just now', messages: [] },
      ]))
    }
  })
  await page.goto('/')
  const opener = page.getByRole('button', {name: 'Open AI helper', exact: true})
  await opener.click()
  const input = page.getByRole('textbox', {name: 'Message', exact: true})
  const send = page.getByRole('button', {name: 'Send message', exact: true})
  const calls = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('padi-calls') ?? '[]'))
  const returningText = 'Hi! Want to pick up where we left off, or work on something new?'
  await input.fill('I')
  await send.click()
  await expect(page.getByText(returningText, {exact: true})).toBeVisible()
  const [linked] = await calls()
  expect(linked).toMatchObject({ input: 'I', linkedIdea: true, hasHistory: true })
  expect(linked).not.toHaveProperty('context')
  await expect(page.getByText('Unfinished shot list details.', {exact: true})).toBeVisible()

  await input.fill('Hi, help me draft an opening hook.')
  await send.click()
  await expect(send).toBeDisabled()
  await input.press('Enter')
  await input.press('Enter')
  const sent = await calls()
  expect(sent).toHaveLength(2)
  expect(sent[1].input).toBe('Hi, help me draft an opening hook.')
  expect(sent[1].context).toContain('Unfinished shot list details.')
  expect(sent[1].requestKey).not.toBe(linked.requestKey)
  await page.evaluate(() => window.dispatchEvent(new Event('complete-padi-fixture')))
  await expect(page.getByText('Open with a useful surprise.', {exact: true})).toBeVisible()

  await input.fill('I')
  await send.click()
  await expect(page.getByText(returningText, {exact: true})).toHaveCount(2)
  await expect(page.getByText('Open with a useful surprise.', {exact: true})).toHaveCount(1)
  expect((await calls()).at(-1)).not.toHaveProperty('context')

  await page.getByRole('button', {name: 'Sessions', exact: true}).click()
  await page.getByRole('button', {name: /Fresh idea chat/}).click()
  await input.fill('I')
  await send.click()
  await expect(page.getByText('Hi! How can I help with this idea?', {exact: true})).toBeVisible()
  expect((await calls()).at(-1)).toMatchObject({ input: 'I', linkedIdea: true, hasHistory: false })

  await page.getByRole('button', {name: 'Sessions', exact: true}).click()
  await page.getByRole('button', {name: /Open chat/}).click()
  await input.fill('hello')
  await send.click()
  await expect(page.getByText('Hi! What can I help you with?', {exact: true})).toBeVisible()
  const standalone = (await calls()).at(-1)
  expect(standalone).toMatchObject({ input: 'hello', linkedIdea: false })
  expect(standalone).not.toHaveProperty('context')

  await input.fill('Keep this unfinished thought')
  await send.click()
  await expect(page.getByRole('alert')).toContainText('daily Padi token limit')
  await expect(input).toHaveValue('Keep this unfinished thought')
  await page.getByRole('button', {name: 'Minimize', exact: true}).click()
  await opener.click()
  await expect(input).toHaveValue('Keep this unfinished thought')
  await page.reload()
  await opener.click()
  await expect(input).toHaveValue('Keep this unfinished thought')
  await expect(page.getByText('Open with a useful surprise.', {exact: true})).toBeVisible()
  await page.getByRole('button', {name: 'Sessions', exact: true}).click()
  await page.getByRole('button', {name: /Open chat/}).click()
  await expect(page.getByText('Hi! What can I help you with?', {exact: true})).toBeVisible()
})
