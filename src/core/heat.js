// 실험 B "불씨 심지"(v0.14 스침 불꽃 2차): 적 곁을 아슬아슬 스치면 불씨(열기)가 모이고, 지나온 길(심지)이 달아오른다.
// 엄지를 떼는 순간 그 심지가 피오 쪽부터 꼬리 쪽으로 타들어 가며 터진다. 스친 적은 곧 심지 옆에 있으니 그대로 휩쓸린다.
// 끌기 = 판돈을 건다, 떼기 = 터뜨린다. 맞으면 판돈(열기)을 잃는다. 안 쓰고 등대까지 들고 가면 등대 폭발이 커진다.
// v0.15: 자동 사격이 없어 떼기가 유일한 무기다. v0.14는 줄 주민 자리에서 터져 스친 적과 터지는 자리가 맞지 않았다.
// 수치는 config.js HEAT. 설계: docs/design/afterlight-v014-experiments.md, docs/design/afterlight-v015-verb-first.md §4
import { HEAT, EXPERIMENT, PLAYER, GOLD, OVERDRIVE } from './config.js';
import { dist2 } from './math.js';
import { addLight, openGoldWindows, emit, showRuleTip, addOverdrive } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';

const heatQuery = [];

export function setupHeat(state) {
  state.heat = {
    value: 0,
    ready: false,
    lastGrazeAt: -99,
    recent: [], // 직전 1초 동안의 증가 [{t, g}]: 어느 1초 창에서도 +30을 넘지 않게(QA X1)
    restUntil: -1, // (v0.14 줄 주민 사격 쉼. v0.15는 사격이 없어 쓰지 않는다)
    path: [{ x: state.player.x, y: state.player.y, d: 0 }], // 심지: 지나온 길(오래된 것 → 새것)
    walked: 0,
    readyAt: -1, // 준비된 시각
    hintAt: -1, // "손을 떼면 펑!"을 띄운 시각(준비 상태가 바뀌면 −1)
    waves: [], // 예약된 파도 점 [{x, y, at, radius, damage, release}]
    chains: [], // 연쇄 불씨 [{x, y, at, gen}]
    lanes: [], // 불길 길 [{x, y, until, tick}]
    releases: new Map(), // 떼기 id → {k, left}
    nextRelease: 1,
    xform: { chainEmber: false, fireLane: false, emberPouch: false },
  };
  state.stats.exp = {
    id: 'graze',
    grazes: 0,
    releases: 0,
    bigReleases: 0,
    firstReleaseAt: null,
    reached100: 0,
    carriedBanks: 0,
    heatLost: 0,
    releaseKills: 0,
    maxReleaseKills: 0,
    goldReleases: 0,
    xform: [],
  };
}

export function heatBand(state) {
  return state.heat && state.heat.xform.emberPouch ? HEAT.bandPouch : HEAT.band;
}

// 심지 길이 상한: 220 + 25 × 줄 인원(최대 520) + 긴 심지 카드
export function fuseMax(state) {
  const spec = HEAT.fuse;
  const owned = state.cards?.owned?.fuseLong || 0;
  return Math.min(spec.cap, spec.base + spec.perVillager * state.line.length) + spec.longPerLevel * owned;
}

function recordFuse(state) {
  const heat = state.heat;
  const { player } = state;
  const path = heat.path;
  const last = path[path.length - 1];
  const step = Math.hypot(player.x - last.x, player.y - last.y);
  if (step >= HEAT.fuse.step) {
    heat.walked = last.d + step;
    path.push({ x: player.x, y: player.y, d: heat.walked });
  }
  const max = fuseMax(state);
  while (path.length > 2 && heat.walked - path[0].d > max) path.shift();
}

export function updateHeat(state, dt, input) {
  const heat = state.heat;
  if (!heat) return;
  updateHeatEffects(state, dt);
  if (state.phase !== 'playing') return;
  recordFuse(state);
  const practice = state.practice;
  const practicing = practice && (practice.phase === 'show' || practice.phase === 'ready');
  if (state.t >= EXPERIMENT.introAt && !practicing) showRuleTip(state, 'grazeIntro2', '적 근처를 스치면 불씨가 붙어요', 3.6);
  const before = heat.value;
  grazeScan(state);
  // 식음: 마지막 스침 뒤 2초(주머니 3.5초)가 지나면 초당 −15
  const delay = heat.xform.emberPouch ? HEAT.decayDelayPouch : HEAT.decayDelay;
  if (state.t - heat.lastGrazeAt > delay) heat.value = Math.max(0, heat.value - HEAT.decayRate * dt);
  if (before < HEAT.max && heat.value >= HEAT.max) state.stats.exp.reached100 += 1;
  const ready = heat.value >= HEAT.ready;
  if (ready && !heat.ready) {
    heat.readyAt = state.t;
    heat.hintAt = -1;
    emit(state, 'heatReady', { x: state.player.x, y: state.player.y });
    if (!practicing) showRuleTip(state, 'grazeRelease2', '손을 떼면 지나온 길이 터져요', 3);
  }
  if (!ready) heat.hintAt = -1;
  // 준비된 채 2.5초가 지나도 안 떼면 "손을 떼면 펑!"(준비 상태가 바뀔 때마다 다시 센다)
  if (ready && heat.hintAt < 0 && state.t - heat.readyAt >= HEAT.hintDelay) {
    heat.hintAt = state.t;
    emit(state, 'liftHint', { x: state.player.x, y: state.player.y });
  }
  heat.ready = ready;
  if (input && input.released) {
    if (heat.ready) release(state);
    else fizzle(state);
  } else if (heat.value >= HEAT.autoAt) {
    // v0.16: 가득 차면 손을 안 떼도 저절로 터진다(오너 v0.15: "언제 터지는지 모르겠다")
    release(state, true);
  }
}

// 준비 전에 손을 뗐다: 아무 일도 없던 v0.15는 "언제 터지는지" 헷갈렸다. 작게 알리고, 8초에 한 번 글로도 알린다.
function fizzle(state) {
  const heat = state.heat;
  emit(state, 'releaseFizzle', { x: state.player.x, y: state.player.y, heat: Math.round(heat.value), need: HEAT.ready });
  if (state.t - (heat.fizzleTipAt ?? -99) >= HEAT.fizzleTipGap) {
    heat.fizzleTipAt = state.t;
    state.tip = { text: '불씨가 부족해요. 적을 더 스치세요', until: state.t + 2.2, speaker: null };
  }
}

// HUD: 지금 "손을 떼면 펑!"을 보일지(연습 중 준비, 또는 준비된 채 2.5초)
export function liftHintOn(state) {
  const heat = state.heat;
  if (!heat || !heat.ready) return false;
  return heat.hintAt >= 0 || (state.practice?.phase === 'ready');
}

// 스침: 접촉 거리 바깥 18(주머니 24) 안을 속도 80 이상으로 지나가면 열기가 오른다(같은 적 0.5초에 1번).
function grazeScan(state) {
  const heat = state.heat;
  const { player } = state;
  const speed = Math.hypot(player.vx, player.vy);
  if (speed < HEAT.minSpeed) return;
  const band = heatBand(state);
  for (const enemy of state.grid.query(player.x, player.y, 60 + band, heatQuery)) {
    if (enemy.dead) continue;
    const contact = enemy.radius + PLAYER.hurtRadius;
    const d2 = dist2(enemy.x, enemy.y, player.x, player.y);
    if (d2 <= contact * contact || d2 > (contact + band) * (contact + band)) continue;
    if (enemy.grazeAt !== undefined && state.t - enemy.grazeAt < HEAT.perEnemyCd) continue;
    if (enemy.practice) {
      // 연습 나방: +8, 초당 상한 없음(통로 한 번 지나가면 준비된다)
      enemy.grazeAt = state.t;
      addHeat(state, EXPERIMENT.practice.grazeGain, 'moth', enemy.x, enemy.y, true);
      continue;
    }
    let gain = 0;
    let kind = enemy.kind;
    if (enemy.kind === 'moth') gain = HEAT.gain.moth;
    else if (enemy.kind === 'biter') {
      const dashing = enemy.state === 'dash' || enemy.state === 'telegraph';
      gain = dashing ? HEAT.gain.biterDash : HEAT.gain.biter;
      if (dashing) kind = 'biterDash';
    }
    if (!gain) continue;
    enemy.grazeAt = state.t;
    addHeat(state, gain * fastScale(state), kind, enemy.x, enemy.y);
  }
  // 재덩이 내려찍기 끝 0.25초 안, 가장자리 바로 바깥(80~100)
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.kind !== 'lump' || enemy.state !== 'telegraph' || enemy.timer > 0.25) continue;
    if (enemy.slamGrazed) continue;
    const d2 = dist2(enemy.x, enemy.y, player.x, player.y);
    if (d2 < HEAT.lumpBand[0] ** 2 || d2 > HEAT.lumpBand[1] ** 2) continue;
    enemy.slamGrazed = true;
    addHeat(state, HEAT.gain.lumpSlam * fastScale(state), 'lumpSlam', enemy.x, enemy.y);
  }
}

// v0.16: 피오 곁(110 안)에서 사격으로 쓰러진 적은 불씨 +3(초당 상한 안). 자동 사격이 돌아와 스칠 적이 줄어든 만큼 채운다.
export function heatFromKill(state, enemy) {
  const heat = state.heat;
  if (!heat || state.phase !== 'playing' || enemy.practice) return;
  if (dist2(enemy.x, enemy.y, state.player.x, state.player.y) > HEAT.killRange * HEAT.killRange) return;
  addHeat(state, HEAT.killGain * fastScale(state), 'kill', enemy.x, enemy.y);
}

// 센 불씨 카드: 단계마다 스침 불씨 +40%(초당 상한 전에 곱한다)
function fastScale(state) {
  return 1 + HEAT.fastPerLevel * (state.cards?.owned?.heatFast || 0);
}

function addHeat(state, gain, kind, x, y, uncapped = false) {
  const heat = state.heat;
  while (heat.recent.length && state.t - heat.recent[0].t >= 1) heat.recent.shift();
  let used = 0;
  for (const item of heat.recent) used += item.g;
  const allowed = uncapped ? gain : Math.min(gain, HEAT.maxPerSecond - used);
  if (allowed <= 0) return;
  if (!uncapped) heat.recent.push({ t: state.t, g: allowed });
  heat.value = Math.min(HEAT.max, heat.value + allowed);
  heat.lastGrazeAt = state.t;
  state.stats.exp.grazes += 1;
  emit(state, 'graze', { x, y, kind, gain: allowed, heat: Math.round(heat.value) });
}

// 떼기: 심지(지나온 길)를 따라 피오 쪽부터 24마다 0.025초 간격으로 빛 고리가 터진다(큰 떼기는 양 끝에서 타들어 온다).
export function release(state, auto = false) {
  const heat = state.heat;
  const { player } = state;
  const h = heat.value;
  const big = h >= HEAT.big;
  const spots = fuseSpots(state);
  const radius = HEAT.radiusBase + HEAT.radiusPerHeat * h;
  const damage = HEAT.damageBase + HEAT.damagePerHeat * h;
  const id = heat.nextRelease++;
  const last = spots.length - 1;
  const points = spots.map((point, i) => ({ x: Math.round(point.x), y: Math.round(point.y), delay: Math.round((big ? Math.min(i, last - i) : i) * HEAT.waveGap * 1000) / 1000 }));
  for (const point of points) heat.waves.push({ x: point.x, y: point.y, at: state.t + point.delay, radius, damage, release: id, big });
  heat.releases.set(id, { k: 0, kills: 0, left: points.length, big, x: player.x, y: player.y });
  heat.value = 0;
  heat.ready = false;
  heat.hintAt = -1;
  // 다 탄 심지는 지우고 피오 자리부터 다시 깐다.
  heat.path = [{ x: player.x, y: player.y, d: heat.walked }];
  player.inv = Math.max(player.inv, HEAT.invuln);
  state.hitStop = Math.max(state.hitStop, big ? HEAT.bigHitStop : HEAT.hitStop);
  const exp = state.stats.exp;
  exp.releases += 1;
  if (big) exp.bigReleases += 1;
  if (exp.firstReleaseAt === null) exp.firstReleaseAt = Math.round(state.t * 10) / 10;
  if (auto) exp.autoReleases = (exp.autoReleases || 0) + 1;
  // v0.16 탄막 폭주: 2 + 열기/25초(25 → 3초, 100 → 6초)
  addOverdrive(state, OVERDRIVE.releaseBase + OVERDRIVE.releasePerHeat * h, 'release');
  emit(state, 'releaseWave', { id, points, radius: Math.round(radius), damage: Math.round(damage), heat: Math.round(h), big, auto });
}

// 심지 위 터질 자리: 피오(머리)에서 시작해 길을 거슬러 24마다
function fuseSpots(state) {
  const heat = state.heat;
  const { player } = state;
  const spacing = HEAT.fuse.blastSpacing;
  const spots = [{ x: player.x, y: player.y }];
  const path = heat.path;
  let prevX = player.x;
  let prevY = player.y;
  let carry = 0; // 직전 자리부터 걸어온 거리
  for (let i = path.length - 1; i >= 0; i--) {
    const point = path[i];
    let segX = point.x - prevX;
    let segY = point.y - prevY;
    let segLen = Math.hypot(segX, segY);
    while (segLen > 0 && carry + segLen >= spacing) {
      const need = spacing - carry;
      const f = need / segLen;
      prevX += segX * f;
      prevY += segY * f;
      spots.push({ x: prevX, y: prevY });
      segX = point.x - prevX;
      segY = point.y - prevY;
      segLen = Math.hypot(segX, segY);
      carry = 0;
    }
    carry += segLen;
    prevX = point.x;
    prevY = point.y;
  }
  return spots;
}

function updateHeatEffects(state, dt) {
  const heat = state.heat;
  for (let i = heat.waves.length - 1; i >= 0; i--) {
    const wave = heat.waves[i];
    if (state.t < wave.at) continue;
    heat.waves.splice(i, 1);
    waveHit(state, wave);
  }
  for (let i = heat.chains.length - 1; i >= 0; i--) {
    const chain = heat.chains[i];
    if (state.t < chain.at) continue;
    heat.chains.splice(i, 1);
    chainPop(state, chain);
  }
  for (let i = heat.lanes.length - 1; i >= 0; i--) {
    const lane = heat.lanes[i];
    if (state.t >= lane.until) {
      heat.lanes.splice(i, 1);
      continue;
    }
    lane.tick -= dt;
    if (lane.tick > 0) continue;
    lane.tick += HEAT.lane.interval;
    for (const enemy of state.grid.query(lane.x, lane.y, HEAT.lane.radius + 24, heatQuery)) {
      if (enemy.dead) continue;
      if (dist2(enemy.x, enemy.y, lane.x, lane.y) > (HEAT.lane.radius + enemy.radius) ** 2) continue;
      if (damageEnemy(state, enemy, HEAT.lane.damage, 'lane', 0, 0, 0)) state.stats.exp.releaseKills += 1;
    }
  }
}

function waveHit(state, wave) {
  const heat = state.heat;
  const record = heat.releases.get(wave.release);
  let kills = 0;
  let k = 0;
  for (const enemy of state.grid.query(wave.x, wave.y, wave.radius + 24, heatQuery)) {
    if (enemy.dead || enemy.releaseHit === wave.release) continue;
    if (dist2(enemy.x, enemy.y, wave.x, wave.y) > (wave.radius + enemy.radius * 0.5) ** 2) continue;
    enemy.releaseHit = wave.release; // 한 떼기에서 한 적은 한 번만 맞는다
    k++;
    const d = Math.sqrt(dist2(enemy.x, enemy.y, wave.x, wave.y)) || 1;
    if (damageEnemy(state, enemy, wave.damage, 'release', (enemy.x - wave.x) / d, (enemy.y - wave.y) / d, 10)) {
      kills++;
      if (heat.xform.chainEmber) heat.chains.push({ x: enemy.x, y: enemy.y, at: state.t + HEAT.chain.delay, gen: 1, release: wave.release });
    }
  }
  const boss = state.boss;
  if (boss && boss.state !== 'dead' && boss.state !== 'enter' && !boss.airborne && !boss.releaseHits?.has?.(wave.release) && dist2(boss.x, boss.y, wave.x, wave.y) < (wave.radius + boss.radius) ** 2) {
    boss.releaseHits = boss.releaseHits || new Set();
    boss.releaseHits.add(wave.release);
    damageBoss(state, wave.damage * HEAT.bossDamageScale, 'release');
    k += GOLD.bossWeight;
    if (record) record.bossHit = true;
    if (wave.big && boss.state !== 'stun' && boss.hp > 0) {
      boss.state = 'stun';
      boss.timer = HEAT.bossStun;
      boss.chargesLeft = 0;
      emit(state, 'bossStun', { x: boss.x, y: boss.y, stoneX: boss.x, stoneY: boss.y, broken: false, by: 'release' });
    }
  }
  if (heat.xform.fireLane) {
    heat.lanes.push({ x: wave.x, y: wave.y, until: state.t + HEAT.lane.duration, tick: HEAT.lane.interval });
    emit(state, 'fireLane', { x: wave.x, y: wave.y, r: HEAT.lane.radius, until: state.t + HEAT.lane.duration });
  }
  emit(state, 'releaseHit', { x: wave.x, y: wave.y, radius: Math.round(wave.radius), kills, big: wave.big });
  if (record) {
    record.kills += kills;
    record.k += k;
    record.left -= 1;
    if (record.left <= 0) finishRelease(state, wave.release, record);
  }
}

function chainPop(state, chain) {
  const heat = state.heat;
  let kills = 0;
  for (const enemy of state.grid.query(chain.x, chain.y, HEAT.chain.radius + 24, heatQuery)) {
    if (enemy.dead) continue;
    if (dist2(enemy.x, enemy.y, chain.x, chain.y) > (HEAT.chain.radius + enemy.radius * 0.5) ** 2) continue;
    if (damageEnemy(state, enemy, HEAT.chain.damage, 'chain', 0, 0, 0)) {
      kills++;
      if (chain.gen < HEAT.chain.generations) heat.chains.push({ x: enemy.x, y: enemy.y, at: state.t + HEAT.chain.delay, gen: chain.gen + 1, release: chain.release });
    }
  }
  state.stats.exp.releaseKills += kills;
  addLight(state, Math.floor(kills / EXPERIMENT.killsPerLight), 'chain');
  emit(state, 'chainEmber', { x: chain.x, y: chain.y, r: HEAT.chain.radius, gen: chain.gen, kills });
}

function finishRelease(state, id, record) {
  const heat = state.heat;
  heat.releases.delete(id);
  const exp = state.stats.exp;
  exp.releaseKills += record.kills;
  exp.maxReleaseKills = Math.max(exp.maxReleaseKills, record.kills);
  addLight(state, Math.floor(record.kills / EXPERIMENT.killsPerLight), 'release');
  // 금빛 떼기: 한 번 떼기로 쓰러뜨린 수(보스가 맞으면 6으로 센다)가 12 이상(QA X8: 맞힌 수로 세면 판당 2회로 많았다)
  const goldK = record.kills + (record.bossHit ? GOLD.bossWeight : 0);
  if (goldK >= EXPERIMENT.releaseGold) {
    exp.goldReleases += 1;
    openGoldWindows(state, { kind: 'release', k: goldK, windows: goldK >= EXPERIMENT.releaseDazzling ? 2 : 1, x: state.player.x, y: state.player.y });
  }
}

// 열기 방패: 열기 25 이상이면 맞을 때 하트 대신 열기가 흩어진다. 반환: 막았는가(player.hurtPlayer가 부른다).
export function heatShield(state) {
  const heat = state.heat;
  if (!heat || heat.value < HEAT.shieldAt) return false;
  const amount = Math.round(heat.value);
  heat.value = 0;
  heat.ready = false;
  state.stats.exp.heatLost += amount;
  state.stats.exp.shielded = (state.stats.exp.shielded || 0) + 1;
  emit(state, 'heatLost', { x: state.player.x, y: state.player.y, amount, shield: true });
  return true;
}

// 맞으면 판돈(열기)을 잃는다(player.hurtPlayer가 부른다).
export function loseHeat(state) {
  const heat = state.heat;
  if (!heat || heat.value <= 0) return;
  const amount = Math.round(heat.value);
  heat.value = 0;
  heat.ready = false;
  state.stats.exp.heatLost += amount;
  emit(state, 'heatLost', { x: state.player.x, y: state.player.y, amount });
}

// 들고 가기: 열기를 안 쓰고 충전된 등대에 맡기면 폭발이 커진다(lighthouse.resolveBank가 부른다). 반환: 배율과 금빛 사람 문턱 감소.
export function spendHeatOnBank(state) {
  const heat = state.heat;
  if (!heat || heat.value <= 0) return { scale: 1, nDrop: 0, heat: 0 };
  const h = heat.value;
  heat.value = 0;
  heat.ready = false;
  state.stats.exp.carriedBanks += 1;
  emit(state, 'heatCarried', { x: state.lighthouse.x, y: state.lighthouse.y, heat: Math.round(h) });
  return { scale: 1 + (h / HEAT.max) * HEAT.carryScale, nDrop: h >= HEAT.big ? HEAT.carryGoldNDrop : 0, heat: h };
}

// 줄 주민이 떼기 뒤 쉬는 중인가(combat.updateFiring이 읽는다)
export function villagersResting(state) {
  return Boolean(state.heat && state.t < state.heat.restUntil);
}

export function applyHeatXform(state, id) {
  const heat = state.heat;
  if (!heat || !(id in heat.xform)) return;
  heat.xform[id] = true;
  state.stats.exp.xform.push(id);
}

