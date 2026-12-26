// v0.31 겉모습(오너 테스트 #10 "장비에 따라서 뭔가 외형도 같이 바뀔 포인트가 있으면"): 장비 일곱이 모두 제 자리를 가지고, 세 사람의 그림에 다 구워져 있다
import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS } from '../../src/core/items.js';
import { HERO_GEAR, chLook } from '../../src/render/heroLook.js';
import { HERO_SHEETS } from '../../src/render/heroSheetMap.js';

const HEROES = ['pio', 'daol', 'dodam'];
const STAND = ['i0', 'i1', 'i2', 'i3', 'h0', 'h1', 'h2', 'h3'];
const RUN = Array.from({ length: 12 }, (_, i) => `w${i}`);

test('v0.31 겉모습: 고를 수 있는 장비는 모두 겉모습이 있고, 서로 섞이지 않는다', () => {
  const gear = ITEMS.filter(item => item.cat === 'gear').map(item => item.id).sort();
  assert.deepEqual([...HERO_GEAR].sort(), gear);
  for (let i = 0; i < HERO_GEAR.length; i++) {
    const worn = chLook(`S1M0W${1 << i}`).gear;
    assert.deepEqual(HERO_GEAR.filter(id => worn[id]), [HERO_GEAR[i]]);
  }
  assert.deepEqual(HERO_GEAR.filter(id => chLook('S1M0W5').gear[id]), [HERO_GEAR[0], HERO_GEAR[2]], '둘을 같이 껴도 둘 다 보인다');
  assert.deepEqual(chLook('S1M0').gear, {}, '장비가 없으면 맨몸');
});

test('v0.31 겉모습: 서기 · 달리기 · 기뻐하기 스물네 장에 패딩 · 장화와 매다는 자리가 다 있다', () => {
  for (const who of HEROES) {
    const { f, pin } = HERO_SHEETS[who].play;
    for (const name of [...STAND, ...RUN]) {
      assert.ok(f[name], `${who} ${name}`);
      for (const look of ['V', 'B']) assert.ok(f[`${name}+${look}`], `${who} ${name}+${look}`);
      assert.equal(pin[name].length, 12, `${who} ${name}: 쥔 자리 · 머리 · 돋보기 · 자석 · 모래시계`);
      assert.ok(pin[name].every(Number.isFinite), `${who} ${name}`);
    }
    for (const thing of ['lens', 'cog', 'sand', 'magnet']) assert.ok(f[thing], `${who} ${thing}`);
  }
});
