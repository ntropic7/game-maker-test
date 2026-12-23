// v0.27 진화 갈래를 고르는 창(설계 docs/design/afterlight-v027-embers.md §6): 같은 무기의 두 진화를 나란히 세운다.
// 카드 위쪽 절반은 그 진화가 싸우는 모습(render/formArt.js)이다. 글을 읽기 전에 그림으로 고를 수 있어야 한다.
// 글은 셋뿐: 이름 · 한 줄 · 무엇이 달라지나(core/items.js EVOLUTIONS · EVOLUTIONS_B).
import { icon } from './icons.js';

// 창과 카드 테두리의 빛: 무기마다 하나(빨강은 적의 공격이라 쓰지 않는다)
const UI_FORM_TINT = Object.freeze({
  split: '255, 212, 90', firefly: '110, 236, 255', orbit: '255, 180, 84', meteor: '190, 176, 255',
  silk: '210, 164, 255', blaze: '255, 160, 84', iceField: '160, 220, 255', zapField: '255, 226, 122',
  turret: '255, 176, 96', mine: '255, 186, 104', totem: '255, 196, 110', scarecrow: '150, 206, 255',
});
const uiFmEsc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

// card = 카드 계약 그대로 { id: 'form:split:a', kind: 'form', form, name, line, desc, evo: { weapon } }
function uiFormCard(card, index) {
  const weapon = card.evo ? card.evo.weapon : '';
  const label = `${index + 1}번, ${card.name}. ${card.line}. ${card.desc || ''}`;
  return `<button class="form-card" type="button" style="--i:${index}" data-card="${uiFmEsc(card.id)}" data-cat="evolution" data-form="${uiFmEsc(card.form)}" aria-label="${uiFmEsc(label)}">
      <canvas class="em-art fm-art" data-art="${uiFmEsc(`${weapon}:${card.form}`)}" aria-hidden="true"></canvas>
      <span class="fm-body" aria-hidden="true">
        <b class="fm-name">${uiFmEsc(card.name)}</b>
        <span class="fm-line">${uiFmEsc(card.line)}</span>
        ${card.desc ? `<span class="fm-tip">${uiFmEsc(card.desc)}</span>` : ''}
      </span>
      <kbd class="lc-key" aria-hidden="true">${index + 1}</kbd>
    </button>`;
}
// 창 머리 글: 어느 무기인지는 코어가 note("빛탄 진화")로 넘긴다
export const uiFormTitle = offer => (offer[0] && offer[0].note) || '진화';
export function uiFormMarkup(offer) {
  const weapon = offer[0] && offer[0].evo ? offer[0].evo.weapon : '';
  return `<div class="form-box" style="--fm: ${UI_FORM_TINT[weapon] || '255, 212, 90'}">
      <div class="cards-head form-head"><p class="cards-title form-title"><i aria-hidden="true">${icon(weapon) || ''}</i><span class="em-title">${uiFmEsc(uiFormTitle(offer))}</span><span class="cards-sub">하나를 고르세요</span></p></div>
      <div class="card-list form-list">${offer.map(uiFormCard).join('')}</div>
    </div>`;
}
