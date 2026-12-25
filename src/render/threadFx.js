// v0.14 실험 A "빛실 올가미" 연출. 렌더러가 레이어 순서대로 부른다(golden.js와 같은 방식).
// - 실: 피오가 걸은 길이 빛나는 띠로 남는다(오래된 쪽이 어둡다). 어둠 막에 구멍을 내 어둠 속에서도 보이고, 인물 아래에 깔린다.
// - 닫힘 예고: 닫을 수 있는 점에 다가가면(state.thread.near) 실 끝과 후보점이 금색으로 달아오르고 이음매가 맥박친다.
// - loopClosed: 불꽃이 고리를 0.25초에 한 바퀴 돌고 안쪽이 번쩍인다. chain·gold·kind(ember/pull/spiral)에 따라 커지고 색이 바뀐다.
// - loopPull(끌림 선) · emberRing(땅에 타는 고리) · starBurst(6갈래 빛줄기 2번) · bossWrapped(보스 감기) · 점선 원 안내(thread.guide)
// v0.15(엄지가 무기: 자동 사격 없이 고리가 유일한 무기):
// - 실을 조명 위에도 굵고 밝게 그린다(피오 쪽 새 토막일수록 굵다). 실에 엉킨 나방(enemy.tangledUntil)은 몸에 빛 가닥이 감긴다.
// - 미리 보기(state.thread.preview): 지금 닫으면 생길 고리를 옅은 금빛으로 채우고, 안에 들 적(enemy.inPreview)에 밝은 테를 두르고,
//   닫을 이음매에 맥박치는 점과 "×N" 배지를 띄운다("여기서 닫으면 이 N마리가 터진다"). 배지는 피오를 가리지 않게 이음매 바깥쪽에 뜬다.
// - threadSnap(빛실 방패): 실이 마디마디 끊어지며 불티로 흩어진다. threadShield: 피오 둘레 짧은 섬광.
// v0.18 다올 장판 무기: 얼음(ring.ice)은 장판 안쪽 둘레에 푸른 서리 띠와 얼음 결정, 번개(ring.zap)는 테두리를 흐르는 전기 점선과 지직임.
//   (번개 줄기·눈송이 폭발·언 적 얼음 껍질은 rosterFx가 그린다)
// 성능: 매 프레임 그라디언트를 만들지 않는다(미리 구운 빛 스프라이트 + 짧은 경로). state.thread가 없으면(experiment: null) 아무것도 하지 않는다.
import { TAU, clamp, lerp, easeOutCubic, damp } from '../core/math.js';
import { glowSprite } from './particles.js';
import { starSprite } from './golden.js';
import { MB_BODY } from './mobArt.js';
import { vxBoom } from './vfxArt.js';
import { addFlash, addTrauma } from './camera.js';
import { pfArrowHead, pfFont, pfLabel, pfTextSprite } from './practiceFx.js';
import { rxCrystalSprite, rxFlameSprite, rxFusedColor, rxPutFlame, rxSnowSprite } from './rosterFx.js';
import { sgInfused } from './signatureFx.js';

const THR_MINT = [159, 240, 220];
const THR_MINT_DEEP = [70, 205, 190];
const THR_CORE = [236, 255, 248];
const THR_GOLD = [255, 212, 90];
const THR_GOLD_DEEP = [255, 170, 50];
const THR_HOT = [255, 246, 196];
const THR_KIND_COLOR = { snare: '#9ff0dc', ember: '#ff9a4a', pull: '#cdb8ff', spiral: '#ffe08a' };
const THR_KILL_CAUSES = new Set(['loop', 'snare', 'ember', 'pull', 'spiral', 'wrap', 'emberRing', 'star']);
// 몸 크기는 mobArt의 MB_BODY(가운데 높이 · 테 반지름). 우두머리(enemy.elite)는 ×1.6
function thrBodyScale(e) {
  return e.elite ? 1.6 : 1;
}
// "×N" 글자는 수마다 한 번만 만든다(매 프레임 문자열을 새로 만들지 않게)
const thrBadgeText = [];
function thrBadge(n) {
  return thrBadgeText[n] || (thrBadgeText[n] = `×${n}`);
}

// v0.19 다올 빛실(silk) 단계별 빛깔: 1 = 박하빛, 2 = 산호빛 번짐(타기 시작), 3 = 주황 번짐 + 금빛 줄(뜨겁게), 진화(별 실타래) = 보랏빛 번짐 + 금빛 줄 + 별.
// deep = 바깥 번짐, mid = 가운데 띠, core = 심, w = 굵기 배율, bead = 흐르는 구슬 빛
const THR_SILK = [
  { deep: THR_MINT_DEEP, mid: THR_MINT, core: THR_CORE, w: 1, bead: '#9ff0dc' },
  { deep: [255, 128, 100], mid: [196, 240, 206], core: [255, 248, 232], w: 1.08, bead: '#ffb48a' },
  { deep: [255, 100, 40], mid: [255, 200, 96], core: [255, 252, 236], w: 1.18, bead: '#ffc860' },
  { deep: [168, 118, 255], mid: [255, 214, 120], core: [255, 250, 236], w: 1.12, bead: '#ffe08a' },
];
const THR_ZAP_DASH = [6, 10]; // 번개 장판 테두리 전기 점선(프레임마다 배열을 새로 만들지 않게)
const THR_NO_DASH = [];
// 장판 생김새: fill = 바깥에서 안으로 세 단, edge = 어두운 테 · 진한 띠 · 밝은 심
const THR_FIELD = Object.freeze({
  fire: Object.freeze({ fill: ['#a83a18', '#f0702a', '#ffb450'], edge: ['#4a140e', '#ff7a2c', '#ffd98a'] }),
  sea: Object.freeze({ fill: ['#a02812', '#f0521c', '#ffa03c'], edge: ['#4a140e', '#f0501c', '#ffd98a'] }),
  zap: Object.freeze({ fill: ['#3a2f9c', '#6a5cf0', '#a8a0ff'], edge: ['#1a1450', '#8a7cff', '#f0ecff'] }),
  ice: Object.freeze({ fill: ['#235f94', '#4fa8e8', '#a4dcff'], edge: ['#123a5c', '#7cd0ff', '#f4fcff'] }),
  gold: Object.freeze({ edge: ['#5c340a', '#ffc53a', '#fffbe0'] }),
});
// 두 수로 만드는 0~1 고정 난수(번개 장판의 지직이는 자리를 할당 없이 정한다)
function thrHash(a, b) {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

// 빛실 팔레트: 다올(weaver)만 단계·진화를 따른다(옛 실험 thread는 박하빛 그대로)
function thrSilk(state) {
  if (!state || state.experiment !== 'weaver') return THR_SILK[0];
  if (state.cards && state.cards.evolved && state.cards.evolved.silk) return THR_SILK[3];
  const level = (state.cards && state.cards.owned && state.cards.owned.silk) || 1;
  return THR_SILK[Math.min(3, Math.max(1, level)) - 1];
}

function thrMix(a, b, k) {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}
function thrRgba(c, alpha) {
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha < 0 ? 0 : alpha > 1 ? 1 : alpha})`;
}

// 6갈래 빛줄기 한 가닥: 뿌리가 가장 밝고 끝으로 갈수록 옅어진다(가로 방향 미리 굽기).
let thrBeamCache = null;
function thrBeamSprite() {
  if (thrBeamCache) return thrBeamCache;
  const w = 256;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  // 바깥 빛(세로로 퍼진 후광)
  const halo = c.createLinearGradient(0, 0, 0, h);
  halo.addColorStop(0, 'rgba(255,200,90,0)');
  halo.addColorStop(0.5, 'rgba(255,214,120,0.55)');
  halo.addColorStop(1, 'rgba(255,200,90,0)');
  c.fillStyle = halo;
  c.fillRect(0, 0, w, h);
  // 심(밝은 중심선)
  const core = c.createLinearGradient(0, h * 0.34, 0, h * 0.66);
  core.addColorStop(0, 'rgba(255,250,224,0)');
  core.addColorStop(0.5, 'rgba(255,252,236,1)');
  core.addColorStop(1, 'rgba(255,250,224,0)');
  c.fillStyle = core;
  c.fillRect(0, h * 0.34, w, h * 0.32);
  // 길이 방향으로 끝이 사라지게
  c.globalCompositeOperation = 'destination-in';
  const fade = c.createLinearGradient(0, 0, w, 0);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(0.55, 'rgba(0,0,0,0.85)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = fade;
  c.fillRect(0, 0, w, h);
  thrBeamCache = canvas;
  return canvas;
}

// 닫힌 도형의 둘레 누적 길이 [0, l1, l1+l2, ..., total]
function thrPerimeter(poly) {
  const n = poly.length;
  const cum = new Float32Array(n + 1);
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    cum[i + 1] = cum[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  return cum;
}

// 둘레의 [s0, s1] 구간만 경로로 만든다(불꽃이 도는 꼬리 선).
function thrPathRange(c, poly, cum, s0, s1) {
  const n = poly.length;
  const total = cum[n];
  if (n < 2 || total <= 0) return;
  s0 = clamp(s0, 0, total);
  s1 = clamp(s1, 0, total);
  if (s1 - s0 < 0.01) return;
  let i = 0;
  while (i < n - 1 && cum[i + 1] < s0) i++;
  let a = poly[i];
  let b = poly[(i + 1) % n];
  let seg = cum[i + 1] - cum[i] || 1e-6;
  let u = (s0 - cum[i]) / seg;
  c.moveTo(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u);
  for (;;) {
    a = poly[i];
    b = poly[(i + 1) % n];
    seg = cum[i + 1] - cum[i] || 1e-6;
    if (cum[i + 1] >= s1 || i >= n - 1) {
      u = clamp((s1 - cum[i]) / seg, 0, 1);
      c.lineTo(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u);
      break;
    }
    c.lineTo(b.x, b.y);
    i++;
  }
}

const thrAt = { x: 0, y: 0 };
function thrPointAt(poly, cum, s) {
  const n = poly.length;
  const total = cum[n];
  s = clamp(s, 0, total);
  let i = 0;
  while (i < n - 1 && cum[i + 1] < s) i++;
  const a = poly[i];
  const b = poly[(i + 1) % n];
  const u = clamp((s - cum[i]) / (cum[i + 1] - cum[i] || 1e-6), 0, 1);
  thrAt.x = a.x + (b.x - a.x) * u;
  thrAt.y = a.y + (b.y - a.y) * u;
  return thrAt;
}

function thrPoly(c, poly) {
  c.moveTo(poly[0].x, poly[0].y);
  for (let i = 1; i < poly.length; i++) c.lineTo(poly[i].x, poly[i].y);
  c.closePath();
}

export function createThreadFx({ ctx, camera, particles }) {
  let clock = 0;
  let nearK = 0; // 부드럽게 따라가는 near(0~1)
  let guideK = 0;
  let guideShape = null;
  const guideAt = { x: 0, y: 0, r: 0 }; // 점선 원 안내 자리(0.25초마다 바뀌는 무게중심을 부드럽게 따라간다)
  // 미리 보기 배지: 0.066초마다 갱신되는 값을 깜빡이지 않게 잠깐 붙잡고, 자리는 부드럽게 따라간다.
  let badgeK = 0;
  let badgeN = 0;
  let badgeHold = 0;
  let badgePop = 0;
  const badge = { x: 0, y: 0, nx: 0, ny: 0 }; // 배지 자리, 이음매(닫을 점) 자리
  const snaps = []; // 끊어지는 실(빛실 방패) {pts, t}
  const loops = []; // 닫힘 연출
  const pulls = []; // 당김 고리 끌림 선
  const rings = new Map(); // 불씨 고리 id → {poly, cum, cx, cy, r, until, ended}
  const bursts = []; // 별 폭발 한 번(sweep)
  const wraps = []; // 보스 감기
  const lights = []; // 짧은 빛 {x, y, r, t, max, warm}
  let silkSpawn = 0; // v0.19 타는 빛실 불티(누적 수)

  // 쓰는 빛 스프라이트를 미리 구워 첫 사용 프레임의 끊김을 막는다.
  for (const color of ['#9ff0dc', '#ffd45a', '#fff0b0', '#ff9a4a', '#cdb8ff', '#ffe08a', '#e8fff8', '#ff7a30']) glowSprite(color);
  glowSprite('#9ff0dc', 128);
  glowSprite('#ffd45a', 128);
  thrBeamSprite();
  for (let i = 0; i < 6; i++) starSprite('gold', i);

  function reset() {
    nearK = 0;
    guideK = 0;
    guideShape = null;
    badgeK = 0;
    badgeN = 0;
    badgeHold = 0;
    badgePop = 0;
    snaps.length = 0;
    loops.length = 0;
    pulls.length = 0;
    rings.clear();
    bursts.length = 0;
    wraps.length = 0;
    lights.length = 0;
    silkSpawn = 0;
  }

  function addLightFlash(x, y, r, life, warm) {
    lights.push({ x, y, r, t: 0, max: life, warm });
  }

  // ── 사건 → 연출 ──
  function handle(event, state) {
    const p = particles;
    switch (event.type) {
      case 'loopClosed': {
        closeLoop(event, state);
        return true;
      }
      case 'loopPull': {
        if (!event.poly || event.poly.length < 3) return true;
        pulls.push({ poly: event.poly, cum: thrPerimeter(event.poly), cx: event.cx, cy: event.cy, t: 0, dur: event.dur || 0.6 });
        p.spawn({ kind: 'glow', x: event.cx, y: event.cy, size: 26, life: 0.25, color: '#cdb8ff' });
        addTrauma(camera, 0.12);
        return true;
      }
      case 'emberRing': {
        addRing(event, state);
        // 불이 붙는 순간: 둘레를 따라 불티가 솟는다
        const poly = event.poly || [];
        for (let i = 0; i < poly.length; i += 2) p.spawn({ kind: 'glow', x: poly[i].x, y: poly[i].y, vx: 0, vy: -30, size: 7, life: 0.5, color: '#ff9a4a', gravity: -50 });
        addLightFlash(event.cx, event.cy, (event.r || 70) * 1.4, 0.4, '#ff8a3d');
        return true;
      }
      case 'emberRingEnd': {
        const ring = rings.get(event.id);
        if (ring) endRing(ring);
        return true;
      }
      case 'starBurst': {
        const sweep = event.sweep || 1;
        const base = event.base ?? event.angle ?? (-Math.PI / 2 + (sweep === 2 ? Math.PI / 6 : 0));
        bursts.push({ x: event.x, y: event.y, t: 0, dur: 0.5, rays: event.rays || 6, len: event.length || 280, width: event.width || 36, base, sweep });
        p.spawn({ kind: 'glow', x: event.x, y: event.y, size: 70, life: 0.22, color: '#fff0b0' });
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 8, endSize: 60, life: 0.3, color: '#ffe08a', width: 5 });
        p.burst(event.x, event.y, 14, { kind: 'spark', color: '#ffe08a', speed: 520, life: 0.35, size: 2.8 });
        for (let i = 0; i < 6; i++) {
          const a = base + (i * TAU) / 6;
          p.spawn({ kind: 'image', image: starSprite('gold', i % 6), x: event.x + Math.cos(a) * 40, y: event.y + Math.sin(a) * 40, vx: Math.cos(a) * 330, vy: Math.sin(a) * 330, size: 9, endSize: 2, life: 0.5, drag: 3 });
        }
        addLightFlash(event.x, event.y, 220, 0.5, '#ffd45a');
        addFlash(camera, sweep === 1 ? 0.28 : 0.2, '#ffe9a8');
        addTrauma(camera, 0.42);
        if (event.wrap || thrSilk(state) === THR_SILK[3]) {
          // v0.19 별 실타래(다올 빛실 진화, event.wrap): 금빛 별 폭발에 보랏빛 별고리와 별 조각을 더한다(빛실 빛깔과 같은 보랏빛·금빛)
          p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 14, endSize: 120, life: 0.45, color: '#d8b0ff', width: 4, delay: 0.04 });
          for (let i = 0; i < 8; i++) {
            const a = base + Math.PI / 6 + (i * TAU) / 8;
            p.spawn({ kind: 'image', image: starSprite(i % 2 ? 'gold' : 'silver', i % 6), x: event.x, y: event.y, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240, size: 8, endSize: 1, life: 0.6, drag: 2.6 });
          }
        }
        return true;
      }
      case 'bossWrapped': {
        const second = (event.count || 1) >= 2;
        wraps.push({ x: event.x, y: event.y - 44, t: 0, dur: second ? 0.75 : 0.55, second });
        p.burst(event.x, event.y - 44, second ? 40 : 24, { kind: 'spark', color: second ? '#ffd45a' : '#9ff0dc', speed: 380, life: 0.45, size: 2.6 });
        p.spawn({ kind: 'glow', x: event.x, y: event.y - 44, size: second ? 130 : 90, life: 0.3, color: second ? '#fff0b0' : '#e8fff8' });
        addLightFlash(event.x, event.y - 44, 200, 0.45, second ? '#ffd45a' : '#9ff0dc');
        addFlash(camera, second ? 0.3 : 0.16, second ? '#ffe9a8' : '#c8fff0');
        addTrauma(camera, second ? 0.7 : 0.45);
        return true;
      }
      case 'threadSnap': {
        // 빛실 방패: 하트 대신 실이 끊어졌다. 실이 마디마디 끊어지며 불티로 흩어진다(그리던 고리를 잃는 감각).
        const pts = event.points || [];
        if (pts.length >= 2) snaps.push({ pts, t: 0 });
        for (let i = 0; i < pts.length; i++) {
          const a = Math.random() * TAU;
          p.spawn({ kind: 'spark', x: pts[i].x, y: pts[i].y, vx: Math.cos(a) * 110, vy: Math.sin(a) * 110 - 30, size: 2.2, life: 0.3, color: i % 3 === 0 ? '#e8fff8' : '#9ff0dc' });
          if (i % 2 === 0) p.spawn({ kind: 'glow', x: pts[i].x, y: pts[i].y, vx: (Math.random() - 0.5) * 40, vy: -30, size: 4.5, life: 0.65, color: '#9ff0dc', gravity: 150, drag: 1.2 });
        }
        addTrauma(camera, 0.22);
        return true;
      }
      case 'threadShield': {
        // 피오 둘레 짧은 섬광(실이 대신 맞아 줬다)
        const x = event.x;
        const y = event.y - 22;
        p.spawn({ kind: 'ring', x, y, size: 10, endSize: 54, life: 0.34, color: '#e8fff8', width: 4 });
        p.spawn({ kind: 'glow', x, y, size: 48, life: 0.24, color: '#9ff0dc' });
        p.burst(x, y, 12, { kind: 'spark', color: '#e8fff8', speed: 220, life: 0.3, size: 2.2 });
        addLightFlash(x, y, 120, 0.3, '#9ff0dc');
        addFlash(camera, 0.12, '#d8fff4');
        return true;
      }
      default:
        return false;
    }
  }

  function closeLoop(event, state) {
    const p = particles;
    const poly = event.poly && event.poly.length >= 3 ? event.poly : null;
    const chain = Math.max(1, event.chain || 1);
    const gold = Boolean(event.gold);
    const kind = event.kind || 'snare';
    const pw = (1 + 0.14 * Math.min(7, chain - 1)) * (gold ? 1.35 : 1);
    const accent = gold ? '#ffd45a' : THR_KIND_COLOR[kind] || THR_KIND_COLOR.snare;
    const cx = event.cx;
    const cy = event.cy;
    const r = Math.max(30, event.r || 60);
    if (poly) {
      loops.push({ poly, cum: thrPerimeter(poly), cx, cy, r, t: 0, chain, gold, kind, pw, sparkAt: 0, spiral: Math.random() * TAU });
    }
    // 중심에서 퍼지는 고리 + 섬광
    p.spawn({ kind: 'ring', x: cx, y: cy, size: r * 0.15, endSize: r * 1.15, life: 0.42, color: accent, width: 4 + pw * 2 });
    p.spawn({ kind: 'glow', x: cx, y: cy, size: r * (0.6 + pw * 0.12), life: 0.3, color: gold ? '#ffd45a' : '#e8fff8', alpha: gold ? 0.7 : 1 });
    // 안쪽 반짝임: 고리 안 임의의 점에서 불티가 튄다(처치 수만큼)
    const kills = Math.max(0, event.kills || 0);
    const n = Math.min(16, 3 + Math.round(kills * 1.2));
    if (poly) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const v of poly) { minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x); minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y); }
      for (let i = 0; i < n; i++) {
        const x = lerp(minX, maxX, Math.random());
        const y = lerp(minY, maxY, Math.random());
        const ox = x - cx;
        const oy = y - cy;
        if (ox * ox + oy * oy > r * r * 1.1) continue; // 대충 고리 안(원 근사)
        p.burst(x, y, 3, { kind: 'spark', color: accent, speed: 160 * pw, life: 0.32, size: 2.2 });
        p.spawn({ kind: 'glow', x, y, vy: -30, size: 6 * pw, life: 0.5, color: gold ? '#ffd45a' : '#fff0b0', gravity: -40, delay: Math.random() * 0.12 });
      }
    }
    // 종류별 포인트: 불씨 = 불티가 솟는다, 당김 = 안으로 접혔다 터진다, 달팽이 = 별
    if (kind === 'ember') p.burst(cx, cy, 14, { kind: 'glow', color: '#ff8a3d', speed: 120, life: 0.7, size: 6, gravity: -90 });
    if (kind === 'pull') p.burst(cx, cy, 22, { kind: 'spark', color: '#cdb8ff', speed: 460, life: 0.4, size: 2.8 });
    if (kind === 'spiral' || gold || chain >= 3) {
      const stars = Math.min(14, 5 + chain + (gold ? 4 : 0));
      for (let i = 0; i < stars; i++) {
        const a = Math.random() * TAU;
        const d = Math.random() * r * 0.8;
        p.spawn({ kind: 'image', image: starSprite(gold ? 'gold' : 'warm', i % 6), x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90 - 40, size: 7 + Math.random() * 6, endSize: 0, life: 0.5 + Math.random() * 0.4, delay: Math.random() * 0.2, drag: 2 });
      }
    }
    if (chain >= 2) {
      p.spawn({ kind: 'text', text: `${chain}연속`, x: cx, y: cy - 8, size: 16 + Math.min(10, chain * 1.4), life: 1.0, color: chain >= 4 || gold ? '#ffd45a' : '#e8fff8', additive: false });
    }
    addLightFlash(cx, cy, r * 1.5, gold ? 0.6 : 0.4, gold ? '#ffd45a' : accent);
    addFlash(camera, clamp(0.1 + 0.04 * chain + (gold ? 0.22 : 0), 0, 0.55), gold ? '#ffe9a8' : kind === 'pull' ? '#e6dcff' : '#d8fff4');
    addTrauma(camera, clamp(0.16 + 0.04 * chain + (gold ? 0.28 : 0), 0, 0.8));
  }

  function addRing(event, state) {
    if (!event.poly || event.poly.length < 3) return;
    // v0.18 다올 장판 무기: ice·zap 단계(사건·상태 고리 모두 같은 이름으로 실려 온다)
    rings.set(event.id, { id: event.id, poly: event.poly, cum: thrPerimeter(event.poly), cx: event.cx, cy: event.cy, r: event.r || 70, until: event.until, born: clock, ended: 0, spawn: 0, ice: event.ice || 0, zap: event.zap || 0 });
  }

  function endRing(ring) {
    if (ring.ended) return;
    ring.ended = 0.4; // 0.4초 동안 꺼진다
    const p = particles;
    const poly = ring.poly;
    for (let i = 0; i < poly.length; i += 2) {
      p.burst(poly[i].x, poly[i].y, 2, { kind: 'spark', color: '#ff9a4a', speed: 120, life: 0.3, size: 2 });
      p.spawn({ kind: 'smoke', x: poly[i].x, y: poly[i].y, vy: -30, size: 5, endSize: 11, life: 0.6, color: 'rgba(60,40,36,0.4)', additive: false });
    }
  }

  // 킬 강조: 올가미로 쓰러진 적 자리에 실 색 불꽃을 얹는다(처치 입자는 렌더러가 이미 그렸다).
  function onKill(event) {
    if (!THR_KILL_CAUSES.has(event.cause)) return false;
    const p = particles;
    const warm = event.cause === 'ember' || event.cause === 'emberRing';
    p.spawn({ kind: 'glow', x: event.x, y: event.y - 14, size: 22, life: 0.22, color: warm ? '#ff9a4a' : '#fff0b0' });
    p.burst(event.x, event.y - 14, 3, { kind: 'spark', color: warm ? '#ffb45a' : '#9ff0dc', speed: 200, life: 0.3, size: 2.2 });
    return true;
  }

  // ── 갱신 ──
  function update(dt, state, busy = 0) {
    clock += dt;
    const th = state && state.thread;
    const p = particles;
    nearK += ((th ? th.near || 0 : 0) - nearK) * Math.min(1, dt * 18);
    const wantGuide = th && th.guide ? 1 : 0;
    if (wantGuide) {
      const g = th.guide;
      if (!guideShape) {
        guideAt.x = g.x;
        guideAt.y = g.y;
        guideAt.r = g.r;
      } else {
        guideAt.x = damp(guideAt.x, g.x, 4, dt);
        guideAt.y = damp(guideAt.y, g.y, 4, dt);
        guideAt.r = damp(guideAt.r, g.r, 4, dt);
      }
      guideShape = guideAt;
    }
    guideK += (wantGuide - guideK) * Math.min(1, dt * 5);
    if (guideK < 0.01 && !wantGuide) guideShape = null;
    // 미리 보기 배지: 닫을 이음매에서 피오 반대쪽으로 비켜 위에 뜬다(피오·안에 든 적을 가리지 않게)
    const pv = th && th.preview;
    if (pv && pv.count > 0 && state.phase === 'playing') {
      const pl = state.player;
      if (pv.count > badgeN || badgeK < 0.05) badgePop = 1;
      badgeN = pv.count;
      let dx = pv.x - pl.x;
      let dy = pv.y - pl.y;
      const d = Math.hypot(dx, dy) || 1;
      dx /= d;
      dy /= d;
      const tx = pv.x + dx * 24;
      const ty = pv.y + dy * 14 - 34;
      if (badgeK < 0.05) {
        badge.x = tx;
        badge.y = ty;
        badge.nx = pv.x;
        badge.ny = pv.y;
      } else {
        badge.x = damp(badge.x, tx, 16, dt);
        badge.y = damp(badge.y, ty, 16, dt);
        badge.nx = damp(badge.nx, pv.x, 22, dt);
        badge.ny = damp(badge.ny, pv.y, 22, dt);
      }
      badgeHold = 0.14;
    } else {
      badgeHold -= dt;
    }
    const wantBadge = badgeHold > 0 ? 1 : 0;
    badgeK += (wantBadge - badgeK) * Math.min(1, dt * (wantBadge ? 16 : 9));
    badgePop = Math.max(0, badgePop - dt * 6);
    for (let i = snaps.length - 1; i >= 0; i--) {
      snaps[i].t += dt;
      if (snaps[i].t > 0.45) snaps.splice(i, 1);
    }
    // v0.19 타는 빛실(다올 빛실 2·3단계): 빛실을 따라 불티가 오른다. 별 실타래(진화)는 작은 별이 반짝이며 떠오른다.
    if (th && th.points && th.points.length > 4 && state.experiment === 'weaver') {
      const silk = thrSilk(state);
      if (silk !== THR_SILK[0]) {
        silkSpawn += dt * (silk === THR_SILK[2] ? 16 : silk === THR_SILK[3] ? 10 : 8) * (1 - busy * 0.6);
        while (silkSpawn >= 1) {
          silkSpawn -= 1;
          const pt = th.points[Math.floor(Math.random() * th.points.length)];
          if (silk === THR_SILK[3]) p.spawn({ kind: 'image', image: starSprite('gold', Math.floor(Math.random() * 6)), x: pt.x, y: pt.y, vx: 0, vy: -24, size: 4 + Math.random() * 2, endSize: 0, life: 0.6, drag: 1 });
          else p.spawn({ kind: 'spark', x: pt.x + (Math.random() - 0.5) * 6, y: pt.y, vx: (Math.random() - 0.5) * 16, vy: -50 - Math.random() * 40, size: 2, life: 0.35 + Math.random() * 0.2, color: Math.random() < 0.5 ? '#ffb45a' : '#ff7a50', drag: 1 });
        }
      }
    }

    for (let i = loops.length - 1; i >= 0; i--) {
      const L = loops[i];
      const t0 = L.t;
      L.t += dt;
      if (L.t > 0.9) { loops.splice(i, 1); continue; }
      // 불꽃 머리에서 불티가 계속 튄다
      if (t0 < 0.25) {
        const total = L.cum[L.poly.length];
        const kk = Math.min(1, L.t / 0.25);
        const head = thrPointAt(L.poly, L.cum, total * kk);
        const count = (2 + Math.min(4, L.chain)) * (1 - busy * 0.4);
        for (let s = 0; s < count; s++) {
          const a = Math.random() * TAU;
          const sp = 90 + Math.random() * 150;
          p.spawn({ kind: 'spark', x: head.x, y: head.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: 2.2, life: 0.24 + Math.random() * 0.12, color: L.gold ? '#ffe08a' : '#e8fff8' });
        }
      }
    }
    for (let i = pulls.length - 1; i >= 0; i--) {
      pulls[i].t += dt;
      addTrauma(camera, dt * 0.5);
      if (pulls[i].t > pulls[i].dur) pulls.splice(i, 1);
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      bursts[i].t += dt;
      if (bursts[i].t > bursts[i].dur) bursts.splice(i, 1);
    }
    for (let i = wraps.length - 1; i >= 0; i--) {
      wraps[i].t += dt;
      if (wraps[i].t > wraps[i].dur) wraps.splice(i, 1);
    }
    for (let i = lights.length - 1; i >= 0; i--) {
      lights[i].t += dt;
      if (lights[i].t > lights[i].max) lights.splice(i, 1);
    }
    // 불씨 고리: 상태(thread.loops)에 남아 있는 것이 기준이다. 사건을 놓쳐도 그려지고, 시간이 다 되면 꺼진다.
    const stateLoops = th && th.loops;
    if (stateLoops) {
      for (const loop of stateLoops) if (!rings.has(loop.id) && loop.poly && loop.until != null) addRing(loop, state);
    }
    const now = state ? state.t : 0;
    for (const [id, ring] of rings) {
      if (ring.ended) {
        ring.ended -= dt;
        if (ring.ended <= 0) rings.delete(id);
        continue;
      }
      if (ring.until != null && now >= ring.until) { endRing(ring); continue; }
      if (stateLoops && ring.born < clock - 0.3 && !stateLoops.some(loop => loop.id === id)) { endRing(ring); continue; }
      // 타오르는 불꽃(둘레 길이에 비례해 가볍게)
      const total = ring.cum[ring.poly.length];
      ring.spawn += dt * (total / 22) * (1 - busy * 0.5);
      while (ring.spawn >= 1) {
        ring.spawn -= 1;
        const q = thrPointAt(ring.poly, ring.cum, Math.random() * total);
        p.spawn({ kind: 'glow', x: q.x, y: q.y, vx: (Math.random() - 0.5) * 14, vy: -26 - Math.random() * 24, size: 5 + Math.random() * 4, life: 0.5 + Math.random() * 0.3, color: Math.random() < 0.3 ? '#ffd27a' : '#ff8a3d', gravity: -30, drag: 1.4 });
      }
    }
  }

  // ── 조명 ──
  function addLights(lighting, state) {
    const th = state && state.thread;
    if (th && th.points && th.points.length > 1) {
      // 실을 따라 작은 구멍을 내 어둠 속에서 길이 보이게 한다(약 44마다, 최대 14개: 구멍만이라 싸다)
      const pts = th.points;
      const n = pts.length;
      let last = -999;
      let used = 0;
      for (let i = 0; i < n && used < 14; i++) {
        const d = pts[i].d ?? i * 6;
        if (d - last < 44) continue;
        last = d;
        used++;
        lighting.add(pts[i].x, pts[i].y - 2, 40, 0.35 + 0.4 * (i / n));
      }
      if (nearK > 0.02 && th.nearX != null) lighting.add(th.nearX, th.nearY - 2, 70, 0.6 * nearK, '#ffd45a', 0.26 * nearK);
    }
    for (const light of lights) {
      const k = 1 - light.t / light.max;
      lighting.add(light.x, light.y - 8, light.r, k, light.warm, 0.3 * k);
    }
    for (const ring of rings.values()) {
      const k = ring.ended ? ring.ended / 0.4 : 1;
      const poly = ring.poly;
      // 둘레에는 구멍만(싸다), 따뜻한 번짐은 중심 한 곳만(전체 해상도 가산은 비싸다)
      const stepN = Math.max(1, Math.ceil(poly.length / 5));
      for (let i = 0; i < poly.length; i += stepN) lighting.add(poly[i].x, poly[i].y - 6, 46, 0.55 * k);
      lighting.add(ring.cx, ring.cy - 4, ring.r * 1.15, 0.75 * k, ring.zap && !state.cards?.owned?.blaze ? '#8a9cff' : '#ff9a50', 0.1 * k); // 장판 바닥이 어둠 막 아래에 있으니 가운데를 밝혀 준다
    }
    for (const b of bursts) lighting.add(b.x, b.y - 4, 160, 1 - b.t / b.dur, '#ffd45a', 0.2 * (1 - b.t / b.dur));
  }

  // ── 인물 아래(땅 위): 실 본체 ──
  // v0.15: 실이 유일한 무기라 어두운 맵·작은 폰 화면에서도 또렷해야 한다. 피오 쪽(새 토막)일수록 굵고 밝다(taper).
  // over=true(조명 위)는 옅은 빛 + 밝은 심만 덮는다(인물 위를 지나도 가볍게).
  // wide = v0.21 빛실 4·5단계 굵기 배율(state.thread.silkWidth: 1.25·1.5, 코어 닿는 폭과 같다)
  function ribbon(pts, head, near, over, silk = THR_SILK[0], wide = 1) {
    const n = pts.length;
    const bands = Math.min(5, Math.max(1, n - 1));
    const pulse = near > 0.6 ? 1 + 0.25 * Math.sin(clock * 18) : 1;
    for (let b = 0; b < bands; b++) {
      const i0 = Math.floor((b * (n - 1)) / bands);
      const i1 = Math.floor(((b + 1) * (n - 1)) / bands);
      const age = 0.3 + 0.7 * ((b + 1) / bands);
      const taper = (0.7 + 0.5 * ((b + 1) / bands)) * silk.w * wide;
      const heat = clamp(near * (0.4 + 0.6 * ((b + 1) / bands)), 0, 1);
      const halo = thrMix(silk.deep, THR_GOLD_DEEP, heat);
      const core = thrMix(silk.core, THR_HOT, heat);
      ctx.beginPath();
      ctx.moveTo(pts[i0].x, pts[i0].y);
      for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(pts[i].x, pts[i].y);
      if (b === bands - 1 && head) ctx.lineTo(head.x, head.y);
      if (!over) {
        ctx.strokeStyle = `rgba(28,14,40,${0.55 * age})`;
        ctx.lineWidth = 8.4 * pulse * taper;
        ctx.stroke();
        ctx.strokeStyle = thrRgba(thrMix(halo, thrMix(silk.mid, THR_GOLD, heat), 0.55), 0.95 * age);
        ctx.lineWidth = 5 * pulse * taper;
        ctx.stroke();
        ctx.strokeStyle = thrRgba(core, 0.95 * age);
        ctx.lineWidth = 1.8 * taper;
        ctx.stroke();
      } else {
        // 조명 위에는 심만 한 번 더(어두운 데서도 실이 끊겨 보이지 않게)
        ctx.strokeStyle = thrRgba(core, 0.8 * age);
        ctx.lineWidth = 1.7 * taper;
        ctx.stroke();
      }
    }
  }

  function drawUnder(state) {
    const th = state.thread;
    if (rings.size) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const ring of rings.values()) drawRingFloor(ring, state);
      ctx.restore();
    }
    if (!th || !th.points || th.points.length < 2 || rxFusedColor(state, 'silk')) return; // 가시덩굴은 evoFx.js
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ribbon(th.points, state.player, nearK, false, thrSilk(state), th.silkWidth || 1);
    ctx.restore();
  }

  // ── 조명 위(월드): 실의 심, 반짝이는 구슬, 닫힘 예고, 불씨 고리, 안내 원 ──
  function drawWorld(state, busy = 0) {
    const th = state.thread;
    if (!th && !rings.size) return;
    const pl = state.player;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (th && th.points && th.points.length > 1) {
      const pts = th.points;
      const n = pts.length;
      const silk = thrSilk(state);
      const vine = Boolean(rxFusedColor(state, 'silk')); // 가시덩굴(evoFx.js)이면 실과 구슬은 그리지 않는다
      if (!vine) ribbon(pts, pl, nearK, true, silk, th.silkWidth || 1);
      // 흐르는 구슬: 머리 쪽으로 흐르는 반짝임(빛실 단계마다 빛깔이 달라지고, 별 실타래는 별이 흐른다)
      const mintGlow = glowSprite(silk.bead);
      const goldGlow = glowSprite('#ffd45a');
      const starBeads = silk === THR_SILK[3];
      const starFrame = Math.floor(clock * 12) % 6;
      let last = -999;
      let used = 0;
      for (let i = 0; i < n && used < 26 && !vine; i++) {
        const d = pts[i].d ?? i * 6;
        if (d - last < 26) continue;
        last = d;
        used++;
        const age = 0.3 + 0.7 * (i / n);
        const flow = 0.5 + 0.5 * Math.sin(d * 0.11 - clock * 8);
        const size = 4.6 + flow * 3.4;
        ctx.globalAlpha = age * (0.35 + 0.55 * flow);
        if (starBeads && (used & 1)) ctx.drawImage(starSprite('gold', (starFrame + used) % 6), pts[i].x - size * 1.1, pts[i].y - size * 1.1, size * 2.2, size * 2.2);
        else ctx.drawImage(nearK > 0.5 ? goldGlow : mintGlow, pts[i].x - size, pts[i].y - size, size * 2, size * 2);
      }
      ctx.globalAlpha = 1;
      // 머리(피오 발치) 빛
      const hs = 11 + nearK * 8 + Math.sin(clock * 9) * 1.5;
      ctx.globalAlpha = 0.5;
      ctx.drawImage(mintGlow, pl.x - hs, pl.y - hs, hs * 2, hs * 2);
      if (nearK > 0.02) {
        ctx.globalAlpha = nearK * 0.55;
        ctx.drawImage(goldGlow, pl.x - hs * 1.3, pl.y - hs * 1.3, hs * 2.6, hs * 2.6);
      }
      ctx.globalAlpha = 1;
      // 닫힘 예고: 후보점이 금색으로 달아오르고 이음매가 맥박친다
      if (nearK > 0.03 && th.nearX != null) {
        const nx = th.nearX;
        const ny = th.nearY;
        const beat = 0.5 + 0.5 * Math.sin(clock * (10 + nearK * 10));
        // 머리 ↔ 후보점 다리
        ctx.strokeStyle = thrRgba(THR_GOLD, nearK * 0.85);
        ctx.lineWidth = 2 + nearK * 2.5;
        ctx.beginPath();
        ctx.moveTo(pl.x, pl.y);
        ctx.lineTo(nx, ny);
        ctx.stroke();
        ctx.strokeStyle = thrRgba(THR_HOT, nearK * 0.9);
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // 후보점 이음매: 안으로 조여드는 고리 + 맥박치는 빛
        const joint = 15 + beat * 8 * (0.5 + nearK);
        ctx.globalAlpha = 0.3 + 0.3 * nearK;
        ctx.drawImage(goldGlow, nx - joint * 1.6, ny - joint * 1.6, joint * 3.2, joint * 3.2);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = thrRgba(THR_HOT, 0.5 + 0.5 * nearK);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(nx, ny, lerp(30, 9, nearK) + beat * 2, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = thrRgba(THR_GOLD, 0.9);
        ctx.beginPath();
        ctx.arc(nx, ny, 4 + beat * 1.6, 0, TAU);
        ctx.fill();
        if (nearK > 0.55) {
          ctx.globalAlpha = (nearK - 0.55) / 0.45;
          const ss = 11 + beat * 4;
          ctx.drawImage(starSprite('gold', Math.floor(clock * 14) % 6), nx - ss, ny - ss, ss * 2, ss * 2);
          ctx.globalAlpha = 1;
        }
      }
    }
    if (th) {
      drawPreviewWorld(state);
      drawTangled(state);
    }
    // 불씨 고리: 땅에서 타는 고리. 안에서 느려진 적(emberUntil)은 몸이 달아오른다.
    for (const ring of rings.values()) drawRingTop(ring, state);
    if (rings.size) {
      const ember = glowSprite('#ff7a30');
      for (const e of state.enemies) {
        if (!(e.emberUntil > state.t)) continue;
        const body = MB_BODY[e.kind] || MB_BODY.moth;
        const bs = thrBodyScale(e);
        const s = (16 * (body[1] / 12.5) + 3 * Math.sin(clock * 15 + e.id)) * bs;
        ctx.globalAlpha = 0.32;
        ctx.drawImage(ember, e.x - s, e.y - body[0] * 0.8 * bs - s, s * 2, s * 2);
      }
      ctx.globalAlpha = 1;
    }
    // 점선 원 안내(thread.guide): 천천히 도는 점과 그 위를 달리는 불씨로 "이렇게 그려요"를 보여 준다
    if (guideK > 0.02 && guideShape) drawGuide();
    ctx.restore();
  }

  // 불씨 고리(옛 실험 thread)·다올 장판(weaver). v0.19 다올 불 장판(blaze) 단계: 1 = 주황 채움·보랏빛 불씨,
  // 2 = 더 진한 채움 + 둘레에 선 불꽃 혀, 3 = 가운데 흰 금빛 열기 + 촘촘한 불꽃 혀 + 굵은 테.
  // 불바다(진화) = 검붉은 채움 위로 물결처럼 번지는 불 고리 둘 + 안쪽 곳곳 불꽃(꺼질 때 불 웅덩이는 arsenalFx).
  // 색은 고정 문자열 + globalAlpha(장판마다 매 프레임 색 문자열을 만들지 않는다).
  // 장판 바닥은 인물 아래(drawUnder)에 깔고, 앞쪽 불꽃 혀만 인물 위(drawWorld)에 그린다. 채움이 위에 있으면 적과 다올이 묻힌다.
  function ringLook(ring, state) {
    const left = ring.until != null ? ring.until - state.t : 9;
    const k = ring.ended ? ring.ended / 0.4 : left < 1.5 ? clamp(left / 1.5, 0, 1) * (0.75 + 0.25 * Math.sin(clock * 34)) : 1;
    const poly = ring.poly;
    const field = state.experiment === 'weaver';
    const cards = state.cards;
    const blaze = field && cards && cards.owned ? cards.owned.blaze || 0 : 0;
    const level = Math.min(5, Math.max(1, blaze || 1));
    const sea = field && Boolean(cards && cards.evolved && cards.evolved.blaze);
    // 불 장판 없이 번개나 얼음만 쥐었으면 장판도 그 색이다(전에는 언제나 불그스름한 흙빛이었다)
    const base = !field || blaze || sea ? (sea ? 'sea' : 'fire') : ring.zap ? 'zap' : ring.ice ? 'ice' : 'fire';
    const look = THR_FIELD[base];
    const hot = base === 'fire' || base === 'sea';
    // v0.22 빛을 머금은 동안 장판 가장자리(테·타는 점·불꽃 혀)가 금빛: 같은 그림을 금빛 색·미리 구운 금빛 불꽃으로 그린다
    const gold = field && sgInfused(state);
    return { k, poly, field, level, sea, base, look, hot, gold };
  }
  function drawRingFloor(ring, state) {
    const { k, poly, field, level, sea, base, look, hot, gold } = ringLook(ring, state);
    const edges = gold ? THR_FIELD.gold.edge : look.edge;
    ctx.beginPath();
    thrPoly(ctx, poly);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = (field ? 0.5 : 0.1) * k;
    ctx.fillStyle = look.fill[0];
    ctx.fill();
    ctx.globalAlpha = 1;
    if (field) {
      ctx.save();
      ctx.clip();
      // 안으로 갈수록 밝아지는 세 단(경계가 또렷하다): 빛을 더하지 않아 장판 속의 적이 그대로 보인다
      for (let step = 1; step < 3; step++) {
        const wave = (step === 1 ? 0.84 : 0.55) + 0.03 * Math.sin(clock * 3.4 + ring.cx + step * 1.9);
        ctx.beginPath();
        for (let i = 0; i < poly.length; i++) {
          const m = wave * (1 + 0.035 * Math.sin(i * 1.7 + clock * 4));
          const x = ring.cx + (poly[i].x - ring.cx) * m;
          const y = ring.cy + (poly[i].y - ring.cy) * m;
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.closePath();
        ctx.globalAlpha = (step === 1 ? 0.44 : 0.3 + 0.03 * level) * k;
        ctx.fillStyle = look.fill[step];
        ctx.fill();
      }
      if (hot) {
        // 안쪽 곳곳에 선 불꽃(단계가 오르면 는다)
        const flame = rxFlameSprite(gold);
        const n = Math.min(sea ? 9 : 2 + level, Math.max(2, Math.round(ring.r / (sea ? 14 : 20))));
        for (let i = 0; i < n; i++) {
          const a = i * 2.39996 + ring.id * 0.7;
          const d = ring.r * 0.6 * Math.sqrt((i + 0.4) / n);
          const fh = (sea ? 17 : 13 + (i % 3) * 2) * (0.75 + 0.25 * Math.sin(clock * (11 + i) + i * 2.3)) * k;
          ctx.globalAlpha = 0.95 * k;
          rxPutFlame(ctx, flame, ring.cx + Math.cos(a) * d - fh * 0.33, ring.cy + Math.sin(a) * d * 0.85 - fh * 0.9, fh * 0.66, fh);
        }
      }
      if (sea) {
        // 불바다: 가운데서 바깥으로 번지는 불 물결
        const ph = (clock * 0.7 + ring.cx * 0.01) % 1;
        ctx.lineWidth = 7;
        ctx.strokeStyle = '#ffb45a';
        ctx.globalAlpha = 0.5 * (1 - ph) * k;
        ctx.beginPath();
        ctx.arc(ring.cx, ring.cy, Math.max(1, ring.r * 1.1 * ph), 0, TAU);
        ctx.stroke();
      }
      if (ring.ice) drawFrost(ring, poly, k, state, base === 'ice');
      ctx.restore();
      ctx.beginPath();
      thrPoly(ctx, poly);
    }
    const edge = (sea ? 1.35 : level >= 3 ? 1.2 : 1) * (gold ? 1.15 : 1);
    ctx.lineWidth = 8.4 * edge;
    ctx.globalAlpha = 0.7 * k;
    ctx.strokeStyle = edges[0];
    ctx.stroke();
    ctx.lineWidth = 5 * edge;
    ctx.globalAlpha = k;
    ctx.strokeStyle = edges[1];
    ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.9 * k;
    ctx.strokeStyle = edges[2];
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (field && ring.zap) drawCharge(ring, poly, k, state, base === 'zap');
    if (hot) ringTongues(ring, poly, k, level, sea, gold, false);
  }
  function drawRingTop(ring, state) {
    const { k, poly, level, sea, hot, gold } = ringLook(ring, state);
    if (hot) ringTongues(ring, poly, k, level, sea, gold, true);
  }
  // 둘레에 선 불꽃 혀(3단계·불바다는 촘촘하고 높게). front = 앞쪽(아래) 반만 인물 위에. 머금는 동안 금빛 불꽃
  function ringTongues(ring, poly, k, level, sea, gold, front) {
    const total = ring.cum[poly.length];
    const flame = rxFlameSprite(gold);
    const tongues = Math.min(sea ? 20 : level >= 3 ? 16 : 11, Math.round(total / (sea ? 22 : level >= 3 ? 26 : 34)));
    for (let i = 0; i < tongues; i++) {
      const q = thrPointAt(poly, ring.cum, ((i + 0.5) / tongues) * total);
      if (q.y > ring.cy !== front) continue;
      const fh = (sea ? 19 : level >= 3 ? 17 : 14) * (0.7 + 0.3 * Math.sin(clock * (12 + (i % 4)) + i * 1.9)) * k;
      ctx.globalAlpha = 0.95 * k;
      rxPutFlame(ctx, flame, q.x - fh * 0.33, q.y - fh * 0.9, fh * 0.66, fh);
    }
    ctx.globalAlpha = 1;
  }

  // v0.18 얼음 장판(장판 안쪽, clip 안에서 부른다): 둘레 안쪽을 따라 푸른 서리 띠(굵게 그은 테두리의 안쪽 절반만 남는다)와
  // 얼음 결정이 반짝인다. 주황 불 채움과 바깥 불 테는 그대로라 "불 + 얼음"이 함께 읽힌다.
  // v0.19 단계(ring.ice): 2 = 띠가 굵고 차가운 안개, 3 = 더 굵고 결정이 크다. 눈보라(진화) = 흰 띠 + 안에서 두 겹으로 도는 눈송이.
  function drawFrost(ring, poly, k, state, only = false) {
    const level = Math.min(5, Math.max(1, ring.ice || 1));
    const storm = Boolean(state && state.cards && state.cards.evolved && state.cards.evolved.iceField);
    ctx.globalCompositeOperation = 'source-over';
    ctx.beginPath();
    thrPoly(ctx, poly);
    if (!only && (level >= 2 || storm)) {
      // 차가운 안개(장판 안쪽을 옅게 덮는다)
      ctx.globalAlpha = (storm ? 0.16 : 0.1) * k;
      ctx.fillStyle = '#dff4ff';
      ctx.fill();
    }
    ctx.globalAlpha = (only ? 0.2 : 0.4) * k;
    ctx.strokeStyle = storm ? '#bfe6ff' : '#4fb0ff';
    ctx.lineWidth = 18 + 4 * (level - 1) + (storm ? 6 : 0);
    ctx.stroke();
    ctx.globalAlpha = (0.6 + 0.1 * (level - 1)) * k;
    ctx.strokeStyle = storm ? '#ffffff' : '#d8f2ff';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    // 얼음 결정(장판마다 자리 고정, 하나씩 번갈아 반짝인다)
    const crystal = rxCrystalSprite();
    const n = Math.min(8 + level * 2, Math.max(3, Math.round((ring.r / 15) * (1 + 0.25 * (level - 1)))));
    const big = 1 + 0.14 * (level - 1);
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996 + ring.id * 1.3;
      const d = ring.r * 0.68 * Math.sqrt((i + 0.6) / n);
      const s = (1.25 + 0.3 * ((i * 7) % 3) / 2) * big;
      const x = ring.cx + Math.cos(a) * d;
      const y = ring.cy + Math.sin(a) * d * 0.85;
      ctx.globalAlpha = (0.75 + 0.25 * Math.sin(clock * 3 + i * 2.1)) * k;
      ctx.drawImage(crystal, x - 7 * s, y - 13.5 * s, 14 * s, 16 * s);
    }
    const glint = glowSprite('#e8fff8');
    for (let i = 0; i < n; i++) {
      const tw = Math.sin(clock * (4.2 + level * 0.6) + i * 2.7);
      if (tw < 0.6) continue;
      const a = i * 2.39996 + ring.id * 1.3;
      const d = ring.r * 0.68 * Math.sqrt((i + 0.6) / n);
      const gs = 9 * (tw - 0.6) / 0.4 + 2;
      ctx.globalAlpha = k;
      ctx.drawImage(glint, ring.cx + Math.cos(a) * d - gs, ring.cy + Math.sin(a) * d * 0.85 - 9 - gs, gs * 2, gs * 2);
    }
    if (storm) {
      // 눈보라: 안쪽·바깥쪽 두 겹으로 서로 반대로 도는 눈송이
      const snow = rxSnowSprite();
      for (let i = 0; i < 14; i++) {
        const outer = i % 2;
        const a = (i / 14) * TAU + clock * (outer ? 1.3 : -1.9) + ring.id;
        const rr = ring.r * (outer ? 0.72 : 0.4) * (0.9 + 0.1 * Math.sin(clock * 3 + i));
        const ss = 4.5 + (i % 3) * 1.5;
        ctx.globalAlpha = 0.9 * k;
        ctx.drawImage(snow, ring.cx + Math.cos(a) * rr - ss, ring.cy + Math.sin(a) * rr * 0.8 - ss, ss * 2, ss * 2);
      }
    }
  }

  // v0.18 번개 장판: 테두리를 따라 전기가 흐른다(움직이는 점선 하늘빛 + 푸른 번짐) + 둘레에서 지직이는 작은 전기.
  // v0.19 단계(ring.zap): 2 = 더 빨리 흐르고 지직임 셋, 3 = 안쪽에 둘째 전기 고리 + 지직임 넷. 천둥 장판(진화) = 금빛 전기 + 보랏빛 번짐.
  function drawCharge(ring, poly, k, state, only = false) {
    const level = Math.min(5, Math.max(1, ring.zap || 1));
    const thunder = Boolean(state && state.cards && state.cards.evolved && state.cards.evolved.zapField);
    const total = ring.cum[poly.length];
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (!only) {
      // 불 장판에 얹혔을 때: 테두리를 따라 전기가 흐른다
      ctx.setLineDash(THR_ZAP_DASH);
      ctx.lineDashOffset = -clock * (90 + 40 * (level - 1));
      ctx.globalAlpha = 0.85 * k;
      ctx.strokeStyle = thunder ? '#ffe45a' : '#cfe0ff';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.setLineDash(THR_NO_DASH);
    }
    // 테에서 테로 장판을 가로지르는 번개(잠깐씩 자리를 바꾼다): 어두운 테 · 진한 줄기 · 흰 심
    const flick = Math.floor(clock / 0.09);
    const bolts = Math.min(4, 1 + Math.floor(level / 2) + (thunder ? 1 : 0));
    ctx.beginPath();
    for (let j = 0; j < bolts; j++) {
      const at = thrHash(ring.id * 3 + j, flick + j);
      const from = { ...thrPointAt(poly, ring.cum, at * total) }; // 돌려주는 점은 하나를 돌려쓴다
      const to = thrPointAt(poly, ring.cum, ((at + 0.3 + 0.4 * thrHash(j * 7 + 1, flick)) % 1) * total);
      const steps = Math.max(3, Math.min(8, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / 16)));
      ctx.moveTo(from.x, from.y);
      for (let i = 1; i <= steps; i++) {
        const m = i / steps;
        const off = i === steps ? 0 : 15;
        ctx.lineTo(lerp(from.x, to.x, m) + (thrHash(flick + i, j * 11 + ring.id) - 0.5) * off, lerp(from.y, to.y, m) + (thrHash(j * 5 + i, flick) - 0.5) * off);
      }
    }
    ctx.globalAlpha = 0.6 * k;
    ctx.strokeStyle = thunder ? '#4a2c08' : '#1a1450';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.globalAlpha = k;
    ctx.strokeStyle = thunder ? '#ffd23e' : '#9a8cff';
    ctx.lineWidth = 3.6;
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  // 점선 원 안내(연습 뒤 12초 동안 고리를 못 닫았을 때): 연습 안내와 같은 문법(점선 원 + 화살촉 달린 혜성 + 글자는 drawTop)
  function drawGuide() {
    const g = guideShape;
    const a = guideK * (0.55 + 0.12 * Math.sin(clock * 4));
    ctx.save();
    ctx.lineCap = 'round';
    ctx.setLineDash([0.1, 11]);
    ctx.lineDashOffset = -clock * 14;
    ctx.lineWidth = 3.8;
    ctx.strokeStyle = thrRgba(THR_CORE, a);
    ctx.beginPath();
    ctx.arc(g.x, g.y, g.r, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = thrRgba(THR_MINT, a * 0.07);
    ctx.fill();
    // 그리는 방향을 보여 주는 혜성(빛실 꼬리 + 화살촉)
    const sweep = clock * 2.4;
    ctx.beginPath();
    ctx.arc(g.x, g.y, g.r, sweep - 1.1, sweep);
    ctx.strokeStyle = thrRgba(THR_MINT, 0.6 * guideK);
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = thrRgba(THR_CORE, 0.9 * guideK);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const hx = g.x + Math.cos(sweep) * g.r;
    const hy = g.y + Math.sin(sweep) * g.r;
    ctx.globalAlpha = guideK * 0.9;
    ctx.drawImage(glowSprite('#e8fff8'), hx - 12, hy - 12, 24, 24);
    pfArrowHead(ctx, hx, hy, -Math.sin(sweep), Math.cos(sweep), 0.9, guideK * 0.95);
    ctx.restore();
  }

  // 미리 보기(조명 위): 지금 닫으면 생길 고리를 옅은 금빛으로 채우고, 안에 들 적의 몸에 밝은 테를 두른다.
  function drawPreviewWorld(state) {
    const pv = state.thread.preview;
    if (!pv || !pv.count) return;
    const beat = 0.5 + 0.5 * Math.sin(clock * 9);
    if (pv.poly && pv.poly.length >= 3) {
      ctx.beginPath();
      thrPoly(ctx, pv.poly);
      ctx.fillStyle = `rgba(255,214,110,${0.07 + 0.05 * beat})`;
      ctx.fill();
    }
    // 테: 금빛 번짐(적마다) + 테 고리(한 경로로 모아 한 번에 긋는다)
    const glow = glowSprite('#ffd45a');
    ctx.globalAlpha = 0.32 + 0.18 * beat;
    for (const e of state.enemies) {
      if (!e.inPreview || e.dead) continue;
      const body = MB_BODY[e.kind] || MB_BODY.moth;
      const bs = thrBodyScale(e);
      const s = body[1] * 1.6 * bs;
      ctx.drawImage(glow, e.x - s, e.y - body[0] * bs - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1;
    ctx.beginPath();
    for (const e of state.enemies) {
      if (!e.inPreview || e.dead) continue;
      const body = MB_BODY[e.kind] || MB_BODY.moth;
      const bs = thrBodyScale(e);
      const r = body[1] * bs + beat * 1.5;
      ctx.moveTo(e.x + r, e.y - body[0] * bs);
      ctx.arc(e.x, e.y - body[0] * bs, r, 0, TAU);
    }
    ctx.strokeStyle = `rgba(255,190,70,${0.45 + 0.2 * beat})`;
    ctx.lineWidth = 4.2;
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,248,214,${0.8 + 0.2 * beat})`;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  // 빛실에 엉킨 나방: 몸에 빛 가닥 두 줄이 감긴다(살짝 떨리는 몸은 renderer.drawEnemy). 한 경로로 모아 두 번만 긋는다.
  function drawTangled(state) {
    const now = state.t;
    let any = false;
    ctx.beginPath();
    for (const e of state.enemies) {
      if (!(e.tangledUntil > now) || e.dead || e.inPreview) continue;
      // 몸 크기만큼(나방 기준 반지름 12.5 → 가닥 폭 11) 늘린다. 새 적·우두머리도 몸에 맞게 감긴다.
      const body = MB_BODY[e.kind] || MB_BODY.moth;
      const k = (body[1] / 12.5) * thrBodyScale(e);
      const cx = e.x + Math.sin(clock * 55 + e.id) * 1.2;
      const cy = e.y - body[0] * thrBodyScale(e);
      ctx.moveTo(cx - 11 * k, cy - 5 * k);
      ctx.quadraticCurveTo(cx, cy + 3 * k, cx + 11 * k, cy - 2 * k);
      ctx.moveTo(cx - 10 * k, cy + 6 * k);
      ctx.quadraticCurveTo(cx + 1 * k, cy - 3 * k, cx + 10 * k, cy + 4 * k);
      any = true;
    }
    if (!any) return;
    ctx.strokeStyle = 'rgba(70,205,190,0.5)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(236,255,248,0.92)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // 붙잡힌 몸이 실 빛으로 은은하게 빛난다
    const glow = glowSprite('#9ff0dc');
    ctx.globalAlpha = 0.4;
    for (const e of state.enemies) {
      if (!(e.tangledUntil > now) || e.dead || e.inPreview) continue;
      const body = MB_BODY[e.kind] || MB_BODY.moth;
      const bs = thrBodyScale(e);
      const gs = 15 * (body[1] / 12.5) * bs;
      ctx.drawImage(glow, e.x - gs, e.y - body[0] * bs - gs, gs * 2, gs * 2);
    }
    ctx.globalAlpha = 1;
  }

  // ── 폭발·입자 위: 닫힘 불꽃, 안쪽 번쩍임, 끌림 선, 별 폭발, 보스 감기 ──
  function drawFx(state) {
    if (!loops.length && !pulls.length && !bursts.length && !wraps.length && !snaps.length) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const L of loops) drawLoop(L);
    for (const pull of pulls) drawPull(pull);
    for (const b of bursts) drawStarBurst(b);
    for (const w of wraps) drawWrap(w);
    for (const sn of snaps) drawSnap(sn);
    ctx.restore();
  }

  // 끊어지는 실: 마디마다 가운데로 줄어들며 아래로 떨어지고 옅어진다.
  function drawSnap(sn) {
    const k = clamp(sn.t / 0.45, 0, 1);
    const shrink = 1 - 0.75 * k;
    const drop = 26 * k * k;
    const pts = sn.pts;
    ctx.beginPath();
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 + drop * (0.6 + 0.4 * ((i * 7) % 5) / 4);
      const hx = ((b.x - a.x) / 2) * shrink;
      const hy = ((b.y - a.y) / 2) * shrink;
      ctx.moveTo(mx - hx, my - hy);
      ctx.lineTo(mx + hx, my + hy);
    }
    ctx.strokeStyle = thrRgba(THR_MINT_DEEP, 0.45 * (1 - k));
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = thrRgba(THR_CORE, 0.95 * (1 - k));
    ctx.lineWidth = 2 * (1 - k) + 0.6;
    ctx.stroke();
  }

  // ── 맨 위(월드): 미리 보기 이음매 점과 "×N" 배지, 점선 원 안내 글자(입자·적 눈 위에 그려 항상 읽힌다) ──
  function drawTop(state) {
    const th = state.thread;
    if (!th) return;
    if (guideK > 0.02 && guideShape && state.phase !== 'cards') { // 고르기 창 뒤로 비치지 않게
      // 글자는 원 아래. 아래쪽 HTML 안내·조이스틱 자리에 걸리면 원 위로 올린다.
      const g = guideShape;
      const view = camera.viewW / 2 - 90;
      const below = g.y + g.r + 24;
      const ly = below <= camera.y + camera.viewH / 2 - 150 ? below : g.y - g.r - 22;
      const lx = clamp(g.x, camera.x - view, camera.x + view);
      const big = state.boss || state.director.midboss;
      const onFace = big && !big.dead && Math.abs(big.x - lx) < 120 && ly > big.y - 170 && ly < big.y + 40; // 보스 얼굴 위에는 글자를 얹지 않는다
      if (!onFace) pfLabel(ctx, '원을 그리세요', lx, ly, 19, guideK * (0.82 + 0.12 * Math.sin(clock * 4)));
    }
    if (badgeK <= 0.01 || badgeN <= 0) return;
    ctx.save();
    // 이음매(여기서 닫는다): 밝은 점 + 바깥으로 퍼지는 고리
    const beat = (clock * 1.9) % 1;
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = badgeK;
    ctx.drawImage(glowSprite('#fff0b0'), badge.nx - 13, badge.ny - 13, 26, 26);
    ctx.strokeStyle = thrRgba(THR_GOLD, (1 - beat) * 0.95);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(badge.nx, badge.ny, 6 + 15 * beat, 0, TAU);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#fff6d0';
    ctx.strokeStyle = 'rgba(40,24,8,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(badge.nx, badge.ny, 4.6, 0, TAU);
    ctx.fill();
    ctx.stroke();
    // "×N" 배지: 어두운 알약 + 금빛 테 + 금빛 숫자. 수가 늘면 톡 커진다.
    const text = thrBadge(badgeN);
    const size = (21 + Math.min(9, badgeN * 0.55)) * (1 + 0.3 * badgePop);
    const sprite = pfTextSprite(text, '#ffe08a', null, 0); // 글자 그림을 한 번만 굽는다(테두리는 알약이 맡는다)
    if (!sprite) ctx.font = pfFont(size);
    const w = sprite ? sprite.tw * size : ctx.measureText(text).width;
    const h = size * 1.12;
    const padX = size * 0.36;
    const view = camera.viewW / 2 - 8;
    const bx = clamp(badge.x, camera.x - view + w / 2 + padX, camera.x + view - w / 2 - padX);
    const by = badge.y;
    ctx.globalAlpha = 0.82 * badgeK;
    ctx.fillStyle = 'rgba(28,16,6,0.92)';
    ctx.beginPath();
    ctx.roundRect(bx - w / 2 - padX, by - h / 2, w + padX * 2, h, h / 2);
    ctx.fill();
    ctx.globalAlpha = badgeK;
    ctx.strokeStyle = '#ffd45a';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    if (sprite) {
      const sw = sprite.w * size;
      const sh = sprite.h * size;
      ctx.drawImage(sprite.canvas, bx - sw / 2, by + size * 0.04 - sh / 2, sw, sh);
    } else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffe08a';
      ctx.fillText(text, bx, by + size * 0.04);
    }
    ctx.restore();
  }

  function drawLoop(L) {
    const t = L.t;
    const poly = L.poly;
    const total = L.cum[poly.length];
    const accent = L.gold ? THR_GOLD : thrKindRgb(L.kind);
    // 안쪽 번쩍임
    if (t < 0.45) {
      const k = 1 - t / 0.45;
      ctx.beginPath();
      thrPoly(ctx, poly);
      ctx.fillStyle = thrRgba(L.gold ? THR_GOLD : thrMix(THR_CORE, accent, 0.35), Math.min(0.42, k * k * 0.32 * Math.min(L.pw, 1.4)));
      ctx.fill();
    }
    // 불꽃이 둘레를 한 바퀴(0.25초): 꼬리가 길수록 옅다
    const kk = Math.min(1, t / 0.25);
    const head = total * kk;
    if (kk < 1) {
      const widths = [[0.45, 8, 0.5], [0.4, 5, 0.9], [0.16, 2.6, 1]];
      for (const [len, w, alpha] of widths) {
        ctx.beginPath();
        thrPathRange(ctx, poly, L.cum, head - total * len, head);
        ctx.strokeStyle = len === 0.45 ? `rgba(28,14,40,${alpha})` : thrRgba(len > 0.2 ? accent : THR_HOT, alpha);
        ctx.lineWidth = w * (0.85 + 0.15 * L.pw);
        ctx.stroke();
      }
      const hp = thrPointAt(poly, L.cum, head);
      const hs = 15 * L.pw;
      ctx.drawImage(starSprite('gold', Math.floor(clock * 20) % 6), hp.x - hs, hp.y - hs, hs * 2, hs * 2);
    } else {
      // 한 바퀴 돈 뒤: 고리 전체가 밝게 남았다가 사라진다
      const fade = clamp(1 - (t - 0.25) / 0.5, 0, 1);
      ctx.beginPath();
      thrPoly(ctx, poly);
      ctx.strokeStyle = `rgba(28,14,40,${0.5 * fade})`;
      ctx.lineWidth = 9 * fade + 1;
      ctx.stroke();
      ctx.strokeStyle = thrRgba(accent, 0.95 * fade);
      ctx.lineWidth = 5.4 * fade + 0.6;
      ctx.stroke();
      ctx.strokeStyle = thrRgba(THR_HOT, 0.9 * fade * fade);
      ctx.lineWidth = 2 * fade;
      ctx.stroke();
    }
    // 달팽이: 안쪽으로 감기는 나선 두 갈래
    if (L.kind === 'spiral' && t < 0.6) {
      const fade = 1 - t / 0.6;
      for (let arm = 0; arm < 2; arm++) {
        ctx.beginPath();
        for (let i = 0; i <= 22; i++) {
          const u = i / 22;
          const ang = L.spiral + arm * Math.PI + u * TAU * 1.2 + t * 9;
          const rad = L.r * (1 - u * 0.92);
          const x = L.cx + Math.cos(ang) * rad;
          const y = L.cy + Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = thrRgba(THR_GOLD, 0.7 * fade);
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }
  }

  function thrKindRgb(kind) {
    return kind === 'ember' ? [255, 154, 74] : kind === 'pull' ? [205, 184, 255] : kind === 'spiral' ? [255, 224, 138] : THR_MINT;
  }

  // 끌림 선: 고리 둘레의 점들이 중심으로 빨려든다. 바깥 고리도 함께 오므라든다.
  function drawPull(pull) {
    const k = clamp(pull.t / pull.dur, 0, 1);
    const e = k * k * (3 - 2 * k);
    const poly = pull.poly;
    const n = poly.length;
    const cx = pull.cx;
    const cy = pull.cy;
    const scale = 1 - 0.88 * e;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = cx + (poly[i].x - cx) * scale;
      const y = cy + (poly[i].y - cy) * scale;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = `rgba(205,184,255,${0.55 * (1 - k * 0.4)})`;
    ctx.lineWidth = 3 + 3 * e;
    ctx.stroke();
    // 끌림 선(머리가 앞서고 꼬리가 길게 끌린다)
    const step = Math.max(1, Math.round(n / 14));
    const glow = glowSprite('#cdb8ff');
    ctx.lineWidth = 2.2;
    for (let i = 0; i < n; i += step) {
      const vx = poly[i].x;
      const vy = poly[i].y;
      const hx = vx + (cx - vx) * e;
      const hy = vy + (cy - vy) * e;
      const e2 = Math.max(0, e - 0.28);
      const tx = vx + (cx - vx) * e2;
      const ty = vy + (cy - vy) * e2;
      ctx.strokeStyle = `rgba(236,226,255,${0.75 * (1 - k * 0.5)})`;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.globalAlpha = 0.8;
      ctx.drawImage(glow, hx - 6, hy - 6, 12, 12);
      ctx.globalAlpha = 1;
    }
    // 모이는 중심의 빛이 점점 커진다
    const s = 14 + 30 * e;
    ctx.globalAlpha = 0.2 + 0.35 * e;
    ctx.drawImage(glowSprite('#cdb8ff'), cx - s, cy - s, s * 2, s * 2);
    ctx.globalAlpha = 1;
  }

  function drawStarBurst(b) {
    const t = b.t;
    const grow = easeOutCubic(clamp(t / 0.1, 0, 1));
    const fade = t < 0.12 ? 1 : Math.pow(clamp(1 - (t - 0.12) / (b.dur - 0.12), 0, 1), 1.6);
    const len = b.len * grow;
    const w = b.width * (1.1 - 0.5 * clamp(t / b.dur, 0, 1));
    const beam = thrBeamSprite();
    ctx.globalAlpha = fade;
    for (let i = 0; i < b.rays; i++) {
      const a = b.base + (i * TAU) / b.rays;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(a);
      ctx.drawImage(beam, 0, -w, len, w * 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    vxBoom(ctx, b.x, b.y, 46, Math.min(0.999, t / Math.min(b.dur, 0.5)), 'light', 0.14);
  }

  // 보스 감기: 실이 보스 몸을 조여 오는 타원 고리 세 줄
  function drawWrap(w) {
    const k = clamp(w.t / w.dur, 0, 1);
    const fade = 1 - k * k;
    const col = w.second ? THR_GOLD : THR_MINT;
    for (let i = 0; i < 3; i++) {
      const kk = clamp(k * 1.3 - i * 0.12, 0, 1);
      const rx = lerp(78, 26, easeOutCubic(kk));
      const yy = w.y + 26 - i * 28 + Math.sin(kk * 6 + i) * 2;
      ctx.beginPath();
      ctx.ellipse(w.x, yy, rx, rx * 0.38, 0, 0, TAU);
      ctx.strokeStyle = `rgba(28,14,40,${0.55 * fade})`;
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = thrRgba(col, 0.95 * fade);
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = thrRgba(THR_HOT, 0.95 * fade);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    const s = 24 + 36 * (1 - k);
    ctx.globalAlpha = 0.3 * fade;
    ctx.drawImage(glowSprite(w.second ? '#ffd45a' : '#9ff0dc'), w.x - s, w.y - s, s * 2, s * 2);
    ctx.globalAlpha = 1;
  }

  return { reset, handle, update, addLights, drawUnder, drawWorld, drawFx, drawTop, onKill, killCauses: THR_KILL_CAUSES };
}
