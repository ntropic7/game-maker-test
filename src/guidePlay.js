// v0.40 처음 겪는 공격의 안내를 언제 열고, 그동안 시간을 얼마나 늦추나(설계 docs/design/afterlight-v040-clear-eyes.md §3).
// 무엇을 어떻게 하는지 · 어디로 가는지는 core/guide.js, 글은 ui/guideBand.js, 싸움터의 표시는 render/guideFx.js.
// 공격마다 프로필에 한 번. 안내를 보고도 그 공격에 맞으면 다음에 나올 때 한 번 더(느려지지 않고 글과 표시만), 모두 GP_TIMES번까지.
// 카드 창 · 멈춤 · 보스 등장 연출 동안에는 안내도 함께 선다(main.js가 blocked로 알린다).
import { GUIDE, guideFor, guideLive, guideMinor, guideOf, guideOpen, guideRed, guideSpot, guideWatch } from './core/guide.js';

const GP_KEY = 'afterlight-guide-v1';
const GP_PACE = 0.07; // 느려진 동안 시간이 가는 빠르기
const GP_TIMES = 3;
const GP_LEAST = 1.5; // 글은 적어도 이만큼(실제 초) 남는다
const GP_LATE = 0.5; // 이만큼(판 시간 초)까지는 늦게라도 연다
const GP_REST = new Set(['playing', 'cards', 'chest']); // 판이 이어지는 동안. 그 밖(쓰러짐 · 새벽)이면 안내를 거두고 제 빠르기로 간다
// 두 줄을 읽는 데 걸리는 시간(실제 초)
const gpRead = ({ what, order }) => Math.max(1.6, Math.min(2.6, 1 + (what.length + order.length) * 0.04));

export function guideRead(store) {
  try {
    const raw = JSON.parse((store && store.getItem(GP_KEY)) || 'null');
    const seen = {};
    const owed = {};
    if (raw && raw.seen) for (const id of Object.keys(raw.seen)) if (GUIDE[id] && raw.seen[id] > 0) seen[id] = Math.min(GP_TIMES, Math.round(raw.seen[id]));
    if (raw && raw.owed) for (const id of Object.keys(raw.owed)) if (GUIDE[id] && raw.owed[id]) owed[id] = 1;
    return { seen, owed, on: !raw || raw.on !== false };
  } catch {
    return { seen: {}, owed: {}, on: true };
  }
}

// allowed(state) 안내를 열어도 되는 판인가 · held() 지금은 기다려야 하나(진화하는 순간 등) · onOpen(view) 뜬다 · onSettle() 읽을 틈이 지나 시간이 다시 흐른다 · onClose()
export function createGuide({ store, allowed, held, onOpen, onSettle, onClose }) {
  let data = guideRead(store);
  let now = null; // { g, first, slow, age, least }
  let pace = 1;
  let last = null; // 방금 지나간 안내(늦게 닿은 탄도 그 공격이다)
  let wait = null; // 카드 창이 열려 있거나 다른 안내를 읽는 중에 시작된 공격

  const write = () => { try { store.setItem(GP_KEY, JSON.stringify({ v: 1, seen: data.seen, owed: data.owed, on: data.on })); } catch { /* 저장이 막혀도 게임은 이어진다 */ } };
  function close() {
    if (!now) return;
    last = { id: now.g.id, t: now.g.until };
    now = null;
    onClose();
  }
  function open(state, id, event, ready = false) {
    const first = !data.seen[id];
    const row = GUIDE[id];
    if (now && now.g.on && (!first || (guideMinor(id) && !guideMinor(now.g.id)))) return false; // 보스의 공격을 안내하는 동안 다른 것이 밀어내지 않는다
    if ((row.late && !ready) || state.phase !== 'playing' || held() || (now && now.slow > 0)) { // 읽는 중인 것을 덮지 않는다
      if (!wait || state.t >= wait.t) wait = { id, event, t: state.t + (ready ? 0 : row.late) };
      return false;
    }
    const g = guideOpen(state, id, event);
    if (!guideLive(state, g)) return false; // 그사이 끊어 냈다
    close();
    wait = null;
    now = { g, first, slow: first ? gpRead(row) : 0, age: 0, least: first ? gpRead(row) + 0.6 : GP_LEAST };
    data.seen[id] = (data.seen[id] || 0) + 1;
    delete data.owed[id];
    write();
    onOpen({ id, what: row.what, order: row.order, mark: row.mark, first });
    return true;
  }

  return {
    // 걸음마다 나온 사건
    offer(state, event) {
      if (!data.on || !allowed(state)) return;
      if (event.type === 'playerHit') {
        for (const id of [now && now.g.id, last && state.t - last.t < 2 ? last.id : null]) {
          if (id && guideFor(id, event.cause) && data.seen[id] < GP_TIMES && !data.owed[id]) { data.owed[id] = 1; write(); }
        }
        return;
      }
      const id = guideOf(state, event);
      if (id) { if (!data.seen[id] || data.owed[id]) open(state, id, event); } else if (!data.seen.red && guideRed(state, event)) open(state, 'red', event);
    },
    // 실제 시간 dt초가 흘렀다. 돌려주는 값 = 이 프레임에 판의 시간이 가는 빠르기(0.1~1)
    tick(dt, state, blocked) {
      if (!GP_REST.has(state.phase)) { // 읽는 사이에 쓰러지면 쓰러지는 장면이 스무 배 느리게 흘렀다
        if (now || wait || pace < 1) this.reset();
        return 1;
      }
      if (blocked) return pace;
      if ((!now || now.slow <= 0) && data.on && allowed(state) && !held()) {
        if (wait && state.t >= wait.t) {
          const { id, event, t } = wait;
          wait = null;
          if (state.t - t < GP_LATE) open(state, id, event, true);
        } else if (!now && !wait) {
          const id = guideWatch(state, data.seen);
          if (id && !data.seen[id]) open(state, id, null);
        }
      }
      if (now) {
        const reading = now.slow > 0;
        now.slow -= dt;
        now.age += dt;
        now.g.on = guideLive(state, now.g);
        if (now.g.on) guideSpot(state, now.g);
        else {
          now.g.spot = null;
          now.slow = Math.min(now.slow, 0);
        }
        if (!now.g.on && now.age >= now.least) close();
        else if (reading && now.slow <= 0) onSettle();
      }
      const to = now && now.slow > 0 ? GP_PACE : 1;
      pace += (to - pace) * Math.min(1, dt * (to < pace ? 16 : 6));
      if (Math.abs(to - pace) < 0.02) pace = to;
      return pace;
    },
    busy: () => Boolean(now) && now.slow > 0,
    // 그리는 쪽이 읽는다
    view: () => (now ? { id: now.g.id, mark: GUIDE[now.g.id].mark, spot: now.g.spot, slow: now.slow > 0, boss: now.g.boss } : null),
    reset() {
      close();
      last = null;
      wait = null;
      pace = 1;
    },
    // seen = 이미 본 것으로 칠 안내(시험 · 확인 도구)
    clear(seen = {}) {
      data = { seen: { ...seen }, owed: {}, on: true };
      write();
    },
    // 설정의 "처음 보는 공격 안내". 적 카드("처음 보는 적 안내")와 따로다: 카드는 판을 멈추고, 이 안내는 멈추지 않는다
    on: () => data.on,
    setOn(on) {
      data.on = on;
      write();
      if (!on) close();
    },
    seen: () => ({ ...data.seen }),
  };
}
