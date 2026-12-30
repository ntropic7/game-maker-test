// 잘 피하는 시험용 봇(v0.32): 1초 앞을 내다보고 열일곱 방향 가운데 가장 덜 맞는 쪽으로 움직인다.
// 왜: 게임에 든 봇(src/core/bot.js)은 한 밤에 하트를 9개쯤 잃는데 오너는 같은 단계에서 3개를 잃었다. 그 봇에 난이도를 맞추면
// 오너에게는 쉽다(테스트 #11 "2단계가 오히려 더 쉽게깼다"). 어디로 갈지는 기본 봇이 고르고, 이 파일은 피하기만 바꾼다.
// 쓰는 법: node scripts/step-balance.mjs --sharp. lag 15가 오너의 v0.31 기록(1 · 2단계 클리어, 2단계에서 하트 3개 잃음)에 가장 가깝다:
// v0.34 갯마을에서 배에 탄 동안(sea)은 배의 미끄러짐까지 셈해 내다본다. 빠를 때 작은 벌레는 위험이 아니라 들이받을 것이고, 해파리와 뭍을 피한다.
// v0.31 규칙에서 10틱 0.5개 · 15틱 2.4개 · 20틱 4.5개(2026-12-27, 두 단계 네 판씩). v0.32까지는 제 손이 늦는 것을 셈하지 않는 봇(steady: false, 10틱)으로 쟀다.
import { tideHeight } from '../src/core/tideField.js';
import { arcAt, inCone } from '../src/core/bossMoves.js';

const HARMLESS = new Set(['gnawer', 'owl', 'wisp']);
const LINEAR = new Set(['bat']); // 곧게만 나는 몹
const AHEAD = 1; // 내다보는 시간(초)
const SAMPLES = 10;
const DIRS = Array.from({ length: 16 }, (_, i) => ({ x: Math.cos((i / 16) * Math.PI * 2), y: Math.sin((i / 16) * Math.PI * 2) }));

// steady(v0.33): 제 손이 늦는 만큼(lag) 지금 가던 쪽으로 더 간 자리에서 내다본다. 끄면(옛 봇) 다리 여럿이 엇갈려 쓰러지는
// 공격 앞에서 좌우로 흔들리다 맞았다. 사람은 한쪽으로 쭉 피한다.
export function createSharpBot(core, strategy = core.bot.STRATEGIES.balanced, { every = 6, margin = 3, lag = 15, steady = true } = {}) {
  const base = core.bot.createBot(strategy);
  const seen = new Map(); // 몹 id → 앞 틱의 자리(빠르기를 잰다)
  let tick = 0;
  let held = { x: 0, y: 0 };
  const plans = []; // 정한 방향은 lag 틱 뒤에 손에 닿는다(사람의 반응 시간)
  let speed = 185;
  let lastP = null;

  function threats(state) {
    const { player } = state;
    const sea = Boolean(state.sail && state.sail.on);
    const foes = [];
    const put = (id, x, y, r, kind, small = false) => {
      const old = seen.get(id);
      const dt = old ? (tick - old.tick) / 60 : 0;
      const vx = dt > 0 && dt < 0.2 ? (x - old.x) / dt : 0;
      const vy = dt > 0 && dt < 0.2 ? (y - old.y) / dt : 0;
      if (Math.abs(x - player.x) < 440 && Math.abs(y - player.y) < 440) {
        const v = Math.min(420, Math.hypot(vx, vy));
        const homing = !LINEAR.has(kind) && (vx * (player.x - x) + vy * (player.y - y)) > 0.7 * v * Math.hypot(player.x - x, player.y - y);
        foes.push({ x, y, vx, vy, v, r: r + 9 + margin, homing, small });
      }
    };
    for (const e of state.enemies) {
      if (e.dead || HARMLESS.has(e.kind)) continue;
      if (e.kind === 'hopper' && e.phase !== 'sit') continue; // 뛰는 메뚜기는 내려앉을 자리로 본다
      if (e.kind === 'bat' && e.phase === 'wait') continue;
      if (e.swim === 'flop' || e.hatchUntil > state.t || (e.look === 'clam' && e.state === 'dig')) continue; // 갯벌에 남은 날치 · 막 나온 게 · 파고든 조개
      put(e.id, e.x, e.y, e.radius, e.kind, sea && !e.elite && !e.midboss && e.phase !== 'charge' && e.state !== 'dash' && e.kind !== 'bat');
    }
    const boss = state.boss && state.boss.state !== 'dead' ? state.boss : null;
    if (boss) put('boss', boss.x, boss.y, boss.radius, 'boss');
    const discs = []; // { x, y, r, from, to }: 그 시간 동안 아픈 원
    for (const h of state.hazards) if (!h.resolved) discs.push({ x: h.x, y: h.y, r: h.r + 7.2 + margin, from: h.dur - h.t - 0.06, to: h.dur - h.t + 0.1, w: 4 });
    for (const f of state.fires || []) discs.push({ x: f.x, y: f.y, r: f.r + 9 + margin, from: f.at - state.t, to: f.until - state.t, w: 3 });
    for (const e of state.enemies) {
      if (e.dead) continue;
      if (e.kind === 'hopper' && (e.phase === 'crouch' || e.phase === 'air')) discs.push({ x: e.tx, y: e.ty, r: e.radius + 9 + margin, from: e.phase === 'crouch' ? 0.3 : 0.05, to: 1.4, w: 3 });
      if (sea && e.look === 'jelly' && e.phase !== 'dry' && e.phase !== 'blinkAim') discs.push({ x: e.x, y: e.y, r: 44 + e.radius + 6 + margin, from: e.phase === 'rise' ? 0.6 : 0, to: 9, w: 2.2 });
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
    // 장수풍뎅이 날갯바람: 쏘기 전 빨간 줄(sp.aim)이 보인다
    if (boss && boss.sp && boss.sp.id === 'wings' && boss.sp.aim !== null) {
      const { sp } = boss;
      const wait = Math.max(0, sp.next - sp.t);
      for (let i = 0; i < sp.fan; i++) {
        const a = sp.aim + (i - (sp.fan - 1) / 2) * core.config.BOSS_SPECIAL.wings.spread;
        band(boss.x, boss.y - 20, Math.cos(a), Math.sin(a), 420, core.config.BOSS_SPECIAL.wings.r, wait, wait + 1.4);
      }
    }
    const mb = state.director && state.director.midboss;
    if (mb && !mb.dead) {
      if ((mb.state === 'rollAim' || mb.state === 'roll') && mb.dirX !== undefined) band(mb.x, mb.y, mb.dirX, mb.dirY, (mb.rollLength || 340) + 30, mb.radius, mb.state === 'roll' ? 0 : 0.35, 2);
      if (mb.state === 'pullAim') { const l = Math.hypot(mb.tx - mb.x, mb.ty - mb.y) || 1; band(mb.x, mb.y, (mb.tx - mb.x) / l, (mb.ty - mb.y) / l, l, 20, 0.3, 2); }
      if (mb.state === 'fanAim' || mb.state === 'fan') for (const spot of mb.targets || []) discs.push({ x: spot.x, y: spot.y, r: 56, from: 0, to: 1.5, w: 0.6 });
    }
    // v0.33 보스 특기(core/bossMoves.js): 띠 · 휜 띠 · 틈이 있는 고리
    const rings = [];
    const spins = [];
    const cones = [];
    const movers = [];
    const moves = state.moves;
    if (moves) {
      for (const lane of moves.lanes) {
        if (lane.spin) spins.push({ x: lane.x, y: lane.y, a: lane.a, spin: lane.spin, len: lane.len, r0: lane.r0 || 0, w: lane.half + 9 + margin, from: lane.go - state.t, to: lane.end - state.t });
        else if (lane.run || !lane.on) band(lane.x, lane.y, lane.dx, lane.dy, lane.len, lane.half - 4, Math.max(0, lane.go - state.t - 0.05), lane.end - state.t);
      }
      for (const cone of moves.cones) if (!cone.on) cones.push({ cone, at: cone.go - state.t });
      for (const mover of moves.movers) movers.push({ x: mover.x, y: mover.y, vx: Math.cos(mover.a) * mover.speed, vy: Math.sin(mover.a) * mover.speed, r: mover.r + 9 + margin, from: mover.go - state.t });
      for (const arc of moves.arcs) {
        for (let i = 0; i <= 10; i++) {
          const spot = arcAt(arc, i / 10);
          const at = arc.go - state.t + (i / 10) * arc.run;
          if (at > -0.05) discs.push({ x: spot.x, y: spot.y, r: arc.half + 9 + margin, from: at - 0.09, to: at + 0.09, w: 4 });
        }
      }
      for (const ring of moves.rings) rings.push({ x: ring.x, y: ring.y, r0: ring.r0, r1: ring.r1, speed: ring.speed, half: ring.band / 2 + 6 + margin, gaps: ring.gaps, gap: ring.gap, turn: ring.turn || 0, go: ring.go - state.t });
    }
    return { foes, discs, bands, rings, spins, cones, movers, shots: (state.enemyShots || []).filter(s => Math.hypot(s.x - player.x, s.y - player.y) < 330) };
  }

  // 배가 1초 동안 갈 길: 이미 정해 둔 방향들(plans)이 손에 닿은 뒤 dir로 꺾는다. [x, y, 빠르기]
  function seaTrack(state, dir) {
    const { player, sail } = state;
    const { pull, turn, glide, speed: base } = core.config.SAIL;
    const top = base * (state.cards.gifts.song ? core.config.GIFTS.song.sail : 1) + sail.surf;
    let { x, y, vx, vy } = player;
    const track = [[x, y, sail.v]];
    const dt = AHEAD / SAMPLES / 2;
    for (let i = 1; i <= SAMPLES * 2; i++) {
      const at = tick + (i - 0.5) * dt * 60;
      let now = held;
      for (const plan of plans) if (plan.at <= at) now = plan.dir;
      if (at >= tick + lag) now = dir;
      const mag = Math.hypot(now.x, now.y);
      const k = 1 - Math.exp(-(mag > 0.05 ? (vx * now.x + vy * now.y < 0 ? turn : pull) : glide) * dt);
      vx += (now.x * top - vx) * k;
      vy += (now.y * top - vy) * k;
      x += vx * dt;
      y += vy * dt;
      if (i % 2 === 0) track.push([x, y, Math.hypot(vx, vy)]);
    }
    return track;
  }

  function cost(state, T, dir) {
    const { player } = state;
    let sum = 0;
    const out = new Set();
    const track = state.sail && state.sail.on ? seaTrack(state, dir) : null;
    let bumps = 0; // 이 길에서 들이받을 작은 벌레 수: 하나마다 배가 느려진다
    const ram = core.config.SAIL ? core.config.SAIL.ram * core.config.SAIL.steps[(state.step || 1) - 1] : 0;
    // 새 방향이 손에 닿기 전까지 가는 길(이미 정해 둔 방향들)
    const drift = [];
    if (steady) {
      let dx = 0;
      let dy = 0;
      let at = tick;
      let now = held;
      for (const plan of plans) {
        dx += now.x * speed * ((plan.at - at) / 60);
        dy += now.y * speed * ((plan.at - at) / 60);
        drift.push({ t: (at - tick) / 60, x: now.x, y: now.y });
        at = plan.at;
        now = plan.dir;
      }
      const left = tick + lag - at;
      dx += now.x * speed * (left / 60);
      dy += now.y * speed * (left / 60);
      drift.push({ t: (at - tick) / 60, x: now.x, y: now.y });
      drift.end = { x: dx, y: dy };
    }
    const late = lag / 60;
    const place = t => {
      if (track) return track[Math.round((t / AHEAD) * SAMPLES)];
      if (!steady) return [player.x + dir.x * speed * t, player.y + dir.y * speed * t];
      if (t >= late) return [player.x + drift.end.x + dir.x * speed * (t - late), player.y + drift.end.y + dir.y * speed * (t - late)];
      let x = player.x;
      let y = player.y;
      for (let i = 0; i < drift.length; i++) {
        const span = Math.max(0, Math.min(t, i + 1 < drift.length ? drift[i + 1].t : late) - drift[i].t);
        x += drift[i].x * speed * span;
        y += drift[i].y * speed * span;
      }
      return [x, y];
    };
    for (let k = 1; k <= SAMPLES; k++) {
      const t = (k / SAMPLES) * AHEAD;
      const [px, py] = place(t);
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
        if (track && f.small && track[k][2] * core.config.SAIL.drag ** bumps > ram * 0.95) { // 빠르면 튕겨 낸다
          if (d < 46) { bumps++; out.add(i); }
          continue;
        }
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
        const shut = g.speed < 0; // 좁아지는 고리
        if (shut ? d > g.r0 + g.half || r < d - g.half : d > g.r1 || r > d + g.half || due > 1.6) continue;
        const a = Math.atan2(py - g.y, px - g.x) - g.turn * Math.max(0, t - Math.max(0, g.go));
        const off = Math.min(...g.gaps.map(at => Math.abs(Math.atan2(Math.sin(a - at), Math.cos(a - at))))) - g.gap + 12 / Math.max(40, d);
        if (off > 0) sum += (Math.abs(d - r) < g.half ? 3 * soon : 0) + Math.min(1, (off * d) / 120) * (shut ? 0.3 : 0.12);
      }
      for (const s of T.spins) {
        if (t < s.from - 0.1 || t > s.to) continue;
        const rx = px - s.x;
        const ry = py - s.y;
        const d = Math.hypot(rx, ry);
        if (d > s.len + 14 || d < s.r0 - 14) continue;
        const a = s.a + s.spin * Math.max(0, t - Math.max(0, s.from));
        const along = rx * Math.cos(a) + ry * Math.sin(a);
        const off = Math.abs(rx * Math.sin(a) - ry * Math.cos(a));
        if (along > 0 && off < s.w) sum += 2.6 * soon;
        else if (along > 0 && off < s.w + 26) sum += 0.3 * soon;
      }
      for (const c of T.cones) if (Math.abs(t - c.at) < 0.09 && inCone(c.cone, px, py, 10 + margin)) sum += 3.6 * soon;
      for (const m of T.movers) {
        const go = t - Math.max(0, m.from);
        if (t < m.from) continue;
        const d = Math.hypot(px - m.x - m.vx * go, py - m.y - m.vy * go) - m.r;
        if (d < 0) sum += 2.6 * soon; else if (d < 16) sum += 0.3 * soon;
      }
      for (const b of T.bands) {
        if (t < b.from || t > b.to) continue;
        const rx = px - b.x;
        const ry = py - b.y;
        const along = rx * b.dx + ry * b.dy;
        if (along > -20 && along < b.len + 20 && Math.abs(rx * b.dy - ry * b.dx) < b.w) sum += 1.6 * soon;
      }
    }
    // v0.34 배를 뭍에 얹지 않는다(뭍이 목표일 때는 빼고)
    if (track) {
      const { seaGoal } = base.memory;
      for (let k = 2; k <= SAMPLES; k += 2) {
        const [x, y] = track[k];
        if (tideHeight(x, y) < state.tide.level - 0.05 || (seaGoal && seaGoal.land && Math.hypot(seaGoal.x - x, seaGoal.y - y) < 330)) continue;
        sum += 1.5 * (1.3 - k / SAMPLES);
        break;
      }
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
      if (lastP) { const v = Math.hypot(player.x - lastP.x, player.y - lastP.y) * 60; if (v > 120 && v < 330 && !(state.sail && state.sail.on)) speed += (v - speed) * 0.05; }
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
        // 등대가 지금 갉히고 있으면 더 무릅쓴다: 1.7로는 벌레 떼를 피하느라 습격 32초 동안 못 돌아와 4단계 세 판이 그렇게 졌다(v0.33). 사람은 뚫고 간다
        const home = Math.hypot(LH.x - player.x, LH.y - player.y) || 1;
        const rush = base.memory.errand && LH.hp < LH.maxHp * 0.8 && state.t - (LH.hitAt ?? -9) < 1.5 && (goal.x * (LH.x - player.x) + goal.y * (LH.y - player.y)) / home > 0.5;
        const pull = rush ? 4 : base.memory.errand ? 1.7 : base.memory.wantBank || save ? 1.1 : 0.7;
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
