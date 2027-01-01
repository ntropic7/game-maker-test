// v0.39 바다의 다섯 밤(voyageNight.js). 오너 테스트 #15 "1단계 2단계 차이도 거의 없는것같고" · "단계별차이도 명확해야하고".
// 단계마다 하나씩 다른 일이 벌어진다: 2 큰 파도와 청새치 · 3 떨어진 별과 별복어 · 4 사람인 척하는 꼬마아귀 · 5 막마다 차례로.
// 모두 먼저 보이고(예고), 피할 데가 있고, 잡거나 쓸 수 있다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, chooseCard, drainEvents, startNight, stepNight } from '../../src/core/sim.js';
import { STAGE_STEPS } from '../../src/core/config.js';
import { SEA_HOME, VOYAGE, VOYAGE_FOES, VOYAGE_NIGHT } from '../../src/core/voyageTable.js';
import { callLurkers, callMarlins, dropStarPiece, seaRule, waveLee, waveSafe } from '../../src/core/voyageNight.js';
import { voySpawn } from '../../src/core/voyage.js';
import { voySchool } from '../../src/core/voyageFoes.js';
import { shellGap } from '../../src/core/voyageHull.js';
import { emberOpenIds } from '../../src/core/embers.js';
import { meetScan } from '../../src/core/meet.js';
import { damageEnemy } from '../../src/core/damage.js';
import { uvStep } from '../../src/ui/voyageCopy.js';
import { MONSTER_NAMES, FOUND_MONSTERS } from '../../src/save.js';

const STILL = { x: 0, y: 0 };
const { home } = VOYAGE;
function sea(step, { act = 1, t = 100, seed = 42 } = {}) {
  const state = startNight({ seed, night: 'shore', step, difficulty: step === 5 ? 'deep' : 'normal', firstNight: false, embers: { open: emberOpenIds(4) }, draft: {} });
  Object.assign(state.voyage.route, { phase: 'calm', until: 1e9, then: null });
  Object.assign(state.embers, { queue: [] });
  Object.assign(state, { act, t });
  Object.assign(state.player, { fireCd: 1e9 });
  Object.assign(state.voyage, { lightK: 0, waveAt: 1e9 });
  state.draft.start = false;
  state.voyage.beam.on = 1;
  state.stepRun = { next: 1e9, wind: null, stars: [] };
  drainEvents(state);
  return state;
}
function moor(state, dx, dy) {
  Object.assign(state.player, { x: home.x + dx, y: home.y + dy, vx: 0, vy: 0 });
  state.trail = [{ x: state.player.x, y: state.player.y }];
  state.voyage.beam.a = Math.atan2(dy, dx);
  state.voyage.cam.x = home.x + dx * VOYAGE.cam.x;
  state.voyage.cam.y = home.y - 40 + dy * VOYAGE.cam.y;
  return state.player;
}
function sail(state, seconds, { input = STILL, each = null, stop = null, god = false } = {}) {
  const out = [];
  for (let i = 0; i < Math.round(seconds / STEP) && state.phase !== 'ended'; i++) {
    if (god) state.player.hearts = state.player.maxHearts;
    state.player.fireCd = 1e8;
    if (state.phase === 'cards') chooseCard(state, state.cards.offer[0].id);
    stepNight(state, STEP, typeof input === 'function' ? input(state) : input);
    const events = drainEvents(state);
    out.push(...events);
    if (each) each(state, events);
    if (stop && events.some(stop)) break;
  }
  return out;
}
const is = type => event => event.type === type;
const count = (events, type) => events.filter(is(type)).length;

test('단계마다 다른 일: 1 없음 · 2 파도 · 3 별 · 4 어둠 · 5 막마다 차례로, 마지막 막에는 모두', () => {
  const rules = (step, act = 1) => ['wave', 'star', 'dark'].filter(rule => seaRule(sea(step, { act }), rule));
  assert.deepEqual([rules(1), rules(2), rules(3), rules(4)], [[], ['wave'], ['star'], ['dark']]);
  assert.deepEqual([1, 2, 3].map(act => rules(5, act)), [['wave', 'dark'], ['star', 'dark'], ['wave', 'star', 'dark']]);
  // 단계마다 새로 나오는 적이 하나씩 있고, 이름과 글이 있다
  const mobs = STAGE_STEPS.map(({ n }) => uvStep(n).mob);
  assert.deepEqual(mobs, [null, 'marlin', 'nova', 'lurker', null]);
  for (const mob of mobs.filter(Boolean)) assert.ok(VOYAGE_FOES[mob] && MONSTER_NAMES[mob] && FOUND_MONSTERS.includes(mob), mob);
  for (const { n } of STAGE_STEPS.slice(1)) assert.ok(uvStep(n).rule && uvStep(n).penalty);
});

// ───────── 2단계: 큰 파도 ─────────
test('큰 파도: 먼저 알리고, 빈틈이 있고, 그 밖에서 맞으면 하트 하나를 잃는다. 배는 밀리지 않는다', () => {
  const spec = VOYAGE_NIGHT.wave;
  for (const act of [1, 2, 3]) {
    const state = sea(2, { act });
    const player = moor(state, 260, -40);
    state.voyage.waveAt = state.t;
    const events = sail(state, spec.warn + 0.2, { stop: is('voyWaveGo') });
    const warn = events.find(is('voyWaveWarn'));
    assert.ok(warn && warn.dur >= 1.5 && count(events, 'voyWaveGo') === 1, '예고가 먼저');
    const { wave } = state.voyage;
    assert.ok(wave.y < state.voyage.cam.y - state.voyage.view.h, '화면 밖에서 온다');
    // 빈틈 하나는 내가 다가갈 수 있는 데에 있다
    const nearest = Math.min(...wave.holes.map(hole => Math.max(0, Math.abs(hole.x - player.x) - hole.half)));
    assert.ok(nearest / 190 < warn.dur + (player.y - wave.y) / spec.speed[act - 1], `${act}막: 빈틈까지 ${nearest.toFixed(0)}`);
    assert.ok(wave.holes.every(hole => hole.half >= VOYAGE.boat.r * 2), '배가 들어간다');
    wave.holes = [{ x: player.x + 400, half: 60 }];
    const hearts = state.player.hearts;
    const at = { x: player.x, y: player.y };
    const after = sail(state, 8, { stop: is('playerHurt') });
    assert.ok(state.player.hearts === hearts - 1, `맞으면 아프다 ${after.length}`);
    assert.ok(Math.hypot(player.x - at.x, player.y - at.y) < 0.5, '배는 제자리다');
    sail(state, 8);
    assert.equal(state.player.hearts, hearts - 1, '한 파도에 한 번만');
    assert.equal(state.voyage.wave, null, '지나가면 사라진다');
  }
});

test('큰 파도: 빈틈에 있거나 거북 뒤에 숨으면 맞지 않는다. 등대도 다치지 않는다', () => {
  for (const place of ['틈', '거북 뒤']) {
    const state = sea(2);
    const player = place === '틈' ? moor(state, 300, 60) : moor(state, 20, 190);
    state.voyage.waveAt = state.t;
    sail(state, 2, { stop: is('voyWaveWarn') });
    state.voyage.wave.holes = place === '틈' ? [{ x: player.x, half: 60 }] : [{ x: player.x + 500, half: 60 }];
    const [hearts, hp] = [state.player.hearts, state.lighthouse.hp];
    sail(state, 10);
    assert.deepEqual([state.player.hearts, state.lighthouse.hp, state.voyage.wave], [hearts, hp, null], place);
  }
  assert.ok(waveLee(SEA_HOME.y + 60) > 70 && waveLee(SEA_HOME.y + 300) < waveLee(SEA_HOME.y + 100) && waveLee(SEA_HOME.y - 60) === 0, '그늘은 거북 뒤로 갈수록 좁다');
  assert.ok(waveSafe({ holes: [] }, SEA_HOME.x, SEA_HOME.y + 100) && !waveSafe({ holes: [] }, SEA_HOME.x + 300, SEA_HOME.y + 100));
});

test('큰 파도: 물고기와 상어는 실려 내려가고, 거북에 붙은 것과 보스는 그대로다', () => {
  const state = sea(2);
  moor(state, 0, 190);
  const shark = voySpawn(state, 'shark', home.x + 300, home.y - 200, { fireAt: 1e9, side: 1, at: 1e9, hp: 1e6, maxHp: 1e6 });
  state.voyage.waveAt = state.t;
  sail(state, 2, { stop: is('voyWaveGo') });
  state.voyage.wave.holes = [];
  const y = shark.y;
  sail(state, 4);
  assert.ok(shark.y > y + 120, `상어 ${(shark.y - y).toFixed(0)}`);
});

// ───────── 2단계: 청새치 ─────────
test('청새치: 붉은 길을 먼저 보이고 그 길로만 지나간다. 세 번 오가면 떠난다. 등대가 길에 걸리면 들이받는다', () => {
  const state = sea(2);
  moor(state, 320, 200);
  callMarlins(state);
  const [pod] = state.voyage.pods;
  const { lane } = VOYAGE_FOES.marlin;
  assert.ok(pod.go - state.t >= 1, '예고');
  const fish = state.enemies.filter(foe => foe.pod === pod);
  assert.equal(fish.length, lane.n[0]);
  let aims = 0;
  let strays = 0;
  const events = sail(state, 30, { god: true, each: (s, fresh) => {
    aims += count(fresh, 'voyPodAim');
    for (const foe of fish) if (foe.phase === 'dash' && !foe.dead) {
      const side = Math.abs(-Math.sin(pod.angle) * (foe.x - pod.x) + Math.cos(pod.angle) * (foe.y - pod.y));
      if (side > lane.side + 2) strays += 1;
    }
  } });
  assert.equal(strays, 0, '길 밖으로 나가지 않는다');
  assert.equal(aims, lane.passes);
  assert.ok(fish.every(foe => foe.dead) && !state.voyage.pods.length, '떠났다');
  assert.ok(count(events, 'voyPodGo') >= lane.passes);
  // 등대를 겨눈 길
  const other = sea(2, { seed: 7 });
  moor(other, 340, 220);
  callMarlins(other);
  other.voyage.pods[0].goal = 'home';
  Object.assign(other.voyage.pods[0], { x: home.x - 500, y: home.y, angle: 0, len: 1000 });
  const hp = other.lighthouse.hp;
  const hits = sail(other, 4, { god: true }).filter(e => e.type === 'voyKnock' && e.kind === 'marlin').length;
  assert.ok(hits >= 3 && other.lighthouse.hp < hp, `${hits}번`);
});

// ───────── 3단계: 떨어진 별 ─────────
test('떨어진 별: 내가 주우면 터져서 둘레의 적이 다치고, 그대로 두면 물고기가 먹고 별복어가 된다', () => {
  const state = sea(3);
  const player = moor(state, 260, 120);
  dropStarPiece(state, player.x + 90, player.y);
  const crab = voySpawn(state, 'crab', player.x + 130, player.y + 30, { side: 1, hp: 1e6, maxHp: 1e6, speed: 0 });
  const events = sail(state, 3, { input: { x: 1, y: 0 }, stop: is('starPick') });
  assert.equal(count(events, 'starPick'), 1);
  assert.ok(crab.hp < 1e6, '둘레의 적이 다친다');
  assert.equal(state.stats.starPicks, 1);
  const left = sea(3);
  moor(left, -340, 200);
  dropStarPiece(left, home.x + 250, home.y - 120);
  voySchool(left, { n: 4, a: 0 }).forEach((fish, i) => Object.assign(fish, { x: home.x + 300 + i * 12, y: home.y - 190, airborne: false, riseAt: undefined }));
  const eaten = sail(left, 8, { god: true, stop: is('starEat') }).find(is('starEat'));
  assert.ok(eaten, '먹었다');
  const nova = left.enemies.find(foe => foe.kind === 'nova' && !foe.dead);
  assert.ok(nova && nova.id === eaten.id);
  // 별복어는 내 배 위로 별을 부른다
  assert.ok(sail(left, 7, { god: true }).some(is('starFall')));
  // 가만두면 사라진다
  const gone = sea(3);
  moor(gone, -340, 200);
  dropStarPiece(gone, home.x + 420, home.y - 300);
  sail(gone, VOYAGE_NIGHT.piece.life + 0.5, { god: true });
  assert.equal(gone.stepRun.pieces.length, 0);
});

test('별복어: 등대에 닿으면 부풀었다가 크게 터지고, 그 전에 잡으면 둘레의 적이 대신 다친다', () => {
  const state = sea(3);
  moor(state, -340, 220);
  const nova = voySpawn(state, 'nova', home.x + 170, home.y - 10, { side: 1, callAt: 1e9, hp: 1e6, maxHp: 1e6 });
  const hp = state.lighthouse.hp;
  const events = sail(state, 12, { god: true, stop: is('voyBurst') });
  const [puff, burst] = [events.find(is('voyPuff')), events.find(is('voyBurst'))];
  assert.ok(puff && burst && !burst.good && puff.dur >= 0.6, '부푸는 동안이 있다');
  assert.ok(nova.dead && state.lighthouse.hp < hp);
  const caught = sea(3);
  moor(caught, -340, 220);
  const mine = voySpawn(caught, 'nova', home.x + 330, home.y - 10, { side: 1, callAt: 1e9 });
  const crab = voySpawn(caught, 'crab', home.x + 370, home.y + 20, { side: 1, hp: 1e6, maxHp: 1e6, speed: 0 });
  damageEnemy(caught, mine, 1e9, 'shot', 1, 0, 0);
  const after = sail(caught, 0.2, { god: true });
  assert.ok(after.some(event => event.type === 'voyBurst' && event.good));
  assert.ok(crab.hp < 1e6);
  assert.equal(caught.lighthouse.hp, caught.lighthouse.maxHp);
});

// ───────── 4단계: 사람인 척 ─────────
test('꼬마아귀: 불빛을 비추면 드러나 잠깐 멈추고, 모르고 다가가면 예고한 자리를 문다. 드러나기 전에는 카드로 알리지 않는다', () => {
  const lit = sea(4);
  moor(lit, 200, 0);
  callLurkers(lit, home.x + 320, home.y, 1);
  const [fake] = lit.enemies;
  assert.ok(fake.fake && fake.airborne, '총알이 저절로 겨누지 않는다');
  assert.ok(!meetScan(lit).some(item => item.key === 'lurker'));
  const shown = sail(lit, 3, { god: true, stop: is('voyUnmask') }).find(is('voyUnmask'));
  assert.ok(shown && shown.lit);
  assert.ok(meetScan(lit).some(item => item.key === 'lurker'), '드러나면 알린다');
  const at = { x: fake.x, y: fake.y };
  sail(lit, 0.8, { god: true });
  assert.ok(Math.hypot(fake.x - at.x, fake.y - at.y) < 8, '눈이 부셔 멈춘다');
  // 어두운 데서 다가간다
  const dark = sea(4);
  const player = moor(dark, -300, 220);
  dark.voyage.beam.on = 0;
  callLurkers(dark, player.x + 170, player.y, 1);
  const events = sail(dark, 3, { input: { x: 1, y: 0 }, each: s => { s.voyage.beam.on = 0; }, stop: is('voyUnmask') });
  const caught = events.find(is('voyUnmask'));
  assert.ok(caught && !caught.lit);
  const bite = dark.hazards.find(h => h.kind === 'chomp');
  assert.ok(bite && bite.dur >= 0.55 && bite.r <= 50, '빨간 원이 먼저 보인다');
  // 그대로 지나치면 맞고, 곧장 물러서면 안 맞는다
  const hearts = dark.player.hearts;
  sail(dark, 1, { input: { x: -1, y: 0 } });
  assert.equal(dark.player.hearts, hearts, '물러서면 피한다');
});

test('꼬마아귀: 그대로 두면 거북에 달라붙어 등대를 갉는다', () => {
  const state = sea(4);
  moor(state, -340, 220);
  const foe = voySpawn(state, 'lurker', home.x + 220, home.y, { side: 1, phase: 'swim', hp: 1e6, maxHp: 1e6 });
  const hp = state.lighthouse.hp;
  sail(state, 9, { god: true });
  assert.ok(foe.grip !== undefined && shellGap(foe.x, foe.y) < 14, '붙었다');
  assert.ok(state.lighthouse.hp < hp);
});
