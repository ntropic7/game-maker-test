// v0.32 단계 소개 화면: 단계가 바뀌면 출동 앞에 이름 · 새 몹 · 페널티 · 난이도를 크게 보여 준다(오너 테스트 #11
// "1단계 2단계 차이를 못느끼겠어" · "패널티 그리고 컨셉등 단계마다 적용되어야"). 보여 주는 동안 렌더러가 그 단계의 땅을 칠한다(main.js withIntro).
import { MONSTER_NAMES, nightName } from '../save.js';
import { cdxPicture } from '../render/codexArt.js';
import { vqRain } from '../render/voyageBits.js';
import { uiEsc } from './bag.js';
import { icon } from './icons.js';
import { uiStepHard, uiStepHeal, uiStepMobId, uiStepOf, uiStepPenalty, uiStepRule } from './meta.js';
import { UV_PLACE } from './voyageCopy.js';

// v0.33 새 마을에 처음 가는 1단계: 마을 이름을 크게 쓰고, 그 마을에서 하는 일을 한 장으로 보여 준다
const UI_PLACE = Object.freeze({ shore: UV_PLACE });

// v0.39 오너 테스트 #15 "몰랐는데 내가 2단계더라?" → 숫자를 화면에서 가장 크게 쓰고, 그 밤의 하늘(비 · 떨어지는 별 · 어둠 · 붉은 달)을 뒤에 깐다
let uiRainUrl = ''; // 판에 내리는 것과 같은 빗줄기 한 장
function uiStepSky(id) {
  if (id === 'wind' && !uiRainUrl) uiRainUrl = vqRain().toDataURL();
  const rain = ` style="background-image:url(${uiRainUrl})"`;
  return `<div class="si-sky" aria-hidden="true">${id === 'star' ? [1, 2, 3, 4, 5].map(i => `<i class="sk-star" style="--i:${i}"></i>`).join('') : id === 'moon' ? '<i class="sk-moon"></i>' : id === 'wind' ? `<i class="sk-rain"${rain}></i><i class="sk-rain far"${rain}></i><i class="sk-bolt"></i>` : id === 'dim' ? '<i class="sk-lamp"></i>' : ''}</div>`;
}
export function uiStepIntroHtml(night, n) {
  const step = uiStepOf(n);
  const place = n === 1 ? UI_PLACE[night] : null;
  const big = `<p class="si-no">${uiEsc(nightName(night))}</p><h2 class="si-big"><b>${step.n}</b>단계</h2>`;
  if (place) {
    return `${uiStepSky(step.id)}<div class="si-body s-${step.id}">
      ${big}
      <p class="si-name">${uiEsc(step.name)}</p>
      <div class="si-card"><i class="si-pic" aria-hidden="true">${icon(place.icon)}</i><p><small>${uiEsc(place.name)}</small><b>${uiEsc(place.what)}</b><span>${uiEsc(place.how)}</span></p></div>
      <div class="si-bar" aria-hidden="true"><i></i></div>
    </div>`;
  }
  const mobId = uiStepMobId(n, night);
  const mob = mobId ? cdxPicture(mobId) : '';
  const rule = mob
    ? `<div class="si-card mob"><img src="${mob}" alt="" draggable="false"><p><small>새 몬스터</small><b>${uiEsc(MONSTER_NAMES[mobId] || mobId)}</b><span>${uiEsc(uiStepRule(n, night))}</span></p></div>`
    : uiStepRule(n, night) ? `<div class="si-card"><p>${step.id === 'moon' ? '<small>보스</small>' : ''}<b>${uiEsc(uiStepRule(n, night))}</b></p></div>` : '';
  const penalty = uiStepPenalty(n, night) ? `<div class="si-card bad"><p><small>페널티</small><b>${uiEsc(uiStepPenalty(n, night))}</b></p></div>` : '';
  const hard = [uiStepHard(n), uiStepHeal(n, night)].filter(Boolean);
  return `${uiStepSky(step.id)}<div class="si-body s-${step.id}">
      ${big}
      <p class="si-name">${uiEsc(step.name)}</p>
      ${rule}${penalty}
      ${hard.length ? `<p class="si-hard">${hard.map(text => `<span>${uiEsc(text)}</span>`).join('')}</p>` : ''}
      <div class="si-bar" aria-hidden="true"><i></i></div>
    </div>`;
}
