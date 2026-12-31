// 늘 떠 있는 진화 무기의 움직임(수치 kit.js EVO_SPEC, 이름 KIT_EVOLVED): 용 · 태풍 · 천검 · 행성, 그리고 월광과 화산.
// 한 방짜리(일섬 · 해일 · 천벌 …)는 armory.js, 캐릭터 무기는 charTools.js.
// v0.31 오너 테스트 #10: "그 무기에 속성만 입힌 것 같아. 이거 진화해서 쓰고 싶다는 느낌을 줘야 돼."
// → 바탕 무기의 움직임을 이어받지 않는다. 수호진은 용이 되어 날아다니고, 지뢰는 화산이 되어 터진다.
// 늘 떠 있는 것은 tools 아래 제자리에, 나타났다 사라지는 것은 tools.casts에 산다(casts.js). 난수는 state.rng만 쓴다.
import { PIO_WEAPONS } from './config.js';
import { SEA_THROW, TOOL_SPEC, evoSpec, fusedEl, isAwake } from './kit.js';
import { clamp, dist2, lerp, wrapAngle } from './math.js';
import { damageEnemy, damageBoss } from './damage.js';
import { forgeMore } from './items.js';
import { castAdd, castArea, castFire, castHit, castReady, castStart, castTurn } from './casts.js';
import { seaLead } from './seaArms.js';
import { TL_TAU, tlAgain, tlArea, tlBig, tlBlast, tlBoss, tlCrowd, tlDamage, tlHitBoss, tlLevel, tlLift, tlLive, tlNearest, tlPace, tlPush, tlSweepHits, tlToss } from './toolBase.js';

const evoNear = [];
// 5단계 피해 × 진화 한 방(EVO_SPEC.hit)
const evoDamage = (state, id, base, hit) => tlDamage(state, id, base) * hit;

// 늘 떠 있는 것의 자리 이름: 첫째 · 각성한 뒤의 둘째
const EVO_PAIR = Object.freeze({ coil: ['dragon', 'dragon2'], top: ['storm', 'storm2'] });
// 지금 떠 있는 용 · 태풍(그림용): 하나 또는 둘
export function evoAlive(state, id) {
  if (!state.tools || !fusedEl(state, id)) return [];
  return EVO_PAIR[id].slice(0, isAwake(state, id) ? 2 : 1).map(key => state.tools[id][key]).filter(Boolean);
}

// ── 매 틱: 진화한 무기마다 하나 ──
export const EVO_RUN = Object.freeze({
  // 각성하면 둘이 된다. 둘째는 첫째가 쫓지 않는 떼를 맡는다(그림은 evoAlive가 주는 것을 차례로 그린다)
  coil(state, tools, level, dt) {
    const { heads } = evoSpec(state, 'coil');
    for (let i = 0; i < heads; i++) evoDragon(state, tools, level, dt, EVO_PAIR.coil[i], i && tools.coil.dragon);
  },
  top(state, tools, level, dt) {
    const { storms } = evoSpec(state, 'top');
    for (let i = 0; i < storms; i++) evoStorm(state, tools, level, dt, EVO_PAIR.top[i], i && tools.top.storm);
  },
  // 월광: 커다란 초승달 칼날을 떼 쪽으로 던진다
  boomerang(state, tools, level, dt) {
    const evo = evoSpec(state, 'boomerang');
    const fx = tools.boomerang;
    fx.list.length = 0;
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const spot = tlCrowd(state, player.x, player.y, evo.look, evo.r * 1.3);
    if (!spot) {
      fx.cd = 0.2;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every, 'boomerang');
    fx.side = fx.side === 1 ? -1 : 1;
    const area = tlArea(state, 'boomerang');
    for (let i = 0; i < evo.moons; i++) castAdd(state, tools, { // 각성: 좌우로 벌어져 나가는 둘
      kind: 'moon', weapon: 'boomerang', x: player.x, y: player.y - 14, ox: player.x, oy: player.y - 14, a: Math.atan2(spot.y - player.y, spot.x - player.x) + (evo.moons > 1 ? (i ? 0.3 : -0.3) : 0), side: i ? 1 : evo.moons > 1 ? -1 : fx.side, t: 0, far: evo.far * Math.sqrt(area), back: false, v: 0, vx: 0, vy: 0,
      r: evo.r * area, hits: new Set(), bossAt: -9, damage: evoDamage(state, 'boomerang', tlLevel(TOOL_SPEC.boomerang.damage, level), evo.hit),
    });
    castStart(state, 'moon', player.x, player.y);
  },
  // 천검: 칼들이 내 둘레를 돌며 커졌다 작아진다. 가장 커진 순간 사방으로 뻗어 나간다(thrust)
  hoop(state, tools, level, dt) {
    const evo = evoSpec(state, 'hoop');
    const fx = tools.hoop;
    fx.list.length = 0;
    const { player } = state;
    const ring = fx.ring || (fx.ring = { id: ++tools.seq, t: 0, r: evo.min, a: 0, x: player.x, y: player.y, turn: 0 });
    const area = tlArea(state, 'hoop');
    ring.t += dt / tlPace(state, 'hoop');
    ring.a = wrapAngle(ring.a + evo.spin * dt);
    ring.x = player.x;
    ring.y = player.y - 8;
    ring.r = (evo.min + (evo.max - evo.min) * (0.5 - 0.5 * Math.cos((ring.t * TL_TAU) / evo.breath))) * Math.sqrt(area);
    if (state.phase !== 'playing') return;
    const base = tlLevel(TOOL_SPEC.hoop.damage, level);
    const damage = evoDamage(state, 'hoop', base, evo.hit);
    const again = evo.again * tlPace(state, 'hoop');
    const band = evo.band * Math.sqrt(area);
    for (const enemy of state.grid.query(ring.x, ring.y, ring.r + band + 50, evoNear)) {
      if (!tlLive(enemy)) continue;
      const dx = enemy.x - ring.x;
      const dy = enemy.y - tlLift(enemy) - ring.y;
      const d = Math.hypot(dx, dy) || 1;
      if (Math.abs(d - ring.r) > band + enemy.radius * 0.8 || !tlAgain(state, enemy, ring.id, again)) continue;
      if (!damageEnemy(state, enemy, damage, 'hoop', dx / d, dy / d, 0)) tlPush(enemy, dx / d, dy / d, evo.push);
    }
    const boss = tlBoss(state);
    if (boss && Math.abs(Math.hypot(boss.x - ring.x, boss.y - 30 - ring.y) - ring.r) < band + boss.radius && tlAgain(state, boss, ring.id, again)) damageBoss(state, damage * evo.boss, 'shot', 'hoop');
    // 한 번 부풀 때마다 한 번 뻗는다
    const turn = Math.floor(ring.t / evo.breath + 0.5);
    if (turn <= ring.turn) return;
    ring.turn = turn;
    if (!tlNearest(state, player.x, player.y, ring.r + evo.thrust + 40)) return;
    castAdd(state, tools, { kind: 'thrust', weapon: 'hoop', x: ring.x, y: ring.y, a: ring.a, r: ring.r, to: ring.r + evo.thrust * Math.sqrt(area), k: 0, hits: new Set(), boss: false, struck: 0, damage: evoDamage(state, 'hoop', base, evo.thrustHit) });
    castStart(state, 'thrust', ring.x, ring.y);
  },
  // 화산: 걷는 길에 분화구가 생긴다. 바다에서는 배가 갈 자리에서 솟는다
  landmine(state, tools, level, dt) {
    const evo = evoSpec(state, 'landmine');
    const fx = tools.landmine;
    fx.list.length = 0;
    fx.cd = Math.max(0, fx.cd - dt);
    const { player } = state;
    if (fx.cd > 0 || state.phase !== 'playing' || (!state.voyage && Math.hypot(player.vx, player.vy) < TOOL_SPEC.landmine.walk)) return;
    const vents = tools.casts.filter(item => item.kind === 'vent' && !item.goneAt);
    let at = player;
    if (state.voyage) {
      const spot = tlCrowd(state, player.x, player.y, SEA_THROW, evo.r, vents) || tlCrowd(state, player.x, player.y, SEA_THROW, evo.r);
      if (!spot) return;
      at = seaLead(state, spot, evo.arm);
    } else if (vents.some(item => dist2(item.x, item.y, player.x, player.y) < evo.spacing ** 2)) return;
    castFire(state, fx, evo.every, 'landmine');
    if (vents.length >= evo.max) vents[0].holdAt = state.t; // 넘치면 가장 오래된 것이 먼저 터진다
    const area = tlArea(state, 'landmine');
    const base = tlLevel(TOOL_SPEC.landmine.damage, level);
    castAdd(state, tools, {
      kind: 'vent', weapon: 'landmine', x: Math.round(at.x), y: Math.round(at.y + 6), armAt: state.t + evo.arm, holdAt: state.t + evo.hold, goneAt: 0, boomAt: 0,
      r: evo.r * area, bombR: evo.bombR * area, damage: evoDamage(state, 'landmine', base, evo.hit), bombDamage: evoDamage(state, 'landmine', base, evo.bombHit),
    });
    castStart(state, 'vent', at.x, at.y);
  },
  // 행성: 큰 행성 둘이 마주 보고 돈다. ★3이면 셋
  orbit(state, tools, level, dt) {
    const evo = evoSpec(state, 'orbit');
    const { player } = state;
    if (state.orbiters) state.orbiters.length = 0;
    const sky = tools.sky || (tools.sky = { a: 0, list: [] });
    const count = evo.planets + forgeMore(state, 'orbit');
    while (sky.list.length < count) sky.list.push({ id: ++tools.seq, x: player.x, y: player.y, r: evo.r, ring: sky.list.length % 2 === 1 });
    if (sky.list.length > count) sky.list.length = count;
    const area = tlArea(state, 'orbit');
    sky.a = wrapAngle(sky.a + evo.spin * dt);
    const damage = evoDamage(state, 'orbit', tlLevel(PIO_WEAPONS.orbit.damage, level), evo.hit);
    const again = evo.again * tlPace(state, 'orbit');
    sky.list.forEach((orb, i) => {
      const a = sky.a + (i / sky.list.length) * TL_TAU;
      orb.a = a;
      const far = evo.far * (0.5 + 0.5 * area);
      orb.x = player.x + Math.cos(a) * far;
      orb.y = player.y - 14 + Math.sin(a) * far;
      orb.r = evo.r * area;
      if (state.phase !== 'playing') return;
      for (const enemy of state.grid.query(orb.x, orb.y, orb.r + 50, evoNear)) {
        if (!tlLive(enemy)) continue;
        const dx = enemy.x - orb.x;
        const dy = enemy.y - tlLift(enemy) - orb.y;
        if (dx * dx + dy * dy > (orb.r + enemy.radius) ** 2 || !tlAgain(state, enemy, orb.id, again)) continue;
        // 도는 쪽 앞으로 쳐 낸다
        const hx = Math.cos(a) * 0.6 - Math.sin(a) * 0.8;
        const hy = Math.sin(a) * 0.6 + Math.cos(a) * 0.8;
        if (!damageEnemy(state, enemy, damage, 'orbit', hx, hy, 0)) tlPush(enemy, hx, hy, evo.push);
      }
      const boss = tlBoss(state);
      if (boss && dist2(boss.x, boss.y - 30, orb.x, orb.y) < (orb.r + boss.radius) ** 2 && tlAgain(state, boss, orb.id, again)) damageBoss(state, damage, 'shot', 'orbit');
    });
  },
});

// ── 용 ── 머리가 떼를 쫓아 크게 휘어 날고, 몸 마디는 머리가 지나간 길을 그대로 따라온다
function evoDragon(state, tools, level, dt, key, other) {
  const evo = evoSpec(state, 'coil');
  const fx = tools.coil;
  const { player } = state;
  const d = fx[key] || (fx[key] = { id: ++tools.seq, x: player.x, y: player.y + (other ? 70 : -70), a: 0, path: [], seg: [], breath: 0, cd: 1.1, tick: 0, pickAt: 0, tx: player.x, ty: player.y, busy: false });
  const live = state.phase === 'playing';
  if (state.t >= d.pickAt) {
    d.pickAt = state.t + 0.35;
    const spot = tlCrowd(state, player.x, player.y, evo.look, other ? 110 : 64, other ? [{ x: other.tx, y: other.ty }] : null);
    d.busy = Boolean(spot);
    if (spot) {
      d.tx = spot.x;
      d.ty = spot.y;
    }
  }
  if (!d.busy) { // 적이 없으면 내 둘레를 돈다
    const a = state.t * 1.9 + (other ? Math.PI : 0);
    d.tx = player.x + Math.cos(a) * 116;
    d.ty = player.y - 24 + Math.sin(a) * 92;
  }
  const away = dist2(d.x, d.y, player.x, player.y);
  const far = away > evo.leash ** 2;
  if (away > 700 ** 2) { // 되부름 · 순간이동 뒤에는 곁에서 다시 시작한다
    d.x = player.x;
    d.y = player.y - 70;
    d.path.length = 0;
  }
  // 과녁을 지나치면 그대로 조금 더 날다가 크게 돌아온다(코앞에서는 덜 꺾는다)
  const close = !far && dist2(d.x, d.y, d.tx, d.ty) < 50 ** 2;
  const want = far ? Math.atan2(player.y - d.y, player.x - d.x) : Math.atan2(d.ty - d.y, d.tx - d.x);
  const turn = evo.turn * (far ? 1.6 : close ? 0.2 : 1) * dt;
  d.a = wrapAngle(d.a + clamp(wrapAngle(want - d.a), -turn, turn));
  const v = evo.speed * (far ? 1.45 : d.breath > 0 ? 0.62 : 1);
  d.x += Math.cos(d.a) * v * dt;
  d.y += Math.sin(d.a) * v * dt;
  // 5.5px마다 지나온 길을 적는다: 빠르기가 달라져도 마디 사이가 벌어지지 않는다
  const { path } = d;
  const n = path.length;
  if (!n || dist2(path[n - 2], path[n - 1], d.x, d.y) >= 5.5 ** 2) path.push(d.x, d.y);
  if (path.length > (evo.seg * evo.step + 90) * 2) path.splice(0, 160);
  const last = path.length / 2 - 1;
  for (let i = 0; i < evo.seg; i++) {
    const at = Math.max(0, last - i * evo.step) * 2;
    const seg = d.seg[i] || (d.seg[i] = { x: d.x, y: d.y });
    seg.x = i ? path[at] : d.x;
    seg.y = i ? path[at + 1] : d.y;
  }
  if (!live) return;
  const base = tlLevel(TOOL_SPEC.coil.damage, level);
  const damage = evoDamage(state, 'coil', base, evo.hit);
  const area = tlArea(state, 'coil');
  const again = evo.again * tlPace(state, 'coil');
  const r = evo.r * area;
  for (const seg of d.seg) {
    for (const enemy of state.grid.query(seg.x, seg.y, r + 40, evoNear)) {
      if (!tlLive(enemy)) continue;
      const dx = enemy.x - seg.x;
      const dy = enemy.y - tlLift(enemy) - seg.y;
      if (dx * dx + dy * dy > (r + enemy.radius) ** 2 || !tlAgain(state, enemy, d.id, again)) continue;
      const q = Math.hypot(dx, dy) || 1;
      damageEnemy(state, enemy, damage, 'dragon', dx / q, dy / q, enemy.midboss || enemy.elite ? 0 : 5);
    }
  }
  const boss = tlBoss(state);
  if (boss && d.seg.some(seg => dist2(boss.x, boss.y - 30, seg.x, seg.y) < (r + boss.radius) ** 2) && tlAgain(state, boss, d.id, again)) damageBoss(state, damage, 'shot', 'dragon');
  // 숨결: 머리 앞에 적이 있을 때만
  const range = evo.range * area;
  const inCone = (x, y, pad) => {
    const dx = x - d.x;
    const dy = y - d.y;
    const q = Math.hypot(dx, dy) || 1;
    return q < range + pad && Math.abs(wrapAngle(Math.atan2(dy, dx) - d.a)) < evo.half + Math.min(1.1, pad / q);
  };
  if (d.breath > 0) {
    d.breath -= dt;
    d.tick -= dt;
    if (d.tick > 0) return;
    d.tick += evo.tick;
    const fire = evoDamage(state, 'coil', base, evo.breathHit);
    for (const enemy of state.grid.query(d.x, d.y, range + 40, evoNear)) if (tlLive(enemy) && inCone(enemy.x, enemy.y - tlLift(enemy), enemy.radius)) damageEnemy(state, enemy, fire, 'breath', 0, 0, 0);
    if (boss && inCone(boss.x, boss.y - 30, boss.radius)) damageBoss(state, fire, 'shot', 'breath');
    return;
  }
  d.cd -= dt;
  if (d.cd > 0) return;
  let ahead = Boolean(boss) && inCone(boss.x, boss.y - 30, boss.radius);
  if (!ahead) for (const enemy of state.grid.query(d.x, d.y, range * 0.8, evoNear)) if (tlLive(enemy) && inCone(enemy.x, enemy.y, enemy.radius)) { ahead = true; break; }
  if (!ahead) return;
  d.breath = evo.breath;
  d.tick = 0;
  d.cd = evo.every * tlPace(state, 'coil');
  castStart(state, 'breath', d.x, d.y, { a: d.a });
}

// ── 태풍 ── 떼를 쫓아다니며 둘레를 빨아들인다. 가운데에 든 작은 적은 떠올라 함께 돈다
function evoStorm(state, tools, level, dt, key, other) {
  const evo = evoSpec(state, 'top');
  const fx = tools.top;
  fx.list.length = 0;
  const { player } = state;
  const s = fx[key] || (fx[key] = { id: ++tools.seq, x: player.x + (other ? -40 : 40), y: player.y - 20, vx: 0, vy: 0, tx: player.x, ty: player.y, pickAt: 0, tick: 0, core: evo.core, pull: evo.pull });
  const area = tlArea(state, 'top');
  s.core = evo.core * area;
  s.pull = evo.pull * area;
  if (state.t >= s.pickAt) {
    s.pickAt = state.t + 0.3;
    const spot = tlCrowd(state, player.x, player.y, evo.look, s.pull * 0.8, other ? [{ x: other.tx, y: other.ty }] : null);
    const a = state.t * 0.8 + (other ? Math.PI : 0);
    s.tx = spot ? spot.x : player.x + Math.cos(a) * 90;
    s.ty = spot ? spot.y : player.y + Math.sin(a) * 70;
  }
  const away = dist2(s.x, s.y, player.x, player.y);
  const dx = s.tx - s.x;
  const dy = s.ty - s.y;
  const d = Math.hypot(dx, dy) || 1;
  const v = Math.min(evo.speed * (away > 330 ** 2 ? 3.4 : 1), d * 4);
  const ease = Math.min(1, 5 * dt);
  s.vx += ((dx / d) * v - s.vx) * ease;
  s.vy += ((dy / d) * v - s.vy) * ease;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  if (state.phase !== 'playing') return;
  s.tick -= dt;
  const bite = s.tick <= 0;
  if (bite) s.tick += evo.tick * tlPace(state, 'top');
  const damage = evoDamage(state, 'top', tlLevel(TOOL_SPEC.top.damage, level), evo.hit);
  let caught = 0;
  for (const enemy of state.grid.query(s.x, s.y, s.pull + 40, evoNear)) {
    if (!tlLive(enemy)) continue;
    const ex = s.x - enemy.x;
    const ey = s.y - (enemy.y - tlLift(enemy));
    const q = Math.hypot(ex, ey) || 1;
    if (q > s.pull + enemy.radius * 0.4) continue;
    if (!enemy.midboss) {
      const heavy = enemy.elite || enemy.radius > 18 ? 0.28 : 1;
      const k = evo.force * heavy * dt * (0.55 + 0.45 * (1 - q / s.pull));
      const spin = evo.spin * heavy * dt * clamp(1.15 - q / s.pull, 0, 1);
      if (q > 24) {
        enemy.x += (ex / q) * Math.min(q - 20, k);
        enemy.y += (ey / q) * Math.min(q - 20, k);
      }
      enemy.x -= (ey / q) * spin;
      enemy.y += (ex / q) * spin;
      if (q < s.core * 0.9) tlToss(state, enemy, evo.toss * (0.6 + 0.4 * ((enemy.id % 5) / 4)), 0.62);
    }
    if (q > s.core * 1.12 + enemy.radius) continue;
    if (!(state.t - enemy.stormT < evo.fresh)) { // 처음 휩쓸렸다(오래 벗어났다 다시 들어와도)
      enemy.stormT = state.t;
      caught++;
      damageEnemy(state, enemy, (damage / evo.hit) * evo.grab, 'storm', -ex / q, -ey / q, 0);
      continue;
    }
    enemy.stormT = state.t;
    if (bite) damageEnemy(state, enemy, tlBig(enemy) ? damage * evo.boss : damage, 'storm', 0, 0, 0);
  }
  if (caught >= 3 && state.t > (s.crashAt || 0)) { // 떼를 덮치는 순간마다 한 번(소리 · 부스러기)
    s.crashAt = state.t + 0.3;
    castHit(state, { kind: 'storm', weapon: 'top' }, s.x, s.y, s.core, caught, { power: 1.2 });
  }
  if (bite) tlHitBoss(state, s.x, s.y, s.core, damage * evo.boss, 'storm');
}

// ── 나타났다 사라지는 것들: 매 틱 움직인다. true = 끝 ──
export const EVO_STEP = Object.freeze({
  moon(state, tools, item, dt) {
    const evo = evoSpec(state, 'boomerang');
    const { player } = state;
    const px = item.x;
    const py = item.y;
    item.t += dt;
    if (!item.back) {
      const k = Math.min(1, item.t / evo.out);
      const out = item.far * (1 - (1 - k) ** 2);
      const bend = Math.sin(k * Math.PI * 0.5) * 54 * item.side;
      item.x = item.ox + Math.cos(item.a) * out - Math.sin(item.a) * bend;
      item.y = item.oy + Math.sin(item.a) * out + Math.cos(item.a) * bend;
      if (k >= 1) {
        item.back = true;
        item.v = 140;
        item.bossAt = -9;
        item.hits.clear();
      }
    } else {
      item.v = Math.min(800, item.v + 1500 * dt);
      const dx = player.x - item.x;
      const dy = player.y - 14 - item.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 26 || item.t > 5) return true;
      item.x += (dx / d) * Math.min(d, item.v * dt);
      item.y += (dy / d) * Math.min(d, item.v * dt);
    }
    if (dt > 0) {
      item.vx = (item.x - px) / dt;
      item.vy = (item.y - py) / dt;
    }
    tlSweepHits(state, item, item.r, item.damage, 'boomerang', 0, 9, evo.push, evo.boss);
    return false;
  },
  vent(state, tools, item) {
    const evo = evoSpec(state, 'landmine');
    if (item.goneAt) return state.t >= item.goneAt;
    if (state.phase !== 'playing' || state.t < item.armAt || (state.t < item.holdAt && !tlNearest(state, item.x, item.y, evo.near)) || !castTurn(state, tools)) return false;
    item.boomAt = state.t;
    item.goneAt = state.t + evo.span + 0.5;
    const hits = castArea(state, item.x, item.y, item.r, item.r * 0.88, item.damage, 'landmine', { push: evo.push, toss: evo.toss });
    castHit(state, item, item.x, item.y, item.r, hits, { power: 1.6 });
    const turn = state.rng.range(0, TL_TAU);
    for (let i = 0; i < evo.bombs; i++) {
      const a = turn + i * 2.39996;
      const far = evo.from + (evo.to - evo.from) * Math.sqrt((i + 0.5) / evo.bombs);
      const t0 = state.t + 0.06 + (i / evo.bombs) * evo.span;
      castAdd(state, tools, { kind: 'lava', weapon: 'landmine', t0, x: item.x, y: item.y, x0: item.x, y0: item.y, x1: item.x + Math.cos(a) * far, y1: item.y + Math.sin(a) * far * 0.86, k: 0, r: item.bombR, damage: item.bombDamage });
    }
    return false;
  },
  lava(state, tools, item) {
    item.k = clamp((state.t - item.t0) / 0.52, 0, 1);
    item.x = lerp(item.x0, item.x1, item.k);
    item.y = lerp(item.y0, item.y1, item.k);
    if (item.k < 1) return false;
    const hits = tlBlast(state, item.x, item.y, item.r, item.damage, 'landmine', 90);
    castHit(state, item, item.x, item.y, item.r, hits, { power: 0.6 });
    return true;
  },
  // 뻗어 나가는 칼들: 지나간 자리의 적을 한 번씩 꿰뚫는다
  thrust(state, tools, item, dt) {
    const evo = evoSpec(state, 'hoop');
    if (state.phase !== 'playing') return false;
    const from = lerp(item.r, item.to, item.k);
    item.k = Math.min(1, item.k + dt / evo.thrustFor);
    const to = lerp(item.r, item.to, item.k);
    for (const enemy of state.grid.query(item.x, item.y, to + 60, evoNear)) {
      if (!tlLive(enemy) || item.hits.has(enemy.id)) continue;
      const dx = enemy.x - item.x;
      const dy = enemy.y - tlLift(enemy) - item.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < from - 30 || d > to + 20 + enemy.radius * 0.6) continue;
      item.hits.add(enemy.id);
      item.struck++;
      if (!damageEnemy(state, enemy, tlBig(enemy) ? item.damage * evo.boss : item.damage, 'hoop', dx / d, dy / d, 0)) tlPush(enemy, dx / d, dy / d, evo.push * 1.3);
    }
    const boss = tlBoss(state);
    if (boss && !item.boss && Math.abs(Math.hypot(boss.x - item.x, boss.y - 30 - item.y) - to) < 40 + boss.radius) {
      item.boss = true;
      item.struck++;
      damageBoss(state, item.damage * evo.boss, 'shot', 'hoop');
    }
    if (!item.rang && item.k > 0.3) {
      item.rang = true;
      castHit(state, item, item.x, item.y, to, item.struck, { a: item.a, power: 1.4 });
    }
    return item.k >= 1;
  },
});
