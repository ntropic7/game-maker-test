// v0.30 진화한 무기는 다른 무기다(오너 테스트 #9 "지금은 단순 속성부여같아보여").
// 무기마다 진화한 모습 하나(kit.js KIT_EVOLVED)가 있고, 바탕 무기에는 없는 움직임을 한다. 같은 틀(scripts/weapon-bench.mjs)에서 5단계 무기와 나란히 돌려 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { benchRun } from '../../scripts/weapon-bench.mjs';
import { EVO_SPEC, FUSE_SPEC, KIT_ELEMENTS, KIT_EVOLVED, KIT_WEAPONS, KIT_WEAPON_BY_ID } from '../../src/core/kit.js';
import { objectivePace, createObjectivePace } from '../../src/core/objective.js';
import { EV_ICON } from '../../src/render/evoArt.js';
import { EV_SCENES } from '../../src/render/evoScenes.js';

const some = (events, type, ok = () => true) => events.some(event => event.type === type && ok(event));
const far = (state, item, d) => Math.hypot(item.x - state.player.x, item.y - state.player.y) > d;
// 진화한 모습에서만 보이는 움직임
const SIGN = {
  swatter: (state, events) => some(events, 'toolSwat', event => event.clap && event.wide === EVO_SPEC.swatter.wide),
  coil: (state, events) => some(events, 'toolRain'),
  spray: state => state.tools.spray.arms === EVO_SPEC.spray.arms,
  top: state => state.tools.top.list.filter(top => top.king).length === 1 && state.tools.top.list.every(top => top.king || top.r * 1.8 < state.tools.top.list[0].r),
  boomerang: state => state.tools.boomerang.list.some(item => item.stayUntil > state.t),
  hoop: (state, events) => some(events, 'toolTurn', event => event.id === 'hoop'),
  flail: state => state.tools.flail.balls.length === 2,
  gong: state => state.tools.gong.rings.some(ring => ring.back),
  hive: (state, events) => some(events, 'queenDash'),
  landmine: state => state.tools.landmine.list.some(mine => mine.boomAt > state.t),
  firefly: (state, events) => some(events, 'fireflyHop'),
  orbit: state => state.orbiters.length === EVO_SPEC.orbit.count && state.orbiters.some(orb => far(state, orb, 200)),
  meteor: (state, events) => some(events, 'bigStarFall'),
  split: (state, events) => some(events, 'pillar'),
  silk: state => state.enemies.some(enemy => !enemy.dead && enemy.silkUntil > state.t),
  blaze: (state, events) => some(events, 'firePillar'),
  turret: (state, events) => some(events, 'shellBoom'),
  totem: state => Boolean(state.builds) && state.builds.totems.some(totem => totem.swirl > 0),
  scarecrow: (state, events) => some(events, 'crowStomp'),
};

test('무기 19종 모두 진화한 이름 · 한 줄 · 아이콘 · 카드 그림이 있다', () => {
  const ids = KIT_WEAPONS.map(def => def.id).sort();
  for (const table of [KIT_EVOLVED, EV_ICON, EV_SCENES, SIGN]) assert.deepEqual(Object.keys(table).sort(), ids);
  for (const id of ids) assert.notEqual(KIT_EVOLVED[id].name, KIT_WEAPON_BY_ID[id].name);
});

for (const [n, def] of KIT_WEAPONS.entries()) {
  test(`${def.name} → ${KIT_EVOLVED[def.id].name}: ${KIT_EVOLVED[def.id].what}(5단계 ${def.name}에서는 볼 수 없다)`, () => {
    const el = KIT_ELEMENTS[n % KIT_ELEMENTS.length].id;
    const seen = extra => {
      let steps = 0;
      benchRun({ weapon: def.id, seconds: 5, hp: 1500, ...extra, watch: (state, events) => { if (SIGN[def.id](state, events)) steps++; } });
      return steps;
    };
    assert.equal(seen({}), 0, '바탕 무기');
    assert.ok(seen({ fused: el }) > 0, '진화한 뒤');
  });
}

test('진화하는 순간: 새 모습이 보일 만큼 멎고(1초 넘게), 그 뒤 잠깐 맞지 않는다', () => {
  assert.ok(FUSE_SPEC.stop >= 1 && FUSE_SPEC.stop <= 1.5, `${FUSE_SPEC.stop}초`);
  assert.ok(FUSE_SPEC.guard >= 1.5);
});

test('진화를 고르면 "등대에서 진화" 줄은 바로 사라진다(멎은 동안 남아 있지 않는다)', () => {
  const memo = createObjectivePace();
  const ready = { key: 'fuse:top:thunder', text: '등대로 가서 진화하세요!', fuse: { weapon: 'top', el: 'thunder' } };
  assert.equal(objectivePace(memo, ready, 10), ready);
  assert.equal(objectivePace(memo, null, 10), null);
  // 다른 줄은 예전처럼 1초는 보인다
  const goal = { key: 'nuri', text: '누리를 등대로 데려가세요!' };
  const pace = createObjectivePace();
  objectivePace(pace, goal, 10);
  assert.equal(objectivePace(pace, null, 10.2), goal);
});
