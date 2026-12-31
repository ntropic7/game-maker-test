// 고르기 창(첫 무기 · 레벨 업 · 금빛 등불 · 진화): 가로로 넓은 카드 셋을 아래쪽에 쌓는다.
// v0.28에는 작은 카드 셋을 나란히 놓았는데 오너가 "카드크기는 이전이 좋다, 카드의 종류가 표기되면 좋겠다"고 했다(테스트 #9).
// 왼쪽은 그림(무기 · 속성은 움직인다), 오른쪽은 종류 + 단계 / 이름 / 하는 일 한두 줄. 종류는 이미 가진 것에도 빠짐없이 적는다.
// 카드 모양은 core/kitDraft.js { kit, id, cat, name, icon, level, was, max, isNew, line, el, plus, fuse, pair, kind }.
import { KIT_AWAKE, KIT_ELEMENT_BY_ID, KIT_WEAPON_BY_ID, KIT_WEAPON_MAX } from '../core/kit.js';
import { kaDraw, kaHas, kaStart } from '../render/kitArt.js';
import { kiCanvas, kiImg, kiName } from '../render/kitIcon.js';
import { uiArrow, uiEsc, uiGx, uiIsLegend, uiItemIcon } from './bag.js';
import { faceSvg } from './icons.js';

// 칠한 아이콘(없으면 옛 선 그림). look = 대장간에서 벼린 모습(0 그대로 · 1 은빛 · 2 흑금)
export function uiKitIcon(item, el = null, look = 0) {
  const name = kiName(item.icon) || kiName(item.id);
  return name ? kiImg(name, el, look) : uiItemIcon(item, item.cat);
}
// 화살표는 글꼴에 없어 그림으로 바꾼다
export const uiKitText = text => uiEsc(text).split('→').map(part => part.trim()).join(uiArrow());

// 단계 점: 얻으면 켜지는 점은 .new
export function uiKitPips(level, was, max) {
  if (!(max > 1) || max > 6) return '';
  return `<span class="kc-pips">${Array.from({ length: max }, (_, i) => `<i class="${i < was ? 'on' : i < level ? 'on new' : ''}"></i>`).join('')}</span>`;
}

// v0.36 진화한 무기의 단계: 각성(세 번)까지는 점 셋, 그 순간에는 금빛 이름표, 그 뒤로는 +n
export const UI_KIT_AWAKE = '<em class="kc-awake">각성</em>';
const uiKitRise = card => (card.awake ? UI_KIT_AWAKE : card.plus > KIT_AWAKE.at ? `<span class="kc-plus">+${card.plus}</span>`
  : `${uiKitPips(card.plus, card.was - KIT_WEAPON_MAX, KIT_AWAKE.at)}<span class="kc-lv">각성까지 ${KIT_AWAKE.at - card.plus}번</span>`);

const UI_KIT_CAT = { weapon: '무기', element: '속성', gear: '장비', lighthouse: '등대', caravan: '주민', instant: '소모품', evolution: '진화' };
const uiKitGift = card => card.kind === 'gift' || card.kind === 'goldGift';
const uiKitTag = card => {
  if (uiKitGift(card)) return '선물';
  const cat = UI_KIT_CAT[card.cat] || '';
  return uiIsLegend(card) ? `전설 ${cat}` : card.own ? `전용 ${cat}` : cat; // 전용 = 이 캐릭터만 쓰는 무기
};
const UI_KIT_TONE = { weapon: 'w', element: 'e', gear: 'g', lighthouse: 'l', caravan: 'c', instant: 'i', evolution: 'f' };
const uiKitTone = card => (uiKitGift(card) ? 'f' : UI_KIT_TONE[card.cat] || 'w');
const uiHexRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ');

function uiKitCard(card, index) {
  const fuse = card.kind === 'fuse';
  const legend = uiIsLegend(card);
  const art = fuse ? card.pair.weapon : card.cat === 'element' ? `el-${card.id}` : card.id;
  const demo = kaHas(art);
  const el = fuse ? card.el : card.cat === 'weapon' ? card.el || null : null;
  const pic = demo
    ? `<canvas class="kc-art" data-art="${uiEsc(art)}"${el ? ` data-el="${uiEsc(el)}"` : ''}></canvas>`
    : `<span class="kc-icon">${uiKitIcon(card, el)}</span>${card.from ? `<span class="kc-face">${faceSvg(card.from)}</span>` : ''}`;
  const tag = uiKitTag(card);
  const steps = !fuse && card.kind !== 'instant' && card.kind !== 'goldGift';
  const level = card.plus ? uiKitRise(card) : steps && (!card.isNew || card.level > 1) ? `${uiKitPips(card.level, card.was || 0, card.max)}<span class="kc-lv">${card.level}단계</span>` : '';
  const fresh = steps && card.isNew && !card.start ? '<em class="kc-new">NEW</em>' : '';
  const parts = fuse
    ? `<span class="kc-sum">${kiImg(KIT_WEAPON_BY_ID[card.pair.weapon].icon)}<i class="kc-op">+</i>${kiImg(KIT_ELEMENT_BY_ID[card.el].icon)}</span>${card.gain ? `<span class="kc-gain">${uiKitText(card.gain)}</span>` : ''}`
    : '';
  const lines = String(card.line || '').split(' · ').filter(Boolean); // 진화 카드: 새 모습이 하는 일 · 속성이 하는 일
  const into = card.into ? `<span class="kc-into${card.fuse ? ' ready' : ''}">${uiArrow()}${kiImg(KIT_WEAPON_BY_ID[card.into.weapon].icon, card.into.el)}<b>${uiEsc(card.into.name)}</b></span>` : '';
  const label = [`${index + 1}번`, tag, card.name, fresh ? '새로 얻음' : '', card.awake ? '각성' : card.plus ? `진화 후 ${card.plus}단계` : level ? `${card.level}단계` : '', card.line, card.gain, card.into ? `진화하면 ${card.into.name}` : '', card.fuse ? '진화 가능' : ''].filter(Boolean).join(', ');
  const color = card.el ? KIT_ELEMENT_BY_ID[card.el].color : null;
  const cls = ['kc-card', `kc-${uiKitTone(card)}`, demo ? 'demo' : '', card.isNew ? 'new' : '', card.gold && !fuse ? 'gold' : '', card.awake ? 'awake' : '', legend ? 'legend' : '', card.fuse ? 'ready' : '', fuse ? 'fuse' : '', card.own ? 'own' : ''].filter(Boolean).join(' ');
  return `<button class="${cls}" type="button" data-card="${uiEsc(card.id)}" data-cat="${uiEsc(card.cat)}" style="--i:${index}${color ? `;--ke:${uiHexRgb(color)}` : ''}" aria-label="${uiEsc(label)}">
      <span class="kc-pic" aria-hidden="true">${pic}</span>
      <span class="kc-body" aria-hidden="true"><span class="kc-top"><em class="kc-tag">${tag}</em>${parts}${fresh}${level}</span>
        <span class="kc-row"><b class="kc-name">${uiEsc(card.name)}</b>${into}</span><span class="kc-lines">${lines.map(line => `<span>${uiKitText(line)}</span>`).join('')}</span></span>
      <kbd class="kc-key" aria-hidden="true">${index + 1}</kbd>
    </button>`;
}

// 어떤 창인가: start · fuse · gold · level
export function uiKitWindow(offer) {
  if (!offer.some(card => card && card.kit)) return null;
  if (offer.some(card => card.kind === 'fuse')) return 'fuse';
  if (offer.some(card => card.start)) return 'start';
  return offer.some(card => card.gold) ? 'gold' : 'level';
}
const UI_KIT_TITLE = { start: '무기를 고르세요', fuse: '무기 진화', gold: '황금 카드', level: '레벨 업' };
// evo = kitHud().evo { used, max }: 한 판에 진화할 수 있는 수가 정해져 있으면 몇 번째를 고르는 중인지 제목 옆에 적는다
export function uiKitMarkup(offer, { mode, level = 0, order = '', reroll = '', later = false, evo = null }) {
  const title = mode === 'level' && level ? `레벨 ${level}` : UI_KIT_TITLE[mode];
  if (mode === 'fuse' && evo && evo.max) order += `<small class="kc-count" aria-label="${uiEsc(`이번 판 진화 ${evo.max}번 가운데 ${evo.used + 1}번째`)}">${evo.used + 1}/${evo.max}</small>`;
  return `<div class="cards-head kc-head${reroll ? ' side' : ''}"><p class="kc-title">${uiGx(title)}${order}</p>${reroll}${later ? '<button class="kc-later" id="kc-later" type="button">나중에</button>' : ''}</div>
    <div class="kc-list count-${offer.length}">${offer.map(uiKitCard).join('')}</div>`;
}
export const uiKitAria = mode => (mode === 'start' ? '무기 고르기' : mode === 'fuse' ? '진화 고르기' : mode === 'gold' ? '황금 카드 고르기' : '레벨 업 카드 고르기');

// 카드 속 그림을 움직인다. 멈추는 함수를 돌려준다. 동작 줄이기면 한 장만 그린다
export function uiKitPlay(root, char, reduced) {
  const list = [...root.querySelectorAll('canvas.kc-art')].map(canvas => {
    const side = Math.max(60, canvas.clientWidth || 110);
    const px = Math.round(side * Math.min(2, window.devicePixelRatio || 1));
    canvas.width = px;
    canvas.height = px;
    return { g: canvas.getContext('2d'), px, id: canvas.dataset.art, el: canvas.dataset.el || null, off: kaStart(canvas.dataset.art, canvas.dataset.el || null) };
  });
  if (!list.length) return null;
  const paint = t => list.forEach(item => kaDraw(item.g, item.id, item.px, t === null ? null : t + item.off, char, item.el));
  if (reduced) {
    paint(null);
    return null;
  }
  let raf = 0;
  let last = 0;
  let start = 0;
  const step = now => {
    raf = requestAnimationFrame(step);
    if (!start) start = now;
    if (now - last < 30) return; // 초당 약 30장이면 충분하다
    last = now;
    paint((now - start) / 1000);
  };
  paint(0);
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}

// 진화 준비 안내(HUD): 무기 아이콘에 속성 빛을 둘러 작은 캔버스 한 장
export function uiFuseBadge(weapon, el) {
  const canvas = kiCanvas(KIT_WEAPON_BY_ID[weapon].icon, el, 96);
  return canvas ? `<img class="kit-ic" src="${canvas.toDataURL('image/png')}" alt="">` : '';
}
