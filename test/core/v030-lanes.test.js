// v0.30 멧돼지 떼의 돌진 예고: 겹친 띠는 바깥 테두리만 남는다(하나의 위험 구역으로 읽힌다)
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawFoeLanes, laneOutline } from '../../src/render/foeLanes.js';

const lane = (x, y, a, len = 400, half = 16, more = {}) => ({ x, y, a, len, half, k: 0.5, hot: false, ...more });
const total = edges => edges.reduce((sum, e) => sum + Math.hypot(e.x2 - e.x1, e.y2 - e.y1), 0);
const inside = (l, x, y) => {
  const c = Math.cos(l.a);
  const s = Math.sin(l.a);
  const u = (x - l.x) * c + (y - l.y) * s;
  const v = -(x - l.x) * s + (y - l.y) * c;
  return u > 0.01 && u < l.len - 0.01 && Math.abs(v) < l.half - 0.01;
};

test('떨어져 있는 띠는 네 변이 그대로 남는다', () => {
  const lanes = [lane(0, 0, 0), lane(0, 100, 0.2)];
  const edges = laneOutline(lanes);
  assert.equal(edges.length, 8);
  assert.ok(Math.abs(total(edges) - 2 * (800 + 64)) < 1e-6, `${total(edges)}`);
});

test('겹친 띠: 다른 띠 안에 묻힌 테두리는 없고, 바깥 테두리는 빠지지 않는다', () => {
  // 떼(다섯)가 비슷한 자리에서 부채꼴로 돌진한다
  const lanes = [lane(0, 0, 0.1), lane(6, 14, 0.22), lane(-8, 30, 0.31), lane(4, -20, -0.05), lane(10, 40, 0.6)];
  const edges = laneOutline(lanes);
  for (const e of edges) {
    for (const t of [0.1, 0.5, 0.9]) {
      const x = e.x1 + (e.x2 - e.x1) * t;
      const y = e.y1 + (e.y2 - e.y1) * t;
      assert.ok(!lanes.some(l => inside(l, x, y)), `안에 묻힌 선 ${x.toFixed(1)}, ${y.toFixed(1)}`);
    }
  }
  assert.ok(total(edges) < 5 * 864 * 0.9, '겹친 만큼 짧아진다');
  // 바깥에서 보이는 모든 테두리 점은 그려진 선 위에 있다
  const near = (x, y) => edges.some(e => {
    const dx = e.x2 - e.x1;
    const dy = e.y2 - e.y1;
    const t = Math.max(0, Math.min(1, ((x - e.x1) * dx + (y - e.y1) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - e.x1 - dx * t, y - e.y1 - dy * t) < 0.05;
  });
  for (const l of lanes) {
    for (let k = 0; k <= 40; k++) {
      for (const side of [-1, 1]) {
        const u = (l.len * k) / 40;
        const x = l.x + Math.cos(l.a) * u - Math.sin(l.a) * l.half * side;
        const y = l.y + Math.sin(l.a) * u + Math.cos(l.a) * l.half * side;
        if (lanes.some(o => o !== l && inside(o, x, y))) continue;
        assert.ok(near(x, y), `빠진 테두리 ${x.toFixed(1)}, ${y.toFixed(1)}`);
      }
    }
  }
});

test('그리기: 채움은 겹쳐도 한 번(한 길로 모아 칠한다), 화살촉은 겹치는 자리를 건너뛴다', () => {
  const calls = [];
  const ctx = new Proxy({}, {
    get: (o, k) => (k in o ? o[k] : (...a) => { calls.push([k, ...a]); }),
    set: (o, k, v) => { o[k] = v; return true; },
  });
  drawFoeLanes(ctx, []);
  assert.equal(calls.length, 0, '예고가 없으면 아무것도 그리지 않는다');
  drawFoeLanes(ctx, [lane(0, 0, 0), lane(0, 2, 0.01), lane(0, 4, 0.5, 400, 16, { hot: true })]);
  assert.ok(calls.filter(c => c[0] === 'fill').length <= 5, '영역 · 차오름(보통 · 깜빡임) · 화살촉(보통 · 깜빡임)');
  const heads = calls.filter(c => c[0] === 'closePath').length - (3 + 2 + 1);
  assert.equal(heads, 6, `화살촉: 거의 겹친 두 띠는 셋, 벌어진 띠는 셋(${heads})`);
});
