// v0.31 진화한 무기 열셋의 움직임(수치 kit.js EVO_SPEC, 이름 KIT_EVOLVED, 그림 render/castArt.js · castFx.js).
// 오너 테스트 #10: "아직도 속성을 모아 진화했을 때 그냥 그 무기에 속성만 입힌 것 같아. 이거 진화해서 쓰고 싶다는 느낌을 줘야 돼."
// → 바탕 무기의 움직임을 이어받지 않는다. 모기향은 용이 되어 날아다니고, 비눗방울은 고래가 되어 솟아오르고, 지뢰는 화산이 되어 터진다.
// 늘 떠 있는 것(용 · 토네이도 · 훌라후프 · 해와 달)은 tools 아래 제자리에, 나타났다 사라지는 것은 tools.casts에 산다(casts.js). 난수는 state.rng만 쓴다.
import { PIO_WEAPONS } from './config.js';
import { TOOL_SPEC, evoSpec, KIT_FIREFLY } from './kit.js';
import { clamp, dist2, lerp, wrapAngle } from './math.js';
import { damageEnemy, damageBoss } from './damage.js';
import { gearMult } from './items.js';
import { castAdd, castArea, castFire, castHit, castPatch, castReady, castStart, castTurn } from './casts.js';
import { TL_TAU, tlAgain, tlBig, tlBlast, tlBoss, tlCrowd, tlDamage, tlHitBoss, tlLevel, tlLift, tlLive, tlNearest, tlPace, tlPush, tlStun, tlSweepHits, tlToss } from './toolBase.js';

const evoNear = [];
const evoArea = state => gearMult(state, 'area');
// 5단계 피해 × 진화 한 방(EVO_SPEC.hit)
const evoDamage = (state, id, base, hit) => tlDamage(state, id, base) * hit;

// ── 매 틱: 진화한 무기마다 하나 ──
export const EVO_RUN = Object.freeze({
  // 거인의 손: 떼가 모인 곳 양옆에서 마주친다
  swatter(state, tools, level, dt) {
    const evo = evoSpec(state, 'swatter');
    const fx = tools.swatter;
    fx.swings.length = 0;
    if (!castReady(state, fx, dt)) return;
    const spot = tlCrowd(state, state.player.x, state.player.y, evo.look, evo.rx * 0.8);
    if (!spot) {
      fx.cd = 0.15;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every);
    const area = evoArea(state);
    castAdd(state, tools, { kind: 'hands', weapon: 'swatter', x: spot.x, y: spot.y, at: state.t + evo.windup, rx: evo.rx * area, ry: evo.ry * area, hit: false, damage: evoDamage(state, 'swatter', tlLevel(TOOL_SPEC.swatter.damage, level), evo.hit) });
  },
  coil: (state, tools, level, dt) => evoDragon(state, tools, level, dt),
  // 소독차: 번갈아 왼쪽 · 오른쪽에서 달려온다
  spray(state, tools, level, dt) {
    const evo = evoSpec(state, 'spray');
    const fx = tools.spray;
    fx.live = false;
    fx.on = 0;
    if (!castReady(state, fx, dt)) return;
    const { player, world } = state;
    const spot = tlCrowd(state, player.x, player.y, evo.look, 100);
    if (!spot) {
      fx.cd = 0.2;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every);
    fx.dir = fx.dir === 1 ? -1 : 1;
    const area = evoArea(state);
    const base = tlLevel(TOOL_SPEC.spray.damage, level);
    const item = castAdd(state, tools, {
      kind: 'truck', weapon: 'spray', x: spot.x - fx.dir * evo.run * 0.5, y: clamp(spot.y + 8, 50, world.height - 30), dir: fx.dir, vx: fx.dir * evo.speed, vy: 0, left: evo.run, fogAt: 0,
      r: evo.r * area, hits: new Set(), bossAt: -9, damage: evoDamage(state, 'spray', base, evo.hit), fogDamage: evoDamage(state, 'spray', base, evo.fogHit), fogR: evo.fogR * area,
    });
    castStart(state, 'truck', spot.x, item.y);
  },
  top: (state, tools, level, dt) => evoStorm(state, tools, level, dt),
  // 초승달: 떼 쪽으로 크게 던진다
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
    castFire(state, fx, evo.every);
    fx.side = fx.side === 1 ? -1 : 1;
    const area = evoArea(state);
    castAdd(state, tools, {
      kind: 'moon', weapon: 'boomerang', x: player.x, y: player.y - 14, ox: player.x, oy: player.y - 14, a: Math.atan2(spot.y - player.y, spot.x - player.x), side: fx.side, t: 0, far: evo.far * Math.sqrt(area), back: false, v: 0, vx: 0, vy: 0,
      r: evo.r * area, hits: new Set(), bossAt: -9, damage: evoDamage(state, 'boomerang', tlLevel(TOOL_SPEC.boomerang.damage, level), evo.hit),
    });
    castStart(state, 'moon', player.x, player.y);
  },
  // 훌라후프: 내 둘레에서 커졌다 작아진다. 고리에 닿은 적이 다치고 바깥으로 밀린다
  hoop(state, tools, level, dt) {
    const evo = evoSpec(state, 'hoop');
    const fx = tools.hoop;
    fx.list.length = 0;
    const { player } = state;
    const ring = fx.ring || (fx.ring = { id: ++tools.seq, t: 0, r: evo.min, a: 0, x: player.x, y: player.y });
    ring.t += dt;
    ring.a = wrapAngle(ring.a + evo.spin * dt);
    ring.x = player.x;
    ring.y = player.y - 8;
    ring.r = (evo.min + (evo.max - evo.min) * (0.5 - 0.5 * Math.cos((ring.t * TL_TAU) / evo.breath))) * evoArea(state);
    if (state.phase !== 'playing') return;
    const damage = evoDamage(state, 'hoop', tlLevel(TOOL_SPEC.hoop.damage, level), evo.hit);
    const again = evo.again * tlPace(state);
    for (const enemy of state.grid.query(ring.x, ring.y, ring.r + evo.band + 50, evoNear)) {
      if (!tlLive(enemy)) continue;
      const dx = enemy.x - ring.x;
      const dy = enemy.y - tlLift(enemy) - ring.y;
      const d = Math.hypot(dx, dy) || 1;
      if (Math.abs(d - ring.r) > evo.band + enemy.radius * 0.8 || !tlAgain(state, enemy, ring.id, again)) continue;
      if (!damageEnemy(state, enemy, damage, 'hoop', dx / d, dy / d, 0)) tlPush(enemy, dx / d, dy / d, evo.push);
    }
    const boss = tlBoss(state);
    if (boss && Math.abs(Math.hypot(boss.x - ring.x, boss.y - 30 - ring.y) - ring.r) < evo.band + boss.radius && tlAgain(state, boss, ring.id, again)) damageBoss(state, damage, 'shot', 'hoop');
  },
  // 도깨비방망이: 떼를 내리친다. 잡은 적은 빛을 두 배로 떨어뜨린다
  flail(state, tools, level, dt) {
    const evo = evoSpec(state, 'flail');
    const fx = tools.flail;
    fx.balls.length = 0;
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const r = evo.r * evoArea(state);
    const spot = tlCrowd(state, player.x, player.y, evo.look, r * 0.9);
    if (!spot) {
      fx.cd = 0.15;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every);
    castAdd(state, tools, { kind: 'club', weapon: 'flail', x: spot.x, y: spot.y, side: spot.x < player.x ? -1 : 1, at: state.t + evo.windup, r, hit: false, damage: evoDamage(state, 'flail', tlLevel(TOOL_SPEC.flail.damage, level), evo.hit) });
  },
  // 범종: 머리 위에 종이 나타나 울린다
  gong(state, tools, level, dt) {
    const evo = evoSpec(state, 'gong');
    const fx = tools.gong;
    fx.rings.length = 0;
    fx.second = null;
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    if (!tlNearest(state, player.x, player.y, 260)) {
      fx.cd = 0.15;
      return;
    }
    if (!castTurn(state, tools, 0.22)) return;
    castFire(state, fx, evo.every);
    castAdd(state, tools, { kind: 'bell', weapon: 'gong', x: player.x, y: player.y, at: state.t + evo.windup, hit: false, damage: evoDamage(state, 'gong', tlLevel(TOOL_SPEC.gong.damage, level), evo.hit) });
  },
  // 고래: 떼 아래에서 솟아올라, 다음으로 붐비는 쪽으로 넘어가 떨어진다
  bubble(state, tools, level, dt) {
    const evo = evoSpec(state, 'bubble');
    const fx = tools.bubble;
    fx.list.length = 0;
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const area = evoArea(state);
    const spot = tlCrowd(state, player.x, player.y, evo.look, evo.r * 0.9);
    if (!spot) {
      fx.cd = 0.2;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every);
    const next = tlCrowd(state, spot.x, spot.y, evo.leap * 1.5, evo.r, [spot]);
    const a = next ? Math.atan2(next.y - spot.y, next.x - spot.x) : state.rng.range(0, TL_TAU);
    const base = tlLevel(TOOL_SPEC.bubble.damage, level);
    castAdd(state, tools, {
      kind: 'whale', weapon: 'bubble', x: spot.x, y: spot.y, x0: spot.x, y0: spot.y, x1: spot.x + Math.cos(a) * evo.leap, y1: spot.y + Math.sin(a) * evo.leap * 0.8, at: state.t + evo.warn, end: state.t + evo.warn + evo.air, up: false, k: 0,
      r: evo.r * area, r2: evo.r2 * area, damage: evoDamage(state, 'bubble', base, evo.hit), damage2: evoDamage(state, 'bubble', base, evo.hit2),
    });
    castStart(state, 'whale', spot.x, spot.y, { r: evo.r * area });
  },
  // 화산: 걷는 길에 분화구가 생긴다
  landmine(state, tools, level, dt) {
    const evo = evoSpec(state, 'landmine');
    const fx = tools.landmine;
    fx.list.length = 0;
    fx.cd = Math.max(0, fx.cd - dt);
    const { player } = state;
    if (fx.cd > 0 || state.phase !== 'playing' || Math.hypot(player.vx, player.vy) < TOOL_SPEC.landmine.walk) return;
    const vents = tools.casts.filter(item => item.kind === 'vent' && !item.goneAt);
    if (vents.some(item => dist2(item.x, item.y, player.x, player.y) < evo.spacing ** 2)) return;
    castFire(state, fx, evo.every);
    if (vents.length >= evo.max) vents[0].holdAt = state.t; // 넘치면 가장 오래된 것이 먼저 터진다
    const area = evoArea(state);
    const base = tlLevel(TOOL_SPEC.landmine.damage, level);
    castAdd(state, tools, {
      kind: 'vent', weapon: 'landmine', x: Math.round(player.x), y: Math.round(player.y + 6), armAt: state.t + evo.arm, holdAt: state.t + evo.hold, goneAt: 0, boomAt: 0,
      r: evo.r * area, bombR: evo.bombR * area, damage: evoDamage(state, 'landmine', base, evo.hit), bombDamage: evoDamage(state, 'landmine', base, evo.bombHit),
    });
    castStart(state, 'vent', player.x, player.y);
  },
  // 불꽃놀이: 폭죽 여럿이 떼를 하나씩 맡아 쫓아간다
  firefly(state, tools, level, dt) {
    const evo = evoSpec(state, 'firefly');
    const fx = tools.firefly || (tools.firefly = { cd: 0.4 });
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const spots = [];
    for (let i = 0; i < evo.count; i++) {
      const spot = tlCrowd(state, player.x, player.y, evo.look, evo.r, spots);
      if (!spot) break;
      spots.push(spot);
    }
    if (!spots.length) {
      fx.cd = 0.2;
      return;
    }
    castFire(state, fx, evo.every);
    const damage = evoDamage(state, 'firefly', tlLevel(KIT_FIREFLY.damage, level), evo.hit);
    const r = evo.r * evoArea(state);
    for (let i = 0; i < evo.count; i++) {
      const spot = spots[i % spots.length];
      const again = i >= spots.length ? 34 : 0; // 떼가 적으면 같은 떼에 조금씩 빗겨 터진다
      const a = -Math.PI / 2 + (i - (evo.count - 1) / 2) * 0.55;
      castAdd(state, tools, {
        kind: 'rocket', weapon: 'firefly', x: player.x, y: player.y - 18, a, v: evo.speed * 0.7, tx: spot.x + state.rng.range(-again, again), ty: spot.y + state.rng.range(-again, again), until: state.t + evo.life + i * 0.05, r, damage,
      });
    }
    castStart(state, 'rocket', player.x, player.y - 18, { n: evo.count });
  },
  // 해와 달: 마주 보고 돈다
  orbit(state, tools, level, dt) {
    const evo = evoSpec(state, 'orbit');
    const { player } = state;
    if (state.orbiters) state.orbiters.length = 0;
    const sky = tools.sky || (tools.sky = { a: 0, list: [{ id: ++tools.seq, sun: true, x: player.x, y: player.y, r: evo.r }, { id: ++tools.seq, sun: false, x: player.x, y: player.y, r: evo.r }] });
    const area = evoArea(state);
    sky.a = wrapAngle(sky.a + evo.spin * dt);
    const damage = evoDamage(state, 'orbit', tlLevel(PIO_WEAPONS.orbit.damage, level), evo.hit);
    const again = evo.again * tlPace(state);
    sky.list.forEach((orb, i) => {
      const a = sky.a + i * Math.PI;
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
  // 혜성: 하늘에서 비스듬히 내려와 떼를 뚫고 지나간다
  meteor(state, tools, level, dt) {
    const evo = evoSpec(state, 'meteor');
    const fx = tools.meteor || (tools.meteor = { cd: 0.8, side: 1 });
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const spot = tlCrowd(state, player.x, player.y, evo.look, 110);
    if (!spot) {
      fx.cd = 0.2;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every);
    fx.side = -fx.side;
    const a = fx.side > 0 ? 0.62 + state.rng.range(-0.16, 0.16) : Math.PI - 0.62 + state.rng.range(-0.16, 0.16);
    const area = evoArea(state);
    const base = PIO_WEAPONS.meteor.damage;
    castAdd(state, tools, {
      kind: 'comet', weapon: 'meteor', x: spot.x - Math.cos(a) * evo.run * 0.52, y: spot.y - Math.sin(a) * evo.run * 0.52, a, vx: Math.cos(a) * evo.speed, vy: Math.sin(a) * evo.speed, left: evo.run, burnAt: evo.run * 0.7,
      r: evo.r * area, hits: new Set(), bossAt: -9, damage: evoDamage(state, 'meteor', base, evo.hit), burnDamage: evoDamage(state, 'meteor', base, evo.burnHit), burnR: evo.burnR * area,
    });
    castStart(state, 'comet', spot.x, spot.y, { a });
  },
});

// ── 비룡 ── 머리가 떼를 쫓아 크게 휘어 날고, 몸 마디는 머리가 지나간 길을 그대로 따라온다
function evoDragon(state, tools, level, dt) {
  const evo = evoSpec(state, 'coil');
  const fx = tools.coil;
  const { player } = state;
  const d = fx.dragon || (fx.dragon = { id: ++tools.seq, x: player.x, y: player.y - 70, a: 0, path: [], seg: [], breath: 0, cd: 1.1, tick: 0, pickAt: 0, tx: player.x, ty: player.y, busy: false });
  const live = state.phase === 'playing';
  if (state.t >= d.pickAt) {
    d.pickAt = state.t + 0.35;
    const spot = tlCrowd(state, player.x, player.y, evo.look, 64);
    d.busy = Boolean(spot);
    if (spot) {
      d.tx = spot.x;
      d.ty = spot.y;
    }
  }
  if (!d.busy) { // 적이 없으면 내 둘레를 돈다
    const a = state.t * 1.9;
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
  const area = evoArea(state);
  const again = evo.again * tlPace(state);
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
  // 불 뿜기: 머리 앞에 적이 있을 때만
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
    for (const enemy of state.grid.query(d.x, d.y, range + 40, evoNear)) if (tlLive(enemy) && inCone(enemy.x, enemy.y - tlLift(enemy), enemy.radius)) damageEnemy(state, enemy, fire, 'coil', 0, 0, 0);
    if (boss && inCone(boss.x, boss.y - 30, boss.radius)) damageBoss(state, fire, 'shot', 'coil');
    return;
  }
  d.cd -= dt;
  if (d.cd > 0) return;
  let ahead = Boolean(boss) && inCone(boss.x, boss.y - 30, boss.radius);
  if (!ahead) for (const enemy of state.grid.query(d.x, d.y, range * 0.8, evoNear)) if (tlLive(enemy) && inCone(enemy.x, enemy.y, enemy.radius)) { ahead = true; break; }
  if (!ahead) return;
  d.breath = evo.breath;
  d.tick = 0;
  d.cd = evo.every * tlPace(state);
  castStart(state, 'breath', d.x, d.y, { a: d.a });
}

// ── 토네이도 ── 떼를 쫓아다니며 둘레를 빨아들인다. 가운데에 든 작은 적은 떠올라 함께 돈다
function evoStorm(state, tools, level, dt) {
  const evo = evoSpec(state, 'top');
  const fx = tools.top;
  fx.list.length = 0;
  const { player } = state;
  const s = fx.storm || (fx.storm = { id: ++tools.seq, x: player.x + 40, y: player.y - 20, vx: 0, vy: 0, tx: player.x, ty: player.y, pickAt: 0, tick: 0, core: evo.core, pull: evo.pull });
  const area = evoArea(state);
  s.core = evo.core * area;
  s.pull = evo.pull * area;
  if (state.t >= s.pickAt) {
    s.pickAt = state.t + 0.3;
    const spot = tlCrowd(state, player.x, player.y, evo.look, s.pull * 0.8);
    const a = state.t * 0.8;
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
  if (bite) s.tick += evo.tick * tlPace(state);
  const damage = evoDamage(state, 'top', tlLevel(TOOL_SPEC.top.damage, level), evo.hit);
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
    if (bite && q < s.core * 1.12 + enemy.radius) damageEnemy(state, enemy, tlBig(enemy) ? damage * evo.boss : damage, 'storm', 0, 0, 0);
  }
  if (bite) tlHitBoss(state, s.x, s.y, s.core, damage * evo.boss, 'storm');
}

// ── 나타났다 사라지는 것들: 매 틱 움직인다. true = 끝 ──
export const EVO_STEP = Object.freeze({
  hands(state, tools, item) {
    if (!item.hit && state.t >= item.at) {
      const evo = evoSpec(state, 'swatter');
      item.hit = true;
      const hits = castArea(state, item.x, item.y, item.rx, item.ry, item.damage, 'swatter', { squeeze: evo.squeeze, stun: evo.stun, toss: evo.toss, boss: evo.boss });
      castHit(state, item, item.x, item.y, item.ry, hits, { power: 1.6 });
    }
    return state.t > item.at + 0.34;
  },
  truck(state, tools, item, dt) {
    const evo = evoSpec(state, 'spray');
    const step = Math.abs(item.vx) * dt;
    item.x += item.vx * dt;
    item.left -= step;
    item.fogAt -= step;
    if (item.fogAt <= 0) {
      item.fogAt += evo.step;
      castAdd(state, tools, { kind: 'fog', weapon: 'spray', x: item.x - item.dir * 26, y: item.y - 4 + state.rng.range(-9, 9), r: item.fogR, until: state.t + evo.fog * gearMult(state, 'duration'), cd: 0.05 + state.rng.range(0, evo.tick), damage: item.fogDamage });
    }
    tlSweepHits(state, item, item.r, item.damage, 'truck', 0, 9, evo.push);
    return item.left <= 0;
  },
  fog: (state, tools, item, dt) => castPatch(state, item, dt, 'fog', evoSpec(state, 'spray').tick, true),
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
    tlSweepHits(state, item, item.r, item.damage, 'boomerang', 0, 9, evo.push);
    return false;
  },
  club(state, tools, item) {
    if (!item.hit && state.t >= item.at) {
      const evo = evoSpec(state, 'flail');
      item.hit = true;
      const hits = castArea(state, item.x, item.y, item.r, item.r * 0.86, item.damage, 'flail', { push: evo.push, stun: evo.stun, toss: evo.toss, light: evo.bonus, boss: evo.boss });
      castHit(state, item, item.x, item.y, item.r, hits, { power: 1.5 });
    }
    return state.t > item.at + 0.3;
  },
  bell(state, tools, item) {
    const evo = evoSpec(state, 'gong');
    item.x = state.player.x;
    item.y = state.player.y;
    if (!item.hit && state.t >= item.at) {
      item.hit = true;
      castAdd(state, tools, { kind: 'toll', weapon: 'gong', x: item.x, y: item.y - 10, r: 24, max: evo.radius * Math.sqrt(evoArea(state)), damage: item.damage, hits: new Set(), boss: false });
      castHit(state, item, item.x, item.y - 60, 60, 0, { power: 1.4 });
    }
    return state.t > item.at + 0.55;
  },
  toll(state, tools, item, dt) {
    const evo = evoSpec(state, 'gong');
    item.r = Math.min(item.max, item.r + evo.speed * dt);
    for (const enemy of state.grid.query(item.x, item.y, item.r + 50, evoNear)) {
      if (!tlLive(enemy) || item.hits.has(enemy.id)) continue;
      const dx = enemy.x - item.x;
      const dy = enemy.y - tlLift(enemy) - item.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > item.r + enemy.radius * 0.6) continue;
      item.hits.add(enemy.id);
      if (damageEnemy(state, enemy, item.damage, 'gong', dx / d, dy / d, 0)) continue;
      tlPush(enemy, dx / d, dy / d, evo.push * (1 - 0.6 * (d / item.max)));
      tlStun(enemy, evo.stun);
    }
    if (!item.boss && tlHitBoss(state, item.x, item.y, item.r, item.damage, 'gong')) item.boss = true;
    return item.r >= item.max;
  },
  whale(state, tools, item) {
    const evo = evoSpec(state, 'bubble');
    if (state.t < item.at) return false;
    if (!item.up) {
      item.up = true;
      const hits = castArea(state, item.x0, item.y0, item.r, item.r * 0.88, item.damage, 'bubble', { push: 70, toss: evo.toss, tossFor: 0.62, stun: evo.stun, boss: evo.boss });
      castHit(state, item, item.x0, item.y0, item.r, hits, { power: 1.7, wave: true });
    }
    item.k = clamp((state.t - item.at) / (item.end - item.at), 0, 1);
    item.x = lerp(item.x0, item.x1, item.k);
    item.y = lerp(item.y0, item.y1, item.k);
    if (item.k < 1) return false;
    const hits = castArea(state, item.x1, item.y1, item.r2, item.r2 * 0.88, item.damage2, 'bubble', { push: 260, stun: 0.3, boss: evo.boss });
    castHit(state, item, item.x1, item.y1, item.r2, hits, { power: 1.4, wave: true, down: true });
    return true;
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
  rocket(state, tools, item, dt) {
    const evo = evoSpec(state, 'firefly');
    item.v = Math.min(evo.speed * 1.5, item.v + 420 * dt);
    const want = Math.atan2(item.ty - item.y, item.tx - item.x);
    const turn = evo.turn * (1 + (state.t - item.t0) * 2.4) * dt; // 늦을수록 잘 꺾는다(과녁 둘레를 맴돌지 않게)
    item.a = wrapAngle(item.a + clamp(wrapAngle(want - item.a), -turn, turn));
    item.x += Math.cos(item.a) * item.v * dt;
    item.y += Math.sin(item.a) * item.v * dt;
    if (dist2(item.x, item.y, item.tx, item.ty) > 18 ** 2 && state.t < item.until) return false;
    const hits = castArea(state, item.x, item.y, item.r, item.r, item.damage, 'firefly', { push: evo.push, boss: evo.boss });
    castHit(state, item, item.x, item.y, item.r, hits, { power: 0.7, a: item.a });
    return true;
  },
  comet(state, tools, item, dt) {
    const evo = evoSpec(state, 'meteor');
    const step = evo.speed * dt;
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    item.left -= step;
    if (item.left < item.burnAt && item.left > evo.run * 0.08) {
      item.burnAt = item.left - evo.step;
      castAdd(state, tools, { kind: 'scorch', weapon: 'meteor', x: item.x, y: item.y + 6, r: item.burnR, until: state.t + evo.burn * gearMult(state, 'duration'), cd: 0.12, damage: item.burnDamage });
    }
    tlSweepHits(state, item, item.r, item.damage, 'meteor', 0, 9, evo.push);
    return item.left <= 0;
  },
  scorch: (state, tools, item, dt) => castPatch(state, item, dt, 'crater', evoSpec(state, 'meteor').tick),
});
