// v0.20(M2) "한 판 더" 조각: 스테이지 고르기(2탄 · 깊은 밤), 시작 선물, 도전 과제(목록 · 결과 축하), 캐릭터 정보 시트.
// 마크업만 만드는 순수 함수다(이벤트는 ui.js가 붙인다). 설계: docs/design/afterlight-roadmap-release.md §M2
// 주의: 이 모듈은 result.js를 import하지 않는다(result.js가 이 모듈을 읽는다. 순환 금지).
import { icon, uiCharFace } from './icons.js';
import { uiEsc, uiItemIconName, uiTextOf } from './bag.js';
import { isUnlocked, isDeepUnlocked, achievementList, unlockedStartGifts, startGiftFor } from '../save.js';
import { ITEMS, ITEM_BY_ID, EVOLUTIONS, itemDesc, itemDetail } from '../core/items.js';
import { UI_INTRO_COPY } from './intro.js';

// ── 스테이지: 1탄 불씨 과수원 · 2탄 안개 나루(1탄 새벽 1번이면 열림). 열린 밤은 누르면 고르고, 깊은 밤이 열렸으면 달 단추로 켠다 ──
export const UI_STAGES = [
  { id: 'orchard', no: 1, name: '불씨 과수원', icon: 'tree' },
  { id: 'ferry', no: 2, name: '안개 나루', icon: 'boat', lock: '1탄에서 새벽을 맞으면 열려' },
];
const UI_META_GRADES = ['S', 'A', 'B', 'C', 'D'];
export const uiStageName = night => {
  const stage = UI_STAGES.find(item => item.id === night) || UI_STAGES[0];
  return `${stage.no}탄 ${stage.name}`;
};

// sel = { night, deep: { orchard: bool, ferry: bool } }. 잠긴 밤은 누를 수 없는 칸(열리는 조건을 적는다)
export function uiStageTiles(profile, sel) {
  const cells = UI_STAGES.map(stage => {
    if (!isUnlocked(profile, stage.id)) {
      return `<div class="stage-cell locked">
          <span class="stage-tile" id="stage-${stage.id}" role="img" aria-label="${uiEsc(`${stage.no}탄 ${stage.name}, 잠김. ${stage.lock}`)}">
            <i class="st-icon" aria-hidden="true">${icon('lock')}</i>
            <span class="st-text" aria-hidden="true"><small>${stage.no}탄</small><b>${uiEsc(stage.name)}</b><em>${uiEsc(stage.lock)}</em></span>
          </span>
        </div>`;
    }
    const on = sel.night === stage.id;
    const deepOpen = isDeepUnlocked(profile, stage.id);
    const deepOn = deepOpen && Boolean(sel.deep && sel.deep[stage.id]);
    const best = profile.deep && profile.deep[stage.id] ? profile.deep[stage.id].bestRank : null;
    const bestOk = UI_META_GRADES.includes(best) ? best : null;
    const pill = deepOpen
      ? `<button class="deep-pill${deepOn ? ' on' : ''}" id="deep-${stage.id}" type="button" role="switch" data-deep="${stage.id}" aria-checked="${deepOn}" aria-label="${uiEsc(`${stage.name} 깊은 밤${bestOk ? `, 최고 랭크 ${bestOk}` : ''}`)}"><i aria-hidden="true">${icon('moon')}</i><span aria-hidden="true">깊은 밤</span>${bestOk ? `<b class="dp-rank grade-${bestOk}" aria-hidden="true">${bestOk}</b>` : ''}</button>`
      : '';
    return `<div class="stage-cell${on ? ' on' : ''}${deepOn ? ' deep' : ''}${deepOpen ? ' has-deep' : ''}" data-night="${stage.id}">
        <button class="stage-tile" id="stage-${stage.id}" type="button" data-stage="${stage.id}" aria-pressed="${on}" aria-label="${uiEsc(`${stage.no}탄 ${stage.name}${deepOn ? ', 깊은 밤' : ''}`)}">
          <i class="st-icon" aria-hidden="true">${icon(stage.icon)}</i>
          <span class="st-text" aria-hidden="true"><small>${stage.no}탄</small><b>${uiEsc(stage.name)}</b></span>
        </button>
        ${pill}
      </div>`;
  }).join('');
  return `<div class="stage-row" id="stage-row" role="group" aria-label="스테이지">${cells}</div>`;
}

// ── 시작 선물: 고른 캐릭터가 판 시작 때 1단계로 들고 갈 장비 하나(도전 과제로 열린 것만) + "없음".
// 고른 칸만 이름을 펼친다(나머지는 그림만). 열린 선물이 없으면 줄을 그리지 않는다 ──
export function uiStartGiftRow(profile, char, pick) {
  const gifts = unlockedStartGifts(profile);
  if (!gifts.length) return '';
  const current = pick && gifts.includes(pick) ? pick : null;
  const chip = id => {
    const item = id ? ITEM_BY_ID[id] : null;
    const on = current === (id || null);
    const name = item ? item.name : '없음';
    const desc = item ? uiTextOf(itemDesc(item, char)) : '';
    const label = item ? `시작 선물 ${name}${desc ? `. ${desc}` : ''}` : '시작 선물 없음';
    return `<button class="gift-chip${on ? ' on' : ''}${item ? '' : ' none'}" type="button" data-gift="${id || ''}" aria-pressed="${on}" aria-label="${uiEsc(label)}">${item ? `<i aria-hidden="true">${icon(uiItemIconName(item, 'gear'))}</i>` : ''}<span aria-hidden="true">${uiEsc(name)}</span></button>`;
  };
  return `<div class="gift-row" id="gift-row" role="group" aria-label="시작 선물"><span class="gr-label" aria-hidden="true">시작 선물</span>${chip(null)}${gifts.map(chip).join('')}</div>`;
}
export const uiGiftPick = (profile, char) => startGiftFor(profile, char);
// 고르면 잠깐 띄우는 한 줄: "날쌘 짚신: 발이 빨라져. …" / "시작 선물 없이 출동"
export function uiGiftLine(id, char) {
  const item = id ? ITEM_BY_ID[id] : null;
  if (!item) return '시작 선물 없이 출동';
  const desc = uiTextOf(itemDesc(item, char));
  return desc ? `${item.name}: ${desc}` : `${item.name}을 들고 출동`;
}

// ── 도전 과제 ──
// 보상 글: 시작 선물이면 "시작 선물 해금: 날쌘 짚신", 칭호면 "칭호: 도둑 잡이"
export function uiRewardText(reward, unlocked = true) {
  if (!reward) return '';
  if (reward.gift) return `${unlocked ? '시작 선물 해금' : '시작 선물'}: ${ITEM_BY_ID[reward.gift] ? ITEM_BY_ID[reward.gift].name : reward.gift}`;
  if (reward.title) return `칭호: ${reward.title}`;
  return '';
}
export function uiAchieveCount(profile) {
  const list = achievementList(profile);
  return { done: list.filter(item => item.done).length, total: list.length };
}
// 시작 화면 도감 줄 옆의 작은 단추: 트로피 + "도전" + 3/20
export function uiAchieveBtn(profile) {
  const { done, total } = uiAchieveCount(profile);
  return `<button class="achv-btn" id="achv-btn" type="button" aria-label="${uiEsc(`도전 과제 열기. ${total}개 중 ${done}개 달성`)}">
      <i aria-hidden="true">${icon('trophy')}</i>
      <span aria-hidden="true"><small>도전</small><b>${done}<i>/${total}</i></b></span>
    </button>`;
}
// 진행도가 퍼센트인 과제(도감 절반)
const UI_ACHV_PERCENT = new Set(['codexHalf']);
// 목록(시작 화면 · 멈춤 공용): 정의 순서 그대로, 달성은 체크, 누적 과제는 막대 + 지금/목표, 보상은 꼬리표
export function uiAchieveView(profile) {
  const list = achievementList(profile);
  const done = list.filter(item => item.done).length;
  const gifts = unlockedStartGifts(profile).length;
  const giftTotal = list.filter(item => item.reward && item.reward.gift).length;
  const rows = list.map(item => {
    const progress = !item.done && Array.isArray(item.progress) ? item.progress : null;
    const pct = progress ? Math.max(0, Math.min(100, Math.round((progress[0] / Math.max(1, progress[1])) * 100))) : 0;
    const unit = UI_ACHV_PERCENT.has(item.id) ? '%' : '';
    const bar = progress
      ? `<span class="av-progress"><i class="av-bar"><em style="width:${pct}%"></em></i><small>${progress[0]}${unit}/${progress[1]}${unit}</small></span>`
      : '';
    const kind = item.reward && item.reward.gift ? 'gift' : 'title';
    const label = `${item.name}. ${item.line}. ${item.done ? '달성' : progress ? `${progress[0]}${unit}/${progress[1]}${unit}` : '아직'}. ${uiRewardText(item.reward, false)}`;
    return `<li class="av-item ${item.done ? 'done' : 'todo'}" data-achv="${uiEsc(item.id)}" aria-label="${uiEsc(label)}">
        <i class="av-mark" aria-hidden="true">${icon(item.done ? 'check' : 'trophy')}</i>
        <span class="av-body" aria-hidden="true"><b>${uiEsc(item.name)}</b><span class="av-line">${uiEsc(item.line)}</span>${bar}<em class="av-reward ${kind}">${uiEsc(uiRewardText(item.reward, false))}</em></span>
      </li>`;
  }).join('');
  return `<p class="av-sum" id="achv-sum"><b>${done}</b>/${list.length} 달성<span>시작 선물 ${gifts}/${giftTotal}</span></p>
    <ol class="av-list" id="achv-list">${rows}</ol>`;
}
// 결과 화면: 이번 판에 새로 달성한 과제(축하 띠 + 보상). achievements = applyRun()의 { newly, done, total, gifts }
export function uiAchieveNew(achievements) {
  const newly = achievements && Array.isArray(achievements.newly) ? achievements.newly : [];
  if (!newly.length) return '';
  const count = achievements.total ? `<small>${achievements.done}/${achievements.total}</small>` : '';
  const rows = newly.map((item, i) => {
    const gift = item.reward && item.reward.gift && ITEM_BY_ID[item.reward.gift];
    const glyph = gift ? icon(uiItemIconName(gift, 'gear')) : icon('crown');
    return `<li class="an-item" style="--i:${i}" data-achv="${uiEsc(item.id)}">
        <b>${uiEsc(item.name)}</b>
        ${item.reward ? `<em class="an-reward ${gift ? 'gift' : 'title'}"><i aria-hidden="true">${glyph}</i>${uiEsc(uiRewardText(item.reward))}</em>` : ''}
        <span class="an-line">${uiEsc(item.line)}</span>
      </li>`;
  }).join('');
  return `<section class="achv-new" id="achv-new" aria-labelledby="achv-new-title">
      <p class="an-head" id="achv-new-title"><i aria-hidden="true">${icon('trophy')}</i>도전 과제 달성!${count}</p>
      <ul class="an-list">${rows}</ul>
    </section>`;
}

// ── 캐릭터 정보 시트: 플레이 요령 + 무기 넷(설명 · 단계 수치) + 무기마다 진화(이름 · 설명 · 짝 장비) ──
// 요령: 다올·도담은 설명 카드 문장을 그대로, 피오는 새 문장(안내 목소리 반말)
const UI_CHAR_TIPS = {
  pio: ['빛탄은 가까운 적을 알아서 쏴. 너는 주민을 모아 등대로 달려.', '적을 줄줄이 끌고 와 맡기면 등대가 한꺼번에 터뜨려.'],
  daol: [UI_INTRO_COPY.weaver ? UI_INTRO_COPY.weaver.line : '', '장판 위로 적을 몰아넣으면 오래 태울 수 있어.'],
  dodam: [UI_INTRO_COPY.builder ? UI_INTRO_COPY.builder.line : '', '적이 몰려오는 길목에 멈춰 서서 포탑을 세워.'],
};
export const uiCharTips = id => (UI_CHAR_TIPS[id] || []).filter(Boolean);
export function uiCharSheet(char) {
  const weapons = ITEMS.filter(item => item.cat === 'weapon' && Array.isArray(item.chars) && item.chars.includes(char.id));
  const cards = weapons.map(item => {
    const desc = uiTextOf(itemDesc(item, char.id));
    const levels = Array.from({ length: item.max }, (_, i) => {
      const detail = uiTextOf(itemDetail(item, i + 1, char.id));
      return `<li><span class="iw-lv">${i + 1}단계</span><span class="iw-text"><span>${uiEsc(item.levels[i] || '')}</span>${detail ? `<small>${uiEsc(detail)}</small>` : ''}</span></li>`;
    }).join('');
    const evo = EVOLUTIONS.find(entry => entry.weapon === item.id);
    const gear = evo ? ITEM_BY_ID[evo.gear] : null;
    const evoBlock = evo
      ? `<div class="iw-evo"><p class="iw-evo-head"><i aria-hidden="true">${icon(uiItemIconName(evo, 'evolution'))}</i><b>${uiEsc(evo.name)}</b><span class="iw-tag">진화</span></p>
          <p class="iw-evo-desc">${uiEsc(uiTextOf(evo.desc) || evo.line || '')}</p>
          ${gear ? `<p class="iw-pair"><span>짝 장비</span><i aria-hidden="true">${icon(uiItemIconName(gear, 'gear'))}</i><b>${uiEsc(gear.name)}</b></p>` : ''}</div>`
      : '';
    const start = item.start && item.start[char.id] ? '<span class="iw-start">처음부터</span>' : '';
    return `<li class="iw-card cat-weapon" data-item="${uiEsc(item.id)}">
        <p class="iw-head"><i class="iw-icon" aria-hidden="true">${icon(uiItemIconName(item, 'weapon'))}</i><b>${uiEsc(item.name)}</b>${start}</p>
        ${desc ? `<p class="iw-desc">${uiEsc(desc)}</p>` : ''}
        <ol class="iw-levels">${levels}</ol>
        ${evoBlock}
      </li>`;
  }).join('');
  const tips = uiCharTips(char.id).map(line => `<li>${uiEsc(line)}</li>`).join('');
  return `<div class="info-top">
      <i class="info-face" aria-hidden="true">${uiCharFace(char.exp || 'pio')}</i>
      <p class="info-who"><b>${uiEsc(char.name)}</b><em>${uiEsc(char.kind)}</em><span>${uiEsc(char.desc)}</span></p>
    </div>
    ${tips ? `<section class="info-tips" aria-label="플레이 요령"><h3>플레이 요령</h3><ul>${tips}</ul></section>` : ''}
    <section class="info-weapons" aria-label="무기"><h3>무기 ${weapons.length}</h3><ul class="iw-list">${cards}</ul></section>
    ${char.exp ? `<button class="ghost info-intro" id="info-intro" type="button">${icon('question')}움직이는 설명 보기</button>` : ''}`;
}
