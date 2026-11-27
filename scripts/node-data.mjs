// Nạp data/*.json trong Node (dùng cho sim và các script).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDB, DATA_FILES } from '../www/js/core/data.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function loadDB(dir = path.join(ROOT, 'data')) {
  const raw = {};
  for (const n of DATA_FILES) raw[n] = JSON.parse(fs.readFileSync(path.join(dir, `${n}.json`), 'utf8'));
  return buildDB(raw);
}
