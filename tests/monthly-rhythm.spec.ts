import { expect, test } from '@playwright/test'
import { monthlyRhythm, recordIdeaWork } from '../src/lib/monthlyRhythm'
import { profileDefault } from '../src/data'
import type { Idea } from '../src/types'

const seed: Idea = { id: 'seed', title: 'A first idea', note: '', status: 'seed', tags: [], createdAt: '2026-11-02' }

test('idea credit requires new work and deduplicates each day', () => {
  const first = recordIdeaWork(seed, undefined, '2026-11-02')
  const cosmetic = recordIdeaWork({ ...first, title: 'A FIRST IDEA!', isPinned: true }, first, '2026-11-03')
  expect(cosmetic.rhythmWork?.days).toEqual(['2026-11-02'])
  const progress = recordIdeaWork({ ...cosmetic, note: 'Include three concrete examples' }, cosmetic, '2026-11-03')
  const scripted = recordIdeaWork({ ...progress, status: 'scripted' }, progress, '2026-11-03')
  expect(scripted.rhythmWork?.days).toEqual(['2026-11-02', '2026-11-03'])
  const reverted = recordIdeaWork({ ...scripted, status: 'seed', note: '' }, scripted, '2026-11-04')
  const recycled = recordIdeaWork({ ...reverted, status: 'scripted', note: progress.note }, reverted, '2026-11-05')
  expect(recycled.rhythmWork?.days).toEqual(scripted.rhythmWork?.days)
})

test('week goals carry forward, day credit is capped, and comparison stops at today', () => {
  const now = new Date(2026, 11, 16, 12)
  const profile = { ...profileDefault, weeklyGoal: 3, goalHistory: { '2026-11-02': 3 } }
  const posts = [1, 2, 3].map(n => ({ ...seed, id: String(n), status: 'posted' as const, postedAt: '2026-11-05' }))
  const single = recordIdeaWork({ ...seed, id: 'fresh' }, undefined, '2026-12-15')
  const many = Array.from({ length: 20 }, (_, n) => ({ ...single, id: 'work-' + n }))
  const comparison = monthlyRhythm([...posts, ...many], profile, now)
  expect(comparison.current.values).toHaveLength(17)
  expect(comparison.previous.hasHistory).toBe(true)
  expect(comparison.previous.score).toBeGreaterThan(comparison.current.score)
  expect(comparison.current.score).toBeGreaterThan(0)
  expect(comparison.current.score).toBe(monthlyRhythm([single], profile, now).current.score)
  expect(monthlyRhythm(posts.slice(0, 2), profile, now).previous.score).toBe(0)
})

test('Today tiles open the monthly chart on mobile', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('loam-v1:local-open', 'true'))
  await page.goto('/')
  await page.getByRole('button', {name:'Capture a new idea'}).click()
  await page.getByLabel('Idea title').fill('A mobile test idea')
  await page.getByRole('button', {name:'Save', exact:true}).click()
  await expect.poll(() => page.evaluate(() => {
    const ideas = JSON.parse(localStorage.getItem('loam-v1:ideas') ?? '[]')
    return ideas.find((idea: Idea) => idea.title === 'A mobile test idea')?.rhythmWork.days.length
  })).toBe(1)
  const tiles = page.getByRole('region', { name: 'Publishing Rhythm preview' })
  await expect(tiles.getByRole('button')).toHaveCount(2)
  await tiles.getByRole('button', { name: /Monthly performance/ }).click()
  const chart = page.getByRole('region', { name: 'Monthly performance' })
  await expect(chart).toBeVisible()
  await expect(chart.getByText('Your comparison starts next month.')).toBeVisible()
  await chart.getByText('How the score works').click()
  await expect(chart.getByText(/Weekly posting goals earn up to 75 points/)).toBeVisible()
})
