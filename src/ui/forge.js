// v0.36 대장간(오너 테스트 #13): 진화 횟수 · 무기 사기 · 무기 강화 화면.
//   "진화개수정해놓고 돈으로 진화제한해제 비싸게파는게낫겠고" → 맨 위 진화 횟수 칸
//   "무기언락자체도 돈으로 하는게 좋지않을까?"               → 파는 무기 칸에 값
//   "무기자체에대한 성능 외형 이펙트등도 무기강화 등을 통해"   → 무기를 누르면 큰 창: 움직이는 그림 · 별마다 바뀌는 것 · 은빛 · 흑금 모습
// 여기는 그리기만 한다. 누르는 일은 village.js, 규칙은 growth.js, 글은 core/growthCopy.js(forge · evo).
import { META } from '../core/config.js';
import { GROWTH_COPY } from '../core/growthCopy.js';
import { FORGE_PLAIN, forgeLook, ITEM_BY_ID } from '../core/items.js';
import { KIT_ELEMENTS, KIT_EVOLVED, KIT_WEAPON_BY_ID, fusedName } from '../core/kit.js';
import { evoState, forgeWeapons } from '../growth.js';
import { arWithLook } from '../render/armoryArt.js';
import { kaDraw, kaHas, kaStart } from '../render/kitArt.js';
import { kiImg, kiName } from '../render/kitIcon.js';
import { uiArrow, uiCount, uiEsc, uiFill, uiSentences, uiShardIcon } from './bag.js';
import { icon } from './icons.js';

const UI_F_CHARS = ['pio', 'daol', 'dodam'];
// 묶음: 모두(함께 쓰는 무기) · 피오 · 다올 · 도담(기본 무기 · 전용 무기 · 전설). ★는 무기마다 하나라 캐릭터가 함께 쓴다
export const UI_FORGE_GROUPS = ['common', ...UI_F_CHARS];
export const UI_FORGE_STARS = 5;
export const uiForgeOwner = group => (UI_F_CHARS.includes(group) ? group : 'pio');
export function uiForgeEntries(profile, group) {
  let list = [];
  try { list = forgeWeapons(profile, uiForgeOwner(group)); } catch { list = []; }
  return list.filter(entry => (group === 'common' ? entry.group === 'shared' : entry.group !== 'shared'));
}
// 묶음마다 지금 살 수 있는 것(사기 · 강화)의 수
export const uiForgeBuys = (profile, group) => uiForgeEntries(profile, group).filter(entry => entry.canBuy || entry.canForge).length;

export const uiForgeName = id => (KIT_WEAPON_BY_ID[id] && KIT_WEAPON_BY_ID[id].name) || (ITEM_BY_ID[id] && ITEM_BY_ID[id].name) || (GROWTH_COPY.legends[id] && GROWTH_COPY.legends[id].name) || id;
const uiForgeWhat = id => (KIT_WEAPON_BY_ID[id] && KIT_WEAPON_BY_ID[id].what) || (ITEM_BY_ID[id] && ITEM_BY_ID[id].desc) || '';
// 무기 그림(look = 별이 정한 모습)
const uiForgeIcon = (id, look = 0, el = null) => { const def = KIT_WEAPON_BY_ID[id] || ITEM_BY_ID[id]; const name = def && (kiName(def.icon) || kiName(id)); return name ? kiImg(name, el, look) : icon('star'); };
const uiForgeCoin = n => `<span class="fu-price" aria-hidden="true"><i>${uiShardIcon()}</i><b>${uiCount(n)}</b></span>`;
const uiForgeShards = profile => (profile && profile.meta && Number(profile.meta.shards)) || 0;
const uiForgeMoney = n => `${GROWTH_COPY.currency.name} ${n}${GROWTH_COPY.currency.unit}`;
// 별 다섯 칸(채운 별은 금빛, 방금 올린 별은 튀어 오른다). 글꼴에 ★가 없어 별 아이콘으로 그린다
export const uiStarRow = (star, fresh = 0, cls = 'fg-stars') => `<span class="${cls} stars" aria-hidden="true">${Array.from({ length: UI_FORGE_STARS }, (_, i) => `<i class="st${i < star ? ' on' : ''}${fresh && i === fresh - 1 ? ' new' : ''}">${icon('star')}</i>`).join('')}</span>`;

// ── 별마다 바뀌는 것 다섯 줄 ── 값은 META.forge에서 읽는다(값이 바뀌면 글도 따라간다)
export function uiForgeStarLines(id) {
  const spec = META.forge;
  const F = GROWTH_COPY.forge;
  const pct = value => Math.round(Math.abs(value) * 100);
  const hit = uiFill(F.stars.hit, { n: pct(spec.hit - 1) });
  const more = FORGE_PLAIN.includes(id) ? hit : F.more[id] || hit;
  return [
    hit,
    uiFill(F.stars.size, { n: pct(spec.size - 1) }),
    more,
    uiFill(F.stars.pace, { n: pct(1 / spec.pace - 1) }),
    uiFill(F.stars.finish, { n: spec.finish.every, weapon: F.drop[id] || uiForgeName(id) }),
  ];
}

// ── 진화 횟수 칸(대장간 맨 위) ── 마지막 칸은 제한 없음(∞)
export function uiEvoCard(profile, pending = null) {
  const E = GROWTH_COPY.evo;
  const evo = evoState(profile);
  const top = evo.cost == null;
  const ask = pending === 'evo';
  const count = n => (n == null ? E.free : uiFill(E.now, { n }));
  const steps = [META.evo.base, ...META.evo.costs.map((_, i) => (i === META.evo.costs.length - 1 ? null : META.evo.base + i + 1))];
  const at = steps.indexOf(evo.max);
  const pips = steps.map((n, i) => `<i class="${i <= at ? 'on' : ''}">${n == null ? icon('infinity') : n}</i>`).join('');
  const next = evo.next == null ? E.nextFree : uiFill(E.next, { n: evo.next });
  const button = top ? '' : `<button class="fw-btn ${evo.canBuy ? 'can' : 'short'}${ask ? ' ask' : ''}" id="evo-buy" type="button" data-evo="1" aria-label="${uiEsc(uiSentences([E.name, next, uiForgeMoney(evo.cost), evo.canBuy ? '' : GROWTH_COPY.shop.short, ask ? GROWTH_COPY.forge.ask : '']))}"><em aria-hidden="true">${uiEsc(ask ? GROWTH_COPY.forge.ask : next)}</em>${uiForgeCoin(evo.cost)}</button>`;
  return `<section class="fe-card${top ? ' top' : ''}" id="evo-card" aria-label="${uiEsc(`${E.name} ${count(evo.max)}`)}">
      <span class="fe-ic" aria-hidden="true">${kiImg('swatter', 'thunder')}</span>
      <span class="fe-body"><b class="fe-name">${uiEsc(E.name)}</b><span class="fe-now">${uiEsc(count(evo.max))}</span><span class="fe-pips" aria-hidden="true">${pips}</span></span>
      ${button}
    </section>`;
}

// ── 무기 칸 하나 ── 칸 전체가 단추(누르면 큰 창). 가진 무기는 별, 파는 무기는 값
function uiForgeTile(entry, fresh, coach) {
  const F = GROWTH_COPY.forge;
  const { id, state, legend } = entry;
  const secret = state === 'unknown';
  const name = secret ? GROWTH_COPY.ui.secret : uiForgeName(id);
  const star = Math.max(0, Math.floor(Number(entry.star) || 0));
  const ready = entry.canBuy || entry.canForge;
  const label = uiSentences([name, state === 'open' ? `별 ${star}개` : secret ? F.where.legend : `${F.unseal} ${uiForgeMoney(entry.cost)}`, state === 'open' && entry.canForge ? `${F.up} ${uiForgeMoney(entry.forgeCost)}` : '', state === 'sale' && !entry.canBuy ? GROWTH_COPY.shop.short : '']);
  const foot = state === 'open' ? uiStarRow(star, fresh === id ? star : 0)
    : secret ? `<span class="fw-lock">${uiEsc(F.where.legend)}</span>`
      : `<span class="fw-price${entry.canBuy ? '' : ' short'}">${uiForgeCoin(entry.cost)}</span>`; // 반값은 딱지로 알린다(깎기 전 값은 큰 창에)
  return `<li class="fw-item ${state}${legend ? ' legend' : ''}${ready ? ' ready' : ''}${coach === `fw-open-${id}` ? ' coached' : ''}" id="forge-${id}" data-weapon="${id}" data-state="${state}">
      <button class="fw-card" id="fw-open-${id}" type="button" ${secret ? 'aria-disabled="true"' : `data-look-weapon="${id}"`} aria-label="${uiEsc(label)}">
        <span class="fw-ic look-${state === 'open' ? forgeLook(star) : 0}" aria-hidden="true">${uiForgeIcon(id, state === 'open' ? forgeLook(star) : 0)}</span>
        ${entry.full ? `<em class="fw-half" aria-hidden="true">${uiEsc(F.half)}</em>` : legend ? `<em class="fw-half legend" aria-hidden="true">${uiEsc(F.legend)}</em>` : ''}${state === 'open' && entry.canForge ? `<i class="fw-up" aria-hidden="true">${icon('arrow')}</i>` : ''}
        <b class="fw-name" aria-hidden="true">${uiEsc(name)}</b>${foot}
      </button></li>`;
}

// 묶음 하나의 무기 칸들: 가진 무기 먼저, 파는 무기는 싼 것부터. coach = 첫 안내가 가리키는 칸의 단추 id
export function uiForgeGrid(profile, group, fresh = null, coach = null) {
  const F = GROWTH_COPY.forge;
  const list = uiForgeEntries(profile, group);
  const mine = list.filter(entry => entry.state === 'open');
  const sale = list.filter(entry => entry.state !== 'open').sort((a, b) => (a.state === 'unknown') - (b.state === 'unknown') || a.cost - b.cost);
  const block = (id, title, rows) => (rows.length ? `<h3 class="fw-head">${uiEsc(title)}</h3><ul class="fw-grid" id="${id}">${rows.map(entry => uiForgeTile(entry, fresh, coach)).join('')}</ul>` : '');
  return `${block('forge-mine', F.mine, mine)}${block('forge-sale', F.sale, sale)}${sale.some(entry => entry.state === 'sale' && !entry.full && !entry.legend) ? `<p class="vl-role">${uiEsc(F.where.seal)}</p>` : ''}`;
}

// ── 무기 하나 큰 창 ── opts: look(미리 보는 모습, null이면 지금 모습) · fresh(방금 올린 별) · note(모자랄 때 한마디)
export function uiForgeSheet(profile, group, id, opts = {}) {
  const F = GROWTH_COPY.forge;
  const entry = uiForgeEntries(profile, group).find(item => item.id === id);
  if (!entry) return '';
  const open = entry.state === 'open';
  const star = Math.max(0, Math.floor(Number(entry.star) || 0));
  const now = forgeLook(star);
  const look = opts.look ?? now;
  const evolves = Boolean(KIT_EVOLVED[id]);
  const name = uiForgeName(id);
  const show = evolves ? KIT_EVOLVED[id].show : null;
  const scene = kaHas(id)
    ? `<figure class="fd-pic"><canvas class="kc-art" data-art="${id}"></canvas><figcaption><b>${uiEsc(name)}</b><small>${uiEsc(uiForgeWhat(id))}</small></figcaption></figure>${evolves ? `<i class="fd-to" aria-hidden="true">${uiArrow()}</i>
      <figure class="fd-pic evo"><canvas class="kc-art" data-art="${id}" data-el="${show}" data-turn="1"></canvas><figcaption><b id="fd-evo">${uiEsc(fusedName(id, show))}</b><small>${uiEsc(KIT_EVOLVED[id].what)}</small></figcaption></figure>` : ''}`
    : `<figure class="fd-pic still"><span class="fd-big">${uiForgeIcon(id, look)}</span><figcaption><small>${uiEsc(uiForgeWhat(id))}</small></figcaption></figure>`;
  const looks = kaHas(id) ? `<div class="fd-looks" role="group" aria-label="${uiEsc(F.lookName)}">${[0, 3, 5].map((need, i) => `<button class="fd-look look-${i}${look === i ? ' on' : ''}${now >= i ? ' got' : ''}" id="fd-look-${i}" type="button" data-fd-look="${i}" aria-pressed="${look === i}" aria-label="${uiEsc(`${need ? F.looks[need] : F.start}${need ? `, 별 ${need}개` : ''}`)}">
        <span class="fw-ic look-${i}" aria-hidden="true">${uiForgeIcon(id, i)}</span><b aria-hidden="true">${uiEsc(need ? F.looks[need] : F.start)}</b>${need ? `<span class="fd-need" aria-hidden="true">${icon('star')}${need}</span>` : ''}</button>`).join('')}</div>` : '';
  const rows = uiForgeStarLines(id).map((line, i) => `<li class="fd-star${i < star ? ' on' : ''}${open && i === star ? ' next' : ''}${opts.fresh && i === star - 1 ? ' fresh' : ''}"><i aria-hidden="true">${icon('star')}</i><b aria-hidden="true">${i + 1}</b><span>${uiEsc(line)}</span></li>`).join('');
  const tryBtn = kaHas(id) ? `<button class="fd-try" id="fd-try" type="button" data-fd-try="${id}"><i aria-hidden="true">${icon('target')}</i><span>${uiEsc(F.try)}</span></button>` : '';
  let act = '';
  if (!open) act = `<button class="fw-btn ${entry.canBuy ? 'can' : 'short'}" id="fd-buy" type="button" data-fd-buy="${id}" aria-label="${uiEsc(uiSentences([`${name} ${F.unseal} ${uiForgeMoney(entry.cost)}`, entry.canBuy ? '' : GROWTH_COPY.shop.short]))}"><em aria-hidden="true">${uiEsc(F.unseal)}</em>${entry.full ? `<s aria-hidden="true">${uiCount(entry.full)}</s>` : ''}${uiForgeCoin(entry.cost)}</button>`;
  else if (entry.forgeCost == null) act = `<span class="fw-btn max" id="fd-max">${uiEsc(F.top)}</span>`;
  else act = `<button class="fw-btn ${entry.canForge ? 'can' : 'short'}" id="fd-up" type="button" data-fd-up="${id}" aria-label="${uiEsc(uiSentences([`${name} ${F.up} ${uiForgeMoney(entry.forgeCost)}`, entry.canForge ? '' : GROWTH_COPY.shop.short]))}"><em aria-hidden="true">${uiEsc(F.up)}</em>${uiForgeCoin(entry.forgeCost)}</button>`;
  return `<section class="fd-sheet${opts.fresh ? ' forged' : ''}${opts.bought ? ' got' : ''}" id="forge-sheet" role="dialog" aria-modal="true" aria-labelledby="fd-name" data-weapon="${id}" data-state="${entry.state}" data-look="${look}">
      <header class="fd-head"><h3 id="fd-name" tabindex="-1">${uiEsc(name)}</h3>${open ? uiStarRow(star, opts.fresh ? star : 0) : ''}<span class="vl-chip vl-shards" id="fd-coins" aria-hidden="true"><i>${uiShardIcon()}</i><b>${uiCount(uiForgeShards(profile))}</b></span><button class="fd-close" id="fd-close" type="button" aria-label="${uiEsc(F.close)}">${icon('cross')}</button></header>
      <div class="fd-body">
        <div class="fd-show${evolves ? '' : ' one'}">${scene}</div>
        ${looks}
        <ol class="fd-stars" id="fd-stars">${rows}</ol>
      </div>
      <footer class="fd-foot">${tryBtn}${act}</footer>
    </section>`;
}

// 큰 창 속 그림을 움직인다. 진화 그림은 속성을 차례로 바꿔 가며 보인다(이름도 함께). 멈추는 함수를 돌려준다. lookOf() = 지금 미리 보는 모습
export function uiForgePlay(root, char, lookOf, reduced) {
  const list = [...root.querySelectorAll('canvas.kc-art')].map(canvas => {
    const px = Math.round(Math.max(60, canvas.clientWidth || 150) * Math.min(2, window.devicePixelRatio || 1));
    canvas.width = px;
    canvas.height = px;
    const el = canvas.dataset.el || null;
    return { g: canvas.getContext('2d'), px, id: canvas.dataset.art, el, turn: Boolean(canvas.dataset.turn), from: Math.max(0, KIT_ELEMENTS.findIndex(item => item.id === el)) };
  });
  if (!list.length) return () => {};
  const label = root.querySelector('#fd-evo');
  const each = 3; // 속성 하나를 보이는 시간(초)
  const paint = t => arWithLook(lookOf(), () => list.forEach(item => {
    if (item.turn && t !== null) {
      const el = KIT_ELEMENTS[(item.from + Math.floor(t / each)) % KIT_ELEMENTS.length].id;
      if (el !== item.el) {
        item.el = el;
        if (label) label.textContent = fusedName(item.id, el);
      }
    }
    kaDraw(item.g, item.id, item.px, t === null ? null : t + kaStart(item.id, item.el), char, item.el);
  }));
  if (reduced) {
    paint(null);
    return () => {};
  }
  let raf = 0;
  let last = 0;
  let start = 0;
  const step = now => {
    raf = requestAnimationFrame(step);
    if (!start) start = now;
    if (now - last < 30) return;
    last = now;
    paint((now - start) / 1000);
  };
  paint(0);
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}
