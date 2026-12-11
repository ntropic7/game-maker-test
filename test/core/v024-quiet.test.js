// v0.24 「조용한 밤」(코어): 판 중 안내 줄 줄이기. 오너 테스트 #5 "너무 자잘한 설명 안 해도 돼. 빨간 범위는 당연히 피하고,
// 특수몹만 설명해 주고 보스도 보스다 이런 설명 필요 없잖아" → PM 지시서 .work/briefs/v024-core.md
// - 뺀 것(지시서 1~16): 보이는 예고(빨간 원·예고선)를 말로 되풀이하는 줄, "지금 할 일" 줄(objective.js)과 겹치는 줄, 자주 반복되는 상태 알림.
// - 남는 것: 사건 진행자 첫 줄·사건 규칙, 핵심 규칙(금빛 문턱·빛 머금기·진화 준비·봉인 규칙), 캐릭터 조작, 이정표·이야기, 첫 판 튜토리얼, 나루.
// - 안내 줄은 판에 영향이 없다(같은 시드 → 같은 판). 뺀 줄 자리의 사건(그림·소리·UI 띠)은 그대로 나온다.
// 봇 판은 줄 수의 증거일 뿐 재미의 증거가 아니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { startNight, stepNight, drainEvents, runSummary, chooseCard, claimChest, STEP } from '../../src/core/sim.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { GROWTH_COPY } from '../../src/core/growthCopy.js';
import { WEAPON_SEALS, META } from '../../src/core/config.js';
import { defaultProfile } from '../../src/save.js';
import { metaFor, buyTraining, unsealWeapon } from '../../src/growth.js';
import { dropChest, nestDrop } from '../../src/core/loot.js';
import { spawnBoss } from '../../src/core/boss.js';
import { makeVillager } from '../../src/core/run.js';
import { run } from './helpers.js';
import { quietNight, placePlayer, addLine, bankAndResolve } from './helpers12.js';

// 뺀 줄(지시서 번호). 같은 글이 다른 길로도 나오면 안 된다.
const GONE_TEXT = Object.freeze([
  '가시 소용돌이다, 멀리 떨어져!', '가시가 퍼진다, 물러나!', '굴러온다, 옆으로!', // 1 중간 보스 패턴 외침
  '석등 뒤로 숨어!', // 2 장수풍뎅이 첫 돌진
  '틈으로 빠져나가!', '등대로 끌고 가!', '옆으로 비켜!', '꼬리를 지켜!', // 3 물결 시작
  '등대가 갉히고 있어!', // 4 빛갉이 경보
  '떨어진 주민을 데리러 가!', // 5 첫 판 떨어짐
  '보스 등에 사람이 갇혔어! 쓰러뜨려서 구해!', // 6 막 보스 경고
  '갇혔던 사람들이 풀려났어! 바로 맡겨!', '갇혔던 사람들 덕에 더 오래 머금어!', '붙잡혔던 사람들이 빛을 보탰어!', // 7 우리 열림·맡김
  '망태 대장이 나타났다!', '우리를 진 큰 나방이야!', '등대로 끌고 와서 맡겨!', // 7 죽은 길(포획자·껍데기 닫힘)
  '금빛 상자가 떨어졌어!', '상자가 떨어졌어!', // 8 상자 떨어짐
  '부엉이가 주민을 채 갔어…', '부엉이가 봉인 상자를 채 갔어…', '야, 그거 내 거야!', '아차, 놓쳤네.', '괘씸한 놈.', // 9 둥지 사라짐
  '상자가 따라와. 놓치지 마!', '상자야, 꼭 붙어 와!', '자, 상자도 실 따라와.', '챙겼다. 가자.', // 10 봉인 상자 줄에 설 때
  '졸개 부르기 전에 잡아!', '빨간 원 밖으로!', '부풀면 물러나!', // 11 우두머리
  '거미줄을 밟으면 느려져!', '고리가 보이면 밖으로 빠져!', '터질 때 적도 휘말려!', '예고선 밖으로! 줄이 끊긴다!', // 12 짐승
  '거미줄 덩이가 쏟아진다, 피해!', '실에 걸리면 끌려가! 옆으로!', '새끼 거미부터 쓸어!', // 12 왕거미 패턴
  '부엉이가 주민을 노려!', '부엉이를 잡으면 주민이 떨어져!', '부엉이를 잡으면 상자가 떨어져!', // 13 부엉이
  '오래 끌면 보스가 성나! 빨라지고 졸개도 늘어.', // 14 성난 보스
  '빛갉이가 등대를 갉아먹어!', // 15 빛갉이 첫 무리
  '꺼진 등롱을 밝혀 봐!', // 16 등롱
]);
const GONE_SET = new Set(GONE_TEXT);
// 뺀 프로필 1회 규칙 줄의 열쇠(판 요약 tipsNew → 저장 profile.tips에 더는 들지 않는다)
const GONE_KEYS = Object.freeze(['elite-moth', 'elite-lump', 'elite-burr', 'v021-spider', 'v021-wisp', 'v021-wispLure', 'v021-boar', 'v021-queenFan', 'v021-queenPull', 'v021-queenSummon', 'owlMark', 'owlGrab', 'owlGrabSeal', 'seen-enrage', 'gnawer', 'lanternHint']);
const tipsOf = events => events.filter(e => e.type === 'tip');
const goneIn = events => tipsOf(events).filter(e => GONE_SET.has(e.text)).map(e => e.text);

// 메타 단계 '초반'(scripts/meta-sim.mjs STAGES.early와 같은 꼴): 하트1·힘2·발걸음1·손놀림1 + 그 캐릭터 첫 봉인 해방, 대장간 열림
function earlyMeta(char) {
  let profile = defaultProfile();
  profile.tutorialDone = true;
  profile.runs = 1;
  profile.meta.shards = 1e6;
  profile.meta.buildings = { ...profile.meta.buildings, training: true, forge: true };
  const seal = WEAPON_SEALS[char].seals[0].id;
  profile.meta.weapons[char].found = [seal];
  for (const [id, n] of [['heart', 1], ['power', 2], ['swift', 1], ['haste', 1]]) {
    for (let i = 0; i < n; i++) profile = buyTraining(profile, id).profile;
  }
  profile = unsealWeapon(profile, char, seal).profile;
  return metaFor(profile, char);
}

// 진행자가 켜진 보통 판을 봇으로 끝까지. 사건은 다 쥐지 않는다(메모리): 안내 줄·사건 종류·안내 줄 밖 사건의 지문만.
// 지문에서 lanternHint(등롱 반짝임, 그림 전용)는 뺀다: 떠 있는 안내 줄이 끝나기를 기다렸다 나오므로 줄이 달라지면 때가 옮겨질 수 있다.
const CHARS = Object.freeze({
  pio: { experiment: null, bot: 'balanced' },
  daol: { experiment: 'weaver', bot: 'threadLoop' },
  dodam: { experiment: 'builder', bot: 'builder' },
});
function botNight(char, seed, event, tipsSeen = {}) {
  const C = CHARS[char];
  const state = startNight({ seed, night: 'orchard', firstNight: false, event, slot80: 'dodam', experiment: C.experiment, difficulty: 'normal', tipsSeen, meta: earlyMeta(char) });
  const bot = createBot(STRATEGIES[C.bot]);
  const tips = [];
  const types = new Set();
  const hash = createHash('sha1');
  while (state.phase !== 'ended' && state.t < 700) {
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    else if (state.phase === 'chest') claimChest(state);
    stepNight(state, STEP, bot.input(state));
    for (const e of drainEvents(state)) {
      types.add(e.type);
      if (e.type === 'tip') tips.push(e);
      else if (e.type !== 'lanternHint') hash.update(JSON.stringify(e));
    }
  }
  return { char, seed, state, tips, types, hash: hash.digest('hex'), summary: runSummary(state) };
}

// 장날 판 셋(피오·다올·도담, 신규 프로필). 지시서 기준: 판당 안내 줄(사건 tip) 20 아래(v0.23 봇 판 평균 56).
let runsMemo = null;
const runs = () => runsMemo || (runsMemo = ['pio', 'daol', 'dodam'].map(char => botNight(char, 1001, 'market')));

test('v0.24 봇 판(피오·다올·도담, 장날, 신규 프로필): 판당 안내 줄 20 아래 · 뺀 줄(1~16)은 한 번도 안 뜬다 · 뺀 규칙 열쇠는 tipsNew에 없다', () => {
  const list = runs();
  const counts = list.map(r => r.tips.length);
  const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
  assert.ok(mean < 20, `판당 안내 줄 ${counts.join(' · ')} (평균 ${mean.toFixed(1)})`);
  for (const r of list) {
    assert.ok(r.state.t > 300, `${r.char}: 장날 뒤까지 간다(${Math.round(r.state.t)}초)`);
    assert.deepEqual(goneIn(r.tips), [], `${r.char}: 뺀 줄`);
    assert.deepEqual(r.summary.tipsNew.filter(key => GONE_KEYS.includes(key)), [], `${r.char}: 뺀 규칙 열쇠`);
    assert.ok(r.tips.filter(e => e.text === GROWTH_COPY.nest.drop.villager).length <= 1, `${r.char}: 주민 둥지 줄은 판에 한 번까지`);
  }
});

test('v0.24 봇 판: 남길 줄은 그대로 뜬다 — 장날 랑 첫 줄 · 구조 목표 달성 · 금빛 문턱 · 빛 머금기 규칙', () => {
  for (const r of runs()) {
    assert.ok(r.tips.some(e => e.speaker === 'rang' && /^장날이다! \d+명 모아 등대로 가자!$/.test(e.text)), `${r.char}: 장날 첫 줄`);
    assert.ok(r.tips.some(e => /^구조 목표 \d+명 달성!$/.test(e.text)), `${r.char}: 구조 목표 달성`);
    assert.ok(r.summary.tipsNew.some(key => key.startsWith('goldRule')), `${r.char}: 금빛 문턱(tipsNew ${r.summary.tipsNew.join(',')})`);
    assert.ok(r.summary.tipsNew.includes('seen-infuse'), `${r.char}: 빛 머금기 규칙`);
  }
});

test('v0.24 봇 판: 뺀 줄 자리의 사건은 그대로 나온다(우리 열림·상자·물결·빛갉이 무리·부엉이·중간 보스 패턴·짐승 예고)', () => {
  const types = new Set(runs().flatMap(r => [...r.types]));
  for (const type of ['cageOpen', 'chestDropped', 'waveStart', 'gnawerGroup', 'owlMark', 'owlGrab', 'midbossNova', 'midbossCharge', 'midbossFanAim', 'midbossPullAim', 'spiderSpit', 'wispBlink', 'boarAim']) {
    assert.ok(types.has(type), `사건 ${type}`);
  }
});

test('v0.24 본 팁이 다 있는 프로필로 같은 시드를 다시: 판 요약(tipsNew 밖)과 안내 줄 밖 사건이 같다 — 안내 줄은 판을 바꾸지 않는다', () => {
  const fresh = runs()[0];
  const seen = Object.fromEntries(fresh.summary.tipsNew.map(key => [key, true]));
  const again = botNight('pio', 1001, 'market', seen);
  assert.ok(again.tips.length < fresh.tips.length, `본 규칙 줄은 다시 안 뜬다(${fresh.tips.length} → ${again.tips.length})`);
  assert.ok(again.summary.tipsNew.every(key => key.startsWith('goldRule')), `금빛 문턱만 다시 센다(#2): ${again.summary.tipsNew.join(',')}`);
  const strip = summary => ({ ...summary, tipsNew: null });
  assert.deepEqual(strip(again.summary), strip(fresh.summary));
  assert.equal(again.hash, fresh.hash, '안내 줄 밖 사건 열');
});

// ── 뺀 줄 하나씩(조용한 밤) ──

test('v0.24 상자 떨어짐(8): 사건 chestDropped만 내고 안내 줄은 없다(보통·금빛 모두)', () => {
  const state = quietNight();
  state.events.length = 0;
  dropChest(state, 300, 300, false);
  dropChest(state, 340, 300, true);
  const events = drainEvents(state);
  assert.deepEqual(events.filter(e => e.type === 'chestDropped').map(e => e.gold), [false, true]);
  assert.deepEqual(tipsOf(events), []);
});

test('v0.24 부엉이 둥지(9): 주민 둥지 줄은 판에 한 번(열쇠 nestDrop) · 사라질 때 줄은 없다(사건 nestGone·stats.stolen은 그대로)', () => {
  const state = quietNight();
  placePlayer(state, 500, 1300);
  state.player.fireCd = 1e9;
  state.events.length = 0;
  const owl = { x: 20, y: 600 }; // 가장자리를 넘은 부엉이 자리(nestDrop은 자리만 읽는다)
  nestDrop(state, owl, makeVillager(state, 500, 600));
  nestDrop(state, owl, makeVillager(state, 500, 640));
  const dropped = drainEvents(state);
  assert.equal(dropped.filter(e => e.type === 'nestDrop').length, 2, '사건은 매번');
  assert.deepEqual(tipsOf(dropped).map(e => e.text), [GROWTH_COPY.nest.drop.villager], '줄은 한 번');
  const later = run(state, META.nest.life + 1);
  assert.deepEqual(later.filter(e => e.type === 'nestGone').map(e => e.seal), [null, null]);
  assert.equal(state.stats.stolen, 2);
  assert.deepEqual(tipsOf(later), []);
});

test('v0.24 장수풍뎅이 첫 돌진(2): 돌등 강조(hintStone)와 예고 사건은 남고 "석등 뒤로 숨어!" 줄은 없다', () => {
  const state = quietNight();
  state.player.inv = 1e9;
  state.player.fireCd = 1e9;
  placePlayer(state, state.lighthouse.x + 260, state.lighthouse.y);
  spawnBoss(state);
  state.events.length = 0;
  const events = run(state, 8);
  assert.ok(events.some(e => e.type === 'telegraph' && e.kind === 'charge'), '돌진 예고');
  assert.equal(state.stats.bossFirstCharge, true);
  assert.ok(Number.isFinite(state.boss.hintUntil), '첫 돌진 돌등 강조');
  assert.deepEqual(goneIn(events), []);
});

test('v0.24 붙잡혔던 사람 맡김(7): 사건 captiveBanked만 내고 안내 줄은 없다', () => {
  const state = quietNight();
  for (const villager of addLine(state, 3)) villager.captive = true;
  const events = bankAndResolve(state);
  const banked = events.find(e => e.type === 'captiveBanked');
  assert.equal(banked?.n, 3);
  assert.deepEqual(goneIn(events), []);
});

test('v0.24 작가 묶음: 뺀 줄의 글 칸은 지웠고, 다른 곳(UI 띠·결과 화면·말풍선)이 쓰는 글은 남는다', () => {
  assert.equal(GROWTH_COPY.enemyTips, undefined, '짐승 안내 줄(12)');
  assert.ok(GROWTH_COPY.defeat && GROWTH_COPY.defeat.boar, '같은 묶음의 결과 화면 원인 한 줄(defeat)은 남긴다');
  assert.equal(GROWTH_COPY.seal.join, undefined, '봉인 상자 줄에 설 때(10)');
  for (const char of ['pio', 'daol', 'dodam']) assert.equal(GROWTH_COPY.seal.by[char].join, undefined, `${char} 줄에 설 때(10)`);
  assert.equal(GROWTH_COPY.seal.grab, undefined, '부엉이가 상자를 처음 채 갈 때(13)');
  assert.ok(GROWTH_COPY.seal.rule && GROWTH_COPY.seal.lost && GROWTH_COPY.seal.fell && GROWTH_COPY.seal.by.pio.lost, '봉인 규칙·잃음(UI 띠)·떨어짐은 남는다');
  assert.deepEqual(Object.keys(GROWTH_COPY.nest.gone), ['villager'], '둥지 사라짐: 주민 글(UI 띠)만 남는다(9)');
  assert.ok(GROWTH_COPY.nest.drop.villager && GROWTH_COPY.nest.drop.seal);
  const v22 = GROWTH_COPY.v22;
  for (const key of ['closeHint', 'captorWarn', 'bossWarn']) assert.equal(v22.shell[key], undefined, `shell.${key}(6·7)`);
  for (const key of ['freed', 'banked']) assert.equal(v22.captive[key], undefined, `captive.${key}(7)`);
  assert.equal(v22.firstSeen.enrage, undefined, '성난 보스 첫 줄(14)');
  assert.ok(v22.firstSeen.cracked && v22.boss.enrage && v22.captive.calls.moru && v22.captive.moru && v22.tutorial.boss, '남는 글');
});
