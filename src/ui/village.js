// v0.21 마을 화면(설계 afterlight-v021-growth.md §2.2~2.5 · §6, 글은 작가 afterlight-v021-copy.md §5).
// 위: 마을 그림 칸(villageArt.drawVillage) 위에 재화 · 마을 이름 · 마을 식구. 가운데: 고른 건물(훈련장 · 대장간 · 망루)과 건물지기 한마디.
// 아래(엄지 자리): 나가기 + 건물 탭. 잠긴 건물도 탭은 눌러지고, 열리는 조건을 한 줄로 보인다.
// 훈련과 진화 횟수는 두 번 누른다: 첫 탭은 확인 상태, 같은 줄을 한 번 더 누르면 산다(4초 지나면 확인이 풀린다. 헛탭으로 재화를 쓰지 않게).
// v0.36 무기는 칸을 누르면 큰 창이 열리고(forge.js), 그 안의 단추를 한 번 누르면 사거나 강화한다.
// 산 순간: 소리 cue('train'·'unseal'·'forge', main이 같은 cue로 진동) · 재화 숫자가 줄어들고 · 단계 점이 차며 "N단계"가 떠오르고 · 건물지기가 한마디 한다.
// 판 밖 규칙은 src/growth.js 계약(§10.3)만 쓰고, 저장 모양은 §2.7(profile.meta)만 읽는다. 보이는 글은 모두 GROWTH_COPY(작가).
// 사는 일 자체(새 프로필·저장)는 main.js가 맡는다(ctx.onTrain · onBuyWeapon · onForge · onBuyEvo가 { ok, profile, cost }를 돌려준다).
import { GROWTH_COPY } from '../core/growthCopy.js';
import { formatTime } from '../save.js';
import { trainCost, canBuyWeapon, canForge, evoState, runHistory } from '../growth.js';
import { uiV22Text } from './v22copy.js';
import { drawVillage } from './villageArt.js';
import { icon, faceSvg, uiCharFace } from './icons.js';
import { uiCount, uiEsc, uiGx, uiFill, uiIsLegend, uiIconOr, uiShardIcon, uiSentences } from './bag.js';
import { UI_FORGE_GROUPS, UI_FORGE_STARS, uiEvoCard, uiForgeBuys, uiForgeEntries, uiForgeGrid, uiForgeOwner, uiForgePlay, uiForgeSheet } from './forge.js';
import { UI_CHARS, UI_RANK_GRADES, uiVillageView } from './result.js';
import { uiAchieveCount } from './meta.js';

export const UI_VILLAGE_TABS = ['training', 'forge', 'tower'];
const UI_V_CHAR_IDS = ['pio', 'daol', 'dodam'];
// 훈련장 안 묶음: 공통 9종(모두) · 캐릭터 특기(§2.2b) 3종씩
export const UI_TRAIN_GROUPS = ['common', 'pio', 'daol', 'dodam'];
// 그림 팀 그림이 오기 전 쓰는 그림: 건물(building-<id>) · 훈련(train-<id>)
const UI_V_BUILDING_ICON = { training: 'bld-training', forge: 'bld-forge', tower: 'bld-tower' };
const UI_V_TRAIN_ICON = {
  heart: 'train-heart', power: 'train-power', swift: 'train-swift', haste: 'train-haste', reach: 'train-reach', study: 'train-study', beacon: 'train-beacon', reroll: 'reroll', revive: 'train-revive',
  pioRate: 'split', pioReach: 'long', pioExtra: 'evo-split', daolThread: 'silk', daolField: 'wide', daolExtra: 'fieldCount', dodamReady: 'exp-builder', dodamLife: 'sturdy', dodamExtra: 'turret',
};
// 특기 id는 캐릭터 id로 시작한다(설계 §2.2b: pioRate · daolThread · dodamReady …). 그 밖은 공통
export const uiTrainGroupOf = id => UI_V_CHAR_IDS.find(char => id.length > char.length && id.startsWith(char) && id[char.length] === id[char.length].toUpperCase()) || 'common';
// 건물지기 얼굴(icons.js faceSvg). 대장장이 모루는 새 인물이라 그림 팀 얼굴이 오기 전에는 망치 그림
const UI_V_KEEPER_FACE = { training: 'rang', forge: 'moru', tower: 'bori' };
const UI_V_CONFIRM_MS = 4000;
const UI_V_COUNT_MS = 520;

const uiVNum = value => (Number.isFinite(Number(value)) ? Math.max(0, Math.floor(Number(value))) : 0);
const uiVReduced = () => {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};
const uiVCanBuyLabel = (name, n) => (n > 0 ? `${name}, ${uiFill(GROWTH_COPY.ui.canBuy, { n })}` : name);

// 훈련 하나의 최대 단계: 계약 함수(trainCost)만으로 센다(단계를 바꿔 넣은 프로필의 다음 비용이 null이 될 때까지). 표는 판 밖에서 바뀌지 않으니 한 번 센 값을 둔다.
const uiVTrainMax = new Map();
export function uiTrainMax(profile, id) {
  if (uiVTrainMax.has(id)) return uiVTrainMax.get(id);
  const meta = (profile && profile.meta) || {};
  let max = 0;
  for (let k = 0; k < 12; k++) {
    const probe = { ...profile, meta: { ...meta, buildings: { ...(meta.buildings || {}), training: true }, train: { ...(meta.train || {}), [id]: k } } };
    if (trainCost(probe, id) == null) break;
    max = k + 1;
  }
  if (max > 0) uiVTrainMax.set(id, max);
  return max;
}

// 이번 단계 효과: 단계마다 다르면(특기 "부채살" 등) levels[다음 단계 − 1], 없으면 line. 다 올렸으면 마지막 단계 줄(작가 §10)
const uiTrainLine = (copy, level, top) => {
  const levels = Array.isArray(copy.levels) ? copy.levels : null;
  if (!levels || !levels.length) return copy.line || '';
  return levels[Math.min(levels.length - 1, top ? Math.max(0, level - 1) : level)] || copy.line || '';
};
// 지금 재화로 배울 수 있나(훈련 하나)
const uiCanTrain = (profile, view, id) => {
  const cost = trainCost(profile, id);
  return cost != null && view.shards >= cost;
};
// 훈련장 안 묶음의 훈련 id(작가 글 순서). 규칙에 없는 id(최대 0단계)는 뺀다
const uiTrainIds = (profile, group) => Object.keys(GROWTH_COPY.train).filter(id => uiTrainGroupOf(id) === group && uiTrainMax(profile, id) > 0);

// 마을 안 점(새로 할 수 있는 것의 수): 건물 탭 · 훈련 묶음 · 대장간 캐릭터
export function uiVillageBuys(profile) {
  const view = uiVillageView(profile);
  const groups = {};
  for (const group of UI_TRAIN_GROUPS) groups[group] = view.buildings.training ? uiTrainIds(profile, group).filter(id => uiCanTrain(profile, view, id)).length : 0;
  const chars = {};
  for (const group of UI_FORGE_GROUPS) chars[group] = view.buildings.forge ? uiForgeBuys(profile, group) : 0;
  const evo = view.buildings.forge && evoState(profile).canBuy ? 1 : 0;
  const sum = list => list.reduce((total, n) => total + n, 0);
  return { training: sum(Object.values(groups)), forge: sum(Object.values(chars)) + evo, tower: 0, groups, chars };
}

// ── 조각 마크업 ──
// 건물지기 한마디: 인사(hello) · 처음 열 때(helloFirst) · 그 캐릭터를 볼 때(helloBy) · 산 뒤(done · doneLegend) · 모자랄 때(short)
function uiKeeper(building, mood = null, char = null, first = false) {
  const b = GROWTH_COPY.buildings[building];
  let line = b.hello;
  // v0.22 강화 뒤(forged) · 별 다섯(forgedMax)은 작가 v22 forge.done · maxLine
  if (mood === 'forged') line = uiV22Text('forge.done');
  else if (mood === 'forgedMax') line = uiV22Text('forge.maxLine');
  else if (mood && b[mood]) line = b[mood];
  else if (char && b.helloBy && b.helloBy[char]) line = b.helloBy[char];
  else if (first && b.helloFirst) line = b.helloFirst;
  // 모루 얼굴은 그림 팀이 icons.js faceSvg에 더한다(오기 전에는 머리 없는 기본 얼굴)
  const face = faceSvg(UI_V_KEEPER_FACE[building] || 'bori');
  return `<p class="vl-keeper keeper-${building}${mood ? ` mood-${mood}` : ''}" id="village-keeper"><i class="vk-face" aria-hidden="true">${face}</i><span class="vk-say" aria-live="polite"><b>${uiEsc(b.keeper)}</b> ${uiEsc(line)}</span></p>`;
}

// 건물 안 맨 위 한 줄(그 건물이 하는 일, 작가 role)
const uiRoleLine = text => (text ? `<p class="vl-role">${uiEsc(text)}</p>` : '');

function uiLockedPanel(building) {
  const b = GROWTH_COPY.buildings[building];
  return `<div class="vl-locked locked-${building}" id="village-locked">
      <i class="vlk-icon" aria-hidden="true">${icon('lock')}</i>
      <b class="vlk-name">${uiEsc(b.name)}</b>
      <p class="vlk-line" id="locked-line">${uiEsc(b.locked)}</p>
    </div>`;
}

// 훈련 한 줄(줄 전체가 단추): [그림] 이름 · 단계 점 / 이번 단계 효과 / 무엇이 좋아지나 · [비용](확인 상태면 "배울까?", 끝이면 "최대")
function uiTrainRow(profile, view, id, pending, bought = null, coach = false) {
  const S = GROWTH_COPY.shop;
  const copy = GROWTH_COPY.train[id] || { name: id, line: '', desc: '' };
  const max = uiTrainMax(profile, id);
  const level = Math.min(max || Infinity, uiVNum(view.train[id]));
  const cost = trainCost(profile, id);
  const top = cost == null;
  const short = !top && view.shards < cost;
  const ask = !top && !short && pending === `train:${id}`;
  const state = top ? 'max' : short ? 'short' : 'can';
  const line = uiTrainLine(copy, level, top);
  // 방금 배운 단계 점은 .new(튀어 오르며 켜진다)
  const pips = Array.from({ length: max }, (_, i) => `<i${i < level ? ` class="on${bought === id && i === level - 1 ? ' new' : ''}"` : ''}></i>`).join('');
  const price = top
    ? `<span class="tr-cost max"><i aria-hidden="true">${icon('check')}</i>${uiEsc(S.max)}</span>`
    : `<span class="tr-cost">${ask ? `<em class="tr-ask">${uiEsc(S.confirmTrain)}</em>` : ''}<span class="tr-price"><i aria-hidden="true">${uiShardIcon()}</i><b>${uiCount(cost)}</b></span></span>`;
  // 읽어 주기 글: 조각을 ". "로 잇되 이미 문장부호로 끝난 조각 뒤에는 띄어쓰기만(uiSentences)
  const label = uiSentences([
    copy.name,
    `${uiFill(S.level, { n: level })}/${max}`,
    line,
    copy.desc,
    top ? S.max : `${GROWTH_COPY.currency.name} ${cost}${GROWTH_COPY.currency.unit}`,
    short ? S.short : '',
    ask ? S.confirmTrain : '',
  ]);
  return `<li class="tr-item"><button class="tr-row ${state}${ask ? ' ask' : ''}${coach ? ' coach' : ''}" id="train-${id}" type="button" data-train="${id}" aria-label="${uiEsc(label)}"${top ? ' aria-disabled="true"' : ''}>
      <i class="tr-icon" aria-hidden="true">${uiIconOr(`train-${id}`, UI_V_TRAIN_ICON[id] || 'star')}</i>
      <span class="tr-body" aria-hidden="true">
        <span class="tr-top"><b class="tr-name">${uiEsc(copy.name)}</b><span class="tr-pips${max >= 5 ? ' p5' : ''}">${pips}</span></span>
        <span class="tr-line">${uiEsc(line)}</span>
${copy.desc ? `        <span class="tr-desc">${uiEsc(copy.desc)}</span>\n` : ''}      </span>
      ${price}
    </button></li>`;
}

// v0.22 마을 첫 안내(설계 §8.4) 한 줄: 가리키는 단추(target)를 읽기 도우미에도 잇는다
const uiCoachLine = (text, target, tag = 'p') => (text ? `<${tag} class="vl-coach" id="coach-line" data-target="${uiEsc(target || '')}"><i class="vc-point" aria-hidden="true">${icon('arrow')}</i><span>${uiEsc(text)}</span></${tag}>` : '');
// 첫 훈련 안내가 가리킬 줄: 그 묶음에서 지금 살 수 있는 맨 위 훈련(없으면 null). 목록은 체력 · 공격력처럼 누구나 쓸 것부터다.
// v0.33: 가장 싼 것을 가리키면 값이 바뀔 때마다 아래쪽 줄로 옮겨 가 화면이 저절로 내려갔다
export function uiCoachTrain(profile, view, group = 'common') {
  return uiTrainIds(profile, group).find(id => {
    const cost = trainCost(profile, id);
    return cost != null && view.shards >= cost;
  }) || null;
}
// 훈련을 하나라도 배웠나: 배웠으면 "하나 사 보기" 안내는 건너뛴다(v0.21에서 넘어온 플레이어는 이미 안다)
const uiTrainedAny = profile => Object.values(profile?.meta?.train || {}).some(level => level > 0);
// 첫 대장간 안내가 가리킬 무기 칸: 지금 강화하거나 살 수 있는 첫 무기(없으면 null, 한 줄만)
export function uiCoachForge(profile, group) {
  const rows = uiForgeEntries(profile, group);
  const hit = rows.find(entry => entry.canForge) || rows.find(entry => entry.canBuy);
  return hit ? `fw-open-${hit.id}` : null;
}

// 훈련장: [모두 | 피오 특기 | 다올 특기 | 도담 특기](배울 게 있는 묶음에 점) → 묶음 한 줄 → 그 묶음의 훈련 줄
function uiTrainPanel(profile, view, opts) {
  const T = GROWTH_COPY.trainTabs;
  const group = UI_TRAIN_GROUPS.includes(opts.group) ? opts.group : 'common';
  const buys = uiVillageBuys(profile).groups;
  const tabs = UI_TRAIN_GROUPS.map(g => {
    const char = g === 'common' ? null : UI_CHARS.find(c => c.id === g);
    const name = char ? uiFill(T.char, { name: char.name }) : T.common;
    return `<button class="tg-tab group-${g}${g === group ? ' on' : ''}${buys[g] ? ' has-buy' : ''}" id="tgroup-${g}" type="button" data-tgroup="${g}" aria-pressed="${g === group}" aria-label="${uiEsc(uiVCanBuyLabel(name, buys[g]))}">
        ${char ? `<i class="tg-face" aria-hidden="true">${uiCharFace(char.exp || 'pio')}</i>` : ''}<span aria-hidden="true">${uiEsc(name)}</span>${buys[g] ? '<i class="vb-dot" aria-hidden="true"></i>' : ''}
      </button>`;
  }).join('');
  const char = UI_CHARS.find(c => c.id === group);
  const note = char ? uiFill(T.charNote, { name: char.name }) : GROWTH_COPY.buildings.training.role;
  // v0.22 마을 첫 안내(§8.4): 살 수 있는 훈련 하나를 가리킨다
  const coachId = opts.coach === 'train' ? uiCoachTrain(profile, view, group) : null;
  // 안내 줄은 가리키는 줄 바로 위(목록 안)에: 스크롤해도 함께 보인다
  const rows = uiTrainIds(profile, group).map(id => `${id === coachId ? uiCoachLine(uiV22Text('village.firstTrain'), `train-${coachId}`, 'li') : ''}${uiTrainRow(profile, view, id, opts.pending || null, opts.bought || null, id === coachId)}`).join('');
  return `${uiKeeper('training', opts.mood)}
    <div class="tg-tabs" id="train-groups" role="group" aria-label="${uiEsc(GROWTH_COPY.buildings.training.name)}">${tabs}</div>
    ${uiRoleLine(note)}
    <ul class="tr-list group-${group}" id="train-list">${rows}</ul>`;
}

// 대장간: 진화 횟수 → 묶음 고르기 → 무기 칸(가진 것 · 파는 것). 칸을 누르면 큰 창(forge.js uiForgeSheet)
function uiForgePanel(profile, view, opts) {
  const group = UI_FORGE_GROUPS.includes(opts.char) ? opts.char : 'common';
  const coachTarget = opts.coach === 'forge' ? uiCoachForge(profile, group) : null;
  const buys = uiVillageBuys(profile).chars;
  const tabs = UI_FORGE_GROUPS.map(id => {
    const c = id === 'common' ? null : UI_CHARS.find(item => item.id === id);
    const name = c ? c.name : GROWTH_COPY.trainTabs.common;
    return `<button class="tg-tab group-${id}${id === group ? ' on' : ''}${buys[id] ? ' has-buy' : ''}" id="fchar-${id}" type="button" data-fchar="${id}" aria-pressed="${id === group}" aria-label="${uiEsc(uiVCanBuyLabel(name, buys[id]))}">${c ? `<i class="tg-face" aria-hidden="true">${uiCharFace(c.exp || 'pio')}</i>` : ''}<span aria-hidden="true">${uiEsc(name)}</span>${buys[id] ? '<i class="vb-dot" aria-hidden="true"></i>' : ''}</button>`;
  }).join('');
  return `${uiKeeper('forge', opts.mood, group, opts.firstForge)}
    ${opts.refund > 0 ? `<p class="fw-refund" id="forge-refund"><i aria-hidden="true">${uiShardIcon()}</i>${uiEsc(uiFill(GROWTH_COPY.forge.refund, { n: opts.refund }))}</p>` : ''}
    ${uiEvoCard(profile, opts.pending || null)}
    <div class="tg-tabs" id="forge-chars" role="group" aria-label="${uiEsc(GROWTH_COPY.buildings.forge.name)}">${tabs}</div>
    ${opts.coach === 'forge' ? uiCoachLine(uiV22Text('village.firstForge'), coachTarget || '') : ''}
    <div class="fw-list" id="forge-list">${uiForgeGrid(profile, group, opts.forged || null, coachTarget)}</div>`;
}

// 캐릭터별 가장 멀리 간 곳: 새벽을 봤으면 "새벽 · 가장 빠른 새벽", 아니면 판 기록의 막(있으면)과 가장 오래 버틴 시간
const uiVHistoryChar = entry => (entry && entry.experiment === 'weaver' ? 'daol' : entry && entry.experiment === 'builder' ? 'dodam' : 'pio');
function uiFarthest(profile, char) {
  const T = GROWTH_COPY.ui.tower;
  const rec = (profile && profile.characters && profile.characters[char]) || {};
  if (rec.clears > 0) return `${T.dawn}${rec.fastestDawn != null ? ` · ${formatTime(rec.fastestDawn)}` : ''}`;
  const mine = (profile && Array.isArray(profile.history) ? profile.history : []).filter(entry => entry && typeof entry === 'object' && uiVHistoryChar(entry) === char);
  if (!mine.length) return T.none;
  const act = Math.max(0, ...mine.map(entry => uiVNum(entry.act)));
  const longest = Math.max(0, ...mine.map(entry => uiVNum(entry.time)));
  const actName = act && GROWTH_COPY.acts[act] ? GROWTH_COPY.acts[act].name : '';
  return [actName, longest ? formatTime(longest) : ''].filter(Boolean).join(' · ') || T.none;
}

// 망루: 기록(캐릭터마다 가장 멀리 · 최고 랭크) · 도전 과제 들어가기
function uiTowerPanel(profile, opts) {
  const T = GROWTH_COPY.ui.tower;
  const rows = UI_CHARS.map(c => {
    const rec = (profile && profile.characters && profile.characters[c.id]) || {};
    const grade = UI_RANK_GRADES.includes(rec.bestRank) ? rec.bestRank : null;
    const rank = grade ? `<b class="tw-grade grade-${grade}">${grade}</b><small>${uiVNum(rec.bestScore)}</small>` : `<span class="tw-none">${uiEsc(T.none)}</span>`;
    return `<tr class="tw-row char-${c.id}" data-char="${c.id}">
        <th scope="row"><i class="tw-face" aria-hidden="true">${uiCharFace(c.exp || 'pio')}</i>${uiEsc(c.name)}</th>
        <td class="tw-far">${uiEsc(uiFarthest(profile, c.id))}</td>
        <td class="tw-rank">${rank}</td>
      </tr>`;
  }).join('');
  const { done, total } = uiAchieveCount(profile);
  return `${uiKeeper('tower', opts.mood)}
    ${uiRoleLine(GROWTH_COPY.buildings.tower.role)}
    <section class="tw-records" aria-labelledby="tower-records-title">
      <h3 class="tw-head" id="tower-records-title">${uiEsc(T.records)}</h3>
      <table class="tw-table" id="tower-records">
        <thead><tr><th scope="col"></th><th scope="col">${uiEsc(T.far)}</th><th scope="col">${uiEsc(T.rank)}</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </section>
    <button class="tw-achv" id="tower-achv" type="button" aria-label="${uiEsc(`${T.achv} ${done}/${total}`)}">
      <i aria-hidden="true">${icon('trophy')}</i><span aria-hidden="true">${uiEsc(T.achv)}</span><b aria-hidden="true">${done}<small>/${total}</small></b><i class="cr-chev" aria-hidden="true"></i>
    </button>
    ${uiRunsButton(profile, 'tower-runs', 'tw-achv tw-runs')}`;
}

// v0.22 판 기록 들어가기 단추(설계 §9, 시작 화면 · 망루): 그림 · "기록" · 지난 판 수
export function uiRunsButton(profile, id = 'records-btn', cls = 'runs-btn') {
  let n = 0;
  try { n = runHistory(profile).length; } catch { n = 0; }
  const title = uiV22Text('records.title');
  return `<button class="${cls}" id="${id}" type="button" aria-label="${uiEsc(`${title} ${n}`)}">
      <i aria-hidden="true">${icon('record')}</i><span aria-hidden="true">${uiEsc(title)}</span><b aria-hidden="true">${n}</b><i class="cr-chev" aria-hidden="true"></i>
    </button>`;
}

// 고른 건물 안(잠겼으면 열리는 조건 한 줄). opts: tab · char(대장간) · group(훈련장 묶음) · pending · mood(건물지기 한마디) · firstForge
export function uiVillagePanel(profile, opts = {}) {
  const view = uiVillageView(profile);
  const tab = UI_VILLAGE_TABS.includes(opts.tab) ? opts.tab : 'training';
  if (!view.buildings[tab]) return uiLockedPanel(tab);
  if (tab === 'forge') return uiForgePanel(profile, view, opts);
  if (tab === 'tower') return uiTowerPanel(profile, opts);
  return uiTrainPanel(profile, view, opts);
}

// 건물 탭 하나(잠겼으면 자물쇠, 새로 할 수 있는 게 있으면 점)
function uiVillageTab(id, open, on, buy) {
  const name = GROWTH_COPY.buildings[id].name;
  const label = open ? uiVCanBuyLabel(name, buy) : `${name}, ${GROWTH_COPY.ui.locked}`;
  return `<button class="vl-tab tab-${id}${open ? '' : ' locked'}${on ? ' on' : ''}${buy ? ' has-buy' : ''}" id="vtab-${id}" type="button" role="tab" aria-selected="${on}" aria-controls="village-body" data-tab="${id}" aria-label="${uiEsc(label)}">
      <i aria-hidden="true">${open ? uiIconOr(`building-${id}`, UI_V_BUILDING_ICON[id]) : icon('lock')}</i><span aria-hidden="true">${uiEsc(name)}</span>${buy ? '<i class="vb-dot" aria-hidden="true"></i>' : ''}
    </button>`;
}

const uiVShardsLabel = n => `${GROWTH_COPY.currency.name} ${n}${GROWTH_COPY.currency.unit}`;
const uiVPeopleLabel = n => `${GROWTH_COPY.people.name} ${n}${GROWTH_COPY.people.unit}`;

// 마을 화면 전체(첫 방문이면 안내 한 줄)
export function uiVillageMarkup(profile, opts = {}) {
  const view = uiVillageView(profile);
  const V = GROWTH_COPY.village;
  const tab = UI_VILLAGE_TABS.includes(opts.tab) ? opts.tab : 'training';
  const buys = uiVillageBuys(profile);
  const tabs = UI_VILLAGE_TABS.map(id => uiVillageTab(id, view.buildings[id], id === tab, view.buildings[id] ? buys[id] : 0)).join('');
  return `<section class="village-screen tab-${tab}" id="village" role="dialog" aria-modal="true" aria-labelledby="village-title">
      <div class="vl-art">
        <canvas class="vl-canvas" id="village-art" aria-hidden="true"></canvas>
        <header class="vl-top">
          <span class="vl-chip vl-shards" id="village-shards" role="img" aria-label="${uiEsc(uiVShardsLabel(view.shards))}"><i aria-hidden="true">${uiShardIcon()}</i><b aria-hidden="true">${uiCount(view.shards)}</b></span>
          <h2 class="vl-title" id="village-title" tabindex="-1">${uiGx(V.name)}</h2>
          <span class="vl-chip vl-people" id="village-people" role="img" aria-label="${uiEsc(uiVPeopleLabel(view.people))}"><i aria-hidden="true">${icon('people')}</i><b aria-hidden="true">${uiCount(view.people)}</b></span>
        </header>
      </div>
      ${opts.firstVisit && V.firstVisit ? `<p class="vl-first" id="village-first">${uiEsc(V.firstVisit)}</p>` : ''}
      <div class="vl-body" id="village-body" role="tabpanel" aria-labelledby="vtab-${tab}">${uiVillagePanel(profile, { ...opts, tab })}</div>
      <div class="vl-foot">
        <button class="vl-leave" id="village-leave" type="button"><i aria-hidden="true">${icon('arrow')}</i><span>${uiEsc(GROWTH_COPY.ui.leave)}</span></button>
        <div class="vl-tabs" role="tablist" aria-label="${uiEsc(V.name)}">${tabs}</div>
      </div>
    </section>`;
}

const uiVRestart = (el, cls) => {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
};

// ── 마을 화면을 host 안에 열고 눌림·그림을 맡는다. ctx:
// onTrain(id) · onBuyWeapon(char, id) · onBuyEvo() → { ok, profile, cost } · v0.22 onForge(char, id) → { ok, profile, star, cost, reason }
// onTry(id, { star }) = 시험장으로(v0.36)
// · onLeave(profile) · onSeen(key) · onTab(id) · onChar(id) · onGroup(id)
// cue(event) · toast(text) · openAchieve(origin, profile) · v0.22 openRecords(origin, profile) · tab · char · group
export function uiVillageMount(host, profile, ctx = {}) {
  let current = profile;
  let tab = UI_VILLAGE_TABS.includes(ctx.tab) ? ctx.tab : 'training';
  let char = UI_FORGE_GROUPS.includes(ctx.char) ? ctx.char : 'common';
  let group = UI_TRAIN_GROUPS.includes(ctx.group) ? ctx.group : 'common';
  let pending = null;
  let pendingTimer = 0;
  let countRaf = 0;
  let drawRaf = 0;
  let alive = true;
  // 건물지기 한마디(산 뒤 · 모자랄 때): 다른 건물로 가면 인사로 돌아간다
  let mood = null;
  const seen0 = uiVillageView(profile).seen;
  const firstVisit = !seen0.village;
  // 대장간을 이번에 처음 열면 모루가 자기소개(helloFirst)를 한다(한 번만, 저장은 main이 seen.forge에)
  let firstForge = false;
  // bought = 방금 배운 훈련 id(그 한 번 그릴 때만 단계 점이 튀어 오른다) · forged = 방금 벼린 무기 id(새 별이 튀어 오른다)
  let bought = null;
  let forged = null;
  // v0.22 마을 첫 안내(§8.4): 'train'(첫 판 뒤 처음: 훈련 하나 사 보기) · 'forge'(대장간이 처음 열렸을 때: 풀기와 강화). 한 번씩만(seen)
  let coach = null;
  const coachSeen = new Set(Object.keys(seen0).filter(key => seen0[key]));
  // v0.28 무기 규칙이 바뀌어 돌려준 엽전: 대장간을 처음 연 이번 방문 동안만 한 줄(저장은 main이 meta.refund를 0으로)
  const refund = uiVNum(profile && profile.meta && profile.meta.refund);
  let refundTold = false;
  const panelOpts = () => ({ tab, char, group, pending, mood, firstForge, bought, forged, coach, refund });
  const noteForge = () => {
    if (refund > 0 && !refundTold && tab === 'forge' && uiVillageView(current).buildings.forge) {
      refundTold = true;
      if (ctx.onSeen) ctx.onSeen('refund');
    }
    if (tab !== 'forge' || firstForge || !uiVillageView(current).buildings.forge || uiVillageView(current).seen.forge) return;
    firstForge = true;
    if (ctx.onSeen) ctx.onSeen('forge');
  };
  // 첫 안내를 켤지 정한다: 훈련장은 아직 아무 훈련도 안 배웠고 지금 살 수 있는 훈련이 있을 때,
  // 대장간은 열린 뒤 처음 들어왔을 때(★ 강화는 v0.22에 새로 생겨 넘어온 플레이어에게도 한 번). 켜는 순간 본 것으로 적는다
  const noteCoach = () => {
    const view = uiVillageView(current);
    let next = null;
    if (tab === 'training' && view.buildings.training && !coachSeen.has('coachTrain') && !uiTrainedAny(current) && uiCoachTrain(current, view, group)) next = 'train';
    else if (tab === 'forge' && view.buildings.forge && !coachSeen.has('coachForge')) next = 'forge';
    coach = next;
    if (!next) return;
    const key = next === 'train' ? 'coachTrain' : 'coachForge';
    coachSeen.add(key);
    if (ctx.onSeen) ctx.onSeen(key);
  };
  noteForge();
  noteCoach();
  host.innerHTML = uiVillageMarkup(current, { ...panelOpts(), firstVisit });
  const root = host.querySelector('#village');
  const body = root.querySelector('#village-body');
  const $ = sel => root.querySelector(sel);
  requestAnimationFrame(() => { if (alive) showCoach(); });
  // 첫 방문 안내는 한 번만(저장은 main이 profile.meta.seen에)
  if (firstVisit && ctx.onSeen) ctx.onSeen('village');

  const focusId = id => {
    const el = id ? root.querySelector(`#${id}`) : null;
    try { if (el) el.focus({ preventScroll: true }); } catch { /* 포커스 실패는 무시 */ }
  };
  // 건물 안을 다시 그린다(스크롤 자리와 포커스는 그대로)
  const renderBody = keepFocus => {
    const top = body.scrollTop;
    const active = keepFocus && document.activeElement && root.contains(document.activeElement) ? document.activeElement.id : null;
    body.innerHTML = uiVillagePanel(current, panelOpts());
    body.scrollTop = top;
    if (active) focusId(active);
  };
  // v0.22 첫 안내가 켜졌으면 안내 줄과 가리키는 단추가 보이게 몸통을 스크롤한다
  const showCoach = () => {
    const line = coach ? body.querySelector('#coach-line') : null;
    if (!line) return;
    const target = line.dataset.target ? body.querySelector(`#${line.dataset.target}`) : null;
    const box = body.getBoundingClientRect();
    const a = line.getBoundingClientRect();
    const b = (target || line).getBoundingClientRect();
    if (a.top >= box.top && b.bottom <= box.bottom) return;
    const most = a.top - box.top - 8;
    let go = Math.max(0, Math.min(most, b.bottom - box.bottom + 12));
    // 캐릭터 탭 줄이 반만 걸치면 그 줄을 마저 넘긴다
    const tabs = body.querySelector('.tg-tabs');
    const past = tabs ? tabs.getBoundingClientRect().bottom - box.top : 0;
    if (go > 0 && past > go && past - tabs.offsetHeight < go && past <= most) go = past;
    body.scrollTop += go;
  };
  // 건물 탭: 고른 탭과 점(새로 할 수 있는 게 있는 건물)을 다시 단다
  const renderTabs = () => {
    root.className = `village-screen tab-${tab}`;
    body.setAttribute('aria-labelledby', `vtab-${tab}`);
    const view = uiVillageView(current);
    const buys = uiVillageBuys(current);
    const active = document.activeElement && root.contains(document.activeElement) ? document.activeElement.id : null;
    root.querySelector('.vl-tabs').innerHTML = UI_VILLAGE_TABS.map(id => uiVillageTab(id, view.buildings[id], id === tab, view.buildings[id] ? buys[id] : 0)).join('');
    if (active && active.startsWith('vtab-')) focusId(active);
  };
  // 가진 엽전이 보이는 자리: 맨 위 칩 · 무기 큰 창의 칩(열려 있으면)
  const shardText = n => { for (const el of root.querySelectorAll('#village-shards b, #fd-coins b')) el.textContent = uiCount(n); };
  const setShards = n => {
    shardText(n);
    $('#village-shards').setAttribute('aria-label', uiVShardsLabel(n));
  };
  // 재화 숫자가 쓴 만큼 줄어든다(동작 줄이기면 바로)
  const countShards = (from, to) => {
    cancelAnimationFrame(countRaf);
    const chip = $('#village-shards');
    // 읽기 도우미는 바로 새 값(숫자만 줄어드는 연출을 한다)
    chip.setAttribute('aria-label', uiVShardsLabel(to));
    uiVRestart(chip, 'spend');
    if (uiVReduced() || from === to) {
      setShards(to);
      return;
    }
    const begin = performance.now();
    const tick = now => {
      if (!alive) return;
      const t = Math.min(1, (now - begin) / UI_V_COUNT_MS);
      shardText(from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1) countRaf = requestAnimationFrame(tick);
      else setShards(to);
    };
    countRaf = requestAnimationFrame(tick);
  };
  // 산 줄: 빛이 번쩍이고 "2단계" / "풀림"이 떠오른다
  const celebrate = (id, text) => {
    const el = root.querySelector(`#${id}`);
    if (!el) return;
    uiVRestart(el, 'bought');
    if (uiVReduced()) return;
    const pop = document.createElement('span');
    pop.className = 'vl-pop';
    pop.setAttribute('aria-hidden', 'true');
    pop.textContent = text;
    el.appendChild(pop);
    setTimeout(() => pop.remove(), 1100);
  };
  const clearPending = () => {
    clearTimeout(pendingTimer);
    pending = null;
  };
  const cancelPending = () => {
    if (!pending) return;
    clearPending();
    renderBody(true);
  };
  const ask = key => {
    clearTimeout(pendingTimer);
    pending = key;
    renderBody(true);
    pendingTimer = setTimeout(() => { if (alive && pending === key) cancelPending(); }, UI_V_CONFIRM_MS);
  };
  const shake = id => uiVRestart(root.querySelector(`#${id}`), 'nope');

  function tapTrain(id) {
    const cost = trainCost(current, id);
    if (cost == null) {
      cancelPending(); // 다 올린 줄: 다른 줄의 확인만 푼다
      return;
    }
    const view = uiVillageView(current);
    if (view.shards < cost) {
      cancelPending();
      shake(`train-${id}`);
      if (ctx.toast) ctx.toast(GROWTH_COPY.shop.short);
      return;
    }
    if (pending !== `train:${id}`) {
      ask(`train:${id}`);
      return;
    }
    clearPending();
    const result = ctx.onTrain ? ctx.onTrain(id) : null;
    if (!result || !result.ok || !result.profile) {
      renderBody(true);
      return;
    }
    current = result.profile;
    const after = uiVillageView(current);
    const level = uiVNum(after.train[id]);
    mood = 'done';
    bought = id;
    coach = null;
    renderBody(true);
    bought = null;
    renderTabs();
    countShards(view.shards, after.shards);
    celebrate(`train-${id}`, uiFill(GROWTH_COPY.shop.level, { n: level }));
    if (ctx.cue) ctx.cue({ type: 'train', id, level, cost: result.cost });
  }

  // v0.36 진화 횟수: 비싸서 두 번 누른다
  function tapEvo() {
    const evo = evoState(current);
    const before = uiVillageView(current).shards;
    if (!evo.canBuy) {
      clearPending();
      if (evo.cost != null && before < evo.cost) mood = 'short'; // 모자라면 모루가 말한다(대장간 목소리)
      renderBody(true);
      shake('evo-buy');
      return;
    }
    if (pending !== 'evo') {
      ask('evo');
      return;
    }
    clearPending();
    const result = ctx.onBuyEvo ? ctx.onBuyEvo() : null;
    if (!result || !result.ok || !result.profile) {
      renderBody(true);
      return;
    }
    current = result.profile;
    mood = 'doneLegend';
    coach = null;
    renderBody(true);
    renderTabs();
    countShards(before, uiVillageView(current).shards);
    const now = evoState(current).max;
    celebrate('evo-card', now == null ? GROWTH_COPY.evo.free : uiFill(GROWTH_COPY.evo.now, { n: now }));
    if (ctx.cue) ctx.cue({ type: 'unseal', evo: true, legend: true, cost: result.cost });
  }

  // ── v0.36 무기 하나 큰 창(forge.js uiForgeSheet): 움직이는 그림 · 모습 미리 보기 · 별마다 바뀌는 것 · 사기 · 강화 · 시험장 ──
  let sheet = null; // { id, look: 미리 보는 모습(0~2) | null = 지금 모습 }
  let sheetStop = null;
  let sheetBusy = 0; // 산 직후 잠깐은 단추를 받지 않는다(빠르게 두 번 눌러 다음 별까지 사지 않게)
  let sheetFrom = null;
  const paintSheet = (extra = {}) => {
    if (sheetStop) sheetStop();
    let veil = $('#fd-veil');
    const was = veil && veil.querySelector('.fd-body');
    const top = was ? was.scrollTop : 0;
    if (!veil) {
      veil = document.createElement('div');
      veil.id = 'fd-veil';
      veil.className = 'fd-veil';
      root.appendChild(veil);
    }
    veil.classList.toggle('still', Boolean(was));
    veil.innerHTML = uiForgeSheet(current, char, sheet.id, { look: sheet.look, ...extra });
    if (was) veil.querySelector('.fd-body').scrollTop = top;
    const box = veil.querySelector('#forge-sheet');
    sheetStop = uiForgePlay(box, uiForgeOwner(char), () => Number(box.dataset.look) || 0, uiVReduced());
  };
  function openSheet(id, look = null) {
    clearPending();
    coach = null;
    mood = null;
    sheet = { id, look };
    sheetFrom = `fw-open-${id}`;
    renderBody(false);
    paintSheet();
    focusId('fd-close');
  }
  function closeSheet() {
    if (!sheet) return;
    if (sheetStop) sheetStop();
    sheetStop = null;
    sheet = null;
    const veil = $('#fd-veil');
    if (veil) veil.remove();
    focusId(sheetFrom);
  }
  // 모습 미리 보기: 창을 다시 그리지 않고 그림만 바꾼다
  function pickLook(look) {
    const box = $('#forge-sheet');
    if (!box || !sheet) return;
    sheet.look = look;
    box.dataset.look = look;
    for (const button of box.querySelectorAll('[data-fd-look]')) {
      const on = Number(button.dataset.fdLook) === look;
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
    }
  }
  function buyInSheet(kind) {
    if (!sheet || performance.now() < sheetBusy) return;
    const { id } = sheet;
    const owner = uiForgeOwner(char);
    const buying = kind === 'buy';
    if (!(buying ? canBuyWeapon : canForge)(current, owner, id)) {
      shake(buying ? 'fd-buy' : 'fd-up');
      if (ctx.toast) ctx.toast(GROWTH_COPY.shop.short);
      return;
    }
    const before = uiVillageView(current).shards;
    const act = buying ? ctx.onBuyWeapon : ctx.onForge;
    const result = act ? act(owner, id) : null;
    if (!result || !result.ok || !result.profile) return;
    sheetBusy = performance.now() + 450;
    current = result.profile;
    sheet.look = null;
    const legend = uiIsLegend({ id });
    const star = uiVNum(result.star);
    forged = buying ? null : id;
    mood = buying ? 'doneLegend' : star >= UI_FORGE_STARS ? 'forgedMax' : 'forged';
    renderBody(false);
    forged = null;
    renderTabs();
    paintSheet(buying ? { bought: true } : { fresh: true });
    countShards(before, uiVillageView(current).shards);
    celebrate('forge-sheet', buying ? GROWTH_COPY.forge.bought : uiV22Text('forge.star', { n: star }));
    focusId(root.querySelector('#fd-up') ? 'fd-up' : 'fd-close');
    if (ctx.cue) ctx.cue(buying ? { type: 'unseal', char: owner, weapon: id, legend, cost: result.cost } : { type: 'forge', char: owner, weapon: id, legend, star, cost: result.cost });
  }
  function trySheet() {
    if (!sheet || !ctx.onTry) return;
    const { id } = sheet;
    const box = $('#forge-sheet');
    const entry = uiForgeEntries(current, char).find(item => item.id === id);
    const look = box ? Number(box.dataset.look) || 0 : 0;
    const star = entry ? uiVNum(entry.star) : 0;
    // 미리 보던 모습이 지금 모습과 다르면 그 모습의 별로 들어간다
    ctx.onTry(id, { owner: uiForgeOwner(char), star: look === (star >= 5 ? 2 : star >= 3 ? 1 : 0) ? star : [0, 3, 5][look] });
  }

  function selectTab(next) {
    if (!UI_VILLAGE_TABS.includes(next)) return;
    clearPending();
    if (next !== tab) {
      body.scrollTop = 0;
      mood = null;
    }
    tab = next;
    closeSheet();
    noteForge();
    noteCoach();
    renderTabs();
    renderBody(false);
    showCoach();
    if (ctx.onTab) ctx.onTab(tab);
  }

  function leave() {
    if (!alive) return;
    if (ctx.onLeave) ctx.onLeave(current);
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (event.target.id === 'fd-veil') { // 큰 창 바깥을 누르면 닫는다
      closeSheet();
      return;
    }
    if (!button || !root.contains(button)) {
      cancelPending();
      return;
    }
    if (button.id === 'village-leave') leave();
    else if (button.dataset.tab) selectTab(button.dataset.tab);
    else if (button.dataset.train) tapTrain(button.dataset.train);
    else if (button.dataset.evo) tapEvo();
    else if (button.dataset.lookWeapon) openSheet(button.dataset.lookWeapon);
    else if (button.id === 'fd-close') closeSheet();
    else if (button.dataset.fdLook) pickLook(Number(button.dataset.fdLook));
    else if (button.dataset.fdBuy) buyInSheet('buy');
    else if (button.dataset.fdUp) buyInSheet('forge');
    else if (button.dataset.fdTry) trySheet();
    else if (button.dataset.tgroup) {
      clearPending();
      if (button.dataset.tgroup !== group) body.scrollTop = 0;
      group = UI_TRAIN_GROUPS.includes(button.dataset.tgroup) ? button.dataset.tgroup : 'common';
      renderBody(false);
      focusId(`tgroup-${group}`);
      if (ctx.onGroup) ctx.onGroup(group);
    } else if (button.dataset.fchar) {
      clearPending();
      char = button.dataset.fchar;
      mood = null;
      coach = null;
      renderBody(false);
      focusId(`fchar-${char}`);
      if (ctx.onChar) ctx.onChar(char);
    } else if (button.id === 'tower-achv') {
      if (ctx.openAchieve) ctx.openAchieve(button, current);
    } else if (button.id === 'tower-runs') {
      if (ctx.openRecords) ctx.openRecords(button, current);
    } else cancelPending();
  });
  // Esc = 나가기(도전 과제 판이 열려 있으면 그 판이 먼저 Esc를 가져간다)
  const onKey = event => {
    if (event.code !== 'Escape' || !alive) return;
    if (sheet) closeSheet();
    else leave();
  };
  addEventListener('keydown', onKey);

  // 마을 그림: 30fps로 충분하다(가만히 숨 쉬는 그림). 동작 줄이기면 한 번만 그리고 크기가 바뀔 때만 다시
  const canvas = root.querySelector('#village-art');
  const g = canvas.getContext ? canvas.getContext('2d') : null;
  const t0 = performance.now();
  let lastDraw = -1e9;
  let lastSize = '';
  let drawing = Boolean(g);
  const still = uiVReduced();
  const draw = now => {
    if (!alive || !drawing) return;
    drawRaf = requestAnimationFrame(draw);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const size = `${w}x${h}`;
    if (now - lastDraw < 33 || (still && size === lastSize)) return;
    lastDraw = now;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    if (size !== lastSize) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      lastSize = size;
    }
    const view = uiVillageView(current);
    try {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawVillage(g, w, h, { people: view.people, buildings: { ...view.buildings }, t: still ? 0 : (now - t0) / 1000 });
    } catch {
      // 그림 오류가 마을 화면(사기·나가기)을 막지 않게 그림만 멈춘다
      drawing = false;
      cancelAnimationFrame(drawRaf);
    }
  };
  drawRaf = requestAnimationFrame(draw);
  // 시험장에서 돌아오면 보던 무기 창을 다시 연다
  if (ctx.open && tab === 'forge' && uiForgeEntries(current, char).some(entry => entry.id === ctx.open && entry.state !== 'unknown')) openSheet(ctx.open);

  return {
    root,
    profile: () => current,
    tab: () => tab,
    // 판 밖에서 프로필이 바뀌면(도전 과제 판 등) 다시 그린다
    update(next) {
      if (!alive || !next) return;
      current = next;
      setShards(uiVillageView(current).shards);
      renderBody(true);
      renderTabs();
    },
    select: selectTab,
    destroy() {
      alive = false;
      clearPending();
      if (sheetStop) sheetStop();
      cancelAnimationFrame(countRaf);
      cancelAnimationFrame(drawRaf);
      removeEventListener('keydown', onKey);
    },
  };
}
