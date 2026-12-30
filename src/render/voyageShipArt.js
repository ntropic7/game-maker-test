// v0.35 배 그림(면으로 짠 것을 voyageMesh.js가 뱃머리 방향마다 굽는다).
//   내 배는 네 단계로 자란다: 나룻배 → 돛단배 → 판옥선 → 거북선. 사람을 구할수록 커지고, 고른 장비가 갑판에 그대로 실린다
//   자리는 [우현 s, 앞 f, 위 z]. 단위는 판 단위다
import { VM_RISE, vmMesh, vmMix, vmPoint } from './voyageMesh.js';
import { figDrawPerson } from './figureArt.js';

const VS_WOOD = Object.freeze({ side: '#7d4a2c', band: '#8f5834', deck: '#c08a50', inner: '#6b3d26', rail: '#b57a45' });
const VS_NAVY = Object.freeze({ side: '#6a3a28', band: '#2f6d6a', deck: '#b98550', inner: '#57301f', rail: '#d39a55' });
const VS_IRON = Object.freeze({ side: '#54302a', band: '#8a2f2a', deck: '#a87546', inner: '#43241d', rail: '#e0a94e' });
const VS_BRONZE = '#b8823c';
const VS_BLACK = '#241a22';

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

// 대포 하나: 뱃전에서 옆으로 내민다. out = 1 우현 · -1 좌현, 앞으로 겨누면 df = 1
export function vsCannon(mesh, s, f, z, ds, df, size = 1, metal = VS_BRONZE) {
  mesh.box(s - 3.4 * size, s + 3.4 * size, f - 3 * size, f + 3 * size, z, z + 3 * size, '#6b3d26', { line: 0.6 });
  mesh.tube(s - ds * 4 * size, f - df * 4 * size, z + 5.2 * size, ds, df, 15 * size, 3.4 * size, 2.7 * size, metal, { mouth: VS_BLACK, bias: 0.4 });
  mesh.tube(s + ds * 9 * size, f + df * 9 * size, z + 5.2 * size, ds, df, 2.4 * size, 3.5 * size, 3.5 * size, vmMix(metal, '#ffe0a0', 0.25), { mouth: VS_BLACK, bias: 0.6 });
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

function vsShield(mesh, s, f, z, side, color, r = 5.4) {
  mesh.mark(s, f, z, (g, x, y, turn, stage) => {
    // 뱃전에 세운 둥근 방패: 옆에서 볼수록 납작하다
    const squash = Math.max(0.34, Math.abs(Math.sin(turn + side * 0.9)));
    g.beginPath();
    g.ellipse(x, y, r * (0.5 + 0.5 * squash) + stage, r + stage, 0, 0, Math.PI * 2);
    if (stage) { g.fill(); return; }
    g.fillStyle = color;
    g.fill();
    g.strokeStyle = 'rgba(21,12,29,0.8)';
    g.lineWidth = 0.9;
    g.stroke();
    g.fillStyle = '#f0c869';
    g.beginPath();
    g.ellipse(x, y, r * 0.28, r * 0.34, 0, 0, Math.PI * 2);
    g.fill();
  }, { bias: 0.6 });
}

function vsBarrel(mesh, s, f, z, r = 4.4, h = 8) {
  mesh.post(s, f, z, z + h, r, r * 0.92, '#8a5530', { n: 9, top: '#a56c3e' });
  mesh.mark(s, f, z + h * 0.5, (g, x, y, turn, stage) => {
    if (stage) return;
    g.strokeStyle = '#3d2a2c';
    g.lineWidth = 1.2;
    for (const dy of [-1.6, 1.9]) { g.beginPath(); g.ellipse(x, y + dy, r * 1.0, r * 0.62, 0, 0.1, Math.PI - 0.1); g.stroke(); }
  }, { bias: 0.8 });
}

// ── 내 배 ──
export function vsMyShip(stage = 0) {
  const mesh = vmMesh();
  if (stage === 0) {
    const st = vsStations({ back: -44, front: 48, wide: 19, top: 12, deck: 5, nose: 7, bow: 10, stern: 5 });
    mesh.hull(st, { ...VS_WOOD, planks: 3 });
    for (const f of [-18, 6, 26]) { const q = vsAt(st, f); mesh.box(-q.w * 0.92, q.w * 0.92, f - 2.6, f + 2.6, q.top - 5, q.top - 2.4, '#a56c3e', { line: 0.7 }); }
    vsLantern(mesh, 0, -38, 8, 30);
    return { mesh, st };
  }
  if (stage === 1) {
    const st = vsStations({ back: -58, front: 64, wide: 25, top: 16, deck: 8, nose: 7, bow: 13, stern: 8 });
    mesh.hull(st, { ...VS_WOOD, planks: 4, strakes: 3 });
    mesh.post(0, 14, 8, 84, 2.6, 1.8, '#6b3d26', { n: 7, bias: 1 });
    for (const side of [-1, 1]) vsWing(mesh, side, 13, 30, 82, 40, '#dba94f', '#8a4a26', { crest: (g, x, y) => vsTaegeuk(g, x, y, 6.4, '#fff3d6') });
    for (const side of [-1, 1]) vsCannon(mesh, side * 20, 0, 9, side, 0, 0.9);
    vsBarrel(mesh, 9, -40, 9);
    vsLantern(mesh, -8, -50, 14, 34);
    return { mesh, st };
  }
  if (stage === 2) {
    const st = vsStations({ back: -74, front: 82, wide: 33, top: 15, deck: 14, nose: 14, bow: 9, stern: 7, tail: 0.8 });
    mesh.hull(st, { ...VS_NAVY, planks: 0, strakes: 3 });
    // 윗갑판: 방패널을 두른 싸움 갑판
    const up = vsStations({ back: -68, front: 66, wide: 38, top: 33, deck: 25, nose: 25, bow: 4, stern: 4, tail: 0.86, base: 1 }).map(q => ({ ...q, b: q.w * 0.97 }));
    const lift = up.map(q => ({ ...q }));
    mesh.hull(lift.map(q => ({ ...q })), { side: '#8d4a30', band: '#2f7d78', deck: '#cf9a5e', inner: '#5e3322', rail: '#e2ae62', planks: 6, strakes: 2 });
    vsTower(mesh, 0, -34, 25, 17, 16, 20);
    for (const side of [-1, 1]) for (const f of [-52, -8, 20, 44]) { const q = vsAt(up, f); vsCannon(mesh, side * (q.w - 7), f, 25, side, 0, 0.95); }
    for (const side of [-1, 1]) for (const f of [-62, -30, 6, 32]) { const q = vsAt(up, f); vsShield(mesh, side * q.w, f, 31, side, side > 0 ? '#b7402f' : '#c14a34'); }
    mesh.post(0, 34, 25, 116, 3.2, 2.2, '#6b3d26', { n: 7, bias: 1 });
    for (const side of [-1, 1]) vsWing(mesh, side, 33, 56, 112, 50, '#efe0b8', '#8a5a38', { ribs: 5, sweep: 12, crest: (g, x, y) => vsTaegeuk(g, x, y, 9) });
    vsLantern(mesh, 0, -64, 26, 30, 5);
    return { mesh, st: up };
  }
  const st = vsStations({ back: -84, front: 90, wide: 40, top: 17, deck: 16, nose: 17, bow: 10, stern: 8, tail: 0.8 });
  mesh.hull(st, { ...VS_IRON, planks: 0, strakes: 3 });
  vsShell(mesh);
  vsTower(mesh, 0, VS_DECK4.f, VS_DECK4.z, VS_DECK4.w, VS_DECK4.l, VS_DECK4.h, '#8a2f2a', '#e0b062', 1.2);
  // 꼬리
  mesh.mark(0, -84, 14, (g, x, y, turn, stage) => {
    g.save();
    g.translate(x, y);
    g.rotate(turn * 0.8);
    g.beginPath();
    g.moveTo(-9, -8);
    g.quadraticCurveTo(-6, 8, 5, 15);
    g.quadraticCurveTo(14, 17, 12, 9);
    g.quadraticCurveTo(7, 10, 9, -8);
    g.closePath();
    if (stage) { g.lineWidth = stage * 2; g.stroke(); g.fill(); g.restore(); return; }
    g.fillStyle = '#4d9a78';
    g.fill();
    g.strokeStyle = 'rgba(21,12,29,0.85)';
    g.lineWidth = 1.1;
    g.stroke();
    g.restore();
  }, { bias: 5 });
  for (const side of [-1, 1]) for (const f of [-52, -26, 0, 26, 50]) { const q = vsAt(st, f); vsCannon(mesh, side * (q.w - 4), f, 13, side, 0, 1.0, '#c8923f'); }
  vsDragon(mesh, 80, 22);
  for (const side of [-1, 1]) vsWing(mesh, side, 26, 64, 116, 58, '#c23a2e', '#f0bd55', { ribs: 5, sweep: 20, crest: (g, x, y) => vsTaegeuk(g, x, y, 8.6, '#ffe9b0') });
  mesh.post(0, 27, 52, 120, 3.4, 2.4, '#5a3020', { n: 7, bias: 2.4 });
  return { mesh, st };
}

// 장대(지휘대): 붉은 난간을 두른 높은 자리. 주인공이 여기 선다
function vsTower(mesh, s, f, z, w, l, h, wall = '#8f352c', floor = '#d8a35e', over = 0) {
  mesh.box(s - w, s + w, f - l, f + l, z, z + h, floor, { side: wall, line: 0.9, bias: 0.6 + over });
  mesh.box(s - w - 2.4, s + w + 2.4, f - l - 2.4, f + l + 2.4, z + h, z + h + 2.2, floor, { side: '#b5762f', line: 0.8, bias: 0.8 + over });
  // 벽의 문살
  mesh.mark(s, f - l, z + h * 0.5, (g, x, y, turn, stage) => {
    if (stage) return;
    g.strokeStyle = '#e8b65a';
    g.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      const u = -w + (i / 6) * w * 2;
      const a = vmPoint(turn, s + u, f - l - 0.2, z + 3);
      const b = vmPoint(turn, s + u, f - l - 0.2, z + h - 3);
      g.beginPath();
      g.moveTo(...a);
      g.lineTo(...b);
      g.stroke();
    }
  }, { bias: 0.9 + over });
  const rail = (s0, f0, s1, f1, bias) => {
    mesh.face([[s0, f0, z + h + 2], [s1, f1, z + h + 2], [s1, f1, z + h + 8], [s0, f0, z + h + 8]], '#c0432f', { both: true, line: 0.8, bias });
  };
  rail(s - w - 1, f + l + 1, s + w + 1, f + l + 1, 1 + over);
  rail(s - w - 1, f - l - 1, s - w - 1, f + l + 1, 1 + over);
  rail(s + w + 1, f - l - 1, s + w + 1, f + l + 1, 1 + over);
}

const VS_DECK4 = Object.freeze({ f: -36, z: 46, w: 19, l: 17, h: 8 }); // 거북선의 장대: 주인공이 선다
// 거북 등딱지: 육각 철판과 쇠못
const VS_SHELL = Object.freeze({ back: -84, front: 72, wide: 45, rise: 40, base: 19 });
function vsShellAt(u, v) { // u -1~1 앞뒤, v -1~1 좌우
  const { back, front, wide, rise, base } = VS_SHELL;
  const f = (front + back) / 2 + u * (front - back) / 2;
  const taper = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 3.2));
  const w = wide * (0.36 + 0.64 * taper);
  const s = v * w;
  const z = base + rise * Math.sqrt(Math.max(0, 1 - v * v * 0.94)) * (0.42 + 0.58 * taper) - 6;
  return [s, f, z];
}
function vsShell(mesh) {
  const rows = 14;
  const cols = 10;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const u0 = -1 + (i / rows) * 2;
      const u1 = -1 + ((i + 1) / rows) * 2;
      const v0 = -1 + (j / cols) * 2;
      const v1 = -1 + ((j + 1) / cols) * 2;
      mesh.face([vsShellAt(u0, v0), vsShellAt(u0, v1), vsShellAt(u1, v1), vsShellAt(u1, v0)], '#1f4a45', { line: 0, bias: 0.6 });
    }
  }
  // 육각 철판: 등을 따라 다섯 줄
  const cell = (cu, cv, ru, rv) => Array.from({ length: 6 }, (_, k) => {
    const a = (k / 6) * Math.PI * 2;
    return vsShellAt(cu + Math.cos(a) * ru, Math.max(-1, Math.min(1, cv + Math.sin(a) * rv)));
  });
  for (let r = 0; r < 5; r++) {
    const cv = (r - 2) * 0.4;
    const odd = r % 2;
    for (let i = 0; i < (odd ? 5 : 6); i++) {
      const cu = -0.8 + (i + (odd ? 0.5 : 0)) * 0.315;
      const mid = vsShellAt(cu, cv);
      if (Math.abs(cu) > 0.93 || (Math.abs(mid[0]) < 25 && Math.abs(mid[1] - VS_DECK4.f) < 26)) continue; // 장대가 앉은 자리는 비운다
      const pts = cell(cu, cv, 0.168, 0.205);
      const inner = cell(cu, cv, 0.1, 0.122);
      mesh.face(pts, '#4d9a78', { line: 1.3, bias: 1.1, both: true });
      mesh.face(inner, '#7cc79a', { line: 0.5, bias: 1.3, both: true });
      // 쇠못
      mesh.mark(...mid, (g, x, y, turn, stage) => {
        const tip = vmPoint(turn, mid[0], mid[1], mid[2] + 13);
        g.beginPath();
        g.moveTo(x - 3.2 - stage, y + stage * 0.6);
        g.lineTo(tip[0], tip[1] - stage);
        g.lineTo(x + 3.2 + stage, y + stage * 0.6);
        g.closePath();
        if (stage) { g.fill(); return; }
        g.fillStyle = '#e9edf0';
        g.fill();
        g.fillStyle = '#8d97a6';
        g.beginPath();
        g.moveTo(tip[0], tip[1]);
        g.lineTo(x + 3.2, y);
        g.lineTo(x + 0.4, y);
        g.closePath();
        g.fill();
        g.strokeStyle = 'rgba(21,12,29,0.85)';
        g.lineWidth = 0.7;
        g.beginPath();
        g.moveTo(x - 3.2, y);
        g.lineTo(tip[0], tip[1]);
        g.lineTo(x + 3.2, y);
        g.stroke();
      }, { bias: 1.9 });
    }
  }
}

// 용머리: 뱃머리 위로 솟아 앞을 노려본다. 위에서 보면 뿔 · 눈썹 · 콧등 · 턱수염
export function vsDragon(mesh, f0, z0) {
  // 목
  for (let i = 0; i < 5; i++) {
    const k = i / 5;
    const r = 10.5 - k * 2;
    mesh.tube(0, f0 - 10 + k * 22, z0 + 4 + k * 13, 0, 1, 7, r, r - 0.6, '#3b8a66', { n: 9, bias: 1.2 + k * 0.2, line: 0 });
  }
  mesh.mark(0, f0 + 20, z0 + 24, (g, x, y, turn, stage) => vsDragonHead(g, x, y, turn, stage), { bias: 4 });
}
function vsDragonHead(g, x, y, turn, stage) {
  g.save();
  g.translate(x, y);
  g.rotate(turn * 0.8);
  const part = (fill, path, line = 1) => {
    g.beginPath();
    path(g);
    if (stage) { g.lineWidth = stage * 2; g.stroke(); g.fill(); return; }
    g.fillStyle = fill;
    g.fill();
    if (line) { g.strokeStyle = 'rgba(21,12,29,0.85)'; g.lineWidth = line; g.stroke(); }
  };
  // 갈기
  for (const side of [-1, 1]) part('#d9502f', p => { p.moveTo(side * 5, 8); p.quadraticCurveTo(side * 20, 12, side * 22, 1); p.quadraticCurveTo(side * 17, 5, side * 14, -1); p.quadraticCurveTo(side * 19, -4, side * 18, -11); p.quadraticCurveTo(side * 12, -5, side * 7, -6); p.closePath(); });
  // 뿔
  for (const side of [-1, 1]) part('#f2dfae', p => { p.moveTo(side * 4, -1); p.quadraticCurveTo(side * 9, 8, side * 17, 14); p.quadraticCurveTo(side * 12, 15, side * 6, 8); p.lineTo(side * 1.5, 3); p.closePath(); });
  // 머리통과 콧등
  part('#469a70', p => { p.moveTo(-11, -4); p.quadraticCurveTo(-12, 8, 0, 9); p.quadraticCurveTo(12, 8, 11, -4); p.quadraticCurveTo(10, -13, 6.5, -20); p.quadraticCurveTo(0, -25, -6.5, -20); p.quadraticCurveTo(-10, -13, -11, -4); p.closePath(); }, 1.2);
  if (!stage) {
    g.fillStyle = 'rgba(214,255,196,0.35)';
    g.beginPath();
    g.moveTo(-9, -3);
    g.quadraticCurveTo(-8, -14, -4, -20);
    g.quadraticCurveTo(-3, -10, -4, 2);
    g.closePath();
    g.fill();
  }
  part('#5fb584', p => { p.moveTo(-4, -8); p.quadraticCurveTo(-6, -18, -4.6, -21); p.quadraticCurveTo(0, -24, 4.6, -21); p.quadraticCurveTo(6, -18, 4, -8); p.quadraticCurveTo(0, -5, -4, -8); p.closePath(); }, 0.8);
  for (const side of [-1, 1]) {
    part('#ffcf4a', p => p.ellipse(side * 6.4, -5.5, 3.5, 2.7, side * 0.5, 0, Math.PI * 2), 0.9);
    if (!stage) { g.fillStyle = '#7a1420'; g.beginPath(); g.ellipse(side * 6.6, -6.3, 1.2, 1.6, 0, 0, Math.PI * 2); g.fill(); }
    part('#f0b54a', p => { p.moveTo(side * 2, -7); p.quadraticCurveTo(side * 6, -11, side * 12, -6); p.quadraticCurveTo(side * 7, -8, side * 3, -4); p.closePath(); }, 0.7);
    if (!stage) { g.fillStyle = '#143a2c'; g.beginPath(); g.ellipse(side * 2.4, -19.2, 1.1, 0.8, 0, 0, Math.PI * 2); g.fill(); }
    // 수염
    if (!stage) { g.strokeStyle = '#f0b54a'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(side * 5, -18); g.quadraticCurveTo(side * 14, -24, side * 15, -13); g.stroke(); }
  }
  g.restore();
}

// ── 게 해적단의 배 ── 검은 나무에 핏빛 띠. skin: 'pirate' | 'ghost'
const VS_FOE = Object.freeze({
  pirate: Object.freeze({ side: '#4b2a30', band: '#8f2f33', deck: '#96684c', inner: '#3a2027', rail: '#b0483c', sail: '#3a2c3e', trim: '#d04a3c', bone: '#f2e4c8', metal: '#6f7482', log: '#7d5a3e' }),
  ghost: Object.freeze({ side: '#2f5a64', band: '#3f8f92', deck: '#78b4ae', inner: '#24444e', rail: '#8fe0d0', sail: '#a9e8dc', trim: '#e6fff4', bone: '#123c46', metal: '#8fc6c8', log: '#5f8f90' }),
});
// 해적 표: 집게를 든 게 머리뼈
function vsCrabMark(g, x, y, r, color, eye) {
  g.fillStyle = color;
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.beginPath();
  g.ellipse(x, y, r, r * 0.78, 0, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = r * 0.34;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(x + side * r * 0.7, y - r * 0.4);
    g.quadraticCurveTo(x + side * r * 1.6, y - r * 0.6, x + side * r * 1.4, y - r * 1.4);
    g.stroke();
    g.beginPath();
    g.arc(x + side * r * 1.25, y - r * 1.6, r * 0.46, side > 0 ? -0.5 : Math.PI - 2.4, side > 0 ? 2.4 + 1.2 : Math.PI + 0.5 + 1.2);
    g.stroke();
    for (const k of [0.1, 0.55]) {
      g.beginPath();
      g.moveTo(x + side * r * 0.8, y + r * k);
      g.lineTo(x + side * r * 1.5, y + r * (k + 0.45));
      g.stroke();
    }
  }
  g.fillStyle = eye;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.ellipse(x + side * r * 0.38, y - r * 0.12, r * 0.22, r * 0.28, 0, 0, Math.PI * 2);
    g.fill();
  }
}

// 사람을 가둔 우리: 창살 사이로 얼굴이 보인다(들이받아 부수면 풀려난다)
function vsCage(mesh, s, f, z, w, l, h, heads, P) {
  mesh.box(s - w, s + w, f - l, f + l, z, z + 1.5, '#5a3a34', { line: 0.8, bias: 0.3 });
  const spots = [];
  for (let i = 0; i < heads; i++) spots.push([s + (((i * 7) % 5) / 4 - 0.5) * w * 1.3, f + (((i * 3) % 4) / 3 - 0.5) * l * 1.2]);
  spots.sort((a, b) => b[1] - a[1]);
  spots.forEach(([a, b], i) => mesh.mark(a, b, z + 1.5, (g, x, y, turn, stage) => {
    if (stage) return;
    g.save();
    g.translate(x, y);
    g.scale(i % 2 ? -0.44 : 0.44, 0.44);
    figDrawPerson(g, 0, false, { variant: i }, i % 3 === 1 ? 'cheer' : 'crouch', false);
    g.restore();
  }, { bias: 0.9 + i * 0.01 }));
  mesh.mark(s, f, z + h, (g, x, y, turn, stage) => {
    const p = (a, b, c) => vmPoint(turn, s + a * w, f + b * l, z + c * h);
    const seg = (a, b) => { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); };
    g.lineWidth = 1.5 + (stage ? stage * 1.3 : 0);
    if (!stage) g.strokeStyle = P.metal;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0], [-0.5, -1], [0.5, -1]]) seg(p(a, b, 0), p(a, b, 1));
    if (!stage) g.strokeStyle = vmMix(P.metal, '#ffffff', 0.25);
    g.lineWidth = 2 + (stage ? stage * 1.3 : 0);
    const c = [p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)];
    for (let i = 0; i < 4; i++) seg(c[i], c[(i + 1) % 4]);
    g.lineWidth = 1.3 + (stage ? stage * 1.3 : 0);
    for (const u of [-0.5, 0, 0.5]) seg(p(u, -1, 1), p(u, 1, 1));
  }, { bias: 2 });
}

// kind: raft 뗏목 · sloop 쪽배 · galley 큰 배 · powder 화약선 · flag 기함
export function vsFoeShip(kind, skin = 'pirate') {
  const P = VS_FOE[skin];
  const mesh = vmMesh();
  const wood = { side: P.side, band: P.band, deck: P.deck, inner: P.inner, rail: P.rail };
  const mark = r => ({ crest: (g, x, y) => vsCrabMark(g, x, y, r, P.bone, P.sail) });
  if (kind === 'raft') {
    for (let i = 0; i < 5; i++) mesh.tube(-14 + i * 7, -21 + (i % 2) * 3, 3, 0, 1, 40 - (i % 2) * 5, 3.8, 3.6, P.log, { n: 7, mouth: '#c99a68', line: 0.7 });
    for (const f of [-12, 12]) mesh.box(-17, 17, f - 1.4, f + 1.4, 6, 8, P.inner, { line: 0.6, bias: 0.5 });
    return { mesh, st: null };
  }
  if (kind === 'sloop') {
    const st = vsStations({ back: -48, front: 56, wide: 21, top: 15, deck: 8, nose: 3, bow: 13, stern: 9 });
    mesh.hull(st, { ...wood, planks: 3, strakes: 3 });
    mesh.post(0, 10, 8, 78, 2.4, 1.6, P.inner, { n: 7, bias: 1 });
    for (const side of [-1, 1]) vsWing(mesh, side, 9, 28, 74, 34, P.sail, P.trim, mark(5));
    for (const side of [-1, 1]) vsCannon(mesh, side * 16, -8, 8, side, 0, 0.8, P.metal);
    vsRedLamp(mesh, 0, -42, 14, 24);
    return { mesh, st };
  }
  if (kind === 'powder') {
    const st = vsStations({ back: -42, front: 44, wide: 22, top: 13, deck: 6, nose: 8, bow: 8, stern: 6 });
    mesh.hull(st, { ...wood, planks: 3, strakes: 2 });
    for (const [s, f] of [[-9, 18], [9, 18], [-10, 2], [10, 2], [0, 10], [-9, -14], [9, -14], [0, -6]]) vsBarrel(mesh, s, f, 6, 6.4, 11);
    for (const [s, f] of [[-5, 10], [6, 6], [0, -4]]) vsBarrel(mesh, s, f, 17, 6.2, 11);
    mesh.mark(0, 4, 24, (g, x, y, turn, stage) => {
      g.beginPath();
      g.arc(x, y, 6.4 + stage, 0, Math.PI * 2);
      if (stage) { g.fill(); return; }
      g.fillStyle = '#e2442f';
      g.fill();
      g.strokeStyle = '#3a1418';
      g.lineWidth = 1;
      g.stroke();
      g.fillStyle = '#ffe08a'; // 불꽃 표
      g.beginPath();
      g.moveTo(x, y - 4.6);
      g.quadraticCurveTo(x + 4.6, y + 0.5, x + 2, y + 3.4);
      g.quadraticCurveTo(x, y + 5, x - 2.2, y + 3.2);
      g.quadraticCurveTo(x - 4.2, y, x - 1.2, y - 1.4);
      g.closePath();
      g.fill();
    }, { bias: 3 });
    return { mesh, st };
  }
  if (kind === 'galley') {
    const st = vsStations({ back: -72, front: 82, wide: 35, top: 25, deck: 16, nose: 7, bow: 15, stern: 13, tail: 0.76 });
    mesh.hull(st, { ...wood, planks: 5, strakes: 3 });
    vsCage(mesh, 0, -14, 16, 17, 15, 22, 6, P);
    for (const side of [-1, 1]) for (const f of [-34, -8, 18]) { const q = vsAt(st, f); vsCannon(mesh, side * (q.w - 5), f, 17, side, 0, 0.95, P.metal); }
    mesh.post(0, 26, 16, 112, 3.2, 2, P.inner, { n: 7, bias: 1 });
    for (const side of [-1, 1]) vsWing(mesh, side, 25, 50, 106, 48, P.sail, P.trim, { ribs: 5, ...mark(7.4) });
    mesh.box(-19, 19, -68, -50, 18, 34, P.deck, { side: P.band, line: 0.9, bias: 0.4 });
    vsRedLamp(mesh, -12, -64, 34, 18);
    vsRedLamp(mesh, 12, -64, 34, 18);
    return { mesh, st };
  }
  // 기함: 뱃머리에 집게, 우리 둘, 돛대 둘
  const st = vsStations({ back: -104, front: 108, wide: 50, top: 33, deck: 22, nose: 14, bow: 19, stern: 18, tail: 0.76, n: 13 });
  mesh.hull(st, { ...wood, planks: 7, strakes: 3, railWide: 3.4 });
  vsCage(mesh, 0, -36, 22, 26, 17, 25, 9, P);
  for (const side of [-1, 1]) for (const f of [-62, -34, -6, 22, 48]) { const q = vsAt(st, f); vsCannon(mesh, side * (q.w - 6), f, 23, side, 0, 1.15, '#c8923f'); }
  mesh.post(0, 8, 22, 140, 4, 2.6, P.inner, { n: 7, bias: 1 });
  for (const side of [-1, 1]) vsWing(mesh, side, 7, 62, 134, 64, P.sail, '#e0a94e', { ribs: 6, sweep: 14, ...mark(10) });
  mesh.box(-32, 32, -100, -74, 26, 48, P.deck, { side: P.band, line: 1, bias: 0.4 });
  mesh.box(-34, 34, -102, -72, 48, 51, '#e0a94e', { side: '#a8692c', line: 0.8, bias: 0.6 });
  for (const side of [-1, 1]) vsClaw(mesh, side * 20, 92, 34, side);
  for (const s of [-24, 0, 24]) vsRedLamp(mesh, s, -92, 51, 16);
  return { mesh, st };
}

function vsRedLamp(mesh, s, f, z, h) {
  mesh.post(s, f, z, z + h, 1.1, 0.9, '#3a2027', { n: 5 });
  mesh.mark(s, f, z + h, (g, x, y, turn, stage) => {
    g.beginPath();
    g.ellipse(x, y, 4 + stage, 4.8 + stage, 0, 0, Math.PI * 2);
    if (stage) { g.fill(); return; }
    g.fillStyle = '#e23c34';
    g.fill();
    g.fillStyle = '#ffc48a';
    g.beginPath();
    g.ellipse(x - 0.6, y - 0.6, 1.9, 2.4, 0, 0, Math.PI * 2);
    g.fill();
  }, { bias: 1 });
}

// 기함 뱃머리의 집게
function vsClaw(mesh, s, f, z, side) {
  mesh.mark(s, f, z, (g, x, y, turn, stage) => {
    g.save();
    g.translate(x, y);
    g.rotate(turn + side * 0.2);
    g.scale(side, 1);
    const part = (fill, path) => {
      g.beginPath();
      path(g);
      if (stage) { g.lineWidth = stage * 2; g.stroke(); g.fill(); return; }
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = 'rgba(21,12,29,0.85)';
      g.lineWidth = 1.2;
      g.stroke();
    };
    part('#c23c32', p => { p.moveTo(-8, 10); p.quadraticCurveTo(-15, -4, -7, -20); p.quadraticCurveTo(-4, -28, 3, -31); p.quadraticCurveTo(0, -22, 2, -14); p.lineTo(5, -12); p.quadraticCurveTo(6, -22, 13, -26); p.quadraticCurveTo(15, -12, 10, -2); p.quadraticCurveTo(8, 6, 6, 11); p.closePath(); });
    if (!stage) {
      g.fillStyle = 'rgba(255,190,150,0.5)';
      g.beginPath();
      g.ellipse(-6, -8, 2.4, 9, 0.2, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }, { bias: 3 });
}

// 두 동강: 앞쪽(+1) 또는 뒤쪽(-1) 면만 남긴 것. 부서진 자리는 들쭉날쭉하다
export function vsHalf(mesh, sign, cut = 0) {
  const out = vmMesh();
  for (const face of mesh.faces) {
    if (face.at) { if ((face.at[1] - cut) * sign > 0) out.faces.push(face); continue; }
    let f = 0;
    for (const p of face.pts) f += p[1];
    if ((f / face.pts.length - cut) * sign > -2) out.faces.push(face);
  }
  return out;
}

export const VS_FOE_BOX = Object.freeze({
  raft: Object.freeze({ x: -32, y: -34, w: 64, h: 66 }),
  sloop: Object.freeze({ x: -76, y: -90, w: 152, h: 152 }),
  powder: Object.freeze({ x: -58, y: -64, w: 116, h: 112 }),
  galley: Object.freeze({ x: -106, y: -126, w: 212, h: 214 }),
  flag: Object.freeze({ x: -144, y: -166, w: 288, h: 288 }),
});

export const VS_BOX = Object.freeze([
  Object.freeze({ x: -66, y: -74, w: 132, h: 132 }),
  Object.freeze({ x: -84, y: -114, w: 168, h: 186 }),
  Object.freeze({ x: -106, y: -140, w: 212, h: 232 }),
  Object.freeze({ x: -124, y: -152, w: 248, h: 256 }),
]);
