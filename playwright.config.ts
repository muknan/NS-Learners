import { defineConfig, devices } from '@playwright/test';

// The slow-phone projects run only when asked for (pnpm test:e2e:slow): the whole suite on a
// slow connection takes several times longer than the normal run. Worker processes don't get the
// command line, so the choice travels to them in the environment they inherit.
const slowAsked =
  process.env.PW_SLOW_PROJECTS === '1' || process.argv.some((arg) => arg.includes('-slow'));
if (slowAsked) process.env.PW_SLOW_PROJECTS = '1';

export default defineConfig<{ slowNetwork: boolean }>({
  testDir: './tests/e2e',
  timeout: 60_000,
  use: {
    baseURL: 'http://127.0.0.1:4174',
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'pnpm start',
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'chromium-touch',
      testMatch: /touch-regressions\.spec\.ts/,
      use: { ...devices['Pixel 7'] },
    },
    // Safari's engine, as on an iPhone, an iPad and a Mac.
    {
      name: 'webkit-touch',
      use: { ...devices['iPhone 13'] },
    },
    {
      name: 'webkit-ipad',
      use: { ...devices['iPad Pro 11'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
    ...(slowAsked
      ? [
          {
            name: 'chromium-slow',
            timeout: 180_000,
            expect: { timeout: 15_000 },
            use: { ...devices['Pixel 7'], slowNetwork: true },
          },
          {
            name: 'webkit-slow',
            timeout: 180_000,
            expect: { timeout: 15_000 },
            use: { ...devices['iPhone 13'], slowNetwork: true },
          },
        ]
      : []),
  ],
});
