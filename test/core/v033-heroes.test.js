// v0.33 다올과 도담(docs/qa/afterlight-v033-balance.md): 멀리서 쏘지 않는 둘은 나방이 몸에 붙지 못하고, 다올의 실은 날아오는 탄을 막는다.
// 봇 25판씩에서 피오는 한 판에 하트 6.4개, 다올은 11.8개, 도담은 11.5개를 잃었다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOTH_PUSH, WEAVER } from '../../src/core/config.js';
import { drainEvents, startNight, stepNight } from '../../src/core/sim.js';
import { spawnEnemy, fireSpine } from '../../src/core/enemies.js';

const DT = 1 / 60;
// 조용한 밤: 몹도 카드도 나오지 않는다
function quiet(experiment) {
  const s = startNight({ seed: 4, night: 'orchard', firstNight: false, event: null, experiment, draft: { open: null, avoid: [] } });
  s.director.quiet = true;
  Object.assign(s.director, { mothCarry: -1e9, nextBiterAt: 1e9, nextLumpAt: 1e9 });
  if (s.practice) s.practice = { ...s.practice, phase: 'done' };
  s.draft.start = false;
  s.enemies.length = 0;
  for (const id of Object.keys(s.cards.owned)) s.cards.owned[id] = 0; // 무기 없이 몸만
  Object.assign(s.player, { x: 800, y: 1640, inv: 0 });
  if (s.thread) Object.assign(s.thread, { points: [{ x: 800, y: 1640, d: 0, t: s.t }], hx: 800, hy: 1640 });
  drainEvents(s);
  return s;
}
function run(s, seconds, input = { x: 0, y: 0 }) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) { s.player.fireCd = 9; stepNight(s, DT, input); events.push(...drainEvents(s)); }
  return events;
}

test('나방 밀어내기: 가만히 서 있으면 다올과 도담의 몸에는 나방이 닿지 못한다. 피오는 닿는다', () => {
  for (const hero of ['weaver', 'builder', 'bullets']) {
    const s = quiet(hero);
    for (let i = 0; i < 8; i++) { const m = spawnEnemy(s, 'moth', 800 + Math.cos(i) * 110, 1640 + Math.sin(i) * 110); m.hp = m.maxHp = 1e6; }
    const hearts = s.player.hearts;
    run(s, 5);
    if (MOTH_PUSH.heroes.includes(hero)) {
      assert.equal(s.player.hearts, hearts, `${hero}: 닿지 않는다`);
      for (const m of s.enemies) assert.ok(Math.hypot(m.x - s.player.x, m.y - s.player.y) > MOTH_PUSH.radius - 8, `${hero}: 둘레에서 맴돈다`);
    } else assert.ok(s.player.hearts < hearts, '피오는 맞는다(대신 멀리서 쏜다)');
  }
});

test('다올의 실은 뒤에서 오는 탄을 막는다. 앞에서 오는 탄은 막지 않는다', () => {
  const s = quiet('weaver');
  run(s, 1.2, { x: 1, y: 0 }); // 오른쪽으로 걸어 실을 남긴다
  const { x, y } = s.player;
  assert.ok(s.thread.length > 150);
  // 왼쪽(지나온 쪽)에서 따라오는 가시: 실에 닿아 사라진다
  fireSpine(s, x - 190, y + 40, Math.atan2(-40, 190), 'burr');
  let events = run(s, 1.4, { x: 0, y: 0 });
  assert.equal(s.enemyShots.length, 0);
  assert.equal(events.filter(e => e.type === 'threadCatch').length, 1);
  assert.equal(s.stats.exp.caught, 1);
  assert.equal(events.filter(e => e.type === 'playerHit').length, 0);
  // 오른쪽(가는 쪽)에서 오는 가시: 실이 없으니 맞는다
  fireSpine(s, x + 150, y, Math.PI, 'burr');
  events = run(s, 1.4, { x: 0, y: 0 });
  assert.equal(events.filter(e => e.type === 'playerHit').length, 1, '앞은 스스로 피해야 한다');
});

test('다올의 장판 안으로 들어온 탄도 사라진다. 피오와 도담에게는 이 규칙이 없다', () => {
  const s = quiet('weaver');
  s.thread.loops.push({ id: 1, poly: [{ x: 900, y: 1500 }, { x: 1040, y: 1500 }, { x: 1040, y: 1640 }, { x: 900, y: 1640 }], cx: 970, cy: 1570, r: 100, until: s.t + 9, dps: 1, kills: 0, baseKills: 0 });
  fireSpine(s, 860, 1570, 0, 'burr');
  const events = run(s, 1);
  assert.equal(events.filter(e => e.type === 'threadCatch').length, 1);
  assert.equal(s.enemyShots.length, 0);
  for (const hero of ['bullets', 'builder']) {
    const other = quiet(hero);
    run(other, 1.2, { x: 1, y: 0 });
    fireSpine(other, other.player.x - 190, other.player.y + 40, Math.atan2(-40, 190), 'burr');
    assert.equal(run(other, 0.8).filter(e => e.type === 'threadCatch').length, 0, hero);
  }
  assert.ok(WEAVER.catchFrom > WEAVER.trailRange, '몸에 붙은 실은 막지 않는다');
});
