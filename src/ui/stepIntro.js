// v0.32 단계 소개 화면: 단계가 바뀌면 출동 앞에 이름 · 새 몹 · 패널티 · 난이도를 크게 보여 준다(오너 테스트 #11
// "1단계 2단계 차이를 못느끼겠어" · "패널티 그리고 컨셉등 단계마다 적용되어야"). 보여 주는 동안 렌더러가 그 단계의 땅을 칠한다(main.js withIntro).
import { MONSTER_NAMES, nightName } from '../save.js';
import { cdxPicture } from '../render/codexArt.js';
import { uiEsc } from './bag.js';
import { icon } from './icons.js';
import { uiMeetArt, uiMeetCard } from './meetCards.js';
import { UI_STAGE_ICON, UI_STEP_ICON, uiNodeName, uiStepHard, uiStepHeal, uiStepOf, uiStepPenalty, uiStepRule } from './meta.js';

// v0.33 새 마을에 처음 가는 1단계: 마을 이름을 크게 쓰고, 그 마을에만 있는 규칙 하나를 도감과 같은 글로 보여 준다
const UI_PLACE_RULE = Object.freeze({ shore: 'tide' });

export function uiStepIntroHtml(night, n) {
  const step = uiStepOf(n);
  const place = n === 1 ? uiMeetCard(UI_PLACE_RULE[night]) : null;
  if (place) {
    const plain = text => uiEsc(String(text).replace(/\.$/, ''));
    return `<div class="si-body s-${step.id}">
      <i class="si-icon" aria-hidden="true">${icon(UI_STAGE_ICON[night])}</i>
      <p class="si-no">${step.n}단계</p>
      <h2 class="si-name">${uiEsc(nightName(night))}</h2>
      <div class="si-card"><i class="si-pic" aria-hidden="true">${uiMeetArt(place)}</i><p><small>${uiEsc(place.name)}</small><b>${plain(place.what)}</b><span>${plain(place.how)}</span></p></div>
      <div class="si-bar" aria-hidden="true"><i></i></div>
    </div>`;
  }
  const mob = step.mob ? cdxPicture(step.mob) : '';
  const rule = mob
    ? `<div class="si-card mob"><img src="${mob}" alt="" draggable="false"><p><small>새 몹</small><b>${uiEsc(MONSTER_NAMES[step.mob] || step.mob)}</b><span>${uiEsc(uiStepRule(n))}</span></p></div>`
    : uiStepRule(n) ? `<div class="si-card"><p><small>보스</small><b>${uiEsc(uiStepRule(n))}</b></p></div>` : '';
  const penalty = uiStepPenalty(n) ? `<div class="si-card bad"><p><small>패널티</small><b>${uiEsc(uiStepPenalty(n))}</b></p></div>` : '';
  const hard = [uiStepHard(n, night), uiStepHeal(n, night)].filter(Boolean);
  return `<div class="si-body s-${step.id}">
      <i class="si-icon" aria-hidden="true">${icon(UI_STEP_ICON[step.id])}</i>
      <p class="si-no">${uiEsc(uiNodeName(night, step.n))}</p>
      <h2 class="si-name">${uiEsc(step.name)}</h2>
      ${rule}${penalty}
      ${hard.length ? `<p class="si-hard">${hard.map(text => `<span>${uiEsc(text)}</span>`).join('')}</p>` : ''}
      <div class="si-bar" aria-hidden="true"><i></i></div>
    </div>`;
}
