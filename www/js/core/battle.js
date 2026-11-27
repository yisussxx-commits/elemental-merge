// Lõi chiến đấu tất định: bước cố định 1/30s, không dùng RNG (mọi lựa chọn đều theo quy tắc).
// Dùng chung cho game (render) và mô phỏng headless (Node).
import { counterMult } from './data.js';

export const DT = 1 / 30;

export class Battle {
  /** specs: [{side:0|1,col,depth,defId,name,elements,main,skill,tier,hp,atk,as,lv,boss?,mini?,ability?,hard?}] */
  constructor(db, specs, opts = {}) {
    this.db = db;
    this.caps = db.rules.caps;
    this.t = 0;
    this.dt = DT;
    this.units = [];
    this.pools = [];
    this.events = [];
    this.emit = opts.emit !== false;
    this.maxTime = opts.maxTime ?? db.rules.battle.waveSeconds;
    this.sk = db.rules.skills || {};
    this.healCoef = this.sk.waterHealCoef ?? 1.5;
    this.healEvery = this.sk.waterHealEvery ?? 3;
    this.over = false;
    this.winner = null; // 0 = người chơi, 1 = địch
    this.seq = 1;
    this.sp = db.specials || {};
    for (const s of specs) this.units.push(this.makeUnit(s));
    this.startWarders();
  }

  /** Aegis Warder: đầu wave che chắn cho chính nó và 1 đồng minh liền kề (25% máu tối đa của người nhận) */
  startWarders() {
    const pct = this.sp.wardShield ?? 0.25;
    for (const u of this.units) {
      if (u.special !== 'warder') continue;
      const ally = this.adjacent(u).sort((a, b) => b.maxHp - a.maxHp || a.uid - b.uid)[0];
      for (const r of ally ? [u, ally] : [u]) {
        r.shield += r.maxHp * pct;
        this.push({ type: 'shieldUp', uid: r.uid, special: true });
      }
    }
  }

  makeUnit(s) {
    const lv = s.lv || {};
    const L = (e) => lv[e] || 0;
    const earthDr = L('earth') >= 10 ? 0.15 : L('earth') >= 7 ? 0.1 : 0;
    const u = {
      uid: this.seq++, side: s.side, col: s.col, depth: s.depth, defId: s.defId, name: s.name,
      elements: s.elements, main: s.main, skill: s.skill, tier: s.tier,
      hp: s.hp, maxHp: s.hp, atk: s.atk, as: s.as, lv,
      boss: !!s.boss, mini: !!s.mini, ability: s.ability || null, hard: !!s.hard,
      alive: true, cd: 0.25 + (this.seq % 5) * 0.06, atkCount: 0, abilityT: 0, p2: false,
      special: s.special || null, enraged: false, poison: null, healRed: null, lastTgt: null, exploded: false,
      burn: null, slow: null, stunUntil: 0, stunImm: 0, shield: 0, healT: 3, hw: 0, healAcc: 0,
      dotAcc: 0, dotEmitT: 0, flash: 0, atkAnim: 0, dealt: 0,
      // cờ kỹ năng tính từ cấp meta (mốc 3/7/10)
      dr: Math.min(this.caps.dmgReduction, earthDr),
      asBonus: L('wind') >= 7 ? 1.1 : 1,
      burnSec: L('fire') >= 3 ? 4 : 3,
      spreadBurn: L('fire') >= 7, burnBonus: L('fire') >= 10,
      splash: L('wind') >= 3 ? 0.4 : 0.3, pierce: L('wind') >= 10,
      stunEvery: L('earth') >= 3 ? 3 : 4,
      healTargets: L('water') >= 3 ? 2 : 1, healMult: L('water') >= 7 ? 1.25 : 1, overshield: L('water') >= 10,
      slowPct: L('water') >= 10 ? 0.4 : L('water') >= 7 ? 0.35 : 0.3,
      // Lightning: Static cộng dồn khi đánh liên tiếp 1 mục tiêu (tối đa 5 tầng), cung nảy theo mốc cấp 7/10
      staticPer: L('lightning') >= 3 ? 0.1 : 0.08, arcEvery: L('lightning') >= 10 ? 3 : L('lightning') >= 7 ? 5 : 0,
      statics: { tgt: 0, n: 0 }, ramp: 0, p2cfg: s.p2cfg || null,
    };
    return u;
  }

  alive(side) { return this.units.filter((u) => u.alive && u.side === side); }
  push(e) { if (this.emit) this.events.push(e); }

  isTaunt(e) { return e.skill === 'earth' || e.skill === 'magnet'; }
  // ---------- chọn mục tiêu: khiêu khích > hàng gần nhất > máu thấp nhất ----------
  pickTarget(u) {
    if (u.special === 'striker') {
      const foes = this.units.filter((e) => e.alive && e.side !== u.side);
      if (foes.length && !foes.some((e) => this.isTaunt(e))) {
        const back = foes.filter((e) => e.depth >= 1);
        if (back.length) return back.reduce((b, e) => (e.hp < b.hp || (e.hp === b.hp && e.uid < b.uid) ? e : b));
      }
    }
    let best = null, bestKey = null;
    for (const e of this.units) {
      if (!e.alive || e.side === u.side) continue;
      const taunt = this.isTaunt(e) ? 0 : 1;
      const key = taunt * 1000 + e.depth * 100 + e.hp / e.maxHp;
      if (bestKey === null || key < bestKey || (key === bestKey && e.hp < best.hp)) { best = e; bestKey = key; }
    }
    return best;
  }
  adjacent(t) {
    const out = [];
    for (const e of this.units) {
      if (!e.alive || e.side !== t.side || e === t) continue;
      const dc = Math.abs(e.col - t.col), dd = Math.abs(e.depth - t.depth);
      if (dc + dd === 1) out.push(e);
    }
    return out;
  }
  lowestHp(list) { let b = null; for (const e of list) if (!b || e.hp < b.hp) b = e; return b; }
  effAS(u) {
    let a = u.as * u.asBonus * (1 + u.ramp * 0.05);
    if (u.slow) a *= 1 - u.slow.pct;
    return Math.min(this.caps.attackSpeedMax, Math.max(0.1, a));
  }

  // ---------- sát thương ----------
  hit(src, tgt, mult, opts = {}) {
    if (!tgt.alive) return 0;
    const cm = counterMult(this.db, src.main, tgt.main);
    let dmg = src.atk * mult * cm;
    if (tgt.burn && tgt.burn.bonus && tgt.burn.until > this.t) dmg *= 1.1;
    dmg *= 1 - tgt.dr;
    const pre = dmg;
    if (tgt.shield > 0) { const a = Math.min(tgt.shield, dmg); tgt.shield -= a; dmg -= a; }
    tgt.hp -= dmg;
    tgt.flash = 0.1;
    src.dealt += pre;
    this.push({ type: 'hit', src: src.uid, tgt: tgt.uid, dmg: pre, cm, side: tgt.side });
    if (tgt.skill === 'wood' && !opts.noReflect && src.alive) this.trueDmg(src, pre * 0.15, true);
    if (tgt.hp <= 0) this.kill(tgt);
    return pre;
  }
  trueDmg(tgt, amount, silent, kind) {
    if (!tgt.alive || amount <= 0) return;
    if (tgt.shield > 0) { const a = Math.min(tgt.shield, amount); tgt.shield -= a; amount -= a; }
    tgt.hp -= amount;
    if (!silent) {
      tgt.dotAcc += amount;
      if (this.t - tgt.dotEmitT >= 0.5) { this.push({ type: 'dot', tgt: tgt.uid, dmg: tgt.dotAcc, side: tgt.side, kind }); tgt.dotAcc = 0; tgt.dotEmitT = this.t; }
    }
    if (tgt.hp <= 0) this.kill(tgt);
  }
  kill(u) {
    if (!u.alive) return;
    u.alive = false;
    this.push({ type: 'death', uid: u.uid, side: u.side, col: u.col, depth: u.depth });
    if (u.special === 'imp' && !u.exploded) this.explode(u);
    if (u.burn && u.burn.spread && u.burn.until > this.t) {
      const t = this.lowestHp(this.adjacent(u));
      if (t) this.applyBurn(t, u.burn.dps, Math.max(1, u.burn.until - this.t), true, u.burn.bonus);
    }
  }
  /** Volatile Imp: nổ khi chết — mục tiêu cuối nhận 200% ATK, quân liền kề mục tiêu nhận 100% ATK */
  explode(u) {
    u.exploded = true;
    const tgt = u.lastTgt && u.lastTgt.alive ? u.lastTgt : this.pickTarget(u);
    if (!tgt) return;
    this.push({ type: 'explode', uid: u.uid, tgt: tgt.uid, side: tgt.side });
    const adj = this.adjacent(tgt);
    this.hit(u, tgt, this.sp.impCenter ?? 2, { noReflect: true });
    for (const e of adj) this.hit(u, e, this.sp.impAdjacent ?? 1, { noReflect: true });
  }
  applyPoison(tgt, dps, dur) {
    if (!tgt.alive) return;
    const p = tgt.poison;
    if (!p || p.until <= this.t || dps >= p.dps * 0.999) tgt.poison = { dps, until: this.t + dur };
    this.push({ type: 'status', tgt: tgt.uid, kind: 'poison' });
  }
  applyHealReduction(tgt, pct, dur) {
    if (!tgt.alive) return;
    pct = Math.min(pct, this.caps.healReduction ?? 0.4);
    if (!tgt.healRed || tgt.healRed.until <= this.t || pct >= tgt.healRed.pct) tgt.healRed = { pct, until: this.t + dur };
  }
  applyBurn(tgt, dps, dur, spread, bonus) {
    if (!tgt.alive) return;
    const b = tgt.burn;
    if (!b || b.until <= this.t || dps > b.dps * 1.001) tgt.burn = { dps, until: this.t + dur, spread, bonus };
    else if (dps >= b.dps * 0.999) { b.until = Math.max(b.until, this.t + dur); b.spread = b.spread || spread; b.bonus = b.bonus || bonus; }
  }
  applyStun(tgt, dur, kind = 'stun') {
    if (!tgt.alive || tgt.boss || this.t < tgt.stunImm || this.t < tgt.stunUntil) return;
    tgt.stunUntil = this.t + dur;
    tgt.ramp = 0;
    tgt.stunImm = this.t + dur + this.caps.stunImmuneSec;
    this.push({ type: 'status', tgt: tgt.uid, kind });
  }
  applySlow(tgt, pct, dur) {
    if (!tgt.alive) return;
    pct = Math.min(pct, tgt.boss ? this.caps.bossSlow : this.caps.slow);
    if (!tgt.slow || tgt.slow.until <= this.t || pct >= tgt.slow.pct) tgt.slow = { pct, until: this.t + dur };
  }
  heal(u, amount) {
    if (!u.alive || amount <= 0) return 0;
    if (u.healRed && u.healRed.until > this.t) amount *= 1 - u.healRed.pct;
    if (this.t - u.hw >= 1) { u.hw = this.t; u.healAcc = 0; }
    const cap = this.caps.healPctPerSec * u.maxHp;
    const a = Math.min(amount, Math.max(0, cap - u.healAcc));
    if (a <= 0) return 0;
    u.healAcc += a;
    const room = u.maxHp - u.hp;
    const real = Math.min(room, a);
    u.hp += real;
    return real;
  }

  // ---------- đòn đánh theo kỹ năng ----------
  attack(u) {
    const tgt = this.pickTarget(u);
    if (!tgt) return;
    u.atkCount++;
    u.atkAnim = 0.28;
    this.push({ type: 'attack', src: u.uid, tgt: tgt.uid, side: u.side, el: u.main, special: u.special, skill: u.skill });
    u.lastTgt = tgt;
    if (u.special) {
      this.hit(u, tgt, 1);
      if (u.special === 'hexer') {
        this.applySlow(tgt, this.sp.slowPct ?? 0.25, this.sp.slowSec ?? 3);
        this.push({ type: 'status', tgt: tgt.uid, kind: 'slow' });
      } else if (u.special === 'spitter') {
        this.applyPoison(tgt, (this.sp.poisonAtk ?? 0.25) * u.atk, this.sp.poisonSec ?? 4);
        this.applyHealReduction(tgt, this.sp.healReduce ?? 0.25, this.sp.healReduceSec ?? 4);
      }
      return;
    }
    switch (u.skill) {
      case 'fire':
        this.hit(u, tgt, 1);
        this.applyBurn(tgt, 0.3 * u.atk, u.burnSec, u.spreadBurn, u.burnBonus);
        break;
      case 'water':
        this.hit(u, tgt, 1);
        break;
      case 'earth':
        this.hit(u, tgt, 1);
        if (u.atkCount % u.stunEvery === 0) this.applyStun(tgt, 0.5);
        break;
      case 'wind': {
        this.hit(u, tgt, 1);
        if (u.pierce && u.atkCount % 6 === 0) {
          for (const e of this.units) if (e.alive && e.side === tgt.side && e !== tgt && e.depth === tgt.depth) this.hit(u, e, 1);
        } else {
          const adj = this.lowestHp(this.adjacent(tgt));
          if (adj) this.hit(u, adj, u.splash);
        }
        break;
      }
      case 'wood':
        this.hit(u, tgt, 1);
        break;
      case 'ice':
        this.hit(u, tgt, 1);
        this.applySlow(tgt, u.slowPct, 2);
        if (u.atkCount % 3 === 0) this.applyStun(tgt, 1, 'freeze');
        break;
      case 'lava': {
        this.hit(u, tgt, 1);
        const dur = u.burnSec; // Lửa cấp 3: vũng kéo dài hơn
        const ex = this.pools.find((p) => p.side === u.side && p.col === tgt.col && p.depth === tgt.depth);
        if (ex) { ex.until = this.t + dur; ex.dps = Math.max(ex.dps, 0.4 * u.atk); }
        else this.pools.push({ side: u.side, col: tgt.col, depth: tgt.depth, until: this.t + dur, dps: 0.4 * u.atk });
        this.push({ type: 'pool', side: tgt.side, col: tgt.col, depth: tgt.depth });
        break;
      }
      case 'steam': {
        this.hit(u, tgt, 1);
        this.applyBurn(tgt, 0.2 * u.atk, 3, false, false);
        if (u.atkCount % 3 === 0) {
          for (const e of this.adjacent(tgt)) this.hit(u, e, 0.6);
          this.push({ type: 'steamBurst', tgt: tgt.uid });
        }
        break;
      }
      case 'sand': {
        this.hit(u, tgt, 1);
        const adj = this.lowestHp(this.adjacent(tgt));
        if (adj) this.hit(u, adj, 0.4);
        if (u.atkCount % 4 === 0) this.applyStun(tgt, 0.5);
        break;
      }
      case 'firestorm': {
        this.hit(u, tgt, 1);
        this.applyBurn(tgt, 0.3 * u.atk, u.burnSec, u.spreadBurn, u.burnBonus);
        const others = this.units.filter((e) => e.alive && e.side === tgt.side && e !== tgt);
        const j = this.lowestHp(others);
        if (j) { this.hit(u, j, 0.5); this.applyBurn(j, 0.3 * u.atk, u.burnSec, u.spreadBurn, u.burnBonus); }
        break;
      }
      case 'lightning': {
        const st = u.statics, n = st.tgt === tgt.uid ? st.n : 0;
        this.hit(u, tgt, 1 + Math.min(5, n) * u.staticPer);
        st.tgt = tgt.uid; st.n = n + 1;
        if (u.arcEvery && u.atkCount % u.arcEvery === 0) this.arc(u, tgt, 0.6);
        break;
      }
      case 'plasma': {
        this.hit(u, tgt, 1);
        if (u.atkCount % 3 === 0) {
          const adj = this.adjacent(tgt);
          this.hit(u, tgt, 0.6);
          for (const e of adj) this.hit(u, e, 0.5);
          this.push({ type: 'blast', tgt: tgt.uid, side: tgt.side });
        }
        break;
      }
      case 'tesla':
        this.hit(u, tgt, 1);
        this.arc(u, tgt, 0.4);
        break;
      case 'magnet': {
        this.hit(u, tgt, 1);
        if (u.atkCount % 4 === 0) {
          for (const e of this.units) if (e.alive && e.side === tgt.side && e !== tgt && e.depth === tgt.depth) this.hit(u, e, 0.35);
          this.push({ type: 'shockRow', tgt: tgt.uid, side: tgt.side });
        }
        break;
      }
      case 'tempest':
        this.hit(u, tgt, 1);
        u.ramp = Math.min(8, u.ramp + 1);
        break;
      default:
        this.hit(u, tgt, 1);
    }
  }
  /** Cung điện: nảy sang kẻ địch máu thấp nhất khác mục tiêu (tất định) */
  arc(u, tgt, mult) {
    const others = this.units.filter((e) => e.alive && e.side === tgt.side && e !== tgt);
    const j = this.lowestHp(others);
    if (!j) return;
    this.push({ type: 'arc', src: u.uid, tgt: j.uid, from: tgt.uid, side: j.side });
    this.hit(u, j, mult);
  }

  waterHeal(u) {
    const allies = this.units.filter((e) => e.alive && e.side === u.side).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    const n = Math.min(u.healTargets, allies.length);
    for (let i = 0; i < n; i++) {
      const a = allies[i];
      const amount = (u.skill === 'tesla' ? 1.0 : this.healCoef) * u.atk * u.healMult;
      const real = this.heal(a, amount);
      if (u.overshield && amount > real) a.shield = Math.min(a.maxHp * 0.1, a.shield + (amount - real));
      if (real > 0 || (u.overshield && amount > real)) this.push({ type: 'heal', tgt: a.uid, amt: real, side: a.side });
    }
  }

  bossTick(u) {
    const ab = u.ability;
    const pc = u.p2cfg;
    if (pc && !u.p2 && u.hp <= u.maxHp * pc.hpPct) {
      u.p2 = true;
      u.atk *= pc.atkMult;
      this.push({ type: 'phase2', uid: u.uid });
    }
    if (!ab) return;
    u.abilityT += this.dt;
    const interval = ab.intervalSec * (u.p2 && pc ? pc.abilitySpeed : 1);
    if (u.abilityT < interval) return;
    u.abilityT -= interval;
    if (ab.type === 'aura_burn') {
      for (const e of this.units) if (e.alive && e.side !== u.side) this.applyBurn(e, ab.burnPctAtk * u.atk, ab.burnSec, false, false);
      this.push({ type: 'aura', uid: u.uid });
    } else if (ab.type === 'shield') {
      u.shield = ab.shieldPct * u.maxHp;
      this.push({ type: 'shieldUp', uid: u.uid });
    } else if (ab.type === 'rotate') {
      const c = ab.cycle;
      u.main = c[(c.indexOf(u.main) + 1) % c.length];
      this.push({ type: 'rotate', uid: u.uid, el: u.main });
    }
  }

  // ---------- 1 bước 1/30 giây ----------
  step() {
    if (this.over) return;
    const dt = this.dt;
    this.t += dt;
    const live = this.units.filter((u) => u.alive);
    for (const u of live) {
      if (!u.alive) continue;
      if (u.flash > 0) u.flash -= dt;
      if (u.atkAnim > 0) u.atkAnim -= dt;
      if (u.burn) {
        if (u.burn.until <= this.t) u.burn = null;
        else this.trueDmg(u, u.burn.dps * dt);
      }
      if (u.poison) {
        if (u.poison.until <= this.t) u.poison = null;
        else this.trueDmg(u, u.poison.dps * dt, false, 'poison');
      }
      if (!u.alive) continue;
      if (u.healRed && u.healRed.until <= this.t) u.healRed = null;
      if (u.special === 'brute' && !u.enraged && u.hp <= u.maxHp * (this.sp.bruteHpPct ?? 0.4)) {
        u.enraged = true; u.atk *= this.sp.bruteAtk ?? 1.25; u.as *= this.sp.bruteAs ?? 1.35;
        this.push({ type: 'enrage', uid: u.uid });
      }
      if (u.slow && u.slow.until <= this.t) u.slow = null;
      if (u.skill === 'wood') {
        const real = this.heal(u, 0.03 * u.maxHp * dt * u.healMult);
        if (u.overshield && u.hp >= u.maxHp) u.shield = Math.min(u.maxHp * 0.1, u.shield + 0.03 * u.maxHp * dt);
        void real;
      }
      if (u.skill === 'water' || u.skill === 'tesla') {
        u.healT -= dt;
        if (u.healT <= 0) { u.healT += this.healEvery; this.waterHeal(u); }
      }
      if (u.boss) this.bossTick(u);
    }
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i];
      if (p.until <= this.t) { this.pools.splice(i, 1); continue; }
      for (const e of this.units) if (e.alive && e.side !== p.side && e.col === p.col && e.depth === p.depth) this.trueDmg(e, p.dps * dt);
    }
    for (const u of live) {
      if (!u.alive || this.t < u.stunUntil) continue;
      u.cd -= dt;
      if (u.cd <= 0) {
        if (this.units.some((e) => e.alive && e.side !== u.side)) {
          this.attack(u);
          u.cd = 1 / this.effAS(u);
        } else u.cd = 0;
      }
    }
    const pa = this.alive(0).length, ea = this.alive(1).length;
    if (ea === 0) { this.over = true; this.winner = 0; }
    else if (pa === 0) { this.over = true; this.winner = 1; }
    else if (this.t >= this.maxTime) { this.over = true; this.winner = 1; this.timeout = true; }
  }
}
