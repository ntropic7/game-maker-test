// v0.38 내 배(갯마을): 등대를 업은 돌거북의 둘레를 도는 작은 돛단배. 면으로 짜 두고 voyageBake.js가 뱃머리 방향마다 굽는다.
//   자리는 [우현 s, 앞 f, 위 z]. 단위는 판 단위다. 돛에는 태극을 그린다
import { VM_RISE, vmMesh, vmMix, vmPoint } from './voyageMesh.js';

const VS_WOOD = Object.freeze({ side: '#7d4a2c', band: '#2f6d8a', deck: '#c99a5c', inner: '#6b3d26', rail: '#e0ae66' });

const vsEase = k => k * k * (3 - 2 * k);
// 옆에서 본 뱃전 · 위에서 본 폭의 흐름을 단면으로 자른다. nose = 뱃머리 끝의 반폭, tail = 고물의 반폭
export function vsStations({ back, front, wide, top, deck, nose = 4, tail = 0.7, bow = 9, stern = 6, n = 11, base = 0.72 }) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    const f = back + (front - back) * k;
    let w;
    if (k < 0.34) w = wide * (tail + (1 - tail) * vsEase(k / 0.34));
    else if (k < 0.62) w = wide;
    else w = nose + (wide - nose) * (1 - vsEase((k - 0.62) / 0.38)) ** 0.85;
    const lift = (k > 0.6 ? bow * ((k - 0.6) / 0.4) ** 1.7 : 0) + (k < 0.25 ? stern * ((0.25 - k) / 0.25) ** 1.5 : 0);
    const down = deck + lift * 0.8;
    out.push({ f, w, b: w * (k > 0.82 ? base * 0.8 : base), top: top + lift, deck: Math.min(down, top + lift - 1) });
  }
  return out;
}
const vsAt = (st, f) => {
  for (let i = 0; i < st.length - 1; i++) {
    const a = st[i];
    const b = st[i + 1];
    if (f <= b.f || i === st.length - 2) {
      const k = Math.min(1, Math.max(0, (f - a.f) / (b.f - a.f)));
      return { f, w: a.w + (b.w - a.w) * k, b: a.b + (b.b - a.b) * k, top: a.top + (b.top - a.top) * k, deck: a.deck + (b.deck - a.deck) * k };
    }
  }
  return st[0];
};

// 등불 장대: 고물에 하나. 불빛은 판에서 따로 번진다
function vsLantern(mesh, s, f, z, h = 26, r = 4.6) {
  mesh.post(s, f, z, z + h, 1.1, 0.9, '#5a3826', { n: 5 });
  mesh.mark(s, f, z + h - 2, (g, x, y, turn, stage) => {
    g.beginPath();
    g.ellipse(x, y, r + stage, r * 1.15 + stage, 0, 0, Math.PI * 2);
    if (stage) { g.fill(); return; }
    g.fillStyle = '#ffb545';
    g.fill();
    g.fillStyle = '#fff1bd';
    g.beginPath();
    g.ellipse(x - 0.8, y - 0.8, r * 0.55, r * 0.66, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(90,40,20,0.7)';
    g.lineWidth = 0.7;
    for (const u of [-0.5, 0, 0.5]) {
      g.beginPath();
      g.ellipse(x, y, r * Math.abs(Math.sin(u * 1.6)) + 0.1, r * 1.1, 0, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = '#7a4326';
    g.fillRect(x - r * 0.55, y - r * 1.3, r * 1.1, 1.8);
    g.fillRect(x - r * 0.45, y + r * 1.0, r * 0.9, 1.6);
  }, { bias: 1 });
}

// 날개돛: 살대로 접었다 펴는 자리돛을 양옆으로 활짝 편다(순풍에 나비처럼 편 돛). 가운데가 열려 갑판과 주인공이 보인다
export function vsWing(mesh, side, f, z0, z1, wide, cloth, trim, { sweep = 10, ribs = 4, crest = null } = {}) {
  const s0 = side * 3.5;
  const s1 = side * (3.5 + wide);
  const p = (u, v) => { // u 0~1 바깥으로, v 0~1 위로. 바깥 끝이 뒤로 젖고 배가 부르다
    const belly = Math.sin(u * Math.PI) * 5 + Math.sin(v * Math.PI) * 2;
    return [s0 + (s1 - s0) * u, f - sweep * u * u + belly, z0 + (z1 - z0) * v * (1 - 0.16 * u) + (1 - v) * 5 * u];
  };
  const cols = 7;
  for (let i = 0; i < ribs; i++) {
    for (let j = 0; j < cols; j++) {
      const u0 = j / cols;
      const u1 = (j + 1) / cols;
      const v0 = i / ribs;
      const v1 = (i + 1) / ribs;
      // 바람을 안은 배: 안쪽이 밝고 바깥 끝이 어둡다. 단이 지면 비쳐 보이는 천이 되므로 잘게 나눈다
      const shade = Math.sin(Math.min(1, (u0 + u1) * 0.62) * Math.PI) * 0.1 - (u0 + u1) * 0.035;
      mesh.face([p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)], vmMix(cloth, shade > 0 ? '#ffe9bf' : '#1c1020', Math.round(Math.abs(shade) * 50) / 50), { both: true, line: 0, bias: 1.5, lit: 0 });
    }
  }
  for (let i = 0; i <= ribs; i++) {
    const v = i / ribs;
    const pts = Array.from({ length: 6 }, (_, j) => p(j / 5, v));
    mesh.mark(...p(0.5, v), (g, x, y, turn, stage) => {
      if (stage) return;
      g.strokeStyle = trim;
      g.lineWidth = i === 0 || i === ribs ? 2 : 1.3;
      g.beginPath();
      pts.forEach((q, j) => { const [a, b] = vmPoint(turn, ...q); if (j) g.lineTo(a, b); else g.moveTo(a, b); });
      g.stroke();
    }, { bias: 1.7 });
  }
  if (crest) {
    // 무늬는 돛의 면 위에 눕힌다: 옆에서 보면 함께 납작해진다
    mesh.mark(...p(0.5, 0.52), (g, x, y, turn, stage) => {
      if (stage) return;
      const at = (u, v) => vmPoint(turn, ...p(u, v));
      const [ax, ay] = at(0.4, 0.52);
      const [bx, by] = at(0.6, 0.52);
      const [cx, cy] = at(0.5, 0.4);
      const [dx, dy] = at(0.5, 0.64);
      const w = 0.2 * wide * side;
      const h = 0.24 * (z1 - z0) * VM_RISE;
      g.save();
      g.transform((bx - ax) / w, (by - ay) / w, (cx - dx) / h, (cy - dy) / h, x, y);
      crest(g, 0, 0, side);
      g.restore();
    }, { bias: 6 }); // 돛의 윗단이 무늬를 덮지 않게 맨 나중에
  }
}

// 돛과 북의 표: 태극. 태극기처럼 붉은 쪽의 머리가 왼쪽 위, 푸른 쪽의 머리가 오른쪽 아래다. disc = 뒤에 까는 흰 바탕
// 처음에는 붉은 해와 빛살이었다. 흰 돛 위의 붉은 해는 욱일기로 보인다: 내 배에는 해 무늬를 쓰지 않는다
export function vsTaegeuk(g, x, y, r, disc = null) {
  const dot = (px, py, pr, color, from = 0, to = Math.PI * 2) => { g.fillStyle = color; g.beginPath(); g.arc(px, py, pr, from, to); g.fill(); };
  g.save();
  g.translate(x, y);
  if (disc) dot(0, 0, r * 1.26, disc);
  g.rotate(0.588);
  dot(0, 0, r, '#d8402f', Math.PI, Math.PI * 2);
  dot(0, 0, r, '#2f63b8', 0, Math.PI);
  dot(-r / 2, 0, r / 2, '#d8402f');
  dot(r / 2, 0, r / 2, '#2f63b8');
  g.restore();
}

// ── 내 배 ── 돛을 활짝 편 작은 배. 가운데가 열려 주인공이 보인다. 쌍돛(sails)을 달면 고물에 푸른 돛이 하나 더 선다
export const VS_BOX = Object.freeze({ x: -62, y: -84, w: 124, h: 146 });
// 주인공이 서는 자리 · 돛대 끝 [앞, 위] · 줄을 매는 고물
export const VS_DECK = Object.freeze({ hero: Object.freeze([-9, 6]), mast: Object.freeze([12, 70]), tail: Object.freeze([-41, 8]), half: 16, long: 41 });
export function vsBoat(sails = false) {
  const mesh = vmMesh();
  const st = vsStations({ back: -41, front: 47, wide: 17, top: 12, deck: 5, nose: 5, bow: 11, stern: 6 });
  mesh.hull(st, { ...VS_WOOD, planks: 3, strakes: 2 });
  for (const f of [-24, 22]) { const q = vsAt(st, f); mesh.box(-q.w * 0.92, q.w * 0.92, f - 2.4, f + 2.4, q.top - 5, q.top - 2.4, '#a56c3e', { line: 0.7 }); }
  mesh.post(0, 12, 5, 70, 2.3, 1.6, '#6b3d26', { n: 7, bias: 1 });
  for (const side of [-1, 1]) vsWing(mesh, side, 11, 25, 67, 31, '#f0ddb0', '#a5552a', { sweep: 9, crest: (g, x, y) => vsTaegeuk(g, x, y, 6.2, '#fffaf0') });
  if (sails) {
    mesh.post(0, -31, 6, 58, 2, 1.4, '#6b3d26', { n: 7, bias: 1 });
    for (const side of [-1, 1]) vsWing(mesh, side, -32, 21, 54, 27, '#3f7fc4', '#e8f0fa', { sweep: 8, ribs: 3 });
  }
  vsLantern(mesh, 0, 40, 14, 20, 4.4);
  return mesh;
}
