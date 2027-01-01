// v0.27 불씨 능력 고르기 창(설계 docs/design/afterlight-v027-embers.md §4): 판에 두 번 여는 큰 카드 셋.
// 글을 다 읽지 않아도 고를 수 있게 카드마다 능력이 움직이는 작은 그림(render/emberArt.js)을 크게 건다.
// 글은 이름 · 무엇이 일어나나 · 어떻게 쓰면 좋나(core/embers.js)와 종류 이름표(v0.39 세 장의 종류가 늘 다르다).
import { eaDraw } from '../render/emberArt.js';
import { faDraw } from '../render/formArt.js';
import { vcDraw, vcHas } from '../render/voyageCardArt.js';
import { icon } from './icons.js';
import { uvPartHead } from './voyageCopy.js';

const UI_EMBER_ART = 104; // 그림 칸 한 변(CSS px, style.css .em-art와 같게)
// 창 머리: 어느 불씨에서 온 능력인지. from = null(판 시작) | 보스 종류
export const UI_EMBER_HEAD = Object.freeze({
  start: Object.freeze({ title: '능력을 고르세요', sub: '' }),
  kingBurr: Object.freeze({ title: '왕밤송이 처치!', sub: '능력을 하나 고르세요' }),
  queenSpider: Object.freeze({ title: '왕거미 처치!', sub: '능력을 하나 고르세요' }),
});
const UI_EMBER_FROM = Object.freeze({ kingBurr: Object.freeze({ name: '왕밤송이', icon: 'burr' }), queenSpider: Object.freeze({ name: '왕거미', icon: 'queenSpider' }) });
export const UI_EMBER_SLOTS = 2; // 1막과 2막 보스를 잡은 뒤 한 번씩(v0.28부터 첫 창은 카드 고르기다)

const uiEmEsc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
export const uiEmberIcon = id => icon(`em-${id}`);

// card = 카드 계약 그대로 { id: 'ember:trail', icon: 'trail', name, line, desc, from }
function uiEmberCard(card, index) {
  const from = UI_EMBER_FROM[card.from];
  const label = `${index + 1}번, ${card.tag ? `${card.tag}, ` : ''}${from ? `${from.name} 능력, ` : ''}${card.name}. ${card.line}. ${card.desc || ''}`;
  return `<button class="ember-card${from ? ' from-boss' : ''}" type="button" style="--i:${index}" data-card="${uiEmEsc(card.id)}" data-cat="ember" aria-label="${uiEmEsc(label)}">
      <canvas class="em-art" data-ember="${uiEmEsc(card.icon)}" aria-hidden="true"></canvas>
      <span class="em-body" aria-hidden="true">
        ${card.tag || from ? `<span class="em-top">${card.tag ? `<em class="em-kind" data-kind="${uiEmEsc(card.tag)}">${uiEmEsc(card.tag)}</em>` : ''}${from ? `<span class="em-from"><i>${icon(from.icon)}</i>${from.name} 능력</span>` : ''}</span>` : ''}
        <b class="em-name">${uiEmEsc(card.name)}</b>
        <span class="em-line">${uiEmEsc(card.line)}</span>
        ${card.desc ? `<span class="em-tip">${uiEmEsc(card.desc)}</span>` : ''}
      </span>
      <kbd class="lc-key" aria-hidden="true">${index + 1}</kbd>
    </button>`;
}
// opts = { from, n(몇 번째 창 1~2), reroll(단추 마크업), turtle(갯마을이면 { stage, name, parts }: 능력 대신 거북의 장비를 고른다) }
export function uiEmberMarkup(offer, opts = {}) {
  const { turtle = null } = opts;
  const head = turtle ? uvPartHead(opts.from, turtle.name) : UI_EMBER_HEAD[opts.from] || UI_EMBER_HEAD.start;
  const n = Math.max(1, Math.min(UI_EMBER_SLOTS, opts.n || 1));
  const pips = turtle ? '' : `<span class="em-pips" aria-label="${UI_EMBER_SLOTS}번 가운데 ${n}번째">${Array.from({ length: UI_EMBER_SLOTS }, (_, i) => `<i class="${i < n ? 'on' : ''}">${icon('ember')}</i>`).join('')}</span>`;
  return `<div class="cards-head ember-head"><p class="cards-title ember-title"><span class="em-title gx hot" data-t="${head.title}">${head.title}</span>${head.sub ? `<span class="cards-sub">${head.sub}</span>` : ''}</p>${pips}${opts.reroll || ''}</div>
    <div class="card-list ember-list count-${offer.length}">${offer.map(uiEmberCard).join('')}</div>`;
}

// 카드 그림을 돌린다(불씨 능력 data-ember · 진화 갈래 data-art). 돌려주는 함수를 부르면 멈춘다(창이 닫힐 때). still이면 한 장만 그리고 끝
// turtle = 갯마을의 돌거북 { stage, parts }: 장비 그림은 지금 거북에 달아 보인다
export function uiEmberPlay(host, char = 'pio', still = false, turtle = null) {
  const list = [...host.querySelectorAll('canvas.em-art')];
  const ratio = Math.min(2, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1);
  let frame = 0;
  let start = null;
  let last = -1;
  let first = 0; // 장비 카드의 첫 장은 거북을 새로 굽는다: 한 프레임에 하나씩만
  const paint = t => {
    first += 1;
    for (let i = 0; i < list.length; i++) {
      const canvas = list[i];
      if (turtle && t !== null && i >= first) continue;
      const size = Math.round((canvas.clientWidth || UI_EMBER_ART) * ratio);
      if (!size) continue;
      if (canvas.width !== size) canvas.width = canvas.height = size;
      const g = canvas.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      if (canvas.dataset.art) faDraw(g, canvas.dataset.art, size, t, char);
      else if (vcHas(canvas.dataset.ember)) vcDraw(g, canvas.dataset.ember, size, t, { stage: turtle ? turtle.stage : 2, parts: turtle ? turtle.parts : [], char });
      else eaDraw(g, canvas.dataset.ember, size, t, char);
    }
  };
  if (still) {
    paint(null);
    return () => {};
  }
  const loop = now => {
    if (!host.isConnected) return;
    if (start === null) start = now;
    // 초당 30장이면 충분하다(판은 뒤에서 느리게 계속 그려지고 있다)
    if (now - last >= 30) {
      last = now;
      paint((now - start) / 1000);
    }
    frame = requestAnimationFrame(loop);
  };
  paint(0);
  frame = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(frame);
}
