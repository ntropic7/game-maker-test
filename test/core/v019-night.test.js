// v0.19 1탄 밤(Core-C): 새 적 4종 + 애벌레, 우두머리, 중간 보스 왕밤송이, 물결 4종, 시간표, 적 탄(가시), 빛갉이 → 등대, 허수아비 끌기, 등롱 빛.
// 근거: docs/design/afterlight-v019-stage1.md §2·§6·§7. 규칙 테스트는 진행자를 멈춘 조용한 밤에서 검사할 것만 직접 놓는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, hudSnapshot, runSummary, chooseCard, claimChest, STEP } from '../../src/core/sim.js';
import { spawnEnemy, spawnElite, steerEnemy, fireSpines, hpCurveScale } from '../../src/core/enemies.js';
import { spawnMidboss } from '../../src/core/midboss.js';
import { mothRate, bossArriveAt } from '../../src/core/director.js';
import { damageEnemy, killEnemy } from '../../src/core/damage.js';
import { spawnBoss } from '../../src/core/boss.js';
import { dropChest } from '../../src/core/loot.js';
import { makeVillager } from '../../src/core/run.js';
import { ENEMIES, ELITE, MIDBOSS, NIGHT_BEATS, SPINES, BEACON, TIMELINE, FERRY_TIMELINE, LANTERNS, EVENTS, ACTS } from '../../src/core/config.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { night, run, clearWorld } from './helpers.js';
import { quietNight, placePlayer, addLine, first, all, LH } from './helpers12.js';

// 쏘지 않는 조용한 밤(피오 탄이 시험 대상 적을 쓰러뜨리지 않게)
function calmNight(options = {}) {
  const state = quietNight(options);
  state.player.fireCd = 1e9;
  state.events.length = 0;
  return state;
}

// 조건이 맞을 때까지 진행한다(최대 seconds). 그동안의 사건을 돌려준다.
function runUntil(state, seconds, done, input = { x: 0, y: 0 }) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / STEP) && state.phase !== 'ended'; i++) {
    events.push(...run(state, STEP, input));
    if (done(state, events)) break;
  }
  return events;
}

// 상자 계약: 적을 쓰러뜨린 효과가 loot.dropChest(state, x, y, gold)를 직접 부른 효과와 같다(Core-A가 채우기 전에는 둘 다 아무 일 없음).
function chestCount(state, gold) {
  return state.pickups.filter(item => item.kind === (gold ? 'goldChest' : 'chest')).length;
}
function chestsByDirectCall(gold) {
  const probe = calmNight();
  const before = chestCount(probe, gold);
  dropChest(probe, LH.x, LH.y + 200, gold);
  return chestCount(probe, gold) - before;
}

// ── 빛갉이 → 등대 ──

test('빛갉이: 등대로 기어가 등대 몸(반지름 44)에 붙어 초당 1씩 불빛을 갉는다. 피오가 겹쳐도 아프지 않다. HUD beacon·threats가 센다', () => {
  const state = calmNight();
  const gnawer = spawnEnemy(state, 'gnawer', LH.x + 200, LH.y);
  assert.deepEqual({ hp: gnawer.hp, speed: gnawer.speed, radius: gnawer.radius, state: gnawer.state }, { hp: 45, speed: 36, radius: 12, state: 'crawl' });
  placePlayer(state, gnawer.x, gnawer.y);
  const touched = run(state, 1);
  assert.equal(all(touched, 'playerHit').length, 0, '빛갉이는 닿아도 아프지 않다');
  assert.ok(gnawer.x < LH.x + 200, '피오를 쫓지 않고 등대 쪽으로 간다');
  placePlayer(state, LH.x, LH.y + 600);
  const crawl = runUntil(state, 8, () => gnawer.state === 'gnaw');
  const start = first(crawl, 'gnawStart');
  assert.ok(start && start.id === gnawer.id, 'gnawStart');
  const d = Math.hypot(gnawer.x - LH.x, gnawer.y - LH.y);
  assert.ok(Math.abs(d - (ENEMIES.gnawer.attachR + gnawer.radius * 0.5)) < 1.5, `붙은 거리 ${d.toFixed(1)}`);
  const before = state.lighthouse.hp;
  const gnaw = run(state, 3);
  assert.ok(Math.abs(before - state.lighthouse.hp - 3 * ENEMIES.gnawer.gnawDps) < 0.05, `3초 동안 ${(before - state.lighthouse.hp).toFixed(2)} 갉음`);
  assert.ok(all(gnaw, 'lighthouseHit').length >= 5, 'lighthouseHit(0.5초에 한 번까지)');
  const hud = hudSnapshot(state);
  assert.equal(hud.beacon.gnawers, 1);
  assert.deepEqual(hud.threats, { gnawers: 1, owls: 0 });
});

test('빛갉이가 등대 불빛을 0으로 만들면 밤이 진다(phase fallen, deathCause lighthouse, lighthouseOut)', () => {
  const state = calmNight();
  placePlayer(state, LH.x, LH.y + 600);
  spawnEnemy(state, 'gnawer', LH.x + 50, LH.y);
  spawnEnemy(state, 'gnawer', LH.x - 50, LH.y);
  state.lighthouse.hp = 1.2;
  const events = runUntil(state, 3, s => s.phase !== 'playing');
  assert.equal(state.phase, 'fallen');
  assert.equal(state.result, 'fallen');
  assert.equal(state.stats.deathCause, 'lighthouse');
  assert.ok(first(events, 'lighthouseOut'));
  assert.equal(runSummary(state).deathCause, 'lighthouse');
});

test('빛갉이를 쓰러뜨리면 stats.gnawersKilled가 오르고 요약에 실린다. 밀려나면 다시 기어간다', () => {
  const state = calmNight();
  placePlayer(state, LH.x, LH.y + 600);
  const gnawer = spawnEnemy(state, 'gnawer', LH.x + 50, LH.y);
  run(state, 0.2);
  assert.equal(gnawer.state, 'gnaw');
  gnawer.kvx = 400;
  run(state, 0.3);
  assert.equal(gnawer.state, 'crawl', '밀려나면 다시 기어간다');
  damageEnemy(state, gnawer, 999, 'shot');
  run(state, STEP);
  assert.equal(state.stats.gnawersKilled, 1);
  assert.equal(runSummary(state).gnawersKilled, 1);
});

// ── 밤송이·가시 ──

test('밤송이: 피오와 170~210 거리를 지킨다', () => {
  const state = calmNight();
  placePlayer(state, 500, 1100);
  const burr = spawnEnemy(state, 'burr', 500, 600, { cooldown: 1e9 });
  run(state, 12);
  const d = Math.hypot(burr.x - 500, burr.y - 1100);
  assert.ok(d >= ENEMIES.burr.keepMin - 2 && d <= ENEMIES.burr.keepMax + 2, `거리 ${d.toFixed(1)}`);
  const close = spawnEnemy(state, 'burr', 500, 1040, { cooldown: 1e9 });
  run(state, 6);
  assert.ok(Math.hypot(close.x - 500, close.y - 1100) >= ENEMIES.burr.keepMin - 2, '너무 가까우면 물러난다');
});

test('밤송이: 0.8초 부풀고(burrCharge) 가시 8개를 사방으로 쏜다(burrFire). 가시는 피오에게 하트 1(spine), 주민은 지나친다', () => {
  const state = calmNight();
  placePlayer(state, 500, 1100);
  const burr = spawnEnemy(state, 'burr', 500, 910, { cooldown: 0.1 });
  const charge = runUntil(state, 1, () => burr.state === 'charge');
  const c = first(charge, 'burrCharge');
  assert.ok(c && c.count === 8 && c.id === burr.id, 'burrCharge');
  const chargeAt = state.t;
  const fire = runUntil(state, 1.2, (s, events) => events.some(e => e.type === 'burrFire'));
  assert.ok(Math.abs(state.t - chargeAt - ENEMIES.burr.telegraph) < 2.5 * STEP, `예고 ${(state.t - chargeAt).toFixed(3)}초`);
  assert.equal(first(fire, 'burrFire').count, 8);
  const spines = state.enemyShots.filter(shot => shot.kind === 'spine');
  assert.equal(spines.length, 8);
  for (const spine of spines) {
    assert.ok(Math.abs(Math.hypot(spine.vx, spine.vy) - SPINES.speed) < 1e-6);
    assert.equal(spine.r, SPINES.r);
    assert.ok(typeof spine.id === 'number' && spine.life > 0);
  }
  // 가시 0의 길 위에 주민 3명, 가시 1의 길 위에 피오를 둔다
  const [a, b] = spines;
  const ua = { x: a.vx / SPINES.speed, y: a.vy / SPINES.speed };
  const ub = { x: b.vx / SPINES.speed, y: b.vy / SPINES.speed };
  addLine(state, 3);
  for (const villager of state.line) {
    villager.x = a.x + ua.x * 60;
    villager.y = a.y + ua.y * 60;
  }
  placePlayer(state, b.x + ub.x * 60, b.y + ub.y * 60);
  state.trail = [{ x: state.player.x, y: state.player.y }];
  burr.cooldown = 1e9;
  state.player.inv = 0;
  const hit = run(state, 0.6);
  const playerHit = first(hit, 'playerHit');
  assert.ok(playerHit && playerHit.cause === 'spine', '가시에 맞음');
  assert.ok(first(hit, 'spineHit'));
  assert.equal(all(hit, 'villagerDropped').length, 0, '주민은 가시를 지나친다');
  assert.equal(state.line.length, 3);
});

test('가시는 life초 뒤 사라지고, 동시 상한(cap)을 넘으면 오래된 것부터 지운다', () => {
  const state = calmNight();
  placePlayer(state, 100, 1300);
  fireSpines(state, 600, 500, 8, 0);
  run(state, SPINES.life + 0.1);
  assert.equal(state.enemyShots.length, 0);
  for (let i = 0; i < 12; i++) fireSpines(state, 600, 500, 16, i * 0.1);
  assert.equal(state.enemyShots.length, SPINES.cap);
});

// ── 썩은 사과·애벌레 ──

test('썩은 사과: 피오를 쫓고, 쓰러지면 애벌레 3마리로 갈라진다(appleSplit). 보스 격파로 흩어지면 갈라지지 않는다', () => {
  const state = calmNight();
  placePlayer(state, 500, 1100);
  const apple = spawnEnemy(state, 'apple', 500, 800);
  assert.deepEqual({ hp: apple.hp, speed: apple.speed, radius: apple.radius }, { hp: 40, speed: 52, radius: 14 });
  run(state, 1);
  assert.ok(apple.y > 800 + 40, '피오 쪽으로 온다');
  damageEnemy(state, apple, 999, 'shot');
  const events = run(state, STEP);
  const split = first(events, 'appleSplit');
  assert.ok(split && split.count === 3);
  const worms = state.enemies.filter(enemy => enemy.kind === 'worm');
  assert.equal(worms.length, 3);
  // v0.21 QA: 체력 곡선이 0초부터 오른다([180, 1.3]) → 갈라진 순간의 곡선 배율을 곱한다
  for (const worm of worms) assert.deepEqual({ hp: worm.hp, speed: worm.speed, radius: worm.radius }, { hp: 8 * hpCurveScale(state, 'worm'), speed: 95, radius: 7 });
  const y0 = worms.map(worm => worm.y);
  run(state, 1);
  assert.ok(worms.every((worm, i) => worm.y > y0[i]), '애벌레는 피오를 빠르게 쫓는다');

  const boss = calmNight();
  spawnEnemy(boss, 'apple', 300, 300);
  spawnBoss(boss);
  boss.boss.state = 'walk';
  boss.boss.hp = 0;
  const dissolve = run(boss, 0.2);
  assert.ok(first(dissolve, 'bossDefeated'));
  assert.equal(all(dissolve, 'appleSplit').length, 0);
  assert.equal(boss.enemies.filter(enemy => enemy.kind === 'worm').length, 0);
});

// ── 도둑 부엉이 ──

test('부엉이: (피오 곁에 없으면) 가장 가까운 길 잃은 주민 위에서 0.9초 그림자 원(owlMark) → 채어(owlGrab, carry) 가장 가까운 가장자리로 날아가 넘으면 둥지에 25초(v0.21 D6) 뒤 잃는다(stolen)', () => {
  const state = calmNight();
  placePlayer(state, 500, 1300);
  const near = makeVillager(state, 200, 400);
  const far = makeVillager(state, 800, 900);
  state.lost.push(far, near);
  const owl = spawnEnemy(state, 'owl', 300, 420);
  assert.deepEqual({ hp: owl.hp, speed: owl.speed, radius: owl.radius, state: owl.state }, { hp: 60, speed: 85, radius: 14, state: 'seek' });
  const marked = runUntil(state, 4, () => owl.state === 'mark');
  const mark = first(marked, 'owlMark');
  assert.ok(mark && mark.targetId === near.id, '가까운 주민을 노린다');
  const markAt = state.t;
  const grabbed = runUntil(state, 2, () => owl.state === 'carry');
  assert.ok(Math.abs(state.t - markAt - ENEMIES.owl.mark) < 2.5 * STEP, `예고 ${(state.t - markAt).toFixed(3)}초`);
  const grab = first(grabbed, 'owlGrab');
  assert.ok(grab && grab.villagerId === near.id && grab.fromLine === false);
  assert.equal(owl.carrying, near);
  assert.ok(!state.lost.includes(near) && !state.line.includes(near), '목록에서 빠진다');
  assert.deepEqual({ x: owl.dirX, y: owl.dirY }, { x: -1, y: 0 }, '가장 가까운 가장자리(서쪽)');
  assert.equal(hudSnapshot(state).threats.owls, 1);
  const away = runUntil(state, 10, s => !s.enemies.includes(owl));
  const escape = first(away, 'owlEscape');
  assert.ok(escape && escape.villagerId === near.id);
  // v0.21 D6 부엉이 둥지(Core-M): 넘은 순간에는 잃지 않고 가장자리 안쪽 둥지에 내려앉는다. 25초 안에 데려오지 못하면 잃는다(stolen)
  assert.ok(first(away, 'nestDrop') && near.nest && state.lost.includes(near));
  assert.equal(state.stats.stolen || 0, 0);
  const gone = runUntil(state, ENEMIES.owl.mark + 30, () => !state.lost.includes(near));
  assert.ok(first(gone, 'nestGone'));
  assert.equal(state.stats.stolen, 1);
  assert.equal(runSummary(state).stolen, 1);
  assert.ok(!state.lost.includes(near) && !state.line.includes(near));
  assert.ok(state.lost.includes(far), '다른 주민은 그대로');
  assert.equal(all(away, 'enemyKilled').length, 0, '달아난 부엉이는 처치가 아니다');
});

test('부엉이를 쓰러뜨리면 매단 주민이 그 자리에 길 잃은 주민으로 내려선다(owlDrop)', () => {
  const state = calmNight();
  placePlayer(state, 500, 1300);
  const villager = makeVillager(state, 400, 500);
  state.lost.push(villager);
  const owl = spawnEnemy(state, 'owl', 420, 500);
  runUntil(state, 4, () => owl.state === 'carry');
  run(state, 0.5);
  const at = { x: owl.x, y: owl.y };
  damageEnemy(state, owl, 999, 'shot');
  const events = run(state, STEP);
  const drop = first(events, 'owlDrop');
  assert.ok(drop && drop.villagerId === villager.id);
  assert.ok(state.lost.includes(villager));
  assert.equal(villager.status, 'lost');
  assert.ok(Math.hypot(villager.x - at.x, villager.y - at.y) < 20, '그 자리에');
  assert.equal(state.stats.stolen, 0);
});

test('부엉이: 길 잃은 주민이 없으면 줄 꼬리를 노리고, 예고 동안 줄이 원 밖으로 빠지면 놓친다(owlMiss)', () => {
  const state = calmNight();
  placePlayer(state, 500, 1000);
  addLine(state, 3);
  run(state, 0.5); // 줄이 피오 자리로 모인다
  const owl = spawnEnemy(state, 'owl', 560, 1000);
  runUntil(state, 3, () => owl.state === 'mark');
  assert.equal(owl.targetId, state.line[2].id, '꼬리');
  const dodge = runUntil(state, 1.2, (s, events) => events.some(e => e.type === 'owlMiss' || e.type === 'owlGrab'), { x: -1, y: 0 });
  assert.ok(first(dodge, 'owlMiss'), '움직여 피하면 놓친다');
  assert.equal(state.line.length, 3);
  assert.equal(owl.state, 'seek');
  // 멈춰 있으면 꼬리를 채 간다
  const grabbed = runUntil(state, 6, () => owl.state === 'carry');
  const grab = first(grabbed, 'owlGrab');
  assert.ok(grab && grab.fromLine === true, '줄에서 채 간다');
  assert.equal(state.line.length, 2);
});

test('부엉이는 피오 곁(화면 근처)의 길 잃은 주민을 먼저 노린다', () => {
  const state = calmNight();
  placePlayer(state, 500, 1000);
  const farAway = makeVillager(state, 120, 300);
  const byPlayer = makeVillager(state, 640, 900);
  state.lost.push(farAway, byPlayer);
  const owl = spawnEnemy(state, 'owl', 150, 330);
  run(state, STEP);
  assert.equal(owl.targetId, byPlayer.id, '부엉이 곁의 먼 주민보다 피오 곁의 주민');
});

test('부엉이는 이름 있는 주민·손주는 노리지 않는다', () => {
  const state = calmNight();
  placePlayer(state, 500, 1300);
  const bori = makeVillager(state, 300, 400, { named: 'bori' });
  const kid = makeVillager(state, 320, 400);
  kid.kid = true;
  state.lost.push(bori, kid);
  const owl = spawnEnemy(state, 'owl', 310, 430);
  run(state, 3);
  assert.equal(owl.state, 'seek');
  assert.equal(owl.targetId, null);
});

// ── 우두머리 ──

test('우두머리: 큰 나방(체력 ×30, 반지름 ×1.6, 속도 ×0.9)은 5초마다 작은 나방 6을 부르고, 쓰러뜨리면 등불 상자(dropChest)·eliteKilled', () => {
  const state = calmNight();
  placePlayer(state, 500, 1100);
  const elite = spawnElite(state, 'moth');
  assert.equal(elite.elite, true);
  assert.equal(elite.hp, ENEMIES.moth.hp * ELITE.hpMult.moth);
  assert.ok(Math.abs(elite.radius - ENEMIES.moth.radius * ELITE.radiusMult) < 1e-9);
  assert.ok(Math.abs(elite.speed - ENEMIES.moth.speed * ELITE.speedMult) < 1e-9);
  const spawn = first(state.events, 'eliteSpawn');
  assert.ok(spawn && spawn.kind === 'moth' && spawn.id === elite.id);
  assert.deepEqual(hudSnapshot(state).elites, [{ id: elite.id, kind: 'moth', hp: 1 }]);
  const summon = run(state, ELITE.mothSummon.first + 0.1);
  assert.equal(first(summon, 'eliteSummon').count, ELITE.mothSummon.count);
  assert.equal(state.enemies.filter(enemy => enemy.kind === 'moth' && !enemy.elite).length, ELITE.mothSummon.count);
  damageEnemy(state, elite, 1e6, 'shot');
  const killed = run(state, 0.15); // 우두머리 처치는 짧게 멈춘다(hitStop 0.07)
  const k = first(killed, 'eliteKilled');
  assert.ok(k && k.kind === 'moth');
  assert.equal(state.stats.elites, 1);
  assert.equal(runSummary(state).elites, 1);
  assert.equal(chestCount(state, false), chestsByDirectCall(false), '상자 = dropChest(state, x, y, false)');
  assert.deepEqual(hudSnapshot(state).elites, []);
});

test('우두머리: 큰 밤송이는 가시 16개, 큰 재덩이는 내려찍기 반지름 ×1.4', () => {
  const state = calmNight();
  placePlayer(state, 500, 1100);
  const burr = spawnElite(state, 'burr');
  burr.x = 500;
  burr.y = 900;
  burr.cooldown = 0;
  const fire = runUntil(state, 2, (s, events) => events.some(e => e.type === 'burrFire'));
  assert.equal(first(fire, 'burrFire').count, ELITE.burrSpines);
  assert.equal(state.enemyShots.length, ELITE.burrSpines);
  assert.equal(burr.hp, ENEMIES.burr.hp * ELITE.hpMult.burr);

  const s2 = calmNight();
  placePlayer(s2, 500, 1100);
  const lump = spawnElite(s2, 'lump');
  lump.x = 500;
  lump.y = 1060;
  lump.cooldown = 0;
  run(s2, 0.1);
  const slam = s2.hazards.find(hazard => hazard.kind === 'slam');
  assert.ok(slam, '내려찍기 예고');
  assert.ok(Math.abs(slam.r - ENEMIES.lump.slamRadius * ELITE.slamMult) < 1e-9, `반지름 ${slam.r}`);
});

// ── 중간 보스 왕밤송이 ──

// v0.21(Core-R): 첫 판 체력 ×0.7은 없앴다(첫 판도 1분 뒤로는 보통 판). HUD midboss에 kind가 붙는다.
test('왕밤송이: 등장(midbossSpawn, 체력 1800, 첫 판도 같다) · 거울 state.midboss · HUD(kind) · 살아 있는 동안 나방 ×0.5', () => {
  const state = calmNight();
  placePlayer(state, 500, 1100);
  const rateBefore = mothRate(state);
  const mb = spawnMidboss(state);
  assert.equal(mb.kind, 'kingBurr');
  assert.equal(mb.midboss, true);
  assert.equal(mb.hp, ENEMIES.kingBurr.hp);
  assert.ok(state.enemies.includes(mb), '적 목록 안(모든 무기가 맞힌다)');
  assert.ok(state.midboss && state.midboss !== mb, '거울은 따로(보간이 두 번 옮기지 않게)');
  assert.deepEqual({ x: state.midboss.x, y: state.midboss.y, hp: state.midboss.hp, radius: state.midboss.radius, state: state.midboss.state }, { x: mb.x, y: mb.y, hp: mb.hp, radius: ENEMIES.kingBurr.radius, state: 'enter' });
  const spawn = first(state.events, 'midbossSpawn');
  assert.ok(spawn && spawn.x === mb.x && spawn.y === mb.y);
  assert.ok(Math.abs(Math.hypot(mb.x - 500, mb.y - 1100) - MIDBOSS.spawnDistance) < 1, '피오에게서 320');
  assert.ok(Math.hypot(mb.x - LH.x, mb.y - LH.y) > MIDBOSS.awayFromLighthouse, '등대 위가 아니다');
  assert.deepEqual(hudSnapshot(state).midboss, { name: '왕밤송이', hp: 1, phase2: false, kind: 'kingBurr' });
  assert.equal(state.midboss.kind, 'kingBurr');
  assert.ok(Math.abs(mothRate(state) / rateBefore - MIDBOSS.mothScale) < 1e-9, '나방 ×0.5');
  assert.equal(runSummary(state).midbossAt, state.stats.midbossAt);

  const firstNight = calmNight({ firstNight: true });
  assert.equal(spawnMidboss(firstNight).hp, ENEMIES.kingBurr.hp);
});

test('왕밤송이 패턴: 가시 고리(1초 예고 → 16개) · 굴러 돌진(예고선 midbossCharge 1.1초 → 380 속도, 닿으면 하트 1)', () => {
  const state = calmNight();
  placePlayer(state, 500, 1100);
  const mb = spawnMidboss(state);
  run(state, MIDBOSS.enterTime + 0.05);
  assert.equal(mb.state, 'walk');
  mb.chargeCd = 99;
  mb.novaCd = 0;
  const nova = runUntil(state, 2, (s, events) => events.some(e => e.type === 'midbossNova'));
  const charge = first(nova, 'midbossNovaCharge');
  const fired = first(nova, 'midbossNova');
  assert.ok(charge && fired, '예고 → 발사');
  assert.ok(Math.abs(fired.t - charge.t - MIDBOSS.novaTelegraph) < 2.5 * STEP);
  assert.equal(fired.count, MIDBOSS.novaCount);
  assert.equal(state.enemyShots.filter(shot => shot.from === 'kingBurr').length, MIDBOSS.novaCount);
  state.enemyShots.length = 0;
  run(state, MIDBOSS.novaRecover + 0.05);
  // 돌진: 맵 가운데에서 피오를 정면에 두고 예고선을 긋게 한다(맵 끝에 막히지 않게)
  mb.novaCd = 99;
  mb.chargeCd = 0;
  mb.x = mb.holdX = 300;
  mb.y = mb.holdY = 400;
  placePlayer(state, mb.x, mb.y + 220);
  state.player.inv = 0;
  const aimed = runUntil(state, 0.5, () => mb.state === 'rollAim');
  const line = first(aimed, 'midbossCharge');
  assert.ok(line && line.dur === MIDBOSS.chargeTelegraph, 'midbossCharge {x, y, tx, ty, dur}');
  assert.ok(Math.abs(Math.hypot(line.tx - line.x, line.ty - line.y) - MIDBOSS.chargeSpeed * MIDBOSS.chargeTime) < 1, '예고선 길이 = 구를 거리');
  assert.deepEqual({ aimX: state.midboss.aimX, aimY: state.midboss.aimY, state: state.midboss.state }, { aimX: line.tx, aimY: line.ty, state: 'rollAim' });
  const startX = mb.x;
  const startY = mb.y;
  const rolled = run(state, MIDBOSS.chargeTelegraph + MIDBOSS.chargeTime + 0.1);
  const hit = all(rolled, 'playerHit');
  assert.ok(hit.some(e => e.cause === 'kingBurrRoll'), `구르기 피격 ${hit.map(e => e.cause)}`);
  assert.ok(Math.hypot(mb.x - startX, mb.y - startY) > MIDBOSS.chargeSpeed * MIDBOSS.chargeTime - 10, '끝까지 굴렀다');
});

test('왕밤송이 2단계(체력 50%): midbossPhase2 → 가시 소용돌이(예고 0.9초 뒤 2초 동안 0.12초마다 2갈래)', () => {
  const state = calmNight();
  placePlayer(state, 500, 1100);
  const mb = spawnMidboss(state);
  run(state, MIDBOSS.enterTime + 0.05);
  mb.novaCd = 99;
  mb.chargeCd = 99;
  mb.hp = mb.maxHp * 0.49;
  const events = runUntil(state, 5, (s, list) => list.some(e => e.type === 'midbossSpiral') && mb.state === 'recover');
  assert.ok(first(events, 'midbossPhase2'));
  assert.equal(hudSnapshot(state).midboss.phase2, true);
  assert.ok(first(events, 'midbossSpiralCharge'));
  const volleys = Math.round(MIDBOSS.spiralTime / MIDBOSS.spiralGap);
  const spines = state.enemyShots.filter(shot => shot.from === 'kingBurr').length;
  assert.ok(Math.abs(spines - volleys * MIDBOSS.spiralArms) <= MIDBOSS.spiralArms * 2, `소용돌이 가시 ${spines}`);
});

test('왕밤송이는 밀리지 않고(넉백·피격 밀림 무시), 기절·얼음은 0.35초까지만, 풀린 뒤 3초는 다시 걸리지 않는다', () => {
  const state = calmNight();
  placePlayer(state, 500, 1100);
  const mb = spawnMidboss(state);
  run(state, MIDBOSS.enterTime + 0.05);
  mb.state = 'recover';
  mb.timer = 5;
  const x0 = mb.x;
  const y0 = mb.y;
  damageEnemy(state, mb, 5, 'shot', 1, 0, 60);
  mb.kvx = 900;
  run(state, STEP);
  assert.deepEqual({ x: mb.x, y: mb.y }, { x: x0, y: y0 }, '밀리지 않는다');
  assert.deepEqual({ x: state.midboss.x, y: state.midboss.y }, { x: x0, y: y0 });
  mb.state = 'walk';
  mb.timer = 0;
  mb.novaCd = 99;
  mb.chargeCd = 99;
  mb.stun = 5;
  run(state, STEP);
  assert.ok(mb.stun > 0 && mb.stun <= MIDBOSS.stunCap + 1e-9, `기절 ${mb.stun}`);
  run(state, MIDBOSS.stunCap + 0.05);
  assert.equal(mb.stun, 0);
  mb.stun = 5;
  run(state, STEP);
  assert.equal(mb.stun, 0, '풀린 뒤 3초 동안은 다시 걸리지 않는다');
  run(state, MIDBOSS.stunImmune);
  mb.stun = 5;
  run(state, STEP);
  assert.ok(mb.stun > 0, '그 뒤에는 다시 걸린다');
});

test('왕밤송이를 쓰러뜨리면 midbossKilled · 금빛 상자(dropChest gold) · state.midboss·HUD가 비고 요약에 시각이 남는다', () => {
  const state = calmNight();
  placePlayer(state, 500, 1100);
  const mb = spawnMidboss(state);
  run(state, 1);
  const rateAlive = mothRate(state);
  damageEnemy(state, mb, 1e6, 'shot');
  const events = run(state, 0.1);
  const killed = first(events, 'midbossKilled');
  assert.ok(killed && killed.x === mb.x);
  assert.equal(state.midboss, null);
  assert.equal(hudSnapshot(state).midboss, null);
  assert.ok(state.stats.midbossDefeatedAt > 0);
  assert.equal(runSummary(state).midbossDefeatedAt, state.stats.midbossDefeatedAt);
  assert.equal(chestCount(state, true), chestsByDirectCall(true), '금빛 상자 = dropChest(state, x, y, true)');
  assert.ok(Math.abs(mothRate(state) / rateAlive - 1 / MIDBOSS.mothScale) < 0.02, `나방 배율이 돌아온다 ×${(mothRate(state) / rateAlive).toFixed(3)}`);
});

test('보스가 오면 남은 왕밤송이는 보상 없이 떠난다(midbossLeave)', () => {
  const state = calmNight();
  placePlayer(state, 500, 1100);
  spawnMidboss(state);
  // v0.22: 장수풍뎅이는 3막 시작 + 1:40. 막이 명목대로 넘어온 판(3막 7:20)으로 둔다(막 보스가 아닌 왕밤송이가 남은 경우)
  state.act = 3;
  state.director.actStarts[2] = 220;
  state.director.actStarts[3] = 440;
  state.t = bossArriveAt(state) - 0.05;
  state.director.bossWarned = true;
  const events = run(state, 0.2);
  assert.ok(state.boss, '보스 등장');
  assert.ok(first(events, 'midbossLeave'));
  assert.equal(all(events, 'midbossKilled').length, 0);
  assert.equal(state.midboss, null);
  assert.equal(state.stats.midbossDefeatedAt, null);
});

// ── 허수아비 끌기(가짜 허수아비로 steerEnemy를 직접 부른다) ──

test('허수아비: 끌린 적은 피오·꼬리·등대 대신 허수아비로 간다(빛갉이 포함), 끌린 밤송이는 쏘지 않는다', () => {
  const state = calmNight();
  placePlayer(state, 500, 1250);
  const scarecrow = { x: 260, y: 520, id: 77 };
  const kinds = ['moth', 'biter', 'lump', 'gnawer', 'burr', 'apple', 'worm', 'owl'];
  for (const kind of kinds) {
    const enemy = spawnEnemy(state, kind, scarecrow.x + 150, scarecrow.y + 40, kind === 'burr' ? { cooldown: 0 } : {});
    const before = Math.hypot(enemy.x - scarecrow.x, enemy.y - scarecrow.y);
    for (let i = 0; i < 180; i++) steerEnemy(state, enemy, STEP, scarecrow);
    const after = Math.hypot(enemy.x - scarecrow.x, enemy.y - scarecrow.y);
    assert.ok(after < before - 40, `${kind}: ${before.toFixed(0)} → ${after.toFixed(0)}`);
    if (kind === 'gnawer') assert.equal(enemy.state, 'crawl', '빛갉이는 허수아비로(등대에 붙지 않는다)');
    if (kind === 'burr') assert.notEqual(enemy.state, 'charge', '끌린 밤송이는 쏘지 않는다');
    if (kind === 'biter') assert.ok(enemy.state !== 'telegraph' && enemy.state !== 'dash', '끌린 꼬리물이는 덮치지 않는다');
    enemy.dead = true;
  }
  assert.equal(state.enemyShots.length, 0);
});

// ── 켜진 등롱 빛 ──

test('켜진 등롱(state.lanterns litUntil > t) 반지름 90 안의 나방은 lightSlow(×0.8)로 느려진다. 꺼지면 그대로', () => {
  const state = calmNight();
  placePlayer(state, 500, 1000);
  state.lanterns = [{ id: 1, x: 300, y: 500, litUntil: state.t + 30 }];
  const inside = spawnEnemy(state, 'moth', 300, 500, { phase: 0 });
  const outside = spawnEnemy(state, 'moth', 700, 500, { phase: 0 });
  const moved = () => {
    const a = { x: inside.x, y: inside.y };
    const b = { x: outside.x, y: outside.y };
    run(state, STEP);
    return Math.hypot(inside.x - a.x, inside.y - a.y) / Math.hypot(outside.x - b.x, outside.y - b.y);
  };
  assert.ok(Math.abs(moved() - ENEMIES.moth.lightSlow) < 1e-6, '등롱 안 ×0.8');
  assert.ok(Math.hypot(inside.x - 300, inside.y - 500) < LANTERNS.lightR);
  state.lanterns[0].litUntil = state.t - 1;
  assert.ok(Math.abs(moved() - 1) < 1e-6, '꺼진 등롱은 느려지지 않는다');
});

// ── 물결 4종·시간표 ──

// 진행자는 켜 두되 평소 나방만 멈춘 밤(장면표의 적만 나온다). 피오는 무적, 등대는 꺼지지 않게.
function beatNight(options = {}) {
  const state = night({ seed: 5, event: 'market', ...options });
  clearWorld(state);
  state.line.length = 0; // 등대 곁에 세워도 맡기기(카드 창)가 열리지 않게
  state.director.quiet = false;
  state.director.namedDone = { dodam: true, rang: true };
  state.tutorial.step = 'done';
  state.tutorial.done = true;
  state.player.fireCd = 1e9;
  state.player.inv = 1e9;
  state.lighthouse.hp = 1e6;
  state.events.length = 0;
  return state;
}

// 물결 하나만 보려고 다른 장면(빛갉이·밤송이·사과·부엉이·우두머리·중간 보스)을 멈추고 물결 번호를 index로 옮긴다
// v0.21: 그 물결 시각의 막으로 미리 옮겨 둔다(시각을 건너뛸 때 막 선물 카드 창(시간 ×0.1)이 끼어 물결 속도 검사가 흔들리지 않게)
function onlyWave(state, index) {
  Object.assign(state.director.beat, { nextGnawerAt: 1e9, nextBurrAt: 1e9, nextAppleAt: 1e9, nextOwlAt: 1e9, nextSpiderAt: 1e9, nextWispAt: 1e9, nextBoarAt: 1e9, elitesDone: 99, midbossWarned: true, midbossSpawned: true });
  state.wave.index = index;
  state.wave.warningAt = null;
  const at = NIGHT_BEATS.waves[index].at;
  const act = [...ACTS].reverse().find(item => at >= item.at);
  state.act = act.n;
  state.actAt = act.at;
}

function timeLapse(state, seconds) {
  const events = [];
  run(state, seconds, { x: 0, y: 0 }, e => events.push(e));
  return events;
}

const near = (a, b, eps = 2 * STEP) => Math.abs(a - b) <= eps;

// v0.21(Core-R): 10분 3막 장면표(설계 afterlight-v021-growth.md §3.1). 막 사이 쉼표(3:40·7:20, 10초) 동안 올 차례였던 장면은 10초 늦게 온다.
// 막 선물 카드 창은 판을 건드리지 않는 카드(장비·한 번 카드)로 바로 고른다(무기·등대 포는 적을 쓰러뜨려 시간표를 흔든다).
// 상자 창(시간 멈춤)은 바로 받는다(도깨비불 터짐에 휘말린 우두머리가 피오 곁에 상자를 떨굴 수 있다).
// 등대 수리·튼튼한 등대(최대치가 바뀌면 불빛을 최대치로 자른다)가 이 밤의 "꺼지지 않는 등대"(1e6)를 깨지 않게 매 틱 다시 채운다.
function harmlessPick(state) {
  state.lighthouse.hp = 1e6;
  if (state.phase === 'chest') claimChest(state);
  if (state.phase !== 'cards') return;
  const offer = state.cards.offer || [];
  const card = offer.find(item => item.cat === 'gear') || offer.find(item => item.id === 'rice') || offer.find(item => item.cat !== 'weapon' && item.cat !== 'lighthouse' && item.id !== 'firework') || offer[0];
  chooseCard(state, card.id);
}

// v0.22(Core-A): 막은 그 막 보스가 쓰러져야 넘어간다. 명목 시간표 그대로 흐르게 막 보스를 명목 막 시작(3:40·7:20) 직전에 쓰러뜨린다.
function onSchedule(state) {
  const ab = state.actBoss;
  if (!ab || ab.act >= 3) return;
  const next = state.night.acts.find(item => item.n === ab.act + 1);
  const owner = state.director.actBossRef;
  if (!owner || owner.dead) return;
  if (state.t + STEP >= next.at) killEnemy(state, owner, 'burst');
  else owner.hp = owner.maxHp; // 그 전에는 도깨비불 터짐 등에 휘말려 일찍 쓰러지지 않게
}

test('1탄 시간표(10분 3막, 막 보스가 명목 시각에 쓰러질 때): 물결 1:00/2:15/5:10/7:50 · 우두머리 1:30·5:40·8:20 · 빛갉이 1:50 · 밤송이 2:40 · 사과 2:15 · 중간 보스 2:40/2:50 왕밤송이 · 6:30/6:40 왕거미 · 막 3:40·7:20(쉼표 10초) · 부엉이·밤거미 3:50 · 도깨비불 5:10 · 멧돼지 7:30 · 사건 4:10/4:20/4:52 · 보스 8:50/9:00 · v0.24: 빛갉이 안내 줄 없음', () => {
  const state = beatNight();
  const events = [];
  run(state, 541, s => { harmlessPick(s); onSchedule(s); return { x: 0, y: 0 }; }, e => events.push(e));
  const at = type => all(events, type).map(e => Math.round(e.t * 10) / 10);
  const spawns = kind => events.filter(e => e.type === 'enemySpawned' && e.kind === kind);
  // 막: 3:40 2막 · 7:20 3막, 막마다 쉼표(actBreak 10초 → actBreakEnd)와 막 선물(actGift)
  assert.deepEqual(all(events, 'actChange').map(e => [Math.round(e.t), e.act]), [[220, 2], [440, 3]]);
  assert.deepEqual(all(events, 'actBreak').map(e => [Math.round(e.t), e.act, e.dur]), [[220, 2, 10], [440, 3, 10]]);
  assert.deepEqual(all(events, 'actBreakEnd').map(e => [Math.round(e.t), e.act]), [[230, 2], [450, 3]]);
  assert.equal(all(events, 'actGift').length, 2);
  // 쉼표 동안은 새 적이 없다. 예외: 중간 보스와 그 패턴(왕거미의 새끼 거미), 이미 있던 적이 쓰러지며 생기는 것(사과 → 애벌레, 도깨비불 터짐에 휘말린 사과)
  for (const [from, to] of [[220, 230], [440, 450]]) {
    const inBreak = events.filter(e => e.type === 'enemySpawned' && e.t > from + STEP && e.t < to - STEP && !['kingBurr', 'queenSpider', 'spiderling', 'worm'].includes(e.kind));
    assert.equal(inBreak.length, 0, `쉼표 ${from}~${to} 새 적 ${inBreak.map(e => e.kind)}`);
  }
  // 빛갉이: 첫 무리 1:50 2마리, 그 뒤 25~30초마다(쉼표가 끼면 10초 늦게), 맵 가장자리에서. 3막부터는 맞은편 두 무리(포위)
  const groups = all(events, 'gnawerGroup');
  assert.ok(near(groups[0].t, NIGHT_BEATS.gnawers.from) && groups[0].count === 2 && groups[0].first === true, `첫 무리 ${groups[0].t}`);
  const moments = [...new Set(groups.map(g => Math.round(g.t * 100) / 100))];
  for (let i = 1; i < moments.length; i++) {
    const gap = moments[i] - moments[i - 1];
    assert.ok(gap >= 25 - 0.05 && gap <= 30 + 10 + 0.05, `무리 간격 ${gap.toFixed(1)}`);
  }
  assert.ok(moments.at(-1) < TIMELINE.bossWarning - NIGHT_BEATS.gnawers.stopBeforeBoss, '보스 예고 15초 전부터는 새 무리가 없다');
  assert.deepEqual(groups.slice(0, 5).map(g => g.count), NIGHT_BEATS.gnawers.counts.slice(0, 5));
  const siege = groups.filter(g => g.siege);
  assert.ok(siege.length >= 2 && siege.every(g => g.t >= NIGHT_BEATS.gnawers.siegeFrom), '3막 빛갉이 포위(두 무리)');
  // v0.31 넓은 마을: 맵 끝이 아니라 등대에서 raidBox만큼 떨어진 네모 바깥에서(걸어오는 시간이 옛 맵과 같다)
  const { lighthouse: lh, night: { raidBox: box } } = state;
  for (const e of spawns('gnawer')) assert.ok(Math.abs(e.x - lh.x) >= box.x || Math.abs(e.y - lh.y) >= box.y, `가장자리 ${e.x.toFixed(0)},${e.y.toFixed(0)}`);
  // v0.24(오너 테스트 #5): 첫 무리 안내 줄('빛갉이가 등대를 갉아먹어!', 프로필 1회)과 갉힘 경보 줄은 뺐다. 지금 할 일 줄이 말한다
  assert.ok(!events.some(e => e.type === 'tip' && (e.key === 'gnawer' || /빛갉이|갉히고/.test(e.text || ''))), 'v0.24: 빛갉이 안내 줄 없음');
  // 물결
  const warnings = all(events, 'waveWarning');
  const starts = all(events, 'waveStart');
  assert.deepEqual(warnings.map(e => [e.index, e.kind]), [[1, 'ring'], [2, 'surge'], [3, 'stream'], [4, 'mixed']]);
  assert.deepEqual(starts.map(e => [e.index, e.kind]), [[1, 'ring'], [2, 'surge'], [3, 'stream'], [4, 'mixed']]);
  NIGHT_BEATS.waves.forEach((wave, i) => {
    assert.ok(near(starts[i].t, wave.at), `물결 ${i + 1} 시작 ${starts[i].t}`);
    assert.ok(near(warnings[i].t, wave.at - NIGHT_BEATS.waveWarning), `물결 ${i + 1} 예고 ${warnings[i].t}`);
  });
  assert.deepEqual(NIGHT_BEATS.waves.map(wave => wave.at), [60, 135, 310, 470]);
  assert.deepEqual(TIMELINE.waves, NIGHT_BEATS.waves.map(wave => wave.at), '옛 소비자용 시각 목록');
  assert.equal(starts[0].count, 24);
  assert.ok(Number.isFinite(warnings[2].dirX) && Number.isFinite(warnings[2].dirY), '돌진 띠 방향은 예고 때');
  assert.deepEqual({ x: starts[2].dirX, y: starts[2].dirY }, { x: warnings[2].dirX, y: warnings[2].dirY });
  // 우두머리: 1:30 큰 나방, 5:40 큰 밤송이(시드 5 홀수), 8:20 큰 멧돼지
  assert.deepEqual(all(events, 'eliteSpawn').map(e => [Math.round(e.t), e.kind]), [[90, 'moth'], [340, 'burr'], [500, 'boar']]);
  // 밤송이 2:40 · 사과 2:15(물결 2와 함께) · 부엉이 3:50(쉼표 뒤, 35초마다, 5:30부터 2마리) · 밤거미 3:50 · 도깨비불 5:10 · 멧돼지 떼 7:30
  assert.ok(near(spawns('burr')[0].t, 160), `밤송이 ${spawns('burr')[0].t}`);
  assert.ok(near(spawns('apple')[0].t, 135), `사과 ${spawns('apple')[0].t}`);
  const owls = spawns('owl').map(e => Math.round(e.t));
  assert.deepEqual(owls, [230, 265, 300, 335, 335, 370, 370, 405, 405, 450, 450, 485, 485, 520, 520], '쉼표 뒤 3:50부터 35초마다, 5:30부터 2마리(7:20 쉼표에 10초 늦게)');
  assert.ok(near(spawns('spider')[0].t, 230), `밤거미 ${spawns('spider')[0].t}`);
  assert.ok(near(spawns('wisp')[0].t, 310), `도깨비불 ${spawns('wisp')[0].t}`);
  const herds = all(events, 'boarHerd');
  assert.ok(herds.length >= 2 && near(herds[0].t, 450) && herds[0].first === true, `멧돼지 떼 ${herds.map(h => h.t.toFixed(1))}`);
  assert.ok(herds.every(h => h.count >= NIGHT_BEATS.boars.herd[0] && h.count <= NIGHT_BEATS.boars.herd[1]));
  // 중간 보스: 2:40 예고 → 2:50 왕밤송이(QA v0.21: 3:10에서 당김), 6:30 예고 → 6:40 왕거미(남은 왕밤송이는 떠난다)
  assert.deepEqual(all(events, 'midbossWarning').map(e => [Math.round(e.t), e.kind]), [[160, 'kingBurr'], [390, 'queenSpider']]);
  assert.deepEqual(all(events, 'midbossSpawn').map(e => [Math.round(e.t), e.kind]), [[170, 'kingBurr'], [400, 'queenSpider']]);
  // v0.22: 막 보스는 떠나지 않는다(쓰러져야 막이 넘어간다). 여기서는 명목 막 시작에 쓰러뜨렸다
  assert.deepEqual(all(events, 'midbossLeave'), []);
  assert.deepEqual(all(events, 'midbossKilled').map(e => [Math.round(e.t), e.kind]), [[220, 'kingBurr'], [440, 'queenSpider']]);
  // 판 중 사건(장날) 4:10 · 4:20 · 5:00(v0.26 장날 40초)
  assert.deepEqual([at('eventAnnounce')[0], at('eventStart')[0], at('eventEnd')[0]], [EVENTS.announceAt, EVENTS.startAt, EVENTS.startAt + EVENTS.market.duration]);
  assert.deepEqual([EVENTS.announceAt, EVENTS.startAt, EVENTS.endAt], [250, 260, 292]);
  // 보스 8:50 예고 · 9:00 도착
  assert.deepEqual(at('bossWarning'), [530]);
  assert.deepEqual(at('bossArrive'), [540]);
  assert.ok(near(bossArriveAt(state), 540), `보스 ${bossArriveAt(state)}`);
});

test('물결 1 포위: 피오 둘레 반지름 330에 나방 24마리가 원으로 나타나 느리게(약 50) 좁혀 온다', () => {
  const state = beatNight();
  placePlayer(state, 500, 700);
  onlyWave(state, 0);
  state.t = 59.9;
  run(state, 0.2);
  const ring = state.enemies.filter(enemy => enemy.wave === 'ring');
  assert.equal(ring.length, 24);
  for (const moth of ring) assert.ok(Math.abs(Math.hypot(moth.x - 500, moth.y - 700) - 330) < 8, '반지름 330');
  const d0 = ring.map(moth => Math.hypot(moth.x - 500, moth.y - 700));
  run(state, 1);
  ring.forEach((moth, i) => {
    const closed = d0[i] - Math.hypot(moth.x - 500, moth.y - 700);
    assert.ok(closed > 40 && closed < 56, `1초에 ${closed.toFixed(1)} 좁혀 옴`);
  });
  const hud = hudSnapshot(state);
  assert.deepEqual({ index: hud.wave.index, kind: hud.wave.kind, warning: hud.wave.warning, active: hud.wave.active }, { index: 1, kind: 'ring', warning: false, active: true });
  assert.equal(hud.waveActive, true, '옛 HUD 칸도 그대로');
});

test('물결 3 돌진 띠: 피오 뒤쪽 440에서 너비 320의 빽빽한 띠(40)가 120 속도로 곧게 가로지른 뒤 평소처럼 쫓는다', () => {
  const state = beatNight();
  placePlayer(state, 500, 700);
  onlyWave(state, 2);
  const streamAt = NIGHT_BEATS.waves[2].at; // v0.21: 5:10(옛 3:15)
  state.t = streamAt - NIGHT_BEATS.waveWarning - 0.1;
  const warn = run(state, 0.2);
  const w = first(warn, 'waveWarning');
  assert.equal(w.kind, 'stream');
  assert.equal(hudSnapshot(state).wave.warning, true);
  state.t = streamAt - 0.1;
  run(state, 0.2);
  const band = state.enemies.filter(enemy => enemy.wave === 'stream');
  assert.equal(band.length, 40);
  const along = band.map(moth => (moth.x - 500) * w.dirX + (moth.y - 700) * w.dirY);
  for (const a of along) assert.ok(a < -400 && a > -560, `피오 뒤쪽 ${a.toFixed(0)}`);
  const across = band.map(moth => (moth.x - 500) * -w.dirY + (moth.y - 700) * w.dirX);
  assert.ok(Math.max(...across) - Math.min(...across) > 280, '너비');
  const p0 = band.map(moth => ({ x: moth.x, y: moth.y }));
  run(state, 1);
  band.forEach((moth, i) => {
    const vx = moth.x - p0[i].x;
    const vy = moth.y - p0[i].y;
    assert.ok(Math.abs(Math.hypot(vx, vy) - 120) < 1, '120 속도');
    assert.ok(Math.abs(vx * -w.dirY + vy * w.dirX) < 1e-6, '곧게(피오를 쫓지 않는다)');
  });
  run(state, NIGHT_BEATS.waves[2].cross);
  assert.ok(band.filter(moth => !moth.dead).every(moth => !(moth.streamUntil > state.t)), '가로지른 뒤 평소처럼');
});

test('물결 2·4: 나방 생성 ×3(몰려옴, 사과 3)·×3.5(섞임, 밤송이 2·꼬리물이 2)를 15초 동안', () => {
  const state = beatNight();
  placePlayer(state, 500, 700);
  onlyWave(state, 1);
  state.t = 134.95;
  const base = mothRate(state);
  const surge = run(state, 0.1);
  assert.ok(Math.abs(mothRate(state) / base - 3) < 0.05, `×${(mothRate(state) / base).toFixed(2)}`);
  assert.equal(surge.filter(e => e.type === 'enemySpawned' && e.kind === 'apple').length, 3);
  state.t = 150.1;
  run(state, STEP);
  assert.equal(hudSnapshot(state).wave.active, false);
  onlyWave(state, 3);
  state.t = NIGHT_BEATS.waves[3].at - 0.05; // v0.21: 7:50(옛 4:15)
  const before = mothRate(state);
  const mixed = run(state, 0.1);
  assert.ok(Math.abs(mothRate(state) / before - 3.5) < 0.05, `×${(mothRate(state) / before).toFixed(2)}`);
  assert.equal(mixed.filter(e => e.type === 'enemySpawned' && e.kind === 'burr').length, 2);
  assert.equal(mixed.filter(e => e.type === 'enemySpawned' && e.kind === 'biter').length, 2);
});

// v0.21(Core-R): 첫 판도 1분 뒤로는 보통 판이다(설계 §3.5). 옛 첫 판 단축(부엉이·우두머리 2 없음, 돌진 띠 ×0.6, 중간 보스 ×0.7, 작은 빛갉이 무리, 보스 4:30)은 없앴다.
test('첫 판: 1분까지만 나방 ×0.6, 그 뒤는 보통 판과 같은 장면표(부엉이 · 우두머리 3번 · 돌진 띠 40 · 중간 보스 체력 그대로 · 보스 9:00)', () => {
  const state = beatNight({ firstNight: true, event: null });
  const later = beatNight({ event: null });
  for (const s of [state, later]) s.t = 30;
  assert.ok(Math.abs(mothRate(state) / mothRate(later) - TIMELINE.firstNightMothScale / TIMELINE.laterNightMoth) < 1e-9, '첫 1분 ×0.6(보통 판 ×1.1 대비)');
  for (const s of [state, later]) s.t = 200;
  assert.ok(Math.abs(mothRate(state) / mothRate(later) - 1) < 1e-9, '1분 뒤는 보통 판과 같다');
  state.t = 0;
  const events = [];
  run(state, 405, s => { harmlessPick(s); onSchedule(s); return { x: 0, y: 0 }; }, e => events.push(e));
  assert.ok(events.some(e => e.type === 'enemySpawned' && e.kind === 'owl'), '첫 판에도 부엉이');
  assert.deepEqual(all(events, 'eliteSpawn').map(e => e.kind), ['moth', 'burr']);
  // 돌진 띠 수는 보통 판과 같다(옛 ×0.6 없음). 이 밤은 무적 피오가 아무도 쓰러뜨리지 않아 적 상한 200에 막혀 실제 생성 수는 따로 보지 않는다
  assert.equal(state.director.waves.find(w => w.kind === 'stream').count, NIGHT_BEATS.waves[2].count);
  assert.ok(all(events, 'waveStart').some(e => e.kind === 'stream'));
  assert.equal(first(events, 'midbossSpawn').hp, ENEMIES.kingBurr.hp);
  assert.ok(near(first(events, 'gnawerGroup').t, NIGHT_BEATS.gnawers.from));
  assert.deepEqual(all(events, 'actChange').map(e => e.act), [2], '첫 판도 막이 바뀐다(막 보스를 명목 시각에 쓰러뜨릴 때)');
  assert.ok(near(bossArriveAt(state), 540));
  assert.ok(near(hudSnapshot(state).bossDue, 540));
});

// v0.20(Core-N): 나루(2탄)를 v0.19 체계로 다시 열어 v0.18 진행표(물결 120·180초, 보스 220초, 사건 130·140·172초)를 은퇴시켰다.
// 이제 장면표 FERRY_BEATS로 과수원과 같은 시각에 돈다(자세한 것은 v020-ferry 테스트).
test('나루(2탄)는 v0.20 장면표: 물결 4종 1:00·2:15·3:15·4:15 · 보스 5:00 · 사건 3:20·3:30·4:02(과수원 사건 자리)', () => {
  const state = startNight({ seed: 3, firstNight: false, night: 'ferry', event: 'fogBridge', slot80: 'neoul' });
  assert.equal(state.night.timeline, FERRY_TIMELINE);
  assert.ok(state.night.beats, '장면표');
  assert.deepEqual(state.director.waves.map(w => [w.at, w.kind]), [[60, 'ring'], [135, 'surge'], [195, 'stream'], [255, 'mixed']]);
  assert.equal(bossArriveAt(state), 300);
  assert.deepEqual([state.event.announceAt, state.event.startAt, state.event.endAt], [200, 210, 242]);
  assert.equal(hudSnapshot(state).event.at, 210);
});

test('HUD·요약 계약: wave·threats·elites·midboss·bossDue·marks와 요약 midbossAt·midbossDefeatedAt·elites·stolen·gnawersKilled', () => {
  const state = night();
  const hud = hudSnapshot(state);
  assert.deepEqual(hud.wave, { index: 1, kind: 'ring', warning: false, active: false });
  assert.deepEqual(hud.threats, { gnawers: 0, owls: 0 });
  assert.deepEqual(hud.elites, []);
  assert.equal(hud.midboss, null);
  assert.equal(hud.bossDue, 540);
  assert.equal(hud.nightProgress, 0);
  // v0.21: 중간 보스 표식은 둘(종류는 midboss 칸), 우두머리 셋, 보스 9:00
  assert.deepEqual(hud.marks.map(m => [m.kind, m.at]), [['wave', 60], ['elite', 90], ['wave', 135], ['midboss', 170], ['wave', 310], ['elite', 340], ['midboss', 400], ['wave', 470], ['elite', 500], ['boss', 540]]);
  assert.deepEqual(hud.marks.filter(m => m.kind === 'midboss').map(m => m.midboss), ['kingBurr', 'queenSpider']);
  assert.deepEqual(hud.act, { n: 1, name: '1막', t: 0 });
  assert.equal(hud.actBreak, null);
  const summary = runSummary(state);
  for (const key of ['midbossAt', 'midbossDefeatedAt']) assert.equal(summary[key], null, key);
  for (const key of ['elites', 'stolen', 'gnawersKilled']) assert.equal(summary[key], 0, key);
  assert.equal(summary.act, 1);
  assert.deepEqual(summary.midbosses, []);
  assert.equal(BEACON.hp, 30);
});

// ── 봇(최소): 등대 지키기 ──

test('봇: 빛갉이가 붙어 갉고 등대 불빛이 80% 아래면 모든 캐릭터 봇이 등대로 간다(아니면 하던 일)', () => {
  for (const [experiment, strategy] of [[null, 'balanced'], ['weaver', 'threadLoop'], ['builder', 'builder']]) {
    const state = calmNight({ experiment });
    placePlayer(state, LH.x + 380, LH.y + 300);
    const bot = createBot(STRATEGIES[strategy]);
    const gnawer = spawnEnemy(state, 'gnawer', LH.x - 50, LH.y);
    run(state, 0.1);
    assert.equal(gnawer.state, 'gnaw');
    state.lighthouse.hp = state.lighthouse.maxHp * 0.9;
    const calm = bot.input(state);
    assert.ok(!bot.memory.guarding, `${strategy}: 불빛이 넉넉하면 지키러 가지 않는다`);
    state.lighthouse.hp = state.lighthouse.maxHp * 0.5;
    const guard = bot.input(state);
    const to = { x: LH.x - state.player.x, y: LH.y - state.player.y };
    const d = Math.hypot(to.x, to.y);
    assert.ok((guard.x * to.x + guard.y * to.y) / d > 0.8, `${strategy}: 등대 쪽으로 (${guard.x.toFixed(2)}, ${guard.y.toFixed(2)})`);
    assert.ok(calm, 'calm input');
  }
});
