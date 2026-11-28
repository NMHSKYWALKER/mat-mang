import { defineConfig, devices } from '@playwright/test';

// Its own port, so it never collides with your `npm run dev` on 5173.
const PORT = 5199;

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results/artifacts',
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  timeout: 30_000,
  use: { baseURL: `http://localhost:${PORT}/` },
  webServer: {
    // --bypass-lock: allowed to run next to your own `npm run dev`.
    command: `npx vite --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    { name: 'desktop-1920', use: { browserName: 'chromium', viewport: { width: 1920, height: 1080 } } },
    { name: 'desktop-1366', use: { browserName: 'chromium', viewport: { width: 1366, height: 768 } } },
    { name: 'safari-1366', use: { browserName: 'webkit', viewport: { width: 1366, height: 768 } } },
    { name: 'pixel7-landscape', use: { ...devices['Pixel 7 landscape'] } },
    { name: 'small-android-landscape', use: { ...devices['Moto G4 landscape'] } },
    { name: 'iphone-landscape', use: { ...devices['iPhone 16 landscape'] } },
    { name: 'ipad-landscape', use: { ...devices['iPad Pro 11 landscape'] } },
    { name: 'pixel7-portrait', use: { ...devices['Pixel 7'] } },
    { name: 'iphone-portrait', use: { ...devices['iPhone 16'] } },
  ],
});
