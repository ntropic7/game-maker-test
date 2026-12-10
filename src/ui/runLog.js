// v0.23 판 기록 복사를 나중에도(UI 팀, 지시서 v023-ui §1. 오너 테스트 #4: "판기록복사를 뒤에도할수있도록 해줘 잊고 닫아버렸네").
// 판이 끝날 때 그 판의 복사용 기록을 저장한다. 꼴은 결과 화면 복사(main.js getLog)와 같다:
//   { game, version, summary, answers, history(최근 12판 짧은 꼴), nights, frames, quality, screen, ua }
// - 최근 UI_RUNLOG_MAX판만, 전체 UI_RUNLOG_BYTES 글자 안(localStorage 5MB 안에서 넉넉하게). 넘치면 옛 판부터 버리고, 한 판이 혼자 넘치면 긴 목록부터 줄인다.
// - 프로필과 따로 둔 열쇠(UI_RUNLOG_KEY). 저장이 막혀도(사생활 보호 창 · 아티팩트) 게임은 멈추지 않는다(main.js store가 메모리로 받는다).
// - 짝짓기: 판 기록(profile.history)의 at(판이 끝난 시각). 저장된 기록이 없는 옛 판은 그 판 history 항목과 최근 12판 짧은 꼴로 같은 꼴을 만든다.
// - 질문 답(answers)을 나중에 달면 그 판 기록(answers · 짧은 history의 그 판 answers)에도 넣는다.
// 순수 함수(저장소는 부르는 쪽이 넘긴다)
import { GAME_VERSION } from '../core/config.js';
import { uiShortRun } from './records.js';

export const UI_RUNLOG_KEY = 'afterlight-runlogs-v1';
export const UI_RUNLOG_MAX = 5;
export const UI_RUNLOG_BYTES = 300 * 1024;
export const UI_RUNLOG_HISTORY = 12;

const uiRunLogSize = value => {
  try {
    return JSON.stringify(value).length;
  } catch {
    return Infinity;
  }
};
const uiRunLogCopy = value => JSON.parse(JSON.stringify(value));

// 저장된 목록 [{ at, log }](오래된 것 먼저). 깨졌으면 빈 목록
export function uiRunLogsRead(store) {
  try {
    const raw = JSON.parse((store && store.getItem(UI_RUNLOG_KEY)) || 'null');
    const list = raw && Array.isArray(raw.runs) ? raw.runs : [];
    return list.filter(item => item && Number.isFinite(Number(item.at)) && item.log && typeof item.log === 'object').slice(-UI_RUNLOG_MAX);
  } catch {
    return [];
  }
}

export function uiRunLogsWrite(store, list) {
  try {
    store.setItem(UI_RUNLOG_KEY, JSON.stringify({ v: 1, runs: list }));
    return true;
  } catch {
    return false;
  }
}

// 한 판 기록이 혼자 상한을 넘으면 긴 목록부터 줄인다(요약의 맡기기 · 떨굼 · 금빛 기록, 실험 반지름, 처치 원인)
const UI_RUNLOG_TRIM = [
  log => { if (log.summary && log.summary.experiment && Array.isArray(log.summary.experiment.radii)) log.summary.experiment.radii = log.summary.experiment.radii.slice(-10); },
  log => { for (const key of ['bankLog', 'dropLog', 'goldLog']) if (log.summary && Array.isArray(log.summary[key])) log.summary[key] = log.summary[key].slice(-30); },
  log => { if (Array.isArray(log.history)) log.history = log.history.slice(-6); },
  log => { for (const key of ['bankLog', 'dropLog', 'goldLog', 'cards', 'evolutions', 'midbosses']) if (log.summary && Array.isArray(log.summary[key])) log.summary[key] = log.summary[key].slice(-8); },
  log => { if (log.summary) for (const key of ['byCause', 'kinds', 'nights', 'crossings']) delete log.summary[key]; delete log.nights; },
];
export function uiRunLogShrink(log, bytes = UI_RUNLOG_BYTES) {
  let out = uiRunLogCopy(log);
  for (const step of UI_RUNLOG_TRIM) {
    if (uiRunLogSize(out) <= bytes) break;
    step(out);
  }
  if (uiRunLogSize(out) > bytes) out = { game: out.game, version: out.version, summary: null, answers: out.answers || {}, history: [], trimmed: true };
  else if (uiRunLogSize(log) > bytes) out.trimmed = true;
  return out;
}

// 새 판 기록을 더한 목록(같은 at이면 바꾼다). 최근 max판 · 전체 bytes 글자 안
export function uiRunLogsAdd(list, at, log, { max = UI_RUNLOG_MAX, bytes = UI_RUNLOG_BYTES } = {}) {
  const stamp = Number(at);
  if (!Number.isFinite(stamp) || !log || typeof log !== 'object') return Array.isArray(list) ? list : [];
  const one = uiRunLogShrink(log, bytes);
  const next = [...(Array.isArray(list) ? list : []).filter(item => item && Number(item.at) !== stamp), { at: stamp, log: one }].slice(-Math.max(1, max));
  while (next.length > 1 && uiRunLogSize(next) > bytes) next.shift();
  return next;
}

export function uiRunLogFind(list, at) {
  const stamp = Number(at);
  if (!Number.isFinite(stamp) || !Array.isArray(list)) return null;
  const item = list.find(entry => entry && Number(entry.at) === stamp);
  return item ? item.log : null;
}

// 질문 답을 그 판 기록에 넣은 새 목록(그 판 기록이 없으면 그대로)
export function uiRunLogAnswer(list, at, answers) {
  const stamp = Number(at);
  if (!Array.isArray(list) || !Number.isFinite(stamp)) return Array.isArray(list) ? list : [];
  return list.map(item => {
    if (!item || Number(item.at) !== stamp) return item;
    const log = { ...item.log, answers: { ...(answers || {}) } };
    if (Array.isArray(log.history)) log.history = log.history.map(run => (run && Number(run.at) === stamp ? { ...run, answers: { ...(answers || {}) } } : run));
    return { at: item.at, log };
  });
}

// 판 기록 history → 짧은 꼴 최근 12판
export const uiRunLogHistory = history => (Array.isArray(history) ? history : []).filter(entry => entry && typeof entry === 'object').slice(-UI_RUNLOG_HISTORY).map(uiShortRun);

// 저장된 기록이 없는 옛 판: 그 판 history 항목(summary 자리)과 최근 12판 짧은 꼴. frames · quality는 그 판에 재지 않아 null, 기기는 지금 기기
export function uiRunLogFromHistory(profile, entry, device = {}) {
  const p = profile && typeof profile === 'object' ? profile : {};
  const e = entry && typeof entry === 'object' ? uiRunLogCopy(entry) : null;
  const history = Array.isArray(p.history) ? p.history : [];
  // 그 판까지의 최근 12판(그 판이 마지막에 오게)
  const upto = e && e.at !== undefined ? history.findIndex(item => item && item.at === e.at) : -1;
  const upTo = upto >= 0 ? history.slice(0, upto + 1) : history;
  return {
    game: 'afterlight-caravan',
    version: (e && e.version) || GAME_VERSION,
    summary: e,
    answers: (e && e.answers && typeof e.answers === 'object') ? e.answers : {},
    history: uiRunLogHistory(upTo),
    nights: p.nights || null,
    frames: null,
    quality: null,
    screen: device.screen || null,
    ua: device.ua || null,
    fromHistory: true,
  };
}

export const uiRunLogText = log => JSON.stringify(log, null, 1);
