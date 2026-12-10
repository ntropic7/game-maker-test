// v0.23 「지금 할 일」(UI 팀, src/core/objective.js) · 안내 줄 고르기(src/core/hintPace.js): 순수 함수.
// 우선순위(첫 판 안내 → 부엉이 → 빛갉이 → 누리/구조 목표(새벽 조건) → 막 보스 → 물결 → 줄) · 1초 안에 흔들리지 않기 · 팁 2.2초 · 위협 팁 먼저
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight } from '../../src/core/sim.js';
import { MISSION } from '../../src/core/config.js';
import { objectiveFor, objectivePace, createObjectivePace, OBJ_HOLD, OBJ_SETTLE } from '../../src/core/objective.js';
import { createHintPace, hintPaceWatch, hintPaceAt, HINT_MIN, HINT_WAIT_MAX } from '../../src/core/hintPace.js';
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
  assert.deepEqual(seen.slice(0, 1), ['손가락을 끌어서 움직여']);
  assert.equal(seen[4], '등대로 데려가서 맡겨');
  // 맡긴 뒤(카드 · 자유 단계)는 보통 줄
  state.tutorial.step = 'free';
  assert.equal(objectiveFor(state).key.startsWith('step:'), false);
  state.tutorial.step = 'move';
  state.tutorial.done = true;
  assert.equal(objectiveFor(state).key.startsWith('step:'), false, '안내가 끝나면 단계 글은 없다');
});

test('우선순위: 부엉이 → 빛갉이 → 구조 목표(누리가 기다림) → 누리 → 막 보스(성남) → 물결 → 줄 3명 + 등대 참 → 줄 1~2명 → 찾기', () => {
  const state = calm();
  assert.equal(objectiveFor(state).text, '길 잃은 사람을 찾아 줄에 세워');
  giveLine(state, 2);
  assert.equal(objectiveFor(state).text, '사람을 더 모아서 등대로');
  state.lighthouse.charge = 0.4;
  assert.equal(objectiveFor(state).text, '등대가 차는 중… 사람을 더 모아');
  giveLine(state, 1);
  assert.equal(keyOf(state), 'charging', '등대가 차는 중이면 3명이어도 모으기');
  state.lighthouse.charge = 1;
  assert.equal(objectiveFor(state).text, '등대로! 3명 이상 맡기면 빛 머금기');
  state.line.push({ id: 1, seal: 'orbit', status: 'line' });
  assert.equal(keyOf(state), 'infuse', '봉인 상자는 사람이 아니다');
  state.wave.warningAt = state.t;
  assert.equal(objectiveFor(state).text, '적이 몰려와! 등대 곁에서 버텨');
  state.actBoss = { kind: 'kingBurr', enraged: false };
  assert.deepEqual([objectiveFor(state).text, objectiveFor(state).tone], ['왕밤송이를 쓰러뜨려야 2막', 'boss']);
  state.actBoss = { kind: 'queenSpider', enraged: false };
  assert.equal(objectiveFor(state).text, '왕거미를 쓰러뜨려야 3막');
  state.actBoss = { kind: 'beetle', enraged: false };
  assert.equal(objectiveFor(state).text, '장수풍뎅이를 쓰러뜨려 누리를 구해');
  state.actBoss.enraged = true;
  assert.deepEqual([objectiveFor(state).text, objectiveFor(state).tone], ['보스가 성났어! 서둘러', 'danger']);
  // 새벽 조건(PM 추가 지시 2): 누리가 줄에 서면 → 누리를 맡겼는데 목표가 모자라면
  state.nuri = { id: 91, status: 'line' };
  assert.deepEqual([objectiveFor(state).text, objectiveFor(state).tone], ['누리를 등대로 데려가면 새벽!', 'gold']);
  state.stats.banked = MISSION.goal - 12;
  state.dawnBlocked = { since: state.t, need: 12 };
  assert.equal(objectiveFor(state).text, '구조 목표까지 12명 더!');
  state.stats.banked = MISSION.goal - 3;
  assert.equal(objectiveFor(state).text, '구조 목표까지 3명 더!', '맡길 때마다 줄어든다');
  state.enemies.push({ id: 7, kind: 'gnawer', dead: false, state: 'gnaw' });
  assert.equal(objectiveFor(state).text, '빛갉이가 등대를 갉아! 쫓아내!');
  state.enemies.push({ id: 8, kind: 'owl', dead: false, state: 'carry', carrying: { id: 3 } });
  assert.deepEqual([objectiveFor(state).text, objectiveFor(state).tone], ['부엉이를 쏘아 사람을 되찾아!', 'danger']);
  state.enemies[1].carrying = { id: 4, seal: 'orbit' };
  assert.equal(objectiveFor(state).text, '부엉이를 쏘아 상자를 되찾아!');
  state.phase = 'dawn';
  assert.equal(objectiveFor(state), null, '새벽 · 쓰러짐 · 끝에는 없다');
});

test('목표 글은 모두 짧다(한 줄, 20자 안팎) · 막 보스가 없는 밤(나루)의 해오라기', () => {
  const state = calm();
  state.boss = { type: 'heron', state: 'walk' };
  assert.equal(objectiveFor(state).text, '해오라기를 쓰러뜨려 누리를 구해');
  state.boss = { type: 'beetle', state: 'dead' };
  assert.equal(keyOf(state), 'find', '쓰러진 보스는 목표가 아니다');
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
