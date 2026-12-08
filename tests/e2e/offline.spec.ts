import { createServer, type Server } from 'node:http';
import type { Socket } from 'node:net';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { expect, test } from '@playwright/test';

// Real offline: this test serves the build itself and shuts the server down, instead of the
// browser's offline switch (Playwright's WebKit blocks service-worker pages under that switch,
// which a real iPhone doesn't).
const root = resolve('out');
const types: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

async function serveBuild(): Promise<{ base: string; stop: () => void }> {
  const sockets = new Set<Socket>();
  const server: Server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url!, 'http://x').pathname);
      let file = resolve(root, `.${pathname}`);
      if (file !== root && !file.startsWith(root + sep)) return void response.writeHead(403).end();
      if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html');
      response.writeHead(200, {
        'Content-Type': types[extname(file)] ?? 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      response.end(await readFile(file));
    } catch {
      response.writeHead(404).end('Not found');
    }
  });
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as { port: number };
  return {
    base: `http://127.0.0.1:${port}`,
    stop: () => {
      server.close();
      for (const socket of sockets) socket.destroy();
    },
  };
}

test('after one visit, practice, saving, progress and a new test all work with no connection', async ({
  page,
}) => {
  const site = await serveBuild();
  try {
    await page.goto(`${site.base}/`);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
      timeout: 20000,
    });
    // Let the worker finish storing the site.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.waitForTimeout(1500);
    site.stop();

    await page.goto(`${site.base}/exam/?mode=signs-drill`);
    await expect(page.getByTestId('exam-shell')).toBeVisible();
    await page.getByRole('radio').first().click();
    const answers = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem('ns-exam-session-signs-drill')!).answers);
    const before = await answers();
    await page.reload();
    await expect(page.getByTestId('exam-shell')).toBeVisible();
    expect(await answers()).toEqual(before);
    await page.getByRole('button', { name: 'Exit', exact: true }).click();
    await page.getByRole('button', { name: 'Save and leave' }).click();
    await expect(page.locator('.resume__row')).toContainText('Road signs practice not finished');
    await page.goto(`${site.base}/progress/`);
    await expect(page.getByRole('heading', { level: 1, name: 'Your progress' })).toBeVisible();
    await page.goto(`${site.base}/flashcards/`);
    await expect(page.getByRole('heading', { level: 1, name: 'Flashcards' })).toBeVisible();
    await page.goto(`${site.base}/`);
    await page.getByRole('link', { name: /^Full practice test/ }).click();
    await expect(page.getByTestId('exam-shell')).toBeVisible();
  } finally {
    site.stop();
  }
});
