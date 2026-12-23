// v0.19 아이템 UI 조각(순수 마크업): 레벨업 등불 카드, HUD 가방 줄, 가방 화면, 무기별 처치 몫, 상자 열림, 도감 목록.
// 데이터 계약은 docs/design/afterlight-v019-stage1.md §4·§5.2·§4.8. 이벤트 연결·타이머·DOM 갱신은 ui.js가 맡는다.
// 종류(무기·장비·등대·구조대·즉시·진화·선물)마다 색(ITEM_CATS)·띠 이름·받침 모양이 다르다. 카드 글은 짧은 명사구.
// 글꼴(Noto Sans KR 부분 글꼴)에 → ✓ ★ ● ○ ♥ ✕가 없다: 화살표·갖춤·별·단계 점은 글자 대신 아이콘·CSS 모양으로 그린다.
import { ITEM_CATS, ITEMS, ITEM_BY_ID, EVOLUTIONS, EVOLUTIONS_B, EVOLUTION_BY_WEAPON, VILLAGE_SLOTS, evolutionOf } from '../core/items.js';
import { FOUND_MONSTERS, MONSTER_NAMES, formatTime, josa } from '../save.js';
import { ICONS, UI_ICON_ALIAS, icon, faceSvg } from './icons.js';
import { GROWTH_COPY } from '../core/growthCopy.js';
import { EMBER_BY_ID } from '../core/embers.js';
// v0.23 처음 보는 것 카드와 도감이 한 표를 읽는다(PM 추가 지시 1: 새 도감 화면을 만들지 않고 이 도감에 잇는다)
import { UI_MEET_CARDS, UI_MEET_RULE_ORDER, uiMeetCard, uiMeetLit, uiMeetArt } from './meetCards.js';

export const uiEsc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

// 띠 글(PM 결정: 즉시 아이템은 "즉시"). items.js ITEM_CATS의 색은 그대로 쓴다.
export const UI_CAT_LABEL = { weapon: '무기', gear: '장비', lighthouse: '등대', caravan: '구조대', instant: '즉시', evolution: '진화', gift: '선물' };
// 우두머리 이름(작가 제안·PM 결정: "큰 나방" 대신 "나방 대장")
// v0.21 우두머리 3(큰 멧돼지)의 이름은 작가 글(GROWTH_COPY.eliteNames)에서
export const UI_ELITE_NAMES = { moth: '나방 대장', lump: '잿덩이 대장', burr: '밤송이 대장', ...GROWTH_COPY.eliteNames };
// 글 사이에 끼우는 작은 화살표·갖춤 아이콘(글꼴에 →·✓가 없다)
export const uiArrow = () => `<i class="ic-arrow" aria-hidden="true">${icon('arrow')}</i>`;
export const uiCheck = () => `<i class="ic-check" aria-hidden="true">${icon('check')}</i>`;

// "~로/~으로": 받침이 없거나 ㄹ 받침이면 "로"(피오로·다올로), 그 밖의 받침은 "으로"(도담으로).
export function uiToward(word) {
  const w = String(word || '');
  const code = w.charCodeAt(w.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${w}로`;
  const final = code % 28;
  return `${w}${final === 0 || final === 8 ? '로' : '으로'}`;
}

// v0.21 글틀 채우기(작가 글 GROWTH_COPY): "{who}{이/가} 떨궈." 같은 틀의 {열쇠}를 값으로 바꾼다.
// {이/가}·{을/를}·{은/는}·{과/와}·{으로/로}는 바로 앞 글자의 받침으로 고른다(작가가 조사째 고쳐 쓸 수 있게). 모르는 열쇠는 그대로 둔다.
export function uiFill(template, vars = {}) {
  let out = '';
  for (const part of String(template ?? '').split(/(\{[^{}]+\})/)) {
    const key = part.length > 2 && part[0] === '{' && part[part.length - 1] === '}' ? part.slice(1, -1) : null;
    if (key === null) {
      out += part;
    } else if (key.includes('/')) {
      const [withFinal, without] = key.split('/');
      const code = out.charCodeAt(out.length - 1) - 0xac00;
      const final = code >= 0 && code <= 11171 ? code % 28 : 0;
      // ㄹ 받침 + "으로/로"는 "로"(다올로)
      out += final && !(withFinal === '으로' && final === 8) ? withFinal : without;
    } else {
      out += key in vars ? String(vars[key]) : part;
    }
  }
  return out;
}

// v0.21 전설 무기(카드·가방·결과·대장간): 항목에 legend가 있거나 아이템 정의가 전설이면
export const uiIsLegend = item => Boolean(item && (item.legend || (ITEM_BY_ID[item.id] && ITEM_BY_ID[item.id].legend)));

// ── v0.21 봉인 무기 보이기(가방 · 가방 줄 · 캐릭터 정보 · 대장간이 같이 쓴다) ──
// 봉인(대장간에서 아직 안 풂)은 자물쇠 · 흐림. 찾았으면(봉인 상자를 등대에 맡김) 이름과 "대장간에서 풀면 판에 나와.",
// 못 찾았으면 어디서 나오나(작가 forge.where). 전설은 찾기 전까지 그림자 · 이름 "???"(무엇이 나올지 궁금하게, 도감의 못 본 진화와 같은 표시)
export function uiSealedLook(id, found) {
  const F = GROWTH_COPY.forge;
  const U = GROWTH_COPY.ui;
  const legend = uiIsLegend({ id });
  const secret = legend && !found;
  return {
    found: Boolean(found),
    legend,
    secret,
    name: secret ? U.secret : (ITEM_BY_ID[id] ? ITEM_BY_ID[id].name : String(id || '')),
    word: found ? F.found : F.unknown,
    line: found ? U.sealedFound : legend ? F.where.legend : F.where.seal,
  };
}
export const uiLockMark = () => `<i class="ic-lock" aria-hidden="true">${icon('lock')}</i>`;

// 선물 띠·가방에 쓰는 짧은 주민 이름("보리의 선물")
export const UI_GIVER_NAMES = { bori: '보리', dodam: '도담', rang: '랑', nuri: '누리', neoul: '너울' };
// 옛 카드 kind → 종류(코어가 cat을 주지 않을 때)
const UI_KIND_CAT = { evolve: 'evolution', gift: 'gift', goldGift: 'gift', wick: 'instant' };
// 그림이 없을 때 종류별로 대신 쓰는 아이콘
const UI_CAT_ICON = { weapon: 'split', gear: 'flint', lighthouse: 'tower', caravan: 'people', instant: 'star', evolution: 'star', gift: 'heart' };
export const UI_CAT_ORDER = ['weapon', 'gear', 'lighthouse', 'caravan', 'instant', 'evolution', 'gift'];

// 카드·보상·가방 항목의 종류. cat이 있으면 그대로, 없으면 옛 kind → 아이템 정의 → 무기 표시 순으로 짐작한다.
export function uiCatOf(card) {
  if (!card) return 'caravan';
  if (ITEM_CATS[card.cat]) return card.cat;
  if (UI_KIND_CAT[card.kind]) return UI_KIND_CAT[card.kind];
  if (card.id === 'rest') return 'instant';
  if (String(card.id || '').startsWith('evo:')) return 'evolution';
  const def = ITEM_BY_ID[card.id];
  if (def) return def.cat;
  if (card.weapon || card.kind === 'xform' || card.experiment || card.experiments) return 'weapon';
  return 'caravan';
}

// 종류 띠 글: 무기 · 장비 · 등대 · 구조대 · 즉시 · 진화 · "보리의 선물"
export function uiCatLabel(cat, card = null) {
  if (cat === 'gift') {
    const who = card && UI_GIVER_NAMES[card.from];
    return who ? `${who}의 선물` : UI_CAT_LABEL.gift;
  }
  return UI_CAT_LABEL[cat] || (ITEM_CATS[cat] ? ITEM_CATS[cat].label : '');
}

const uiIconName = name => (name && (ICONS[name] ? name : ICONS[UI_ICON_ALIAS[name]] ? UI_ICON_ALIAS[name] : null)) || null;
// v0.21 그림 팀이 새 그림(재화 엽전 'shard' · 훈련 'train-<id>' · 건물 'building-<id>')을 넣으면 그것을, 아직이면 있는 그림을 쓴다
export const uiIconOr = (name, fallback) => icon(uiIconName(name) || fallback);
export const uiShardIcon = () => uiIconOr('shard', 'star');
// 아이템 그림: icon → id → 진화 그림 → 종류 기본 그림 순으로 찾는다(하트로 떨어지지 않게)
export function uiItemIconName(item, cat = null) {
  if (!item) return UI_CAT_ICON[cat] || 'star';
  const evoWeapon = item.weapon || (String(item.id || '').startsWith('evo:') ? item.id.slice(4) : null);
  return uiIconName(item.icon) || uiIconName(item.id) || (evoWeapon ? uiIconName(`evo-${evoWeapon}`) : null) || UI_CAT_ICON[cat || uiCatOf(item)] || 'star';
}
export const uiItemIcon = (item, cat = null) => icon(uiItemIconName(item, cat));
// v0.27 진화한 무기의 그림: 고른 갈래(item.form 'a' | 'b')의 것
const uiEvoIconName = item => uiIconName(item.form === 'b' ? `evoB:${item.id}` : `evo-${item.id}`);

// 최대 단계: 카드 max → 아이템 정의 → 0(모름)
const uiMaxOf = item => (Number.isFinite(item?.max) && item.max > 0 ? item.max : Number.isFinite(ITEM_BY_ID[item?.id]?.max) ? ITEM_BY_ID[item.id].max : 0);

// 단계 변화. 새로 얻으면 "새 무기!"·"새 장비!"·"새로!", 오르면 "2→3단계"(화살표는 아이콘), 마지막 단계면 뒤에 "최대!".
// 즉시·선물은 단계가 없다(null). 진화는 "진화!". text는 읽기 도우미용 글(화살표 없이), html은 화면용 마크업, step은 검사용 열쇠.
export function uiLevelInfo(card, cat = uiCatOf(card)) {
  if (cat === 'instant' || cat === 'gift') return null;
  if (cat === 'evolution') return { cls: 'evo', text: '진화!', html: '진화!', step: 'evo' };
  const max = uiMaxOf(card);
  const level = Math.max(1, Math.round(card.level || 1));
  const fresh = card.isNew === true || (card.isNew !== false && level === 1);
  if (fresh) {
    const word = cat === 'weapon' ? '새 무기!' : cat === 'gear' ? '새 장비!' : '새로!';
    return { cls: 'new', text: word, html: `<i class="lv-star"></i>${word}`, step: 'new', level, max };
  }
  const top = max > 0 && level >= max;
  return {
    cls: top ? 'max' : 'up', level, max, top, step: `${level - 1}-${level}`,
    text: `${level - 1}단계에서 ${level}단계${top ? ', 최대' : ''}`,
    html: `${level - 1}${uiArrow()}${level}단계${top ? '<b class="lv-top">최대!</b>' : ''}`,
  };
}

// 진화 짝: 장비 카드(evoFor)가 어느 무기와 짝인지. 무기 이름(없으면 빈 글)
export const uiPairName = card => (card && card.evoFor && ITEM_BY_ID[card.evoFor] ? ITEM_BY_ID[card.evoFor].name : '');

// 진화 카드의 원래 무기 id(evo.weapon 또는 id "evo:무기")
const uiEvoWeaponOf = card => (card.evo && card.evo.weapon) || (String(card.id || '').startsWith('evo:') ? card.id.slice(4) : null);

// 한 번 카드의 표(양옆 홈, 가운데 절취선). 색은 CSS(currentColor·변수)가 칠한다.
const UI_TICKET = '<svg class="lc-ticket-bg" viewBox="0 0 76 52" aria-hidden="true" preserveAspectRatio="none"><path d="M7 1.5h62a5.5 5.5 0 0 1 5.5 5.5v12.2a6.8 6.8 0 0 0 0 13.6V45a5.5 5.5 0 0 1-5.5 5.5H7A5.5 5.5 0 0 1 1.5 45V32.8a6.8 6.8 0 0 0 0-13.6V7A5.5 5.5 0 0 1 7 1.5Z"/><path class="lc-perf" d="M20 6v40"/></svg>';

// v0.20 설명 글: 작가가 아직 안 채운 칸(null·빈 글)은 숨긴다
export const uiTextOf = value => (typeof value === 'string' && value.trim() ? value.trim() : '');
// 읽어 주기 글: 조각을 ". "로 잇되, 이미 문장부호(. ! ? …)로 끝난 조각 뒤에는 띄어쓰기만
export const uiSentences = parts => parts.filter(Boolean).reduce((text, part) => (text ? `${text}${/[.!?…]$/.test(text) ? ' ' : '. '}${part}` : part), '');
// 수치 한 줄: "지금 수치 → 고른 뒤 수치"(화살표는 아이콘). 지금 수치가 없으면(새로 얻음) 고른 뒤 수치만.
export function uiNumbers(now, next) {
  const a = uiTextOf(now);
  const b = uiTextOf(next);
  if (!b) return { html: '', text: '', both: false };
  if (!a || a === b) return { html: `<b class="ln-next">${uiEsc(b)}</b>`, text: b, both: false };
  return { html: uiStatDiff(a, b), text: `지금 ${a}, 고르면 ${b}`, both: true };
}

// 수치 줄의 "지금 → 고른 뒤"를 짧게: " · "로 나뉜 항목을 이름(숫자를 뺀 글)으로 짝짓는다.
// 그대로인 항목은 한 번만, 숫자만 바뀐 항목은 "피해 16 → 20", 모양이 바뀐 항목은 "지금 → 고른 뒤", 새 항목은 굵게(없어진 항목은 뺀다).
// 예) "3갈래 · 한 발 피해 7" → "5갈래 · 한 발 피해 7" = "3 → 5갈래 · 한 발 피해 7"
const uiStatKey = seg => seg.replace(/[\d.,×%+−-]+/g, '#').replace(/\s+/g, ' ').trim();
// 글과 숫자를 번갈아 자른다: "피해 16" → ["피해 ", "16", ""]
const uiStatTokens = seg => seg.split(/(\d+(?:\.\d+)?)/);
function uiStatDiff(now, next) {
  const before = new Map(now.split(' · ').map(seg => [uiStatKey(seg), seg]));
  return next.split(' · ').map(seg => {
    const old = before.get(uiStatKey(seg));
    if (old === seg) return `<span class="ln-seg ln-same">${uiEsc(seg)}</span>`;
    if (!old) return `<span class="ln-seg"><b class="ln-next">${uiEsc(seg)}</b></span>`;
    const x = uiStatTokens(old);
    const y = uiStatTokens(seg);
    // 글 조각이 모두 같으면 바뀐 숫자만 "지금 → 고른 뒤"
    if (x.length === y.length && x.every((part, i) => i % 2 === 1 || part === y[i])) {
      return `<span class="ln-seg ln-diff">${y.map((part, i) => (i % 2 === 0 || part === x[i] ? uiEsc(part) : `<span class="ln-now">${uiEsc(x[i])}</span>${uiArrow()}<b class="ln-next">${uiEsc(part)}</b>`)).join('')}</span>`;
    }
    return `<span class="ln-seg ln-diff"><span class="ln-now">${uiEsc(old)}</span>${uiArrow()}<b class="ln-next">${uiEsc(seg)}</b></span>`;
  }).join('');
}

// ── 레벨업 카드 한 장(v0.20 세로 목록의 넓은 줄): [작은 등불(종류 받침)] [종류 띠 · 이름 · 단계 변화]
// 아래로 설명(desc, 없으면 이번 단계 한 줄) · 수치(지금 → 고른 뒤, 없으면 이번 단계 한 줄) · 진화 짝/진화 준비.
// 금빛 창의 띠는 세 말만 쓴다(검토 회의 P0-4): 진화 · ○○의 선물 · 덤. 색·받침은 종류 그대로다.
// ctx.gear: 지금 가진 장비 id 모음(진화 준비 판단)
export function uiCardMarkup(card, index, ctx = {}) {
  const cat = uiCatOf(card);
  const gold = Boolean(card.gold);
  // v0.21 전설 무기: 금빛 테두리(.legend), 종류 띠는 "전설", 처음 나오면 단계 자리에 "전설 무기!"(작가 GROWTH_COPY.cards)
  const legend = cat === 'weapon' && uiIsLegend(card);
  let lv = uiLevelInfo(card, cat);
  if (legend && lv && lv.step === 'new') lv = { ...lv, text: GROWTH_COPY.cards.legendNew, html: `<i class="lv-star"></i>${uiEsc(GROWTH_COPY.cards.legendNew)}` };
  const tag = legend ? GROWTH_COPY.cards.legendBand : gold && cat !== 'evolution' && cat !== 'gift' ? '덤' : uiCatLabel(cat, card);
  const pair = cat === 'gear' ? uiPairName(card) : '';
  const evoMate = cat === 'weapon' && lv && lv.top && EVOLUTION_BY_WEAPON[card.id];
  const ready = Boolean(evoMate && ctx.gear && ctx.gear.has(evoMate.gear));
  const evoWeapon = cat === 'evolution' ? uiEvoWeaponOf(card) : null;
  const evoFrom = evoWeapon && ITEM_BY_ID[evoWeapon]
    ? `<span class="lc-evo-from" aria-hidden="true">${icon(uiItemIconName(ITEM_BY_ID[evoWeapon], 'weapon'))}</span>`
    : '';
  const face = cat === 'gift' && card.from ? `<span class="lc-face">${faceSvg(card.from)}</span>` : '';
  const plate = lv ? `<span class="lc-lv ${lv.cls}" data-step="${lv.step}">${lv.html}</span>` : '';
  const glass = cat === 'instant'
    ? `<span class="lc-ticket">${UI_TICKET}${uiItemIcon(card, cat)}</span>`
    : `<span class="lc-cap"></span><span class="lc-glass"><span class="lc-flame"></span>${uiItemIcon(card, cat)}</span><span class="lc-base"></span>`;
  const desc = uiTextOf(card.desc);
  const line = uiTextOf(card.line);
  const nums = uiNumbers(card.nowDetail, card.detail);
  // 작가 §5.5: 이름 줄 → 이번 단계 한 줄 → 수치(작은 글씨) → 설명. 설명은 자리가 남을 때만(올리는 카드의 "지금 → 고른 뒤" 수치가
  // 있으면 빼고, 그 설명은 가방에서 본다) 두 줄까지
  const showDesc = desc && !nums.both;
  const body = [
    line ? `<span class="lc-line">${uiEsc(line)}</span>` : '',
    nums.html ? `<span class="lc-nums">${nums.html}</span>` : '',
    showDesc ? `<span class="lc-desc">${uiEsc(desc)}</span>` : '',
  ].join('');
  const badge = pair
    ? `<span class="lc-pair"><i class="lp-star"></i>${uiEsc(pair)}<span class="lp-evo"> 진화</span> 짝</span>`
    : ready ? '<span class="lc-pair ready"><i class="lp-star"></i>진화 준비!</span>' : '';
  // 전설 이름이 비면 작가 글(GROWTH_COPY.legends)
  const name = card.name || (legend && GROWTH_COPY.legends[card.id] ? GROWTH_COPY.legends[card.id].name : '');
  const label = uiSentences([`${index + 1}번 ${gold ? '금빛 ' : ''}카드, ${tag}`, name, lv ? lv.text : '', line, nums.text, showDesc ? desc : '', pair ? `${pair} 진화 짝` : '', ready ? '진화 준비' : '']);
  const cls = ['lantern-card', `cat-${cat}`, gold ? 'gold' : '', legend ? 'legend' : '', lv ? `lv-${lv.cls}` : '', pair || ready ? 'has-pair' : '', ready ? 'evo-ready' : '', showDesc ? 'has-desc' : '', cat === 'gift' ? 'gift' : '',
    // 선물 카드: 띠 색은 선물, 받침 모양은 선물이 바꾸는 종류(effectCat)
    cat === 'gift' && UI_CAT_LABEL[card.effectCat] ? `eff-${card.effectCat}` : ''].filter(Boolean).join(' ');
  return `<button class="${cls}" type="button" style="--i:${index}" data-card="${uiEsc(card.id)}" data-cat="${cat}" aria-label="${uiEsc(label)}">
      <span class="lc-lamp" aria-hidden="true">${glass}${evoFrom}${face}</span>
      <span class="lc-body" aria-hidden="true">
        <span class="lc-head"><span class="lc-tag">${uiEsc(tag)}</span><b class="lc-name">${uiEsc(name)}</b>${plate}</span>
        ${body}${badge}
      </span>
      <kbd class="lc-key" aria-hidden="true">${index + 1}</kbd>
    </button>`;
}

// ── HUD 가방 줄(§4.8): 무기 4칸(큰 칸, 단계 점) + 장비 4칸(작은 칸). 진화 준비 = 금빛 맥박, 진화함 = 별 테.
// 아직 없는 무기는 흐린 그림자로 자리를 보여 준다(모을 것이 넷이라는 것). 빈 장비 칸은 점선 동그라미.
// v0.21 무기는 5단계(장비는 3단계): 점 다섯은 조금 작게(.p5) 그려 칸 폭 안에 든다
const uiPips = (level, max) => {
  const n = Math.min(5, max);
  return n > 0 ? `<span class="bs-pips${n >= 5 ? ' p5' : ''}">${Array.from({ length: n }, (_, i) => `<i${i < level ? ' class="on"' : ''}></i>`).join('')}</span>` : '';
};
const uiLevelWord = item => (item.evolved ? '진화 완료' : item.level > 0 ? `${item.level}단계` : '아직 없음');

// v0.21 무기 칸은 넷(items.WEAPON_SLOTS)인데 캐릭터 무기는 전설까지 다섯: 가진 무기 → 열린 무기 → 봉인 무기 차례로 넷을 고르고,
// 보이는 순서는 무기 차례(ITEMS) 그대로 둔다(새 무기를 얻어도 칸이 크게 뒤섞이지 않게)
// v0.22 cap: 시험 칸이 있으면 셋(가진 무기가 넷이면 넷 — 그때만 칸이 다섯이 된다)
export function uiStripWeapons(list, cap = 4) {
  const all = (Array.isArray(list) ? list : []).filter(Boolean);
  if (all.length <= cap) return all;
  const rank = item => ((item.level || 0) > 0 ? 0 : item.sealed ? 2 : 1);
  const keep = new Set(all.map((item, i) => [rank(item), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, cap).map(([, i]) => i));
  return all.filter((_, i) => keep.has(i));
}

// v0.22 강화 ★에 따른 무기 칸 테두리(설계 §6 "동·은·금"): ★1~2 동 · ★3~4 은 · ★5 금
export const uiStarClass = star => {
  const n = Math.max(0, Math.round(Number(star) || 0));
  return n >= 5 ? 'st-g' : n >= 3 ? 'st-s' : n >= 1 ? 'st-b' : '';
};

// opts.trialTag: 시험 칸 꼬리표 글(v0.22, 작가 v22.trial.tag — bag.js는 v22copy.js를 읽지 않으므로 ui.js가 넘긴다)
export function uiBagStripModel(items, opts = {}) {
  // v0.22 시험 칸(hud.items.trial = { id, level }): 무기 칸 끝에 봉인 띠를 두른 칸. 무기 목록에 같은 무기가 있으면 거기서는 뺀다.
  // 칸은 모두 넷(가진 무기 → 시험 칸 → 열린 · 봉인 무기)이고, 가진 무기가 이미 넷일 때만 다섯째 칸이 된다(좁은 폭은 칸을 줄인다: wide)
  const trial = items && items.trial && items.trial.id ? items.trial : null;
  const regular = (items && Array.isArray(items.weapons) ? items.weapons : []).filter(item => item && !(trial && item.id === trial.id));
  const ownedN = regular.filter(item => (item.level || 0) > 0).length;
  const weapons = uiStripWeapons(regular, trial ? Math.max(3, Math.min(4, ownedN)) : 4);
  const gear = (items && Array.isArray(items.gear) ? items.gear : []).filter(item => item && item.level > 0).slice(0, 4);
  const slot = (item, kind) => {
    // 봉인 무기 칸은 자물쇠만(이 판에는 나오지 않는다. 무엇인지는 가방 화면에서)
    if (kind === 'w' && item.sealed) return `<i class="bs-slot w none sealed" data-item="${uiEsc(item.id)}">${icon('lock')}</i>`;
    const max = uiMaxOf(item);
    const level = Math.max(0, item.level || 0);
    const cls = ['bs-slot', kind, level <= 0 ? 'none' : '', item.evoReady && !item.evolved ? 'ready' : '', item.evolved ? 'evolved' : '', kind === 'w' && uiIsLegend(item) ? 'legend' : '', kind === 'w' ? uiStarClass(item.star) : ''].filter(Boolean).join(' ');
    const glyph = item.evolved && uiEvoIconName(item) ? icon(uiEvoIconName(item)) : uiItemIcon(item, kind === 'w' ? 'weapon' : 'gear');
    return `<i class="${cls}" data-item="${uiEsc(item.id)}">${glyph}${item.evolved ? '' : uiPips(level, max)}</i>`;
  };
  // 시험 칸: 무기 그림 + 단계 점 + 아래쪽 봉인 띠(빨강 · 금 종이 띠)
  const trialDef = trial ? ITEM_BY_ID[trial.id] : null;
  const trialLevel = trial ? Math.max(1, Math.round(Number(trial.level) || 1)) : 0;
  const trialSlot = trial
    ? `<i class="bs-slot w trial${uiIsLegend({ id: trial.id }) ? ' legend' : ''}" data-item="${uiEsc(trial.id)}" data-trial="1">${uiItemIcon(trialDef || { id: trial.id }, 'weapon')}<i class="bs-band" aria-hidden="true"></i>${uiPips(trialLevel, uiMaxOf(trialDef || { id: trial.id }))}</i>`
    : '';
  const empty = Array.from({ length: Math.max(0, 4 - gear.length) }, () => '<i class="bs-slot g empty"></i>').join('');
  // v0.27 이번 판에 고른 불씨 능력(많아야 셋): 줄 끝에 불빛 칩
  const powers = Array.isArray(opts.powers) ? opts.powers : [];
  const embers = powers.length ? `<i class="bs-sep"></i><span class="bs-group bs-embers">${powers.map(p => `<i class="bs-slot em" data-ember="${uiEsc(p.id)}">${icon(`em-${p.id}`)}</i>`).join('')}</span>` : '';
  const html = `<span class="bs-group bs-weapons">${weapons.map(item => slot(item, 'w')).join('')}${trialSlot}</span><i class="bs-sep"></i><span class="bs-group bs-gear">${gear.map(item => slot(item, 'g')).join('')}${empty}</span>${embers}`;
  const owned = [...weapons.filter(item => item.level > 0), ...gear];
  const ready = weapons.filter(item => item.evoReady && !item.evolved).map(item => item.name);
  const trialWord = trial ? `, ${opts.trialTag || '시험'} ${trialDef ? trialDef.name : trial.id} ${trialLevel}단계` : '';
  const label = `가방 열기. ${owned.length ? owned.map(item => `${uiIsLegend(item) ? `${GROWTH_COPY.forge.legend} ` : ''}${item.name} ${uiLevelWord(item)}`).join(', ') : '아직 빈 가방'}${trialWord}${ready.length ? `. 진화 준비: ${ready.join(', ')}` : ''}`;
  return { html, label: powers.length ? `${label}. 불씨 능력 ${powers.map(p => p.name).join(', ')}` : label, key: uiBagKey(items), ready: ready.length > 0, empty: !weapons.length && !gear.length && !trial, wide: weapons.length + (trial ? 1 : 0) > 4 };
}

// 가방 줄을 다시 그릴지 가르는 열쇠(매 프레임 부르므로 글만 짧게 잇는다)
export function uiBagKey(items) {
  let key = '';
  for (const list of [items && items.weapons, items && items.gear]) {
    if (!Array.isArray(list)) continue;
    for (const item of list) if (item) key += `${item.id}:${item.level || 0}${item.evoReady ? 'r' : ''}${item.evolved ? (item.form === 'b' ? 'f' : 'e') : ''}${item.star ? `*${item.star}` : ''}${item.sealed ? 's' : ''}|`;
    key += '/';
  }
  // v0.22 시험 칸
  if (items && items.trial && items.trial.id) key += `t:${items.trial.id}:${items.trial.level || 1}`;
  return key;
}

// ── 무기별 처치 몫: 처치 원인(byCause) → 아이템. 원인 이름이 아이템 id와 같으면 그대로 쓴다. 모르는 원인은 "그 밖"으로 묶는다 ──
export const UI_CAUSE_ITEM = {
  shot: 'split', star: 'split', firefly: 'firefly', orbit: 'orbit', meteor: 'meteor', meteorShower: 'meteor',
  trail: 'silk', burn: 'silk', silk: 'silk', loop: 'blaze', ember: 'blaze', blaze: 'blaze', pool: 'blaze',
  ice: 'iceField', shard: 'iceField', zap: 'zapField', thunder: 'zapField',
  turret: 'turret', phoenix: 'turret', mine: 'mine', fire: 'mine', chainMine: 'mine', totem: 'totem', beacon: 'totem', scarecrow: 'scarecrow',
  cannon: 'cannon', tail: 'tailLantern', comet: 'tailLantern',
  flare: 'burst', // v0.26 등대 불길로 탄 나방은 등대 몫
};
// 아이템이 아닌 원인(이름·그림)
const UI_CAUSE_EXTRA = { burst: ['등대', 'tower', 'lighthouse'], lantern: ['등롱', 'lamp', 'lighthouse'], hammer: ['망치', 'exp-builder', 'weapon'], villager: ['주민', 'people', 'caravan'], skyStar: ['별똥별', 'star', 'lighthouse'] };
// v0.27 불씨 능력의 처치 원인 'em-<능력>'(core/emberRun.js)
const uiCauseEmber = cause => (cause.startsWith('em-') ? EMBER_BY_ID[cause.slice(3)] : null);

export function uiCauseShare(byCause, limit = 4) {
  const totals = new Map();
  let all = 0;
  for (const [cause, raw] of Object.entries(byCause || {})) {
    const count = Number(raw);
    if (!Number.isFinite(count) || count <= 0) continue;
    all += count;
    const id = ITEM_BY_ID[cause] ? cause : UI_CAUSE_ITEM[cause] || (UI_CAUSE_EXTRA[cause] || uiCauseEmber(cause) ? cause : 'other');
    totals.set(id, (totals.get(id) || 0) + count);
  }
  if (!all) return [];
  const rows = [...totals.entries()].filter(([id]) => id !== 'other').sort((a, b) => b[1] - a[1]);
  const shown = rows.slice(0, limit);
  const rest = all - shown.reduce((sum, [, n]) => sum + n, 0);
  const entry = (id, count) => {
    const power = uiCauseEmber(id);
    if (power) return { id, count, name: power.name, icon: id, cat: 'ember', pct: Math.max(1, Math.round((count / all) * 100)) };
    const item = ITEM_BY_ID[id];
    const extra = UI_CAUSE_EXTRA[id];
    return { id, count, name: item ? item.name : extra ? extra[0] : '나머지', icon: item ? uiItemIconName(item, item.cat) : extra ? extra[1] : 'star', cat: item ? item.cat : extra ? extra[2] : 'other', pct: Math.round((count / all) * 100) };
  };
  const list = shown.map(([id, count]) => entry(id, count));
  if (rest > 0) list.push({ ...entry('other', rest), name: '나머지' });
  return list;
}

export function uiShareMarkup(byCause, { id = '', limit = 4, title = '이번 판 처치' } = {}) {
  const rows = uiCauseShare(byCause, limit);
  if (!rows.length) return '';
  const label = `${title}: ${rows.map(row => `${row.name} ${row.pct}%`).join(', ')}`;
  return `<section class="kill-share"${id ? ` id="${id}"` : ''} role="img" aria-label="${uiEsc(label)}">
      <p class="ks-title" aria-hidden="true">${uiEsc(title)}</p>
      <ol class="ks-rows" aria-hidden="true">${rows.map(row => `<li class="ks-row cat-${row.cat}"><i class="ks-icon">${icon(row.icon)}</i><span class="ks-name">${uiEsc(row.name)}</span><span class="ks-bar"><em style="width:${Math.max(3, row.pct)}%"></em></span><b class="ks-pct">${row.pct}%</b></li>`).join('')}</ol>
    </section>`;
}

// ── 가방 화면(멈춤 안 탭): 종류별 묶음. 항목마다 그림·이름·단계 점, 지금 효과·다음 단계(최대면 "최대"), 무기는 진화 짝 ──
const uiOwnedGear = items => new Set((items.gear || []).filter(item => item.level > 0).map(item => item.id));
const uiCharOf = hud => (['pio', 'daol', 'dodam'].includes(hud?.character) ? hud.character : 'pio');

// v0.21 봉인 무기 줄: 자물쇠 · 흐림 · 찾음/못 찾음 + 한 줄(대장간에서 풀면 판에 나와 / 어디서 나오나). 못 찾은 전설은 그림자 · "???"
function uiSealedRow(item, ctx) {
  const look = uiSealedLook(item.id, ctx.found && ctx.found.has(item.id));
  const legendTag = look.legend ? `<em class="bg-tag legend">${uiEsc(GROWTH_COPY.forge.legend)}</em>` : '';
  const cls = ['bg-item', 'cat-weapon', 'sealed', look.secret ? 'secret' : '', look.legend ? 'legend' : ''].filter(Boolean).join(' ');
  return `<li class="${cls}" data-item="${uiEsc(item.id)}" data-seal="${look.found ? 'found' : 'unknown'}" data-info="${uiEsc(item.id)}" role="button" tabindex="0" aria-label="${uiEsc(`${look.name}, 설명 보기`)}">
      <span class="bg-icon" aria-hidden="true">${uiItemIcon(item, 'weapon')}${uiLockMark()}</span>
      <div class="bg-body">
        <p class="bg-top"><b class="bg-name">${uiEsc(look.name)}</b>${legendTag}<em class="bg-tag sealed">${uiLockMark()}<span class="sr-only">${uiEsc(GROWTH_COPY.ui.sealed)} </span>${uiEsc(look.word)}</em></p>
        <p class="bg-line sealed-line"><span>${uiEsc(look.line)}</span></p>
      </div>
    </li>`;
}

function uiBagRow(item, cat, ctx) {
  if (cat === 'weapon' && item.sealed) return uiSealedRow(item, ctx);
  const max = uiMaxOf(item);
  const level = Math.max(0, item.level || 0);
  const none = level <= 0;
  const evo = cat === 'weapon' ? evolutionOf(item.id, item.form || 'a') : null;
  const other = evo && !item.evolved && item.evoAlt ? item.evoAlt : ''; // v0.27 아직 안 고른 무기: 둘째 진화 이름도 함께
  const evoNames = evo ? (other ? `${evo.name} 또는 ${other}` : evo.name) : '';
  const ready = Boolean(item.evoReady && !item.evolved);
  const top = max > 0 && level >= max;
  const pips = max > 0 && !item.evolved ? `<span class="bg-pips" role="img" aria-label="${max}단계 중 ${level}단계">${Array.from({ length: max }, (_, i) => `<i${i < level ? ' class="on"' : ''}></i>`).join('')}</span>` : '';
  let tag = '';
  if (item.evolved) tag = '<em class="bg-tag evolved">진화 완료</em>';
  else if (ready) tag = '<em class="bg-tag ready">진화 준비!</em>';
  else if (none) tag = '<em class="bg-tag none">아직 없음</em>';
  // v0.21 전설 무기: 금빛 테두리 + "전설" 꼬리표(진화가 없다)
  const legend = cat === 'weapon' && uiIsLegend(item);
  if (legend) tag = `<em class="bg-tag legend">${uiEsc(GROWTH_COPY.forge.legend)}</em>${tag}`;
  // 장비: 이 캐릭터의 어느 무기와 짝인지
  let pair = '';
  if (cat === 'gear') {
    const mate = EVOLUTIONS.find(entry => entry.gear === item.id && entry.char === ctx.char);
    if (mate && ITEM_BY_ID[mate.weapon]) pair = `<em class="bg-tag pair"><i class="lp-star"></i>${uiEsc(ITEM_BY_ID[mate.weapon].name)} 진화 짝</em>`;
  }
  const lines = [];
  // v0.20 설명: 무엇을 하는지(desc) 한 줄, 단계 줄 아래에 그 단계 수치(detail · nextDetail). 빈칸은 숨긴다.
  const desc = uiTextOf(item.desc);
  const value = (text, num) => `<span class="bg-v"><span>${uiEsc(text)}</span>${uiTextOf(num) ? `<span class="bg-num">${uiEsc(uiTextOf(num))}</span>` : ''}</span>`;
  if (item.evolved && evo) {
    const evoDesc = uiTextOf(item.evoDesc) || uiTextOf(evo.desc);
    lines.push(`<p class="bg-line"><span class="bg-k">지금</span>${value(evo.line, '')}</p>`);
    if (evoDesc && evoDesc !== evo.line) lines.push(`<p class="bg-desc evo">${uiEsc(evoDesc)}</p>`);
  } else {
    if (desc) lines.push(`<p class="bg-desc">${uiEsc(desc)}</p>`);
    if (!none && item.line) lines.push(`<p class="bg-line"><span class="bg-k">지금</span>${value(item.line, item.detail)}</p>`);
    if (item.next) lines.push(`<p class="bg-line next"><span class="bg-k">${none ? '얻으면' : '다음'}</span>${value(item.next, item.nextDetail)}</p>`);
    else if (top) lines.push('<p class="bg-line next max"><span class="bg-k">다음</span><span>최대</span></p>');
  }
  // 진화 짝: 짝 장비 그림 + 이름 + 갖춤(아이콘) 또는 "아직", 화살표 뒤에 진화 이름. 준비되면 받는 곳을 귀띔한다.
  if (evo && !item.evolved) {
    const gearId = item.evoGear || evo.gear;
    const gear = ITEM_BY_ID[gearId];
    const has = ctx.gear.has(gearId);
    const gearName = gear ? gear.name : gearId;
    lines.push(`<p class="bg-evo${ready ? ' ready' : ''}" aria-label="${uiEsc(`진화 짝 ${gearName}, ${has ? '갖춤' : '아직'}. 진화하면 ${evoNames}`)}"><span class="bg-k" aria-hidden="true">진화 짝</span><span class="bg-recipe" aria-hidden="true"><span class="bg-need${has ? ' ok' : ''}"><i class="bg-mini">${icon(uiItemIconName(gear || { id: gearId }, 'gear'))}</i>${uiEsc(gearName)}${has ? uiCheck() : '<small class="bg-not">아직</small>'}</span>${uiArrow()}<b>${uiEsc(evoNames)}</b></span></p>`);
    const evoDesc = uiTextOf(item.evoDesc);
    if (evoDesc && !other) lines.push(`<p class="bg-desc evo">${uiEsc(evo.name)}: ${uiEsc(evoDesc)}</p>`);
    if (ready) lines.push('<p class="bg-help">상자나 금빛 귀환에서 진화</p>');
  }
  const glyph = item.evolved && uiEvoIconName(item) ? icon(uiEvoIconName(item)) : uiItemIcon(item, cat);
  const name = item.evolved && evo ? `${uiEsc(evo.name)}<small>${uiEsc(item.name)}에서 진화</small>` : uiEsc(item.name);
  // v0.22 시험 칸 꼬리표 · 강화 별(★가 있을 때만, 글꼴에 ★가 없어 아이콘)
  const trialTag = item.trial ? `<em class="bg-tag trial">${uiEsc(ctx.trialTag || '시험')}</em>` : '';
  const star = cat === 'weapon' ? Math.max(0, Math.round(Number(item.star) || 0)) : 0;
  const stars = star ? `<span class="bg-stars stars" role="img" aria-label="강화 별 ${star}">${Array.from({ length: 5 }, (_, i) => `<i class="st${i < star ? ' on' : ''}">${icon('star')}</i>`).join('')}</span>` : '';
  const cls = ['bg-item', `cat-${cat}`, none ? 'none' : '', ready ? 'ready' : '', item.evolved ? 'evolved' : '', legend ? 'legend' : '', item.trial ? 'trial' : '', uiStarClass(star)].filter(Boolean).join(' ');
  // 누르면 설명 카드(v0.22 §8.2): 줄 전체가 단추. 읽기 도우미는 줄 글을 그대로 읽고 끝에 "설명 보기"
  return `<li class="${cls}" data-item="${uiEsc(item.id)}" data-info="${uiEsc(item.id)}" role="button" tabindex="0" aria-describedby="bag-info-hint">
      <span class="bg-icon" aria-hidden="true">${glyph}</span>
      <div class="bg-body">
        <p class="bg-top"><b class="bg-name">${name}</b>${pips}${tag}${trialTag}${stars}${pair}</p>
        ${lines.join('')}
      </div>
    </li>`;
}

function uiGiftRow(item) {
  const who = UI_GIVER_NAMES[item.from] || '';
  return `<li class="bg-item cat-gift" data-item="${uiEsc(item.id)}">
      <span class="bg-icon" aria-hidden="true">${item.from ? `<span class="bg-face">${faceSvg(item.from)}</span>` : uiItemIcon(item, 'gift')}</span>
      <div class="bg-body">
        <p class="bg-top"><b class="bg-name">${uiEsc(item.name)}</b>${who ? `<em class="bg-tag gift">${uiEsc(who)}의 선물</em>` : ''}</p>
        ${item.line ? `<p class="bg-line"><span>${uiEsc(item.line)}</span></p>` : ''}
      </div>
    </li>`;
}

function uiEvoRow(item) {
  const evo = evolutionOf(item.id, item.form || 'a');
  if (!evo) return '';
  return `<li class="bg-item cat-evolution evolved" data-item="${uiEsc(evo.id)}">
      <span class="bg-icon" aria-hidden="true">${icon(uiItemIconName(evo, 'evolution'))}</span>
      <div class="bg-body">
        <p class="bg-top"><b class="bg-name">${uiEsc(evo.name)}</b><em class="bg-tag evolved">${uiEsc(item.name)}에서 진화</em></p>
        <p class="bg-line"><span>${uiEsc(evo.line)}</span></p>
      </div>
    </li>`;
}

// opts.found: 이 판 캐릭터의 찾은 봉인 무기 id(판 시작 때 프로필 + 이 판에 맡긴 것, ui.setRunSeals) — 봉인 무기 줄의 찾음/못 찾음
// v0.22 opts.trialItem: 시험 칸 무기(가방 항목 모양, ui.js가 itemInfo.uiTrialItem으로 만든다) · opts.trialTag · opts.tapHint(맨 위 한 줄)
export function uiBagView(hud, opts = {}) {
  const items = hud && hud.items;
  if (!items) return '<p class="bag-empty">비어 있음</p>';
  const ctx = { gear: uiOwnedGear(items), char: uiCharOf(hud), found: opts.found instanceof Set ? opts.found : new Set(Array.isArray(opts.found) ? opts.found : []), trialTag: opts.trialTag || '' };
  const owned = list => (Array.isArray(list) ? list.filter(item => item && item.level > 0) : []);
  const group = (cat, title, rows, extra = '') => (rows.length ? `<section class="bag-group cat-${cat}" data-group="${cat}"><h3 class="bag-head"><i class="bag-dot"></i>${uiEsc(title)}${extra}</h3><ul class="bag-list">${rows.join('')}</ul></section>` : '');
  // v0.21 봉인 무기는 무기 묶음 끝에(이 판에 얻을 수 있는 무기가 먼저). v0.22 시험 칸 무기는 열린 무기 뒤(같은 무기의 봉인 줄 대신)
  const trial = opts.trialItem && opts.trialItem.id ? { ...opts.trialItem, trial: true, sealed: false } : null;
  const weaponList = (items.weapons || []).filter(item => item && !(trial && item.id === trial.id));
  const weapons = [...weaponList.filter(item => !item.sealed), ...(trial ? [trial] : []), ...weaponList.filter(item => item.sealed)].map(item => uiBagRow(item, 'weapon', ctx));
  const gearList = owned(items.gear);
  const gear = gearList.map(item => uiBagRow(item, 'gear', ctx));
  const gearNote = `<small class="bag-count">${gearList.length}/4</small>`;
  const lighthouse = owned(items.lighthouse).map(item => uiBagRow(item, 'lighthouse', ctx));
  const caravan = owned(items.caravan).map(item => uiBagRow(item, 'caravan', ctx));
  // v0.27 등대 · 구조대는 합쳐서 네 종류까지(items.VILLAGE_SLOTS): 앞에 나오는 묶음 머리에 한 번만 적는다
  const villageNote = `<small class="bag-count">${lighthouse.length ? '구조대와' : '등대와'} 합쳐 ${lighthouse.length + caravan.length}/${VILLAGE_SLOTS}종류</small>`;
  const special = [...(items.weapons || []).filter(item => item.evolved).map(uiEvoRow), ...(Array.isArray(items.gifts) ? items.gifts : []).map(uiGiftRow)].filter(Boolean);
  const share = uiShareMarkup(hud.byCause, { id: 'bag-share', limit: 5, title: '이번 판 처치' });
  // v0.27 이번 판의 불씨 능력: 맨 위에(판의 성격을 정하는 것)
  const powers = hud.embers && Array.isArray(hud.embers.powers) ? hud.embers.powers : [];
  const emberRows = powers.map(p => `<li class="bag-ember" data-ember="${uiEsc(p.id)}"><span class="bg-icon" aria-hidden="true">${icon(`em-${p.id}`)}</span><div class="bg-body"><p class="bg-top"><b class="bg-name">${uiEsc(p.name)}</b></p><p class="bg-line"><span>${uiEsc(p.line)}</span></p><p class="bg-desc">${uiEsc(p.tip)}</p></div></li>`);
  const hint = opts.tapHint ? `<p class="bag-hint" id="bag-info-hint"><i aria-hidden="true">${icon('info')}</i>${uiEsc(opts.tapHint)}</p>` : '';
  return `${group('ember', '불씨 능력', emberRows)}${hint}${group('weapon', '무기', weapons)}
    ${gear.length ? group('gear', '장비', gear, gearNote) : `<section class="bag-group cat-gear" data-group="gear"><h3 class="bag-head"><i class="bag-dot"></i>장비${gearNote}</h3><p class="bag-none">비어 있음</p></section>`}
    ${group('lighthouse', '등대', lighthouse, villageNote)}
    ${group('caravan', '구조대', caravan, lighthouse.length ? '' : villageNote)}
    ${group('evolution', '받은 것', special)}
    ${share}`;
}

// ── 상자 열림(§5.2): 그림이 룰렛처럼 돌다가 멈추고, 보상 카드와 큰 "받기". 금빛 상자는 보상 셋까지, 진화 보상은 축하 연출 ──
const UI_REEL_POOL = ITEMS.filter(item => !item.instant).map(item => uiItemIconName(item, item.cat));
export const UI_REEL_STEPS = 10;
function uiReel(reward, index) {
  const pool = UI_REEL_POOL.length ? UI_REEL_POOL : ['star'];
  const strip = Array.from({ length: UI_REEL_STEPS }, (_, i) => pool[(i * 7 + index * 5 + 3) % pool.length]);
  strip.push(uiItemIconName(reward, uiCatOf(reward)));
  return `<span class="cs-reel" aria-hidden="true"><span class="cs-strip">${strip.map(name => `<i>${icon(name)}</i>`).join('')}</span></span>`;
}

// 보상 한 줄의 단계 글(읽기 도우미용 text, 화면용 html)
export function uiRewardLevel(reward) {
  const cat = reward.kind === 'evolution' ? 'evolution' : reward.kind === 'instant' ? 'instant' : uiCatOf(reward);
  if (cat === 'evolution') return { text: '진화!', html: '진화!' };
  if (cat === 'instant') return { text: '', html: '' };
  const lv = uiLevelInfo(reward, cat);
  return lv ? { text: lv.text, html: lv.html } : { text: '', html: '' };
}
// 진화 보상의 한 줄: "반딧불이 도깨비 반딧불로 진화했어!"(작가 문장)
export function uiEvoSentence(reward) {
  if (reward.choice) return uiTextOf(reward.line); // v0.27 갈래는 바로 뒤 창에서 고른다: 두 이름만 보인다
  const weaponId = (reward.evo && reward.evo.weapon) || (String(reward.id || '').startsWith('evo:') ? reward.id.slice(4) : null);
  const weapon = weaponId && ITEM_BY_ID[weaponId] ? ITEM_BY_ID[weaponId].name : '';
  const name = reward.name || (weaponId && EVOLUTION_BY_WEAPON[weaponId] ? EVOLUTION_BY_WEAPON[weaponId].name : '');
  return weapon && name ? `${weapon}${josa(weapon, '이', '가')} ${uiToward(name)} 진화했어요!` : `${name} 진화!`;
}

export function uiChestMarkup(chest) {
  const gold = Boolean(chest && chest.gold);
  const rewards = (chest && Array.isArray(chest.rewards) ? chest.rewards : []).slice(0, 3);
  const hasEvo = rewards.some(reward => reward.kind === 'evolution' || uiCatOf(reward) === 'evolution');
  const slots = rewards.map((reward, i) => {
    const cat = reward.kind === 'evolution' ? 'evolution' : reward.kind === 'instant' ? 'instant' : uiCatOf(reward);
    const lv = uiRewardLevel(reward);
    const line = cat === 'evolution' ? uiEvoSentence(reward) : reward.line;
    // v0.20: 무엇을 하는지(desc)와 받은 단계 수치(detail). 빈칸은 숨긴다.
    const desc = uiTextOf(reward.desc);
    const detail = uiTextOf(reward.detail);
    return `<div class="chest-slot cat-${cat}${cat === 'evolution' ? ' evo' : ''}" style="--i:${i}" data-reward="${uiEsc(reward.id)}">
        ${uiReel(reward, i)}
        <div class="cs-card">
          <span class="lc-tag cs-tag">${uiEsc(uiCatLabel(cat, reward))}</span>
          <b class="cs-name">${uiEsc(reward.name || '')}</b>
          ${lv.html ? `<span class="cs-lv">${lv.html}</span>` : ''}
          ${line ? `<span class="cs-line">${uiEsc(line)}</span>` : ''}
          ${desc ? `<span class="cs-desc">${uiEsc(desc)}</span>` : ''}
          ${detail ? `<span class="cs-num">${uiEsc(detail)}</span>` : ''}
        </div>
      </div>`;
  }).join('');
  const title = gold ? '금빛 상자' : '상자';
  const label = `상자 보상: ${rewards.map(reward => {
    const head = [reward.name, uiRewardLevel(reward).text].filter(Boolean).join(' ');
    const detail = uiTextOf(reward.detail);
    return detail ? `${head}, ${detail}` : head;
  }).join(', ')}`;
  return `<div class="chest-panel">
      <p class="chest-title" id="chest-title">${title}</p>
      <p class="chest-sub" id="chest-sub" aria-hidden="true">상자 여는 중…</p>
      <div class="chest-art" aria-hidden="true">
        <i class="chest-rays"></i>
        <svg class="chest-svg" viewBox="0 0 96 72"><g class="chest-lid"><path d="M10 30a38 22 0 0 1 76 0v4H10Z"/><path class="chest-band" d="M44 8.4h8V34h-8Z"/></g><path class="chest-body" d="M10 34h76v32a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4Z"/><path class="chest-band" d="M44 34h8v36h-8Z"/><rect class="chest-lock" x="42" y="38" width="12" height="11" rx="2.4"/></svg>
      </div>
      <div class="chest-rewards count-${rewards.length}${hasEvo ? ' has-evo' : ''}">${slots}</div>
      <p class="chest-sr" id="chest-sr" aria-live="polite"></p>
      <button class="primary chest-claim" id="chest-claim" type="button" disabled aria-label="${uiEsc(`받기. ${label}`)}">받기</button>
    </div>`;
}

// v0.27 도감 진화 24칸: 무기마다 첫째 · 둘째가 나란히(열쇠는 save.js FOUND_EVOLUTIONS와 같다: 무기 · '무기:b')
const UI_FOUND_EVOS = EVOLUTIONS.flatMap(item => { const second = EVOLUTIONS_B.find(other => other.weapon === item.weapon); return second ? [[item.weapon, item], [`${item.weapon}:b`, second]] : [[item.weapon, item]]; });
// ── 도감(시작 화면): 진화 24 · 몬스터 · 아이템(한 번 제외). 아직 못 본 것은 "???"(진화는 만드는 법을 귀띔한다) ──
const UI_FOUND_ITEMS = ITEMS.filter(item => !item.instant);
const UI_CHAR_NAME = { pio: '피오', daol: '다올', dodam: '도담' };
export function uiFoundCounts(profile) {
  const found = profile && profile.found;
  const count = (map, ids) => ({ lit: ids.filter(id => map && map[id]).length, total: ids.length });
  return {
    evolutions: count(found && found.evolutions, UI_FOUND_EVOS.map(([key]) => key)),
    monsters: count(found && found.monsters, FOUND_MONSTERS),
    items: count(found && found.items, UI_FOUND_ITEMS.map(item => item.id)),
  };
}
export const uiFoundLine = counts => `진화 ${counts.evolutions.lit}/${counts.evolutions.total} · 몬스터 ${counts.monsters.lit}/${counts.monsters.total} · 아이템 ${counts.items.lit}/${counts.items.total}`;

// v0.23 도감(PM 추가 지시 1): 처음 보는 것 카드 글을 이 도감에 잇는다. 카드와 도감은 meetCards.js 한 표(UI_MEET_CARDS)를 읽는다.
// - "규칙과 물건" 칸을 하나 더한다(사람 · 등대 · 규칙 · 물건 · 판 중 사건, 나루 것은 본 것만).
// - 몬스터 칸은 한 줄씩: 만난 것은 이름 · 무엇 · 어떻게(카드와 같은 글), 못 만난 것은 "???" · "아직 못 만났어".
//   만났다 = 프로필 기록(found.monsters, 지난 판에 쓰러뜨림) 또는 본 카드(opts.seen). 규칙은 본 카드 또는 프로필 흔적(meetCards.uiMeetLit).
// opts: seen(본 카드 { 열쇠: true }) · char(어떻게 줄을 고를 캐릭터) · meetOn(처음 보는 것 설명 켜짐, 있으면 칸 머리에 스위치)
export const UI_MEET_UNSEEN = '아직 못 만났어요';
function uiCodexMeetRow(key, lit, char, cat, fallbackName = '', fallbackIcon = 'moth') {
  const card = uiMeetCard(key, char);
  const name = card ? card.name : fallbackName;
  if (!lit) return `<li class="cx-item cx-row cat-${cat}" data-meet="${uiEsc(key)}"><i class="cx-glyph" aria-hidden="true">${icon('question')}</i><span class="cx-text"><b>???</b><span class="cx-what">${UI_MEET_UNSEEN}</span></span></li>`;
  const art = card ? uiMeetArt(card) : icon(fallbackIcon);
  const lines = card ? `<span class="cx-what">${uiEsc(card.what)}</span><span class="cx-how">${uiEsc(card.how)}</span>` : '';
  return `<li class="cx-item cx-row lit cat-${cat}" data-meet="${uiEsc(key)}"><i class="cx-glyph" aria-hidden="true">${art}</i><span class="cx-text"><b>${uiEsc(name)}</b>${lines}</span></li>`;
}
export function uiCodexMeetCounts(profile, seen = {}) {
  const found = (profile && profile.found) || {};
  const rules = UI_MEET_RULE_ORDER.filter(key => UI_MEET_CARDS[key] && (UI_MEET_CARDS[key].group !== 'ferry' || uiMeetLit(key, profile, seen)));
  const monsterLit = kind => Boolean((found.monsters && found.monsters[kind]) || (seen && seen[kind]));
  return {
    rules: { keys: rules, lit: rules.filter(key => uiMeetLit(key, profile, seen)).length, total: rules.length },
    monsters: { lit: FOUND_MONSTERS.filter(monsterLit).length, total: FOUND_MONSTERS.length, isLit: monsterLit },
  };
}

export function uiCodexView(profile, opts = {}) {
  const found = (profile && profile.found) || {};
  const seen = opts.seen && typeof opts.seen === 'object' ? opts.seen : {};
  const char = opts.char || 'pio';
  const counts = uiFoundCounts(profile);
  const meet = uiCodexMeetCounts(profile, seen);
  const cell = (lit, glyph, name, sub, cat) => `<li class="cx-item${lit ? ' lit' : ''} cat-${cat}"><i class="cx-glyph" aria-hidden="true">${lit ? icon(glyph) : icon('question')}</i><span class="cx-text"><b>${lit ? uiEsc(name) : '???'}</b>${sub ? `<small>${uiEsc(sub)}</small>` : ''}</span></li>`;
  const evolutions = ['pio', 'daol', 'dodam'].map(char => {
    const rows = UI_FOUND_EVOS.filter(([, item]) => item.char === char).map(([key, item]) => {
      const lit = Boolean(found.evolutions && found.evolutions[key]);
      const recipe = `${ITEM_BY_ID[item.weapon]?.name || item.weapon} + ${ITEM_BY_ID[item.gear]?.name || item.gear}`;
      return cell(lit, uiItemIconName(item, 'evolution'), item.name, recipe, 'evolution');
    }).join('');
    return `<li class="cx-sub"><span class="cx-char">${UI_CHAR_NAME[char]}</span><ul class="cx-grid">${rows}</ul></li>`;
  }).join('');
  const rules = meet.rules.keys.map(key => uiCodexMeetRow(key, uiMeetLit(key, profile, seen), char, UI_MEET_CARDS[key].group)).join('');
  const monsters = FOUND_MONSTERS.map(kind => uiCodexMeetRow(kind, meet.monsters.isLit(kind), char, 'monster', MONSTER_NAMES[kind] || kind, uiIconName(kind) || 'moth')).join('');
  const items = UI_CAT_ORDER.filter(cat => UI_FOUND_ITEMS.some(item => item.cat === cat)).map(cat => {
    const rows = UI_FOUND_ITEMS.filter(item => item.cat === cat).map(item => cell(Boolean(found.items && found.items[item.id]), uiItemIconName(item, cat), item.name, '', cat)).join('');
    return `<li class="cx-sub"><span class="cx-char cat-${cat}">${ITEM_CATS[cat].label}</span><ul class="cx-grid">${rows}</ul></li>`;
  }).join('');
  const rec = (profile && profile.records) || {};
  const chars = (profile && profile.characters) || {};
  const charRows = ['pio', 'daol', 'dodam'].map(id => {
    const c = chars[id] || {};
    const text = !c.runs ? '아직 안 함'
      : c.clears ? `${c.runs}판 · 새벽 ${c.clears}번${c.fastestDawn != null ? ` · 가장 빠른 새벽 ${formatTime(c.fastestDawn)}` : ''}`
      : `${c.runs}판 · 새벽은 아직`;
    return `<li><b>${UI_CHAR_NAME[id]}</b><span>${uiEsc(text)}</span></li>`;
  }).join('');
  // 처음 보는 것 설명 켜기/끄기(판 밖에서도 바꿀 수 있게. 멈춤 설정과 같은 값)
  const toggle = typeof opts.meetOn === 'boolean'
    ? `<button class="switch cx-meet-switch" id="codex-meet-toggle" type="button" role="switch" data-meet-toggle="1" aria-checked="${opts.meetOn}"><span>새 적 안내</span><i class="knob" aria-hidden="true"></i></button>`
    : '';
  return `<section class="cx-block" data-codex="records"><h3 class="cx-head">기록</h3>
      <div class="records" aria-label="기록">
        <span><b>${formatTime(rec.fastestDawn)}</b>가장 빠른 새벽</span>
        <span><b>${rec.goldReturns || 0}번</b>가장 많은 금빛</span>
        <span><b>×${rec.maxBurstKills || 0}</b>가장 큰 폭발</span>
      </div>
      <ul class="cx-chars">${charRows}</ul>
    </section>
    <section class="cx-block" data-codex="rules"><h3 class="cx-head">규칙과 물건 <small>${meet.rules.lit}/${meet.rules.total}</small></h3>${toggle}<ul class="cx-list">${rules}</ul></section>
    <section class="cx-block" data-codex="monsters"><h3 class="cx-head">몬스터 <small>${meet.monsters.lit}/${meet.monsters.total}</small></h3><ul class="cx-list">${monsters}</ul></section>
    <section class="cx-block" data-codex="evolutions"><h3 class="cx-head">진화 <small>${counts.evolutions.lit}/${counts.evolutions.total}</small></h3><ul class="cx-groups">${evolutions}</ul></section>
    <section class="cx-block" data-codex="items"><h3 class="cx-head">아이템 <small>${counts.items.lit}/${counts.items.total}</small></h3><ul class="cx-groups">${items}</ul></section>`;
}
