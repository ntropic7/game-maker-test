// v0.35 항해하는 밤을 모는 봇(재는 틀 · 자동 시험용). 창(화면)에 대고 본 자리로만 생각한다: 1초 앞을 내다보고 열일곱 방향 가운데
// 덜 맞고 얻는 것이 많은 쪽으로 민다. 정한 방향은 lag 틱 뒤에 손에 닿는다(사람의 반응 시간). 카드는 부르는 봇이 고른다.
// 얻는 것: 금빛으로 빛나는 배 > 하트가 적을 때의 회복 > 물에 뜬 사람 > 뗏목. 없으면 가까운 배를 무기가 닿을 거리에 두고 아래쪽에서 기다린다.
import { VOYAGE, VOYAGE_FOES } from './voyageTable.js';
import { voyShip } from './voyageHull.js';
import { inCone } from './bossMoves.js';
import { vrLane } from './voyageRoute.js';

const BV_DIRS = Array.from({ length: 16 }, (_, i) => ({ x: Math.cos((i / 16) * Math.PI * 2), y: Math.sin((i / 16) * Math.PI * 2) }));
const BV_AHEAD = 1.1;
const BV_SAMPLES = 9;

export function createVoyageBot({ lag = 12, every = 6, care = 1 } = {}) {
  let tick = 0;
  let held = { x: 0, y: 0 };
  const plans = [];
  const seen = new Map(); // 적 id → 앞서 본 자리(창에서 본 빠르기를 잰다)
  let target = null;

  function goalOf(state) {
    const { voyage, player } = state;
    const { cam, route } = voyage;
    const low = player.hearts <= 2;
    let best = null;
    let score = -Infinity;
    const reef = route && route.leg === 'reef';
    const put = (x, y, worth, id) => {
      if (Math.abs(x - cam.x) > 240 || y - cam.y > 330 || y - cam.y < -330) return;
      if (reef && Math.abs(x - vrLane(state, y)) > 130) return; // 바위 사이로는 쫓아가지 않는다
      const d = Math.hypot(x - player.x, y - player.y);
      const s = worth * 260 - d + (target === id ? 40 : 0);
      if (s > score) { score = s; best = { x, y, id }; }
    };
    for (const foe of state.enemies) {
      if (foe.dead) continue;
      if (foe.cracked || foe.ramOpen > state.t) put(foe.x, foe.y, foe.midboss ? 4 : 1.7, foe.id);
      else if (VOYAGE_FOES[foe.kind] && voyage.stage >= VOYAGE_FOES[foe.kind].crush && !foe.ghost) put(foe.x, foe.y, 1.3, foe.id);
      else if (VOYAGE_FOES[foe.kind] && VOYAGE_FOES[foe.kind].soft) put(foe.x, foe.y, foe.cargo === 'heal' && low ? 2 : 0.9, foe.id);
    }
    for (const p of voyage.people) if (p.state === 'float') put(p.x, p.y, 1.1, p.id);
    for (const item of state.pickups) if (item.kind !== 'mote') put(item.x, item.y, item.kind === 'heal' && low ? 2 : 1, item.id);
    if (route && route.phase === 'fork' && route.fork) {
      const side = voyage.forkSide || (voyage.forkSide = state.rng.chance(0.5) ? 1 : -1);
      return { x: route.fork.x + side * 150, y: cam.y + 130, id: 'fork', must: true };
    }
    voyage.forkSide = 0;
    target = best ? best.id : null;
    if (best && score > -160) return best;
    // 빈 물에서는 가까운 배를 앞에 두고 기다린다
    let foeX = null;
    let near = 520;
    for (const foe of state.enemies) {
      if (foe.dead || foe.cracked || !VOYAGE_FOES[foe.kind]) continue;
      const d = Math.hypot(foe.x - player.x, foe.y - player.y);
      if (d < near) { near = d; foeX = foe.x; }
    }
    const boss = voyage.boss;
    // 암초 해협: 물길 가운데를 따라 바위를 미리 비켜 둔다
    if (reef) return { x: vrLane(state, player.y - 110), y: cam.y + 90, id: null, must: true };
    return { x: foeX === null ? cam.x : foeX * 0.6 + cam.x * 0.4, y: boss && !boss.dead ? cam.y + 95 : cam.y + 90, id: null, soft: true };
  }

  function threats(state) {
    const { voyage, player } = state;
    const { cam } = voyage;
    const ship = voyShip(state);
    const vy = voyage.vy;
    const T = { shots: [], discs: [], foes: [], bands: [], cones: [], spins: [], rings: [] };
    for (const s of state.enemyShots) {
      const rx = s.x - player.x;
      const ry = s.y - player.y;
      if (Math.abs(rx) < 330 && Math.abs(ry) < 420) T.shots.push({ x: s.x - cam.x, y: s.y - cam.y, vx: s.vx, vy: s.vy - vy, r: s.r + 5 });
    }
    for (const h of state.hazards) if (!h.resolved) T.discs.push({ x: h.x - cam.x, y: h.y - cam.y, vy: -vy, r: h.r * 0.8 + 8, from: h.dur - h.t - 0.07, to: h.dur - h.t + 0.09 });
    for (const boom of voyage.booms) T.discs.push({ x: boom.x - cam.x, y: boom.y - cam.y, vy: -vy, r: boom.r * 0.72 + ship.half * 0.5, from: boom.at - state.t - 0.1, to: boom.at - state.t + 0.1 });
    const track = (id, x, y) => {
      const old = seen.get(id);
      const dt = old ? (tick - old.tick) / 60 : 0;
      return dt > 0 && dt < 0.4 ? { vx: (x - cam.x - old.x) / dt, vy: (y - cam.y - old.y) / dt } : { vx: 0, vy: 0 };
    };
    for (const foe of state.enemies) {
      if (foe.dead || foe.cracked || foe.ghost) continue;
      const spec = VOYAGE_FOES[foe.kind];
      const x = foe.x - cam.x;
      const y = foe.y - cam.y;
      if (foe.midboss) {
        if (foe.airborne || foe.state === 'enter' || foe.ramOpen > state.t) continue;
        T.foes.push({ x, y, vx: 0, vy: 0, rx: foe.radius + ship.half * 0.8, ry: foe.radius * 0.85 + ship.half, w: 2.6 });
        continue;
      }
      if (foe.airborne) continue;
      if (foe.kind === 'shark') {
        if (foe.phase === 'aim' || foe.phase === 'dash') T.bands.push({ x, y, dx: foe.ax, dy: foe.ay, len: 520, w: 17 + ship.half * 0.8, from: foe.phase === 'aim' ? 0.95 - foe.t : 0, to: 2.1 - (foe.phase === 'aim' ? foe.t : 0.95), k: 2 });
        continue;
      }
      if (!spec) {
        if (foe.sting) T.foes.push({ x, y, ...track(foe.id, foe.x, foe.y), rx: foe.radius + ship.half + 10, ry: foe.radius + ship.bow * 0.7 + 8, w: 2.4 });
        continue;
      }
      if (spec.soft || foe.ramOpen > state.t || voyage.stage >= spec.crush) continue;
      const v = track(foe.id, foe.x, foe.y);
      if (spec.boom) { T.foes.push({ x, y, ...v, rx: spec.boom.r * 0.62 + ship.half, ry: spec.boom.r * 0.62 + ship.bow * 0.6, w: 1.5 }); continue; }
      const long = spec.hull ? (spec.hull[0] + spec.hull[1]) / 2 : foe.radius;
      const half = spec.hull ? spec.hull[2] : foe.radius;
      const s = Math.abs(Math.sin(foe.turn || 0));
      T.foes.push({ x, y, ...v, rx: half + (long - half) * s + ship.half + 8, ry: (long + (half - long) * s) * 0.8 + ship.bow * 0.7 + 6, w: 2.2 });
    }
    for (const rock of voyage.rocks) {
      if (rock.gone || Math.abs(rock.y - player.y) > 460) continue;
      if (rock.kind === 'whirl') { T.foes.push({ x: rock.x - cam.x, y: rock.y - cam.y, vx: 0, vy: -vy, rx: 84, ry: 74, w: 0.9 }); continue; }
      if (!rock.soft) T.foes.push({ x: rock.x - cam.x, y: rock.y - cam.y, vx: 0, vy: -vy, rx: rock.r + ship.half * 0.8 + 6, ry: rock.r * 0.8 + ship.bow * 0.7 + 6, w: 2.6 });
    }
    const { moves } = state;
    if (moves) {
      for (const lane of moves.lanes) {
        const x = lane.x - cam.x;
        const y = lane.y - cam.y;
        if (lane.spin) T.spins.push({ x, y, a: lane.a, spin: lane.spin, len: lane.len, r0: lane.r0 || 0, w: lane.half + ship.half * 0.7 + 6, from: lane.go - state.t, to: lane.end - state.t });
        else if (lane.run || !lane.on) T.bands.push({ x, y, dx: lane.dx, dy: lane.dy, len: lane.len, w: lane.half + ship.half * 0.8 + 4, from: Math.max(0, lane.go - state.t - 0.06), to: lane.end - state.t, k: 2.4 });
      }
      for (const cone of moves.cones) if (!cone.on) T.cones.push({ cone, at: cone.go - state.t });
      for (const ring of moves.rings) T.rings.push({ x: ring.x - cam.x, y: ring.y - cam.y, r: ring.on ? ring.r : ring.r0, speed: ring.speed, go: Math.max(0, ring.go - state.t), gaps: ring.gaps, gap: ring.gap, turn: ring.turn, half: ring.band / 2 + ship.half * 0.6 + 6 });
    }
    return T;
  }

  // 이 방향으로 1.1초 가면 얼마나 맞나
  function risk(state, T, dir) {
    const { voyage, player } = state;
    const { cam } = voyage;
    const ship = voyShip(state);
    const { steer, room } = VOYAGE;
    const k = ship.speed * voyage.sails;
    let x = player.x - cam.x;
    let y = player.y - cam.y;
    let vx = player.vx;
    let vy = player.vy;
    let sum = 0;
    const dt = BV_AHEAD / BV_SAMPLES;
    const hitA = ship.half * 0.6;
    const hitB = (ship.bow + ship.back) * 0.39;
    const gone = new Set();
    for (let i = 1; i <= BV_SAMPLES; i++) {
      const t = i * dt;
      let now = held;
      for (const plan of plans) if (plan.at <= tick + t * 60) now = plan.dir;
      if (t * 60 >= lag) now = dir;
      const blend = 1 - Math.exp(-steer.sharp * dt);
      vx += (now.x * steer.side * k - vx) * blend;
      vy += (now.y * (now.y < 0 ? steer.up : steer.down) * k - vy) * blend;
      x = Math.max(-room.side, Math.min(room.side, x + (vx + voyage.driftX) * dt));
      y = Math.max(-room.up, Math.min(room.down, y + (vy + voyage.driftY) * dt));
      const soon = 1.35 - t * 0.8;
      for (let j = 0; j < T.shots.length; j++) {
        if (gone.has(j)) continue;
        const s = T.shots[j];
        const dx = (x - s.x - s.vx * t) / (hitA + s.r);
        const dy = (y - s.y - s.vy * t) / (hitB + s.r);
        const d = dx * dx + dy * dy;
        if (d < 1) { sum += 2.6 * soon; gone.add(j); } else if (d < 2.2) sum += 0.12 * soon;
      }
      for (const c of T.discs) if (t >= c.from && t <= c.to) { const dx = (x - c.x) / (hitA + c.r); const dy = (y - c.y - c.vy * t) / (hitB + c.r); if (dx * dx + dy * dy < 1) sum += 3.4 * soon; }
      for (const f of T.foes) {
        const dx = (x - f.x - f.vx * t) / f.rx;
        const dy = (y - f.y - f.vy * t) / f.ry;
        const d = dx * dx + dy * dy;
        if (d < 1) sum += f.w * soon * (1.2 - d * 0.6); else if (d < 1.9) sum += 0.12 * f.w * soon;
      }
      for (const b of T.bands) {
        if (t < b.from || t > b.to) continue;
        const rx = x - b.x;
        const ry = y - b.y;
        const along = rx * b.dx + ry * b.dy;
        if (along > -30 && along < b.len + 30 && Math.abs(rx * b.dy - ry * b.dx) < b.w) sum += (b.k || 2) * soon;
      }
      for (const c of T.cones) if (Math.abs(t - c.at) < dt * 0.6 && inCone(c.cone, x + cam.x, y + cam.y, 20)) sum += 3.4 * soon;
      for (const s of T.spins) {
        if (t < s.from - 0.1 || t > s.to) continue;
        const rx = x - s.x;
        const ry = y - s.y;
        const d = Math.hypot(rx, ry);
        if (d > s.len + 16 || d < s.r0 - 14) continue;
        const a = s.a + s.spin * Math.max(0, t - Math.max(0, s.from));
        const along = rx * Math.cos(a) + ry * Math.sin(a);
        const off = Math.abs(rx * Math.sin(a) - ry * Math.cos(a));
        if (along > 0 && off < s.w) sum += 2.4 * soon; else if (along > 0 && off < s.w + 40) sum += 0.35 * soon;
      }
      for (const g of T.rings) {
        const r = g.r + g.speed * Math.max(0, t - g.go);
        const rx = x - g.x;
        const ry = y - g.y;
        const d = Math.hypot(rx, ry);
        if (d > g.r + g.half) continue;
        const a = Math.atan2(ry, rx) - g.turn * t;
        const off = Math.min(...g.gaps.map(at => Math.abs(Math.atan2(Math.sin(a - at), Math.cos(a - at))))) - g.gap * 0.7;
        if (off > 0) sum += (Math.abs(d - r) < g.half ? 2.6 * soon : 0) + Math.min(1, off) * 0.3;
      }
    }
    return sum;
  }

  return {
    input(state) {
      const { voyage, player } = state;
      tick += 1;
      if (!voyage || state.phase !== 'playing') return { x: 0, y: 0 };
      const { cam } = voyage;
      if (tick % every === 0) {
        const goal = goalOf(state);
        const T = threats(state);
        const gx = goal.x - player.x;
        const gy = goal.y - player.y;
        const d = Math.hypot(gx, gy) || 1;
        const pull = goal.must ? 1.5 : goal.soft ? 0.5 * Math.min(1, d / 70) : 0.95 * Math.min(1, d / 26);
        let best = -Infinity;
        let pick = held;
        for (const dir of [{ x: 0, y: 0 }, { x: gx / d, y: gy / d }, ...BV_DIRS]) {
          const score = ((dir.x * gx + dir.y * gy) / d) * pull + (dir.x * held.x + dir.y * held.y) * 0.1 - risk(state, T, dir) * care;
          if (score > best) { best = score; pick = dir; }
        }
        plans.push({ at: tick + lag, dir: pick });
        for (const foe of state.enemies) seen.set(foe.id, { x: foe.x - cam.x, y: foe.y - cam.y, tick });
        if (tick % 600 === 0) for (const [id, s] of seen) if (tick - s.tick > 60) seen.delete(id);
      }
      while (plans.length && plans[0].at <= tick) held = plans.shift().dir;
      return held;
    },
  };
}
