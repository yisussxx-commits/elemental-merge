// Giả lập cầu nối Play Billing (window.EMBilling giả) ở bản release: mua thành công, hủy, pending, token trùng (không cộng 2 lần), khôi phục, once đã có.
// Không thay thế test thật trên máy với Play Console. node scripts/ui-billing.mjs
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './node-data.mjs';

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const base = path.join(ROOT, 'www');
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  if (p === '/build-flags.json') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{"debug": false}'); }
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

const page = await browser.newPage();
await page.setViewport({ width: 540, height: 960 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.evaluateOnNewDocument(() => {
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android' };
  window.__calls = []; window.__mode = 'ok'; window.__n = 0;
  window.EMBilling = {
    init: (ids) => { window.__calls.push(['init', ids]); setTimeout(() => window.__emBilling({ type: 'ready', prices: { gems_s: '24.000 ₫' } }), 10); },
    buy: (id) => { window.__calls.push(['buy', id]); setTimeout(() => {
      if (window.__mode === 'cancel') return window.__emBilling({ type: 'cancel' });
      if (window.__mode === 'pending') return window.__emBilling({ type: 'pending', products: [id] });
      const token = window.__mode === 'dup' ? 'TOK_FIXED' : `TOK${++window.__n}`;
      window.__emBilling({ type: 'purchase', token, orderId: 'o', acknowledged: false, products: [id] });
    }, 20); },
    finish: (t, c) => { window.__calls.push(['finish', t, c]); setTimeout(() => window.__emBilling({ type: 'finished', token: t, ok: true }), 10); },
    restore: () => {},
  };
});
await page.goto(url, { waitUntil: 'load' });
await sleep(1500);
const R = (fn, ...a) => page.evaluate(fn, ...a);
const price = await R(async () => { const I = await import('./js/game/iap.js'); const db = window.__db || null; return I.price({ id: 'gems_s', price: 0.99 }); });
ok(price === '24.000 ₫', `giá địa phương từ Play hiển thị (${price})`);

const r1 = await R(async () => { const I = await import('./js/game/iap.js'); const S = (await import('./js/game/state.js')).S; const g = S.gems; const res = await I.buy('gems_s'); return { res, d: S.gems - g, calls: window.__calls.filter((c) => c[0] === 'finish'), tok: Object.keys(S.iap.tokens).length }; });
ok(r1.res.ok && r1.d > 0, `mua gems_s: cộng Gems (+${r1.d})`);
ok(r1.calls.length === 1 && r1.calls[0][2] === true, 'gems_s: finish(consume=true)');
await sleep(100);
ok((await R(async () => Object.keys((await import('./js/game/state.js')).S.iap.tokens).length)) === 0, 'token xóa sau khi finished');

await R(() => { window.__mode = 'cancel'; });
const r2 = await R(async () => { const I = await import('./js/game/iap.js'); const S = (await import('./js/game/state.js')).S; const g = S.gems; const res = await I.buy('gems_s'); return { res, d: S.gems - g }; });
ok(!r2.res.ok && r2.d === 0, `hủy: không cộng quà ("${r2.res.reason}")`);

await R(() => { window.__mode = 'pending'; });
const r3 = await R(async () => { const I = await import('./js/game/iap.js'); const S = (await import('./js/game/state.js')).S; const g = S.gems; const res = await I.buy('gems_s'); return { res, d: S.gems - g }; });
ok(!r3.res.ok && r3.d === 0 && /pending/i.test(r3.res.reason), `pending: chưa cộng quà ("${r3.res.reason}")`);

// token trùng (Play gửi lại cùng giao dịch): chỉ cộng 1 lần
await R(() => { window.__mode = 'dup'; });
const r4 = await R(async () => {
  const I = await import('./js/game/iap.js'); const S = (await import('./js/game/state.js')).S; const g = S.gems;
  await I.buy('gems_s'); const g1 = S.gems;
  window.__emBilling({ type: 'purchase', token: 'TOK_FIXED', orderId: 'o', acknowledged: false, products: ['gems_s'] });
  return { first: g1 - g, second: S.gems - g1 };
});
ok(r4.first > 0 && r4.second === 0, `token trùng không cộng 2 lần (lần 1 +${r4.first}, lần 2 +${r4.second})`);

// mua once (starter qua force) rồi gửi lại với token khác: sản phẩm once đã sở hữu => không cộng thêm, vẫn acknowledge (consume=false)
await R(() => { window.__mode = 'ok'; window.__calls.length = 0; });
const r5 = await R(async () => {
  const I = await import('./js/game/iap.js'); const S = (await import('./js/game/state.js')).S;
  const res = await I.buy('vip'); const g1 = S.gems;
  window.__emBilling({ type: 'purchase', token: 'OTHER', orderId: 'o2', acknowledged: false, products: ['vip'] });
  return { res, same: S.gems === g1, fin: window.__calls.filter((c) => c[0] === 'finish').map((c) => c[2]) };
});
ok(r5.res.ok && r5.same && r5.fin.every((x) => x === false), `vip (once): acknowledge, không cộng lặp (${JSON.stringify(r5.fin)})`);

// khôi phục giao dịch chưa xử lý lúc mở app (không có waiter): cộng quà + gọi onRestored
const r6 = await R(async () => {
  const I = await import('./js/game/iap.js'); const S = (await import('./js/game/state.js')).S; const g = S.gems; let got = null;
  I.IAP.onRestored = (p) => { got = p.id; };
  window.__emBilling({ type: 'purchase', token: 'RESTORE1', orderId: 'o3', acknowledged: false, products: ['gems_s'] });
  return { d: S.gems - g, got };
});
ok(r6.d > 0 && r6.got === 'gems_s', 'khôi phục: cộng quà và báo người chơi');
ok(errors.length === 0, `không lỗi JS (${errors.length}) ${errors.join('|')}`);
await browser.close(); srv.close();
console.log(fails ? `\n${fails} LỖI` : '\nTất cả đạt');
process.exit(fails ? 1 : 0);
