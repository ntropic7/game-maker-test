// v0.28 함께 쓰는 무기의 움직임(목록 · 수치 · 글은 kit.js, 그림은 render/toolFx.js · armoryArt.js). 설계 docs/design/afterlight-v036-arsenal.md
// 대검 · 수호진 · 파동 · 톱날 · 수리검 · 칼바퀴 · 철퇴 · 포효 · 중력구 · 지뢰. (추적탄 · 위성 · 운석은 옛 weapons.js가 그대로 맡는다)
// 무기마다 "어떻게 걸어야 잘 맞나"가 다르다: 지뢰는 도망칠 때, 칼바퀴는 앞으로 갈 때, 철퇴는 크게 돌 때, 수호진은 떼 속을 지날 때.
// 진화한 무기는 여기 코드를 쓰지 않는다(evoTools.js · armory.js). 캐릭터마다 따로 나오는 무기는 charTools.js. 상태는 모두 state.tools 아래(그림은 읽기만 한다). 난수는 판의 시드 난수(state.rng)만 쓴다.
// 사건: toolSwat · toolGong · toolMine { x, y, r, hits } · toolThrow { id, x, y } · toolHit { id, x, y } · toolPop { x, y, r, hits } · toolPulse { x, y, r }
import { KIT_WEAPONS, SEA_THROW, TOOL_SPEC, fusedEl, toolSpec } from './kit.js';
import { ENEMIES } from './config.js';
import { clamp, dist2, wrapAngle } from './math.js';
import { emit } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { forgeMore, gearMult } from './items.js';
import { castSector } from './casts.js';
import { TL_TAU, tlAgain, tlArea, tlBallHits, tlBlast, tlBoss, tlCrowd, tlDamage, tlFront, tlFrontBoss, tlHitBoss, tlLevel, tlLift, tlLive, tlNearest, tlPace, tlPush, tlSeaLook, tlSpark, tlSparkReset, tlSweepHits } from './toolBase.js';
import { seaLead } from './seaArms.js';
import { ARM_RUN, ARM_STEP } from './armory.js';
import { EVO_RUN, EVO_STEP } from './evoTools.js';
import { CHAR_EVO, CHAR_RUN, CHAR_STEP } from './charTools.js';
import { FIN_STEP, updateFinish } from './finisher.js';

const tlNear = [];
const TL_FUSED = Object.freeze({ ...EVO_RUN, ...ARM_RUN, ...CHAR_EVO });
const TL_STEP = Object.freeze({ ...EVO_STEP, ...ARM_STEP, ...CHAR_STEP, ...FIN_STEP });
const TL_EVOLVED = KIT_WEAPONS.map(item => item.id).filter(id => TL_FUSED[id]);
const TL_CHAR = Object.keys(CHAR_RUN);

export function setupTools() {
  return {
    seq: 0,
    casts: [], // 나타났다 사라지는 큰 공격(casts.js)
    beatAt: 0, // 다음 큰 한 방이 떨어질 수 있는 시각
    swatter: { cd: 0.5, swings: [] }, // swings { a, flip, t0, at, x, y, r, hit }
    coil: { tick: 0.3, r: 0, pulseAt: -9, pulseK: 1, echoAt: 0 },
    spray: { cd: 0.6, list: [] }, // { id, x, y, a, at, vx, vy, half, half0, left, run, hits }
    top: { list: [] }, // { id, x, y, vx, vy, r, bounceAt }
    boomerang: { cd: 0.6, list: [] }, // { id, x, y, ox, oy, a, side, t, back, v, r, hits }
    hoop: { cd: 0.7, list: [], a: null }, // { id, x, y, vx, vy, r, until, hits }
    flail: { cd: 0.4, balls: [] }, // { id, x, y, vx, vy, r, speed }
    gong: { cd: 1, rings: [], second: null, roarAt: -9 }, // rings { id, x, y, r, max, damage, push, hits, scale }
    bubble: { cd: 0.6, list: [] }, // { id, x, y, vx, vy, r, pull, at, until, holdAt(멈춰 끌어당기기 시작한 시각), popAt }
    landmine: { cd: 0.8, list: [] }, // { id, x, y, armAt }
  };
}

export function updateTools(state, dt) {
  if (!state.draft || (state.phase !== 'playing' && state.phase !== 'cards')) return;
  const tools = state.tools || (state.tools = setupTools());
  const owned = state.cards.owned;
  tlSparkReset();
  const bare = id => owned[id] && !fusedEl(state, id); // 가졌고, 아직 진화하지 않았다
  if (bare('swatter')) tlSwatter(state, tools.swatter, owned.swatter, dt);
  if (bare('coil')) tlCoil(state, tools.coil, owned.coil, dt);
  if (bare('spray') || tools.spray.list.length) tlSpray(state, tools, owned.spray || 1, dt);
  if (bare('top')) tlTop(state, tools, owned.top, dt);
  if (bare('boomerang') || tools.boomerang.list.length) tlBoomerang(state, tools, owned.boomerang || 1, dt);
  if (bare('hoop') || tools.hoop.list.length) tlHoop(state, tools, owned.hoop || 1, dt);
  if (bare('flail')) tlFlail(state, tools, owned.flail, dt);
  if (bare('gong') || tools.gong.rings.length) tlGong(state, tools, owned.gong || 1, dt);
  if (bare('bubble') || tools.bubble.list.length) tlBubble(state, tools, owned.bubble || 1, dt);
  if (bare('landmine') || tools.landmine.list.length) tlLandmine(state, tools, owned.landmine || 1, dt);
  for (const id of TL_CHAR) if (bare(id)) CHAR_RUN[id](state, tools, owned[id], dt);
  for (const id of TL_EVOLVED) if (owned[id] && fusedEl(state, id)) TL_FUSED[id](state, tools, owned[id], dt);
  updateFinish(state, tools); // 대장간 ★5 필살
  const { casts } = tools;
  for (let i = casts.length - 1; i >= 0; i--) if (TL_STEP[casts[i].kind](state, tools, casts[i], dt)) casts.splice(i, 1);
}

// 바다의 배는 던진 것이 닿기 전에 비켜난다: 날아갈 동안 갈 자리를 겨눈다(뭍에서는 그대로). secs = 거리를 날아가는 데 걸리는 시간
const tlAhead = (state, spot, secs) => (spot && state.voyage ? seaLead(state, spot, secs(Math.hypot(spot.x - state.player.x, spot.y - state.player.y))) : spot);

// ── 대검 ── 가까운 적 쪽을 크게 벤다. 손에 든 것이라 베는 순간의 내 자리에서 잰다
function tlSwatter(state, fx, level, dt) {
  const spec = toolSpec(state, 'swatter');
  const { player } = state;
  const r = tlLevel(spec.radius, level) * tlArea(state, 'swatter');
  for (const swing of fx.swings) {
    if (swing.hit) continue;
    swing.x = player.x;
    swing.y = player.y - 8;
    swing.r = r;
    if (state.t < swing.at) continue;
    swing.hit = true;
    const hits = castSector(state, swing.x, swing.y, r, swing.a, spec.half, tlDamage(state, 'swatter', tlLevel(spec.damage, level)), 'swatter', { push: spec.push, spin: swing.flip });
    emit(state, 'toolSwat', { x: Math.round(swing.x + Math.cos(swing.a) * r * 0.6), y: Math.round(swing.y + Math.sin(swing.a) * r * 0.6), r, a: swing.a, flip: swing.flip, hits });
  }
  if (fx.swings.length && state.t > fx.swings[fx.swings.length - 1].at + 0.26) fx.swings.length = 0;
  fx.cd -= dt;
  if (fx.cd > 0) return;
  const near = tlNearest(state, player.x, player.y, Math.min(tlSeaLook(state, spec.look), r + 40));
  if (!near) {
    fx.cd = 0.12;
    return;
  }
  fx.cd += tlLevel(spec.every, level) * tlPace(state, 'swatter');
  const first = Math.atan2(near.y - player.y, near.x - player.x);
  const swings = tlLevel(spec.swings, level) + forgeMore(state, 'swatter');
  fx.swings.length = 0;
  fx.flip = -(fx.flip || -1);
  for (let i = 0; i < swings; i++) {
    const t0 = state.t + i * spec.gap;
    fx.swings.push({ a: i % 2 ? first + Math.PI : first, flip: i % 2 ? -fx.flip : fx.flip, t0, at: t0 + spec.windup, x: player.x, y: player.y - 8, r, hit: false }); // 두 번째는 등 뒤
  }
}

// ── 수호진 ── 발밑의 진이 울릴 때마다 안의 적이 한꺼번에 다치고 조금 밀린다
function tlCoil(state, fx, level, dt) {
  const spec = toolSpec(state, 'coil');
  const { player } = state;
  fx.r = tlLevel(spec.radius, level) * tlArea(state, 'coil');
  const beat = scale => {
    const damage = tlDamage(state, 'coil', tlLevel(spec.damage, level)) * scale;
    fx.pulseAt = state.t;
    fx.pulseK = scale;
    const x = player.x;
    const y = player.y - 8;
    const hits = tlBlast(state, x, y, fx.r, damage, 'coil', spec.push, x, y, enemy => { enemy.coilUntil = state.t + spec.tick + 0.2; }); // enemies.fieldSlow
    if (hits) emit(state, 'toolPulse', { x: Math.round(x), y: Math.round(y), r: fx.r, hits, scale });
  };
  if (fx.echoAt && state.t >= fx.echoAt) {
    fx.echoAt = 0;
    beat(0.6);
  }
  fx.tick -= dt;
  if (fx.tick > 0) return;
  fx.tick += spec.tick * tlPace(state, 'coil');
  beat(1);
  if (forgeMore(state, 'coil')) fx.echoAt = state.t + 0.24;
}

// ── 파동 ── 떼 쪽으로 초승달 물결이 밀려간다. 갈수록 넓어지고 닿은 적은 한 번씩 밀려난다
const TL_WAVE_LAG = 0.42; // 앞줄 끝이 반폭의 이만큼 뒤처진다(초승달 모양)
function tlSpray(state, tools, level, dt) {
  const spec = toolSpec(state, 'spray');
  const fx = tools.spray;
  const { player } = state;
  for (let i = fx.list.length - 1; i >= 0; i--) {
    const wave = fx.list[i];
    if (state.t < wave.at) { // 아직 떠나지 않은 물결은 나를 따라온다
      wave.x = player.x;
      wave.y = player.y - 12;
      continue;
    }
    wave.x += wave.vx * dt;
    wave.y += wave.vy * dt;
    wave.left -= spec.speed * dt;
    wave.half = wave.half0 * (1 + (spec.grow - 1) * (1 - wave.left / wave.run));
    if (wave.left <= 0) {
      fx.list.splice(i, 1);
      continue;
    }
    if (state.phase !== 'playing') continue;
    const lag = wave.half * TL_WAVE_LAG;
    const hx = Math.cos(wave.a);
    const hy = Math.sin(wave.a);
    tlFront(state, wave, wave.half, lag, 26, enemy => {
      if (wave.hits.has(enemy.id)) return;
      wave.hits.add(enemy.id);
      if (!damageEnemy(state, enemy, wave.damage, 'spray', hx, hy, 0)) tlPush(enemy, hx, hy, spec.push);
      tlSpark(state, 'spray', enemy.x, enemy.y);
    });
    if (!wave.boss && tlFrontBoss(state, wave, wave.half, lag, 26)) {
      wave.boss = true;
      damageBoss(state, wave.damage, 'shot', 'spray');
    }
  }
  if (!state.cards.owned.spray || fusedEl(state, 'spray') || state.phase !== 'playing') return;
  fx.cd -= dt;
  if (fx.cd > 0) return;
  const spot = tlAhead(state, tlCrowd(state, player.x, player.y, spec.look, 60), d => d / spec.speed);
  if (!spot) {
    fx.cd = 0.15;
    return;
  }
  fx.cd += tlLevel(spec.every, level) * tlPace(state, 'spray');
  const aim = Math.atan2(spot.y - player.y + 12, spot.x - player.x);
  const count = tlLevel(spec.count, level) + forgeMore(state, 'spray');
  const area = tlArea(state, 'spray');
  const run = tlLevel(spec.range, level) * Math.sqrt(area);
  for (let i = 0; i < count; i++) {
    const a = aim + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * spec.fan;
    const half = tlLevel(spec.half, level) * area;
    fx.list.push({ id: ++tools.seq, x: player.x, y: player.y - 12, a, at: state.t + i * spec.gap, vx: Math.cos(a) * spec.speed, vy: Math.sin(a) * spec.speed, half, half0: half, left: run, run, hits: new Set(), boss: false, damage: tlDamage(state, 'spray', tlLevel(spec.damage, level)) });
  }
  emit(state, 'toolThrow', { id: 'spray', x: Math.round(player.x), y: Math.round(player.y - 12), a: aim });
}

// ── 톱날 ── 화면 상자 안을 늘 돌아다닌다. 벽에 맞거나 seek초 동안 아무도 못 맞히면 가까운 적 쪽으로 방향을 튼다
function tlTop(state, tools, level, dt) {
  const spec = toolSpec(state, 'top');
  const { player } = state;
  const list = tools.top.list;
  const count = tlLevel(spec.count, level) + forgeMore(state, 'top');
  const speed = tlLevel(spec.speed, level);
  while (list.length < count) {
    const a = state.rng.range(0, TL_TAU);
    list.push({ id: ++tools.seq, x: player.x, y: player.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: spec.r, bounceAt: -9, hitAt: state.t });
    emit(state, 'toolThrow', { id: 'top', x: Math.round(player.x), y: Math.round(player.y) });
  }
  if (list.length > count) list.length = count;
  const r = spec.r * tlArea(state, 'top');
  const damage = tlDamage(state, 'top', tlLevel(spec.damage, level));
  const again = spec.again * tlPace(state, 'top');
  for (const top of list) {
    top.r = r;
    const v = Math.hypot(top.vx, top.vy) || 1;
    top.vx *= speed / v;
    top.vy *= speed / v;
    top.x += top.vx * dt;
    top.y += top.vy * dt;
    const bx = clamp(top.x, Math.max(r, player.x - spec.halfW), Math.min(state.world.width - r, player.x + spec.halfW));
    const by = clamp(top.y, Math.max(r, player.y - spec.halfH), Math.min(state.world.height - r, player.y + spec.halfH));
    const wall = bx !== top.x || by !== top.y;
    if (wall || state.t - top.hitAt > spec.seek) {
      top.hitAt = state.t;
      if (bx !== top.x) top.vx = (top.x < bx ? 1 : -1) * Math.abs(top.vx);
      if (by !== top.y) top.vy = (top.y < by ? 1 : -1) * Math.abs(top.vy);
      top.x = bx;
      top.y = by;
      // 상자 안의 적만 노린다. 화면 밖의 적을 노리면 벽에 붙어 떨기만 한다
      const near = tlNearest(state, top.x, top.y, 300);
      if (near && Math.abs(near.x - player.x) < spec.halfW && Math.abs(near.y - player.y) < spec.halfH) {
        const a = Math.atan2(near.y - top.y, near.x - top.x) + state.rng.range(-0.25, 0.25);
        top.vx = Math.cos(a) * speed;
        top.vy = Math.sin(a) * speed;
      }
    }
    if (state.phase !== 'playing') continue;
    let bounced = false;
    for (const enemy of state.grid.query(top.x, top.y, r + 60, tlNear)) {
      if (!tlLive(enemy)) continue;
      const dx = top.x - enemy.x;
      const dy = top.y - (enemy.y - tlLift(enemy));
      const reach = r + enemy.radius;
      if (dx * dx + dy * dy > reach * reach) continue;
      if (!tlAgain(state, enemy, top.id, again)) continue;
      const d = Math.hypot(dx, dy) || 1;
      damageEnemy(state, enemy, enemy.midboss || enemy.radius >= 40 ? damage * spec.bossScale : damage, 'top', -dx / d, -dy / d, enemy.midboss || enemy.elite ? 0 : spec.knock); // 큰 보스 곁에서는 쉬지 않고 튕겨 다른 무기보다 몇 배 셌다
      top.hitAt = state.t;
      tlSpark(state, 'top', enemy.x, enemy.y);
      if (bounced) continue;
      // 맞은 적의 반대쪽으로 튕긴다. 방금 튕겼으면(plough초) 뚫고 지나가 떼 속을 헤집는다
      const dot = (top.vx * dx + top.vy * dy) / d;
      if (dot < 0 && state.t - top.bounceAt > spec.plough) {
        top.vx -= (2 * dot * dx) / d;
        top.vy -= (2 * dot * dy) / d;
        top.bounceAt = state.t;
        bounced = true;
      }
    }
    const boss = tlBoss(state);
    if (boss && dist2(boss.x, boss.y - 30, top.x, top.y) < (r + boss.radius) ** 2 && tlAgain(state, boss, top.id, again)) {
      damageBoss(state, damage * spec.bossScale, 'shot', 'top');
      top.hitAt = state.t;
      const dx = top.x - boss.x;
      const dy = top.y - boss.y + 30;
      const d = Math.hypot(dx, dy) || 1;
      top.vx = (dx / d) * speed;
      top.vy = (dy / d) * speed;
      top.bounceAt = state.t;
    }
  }
}

// ── 수리검 ── 던진 자리에서 far까지 갔다가 지금 내 자리로 돌아온다. 갈 때 한 번, 올 때 한 번
function tlBoomerang(state, tools, level, dt) {
  const spec = toolSpec(state, 'boomerang');
  const fx = tools.boomerang;
  const { player } = state;
  const damage = tlDamage(state, 'boomerang', tlLevel(spec.damage, level));
  for (let i = fx.list.length - 1; i >= 0; i--) {
    const item = fx.list[i];
    item.t += dt;
    if (!item.back) {
      const k = Math.min(1, item.t / item.dur);
      const out = item.far * (1 - (1 - k) ** 2);
      const bend = Math.sin(k * Math.PI * 0.5) * 34 * item.side; // 옆으로 휘어 나간다
      item.x = item.ox + Math.cos(item.a) * out - Math.sin(item.a) * bend;
      item.y = item.oy + Math.sin(item.a) * out + Math.cos(item.a) * bend;
      if (k >= 1) {
        item.back = true;
        item.v = 60;
        item.hits.clear();
      }
    } else {
      item.v = Math.min(560, item.v + 900 * dt);
      const dx = player.x - item.x;
      const dy = player.y - 14 - item.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 22 || item.t > 6) {
        fx.list.splice(i, 1);
        continue;
      }
      item.x += (dx / d) * Math.min(d, item.v * dt);
      item.y += (dy / d) * Math.min(d, item.v * dt);
    }
    tlSweepHits(state, item, item.r, damage, 'boomerang', spec.knock, spec.again);
  }
  if (!state.cards.owned.boomerang || fusedEl(state, 'boomerang') || state.phase !== 'playing') return;
  fx.cd -= dt;
  if (fx.cd > 0) return;
  const far = tlLevel(spec.far, level) * Math.sqrt(tlArea(state, 'boomerang'));
  const dur = (far / spec.speed) * 1.15;
  const near = tlAhead(state, tlNearest(state, player.x, player.y, spec.look), d => dur * (1 - Math.sqrt(Math.max(0, 1 - d / far)))); // 갈수록 느려진다
  if (!near) {
    fx.cd = 0.2;
    return;
  }
  fx.cd += tlLevel(spec.every, level) * tlPace(state, 'boomerang');
  const count = tlLevel(spec.count, level) + forgeMore(state, 'boomerang');
  const aim = Math.atan2(near.y - player.y, near.x - player.x);
  for (let i = 0; i < count; i++) {
    const a = aim + (count > 1 ? (i - (count - 1) / 2) * (count > 2 ? 0.6 : 0.42) : 0);
    fx.list.push({
      id: ++tools.seq, x: player.x, y: player.y - 14, ox: player.x, oy: player.y - 14, a, side: i % 2 ? -1 : 1, t: 0, dur, far, back: false, v: 0,
      r: tlLevel(spec.r, level) * tlArea(state, 'boomerang'), hits: new Set(), bossAt: -9,
    });
  }
  emit(state, 'toolThrow', { id: 'boomerang', x: Math.round(player.x), y: Math.round(player.y) });
}

// ── 칼바퀴 ── 걷는 쪽의 적에게 굴러간다(없으면 가까운 적, 그것도 없으면 걷던 쪽)
function tlHoop(state, tools, level, dt) {
  const spec = toolSpec(state, 'hoop');
  const fx = tools.hoop;
  const { player, world } = state;
  if (player.moving) fx.a = Math.atan2(player.vy, player.vx);
  const damage = tlDamage(state, 'hoop', tlLevel(spec.damage, level));
  for (let i = fx.list.length - 1; i >= 0; i--) {
    const item = fx.list[i];
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    if (state.t >= item.until || item.x < -20 || item.y < -20 || item.x > world.width + 20 || item.y > world.height + 20) {
      fx.list.splice(i, 1);
      continue;
    }
    tlSweepHits(state, item, item.r, damage, 'hoop', 0, 0.35, spec.push);
  }
  if (!state.cards.owned.hoop || fusedEl(state, 'hoop') || state.phase !== 'playing') return;
  fx.cd -= dt;
  if (fx.cd > 0) return;
  // 걷는 쪽에 있는 적을 먼저 고르고, 앞이 비었으면 가까운 적에게 굴린다: 떼를 등지고 걸을 때마다 빈 땅으로 굴러갔다. 바다에서는 늘 가까운 배
  let aim = fx.a;
  const front = aim !== null && player.moving && !state.voyage ? tlNearest(state, player.x, player.y, 320, foe => Math.cos(Math.atan2(foe.y - player.y, foe.x - player.x) - fx.a) < 0.3) : null;
  const near = front || tlAhead(state, tlNearest(state, player.x, player.y, 320), d => d / spec.speed);
  if (near) aim = Math.atan2(near.y - player.y, near.x - player.x);
  if (aim === null) {
    fx.cd = 0.2;
    return;
  }
  fx.cd += tlLevel(spec.every, level) * tlPace(state, 'hoop');
  const count = tlLevel(spec.count, level) + forgeMore(state, 'hoop');
  const r = tlLevel(spec.r, level) * tlArea(state, 'hoop');
  for (let i = 0; i < count; i++) {
    const a = aim + (i - (count - 1) / 2) * spec.fan;
    fx.list.push({ id: ++tools.seq, x: player.x, y: player.y - 10, vx: Math.cos(a) * spec.speed, vy: Math.sin(a) * spec.speed, r, until: state.t + tlLevel(spec.life, level) * gearMult(state, 'duration'), hits: new Set(), bossAt: -9 });
  }
  emit(state, 'toolThrow', { id: 'hoop', x: Math.round(player.x), y: Math.round(player.y) });
}

// ── 철퇴 ── 늘어나는 줄에 매달려 있다. 걸으면 끌려오고 방향을 바꾸면 휘둘린다. 빠를수록 아프다
const TL_CHAIN = 62; // 줄이 당기는 힘(1/s²)
const TL_CHAIN_TOP = 620; // 공이 낼 수 있는 가장 빠른 빠르기
const TL_CHAIN_SEA = Object.freeze({ spin: 760, top: 880 }); // 바다
function tlFlail(state, tools, level, dt) {
  const spec = toolSpec(state, 'flail');
  const { player } = state;
  const balls = tools.flail.balls;
  const count = 1 + forgeMore(state, 'flail');
  while (balls.length < count) balls.push({ id: ++tools.seq, x: player.x + (balls.length ? -40 : 40), y: player.y + 20, vx: 0, vy: 0, r: 16, speed: 0 });
  if (balls.length > count) balls.length = count;
  balls.forEach((ball, i) => tlFlailBall(state, ball, level, dt, i ? 0.64 : 1));
}
// reach = 줄 길이의 몫(둘째 공은 짧은 줄에 매달려 엇갈려 돈다)
function tlFlailBall(state, ball, level, dt, reach) {
  const spec = toolSpec(state, 'flail');
  const { player } = state;
  const len = tlLevel(spec.len, level) * tlArea(state, 'flail') * reach;
  const r = tlLevel(spec.r, level) * tlArea(state, 'flail');
  const base = tlDamage(state, 'flail', tlLevel(spec.damage, level));
  const dx = player.x - ball.x;
  const dy = player.y - 12 - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d > len) {
    const pull = (d - len) * TL_CHAIN;
    ball.vx += (dx / d) * pull * dt;
    ball.vy += (dy / d) * pull * dt;
    // 줄 끝에서 바깥으로 달아나는 속도는 줄이고, 옆으로 도는 속도는 살린다(휘두르는 맛)
    const out = -(ball.vx * dx + ball.vy * dy) / d;
    if (out > 0) {
      ball.vx += (dx / d) * out * Math.min(1, 9 * dt);
      ball.vy += (dy / d) * out * Math.min(1, 9 * dt);
    }
  }
  // 멈춰 있어도 천천히 돈다(가만히 선 사람 둘레도 지킨다). 바다에서는 늘 크게 돈다: 끌려오기만 하면 배는 앞에 있고 공은 고물 뒤에 있다
  const idle = state.voyage ? TL_CHAIN_SEA.spin : player.moving ? 260 : 300;
  const top = state.voyage ? TL_CHAIN_SEA.top : TL_CHAIN_TOP;
  if (idle) {
    ball.vx += (dy / d) * idle * dt;
    ball.vy += (-dx / d) * idle * dt;
  }
  const drag = Math.exp(-0.75 * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  const v = Math.hypot(ball.vx, ball.vy);
  if (v > top) {
    ball.vx *= top / v;
    ball.vy *= top / v;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (dist2(ball.x, ball.y, player.x, player.y) > 420 * 420) {
    ball.x = player.x;
    ball.y = player.y;
  }
  ball.r = r;
  ball.speed = Math.min(top, v);
  if (state.phase !== 'playing') return;
  const k = clamp((ball.speed - spec.slowAt) / (spec.fastAt - spec.slowAt), 0, 1);
  tlBallHits(state, ball, base * (spec.minScale + (spec.maxScale - spec.minScale) * k), spec.again * tlPace(state, 'flail'), spec.push * (0.4 + k), spec);
}

// ── 포효 ── 소리 고리가 퍼지며 지나는 적을 한 번씩 때리고 밀어낸다
function tlGong(state, tools, level, dt) {
  const spec = toolSpec(state, 'gong');
  const fx = tools.gong;
  const { player } = state;
  for (let i = fx.rings.length - 1; i >= 0; i--) {
    const ring = fx.rings[i];
    ring.r += spec.speed * dt;
    const edge = Math.min(ring.r, ring.max);
    for (const enemy of state.grid.query(ring.x, ring.y, ring.r + 60, tlNear)) {
      if (!tlLive(enemy) || ring.hits.has(enemy.id)) continue;
      const dx = enemy.x - ring.x;
      const dy = enemy.y - tlLift(enemy) - ring.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > edge + enemy.radius * 0.6) continue;
      ring.hits.add(enemy.id);
      if (!damageEnemy(state, enemy, ring.damage, 'gong', dx / d, dy / d, 0)) tlPush(enemy, dx / d, dy / d, ring.push);
    }
    if (!ring.boss && tlHitBoss(state, ring.x, ring.y, edge, ring.damage, 'gong')) ring.boss = true;
    if (ring.r >= ring.max) fx.rings.splice(i, 1);
  }
  if (!state.cards.owned.gong || fusedEl(state, 'gong') || state.phase !== 'playing') return;
  const ringOut = scale => {
    const max = tlLevel(spec.radius, level) * tlArea(state, 'gong');
    fx.roarAt = state.t;
    fx.rings.push({ id: ++tools.seq, x: player.x, y: player.y - 8, r: 12, max, damage: tlDamage(state, 'gong', tlLevel(spec.damage, level)) * scale, push: spec.push * scale, hits: new Set(), scale });
    emit(state, 'toolGong', { x: Math.round(player.x), y: Math.round(player.y), r: max, scale });
  };
  if (fx.second !== null && state.t >= fx.second) {
    fx.left -= 1;
    fx.second = fx.left > 0 ? state.t + spec.second : null;
    ringOut(spec.secondScale);
  }
  fx.cd -= dt;
  if (fx.cd > 0) return;
  if (!tlNearest(state, player.x, player.y, tlLevel(spec.radius, level) + 50)) {
    fx.cd = 0.15;
    return;
  }
  fx.cd += tlLevel(spec.every, level) * tlPace(state, 'gong');
  ringOut(1);
  fx.left = tlLevel(spec.rings, level) - 1 + forgeMore(state, 'gong');
  if (fx.left > 0) fx.second = state.t + spec.second;
}

// ── 중력구 ── 떼 쪽으로 날아가 닿으면 멈춰 서서 둘레의 적을 끌어당긴 뒤 터진다
function tlBubble(state, tools, level, dt) {
  const spec = toolSpec(state, 'bubble');
  const fx = tools.bubble;
  const { player } = state;
  const pop = tlLevel(spec.pop, level) * tlArea(state, 'bubble');
  const boss = tlBoss(state);
  for (let i = fx.list.length - 1; i >= 0; i--) {
    const ball = fx.list[i];
    if (ball.popAt) {
      ball.pull = pop * spec.pull;
      if (state.phase === 'playing') {
        for (const enemy of state.grid.query(ball.x, ball.y, ball.pull + 30, tlNear)) {
          if (!tlLive(enemy) || enemy.midboss) continue;
          const dx = ball.x - enemy.x;
          const dy = ball.y - enemy.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d > ball.pull || d < 10) continue;
          const go = Math.min(d - 8, spec.force * (enemy.elite || enemy.radius > 18 ? 0.3 : 1) * dt);
          enemy.x += (dx / d) * go;
          enemy.y += (dy / d) * go;
        }
      }
      if (state.t < ball.popAt) continue;
      fx.list.splice(i, 1);
      const hits = tlBlast(state, ball.x, ball.y, pop, tlDamage(state, 'bubble', tlLevel(spec.damage, level)), 'bubble', spec.push);
      emit(state, 'toolPop', { x: Math.round(ball.x), y: Math.round(ball.y), r: pop, hits });
      continue;
    }
    const near = tlNearest(state, ball.x, ball.y, 170);
    if (near) {
      const now = Math.atan2(ball.vy, ball.vx);
      const a = now + clamp(wrapAngle(Math.atan2(near.y - ball.y, near.x - ball.x) - now), -spec.turn * dt, spec.turn * dt);
      ball.vx = Math.cos(a) * spec.speed;
      ball.vy = Math.sin(a) * spec.speed;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (state.phase !== 'playing') continue;
    let stop = state.t >= ball.until || (Boolean(boss) && dist2(boss.x, boss.y - 30, ball.x, ball.y) < (ball.r + boss.radius) ** 2);
    if (!stop) {
      for (const enemy of state.grid.query(ball.x, ball.y, ball.r + 60, tlNear)) {
        if (!tlLive(enemy) || dist2(enemy.x, enemy.y - tlLift(enemy), ball.x, ball.y) > (ball.r + enemy.radius) ** 2) continue;
        stop = true;
        break;
      }
    }
    if (!stop) continue;
    ball.holdAt = state.t;
    ball.popAt = state.t + spec.hold;
  }
  if (!state.cards.owned.bubble || fusedEl(state, 'bubble') || state.phase !== 'playing') return;
  fx.cd -= dt;
  if (fx.cd > 0) return;
  const taken = [];
  const count = tlLevel(spec.count, level) + forgeMore(state, 'bubble');
  for (let i = 0; i < count; i++) { // 저마다 다른 떼로
    const spot = tlCrowd(state, player.x, player.y, tlSeaLook(state, spec.look), pop, taken) || taken[0];
    if (!spot) break;
    taken.push(spot);
    const a = Math.atan2(spot.y - player.y + 12, spot.x - player.x) + (i ? state.rng.range(-0.1, 0.1) : 0);
    fx.list.push({ id: ++tools.seq, x: player.x + Math.cos(a) * 12, y: player.y - 12 + Math.sin(a) * 12, vx: Math.cos(a) * spec.speed, vy: Math.sin(a) * spec.speed, r: tlLevel(spec.r, level) * tlArea(state, 'bubble'), pull: 0, at: state.t, until: state.t + spec.life * gearMult(state, 'duration'), holdAt: 0, popAt: 0 });
  }
  if (!taken.length) {
    fx.cd = 0.2;
    return;
  }
  fx.cd += tlLevel(spec.every, level) * tlPace(state, 'bubble');
  emit(state, 'toolThrow', { id: 'bubble', x: Math.round(player.x), y: Math.round(player.y) });
}

// ── 지뢰 ── 걷는 동안 발밑에 놓는다. 적이 밟으면 터진다. 바다에서는 배가 갈 자리로 던져 물에 띄운다(TL_MINE_SEA만큼 멀리서도 터진다)
const TL_MINE_SEA = 30;
function tlLandmine(state, tools, level, dt) {
  const spec = TOOL_SPEC.landmine;
  const fx = tools.landmine;
  const { player } = state;
  if (state.phase !== 'playing') return;
  const r = tlLevel(spec.radius, level) * tlArea(state, 'landmine');
  const damage = tlDamage(state, 'landmine', tlLevel(spec.damage, level));
  const boss = tlBoss(state);
  const trigger = spec.trigger + (state.voyage ? TL_MINE_SEA : 0);
  for (let i = fx.list.length - 1; i >= 0; i--) {
    const mine = fx.list[i];
    if (state.t < mine.armAt) continue;
    let stepped = Boolean(boss) && dist2(boss.x, boss.y, mine.x, mine.y) < (trigger + boss.radius) ** 2;
    if (!stepped) {
      for (const enemy of state.grid.query(mine.x, mine.y, trigger + 60, tlNear)) {
        if (!tlLive(enemy) || dist2(enemy.x, enemy.y, mine.x, mine.y) > (trigger + enemy.radius) ** 2) continue;
        stepped = true;
        break;
      }
    }
    if (!stepped) continue;
    fx.list.splice(i, 1);
    const hits = tlBlast(state, mine.x, mine.y, r, damage, 'landmine', spec.push);
    emit(state, 'toolMine', { x: Math.round(mine.x), y: Math.round(mine.y), r, hits });
  }
  if (!state.cards.owned.landmine || fusedEl(state, 'landmine')) return;
  fx.cd -= dt;
  if (fx.cd > 0) return;
  const pair = forgeMore(state, 'landmine'); // ★3: 걷는 길 양옆에 둘씩
  if (state.voyage) {
    const spot = tlCrowd(state, player.x, player.y, SEA_THROW, r, fx.list) || tlCrowd(state, player.x, player.y, SEA_THROW, r);
    if (!spot) return;
    const to = seaLead(state, spot, spec.arm);
    fx.cd = tlLevel(spec.every, level) * tlPace(state, 'landmine');
    for (const side of pair ? [-24, 24] : [0]) fx.list.push({ id: ++tools.seq, x: Math.round(to.x + side), y: Math.round(to.y), x0: player.x, y0: player.y - 16, armAt: state.t + spec.arm, at: state.t });
    while (fx.list.length > tlLevel(spec.max, level) + pair * 6) fx.list.shift();
    emit(state, 'toolThrow', { id: 'landmine', x: Math.round(player.x), y: Math.round(player.y) });
    return;
  }
  if (Math.hypot(player.vx, player.vy) < spec.walk) return;
  for (const mine of fx.list) if (dist2(mine.x, mine.y, player.x, player.y) < spec.spacing ** 2) return;
  fx.cd = tlLevel(spec.every, level) * tlPace(state, 'landmine');
  const v = Math.hypot(player.vx, player.vy) || 1;
  for (const side of pair ? [-20, 20] : [0]) fx.list.push({ id: ++tools.seq, x: Math.round(player.x - (player.vy / v) * side), y: Math.round(player.y + (player.vx / v) * side), armAt: state.t + spec.arm, at: state.t });
  while (fx.list.length > tlLevel(spec.max, level) + pair * 6) fx.list.shift();
  emit(state, 'toolDrop', { x: Math.round(player.x), y: Math.round(player.y) });
}

// 지금 나오는 나방 한 마리 체력(진화 순간의 큰 한 방 · 혼자 있는 속성이 센 정도를 여기에 맞춘다)
export function mothHp(state, curve) {
  const moth = ENEMIES.moth;
  const growth = moth.hpGrowthPer90s ? Math.floor(state.t / 90) * moth.hpGrowthPer90s : 0;
  return (moth.hp + growth) * curve;
}
