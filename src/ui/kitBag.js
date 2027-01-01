// v0.28 가진 것 보이기: HUD 무기 줄 · 멈춤 가방 · 아이템 설명 · 도감 진화 표 · 무기별 피해(결과 화면). 주워 쓰는 판(hud.items.kit)만 쓴다.
// 칠한 아이콘을 크게 보이고 글은 이름과 수치만. 하는 일은 설명 창의 움직이는 그림(render/kitArt.js)이 보여 준다.
import { GROWTH_COPY } from '../core/growthCopy.js';
import { EVO_AWAKE, KIT_AWAKE, KIT_ELEMENTS, KIT_ELEMENT_BY_ID, KIT_WEAPONS, KIT_WEAPON_BY_ID, KIT_EVOLVED, KIT_LEGENDS, fuseGain, fusedName } from '../core/kit.js';
import { ITEMS, ITEM_BY_ID, forgeLook } from '../core/items.js';
import { EMBER_BY_ID } from '../core/embers.js';
import { kaHas } from '../render/kitArt.js';
import { kiImg } from '../render/kitIcon.js';
import { cdxPicture } from '../render/codexArt.js';
import { uiCount, uiEsc, uiFill, uiIsLegend, uiShardIcon, uiStarClass } from './bag.js';
import { faceSvg, icon } from './icons.js';
import { UI_KIT_AWAKE, uiKitIcon, uiKitPips, uiKitText } from './kitCards.js';
import { UV_SOURCES } from './voyageCopy.js';

export const uiKitOn = items => Boolean(items && items.kit);
const uiKbRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ');
const uiKbTint = el => (el ? ` style="--kc:${uiKbRgb(KIT_ELEMENT_BY_ID[el].color)}"` : '');
const uiKbMore = item => item.plus - KIT_AWAKE.at; // 각성한 뒤로 더 키운 수
const uiKbLevel = item => (item.awake ? `${UI_KIT_AWAKE}${uiKbMore(item) ? `<span class="kc-plus">+${uiKbMore(item)}</span>` : ''}` : item.fused ? uiKitPips(item.plus, item.plus, KIT_AWAKE.at) : uiKitPips(item.level, item.level, item.max));
const uiKbWord = item => (item.awake ? `각성${uiKbMore(item) ? ` +${uiKbMore(item)}` : ''}` : item.fused ? `진화${item.plus ? ` +${item.plus}` : ''}` : `${item.level}단계`);
// 가진 무기의 그림: 대장간에서 벼린 모습 그대로(은빛 · 흑금)
const uiKbIcon = item => uiKitIcon(item, item.fused ? item.el : null, forgeLook(item.star || 0));
const uiKbStars = star => (star ? `<span class="kb-stars" role="img" aria-label="강화 별 ${star}">${Array.from({ length: 5 }, (_, i) => `<i class="st${i < star ? ' on' : ''}">${icon('star')}</i>`).join('')}</span>` : '');
// 칸 안의 이름: 진화한 무기는 '벼락' 다음에서만 줄이 바뀐다(이름 가운데가 끊기면 다른 이름으로 읽힌다). 여섯 글자 이상은 조금 작게
const uiKbTileName = item => {
  if (!item.fused || !item.el) return uiEsc(item.name);
  const { pre } = KIT_ELEMENT_BY_ID[item.el];
  const { name, names } = KIT_EVOLVED[item.id];
  if (names && names[item.el]) return `<span class="kb-main${names[item.el].length > 5 ? ' long' : ''}">${uiEsc(names[item.el])}</span>`; // 뇌룡처럼 제 이름이 따로 있는 짝
  return `<span class="kb-pre">${uiEsc(pre)}</span> <span class="kb-main${name.length > 5 ? ' long' : ''}">${uiEsc(name)}</span>`;
};
const uiKbVillage = items => [...(items.lighthouse || []), ...(items.caravan || [])];

// ── HUD 줄: 기본 무기 + 네 칸 | 속성 두 칸 | 불씨 능력. 빈 칸은 앞으로 채울 자리, 자물쇠 칸은 보스를 잡으면 열리는 자리(v0.39) ──
const uiKbOpen = slots => Math.min(slots.weapon, slots.open ?? slots.weapon); // 지금 열린 무기 칸
export function uiKitStrip(items, { powers = [], title = '보스 능력', opened = false } = {}) {
  const trialId = items.trial ? items.trial.id : null;
  const mini = item => {
    const pips = item.fused ? '' : `<span class="bs-pips${item.max >= 5 ? ' p5' : ''}">${Array.from({ length: Math.min(5, item.max) }, (_, i) => `<i${i < item.level ? ' class="on"' : ''}></i>`).join('')}</span>`;
    const cls = ['bs-slot', 'kb', item.cat === 'element' ? 'e' : 'w', item.fused ? 'fused' : '', item.awake ? 'awake' : '', item.evoReady ? 'ready' : '', item.legend ? 'legend' : '', item.id === trialId ? 'trial' : ''].filter(Boolean).join(' ');
    return `<i class="${cls}" data-item="${uiEsc(item.id)}"${uiKbTint(item.el)}>${uiKbIcon(item)}${pips}</i>`;
  };
  const own = items.weapons.filter(item => item.signature);
  const rest = items.weapons.filter(item => !item.signature);
  const used = rest.filter(item => item.id !== trialId).length;
  const free = Math.max(0, uiKbOpen(items.slots) - used);
  const shut = Math.max(0, items.slots.weapon - Math.max(used, uiKbOpen(items.slots)));
  const freeEl = Math.max(0, items.slots.element - items.elements.length);
  const hole = (n, cls) => Array.from({ length: n }, (_, i) => `<i class="kb empty ${cls}${opened && cls === 'w' && i === n - 1 ? ' new' : ''}"></i>`).join(''); // opened = 방금 열린 칸이 반짝인다
  const embers = powers.length ? `<i class="bs-sep"></i><span class="bs-group bs-embers">${powers.map(p => `<i class="bs-slot em" data-ember="${uiEsc(p.id)}">${icon(`em-${p.id}`)}</i>`).join('')}</span>` : '';
  const html = `<span class="bs-group kb-weapons">${[...own, ...rest].map(mini).join('')}${hole(free, 'w')}${Array.from({ length: shut }, () => `<i class="kb empty shut">${icon('lock')}</i>`).join('')}</span><i class="bs-sep"></i><span class="bs-group kb-elements">${items.elements.map(mini).join('')}${hole(freeEl, 'e')}</span>${embers}`;
  const words = [...items.weapons, ...items.elements].map(item => `${item.name} ${uiKbWord(item)}`);
  const ready = items.fuse.length > 0;
  return { html, ready, wide: items.weapons.length > 5, label: `가방 열기. ${words.join(', ')}${shut ? `. 잠긴 무기 칸 ${shut}개, 보스를 잡으면 열립니다` : ''}${powers.length ? `. ${title} ${powers.map(p => p.name).join(', ')}` : ''}${ready ? '. 진화 가능' : ''}` };
}
export function uiKitBagKey(items) {
  let key = 'k';
  for (const item of [...items.weapons, ...items.elements]) key += `${item.id}${item.level}${item.fused ? item.el : ''}${item.awake ? 'a' : ''}${item.evoReady ? 'r' : ''}|`;
  return `${key}${items.trial ? items.trial.id : ''}o${uiKbOpen(items.slots)}`;
}

// ── 멈춤 가방: 종류마다 아이콘 칸. 누르면 설명 ──
function uiKbTile(item) {
  const cls = ['kb-tile', item.fused || item.evolved ? 'fused' : '', item.awake ? 'awake' : '', item.evoReady ? 'ready' : '', item.legend ? 'legend' : '', item.star ? uiStarClass(item.star) : ''].filter(Boolean).join(' ');
  return `<div class="${cls}" role="button" tabindex="0" data-info="${uiEsc(item.id)}" data-item="${uiEsc(item.id)}"${uiKbTint(item.el)} aria-label="${uiEsc(`${item.name} ${uiKbWord(item)}, 설명 보기`)}">
      <span class="kb-ic" aria-hidden="true">${uiKbIcon(item)}</span><b aria-hidden="true">${uiKbTileName(item)}</b><span class="kb-lv" aria-hidden="true">${uiKbLevel(item)}</span></div>`;
}
const uiKbGroup = (id, title, list, slots, note = '', shut = 0) => `<section class="kb-group" data-group="${id}"><h3 class="bag-head">${title}${note}<small class="bag-count">${list.length}/${Math.max(slots, list.length)}</small></h3>
    <div class="kb-grid">${list.map(uiKbTile).join('')}${Array.from({ length: Math.max(0, slots - list.length) }, () => '<span class="kb-tile none" aria-hidden="true"></span>').join('')}${Array.from({ length: shut }, () => `<span class="kb-tile none shut">${icon('lock')}<small>보스를 잡으면 열립니다</small></span>`).join('')}</div></section>`;
export function uiKitBagView(hud) {
  const items = hud.items;
  const powers = hud.embers && Array.isArray(hud.embers.powers) ? hud.embers.powers : [];
  const own = items.weapons.filter(item => item.signature).length;
  const trial = items.trial && items.weapons.some(item => item.id === items.trial.id) ? 1 : 0;
  const gifts = items.gifts || [];
  const line = (glyph, name, text) => `<li class="kb-line"><span class="kb-face" aria-hidden="true">${glyph}</span><b>${uiEsc(name)}</b><span>${uiEsc(text)}</span></li>`;
  const { evo } = items;
  const evos = evo && evo.max ? `<small class="kb-evo">${uiEsc(uiFill(GROWTH_COPY.evo.left, evo))}</small>` : ''; // 한 판에 진화할 수 있는 수
  const open = uiKbOpen(items.slots);
  const shut = Math.max(0, items.slots.weapon - Math.max(open, items.weapons.length - own - trial));
  return `${uiKbGroup('weapon', '무기', items.weapons, open + own + trial, evos, shut)}
    <div class="kb-pair">${uiKbGroup('element', '속성', items.elements, items.slots.element)}
    ${uiKbGroup('gear', '장비', items.gear, items.slots.gear)}</div>
    ${uiKbGroup('village', hud.voyage ? '등대와 주민' : '마을', uiKbVillage(items), items.slots.village)}
    ${powers.length ? `<section class="kb-group" data-group="ember"><h3 class="bag-head">${uiEsc(hud.embers.title || '보스 능력')}</h3><ul class="kb-lines">${powers.map(p => line(icon(`em-${p.id}`), p.name, p.line)).join('')}</ul></section>` : ''}
    ${gifts.length ? `<section class="kb-group" data-group="gift"><h3 class="bag-head">받은 선물</h3><ul class="kb-lines">${gifts.map(gift => line(gift.from ? faceSvg(gift.from) : '', gift.name, gift.line || '')).join('')}</ul></section>` : ''}
    ${uiKitShare(hud.byWeapon, { id: 'bag-share', fused: Object.fromEntries(items.weapons.filter(item => item.fused).map(item => [item.id, item.el])) })}`;
}

// ── 아이템 설명: 움직이는 그림 + 이름 + 하는 일 + 지금 수치 + 다음 단계 ──
export function uiKitFind(items, id) {
  for (const list of [items.weapons, items.elements, items.gear, items.lighthouse, items.caravan]) {
    const found = (list || []).find(item => item.id === id);
    if (found) return found;
  }
  return null;
}
const uiKbStats = text => String(text || '').split(' · ').filter(Boolean).map(part => `<li>${uiKitText(part)}</li>`).join('');
// sea = 항해하는 판(내 배가 곧 등대라 갖추는 자리에서 진화한다)
export function uiKitItemInfo(item, { sea = false } = {}) {
  const art = item.cat === 'element' ? `el-${item.id}` : item.id;
  const el = item.cat === 'weapon' ? item.el : null;
  const pic = kaHas(art) ? `<canvas class="kc-art" data-art="${uiEsc(art)}"${el ? ` data-el="${uiEsc(el)}"` : ''}></canvas>` : `<span class="kc-icon">${uiKitIcon(item, el)}</span>`;
  const rows = [];
  // 진화한 무기는 새 모습이 하는 일을 적는다(바탕 무기의 설명은 더 맞지 않는다)
  const what = el ? KIT_EVOLVED[item.id].what : item.desc;
  const rise = el ? EVO_AWAKE[item.id].what : ''; // 각성하면 바뀌는 것
  if (what) rows.push(`<p class="kb-what">${uiEsc(what)}</p>`);
  if (item.awake) rows.push(`<p class="kb-what gold">${uiEsc(rise)}</p>`);
  if (el) rows.push(`<p class="kb-what el">${uiEsc(KIT_ELEMENT_BY_ID[el].fused)}</p>`);
  if (item.cat === 'element') rows.push(`<p class="kb-what el">진화하면 ${uiEsc(KIT_ELEMENT_BY_ID[item.id].fused)}</p>`);
  if (item.line) rows.push(`<ul class="kb-stats">${uiKbStats(item.line)}</ul>`);
  if (el) rows.push(`<p class="kb-next"><b>진화</b><span>${uiKitText(fuseGain(item.id, item.plus))}</span></p>`);
  if (el && !item.awake) rows.push(`<p class="kb-next"><b>각성</b><span>${uiEsc(rise)}</span><small>${KIT_AWAKE.at - item.plus}번 더 키우면 각성합니다</small></p>`);
  if (item.next && item.next !== rise) rows.push(`<p class="kb-next"><b>다음 단계</b><span>${uiKitText(item.next)}</span></p>`);
  if (item.into) rows.push(`<p class="kb-next into"><b>진화</b><span class="kb-into">${kiImg(KIT_WEAPON_BY_ID[item.id].icon, item.into.el)}<strong>${uiEsc(item.into.name)}</strong></span><span>${uiEsc(KIT_EVOLVED[item.id].what)}</span><small>무기 5단계와 속성 3단계를 갖추${sea ? '면' : '고 등대로 가면'} 진화합니다</small></p>`);
  return `<div class="kb-info" id="item-info" data-item="${uiEsc(item.id)}"${uiKbTint(item.el)}>
      <span class="kc-pic" aria-hidden="true">${pic}</span>
      <div class="kb-side"><p class="kb-name">${uiKbLevel(item)}${uiKbStars(item.star)}</p>${rows.join('')}</div>
    </div>`;
}

// ── 무기별 피해(결과 화면 · 가방) ──
const UI_KB_SOURCE = { burst: ['등대', 'tower'], cannon: ['등대 대포', 'cannon'], lantern: ['가로등', 'lamp'], villager: ['주민', 'people'], fuse: ['진화 폭발', 'star'], tail: ['꼬리 등불', 'lamp'], comet: ['꼬리 등불', 'lamp'], hammer: ['망치', 'exp-builder'], firework: ['큰 폭죽', 'star'], bomb: ['폭탄', 'star'], wisp: ['도깨비불', 'star'], skyStar: ['별똥별', 'star'] };
const UI_KB_PICTURE = { burst: 'bank', cannon: 'bank', lantern: 'lantern', villager: 'lost', fuse: 'flash', chain: 'flash', firework: 'flash', bomb: 'flash', skyStar: 'flash', wisp: 'wisp', hammer: 'forge', other: 'flash' };
// 그림을 그릴 수 없는 곳(테스트)에서는 선 아이콘
const uiKbGlyph = (id, name) => { const picture = cdxPicture(UI_KB_PICTURE[id] || ''); return picture ? `<img class="cdx-art" src="${picture}" alt="" draggable="false">` : icon(name); };
export function uiKitShareRows(byWeapon, limit = 6) {
  const rows = [];
  let all = 0;
  let rest = 0;
  for (const [id, row] of Object.entries(byWeapon || {})) {
    const dmg = Number(row && row.dmg) || 0;
    if (dmg <= 0) continue;
    all += dmg;
    const weapon = KIT_WEAPON_BY_ID[id] || (ITEM_BY_ID[id] && ITEM_BY_ID[id].legend ? ITEM_BY_ID[id] : null);
    const element = KIT_ELEMENT_BY_ID[id];
    const power = EMBER_BY_ID[id] || EMBER_BY_ID[id.replace(/^em-/, '')];
    if (weapon) rows.push({ id, name: weapon.name, glyph: uiKitIcon({ ...weapon, cat: 'weapon' }), dmg });
    else if (element) rows.push({ id, name: element.name, glyph: kiImg(element.icon), dmg, el: id });
    else if (power) rows.push({ id, name: power.name, glyph: uiKbGlyph(power.id, `em-${power.id}`), dmg });
    else if (UV_SOURCES[id]) rows.push({ id, name: UV_SOURCES[id][0], glyph: icon(UV_SOURCES[id][1]), dmg }); // v0.38 갯마을: 등대 불빛 · 거북의 장비
    else if (UI_KB_SOURCE[id]) rows.push({ id, name: UI_KB_SOURCE[id][0], glyph: uiKbGlyph(id, UI_KB_SOURCE[id][1]), dmg });
    else rest += dmg;
  }
  if (!all) return [];
  rows.sort((a, b) => b.dmg - a.dmg);
  for (const row of rows.slice(limit)) rest += row.dmg;
  const shown = rows.slice(0, limit).map(row => ({ ...row, pct: Math.round((row.dmg / all) * 100) })).filter(row => row.pct > 0);
  const pct = Math.round((rest / all) * 100);
  if (pct > 0) shown.push({ id: 'rest', name: '기타', glyph: uiKbGlyph('other', 'star'), pct });
  return shown;
}
export function uiKitShare(byWeapon, { id = '', fused = {} } = {}) {
  const rows = uiKitShareRows(byWeapon);
  if (!rows.length) return '';
  const name = row => (fused[row.id] ? fusedName(row.id, fused[row.id]) : row.name);
  const top = rows[0].pct;
  return `<section class="kb-share"${id ? ` id="${id}"` : ''} role="img" aria-label="${uiEsc(`무기별 피해: ${rows.map(row => `${name(row)} ${row.pct}%`).join(', ')}`)}">
      <h3 class="bag-head" aria-hidden="true">무기별 피해</h3>
      <ol aria-hidden="true">${rows.map(row => `<li${uiKbTint(row.el || fused[row.id])}><i>${fused[row.id] ? kiImg(KIT_WEAPON_BY_ID[row.id].icon, fused[row.id]) : row.glyph}</i><span>${uiEsc(name(row))}</span><em><u style="width:${Math.max(3, Math.round((row.pct / top) * 100))}%"></u></em><b>${row.pct}%</b></li>`).join('')}</ol>
    </section>`;
}

// ── 결과 화면의 가방: 요약의 items { id: 단계 } + evolutions [{ id, el }] ──
export const uiKitFusedOf = summary => Object.fromEntries((Array.isArray(summary && summary.evolutions) ? summary.evolutions : []).filter(entry => entry && entry.el).map(entry => [entry.id, entry.el]));
export function uiKitRunItems(summary) {
  const fused = uiKitFusedOf(summary);
  const out = [];
  for (const [id, raw] of Object.entries((summary && summary.items) || {})) {
    const def = KIT_WEAPON_BY_ID[id] || KIT_ELEMENT_BY_ID[id] || ITEM_BY_ID[id];
    const level = Number(raw) || 0;
    if (!def || level <= 0 || def.instant) continue;
    const el = def.cat === 'element' ? id : fused[id] || null;
    out.push({ id, cat: def.cat, icon: def.icon, el, fused: Boolean(fused[id]), plus: fused[id] ? Math.max(0, level - def.max) : 0, level: Math.min(level, def.max), max: def.max, name: fused[id] ? fusedName(id, fused[id]) : def.name, legend: uiIsLegend(def) });
  }
  const order = ['weapon', 'element', 'gear', 'lighthouse', 'caravan'];
  return out.sort((a, b) => order.indexOf(a.cat) - order.indexOf(b.cat) || Number(b.fused) - Number(a.fused));
}
export function uiKitRunBag(summary) {
  const list = uiKitRunItems(summary);
  if (!list.length) return '';
  const main = list.filter(item => item.cat === 'weapon');
  const rest = list.filter(item => item.cat !== 'weapon');
  const tile = item => `<span class="kb-tile${item.fused ? ' fused' : ''}"${uiKbTint(item.el)}><span class="kb-ic">${uiKitIcon(item, item.fused ? item.el : null)}</span><b>${uiKbTileName(item)}</b><span class="kb-lv">${uiKbLevel(item)}</span></span>`;
  // 무기가 많으면 두 줄로 나눈다: 여섯부터, 좁은 폰(--s)은 다섯부터
  const n = main.length;
  const half = Math.ceil(n / 2);
  const small = item => `<i class="bs-slot kb ${item.cat === 'element' ? 'e' : 'w'}"${uiKbTint(item.el)}>${uiKitIcon(item)}<span class="bs-pips">${Array.from({ length: Math.min(5, item.max) }, (_, i) => `<i${i < item.level ? ' class="on"' : ''}></i>`).join('')}</span></i>`;
  return `<section class="run-kit" id="result-bag" role="img" aria-label="${uiEsc(`이번 판 무기: ${list.map(item => `${item.name} ${uiKbWord(item)}`).join(', ')}`)}">
      <div class="kb-grid" style="--n:${n > 5 ? half : n};--s:${n > 4 ? half : n}" aria-hidden="true">${main.map(tile).join('')}</div>${rest.length ? `<span class="rk-rest" aria-hidden="true">${rest.map(small).join('')}</span>` : ''}
    </section>`;
}

// ── 도감 진화 표: 속성마다 이름 앞에 붙는 말과 하는 일(여섯 줄) + 무기 줄 × 속성 여섯. 만들어 본 짝은 켜진다 ──
export const uiKitFusionTotal = () => KIT_WEAPONS.length * KIT_ELEMENTS.length;
export function uiKitCodexFusions(found) {
  const lit = (found && found.fusions) || {};
  const items = (found && found.items) || {};
  const rows = KIT_WEAPONS.map(def => {
    const n = KIT_ELEMENTS.filter(el => lit[`${def.id}:${el.id}`]).length;
    const known = n > 0 || items[def.id];
    return `<li class="kx-row${known ? '' : ' unseen'}" aria-label="${uiEsc(`${def.name}, 진화 ${n}/${KIT_ELEMENTS.length}`)}"><i class="kx-w" aria-hidden="true">${kiImg(def.icon)}</i><b aria-hidden="true">${uiEsc(def.name)}</b><span class="kx-els" aria-hidden="true">${KIT_ELEMENTS.map(el => `<i class="${lit[`${def.id}:${el.id}`] ? 'on' : ''}"${uiKbTint(el.id)}>${kiImg(el.icon)}</i>`).join('')}</span></li>`;
  }).join('');
  const key = KIT_ELEMENTS.map(el => `<li${uiKbTint(el.id)}><i aria-hidden="true">${kiImg(el.icon)}</i><b>${uiEsc(el.pre)}</b><span>${uiEsc(el.fused)}</span></li>`).join('');
  return `<ul class="kx-key">${key}</ul><ul class="kx-list">${rows}</ul>`;
}
export function uiKitCodexItems(found) {
  const items = (found && found.items) || {};
  const legends = Object.values(KIT_LEGENDS).map(id => ITEM_BY_ID[id]);
  const cell = def => `<li class="kb-tile${items[def.id] ? '' : ' unseen'}"${def.cat === 'element' ? uiKbTint(def.id) : ''}><span class="kb-ic" aria-hidden="true">${uiKitIcon(def)}</span><b>${uiEsc(def.name)}</b></li>`;
  const group = (title, list) => `<li class="kx-group"><span class="cx-char">${title}</span><ul class="kb-grid">${list.map(cell).join('')}</ul></li>`;
  return `<ul class="cx-groups">${group('무기', [...KIT_WEAPONS, ...legends])}${group('속성', KIT_ELEMENTS)}${group('장비', ITEMS.filter(item => item.cat === 'gear'))}${group('마을', ITEMS.filter(item => item.cat === 'lighthouse' || item.cat === 'caravan'))}</ul>`;
}
// ── 캐릭터 정보: 들고 시작하는 무기와 전설은 움직이는 그림으로, 주워 쓰는 무기는 칸으로(아직 안 산 것은 그림자 + 값). v0.39 함께 쓰는 무기는 없다.
// entries = growth.forgeWeapons(profile, char) ──
export function uiKitCharWeapons(entries) {
  const known = id => KIT_WEAPON_BY_ID[id] || ITEM_BY_ID[id];
  const price = entry => `<small class="kb-cost"><i aria-hidden="true">${uiShardIcon()}</i>${uiCount(entry.cost)}</small>`; // 아직 안 산 무기의 대장간 값
  const big = entry => {
    const def = known(entry.id);
    const secret = entry.state === 'unknown';
    const pic = kaHas(entry.id) ? `<canvas class="kc-art" data-art="${uiEsc(entry.id)}"></canvas>` : `<span class="kc-icon">${uiKitIcon({ ...def, cat: 'weapon' })}</span>`;
    const what = secret ? GROWTH_COPY.forge.where.legend : def.what || def.desc || '';
    return `<li class="kb-info small${secret ? ' unseen' : ''}" data-item="${uiEsc(entry.id)}" data-seal="${entry.state}"><span class="kc-pic" aria-hidden="true">${pic}</span>
        <div class="kb-side"><p class="kb-name"><b>${secret ? '???' : uiEsc(def.name)}</b>${entry.legend ? '<em class="iw-legend">전설</em>' : ''}${entry.state === 'sale' ? price(entry) : ''}${uiKbStars(entry.star)}</p><p class="kb-what">${uiEsc(what)}</p></div></li>`;
  };
  const tile = entry => {
    const def = known(entry.id);
    const shut = entry.state !== 'open';
    return `<li class="kb-tile${shut ? ' unseen' : ''}" data-item="${uiEsc(entry.id)}" data-seal="${entry.state}"><span class="kb-ic" aria-hidden="true">${uiKitIcon({ ...def, cat: 'weapon' }, null, shut ? 0 : forgeLook(entry.star))}</span><b>${uiEsc(def.name)}</b>${shut ? price(entry) : uiKbStars(entry.star)}</li>`;
  };
  const first = entries.filter(entry => known(entry.id).signature || entry.legend);
  const rest = entries.filter(entry => !first.includes(entry));
  return `<section class="info-weapons" aria-label="기본 무기"><h3>기본 무기</h3><ul class="kb-infos">${first.filter(entry => !entry.legend).map(big).join('')}</ul></section>
    <section class="info-weapons" aria-label="주워 쓰는 무기"><h3>주워 쓰는 무기 <small>${rest.filter(entry => entry.state === 'open').length}/${rest.length}</small></h3><ul class="kb-grid">${rest.map(tile).join('')}</ul></section>
    <section class="info-weapons" aria-label="전설 무기"><h3>전설 무기</h3><ul class="kb-infos">${first.filter(entry => entry.legend).map(big).join('')}</ul></section>`;
}

// 상자에서 바로 얻은 것(화면 위 한 줄): "팽이 3단계 · 피해 48 → 60"
export const uiKitGainText = reward => (reward.awake ? `${reward.name} 각성!` : reward.plus ? `${reward.name} +${reward.plus}` : reward.isNew ? `${reward.name} 획득!` : `${reward.name} ${reward.level}단계`);
