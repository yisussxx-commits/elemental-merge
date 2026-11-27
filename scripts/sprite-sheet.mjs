// Xuất ảnh xem trước toàn bộ sprite: node scripts/sprite-sheet.mjs  -> build/sprites_preview.png
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { ROOT, loadDB } from './node-data.mjs';
import { getSprite, indexToRGBA, UNIT_SPRITES, BOSS_SPRITES, ENEMY_SPRITES } from '../www/js/game/sprites.js';

const db = loadDB();
const SCALE = 3;
const BG = [38, 48, 84, 255];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function sheet(rows, cell, cols, scale, bg) {
  const W = cols * (cell * scale + 4) + 4, H = rows.length * (cell * scale + 4) + 4;
  const img = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { img[i * 4] = bg[0]; img[i * 4 + 1] = bg[1]; img[i * 4 + 2] = bg[2]; img[i * 4 + 3] = 255; }
  rows.forEach((row, ri) => row.forEach((spr, ci) => {
    const x0 = 4 + ci * (cell * scale + 4), y0 = 4 + ri * (cell * scale + 4);
    for (let y = 0; y < spr.h; y++) for (let x = 0; x < spr.w; x++) {
      const o = (y * spr.w + x) * 4;
      if (spr.rgba[o + 3] === 0) continue;
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
        const p = ((y0 + y * scale + dy) * W + (x0 + x * scale + dx)) * 4;
        img[p] = spr.rgba[o]; img[p + 1] = spr.rgba[o + 1]; img[p + 2] = spr.rgba[o + 2]; img[p + 3] = 255;
      }
    }
  }));
  return { W, H, img };
}

const unitDef = (id) => db.units[id];
const rows = UNIT_SPRITES.map((id) => {
  const sp = getSprite(id);
  const pal = db.palettes[unitDef(id).palette];
  return sp.frames.map((f) => ({ w: 32, h: 32, rgba: indexToRGBA(f, 32, 32, pal) }));
});
const a = sheet(rows, 32, 6, SCALE, BG);
fs.mkdirSync(path.join(ROOT, 'build'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'build', 'sprites_units.png'), png(a.W, a.H, a.img));

// Địch (palette enemy), skin Pha lê, và 3 boss ở 3 độ khó
const extra = [];
for (const id of ['fire_1', 'fire_3', 'water_2', 'earth_3', 'wind_4', 'wood', 'ice', 'lava', 'steam', 'sand']) {
  const sp = getSprite(id);
  extra.push([db.palettes.enemy, id, 0].length ? [0, 1, 2].map((f) => ({ w: 32, h: 32, rgba: indexToRGBA(sp.frames[f], 32, 32, db.palettes.enemy) })).concat(
    ['crystal_fire', 'crystal_water', 'crystal_earth', 'crystal_wind'].slice(0, 3).map((p) => ({ w: 32, h: 32, rgba: indexToRGBA(sp.frames[0], 32, 32, db.palettes[p]) }))) : []);
}
const b = sheet(extra, 32, 6, SCALE, BG);
fs.writeFileSync(path.join(ROOT, 'build', 'sprites_enemy_skin.png'), png(b.W, b.H, b.img));

const erows = ENEMY_SPRITES.map((id) => getSprite(id).frames.map((f) => ({ w: 32, h: 32, rgba: indexToRGBA(f, 32, 32, db.palettes[id]) })));
const e6 = sheet(erows, 32, 6, SCALE * 2, BG);
fs.writeFileSync(path.join(ROOT, 'build', 'sprites_special_enemies.png'), png(e6.W, e6.H, e6.img));

const brow = BOSS_SPRITES.map((id) => {
  const sp = getSprite(id);
  const key = id.replace('boss_', 'boss_');
  return [0, 1, 2, 3].map((f) => ({ w: 64, h: 64, rgba: indexToRGBA(sp.frames[f], 64, 64, db.palettes[`${key}_1`]) }));
});
const brow2 = BOSS_SPRITES.map((id) => [2, 3].map((v) => ({ w: 64, h: 64, rgba: indexToRGBA(getSprite(id).frames[0], 64, 64, db.palettes[`${id}_${v}`]) })));
const c = sheet(brow.map((r, i) => r.concat(brow2[i])), 64, 6, 2, BG);
fs.writeFileSync(path.join(ROOT, 'build', 'sprites_bosses.png'), png(c.W, c.H, c.img));
console.log('OK: build/sprites_units.png, sprites_enemy_skin.png, sprites_bosses.png');
