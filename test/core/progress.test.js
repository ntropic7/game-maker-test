// v0.12 판 사이 기억(save.js): v0.11 프로필 호환·소급 점등 없음, 팁 1회, 도감·목적지, "오늘 밤의 장면", "다음에 열 것", 새벽 끝 예고.
// 근거: docs/design/afterlight-v012-golden-return.md §8·§10, docs/design/afterlight-v012-engine.md §5.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, stepNight, drainEvents, chooseCard, runSummary, STEP } from '../../src/core/sim.js';
import { applyRun, defaultProfile, normalizeProfile, loadProfile, saveProfile, planNight, SAVE_KEY, DESTINATION, NIGHT_HOLD } from '../../src/save.js';
import { CODEX_GOLD, MISSION } from '../../src/core/config.js';
import { LH, quietNight, placePlayer, addVillager, addLine, first, run } from './helpers12.js';

// v0.11 저장 형태(v0.12 가산 필드 없음). docs/qa/afterlight-v011-owner-test-1.md의 오너 프로필과 같은 모양.
const V011 = Object.freeze({
  version: 1,
  runs: 1,
  clears: 1,
  tutorialDone: true,
  totalRescued: 38,
  windows: 6,
  met: { bori: true, dodam: true, rang: true, nuri: true },
  records: { fastestDawn: 301, maxLine: 10, maxBurstKills: 31 },
  settings: { music: true, sfx: false, shake: true },
  history: [{ at: 1764400000000, result: 'dawn', time: 301, banked: 38, maxLine: 10, maxBurstKills: 31, answers: { q1: 'yes', q2: 'no', q3: 'no' } }],
});

function summaryOf(extra = {}) {
  return { result: 'dawn', time: 280, banked: 20, maxLine: 8, maxBurstKills: 20, named: [], golds: 0, dazzling: 0, maxK: 0, goldLog: [], evolved: [], goldGifts: [], wicks: 0, event: null, tipsNew: [], deathCause: null, ...extra };
}

test('v0.11 프로필: 새 필드는 기본값으로 채우고 기존 필드는 그대로, 금빛·사건은 소급 점등하지 않는다', () => {
  const store = { getItem: key => (key === SAVE_KEY ? JSON.stringify(V011) : null) };
  const profile = loadProfile(store);
  assert.deepEqual(profile.gold, Object.fromEntries(CODEX_GOLD.map(id => [id, false])));
  assert.deepEqual(profile.events, { market: false, grandkids: false, fogBridge: false }); // v0.13: 나루 사건 칸
  assert.equal(profile.lastEvent, null);
  assert.deepEqual(profile.tips, {});
  assert.equal(profile.records.goldReturns, 0);
  assert.equal(profile.records.maxK, 0);
  assert.deepEqual(
    { runs: profile.runs, clears: profile.clears, tutorialDone: profile.tutorialDone, totalRescued: profile.totalRescued, windows: profile.windows, met: profile.met, fastestDawn: profile.records.fastestDawn, maxLine: profile.records.maxLine, maxBurstKills: profile.records.maxBurstKills, sfx: profile.settings.sfx, history: profile.history },
    { runs: 1, clears: 1, tutorialDone: true, totalRescued: 38, windows: 6, met: { ...V011.met, neoul: false, moru: false }, fastestDawn: 301, maxLine: 10, maxBurstKills: 31, sfx: false, history: V011.history }, // v0.13: 너울 칸 · v0.21: 대장장이 모루 칸
  );
  // 오너의 첫 v0.12 판은 장날
  assert.deepEqual(planNight(profile), { firstNight: false, event: 'market', slot80: 'dodam' });
  // 금빛 없이 끝난 판을 반영해도 도감은 그대로 어둡다(만난 주민·기록으로 소급하지 않음)
  const result = applyRun(profile, summaryOf({ named: ['bori', 'dodam', 'rang', 'nuri'] }));
  assert.equal(result.codex.goldLit, 0);
  assert.ok(result.codex.gold.every(item => !item.lit && !item.new));
  assert.equal(result.destination.open, false);
  // localStorage가 막혀도 읽기·쓰기가 예외 없이 끝난다
  const blocked = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
  assert.deepEqual(loadProfile(blocked), defaultProfile());
  assert.equal(saveProfile(blocked, profile), false);
});

test('판 결과 반영: 고른 금빛 카드만 도감 점등(new 표시), 사건·lastEvent·금빛 기록(판 최다)·최대 K', () => {
  // v0.20: 1탄 새벽이면 바로 2탄이 열리므로, 열림을 둘째 판에서 보려고 첫 판은 새벽을 못 맞은 판으로 둔다
  const first1 = applyRun(defaultProfile(), summaryOf({ result: 'fallen', golds: 2, maxK: 31, evolved: ['split'], goldGifts: ['cannon'], wicks: 1, event: { id: 'market', success: true, golds: 1, bestK: 18 } }));
  const p1 = first1.profile;
  assert.deepEqual(Object.entries(p1.gold).filter(([, lit]) => lit).map(([id]) => id), ['split', 'cannon']);
  assert.deepEqual(first1.codex.gold.filter(item => item.new).map(item => item.id), ['split', 'cannon']);
  assert.equal(first1.codex.goldLit, 2);
  assert.equal(first1.codex.goldTotal, 7);
  assert.equal(p1.events.market, true);
  assert.equal(p1.lastEvent, 'market');
  assert.equal(first1.codex.eventsSeen, 1);
  assert.equal(p1.records.goldReturns, 2);
  assert.equal(p1.records.maxK, 31);
  assert.deepEqual(first1.records, { golds: 2, goldBest: 2, goldRecord: true, maxBurst: 20, maxK: 31 });
  assert.equal(p1.history.at(-1).golds, 2);
  assert.equal(p1.history.at(-1).event, 'market');
  const second = applyRun(p1, summaryOf({ golds: 1, maxK: 12, evolved: ['split', 'knot', 'echo'], goldGifts: ['bread'], event: { id: 'grandkids', success: false } }));
  assert.equal(second.records.goldRecord, false);
  assert.equal(second.profile.records.goldReturns, 2, '판 최다');
  assert.equal(second.profile.records.maxK, 31);
  assert.deepEqual(second.codex.gold.filter(item => item.new).map(item => item.id), ['knot', 'echo', 'bread']);
  assert.equal(second.codex.goldLit, 5);
  // v0.13: 도감 4칸으로 안개 나루가 열리면(열림 조건) 목적지 줄은 다음 장소(새벽 언덕, 잠김)를 가리켰다.
  // v0.21(Core-M): 안개 나루 보류(save.NIGHT_HOLD) — 조건을 채워도 열리지 않고, 목적지 줄은 보류(hold)로 "곧 떠날 수 있어요"를 띄우지 않는다.
  assert.deepEqual(second.destination, { ...DESTINATION, gold: 4, events: 2, open: false, hold: true });
  assert.equal(second.unlockedNow, null);
  assert.equal(second.faceCard.night, 'orchard');
  assert.notEqual(second.next.kind, 'destination');
});

// 검토 회의 P0-3: 금빛 규칙 팁은 금빛을 처음 볼 때까지 프로필당 최대 3번(판마다 1번) 뜬다. 금빛을 봤으면 더 뜨지 않는다.
test('금빛 규칙 팁: 판마다 1번, 프로필당 3번까지, 금빛을 본 프로필에는 뜨지 않는다', () => {
  // 1판: 금빛 규칙 팁이 뜨고 tipsNew에 남는다
  const approach = tipsSeen => {
    const state = quietNight({ tipsSeen });
    state.t = 100;
    placePlayer(state, LH.x, LH.y + 90 + 150);
    addLine(state, 6);
    const tips = [];
    run(state, 0.5, { x: 0, y: 0 }, e => { if (e.type === 'tip') tips.push(e); });
    return { state, tips };
  };
  const one = approach({});
  assert.deepEqual(one.tips.map(t => [t.key, t.text]), [['goldRule-6-12', '주민 6명과 적 12마리를 함께 데려가면 금빛 귀환!']]);
  const summary = runSummary(one.state);
  assert.deepEqual(summary.tipsNew, ['goldRule-6-12']);
  const { profile } = applyRun(defaultProfile(), summaryOf({ tipsNew: summary.tipsNew }));
  assert.deepEqual(profile.tips, { 'goldRule-6-12': true });
  // 2판·3판: 아직 금빛을 못 봤으면 다시 뜬다(키 #2, #3). 4판째에는 뜨지 않는다.
  const two = approach(profile.tips);
  assert.deepEqual(two.tips.map(t => t.key), ['goldRule-6-12#2']);
  const p2 = applyRun(profile, summaryOf({ tipsNew: runSummary(two.state).tipsNew })).profile;
  const three = approach(p2.tips);
  assert.deepEqual(three.tips.map(t => t.key), ['goldRule-6-12#3']);
  const p3 = applyRun(p2, summaryOf({ tipsNew: runSummary(three.state).tipsNew })).profile;
  assert.deepEqual(approach(p3.tips).tips, []);
  // 금빛을 본 프로필(goldSeen)에는 처음부터 뜨지 않는다
  const seen = quietNight({ goldSeen: true });
  seen.t = 100;
  placePlayer(seen, LH.x, LH.y + 90 + 150);
  addLine(seen, 6);
  assert.ok(!run(seen, 0.5).some(e => e.type === 'tip' && e.key));
  // 같은 판 안에서도 다시 다가올 때 반복하지 않는다
  placePlayer(one.state, LH.x, LH.y + 90 + 400);
  run(one.state, 0.3);
  placePlayer(one.state, LH.x, LH.y + 90 + 150);
  const again = run(one.state, 0.5).filter(e => e.type === 'tip');
  assert.deepEqual(again, []);
  // 정규화: 프로필 팁은 키→true로만 남고 40개까지
  const many = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`k${i}`, 'yes']));
  const normalized = normalizeProfile({ version: 1, tips: many });
  assert.equal(Object.keys(normalized.tips).length, 40);
  assert.ok(Object.values(normalized.tips).every(v => v === true));
});

test('"다음에 열 것"은 어떤 프로필 상태에서도 빈 줄이 아니다(사건 4 × 금빛 도감 128 × 만남 4 × 이번 판 사건 3 = 6144가지)', () => {
  const kinds = new Set();
  let count = 0;
  for (let ev = 0; ev < 4; ev++) {
    for (let mask = 0; mask < 128; mask++) {
      for (let met = 0; met < 4; met++) {
        for (const event of [null, 'market', 'grandkids']) {
          const profile = defaultProfile();
          profile.tutorialDone = true;
          profile.runs = (ev + mask + met) % 5;
          profile.events = { market: Boolean(ev & 1), grandkids: Boolean(ev & 2) };
          profile.lastEvent = ev === 3 ? (mask % 2 ? 'market' : 'grandkids') : null;
          CODEX_GOLD.forEach((id, i) => { profile.gold[id] = Boolean(mask & (1 << i)); });
          profile.met = { bori: true, dodam: Boolean(met & 1), rang: Boolean(met & 2), nuri: false };
          const result = applyRun(profile, summaryOf({ result: met % 2 ? 'dawn' : 'fallen', deathCause: 'moth', event: event ? { id: event, success: false } : null }));
          assert.equal(typeof result.next.text, 'string');
          assert.ok(result.next.text.trim().length > 0, JSON.stringify({ ev, mask, met, event }));
          assert.ok(result.next.kind && result.next.id, '종류와 id');
          kinds.add(result.next.kind);
          count++;
        }
      }
    }
  }
  assert.equal(count, 6144);
  assert.ok([...kinds].every(kind => ['event', 'gold', 'face', 'destination', 'record'].includes(kind)), [...kinds].join(','));
  // v0.21(Core-M): 목적지(안개 나루)가 보류(save.NIGHT_HOLD)라 목적지 줄은 나오지 않고 기록 줄이 그 자리를 맡는다
  assert.ok(kinds.has('event') && kinds.has('gold') && kinds.has('face') && kinds.has('record') && !kinds.has('destination'), [...kinds].join(','));
});

test('"다음에 열 것" 우선순위: 안 본 사건 > 어두운 금빛 > 못 만난 얼굴 > 목적지 > 기록', () => {
  const fresh = applyRun(defaultProfile(), summaryOf());
  assert.deepEqual(fresh.next, { kind: 'event', id: 'market', text: '다음 밤: 반딧불 장날이 열려요 · 악사 랑이 기다려요' });
  const afterMarket = applyRun(fresh.profile, summaryOf({ event: { id: 'market', success: false } }));
  assert.deepEqual(afterMarket.next, { kind: 'event', id: 'grandkids', text: '다음 밤: 보리의 손주들이 숨어 있어요' });
  const afterKids = applyRun(afterMarket.profile, summaryOf({ event: { id: 'grandkids', success: false } }));
  assert.equal(afterKids.next.kind, 'gold');
  assert.equal(afterKids.next.id, 'split');
  assert.equal(afterKids.next.text, '어두운 금빛 등불 · 별가루 부채 · 갈래 빛을 가진 채 금빛 귀환');
  const allLit = { ...afterKids.profile, gold: Object.fromEntries(CODEX_GOLD.map(id => [id, true])), met: { bori: true, dodam: false, rang: true, nuri: true } };
  const face = applyRun(allLit, summaryOf({ event: { id: 'market', success: false } }));
  assert.equal(face.next.kind, 'face');
  assert.equal(face.next.text, '다음 밤엔 대장장이 도담을 만나요');
  const metAll = { ...face.profile, met: { bori: true, dodam: true, rang: true, nuri: true } };
  const dest = applyRun(metAll, summaryOf({ event: { id: 'grandkids', success: false } }));
  // v0.21(Core-M): 안개 나루 보류 중에는 목적지 대신 기록 줄. 남겨 둔 목적지 규칙은 보류를 잠시 풀고 검사한다
  assert.deepEqual(dest.next, { kind: 'record', id: 'gold', text: '금빛 귀환 최고 0번 · 더 많이 노려 보세요' });
  NIGHT_HOLD.ferry = false;
  const destOpen = applyRun(metAll, summaryOf({ event: { id: 'grandkids', success: false } }));
  NIGHT_HOLD.ferry = true;
  assert.deepEqual(destOpen.next, { kind: 'destination', id: 'ferry', text: '안개 나루 · 강 건너 불빛이 보여요 · 곧 떠날 수 있어요' });
});

test('"오늘 밤의 장면" 우선순위: 눈부신 > 이름 있는 주민과 금빛 > 사건 성공 > 금빛 > 최대 폭발 > 없음', () => {
  const dazzling = { t: 201, n: 11, k: 27, tier: 'dazzling', named: [], kidsAll: false };
  const named = { t: 168, n: 9, k: 18, tier: 'gold', named: ['dodam'], kidsAll: false };
  const plain = { t: 95, n: 7, k: 13, tier: 'gold', named: [], kidsAll: false };
  const kids = { t: 160, n: 8, k: 0, tier: 'gold', named: ['bori'], kidsAll: true };
  const scene = extra => applyRun(defaultProfile(), summaryOf(extra)).scene;
  assert.equal(scene({ goldLog: [plain, named, dazzling], event: { id: 'market', success: true, bestK: 30 } }), '3:21 금빛 귀환 ×2! 주민 11명, 끌고 온 적 27');
  assert.equal(scene({ goldLog: [plain, named], event: { id: 'market', success: true, bestK: 30 } }), '2:48 도담과 함께 금빛 귀환! 주민 9명');
  assert.equal(scene({ goldLog: [{ ...named, named: ['rang'] }] }), '2:48 랑과 함께 금빛 귀환! 주민 9명');
  assert.equal(scene({ goldLog: [{ ...named, named: ['bori'] }] }), '2:48 보리와 함께 금빛 귀환! 주민 9명');
  assert.equal(scene({ goldLog: [kids], event: { id: 'grandkids', success: true } }), '손주 4명이 모두 돌아왔어요!', '손주 넷 금빛은 이름 있는 주민 줄보다 사건 줄');
  assert.equal(scene({ goldLog: [plain], event: { id: 'market', success: true, bestK: 31 } }), '장터 사람 8명을 모두 데려왔어요!') // v0.26 장날 성공 = 장터 사람 모두를 등대로;
  assert.equal(scene({ goldLog: [plain] }), '1:35 금빛 귀환! 주민 7명, 끌고 온 적 13');
  assert.equal(scene({ maxBurstKills: 22 }), '한 번에 적 22마리 처치!');
  assert.equal(scene({ maxBurstKills: 4 }), null);
});

test('패배 힌트는 사망 원인별 한 줄, 새벽이면 없음', () => {
  const hint = (result, deathCause) => applyRun(defaultProfile(), summaryOf({ result, deathCause })).defeatHint;
  assert.equal(hint('dawn', null), null);
  assert.match(hint('fallen', 'biterDash'), /줄 맨 끝 주민을 노려요/);
  assert.match(hint('fallen', 'biter'), /줄 맨 끝 주민을 노려요/);
  assert.match(hint('fallen', 'slam'), /빨간 원/);
  assert.match(hint('fallen', 'ash'), /빨간 원/);
  assert.match(hint('fallen', 'charge'), /석등 뒤로/);
  // v0.26: 나방 떼에 쓰러지면 등대 불길(나방이 불로 뛰어든다)로 이어 준다. 원인이 없으면 기본 문장
  assert.equal(hint('fallen', 'moth'), '나방 떼가 몰리면 주민을 데리고 등대로 가세요. 나방이 등대 불로 뛰어들어요.');
  assert.equal(hint('fallen', 'unknownCause'), '적을 등대까지 끌고 와서 한꺼번에 태우세요');
});

test('새벽 끝 예고: 새벽 2.6초 뒤 dawnTeaser(안개 나루)와 누리 한마디, 그 뒤 0.8초에 판이 끝난다', () => {
  const state = quietNight();
  state.stats.banked = MISSION.goal; // v0.20 새벽 조건(구조 목표)은 채운 상태로 본다
  placePlayer(state, LH.x, LH.y + 30);
  addVillager(state, { named: 'nuri' });
  addLine(state, 2);
  const events = run(state, 5);
  const dawn = first(events, 'dawn');
  const teaser = first(events, 'dawnTeaser');
  const end = first(events, 'runEnd');
  assert.ok(dawn && teaser && end);
  assert.equal(teaser.place, '안개 나루');
  assert.ok(teaser.x > LH.x && teaser.y < LH.y, '지평선 오른쪽 위');
  assert.ok(events.some(e => e.type === 'bubble' && e.named === 'nuri' && e.text === '강 건너 마을도 불이 꺼졌대'));
  assert.equal(all(events, 'dawnTeaser').length, 1);
  // 새벽 연출 시간(state.t는 멈춤)이 아니라 프레임으로 잰다: 2.6초 뒤 예고, 3.4초 뒤 끝
  let endTimer = null;
  const s2 = quietNight();
  s2.stats.banked = MISSION.goal; // v0.20 새벽 조건
  placePlayer(s2, LH.x, LH.y + 30);
  addVillager(s2, { named: 'nuri' });
  for (let i = 0; i < 6 * 60 && s2.phase !== 'ended'; i++) {
    stepNight(s2, STEP, { x: 0, y: 0 });
    if (drainEvents(s2).some(e => e.type === 'dawnTeaser')) endTimer = s2.endTimer;
  }
  assert.ok(endTimer >= 2.6 && endTimer < 2.6 + STEP * 1.5, `예고 시점 ${endTimer}`);
  assert.equal(s2.result, 'dawn');
  // 쓰러지면 예고 없음
  const fallen = quietNight();
  fallen.player.hearts = 1;
  fallen.player.inv = 0;
  spawnFallen(fallen);
  assert.ok(!run(fallen, 4).some(e => e.type === 'dawnTeaser'));
});

function all(events, type) {
  return events.filter(e => e.type === type);
}

function spawnFallen(state) {
  state.phase = 'fallen';
  state.result = 'fallen';
  state.endTimer = 0;
}

test('G2 사건은 실제로 본(예고 130초에 닿은) 판에만 "본 사건"으로 점등된다', () => {
  const state = startNight({ seed: 5, firstNight: false, event: 'market', slot80: 'dodam' });
  let guard = 0;
  while (state.phase !== 'ended' && guard++ < 200 * 60) {
    if (state.phase === 'cards') chooseCard(state, state.cards.offer[0].id);
    stepNight(state, STEP, { x: 0, y: 0 });
    drainEvents(state);
  }
  const summary = runSummary(state);
  assert.equal(summary.result, 'fallen');
  assert.ok(summary.time < 130, `쓰러진 시각 ${summary.time}`);
  assert.equal(state.event.stage, 'scheduled');
  const profile = { ...defaultProfile(), tutorialDone: true, runs: 1 };
  const result = applyRun(profile, summary);
  assert.equal(result.profile.events.market, false, '보지 못한 장날이 점등됨');
  assert.equal(planNight(result.profile).event, 'market', '다음 판도 장날이어야 한다');
});
