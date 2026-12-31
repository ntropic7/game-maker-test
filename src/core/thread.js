// 실험 A "빛실 올가미": 피오가 걸은 길이 빛실로 남고, 그 실로 적 떼를 한 바퀴 감아 닫으면 안쪽이 터진다.
// v0.15: 자동 사격이 없어 고리가 유일한 무기다. 자기 실을 가로지르면 그 자리에서 닫히고, 닫기 직전 안에 들 적이 미리 반짝인다(×N).
// 줄 인원이 실 길이(곧 그릴 수 있는 고리 크기)를 정한다. 안에 있던 길 잃은 주민은 줄에 붙는다.
// 판이 자라면 같은 감기가 불씨 고리(가두기)·당김 고리(끌어모으기)·달팽이 감기(원 안의 원)로 방식이 바뀐다.
// 수치는 config.js THREAD. 설계: docs/design/afterlight-v014-experiments.md, docs/design/afterlight-v015-verb-first.md §3
// v0.19 다올(weaver): 옛 강화 카드 5장을 시작 무기 둘의 단계로 합쳤다. 빛실(silk) = 실 수명·화상, 불 장판(blaze) = 장판 시간·피해·수.
// 진화: 별 감기(silk, 장판 안에서 한 번 더 감으면 별 폭발) · 불바다(blaze, 꺼지는 장판이 불 웅덩이를 흩뿌림) · 눈보라·천둥 장판(weapons.js).
// 옛 실험 thread(피오)는 옛 카드(threadLong·threadSharp·변신 카드)를 그대로 쓴다. 장비 배율(items.gearMult)은 둘 다 받는다.
// v0.21(Core-W): 무기 5단계(빛실 4·5단계 굵은 실, 얼음 장판 5단계 서리) + 전설 달무리(legend.js: 원을 닫으면 뜬다).
import { THREAD, EXPERIMENT, GOLD, PLAYER, OVERDRIVE, SPINES, WEAVER, DAOL_WEAPONS, WEAPON_EVOLVE, WEAPON_FORMS } from './config.js';
import { clamp, dist2, pointInPolygon, polygonArea, polygonCentroid } from './math.js';
import { addLight, openGoldWindows, emit, newId, lineMax, lighthouseRecharge, addOverdrive } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { canJoinNow, joinLost } from './line.js';
import { weaponLevel, byLevel, freezeInside, zapField, thunderField, shatterFrozen } from './weapons.js';
import { forgeSize, gearMult, isEvolved, isFormB, itemLevel, metaMult, metaAdd } from './items.js';
import { weaponPower } from './items.js';
import { KIT_RING, KIT_RING_FIELD, TOOL_SPEC, fuseExtra } from './kit.js';
import { threadTouch } from './charTools.js';
import { triggerMoonHalo, updateMoonHalo, haloHeld } from './legend.js';
import { silkHold, pillarField, netFields, seedFrost } from './evoForms.js';
import { VOYAGE_SILK } from './voyageTable.js';

const threadQuery = [];

export function setupThread(state) {
  const { player } = state;
  state.thread = {
    points: [{ x: player.x, y: player.y, d: 0, t: state.t }],
    walked: 0, // 지금까지 걸은 누적 거리(머리의 d)
    length: 0,
    max: THREAD.maxBase,
    near: 0,
    nearX: 0,
    nearY: 0,
    canClose: false,
    closeCd: 0,
    chain: 0,
    chainUntil: -1,
    loops: [], // 남아 있는 불씨 고리
    pulls: [], // 진행 중인 당김 고리
    sweeps: [], // 예약된 별 폭발 쓸기
    pools: [], // v0.19 불바다(불 장판 진화) 불 웅덩이 {id, x, y, r, until, dps}
    lastPoly: null,
    spiralUntil: -1,
    xform: null, // 'ringEmber' | 'ringPull'
    spiral: false,
    guide: null,
    guideTimer: 0,
    wraps: [], // 보스 감기 시각
    hx: player.x, // 직전 틱 머리 자리(이번 틱 이동 선분이 자기 실을 가로지르는지 본다)
    hy: player.y,
    lastLoopAt: -99,
    preview: null, // { x, y, count, poly } 닫을 수 있는 점에 가까우면 그 점으로 닫았을 때 안에 들 적
    previewIds: [],
    previewTimer: 0,
  };
  state.stats.exp = {
    id: state.experiment, // 'thread' | 'weaver'(v0.17 다올: 같은 빛실 + 화상·기본 장판)
    loops: 0,
    loopKills: 0,
    firstLoopAt: null,
    radii: [],
    maxKills: 0,
    goldLoops: 0,
    spirals: 0,
    emberRings: 0,
    pullRings: 0,
    bossWraps: 0,
    rescuedByLoop: 0,
    xform: null,
    spiral: false,
    snapped: 0, // 빛실 방패로 막은 횟수
    fields: 0, // 다올: 깐 장판 수
    fieldKills: 0, // 다올: 장판이 태워 쓰러뜨린 수
    trailKills: 0, // 다올: 빛실 화상으로 쓰러뜨린 수
    caught: 0, // 다올: 실과 장판이 막은 탄
  };
}

// v0.16: 실은 최근 몇 초 동안 걸은 길이다(5초 + 줄 1명마다 0.1초(최대 +1.2) + 긴 빛실 단계마다 1.5초).
// v0.19 다올: 빛실(silk) 2단계부터 단계마다 +1.5초(옛 긴 빛실 카드와 같은 몫, 옛 카드가 있으면 더한다)
export function threadLife(state) {
  const owned = state.cards?.owned?.threadLong || 0;
  // v0.21 다올 특기 긴 실(daolThread): 빛실 시간에 곱한다(meta 없으면 1)
  return (THREAD.lifetime + Math.min(THREAD.lifetimeVillagerMax, THREAD.lifetimePerVillager * state.line.length) + THREAD.lifetimePerLevel * owned
    + DAOL_WEAPONS.silk.lifePerLevel * silkBonus(state)) * metaMult(state, 'daolThread') * (isFormB(state, 'silk') ? WEAPON_FORMS.silk.lifeMult : fuseExtra(state, 'silk', 'life', 1)) * (state.voyage ? VOYAGE_SILK.life : 1);
}

// 다올 빛실 단계 덤(1단계 = 0). 옛 실험 thread(피오)는 0
function silkBonus(state) {
  return state.experiment === 'weaver' ? Math.max(0, weaponLevel(state, 'silk') - 1) : 0;
}

// 실 길이 어림 상한(최고 속도로 실 수명만큼 걸은 길이). 안내 원 크기와 봇이 쓴다. 다올은 ×1.08 빠르다(QA R3).
export function threadMax(state) {
  const speed = PLAYER.speed * (state.experiment === 'weaver' ? WEAVER.speedScale : 1);
  return Math.min(threadCap(state), threadLife(state) * speed);
}
// 실 길이 상한. v0.27 질긴 빛실(둘째 진화)은 상한도 늘어난다
function threadCap(state) {
  return THREAD.hardCap * (isFormB(state, 'silk') ? WEAPON_FORMS.silk.capMult : fuseExtra(state, 'silk', 'cap', 1)) * (state.voyage ? VOYAGE_SILK.life : 1);
}

export function updateThread(state, dt) {
  const thread = state.thread;
  if (!thread) return;
  const { player } = state;
  thread.closeCd = Math.max(0, thread.closeCd - dt);
  updateThreadEffects(state, dt);
  catchShots(state);
  if (state.phase !== 'playing') {
    thread.near = 0;
    thread.hx = player.x;
    thread.hy = player.y;
    return;
  }
  // 실 점 쌓기: 걸은 만큼 늘리고, 상한을 넘는 오래된 점은 버린다.
  const points = thread.points;
  const last = points[points.length - 1];
  const step = Math.sqrt(dist2(last.x, last.y, player.x, player.y));
  if (step >= THREAD.step) {
    thread.walked = last.d + step;
    points.push({ x: player.x, y: player.y, d: thread.walked, t: state.t });
  }
  thread.max = threadMax(state);
  const headD = last.d + Math.min(step, THREAD.step * 4);
  // 오래된 점(수명이 지난 점)과 길이 상한을 넘는 점을 버린다. 시각(t)이 없는 점(테스트가 직접 놓은 점)은 처음 본 때부터 센다.
  if (points[0].t === undefined) points[0].t = state.t;
  const life = threadLife(state);
  const cap = threadCap(state);
  while (points.length > 2 && (state.t - (points[0].t ?? state.t) > life || headD - points[0].d > cap)) {
    points.shift();
    if (points[0].t === undefined) points[0].t = state.t;
  }
  thread.length = headD - points[0].d;
  thread.canClose = thread.max >= THREAD.minLength;
  updateLure(state);
  updateTangle(state, dt);
  findClosure(state, headD);
  thread.hx = player.x;
  thread.hy = player.y;
  updateLoopPreview(state, dt, headD);
  updateGuide(state, dt);
}

// v0.33 다올의 실은 날아오는 것을 막는다: 실에 닿거나 장판 안에 들어온 탄(가시 · 진주 · 물)은 사라진다.
// 막 지나온 자리(머리에서 catchFrom 안)는 막지 않는다: 앞에서 오는 탄은 피하고, 뒤에서 오는 탄은 실이 막는다. 둘레를 한 바퀴 돌면 벽이 된다.
function catchShots(state) {
  const shots = state.enemyShots;
  if (state.experiment !== 'weaver' || !shots || !shots.length) return;
  const { points, loops } = state.thread;
  const head = points[points.length - 1].d - WEAVER.catchFrom;
  for (let i = shots.length - 1; i >= 0; i--) {
    const shot = shots[i];
    const reach = WEAVER.trailRange + (shot.r || SPINES.r);
    let hit = loops.some(ring => dist2(shot.x, shot.y, ring.cx, ring.cy) < ring.r * ring.r && pointInPolygon(shot.x, shot.y, ring.poly));
    for (let k = 0; !hit && k < points.length && points[k].d < head; k++) hit = dist2(shot.x, shot.y, points[k].x, points[k].y) < reach * reach;
    if (!hit) continue;
    shots.splice(i, 1);
    state.stats.exp.caught += 1;
    emit(state, 'threadCatch', { x: shot.x, y: shot.y });
  }
}

// 빛실 엉킴: 실 점(12 간격으로 확인)에 닿은 나방은 0.25초 동안 거의 못 움직인다(닿아 있는 동안 계속 갱신).
// v0.17 다올: 실에 닿은 적은 종류와 상관없이 불탄다(빛실 화상, 틱마다 한 번). 연습 무리는 고리로만 잡게 화상도 엉킴도 없다.
function updateTangle(state, dt) {
  const points = state.thread.points;
  const spec = THREAD.tangle;
  const until = state.t + spec.hold;
  const weaver = state.experiment === 'weaver';
  // 빛실 화상 범위는 큰 불씨(범위 장비)로 넓어지고, 화상은 빛실 단계(+50%씩)·옛 타는 빛실 카드·부싯돌(피해 장비)로 세진다
  // v0.21 빛실 4·5단계: 실이 굵어진다(닿는 폭 ×1.25·×1.5). thread.silkWidth = 그 배율(아트가 실 굵기에 쓴다)
  const silkWidth = weaver ? byLevel(DAOL_WEAPONS.silk.width, weaponLevel(state, 'silk') || 1) * fuseExtra(state, 'silk', 'width', 1) * forgeSize(state, 'silk') * (state.voyage ? VOYAGE_SILK.width : 1) : 1;
  state.thread.silkWidth = silkWidth;
  const range = weaver ? Math.max(spec.range, WEAVER.trailRange * gearMult(state, 'area') * silkWidth) : spec.range;
  const burnLevels = (state.cards?.owned?.trailBurn || 0) * WEAVER.trailPerLevel + silkBonus(state) * DAOL_WEAPONS.silk.burnPerLevel;
  // v0.22 무기 배율(기본 낮춤·★·빛 머금기, items.weaponPower)은 틱마다 싣는다(머금은 동안만 세게 탄다)
  const tough = weaver && isFormB(state, 'silk'); // v0.27 질긴 빛실: 걸린 적이 잠깐 묶인다
  const burn = weaver ? WEAVER.trailDps * (1 + burnLevels) * gearMult(state, 'damage') * weaponPower(state, 'silk') * (tough ? WEAPON_FORMS.silk.burnScale : 1) * dt : 0;
  const bigBurn = weaver ? fuseExtra(state, 'silk', 'big', 1) : 1;
  // v0.31 주워 쓰는 판: 닿는 순간은 한 방, 그 뒤로는 틱마다(charTools.threadTouch). 초당 피해는 카드에 적힌 수치 그대로다
  const drafted = weaver && Boolean(state.draft);
  const dps = drafted ? byLevel(TOOL_SPEC.silk.damage, weaponLevel(state, 'silk') || 1) * gearMult(state, 'damage') * weaponPower(state, 'silk') : 0;
  for (let i = points.length - 1; i >= 0; i -= 2) {
    const point = points[i];
    for (const enemy of state.grid.query(point.x, point.y, range + 12, threadQuery)) {
      if (enemy.dead || enemy.practice) continue;
      if (!weaver && (enemy.kind !== 'moth' || enemy.tangledUntil >= until)) continue;
      const r = (enemy.kind === 'moth' && !weaver ? spec.range : range) + enemy.radius * 0.5;
      if (dist2(enemy.x, enemy.y, point.x, point.y) > r * r) continue;
      if (enemy.kind === 'moth' && !drafted) enemy.tangledUntil = until; // v0.31 실 위에 세워 두지 않고 느리게만 한다(threadTouch)
      if (drafted) {
        if (enemy.burnT === state.t || haloHeld(state, enemy)) continue;
        enemy.burnT = state.t;
        if (threadTouch(state, enemy, dps, point.x, point.y, bigBurn)) weaverKill(state, 'trail');
      } else if (weaver && enemy.burnT !== state.t && !haloHeld(state, enemy)) {
        enemy.burnT = state.t;
        enemy.burnUntil = state.t + 0.2;
        if (tough) silkHold(state, enemy);
        // v0.28 진화한 실은 몸집이 큰 적(대장 · 막 보스)을 더 세게 죈다: 떼에게만 세지고 보스 앞에서는 그대로였다(재는 틀)
        if (damageEnemy(state, enemy, enemy.midboss || enemy.elite ? burn * bigBurn : burn, 'burn', 0, 0, 0)) weaverKill(state, 'trail');
      }
    }
  }
  // v0.38 바다의 보스: 몸 곁을 지나간 실도 닿은 것으로 친다(VOYAGE_SILK)
  const giant = drafted && state.voyage && state.voyage.boss;
  if (giant && !giant.dead && !giant.airborne && giant.burnT !== state.t) {
    const near = (giant.radius + VOYAGE_SILK.boss + range) ** 2;
    for (let i = points.length - 1; i >= 0; i -= 4) {
      if (dist2(giant.x, giant.y, points[i].x, points[i].y) > near) continue;
      giant.burnT = state.t;
      threadTouch(state, giant, dps, points[i].x, points[i].y, bigBurn);
      break;
    }
  }
  // v0.19 QA: 보스는 적 격자에 없어 빛실 화상이 닿지 않았다(감지 않는 다올은 보스를 거의 못 깎았다).
  // 실이 보스 몸에 닿아 있으면 화상의 절반을 껍질과 상관없는 고정 피해로 준다(틱마다 한 번). 큰 피해는 여전히 감기가 맡는다.
  const boss = state.boss;
  if (weaver && boss && boss.state !== 'dead' && boss.state !== 'enter') {
    const reach = (range + boss.radius) ** 2;
    const bodyY = boss.y - 30;
    // v0.31 주워 쓰는 판은 틱마다 모아서 준다: 프레임마다 때리면 보스가 내내 하얗게 번쩍인다
    if (drafted && state.t - (boss.silkT ?? -9) < TOOL_SPEC.silk.tick) return;
    let touches = false;
    for (let i = points.length - 1; i >= 0 && !touches; i -= 4) touches = dist2(boss.x, bodyY, points[i].x, points[i].y) <= reach;
    if (touches) {
      boss.silkT = state.t;
      damageBoss(state, (drafted ? dps * TOOL_SPEC.silk.tick : burn) * WEAVER.trailBossScale * bigBurn, 'loop', 'burn');
    }
  }
}

// 다올 처치 셈: 빛실 화상·장판 처치도 고리 처치처럼 등대를 충전하고 4마리마다 빛 1
function weaverKill(state, source) {
  const exp = state.stats.exp;
  if (source === 'trail') exp.trailKills += 1;
  else exp.fieldKills += 1;
  chargeFromKills(state, 1);
  exp.weaverLight = (exp.weaverLight || 0) + 1;
  if (exp.weaverLight % EXPERIMENT.killsPerLight === 0) addLight(state, 1, source);
}

// 다올 장판 수치: 불 장판(blaze) 단계 + 옛 장판 카드(있으면 더한다) + 줄 인원(용감한 주민이면 더 크게) + 장비(지속·피해)
function weaverFieldTime(state) {
  const legacy = WEAVER.fieldTimePerLevel * (state.cards?.owned?.fieldTime || 0);
  return (WEAVER.fieldTime + legacy + byLevel(DAOL_WEAPONS.blaze.timeAdd, weaponLevel(state, 'blaze'))) * gearMult(state, 'duration');
}
function weaverFieldDps(state) {
  const brave = itemLevel(state, 'brave');
  const per = brave ? byLevel(WEAVER.braveFieldPerVillager, brave) : WEAVER.fieldPerVillager;
  const cap = brave ? byLevel(WEAVER.braveFieldVillagerMax, brave) : WEAVER.fieldVillagerMax;
  const villagers = Math.min(cap, per * state.line.length);
  const power = WEAVER.fieldPowerPerLevel * (state.cards?.owned?.fieldPower || 0) + byLevel(DAOL_WEAPONS.blaze.power, weaponLevel(state, 'blaze'));
  return WEAVER.fieldDps * (1 + power + villagers) * gearMult(state, 'damage');
}
function weaverFieldMax(state) {
  // v0.21 다올 특기 장판 하나 더(daolExtra): 장판 최대 개수에 더한다
  return WEAVER.fieldMax + WEAVER.fieldCountPerLevel * (state.cards?.owned?.fieldCount || 0) + byLevel(DAOL_WEAPONS.blaze.countAdd, weaponLevel(state, 'blaze')) + metaAdd(state, 'daolExtra') + fuseExtra(state, 'blaze', 'max', 0);
}

// v0.21 다올 특기 넓은 장판(daolField): 장판(불·얼음·번개)을 닫은 원의 중심에서 그 배율만큼 넓힌다(닫는 순간 안쪽 판정은 원 그대로)
function widenField(poly, cx, cy, scale) {
  if (scale === 1) return poly;
  return poly.map(point => ({ ...point, x: cx + (point.x - cx) * scale, y: cy + (point.y - cy) * scale }));
}

// 불타는 고리(장판)를 깐다: 빛실 불씨 고리 변신, 또는 다올의 기본 장판
function placeField(state, { id, poly, cx, cy, r, baseKills = 0 }) {
  const thread = state.thread;
  const weaver = state.experiment === 'weaver';
  if (weaver) {
    const scale = metaMult(state, 'daolField');
    poly = widenField(poly, cx, cy, scale);
    r *= scale;
  }
  const duration = weaver ? weaverFieldTime(state) : THREAD.ember.duration;
  const dps = weaver ? weaverFieldDps(state) * (state.draft ? KIT_RING_FIELD : 1) : THREAD.ember.dps;
  const max = weaver ? weaverFieldMax(state) : THREAD.ember.max;
  // v0.18 다올 장판 무기는 고리 하나에 겹친다(얼음·번개 단계를 장판에 붙인다)
  const ice = weaver ? weaponLevel(state, 'iceField') : 0;
  const zap = weaver ? weaponLevel(state, 'zapField') : 0;
  thread.loops.push({ id, poly, cx, cy, r, kind: 'ember', until: state.t + duration, dps, boss: weaver, kills: 0, baseKills, ice, zap });
  while (thread.loops.length > max) {
    const old = thread.loops.shift();
    emit(state, 'emberRingEnd', { id: old.id });
    fieldGoesOut(state, old); // 상한을 넘어 꺼지는 장판도 불바다면 불씨를 흩뿌린다
  }
  state.stats.exp.emberRings += 1;
  if (weaver) state.stats.exp.fields += 1;
  emit(state, 'emberRing', { id, poly: thinPoly(poly), cx, cy, until: state.t + duration, field: weaver, ice, zap });
}

// 나방 유인점: 실이 충분히 길면 실 점들의 무게중심(원을 그리면 원 안쪽, 곧게 걸으면 실 중간). enemies.updateMoth가 읽는다.
function updateLure(state) {
  const thread = state.thread;
  if (thread.length < THREAD.lureMinLength || thread.points.length < 6) {
    thread.lureOn = false;
    return;
  }
  let sx = 0;
  let sy = 0;
  for (const point of thread.points) {
    sx += point.x;
    sy += point.y;
  }
  thread.lureX = sx / thread.points.length;
  thread.lureY = sy / thread.points.length;
  thread.lureOn = true;
}

// 닫힘 찾기: ① 자기 실을 가로지르면(교차) ② 머리가 오래된 점에 닿거나(24) 그쪽으로 가며 가까우면(40, 자동 붙임) 닫는다.
function findClosure(state, headD) {
  const thread = state.thread;
  const { player } = state;
  const points = thread.points;
  thread.near = 0;
  if (!thread.canClose) return;
  const speed = Math.hypot(player.vx, player.vy) || 1;
  const dirX = player.vx / speed;
  const dirY = player.vy / speed;
  let best = null;
  let bestNear = null;
  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    if (headD - point.d < THREAD.skipRecent) break; // 여기부터는 너무 최근 점
    if (headD - point.d < THREAD.minLength) break; // 이 점으로 닫으면 둘레가 모자란다(더 최근 점도 마찬가지)
    const dx = point.x - player.x;
    const dy = point.y - player.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > THREAD.nearDist * THREAD.nearDist) continue;
    if (!bestNear || d2 < bestNear.d2) bestNear = { i, d2 };
    if (d2 <= THREAD.closeDist * THREAD.closeDist) {
      if (best === null) best = i;
    } else if (d2 <= THREAD.snapDist * THREAD.snapDist && speed > 20) {
      const d = Math.sqrt(d2);
      if ((dx / d) * dirX + (dy / d) * dirY >= THREAD.snapDot && best === null) best = i;
    }
  }
  if (bestNear) {
    const d = Math.sqrt(bestNear.d2);
    thread.near = clamp(1 - (d - THREAD.closeDist) / (THREAD.nearDist - THREAD.closeDist), 0, 1);
    thread.nearX = points[bestNear.i].x;
    thread.nearY = points[bestNear.i].y;
  }
  if (thread.closeCd > 0) return;
  // v0.15: 이번 틱 머리 이동(직전 자리 → 지금 자리)이 자기 실의 오래된 선분을 가로지르면 그 교차점에서 닫는다.
  // 사람은 원을 "딱 맞춰" 닫지 않고 지나쳐 가로지른다(v0.14는 24 안에 들어야만 닫혀서 거의 닫히지 않았다).
  const crossing = findCrossing(state, headD);
  if (crossing) {
    closeLoop(state, crossing.poly, crossing.area);
    return;
  }
  if (best === null) return;
  const poly = points.slice(best).map(point => ({ x: point.x, y: point.y }));
  poly.push({ x: player.x, y: player.y });
  const area = polygonArea(poly);
  if (area < THREAD.minArea) return; // 너무 납작한 고리는 닫지 않는다(실은 그대로)
  closeLoop(state, poly, area);
}

// 머리 이동 선분과 오래된 실 선분의 교차. 가장 최근 선분부터 보며, 넓이가 모자라면 더 오래된 교차를 본다.
function findCrossing(state, headD) {
  const thread = state.thread;
  const { player } = state;
  const points = thread.points;
  const ax = thread.hx;
  const ay = thread.hy;
  const bx = player.x;
  const by = player.y;
  if (ax === bx && ay === by) return null;
  for (let i = points.length - 2; i >= 0; i--) {
    const p = points[i];
    const q = points[i + 1];
    if (headD - q.d < THREAD.skipRecent) continue;
    if (headD - p.d < THREAD.minLength) continue;
    const hit = segmentHit(ax, ay, bx, by, p.x, p.y, q.x, q.y);
    if (!hit) continue;
    const poly = [hit];
    for (let j = i + 1; j < points.length; j++) poly.push({ x: points[j].x, y: points[j].y });
    poly.push({ x: bx, y: by });
    const area = polygonArea(poly);
    if (area >= THREAD.minArea) return { poly, area };
  }
  return null;
}

// 선분 AB와 PQ의 교차점(없으면 null)
function segmentHit(ax, ay, bx, by, px, py, qx, qy) {
  const rx = bx - ax;
  const ry = by - ay;
  const sx = qx - px;
  const sy = qy - py;
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) < 1e-9) return null;
  const tx = px - ax;
  const ty = py - ay;
  const t = (tx * sy - ty * sx) / denom;
  const u = (tx * ry - ty * rx) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: ax + rx * t, y: ay + ry * t };
}

// 미리 보기: 닫을 수 있는 오래된 점이 90 안이면, 그 점으로 닫았을 때 안에 들 적을 표시(enemy.inPreview)하고 수를 센다.
function updateLoopPreview(state, dt, headD) {
  const thread = state.thread;
  thread.previewTimer -= dt;
  if (thread.previewTimer > 0) return;
  thread.previewTimer = THREAD.previewEvery;
  clearLoopPreview(state);
  if (thread.near <= 0 || !thread.canClose) return;
  const { player } = state;
  const points = thread.points;
  let index = -1;
  let bestD2 = THREAD.nearDist * THREAD.nearDist;
  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    if (headD - point.d < THREAD.minLength) break;
    const d2 = dist2(point.x, point.y, player.x, player.y);
    if (d2 <= bestD2) {
      bestD2 = d2;
      index = i;
    }
  }
  if (index < 0) return;
  const poly = points.slice(index).map(point => ({ x: point.x, y: point.y }));
  poly.push({ x: player.x, y: player.y });
  if (polygonArea(poly) < THREAD.minArea) return;
  const center = polygonCentroid(poly);
  let reach = 0;
  for (const point of poly) reach = Math.max(reach, dist2(point.x, point.y, center.x, center.y));
  reach = Math.sqrt(reach) + 16;
  let count = 0;
  for (const enemy of state.grid.query(center.x, center.y, reach, threadQuery)) {
    if (enemy.dead || !pointInPolygon(enemy.x, enemy.y, poly)) continue;
    enemy.inPreview = true;
    thread.previewIds.push(enemy);
    count++;
  }
  const boss = state.boss;
  if (boss && boss.state !== 'dead' && boss.state !== 'enter' && pointInPolygon(boss.x, boss.y, poly)) count += GOLD.bossWeight;
  thread.preview = { x: Math.round(points[index].x), y: Math.round(points[index].y), count, poly: thinPoly(poly, THREAD.previewPolyMax) };
}

function clearLoopPreview(state) {
  const thread = state.thread;
  for (const enemy of thread.previewIds) enemy.inPreview = false;
  thread.previewIds.length = 0;
  thread.preview = null;
}

// 고리 닫힘: 안쪽 적 피해·구출·금빛·보스 감기. 닫힌 실은 지우고 피오 자리부터 다시 자란다.
function closeLoop(state, poly, area) {
  const thread = state.thread;
  const exp = state.stats.exp;
  const { player } = state;
  const center = polygonCentroid(poly);
  const r = Math.sqrt(area / Math.PI);
  const n = state.line.length;
  const id = newId(state);
  thread.closeCd = THREAD.cooldown;
  thread.chain = state.t <= thread.chainUntil ? Math.min(THREAD.chainMax, thread.chain + 1) : 1;
  thread.chainUntil = state.t + THREAD.chainWindow;
  thread.lastLoopAt = state.t;
  clearLoopPreview(state);
  // 피해 = (50 + 8n) × 날선 빛실(단계마다 +50%) × 연속 배율(6초 안 연속 고리마다 +10%, 최대 +50%)
  const sharp = 1 + THREAD.sharpPerLevel * (state.cards?.owned?.threadSharp || 0);
  const chainMult = Math.min(THREAD.chainMultMax, 1 + THREAD.chainStep * (thread.chain - 1));
  const raw = (THREAD.damageBase + THREAD.damagePerVillager * n) * sharp * chainMult * gearMult(state, 'damage');
  // v0.19 별 감기(다올 빛실 진화): 지금 타는 장판 안에서 한 번 더 감으면(새 고리 중심이 장판 안) 별 폭발. 새 장판을 깔기 전에 본다.
  const weaver = state.experiment === 'weaver';
  // v0.22 무기 배율: 고리 처치 원인 loop는 불 장판(blaze) 몫이라(config WEAPON_KILL_CAUSES) 불 장판 배율, 별 감기 쓸기(starWrap)는 빛실(silk) 배율
  const damage = raw * weaponPower(state, 'blaze') * (weaver && state.draft ? byLevel(KIT_RING, weaponLevel(state, 'blaze') || 1) : 1);
  const wrap = weaver && isEvolved(state, 'silk') && thread.loops.some(ring => ring.kind === 'ember' && pointInPolygon(center.x, center.y, ring.poly));
  // 달팽이 감기: 직전 고리 안에서 3.5초 안에 한 번 더 닫았나
  const spiral = wrap || (thread.spiral && state.t <= thread.spiralUntil && thread.lastPoly && pointInPolygon(center.x, center.y, thread.lastPoly));
  const inside = enemiesInside(state, poly, center, r);
  // v0.18 다올 얼음 장판: 닫는 순간 안의 적이 언다(처음 한 방보다 먼저: 3단계 깨짐이 처음 한 방에도 붙는다)
  if (state.experiment === 'weaver') freezeInside(state, inside, center.x, center.y);
  const boss = state.boss;
  const bossInside = Boolean(boss && boss.state !== 'dead' && boss.state !== 'enter' && pointInPolygon(boss.x, boss.y, poly));
  const k = inside.length + (bossInside ? GOLD.bossWeight : 0);
  let kills = 0;
  let kind = 'snare';
  if (thread.xform === 'ringPull') {
    // 당김 고리: 0.6초 끌어모은 뒤 터진다(그동안 붙잡힌 적은 공격하지 않는다).
    kind = 'pull';
    for (const enemy of inside) enemy.stun = Math.max(enemy.stun || 0, THREAD.pull.duration + 0.05);
    thread.pulls.push({ id, poly, cx: center.x, cy: center.y, r, until: state.t + THREAD.pull.duration, ids: inside.map(enemy => enemy.id), damage: damage * THREAD.pull.damageScale, k, chain: thread.chain, spiral, bossInside });
    exp.pullRings += 1;
    emit(state, 'loopPull', { id, poly: thinPoly(poly), cx: center.x, cy: center.y, dur: THREAD.pull.duration });
  } else {
    kills = hitInside(state, inside, damage, center);
    if (thread.xform === 'ringEmber' || state.experiment === 'weaver') {
      kind = 'ember';
      placeField(state, { id, poly, cx: center.x, cy: center.y, r, baseKills: kills });
    }
  }
  if (spiral) {
    kind = 'spiral';
    exp.spirals += 1;
    if (wrap) exp.starWraps = (exp.starWraps || 0) + 1;
    const base = state.rng.range(0, Math.PI * 2);
    const sweepDamage = raw * weaponPower(state, weaver ? 'silk' : 'blaze') * THREAD.spiral.damageScale;
    // 처치 원인: 다올 별 감기는 starWrap(빛실 몫), 옛 달팽이 감기는 loop
    const cause = weaver ? 'starWrap' : 'loop';
    thread.sweeps.push({ x: center.x, y: center.y, base, at: state.t, sweep: 1, damage: sweepDamage, cause, wrap });
    thread.sweeps.push({ x: center.x, y: center.y, base: base + Math.PI / THREAD.spiral.rays, at: state.t + THREAD.spiral.sweepGap, sweep: 2, damage: sweepDamage, cause, wrap });
  }
  // 보스 감기: 고리가 보스를 감싸면 껍질과 상관없이 크게 아프다. 6초 안에 2번이면 껍질이 풀려 3초 기절.
  if (bossInside) bossWrap(state, damage);
  // v0.21 전설 달무리(다올): 원을 닫으면(대기가 끝났으면) 그 원 위에 달무리가 떠 둘레 적을 끌어모은 뒤 내리친다(legend.js)
  if (weaver) triggerMoonHalo(state, center.x, center.y, r);
  // 구출: 고리 안 길 잃은 주민은 줄에 붙는다.
  let rescued = 0;
  for (let i = state.lost.length - 1; i >= 0; i--) {
    const villager = state.lost[i];
    if (!canJoinNow(villager) || state.line.length >= lineMax(state)) continue;
    if (!pointInPolygon(villager.x, villager.y, poly)) continue;
    joinLost(state, i);
    rescued++;
  }
  thread.lastPoly = poly;
  thread.spiralUntil = state.t + THREAD.spiral.window;
  player.inv = Math.max(player.inv, THREAD.closeInvuln);
  // 닫힌 실은 지우고 피오 자리부터 다시 자란다(같은 고리 연타 방지).
  thread.points = [{ x: player.x, y: player.y, d: thread.walked, t: state.t }];
  thread.hx = player.x;
  thread.hy = player.y;
  exp.loops += 1;
  exp.rescuedByLoop += rescued;
  exp.radii.push(Math.round(r));
  if (exp.firstLoopAt === null) exp.firstLoopAt = Math.round(state.t * 10) / 10;
  if (kind !== 'pull') finishLoop(state, { id, poly, center, r, area, kills, k, kind, rescued, bossInside });
  else emit(state, 'loopStart', { id, cx: center.x, cy: center.y, r, rescued });
}

// 고리 처치 마무리(즉시 터지는 고리, 또는 당김이 끝난 고리): 빛·등대 충전·금빛·사건.
function finishLoop(state, { id, poly, center, r, area, kills, k, kind, rescued = 0, chain = null, bossInside = false }) {
  const thread = state.thread;
  const exp = state.stats.exp;
  exp.loopKills += kills;
  exp.maxKills = Math.max(exp.maxKills, kills);
  // 금빛 올가미: 한 고리로 쓰러뜨린 수(보스를 감았으면 6으로 센다)가 12 이상(QA X8: 안에 든 수가 아니라 쓰러뜨린 수)
  const total = kills + (bossInside ? GOLD.bossWeight : 0);
  // 연습 고리는 금빛 창을 열지 않는다(v0.16: 연습 직후 카드 창이 바로 떠 흐름이 끊겼다). 보상은 탄막 폭주다.
  const practicing = Boolean(state.practice && state.practice.phase !== 'done' && state.practice.phase !== 'missed');
  const gold = !practicing && total >= EXPERIMENT.loopGold;
  if (gold) {
    exp.goldLoops += 1;
    openGoldWindows(state, { kind: 'loop', k: total, windows: total >= EXPERIMENT.loopDazzling ? 2 : 1, x: center.x, y: center.y });
  }
  chargeFromKills(state, kills);
  addLight(state, Math.floor(kills / EXPERIMENT.killsPerLight), 'loop');
  // v0.16 탄막 폭주: 적을 감은 고리 +3초, 금빛 올가미 +5초, 빈 고리 +1초(상한 8초)
  addOverdrive(state, gold ? OVERDRIVE.loopGold : k > 0 ? OVERDRIVE.loop : OVERDRIVE.loopEmpty, 'loop');
  state.hitStop = Math.max(state.hitStop, gold ? GOLD.hitStop : THREAD.hitStop);
  emit(state, 'loopClosed', { id, poly: thinPoly(poly), cx: center.x, cy: center.y, r, area: Math.round(area || Math.PI * r * r), kills, enemies: k, chain: chain ?? thread.chain, gold, kind, rescued });
}

// 고리로 쓰러뜨린 적 6마리마다 등대 충전 1초(고리와 등대가 서로 먹여 준다).
function chargeFromKills(state, kills) {
  const lighthouse = state.lighthouse;
  if (kills <= 0 || lighthouse.charge >= 1) return;
  lighthouse.charge = Math.min(1, lighthouse.charge + kills / THREAD.killsPerChargeSecond / lighthouseRecharge(state));
  if (lighthouse.charge >= 1) emit(state, 'lighthouseReady', { x: lighthouse.x, y: lighthouse.y });
}

function enemiesInside(state, poly, center, r) {
  const found = [];
  let reach = 0;
  for (const point of poly) reach = Math.max(reach, dist2(point.x, point.y, center.x, center.y));
  reach = Math.sqrt(reach) + 24;
  for (const enemy of state.grid.query(center.x, center.y, reach, threadQuery)) {
    if (enemy.dead) continue;
    if (pointInPolygon(enemy.x, enemy.y, poly) || nearBoundary(enemy.x, enemy.y, poly, THREAD.captureMargin + (enemy.radius || 0) * 0.5)) found.push(enemy);
  }
  return found;
}

// 다각형 경계(선분들)에서 margin 안인가(고리에 걸친 적도 잡는다)
function nearBoundary(x, y, poly, margin) {
  const m2 = margin * margin;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax = poly[j].x;
    const ay = poly[j].y;
    const bx = poly[i].x;
    const by = poly[i].y;
    const vx = bx - ax;
    const vy = by - ay;
    const len2 = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / len2));
    const px = ax + vx * t - x;
    const py = ay + vy * t - y;
    if (px * px + py * py <= m2) return true;
  }
  return false;
}

function hitInside(state, enemies, damage, center) {
  let kills = 0;
  for (const enemy of enemies) {
    if (enemy.dead) continue;
    const d = Math.sqrt(dist2(enemy.x, enemy.y, center.x, center.y)) || 1;
    if (damageEnemy(state, enemy, damage, 'loop', (enemy.x - center.x) / d, (enemy.y - center.y) / d, 0)) kills++;
  }
  return kills;
}

function bossWrap(state, damage) {
  const thread = state.thread;
  const boss = state.boss;
  if (boss.airborne) return; // v0.27 뛰어오른 보스는 고리에 안 걸린다(bossLeap.js)
  const spec = THREAD.bossWrap;
  damageBoss(state, damage * spec.damageScale, 'loop');
  thread.wraps = thread.wraps.filter(t => state.t - t <= spec.window);
  thread.wraps.push(state.t);
  state.stats.exp.bossWraps += 1;
  const count = thread.wraps.length;
  emit(state, 'bossWrapped', { x: boss.x, y: boss.y, count });
  if (count >= spec.count && boss.state !== 'stun' && boss.hp > 0) {
    thread.wraps = [];
    boss.state = 'stun';
    boss.timer = spec.stun;
    boss.chargesLeft = 0;
    state.stats.stunned += 1;
    emit(state, 'bossStun', { x: boss.x, y: boss.y, stoneX: boss.x, stoneY: boss.y, broken: false, by: 'wrap' });
  }
}

// 불씨 고리(남아서 타는 고리)·당김 고리·별 폭발 쓸기
function updateThreadEffects(state, dt) {
  const thread = state.thread;
  const spec = THREAD.ember;
  const boss = state.boss;
  for (let i = thread.loops.length - 1; i >= 0; i--) {
    const ring = thread.loops[i];
    if (state.t >= ring.until) {
      thread.loops.splice(i, 1);
      emit(state, 'emberRingEnd', { id: ring.id });
      fieldGoesOut(state, ring); // v0.19 불바다
      continue;
    }
    // v0.22 장판 피해에도 불 장판(blaze) 무기 배율을 틱마다 싣는다(깔 때가 아니라 지금 머금었는지를 본다)
    const dps = (ring.dps ?? spec.dps) * weaponPower(state, 'blaze');
    // 다올 장판은 보스도 태운다(껍질 무시, 초당 × 1.5)
    const bossIn = Boolean(ring.boss && boss && boss.state !== 'dead' && boss.state !== 'enter' && pointInPolygon(boss.x, boss.y, ring.poly));
    if (bossIn) damageBoss(state, dps * WEAVER.fieldBossScale * dt, 'loop', 'ember');
    const inside = enemiesInside(state, ring.poly, { x: ring.cx, y: ring.cy }, ring.r);
    if (ring.zap) {
      zapField(state, ring, inside, dt); // v0.18 번개 장판
      // v0.19 천둥 장판(번개 장판 진화): 장판 안 모두에게 주기적으로. 쓰러뜨린 수는 장판 처치로 센다
      const thunderKills = thunderField(state, ring, inside, dt, bossIn);
      for (let k = 0; k < thunderKills; k++) fieldKill(state, ring);
    }
    // v0.27 불기둥(불 장판 둘째 진화): 장판마다 차례로 솟는다
    if (ring.boss && isFormB(state, 'blaze')) {
      const pillarKills = pillarField(state, ring, inside, dt, bossIn);
      for (let k = 0; k < pillarKills; k++) fieldKill(state, ring);
    }
    // v0.21 얼음 장판 5단계 서리: 장판에 들어온 적도 잠깐 언다(한 적은 frostGap초에 한 번, 이미 언 적은 그대로)
    if (ring.ice && byLevel(DAOL_WEAPONS.iceField.frost, ring.ice)) frostField(state, ring, inside);
    for (const enemy of inside) {
      enemy.emberUntil = state.t + 0.15; // 안에 있는 동안 느려진다(enemies.js가 speedScale로 읽는다)
      if (ring.ice) enemy.iceSlowUntil = state.t + 0.15; // 얼음 장판은 더 느리게
      if (!haloHeld(state, enemy) && damageEnemy(state, enemy, dps * dt, 'ember', 0, 0, 0)) {
        state.stats.exp.loopKills += 1;
        if (state.experiment === 'weaver') state.stats.exp.fieldKills += 1;
        chargeFromKills(state, 1);
        ring.kills = (ring.kills || 0) + 1;
        // "한 번에 최대"는 고리 하나의 몫: 닫힐 때 처치 + 그 불씨 고리가 태운 수
        state.stats.exp.maxKills = Math.max(state.stats.exp.maxKills, (ring.baseKills || 0) + ring.kills);
        if (ring.kills % EXPERIMENT.killsPerLight === 0) addLight(state, 1, 'ember');
      }
    }
  }
  for (let i = thread.pulls.length - 1; i >= 0; i--) {
    const pull = thread.pulls[i];
    const enemies = pull.ids.map(id => state.enemies.find(enemy => enemy.id === id)).filter(enemy => enemy && !enemy.dead);
    for (const enemy of enemies) {
      const dx = pull.cx - enemy.x;
      const dy = pull.cy - enemy.y;
      const d = Math.hypot(dx, dy);
      if (d > 2) {
        const stepLen = Math.min(d, THREAD.pull.speed * dt);
        enemy.x += (dx / d) * stepLen;
        enemy.y += (dy / d) * stepLen;
      }
    }
    if (state.t >= pull.until) {
      thread.pulls.splice(i, 1);
      const kills = hitInside(state, enemies, pull.damage, { x: pull.cx, y: pull.cy });
      finishLoop(state, { id: pull.id, poly: pull.poly, center: { x: pull.cx, y: pull.cy }, r: pull.r, area: 0, kills, k: pull.k, kind: 'pull', chain: pull.chain, bossInside: pull.bossInside });
      // 다올: 당김 고리도 끌어모은 자리에 장판을 깐다
      if (state.experiment === 'weaver') placeField(state, { id: pull.id, poly: pull.poly, cx: pull.cx, cy: pull.cy, r: pull.r, baseKills: kills });
    }
  }
  for (let i = thread.sweeps.length - 1; i >= 0; i--) {
    const sweep = thread.sweeps[i];
    if (state.t < sweep.at) continue;
    thread.sweeps.splice(i, 1);
    starSweep(state, sweep);
  }
  if (thread.pools && thread.pools.length) updateEmberPools(state, dt);
  const netKills = netFields(state, dt); // v0.27 번개 그물(번개 장판 둘째 진화)
  for (let k = 0; k < netKills; k++) fieldKill(state);
  shatterFrozen(state); // v0.19 눈보라: 언 채 쓰러진 적에서 얼음 조각
  updateMoonHalo(state, dt); // v0.21 전설 달무리: 끌어모으기 → 내리치기
}

// v0.21 얼음 장판 5단계 서리: 장판 안의 얼지 않은 적을 frostTime초(× 지속 장비) 얼린다. 깨짐(언 적 피해 배율)은 장판의 단계를 따른다.
// 중간 보스는 midboss.js의 기절 상한을 따르므로 건드리지 않는다.
function frostField(state, ring, inside) {
  const spec = DAOL_WEAPONS.iceField;
  const time = spec.frostTime * gearMult(state, 'duration');
  const shatter = byLevel(spec.shatter, ring.ice);
  let count = 0;
  const fresh = isFormB(state, 'iceField') ? [] : null; // v0.27 번지는 얼음의 씨앗
  for (const enemy of inside) {
    if (enemy.dead || enemy.practice || enemy.midboss || enemy.frozenUntil > state.t) continue;
    if (enemy.frostAt !== undefined && state.t - enemy.frostAt < spec.frostGap) continue;
    enemy.frostAt = state.t;
    enemy.stun = Math.max(enemy.stun || 0, time);
    enemy.frozenUntil = state.t + time;
    enemy.shatter = shatter;
    if (fresh) fresh.push(enemy);
    count++;
  }
  if (!count) return;
  if (fresh) seedFrost(state, fresh);
  state.stats.exp.freezes = (state.stats.exp.freezes || 0) + count;
  // 사건은 장판마다 0.5초에 한 번만(적이 하나씩 들어올 때마다 얼음 소리가 쏟아지지 않게)
  if (ring.frostEventAt !== undefined && state.t - ring.frostEventAt < 0.5) return;
  ring.frostEventAt = state.t;
  emit(state, 'freeze', { x: Math.round(ring.cx), y: Math.round(ring.cy), count, evolved: false, frost: true });
}

// 장판 처치 셈(천둥·불 웅덩이처럼 장판에서 나온 피해로 쓰러뜨렸을 때): 장판으로 태운 처치와 같게 센다
function fieldKill(state, ring = null) {
  const exp = state.stats.exp;
  exp.loopKills += 1;
  if (state.experiment === 'weaver') exp.fieldKills += 1;
  chargeFromKills(state, 1);
  if (ring) {
    ring.kills = (ring.kills || 0) + 1;
    exp.maxKills = Math.max(exp.maxKills, (ring.baseKills || 0) + ring.kills);
    if (ring.kills % EXPERIMENT.killsPerLight === 0) addLight(state, 1, 'ember');
  } else {
    exp.weaverLight = (exp.weaverLight || 0) + 1;
    if (exp.weaverLight % EXPERIMENT.killsPerLight === 0) addLight(state, 1, 'ember');
  }
}

// v0.19 불바다(불 장판 진화): 장판이 꺼질 때 장판 안 몇 곳에 작은 불 웅덩이를 흩뿌린다(장판과 같은 초당 피해, poolTime초).
// 자리는 난수 없이 장판 중심에서 고르게 돌린 방향(판 흐름을 바꾸지 않는다). 다각형 밖이면 중심 쪽으로 당긴다.
function fieldGoesOut(state, ring) {
  if (state.experiment !== 'weaver' || ring.kind !== 'ember' || !isEvolved(state, 'blaze')) return;
  const thread = state.thread;
  const spec = WEAPON_EVOLVE.blaze;
  const r = spec.poolRadius * gearMult(state, 'area') * metaMult(state, 'daolField'); // 다올 특기 넓은 장판은 불 웅덩이도 넓힌다
  const until = state.t + spec.poolTime * gearMult(state, 'duration');
  const spots = [];
  for (let i = 0; i < spec.pools; i++) {
    const a = (ring.id || 0) * 2.399 + (i * Math.PI * 2) / spec.pools;
    let d = ring.r * spec.spread * (0.7 + 0.2 * (i % 2));
    let x = ring.cx;
    let y = ring.cy;
    for (let tries = 0; tries < 3; tries++, d *= 0.5) {
      const px = ring.cx + Math.cos(a) * d;
      const py = ring.cy + Math.sin(a) * d;
      if (pointInPolygon(px, py, ring.poly)) {
        x = px;
        y = py;
        break;
      }
    }
    thread.poolSeq = (thread.poolSeq || 0) + 1;
    const pool = { id: thread.poolSeq, x: Math.round(x), y: Math.round(y), r, until, dps: ring.dps ?? WEAVER.fieldDps };
    thread.pools.push(pool);
    spots.push({ x: pool.x, y: pool.y, r, until });
  }
  state.stats.exp.emberPools = (state.stats.exp.emberPools || 0) + spots.length;
  emit(state, 'emberSpread', { id: ring.id, x: Math.round(ring.cx), y: Math.round(ring.cy), pools: spots });
}

// 불 웅덩이: 안의 적이 타고 느려진다(장판과 같다). 처치 원인 emberPool
function updateEmberPools(state, dt) {
  const thread = state.thread;
  const boss = state.boss;
  const power = weaponPower(state, 'blaze'); // v0.22 불바다 웅덩이도 불 장판 몫
  for (let i = thread.pools.length - 1; i >= 0; i--) {
    const pool = thread.pools[i];
    if (state.t >= pool.until) {
      thread.pools.splice(i, 1);
      continue;
    }
    for (const enemy of state.grid.query(pool.x, pool.y, pool.r + 24, threadQuery)) {
      if (enemy.dead || enemy.practice) continue;
      const reach = pool.r + enemy.radius * 0.5;
      if (dist2(enemy.x, enemy.y, pool.x, pool.y) > reach * reach) continue;
      enemy.emberUntil = state.t + 0.15;
      if (!haloHeld(state, enemy) && damageEnemy(state, enemy, pool.dps * power * dt, 'emberPool', 0, 0, 0)) fieldKill(state);
    }
    if (boss && boss.state !== 'dead' && boss.state !== 'enter' && dist2(boss.x, boss.y, pool.x, pool.y) < (pool.r + boss.radius) ** 2) damageBoss(state, pool.dps * power * WEAVER.fieldBossScale * dt, 'loop', 'emberPool');
  }
}

// 달팽이 감기 별 폭발: 중심에서 6갈래 빛줄기(길이 280, 폭 36)
function starSweep(state, sweep) {
  const spec = THREAD.spiral;
  // v0.19 큰 불씨(범위 장비)가 빛줄기 길이와 폭을 늘린다
  const area = gearMult(state, 'area');
  const length = spec.length * area;
  const width = spec.width * area;
  const cause = sweep.cause || 'loop';
  let kills = 0;
  for (const enemy of state.grid.query(sweep.x, sweep.y, length + 24, threadQuery)) {
    if (enemy.dead) continue;
    const dx = enemy.x - sweep.x;
    const dy = enemy.y - sweep.y;
    const d = Math.hypot(dx, dy);
    if (d > length) continue;
    const angle = Math.atan2(dy, dx) - sweep.base;
    const sector = (Math.PI * 2) / spec.rays;
    const off = ((angle % sector) + sector) % sector;
    const delta = Math.min(off, sector - off);
    if (d * Math.sin(delta) > width / 2 + (enemy.radius || 0)) continue;
    if (damageEnemy(state, enemy, sweep.damage, cause, dx / (d || 1), dy / (d || 1), 0)) kills++;
  }
  state.stats.exp.loopKills += kills;
  state.stats.exp.maxKills = Math.max(state.stats.exp.maxKills, kills);
  chargeFromKills(state, kills);
  addLight(state, Math.floor(kills / EXPERIMENT.killsPerLight), 'spiral');
  emit(state, 'starBurst', { x: sweep.x, y: sweep.y, rays: spec.rays, length, width, sweep: sweep.sweep, base: sweep.base, kills, wrap: Boolean(sweep.wrap) });
}

// 점선 원 안내: 연습이 끝난 뒤 12초 동안 고리를 못 닫았고 근처 나방이 3마리 이상이면(v0.15: 줄 조건 없음, 판 내내)
function updateGuide(state, dt) {
  const thread = state.thread;
  thread.guideTimer -= dt;
  if (thread.guideTimer > 0) return;
  thread.guideTimer = 0.25;
  thread.guide = null;
  const practice = state.practice;
  if (practice && (practice.phase === 'show' || practice.phase === 'ready')) return;
  if (state.t - thread.lastLoopAt < THREAD.guideIdle || state.t < EXPERIMENT.practice.at + 2) return;
  // v0.31 장판은 저절로 깔린다. 원 그리기는 덤이라 처음 한 번만 권한다(오너 테스트 #10 "원을 그려야지만 뭔가 되는 건 페널티가 너무 크긴 해")
  if (state.draft && (state.stats.exp.loops > 0 || state.t > 75)) return;
  const { player } = state;
  let sx = 0;
  let sy = 0;
  let count = 0;
  for (const enemy of state.grid.query(player.x, player.y, 170, threadQuery)) {
    if (enemy.dead || enemy.kind !== 'moth') continue;
    sx += enemy.x;
    sy += enemy.y;
    count++;
  }
  if (count < 3) return;
  const cx = sx / count;
  const cy = sy / count;
  const r = clamp((threadMax(state) / (2 * Math.PI)) * 0.9, 50, 110);
  thread.guide = { x: Math.round(cx), y: Math.round(cy), r: Math.round(r) };
}

// 사건에 싣는 다각형은 점을 솎아 64개 이하로
function thinPoly(poly, max = THREAD.polyMax) {
  if (poly.length <= max) return poly.map(point => ({ x: Math.round(point.x), y: Math.round(point.y) }));
  const stride = poly.length / max;
  const out = [];
  for (let i = 0; i < max; i++) {
    const point = poly[Math.floor(i * stride)];
    out.push({ x: Math.round(point.x), y: Math.round(point.y) });
  }
  return out;
}

// 빛실 방패: 실이 240 이상이면 맞을 때 하트 대신 실이 끊어진다(그리던 고리를 잃는다). 반환: 막았는가(player.hurtPlayer가 부른다).
export function threadShield(state) {
  const thread = state.thread;
  if (!thread || thread.length < (state.experiment === 'weaver' ? WEAVER.shieldAt : THREAD.shieldAt)) return false;
  const { player } = state;
  const amount = Math.round(thread.length);
  const snapped = thinPoly(thread.points, 32);
  clearLoopPreview(state);
  thread.points = [{ x: player.x, y: player.y, d: thread.walked, t: state.t }];
  thread.length = 0;
  thread.hx = player.x;
  thread.hy = player.y;
  state.stats.exp.snapped = (state.stats.exp.snapped || 0) + 1;
  emit(state, 'threadSnap', { x: player.x, y: player.y, amount, points: snapped });
  return true;
}

// 변신 카드 고르기(lighthouse.chooseCard가 부른다)
export function applyThreadXform(state, id) {
  const thread = state.thread;
  if (!thread) return;
  if (id === 'ringEmber' || id === 'ringPull') {
    thread.xform = id;
    state.stats.exp.xform = id;
  } else if (id === 'spiral') {
    thread.spiral = true;
    state.stats.exp.spiral = true;
  }
}

