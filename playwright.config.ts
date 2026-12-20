import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  outputDir: './output/playwright-results',
  fullyParallel: true,
  use: { baseURL: process.env.LOAM_TEST_URL || 'http://localhost:5173', viewport: { width: 390, height: 844 }, trace: 'retain-on-failure' },
  reporter: 'list',
})
