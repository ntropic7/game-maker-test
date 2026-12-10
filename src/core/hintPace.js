// v0.23 안내 줄 고르기(UI 팀, 지시서 v023-ui §3 끝): 팁끼리 덮어쓰는 문제.
// 코어의 팁(state.tip)은 그대로 "마지막 것이 이긴다"(코어 테스트가 그 값을 바로 읽는다). 화면에는 이 고르기를 거친 것만 보인다:
// - 한 번 뜬 팁은 판 시간 HINT_MIN(2.2초)은 남는다(자기 시간이 더 길면 그만큼). 그사이 온 팁은 줄을 서서 기다렸다 뜬다.
// - 위협(danger) 팁은 기다리는 줄 맨 앞에 선다. 보이는 위협 팁은 누구도 2.2초 안에 덮지 못한다(보통 팁 1.5초 규칙보다 넉넉하다).
// - 같은 글이 다시 오면 새로 띄우지 않고 그 시간만 늘린다. HINT_WAIT_MAX초 넘게 기다린 팁은 버린다(지난 일).
// 순수 함수(시각 t는 판 시간, 부르는 쪽이 준다 → 결정적, 멈춤 · 카드 창 동안은 흐르지 않는다). 시뮬레이션은 이 값을 읽지 않는다.
export const HINT_MIN = 2.2;
export const HINT_WAIT_MAX = 4.5;
export const HINT_QUEUE_MAX = 2;

export function createHintPace() {
  return { obj: null, shown: null, queue: [] };
}

// 매 걸음 뒤(main.js): state.tip 객체가 바뀌었으면(새 팁) 줄에 세운다. 같은 객체의 끝 시각이 당겨지면(도담 연습 성공 등) 따른다
export function hintPaceWatch(pace, tip, t) {
  if (tip === pace.obj) {
    if (tip && pace.shown && pace.shown.obj === tip) pace.shown.end = Math.min(pace.shown.end, Math.max(tip.until ?? t, pace.shown.start + HINT_MIN));
    return;
  }
  pace.obj = tip || null;
  if (!tip || !tip.text) return;
  const item = { text: tip.text, speaker: tip.speaker || null, tone: tip.tone || null, dur: Math.max(0, (tip.until ?? t) - t), at: t, obj: tip };
  const shown = pace.shown;
  if (shown && shown.text === item.text && shown.speaker === item.speaker && t < shown.end) {
    shown.end = Math.max(shown.end, t + item.dur);
    shown.obj = tip;
    return;
  }
  pace.queue = pace.queue.filter(q => q.text !== item.text);
  if (item.tone === 'danger') {
    const at = pace.queue.findIndex(q => q.tone !== 'danger');
    pace.queue.splice(at < 0 ? pace.queue.length : at, 0, item);
  } else {
    pace.queue.push(item);
  }
  // 줄이 길면 뒤의 보통 팁부터 버린다(위협은 남긴다)
  while (pace.queue.length > HINT_QUEUE_MAX) {
    let drop = -1;
    for (let i = pace.queue.length - 1; i >= 0; i--) if (pace.queue[i].tone !== 'danger') { drop = i; break; }
    pace.queue.splice(drop < 0 ? pace.queue.length - 1 : drop, 1);
  }
}

// 지금 보일 팁 { text, speaker, tone, start, end } | null. 기다리는 팁은 보이는 팁이 HINT_MIN을 채우면(또는 끝나면) 차례로 뜬다
export function hintPaceAt(pace, t) {
  const shown = pace.shown;
  if (shown && t >= Math.max(shown.end, shown.start + HINT_MIN)) pace.shown = null;
  if (pace.queue.length) pace.queue = pace.queue.filter(q => t - q.at <= HINT_WAIT_MAX);
  if (pace.queue.length && (!pace.shown || t >= pace.shown.start + HINT_MIN)) {
    const next = pace.queue.shift();
    pace.shown = { ...next, start: t, end: t + Math.max(HINT_MIN, next.dur - (t - next.at)) };
  }
  return pace.shown;
}
