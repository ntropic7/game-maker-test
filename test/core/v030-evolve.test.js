// 진화한 무기는 다른 무기다(오너 테스트 #9 "지금은 단순 속성부여같아보여", #10 "아직도 그냥 그 무기에 속성만 입힌 것 같아").
// 무기마다 진화한 모습 하나(kit.js KIT_EVOLVED)가 있고, 바탕 무기에는 없는 움직임을 한다. 같은 틀(scripts/weapon-bench.mjs)에서 5단계 무기와 나란히 돌려 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { benchRun } from '../../scripts/weapon-bench.mjs';
import { FUSE_SPEC, KIT_ELEMENTS, KIT_EVOLVED, KIT_WEAPONS, KIT_WEAPON_BY_ID, fusedName } from '../../src/core/kit.js';
import { objectivePace, createObjectivePace } from '../../src/core/objective.js';
import { AI_BASE, AI_EVO } from '../../src/render/armoryIcon.js';
import { AS_BASE, AS_EVO } from '../../src/render/armoryScenes.js';

const some = (events, type, ok = () => true) => events.some(event => event.type === type && ok(event));
const cast = kind => state => state.tools.casts.some(item => item.kind === kind);
// 진화한 모습에서만 보이는 것(v0.31: 진화한 무기는 바탕 무기의 움직임을 이어받지 않는다)
const SIGN = {
  swatter: cast('hands'),
  coil: state => Boolean(state.tools.coil.dragon),
  spray: cast('truck'),
  top: state => Boolean(state.tools.top.storm),
  boomerang: cast('moon'),
  hoop: state => Boolean(state.tools.hoop.ring),
  flail: cast('club'),
  gong: cast('bell'),
  bubble: cast('whale'),
  landmine: cast('vent'),
  firefly: cast('rocket'),
  orbit: state => Boolean(state.tools.sky),
  meteor: cast('comet'),
  split: (state, events) => some(events, 'pillar'),
  scatter: state => Boolean(state.tools.scatter && state.tools.scatter.bloom),
  snipe: cast('spear'),
  pong: state => Boolean(state.tools.pong && state.tools.pong.table),
  twin: cast('guardian'),
  silk: state => Boolean(state.tools.silk && state.tools.silk.flare),
  blaze: cast('garden'),
  needle: cast('sew'),
  lasso: cast('cradle'),
  kite: cast('phoenix'),
  turret: (state, events) => some(events, 'shellBoom'),
  totem: state => Boolean(state.builds) && state.builds.totems.some(totem => totem.swirl > 0),
  scarecrow: (state, events) => some(events, 'crowStomp'),
  anvil: cast('house'),
  cart: cast('train'),
};

test('무기 28종 모두 진화한 이름 · 한 줄 · 아이콘 · 카드 그림이 있다', () => {
  const ids = KIT_WEAPONS.map(def => def.id).sort();
  for (const table of [KIT_EVOLVED, AI_EVO, AS_BASE, AS_EVO, SIGN]) assert.deepEqual(Object.keys(table).sort(), ids);
  for (const id of ids) assert.notEqual(KIT_EVOLVED[id].name, KIT_WEAPON_BY_ID[id].name);
});

// v0.33 오너 메모 #12: "메인 무기 이름이 속성이 다르면 수식어를 다르게" → 새 이름 앞에 속성마다 정해진 말(벼락 토네이도). 바탕 무기 이름은 여전히 붙지 않는다
test('진화한 이름: 속성마다 다른 말 + 새 이름. 바탕 무기 이름은 붙지 않는다', () => {
  assert.equal(new Set(KIT_ELEMENTS.map(el => el.pre)).size, KIT_ELEMENTS.length);
  for (const def of KIT_WEAPONS) {
    assert.equal(fusedName(def.id), KIT_EVOLVED[def.id].name, '속성을 모를 때');
    for (const el of KIT_ELEMENTS) {
      const name = fusedName(def.id, el.id);
      assert.equal(name, `${el.pre} ${KIT_EVOLVED[def.id].name}`);
      assert.ok(!name.includes(def.name), `${def.name} → ${name}`);
    }
  }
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
