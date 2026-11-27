// Công cụ một lần: trích chuỗi giao diện tiếng Việt trong www/js/game/*.js (extract) rồi thay bằng t('khóa', {tham_số}) (apply).
//   node scripts/i18n-tool.mjs extract <out.json>
//   node scripts/i18n-tool.mjs apply <trans.json> <lang_out.json>
// Cần `acorn` (npm i acorn) — đặt NODE_PATH trỏ tới thư mục chứa node_modules có acorn.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(process.env.ACORN_DIR ? path.join(process.env.ACORN_DIR, 'x.js') : import.meta.url);
const acorn = require('acorn');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILES = fs.readdirSync(path.join(ROOT, 'www/js/game')).filter((f) => f.endsWith('.js')).map((f) => `www/js/game/${f}`);
const VI = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđĐ]|\bXu\b|\bTC\b/i;
const DIAC = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const VI_STRICT = { test: (s) => DIAC.test(s) || /\bXu\b|\bTC\b/.test(s) };

function walk(node, parent, cb) {
  cb(node, parent);
  for (const k of Object.keys(node)) {
    const v = node[k];
    if (v && typeof v === 'object') {
      if (Array.isArray(v)) v.forEach((c) => c && typeof c.type === 'string' && walk(c, node, cb));
      else if (typeof v.type === 'string') walk(v, node, cb);
    }
  }
}

function collect(src) {
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
  const out = [];
  walk(ast, null, (n, p) => {
    if (n.type === 'Literal' && typeof n.value === 'string' && VI_STRICT.test(n.value)) {
      if (p && p.type === 'Property' && p.key === n) return;
      if (p && (p.type === 'ImportDeclaration' || p.type === 'ExportNamedDeclaration' || p.type === 'ExportAllDeclaration')) return;
      out.push(n);
    } else if (n.type === 'TemplateLiteral') {
      const hasVi = n.quasis.some((q) => VI_STRICT.test(q.value.cooked));
      if (hasVi) out.push(n);
    }
  });
  return { ast, nodes: out };
}

function exprName(e) {
  if (e.type === 'Identifier') return e.name;
  if (e.type === 'MemberExpression' && !e.computed && e.property.type === 'Identifier') return e.property.name;
  if (e.type === 'CallExpression') { const c = e.callee; if (c.type === 'Identifier') return c.name; if (c.type === 'MemberExpression' && c.property.type === 'Identifier') return c.property.name; }
  return null;
}

// Dựng lại đoạn mã [start,end) với mọi nút ứng viên con được thay bằng lời gọi t(); cb(node, info) trả mã thay thế
function render(src, start, end, nodes, makeCall) {
  const inside = nodes.filter((n) => n.start >= start && n.end <= end);
  const top = inside.filter((n) => !inside.some((o) => o !== n && o.start <= n.start && o.end >= n.end && (o.start < n.start || o.end > n.end)));
  top.sort((a, b) => a.start - b.start);
  let res = '', pos = start;
  for (const n of top) {
    res += src.slice(pos, n.start) + makeCall(n);
    pos = n.end;
  }
  return res + src.slice(pos, end);
}

function describe(src, n, nodes) {
  if (n.type === 'Literal') return { vi: n.value, params: [] };
  let vi = '';
  const params = [];
  const used = new Set();
  n.quasis.forEach((q, i) => {
    vi += q.value.cooked;
    const e = n.expressions[i];
    if (!e) return;
    let name = exprName(e) || `p${i}`;
    let k = name, c = 2;
    while (used.has(k)) k = `${name}${c++}`;
    used.add(k);
    // biểu thức có thể chứa ứng viên con => dựng lại mã đã thay
    const code = render(src, e.start, e.end, nodes.filter((x) => x !== n), (m) => `\u0000${m.start}\u0000`);
    params.push({ name: k, expr: code });
    vi += `{${k}}`;
  });
  return { vi, params };
}

const mode = process.argv[2];
if (mode === 'extract') {
  const items = [];
  const seen = new Map();
  for (const f of FILES) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const { nodes } = collect(src);
    for (const n of nodes) {
      const d = describe(src, n, nodes);
      const ctx = src.split('\n')[n.loc.start.line - 1].trim().slice(0, 150);
      const key = d.vi;
      if (seen.has(key)) { seen.get(key).files.add(path.basename(f)); continue; }
      const it = { id: `s${String(items.length + 1).padStart(3, '0')}`, file: path.basename(f), files: new Set([path.basename(f)]), vi: d.vi, params: d.params.map((p) => p.name), ctx };
      seen.set(key, it); items.push(it);
    }
  }
  fs.writeFileSync(process.argv[3], JSON.stringify(items.map((i) => ({ ...i, files: [...i.files] })), null, 1));
  console.log(`${items.length} chuỗi duy nhất`);
} else if (mode === 'apply') {
  const trans = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')); // [{id,vi,en,key}]
  const byVi = new Map(trans.map((t) => [t.vi, t]));
  const lang = {};
  for (const t of trans) lang[t.key] = t.en;
  for (const f of FILES) {
    let src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    let guard = 0;
    for (;;) {
      const { nodes } = collect(src);
      if (!nodes.length || guard++ > 20) break;
      // chỉ thay các nút trong cùng (không chứa ứng viên khác) rồi phân tích lại
      const leaf = nodes.filter((n) => !nodes.some((o) => o !== n && o.start >= n.start && o.end <= n.end));
      leaf.sort((a, b) => b.start - a.start);
      for (const n of leaf) {
        const d = describe(src, n, []);
        const t = byVi.get(d.vi);
        if (!t) { console.error(`THIẾU bản dịch: ${f}: ${JSON.stringify(d.vi)}`); continue; }
        const call = d.params.length
          ? `t('${t.key}', { ${d.params.map((p) => (p.expr === p.name ? p.name : `${p.name}: ${p.expr}`)).join(', ')} })`
          : `t('${t.key}')`;
        src = src.slice(0, n.start) + call + src.slice(n.end);
      }
    }
    if (!/import \{[^}]*\bt\b[^}]*\} from '\.\/i18n\.js'/.test(src) && /\bt\('/.test(src)) {
      // chèn import t sau dòng import cuối
      const lines = src.split('\n');
      let last = -1;
      lines.forEach((l, i) => { if (/^import /.test(l)) last = i; });
      lines.splice(last + 1, 0, "import { t } from './i18n.js';");
      src = lines.join('\n');
    }
    fs.writeFileSync(path.join(ROOT, f), src);
  }
  fs.writeFileSync(process.argv[4], JSON.stringify(lang, null, 2) + '\n');
  console.log(`đã ghi ${Object.keys(lang).length} khóa`);
}
