// 결과 화면·시작 화면 조각(순수 함수). 이벤트 연결과 스크롤은 ui.js가 맡는다.
// v0.19 1탄 완성판: 캐릭터가 곧 출발 단추다(피오 탄막 · 다올 장판 · 도담 설치). 2탄 안개 나루는 "준비 중"(잠김).
// v0.21 결과 화면(설계 §6)은 위에서 아래로, 그리고 이 차례로 차오른다:
//   얼마나 갔나(막 · 시간) → 받은 엽전(항목별로 하나씩) → 마을 식구 +N · 열린 건물 → 찾은 봉인 → 랭크 도장 → 다음 목표 한 줄
//   그 아래 진 까닭 한 줄 · 도전 과제 · 새로 발견 · 이번 판 가방 · 무기별 처치 · 상자·등롱 · 도감 · 질문.
//   단추 둘(마을로 · 다시 출동)은 시트 아래에 붙어 늘 보인다(살 게 있으면 마을로가 금빛 점으로 빛난다).
import { formatTime } from '../save.js';
import { ITEM_BY_ID, evolutionOf } from '../core/items.js';
import { GROWTH_COPY } from '../core/growthCopy.js';
import { affordableCount, canUnseal, unsealCost, trainCost } from '../growth.js';
import { icon, uiCharFace } from './icons.js';
import { uiEsc, uiItemIcon, uiItemIconName, uiCatOf, uiShareMarkup, uiFoundCounts, uiFoundLine, uiToward, uiFill, uiIsLegend, uiShardIcon, UI_CAT_ORDER } from './bag.js';
import { uiStartGiftRow, uiAchieveNew, uiStepPick, uiStepName, uiStepGain, uiStepUpBlock } from './meta.js';
import { EMBER_BY_ID } from '../core/embers.js';
import { uiV22Text } from './v22copy.js';

// 조사 도우미는 bag.js에 있다(상자 문장도 쓴다). 예전처럼 여기서도 꺼내 쓸 수 있게 내보낸다.
export { uiToward };

// v0.22 오너 테스트 #4 질문(설계 afterlight-v022-signature.md §16): 다르다(s1) / 껍데기 깨기(s2) / 빛 머금기(s3) + 빠져듦(x1) · 한 판 더(x3).
// v0.21의 m1~m3과 뜻이 달라 id를 새로 쓴다. x1·x3 문구는 v0.14부터 그대로다(판 기록 비교). 캐릭터와 상관없이 같은 질문을 쓴다.
// v0.23(UI 팀, PM 판단 요청): 껍데기가 없어져 s2(껍데기 깨기)를 이번 판의 약속을 묻는 k1(멈춤 설명 카드)로 바꿨다. 뜻이 달라 id를 새로 쓴다.
export const UI_SURVEY = [
  { id: 's1', kind: 'yn', text: '다른 서바이벌 게임과 다르다고 느꼈나요?' },
  { id: 'k1', kind: 'yn', text: '멈춰서 나오는 설명 카드가 도움이 됐나요?' },
  { id: 's3', kind: 'yn', text: '주민을 데려간 뒤 무기가 강해지는 게 느껴졌나요?' },
  { id: 'x1', kind: 'yn', text: '하는 내내 빠져들었나요?' },
  { id: 'x3', kind: 'yn', text: '바로 한 판 더 하고 싶나요?' },
];
// 답이 그 질문의 형식에 맞을 때만 답한 것으로 센다.
export const uiSurveyAnswered = (answers, survey = UI_SURVEY) => survey.filter(q => (q.kind === 'yn'
  ? answers[q.id] === true || answers[q.id] === false
  : (q.choices || []).some(([value]) => value === answers[q.id]))).length;
// 질문 접기 줄의 글: 다 답했으면 고맙다는 말, 아니면 "질문 N개 답하기 (10초)". 결과 마크업과 ui.js(답할 때마다)가 같이 쓴다.
// 아주 좁은 화면(≤340)에서는 "답하기"를 감춰 개수 칩과 겹치지 않게 한다(글은 남아 읽기 도우미·복사에 그대로).
export const uiSurveyLabel = (answered, total) => (answered >= total ? '답해 줘서 고마워요' : `질문 ${total}개<span class="st-verb"> 답하기</span> <small>· 10초</small>`);

// ── 캐릭터 셋: id는 코어·저장(profile.characters)의 이름, exp는 출발할 때 넘기는 실험 id(피오는 없음) ──
// desc는 싸우는 방식 한 줄(작가 문장). 방식 꼬리표(탄막·장판·설치)가 "사격 없음" 같은 안내를 대신한다.
export const UI_CHARS = [
  { id: 'pio', exp: null, name: '피오', kind: '탄막', desc: '빛탄을 쉬지 않고 쏴요' },
  { id: 'daol', exp: 'weaver', name: '다올', kind: '장판', desc: '빛실로 원을 그려 장판을 깔아요' },
  { id: 'dodam', exp: 'builder', name: '도담', kind: '설치', desc: '멈추면 포탑을 세워요' },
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
  if (record.clears > 0) return [`새벽 ${record.clears}번`, record.fastestDawn != null ? `최고 ${formatTime(record.fastestDawn)}` : ''];
  return [`${record.runs}판`, record.bestLevel ? `최고 레벨 ${record.bestLevel}` : '새벽은 아직'];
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

// 출발 단추 데이터: 언제나 1탄(과수원). 다올·도담은 실험 id를 넘기고, 처음 하는 캐릭터면 설명 카드를 먼저 연다(data-intro).
export function uiStartData(id, profile, path, opts = {}) {
  const char = uiCharById(id);
  const fresh = Boolean(char.exp) && !uiCharRecord(profile, char.id).runs;
  const night = opts.night === 'ferry' ? 'ferry' : 'orchard';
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
    const label = `${char.name}, ${char.kind}. ${char.desc}. ${lines ? lines.filter(Boolean).join(', ') : '아직 안 해 봄'}${record.bestRank ? `. 최고 랭크 ${record.bestRank}, ${record.bestScore}점` : ''}`;
    // v0.20 그 캐릭터의 최고 랭크: 이름 옆 작은 도장(글자만). 아직 없으면 그리지 않는다
    const best = record.bestRank ? `<b class="ct-rank grade-${record.bestRank}">${record.bestRank}</b>` : '';
    return `<button class="char-tile char-${char.id}${on ? ' on' : ''}${lines ? '' : ' fresh'}" id="char-${char.id}" type="button" data-char="${char.id}" aria-pressed="${on}" aria-label="${uiEsc(label)}">
        <i class="ct-face" aria-hidden="true">${uiCharArt(char.id)}</i>
        <span class="ct-name" aria-hidden="true">${uiEsc(char.name)}${best}<em>${uiEsc(char.kind)}</em></span>
        <span aria-hidden="true">${rec}</span>
      </button>`;
  }).join('');
}

// opts: night(고른 밤) · step(고른 단계, v0.27) · gift(고른 시작 선물). 차례: 캐릭터 한 줄 → 시작 선물 → 단계 고르기 → 출동
export function uiStartBlock(profile, selected, opts = {}) {
  const char = uiCharById(selected);
  const night = opts.night === 'ferry' ? 'ferry' : 'orchard';
  const step = Math.max(1, Number(opts.step) || 1);
  const sub = step > 1 ? `<small class="sb-sub">${uiEsc(`${uiStepName(step)} · ${uiStepGain(step)}`)}</small>` : '';
  // 캐릭터 정보(무기 넷 · 진화 · 요령)는 세 캐릭터 모두
  const info = `<button class="icon-button char-info" id="char-info" type="button" aria-label="${uiEsc(`${char.name} 정보 보기`)}">${icon('info')}</button>`;
  return `<p class="char-desc" id="char-desc"><b>${uiEsc(char.name)}</b>${uiEsc(char.desc)}</p>
      ${uiStartGiftRow(profile, char.id, opts.gift)}
      ${uiStepPick(profile, { night, step })}
      <div class="start-row">
        <button class="primary start-button start-char${sub ? ' has-sub' : ''}${step === 5 ? ' deep' : ''}" id="start-btn" type="button" ${uiStartData(char.id, profile, 'title', { night, step })}><span class="sb-main">${uiEsc(uiToward(char.name))} 출동<i aria-hidden="true">${icon('arrow')}</i></span>${sub}</button>
        ${info}
      </div>`;
}

// 도감 줄(누르면 도감 화면): 진화 · 몬스터 · 아이템 개수
export function uiCodexRow(profile) {
  const counts = uiFoundCounts(profile);
  const cell = (key, name) => `<span class="cr-cell"><small>${name}</small><b>${counts[key].lit}<i>/${counts[key].total}</i></b></span>`;
  return `<button class="codex-row" id="codex-btn" type="button" aria-label="${uiEsc(`도감 열기. ${uiFoundLine(counts)}`)}">
      <i class="cr-icon" aria-hidden="true">${icon('book')}</i>
      <span class="cr-title" aria-hidden="true">도감</span>
      <span class="cr-cells" aria-hidden="true">${cell('evolutions', '진화')}${cell('monsters', '몬스터')}${cell('items', '아이템')}</span>
      <i class="cr-chev" aria-hidden="true"></i>
    </button>`;
}

// ── v0.20 랭크(작가 §5.3): 등급 도장(S·A·B·C·D) · 등급 제목 · 점수 · 신기록 · 항목 6개 막대 · 다음 판 한 줄 ──
export const UI_RANK_GRADES = ['S', 'A', 'B', 'C', 'D'];
export const UI_RANK_TITLE = { S: '최고예요!', A: '훌륭해요!', B: '잘했어요!', C: '아슬아슬했어요', D: '아쉬워요' };
const UI_RANK_TIPS = {
  rescue: '주민을 더 많이 데려가 보세요.',
  dawn: '구조 목표를 채우고 누리를 데려가야 새벽이 와요.',
  gold: '주민과 적을 함께 끌고 와서 금빛 귀환을 노려 보세요.',
  beacon: '빛갉이가 등대에 붙으면 먼저 처치하세요.',
  safe: '빨간 예고가 보이면 먼저 피하세요.',
  growth: '상자를 열어 무기를 진화시켜 보세요.',
};
// 다음 판 한 줄: 잃은 점수(max − score)가 가장 큰 항목 하나(같으면 앞 항목). S이거나 잃은 점수가 없으면 빈 글
export function uiRankHint(rank) {
  if (!rank || rank.grade === 'S' || !Array.isArray(rank.parts)) return '';
  let pick = null;
  for (const part of rank.parts) {
    const lost = (Number(part.max) || 0) - (Number(part.score) || 0);
    if (lost > 0.05 && (!pick || lost > pick.lost)) pick = { id: part.id, lost };
  }
  return pick ? UI_RANK_TIPS[pick.id] || '' : '';
}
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
  const hint = uiRankHint(rank);
  const label = rank.parts.map(uiRankPartText).join(', ');
  return `<section class="rank-parts-block" id="rank-parts" aria-label="점수 항목">
      <ol class="rank-parts" role="img" aria-label="${uiEsc(label)}">${rows}</ol>
      ${hint ? `<p class="rank-hint" id="rank-hint"><i class="rh-icon" aria-hidden="true">${icon('lamp')}</i><span><b>다음 판</b> ${uiEsc(hint)}</span></p>` : ''}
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

// 끝난 까닭 제목(작가 문장): 새벽이 밝았어! / 등대가 꺼졌어… / 등불이 꺼졌어…(하트를 다 잃음)
export function uiResultTitle(summary) {
  if (summary.result === 'dawn') return '새벽이 밝았어요!';
  if (summary.deathCause === 'lighthouse') return '등대가 꺼졌어요';
  return '쓰러졌어요';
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
  return `<section class="run-embers" id="result-embers" role="img" aria-label="${uiEsc(`이번 판 불씨 능력: ${powers.map(item => item.name).join(', ')}`)}">
      <p class="rb-title" aria-hidden="true">불씨 능력</p>
      <span class="re-list" aria-hidden="true">${powers.map(item => `<span class="su-chip" data-ember="${item.id}"><i>${icon(`em-${item.id}`)}</i>${uiEsc(item.name)}</span>`).join('')}</span>
    </section>`;
}
function uiRunBagMarkup(summary) {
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
const UI_FOUND_ORDER = { evolutions: 0, monsters: 1, items: 2 };
const UI_FOUND_WORD = { evolutions: '진화', monsters: '몬스터', items: '아이템' };
function uiFoundStrip(found) {
  const newly = found && Array.isArray(found.newly) ? [...found.newly].sort((a, b) => (UI_FOUND_ORDER[a.type] ?? 3) - (UI_FOUND_ORDER[b.type] ?? 3)) : [];
  if (!newly.length) return '';
  const glyph = entry => {
    if (entry.type === 'evolutions') {
      const [weapon, form] = String(entry.id).split(':'); // '무기' | '무기:b'(v0.27)
      return icon(uiItemIconName(evolutionOf(weapon, form) || { id: `evo:${weapon}` }, 'evolution'));
    }
    if (entry.type === 'items') return uiItemIcon(ITEM_BY_ID[entry.id] || { id: entry.id }, ITEM_BY_ID[entry.id] ? uiCatOf(ITEM_BY_ID[entry.id]) : 'weapon');
    return icon(['burr', 'kingBurr', 'gnawer', 'moth', 'crown', 'beetle'].includes(entry.id) ? entry.id : entry.id === 'elite' ? 'crown' : 'moth');
  };
  const label = `새로 발견: ${newly.map(entry => `${UI_FOUND_WORD[entry.type] || ''} ${entry.name}`).join(', ')}`;
  return `<section class="found-new${newly.some(entry => entry.type === 'evolutions') ? ' has-evo' : ''}" id="found-new" role="img" aria-label="${uiEsc(label)}">
      <p class="fn-title" aria-hidden="true"><i class="fn-star"></i>새로 발견</p>
      <span class="fn-list" aria-hidden="true">${newly.map((entry, i) => `<span class="fn-chip type-${entry.type}" style="--d:${i}"><i>${glyph(entry)}</i>${uiEsc(entry.name)}</span>`).join('')}</span>
    </section>`;
}

// 상자·등롱·금빛 귀환·중간 보스 한 줄(0인 것은 뺀다)
function uiRunStats(summary, r) {
  const parts = [];
  if (summary.chests > 0) parts.push(['chest', `상자 ${summary.chests}개`]);
  if (summary.lanternsLit > 0) parts.push(['lamp', `등롱 ${summary.lanternsLit}개`]);
  const golds = (r.records && r.records.golds) || summary.golds || 0;
  if (golds > 0) parts.push(['star', `금빛 귀환 ${golds}번`]);
  if (summary.midbossDefeatedAt != null) parts.push(['burr', `왕밤송이 ${formatTime(summary.midbossDefeatedAt)}`]);
  if (summary.stolen > 0) parts.push(['moth', `부엉이에게 빼앗긴 주민 ${summary.stolen}명`]);
  if (!parts.length) return '';
  return `<p class="run-stats" id="result-stats">${parts.map(([glyph, text]) => `<span class="rs-part"><i aria-hidden="true">${icon(glyph)}</i>${uiEsc(text)}</span>`).join('<i class="rs-sep" aria-hidden="true">·</i>')}</p>`;
}

// v0.23 판 기록 복사(오너 테스트 #4: 접힌 질문 안에 숨어 있어 잊고 닫았다): 결과 아래 단추 줄 위에 늘 보이는 한 줄 단추.
// 기록에서 다시 연 결과(record)는 "이 판 기록 복사", 기록 화면은 "최근 판 기록 복사"(ui.js). 복사가 막히면 아래 칸(copy-text)에 글을 펼친다
export const UI_COPY_LABEL = Object.freeze({ result: '판 기록 복사', record: '이 판 기록 복사', recent: '최근 판 기록 복사', note: '판이 끝난 뒤에도 여기서 복사할 수 있어요.', done: '기록 복사 완료', hold: '길게 눌러 복사' });
export const uiCopyButton = (id, label) => `<button class="ghost copy-button" id="${id}" type="button"><i aria-hidden="true">${icon('copy')}</i><span>${uiEsc(label)}</span></button>`;
export const uiCopyArea = id => `<textarea class="copy-fallback" id="${id}" readonly hidden aria-label="판 기록"></textarea>`;

// v0.21 결과 아래 단추 둘(시트 아래에 붙어 늘 보인다): 마을로(새로 할 수 있는 게 있으면 금빛 점) · 다시 출동(방금 한 캐릭터, 같은 밤 · 깊은 밤).
// 다른 캐릭터는 마을을 지나 시작 화면에서 고른다. 다시 출동은 결과가 뜬 직후 헛탭을 막으려고 켜진(armed) 뒤에만 눌린다(ui.js).
export function uiResultActions(played, profile, opts = {}) {
  const R = GROWTH_COPY.result;
  const char = uiCharById(played);
  const buy = Math.max(0, Math.round(Number(opts.canBuy) || 0));
  const again = opts.stepUp && opts.step ? `${opts.step}단계 출동` : R.again;
  const villageLabel = buy ? `${R.toVillage}, ${uiFill(GROWTH_COPY.ui.canBuy, { n: buy })}` : R.toVillage;
  return `<div class="result-actions with-copy" id="char-go">
      ${uiCopyButton('copy-btn', UI_COPY_LABEL.result)}
      <button class="ghost village-button${buy ? ' has-buy' : ''}" id="village-btn" type="button" aria-label="${uiEsc(villageLabel)}">${icon('house')}<span aria-hidden="true">${uiEsc(R.toVillage)}</span>${buy ? '<i class="vb-dot" aria-hidden="true"></i>' : ''}</button>
      <button class="char-go again char-${char.id}${opts.stepUp ? ' step-go' : ''}" id="go-${char.id}" type="button" ${uiStartData(char.id, profile, 'retry', opts)} aria-label="${uiEsc(`${again}, ${char.name}`)}">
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
function uiActTrack(reached, win) {
  const acts = GROWTH_COPY.acts.filter(Boolean);
  const segs = acts.map(act => `<span class="at-seg${act.n <= reached ? ' on' : ''}${act.n === reached && !win ? ' now' : ''}" data-act="${act.n}">${uiEsc(act.name)}</span>`).join('<i class="at-link" aria-hidden="true"></i>');
  return `<div class="act-track${win ? ' dawn' : ''}" id="result-acts" aria-hidden="true">${segs}<i class="at-link" aria-hidden="true"></i><i class="at-sun" aria-hidden="true">${icon('sun')}</i></div>`;
}

// 도달 줄(작가 §4): 쓰러진 막별 줄(reachedBy) → 없으면 reached 틀. 새벽 판은 없다(부제가 대신)
export function uiReachLine(summary) {
  if (!summary || summary.result === 'dawn') return '';
  const act = uiNum(summary.act);
  const copy = GROWTH_COPY.acts[act];
  if (!act || !copy) return '';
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
  const sigil = win ? 'sun' : lighthouse ? 'tower' : 'lamp';
  const time = formatTime(summary.time);
  const banked = summary.banked || 0;
  const reach = uiReachLine(summary);
  const best = reach && uiReachBest(summary, r);
  // 쓰러진 판의 옛 부제("…까지 버텼어. 맡긴 주민은 모두 무사해.")는 도달 줄이 대신한다. 막을 모르는 옛 요약만 시간 줄을 남긴다
  const sub = r.scene || (win ? `누리와 주민 ${banked}명 구출 · ${time}` : reach ? '' : `${time} 동안 버텼어요.`);
  return `<header class="result-head reach${reach ? ' has-reach' : ''}">
      ${win || known ? uiActTrack(win ? 3 : act, win) : ''}
      <h2 id="result-title" tabindex="-1"><span class="result-sigil" aria-hidden="true">${icon(sigil)}</span>${uiEsc(uiResultTitle(summary))}</h2>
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
    return `<li class="sb-part part-${uiEsc(part.id)}" data-part="${uiEsc(part.id)}" style="--i:${i}"><span class="sb-label">${uiEsc(R.parts[part.id] || part.id)}</span>${n ? `<small class="sb-n">${uiEsc(n)}</small>` : ''}<b class="sb-amt">+${part.amount}</b></li>`;
  }).join('');
  const unit = GROWTH_COPY.currency.unit;
  const label = `${R.shardsTitle} ${growth.total}${unit}${growth.parts.length ? `: ${growth.parts.map(part => `${R.parts[part.id] || part.id} ${part.amount}`).join(', ')}` : ''}`;
  return `<section class="shard-block" id="result-shards" role="img" aria-label="${uiEsc(label)}">
      <p class="sb-head" aria-hidden="true"><span class="sb-title"><i>${uiShardIcon()}</i>${uiEsc(R.shardsTitle)}</span><b class="sb-total" id="shards-total" data-total="${growth.total}">+${growth.total}</b></p>
      ${rows ? `<ol class="sb-parts" aria-hidden="true">${rows}</ol>` : ''}
    </section>`;
}

// 3·4. 마을 식구 +N · 열린 건물 · 찾은 봉인(칸마다 "{weapon} 봉인", 전설은 금빛)
const uiSealName = id => (ITEM_BY_ID[id] && ITEM_BY_ID[id].name) || (GROWTH_COPY.legends[id] && GROWTH_COPY.legends[id].name) || id;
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
      return `<span class="sf-chip${legend ? ' legend' : ''}" data-weapon="${uiEsc(id)}" style="--d:${(sealAt + i * UI_SEAL_STEP).toFixed(2)}s"><i>${icon(uiItemIconName(ITEM_BY_ID[id] || { id, icon: id }, 'weapon'))}</i>${uiEsc(uiFill(R.sealItem, { weapon: uiSealName(id) }))}</span>`;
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
    found.rankRecord ? `<span class="rank-new" id="rank-new"><i class="rb-star"></i>신기록!</span>` : '',
    beforeGrade ? `<span class="rank-before" id="rank-before">지난 최고 ${beforeGrade}</span>` : '',
    summary.mission && summary.mission.goal ? `<span class="rank-goal${summary.mission.done || rank.missionMet ? ' met' : ''}">구조 목표 ${Math.round(summary.mission.rescued ?? summary.banked ?? 0)}/${summary.mission.goal}</span>` : '',
  ].filter(Boolean).join('');
  return `<section class="rank-block" id="result-rank">
      <div class="rank-head">
        ${uiRankStamp(rank)}
        <div class="rk-text">
          <p class="grade-title" id="rank-title">${uiEsc(UI_RANK_TITLE[rank.grade])}</p>
          ${tags ? `<p class="rank-tags">${tags}</p>` : ''}
        </div>
      </div>
      ${uiRankParts(rank)}
    </section>`;
}

// v0.26 이야기 갈고리(설계 v026 §4.4): 쓰러진 판이면 아직 남은 이야기 한 줄(누가 아직 붙잡혀 있나). 새벽 판 · 기록 다시 보기는 없다
export const UI_STORY_HOOK = Object.freeze({
  kingBurr: '첫 번째 불씨는 왕밤송이가 삼키고 있어요.',
  queenSpider: '다음 불씨는 왕거미가 삼키고 있어요.',
  beetle: '마지막 불씨는 장수풍뎅이가 삼키고 있어요. 누리도 거기 있어요.',
  nuri: '불씨 셋을 다 찾았어요. 주민을 조금만 더 데려오면 새벽이에요.',
});
export function uiStoryHook(summary) {
  if (!summary || summary.result === 'dawn') return '';
  const acts = summary.acts && Array.isArray(summary.acts.bossKilledAt) ? summary.acts.bossKilledAt : null;
  if (summary.bossDefeatedAt != null) return UI_STORY_HOOK.nuri;
  if (summary.night && summary.night !== 'orchard') return '';
  const act = uiNum(summary.act) || 1;
  if (act >= 3 || (acts && acts[1] != null)) return UI_STORY_HOOK.beetle;
  if (act === 2 || (acts && acts[0] != null)) return UI_STORY_HOOK.queenSpider;
  return UI_STORY_HOOK.kingBurr;
}

// 6. 다음 목표 한 줄(작가 §4, 하나만): 망루가 막 열림 → 이번 판 봉인을 지금 풀 수 있음 → 엽전이 모자람 → 배울 훈련 있음 → 쓰러진 자리(보스 · 3막 · 2막 · 1막)
export function uiNextGoal(summary, result, growth) {
  const N = GROWTH_COPY.result.next;
  const r = result || {};
  const profile = r.profile || null;
  const char = uiSummaryChar(summary);
  if (r.stepUp && r.stepUp.opened) return ''; // v0.27 새 단계 묶음이 다음 목표를 말한다
  if (growth && growth.opened.includes('tower')) return N.tower;
  if (profile && growth && growth.seals.length) {
    const ready = growth.seals.find(id => canUnseal(profile, char, id));
    if (ready) return uiFill(N.forge, { weapon: uiSealName(ready) });
    const view = uiVillageView(profile);
    const want = growth.seals
      .map(id => ({ id, cost: unsealCost(char, id) }))
      .filter(item => item.cost != null && view.shards < item.cost)
      .sort((a, b) => a.cost - b.cost)[0];
    if (want && view.buildings.forge) return uiFill(N.forgeSave, { n: want.cost - view.shards, weapon: uiSealName(want.id) });
  }
  if (profile) {
    const view = uiVillageView(profile);
    const canTrain = view.buildings.training && Object.keys(GROWTH_COPY.train).some(id => {
      const cost = trainCost(profile, id);
      return cost != null && view.shards >= cost;
    });
    if (canTrain) return N.train;
  }
  if (summary.result === 'dawn') return '';
  if (summary.bossAt != null) return N.boss;
  const act = uiNum(summary.act);
  return act === 3 ? N.act3 : act === 2 ? N.act2 : act === 1 ? N.act1 : '';
}

function uiSurveyBody(answers, answered, survey = UI_SURVEY) {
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
      <p class="survey-thanks" id="survey-thanks" ${answered === survey.length ? '' : 'hidden'}>고마워요! 아래 단추로 기록을 복사해 보내 주세요.</p>
    </div>`;
}

// 맨 아래 묶음: 질문 접기 줄 + 접힌 질문(마을로는 v0.21부터, 기록 복사는 v0.23부터 아래 단추 줄에 있다).
// 복사가 막혔을 때 글을 펼칠 칸(copy-text)은 접힌 질문 밖, 묶음 끝에 둔다(펼치지 않아도 보이게)
function uiSurveyEnd(answers, survey = UI_SURVEY) {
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
  const rankLabel = rank ? `랭크 ${rank.grade}, ${rank.score}점.${found.rankRecord ? ' 신기록!' : ''}${beforeGrade ? ` 지난 최고 ${beforeGrade}.` : ''}` : '';
  const growth = uiResultGrowth(summary, r);
  const seq = uiResultSeq(growth);
  let next = '';
  if (!record) try { next = uiNextGoal(summary, r, growth); } catch { next = ''; }
  let hook = '';
  if (!record) try { hook = uiStoryHook(summary); } catch { hook = ''; }
  // 살 게 있으면 마을로가 빛난다(새 프로필 기준)
  let canBuy = 0;
  try { canBuy = r.profile ? affordableCount(r.profile) : 0; } catch { canBuy = 0; }
  return `<section class="result-screen ${win ? 'win' : 'lose'}${lighthouse ? ' lighthouse' : ''}${rank ? ` has-rank rank-${rank.grade}` : ''}${growth ? ' has-growth' : ''}${record ? ' record' : ''} char-${played}" style="--seq:${seq}s" data-seq="${seq}" role="dialog" aria-modal="true" aria-labelledby="result-title" aria-describedby="result-rank-label">
      <div class="result-scroll" id="result-scroll">
        ${uiReachHead(summary, r, rankLabel)}
        ${hook ? `<p class="result-hook" id="result-hook"><i aria-hidden="true">${icon('tower')}</i><span>${uiEsc(hook)}</span></p>` : ''}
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
        ${uiShareMarkup(summary.byCause, { id: 'result-share', limit: 4, title: '이번 판 처치' })}
        ${uiRunStats(summary, r)}
        ${record ? '' : codex}
        ${record ? uiCopyArea('record-copy-text') : uiSurveyEnd(answers)}
      </div>
      ${record ? uiRecordBack() : uiResultActions(played, r.profile || null, { night: summary.night, step: r.stepUp && r.stepUp.opened ? r.stepUp.opened : uiSummaryStep(summary), stepUp: Boolean(r.stepUp && r.stepUp.opened), canBuy })}
    </section>`;
}
