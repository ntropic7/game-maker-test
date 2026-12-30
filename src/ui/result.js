// 결과 화면·시작 화면 조각(순수 함수). 이벤트 연결과 스크롤은 ui.js가 맡는다.
// v0.19 1탄 완성판: 캐릭터가 곧 출발 단추다(피오 탄막 · 다올 장판 · 도담 설치).
// v0.21 결과 화면(설계 §6)은 위에서 아래로, 그리고 이 차례로 차오른다:
//   얼마나 갔나(막 · 시간) → 받은 엽전(항목별로 하나씩) → 마을 식구 +N · 열린 건물 → 찾은 봉인 → 랭크 도장 → 다음 목표 한 줄
//   그 아래 진 까닭 한 줄 · 도전 과제 · 새로 발견 · 이번 판 가방 · 무기별 처치 · 상자·등롱 · 도감 · 질문.
//   단추 둘(마을로 · 다시 출동)은 시트 아래에 붙어 늘 보인다(살 게 있으면 마을로가 금빛 점으로 빛난다).
import { formatTime } from '../save.js';
import { ITEM_BY_ID, evolutionOf } from '../core/items.js';
import { GROWTH_COPY } from '../core/growthCopy.js';
import { affordableCount, evoState, forgeWeapons, trainCost } from '../growth.js';
import { icon, uiCharFace } from './icons.js';
import { cdxPicture } from '../render/codexArt.js';
import { ptBust } from '../render/portraitArt.js';
import { uiCount, uiEsc, uiGx, uiItemIcon, uiItemIconName, uiShareMarkup, uiFoundCounts, uiFoundLine, uiToward, uiFill, uiIsLegend, uiShardIcon, UI_CAT_ORDER } from './bag.js';
import { uiStartShopRow } from './startShop.js';
import { uiAchieveNew, uiNodeName, uiStepPick, uiStepName, uiStepGain, uiStepHard, uiStepUpBlock } from './meta.js';
import { EMBER_BY_ID } from '../core/embers.js';
import { uiV22Text } from './v22copy.js';
import { KIT_ELEMENT_BY_ID, KIT_WEAPON_BY_ID } from '../core/kit.js';
import { kiImg } from '../render/kitIcon.js';
import { uiKitFusedOf, uiKitRunBag, uiKitShare } from './kitBag.js';
import { uiKitIcon } from './kitCards.js';
import { vnBossName, vnGate } from './villageNames.js';
import { UV_BOSSES, UV_NEXT, uvRunStats, uvWhere } from './voyageCopy.js';

// 조사 도우미는 bag.js에 있다(상자 문장도 쓴다). 예전처럼 여기서도 꺼내 쓸 수 있게 내보낸다.
export { uiToward };

// 판 끝의 다섯 질문. 앞의 셋은 그 판에 맞는 것(처음 하는 밤 · 갯마을의 첫 밤 · 2단계부터), 뒤의 둘은 늘 같다.
// 뜻이 바뀌면 id를 새로 쓴다(판 기록 비교). x3 문구는 v0.14부터 그대로다. r1은 v0.35(배를 모는 것이 아니라 들이받는 것을 묻는다), d1 · d2는 v0.36(오너 테스트 #13)
const UI_ASK_WEAPON = Object.freeze({ id: 'd1', kind: 'yn', text: '진화한 무기가 시원했나요?' });
const UI_ASK_ELEMENT = Object.freeze({ id: 'd2', kind: 'yn', text: '속성마다 차이가 느껴졌나요?' });
const UI_SURVEY_HEAD = Object.freeze({
  first: Object.freeze([{ id: 'z3', kind: 'yn', text: '이야기가 이해됐나요?' }, UI_ASK_WEAPON, UI_ASK_ELEMENT]),
  shore: Object.freeze([{ id: 'b1', kind: 'yn', text: '과수원 마을과 많이 다르다고 느꼈나요?' }, { id: 'r1', kind: 'yn', text: '해적선을 들이받아 부수는 게 재미있었나요?' }, UI_ASK_WEAPON]),
  step: Object.freeze([{ id: 'a1', kind: 'yn', text: '전 단계와 다르다고 느꼈나요?' }, UI_ASK_WEAPON, UI_ASK_ELEMENT]),
});
const UI_SURVEY_SAME = Object.freeze([
  { id: 'b4', kind: 'pick', text: '난이도는 어땠나요?', choices: [['easy', '쉬움'], ['right', '적당함'], ['hard', '어려움']] },
  { id: 'x3', kind: 'yn', text: '바로 한 판 더 하고 싶나요?' },
]);
export const uiSurveyFor = summary => [...UI_SURVEY_HEAD[uiSummaryStep(summary) > 1 ? 'step' : summary.night === 'shore' ? 'shore' : 'first'], ...UI_SURVEY_SAME];
// 답이 그 질문의 형식에 맞을 때만 답한 것으로 센다.
export const uiSurveyAnswered = (answers, survey) => survey.filter(q => (q.kind === 'yn'
  ? answers[q.id] === true || answers[q.id] === false
  : (q.choices || []).some(([value]) => value === answers[q.id]))).length;
// 질문 접기 줄의 글: 다 답했으면 고맙다는 말, 아니면 "질문 N개 답하기 (10초)". 결과 마크업과 ui.js(답할 때마다)가 같이 쓴다.
// 아주 좁은 화면(≤340)에서는 "답하기"를 감춰 개수 칩과 겹치지 않게 한다(글은 남아 읽기 도우미·복사에 그대로).
export const uiSurveyLabel = (answered, total) => (answered >= total ? '답변 완료' : `질문 ${total}개<span class="st-verb"> 답하기</span> <small>· 10초</small>`);

// ── 캐릭터 셋: id는 코어·저장(profile.characters)의 이름, exp는 출발할 때 넘기는 실험 id(피오는 없음) ──
// desc는 싸우는 방식 한 줄(작가 문장). 방식 꼬리표(탄막·장판·설치)가 "사격 없음" 같은 안내를 대신한다.
export const UI_CHARS = [
  { id: 'pio', exp: null, name: '피오', kind: '탄막', desc: '쉬지 않고 쏩니다' },
  { id: 'daol', exp: 'weaver', name: '다올', kind: '장판', desc: '지나간 길이 적을 태우고 탄을 막습니다' },
  { id: 'dodam', exp: 'builder', name: '도담', kind: '설치', desc: '포탑을 세워 싸웁니다' },
];
export const uiCharById = id => UI_CHARS.find(item => item.id === id || (item.exp && item.exp === id)) || UI_CHARS[0];
// 얼굴 그림은 옛 실험 id(weaver·builder)로 그린다
const uiCharArt = id => uiCharFace(uiCharById(id).exp || 'pio');

// 옛 실험(A 빛실 올가미 · B 불씨 심지)과 캐릭터의 실험 id. 설명 카드(intro.js)·판 기록 읽기에 쓴다.
export const UI_EXPERIMENTS = [
  { id: 'weaver', letter: '다올', label: '다올', kind: '장판', name: '다올 · 장판' },
  { id: 'builder', letter: '도담', label: '도담', kind: '설치', name: '도담 · 설치' },
  { id: 'thread', letter: 'A', name: '빛실 올가미' },
  { id: 'graze', letter: 'B', name: '불씨 심지' },
];
export const uiExpInfo = id => UI_EXPERIMENTS.find(item => item.id === id) || null;

// 판 기록(profile.history, 최근 20판)으로 센 캐릭터별 판 수. 실험이 없는 판은 피오 판이다.
export function uiExpRuns(profile) {
  const counts = { pio: 0, weaver: 0, builder: 0, thread: 0, graze: 0 };
  for (const entry of (profile && Array.isArray(profile.history) ? profile.history : [])) {
    if (!entry || typeof entry !== 'object') continue;
    const id = typeof entry.experiment === 'object' && entry.experiment ? entry.experiment.id : entry.experiment;
    if (!id) counts.pio += 1;
    else if (id in counts) counts[id] += 1;
  }
  return counts;
}

// 캐릭터별 기록: 저장의 characters(v0.19부터 쌓임)와 판 기록 수 중 큰 쪽(예전 판을 "처음"으로 보이지 않게)
export function uiCharRecord(profile, id) {
  const char = uiCharById(id);
  const saved = (profile && profile.characters && profile.characters[char.id]) || {};
  const history = uiExpRuns(profile)[char.exp || 'pio'] || 0;
  return { runs: Math.max(saved.runs || 0, history), clears: saved.clears || 0, fastestDawn: saved.fastestDawn ?? null, bestLevel: saved.bestLevel || 0, bestRank: UI_RANK_GRADES.includes(saved.bestRank) ? saved.bestRank : null, bestScore: saved.bestScore || 0 };
}
// 캐릭터 칸의 짧은 기록 두 줄: 새벽을 봤으면 "새벽 2번" / "최고 4:51", 아니면 "3판" / "최고 레벨 9". 처음이면 null.
export function uiCharRecordLines(record) {
  if (!record || !record.runs) return null;
  if (record.clears > 0) return [`클리어 ${record.clears}번`, record.fastestDawn != null ? `최고 ${formatTime(record.fastestDawn)}` : ''];
  return [`${record.runs}판`, record.bestLevel ? `최고 레벨 ${record.bestLevel}` : '클리어 없음'];
}

// 마지막으로 한 캐릭터(시작 화면이 처음 고른 채로 보여 줄 캐릭터)
export function uiLastChar(profile) {
  const history = profile && Array.isArray(profile.history) ? profile.history : [];
  for (let i = history.length - 1; i >= 0; i--) {
    const entry = history[i];
    if (!entry || typeof entry !== 'object') continue;
    const id = typeof entry.experiment === 'object' && entry.experiment ? entry.experiment.id : entry.experiment;
    return uiCharById(id || 'pio').id;
  }
  return 'pio';
}

// 출발 단추 데이터: 고른 밤(마을). 다올·도담은 실험 id를 넘기고, 처음 하는 캐릭터면 설명 카드를 먼저 연다(data-intro).
export function uiStartData(id, profile, path, opts = {}) {
  const char = uiCharById(id);
  const fresh = Boolean(char.exp) && !uiCharRecord(profile, char.id).runs;
  const night = opts.night || 'orchard';
  return `data-night="${night}" data-path="${path}" data-char="${char.id}"${char.exp ? ` data-experiment="${char.exp}"` : ''}${fresh ? ' data-intro="1"' : ''}${opts.step ? ` data-step="${opts.step}"` : ''}`; // v0.27 스테이지 단계
}

// ── 시작 화면: 캐릭터 고르기(세 칸) → 고른 캐릭터의 한 줄 + 출발 단추 → 스테이지 줄 → 도감 줄 ──
export function uiCharTiles(profile, selected) {
  return UI_CHARS.map(char => {
    const record = uiCharRecord(profile, char.id);
    const lines = uiCharRecordLines(record);
    const on = char.id === selected;
    const rec = lines
      ? `<span class="ct-rec">${lines.filter(Boolean).map(line => `<span>${uiEsc(line)}</span>`).join('')}</span>`
      : '<span class="ct-rec fresh"><i class="ct-star"></i>아직 안 함</span>';
    const label = `${char.name}, ${char.kind}. ${char.desc}. ${lines ? lines.filter(Boolean).join(', ') : '아직 안 함'}${record.bestRank ? `. 최고 랭크 ${record.bestRank}, ${record.bestScore}점` : ''}`;
    // v0.20 그 캐릭터의 최고 랭크: 작은 도장(글자만). v0.29 칸 오른쪽 위에, 무기 갈래(em)는 왼쪽 위에 앉는다(CSS). 아직 없으면 그리지 않는다
    const best = record.bestRank ? `<b class="ct-rank grade-${record.bestRank}">${record.bestRank}</b>` : '';
    return `<button class="char-tile char-${char.id}${on ? ' on' : ''}${lines ? '' : ' fresh'}" id="char-${char.id}" type="button" data-char="${char.id}" aria-pressed="${on}" aria-label="${uiEsc(label)}">
        <i class="ct-art" aria-hidden="true"><img src="${ptBust(char.id)}" alt=""></i>
        <span class="ct-plate"><span class="ct-name" aria-hidden="true">${uiEsc(char.name)}${best}<em>${uiEsc(char.kind)}</em></span>
        <span aria-hidden="true">${rec}</span></span>
      </button>`;
  }).join('');
}

// opts: night(고른 밤) · step(고른 단계, v0.27) · cart(담은 시작 아이템, v0.32). 차례: 캐릭터 한 줄 → 시작 아이템 → 단계 고르기 → 출동
export function uiStartBlock(profile, selected, opts = {}) {
  const char = uiCharById(selected);
  const night = opts.night || 'orchard';
  const step = Math.max(1, Number(opts.step) || 1);
  const sub = step > 1 ? `<small class="sb-sub">${uiEsc(`${uiStepHard(step, night)} · ${uiStepGain(step)}`)}</small>` : ''; // 단계 이름은 바로 위 칸에 있다
  // 캐릭터 정보(무기 넷 · 진화 · 요령)는 세 캐릭터 모두
  const info = `<button class="icon-button char-info" id="char-info" type="button" aria-label="${uiEsc(`${char.name} 정보 보기`)}">${icon('info')}</button>`;
  return `<p class="char-desc" id="char-desc"><b>${uiEsc(char.name)}</b>${uiEsc(char.desc)}</p>
      ${uiStepPick(profile, { night, step, char: char.id })}
      ${uiStartShopRow(opts.cart)}
      <div class="start-row">
        <button class="primary start-button start-char${sub ? ' has-sub' : ''}${step === 5 ? ' deep' : ''}" id="start-btn" type="button" ${uiStartData(char.id, profile, 'title', { night, step })}><span class="sb-main">${uiEsc(uiToward(char.name))} 출동<i aria-hidden="true">${icon('arrow')}</i></span>${sub}</button>
        ${info}
      </div>`;
}

// 도감 칸(누르면 도감 화면): 찾은 것 전부의 수. 진화 · 몬스터 · 아이템으로 나눈 수는 도감 안과 읽기 도우미 글에
export function uiCodexRow(profile) {
  const counts = uiFoundCounts(profile);
  const all = Object.values(counts).reduce((sum, part) => ({ lit: sum.lit + part.lit, total: sum.total + part.total }), { lit: 0, total: 0 });
  return `<button class="nav-tile codex-row" id="codex-btn" type="button" aria-label="${uiEsc(`도감 열기. ${uiFoundLine(counts)}`)}">
      <i class="nt-icon" aria-hidden="true">${icon('book')}</i>
      <span class="nt-text" aria-hidden="true"><small>도감</small><b>${all.lit}<i>/${all.total}</i></b></span>
    </button>`;
}

// ── v0.20 랭크(작가 §5.3): 등급 도장(S·A·B·C·D) · 점수 · 최고 기록 · 항목 6개 막대. v0.28 등급 칭찬과 충고 줄은 뺐다(막대가 말한다) ──
export const UI_RANK_GRADES = ['S', 'A', 'B', 'C', 'D'];
const uiScoreText = value => (Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10));
// 항목 한 줄(작가 형식): "구조 28/35 · 72명"
export const uiRankPartText = part => `${part.label} ${uiScoreText(Number(part.score) || 0)}/${part.max}${part.note ? ` · ${part.note}` : ''}`;

// 머리의 등급 도장(첫눈에 들어오게 가장 크다): 위에 작은 "랭크", 가운데 큰 등급, 아래 점수(올라가는 숫자).
// 도장이 쾅 찍히고 충격 고리가 번진다. S는 반짝임
function uiRankStamp(rank) {
  if (!rank || !UI_RANK_GRADES.includes(rank.grade)) return '';
  const sparks = rank.grade === 'S' ? [1, 2, 3].map(n => `<i class="rs-spark s${n}"></i>`).join('') : '';
  return `<div class="rank-stamp grade-${rank.grade}" id="rank-stamp" data-grade="${rank.grade}" role="img" aria-label="${uiEsc(`랭크 ${rank.grade}, ${rank.score}점`)}">
      <i class="rs-ring" aria-hidden="true"></i>
      <span class="rs-cap" aria-hidden="true">랭크</span>
      <b class="rs-grade" aria-hidden="true">${rank.grade}</b>
      <span class="rs-score" aria-hidden="true"><b class="rank-score" id="rank-score" data-score="${rank.score}">${rank.score}</b>점</span>
      ${sparks}
    </div>`;
}

// 항목 6개(2열): 이름 · 점수/만점 · 막대 · 메모. 막대는 차례로 찬다(--i)
function uiRankParts(rank) {
  if (!rank || !Array.isArray(rank.parts) || !rank.parts.length) return '';
  const rows = rank.parts.map((part, i) => {
    const pct = part.max > 0 ? Math.max(0, Math.min(100, Math.round((part.score / part.max) * 100))) : 0;
    const full = part.max > 0 && part.score >= part.max;
    return `<li class="rk-part${full ? ' full' : ''}" data-part="${uiEsc(part.id)}" style="--i:${i}">
        <span class="rk-top"><span class="rk-label">${uiEsc(part.label)}</span><span class="rk-score"><b>${uiScoreText(part.score)}</b><small>/${part.max}</small></span></span>
        <i class="rk-bar"><em style="--w:${pct}%"></em></i>
        ${part.note ? `<span class="rk-note">${uiEsc(part.note)}</span>` : ''}
      </li>`;
  }).join('');
  const label = rank.parts.map(uiRankPartText).join(', ');
  return `<section class="rank-parts-block" id="rank-parts" aria-label="점수 항목">
      <ol class="rank-parts" role="img" aria-label="${uiEsc(label)}">${rows}</ol>
    </section>`;
}

// ── 결과 화면 ──
// 요약의 캐릭터: summary.character(pio·daol·dodam) → 실험 id → 피오
export function uiSummaryChar(summary) {
  if (summary && ['pio', 'daol', 'dodam'].includes(summary.character)) return summary.character;
  const exp = summary && summary.experiment;
  const id = exp && typeof exp === 'object' ? exp.id : exp;
  return uiCharById(id || 'pio').id;
}

// 끝난 까닭 제목
export function uiResultTitle(summary) {
  if (summary.result === 'dawn') return '클리어!';
  if (summary.deathCause === 'lighthouse') return '등대가 꺼졌습니다';
  return '쓰러졌습니다';
}

// 이번 판 가방: summary.items({id: 단계}) + summary.evolutions([{ id, card, t, via, form? }] 또는 [무기 id]). 옛 요약(weapons)도 받는다.
// 무기·장비는 단계 점이 있는 칸, 등대·구조대는 작은 칸, 진화는 금빛 이름표로.
export function uiRunBagParts(summary) {
  const items = summary && summary.items && typeof summary.items === 'object' ? summary.items : (summary && summary.weapons) || {};
  const evolved = new Set((Array.isArray(summary && summary.evolutions) ? summary.evolutions : []).map(entry => (typeof entry === 'string' ? entry : entry && entry.id)).filter(Boolean));
  const parts = Object.entries(items)
    .filter(([id, level]) => ITEM_BY_ID[id] && Number(level) > 0 && !ITEM_BY_ID[id].instant)
    .map(([id, level]) => ({ id, item: ITEM_BY_ID[id], cat: ITEM_BY_ID[id].cat, level: Math.min(Number(level), ITEM_BY_ID[id].max), evolved: evolved.has(id) }));
  parts.sort((a, b) => UI_CAT_ORDER.indexOf(a.cat) - UI_CAT_ORDER.indexOf(b.cat));
  const forms = (summary && summary.forms) || {}; // v0.27 고른 갈래 { 무기: 'b' }
  const evolutions = [...evolved].map(id => evolutionOf(id, forms[id])).filter(Boolean);
  for (const part of parts) if (part.evolved) part.evo = evolutionOf(part.id, forms[part.id]);
  return { parts, evolutions };
}

// v0.27 이번 판에 고른 불씨 능력(많아야 셋)
function uiRunEmbers(summary) {
  const ids = summary.embers && Array.isArray(summary.embers.powers) ? summary.embers.powers : [];
  const powers = ids.map(id => EMBER_BY_ID[id]).filter(Boolean);
  if (!powers.length) return '';
  const title = summary.embers.title || '보스 능력'; // v0.35 항해하는 밤에는 '배 장비'
  return `<section class="run-embers" id="result-embers" role="img" aria-label="${uiEsc(`${title}: ${powers.map(item => item.name).join(', ')}`)}">
      <p class="rb-title" aria-hidden="true">${uiEsc(title)}</p>
      <span class="re-list" aria-hidden="true">${powers.map(item => `<span class="su-chip" data-ember="${item.id}"><i>${icon(`em-${item.id}`)}</i>${uiEsc(item.name)}</span>`).join('')}</span>
    </section>`;
}
function uiRunBagMarkup(summary) {
  if (Array.isArray(summary && summary.fusions)) return uiKitRunBag(summary); // v0.28 주워 쓰는 판
  const { parts, evolutions } = uiRunBagParts(summary);
  if (!parts.length && !evolutions.length) return '';
  const slot = part => {
    const max = part.item.max;
    const glyph = part.evo ? icon(uiItemIconName(part.evo, 'evolution')) : uiItemIcon(part.item, part.cat);
    const pips = part.evolved ? '<span class="rb-star"></span>' : `<span class="bs-pips${max >= 5 ? ' p5' : ''}">${Array.from({ length: max }, (_, i) => `<i${i < part.level ? ' class="on"' : ''}></i>`).join('')}</span>`;
    return `<i class="rb-slot cat-${part.cat}${part.evolved ? ' evolved' : ''}${part.cat === 'weapon' && uiIsLegend(part.item) ? ' legend' : ''}" data-item="${part.id}">${glyph}${pips}</i>`;
  };
  const label = `이번 판 가방: ${parts.map(part => `${part.item.name} ${part.evolved ? '진화' : `${part.level}단계`}`).join(', ')}`;
  const evo = evolutions.length
    ? `<span class="rb-evos">${evolutions.map(item => `<span class="rb-evo"><i>${icon(uiItemIconName(item, 'evolution'))}</i>${uiEsc(item.name)}</span>`).join('')}</span>`
    : '';
  return `<section class="run-bag" id="result-bag" role="img" aria-label="${uiEsc(label)}${evolutions.length ? uiEsc(`. 진화: ${evolutions.map(item => item.name).join(', ')}`) : ''}">
      <p class="rb-title" aria-hidden="true">이번 판 가방</p>
      <span class="rb-slots" aria-hidden="true">${parts.map(slot).join('')}</span>
      ${evo ? `<span aria-hidden="true">${evo}</span>` : ''}
    </section>`;
}

// 새로 발견(result.found.newly, 진화 먼저): 처음 본 진화·몬스터·아이템 이름표
const UI_FOUND_ORDER = { fusions: 0, evolutions: 0, items: 1, monsters: 2 };
const UI_FOUND_WORD = { fusions: '진화', evolutions: '진화', monsters: '몬스터', items: '아이템' };
function uiFoundStrip(found) {
  const newly = found && Array.isArray(found.newly) ? [...found.newly].sort((a, b) => (UI_FOUND_ORDER[a.type] ?? 3) - (UI_FOUND_ORDER[b.type] ?? 3)) : [];
  if (!newly.length) return '';
  const glyph = entry => {
    if (entry.type === 'evolutions') {
      const [weapon, form] = String(entry.id).split(':'); // '무기' | '무기:b'(v0.27)
      return icon(uiItemIconName(evolutionOf(weapon, form) || { id: `evo:${weapon}` }, 'evolution'));
    }
    if (entry.type === 'fusions') { // '무기:속성'
      const [weapon, el] = String(entry.id).split(':');
      return KIT_WEAPON_BY_ID[weapon] ? kiImg(KIT_WEAPON_BY_ID[weapon].icon, el) : icon('star');
    }
    if (entry.type === 'items' && (KIT_WEAPON_BY_ID[entry.id] || KIT_ELEMENT_BY_ID[entry.id])) return kiImg((KIT_WEAPON_BY_ID[entry.id] || KIT_ELEMENT_BY_ID[entry.id]).icon);
    if (entry.type === 'items') return uiKitIcon(ITEM_BY_ID[entry.id] || { id: entry.id });
    const picture = cdxPicture(entry.id); // 판에서 만난 그 몹의 그림
    return picture ? `<img class="cdx-art" src="${picture}" alt="" draggable="false">` : icon('moth');
  };
  const label = `새로 발견: ${newly.map(entry => `${UI_FOUND_WORD[entry.type] || ''} ${entry.name}`).join(', ')}`;
  return `<section class="found-new${newly.some(entry => entry.type === 'evolutions' || entry.type === 'fusions') ? ' has-evo' : ''}" id="found-new" role="img" aria-label="${uiEsc(label)}">
      <p class="fn-title" aria-hidden="true"><i class="fn-star"></i>새로 발견</p>
      <span class="fn-list" aria-hidden="true">${newly.map((entry, i) => `<span class="fn-chip type-${entry.type}" style="--d:${i}"><i>${glyph(entry)}</i>${uiEsc(entry.name)}</span>`).join('')}</span>
    </section>`;
}

// 상자·등롱·금빛 귀환·중간 보스 한 줄(0인 것은 뺀다)
function uiRunStats(summary, r) {
  const parts = summary.voyage ? uvRunStats(summary.voyage) : [];
  if (summary.chests > 0) parts.push(['chest', `상자 ${summary.chests}개`]);
  if (summary.lanternsLit > 0) parts.push(['lamp', `가로등 ${summary.lanternsLit}개`]);
  const golds = (r.records && r.records.golds) || summary.golds || 0;
  if (golds > 0) parts.push(['star', `대폭발 ${golds}번`]);
  if (summary.midbossDefeatedAt != null && !summary.voyage) {
    const first = vnGate(summary.night, 1);
    parts.push([first === 'kingBurr' ? 'burr' : first, `${vnBossName(first)} ${formatTime(summary.midbossDefeatedAt)}`]);
  }
  if (summary.stolen > 0) parts.push(['owl', `납치된 주민 ${summary.stolen}명`]);
  if (!parts.length) return '';
  return `<p class="run-stats" id="result-stats">${parts.map(([glyph, text]) => `<span class="rs-part"><i aria-hidden="true">${icon(glyph)}</i>${uiEsc(text)}</span>`).join('')}</p>`;
}

// v0.23 판 기록 복사(오너 테스트 #4: 접힌 질문 안에 숨어 있어 잊고 닫았다): 결과 아래 단추 줄 위에 늘 보이는 한 줄 단추.
// 기록에서 다시 연 결과(record)는 "이 판 기록 복사", 기록 화면은 "최근 판 기록 복사"(ui.js). 복사가 막히면 아래 칸(copy-text)에 글을 펼친다
export const UI_COPY_LABEL = Object.freeze({ result: '판 기록 복사', record: '이 판 기록 복사', recent: '최근 판 기록 복사', note: '', done: '기록 복사 완료', hold: '길게 눌러 복사' });
export const uiCopyButton = (id, label) => `<button class="ghost copy-button" id="${id}" type="button"><i aria-hidden="true">${icon('copy')}</i><span>${uiEsc(label)}</span></button>`;
export const uiCopyArea = id => `<textarea class="copy-fallback" id="${id}" readonly hidden aria-label="판 기록"></textarea>`;

// v0.21 결과 아래 단추 둘(시트 아래에 붙어 늘 보인다): 마을로(새로 할 수 있는 게 있으면 금빛 점) · 다시 출동(방금 한 캐릭터, 같은 밤 · 깊은 밤).
// 다른 캐릭터는 마을을 지나 시작 화면에서 고른다. 다시 출동은 결과가 뜬 직후 헛탭을 막으려고 켜진(armed) 뒤에만 눌린다(ui.js).
export function uiResultActions(played, profile, opts = {}) {
  const R = GROWTH_COPY.result;
  const char = uiCharById(played);
  const buy = Math.max(0, Math.round(Number(opts.canBuy) || 0));
  const again = opts.stepUp && opts.step ? uiNodeName(opts.night, opts.step) : R.again; // "갯마을 1단계": 좁은 폰에서도 잘리지 않게 이름만
  const villageLabel = buy ? `${R.toVillage}, ${uiFill(GROWTH_COPY.ui.canBuy, { n: buy })}` : R.toVillage;
  return `<div class="result-actions with-copy" id="char-go">
      ${uiCopyButton('copy-btn', UI_COPY_LABEL.result)}
      ${uiStartShopRow([])}
      <button class="ghost village-button${buy ? ' has-buy' : ''}" id="village-btn" type="button" aria-label="${uiEsc(villageLabel)}">${icon('house')}<span aria-hidden="true">${uiEsc(R.toVillage)}</span>${buy ? '<i class="vb-dot" aria-hidden="true"></i>' : ''}</button>
      <button class="char-go again char-${char.id}${opts.stepUp ? ' step-go' : ''}" id="go-${char.id}" type="button" ${uiStartData(char.id, profile, 'retry', opts)} aria-label="${uiEsc(`${again}${again === R.again ? '' : ' 출동'}, ${char.name}`)}">
        <i class="cg-face" aria-hidden="true">${uiCharArt(char.id)}</i>
        <span class="cg-text" aria-hidden="true"><b>${uiEsc(again)}</b></span>
      </button>
    </div>`;
}

// ── v0.21 판 밖 값 읽기(§2.7 profile.meta). 옛 저장(meta 없음)은 빈 값으로 읽고, 건물은 판 기록으로 짐작한다
// (훈련장 = 한 번 출동 · 대장간 = 대장장이 모루를 구함 · 망루 = 새벽 한 번). 저장에 buildings가 있으면 그 값이 먼저다. 마을 화면도 이것을 쓴다 ──
const uiNum = value => (Number.isFinite(Number(value)) ? Math.max(0, Math.round(Number(value))) : 0);
export function uiVillageView(profile) {
  const p = profile && typeof profile === 'object' ? profile : {};
  const m = p.meta && typeof p.meta === 'object' ? p.meta : {};
  const b = m.buildings && typeof m.buildings === 'object' ? m.buildings : {};
  return {
    shards: uiNum(m.shards),
    people: m.people == null ? uiNum(p.totalRescued) : uiNum(m.people),
    train: m.train && typeof m.train === 'object' ? m.train : {},
    buildings: {
      training: Boolean(b.training ?? uiNum(p.runs) > 0),
      forge: Boolean(b.forge ?? Boolean(p.met && p.met.moru)),
      tower: Boolean(b.tower ?? uiNum(p.clears) > 0),
    },
    seen: m.seen && typeof m.seen === 'object' ? m.seen : {},
  };
}

// ── v0.21 성장 몫: applyRun()의 growth { shards, parts, people, newSeals, opened } → 없으면 요약의 shards { total, parts } ──
const uiIdOf = entry => (typeof entry === 'string' ? entry : entry && (entry.weapon || entry.id)) || null;
export function uiResultGrowth(summary, result) {
  const g = result && result.growth && typeof result.growth === 'object' ? result.growth : null;
  const s = summary && summary.shards && typeof summary.shards === 'object' ? summary.shards : null;
  if (!g && !s) return null;
  const rawParts = g && Array.isArray(g.parts) ? g.parts : s && Array.isArray(s.parts) ? s.parts : [];
  const parts = rawParts.filter(part => part && part.id && uiNum(part.amount) > 0).map(part => ({ id: part.id, n: part.n, amount: uiNum(part.amount) }));
  const given = g ? (g.shards && typeof g.shards === 'object' ? g.shards.total : g.shards) : s.total;
  const total = Number.isFinite(Number(given)) ? uiNum(given) : parts.reduce((sum, part) => sum + part.amount, 0);
  const seals = (g && Array.isArray(g.newSeals) ? g.newSeals : []).map(uiIdOf).filter(Boolean);
  const opened = (g && Array.isArray(g.opened) ? g.opened : []).map(uiIdOf).filter(id => id && GROWTH_COPY.buildings[id]);
  return { total, parts, people: g ? uiNum(g.people) : 0, seals, opened };
}

// 차오르는 차례(초): 엽전 항목이 하나씩 → 마을 식구 · 열린 건물 → 찾은 봉인 → 랭크 도장. 도장 소리·도전 과제 띠도 이만큼 늦춘다
export const UI_SHARD_START = 0.35;
export const UI_SHARD_STEP = 0.16;
const UI_GAIN_STEP = 0.22;
const UI_SEAL_STEP = 0.14;
const uiGainAt = growth => UI_SHARD_START + growth.parts.length * UI_SHARD_STEP + 0.1;
const uiSealAt = growth => uiGainAt(growth) + (growth.people > 0 || growth.opened.length ? UI_GAIN_STEP : 0);
export function uiResultSeq(growth) {
  if (!growth) return 0;
  return Math.round((uiSealAt(growth) + growth.seals.length * UI_SEAL_STEP + 0.1) * 100) / 100;
}

// 항목 옆 작은 수: 맡긴 주민 "34명" · 버틴 시간 "6:12" · 처치 "412" · 중간 보스 둘이면 "×2"
function uiShardPartN(part) {
  const n = Number(part.n);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (part.id === 'villagers') return `${Math.round(n)}${GROWTH_COPY.people.unit}`;
  if (part.id === 'time') return formatTime(n);
  if (part.id === 'kills') return String(Math.round(n));
  if (part.id === 'midboss' && n > 1) return `×${Math.round(n)}`;
  return '';
}

// 막 셋 줄(초저녁 → 달밤 → 동틀 녘 → 해): 도달한 막까지 불이 켜지고, 새벽을 봤으면 해까지
// v0.35 바다에는 막 번호가 없다: 막마다 그 막의 보스 얼굴을 둔다(위쪽 뱃길 막대와 같은 그림)
function uiActTrack(reached, win, sea = false) {
  const acts = GROWTH_COPY.acts.filter(Boolean);
  const segs = acts.map((act, i) => `<span class="at-seg${sea ? ' sea' : ''}${act.n <= reached ? ' on' : ''}${act.n === reached && !win ? ' now' : ''}" data-act="${act.n}">${sea ? icon(UV_BOSSES[i]) : uiEsc(act.name)}</span>`).join('<i class="at-link" aria-hidden="true"></i>');
  return `<div class="act-track${win ? ' dawn' : ''}" id="result-acts" aria-hidden="true">${segs}<i class="at-link" aria-hidden="true"></i><i class="at-sun" aria-hidden="true">${icon('sun')}</i></div>`;
}

// 도달 줄(작가 §4): 쓰러진 막별 줄(reachedBy) → 없으면 reached 틀. 새벽 판은 없다(부제가 대신)
export function uiReachLine(summary) {
  if (!summary || summary.result === 'dawn') return '';
  const act = uiNum(summary.act);
  const copy = GROWTH_COPY.acts[act];
  if (!act || !copy) return '';
  if (summary.voyage && uvWhere(summary.voyage.at)) return `${uvWhere(summary.voyage.at)} · ${formatTime(summary.time)}`;
  const vars = { n: act, act: copy.name, time: formatTime(summary.time) };
  const by = Array.isArray(GROWTH_COPY.result.reachedBy) ? GROWTH_COPY.result.reachedBy[act] : null;
  return uiFill(by || GROWTH_COPY.result.reached, vars);
}

// 지난 판들보다 멀리 갔나(결과 프로필의 판 기록: 마지막 줄이 이번 판). 막이 모든 기록에 있으면 막 → 시간 순, 아니면 시간으로 견준다.
// 첫 판 · 새벽 판 · 전에 새벽을 본 적이 있으면 꼬리표가 없다. core가 growth.best를 주면 그 값이 먼저다
export function uiReachBest(summary, result) {
  if (!summary || summary.result === 'dawn') return false;
  const g = result && result.growth;
  if (g && typeof g.best === 'boolean') return g.best;
  const history = result && result.profile && Array.isArray(result.profile.history) ? result.profile.history : [];
  const before = history.slice(0, -1).filter(entry => entry && typeof entry === 'object');
  if (!before.length || before.some(entry => entry.result === 'dawn')) return false;
  const useAct = summary.act != null && before.every(entry => entry.act != null);
  const far = (act, time) => (useAct ? uiNum(act) * 100000 : 0) + uiNum(time);
  const now = far(summary.act, summary.time);
  return before.every(entry => far(entry.act, entry.time) < now);
}

// 1. 얼마나 갔나(작가 §4): 막 줄 · 제목(어떻게 끝났나) · 바로 아래 도달 줄(+ "가장 멀리 왔어!") · 장면 한 줄(새벽이면 지금 부제)
function uiReachHead(summary, r, rankLabel) {
  const win = summary.result === 'dawn';
  const act = uiNum(summary.act);
  const known = act >= 1 && Boolean(GROWTH_COPY.acts[act]);
  const lighthouse = !win && summary.deathCause === 'lighthouse';
  const time = formatTime(summary.time);
  const banked = summary.banked || 0;
  const reach = uiReachLine(summary);
  const best = reach && uiReachBest(summary, r);
  // 쓰러진 판의 옛 부제("…까지 버텼어. 맡긴 주민은 모두 무사해.")는 도달 줄이 대신한다. 막을 모르는 옛 요약만 시간 줄을 남긴다
  const sub = r.scene || (win ? `주민 ${banked}명 구출 · ${time}` : reach ? '' : time);
  return `<header class="result-head reach${reach ? ' has-reach' : ''}">
      <canvas class="rh-art" id="result-art" data-kind="${win ? 'win' : lighthouse ? 'tower' : 'down'}" data-char="${uiSummaryChar(summary)}" data-night="${summary.night || 'orchard'}"${summary.voyage ? ` data-ship="${summary.voyage.stage}:${uiEsc(summary.voyage.parts.join(','))}"` : ''} aria-hidden="true"></canvas>
      ${win || known ? uiActTrack(win ? 3 : act, win, Boolean(summary.voyage)) : ''}
      <h2 id="result-title" tabindex="-1">${uiGx(uiResultTitle(summary), win ? '' : 'cool')}</h2>
      ${reach ? `<p class="result-reach" id="result-reach">${uiEsc(reach)}${best ? `<em class="reach-best" id="reach-best">${uiEsc(GROWTH_COPY.result.best)}</em>` : ''}</p>` : ''}
      ${sub ? `<p class="result-sub" id="result-scene">${uiEsc(sub)}</p>` : ''}
      <span class="sr-only" id="result-rank-label">${uiEsc(rankLabel)}</span>
    </header>`;
}

// 2. 받은 엽전: 제목 + 합계(0에서 올라간다) · 항목별 줄이 하나씩 차오른다
function uiShardsBlock(growth) {
  if (!growth) return '';
  const R = GROWTH_COPY.result;
  const rows = growth.parts.map((part, i) => {
    const n = uiShardPartN(part);
    return `<li class="sb-part part-${uiEsc(part.id)}" data-part="${uiEsc(part.id)}" style="--i:${i}"><span class="sb-label">${uiEsc(R.parts[part.id] || part.id)}</span>${n ? `<small class="sb-n">${uiEsc(n)}</small>` : ''}<b class="sb-amt">+${uiCount(part.amount)}</b></li>`;
  }).join('');
  const unit = GROWTH_COPY.currency.unit;
  const label = `${R.shardsTitle} ${growth.total}${unit}${growth.parts.length ? `: ${growth.parts.map(part => `${R.parts[part.id] || part.id} ${part.amount}`).join(', ')}` : ''}`;
  return `<section class="shard-block" id="result-shards" role="img" aria-label="${uiEsc(label)}">
      <p class="sb-head" aria-hidden="true"><span class="sb-title"><i>${uiShardIcon()}</i>${uiEsc(R.shardsTitle)}</span><b class="sb-total" id="shards-total" data-total="${growth.total}">+${uiCount(growth.total)}</b></p>
      ${rows ? `<ol class="sb-parts" aria-hidden="true">${rows}</ol>` : ''}
    </section>`;
}

// 3·4. 마을 식구 +N · 열린 건물 · 찾은 봉인(칸마다 "{weapon} 봉인", 전설은 금빛)
const uiSealName = id => (KIT_WEAPON_BY_ID[id] && KIT_WEAPON_BY_ID[id].name) || (ITEM_BY_ID[id] && ITEM_BY_ID[id].name) || (GROWTH_COPY.legends[id] && GROWTH_COPY.legends[id].name) || id;
const uiSealLegend = id => uiIsLegend({ id }) || Boolean(GROWTH_COPY.legends[id]);
function uiGainsBlock(growth) {
  if (!growth) return '';
  const R = GROWTH_COPY.result;
  const gainAt = uiGainAt(growth);
  const people = growth.people > 0
    ? `<span class="gain-people" id="result-people"><i aria-hidden="true">${icon('people')}</i>${uiEsc(uiFill(R.people, { n: growth.people }))}</span>`
    : '';
  const opened = growth.opened.map(id => `<span class="gain-open" data-building="${uiEsc(id)}"><i aria-hidden="true">${icon('house')}</i>${uiEsc(GROWTH_COPY.buildings[id].opened || GROWTH_COPY.buildings[id].name)}</span>`).join('');
  const row = people || opened ? `<p class="gain-row" id="result-gains" style="--d:${gainAt.toFixed(2)}s">${people}${opened}</p>` : '';
  let seals = '';
  if (growth.seals.length) {
    const sealAt = uiSealAt(growth);
    const chips = growth.seals.map((id, i) => {
      const legend = uiSealLegend(id);
      return `<span class="sf-chip${legend ? ' legend' : ''}" data-weapon="${uiEsc(id)}" style="--d:${(sealAt + i * UI_SEAL_STEP).toFixed(2)}s"><i>${uiKitIcon({ ...(ITEM_BY_ID[id] || {}), id, icon: id, cat: 'weapon' })}</i>${uiEsc(uiFill(R.sealItem, { weapon: uiSealName(id) }))}</span>`;
    }).join('');
    seals = `<section class="seal-found" id="result-seals" role="img" aria-label="${uiEsc(`${R.sealsNew} ${growth.seals.map(id => uiFill(R.sealItem, { weapon: uiSealName(id) })).join(', ')}`)}" style="--d:${sealAt.toFixed(2)}s">
        <p class="sf-title" aria-hidden="true">${uiEsc(R.sealsNew)}</p>
        <span class="sf-list" aria-hidden="true">${chips}</span>
      </section>`;
  }
  return `${row}${seals}`;
}

// v0.27 이 판의 단계(옛 기록: 깊은 밤 = 5단계)
const uiSummaryStep = summary => Number(summary.step) || (summary.difficulty === 'deep' ? 5 : 1);
// 5. 랭크 도장: 도장 + 등급 제목 · 꼬리표(단계 · 신기록 · 지난 최고 · 구조 목표) + 항목 막대 · 다음 판 한 줄
function uiRankBlock(rank, summary, found) {
  if (!rank) return '';
  const before = found.rankBefore && typeof found.rankBefore === 'object' ? found.rankBefore.grade : found.rankBefore;
  const beforeGrade = before && UI_RANK_GRADES.includes(before) ? before : null;
  const tags = [
    uiSummaryStep(summary) > 1 ? `<span class="rank-deep" id="rank-deep">${uiEsc(uiStepName(uiSummaryStep(summary)))}</span>` : '',
    found.rankRecord ? `<span class="rank-new" id="rank-new"><i class="rb-star"></i>최고 기록</span>` : '',
    beforeGrade ? `<span class="rank-before" id="rank-before">지난 최고 ${beforeGrade}</span>` : '',
    summary.mission && summary.mission.goal ? `<span class="rank-goal${summary.mission.done || rank.missionMet ? ' met' : ''}">구출 목표 ${Math.round(summary.mission.rescued ?? summary.banked ?? 0)}/${summary.mission.goal}</span>` : '',
  ].filter(Boolean).join('');
  return `<section class="rank-block" id="result-rank">
      <div class="rank-head">
        ${uiRankStamp(rank)}
        <div class="rk-text">
          ${tags ? `<p class="rank-tags">${tags}</p>` : ''}
        </div>
      </div>
      ${uiRankParts(rank)}
    </section>`;
}

// 6. 다음 목표 한 줄(하나만): 망루가 막 열림 → 이번 판에 쓴 무기를 강화할 수 있음 → 전설 무기 해금 → 배울 훈련 있음 → 쓰러진 자리(보스 · 3막 · 2막 · 1막)
export function uiNextGoal(summary, result, growth) {
  const N = GROWTH_COPY.result.next;
  const r = result || {};
  const profile = r.profile || null;
  const char = uiSummaryChar(summary);
  if (r.stepUp && r.stepUp.opened) return ''; // v0.27 새 단계 묶음이 다음 목표를 말한다
  if (growth && growth.opened.includes('tower')) return N.tower;
  if (profile) {
    const view = uiVillageView(profile);
    if (view.buildings.forge) {
      const list = forgeWeapons(profile, char);
      const used = summary.items || {};
      const hurt = id => ((summary.byWeapon && summary.byWeapon[id] && summary.byWeapon[id].dmg) || 0);
      const up = list.filter(entry => entry.canForge && used[entry.id]).sort((a, b) => hurt(b.id) - hurt(a.id))[0];
      if (up) return uiFill(N.forgeUp, { weapon: uiSealName(up.id) });
      if (evoState(profile).canBuy) return N.evo;
      const sale = list.find(entry => entry.legend && entry.canBuy) || list.filter(entry => entry.canBuy).sort((a, b) => b.cost - a.cost)[0];
      if (sale) return uiFill(N.forge, { weapon: uiSealName(sale.id) });
    }
    const canTrain = view.buildings.training && Object.keys(GROWTH_COPY.train).some(id => {
      const cost = trainCost(profile, id);
      return cost != null && view.shards >= cost;
    });
    if (canTrain) return N.train;
  }
  if (summary.result === 'dawn') return '';
  const act = summary.bossAt != null ? 3 : uiNum(summary.act);
  const line = summary.bossAt != null ? N.boss : summary.voyage && act ? (act === 3 ? N.boss : UV_NEXT) : act === 3 ? N.act3 : act === 2 ? N.act2 : act === 1 ? N.act1 : '';
  return line && uiFill(line, { boss: vnBossName(vnGate(summary.night, act)) });
}

function uiSurveyBody(answers, answered, survey) {
  const rows = survey.map((q, n) => {
    const buttons = q.kind === 'yn'
      ? `<button type="button" data-answer="yes" aria-pressed="${answers[q.id] === true}">예</button>
         <button type="button" data-answer="no" aria-pressed="${answers[q.id] === false}">아니오</button>`
      : (q.choices || []).map(([value, name]) => `<button type="button" data-answer="${value}" aria-pressed="${answers[q.id] === value}">${uiEsc(name)}</button>`).join('');
    return `<div class="question" data-q="${q.id}" data-kind="${q.kind}" role="group" aria-label="질문 ${n + 1}">
        <p><span class="qn">${n + 1}</span>${uiEsc(q.text)}</p>
        <div class="yn">${buttons}</div>
      </div>`;
  }).join('');
  return `<div class="survey-body" id="survey-body" role="group" aria-label="짧은 질문" hidden>
      ${rows}
      <p class="survey-thanks" id="survey-thanks" ${answered === survey.length ? '' : 'hidden'}>감사합니다! 아래 버튼으로 기록을 복사해 주세요.</p>
    </div>`;
}

// 맨 아래 묶음: 질문 접기 줄 + 접힌 질문(마을로는 v0.21부터, 기록 복사는 v0.23부터 아래 단추 줄에 있다).
// 복사가 막혔을 때 글을 펼칠 칸(copy-text)은 접힌 질문 밖, 묶음 끝에 둔다(펼치지 않아도 보이게)
function uiSurveyEnd(answers, survey) {
  const answered = uiSurveyAnswered(answers, survey);
  return `<div class="result-end" id="survey">
          <div class="result-foot">
            <button class="survey-toggle" id="survey-toggle" type="button" aria-expanded="false" aria-controls="survey-body">
              <span class="st-label" id="survey-label">${uiSurveyLabel(answered, survey.length)}</span>
              <span class="st-count" id="survey-count">${answered}/${survey.length}</span>
              <span class="st-chev" aria-hidden="true"></span>
            </button>
          </div>
          ${uiSurveyBody(answers, answered, survey)}
          ${uiCopyArea('copy-text')}
        </div>`;
}

// 결과 화면 전체. result = applyRun()의 반환(scene·defeatHint·records·profile·found · v0.21 growth …).
// v0.22 판 기록 다시 보기(설계 §9): 아래 단추는 "돌아가기" 하나(마을로 · 다시 출동 · 질문 · 다음 목표 · 도감 줄은 그 판 뒤의 일이라 숨긴다)
// v0.23: "이 판 기록 복사"를 곁에 둔다(저장된 그 판 기록, 없으면 그 판 history 항목으로 같은 꼴, ui.js)
export const uiRecordBack = () => `<div class="result-actions record-actions" id="char-go">
      ${uiCopyButton('record-copy', UI_COPY_LABEL.record)}
      <button class="primary record-back" id="record-back" type="button"><i aria-hidden="true">${icon('arrow')}</i><span>${uiEsc(uiV22Text('records.back'))}</span></button>
    </div>`;

export function uiResultMarkup({ summary, answers, result }) {
  const win = summary.result === 'dawn';
  const r = result || {};
  const record = Boolean(r.record);
  const played = uiSummaryChar(summary);
  const lighthouse = !win && summary.deathCause === 'lighthouse';
  const defeat = !win && r.defeatHint
    ? `<p class="result-defeat"><span class="rd-icon" aria-hidden="true">${icon(lighthouse ? 'tower' : 'lamp')}</span><span>${uiEsc(r.defeatHint)}</span></p>`
    : '';
  const counts = r.found && r.found.evolutions ? r.found : uiFoundCounts(r.profile);
  const codex = counts && counts.evolutions
    ? `<p class="result-found" id="result-found"><i aria-hidden="true">${icon('book')}</i><span>도감</span><b>${uiEsc(uiFoundLine(counts))}</b></p>`
    : '';
  const rank = summary.rank && UI_RANK_GRADES.includes(summary.rank.grade) ? summary.rank : null;
  const found = r.found || {};
  const before = found.rankBefore && typeof found.rankBefore === 'object' ? found.rankBefore.grade : found.rankBefore;
  const beforeGrade = before && UI_RANK_GRADES.includes(before) ? before : null;
  const rankLabel = rank ? `랭크 ${rank.grade}, ${rank.score}점.${found.rankRecord ? ' 최고 기록.' : ''}${beforeGrade ? ` 지난 최고 ${beforeGrade}.` : ''}` : '';
  const growth = uiResultGrowth(summary, r);
  const seq = uiResultSeq(growth);
  let next = '';
  if (!record) try { next = uiNextGoal(summary, r, growth); } catch { next = ''; }
  // 살 게 있으면 마을로가 빛난다(새 프로필 기준)
  let canBuy = 0;
  try { canBuy = r.profile ? affordableCount(r.profile) : 0; } catch { canBuy = 0; }
  return `<section class="result-screen ${win ? 'win' : 'lose'}${lighthouse ? ' lighthouse' : ''}${rank ? ` has-rank rank-${rank.grade}` : ''}${growth ? ' has-growth' : ''}${record ? ' record' : ''} char-${played}" style="--seq:${seq}s" data-seq="${seq}" role="dialog" aria-modal="true" aria-labelledby="result-title" aria-describedby="result-rank-label">
      <div class="result-scroll" id="result-scroll">
        ${uiReachHead(summary, r, rankLabel)}
        ${record ? '' : uiStepUpBlock(r.stepUp)}
        ${uiShardsBlock(growth)}
        ${uiGainsBlock(growth)}
        ${uiRankBlock(rank, summary, found)}
        ${next ? `<p class="result-next" id="result-next"><i aria-hidden="true">${icon('arrow')}</i><span>${uiEsc(next)}</span></p>` : ''}
        ${defeat}
        ${uiAchieveNew(r.achievements)}
        ${uiFoundStrip(r.found)}
        ${uiRunEmbers(summary)}
        ${uiRunBagMarkup(summary)}
        ${summary.byWeapon ? uiKitShare(summary.byWeapon, { id: 'result-share', fused: uiKitFusedOf(summary) }) : uiShareMarkup(summary.byCause, { id: 'result-share', limit: 4, title: '이번 판 처치' })}
        ${uiRunStats(summary, r)}
        ${record ? '' : codex}
        ${record ? uiCopyArea('record-copy-text') : uiSurveyEnd(answers, uiSurveyFor(summary))}
      </div>
      ${record ? uiRecordBack() : uiResultActions(played, r.profile || null, { ...(r.stepUp && r.stepUp.opened ? { ...r.stepUp.opened, stepUp: true } : { night: summary.night, step: uiSummaryStep(summary) }), canBuy })}
    </section>`;
}
