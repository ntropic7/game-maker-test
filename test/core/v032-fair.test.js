// v0.32 단계 2~5도 공정한가: 다친 까닭이 모두 아는 것이고, 몸이 닿은 것이 아니면 0.9초 넘게 먼저 보여 줬다.
// 1단계는 v012-sweep · qa-explore가 온전한 판으로 본다. 여기서는 새 몹 떼와 첫 보스가 나오는 4분까지만 봇으로 돌린다(마지막 보스의 불은 v032-steps).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, BOSS_SPECIAL, STEP_PACKS, STEP_STAR } from '../../src/core/config.js';
import { playBot } from './helpers12.js';

const KIND = { biterDash: 'biter', slam: 'slam', ash: 'ash', charge: 'charge', spine: 'spine', kingBurrRoll: 'kingBurrRoll', wisp: 'wisp', boarCharge: 'boarCharge', leap: 'leap', skyStar: 'skyStar', bat: 'bat', hopper: 'hopper', twister: 'twister' };
const WARN = { twisterAim: 'twister', burrCharge: 'spine', midbossNovaCharge: 'spine', midbossSpiralCharge: 'spine', midbossCharge: 'kingBurrRoll', wispBlink: 'wisp', boarAim: 'boarCharge', starFall: 'skyStar', batWarn: 'bat', hopperPack: 'hopper' };
// v0.33 보스 특기는 moveWarn 하나로 알린다(kind = 다치게 하는 까닭). 떨어진 밤송이에서 튀는 가시도 그 예고(십자)가 알린다
for (const kind of ['burrDrop', 'shadowRoll', 'webSnap', 'queenSwing', 'blade', 'starRow', 'quake']) KIND[kind] = kind;
KIND.pounce = 'pounce';
KIND.bossFire = 'charge';
const CONTACT = new Set(['moth', 'biter', 'lump', 'burr', 'apple', 'worm', 'kingBurr', 'spider', 'spiderling', 'boar', 'queenSpider', 'starbug']);

for (const step of [2, 3, 4, 5]) {
  test(`${step}단계 4분: 다친 까닭마다 0.9초 넘게 앞선 예고가 있다`, () => {
    const seen = {};
    const problems = [];
    const { state } = playBot('balanced', 77 + step, { firstNight: false, step, difficulty: step === 5 ? 'deep' : 'normal' }, (s, events) => {
      s.player.hearts = Math.max(s.player.hearts, 3); // 쓰러지지 않고 끝까지 본다
      for (const e of events) {
        const kind = e.type === 'telegraph' || e.type === 'moveWarn' ? e.kind : WARN[e.type];
        if (kind) (seen[kind] ??= []).push(e.t);
        if (kind === 'burrDrop') (seen.spine ??= []).push(e.t);
        if (e.type !== 'playerHit' || CONTACT.has(e.cause)) continue;
        if (!KIND[e.cause]) problems.push(`알 수 없는 까닭 ${e.cause}`);
        else if (!(seen[KIND[e.cause]] || []).some(t => e.t - t >= 0.89)) problems.push(`예고 없는 ${e.cause} ${e.t.toFixed(1)}초`);
      }
    }, 240);
    assert.deepEqual(problems, []);
    assert.ok(state.t > 200, `${state.t.toFixed(0)}초까지 봤다`);
  });
}

test('새로 생긴 공격은 저마다 피할 틈이 있다: 메뚜기 0.9초 · 박쥐 1초 · 별 1초 · 이어 구르기 0.8초', () => {
  assert.ok(ENEMIES.hopper.crouch + ENEMIES.hopper.air >= 0.9);
  assert.ok(Math.min(STEP_PACKS.bat.warn, STEP_PACKS.bat.warnAgain) >= 1);
  assert.ok(Math.min(STEP_STAR.warn, ENEMIES.starbug.starWarn) >= 1);
  assert.ok(BOSS_SPECIAL.rolls.telegraph >= 0.8);
});
