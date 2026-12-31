// v0.35 항해하는 밤의 위쪽 표시. 등대 마을의 줄 · 구출 목표 · 등대 체력 · 막 막대 자리에 두 가지만 둔다:
//   배 표시 = 지금 배와 다음 배 사이에 태운 사람이 차오르는 막대. 길 막대 = 새벽까지의 뱃길 위를 내 배가 나아간다(보스 셋과 해).
// 표시할 값은 코어의 hud.voyage(core/voyage.js voyageHud)에서만 읽는다.
import { VOYAGE_ROUTE } from '../core/voyageTable.js';
import { icon } from './icons.js';
import { UV_SHIP_ICONS, uvShipName } from './voyageCopy.js';

const UV_CELLS = VOYAGE_ROUTE.reduce((sum, act) => sum + act.legs.length + 1, 0);
const uvSpot = cell => 4 + (cell / UV_CELLS) * 86; // 뱃길 막대의 %. 오른쪽 끝에는 해가 있다
// 막마다 구간의 끝(작은 점)과 보스(그림)
const UV_STOPS = VOYAGE_ROUTE.flatMap((act, i) => {
  const from = VOYAGE_ROUTE.slice(0, i).reduce((sum, item) => sum + item.legs.length + 1, 0);
  return [...act.legs.map((_, k) => ({ cell: from + k + 1, boss: null })).slice(0, -1), { cell: from + act.legs.length + 0.62, boss: act.boss }];
});

export const uvShipMarkup = () => `<div class="ship-pill" id="ship-pill" role="img" aria-label="" hidden>
            <i class="sp-ship" id="sp-ship" aria-hidden="true"></i>
            <span class="sp-mid" aria-hidden="true"><span class="sp-top"><i>${icon('people')}</i><b id="sp-n">0</b><small id="sp-need"></small></span><i class="sp-bar"><em id="sp-fill"></em></i></span>
            <i class="sp-next" id="sp-next" aria-hidden="true"></i>
          </div>`;
export const uvRouteMarkup = () => `<div class="route-bar" id="route-bar" role="img" aria-label="" hidden>
          <i class="rb-track" aria-hidden="true"><em id="rb-fill"></em></i>
          ${UV_STOPS.map(stop => `<i class="${stop.boss ? 'rb-boss' : 'rb-dot'}" data-cell="${stop.cell}" style="left:${uvSpot(stop.cell).toFixed(1)}%" aria-hidden="true">${stop.boss ? icon(stop.boss) : ''}</i>`).join('')}
          <i class="rb-sun" aria-hidden="true">${icon('sun')}</i>
          <i class="rb-boat" id="rb-boat" aria-hidden="true">${icon('ship-sail')}</i>
        </div>`;

// $ = 화면 안 찾기, set(열쇠, 값, 바뀌었을 때) = ui.js의 바뀐 것만 고치는 도구, fx(요소, 연출) = 한 번 튀는 연출
export function uvHudUpdate($, set, s, fx) {
  const v = s.voyage || null;
  set('sea', Boolean(v), on => {
    $('#hud').classList.toggle('sea', on);
    $('#ship-pill').hidden = !on;
    $('#route-bar').hidden = !on;
  });
  if (!v) return;
  set('seaShip', v.stage, (stage, before) => {
    $('#sp-ship').innerHTML = icon(UV_SHIP_ICONS[stage]);
    $('#rb-boat').innerHTML = icon(UV_SHIP_ICONS[stage]);
    $('#sp-next').innerHTML = v.need === null ? '' : icon(UV_SHIP_ICONS[stage + 1]);
    $('#ship-pill').classList.toggle('full', v.need === null);
    if (before !== undefined && stage > before) fx($('#ship-pill'), 'grow');
  });
  set('seaSaved', `${v.saved}/${v.need ?? ''}`, (value, before) => {
    $('#sp-n').textContent = String(v.saved);
    $('#sp-need').textContent = v.need === null ? '명' : `/${v.need}`;
    $('#sp-fill').style.width = `${v.need === null ? 100 : Math.min(100, Math.round(((v.saved - v.from) / Math.max(1, v.need - v.from)) * 100))}%`;
    $('#ship-pill').setAttribute('aria-label', `${uvShipName(v.stage)}, 구출 ${v.saved}명${v.need === null ? '' : `, ${v.need}명이면 ${uvShipName(v.stage + 1)}`}`);
    if (before !== undefined && v.saved > Number(String(before).split('/')[0])) fx($('#ship-pill'), 'bump');
  });
  set('seaRoute', Math.round(v.cells * 100), () => {
    const at = uvSpot(v.cells);
    $('#rb-fill').style.width = `${at.toFixed(1)}%`;
    $('#rb-boat').style.left = `${at.toFixed(1)}%`;
    const bossNow = v.phase === 'boss';
    for (const stop of $('#route-bar').querySelectorAll('[data-cell]')) {
      const cell = Number(stop.dataset.cell);
      stop.classList.toggle('past', cell < v.cells - (bossNow ? 0.9 : 0.05));
      stop.classList.toggle('now', bossNow && Math.abs(cell - v.cells) < 0.9);
    }
    $('#route-bar').setAttribute('aria-label', `뱃길 ${Math.round((v.cells / UV_CELLS) * 100)}%`);
  });
}
