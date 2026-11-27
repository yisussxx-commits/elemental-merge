// Giả lập bản RELEASE (app gốc + build-flags.json = {debug:false}) và kiểm tra: không Debug Menu, không __app, IAP giả lập bị chặn.
// Cũng thử trường hợp thiếu build-flags.json (phải mặc định an toàn = release). node scripts/ui-release.mjs
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './node-data.mjs';

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const base = path.join(ROOT, 'www');
let flagsBody = '{"debug": false}';           // null => 404
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  if (p === '/build-flags.json') { if (flagsBody === null) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(flagsBody); }
  const f = path.join(base, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(0, r));
const url = `http://localhost:${srv.address().port}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ĐẠT  ' : 'LỖI  ') + m); if (!c) fails++; };

async function scenario(name, body, { native = true, expectDebug }) {
  flagsBody = body;
  const page = await browser.newPage();
  await page.setViewport({ width: 540, height: 960 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (native) await page.evaluateOnNewDocument(() => { window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android' }; });
  await page.goto(url, { waitUntil: 'load' });
  await sleep(1500);
  console.log(`\n# ${name}`);
  const hasApp = await page.evaluate(() => !!window.__app);
  ok(hasApp === expectDebug, `window.__app ${expectDebug ? 'có' : 'KHÔNG có'} (thực tế: ${hasApp})`);
  await page.evaluate(() => { [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '⚙')?.click(); });
  await sleep(300);
  const txt = await page.evaluate(() => document.body.innerText);
  ok(/Debug Menu/.test(txt) === expectDebug, `nút Debug Menu ${expectDebug ? 'có' : 'KHÔNG có'} trong Settings`);
  ok(!/-debug/.test(txt) === !expectDebug, `chuỗi phiên bản ${expectDebug ? 'có' : 'không có'} hậu tố -debug`);
  const r = await page.evaluate(async () => {
    const IAP = await import('./js/game/iap.js'); const ST = await import('./js/game/state.js');
    IAP.IAP.instant = true; const g0 = ST.S.gems; const res = await IAP.buy('gems_s'); return { res, delta: ST.S.gems - g0 };
  });
  if (expectDebug) ok(r.res.ok === true && r.delta > 0, 'bản debug: IAP giả lập hoạt động (cộng Gems)');
  else { ok(r.res.ok === false && /not available/i.test(r.res.reason), `release: mua bị chặn ("${r.res.reason}")`); ok(r.delta === 0, 'release: Gems không đổi'); }
  ok(errors.length === 0, `không lỗi JS (${errors.length})`);
  await page.close();
}
await scenario('Release giả lập: native + build-flags.json {debug:false}', '{"debug": false}', { expectDebug: false });
await scenario('Release giả lập: native + THIẾU build-flags.json (phải an toàn)', null, { expectDebug: false });
await scenario('Release giả lập: native + build-flags.json hỏng', 'not json', { expectDebug: false });
await scenario('Debug giả lập: native + {debug:true}', '{"debug": true}', { expectDebug: true });
await scenario('Trình duyệt dev (không native)', null, { native: false, expectDebug: true });
await browser.close(); srv.close();
console.log(fails ? `\n${fails} LỖI` : '\nTất cả đạt');
process.exit(fails ? 1 : 0);
