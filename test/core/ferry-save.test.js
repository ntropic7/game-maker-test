// v0.13 판 사이 흐름(save.js): 열림 조건, 오너 실제 프로필, 밤별 사건 순서, 얼굴 카드 우선순위, 다른 밤 타일, 아깝다 1줄,
// 기록(밤·출발 경로·재출발 지연), v0.12 프로필 이전. 근거: 설계 §6·§9, 엔진 계약 §5. 결함 재현은 todo('F#').
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { applyRun, defaultProfile, normalizeProfile, loadProfile, isUnlocked, recommendNight, planRun, UNLOCK, SAVE_KEY, DESTINATION, NIGHT_HOLD } from '../../src/save.js';
import { CODEX_GOLD, NIGHTS } from '../../src/core/config.js';

// v0.21(Core-M): 안개 나루는 보류(save.NIGHT_HOLD, 언제나 잠김)다. 이 파일은 남겨 둔 나루 열림·계획 코드를 검사하므로 보류를 잠시 푼다(보류 동작은 v021-meta.test.js).
before(() => { NIGHT_HOLD.ferry = false; });
after(() => { NIGHT_HOLD.ferry = true; });

// docs/qa/afterlight-v012-owner-test-1.md 이후 오너 프로필 모양(v0.12 저장, v0.13 필드 없음): 2판, 금빛 도감 5칸, 장날만 봄.
const OWNER_V012 = Object.freeze({
  version: 1,
  runs: 2,
  clears: 2,
  tutorialDone: true,
  totalRescued: 71,
  windows: 12,
  met: { bori: true, dodam: true, rang: true, nuri: true },
  records: { fastestDawn: 301, maxLine: 12, maxBurstKills: 49, goldReturns: 3, maxK: 49 },
  settings: { music: true, sfx: true, shake: true },
  history: [
    { at: 1764400000000, result: 'dawn', time: 301, banked: 38, maxLine: 10, maxBurstKills: 31, answers: { q1: 'yes', q2: 'no', q3: 'no' } },
    { at: 1764500000000, result: 'dawn', time: 318, banked: 33, maxLine: 12, maxBurstKills: 49, golds: 3, event: 'market', answers: { q1: 'yes', q2: 'yes', q3: 'no' } },
  ],
  gold: { split: true, tailLantern: true, knot: true, echo: true, bread: true, cannon: false, lullaby: false },
  events: { market: true, grandkids: false },
  lastEvent: 'market',
  tips: { goldRule: true, market: true },
});

function summaryOf(extra = {}) {
  return { result: 'dawn', time: 300, banked: 20, maxLine: 8, maxBurstKills: 20, named: [], golds: 0, dazzling: 0, maxK: 0, goldLog: [], bankLog: [], evolved: [], goldGifts: [], wicks: 0, event: null, tipsNew: [], deathCause: null, firstNight: false, night: 'orchard', ...extra };
}
const lit = n => Object.fromEntries(CODEX_GOLD.map((id, i) => [id, i < n]));
function profileWith({ tutorialDone = true, runs = 1, gold = 0, events = {}, history = [], nights = {}, unlocked = false, lastEvent = null } = {}) {
  const p = defaultProfile();
  p.tutorialDone = tutorialDone;
  p.runs = runs;
  p.gold = lit(gold);
  Object.assign(p.events, events);
  p.history = history;
  p.unlocked.ferry = unlocked;
  p.lastEvent = lastEvent;
  for (const [night, record] of Object.entries(nights)) Object.assign(p.nights[night], record);
  return p;
}

test('열림 조건 isUnlocked: 튜토리얼을 마쳤고 금빛 도감 ≥4 또는 판 수 ≥5(튜토리얼 뒤 4판) · 저장된 열림은 유지 · 과수원은 언제나', () => {
  assert.deepEqual(UNLOCK.ferry, { goldNeed: 4, runsFallback: 4 });
  const cases = [
    [{ tutorialDone: false, runs: 0, gold: 7 }, false],
    [{ tutorialDone: false, runs: 9, gold: 0 }, false],
    [{ runs: 1, gold: 3 }, false],
    [{ runs: 4, gold: 3 }, false],
    [{ runs: 1, gold: 4 }, true],
    [{ runs: 5, gold: 0 }, true],
    [{ runs: 5, gold: 3 }, true],
    [{ runs: 1, gold: 0, unlocked: true }, true],
  ];
  for (const [opts, expect] of cases) assert.equal(isUnlocked(profileWith(opts), 'ferry'), expect, JSON.stringify(opts));
  assert.equal(isUnlocked(defaultProfile(), 'orchard'), true);
  assert.equal(isUnlocked(profileWith({ runs: 9, gold: 7 }), 'hill'), false, '없는 밤');
  assert.equal(recommendNight(profileWith({ runs: 4, gold: 3 })), 'orchard', '잠겨 있으면 과수원');
  assert.equal(planRun(profileWith({ runs: 4, gold: 3 }), 'ferry').night, 'orchard', '잠긴 밤을 고르면 과수원');
  // 튜토리얼 첫 판은 언제나 과수원(나루를 골라도)
  assert.deepEqual(planRun(defaultProfile(), 'ferry'), { night: 'orchard', firstNight: true, event: null, slot80: 'dodam', firstVisit: false });
});

test('오너 실제 프로필(2판·도감 5칸·장날만): v0.13을 켜는 순간 나루가 열리고 추천 밤 = 나루(첫 방문은 사건 없음·너울)', () => {
  const store = { getItem: key => (key === SAVE_KEY ? JSON.stringify(OWNER_V012) : null) };
  const profile = loadProfile(store);
  assert.equal(profile.unlocked.ferry, false, '저장 플래그는 없지만');
  assert.equal(isUnlocked(profile, 'ferry'), true, '조건으로 열림(도감 5 ≥ 4)');
  assert.equal(recommendNight(profile), 'ferry');
  assert.deepEqual(planRun(profile), { night: 'ferry', firstNight: false, event: null, slot80: 'neoul', firstVisit: true });
  // 과수원을 고르면 아직 못 본 손주들
  assert.deepEqual(planRun(profile, 'orchard'), { night: 'orchard', firstNight: false, event: 'grandkids', slot80: 'rang', firstVisit: false });
  // 첫 나루 판 뒤: 이미 열려 있었으므로 unlockedNow 없음 · 얼굴 카드는 과수원의 안 본 사건(보리 손주들) · 다른 밤 타일은 나루
  const after = applyRun(profile, summaryOf({ night: 'ferry', event: null, maxK: 22, golds: 1 }));
  assert.equal(after.unlockedNow, null);
  assert.equal(after.profile.unlocked.ferry, true);
  assert.deepEqual(after.faceCard, { night: 'orchard', nightName: '불씨 과수원', named: 'bori', line: '손주들이 아직 안 보여…', isNew: false, event: 'grandkids', eventName: '보리의 손주들' });
  assert.equal(after.otherNight.night, 'ferry');
  assert.equal(after.otherNight.record, '최대 ×22');
  assert.equal(after.otherNight.event, 'fogBridge', '두 번째 나루는 풀린 배다리');
  assert.equal(after.profile.nights.ferry.runs, 1);
  assert.equal(after.profile.nights.ferry.lastEvent, null);
  assert.equal(after.profile.events.fogBridge, false);
});

test('planRun 나루 사건 순서: 첫 방문 사건 없음 → 풀린 배다리 → 손주들 → 풀린 배다리 …(번갈아) · 130초 전에 끝난 판은 사건을 본 것으로 치지 않는다 · 첫 방문만 firstVisit', () => {
  let profile = normalizeProfile(OWNER_V012);
  const seq = [];
  const visits = [];
  for (let i = 0; i < 6; i++) {
    const plan = planRun(profile, 'ferry');
    seq.push(plan.event);
    visits.push(plan.firstVisit);
    // 둘째 판은 130초 전에 쓰러졌다(사건 없음)
    const event = i === 1 || !plan.event ? null : { id: plan.event, success: false };
    profile = applyRun(profile, summaryOf({ night: 'ferry', event, result: i === 1 ? 'fallen' : 'dawn' })).profile;
  }
  // 첫 판(사건 없음) → 둘째 판 풀린 배다리를 130초 전에 쓰러져 못 봄 → 셋째 판 다시 풀린 배다리 → 번갈아
  assert.deepEqual(seq, [null, 'fogBridge', 'fogBridge', 'grandkids', 'fogBridge', 'grandkids']);
  assert.deepEqual(visits, [true, false, false, false, false, false]);
  // 첫 나루 판에 쓰러지면 다시 가도 사건 없이 간다(나루 새벽 0번). 첫 방문 완화는 첫 판만.
  const p2 = applyRun(normalizeProfile(OWNER_V012), summaryOf({ night: 'ferry', event: null, result: 'fallen' })).profile;
  assert.deepEqual(planRun(p2, 'ferry'), { night: 'ferry', firstNight: false, event: null, slot80: 'neoul', firstVisit: false });
  // 그 뒤 새벽을 맞으면 다음 나루는 풀린 배다리
  const p3 = applyRun(p2, summaryOf({ night: 'ferry', event: null, result: 'dawn' })).profile;
  assert.equal(planRun(p3, 'ferry').event, 'fogBridge');
});

test('planRun 과수원 사건 순서(나루 판이 끼지 않을 때): 장날 → 손주들 → 장날 …', () => {
  let profile = profileWith({ runs: 1 });
  const seq = [];
  for (let i = 0; i < 5; i++) {
    const plan = planRun(profile, 'orchard');
    seq.push(plan.event);
    profile = applyRun(profile, summaryOf({ night: 'orchard', event: { id: plan.event, success: false } })).profile;
  }
  assert.deepEqual(seq, ['market', 'grandkids', 'market', 'grandkids', 'market']);
});

test('F13 과수원 사건 교대가 전역 lastEvent를 읽어, 사이에 나루 판이 끼면 과수원이 같은 사건(장날)을 되풀이한다', () => {
  let profile = profileWith({ runs: 3, gold: 4, events: { market: true, grandkids: true } });
  const orchard1 = planRun(profile, 'orchard');
  profile = applyRun(profile, summaryOf({ night: 'orchard', event: { id: orchard1.event, success: false } })).profile;
  const ferry = planRun(profile, 'ferry');
  profile = applyRun(profile, summaryOf({ night: 'ferry', event: { id: ferry.event, success: false } })).profile;
  const orchard2 = planRun(profile, 'orchard');
  assert.notEqual(orchard2.event, orchard1.event, `과수원 ${orchard1.event} → (나루 ${ferry.event}) → 과수원 ${orchard2.event}`);
});

test('얼굴 카드 우선순위 ① 방금 열림: 4번째 금빛 도감을 켠 판 → 나루 카드(너울 "배다리 묶어 놨다. 건너와.", isNew) · 다른 밤 = 과수원', () => {
  const profile = profileWith({ runs: 2, gold: 3, events: { market: true } });
  const result = applyRun(profile, summaryOf({ evolved: [CODEX_GOLD[3]] }));
  assert.deepEqual(result.unlockedNow, { id: 'ferry', name: '안개 나루' });
  assert.equal(result.faceCard.night, 'ferry');
  assert.equal(result.faceCard.named, 'neoul');
  assert.equal(result.faceCard.line, '배다리 다 묶어 놨어. 건너와.');
  assert.equal(result.faceCard.isNew, true);
  assert.equal(result.faceCard.event, null, '첫 나루는 사건 없음');
  assert.equal(result.otherNight.night, 'orchard');
  // 판 수로 열리는 경우(5번째 판)
  const byRuns = applyRun(profileWith({ runs: 4, gold: 0, events: { market: true, grandkids: true } }), summaryOf());
  assert.deepEqual(byRuns.unlockedNow, { id: 'ferry', name: '안개 나루' });
  assert.equal(byRuns.faceCard.night, 'ferry');
});

test('얼굴 카드 우선순위 ② 갈 수 있는 밤의 안 본 사건(과수원 먼저 본다) ③ 같은 밤 2판 연속이면 다른 밤 ④ 추천 밤', () => {
  // ② 나루가 열렸고 두 밤 모두 안 본 사건: 과수원(손주들)이 먼저
  const both = applyRun(profileWith({ runs: 3, gold: 5, events: { market: true }, unlocked: true, history: [{ night: 'orchard' }] }), summaryOf({ night: 'orchard', event: { id: 'market', success: false } }));
  assert.equal(both.faceCard.night, 'orchard');
  assert.equal(both.faceCard.event, 'grandkids');
  assert.equal(both.faceCard.named, 'bori');
  // 과수원 사건을 다 봤고 나루는 안 봤으면 나루(풀린 배다리, 너울)
  // (나루에서 한 번 새벽을 맞아야 풀린 배다리가 계획된다: 그 전에는 사건 없음)
  const ferryUnseen = applyRun(profileWith({ runs: 4, gold: 5, events: { market: true, grandkids: true }, unlocked: true, lastEvent: 'grandkids', nights: { ferry: { runs: 1, clears: 1 } }, history: [{ night: 'orchard' }] }), summaryOf({ night: 'orchard', event: { id: 'grandkids', success: false } }));
  assert.equal(ferryUnseen.faceCard.night, 'ferry');
  assert.equal(ferryUnseen.faceCard.event, 'fogBridge');
  assert.equal(ferryUnseen.faceCard.line, '안개가 짙네. 배다리는 내가 고쳐 둘게.');
  // ③ 모든 사건을 봤고 나루를 2판 연속 → 과수원
  const seen = { market: true, grandkids: true, fogBridge: true };
  const twoFerry = applyRun(profileWith({ runs: 6, gold: 5, events: seen, unlocked: true, nights: { ferry: { runs: 2, lastEvent: 'grandkids' } }, history: [{ night: 'orchard' }, { night: 'ferry' }] }), summaryOf({ night: 'ferry', event: { id: 'fogBridge', success: true } }));
  assert.equal(twoFerry.faceCard.night, 'orchard');
  assert.equal(twoFerry.faceCard.line, '빵 구워 놓을게. 또 오렴.');
  assert.equal(twoFerry.otherNight.night, 'ferry');
  // 과수원 2판 연속 → 나루
  const twoOrchard = applyRun(profileWith({ runs: 6, gold: 5, events: seen, unlocked: true, nights: { ferry: { runs: 1 } }, history: [{ night: 'ferry' }, { night: 'orchard' }] }), summaryOf({ night: 'orchard', event: { id: 'market', success: false } }));
  assert.equal(twoOrchard.faceCard.night, 'ferry');
  assert.equal(twoOrchard.faceCard.line, '등불 켜 둘게. 또 와.');
  // ④ 번갈아 했으면 추천 밤(직전과 다른 밤)
  const alt = applyRun(profileWith({ runs: 6, gold: 5, events: seen, unlocked: true, nights: { ferry: { runs: 2 } }, history: [{ night: 'orchard' }] }), summaryOf({ night: 'ferry', event: { id: 'grandkids', success: false } }));
  assert.equal(alt.faceCard.night, 'orchard', '직전이 나루면 과수원');
  // 잠겨 있으면 언제나 과수원, 다른 밤 타일 없음
  // v0.20: 1탄 새벽 1번이면 2탄이 열린다 → 잠긴 경우는 새벽을 못 맞은 판으로 본다
  const locked = applyRun(profileWith({ runs: 1, gold: 0, events: { market: true } }), summaryOf({ result: 'fallen', event: { id: 'market', success: false } }));
  assert.equal(locked.faceCard.night, 'orchard');
  assert.equal(locked.otherNight, null);
});

test('다른 밤 타일: 얼굴 카드의 반대 밤, 그 밤의 다음 사건·얼굴·기록("최대 ×K", 기록 없으면 null)', () => {
  const p = profileWith({ runs: 6, gold: 5, events: { market: true, grandkids: true, fogBridge: true }, unlocked: true, nights: { orchard: { runs: 3, maxK: 49 }, ferry: { runs: 2, maxK: 0, lastEvent: 'fogBridge' } }, lastEvent: 'market', history: [{ night: 'orchard' }] });
  const r = applyRun(p, summaryOf({ night: 'orchard', event: { id: 'grandkids', success: false }, maxK: 30 }));
  assert.equal(r.faceCard.night, 'ferry');
  assert.deepEqual(r.otherNight, { night: 'orchard', nightName: '불씨 과수원', event: 'market', eventName: '반딧불 장날', named: 'rang', record: '최대 ×49' });
  const r2 = applyRun(p, summaryOf({ night: 'ferry', event: { id: 'grandkids', success: false }, maxK: 0 }));
  assert.equal(r2.otherNight.night, r2.faceCard.night === 'ferry' ? 'orchard' : 'ferry');
  const ferryTile = applyRun(profileWith({ runs: 6, gold: 5, events: { market: true, grandkids: true, fogBridge: true }, unlocked: true, nights: { orchard: { runs: 3 } }, history: [{ night: 'ferry' }, { night: 'orchard' }] }), summaryOf({ night: 'orchard', event: { id: 'market', success: false } }));
  if (ferryTile.otherNight.night === 'ferry') assert.equal(ferryTile.otherNight.record, null, '나루 기록이 없으면 null');
});

test('아깝다 1줄(과수원 6·12, 첫 판도 6·12 — v0.21 QA): "m:ss 이름과 함께 적 k마리/1명 차이로 금빛을 놓쳤어" · 가장 가까운 것 · 없으면 null', () => {
  const line = (bankLog, extra = {}) => applyRun(defaultProfile(), summaryOf({ bankLog, ...extra })).nearMissLine;
  const bank = (t, n, k, named = [], tier = 'normal', burst = true) => ({ t, n, k, named, tier, burst, kills: k, light: 0, event: null, promised: false });
  assert.equal(line([bank(90, 9, 11, ['dodam'])]), '1:30 도담과 함께 적 1마리 차이로 금빛 귀환을 놓쳤어요');
  assert.equal(line([bank(65, 5, 14)]), '1:05 1명 차이로 금빛 귀환을 놓쳤어요');
  assert.equal(line([bank(65, 5, 14, ['rang'])]), '1:05 랑과 함께 1명 차이로 금빛 귀환을 놓쳤어요');
  assert.equal(line([bank(70, 7, 9), bank(120, 8, 11, ['bori'])]), '2:00 보리와 함께 적 1마리 차이로 금빛 귀환을 놓쳤어요', '가장 가까운 것');
  assert.equal(line([bank(70, 7, 8)]), null, 'K 4 모자람은 아깝지 않다');
  assert.equal(line([bank(70, 4, 12)]), null, '사람 2 모자람은 아깝지 않다');
  assert.equal(line([bank(70, 9, 11, [], 'gold')]), null, '금빛은 제외');
  assert.equal(line([bank(70, 9, 11, [], 'quiet', false)]), null, '충전 안 된 맡기기 제외');
  assert.equal(line([bank(70, 6, 11)], { firstNight: true }), '1:10 적 1마리 차이로 금빛 귀환을 놓쳤어요', '첫 판 6·12');
  assert.equal(line([bank(70, 9, 11, ['nuri'])]), '1:10 적 1마리 차이로 금빛 귀환을 놓쳤어요', '누리는 이름에 쓰지 않는다');
});

test('F14 나루의 K 문턱(10)이 아깝다 1줄에 반영되지 않는다(save.js가 6·12로 고정)', () => {
  assert.equal(NIGHTS.ferry.goldK, 8); // QA 권고로 10 → 8
  const line = bankLog => applyRun(normalizeProfile(OWNER_V012), summaryOf({ night: 'ferry', bankLog })).nearMissLine;
  const bank = (t, n, k) => ({ t, n, k, named: [], tier: 'normal', burst: true, kills: k, light: 0, event: null, promised: false });
  assert.equal(line([bank(90, 6, 7)]), '1:30 적 1마리 차이로 금빛 귀환을 놓쳤어요', '나루 K 7 = 1마리 모자람');
  assert.equal(line([bank(90, 5, 8)]), '1:30 1명 차이로 금빛 귀환을 놓쳤어요', '나루 K 8은 문턱 충족, 사람 1명 모자람');
});

test('기록: history 마지막 항목에 night가 남고, 밤별 기록(runs·clears·goldBest·maxK·lastEvent)이 그 밤에만 쌓인다', () => {
  let profile = normalizeProfile(OWNER_V012);
  const r1 = applyRun(profile, summaryOf({ night: 'ferry', result: 'dawn', golds: 2, maxK: 31, event: { id: 'fogBridge', success: true } }));
  profile = r1.profile;
  assert.equal(profile.history.at(-1).night, 'ferry');
  assert.deepEqual(profile.nights.ferry, { runs: 1, clears: 1, goldBest: 2, maxK: 31, lastEvent: 'fogBridge' });
  assert.deepEqual(profile.nights.orchard, { runs: 0, clears: 0, goldBest: 0, maxK: 0, lastEvent: null });
  const r2 = applyRun(profile, summaryOf({ night: 'orchard', result: 'fallen', golds: 0, maxK: 12, event: { id: 'grandkids', success: false } }));
  assert.equal(r2.profile.history.at(-1).night, 'orchard');
  assert.deepEqual(r2.profile.nights.orchard, { runs: 1, clears: 0, goldBest: 0, maxK: 12, lastEvent: 'grandkids' });
  assert.equal(r2.night, 'orchard');
  // 알 수 없는 밤은 과수원으로 센다
  const r3 = applyRun(profile, summaryOf({ night: 'moon' }));
  assert.equal(r3.night, 'orchard');
  // 출발 경로·재출발 지연은 main.js가 다음 출발 때 직전 항목에 붙인다(저장 왕복에서 보존되는지 확인)
  const withPath = JSON.parse(JSON.stringify(r2.profile));
  Object.assign(withPath.history.at(-1), { startPath: 'card', nextStartDelay: 4200, pickedNight: 'ferry' });
  const reloaded = normalizeProfile(withPath);
  assert.deepEqual([reloaded.history.at(-1).startPath, reloaded.history.at(-1).nextStartDelay, reloaded.history.at(-1).pickedNight], ['card', 4200, 'ferry']);
  // 30개 상한(v0.22 판 기록, 설계 v022 §12.5 — v0.21까지 20개)
  let p = normalizeProfile(OWNER_V012);
  for (let i = 0; i < 35; i++) p = applyRun(p, summaryOf({ night: i % 2 ? 'ferry' : 'orchard' })).profile;
  assert.equal(p.history.length, 30);
  assert.ok(p.history.every(entry => entry.night === 'ferry' || entry.night === 'orchard'));
});

test('v0.12 프로필 이전: 새 필드(unlocked·nights·met.neoul·events.fogBridge)는 기본값, 기존 필드·기록·답변 보존, 소급 없음, 손상된 값은 안전하게', () => {
  const p = normalizeProfile(JSON.parse(JSON.stringify(OWNER_V012)));
  assert.deepEqual(p.unlocked, { ferry: false });
  assert.deepEqual(p.nights, { orchard: { runs: 0, clears: 0, goldBest: 0, maxK: 0, lastEvent: null }, ferry: { runs: 0, clears: 0, goldBest: 0, maxK: 0, lastEvent: null } });
  assert.equal(p.met.neoul, false);
  assert.equal(p.events.fogBridge, false);
  assert.deepEqual(p.gold, OWNER_V012.gold);
  assert.deepEqual(p.history, OWNER_V012.history);
  assert.equal(p.records.maxK, 49);
  assert.equal(p.lastEvent, 'market');
  // 손상된 v0.13 필드
  const bad = normalizeProfile({ ...OWNER_V012, unlocked: 'yes', nights: { ferry: { runs: -3, clears: 'x', maxK: 1e3, lastEvent: 7 }, orchard: null } });
  assert.deepEqual(bad.unlocked, { ferry: false });
  assert.deepEqual(bad.nights.ferry, { runs: 0, clears: 0, goldBest: 0, maxK: 1000, lastEvent: null });
  assert.deepEqual(bad.nights.orchard, { runs: 0, clears: 0, goldBest: 0, maxK: 0, lastEvent: null });
  // 열림을 저장하면 다시 읽어도 열림
  const saved = applyRun(p, summaryOf({ night: 'ferry', event: { id: 'fogBridge', success: false } })).profile;
  assert.equal(normalizeProfile(JSON.parse(JSON.stringify(saved))).unlocked.ferry, true);
  // 너울을 만나면 met.neoul
  const met = applyRun(p, summaryOf({ night: 'ferry', named: ['neoul', 'bori'] }));
  assert.equal(met.profile.met.neoul, true);
  assert.ok(met.lines.changes.includes('뱃사공 너울'));
});

test('F15 잠긴 프로필의 목적지 줄이 옛 조건(금빛 4 + 사건 2종)을 그대로 보여 준다(새 조건: 금빛 4 또는 5판)', { todo: 'F15' }, () => {
  assert.equal(DESTINATION.eventsNeed, undefined, `DESTINATION.eventsNeed = ${DESTINATION.eventsNeed}(설계 §9: eventsNeed를 없애고 runsFallback 4)`);
});

test('신규 플레이어 경로(B11 보조): 금빛을 하나도 못 켜도 5번째 판(튜토리얼 뒤 4판)이 끝나면 나루가 열리고 얼굴 카드가 나루로 안내한다', () => {
  let profile = defaultProfile();
  const plans = [];
  let unlockedAt = null;
  for (let i = 1; i <= 6 && unlockedAt === null; i++) {
    const plan = planRun(profile);
    plans.push(`${plan.night}/${plan.event}`);
    // v0.20: 새벽을 한 번이라도 맞으면 바로 열린다. 이 테스트는 새벽을 못 맞는 플레이어의 보조 경로(5번째 판)를 본다.
    const r = applyRun(profile, summaryOf({ result: 'fallen', firstNight: plan.firstNight, night: plan.night, event: plan.event ? { id: plan.event, success: false } : null }));
    profile = r.profile;
    if (r.unlockedNow) { unlockedAt = i; assert.equal(r.faceCard.night, 'ferry'); }
  }
  assert.equal(unlockedAt, 5, plans.join(' → '));
  assert.deepEqual(plans, ['orchard/null', 'orchard/market', 'orchard/grandkids', 'orchard/market', 'orchard/grandkids']);
  assert.equal(planRun(profile).night, 'ferry');
});

// ── 검토 게이트 P0-3·P0-4 ──
test('쓰러진 판 뒤 얼굴 카드는 같은 밤 다시 가기: 나루는 너울 "안개가 짙었지. 다시 건너와.", 과수원은 보리 · 다른 밤 타일은 반대 밤', () => {
  const seen = { market: true, grandkids: true, fogBridge: true };
  const ferryFall = applyRun(profileWith({ runs: 4, gold: 5, events: { market: true }, unlocked: true, history: [{ night: 'orchard' }] }), summaryOf({ night: 'ferry', result: 'fallen', deathCause: 'plunge' }));
  assert.equal(ferryFall.faceCard.night, 'ferry');
  assert.equal(ferryFall.faceCard.named, 'neoul');
  assert.equal(ferryFall.faceCard.line, '안개가 짙었지. 다시 건너와.');
  assert.equal(ferryFall.otherNight.night, 'orchard');
  assert.equal(ferryFall.defeatHint, '물을 등지고 서면 해오라기가 강에 처박혀요.');
  const orchardFall = applyRun(profileWith({ runs: 6, gold: 5, events: seen, unlocked: true, nights: { ferry: { runs: 2 } }, history: [{ night: 'ferry' }] }), summaryOf({ night: 'orchard', result: 'fallen', event: { id: 'market', success: false } }));
  assert.equal(orchardFall.faceCard.night, 'orchard');
  assert.equal(orchardFall.faceCard.named, 'bori');
  assert.equal(orchardFall.otherNight.night, 'ferry');
  // 새벽을 맞은 판은 지금처럼(안 본 사건 → 다른 밤)
  const ferryDawn = applyRun(profileWith({ runs: 4, gold: 5, events: { market: true }, unlocked: true, history: [{ night: 'orchard' }] }), summaryOf({ night: 'ferry', result: 'dawn' }));
  assert.equal(ferryDawn.faceCard.night, 'orchard');
  assert.equal(ferryDawn.faceCard.event, 'grandkids');
  // 잠긴 나루에서는 과수원 다시 가기(튜토리얼 직후 쓰러짐)
  const locked = applyRun(profileWith({ tutorialDone: false, runs: 0 }), summaryOf({ night: 'orchard', result: 'fallen', firstNight: true }));
  assert.equal(locked.faceCard.night, 'orchard');
  assert.equal(locked.otherNight, null);
});

test('다리 선택 기록: 판 요약의 crossings·firstCrossing이 history 마지막 항목에 남는다(과수원 판에는 없다)', () => {
  const r = applyRun(profileWith({ runs: 4, gold: 5, unlocked: true }), summaryOf({ night: 'ferry', crossings: { stone: 3, pontoon: 5 }, firstCrossing: { id: 'pontoon', t: 41 } }));
  assert.deepEqual(r.profile.history.at(-1).crossings, { stone: 3, pontoon: 5 });
  assert.deepEqual(r.profile.history.at(-1).firstCrossing, { id: 'pontoon', t: 41 });
  const o = applyRun(profileWith({ runs: 4, gold: 5, unlocked: true }), summaryOf({ night: 'orchard', crossings: null }));
  assert.equal('crossings' in o.profile.history.at(-1), false);
});
