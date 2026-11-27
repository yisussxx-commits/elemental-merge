// Kiểm thử giao diện bằng Chrome headless: node scripts/ui-test.mjs [kịch-bản]
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './node-data.mjs';

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json' };
const base = path.join(ROOT, 'www');
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(base, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(0, r));
const url = `http://localhost:${srv.address().port}/`;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function launch() {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 540, height: 960, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}\n${(e.stack || '').split('\n').slice(0, 4).join('\n')}`));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction('window.__app', { timeout: 8000 }).catch(() => {});
  await sleep(500);
  return { browser, page, errors, url, close: async () => { await browser.close(); srv.close(); } };
}
export const shot = (page, name) => page.screenshot({ path: path.join(ROOT, 'build', 'shots', `${name}.png`) });

if (process.argv[1].endsWith('ui-test.mjs')) {
  const t = await launch();
  await shot(t.page, 'home');
  console.log('errors:', t.errors.length ? t.errors : 'none');
  await t.close();
}
