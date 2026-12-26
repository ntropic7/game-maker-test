// v0.20(M2) "한 판 더" 조각: 스테이지 단계 고르기, 도전 과제(목록 · 결과 축하), 캐릭터 정보 시트. 시작 아이템 창은 startShop.js
// 마크업만 만드는 순수 함수다(이벤트는 ui.js가 붙인다). 설계: docs/design/afterlight-roadmap-release.md §M2
// 주의: 이 모듈은 result.js를 import하지 않는다(result.js가 이 모듈을 읽는다. 순환 금지).
import { icon, uiCharFace } from './icons.js';
import { uiCount, uiEsc, uiShardIcon } from './bag.js';
import { uiKitCharWeapons } from './kitBag.js';
import { uiKitIcon } from './kitCards.js';
import { KIT_WEAPONS } from '../core/kit.js';
import { isUnlocked, achievementList, unlockedStartGifts, stepOpen, stepCleared, MONSTER_NAMES } from '../save.js';
import { DIFFICULTY, META, STAGE_STEPS, STEP_MAX } from '../core/config.js';
import { cdxPicture } from '../render/codexArt.js';
import { EMBER_LIST, EMBER_BY_ID } from '../core/embers.js';
import { ITEM_BY_ID } from '../core/items.js';
import { GROWTH_COPY } from '../core/growthCopy.js';
import { forgeWeapons } from '../growth.js';

// ── 스테이지: 1탄 불씨 과수원 · 2탄 안개 나루 ──
// v0.21: 2탄은 보류(오너 테스트 #2 결정). 코드는 남기고 시작 화면에서는 언제나 "준비 중"으로 잠근다(soon).
export const UI_STAGES = [
  { id: 'orchard', no: 1, name: '과수원 마을', icon: 'tree' },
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
export const uiStepRule = n => uiStepOf(n).rule || '';
// 깬 단계를 다시 할 까닭: 단계가 높을수록 엽전이 더 온다(1단계는 빈 글)
export const uiStepGain = n => (uiStepOf(n).shards > 1 ? `엽전 ${uiStepOf(n).shards}배` : '');
// v0.32 단계마다 다른 것(오너 테스트 #11 "1단계 2단계 차이를 못느끼겠어" · "뭔가의 패널티 그리고 컨셉등 단계마다 적용되어야"): 패널티 한 줄과 새 몹
export const uiStepPenalty = n => uiStepOf(n).penalty || '';
// 얼마나 센가: "적 체력 +60%". 하트가 차는 인원: "주민 5명부터 하트 회복"(5단계는 차지 않는다: 패널티 줄이 말한다)
export function uiStepHard(n) {
  const hp = n === 5 ? DIFFICULTY.deep.enemyHp : uiStepOf(n).scale?.enemyHp || 1;
  return hp > 1 ? `적 체력 +${Math.round((hp - 1) * 100)}%` : '';
}
export const uiStepHeal = n => (n > 1 && uiStepOf(n).healMin ? `주민 ${uiStepOf(n).healMin}명부터 하트 회복` : '');
export const uiStepBonus = n => META.shards.stepFirst[uiStepOf(n).n - 1] || 0;
export function uiStepMob(n) {
  const kind = uiStepOf(n).mob;
  if (!kind) return '';
  const picture = cdxPicture(kind);
  return `<span class="step-mob"><small>새 몹</small>${picture ? `<img src="${picture}" alt="" draggable="false">` : ''}<b>${uiEsc(MONSTER_NAMES[kind] || kind)}</b></span>`;
}
// 이 단계를 깨면 열리는 것: 함께 쓰는 무기 + 보스 능력
export const uiStepPrize = n => EMBER_LIST.filter(item => item.step === n);
export const uiStepWeapons = n => KIT_WEAPONS.filter(item => !item.chars && item.step === n);
const uiWeaponChips = list => list.map(item => `<span class="su-chip gun" data-weapon="${item.id}"><i aria-hidden="true">${uiKitIcon(item)}</i>${uiEsc(item.name)}</span>`).join('');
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
    const state = locked ? `잠김. ${step.n - 1}단계를 먼저 클리어하세요` : done ? '클리어' : '도전 가능';
    return `<button class="step-node s-${step.id}${on ? ' on' : ''}${done ? ' done' : ''}${locked ? ' locked' : ''}${fresh ? ' fresh' : ''}" id="step-${step.n}" type="button" data-step="${step.n}" aria-pressed="${on}"${locked ? ' aria-disabled="true"' : ''} aria-label="${uiEsc(`${step.n}단계 ${step.name}, ${state}`)}">
        <i class="sn-icon" aria-hidden="true">${icon(locked ? 'lock' : UI_STEP_ICON[step.id])}</i><b class="sn-no" aria-hidden="true">${done ? icon('check') : step.n}</b>
      </button>`;
  }).join('');
  const prize = now.n > best ? uiStepPrize(now.n) : [];
  const guns = now.n > best ? uiStepWeapons(now.n) : [];
  const penalty = uiStepPenalty(now.n);
  const bonus = now.n > best ? uiStepBonus(now.n) : 0;
  return `<section class="step-pick s-${now.id}" id="stage-row" role="group" aria-label="${uiEsc(`${stage.no}탄 ${stage.name} 단계`)}">
      <div class="sp-row"><span class="sp-stage" id="stage-${stage.id}"><small>${stage.no}탄</small><b>${uiEsc(stage.name)}</b></span><div class="sp-track" id="step-row" style="--go:${(open - 1) / (STEP_MAX - 1)}">${nodes}</div></div>
      <p class="sp-line" id="step-line"><b>${uiEsc(uiStepName(now.n))}</b>${uiStepMob(now.n)}</p>
      ${penalty ? `<p class="sp-penalty" id="step-penalty"><small>패널티</small>${uiEsc(penalty)}</p>` : ''}
      ${bonus || prize.length || guns.length ? `<p class="sp-prize" id="step-prize"><small>첫 클리어</small>${bonus ? `<span class="su-chip coin"><i aria-hidden="true">${uiShardIcon()}</i>${uiCount(bonus)}</span>` : ''}${uiWeaponChips(guns)}${prize.length ? `<span class="su-chip"><i aria-hidden="true">${icon('ember')}</i>보스 능력 ${prize.length}</span>` : ''}</p>` : ''}
    </section>`;
}
// 결과 화면: 새 단계가 열렸다(save.applyRun의 stepUp { cleared, opened, embers })
export function uiStepUpBlock(stepUp) {
  if (!stepUp) return '';
  const next = stepUp.opened ? uiStepOf(stepUp.opened) : null;
  const powers = (stepUp.embers || []).map(id => EMBER_BY_ID[id]).filter(Boolean);
  const title = next ? `${next.n}단계 해금!` : '모든 단계 클리어!';
  const guns = uiStepWeapons(stepUp.cleared || (next ? next.n - 1 : STEP_MAX));
  const arms = guns.length ? `<p class="su-powers"><small>새 무기</small>${uiWeaponChips(guns)}</p>` : '';
  const chips = powers.length
    ? `<p class="su-powers"><small>새 보스 능력</small>${powers.map(item => `<span class="su-chip" data-ember="${item.id}"><i aria-hidden="true">${icon(`em-${item.id}`)}</i>${uiEsc(item.name)}</span>`).join('')}</p>`
    : '';
  return `<section class="step-up s-${next ? next.id : 'moon'}" id="result-step">
      <i class="su-icon" aria-hidden="true">${icon(next ? UI_STEP_ICON[next.id] : 'star')}</i>
      <div class="su-body">
        <p class="su-title">${uiEsc(title)}</p>
        ${next ? `<p class="su-line"><b>${uiEsc(next.name)}</b> ${uiEsc(next.rule)}</p>` : ''}
        ${next && next.penalty ? `<p class="su-line su-penalty"><small>패널티</small>${uiEsc(next.penalty)}</p>` : ''}
        ${arms}${chips}
      </div>
    </section>`;
}

// ── 도전 과제 ──
// 보상 글: 장비면 "시작 아이템 해금: 장화"(이제 판마다 살 수 있다), 칭호면 "칭호: 도둑 잡이"
export function uiRewardText(reward, unlocked = true) {
  if (!reward) return '';
  if (reward.gift) return `${unlocked ? '시작 아이템 해금' : '시작 아이템'}: ${ITEM_BY_ID[reward.gift] ? ITEM_BY_ID[reward.gift].name : reward.gift}`;
  if (reward.title) return `칭호: ${reward.title}`;
  return '';
}
export function uiAchieveCount(profile) {
  const list = achievementList(profile);
  return { done: list.filter(item => item.done).length, total: list.length };
}
// 시작 화면 맨 아래 줄의 칸: 트로피 + "도전" + 3/20
export function uiAchieveBtn(profile) {
  const { done, total } = uiAchieveCount(profile);
  return `<button class="nav-tile achv-btn" id="achv-btn" type="button" aria-label="${uiEsc(`도전 과제 열기. ${total}개 중 ${done}개 달성`)}">
      <i class="nt-icon" aria-hidden="true">${icon('trophy')}</i>
      <span class="nt-text" aria-hidden="true"><small>도전</small><b>${done}<i>/${total}</i></b></span>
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
        <i class="av-mark" aria-hidden="true">${icon('trophy')}${item.done ? `<em class="av-check">${icon('check')}</em>` : ''}</i>
        <span class="av-body" aria-hidden="true"><b>${uiEsc(item.name)}</b><span class="av-line">${uiEsc(item.line)}</span>${bar}<em class="av-reward ${kind}">${uiEsc(uiRewardText(item.reward, false))}</em></span>
      </li>`;
  }).join('');
  return `<p class="av-sum" id="achv-sum"><b>${done}</b>/${list.length} 달성<span>시작 아이템 ${gifts}/${giftTotal}</span></p>
    <ol class="av-list" id="achv-list">${rows}</ol>`;
}
// 결과 화면: 이번 판에 새로 달성한 과제(축하 띠 + 보상). achievements = applyRun()의 { newly, done, total, gifts }
export function uiAchieveNew(achievements) {
  const newly = achievements && Array.isArray(achievements.newly) ? achievements.newly : [];
  if (!newly.length) return '';
  const count = achievements.total ? `<small>${achievements.done}/${achievements.total}</small>` : '';
  const rows = newly.map((item, i) => {
    const gift = item.reward && item.reward.gift && ITEM_BY_ID[item.reward.gift];
    const glyph = gift ? uiKitIcon(gift) : icon('crown');
    return `<li class="an-item" style="--i:${i}" data-achv="${uiEsc(item.id)}">
        <b>${uiEsc(item.name)}</b>
        ${item.reward ? `<em class="an-reward ${gift ? 'gift' : 'title'}"><i aria-hidden="true">${glyph}</i>${uiEsc(uiRewardText(item.reward))}</em>` : ''}
        <span class="an-line">${uiEsc(item.line)}</span>
      </li>`;
  }).join('');
  return `<section class="achv-new" id="achv-new" aria-labelledby="achv-new-title">
      <p class="an-head" id="achv-new-title"><i aria-hidden="true">${icon('trophy')}</i>도전 과제 달성${count}</p>
      <ul class="an-list">${rows}</ul>
    </section>`;
}

// ── 캐릭터 정보 시트 ──
// v0.28 요령 줄은 뺐다(무기마다 움직이는 그림과 한 줄이 있다). 무기: 기본 · 전용 · 전설은 움직이는 그림, 함께 쓰는 무기는 칸(kitBag.js uiKitCharWeapons)
export function uiCharSheet(char, profile = null) {
  let entries = [];
  try { entries = forgeWeapons(profile, char.id); } catch { entries = []; }
  return `<div class="info-top">
      <i class="info-face" aria-hidden="true">${uiCharFace(char.exp || 'pio')}</i>
      <p class="info-who"><b>${uiEsc(char.name)}</b><em>${uiEsc(char.kind)}</em><span>${uiEsc(char.desc)}</span></p>
    </div>
    ${entries.length ? uiKitCharWeapons(entries) : ''}
    ${char.exp ? `<button class="ghost info-intro" id="info-intro" type="button">${icon('question')}조작 보기</button>` : ''}`;
}
