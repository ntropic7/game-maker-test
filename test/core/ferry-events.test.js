// v0.13 나루 사람과 사건: 뱃사공 너울(80초 동쪽, 나루에서만) · 뱃노래(배다리로 건너 20초 안 충전 폭발 → 다음 충전 6초) ·
// 풀린 배다리(v0.20: 3:30 닫힘·4:02 열림 = 과수원 사건 자리, 옛 140·172초. 성공 = 진행 중 또는 끝난 뒤 8초 안 금빛) · 사건 유예(장날, 오너 사례) · 나루 손주들.
// v0.20(Core-N): 나루가 v0.19 장면표로 옮겨 사건 시각이 FERRY_TIMELINE.event(200·210·242)가 됐다. 시각은 그 표에서 읽는다(FERRY_EV).
// 결함 재현은 todo('F#').
import test from 'node:test';
import assert from 'node:assert/strict';
import { GIFTS, EVENTS, NAMED, FERRY_TIMELINE } from '../../src/core/config.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { mothRate } from '../../src/core/director.js';
import { chooseCard, hudSnapshot, runSummary } from '../../src/core/sim.js';
import { goldThresholds, levelThresholds } from '../../src/core/run.js';
import { planRun, defaultProfile } from '../../src/save.js';
import { addLine, bankAndResolve, quietNight, first } from './helpers12.js';
import { quietFerry, placePlayer, tick, walkPath, side, FERRY_LH } from './helpers13.js';

const FROZEN = { hp: 9999, maxHp: 9999, speed: 0, scripted: true };
const FERRY_EV = FERRY_TIMELINE.event; // v0.20 나루 사건 시각(예고·시작·끝)
// 등대 둘레 남쪽 기슭(물 밖)에 움직이지 않는 적 k마리
function ringAround(state, k, r = 125) {
  const lh = state.lighthouse;
  for (let i = 0; i < k; i++) {
    const a = (Math.PI * (i + 0.5)) / k; // 남쪽 반원(0~π): 강 쪽으로 가지 않는다
    spawnEnemy(state, 'moth', lh.x + Math.cos(a) * r, lh.y + Math.sin(a) * r, FROZEN);
  }
}
// 맡기기 뒤 열릴 카드 창(금빛·레벨)을 모두 첫 장으로 닫는다(시간이 10% 속도로 흐르지 않게).
function closeCards(state) {
  for (let i = 0; i < 600; i++) {
    if (state.phase === 'cards' && state.cards.offer) { chooseCard(state, state.cards.offer[0].id); continue; }
    if (!(state.cards.pendingLevels > 0 || state.cards.pendingGold > 0 || state.lighthouse.echoes.length)) break;
    tick(state, 1 / 60);
  }
}
// 지금 시각에 충전된 등대로 n명을 맡기고 정산까지(금빛이면 카드 창을 닫는다). 반환: bankResult 사건.
function bankNow(state, n, { k = 0, villagers = {} } = {}) {
  state.enemies.length = 0;
  if (k) ringAround(state, k);
  state.line.length = 0;
  addLine(state, n, villagers);
  state.lighthouse.charge = 1;
  const events = bankAndResolve(state);
  const result = first(events, 'bankResult');
  closeCards(state);
  state.enemies.length = 0;
  return result;
}

test('너울: 나루에서 80초에 동쪽 갈대밭(배다리 북쪽)에 고정으로 나온다 · 나타날 때 "건너려면 배다리로 와." · 합류하면 줄에', () => {
  const state = quietFerry();
  state.director.namedDone = {};
  placePlayer(state, 600, 1000);
  state.t = 79.9;
  const events = tick(state, 0.3);
  const appeared = first(events, 'namedAppeared');
  assert.ok(appeared && appeared.named === 'neoul' && Math.abs(appeared.t - 80) < 0.05, '80초 너울');
  const cluster = first(events, 'clusterAppeared');
  assert.equal(cluster.zone, 'east');
  const neoul = state.lost.find(v => v.named === 'neoul');
  assert.ok(Math.hypot(neoul.x - 860, neoul.y - 410) < 1, `동쪽 구역 기본점 (${neoul.x},${neoul.y})`);
  assert.equal(side(state, neoul.y), 'north', '강 건너(북쪽)');
  assert.ok(events.some(e => e.type === 'bubble' && e.named === 'neoul' && e.text === NAMED.find(n => n.id === 'neoul').lines[0]));
  assert.ok(!events.some(e => e.type === 'namedAppeared' && e.named !== 'neoul'), '다른 이름 있는 주민 없음');
  // 배다리로 건너가 데려온다
  tick(state, 12, walkPath([{ x: 850, y: 780 }, { x: 850, y: 560 }, { x: neoul.x, y: neoul.y }]), { onTick: s => s.line.some(v => v.named === 'neoul') });
  assert.ok(state.line.some(v => v.named === 'neoul'), '합류');
});

test('너울은 나루에서만: 과수원 계획(planRun)의 80초 주민은 도담·랑뿐이고, 나루 계획은 언제나 너울', () => {
  const profiles = [];
  for (let runs = 1; runs <= 8; runs++) for (const market of [false, true]) for (const kids of [false, true]) for (const gold of [0, 4, 7]) {
    const p = defaultProfile();
    p.tutorialDone = true;
    p.runs = runs;
    p.events.market = market;
    p.events.grandkids = kids;
    Object.keys(p.gold).slice(0, gold).forEach(id => { p.gold[id] = true; });
    p.history = Array.from({ length: runs - 1 }, (_, i) => ({ event: i % 2 ? 'grandkids' : 'market', night: i % 3 ? 'orchard' : 'ferry' }));
    profiles.push(p);
  }
  for (const p of profiles) {
    const orchard = planRun(p, 'orchard');
    assert.equal(orchard.night, 'orchard');
    assert.ok(['dodam', 'rang'].includes(orchard.slot80), `과수원 80초 ${orchard.slot80}`);
    assert.ok(['market', 'grandkids'].includes(orchard.event));
    const ferry = planRun(p, 'ferry');
    if (ferry.night === 'ferry') {
      assert.equal(ferry.slot80, 'neoul');
      // 첫 방문은 사건 없음(검토 게이트 P0-1), 그다음은 풀린 배다리·손주들
      assert.ok(ferry.firstVisit ? ferry.event === null : ['fogBridge', 'grandkids'].includes(ferry.event), `나루 사건 ${ferry.event}`);
    }
  }
});

test('너울을 맡기면 다음 레벨 창에 뱃노래 선물 카드가 끼어든다', () => {
  const state = quietFerry();
  placePlayer(state, FERRY_LH.x, 1300);
  state.lighthouse.charge = 1;
  addLine(state, 1, { named: 'neoul' });
  addLine(state, 4);
  const events = bankAndResolve(state);
  assert.ok(first(events, 'bankResult'));
  assert.ok(state.cards.giftQueue.some(g => g.id === 'song' && g.from === 'neoul'));
  // 레벨업까지 빛을 채워 창을 연다: 다음 문턱 1 아래에 두고 3명(빛 6)을 맡긴다(v0.19 문턱은 LIGHT_LEVELS, 첫 문턱이 5 → 30으로 올라 고정값 9가 낡았다)
  state.light = levelThresholds(state)[state.level - 1] - 1;
  state.lighthouse.charge = 0;
  addLine(state, 3);
  bankAndResolve(state);
  tick(state, 1);
  assert.equal(state.phase, 'cards');
  assert.ok(state.cards.offer.some(c => c.id === 'gift:song'), `제시: ${state.cards.offer.map(c => c.id).join(',')}`);
  chooseCard(state, 'gift:song');
  assert.equal(state.cards.gifts.song, true);
});

// 뱃노래 측정: 피오가 경로를 걸은 뒤(배다리 또는 돌다리) 남쪽 등대에 충전 폭발로 맡기고, 다음 충전까지 걸린 시간
function songRecharge({ gift = true, via = 'pontoon', waitAfter = 0, detour = false } = {}) {
  const state = quietFerry();
  state.cards.gifts.song = gift;
  placePlayer(state, via === 'pontoon' ? 850 : 510, 520);
  const bridgeX = via === 'pontoon' ? 850 : 510;
  tick(state, 6, walkPath([{ x: bridgeX, y: 560 }, { x: bridgeX, y: 790 }]));
  if (detour) {
    // 배다리로 건넌 뒤 돌다리로 북쪽에 갔다가 돌다리로 다시 남쪽(마지막 다리 = 돌다리)
    tick(state, 9, walkPath([{ x: 510, y: 790 }, { x: 510, y: 560 }, { x: 510, y: 790 }]));
  }
  if (waitAfter) tick(state, waitAfter);
  placePlayer(state, FERRY_LH.x, FERRY_LH.y + 160);
  addLine(state, 5);
  // 레벨 창이 열려 넓은 등대(충전 7·5초)를 고르는 일이 없게 최고 레벨로 둔다.
  state.level = 99;
  state.lighthouse.charge = 1;
  const events = bankAndResolve(state);
  const resolvedAt = first(events, 'bankResult').t;
  const song = Boolean(first(events, 'songCharge'));
  let readyAt = null;
  tick(state, 12, { x: 0, y: 0 }, { autoCards: true, onTick: (s, ev) => { const r = ev.find(e => e.type === 'lighthouseReady'); if (r) { readyAt = r.t; return true; } return false; } });
  return { recharge: readyAt - resolvedAt, song, sinceBridge: resolvedAt - (state.player.pontoonAt ?? -Infinity) };
}

test('뱃노래: 배다리로 건너 20초 안에 충전 폭발로 맡기면 다음 충전 6초(songCharge) · 선물 없음·돌다리·20초 지남은 10초', () => {
  const fast = songRecharge();
  assert.ok(fast.song, 'songCharge 사건');
  assert.ok(Math.abs(fast.recharge - GIFTS.song.recharge) < 0.05, `충전 ${fast.recharge.toFixed(2)}초`);
  const noGift = songRecharge({ gift: false });
  assert.ok(!noGift.song && Math.abs(noGift.recharge - 10) < 0.05, `선물 없음 ${noGift.recharge.toFixed(2)}초`);
  const stone = songRecharge({ via: 'stone' });
  assert.ok(!stone.song && Math.abs(stone.recharge - 10) < 0.05, `돌다리 ${stone.recharge.toFixed(2)}초`);
  const late = songRecharge({ waitAfter: 21 });
  assert.ok(late.sinceBridge > GIFTS.song.window, `배다리 뒤 ${late.sinceBridge.toFixed(1)}초`);
  assert.ok(!late.song && Math.abs(late.recharge - 10) < 0.05, `20초 지남 ${late.recharge.toFixed(2)}초`);
});

test('F10 뱃노래 판정이 "마지막으로 건넌 다리"가 아니라 "배다리 위에 있었던 시각"이다: 배다리 뒤 돌다리로 오가도 6초', () => {
  const r = songRecharge({ detour: true });
  assert.ok(r.sinceBridge <= GIFTS.song.window, `배다리 뒤 ${r.sinceBridge.toFixed(1)}초(20초 안)`);
  assert.ok(!r.song && Math.abs(r.recharge - 10) < 0.05, `마지막 다리가 돌다리인데 충전 ${r.recharge.toFixed(2)}초`);
});

test('F11 뱃노래 충전값이 config(GIFTS.song.recharge)를 따르지 않는다(run.js에 6 고정)', () => {
  const before = GIFTS.song.recharge;
  try {
    GIFTS.song.recharge = 4; // GIFTS는 얕은 freeze라 안쪽 값은 바뀐다(조정은 config 한 곳에서 한다는 계약 확인용)
    const r = songRecharge();
    assert.ok(Math.abs(r.recharge - 4) < 0.05, `config 4초인데 실제 ${r.recharge.toFixed(2)}초`);
  } finally {
    GIFTS.song.recharge = before;
  }
});

test('풀린 배다리: 3:20 너울 예고(팁 줄) → 3:30 배다리 닫힘(crossingClosed, HUD) · 진행 중 나방 ×1.2 → 4:02 다시 열림(crossingOpened)', () => {
  const state = quietFerry({ event: 'fogBridge' });
  placePlayer(state, 300, 1000);
  state.t = FERRY_EV.announceAt - 0.1;
  const announce = tick(state, 0.3);
  const a = first(announce, 'eventAnnounce');
  assert.ok(a && a.id === 'fogBridge' && a.host === 'neoul');
  assert.ok(announce.some(e => e.type === 'tip' && e.speaker === 'neoul' && /나무다리가 떠내려갔/.test(e.text)));
  assert.equal(hudSnapshot(state).hintSpeaker, 'neoul');
  const baseRate = mothRate(state);
  const start = tick(state, 10, { x: 0, y: 0 }, { onTick: s => s.event.stage === 'active' });
  assert.ok(Math.abs(state.t - FERRY_EV.startAt) < 0.05);
  assert.ok(start.some(e => e.type === 'crossingClosed' && e.id === 'pontoon'));
  assert.ok(first(start, 'eventStart'));
  assert.equal(hudSnapshot(state).crossings.find(c => c.id === 'pontoon').open, false);
  assert.equal(hudSnapshot(state).event.stage, 'active');
  // 같은 시각의 기본 나방량 대비 ×1.2(물결·사건 외 배율은 같다)
  const during = mothRate(state);
  state.event.stage = 'announce';
  const without = mothRate(state);
  state.event.stage = 'active';
  assert.ok(Math.abs(during / without - EVENTS.fogBridge.mothScale) < 1e-9, `×${(during / without).toFixed(3)}`);
  assert.ok(baseRate > 0);
  const end = tick(state, FERRY_EV.endAt - FERRY_EV.startAt + 1, { x: 0, y: 0 }, { onTick: s => s.event.stage === 'done' });
  assert.ok(Math.abs(state.t - FERRY_EV.endAt) < 0.05);
  assert.ok(end.some(e => e.type === 'crossingOpened' && e.id === 'pontoon'));
  assert.equal(first(end, 'eventEnd').success, false, '금빛 없으면 실패(벌칙 없음)');
  assert.equal(state.terrain.crossings.find(c => c.id === 'pontoon').open, true);
  assert.equal(runSummary(state).event.id, 'fogBridge');
});

test('풀린 배다리 성공: 진행 중 금빛, 또는 끝난 뒤 8초 안에 시작한 금빛(유예) · 8초 지나면 세지 않음 · 금빛 아닌 맡기기는 성공 아님', () => {
  const K = () => goldThresholds({ firstNight: false, night: { goldK: 10 } }).k;
  assert.equal(K(), 10, '나루 K 문턱 10');
  // (1) 진행 중 금빛
  const s1 = quietFerry({ event: 'fogBridge' });
  placePlayer(s1, FERRY_LH.x, 1300);
  s1.t = FERRY_EV.startAt - 0.1;
  tick(s1, 0.3);
  const r1 = bankNow(s1, 6, { k: 10 });
  assert.equal(r1.tier, 'gold');
  assert.equal(s1.stats.bankLog.at(-1).event, 'fogBridge');
  assert.equal(s1.event.golds, 1);
  assert.equal(s1.event.success, true);
  // (2) 진행 중 보통 맡기기만: 실패
  const s2 = quietFerry({ event: 'fogBridge' });
  placePlayer(s2, FERRY_LH.x, 1300);
  s2.t = FERRY_EV.startAt - 0.1;
  tick(s2, 0.3);
  const r2 = bankNow(s2, 6, { k: 4 });
  assert.equal(r2.tier, 'normal');
  tick(s2, FERRY_EV.endAt - FERRY_EV.startAt + 1);
  assert.equal(s2.event.stage, 'done');
  assert.equal(s2.event.success, false);
  // (3) 끝난 뒤 4초에 시작한 금빛 = 유예 성공
  const s3 = quietFerry({ event: 'fogBridge' });
  placePlayer(s3, FERRY_LH.x, 1300);
  s3.t = FERRY_EV.endAt - 0.1;
  s3.event.stage = 'active';
  tick(s3, 0.2);
  assert.equal(s3.event.stage, 'done');
  assert.equal(s3.event.success, false);
  tick(s3, 3.9);
  const r3 = bankNow(s3, 6, { k: 10 });
  assert.equal(r3.tier, 'gold');
  assert.equal(s3.stats.bankLog.at(-1).event, 'fogBridge', `유예 맡기기(t=${s3.stats.bankLog.at(-1).t})`);
  assert.equal(s3.event.success, true);
  assert.equal(runSummary(s3).event.success, true);
  // (4) 끝난 뒤 8초가 지나(8.5초) 시작한 금빛은 세지 않는다
  const s4 = quietFerry({ event: 'fogBridge' });
  placePlayer(s4, FERRY_LH.x, 1300);
  s4.t = FERRY_EV.endAt - 0.1;
  s4.event.stage = 'active';
  tick(s4, 8.6);
  const r4 = bankNow(s4, 6, { k: 10 });
  assert.equal(r4.tier, 'gold');
  assert.equal(s4.stats.bankLog.at(-1).event, null);
  assert.equal(s4.event.success, false);
});

// v0.19(Core-C): 과수원 사건 시각이 3:20·3:30·4:02로 옮겨져 예전 130·140·172·174초를 EVENTS 기준(+2초 = 옛 174초)으로 바꿨다
// v0.26: 장날 성공은 "시간 안에 장터 사람 모두를 등대로"다(사건 칸). 끝난 뒤 유예 맡기기는 여전히 장날 맡기기(빛 · 금빛 기록)지만 성공은 아니다
test('사건 유예(오너 사례): 장날이 끝난 뒤 장날 주민을 데리고 들어간 눈부신 맡기기는 장날 맡기기로 센다(v0.26: 성공은 아니다)', () => {
  const state = quietNight({ event: 'market', slot80: 'dodam' });
  const graceAt = EVENTS.startAt + EVENTS.market.duration + 2;
  state.t = EVENTS.announceAt - 0.1;
  tick(state, 11.5); // 시작 1초 뒤: 장날 진행, 고리 주민 8명
  assert.equal(state.event.stage, 'active');
  const ring = state.lost.filter(v => v.cluster === 'market');
  assert.equal(ring.length, 8);
  tick(state, EVENTS.market.duration - 0.8); // 끝난 직후(v0.26 장날 40초)
  assert.equal(state.event.stage, 'done');
  assert.equal(state.event.success, false);
  assert.ok(state.lost.filter(v => v.cluster === 'market-left').length >= 1, '남은 고리 주민은 market-left');
  tick(state, graceAt - state.t);
  // 장날 주민 3명(합류한 뒤라 cluster 'market') + 일반 8명 = 11명, 적 25마리 이상 → 눈부신(×49는 오너 판의 K)
  state.enemies.length = 0;
  const lh = state.lighthouse;
  for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2; spawnEnemy(state, 'moth', lh.x + Math.cos(a) * 150, lh.y + Math.sin(a) * 150, FROZEN); }
  state.line.length = 0;
  addLine(state, 3, { named: null });
  state.line.forEach(v => { v.cluster = 'market'; });
  addLine(state, 8);
  state.lighthouse.charge = 1;
  const events = bankAndResolve(state);
  const result = first(events, 'bankResult');
  const log = state.stats.bankLog.at(-1);
  assert.ok(log.t >= graceAt && log.t <= graceAt + 2, `맡기기 정산 t=${log.t}`);
  assert.equal(result.tier, 'dazzling');
  assert.equal(log.event, 'market', '유예 맡기기는 장날 맡기기');
  assert.equal(state.event.success, false, 'v0.26: 시간이 끝난 뒤라 성공은 아니다');
  assert.equal(state.event.golds, 1);
  assert.equal(runSummary(state).event.success, false);
  // 장날 주민이 없으면 유예 대상이 아니다(같은 174초)
  const s2 = quietNight({ event: 'market', slot80: 'dodam' });
  s2.t = s2.event.endAt - 0.1;
  s2.event.stage = 'active';
  tick(s2, 2.1);
  for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2; spawnEnemy(s2, 'moth', lh.x + Math.cos(a) * 150, lh.y + Math.sin(a) * 150, FROZEN); }
  addLine(s2, 11);
  s2.lighthouse.charge = 1;
  bankAndResolve(s2);
  assert.equal(s2.stats.bankLog.at(-1).event, null);
  assert.equal(s2.event.success, false);
});

test('관찰(F12): 유예 맡기기는 성공 판정뿐 아니라 장날 빛 배율(처치 2마리당 빛 1)까지 받는다 — 설계는 "성공으로 센다"만 적었다', { todo: 'F12' }, () => {
  const light = withMarket => {
    const state = quietNight({ event: 'market', slot80: 'dodam' });
    state.t = 171.9;
    state.event.stage = 'active';
    tick(state, 2.1);
    const lh = state.lighthouse;
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; spawnEnemy(state, 'moth', lh.x + Math.cos(a) * 150, lh.y + Math.sin(a) * 150, { speed: 0, scripted: true, hp: 1, maxHp: 1 }); }
    addLine(state, 6);
    if (withMarket) state.line[0].cluster = 'market';
    state.lighthouse.charge = 1;
    bankAndResolve(state);
    return state.stats.bankLog.at(-1).light;
  };
  assert.equal(light(true), light(false), '같은 맡기기(n6·처치 16)인데 장날 주민 1명 차이로 빛이 다르다');
});

test('나루 손주들: 아이 넷(북쪽 둘·남쪽 둘)을 한 번에 충전 폭발로 맡기면 K와 무관하게 금빛·사건 성공', () => {
  const state = quietFerry({ event: 'grandkids' });
  placePlayer(state, FERRY_LH.x, 1300);
  state.t = FERRY_EV.announceAt - 0.1;
  tick(state, FERRY_EV.startAt - FERRY_EV.announceAt + 1);
  assert.deepEqual(state.event.spots.map(s => s.zone), ['kid0', 'kid1', 'kid2', 'kid3']);
  assert.deepEqual(state.event.spots.map(s => side(state, s.y)), ['north', 'north', 'south', 'south']);
  for (const kid of state.lost.filter(v => v.kid)) {
    state.lost.splice(state.lost.indexOf(kid), 1);
    kid.status = 'line';
    kid.found = true;
    state.line.push(kid);
  }
  state.event.kidsFound = 4;
  state.lighthouse.charge = 1;
  const result = first(bankAndResolve(state), 'bankResult');
  assert.equal(result.tier, 'gold');
  assert.equal(result.kidsAll, true);
  assert.equal(state.event.success, true);
  assert.equal(state.event.kidsHome, 4);
});
