// 실험 B "불씨 심지"(v0.14 스침 불꽃 2차) 연출. 렌더러가 레이어 순서대로 부른다(golden.js·threadFx.js와 같은 방식).
// - 열기 3단계(25 준비 / 60 크게 / 100): 피오와 줄 주민의 등불 색이 호박색 → 주황빛 붉은색 → 흰 금빛으로 바뀐다.
// - v0.15 심지(state.heat.path): 지나온 길이 땅 위에 심지로 남는다. 열기 0이면 식은 불씨처럼 옅고, 열기가 오를수록
//   굵고 뜨겁게 달아오르며 불씨가 일렁인다. 준비(25)되면 심지가 숨 쉬듯 맥박치고, 피오 쪽에서 꼬리 쪽으로 빛이 흐른다(터질 방향).
// - graze: 스친 적 곁에서 불똥이 심지로 날아들어 그 자리에 달라붙는다(스침 → 심지에 불씨, 눈으로 이어진다).
// - 열기 게이지: 피오 둘레 고리(0~100, 25·60 눈금). 피오 몸을 가리지 않게 몸 바깥으로 두른다.
// - 엄지 떼기 그림: 연습 'ready'(크게)와 liftHint(준비된 채 2.5초)에 피오 머리 위에 뜬다. 화면을 누르던 손끝이 떨어지면
//   닿았던 자리에서 불꽃이 "펑" 터진다(글자 없이 "떼면 터진다"가 읽히게. 아래 HTML 안내가 "손을 떼면 펑!"을 맡는다).
// - releaseWave/releaseHit: 심지를 따라(24마다) 피오 쪽부터 꼬리 쪽으로(큰 떼기는 양 끝에서) 불길이 타들어 간다.
// - heatLost: 맞아서 불씨가 흩어진다(판돈을 잃는 감각). chainEmber 작은 터짐, fireLane 땅에 남는 불길.
// 성능: 매 프레임 그라디언트를 만들지 않는다(미리 구운 빛 스프라이트·엄지 그림). state.heat가 없으면(experiment: null) 아무것도 하지 않는다.
import { HEAT } from '../core/config.js';
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { glowSprite } from './particles.js';
import { starSprite } from './golden.js';
import { addFlash, addTrauma } from './camera.js';

// 단계 0(열기 25 미만)은 기본 등불이다. 1 호박색, 2 주황빛 붉은색, 3 흰 금빛.
const GZ_TIER_COLOR = ['#ffcf7a', '#ffb030', '#ff5a2a', '#fff2c8'];
const GZ_TIER_RGB = [[255, 207, 122], [255, 176, 48], [255, 90, 42], [255, 242, 200]];
const GZ_TIER_CORE = [[255, 240, 200], [255, 226, 150], [255, 190, 120], [255, 255, 240]];
// 떼기 파도 색: 3단계도 흰색이 아니라 금색으로 그려 겹쳐도 하얗게 날지 않게 한다(흰색은 가장 안쪽 고리에만).
const GZ_WAVE_COLOR = ['#ffcf7a', '#ffb030', '#ff6a30', '#ffd27a'];
const GZ_TIER_LIGHT = [1, 1.5, 1.9, 2.1]; // 등불 따뜻한 번짐 배율(3단계는 흰빛이라 덜 올려 피오가 묻히지 않게)
const GZ_KILL_CAUSES = new Set(['release', 'wave', 'chainEmber', 'fireLane', 'lane']);
// 심지 색 마디: 열기 0(식은 불씨 갈색) → 25(호박색) → 60(주황빛 붉은색) → 100(흰 금빛)
const GZ_FUSE_STOPS = [[0, 150, 66, 36], [25, 255, 176, 48], [60, 255, 92, 40], [100, 255, 236, 190]];
const GZ_GAUGE_R = 34; // 열기 게이지 반지름(피오 몸 바깥)
const GZ_GAUGE_LIFT = 25; // 게이지 중심 = 피오 발 위 25(몸 가운데)
const GZ_GAUGE_FULL = [255, 205, 90]; // 꽉 찬 게이지 색(금빛)

function gzTier(value) {
  return value >= HEAT.max ? 3 : value >= HEAT.big ? 2 : value >= HEAT.ready ? 1 : 0;
}
function gzRgba(c, alpha) {
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha < 0 ? 0 : alpha > 1 ? 1 : alpha})`;
}

// 열기 → 심지 색(매 프레임 새 배열을 만들지 않게 같은 배열에 쓴다)
const gzFuseCol = [0, 0, 0];
const gzFuseCore = [0, 0, 0];
function gzFuseColor(value) {
  const stops = GZ_FUSE_STOPS;
  let i = 0;
  while (i < stops.length - 2 && value > stops[i + 1][0]) i++;
  const a = stops[i];
  const b = stops[i + 1];
  const k = clamp((value - a[0]) / (b[0] - a[0]), 0, 1);
  gzFuseCol[0] = a[1] + (b[1] - a[1]) * k;
  gzFuseCol[1] = a[2] + (b[2] - a[2]) * k;
  gzFuseCol[2] = a[3] + (b[3] - a[3]) * k;
  const h = clamp(value / HEAT.big, 0, 1);
  gzFuseCore[0] = 255;
  gzFuseCore[1] = 190 + 62 * h;
  gzFuseCore[2] = 140 + 92 * h;
  return gzFuseCol;
}

// 엄지(손끝) 그림을 한 번만 굽는다: 크림색 손가락 + 어두운 테 + 손톱 + 따뜻한 바깥 빛. 위쪽은 손으로 이어지듯 옅어진다.
// 월드 18 × 30 크기(1단위 = 4픽셀)로 굽고, 손끝(아래 끝)이 그림 바닥에서 2단위 위다.
let gzThumbCache = null;
function gzThumbSprite() {
  if (gzThumbCache) return gzThumbCache;
  const px = 4;
  const canvas = document.createElement('canvas');
  canvas.width = 18 * px;
  canvas.height = 30 * px;
  const c = canvas.getContext('2d');
  c.scale(px, px);
  const body = () => {
    c.beginPath();
    c.moveTo(3.6, -1);
    c.lineTo(3.6, 22.5);
    c.arc(9, 22.5, 5.4, Math.PI, 0, true);
    c.lineTo(14.4, -1);
    c.closePath();
  };
  // 바깥 빛(따뜻한 번짐)과 어두운 테
  c.save();
  c.shadowColor = 'rgba(255,170,60,0.95)';
  c.shadowBlur = 9 * px;
  body();
  c.fillStyle = '#2a1a12';
  c.fill();
  c.restore();
  body();
  c.lineWidth = 2.2;
  c.strokeStyle = '#2a1a12';
  c.stroke();
  // 손가락 살(왼쪽이 밝고 오른쪽이 그늘)
  const skin = c.createLinearGradient(3.6, 0, 14.4, 0);
  skin.addColorStop(0, '#fff8ea');
  skin.addColorStop(0.55, '#ffe9c8');
  skin.addColorStop(1, '#f2c79c');
  body();
  c.fillStyle = skin;
  c.fill();
  // 손톱
  c.beginPath();
  c.moveTo(6.2, 17.2);
  c.lineTo(6.2, 21.6);
  c.arc(9, 21.6, 2.8, Math.PI, 0, true);
  c.lineTo(11.8, 17.2);
  c.quadraticCurveTo(9, 15.8, 6.2, 17.2);
  c.closePath();
  c.fillStyle = '#ffd7c4';
  c.fill();
  c.lineWidth = 0.7;
  c.strokeStyle = 'rgba(120,70,50,0.75)';
  c.stroke();
  // 마디 주름
  c.strokeStyle = 'rgba(150,90,60,0.6)';
  c.lineWidth = 0.7;
  c.lineCap = 'round';
  for (const y of [9.5, 11.2]) {
    c.beginPath();
    c.moveTo(6, y);
    c.quadraticCurveTo(9, y + 0.9, 12, y);
    c.stroke();
  }
  // 위쪽(손 쪽)은 옅어진다
  c.globalCompositeOperation = 'destination-out';
  const fade = c.createLinearGradient(0, 0, 0, 9);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = fade;
  c.fillRect(0, 0, 18, 9);
  gzThumbCache = canvas;
  return canvas;
}

// 엄지 떼기 그림(연습 'ready'와 liftHint가 함께 쓴다). (x, y) = 손끝이 누르는 자리(유리판 가운데), s = 배율, t = 0~1 반복 위상.
// 0~0.38 누름(손끝이 유리판에 닿아 살짝 눌림, 물결) → 0.38~0.56 쑥 들어 올림(위 화살표) → 그 뒤 닿았던 자리에서 불꽃이 "펑".
function gzThumbLift(ctx, x, y, s, t, alpha) {
  if (alpha <= 0.01) return;
  const lift = t < 0.38 ? 0 : t < 0.56 ? easeOutCubic((t - 0.38) / 0.18) : 1;
  const press = t < 0.38 ? Math.sin((t / 0.38) * Math.PI) : 0;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // 유리판(짧은 둥근 선)
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(x - 17 * s, y + 1.2 * s);
  ctx.lineTo(x + 17 * s, y + 1.2 * s);
  ctx.strokeStyle = 'rgba(14,10,24,0.82)';
  ctx.lineWidth = 4.6 * s;
  ctx.stroke();
  ctx.strokeStyle = '#ffe6c0';
  ctx.lineWidth = 2.2 * s;
  ctx.stroke();
  // 누를 때: 손끝 아래 작은 물결
  if (press > 0.05) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * press * 0.8;
    ctx.strokeStyle = '#ffd27a';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.ellipse(x, y + 1.2 * s, (6 + press * 7) * s, (2 + press * 2) * s, 0, 0, TAU);
    ctx.stroke();
  }
  // 손가락(손끝이 y에 닿는다. 누를 때 살짝 더 내려가고, 들면 15 위로)
  const sprite = gzThumbSprite();
  const fw = 18 * s;
  const fh = 30 * s;
  const fy = y - fh + 2 * s - lift * 15 * s + press * 1.4 * s;
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = alpha;
  ctx.drawImage(sprite, x - fw / 2, fy, fw, fh);
  // 위 화살표 두 개(손가락 오른쪽에서 위로 흐른다): 들어 올리는 방향
  const flow = (t * 2) % 1;
  for (let i = 0; i < 2; i++) {
    const u = (flow + i * 0.5) % 1;
    const cy = y - 8 * s - u * 16 * s - lift * 6 * s;
    const ca = alpha * Math.sin(u * Math.PI) * (0.55 + 0.45 * lift);
    if (ca < 0.03) continue;
    const cx = x + 15 * s;
    ctx.globalAlpha = ca;
    ctx.beginPath();
    ctx.moveTo(cx - 5 * s, cy + 4 * s);
    ctx.lineTo(cx, cy - 1 * s);
    ctx.lineTo(cx + 5 * s, cy + 4 * s);
    ctx.strokeStyle = 'rgba(14,10,24,0.8)';
    ctx.lineWidth = 4.2 * s;
    ctx.stroke();
    ctx.strokeStyle = '#fff4dc';
    ctx.lineWidth = 2 * s;
    ctx.stroke();
  }
  // 펑: 손을 뗀 뒤 닿았던 자리에서 8갈래 불꽃과 고리
  if (t >= 0.5) {
    const k = (t - 0.5) / 0.5;
    const e = easeOutCubic(Math.min(1, k * 1.7));
    const fade = 1 - k * k;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * fade;
    const g = (10 + 12 * e) * s;
    ctx.drawImage(glowSprite('#ffb030'), x - g, y - g, g * 2, g * 2);
    ctx.strokeStyle = '#ffd27a';
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      const r0 = (4 + 7 * e) * s;
      const r1 = (8 + 15 * e) * s;
      ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0 * 0.75);
      ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1 * 0.75);
    }
    ctx.stroke();
    ctx.strokeStyle = '#fff4dc';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.ellipse(x, y, (5 + 14 * e) * s, (4 + 10 * e) * s, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

export function createGrazeFx({ ctx, camera, particles }) {
  let clock = 0;
  let tier = 0; // 지금 열기 단계
  let lastTier = 1; // 열기가 0이 되기 전 마지막 단계(맞아서 잃을 때 이 색으로 흩어진다)
  let flash = 0; // 피오 등불 번쩍임(0~1.5)
  let lossDim = 0; // 맞은 직후 등불이 잦아드는 정도(0~1)
  let ember = 0; // 발밑 불씨 입자 누적
  let gaugeK = 0; // 열기 게이지가 보이는 정도
  let gaugeShown = 0; // 게이지가 마지막으로 보인 열기(사라질 때 그 값으로 옅어진다)
  let liftK = 0; // 엄지 떼기 그림이 보이는 정도
  let liftS = 1; // 엄지 떼기 그림 배율(연습 'ready'는 크게)
  let liftT = 0; // 엄지 떼기 그림 위상(실제 시간으로 돈다: 느려진 시간에도 같은 빠르기)
  let lastWave = { tier: 2, big: false, n: 13 };
  const waves = []; // {t, points, big, tier}
  const hits = []; // 터진 점 {x, y, t}: 줄 주민 등불이 지나가는 파도에 반짝인다
  const lanes = []; // 불길 길 {x, y, r, until, born}
  const lights = []; // 짧은 빛 {x, y, r, t, max, warm}
  const stuck = []; // 심지에 달라붙은 불씨 {d, x, y, born}(스침마다 하나, 오래된 것 → 새것)

  for (const color of GZ_TIER_COLOR) { glowSprite(color); glowSprite(color, 128); }
  for (const color of ['#fff8e0', '#ff7a30', '#ffd27a', '#ff9a4a', '#ffb030', '#ff8a3d']) glowSprite(color);
  for (let i = 0; i < 6; i++) starSprite('warm', i);
  gzThumbSprite();

  function reset() {
    tier = 0;
    lastTier = 1;
    flash = 0;
    lossDim = 0;
    gaugeK = 0;
    gaugeShown = 0;
    liftK = 0;
    liftS = 1;
    liftT = 0;
    waves.length = 0;
    hits.length = 0;
    lanes.length = 0;
    lights.length = 0;
    stuck.length = 0;
    lastWave = { tier: 2, big: false, n: 13 };
  }

  function addLightFlash(x, y, r, life, warm, wa = 0.3) {
    lights.push({ x, y, r, t: 0, max: life, warm, wa });
  }

  // 스친 적 곁의 심지 자리(최근 14점 중 가장 가까운 점)에 불씨를 붙이고, 적 → 심지로 불똥이 날아든다.
  function stickToFuse(event, state, color) {
    const heat = state && state.heat;
    const path = heat && heat.path;
    if (!path || !path.length) return;
    let best = path.length - 1;
    let bestD2 = Infinity;
    for (let i = path.length - 1; i >= Math.max(0, path.length - 14); i--) {
      const dx = path[i].x - event.x;
      const dy = path[i].y - event.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    const fp = path[best];
    // 같은 자리(8 안)에 이미 붙은 불씨가 있으면 새로 쌓지 않고 그 불씨를 다시 반짝이게 한다(피오 발치에 빛이 뭉쳐 피오를 가리지 않게).
    let merged = false;
    for (let i = stuck.length - 1; i >= 0 && i >= stuck.length - 6; i--) {
      const sp = stuck[i];
      if (Math.abs(sp.x - fp.x) < 8 && Math.abs(sp.y - fp.y) < 8) {
        sp.born = clock;
        merged = true;
        break;
      }
    }
    if (!merged) {
      stuck.push({ d: fp.d, x: fp.x, y: fp.y, born: clock });
      if (stuck.length > 48) stuck.shift();
    }
    // 불똥은 0.16초 동안 곧게 날아 심지에 닿는다(spark 입자는 속도 방향으로 꼬리를 그린다).
    const sx = event.x;
    const sy = event.y - 12;
    for (let i = 0; i < 2; i++) {
      const jx = (Math.random() - 0.5) * 8;
      const jy = (Math.random() - 0.5) * 8;
      particles.spawn({ kind: 'spark', x: sx + jx, y: sy + jy, vx: (fp.x - sx - jx) / 0.16, vy: (fp.y - sy - jy) / 0.16, size: 2.6, life: 0.16, color, drag: 0 });
    }
  }

  // ── 사건 → 연출 ──
  function handle(event, state) {
    const p = particles;
    const pl = state && state.player;
    switch (event.type) {
      case 'graze': {
        const t = gzTier(event.heat || 0);
        const color = GZ_TIER_COLOR[Math.max(1, t)];
        const n = clamp(3 + Math.round((event.gain || 4) / 5), 3, 9);
        p.burst(event.x, event.y - 10, n, { kind: 'spark', color: t >= 3 ? '#fff8e0' : color, speed: 230, life: 0.26, size: 2.4 });
        p.spawn({ kind: 'glow', x: event.x, y: event.y - 10, size: 13 + (event.gain || 4) * 0.5, life: 0.18, color: '#fff8e0' });
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 10, size: 4, endSize: 16 + (event.gain || 4) * 0.4, life: 0.2, color, width: 2.4 });
        stickToFuse(event, state, t >= 3 ? '#fff8e0' : '#ffe3a0');
        flash = Math.max(flash, 0.6 + Math.min(0.5, (event.gain || 4) / 40));
        return true;
      }
      case 'heatReady': {
        const x = event.x ?? pl.x;
        const y = event.y ?? pl.y;
        p.spawn({ kind: 'ring', x, y: y - GZ_GAUGE_LIFT, size: GZ_GAUGE_R - 6, endSize: GZ_GAUGE_R + 26, life: 0.45, color: '#ffb030', width: 4 });
        p.spawn({ kind: 'glow', x, y: y - 16, size: 34, life: 0.3, color: '#ffe3a0' });
        p.burst(x, y - 12, 12, { kind: 'spark', color: '#ffb030', speed: 190, life: 0.4, size: 2.2, gravity: -60 });
        flash = Math.max(flash, 1);
        return true;
      }
      case 'liftHint': {
        // "손을 떼면 펑!": 엄지 떼기 그림이 뜨는 순간 머리 위에서 따뜻한 고리가 한 번 퍼진다(그림은 drawTop)
        const x = event.x ?? pl.x;
        const y = (event.y ?? pl.y) - 82;
        p.spawn({ kind: 'ring', x, y, size: 8, endSize: 40, life: 0.4, color: '#ffe3a0', width: 3 });
        p.spawn({ kind: 'glow', x, y, size: 30, life: 0.3, color: '#ffd27a', alpha: 0.7 });
        return true;
      }
      case 'releaseWave': {
        const pts = event.points || [];
        const t = gzTier(event.heat || 0);
        const h = clamp((event.heat || 0) / 100, 0, 1);
        lastWave = { tier: Math.max(1, t), big: Boolean(event.big), n: Math.max(1, pts.length) };
        // 떼기 멈춤(0.12초, 큰 떼기 0.18초) 동안은 시계를 세워 두어 터짐 사건과 어긋나지 않게 한다.
        // heat는 떼는 순간의 열기: 아직 불이 닿지 않은 심지를 그때 색으로 그린다.
        waves.push({ t: -(lastWave.big ? HEAT.bigHitStop : HEAT.hitStop), points: pts, big: lastWave.big, tier: lastWave.tier, heat: event.heat || 0 });
        stuck.length = 0; // 붙어 있던 불씨는 모두 타들어 간다(심지가 새로 깔린다)
        const color = GZ_TIER_COLOR[lastWave.tier];
        const at = pl || (pts[0] ? pts[0] : { x: 0, y: 0 });
        p.burst(at.x, at.y - 16, Math.round(12 + h * 22), { kind: 'spark', color, speed: 300 + 200 * h, life: 0.4, size: 2.6 });
        p.spawn({ kind: 'glow', x: at.x, y: at.y - 16, size: 40 + h * 30, life: 0.25, color: '#ffd27a', alpha: 0.7 });
        flash = 1.1;
        liftK = 0; // 뗐다: 엄지 그림은 바로 사라진다
        addFlash(camera, clamp(0.08 + 0.2 * h + (lastWave.big ? 0.06 : 0), 0, 0.34), lastWave.big ? '#ffe9b0' : color);
        addTrauma(camera, clamp(0.24 + 0.5 * h + (lastWave.big ? 0.14 : 0), 0, 0.95));
        return true;
      }
      case 'releaseHit': {
        // 심지를 따라 24마다 터진다(최대 30곳 남짓). 고리가 겹쳐 용수철처럼 보이지 않게 고리는 하나 건너 하나만,
        // 불길 덩이(빛)는 자리마다 그려 하나로 이어진 불길로 읽히게 한다. 흔들림은 터짐 수로 나눠 전체가 일정하다.
        const R = event.radius || 50;
        const T = lastWave.tier;
        const color = GZ_WAVE_COLOR[T];
        const big = lastWave.big;
        const index = hits.length;
        if (index % 2 === 0) p.spawn({ kind: 'ring', x: event.x, y: event.y - 6, size: R * 0.25, endSize: R, life: 0.32, color, width: big ? 6 : 4.5 });
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 6, size: R * 0.08, endSize: R * 0.55, life: 0.2, color: '#fff8e0', width: 2 });
        p.spawn({ kind: 'glow', x: event.x, y: event.y - 8, size: R * 0.8, life: 0.26, color, alpha: 0.5 });
        p.burst(event.x, event.y - 8, big ? 8 : 6, { kind: 'spark', color: T >= 3 ? '#fff8e0' : color, speed: R * 5, life: 0.3, size: 2.6 });
        p.burst(event.x, event.y - 8, 2, { kind: 'dot', color: '#ffd27a', speed: 70, life: 0.7, size: 1.8, gravity: -60 });
        if (big && index % 3 === 0) {
          for (let i = 0; i < 3; i++) {
            const a = Math.random() * TAU;
            p.spawn({ kind: 'image', image: starSprite('warm', i * 2), x: event.x, y: event.y - 8, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, size: 9, endSize: 2, life: 0.45, drag: 3 });
          }
        }
        addLightFlash(event.x, event.y, R * 1.25, 0.26, null, 0); // 구멍만(수십 곳이 한꺼번에 터지므로 전체 해상도 가산을 쓰지 않는다)
        hits.push({ x: event.x, y: event.y, t: 0 });
        addTrauma(camera, Math.min(0.05, 0.65 / lastWave.n)); // 심지를 따라 지나가는 잔 진동(합이 약 0.65)
        return true;
      }
      case 'heatLost': {
        const at = pl || event;
        const T = Math.max(1, lastTier);
        const color = GZ_TIER_COLOR[T];
        const amount = event.amount || 30;
        const n = Math.round(clamp(14 + amount * 0.3, 14, 42));
        p.burst(event.x ?? at.x, (event.y ?? at.y) - 16, n, { kind: 'dot', color, speed: 220, life: 0.95, size: 2.4, gravity: 110, drag: 1.8 });
        p.burst(event.x ?? at.x, (event.y ?? at.y) - 16, Math.round(n * 0.4), { kind: 'glow', color: '#ffd27a', speed: 150, life: 0.8, size: 5, gravity: -40, drag: 1.8 });
        p.burst(event.x ?? at.x, (event.y ?? at.y) - 16, 8, { kind: 'smoke', color: 'rgba(70,46,40,0.45)', speed: 60, life: 0.7, size: 6, endSize: 14, additive: false, gravity: -30 });
        p.spawn({ kind: 'ring', x: event.x ?? at.x, y: (event.y ?? at.y) - 12, size: 36, endSize: 8, life: 0.3, color: '#c8603a', width: 3 });
        // 심지에 붙어 있던 불씨도 꺼지며 연기로 흩어진다
        for (let i = 0; i < stuck.length; i += 3) p.spawn({ kind: 'smoke', x: stuck[i].x, y: stuck[i].y - 4, vy: -26, size: 4, endSize: 10, life: 0.6, color: 'rgba(70,46,40,0.4)', additive: false });
        stuck.length = 0;
        lossDim = 1;
        flash = 0;
        return true;
      }
      case 'heatCarried': {
        // 열기를 등대에 맡기면 등불실이 그 색으로 한 번 더 타오른다(폭발 반경·피해가 커졌다는 신호).
        const T = Math.max(1, gzTier(event.heat || 0));
        const color = GZ_TIER_COLOR[T];
        const y = event.y - 116;
        p.spawn({ kind: 'ring', x: event.x, y, size: 14, endSize: 70 + T * 18, life: 0.5, color, width: 5 });
        p.spawn({ kind: 'glow', x: event.x, y, size: 40 + T * 12, life: 0.35, color });
        p.burst(event.x, y, 10 + T * 6, { kind: 'spark', color, speed: 260, life: 0.45, size: 2.4 });
        addLightFlash(event.x, event.y - 60, 180, 0.4, color);
        stuck.length = 0;
        return true;
      }
      case 'chainEmber': {
        const r = event.r || 40;
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 6, size: r * 0.2, endSize: r, life: 0.26, color: '#ff9a4a', width: 4 });
        p.spawn({ kind: 'glow', x: event.x, y: event.y - 8, size: r * 0.9, life: 0.2, color: '#ffd27a' });
        p.burst(event.x, event.y - 8, 6, { kind: 'spark', color: '#ffb45a', speed: 190, life: 0.28, size: 2.2 });
        addLightFlash(event.x, event.y, r * 1.5, 0.2, '#ff9a4a');
        return true;
      }
      case 'fireLane': {
        lanes.push({ x: event.x, y: event.y, r: event.r || 30, until: event.until ?? (state ? state.t + 3 : 3), born: clock, spawn: Math.random() });
        p.spawn({ kind: 'glow', x: event.x, y: event.y - 6, size: (event.r || 30) * 0.9, life: 0.2, color: '#ffb45a' });
        return true;
      }
      default:
        return false;
    }
  }

  function onKill(event) {
    if (!GZ_KILL_CAUSES.has(event.cause)) return false;
    const p = particles;
    p.spawn({ kind: 'glow', x: event.x, y: event.y - 14, size: 22, life: 0.22, color: '#ffb45a' });
    p.burst(event.x, event.y - 14, 3, { kind: 'spark', color: '#ffd27a', speed: 200, life: 0.3, size: 2.2 });
    return true;
  }

  // ── 갱신 ──
  function update(dt, state, busy = 0) {
    clock += dt;
    const heat = state && state.heat;
    const p = particles;
    const value = heat ? heat.value || 0 : 0;
    const t = gzTier(value);
    if (t > 0) lastTier = t;
    // 2·3단계에 오르는 순간: 링이 한 번 터지고 등불이 번쩍인다(1단계는 heatReady 사건이 맡는다)
    if (t > tier && t >= 2 && state.phase === 'playing') {
      const pl = state.player;
      p.spawn({ kind: 'ring', x: pl.x, y: pl.y - GZ_GAUGE_LIFT, size: GZ_GAUGE_R - 4, endSize: t === 3 ? 96 : 74, life: 0.5, color: GZ_TIER_COLOR[t], width: 5 });
      p.spawn({ kind: 'glow', x: pl.x, y: pl.y - 16, size: t === 3 ? 70 : 46, life: 0.3, color: GZ_TIER_COLOR[t] });
      p.burst(pl.x, pl.y - 14, t === 3 ? 26 : 16, { kind: 'spark', color: GZ_TIER_COLOR[t], speed: 260, life: 0.45, size: 2.6 });
      flash = Math.max(flash, 1.2);
      addTrauma(camera, t === 3 ? 0.22 : 0.1);
    }
    tier = t;
    flash = Math.max(0, flash - dt * 4.5);
    lossDim = Math.max(0, lossDim - dt * 1.8);
    // 열기 게이지: 열기가 있을 때 나타나고, 0이 되면 천천히 사라진다
    const playing = state && state.phase === 'playing';
    const wantGauge = heat && playing && value > 0.5 ? 1 : 0;
    if (wantGauge) gaugeShown = value;
    gaugeK += (wantGauge - gaugeK) * Math.min(1, dt * (wantGauge ? 8 : 2.5));
    // 엄지 떼기 그림: 연습 'ready'(크게) 또는 준비된 채 2.5초(liftHint)
    const pr = state && state.practice;
    const practiceReady = Boolean(heat && pr && pr.kind === 'graze' && pr.phase === 'ready' && heat.ready);
    const hintOn = Boolean(heat && heat.ready && heat.hintAt >= 0);
    const wantLift = playing && (practiceReady || hintOn) ? 1 : 0;
    if (wantLift && liftK < 0.02) liftT = 0; // 새로 뜰 때는 누르는 동작부터
    liftK += (wantLift - liftK) * Math.min(1, dt * (wantLift ? 9 : 6));
    liftS += ((practiceReady ? 1.7 : 1.25) - liftS) * Math.min(1, dt * 8);
    liftT = (liftT + dt / 1.15) % 1;
    // 심지에 붙은 불씨: 심지 꼬리가 잘려 나간 자리, 열기가 다 식은 뒤의 불씨는 지운다
    const path = heat && heat.path;
    if (path && path.length) {
      const tail = path[0].d;
      while (stuck.length && stuck[0].d < tail) stuck.shift();
    }
    if (value <= 0) stuck.length = 0;
    // 열기가 있는 동안 발밑에서 불씨가 솟는다(단계가 높을수록 많이)
    if (t > 0 && state.phase === 'playing') {
      const pl = state.player;
      ember += dt * (2 + t * 3.5) * (1 - busy * 0.5);
      while (ember >= 1) {
        ember -= 1;
        p.spawn({ kind: 'glow', x: pl.x + (Math.random() - 0.5) * 26, y: pl.y - 2, vx: (Math.random() - 0.5) * 12, vy: -34 - Math.random() * 30, size: 3.5 + Math.random() * 2.5, life: 0.7 + Math.random() * 0.4, color: GZ_TIER_COLOR[t], gravity: -20, drag: 1.2 });
      }
    }
    for (let i = waves.length - 1; i >= 0; i--) {
      waves[i].t += dt;
      if (waves[i].t > 2) waves.splice(i, 1);
    }
    for (let i = hits.length - 1; i >= 0; i--) {
      hits[i].t += dt;
      if (hits[i].t > 0.35) hits.splice(i, 1);
    }
    for (let i = lights.length - 1; i >= 0; i--) {
      lights[i].t += dt;
      if (lights[i].t > lights[i].max) lights.splice(i, 1);
    }
    const now = state ? state.t : 0;
    for (let i = lanes.length - 1; i >= 0; i--) {
      const lane = lanes[i];
      if (now >= lane.until) { lanes.splice(i, 1); continue; }
      lane.spawn += dt * 4.5 * (1 - busy * 0.6);
      while (lane.spawn >= 1) {
        lane.spawn -= 1;
        p.spawn({ kind: 'glow', x: lane.x + (Math.random() - 0.5) * lane.r * 1.2, y: lane.y - 2, vx: (Math.random() - 0.5) * 10, vy: -30 - Math.random() * 26, size: 4 + Math.random() * 3, life: 0.45 + Math.random() * 0.3, color: Math.random() < 0.35 ? '#ffd27a' : '#ff7a30', gravity: -30, drag: 1.3 });
      }
    }
  }

  // 피오 등불 빛: 렌더러가 기본 빛을 그릴 때 색·세기를 바꿔 쓴다. 열기 단계가 오를수록 따뜻한 번짐이 진해지고 넓어진다.
  const pio = { warm: GZ_TIER_COLOR[0], k: 1, a: 1, grow: 0 };
  function pioLight() {
    pio.warm = GZ_TIER_COLOR[tier];
    pio.k = 1 - lossDim * 0.5;
    pio.a = (GZ_TIER_LIGHT[tier] + flash * 0.4) * (1 - lossDim * 0.6);
    pio.grow = tier * 0.04 + flash * 0.1;
    return pio;
  }

  function addLights(lighting, state) {
    const heat = state && state.heat;
    if (!heat) return;
    const pl = state.player;
    if (flash > 0.03) lighting.add(pl.x, pl.y - 16, 110 + 70 * flash, Math.min(1, flash), tier ? GZ_TIER_COLOR[tier] : '#ffe3a0', 0.38 * Math.min(1, flash));
    // 심지가 땅을 밝힌다(구멍만: 싸다). 열기가 오를수록 넓고 밝게. 피오 쪽부터 40마다 최대 12곳.
    const path = heat.path;
    if (path && path.length > 1) {
      const k = clamp(heat.value / 100, 0, 1);
      const r = 28 + 20 * k;
      const intensity = 0.14 + 0.5 * k;
      let last = Infinity;
      let used = 0;
      for (let i = path.length - 1; i >= 0 && used < 12; i--) {
        if (last - path[i].d < 40) continue;
        last = path[i].d;
        used++;
        lighting.add(path[i].x, path[i].y - 2, r, intensity);
      }
    }
    for (const light of lights) {
      const k = 1 - light.t / light.max;
      lighting.add(light.x, light.y - 8, light.r, k, light.warm, light.warm ? light.wa * k : 0);
    }
    // 불길 길: 따뜻한 번짐은 가까운 4곳만, 나머지는 구멍만
    for (let i = 0; i < lanes.length; i++) {
      const lane = lanes[i];
      const left = clamp((lane.until - state.t) / 0.5, 0, 1);
      if (i >= lanes.length - 4) lighting.add(lane.x, lane.y - 4, lane.r * 1.7, 0.5 * left, '#ff7a30', 0.2 * left);
      else lighting.add(lane.x, lane.y - 4, lane.r * 1.4, 0.45 * left);
    }
  }

  // 심지 띠: 오래된 것 → 새것 4토막(꼬리 쪽이 조금 옅다). over=false는 땅 위 본체(인물 아래),
  // over=true는 조명 위 가는 심(어둠 속에서도 읽히게. 줄 주민이 심지 위를 걸으므로 가늘게만 덮는다).
  function fuseBands(path, pl, value, ready, over) {
    const n = path.length;
    const k = clamp(value / 100, 0, 1);
    const col = gzFuseColor(value);
    const core = gzFuseCore;
    const breathe = ready ? 0.78 + 0.22 * Math.sin(clock * (value >= HEAT.big ? 13 : 8)) : 1;
    const glow = k >= 0.05; // 거의 식은 심지(열기 5 미만)는 넓은 번짐을 긋지 않는다(가장 비싼 획)
    const bands = Math.min(4, Math.max(1, n - 1));
    for (let b = 0; b < bands; b++) {
      const i0 = Math.floor((b * (n - 1)) / bands);
      const i1 = Math.floor(((b + 1) * (n - 1)) / bands);
      const age = 0.55 + 0.45 * ((b + 1) / bands);
      // 심지 점은 6마다 찍히지만 그릴 때는 하나 건너 하나(12마다)로 충분하다(걸은 길은 부드럽다). 획 계산이 절반으로 준다.
      ctx.beginPath();
      ctx.moveTo(path[i0].x, path[i0].y);
      for (let i = i0 + 2; i < i1; i += 2) ctx.lineTo(path[i].x, path[i].y);
      ctx.lineTo(path[i1].x, path[i1].y);
      if (b === bands - 1) ctx.lineTo(pl.x, pl.y);
      if (!over) {
        if (glow) {
          ctx.strokeStyle = gzRgba(col, (0.12 + 0.32 * k) * age * breathe);
          ctx.lineWidth = 10 + 8 * k;
          ctx.stroke();
        }
        ctx.strokeStyle = gzRgba(col, (0.5 + 0.4 * k) * age);
        ctx.lineWidth = 3.4 + 1.8 * k;
        ctx.stroke();
        ctx.strokeStyle = gzRgba(core, (0.25 + 0.7 * k) * age);
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else {
        if (glow) {
          ctx.strokeStyle = gzRgba(col, (0.06 + 0.22 * k) * age * breathe);
          ctx.lineWidth = 6 + 5 * k;
          ctx.stroke();
        }
        ctx.strokeStyle = gzRgba(core, (0.2 + 0.62 * k) * age * breathe);
        ctx.lineWidth = 1.3 + 0.8 * k;
        ctx.stroke();
      }
    }
  }

  // ── 인물 아래(땅 위): 심지 본체 + 발밑 링 ──
  function drawUnder(state) {
    const heat = state.heat;
    if (!heat) return;
    const pl = state.player;
    if (heat.path && heat.path.length && state.phase !== 'fallen') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      fuseBands(heat.path, pl, heat.value || 0, heat.ready, false);
      ctx.restore();
    }
    if (!(heat.ready || tier > 0) || state.phase === 'fallen') return;
    const T = Math.max(1, tier);
    const speed = 1.5 + T * 0.9;
    const beat = (clock * speed) % 1;
    const col = GZ_TIER_RGB[T];
    const core = GZ_TIER_CORE[T];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // 맥박: 발밑에서 퍼지는 링(게이지가 주 신호라 옅게)
    const r = 14 + 22 * easeOutCubic(beat);
    ctx.strokeStyle = gzRgba(col, (1 - beat) * (0.5 + 0.06 * T));
    ctx.lineWidth = 3.4 - beat * 1.6;
    ctx.beginPath();
    ctx.ellipse(pl.x, pl.y + 3, r, r * 0.5, 0, 0, TAU);
    ctx.stroke();
    // 고정 링(숨 쉬듯 밝아진다)
    const steady = 0.6 + 0.25 * Math.sin(clock * speed * TAU);
    ctx.strokeStyle = gzRgba(col, steady);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(pl.x, pl.y + 3, 16, 8, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = gzRgba(core, steady * 0.9);
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.globalAlpha = 0.5 + 0.2 * Math.sin(clock * speed * TAU);
    ctx.drawImage(glowSprite(GZ_TIER_COLOR[T]), pl.x - 24, pl.y - 9, 48, 24);
    ctx.globalAlpha = 1;
    // 3단계(꽉 참): 링을 도는 불똥
    if (T >= 3) {
      const glow = glowSprite('#fff8e0');
      for (let i = 0; i < 4; i++) {
        const a = clock * 3.2 + (i * TAU) / 4;
        ctx.drawImage(glow, pl.x + Math.cos(a) * 15 - 5, pl.y + 3 + Math.sin(a) * 7.5 - 5, 10, 10);
      }
    }
    ctx.restore();
  }

  // ── 조명 위(월드): 심지의 심·불씨·붙은 불씨·흐르는 준비 빛, 피오·줄 주민 등불 색, 불길 길 ──
  function drawWorld(state, busy = 0) {
    const heat = state.heat;
    if (!heat) return;
    const pl = state.player;
    const T = tier;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (heat.path && heat.path.length && state.phase !== 'fallen') drawFuseOver(heat, pl, busy);
    // 불길 길
    for (const lane of lanes) drawLane(lane, state);
    // 등불 색: 열기가 있을 때만 등불 위에 단계 색 빛을 얹는다(없으면 기존 등불 그대로)
    if (T > 0 || flash > 0.05) {
      const t = Math.max(1, T);
      const glow = glowSprite(GZ_TIER_COLOR[t]);
      const core = glowSprite('#fff8e0');
      const pulse = 0.75 + 0.25 * Math.sin(clock * (5 + t * 3));
      const dirP = pl.facing < 0 ? -1 : 1;
      const px = pl.x + dirP * 8;
      const py = pl.y - 17;
      const sP = (11 + t * 3.5) * pulse + flash * 14;
      ctx.globalAlpha = clamp(0.55 + flash * 0.4, 0, 1) * (1 - lossDim * 0.6);
      ctx.drawImage(glow, px - sP, py - sP, sP * 2, sP * 2);
      const cS = sP * 0.45;
      ctx.globalAlpha = clamp(0.4 + flash * 0.5, 0, 1) * (1 - lossDim * 0.6);
      ctx.drawImage(core, px - cS, py - cS, cS * 2, cS * 2);
      if (T > 0) {
        // 줄 주민: 파도가 지나갈 때 그 등불이 한 번 더 번쩍인다
        const line = state.line;
        for (let i = 0; i < line.length; i++) {
          const v = line[i];
          let pop = 0;
          for (const hit of hits) {
            const dx = hit.x - v.x;
            const dy = hit.y - v.y;
            if (dx * dx + dy * dy < 400) pop = Math.max(pop, 1 - hit.t / 0.3);
          }
          const dir = v.facing < 0 ? -1 : 1;
          const s = (8 + T * 2.6) * (0.8 + 0.2 * Math.sin(clock * (5 + T * 3) + i)) + pop * 12;
          ctx.globalAlpha = clamp(0.42 + pop * 0.5, 0, 1) * (1 - lossDim * 0.6);
          ctx.drawImage(glow, v.x + dir * 7 - s, v.y - 13 - s, s * 2, s * 2);
        }
      }
    }
    ctx.restore();
  }

  function drawFuseOver(heat, pl, busy) {
    const path = heat.path;
    const n = path.length;
    const value = heat.value || 0;
    const k = clamp(value / 100, 0, 1);
    fuseBands(path, pl, value, heat.ready, true);
    // 일렁이는 불씨: 심지 18마다 하나(자리는 걸은 거리 d로 고정돼 미끄러지지 않는다). 열기가 오를수록 크고 밝다.
    const emberGlow = glowSprite(value >= HEAT.big ? '#ff7a30' : '#ffb030');
    const maxDots = busy > 0.5 ? 14 : value < HEAT.ready ? 18 : 30;
    let lastCell = -1;
    let used = 0;
    for (let i = n - 1; i >= 0 && used < maxDots; i--) {
      const cell = Math.floor(path[i].d / 18);
      if (cell === lastCell) continue;
      lastCell = cell;
      used++;
      const flick = 0.5 + 0.5 * Math.sin(clock * (6 + (cell % 5)) + cell * 2.3);
      const s = (3 + 5 * k) * (0.7 + 0.5 * flick);
      ctx.globalAlpha = (0.12 + 0.7 * k) * (0.35 + 0.65 * flick);
      ctx.drawImage(emberGlow, path[i].x - s, path[i].y - s, s * 2, s * 2);
    }
    // 스침으로 붙은 불씨: 크고 밝게 달라붙어 반짝인다(붙는 순간 한 번 커진다). 열기가 식으면 함께 사그라든다.
    if (stuck.length) {
      const cool = clamp(value / 18, 0, 1);
      const hot = glowSprite(value >= HEAT.big ? '#ff9a4a' : '#ffd27a');
      const white = glowSprite('#fff8e0');
      for (let i = 0; i < stuck.length; i++) {
        const sp = stuck[i];
        const age = clock - sp.born;
        const pop = age < 0.18 ? 1 + (1 - age / 0.18) * 0.7 : 1;
        const flick = 0.78 + 0.22 * Math.sin(clock * 17 + sp.d * 0.9);
        const s = (5.5 + 3.5 * k) * pop * flick;
        ctx.globalAlpha = 0.9 * cool;
        ctx.drawImage(hot, sp.x - s, sp.y - s, s * 2, s * 2);
        const c = s * 0.38;
        ctx.drawImage(white, sp.x - c, sp.y - c, c * 2, c * 2);
      }
    }
    // 준비되면: 피오 쪽에서 꼬리 쪽으로 빛 덩이가 흘러간다(떼면 이 방향으로 타들어 간다). 크게(60) 이상이면 두 덩이, 더 빠르게.
    if (heat.ready && n > 1) {
      let total = Math.hypot(pl.x - path[n - 1].x, pl.y - path[n - 1].y) + (path[n - 1].d - path[0].d);
      if (total < 20) total = 20;
      const big = value >= HEAT.big;
      const period = big ? 0.6 : 0.9;
      const blobs = big ? 2 : 1;
      const glow = glowSprite(big ? '#ffd27a' : '#ffe3a0');
      for (let j = 0; j < blobs; j++) {
        const u = ((clock / period) + j / blobs) % 1;
        const target = u * total;
        // 피오(머리)에서 꼬리 쪽으로 target만큼 거슬러 간 자리
        let px = pl.x;
        let py = pl.y;
        let walked = 0;
        for (let i = n - 1; i >= 0; i--) {
          const dx = path[i].x - px;
          const dy = path[i].y - py;
          const seg = Math.hypot(dx, dy);
          if (walked + seg >= target) {
            const f = seg > 0 ? (target - walked) / seg : 0;
            px += dx * f;
            py += dy * f;
            walked = target;
            break;
          }
          walked += seg;
          px = path[i].x;
          py = path[i].y;
        }
        const s = 13 + 7 * k;
        ctx.globalAlpha = 0.9 * (1 - u * 0.6);
        ctx.drawImage(glow, px - s, py - s, s * 2, s * 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawLane(lane, state) {
    const left = clamp((lane.until - state.t) / 0.5, 0, 1);
    const grow = clamp((clock - lane.born) / 0.15, 0, 1);
    const flick = 0.7 + 0.3 * Math.sin(clock * 13 + lane.x * 0.3 + lane.y);
    const s = lane.r * (1.1 + 0.15 * flick) * grow;
    ctx.globalAlpha = 0.8 * left * flick;
    ctx.drawImage(glowSprite('#ff7a30'), lane.x - s, lane.y - s * 0.8, s * 2, s * 1.6);
    ctx.globalAlpha = 0.7 * left;
    const c = s * 0.55;
    ctx.drawImage(glowSprite('#ffd27a'), lane.x - c, lane.y - c - 4, c * 2, c * 2);
    ctx.globalAlpha = 1;
  }

  // ── 폭발·입자 위: 떼기 파도가 심지를 따라 타들어 간다 ──
  // 아직 불이 닿지 않은 마디는 뗄 때의 심지(달아오른 줄)로 남아 있다가, 불 머리가 닿는 순간 굵은 불길로 타오르고 사그라든다.
  // (심지 본체는 떼는 순간 피오 자리부터 새로 깔리므로, 타들어 가는 동안의 "남은 심지"는 여기서 그린다.)
  function drawFx() {
    if (!waves.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const w of waves) {
      const pts = w.points;
      const col = GZ_TIER_RGB[w.tier];
      const core = GZ_TIER_CORE[w.tier];
      // 남은 심지(불이 아직 안 닿은 마디): 한 경로로 모아 두 번만 긋는다
      const fuse = gzFuseColor(w.heat);
      let unburnt = false;
      ctx.beginPath();
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        if (w.t >= Math.max(a.delay || 0, b.delay || 0)) continue;
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        unburnt = true;
      }
      if (unburnt) {
        const flick = 0.8 + 0.2 * Math.sin(clock * 30);
        ctx.strokeStyle = gzRgba(fuse, 0.4 * flick);
        ctx.lineWidth = 9;
        ctx.stroke();
        ctx.strokeStyle = gzRgba(gzFuseCore, 0.9 * flick);
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
      // 타오르는 마디
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const lit = Math.max(a.delay || 0, b.delay || 0);
        const age = w.t - lit;
        if (age < 0 || age > 0.55) continue;
        const k = 1 - age / 0.55;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - 6);
        ctx.lineTo(b.x, b.y - 6);
        ctx.strokeStyle = gzRgba(col, 0.5 * k);
        ctx.lineWidth = 10 * k + 2;
        ctx.stroke();
        ctx.strokeStyle = gzRgba(core, 0.95 * k);
        ctx.lineWidth = 2.6 * k + 0.6;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // ── 맨 위(월드): 열기 게이지와 엄지 떼기 그림(입자·적 눈 위에 그려 항상 읽힌다) ──
  function drawTop(state) {
    const heat = state.heat;
    if (!heat || state.phase === 'fallen') return;
    const pl = state.player;
    if (gaugeK > 0.01) drawGauge(heat, pl);
    if (liftK > 0.01) {
      // 머리 위(게이지 고리 위쪽 끝보다 높게). 크게 뜰 때는 숨 쉬듯 커졌다 작아지고 뒤에 따뜻한 빛이 맥박친다.
      const pulse = 1 + 0.05 * Math.sin(clock * 7);
      const s = liftS * pulse;
      const y = pl.y - GZ_GAUGE_LIFT - GZ_GAUGE_R - 12 - 4 * s;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = liftK * (0.32 + 0.14 * Math.sin(clock * 7));
      const g = 28 * s;
      ctx.drawImage(glowSprite('#ffb030'), pl.x - g, y - g * 1.15, g * 2, g * 2);
      gzThumbLift(ctx, pl.x, y, s, liftT, liftK);
      ctx.restore();
    }
  }

  // 열기 게이지: 피오 몸 둘레 고리. 12시에서 시계 방향으로 찬다. 25(준비)·60(크게) 눈금, 준비되면 맥박친다.
  function drawGauge(heat, pl) {
    const value = heat.value > 0.5 ? heat.value : gaugeShown * gaugeK;
    const v = clamp(value / 100, 0, 1);
    const cx = pl.x;
    const cy = pl.y - GZ_GAUGE_LIFT;
    const R = GZ_GAUGE_R;
    const ready = heat.ready;
    const big = value >= HEAT.big;
    const pulse = ready ? 0.72 + 0.28 * Math.sin(clock * (big ? 14 : 8)) : 0.7;
    // 꽉 찬(100) 게이지는 흰빛 대신 금빛: 피오 바로 둘레라 흰빛이면 3단계 등불 빛과 겹쳐 피오가 하얗게 묻힌다.
    const fuseCol = gzFuseColor(Math.max(value, 12)); // gzFuseCore(심 색)도 함께 정해진다
    const col = value >= HEAT.max ? GZ_GAUGE_FULL : fuseCol;
    const core = gzFuseCore;
    const top = -Math.PI / 2;
    ctx.save();
    ctx.lineCap = 'butt';
    // 바탕: 어두운 테(밝은 연출 위에서도 고리 모양이 보이게) + 옅은 불빛 길
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.5 * gaugeK;
    ctx.strokeStyle = '#1a0f0a';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = gaugeK;
    ctx.strokeStyle = 'rgba(255,196,130,0.2)';
    ctx.lineWidth = 4.4;
    ctx.stroke();
    // 채움
    if (v > 0.003) {
      const end = top + v * TAU;
      ctx.beginPath();
      ctx.arc(cx, cy, R, top, end);
      ctx.strokeStyle = gzRgba(col, 0.34 * pulse);
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.strokeStyle = gzRgba(col, 0.95);
      ctx.lineWidth = 4.6;
      ctx.stroke();
      ctx.strokeStyle = gzRgba(core, 0.85 * pulse);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // 차오르는 끝의 불똥
      const ex = cx + Math.cos(end) * R;
      const ey = cy + Math.sin(end) * R;
      const s = 7 + 3 * pulse;
      ctx.drawImage(glowSprite('#fff8e0'), ex - s, ey - s, s * 2, s * 2);
    }
    // 눈금: 25(준비)·60(크게). 넘으면 밝은 크림색, 아직이면 흐리게.
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const mark = i === 0 ? HEAT.ready / 100 : HEAT.big / 100;
      const a = top + mark * TAU;
      const passed = v >= mark;
      const inner = R - 6.5;
      const outer = R + (i === 1 ? 8.5 : 6.5);
      const c = Math.cos(a);
      const sn = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(cx + c * inner, cy + sn * inner);
      ctx.lineTo(cx + c * outer, cy + sn * outer);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.85 * gaugeK;
      ctx.strokeStyle = 'rgba(14,10,24,0.9)';
      ctx.lineWidth = 4.4;
      ctx.stroke();
      ctx.globalAlpha = gaugeK;
      ctx.strokeStyle = passed ? '#fff4dc' : 'rgba(255,214,170,0.5)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  return { reset, handle, update, addLights, drawUnder, drawWorld, drawFx, drawTop, pioLight, onKill, killCauses: GZ_KILL_CAUSES };
}
