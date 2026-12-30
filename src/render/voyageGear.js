// v0.35 배에 다는 장비의 모습(규칙은 core/voyageParts.js). 고른 장비가 갑판 위에 그대로 실려, 판마다 배가 다르게 생긴다.
// 배의 면(voyageShipArt.vsMyShip)에 덧붙여 함께 굽는다: 매 프레임 따로 그리지 않는다.
//   자리는 [우현 s, 앞 f, 위 z]. 배 단계(1 돛단배 · 2 판옥선 · 3 거북선)마다 놓이는 데가 다르다. 나룻배(0)에는 장비가 없지만 시험판을 위해 1의 자리를 쓴다
import { vmMix, vmPoint } from './voyageMesh.js';
import { vsCannon, vsDragon, vsWing } from './voyageShipArt.js';

const VG_IRON = '#7f8796';
const VG_INK = 'rgba(21,12,29,0.85)';
const vgRow = (...rows) => Object.freeze(rows.map(Object.freeze));
// 장비마다 [돛단배, 판옥선, 거북선]의 자리. 배열의 뜻은 VG_FIT의 함수마다 다르다
// 돛이 높이 솟아 뱃머리 쪽 갑판을 가린다: 보여야 하는 것은 돛대보다 뒤(f가 작은 쪽)에 둔다
const VG_AT = Object.freeze({
  cannon: vgRow([13, -10, 9, 1.55], [17, -2, 26, 2], [20, -5, 53, 2.25]),
  rockets: vgRow([-1, -40, 9, 0.95], [-13, 1, 26, 1.05], [-14, -2, 56, 1.15]),
  dragon: vgRow([50, 15], [70, 25], null),
  harpoon: vgRow([-15, -10, 11, 0.95], [-31, -10, 29, 1.15], [-34, -14, 41, 1.25]),
  drum: vgRow([13, -30, 9, 0.95], [28, -36, 26, 1.25], [26, -62, 40, 1.25]),
  bombs: vgRow([-14, -30, 9, 0.85], [-28, -36, 26, 1.1], [-25, -64, 39, 1.2]),
  // 가시: 뱃전을 따라 [f, 반폭] · 높이 · 길이 · 충각 [f, z, 길이, 굵기]
  thorns: vgRow([[[-40, 21], [-20, 25], [2, 25], [22, 23], [40, 16]], 11, 11, [58, 8, 36, 5.6]], [[[-60, 35], [-38, 39], [-14, 39], [10, 39], [32, 37], [52, 30]], 22, 13, [78, 9, 42, 7.6]], [[[-66, 36], [-40, 41], [-14, 41], [12, 41], [36, 40], [60, 33]], 13, 16, [84, 8, 40, 8.4]]),
  // 방패: 뱃전에서 꽃잎처럼 바깥으로 젖혀 세운다. [앞 s, f, 뒤 s, f] · 아래 z · 솟는 높이 · 젖히는 폭
  plates: vgRow([[[17, 40, 24, 20], [25, 18, 26, -4], [26, -6, 23, -28]], 14, 13, 13], [[[27, 58, 36, 34], [38, 32, 39, 6], [39, 4, 38, -24], [38, -26, 35, -52]], 31, 15, 15], [[[30, 72, 40, 44], [41, 42, 42, 12], [42, 10, 42, -22], [42, -24, 38, -54]], 20, 17, 18]),
  sails: vgRow([-52, 12, 46, 27], [-72, 24, 66, 37], [-82, 32, 74, 42]),
});

function vgSpike(mesh, s, f, z, ds, df, len, r, color = '#c9d0da') {
  mesh.tube(s, f, z, ds, df, len, r, 0.35, color, { n: 6, bias: 0.8, line: 0 });
  mesh.tube(s - ds * 1.2, f - df * 1.2, z, ds, df, 2.6, r * 1.35, r * 1.2, VG_IRON, { n: 6, bias: 0.7, line: 0.6 });
}
// 로켓 화살 묶음(신기전): 기울인 틀에 열두 발이 꽂혀 있다
function vgRack(mesh, s, f, z, k) {
  const w = 12 * k;
  const l = 7 * k;
  mesh.box(s - w, s + w, f - l, f + l, z, z + 5 * k, '#8a4a30', { side: '#6b3324', line: 0.8, bias: 0.5 });
  mesh.box(s - w - 1.5, s + w + 1.5, f - l - 1.5, f + l + 1.5, z + 5 * k, z + 8 * k, '#c2453a', { side: '#8f2f2a', line: 0.8, bias: 0.7 });
  for (let row = 2; row >= 0; row--) {
    for (let i = 0; i < 4; i++) {
      const a = s + (i - 1.5) * 5.6 * k;
      const b = f + (row - 1) * 4.2 * k;
      mesh.mark(a, b, z + 9 * k, (g, x, y, turn, stage) => {
        const tip = vmPoint(turn, a, b + 7 * k, z + 25 * k);
        const low = [x, y];
        g.lineCap = 'round';
        if (stage) { g.lineWidth = 2.4 * k + stage * 2; g.beginPath(); g.moveTo(...low); g.lineTo(...tip); g.stroke(); return; }
        g.strokeStyle = '#e8d2a0';
        g.lineWidth = 1.7 * k;
        g.beginPath(); g.moveTo(...low); g.lineTo(...tip); g.stroke();
        // 화약통과 촉
        const mid = [low[0] + (tip[0] - low[0]) * 0.62, low[1] + (tip[1] - low[1]) * 0.62];
        g.strokeStyle = '#e2503a';
        g.lineWidth = 3.4 * k;
        g.beginPath(); g.moveTo(...mid); g.lineTo(low[0] + (tip[0] - low[0]) * 0.9, low[1] + (tip[1] - low[1]) * 0.9); g.stroke();
        g.fillStyle = '#f3f6fa';
        g.beginPath(); g.arc(tip[0], tip[1], 1.7 * k, 0, Math.PI * 2); g.fill();
      }, { bias: 1.4 + (2 - row) * 0.2 });
    }
  }
}
function vgHarpoon(mesh, s, f, z, k) {
  mesh.post(s, f, z, z + 7 * k, 3.6 * k, 2.8 * k, '#6b3d26', { n: 7, bias: 0.6 });
  mesh.tube(s, f - 12 * k, z + 9 * k, 0.16, 1, 22 * k, 3 * k, 2.4 * k, '#8d5a34', { n: 7, bias: 1 });
  mesh.mark(s + 3 * k, f + 14 * k, z + 10 * k, (g, x, y, turn, stage) => {
    const tail = vmPoint(turn, s, f - 14 * k, z + 10 * k);
    const tip = vmPoint(turn, s + 5 * k, f + 30 * k, z + 11 * k);
    const a = Math.atan2(tip[1] - tail[1], tip[0] - tail[0]);
    g.lineCap = 'round';
    g.lineWidth = 2.6 * k + (stage ? stage * 2 : 0);
    if (!stage) g.strokeStyle = '#dfe5ee';
    g.beginPath(); g.moveTo(...tail); g.lineTo(...tip); g.stroke();
    g.beginPath();
    g.moveTo(tip[0] + Math.cos(a) * 7 * k, tip[1] + Math.sin(a) * 7 * k);
    for (const t of [2.5, -2.5]) g.lineTo(tip[0] + Math.cos(a + t) * 9 * k, tip[1] + Math.sin(a + t) * 9 * k);
    g.closePath();
    if (stage) { g.lineWidth = stage * 2; g.stroke(); g.fill(); return; }
    g.fillStyle = '#f4f7fb';
    g.fill();
    g.strokeStyle = VG_INK;
    g.lineWidth = 0.9;
    g.stroke();
  }, { bias: 1.6 });
  // 감아 둔 밧줄
  mesh.mark(s, f - 9 * k, z + 2, (g, x, y, turn, stage) => {
    g.beginPath(); g.ellipse(x, y, 6 * k + (stage || 0), 4 * k + (stage || 0), 0, 0, Math.PI * 2);
    if (stage) { g.fill(); return; }
    g.fillStyle = '#c9a567'; g.fill();
    g.strokeStyle = 'rgba(90,56,26,0.8)'; g.lineWidth = 0.9;
    for (const r of [0.86, 0.56, 0.26]) { g.beginPath(); g.ellipse(x, y, 6 * k * r, 4 * k * r, 0, 0, Math.PI * 2); g.stroke(); }
  }, { bias: 0.5 });
}
// 싸움북: 붉은 통에 흰 가죽, 태극 무늬
function vgDrum(mesh, s, f, z, k) {
  const r = 8 * k;
  mesh.box(s - r, s + r, f - r * 0.7, f + r * 0.7, z, z + 3 * k, '#6b3d26', { line: 0.7, bias: 0.4 });
  mesh.post(s, f, z + 3 * k, z + 14 * k, r, r, '#c23a2e', { n: 12, top: '#f4e6c6', bias: 0.7 });
  mesh.mark(s, f, z + 14 * k, (g, x, y, turn, stage) => {
    if (stage) return;
    g.save();
    g.translate(x, y);
    g.scale(1, 0.8);
    g.strokeStyle = '#8f2a22';
    g.lineWidth = 1.6 * k;
    g.beginPath(); g.arc(0, 0, r * 0.94, 0, Math.PI * 2); g.stroke();
    for (const [color, a] of [['#d8402f', Math.PI], ['#2f63b8', 0]]) {
      g.fillStyle = color;
      g.beginPath(); g.arc(0, 0, r * 0.56, a, a + Math.PI); g.fill();
    }
    g.fillStyle = '#d8402f'; g.beginPath(); g.arc(r * 0.28, 0, r * 0.28, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2f63b8'; g.beginPath(); g.arc(-r * 0.28, 0, r * 0.28, 0, Math.PI * 2); g.fill();
    g.restore();
  }, { bias: 1.3 });
}
// 비격진천뢰: 상자에 담긴 무쇠 폭탄 셋
function vgBombs(mesh, s, f, z, k) {
  mesh.box(s - 10 * k, s + 10 * k, f - 8 * k, f + 8 * k, z, z + 5 * k, '#a56c3e', { side: '#7d4a2c', line: 0.8, bias: 0.5 });
  for (const [a, b, c] of [[-4.6, 2, 9], [4.8, 2.4, 9], [0, -3.4, 9.6], [0.4, 0, 16]]) {
    mesh.mark(s + a * k, f + b * k, z + c * k, (g, x, y, turn, stage) => {
      const r = 5.2 * k;
      g.beginPath(); g.arc(x, y, r + (stage || 0), 0, Math.PI * 2);
      if (stage) { g.fill(); return; }
      const ball = g.createRadialGradient(x - r * 0.4, y - r * 0.45, 0.5, x, y, r);
      ball.addColorStop(0, '#8b93a6'); ball.addColorStop(0.5, '#454a5c'); ball.addColorStop(1, '#23212f');
      g.fillStyle = ball; g.fill();
      g.strokeStyle = VG_INK; g.lineWidth = 0.9; g.stroke();
      g.fillStyle = '#ffb545'; g.beginPath(); g.arc(x + r * 0.3, y - r * 0.8, 1.5 * k, 0, Math.PI * 2); g.fill();
    }, { bias: 1 + c * 0.05 });
  }
}
// 뱃전에 두른 큰 방패: 붉은 판에 금테
function vgPlates(mesh, panels, z, rise, flare) {
  for (const side of [-1, 1]) {
    for (const [s0, f0, s1, f1] of panels) {
      const at = (u, v) => [side * (s0 + (s1 - s0) * u + flare * v), f0 + (f1 - f0) * u, z + rise * v];
      mesh.face([at(0.03, 0), at(0.97, 0), at(0.97, 0.8), at(0.5, 1.08), at(0.03, 0.8)], '#a52c26', { both: true, line: 1.2, bias: 1.2 });
      mesh.face([at(0.14, 0.12), at(0.86, 0.12), at(0.86, 0.72), at(0.5, 0.94), at(0.14, 0.72)], '#d9503e', { both: true, line: 0.8, bias: 1.4 });
      mesh.face([at(0.3, 0.44), at(0.5, 0.18), at(0.7, 0.44), at(0.5, 0.74)], '#ffcf5e', { both: true, line: 0.7, bias: 1.6 });
    }
  }
}

// 고른 장비를 배의 면에 덧붙인다
export function vgFit(mesh, stage, parts) {
  const i = Math.max(0, stage - 1);
  for (const id of parts) {
    const at = VG_AT[id] && VG_AT[id][i];
    if (id === 'cannon') vsCannon(mesh, at[0], at[1], at[2], 0, 1, at[3], '#4b5266');
    else if (id === 'rockets') vgRack(mesh, ...at);
    else if (id === 'harpoon') vgHarpoon(mesh, ...at);
    else if (id === 'drum') vgDrum(mesh, ...at);
    else if (id === 'bombs') vgBombs(mesh, ...at);
    else if (id === 'plates') vgPlates(mesh, ...at);
    else if (id === 'sails') {
      const [f, z0, z1, wide] = at;
      mesh.post(0, f, z0, z1 + 5, 2.4, 1.7, '#6b3d26', { n: 7, bias: 1 });
      for (const side of [-1, 1]) vsWing(mesh, side, f, z0 + (z1 - z0) * 0.18, z1, wide, '#3f8fc4', '#e9f4ff', { ribs: 3, sweep: 9 });
    } else if (id === 'thorns') {
      const [rows, z, len, ram] = at;
      for (const side of [-1, 1]) for (const [f, w] of rows) vgSpike(mesh, side * (w - 1), f, z, side, 0.28, len, 3.1);
      const [f, rz, rl, rr] = ram;
      mesh.tube(0, f, rz, 0, 1, rl, rr, 0.6, '#dfe5ee', { n: 8, bias: 2.2, line: 0 });
      mesh.tube(0, f - 2, rz, 0, 1, 5, rr * 1.3, rr * 1.15, vmMix(VG_IRON, '#ffd27a', 0.35), { n: 8, bias: 2, line: 0.8 });
    } else if (id === 'dragon') {
      if (at) vsDragon(mesh, at[0], at[1]);
      else {
        // 거북선에는 이미 용머리가 있다: 입에 불을 문 모습으로 바뀐다
        mesh.mark(0, 106, 40, (g, x, y, turn, step) => {
          if (step) return;
          g.save();
          g.translate(x, y);
          g.rotate(turn * 0.8);
          for (const [r, color] of [[15, 'rgba(255,96,40,0.55)'], [10, 'rgba(255,176,60,0.8)'], [5.4, '#fff3c0']]) {
            g.fillStyle = color;
            g.beginPath();
            g.moveTo(-r * 0.8, 2);
            g.quadraticCurveTo(-r * 0.9, -r * 0.7, 0, -r * 1.7);
            g.quadraticCurveTo(r * 0.9, -r * 0.7, r * 0.8, 2);
            g.quadraticCurveTo(0, r * 0.6, -r * 0.8, 2);
            g.fill();
          }
          g.restore();
        }, { bias: 6 });
      }
    }
  }
}
