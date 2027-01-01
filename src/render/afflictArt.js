// v0.36 속성에 걸린 몹의 몸에 입히는 그림: 얼음 덩어리 · 불길 · 감전 · 독 · 날아가는 바람 줄 · 곧 터질 불씨, 그리고 벼락 줄 · 독구름 · 얼음 파편(움직임 core/traits.js, 놓는 일 traitFx.js).
// 오너 테스트 #13 "아직도 속성별 무슨차이인지 크게 와닿지도 않음": 맞은 몹의 몸이 저마다 다르게 보여야 무엇에 맞았는지 안다.
// 모두 한 번 구워 두고 몹마다 drawImage 한 번이다. 단위: 몸 반지름 1 = 32px. 원점은 몹의 몸 가운데.
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { penHash } from './pen.js';
import { liCanvas, liDisc, liFbm, liParse, liRgba, liStep, liTail } from './lightArt.js';
import { vxPalette } from './vfxArt.js';

const afCache = new Map();
function afBake(key, w, h, draw) {
  let out = afCache.get(key);
  if (!out) {
    out = liCanvas(w, h);
    const g = out.getContext('2d');
    g.lineCap = 'round';
    g.lineJoin = 'round';
    draw(g, w, h);
    afCache.set(key, out);
  }
  return out;
}
// 점마다 [뜨거움, 진하기]를 셈해 색 다섯 단으로 입힌다
function afGrain(key, w, h, stops, paint) {
  return afBake(key, w, h, g => {
    const image = g.createImageData(w, h);
    const list = stops.map(liParse);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [heat, alpha] = paint(x / w, y / h);
      if (alpha <= 0.004) continue;
      const t = clamp(heat, 0, 0.9999) * (list.length - 1);
      const i = Math.floor(t);
      const at = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) image.data[at + c] = list[i][c] + (list[i + 1][c] - list[i][c]) * (t - i);
      image.data[at + 3] = Math.min(255, alpha * 255);
    }
    g.putImageData(image, 0, 0);
  });
}

// ── 얼음 덩어리 ── 몹이 통째로 갇힌 각진 덩어리. 가운데는 비쳐 누가 얼었는지 보인다
const AF_ICE = [[-0.62, -1], [0.12, -1.14], [0.76, -0.86], [1.04, -0.1], [0.9, 0.72], [0.3, 1.02], [-0.5, 0.98], [-1, 0.56], [-1.04, -0.36]];
const afIce = seed => afBake(`ice|${seed}`, 176, 176, g => {
  g.translate(88, 88);
  const R = 68;
  const p = AF_ICE.map(([x, y], i) => [x * R * (0.94 + penHash(i, 71 + seed) * 0.12), y * R * (0.94 + penHash(i, 73 + seed) * 0.12)]);
  const face = (points, fill) => {
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  const a = [-R * 0.38, -R * 0.5];
  const b = [R * 0.36, -R * 0.52];
  const c = [R * 0.52, R * 0.3];
  const d = [-R * 0.36, R * 0.46];
  g.shadowColor = 'rgba(120,215,255,0.9)';
  g.shadowBlur = 12;
  face(p, 'rgba(120,200,250,0.5)');
  g.shadowBlur = 0;
  face([p[8], p[0], p[1], p[2], b, a], 'rgba(244,253,255,0.82)');
  face([p[7], p[8], a, d], 'rgba(196,236,255,0.66)');
  face([p[2], p[3], p[4], c, b], 'rgba(60,136,214,0.62)');
  face([p[4], p[5], p[6], p[7], d, c], 'rgba(48,104,190,0.62)');
  face([a, b, c, d], 'rgba(150,220,255,0.26)');
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = 2.6;
  g.beginPath();
  for (const [q, w] of [[p[8], a], [p[2], b], [p[4], c], [p[7], d]]) { g.moveTo(q[0], q[1]); g.lineTo(w[0], w[1]); }
  g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.lineTo(...d); g.closePath();
  g.stroke();
  g.beginPath();
  p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.strokeStyle = '#123a6c'; g.lineWidth = 7; g.stroke();
  g.strokeStyle = '#dff6ff'; g.lineWidth = 2.6; g.stroke();
  g.strokeStyle = '#ffffff'; g.lineWidth = 6; // 비스듬한 윤
  g.beginPath(); g.moveTo(-R * 0.72, -R * 0.1); g.lineTo(-R * 0.3, -R * 0.74); g.stroke();
  g.lineWidth = 3; g.beginPath(); g.moveTo(-R * 0.62, R * 0.24); g.lineTo(-R * 0.5, R * 0.04); g.stroke();
});
export function afIcePut(g, x, y, r, pop, seed, alpha = 1) {
  const s = r * 3.1 * pop;
  const base = g.globalAlpha;
  g.globalAlpha = base * alpha;
  g.drawImage(afIce(seed % 3), x - s / 2, y - s / 2, s, s);
  g.globalAlpha = base;
}
// 얼음 파편: 뾰족한 조각이 튀며 구른다
const afShard = i => afBake(`shard|${i}`, 48, 48, g => {
  g.translate(24, 24);
  const p = [[-18 + i * 3, -5], [2, -12 + i * 2], [20, 1], [4, 9 - i], [-12, 8]];
  g.beginPath(); p.forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  g.fillStyle = '#9fe0ff'; g.fill();
  g.beginPath(); g.moveTo(...p[0]); g.lineTo(...p[1]); g.lineTo(...p[2]); g.lineTo(-2, 0); g.closePath(); g.fillStyle = '#f4fdff'; g.fill();
  g.beginPath(); p.forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  g.strokeStyle = '#1c4c84'; g.lineWidth = 2.6; g.stroke();
});
const afFlash = color => afBake(`flash|${color}`, 128, 128, g => {
  const P = vxPalette(color);
  liDisc(g, 64, 64, 64, [[0, '#ffffff'], [0.3, '#ffffff'], [0.5, liRgba(P[3], 0.9)], [0.76, liRgba(P[2], 0.45)], [1, liRgba(P[2], 0)]]);
});
export function afShatter(g, x, y, r, k, seed, few = false) {
  if (k <= 0 || k >= 1) return;
  const base = g.globalAlpha;
  if (k < 0.3) {
    const s = r * 1.5 * (0.6 + 0.6 * easeOutCubic(k / 0.3));
    g.globalAlpha = base * (1 - k / 0.3);
    g.drawImage(afFlash('#8fe3ff'), x - s / 2, y - s / 2, s, s);
  }
  const n = few ? 5 : 10;
  const go = easeOutCubic(k);
  g.globalAlpha = base * (k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + penHash(i, seed) * 0.8;
    const d = r * (0.25 + (0.6 + penHash(i, seed + 3) * 0.55) * go);
    const s = r * (0.2 + penHash(i, seed + 5) * 0.2) * 2 * (1 - 0.4 * k);
    g.save();
    g.translate(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.86 + 26 * k * k);
    g.rotate(a + k * (penHash(i, seed + 7) - 0.5) * 9);
    g.drawImage(afShard(i % 3), -s / 2, -s / 2, s, s);
    g.restore();
  }
  g.globalAlpha = base;
}

// ── 솟는 얼음 기둥 ── 나를 둘러 한 바퀴 솟았다가 가라앉는다(혼자 있는 얼음). 원점 = 밑동
const afSpike = i => afBake(`spike|${i}`, 72, 124, g => {
  g.translate(36, 114);
  const [w, h, lean] = [[17, 98, 5], [14, 78, -6], [19, 64, 3]][i];
  const face = (p, fill) => { g.beginPath(); p.forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill(); };
  const out = [[-w, 0], [-w * 0.86, -h * 0.62], [lean, -h], [w * 0.9, -h * 0.56], [w, 0], [0, 7]];
  g.shadowColor = 'rgba(120,215,255,0.9)';
  g.shadowBlur = 9;
  face(out, '#7cc8f4');
  g.shadowBlur = 0;
  face([out[0], out[1], out[2], [-w * 0.1, -h * 0.5], [-w * 0.16, 4]], '#e8faff');
  face([out[2], out[3], out[4], [w * 0.36, 3], [w * 0.3, -h * 0.5]], '#3f8cd2');
  g.beginPath(); out.forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  g.strokeStyle = '#123a6c'; g.lineWidth = 4.6; g.lineJoin = 'round'; g.stroke();
  g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.moveTo(-w * 0.62, -h * 0.14); g.lineTo(-w * 0.52, -h * 0.56); g.lineTo(lean * 0.4, -h * 0.84); g.stroke();
});
const AF_RING = Array.from({ length: 18 }, (_, i) => (i / 18) * TAU).sort((a, b) => Math.sin(a) - Math.sin(b)); // 뒤쪽부터
export function afFrostRing(g, x, y, r, k, seed) {
  if (k <= 0 || k >= 1) return;
  const base = g.globalAlpha;
  g.globalAlpha = base * (k < 0.66 ? 1 : 1 - (k - 0.66) / 0.34);
  AF_RING.forEach((a, i) => {
    const wait = penHash(i, seed % 9) * 0.14;
    const up = clamp((k - wait) / 0.16, 0, 1);
    if (up <= 0) return;
    const pop = up < 1 ? easeOutCubic(up) * 1.16 : 1 + 0.16 * Math.max(0, 1 - (k - wait - 0.16) / 0.1);
    const d = r * (0.8 + penHash(i, 61) * 0.14);
    const s = 0.4 + penHash(i, 63) * 0.24;
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d * 0.86 + 8;
    g.drawImage(afSpike(i % 3), px - 36 * s, py - 114 * s * pop, 72 * s, 124 * s * pop);
  });
  g.globalAlpha = base;
}

// ── 불 ── 끝이 휘는 불꽃을 색 네 겹으로 겹쳐 그린다. 여덟 장이 이음매 없이 되풀이된다.
// v0.40 전에는 점마다 셈한 원뿔 하나라, 여럿이 서면 밑이 반듯하게 잘린 주황색 이빨처럼 보였다. 빨강은 적의 공격 색이라 가장자리도 주황까지만 쓴다
const AF_FLAMES = 8;
const AF_FIRE = Object.freeze([['#ee6a10', 1, 1], ['#ff9a1e', 0.8, 0.84], ['#ffd04a', 0.56, 0.62], ['#fff4bc', 0.3, 0.34]]); // 색 · 폭 · 높이(바깥 겹부터)
// 불꽃 하나의 테두리: 밑동 가운데 (x, y) · 반폭 w · 높이 h · 끝이 휘는 만큼 bend
function afTongue(g, x, y, w, h, bend) {
  g.moveTo(x - w, y - h * 0.17);
  g.bezierCurveTo(x - w * 1.08, y - h * 0.5, x - w * 0.16 + bend * 0.1, y - h * 0.58, x + bend, y - h);
  g.bezierCurveTo(x + bend * 0.5 + w * 0.3, y - h * 0.68, x + w * 1.12, y - h * 0.46, x + w, y - h * 0.17);
  g.bezierCurveTo(x + w * 0.84, y + h * 0.06, x - w * 0.84, y + h * 0.06, x - w, y - h * 0.17);
}
// 불꽃 한 줄: [밑동 x, y, 반폭, 높이]. 저마다 다른 박자로 키가 오르내리고 끝이 흔들린다
function afFireRow(g, f, list, seed, coats = 4) {
  const turn = (f / AF_FLAMES) * TAU;
  const now = list.map(([x, y, w, h], i) => {
    const a = penHash(i, seed) * TAU;
    const b = penHash(i, seed + 1) * TAU;
    return [x, y, w * (1 + 0.07 * Math.sin(turn * 2 + b)), h * (0.86 + 0.14 * Math.sin(turn * (i % 2 ? 2 : 1) + a)), w * (0.62 * Math.sin(turn + b) + 0.2 * Math.sin(turn * 2 + a))];
  });
  for (const [color, wide, tall] of AF_FIRE.slice(0, coats)) {
    g.fillStyle = color;
    g.beginPath();
    for (const [x, y, w, h, bend] of now) afTongue(g, x, y - h * 0.05 * (1 - tall), w * wide, h * tall, bend * tall);
    g.fill();
  }
  // 끝에서 떨어져 오르는 작은 불티
  now.forEach(([x, y, w, h, bend], i) => {
    const k = (f / AF_FLAMES + penHash(i, seed + 2)) % 1;
    const s = w * 0.3 * (1 - k);
    if (s < 0.8) return;
    g.fillStyle = k < 0.5 ? '#ffd04a' : '#ff9a1e';
    g.beginPath();
    g.ellipse(x + bend * (1.1 + 0.5 * k), y - h * (0.98 + 0.34 * k), s * 0.72, s, 0, 0, TAU);
    g.fill();
  });
}
// 몸에 붙은 불: 몸을 감싸 오르되 얼굴이 있는 가운데는 비쳐 누가 타는지 보인다. 몸 반지름 32px, 원점 (64, 130)
const afFlame = f => afBake(`flame|${f}`, 128, 176, g => {
  g.translate(64, 130);
  afFireRow(g, f, [[-25, 14, 17, 66], [24, 12, 18, 74], [-2, 6, 25, 98]], 11, 3);
  const hole = g.createRadialGradient(0, 0, 8, 0, 0, 31);
  hole.addColorStop(0, 'rgba(0,0,0,0.94)');
  hole.addColorStop(0.62, 'rgba(0,0,0,0.86)');
  hole.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = hole;
  g.fillRect(-34, -34, 68, 68);
  g.globalCompositeOperation = 'source-over';
  afFireRow(g, f, [[-30, 30, 11, 38], [-14, 35, 12, 22], [5, 36, 13, 28], [20, 34, 11, 20], [31, 28, 10, 40]], 23);
});
export function afFlamePut(g, x, y, r, t, seed, alpha = 1) {
  const s = (r / 32) * (0.94 + (seed % 5) * 0.05); // 여럿이 타도 같은 불이 줄지어 서지 않게 크기와 방향을 몹마다 다르게
  const base = g.globalAlpha;
  g.save();
  g.globalAlpha = base * alpha;
  g.translate(x, y);
  g.scale(seed % 2 ? -s : s, s);
  g.drawImage(afFlame(Math.floor(t * 13 + seed * 3.1) % AF_FLAMES), -64, -130);
  g.restore();
}
// 작은 모닥불 하나(보스의 발치). 원점 = 밑동
const afTorch = f => afBake(`torch|${f}`, 88, 120, g => {
  g.translate(44, 108);
  afFireRow(g, f, [[-15, 0, 12, 46], [15, -1, 12, 52], [0, 2, 17, 78]], 37);
});
export function afTorchPut(g, x, y, s, t, seed, alpha = 1) {
  const k = s / 40;
  const base = g.globalAlpha;
  g.globalAlpha = base * alpha;
  g.drawImage(afTorch(Math.floor(t * 13 + seed * 3.1) % AF_FLAMES), x - 44 * k, y - 108 * k, 88 * k, 120 * k);
  g.globalAlpha = base;
}
// 땅에 번진 불(혼자 있는 화염): 둥근 자리를 뒤 · 가운데 · 앞 세 줄이 메운다. 자리 반지름 92px, 원점 (112, 156)
const afBed = f => afBake(`bed|${f}`, 224, 240, g => {
  g.translate(112, 156);
  g.save();
  g.scale(1, 0.72);
  liDisc(g, 0, 0, 104, [[0, 'rgba(255,176,60,0.85)'], [0.55, 'rgba(255,128,24,0.6)'], [0.86, 'rgba(238,96,16,0.3)'], [1, 'rgba(238,96,16,0)']]);
  g.restore();
  afFireRow(g, f, [[-64, -20, 19, 38], [-40, -34, 23, 68], [-10, -42, 21, 46], [17, -42, 26, 80], [49, -30, 22, 52], [70, -17, 15, 32]], 41);
  afFireRow(g, f, [[-86, 10, 17, 40], [-64, 10, 24, 64], [-34, 16, 22, 36], [4, 14, 25, 50], [38, 16, 22, 38], [67, 9, 23, 62], [88, 11, 14, 34]], 53);
  // 가운데는 비쳐 그 안에서 타는 적이 보인다
  const hole = g.createRadialGradient(0, -6, 10, 0, -6, 66);
  hole.addColorStop(0, 'rgba(0,0,0,0.62)');
  hole.addColorStop(0.55, 'rgba(0,0,0,0.42)');
  hole.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = hole;
  g.fillRect(-70, -76, 140, 140);
  g.globalCompositeOperation = 'source-over';
  afFireRow(g, f, [[-62, 42, 18, 30], [-40, 50, 23, 54], [-10, 58, 23, 34], [20, 57, 26, 56], [48, 48, 21, 36], [66, 40, 15, 28]], 67);
});
export function afFireField(g, x, y, r, t, seed, alpha = 1) {
  if (alpha <= 0.02) return;
  const s = (r / 92) * (0.86 + 0.14 * alpha); // 붙을 때 번지고 꺼질 때 오므라든다
  const base = g.globalAlpha;
  g.save();
  g.globalAlpha = base * alpha * 0.94;
  g.translate(x, y);
  g.scale(seed % 2 ? -s : s, s);
  g.drawImage(afBed(Math.floor(t * 13 + seed * 3.1) % AF_FLAMES), -112, -156);
  g.restore();
}

// ── 감전 ── 몸을 감는 번개 넉 장이 빠르게 바뀐다
const afArc = f => afBake(`arc|${f}`, 128, 128, g => {
  g.translate(64, 64);
  for (let i = 0; i < 4; i++) {
    const a0 = (i / 4) * TAU + penHash(f * 5 + i, 3) * 1.4;
    const span = 0.9 + penHash(f * 5 + i, 4) * 0.9;
    const r = 34 + penHash(f * 5 + i, 6) * 15;
    const path = () => {
      g.beginPath();
      for (let j = 0; j <= 6; j++) {
        const a = a0 + (span * j) / 6;
        const d = r + (penHash(f * 31 + i * 7 + j, 8) - 0.5) * 20;
        g[j ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d * 0.9);
      }
    };
    path(); g.strokeStyle = 'rgba(255,196,30,0.55)'; g.lineWidth = 9; g.stroke();
    path(); g.strokeStyle = '#ffe95c'; g.lineWidth = 4.6; g.stroke();
    path(); g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.stroke();
  }
});
export function afArcPut(g, x, y, r, t, seed, alpha = 1) {
  const s = r * 3.5;
  const base = g.globalAlpha;
  g.globalAlpha = base * alpha;
  g.drawImage(afArc((Math.floor(t * 22) + seed) % 4), x - s / 2, y - s / 2, s, s);
  g.globalAlpha = base;
}

// ── 중독 ── 몸을 덮은 초록 물과 떠오르는 방울, 흘러내리는 줄기
const afSick = f => afBake(`sick|${f}`, 120, 150, g => {
  g.translate(60, 88);
  liDisc(g, 0, 0, 50, [[0, 'rgba(130,230,30,0.62)'], [0.6, 'rgba(96,196,20,0.46)'], [0.9, 'rgba(70,160,16,0.2)'], [1, 'rgba(70,160,16,0)']]);
  for (let i = 0; i < 4; i++) { // 흘러내리는 줄기
    const x = -30 + i * 19 + penHash(i, 5) * 6;
    const len = 12 + ((penHash(i, 9) + f / 4) % 1) * 24;
    g.fillStyle = '#7fd61c';
    g.beginPath(); g.moveTo(x - 5, 12); g.quadraticCurveTo(x - 3.4, 12 + len * 0.7, x - 4.6, 14 + len); g.arc(x, 14 + len, 4.8, Math.PI, 0, true); g.quadraticCurveTo(x + 3.4, 12 + len * 0.7, x + 5, 12); g.closePath(); g.fill();
    g.fillStyle = 'rgba(240,255,190,0.9)'; g.beginPath(); g.arc(x - 1.6, 13 + len, 1.5, 0, TAU); g.fill();
  }
  for (let i = 0; i < 6; i++) { // 떠오르는 방울
    const k = (penHash(i, 21) + f / 4) % 1;
    const x = -38 + i * 15 + Math.sin(k * 6 + i) * 5;
    const y = -8 - k * 66;
    const r = (3.6 + penHash(i, 23) * 5.4) * (1 - k * 0.35);
    g.globalAlpha = 1 - k * 0.7;
    g.fillStyle = 'rgba(150,240,50,0.85)'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.strokeStyle = '#2f6a08'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#f6ffd8'; g.beginPath(); g.arc(x - r * 0.34, y - r * 0.36, r * 0.28, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
});
export function afSickPut(g, x, y, r, t, seed, alpha = 1) {
  const w = r * 2.7;
  const h = w * 1.25;
  const base = g.globalAlpha;
  g.globalAlpha = base * alpha;
  g.drawImage(afSick((Math.floor(t * 7) + seed) % 4), x - w / 2, y - h * 0.587, w, h);
  g.globalAlpha = base;
}
// 독구름: 결이 있는 두 겹이 서로 반대로 돈다
const afFog = layer => afGrain(`fog|${layer}`, 256, 256, ['#173a04', '#3f8a0c', '#7fd61c', '#c4f552', '#f6ffd0'], (u, v) => {
  const x = (u - 0.5) * 2;
  const y = (v - 0.5) * 2;
  const d = Math.hypot(x, y);
  if (d > 1) return [0, 0];
  const wx = liFbm(x * 1.7 + 3 + layer * 5, y * 1.7 + 8) - 0.5; // 뭉게뭉게: 자리를 결로 한 번 비틀어 놓고 다시 결을 읽는다
  const wy = liFbm(x * 1.7 + 12, y * 1.7 + 2 + layer * 5) - 0.5;
  const n = liFbm(x * 2.5 + wx * 2.6 + 4 + layer * 6, y * 2.5 + wy * 2.6 + 9);
  const edge = 1 - liStep(0.56 + (n - 0.5) * 0.9, 0.84 + (n - 0.5) * 0.6, d);
  return [0.16 + (n - 0.28) * 1.5 - d * 0.14 + layer * 0.1, clamp(edge * (0.36 + n * 0.72), 0, 1)];
});
export function afCloudPut(g, x, y, r, t, seed, alpha = 1) {
  const base = g.globalAlpha;
  const breath = 1 + 0.04 * Math.sin(t * 3 + seed);
  for (const [layer, spin, size, a] of [[0, 0.5, 1.12, 0.82], [1, -0.8, 0.84, 0.72]]) {
    const s = r * 2 * size * breath;
    g.save();
    g.translate(x, y);
    g.scale(1, 0.84);
    g.rotate(t * spin + seed);
    g.globalAlpha = base * alpha * a;
    g.drawImage(afFog(layer), -s / 2, -s / 2, s, s);
    g.restore();
  }
  for (let i = 0; i < 5; i++) { // 보글보글
    const k = (t * 0.9 + penHash(i + seed * 3, 31)) % 1;
    const px = x + (penHash(i + seed * 3, 33) - 0.5) * r * 1.3;
    const py = y + (penHash(i + seed * 3, 35) - 0.5) * r * 0.8 - k * r * 0.5;
    const q = (3 + penHash(i, 37) * 4) * (k < 0.8 ? 0.5 + k * 0.6 : 1.3);
    g.globalAlpha = base * alpha * (k < 0.8 ? 0.9 : (1 - k) * 4.5);
    g.fillStyle = 'rgba(190,250,90,0.9)';
    g.beginPath(); g.arc(px, py, q, 0, TAU); g.fill();
    g.strokeStyle = '#2f6a08'; g.lineWidth = 1.2; g.stroke();
  }
  g.globalAlpha = base;
}

// ── 날아가는 바람 줄 ── 몸 뒤로 길게 끌리는 하얀 줄 셋
const afWind = () => afBake('wind', 200, 72, g => {
  for (const [y, len, w, a] of [[36, 190, 13, 0.95], [16, 130, 7, 0.75], [57, 146, 7.4, 0.8]]) {
    g.save();
    g.translate(196, y);
    g.globalAlpha = a;
    liTail(g, len, w, '#ffffff', '#a8f0e0');
    g.restore();
  }
});
export function afWindPut(g, x, y, r, vx, vy, alpha = 1) {
  const v = Math.hypot(vx, vy);
  const long = r * (1.4 + Math.min(4.6, v / 170));
  const base = g.globalAlpha;
  g.save();
  g.translate(x, y);
  g.rotate(Math.atan2(vy, vx));
  g.globalAlpha = base * alpha;
  g.drawImage(afWind(), -long - r * 0.2, -r * 0.92, long + r * 0.5, r * 1.84);
  g.restore();
  g.globalAlpha = base;
}

// ── 곧 터질 불씨 ── 몸이 달아오르며 부푸는 빛(k = 0 → 1에서 터진다)
export function afFusePut(g, x, y, r, k, t, alpha = 1) {
  const beat = 0.5 + 0.5 * Math.sin(t * (22 + 30 * k));
  const s = r * (2.2 + 1.5 * k + 0.5 * beat);
  const base = g.globalAlpha;
  g.globalAlpha = base * alpha * (0.35 + 0.5 * k + 0.15 * beat);
  g.drawImage(afFlash('#bb8cff'), x - s / 2, y - s / 2, s, s);
  g.globalAlpha = base;
}

// ── 벼락 줄 ── points를 차례로 잇는 굵은 번개. 마디마다 꺾이고, 스물네 번에 한 번 모양이 바뀐다
const afPath = [];
export function afChain(g, points, k, seed, color = '#ffe95c', wide = 1) {
  if (k >= 1) return;
  const P = vxPalette(color);
  const base = g.globalAlpha;
  afPath.length = 0;
  let id = seed * 13;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    const n = Math.max(3, Math.round(d / 20));
    if (i === 1) afPath.push(a.x, a.y);
    let side = penHash(id++, 9) < 0.5 ? -1 : 1;
    for (let j = 1; j < n; j++) { // 비스듬한 톱니: 길이도 폭도 마디마다 다르다
      const along = (j + (penHash(id++, 5) - 0.5) * 0.8) / n;
      const off = side * (0.3 + penHash(id++, 7) * 0.9) * Math.min(12, d * 0.15);
      if (penHash(id++, 3) < 0.74) side = -side;
      afPath.push(a.x + dx * along - (dy / d) * off, a.y + dy * along + (dx / d) * off);
    }
    afPath.push(b.x, b.y);
  }
  const fade = k < 0.35 ? 1 : 1 - (k - 0.35) / 0.65;
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'miter';
  g.miterLimit = 4;
  const trace = () => {
    g.beginPath();
    for (let i = 0; i < afPath.length; i += 2) g[i ? 'lineTo' : 'moveTo'](afPath[i], afPath[i + 1]);
    g.stroke();
  };
  for (const [w, tone, a] of [[15, P[2], 0.34], [8, P[2], 0.9], [4.6, P[4], 1], [2.6, '#ffffff', 1]]) {
    g.globalAlpha = base * fade * a;
    g.strokeStyle = tone;
    g.lineWidth = w * wide * (0.4 + 0.6 * fade);
    trace();
  }
  // 곁가지: 마디에서 짧게 갈라진다
  g.globalAlpha = base * fade * 0.9;
  g.strokeStyle = P[4];
  g.lineWidth = 2 * wide * fade + 0.4;
  g.beginPath();
  for (let i = 4; i + 1 < afPath.length; i += 8) {
    const a = penHash(i + seed, 41) * TAU;
    const len = 14 + penHash(i + seed, 43) * 18;
    g.moveTo(afPath[i], afPath[i + 1]);
    g.lineTo(afPath[i] + Math.cos(a) * len * 0.5 + 4, afPath[i + 1] + Math.sin(a) * len * 0.5 - 4);
    g.lineTo(afPath[i] + Math.cos(a) * len, afPath[i + 1] + Math.sin(a) * len);
  }
  g.stroke();
  if (k < 0.5) {
    const flash = afFlash(color);
    g.globalAlpha = base * (1 - k * 2);
    for (let i = 0; i < points.length; i++) {
      const s = (i ? 58 : 44) * wide * (1 - 0.4 * k);
      g.drawImage(flash, points[i].x - s / 2, points[i].y - s / 2, s, s);
    }
  }
  g.restore();
  g.globalAlpha = base;
}

// 처음 쓰일 때 멈칫하지 않게 속성마다 미리 굽는다. 구웠으면 true
const AF_WARM = Object.freeze({
  thunder: [() => { for (let i = 0; i < 4; i++) afArc(i); afFlash('#ffe95c'); }],
  flame: Array.from({ length: AF_FLAMES }, (_, i) => () => { afFlame(i); afTorch(i); afBed(i); }),
  frost: [() => { for (let i = 0; i < 3; i++) { afIce(i); afShard(i); } afFlash('#8fe3ff'); }, () => { for (let i = 0; i < 3; i++) afSpike(i); }],
  venom: [() => { for (let i = 0; i < 4; i++) afSick(i); }, () => afFog(0), () => afFog(1)],
  gust: [() => afWind()],
  blast: [() => afFlash('#bb8cff')],
});
const afWarmed = {};
export function afWarm(el) {
  const list = AF_WARM[el];
  const at = afWarmed[el] || 0;
  if (!list || at >= list.length) return false;
  list[at]();
  afWarmed[el] = at + 1;
  return true;
}
