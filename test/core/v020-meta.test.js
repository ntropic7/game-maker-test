// v0.20 판 밖 성장(로드맵 M2): 2탄·깊은 밤 열림, 도전 과제, 진동 설정 (시작 선물은 v0.32부터 엽전으로 사는 시작 아이템: v032-start-items.test.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultProfile, applyRun, isUnlocked, isDeepUnlocked, normalizeProfile, NIGHT_HOLD } from '../../src/save.js';
import { ACHIEVEMENTS } from '../../src/achievements.js';

const summaryOf = (extra = {}) => ({ result: 'dawn', time: 330, banked: 55, maxLine: 9, maxBurstKills: 20, named: [], golds: 0, dazzling: 0, maxK: 0, goldLog: [], bankLog: [], evolved: [], goldGifts: [], wicks: 0, event: null, tipsNew: [], deathCause: null, firstNight: false, night: 'orchard', character: 'pio', level: 10, heartsLost: 3, beaconLost: 4, kinds: {}, evolutions: [], ...extra });

test('2탄은 1탄 새벽 1번이면 열리고, 깊은 밤은 그 밤에서 새벽을 맞으면 열린다', () => {
  // v0.21(Core-M): 안개 나루는 보류(save.NIGHT_HOLD)라 열리지 않는다. 남겨 둔 열림 규칙은 보류를 잠시 풀고 검사한다.
  assert.equal(isUnlocked(applyRun(defaultProfile(), summaryOf()).profile, 'ferry'), false, '보류 중');
  NIGHT_HOLD.ferry = false;
  let p = defaultProfile();
  p.tutorialDone = true;
  assert.equal(isUnlocked(p, 'ferry'), false);
  const r = applyRun(p, summaryOf());
  assert.equal(isUnlocked(r.profile, 'ferry'), true);
  assert.deepEqual(r.unlockedNow, { id: 'ferry', name: '안개 나루' });
  NIGHT_HOLD.ferry = true;
  assert.equal(isDeepUnlocked(r.profile, 'orchard'), true);
  assert.equal(isDeepUnlocked(r.profile, 'ferry'), false);
});

test('도전 과제: 판 요약으로 판정해 새로 달성한 것만 돌려주고, 보상 장비를 시작 아이템으로 팔기 시작한다', () => {
  const p = defaultProfile();
  p.tutorialDone = true;
  const r = applyRun(p, summaryOf({ evolutions: [{ id: 'orbit' }], banked: 82 }));
  const ids = r.achievements.newly.map(a => a.id);
  assert.ok(ids.includes('firstDawn') && ids.includes('firstEvo') && ids.includes('rescue80'), ids.join(','));
  assert.deepEqual(r.achievements.gifts.sort(), ['bell', 'boots', 'oil']);
  const again = applyRun(r.profile, summaryOf());
  assert.ok(!again.achievements.newly.some(a => a.id === 'firstDawn'), '한 번만');
  // v0.21: 보류 중인 나루 과제(hidden)는 목록에서 빠진다
  assert.equal(ACHIEVEMENTS.filter(item => !item.hidden).length, r.achievements.total);
});

test('저장 형식: 진동 설정·도전 과제·시작 아이템·깊은 밤 기록이 정규화된다(모르는 값은 버린다)', () => {
  const p = normalizeProfile({ version: 1, settings: { vibrate: false }, achievements: { firstDawn: true, bogus: true }, startGift: { pio: 'flint' }, startItems: { last: ['flint', 'nope', 'startLevel', 'flint', 'boots', 'bell'] }, deep: { orchard: { runs: 2, clears: 1, bestRank: 'A', bestScore: 77 } } });
  assert.equal(p.settings.vibrate, false);
  assert.deepEqual(p.achievements, { firstDawn: true });
  assert.deepEqual(p.startItems, { last: ['flint', 'startLevel', 'boots'] }, '모르는 것 · 겹친 것은 버리고 셋까지');
  assert.equal('startGift' in p, false, '옛 시작 선물 칸은 사라진다');
  assert.deepEqual(p.deep.orchard, { runs: 2, clears: 1, bestRank: 'A', bestScore: 77 });
});
