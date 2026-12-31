// v0.36 시험장 화면(오너 테스트 #13): 판 그림(캔버스) 위에 위쪽 이름 줄과 아래쪽 고르는 판만 얹는다. 무기 · 속성 · 모습을 누르면 그 자리에서 바뀐다.
// 여기는 그리기와 누르기만 한다. 판은 core/arena.js, 바꿔 끼우는 일은 main.js(onArena).
import { GROWTH_COPY } from '../core/growthCopy.js';
import { EVO_AWAKE, KIT_ELEMENTS, KIT_ELEMENT_BY_ID, KIT_EVOLVED, KIT_SHARED, KIT_WEAPONS, KIT_WEAPON_BY_ID, fusedName, kitForgeIds } from '../core/kit.js';
import { forgeLook } from '../core/items.js';
import { forgeWeapons } from '../growth.js';
import { uiCount, uiEsc, uiShardIcon } from './bag.js';
import { UI_FORGE_GROUPS, uiStarRow } from './forge.js';
import { icon, uiCharFace } from './icons.js';
import { uiKitIcon } from './kitCards.js';
import { UI_CHARS } from './result.js';

const UI_ARN_STARS = [0, 3, 5]; // 기본 · 은빛 · 흑금
export const uiArenaGroup = weapon => { const def = KIT_WEAPON_BY_ID[weapon]; return def && def.chars ? def.chars[0] : 'common'; };
const uiArenaIds = group => (group === 'common' ? KIT_SHARED : kitForgeIds(group).filter(id => KIT_WEAPON_BY_ID[id] && !KIT_SHARED.includes(id)));
export const uiArenaName = pick => (pick.el ? fusedName(pick.weapon, pick.el) : KIT_WEAPON_BY_ID[pick.weapon].name);
// 아직 안 산 무기의 값(산 무기 · 처음부터 있는 무기는 null)
function uiArenaCost(profile, weapon) {
  const char = (KIT_WEAPON_BY_ID[weapon].chars || ['pio'])[0];
  const entry = forgeWeapons(profile, char).find(item => item.id === weapon);
  return entry && entry.state === 'sale' ? entry.cost : null;
}

// on: { pick(바뀐 것) → 새 pick, leave(), forge(무기) }
export function uiArenaMount(root, profile, first, on) {
  const A = GROWTH_COPY.arena;
  let pick = { ...first };
  let group = uiArenaGroup(pick.weapon);
  let told = pick.el ? 'el' : 'weapon'; // 한 줄 설명: 마지막에 누른 것(el · weapon · awake)
  const cost = Object.fromEntries(KIT_WEAPONS.map(item => [item.id, uiArenaCost(profile, item.id)]));
  const el = document.createElement('section');
  el.className = 'arena';
  el.id = 'arena';
  el.setAttribute('aria-label', A.name);
  el.innerHTML = `<header class="arn-top">
      <button class="arn-back" id="arena-back" type="button" aria-label="${uiEsc(A.leave)}">${icon('arrow')}</button>
      <div class="arn-name" id="arena-name" aria-live="polite"></div>
      <div class="arn-dps" id="arena-dps"><small>${uiEsc(A.dps)}</small><b>0</b></div>
    </header>
    <button class="arn-buy" id="arena-buy" type="button" hidden></button>
    <button class="arn-awake" id="arena-awake" type="button" aria-pressed="false" hidden>${icon('star')}<span>${uiEsc(A.awake)}</span></button>
    <div class="arn-panel">
      <p class="arn-line" id="arena-line"></p>
      <div class="arn-row">
        <div class="arn-tabs" role="group" aria-label="${uiEsc(A.weapons)}">${UI_FORGE_GROUPS.map(id => { const c = UI_CHARS.find(item => item.id === id); return `<button class="arn-tab" id="arena-tab-${id}" type="button" data-arn-tab="${id}" aria-label="${uiEsc(c ? c.name : GROWTH_COPY.trainTabs.common)}">${c ? uiCharFace(c.exp || 'pio') : `<span aria-hidden="true">${uiEsc(GROWTH_COPY.trainTabs.common)}</span>`}</button>`; }).join('')}</div>
        <div class="arn-stars" role="group" aria-label="${uiEsc(GROWTH_COPY.forge.up)}" id="arena-stars"></div>
      </div>
      <ul class="arn-list" id="arena-list"></ul>
      <div class="arn-els" role="group" aria-label="${uiEsc(A.elements)}" id="arena-els"></div>
    </div>`;
  root.append(el);
  const $a = sel => el.querySelector(sel);

  function paintList() {
    $a('#arena-list').innerHTML = uiArenaIds(group).map(id => `<li><button class="arn-weapon" id="arena-w-${id}" type="button" data-arn-weapon="${id}" aria-label="${uiEsc(KIT_WEAPON_BY_ID[id].name)}"><i aria-hidden="true">${uiKitIcon(KIT_WEAPON_BY_ID[id])}</i><b aria-hidden="true">${uiEsc(KIT_WEAPON_BY_ID[id].name)}</b>${cost[id] ? `<em aria-hidden="true">${uiShardIcon()}</em>` : ''}</button></li>`).join('');
  }
  function paint() {
    const { weapon, star } = pick;
    const look = forgeLook(star);
    el.dataset.weapon = weapon;
    el.dataset.el = pick.el || '';
    el.dataset.star = star;
    $a('#arena-name').innerHTML = `<b>${uiEsc(uiArenaName(pick))}</b>${star ? uiStarRow(star) : ''}`;
    $a('#arena-line').textContent = told === 'awake' && pick.el && pick.awake ? EVO_AWAKE[weapon].what : told === 'el' && pick.el ? KIT_ELEMENT_BY_ID[pick.el].fused : pick.el ? KIT_EVOLVED[weapon].what : KIT_WEAPON_BY_ID[weapon].what;
    for (const button of el.querySelectorAll('[data-arn-tab]')) button.setAttribute('aria-pressed', String(button.dataset.arnTab === group));
    for (const button of el.querySelectorAll('[data-arn-weapon]')) button.setAttribute('aria-pressed', String(button.dataset.arnWeapon === weapon));
    $a('#arena-stars').innerHTML = UI_ARN_STARS.map((need, i) => `<button class="arn-star" id="arena-star-${need}" type="button" data-arn-star="${need}" aria-pressed="${look === i}" aria-label="${uiEsc(need ? `${GROWTH_COPY.forge.looks[need]}, 별 ${need}개` : GROWTH_COPY.forge.start)}"><span class="fw-ic look-${i}" aria-hidden="true">${uiKitIcon(KIT_WEAPON_BY_ID[weapon], null, i)}</span>${need ? `<em aria-hidden="true">${icon('star')}${need}</em>` : ''}</button>`).join('');
    $a('#arena-els').innerHTML = [null, ...KIT_ELEMENTS].map(item => `<button class="arn-el" id="arena-el-${item ? item.id : 'none'}" type="button" data-arn-el="${item ? item.id : ''}" aria-pressed="${(pick.el || '') === (item ? item.id : '')}"${item ? ` style="--el:${item.color}"` : ''}><i aria-hidden="true">${item ? uiKitIcon(item) : uiKitIcon(KIT_WEAPON_BY_ID[weapon], null, look)}</i><b>${uiEsc(item ? item.pre : A.plain)}</b></button>`).join('');
    const rise = $a('#arena-awake'); // 각성은 진화한 무기에만 있다
    rise.hidden = !pick.el;
    rise.setAttribute('aria-pressed', String(Boolean(pick.awake)));
    const buy = $a('#arena-buy');
    buy.hidden = !cost[weapon];
    if (cost[weapon]) buy.innerHTML = `<span>${uiEsc(GROWTH_COPY.forge.unseal)}</span><i aria-hidden="true">${uiShardIcon()}</i><b>${uiCount(cost[weapon])}</b>`;
  }
  const show = id => { const at = $a(`#arena-w-${id}`); if (at) at.scrollIntoView({ inline: 'center', block: 'nearest' }); };
  const choose = change => {
    pick = on.pick(change) || pick;
    paint();
  };
  el.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { arnTab, arnWeapon, arnStar, arnEl } = button.dataset;
    if (button.id === 'arena-back') on.leave();
    else if (button.id === 'arena-buy') on.forge(pick.weapon);
    else if (button.id === 'arena-awake') {
      told = pick.awake ? 'el' : 'awake';
      choose({ awake: !pick.awake });
    }
    else if (arnTab) {
      if (arnTab === group) return;
      group = arnTab;
      paintList();
      told = 'weapon';
      choose({ weapon: uiArenaIds(group)[0] });
    } else if (arnWeapon) {
      told = pick.awake ? 'awake' : 'weapon';
      choose({ weapon: arnWeapon });
    } else if (arnStar !== undefined) choose({ star: Number(arnStar) });
    else if (arnEl !== undefined) {
      told = arnEl ? 'el' : 'weapon';
      choose({ el: arnEl || null });
    }
  });
  paintList();
  paint();
  show(pick.weapon);
  const number = $a('#arena-dps b');
  let shown = 0;
  return {
    tick(dps) { // 숫자가 덜컥이지 않게 다가간다
      shown += (dps - shown) * 0.2;
      const next = uiCount(Math.round(shown / 10) * 10);
      if (number.textContent !== next) number.textContent = next;
    },
    top: () => $a('.arn-panel').getBoundingClientRect().top,
    set(next) { // 밖에서 바꿔 끼웠을 때(확인 도구)
      pick = { ...next };
      if (uiArenaGroup(pick.weapon) !== group) { group = uiArenaGroup(pick.weapon); paintList(); }
      told = pick.el ? (pick.awake ? 'awake' : 'el') : 'weapon';
      paint();
      show(pick.weapon);
    },
    destroy() { el.remove(); },
  };
}
