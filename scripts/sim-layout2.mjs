// So sánh bố cục cùng ngân sách; chỉ đánh wave CUỐI mỗi ải (khó nhất), quân dựng sẵn.
import { loadDB } from './node-data.mjs';
import { Run } from '../www/js/core/run.js';
import { metaFromMult, mExp } from '../www/js/core/formulas.js';
const db = loadDB();
const L = {
  '4 Wood hàng 1 (320 Xu)': { 0: 'wood', 1: 'wood', 2: 'wood', 3: 'wood' },
  '8 fire_3 (320 Xu, không tank)': Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i, 'fire_3'])),
  '4 Wood hàng 1 + 4 fire_3 hàng 2 (480 Xu)': { 0: 'wood', 1: 'wood', 2: 'wood', 3: 'wood', 4: 'fire_3', 5: 'fire_3', 6: 'fire_3', 7: 'fire_3' },
  '4 Earth_4 hàng 1 (320 Xu, tank khiêu khích)': { 0: 'earth_4', 1: 'earth_4', 2: 'earth_4', 3: 'earth_4' },
  '4 Wood + 4 Lightning_3 hàng 2 (480 Xu)': { 0: 'wood', 1: 'wood', 2: 'wood', 3: 'wood', 4: 'lightning_3', 5: 'lightning_3', 6: 'lightning_3', 7: 'lightning_3' },
};
for (const [name, lay] of Object.entries(L)) {
  const r = {};
  for (const diff of ['easy', 'medium', 'hard']) {
    let w = 0, bw = 0, bn = 0, mid = 0;
    for (let s = 1; s <= 30; s++) {
      const run = new Run(db, { mode: 'stage', stageNo: s, diff, meta: metaFromMult(db, mExp(db, diff, s)), open: 12 });
      for (let k = 0; k < run.totalWaves; k++) run.startNextWave();      // tới wave cuối
      for (const [i, id] of Object.entries(lay)) run.board.place(id, Number(i));
      run.runBattleHeadless();
      const ok = run.phase !== 'lost'; if (ok) w++;
      if (run.totalWaves && [10, 20, 30].includes(s)) { bn++; if (ok) bw++; }
    }
    r[diff] = `${w}/30 (boss ${bw}/${bn})`;
  }
  console.log(name.padEnd(44), JSON.stringify(r));
}
