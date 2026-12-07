// v0.20 판 밖 성장(로드맵 M2): 2탄·깊은 밤 열림, 도전 과제, 시작 선물, 진동 설정
import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultProfile, applyRun, isUnlocked, isDeepUnlocked, startGiftFor, unlockedStartGifts, normalizeProfile } from '../../src/save.js';
import { ACHIEVEMENTS } from '../../src/achievements.js';
import { startNight } from '../../src/core/sim.js';

const summaryOf = (extra = {}) => ({ result: 'dawn', time: 330, banked: 55, maxLine: 9, maxBurstKills: 20, named: [], golds: 0, dazzling: 0, maxK: 0, goldLog: [], bankLog: [], evolved: [], goldGifts: [], wicks: 0, event: null, tipsNew: [], deathCause: null, firstNight: false, night: 'orchard', character: 'pio', level: 10, heartsLost: 3, beaconLost: 4, kinds: {}, evolutions: [], ...extra });

test('2탄은 1탄 새벽 1번이면 열리고, 깊은 밤은 그 밤에서 새벽을 맞으면 열린다', () => {
  let p = defaultProfile();
  p.tutorialDone = true;
  assert.equal(isUnlocked(p, 'ferry'), false);
  const r = applyRun(p, summaryOf());
  assert.equal(isUnlocked(r.profile, 'ferry'), true);
  assert.deepEqual(r.unlockedNow, { id: 'ferry', name: '안개 나루' });
  assert.equal(isDeepUnlocked(r.profile, 'orchard'), true);
  assert.equal(isDeepUnlocked(r.profile, 'ferry'), false);
});

test('도전 과제: 판 요약으로 판정해 새로 달성한 것만 돌려주고, 보상 시작 선물이 해금된다', () => {
  const p = defaultProfile();
  p.tutorialDone = true;
  const r = applyRun(p, summaryOf({ evolutions: [{ id: 'orbit' }], banked: 82 }));
  const ids = r.achievements.newly.map(a => a.id);
  assert.ok(ids.includes('firstDawn') && ids.includes('firstEvo') && ids.includes('rescue80'), ids.join(','));
  assert.deepEqual(r.achievements.gifts.sort(), ['bell', 'boots', 'oil']);
  const again = applyRun(r.profile, summaryOf());
  assert.ok(!again.achievements.newly.some(a => a.id === 'firstDawn'), '한 번만');
  assert.equal(ACHIEVEMENTS.length, r.achievements.total);
});

test('시작 선물: 해금된 장비만 고를 수 있고, 판 시작 때 1단계로 들고 간다(첫 판은 없음). 솜 누비옷은 하트 +1', () => {
  const p = defaultProfile();
  p.tutorialDone = true;
  p.startGift.pio = 'boots';
  assert.equal(startGiftFor(p, 'pio'), null, '해금 전');
  p.achievements = { firstDawn: true, noHit: true };
  assert.deepEqual(unlockedStartGifts(p).sort(), ['boots', 'coat']);
  assert.equal(startGiftFor(p, 'pio'), 'boots');
  const state = startNight({ seed: 3, firstNight: false, startGift: 'boots' });
  assert.equal(state.cards.owned.boots, 1);
  const coat = startNight({ seed: 3, firstNight: false, startGift: 'coat' });
  assert.equal(coat.player.maxHearts, 6);
  const first = startNight({ seed: 3, firstNight: true, startGift: 'boots' });
  assert.equal(first.cards.owned.boots, 0, '첫 판은 선물 없음');
});

test('저장 형식: 진동 설정·도전 과제·시작 선물·깊은 밤 기록이 정규화된다(모르는 값은 버린다)', () => {
  const p = normalizeProfile({ version: 1, settings: { vibrate: false }, achievements: { firstDawn: true, bogus: true }, startGift: { pio: 'flint', daol: 'nope' }, deep: { orchard: { runs: 2, clears: 1, bestRank: 'A', bestScore: 77 } } });
  assert.equal(p.settings.vibrate, false);
  assert.deepEqual(p.achievements, { firstDawn: true });
  assert.equal(p.startGift.pio, 'flint');
  assert.equal(p.startGift.daol, null);
  assert.deepEqual(p.deep.orchard, { runs: 2, clears: 1, bestRank: 'A', bestScore: 77 });
});
