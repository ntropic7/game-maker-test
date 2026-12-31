// v0.32 단계 소개 화면: 단계가 바뀌면 출동 앞에 이름 · 새 몹 · 페널티 · 난이도를 크게 보여 준다(오너 테스트 #11
// "1단계 2단계 차이를 못느끼겠어" · "패널티 그리고 컨셉등 단계마다 적용되어야"). 보여 주는 동안 렌더러가 그 단계의 땅을 칠한다(main.js withIntro).
import { NIGHTS } from '../core/config.js';
import { MONSTER_NAMES, nightName } from '../save.js';
import { cdxPicture } from '../render/codexArt.js';
import { uiEsc } from './bag.js';
import { icon } from './icons.js';
import { UI_STAGE_ICON, UI_STEP_ICON, uiNodeName, uiStepHard, uiStepHeal, uiStepOf, uiStepPenalty, uiStepRule } from './meta.js';
import { UV_PLACE } from './voyageCopy.js';

// v0.33 새 마을에 처음 가는 1단계: 마을 이름을 크게 쓰고, 그 마을에서 하는 일을 한 장으로 보여 준다
const UI_PLACE = Object.freeze({ shore: UV_PLACE });

export function uiStepIntroHtml(night, n) {
  const step = uiStepOf(n);
  const place = n === 1 ? UI_PLACE[night] : null;
  if (place) {
    return `<div class="si-body s-${step.id}">
      <i class="si-icon" aria-hidden="true">${icon(UI_STAGE_ICON[night])}</i>
      <p class="si-no">${step.n}단계</p>
      <h2 class="si-name">${uiEsc(nightName(night))}</h2>
      <div class="si-card"><i class="si-pic" aria-hidden="true">${icon(place.icon)}</i><p><small>${uiEsc(place.name)}</small><b>${uiEsc(place.what)}</b><span>${uiEsc(place.how)}</span></p></div>
      <div class="si-bar" aria-hidden="true"><i></i></div>
    </div>`;
  }
  const sea = Boolean(NIGHTS[night] && NIGHTS[night].voyage); // 바다에는 단계마다 늘어나는 땅의 몹이 없다: 4단계의 유령선만
  const mobId = sea ? (step.id === 'dim' ? 'ghostShip' : '') : step.mob;
  const mob = mobId ? cdxPicture(mobId) : '';
  const rule = mob
    ? `<div class="si-card mob"><img src="${mob}" alt="" draggable="false"><p><small>새 몬스터</small><b>${uiEsc(MONSTER_NAMES[mobId] || mobId)}</b><span>${uiEsc(uiStepRule(n, night))}</span></p></div>`
    : uiStepRule(n, night) ? `<div class="si-card"><p>${step.id === 'moon' ? '<small>보스</small>' : ''}<b>${uiEsc(uiStepRule(n, night))}</b></p></div>` : '';
  const penalty = uiStepPenalty(n, night) ? `<div class="si-card bad"><p><small>페널티</small><b>${uiEsc(uiStepPenalty(n, night))}</b></p></div>` : '';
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
