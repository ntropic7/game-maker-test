// 「지금 할 일」 한 줄(main.js hudFor가 hud.objective에 싣고, UI가 위쪽 HUD 아래에 그린다). 순수 함수(상태를 읽기만 한다).
// v0.28(오너 테스트 #8 "게임중간중간나오는 메세지도 똑같아. 다 AI메세지같아"): 늘 떠 있던 줄(주민 찾기 · 더 모으기 · 보스 처치하기 …)을 없앴다.
// 지금 안 하면 잃는 것과 판을 끝내는 데 필요한 것만, 명사로 짧게 띄운다. 위에 있는 것이 먼저다:
//   첫 판 안내 → 납치 중인 주민 · 상자 → 둥지에 잡힌 주민 → 등대를 갉는 빛갉이 → 진화 준비 → 누리 · 모자란 주민
// tone: guide(청록, 첫 판 안내) · danger(빨강, 잃기 직전) · gold(금빛, 진화 · 끝내기)
import { missionGoal } from './mission.js';
import { fusedName } from './kit.js';
import { nextFuse } from './fuse.js';

const OBJ_STEP = Object.freeze({
  move: Object.freeze({ key: 'step:move', text: '화면을 끌어 이동', tone: 'guide', icon: 'arrow' }),
  moths: Object.freeze({ key: 'step:moths', text: '나방 잡기', tone: 'guide', icon: 'moth' }),
  bori: Object.freeze({ key: 'step:bori', text: '할머니에게 가기', tone: 'guide', icon: 'people' }),
  second: Object.freeze({ key: 'step:second', text: '주민 1명 더', tone: 'guide', icon: 'people' }),
  toLighthouse: Object.freeze({ key: 'step:toLighthouse', text: '등대로 데려가기', tone: 'guide', icon: 'tower' }),
});
const OBJ_TEXT = Object.freeze({
  owl: '납치된 주민 구출',
  owlSeal: '빼앗긴 상자 되찾기',
  nest: '납치된 주민 구출', // 채 가는 동안과 같은 말로(남은 시간은 둥지 둘레의 원이 보인다, loot.expireNests)
  gnawer: '등대를 갉는 빛갉이 처치',
  fuse: '등대에서 진화',
  nuri: '누리를 등대로',
  goal: '주민 {n}명 더',
});

const objMake = (key, text, tone, icon, extra = {}) => ({ key, text, tone, icon, ...extra });

export function objectiveFor(state) {
  if (!state || !state.player || ['dawn', 'fallen', 'ended'].includes(state.phase)) return null;
  if (state.firstNight && state.tutorial && !state.tutorial.done && OBJ_STEP[state.tutorial.step]) return OBJ_STEP[state.tutorial.step];
  const enemies = state.enemies || [];
  const owl = enemies.find(enemy => enemy.kind === 'owl' && !enemy.dead && enemy.state === 'carry' && enemy.carrying);
  if (owl) return owl.carrying.seal ? objMake('owl:seal', OBJ_TEXT.owlSeal, 'danger', 'seal') : objMake('owl', OBJ_TEXT.owl, 'danger', 'moth');
  if ((state.lost || []).some(item => item.nest && !item.seal)) return objMake('nest', OBJ_TEXT.nest, 'danger', 'nest');
  if (enemies.some(enemy => enemy.kind === 'gnawer' && !enemy.dead && enemy.state === 'gnaw')) return objMake('gnawer', OBJ_TEXT.gnawer, 'danger', 'gnawer');
  // 진화: 무기 5단계 + 속성 3단계가 되면 등대로 들어가라고 한 줄(그림은 그 무기, 테두리는 그 속성)
  const pair = nextFuse(state);
  if (pair) return objMake(`fuse:${pair.weapon}:${pair.el}`, OBJ_TEXT.fuse, 'gold', 'star', { fuse: { weapon: pair.weapon, el: pair.el, name: fusedName(pair.weapon, pair.el) } });
  if (state.dawnBlocked) return objMake('goal', OBJ_TEXT.goal.replace('{n}', String(Math.max(1, missionGoal(state) - (state.stats.banked || 0)))), 'gold', 'people');
  if (state.nuri) return objMake('nuri', OBJ_TEXT.nuri, 'gold', 'sun');
  return null;
}

// ── 보이는 목표 고르기(깜빡임 방지): 새 목표가 OBJ_SETTLE초 이어지고, 지금 목표가 OBJ_HOLD초 넘게 보였을 때만 바꾼다.
// 판 시간으로 센다(멈춤 · 카드 창 동안은 흐르지 않는다). memo는 판마다 새로(main.js startRun) ──
export const OBJ_HOLD = 1;
export const OBJ_SETTLE = 0.25;
export function createObjectivePace() {
  return { shown: null, since: -Infinity, cand: null, candKey: '', candAt: 0 };
}
const objKey = obj => (obj ? `${obj.key}|${obj.text}` : '');
export function objectivePace(memo, next, t) {
  const key = objKey(next);
  if (key === objKey(memo.shown)) {
    memo.cand = null;
    memo.candKey = '';
    return memo.shown;
  }
  // 진화를 고른 순간에는 바로 치운다(판 시간이 멎은 동안 "등대에서 진화"가 남아 있었다)
  if (memo.shown && memo.shown.fuse && !(next && next.fuse)) {
    memo.shown = next;
    memo.since = t;
    memo.cand = null;
    memo.candKey = '';
    return memo.shown;
  }
  if (memo.candKey !== key) {
    memo.cand = next;
    memo.candKey = key;
    memo.candAt = t;
  }
  // 처음 한 줄은 바로 보인다
  if (!memo.shown && memo.since === -Infinity) {
    memo.shown = next;
    memo.since = t;
    memo.cand = null;
    memo.candKey = '';
    return memo.shown;
  }
  if (t - memo.candAt >= OBJ_SETTLE && t - memo.since >= OBJ_HOLD) {
    memo.shown = next;
    memo.since = t;
    memo.cand = null;
    memo.candKey = '';
  }
  return memo.shown;
}
