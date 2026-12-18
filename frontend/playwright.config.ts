import { defineConfig, devices } from '@playwright/test'

// Uses the installed Edge locally. CI sets PW_CHANNEL to empty and downloads Chromium.
const channel = (process.env.PW_CHANNEL ?? 'msedge') || undefined

export default defineConfig({
  testDir: 'e2e',
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel } },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
})
