// v0.38 돌거북의 몸(갯마을). 등딱지는 납작한 타원이고 가운데에 등대가 서 있다: 배는 들어가지 못하고, 바다의 적은 여기에 올라붙는다.
// 읽기만 하는 셈이다. beacon.js · run.js · enemies.js가 함께 읽으므로 다른 규칙 파일을 읽지 않는다(swarmRule.js도 잎이다).
import { SEA_SHELL, SEA_HOME, SHIP_GEAR, VOYAGE, VOYAGE_PRESS, VOYAGE_STAGES } from './voyageTable.js';
import { swarmAt } from './swarmRule.js';
import { clamp, lerp } from './math.js';

export const SHELL_X = SEA_HOME.x;
export const SHELL_Y = SEA_HOME.y + SEA_SHELL.dy;

// 등딱지 가장자리의 한 자리(a = 가운데에서 본 각도, out = 가장자리에서 바깥으로)
export function shellPoint(out, a, pad = 0) {
  out.x = SHELL_X + Math.cos(a) * (SEA_SHELL.rx + pad);
  out.y = SHELL_Y + Math.sin(a) * (SEA_SHELL.ry + pad);
  return out;
}
// 가운데에서 본 각도(타원을 둥글게 펴서 잰다)
export const shellAngle = (x, y) => Math.atan2((y - SHELL_Y) / SEA_SHELL.ry, (x - SHELL_X) / SEA_SHELL.rx);
// 가장자리까지 남은 거리(0보다 작으면 안에 들었다). 타원이라 어림값이지만 판정에는 넉넉하다
export function shellGap(x, y) {
  const dx = x - SHELL_X;
  const dy = y - SHELL_Y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return -SEA_SHELL.ry;
  const k = Math.hypot(dx / SEA_SHELL.rx, dy / SEA_SHELL.ry);
  return d - d / k;
}
// (x, y)를 등딱지 밖으로 pad만큼 떨어지게 옮긴다. 옮겼으면 true
export function shellPush(at, pad) {
  const rx = SEA_SHELL.rx + pad;
  const ry = SEA_SHELL.ry + pad;
  const dx = at.x - SHELL_X;
  const dy = at.y - SHELL_Y;
  const k = Math.hypot(dx / rx, dy / ry);
  if (k >= 1) return false;
  if (k < 1e-6) {
    at.y = SHELL_Y + ry;
    return true;
  }
  at.x = SHELL_X + dx / k;
  at.y = SHELL_Y + dy / k;
  return true;
}
// 거북이 자란 만큼 · 방패판을 단 만큼 등대가 튼튼하다(beacon.beaconMax가 읽는다)
export const voyShellHp = state => VOYAGE.hp + VOYAGE_STAGES[state.voyage.stage].hp + (state.voyage.parts.plates ? SHIP_GEAR.plates.hp : 0);
// 등대가 받는 피해에 곱하는 몫: 단계가 오를수록, 막이 깊을수록 아프다
export const voyHurt = state => VOYAGE_PRESS.hurt[state.step - 1] * VOYAGE_PRESS.hurtAct[state.act - 1] * lerp(VOYAGE_PRESS.ease[state.step - 1], 1, clamp(state.t / VOYAGE_PRESS.easeFor, 0, 1));
// 대폭발에 드는 적의 수(run.goldThresholds가 읽는다)
export const voyGoldK = state => Math.round(swarmAt(VOYAGE.goldK, state.t));
