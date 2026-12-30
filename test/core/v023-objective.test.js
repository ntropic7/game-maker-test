// 「지금 할 일」(src/core/objective.js) · 안내 줄 고르기(src/core/hintPace.js): 순수 함수.
// v0.28: 늘 떠 있던 줄을 없앴다. 지금 안 하면 잃는 것과 판을 끝내는 데 필요한 것만 명사로 뜬다(그 밖에는 null).
// 우선순위(첫 판 안내 → 납치 → 둥지 → 빛갉이 → 진화 → 구조 목표 → 누리) · 1초 안에 흔들리지 않기 · 팁 2.2초 · 위협 팁 먼저
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight } from '../../src/core/sim.js';
import { MISSION } from '../../src/core/config.js';
import { objectiveFor, objectivePace, createObjectivePace, OBJ_HOLD, OBJ_SETTLE } from '../../src/core/objective.js';
import { createHintPace, hintPaceWatch, hintPaceAt, HINT_MIN, HINT_WAIT_MAX } from '../../src/core/hintPace.js';
import { createDraft } from '../../src/core/kit.js';
import { night, clearWorld, giveLine } from './helpers.js';

function calm() {
  const state = night();
  clearWorld(state);
  state.line.length = 0;
  state.wave.warningAt = null;
  state.wave.activeUntil = 0;
  state.lighthouse.charge = 1;
  return state;
}
const keyOf = state => objectiveFor(state)?.key || null;

test('첫 판 안내 단계: 그 단계 글이 그 일을 할 때까지 남는다(손가락 → 나방 → 보리 → 한 명 더 → 등대)', () => {
  const state = startNight({ seed: 3, firstNight: true });
  const seen = [];
  for (const step of ['move', 'moths', 'bori', 'second', 'toLighthouse']) {
    state.tutorial.step = step;
    const obj = objectiveFor(state);
    assert.equal(obj.key, `step:${step}`);
    assert.ok(obj.text.length <= 20, obj.text);
    seen.push(obj.text);
  }
  assert.deepEqual(seen, ['화면을 끌어서 움직이세요', '나방을 잡으세요', '할머니를 구하세요', '주민을 한 명 더 구하세요', '등대로 데려가세요']);
  // 맡긴 뒤(카드 · 자유 단계)와 안내가 끝난 뒤에는 단계 글이 없다
  state.tutorial.step = 'free';
  assert.equal(keyOf(state), null);
  state.tutorial.step = 'move';
  state.tutorial.done = true;
  assert.equal(keyOf(state), null);
});

test('보통 때는 비어 있다: 주민 찾기 · 더 모으기 · 물결 · 보스 처치 같은 줄은 뜨지 않는다(오너 테스트 #8)', () => {
  const state = calm();
  assert.equal(objectiveFor(state), null, '아무 일 없을 때');
  giveLine(state, 5);
  assert.equal(objectiveFor(state), null, '줄이 길 때');
  state.lighthouse.charge = 0.4;
  state.wave.warningAt = state.t;
  assert.equal(objectiveFor(state), null, '충전 중 · 나방 떼');
  for (const kind of ['kingBurr', 'queenSpider', 'beetle']) {
    state.actBoss = { kind, enraged: kind === 'beetle' };
    assert.equal(objectiveFor(state), null, `${kind}: 보스는 화면에 이름과 체력이 있다`);
  }
  state.boss = { type: 'beetle', state: 'walk' };
  assert.equal(objectiveFor(state), null);
});

test('우선순위: 납치 → 둥지 → 빛갉이 → 진화 → 구조 목표 → 누리 · 글은 짧게 시키는 말', () => {
  const state = calm();
  const look = () => { const obj = objectiveFor(state); assert.ok(obj.text.length <= 20 && /요!?$/.test(obj.text), obj.text); return [obj.key, obj.text, obj.tone]; };
  state.nuri = { id: 91, status: 'line' };
  assert.deepEqual(look(), ['nuri', '누리를 등대로 데려가세요!', 'gold']);
  state.stats.banked = MISSION.goal - 12;
  state.dawnBlocked = { since: state.t, need: 12 };
  assert.deepEqual(look(), ['goal', '주민을 12명 더 데려오세요!', 'gold']);
  state.stats.banked = MISSION.goal - 3;
  assert.equal(look()[1], '주민을 3명 더 데려오세요!', '맡길 때마다 줄어든다');
  // 진화 준비(v0.28): 무기 5단계 + 속성 3단계
  state.draft = createDraft({});
  state.cards.owned.split = 5;
  state.cards.owned.flame = 3;
  state.draft.readyAt = state.t;
  assert.deepEqual(look(), ['fuse:split:flame', '등대로 가서 진화하세요!', 'gold']);
  assert.deepEqual(objectiveFor(state).fuse, { weapon: 'split', el: 'flame', name: '화염 섬광포' });
  state.enemies.push({ id: 7, kind: 'gnawer', dead: false, state: 'gnaw' });
  assert.deepEqual(look(), ['gnawer', '등대벌레부터 잡으세요!', 'danger']);
  state.lost.push({ id: 50, nest: { until: state.t + 25 } }, { id: 51, nest: { until: state.t + 25 } });
  assert.deepEqual(look(), ['nest', '납치된 주민을 구하세요!', 'danger']);
  state.enemies.push({ id: 8, kind: 'owl', dead: false, state: 'carry', carrying: { id: 3 } });
  assert.deepEqual(look(), ['owl', '납치된 주민을 구하세요!', 'danger']);
  state.enemies[1].carrying = { id: 4, seal: 'orbit' };
  assert.deepEqual(look(), ['owl:seal', '빼앗긴 상자를 되찾으세요!', 'danger']);
  state.phase = 'dawn';
  assert.equal(objectiveFor(state), null, '새벽 · 쓰러짐 · 끝에는 없다');
});

test('objectivePace: 처음은 바로 · 바뀌려면 새 목표가 0.25초 이어지고 지금 목표가 1초 넘게 보였어야 한다(1초 안에 흔들리지 않는다)', () => {
  const memo = createObjectivePace();
  const a = { key: 'a', text: 'A', tone: 'guide', icon: 'people' };
  const b = { key: 'b', text: 'B', tone: 'guide', icon: 'tower' };
  assert.equal(objectivePace(memo, a, 10), a, '처음은 바로');
  assert.equal(objectivePace(memo, b, 10.1), a);
  assert.equal(objectivePace(memo, b, 10.1 + OBJ_SETTLE + 0.01), a, '1초가 안 됐다');
  assert.equal(objectivePace(memo, b, 10 + OBJ_HOLD + 0.01), b, '1초 뒤 · 0.25초 이어진 새 목표');
  // 깜빡임: b → a → b → a가 0.1초씩 오가면 바뀌지 않는다
  let shown = null;
  const changes = new Set();
  for (let i = 0; i < 30; i++) {
    shown = objectivePace(memo, i % 2 ? a : b, 11.1 + i * 0.1);
    changes.add(shown.key);
  }
  assert.deepEqual([...changes], ['b'], '오가는 목표는 0.25초를 못 채워 그대로');
  // 글만 바뀌어도(구조 목표까지 n명) 같은 규칙
  const n5 = { key: 'goal', text: '5' };
  const n4 = { key: 'goal', text: '4' };
  const memo2 = createObjectivePace();
  objectivePace(memo2, n5, 0);
  assert.equal(objectivePace(memo2, n4, 0.5).text, '5');
  objectivePace(memo2, n4, 0.8);
  assert.equal(objectivePace(memo2, n4, 1.05).text, '4');
  assert.equal(objectivePace(createObjectivePace(), null, 0), null);
});

test('hintPace: 한 번 뜬 팁은 2.2초 남고, 그사이 온 팁은 기다렸다 뜬다 · 위협 팁이 앞에 선다 · 같은 글은 늘린다 · 오래 기다린 팁은 버린다', () => {
  const pace = createHintPace();
  const tip = (text, t, dur = 2.6, tone = null, speaker = null) => ({ text, until: t + dur, tone, speaker });
  const one = tip('하나', 0, 1.0);
  hintPaceWatch(pace, one, 0);
  assert.equal(hintPaceAt(pace, 0).text, '하나');
  assert.equal(hintPaceAt(pace, 1.5).text, '하나', '자기 시간(1초)보다 길게: 2.2초는 남는다');
  const two = tip('둘', 0.5);
  hintPaceWatch(pace, two, 0.5);
  assert.equal(hintPaceAt(pace, 0.6).text, '하나', '보통 팁은 덮지 못한다');
  const three = tip('셋', 0.7, 2.4, 'danger');
  hintPaceWatch(pace, three, 0.7);
  assert.equal(hintPaceAt(pace, 1.9).text, '하나', '위협 팁도 2.2초 안에는 덮지 못한다');
  assert.equal(hintPaceAt(pace, HINT_MIN).text, '셋', '기다리던 위협 팁이 먼저');
  assert.equal(hintPaceAt(pace, HINT_MIN + 1).text, '셋');
  assert.equal(hintPaceAt(pace, HINT_MIN * 2 + 0.01).text, '둘', '그다음 보통 팁');
  // 같은 글이 다시 오면 새로 띄우지 않고 늘린다
  const again = tip('둘', 5, 3);
  hintPaceWatch(pace, again, 5);
  assert.equal(hintPaceAt(pace, 7.5).text, '둘');
  assert.equal(pace.queue.length, 0);
  // 오래 기다린 팁은 버린다
  const busy = createHintPace();
  hintPaceWatch(busy, tip('긴 팁', 0, 30), 0);
  assert.equal(hintPaceAt(busy, 0).text, '긴 팁');
  hintPaceWatch(busy, tip('늦은 팁', 0.1), 0.1);
  assert.equal(hintPaceAt(busy, 1).text, '긴 팁');
  assert.equal(hintPaceAt(busy, HINT_MIN).text, '늦은 팁', '긴 팁은 기다리는 팁이 있으면 2.2초에 물러난다');
  const stale = createHintPace();
  hintPaceWatch(stale, tip('앞', 0, 30), 0);
  hintPaceAt(stale, 0);
  stale.shown.start = 0;
  stale.shown.end = 30;
  hintPaceWatch(stale, tip('뒤', 0.1), 0.1);
  stale.queue[0].at = -10;
  assert.equal(hintPaceAt(stale, HINT_MIN).text, '앞', `${HINT_WAIT_MAX}초 넘게 기다린 팁은 버린다`);
  // 같은 객체의 끝 시각이 당겨지면(도담 연습 성공) 따른다(2.2초는 남는다)
  const short = createHintPace();
  const obj = tip('멈춰 봐', 0, 16);
  hintPaceWatch(short, obj, 0);
  hintPaceAt(short, 0);
  obj.until = 0.5;
  hintPaceWatch(short, obj, 0.4);
  assert.equal(hintPaceAt(short, 1).text, '멈춰 봐');
  assert.equal(hintPaceAt(short, HINT_MIN + 0.01), null);
  // 줄은 두 개까지(위협은 남기고 뒤의 보통 팁부터 버린다)
  const full = createHintPace();
  hintPaceWatch(full, tip('보임', 0, 30), 0);
  hintPaceAt(full, 0);
  for (const [i, tone] of [[1, null], [2, 'danger'], [3, null]]) hintPaceWatch(full, tip(`대기${i}`, 0.1 * i, 2.6, tone), 0.1 * i);
  assert.deepEqual(full.queue.map(q => q.text), ['대기2', '대기1']);
});
