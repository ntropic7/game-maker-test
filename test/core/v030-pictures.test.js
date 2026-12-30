// v0.30 이름과 그림이 같은 물건이다. 전에는 "빵" 카드에 주먹밥, "자장가"에 연속 폭발, "담금질"에 숫돌 그림이 나왔고
// 시작 선물의 자석은 종, 모래시계는 약병 그림이었다(화면마다 다른 그림 묶음을 썼다).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kiName } from '../../src/render/kitIcon.js';
import { KIT_WEAPONS, KIT_ELEMENTS } from '../../src/core/kit.js';
import { ITEMS } from '../../src/core/items.js';
import { NAMED, GOLD_CARDS } from '../../src/core/config.js';

const pic = item => kiName(item.icon) || kiName(item.id);
// 판에 나오는 물건: 새 무기와 속성, 옛 무기를 뺀 아이템(전설 무기는 그대로 나온다)
const things = [...KIT_WEAPONS, ...KIT_ELEMENTS, ...ITEMS.filter(item => item.cat !== 'weapon' || item.legend)];
// 뱃노래는 아직 길에 없는 갯마을의 선물이라 아직 선 그림을 쓴다
const gifts = [
  ...NAMED.filter(who => who.gift && who.gift.id !== 'song').map(who => ({ ...who.gift, icon: who.gift.id })),
  ...GOLD_CARDS.filter(card => card.kind === 'goldGift'),
];

test('판에 나오는 물건과 선물은 모두 칠한 그림이 있다', () => {
  for (const item of [...things, ...gifts]) assert.ok(pic(item), `${item.name}(${item.id})`);
});

test('이름이 다르면 그림도 다르다(긴 자장가만 자장가 그림을 같이 쓴다)', () => {
  const seen = new Map();
  for (const item of [...things, ...gifts]) {
    const name = pic(item);
    const other = seen.get(name);
    if (other && other !== item.name) assert.deepEqual([other, item.name].sort(), ['긴 자장가', '자장가'], `${other}와 ${item.name}이 같은 그림(${name})`);
    seen.set(name, item.name);
  }
  assert.ok(seen.size > 40, `살펴본 그림 ${seen.size}`);
});

test('시작 화면의 시작 선물과 결과의 과제 보상도 판 안과 같은 그림을 쓴다', () => {
  const read = name => readFileSync(new URL(`../../src/ui/${name}.js`, import.meta.url), 'utf8');
  assert.match(read('startShop'), /uiKitIcon\(ITEM_BY_ID\[id\]\)/, '시작 아이템');
  assert.match(read('meta'), /uiKitIcon\(gift\)/, '과제 보상');
  for (const name of ['startShop', 'meta', 'forge', 'arena']) assert.doesNotMatch(read(name), /uiItemIcon/, name);
});
