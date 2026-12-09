// v0.22 무기(Core-W) 검사: 빛 머금기를 무기에 싣기(피해 × INFUSION.mult · 대기 × INFUSION.cooldown · 늘 × INFUSION.baseScale)
// · 대장간 ★ 배율(피해 +4%/★, 머금기 몫 +12%/★) · 시험 칸(다섯째 칸: 칸 수·카드·HUD·봉인 맡기기 한 줄) · 결정성.
// 설계: docs/design/afterlight-v022-signature.md §2·§5·§6·§12. 수치는 config.js INFUSION(Core-A 사본)·META.forge(Core-M, 없으면 기본값).
// 머금기를 켜는 쪽(맡기기 → state.infusion)은 Core-A라 여기서는 state.infusion을 직접 둔다. 봇 결과가 아니라 규칙 검사다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnEnemy } from '../../src/core/enemies.js';
import { startNight, stepNight, drainEvents, chooseCard, claimChest, runSummary, STEP } from '../../src/core/sim.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { offerItemPool, itemsHud, chestRewards } from '../../src/core/lighthouse.js';
import { metaNoteSealBanked, metaSayBanked, TRIAL_GOT_PLACEHOLDER } from '../../src/core/meta.js';
import { GROWTH_COPY } from '../../src/core/growthCopy.js';
import { INFUSION, META, PLAYER, BUILDER, LEGEND, PIO_WEAPONS } from '../../src/core/config.js';
import { ITEM_BY_ID, WEAPON_SLOTS, forgeStar, weaponPower, weaponHaste, addTrialWeapon, weaponCount, isWeaponOpen, readyEvolutions } from '../../src/core/items.js';
import { infusionOn } from '../../src/core/infusion.js'; // v0.22 병합: infusionOn은 Core-A infusion.js 하나로 합쳤다
import { quietNight, placePlayer, FROZEN, first, all } from './helpers12.js';
import { tick } from './helpers13.js';

const HP = 99999;
const SOLID = Object.freeze({ ...FROZEN, hp: HP, maxHp: HP });
const STOP = Object.freeze({ x: 0, y: 0 });
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const lost = enemy => HP - enemy.hp;
const EXP = { pio: null, daol: 'weaver', dodam: 'builder' };
// ★ 수치: Core-M이 META.forge를 두면 그 값, 없으면 설계 기본값(items.js FORGE_STAR_DEFAULT와 같다)
const PER_DAMAGE = META.forge?.perStarDamage ?? 0.04;
const PER_INFUSION = META.forge?.perStarInfusion ?? 0.12;
const ON = state => { state.infusion = { until: state.t + 1e6, dur: 10, gold: false }; };
const OFF = state => { state.infusion = null; };

// 캐릭터의 조용한 밤(진행자 멈춤). 다올은 연습이 끝난 것으로 둔다
function quiet(char, seed = 5) {
  const state = quietNight({ seed, experiment: EXP[char] });
  state.director.openingDone = 99;
  if (char === 'daol') state.practice = { kind: 'weaver', phase: 'done', x: 0, y: 0, r: 0, ax: 0, ay: 0, bx: 0, by: 0, ids: [], left: 0, count: 0, startedAt: 0, slowUntil: -1, endedAt: 0 };
  state.player.fireCd = 1e9;
  drainEvents(state);
  return state;
}

// 성장 판 meta 모양(core-m applyMeta가 두는 것의 일부): open = 이 판에 열린 무기, forge = 대장간 ★
function withMeta(state, { open, forge = {} } = {}) {
  state.meta = { mult: {}, add: {}, open, forge, revives: 0 };
  return state;
}

test('빛 머금기 도우미: infusionOn은 until 전까지 · weaponPower 평소 baseScale, 머금으면 × mult · weaponHaste 0.8 · 옛 실험 판(thread·graze)은 1', () => {
  const state = quiet('pio');
  assert.equal(infusionOn(state), false, 'state.infusion 없음');
  assert.ok(near(weaponPower(state, 'split'), INFUSION.baseScale));
  assert.equal(weaponHaste(state), 1);
  state.infusion = { until: state.t + 1, dur: 1, gold: false };
  assert.equal(infusionOn(state), true);
  assert.ok(near(weaponPower(state, 'split'), INFUSION.baseScale * INFUSION.mult));
  assert.equal(weaponHaste(state), INFUSION.cooldown);
  tick(state, 1 + 2 * STEP);
  assert.equal(infusionOn(state), false, 'until이 지나면 꺼진다');
  assert.ok(near(weaponPower(state, 'split'), INFUSION.baseScale));
  // 옛 실험 판은 옛 카드 체계라 무기 배율을 싣지 않는다(옛 판 재현)
  for (const experiment of ['thread', 'graze']) {
    const old = { experiment, t: 0, infusion: { until: 9 }, meta: { forge: { split: 5 } } };
    assert.equal(weaponPower(old, 'split'), 1, experiment);
    assert.equal(weaponHaste(old), 1, experiment);
  }
});

test('대장간 ★: forgeStar는 state.meta.forge(없으면 0) · ★마다 피해 +4%, 머금기 몫 +12% → ★5면 머금기 배율 1.35가 1.56', () => {
  const state = withMeta(quiet('dodam'), { open: ['turret', 'mine'], forge: { turret: 3, totem: 5 } });
  assert.equal(forgeStar(state, 'turret'), 3);
  assert.equal(forgeStar(state, 'mine'), 0);
  assert.equal(forgeStar(quiet('pio'), 'split'), 0, 'meta 없는 판');
  assert.ok(near(weaponPower(state, 'turret'), INFUSION.baseScale * (1 + PER_DAMAGE * 3)));
  assert.ok(near(weaponPower(state, 'mine'), INFUSION.baseScale));
  ON(state);
  assert.ok(near(weaponPower(state, 'turret'), INFUSION.baseScale * (1 + PER_DAMAGE * 3) * (1 + (INFUSION.mult - 1) * (1 + PER_INFUSION * 3))));
  // ★5: 머금기로 더해지는 배율(머금은 피해 ÷ 평소 피해)이 1.35 → 1.56
  const share = weaponPower(state, 'totem') / (INFUSION.baseScale * (1 + PER_DAMAGE * 5));
  assert.ok(near(share, 1 + (INFUSION.mult - 1) * (1 + PER_INFUSION * 5)), `★5 머금기 배율 ${share}`);
  assert.ok(near(share, 1.56, 0.005), `설계값 1.56(${share.toFixed(3)})`);
  // 대기에는 ★가 붙지 않는다
  assert.equal(weaponHaste(state), INFUSION.cooldown);
});

// 피오가 한 번 쏘게 하고(가까운 단단한 적 하나) 빛탄 한 발 피해와 다음 발까지 간격을 돌려준다
function pioVolley(state) {
  state.player.fireCd = 0;
  state.shots.length = 0;
  stepNight(state, STEP, STOP);
  const shot = state.shots.find(s => s.from === 'pio');
  assert.ok(shot, '빛탄이 나갔다');
  return { damage: shot.damage, interval: state.player.fireCd + STEP };
}

test('피오 빛탄: 쏘는 순간 피해 = shotDamage × baseScale(머금으면 × mult) · 연사 간격 1/fireRate(머금으면 × cooldown) · ★가 빛탄 피해에 붙는다', () => {
  const state = quiet('pio');
  placePlayer(state, 500, 1200);
  spawnEnemy(state, 'moth', 600, 1200, { ...SOLID });
  const plain = pioVolley(state);
  assert.ok(near(plain.damage, PLAYER.shotDamage * INFUSION.baseScale), `평소 ${plain.damage}`);
  assert.ok(near(plain.interval, 1 / PLAYER.fireRate, 1e-9), `평소 간격 ${plain.interval}`);
  ON(state);
  const lit = pioVolley(state);
  assert.ok(near(lit.damage, PLAYER.shotDamage * INFUSION.baseScale * INFUSION.mult), `머금은 ${lit.damage}`);
  assert.ok(near(lit.interval, INFUSION.cooldown / PLAYER.fireRate, 1e-9), `머금은 간격 ${lit.interval}`);
  // 기본 연사 수치는 그대로다(머금은 동안만 간격이 짧다)
  assert.equal(PLAYER.fireRate, 5);
  OFF(state);
  withMeta(state, { open: ['split', 'firefly'], forge: { split: 2 } });
  const forged = pioVolley(state);
  assert.ok(near(forged.damage, PLAYER.shotDamage * INFUSION.baseScale * (1 + PER_DAMAGE * 2)), `★2 ${forged.damage}`);
});

test('피오 반딧불: 반딧불 탄 피해 × weaponPower(firefly) · 다음 반딧불까지 대기 × weaponHaste', () => {
  const spec = PIO_WEAPONS.firefly;
  const fly = lit => {
    const state = quiet('pio');
    state.cards.owned.firefly = 1;
    placePlayer(state, 500, 1200);
    spawnEnemy(state, 'moth', 600, 1150, { ...SOLID });
    if (lit) ON(state);
    state.weaponFx = { fireflyCd: 0, orbitAngle: 0, orbitBossAt: -9 };
    stepNight(state, STEP, STOP);
    const shots = state.shots.filter(s => s.from === 'firefly');
    assert.ok(shots.length > 0, '반딧불이 나갔다');
    return { damage: shots[0].damage, cd: state.weaponFx.fireflyCd };
  };
  const plain = fly(false);
  const lit = fly(true);
  assert.ok(near(plain.damage, spec.damage[0] * INFUSION.baseScale));
  assert.ok(near(lit.damage, spec.damage[0] * INFUSION.baseScale * INFUSION.mult));
  assert.ok(near(plain.cd + STEP, spec.interval[0], 1e-9), `평소 대기 ${plain.cd}`);
  assert.ok(near(lit.cd + STEP, spec.interval[0] * INFUSION.cooldown, 1e-9), `머금은 대기 ${lit.cd}`);
});

test('도담: 포탑 탄 피해 × weaponPower(turret) · 쏘는 간격 × weaponHaste · 설치 준비는 머금은 동안 dt ÷ cooldown씩 준다(지뢰 포함)', () => {
  const spec = BUILDER.turret;
  const shoot = lit => {
    const state = quiet('dodam');
    placePlayer(state, 900, 1400);
    state.builds.cds.turret = 1e9;
    const turret = { id: 701, x: 500, y: 1100, until: state.t + 1e6, cd: 0, aim: 0 };
    state.builds.turrets.push(turret);
    spawnEnemy(state, 'moth', 500, 1000, { ...SOLID });
    if (lit) ON(state);
    state.shots.length = 0;
    stepNight(state, STEP, STOP);
    const shot = state.shots.find(s => s.from === 'turret');
    assert.ok(shot, '포탑이 쐈다');
    return { damage: shot.damage, cd: turret.cd };
  };
  const plain = shoot(false);
  const lit = shoot(true);
  assert.ok(near(plain.damage, spec.damage * INFUSION.baseScale), `평소 ${plain.damage}`);
  assert.ok(near(lit.damage, spec.damage * INFUSION.baseScale * INFUSION.mult), `머금은 ${lit.damage}`);
  assert.ok(near(plain.cd, spec.fire[0], 1e-9));
  assert.ok(near(lit.cd, spec.fire[0] * INFUSION.cooldown, 1e-9));
  // 설치 준비: 1초 동안 평소 1초, 머금으면 1/0.8초만큼 준다(걷는 중이라 세우지 않는다)
  const ready = lit => {
    const state = quiet('dodam');
    Object.assign(state.cards.owned, { totem: 1, mine: 1 });
    placePlayer(state, 500, 1200);
    state.builds.cds.totem = 5;
    state.builds.cds.mine = 5;
    if (lit) ON(state);
    tick(state, 1, { x: 0, y: 0.05 }); // 입력은 작아(멈춤 판정) 서 있지만 준비가 안 돼 세우지 않는다
    return [state.builds.cds.totem, state.builds.cds.mine];
  };
  const [totem0, mine0] = ready(false);
  const [totem1, mine1] = ready(true);
  assert.ok(near(totem0, 4, 2 * STEP) && near(mine0, 4, 2 * STEP), `평소 ${totem0} · ${mine0}`);
  assert.ok(near(totem1, 5 - 1 / INFUSION.cooldown, 2 * STEP) && near(mine1, 5 - 1 / INFUSION.cooldown, 2 * STEP), `머금은 ${totem1} · ${mine1}`);
});

test('도담: 토템 불 고리 · 지뢰 펑 · 지뢰 불 피해도 머금은 동안 × mult(같은 자리, 같은 적)', () => {
  const hit = (lit, setup) => {
    const state = quiet('dodam');
    placePlayer(state, 900, 1400);
    state.builds.cds.turret = 1e9;
    const enemy = spawnEnemy(state, 'moth', 500, 1100, { ...SOLID });
    setup(state);
    if (lit) ON(state);
    tick(state, 0.5);
    return lost(enemy);
  };
  const totem = state => {
    state.cards.owned.totem = 1;
    state.builds.cds.totem = 1e9;
    state.builds.totems.push({ id: 702, x: 500, y: 1100, until: state.t + 1e6, pulseAt: state.t, evolved: false });
  };
  const mine = state => {
    state.cards.owned.mine = 1;
    state.builds.cds.mine = 1e9;
    state.builds.mines.push({ id: 703, x: 500, y: 1100, armAt: state.t });
  };
  const fire = state => {
    state.builds.fires.push({ x: 500, y: 1100, until: state.t + 10, tick: 0, r: 40, dps: 20, cause: 'fire', kind: 'mine' });
  };
  for (const [name, setup] of [['토템', totem], ['지뢰', mine], ['지뢰 불', fire]]) {
    const plain = hit(false, setup);
    const lit = hit(true, setup);
    assert.ok(plain > 0, `${name}: 맞았다`);
    assert.ok(near(lit / plain, INFUSION.mult, 1e-6), `${name}: 머금은 ÷ 평소 = ${(lit / plain).toFixed(4)}`);
  }
});

// 다올: 둥근 장판 하나를 직접 깔아(불 장판 dps) 안의 단단한 적이 0.5초에 잃는 체력
function daolField(lit) {
  const state = quiet('daol');
  placePlayer(state, 900, 1400);
  const poly = [];
  for (let i = 0; i < 24; i++) poly.push({ x: 500 + Math.cos((i / 24) * Math.PI * 2) * 60, y: 1100 + Math.sin((i / 24) * Math.PI * 2) * 60 });
  state.thread.loops.push({ id: 801, poly, cx: 500, cy: 1100, r: 60, kind: 'ember', until: state.t + 1e6, dps: 20, boss: true, kills: 0, baseKills: 0, ice: 0, zap: 0 });
  const enemy = spawnEnemy(state, 'moth', 500, 1100, { ...SOLID });
  if (lit) ON(state);
  tick(state, 0.5);
  return lost(enemy);
}

test('다올: 불 장판 피해는 틱마다 불 장판(blaze) 배율 · 깔고 난 뒤 머금어도 머금은 동안만 세진다', () => {
  const plain = daolField(false);
  const lit = daolField(true);
  assert.ok(near(plain, 20 * 0.5 * INFUSION.baseScale, 0.05), `평소 ${plain.toFixed(3)}`);
  assert.ok(near(lit / plain, INFUSION.mult, 1e-6), `머금은 ÷ 평소 = ${(lit / plain).toFixed(4)}`);
});

test('전설 불꽃 요새: 떨어진 탄 피해 × weaponPower(fireTower) · 다시 쏘는 간격 × weaponHaste', () => {
  const spec = LEGEND.fireTower;
  const volley = lit => {
    const state = quiet('dodam');
    Object.assign(state.cards.owned, { turret: 0, fireTower: 1 });
    placePlayer(state, 500, 1100);
    tick(state, 2, STOP, { onTick: (s, ev) => Boolean(first(ev, 'fireTowerBuild')) });
    const tower = state.legend.fireTower[0];
    assert.ok(tower, '요새가 섰다');
    const enemy = spawnEnemy(state, 'moth', 500, 900, { ...SOLID });
    if (lit) ON(state);
    let fired = null;
    tick(state, 3, STOP, { onTick: (s, ev) => { fired = fired || first(ev, 'legendFire'); return Boolean(first(ev, 'fireTowerShell')); } });
    assert.ok(fired, '쐈다');
    return { damage: lost(enemy), cd: tower.cd };
  };
  const plain = volley(false);
  const lit = volley(true);
  assert.ok(near(plain.damage, spec.damage[0] * INFUSION.baseScale, 1e-6), `평소 ${plain.damage}`);
  assert.ok(near(lit.damage, spec.damage[0] * INFUSION.baseScale * INFUSION.mult, 1e-6), `머금은 ${lit.damage}`);
  // 탄이 떨어질 때까지 간격이 줄었다: 떨어진 틱에 남은 간격 = 간격 − 날아간 시간
  assert.ok(lit.cd < plain.cd, `머금은 동안 다음 탄이 더 빨리(${lit.cd.toFixed(3)} < ${plain.cd.toFixed(3)})`);
  assert.ok(near(plain.cd - lit.cd, spec.fire * (1 - INFUSION.cooldown), 2 * STEP), `차이 ${(plain.cd - lit.cd).toFixed(3)}`);
});

test('시험 칸: 1단계로 한 번만 들어온다 · 무기 칸 수(weaponCount)에서 빠진다 · 봉인돼 있어도 단계 올리기 카드만 · HUD trial·★ · 진화 규칙 그대로', () => {
  const state = withMeta(quiet('dodam'), { open: ['turret', 'mine'], forge: { turret: 2 } });
  state.cards.owned.mine = 1;
  assert.equal(isWeaponOpen(state, 'totem'), false, '토템은 봉인');
  assert.equal(weaponCount(state), 2);
  assert.equal(addTrialWeapon(state, 'totem'), true);
  assert.deepEqual(state.trial, { weapon: 'totem' });
  assert.equal(state.cards.owned.totem, 1, '1단계');
  assert.equal(weaponCount(state), 2, '시험 칸은 무기 칸 수에 들지 않는다');
  assert.equal(addTrialWeapon(state, 'scarecrow'), false, '한 판에 하나');
  assert.equal(addTrialWeapon(quiet('dodam'), 'orbit'), false, '다른 캐릭터 무기');
  const owned = withMeta(quiet('dodam'), { open: ['turret', 'mine'] });
  assert.equal(addTrialWeapon(owned, 'turret'), false, '벌써 가진 무기');
  assert.equal(owned.trial, undefined);
  // 카드: 시험 칸 토템은 봉인이어도 이 판에서는 열린 것(단계 올리기), 허수아비는 봉인 그대로
  assert.equal(isWeaponOpen(state, 'totem'), true);
  assert.equal(isWeaponOpen(state, 'scarecrow'), false);
  const pool = offerItemPool(state).map(entry => entry.item.id);
  assert.ok(pool.includes('totem'), '토템 단계 올리기 카드');
  assert.ok(!pool.includes('scarecrow'), '허수아비는 안 나온다');
  // HUD: hud.items.trial, 무기마다 ★
  const hud = itemsHud(state);
  assert.deepEqual(hud.trial, { id: 'totem', level: 1 });
  assert.ok(hud.weapons.every(entry => typeof entry.star === 'number'), '무기마다 star');
  assert.equal(hud.weapons.find(entry => entry.id === 'turret').star, 2);
  assert.equal(hud.weapons.find(entry => entry.id === 'totem').sealed, false, '시험 칸 무기는 이 판에서 봉인 표시가 없다');
  assert.ok(hud.gear.every(entry => !('star' in entry)), '장비에는 star가 없다');
  assert.equal(itemsHud(quiet('pio')).trial, null);
  // 진화: 시험 칸 무기도 최대 단계 + 짝 장비면 진화 준비(다른 무기와 같은 규칙)
  state.cards.owned.totem = ITEM_BY_ID.totem.max;
  state.cards.owned.bottle = 1;
  assert.ok(readyEvolutions(state).some(item => item.weapon === 'totem'));
});

test('시험 칸은 다섯째 칸: 무기 넷이면 새 무기는 안 나오지만 시험 칸 무기(전설 포함) 단계 올리기는 나온다 · 셋이면 넷째 새 무기도 나온다', () => {
  // 도담: 처음 무기 둘 + 푼 봉인 둘 = 넷(칸이 찼다), 이 판 시험 칸 = 전설 불꽃 요새
  const full = withMeta(quiet('dodam'), { open: ['turret', 'mine', 'totem', 'scarecrow'] });
  Object.assign(full.cards.owned, { turret: 1, mine: 1, totem: 1, scarecrow: 1 });
  assert.equal(weaponCount(full), WEAPON_SLOTS);
  assert.equal(addTrialWeapon(full, 'fireTower'), true);
  assert.equal(weaponCount(full), WEAPON_SLOTS, '시험 칸은 세지 않는다');
  assert.ok(offerItemPool(full).some(entry => entry.item.id === 'fireTower'), '시험 칸 전설 단계 올리기');
  // 피오: 셋을 가졌고 시험 칸이 있어도 넷째(별똥별)는 새 무기로 나온다
  const three = withMeta(quiet('pio'), { open: ['split', 'firefly', 'orbit', 'meteor'] });
  Object.assign(three.cards.owned, { split: 1, firefly: 1, orbit: 1 });
  assert.equal(addTrialWeapon(three, 'milkyway'), true);
  const pool = offerItemPool(three).map(entry => entry.item.id);
  assert.ok(pool.includes('meteor'), '넷째 새 무기');
  assert.ok(pool.includes('milkyway'), '시험 칸 은하수 단계 올리기');
});

test('시험 칸은 상자에서도 무기 칸 수에 들지 않는다: 무기 셋 + 시험 칸이면 열린 전설이 상자에서 새로 나올 수 있다 · 시험 칸 무기 단계 올리기도 나온다', () => {
  let freshLegend = 0;
  let trialUp = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const state = withMeta(quiet('pio', seed), { open: ['split', 'firefly', 'orbit', 'milkyway'] });
    Object.assign(state.cards.owned, { split: 2, firefly: 1, orbit: 1 });
    assert.equal(addTrialWeapon(state, 'meteor'), true, '별똥별(봉인)을 시험 칸에');
    const rewards = chestRewards(state, true);
    if (rewards.some(r => r.id === 'milkyway' && r.level === 1)) freshLegend++;
    if (rewards.some(r => r.id === 'meteor' && r.level >= 2)) trialUp++;
  }
  assert.ok(freshLegend > 0, `무기 셋 + 시험 칸이어도 넷째 칸(전설) 새로: ${freshLegend}/40`);
  assert.ok(trialUp > 0, `시험 칸 무기 단계 올리기: ${trialUp}/40`);
});

test('봉인 맡기기 한 줄(meta.js): 판에서 처음 맡긴 봉인 → 시험 칸 + 사건 sealTrial · 둘째 봉인은 찾음만 · 새벽에 맡긴 봉인은 넣지 않는다', () => {
  const state = withMeta(quiet('dodam'), { open: ['turret', 'mine'] });
  metaNoteSealBanked(state, { seal: 'totem', id: 901 }, 100, 200);
  let events = drainEvents(state);
  assert.deepEqual(first(events, 'sealTrial'), { type: 'sealTrial', t: state.t, weapon: 'totem' });
  assert.ok(events.findIndex(e => e.type === 'sealBanked') < events.findIndex(e => e.type === 'sealTrial'), 'sealBanked 다음');
  assert.deepEqual(state.trial, { weapon: 'totem' });
  assert.equal(state.cards.owned.totem, 1);
  metaNoteSealBanked(state, { seal: 'scarecrow', id: 902 }, 100, 200);
  events = drainEvents(state);
  assert.equal(all(events, 'sealTrial').length, 0);
  assert.equal(state.trial.weapon, 'totem');
  assert.equal(state.cards.owned.scarecrow || 0, 0, '둘째 봉인은 카드에 안 나온다');
  assert.deepEqual(state.stats.sealLog.banked, ['totem', 'scarecrow']);
  const dawn = withMeta(quiet('dodam'), { open: ['turret', 'mine'] });
  metaNoteSealBanked(dawn, { seal: 'totem', id: 903 }, 0, 0, true);
  assert.equal(all(drainEvents(dawn), 'sealTrial').length, 0);
  assert.equal(dawn.trial, undefined);
});

test('시험 칸 안내(PM): 처음 맡긴 봉인은 시험 칸 줄(GROWTH_COPY.v22.trial.got, 주인공 줄 먼저)만 · 둘째부터는 seal.banked 그대로', () => {
  const state = withMeta(quiet('dodam'), { open: ['turret', 'mine'] });
  const box = { seal: 'totem', id: 911 };
  metaNoteSealBanked(state, box, 0, 0);
  metaSayBanked(state, [box]);
  const copy = GROWTH_COPY.v22?.trial;
  // 작가 키는 병합 뒤에 생긴다. 없으면 meta.js 자리 표시 글
  const trialLine = (copy?.by?.dodam?.got || copy?.got || TRIAL_GOT_PLACEHOLDER).split('{weapon}').join(ITEM_BY_ID.totem.name);
  assert.equal(state.tip.text, trialLine);
  const second = { seal: 'scarecrow', id: 912 };
  metaNoteSealBanked(state, second, 0, 0);
  metaSayBanked(state, [second]);
  const bankedLine = (GROWTH_COPY.seal.by?.dodam?.banked || GROWTH_COPY.seal.banked).split('{weapon}').join(ITEM_BY_ID.scarecrow.name);
  assert.equal(state.tip.text, bankedLine, '둘째 봉인은 seal.banked');
  assert.notEqual(trialLine, bankedLine);
});

// 같은 시드·같은 입력·같은 머금기 일정(정해진 시각에 켠다)·같은 ★면 같은 판이 나온다
function scriptedNight(char, seed, seconds, lights = [15, 40, 70]) {
  const state = startNight({ seed, firstNight: false, experiment: EXP[char] });
  const forge = { pio: { split: 2, firefly: 1 }, daol: { silk: 2, blaze: 3 }, dodam: { turret: 3, mine: 1 } }[char];
  state.meta = { mult: {}, add: {}, forge, revives: 0 };
  const bot = createBot(STRATEGIES[{ pio: 'balanced', daol: 'threadLoop', dodam: 'builder' }[char]]);
  let next = 0;
  while (state.phase !== 'ended' && state.t < seconds) {
    if (next < lights.length && state.t >= lights[next]) {
      state.infusion = { until: state.t + 6, dur: 6, gold: false };
      next++;
    }
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    else if (state.phase === 'chest') claimChest(state);
    stepNight(state, STEP, bot.input(state));
    drainEvents(state);
  }
  return runSummary(state);
}

test('결정성: 세 캐릭터 모두 같은 시드·같은 머금기 일정·같은 ★면 같은 판(봇 90초) · 머금기는 판을 실제로 바꾼다', () => {
  for (const char of ['pio', 'daol', 'dodam']) {
    const a = scriptedNight(char, 31, 90);
    const b = scriptedNight(char, 31, 90);
    assert.deepEqual(a, b, `${char}: 같은 판`);
    assert.ok(a.kills > 0, `${char}: 처치 ${a.kills}`);
    // 머금기 일정이 없으면 다른 판이 된다(머금기가 무기에 실제로 실린다)
    assert.notDeepEqual(scriptedNight(char, 31, 90, []), a, `${char}: 머금기 없는 판과 다르다`);
  }
});
