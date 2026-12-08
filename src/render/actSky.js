// v0.21 막 하늘(아트). 설계: docs/design/afterlight-v021-growth.md §3.1·§5(D5)·§8·§10.2.
// - 1막 초저녁: 지금까지의 밤 그대로(어둠 0.80, 남색).
// - 2막 한밤: 어둠이 더 짙은 남색으로 가라앉고, 왼쪽 위(서쪽 하늘)에 달이 떠 차가운 달빛이 비스듬히 든다.
// - 3막 새벽 직전: 달이 서쪽으로 기울며 옅어지고, 동쪽(화면 오른쪽) 가장자리부터 붉은 기운이 막이 흐르는 동안 점점 안쪽으로 번진다.
//   새벽(dawn.js)이 오면 이 붉은 기운이 위쪽 새벽빛으로 넘어간다(어둠 색도 3막 색에서 이어서 복숭앗빛으로 바뀐다).
//   HUD 새벽 막대도 왼쪽 달 → 오른쪽 해라서 같은 방향으로 읽힌다.
// - 막이 바뀌면 2.5초 동안 부드럽게 섞는다(state.actAt부터).
// - D5 막 사이 숨 고르기(state.actBreak { act, until }): 등대에서 종소리 파문(빛 고리)이 세 번 퍼지고, 화면 나방이 흐려진다.
// 읽는 상태: state.act(1|2|3) · state.actAt · state.t · state.actBreak. 없으면(옛 판) 1막 그대로 아무것도 더 그리지 않는다.
// 인터페이스(renderer.js가 부른다): reset · handle(event) · shade(state, ferry) → { dark, r, g, b }(어둠 막 진하기 더함·색)
//   · drawSky(ctx, state, pixelRatio, w, h, dawnK, busy)(화면 좌표, 조명 바로 뒤) · drawBreak(ctx, state, camera)(월드 좌표, 조명 위)
//   · mothAlpha(state)(숨 고르기 동안 나방 투명도)
// 성능: 큰 빛 스프라이트 두세 장 + 구운 가로 띠 한 장(화면 전체 채우기 1~2번). 파문은 고리 선 세 개.
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { glowSprite } from './particles.js';
import { isOnScreen } from './camera.js';

const AK_BLEND = 2.5; // 막 전환 섞는 시간
const AK_SPREAD = 110; // 3막 붉은 기운이 동쪽 가장자리에서 안쪽까지 번지는 시간(초)
const AK_BREAK = 10; // 숨 고르기 길이(사건 dur이 오면 그 값)
const AK_RINGS = 3; // 종소리 파문 수
const AK_RING_GAP = 1.1; // 파문 사이(초)
const AK_RING_LIFE = 2.8; // 파문 하나가 퍼지는 시간
const AK_RING_R = 900; // 파문 끝 반지름(맵 구석까지 닿게)
// 막별 어둠: 더할 진하기, 색(r, g, b). 1막은 renderer 기본값 그대로(과수원·나루).
const AK_LOOK = [
  null,
  null,
  { dark: 0.05, r: 3, g: 8, b: 46 }, // 2막: 짙은 남색
  { dark: 0.02, r: 22, g: 9, b: 30 }, // 3막: 붉은 기운이 도는 보랏빛
];
const AK_BASE = [{ r: 5, g: 10, b: 24 }, { r: 6, g: 20, b: 32 }]; // 과수원 · 나루 기본 어둠 색(renderer와 같다)

function akSmooth(k) {
  return k * k * (3 - 2 * k);
}

// 3막 동쪽 기운(64×64 한 장): 가로는 오른쪽이 진하고, 세로는 위(지평선 쪽)가 더 진하다. 화면 띠 넓이로 늘려 한 번에 그린다
// (띠 + 모서리 빛 두 장을 겹치던 것을 한 장으로: 화면 넓이만큼 가산 채우기를 한 번 아낀다)
let akEastCache = null;
function akEastSprite() {
  if (akEastCache) return akEastCache;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 64, 0);
  grad.addColorStop(0, 'rgba(255,70,50,0)');
  grad.addColorStop(0.5, 'rgba(255,80,56,0.3)');
  grad.addColorStop(0.84, 'rgba(255,110,70,0.72)');
  grad.addColorStop(1, 'rgba(255,170,110,1)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  g.globalCompositeOperation = 'destination-in';
  const down = g.createLinearGradient(0, 0, 0, 64);
  down.addColorStop(0, 'rgba(0,0,0,1)');
  down.addColorStop(0.45, 'rgba(0,0,0,0.72)');
  down.addColorStop(1, 'rgba(0,0,0,0.42)');
  g.fillStyle = down;
  g.fillRect(0, 0, 64, 64);
  akEastCache = c;
  return c;
}
// 달(56×56): 서쪽 하늘의 크림빛 달. 오른쪽 아래가 어두운 둥근 달 + 흐린 바다 무늬. 깊은 밤에는 붉은 달(bestiaryFx의 붉은 달 기운과 같은 색 결)
const akMoonCache = [null, null];
function akMoonSprite(deep) {
  const key = deep ? 1 : 0;
  if (akMoonCache[key]) return akMoonCache[key];
  const c = document.createElement('canvas');
  c.width = c.height = 112;
  const g = c.getContext('2d');
  g.scale(2, 2);
  g.translate(28, 28);
  const disc = g.createRadialGradient(-6, -6, 2, 0, 0, 24);
  disc.addColorStop(0, deep ? '#ffe8dc' : '#fffef4');
  disc.addColorStop(0.6, deep ? '#f0a088' : '#eee8d4');
  disc.addColorStop(1, deep ? '#b85a4a' : '#c8c4b4');
  g.fillStyle = disc;
  g.beginPath();
  g.arc(0, 0, 22, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(150,150,140,0.38)';
  for (const [x, y, r] of [[-7, -4, 5.4], [5, 6, 4.2], [7, -7, 2.8], [-3, 9, 2.4], [-11, 6, 1.8]]) {
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }
  // 그늘(오른쪽 아래): 달이 둥글게 읽히게
  const shadow = g.createRadialGradient(-10, -10, 10, -4, -4, 30);
  shadow.addColorStop(0, 'rgba(20,30,70,0)');
  shadow.addColorStop(0.75, 'rgba(20,30,70,0.12)');
  shadow.addColorStop(1, 'rgba(20,30,70,0.55)');
  g.fillStyle = shadow;
  g.beginPath();
  g.arc(0, 0, 22, 0, TAU);
  g.fill();
  akMoonCache[key] = c;
  return c;
}

export function createActSky() {
  let breakDur = AK_BREAK;
  let breakStart = null; // 숨 고르기 사건을 받은 판 시각(사건이 없으면 until − 길이로 짐작)
  const out = { dark: 0, r: 5, g: 10, b: 24 };

  function reset() {
    breakDur = AK_BREAK;
    breakStart = null;
  }

  // 사건: 숨 고르기 시작 시각과 길이만 받는다(파문·나방은 상태로 그린다)
  function handle(event, state) {
    if (event.type === 'actBreak') {
      if (event.dur > 0) breakDur = event.dur;
      breakStart = state ? nowT(state) : null;
    }
    return false;
  }
  function breakStartOf(br) {
    if (breakStart !== null && Math.abs(breakStart + breakDur - br.until) < 1.5) return breakStart;
    return br.until - breakDur;
  }

  function actOf(state) {
    const act = state && state.act;
    return act === 2 || act === 3 ? act : 1;
  }
  // 이번 막으로 섞인 정도(0 → 1): actAt이 없으면 다 섞였다
  function blendK(state) {
    if (!state || typeof state.actAt !== 'number') return 1;
    return akSmooth(clamp((nowT(state) - state.actAt) / AK_BLEND, 0, 1));
  }
  function nowT(state) {
    return typeof state.t === 'number' ? state.t : state.time || 0;
  }
  function lookOf(act, ferry) {
    const base = AK_BASE[ferry ? 1 : 0];
    const look = AK_LOOK[act];
    return look || { dark: 0, r: base.r, g: base.g, b: base.b };
  }

  // 어둠 막: 지난 막 → 이번 막을 섞은 진하기 더함과 색
  function shade(state, ferry) {
    const act = actOf(state);
    const to = lookOf(act, ferry);
    const from = lookOf(Math.max(1, act - 1), ferry);
    const k = act === 1 ? 1 : blendK(state);
    out.dark = lerp(from.dark, to.dark, k);
    out.r = lerp(from.r, to.r, k);
    out.g = lerp(from.g, to.g, k);
    out.b = lerp(from.b, to.b, k);
    return out;
  }

  // 달빛 세기(2막 1, 3막에서 기울며 옅어진다)와 동쪽 붉은 기운(3막에서 번진다)
  function moonK(state) {
    const act = actOf(state);
    const k = blendK(state);
    if (act === 1) return 0;
    if (act === 2) return k;
    const p = clamp((nowT(state) - (state.actAt || 0)) / AK_SPREAD, 0, 1);
    return (1 - k) + k * 0.55 * (1 - p);
  }
  function eastK(state) {
    if (actOf(state) !== 3) return 0;
    return blendK(state);
  }

  // ── 화면 좌표 하늘(조명 바로 뒤, 적 눈·예고보다 아래): 서쪽 달과 달빛, 동쪽 붉은 기운 ──
  function drawSky(ctx, state, pixelRatio, w, h, dawnK, busy) {
    if (!state || (state.act !== 2 && state.act !== 3)) return;
    const m = moonK(state) * (1 - dawnK);
    const e = eastK(state) * (1 - dawnK);
    if (m <= 0.01 && e <= 0.01) return;
    ctx.save();
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    const quiet = 1 - busy * 0.25; // 물결·밀집 때 조금 덜(적이 먼저)
    if (m > 0.06) {
      // 달빛: 왼쪽 위에서 비스듬히 드는 차가운 빛(넓고 옅게). 거의 진 달(3막 끝)은 그리지 않는다(큰 가산 채우기를 아낀다)
      const p = state.act === 3 ? clamp((nowT(state) - (state.actAt || 0)) / AK_SPREAD, 0, 1) : 0;
      const deep = state.difficulty === 'deep';
      const R = w * 0.85;
      ctx.globalAlpha = 0.15 * m * quiet;
      ctx.drawImage(glowSprite(deep ? '#ff8a7a' : '#a8c0ff', 128), -w * 0.12 - R, h * 0.05 - R, R * 2, R * 2);
      // 달: HUD(약 130px) 바로 아래 왼쪽 가장자리에서 반쯤 내민다(3막이면 서쪽으로 내려앉으며 옅어진다)
      const mx = 6 - p * 12;
      const my = 176 + p * 50;
      const ms = 28;
      ctx.globalAlpha = 0.5 * m;
      ctx.drawImage(glowSprite(deep ? '#ffc0b0' : '#dfe8ff', 128), mx - ms * 2.6, my - ms * 2.6, ms * 5.2, ms * 5.2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.92 * m;
      ctx.drawImage(akMoonSprite(deep), mx - ms, my - ms, ms * 2, ms * 2);
      ctx.globalCompositeOperation = 'lighter';
    }
    if (e > 0.01) {
      // 동쪽 붉은 기운: 오른쪽 가장자리 띠가 막이 흐를수록 안쪽으로 넓어지고, 오른쪽 위(지평선 쪽)가 더 짙다
      const p = clamp((nowT(state) - (state.actAt || 0)) / AK_SPREAD, 0, 1);
      const band = w * (0.32 + 0.5 * easeOutCubic(p));
      // 예고(빨간 띠·고리)가 묻히지 않을 만큼만: 가장 짙은 오른쪽 위 끝도 가산 0.5를 넘지 않는다
      ctx.globalAlpha = (0.32 + 0.18 * p) * e * quiet;
      ctx.drawImage(akEastSprite(), w - band, 0, band, h);
      // 가장자리 한 줄 새벽빛(숨 쉬듯)
      ctx.globalAlpha = (0.25 + 0.1 * Math.sin(nowT(state) * 1.3)) * e;
      ctx.fillStyle = '#ffc890';
      ctx.fillRect(w - 2, 0, 2, h);
    }
    ctx.restore();
  }

  // ── 숨 고르기: 등대 종소리 파문(빛 고리 세 번). 막 색에 맞춰 2막은 달빛, 3막은 새벽빛 ──
  function breakInfo(state) {
    const br = state && state.actBreak;
    if (!br || typeof br.until !== 'number') return null;
    return br;
  }
  function drawBreak(ctx, state, camera) {
    const br = breakInfo(state);
    if (!br) return;
    const t = nowT(state);
    const since = t - breakStartOf(br);
    if (since < 0 || since > AK_RINGS * AK_RING_GAP + AK_RING_LIFE) return;
    const lh = state.lighthouse;
    if (!lh) return;
    const warm = (br.act || state.act) === 3;
    const cx = lh.x;
    const cy = lh.y;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < AK_RINGS; i++) {
      const k = (since - i * AK_RING_GAP) / AK_RING_LIFE;
      if (k <= 0 || k >= 1) continue;
      const r = 40 + easeOutCubic(k) * AK_RING_R;
      const fade = (1 - k) * (1 - k);
      ctx.globalAlpha = 0.5 * fade;
      ctx.strokeStyle = warm ? '#ffb48a' : '#a8c0ff';
      ctx.lineWidth = 16 * (1 - k) + 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.85 * fade;
      ctx.strokeStyle = warm ? '#fff0d8' : '#f0f4ff';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      // 종이 울린 순간 등실이 번쩍
      if (k < 0.25 && isOnScreen(camera, cx, cy - 116, 60)) {
        ctx.globalAlpha = (1 - k / 0.25) * 0.8;
        ctx.drawImage(glowSprite(warm ? '#ffd0a0' : '#e8f0ff', 128), cx - 60, cy - 176, 120, 120);
      }
    }
    ctx.restore();
  }

  // 숨 고르기 동안 물러나는 나방(enemy.retreatUntil > t)의 투명도: 처음 0.6초에 흐려지고, 끝 1초에 돌아온다.
  // renderer가 retreatUntil이 남은 나방에만 곱한다(우두머리·연습 나방은 물러나지 않아 그대로).
  function mothAlpha(state) {
    const br = breakInfo(state);
    // 쉼표 정보 없이 물러나는 나방(코어가 쉼표 밖에서 물러나게 하면)도 위협이 아니므로 흐리게 둔다
    if (!br) return 0.38;
    const t = nowT(state);
    const left = br.until - t;
    if (left <= 0) return 1;
    const since = t - breakStartOf(br);
    const k = clamp(since / 0.6, 0, 1) * clamp(left / 1, 0, 1);
    return 1 - 0.62 * k;
  }

  return { reset, handle, shade, drawSky, drawBreak, mothAlpha };
}
