// v0.21 전설 무기 3종(아트): 은하수(피오) · 달무리(다올) · 불꽃 요새(도담). 설계: docs/design/afterlight-v021-growth.md §4·§8·§10.2.
// "화면을 바꾸는 한 방"이 목표다. 다만 적·탄·예고가 늘 먼저 읽혀야 한다: v0.29부터 빛을 겹쳐 더하는 대신 테를 두른 그림으로 그리되
//   별 강은 사이사이가 비치고, 달빛 띠는 하나만, 몸통을 덮는 불투명 그림은 요새 성채뿐이다. 그리는 순서는 조명 위 · 탄과 적 눈 · 예고 아래(renderer drawWorld/drawFx).
// 읽는 상태(core-w): state.legend = {
//   milkyway: { angle, arms, len, width, level } | null,                         // 피오를 축으로 도는 별 강(갈래 = arms)
//   moonHalo: [{ x, y, r, phase 'pull'|'slam', t(흐른 초), tMax }],               // 원 위에 뜬 달무리 → 끌어모음 → 내리침
//   fireTower: [{ x, y, t, life, level, shells: [{ x, y, tx, ty, t, tMax }] }] } // 큰 요새 하나와 날아가는 불꽃 탄
//   없으면(옛 판·다른 캐릭터) 아무것도 그리지 않는다. 사건 이름이 정해지지 않아 연출(착지·내리침·터짐)은 상태 변화로 잡는다.
// 인터페이스(renderer.js가 부른다): reset · prewarm · handle(event, state) · update(dt, state, busy) · addLights(lighting, state)
//   · collect(pushDraw, state)(요새 깊이 정렬) · drawItem(item, state) · drawUnder(state)(땅: 달무리 바닥 빛)
//   · drawWorld(state)(조명 위: 은하수·달무리·요새 불꽃) · drawShots(state)(불꽃 탄) · drawFx(state)(내리침·터짐) · killCauses
// 성능: 은하수는 구운 띠 한 장을 갈래마다 두 번(본 띠 + 잔광) 늘려 그리고 별 7개씩. 달무리는 선 몇 개와 구운 달 한 장.
//   요새는 구운 성채 한 장 + 불꽃 스프라이트 몇 장. 터짐·내리침은 고정 슬롯 풀(할당 없음).
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { glowSprite } from './particles.js';
import { addTrauma, addFlash, isOnScreen } from './camera.js';
import { starSprite } from './golden.js';
import { rxFlameSprite, rxPutFlame } from './rosterFx.js';
import { penFigure, penPart, penBlob, penLimb, penOnly, penDot, penLine, penShadow, penGlow } from './pen.js';
import { vxBand, vxBlast, vxBoom, vxBoomFrames, vxBolt, vxDrawBolt, vxSwoosh } from './vfxArt.js';

const LG_PX = 3;
const LG_MW_STARS = 6; // 갈래마다 흐르는 별 수
const LG_HALO_H = 96; // 달이 떠 있는 높이(당길 때)
const LG_TOWER_TOP = 68; // 요새 화로 높이(발밑 위)
const LG_TOWER_RISE = 0.45; // 세울 때 땅에서 솟아오르는 시간
const LG_BUILD_RIM = '#ffb45a';
const LG_MW_LIGHTS = [0.42, 0.86]; // 은하수 갈래마다 땅을 밝히는 자리(길이 비율, 구멍 둘이면 띠 아래 땅이 충분히 보인다)
const LG_RIVER = '#7f8cff'; // 은하수 자국
const LG_MOONLIGHT = '#b9c8ff'; // 달빛 띠 · 터짐
const LG_SLAM_FALL = 0.1; // 달이 떨어지는 시간(초)
const LG_DASH = [5, 5];
const LG_NO_DASH = [];

function lgCanvas(w, h, px) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * px);
  canvas.height = Math.ceil(h * px);
  const g = canvas.getContext('2d');
  g.scale(px, px);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  return { canvas, g };
}
function lgHash(a, b) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// ── 은하수 갈래(270×60, 가로 = 피오 → 끝): 물길 세 갈래가 꼬이는 별 강 ──
// v0.29: 번진 빛 띠에 흰 심이 서서 레이저로 읽혔다. 남보라 바닥에 먹선 테를 두르고, 밝은 물길은 가늘게 갈라 사이로 적이 비친다.
const LG_BAND_W = 270;
const LG_BAND_H = 60;
let lgBandCache = null;
function lgBandSprite() {
  if (lgBandCache) return lgBandCache;
  const { canvas, g } = lgCanvas(LG_BAND_W, LG_BAND_H, 1.6);
  const cy = LG_BAND_H / 2;
  // 물길 하나: 피오 쪽은 뾰족, 가운데가 가장 굵고, 끝에서 다시 모인다
  const stream = (x0, x1, off, w, wave, phase, grow = 0) => {
    const n = 28;
    const edge = side => {
      const list = [];
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const swell = Math.sin(Math.min(1, u * 1.3 + 0.02) * Math.PI * 0.5) * (1 - Math.max(0, u - 0.68) / 0.32 * 0.78);
        const mid = cy + off * Math.sin(u * Math.PI) + Math.sin(u * 10 + phase) * wave * Math.sin(u * Math.PI);
        list.push([x0 + (x1 - x0) * u, mid + side * (w * swell + grow)]);
      }
      return list;
    };
    g.moveTo(x0 - grow * 3, cy);
    for (const [x, y] of edge(-1)) g.lineTo(x, y);
    g.lineTo(x1 + grow * 2, cy);
    for (const [x, y] of edge(1).reverse()) g.lineTo(x, y);
    g.closePath();
  };
  const fill = (color, ...args) => { g.beginPath(); stream(...args); g.fillStyle = color; g.fill(); };
  fill('rgba(23,16,58,0.86)', 34, 262, 0, 19, 1.6, 0.4, 2.2);
  g.globalCompositeOperation = 'destination-out';
  fill('rgba(0,0,0,0.36)', 34, 262, 0, 19, 1.6, 0.4);
  g.globalCompositeOperation = 'source-over';
  fill('rgba(74,62,190,0.6)', 34, 262, 0, 19, 1.6, 0.4);
  fill('rgba(112,126,246,0.94)', 40, 256, -9.4, 5, 2.6, 0.2);
  fill('rgba(112,126,246,0.94)', 40, 256, 9.8, 4.6, 2.4, 2.4);
  fill('rgba(168,196,255,0.96)', 46, 258, 0.4, 4.2, 3.4, 1.2);
  fill('#e8f1ff', 62, 236, -0.6, 1.5, 3.4, 1.2);
  // 별가루: 또렷한 점과 작은 네모별. 큰 별 몇은 금빛
  for (let i = 0; i < 46; i++) {
    const u = 0.1 + lgHash(i, 1) * 0.84;
    const x = 34 + u * 226;
    const y = cy + (lgHash(i, 2) - 0.5) * 32 * Math.sin(Math.min(1, u * 1.3) * Math.PI * 0.5) * (1 - Math.max(0, u - 0.7));
    const r = lgHash(i, 5) < 0.2 ? 2.3 : 0.6 + lgHash(i, 3) * 0.7;
    g.fillStyle = lgHash(i, 4) < 0.3 ? '#ffe28a' : '#ffffff';
    g.beginPath();
    if (r > 2) { for (let j = 0; j < 8; j++) { const a = (j / 8) * TAU; const q = j % 2 ? r * 0.36 : r * 1.35; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); } else g.arc(x, y, r, 0, TAU);
    g.fill();
  }
  lgBandCache = canvas;
  return canvas;
}

// ── 달(40×40): 윤곽이 또렷한 크림빛 보름달 + 분화구 + 오른쪽 아래 그늘 ──
let lgMoonCache = null;
function lgMoonSprite() {
  if (lgMoonCache) return lgMoonCache;
  const { canvas, g } = lgCanvas(40, 40, 4);
  g.translate(20, 20);
  penGlow(g, 0, 0, 20, '#b8ccff', 0.55);
  penFigure(g, () => {
    penBlob(g, '#f3ebcf', 0, 0, 12.4, 12.4, 0, { shade: '#b4acc6', light: '#fffef4', sx: 4, sy: 4.6, lx: 1.5, ly: 1.7, line: 0 });
    penOnly(() => {
      for (const [x, y, r] of [[-4, -3.4, 3], [3.6, 2.6, 2.5], [4.2, -5, 1.6], [-3, 5, 1.7], [-7.6, 1.6, 1.1]]) {
        penDot(g, '#c9bfa8', x, y, r, r * 0.94);
        penDot(g, '#ddd3ba', x + r * 0.2, y + r * 0.24, r * 0.72, r * 0.66);
      }
    });
  }, 1.9, 1.2, '#7f94f0');
  lgMoonCache = canvas;
  return canvas;
}

// ── 불꽃 요새(72×104, 발밑 = 아래 가운데): 둥근 돌 성채 → 청록 띠 → 성가퀴 → 가운데 쇠 화로, 뒤쪽 깃발 둘 ──
// 큰 무기라 몸집을 키우되 키는 낮게(뒤의 적을 덜 가리게) 했다. 불꽃은 조명 위에서 따로 그린다(밝고 일렁여야 한다).
// v0.29: 등대 · 집과 같은 붓(pen.js)으로 다시. 붉은 깃발과 붉은 무늬는 뺐다(붉은색은 적의 공격만 쓴다)
const LG_FORT_W = 72;
const LG_FORT_H = 104;
const LG_FORT_FOOT = 98;
const LG_VEIL_X = 44; // 요새 가운데가 등대 가운데에서 이만큼(월드 단위) 안이면 등대 몸(반폭 42)을 가린다고 본다
const LG_STONE = Object.freeze({ base: '#8b92aa', light: '#ccd4e6', shade: '#535a78' });
let lgFortCache = null;
function lgFortSprite() {
  if (lgFortCache) return lgFortCache;
  const { canvas, g } = lgCanvas(LG_FORT_W, LG_FORT_H, LG_PX);
  const S = LG_STONE;
  g.translate(LG_FORT_W / 2, LG_FORT_FOOT);
  penShadow(g, 32, 5.6, 0.46, 2, 0);
  penFigure(g, () => {
    for (const [x, dir, base, shade] of [[-18, -1, '#54bda8', '#22706c'], [18, 1, '#eab94e', '#a0701f']]) {
      penLimb(g, '#8f6242', 1.9, p => { p.moveTo(x, -50); p.lineTo(x, -88); }, { inner: 0.6 });
      penPart(g, base, p => { p.moveTo(x, -87.4); p.quadraticCurveTo(x + dir * 7, -89, x + dir * 14, -84.6); p.lineTo(x + dir * 9.4, -81); p.lineTo(x + dir * 13.4, -75.8); p.quadraticCurveTo(x + dir * 6, -77, x, -74.6); p.closePath(); }, { shade, sx: 1.4, sy: 2.4, line: 0.7 });
      penBlob(g, '#e2a848', x, -89.6, 1.9, 1.9, 0, { line: 0.6 });
    }
    // 돌 성채: 아래가 넓은 둥근 통. 큰 돌 몇 개만 또렷하게
    penPart(g, S.base, p => { p.moveTo(-27, -3); p.lineTo(-23, -51); p.quadraticCurveTo(0, -45, 23, -51); p.lineTo(27, -3); p.quadraticCurveTo(0, 5, -27, -3); p.closePath(); }, {
      shade: S.shade, light: S.light, sx: 9, sy: 1, lx: 2.2, ly: 0.4,
      inside: c => {
        for (const [x, y, w, h, tone] of [[-22, -37, 11, 7, 0], [-13, -27, 9, 6, 1], [11, -36, 9, 6.4, 1], [-23.4, -16, 10, 7.4, 0], [13.6, -20, 9, 7, 1], [12, -9, 10, 6, 0], [-12, -41, 8, 5, 1]]) {
          c.fillStyle = tone ? 'rgba(83,90,120,0.55)' : 'rgba(204,212,230,0.5)';
          c.beginPath(); c.roundRect(x, y, w, h, 1.6); c.fill();
        }
      },
    });
    // 문: 돌 아치 → 나무 문짝 → 쇠띠
    penPart(g, '#2b2438', p => { p.moveTo(-9.4, 1.4); p.lineTo(-9.4, -12); p.quadraticCurveTo(-8.6, -21.6, 0, -21.8); p.quadraticCurveTo(8.6, -21.6, 9.4, -12); p.lineTo(9.4, 1.4); p.quadraticCurveTo(0, 2.8, -9.4, 1.4); p.closePath(); }, { line: 0.8 });
    penPart(g, '#8f6242', p => { p.moveTo(-7, 1.4); p.lineTo(-7, -11.6); p.quadraticCurveTo(-6.4, -18.8, 0, -19); p.quadraticCurveTo(6.4, -18.8, 7, -11.6); p.lineTo(7, 1.4); p.closePath(); }, {
      shade: '#573625', light: '#c4925f', sx: 2.6, sy: 0, lx: 1, ly: 0.6,
      inside: c => { c.fillStyle = '#59627a'; c.fillRect(-8, -12.4, 16, 2.2); c.fillRect(-8, -4.6, 16, 2.2); },
    });
    penLine(g, 'rgba(30,16,20,0.7)', 0.9, p => { p.moveTo(0, 1.6); p.lineTo(0, -18.6); });
    // 청록 띠와 금빛 마름모
    penPart(g, '#2f8a84', p => { p.moveTo(-23.6, -46); p.quadraticCurveTo(0, -40, 23.6, -46); p.lineTo(23.2, -51.6); p.quadraticCurveTo(0, -45.6, -23.2, -51.6); p.closePath(); }, {
      shade: '#1c4f58', light: '#7fd0be', sx: 6, sy: 1.2, lx: 0, ly: 1, line: 0.8,
      inside: c => { c.fillStyle = '#ffd36a'; for (let i = -3; i <= 3; i++) { const x = i * 6.3; const y = -45.8 + 3 * (1 - (x / 23) ** 2); c.beginPath(); c.moveTo(x, y - 1.8); c.lineTo(x + 1.7, y); c.lineTo(x, y + 1.8); c.lineTo(x - 1.7, y); c.closePath(); c.fill(); } },
    });
    penBlob(g, S.light, 0, -51.6, 24.2, 6, 0, { shade: S.base, sx: 2.4, sy: 2, line: 0.8 });
    // 쇠 화로와 숯
    penPart(g, '#59627a', p => p.rect(-3.4, -59, 6.8, 7), { shade: '#323950', sx: 2, sy: 0, line: 0.7 });
    penPart(g, '#59627a', p => { p.moveTo(-13, -67); p.quadraticCurveTo(-11, -57, 0, -56.8); p.quadraticCurveTo(11, -57, 13, -67); p.closePath(); }, { shade: '#323950', light: '#a5b1cc', sx: 4, sy: 1.8, lx: 1, ly: 1, line: 0.9 });
    penBlob(g, '#ff8a2c', 0, -66.8, 11.6, 3.4, 0, { shade: '#dc4a1c', light: '#ffd258', sx: 2, sy: 1.2, lx: 1.4, ly: 1, line: 0.8 });
    // 앞쪽 성가퀴 다섯 칸
    for (let i = -2; i <= 2; i++) {
      const x = i * 9.4;
      const base = -47 + 3.4 * (1 - (x / 24) ** 2);
      penPart(g, i % 2 ? '#7f86a0' : '#99a1ba', p => p.roundRect(x - 4, base - 9, 8, 9.4, 1.2), { shade: S.shade, light: '#dfe6f4', sx: 2, sy: 1.2, lx: 0.9, ly: 1.1, line: 0.8 });
      penDot(g, '#2b2438', x, base - 4.8, 1.1, 1.9);
    }
  }, 2);
  lgFortCache = canvas;
  return canvas;
}

export function createLegendFx({ ctx, camera, particles, sprites }) {
  // 전설 무기로 한꺼번에 쓰러지는 적은 등대 폭발처럼 앞의 몇 마리만 온전히 그린다(renderer killBurst가 본다)
  const killCauses = new Set(['milkyway', 'milkyDust', 'moonHalo', 'fireTower', 'legend']);
  let clock = 0;
  let busy = 0;
  // 등대 자리(collect가 프레임마다 적는다): 요새가 등대 앞을 가리는지 본다
  let lhX = -1e9;
  let lhY = -1e9;
  let mwPrev = null; // 은하수 각(돌아가는 방향을 잡는다)
  let mwDir = 1;
  // 내리침·터짐 연출(고정 슬롯)
  const booms = [];
  for (let i = 0; i < 12; i++) booms.push({ on: false, t: 0, dur: 0.5, x: 0, y: 0, r: 0, kind: 0 });
  // 상태 변화 추적: 달무리(당김 → 내리침), 요새(세움·사라짐), 불꽃 탄(사라지면 터짐)
  const haloSeen = new WeakMap();
  const towerSeen = [];
  const shellSeen = [];
  const shellFirst = new WeakMap(); // 탄 → 처음 본 x·y(움직이면 지금 자리, 그대로면 출발 자리로 읽는다)
  let stamp = 0;
  const recent = []; // 같은 자리 연출을 짧은 사이 두 번 하지 않는다(상태 객체가 틱마다 새로 만들어져도 안전하게)
  for (let i = 0; i < 16; i++) recent.push({ x: 0, y: 0, at: -9, kind: 0 });

  function reset() {
    for (const b of booms) b.on = false;
    towerSeen.length = 0;
    shellSeen.length = 0;
    for (const r of recent) r.at = -9;
    mwPrev = null;
  }

  function prewarm() {
    sprites.prewarm(() => {
      lgBandSprite();
      lgMoonSprite();
      lgFortSprite();
      rxFlameSprite();
      for (let i = 0; i < 6; i++) { starSprite('silver', i); starSprite('gold', i); }
      for (const color of ['#cfe0ff', '#ffb45a', '#ffd27a']) glowSprite(color);
      glowSprite('#ff9a3a', 128);
      vxBoomFrames(LG_MOONLIGHT, 0.2);
      vxBolt('light');
    });
  }

  function legendOf(state) {
    return state && state.legend ? state.legend : null;
  }

  function take(kind, x, y, r, dur) {
    let pick = booms[0];
    for (const b of booms) {
      if (!b.on) { pick = b; break; }
      if (b.t / b.dur > pick.t / pick.dur) pick = b;
    }
    pick.on = true;
    pick.t = 0;
    pick.dur = dur;
    pick.x = x;
    pick.y = y;
    pick.r = r;
    pick.kind = kind;
    return pick;
  }
  // 같은 종류·같은 자리 연출을 0.4초 안에 또 하지 않는다
  function fresh(kind, x, y) {
    let oldest = recent[0];
    for (const r of recent) {
      if (r.kind === kind && clock - r.at < 0.4 && Math.abs(r.x - x) < 24 && Math.abs(r.y - y) < 24) return false;
      if (r.at < oldest.at) oldest = r;
    }
    oldest.kind = kind;
    oldest.x = x;
    oldest.y = y;
    oldest.at = clock;
    return true;
  }

  // 사건(core-w): 내리침·탄 터짐·세움·사라짐. 같은 연출을 상태 변화로도 잡으므로 fresh()로 한 번만 한다(사건이 없어도 그려진다).
  function handle(event, state) {
    switch (event.type) {
      case 'moonHaloSlam':
        if (event.x !== undefined && fresh(1, event.x, event.y)) slamFx(event);
        return true;
      case 'fireTowerShell':
        if (event.x !== undefined && fresh(4, event.x, event.y)) shellBoom(event.x, event.y, 1, event.r);
        return true;
      case 'fireTowerBuild':
        if (event.x !== undefined && fresh(2, event.x, event.y)) buildFx(event);
        return true;
      case 'fireTowerGone':
        if (event.x !== undefined && fresh(3, event.x, event.y)) goneFx(event.x, event.y);
        return true;
      default:
        return false;
    }
  }

  // ── 갱신: 은하수 회전 방향, 달무리 내리침, 요새 세움·사라짐, 불꽃 탄 터짐 ──
  function update(dt, state, busyNow = 0) {
    clock += dt;
    busy = busyNow;
    for (const b of booms) if (b.on && (b.t += dt) >= b.dur) b.on = false;
    const L = legendOf(state);
    if (!L) return;
    stamp++;
    const mw = L.milkyway;
    if (mw && typeof mw.angle === 'number') {
      if (mwPrev !== null) {
        let d = mw.angle - mwPrev;
        d -= Math.round(d / TAU) * TAU;
        if (Math.abs(d) > 1e-4) mwDir = d > 0 ? 1 : -1;
      }
      mwPrev = mw.angle;
      // 5단계: 갈래 끝에서 별 부스러기가 튄다
      if ((mw.level || 1) >= 5 && Math.random() < dt * 18 * (1 - busy * 0.5)) {
        const pl = state.player;
        const arms = Math.max(1, mw.arms || 2);
        const i = Math.floor(Math.random() * arms);
        const a = mw.angle + (i / arms) * TAU;
        const r = (mw.len || 260) * (0.55 + Math.random() * 0.45);
        particles.spawn({ kind: 'glow', x: pl.x + Math.cos(a) * r, y: pl.y - 14 + Math.sin(a) * r, vx: -Math.sin(a) * mwDir * 70 + (Math.random() - 0.5) * 40, vy: Math.cos(a) * mwDir * 70 + (Math.random() - 0.5) * 40, size: 3, endSize: 0.8, life: 0.6, color: Math.random() < 0.3 ? '#ffe08a' : '#e8f0ff', drag: 1.4 });
      }
    } else mwPrev = null;
    if (Array.isArray(L.moonHalo)) {
      for (const h of L.moonHalo) {
        const prev = haloSeen.get(h);
        if (h.phase === 'slam' && prev !== 'slam' && fresh(1, h.x, h.y)) slamFx(h);
        haloSeen.set(h, h.phase);
      }
    }
    if (Array.isArray(L.fireTower)) {
      for (const tw of L.fireTower) {
        let seen = null;
        for (const s of towerSeen) if (s.ref === tw) { seen = s; break; }
        if (!seen) {
          seen = { ref: tw, x: tw.x, y: tw.y, stamp };
          towerSeen.push(seen);
          if ((tw.t || 0) < 0.5 && fresh(2, tw.x, tw.y)) buildFx(tw);
        }
        seen.stamp = stamp;
        seen.x = tw.x;
        seen.y = tw.y;
        const shells = tw.shells;
        if (Array.isArray(shells)) for (const sh of shells) trackShell(sh, tw.level || 1);
      }
    }
    // 사라진 요새: 무너지며 연기(시간이 다 됐다)
    for (let i = towerSeen.length - 1; i >= 0; i--) {
      const s = towerSeen[i];
      if (s.stamp === stamp) continue;
      towerSeen.splice(i, 1);
      if (fresh(3, s.x, s.y)) goneFx(s.x, s.y);
    }
    // 사라진 불꽃 탄: 떨어질 자리에서 터진다
    for (let i = shellSeen.length - 1; i >= 0; i--) {
      const s = shellSeen[i];
      if (s.stamp === stamp) continue;
      shellSeen.splice(i, 1);
      if (s.k > 0.5 && fresh(4, s.tx, s.ty)) shellBoom(s.tx, s.ty, s.level, s.r);
    }
  }
  function trackShell(sh, level) {
    for (const s of shellSeen) {
      if (s.ref === sh) {
        s.stamp = stamp;
        s.k = shellK(sh);
        s.tx = sh.tx;
        s.ty = sh.ty;
        return;
      }
    }
    shellSeen.push({ ref: sh, stamp, k: shellK(sh), tx: sh.tx, ty: sh.ty, level, r: sh.r || 0 });
  }
  function shellK(sh) {
    return clamp((sh.t || 0) / (sh.tMax || 0.6), 0, 1);
  }

  function slamFx(h) {
    const p = particles;
    const q = 1 - busy * 0.4;
    const n = c => Math.max(1, Math.round(c * q));
    take(1, h.x, h.y, h.r || 120, 0.75);
    p.burst(h.x, h.y - 10, n(26), { kind: 'spark', color: '#e8f0ff', speed: 380, life: 0.5, size: 2.6 });
    p.burst(h.x, h.y - 6, n(12), { kind: 'shard', color: '#cfd8ff', speed: 260, life: 0.8, size: 2.8, gravity: 320, spin: 9, additive: false });
    p.burst(h.x, h.y, n(10), { kind: 'smoke', color: 'rgba(70,74,100,0.45)', speed: 150, life: 0.9, size: 12, endSize: 26, additive: false });
    addTrauma(camera, 0.45);
    addFlash(camera, 0.1, '#cfdcff');
  }
  function buildFx(tw) {
    particles.burst(tw.x, tw.y - 4, 16, { kind: 'smoke', color: 'rgba(80,66,52,0.5)', speed: 140, life: 0.7, size: 9, endSize: 20, additive: false });
    particles.burst(tw.x, tw.y - 30, 18, { kind: 'spark', color: '#ffd27a', speed: 240, life: 0.45, size: 2.4 });
    particles.spawn({ kind: 'ring', x: tw.x, y: tw.y, size: 10, endSize: 80, life: 0.45, color: LG_BUILD_RIM, width: 4 });
    addTrauma(camera, 0.25);
  }
  // 요새가 무너지며 연기(시간이 다 됐다)
  function goneFx(x, y) {
    particles.burst(x, y - 30, 14, { kind: 'shard', color: '#8a857a', speed: 160, life: 0.9, size: 3, gravity: 380, spin: 8, additive: false });
    particles.burst(x, y - 24, 10, { kind: 'smoke', color: 'rgba(60,52,48,0.5)', speed: 70, life: 1.1, size: 12, endSize: 26, additive: false, gravity: -30 });
    particles.burst(x, y - LG_TOWER_TOP, 10, { kind: 'spark', color: '#ffb45a', speed: 160, life: 0.5, size: 2.2 });
  }
  // r = 폭발 반지름(코어 blast). 없으면 단계로 짐작
  function shellBoom(x, y, level, r) {
    const p = particles;
    const q = (busy > 0.5 ? 0.55 : 1);
    const n = c => Math.max(1, Math.round(c * q));
    take(2, x, y, r > 0 ? r : 44 + level * 4, 0.42);
    p.burst(x, y - 8, n(14), { kind: 'spark', color: '#ffb45a', speed: 260, life: 0.4, size: 2.4 });
    p.burst(x, y - 6, n(5), { kind: 'smoke', color: 'rgba(60,40,30,0.5)', speed: 70, life: 0.7, size: 9, endSize: 18, additive: false, gravity: -30 });
  }

  // ── 조명: 은하수가 지나는 땅(갈래마다 구멍 셋), 달무리 안(달빛), 요새 화로(넓고 따뜻하게), 터짐 ──
  function addLights(lighting, state) {
    const L = legendOf(state);
    if (L) {
      const mw = L.milkyway;
      if (mw) {
        const pl = state.player;
        const arms = Math.max(1, mw.arms || 2);
        const len = mw.len || 260;
        for (let i = 0; i < arms; i++) {
          const a = mw.angle + (i / arms) * TAU;
          const c = Math.cos(a);
          const s = Math.sin(a);
          for (const f of LG_MW_LIGHTS) lighting.add(pl.x + c * len * f, pl.y - 14 + s * len * f, 60 + 16 * f, 0.62);
        }
      }
      if (Array.isArray(L.moonHalo)) {
        for (const h of L.moonHalo) {
          if (!isOnScreen(camera, h.x, h.y, h.r || 120)) continue;
          const k = clamp((h.t || 0) / (h.tMax || 1.5), 0, 1);
          lighting.add(h.x, h.y, (h.r || 120) * 1.15, h.phase === 'slam' ? 1 : 0.55 + 0.35 * k, '#cfe0ff', h.phase === 'slam' ? 0.22 : 0.1);
        }
      }
      if (Array.isArray(L.fireTower)) {
        for (const tw of L.fireTower) {
          if (!isOnScreen(camera, tw.x, tw.y - 60, 200)) continue;
          const fade = towerFade(tw);
          lighting.add(tw.x, tw.y - LG_TOWER_TOP, 200, 0.95 * fade, '#ff9a3a', 0.2 * fade);
        }
      }
    }
    for (const b of booms) {
      if (!b.on) continue;
      const k = 1 - b.t / b.dur;
      if (b.kind === 1) lighting.add(b.x, b.y, b.r * 1.6, k, '#e8f0ff', 0.3 * k);
      else lighting.add(b.x, b.y - 8, b.r * 1.8, k, '#ff9a3a', 0.25 * k);
    }
  }
  function towerFade(tw) {
    const left = (tw.life || 20) - (tw.t || 0);
    return left < 2.5 ? clamp(left / 2.5, 0.15, 1) * (Math.floor(clock * 10) % 2 && left < 1.2 ? 0.55 : 1) : 1;
  }

  // ── 깊이 정렬: 요새(성채) ──
  function collect(pushDraw, state) {
    const L = legendOf(state);
    const lh = state.lighthouse;
    lhX = lh ? lh.x : -1e9;
    lhY = lh ? lh.y : -1e9;
    if (!L || !Array.isArray(L.fireTower)) return;
    for (const tw of L.fireTower) if (isOnScreen(camera, tw.x, tw.y - 50, 90)) pushDraw(tw.y, tw, 0);
  }
  function drawItem(item) {
    const tw = item.ref;
    const rise = clamp((tw.t || 0) / LG_TOWER_RISE, 0, 1);
    const img = lgFortSprite();
    const s = 1 + 0.05 * ((tw.level || 1) - 1);
    // 세울 때: 땅에서 솟아오르며 살짝 튕긴다(끝나 갈 때는 불만 사그라들고 성채는 그대로)
    const sy = rise < 1 ? easeOutCubic(rise) * (1 + 0.12 * Math.sin(rise * Math.PI)) : 1;
    const w = LG_FORT_W * s;
    const h = LG_FORT_H * s;
    // 등대 바로 앞에 서면(도담이 등대 곁에서 멈춰 세운 경우) 요새를 비쳐 보이게 그린다: 등대는 판의 목표라 가려지면 안 된다(진짜 판 사진).
    // 옆으로 비켜 서서 등대 가장자리만 걸치면(가운데 사이 LG_VEIL_X 넘게) 등대가 다 보이므로 그대로 그린다
    const veil = tw.y > lhY && tw.y - lhY < LG_FORT_FOOT * s && Math.abs(tw.x - lhX) < LG_VEIL_X;
    if (veil) ctx.globalAlpha = 0.5;
    if (sy === 1) ctx.drawImage(img, tw.x - w / 2, tw.y - LG_FORT_FOOT * s, w, h);
    else {
      ctx.save();
      ctx.translate(tw.x, tw.y);
      ctx.scale(1, Math.max(0.05, sy));
      ctx.drawImage(img, -w / 2, -LG_FORT_FOOT * s, w, h);
      ctx.restore();
    }
    if (veil) ctx.globalAlpha = 1;
  }

  // ── 땅(조명 아래): 달무리 바닥(희미한 달빛 원) ──
  function drawUnder(state) {
    const L = legendOf(state);
    if (!L || !Array.isArray(L.moonHalo)) return;
    for (const h of L.moonHalo) {
      if (!isOnScreen(camera, h.x, h.y, h.r || 120)) continue;
      const r = h.r || 120;
      ctx.fillStyle = 'rgba(200,214,255,0.08)';
      ctx.beginPath();
      ctx.arc(h.x, h.y, r, 0, TAU);
      ctx.fill();
    }
  }

  // ── 조명 위(탄 아래): 은하수 · 달무리 · 요새 불꽃 ──
  function drawWorld(state) {
    const L = legendOf(state);
    if (!L) return;
    if (L.milkyway) paintMilkyway(L.milkyway, state);
    if (Array.isArray(L.moonHalo)) {
      paintHeld(state);
      for (const h of L.moonHalo) paintHalo(h);
    }
    if (Array.isArray(L.fireTower)) for (const tw of L.fireTower) paintTowerFire(tw);
    ctx.globalAlpha = 1;
  }

  // 은하수: 갈래마다 (1) 지나온 쪽으로 끌리는 초승달 자국 (2) 별 강 (3) 강을 따라 바깥으로 흐르는 별 (4) 끝의 큰 별
  function paintMilkyway(mw, state) {
    const pl = state.player;
    const cx = pl.x;
    const cy = pl.y - 14;
    const arms = Math.max(1, mw.arms || 2);
    const len = mw.len || 260;
    const width = Math.max(16, mw.width || 34);
    const level = mw.level || 1;
    const band = lgBandSprite();
    const dim = 1 - busy * 0.24; // 바쁠 때 조금 옅게(적이 먼저)
    const frame = Math.floor(clock * 10) % 6;
    const tall = width * 1.72;
    for (let i = 0; i < arms; i++) {
      const a = mw.angle + (i / arms) * TAU;
      ctx.globalAlpha = 1;
      vxSwoosh(ctx, cx, cy, len * 0.9, a - mwDir * 0.5, a, width * 0.95, LG_RIVER, 0.46 * dim);
      if (busy < 0.6) vxSwoosh(ctx, cx, cy, len * 0.58, a - mwDir * 0.46, a, width * 0.8, LG_RIVER, 0.3 * dim);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.globalAlpha = (0.8 + 0.03 * level) * dim;
      ctx.drawImage(band, 0, -tall / 2, len, tall);
      for (let j = 0; j < LG_MW_STARS; j++) {
        const u = (clock * (0.26 + 0.05 * (j % 3)) + j / LG_MW_STARS + i * 0.13) % 1;
        if (u < 0.2) continue; // 피오 곁은 비운다
        const x = u * len;
        const y = Math.sin(clock * 2 + j * 2.3 + i) * width * 0.34;
        const sz = (5.5 + 4 * lgHash(j, i)) * (1 - u * 0.25);
        ctx.globalAlpha = Math.min(1, Math.sin(u * Math.PI) * 1.5) * dim;
        ctx.drawImage(starSprite(j % 3 === 0 ? 'gold' : 'silver', (frame + j) % 6), x - sz, y - sz, sz * 2, sz * 2);
      }
      // 끝의 큰 별(갈래 머리)
      const tip = 14 + level * 1.4;
      ctx.globalAlpha = dim;
      ctx.drawImage(starSprite('silver', frame), len - tip, -tip, tip * 2, tip * 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // 달무리: 당길 때 = 달이 떠오르고, 내리칠 자리(h.slamR)에 달빛 띠 하나가 조여들며, 끄는 범위(h.r)에서 초승달 자국이 감겨 든다.
  // 내리칠 때 = 달이 떨어져 원 가운데를 때린다(터짐은 drawFx, 코어가 r을 내리치는 범위로 바꾼다).
  function paintHalo(h) {
    const r = h.r || 120;
    if (!isOnScreen(camera, h.x, h.y - LG_HALO_H, r + LG_HALO_H)) return;
    const slam = h.phase === 'slam';
    const t = h.t || 0;
    if (slam) {
      // 땅에 박힌 달은 터짐 속으로 짧게 사라진다
      const q = t / 0.12;
      if (q < 1) paintMoon(h.x, h.y - 14, 46 * (1 + 0.2 * q), 1 - q, 0.4 * (1 - q), h.y);
      return;
    }
    const k = clamp(t / (h.tMax || 1.5), 0, 1);
    const appear = clamp(t / 0.25, 0, 1);
    const ring = h.slamR > 0 ? h.slamR : r;
    const outer = Math.max(r, ring * 1.3);
    ctx.globalAlpha = 1;
    vxBand(ctx, h.x, h.y, ring * (1.12 - 0.12 * easeOutCubic(k)), 3.8 + 1.8 * k, LG_MOONLIGHT, 0.82 * appear);
    for (let i = 0; i < 12; i++) {
      const u = (clock * 0.95 + lgHash(i, 7)) % 1;
      const rr = outer - (outer - ring * 0.86) * u;
      const a = (i / 12) * TAU + clock * 1.1 + u * 1.3;
      const swell = Math.sin(u * Math.PI);
      vxSwoosh(ctx, h.x, h.y, rr, a - 0.24 - 26 / rr, a, 4 + 9 * swell, LG_MOONLIGHT, 0.9 * appear * swell);
    }
    // 마지막 0.3초는 부르르 떨며 내리칠 것을 알린다
    const shake = k > 0.8 ? Math.sin(clock * 70) * 1.6 : 0;
    // 코어는 끄는 시간이 끝나는 순간 피해를 준다: 달도 그때 땅에 닿게 마지막 0.1초에 떨어진다
    const drop = clamp((t - (h.tMax || 1.5)) / LG_SLAM_FALL + 1, 0, 1);
    const lift = 14 + LG_HALO_H * (0.55 + 0.45 * easeOutCubic(k)) * (1 - drop * drop);
    paintMoon(h.x + shake, h.y - lift, 34 + 12 * k, appear, 0.22 + 0.14 * k, h.y);
  }
  function paintMoon(x, y, half, alpha, shadow, ground) {
    ctx.globalAlpha = shadow * alpha;
    ctx.fillStyle = '#150c1d';
    ctx.beginPath();
    ctx.ellipse(x, ground, half * 0.62, half * 0.2, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.drawImage(lgMoonSprite(), x - half, y - half, half * 2, half * 2);
    ctx.globalAlpha = 1;
  }

  // 달무리에 붙잡힌 적(enemy.haloHeldUntil > t, 코어 legend.pullHalo): 끌리는 쪽 반대로 남는 짧은 자국. 한 경로로 모아 두 번만 긋는다
  function paintHeld(state) {
    const L = state.legend;
    if (!L || !Array.isArray(L.moonHalo) || !L.moonHalo.length) return;
    let pulling = null;
    for (const h of L.moonHalo) if (h.phase === 'pull') { pulling = h; break; }
    if (!pulling) return;
    const t = state.t;
    let n = 0;
    ctx.beginPath();
    for (const e of state.enemies) {
      if (!(e.haloHeldUntil > t) || e.dead || !isOnScreen(camera, e.x, e.y, 20)) continue;
      if (++n > 40) break;
      // 가장 가까운 당기는 달무리 쪽
      let hx = pulling.x;
      let hy = pulling.y;
      for (const h of L.moonHalo) {
        if (h.phase === 'pull' && (h.x - e.x) ** 2 + (h.y - e.y) ** 2 < (hx - e.x) ** 2 + (hy - e.y) ** 2) { hx = h.x; hy = h.y; }
      }
      const dx = hx - e.x;
      const dy = hy - e.y;
      const d = Math.hypot(dx, dy) || 1;
      ctx.moveTo(e.x - (dx / d) * 14, e.y - 8 - (dy / d) * 14);
      ctx.lineTo(e.x - (dx / d) * 27, e.y - 8 - (dy / d) * 27);
    }
    if (!n) return;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#1c1a44';
    ctx.lineWidth = 4.4;
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#d5e0ff';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // 요새 불꽃: 화로 위 불꽃 혀 셋(단계가 오르면 크게) + 불빛 무리 + 오르는 불티
  function paintTowerFire(tw) {
    if (!isOnScreen(camera, tw.x, tw.y - 60, 120)) return;
    const rise = clamp((tw.t || 0) / LG_TOWER_RISE, 0, 1);
    if (rise < 0.6) return;
    const fade = towerFade(tw);
    const level = tw.level || 1;
    const s = 1 + 0.05 * (level - 1);
    const fx = tw.x;
    const fy = tw.y - (LG_TOWER_TOP - 2) * s;
    const flame = rxFlameSprite();
    const big = (1 + 0.12 * (level - 1)) * fade;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.34 * fade;
    ctx.drawImage(glowSprite('#ff9a3a', 128), fx - 36 * big, fy - 48 * big, 72 * big, 72 * big);
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 3; i++) {
      const fl = 0.85 + 0.15 * Math.sin(clock * (13 + i * 3) + i * 1.7);
      const w = (i === 1 ? 18 : 13) * big * fl;
      const hgt = (i === 1 ? 34 : 24) * big * fl;
      const ox = (i - 1) * 6 * s;
      ctx.globalAlpha = 0.95 * fade;
      rxPutFlame(ctx, flame, fx + ox - w / 2, fy - hgt * 0.92, w, hgt);
    }
    if (Math.random() < 0.4 * (1 - busy * 0.6)) particles.spawn({ kind: 'spark', x: fx + (Math.random() - 0.5) * 14, y: fy - 16, vx: (Math.random() - 0.5) * 30, vy: -70 - Math.random() * 50, size: 2, life: 0.6, color: Math.random() < 0.5 ? '#ffb45a' : '#ffe08a', drag: 0.8 });
  }

  // ── 불꽃 탄: 요새 화로에서 포물선으로 날아 떨어진다. 떨어질 자리에 작은 주황 점선 원(우리 편 무기라 작게) ──
  function drawShots(state) {
    const L = legendOf(state);
    if (!L || !Array.isArray(L.fireTower)) return;
    for (const tw of L.fireTower) {
      const shells = tw.shells;
      if (!Array.isArray(shells) || !shells.length) continue;
      const level = tw.level || 1;
      const s = 1 + 0.05 * (level - 1);
      const top = (LG_TOWER_TOP + 4) * s;
      for (const sh of shells) {
        const k = shellK(sh);
        let first = shellFirst.get(sh);
        if (!first) {
          first = { x: sh.x, y: sh.y };
          shellFirst.set(sh, first);
        }
        const moving = Math.abs(sh.x - first.x) + Math.abs(sh.y - first.y) > 0.5;
        // 움직이는 탄이면 x·y가 지금 땅 자리. 그대로면 쏜 자리라서, 땅 위 출발점은 요새 밑동(tw)으로 두고 진행만큼 옮긴다
        // (코어가 x·y를 요새 꼭대기로 주든 밑동으로 주든 높이는 여기서 화로 높이로 맞춘다)
        const ox = moving ? first.x : tw.x;
        const oy = moving ? first.y : tw.y;
        const gx = moving ? sh.x : ox + (sh.tx - ox) * k;
        const gy = moving ? sh.y : oy + (sh.ty - oy) * k;
        const dist = Math.hypot(sh.tx - ox, sh.ty - oy);
        const arc = 50 + Math.min(90, dist * 0.35);
        const h = (1 - k) * top + Math.sin(k * Math.PI) * arc;
        if (!isOnScreen(camera, gx, gy - h, 40)) continue;
        // 떨어질 자리
        ctx.globalAlpha = 0.25 + 0.5 * k;
        ctx.strokeStyle = '#ffb45a';
        ctx.lineWidth = 1.6;
        ctx.setLineDash(LG_DASH);
        ctx.lineDashOffset = -clock * 30;
        ctx.beginPath();
        ctx.arc(sh.tx, sh.ty, 16 * (1.2 - 0.4 * k), 0, TAU);
        ctx.stroke();
        ctx.setLineDash(LG_NO_DASH);
        // 꼬리(조금 전 자리)
        const k0 = Math.max(0, k - 0.09);
        const gx0 = moving ? gx - (sh.tx - ox) * 0.09 : ox + (sh.tx - ox) * k0;
        const gy0 = moving ? gy - (sh.ty - oy) * 0.09 : oy + (sh.ty - oy) * k0;
        const h0 = (1 - k0) * top + Math.sin(k0 * Math.PI) * arc;
        ctx.globalAlpha = 1;
        vxDrawBolt(ctx, gx, gy - h, gx - gx0, gy - h - (gy0 - h0), 8.6, 'light', 0.62);
        // 땅 그림자
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = '#03060c';
        ctx.beginPath();
        ctx.ellipse(gx, gy, 5, 1.8, 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  // ── 효과: 달무리 내리침(달이 땅에 닿은 뒤 번지는 터짐), 불꽃 탄 터짐 ──
  // v0.29: 흰 고리 두 겹 + 큰 섬광을 겹쳐 더하던 것을 그림 터짐(vfxArt)으로. 고리는 하나만
  function drawFx() {
    for (const b of booms) {
      if (!b.on) continue;
      if (b.kind === 1) vxBlast(ctx, b.x, b.y, b.r, b.t / b.dur, LG_MOONLIGHT, 0.2, b.x);
      else vxBoom(ctx, b.x, b.y - 6, b.r * 0.86, b.t / b.dur, 'fire', 0.32);
    }
  }

  return { killCauses, reset, prewarm, handle, update, addLights, collect, drawItem, drawUnder, drawWorld, drawShots, drawFx };
}
