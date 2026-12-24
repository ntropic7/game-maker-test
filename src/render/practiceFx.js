// v0.15 연습 무리 연출(실험 A·B 공통). 렌더러가 레이어 순서대로 부른다(threadFx·grazeFx와 같은 방식).
// v0.14 오너 테스트: "A, B가 각각 뭘 하는지 모르겠다". 판 1.2초에 나오는 연습 무리 둘레에 "따라 할 모양"을 그려 보이고, 해내면 크게 칭찬한다.
// - A(thread) 'show': 점선 원 + 원을 따라 도는 빛 혜성. 혜성은 피오 쪽에서 출발해 빛실 꼬리를 남기며 한 바퀴 돌고,
//   출발점에 닿으면 고리가 금빛으로 번쩍인다("한 바퀴 돌아 닫으면 터진다"). 원 아래에 "빙 둘러 감싸요".
// - B(graze) 'show': 입구→출구 점선 화살표 + 통로를 달려가는 불씨. 불씨가 나방 곁을 지날 때 불똥이 튄다("스치면 불씨가 붙는다").
//   통로 아래에 "사이로 스쳐 지나가요". 'ready'(시간 ×0.5)의 엄지 떼기 그림은 grazeFx가 liftHint와 같은 그림으로 그린다(글자 없음).
// - 조는 나방: 감은 눈·느린 날갯짓·흐린 몸·"z" 숨결은 renderer(drawEnemy·drawEyes·drawStunMarks)가 enemy.practice를 보고 그린다.
// - practiceDone: 그 자리에 큰 글자("올가미!"/"펑!") + 금빛 섬광 + 별 불꽃(약 1.2초). practiceMissed: 안내만 조용히 사라진다(축하 없음).
// 성능: 매 프레임 그라디언트를 만들지 않는다(미리 구운 빛 스프라이트 + 짧은 경로). state.practice가 없으면 아무것도 그리지 않는다.
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { glowSprite } from './particles.js';
import { starSprite } from './golden.js';
import { addFlash, addTrauma } from './camera.js';

const PF_FONT = 'Afterlight, "Noto Sans KR", system-ui, sans-serif';
const PF_WORD = { thread: '성공', graze: '성공' };
const PF_LABEL = { thread: '원 그리기', graze: '사이로 지나가기' };
const PF_LAP = 1.5; // A 혜성이 원을 한 바퀴 도는 시간(초)
const PF_LAP_HOLD = 0.34; // 한 바퀴를 채운 뒤 고리가 금빛으로 남는 시간
const PF_LAP_GAP = 0.45; // 다음 바퀴까지 쉼
const PF_RUN = 1.1; // B 불씨가 입구에서 출구까지 가는 시간
const PF_RUN_GAP = 0.6;

// 굵은 글꼴 문자열은 크기(0.5 단위)별로 한 번만 만든다(매 프레임 문자열을 새로 만들지 않게).
const pfFontCache = new Map();
export function pfFont(size) {
  const key = Math.round(size * 2);
  let font = pfFontCache.get(key);
  if (!font) {
    font = `800 ${key / 2}px ${PF_FONT}`;
    pfFontCache.set(key, font);
  }
  return font;
}

// 글자 그림 캐시: 글자 윤곽을 따라 긋는 strokeText는 매 프레임 그리면 비싸다(특히 모바일). 한 번 크게 구워 drawImage로 줄여 그린다.
// 글꼴(Afterlight)이 아직 안 불러졌으면 대체 글꼴로 구워 두지 않게 굽지 않고, 그때만 직접 그린다.
const PF_SPRITE_PX = 72; // 구울 때 글자 크기(픽셀). 화면에서는 이보다 작게 줄여 그린다(큰 칭찬 글자도 폰에서 약 70픽셀).
const pfTextCache = new Map();
let pfFontReady = false;
function pfFontLoaded() {
  if (pfFontReady) return true;
  try {
    pfFontReady = !document.fonts || document.fonts.check(`800 20px ${PF_FONT}`, '가');
  } catch {
    pfFontReady = true;
  }
  return pfFontReady;
}

// 글자 하나를 굽는다. 돌려주는 w·h·tw는 글자 크기 1에 대한 비율이다. highlight가 있으면 위쪽 절반을 그 색으로 덧칠한다(볼록한 금빛 글자).
export function pfTextSprite(text, fill, stroke = 'rgba(14,10,24,0.88)', strokeRatio = 0.27, highlight = null) {
  const key = `${text}|${fill}|${stroke}|${strokeRatio}|${highlight || ''}`;
  let sprite = pfTextCache.get(key);
  if (sprite) return sprite;
  if (!pfFontLoaded()) return null;
  const F = PF_SPRITE_PX;
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d');
  c.font = `800 ${F}px ${PF_FONT}`;
  const tw = c.measureText(text).width;
  const pad = Math.ceil(F * strokeRatio * 0.6 + 4);
  canvas.width = Math.ceil(tw + pad * 2);
  canvas.height = Math.ceil(F * 1.3 + pad * 2);
  c.font = `800 ${F}px ${PF_FONT}`; // 크기를 바꾸면 그리기 상태가 초기화된다
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  if (strokeRatio > 0) {
    c.lineWidth = F * strokeRatio;
    c.strokeStyle = stroke;
    c.strokeText(text, cx, cy);
  }
  c.fillStyle = fill;
  c.fillText(text, cx, cy);
  if (highlight) {
    c.save();
    c.beginPath();
    c.rect(0, 0, canvas.width, cy - F * 0.04);
    c.clip();
    c.fillStyle = highlight;
    c.fillText(text, cx, cy);
    c.restore();
  }
  sprite = { canvas, w: canvas.width / F, h: canvas.height / F, tw: tw / F };
  pfTextCache.set(key, sprite);
  return sprite;
}

// 글자 폭(월드 단위): 화면 가장자리 당기기에 쓴다.
export function pfTextWidth(ctx, text, size) {
  const sprite = pfTextSprite(text, '#fff4dc');
  if (sprite) return sprite.tw * size;
  ctx.font = pfFont(size);
  return ctx.measureText(text).width;
}

// 월드 좌표 글자: 굵은 글씨 + 어두운 테두리(입자 글자와 같은 문법). 밝은 연출 위에서도 읽힌다.
export function pfLabel(ctx, text, x, y, size, alpha, fill = '#fff4dc') {
  if (alpha <= 0.01) return;
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = alpha > 1 ? 1 : alpha;
  const sprite = pfTextSprite(text, fill);
  if (sprite) {
    const w = sprite.w * size;
    const h = sprite.h * size;
    ctx.drawImage(sprite.canvas, x - w / 2, y - h / 2, w, h);
  } else {
    ctx.font = pfFont(size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, size * 0.27);
    ctx.strokeStyle = 'rgba(14,10,24,0.88)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
  }
  ctx.globalAlpha = 1;
}

// 가는 방향을 가리키는 화살촉(오목한 꼬리). (dx, dy)는 단위 방향, s는 배율. 어두운 테두리로 밝은 곳에서도 보인다.
export function pfArrowHead(ctx, x, y, dx, dy, s, alpha, fill = '#f4fff9') {
  if (alpha <= 0.01) return;
  const nx = -dy;
  const ny = dx;
  const len = 14 * s;
  const half = 8.5 * s;
  const tipX = x + dx * len * 0.55;
  const tipY = y + dy * len * 0.55;
  const backX = x - dx * len * 0.45;
  const backY = y - dy * len * 0.45;
  const notchX = x - dx * len * 0.12;
  const notchY = y - dy * len * 0.12;
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = alpha > 1 ? 1 : alpha;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(backX + nx * half, backY + ny * half);
  ctx.lineTo(notchX, notchY);
  ctx.lineTo(backX - nx * half, backY - ny * half);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.2 * s;
  ctx.strokeStyle = 'rgba(14,10,24,0.82)';
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.globalAlpha = 1;
}

export function createPracticeFx({ ctx, camera, particles }) {
  let clock = 0;
  let kind = null; // 'thread' | 'graze'
  let showK = 0; // 안내 모양(점선 원·화살표)이 보이는 정도(0~1)
  let labelK = 0; // 안내 글자가 보이는 정도('show'에서만)
  const geo = { x: 0, y: 0, r: 64, ax: 0, ay: 0, bx: 0, by: 0, startedAt: -1, lx: 0, ly: 0, ly2: 0 }; // lx, ly(ly2): 안내 글자 자리
  let lapT = -0.35; // A 혜성 위상(초). 음수면 출발 전
  let lapA0 = 0; // 이번 바퀴 출발 각도(피오 쪽)
  let runT = -0.3; // B 불씨 위상(초)
  let runS = -1; // 직전 프레임 불씨 자리(입구에서 거리)
  let readySeen = false; // B: 한 번 'ready'까지 갔나(뗀 뒤 나방이 다 쓰러지기 전 잠깐 'show'로 돌아가도 안내를 다시 띄우지 않는다)
  let showAgainT = 0; // 'ready' 뒤 'show'로 돌아온 채 지난 시간(실제 초). 1.5초가 지나면(못 맞혔으면) 안내를 다시 띄운다.
  let pioNear = 0; // 피오가 안내 글자에 겹친 정도(겹치면 글자를 옅게)
  const words = []; // 큰 글자 {text, sub, x, y, t, dur, size}
  const lights = []; // 짧은 빛 {x, y, r, t, max}

  // 쓰는 빛 스프라이트를 미리 구워 첫 사용 프레임의 끊김을 막는다.
  for (const color of ['#e8fff8', '#9ff0dc', '#ffd45a', '#fff0b0', '#ffb030', '#ffe3a0', '#ffe08a']) glowSprite(color);
  for (let i = 0; i < 6; i++) starSprite('gold', i);

  function reset() {
    kind = null;
    showK = 0;
    labelK = 0;
    geo.startedAt = -1;
    lapT = -0.35;
    runT = -0.3;
    runS = -1;
    readySeen = false;
    showAgainT = 0;
    pioNear = 0;
    words.length = 0;
    lights.length = 0;
  }

  // 연습 모양을 익힌다(사건을 놓쳐도 state.practice에서 다시 읽는다).
  function begin(src, state) {
    kind = src.kind;
    geo.x = src.x;
    geo.y = src.y;
    geo.r = src.r || 64;
    geo.ax = src.ax || 0;
    geo.ay = src.ay || 0;
    geo.bx = src.bx || 0;
    geo.by = src.by || 0;
    geo.startedAt = src.startedAt ?? (state ? state.t : 0);
    lapT = -0.35;
    runT = -0.3;
    runS = -1;
    readySeen = false;
    showAgainT = 0;
    const pl = state && state.player;
    if (pl) lapA0 = Math.atan2(pl.y - geo.y, pl.x - geo.x);
    // 안내 글자 자리: 모양 아래. 시작할 때 피오가 그 자리와 겹치면(피오가 모양 바로 아래에 있으면) 모양 위로 올린다.
    // 판 도중 피오가 움직여도 글자가 이리저리 뛰지 않게 한 번만 정한다.
    let below;
    let above;
    if (kind === 'thread') {
      below = geo.y + geo.r + 28;
      above = geo.y - geo.r - 26;
    } else {
      const L = Math.hypot(geo.bx - geo.ax, geo.by - geo.ay) || 1;
      const ux = Math.abs((geo.bx - geo.ax) / L);
      const uy = Math.abs((geo.by - geo.ay) / L);
      // 두 줄 나방(축 양옆 28, 축 따라 ±45)과 입구·출구를 모두 넣는 상자
      below = Math.max(geo.ay, geo.by, geo.y + ux * 30 + uy * 45) + 30;
      above = Math.min(geo.ay, geo.by, geo.y - ux * 30 - uy * 45) - 58;
    }
    geo.lx = geo.x;
    geo.ly = below;
    geo.ly2 = above; // 첫 자리가 화면 위·아래 UI 자리에 걸리면 쓰는 반대편 자리
    if (pl) {
      const halfW = (kind === 'thread' ? 150 : 190) / 2 + 24;
      if (Math.abs(pl.x - geo.x) < halfW && Math.abs(below - (pl.y - 26)) < 52) {
        geo.ly = above;
        geo.ly2 = below;
      }
    }
  }

  // ── 사건 → 연출 ──
  function handle(event, state) {
    const p = particles;
    switch (event.type) {
      case 'practiceStart': {
        begin({ ...event, startedAt: state ? state.t : 0 }, state);
        // 안내·칭찬 글자 그림을 미리 굽는다(첫 프레임 끊김 방지. 이때는 글꼴이 이미 불러져 있다).
        pfTextSprite(PF_LABEL[event.kind] || '', '#fff4dc');
        pfTextSprite(PF_WORD[event.kind] || '', '#ffbf2e', 'rgba(30,14,6,0.92)', 0.28, '#fff0b0');
        // 연습 무리가 나타나는 순간: 가운데에서 부드러운 빛 고리가 한 번 퍼진다(시선을 그쪽으로)
        const color = event.kind === 'graze' ? '#ffd27a' : '#9ff0dc';
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 12, size: 10, endSize: (event.r || 70) + 24, life: 0.6, color, width: 3 });
        p.spawn({ kind: 'glow', x: event.x, y: event.y - 16, size: 50, life: 0.45, color: '#fff0b0', alpha: 0.6 });
        return true;
      }
      case 'practiceReady':
        // B: 불씨가 준비됐다(엄지 떼기 그림은 grazeFx). 피오 둘레로 따뜻한 고리가 한 번 퍼진다.
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 24, size: 16, endSize: 74, life: 0.45, color: '#ffe3a0', width: 3 });
        return true;
      case 'practiceDone':
        celebrate(event);
        return true;
      case 'practiceMissed':
        return true; // 축하 없이 안내만 사라진다(update가 옅게 지운다)
      default:
        return false;
    }
  }

  function celebrate(event) {
    const p = particles;
    const x = event.x;
    const y = event.y - 18;
    const word = PF_WORD[event.kind] || '성공';
    words.push({ text: word, sub: event.kills > 1 ? `×${event.kills}` : '', x, y: y - 8, t: 0, dur: 1.25, size: event.kind === 'graze' ? 54 : 46 });
    p.spawn({ kind: 'ring', x, y, size: 12, endSize: 124, life: 0.55, color: '#ffd45a', width: 7 });
    p.spawn({ kind: 'ring', x, y, size: 8, endSize: 86, life: 0.42, color: '#fff3c4', width: 3, delay: 0.07 });
    p.spawn({ kind: 'glow', x, y, size: 100, life: 0.36, color: '#fff0b0', alpha: 0.85 });
    p.burst(x, y, 26, { kind: 'spark', color: '#ffd45a', speed: 440, life: 0.45, size: 2.8 });
    p.burst(x, y, 10, { kind: 'glow', color: '#ffe08a', speed: 120, life: 0.9, size: 5, gravity: -70, drag: 1.6 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + Math.random() * 0.4;
      const sp = 170 + Math.random() * 130;
      p.spawn({ kind: 'image', image: starSprite('gold', i % 6), x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, size: 9 + Math.random() * 5, endSize: 1, life: 0.7 + Math.random() * 0.3, drag: 2.4 });
    }
    lights.push({ x, y, r: 220, t: 0, max: 0.7 });
    addFlash(camera, 0.24, '#ffe9a8');
    addTrauma(camera, 0.32);
  }

  // ── 갱신 ──
  function update(dt, state, busy = 0) {
    clock += dt;
    for (let i = words.length - 1; i >= 0; i--) {
      words[i].t += dt;
      if (words[i].t > words[i].dur) words.splice(i, 1);
    }
    for (let i = lights.length - 1; i >= 0; i--) {
      lights[i].t += dt;
      if (lights[i].t > lights[i].max) lights.splice(i, 1);
    }
    const pr = state && state.practice;
    let want = 0;
    let wantLabel = 0;
    let ending = false;
    if (pr) {
      if (pr.kind !== kind || pr.startedAt !== geo.startedAt) begin(pr, state);
      if (pr.phase === 'ready') {
        readySeen = true;
        showAgainT = 0;
        want = 0.3; // B: 엄지 떼기 그림이 주인공이다. 화살표는 옅게, 글자는 끈다.
      } else if (pr.phase === 'show') {
        // 뗀 직후(나방이 쓰러지는 중)에는 다시 띄우지 않는다. 1.5초가 지나도 'show'면 못 맞힌 것이니 다시 보여 준다.
        if (readySeen) showAgainT += dt;
        if (!readySeen || showAgainT > 1.5) {
          want = 1;
          wantLabel = 1;
        }
      } else {
        ending = true; // done·missed: 글자는 빨리, 모양은 천천히 사라진다
      }
    }
    // 피오가 안내 글자 자리에 들어서면 글자를 옅게(피오를 가리지 않게)
    if (pr && state.player) {
      const dx = Math.abs(state.player.x - geo.lx);
      const dy = Math.abs(state.player.y - 26 - geo.ly);
      const hit = dx < (kind === 'graze' ? 105 : 85) && dy < 40 ? 1 : 0;
      pioNear += (hit - pioNear) * Math.min(1, dt * 8);
    }
    showK += (want - showK) * Math.min(1, dt * (want > showK ? 6 : 2.6));
    labelK += (wantLabel - labelK) * Math.min(1, dt * (wantLabel > labelK ? 6 : ending ? 9 : 3.2));
    if (showK < 0.004 && !want) showK = 0;
    if (labelK < 0.004 && !wantLabel) labelK = 0;
    if (!pr || showK <= 0) return;
    if (kind === 'thread') {
      const cycle = PF_LAP + PF_LAP_HOLD + PF_LAP_GAP;
      const before = lapT;
      lapT += dt;
      if (before < PF_LAP && lapT >= PF_LAP && showK > 0.5) {
        // 혜성이 한 바퀴를 채웠다: 이음매에서 금빛 고리와 불똥(닫히면 터진다는 예고)
        const sx = geo.x + Math.cos(lapA0) * geo.r;
        const sy = geo.y + Math.sin(lapA0) * geo.r;
        particles.spawn({ kind: 'ring', x: sx, y: sy, size: 4, endSize: 26, life: 0.3, color: '#ffd45a', width: 3 });
        particles.burst(sx, sy, busy > 0.5 ? 3 : 6, { kind: 'spark', color: '#ffe08a', speed: 190, life: 0.28, size: 2.2 });
      }
      if (lapT >= cycle) {
        lapT -= cycle;
        if (state.player) lapA0 = Math.atan2(state.player.y - geo.y, state.player.x - geo.x);
      }
      return;
    }
    // B: 불씨가 통로 한가운데를 달린다. 나방 곁을 지나는 순간 그 나방 안쪽에서 불똥이 튄다.
    let ux = geo.bx - geo.ax;
    let uy = geo.by - geo.ay;
    const full = Math.hypot(ux, uy) || 1;
    ux /= full;
    uy /= full;
    // 그림과 같은 길이(가운데에서 85까지)를 달린다(drawCorridorGuide)
    const L = Math.min(full, (geo.x - geo.ax) * ux + (geo.y - geo.ay) * uy + 85);
    runT += dt;
    const s = clamp(runT / PF_RUN, 0, 1) * L;
    if (runT > 0 && runS >= 0 && s > runS && showK > 0.5 && pr.phase === 'show') {
      for (const enemy of state.enemies) {
        if (!enemy.practice || enemy.dead) continue;
        const along = (enemy.x - geo.ax) * ux + (enemy.y - geo.ay) * uy;
        if (along <= runS || along > s) continue;
        const side = (enemy.x - geo.ax) * -uy + (enemy.y - geo.ay) * ux >= 0 ? 1 : -1;
        const sx = enemy.x + uy * side * 9;
        const sy = enemy.y - ux * side * 9 - 14;
        particles.burst(sx, sy, 4, { kind: 'spark', color: '#ffb030', speed: 150, life: 0.24, size: 2 });
        particles.spawn({ kind: 'glow', x: sx, y: sy, size: 11, life: 0.2, color: '#ffe3a0' });
      }
    }
    runS = runT >= 0 ? s : -1;
    if (runT >= PF_RUN + PF_RUN_GAP) {
      runT = 0;
      runS = 0;
    }
  }

  // ── 조명: 연습 무리 자리를 살짝 밝혀 "저기가 목표"가 어둠 속에서도 보이게 ──
  function addLights(lighting) {
    if (showK > 0.01 && kind) {
      if (kind === 'thread') lighting.add(geo.x, geo.y - 12, geo.r + 50, 0.5 * showK);
      else lighting.add(geo.x, geo.y - 12, 120, 0.5 * showK);
    }
    for (const light of lights) {
      const k = 1 - light.t / light.max;
      lighting.add(light.x, light.y, light.r, k, '#ffd45a', 0.3 * k);
    }
  }

  // ── 조명 위(월드): 따라 할 모양 ──
  function drawWorld(state) {
    if (showK <= 0.01 || !kind) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (kind === 'thread') drawRingGuide(state);
    else drawCorridorGuide();
    ctx.restore();
  }

  // A: 점선 원 + 피오 쪽에서 출발해 빛실 꼬리를 남기며 한 바퀴 도는 혜성
  function drawRingGuide(state) {
    const { x, y, r } = geo;
    const a = showK;
    // 플레이어가 원에 붙어 고리를 그리는 중이면(미리 보기, 또는 피오가 원 가까이) 혜성은 옅게: 진짜 고리가 주인공이다.
    const pl = state.player;
    const engaged = (state.thread && state.thread.preview) || (pl && Math.hypot(pl.x - x, pl.y - y) < r + 36);
    const demo = engaged ? 0.42 : 1;
    ctx.fillStyle = `rgba(159,240,220,${0.05 * a})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.setLineDash([0.1, 12]);
    ctx.lineDashOffset = -clock * 10;
    ctx.lineWidth = 4.6;
    ctx.strokeStyle = `rgba(236,255,248,${(0.62 + 0.18 * Math.sin(clock * 4)) * a})`;
    ctx.stroke();
    ctx.setLineDash([]);
    if (lapT <= 0) return;
    const u = clamp(lapT / PF_LAP, 0, 1);
    const head = lapA0 + u * TAU;
    let fade = 1;
    let gold = 0;
    if (lapT > PF_LAP) {
      const hold = (lapT - PF_LAP) / PF_LAP_HOLD;
      const gone = clamp((lapT - PF_LAP - PF_LAP_HOLD) / PF_LAP_GAP, 0, 1);
      gold = hold <= 1 ? 1 - hold * 0.4 : 0.6 * (1 - gone);
      fade = 1 - gone;
    }
    const k = a * fade * demo;
    if (k > 0.01) {
      // 혜성이 지나간 자리: 진짜 빛실(민트 실선)과 헷갈리지 않게 크림색 잔점으로 남긴다. 한 바퀴를 채우면 금빛 실선으로 닫힌다.
      ctx.beginPath();
      ctx.arc(x, y, r, lapA0, head);
      if (gold > 0) {
        ctx.strokeStyle = `rgba(255,190,70,${0.42 * k})`;
        ctx.lineWidth = 11;
        ctx.stroke();
        ctx.strokeStyle = `rgba(255,236,170,${0.95 * k})`;
        ctx.lineWidth = 3.6;
        ctx.stroke();
      } else {
        ctx.setLineDash([2.5, 6.5]);
        ctx.lineDashOffset = 0;
        ctx.strokeStyle = `rgba(255,250,226,${0.85 * k})`;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    if (u < 1) {
      // 혜성 머리 + 화살촉(가는 방향)
      const hx = x + Math.cos(head) * r;
      const hy = y + Math.sin(head) * r;
      const hs = 16;
      ctx.globalAlpha = a * demo;
      ctx.drawImage(glowSprite('#e8fff8'), hx - hs, hy - hs, hs * 2, hs * 2);
      pfArrowHead(ctx, hx, hy, -Math.sin(head), Math.cos(head), 1.05, a * demo);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1;
    } else if (gold > 0) {
      // 닫힌 이음매: 출발점이 금빛으로 맥박친다
      const sx = x + Math.cos(lapA0) * r;
      const sy = y + Math.sin(lapA0) * r;
      const s = 16 + 12 * gold;
      ctx.globalAlpha = a * gold * demo;
      ctx.drawImage(glowSprite('#ffd45a'), sx - s, sy - s, s * 2, s * 2);
      ctx.globalAlpha = 1;
    }
  }

  // B: 입구 → 출구 점선 화살표(흐른다) + 통로를 달려가는 불씨(지나간 자리가 심지처럼 달아오른다)
  // 나방·피오 그림은 발 위로 서 있으므로, 화살표를 몸 높이(발 위 16)에 그려야 "두 줄 사이"로 보인다(발 높이면 아래 줄 몸을 지난다).
  // 화살촉은 마지막 나방 두 마리를 지나 조금 더(가운데에서 85) 간 자리에 둔다: 실제 출구(110)는 화면 밖으로 잘리기 쉽다.
  function drawCorridorGuide() {
    const ax = geo.ax;
    const ay = geo.ay - 16;
    let ux = geo.bx - geo.ax;
    let uy = geo.by - geo.ay;
    const full = Math.hypot(ux, uy) || 1;
    ux /= full;
    uy /= full;
    const reach = Math.min(full, (geo.x - geo.ax) * ux + (geo.y - geo.ay) * uy + 85);
    const bx = ax + ux * reach;
    const by = ay + uy * reach;
    const L = reach;
    const a = showK;
    // 지나갈 길의 옅은 띠
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.strokeStyle = `rgba(255,170,80,${0.08 * a})`;
    ctx.lineWidth = 30;
    ctx.stroke();
    // 흐르는 점선 화살대(화살촉 앞에서 멈춘다)
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx - ux * 12, by - uy * 12);
    ctx.setLineDash([11, 9]);
    ctx.lineDashOffset = -clock * 34;
    ctx.strokeStyle = `rgba(255,150,40,${0.34 * a})`;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,238,196,${0.92 * a})`;
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.setLineDash([]);
    // 입구 표시(여기서 출발)
    const beat = 0.5 + 0.5 * Math.sin(clock * 5);
    ctx.strokeStyle = `rgba(255,238,196,${0.6 * a})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(ax, ay, 8 + beat * 3, 0, TAU);
    ctx.stroke();
    // 달려가는 불씨
    if (runT >= 0 && runT <= PF_RUN + 0.25) {
      const s = clamp(runT / PF_RUN, 0, 1) * L;
      const tail = Math.max(0, s - 74);
      const fade = (runT > PF_RUN ? 1 - (runT - PF_RUN) / 0.25 : 1) * a;
      ctx.beginPath();
      ctx.moveTo(ax + ux * tail, ay + uy * tail);
      ctx.lineTo(ax + ux * s, ay + uy * s);
      ctx.strokeStyle = `rgba(255,110,40,${0.45 * fade})`;
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,232,170,${0.9 * fade})`;
      ctx.lineWidth = 2;
      ctx.stroke();
      const hx = ax + ux * s;
      const hy = ay + uy * s;
      ctx.globalAlpha = fade;
      ctx.drawImage(glowSprite('#ffb030'), hx - 15, hy - 15, 30, 30);
      ctx.drawImage(glowSprite('#fff0b0'), hx - 6, hy - 6, 12, 12);
      ctx.globalAlpha = 1;
    }
    // 화살촉(출구)
    pfArrowHead(ctx, bx - ux * 4, by - uy * 4, ux, uy, 1.45, a, '#ffecc0');
    ctx.globalCompositeOperation = 'lighter';
  }

  // ── 맨 위(월드): 안내 글자와 칭찬 글자(입자·적 눈 위에 그려 항상 읽힌다) ──
  function drawTop(state) {
    if (!words.length && labelK <= 0.01) return;
    ctx.save();
    if (labelK > 0.01 && kind && !(state && state.phase === 'cards')) { // 고르기 창 뒤로 글자가 비치지 않게
      const pulse = Math.sin(clock * 4.2);
      const text = PF_LABEL[kind];
      const size = (kind === 'graze' ? 20 : 22) * (1 + 0.035 * pulse);
      const w = pfTextWidth(ctx, text, size);
      const view = camera.viewW / 2 - 10;
      // 글자는 모양 바로 아래(또는 위)에만 둔다. 그 자리가 위쪽 HUD·안내 띠나 아래쪽 HTML 안내·조이스틱 자리에 걸리면 반대편 자리,
      // 둘 다 걸리면(연습 자리가 화면 밖) 그리지 않는다: 화면 가장자리에 모양과 떨어진 글자만 떠 있지 않게.
      const top = camera.y - camera.viewH / 2 + 160;
      const bottom = camera.y + camera.viewH / 2 - 150;
      const ly = geo.ly >= top && geo.ly <= bottom ? geo.ly : geo.ly2 >= top && geo.ly2 <= bottom ? geo.ly2 : null;
      if (ly !== null && Math.abs(geo.lx - camera.x) < camera.viewW / 2 + 40) {
        const lx = clamp(geo.lx, camera.x - view + w / 2, camera.x + view - w / 2);
        pfLabel(ctx, text, lx, ly, size, labelK * (0.86 + 0.14 * pulse) * (1 - 0.7 * pioNear));
      }
    }
    for (const word of words) drawWord(word);
    ctx.restore();
  }

  // 큰 칭찬 글자: 튀어나오듯 커졌다 자리 잡고, 살짝 떠오르며 사라진다. 위쪽 절반은 밝은 금빛(볼록한 느낌).
  function drawWord(word) {
    const t = word.t;
    const pop = t < 0.12 ? lerp(0.35, 1.25, t / 0.12) : t < 0.26 ? lerp(1.25, 1, (t - 0.12) / 0.14) : 1;
    const rise = easeOutCubic(clamp(t / word.dur, 0, 1)) * 26;
    const fade = t > word.dur - 0.35 ? clamp((word.dur - t) / 0.35, 0, 1) : 1;
    const size = word.size * pop;
    const view = camera.viewW / 2 - 26; // 화면 가장자리에서 잘리지 않게(느낌표·×N까지)
    const sprite = pfTextSprite(word.text, '#ffbf2e', 'rgba(30,14,6,0.92)', 0.28, '#fff0b0');
    const w = sprite ? sprite.tw * size : pfTextWidth(ctx, word.text, size);
    const x = clamp(word.x, camera.x - view + w / 2, camera.x + view - w / 2);
    const y = word.y - rise;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.7 * fade;
    const gw = w * 0.9 + 30;
    const gh = size * 1.2;
    ctx.drawImage(glowSprite('#ffd45a'), x - gw, y - gh, gw * 2, gh * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = fade;
    if (sprite) {
      const sw = sprite.w * size;
      const sh = sprite.h * size;
      ctx.drawImage(sprite.canvas, x - sw / 2, y - sh / 2, sw, sh);
    } else pfLabel(ctx, word.text, x, y, size, fade, '#ffbf2e');
    if (word.sub) pfLabel(ctx, word.sub, x, y + size * 0.82, size * 0.44, fade, '#fff4dc');
    ctx.globalAlpha = 1;
  }

  return { reset, handle, update, addLights, drawWorld, drawTop };
}
