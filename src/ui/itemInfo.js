// v0.22 아이콘을 누르면 설명(설계 2판 §8.2): 판 안 화면 위 가방 줄의 무기 · 장비 아이콘을 누르면 게임이 멈추고 설명 카드가 뜬다.
// 일시 정지 가방의 줄을 눌러도 같은 카드. 카드: 이름 · 지금 단계(단계 점) · 강화 별 · 하는 일 · 지금 효과 · 다음 단계 · 진화 짝(+ 시험 칸 · 봉인).
// 데이터는 HUD 가방(hud.items: 무기 · 장비 · 등대 · 구조대 · 선물 · v0.22 trial)과 아이템 정의(items.js). 순수 마크업.
import { ITEM_BY_ID, evolutionOf, itemLine, itemDesc, itemDetail } from '../core/items.js';
import { GROWTH_COPY } from '../core/growthCopy.js';
import { icon } from './icons.js';
import { uiEsc, uiItemIcon, uiItemIconName, uiCatOf, uiCatLabel, uiTextOf, uiIsLegend, uiSealedLook, uiLockMark, uiCheck, uiArrow } from './bag.js';
import { uiV22Text } from './v22copy.js';

const UI_INFO_STARS = 5;
const uiInfoNum = value => (Number.isFinite(Number(value)) ? Math.max(0, Math.round(Number(value))) : 0);
// 별 칸(채운 별 금빛). 글꼴에 ★가 없어 별 아이콘으로
export const uiInfoStars = star => `<span class="ii-stars stars" aria-hidden="true">${Array.from({ length: UI_INFO_STARS }, (_, i) => `<i class="st${i < star ? ' on' : ''}">${icon('star')}</i>`).join('')}</span>`;
// ★ 테두리 단계(설계 §6 "★에 따라 동·은·금"): ★1~2 동 · ★3~4 은 · ★5 금
export const uiStarTier = star => (star >= 5 ? 'g' : star >= 3 ? 's' : star >= 1 ? 'b' : '');

// 시험 칸(hud.items.trial = { id, level })을 가방 항목 모양으로(아이템 정의로 채운다)
export function uiTrialItem(trial, char = 'pio') {
  if (!trial || !trial.id) return null;
  const def = ITEM_BY_ID[trial.id];
  const level = uiInfoNum(trial.level) || 1;
  if (!def) return { id: trial.id, cat: 'weapon', name: trial.id, level, max: 5, trial: true };
  return {
    id: def.id, cat: 'weapon', name: def.name, icon: def.icon, level, max: def.max,
    line: itemLine(def, level, char), next: level < def.max ? itemLine(def, level + 1, char) : null,
    desc: itemDesc(def, char), detail: itemDetail(def, level, char), nextDetail: level < def.max ? itemDetail(def, level + 1, char) : null,
    legend: Boolean(def.legend), star: uiInfoNum(trial.star), trial: true,
  };
}

// HUD 가방에서 id로 항목 찾기(시험 칸이 먼저). 없으면 아이템 정의로 빈 항목(0단계)
export function uiFindBagItem(items, id, char = 'pio') {
  if (!id) return null;
  const trial = items && items.trial && items.trial.id === id ? uiTrialItem(items.trial, char) : null;
  if (trial) return trial;
  for (const key of ['weapons', 'gear', 'lighthouse', 'caravan', 'gifts']) {
    const list = items && Array.isArray(items[key]) ? items[key] : [];
    const found = list.find(item => item && item.id === id);
    if (found) return { cat: key === 'weapons' ? 'weapon' : key === 'gifts' ? 'gift' : key, ...found };
  }
  const def = ITEM_BY_ID[id];
  return def ? { id, cat: def.cat, name: def.name, icon: def.icon, level: 0, max: def.max, desc: itemDesc(def, char), next: itemLine(def, 1, char), nextDetail: itemDetail(def, 1, char) } : null;
}

// 설명 카드 본문(판 몸통). ctx: { gear: Set(가진 장비), found: Set(찾은 봉인) }
export function uiItemInfo(item, ctx = {}) {
  if (!item) return '';
  const I = (key, vars) => uiV22Text(`icons.${key}`, vars);
  const cat = item.cat || uiCatOf(item);
  const level = uiInfoNum(item.level);
  const max = uiInfoNum(item.max) || uiInfoNum(ITEM_BY_ID[item.id] && ITEM_BY_ID[item.id].max);
  const weapon = cat === 'weapon';
  const legend = weapon && uiIsLegend(item);
  const evo = weapon ? evolutionOf(item.id, item.form || 'a') : null; // v0.27 고른 갈래(아직이면 첫째, 둘째는 evoAlt로 함께 적는다)
  const star = weapon ? uiInfoNum(item.star) : 0;
  const tags = [
    `<em class="ii-tag cat-${uiEsc(cat)}">${uiEsc(uiCatLabel(cat, item))}</em>`,
    legend ? `<em class="ii-tag legend">${uiEsc(GROWTH_COPY.forge.legend)}</em>` : '',
    item.trial ? `<em class="ii-tag trial">${uiEsc(uiV22Text('trial.tag'))}</em>` : '',
  ].join('');
  // 봉인 무기(대장간에서 아직 안 풂): 가방과 같은 표시 · 한 줄
  if (weapon && item.sealed && !item.trial) {
    const look = uiSealedLook(item.id, ctx.found && ctx.found.has(item.id));
    return `<div class="item-info sealed${look.secret ? ' secret' : ''}" id="item-info" data-item="${uiEsc(item.id)}">
        <div class="ii-head"><span class="ii-icon" aria-hidden="true">${uiItemIcon(item, 'weapon')}${uiLockMark()}</span>
          <p class="ii-name"><b>${uiEsc(look.name)}</b>${tags}<em class="ii-tag sealed">${uiLockMark()}${uiEsc(look.word)}</em></p></div>
        <p class="ii-desc">${uiEsc(look.line)}</p>
      </div>`;
  }
  const pips = max > 0 && !item.evolved
    ? `<span class="ii-pips${max >= 5 ? ' p5' : ''}" aria-hidden="true">${Array.from({ length: max }, (_, i) => `<i${i < level ? ' class="on"' : ''}></i>`).join('')}</span>`
    : '';
  const levelText = item.evolved ? '진화 완료' : level > 0 ? `${level}단계` : '아직 없음';
  const desc = uiTextOf(item.desc) || uiTextOf(ITEM_BY_ID[item.id] && ITEM_BY_ID[item.id].desc);
  const now = level > 0 && !item.evolved ? uiTextOf(item.line) : '';
  const nowDetail = level > 0 && !item.evolved ? uiTextOf(item.detail) : '';
  const next = !item.evolved ? uiTextOf(item.next) : '';
  const nextDetail = !item.evolved ? uiTextOf(item.nextDetail) : '';
  const top = max > 0 && level >= max && !item.evolved;
  const glyph = item.evolved && evo ? icon(uiItemIconName(evo, 'evolution')) : uiItemIcon(item, cat);
  const name = item.evolved && evo ? evo.name : item.name;
  const rows = [];
  // 차례(설계 §8.2): 지금 단계(+ 지금 효과) → 하는 일 → 다음 단계 → 진화 짝 → 강화 별
  rows.push(`<p class="ii-row ii-level"><span class="ii-k">${uiEsc(I('level'))}</span><span class="ii-v"><span class="ii-lv"><b>${uiEsc(levelText)}</b>${pips}</span>${now ? `<span class="ii-now">${uiEsc(now)}</span>` : ''}${nowDetail ? `<small>${uiEsc(nowDetail)}</small>` : ''}</span></p>`);
  if (desc) rows.push(`<p class="ii-desc">${uiEsc(desc)}</p>`);
  if (item.evolved && evo) rows.push(`<p class="ii-desc evo">${uiEsc(uiTextOf(item.evoDesc) || uiTextOf(evo.desc) || evo.line || '')}</p>`);
  if (next) rows.push(`<p class="ii-row ii-next"><span class="ii-k">${uiEsc(I('next'))}</span><span class="ii-v"><span>${uiEsc(next)}</span>${nextDetail ? `<small>${uiEsc(nextDetail)}</small>` : ''}</span></p>`);
  else if (top) rows.push(`<p class="ii-row ii-next max"><span class="ii-k">${uiEsc(I('next'))}</span><span class="ii-v"><b>최대</b></span></p>`);
  // 진화 짝: 짝 장비(갖춤 · 아직) → 진화 이름과 진화하면 하는 일
  if (evo && !item.evolved) {
    const gearId = item.evoGear || evo.gear;
    const gear = ITEM_BY_ID[gearId];
    const has = Boolean(ctx.gear && ctx.gear.has(gearId)) || Boolean(item.evoHas);
    rows.push(`<p class="ii-row ii-pair"><span class="ii-k">${uiEsc(I('pair'))}</span><span class="ii-v ii-recipe"><span class="ii-need${has ? ' ok' : ''}"><i aria-hidden="true">${icon(uiItemIconName(gear || { id: gearId }, 'gear'))}</i>${uiEsc(gear ? gear.name : gearId)}${has ? uiCheck() : '<small>아직</small>'}</span>${uiArrow()}<b>${uiEsc(item.evoAlt ? `${evo.name} 또는 ${item.evoAlt}` : evo.name)}</b></span></p>`);
    const evoDesc = uiTextOf(item.evoDesc) || uiTextOf(evo.desc);
    if (item.evoAlt) {
      // v0.27 두 갈래: 이름과 한 줄씩(고르는 것은 진화할 때)
      const second = evolutionOf(item.id, 'b');
      for (const form of [evo, second]) rows.push(`<p class="ii-desc evo"><b>${uiEsc(form.name)}</b> ${uiEsc(uiTextOf(form.desc) || form.line || '')}</p>`);
    } else if (evoDesc) rows.push(`<p class="ii-desc evo">${uiEsc(evoDesc)}</p>`);
  }
  if (weapon) rows.push(`<p class="ii-row ii-star"><span class="ii-k">${uiEsc(I('star'))}</span><span class="ii-v">${uiInfoStars(star)}<small>${uiEsc(uiV22Text('forge.star', { n: star }))}</small></span></p>`);
  return `<div class="item-info cat-${uiEsc(cat)}${legend ? ' legend' : ''}${item.trial ? ' trial' : ''}${star ? ` star-${uiStarTier(star)}` : ''}" id="item-info" data-item="${uiEsc(item.id)}">
      <div class="ii-head"><span class="ii-icon" aria-hidden="true">${glyph}</span><p class="ii-name"><b>${uiEsc(name)}</b>${tags}</p></div>
      ${rows.join('')}
    </div>`;
}
