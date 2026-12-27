// v0.22 빛 머금기(Core-A, 설계 docs/design/afterlight-v022-signature.md §2): 충전된 등대에 INFUSION.minBank명 이상 맡기면
// 무기가 빛을 머금는다. 이 모듈은 상태·사건·HUD·요약만 맡는다. 무기 피해 ×mult·대기 ×cooldown·기본 피해 ×baseScale은
// Core-W가 infusionOn(state)와 INFUSION 수치로 무기에 적용한다(이름 고정).
// - state.infusion = { until, dur, gold } | null. dur는 지금 막대의 전체 길이(다시 맡겨 늘면 그 순간 남은 시간으로 다시 찬다)
// - 사건 infuse { dur, n, gold, captives }(dur = 이번 맡기기 뒤 남은 초) · infuseEnd {}
// - 요약 stats.infusion = { count, time, kills }(머금은 횟수·머금은 초·머금은 동안 처치. 처치는 머금기를 켠 맡기기의 폭발 처치를 빼고 센다)
// 순환 금지: 무기 모듈(items·weapons·combat)이 이 파일을 읽으므로 config만 가져온다(사건은 run.emit과 같은 모양
// { type, t, ...상세 }로 state.events에 직접 넣는다. 사건 이름 검사(event-names 테스트)가 읽는 꼴 그대로).
import { INFUSION } from './config.js';

function infusionStats(state) {
  return state.stats.infusion || (state.stats.infusion = { count: 0, time: 0, kills: 0, mark: state.stats.kills || 0 });
}

// 지금 무기가 빛을 머금었나(Core-W가 매 사격·피해에 읽는다)
export function infusionOn(state) {
  const infusion = state.infusion;
  return Boolean(infusion) && state.t < infusion.until;
}

// 맡기기(lighthouse.resolveBank)에서 부른다: n = 맡긴 사람(손주 2명 몫), captives = 그중 붙잡혔던 사람 수, gold = 금빛 귀환.
// 충전·인원 문턱은 부르는 쪽이 본다. 길이 = n × perVillager + captives × captiveBonus, 금빛이면 × goldScale. 최대 cap(금빛 goldCap).
// 머금은 동안 다시 맡기면 남은 시간에 더한다(그 맡기기의 최대값 안에서, 이미 금빛이면 goldCap).
export function startInfusion(state, { n, gold = false, captives = 0 }) {
  const stats = infusionStats(state);
  const on = infusionOn(state);
  const goldNow = Boolean(gold) || (on && Boolean(state.infusion.gold));
  const cap = goldNow ? INFUSION.goldCap : INFUSION.cap;
  let add = n * INFUSION.perVillager + captives * INFUSION.captiveBonus;
  if (gold) add *= INFUSION.goldScale;
  const left = on ? state.infusion.until - state.t : 0;
  const dur = Math.min(cap, left + add);
  if (on) {
    state.infusion.until = state.t + dur;
    state.infusion.dur = dur;
    state.infusion.gold = goldNow;
  } else {
    state.infusion = { until: state.t + dur, dur, gold: goldNow };
    stats.count += 1;
    // 이 맡기기의 폭발 처치는 머금은 동안 처치에 넣지 않는다(지금까지 처치 수부터 센다)
    stats.mark = state.stats.kills || 0;
  }
  state.events.push({ type: 'infuse', t: state.t, dur: Math.round(dur * 100) / 100, n, gold: goldNow, captives });
  return dur;
}

// 매 틱(director.updateDirector). 머금은 시간·처치를 세고, 끝나면 infuseEnd.
export function updateInfusion(state, dt) {
  const infusion = state.infusion;
  if (!infusion) return;
  const stats = infusionStats(state);
  const kills = state.stats.kills || 0;
  stats.kills += Math.max(0, kills - stats.mark);
  stats.mark = kills;
  if (state.t >= infusion.until) {
    // 마지막 틱 몫만 더한다(늦게 끝나도 정해진 길이보다 길게 세지 않게)
    stats.time += Math.max(0, Math.min(dt, infusion.until - (state.t - dt)));
    state.infusion = null;
    state.events.push({ type: 'infuseEnd', t: state.t });
    return;
  }
  stats.time += dt;
}

// hud.infusion = { left, dur, gold } | null
export function infusionHud(state) {
  if (!infusionOn(state)) return null;
  const infusion = state.infusion;
  return { left: Math.round((infusion.until - state.t) * 100) / 100, dur: infusion.dur, gold: Boolean(infusion.gold) };
}

// 판 요약 infusion { count, time, kills }
export function infusionSummary(state) {
  const stats = state.stats.infusion;
  if (!stats) return { count: 0, time: 0, kills: 0 };
  return { count: stats.count, time: Math.round(stats.time * 10) / 10, kills: stats.kills };
}
