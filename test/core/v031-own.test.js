// v0.31 오너 테스트 #10의 답을 지킨다.
// "캐릭터 전용무기들도 많이 있어야할듯해" → 새 무기 카드의 절반쯤은 전용 무기 · "장판캐릭터 능력이 너무 안좋은것같아 … 원을 그려야지만 뭔가 되는건 페널티가 너무 크긴해"
// → 걷기만 해도 다른 무기만큼 · "왕밤송이 굴러다니는 스킬은 내스킬인데 몹같아서 계속 피하게되고" → 내 능력에 몹 이름과 모양을 쓰지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drainEvents, stepNight, STEP } from '../../src/core/sim.js';
import { KIT_EVOLVED, KIT_WEAPONS } from '../../src/core/kit.js';
import { kitWindow } from '../../src/core/kitDraft.js';
import { EMBER_LIST } from '../../src/core/embers.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { benchRun } from '../../scripts/weapon-bench.mjs';
import { quietNight, placePlayer, FROZEN } from './helpers12.js';

const EXP = { pio: null, daol: 'weaver', dodam: 'builder' };
function quiet(char, options = {}) {
  const state = quietNight({ seed: 7, experiment: EXP[char], draft: { open: null }, ...options });
  state.director.openingDone = 99;
  state.draft.start = false;
  state.player.fireCd = 1e9;
  state.player.inv = 1e9;
  state.lighthouse.hp = state.lighthouse.maxHp;
  if (char === 'daol') state.practice = { kind: 'weaver', phase: 'done', x: 0, y: 0, r: 0, ax: 0, ay: 0, bx: 0, by: 0, ids: [], left: 0, count: 0, startedAt: 0, slowUntil: -1, endedAt: 0 };
  placePlayer(state, state.lighthouse.x + 200, state.lighthouse.y + 400);
  drainEvents(state);
  return state;
}

test('새 무기 카드의 절반쯤은 그 캐릭터만 쓰는 무기다. 다른 캐릭터 것은 나오지 않고, 카드에 표시가 붙는다', () => {
  for (const char of Object.keys(EXP)) {
    let own = 0;
    let shared = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const state = quiet(char, { seed });
      for (let i = 0; i < 4; i++) for (const card of kitWindow(state)) {
        if (card.cat !== 'weapon' || !card.isNew) continue;
        const def = KIT_WEAPONS.find(item => item.id === card.id);
        if (def.chars) { assert.ok(def.chars.includes(char), `${char}: ${card.id}`); own++; } else shared++;
        assert.equal(Boolean(card.own), Boolean(def.chars), card.id);
      }
    }
    const share = own / (own + shared);
    assert.ok(share > 0.35 && share < 0.65, `${char}: 전용 ${own} · 함께 ${shared}`);
  }
});

test('다올은 원을 그리지 않고 걷기만 해도 다른 무기만큼 잡는다(재는 틀은 원을 하나도 닫지 않는다)', () => {
  const dps = weapon => benchRun({ weapon, seconds: 9, seed: 3, hp: 1500 }).weapon;
  const shared = ['swatter', 'top', 'gong', 'boomerang', 'hoop'].map(dps).sort((a, b) => a - b)[2];
  for (const id of ['silk', 'blaze', 'needle', 'lasso', 'kite']) assert.ok(dps(id) > shared * 0.8, `${id} ${Math.round(dps(id))} · 함께 쓰는 무기 ${Math.round(shared)}`);
});

test('실에 닿은 적은 다치고 느려진다(원을 닫지 않아도)', () => {
  const state = quiet('daol');
  const { player } = state;
  const enemy = spawnEnemy(state, 'biter', player.x - 60, player.y, { ...FROZEN, hp: 1e5, maxHp: 1e5 });
  for (let i = 0; i < 90; i++) { stepNight(state, STEP, { x: 1, y: 0 }); drainEvents(state); }
  const from = enemy.hp;
  enemy.x = player.x - 70;
  enemy.y = player.y;
  for (let i = 0; i < 30; i++) { stepNight(state, STEP, { x: 1, y: 0 }); drainEvents(state); }
  assert.ok(enemy.hp < from, '다친다');
});

test('내 무기와 능력에는 몹 이름이 없다', () => {
  const mob = /밤송이|거미|나방|가시|풍뎅이|벌레|멧돼지|부엉이|애벌레/;
  for (const def of KIT_WEAPONS) for (const name of [def.name, KIT_EVOLVED[def.id].name]) assert.doesNotMatch(name, mob);
  for (const card of EMBER_LIST) assert.doesNotMatch(card.name, mob, card.id);
});
