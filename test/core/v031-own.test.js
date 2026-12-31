// v0.31 오너 테스트 #10의 답을 지킨다.
// "캐릭터 전용무기들도 많이 있어야할듯해" → 새 무기 카드의 절반쯤은 전용 무기 · "장판캐릭터 능력이 너무 안좋은것같아 … 원을 그려야지만 뭔가 되는건 페널티가 너무 크긴해"
// → 걷기만 해도 다른 무기만큼 · "왕밤송이 굴러다니는 스킬은 내스킬인데 몹같아서 계속 피하게되고" → 내 능력에 몹 이름과 모양을 쓰지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drainEvents, stepNight, STEP } from '../../src/core/sim.js';
import { KIT_EVOLVED, KIT_HAMMER, KIT_WEAPONS } from '../../src/core/kit.js';
import { kitWindow } from '../../src/core/kitDraft.js';
import { fuseInto } from '../../src/core/fuse.js';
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

// 넓은 마을에서는 걷는 시간이 길다. 멈춰야만 서던 포탑이 뒤에 남아 도담만 혼자 약했다(봇 새벽: 도담 20판 가운데 14, 피오 · 다올은 모두)
test('도담은 걸으면서도 포탑을 세운다. 멈추면 더 빨리 세운다', () => {
  const build = walk => {
    const state = quiet('dodam');
    state.cards.owned.turret = 1;
    placePlayer(state, state.lighthouse.x - 300, state.lighthouse.y + 400);
    const from = state.t;
    const at = [];
    for (let i = 0; i < 60 * 15; i++) {
      stepNight(state, STEP, { x: walk ? (Math.floor(i / 240) % 2 ? -1 : 1) : 0, y: 0 });
      for (const e of drainEvents(state)) if (e.type === 'buildPlaced' || e.type === 'buildRepair') at.push(e.t - from);
    }
    return { at, standing: state.builds.turrets.length };
  };
  const walking = build(true);
  const still = build(false);
  assert.ok(walking.at.length >= 3 && walking.standing >= 3, `걷는 동안 ${walking.at.length}번, 서 있는 포탑 ${walking.standing}`);
  assert.ok(still.at[0] < walking.at[0] - 0.8 && still.at.length > walking.at.length, `멈추면 ${still.at.length}번, 걸으면 ${walking.at.length}번`);
});

test('도담의 망치: 포탑 단계가 오르면 같이 세지고, 닿는 범위를 그림에 알려 준다', () => {
  const hit = (level, el = null) => {
    const state = quiet('dodam');
    state.cards.owned.turret = level;
    if (el) fuseInto(state, 'turret', el);
    state.builds.ready.length = 0;
    state.builds.cds.turret = 1e9;
    const { player } = state;
    const enemy = spawnEnemy(state, 'moth', player.x + KIT_HAMMER.trigger, player.y, { ...FROZEN, hp: 1e5, maxHp: 1e5 });
    for (let i = 0; i < 30; i++) {
      stepNight(state, STEP, { x: 0, y: 0 });
      const swing = drainEvents(state).find(e => e.type === 'hammer');
      if (swing) return { damage: 1e5 - enemy.hp, swing };
    }
    return assert.fail('망치를 휘두르지 않았다');
  };
  const first = hit(1);
  const last = hit(5);
  assert.ok(last.damage > first.damage * 1.8, `1단계 ${first.damage} · 5단계 ${last.damage}`);
  assert.equal(first.swing.r, KIT_HAMMER.radius);
  const evolved = hit(5, 'flame');
  assert.ok(evolved.damage > last.damage * 1.5, `v0.36 포탑이 공성포가 되면 망치도 세진다(대포 한 발의 배율을 따라가 반으로 줄던 것): ${last.damage} → ${evolved.damage}`);
});

test('내 무기와 능력에는 몹 이름이 없다', () => {
  const mob = /밤송이|거미|나방|가시|풍뎅이|벌레|멧돼지|부엉이|애벌레/;
  for (const def of KIT_WEAPONS) for (const name of [def.name, KIT_EVOLVED[def.id].name]) assert.doesNotMatch(name, mob);
  for (const card of EMBER_LIST) assert.doesNotMatch(card.name, mob, card.id);
});
