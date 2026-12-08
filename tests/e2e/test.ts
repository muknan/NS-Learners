import { test as base, expect } from '@playwright/test';

export { expect };
export type { Locator, Page } from '@playwright/test';

/** Round trip and bandwidth of a slow phone connection (Lighthouse's mobile profile). */
const LATENCY_MS = 150;

/**
 * Every spec imports `test` from here. The *-slow projects set slowNetwork, which puts each page
 * on a slow phone connection, so races that only show when answers arrive late get exercised:
 * Chromium gets real throttling (latency, 1.6 Mbps, 4x slower CPU); WebKit has no throttling,
 * so each request waits LATENCY_MS before it goes out.
 */
export const test = base.extend<{ slowNetwork: boolean }>({
  slowNetwork: [false, { option: true }],
  context: async ({ context, slowNetwork, browserName }, provide) => {
    if (slowNetwork && browserName !== 'chromium') {
      await context.route('**/*', async (route) => {
        await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
        await route.fallback();
      });
    }
    await provide(context);
  },
  page: async ({ page, slowNetwork, browserName }, provide) => {
    if (slowNetwork && browserName === 'chromium') {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: LATENCY_MS,
        downloadThroughput: (1.6 * 1024 * 1024) / 8,
        uploadThroughput: (750 * 1024) / 8,
      });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    }
    await provide(page);
  },
});
