// v0.28 진화: 무기 5단계 + 속성 3단계를 등대에서 합친다(설계 docs/design/afterlight-v028-draft.md §2~5). 짝이 정해져 있지 않다: 어떤 무기든 어떤 속성과도.
// v0.36 한 판에 진화할 수 있는 수가 정해져 있다(draft.evoMax, 처음 두 번). 대장간에서 비싸게 늘린다(오너 테스트 #13 "진화개수정해놓고 돈으로 진화제한해제 비싸게파는게낫겠고")
// 준비된 채 등대 원에 들어가면 진화 창이 열린다(사람을 데려오지 않아도 된다). 합치면 속성 칸이 비어 다음 무기를 준비할 수 있다.
// 합치는 순간 화면이 멎었다가 둘레의 적을 한꺼번에 쓸어 버린다: 진화가 약해 보였던 것(오너 테스트 #8)을 눈으로도 뒤집는다.
// 목록 · 수치 kit.js, 창 여는 순서 lighthouse.js, 맞은 적에게 하는 일 elements.js, 그림 render/toolFx.js
// v0.36 각성(kit.js KIT_AWAKE): 진화한 무기를 세 번 더 키우면 카드 창이 닫히는 순간 그 자리에서 한 번 더 바뀐다. 등대에 갈 필요가 없다.
// 사건: fuseReady { weapon, el } · fused { weapon, el, x, y } · awake { weapon, el, x, y } · fuseWipe { x, y, r, el, hits }
import { FUSE_SPEC, KIT_AWAKE, KIT_EVOLVED, KIT_ELEMENTS, KIT_ELEMENT_MAX, KIT_WEAPONS, KIT_WEAPON_MAX, evoLeft, fusedEl, kitFor } from './kit.js';
import { dist2 } from './math.js';
import { announce, emit } from './run.js';
import { GROWTH_COPY } from './growthCopy.js';
import { damageEnemy, damageBoss } from './damage.js';
import { itemChar } from './items.js';
import { toughUnit } from './enemies.js';

// 지금 합칠 수 있는 짝 [{ weapon, el }]: 무기는 목록 순서, 속성은 가진 순서. 진화를 다 썼으면 없다
export const fusePairs = state => (evoLeft(state) ? fuseMatches(state) : []);
function fuseMatches(state) {
  const { owned } = state.cards;
  const char = itemChar(state);
  const weapons = KIT_WEAPONS.filter(item => kitFor(item, char) && (owned[item.id] || 0) >= KIT_WEAPON_MAX && !fusedEl(state, item.id));
  const elements = KIT_ELEMENTS.filter(item => (owned[item.id] || 0) >= KIT_ELEMENT_MAX);
  const out = [];
  for (const el of elements) for (const weapon of weapons) out.push({ weapon: weapon.id, el: el.id });
  return out;
}

// 창에 보일 짝(최대 slots): 무기와 속성이 되도록 겹치지 않게 고른다
export function fuseChoices(state) {
  const pairs = fusePairs(state);
  if (pairs.length <= FUSE_SPEC.slots) return pairs;
  const out = [];
  const used = {};
  while (out.length < FUSE_SPEC.slots) {
    let best = null;
    let score = Infinity;
    for (const pair of pairs) {
      if (out.includes(pair)) continue;
      const n = (used[pair.weapon] || 0) + (used[pair.el] || 0);
      if (n < score) {
        score = n;
        best = pair;
      }
    }
    out.push(best);
    used[best.weapon] = (used[best.weapon] || 0) + 1;
    used[best.el] = (used[best.el] || 0) + 1;
  }
  return out;
}

// 지금 등대에 들어가면 고를 수 있는 진화(안내 줄 · HUD · 등대 빛). 없으면 null
export function nextFuse(state) {
  return state.draft && state.draft.readyAt !== null ? fusePairs(state)[0] || null : null;
}

// 준비된 순간을 한 번 알린다(HUD "등대에서 진화"). 단계가 바뀐 뒤마다 부른다
export function noteFuseReady(state) {
  const draft = state.draft;
  if (!draft) return;
  const pairs = fusePairs(state);
  if (!pairs.length) {
    draft.readyAt = null;
    draft.want = false;
    // 짝은 맞는데 진화를 다 썼다: 한 판에 한 번만 까닭을 알린다
    if (!draft.fullTold && !evoLeft(state) && fuseMatches(state).length) {
      draft.fullTold = true;
      announce(state, null, GROWTH_COPY.evo.full, 3.2, 'info');
    }
    return;
  }
  if (draft.readyAt !== null) return;
  draft.readyAt = state.t;
  emit(state, 'fuseReady', { weapon: pairs[0].weapon, el: pairs[0].el, x: state.player.x, y: state.player.y });
}

// 매 틱(lighthouse.updateLighthouse): 준비된 채 원에 들어오면 창이 열릴 때까지 기억한다(맡기기가 먼저 끝나야 열린다)
export function updateFuse(state, inside) {
  const draft = state.draft;
  if (!draft) return;
  if (!inside) draft.skip = false;
  if (inside && draft.readyAt !== null && !draft.skip && state.phase === 'playing') draft.want = true;
  if (draft.waking.length && !draft.fusing && state.phase === 'playing') wake(state, draft.waking.shift());
  const fusing = draft.fusing;
  if (!fusing) return;
  if (!fusing.done && state.t >= fusing.blastAt) {
    fusing.done = true;
    fuseWipe(state, fusing);
  }
  if (state.t >= fusing.blastAt + 1.4) draft.fusing = null;
}
export const fusePending = state => Boolean(state.draft && state.draft.want);

// "나중에": 원 밖으로 나갔다 다시 들어올 때까지 묻지 않는다
export function skipFuse(state) {
  state.draft.want = false;
  state.draft.skip = true;
}

// 진화한 무기로 바꾸기만 한다(짝 · 연출 · 사건 없이). 시험장(arena.js)은 이것만 쓴다
export function fuseInto(state, weapon, el) {
  const { cards, draft } = state;
  const at = Math.round(state.t * 10) / 10;
  draft.fused[weapon] = { el, t: at, plus: 0 };
  draft.fusions.push({ weapon, el, t: at });
  // 진화한 모습의 움직임(kit.js KIT_EVOLVED). 도구 열 가지와 등불 · 운석은 fusedEl을 보고 스스로 바뀐다
  const { form } = KIT_EVOLVED[weapon];
  if (form === 'a') cards.evolved[weapon] = true;
  else if (form === 'b') cards.evolvedB[weapon] = true;
  return at;
}
export function applyFuse(state, weapon, el) {
  const { cards, draft, player } = state;
  if (!fusePairs(state).some(pair => pair.weapon === weapon && pair.el === el)) return false;
  cards.owned[el] = 0; // 속성은 무기 안으로 들어가고 칸이 빈다
  draft.want = false;
  draft.readyAt = null;
  const at = fuseInto(state, weapon, el);
  state.stats.evolutions.push({ id: weapon, card: `fuse:${weapon}:${el}`, t: at, via: 'fuse', el });
  draft.fusing = { weapon, el, x: player.x, y: player.y, t0: state.t, blastAt: state.t + 0.04, done: false };
  state.hitStop = Math.max(state.hitStop, FUSE_SPEC.stop);
  player.inv = Math.max(player.inv, FUSE_SPEC.guard);
  cards.holdUntil = Math.max(cards.holdUntil || 0, state.t + 1.5); // 밀린 창은 연출이 끝난 뒤에
  emit(state, 'fused', { weapon, el, x: player.x, y: player.y });
  noteFuseReady(state);
  return true;
}

// 각성하는 순간: 진화보다 짧은 장면(evoFx.js)과 함께 둘레를 한 번 쓸어 버린다
function wake(state, weapon) {
  const { cards, draft, player } = state;
  const el = fusedEl(state, weapon);
  draft.fusing = { weapon, el, x: player.x, y: player.y, t0: state.t, blastAt: state.t + 0.04, done: false, awake: true };
  state.hitStop = Math.max(state.hitStop, KIT_AWAKE.stop);
  player.inv = Math.max(player.inv, KIT_AWAKE.guard);
  cards.holdUntil = Math.max(cards.holdUntil || 0, state.t + 1.2); // 밀린 창은 장면이 끝난 뒤에
  emit(state, 'awake', { weapon, el, x: player.x, y: player.y });
}

// 화면을 쓸어 버리는 한 방. 가까운 것부터 퍼지는 그림은 렌더가 만든다
const fuseHit = [];
function fuseWipe(state, fusing) {
  const spec = FUSE_SPEC.wipe;
  const { player } = state;
  const damage = toughUnit(state) * spec.hit;
  let hits = 0;
  for (const enemy of state.grid.query(player.x, player.y, spec.r + 60, fuseHit)) {
    if (enemy.dead || enemy.practice || enemy.airborne) continue;
    const d2 = dist2(enemy.x, enemy.y, player.x, player.y);
    if (d2 > spec.r * spec.r) continue;
    hits++;
    const d = Math.sqrt(d2) || 1;
    if (damageEnemy(state, enemy, enemy.midboss ? enemy.maxHp * spec.boss : damage, 'fuse', 0, 0, 0) || enemy.midboss) continue;
    enemy.kvx = ((enemy.x - player.x) / d) * 320;
    enemy.kvy = ((enemy.y - player.y) / d) * 320;
  }
  const boss = state.boss;
  if (boss && boss.state !== 'dead' && boss.state !== 'enter' && dist2(boss.x, boss.y, player.x, player.y) < spec.r * spec.r) {
    damageBoss(state, boss.maxHp * spec.boss, 'shot', 'fuse');
    hits++;
  }
  emit(state, 'fuseWipe', { x: Math.round(player.x), y: Math.round(player.y), r: spec.r, el: fusing.el, weapon: fusing.weapon, hits, awake: Boolean(fusing.awake) });
}
