// Hiệu ứng hạt pixel, chữ nổi, rung màn hình. Vẽ bằng ô vuông cứng (không làm mờ) để hợp phong cách pixel art.
import { RNG } from '../core/rng.js';

const fxRng = new RNG(20260101); // chỉ dùng cho hiệu ứng thị giác, KHÔNG ảnh hưởng kết quả trận (lõi chiến đấu không dùng RNG)

export class FX {
  constructor() {
    this.parts = [];
    this.texts = [];
    this.rings = [];
    this.shakeT = 0;
    this.shakeMag = 0;
  }
  clear() { this.parts.length = 0; this.texts.length = 0; this.rings.length = 0; }

  /** Nổ hạt: color là chuỗi CSS hoặc mảng màu */
  burst(x, y, colors, n = 10, o = {}) {
    const cs = Array.isArray(colors) ? colors : [colors];
    const sp = o.speed ?? 90, g = o.gravity ?? 160, life = o.life ?? 0.55, size = o.size ?? 3;
    for (let i = 0; i < n; i++) {
      const a = o.dir != null ? o.dir + (fxRng.next() - 0.5) * (o.spread ?? 1.6) : fxRng.next() * Math.PI * 2;
      const v = sp * (0.4 + fxRng.next() * 0.8);
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up ?? 20), g, t: 0, life: life * (0.6 + fxRng.next() * 0.6), c: cs[i % cs.length], s: size * (fxRng.next() < 0.3 ? 2 : 1) });
    }
  }
  /** Hạt bay lên (hồi máu, lấp lánh) */
  rise(x, y, colors, n = 6, o = {}) {
    const cs = Array.isArray(colors) ? colors : [colors];
    for (let i = 0; i < n; i++) {
      this.parts.push({ x: x + (fxRng.next() - 0.5) * (o.w ?? 40), y: y + (fxRng.next() - 0.5) * 10, vx: (fxRng.next() - 0.5) * 12, vy: -30 - fxRng.next() * 30, g: -4, t: 0, life: 0.7 + fxRng.next() * 0.4, c: cs[i % cs.length], s: 3 });
    }
  }
  ring(x, y, color, r1 = 54, life = 0.4) { this.rings.push({ x, y, color, r: 4, r1, t: 0, life }); }
  text(x, y, str, color = '#fff', o = {}) {
    this.texts.push({ x: x + (o.jx ?? (fxRng.next() - 0.5) * 12), y, s: str, color, t: 0, life: o.life ?? 0.8, size: o.size ?? 16, vy: o.vy ?? -42, bold: o.bold });
  }
  shake(mag = 4, dur = 0.2) { if (mag >= this.shakeMag || this.shakeT <= 0) { this.shakeMag = mag; this.shakeT = dur; } }

  update(dt) {
    for (const p of this.parts) { p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    this.parts = this.parts.filter((p) => p.t < p.life);
    for (const t of this.texts) { t.t += dt; t.y += t.vy * dt; t.vy *= 0.94; }
    this.texts = this.texts.filter((t) => t.t < t.life);
    for (const r of this.rings) { r.t += dt; r.r = 4 + (r.r1 - 4) * Math.min(1, r.t / r.life); }
    this.rings = this.rings.filter((r) => r.t < r.life);
    if (this.shakeT > 0) this.shakeT -= dt;
  }
  offset() {
    if (this.shakeT <= 0) return [0, 0];
    const k = this.shakeMag * Math.min(1, this.shakeT / 0.2);
    return [Math.round((fxRng.next() - 0.5) * 2 * k), Math.round((fxRng.next() - 0.5) * 2 * k)];
  }
  draw(ctx) {
    for (const r of this.rings) {
      ctx.globalAlpha = 1 - r.t / r.life;
      ctx.strokeStyle = r.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(Math.round(r.x), Math.round(r.y), Math.round(r.r), 0, Math.PI * 2); ctx.stroke();
    }
    for (const p of this.parts) {
      ctx.globalAlpha = Math.max(0, 1 - (p.t / p.life) ** 2);
      ctx.fillStyle = p.c;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      const a = Math.max(0, 1 - Math.max(0, t.t - t.life * 0.6) / (t.life * 0.4));
      ctx.globalAlpha = a;
      ctx.font = `700 ${t.size}px "Jersey 10", monospace`;
      ctx.fillStyle = '#000';
      ctx.fillText(t.s, Math.round(t.x) + 1, Math.round(t.y) + 1);
      ctx.fillStyle = t.color;
      ctx.fillText(t.s, Math.round(t.x), Math.round(t.y));
    }
    ctx.globalAlpha = 1;
  }
}
