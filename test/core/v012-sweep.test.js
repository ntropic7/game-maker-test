// v0.12 봇 판 스캔: 결정성(새 필드 포함), 불변식(예고 없는 공격 피해 0, 주민 영구 소실 0, NaN 0, 금빛 문턱 위반 0,
// 첫 판 0~60초 예고·팁 0, 사건 수명주기 1회씩), 사건 중·뒤 보스 강제 등장에도 충돌 없음.
// 봇 판은 완주 가능성과 분포의 증거일 뿐 재미의 증거가 아니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP } from '../../src/core/sim.js';
import { spawnBoss } from '../../src/core/boss.js';
import { STRATEGIES } from '../../src/core/bot.js';
import { EVENTS, GOLD, MISSION } from '../../src/core/config.js';
import { playBot, thresholds } from './helpers12.js';

const finite = item => Number.isFinite(item.x) && Number.isFinite(item.y);
// v0.19(Core-C): 가시(spine)는 밤송이 부풂·왕밤송이 가시 고리·소용돌이 예고 뒤 날아와 닿고, 구르기(kingBurrRoll)는 예고선 뒤다(PSEUDO_TELEGRAPH).
// v0.21(Core-R): 도깨비불 터짐(wisp)은 심지 고리(wispBlink, 0.9초) 뒤, 멧돼지 돌진(boarCharge)은 예고선(boarAim, 0.9초) 뒤다.
// v0.40: 왕거미의 실(thread)은 끌어당기는 대신 채찍이 되었다. 예고선(midbossPullAim, 1초) 뒤다.
// 밤거미·새끼 거미·멧돼지(걷기)·왕거미 몸통은 접촉 피해다.
const ATTACK_KIND = { biterDash: 'biter', slam: 'slam', ash: 'ash', charge: 'charge', spine: 'spine', kingBurrRoll: 'kingBurrRoll', wisp: 'wisp', boarCharge: 'boarCharge', leap: 'leap', skyStar: 'skyStar', thread: 'thread' };
const PSEUDO_TELEGRAPH = { burrCharge: 'spine', midbossNovaCharge: 'spine', midbossSpiralCharge: 'spine', midbossCharge: 'kingBurrRoll', wispBlink: 'wisp', boarAim: 'boarCharge', midbossPullAim: 'thread' };
const CONTACT = new Set(['moth', 'biter', 'lump', 'burr', 'apple', 'worm', 'kingBurr', 'spider', 'spiderling', 'boar', 'queenSpider']); // D2 판정: 다가오는 몸통 접촉은 예고 문법 대상이 아니다

// 한 판을 돌리며 불변식을 모은다. 위반은 문자열로 돌려준다(한 번에 모두 보이게).
export function audit(strategy, seed, options = {}, hook = null, maxSeconds = 900) {
  const known = new Set();
  const telegraphs = [];
  const problems = [];
  const lifecycle = { eventAnnounce: [], eventStart: [], eventEnd: [] };
  const kidIndex = [];
  let kidHomes = 0;
  let steps = 0;
  let dawnAt = null;
  // v0.19: 보스전이 길어져(돌등을 안 쓰는 봇은 2~4분) 판 끝까지 900초(틱 수)를 준다(옛 기본 700)
  const { state, summary } = playBot(strategy, seed, options, (s, events) => {
    hook?.(s, events);
    steps++;
    for (const v of s.line) known.add(v);
    for (const v of s.lost) known.add(v);
    for (const e of events) {
      if (e.type === 'telegraph') telegraphs.push(e);
      if (PSEUDO_TELEGRAPH[e.type]) telegraphs.push({ kind: PSEUDO_TELEGRAPH[e.type], t: e.t });
      if (e.type === 'kidHome') kidHomes++;
      if (e.type === 'kidFound') kidIndex.push(e.index);
      if (e.type === 'dawn') dawnAt = e.t;
      if (lifecycle[e.type]) lifecycle[e.type].push(e.t);
      if (e.type === 'cardsOffered' && dawnAt !== null) problems.push(`새벽 뒤 카드 창 t=${e.t}`);
      if (e.type === 'playerHit' && !CONTACT.has(e.cause)) {
        const kind = ATTACK_KIND[e.cause];
        if (!kind) problems.push(`알 수 없는 피해 원인 ${e.cause}`);
        else if (!telegraphs.some(t => t.kind === kind && e.t - t.t >= 0.89)) problems.push(`예고 없는 ${e.cause} 피해 t=${e.t.toFixed(2)}`);
      }
      if (s.firstNight && e.t < 60 && (e.type.startsWith('preview') || (e.type === 'tip' && e.key))) problems.push(`첫 판 60초 전 ${e.type}${e.key ? `:${e.key}` : ''} t=${e.t.toFixed(1)}`);
    }
    if (steps % 30 === 0) {
      const lists = [[s.player], s.line, s.lost, s.enemies, s.shots, s.hazards, s.nets, s.boss ? [s.boss] : []];
      for (const list of lists) for (const item of list) if (!finite(item)) problems.push(`NaN ${item.kind || item.named || 'item'} t=${s.t.toFixed(1)}`);
      const p = s.lighthouse.preview;
      if (![p.n, p.R, p.K].every(Number.isFinite)) problems.push(`예고 NaN t=${s.t.toFixed(1)}`);
    }
  }, maxSeconds);
  // 주민 영구 소실: 본 적 있는 주민은 줄·줄 밖·등대(맡김)·집(손주) 중 하나에 있다
  // v0.19(Core-C): 도둑 부엉이가 채 간 주민(stolen, stats.stolen으로 센다)과 판이 끝날 때 매달려 있던 주민(carried)은 뺀다
  const missing = [...known].filter(v => v.status !== 'absorbing' && v.status !== 'homing' && v.status !== 'stolen' && v.status !== 'carried' && !state.line.includes(v) && !state.lost.includes(v));
  if (missing.length) problems.push(`사라진 주민 ${missing.length}명`);
  const stolen = [...known].filter(v => v.status === 'stolen').length;
  if (stolen !== (summary.stolen || 0)) problems.push(`채 간 주민 ${stolen} ≠ stolen ${summary.stolen}`);
  const homed = [...known].filter(v => v.status === 'homing' && !state.lost.includes(v)).length;
  if (homed !== kidHomes) problems.push(`집에 간 손주 ${homed} ≠ kidHome ${kidHomes}`);
  // 금빛 문턱
  const th = thresholds(state.firstNight);
  for (const g of summary.goldLog) {
    // 예고 약속(금빛 예고 뒤 1.5초 안에 들어감)으로 된 금빛은 K가 문턱 아래일 수 있다. 사람 문턱은 지켜야 한다.
    if (!g.kidsAll && !g.promised && (g.n < th.n || g.k < th.k)) problems.push(`문턱 미달 금빛 n=${g.n} K=${g.k}`);
    if (g.promised && g.n < th.n) problems.push(`약속 금빛인데 사람 미달 n=${g.n}`);
    if (g.tier === 'dazzling' && !(g.n >= GOLD.dazzlingN && g.k >= GOLD.dazzlingK)) problems.push(`눈부신 문턱 미달 n=${g.n} K=${g.k}`);
  }
  const goldBanks = summary.bankLog.filter(b => b.tier === 'gold' || b.tier === 'dazzling').length;
  if (goldBanks !== summary.golds) problems.push(`bankLog 금빛 ${goldBanks} ≠ golds ${summary.golds}`);
  if (summary.bankLog.some(b => !b.burst && b.tier !== 'quiet')) problems.push('충전 안 된 맡기기의 등급');
  // 사건 수명주기: 예고(보스가 없을 때)·시작·끝이 정해진 시각에 정확히 한 번씩
  if (state.event) {
    const bossBeforeAnnounce = state.stats.bossAt !== null && state.stats.bossAt < EVENTS.announceAt;
    if (!bossBeforeAnnounce) {
      // v0.26: 끝 시각은 사건마다(state.event.endAt, 장날 40초 · 손주 45초)이고, 등대가 빨아들이는 맡기기가 있으면 그 정산(1초)까지 기다린다
      for (const [type, at, slack] of [['eventAnnounce', EVENTS.announceAt, 2 * STEP], ['eventStart', EVENTS.startAt, 2 * STEP], ['eventEnd', state.event.endAt, 1.1]]) {
        const list = lifecycle[type];
        const reached = summary.time >= at + 1 + slack;
        if (reached && (list.length !== 1 || list[0] < at || list[0] > at + slack)) problems.push(`${type} ${list.map(t => t.toFixed(2))}`);
        if (!reached && list.length > 1) problems.push(`${type} 중복`);
      }
    }
  } else if (Object.values(lifecycle).some(list => list.length)) {
    problems.push('사건 없는 판의 사건 신호');
  }
  if (kidIndex.some((index, i) => index !== i + 1)) problems.push(`kidFound 번호 ${kidIndex}`);
  return { state, summary, problems };
}

test('결정성: 같은 시드·같은 옵션이면 v0.12 새 필드를 포함한 요약이 같다(유인 봇 × 장날·손주들·첫 판)', () => {
  for (const options of [{ firstNight: false, event: 'market', slot80: 'dodam' }, { firstNight: false, event: 'grandkids', slot80: 'rang' }, { firstNight: true }]) {
    const a = playBot('lure', 2026, options).summary;
    const b = playBot('lure', 2026, options).summary;
    assert.deepEqual(a, b, JSON.stringify(options));
    for (const key of ['golds', 'dazzling', 'maxK', 'goldLog', 'evolved', 'goldGifts', 'wicks', 'event', 'slot80', 'tipsNew']) assert.ok(key in a, `요약에 ${key}`);
  }
  // 시드가 다르면 다른 판
  assert.notDeepEqual(playBot('lure', 2027, { firstNight: false, event: 'market' }).summary.bankLog, playBot('lure', 2026, { firstNight: false, event: 'market' }).summary.bankLog);
});

test('불변식 스캔: 5전략 × (장날·손주들) + 첫 판 2판, 위반 0건', () => {
  const report = [];
  for (const strategy of Object.keys(STRATEGIES)) {
    for (const event of ['market', 'grandkids']) {
      // v0.33: 마지막 보스의 1단계 체력을 올렸다(BOSS.stepHp). 옛 무기 규칙으로 도는 소심한 봇은 1,060초쯤에 이긴다
      const { problems, summary } = audit(strategy, 303, { firstNight: false, event, slot80: 'dodam' }, null, 1200);
      report.push(...problems.map(p => `${strategy}/${event}: ${p}`));
      assert.ok(summary.result === 'dawn' || summary.result === 'fallen', `${strategy}/${event} 끝남`);
    }
  }
  for (const strategy of ['lure', 'balanced']) {
    const { problems } = audit(strategy, 404, { firstNight: true });
    report.push(...problems.map(p => `${strategy}/첫 판: ${p}`));
  }
  assert.deepEqual(report, []);
});

// v0.19: 판 중 사건이 3:20 예고 · 3:30 시작 · 4:02 끝으로 옮겨졌다. 예전 고정 시각(135·150·175초 = 예고 중·진행 중·끝난 뒤)은
// 이제 모두 예고 전이라(보스가 있으면 사건이 열리지 않는다) 같은 세 구간을 사건 시각에 맞춰 잡는다.
const DURING_ANNOUNCE = EVENTS.announceAt + 5;
const DURING_ACTIVE = EVENTS.startAt + 10;
const AFTER_END = EVENTS.startAt + Math.max(EVENTS.market.duration, EVENTS.grandkids.duration) + 3; // v0.26 사건마다 길이
test('사건 중·뒤 보스 강제 등장(예고 중·진행 중·끝난 뒤)과 장날 중 보스 격파에도 충돌·NaN·잠금 없이 끝난다', () => {
  const report = [];
  for (const event of ['market', 'grandkids']) {
    for (const at of [DURING_ANNOUNCE, DURING_ACTIVE, AFTER_END]) {
      // v0.22 QA 2차: 장수풍뎅이 체력 ×2.8 → ×4.6(57,500)이라 4:55에 억지로 부른 보스를 유인 봇이 900초 안에 못 잡는다(905초에 끝남) → 1500초까지 본다
      const { problems, summary, state } = audit('lure', 909, { firstNight: false, event, slot80: 'dodam' }, s => {
        if (!s.boss && s.t >= at) {
          s.director.bossWarned = true;
          spawnBoss(s);
        }
      }, 1500);
      report.push(...problems.map(p => `${event}@${at}: ${p}`));
      assert.equal(state.phase, 'ended', `${event}@${at} 끝남(${summary.result} ${summary.time}s)`);
      if (summary.time > state.event.endAt + 2.2) assert.equal(state.event.stage, 'done', `${event}@${at}: 사건이 끝까지 진행`);
    }
  }
  // 장날 진행 중 보스를 쓰러뜨리면 남은 장날 나방도 흩어지고 새로 생기지 않는다
  let checked = false;
  const { problems, state } = audit('lure', 909, { firstNight: false, event: 'market', slot80: 'dodam' }, (s, events) => {
    if (!s.boss && s.t >= DURING_ACTIVE) {
      s.director.bossWarned = true;
      spawnBoss(s);
      s.boss.state = 'walk';
    }
    if (s.boss && s.boss.state !== 'dead' && s.t >= DURING_ACTIVE + 10) {
      s.boss.hp = 0;
      // v0.21: 구조 목표가 90이라 4:30 무렵엔 모자라 새벽이 막힌다(막힌 동안은 일부러 나방이 다시 온다). 이 검사는 격파 뒤 장날 나방만 보므로 목표는 채운다.
      s.stats.banked = Math.max(s.stats.banked, MISSION.goal);
    }
    if (!checked && events.some(e => e.type === 'bossDefeated')) {
      checked = true;
      assert.equal(s.enemies.filter(e => !e.dead).length, 0, '격파 시 장날 나방도 흩어짐');
    }
    if (checked && s.phase === 'playing') assert.equal(s.enemies.filter(e => e.goal === 'market' && !e.dead).length, 0, '격파 뒤 장날 나방 없음');
  });
  assert.ok(checked, '장날 중 보스 격파');
  report.push(...problems.map(p => `market 격파: ${p}`));
  assert.equal(state.result, 'dawn');
  assert.deepEqual(report, []);
});
