// 잘 피하는 시험용 봇(v0.32): 1초 앞을 내다보고 열일곱 방향 가운데 가장 덜 맞는 쪽으로 움직인다.
// 왜: 게임에 든 봇(src/core/bot.js)은 한 밤에 하트를 9개쯤 잃는데 오너는 같은 단계에서 3개를 잃었다. 그 봇에 난이도를 맞추면
// 오너에게는 쉽다(테스트 #11 "2단계가 오히려 더 쉽게깼다"). 어디로 갈지는 기본 봇이 고르고, 이 파일은 피하기만 바꾼다.
// 쓰는 법: node scripts/step-balance.mjs --sharp. lag 10이 오너의 v0.31 기록(1 · 2단계 클리어, 하트 3개 잃음)에 가장 가까웠다.
import { tideHeight } from '../src/core/tideField.js';

const HARMLESS = new Set(['gnawer', 'owl', 'wisp']);
const LINEAR = new Set(['bat']); // 곧게만 나는 몹
const AHEAD = 1; // 내다보는 시간(초)
const SAMPLES = 10;
const DIRS = Array.from({ length: 16 }, (_, i) => ({ x: Math.cos((i / 16) * Math.PI * 2), y: Math.sin((i / 16) * Math.PI * 2) }));

export function createSharpBot(core, strategy = core.bot.STRATEGIES.balanced, { every = 6, margin = 3, lag = 10 } = {}) {
  const base = core.bot.createBot(strategy);
  const seen = new Map(); // 몹 id → 앞 틱의 자리(빠르기를 잰다)
  let tick = 0;
  let held = { x: 0, y: 0 };
  const plans = []; // 정한 방향은 lag 틱 뒤에 손에 닿는다(사람의 반응 시간)
  let speed = 185;
  let lastP = null;

  function threats(state) {
    const { player } = state;
    const foes = [];
    const put = (id, x, y, r, kind) => {
      const old = seen.get(id);
      const dt = old ? (tick - old.tick) / 60 : 0;
      const vx = dt > 0 && dt < 0.2 ? (x - old.x) / dt : 0;
      const vy = dt > 0 && dt < 0.2 ? (y - old.y) / dt : 0;
      if (Math.abs(x - player.x) < 440 && Math.abs(y - player.y) < 440) {
        const v = Math.min(420, Math.hypot(vx, vy));
        const homing = !LINEAR.has(kind) && (vx * (player.x - x) + vy * (player.y - y)) > 0.7 * v * Math.hypot(player.x - x, player.y - y);
        foes.push({ x, y, vx, vy, v, r: r + 9 + margin, homing });
      }
    };
    for (const e of state.enemies) {
      if (e.dead || HARMLESS.has(e.kind)) continue;
      if (e.kind === 'hopper' && e.phase !== 'sit') continue; // 뛰는 메뚜기는 내려앉을 자리로 본다
      if (e.kind === 'bat' && e.phase === 'wait') continue;
      put(e.id, e.x, e.y, e.radius, e.kind);
    }
    const boss = state.boss && state.boss.state !== 'dead' ? state.boss : null;
    if (boss) put('boss', boss.x, boss.y, boss.radius, 'boss');
    const discs = []; // { x, y, r, from, to }: 그 시간 동안 아픈 원
    for (const h of state.hazards) if (!h.resolved) discs.push({ x: h.x, y: h.y, r: h.r + 7.2 + margin, from: h.dur - h.t - 0.06, to: h.dur - h.t + 0.1, w: 4 });
    for (const f of state.fires || []) discs.push({ x: f.x, y: f.y, r: f.r + 9 + margin, from: f.at - state.t, to: f.until - state.t, w: 3 });
    for (const e of state.enemies) {
      if (e.dead) continue;
      if (e.kind === 'hopper' && (e.phase === 'crouch' || e.phase === 'air')) discs.push({ x: e.tx, y: e.ty, r: e.radius + 9 + margin, from: e.phase === 'crouch' ? 0.3 : 0.05, to: 1.4, w: 3 });
      if (e.kind === 'wisp') {
        const r = (e.ringR || 60) + 9 + margin;
        if (e.phase === 'blinkAim') discs.push({ x: e.tx, y: e.ty, r, from: 0.7, to: 1.7, w: 3 });
        else if (e.phase === 'fuse') discs.push({ x: e.x, y: e.y, r, from: 0, to: 0.9, w: 3 });
      }
    }
    const bands = []; // { x, y, dx, dy, len, w, from, to }: 그 시간 동안 아픈 띠
    const band = (x, y, dx, dy, len, w, from, to) => bands.push({ x, y, dx, dy, len, w: w + 9 + margin + 4, from, to });
    for (const e of state.enemies) {
      if (e.dead) continue;
      if (e.kind === 'biter' && (e.state === 'telegraph' || e.state === 'dash') && e.dirX !== undefined) band(e.x, e.y, e.dirX, e.dirY, Math.hypot(e.aimX - e.x, e.aimY - e.y) + 30, 21, e.state === 'dash' ? 0 : e.timer - 0.1, 1.5);
      if (e.kind === 'boar' && (e.phase === 'aim' || e.phase === 'charge')) band(e.x, e.y, Math.cos(e.angle), Math.sin(e.angle), 400, e.radius + 6, e.phase === 'aim' ? 0.4 : 0, 1.6);
    }
    for (const lane of (state.stepRun && state.stepRun.lanes) || []) {
      const dx = Math.cos(lane.angle);
      const dy = Math.sin(lane.angle);
      band(lane.x - (dx * lane.len) / 2, lane.y - (dy * lane.len) / 2, dx, dy, lane.len, lane.w / 2, Math.max(0, lane.go - state.t), lane.until - state.t);
    }
    if (boss && (boss.state === 'telegraph' || boss.state === 'charge')) band(boss.x, boss.y, boss.dirX, boss.dirY, boss.chargeLength || 600, boss.radius, boss.state === 'charge' ? 0 : Math.max(0, boss.timer - 0.15), 2);
    const mb = state.director && state.director.midboss;
    if (mb && !mb.dead) {
      if ((mb.state === 'rollAim' || mb.state === 'roll') && mb.dirX !== undefined) band(mb.x, mb.y, mb.dirX, mb.dirY, (mb.rollLength || 340) + 30, mb.radius, mb.state === 'roll' ? 0 : 0.35, 2);
      if (mb.state === 'pullAim') { const l = Math.hypot(mb.tx - mb.x, mb.ty - mb.y) || 1; band(mb.x, mb.y, (mb.tx - mb.x) / l, (mb.ty - mb.y) / l, l, 20, 0.3, 2); }
      if (mb.state === 'fanAim' || mb.state === 'fan') for (const spot of mb.targets || []) discs.push({ x: spot.x, y: spot.y, r: 56, from: 0, to: 1.5, w: 0.6 });
    }
    // v0.33 보스 특기(core/bossMoves.js): 띠 · 휜 띠 · 틈이 있는 고리
    const rings = [];
    const moves = state.moves;
    if (moves) {
      for (const lane of moves.lanes) if (lane.run || !lane.on) band(lane.x, lane.y, lane.dx, lane.dy, lane.len, lane.half - 4, Math.max(0, lane.go - state.t - 0.05), lane.end - state.t);
      for (const arc of moves.arcs) {
        for (let i = 0; i <= 10; i++) {
          const a = arc.a0 + (arc.a1 - arc.a0) * (0.5 - 0.5 * Math.cos((Math.PI * i) / 10));
          const at = arc.go - state.t + (i / 10) * arc.run;
          if (at > -0.05) discs.push({ x: arc.px + Math.cos(a) * arc.R, y: arc.py + Math.sin(a) * arc.R, r: arc.half + 9 + margin, from: at - 0.09, to: at + 0.09, w: 4 });
        }
      }
      for (const ring of moves.rings) rings.push({ x: ring.x, y: ring.y, r0: ring.r0, r1: ring.r1, speed: ring.speed, half: ring.band / 2 + 6 + margin, gaps: ring.gaps, gap: ring.gap, go: ring.go - state.t });
    }
    return { foes, discs, bands, rings, shots: (state.enemyShots || []).filter(s => Math.hypot(s.x - player.x, s.y - player.y) < 330) };
  }

  function cost(state, T, dir) {
    const { player } = state;
    let sum = 0;
    const out = new Set();
    for (let k = 1; k <= SAMPLES; k++) {
      const t = (k / SAMPLES) * AHEAD;
      const px = player.x + dir.x * speed * t;
      const py = player.y + dir.y * speed * t;
      const soon = 1.3 - t; // 곧 맞을수록 무겁다
      for (let i = 0; i < T.foes.length; i++) {
        const f = T.foes[i];
        if (out.has(i)) continue;
        let ex;
        let ey;
        if (f.homing) {
          const hx = player.x + dir.x * speed * t * 0.55 - f.x;
          const hy = player.y + dir.y * speed * t * 0.55 - f.y;
          const h = Math.hypot(hx, hy) || 1;
          const go = Math.min(h, f.v * t);
          ex = f.x + (hx / h) * go;
          ey = f.y + (hy / h) * go;
        } else {
          ex = f.x + f.vx * t;
          ey = f.y + f.vy * t;
        }
        const d = Math.hypot(px - ex, py - ey) - f.r;
        if (d < 0) { sum += 3.4 * soon; out.add(i); } else if (d < 34) sum += (1 - d / 34) * 0.14 * soon;
      }
      for (const s of T.shots) {
        const d = Math.hypot(px - s.x - s.vx * t, py - s.y - s.vy * t) - (s.r || 5) - 9 - margin;
        if (d < 0) sum += 2.6 * soon; else if (d < 12) sum += 0.3 * soon;
      }
      for (const c of T.discs) if (t >= c.from && t <= c.to && Math.hypot(px - c.x, py - c.y) < c.r) sum += c.w * soon;
      for (const g of T.rings) {
        const r = g.r0 + g.speed * (t - g.go);
        const d = Math.hypot(px - g.x, py - g.y);
        // 아직 안 왔으면 닿을 때쯤 틈 안에 있으려고 미리 움직인다
        const due = g.go + (d - g.r0) / g.speed;
        if (d > g.r1 || r > d + g.half || due > 1.6) continue;
        const a = Math.atan2(py - g.y, px - g.x);
        const off = Math.min(...g.gaps.map(at => Math.abs(Math.atan2(Math.sin(a - at), Math.cos(a - at))))) - g.gap + 12 / Math.max(40, d);
        if (off > 0) sum += (Math.abs(d - r) < g.half ? 3 * soon : 0) + Math.min(1, (off * d) / 120) * 0.12;
      }
      for (const b of T.bands) {
        if (t < b.from || t > b.to) continue;
        const rx = px - b.x;
        const ry = py - b.y;
        const along = rx * b.dx + ry * b.dy;
        if (along > -20 && along < b.len + 20 && Math.abs(rx * b.dy - ry * b.dx) < b.w) sum += 1.6 * soon;
      }
    }
    // v0.33 갯마을: 물이 들 때와 밀물 동안은 물로 뛰어들지 않는다
    if (state.tide && (state.tide.phase === 'wave' || state.tide.phase === 'high' || (state.tide.phase === 'warn' && state.tide.dur - state.tide.t < 1.5))) {
      const h = tideHeight(player.x + dir.x * 46, player.y + dir.y * 46);
      if (h < 0.95) sum += 1.1 * Math.min(1, (0.95 - h) * 5);
    }
    // 맵 끝으로 몰리지 않게
    const ex = player.x + dir.x * 120;
    const ey = player.y + dir.y * 120;
    if (ex < 40 || ex > 1560 || ey < 40 || ey > 2160) sum += 0.8;
    return sum;
  }

  return {
    strategy,
    memory: base.memory,
    pickCard: state => base.pickCard(state),
    input(state) {
      const { player } = state;
      tick++;
      if (lastP) { const v = Math.hypot(player.x - lastP.x, player.y - lastP.y) * 60; if (v > 120 && v < 330) speed += (v - speed) * 0.05; }
      lastP = { x: player.x, y: player.y };
      const want = base.input(state);
      if (state.phase !== 'playing') return want;
      // 다올 · 도담 봇(strategy.mode)은 원 그리기 · 포탑 자리 잡기를 제 손으로 정하므로 그 방향을 그대로 목표로 삼는다
      let goal = base.memory.errand || strategy.mode ? want : base.memory.goalDir || want;
      // 등대가 꺼져 가면 셋만 모여도 먼저 데려간다(기본 봇은 회복 인원이 찰 때까지 모으다가 4단계에서 등대를 꺼뜨렸다)
      const LH = state.lighthouse;
      const save = !base.memory.errand && LH.hp < LH.maxHp * 0.45 && state.line.length >= 3;
      if (save) { const d = Math.hypot(LH.x - player.x, LH.y - player.y) || 1; goal = { x: (LH.x - player.x) / d, y: (LH.y - player.y) / d }; }
      if (tick % every === 0) { // 사람처럼 0.1초마다만 고쳐 잡는다
        const T = threats(state);
        // 등대를 지키러 가거나 주민을 맡기러 갈 때는 조금 무릅쓴다
        const pull = base.memory.errand ? 1.7 : base.memory.wantBank || save ? 1.1 : 0.7;
        let best = -Infinity;
        let pick = held;
        for (const dir of [goal, ...DIRS, { x: 0, y: 0 }]) {
          const score = (dir.x * goal.x + dir.y * goal.y) * pull + (dir.x * held.x + dir.y * held.y) * 0.12 - cost(state, T, dir);
          if (score > best) { best = score; pick = dir; }
        }
        plans.push({ at: tick + lag, dir: pick });
      }
      while (plans.length && plans[0].at <= tick) held = plans.shift().dir;
      if (tick % 2 === 0) {
        for (const e of state.enemies) seen.set(e.id, { x: e.x, y: e.y, tick });
        if (state.boss) seen.set('boss', { x: state.boss.x, y: state.boss.y, tick });
        if (tick % 600 === 0) for (const [id, s] of seen) if (tick - s.tick > 60) seen.delete(id);
      }
      return held;
    },
  };
}
