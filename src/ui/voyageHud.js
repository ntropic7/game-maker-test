// v0.38 갯마을 밤의 위쪽 표시. 줄 · 등대 체력 · 레벨은 과수원과 같고, 구출 목표와 막 막대 자리만 다르다:
//   거북 표시 = 등대에 올린 사람이 다음 모습까지 차오르는 막대. 길 막대 = 새벽까지의 바닷길을 등대 업은 거북이 나아간다(보스 셋과 해).
// 표시할 값은 코어의 hud.voyage(core/voyage.js voyageHud)에서만 읽는다.
import { VOYAGE_ROUTE } from '../core/voyageTable.js';
import { icon } from './icons.js';
import { UV_TURTLE_ICONS, uvTurtleName } from './voyageCopy.js';

const UV_CELLS = VOYAGE_ROUTE.reduce((sum, act) => sum + act.legs.length + 1, 0);
const uvSpot = cell => 4 + (cell / UV_CELLS) * 86; // 바닷길 막대의 %. 오른쪽 끝에는 해가 있다
// 막마다 바다의 끝(작은 점)과 보스(그림)
const UV_STOPS = VOYAGE_ROUTE.flatMap((act, i) => {
  const from = VOYAGE_ROUTE.slice(0, i).reduce((sum, item) => sum + item.legs.length + 1, 0);
  return [...act.legs.map((_, k) => ({ cell: from + k + 1, boss: null })).slice(0, -1), { cell: from + act.legs.length + 0.62, boss: act.boss }];
});

export const uvTurtleMarkup = () => `<div class="turtle-pill" id="turtle-pill" role="img" aria-label="" hidden>
            <i class="tp-pic" id="tp-pic" aria-hidden="true"></i>
            <span class="tp-mid" aria-hidden="true"><span class="tp-top"><small>구출</small><b id="tp-n">0</b><small id="tp-need"></small></span><i class="tp-bar"><em id="tp-fill"></em></i></span>
          </div>`;
export const uvRouteMarkup = () => `<div class="route-bar" id="route-bar" role="img" aria-label="" hidden>
          <i class="rb-track" aria-hidden="true"><em id="rb-fill"></em></i>
          ${UV_STOPS.map(stop => `<i class="${stop.boss ? 'rb-boss' : 'rb-dot'}" data-cell="${stop.cell}" style="left:${uvSpot(stop.cell).toFixed(1)}%" aria-hidden="true">${stop.boss ? icon(stop.boss) : ''}</i>`).join('')}
          <i class="rb-sun" aria-hidden="true">${icon('sun')}</i>
          <i class="rb-me" id="rb-me" aria-hidden="true"></i>
        </div>`;

// $ = 화면 안 찾기, set(열쇠, 값, 바뀌었을 때) = ui.js의 바뀐 것만 고치는 도구, fx(요소, 연출) = 한 번 튀는 연출
export function uvHudUpdate($, set, s, fx) {
  const v = s.voyage || null;
  set('sea', Boolean(v), on => {
    $('#hud').classList.toggle('sea', on);
    $('#turtle-pill').hidden = !on;
    $('#route-bar').hidden = !on;
  });
  if (!v) return;
  set('seaTurtle', v.stage, (stage, before) => {
    $('#tp-pic').innerHTML = icon(UV_TURTLE_ICONS[stage]);
    $('#rb-me').innerHTML = icon(UV_TURTLE_ICONS[stage]);
    $('#turtle-pill').classList.toggle('full', v.need === null);
    if (before !== undefined && stage > before) fx($('#turtle-pill'), 'grow');
  });
  set('seaSaved', `${v.saved}/${v.need ?? ''}`, (value, before) => {
    $('#tp-n').textContent = String(v.saved);
    $('#tp-need').textContent = v.need === null ? '명' : `/${v.need}`;
    $('#tp-fill').style.width = `${v.need === null ? 100 : Math.min(100, Math.round(((v.saved - v.from) / Math.max(1, v.need - v.from)) * 100))}%`;
    $('#turtle-pill').setAttribute('aria-label', `${uvTurtleName(v.stage)}, 구출 ${v.saved}명${v.need === null ? '' : `, ${v.need}명이면 ${uvTurtleName(v.stage + 1)}`}`);
    if (before !== undefined && v.saved > Number(String(before).split('/')[0])) fx($('#turtle-pill'), 'bump');
  });
  set('seaRoute', Math.round(v.cells * 100), () => {
    const at = uvSpot(v.cells);
    $('#rb-fill').style.width = `${at.toFixed(1)}%`;
    $('#rb-me').style.left = `${at.toFixed(1)}%`;
    const bossNow = v.phase === 'boss';
    for (const stop of $('#route-bar').querySelectorAll('[data-cell]')) {
      const cell = Number(stop.dataset.cell);
      stop.classList.toggle('past', cell < v.cells - (bossNow ? 0.9 : 0.05));
      stop.classList.toggle('now', bossNow && Math.abs(cell - v.cells) < 0.9);
    }
    $('#route-bar').setAttribute('aria-label', `바닷길 ${Math.round((v.cells / UV_CELLS) * 100)}%`);
  });
}
