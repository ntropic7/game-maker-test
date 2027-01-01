// v0.39 도담의 설치물(설계 docs/design/afterlight-v039-own-ways.md). 세워 두고 떠나면 서 있는 것이 알아서 싸운다.
// 오너 테스트 #15 "탄막, 장판을비롯한 근거리, 설치형 세 컨셉이 나뉘어진건데 일반무기가 다 의미없어지는듯."
// 투석기 → 태산 · 풍차 → 태풍(진화한 뒤의 움직임은 charTools.js · evoTools.js의 것 그대로) · 쇠뇌 → 천궁 · 벼락탑 → 뇌옥 · 목책 → 철옹성 · 화염통 → 용광로 · 탐조등 → 백야.
// 포탑 · 토템 · 철갑병은 builder.js가 세운다. 여기 것은 저절로 세운다: 쿨타임이 차면 접힌 것을 던지고, 땅에 닿으면 펼쳐진다.
// 한 대 = { id, x, y, x0, y0(던진 자리), t0, up(펼쳐진 때), until, cd, a(보는 쪽), shotAt }. state.tools[무기].list에 산다. 그림은 render/newArmsFx.js.
// 사건: rigSet { id, x, y }(펼쳐졌다) · rigGone { id, x, y }(접혔다) · rigShot { id, x, y, a }(쐈다) · castHit(때렸다)
import { TOOL_SPEC, evoSpec } from './kit.js';
import { clamp, dist2, distToSegment, wrapAngle } from './math.js';
import { aimFoe } from './aim.js';
import { emit } from './run.js';
import { damageBoss, damageEnemy } from './damage.js';
import { forgeMore, gearMult, metaMult } from './items.js';
import { castAdd, castArea, castFire, castHit, castLine, castReady, castSector, castSpots, castStart, castTurn } from './casts.js';
import { ctAim, ctEvo, ctFx, ctHit, ctStrongest } from './charTools.js';
import { shellPush } from './voyageHull.js';
import { TL_TAU, tlAgain, tlArea, tlBig, tlBlast, tlBoss, tlCrowd, tlLevel, tlLift, tlLive, tlNearest, tlPace, tlPush } from './toolBase.js';

export const RIG_FLY = 0.3; // 던져서 펼쳐지기까지
const RIG_NEAR = 54; // 이 안에 아직 쌩쌩한 것이 서 있으면 겹쳐 세우지 않는다
const RIG_SPOTS = Object.freeze([[-56, -12], [56, -12], [0, 48], [0, -64]]); // 내 몸에 가려지지 않게 옆으로 던져 세운다
const rigNear = [];
const rigAt = { x: 0, y: 0 };

// 세울 자리: toss가 있으면 떼 쪽으로 그만큼(떼가 가까우면 그 앞), 없으면 내 옆
function rigSpot(state, id, n, toss) {
  const { player, world } = state;
  rigAt.a = -Math.PI / 2;
  const spot = tlCrowd(state, player.x, player.y, 330, 80);
  if (spot) rigAt.a = Math.atan2(spot.y - player.y, spot.x - player.x);
  if (toss && spot) {
    const far = clamp(Math.hypot(spot.x - player.x, spot.y - player.y) - (id === 'spikes' ? 30 : 10), 30, toss);
    rigAt.x = player.x + Math.cos(rigAt.a) * far;
    rigAt.y = player.y + Math.sin(rigAt.a) * far;
  } else {
    const [dx, dy] = RIG_SPOTS[n % RIG_SPOTS.length];
    rigAt.x = player.x + dx;
    rigAt.y = player.y + dy;
  }
  rigAt.x = clamp(rigAt.x, 24, world.width - 24);
  rigAt.y = clamp(rigAt.y, 36, world.height - 20);
  if (state.voyage) shellPush(rigAt, 26); // 거북 등에는 세우지 않는다
  return rigAt;
}
// 쿨타임이 차면 하나 던진다. 칸이 다 찼으면 가장 오래된 것을 접고 새로 세운다(내가 옮겨 가면 설치물도 따라 옮겨 온다)
function rigPlant(state, tools, fx, id, level, dt) {
  const spec = TOOL_SPEC[id];
  const { list } = fx;
  for (let i = list.length - 1; i >= 0; i--) if (state.t >= list[i].until) rigFold(state, list, i, id);
  if (!castReady(state, fx, dt)) return;
  const { player } = state;
  const at = rigSpot(state, id, fx.n || 0, spec.toss);
  if (list.some(rig => dist2(rig.x, rig.y, at.x, at.y) < RIG_NEAR ** 2 && rig.until - state.t > spec.life * 0.3)) {
    fx.cd = 0.3;
    return;
  }
  const max = tlLevel(spec.max, level) + forgeMore(state, id);
  while (list.length >= max) rigFold(state, list, 0, id);
  fx.n = (fx.n || 0) + 1;
  castFire(state, fx, tlLevel(spec.every, level) * metaMult(state, 'dodamReady'), id);
  fx.cd = Math.max(fx.cd, 0.4);
  if (list.length + 1 < max) fx.cd = Math.min(fx.cd, 1.2); // 빈칸이 있으면 얼른 채운다
  list.push({ id: ++tools.seq, x: Math.round(at.x), y: Math.round(at.y), x0: player.x, y0: player.y - 18, t0: state.t, up: state.t + RIG_FLY, until: state.t + RIG_FLY + spec.life * gearMult(state, 'duration'), cd: 0.12, a: at.a, shotAt: -9, set: false });
}
function rigFold(state, list, i, id) {
  const [rig] = list.splice(i, 1);
  emit(state, 'rigGone', { id, x: rig.x, y: rig.y });
}
// 다 펼쳐져 일하는 중인가(펼쳐지는 순간 한 번 알린다)
function rigLive(state, rig, id) {
  if (state.t < rig.up) return false;
  if (!rig.set) {
    rig.set = true;
    emit(state, 'rigSet', { id, x: rig.x, y: rig.y });
  }
  return state.phase === 'playing';
}
const rigTurn = (rig, to, rate, dt) => { rig.a = wrapAngle(rig.a + clamp(wrapAngle(to - rig.a), -rate * dt, rate * dt)); };
const rigShot = (state, rig, id) => { rig.shotAt = state.t; emit(state, 'rigShot', { id, x: rig.x, y: rig.y, a: rig.a }); };
const rigList = () => ({ cd: 0.3, list: [] });

// ───────── 바탕 무기 ─────────
export const RIG_RUN = Object.freeze({
  // 투석기: 떼 한가운데로 바위를 넘겨 던진다
  anvil(state, tools, level, dt) {
    const spec = TOOL_SPEC.anvil;
    const fx = ctFx(tools, 'anvil', rigList);
    rigPlant(state, tools, fx, 'anvil', level, dt);
    const r = tlLevel(spec.r, level) * tlArea(state, 'anvil');
    for (const rig of fx.list) {
      if (!rigLive(state, rig, 'anvil')) continue;
      rig.cd -= dt;
      if (rig.cd > 0) continue;
      const spot = tlCrowd(state, rig.x, rig.y, spec.look, r);
      if (!spot) { rig.cd = 0.2; continue; }
      rig.cd = tlLevel(spec.fire, level) * tlPace(state, 'anvil');
      rig.a = Math.atan2(spot.y - rig.y, spot.x - rig.x);
      rigShot(state, rig, 'anvil');
      castAdd(state, tools, { kind: 'nRock', weapon: 'anvil', x0: rig.x, y0: rig.y - 34, x: Math.round(spot.x), y: Math.round(spot.y), at: state.t + spec.flight, r, hit: false, damage: ctHit(state, 'anvil', level) });
    }
  },
  // 풍차: 둘레의 적을 끌어당겨 날개로 벤다
  top(state, tools, level, dt) {
    const spec = TOOL_SPEC.top;
    const fx = tools.top;
    rigPlant(state, tools, fx, 'top', level, dt);
    const r = tlLevel(spec.r, level) * tlArea(state, 'top');
    fx.r = r;
    for (const rig of fx.list) {
      if (!rigLive(state, rig, 'top')) continue;
      rig.r = r;
      const pull = r * spec.pull;
      for (const enemy of state.grid.query(rig.x, rig.y, pull + 30, rigNear)) {
        if (!tlLive(enemy) || enemy.midboss || enemy.moored) continue;
        const dx = rig.x - enemy.x;
        const dy = rig.y - enemy.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > pull || d < 16) continue;
        const go = Math.min(d - 14, spec.force * (enemy.elite || enemy.radius > 18 ? 0.25 : 1) * dt);
        enemy.x += (dx / d) * go - (dy / d) * go * 0.8;
        enemy.y += (dy / d) * go + (dx / d) * go * 0.8;
      }
      rig.cd -= dt;
      if (rig.cd > 0) continue;
      rig.cd = spec.tick * tlPace(state, 'top');
      const hits = tlBlast(state, rig.x, rig.y, r, ctHit(state, 'top', level), 'top', spec.push, rig.x, rig.y, null, spec.boss);
      if (hits) { rig.shotAt = state.t; if (fx.list[0] === rig) emit(state, 'toolHit', { id: 'top', x: rig.x, y: rig.y }); }
    }
  },
  // 쇠뇌: 가장 튼튼한 적을 겨눠 굵은 화살 한 대
  ballista(state, tools, level, dt) {
    const spec = TOOL_SPEC.ballista;
    const fx = ctFx(tools, 'ballista', () => ({ cd: 0.3, list: [], bolts: [] }));
    rigPlant(state, tools, fx, 'ballista', level, dt);
    for (const rig of fx.list) {
      if (!rigLive(state, rig, 'ballista')) continue;
      const [target] = ctStrongest(state, rig.x, rig.y, spec.look, 1);
      if (target) rigTurn(rig, ctAim(rig.x, rig.y - 16, target), 9, dt);
      rig.cd -= dt;
      if (rig.cd > 0 || !target || Math.abs(wrapAngle(ctAim(rig.x, rig.y - 16, target) - rig.a)) > 0.12) continue;
      rig.cd = tlLevel(spec.fire, level) * tlPace(state, 'ballista');
      rigShot(state, rig, 'ballista');
      fx.bolts.push({ id: ++tools.seq, x: rig.x + Math.cos(rig.a) * 24, y: rig.y - 16 + Math.sin(rig.a) * 24, a: rig.a, left: spec.range, aim: target, hits: new Set(), damage: ctHit(state, 'ballista', level) });
    }
    rigBolts(state, fx.bolts, dt, spec);
  },
  // 벼락탑: 가까운 적부터 전기가 옮겨 다닌다. 탑과 탑 사이의 전깃줄에 닿은 적도 탄다
  pylon(state, tools, level, dt) {
    const spec = TOOL_SPEC.pylon;
    const fx = ctFx(tools, 'pylon', () => ({ cd: 0.3, list: [], arcs: [], wires: [] }));
    rigPlant(state, tools, fx, 'pylon', level, dt);
    const reach = tlLevel(spec.reach, level) * Math.sqrt(tlArea(state, 'pylon'));
    const damage = ctHit(state, 'pylon', level);
    for (const rig of fx.list) {
      if (!rigLive(state, rig, 'pylon')) continue;
      rig.cd -= dt;
      if (rig.cd > 0) continue;
      const near = aimFoe(state, rig.x, rig.y, reach);
      if (!near) { rig.cd = 0.15; continue; }
      rig.cd = spec.fire * tlPace(state, 'pylon');
      rigShot(state, rig, 'pylon');
      rigChain(state, fx, rig, near, tlLevel(spec.links, level), spec, damage);
    }
    while (fx.arcs.length && state.t > fx.arcs[0].t + 0.2) fx.arcs.shift();
    // 전깃줄: 이웃한 탑끼리
    fx.wires.length = 0;
    const live = fx.list.filter(rig => rig.set);
    for (let i = 1; i < live.length; i++) {
      let pair = null;
      let best = spec.wire ** 2;
      for (let j = 0; j < i; j++) { const d = dist2(live[i].x, live[i].y, live[j].x, live[j].y); if (d < best) { best = d; pair = live[j]; } }
      if (!pair) continue;
      fx.wires.push([live[i], pair]);
      if (state.phase === 'playing') rigWire(state, live[i], pair, damage * spec.wireHit, spec);
    }
  },
  // 목책: 떼가 오는 쪽을 활처럼 막아선다
  spikes(state, tools, level, dt) {
    const spec = TOOL_SPEC.spikes;
    const fx = ctFx(tools, 'spikes', rigList);
    rigPlant(state, tools, fx, 'spikes', level, dt);
    const n = tlLevel(spec.stakes, level);
    const r = spec.r * Math.sqrt(tlArea(state, 'spikes'));
    const damage = ctHit(state, 'spikes', level);
    for (const rig of fx.list) {
      rig.n = n;
      rig.r = r;
      if (!rigLive(state, rig, 'spikes')) continue;
      for (let i = 0; i < n; i++) {
        const at = rigStake(rig, i, n, spec.step, r);
        for (const enemy of state.grid.query(at.x, at.y, r + 50, rigNear)) {
          if (!tlLive(enemy) || dist2(enemy.x, enemy.y - tlLift(enemy), at.x, at.y) > (r + enemy.radius) ** 2 || !tlAgain(state, enemy, rig.id, spec.again * tlPace(state, 'spikes'))) continue;
          rig.shotAt = state.t;
          rig.hitN = i;
          if (!damageEnemy(state, enemy, tlBig(enemy) ? damage * spec.boss : damage, 'spikes', Math.cos(rig.a), Math.sin(rig.a), 0)) tlPush(enemy, Math.cos(rig.a), Math.sin(rig.a), spec.push);
          emit(state, 'toolHit', { id: 'spikes', x: Math.round(enemy.x), y: Math.round(enemy.y) });
        }
        const boss = tlBoss(state);
        if (boss && dist2(boss.x, boss.y - 20, at.x, at.y) < (r + boss.radius) ** 2 && tlAgain(state, boss, rig.id, spec.again)) damageBoss(state, damage * spec.boss, 'shot', 'spikes');
      }
    }
  },
  // 화염통: 가까운 적 쪽으로 돌며 불을 뿜는다
  flamer(state, tools, level, dt) {
    const spec = TOOL_SPEC.flamer;
    const fx = ctFx(tools, 'flamer', rigList);
    rigPlant(state, tools, fx, 'flamer', level, dt);
    const range = tlLevel(spec.range, level) * Math.sqrt(tlArea(state, 'flamer'));
    const half = tlLevel(spec.half, level);
    for (const rig of fx.list) {
      rig.range = range;
      rig.half = half;
      if (!rigLive(state, rig, 'flamer')) { rig.hot = 0; continue; }
      const near = aimFoe(state, rig.x, rig.y, range + 30);
      rig.hot = clamp((rig.hot || 0) + (near ? 5 : -3) * dt, 0, 1);
      if (near) rigTurn(rig, ctAim(rig.x, rig.y - 14, near), spec.turn, dt);
      rig.cd -= dt;
      if (rig.cd > 0 || !near) continue;
      rig.cd = spec.tick * tlPace(state, 'flamer');
      rig.shotAt = state.t;
      castSector(state, rig.x, rig.y - 14, range, rig.a, half, ctHit(state, 'flamer', level), 'flamer', { push: 24, boss: spec.boss });
    }
  },
  // 탐조등: 빛줄기가 끊임없이 돈다
  lamp(state, tools, level, dt) {
    const spec = TOOL_SPEC.lamp;
    const fx = ctFx(tools, 'lamp', rigList);
    rigPlant(state, tools, fx, 'lamp', level, dt);
    const len = tlLevel(spec.len, level) * Math.sqrt(tlArea(state, 'lamp'));
    for (const rig of fx.list) {
      rig.len = len;
      if (!rigLive(state, rig, 'lamp')) continue;
      rig.a = wrapAngle(rig.a + (tlLevel(spec.spin, level) / tlPace(state, 'lamp')) * dt);
      rigSweep(state, rig.x, rig.y - 30, rig.a, len, spec.half, ctHit(state, 'lamp', level), 'lamp', rig.id, spec.again, spec.push, spec.boss);
    }
  },
});

// 목책 말뚝 하나의 자리: 떼 쪽(rig.a)을 보고 활처럼 휜 줄
export function rigStake(rig, i, n, step, r) {
  const off = (i - (n - 1) / 2) * step;
  const bow = 118; // 활의 반지름
  rigAt.x = rig.x - Math.cos(rig.a) * bow + Math.cos(rig.a + off) * bow;
  rigAt.y = rig.y - Math.sin(rig.a) * bow + Math.sin(rig.a + off) * bow;
  rigAt.a = rig.a + off;
  rigAt.r = r;
  return rigAt;
}
function rigBolts(state, list, dt, spec) {
  for (let i = list.length - 1; i >= 0; i--) {
    const bolt = list[i];
    const go = spec.speed * dt;
    bolt.x += Math.cos(bolt.a) * go;
    bolt.y += Math.sin(bolt.a) * go;
    bolt.left -= go;
    if (bolt.left <= 0) { list.splice(i, 1); continue; }
    if (state.phase !== 'playing') continue;
    const r = spec.r * Math.sqrt(tlArea(state, 'ballista'));
    for (const enemy of state.grid.query(bolt.x, bolt.y, r + 60, rigNear)) {
      if (!tlLive(enemy) || bolt.hits.has(enemy.id) || dist2(enemy.x, enemy.y - tlLift(enemy), bolt.x, bolt.y) > (enemy.radius + r) ** 2) continue;
      bolt.hits.add(enemy.id);
      const hx = Math.cos(bolt.a);
      const hy = Math.sin(bolt.a);
      const damage = bolt.damage * (enemy === bolt.aim ? 1 : spec.rest) * (tlBig(enemy) ? spec.boss : 1);
      if (!damageEnemy(state, enemy, damage, 'ballista', hx, hy, 0)) tlPush(enemy, hx, hy, spec.push);
      if (enemy === bolt.aim) castHit(state, { kind: 'nBolt', weapon: 'ballista' }, enemy.x, enemy.y, 34, 1, { a: bolt.a, power: 0.5 });
    }
    const boss = tlBoss(state);
    if (boss && !bolt.boss && dist2(boss.x, boss.y - 30, bolt.x, bolt.y) < (boss.radius + r) ** 2) { bolt.boss = true; damageBoss(state, bolt.damage * spec.boss, 'shot', 'ballista'); }
  }
}
function rigChain(state, fx, rig, first, links, spec, damage) {
  let x = rig.x;
  let y = rig.y - 62;
  let target = first;
  const seen = [];
  for (let i = 0; i < links && target; i++) {
    const ty = target.y - (target.kind === 'boss' ? 30 : tlLift(target)) - 6;
    fx.arcs.push({ id: rig.id * 97 + i, x0: x, y0: y, x1: target.x, y1: ty, t: state.t, k: 1 - i / (links + 2) });
    seen.push(target.id);
    if (target.kind === 'boss') damageBoss(state, damage * spec.boss, 'shot', 'pylon');
    else damageEnemy(state, target, damage * (tlBig(target) ? spec.boss : 1), 'pylon', 0, 0, 0);
    x = target.x;
    y = ty;
    target = tlNearest(state, x, y, spec.hop, enemy => seen.includes(enemy.id));
  }
  if (fx.arcs.length > 60) fx.arcs.splice(0, fx.arcs.length - 60);
}
function rigWire(state, a, b, damage, spec) {
  const key = `wire${Math.min(a.id, b.id)}`;
  const reach = Math.hypot(a.x - b.x, a.y - b.y) / 2;
  for (const enemy of state.grid.query((a.x + b.x) / 2, (a.y + b.y) / 2, reach + 50, rigNear)) {
    if (!tlLive(enemy) || distToSegment(enemy.x, enemy.y - tlLift(enemy), a.x, a.y - 30, b.x, b.y - 30) > 16 + enemy.radius || !tlAgain(state, enemy, key, spec.tick)) continue;
    damageEnemy(state, enemy, damage * (tlBig(enemy) ? spec.boss : 1), 'pylon', 0, 0, 0);
  }
  const boss = tlBoss(state);
  if (boss && distToSegment(boss.x, boss.y - 30, a.x, a.y - 30, b.x, b.y - 30) < 16 + boss.radius && tlAgain(state, boss, key, spec.tick)) damageBoss(state, damage * spec.boss, 'shot', 'pylon');
}
// 도는 빛줄기에 닿은 적: again초에 한 번씩. 반환: 맞힌 수
function rigSweep(state, x, y, a, len, half, damage, id, key, again, push, bossMul) {
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  let hits = 0;
  for (const enemy of state.grid.query(x + cos * len * 0.5, y + sin * len * 0.5, len * 0.5 + half + 50, rigNear)) {
    if (!tlLive(enemy)) continue;
    const dx = enemy.x - x;
    const dy = enemy.y - tlLift(enemy) - y;
    const along = dx * cos + dy * sin;
    if (along < 0 || along > len + enemy.radius || Math.abs(dy * cos - dx * sin) > half + enemy.radius * 0.7 || !tlAgain(state, enemy, key, again)) continue;
    hits++;
    if (!damageEnemy(state, enemy, tlBig(enemy) ? damage * bossMul : damage, id, cos, sin, 0)) tlPush(enemy, cos, sin, push);
    if (hits < 3) emit(state, 'toolHit', { id, x: Math.round(enemy.x), y: Math.round(enemy.y) });
  }
  const boss = tlBoss(state);
  if (boss) {
    const along = (boss.x - x) * cos + (boss.y - 30 - y) * sin;
    if (along > -boss.radius && along < len + boss.radius && Math.abs((boss.y - 30 - y) * cos - (boss.x - x) * sin) < half + boss.radius && tlAgain(state, boss, key, again)) { damageBoss(state, damage * bossMul, 'shot', id); hits++; }
  }
  return hits;
}

// ───────── 진화 ───────── 떼가 있는 곳에 저절로 나타난다
const rigCast = (id, look, make) => (state, tools, level, dt) => {
  const evo = evoSpec(state, id);
  const fx = ctFx(tools, `${id}Evo`, () => ({ cd: 0.5 }));
  if (!castReady(state, fx, dt)) return;
  const { player } = state;
  const area = Math.sqrt(tlArea(state, id));
  const spot = tlCrowd(state, player.x, player.y, evo.look, look);
  if (!spot) {
    fx.cd = 0.15;
    return;
  }
  if (!castTurn(state, tools)) return;
  castFire(state, fx, evo.every, id);
  make(state, tools, level, evo, area, spot);
};
export const RIG_EVO = Object.freeze({
  // 천궁: 내 자리에 큰 활이 나타나 당겨졌다가 나간다
  ballista: rigCast('ballista', 90, (state, tools, level, evo, area, spot) => {
    const { player } = state;
    const a = Math.atan2(spot.y - player.y + 16, spot.x - player.x);
    castAdd(state, tools, { kind: 'nBow', weapon: 'ballista', x: player.x, y: player.y - 16, a, at: state.t + evo.draw, arrows: evo.arrows, fan: evo.fan, len: evo.len, half: evo.half * area, hit: 0, damage: ctEvo(state, 'ballista', level, evo.hit), damage2: ctEvo(state, 'ballista', level, evo.hit2) });
    castStart(state, 'nBow', player.x, player.y);
  }),
  // 뇌옥: 떼를 기둥으로 에워싼다
  pylon: rigCast('pylon', 110, (state, tools, level, evo, area, spot) => {
    castSpots(state, spot, evo.jails, evo.look, evo.r * area).forEach((to, i) => castAdd(state, tools, { kind: 'nJail', weapon: 'pylon', t0: state.t + i * 0.2, x: Math.round(to.x), y: Math.round(to.y), on: state.t + evo.drop + i * 0.2, at: state.t + evo.drop + evo.hold + i * 0.2, r: evo.r * area, poles: evo.poles, next: 0, end: 0,
      damage: ctEvo(state, 'pylon', level, evo.tickHit), damage2: ctEvo(state, 'pylon', level, evo.hit) }));
    castStart(state, 'nJail', spot.x, spot.y);
  }),
  // 철옹성: 내 둘레에 선다(나를 따라다닌다)
  spikes: rigCast('spikes', 90, (state, tools, level, evo, area) => {
    const { player } = state;
    for (let i = 0; i < evo.walls; i++) castAdd(state, tools, { kind: 'nWall', weapon: 'spikes', x: player.x, y: player.y, on: state.t + evo.rise + i * 0.14, at: state.t + evo.rise + evo.hold + i * 0.14, r: (evo.r + evo.step * i) * area, thrust: evo.thrust * area, next: 0, end: 0, ring: i, last: i === evo.walls - 1,
      damage: ctEvo(state, 'spikes', level, evo.tickHit), damage2: ctEvo(state, 'spikes', level, evo.hit / evo.walls ** 0.4) });
    castStart(state, 'nWall', player.x, player.y);
  }),
  // 용광로: 떼 한가운데에 솟는다
  flamer: rigCast('flamer', 110, (state, tools, level, evo, area, spot) => {
    castAdd(state, tools, { kind: 'nPot', weapon: 'flamer', x: Math.round(spot.x), y: Math.round(spot.y), on: state.t + evo.rise, until: state.t + evo.rise + evo.time, a: state.rng.range(0, TL_TAU), dir: state.rng.sign(), jets: evo.jets, len: evo.len * area, half: evo.half * area, end: 0,
      damage: ctEvo(state, 'flamer', level, evo.hit), damage2: ctEvo(state, 'flamer', level, evo.blobHit) });
    castStart(state, 'nPot', spot.x, spot.y);
  }),
  // 백야: 내 머리 위에서 빛줄기가 뻗는다
  lamp: rigCast('lamp', 110, (state, tools, level, evo, area, spot) => {
    const { player } = state;
    castAdd(state, tools, { kind: 'nBeams', weapon: 'lamp', x: player.x, y: player.y - 24, on: state.t + 0.24, until: state.t + 0.24 + evo.time, a: Math.atan2(spot.y - player.y, spot.x - player.x) - evo.turn * 0.5, dir: 1, beams: evo.beams, len: evo.len, half: evo.half * area, flash: evo.flash * area, end: 0,
      damage: ctEvo(state, 'lamp', level, evo.hit), damage2: ctEvo(state, 'lamp', level, evo.flashHit) });
    castStart(state, 'nBeams', player.x, player.y);
  }),
});

// ───────── 잠깐 사는 것 ───────── true를 돌려주면 끝
export const RIG_STEP = Object.freeze({
  nRock(state, tools, item) {
    if (!item.hit && state.t >= item.at && state.phase === 'playing') {
      const spec = TOOL_SPEC.anvil;
      item.hit = true;
      const hits = castArea(state, item.x, item.y, item.r, item.r * 0.86, item.damage, 'anvil', { push: spec.push, stun: spec.stun, boss: spec.boss });
      castHit(state, item, item.x, item.y, item.r, hits, { power: 0.9 });
    }
    return state.t > item.at + 0.5;
  },
  nBow(state, tools, item) {
    const evo = evoSpec(state, 'ballista');
    const { player } = state;
    if (!item.hit) {
      item.x = player.x;
      item.y = player.y - 16;
      if (state.t < item.at || state.phase !== 'playing') return false;
      item.hit = 1;
      let hits = 0;
      for (let i = 0; i < item.arrows; i++) hits += castLine(state, item.x, item.y, item.a + (i - (item.arrows - 1) / 2) * item.fan, item.len, item.half, item.damage, 'ballista', { push: evo.push, toss: evo.toss, stun: evo.stun, boss: evo.boss });
      castHit(state, item, item.x + Math.cos(item.a) * 200, item.y + Math.sin(item.a) * 200, 200, hits, { a: item.a, power: 1.5 });
      return false;
    }
    if (item.hit === 1 && state.t >= item.at + evo.after && state.phase === 'playing') {
      item.hit = 2;
      for (let i = 0; i < item.arrows; i++) castLine(state, item.x, item.y, item.a + (i - (item.arrows - 1) / 2) * item.fan, item.len, item.half * 1.5, item.damage2, 'ballista', { push: evo.push * 0.5, boss: evo.boss });
    }
    return state.t > item.at + 0.7;
  },
  nJail(state, tools, item) {
    const evo = evoSpec(state, 'pylon');
    if (item.end) return state.t >= item.end;
    if (state.t < item.on || state.phase !== 'playing') return false;
    if (!item.set) {
      item.set = true;
      item.next = state.t;
      castHit(state, item, item.x, item.y, item.r, 0, { power: 0.7, set: true });
    }
    // 벽 안에 든 적은 나가지 못한다
    for (const enemy of state.grid.query(item.x, item.y, item.r + 40, rigNear)) {
      if (!tlLive(enemy) || enemy.midboss || enemy.moored) continue;
      const dx = enemy.x - item.x;
      const dy = enemy.y - item.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > item.r * 0.84 && d < item.r + enemy.radius) { enemy.x = item.x + (dx / d) * item.r * 0.82; enemy.y = item.y + (dy / d) * item.r * 0.82; }
    }
    if (state.t < item.at) {
      if (state.t < item.next) return false;
      item.next += evo.tick;
      item.tickAt = state.t;
      castArea(state, item.x, item.y, item.r, item.r * 0.9, item.damage, 'pylon', { boss: evo.boss });
      return false;
    }
    const hits = castArea(state, item.x, item.y, item.r * 1.1, item.r, item.damage2, 'pylon', { push: evo.push, toss: evo.toss, stun: evo.stun, boss: evo.boss });
    castHit(state, item, item.x, item.y, item.r * 1.1, hits, { power: 1.6, last: true });
    item.end = state.t + 0.5;
    return false;
  },
  nWall(state, tools, item) {
    const evo = evoSpec(state, 'spikes');
    const { player } = state;
    if (item.end) return state.t >= item.end;
    item.x = player.x;
    item.y = player.y;
    if (state.t < item.on || state.phase !== 'playing') return false;
    const first = !item.set;
    if (first) { item.set = true; item.next = state.t; castHit(state, item, item.x, item.y, item.r, 0, { power: 0.6, set: true }); }
    // 벽은 안의 적을 밖으로 밀어낸다
    for (const enemy of state.grid.query(item.x, item.y, item.r + 50, rigNear)) {
      if (!tlLive(enemy) || enemy.midboss || enemy.moored) continue;
      const dx = enemy.x - item.x;
      const dy = enemy.y - item.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < item.r + enemy.radius * 0.6) { const go = Math.min(item.r + enemy.radius * 0.6 - d, 900 / 60); enemy.x += (dx / d) * go; enemy.y += (dy / d) * go; }
    }
    if (state.t < item.at) {
      if (state.t < item.next) return false;
      item.next += evo.tick;
      castArea(state, item.x, item.y, item.r + 26, item.r + 22, item.damage, 'spikes', { boss: evo.boss });
      return false;
    }
    const far = item.last ? item.thrust : item.r + 60;
    const hits = castArea(state, item.x, item.y, far, far * 0.9, item.damage2, 'spikes', { push: evo.push, stun: evo.stun, toss: evo.toss, boss: evo.boss });
    castHit(state, item, item.x, item.y, far, hits, { power: 1.3, last: true });
    item.far = far;
    item.end = state.t + 0.4;
    return false;
  },
  nPot(state, tools, item, dt) {
    const evo = evoSpec(state, 'flamer');
    if (item.end) return state.t >= item.end;
    if (state.t < item.on || state.phase !== 'playing') return false;
    if (!item.set) { item.set = true; castHit(state, item, item.x, item.y, 90, castArea(state, item.x, item.y, 90, 80, item.damage, 'flamer', { push: 120, toss: 30, boss: evo.boss }), { power: 0.9, set: true }); }
    if (state.t < item.until) {
      item.a = wrapAngle(item.a + evo.spin * item.dir * dt);
      for (let i = 0; i < item.jets; i++) rigSweep(state, item.x, item.y - 22, item.a + (i / item.jets) * TL_TAU, item.len, item.half, item.damage, 'flamer', `pot${item.id}`, evo.again, evo.push, evo.boss);
      return false;
    }
    for (let i = 0; i < evo.blobs; i++) {
      const a = item.a + (i / evo.blobs) * TL_TAU;
      const far = state.rng.range(evo.from, evo.to);
      castAdd(state, tools, { kind: 'nBlob', weapon: 'flamer', x0: item.x, y0: item.y - 40, x: item.x + Math.cos(a) * far, y: item.y + Math.sin(a) * far * 0.84, at: state.t + 0.34 + (i % 3) * 0.07, r: evo.blobR * Math.sqrt(tlArea(state, 'flamer')), damage: item.damage2 });
    }
    castHit(state, item, item.x, item.y, 120, castArea(state, item.x, item.y, 120, 104, item.damage2, 'flamer', { push: 260, toss: evo.toss, boss: evo.boss }), { power: 1.4, last: true });
    item.end = state.t + 0.4;
    return false;
  },
  nBlob(state, tools, item) {
    if (state.t < item.at) return false;
    const evo = evoSpec(state, 'flamer');
    castHit(state, item, item.x, item.y, item.r, castArea(state, item.x, item.y, item.r, item.r * 0.86, item.damage, 'flamer', { push: evo.push, toss: evo.toss * 0.7, boss: evo.boss }), { power: 0.7 });
    return true;
  },
  nBeams(state, tools, item, dt) {
    const evo = evoSpec(state, 'lamp');
    const { player } = state;
    if (item.end) return state.t >= item.end;
    item.x = player.x;
    item.y = player.y - 24;
    if (state.t < item.on || state.phase !== 'playing') return false;
    if (state.t < item.until) {
      item.a = wrapAngle(item.a + (evo.turn / (item.until - item.on)) * dt);
      for (let i = 0; i < item.beams; i++) rigSweep(state, item.x, item.y, item.a + (i / item.beams) * TL_TAU, item.len, item.half, item.damage, 'lamp', `night${item.id}`, 0.5, evo.push * 0.4, evo.boss);
      return false;
    }
    const hits = castArea(state, item.x, item.y, item.flash, item.flash * 0.9, item.damage2, 'lamp', { push: evo.push, stun: evo.stun, boss: evo.boss });
    castHit(state, item, item.x, item.y, item.flash, hits, { power: 1.5, last: true });
    item.end = state.t + 0.45;
    return false;
  },
});
