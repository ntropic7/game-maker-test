// v0.38 갯마을을 모는 봇(재는 틀 · 자동 시험용). 1초 앞을 내다보고 열일곱 방향 가운데 덜 맞고 얻는 것이 많은 쪽으로 민다.
// 정한 방향은 lag 틱 뒤에 손에 닿는다(사람의 반응 시간). 카드는 부르는 봇이 고른다.
// 하는 일: 사람을 건진다 → 등대가 차 있으면 태우러 간다 → 그 밖에는 적이 가장 많이 몰려오는 쪽에 서서 불빛을 비춘다.
import { SEA_HOME, VOYAGE, VOYAGE_FOES, VOYAGE_NIGHT, VOYAGE_WATER } from './voyageTable.js';
import { SHELL_X, SHELL_Y, shellGap, shellPush } from './voyageHull.js';
import { boatSpeed } from './voyageHelm.js';
import { waveSafe } from './voyageNight.js';
import { inCone } from './bossMoves.js';
import { lineMax } from './run.js';
import { wrapAngle } from './math.js';

const BV_DIRS = Array.from({ length: 16 }, (_, i) => ({ x: Math.cos((i / 16) * Math.PI * 2), y: Math.sin((i / 16) * Math.PI * 2) }));
const BV_AHEAD = 1.1;
const BV_SAMPLES = 9;
const bvRoom = state => (state.voyage.boss ? VOYAGE.duel : VOYAGE.room);

export function createVoyageBot({ lag = 12, every = 6, care = 1 } = {}) {
  let tick = 0;
  let held = { x: 0, y: 0 };
  const plans = [];
  const seen = new Map(); // 적 id → 앞서 본 자리(빠르기를 잰다)
  let target = null;
  let side = 0; // 갈림길에서 고른 쪽
  const at = { x: 0, y: 0 };

  // 적이 가장 많이 몰려오는 쪽
  function hotSide(state) {
    let best = null;
    let most = 0;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      let sum = 0;
      for (const foe of state.enemies) {
        if (foe.dead || foe.airborne || foe.moored) continue;
        const gap = Math.max(0, shellGap(foe.x, foe.y));
        if (gap > 330) continue;
        const off = Math.abs(wrapAngle(Math.atan2(foe.y - SEA_HOME.y, foe.x - SEA_HOME.x) - a));
        if (off > 0.5) continue;
        const spec = VOYAGE_FOES[foe.kind];
        sum += (foe.midboss ? 6 : foe.bossPart ? 16 : foe.phase === 'aim' && foe.goal === 'home' ? 14 : foe.voy === 'fry' ? 1 : 3 + 2 * ((spec && spec.cost) || 1)) * (1 - off * 0.9) / (1 + gap / 130);
      }
      if (sum > most) { most = sum; best = a; }
    }
    return best === null ? null : { a: best, most };
  }

  function goalOf(state) {
    const { voyage, player, lighthouse, line } = state;
    const { route } = voyage;
    const low = player.hearts <= 2;
    const dim = lighthouse.hp < lighthouse.maxHp * 0.45;
    const people = line.filter(v => !v.seal).length;
    const ready = lighthouse.charge >= 0.92 && !lighthouse.pending;
    const boss = voyage.boss && !voyage.boss.dead ? voyage.boss : null;
    const gripped = boss && boss.part.some(part => !part.dead);
    const full = line.length >= lineMax(state);
    const hot = hotSide(state);
    // 큰 파도가 오면 가장 가까운 빈틈이나 거북 뒤로 간다
    const { wave } = voyage;
    if (wave) {
      const eta = Math.max(0, wave.go - state.t) + (player.y - wave.y) / VOYAGE_NIGHT.wave.speed[state.act - 1];
      if (eta > -0.1 && eta < 2.4) {
        if (waveSafe(wave, player.x, player.y, 16)) { if (eta < 1.1) return { x: player.x, y: player.y, id: 'hold', must: true }; } else {
          const spots = wave.holes.map(hole => ({ x: hole.x, y: player.y }));
          spots.push({ x: SEA_HOME.x, y: Math.max(SEA_HOME.y + 112, Math.min(SEA_HOME.y + 240, player.y)) });
          spots.sort((p, q) => Math.hypot(p.x - player.x, p.y - player.y) - Math.hypot(q.x - player.x, q.y - player.y));
          return { ...spots[0], id: 'lee', must: true };
        }
      }
    }
    // 태우러 간다
    if (line.length && ((ready && (people >= 5 || gripped || (dim && people >= 2))) || (full && ready) || line.some(v => v.seal) || (dim && people >= 6))) {
      const a = hot ? hot.a : Math.atan2(player.y - SEA_HOME.y, player.x - SEA_HOME.x);
      const now = Math.atan2(player.y - SEA_HOME.y, player.x - SEA_HOME.x);
      const go = Math.abs(wrapAngle(a - now)) < 1.2 ? a : now; // 멀리 돌아가지 않는다
      return { x: SEA_HOME.x + Math.cos(go) * 122, y: SEA_HOME.y + Math.sin(go) * 118, id: 'dock', must: true };
    }
    if (route.phase === 'fork' && route.fork && route.fork.side < 0) {
      side ||= state.rng.chance(0.5) ? 1 : -1;
      if (route.fork.y > SEA_HOME.y - 560) return { x: SEA_HOME.x + side * 170, y: SEA_HOME.y - 20, id: 'fork', must: true };
    } else side = 0;
    let best = null;
    let score = -Infinity;
    const room = bvRoom(state);
    const put = (x, y, worth, id) => {
      if (Math.abs(x - SEA_HOME.x) > room.side - 4 || y > SEA_HOME.y + room.down - 6 || y < SEA_HOME.y - (boss ? 345 : room.up - 10)) return;
      const d = Math.hypot(x - player.x, y - player.y);
      const s = worth * 300 - d + (target === id ? 40 : 0);
      if (s > score) { score = s; best = { x, y, id }; }
    };
    // 여럿이 모여 있으면 멀어도 간다
    if (!full) for (const v of state.lost) if (v.afloat && v.status !== 'hiding') put(v.x + voyage.flowX * 0.4, v.y + voyage.flowY * 0.4, 1 + 0.2 * Math.min(6, state.lost.reduce((n, o) => n + (o !== v && Math.abs(o.x - v.x) + Math.abs(o.y - v.y) < 110 ? 1 : 0), 0)), v.id);
    for (const piece of (state.stepRun && state.stepRun.pieces) || []) put(piece.x, piece.y + voyage.flowY * 0.3, 1.15, `star${piece.at}`);
    for (const foe of state.enemies) if (foe.phase === 'fake' && foe.id % 5 < 2) put(foe.x, foe.y, 1.1, foe.id); // 다섯에 둘은 속는다
    for (const item of state.pickups) if (item.kind !== 'mote') put(item.x, item.y + voyage.flowY * 0.4, item.kind === 'heal' ? (low ? 2.4 : player.hearts < player.maxHearts ? 1.2 : 0.2) : 1.1, item.id);
    // 보스와 싸울 때: 무기가 닿게 보스 옆구리에 붙는다(다올은 실을 두르려고 조금씩 오간다)
    if (boss && !boss.airborne && boss.state !== 'enter' && !low) {
      const s = Math.sign(player.x - boss.x) || 1;
      const sway = state.experiment === 'weaver' ? Math.sin(state.t * 1.6) * 60 : 0;
      put(boss.x + s * (boss.radius + 62), boss.y + 84 + sway, 0.9, 'boss');
    }
    if (gripped) for (const part of boss.part) if (!part.dead) { const a = Math.atan2(part.y - SEA_HOME.y, part.x - SEA_HOME.x); put(SEA_HOME.x + Math.cos(a) * 172, SEA_HOME.y + Math.sin(a) * 160, 1.6, `part${part.id}`); }
    const press = hot ? hot.most : 0;
    target = best ? best.id : null;
    if (best && score > (dim ? 120 : 0) + Math.min(220, press * 6)) return best;
    if (state.experiment === 'weaver' && !boss) { // 다올은 거북 둘레를 한쪽으로 돌아 실로 감싼다
      const turn = Math.atan2((player.y - SEA_HOME.y) / 142, (player.x - SEA_HOME.x) / 166) + 0.6;
      return { x: SEA_HOME.x + Math.cos(turn) * 166, y: SEA_HOME.y + Math.sin(turn) * 142, id: null, soft: true };
    }
    if (!hot) return best || { x: SEA_HOME.x + 60, y: SEA_HOME.y + 170, id: null, soft: true };
    return { x: SEA_HOME.x + Math.cos(hot.a) * 178, y: SEA_HOME.y + Math.sin(hot.a) * 176, id: null, soft: true };
  }

  function threats(state) {
    const { voyage, player } = state;
    const T = { shots: [], discs: [], foes: [], bands: [], cones: [], spins: [], rings: [], wave: null };
    if (voyage.wave) T.wave = { at: voyage.wave, y: voyage.wave.y, go: Math.max(0, voyage.wave.go - state.t), speed: VOYAGE_NIGHT.wave.speed[state.act - 1] };
    for (const pod of voyage.pods || []) {
      if (pod.rest) continue;
      const { lane, speed: dash, radius } = VOYAGE_FOES.marlin;
      T.bands.push({ x: pod.x, y: pod.y, dx: Math.cos(pod.angle), dy: Math.sin(pod.angle), len: pod.len, w: lane.side + radius + 14, from: Math.max(0, pod.go - state.t - 0.05), to: pod.go - state.t + 9 * lane.gap + pod.len / dash, k: 2.2 });
    }
    for (const s of state.enemyShots) if (Math.abs(s.x - player.x) < 330 && Math.abs(s.y - player.y) < 420) T.shots.push({ x: s.x, y: s.y, vx: s.vx, vy: s.vy, r: s.r + 9 });
    for (const h of state.hazards) if (!h.resolved) T.discs.push({ x: h.x, y: h.y, r: h.r + 16, from: h.dur - h.t - 0.08, to: h.dur - h.t + 0.1 });
    const track = foe => {
      const old = seen.get(foe.id);
      const dt = old ? (tick - old.tick) / 60 : 0;
      return dt > 0 && dt < 0.4 ? { vx: (foe.x - old.x) / dt, vy: (foe.y - old.y) / dt } : { vx: 0, vy: 0 };
    };
    for (const foe of state.enemies) {
      if (foe.dead || foe.airborne) continue;
      if (Math.abs(foe.x - player.x) > 380 || Math.abs(foe.y - player.y) > 420) continue;
      if (foe.midboss) { if (foe.state !== 'enter' && foe.state !== 'reel') T.foes.push({ x: foe.x, y: foe.y, vx: 0, vy: 0, r: foe.radius + 16, w: 2.6 }); continue; }
      if (foe.kind === 'shark' && (foe.phase === 'aim' || foe.phase === 'dash')) {
        const left = foe.phase === 'aim' ? foe.aimFor - (state.t - foe.at) : 0;
        T.bands.push({ x: foe.x, y: foe.y, dx: Math.cos(foe.aim), dy: Math.sin(foe.aim), len: foe.len, w: foe.radius + 18, from: Math.max(0, left - 0.05), to: left + foe.len / 480 + 0.1, k: 2.4 });
        continue;
      }
      if (foe.pod) continue;
      if (foe.kind === 'nova') { T.foes.push({ x: foe.x, y: foe.y, ...track(foe), r: 106, w: foe.phase === 'fuse' ? 2.4 : 0.7 }); continue; }
      if (foe.kind === 'puffer') { T.foes.push({ x: foe.x, y: foe.y, ...track(foe), r: 92, w: foe.phase === 'fuse' ? 2.4 : 0.9 }); continue; }
      if (foe.kind === 'jelly') { const { zap } = VOYAGE_FOES.jelly; const beat = (state.t + foe.ph * 0.5) % zap.every; T.discs.push({ x: foe.x, y: foe.y, vy: voyage.flowY, r: zap.r + 16, from: zap.every - beat - 0.1, to: zap.every - beat + 0.2 }); continue; }
      if (foe.soft || foe.grip !== undefined) continue;
      T.foes.push({ x: foe.x, y: foe.y, ...track(foe), r: foe.radius + 14, w: 2.2 });
    }
    for (const rock of voyage.rocks) {
      if (Math.abs(rock.y - player.y) > 460) continue;
      if (rock.kind === 'whirl') T.foes.push({ x: rock.x, y: rock.y, vx: voyage.flowX, vy: voyage.flowY, r: VOYAGE_WATER.whirl.eye + 22, w: 2.4 });
      else if (!rock.soft) T.foes.push({ x: rock.x, y: rock.y, vx: voyage.flowX, vy: voyage.flowY, r: rock.r + 12, w: 0.6 });
    }
    const { moves } = state;
    if (moves) {
      for (const lane of moves.lanes) {
        if (lane.spin) T.spins.push({ x: lane.x, y: lane.y, a: lane.a, spin: lane.spin, len: lane.len, r0: lane.r0 || 0, w: lane.half + 16, from: lane.go - state.t, to: lane.end - state.t });
        else if (lane.run || !lane.on) T.bands.push({ x: lane.x, y: lane.y, dx: lane.dx, dy: lane.dy, len: lane.len, w: lane.half + 16, from: Math.max(0, lane.go - state.t - 0.06), to: lane.end - state.t, k: 2.4 });
      }
      for (const cone of moves.cones) if (!cone.on) T.cones.push({ cone, at: cone.go - state.t });
      for (const ring of moves.rings) T.rings.push({ x: ring.x, y: ring.y, r: ring.on ? ring.r : ring.r0, speed: ring.speed, go: Math.max(0, ring.go - state.t), gaps: ring.gaps, gap: ring.gap, turn: ring.turn, half: ring.band / 2 + 14 });
    }
    return T;
  }

  // 이 방향으로 1.1초 가면 얼마나 맞나
  function risk(state, T, dir) {
    const { player } = state;
    const speed = boatSpeed(state);
    let { x, y, vx, vy } = player;
    let sum = 0;
    const dt = BV_AHEAD / BV_SAMPLES;
    const room = bvRoom(state);
    const gone = new Set();
    for (let i = 1; i <= BV_SAMPLES; i++) {
      const t = i * dt;
      let now = held;
      for (const plan of plans) if (plan.at <= tick + t * 60) now = plan.dir;
      if (t * 60 >= lag) now = dir;
      const blend = 1 - Math.exp(-VOYAGE.boat.sharp * dt);
      vx += (now.x * speed - vx) * blend;
      vy += (now.y * speed - vy) * blend;
      at.x = Math.max(SEA_HOME.x - room.side, Math.min(SEA_HOME.x + room.side, x + vx * dt));
      at.y = Math.max(SEA_HOME.y - room.up, Math.min(SEA_HOME.y + room.down, y + vy * dt));
      shellPush(at, VOYAGE.boat.r);
      ({ x, y } = at);
      const soon = 1.35 - t * 0.8;
      if (T.wave && Math.abs(y - T.wave.y - T.wave.speed * Math.max(0, t - T.wave.go)) < 40 && !waveSafe(T.wave.at, x, y, 14)) sum += 3.4 * soon;
      for (let j = 0; j < T.shots.length; j++) {
        if (gone.has(j)) continue;
        const s = T.shots[j];
        const d = Math.hypot(x - s.x - s.vx * t, y - s.y - s.vy * t) / s.r;
        if (d < 1) { sum += 2.6 * soon; gone.add(j); } else if (d < 1.6) sum += 0.12 * soon;
      }
      for (const c of T.discs) if (t >= c.from && t <= c.to && Math.hypot(x - c.x, y - c.y - (c.vy || 0) * t) < c.r) sum += 3.4 * soon;
      for (const f of T.foes) {
        const d = Math.hypot(x - f.x - f.vx * t, y - f.y - f.vy * t) / f.r;
        if (d < 1) sum += f.w * soon * (1.2 - d * 0.6); else if (d < 1.5) sum += 0.12 * f.w * soon;
      }
      for (const b of T.bands) {
        if (t < b.from || t > b.to) continue;
        const rx = x - b.x;
        const ry = y - b.y;
        const along = rx * b.dx + ry * b.dy;
        if (along > -30 && along < b.len + 30 && Math.abs(rx * b.dy - ry * b.dx) < b.w) sum += (b.k || 2) * soon;
      }
      for (const c of T.cones) if (Math.abs(t - c.at) < dt * 0.6 && inCone(c.cone, x, y, 14)) sum += 3.4 * soon;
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
        const off = Math.min(...g.gaps.map(gap => Math.abs(wrapAngle(a - gap)))) - g.gap * 0.7;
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
      if (tick % every === 0) {
        const goal = goalOf(state);
        const T = threats(state);
        let gx = goal.x - player.x;
        let gy = goal.y - player.y;
        const d = Math.hypot(gx, gy) || 1;
        gx /= d;
        gy /= d;
        // 거북이 사이에 있으면 둘레를 돌아간다
        const mx = player.x + gx * Math.min(d, 90);
        const my = player.y + gy * Math.min(d, 90);
        if (d > 60 && shellGap(mx, my) < VOYAGE.boat.r) {
          const now = Math.atan2(player.y - SHELL_Y, player.x - SHELL_X);
          const way = Math.sign(wrapAngle(Math.atan2(goal.y - SHELL_Y, goal.x - SHELL_X) - now)) || 1;
          gx = -Math.sin(now) * way + Math.cos(now) * 0.25;
          gy = Math.cos(now) * way + Math.sin(now) * 0.25;
          const g = Math.hypot(gx, gy);
          gx /= g;
          gy /= g;
        }
        const pull = goal.must ? 1.4 : goal.soft ? 0.6 * Math.min(1, d / 60) : 0.95 * Math.min(1, d / 24);
        let best = -Infinity;
        let pick = held;
        for (const dir of [{ x: 0, y: 0 }, { x: gx, y: gy }, ...BV_DIRS]) {
          const score = (dir.x * gx + dir.y * gy) * pull + (dir.x * held.x + dir.y * held.y) * 0.1 - risk(state, T, dir) * care;
          if (score > best) { best = score; pick = dir; }
        }
        plans.push({ at: tick + lag, dir: pick });
        for (const foe of state.enemies) seen.set(foe.id, { x: foe.x, y: foe.y, tick });
        if (tick % 600 === 0) for (const [id, s] of seen) if (tick - s.tick > 60) seen.delete(id);
      }
      while (plans.length && plans[0].at <= tick) held = plans.shift().dir;
      return held;
    },
  };
}
