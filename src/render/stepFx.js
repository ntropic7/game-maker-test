// v0.27 스테이지 단계의 규칙을 그린다(움직임은 core/stepRules.js): 돌풍 · 별똥별 · 꺼져 가는 등대.
// 규칙은 글로 설명하기 전에 보여야 한다: 바람은 부는 쪽으로 잎과 바람결이 흐르고, 별은 떨어질 자리(빨간 원)로 내려오고, 등대는 정말로 어두워진다.
// 인터페이스(renderer.js): reset · handle(event, state) → 이 모듈만 쓰는 사건이면 true · update(dt, state) · tint(state, out) · beaconK(state)
//   · addLights(lighting, state) · drawWorld(state)(조명 위). 상태는 읽기만 한다.
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { addTrauma, addFlash, isOnScreen } from './camera.js';
import { windNow } from '../core/stepRules.js';
import { twisterAt } from '../core/twister.js';
import { STEP_TWISTER } from '../core/config.js';
import { stepInfo } from '../core/difficulty.js';
import { eaGlow } from './emberArt.js';
import { VX_BOOM_FIT, vxBoomFrames, vxDrawBolt } from './vfxArt.js';
import { stepLook } from './stepLook.js';
import { TW_ART, twFrames } from './twisterArt.js';
import { VQ_RAIN, vqRain } from './voyageBits.js';

const SF_STREAKS = 30;
const SF_LEAVES = 40;
const SF_LEAF = Object.freeze(['#e9a64e', '#b9cf6a', '#d9824a', '#8fbf72']);
const SF_FALL = 0.95; // 별이 보이기 시작해 땅에 닿기까지(초)
const SF_STARS = Object.freeze({ skyStar: 1, starRow: 0.72 }); // 떨어지는 별의 크기: 하늘의 별 · 보스가 부른 별 줄
const SF_SIGHT = Object.freeze([232, 150]); // 깜깜한 밤에 보이는 반지름: 등대가 온전할 때 · 꺼져 갈 때
const SF_DRIFT = 0.3; // 폭풍우 치는 밤에는 돌풍이 쉬는 동안에도 잎이 이만큼 날린다
const SF_DROPS = 26; // 땅에 튀는 빗방울

// ── 장수풍뎅이가 지나간 자리의 불(core/stepBoss.js state.fires): 붉은 불꽃 여섯 장을 구워 돌려 쓴다. 우리 불(주황 · 금빛)과 갈리게 밑이 검고 심이 붉다 ──
let sfFireCache = null;
function sfFireFrames() {
  if (sfFireCache) return sfFireCache;
  sfFireCache = [];
  const px = 2;
  for (let f = 0; f < 6; f++) {
    const canvas = document.createElement('canvas');
    canvas.width = 80 * px;
    canvas.height = 84 * px;
    const g = canvas.getContext('2d');
    g.scale(px, px);
    g.translate(40, 62);
    const ph = (f / 6) * TAU;
    // 그을린 땅
    const soot = g.createRadialGradient(0, 0, 4, 0, 0, 30);
    soot.addColorStop(0, 'rgba(28,4,10,0.85)');
    soot.addColorStop(0.7, 'rgba(40,6,14,0.55)');
    soot.addColorStop(1, 'rgba(40,6,14,0)');
    g.save();
    g.scale(1, 0.6);
    g.fillStyle = soot;
    g.beginPath();
    g.arc(0, 0, 30, 0, TAU);
    g.fill();
    g.restore();
    // 불꽃 하나: 배가 부르고 끝이 한쪽으로 휜 모양. 겉(붉은색)에서 심(노란색)으로 세 겹, 바깥에 먹선 하나
    const tongue = (at, base, w, h, k, side) => {
      const x = 0;
      const bend = 0.5 + 0.42 * Math.sin(ph + k);
      g.save();
      g.translate(at, 0);
      g.scale(side, 1); // 언제나 한쪽으로 휜 꼴을 그리고 좌우로 뒤집는다
      const tall = h * (0.88 + 0.12 * Math.sin(ph * 2 + k * 1.7));
      const path = (s, up) => {
        const W = w * s;
        const H = tall * s;
        const b = base - up;
        const tip = x + bend * W * 0.95;
        g.beginPath();
        g.moveTo(x, b + W * 0.34);
        g.bezierCurveTo(x - W * 1.25, b + W * 0.3, x - W * 1.2, b - H * 0.36, x - W * 0.5 + bend * W * 0.1, b - H * 0.56);
        g.bezierCurveTo(x - W * 0.1 + bend * W * 0.2, b - H * 0.7, x + bend * W * 0.2, b - H * 0.82, tip, b - H);
        g.bezierCurveTo(x + bend * W * 0.95 + W * 0.12, b - H * 0.74, x + W * 1.25, b - H * 0.52, x + W * 1.02, b - H * 0.18);
        g.bezierCurveTo(x + W * 0.95, b + W * 0.2, x + W * 0.5, b + W * 0.36, x, b + W * 0.34);
        g.closePath();
      };
      path(1, 0);
      g.strokeStyle = '#3a0610';
      g.lineWidth = 3.4;
      g.stroke();
      g.fillStyle = '#d61f2c';
      g.fill();
      path(0.7, 0);
      g.fillStyle = '#ff6a2c';
      g.fill();
      path(0.4, -0.5);
      g.fillStyle = '#ffe38a';
      g.fill();
      g.restore();
    };
    g.lineJoin = 'round';
    tongue(-14, 0, 7.5, 24, 0.4, -1);
    tongue(14, -1, 7.5, 22, 3.1, 1);
    tongue(0, 2, 13, 43, 1.7, 1);
    // 떨어져 나간 불티 둘
    for (const [sx, sy, r, k] of [[-10, -36, 1.8, 0.3], [11, -31, 1.5, 0.75]]) {
      const lift = ((f / 6 + k) % 1);
      g.globalAlpha = 1 - lift;
      g.fillStyle = '#ff8a3c';
      g.beginPath();
      g.arc(sx + Math.sin(ph + k * 9) * 2, sy - lift * 12 + 6, r, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
    sfFireCache.push(canvas);
  }
  return sfFireCache;
}
// 주울 수 있는 별 조각: 먹선 두른 금빛 별 한 장
let sfPieceCache = null;
function sfPieceSprite() {
  if (sfPieceCache) return sfPieceCache;
  const px = 3;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 48 * px;
  const g = canvas.getContext('2d');
  g.scale(px, px);
  g.translate(24, 24);
  g.rotate(0.16);
  const path = (r, k) => {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const q = (i / 10) * TAU - Math.PI / 2;
      const rr = i % 2 ? r * k : r;
      g.lineTo(Math.cos(q) * rr, Math.sin(q) * rr);
    }
    g.closePath();
  };
  g.lineJoin = 'round';
  path(17, 0.52);
  g.strokeStyle = '#2f1c5a';
  g.lineWidth = 5;
  g.stroke();
  const fill = g.createLinearGradient(-10, -14, 10, 14);
  fill.addColorStop(0, '#fffbd8');
  fill.addColorStop(0.45, '#ffd84a');
  fill.addColorStop(1, '#e48a1e');
  g.fillStyle = fill;
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.beginPath();
  g.ellipse(-5, -4.6, 3.2, 1.8, -0.7, 0, TAU);
  g.fill();
  return (sfPieceCache = canvas);
}

export function createStepFx({ ctx, camera, particles }) {
  let clock = 0;
  let wind = 0; // 보이는 바람 세기 0~1(예고 0.25)
  let dirX = 1;
  let dirY = 0;
  let warnT = 0; // 예고 화살(남은 초)
  let warnMax = 1;
  let glow = 1; // 등대 밝기(꺼져 가는 밤) 0~1
  const streaks = Array.from({ length: SF_STREAKS }, () => sfStreak());
  const leaves = Array.from({ length: SF_LEAVES }, (_, i) => ({ u: Math.random() - 0.5, v: Math.random() - 0.5, spin: Math.random() * TAU, rate: 3 + Math.random() * 5, speed: 0.7 + Math.random() * 0.6, size: 4.4 + Math.random() * 4.4, color: SF_LEAF[i % SF_LEAF.length] }));
  let scars = []; // 별이 떨어진 자리의 남은 빛
  // v0.39 폭풍우 치는 밤: 비(0~1) · 번개가 비친 정도 · 다음 번개까지
  let rain = 0;
  let bolt = 0;
  let boltNext = 5;
  const drops = Array.from({ length: SF_DROPS }, (_, i) => ({ x: 0, y: 0, t: i / SF_DROPS, d: 0.34 + Math.random() * 0.2, r: 4 + Math.random() * 4 }));
  const spotAt = { x: 0, y: 0 };

  function sfStreak() {
    return { u: Math.random() - 0.5, v: Math.random() - 0.5, speed: 0.75 + Math.random() * 0.7, len: 70 + Math.random() * 110, wave: Math.random() * TAU, thick: 1.1 + Math.random() * 1.5 };
  }
  function reset() {
    wind = 0;
    warnT = 0;
    glow = 1;
    scars = [];
    rain = bolt = 0;
    boltNext = 5;
  }

  function handle(event) {
    switch (event.type) {
      case 'windWarn':
        dirX = event.dx;
        dirY = event.dy;
        warnT = warnMax = event.dur;
        return true;
      case 'windStart':
        dirX = event.dx;
        dirY = event.dy;
        addTrauma(camera, 0.14);
        return true;
      case 'windEnd':
      case 'starFall':
      case 'twisterAim':
      case 'twisterGo':
        return true;
      case 'starHit':
        scars.push({ x: event.x, y: event.y, r: event.r, t: 0 });
        if (scars.length > 10) scars.shift();
        if (isOnScreen(camera, event.x, event.y, 80)) {
          addTrauma(camera, 0.16);
          addFlash(camera, 0.1, '#e8dcff');
          particles.spawn({ kind: 'ring', x: event.x, y: event.y, size: event.r * 0.3, endSize: event.r * 1.35, life: 0.45, color: '#e6dcff', width: 5 });
          particles.burst(event.x, event.y - 4, 16, { kind: 'spark', speed: 330, life: 0.42, size: 3, color: '#fff2c8' });
          particles.burst(event.x, event.y - 4, 9, { speed: 120, life: 0.9, size: 3.4, color: '#cdbcff', gravity: -50 });
        }
        return true;
      // v0.32 떨어진 별을 내가 주우면 둘레로 터지고, 벌레가 먹으면 별벌레가 된다
      case 'starPick':
        addTrauma(camera, 0.2);
        addFlash(camera, 0.12, '#fff0c0');
        particles.spawn({ kind: 'anim', frames: vxBoomFrames('#ffcf6a'), x: event.x, y: event.y - 6, size: event.r * VX_BOOM_FIT, life: 0.42 });
        particles.spawn({ kind: 'ring', x: event.x, y: event.y, size: event.r * 0.3, endSize: event.r * 1.1, life: 0.4, color: '#ffe9a8', width: 5 });
        particles.burst(event.x, event.y - 8, 18, { kind: 'spark', color: '#ffe07a', speed: 380, life: 0.5, size: 3 });
        return true;
      case 'starEat':
        particles.burst(event.x, event.y - 12, 14, { kind: 'spark', color: '#a58cff', speed: 200, life: 0.5, size: 2.8 });
        particles.spawn({ kind: 'ring', x: event.x, y: event.y - 12, size: 60, endSize: 12, life: 0.3, color: '#b9a2ff', width: 4 });
        return true;
      case 'fireDrop':
        if (isOnScreen(camera, event.x, event.y, 40)) particles.burst(event.x, event.y - 4, 3, { kind: 'spark', color: '#ff6a3a', speed: 120, life: 0.4, size: 2.2 });
        return true;
      // 마지막에 함께 나온 왕밤송이가 쓰러진다: 껍질이 갈라져 튄다(막 보스의 긴 연출은 장수풍뎅이 몫으로 남긴다)
      case 'guestKilled':
        addTrauma(camera, 0.5);
        addFlash(camera, 0.22, '#ffe2b0');
        particles.spawn({ kind: 'anim', frames: vxBoomFrames('#ffb45a'), x: event.x, y: event.y - 30, size: 190 * VX_BOOM_FIT, life: 0.55 });
        particles.spawn({ kind: 'ring', x: event.x, y: event.y, size: 40, endSize: 230, life: 0.6, color: '#ffd79a', width: 9 });
        particles.burst(event.x, event.y - 34, 26, { kind: 'shard', color: '#8a5a34', speed: 330, life: 0.95, size: 5, gravity: 420, spin: 10, additive: false });
        particles.burst(event.x, event.y - 34, 22, { kind: 'spark', color: '#ffd27a', speed: 420, life: 0.6, size: 3.2 });
        return true;
      default:
        return false;
    }
  }

  function update(dt, state) {
    clock += dt;
    if (warnT > 0) warnT -= dt;
    const now = state ? windNow(state) : null;
    leaning = Boolean(state) && stepInfo(state).id === 'wind';
    const drift = leaning ? SF_DRIFT : 0;
    const wet = leaning && !state.voyage && state.phase !== 'dawn';
    rain += ((wet ? 1 : 0) - rain) * (1 - Math.exp(-1.4 * dt));
    bolt = Math.max(0, bolt - dt * 3.2);
    if (wet) {
      boltNext -= dt;
      if (boltNext <= 0) { boltNext = 6 + Math.random() * 8; bolt = 1; addFlash(camera, 0.14, '#dfeaff'); }
      for (const drop of drops) {
        drop.t += dt / drop.d;
        if (drop.t < 1) continue;
        drop.t %= 1;
        drop.x = camera.x + (Math.random() - 0.5) * camera.viewW;
        drop.y = camera.y + (Math.random() - 0.5) * camera.viewH;
      }
    }
    const want = now ? (now.warn ? 0.34 : 0.4 + 0.6 * now.k) : drift;
    wind += (want - wind) * (1 - Math.exp(-(want > wind ? 6 : 2.6) * dt));
    if (now) {
      dirX = now.dx;
      dirY = now.dy;
    }
    if (wind > 0.02) {
      const w = camera.viewW * 1.25;
      const h = camera.viewH * 1.25;
      const go = 620 * dt * (0.35 + 0.65 * wind);
      for (const s of streaks) sfMove(s, (dirX * go * s.speed) / w, (dirY * go * s.speed) / h);
      for (const f of leaves) {
        sfMove(f, (dirX * go * 0.62 * f.speed) / w, (dirY * go * 0.62 * f.speed + Math.sin(clock * 3 + f.spin) * 26 * dt) / h);
        f.spin += f.rate * dt * (0.4 + wind);
      }
    }
    for (let i = scars.length - 1; i >= 0; i--) {
      scars[i].t += dt;
      if (scars[i].t > 1.8) scars.splice(i, 1);
    }
    if (state && stepInfo(state).id === 'dim') {
      const k = clamp(state.lighthouse.hp / state.lighthouse.maxHp, 0, 1);
      glow += (k - glow) * Math.min(1, dt * 3);
    } else glow = 1;
  }
  function sfMove(o, du, dv) {
    o.u += du;
    o.v += dv;
    if (o.u > 0.5) o.u -= 1;
    else if (o.u < -0.5) o.u += 1;
    if (o.v > 0.5) o.v -= 1;
    else if (o.v < -0.5) o.v += 1;
  }

  // 어둠 막의 색과 진하기: out { r, g, b, dark }를 고친다(색은 stepLook.js)
  function tint(state, out) {
    const look = stepLook(stepInfo(state).id).sky;
    if (!look) return;
    out.r = lerp(out.r, look.r, look.k);
    out.g = lerp(out.g, look.g, look.k);
    out.b = lerp(out.b, look.b, look.k);
    out.dark += look.dark;
    if (stepInfo(state).id === 'dim') out.dark += 0.06 * (1 - glow);
    if (bolt > 0) out.dark -= 0.3 * bolt; // 번개가 치면 한순간 환하다
  }
  // 등대 빛 세기 배율(깜깜한 밤: 남은 불빛만큼)
  const beaconK = state => (stepInfo(state).id === 'dim' ? 0.28 + 0.72 * glow : 1);
  // 깜깜한 밤에 주인공 둘레로 보이는 반지름(다른 단계는 0 = 보통)
  const sight = state => (stepInfo(state).id !== 'dim' ? 0 : lerp(SF_SIGHT[1], SF_SIGHT[0], glow));

  // 바람 부는 밤에 나무가 휘는 정도(위로 갈수록 이만큼 옆으로 밀린다). 돌풍이 불면 부는 쪽으로 크게 눕고, 쉬는 동안에도 흔들린다
  let leaning = false;
  const sway = (x, y) => (leaning ? -dirX * 0.3 * Math.max(0, wind - SF_DRIFT) - Math.sin(clock * (1.7 + 2.6 * wind) + x * 0.021 + y * 0.013) * (0.02 + 0.06 * wind) : 0);

  // 떨어지는 별의 지금 자리: 오른쪽 위에서 비스듬히
  function sfStar(state, hazard) {
    const left = hazard.dur - hazard.t;
    if (left > SF_FALL || left < 0) return null; // 별똥별 · 장수풍뎅이가 부른 별(starRow)
    const k = 1 - left / SF_FALL;
    const e = k * k * (0.35 + 0.65 * k);
    return { x: hazard.x + 230 * (1 - e), y: hazard.y - 560 * (1 - e), k };
  }

  function addLights(lighting, state) {
    for (const hazard of state.hazards) {
      if (!SF_STARS[hazard.kind] || hazard.resolved) continue;
      const star = sfStar(state, hazard);
      if (star) lighting.add(star.x, star.y, 90 + 60 * star.k, 0.95, '#d8c8ff', 0.4);
    }
    for (const scar of scars) {
      const k = 1 - scar.t / 1.8;
      lighting.add(scar.x, scar.y, scar.r * 2, k, '#d8c8ff', 0.35 * k * k);
    }
    for (const piece of (state.stepRun && state.stepRun.pieces) || []) lighting.add(piece.x, piece.y - 10, 74, 0.85, '#ffe08a', 0.3);
    for (const fire of state.fires || []) lighting.add(fire.x, fire.y - 8, 58, 0.8 * sfFade(state, fire));
    for (const tw of sfTwisters(state)) if (tw.on) lighting.add(tw.x, tw.y - 50, 120, 0.8, '#ffe6c0', 0.06);
  }
  const sfTwisters = state => (!state.voyage && state.stepRun && state.stepRun.twisters) || [];

  // 남은 시간에 따라: 붙는 0.2초 · 꺼지는 0.6초
  const sfFade = (state, o) => clamp((o.until - state.t) / 0.6, 0, 1);

  function drawWorld(state) {
    drawScars();
    drawFires(state);
    drawPieces(state);
    drawStars(state);
    drawTwisters(state);
    drawWind(state);
    drawRain();
  }

  // 회오리바람: 지나갈 길(붉은 띠) → 흙먼지 깔때기. 길은 물결치고, 지나간 데는 지워진다
  function drawTwisters(state) {
    const list = sfTwisters(state);
    const calm = state.phase === 'dawn' ? clamp(1 - state.endTimer / 0.9, 0, 1) : 1; // 날이 새면 바람도 잦아든다: 이긴 화면에 붉은 길이 그대로 남아 있었다
    if (!list.length || calm <= 0) return;
    const frames = twFrames();
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const tw of list) {
      const from = tw.on ? tw.s : 0;
      const shown = tw.on ? 1 : clamp(1 - (tw.go - state.t) / 1.5, 0, 1);
      const until = tw.on ? Math.min(tw.len, tw.s + 460) : tw.len * Math.min(1, shown * 1.9);
      if (until - from < 12) continue;
      const line = side => {
        ctx.beginPath();
        for (let s = from; s <= until; s += 18) {
          twisterAt(tw, s, spotAt);
          ctx.lineTo(spotAt.x - tw.dy * side, spotAt.y + tw.dx * side);
        }
      };
      const edge = STEP_TWISTER.r + 6;
      ctx.globalAlpha = calm * (tw.on ? 0.15 : 0.16 + 0.12 * shown);
      ctx.strokeStyle = '#ff2f3c';
      ctx.lineWidth = edge * 2;
      line(0);
      ctx.stroke();
      ctx.globalAlpha = calm * (tw.on ? 0.55 : 0.5 + 0.4 * shown);
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#ff5a5e';
      line(-edge);
      ctx.stroke();
      line(edge);
      ctx.stroke();
      // 가는 쪽 갈매기
      ctx.lineWidth = 3.4;
      ctx.strokeStyle = '#ff8a86';
      for (let s = from + 70 + ((clock * 120) % 110); s < until - 20; s += 110) {
        twisterAt(tw, s, spotAt);
        if (!isOnScreen(camera, spotAt.x, spotAt.y, 20)) continue;
        ctx.beginPath();
        ctx.moveTo(spotAt.x - tw.dx * 8 - tw.dy * 9, spotAt.y - tw.dy * 8 + tw.dx * 9);
        ctx.lineTo(spotAt.x + tw.dx * 3, spotAt.y + tw.dy * 3);
        ctx.lineTo(spotAt.x - tw.dx * 8 + tw.dy * 9, spotAt.y - tw.dy * 8 - tw.dx * 9);
        ctx.stroke();
      }
    }
    for (const tw of list) {
      if (!tw.on || !isOnScreen(camera, tw.x, tw.y - 80, 130)) continue;
      const grow = calm * clamp(tw.s / 90, 0, 1) * clamp((tw.len - tw.s) / 90, 0, 1);
      const r = STEP_TWISTER.r + 7;
      ctx.globalAlpha = 0.5 * grow;
      ctx.fillStyle = '#2a0d12';
      ctx.beginPath();
      ctx.ellipse(tw.x, tw.y, r * 1.5, r * 0.9, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = (0.8 + 0.2 * Math.sin(clock * 14)) * grow;
      ctx.strokeStyle = '#ff3f46';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(tw.x, tw.y, r, r * 0.66, 0, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = grow;
      const k = 0.55 + 0.45 * grow;
      const frame = frames[Math.floor(clock * 15 + tw.ph * 3) % TW_ART.frames];
      ctx.drawImage(frame, tw.x - TW_ART.ox * k, tw.y + 4 - TW_ART.oy * k, TW_ART.w * k, TW_ART.h * k);
      if (Math.random() < 0.34) particles.spawn({ kind: 'spark', x: tw.x + (Math.random() - 0.5) * 40, y: tw.y - Math.random() * 10, vx: tw.dx * 60 + (Math.random() - 0.5) * 120, vy: -30 - Math.random() * 90, life: 0.5, size: 2.4, color: '#d8bd8c', additive: false });
    }
    ctx.restore();
  }
  // 비: 빗줄기 한 장을 깔아 흘리고, 땅에는 튀는 물 고리
  function drawRain() {
    if (rain < 0.02) return;
    ctx.save();
    ctx.strokeStyle = '#d6e6f2';
    ctx.lineWidth = 1.3;
    for (const drop of drops) {
      const r = drop.r * (0.35 + drop.t);
      ctx.globalAlpha = 0.5 * rain * (1 - drop.t);
      ctx.beginPath();
      ctx.ellipse(drop.x, drop.y, r, r * 0.5, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.62 * rain;
    const tile = vqRain();
    const ox = camera.x - ((clock * (228 + 120 * wind)) % VQ_RAIN);
    const oy = camera.y + ((clock * 760) % VQ_RAIN);
    const x0 = Math.floor((camera.x - camera.viewW / 2 - ox) / VQ_RAIN) * VQ_RAIN + ox;
    const y0 = Math.floor((camera.y - camera.viewH / 2 - oy) / VQ_RAIN) * VQ_RAIN + oy;
    for (let y = y0; y < camera.y + camera.viewH / 2; y += VQ_RAIN) for (let x = x0; x < camera.x + camera.viewW / 2; x += VQ_RAIN) ctx.drawImage(tile, x, y, VQ_RAIN, VQ_RAIN);
    ctx.restore();
  }

  function drawScars() {
    for (const scar of scars) {
      const k = 1 - scar.t / 1.8;
      eaGlow(ctx, '#b9a2ff', scar.x, scar.y, scar.r * (0.9 + 0.2 * k), 0.4 * k);
    }
  }
  // 보스가 지나간 길의 불: 아픈 자리라 바닥에 빨간 테를 두른다
  function drawFires(state) {
    const fires = state.fires;
    if (!fires || !fires.length) return;
    const frames = sfFireFrames();
    for (const fire of fires) {
      if (!isOnScreen(camera, fire.x, fire.y, 50)) continue;
      const k = sfFade(state, fire);
      const on = clamp((state.t - fire.at + 0.25) / 0.3, 0, 1);
      ctx.globalAlpha = k * 0.75;
      ctx.strokeStyle = '#ff3f42';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(fire.x, fire.y, fire.r * on, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = k;
      const s = (fire.r / 25) * (0.5 + 0.5 * on);
      ctx.drawImage(frames[Math.floor(clock * 11 + fire.x) % 6], fire.x - 40 * s, fire.y - 62 * s, 80 * s, 84 * s);
    }
    ctx.globalAlpha = 1;
  }
  // 떨어진 별: 통통 떠 있고, 사라지기 전에 깜빡인다
  function drawPieces(state) {
    const pieces = state.stepRun && state.stepRun.pieces;
    if (!pieces || !pieces.length) return;
    const art = sfPieceSprite();
    for (const piece of pieces) {
      if (!isOnScreen(camera, piece.x, piece.y, 40)) continue;
      const left = piece.until - state.t;
      if (left < 2 && Math.floor(clock * 9) % 2) continue;
      const age = state.t - piece.at;
      const pop = Math.min(1, age / 0.18);
      const y = piece.y - 13 - Math.abs(Math.sin(clock * 3.2 + piece.x)) * 6;
      ctx.fillStyle = 'rgba(8,6,24,0.45)';
      ctx.beginPath();
      ctx.ellipse(piece.x, piece.y + 2, 11, 4, 0, 0, TAU);
      ctx.fill();
      eaGlow(ctx, '#ffd86a', piece.x, y, 40, 0.42 + 0.14 * Math.sin(clock * 5));
      const s = 40 * pop;
      ctx.drawImage(art, piece.x - s / 2, y - s / 2, s, s);
    }
  }
  function drawStars(state) {
    for (const hazard of state.hazards) {
      if (!SF_STARS[hazard.kind] || hazard.resolved) continue;
      const star = sfStar(state, hazard);
      if (!star || !isOnScreen(camera, star.x, star.y, 160)) continue;
      const dx = 230;
      const dy = -560;
      const size = SF_STARS[hazard.kind];
      const tail = (150 * easeOutCubic(star.k) + 40) * size;
      // 보랏빛 별똥별: 테 두른 꼬리 한 장 + 도는 별(전에는 흰빛 선 세 겹이라 흰 막대로 보였다)
      vxDrawBolt(ctx, star.x, star.y, -dx, -dy, 13 * size, '#b48cff', 0.9 + tail / 130);
      eaGlow(ctx, '#c9b4ff', star.x, star.y, 34 * size, 0.5);
      sfStarShape(star.x, star.y, 13 * size, clock * 7);
    }
  }
  function sfStarShape(x, y, r, a) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#fff4c8';
    ctx.strokeStyle = '#2f1c5a';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const q = (i / 10) * TAU - Math.PI / 2;
      const rr = i % 2 ? r * 0.45 : r;
      ctx.lineTo(Math.cos(q) * rr, Math.sin(q) * rr);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }

  function drawWind(state) {
    if (wind > 0.03) {
      const w = camera.viewW * 1.25;
      const h = camera.viewH * 1.25;
      const nx = -dirY;
      const ny = dirX;
      ctx.save();
      ctx.lineCap = 'round';
      // 바람결: 두 묶음으로 나눠 한 번에 긋는다
      for (let group = 0; group < 2; group++) {
        ctx.globalAlpha = (group ? 0.5 : 0.3) * wind;
        ctx.strokeStyle = state.voyage ? (group ? '#eefbff' : '#a9d8ec') : group ? '#e4fff2' : '#a5ecc8';
        ctx.lineWidth = group ? 1.7 : 2.8;
        ctx.beginPath();
        const count = Math.round(streaks.length * (0.35 + 0.65 * wind));
        for (let i = group; i < count; i += 2) {
          const s = streaks[i];
          const x = camera.x + s.u * w;
          const y = camera.y + s.v * h;
          const len = s.len * (0.45 + 0.75 * wind);
          const bend = Math.sin(clock * 4 + s.wave) * 9;
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + dirX * len * 0.5 + nx * bend, y + dirY * len * 0.5 + ny * bend, x + dirX * len, y + dirY * len);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = Math.min(1, 0.35 + wind * 0.75);
      // 바다에서는 나뭇잎 대신 물마루에서 뜯긴 물방울이 길게 날린다
      if (state.voyage) {
        ctx.strokeStyle = '#f2fdff';
        for (let group = 0; group < 2; group++) {
          ctx.lineWidth = group ? 3.4 : 2;
          ctx.beginPath();
          leaves.forEach((f, i) => {
            if ((i % 3 === 0) !== Boolean(group)) return;
            const x = camera.x + f.u * w;
            const y = camera.y + f.v * h;
            const len = group ? 3 : f.size * (1 + 2.4 * wind);
            ctx.moveTo(x, y);
            ctx.lineTo(x + dirX * len, y + dirY * len + 0.1);
          });
          ctx.stroke();
        }
      } else for (const f of leaves) {
        ctx.save();
        ctx.translate(camera.x + f.u * w, camera.y + f.v * h);
        ctx.rotate(f.spin);
        ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(f.spin * 1.7)));
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.moveTo(-f.size, 0);
        ctx.quadraticCurveTo(0, -f.size * 0.8, f.size, 0);
        ctx.quadraticCurveTo(0, f.size * 0.8, -f.size, 0);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    // 예고: 주인공 곁에서 바람이 갈 쪽으로 갈매기 무늬 셋이 차례로 밀려 나간다
    if (warnT > 0 && state.phase === 'playing') {
      const k = 1 - warnT / warnMax;
      const p = state.player;
      const a = Math.atan2(dirY, dirX);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < 3; i++) {
        const q = clamp(k * 2.4 - i * 0.3, 0, 1);
        const wave = 0.5 + 0.5 * Math.sin((k * 3 - i * 0.16) * TAU);
        const d = 58 + i * 25 + wave * 7;
        ctx.globalAlpha = q * clamp(warnT / 0.25, 0, 1) * (0.4 + 0.6 * wave);
        ctx.save();
        ctx.translate(p.x + dirX * d, p.y - 10 + dirY * d);
        ctx.rotate(a);
        for (const [width, color] of [[9, 'rgba(8,24,22,0.75)'], [5, state.voyage ? '#e2f8ff' : '#c8ffe0']]) {
          ctx.lineWidth = width;
          ctx.strokeStyle = color;
          ctx.beginPath();
          ctx.moveTo(-8, -15);
          ctx.lineTo(6, 0);
          ctx.lineTo(-8, 15);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  return { reset, handle, update, tint, beaconK, sight, sway, addLights, drawWorld };
}
