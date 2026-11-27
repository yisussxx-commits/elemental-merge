// Nạp data/*.json thành DB tra cứu nhanh. Không phụ thuộc DOM/fs: trình duyệt dùng loadDataWeb, Node dùng buildDB.
export const DATA_FILES = [
  'elements', 'units', 'recipes', 'meta_upgrades', 'stage_rules', 'stages',
  'products', 'offers', 'missions', 'codex', 'skins', 'enemies', 'lang_en',
];


// ---------- Chữ hiển thị nằm trong data/lang_en.json, khóa dạng "<file>.<đường dẫn theo id>.<trường>" ----------
export const TEXT_FIELDS = ['name', 'desc', 'role', 'note', 'hint', 'title', 'cond', 'gemRate'];
const SKIP_KEYS = new Set(['palettes', 'paletteSlots', 'board']);
const segOf = (o, i) => o.id ?? o.element ?? (o.level !== undefined ? `L${o.level}` : undefined) ?? (o.day !== undefined ? `D${o.day}` : undefined) ?? (o.idA ? `${o.idA}_${o.idB}` : undefined) ?? `#${i}`;
function walkObjects(raw, cb) {
  const visit = (obj, prefix) => {
    cb(prefix, obj);
    for (const [k, val] of Object.entries(obj)) {
      if (SKIP_KEYS.has(k) || !val || typeof val !== 'object') continue;
      if (Array.isArray(val)) val.forEach((o, i) => { if (o && typeof o === 'object' && !Array.isArray(o)) visit(o, `${prefix}${k}.${segOf(o, i)}.`); });
      else visit(val, `${prefix}${k}.`);
    }
  };
  for (const [file, obj] of Object.entries(raw)) if (file !== 'lang_en' && obj && typeof obj === 'object') visit(obj, `${file}.`);
}
/** Gắn chữ hiển thị từ lang vào dữ liệu (tên, mô tả...). */
export function applyText(raw, lang) {
  if (!lang) return;
  walkObjects(raw, (prefix, obj) => {
    for (const f of TEXT_FIELDS) if (lang[prefix + f] !== undefined) obj[f] = lang[prefix + f];
    if (lang[`${prefix}perks.0`] !== undefined) { const a = []; for (let i = 0; lang[`${prefix}perks.${i}`] !== undefined; i++) a.push(lang[`${prefix}perks.${i}`]); obj.perks = a; }
  });
}
/** Dùng khi sinh dữ liệu: gom chữ hiển thị ra khỏi `raw` (xóa trường) và trả về map khóa -> chuỗi. */
export function harvestText(raw) {
  const out = {};
  walkObjects(raw, (prefix, obj) => {
    for (const f of TEXT_FIELDS) if (typeof obj[f] === 'string') { out[prefix + f] = obj[f]; delete obj[f]; }
    if (Array.isArray(obj.perks) && obj.perks.every((x) => typeof x === 'string')) { obj.perks.forEach((x, i) => { out[`${prefix}perks.${i}`] = x; }); delete obj.perks; }
  });
  return out;
}

export function buildDB(raw) {
  applyText(raw, raw.lang_en);
  const db = { raw };
  db.counter = raw.elements.counter;
  db.elementList = raw.elements.elements.map((e) => e.id);
  db.elements = Object.fromEntries(raw.elements.elements.map((e) => [e.id, e]));
  db.unitList = raw.units.units;
  db.units = Object.fromEntries(db.unitList.map((u) => [u.id, u]));
  db.tierMult = raw.units.tierMult;
  db.recipeList = raw.recipes.recipes;
  db.recipes = {};
  for (const r of db.recipeList) db.recipes[[r.idA, r.idB].sort().join('|')] = r;
  db.lockedRecipes = raw.recipes.locked;
  db.meta = raw.meta_upgrades;
  db.rules = raw.stage_rules;
  db.stages = raw.stages.stages;
  db.bosses = Object.fromEntries(raw.stages.bosses.map((b) => [b.id, b]));
  db.hardPhase2 = raw.stages.hardPhase2;
  db.bossPhase2 = raw.stages.bossPhase2 || { hard: raw.stages.hardPhase2 };
  db.specials = raw.enemies?.specials || null;
  db.enemyList = raw.enemies?.enemies || [];
  db.enemyDefs = Object.fromEntries(db.enemyList.map((e) => [e.id, e]));
  db.products = Object.fromEntries(raw.products.products.map((p) => [p.id, p]));
  db.productList = raw.products.products;
  db.passDef = raw.products.pass;
  db.offers = raw.offers;
  db.missions = raw.missions;
  db.codex = raw.codex;
  db.skins = raw.skins;
  db.palettes = raw.skins.palettes;
  return db;
}

export async function loadDataWeb(base = 'data/') {
  const raw = {};
  await Promise.all(
    DATA_FILES.map(async (n) => {
      const res = await fetch(`${base}${n}.json`);
      if (!res.ok) throw new Error(`Cannot load ${n}.json (${res.status})`);
      raw[n] = await res.json();
    }),
  );
  return buildDB(raw);
}

// Quan hệ khắc chế: a khắc b khi b nằm ngay sau a trên vòng cycle
export function beats(db, a, b) {
  const c = db.counter.cycle;
  if (c.indexOf(a) < 0 || c.indexOf(b) < 0) return false; // hệ ngoài vòng (Lightning) không khắc / không bị khắc
  return c[(c.indexOf(a) + 1) % c.length] === b;
}
export function counterMult(db, atkEl, defEl) {
  if (beats(db, atkEl, defEl)) return db.counter.beat;
  if (beats(db, defEl, atkEl)) return db.counter.beaten;
  return 1;
}
// Hệ khắc chế hệ e (hệ nên dùng để đánh e)
export function counterOf(db, e) {
  return db.elements[e].beatenBy;
}
