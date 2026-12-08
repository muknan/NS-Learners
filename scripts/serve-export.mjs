import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';

const root = resolve('out');

// Cache-Control as vercel.json sets it live, so tests see the caching a visitor's browser gets.
const vercel = JSON.parse(await readFile(resolve('vercel.json'), 'utf8'));
const cacheRules = (vercel.headers ?? []).flatMap(({ source, headers }) => {
  const header = headers.find(({ key }) => key.toLowerCase() === 'cache-control');
  if (!header) return [];
  const escape = (part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${source.split('(.*)').map(escape).join('.*')}$`);
  return [{ pattern, value: header.value }];
});
const cacheControl = (pathname) =>
  cacheRules.find(({ pattern }) => pattern.test(pathname))?.value ?? 'no-cache';
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
};
createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    let file = resolve(root, `.${pathname}`);
    if (file !== root && !file.startsWith(root + sep)) {
      response.writeHead(403).end();
      return;
    }
    if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html');
    const body = await readFile(file);
    response.writeHead(200, {
      'Content-Type': mime[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': cacheControl(pathname),
    });
    response.end(body);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(4174, '127.0.0.1', () => console.log('Static export: http://127.0.0.1:4174'));
