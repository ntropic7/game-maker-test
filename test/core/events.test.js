// v0.12 판 중 사건(반딧불 장날·보리의 손주들), 이름 있는 주민 회전(planNight), 꼬리물이 압력.
// 근거: docs/design/afterlight-v012-golden-return.md §6.4·§7.1~7.5·부록 2·5, docs/design/afterlight-v012-engine.md §1~§3·§5.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hudSnapshot, drainEvents, chooseCard, STEP } from '../../src/core/sim.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { updateDirector, mothRate } from '../../src/core/director.js';
import { lighthouseRecharge } from '../../src/core/run.js';
import { dropFrom } from '../../src/core/line.js';
import { EVENTS, ZONES, ENEMIES, BITERS, WORLD, LIGHTHOUSE } from '../../src/core/config.js';
import { planNight, applyRun, defaultProfile } from '../../src/save.js';
import {
  LH, quietNight, farPlayer, placePlayer, ringEnemies, addLine, bankAndResolve, untilCards,
  first, all, run, playBot,
} from './helpers12.js';
import { clamp } from '../../src/core/math.js';

// 사건 시각까지 건너뛴다(진행자는 멈춘 상태).
function eventNight(id, { player = { x: 500, y: 1000 } } = {}) {
  const state = quietNight({ event: id });
  placePlayer(state, player.x, player.y);
  return state;
}
function jumpTo(state, t) {
  state.t = t - 0.05;
  return run(state, 0.1);
}

// ── 반딧불 장날 ──

test('장날: 130초 예고(랑 팁 줄·hintSpeaker·마커 1개, v0.31 장터 자리), 140초 고리 r90에 춤추는 주민 8명(랑 포함)', () => {
  const state = eventNight('market');
  assert.equal(state.event.stage, 'scheduled');
  assert.deepEqual(hudSnapshot(state).event, { id: 'market', name: EVENTS.market.name, stage: 'scheduled', at: EVENTS.startAt, host: 'rang', kidsFound: 0, kidsTotal: 0 });
  const announced = jumpTo(state, EVENTS.announceAt);
  assert.equal(state.event.stage, 'announce');
  const a = first(announced, 'eventAnnounce');
  assert.deepEqual({ id: a.id, host: a.host }, { id: 'market', host: 'rang' });
  const tip = announced.find(e => e.type === 'tip');
  assert.equal(tip.text, '장 보러 간 사람들이 길을 잃었어!'); // v0.28: 할 일만
  assert.equal(tip.speaker, 'rang');
  assert.equal(hudSnapshot(state).hintSpeaker, 'rang');
  // v0.31 넓은 마을: 장날은 언제나 장터에서 열린다(옛: 피오에게서 가장 먼 구역)
  const far = ZONES.find(z => z.place === 'market');
  assert.equal(state.event.zone, far.id);
  assert.deepEqual({ x: state.event.x, y: state.event.y }, { x: clamp(far.far.x, 110, WORLD.width - 110), y: clamp(far.far.y, 300, WORLD.height - 110) }); // 상단 HUD에 가리지 않게 y ≥ 300(아트 요청)
  assert.deepEqual(state.event.markers, [{ x: state.event.x, y: state.event.y, kind: 'market' }]);
  const started = jumpTo(state, EVENTS.startAt);
  assert.equal(state.event.stage, 'active');
  assert.equal(first(started, 'eventStart').r, EVENTS.market.ringR);
  assert.equal(state.event.r, 90);
  const dancers = state.lost.filter(v => v.cluster === 'market');
  assert.equal(dancers.length, EVENTS.market.villagers + 1);
  assert.equal(dancers.length, 8);
  assert.deepEqual(dancers.filter(v => v.named).map(v => v.named), ['rang']);
  for (const v of dancers) {
    assert.equal(v.dancing, true);
    assert.ok(Math.hypot(v.x - state.event.x, v.y - state.event.y) <= state.event.r);
  }
  const angle = dancers[0].danceAngle;
  run(state, 1);
  assert.ok(Math.abs(dancers[0].danceAngle - angle - EVENTS.market.danceSpeed) < 0.02, '원을 그리며 춤춘다');
  assert.equal(hudSnapshot(state).event.stage, 'active');
});

test('장날 나방: 진행 중 새로 생긴 나방은 고리로 향하고, 피오가 300 안이면 피오로 목표를 바꾼다. 나방 생성 ×1.6', () => {
  const state = eventNight('market', { player: { x: 500, y: 1300 } });
  jumpTo(state, EVENTS.startAt + 1);
  // 진행자가 만든 나방은 goal=market
  state.director.mothCarry = 0;
  const spawned = [];
  run(state, 1, { x: 0, y: 0 }, e => { if (e.type === 'enemySpawned' && e.kind === 'moth') spawned.push(e.id); });
  assert.ok(spawned.length > 0);
  const moths = state.enemies.filter(e => spawned.includes(e.id));
  assert.ok(moths.every(m => m.goal === 'market'), '진행자 생성 나방은 장날 목표');
  assert.equal(hudSnapshot(state).following, 0, '고리로 가는 나방은 "따라옴"에 세지 않는다');
  state.director.mothCarry = -1e9;
  // 고리로 향한다(피오에게서 300 밖)
  const moth = spawnEnemy(state, 'moth', 850, 1000, { goal: 'market', hp: 9999, maxHp: 9999 });
  const ring = { x: state.event.x, y: state.event.y };
  const d0 = Math.hypot(moth.x - ring.x, moth.y - ring.y);
  run(state, 1);
  assert.equal(moth.goal, 'market');
  assert.ok(Math.hypot(moth.x - ring.x, moth.y - ring.y) < d0 - 40, '고리 쪽으로 이동');
  // 피오가 300 안에 오면 피오를 쫓는다
  placePlayer(state, moth.x - 200, moth.y + 100);
  run(state, STEP);
  assert.equal(moth.goal, null);
  const toPlayer0 = Math.hypot(moth.x - state.player.x, moth.y - state.player.y);
  run(state, 0.5);
  assert.ok(Math.hypot(moth.x - state.player.x, moth.y - state.player.y) < toPlayer0, '피오 쪽으로 이동');
  // 생성량
  const rateOn = mothRate(state);
  state.event.stage = 'done';
  const rateOff = mothRate(state);
  assert.ok(Math.abs(rateOn / rateOff - EVENTS.market.mothScale) < 1e-9, `${rateOn} / ${rateOff}`);
});

test('장날 등대: 진행 중 재충전 7초(넓은 등대 5초는 그대로), 충전 폭발 빛은 처치 2마리당 1(평소 4마리당 1)', () => {
  const state = eventNight('market');
  assert.equal(lighthouseRecharge(state), LIGHTHOUSE.recharge);
  jumpTo(state, EVENTS.startAt + 1);
  assert.equal(lighthouseRecharge(state), EVENTS.market.recharge);
  state.cards.owned.wideLight = 2;
  assert.equal(lighthouseRecharge(state), 5);
  state.cards.owned.wideLight = 0;
  const bankWithKills = s => {
    s.level = 99;
    farPlayer(s);
    addLine(s, 3);
    ringEnemies(s, 8, 100, { hp: 10 });
    return first(bankAndResolve(s), 'bankResult');
  };
  const inMarket = bankWithKills(state);
  assert.equal(inMarket.kills, 8);
  assert.equal(inMarket.event, 'market');
  assert.equal(inMarket.light, 6 + 8 / EVENTS.market.killsPerLight);
  assert.equal(state.stats.bankLog.at(-1).event, 'market');
  const normal = bankWithKills(quietNight());
  assert.equal(normal.event, null);
  assert.equal(normal.light, 6 + 8 / LIGHTHOUSE.killsPerBonusLight);
});

test('장날 끝(172초): 고리가 사라지고 남은 주민은 그 자리의 평범한 주민으로 남아 계속 데려올 수 있다. 나방 목표도 풀린다', () => {
  const state = eventNight('market');
  jumpTo(state, EVENTS.startAt + 1);
  const moth = spawnEnemy(state, 'moth', 900, 1300, { goal: 'market', hp: 9999, maxHp: 9999 });
  // v0.26: 사건마다 길이가 있다(장날 40초). 끝 시각은 state.event.endAt
  assert.equal(state.event.endAt, EVENTS.startAt + EVENTS.market.duration);
  const ended = jumpTo(state, state.event.endAt);
  assert.equal(state.event.stage, 'done');
  assert.equal(state.event.r, 0);
  assert.deepEqual(state.event.markers, []);
  assert.deepEqual(first(ended, 'eventEnd'), { ...first(ended, 'eventEnd'), id: 'market', success: false });
  const leftovers = state.lost.filter(v => v.cluster === 'market-left');
  assert.equal(leftovers.length, 8);
  assert.ok(leftovers.every(v => !v.dancing && v.status === 'lost'));
  run(state, STEP);
  assert.equal(moth.goal, null, '사건이 끝나면 나방은 피오를 쫓는다');
  const target = leftovers.find(v => v.named === 'rang');
  placePlayer(state, target.x, target.y + 20);
  run(state, 0.2);
  assert.ok(state.line.includes(target), '끝난 뒤에도 합류 가능');
});

test('v0.26 장날 성공 = 진행 중 장터 사람 8명을 모두 등대로(몇 번에 나눠도 된다) → 금빛 상자 · 사건 칸 진행. 끝난 뒤 맡긴 것은 세지 않는다', () => {
  const bringCrowd = (state, people) => {
    state.level = 99;
    farPlayer(state);
    for (const v of people) {
      const i = state.lost.indexOf(v);
      if (i >= 0) state.lost.splice(i, 1);
      v.status = 'following';
      v.dancing = false;
      state.line.push(v);
    }
    state.lighthouse.charge = 1;
    const events = bankAndResolve(state);
    untilCards(state);
    while (state.phase === 'cards') chooseCard(state, state.cards.offer[0].id);
    return events;
  };
  const ok = eventNight('market');
  jumpTo(ok, EVENTS.startAt + 2);
  const crowd = ok.lost.filter(v => v.crowd);
  assert.equal(crowd.length, 8);
  assert.deepEqual(hudSnapshot(ok).quest, { id: 'market', title: '장 보러 간 주민', done: 0, total: 8, left: hudSnapshot(ok).quest.left, dur: EVENTS.market.duration, reward: '황금 상자', tone: 'gold' });
  bringCrowd(ok, crowd.slice(0, 5));
  assert.equal(ok.event.crowdHome, 5);
  assert.equal(hudSnapshot(ok).quest.done, 5);
  assert.equal(ok.event.success, false);
  const win = bringCrowd(ok, crowd.slice(5));
  assert.equal(ok.event.success, true);
  assert.ok(win.some(e => e.type === 'eventWin' && e.id === 'market'));
  assert.ok(win.some(e => e.type === 'chestDropped' && e.gold), '등대 앞에 금빛 상자');
  assert.equal(hudSnapshot(ok).quest, null, '성공하면 사건 칸이 닫힌다');
  ok.enemies.length = 0;
  const end = jumpTo(ok, ok.event.endAt);
  assert.equal(first(end, 'eventEnd').success, true);
  // 시간이 끝난 뒤 데려온 장터 사람은 성공에 세지 않는다
  const late = eventNight('market');
  jumpTo(late, EVENTS.startAt + 2);
  const lateCrowd = late.lost.filter(v => v.crowd);
  late.enemies.length = 0;
  jumpTo(late, late.event.endAt);
  bringCrowd(late, lateCrowd);
  assert.equal(late.event.success, false);
});

// ── 보리의 손주들 ──

test('손주들: 130초 보리 예고(팁 줄·마커 4개), 140초 네 자리(kidSpots)에 아이 1명씩(kid, variant 0~3)', () => {
  const state = eventNight('grandkids');
  const announced = jumpTo(state, EVENTS.announceAt);
  assert.equal(state.event.stage, 'announce');
  const tip = announced.find(e => e.type === 'tip' && e.speaker === 'bori');
  assert.equal(tip.text, '우리 손주 넷 좀 찾아 줘.');
  assert.equal(state.event.markers.length, 4);
  assert.ok(state.event.markers.every(m => m.kind === 'kid'));
  jumpTo(state, EVENTS.startAt);
  const kids = state.lost.filter(v => v.kid);
  assert.equal(kids.length, EVENTS.grandkids.count);
  state.night.kidSpots.forEach((spot, i) => {
    const kid = kids[i];
    assert.deepEqual({ x: kid.x, y: kid.y }, { x: spot.x, y: spot.y });
    assert.equal(kid.variant, i);
    // 45초에 넷을 다 돌 수 있어야 한다: 등대에서 600 안
    assert.ok(Math.hypot(spot.x - WORLD.lighthouse.x, spot.y - WORLD.lighthouse.y) < 600);
  });
  assert.deepEqual({ x: state.event.x, y: state.event.y }, { x: kids[0].x, y: kids[0].y });
  assert.equal(hudSnapshot(state).event.kidsTotal, 4);
});

test('손주를 찾으면 kidFound 번호가 1→4로 오르고(되찾기는 다시 세지 않음), 마커가 줄어든다', () => {
  const state = eventNight('grandkids');
  jumpTo(state, EVENTS.startAt + 0.5);
  const found = [];
  for (const kid of state.lost.filter(v => v.kid)) {
    placePlayer(state, kid.x, kid.y);
    run(state, STEP, { x: 0, y: 0 }, e => { if (e.type === 'kidFound') found.push(e.index); });
    run(state, STEP);
    assert.equal(state.event.markers.length, 4 - found.length);
  }
  assert.deepEqual(found, [1, 2, 3, 4]);
  assert.equal(state.event.kidsFound, 4);
  assert.equal(hudSnapshot(state).event.kidsFound, 4);
  assert.equal(hudSnapshot(state).lineN, 8);
  // 떨어졌다 되찾아도 다시 세지 않는다
  state.cards.owned.knot = 1;
  dropFrom(state, 3, 'biter');
  const kid = state.lost.find(v => v.kid);
  placePlayer(state, kid.x, kid.y);
  const again = run(state, 0.1);
  assert.ok(!again.some(e => e.type === 'kidFound'));
  assert.equal(state.event.kidsFound, 4);
});

test('손주들 끝(172초): 남은 아이는 스스로 등대로 걸어가 kidHome(잃는 아이 없음), 걷는 아이는 줄에 붙지 않는다', () => {
  const state = eventNight('grandkids');
  jumpTo(state, EVENTS.startAt + 0.5);
  const kids = state.lost.filter(v => v.kid);
  // 두 명만 데려온다
  for (const kid of kids.slice(0, 2)) {
    placePlayer(state, kid.x, kid.y);
    run(state, STEP);
  }
  placePlayer(state, 500, 1000);
  assert.equal(state.event.endAt, EVENTS.startAt + EVENTS.grandkids.duration); // v0.26 손주 찾기 45초
  const ended = jumpTo(state, state.event.endAt);
  assert.equal(first(ended, 'eventEnd').success, false);
  assert.ok(ended.some(e => e.type === 'tip' && e.text === '시간 초과!'), '끝나면 끝났다고 알린다');
  const walking = state.lost.filter(v => v.kid);
  assert.equal(walking.length, 2);
  assert.ok(walking.every(v => v.status === 'homing'));
  assert.deepEqual(state.event.markers, []);
  // 걷는 아이 위에 서도 붙지 않는다
  placePlayer(state, walking[0].x, walking[0].y);
  run(state, 0.1);
  assert.ok(!state.line.includes(walking[0]));
  placePlayer(state, 500, 1300);
  const homes = all(run(state, 12), 'kidHome');
  assert.equal(homes.length, 2);
  assert.equal(state.event.kidsHome, 2);
  assert.equal(state.lost.filter(v => v.kid).length, 0);
  assert.equal(state.line.filter(v => v.kid).length, 2, '데려온 아이는 줄에 그대로');
  assert.ok(homes.every(e => Math.hypot(e.x - LH.x, e.y - LH.y) < state.lighthouse.radius));
});

// ── 이름 있는 주민 회전(planNight) ──

function chain(count, summarize = () => ({})) {
  let profile = defaultProfile();
  const plans = [];
  for (let i = 0; i < count; i++) {
    const plan = planNight(profile);
    plans.push({ ...plan, runs: profile.runs });
    const summary = { result: 'dawn', time: 280, banked: 20, maxLine: 8, maxBurstKills: 20, named: [], golds: 0, maxK: 0, goldLog: [], evolved: [], goldGifts: [], tipsNew: [], event: plan.event ? { id: plan.event, success: false, golds: 0, bestK: 0, kidsHome: 0, kidsFound: 0 } : null, ...summarize(plan, i) };
    profile = applyRun(profile, summary).profile;
  }
  return plans;
}

test('planNight 순서: 튜토리얼 첫 판(사건 없음·80초 도담) → 장날 → 손주들 → 이후 번갈아', () => {
  const plans = chain(8);
  assert.deepEqual(plans[0], { firstNight: true, event: null, slot80: 'dodam', runs: 0 });
  assert.deepEqual(plans.slice(1).map(p => p.event), ['market', 'grandkids', 'market', 'grandkids', 'market', 'grandkids', 'market']);
  assert.ok(plans.slice(1).every(p => p.firstNight === false));
  // v0.11 프로필(튜토리얼 끝, v0.12 필드 없음)의 첫 v0.12 판은 장날
  assert.deepEqual(planNight({ ...defaultProfile(), tutorialDone: true, runs: 1, events: { market: false, grandkids: false } }), { firstNight: false, event: 'market', slot80: 'dodam' });
});

// PM 결정(G3·G4): 장날 판의 80초는 도담(설계 §7.5, 등대 포가 없으면 장날 판 균형 봇 클리어 8/30).
// 손주들 판은 지금까지의 손주들 판 수로 랑(짝)·도담(홀)이 번갈아 나온다.
test('80초 슬롯: 장날 판은 도담(랑은 진행자), 손주들 판은 손주들 판 수로 랑·도담이 번갈아', () => {
  const base = { ...defaultProfile(), tutorialDone: true };
  assert.equal(planNight({ ...base, runs: 3, events: { market: false, grandkids: false } }).slot80, 'dodam');
  assert.equal(planNight({ ...base, runs: 4, events: { market: true, grandkids: false } }).slot80, 'rang');
  assert.equal(planNight({ ...base, runs: 5, events: { market: true, grandkids: false }, history: [{ event: 'grandkids' }] }).slot80, 'dodam');
  assert.equal(planNight({ ...base, runs: 5, events: { market: true, grandkids: true }, lastEvent: 'market' }).event, 'grandkids');
  // v0.33 갯마을의 80초는 언제나 그 마을의 뱃사공이다. 갯마을 첫 판의 사건은 그 마을에만 있는 배다(그 뒤는 v033-boat.test.js)
  assert.equal(planNight({ ...base, runs: 4, events: { market: true, grandkids: true }, lastEvent: 'grandkids' }, 'shore').slot80, 'neoul');
  assert.equal(planNight({ ...base, runs: 4, events: { market: true, grandkids: true }, lastEvent: 'grandkids' }, 'shore').event, 'boat');
});

test('G3 손주들 판의 80초 주민은 판이 거듭되면 도담과 랑이 번갈아 나온다', () => {
  const grandkids = chain(12).filter(p => p.event === 'grandkids');
  const faces = new Set(grandkids.map(p => p.slot80));
  assert.ok(faces.has('dodam') && faces.has('rang'), `손주들 판 80초: ${grandkids.map(p => `${p.runs}:${p.slot80}`).join(' ')}`);
});

test('첫 판에는 랑이 나오지 않는다: 계획·사건 옵션 무시·봇 판 2개에서 랑 0회', () => {
  assert.deepEqual(planNight(defaultProfile()), { firstNight: true, event: null, slot80: 'dodam' });
  const forced = quietNight({ firstNight: true, event: 'market' });
  assert.equal(forced.event, null, '첫 판은 사건 옵션을 무시');
  for (const seed of [31, 62]) {
    let rang = 0;
    playBot('balanced', seed, { firstNight: true }, s => {
      if (s.line.some(v => v.named === 'rang') || s.lost.some(v => v.named === 'rang')) rang++;
    });
    assert.equal(rang, 0, `seed ${seed}`);
  }
});

test('장날 판의 80초 주민은 도담이고 랑은 고리 안에만 있다', () => {
  const state = quietNight({ event: 'market', slot80: 'dodam' });
  state.director.namedDone = {};
  state.t = 79.9;
  const events = run(state, 0.2);
  const appeared = first(events, 'namedAppeared');
  assert.equal(appeared.named, 'dodam');
  jumpTo(state, EVENTS.startAt);
  assert.equal(state.lost.filter(v => v.named === 'rang').length, 1);
  assert.equal(state.lost.find(v => v.named === 'rang').cluster, 'market');
});

// PM 판정(G4 재정의): 한 판에 넷을 다 만나는지가 아니라 "새 얼굴을 한꺼번에 소진하는지"가 질문 3의 위험이다.
// 튜토리얼 판은 보리·도담·누리, 다음 장날 판에서 랑을 처음 만난다. 튜토리얼 뒤 판마다 새 얼굴은 1명 이하.
test('G4 튜토리얼 뒤에는 판마다 처음 만나는 이름 있는 주민이 1명 이하(첫 판에 랑 없음, 랑은 장날에서 처음)', () => {
  let profile = defaultProfile();
  const met = new Set();
  for (let run = 0; run < 4; run++) {
    const plan = planNight(profile);
    const seen = new Set();
    // v0.19(Core-C): 판 중 사건이 3:30(EVENTS.startAt 210초)으로 옮겨져 장날 랑을 보려면 그 뒤까지 돌린다(예전 200초).
    // maxSeconds는 틱 수(실제 초)라 카드 창 슬로모션만큼 게임 시각이 덜 간다: 사건 시작 뒤 15초 여유(QA v0.19)
    playBot('balanced', 707 + run, { firstNight: plan.firstNight, event: plan.event, slot80: plan.slot80 }, s => {
      for (const v of [...s.line, ...s.lost]) if (v.named && v.named !== 'nuri') seen.add(v.named);
    }, EVENTS.startAt + 15);
    const fresh = [...seen].filter(id => !met.has(id));
    if (run === 0) assert.ok(!seen.has('rang'), '튜토리얼 판에는 랑이 없다');
    else assert.ok(fresh.length <= 1, `${run + 1}판째 새 얼굴: ${fresh.join(', ')}`);
    if (run === 1) assert.ok(seen.has('rang'), '장날 판에서 랑을 만난다');
    for (const id of seen) met.add(id);
    profile = { ...profile, tutorialDone: true, runs: profile.runs + 1, events: { ...profile.events, [plan.event || 'none']: true }, lastEvent: plan.event || profile.lastEvent, history: [...(profile.history || []), { event: plan.event }] };
  }
});

// ── 꼬리물이 압력 ──

test('꼬리물이 체력 40, 동시 상한 1+floor(n/3)(최대 4 + 긴 행렬)', () => {
  assert.equal(ENEMIES.biter.hp, 40);
  const quiet = quietNight();
  assert.equal(spawnEnemy(quiet, 'biter', 100, 100).hp, 40);
  for (const [n, longLine] of [[0, 0], [2, 0], [3, 0], [5, 0], [6, 0], [8, 0], [9, 0], [12, 0], [14, 1], [16, 1]]) {
    const state = quietNight({ seed: 5 });
    state.cards.owned.longLine = longLine;
    addLine(state, n);
    state.director.nextBiterAt = 0;
    state.director.longLineSince = undefined;
    state.t = 60;
    let maxAlive = 0;
    // 진행자만 20초(보장 생성 25초 전) 돌린다. 꼬리물이는 움직이지 않으므로 줄 길이가 그대로다.
    for (let i = 0; i < 20 * 60; i++) {
      state.t += STEP;
      updateDirector(state, STEP);
      maxAlive = Math.max(maxAlive, state.enemies.filter(e => e.kind === 'biter' && !e.dead).length);
    }
    const cap = n ? Math.min(BITERS.capMax + longLine, 1 + Math.floor(n / BITERS.capDiv)) : 1;
    assert.equal(maxAlive, cap, `n=${n} longLine=${longLine}`);
  }
  assert.deepEqual({ capDiv: BITERS.capDiv, capMax: BITERS.capMax }, { capDiv: 3, capMax: 4 });
});

test('줄 6명 이상이 25초 이어지면 상한과 무관하게 1마리를 더 보낸다(5명이면 없음)', () => {
  const extraAfter = n => {
    const state = quietNight({ seed: 5 });
    addLine(state, n);
    state.director.nextBiterAt = 0;
    state.t = 60;
    const times = [];
    for (let i = 0; i < 52 * 60; i++) {
      state.t += STEP;
      updateDirector(state, STEP);
      for (const e of drainEvents(state)) if (e.type === 'enemySpawned' && e.kind === 'biter') times.push(e.t - 60);
    }
    return times;
  };
  const six = extraAfter(6);
  const cap6 = 1 + Math.floor(6 / 3);
  assert.equal(six.filter(t => t < 24).length, cap6, '처음 상한까지');
  const guaranteed = six.filter(t => t >= 24);
  assert.equal(guaranteed.length, 2, `25초마다 1마리: ${six.map(t => t.toFixed(1))}`);
  assert.ok(guaranteed[0] >= BITERS.guaranteeAfter && guaranteed[0] <= BITERS.guaranteeAfter + 1.1, `첫 보장 ${guaranteed[0]}`);
  const five = extraAfter(5);
  assert.equal(five.length, 1 + Math.floor(5 / 3), '5명은 보장 생성 없음');
});

test('꼬리물이 덮치기 뒤 쿨다운: 줄 8명 이상 3.2초, 7명 이하 4초', () => {
  for (const [n, expected] of [[8, ENEMIES.biter.cooldownLongLine], [12, 3.2], [7, ENEMIES.biter.cooldown], [0, 4]]) {
    const state = quietNight();
    addLine(state, n);
    const biter = spawnEnemy(state, 'biter', 100, 100, { state: 'dash', timer: 0.001, dirX: 1, dirY: 0, hitDone: true });
    run(state, STEP);
    assert.equal(biter.state, 'recover');
    assert.equal(biter.cooldown, expected, `n=${n}`);
  }
});
