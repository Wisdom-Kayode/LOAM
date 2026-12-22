import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('loam-v1:local-open', 'true')
    const ideas = ['Earlier', 'Released', 'Latest'].map((title, i) => ({
      id: 'item' + i, title, tags: [], note: '', status: i === 1 ? 'posted' : 'seed',
      createdAt: new Date().toISOString().slice(0,10), updatedAt: new Date(Date.now() - (2 - i) * 60000).toISOString(),
    }))
    localStorage.setItem('loam-v1:ideas', JSON.stringify(ideas))
  })
  await page.clock.install()
  await page.goto('/')
})

test('Today rotates unfinished ideas and opens from the card padding', async ({ page }) => {
  const card = page.getByRole('region', { name: 'Ideas to continue' })
  await expect(card).toContainText('Latest')
  await expect(card.locator('.loam-icon')).toHaveCount(0)
  await card.getByLabel('Show idea 2 of 2').click()
  await expect(card).toContainText('Earlier')
  await card.getByLabel('Show idea 1 of 2').click()
  await expect(card).toContainText('Latest')
  await expect(card).toContainText('1 of 2')
  await page.clock.fastForward(60001)
  await expect(card).toContainText('Earlier')
  await card.getByLabel('Pause rotation').click()
  await page.clock.fastForward(61000)
  await expect(card).toContainText('Earlier')
  await card.click({ position: { x: 10, y: 12 } })
  await expect(page.getByRole('heading', { name: 'Edit idea' })).toBeVisible()
})

test('the timer keeps its place across tabs and stage actions advance only the current idea', async ({ page }) => {
  const card = page.getByRole('region', { name: 'Ideas to continue' })
  const tab = (name: string) => page.getByRole('button', { name, exact: true }).last().click()
  await expect(card).toContainText('Latest')
  await page.clock.fastForward(35000)
  await tab('Idea bank')
  await expect(card).toHaveCount(0)
  await page.clock.fastForward(30000)
  await tab('Today')
  await expect(card).toContainText('Earlier')
  await tab('Calendar')
  await tab('Today')
  await expect(card).toContainText('Earlier')
  await card.getByText('Start drafting').click()
  await expect(card).toContainText('Earlier')
  await card.getByText('Mark draft ready').click()
  await card.getByText('Mark as published').click()
  await expect(card).toContainText('Latest')
  await expect(card).toContainText('Start drafting')
  await expect(card.getByLabel('Pause rotation')).toHaveCount(0)
  await tab('Idea bank')
  await expect(page.getByRole('button', { name: /Published\s*2/ })).toBeVisible()
})
