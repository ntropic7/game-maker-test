// v0.23 「친절한 밤」 처음 보는 것 감지기(UI 팀, src/core/meet.js): 판에서 처음 만난 것마다 사건 meet { key, x, y, ref, id, r }을 판당 한 번 낸다.
// 시뮬레이션은 바꾸지 않는다(같은 시드 · 사건이 있든 없든 같은 결과), 첫 판은 안내 단계를 따른다, 카드 표(ui/meetCards.js)와 열쇠가 맞는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, stepNight, drainEvents, chooseCard, runSummary, STEP } from '../../src/core/sim.js';
import { claimChest } from '../../src/core/pickups.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { MEET_KEYS, MEET_BOSS_KEYS, MEET_VIEW, meetScan, meetTarget, meetAllowed, meetEnemyKey, updateMeet } from '../../src/core/meet.js';
import { UI_MEET_CARDS, UI_MEET_POPUP, uiMeetCard, uiMeetLit, uiMeetRead, uiMeetWrite } from '../../src/ui/meetCards.js';
import { night, clearWorld, giveLine, run } from './helpers.js';

const meets = events => events.filter(e => e.type === 'meet');
const keysOf = events => meets(events).map(e => e.key);
function quiet(options = {}) {
  const state = night(options);
  clearWorld(state);
  state.lanterns.length = 0;
  state.director.quiet = true;
  return state;
}

test('적이 피오 화면 상자 안에 처음 들어오면 그 열쇠로 한 번(판당) · 상자 밖이면 없다', () => {
  const state = quiet();
  const P = state.player;
  const far = spawnEnemy(state, 'lump', P.x + MEET_VIEW.halfW + 120, P.y, { speed: 0 });
  far.speed = 0;
  let events = run(state, 0.5);
  assert.deepEqual(keysOf(events).filter(k => k === 'lump'), [], '상자 밖은 아직');
  far.x = P.x + 40;
  far.y = P.y - 30;
  events = run(state, 0.5);
  const lump = meets(events).find(e => e.key === 'lump');
  assert.ok(lump, '상자 안에 들면 meet lump');
  assert.deepEqual([lump.ref, lump.id], ['enemy', far.id]);
  assert.ok(Number.isFinite(lump.x) && Number.isFinite(lump.y) && lump.r > 0);
  const again = spawnEnemy(state, 'lump', P.x - 30, P.y + 20, { speed: 0 });
  assert.ok(again);
  assert.deepEqual(keysOf(run(state, 1)).filter(k => k === 'lump'), [], '같은 판에서 두 번은 없다');
});

test('열쇠: 우두머리는 elite, 중간 보스는 그 kind(화면 밖이어도 바로), 애벌레는 썩은 사과 카드', () => {
  assert.equal(meetEnemyKey({ kind: 'moth', elite: true }), 'elite');
  assert.equal(meetEnemyKey({ kind: 'kingBurr', midboss: true }), 'kingBurr');
  assert.equal(meetEnemyKey({ kind: 'queenSpider', midboss: true }), 'queenSpider');
  assert.equal(meetEnemyKey({ kind: 'worm' }), 'apple');
  assert.equal(meetEnemyKey({ kind: 'spiderling' }), null, '새끼 거미는 왕거미 카드가 맡는다');
  const state = quiet();
  state.enemies.push({ id: 777, kind: 'kingBurr', midboss: true, dead: false, x: state.player.x + 900, y: state.player.y, radius: 36 });
  const found = meetScan(state).find(item => item.key === 'kingBurr');
  assert.deepEqual(found && [found.ref, found.id], ['enemy', 777], '보스는 화면 밖이어도');
});

test('규칙 · 물건: 등대에 맡기기(첫 맡기기 직전, 줄 + 등대 참 + 가까이) · 빛 머금기 · 금빛 · 물결 · 시험 칸 · 구조 목표', () => {
  const state = quiet();
  const LH = state.lighthouse;
  state.line.length = 0;
  state.player.x = LH.x;
  state.player.y = LH.y + LH.radius + 300;
  assert.ok(!meetScan(state).some(item => item.key === 'bank'), '줄이 없으면 없다');
  giveLine(state, 2);
  assert.ok(!meetScan(state).some(item => item.key === 'bank'), '아직 멀다');
  state.player.y = LH.y + LH.radius + 100;
  const bank = meetScan(state).find(item => item.key === 'bank');
  assert.deepEqual(bank && [bank.ref, bank.x, bank.y], ['lighthouse', LH.x, LH.y], '등대를 가리킨다');
  LH.charge = 0.5;
  assert.ok(!meetScan(state).some(item => item.key === 'bank'), '등대가 차는 중이면 없다');
  LH.charge = 1;
  state.stats.banks = 1;
  assert.ok(!meetScan(state).some(item => item.key === 'bank'), '이미 맡겼으면 없다');
  state.t = 1; // 구조 목표 카드는 보통 판이 열리고 0.5초 뒤부터
  state.infusion = { until: state.t + 5, dur: 5, gold: false };
  state.stats.golds = 1;
  state.wave.warningAt = state.t;
  state.trial = { weapon: 'orbit' };
  const keys = meetScan(state).map(item => item.key);
  for (const key of ['infuse', 'gold', 'wave', 'trial', 'goal']) assert.ok(keys.includes(key), key);
  assert.equal(meetScan(state).find(item => item.key === 'goal').ref, 'dom', '구조 목표는 위쪽 구조 칩(화면 층이 찾는다)');
});

test('첫 판은 안내 단계를 따른다: 움직이기 동안은 없고 → 나방 → 길 잃은 사람 → 등대로(맡기기) → 그 밖은 첫 맡기기 뒤', () => {
  const state = startNight({ seed: 5, firstNight: true });
  assert.equal(state.tutorial.step, 'move');
  for (const key of ['moth', 'lost', 'bank', 'goal', 'biter', 'lantern']) assert.equal(meetAllowed(state, key), false, `move: ${key}`);
  state.tutorial.step = 'moths';
  assert.deepEqual(['moth', 'lost', 'bank'].map(key => meetAllowed(state, key)), [true, false, false]);
  state.tutorial.step = 'bori';
  assert.deepEqual(['lost', 'bank'].map(key => meetAllowed(state, key)), [true, false]);
  state.tutorial.step = 'toLighthouse';
  assert.deepEqual(['bank', 'biter', 'goal'].map(key => meetAllowed(state, key)), [true, false, false]);
  state.tutorial.step = 'bank';
  state.stats.banks = 1;
  assert.deepEqual(['biter', 'goal', 'lantern'].map(key => meetAllowed(state, key)), [true, true, true]);
  // 실제 첫 판: 손을 대지 않으면 6초 뒤 나방 단계 → 나방 카드가 먼저 나온다(보리는 시작부터 앞에 있어도 보리 단계 전에는 없다)
  const fresh = startNight({ seed: 5, firstNight: true });
  const events = run(fresh, 12);
  const keys = keysOf(events);
  assert.ok(keys.includes('moth'), keys.join(','));
  assert.ok(!keys.includes('lost') || keys.indexOf('moth') < keys.indexOf('lost'), `나방 먼저 ${keys.join(',')}`);
  assert.ok(!keys.includes('bank'), '등대로 단계 전에는 맡기기 카드가 없다');
});

test('누리 · 장수풍뎅이 · 성난 보스 · 사건(장날) · 둥지', () => {
  const state = quiet();
  state.boss = { id: 55, type: 'beetle', state: 'walk', x: 100, y: 100, radius: 40 };
  state.nuri = { id: 91, x: state.player.x, y: state.player.y + 20, status: 'line', named: 'nuri' };
  state.line.push(state.nuri);
  const owner = { id: 66, kind: 'kingBurr', midboss: true, dead: false, x: 300, y: 300, radius: 36 };
  state.enemies.push(owner);
  state.actBoss = { act: 1, kind: 'kingBurr', id: 66, enraged: true };
  state.director.actBossRef = owner;
  state.event = { id: 'market', stage: 'active', x: 700, y: 400, r: 90 };
  state.lost.push({ id: 92, x: state.player.x + 20, y: state.player.y, status: 'lost', nest: { t: 0, life: 25 } });
  const scan = meetScan(state);
  const by = key => scan.find(item => item.key === key);
  assert.deepEqual([by('beetle').ref, by('nuri').id, by('enrage').id, by('market').ref, by('nest').id], ['boss', 91, 66, 'event', 92]);
  assert.ok(MEET_BOSS_KEYS.includes('enrage') && MEET_BOSS_KEYS.includes('beetle'));
});

test('meetTarget: 멈춘 화면에서 지금 자리(사라졌으면 같은 열쇠의 화면 안 것, 없으면 null) · 등대 · 피오 · 사건 자리', () => {
  const state = quiet();
  const P = state.player;
  const a = spawnEnemy(state, 'burr', P.x + 30, P.y, { speed: 0 });
  const b = spawnEnemy(state, 'burr', P.x - 50, P.y + 10, { speed: 0 });
  const ev = { key: 'burr', ref: 'enemy', id: a.id, x: a.x, y: a.y };
  assert.deepEqual([meetTarget(state, ev).x, meetTarget(state, ev).y], [a.x, a.y]);
  a.dead = true;
  assert.deepEqual([meetTarget(state, ev).x, meetTarget(state, ev).y], [b.x, b.y], '같은 열쇠의 다른 적');
  b.x = P.x + 2000;
  assert.equal(meetTarget(state, ev), null, '화면 안에 없으면 null(화면 층이 기다린다)');
  assert.deepEqual(meetTarget(state, { key: 'bank', ref: 'lighthouse' }), { x: state.lighthouse.x, y: state.lighthouse.y, r: state.lighthouse.radius });
  assert.deepEqual([meetTarget(state, { key: 'infuse', ref: 'player' }).x, meetTarget(state, { key: 'goal', ref: 'dom' }).y], [P.x, P.y]);
  assert.deepEqual(meetTarget(state, { key: 'market', ref: 'event', x: 10, y: 20, r: 90 }), { x: 10, y: 20, r: 90 });
  // 길 잃은 사람이 줄에 섰으면 그 사람(줄에서), 아무도 없으면 줄 끝 사람(보통 판은 보리와 한 명이 줄에 서서 시작한다)
  giveLine(state, 2);
  const joined = state.line.find(item => item.id === 9000);
  assert.deepEqual([meetTarget(state, { key: 'lost', ref: 'lost', id: 9000 }).x, meetTarget(state, { key: 'lost', ref: 'lost', id: 9000 }).y], [joined.x, joined.y]);
  assert.equal(meetTarget(state, { key: 'lost', ref: 'lost', id: 99999 }).y, state.line.at(-1).y, '줄 끝 사람');
  state.line.length = 0;
  assert.equal(meetTarget(state, { key: 'lost', ref: 'lost', id: 99999 }), null, '아무도 없으면 null');
});

test('결정론: 같은 시드 봇 판은 같고, 처음 보는 것 사건이 있든 없든(이미 다 만난 판) 판 결과가 같다', () => {
  const play = (preset) => {
    const state = startNight({ seed: 31, firstNight: false, event: 'market', slot80: 'dodam' });
    if (preset) state.meet = { done: Object.fromEntries(MEET_KEYS.map(key => [key, true])), nextAt: 0 };
    const bot = createBot(STRATEGIES.balanced);
    let count = 0;
    for (let i = 0; i < 60 * 150 && state.phase !== 'ended'; i++) {
      if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
      else if (state.phase === 'chest') claimChest(state);
      stepNight(state, STEP, bot.input(state));
      count += drainEvents(state).filter(e => e.type === 'meet').length;
    }
    const s = runSummary(state);
    return { count, sim: JSON.stringify({ t: state.t, x: state.player.x, y: state.player.y, kills: s.kills, banked: s.banked, level: s.level, hearts: state.player.hearts, cards: s.cards }) };
  };
  const a = play(false);
  const b = play(false);
  const c = play(true);
  assert.deepEqual(a, b, '같은 시드 같은 결과');
  assert.ok(a.count >= 5, `사건 ${a.count}개`);
  assert.equal(c.count, 0, '이미 다 만난 판은 사건이 없다');
  assert.equal(c.sim, a.sim, '사건은 판 결과를 바꾸지 않는다');
});

test('카드 표(ui/meetCards.js): 감지기 열쇠마다 카드가 있고, 글은 짧고(두 줄 안) 꾸밈 기호가 없다 · 저장은 따로 둔 열쇠', () => {
  for (const key of MEET_KEYS) {
    const card = uiMeetCard(key);
    assert.ok(card, `${key} 카드`); // v0.24: 멈춤 카드(popup)는 특수몹만, 나머지는 도감 칸(test/core/v024-view.test.js)
    assert.ok(card.what, `${key}: 무엇인가`); // v0.28: 둘째 줄(how)은 알아야 할 것이 더 있을 때만
    for (const line of [card.what, card.how]) {
      assert.ok(line.length <= 40, `${key}: "${line}" ${line.length}자`); // 폭 320에서도 두 줄 안(화면 검사가 다시 본다)
      assert.match(line || '없습니다.', /(니다|세요)\.$/u, `${key}: 설명은 "~합니다", 시키는 말은 "~하세요" ${line}`); // v0.30
      assert.doesNotMatch(line, /[!?~♥★→✓]|\p{Extended_Pictographic}/u, `${key}: 꾸밈 기호 ${line}`);
    }
  }
  for (const key of UI_MEET_POPUP) assert.ok(MEET_KEYS.includes(key) && UI_MEET_CARDS[key], `${key}: 감지기 열쇠 · 카드`);
  assert.equal(uiMeetLit('gold', { records: { goldReturns: 2 } }, {}), true);
  assert.equal(uiMeetLit('owl', { runs: 9 }, {}), false);
  assert.equal(uiMeetLit('owl', {}, { owl: true }), true);
  const mem = new Map();
  const store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  assert.deepEqual(uiMeetRead(store), { on: true, seen: {} }, '처음은 켜짐 · 본 것 없음');
  uiMeetWrite(store, { on: false, seen: { moth: true, 없는열쇠: true } });
  assert.deepEqual(uiMeetRead(store), { on: false, seen: { moth: true } });
  assert.deepEqual(uiMeetRead({ getItem: () => '{깨짐' }), { on: true, seen: {} });
  assert.equal(uiMeetWrite({ setItem: () => { throw new Error('blocked'); } }, { on: true, seen: {} }), false, '저장이 막혀도 멈추지 않는다');
});

test('updateMeet: 판이 playing일 때만 · 0.2초마다만 훑는다', () => {
  const state = quiet();
  const P = state.player;
  spawnEnemy(state, 'gnawer', P.x + 10, P.y + 10, { speed: 0 });
  state.phase = 'cards';
  updateMeet(state);
  assert.deepEqual(keysOf(drainEvents(state)), []);
  state.phase = 'playing';
  updateMeet(state);
  assert.ok(keysOf(drainEvents(state)).includes('gnawer'));
  spawnEnemy(state, 'burr', P.x - 10, P.y + 10, { speed: 0 });
  updateMeet(state);
  assert.deepEqual(keysOf(drainEvents(state)), [], '0.2초 안에는 다시 훑지 않는다');
  state.t += 0.25;
  updateMeet(state);
  assert.ok(keysOf(drainEvents(state)).includes('burr'));
});
