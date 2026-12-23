// v0.20(M2) "한 판 더" 조각: 스테이지 단계 고르기, 시작 선물, 도전 과제(목록 · 결과 축하), 캐릭터 정보 시트.
// 마크업만 만드는 순수 함수다(이벤트는 ui.js가 붙인다). 설계: docs/design/afterlight-roadmap-release.md §M2
// 주의: 이 모듈은 result.js를 import하지 않는다(result.js가 이 모듈을 읽는다. 순환 금지).
import { icon, uiCharFace } from './icons.js';
import { uiEsc, uiItemIconName, uiTextOf, uiSealedLook, uiLockMark } from './bag.js';
import { isUnlocked, achievementList, unlockedStartGifts, startGiftFor, stepOpen, stepCleared } from '../save.js';
import { STAGE_STEPS, STEP_MAX } from '../core/config.js';
import { EMBER_LIST, EMBER_BY_ID } from '../core/embers.js';
import { ITEMS, ITEM_BY_ID, evolutionOf, itemDesc, itemDetail } from '../core/items.js';
import { UI_INTRO_COPY } from './intro.js';
import { GROWTH_COPY } from '../core/growthCopy.js';
import { forgeWeapons } from '../growth.js';

// ── 스테이지: 1탄 불씨 과수원 · 2탄 안개 나루 ──
// v0.21: 2탄은 보류(오너 테스트 #2 결정). 코드는 남기고 시작 화면에서는 언제나 "준비 중"으로 잠근다(soon).
export const UI_STAGES = [
  { id: 'orchard', no: 1, name: '불씨 과수원', icon: 'tree' },
  { id: 'ferry', no: 2, name: '안개 나루', icon: 'boat', soon: true, lock: GROWTH_COPY.ui.soon },
];
// 시작 화면에서 고를 수 있는 밤인가(열렸고 보류가 아님)
export const uiStageOpen = (profile, night) => {
  const stage = UI_STAGES.find(item => item.id === night);
  return Boolean(stage) && !stage.soon && isUnlocked(profile, night);
};
export const uiStageName = night => {
  const stage = UI_STAGES.find(item => item.id === night) || UI_STAGES[0];
  return `${stage.no}탄 ${stage.name}`;
};

// ── v0.27 스테이지 단계 고르기(오너 테스트 #7: "스테이지별 어떤 단계를 만들어서 조절해야하나"): 다섯 칸 + 고른 단계의 이름 · 규칙 한 줄.
// 깬 단계는 금빛 체크, 새로 열린 단계는 숨 쉬는 테, 아직이면 자물쇠(누르면 여는 법 한 줄, ui.js). sel = { night, step }
export const UI_STEP_ICON = Object.freeze({ calm: 'moon', wind: 'wind', star: 'skyStar', dim: 'dimTower', moon: 'redMoon' });
export const uiStepOf = n => STAGE_STEPS[Math.max(1, Math.min(STEP_MAX, Math.round(Number(n)) || 1)) - 1];
export const uiStepName = n => `${uiStepOf(n).n}단계 ${uiStepOf(n).name}`;
export const uiStepRule = n => uiStepOf(n).rule || '특별한 규칙이 없는 밤이에요';
// 깬 단계를 다시 할 까닭: 단계가 높을수록 엽전이 더 온다(1단계는 빈 글)
export const uiStepGain = n => (uiStepOf(n).shards > 1 ? `엽전 +${Math.round((uiStepOf(n).shards - 1) * 100)}%` : '');
// 이 단계를 깨면 열리는 불씨 능력
export const uiStepPrize = n => EMBER_LIST.filter(item => item.step === n);
export function uiStepPick(profile, sel) {
  const open = stepOpen(profile, sel.night);
  const best = stepCleared(profile, sel.night);
  const now = uiStepOf(Math.min(open, sel.step || 1));
  const stage = UI_STAGES.find(item => item.id === sel.night) || UI_STAGES[0];
  const nodes = STAGE_STEPS.map(step => {
    const locked = step.n > open;
    const done = step.n <= best;
    const on = step.n === now.n;
    const fresh = !done && !locked && step.n > 1;
    const state = locked ? `잠김. ${step.n - 1}단계를 깨면 열려요` : done ? '깼어요' : '도전할 수 있어요';
    return `<button class="step-node s-${step.id}${on ? ' on' : ''}${done ? ' done' : ''}${locked ? ' locked' : ''}${fresh ? ' fresh' : ''}" id="step-${step.n}" type="button" data-step="${step.n}" aria-pressed="${on}"${locked ? ' aria-disabled="true"' : ''} aria-label="${uiEsc(`${step.n}단계 ${step.name}, ${state}`)}">
        <i class="sn-icon" aria-hidden="true">${icon(locked ? 'lock' : UI_STEP_ICON[step.id])}</i><b class="sn-no" aria-hidden="true">${done ? icon('check') : step.n}</b>
      </button>`;
  }).join('');
  const prize = now.n > best ? uiStepPrize(now.n) : [];
  return `<section class="step-pick s-${now.id}" id="stage-row" role="group" aria-label="${uiEsc(`${stage.no}탄 ${stage.name} 단계`)}">
      <div class="sp-row"><span class="sp-stage" id="stage-${stage.id}"><small>${stage.no}탄</small><b>${uiEsc(stage.name)}</b></span><div class="sp-track" id="step-row">${nodes}</div></div>
      <p class="sp-line" id="step-line"><b>${uiEsc(uiStepName(now.n))}</b><span>${uiEsc(uiStepRule(now.n))}</span></p>
      ${prize.length ? `<p class="sp-prize" id="step-prize"><i aria-hidden="true">${icon('ember')}</i>깨면 불씨 능력 ${prize.length}개가 새로 열려요</p>` : ''}
    </section>`;
}
// 결과 화면: 새 단계가 열렸다(save.applyRun의 stepUp { cleared, opened, embers })
export function uiStepUpBlock(stepUp) {
  if (!stepUp) return '';
  const next = stepUp.opened ? uiStepOf(stepUp.opened) : null;
  const powers = (stepUp.embers || []).map(id => EMBER_BY_ID[id]).filter(Boolean);
  const title = next ? `${next.n}단계가 열렸어요!` : '다섯 단계를 모두 깼어요!';
  const chips = powers.length
    ? `<p class="su-powers"><small>새 불씨 능력</small>${powers.map(item => `<span class="su-chip" data-ember="${item.id}"><i aria-hidden="true">${icon(`em-${item.id}`)}</i>${uiEsc(item.name)}</span>`).join('')}</p>`
    : '';
  return `<section class="step-up s-${next ? next.id : 'moon'}" id="result-step">
      <i class="su-icon" aria-hidden="true">${icon(next ? UI_STEP_ICON[next.id] : 'star')}</i>
      <div class="su-body">
        <p class="su-title">${uiEsc(title)}</p>
        ${next ? `<p class="su-line"><b>${uiEsc(next.name)}</b> ${uiEsc(next.rule)}</p>` : ''}
        ${chips}
      </div>
    </section>`;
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
  return desc ? `${item.name}: ${desc}` : `${item.name} 들고 출동`;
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

// ── 캐릭터 정보 시트: 플레이 요령 + 무기 다섯(설명 · 단계 수치 · v0.21 봉인 상태) + 무기마다 진화(이름 · 설명 · 짝 장비) ──
// 요령: 다올·도담은 설명 카드 문장을 그대로, 피오는 새 문장(안내 목소리 반말)
const UI_CHAR_TIPS = {
  pio: ['빛탄은 가까운 적을 자동으로 쏴요. 주민을 모아 등대로 가세요.', '적을 끌고 등대로 가면 등대가 한꺼번에 처치해요.'],
  daol: [UI_INTRO_COPY.weaver ? UI_INTRO_COPY.weaver.line : '', '장판 위로 적을 몰아넣으면 오래 태울 수 있어요.'],
  dodam: [UI_INTRO_COPY.builder ? UI_INTRO_COPY.builder.line : '', '적이 몰려오는 길목에 멈춰 서서 포탑을 세우세요.'],
};
export const uiCharTips = id => (UI_CHAR_TIPS[id] || []).filter(Boolean);
// v0.21 무기 다섯(전설 포함): 프로필의 봉인 상태(growth.forgeWeapons — start · open · found · unknown)를 함께 보인다.
// 봉인 무기는 자물쇠 + 찾음/못 찾음 + 한 줄(가방과 같은 uiSealedLook), 못 찾은 전설은 그림자 · "???"(설명·단계는 찾은 뒤에)
export function uiCharSheet(char, profile = null) {
  const weapons = ITEMS.filter(item => item.cat === 'weapon' && Array.isArray(item.chars) && item.chars.includes(char.id));
  let states = new Map();
  try {
    states = new Map(forgeWeapons(profile, char.id).map(entry => [entry.id, entry.state]));
  } catch {
    states = new Map();
  }
  const F = GROWTH_COPY.forge;
  const cards = weapons.map(item => {
    const state = states.get(item.id) || 'start';
    const sealed = state === 'found' || state === 'unknown';
    const look = sealed ? uiSealedLook(item.id, state === 'found') : null;
    const legend = Boolean(item.legend);
    const legendTag = legend ? `<em class="iw-legend">${uiEsc(GROWTH_COPY.cards.legendBand)}</em>` : '';
    const sealTag = look ? `<em class="iw-seal">${uiLockMark()}<span class="sr-only">${uiEsc(GROWTH_COPY.ui.sealed)} </span>${uiEsc(look.word)}</em>` : state === 'open' ? `<em class="iw-open">${uiEsc(F.open)}</em>` : '';
    const sealLine = look ? `<p class="iw-seal-line">${uiEsc(look.line)}</p>` : '';
    const cls = ['iw-card', 'cat-weapon', legend ? 'legend' : '', sealed ? 'sealed' : '', look && look.secret ? 'secret' : ''].filter(Boolean).join(' ');
    // 못 찾은 전설: 그림자 그림 · 이름 "???" · 어디서 나오나만
    if (look && look.secret) {
      return `<li class="${cls}" data-item="${uiEsc(item.id)}" data-seal="${state}">
        <p class="iw-head"><i class="iw-icon" aria-hidden="true">${icon(uiItemIconName(item, 'weapon'))}</i><b>${uiEsc(look.name)}</b>${legendTag}${sealTag}</p>
        ${sealLine}
      </li>`;
    }
    const desc = uiTextOf(itemDesc(item, char.id));
    const levels = Array.from({ length: item.max }, (_, i) => {
      const detail = uiTextOf(itemDetail(item, i + 1, char.id));
      return `<li><span class="iw-lv">${i + 1}단계</span><span class="iw-text"><span>${uiEsc(item.levels[i] || '')}</span>${detail ? `<small>${uiEsc(detail)}</small>` : ''}</span></li>`;
    }).join('');
    // v0.27 진화는 두 갈래(짝 장비는 같다): 이름과 하는 일을 나란히 보인다
    const evo = evolutionOf(item.id, 'a');
    const evos = [evo, evolutionOf(item.id, 'b')].filter(Boolean);
    const gear = evo ? ITEM_BY_ID[evo.gear] : null;
    const evoBlock = evo
      ? `<div class="iw-evo">${evos.map((form, i) => `<p class="iw-evo-head"><i aria-hidden="true">${icon(uiItemIconName(form, 'evolution'))}</i><b>${uiEsc(form.name)}</b><span class="iw-tag">${evos.length > 1 ? `진화 ${i + 1}` : '진화'}</span></p>
          <p class="iw-evo-desc">${uiEsc(uiTextOf(form.desc) || form.line || '')}</p>`).join('')}
          ${gear ? `<p class="iw-pair"><span>짝 장비</span><i aria-hidden="true">${icon(uiItemIconName(gear, 'gear'))}</i><b>${uiEsc(gear.name)}</b></p>` : ''}</div>`
      : '';
    const start = item.start && item.start[char.id] ? '<span class="iw-start">처음부터</span>' : '';
    return `<li class="${cls}" data-item="${uiEsc(item.id)}" data-seal="${state}">
        <p class="iw-head"><i class="iw-icon" aria-hidden="true">${icon(uiItemIconName(item, 'weapon'))}</i><b>${uiEsc(item.name)}</b>${legendTag}${start}${sealTag}</p>
        ${sealLine}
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
