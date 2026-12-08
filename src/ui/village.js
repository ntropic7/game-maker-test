// v0.21 마을 화면(설계 afterlight-v021-growth.md §2.2~2.5 · §6, 글은 작가 afterlight-v021-copy.md §5).
// 위: 마을 그림 칸(villageArt.drawVillage) 위에 재화 · 마을 이름 · 마을 식구. 가운데: 고른 건물(훈련장 · 대장간 · 망루)과 건물지기 한마디.
// 아래(엄지 자리): 나가기 + 건물 탭. 잠긴 건물도 탭은 눌러지고, 열리는 조건을 한 줄로 보인다.
// 사기·풀기는 두 번 누른다: 첫 탭은 확인 상태("배울까?" · "풀까?"), 같은 줄을 한 번 더 누르면 산다(4초 지나면 확인이 풀린다. 헛탭으로 재화를 쓰지 않게).
// 산 순간: 소리 cue('train'·'unseal', main이 같은 cue로 진동) · 재화 숫자가 줄어들고 · 단계 점이 차며 "N단계"가 떠오르고 · 건물지기가 한마디 한다.
// 판 밖 규칙은 src/growth.js 계약(§10.3)만 쓰고, 저장 모양은 §2.7(profile.meta)만 읽는다. 보이는 글은 모두 GROWTH_COPY(작가).
// 사고 푸는 일 자체(새 프로필·저장)는 main.js가 맡는다(ctx.onTrain · ctx.onUnseal이 { ok, profile, cost }를 돌려준다).
import { GROWTH_COPY } from '../core/growthCopy.js';
import { ITEM_BY_ID } from '../core/items.js';
import { defaultProfile, formatTime } from '../save.js';
import { trainCost, unsealCost, canUnseal, forgeWeapons } from '../growth.js';
import { drawVillage } from './villageArt.js';
import { icon, faceSvg, uiCharFace } from './icons.js';
import { uiEsc, uiFill, uiItemIconName, uiIsLegend, uiIconOr, uiShardIcon, uiTextOf, uiSentences, uiSealedLook } from './bag.js';
import { UI_CHARS, UI_RANK_GRADES, uiVillageView } from './result.js';
import { uiAchieveCount } from './meta.js';

export const UI_VILLAGE_TABS = ['training', 'forge', 'tower'];
const UI_V_CHAR_IDS = ['pio', 'daol', 'dodam'];
// 훈련장 안 묶음: 공통 9종(모두) · 캐릭터 특기(§2.2b) 3종씩
export const UI_TRAIN_GROUPS = ['common', 'pio', 'daol', 'dodam'];
// 그림 팀 그림이 오기 전 쓰는 그림: 건물(building-<id>) · 훈련(train-<id>)
const UI_V_BUILDING_ICON = { training: 'drum', forge: 'exp-builder', tower: 'moon' };
const UI_V_TRAIN_ICON = {
  heart: 'heart', power: 'flint', swift: 'boots', haste: 'fieldTime', reach: 'ringPull', study: 'mote', beacon: 'repair', reroll: 'reroll', revive: 'sun',
  pioRate: 'heatFast', pioReach: 'wide', pioExtra: 'split', daolThread: 'silk', daolField: 'fieldPower', daolExtra: 'fieldCount', dodamReady: 'exp-builder', dodamLife: 'sturdy', dodamExtra: 'turret',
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

// 캐릭터의 무기 차례(대장간 목록): core-m forgeWeapons(빈 프로필)의 순서 = 처음부터 무기 → 봉인(찾는 차례) → 전설
const uiVForgeOrder = new Map();
export function uiForgeOrder(char) {
  if (uiVForgeOrder.has(char)) return uiVForgeOrder.get(char);
  let list = [];
  try {
    list = forgeWeapons(defaultProfile(), char).map(w => ({ id: w.id, kind: w.state === 'start' ? 'start' : w.legend ? 'legend' : 'seal' }));
  } catch {
    list = [];
  }
  if (list.length) uiVForgeOrder.set(char, list);
  return list;
}

// 무기 이름·설명: 아이템 정의(무기 5단계·전설은 Core-W) → 작가 글(전설)
const uiVWeaponName = id => (ITEM_BY_ID[id] && ITEM_BY_ID[id].name) || (GROWTH_COPY.legends[id] && GROWTH_COPY.legends[id].name) || id;
const uiVWeaponDesc = id => uiTextOf(ITEM_BY_ID[id] && ITEM_BY_ID[id].desc) || uiTextOf(GROWTH_COPY.legends[id] && GROWTH_COPY.legends[id].desc);
export const uiWeaponGlyph = id => icon(uiItemIconName(ITEM_BY_ID[id] || { id, icon: id }, 'weapon'));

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
  for (const char of UI_V_CHAR_IDS) chars[char] = view.buildings.forge ? uiForgeOrder(char).filter(entry => entry.kind !== 'start' && canUnseal(profile, char, entry.id)).length : 0;
  const sum = list => list.reduce((total, n) => total + n, 0);
  return { training: sum(Object.values(groups)), forge: sum(Object.values(chars)), tower: 0, groups, chars };
}

// ── 조각 마크업 ──
// 건물지기 한마디: 인사(hello) · 처음 열 때(helloFirst) · 그 캐릭터를 볼 때(helloBy) · 산 뒤(done · doneLegend) · 모자랄 때(short) · 깊은 밤 켤 때(deepOn)
function uiKeeper(building, mood = null, char = null, first = false) {
  const b = GROWTH_COPY.buildings[building];
  let line = b.hello;
  if (mood && b[mood]) line = b[mood];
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
function uiTrainRow(profile, view, id, pending, bought = null) {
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
    : `<span class="tr-cost">${ask ? `<em class="tr-ask">${uiEsc(S.confirmTrain)}</em>` : ''}<span class="tr-price"><i aria-hidden="true">${uiShardIcon()}</i><b>${cost}</b></span></span>`;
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
  return `<li class="tr-item"><button class="tr-row ${state}${ask ? ' ask' : ''}" id="train-${id}" type="button" data-train="${id}" aria-label="${uiEsc(label)}"${top ? ' aria-disabled="true"' : ''}>
      <i class="tr-icon" aria-hidden="true">${uiIconOr(`train-${id}`, UI_V_TRAIN_ICON[id] || 'star')}</i>
      <span class="tr-body" aria-hidden="true">
        <span class="tr-top"><b class="tr-name">${uiEsc(copy.name)}</b><span class="tr-pips${max >= 5 ? ' p5' : ''}">${pips}</span></span>
        <span class="tr-line">${uiEsc(line)}</span>
        <span class="tr-desc">${uiEsc(copy.desc)}</span>
      </span>
      ${price}
    </button></li>`;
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
  const rows = uiTrainIds(profile, group).map(id => uiTrainRow(profile, view, id, opts.pending || null, opts.bought || null)).join('');
  return `${uiKeeper('training', opts.mood)}
    <div class="tg-tabs" id="train-groups" role="group" aria-label="${uiEsc(GROWTH_COPY.buildings.training.name)}">${tabs}</div>
    ${uiRoleLine(note)}
    <ul class="tr-list group-${group}" id="train-list">${rows}</ul>`;
}

// 대장간: 캐릭터 고르기 → 무기 목록(기본 · 풀림 · 찾음(해방 비용과 단추) · 못 찾음(어디서 나오나)). 전설은 금빛
function uiForgePanel(profile, view, opts) {
  const F = GROWTH_COPY.forge;
  const S = GROWTH_COPY.shop;
  const char = UI_V_CHAR_IDS.includes(opts.char) ? opts.char : 'pio';
  const pending = opts.pending || null;
  // 무기마다 상태(start · open · found · unknown): core-m forgeWeapons(profile, char)
  let forge = [];
  try { forge = forgeWeapons(profile, char); } catch { forge = []; }
  const stateOf = new Map(forge.map(w => [w.id, w.state]));
  const buys = uiVillageBuys(profile).chars;
  const tabs = UI_CHARS.map(c => `<button class="fg-char char-${c.id}${c.id === char ? ' on' : ''}${buys[c.id] ? ' has-buy' : ''}" id="fchar-${c.id}" type="button" data-fchar="${c.id}" aria-pressed="${c.id === char}" aria-label="${uiEsc(uiVCanBuyLabel(c.name, buys[c.id]))}"><i class="fg-face" aria-hidden="true">${uiCharFace(c.exp || 'pio')}</i><span aria-hidden="true">${uiEsc(c.name)}</span>${buys[c.id] ? '<i class="vb-dot" aria-hidden="true"></i>' : ''}</button>`).join('');
  const rows = uiForgeOrder(char).map(entry => {
    const id = entry.id;
    const legend = entry.kind === 'legend' || uiIsLegend({ id });
    const raw = stateOf.get(id) || (entry.kind === 'start' ? 'start' : 'unknown');
    const state = raw === 'start' || raw === 'open' ? 'open' : raw === 'found' ? 'found' : 'unknown';
    // 못 찾은 전설은 그림자 · "???"(가방 · 캐릭터 정보와 같은 uiSealedLook): 설명 없이 어디서 나오나만
    const secret = state === 'unknown' && uiSealedLook(id, false).secret;
    const name = secret ? GROWTH_COPY.ui.secret : uiVWeaponName(id);
    const desc = entry.kind === 'start' || secret ? '' : uiVWeaponDesc(id);
    let right = '';
    let sub = '';
    const label = [legend ? F.legend : '', name];
    if (state === 'open') {
      right = `<span class="fg-tag open"><i aria-hidden="true">${icon('check')}</i>${uiEsc(F.open)}</span>`;
      if (entry.kind === 'start') sub = `<span class="fg-state start">${uiEsc(F.start)}</span>`;
      label.push(entry.kind === 'start' ? F.start : '', F.open);
    } else if (state === 'found') {
      const cost = unsealCost(char, id);
      const can = canUnseal(profile, char, id);
      const ask = can && pending === `unseal:${char}:${id}`;
      sub = `<span class="fg-state found">${uiEsc(F.found)}</span>`;
      label.push(F.found);
      const buttonLabel = uiSentences([ask ? S.confirmUnseal : F.unseal, name, cost != null ? `${GROWTH_COPY.currency.name} ${cost}${GROWTH_COPY.currency.unit}` : '', can ? '' : S.short]);
      right = `<button class="fg-unseal ${can ? 'can' : 'short'}${ask ? ' ask' : ''}" id="unseal-${id}" type="button" data-unseal="${id}" aria-label="${uiEsc(buttonLabel)}">
          <span class="fu-word" aria-hidden="true">${uiEsc(ask ? S.confirmUnseal : F.unseal)}</span>
          <span class="fu-price" aria-hidden="true"><i>${uiShardIcon()}</i><b>${cost ?? ''}</b></span>
        </button>`;
    } else {
      const where = entry.kind === 'legend' ? F.where.legend : F.where.seal;
      sub = `<span class="fg-state unknown">${uiEsc(F.unknown)}</span><span class="fg-from">${uiEsc(where)}</span>`;
      label.push(F.unknown, where);
    }
    return `<li class="fg-item ${state}${legend ? ' legend' : ''}${secret ? ' secret' : ''}" id="forge-${id}" data-weapon="${uiEsc(id)}" data-state="${state}">
        <i class="fg-icon" aria-hidden="true">${uiWeaponGlyph(id)}</i>
        <span class="fg-body" role="img" aria-label="${uiEsc(uiSentences(label))}">
          <span class="fg-top" aria-hidden="true"><b class="fg-name">${uiEsc(name)}</b>${legend ? `<em class="fg-legend">${uiEsc(F.legend)}</em>` : ''}</span>
          <span class="fg-sub" aria-hidden="true">${sub}</span>
          ${desc ? `<span class="fg-desc" aria-hidden="true">${uiEsc(desc)}</span>` : ''}
        </span>
        ${right}
      </li>`;
  }).join('');
  return `${uiKeeper('forge', opts.mood, char, opts.firstForge)}
    <div class="fg-chars" id="forge-chars" role="group" aria-label="${uiEsc(GROWTH_COPY.buildings.forge.name)}">${tabs}</div>
    ${uiRoleLine(GROWTH_COPY.buildings.forge.role)}
    <ul class="fg-list" id="forge-list">${rows}</ul>`;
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

// 망루: 깊은 밤 켜기 · 기록(캐릭터마다 가장 멀리 · 최고 랭크) · 도전 과제 들어가기
function uiTowerPanel(profile, opts) {
  const T = GROWTH_COPY.ui.tower;
  const deepOn = Boolean(opts.deep);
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
    <button class="tw-deep${deepOn ? ' on' : ''}" id="tower-deep" type="button" role="switch" aria-checked="${deepOn}">
      <i class="tw-moon" aria-hidden="true">${icon('moon')}</i>
      <span class="tw-text"><b>${uiEsc(T.deep)}</b><small>${uiEsc(T.deepLine)}</small></span>
      <i class="knob" aria-hidden="true"></i>
    </button>
    <section class="tw-records" aria-labelledby="tower-records-title">
      <h3 class="tw-head" id="tower-records-title">${uiEsc(T.records)}</h3>
      <table class="tw-table" id="tower-records">
        <thead><tr><th scope="col"></th><th scope="col">${uiEsc(T.far)}</th><th scope="col">${uiEsc(T.rank)}</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </section>
    <button class="tw-achv" id="tower-achv" type="button" aria-label="${uiEsc(`${T.achv} ${done}/${total}`)}">
      <i aria-hidden="true">${icon('trophy')}</i><span aria-hidden="true">${uiEsc(T.achv)}</span><b aria-hidden="true">${done}<small>/${total}</small></b><i class="cr-chev" aria-hidden="true"></i>
    </button>`;
}

// 고른 건물 안(잠겼으면 열리는 조건 한 줄). opts: tab · char(대장간) · group(훈련장 묶음) · pending · deep · mood(건물지기 한마디) · firstForge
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
          <span class="vl-chip vl-shards" id="village-shards" role="img" aria-label="${uiEsc(uiVShardsLabel(view.shards))}"><i aria-hidden="true">${uiShardIcon()}</i><b aria-hidden="true">${view.shards}</b></span>
          <h2 class="vl-title" id="village-title" tabindex="-1">${uiEsc(V.name)}</h2>
          <span class="vl-chip vl-people" id="village-people" role="img" aria-label="${uiEsc(uiVPeopleLabel(view.people))}"><i aria-hidden="true">${icon('people')}</i><b aria-hidden="true">${view.people}</b></span>
        </header>
      </div>
      ${opts.firstVisit ? `<p class="vl-first" id="village-first">${uiEsc(V.firstVisit)}</p>` : ''}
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
// onTrain(id)·onUnseal(char, id) → { ok, profile, cost } · onLeave(profile) · onSeen(key) · onTab(id) · onChar(id) · onGroup(id)
// cue(event) · toast(text) · openAchieve(origin, profile) · deep { get(), set(on) } · tab · char · group
export function uiVillageMount(host, profile, ctx = {}) {
  let current = profile;
  let tab = UI_VILLAGE_TABS.includes(ctx.tab) ? ctx.tab : 'training';
  let char = UI_V_CHAR_IDS.includes(ctx.char) ? ctx.char : 'pio';
  let group = UI_TRAIN_GROUPS.includes(ctx.group) ? ctx.group : 'common';
  let pending = null;
  let pendingTimer = 0;
  let countRaf = 0;
  let drawRaf = 0;
  let alive = true;
  // 건물지기 한마디(산 뒤 · 모자랄 때 · 깊은 밤): 다른 건물로 가면 인사로 돌아간다
  let mood = null;
  const seen0 = uiVillageView(profile).seen;
  const firstVisit = !seen0.village;
  // 대장간을 이번에 처음 열면 모루가 자기소개(helloFirst)를 한다(한 번만, 저장은 main이 seen.forge에)
  let firstForge = false;
  const deepOn = () => Boolean(ctx.deep && ctx.deep.get && ctx.deep.get());
  // bought = 방금 배운 훈련 id(그 한 번 그릴 때만 단계 점이 튀어 오른다)
  let bought = null;
  const panelOpts = () => ({ tab, char, group, pending, mood, firstForge, bought, deep: deepOn() });
  const noteForge = () => {
    if (tab !== 'forge' || firstForge || !uiVillageView(current).buildings.forge || uiVillageView(current).seen.forge) return;
    firstForge = true;
    if (ctx.onSeen) ctx.onSeen('forge');
  };
  noteForge();
  host.innerHTML = uiVillageMarkup(current, { ...panelOpts(), firstVisit });
  const root = host.querySelector('#village');
  const body = root.querySelector('#village-body');
  const $ = sel => root.querySelector(sel);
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
  const setShards = n => {
    const chip = $('#village-shards');
    chip.querySelector('b').textContent = String(n);
    chip.setAttribute('aria-label', uiVShardsLabel(n));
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
      chip.querySelector('b').textContent = String(Math.round(from + (to - from) * (1 - (1 - t) ** 3)));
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
    renderBody(true);
    bought = null;
    renderTabs();
    countShards(view.shards, after.shards);
    celebrate(`train-${id}`, uiFill(GROWTH_COPY.shop.level, { n: level }));
    if (ctx.cue) ctx.cue({ type: 'train', id, level, cost: result.cost });
  }

  function tapUnseal(id) {
    const key = `unseal:${char}:${id}`;
    const cost = unsealCost(char, id);
    if (!canUnseal(current, char, id)) {
      cancelPending();
      shake(`unseal-${id}`);
      // 모자라면 모루가 말한다(대장간 목소리)
      if (cost != null && uiVillageView(current).shards < cost) {
        mood = 'short';
        renderBody(true);
      }
      return;
    }
    if (pending !== key) {
      ask(key);
      return;
    }
    clearPending();
    const before = uiVillageView(current).shards;
    const result = ctx.onUnseal ? ctx.onUnseal(char, id) : null;
    if (!result || !result.ok || !result.profile) {
      renderBody(true);
      return;
    }
    current = result.profile;
    const legend = uiForgeOrder(char).some(entry => entry.id === id && entry.kind === 'legend');
    mood = legend ? 'doneLegend' : 'done';
    renderBody(false);
    renderTabs();
    countShards(before, uiVillageView(current).shards);
    celebrate(`forge-${id}`, GROWTH_COPY.forge.open);
    focusId(`forge-${id}`);
    if (ctx.cue) ctx.cue({ type: 'unseal', char, weapon: id, legend, cost: result.cost });
  }

  function selectTab(next) {
    if (!UI_VILLAGE_TABS.includes(next)) return;
    clearPending();
    if (next !== tab) {
      body.scrollTop = 0;
      mood = null;
    }
    tab = next;
    noteForge();
    renderTabs();
    renderBody(false);
    if (ctx.onTab) ctx.onTab(tab);
  }

  function leave() {
    if (!alive) return;
    if (ctx.onLeave) ctx.onLeave(current);
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || !root.contains(button)) {
      cancelPending();
      return;
    }
    if (button.id === 'village-leave') leave();
    else if (button.dataset.tab) selectTab(button.dataset.tab);
    else if (button.dataset.train) tapTrain(button.dataset.train);
    else if (button.dataset.unseal) tapUnseal(button.dataset.unseal);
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
      renderBody(false);
      focusId(`fchar-${char}`);
      if (ctx.onChar) ctx.onChar(char);
    } else if (button.id === 'tower-deep') {
      const on = !deepOn();
      if (ctx.deep && ctx.deep.set) ctx.deep.set(on);
      // 깊은 밤을 켜면 보리 할머니가 한마디(끄면 인사로)
      mood = on ? 'deepOn' : null;
      renderBody(true);
    } else if (button.id === 'tower-achv') {
      if (ctx.openAchieve) ctx.openAchieve(button, current);
    } else cancelPending();
  });
  // Esc = 나가기(도전 과제 판이 열려 있으면 그 판이 먼저 Esc를 가져간다)
  const onKey = event => {
    if (event.code !== 'Escape' || !alive) return;
    leave();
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
      cancelAnimationFrame(countRaf);
      cancelAnimationFrame(drawRaf);
      removeEventListener('keydown', onKey);
    },
  };
}
