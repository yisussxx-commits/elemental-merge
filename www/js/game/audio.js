// Âm thanh tổng hợp bằng Web Audio API (không có file âm thanh): SFX + nhạc nền arpeggio ngắn.
let ctx = null, master = null, sfxBus = null, musicBus = null;
let enabled = true, musicOn = true, musicTimer = null, musicStep = 0, lastPlay = {};

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.55; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = 0.12; musicBus.connect(master);
  return ctx;
}
export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (c && musicOn && enabled && !musicTimer) startMusic();
}
export function setEnabled(v) { enabled = v; if (!v) stopMusic(); else if (ctx && musicOn) startMusic(); }
export function setMusic(v) { musicOn = v; if (!v) stopMusic(); else if (ctx && enabled) startMusic(); }

function env(g, t, a, d, peak = 1, sustain = 0) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain || 0.0001), t + a + d);
}
function tone(type, f0, f1, dur, vol = 0.5, delay = 0, bus = sfxBus) {
  const c = ensure(); if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  env(g, t, 0.005, dur, vol);
  o.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, vol = 0.3, lp = 4000, hp = 200, delay = 0, bus = sfxBus) {
  const c = ensure(); if (!c) return;
  const t = c.currentTime + delay;
  const n = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(); s.buffer = buf;
  const f1 = c.createBiquadFilter(); f1.type = 'lowpass'; f1.frequency.value = lp;
  const f2 = c.createBiquadFilter(); f2.type = 'highpass'; f2.frequency.value = hp;
  const g = c.createGain(); g.gain.value = vol;
  s.connect(f1); f1.connect(f2); f2.connect(g); g.connect(bus);
  s.start(t);
}
const N = (semi) => 440 * Math.pow(2, (semi - 9) / 12); // semitone so với C4

const SFX = {
  click: () => tone('square', 660, 880, 0.05, 0.25),
  back: () => tone('square', 440, 300, 0.07, 0.25),
  error: () => { tone('sawtooth', 160, 110, 0.18, 0.3); },
  buy: () => { tone('square', N(7), N(7), 0.05, 0.3); tone('square', N(12), N(12), 0.08, 0.3, 0.05); },
  place: () => tone('triangle', 330, 200, 0.08, 0.4),
  sell: () => { tone('square', N(12), N(5), 0.1, 0.3); tone('square', N(5), N(0), 0.12, 0.3, 0.08); },
  coin: () => { tone('square', N(16), N(16), 0.05, 0.25); tone('square', N(21), N(21), 0.12, 0.25, 0.06); },
  merge: () => { tone('square', N(4), N(4), 0.06, 0.3); tone('square', N(9), N(9), 0.06, 0.3, 0.06); tone('square', N(16), N(16), 0.14, 0.3, 0.12); },
  merge4: () => { [0, 4, 7, 12, 16, 19].forEach((s, i) => tone('square', N(s + 5), N(s + 5), 0.12, 0.28, i * 0.06)); noise(0.3, 0.2, 6000, 800, 0.35); },
  hybrid: () => { [0, 7, 12, 19, 24].forEach((s, i) => tone('triangle', N(s + 2), N(s + 2), 0.2, 0.4, i * 0.07)); tone('sawtooth', 110, 440, 0.5, 0.2); },
  fight: () => { tone('sawtooth', 110, 220, 0.2, 0.35); noise(0.15, 0.2, 2500, 300); },
  hit_fire: () => { noise(0.08, 0.28, 2500, 500); tone('sawtooth', 200, 90, 0.07, 0.15); },
  hit_water: () => { tone('sine', 700, 300, 0.09, 0.3); noise(0.05, 0.12, 3000, 800); },
  hit_earth: () => { tone('square', 120, 60, 0.1, 0.4); noise(0.09, 0.3, 900, 100); },
  hit_wind: () => { noise(0.07, 0.22, 6000, 1500); tone('triangle', 900, 1300, 0.05, 0.1); },
  hit_ice: () => { tone('triangle', 1400, 900, 0.07, 0.22); noise(0.05, 0.15, 8000, 3000); },
  hit_lava: () => { noise(0.1, 0.3, 1800, 150); tone('sawtooth', 140, 60, 0.12, 0.25); },
  hit_steam: () => { noise(0.14, 0.2, 5000, 1200); tone('sine', 500, 800, 0.1, 0.12); },
  hit_sand: () => { noise(0.12, 0.3, 3500, 600); tone('square', 180, 110, 0.06, 0.15); },
  hit_firestorm: () => { noise(0.1, 0.3, 3500, 400); tone('sawtooth', 260, 120, 0.09, 0.2); tone('triangle', 900, 1200, 0.06, 0.1); },
  hit_lightning: () => { noise(0.05, 0.3, 7000, 2500); tone('sawtooth', 1500, 300, 0.08, 0.22); tone('square', 90, 60, 0.07, 0.2); },
  hit_plasma: () => { noise(0.1, 0.28, 4500, 600); tone('sawtooth', 600, 180, 0.12, 0.25); tone('sine', 1200, 500, 0.08, 0.15); },
  hit_tesla: () => { tone('square', 1800, 400, 0.09, 0.2); tone('sine', 500, 900, 0.1, 0.2); noise(0.06, 0.2, 6000, 2000); },
  hit_magnet: () => { tone('square', 110, 70, 0.13, 0.4); tone('sawtooth', 700, 250, 0.07, 0.15); noise(0.08, 0.2, 2000, 300); },
  hit_tempest: () => { noise(0.12, 0.3, 6500, 1200); tone('sawtooth', 1300, 200, 0.1, 0.2); tone('triangle', 500, 800, 0.08, 0.15); },
  hit_wood: () => { tone('square', 200, 130, 0.07, 0.3); noise(0.05, 0.15, 2500, 500); },
  hit_boss: () => { tone('square', 90, 45, 0.16, 0.5); noise(0.14, 0.35, 1200, 80); },
  heal: () => { tone('sine', N(12), N(19), 0.18, 0.28); tone('sine', N(19), N(24), 0.16, 0.2, 0.08); },
  stun: () => { tone('square', 300, 200, 0.12, 0.2); tone('square', 200, 300, 0.12, 0.2, 0.12); },
  death: () => { tone('square', 300, 60, 0.22, 0.3); noise(0.18, 0.2, 2000, 200); },
  boss: () => { tone('sawtooth', 70, 40, 0.8, 0.5); noise(0.7, 0.25, 800, 60); tone('square', 140, 70, 0.6, 0.25, 0.15); },
  phase2: () => { tone('sawtooth', 200, 700, 0.5, 0.4); noise(0.5, 0.3, 3000, 300); },
  win: () => { [0, 4, 7, 12].forEach((s, i) => tone('square', N(s + 7), N(s + 7), 0.2, 0.3, i * 0.11)); tone('square', N(19), N(19), 0.5, 0.3, 0.5); },
  lose: () => { [7, 5, 2, -5].forEach((s, i) => tone('triangle', N(s), N(s), 0.3, 0.4, i * 0.2)); },
  unlock: () => { [0, 4, 7, 11, 14, 19].forEach((s, i) => tone('triangle', N(s + 5), N(s + 5), 0.18, 0.3, i * 0.05)); },
  upgrade: () => { [0, 7, 12, 16].forEach((s, i) => tone('square', N(s + 2), N(s + 2), 0.1, 0.3, i * 0.07)); noise(0.2, 0.15, 7000, 2000, 0.25); },
  popup: () => { tone('triangle', N(14), N(14), 0.1, 0.35); tone('triangle', N(19), N(19), 0.16, 0.35, 0.1); },
  buyIap: () => { [0, 4, 7, 12, 7, 12, 16].forEach((s, i) => tone('square', N(s + 7), N(s + 7), 0.1, 0.28, i * 0.06)); },
};

// chống chồng âm quá dày: mỗi tên âm tối thiểu 45ms
export function sfx(name) {
  if (name === 'error') haptic(25); // chơi tắt tiếng vẫn có phản hồi rung
  if (!enabled || !ctx) return;
  const now = performance.now();
  if (lastPlay[name] && now - lastPlay[name] < 45) return;
  lastPlay[name] = now;
  try { SFX[name]?.(); } catch (e) { /* bỏ qua lỗi âm thanh */ }
}

// ---- nhạc nền: arpeggio Am–F–C–G, hai kênh (bass + lead), rất nhẹ ----
const CH = [[-3, 0, 4], [-7, -4, 0], [0, 4, 7], [-5, -1, 2]];
function startMusic() {
  if (musicTimer || !ctx) return;
  musicTimer = setInterval(() => {
    if (!enabled || !musicOn || document.hidden) return;
    const chord = CH[Math.floor(musicStep / 8) % 4];
    const i = musicStep % 8;
    const note = chord[[0, 1, 2, 1, 2, 1, 2, 1][i]] + 12;
    tone('triangle', N(note), N(note), 0.28, 0.5, 0, musicBus);
    if (i % 4 === 0) tone('sine', N(chord[0] - 12), N(chord[0] - 12), 0.5, 0.7, 0, musicBus);
    musicStep++;
  }, 260);
}
function stopMusic() { if (musicTimer) clearInterval(musicTimer); musicTimer = null; }

let hapticsOn = true;
export function setHaptics(v) { hapticsOn = v !== false; }
export function haptic(ms = 15) { if (!hapticsOn) return; try { navigator.vibrate?.(ms); } catch (e) { /* không hỗ trợ */ } }
