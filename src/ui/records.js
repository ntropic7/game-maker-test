// v0.22 판 기록(설계 2판 §9): 시작 화면 · 망루의 "기록" → 최근 30판 목록(날짜 · 캐릭터 얼굴 · 결과 · 막 · 시간 · 구조 · 랭크 · 엽전)
// → 판을 누르면 결과 화면을 그 판 기록으로 다시 연다(새 화면을 만들지 않고, 아래 단추만 "돌아가기"). 옛 기록은 있는 칸만 보인다.
// 데이터는 Core-M runHistory(profile)(최신 먼저, 사본, rescued · char 채움). 이 모듈은 마크업과 기록 → 결과 요약 바꾸기만 맡는다(순수).
import { formatTime } from '../save.js';
import { icon, uiCharFace } from './icons.js';
import { uiCount, uiEsc, uiShardIcon } from './bag.js';
import { UI_RANK_GRADES, uiCharById } from './result.js';
import { uiV22Text } from './v22copy.js';

const uiRecNum = value => (Number.isFinite(Number(value)) ? Math.max(0, Math.round(Number(value))) : null);
const uiRecChar = entry => {
  if (entry && ['pio', 'daol', 'dodam'].includes(entry.char)) return entry.char;
  return entry && entry.experiment === 'weaver' ? 'daol' : entry && entry.experiment === 'builder' ? 'dodam' : 'pio';
};
// 엽전: 새 기록은 { total, parts }, 옛 기록(없음)은 null
export const uiRecordShards = entry => {
  const s = entry && entry.shards;
  if (s && typeof s === 'object') return uiRecNum(s.total);
  return uiRecNum(s);
};
const uiRecRank = entry => (entry && entry.rank && UI_RANK_GRADES.includes(entry.rank.grade) ? entry.rank : null);

// 날짜 "12.9 21:05"(그 기기 시각). 시각이 없거나 이상하면 빈칸
export function uiRecordDate(at) {
  const t = Number(at);
  if (!Number.isFinite(t) || t <= 0) return '';
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// 한 판의 칸들(있는 것만): 결과 · 막 · 시간 · 구조 · 엽전 · 랭크
export function uiRecordCells(entry) {
  const R = { dawn: uiV22Text('records.dawn'), fallen: uiV22Text('records.fallen') };
  const act = uiRecNum(entry && entry.act);
  const time = uiRecNum(entry && entry.time);
  const rescued = uiRecNum(entry && (entry.rescued ?? entry.banked));
  const shards = uiRecordShards(entry);
  const rank = uiRecRank(entry);
  return {
    char: uiRecChar(entry),
    win: Boolean(entry && entry.result === 'dawn'),
    result: entry && entry.result === 'dawn' ? R.dawn : entry && entry.result ? R.fallen : '',
    act: act ? uiV22Text('records.act', { n: act }) : '',
    time: time != null ? uiV22Text('records.time', { time: formatTime(time) }) : '',
    rescued: rescued != null ? uiV22Text('records.rescued', { n: uiCount(rescued) }) : '',
    shards,
    grade: rank ? rank.grade : null,
    date: uiRecordDate(entry && entry.at),
    n: uiRecNum(entry && entry.n),
  };
}

// 한 줄(줄 전체가 단추): [얼굴] 날짜 · 결과 꼬리표 / 막 · 시간 · 구조 · 엽전 · [랭크]
function uiRecordRow(entry, index) {
  const c = uiRecordCells(entry);
  const char = uiCharById(c.char);
  const facts = [c.act, c.time, c.rescued].filter(Boolean);
  const label = [c.date, char.name, c.result, ...facts, c.shards != null ? `${uiV22Text('records.shards')} ${c.shards}` : '', c.grade ? `${uiV22Text('records.rank')} ${c.grade}` : '', uiV22Text('records.open')]
    .filter(Boolean).join(', ');
  return `<li class="rec-item"><button class="rec-row char-${c.char}${c.win ? ' win' : ' lose'}" id="record-${index}" type="button" data-record="${index}" aria-label="${uiEsc(label)}">
      <i class="rec-face" aria-hidden="true">${uiCharFace(char.exp || 'pio')}</i>
      <span class="rec-body" aria-hidden="true">
        <span class="rec-top">${c.date ? `<span class="rec-date">${uiEsc(c.date)}</span>` : ''}${c.result ? `<em class="rec-result ${c.win ? 'rec-dawn' : 'rec-fallen'}">${uiEsc(c.result)}</em>` : ''}</span>
        <span class="rec-facts">${facts.map(text => `<span>${uiEsc(text)}</span>`).join('')}${c.shards != null ? `<span class="rec-shards"><i>${uiShardIcon()}</i>${c.shards}</span>` : ''}</span>
      </span>
      ${c.grade ? `<b class="rec-grade grade-${c.grade}" aria-hidden="true">${c.grade}</b>` : ''}
    </button></li>`;
}

// 목록(판 기록 판 몸통). 없으면 한 줄
export function uiRecordsView(list) {
  const rows = (Array.isArray(list) ? list : []).filter(entry => entry && typeof entry === 'object');
  if (!rows.length) return `<p class="rec-empty" id="records-empty"><i aria-hidden="true">${icon('record')}</i>${uiEsc(uiV22Text('records.empty'))}</p>`;
  return `<ul class="rec-list" id="records-list">${rows.map(uiRecordRow).join('')}</ul>`;
}

// 기록 한 줄 → 결과 화면 요약(summary)과 result(record: true). 있는 칸만 옮긴다 — 결과 화면의 각 묶음은 칸이 없으면 그리지 않는다.
// 받은 엽전은 기록의 { total, parts }(옛 기록은 없음), 마을 식구는 그 판 구조 수. 새로 찾은 봉인 · 건물 열림 · 다음 목표 · 질문은 다시 보이지 않는다
export function uiRecordSummary(entry) {
  const e = entry && typeof entry === 'object' ? entry : {};
  const rescued = uiRecNum(e.rescued ?? e.banked) ?? 0;
  const goal = uiRecNum(e.goal);
  const rank = uiRecRank(e);
  const summary = {
    result: e.result === 'dawn' ? 'dawn' : 'fallen',
    time: uiRecNum(e.time) ?? 0,
    banked: rescued,
    character: uiRecChar(e),
  };
  const copy = (key, value) => {
    if (value !== undefined && value !== null) summary[key] = value;
  };
  copy('act', uiRecNum(e.act));
  copy('night', e.night);
  copy('difficulty', e.difficulty);
  copy('step', uiRecNum(e.step)); // v0.27 스테이지 단계 · 고른 불씨 능력
  copy('embers', Array.isArray(e.embers) ? { powers: e.embers } : null);
  copy('voyage', e.voyage && Array.isArray(e.voyage.parts) ? e.voyage : null); // v0.35 항해한 배
  copy('deathCause', e.deathCause);
  copy('golds', e.golds);
  copy('kills', e.kills);
  copy('level', e.level);
  copy('evolutions', Array.isArray(e.evolutions) ? e.evolutions : null);
  copy('byCause', e.byCause && typeof e.byCause === 'object' ? e.byCause : null);
  // 가방: 새 기록 items({id: 단계}), 옛 기록 weapons(무기 단계)
  copy('items', e.items && typeof e.items === 'object' ? e.items : null);
  if (!summary.items && e.weapons && typeof e.weapons === 'object') summary.weapons = e.weapons;
  if (rank) summary.rank = { grade: rank.grade, score: uiRecNum(rank.score) ?? 0, parts: Array.isArray(rank.parts) ? rank.parts : [], ...(goal != null ? { goal, rescued } : {}) };
  if (goal != null) summary.mission = { rescued, goal, done: rescued >= goal };
  const shards = e.shards && typeof e.shards === 'object' ? e.shards : null;
  const total = uiRecordShards(e);
  const growth = total != null ? { shards: total, parts: shards && Array.isArray(shards.parts) ? shards.parts : [], people: rescued, newSeals: [], opened: [] } : null;
  return { summary, result: { record: true, ...(growth ? { growth } : {}) } };
}

// v0.22 기록 복사(오너가 채팅에 붙여 넣는다, PM): 마지막 판 summary는 그대로 두고, history는 최근 12판을 짧은 꼴로
// { at, char, result, time, act, rescued, kills, level, rank(등급), shards(합계), version, answers }. 없는 칸은 뺀다(옛 기록)
export function uiShortRun(entry) {
  const e = entry && typeof entry === 'object' ? entry : {};
  const rank = e.rank && typeof e.rank === 'object' ? e.rank.grade : e.rank;
  return {
    at: e.at,
    char: uiRecChar(e),
    result: e.result,
    time: e.time,
    act: e.act ?? undefined,
    rescued: e.rescued ?? e.banked,
    kills: e.kills ?? undefined,
    level: e.level ?? undefined,
    rank: rank ?? undefined,
    shards: uiRecordShards(e) ?? undefined,
    version: e.version ?? undefined,
    step: e.step ?? undefined,
    embers: Array.isArray(e.embers) ? e.embers : undefined,
    answers: e.answers && typeof e.answers === 'object' ? e.answers : undefined,
  };
}
export function uiShortLog(text) {
  let log = null;
  try { log = JSON.parse(text); } catch { return text; }
  if (!log || typeof log !== 'object' || !Array.isArray(log.history)) return text;
  log.history = log.history.slice(-12).map(uiShortRun);
  return JSON.stringify(log, null, 1);
}
