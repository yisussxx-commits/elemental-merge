// Ngôn ngữ: toàn bộ chữ trong game nằm ở data/lang_en.json (khóa phẳng "nhóm.tên" -> chuỗi, tham số dạng {tên}).
// Nạp bằng top-level await để các module giao diện dùng t() ngay khi khởi tạo; chạy được cả trong Node (test).
let LANG = {};
export const missing = new Set();

export function setLang(map) { LANG = map || {}; }
export function getLang() { return LANG; }
export function has(key) { return key in LANG; }
/** t('khóa', {tham_số}) — thiếu khóa thì trả lại chính khóa và ghi nhận để kiểm tra */
export function t(key, params) {
  let s = LANG[key];
  if (s === undefined) { missing.add(key); return key; }
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => (params[k] !== undefined && params[k] !== null ? String(params[k]) : ''));
  return s;
}

async function load() {
  if (typeof window === 'undefined' && typeof process !== 'undefined' && process.versions && process.versions.node) {
    const fs = await import('node:fs');
    const url = await import('node:url');
    return JSON.parse(fs.readFileSync(url.fileURLToPath(new URL('../../../data/lang_en.json', import.meta.url)), 'utf8'));
  }
  const res = await fetch(new URL('../../data/lang_en.json', import.meta.url));
  if (!res.ok) throw new Error(`Cannot load lang_en.json (${res.status})`);
  return res.json();
}
LANG = await load();
