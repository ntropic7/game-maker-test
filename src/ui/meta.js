// v0.20(M2) "한 판 더" 조각: 스테이지 단계 고르기, 도전 과제(목록 · 결과 축하), 캐릭터 정보 시트. 시작 아이템 창은 startShop.js
// 마크업만 만드는 순수 함수다(이벤트는 ui.js가 붙인다). 설계: docs/design/afterlight-roadmap-release.md §M2
// 주의: 이 모듈은 result.js를 import하지 않는다(result.js가 이 모듈을 읽는다. 순환 금지).
import { icon, uiCharFace } from './icons.js';
import { uiCount, uiEsc, uiShardIcon } from './bag.js';
import { uiKitCharWeapons } from './kitBag.js';
import { uiKitIcon } from './kitCards.js';
import { KIT_WEAPONS } from '../core/kit.js';
import { isUnlocked, achievementList, unlockedStartGifts, nightName, nightShort, roadNext, stepCleared, stepFirstBonus, stepHeroBonus, stepHeroes, stepOpen, stepTop, stepUnlocked, MONSTER_NAMES } from '../save.js';
import { NIGHTS, ROAD, STAGE_STEPS, STEP_MAX } from '../core/config.js';
import { healMinFor, stepHp } from '../core/difficulty.js';
import { cdxPicture } from '../render/codexArt.js';
import { EMBER_LIST, EMBER_BY_ID } from '../core/embers.js';
import { ITEM_BY_ID } from '../core/items.js';
import { forgeWeapons } from '../growth.js';
import { UV_TRAIT, uvStep, uvStepHeal } from './voyageCopy.js';

// ── 스테이지 = 길 위의 마을(config ROAD) ──
export const UI_STAGE_ICON = Object.freeze({ orchard: 'tree', shore: 'boat' });
// 시작 화면에서 고를 수 있는 밤인가
export const uiStageOpen = (profile, night) => ROAD.includes(night) && isUnlocked(profile, night);
// 길의 한 칸: "갯마을 2단계"
export const uiNodeName = (night, step) => `${nightShort(night)} ${step}단계`;

// ── v0.27 스테이지 단계 고르기(오너 테스트 #7: "스테이지별 어떤 단계를 만들어서 조절해야하나"): 다섯 칸 + 고른 단계의 이름 · 규칙 한 줄.
// 깬 단계는 금빛 체크, 새로 열린 단계는 숨 쉬는 테, 아직이면 자물쇠(누르면 여는 법 한 줄, ui.js). sel = { night, step }
export const UI_STEP_ICON = Object.freeze({ calm: 'moon', wind: 'wind', star: 'skyStar', dim: 'dimTower', moon: 'redMoon' });
export const uiStepOf = n => STAGE_STEPS[Math.max(1, Math.min(STEP_MAX, Math.round(Number(n)) || 1)) - 1];
export const uiStepName = n => `${uiStepOf(n).n}단계 ${uiStepOf(n).name}`;
const uiAtSea = night => Boolean(NIGHTS[night] && NIGHTS[night].voyage); // v0.35 항해하는 마을은 단계마다 달라지는 것도 바다의 것이다(voyageCopy.js)
export const uiStepRule = (n, night) => (uiAtSea(night) ? uvStep(n) : uiStepOf(n)).rule || '';
// 깬 단계를 다시 할 까닭: 단계가 높을수록 엽전이 더 온다(1단계는 빈 글)
export const uiStepGain = n => (uiStepOf(n).shards > 1 ? `엽전 ${uiStepOf(n).shards}배` : '');
// v0.32 단계마다 다른 것(오너 테스트 #11 "1단계 2단계 차이를 못느끼겠어" · "뭔가의 패널티 그리고 컨셉등 단계마다 적용되어야"): 패널티 한 줄과 새 몹
export const uiStepPenalty = (n, night) => (uiAtSea(night) ? uvStep(n) : uiStepOf(n)).penalty || '';
// 얼마나 센가: "적 체력 +60%". 하트가 차는 인원: "주민 5명부터 하트 회복"(5단계는 차지 않는다: 패널티 줄이 말한다)
export function uiStepHard(n, night) {
  const hp = stepHp(night, n);
  return hp > 1 ? `적 체력 +${Math.round((hp - 1) * 100)}%` : '';
}
export function uiStepHeal(n, night) {
  if (uiAtSea(night)) return uvStepHeal(n);
  const need = healMinFor(NIGHTS[night], n);
  return n > 1 && need ? `주민 ${need}명부터 하트 회복` : '';
}
export function uiStepMob(n, night) {
  if (uiAtSea(night)) {
    const { mob } = uvStep(n);
    return mob ? `<span class="step-mob"><small>새 적</small><i aria-hidden="true">${icon(mob.icon)}</i><b>${uiEsc(mob.name)}</b></span>` : '';
  }
  const kind = uiStepOf(n).mob;
  if (!kind) return '';
  const picture = cdxPicture(kind);
  return `<span class="step-mob"><small>새 몹</small>${picture ? `<img src="${picture}" alt="" draggable="false">` : ''}<b>${uiEsc(MONSTER_NAMES[kind] || kind)}</b></span>`;
}
// v0.33 그 마을에만 있는 것(새 몹이 없는 단계에서 그 자리에 보인다)
export const UI_STAGE_TRAIT = Object.freeze({ shore: UV_TRAIT });
const uiStageTrait = night => (UI_STAGE_TRAIT[night] ? `<span class="step-mob"><small>특징</small><i aria-hidden="true">${icon(UI_STAGE_TRAIT[night].icon)}</i><b>${uiEsc(UI_STAGE_TRAIT[night].name)}</b></span>` : '');
// 이 단계를 깨면 열리는 것: 함께 쓰는 무기 + 보스 능력
export const uiStepPrize = n => EMBER_LIST.filter(item => item.step === n);
export const uiStepWeapons = n => KIT_WEAPONS.filter(item => !item.chars && item.step === n);
const uiWeaponChips = list => list.map(item => `<span class="su-chip gun" data-weapon="${item.id}"><i aria-hidden="true">${uiKitIcon(item)}</i><b>${uiEsc(item.name)}</b></span>`).join('');
// 길판(v0.33): 위는 단계 다섯, 아래는 그 단계에서 지나가는 마을들. 마을을 모두 깨면 다음 단계로 넘어가는 길을 그대로 보여 준다.
// 마을이 하나뿐이면 왼쪽에 마을 이름, 오른쪽에 단계 다섯(v0.27 모양)
// 단계 칸을 누르면 갈 마을: 그 단계에 다음 차례인 마을이 있으면 거기, 아니면 지금 마을, 아직 안 열렸으면 첫 마을
export function uiStepVillage(profile, step, night) {
  const next = roadNext(profile);
  if (next && next.step === step) return next.night;
  return stepUnlocked(profile, night, step) ? night : ROAD[0];
}
// 이미 깬 밤: 누구로 깼는지. 깬 캐릭터는 체크, 아직인 캐릭터는 처음 깰 때 받는 엽전(다른 캐릭터로 다시 갈 까닭)
const UI_HERO_ROW = Object.freeze([['pio', 'pio', '피오'], ['daol', 'weaver', '다올'], ['dodam', 'builder', '도담']]);
function uiStepHeroRow(profile, night, n, char) {
  const done = stepHeroes(profile, night, n);
  const bonus = stepHeroBonus(night, n);
  const label = UI_HERO_ROW.map(([id, , name]) => (done.includes(id) ? `${name} 클리어` : `${name} 첫 클리어 엽전 ${bonus}`)).join(', ');
  const cells = UI_HERO_ROW.map(([id, face]) => {
    const won = done.includes(id);
    return `<span class="sh-cell${won ? ' done' : ''}${id === char ? ' on' : ''}" data-char="${id}"><i class="sh-face">${uiCharFace(face)}</i>${won ? `<i class="sv-mark">${icon('check')}</i>` : `<i class="sh-coin">${uiShardIcon()}</i><b>${uiCount(bonus)}</b>`}</span>`;
  }).join('');
  return `<p class="sp-heroes" id="step-heroes" role="img" aria-label="${uiEsc(label)}"><small>클리어</small>${cells}</p>`;
}
export function uiStepPick(profile, sel) {
  const next = roadNext(profile);
  const many = ROAD.length > 1;
  const now = uiStepOf(Math.max(1, Math.min(stepOpen(profile, ROAD[0]), sel.step || 1)));
  const night = uiStageOpen(profile, sel.night) && stepUnlocked(profile, sel.night, now.n) ? sel.night : ROAD[0];
  const wait = next ? `잠김. ${uiNodeName(next.night, next.step)}를 먼저 클리어하세요` : '잠김';
  const cls = parts => Object.entries(parts).filter(([, on]) => on).map(([name]) => ` ${name}`).join('');
  const nodes = STAGE_STEPS.map(step => {
    const locked = !stepUnlocked(profile, ROAD[0], step.n);
    const done = ROAD.every(id => step.n <= stepCleared(profile, id));
    const on = step.n === now.n;
    const fresh = Boolean(next) && next.step === step.n && (many || step.n > 1);
    return `<button class="step-node s-${step.id}${cls({ on, done, locked, fresh })}" id="step-${step.n}" type="button" data-step="${step.n}" aria-pressed="${on}"${locked ? ' aria-disabled="true"' : ''} aria-label="${uiEsc(`${uiStepName(step.n)}, ${locked ? wait : done ? '클리어' : '도전 가능'}`)}">
        <i class="sn-icon" aria-hidden="true">${icon(locked ? 'lock' : UI_STEP_ICON[step.id])}</i><b class="sn-no" aria-hidden="true">${done ? icon('check') : step.n}</b>
      </button>`;
  }).join('');
  const villages = many ? ROAD.map(id => {
    const locked = !stepUnlocked(profile, id, now.n);
    const done = now.n <= stepCleared(profile, id);
    const on = id === night;
    const fresh = Boolean(next) && next.night === id && next.step === now.n;
    return `<button class="sp-village${cls({ on, done, locked, fresh })}" id="stage-${id}" type="button" data-stage="${id}" aria-pressed="${on}"${locked ? ' aria-disabled="true"' : ''} aria-label="${uiEsc(`${uiNodeName(id, now.n)}, ${locked ? wait : done ? '클리어' : '도전 가능'}`)}">
        <i class="sv-icon" aria-hidden="true">${icon(UI_STAGE_ICON[id] || 'tree')}</i><b>${uiEsc(nightShort(id))}</b>${locked || done ? `<i class="sv-mark" aria-hidden="true">${icon(locked ? 'lock' : 'check')}</i>` : ''}
      </button>`;
  }).join('') : '';
  const open = Math.max(1, stepOpen(profile, ROAD[0]));
  const road = many
    ? `<div class="sp-tabs">${nodes}</div><div class="sp-villages">${villages}</div>`
    : `<div class="sp-row"><span class="sp-stage" id="stage-${ROAD[0]}"><i aria-hidden="true">${icon(UI_STAGE_ICON[ROAD[0]])}</i><b>${uiEsc(nightName(ROAD[0]))}</b></span><div class="sp-track" style="--go:${(open - 1) / (STAGE_STEPS.length - 1)}">${nodes}</div></div>`;
  // 이 밤을 처음 깨면 받는 것: 엽전은 밤마다, 새 무기와 보스 능력은 가장 많이 깬 단계로 열린다
  const first = now.n > stepCleared(profile, night);
  const fresh = first && now.n > stepTop(profile);
  const prize = fresh ? uiStepPrize(now.n) : [];
  const guns = fresh ? uiStepWeapons(now.n) : [];
  const penalty = uiStepPenalty(now.n, night);
  const bonus = first ? stepFirstBonus(night, now.n) : 0;
  return `<section class="step-pick s-${now.id}${many ? ' many' : ''}" id="stage-row" data-night="${night}" role="group" aria-label="단계와 마을">
      <div class="sp-road" id="step-row">${road}</div>
      <p class="sp-line" id="step-line"><b>${uiEsc(uiStepName(now.n))}</b>${uiStepMob(now.n, night) || uiStageTrait(night)}</p>
      ${penalty ? `<p class="sp-penalty" id="step-penalty"><small>패널티</small>${uiEsc(penalty)}</p>` : ''}
      ${bonus || prize.length || guns.length ? `<p class="sp-prize${guns.length > 1 ? ' tight' : ''}" id="step-prize"><small>첫 클리어</small>${bonus ? `<span class="su-chip coin"><i aria-hidden="true">${uiShardIcon()}</i>${uiCount(bonus)}</span>` : ''}${uiWeaponChips(guns)}${prize.length ? `<span class="su-chip"><i aria-hidden="true">${icon(`em-${prize[0].id}`)}</i>보스 능력 ${prize.length}</span>` : ''}</p>` : uiStepHeroRow(profile, night, now.n, sel.char)}
    </section>`;
}
// 결과 화면: 길의 다음 칸이 열렸다(save.applyRun의 stepUp { night, cleared, opened: { night, step } | null, embers, weapons })
export function uiStepUpBlock(stepUp) {
  if (!stepUp) return '';
  const next = stepUp.opened ? uiStepOf(stepUp.opened.step) : null;
  const powers = (stepUp.embers || []).map(id => EMBER_BY_ID[id]).filter(Boolean);
  const title = next ? `${uiNodeName(stepUp.opened.night, next.n)} 해금!` : '모든 밤 클리어!';
  const guns = KIT_WEAPONS.filter(item => (stepUp.weapons || []).includes(item.id));
  const arms = guns.length ? `<p class="su-powers"><small>새 무기</small>${uiWeaponChips(guns)}</p>` : '';
  const chips = powers.length
    ? `<p class="su-powers"><small>새 보스 능력</small>${powers.map(item => `<span class="su-chip" data-ember="${item.id}"><i aria-hidden="true">${icon(`em-${item.id}`)}</i>${uiEsc(item.name)}</span>`).join('')}</p>`
    : '';
  // 새 마을이면 마을 그림 이름, 같은 단계의 다른 마을이면 단계 규칙은 이미 겪었다
  const news = next && next.n > 1 && stepUp.opened.night === ROAD[0];
  return `<section class="step-up s-${next ? next.id : 'moon'}" id="result-step">
      <i class="su-icon" aria-hidden="true">${icon(next ? (news ? UI_STEP_ICON[next.id] : UI_STAGE_ICON[stepUp.opened.night]) : 'star')}</i>
      <div class="su-body">
        <p class="su-title">${uiEsc(title)}</p>
        ${news ? `<p class="su-line"><b>${uiEsc(next.name)}</b> ${uiEsc(next.rule)}</p>` : ''}
        ${news && next.penalty ? `<p class="su-line su-penalty"><small>패널티</small>${uiEsc(next.penalty)}</p>` : ''}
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
