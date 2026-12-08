// v0.21 전설 무기 3종(아트): 은하수(피오) · 달무리(다올) · 불꽃 요새(도담). 설계: docs/design/afterlight-v021-growth.md §4·§8·§10.2.
// "화면을 바꾸는 한 방"이 목표다. 다만 적·탄·예고가 늘 먼저 읽혀야 하므로: 빛줄기·무리·불빛은 가산(어두운 곳을 밝히기만 한다),
//   몸통을 덮는 불투명 그림은 요새 성채 하나뿐이다. 그리는 순서는 조명 위 · 탄과 적 눈 · 예고 아래(renderer drawWorld/drawFx).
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
import { rxFlameSprite } from './rosterFx.js';

const LG_PX = 2;
const LG_INK = '#140f1f';
const LG_MW_STARS = 10; // 갈래마다 흐르는 별 수
const LG_HALO_H = 96; // 달이 떠 있는 높이(당길 때)
const LG_TOWER_TOP = 68; // 요새 화로 높이(발밑 위)
const LG_TOWER_RISE = 0.45; // 세울 때 땅에서 솟아오르는 시간
const LG_BUILD_RIM = '#ffb45a';
const LG_MW_LIGHTS = [0.42, 0.86]; // 은하수 갈래마다 땅을 밝히는 자리(길이 비율, 구멍 둘이면 띠 아래 땅이 충분히 보인다)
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
function lgInk(g, fill, path, line = 1.2) {
  g.beginPath();
  path();
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = line;
  g.strokeStyle = LG_INK;
  g.stroke();
}
function lgHash(a, b) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// ── 은하수 띠(256×48): 가로 = 피오 → 끝, 세로 = 띠 폭. 남보라 안개 → 하늘빛 → 옅은 흰 심, 안에 별가루와 어두운 먼지 줄.
// 레이저처럼 하얀 심이 서지 않게 심을 낮추고 안개를 넓혔다(별이 흐르는 강으로 읽히게). 피오 쪽 1/5은 비워 피오가 빛에 묻히지 않는다. ──
let lgBandCache = null;
function lgBandSprite() {
  if (lgBandCache) return lgBandCache;
  const W = 256;
  const H = 48;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const cross = g.createLinearGradient(0, 0, 0, H);
  cross.addColorStop(0, 'rgba(80,70,200,0)');
  cross.addColorStop(0.16, 'rgba(96,86,226,0.2)');
  cross.addColorStop(0.32, 'rgba(126,140,255,0.4)');
  cross.addColorStop(0.44, 'rgba(186,212,255,0.58)');
  cross.addColorStop(0.5, 'rgba(232,242,255,0.7)');
  cross.addColorStop(0.56, 'rgba(186,212,255,0.58)');
  cross.addColorStop(0.68, 'rgba(126,140,255,0.4)');
  cross.addColorStop(0.84, 'rgba(96,86,226,0.2)');
  cross.addColorStop(1, 'rgba(80,70,200,0)');
  g.fillStyle = cross;
  g.fillRect(0, 0, W, H);
  // 어두운 먼지 줄(심 옆을 따라 구불구불): 은하수의 결
  g.globalCompositeOperation = 'destination-out';
  g.strokeStyle = 'rgba(0,0,0,0.45)';
  g.lineWidth = 3.2;
  g.beginPath();
  for (let x = 0; x <= W; x += 8) {
    const y = H * 0.4 + Math.sin(x * 0.05) * 3 + Math.sin(x * 0.13) * 1.4;
    if (x === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  g.globalCompositeOperation = 'source-over';
  // 별가루(띠 안에 박힌 점, 큰 별 몇은 금빛)
  for (let i = 0; i < 150; i++) {
    const x = lgHash(i, 1) * W;
    const y = H / 2 + (lgHash(i, 2) - 0.5) * H * 0.72;
    const r = 0.35 + lgHash(i, 3) * (lgHash(i, 5) < 0.12 ? 1.6 : 0.8);
    g.fillStyle = lgHash(i, 4) < 0.22 ? 'rgba(255,232,180,0.95)' : 'rgba(255,255,255,0.92)';
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }
  // 길이 방향: 피오 쪽 1/5은 비우고 차오르다 끝에서 사라진다
  g.globalCompositeOperation = 'destination-in';
  const along = g.createLinearGradient(0, 0, W, 0);
  along.addColorStop(0, 'rgba(0,0,0,0)');
  along.addColorStop(0.1, 'rgba(0,0,0,0.12)');
  along.addColorStop(0.24, 'rgba(0,0,0,1)');
  along.addColorStop(0.78, 'rgba(0,0,0,0.92)');
  along.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = along;
  g.fillRect(0, 0, W, H);
  lgBandCache = c;
  return c;
}

// ── 달(40×40): 옅은 크림빛 둥근 달 + 흐린 바다 무늬 + 둘레 빛 ──
let lgMoonCache = null;
function lgMoonSprite() {
  if (lgMoonCache) return lgMoonCache;
  const { canvas, g } = lgCanvas(40, 40, 4);
  g.translate(20, 20);
  const halo = g.createRadialGradient(0, 0, 8, 0, 0, 20);
  halo.addColorStop(0, 'rgba(230,240,255,0.55)');
  halo.addColorStop(1, 'rgba(180,200,255,0)');
  g.fillStyle = halo;
  g.fillRect(-20, -20, 40, 40);
  const disc = g.createRadialGradient(-3, -3, 1, 0, 0, 11);
  disc.addColorStop(0, '#fffef6');
  disc.addColorStop(0.7, '#f2ecd6');
  disc.addColorStop(1, '#d8d0b8');
  g.fillStyle = disc;
  g.beginPath();
  g.arc(0, 0, 10.5, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(170,165,150,0.45)';
  for (const [x, y, r] of [[-3.4, -2, 2.6], [2.8, 2.6, 2], [3.6, -3.4, 1.4], [-1.6, 4.2, 1.2]]) {
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }
  lgMoonCache = canvas;
  return canvas;
}

// ── 불꽃 요새(72×104, 발밑 = 아래 가운데): 봉수대처럼 둥근 돌 성채 → 단청 띠 → 여장(총안이 난 성가퀴) → 가운데 쇠 화로, 뒤쪽 깃대에 오방색 깃발.
// 큰 무기라 몸집을 키우되 키는 낮게(뒤의 적을 덜 가리게) 했다. 불꽃은 조명 위에서 따로 그린다(밝고 일렁여야 한다). ──
const LG_FORT_W = 72;
const LG_FORT_H = 104;
const LG_FORT_FOOT = 98;
const LG_VEIL_X = 44; // 요새 가운데가 등대 가운데에서 이만큼(월드 단위) 안이면 등대 몸(반폭 42)을 가린다고 본다
let lgFortCache = null;
function lgFortSprite() {
  if (lgFortCache) return lgFortCache;
  const { canvas, g } = lgCanvas(LG_FORT_W, LG_FORT_H, LG_PX);
  g.translate(LG_FORT_W / 2, LG_FORT_FOOT);
  g.fillStyle = 'rgba(3,6,12,0.45)';
  g.beginPath();
  g.ellipse(0, 0, 33, 8.4, 0, 0, TAU);
  g.fill();
  // 뒤쪽 깃대 둘(성채 뒤에서 솟는다)
  const flag = (x, dir, colors) => {
    g.strokeStyle = LG_INK;
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(x, -54);
    g.lineTo(x, -90);
    g.stroke();
    g.strokeStyle = '#8a6a44';
    g.lineWidth = 1.2;
    g.stroke();
    colors.forEach((color, i) => {
      lgInk(g, color, () => { g.moveTo(x, -89 + i * 6.4); g.lineTo(x + dir * 11, -86.6 + i * 6.4); g.lineTo(x, -83.6 + i * 6.4); g.closePath(); }, 0.8);
    });
  };
  flag(-19, -1, ['#3a6ad8', '#e84a3a']);
  flag(19, 1, ['#f2c23a', '#f4f0e6']);
  // 돌 성채(위가 좁은 둥근 통): 왼쪽이 밝고 오른쪽이 어둡다
  const stone = g.createLinearGradient(-27, 0, 27, 0);
  stone.addColorStop(0, '#a8a296');
  stone.addColorStop(0.5, '#827d72');
  stone.addColorStop(1, '#4e4a44');
  lgInk(g, stone, () => {
    g.moveTo(-27, -3);
    g.lineTo(-23, -50);
    g.quadraticCurveTo(0, -44, 23, -50);
    g.lineTo(27, -3);
    g.quadraticCurveTo(0, 5, -27, -3);
    g.closePath();
  }, 1.6);
  // 돌 쌓은 줄(앞으로 휜 띠)과 엇갈린 이음
  g.strokeStyle = 'rgba(40,36,34,0.55)';
  g.lineWidth = 0.8;
  g.beginPath();
  for (let i = 1; i < 6; i++) {
    const y = -3 - i * 8;
    const hw = 27 - (i * 8 / 47) * 4;
    g.moveTo(-hw, y);
    g.quadraticCurveTo(0, y + 6.4, hw, y);
    for (let j = 0; j < 5; j++) {
      const x = -hw + ((j + (i % 2 ? 0.5 : 0)) / 5) * hw * 2 + 4;
      if (Math.abs(x) > hw - 2) continue;
      const yy = y + 6.4 * (1 - (x / hw) ** 2) * 0.5;
      g.moveTo(x, yy);
      g.lineTo(x, yy + 7.4);
    }
  }
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.fillRect(-21, -46, 3, 40);
  // 아치 문(나무 문짝 + 쇠 징)
  lgInk(g, '#2a1e18', () => { g.moveTo(-8, 1); g.lineTo(-8, -12); g.quadraticCurveTo(0, -22, 8, -12); g.lineTo(8, 1); g.quadraticCurveTo(0, 2.4, -8, 1); g.closePath(); }, 1.3);
  lgInk(g, '#6e4a2e', () => { g.moveTo(-6.4, 1.2); g.lineTo(-6.4, -11.4); g.quadraticCurveTo(0, -19, 6.4, -11.4); g.lineTo(6.4, 1.2); g.closePath(); }, 0.9);
  g.strokeStyle = 'rgba(30,18,10,0.6)';
  g.lineWidth = 0.7;
  g.beginPath();
  g.moveTo(0, 1.6);
  g.lineTo(0, -17.4);
  g.stroke();
  g.fillStyle = '#c8b080';
  for (const [x, y] of [[-3.4, -9], [3.4, -9], [-3.4, -3], [3.4, -3]]) {
    g.beginPath();
    g.arc(x, y, 0.8, 0, TAU);
    g.fill();
  }
  // 단청 띠(초록 바탕에 붉은 마름모): 시골 성채의 빛깔
  lgInk(g, '#2f6e6a', () => { g.moveTo(-23.4, -47); g.quadraticCurveTo(0, -41, 23.4, -47); g.lineTo(23.2, -51); g.quadraticCurveTo(0, -45, -23.2, -51); g.closePath(); }, 1);
  g.fillStyle = '#d8483a';
  for (let i = -3; i <= 3; i++) {
    const x = i * 6.2;
    const y = -47 + 3 * (1 - (x / 23) ** 2) - 2;
    g.beginPath();
    g.moveTo(x, y - 1.4);
    g.lineTo(x + 1.4, y);
    g.lineTo(x, y + 1.4);
    g.lineTo(x - 1.4, y);
    g.closePath();
    g.fill();
  }
  // 성 위 바닥(돌판)
  lgInk(g, '#8a857a', () => g.ellipse(0, -51, 23.6, 5.6, 0, 0, TAU), 1.2);
  // 가운데 쇠 화로(받침 + 그릇) + 숯
  lgInk(g, '#3a3434', () => g.rect(-3, -58, 6, 6), 1);
  lgInk(g, '#3a3434', () => { g.moveTo(-12, -66); g.quadraticCurveTo(-10, -57, 0, -57); g.quadraticCurveTo(10, -57, 12, -66); g.closePath(); }, 1.4);
  const coal = g.createRadialGradient(0, -66, 0, 0, -66, 11);
  coal.addColorStop(0, '#fff0b0');
  coal.addColorStop(0.4, '#ff9a3a');
  coal.addColorStop(1, '#a8301a');
  g.fillStyle = coal;
  g.beginPath();
  g.ellipse(0, -66, 11, 3.2, 0, 0, TAU);
  g.fill();
  // 앞쪽 여장(성가퀴): 돌판 앞 테두리에 선 낮은 담 다섯 칸, 칸마다 총안
  for (let i = -2; i <= 2; i++) {
    const x = i * 9.2;
    const base = -47.6 + 3.4 * (1 - (x / 24) ** 2);
    lgInk(g, i % 2 ? '#8e897e' : '#9c968a', () => g.rect(x - 3.6, base - 8, 7.2, 8), 1.1);
    g.fillStyle = '#2a2420';
    g.fillRect(x - 1, base - 5.6, 2, 2.6);
  }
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
      for (const color of ['#cfe0ff', '#9fb8ff', '#e8f0ff', '#ff9a3a', '#ffb45a', '#fff0c0', '#ffd27a', '#b8c8ff']) glowSprite(color);
      glowSprite('#b8c8ff', 128);
      glowSprite('#ff9a3a', 128);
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
    addFlash(camera, 0.16, '#e8f0ff');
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
    ctx.globalCompositeOperation = 'lighter';
    if (L.milkyway) paintMilkyway(L.milkyway, state);
    if (Array.isArray(L.moonHalo)) {
      for (const h of L.moonHalo) paintHalo(h);
      paintHeld(state);
    }
    if (Array.isArray(L.fireTower)) for (const tw of L.fireTower) paintTowerFire(tw);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // 은하수: 갈래마다 (1) 회전 뒤쪽으로 끌리는 옅은 잔광 (2) 본 띠 (3) 띠를 따라 바깥으로 흐르는 별 (4) 끝의 큰 별
  function paintMilkyway(mw, state) {
    const pl = state.player;
    const cx = pl.x;
    const cy = pl.y - 14;
    const arms = Math.max(1, mw.arms || 2);
    const len = mw.len || 260;
    const width = Math.max(16, mw.width || 34);
    const level = mw.level || 1;
    const band = lgBandSprite();
    const dim = 1 - busy * 0.3; // 바쁠 때 조금 옅게(적이 먼저)
    // 축: 피오 둘레 옅은 푸른 빛(피오가 묻히지 않게 약하게)
    ctx.globalAlpha = 0.2 * dim;
    ctx.drawImage(glowSprite('#b8c8ff', 128), cx - 50, cy - 50, 100, 100);
    const frame = Math.floor(clock * 10) % 6;
    for (let i = 0; i < arms; i++) {
      const a = mw.angle + (i / arms) * TAU;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a - mwDir * 0.13);
      if (busy < 0.5) {
        // 회전 뒤쪽 잔광(바쁠 때는 빼서 적이 먼저 읽히고 그리기도 가볍게)
        ctx.globalAlpha = 0.3 * dim;
        ctx.drawImage(band, len * 0.12, -width * 0.8, len * 0.78, width * 1.6);
      }
      ctx.rotate(mwDir * 0.13);
      ctx.globalAlpha = (0.58 + 0.06 * level) * dim;
      ctx.drawImage(band, 0, -width * 0.6, len, width * 1.2);
      // 흐르는 별(안쪽 → 바깥, 옆으로 살짝 일렁인다)
      for (let j = 0; j < LG_MW_STARS; j++) {
        const u = (clock * (0.22 + 0.05 * (j % 3)) + j / LG_MW_STARS + i * 0.13) % 1;
        if (u < 0.14) continue; // 피오 곁은 비운다
        const x = u * len;
        const y = Math.sin(clock * 2 + j * 2.3 + i) * width * 0.32;
        const sz = (6 + 6 * lgHash(j, i)) * (1 - u * 0.3);
        ctx.globalAlpha = Math.sin(u * Math.PI) * dim;
        ctx.drawImage(starSprite(j % 3 === 0 ? 'gold' : 'silver', (frame + j) % 6), x - sz, y - sz, sz * 2, sz * 2);
      }
      // 끝의 큰 별(갈래 머리)
      const tip = 13 + level * 1.4;
      ctx.globalAlpha = 0.9 * dim;
      ctx.drawImage(starSprite('silver', frame), len - tip, -tip, tip * 2, tip * 2);
      ctx.restore();
    }
  }

  // 달무리: 당길 때 = 원 위로 달이 떠오르고, 땅에 달무리 고리(바깥 푸른빛 · 안쪽 옅은 금빛)가 조여들며, 바깥에서 안쪽으로 빛줄이 빨려 든다.
  // 내리칠 때 = 달이 떨어져 원 가운데를 때린다(충격 고리는 drawFx).
  // 달무리: 당길 때 = 원 위로 달이 떠오르고, 끄는 범위(h.r) 가장자리에서 빛줄이 안쪽으로 빨려 들며, 내리칠 자리(h.slamR)에 달무리 고리가 조여든다.
  // 내리칠 때 = 달이 떨어져 원 가운데를 때린다(충격 고리는 drawFx, 코어가 r을 내리치는 범위로 바꾼다).
  function paintHalo(h) {
    const r = h.r || 120;
    if (!isOnScreen(camera, h.x, h.y - LG_HALO_H, r + LG_HALO_H)) return;
    const tMax = h.tMax || (h.phase === 'slam' ? 0.45 : 1.5);
    const k = clamp((h.t || 0) / tMax, 0, 1);
    const slam = h.phase === 'slam';
    const ring = slam ? r : h.slamR > 0 ? h.slamR : r; // 달무리 고리 = 내리칠 자리
    const R = slam ? ring * (0.96 - 0.2 * k) : ring * (1.08 - 0.1 * easeOutCubic(k));
    const appear = slam ? 1 : clamp((h.t || 0) / 0.25, 0, 1);
    ctx.lineCap = 'round';
    if (!slam && h.slamR > 0 && r > h.slamR + 20) {
      // 끄는 범위 가장자리(옅은 점선 고리): 이 안의 적이 붙잡혀 끌려온다
      ctx.setLineDash(LG_DASH);
      ctx.lineDashOffset = clock * 20;
      ctx.globalAlpha = 0.32 * appear;
      ctx.strokeStyle = '#cfe0ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(h.x, h.y, r, 0, TAU);
      ctx.stroke();
      ctx.setLineDash(LG_NO_DASH);
    }
    // 땅의 달무리 고리
    ctx.globalAlpha = 0.22 * appear;
    ctx.strokeStyle = '#9fb8ff';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(h.x, h.y, R, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.85 * appear;
    ctx.strokeStyle = '#e8f0ff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.globalAlpha = 0.45 * appear;
    ctx.strokeStyle = '#ffd8a0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(h.x, h.y, Math.max(4, R - 6), 0, TAU);
    ctx.stroke();
    if (!slam) {
      // 끄는 범위 가장자리에서 달무리 쪽으로 빨려 드는 빛줄(끌어모음)
      ctx.strokeStyle = '#cfe0ff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      const outer = Math.max(r, ring * 1.3);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + clock * 0.3;
        const u = (clock * 1.3 + lgHash(i, 7)) % 1;
        const rr = outer - (outer - ring * 0.7) * u;
        const len = 14 + 10 * (1 - u);
        ctx.moveTo(h.x + Math.cos(a) * rr, h.y + Math.sin(a) * rr);
        ctx.lineTo(h.x + Math.cos(a) * (rr - len), h.y + Math.sin(a) * (rr - len));
      }
      ctx.globalAlpha = 0.55 * appear;
      ctx.stroke();
    }
    // 달과 달빛 기둥
    const lift = slam ? LG_HALO_H * (1 - k * k) : LG_HALO_H * (0.7 + 0.3 * easeOutCubic(k));
    const mx = h.x;
    const my = h.y - lift;
    ctx.globalAlpha = (slam ? 0.35 : 0.18 + 0.12 * k) * appear;
    ctx.drawImage(glowSprite('#cfe0ff', 128), mx - 26, my, 52, lift + 6);
    const ms = (slam ? 30 : 26 + 6 * k) * (1 + 0.04 * Math.sin(clock * 6));
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = appear;
    ctx.drawImage(lgMoonSprite(), mx - ms, my - ms, ms * 2, ms * 2);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (0.14 + 0.14 * k) * appear;
    ctx.drawImage(glowSprite('#e8f0ff', 128), mx - ms * 2.4, my - ms * 2.4, ms * 4.8, ms * 4.8);
  }

  // 달무리에 붙잡힌 적(enemy.haloHeldUntil > t, 코어 legend.pullHalo): 발밑 달빛 고리와 가운데 쪽으로 끌리는 빛 꼬리
  function paintHeld(state) {
    const L = state.legend;
    if (!L || !Array.isArray(L.moonHalo) || !L.moonHalo.length) return;
    let pulling = null;
    for (const h of L.moonHalo) if (h.phase === 'pull') { pulling = h; break; }
    if (!pulling) return;
    const t = state.t;
    const glow = glowSprite('#cfe0ff');
    let n = 0;
    ctx.strokeStyle = '#e8f0ff';
    ctx.lineWidth = 1.6;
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
      ctx.globalAlpha = 0.5;
      ctx.drawImage(glow, e.x - 10, e.y - 6, 20, 12);
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(e.x - (dx / d) * 4, e.y - 8 - (dy / d) * 4);
      ctx.lineTo(e.x - (dx / d) * 16, e.y - 8 - (dy / d) * 16);
      ctx.stroke();
    }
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
    ctx.globalAlpha = 0.5 * fade;
    ctx.drawImage(glowSprite('#ff9a3a', 128), fx - 40 * big, fy - 52 * big, 80 * big, 80 * big);
    for (let i = 0; i < 3; i++) {
      const fl = 0.85 + 0.15 * Math.sin(clock * (13 + i * 3) + i * 1.7);
      const w = (i === 1 ? 18 : 13) * big * fl;
      const hgt = (i === 1 ? 34 : 24) * big * fl;
      const ox = (i - 1) * 6 * s;
      ctx.globalAlpha = 0.95 * fade;
      ctx.drawImage(flame, fx + ox - w / 2, fy - hgt * 0.92, w, hgt);
    }
    ctx.globalAlpha = 0.9 * fade;
    ctx.drawImage(glowSprite('#fff0c0'), fx - 8, fy - 14, 16, 16);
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
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = '#ff9a3a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(gx0, gy0 - h0);
        ctx.lineTo(gx, gy - h);
        ctx.stroke();
        ctx.globalAlpha = 0.9;
        ctx.drawImage(glowSprite('#ff9a3a'), gx - 11, gy - h - 11, 22, 22);
        ctx.drawImage(glowSprite('#fff0c0'), gx - 4.5, gy - h - 4.5, 9, 9);
        ctx.globalCompositeOperation = 'source-over';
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

  // ── 효과: 달무리 내리침 충격(달빛 고리 두 겹 + 섬광), 불꽃 탄 터짐(주황 고리 + 불꽃 무리) ──
  function drawFx() {
    let any = false;
    for (const b of booms) if (b.on) { any = true; break; }
    if (!any) return;
    ctx.globalCompositeOperation = 'lighter';
    for (const b of booms) {
      if (!b.on) continue;
      const k = b.t / b.dur;
      const fade = 1 - k;
      if (b.kind === 1) {
        const rr = b.r * (0.25 + 1.1 * easeOutCubic(k));
        ctx.globalAlpha = fade * 0.9;
        ctx.strokeStyle = '#e8f0ff';
        ctx.lineWidth = 10 * fade + 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, rr, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = fade * 0.6;
        ctx.strokeStyle = '#9fb8ff';
        ctx.lineWidth = 5 * fade + 1;
        ctx.beginPath();
        ctx.arc(b.x, b.y, rr * 0.78, 0, TAU);
        ctx.stroke();
        if (k < 0.35) {
          ctx.globalAlpha = (1 - k / 0.35) * 0.7;
          ctx.drawImage(glowSprite('#e8f0ff', 128), b.x - b.r, b.y - b.r * 0.8, b.r * 2, b.r * 1.6);
        }
      } else {
        const rr = b.r * (0.3 + 0.8 * easeOutCubic(k));
        ctx.globalAlpha = fade * 0.85;
        ctx.strokeStyle = '#ffb45a';
        ctx.lineWidth = 6 * fade + 1;
        ctx.beginPath();
        ctx.arc(b.x, b.y, rr, 0, TAU);
        ctx.stroke();
        if (k < 0.4) {
          ctx.globalAlpha = (1 - k / 0.4) * 0.75;
          ctx.drawImage(glowSprite('#ff9a3a', 128), b.x - b.r * 0.7, b.y - b.r * 0.9, b.r * 1.4, b.r * 1.4);
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  return { killCauses, reset, prewarm, handle, update, addLights, collect, drawItem, drawUnder, drawWorld, drawShots, drawFx };
}
