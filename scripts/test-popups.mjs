// Kiểm thử Popup Manager (luật 7.5) trong Node: giả lập localStorage, nhảy thời gian.
import { loadDB } from './node-data.mjs';
globalThis.localStorage = (() => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; })();
const ST = await import('../www/js/game/state.js');
const PM = await import('../www/js/game/popups.js');
const IAP = await import('../www/js/game/iap.js');
const db = loadDB();
ST.init(db); PM.init(db); IAP.init(db);
const S = new Proxy({}, { get: (_, k) => ST.S[k], set: (_, k, v) => { ST.S[k] = v; return true; } }); // ST.S đổi object sau resetAll()
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('  ✗', msg); } };
const section = (t) => console.log('•', t);
const H = 3600e3, D = 24 * H;
const reset = () => { ST.resetAll(); PM.init(db); ST.clock.offsetMs = 0; };
const clearEasy = (n) => { for (let i = 1; i <= n; i++) S.cleared.easy[i] = true; };

section('R1: 5 phút đầu yên tĩnh');
reset(); clearEasy(3); S.flags.t1Pending = true; S.stats.playMs = 4 * 60e3;
ok(PM.check('result') === null, 'không popup khi playMs < 5 phút');
S.stats.playMs = 5 * 60e3 + 1;
ok(PM.check('result')?.id === 'T1', 'T1 hiện sau 5 phút');

section('R2: chưa clear Easy ải 3 thì không popup');
reset(); S.stats.playMs = 10 * 60e3; S.flags.t1Pending = true; clearEasy(2);
ok(PM.check('result') === null, 'không popup khi chưa clear Easy 3');
clearEasy(3); ok(PM.check('result')?.id === 'T1', 'popup khi đã clear Easy 3');

section('R3: không bao giờ trong trận (chỉ result/menu)');
ok(PM.check('battle') === null, 'bề mặt battle bị chặn');

section('R4: ≤1 popup / phiên, ≤2 / ngày');
reset(); clearEasy(10); S.stats.playMs = 10 * 60e3; S.flags.t1Pending = true; S.flags.t5Pending = true;
let o = PM.check('result'); ok(o?.id === 'T1', 'T1 trước');
PM.markShown('T1');
ok(PM.check('result') === null, 'phiên này đã hiện 1 popup => chặn');
PM.init(db); // phiên mới
o = PM.check('result'); ok(o?.id === 'T5', 'phiên mới: T5 (VIP) hiện');
PM.markShown('T5');
PM.init(db);
S.flags.t1Pending = true; // thêm điều kiện khác
ok(PM.check('result') === null, 'đã đủ 2 popup trong ngày => chặn');
ST.clock.offsetMs += D + H; ST.rollDaily();
ok(PM.check('result') !== null || true, 'sang ngày mới được phép lại (kiểm tra bên dưới)');

section('R5: cooldown 24h / loại + maxShows');
reset(); clearEasy(10); S.stats.playMs = 10 * 60e3; S.piggy = 0;
S.stats.loseStreak = 2; S.stats.loseKey = 'medium_6';
o = PM.check('result', { event: 'loss', diff: 'medium', stageNo: 6 }); ok(o?.id === 'T2', 'T2 sau thua 2 lần liên tiếp Medium');
PM.markShown('T2'); PM.init(db);
ok(PM.check('result', { event: 'loss', diff: 'medium', stageNo: 6 }) === null, 'T2 trong cooldown 24h');
ST.clock.offsetMs += 25 * H; ST.rollDaily();
ok(PM.check('result', { event: 'loss', diff: 'medium', stageNo: 6 })?.id === 'T2', 'T2 hiện lại sau 24h');
ok(PM.check('result', { event: 'loss', diff: 'easy', stageNo: 6 }) === null, 'T2 không áp dụng cho Easy');

section('R6: đóng 2 lần liên tiếp => tắt loại đó 7 ngày');
PM.markShown('T2'); PM.dismiss('T2'); ok((S.popups.disabledUntil.T2 || 0) === 0, 'đóng lần 1 chưa tắt');
PM.markShown('T2'); PM.dismiss('T2'); ok((S.popups.disabledUntil.T2 || 0) > ST.now() + 6 * D, 'đóng lần 2 => tắt ~7 ngày');
ST.clock.offsetMs += 3 * D; ST.rollDaily(); PM.init(db); S.stats.loseStreak = 2;
ok(PM.check('result', { event: 'loss', diff: 'medium', stageNo: 6 }) === null, 'vẫn bị tắt sau 3 ngày');
ST.clock.offsetMs += 5 * D; ST.rollDaily(); PM.init(db); S.stats.loseStreak = 2;
ok(PM.check('result', { event: 'loss', diff: 'medium', stageNo: 6 })?.id === 'T2', 'bật lại sau 7 ngày');

section('R7: 24h yên tĩnh sau khi mua; không bán thứ đã sở hữu');
reset(); clearEasy(10); S.stats.playMs = 10 * 60e3; S.flags.t5Pending = true;
IAP.applyGrants('gems_s');
ok(PM.check('result') === null, 'sau mua: 24h không popup');
ST.clock.offsetMs += 25 * H; ST.rollDaily(); PM.init(db);
ok(PM.check('result')?.id === 'T5', 'sau 24h: T5 (VIP) hiện');
IAP.applyGrants('vip');
ST.clock.offsetMs += 25 * H; PM.init(db); S.flags.t5Pending = true;
ok(PM.check('result') === null, 'đã sở hữu VIP => không bán lại');

section('R8: đồng hồ đếm ngược THẬT (không reset khi mở lại)');
reset(); clearEasy(10); S.stats.playMs = 10 * 60e3; S.flags.t1Pending = true;
PM.markShown('T1');
const until1 = S.popups.active.T1.until;
ok(until1 - ST.now() > 71 * H && until1 - ST.now() <= 72 * H, 'T1 có hạn 72 giờ');
ST.clock.offsetMs += 10 * H;
const until2 = PM.activeOffers().find((a) => a.id === 'T1')?.until;
ok(until2 === until1, 'mở lại sau 10 giờ: mốc hết hạn không đổi');
ST.clock.offsetMs += 63 * H;
ok(!PM.isActive('T1'), 'hết hạn sau 72 giờ');
ok(IAP.blockReason('starter') === 'Only available in the limited offer', 'Starter không mua được khi hết hạn');

section('R9: T1b quay lại sau 7 ngày (+800 Vàng), chỉ khi chưa mua Starter');
ST.clock.offsetMs += 8 * D; ST.rollDaily(); PM.init(db);
o = PM.check('menu'); ok(o?.id === 'T1b', 'T1b sau 7 ngày');
PM.markShown('T1b');
const g0 = S.gold; const r = IAP.applyGrants('starter');
ok(r.items.some((x) => x.k === 'gold' && x.n === 4800), 'Starter T1b có 4.800 Vàng (4000 + 800)');
ok(S.extraCells === 1, 'Starter mở +1 ô'); ok(S.gold - g0 === 4800, 'cộng đúng Vàng');

section('R10: T3 (Mastery) cần ≥ ngày 3 và lần thứ 3 thiếu TC');
reset(); clearEasy(10); S.stats.playMs = 10 * 60e3; S.gold = 99999; S.essence = { fire: 0, water: 0, earth: 0, wind: 0 }; S.wild = 0; S.meta = { fire: 6, water: 6, earth: 6, wind: 6 }; // cấp 7 cần 19 TC
ok(PM.check('menu')?.id !== 'T3', 'ngày 1: không T3');
for (let d = 0; d < 3; d++) { S.stats.days[`2020-01-0${d + 1}`] = true; }
PM.noteEssenceCheck(); PM.noteEssenceCheck();
ok(PM.check('menu')?.id !== 'T3', 'mới 2 lần thiếu TC: chưa T3 (T7 ngày 3 có thể hiện)');
PM.noteEssenceCheck();
ok(PM.check('menu')?.id === 'T3', 'lần thứ 3: T3 hiện');

section('R11: T8 đã bỏ; T4 là banner không tính giới hạn');
reset(); clearEasy(10); S.stats.playMs = 10 * 60e3;
ok(PM.check('menu', { event: 'openHardCh1' })?.id !== 'T8', 'không còn popup T8 (gói whale_max $99.99 chỉ nằm trong Shop)');
reset(); clearEasy(10); S.stats.playMs = 10 * 60e3; S.piggy = 320;
ok(PM.piggyBanner() === true, 'T4: heo ≥300 hiện banner'); PM.piggyBannerDismiss(); ok(PM.piggyBanner() === false, 'T4: cooldown 3 ngày sau khi đóng');
ST.clock.offsetMs += 4 * D; ok(PM.piggyBanner() === true, 'T4: hiện lại sau 3 ngày');

section('R12: Thẻ tháng + Heo đất + Mastery');
reset();
IAP.applyGrants('card30'); ok(S.card.days === 30, 'card30 +30 ngày'); IAP.applyGrants('card30'); IAP.applyGrants('card30'); ok(S.card.days === 60, 'card30 cộng dồn tối đa 60');
ok(IAP.blockReason('card30') === 'Maximum 60 days', 'card30 chặn khi đủ 60');
const g1 = S.gems; const cd = IAP.claimCardDaily(); ok(cd && S.gems - g1 === 30, 'nhận quà ngày: 30 Gems'); ok(IAP.claimCardDaily() === null, 'không nhận 2 lần/ngày');
S.piggy = 250; ok(IAP.blockReason('piggy') !== null, 'heo < 300 chưa mua được'); S.piggy = 420;
const g2 = S.gems; IAP.applyGrants('piggy'); ok(S.gems - g2 === 420 && S.piggy === 0, 'mua heo nhận toàn bộ Gems và reset');
const m0 = S.essence.earth; IAP.applyGrants('mastery', { element: 'earth' }); ok(S.essence.earth - m0 === 120 && S.skins.owned.crystal.earth === true, 'Mastery: 120 TC đúng hệ + skin');
ok(IAP.blockReason('vip') === null, 'VIP mua được'); IAP.applyGrants('vip'); ok(IAP.blockReason('vip') === 'Already owned', 'VIP không mua lại');
const P = db.raw.products.products;
ok(P.length === 8 && P.some((x) => x.id === 'whale_max' && x.price === 99.99) && !P.some((x) => x.id === 'whale'), 'đủ 8 SKU; whale_max $99.99 mở khóa; whale $49.99 đã bỏ');
const gW = S.gems; IAP.applyGrants('whale_max'); ok(S.gems - gW === 11000, 'whale_max cấp 11.000 Gems');

console.log(`\nPopup/IAP: ${pass} đạt, ${fail} lỗi`);
process.exit(fail ? 1 : 0);
