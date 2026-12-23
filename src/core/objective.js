// v0.23 「지금 할 일」(UI 팀, 지시서 v023-ui §3 · PM 추가 지시 2): 판 상태 → 늘 보이는 목표 한 줄 { key, text, tone, icon } | null.
// 순수 함수(상태를 읽기만 한다). main.js hudFor가 hud.objective에 싣고, UI는 위쪽 HUD 아래 고정 자리에 한 줄로 그린다.
// 우선순위(위가 먼저):
//   1 첫 판 안내 단계 → 2 부엉이가 사람을 들고 감 → 2b 둥지에 잡힌 주민(v0.26) → 3 빛갉이가 등대에 붙음 → 4 누리를 데려가면 새벽 → 5 구조 목표까지 n명(누리가 기다림)
//   → 6 막 보스(성났으면 서둘러) → 7 물결 예고 · 물결 중 → 8 줄 3명 이상 + 등대 참 → 9 줄 1~2명(등대가 차는 중) → 10 찾기
// 새벽 조건(mission.js · lighthouse.resolveBank): 장수풍뎅이가 쓰러지면 누리가 줄에 서고, 누리를 맡기고 구조 목표도 채워야 새벽이다.
// 목표가 모자라면 누리는 등대에서 기다리고(state.dawnBlocked), 목표를 채우는 맡기기에서 새벽이 온다.
// 구조 수(지금/목표)는 위쪽 구조 칩이 늘 보여 주므로 이 줄에는 붙이지 않는다(PM: 겹치면 빼도 된다).
// tone: guide(청록, 길 안내) · danger(빨강, 위협) · gold(금빛, 새벽 · 머금기) · boss(주황, 막 보스)
import { missionGoal } from './mission.js';

// 첫 판 안내 단계(director STEPS) → 그 단계의 할 일. 'bank' 뒤(카드 · 자유 단계)는 보통 줄을 쓴다
const OBJ_STEP = Object.freeze({
  move: Object.freeze({ key: 'step:move', text: '화면을 끌어서 이동하기', tone: 'guide', icon: 'arrow' }),
  moths: Object.freeze({ key: 'step:moths', text: '나방 처치하기 · 무기는 자동 발사', tone: 'guide', icon: 'moth' }),
  bori: Object.freeze({ key: 'step:bori', text: '보리 할머니에게 다가가기', tone: 'guide', icon: 'people' }),
  second: Object.freeze({ key: 'step:second', text: '주민 1명 더 데려오기', tone: 'guide', icon: 'people' }),
  toLighthouse: Object.freeze({ key: 'step:toLighthouse', text: '주민을 등대로 데려가기', tone: 'guide', icon: 'tower' }),
});
// 막 보스 → 쓰러뜨려야 하는 까닭(조사까지 붙인 글). 마지막 보스(장수풍뎅이 · 나루 해오라기)는 누리를 구한다
const OBJ_BOSS = Object.freeze({
  kingBurr: Object.freeze({ text: '왕밤송이 처치하기', icon: 'burr' }),
  queenSpider: Object.freeze({ text: '왕거미 처치하기', icon: 'queenSpider' }),
  beetle: Object.freeze({ text: '장수풍뎅이 처치하기', icon: 'beetle' }),
  heron: Object.freeze({ text: '해오라기 처치하기', icon: 'heron' }),
});
const OBJ_TEXT = Object.freeze({
  owl: '부엉이를 처치해 주민 되찾기',
  owlSeal: '부엉이를 처치해 상자 되찾기',
  nest: '둥지에 잡힌 주민 {n}명 구하기', // v0.26: 늦으면 잃는다(loot.expireNests)
  gnawer: '등대를 갉는 빛갉이 처치하기',
  nuri: '누리를 등대로 데려가기',
  goal: '주민 {n}명 더 구하기',
  enraged: '분노한 보스 빨리 처치하기',
  wave: '등대 근처에서 버티기',
  infuseReady: '주민 3명 이상 등대로 데려가기',
  more: '주민을 더 모아 등대로 가기',
  charging: '등대 충전 중 · 주민 더 모으기',
  find: '길 잃은 주민 찾기',
});
// 빛 머금기 문턱(config INFUSION.minBank, 회복 문턱과 같다). 글에 숫자가 들어 있어 여기 둔다(값이 바뀌면 글도 바꾼다)
const OBJ_INFUSE_MIN = 3;

const objMake = (key, text, tone, icon) => ({ key, text, tone, icon });

export function objectiveFor(state) {
  if (!state || !state.player || ['dawn', 'fallen', 'ended'].includes(state.phase)) return null;
  // 1 첫 판 안내 단계(그 일을 할 때까지 남는다)
  if (state.firstNight && state.tutorial && !state.tutorial.done && OBJ_STEP[state.tutorial.step]) return OBJ_STEP[state.tutorial.step];
  const enemies = state.enemies || [];
  // 2 부엉이가 무언가를 들고 가장자리로 난다
  const owl = enemies.find(enemy => enemy.kind === 'owl' && !enemy.dead && enemy.state === 'carry' && enemy.carrying);
  if (owl) return owl.carrying.seal ? objMake('owl:seal', OBJ_TEXT.owlSeal, 'danger', 'seal') : objMake('owl', OBJ_TEXT.owl, 'danger', 'moth');
  // 2b v0.26 부엉이 둥지에 잡힌 주민(25초 안에 못 구하면 잃는다). 봉인 상자 둥지는 사람이 아니라 빼고, 남은 초는 둥지 고리와 가장자리 화살표가 보인다
  const nested = (state.lost || []).reduce((n, item) => n + (item.nest && !item.seal ? 1 : 0), 0);
  if (nested) return objMake('nest', OBJ_TEXT.nest.replace('{n}', String(nested)), 'danger', 'nest');
  // 3 빛갉이가 등대에 붙어 갉는다
  if (enemies.some(enemy => enemy.kind === 'gnawer' && !enemy.dead && enemy.state === 'gnaw')) return objMake('gnawer', OBJ_TEXT.gnawer, 'danger', 'gnawer');
  // 4 누리가 풀려났는데 아직 안 맡겼다 · 5 누리를 맡겼는데 구조 목표가 모자라 등대에서 기다린다
  if (state.dawnBlocked) {
    const need = Math.max(1, missionGoal(state) - (state.stats.banked || 0));
    return objMake('goal', OBJ_TEXT.goal.replace('{n}', String(need)), 'gold', 'people');
  }
  if (state.nuri) return objMake('nuri', OBJ_TEXT.nuri, 'gold', 'sun');
  // 6 막 보스(또는 막이 없는 밤의 보스)
  const ab = state.actBoss;
  const kind = ab ? ab.kind : state.boss && state.boss.state !== 'dead' ? (state.boss.type === 'heron' ? 'heron' : 'beetle') : null;
  if (kind) {
    const boss = OBJ_BOSS[kind] || OBJ_BOSS.beetle;
    // v0.27 5단계(붉은 달 밤)는 보스가 처음부터 분노해 있어 "빨리 처치하기"가 뜻이 없다
    if (ab && ab.enraged && state.step !== 5) return objMake(`boss:${kind}:enraged`, OBJ_TEXT.enraged, 'danger', boss.icon);
    return objMake(`boss:${kind}`, boss.text, 'boss', boss.icon);
  }
  // 7 물결 예고 · 물결 중
  const wave = state.wave;
  if (wave && ((wave.warningAt !== null && wave.warningAt !== undefined) || state.t < (wave.activeUntil || 0))) return objMake('wave', OBJ_TEXT.wave, 'danger', 'moth');
  // 8 · 9 줄(봉인 상자는 사람이 아니다)
  const people = state.line.reduce((n, member) => n + (member.seal ? 0 : 1), 0);
  const charged = state.lighthouse && state.lighthouse.charge >= 1;
  if (people >= OBJ_INFUSE_MIN && charged) return objMake('infuse', OBJ_TEXT.infuseReady, 'gold', 'tower');
  if (people >= 1) return charged ? objMake('more', OBJ_TEXT.more, 'guide', 'people') : objMake('charging', OBJ_TEXT.charging, 'guide', 'tower');
  // 10
  return objMake('find', OBJ_TEXT.find, 'guide', 'people');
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
