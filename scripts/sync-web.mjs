// Đồng bộ data/*.json vào www/data (Capacitor chỉ đóng gói thư mục www).
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './node-data.mjs';

const src = path.join(ROOT, 'data'), dst = path.join(ROOT, 'www', 'data');
fs.mkdirSync(dst, { recursive: true });
let n = 0;
for (const f of fs.readdirSync(src)) if (f.endsWith('.json')) { fs.copyFileSync(path.join(src, f), path.join(dst, f)); n++; }
console.log(`sync:web OK — ${n} file data -> www/data`);
