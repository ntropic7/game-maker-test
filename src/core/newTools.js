// v0.39 셋의 길에 맞춰 새로 만든 무기 가운데 손에 드는 것(설계 docs/design/afterlight-v039-own-ways.md. 도담의 설치물은 rigTools.js).
// 오너 테스트 #15 "무기종류를 각 특성에맞게 늘리고 일반전용무기 구분자체를없애야 할듯."
// 피오(탄막): 연발탄 → 탄막 · 고리탄 → 일식 · 유탄 → 융단폭격 / 다올(근거리): 가위 → 단죄.
// 수치는 kit.js TOOL_SPEC · EVO_SPEC, 그림은 render/newArmsFx.js. tools.js가 NEW_RUN(바탕) · NEW_EVO(진화) · NEW_STEP(잠깐 사는 것)을 제 표에 합친다.
import { TOOL_SPEC, evoSpec } from './kit.js';
import { clamp, wrapAngle } from './math.js';
import { aimFoe } from './aim.js';
import { emit } from './run.js';
import { damageBoss, damageEnemy } from './damage.js';
import { forgeMore } from './items.js';
import { castAdd, castArea, castFire, castHit, castLine, castReady, castSpots, castStart, castTurn } from './casts.js';
import { ctAim, ctEvo, ctFly, ctFx, ctHit, ctMany } from './charTools.js';
import { TL_TAU, tlAgain, tlArea, tlBestLine, tlBig, tlBoss, tlCrowd, tlLevel, tlLift, tlLive, tlNearest, tlPush, tlStun, tlToss } from './toolBase.js';

const nwNear = [];
// 빛탄 한 발
function nwShot(tools, list, x, y, a, speed, r, run, pierce, damage) {
  list.push({ id: ++tools.seq, x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 14, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r, left: run, pierce, damage, last: 0 });
}
// 가위 날 사이(밑점에서 len, 양옆 half)의 적을 가운데 줄로 몰며 때린다. 반환: 맞힌 수
function nwShear(state, x, y, a, len, half, damage, id, { squeeze = 0, stun = 0, toss = 0, boss: bossMul = 1 } = {}) {
  let hits = 0;
  const between = (dx, dy, pad) => {
    const d = Math.hypot(dx, dy) || 1;
    return d < len + pad * 0.6 && (d < pad + 18 || Math.abs(wrapAngle(Math.atan2(dy, dx) - a)) < half + Math.min(1, pad / d));
  };
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  for (const enemy of state.grid.query(x + cos * len * 0.5, y + sin * len * 0.5, len * 0.5 + 90, nwNear)) {
    if (!tlLive(enemy)) continue;
    const dx = enemy.x - x;
    const dy = enemy.y - tlLift(enemy) - y;
    if (!between(dx, dy, enemy.radius)) continue;
    hits++;
    const side = dy * cos - dx * sin > 0 ? -1 : 1; // 가운데 줄 쪽
    if (damageEnemy(state, enemy, tlBig(enemy) ? damage * bossMul : damage, id, -sin * side, cos * side, 0)) continue;
    if (squeeze) tlPush(enemy, -sin * side, cos * side, squeeze * Math.min(1, Math.abs(dy * cos - dx * sin) / 40));
    if (toss) tlToss(state, enemy, toss, 0.42);
    if (stun) tlStun(enemy, stun);
  }
  const boss = tlBoss(state);
  if (boss && between(boss.x - x, boss.y - 30 - y, boss.radius)) {
    damageBoss(state, damage * bossMul, 'shot', id);
    hits++;
  }
  return hits;
}

// ───────── 바탕 무기 ─────────
export const NEW_RUN = Object.freeze({
  // 연발탄: 겨눈 쪽을 물 뿌리듯 좌우로 훑으며 쏟아붓는다
  gatling(state, tools, level, dt) {
    const spec = TOOL_SPEC.gatling;
    const fx = ctFx(tools, 'gatling', () => ({ cd: 0.4, list: [], left: 0, total: 1, next: 0, a: 0, to: 0, dir: 1, aim: null, shotAt: -9 }));
    ctFly(state, fx.list, dt, 'gatling', spec.push, spec.boss);
    const { player } = state;
    const live = state.phase === 'playing';
    while (live && fx.left > 0 && state.t >= fx.next) {
      if (!fx.aim || fx.aim.dead || fx.aim.state === 'dead') fx.aim = aimFoe(state, player.x, player.y, spec.look);
      if (fx.aim) fx.a += clamp(wrapAngle(ctAim(player.x, player.y - 14, fx.aim) - fx.a), -0.12, 0.12); // 쏘면서 과녁을 따라간다
      const k = 1 - fx.left / fx.total;
      fx.to = fx.a + Math.sin(k * TL_TAU) * spec.sweep * fx.dir + state.rng.range(-0.03, 0.03);
      nwShot(tools, fx.list, player.x, player.y - 14, fx.to, spec.speed, spec.r, tlLevel(spec.range, level) * Math.sqrt(tlArea(state, 'gatling')), tlLevel(spec.pierce, level), ctHit(state, 'gatling', level));
      fx.left -= 1;
      fx.next += spec.gap;
      fx.shotAt = state.t;
    }
    if (!castReady(state, fx, dt) || fx.left > 0) return;
    const near = aimFoe(state, player.x, player.y, spec.look);
    if (!near) {
      fx.cd = 0.12;
      return;
    }
    castFire(state, fx, tlLevel(spec.every, level), 'gatling');
    fx.aim = near;
    fx.a = ctAim(player.x, player.y - 14, near);
    fx.total = fx.left = tlLevel(spec.burst, level) + 5 * forgeMore(state, 'gatling');
    fx.next = state.t;
    fx.dir = -fx.dir;
    emit(state, 'toolThrow', { id: 'gatling', x: Math.round(player.x), y: Math.round(player.y - 14), a: fx.a });
  },
  // 고리탄: 총알이 고리를 이루어 퍼진다. 둘째 고리는 첫 고리의 틈을 메운다
  ringshot(state, tools, level, dt) {
    const spec = TOOL_SPEC.ringshot;
    const fx = ctFx(tools, 'ringshot', () => ({ cd: 0.6, list: [], rings: [], shotAt: -9 }));
    ctFly(state, fx.list, dt, 'ringshot', spec.push, spec.boss);
    const { player } = state;
    if (state.phase === 'playing') for (let i = fx.rings.length - 1; i >= 0; i--) {
      const ring = fx.rings[i];
      if (state.t < ring.at) continue;
      fx.rings.splice(i, 1);
      const n = tlLevel(spec.shots, level);
      for (let j = 0; j < n; j++) nwShot(tools, fx.list, player.x, player.y - 10, ((j + ring.turn) / n) * TL_TAU, spec.speed, spec.r, tlLevel(spec.range, level) * Math.sqrt(tlArea(state, 'ringshot')), tlLevel(spec.pierce, level), ctHit(state, 'ringshot', level));
      fx.shotAt = state.t;
      emit(state, 'toolThrow', { id: 'ringshot', x: Math.round(player.x), y: Math.round(player.y - 10), a: 0 });
    }
    if (!castReady(state, fx, dt)) return;
    if (!tlNearest(state, player.x, player.y, spec.look)) {
      fx.cd = 0.12;
      return;
    }
    castFire(state, fx, tlLevel(spec.every, level), 'ringshot');
    for (let i = 0; i < ctMany(state, 'ringshot', spec.rings, level); i++) fx.rings.push({ at: state.t + i * spec.gap, turn: (i % 2) * 0.5 });
  },
  // 유탄: 떼 위로 넘겨 던진다
  grenade(state, tools, level, dt) {
    const spec = TOOL_SPEC.grenade;
    const fx = ctFx(tools, 'grenade', () => ({ cd: 0.5, shotAt: -9 }));
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const r = tlLevel(spec.r, level) * tlArea(state, 'grenade');
    const spots = [];
    for (let i = 0; i < ctMany(state, 'grenade', spec.count, level); i++) {
      const spot = tlCrowd(state, player.x, player.y, spec.look, r, spots);
      if (!spot) break;
      spots.push(spot);
      const t0 = state.t + i * 0.09;
      castAdd(state, tools, { kind: 'nLob', weapon: 'grenade', t0, at: t0 + spec.fly, x0: player.x, y0: player.y - 20, x: Math.round(spot.x), y: Math.round(spot.y), r, damage: ctHit(state, 'grenade', level), bits: tlLevel(spec.bits, level) });
    }
    if (!spots.length) {
      fx.cd = 0.14;
      return;
    }
    fx.shotAt = state.t;
    fx.a = Math.atan2(spots[0].y - player.y, spots[0].x - player.x);
    castFire(state, fx, tlLevel(spec.every, level), 'grenade');
    emit(state, 'toolThrow', { id: 'grenade', x: Math.round(player.x), y: Math.round(player.y - 20), a: fx.a });
  },
  // 가위: 손에 든 것이라 자르는 순간의 내 자리에서 잰다
  scissors(state, tools, level, dt) {
    const spec = TOOL_SPEC.scissors;
    const fx = ctFx(tools, 'scissors', () => ({ cd: 0.4, snips: [] }));
    const { player } = state;
    const len = tlLevel(spec.len, level) * Math.sqrt(tlArea(state, 'scissors'));
    for (const snip of fx.snips) {
      if (snip.hit) continue;
      snip.x = player.x;
      snip.y = player.y - 10;
      snip.len = len;
      if (state.t < snip.at || state.phase !== 'playing') continue;
      snip.hit = true;
      const hits = nwShear(state, snip.x, snip.y, snip.a, len, spec.half, ctHit(state, 'scissors', level), 'scissors', { squeeze: spec.squeeze, boss: spec.boss });
      castHit(state, { kind: 'nSnip', weapon: 'scissors' }, snip.x + Math.cos(snip.a) * len * 0.62, snip.y + Math.sin(snip.a) * len * 0.62, len * 0.5, hits, { a: snip.a, power: 0.6 });
    }
    if (fx.snips.length && state.t > fx.snips[fx.snips.length - 1].at + 0.22) fx.snips.length = 0;
    if (!castReady(state, fx, dt)) return;
    const near = aimFoe(state, player.x, player.y, Math.min(spec.look, len + 40));
    if (!near) {
      fx.cd = 0.12;
      return;
    }
    castFire(state, fx, tlLevel(spec.every, level), 'scissors');
    const first = ctAim(player.x, player.y - 10, near);
    const n = ctMany(state, 'scissors', spec.snips, level);
    fx.snips.length = 0;
    for (let i = 0; i < n; i++) { // 이어 자를 때는 좌우로 벌려 더 넓게
      const t0 = state.t + i * spec.gap;
      fx.snips.push({ a: first + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.62, t0, at: t0 + spec.windup, x: player.x, y: player.y - 10, len, hit: false });
    }
  },
});

// ───────── 진화 ─────────
export const NEW_EVO = Object.freeze({
  // 탄막: 빛탄이 소용돌이치며 사방으로 쏟아진다
  gatling(state, tools, level, dt) {
    const evo = evoSpec(state, 'gatling');
    const fx = ctFx(tools, 'gatlingEvo', () => ({ cd: 0.5, list: [], until: 0, next: 0, a: 0, dir: 1, t0: -9 }));
    ctFly(state, fx.list, dt, 'gatling', evo.push, evo.boss);
    const { player } = state;
    if (state.phase === 'playing') while (state.t < fx.until && state.t >= fx.next) {
      for (let i = 0; i < evo.arms; i++) nwShot(tools, fx.list, player.x, player.y - 14, fx.a + (i / evo.arms) * TL_TAU, evo.speed, evo.r * Math.sqrt(tlArea(state, 'gatling')), evo.run, evo.pierce, ctEvo(state, 'gatling', level, evo.hit));
      fx.a += evo.spin * evo.gap * fx.dir;
      fx.next += evo.gap;
    }
    if (!castReady(state, fx, dt) || state.t < fx.until) return;
    const near = aimFoe(state, player.x, player.y, evo.look);
    if (!near) {
      fx.cd = 0.15;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every, 'gatling');
    fx.a = ctAim(player.x, player.y - 14, near);
    fx.dir = -fx.dir;
    fx.t0 = fx.next = state.t;
    fx.until = state.t + evo.fire;
    castStart(state, 'nVortex', player.x, player.y);
  },
  // 일식: 떼 위에 검은 해가 뜬다
  ringshot(state, tools, level, dt) {
    const evo = evoSpec(state, 'ringshot');
    const fx = ctFx(tools, 'ringshotEvo', () => ({ cd: 0.5 }));
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const area = Math.sqrt(tlArea(state, 'ringshot'));
    const spot = tlCrowd(state, player.x, player.y, evo.look, evo.r * area * 0.8);
    if (!spot) {
      fx.cd = 0.15;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every, 'ringshot');
    castAdd(state, tools, { kind: 'nSun', weapon: 'ringshot', x: Math.round(spot.x), y: Math.round(spot.y), next: state.t + evo.open, ring: 0, rings: evo.rings, gap: evo.gap, r: evo.r * area, boom: evo.boom * area, end: 0, ringAt: -9,
      damage: ctEvo(state, 'ringshot', level, evo.hit), damage2: ctEvo(state, 'ringshot', level, evo.boomHit) });
    castStart(state, 'nSun', spot.x, spot.y);
  },
  // 융단폭격: 떼가 가장 길게 늘어선 줄을 고른다
  grenade(state, tools, level, dt) {
    const evo = evoSpec(state, 'grenade');
    const fx = ctFx(tools, 'grenadeEvo', () => ({ cd: 0.5, side: 1 }));
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const area = Math.sqrt(tlArea(state, 'grenade'));
    const spot = tlCrowd(state, player.x, player.y, evo.look, evo.r * area);
    if (!spot) {
      fx.cd = 0.15;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every, 'grenade');
    fx.side = -fx.side;
    const a = tlBestLine(state, spot.x, spot.y, evo.len, evo.r * area, 8, state.rng.range(0, 0.35)) + (fx.side > 0 ? Math.PI : 0);
    for (let row = 0; row < evo.rows; row++) {
      const off = (row % 2 ? 1 : -1) * Math.ceil(row / 2) * evo.apart * area;
      castAdd(state, tools, { kind: 'nCarpet', weapon: 'grenade', x: spot.x - Math.sin(a) * off, y: spot.y + Math.cos(a) * off, a, len: evo.len, n: evo.bombs, done: 0, at: state.t + evo.warn + row * 0.13, gap: evo.gap, r: evo.r * area, damage: ctEvo(state, 'grenade', level, evo.hit), row });
    }
    castStart(state, 'nCarpet', spot.x, spot.y);
  },
  // 단죄: 떼가 걸린 줄의 한쪽 끝에 가위의 축이 선다
  scissors(state, tools, level, dt) {
    const evo = evoSpec(state, 'scissors');
    const fx = ctFx(tools, 'scissorsEvo', () => ({ cd: 0.5 }));
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const spot = tlCrowd(state, player.x, player.y, evo.look, 120);
    if (!spot) {
      fx.cd = 0.15;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every, 'scissors');
    castSpots(state, spot, evo.snips, evo.look, 130).forEach((to, i) => {
      const a = tlBestLine(state, to.x, to.y, evo.len, 90, 8, state.rng.range(0, 0.35)) + (i % 2 ? Math.PI : 0);
      const t0 = state.t + i * evo.gap;
      castAdd(state, tools, { kind: 'nShear', weapon: 'scissors', t0, x: to.x - Math.cos(a) * evo.len * 0.55, y: to.y - Math.sin(a) * evo.len * 0.55, a, len: evo.len, wide: evo.wide, from: t0 + evo.warn, shut: t0 + evo.warn + evo.close, half: evo.half * Math.sqrt(tlArea(state, 'scissors')), hit: false,
        damage: ctEvo(state, 'scissors', level, evo.hit), damage2: ctEvo(state, 'scissors', level, evo.hit2) });
    });
    castStart(state, 'nShear', spot.x, spot.y);
  },
});

// ───────── 잠깐 사는 것 ───────── true를 돌려주면 끝
export const NEW_STEP = Object.freeze({
  nLob(state, tools, item) {
    if (state.t < item.at) return false;
    const spec = TOOL_SPEC.grenade;
    if (!item.hit) {
      item.hit = true;
      const hits = castArea(state, item.x, item.y, item.r, item.r * 0.86, item.damage, 'grenade', { push: spec.push, boss: spec.boss });
      castHit(state, item, item.x, item.y, item.r, hits, { power: 0.8 });
      const turn = state.rng.range(0, TL_TAU);
      for (let i = 0; i < item.bits; i++) {
        const a = turn + (i / item.bits) * TL_TAU;
        const far = state.rng.range(spec.out[0], spec.out[1]) + item.r * 0.5;
        castAdd(state, tools, { kind: 'nBit', weapon: 'grenade', x0: item.x, y0: item.y, x: item.x + Math.cos(a) * far, y: item.y + Math.sin(a) * far * 0.8, at: state.t + spec.bitAt + i * 0.035, r: spec.bitR * Math.sqrt(tlArea(state, 'grenade')), damage: item.damage * spec.bitHit });
      }
    }
    return true;
  },
  nBit(state, tools, item) {
    if (state.t < item.at) return false;
    const spec = TOOL_SPEC.grenade;
    const hits = castArea(state, item.x, item.y, item.r, item.r * 0.86, item.damage, 'grenade', { push: spec.push * 0.6, boss: spec.boss });
    castHit(state, item, item.x, item.y, item.r, hits, { power: 0.3 });
    return true;
  },
  nSun(state, tools, item) {
    const evo = evoSpec(state, 'ringshot');
    if (item.end) return state.t >= item.end;
    if (state.t < item.next || state.phase !== 'playing') return false;
    if (item.ring < item.rings) {
      item.ring += 1;
      item.ringAt = state.t;
      item.next += item.gap;
      const hits = castArea(state, item.x, item.y, item.r, item.r * 0.84, item.damage, 'ringshot', { squeeze: evo.push, boss: evo.boss }); // 고리는 안쪽으로 조인다: 마지막 폭발까지 떼가 남아 있게
      castHit(state, item, item.x, item.y, item.r, hits, { power: 0.5, ring: item.ring });
      return false;
    }
    const hits = castArea(state, item.x, item.y, item.boom, item.boom * 0.84, item.damage2, 'ringshot', { push: 340, toss: evo.toss, stun: evo.stun, boss: evo.boss });
    castHit(state, item, item.x, item.y, item.boom, hits, { power: 1.6, last: true });
    item.end = state.t + 0.5;
    return false;
  },
  nCarpet(state, tools, item) {
    const evo = evoSpec(state, 'grenade');
    while (item.done < item.n && state.t >= item.at + item.done * item.gap && state.phase === 'playing') {
      const k = item.n > 1 ? item.done / (item.n - 1) - 0.5 : 0;
      const x = item.x + Math.cos(item.a) * item.len * k;
      const y = item.y + Math.sin(item.a) * item.len * k;
      const hits = castArea(state, x, y, item.r, item.r * 0.86, item.damage, 'grenade', { push: evo.push, toss: evo.toss, boss: evo.boss });
      castHit(state, item, x, y, item.r, hits, { power: 1, n: item.done, a: item.a });
      item.done += 1;
    }
    return item.done >= item.n && state.t > item.at + item.n * item.gap + 0.4;
  },
  nShear(state, tools, item) {
    const evo = evoSpec(state, 'scissors');
    if (state.t < item.from) return false;
    if (!item.hit && state.phase === 'playing') {
      // 닫히는 두 날이 사이의 적을 가운데로 쓸어 온다
      const k = clamp((state.t - item.from) / (item.shut - item.from), 0, 1);
      const open = item.wide * (1 - k * k);
      const cos = Math.cos(item.a);
      const sin = Math.sin(item.a);
      for (const enemy of state.grid.query(item.x + cos * item.len * 0.5, item.y + sin * item.len * 0.5, item.len * 0.5 + 60, nwNear)) {
        if (!tlLive(enemy)) continue;
        const dx = enemy.x - item.x;
        const dy = enemy.y - tlLift(enemy) - item.y;
        const d = Math.hypot(dx, dy) || 1;
        const off = wrapAngle(Math.atan2(dy, dx) - item.a);
        if (d > item.len + enemy.radius || Math.abs(off) > item.wide + 0.06 || Math.abs(off) < open) continue;
        if (tlAgain(state, enemy, `shear${item.id}`, 9)) damageEnemy(state, enemy, tlBig(enemy) ? item.damage * evo.boss : item.damage, 'scissors', 0, 0, 0);
        if (enemy.dead || enemy.midboss || enemy.moored) continue;
        const go = (off > 0 ? open - off : -open - off) * (enemy.elite || enemy.radius > 18 ? 0.4 : 1);
        const to = Math.atan2(dy, dx) + go;
        enemy.x = item.x + Math.cos(to) * d;
        enemy.y = item.y + Math.sin(to) * d + tlLift(enemy);
      }
      if (k >= 1) {
        item.hit = true;
        const hits = castLine(state, item.x, item.y, item.a, item.len, item.half, item.damage2, 'scissors', { push: 260, stun: evo.stun, toss: evo.toss, boss: evo.boss });
        castHit(state, item, item.x + Math.cos(item.a) * item.len * 0.55, item.y + Math.sin(item.a) * item.len * 0.55, item.len * 0.5, hits, { a: item.a, power: 1.4 });
      }
    }
    return state.t > item.shut + 0.55;
  },
});
