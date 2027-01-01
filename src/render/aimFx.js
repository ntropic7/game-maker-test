// v0.40 표식 둘: 금빛 과녁(지금 겨누는 적)과 하늘빛 점(내 몸이 맞는 자리). 설계 docs/design/afterlight-v040-clear-eyes.md §2
// 오너 테스트 #16: "살짝 어느게 적이고 적탄환이고 나의 타격점은 어디인지 햇갈려 표기가 되었으면 좋겠음".
// 화면의 색 약속은 셋뿐이다.
//   빨간 테 = 피할 것(적의 탄 · 예고 장판 · 남은 불). 해롭지 않은 것과 내 것에는 쓰지 않는다
//   금빛 표식 = 때릴 것(겨누는 보스 둘레의 모서리 · 끊어야 하는 집게와 다리의 고리)
//   하늘빛 점 = 나. 이 점이 빨간 곳에 닿으면 다친다(core의 판정과 같은 크기: PLAYER.hurtRadius)
// 과녁은 core/aim.js의 state.aim을 읽는다. 벌레는 한 방에 쓰러져 과녁이 쉴 새 없이 옮겨 다니므로, 잠깐이라도 계속 겨누고 있는 적에게만 그린다
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { PLAYER } from '../core/config.js';
import { isOnScreen } from './camera.js';

const AIMX_INK = 'rgba(20,10,26,0.82)';
const AIMX_GOLD = '#ffd24a';
const AIMX_LIT = '#fff3b8';
const AIMX_SELF = '#57e6ff';
const AIMX_STAY = 1.25; // 마지막으로 겨눈 뒤 이만큼은 표시가 남는다(쿨타임이 긴 무기)
const AIMX_HOLD = 0.28; // 작은 적은 이만큼 계속 겨눠야 표시한다
// 보스의 몸이 차지하는 자리 [가로 반폭, 위, 아래](발밑에서)
const AIMX_BODY = Object.freeze({
  kingBurr: [76, -132, 14],
  queenSpider: [84, -104, 20],
  beetle: [84, -124, 18],
  kingCrab: [104, -112, 26],
  kingOcto: [88, -128, 24],
  imugi: [74, -128, 20],
});

// 보스의 몸이 차지하는 자리: 가로 반폭 half · 위 top · 아래 bottom(발밑에서)
export function aimBodyOf(foe) {
  const [half, top, bottom] = AIMX_BODY[foe.kind === 'boss' ? foe.type : foe.kind] || [foe.radius * 1.4, -foe.radius * 2, foe.radius * 0.4];
  const s = foe.axScale || 1;
  return { half: half * s, top: top * s, bottom: bottom * s };
}

export function createAimFx({ ctx, camera }) {
  let big = null; // 지금 모서리를 두른 보스
  let bigK = 0; // 보이는 정도
  let lockT = 0; // 겨눈 뒤 흐른 시간(모서리가 바깥에서 조여 든다)
  let small = null;
  let smallT = 0;
  let clock = 0;
  let calm = 0; // 위험이 곁에 있으면 1

  function reset() {
    big = null;
    small = null;
    bigK = 0;
    lockT = 0;
    smallT = 0;
    calm = 0;
  }
  const gone = foe => !foe || foe.dead || foe.state === 'dead' || foe.airborne || foe.state === 'enter';

  function update(dt, state) {
    clock += dt;
    const aim = state && state.aim;
    if (!aim) { reset(); return; }
    const fresh = aim.big && !aim.big.bossPart && !gone(aim.big) && state.t - aim.bigAt < AIMX_STAY;
    if (fresh && aim.big !== big) {
      big = aim.big;
      lockT = 0;
    }
    lockT += dt;
    bigK = clamp(bigK + (fresh ? dt / 0.14 : -dt / 0.3), 0, 1);
    if (gone(big)) bigK = 0;
    const foe = aim.foe;
    if (foe && !gone(foe) && state.t - aim.foeAt < 0.6) {
      if (foe !== small) { small = foe; smallT = 0; } else smallT += dt;
    } else small = null;
    calm += ((threat(state) ? 1 : 0) - calm) * Math.min(1, dt * 12);
  }
  // 적의 탄이나 예고가 곁에 있는가
  function threat(state) {
    const { player, hazards, enemyShots, moves } = state;
    for (const s of enemyShots) if (Math.abs(s.x - player.x) < 130 && Math.abs(s.y - player.y) < 130) return true;
    for (const h of hazards) if (!h.resolved && Math.hypot(h.x - player.x, h.y - player.y) < h.r + 40) return true;
    return Boolean(moves && (moves.lanes.length || moves.cones.length || moves.arcs.length || moves.rings.length));
  }

  function corners(x0, y0, x1, y1, arm) {
    ctx.beginPath();
    ctx.moveTo(x0, y0 + arm); ctx.lineTo(x0, y0); ctx.lineTo(x0 + arm, y0);
    ctx.moveTo(x1 - arm, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + arm);
    ctx.moveTo(x1, y1 - arm); ctx.lineTo(x1, y1); ctx.lineTo(x1 - arm, y1);
    ctx.moveTo(x0 + arm, y1); ctx.lineTo(x0, y1); ctx.lineTo(x0, y1 - arm);
  }
  function stroke(w, color) {
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  function drawTarget(state) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (big && bigK > 0.01) {
      const { half, top, bottom } = aimBodyOf(big);
      const wide = (1 - easeOutCubic(clamp(lockT / 0.22, 0, 1))) * 34 + Math.sin(clock * 5) * 1.6;
      const x = big.x;
      const y = big.y;
      if (isOnScreen(camera, x, y - 50, 190)) {
        corners(x - half - wide, y + top - wide, x + half + wide, y + bottom + wide, 19);
        ctx.globalAlpha = bigK;
        stroke(7.4, AIMX_INK);
        stroke(4, AIMX_GOLD);
        stroke(1.5, AIMX_LIT);
      }
    }
    if (small && smallT > AIMX_HOLD && !small.dead && isOnScreen(camera, small.x, small.y, 40)) {
      const r = small.radius + 5 + Math.sin(clock * 6) * 0.7;
      const y = small.y - small.radius * 0.8;
      corners(small.x - r, y - r, small.x + r, y + r, 6.5);
      ctx.globalAlpha = clamp((smallT - AIMX_HOLD) / 0.12, 0, 1) * (bigK > 0.5 ? 0.55 : 0.9);
      stroke(4.2, AIMX_INK);
      stroke(2, AIMX_GOLD);
    }
    ctx.restore();
  }

  // 내 몸이 맞는 자리. 무엇보다 위에 그린다
  function drawSelf(state) {
    const { player } = state;
    if (state.phase === 'fallen' || state.result === 'fallen' || player.dead) return;
    const r = PLAYER.hurtRadius;
    const { x, y } = player;
    ctx.save();
    ctx.globalAlpha = player.inv > 0 ? 0.4 : 1; // 방금 맞아 잠깐 안 다치는 동안은 옅다
    if (calm > 0.02) {
      const q = (clock * 1.7) % 1;
      const a = ctx.globalAlpha;
      ctx.globalAlpha = a * calm * 0.55 * (1 - q);
      ctx.beginPath();
      ctx.arc(x, y, r + 4 + 11 * q, 0, TAU);
      stroke(2, AIMX_SELF);
      ctx.globalAlpha = a;
    }
    ctx.fillStyle = `rgba(87,230,255,${0.16 + 0.18 * calm})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    stroke(4.4, AIMX_INK);
    stroke(2.2, AIMX_SELF);
    ctx.beginPath();
    ctx.arc(x, y, 3.4, 0, TAU);
    ctx.fillStyle = AIMX_INK;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, TAU);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  return { reset, update, drawTarget, drawSelf };
}
