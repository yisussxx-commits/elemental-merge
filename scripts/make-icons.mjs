// Sinh icon launcher (adaptive + legacy), icon-512 cho cửa hàng và splash — pixel-art code-generated. Chạy sau `npx cap add android`.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { ROOT } from './node-data.mjs';

const RES = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');
const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
const png = (w, h, rgba) => {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
};

// ---- Icon pixel-art "Giả kim": 4 nguyên tố (Lửa/Nước/Đất/Gió) hội tụ vào Hòn đá Triết gia ở giữa ----
// Vẽ trên lưới 64×64 theo từng lớp (nền + biểu tượng), rồi phóng nearest-neighbor ra mọi kích thước để giữ pixel sắc nét.
const G = 64;
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
class Layer {
  constructor() { this.d = new Uint8ClampedArray(G * G * 4); }
  px(x, y, c) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= G || y >= G) return; const o = (y * G + x) * 4; this.d[o] = c[0]; this.d[o + 1] = c[1]; this.d[o + 2] = c[2]; this.d[o + 3] = c[3] ?? 255; }
  disk(cx, cy, r, f) { for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) { const dx = x - cx, dy = y - cy; if (dx * dx + dy * dy <= r * r) this.px(x, y, typeof f === 'function' ? f(dx / r, dy / r) : f); } }
  ring(cx, cy, r, w, c) { for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const d = Math.hypot(x - cx, y - cy); if (d <= r && d > r - w) this.px(x, y, c); } }
  line(x0, y0, x1, y1, c, w = 1) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1) * 2; for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n; for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) this.px(x - (w - 1) / 2 + a, y - (w - 1) / 2 + b, typeof c === 'function' ? c(i / n) : c); } }
  poly(pts, f) {
    let y0 = Infinity, y1 = -Infinity; for (const [, y] of pts) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) { const xs = []; for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]; const yy = y + 0.5; if ((ay <= yy && by > yy) || (by <= yy && ay > yy)) xs.push(ax + ((yy - ay) / (by - ay)) * (bx - ax)); } xs.sort((m, n) => m - n); for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.px(x, y, typeof f === 'function' ? f(x, y) : f); }
  }
  outline(c) { const src = this.d.slice(); const a = (x, y) => (x < 0 || y < 0 || x >= G || y >= G ? 0 : src[(y * G + x) * 4 + 3]); for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { if (a(x, y)) continue; if (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1)) this.px(x, y, c); } }
}
const INK = hex('#07051a'), WHITE = hex('#ffffff');
// 5 hệ: Lửa đỏ · Nước xanh dương · Gió xanh ngọc · Đất vàng/nâu · Sét tím — xếp ngũ giác theo vòng khắc chế, Lõi Tinh Thể ở giữa
const EL = {
  fire: { dark: hex('#9a0c14'), mid: hex('#ff2d2d'), light: hex('#ff8a5c'), hi: hex('#ffe0c0') },
  wind: { dark: hex('#0a7f78'), mid: hex('#1fd6c0'), light: hex('#7dffe6'), hi: hex('#eafffa') },
  earth: { dark: hex('#8a5a10'), mid: hex('#e0a020'), light: hex('#ffd860'), hi: hex('#fff6c8') },
  water: { dark: hex('#0c3aa8'), mid: hex('#2a7aff'), light: hex('#6fc4ff'), hi: hex('#e0f6ff') },
  lightning: { dark: hex('#4a1ab8'), mid: hex('#9a4aff'), light: hex('#c89aff'), hi: hex('#f0e0ff') },
};
const CX = 32, CY = 32, RP = 25, R_ORB = 6.5;
const ORB = Object.fromEntries(['fire', 'wind', 'earth', 'water', 'lightning'].map((el, i) => { const a = (-90 + i * 72) * Math.PI / 180; return [el, [CX + RP * Math.cos(a), CY + RP * Math.sin(a)]]; }));
function bgLayer() {
  const L = new Layer();
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const d = Math.min(1, Math.hypot(x - 31.5, y - 31.5) / 40);
    const k = (1 - d) ** 2.2;                                   // quầng sáng mờ ở tâm, rìa gần đen
    L.px(x, y, [8 + 30 * k, 6 + 14 * k, 26 + 62 * k, 255]);
  }
  return L;
}
function fgLayer() {
  const L = new Layer();
  // 5 luồng năng lượng dày từ viên ngọc về lõi (không dùng nét mảnh)
  for (const [el, [ox, oy]] of Object.entries(ORB)) {
    const c = EL[el]; const dx = CX - ox, dy = CY - oy, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
    const sx = ox + ux * (R_ORB - 1), sy = oy + uy * (R_ORB - 1), ex = CX - ux * 8, ey = CY - uy * 8;
    L.line(sx, sy, ex, ey, c.dark, 6);
    L.line(sx, sy, ex, ey, c.mid, 4);
    L.line(sx, sy, ex, ey, c.light, 2);
  }
  // 5 viên ngọc lớn, bóng 3 tông + điểm sáng
  for (const [el, [ox, oy]] of Object.entries(ORB)) {
    const c = EL[el];
    L.disk(ox, oy, R_ORB, (nx, ny) => { const v = 0.5 - 0.4 * nx - 0.5 * ny; return v < 0.28 ? c.dark : v < 0.62 ? c.mid : c.light; });
    L.disk(ox - 2.2, oy - 2.4, 1.7, c.hi);
  }
  // Lõi Tinh Thể Giả Kim: lục giác kéo dài trắng-tím nhạt, viền vàng, 6 mặt cắt (khác hẳn màu 5 viên ngọc để nổi bật)
  const sc = (pts, k) => pts.map(([x, y]) => [CX + (x - CX) * k, CY + (y - CY) * k]);
  const H = [[CX, 20], [CX + 9, 26], [CX + 8, 38], [CX, 44], [CX - 8, 38], [CX - 9, 26]];
  L.poly(sc(H, 1.2), hex('#ffd23f'));                              // viền vàng
  L.poly(H, hex('#d8ccff'));
  const [T, UR, LR, B, LL, UL] = H, M = [CX, 31];
  L.poly([T, M, UL], hex('#ffffff'));
  L.poly([T, UR, M], hex('#f0e8ff'));
  L.poly([UL, M, LL], hex('#c8b8ff'));
  L.poly([UR, LR, M], hex('#a890f0'));
  L.poly([LL, M, B], hex('#9078e0'));
  L.poly([LR, B, M], hex('#6a50c0'));
  L.disk(CX - 3, 25, 1.6, WHITE);
  L.outline(INK);
  return L;
}
const BG = bgLayer(), FG = fgLayer();
function over(dst, src) { for (let i = 0; i < G * G; i++) { const a = src[i * 4 + 3]; if (!a) continue; dst[i * 4] = src[i * 4]; dst[i * 4 + 1] = src[i * 4 + 1]; dst[i * 4 + 2] = src[i * 4 + 2]; dst[i * 4 + 3] = 255; } }
/** Phóng lớp 64×64 ra size×size (nearest). scale<1 = thu nhỏ biểu tượng vào giữa (vùng an toàn adaptive). */
function render(layers, size, scale = 1, opaque = false) {
  const out = new Uint8ClampedArray(size * size * 4);
  const inner = size * scale, off = (size - inner) / 2;
  for (const [layer, sc] of layers) {
    const w = size * sc, o2 = (size - w) / 2;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const gx = Math.floor(((x - o2) / w) * G), gy = Math.floor(((y - o2) / w) * G);
      if (gx < 0 || gy < 0 || gx >= G || gy >= G) continue;
      const o = (gy * G + gx) * 4, p = (y * size + x) * 4;
      if (!layer.d[o + 3]) continue;
      out[p] = layer.d[o]; out[p + 1] = layer.d[o + 1]; out[p + 2] = layer.d[o + 2]; out[p + 3] = 255;
    }
  }
  void inner; void off; void opaque;
  return out;
}
const write = (rel, buf) => { const f = path.join(RES, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf); };

const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
// Lớp nền adaptive: chỉ có nền (không biểu tượng). Lớp trước: biểu tượng thu về ≈ 66% (vùng an toàn của mặt nạ adaptive).
const SAFE = 0.66;
for (const [d, k] of Object.entries(dens)) {
  const L = Math.round(48 * k), F = Math.round(108 * k);
  // icon cũ (legacy) = nền + biểu tượng gần đầy khung; bản tròn cắt theo hình tròn
  for (const round of [false, true]) {
    const img = render([[BG, 1], [FG, 0.92]], L);
    if (round) for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) { const dx = x - L / 2 + 0.5, dy = y - L / 2 + 0.5; if (dx * dx + dy * dy > (L / 2) * (L / 2)) img[(y * L + x) * 4 + 3] = 0; }
    write(`mipmap-${d}/ic_launcher${round ? '_round' : ''}.png`, png(L, L, img));
  }
  write(`mipmap-${d}/ic_launcher_foreground.png`, png(F, F, render([[FG, SAFE]], F)));
  write(`mipmap-${d}/ic_launcher_background.png`, png(F, F, render([[BG, 1]], F)));
}
// Adaptive icon: nền và biểu tượng là 2 lớp ảnh riêng (nền không còn là màu phẳng)
write('mipmap-anydpi-v26/ic_launcher.xml', `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@mipmap/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n    <monochrome android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n`);
write('mipmap-anydpi-v26/ic_launcher_round.xml', `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@mipmap/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n    <monochrome android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n`);
// Icon cửa hàng 512×512 PNG 32-bit, vuông, KHÔNG bo góc sẵn (Google Play tự cắt)
const STORE = path.join(ROOT, 'store');
fs.mkdirSync(STORE, { recursive: true });
fs.writeFileSync(path.join(STORE, 'icon-512.png'), png(512, 512, render([[BG, 1], [FG, 0.92]], 512)));
// Splash: nền tối + biểu tượng ở giữa, giữ đúng kích thước các ảnh splash sẵn có
let n = 0;
for (const dir of fs.readdirSync(RES).filter((x) => x.startsWith('drawable'))) {
  const f = path.join(RES, dir, 'splash.png');
  if (!fs.existsSync(f)) continue;
  const b = fs.readFileSync(f);
  const W = b.readUInt32BE(16), H = b.readUInt32BE(20);
  const img = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const p = (y * W + x) * 4, t = y / H; img[p] = 11 + 8 * t; img[p + 1] = 14 + 6 * t; img[p + 2] = 36 + 20 * t; img[p + 3] = 255; }
  const S = Math.round(Math.min(W, H) * 0.4);
  const emb = render([[FG, 1]], S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = (y * S + x) * 4; if (!emb[o + 3]) continue; const p = ((Math.round((H - S) / 2) + y) * W + Math.round((W - S) / 2) + x) * 4; img[p] = emb[o]; img[p + 1] = emb[o + 1]; img[p + 2] = emb[o + 2]; img[p + 3] = 255; }
  fs.writeFileSync(f, png(W, H, img)); n++;
}
// bỏ icon vector mẫu của template (không dùng)
for (const f of ['drawable-v24/ic_launcher_foreground.xml', 'drawable/ic_launcher_background.xml']) { const p = path.join(RES, f); if (fs.existsSync(p)) fs.rmSync(p); }
console.log(`make-icons OK — store/icon-512.png + icon 5 mật độ × 4 lớp (legacy, round, foreground, background), ${n} ảnh splash`);
