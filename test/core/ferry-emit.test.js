// 사건 계약 회귀(F9, v0.13): 상세(detail)에 type·t가 있어도 사건 이름과 시각을 덮지 못한다.
// - 내보낸 모든 사건의 type은 코어 코드의 emit 이름(또는 직접 넣는 dawnTeaser·runEnd) 가운데 하나다(밤 이름·보스 이름이 사건 type이 되지 않는다).
// - 보스 예고가 진행표 시각에 나온다(v0.19 과수원 4:50 TIMELINE.bossWarning, v0.20 나루도 4:50 FERRY_TIMELINE.bossWarning).
//   나루는 bossWarning·bossArrive·bossRoar·bossPhase2가 제 이름으로 나온다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emit } from '../../src/core/run.js';
import { startNight, stepNight, drainEvents, chooseCard, STEP } from '../../src/core/sim.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { night } from './helpers.js';
import { TIMELINE, FERRY_TIMELINE, ACTS } from '../../src/core/config.js';

const CORE = resolve(dirname(fileURLToPath(import.meta.url)), '../../src/core');
const SOURCES = readdirSync(CORE).filter(f => f.endsWith('.js')).map(f => ({ file: f, text: readFileSync(resolve(CORE, f), 'utf8') }));
const EMIT_NAMES = new Set(SOURCES.flatMap(({ text }) => [...text.matchAll(/emit\(state, '([A-Za-z0-9]+)'/g)].map(m => m[1])));
for (const { text } of SOURCES) for (const m of text.matchAll(/events\.push\(\{ type: '([A-Za-z0-9]+)'/g)) EMIT_NAMES.add(m[1]);
// 조건식 이름: emit(state, open ? 'crossingOpened' : 'crossingClosed', …)
for (const { text } of SOURCES) for (const m of text.matchAll(/emit\(state, [^,'"]*\? '([A-Za-z0-9]+)' : '([A-Za-z0-9]+)'/g)) { EMIT_NAMES.add(m[1]); EMIT_NAMES.add(m[2]); }

test('emit: 상세의 type·t는 사건 이름·시각을 덮지 못하고, 나머지 상세는 그대로 실린다', () => {
  const state = night();
  state.t = 12.5;
  state.events.length = 0;
  emit(state, 'bossWarning', { type: 'heron', t: -1, boss: 'heron', x: 3 });
  assert.deepEqual(state.events.at(-1), { type: 'bossWarning', t: 12.5, boss: 'heron', x: 3 });
});

test('코어 코드의 emit 상세에 type 키가 없다(넣으면 조용히 버려진다 — 보스 종류는 boss로)', () => {
  const offenders = [];
  for (const { file, text } of SOURCES) {
    for (const m of text.matchAll(/emit\(state, '([A-Za-z0-9]+)', \{([^}]*)\}/g)) if (/(^|[\s,{])type\s*:/.test(m[2])) offenders.push(`${file}: ${m[1]}`);
  }
  assert.deepEqual(offenders, []);
  assert.ok(EMIT_NAMES.has('bossWarning') && EMIT_NAMES.has('heronSoaked') && EMIT_NAMES.has('dawnTeaser'), `이름 ${EMIT_NAMES.size}개`);
});

function playAll(options, { phase2At = null } = {}) {
  const state = startNight({ seed: 101, firstNight: false, ...options });
  const bot = createBot(STRATEGIES.balanced);
  const events = [];
  let guard = 0;
  while (state.phase !== 'ended' && guard++ < 60 * 700) {
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    stepNight(state, STEP, bot.input(state));
    events.push(...drainEvents(state));
    if (state.player.hearts < 2) state.player.hearts = state.player.maxHearts; // 보스전까지 보장
    if (state.lighthouse.hp < state.lighthouse.maxHp * 0.5) state.lighthouse.hp = state.lighthouse.maxHp; // v0.21 QA: 3막이 세져 봇 판이 8:00에 등대 꺼짐으로 끝났다 → 등대도 채운다
    if (phase2At !== null && state.boss && state.boss.state !== 'enter' && state.boss.state !== 'dead' && !state.boss.phase2 && state.t >= phase2At) state.boss.hp = state.boss.maxHp * 0.49;
  }
  return { state, events };
}

test('봇 한 판(과수원 장날 · 나루 풀린 배다리): 모든 사건 type은 emit 이름이고, 보스 사건이 제 이름·시각으로 나온다', () => {
  const orchard = playAll({ night: 'orchard', event: 'market', slot80: 'dodam' }, { phase2At: 235 });
  const ferry = playAll({ night: 'ferry', event: 'fogBridge', slot80: 'neoul', firstVisit: true }, { phase2At: 235 });
  for (const [label, run] of [['과수원', orchard], ['나루', ferry]]) {
    const unknown = [...new Set(run.events.map(e => e.type))].filter(type => !EMIT_NAMES.has(type));
    assert.deepEqual(unknown, [], `${label}: emit 이름이 아닌 사건 type`);
    const warning = run.events.filter(e => e.type === 'bossWarning');
    assert.equal(warning.length, 1, `${label}: bossWarning 1번`);
    // v0.19(Core-C): 과수원 보스가 5:00으로 옮겨져 예고는 290초. v0.20(Core-N): 나루도 v0.19 장면표로 옮겨 290초(옛 210초)
    // v0.22(Core-A): 과수원은 막이 보스를 쓰러뜨려야 넘어가므로 예고는 3막 시작 + 1:30(명목 530 − 440)
    const warnAt = run === orchard ? run.state.director.actStarts[3] + (TIMELINE.bossWarning - ACTS[2].at) : FERRY_TIMELINE.bossWarning;
    assert.ok(warning[0].t >= warnAt && warning[0].t < warnAt + 2 / 60, `${label}: ${warnAt}초 경고(t=${warning[0].t})`);
    for (const type of ['bossArrive', 'bossRoar', 'bossPhase2']) assert.ok(run.events.some(e => e.type === type), `${label}: ${type}`);
    assert.ok(run.events.filter(e => e.type === 'tip' || e.type === 'bubble').every(e => typeof e.text === 'string'));
  }
  assert.equal(orchard.events.find(e => e.type === 'bossWarning').boss, 'beetle');
  assert.equal(ferry.events.find(e => e.type === 'bossWarning').boss, 'heron');
  assert.equal(ferry.events.find(e => e.type === 'bossArrive').boss, 'heron');
  // v0.20(Core-N): 나루 해오라기도 5:00(옛 3:40 = 220초)
  assert.ok(Math.abs(ferry.events.find(e => e.type === 'bossArrive').t - FERRY_TIMELINE.bossArrive) < 0.05);
  // 새벽 예고: 밤마다 다른 곳(과수원 → 안개 나루, 나루 → 새벽 언덕)
  for (const [run, place] of [[orchard, '안개 나루'], [ferry, '새벽 언덕']]) {
    const teaser = run.events.find(e => e.type === 'dawnTeaser');
    if (run.state.result === 'dawn') {
      assert.ok(teaser, '새벽이면 예고가 나온다');
      assert.equal(teaser.place, place);
      assert.equal(teaser.night, run.state.night.id);
    }
  }
});
