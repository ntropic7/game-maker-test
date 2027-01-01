// v0.40 무엇을 겨눌까(src/core/aim.js). 오너 테스트 #16
//   "타겟팅방식을 모르겠는데 보스는 안때리고 반대쪽 잡몹만 때려서 답답한것도 있음"
//   "강한적만 하기엔 그러면 잡몹처리가힘들거나 오히려 난이도가 이상할수도 있고"
import test from 'node:test';
import assert from 'node:assert/strict';
import { drainEvents, stepNight, STEP } from '../../src/core/sim.js';
import { AIM, aimBoss, aimFoe, aimWho } from '../../src/core/aim.js';
import { ENEMIES, PLAYER } from '../../src/core/config.js';
import { EVO_SPEC, KIT_WEAPONS, TOOL_SPEC } from '../../src/core/kit.js';
import { ctStrongest } from '../../src/core/charTools.js';
import { nearestEnemy } from '../../src/core/combat.js';
import { applyFuse } from '../../src/core/fuse.js';
import { wrapAngle } from '../../src/core/math.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { spawnMidboss } from '../../src/core/midboss.js';
import { tlBestLine, tlCrowd } from '../../src/core/toolBase.js';
import { quietNight, placePlayer, FROZEN } from './helpers12.js';

const EXP = { pio: null, daol: 'weaver', dodam: 'builder' };
const AT = { x: 700, y: 1250 };
function field(char = 'pio') {
  const state = quietNight({ seed: 5, experiment: EXP[char], draft: { open: null } });
  state.director.openingDone = 99;
  state.draft.start = false;
  state.player.inv = 1e9;
  state.player.fireCd = 1e9;
  placePlayer(state, AT.x, AT.y);
  drainEvents(state);
  return state;
}
const still = (state, kind, x, y, more = {}) => spawnEnemy(state, kind, x, y, { ...FROZEN, hp: 1e6, maxHp: 1e6, ...more });
// 서 있는 왕밤송이(움직이지도 때리지도 않는다)
const hold = (boss, x, y) => Object.assign(boss, { x, y, holdX: x, holdY: y, state: 'walk', timer: 1e9, airborne: false, novaCd: 1e9, chargeCd: 1e9, spiralCd: 1e9, leapCd: 1e9 });
const bossAt = (state, x, y) => hold(spawnMidboss(state), x, y);
const grid = state => {
  state.grid.clear();
  for (const enemy of state.enemies) if (!enemy.dead) state.grid.insert(enemy);
};

test('보스가 닿는 곳에 있으면 반대쪽의 더 가까운 잡몹보다 보스를 먼저 겨눈다', () => {
  const state = field();
  const bug = still(state, 'moth', AT.x - 130, AT.y);
  const boss = bossAt(state, AT.x + 230, AT.y);
  grid(state);
  assert.equal(aimFoe(state, AT.x, AT.y, 290), boss);
  assert.equal(nearestEnemy(state, AT.x, AT.y, 290), bug, '주민은 그대로 가장 가까운 적을 쏜다');
  // 보스가 사거리 밖이면 가장 가까운 적
  boss.x = AT.x + 900;
  grid(state);
  assert.equal(aimFoe(state, AT.x, AT.y, 290), bug);
  // 등장하는 동안과 뛰어오른 동안은 맞지 않으니 겨누지도 않는다
  boss.x = AT.x + 230;
  boss.state = 'enter';
  grid(state);
  assert.equal(aimFoe(state, AT.x, AT.y, 290), bug);
  Object.assign(boss, { state: 'walk', airborne: true });
  assert.equal(aimFoe(state, AT.x, AT.y, 290), bug);
});

test('코앞까지 온 적은 보스보다 먼저. 닿아도 다치지 않는 것과 설치물이 고를 때는 따지지 않는다', () => {
  const state = field();
  const boss = bossAt(state, AT.x + 200, AT.y);
  const biter = still(state, 'moth', AT.x - 50, AT.y);
  grid(state);
  assert.equal(aimFoe(state, AT.x, AT.y, 290), biter);
  assert.equal(aimFoe(state, AT.x - 40, AT.y + 10, 290), boss, '내 자리가 아닌 곳(포탑 · 분신)에서는 보스');
  biter.x = AT.x - AIM.hug - biter.radius - 4;
  grid(state);
  assert.equal(aimFoe(state, AT.x, AT.y, 290), boss);
  biter.dead = true;
  still(state, 'gnawer', AT.x - 50, AT.y); // 빛갉이는 몸에 닿아도 다치지 않는다
  grid(state);
  assert.equal(aimFoe(state, AT.x, AT.y, 290), boss);
});

test('잠깐만 때릴 수 있는 것이 보스보다 먼저다: 거미 알 · 등대를 움켜쥔 집게', () => {
  const state = field();
  const boss = bossAt(state, AT.x + 150, AT.y);
  const egg = still(state, 'spiderEgg', AT.x - 220, AT.y);
  grid(state);
  assert.equal(aimFoe(state, AT.x, AT.y, 290), egg);
  assert.equal(ctStrongest(state, AT.x, AT.y, 400, 2)[0], egg, '저격도 같다');
  assert.equal(ctStrongest(state, AT.x, AT.y, 400, 2)[1], boss);
  egg.dead = true;
  const claw = still(state, 'lump', AT.x - 200, AT.y, { bossPart: boss.id, soft: true });
  grid(state);
  assert.equal(aimFoe(state, AT.x, AT.y, 290), claw);
});

test('보스가 없으면 가장 가까운 적. 노리던 적이 비슷하게 가까우면 바꾸지 않는다', () => {
  const state = field();
  const a = still(state, 'lump', AT.x + 150, AT.y);
  grid(state);
  assert.equal(aimFoe(state, AT.x, AT.y, 290), a);
  const b = still(state, 'lump', AT.x - 130, AT.y);
  grid(state);
  assert.equal(aimFoe(state, AT.x, AT.y, 290), a, '조금 더 가까운 적 때문에 흔들리지 않는다');
  b.x = AT.x - 150 * AIM.keep + 6;
  grid(state);
  assert.equal(aimFoe(state, AT.x, AT.y, 290), b, '확실히 더 가까우면 옮긴다');
});

test('떨어뜨리는 무기는 보스와 떼를 번갈아 때린다. 못 쏘고 바로 다시 물으면 같은 답이다', () => {
  const state = field();
  const boss = bossAt(state, AT.x + 180, AT.y);
  for (let i = 0; i < 40; i++) still(state, 'moth', AT.x - 190 + (i % 8) * 9, AT.y - 20 + Math.floor(i / 8) * 9);
  grid(state);
  const onBoss = spot => Math.hypot(spot.x - boss.x, spot.y - (boss.y - 30)) < 1;
  aimWho(state, 'blaze');
  const seen = [];
  for (let i = 0; i < 6; i++) {
    seen.push(onBoss(tlCrowd(state, AT.x, AT.y, 300, 60)));
    state.t += 0.05;
    assert.equal(onBoss(tlCrowd(state, AT.x, AT.y, 300, 60)), seen[i]);
    state.t += 2;
  }
  assert.deepEqual(seen, [true, false, true, false, true, false]);
  // 한 번에 두 곳이면 한 곳은 늘 보스
  for (let i = 0; i < 4; i++) {
    const first = tlCrowd(state, AT.x, AT.y, 300, 60);
    const second = tlCrowd(state, AT.x, AT.y, 300, 60, [first]);
    assert.equal(onBoss(first) !== onBoss(second), true);
    state.t += 2;
  }
  // 무기마다 따로 센다
  aimWho(state, 'grenade');
  assert.equal(onBoss(tlCrowd(state, AT.x, AT.y, 300, 60)), true);
  // 한 줄로 베는 무기는 보스가 걸리는 쪽을 고른다
  const a = tlBestLine(state, AT.x, AT.y + 2, 640, 50, 12);
  assert.equal(Math.abs(Math.sin(a)) < 0.3, true);
});

test('기본 사격: 화면에 보이는 보스에게는 탄이 닿는다', () => {
  for (const [dx, dy] of [[0, -390], [180, -330], [-190, 60]]) {
    const state = field();
    const boss = bossAt(state, AT.x + dx, AT.y + dy);
    const hp = boss.hp;
    state.player.fireCd = 0;
    for (let i = 0; i < 90; i++) {
      hold(boss, AT.x + dx, AT.y + dy);
      stepNight(state, STEP, { x: 0, y: 0 });
    }
    assert.equal(boss.hp < hp, true, `${dx}, ${dy}에서 맞지 않았다`);
  }
  assert.equal(PLAYER.shotRange * AIM.far > 400, true);
});

test('모든 무기: 보스와 떼가 함께 있으면 6초 안에 보스를 때린다', () => {
  // 걷는 길에 놓거나 몸 둘레를 도는 것은 겨누지 않는다
  const around = new Set(['landmine', 'coil', 'gong', 'orbit', 'flail', 'hoop', 'silk', 'totem', 'scarecrow', 'top', 'spikes', 'lamp', 'turret']);
  const missed = [];
  for (const def of KIT_WEAPONS) {
    if (around.has(def.id)) continue;
    const char = def.chars ? def.chars[0] : 'pio';
    const state = field(char);
    for (const key of Object.keys(state.cards.owned)) state.cards.owned[key] = 0;
    state.cards.owned[def.id] = 3;
    const far = 130;
    const boss = bossAt(state, AT.x + far, AT.y);
    for (let i = 0; i < 30; i++) still(state, 'moth', AT.x - 130 + (i % 6) * 9, AT.y - 20 + Math.floor(i / 6) * 9);
    if (def.id === 'split') state.player.fireCd = 0;
    const hp = boss.hp;
    let hit = false;
    for (let i = 0; i < 360 && !hit; i++) {
      hold(boss, AT.x + far, AT.y);
      stepNight(state, STEP, { x: 0, y: 0 });
      hit = boss.hp < hp;
    }
    if (!hit) missed.push(def.name);
  }
  assert.deepEqual(missed, []);
  assert.equal(Object.keys(TOOL_SPEC).length > 20 && Object.keys(EVO_SPEC).length > 20 && Boolean(ENEMIES.kingBurr), true);
});

const casts = state => (state.tools ? state.tools.casts : []); // 첫 틱에는 아직 없다
// 진화한 무기 하나만 든 판. 보스는 오른쪽에, 떼는 왼쪽에 있다
function oneSided(id, fused, far = 170) {
  const def = KIT_WEAPONS.find(item => item.id === id);
  const state = field(def.chars[0]);
  for (const key of Object.keys(state.cards.owned)) state.cards.owned[key] = 0;
  state.cards.owned[id] = fused ? 5 : 3;
  if (fused) {
    state.cards.owned.thunder = 3;
    assert.ok(applyFuse(state, id, 'thunder'), `${id} 진화`);
    state.draft.fusing = null;
  }
  const boss = bossAt(state, AT.x + far, AT.y);
  boss.maxHp = boss.hp = 1e7;
  for (let i = 0; i < 40; i++) still(state, 'moth', AT.x - 190 + (i % 8) * 9, AT.y - 20 + Math.floor(i / 8) * 9);
  return { state, boss };
}

// "보스는 안때리고 반대쪽 잡몹만 때려서": 과수원 첫 보스가 바로 옆에 서 있는데 섬광포의 굵은 빛줄기가 두 번에 한 번은 등 뒤로 나갔다
test('내 자리에서 한쪽으로 크게 쏘는 무기는 보스가 닿으면 언제나 보스 쪽으로 나간다', () => {
  for (const [id, kind, fused] of [['split', 'beam', true], ['spray', 'tide', true], ['boomerang', 'moon', true], ['twin', 'guardian', true], ['cart', 'cart', false], ['spray', null, false]]) {
    const { state, boss } = oneSided(id, fused);
    const seen = new Map(); // 쏜 것 → 처음 방향
    for (let i = 0; i < 60 * 14; i++) {
      hold(boss, AT.x + 170, AT.y);
      stepNight(state, STEP, { x: 0, y: 0 });
      const list = kind ? casts(state).filter(item => item.kind === kind) : state.tools ? state.tools.spray.list : [];
      for (const item of list) if (!seen.has(item.id)) seen.set(item.id, item.a);
    }
    assert.equal(seen.size >= 4, true, `${id} ${kind}: ${seen.size}번밖에 쏘지 않았다`);
    for (const a of seen.values()) assert.equal(Math.cos(a) > 0.8, true, `${id} ${kind}: 보스를 두고 ${a.toFixed(2)} 쪽으로 쏘았다`);
  }
});

test('섬광포는 쏘는 동안 움직이는 보스를 따라가고, 보스가 없으면 떼를 겨눈다', () => {
  const { state, boss } = oneSided('split', true);
  let on = 0;
  let all = 0;
  for (let i = 0; i < 60 * 12; i++) {
    const turn = i / 60 * 0.9; // 보스가 내 둘레를 돈다(초당 150px 남짓)
    hold(boss, AT.x + Math.cos(turn) * 170, AT.y + Math.sin(turn) * 170);
    stepNight(state, STEP, { x: 0, y: 0 });
    for (const item of casts(state)) {
      if (item.kind !== 'beam' || !item.lit) continue;
      all += 1;
      const off = wrapAngle(Math.atan2(boss.y - 30 - item.y, boss.x - item.x) - item.a);
      on += Math.abs(Math.sin(off)) * Math.hypot(boss.x - item.x, boss.y - 30 - item.y) < item.half + boss.radius && Math.cos(off) > 0;
    }
  }
  assert.equal(all > 100, true);
  assert.equal(on / all > 0.9, true, `빛줄기가 보스에 닿은 몫 ${(on / all).toFixed(2)}`);
  boss.dead = true;
  const before = state.tools.casts.length ? Math.max(...state.tools.casts.map(item => item.id)) : 0;
  const swarm = [];
  for (let i = 0; i < 60 * 6; i++) {
    stepNight(state, STEP, { x: 0, y: 0 });
    for (const item of state.tools.casts) if (item.kind === 'beam' && item.id > before && item.lit && !swarm.includes(item)) swarm.push(item);
  }
  assert.equal(swarm.length > 0 && swarm.every(item => Math.cos(item.to) < -0.8), true, '떼가 있는 왼쪽');
});

test('필살은 보스가 닿으면 보스에게 떨어진다', () => {
  const { state, boss } = oneSided('blaze', false);
  for (let i = 0; i < 4; i++) {
    state.draft.finish.blaze = 1e6;
    let item = null;
    for (let j = 0; j < 240 && !item; j++) {
      hold(boss, AT.x + 170, AT.y);
      stepNight(state, STEP, { x: 0, y: 0 });
      item = casts(state).find(cast => cast.kind === 'finish' && !cast.seen);
    }
    assert.ok(item);
    item.seen = true;
    assert.equal(Math.hypot(item.x - boss.x, item.y - (boss.y - 30)) < 2, true);
  }
});

test('두 보스가 함께 있으면 가까운 쪽', () => {
  const state = field();
  const mid = bossAt(state, AT.x + 200, AT.y);
  state.boss = { kind: 'boss', id: 999999, x: AT.x - 120, y: AT.y, radius: 50, state: 'walk' };
  grid(state);
  assert.equal(aimBoss(state, AT.x, AT.y, 290), state.boss);
  state.boss.x = AT.x - 260;
  assert.equal(aimBoss(state, AT.x, AT.y, 290), mid);
});
