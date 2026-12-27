// QA 탐색 회귀: 맡기기·카드·보스·누리·배열 증가·NaN·저장 손상·잠금. 결함 재현은 todo로 남겨 고쳐지면 통과로 바뀐다.
// 결과는 docs/qa/afterlight-v011-qa.md의 결함 번호(D#)와 대응한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, stepNight, drainEvents, chooseCard, claimChest, runSummary, STEP } from '../../src/core/sim.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { spawnBoss } from '../../src/core/boss.js';
import { armActBoss } from '../../src/core/director.js';
import { loadProfile, normalizeProfile, applyRun, defaultProfile } from '../../src/save.js';
import { run, giveLine, clearWorld, toward } from './helpers.js';
import { LIGHT_LEVELS } from '../../src/core/items.js';
import { levelThresholds } from '../../src/core/run.js';
import { TIMELINE } from '../../src/core/config.js';

function playUntil(state, bot, done, maxSeconds = 600, onStep = null) {
  let guard = 0;
  while (state.phase !== 'ended' && !done(state) && guard++ < maxSeconds * 60) {
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    else if (state.phase === 'chest') claimChest(state); // v0.19 상자 창: 봇처럼 바로 받는다(저절로 받기 8초를 틱 예산에서 쓰지 않게)
    stepNight(state, STEP, bot.input(state));
    const events = drainEvents(state);
    onStep?.(state, events);
  }
  return state;
}

// 준비 단계에서 원하는 상태(보스 등장·격파)까지 확실히 가도록 하트를 채워 주는 봇. 난이도 조정과 무관하게 재현된다.
// v0.21 QA: 3막이 세져(체력 곡선) 소심한 봇 판은 8:38에 등대 꺼짐으로 끝났다 → 등대 불빛도 채운다
const sturdy = bot => ({ input: s => { s.player.hearts = s.player.maxHearts; s.lighthouse.hp = s.lighthouse.maxHp; return bot.input(s); }, pickCard: s => bot.pickCard(s) });

const finite = item => Number.isFinite(item.x) && Number.isFinite(item.y);

test('맡기기는 겹치지 않는다: bankStart마다 정확히 한 번 폭발 또는 조용한 맡기기, 판 요약 banks와 일치', () => {
  for (const name of Object.keys(STRATEGIES)) {
    for (const seed of [101, 202, 303]) {
      const state = startNight({ seed, firstNight: false });
      let open = false;
      let starts = 0;
      playUntil(state, createBot(STRATEGIES[name]), () => false, 600, (s, events) => {
        for (const e of events) {
          if (e.type === 'bankStart') { assert.equal(open, false, `${name}/${seed} 맡기기 중복 시작 t=${e.t}`); open = true; starts++; }
          if ((e.type === 'burst' && !e.echo) || e.type === 'bankQuiet') { assert.equal(open, true, `${name}/${seed} 시작 없는 해소`); open = false; }
        }
      });
      if (state.result === 'dawn') assert.equal(starts, runSummary(state).banks, `${name}/${seed}`);
    }
  }
});

test('주민 영구 소실 0건: 본 적 있는 주민은 끝날 때 줄·줄 밖·등대(맡김) 중 하나에 있다', () => {
  for (const name of ['timid', 'greedy']) {
    const state = startNight({ seed: 404, firstNight: false });
    const known = new Set();
    playUntil(state, createBot(STRATEGIES[name]), () => false, 600, s => {
      for (const v of s.line) known.add(v);
      for (const v of s.lost) known.add(v);
    });
    // v0.19(Core-C): 도둑 부엉이가 가장자리 밖으로 채 간 주민(stolen)은 설계상 잃는다(stats.stolen으로 센다). 매달린 채 판이 끝난 주민(carried)도 뺀다.
    const missing = [...known].filter(v => v.status !== 'absorbing' && v.status !== 'stolen' && v.status !== 'carried' && !state.line.includes(v) && !state.lost.includes(v));
    assert.equal(missing.length, 0);
    assert.equal([...known].filter(v => v.status === 'stolen').length, state.stats.stolen, '잃은 주민 = 부엉이가 채 간 수');
  }
});

test('보스 돌진 중 맡기면 줄이 비어 돌진이 주민을 떨어뜨리지 않고, 폭발 경직이 돌진을 끊는다', () => {
  const state = startNight({ seed: 606, firstNight: false });
  const bot = sturdy(createBot(STRATEGIES.timid));
  // v0.22: 장수풍뎅이는 3막(왕거미를 쓰러뜨린 뒤)에만 온다. 소심한 봇은 막 보스를 잘 못 잡으니, 1막 앞부분에서 3막으로 옮겨 바로 부른다
  playUntil(state, bot, s => s.t >= 100);
  state.act = 3;
  state.director.actStarts[2] = 40;
  state.director.actStarts[3] = state.t;
  spawnBoss(state);
  armActBoss(state, state.boss);
  playUntil(state, bot, s => s.boss && s.boss.state === 'walk');
  // v0.23: 1:30 작은 포획자가 빠져 판 흐름이 바뀌자 이 순간 봇의 맡기기가 진행 중인 시드가 됐다. 그 폭발 경직이 아래 돌진 예고를 끊었다.
  // 맡기기가 끝날 때까지 기다린 뒤 장면을 놓고, 보스는 걷기·경직 없음으로 둔다(검사 뜻 그대로: 돌진 중에 맡기기를 시작한다)
  playUntil(state, bot, s => !s.lighthouse.pending && !s.lighthouse.absorbing.length);
  clearWorld(state);
  // 봇이 고른 '넓은 등대' 카드 때문에 피오 시작 위치가 이미 등대 원 안이 되지 않게 원 크기를 기본값으로 돌린다.
  state.cards.owned.wideLight = 0;
  state.lighthouse.radius = 90;
  state.lighthouse.charge = 1;
  const boss = state.boss;
  boss.state = 'walk';
  boss.stagger = 0;
  // 피오를 등대 바로 밖에 두고, 보스가 피오를 향해 돌진하게 한 뒤 등대로 들어간다.
  state.player.x = state.lighthouse.x;
  state.player.y = state.lighthouse.y + 100;
  giveLine(state, 4);
  boss.x = state.lighthouse.x;
  boss.y = state.lighthouse.y - 250;
  boss.chargeTimer = 0;
  for (let i = 0; i < 4 * 60 && boss.state !== 'charge'; i++) { stepNight(state, STEP, { x: 0, y: 0 }); drainEvents(state); }
  assert.equal(boss.state, 'charge');
  const drops = state.stats.drops;
  run(state, 0.8, s => toward(s, s.lighthouse));
  assert.ok(state.stats.banks >= 1 || state.lighthouse.pending, '돌진 중 맡기기 시작');
  assert.equal(state.stats.drops, drops, '맡긴 주민은 돌진에 떨어지지 않는다');
  assert.notEqual(boss.state, 'charge');
});

test('보스 격파 뒤 누리가 (인위적으로) 떨어져도 되찾아 새벽까지 갈 수 있다', () => {
  const state = startNight({ seed: 1111, firstNight: false });
  const bot = sturdy(createBot(STRATEGIES.balanced));
  // v0.21: 보스가 9:00에 온다(옛 기본 600초 안에는 보스전이 끝나지 않는다).
  // v0.33: 등대 원을 기본 크기로 둔다. 보스를 넓어진 원 안에서 잡으면 누리가 곧바로 등대에 들어가 이겨 버려서 떨어뜨릴 수가 없다
  playUntil(state, bot, s => s.boss?.state === 'dead', 900, s => { s.cards.owned.wideLight = 0; s.lighthouse.radius = 90; });
  assert.equal(state.boss.state, 'dead');
  assert.equal(state.enemies.length, 0, '격파 시 남은 적은 모두 흩어진다(자연 경로로는 누리를 떨어뜨릴 적이 없다)');
  const nuri = state.line[0];
  assert.equal(nuri.named, 'nuri');
  run(state, 0.5);
  const biter = spawnEnemy(state, 'biter', nuri.x - 20, nuri.y, { hp: 1e6 });
  for (let i = 0; i < 120 && !state.lost.includes(nuri); i++) {
    // 매 틱 누리 바로 왼쪽에서 오른쪽으로 돌진시킨다(인위적 배치: 자연 경로에는 적이 없다).
    Object.assign(biter, { x: nuri.x - 20, y: nuri.y, state: 'dash', timer: 0.3, dirX: 1, dirY: 0, hitDone: false, stun: 0 });
    stepNight(state, STEP, { x: 0, y: 0 });
    drainEvents(state);
  }
  assert.ok(state.lost.includes(nuri), '누리 떨어짐');
  biter.dead = true;
  run(state, 30); // 가만히 있으면 근처에서 다시 붙거나(피오 옆) 웅크린다 — 사라지지 않는다
  assert.ok(state.line.includes(nuri) || (state.lost.includes(nuri) && nuri.status !== 'dropped'), `누리 상태 ${nuri.status}`);
  assert.equal(state.enemies.length, 0, '격파 뒤에는 새 적이 생기지 않는다');
  playUntil(state, bot, () => false, 180);
  assert.equal(state.result, 'dawn');
});

test('무작위 입력 퍼즈 10판: 모든 좌표가 유한하고(NaN 없음) 탄·장판·말풍선 배열이 제한된다', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const state = startNight({ seed: seed * 37, firstNight: seed % 2 === 0 });
    let angle = 0;
    let maxShots = 0;
    let maxHazards = 0;
    let maxBubbles = 0;
    for (let i = 0; i < 300 * 60 && state.phase !== 'ended'; i++) {
      if (state.phase === 'cards') chooseCard(state, state.cards.offer[i % state.cards.offer.length].id);
      angle += state.rng.range(-0.3, 0.3);
      const mag = i % 97 < 5 ? 0 : 1;
      stepNight(state, STEP, { x: Math.cos(angle) * mag, y: Math.sin(angle) * mag });
      drainEvents(state);
      if (i % 30 === 0) {
        assert.ok(finite(state.player), `player NaN seed=${seed} t=${state.t}`);
        for (const list of [state.line, state.lost, state.enemies, state.shots]) for (const item of list) assert.ok(finite(item), `NaN seed=${seed} t=${state.t}`);
        if (state.boss) assert.ok(finite(state.boss));
      }
      maxShots = Math.max(maxShots, state.shots.length);
      maxHazards = Math.max(maxHazards, state.hazards.length);
      maxBubbles = Math.max(maxBubbles, state.bubbles.length);
    }
    assert.ok(maxShots < 200, `탄 ${maxShots}`);
    assert.ok(maxHazards < 20, `장판 ${maxHazards}`);
    assert.ok(maxBubbles <= 2, `말풍선 ${maxBubbles}`);
  }
});

test('적 상한: 나방은 200에서 멈추고, 비나방 포함 전체도 크게 넘지 않는다', () => {
  const state = startNight({ seed: 77, firstNight: false });
  // v0.19: 맡기지 않아도 빛 방울로 레벨이 올라 무기가 늘면(회전 등불 등) 혼잡 구간이 재현되지 않는다.
  // 이 검사는 적 상한만 보므로 예전처럼 성장 없는 피오로 둔다(마지막 레벨 = 레벨업 창 없음).
  state.level = LIGHT_LEVELS.length + 1;
  let peak = 0;
  // v0.19(Core-C): 무입력이면 빛갉이가 등대를 꺼뜨려 판이 끝나므로 등대 불빛도 채운다.
  // v0.21(Core-R): 10분 판(보스 9:00)이라 나방 정점도 늦다 → 보스 예고(8:50)까지 본다. 막 선물 카드 창은 무기가 아닌 카드로 고른다
  // (무기가 늘면 혼잡 구간이 재현되지 않는다).
  for (let i = 0; i < TIMELINE.bossWarning * 60 && state.phase !== 'ended'; i++) {
    state.player.hearts = 5;
    state.lighthouse.hp = state.lighthouse.maxHp;
    if (state.phase === 'cards') chooseCard(state, (state.cards.offer.find(card => card.cat !== 'weapon' && card.cat !== 'lighthouse' && card.id !== 'firework') || state.cards.offer[0]).id);
    stepNight(state, STEP, { x: 0, y: 0 });
    drainEvents(state);
    peak = Math.max(peak, state.enemies.length);
  }
  assert.ok(peak >= 190, `혼잡 구간 재현 ${peak}`);
  // v0.19(Core-C): 나방은 상한 200에서 멈추고, 나방이 아닌 적(빛갉이 무리·밤송이·사과·애벌레·부엉이·우두머리·중간 보스·꼬리물이·재덩이)은 그 위로 60까지 둔다
  assert.ok(peak <= 200 + 60, `적 최대 ${peak}`);
});

test('D4 수정: 긴 보스전에서도 줄 밖 주민(state.lost)이 끝없이 늘지 않는다(갇힌 주민 상한 4명)', () => {
  const state = startNight({ seed: 7, firstNight: false });
  for (let i = 0; i < 900 * 60 && state.phase !== 'ended'; i++) {
    state.player.hearts = 5;
    state.lighthouse.hp = state.lighthouse.maxHp; // v0.19(Core-C): 빛갉이에 등대가 꺼지지 않게(긴 보스전까지 가게)
    if (state.boss) state.boss.hp = state.boss.maxHp;
    if (state.phase === 'cards') chooseCard(state, state.cards.offer[0].id);
    stepNight(state, STEP, { x: Math.sin(i / 300), y: Math.cos(i / 410) });
    drainEvents(state);
  }
  assert.ok(state.lost.length <= 30, `줄 밖 주민 ${state.lost.length}`);
});

test('D3 수정: 첫 판 무입력도 60초 안에 모든 안내 단계를 지난다(설계 §11)', () => {
  const state = startNight({ seed: 3, firstNight: true });
  // v0.21(Core-R): 첫 1분 나방이 ×0.5 → ×0.6(설계 §3.5)이라 서 있기만 해도 자동 사격 처치의 빛 방울로 첫 문턱(빛 3)에 닿아
  // 카드 창이 열릴 수 있다. 카드 창은 안내 잠금이 아니라 고르면 닫히는 창이므로 열리면 첫 장을 고른다.
  run(state, 60, s => { if (s.phase === 'cards') chooseCard(s, s.cards.offer[0].id); return { x: 0, y: 0 }; });
  assert.equal(state.tutorial.done, true, `단계 ${state.tutorial.step}, 문구 ${state.tutorial.hint}`);
});

test('첫 판에서 맡기지 않아도 게임은 잠기지 않는다: 60초 뒤 주민 무리가 나타난다', () => {
  const state = startNight({ seed: 3, firstNight: true });
  // v0.22 QA 2차: 기본 피해가 낮아져 나방이 피오 곁에서 쓰러지고, 가만히 서 있어도 빛 방울을 주워 26초에 레벨 2 카드 창이 열린다.
  // 카드 창은 판 시계를 멈추므로(아무도 고르지 않으면 60초가 오지 않는다) 첫 카드를 골라 넘긴다. 이 검사는 '맡기지 않아도 무리가 나온다'만 본다.
  const pickFirst = s => { if (s.phase === 'cards') chooseCard(s, s.cards.offer[0].id); };
  run(state, 30, s => { pickFirst(s); return { x: 0, y: 0 }; });
  state.player.hearts = 5;
  run(state, 31, s => { pickFirst(s); s.player.hearts = 5; return { x: 0, y: 0 }; });
  assert.ok(state.t > 60, `판 시계 ${state.t.toFixed(1)}`);
  assert.ok(state.lost.filter(v => v.cluster && v.cluster !== 'caged').length >= 2, '무리 생성');
});

// D2 판정(PM): 예고 0.9초 규칙은 공격 패턴(꼬리물이 돌진·내려찍기·재 비·보스 돌진)에 적용한다.
// 다가오는 적의 몸통 접촉은 보이는 위협으로 두되, 맞으면 주변을 밀어내 연속 피격을 막는다.
test('D2 판정: 공격 패턴 피해는 모두 같은 종류의 예고가 0.9초 이상 앞서고, 접촉 피해 뒤에는 밀어내기가 따른다', () => {
  // v0.19(Core-C): 가시(spine)는 밤송이 부풂(0.8초)·왕밤송이 가시 고리·소용돌이 예고 뒤 날아와 닿고, 구르기(kingBurrRoll)는 예고선(1.1초) 뒤다.
  // 새 적의 몸통 접촉(밤송이·사과·애벌레·왕밤송이)은 접촉 피해다.
  // v0.21(Core-R): 도깨비불 터짐(wisp)은 심지 고리(wispBlink, 0.9초) 뒤, 멧돼지 돌진(boarCharge)은 예고선(boarAim, 0.9초) 뒤다.
  // 밤거미·새끼 거미·멧돼지(걷기)·왕거미의 몸통은 접촉 피해다(거미줄 판과 왕거미 실 당기기는 하트를 깎지 않는다).
  const kindOf = { biterDash: 'biter', slam: 'slam', ash: 'ash', charge: 'charge', spine: 'spine', kingBurrRoll: 'kingBurrRoll', wisp: 'wisp', boarCharge: 'boarCharge', leap: 'leap', skyStar: 'skyStar' }; // v0.27 leap = 막 보스 내려찍기(빨간 원 1초)
  const contact = new Set(['moth', 'biter', 'lump', 'burr', 'apple', 'worm', 'kingBurr', 'spider', 'spiderling', 'boar', 'queenSpider']);
  const pseudo = { burrCharge: 'spine', midbossNovaCharge: 'spine', midbossSpiralCharge: 'spine', midbossCharge: 'kingBurrRoll', wispBlink: 'wisp', boarAim: 'boarCharge' };
  for (const seed of [101, 202, 303]) {
    const state = startNight({ seed, firstNight: false });
    const telegraphs = [];
    let pulses = 0;
    playUntil(state, createBot(STRATEGIES.balanced), () => false, 600, (s, events) => {
      for (const e of events) {
        if (e.type === 'telegraph') telegraphs.push(e);
        if (pseudo[e.type]) telegraphs.push({ kind: pseudo[e.type], t: e.t });
        if (e.type === 'hurtPulse') pulses++;
        if (e.type !== 'playerHit') continue;
        if (contact.has(e.cause)) continue;
        const kind = kindOf[e.cause];
        assert.ok(kind, `알 수 없는 피해 원인 ${e.cause}`);
        const warned = telegraphs.some(t => t.kind === kind && e.t - t.t >= 0.89);
        assert.ok(warned, `${e.cause} 피해(${e.t.toFixed(2)}초) 앞에 0.9초 이상 예고가 없다`);
      }
    });
    assert.equal(pulses, state.stats.heartsLost, '피격마다 밀어내기');
  }
});

test('저장 손상: 깨진 JSON·엉뚱한 타입·음수·무한대는 기본값으로 정규화된다', () => {
  const store = value => ({ getItem: () => value });
  for (const raw of ['{', 'null', '1', '"x"', '[]', 'true', '{"version":2,"runs":9}']) {
    assert.deepEqual(loadProfile(store(raw)), defaultProfile(), raw);
  }
  assert.deepEqual(loadProfile({ getItem: () => { throw new Error('denied'); } }), defaultProfile());
  const p = normalizeProfile({ version: 1, runs: -4, clears: 'Infinity', totalRescued: 'abc', met: 'x', records: { fastestDawn: 'nope', maxLine: -1 }, settings: { music: 0 }, history: 'bad' });
  assert.equal(p.runs, 0);
  assert.equal(p.clears, 0);
  assert.equal(p.totalRescued, 0);
  assert.deepEqual(p.history, []);
  assert.equal(p.records.fastestDawn, null);
  assert.equal(p.settings.music, true, 'false만 끔으로 본다');
  // 판 반영도 손상된 기록 위에서 동작한다
  const state = startNight({ seed: 5, firstNight: false });
  run(state, 5);
  const result = applyRun(normalizeProfile({ version: 1, history: [null, 3, 'x'] }), runSummary(state));
  // v0.12: 손상된 기록 항목(객체가 아닌 것)은 정규화 때 버린다(다음 판 계획이 기록을 읽기 때문).
  assert.equal(result.profile.history.length, 1);
});

test('D7 수정: 메아리 폭발이 다 터진 뒤에 카드가 열린다(카드 뒤 슬로모션 폭발 없음)', () => {
  const state = startNight({ seed: 9, firstNight: false });
  clearWorld(state);
  state.cards.owned.echo = 1;
  state.lighthouse.charge = 1;
  state.light = levelThresholds(state)[0] - 1; // 다음 맡기기에서 레벨업(v0.19: 고정값 2는 옛 첫 문턱 3 기준이었다)
  giveLine(state, 3);
  let echoInCards = false;
  run(state, 4.5, s => {
    if (s.phase === 'cards' && s.lighthouse.echoes.length) echoInCards = true;
    return s.phase === 'playing' && !s.stats.banks ? toward(s, s.lighthouse) : { x: 0, y: 0 };
  });
  assert.equal(state.phase, 'cards');
  assert.equal(echoInCards, false, '카드가 열릴 때 대기 중인 메아리가 없다');
  assert.equal(state.lighthouse.echoes.length, 0);
});
