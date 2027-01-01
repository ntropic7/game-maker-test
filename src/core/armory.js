// v0.36 다시 벼린 진화 무기의 움직임(수치 kit.js EVO_SPEC, 그림 render/armoryVfx.js · armoryFx.js). 설계 docs/design/afterlight-v036-arsenal.md §2
// 오너 테스트 #13: "쾌감있는 무기가 저격나가고 그거 창형태로되는거?말곤 무기진화해도 멋도없고"
// → 모두 겨누기 → 크고 드문 한 방 → 뒤끝의 셋을 갖는다. 작은 것 여럿을 늘 뿌리지 않는다.
// 일섬(cut) · 해일(tide) · 천벌(smite) · 백호(tiger · toll · claw) · 블랙홀(hole) · 신기전(arrow) · 혜성(comet) · 섬광포(beam) · 초신성(nova) · 연꽃(lotus · petals) · 만천화우(rain)
// ARM_RUN = 매 틱 하나씩, ARM_STEP = tools.casts에 잠깐 사는 것(true를 돌려주면 끝). 난수는 state.rng만 쓴다.
import { PIO_WEAPONS, PLAYER } from './config.js';
import { TOOL_SPEC, KIT_FIREFLY, evoSpec } from './kit.js';
import { clamp, dist2, lerp, wrapAngle } from './math.js';
import { AIM, aimBody, aimFoe, aimNote } from './aim.js';
import { damageEnemy, damageBoss } from './damage.js';
import { gearMult, metaAdd, metaMult } from './items.js';
import { castAdd, castArea, castFire, castHit, castLine, castPatch, castReady, castSpots, castStart, castTurn } from './casts.js';
import { TL_TAU, tlAhead, tlArea, tlBestLine, tlBig, tlBlast, tlBoss, tlCrowd, tlDamage, tlFront, tlFrontBoss, tlHitBoss, tlLevel, tlLift, tlLive, tlPace, tlPush, tlStun, tlSweepHits, tlToss } from './toolBase.js';

const armNear = [];
const armHit = (state, id, level, hit) => tlDamage(state, id, tlLevel(TOOL_SPEC[id].damage, level)) * hit;
// 큰 적(대장 · 덩치)은 덜 끌려온다
const armHeavy = enemy => enemy.elite || enemy.radius > 18;

// 쿨타임이 찼고, 떼가 있고, 다른 큰 한 방과 겹치지 않을 때만 그 자리를 돌려준다
// ahead: 내 자리에서 한쪽으로 쏘는 무기(보스가 닿으면 언제나 보스. 숫자는 보스에게만 늘려 주는 사거리의 배수)
function armAim(state, tools, fx, dt, id, every, look, r, wait = 0.15, ahead = 0) {
  if (!castReady(state, fx, dt)) return null;
  const spot = ahead ? tlAhead(state, look, r, ahead) : tlCrowd(state, state.player.x, state.player.y, look, r);
  if (!spot) {
    fx.cd = wait;
    return null;
  }
  if (!castTurn(state, tools)) return null;
  castFire(state, fx, every, id);
  return spot;
}

export const ARM_RUN = Object.freeze({
  // 일섬: 떼를 가장 많이 지나는 한 줄을 고른다
  swatter(state, tools, level, dt) {
    const evo = evoSpec(state, 'swatter');
    const fx = tools.swatter;
    fx.swings.length = 0;
    const spot = armAim(state, tools, fx, dt, 'swatter', evo.every, evo.look, 90);
    if (!spot) return;
    const area = tlArea(state, 'swatter');
    const half = evo.half * area;
    const a = tlBestLine(state, spot.x, spot.y, evo.len, half + 14, 12, state.rng.range(0, Math.PI));
    for (let i = 0; i < evo.cuts; i++) { // 각성: 엇갈린 두 줄(둘째는 반 박자 뒤)
      const at = state.t + evo.windup + i * 0.13;
      castAdd(state, tools, {
        kind: 'cut', weapon: 'swatter', x: spot.x, y: spot.y, a: a + i * 1.25, len: evo.len * Math.sqrt(area), half, at, at2: at + evo.gap, n: 0,
        damage: armHit(state, 'swatter', level, evo.hit), damage2: armHit(state, 'swatter', level, evo.hit2),
      });
    }
    castStart(state, 'cut', spot.x, spot.y, { a });
  },
  // 해일: 내 뒤에서 일어나 떼를 쓸고 간다. 물마루가 잇달아 온다
  spray(state, tools, level, dt) {
    const evo = evoSpec(state, 'spray');
    const fx = tools.spray;
    fx.list.length = 0;
    const spot = armAim(state, tools, fx, dt, 'spray', evo.every, evo.look, 110, 0.15, 1);
    if (!spot) return;
    const { player } = state;
    const a = Math.atan2(spot.y - player.y, spot.x - player.x);
    const area = tlArea(state, 'spray');
    for (let side = 0; side < evo.sides; side++) { // 각성: 맞은편에서도 일어나 떼를 가운데 두고 부딪친다
      const to = a + side * Math.PI;
      const cos = Math.cos(to);
      const sin = Math.sin(to);
      const from = side ? { x: spot.x * 2 - player.x, y: spot.y * 2 - player.y } : player;
      for (let i = 0; i < evo.crests; i++) {
        const back = evo.back + i * evo.gap;
        castAdd(state, tools, {
          kind: 'tide', weapon: 'spray', x: from.x - cos * back, y: from.y - sin * back, a: to, vx: cos * evo.speed, vy: sin * evo.speed, left: evo.run + i * evo.gap, run: evo.run + i * evo.gap, crest: i,
          half: evo.half * area * (i ? 0.86 : 1), hits: new Set(), boss: false, damage: armHit(state, 'spray', level, i ? evo.hit2 : evo.hit),
        });
      }
    }
    castStart(state, 'tide', spot.x, spot.y, { a });
  },
  // 천벌: 떼 위로 망치가 떨어진다
  flail(state, tools, level, dt) {
    const evo = evoSpec(state, 'flail');
    const fx = tools.flail;
    fx.balls.length = 0;
    const area = tlArea(state, 'flail');
    const r = evo.r * area;
    const spot = armAim(state, tools, fx, dt, 'flail', evo.every, evo.look, r * 0.9);
    if (!spot) return;
    castSpots(state, spot, evo.hammers, evo.look, r * 0.9).forEach((to, i) => castAdd(state, tools, {
      kind: 'smite', weapon: 'flail', x: to.x, y: to.y, at: state.t + evo.windup + i * 0.2, r, r2: evo.r2 * area, n: 0, damage: armHit(state, 'flail', level, evo.hit), damage2: armHit(state, 'flail', level, evo.hit2),
    }));
    castStart(state, 'smite', spot.x, spot.y);
  },
  // 백호: 내 머리 위에 나타나 울부짖는다
  gong(state, tools, level, dt) {
    const evo = evoSpec(state, 'gong');
    const fx = tools.gong;
    fx.rings.length = 0;
    fx.second = null;
    if (!armAim(state, tools, fx, dt, 'gong', evo.every, evo.clawLook, 80)) return;
    const { player } = state;
    castAdd(state, tools, { kind: 'tiger', weapon: 'gong', x: player.x, y: player.y, at: state.t + evo.windup, hit: false, damage: armHit(state, 'gong', level, evo.hit), clawDamage: armHit(state, 'gong', level, evo.clawHit) });
    castStart(state, 'tiger', player.x, player.y);
  },
  // 블랙홀: 떼 한가운데가 벌어진다
  bubble(state, tools, level, dt) {
    const evo = evoSpec(state, 'bubble');
    const fx = tools.bubble;
    fx.list.length = 0;
    const area = tlArea(state, 'bubble');
    const spot = armAim(state, tools, fx, dt, 'bubble', evo.every, evo.look, evo.r * 0.9);
    if (!spot) return;
    castSpots(state, spot, evo.holes, evo.look, evo.r * 1.3).forEach((to, i) => {
      const at = state.t + evo.grow + i * 0.3;
      castAdd(state, tools, {
        kind: 'hole', weapon: 'bubble', t0: at - evo.grow, x: to.x, y: to.y, at, until: at + evo.hold * gearMult(state, 'duration'), pull: evo.pull * Math.sqrt(area), core: evo.core * area, r: evo.r * area, cd: 0,
        damage: armHit(state, 'bubble', level, evo.tickHit), boom: armHit(state, 'bubble', level, evo.hit),
      });
    });
    castStart(state, 'hole', spot.x, spot.y);
  },
  // 신기전: 불화살 다발이 솟았다가 떼 위로 쏟아진다
  firefly(state, tools, level, dt) {
    const evo = evoSpec(state, 'firefly');
    const fx = tools.firefly || (tools.firefly = { cd: 0.4 });
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const spots = [];
    while (spots.length < evo.spots) {
      const spot = tlCrowd(state, player.x, player.y, evo.look, evo.spread * 0.8, spots);
      if (!spot) break;
      spots.push(spot);
    }
    if (!spots.length) {
      fx.cd = 0.2;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every, 'firefly');
    const damage = tlDamage(state, 'firefly', tlLevel(KIT_FIREFLY.damage, level)) * evo.hit;
    const r = evo.r * tlArea(state, 'firefly');
    const turn = state.rng.range(0, TL_TAU);
    for (let i = 0; i < evo.count; i++) {
      const spot = spots[i % spots.length];
      const far = evo.spread * Math.sqrt((Math.floor(i / spots.length) + 0.35) / Math.ceil(evo.count / spots.length)) * (spots.length > 1 ? 0.72 : 1);
      const a = turn + i * 2.39996;
      const x0 = player.x + (i - (evo.count - 1) / 2) * 3;
      castAdd(state, tools, { kind: 'arrow', weapon: 'firefly', t0: state.t + i * evo.gap, x: x0, y: player.y - 18, x0, y0: player.y - 18, x1: spot.x + Math.cos(a) * far, y1: spot.y + Math.sin(a) * far * 0.86, k: 0, z: 0, r, damage });
    }
    castStart(state, 'arrow', player.x, player.y - 18, { n: evo.count });
  },
  // 혜성: 하늘에서 비스듬히 떨어져 터진다
  meteor(state, tools, level, dt) {
    const evo = evoSpec(state, 'meteor');
    const fx = tools.meteor || (tools.meteor = { cd: 0.8, side: 1 });
    const spot = armAim(state, tools, fx, dt, 'meteor', evo.every, evo.look, 110, 0.2);
    if (!spot) return;
    fx.side = -fx.side;
    const a = Math.PI / 2 + fx.side * (0.62 + state.rng.range(-0.14, 0.14)); // 늘 위에서 아래로
    const area = tlArea(state, 'meteor');
    const base = tlDamage(state, 'meteor', PIO_WEAPONS.meteor.damage);
    castSpots(state, spot, evo.comets, evo.look, evo.boom * area * 0.9).forEach((to, i) => { // 각성: 셋이 잇달아(뒤의 것일수록 더 먼 하늘에서)
      const from = evo.from + i * 190;
      castAdd(state, tools, {
        kind: 'comet', weapon: 'meteor', x: to.x - Math.cos(a) * from, y: to.y - Math.sin(a) * from, tx: to.x, ty: to.y, a, vx: Math.cos(a) * evo.speed, vy: Math.sin(a) * evo.speed, left: from, from,
        r: evo.r * area, boomR: evo.boom * area, burnR: evo.burnR * area, hits: new Set(), bossAt: state.t + 99, damage: base * evo.hit, boom: base * evo.boomHit, burn: base * evo.burnHit,
      });
    });
    castStart(state, 'comet', spot.x, spot.y, { a });
  },
  // 섬광포: 보스나 떼를 겨눠 모았다가 훑는다. 쏘는 동안 나를 따라오고, 겨눈 보스를 놓치지 않는다
  split(state, tools, level, dt) {
    const evo = evoSpec(state, 'split');
    const fx = tools.beam || (tools.beam = { cd: 0.9, side: 1 });
    const spot = armAim(state, tools, fx, dt, 'split', evo.every, evo.look, 80, 0.15, AIM.far);
    if (!spot) return;
    const { player } = state;
    fx.side = -fx.side;
    const area = tlArea(state, 'split');
    const at = state.t + evo.charge;
    const to = Math.atan2(spot.y - player.y + 14, spot.x - player.x);
    for (let i = 0; i < evo.beams; i++) { // 각성: 가운데 하나와 양옆 둘(off = 가운데에서 벌어진 각)
      const off = i ? (i % 2 ? 1 : -1) * 0.62 : 0;
      castAdd(state, tools, {
        kind: 'beam', weapon: 'split', x: player.x, y: player.y - 14, a: to + off, to, off, foe: spot.foe || null, tx: spot.x, ty: spot.y, side: fx.side, at, until: at + evo.fire * gearMult(state, 'duration'), cd: 0, lit: false,
        len: evo.len * metaMult(state, 'pioRange'), half: evo.half * area * (1 + 0.15 * metaAdd(state, 'pioExtra')), damage: tlDamage(state, 'split', PLAYER.shotDamage) * evo.hit,
      });
    }
    castStart(state, 'beam', player.x, player.y);
  },
  // 초신성: 빛을 빨아들였다가 내 둘레에서 터진다
  scatter(state, tools, level, dt) {
    const evo = evoSpec(state, 'scatter');
    const fx = tools.scatter || (tools.scatter = { cd: 0.5, list: [] });
    fx.list.length = 0;
    if (!armAim(state, tools, fx, dt, 'scatter', evo.every, evo.look, 90)) return;
    const { player } = state;
    const area = tlArea(state, 'scatter');
    castAdd(state, tools, {
      kind: 'nova', weapon: 'scatter', x: player.x, y: player.y - 8, a: state.rng.range(0, TL_TAU), at: state.t + evo.charge, hit: false, r: evo.r * Math.sqrt(area), rayLen: evo.rayLen, rayHalf: evo.rayHalf * area,
      damage: armHit(state, 'scatter', level, evo.hit), rayDamage: armHit(state, 'scatter', level, evo.rayHit),
    });
    castStart(state, 'nova', player.x, player.y);
  },
  // 연꽃: 떼 밑에서 핀다. 실로 두른 자리에서는 그 안을 채우는 큰 연꽃이 핀다(thread.js)
  blaze(state, tools, level, dt) {
    const evo = evoSpec(state, 'blaze');
    const fx = tools.blaze || (tools.blaze = { cd: 0.9 });
    const area = Math.sqrt(tlArea(state, 'blaze'));
    const bloom = (x, y, r, at) => {
      castAdd(state, tools, {
        kind: 'lotus', weapon: 'blaze', x: Math.round(x), y: Math.round(y), x0: state.player.x, y0: state.player.y - 14, at, openAt: at + evo.open, r, petalR: evo.petalR * area, a: state.rng.range(0, TL_TAU), n: 0,
        damage: armHit(state, 'blaze', level, evo.hit), petalDamage: armHit(state, 'blaze', level, evo.petalHit), fieldDamage: armHit(state, 'blaze', level, TOOL_SPEC.blaze.tick),
      });
      castStart(state, 'lotus', x, y);
    };
    if (state.thread) {
      for (const ring of state.thread.loops) {
        if (ring.garden) continue;
        ring.garden = true;
        bloom(ring.cx, ring.cy, clamp(ring.r, 70, 190), state.t);
      }
    }
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const r = evo.r * area * metaMult(state, 'daolField');
    const spots = [];
    for (let i = 0; i < evo.beds + metaAdd(state, 'daolExtra'); i++) {
      const spot = tlCrowd(state, player.x, player.y, TOOL_SPEC.blaze.look + 20, r, spots);
      if (!spot) break;
      spots.push(spot);
    }
    if (!spots.length) {
      fx.cd = 0.2;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every, 'blaze');
    spots.forEach((spot, i) => bloom(spot.x, spot.y, r, state.t + TOOL_SPEC.blaze.fly + i * 0.18));
  },
  // 만천화우: 침이 비처럼 쏟아진다
  needle(state, tools, level, dt) {
    const evo = evoSpec(state, 'needle');
    const fx = tools.needle || (tools.needle = { cd: 0.5, list: [], seams: [] });
    fx.list.length = 0;
    fx.seams.length = 0;
    const area = Math.sqrt(tlArea(state, 'needle'));
    const spot = armAim(state, tools, fx, dt, 'needle', evo.every, evo.look, evo.r * 0.8);
    if (!spot) return;
    castAdd(state, tools, {
      kind: 'rain', weapon: 'needle', x: spot.x, y: spot.y, r: evo.r * area, dropR: evo.dropR * area, at: state.t + 0.16, n: evo.drops, i: 0, drops: [], burstAt: state.t + 0.16 + evo.span + evo.after, burst: false,
      damage: armHit(state, 'needle', level, evo.hit), burstDamage: armHit(state, 'needle', level, evo.burstHit),
    });
    castStart(state, 'rain', spot.x, spot.y);
  },
});

// 큰 적만 조금 덜, 작은 적은 안으로 끌려간다. swirl = 끌려가며 도는 힘
function armPull(state, x, y, r, force, swirl, dt, core = 12) {
  for (const enemy of state.grid.query(x, y, r + 30, armNear)) {
    if (!tlLive(enemy) || enemy.midboss) continue;
    const dx = x - enemy.x;
    const dy = y - enemy.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > r || d < core) continue;
    const k = (armHeavy(enemy) ? 0.28 : 1) * dt;
    const go = Math.min(d - core, force * k * (0.6 + 0.6 * (1 - d / r)));
    const side = swirl * k * clamp(1.2 - d / r, 0.2, 1);
    enemy.x += (dx / d) * go - (dy / d) * side;
    enemy.y += (dy / d) * go + (dx / d) * side;
  }
}

export const ARM_STEP = Object.freeze({
  // 금 → 한 칼(모두 멈춘다) → 그 줄이 터진다
  cut(state, tools, item) {
    const evo = evoSpec(state, 'swatter');
    const x0 = item.x - (Math.cos(item.a) * item.len) / 2;
    const y0 = item.y - (Math.sin(item.a) * item.len) / 2;
    if (item.n === 0 && state.t >= item.at) {
      item.n = 1;
      const hits = castLine(state, x0, y0, item.a, item.len, item.half, item.damage, 'swatter', { stun: evo.stun, boss: evo.boss });
      castHit(state, item, item.x, item.y, item.half, hits, { a: item.a, power: 1.2, len: item.len });
    }
    if (item.n === 1 && state.t >= item.at2) {
      item.n = 2;
      const hits = castLine(state, x0, y0, item.a, item.len, item.half * 1.25, item.damage2, 'swatter', { push: evo.push, toss: evo.toss, boss: evo.boss });
      castHit(state, item, item.x, item.y, item.half * 1.25, hits, { a: item.a, power: 1.8, len: item.len, second: true });
    }
    return state.t > item.at2 + 0.36;
  },
  tide(state, tools, item, dt) {
    const evo = evoSpec(state, 'spray');
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    item.left -= evo.speed * dt;
    if (state.phase !== 'playing') return item.left <= 0;
    const cos = Math.cos(item.a);
    const sin = Math.sin(item.a);
    const lag = evo.lag * (item.half / evo.half);
    let fresh = 0;
    tlFront(state, item, item.half, lag, evo.band, enemy => {
      if (!enemy.midboss) { // 물결에 실려 간다
        const go = evo.speed * evo.carry * (armHeavy(enemy) ? 0.3 : 1) * dt;
        enemy.x += cos * go;
        enemy.y += sin * go;
      }
      if (item.hits.has(enemy.id)) return;
      item.hits.add(enemy.id);
      fresh++;
      if (damageEnemy(state, enemy, tlBig(enemy) ? item.damage * evo.boss : item.damage, 'spray', cos, sin, 0)) return;
      tlPush(enemy, cos, sin, evo.push);
      tlToss(state, enemy, evo.toss, 0.4);
    });
    if (!item.boss && tlFrontBoss(state, item, item.half, lag, evo.band)) {
      item.boss = true;
      fresh++;
      damageBoss(state, item.damage * evo.boss, 'shot', 'spray');
    }
    // 떼를 덮치는 순간마다 한 번 알린다(소리 · 물보라)
    if (fresh >= 3 && state.t > (item.crashAt || 0)) {
      item.crashAt = state.t + 0.16;
      castHit(state, item, item.x, item.y, item.half, fresh, { a: item.a, power: 1.3 });
    }
    return item.left <= 0;
  },
  smite(state, tools, item) {
    const evo = evoSpec(state, 'flail');
    if (item.n === 0 && state.t >= item.at) {
      item.n = 1;
      const hits = castArea(state, item.x, item.y, item.r, item.r * 0.86, item.damage, 'flail', { push: evo.push, stun: evo.stun, toss: evo.toss, light: evo.bonus, boss: evo.boss });
      castHit(state, item, item.x, item.y, item.r, hits, { power: 1.9 });
    }
    if (item.n === 1 && state.t >= item.at + evo.second) {
      item.n = 2;
      const hits = castArea(state, item.x, item.y, item.r2, item.r2 * 0.84, item.damage2, 'flail', { push: evo.push * 0.8, light: evo.bonus });
      castHit(state, item, item.x, item.y, item.r2, hits, { power: 0.9, second: true });
    }
    return state.t > item.at + 0.5;
  },
  // 울부짖으면 소리가 퍼지고(toll), 멈춘 떼를 발톱이 할퀸다(claw)
  tiger(state, tools, item) {
    const evo = evoSpec(state, 'gong');
    const { player } = state;
    item.x = player.x;
    item.y = player.y;
    if (!item.hit && state.t >= item.at) {
      item.hit = true;
      const area = tlArea(state, 'gong');
      castAdd(state, tools, { kind: 'toll', weapon: 'gong', x: item.x, y: item.y - 10, r: 24, max: evo.radius * Math.sqrt(area), damage: item.damage, hits: new Set(), boss: false });
      castHit(state, item, item.x, item.y - 50, 70, 0, { power: 1.5 });
      const spots = [];
      for (let i = 0; i < evo.claws; i++) {
        const spot = tlCrowd(state, player.x, player.y, evo.clawLook, evo.clawR * 0.9, spots) || spots[0];
        if (!spot) break;
        spots.push(spot);
        const a = Math.atan2(spot.y - player.y, spot.x - player.x) + Math.PI / 2 + (i % 2 ? -0.55 : 0.55);
        castAdd(state, tools, { kind: 'claw', weapon: 'gong', x: spot.x + (i ? state.rng.range(-12, 12) : 0), y: spot.y, a, at: state.t + evo.clawAt + i * evo.clawGap, r: evo.clawR * area, hit: false, damage: item.clawDamage });
      }
    }
    return state.t > item.at + 0.6;
  },
  toll(state, tools, item, dt) {
    const evo = evoSpec(state, 'gong');
    item.r = Math.min(item.max, item.r + evo.speed * dt);
    for (const enemy of state.grid.query(item.x, item.y, item.r + 50, armNear)) {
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
  claw(state, tools, item) {
    if (!item.hit && state.t >= item.at) {
      const evo = evoSpec(state, 'gong');
      item.hit = true;
      const hits = castArea(state, item.x, item.y, item.r, item.r * 0.9, item.damage, 'gong', { push: evo.push, boss: evo.boss });
      castHit(state, item, item.x, item.y, item.r, hits, { a: item.a, power: 1.2 });
    }
    return state.t > item.at + 0.42;
  },
  hole(state, tools, item, dt) {
    const evo = evoSpec(state, 'bubble');
    if (state.phase !== 'playing') return false;
    const grown = clamp((state.t - item.t0) / evo.grow, 0, 1);
    armPull(state, item.x, item.y, item.pull * grown, evo.force, evo.spin, dt);
    if (state.t < item.at) return false;
    item.cd -= dt;
    if (item.cd <= 0) {
      item.cd += evo.tick * tlPace(state, 'bubble');
      for (const enemy of state.grid.query(item.x, item.y, item.core + 60, armNear)) {
        if (!tlLive(enemy) || dist2(enemy.x, enemy.y - tlLift(enemy), item.x, item.y) > (item.core + enemy.radius) ** 2) continue;
        damageEnemy(state, enemy, tlBig(enemy) ? item.damage * evo.boss : item.damage, 'hole', 0, 0, 0);
      }
      tlHitBoss(state, item.x, item.y, item.core + 20, item.damage * evo.boss, 'hole');
    }
    if (state.t < item.until) return false;
    const hits = castArea(state, item.x, item.y, item.r, item.r * 0.9, item.boom, 'bubble', { push: evo.push, toss: evo.toss, stun: evo.stun, boss: evo.boss });
    castHit(state, item, item.x, item.y, item.r, hits, { power: 2 });
    return true;
  },
  arrow(state, tools, item) {
    if (state.t < item.t0) return false;
    const evo = evoSpec(state, 'firefly');
    item.k = clamp((state.t - item.t0) / evo.rise, 0, 1);
    item.x = lerp(item.x0, item.x1, item.k);
    item.y = lerp(item.y0, item.y1, item.k);
    item.z = evo.high * 4 * item.k * (1 - item.k);
    if (item.k < 1 || state.phase !== 'playing') return false;
    const hits = castArea(state, item.x, item.y, item.r, item.r * 0.9, item.damage, 'firefly', { push: evo.push, boss: evo.boss });
    castHit(state, item, item.x, item.y, item.r, hits, { power: 0.6 });
    return true;
  },
  comet(state, tools, item, dt) {
    const evo = evoSpec(state, 'meteor');
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    item.left -= evo.speed * dt;
    if (state.phase !== 'playing') return false;
    if (item.left < evo.low) tlSweepHits(state, item, item.r, item.damage, 'meteor', 0, 9, evo.push);
    if (item.left > 0) return false;
    const hits = castArea(state, item.tx, item.ty, item.boomR, item.boomR * 0.88, item.boom, 'meteor', { push: evo.push, toss: evo.toss, stun: evo.stun, boss: evo.boss });
    castHit(state, item, item.tx, item.ty, item.boomR, hits, { power: 2 });
    const turn = state.rng.range(0, TL_TAU);
    for (let i = 0; i < evo.burns; i++) {
      const a = turn + (i / Math.max(1, evo.burns - 1)) * TL_TAU;
      const far = i ? item.boomR * 0.62 : 0;
      castAdd(state, tools, { kind: 'scorch', weapon: 'meteor', x: item.tx + Math.cos(a) * far, y: item.ty + Math.sin(a) * far * 0.86, r: item.burnR, until: state.t + evo.burn * gearMult(state, 'duration') * (i ? 0.8 + 0.1 * (i % 3) : 1), cd: 0.12 + i * 0.05, damage: item.burn });
    }
    return true;
  },
  scorch: (state, tools, item, dt) => castPatch(state, item, dt, 'crater', evoSpec(state, 'meteor').tick),
  beam(state, tools, item, dt) {
    const evo = evoSpec(state, 'split');
    const { player } = state;
    item.x = player.x;
    item.y = player.y - 14;
    if (state.phase !== 'playing') return false;
    // 모으는 동안은 고른 자리를 계속 본다. 보스를 골랐으면 쏘는 동안에도 따라간다(전에는 모으다가 가까운 벌레 쪽으로 돌아서 보스도 떼도 비껴갔다)
    const { foe } = item;
    const fire = state.t >= item.at;
    if (foe && !foe.dead && foe.state !== 'dead' && !foe.airborne) {
      item.tx = foe.x;
      item.ty = aimBody(foe);
      if (!item.off) aimNote(state, foe);
    } else item.foe = null;
    if (!fire || item.foe) {
      const most = (fire ? evo.track : evo.turn) * dt;
      item.to = wrapAngle(item.to + clamp(wrapAngle(Math.atan2(item.ty - item.y, item.tx - item.x) - item.to), -most, most));
    }
    const k = fire ? clamp((state.t - item.at) / Math.max(0.1, item.until - item.at), 0, 1) - 0.5 : 0;
    item.a = wrapAngle(item.to + item.off + item.side * evo.sweep * k);
    if (!fire) return false;
    if (!item.lit) {
      item.lit = true;
      if (!item.off) castHit(state, item, item.x + Math.cos(item.a) * 60, item.y + Math.sin(item.a) * 60, item.half, 0, { a: item.a, power: 1.4 });
    }
    item.cd -= dt;
    if (item.cd <= 0) {
      item.cd += evo.tick * tlPace(state, 'split');
      castLine(state, item.x, item.y, item.a, item.len, item.half, item.damage, 'pillar', { push: evo.push, boss: evo.boss });
    }
    return state.t >= item.until;
  },
  nova(state, tools, item) {
    const evo = evoSpec(state, 'scatter');
    const { player } = state;
    if (!item.hit) {
      item.x = player.x;
      item.y = player.y - 8;
      if (state.t < item.at || state.phase !== 'playing') return false;
      item.hit = true;
      const hits = castArea(state, item.x, item.y, item.r, item.r * 0.92, item.damage, 'scatter', { push: evo.push, stun: evo.stun, toss: evo.toss, boss: evo.boss });
      for (let i = 0; i < evo.rays; i++) castLine(state, item.x, item.y, item.a + (i / evo.rays) * TL_TAU, item.rayLen, item.rayHalf, item.rayDamage, 'scatter', { push: evo.push * 0.5, boss: evo.boss });
      castHit(state, item, item.x, item.y, item.r, hits, { a: item.a, power: 2 });
    }
    return state.t > item.at + 0.5;
  },
  // 피는 동안 안으로 모으고, 활짝 피는 순간 터지며 꽃잎이 날아간다
  lotus(state, tools, item, dt) {
    const evo = evoSpec(state, 'blaze');
    if (state.t < item.at || state.phase !== 'playing') return false;
    if (item.n === 0) {
      item.n = 1;
      castArea(state, item.x, item.y, item.r, item.r * 0.9, item.fieldDamage * 2, 'field', { stun: evo.stun });
    }
    if (state.t < item.openAt) {
      armPull(state, item.x, item.y, item.r * 1.25, evo.drag, 40, dt, 20);
      return false;
    }
    const hits = castArea(state, item.x, item.y, item.r, item.r * 0.9, item.damage, 'petal', { push: evo.push, toss: evo.toss, boss: evo.boss });
    castHit(state, item, item.x, item.y, item.r, hits, { a: item.a, power: 1.7 });
    castAdd(state, tools, { kind: 'petals', weapon: 'blaze', x: item.x, y: item.y, a: item.a, k: 0, from: item.r * 0.5, to: item.r * 0.5 + evo.petalFar, r: item.petalR, hits: new Set(), boss: false, damage: item.petalDamage });
    castAdd(state, tools, { kind: 'embers', weapon: 'blaze', x: item.x, y: item.y, r: item.r * 0.86, until: state.t + evo.time * gearMult(state, 'duration'), cd: TOOL_SPEC.blaze.tick, damage: item.fieldDamage, big: TOOL_SPEC.blaze.boss });
    return true;
  },
  // 꽃잎 여덟 장이 한 줄씩 날아간다
  petals(state, tools, item, dt) {
    const evo = evoSpec(state, 'blaze');
    if (state.phase !== 'playing') return false;
    const from = lerp(item.from, item.to, item.k);
    item.k = Math.min(1, item.k + dt / evo.petalFor);
    const to = lerp(item.from, item.to, item.k);
    const boss = tlBoss(state);
    for (const enemy of state.grid.query(item.x, item.y, to + item.r + 40, armNear)) {
      if (!tlLive(enemy) || item.hits.has(enemy.id)) continue;
      const dx = enemy.x - item.x;
      const dy = enemy.y - tlLift(enemy) - item.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < from - item.r || d > to + item.r) continue;
      const step = TL_TAU / evo.petals;
      const off = Math.abs(wrapAngle(Math.atan2(dy, dx) - item.a - Math.round((Math.atan2(dy, dx) - item.a) / step) * step)) * d;
      if (off > item.r + enemy.radius * 0.7) continue;
      item.hits.add(enemy.id);
      if (!damageEnemy(state, enemy, tlBig(enemy) ? item.damage * evo.boss : item.damage, 'petal', dx / d, dy / d, 0)) tlPush(enemy, dx / d, dy / d, evo.push);
    }
    if (boss && !item.boss && Math.abs(Math.hypot(boss.x - item.x, boss.y - 30 - item.y) - to) < boss.radius + item.r) {
      item.boss = true;
      damageBoss(state, item.damage * evo.boss, 'shot', 'petal');
    }
    return item.k >= 1;
  },
  embers: (state, tools, item, dt) => castPatch(state, item, dt, 'ember', TOOL_SPEC.blaze.tick, 'deep'),
  rain(state, tools, item) {
    const evo = evoSpec(state, 'needle');
    if (state.phase !== 'playing') return false;
    while (item.i < item.n && state.t >= item.at + (item.i / item.n) * evo.span) {
      item.i += 1;
      // 셋 가운데 둘은 떼 속의 적을 겨누고, 하나는 아무 데나
      const near = state.grid.query(item.x, item.y, item.r, armNear).filter(enemy => tlLive(enemy) && dist2(enemy.x, enemy.y, item.x, item.y) < item.r ** 2);
      const aim = item.i % 3 && near.length ? near[Math.floor(state.rng.range(0, near.length - 0.001))] : null;
      const a = state.rng.range(0, TL_TAU);
      const far = Math.sqrt(state.rng.range(0, 1)) * item.r * 0.92;
      const x = aim ? aim.x + state.rng.range(-9, 9) : item.x + Math.cos(a) * far;
      const y = aim ? aim.y + state.rng.range(-7, 7) : item.y + Math.sin(a) * far * 0.88;
      item.drops.push({ x, y, at: state.t, tilt: state.rng.range(-0.16, 0.16) });
      tlBlast(state, x, y, item.dropR, item.damage, 'needle', 20, x, y, null, evo.boss);
      if (item.i % 4 === 1) castHit(state, { kind: 'drop', weapon: 'needle' }, x, y, item.dropR, 1, { power: 0.4 });
    }
    if (!item.burst && state.t >= item.burstAt) {
      item.burst = true;
      const hits = castArea(state, item.x, item.y, item.r * 1.08, item.r, item.burstDamage, 'needle', { push: evo.push, toss: evo.toss, stun: evo.stun, boss: evo.boss });
      castHit(state, item, item.x, item.y, item.r, hits, { power: 1.7 });
    }
    return state.t > item.burstAt + 0.4;
  },
});
