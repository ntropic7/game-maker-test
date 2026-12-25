// v0.30 화면 배율(render/quality.js): 오너의 120Hz 폰에서 판 도중 1.5배로 내려가 끝까지 흐렸다(테스트 #9 기록).
// 내린 뒤 빨라지지 않으면 해상도 탓이 아니므로 되돌린다. 정말 버거운 기기에서는 전처럼 내려가 머문다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { QUALITY, createQuality } from '../../src/render/quality.js';

// seconds초 동안 cost(배율, 시각) → 프레임 간격(ms)인 기기를 흉내 낸다
function runDevice(q, seconds, frameMs, workMs = () => 3) {
  let t = 0;
  while (t < seconds) {
    const ms = frameMs(q.dpr, t);
    q.sample(ms / 1000, workMs(q.dpr, t));
    t += ms / 1000;
  }
  return q;
}

test('여유 있는 폰: 1.5배로 시작해 8초쯤 뒤 2배가 되고 그대로 있다', () => {
  const q = createQuality(2);
  assert.equal(q.dpr, 1.5);
  runDevice(q, 7, () => 8.4);
  assert.equal(q.dpr, 1.5, '바로 올리지 않는다');
  runDevice(q, 60, () => 8.4);
  assert.equal(q.dpr, 2);
  assert.deepEqual(q.log.map(row => row[2]), ['up']);
});

test('적이 몰려서 느려진 것이면 되돌린다: 내려도 빨라지지 않으면 선명한 채로 둔다', () => {
  const q = createQuality(2);
  const crowd = (dpr, t) => (t > 20 ? 12.5 : 8.4); // 20초부터는 몇 배로 그리든 12.5ms
  runDevice(q, 120, crowd);
  assert.equal(q.dpr, 2, JSON.stringify(q.log));
  assert.equal(q.max, 2);
  const downs = q.log.filter(row => row[2] === 'slow').length;
  assert.equal(downs, QUALITY.futile, '헛되이 내려 보는 것은 두 번까지');
});

test('해상도 탓이면 내린 배율에 머문다: 2배는 버겁고 1.75배는 괜찮은 폰', () => {
  const q = runDevice(createQuality(2), 120, dpr => (dpr > 1.8 ? 13 : 8.6));
  assert.equal(q.dpr, 1.75, JSON.stringify(q.log));
  assert.equal(q.max, 1.75, '그 위로는 다시 올리지 않는다');
});

test('2배도 1.75배도 버거우면 1.5배까지 내려가 머문다', () => {
  const q = runDevice(createQuality(2), 160, dpr => (dpr > 1.8 ? 16.6 : dpr > 1.6 ? 13.5 : 8.6));
  assert.equal(q.dpr, 1.5, JSON.stringify(q.log));
  assert.equal(q.max, 1.5);
});

test('저사양 폰: 21ms보다 느리면 1.5 아래로도 내려가고, 여유가 돌아오면 다시 오른다', () => {
  const q = createQuality(2);
  runDevice(q, 30, dpr => (dpr > 1.1 ? 30 : 16));
  assert.equal(q.dpr, 1);
  runDevice(q, 60, () => 16);
  assert.ok(q.dpr >= 1.5, `${q.dpr}`);
});

test('선명한 채로도 21ms보다 느려지면 언제든 내린다(헛되이 두 번 내려 본 뒤에도)', () => {
  const q = createQuality(2);
  runDevice(q, 120, (dpr, t) => (t > 20 ? 12.5 : 8.4));
  assert.equal(q.dpr, 2);
  runDevice(q, 20, dpr => (dpr > 1.6 ? 28 : 12));
  assert.equal(q.dpr, 1.5, JSON.stringify(q.log));
});

test('고정하면(캡처 · 측정) 그 배율, 풀면 한계 배율 · 기록은 열여섯 줄까지', () => {
  const q = createQuality(2.625);
  assert.equal(q.max, 2.625);
  assert.equal(q.lock(1), 1);
  assert.equal(q.locked, true);
  assert.equal(q.lock(null), q.max);
  const jumpy = createQuality(2);
  for (let i = 0; i < 400; i++) runDevice(jumpy, 10, () => (i % 2 ? 30 : 8));
  assert.ok(jumpy.log.length <= QUALITY.logMax);
  assert.ok(jumpy.log.every(row => row.length === 5));
});
