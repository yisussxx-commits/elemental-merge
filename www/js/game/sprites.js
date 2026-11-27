// Sinh sprite pixel art bằng code: mỗi pixel là CHỈ SỐ 0–15 (index map); màu lấy từ bảng 16 màu (LUT) => palette swap.
// Quy ước slot: 0 trong suốt · 1 viền · 2-5 thân (tối→sáng) · 6-8 phụ · 9-10 nhấn · 11 mắt trắng · 12 đồng tử · 13-14 FX · 15 lấp lánh
// Module thuần (không DOM) để Node có thể xuất ảnh xem trước. Phần canvas ở cuối file chỉ chạy trên trình duyệt.

class Grid {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8Array(w * h); }
  set(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[y * this.w + x]; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, typeof c === 'function' ? c(i / Math.max(1, w - 1), j / Math.max(1, h - 1)) : c); }
  ellipse(cx, cy, rx, ry, fn) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x - cx) / rx, ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1) this.set(x, y, typeof fn === 'function' ? fn(nx, ny, x, y) : fn);
    }
  }
  poly(pts, fn) {
    let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity;
    for (const [x, y] of pts) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
      const xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        const yy = y + 0.5;
        if ((ay <= yy && by > yy) || (by <= yy && ay > yy)) xs.push(ax + ((yy - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) {
        this.set(x, y, typeof fn === 'function' ? fn((x - x0) / Math.max(1, x1 - x0), (y - y0) / Math.max(1, y1 - y0), x, y) : fn);
      }
    }
  }
  line(x0, y0, x1, y1, c) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
  }
  outline(c = 1) {
    const src = this.d.slice();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (src[y * this.w + x] !== 0) continue;
      const n = (xx, yy) => (xx < 0 || yy < 0 || xx >= this.w || yy >= this.h ? 0 : src[yy * this.w + xx]);
      if (n(x - 1, y) || n(x + 1, y) || n(x, y - 1) || n(x, y + 1)) this.d[y * this.w + x] = c;
    }
  }
}

// Tô bóng theo pháp tuyến giả (ánh sáng từ trên-trái)
const BODY = [2, 3, 4, 5];
const SEC = [6, 7, 8, 8];
function shade(nx, ny, ramp = BODY) {
  const v = 0.5 - 0.42 * nx - 0.5 * ny;
  return ramp[v < 0.16 ? 0 : v < 0.5 ? 1 : v < 0.88 ? 2 : 3];
}
const rampFn = (ramp) => (nx, ny) => shade(nx, ny, ramp);
const flat = (c) => () => c;
const hash2 = (x, y, f) => { let h = (x * 374761393 + y * 668265263 + f * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function eyes(g, cx, cy, gap, opts = {}) {
  const w = opts.w || 2, h = opts.h || 3;
  for (const sx of [-1, 1]) {
    const x = cx + sx * gap - (sx < 0 ? w - 1 : 0) - (sx > 0 ? 0 : 0);
    g.rect(Math.round(cx + sx * gap - (w - 1) / 2), Math.round(cy), w, opts.squint ? 1 : h, 11);
    g.set(Math.round(cx + sx * gap - (sx < 0 ? -0.3 : 0.3)), Math.round(cy + (opts.squint ? 0 : h - 1.4)), 12);
    void x;
  }
}
function mouth(g, cx, cy, open) {
  if (open) { g.rect(cx - 1, cy, 3, 2, 12); g.set(cx, cy + 1, 9); } else { g.set(cx, cy, 12); g.set(cx - 1, cy - 1, 12); g.set(cx + 1, cy - 1, 12); }
}

function anim(f) {
  const atk = f >= 3 ? f - 3 : -1;
  const i = f % 3;
  return {
    f, atk, idle: f < 3,
    bob: atk >= 0 ? [1, -2, 0][atk] : [0, -1, 0][i],
    sq: atk >= 0 ? [0.88, 1.1, 1.0][atk] : [1, 1.05, 1][i],
    sway: atk >= 0 ? [-1, 2, 0][atk] : [0, 1, -1][i],
    open: atk === 1,
  };
}

// ---------------- ĐƠN VỊ 32×32 ----------------
const SIZE = [5, 6.5, 8, 9.5];

function drawFire(g, t, A, hybridPrefix) {
  const R = SIZE[t - 1];
  const cx = 16, base = 28;
  const ry = R * 0.95 * A.sq, rx = R / Math.sqrt(A.sq);
  const cy = base - ry + A.bob;
  const tipH = 4 + t * 2;
  // đuôi lửa (đỉnh)
  g.poly([[cx - rx * 0.6, cy - ry * 0.3], [cx + A.sway * 1.4, cy - ry - tipH], [cx + rx * 0.6, cy - ry * 0.3]], (u, v) => (v > 0.66 ? 3 : v > 0.35 ? 4 : 5));
  // lưỡi lửa phụ
  if (t >= 2) for (const s of [-1, 1]) g.poly([[cx + s * rx * 0.5, cy - ry * 0.6], [cx + s * (rx + 1) + A.sway * s, cy - ry - tipH * 0.55], [cx + s * rx * 0.95, cy - ry * 0.2]], (u, v) => (v > 0.5 ? 7 : 8));
  if (t >= 3) for (const s of [-1, 1]) g.poly([[cx + s * rx * 0.15, cy - ry * 0.9], [cx + s * rx * 0.3 - A.sway, cy - ry - tipH * 0.9], [cx + s * rx * 0.5, cy - ry * 0.7]], (u, v) => (v > 0.5 ? 4 : 5));
  g.ellipse(cx, cy, rx, ry, rampFn(BODY));
  // bụng sáng
  g.ellipse(cx, cy + ry * 0.25, rx * 0.55, ry * 0.5, (nx, ny) => (ny > 0.1 ? 5 : 4));
  if (t >= 4) { g.rect(cx - rx - 1, cy - ry * 0.4, 2, 4, 9); g.rect(cx + rx - 1, cy - ry * 0.4, 2, 4, 9); g.set(cx, cy - ry - tipH - 1, 10); }
  // tàn lửa
  if (t >= 3) for (let k = 0; k < t + 1; k++) { const x = cx + Math.round((hash2(k, A.f, 1) - 0.5) * (rx * 2 + 6)), y = cy - ry - 2 - Math.round(hash2(k, A.f, 2) * (tipH + 4)); g.set(x, y, k % 2 ? 13 : 14); }
  eyes(g, cx, cy - ry * 0.25, Math.max(2, Math.round(rx * 0.38)), { squint: A.open, h: t >= 3 ? 3 : 2 });
  mouth(g, cx, Math.round(cy + ry * 0.35), A.open);
  g.rect(cx - Math.round(rx * 0.55), base - 1, 2, 2, 7); g.rect(cx + Math.round(rx * 0.55) - 1, base - 1, 2, 2, 7);
  void hybridPrefix;
}

function drawWater(g, t, A) {
  const R = SIZE[t - 1];
  const cx = 16, base = 28;
  const rx = (R + 1) / Math.sqrt(A.sq), ry = R * 0.85 * A.sq;
  const cy = base - ry + A.bob;
  g.ellipse(cx, cy, rx, ry, rampFn(BODY));
  // đáy phẳng + sóng
  for (let x = Math.round(cx - rx); x <= Math.round(cx + rx); x++) g.set(x, base, ((x + A.f) & 1) ? 3 : 2);
  g.ellipse(cx - rx * 0.35, cy - ry * 0.45, rx * 0.28, ry * 0.2, flat(15));
  if (t >= 2) g.poly([[cx - 2, cy - ry + 1], [cx + A.sway, cy - ry - 3 - t], [cx + 2, cy - ry + 1]], (u, v) => (v > 0.5 ? 7 : 8));
  if (t >= 3) for (const s of [-1, 1]) g.poly([[cx + s * rx * 0.9, cy], [cx + s * (rx + 3 + A.sway), cy - 2], [cx + s * (rx + 2), cy + 3]], (u, v) => 7);
  if (t >= 3) for (let k = 0; k < 3; k++) { const a = (k / 3) * 6.283 + A.f * 0.7; const bx = cx + Math.cos(a) * (rx + 3), by = cy - ry * 0.3 + Math.sin(a) * (ry * 0.6); g.set(bx, by, 10); g.set(bx + 1, by, 9); }
  if (t >= 4) { for (const s of [-1, 0, 1]) g.rect(cx + s * 3 - (s === 0 ? 0 : 0), cy - ry - 6 - (s === 0 ? 2 : 0), 1, 5 + (s === 0 ? 2 : 0), 9); g.rect(cx - 3, cy - ry - 2, 7, 1, 9); }
  eyes(g, cx, cy - ry * 0.1, Math.max(2, Math.round(rx * 0.4)), { squint: A.open });
  mouth(g, cx, Math.round(cy + ry * 0.4), A.open);
}

function drawEarth(g, t, A) {
  const R = SIZE[t - 1];
  const cx = 16, base = 28;
  const h = Math.round(R * 1.5 * A.sq), w = Math.round(R * 1.7 / Math.sqrt(A.sq));
  const top = base - h + A.bob;
  const x0 = Math.round(cx - w / 2);
  const gr = (u, v) => shade(u * 2 - 1, v * 2 - 1, BODY);
  // thân khối + vai
  g.rect(x0, top + 3, w, h - 3, gr);
  g.rect(x0 - 2, top + 2, 4, 5 + (t >= 3 ? 1 : 0), gr); g.rect(x0 + w - 2, top + 2, 4, 5 + (t >= 3 ? 1 : 0), gr);
  // đầu
  const hw = Math.max(5, Math.round(w * 0.55));
  g.rect(Math.round(cx - hw / 2), top - 1, hw, 5, (u, v) => shade(u * 2 - 1, v * 2 - 1, BODY));
  // nứt + rêu
  g.line(x0 + 2, top + 6, x0 + 4, top + 9, 2); g.line(x0 + w - 3, top + 8, x0 + w - 5, top + 12, 2);
  if (t >= 2) { g.rect(x0 + 1, top + 3, 3, 1, 9); g.rect(x0 + w - 4, top + 3, 3, 1, 9); g.set(x0 + 2, top + 4, 10); }
  if (t >= 3) for (const s of [-1, 1]) g.poly([[cx + s * (w / 2 + 1), top + 3], [cx + s * (w / 2 + 3), top - 4], [cx + s * (w / 2 - 1), top + 2]], (u, v) => (v < 0.5 ? 10 : 9));
  if (t >= 4) { for (const dx of [-3, 0, 3]) g.poly([[cx + dx - 1, top - 1], [cx + dx, top - 6 - (dx === 0 ? 2 : 0)], [cx + dx + 1, top - 1]], (u, v) => (v < 0.4 ? 10 : 9)); g.rect(cx - 1, top + 8, 3, 3, 13); g.set(cx, top + 9, 15); }
  // chân
  g.rect(x0 + 1, base - 1, 4, 2, 6); g.rect(x0 + w - 5, base - 1, 4, 2, 6);
  // nắm đấm khi đánh
  if (A.atk >= 0) { const fy = top + 7 + (A.atk === 1 ? 4 : 0); g.rect(x0 - 3, fy, 3, 3, 4); g.rect(x0 + w, fy, 3, 3, 4); }
  eyes(g, cx, top + 1, Math.max(1, Math.round(hw * 0.25)), { squint: A.open, h: 2 });
}

function drawWind(g, t, A) {
  const R = SIZE[t - 1];
  const cx = 16, base = 27;
  const rx = R * 0.8, ry = R * 0.85;
  const cy = base - ry - 1 + A.bob;
  const flap = A.atk >= 0 ? [0.4, 1.3, 0.8][A.atk] : [0.6, 1.1, 0.4][A.f % 3];
  // cánh
  for (const s of [-1, 1]) {
    g.poly([[cx + s * rx * 0.6, cy - ry * 0.2], [cx + s * (rx + 6 + t * 1.5), cy - ry * (0.2 + flap * 0.8)], [cx + s * (rx + 3 + t), cy + ry * 0.2 - flap * 2], [cx + s * rx * 0.7, cy + ry * 0.5]], (u, v) => (v < 0.35 ? 8 : v < 0.7 ? 7 : 6));
    if (t >= 2) g.line(cx + s * rx * 0.8, cy, cx + s * (rx + 4 + t), cy - ry * flap * 0.5, 5);
  }
  // đuôi
  g.poly([[cx - 2, cy + ry * 0.7], [cx + A.sway, base + 3], [cx + 2, cy + ry * 0.7]], (u, v) => (v > 0.5 ? 7 : 8));
  g.ellipse(cx, cy, rx, ry, rampFn(BODY));
  g.ellipse(cx, cy + ry * 0.3, rx * 0.6, ry * 0.45, (nx, ny) => 5);
  // mào
  g.poly([[cx - 2, cy - ry + 1], [cx + A.sway, cy - ry - 2 - t], [cx + 2, cy - ry + 1]], (u, v) => (v > 0.5 ? 9 : 10));
  if (t >= 3) for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283 + A.f * 0.5; g.set(cx + Math.cos(a) * (rx + 6), cy + Math.sin(a) * (ry + 3), k % 2 ? 13 : 14); }
  if (t >= 4) { g.rect(cx - 3, cy - ry - 1, 7, 1, 9); g.set(cx - 3, cy - ry - 2, 10); g.set(cx + 3, cy - ry - 2, 10); }
  eyes(g, cx, cy - ry * 0.15, Math.max(2, Math.round(rx * 0.4)), { squint: A.open, h: 2 });
  g.set(cx, Math.round(cy + ry * 0.25), 9); g.set(cx, Math.round(cy + ry * 0.25) + 1, 9);
}

function drawWood(g, A) {
  const cx = 16, base = 28, top = 10 + A.bob, w = 14, x0 = cx - 7;
  g.rect(x0, top + 4, w, 18, (u, v) => shade(u * 2 - 1, v * 2 - 1, BODY));
  for (let k = 0; k < 5; k++) g.line(x0 + 2 + k * 2.6, top + 6, x0 + 2 + k * 2.6 + (k % 2), top + 21, 2);
  for (const s of [-1, 1]) g.rect(cx + s * 9 - 2 + (s > 0 ? 1 : 0), top + 6, 3, 9, (u, v) => shade(u * 2 - 1, v * 2 - 1, BODY));
  // rễ chân
  for (const s of [-1, 0, 1]) g.poly([[cx + s * 4 - 2, base - 3], [cx + s * 6, base + 1], [cx + s * 4 + 2, base - 3]], 3);
  // tán lá
  for (const [dx, dy, r] of [[-6, 4, 5], [6, 4, 5], [0, 1, 6], [-3, -3, 4], [3, -3, 4]]) g.ellipse(cx + dx, top + dy + (A.sway ? A.sway * 0.4 : 0), r, r * 0.8, (nx, ny) => shade(nx, ny, [6, 7, 8, 9]));
  g.set(cx - 4, top - 4, 10); g.set(cx + 5, top - 2, 10); g.set(cx, top - 4, 9);
  eyes(g, cx, top + 8, 3, { squint: A.open, h: 2 });
  mouth(g, cx, top + 13, A.open);
  if (A.atk >= 0) for (const s of [-1, 1]) g.rect(cx + s * 10 - 1, top + 12 + (A.atk === 1 ? 3 : 0), 3, 3, 8);
}

function drawIce(g, A) {
  const cx = 16, base = 28, top = 6 + A.bob;
  // thân pha lê (hình thoi)
  g.poly([[cx, top], [cx + 9, top + 10], [cx + 6, base - 2], [cx - 6, base - 2], [cx - 9, top + 10]], (u, v) => shade(u * 2 - 1, v * 2 - 1, BODY));
  // mặt cắt
  g.line(cx, top, cx - 2, base - 3, 5); g.line(cx, top + 2, cx + 3, top + 12, 4);
  // gai băng
  for (const [dx, h] of [[-9, 6], [-6, 9], [6, 9], [9, 6]]) g.poly([[cx + dx - 1, top + 12], [cx + dx + (dx < 0 ? -1 : 1) + A.sway * 0.5, top + 12 - h], [cx + dx + 1, top + 12]], (u, v) => (v < 0.5 ? 5 : 4));
  // đuôi cáo
  g.poly([[cx + 5, base - 4], [cx + 13 + A.sway, base - 10], [cx + 12, base - 2]], (u, v) => (u > 0.6 ? 9 : 8));
  // tai
  for (const s of [-1, 1]) g.poly([[cx + s * 3, top + 5], [cx + s * 6, top - 1], [cx + s * 7, top + 7]], (u, v) => (v < 0.5 ? 10 : 8));
  eyes(g, cx, top + 11, 3, { squint: A.open, h: 2 });
  mouth(g, cx, top + 17, A.open);
  for (let k = 0; k < 4; k++) g.set(cx + Math.round((hash2(k, A.f, 5) - 0.5) * 24), top + Math.round(hash2(k, A.f, 6) * 22), k % 2 ? 13 : 15);
  if (A.atk >= 0) g.poly([[cx - 2, top + 20], [cx, top + 26 + A.atk * 2], [cx + 2, top + 20]], 14);
}

function drawLava(g, A) {
  const cx = 16, base = 28, top = 9 + A.bob;
  const gr = (u, v) => shade(u * 2 - 1, v * 2 - 1, BODY);
  g.rect(cx - 8, top + 5, 16, 16, gr);
  g.rect(cx - 11, top + 4, 5, 7, gr); g.rect(cx + 6, top + 4, 5, 7, gr);
  g.rect(cx - 5, top, 10, 6, gr);
  // vết nứt dung nham
  g.line(cx - 6, top + 8, cx - 2, top + 13, 7); g.line(cx - 2, top + 13, cx - 5, top + 19, 8);
  g.line(cx + 6, top + 9, cx + 2, top + 14, 7); g.line(cx + 2, top + 14, cx + 4, top + 20, 8);
  g.rect(cx - 2, top + 9, 4, 4, A.f % 2 ? 8 : 7);
  // tóc lửa
  for (const [dx, h] of [[-4, 6], [-1, 9], [2, 7], [5, 5]]) g.poly([[cx + dx - 1, top + 1], [cx + dx + A.sway * 0.8, top - h], [cx + dx + 2, top + 1]], (u, v) => (v < 0.4 ? 10 : v < 0.7 ? 9 : 8));
  for (const s of [-1, 1]) g.rect(cx + s * 9 - 1, top + 2, 3, 2, 8);
  g.rect(cx - 7, base - 1, 5, 2, 3); g.rect(cx + 2, base - 1, 5, 2, 3);
  eyes(g, cx, top + 2, 2, { squint: A.open, h: 2 });
  if (A.atk >= 0) for (const s of [-1, 1]) g.rect(cx + s * 11 - 1, top + 11 + (A.atk === 1 ? 4 : 0), 3, 3, 8);
}

function drawFirestorm(g, A) {
  const cx = 16, base = 29, top = 4 + A.bob;
  // xoáy: các elip chồng thu nhỏ xuống dưới
  const rows = [[7, 5], [8, 4], [7, 4], [6, 4], [5, 3], [4, 3], [3, 2]];
  rows.forEach(([rx, ry], i) => {
    const y = top + 5 + i * 3.6;
    const off = Math.sin(A.f * 1.1 + i * 0.9) * 1.8;
    g.ellipse(cx + off, y, rx, ry * 0.8, (nx, ny) => shade(nx, ny, i % 2 ? BODY : [6, 7, 8, 8]));
  });
  // cánh lửa
  for (const s of [-1, 1]) g.poly([[cx + s * 5, top + 8], [cx + s * (13 + A.sway), top + 2], [cx + s * 11, top + 12], [cx + s * 6, top + 13]], (u, v) => (v < 0.4 ? 5 : v < 0.7 ? 4 : 3));
  // mào lửa
  g.poly([[cx - 3, top + 3], [cx + A.sway, top - 3], [cx + 3, top + 3]], (u, v) => (v < 0.5 ? 10 : 9));
  eyes(g, cx, top + 6, 3, { squint: A.open, h: 2 });
  for (let k = 0; k < 6; k++) g.set(cx + Math.round((hash2(k, A.f, 7) - 0.5) * 28), top + Math.round(hash2(k, A.f, 8) * 24), k % 2 ? 13 : 14);
  mouth(g, cx, top + 11, A.open);
}


// ---------------- 6 quái đặc biệt (32×32 × 6 khung, bảng màu riêng) ----------------
function drawImp(g, A) {
  const cx = 16, base = 28, rx = 7 / Math.sqrt(A.sq), ry = 6.5 * A.sq, cy = base - ry + A.bob;
  g.ellipse(cx, cy, rx, ry, rampFn(BODY));
  for (const s of [-1, 1]) g.poly([[cx + s * rx * 0.2, cy - ry * 0.95], [cx + s * rx * 0.65, cy - ry * 0.75], [cx + s * (rx + 1) + A.sway * 0.5, cy - ry - 5]], (u, v) => (v > 0.5 ? 7 : 8));
  // vết nứt sáng (sắp nổ)
  const glow = A.atk >= 0 ? 10 : 9;
  g.line(cx - 3, cy + 1, cx - 1, cy + 3, glow); g.line(cx - 1, cy + 3, cx + 1, cy + 1, glow); g.line(cx + 1, cy + 1, cx + 3, cy + 4, glow);
  // ngòi nổ
  g.line(cx, cy - ry, cx + A.sway, cy - ry - 4, 7);
  const sp = (A.f + 1) % 3;
  g.set(cx + A.sway, cy - ry - 5, [13, 10, 14][sp]); g.set(cx + A.sway + 1, cy - ry - 6 + (sp === 1 ? 1 : 0), 14); g.set(cx + A.sway - 1, cy - ry - 6, 13);
  eyes(g, cx, cy - ry * 0.3, 2, { h: 2 });
  g.rect(cx - 3, cy - ry * 0.3 - 2, 3, 1, 12); g.rect(cx + 1, cy - ry * 0.3 - 2, 3, 1, 12);   // lông mày dữ
  mouth(g, cx, Math.round(cy + ry * 0.35), A.open || A.atk >= 0);
  g.rect(cx - 5, base - 1, 3, 2, 7); g.rect(cx + 3, base - 1, 3, 2, 7);
  for (const s of [-1, 1]) g.rect(cx + s * (rx + 1) - (s < 0 ? 1 : 0), cy + 1 + (A.atk === 1 ? -3 : 0), 2, 3, 6);
}
function drawStriker(g, A) {
  const cx = 16, base = 28, top = 6 + Math.round(A.bob * 0.5);
  g.poly([[cx - 2, top + 6], [cx + 2, top + 6], [cx + 7 + A.sway * 0.5, base], [cx - 7 + A.sway * 0.5, base]], rampFn(BODY));
  for (let x = cx - 7; x <= cx + 7; x += 2) g.set(x + Math.round(A.sway * 0.5), base, 3);     // gấu áo choàng rách
  g.ellipse(cx, top + 6, 5, 5, rampFn(BODY));
  g.poly([[cx - 3, top + 3], [cx + 3, top + 3], [cx + 1, top - 2], [cx - 1, top - 2]], rampFn(BODY));
  g.ellipse(cx, top + 7, 3.2, 2.6, flat(12));
  g.set(cx - 2, top + 6, 9); g.set(cx + 2, top + 6, 9); g.set(cx - 3, top + 6, 10); g.set(cx + 3, top + 6, 10);
  // hai dao găm
  const sl = A.atk === 1 ? 5 : A.atk === 2 ? 2 : 0;
  for (const s of [-1, 1]) {
    const hx = cx + s * 8, hy = 18 + Math.round(A.bob);
    g.line(hx, hy, hx + s * (2 + sl * 0.5), hy - 6 - sl * 0.4, 8); g.set(hx, hy + 1, 5); g.set(hx - s, hy + 1, 6);
  }
  if (A.atk === 1) for (let k = 0; k < 7; k++) g.set(cx - 9 + k * 3, 10 + (k % 2), k % 2 ? 13 : 14);     // vệt chém
  g.rect(cx - 3, base - 1, 2, 2, 6); g.rect(cx + 2, base - 1, 2, 2, 6);
}
function drawWarder(g, A) {
  const cx = 16, base = 28, rx = 8 / Math.sqrt(A.sq), ry = 7 * A.sq, cy = base - ry + A.bob;
  g.ellipse(cx, cy, rx, ry, rampFn(BODY));
  // mũ giáp + chóp
  g.ellipse(cx, cy - ry * 0.45, rx * 0.85, ry * 0.55, (nx, ny) => SEC[ny < -0.2 ? 3 : 1]);
  g.rect(cx - 1, cy - ry - 4 + A.bob * 0, 3, 5, 5); g.set(cx, cy - ry - 5, 4);
  g.rect(cx - 4, cy - ry * 0.45 + 1, 9, 2, 12);                      // khe nhìn
  g.set(cx - 2, cy - ry * 0.45 + 1, 9); g.set(cx + 2, cy - ry * 0.45 + 1, 9);
  // khiên tròn phía trước
  const sx = cx + A.sway * 0.5, sy = cy + 3;
  g.ellipse(sx, sy, 6.5, 6.5, (nx, ny) => (nx * nx + ny * ny > 0.62 ? 7 : (ny < 0 ? 4 : 3)));
  g.ellipse(sx, sy, 2, 2, flat(9)); g.set(sx - 1, sy - 1, 10);
  for (let k = 0; k < 8; k++) g.set(sx + Math.cos(k * 0.785) * 5.5, sy + Math.sin(k * 0.785) * 5.5, 8);
  if (A.atk === 1) for (let k = 0; k < 6; k++) g.set(sx - 8 + k * 3, sy - 9 + (k % 2) * 2, k % 2 ? 13 : 14);   // ánh bảo vệ
  g.rect(cx - 6, base - 1, 3, 2, 6); g.rect(cx + 4, base - 1, 3, 2, 6);
}
function drawHexer(g, A) {
  const cx = 16, base = 28, hy = 12 + Math.round(A.bob);
  g.poly([[cx - 3, hy + 2], [cx + 3, hy + 2], [cx + 8, base], [cx - 8, base]], rampFn(BODY));
  for (let x = cx - 8; x <= cx + 8; x += 2) g.set(x, base, (x + A.f) % 4 ? 3 : 4);
  g.ellipse(cx, hy, 4.2, 4, flat(5));
  g.ellipse(cx, hy - 1, 4.4, 2.2, flat(2));
  // mũ phù thủy
  g.poly([[cx - 7, hy - 2], [cx + 7, hy - 2], [cx + 3, hy - 4], [cx + A.sway, hy - 11], [cx - 3, hy - 4]], (u, v) => (v > 0.55 ? 7 : 6));
  g.rect(cx - 7, hy - 3, 14, 2, 7);
  g.set(cx - 2, hy + 1, 9); g.set(cx + 2, hy + 1, 9); g.set(cx - 2, hy + 2, 12); g.set(cx + 2, hy + 2, 12);
  // gậy pha lê
  const stx = cx + 9, top = 11 + Math.round(A.bob);
  g.line(stx, top + 2, stx, base - 1, 6);
  const big = A.atk >= 0 ? 3 : 2;
  g.poly([[stx, top - big - 1], [stx + big, top + 1], [stx, top + big + 2], [stx - big, top + 1]], (u, v) => (v < 0.45 ? 5 : 13));
  g.set(stx - 1, top, 11);
  if (A.atk === 1) for (let k = 0; k < 6; k++) g.set(stx - 3 - k * 2, top + 1 + (k % 2) * 2, k % 2 ? 13 : 10);   // tia băng
  for (let k = 0; k < 3; k++) { const a = (k / 3) * 6.283 + A.f * 0.8; g.set(cx - 9 + Math.cos(a) * 2, 18 + Math.sin(a) * 4, 13); }
  g.rect(cx - 4, base - 1, 3, 2, 7); g.rect(cx + 2, base - 1, 3, 2, 7);
}
function drawSpitter(g, A) {
  const cx = 16, base = 28, rx = 10 / Math.sqrt(A.sq), ry = 6.5 * A.sq, cy = base - ry + A.bob;
  g.ellipse(cx, cy, rx, ry, rampFn(BODY));
  g.ellipse(cx, cy + ry * 0.4, rx * 0.65, ry * 0.5, (nx, ny) => (ny > 0 ? 5 : 4));
  for (const s of [-1, 1]) { g.ellipse(cx + s * 5, cy - ry * 0.85, 3, 2.8, rampFn(BODY)); g.rect(cx + s * 5 - 1, cy - ry * 0.85 - 1, 2, 2, 11); g.set(cx + s * 5, cy - ry * 0.85, 12); }
  // đốm độc
  for (const [dx, dy] of [[-6, -1], [-3, -4], [4, -3], [7, 0]]) g.set(cx + dx, cy + dy, 9);
  // miệng rộng
  const my = Math.round(cy + ry * 0.1);
  if (A.open || A.atk >= 0) { g.rect(cx - 6, my, 12, 3, 12); g.rect(cx - 2, my + 2, 4, 1, 9); } else g.rect(cx - 6, my + 1, 12, 1, 12);
  // nhỏ giọt + cục độc khi nhổ
  g.set(cx + 6 + (A.f % 2), my + 4 + (A.f % 3), 13); g.set(cx - 5, my + 5 + ((A.f + 1) % 2), 14);
  if (A.atk === 1) { g.ellipse(cx + 13, my + 1, 2.5, 2.5, flat(13)); g.set(cx + 12, my, 15); }
  if (A.atk === 2) { g.ellipse(cx + 14, my - 1, 1.8, 1.8, flat(14)); }
  g.rect(cx - 8, base - 1, 4, 2, 7); g.rect(cx + 5, base - 1, 4, 2, 7);
}
function drawBrute(g, A) {
  const cx = 16, base = 28, rx = 9 / Math.sqrt(A.sq), ry = 7.5 * A.sq, cy = base - ry + A.bob;
  g.ellipse(cx, cy, rx, ry, rampFn(BODY));
  g.ellipse(cx, cy - ry - 1, 4.2, 3.8, rampFn(BODY));                      // đầu nhỏ
  g.rect(cx - 3, cy - ry - 2, 3, 1, 12); g.rect(cx + 1, cy - ry - 2, 3, 1, 12);   // lông mày
  g.set(cx - 2, cy - ry - 1, 9); g.set(cx + 2, cy - ry - 1, 9);
  g.rect(cx - 3, cy - ry + 1, 7, 2, 12); g.set(cx - 2, cy - ry, 11); g.set(cx + 2, cy - ry, 11);   // hàm + răng nanh
  const up = A.atk === 1 ? -5 : A.atk === 2 ? 3 : 0;
  for (const s of [-1, 1]) {
    g.ellipse(cx + s * (rx + 1.5), cy - 1 + up * 0.4, 3.6, 4.2, rampFn(BODY));
    g.ellipse(cx + s * (rx + 2), cy + 5 + up, 3.2, 3, (nx, ny) => SEC[ny < 0 ? 2 : 0]);
  }
  g.line(cx - 4, cy - 1, cx - 1, cy + 3, 6); g.line(cx + 4, cy - 1, cx + 1, cy + 3, 6);    // cơ bụng
  if (A.atk === 2) for (let k = 0; k < 5; k++) g.set(cx - 8 + k * 4, base + 0, k % 2 ? 13 : 14);   // bụi đất
  g.rect(cx - 6, base - 1, 4, 2, 6); g.rect(cx + 3, base - 1, 4, 2, 6);
}
const ENEMY_DRAW = { enemy_imp: drawImp, enemy_striker: drawStriker, enemy_warder: drawWarder, enemy_hexer: drawHexer, enemy_spitter: drawSpitter, enemy_brute: drawBrute };
export const ENEMY_SPRITES = Object.keys(ENEMY_DRAW);


function drawSteam(g, A) {
  const cx = 16, base = 27, cy = 16 + A.bob, sq = A.sq;
  // thân: nồi hơi tròn (xám-xanh) + đám mây hơi phồng ở trên; lỗ thoát hơi cam ở bụng cho khác hẳn "con vịt"
  g.ellipse(cx, cy + 3, 9.5 / Math.sqrt(sq), 8 * sq, rampFn(BODY));
  for (const [dx, dy, r] of [[-6, -3, 4.5], [6, -3, 4.5], [0, -7, 5.5]]) g.ellipse(cx + dx, cy + dy, r, r * 0.9, (nx, ny) => shade(nx, ny, BODY));
  g.rect(cx - 6, cy + 5, 12, 3, 6);                                   // đai kim loại
  g.rect(cx - 4, cy + 5, 8, 3, (u, v) => (v < 0.5 ? 9 : 8));            // cửa lò nóng
  g.rect(cx - 2, cy + 6, 4, 1, 10);
  // van xả + 3 cụm hơi bay lên (nhiều hơn khi tấn công)
  g.rect(cx - 1, cy - 12, 3, 3, 3); g.rect(cx - 2, cy - 13, 5, 1, 4);
  const n = A.atk === 1 ? 5 : 3;
  for (let k = 0; k < n; k++) { const y = cy - 15 - ((A.f + k * 2) % 5) * 1.5, x = cx - 4 + k * (8 / (n - 1 || 1)) + ((A.f + k) % 2 ? 1 : -1); g.ellipse(x, y, 2 + (k % 2) * 0.6, 1.6, flat(k % 2 ? 4 : 5)); }
  g.rect(cx - 7, cy - 3, 5, 5, 6); g.rect(cx + 3, cy - 3, 5, 5, 6);   // ô mắt tối để mắt trắng không chìm vào thân sáng
  eyes(g, cx, cy - 2, 5, { squint: A.open, h: 3 });
  g.rect(cx - 6, cy + 1, 3, 1, 9); g.rect(cx + 4, cy + 1, 3, 1, 9);      // má hồng nóng
  // chân là hai ống xả đỏ
  for (const s of [-1, 1]) { g.rect(cx + s * 5 - 1, base - 2, 3, 3, 7); g.set(cx + s * 5, base + 1 + (A.f % 2), 9); }
  if (A.atk === 1) for (let k = 0; k < 7; k++) g.set(cx - 14 + k * 4, cy - 2 + (k % 2) * 3, k % 2 ? 13 : 14);
}
function drawSand(g, A) {
  const cx = 16, base = 28, top = 8 + A.bob;
  // thân đụn cát: hình thang + vai
  g.poly([[cx - 4, top + 2], [cx + 4, top + 2], [cx + 10, base - 1], [cx - 10, base - 1]], rampFn(BODY));
  g.ellipse(cx, top + 4, 6, 5, rampFn(BODY));                                     // đầu
  for (const s of [-1, 1]) g.ellipse(cx + s * 11, top + 10 + (A.atk === 1 ? -3 : 0), 3.5, 4.5, rampFn(BODY));   // nắm đấm
  // vân cát
  for (let k = 0; k < 4; k++) g.line(cx - 8 + k, top + 12 + k * 3, cx + 7 - k, top + 11 + k * 3 + (k % 2), 3);
  // gió xoáy hạt cát quanh người
  for (let k = 0; k < 10; k++) { const a = k * 0.63 + A.f * 0.9; g.set(cx + Math.cos(a) * 13, top + 12 + Math.sin(a) * 6, k % 3 ? 5 : 10); }
  g.poly([[cx - 2, top - 2], [cx + A.sway, top - 7], [cx + 2, top - 2]], (u, v) => (v < 0.5 ? 10 : 9));          // chóp xanh ngọc
  g.rect(cx - 3, top + 3, 2, 2, 11); g.rect(cx + 2, top + 3, 2, 2, 11); g.set(cx - 2, top + 4, 12); g.set(cx + 3, top + 4, 12);
  g.rect(cx - 7, base - 1, 5, 2, 6); g.rect(cx + 3, base - 1, 5, 2, 6);
  if (A.atk === 1) for (let k = 0; k < 6; k++) g.set(cx + 12 + k, top + 5 + (k % 3), k % 2 ? 13 : 14);
}


// ---------------- LIGHTNING (hệ thứ 5) + 4 hybrid chứa Lightning ----------------
function bolt(g, x, y, len, c, A) {          // tia sét zigzag đi xuống
  let cx = x;
  for (let i = 0; i < len; i++) { g.set(cx, y + i, c); if (i % 3 === 2) cx += (hash2(x, i, A.f) < 0.5 ? -1 : 1); g.set(cx, y + i, c); }
}
function drawLightning(g, t, A) {
  const R = SIZE[t - 1];
  const cx = 16, base = 27;
  const rx = R * 0.78, ry = R * 0.9;
  const cy = base - ry - 1 + A.bob;
  // gai sét trên đầu (nhiều hơn theo cấp)
  const spikes = 1 + t;
  for (let k = 0; k < spikes; k++) {
    const u = spikes === 1 ? 0 : (k / (spikes - 1)) * 2 - 1;
    const x = cx + u * rx * 0.8, h = 3 + t + (k % 2) * 2 + (A.atk === 1 ? 2 : 0);
    g.poly([[x - 1.5, cy - ry * 0.7], [x + (k % 2 ? 1 : -1) * 1.5, cy - ry - h], [x + 1.5, cy - ry * 0.7]], (uu, v) => (v < 0.4 ? 10 : 9));
  }
  // thân tròn
  g.ellipse(cx, cy, rx, ry, rampFn(BODY));
  // vệt sét trên bụng
  g.poly([[cx + 1, cy - ry * 0.1], [cx - 2.5, cy + ry * 0.35], [cx - 0.2, cy + ry * 0.35], [cx - 2, cy + ry * 0.8], [cx + 3, cy + ry * 0.2], [cx + 0.8, cy + ry * 0.2]], flat(9));
  // chân/giáp theo cấp
  g.rect(cx - Math.round(rx * 0.6), base - 1, 3, 2, 6); g.rect(cx + Math.round(rx * 0.6) - 2, base - 1, 3, 2, 6);
  if (t >= 2) for (const sd of [-1, 1]) g.poly([[cx + sd * rx * 0.9, cy - 2], [cx + sd * (rx + 3 + t), cy - 4 - A.sway], [cx + sd * (rx + 1), cy + 3]], (u, v) => (v < 0.5 ? 8 : 7));
  if (t >= 3) for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283 + A.f * 0.9; g.set(cx + Math.cos(a) * (rx + 5), cy + Math.sin(a) * (ry + 3), k % 2 ? 13 : 14); }
  if (t >= 4) { g.ellipse(cx, cy - ry - 4, 3.5, 1.2, flat(10)); g.set(cx, cy - ry - 4, 15); bolt(g, cx + rx + 3, cy - ry, 6, 14, A); bolt(g, cx - rx - 3, cy - ry, 6, 14, A); }
  eyes(g, cx, cy - ry * 0.2, Math.max(2, Math.round(rx * 0.38)), { squint: A.open, h: 2 });
  if (A.atk === 1) bolt(g, cx + rx + 2, cy - 2, 6, 13, A);
}
function drawPlasma(g, A) {                // lửa + sét: quả cầu plasma có vòng xoáy
  const cx = 16, cy = 16 + A.bob, r = 8.5 * A.sq;
  g.ellipse(cx, cy, r, r, (nx, ny, x, y) => { const d = Math.hypot(nx, ny); return d > 0.75 ? 3 : d > 0.45 ? shade(nx, ny, BODY) : 5; });
  for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283 + A.f * 0.7; const rr = 11 + (k % 2) * 2; g.set(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8, k % 2 ? 13 : 14); }
  g.ellipse(cx, cy, 4, 4, flat(10)); g.ellipse(cx, cy, 2, 2, flat(11));
  for (const sd of [-1, 1]) bolt(g, cx + sd * 6, cy - 14 + (sd > 0 ? 2 : 0), 6, 9, A);
  g.set(cx - 3, cy - 1, 12); g.set(cx + 3, cy - 1, 12);
  if (A.atk === 1) g.ellipse(cx, cy, 11, 11, (nx, ny) => (Math.hypot(nx, ny) > 0.85 ? 13 : 0));
}
function drawTesla(g, A) {                 // nước + sét: cuộn dây Tesla
  const cx = 16, base = 28;
  g.rect(cx - 7, base - 4, 14, 4, (u) => (u < 0.4 ? 3 : 2));
  g.rect(cx - 4, base - 18 + A.bob, 8, 14, (u, v) => (Math.floor(v * 6) % 2 ? 4 : 3));       // cuộn dây
  for (let k = 0; k < 5; k++) g.rect(cx - 5, base - 17 + A.bob + k * 3, 10, 1, 7);
  g.ellipse(cx, base - 20 + A.bob, 5, 4, rampFn(BODY));                                       // đầu cầu
  g.ellipse(cx, base - 20 + A.bob, 2, 2, flat(10));
  eyes(g, cx, base - 22 + A.bob, 2, { squint: A.open, h: 2 });
  const n = A.atk === 1 ? 5 : 3;
  for (let k = 0; k < n; k++) bolt(g, cx - 10 + k * (20 / (n - 1 || 1)), base - 28 + (k % 2) * 3 + A.bob, 6 + (k % 2) * 2, k % 2 ? 14 : 9, A);
  g.rect(cx - 9, base - 3, 3, 3, 6); g.rect(cx + 6, base - 3, 3, 3, 6);
}
function drawMagnet(g, A) {                // đất + sét: nam châm móng ngựa, 2 cực khác màu, mắt trên vòm
  const cx = 16, base = 28, top = 6 + A.bob, sq = A.sq;
  const outer = (x, y) => { const nx = (x - cx) / 12, ny = (y - (top + 11)) / 11; return (y <= top + 11 && nx * nx + ny * ny <= 1) || (y > top + 11 && y <= base - 1 && Math.abs(x - cx) <= 12); };
  const inner = (x, y) => { const nx = (x - cx) / 5.5, ny = (y - (top + 11)) / 6; return (y <= top + 11 && nx * nx + ny * ny <= 1) || (y > top + 11 && Math.abs(x - cx) <= 5.5); };
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    if (!outer(x, y) || inner(x, y)) continue;
    const nx = (x - cx) / 12, ny = (y - top) / 22;
    g.set(x, y, shade(nx, ny * 0.8, BODY));
  }
  // đầu cực: trái vàng, phải tím; dải trắng bạc ở đầu mút
  for (let y = base - 7; y <= base - 1; y++) for (let x = 0; x < 32; x++) {
    if (!outer(x, y) || inner(x, y)) continue;
    g.set(x, y, x < cx ? (y < base - 5 ? 10 : 13) : (y < base - 5 ? 8 : 14));
  }
  g.rect(cx - 12, base - 7, 7, 1, 11); g.rect(cx + 6, base - 7, 7, 1, 11);
  eyes(g, cx, top + 3, 4, { squint: A.open, h: 3 });
  // tia điện giữa hai cực
  for (let k = 0; k < 4; k++) { const x = cx - 3 + k * 2 + (A.f % 2), y = base - 6 - (k % 2) * 3 - (A.f % 3); g.set(x, y, k % 2 ? 9 : 10); }
  if (A.atk === 1) for (let k = 0; k < 6; k++) g.set(cx - 12 + k * 5, base - 10 + (k % 2) * 2, k % 2 ? 13 : 14);
  void sq;
}
function drawTempest(g, A) {               // gió + sét: mây bão có tia sét
  const cx = 16, cy = 13 + A.bob;
  for (const [dx, dy, r] of [[-7, 3, 5], [7, 3, 5], [-3, -2, 6], [4, -1, 6]]) g.ellipse(cx + dx, cy + dy, r, r * 0.85, (nx, ny) => shade(nx, ny, BODY));
  g.ellipse(cx, cy + 4, 11, 4, rampFn(BODY));
  eyes(g, cx, cy, 3, { squint: A.open, h: 2 });
  mouth(g, cx, cy + 5, A.open);
  const sway = A.sway;
  g.poly([[cx - 2, cy + 7], [cx + 4, cy + 7], [cx + 1 + sway, cy + 13], [cx + 5 + sway, cy + 13], [cx - 3, cy + 22], [cx - 0.5 + sway, cy + 15], [cx - 3, cy + 15]], flat(9));
  g.line(cx - 1, cy + 8, cx + 2 + sway, cy + 12, 10);
  for (let k = 0; k < 4; k++) g.line(cx - 12 + k * 3, cy + 15 + (k % 2) * 4 - A.f % 2, cx - 10 + k * 3, cy + 18 + (k % 2) * 4, 14);   // mưa/gió
}

const UNIT_DRAW = { fire: drawFire, water: drawWater, earth: drawEarth, wind: drawWind, lightning: drawLightning };

function buildUnit(id) {
  const frames = [];
  for (let f = 0; f < 6; f++) {
    const g = new Grid(32, 32);
    const A = anim(f);
    if (ENEMY_DRAW[id]) ENEMY_DRAW[id](g, A);
    else if (UNIT_DRAW[id.split('_')[0]]) UNIT_DRAW[id.split('_')[0]](g, Number(id.split('_')[1]), A);
    else if (id === 'wood') drawWood(g, A);
    else if (id === 'ice') drawIce(g, A);
    else if (id === 'lava') drawLava(g, A);
    else if (id === 'firestorm') drawFirestorm(g, A);
    else if (id === 'steam') drawSteam(g, A);
    else if (id === 'sand') drawSand(g, A);
    else if (id === 'plasma') drawPlasma(g, A);
    else if (id === 'tesla') drawTesla(g, A);
    else if (id === 'magnet') drawMagnet(g, A);
    else if (id === 'tempest') drawTempest(g, A);
    g.outline(1);
    frames.push(g.d);
  }
  return { w: 32, h: 32, frames };
}

// ---------------- BOSS 64×64 × 4 khung ----------------
function bossAnim(f) { return { f, bob: [0, -1, 0, 1][f], atk: f === 2 || f === 3 }; }

function drawDragon(g, A) {
  const cx = 32, b = A.bob;
  // cánh
  for (const s of [-1, 1]) {
    g.poly([[cx + s * 10, 28 + b], [cx + s * 30, 8 + b - (A.f === 1 ? 3 : 0)], [cx + s * 28, 30 + b], [cx + s * 20, 40 + b], [cx + s * 10, 42 + b]], (u, v) => (v < 0.4 ? 8 : v < 0.75 ? 7 : 6));
    for (const k of [0.3, 0.55, 0.8]) g.line(cx + s * 11, 30 + b, cx + s * (12 + k * 18), 10 + k * 28 + b, 4);
  }
  // thân + đuôi
  g.ellipse(cx, 42 + b, 15, 14, rampFn(BODY));
  g.ellipse(cx, 46 + b, 9, 9, () => 8);
  for (let y = 0; y < 5; y++) g.rect(cx - 7, 38 + y * 3 + b, 14, 1, 7);
  // chân vuốt
  for (const s of [-1, 1]) { g.rect(cx + s * 12 - 3, 54 + b, 7, 4, 3); for (const k of [-2, 0, 2]) g.rect(cx + s * 12 + k - 1, 58 + b, 2, 3, 8); }
  // cổ + đầu
  g.rect(cx - 5, 26 + b, 10, 10, rampFn(BODY));
  g.ellipse(cx, 20 + b, 11, 10, rampFn(BODY));
  g.ellipse(cx, 25 + b, 7, 5, (nx, ny) => (ny > 0 ? 7 : 8));
  // sừng
  for (const s of [-1, 1]) {
    g.poly([[cx + s * 6, 14 + b], [cx + s * 13, 1 + b], [cx + s * 10, 15 + b]], (u, v) => (v < 0.4 ? 8 : 7));
    g.poly([[cx + s * 10, 20 + b], [cx + s * 17, 14 + b], [cx + s * 12, 24 + b]], 7);
  }
  // mắt
  for (const s of [-1, 1]) { g.rect(cx + s * 5 - 2, 17 + b, 4, 3, 10); g.rect(cx + s * 5 - 1, 18 + b, 2, 2, 12); }
  g.set(cx - 2, 24 + b, 12); g.set(cx + 2, 24 + b, 12);
  // miệng + lửa
  if (A.atk) {
    g.rect(cx - 5, 27 + b, 10, 5, 12);
    g.poly([[cx - 6, 30 + b], [cx, 60], [cx + 6, 30 + b]], (u, v) => (v < 0.35 ? 10 : v < 0.7 ? 5 : 3));
    for (let k = 0; k < 6; k++) g.set(cx + Math.round((hash2(k, A.f, 3) - 0.5) * 18), 40 + Math.round(hash2(k, A.f, 4) * 20), k % 2 ? 13 : 14);
  } else { g.rect(cx - 4, 28 + b, 8, 2, 12); }
}

function drawGolem(g, A) {
  const cx = 32, b = A.bob;
  const gr = (u, v) => shade(u * 2 - 1, v * 2 - 1, BODY);
  g.rect(cx - 15, 22 + b, 30, 28, gr);
  g.rect(cx - 22, 20 + b, 10, 12, gr); g.rect(cx + 12, 20 + b, 10, 12, gr);
  g.rect(cx - 8, 10 + b, 16, 13, gr);
  // gai đá
  for (const s of [-1, 1]) for (const k of [0, 1, 2]) g.poly([[cx + s * (14 + k * 3), 20 + b], [cx + s * (16 + k * 3), 12 + b - k], [cx + s * (18 + k * 3), 20 + b]], (u, v) => (v < 0.5 ? 8 : 7));
  // lõi năng lượng
  g.ellipse(cx, 36 + b, 5, 5, (nx, ny) => (nx * nx + ny * ny < 0.35 ? 10 : 9));
  g.set(cx - 1, 34 + b, 15);
  // nứt
  g.line(cx - 12, 26 + b, cx - 8, 34 + b, 2); g.line(cx + 11, 28 + b, cx + 7, 40 + b, 2); g.line(cx - 10, 44 + b, cx - 4, 48 + b, 2);
  // mắt
  for (const s of [-1, 1]) { g.rect(cx + s * 4 - 2, 15 + b, 4, 3, 10); }
  g.rect(cx - 4, 20 + b, 8, 1, 12);
  // tay + chân
  const lift = A.atk ? (A.f === 2 ? -10 : 6) : 0;
  for (const s of [-1, 1]) { g.rect(cx + s * 22 - 4 + (s > 0 ? 4 : 0), 32 + b + lift, 8, 16, gr); g.rect(cx + s * 22 - 6 + (s > 0 ? 4 : 0), 46 + b + lift, 12, 9, (u, v) => shade(u * 2 - 1, v * 2 - 1, SEC)); }
  g.rect(cx - 13, 50 + b, 10, 10, (u, v) => shade(u * 2 - 1, v * 2 - 1, SEC)); g.rect(cx + 3, 50 + b, 10, 10, (u, v) => shade(u * 2 - 1, v * 2 - 1, SEC));
  if (A.atk && A.f === 3) for (let k = 0; k < 8; k++) g.set(cx + Math.round((hash2(k, 3, 9) - 0.5) * 50), 58 + Math.round(hash2(k, 3, 10) * 5), k % 2 ? 13 : 8);
}

function drawLord(g, A) {
  const cx = 32, b = A.bob;
  // áo choàng
  g.poly([[cx - 8, 22 + b], [cx + 8, 22 + b], [cx + 22, 58], [cx - 22, 58]], (u, v) => shade(u * 2 - 1, v * 2 - 1, BODY));
  g.poly([[cx - 4, 28 + b], [cx + 4, 28 + b], [cx + 10, 58], [cx - 10, 58]], (u, v) => (v < 0.3 ? 8 : 7));
  for (const k of [0.25, 0.55, 0.85]) g.rect(cx - 20 * k - 1, 22 + 36 * k + b, 3, 2, 6);
  // mũ trùm + mặt
  g.ellipse(cx, 16 + b, 11, 12, rampFn(BODY));
  g.ellipse(cx, 18 + b, 7, 8, () => 1);
  for (const s of [-1, 1]) { g.rect(cx + s * 3 - 1, 16 + b, 3, 2, 15); g.set(cx + s * 3, 17 + b, 13); }
  // vương miện
  for (const dx of [-8, -4, 0, 4, 8]) g.poly([[cx + dx - 2, 8 + b], [cx + dx, 1 + b - (dx === 0 ? 3 : 0)], [cx + dx + 2, 8 + b]], (u, v) => (v < 0.5 ? 8 : 7));
  // 4 quả cầu nguyên tố xoay quanh
  const cols = [[9, 10], [13, 13], [7, 8], [14, 14]];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * 6.283 + A.f * 0.8;
    const ox = cx + Math.cos(a) * 24, oy = 34 + b + Math.sin(a) * 10;
    g.ellipse(ox, oy, 4, 4, (nx, ny) => (nx * nx + ny * ny < 0.3 ? 15 : cols[k][0]));
  }
  // tay
  for (const s of [-1, 1]) { g.rect(cx + s * 13 - 2, 30 + b - (A.atk ? 6 : 0), 5, 14, (u, v) => shade(u * 2 - 1, v * 2 - 1, BODY)); g.rect(cx + s * 13 - 2, 28 + b - (A.atk ? 6 : 0), 5, 4, 8); }
  if (A.atk) for (let k = 0; k < 10; k++) g.set(cx + Math.round((hash2(k, A.f, 11) - 0.5) * 50), 6 + Math.round(hash2(k, A.f, 12) * 40), [9, 13, 14, 8][k % 4]);
}

const BOSS_DRAW = { boss_dragon: drawDragon, boss_golem: drawGolem, boss_lord: drawLord };
function buildBoss(id) {
  const frames = [];
  for (let f = 0; f < 4; f++) {
    const g = new Grid(64, 64);
    BOSS_DRAW[id](g, bossAnim(f));
    g.outline(1);
    frames.push(g.d);
  }
  return { w: 64, h: 64, frames };
}

const cache = {};
export function getSprite(id) {
  if (!cache[id]) cache[id] = id.startsWith('boss_') ? buildBoss(id) : buildUnit(id);
  return cache[id];
}
export const UNIT_SPRITES = ['fire', 'water', 'earth', 'wind', 'lightning'].flatMap((e) => [1, 2, 3, 4].map((t) => `${e}_${t}`)).concat(['wood', 'ice', 'lava', 'firestorm', 'steam', 'sand', 'plasma', 'tesla', 'magnet', 'tempest']);
export const BOSS_SPRITES = ['boss_dragon', 'boss_golem', 'boss_lord'];

// ---------------- Palette swap (LUT) ----------------
export function hexToRGBA(h) {
  if (h.length === 9) return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), parseInt(h.slice(7, 9), 16)];
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
}
/** Chuyển 1 khung index -> RGBA bằng bảng màu (đổi bảng màu = đổi skin, không vẽ lại). white=true: bản chớp trắng khi trúng đòn */
export function indexToRGBA(frame, w, h, paletteHex, white = false) {
  const lut = paletteHex.map(hexToRGBA);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const c = frame[i];
    if (c === 0) continue;
    const col = white ? [255, 255, 255, 255] : lut[c];
    out[i * 4] = col[0]; out[i * 4 + 1] = col[1]; out[i * 4 + 2] = col[2]; out[i * 4 + 3] = col[3];
  }
  return out;
}

// Cache canvas (chỉ trình duyệt): key = sprite|frame|palette|white
const canvasCache = new Map();
export function frameCanvas(spriteId, frame, paletteId, palettes, white = false) {
  const key = `${spriteId}|${frame}|${paletteId}|${white ? 1 : 0}`;
  let c = canvasCache.get(key);
  if (c) return c;
  const sp = getSprite(spriteId);
  c = document.createElement('canvas');
  c.width = sp.w; c.height = sp.h;
  const ctx = c.getContext('2d');
  const img = new ImageData(indexToRGBA(sp.frames[frame % sp.frames.length], sp.w, sp.h, palettes[paletteId], white), sp.w, sp.h);
  ctx.putImageData(img, 0, 0);
  canvasCache.set(key, c);
  return c;
}
