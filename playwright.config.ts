import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: /.*\.spec\.ts/,
  workers: 1,
  timeout: 120000,
  use: {
    viewport: { width: 1360, height: 900 },
    baseURL: 'http://127.0.0.1:5181',
    launchOptions: {
      executablePath: process.env.CHROME_PATH,
      args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
    },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 5181 --strictPort',
    url: 'http://127.0.0.1:5181',
    timeout: 15000,
  },
})
