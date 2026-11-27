// Icon pixel art nhỏ (vẽ bằng bản đồ ký tự) -> dataURL; dùng thay emoji để hiển thị giống nhau trên mọi máy.
const P = {
  '.': null, k: '#14122a', w: '#ffffff',
  r: '#ff4d2e', o: '#ff8a1f', y: '#ffd23f', Y: '#fff2a0',
  b: '#2a76ee', B: '#6fd6ff', n: '#1238a8',
  e: '#9b6a35', E: '#d9ab6a', d: '#5a3a1f',
  g: '#1dbea6', G: '#8affe0', t: '#0f6a5c',
  p: '#a58aff', P: '#e4dcff', m: '#6a4ad0',
  s: '#9aa3c0', S: '#d6dcf0', z: '#5a6288',
  l: '#ff7aa8', L: '#ffc0d6', c: '#7cff7c',
};
const MAPS = {
  fire: ['....r.....', '...rr.....', '...rro....', '..rrooo...', '.rrooyo.r.', '.rooyyoor.', 'rrooyYyoor', 'rooyYYyoor', '.rooyyyor.', '..rroooor.', '...rrrrr..'],
  water: ['....B.....', '...BB.....', '...BbB....', '..BbbbB...', '..BbwbbB..', '.BbwbbbbB.', '.bbwbbbbn.', '.bbbbbbnn.', '..bbbbbn..', '...nnnn...'],
  earth: ['..........', '...EEEE...', '..EEEeEE..', '.EEEeeeEE.', '.EEeeeeed.', 'EEeeeeedd.', 'EeeeeeedddE', '.eeeeedddd', '..eedddd..', '...dddd...'],
  wind: ['..GGGGG...', '.GggggtG..', '.G....gt..', '......gt..', '.GGGGGgt..', 'GggggggG..', '.........G', '..GGGG..Gt', '.Gggggg.Gt', '..tttttGt.', '...ttttt..'],
  lightning: ['.....ppp..', '....pPPp..', '...pPPp...', '..pPPp....', '.pPPPPPpp.', '.pppPPpp..', '....pPp...', '...pPp....', '...pp.....', '..p.......'],
  gold: ['..kkkk..', '.kyyYyk.', 'kyYyyyok', 'kyyoyyok', 'kyyoyyok', 'kyyyyook', '.kyooyk.', '..kkkk..'],
  xu: ['..kkkk..', '.kssSsk.', 'kSsSsszk', 'ksszszzk', 'ksszszzk', 'kszzzzzk', '.kzzzzk.', '..kkkk..'],
  gem: ['..kkkk..', '.kBBwBk.', 'kBBwBbnk', 'kBwBbbnk', '.kBbbnk.', '..kbbk..', '...kk...'],
  ess: ['...pp...', '..pPpp..', '.pPPpmp.', '.pPpmmp.', '.ppmmmp.', '..pmmp..', '...mm...'],
  lock: ['..kkkk..', '.ks..sk.', '.ks..sk.', 'kkkkkkkk', 'kSSSSSSk', 'kSSkkSSk', 'kSSkkSSk', 'kkkkkkkk'],
  star: ['....yy....', '....yy....', '..yyYYyy..', 'yyyYYYYyyy', '.yyYYYYyy.', '..yyyyyy..', '..yyy.yyy.', '.yy.....yy'],
  crown: ['..y..y..y.', '..yy.yy.yy', '.yyyyyyyyy', '.yoyyyyyoy', '.yyyoyoyyy', '.kkkkkkkkk'],
  pig: ['.l....l...', 'lLl..lLl..', 'lllllllll.', 'lkllllllkl', 'llllllLLLl', 'lllllLkLkl', '.lllllLLLl', '..ll..ll..'],
  heart: ['.rr..rr.', 'rrrrrrrr', 'rrrrrrrr', '.rrrrrr.', '..rrrr..', '...rr...'],
  swords: ['y.....y', '.y...y.', '..y.y..', '...y...', '..y.y..', '.k...k.', 'k.....k'],
  check: ['.......c', '......cc', 'c....cc.', 'cc..cc..', '.cccc...', '..cc....'],
  ticket: ['kkkkkkkkk', 'kyyyykyyk', 'kyYYykyyk', 'kyyyykyyk', 'kkkkkkkkk'],
  cell: ['kkkkkkkk', 'kppppppk', 'kpPPPPpk', 'kpP..Ppk', 'kpP..Ppk', 'kpPPPPpk', 'kppppppk', 'kkkkkkkk'],
};

const cache = {};
export function iconURL(name, scale = 3) {
  const key = `${name}@${scale}`;
  if (cache[key]) return cache[key];
  const m = MAPS[name];
  if (!m) return '';
  const w = Math.max(...m.map((r) => r.length)), h = m.length;
  const c = document.createElement('canvas');
  c.width = w * scale; c.height = h * scale;
  const x = c.getContext('2d');
  m.forEach((row, j) => [...row].forEach((ch, i) => {
    const col = P[ch];
    if (!col) return;
    x.fillStyle = col; x.fillRect(i * scale, j * scale, scale, scale);
  }));
  cache[key] = c.toDataURL();
  return cache[key];
}
export function icon(name, size = 24, cls = '') {
  const img = document.createElement('img');
  img.src = iconURL(name);
  img.className = `ic ${cls}`;
  img.style.width = `${size}px`; img.style.height = `${size}px`;
  img.alt = '';
  img.draggable = false;
  return img;
}
export const ELEMENT_ICON = (el, size = 22) => icon(el, size);
