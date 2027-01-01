// 날치: 바다의 떼(나방 자리, enemy.look 'fish'). v0.34에 그렸고 v0.35 항해(voyageFoes.voySchool)가 쓴다
// 배에서 내려다보는 적이라 위에서 본 모습이 본모습이다: 가는 쪽으로 몸을 통째로 돌려 그린다(놓는 일은 packFx.js).
// 헤엄칠 때는 날개를 접어 은빛 몸만 보이고, 뛰어오르기 직전에 주황 날개를 편다. 색과 윤곽이 바뀌는 것이 곧 예고다.
// v0.40 몸이 쪽빛일 때는 밤바다와 밝기가 같아 떼가 통째로 물에 묻혔다. 은빛으로 바꿔 떼가 덩어리로 보인다.
// 옆모습은 카드 · 도감(날아오른 모습)과 갯벌(파닥이는 모습)에만 쓴다.
//   mbDrawFishTop(g, pose, f)  0 헤엄 · 1 겨눔 · 2 뛰어오름. 원점은 몸 한가운데, 오른쪽(+x)을 본다
//   mbDrawFish(g, pose, f)     0 날아오름 · 1 파닥임. 원점은 발밑 가운데
import { TAU } from '../core/math.js';
import { PEN_FOE, penBlob, penCurve, penDot, penFigure, penFill, penLine, penOnly, penPart, penShadow, penSpike } from './pen.js';

const FA_BONE = Object.freeze(['#c08a3c', '#f2d48a', '#fff6d6']);
const FA = Object.freeze({
  body: '#c6d2f6', shade: '#6f78bf', light: '#ffffff', stripe: '#ffffff', belly: '#e8eef4', bellyShade: '#9fb0cc',
  wing: '#ff8d58', wingShade: '#b43a5e', wingLight: '#ffdca0', ray: 'rgba(112,24,58,0.62)', spot: '#fff3cf',
  eye: '#160c22', iris: '#ffd23f', gum: '#7a1f3e', halo: PEN_FOE,
});
const faPhase = f => (f / 8) * TAU;

// ── 위에서 본 몸 ── 코(17)에서 꼬리 뿌리(-15)까지. 헤엄치면 뒤로 갈수록 크게 휜다
const FA_NOSE = 17;
const FA_TAIL = -15;
const FA_WIDE = Object.freeze([[0, 2.9], [0.07, 5], [0.24, 6.7], [0.48, 6], [0.72, 3.5], [1, 1.6]]);
function faSway(x, ph, power) {
  const t = (FA_NOSE - x) / (FA_NOSE - FA_TAIL);
  return Math.sin(ph + t * 2.7) * power * t ** 1.35;
}
// 날개 하나(아래쪽 +y). open 0 접음 ~ 1 활짝. 살 다섯이 부채처럼 펴진다
function faWing(g, root, open, flap) {
  const a0 = 2.92 + (1.62 - 2.92) * open + flap;
  const a1 = 3.06 + (2.78 - 3.06) * open + flap * 0.5;
  const long = 18 + 12 * open;
  const tip = i => {
    const a = a0 + ((a1 - a0) * i) / 4;
    const l = long * (1 - 0.085 * i - 0.018 * i * i);
    return [root[0] + Math.cos(a) * l, root[1] + Math.sin(a) * l];
  };
  penPart(g, FA.wing, p => {
    p.moveTo(root[0] + 3.4, root[1] - 1);
    const [x0, y0] = tip(0);
    p.quadraticCurveTo(root[0] + (x0 - root[0]) * 0.55 + 3.2 * open, root[1] + (y0 - root[1]) * 0.5, x0, y0);
    for (let i = 1; i < 5; i++) {
      const [xa, ya] = tip(i - 1);
      const [xb, yb] = tip(i);
      const pull = 0.84;
      p.quadraticCurveTo(root[0] + ((xa + xb) / 2 - root[0]) * pull, root[1] + ((ya + yb) / 2 - root[1]) * pull, xb, yb);
    }
    p.quadraticCurveTo(root[0] - 6, root[1] + 1.4 * open, root[0] - 4.6, root[1] - 1.6);
    p.closePath();
  }, {
    shade: FA.wingShade, light: FA.wingLight, sx: 1.6, sy: 2.2, lx: 1.2, ly: 1.5, line: 0.9,
    inside: c => {
      c.strokeStyle = FA.ray;
      c.lineWidth = 1.1;
      c.beginPath();
      for (let i = 0; i < 5; i++) { const [x, y] = tip(i); c.moveTo(root[0], root[1]); c.lineTo(x, y); }
      c.stroke();
      if (open < 0.3) return;
      c.fillStyle = FA.spot;
      for (let i = 0; i < 4; i++) {
        const [xa, ya] = tip(i);
        const [xb, yb] = tip(i + 1);
        for (const [k, r] of [[0.76, 1.5], [0.52, 1.1]]) { c.beginPath(); c.arc(root[0] + ((xa + xb) / 2 - root[0]) * k, root[1] + ((ya + yb) / 2 - root[1]) * k, r, 0, TAU); c.fill(); }
      }
    },
  });
}
const FA_POSE = Object.freeze([
  { open: 0, sway: 4.4, flap: 0 },
  { open: 0.62, sway: 1.1, flap: 0.1 },
  { open: 1, sway: 1.3, flap: 0.13 },
]);
export function mbDrawFishTop(g, pose, f) {
  const o = FA_POSE[pose] || FA_POSE[0];
  const ph = faPhase(f);
  const at = x => faSway(x, ph, o.sway);
  const flap = Math.sin(ph * 2) * o.flap;
  if (pose === 0) {
    // 수면 바로 밑: 등이 가르는 잔물결 두 줄
    g.lineCap = 'round';
    for (const [w, a, l] of [[1.7, 0.72, 0], [1.1, 0.4, 5]]) {
      g.strokeStyle = `rgba(226,246,255,${a})`;
      g.lineWidth = w;
      g.beginPath();
      for (const s of [-1, 1]) { g.moveTo(11 - l, s * (7.6 + l * 0.7)); g.quadraticCurveTo(-3 - l, s * (12.6 + l * 0.7), -20 - l, s * (16.4 + l * 0.8 + Math.sin(ph + s) * 0.8)); }
      g.stroke();
    }
  }
  penFigure(g, () => {
    // 꼬리: 갈래진 지느러미
    const ty = at(FA_TAIL);
    const swing = (at(FA_TAIL) - at(-9)) * 0.55;
    penPart(g, FA.wing, p => { p.moveTo(-13, ty - 1.4); p.quadraticCurveTo(-19, ty - 3 + swing, -26.4, ty - 8 + swing * 1.8); p.quadraticCurveTo(-23.4, ty - 2 + swing * 1.6, -20.6, ty + swing * 1.3); p.quadraticCurveTo(-23.4, ty + 2.6 + swing * 1.6, -25.4, ty + 7 + swing * 1.8); p.quadraticCurveTo(-18.6, ty + 3 + swing, -13, ty + 1.4); p.closePath(); }, { shade: FA.wingShade, light: FA.wingLight, sx: 1.2, sy: 1.6, lx: 0.9, ly: 1, line: 0.8 });
    // 배지느러미(작은 날개)
    for (const s of [-1, 1]) {
      const y = at(-7);
      penPart(g, FA.wing, p => { p.moveTo(-4, y + s * 2.4); p.quadraticCurveTo(-9 - o.open * 2, y + s * (5 + 6 * o.open), -14 - o.open, y + s * (5.4 + 5.6 * o.open)); p.quadraticCurveTo(-12, y + s * 3, -9, y + s * 1.6); p.closePath(); }, { shade: FA.wingShade, light: FA.wingLight, sx: 0.9, sy: 1.1, lx: 0.7, ly: 0.8, line: 0.7 });
    }
    // 큰 날개 둘
    for (const s of [-1, 1]) {
      g.save();
      g.translate(0, at(6));
      g.scale(1, s);
      faWing(g, [6.4, 4.4], o.open, flap);
      g.restore();
    }
    // 몸
    const side = s => FA_WIDE.map(([t, w]) => { const x = FA_NOSE + (FA_TAIL - FA_NOSE) * t; return [x, at(x) + s * w]; });
    const right = side(1);
    const left = side(-1).reverse();
    penPart(g, FA.body, p => { penCurve(p, [...right, ...left]); }, {
      shade: FA.shade, light: FA.light, sx: 1.4, sy: 2.6, lx: 0.9, ly: 1.6, line: 0.9,
      inside: c => {
        // 등줄기의 밝은 줄과 비늘
        c.strokeStyle = FA.stripe;
        c.lineCap = 'round';
        c.lineWidth = 2.1;
        c.beginPath();
        for (let x = 9; x >= -13; x -= 2) { if (x === 9) c.moveTo(x, at(x)); else c.lineTo(x, at(x)); }
        c.stroke();
        c.strokeStyle = 'rgba(20,28,84,0.5)';
        c.lineWidth = 0.9;
        for (const x of [2, -3, -8]) for (const s of [-1, 1]) { c.beginPath(); c.arc(x, at(x) + s * 3.3, 2, s > 0 ? -0.6 : -2.2, s > 0 ? 2.2 : 0.6); c.stroke(); }
      },
    });
    // 아래턱에서 솟은 송곳니 둘: 앞이 어디인지 이 끝이 가리킨다
    for (const s of [-1, 1]) penSpike(g, 15.6, at(15.6) + s * 2.6, s * 0.1, 5.6, 1.7, -s * 0.8, FA_BONE, { line: 0.6 });
    penLine(g, 'rgba(21,12,29,0.7)', 1, p => { p.arc(13.6, at(14), 4.2, -0.95, 0.95); });
    // 양옆으로 불거진 눈
    for (const s of [-1, 1]) {
      const y = at(9.6) + s * 5.3;
      penBlob(g, FA.eye, 9.8, y, 2.9, 2.6, 0, { line: 0.6 });
      penDot(g, FA.iris, 10.4, y + s * 0.3, 1.6, 1.5);
      penDot(g, '#fffbe8', 10.8, y - 0.3, 0.7, 0.7);
    }
  }, 1.7, pose ? 1.3 : 1.1, pose ? '#ffb25a' : FA.halo);
}

// ── 옆에서 본 몸 ── 원점은 몸 한가운데. bend = 휜 정도(+는 머리와 꼬리가 들림)
function faSideBody(g, bend, open, wing) {
  const lift = x => -bend * (x / 22) ** 2;
  // 뒤쪽 날개
  g.save();
  g.translate(5, -3 + lift(5));
  g.rotate(wing + 0.3);
  faSail(g, 0.86, FA.wingShade, '#7c2450', FA.wing);
  g.restore();
  // 꼬리: 아래 갈래가 더 길다(날치의 생김새)
  const ty = lift(-21);
  penPart(g, FA.wing, p => { p.moveTo(-19, ty - 1.8); p.quadraticCurveTo(-27, ty - 5, -33, ty - 13); p.quadraticCurveTo(-31, ty - 4, -27.4, ty); p.quadraticCurveTo(-33, ty + 7, -34.6, ty + 16.4); p.quadraticCurveTo(-25, ty + 9, -19, ty + 2); p.closePath(); }, {
    shade: FA.wingShade, light: FA.wingLight, sx: 1.5, sy: 2.2, lx: 1, ly: 1.4, line: 0.8,
    inside: c => { c.strokeStyle = FA.ray; c.lineWidth = 1; c.beginPath(); for (const [x, y] of [[-32, -11], [-30, -5], [-31, 7], [-34, 14]]) { c.moveTo(-20, ty); c.lineTo(x, ty + y); } c.stroke(); },
  });
  // 배지느러미
  penPart(g, FA.wing, p => { p.moveTo(-3, 5 + lift(-3)); p.quadraticCurveTo(-8, 12, -14.6, 12.6); p.quadraticCurveTo(-11, 7, -9.4, 4 + lift(-9)); p.closePath(); }, { shade: FA.wingShade, light: FA.wingLight, sx: 1, sy: 1.4, lx: 0.8, ly: 1, line: 0.8 });
  // 몸: 등은 쪽빛, 배는 은빛
  const pts = [[25, -1.4], [20.6, -7.4], [8, -9.6], [-6, -7.4], [-17, -3.4], [-22.4, -1.6], [-22.4, 2], [-12, 5.4], [2, 8.2], [14, 7.2], [21, 3.6]].map(([x, y]) => [x, y + lift(x)]);
  penPart(g, FA.body, p => { penCurve(p, pts); }, {
    shade: FA.shade, light: FA.light, sx: 1.4, sy: 2.6, lx: 1, ly: 1.7, line: 0.9,
    inside: c => {
      c.fillStyle = FA.belly;
      c.beginPath();
      c.moveTo(25, 1.6 + lift(24));
      c.quadraticCurveTo(6, 1.4 + lift(6), -23, 1 + lift(-22));
      c.lineTo(-23, 12);
      c.lineTo(25, 12);
      c.closePath();
      c.fill();
      c.fillStyle = FA.bellyShade;
      c.beginPath();
      c.ellipse(3, 8.6 + lift(3), 20, 2.6, 0, 0, TAU);
      c.fill();
      c.strokeStyle = FA.stripe;
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(13, -2.2 + lift(13));
      c.quadraticCurveTo(0, -1.4 + lift(0), -20, -0.6 + lift(-20));
      c.stroke();
      c.strokeStyle = 'rgba(20,28,84,0.45)';
      c.lineWidth = 0.9;
      for (const x of [4, -2, -8]) { c.beginPath(); c.arc(x, -5 + lift(x), 2.4, -0.5, 2.1); c.stroke(); }
      // 아가미
      c.strokeStyle = 'rgba(20,14,50,0.7)';
      c.lineWidth = 1.3;
      c.beginPath();
      c.arc(6.6, 0 + lift(8), 6, -0.85, 0.95);
      c.stroke();
    },
  });
  // 벌린 입과 이빨
  const my = lift(20);
  penPart(g, FA.gum, p => { p.moveTo(14.6, 2.6 + my); p.quadraticCurveTo(20, 0.2 - open + my, 25.4, 0.4 - open + my); p.quadraticCurveTo(24, 3 + my, 22.6, 5 + open * 1.6 + my); p.quadraticCurveTo(18, 5.4 + open + my, 14.6, 2.6 + my); p.closePath(); }, { line: 0.8 });
  for (const x of [17.6, 20.4, 23]) penSpike(g, x, 1 - open * 0.8 + my, Math.PI / 2, 2.9, 0.9, 0, FA_BONE, { line: 0.3 });
  for (const x of [18.8, 21.4]) penSpike(g, x, 4.8 + open * 1.2 + my, -Math.PI / 2, 2.5, 0.8, 0, FA_BONE, { line: 0.3 });
  // 눈
  penBlob(g, FA.eye, 14.6, -3.4 + lift(15), 4, 3.8, 0, { line: 0.7 });
  // 앞쪽 날개: 몸보다 앞에 얹는다
  g.save();
  g.translate(2.6, 0.4 + lift(3));
  g.rotate(wing);
  faSail(g, 1, FA.wing, FA.wingShade, FA.wingLight);
  g.restore();
}
// 옆모습의 날개 한 장: 원점에서 뒤로(-x) 펴진 부채
function faSail(g, k, fill, shade, light) {
  const tip = i => {
    const a = Math.PI + 0.02 + i * 0.2;
    const l = (37 - i * 4.4 - i * i * 0.35) * k;
    return [Math.cos(a) * l, Math.sin(a) * l];
  };
  penPart(g, fill, p => {
    p.moveTo(4 * k, 1.6);
    const [x0, y0] = tip(4);
    p.quadraticCurveTo(2, -7 * k, x0, y0);
    for (let i = 3; i >= 0; i--) {
      const [xa, ya] = tip(i + 1);
      const [xb, yb] = tip(i);
      p.quadraticCurveTo(((xa + xb) / 2) * 0.86, ((ya + yb) / 2) * 0.86, xb, yb);
    }
    p.quadraticCurveTo(-15 * k, 4.4, 1.4, 3.8);
    p.closePath();
  }, {
    shade, light, sx: 1.8, sy: 2.6, lx: 1.1, ly: 1.6, line: 0.9,
    inside: c => {
      c.strokeStyle = FA.ray;
      c.lineWidth = 1.2;
      c.beginPath();
      for (let i = 0; i < 5; i++) { const [x, y] = tip(i); c.moveTo(1, 1); c.lineTo(x, y); }
      c.stroke();
      c.fillStyle = FA.spot;
      for (let i = 0; i < 4; i++) for (const [q, r] of [[0.78, 1.8], [0.54, 1.3]]) { const [xa, ya] = tip(i); const [xb, yb] = tip(i + 1); c.beginPath(); c.arc(((xa + xb) / 2) * q, ((ya + yb) / 2) * q, r, 0, TAU); c.fill(); }
    },
  });
}

const FA_RISE = Object.freeze({ x: -1, y: -31, a: -0.42 });
const faBob = f => Math.sin(faPhase(f)) * 1.4;
// 파닥임: 배를 튕겨 몸이 위아래로 휜다
const faFlop = f => Math.sin(faPhase(f));
export function mbFishEye(pose, f) {
  if (pose === 1) { const k = faFlop(f); return [14.6 * Math.cos(k * 0.12), -8.6 - 3.4 - (3 + k * 5) * 0.44]; }
  const { x, y, a } = FA_RISE;
  const [ex, ey] = [14.6, -3.4 - 1.2];
  return [x + Math.cos(a) * ex - Math.sin(a) * ey, y + faBob(f) + Math.sin(a) * ex + Math.cos(a) * ey];
}
export function mbDrawFish(g, pose, f) {
  const ph = faPhase(f);
  if (pose === 1) {
    const k = faFlop(f);
    penShadow(g, 21, 4.6, 0.4);
    g.save();
    g.translate(0, -8.6);
    g.rotate(k * 0.12);
    penFigure(g, () => { faSideBody(g, 3 + k * 5, 0.8 + k * 0.6, -0.16 + k * 0.2); }, 1.8, 0.9, '#ffb25a');
    g.restore();
    return;
  }
  // 물 위로 날아오른 모습: 발밑에 물이 튄다
  penShadow(g, 19, 4.4, 0.3);
  penOnly(() => {
    g.lineCap = 'round';
    for (const [x, h, w, c] of [[-15, 11, 3.4, '#bfe9f6'], [-8, 15, 3, '#eefafa'], [-1, 9, 3.2, '#8fd0e8'], [6, 13, 2.8, '#eefafa'], [13, 8, 3, '#bfe9f6']]) penFill(g, c, p => { const q = Math.sin(ph + x) * 1.2; p.moveTo(x - w, 0); p.quadraticCurveTo(x - w * 0.4, -h * 0.5, x + x * 0.16 + q, -h); p.quadraticCurveTo(x + w * 0.6, -h * 0.4, x + w, 0); p.closePath(); });
    penLine(g, '#eefafa', 1.8, p => { p.ellipse(0, 0, 20, 4.6, 0, 0.2, Math.PI - 0.2); });
    for (const [x, y, r] of [[-20, -12, 1.5], [17, -13, 1.4], [-11, -20, 1.2], [21, -7, 1.1]]) penDot(g, '#dff6ff', x, y + Math.sin(ph + x) * 1.6, r, r);
  });
  g.save();
  g.translate(FA_RISE.x, FA_RISE.y + faBob(f));
  g.rotate(FA_RISE.a);
  penFigure(g, () => { faSideBody(g, 2.6, 1.2, 0.5 + Math.sin(ph) * 0.16); }, 1.9, 0.9, FA.halo);
  g.restore();
}
