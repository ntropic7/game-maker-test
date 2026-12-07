// 결과 화면·시작 화면 조각(순수 함수). 이벤트 연결과 스크롤은 ui.js가 맡는다.
// v0.19 1탄 완성판: 캐릭터가 곧 출발 단추다(피오 탄막 · 다올 장판 · 도담 설치). 2탄 안개 나루는 "준비 중"(잠김).
// 결과 화면은 위에서 아래로: 제목(어떻게 끝났나) → 새로 발견 → 이번 판 가방 → 무기별 처치 → 상자·등롱 → 캐릭터 단추 → 도감 → 마을로 + 질문.
import { formatTime } from '../save.js';
import { ITEM_BY_ID, EVOLUTION_BY_WEAPON } from '../core/items.js';
import { icon, uiCharFace } from './icons.js';
import { uiEsc, uiItemIcon, uiItemIconName, uiCatOf, uiShareMarkup, uiFoundCounts, uiFoundLine, uiToward, UI_CAT_ORDER } from './bag.js';
import { uiStartGiftRow, uiStageName, uiAchieveNew } from './meta.js';

// 조사 도우미는 bag.js에 있다(상자 문장도 쓴다). 예전처럼 여기서도 꺼내 쓸 수 있게 내보낸다.
export { uiToward };

// v0.19 오너 질문(설계 §12): 몬스터·흐름 / 아이템 구분 / 이동 + 빠져듦(x1) · 한 판 더(x3).
// x1·x3 문구는 v0.14부터 그대로다(판 기록 비교). 1탄 판만 있으므로 캐릭터와 상관없이 같은 질문을 쓴다.
export const UI_SURVEY = [
  { id: 'v1', kind: 'yn', text: '몬스터와 판 흐름이 끝까지 재미있었나요?' },
  { id: 'v2', kind: 'yn', text: '아이템 종류가 잘 구분되고, 모으는 재미가 있었나요?' },
  { id: 'v3', kind: 'yn', text: '이동이 부드러웠나요?' },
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
  { id: 'pio', exp: null, name: '피오', kind: '탄막', desc: '빛탄을 마구 쏘는 등불 꼬마' },
  { id: 'daol', exp: 'weaver', name: '다올', kind: '장판', desc: '빛실로 휘감아 태우는 아이' },
  { id: 'dodam', exp: 'builder', name: '도담', kind: '설치', desc: '멈추면 포탑이 뚝딱' },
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
  return `data-night="${night}" data-path="${path}" data-char="${char.id}"${char.exp ? ` data-experiment="${char.exp}"` : ''}${fresh ? ' data-intro="1"' : ''}${opts.deep ? ' data-difficulty="deep"' : ''}`;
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

// opts(v0.20): night(고른 밤) · deep(깊은 밤) · gift(고른 시작 선물) · showStage(출발 단추에 밤 이름을 작게)
export function uiStartBlock(profile, selected, opts = {}) {
  const char = uiCharById(selected);
  const night = opts.night === 'ferry' ? 'ferry' : 'orchard';
  const deep = Boolean(opts.deep);
  const sub = opts.showStage || deep ? `<small class="sb-sub">${uiEsc(uiStageName(night))}${deep ? ' · 깊은 밤' : ''}</small>` : '';
  // 캐릭터 정보(무기 넷 · 진화 · 요령)는 세 캐릭터 모두
  const info = `<button class="icon-button char-info" id="char-info" type="button" aria-label="${uiEsc(`${char.name} 정보 보기`)}">${icon('info')}</button>`;
  return `<p class="char-desc" id="char-desc"><b>${uiEsc(char.name)}</b>${uiEsc(char.desc)}</p>
      ${uiStartGiftRow(profile, char.id, opts.gift)}
      <div class="start-row">
        <button class="primary start-button start-char${sub ? ' has-sub' : ''}${deep ? ' deep' : ''}" id="start-btn" type="button" ${uiStartData(char.id, profile, 'title', { night, deep })}><span class="sb-main">${uiEsc(uiToward(char.name))} 출동<i aria-hidden="true">${icon('arrow')}</i></span>${sub}</button>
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
export const UI_RANK_TITLE = { S: '눈부신 새벽이야!', A: '멋지게 해냈어!', B: '잘 버텼어!', C: '아슬아슬했어!', D: '긴 밤이었어…' };
const UI_RANK_TIPS = {
  rescue: '주민을 더 많이 데려와 맡겨 봐.',
  dawn: '구조 목표를 채우고 누리를 데려가야 새벽이 와.',
  gold: '주민과 적을 함께 끌고 와 금빛 귀환을 노려.',
  beacon: '빛갉이가 붙으면 먼저 떼어 내. 등대가 먼저야.',
  safe: '빨간 예고가 보이면 먼저 비켜.',
  growth: '상자를 열어 무기를 진화시켜 봐.',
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
  if (summary.result === 'dawn') return '새벽이 밝았어!';
  if (summary.deathCause === 'lighthouse') return '등대가 꺼졌어…';
  return '등불이 꺼졌어…';
}

// 이번 판 가방: summary.items({id: 단계}) + summary.evolutions([무기 id]). 옛 요약(weapons)도 받는다.
// 무기·장비는 단계 점이 있는 칸, 등대·구조대는 작은 칸, 진화는 금빛 이름표로.
export function uiRunBagParts(summary) {
  const items = summary && summary.items && typeof summary.items === 'object' ? summary.items : (summary && summary.weapons) || {};
  const evolved = new Set(Array.isArray(summary && summary.evolutions) ? summary.evolutions : []);
  const parts = Object.entries(items)
    .filter(([id, level]) => ITEM_BY_ID[id] && Number(level) > 0 && !ITEM_BY_ID[id].instant)
    .map(([id, level]) => ({ id, item: ITEM_BY_ID[id], cat: ITEM_BY_ID[id].cat, level: Math.min(Number(level), ITEM_BY_ID[id].max), evolved: evolved.has(id) }));
  parts.sort((a, b) => UI_CAT_ORDER.indexOf(a.cat) - UI_CAT_ORDER.indexOf(b.cat));
  const evolutions = [...evolved].map(id => EVOLUTION_BY_WEAPON[id]).filter(Boolean);
  return { parts, evolutions };
}

function uiRunBagMarkup(summary) {
  const { parts, evolutions } = uiRunBagParts(summary);
  if (!parts.length && !evolutions.length) return '';
  const slot = part => {
    const max = part.item.max;
    const glyph = part.evolved && EVOLUTION_BY_WEAPON[part.id] ? icon(uiItemIconName(EVOLUTION_BY_WEAPON[part.id], 'evolution')) : uiItemIcon(part.item, part.cat);
    const pips = part.evolved ? '<span class="rb-star"></span>' : `<span class="bs-pips">${Array.from({ length: max }, (_, i) => `<i${i < part.level ? ' class="on"' : ''}></i>`).join('')}</span>`;
    return `<i class="rb-slot cat-${part.cat}${part.evolved ? ' evolved' : ''}" data-item="${part.id}">${glyph}${pips}</i>`;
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
    if (entry.type === 'evolutions') return icon(uiItemIconName(EVOLUTION_BY_WEAPON[entry.id] || { id: `evo:${entry.id}` }, 'evolution'));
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

// 캐릭터 단추: 방금 한 캐릭터 "다시"(넓게, 주 단추) + 다른 둘(작게). 탭 한 번에 1탄으로 출발.
export function uiCharButtons(played, profile, opts = {}) {
  const ids = [played, ...UI_CHARS.map(char => char.id).filter(id => id !== played)];
  return `<div class="char-go-row" id="char-go">${ids.map((id, i) => {
    const char = uiCharById(id);
    const again = i === 0;
    const text = again ? `${char.name} 다시` : char.name;
    return `<button class="char-go char-${char.id}${again ? ' again' : ''}" id="go-${char.id}" type="button" ${uiStartData(char.id, profile, 'retry', opts)} aria-label="${uiEsc(again ? `${uiToward(char.name)} 다시 출발` : `${uiToward(char.name)} 출발`)}">
        <i class="cg-face" aria-hidden="true">${uiCharArt(char.id)}</i>
        <span class="cg-text" aria-hidden="true"><b>${uiEsc(text)}</b>${again ? '' : `<small>${uiEsc(char.kind)}</small>`}</span>
      </button>`;
  }).join('')}</div>`;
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
      <button class="ghost copy-button" id="copy-btn" type="button">판 기록 복사</button>
      <textarea class="copy-fallback" id="copy-text" readonly hidden aria-label="판 기록"></textarea>
    </div>`;
}

// 맨 아래 묶음: 마을로 + 질문 접기 줄 + 접힌 질문·기록 복사.
function uiSurveyEnd(answers, survey = UI_SURVEY) {
  const answered = uiSurveyAnswered(answers, survey);
  return `<div class="result-end" id="survey">
          <div class="result-foot">
            <button class="ghost village-button" id="village-btn" type="button">${icon('house')}마을로</button>
            <button class="survey-toggle" id="survey-toggle" type="button" aria-expanded="false" aria-controls="survey-body">
              <span class="st-label" id="survey-label">${uiSurveyLabel(answered, survey.length)}</span>
              <span class="st-count" id="survey-count">${answered}/${survey.length}</span>
              <span class="st-chev" aria-hidden="true"></span>
            </button>
          </div>
          ${uiSurveyBody(answers, answered, survey)}
        </div>`;
}

// 결과 화면 전체. result = applyRun()의 반환(scene·defeatHint·records·profile·found …).
export function uiResultMarkup({ summary, answers, result }) {
  const win = summary.result === 'dawn';
  const r = result || {};
  const played = uiSummaryChar(summary);
  const time = formatTime(summary.time);
  const banked = summary.banked || 0;
  const sub = r.scene || (win ? `누리와 주민 ${banked}명이 돌아왔어 · ${time}` : `${time}까지 버텼어. 맡긴 주민은 모두 무사해.`);
  const lighthouse = !win && summary.deathCause === 'lighthouse';
  const defeat = !win && r.defeatHint
    ? `<p class="result-defeat"><span class="rd-icon" aria-hidden="true">${icon(lighthouse ? 'tower' : 'lamp')}</span><span>${uiEsc(r.defeatHint)}</span></p>`
    : '';
  const counts = r.found && r.found.evolutions ? r.found : uiFoundCounts(r.profile);
  const codex = counts && counts.evolutions
    ? `<p class="result-found" id="result-found"><i aria-hidden="true">${icon('book')}</i><span>도감</span><b>${uiEsc(uiFoundLine(counts))}</b></p>`
    : '';
  const sigil = win ? 'sun' : lighthouse ? 'tower' : 'lamp';
  // v0.20 랭크: 머리 왼쪽의 큰 도장이 첫눈에 들어오고, 오른쪽에 제목 · 장면 · 점수(최고 기록이면 꼬리표)
  const rank = summary.rank && UI_RANK_GRADES.includes(summary.rank.grade) ? summary.rank : null;
  const found = r.found || {};
  const before = found.rankBefore && typeof found.rankBefore === 'object' ? found.rankBefore.grade : found.rankBefore;
  // 기록 꼬리표: 신기록이면 "신기록!", 전에 랭크가 있었으면 작게 "지난 최고 B"
  const beforeGrade = before && UI_RANK_GRADES.includes(before) ? before : null;
  const tags = rank ? [
    summary.difficulty === 'deep' ? `<span class="rank-deep" id="rank-deep"><i aria-hidden="true">${icon('moon')}</i>깊은 밤</span>` : '',
    found.rankRecord ? `<span class="rank-new" id="rank-new"><i class="rb-star"></i>신기록!</span>` : '',
    beforeGrade ? `<span class="rank-before" id="rank-before">지난 최고 ${beforeGrade}</span>` : '',
    summary.mission && summary.mission.goal ? `<span class="rank-goal${summary.mission.done || rank.missionMet ? ' met' : ''}">구조 목표 ${Math.round(summary.mission.rescued ?? banked)}/${summary.mission.goal}</span>` : '',
  ].filter(Boolean).join('') : '';
  const rankLabel = rank ? `랭크 ${rank.grade}, ${rank.score}점.${found.rankRecord ? ' 신기록!' : ''}${beforeGrade ? ` 지난 최고 ${beforeGrade}.` : ''}` : '';
  return `<section class="result-screen ${win ? 'win' : 'lose'}${lighthouse ? ' lighthouse' : ''}${rank ? ` has-rank rank-${rank.grade}` : ''} char-${played}" role="dialog" aria-modal="true" aria-labelledby="result-title" aria-describedby="result-rank-label">
      <div class="result-scroll" id="result-scroll">
        <header class="result-head${rank ? ' with-rank' : ''}">
          ${uiRankStamp(rank)}
          <div class="rh-text">
            ${rank
              ? `<h2 id="result-title" class="grade-title" tabindex="-1">${uiEsc(UI_RANK_TITLE[rank.grade])}</h2>
            <p class="result-outcome" id="result-outcome"><span class="result-sigil" aria-hidden="true">${icon(sigil)}</span>${uiEsc(uiResultTitle(summary))}</p>`
              : `<h2 id="result-title" tabindex="-1"><span class="result-sigil" aria-hidden="true">${icon(sigil)}</span>${uiEsc(uiResultTitle(summary))}</h2>`}
            <p class="result-sub" id="result-scene">${uiEsc(sub)}</p>
            ${tags ? `<p class="rank-tags">${tags}</p>` : ''}
          </div>
          <span class="sr-only" id="result-rank-label">${uiEsc(rankLabel)}</span>
        </header>
        ${uiRankParts(rank)}
        ${defeat}
        ${uiCharButtons(played, r.profile || null, { night: summary.night, deep: summary.difficulty === 'deep' })}
        ${uiAchieveNew(r.achievements)}
        ${uiFoundStrip(r.found)}
        ${uiRunBagMarkup(summary)}
        ${uiShareMarkup(summary.byCause, { id: 'result-share', limit: 4, title: '이번 판 처치' })}
        ${uiRunStats(summary, r)}
        ${codex}
        ${uiSurveyEnd(answers)}
      </div>
    </section>`;
}
