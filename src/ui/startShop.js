// v0.32 시작 아이템 창(오너 테스트 #11 "스타트아이템은 돈주고 구매해야지"): 시작 화면과 결과 화면의 한 줄 단추 → 고르는 창.
// 마크업만 만드는 순수 함수다(이벤트는 ui.js가 붙인다). 파는 것과 값은 growth.startShopList, 이름과 효과는 core/loadout.js.
import { icon } from './icons.js';
import { uiCount, uiEsc, uiShardIcon } from './bag.js';
import { uiKitIcon } from './kitCards.js';
import { START_SHOP } from '../core/config.js';
import { ITEM_BY_ID } from '../core/items.js';
import { startItemLine, startItemName } from '../core/loadout.js';
import { startShopList, startCartCost } from '../growth.js';

const SS_ICON = Object.freeze({ startWeapon: 'startWeapon', startLevel: 'startLevel', startReroll: 'startReroll', startRevive: 'train-revive' });
export const ssPicture = id => (SS_ICON[id] ? icon(SS_ICON[id]) : ITEM_BY_ID[id] ? uiKitIcon(ITEM_BY_ID[id]) : '');
const ssCoin = n => `<i class="ss-coin" aria-hidden="true">${uiShardIcon()}</i>${uiCount(n)}`;
const ssHeld = profile => Math.max(0, Math.round(Number(profile && profile.meta && profile.meta.shards) || 0));

// 한 줄 단추: 담은 것(최대 셋)이 칸에 보이고, 오른쪽에 합계. 비었으면 "고르기"
export function uiStartShopRow(cart = []) {
  const slots = Array.from({ length: START_SHOP.max }, (_, i) => (cart[i]
    ? `<i class="ss-slot on" data-item="${uiEsc(cart[i])}">${ssPicture(cart[i])}</i>`
    : '<i class="ss-slot"><em></em></i>')).join('');
  const cost = startCartCost(cart);
  const label = cart.length ? `시작 아이템 ${cart.map(startItemName).join(', ')}. 엽전 ${cost}. 바꾸기` : '시작 아이템 고르기';
  return `<button class="start-shop${cart.length ? ' has-item' : ''}" id="start-shop" type="button" aria-label="${uiEsc(label)}">
      <span class="ss-label" aria-hidden="true">시작 아이템</span>
      <span class="ss-slots" aria-hidden="true">${slots}</span>
      <span class="ss-cost" aria-hidden="true">${cart.length ? ssCoin(cost) : '고르기'}</span>
    </button>`;
}

// 창 속: 가진 엽전 · 파는 것(그림 · 이름 · 효과 · 값) · 합계와 단추 둘
export function uiStartShopBody(profile, char, cart = []) {
  const held = ssHeld(profile);
  const cost = startCartCost(cart);
  const left = held - cost;
  const last = (profile.startItems && profile.startItems.last) || [];
  const rows = startShopList(profile).map(item => {
    const on = cart.includes(item.id);
    const name = startItemName(item.id);
    const line = item.open ? startItemLine(item.id, char) : item.quest ? item.quest.line : '';
    const poor = item.open && !on && item.price > left;
    const label = item.open ? `${name}. ${line}. 엽전 ${item.price}${on ? '. 담음' : poor ? '. 엽전 부족' : ''}` : `${name}. 잠김. 도전 과제: ${line}`;
    return `<button class="ss-item${on ? ' on' : ''}${poor ? ' poor' : ''}${item.open ? '' : ' locked'}" type="button" data-shop="${item.id}" aria-pressed="${on}"${item.open ? '' : ' aria-disabled="true"'} aria-label="${uiEsc(label)}">
        <i class="ss-pic" aria-hidden="true">${ssPicture(item.id)}${on ? `<em>${icon('check')}</em>` : ''}</i>
        <span class="ss-text" aria-hidden="true"><b>${uiEsc(name)}</b><small>${uiEsc(line)}</small></span>
        <span class="ss-price" aria-hidden="true">${item.open ? ssCoin(item.price) : `<i class="ss-lock">${icon('lock')}</i>`}</span>
      </button>`;
  }).join('');
  const same = last.length > 0 && last.length === cart.length && last.every(id => cart.includes(id));
  return `<p class="ss-top"><span>이번 판에만 적용됩니다. 최대 ${START_SHOP.max}개</span><b class="ss-held">${ssCoin(held)}</b></p>
    <div class="ss-list" id="shop-list">${rows}</div>
    <div class="ss-foot">
      ${last.length ? `<button class="ghost ss-last" id="shop-last" type="button"${same ? ' disabled' : ''}>지난번처럼</button>` : ''}
      <button class="primary ss-ok" id="shop-ok" type="button">확인${cart.length ? `<span class="ss-sum">${ssCoin(cost)}</span>` : ''}</button>
    </div>`;
}
