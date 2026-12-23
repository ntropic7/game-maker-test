// v0.27 보스 그림(설계 docs/design/afterlight-v027-embers.md §3). 오너 테스트 #7: "보스몹이 주는 어떤 멋있음 웅장함은 안 느껴지는 듯?"
// 전 그림은 옆모습 작은 벌레(무당벌레에 뿔)라 크게 늘려도 웅장하지 않았다. 셋 다 정면을 보는 큰 몸으로 새로 그린다.
// 공통 문법: 어두운 몸 + 삼킨 불씨가 속에서 비친다(왕밤송이 = 벌린 입, 왕거미 = 배, 장수풍뎅이 = 갈라진 등껍질).
// 두 겹으로 그린다: ① 몸(어둠 막 아래, 굽는다) ② 불빛(어둠 막 위, 더하기 합성: 눈 · 입 · 틈). 어두워도 눈과 불씨는 늘 읽힌다.
// 기준 크기(1배)는 판정 반지름 BA_R(왕밤송이 54 · 왕거미 58 · 장수풍뎅이 66). 원점은 발밑 가운데, 위가 음수.
// 굽는 해상도는 렌더 배율을 따른다(setScale): 늘려서 흐려지지 않게. 다리처럼 움직이는 것만 매 프레임 그린다.
import { TAU, clamp, lerp } from '../core/math.js';
import { glowSprite } from './particles.js';

export const BA_R = Object.freeze({ kingBurr: 54, queenSpider: 58, beetle: 66 });
const BA_INK = '#0d0710';
// 몸속 불씨 자리(발밑 기준, 1배): 연출(등장 · 처치)과 조명이 함께 쓴다
export const BA_CORE = Object.freeze({
  kingBurr: Object.freeze({ x: 0, y: -44, r: 26 }),
  queenSpider: Object.freeze({ x: 0, y: -130, r: 34 }),
  beetle: Object.freeze({ x: 0, y: -92, r: 30 }),
});
// 눈 자리(발밑 기준, 1배). 어둠 속 등장에서 눈부터 켠다
export const BA_EYES = Object.freeze({
  kingBurr: Object.freeze([Object.freeze([-22, -80, 7]), Object.freeze([22, -80, 7])]),
  queenSpider: Object.freeze([Object.freeze([-9.5, -56, 6]), Object.freeze([9.5, -56, 6]), Object.freeze([-21, -60, 3.4]), Object.freeze([21, -60, 3.4]), Object.freeze([-5, -67, 3]), Object.freeze([5, -67, 3]), Object.freeze([-15, -68, 2.6]), Object.freeze([15, -68, 2.6])]),
  beetle: Object.freeze([Object.freeze([-25, -47, 6]), Object.freeze([25, -47, 6])]),
});
// 그림 전체 높이(1배, 발밑에서 꼭대기까지): 카메라가 담을 때 · 이름표를 비켜 놓을 때
export const BA_TOP = Object.freeze({ kingBurr: 150, queenSpider: 196, beetle: 214 });

const baHash = (i, s = 0) => {
  const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

function baInk(g, fill, path, width = 2.4) {
  g.beginPath();
  path(g);
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = width;
  g.strokeStyle = BA_INK;
  g.stroke();
}
function baLinear(g, x0, y0, x1, y1, stops) {
  const grad = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([at, color]) => grad.addColorStop(at, color));
  return grad;
}
function baRadial(g, x0, y0, r0, x1, y1, r1, stops) {
  const grad = g.createRadialGradient(x0, y0, r0, x1, y1, r1);
  stops.forEach(([at, color]) => grad.addColorStop(at, color));
  return grad;
}
// 뾰족한 가시 하나: (bx, by)에서 각 a로 길이 len, 밑변 반폭 w. 끝이 살짝 휜다(bend)
function baSpike(g, bx, by, a, len, w, bend, colors, ink = 1.6) {
  const nx = -Math.sin(a);
  const ny = Math.cos(a);
  const tx = bx + Math.cos(a) * len + nx * bend;
  const ty = by + Math.sin(a) * len + ny * bend;
  const mx = bx + Math.cos(a) * len * 0.5 + nx * bend * 0.25;
  const my = by + Math.sin(a) * len * 0.5 + ny * bend * 0.25;
  g.beginPath();
  g.moveTo(bx + nx * w, by + ny * w);
  g.quadraticCurveTo(mx + nx * w * 0.55, my + ny * w * 0.55, tx, ty);
  g.quadraticCurveTo(mx - nx * w * 0.55, my - ny * w * 0.55, bx - nx * w, by - ny * w);
  g.closePath();
  g.fillStyle = baLinear(g, bx, by, tx, ty, [[0, colors[0]], [0.55, colors[1]], [1, colors[2]]]);
  g.fill();
  if (ink > 0) {
    g.lineWidth = ink;
    g.strokeStyle = BA_INK;
    g.stroke();
  }
}

// ───────────────────────── 왕밤송이 ─────────────────────────
// 큰 가시공 + 금빛 가시 왕관 + 이빨 난 입. 입 안에서 불씨가 탄다. pose 0 보통, 1 2단계(껍질이 갈라졌다), open 0~1 입 벌림(굽는 그림은 0 · 1 두 장)
const BA_KING_CY = -66; // 몸 가운데(발밑에서)
function baKingMaw(g, open) {
  // 톱니 입: 위아래 가장자리가 어긋난 톱니다
  const w = 37;
  const top = 6 + open * 9;
  const bot = 10 + open * 13;
  const cy = 21;
  g.moveTo(-w, cy - 4);
  const n = 7;
  for (let i = 1; i < n * 2; i++) {
    const k = i / (n * 2);
    const x = -w + k * w * 2;
    const arch = Math.sin(k * Math.PI);
    g.lineTo(x, cy - 4 - arch * top + (i % 2 ? 6.4 : -1.5));
  }
  g.lineTo(w, cy - 4);
  for (let i = n * 2 - 1; i > 0; i--) {
    const k = i / (n * 2);
    const x = -w + k * w * 2;
    const arch = Math.sin(k * Math.PI);
    g.lineTo(x, cy + 1 + arch * bot + (i % 2 ? -6 : 1.5));
  }
  g.closePath();
}
function baKingEye(g, side) {
  g.moveTo(side * 11, -9);
  g.quadraticCurveTo(side * 22, -24, side * 35, -23);
  g.quadraticCurveTo(side * 34, -9, side * 22, -6);
  g.quadraticCurveTo(side * 15, -5, side * 11, -9);
  g.closePath();
}
const BA_KING_CRACKS = Object.freeze([
  [[-47, -18], [-38, -24], [-36, -34], [-26, -36], [-22, -47]],
  [[46, -20], [38, -28], [30, -30], [28, -42], [18, -48]],
  [[-46, 14], [-37, 20], [-35, 31], [-24, 38]],
  [[47, 12], [40, 22], [30, 26], [28, 38], [16, 44]],
  [[-4, -52], [2, -42], [-3, -34], [4, -26]],
]);
function baKingCracks(g, color, width) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.beginPath();
  for (const crack of BA_KING_CRACKS) {
    g.moveTo(crack[0][0], crack[0][1]);
    for (let i = 1; i < crack.length; i++) g.lineTo(crack[i][0], crack[i][1]);
  }
  g.stroke();
}
// 원점 = 몸 가운데(구를 때 통째로 돌린다)
function baKingBody(g, pose, open) {
  // 뒤쪽 긴 가시(윤곽을 만든다)
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * TAU + (baHash(i, 1) - 0.5) * 0.12;
    const len = 34 + baHash(i, 2) * 18;
    baSpike(g, Math.cos(a) * 44, Math.sin(a) * 44, a, len, 7.5, (baHash(i, 3) - 0.5) * 12, ['#2a2110', '#5d4a1e', '#b99a4c'], 2);
  }
  // 왕관: 위로 솟은 금빛 가시 다섯
  const crown = [[-0.74, 58, 8], [0.74, 58, 8], [-0.38, 70, 9], [0.38, 70, 9], [0, 84, 10.5]];
  for (const [da, len, w] of crown) {
    const a = -Math.PI / 2 + da;
    baSpike(g, Math.cos(a) * 34, Math.sin(a) * 34, a, len, w, da * 10, ['#6a3f10', '#e0a63a', '#fff4c0'], 2.4);
  }
  // 공 몸
  baInk(g, baRadial(g, -18, -24, 6, 0, 0, 58, [[0, '#a8903e'], [0.4, '#6b5822'], [0.78, '#33280f'], [1, '#150f06']]), p => p.arc(0, 0, 53, 0, TAU), 2.6);
  // 앞쪽 가시: 몸 위에 골고루(가장자리로 갈수록 길고, 얼굴 자리는 비운다)
  const spots = [];
  for (let ring = 0; ring < 4; ring++) {
    const r = 52 - ring * 11;
    const n = 26 - ring * 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + ring * 0.21 + (baHash(i, 7 + ring) - 0.5) * 0.16;
      spots.push({ a, r, x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
  }
  spots.sort((p, q) => p.r - q.r);
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    if (Math.abs(s.x) < 41 && s.y > -27 && s.y < 44) continue; // 얼굴
    const edge = s.r / 52;
    baSpike(g, s.x * 0.84, s.y * 0.84, s.a, 15 + edge * 19, 3.5 + edge * 1.1, (baHash(i, 5) - 0.5) * 7, s.y < 0 ? ['#4a3c16', '#a8903e', '#f6e49e'] : ['#2c230c', '#6b5822', '#b09848'], 1.1);
  }
  // 얼굴 둘레의 그늘(눈과 입이 깊게 파였다)
  g.fillStyle = baRadial(g, 0, 8, 8, 0, 8, 46, [[0, 'rgba(14,8,4,0.92)'], [0.72, 'rgba(18,11,5,0.72)'], [1, 'rgba(18,11,5,0)']]);
  g.beginPath();
  g.ellipse(0, 7, 45, 36, 0, 0, TAU);
  g.fill();
  // 눈썹 껍질(두꺼운 판이 눈을 누른다)
  for (const side of [-1, 1]) {
    baInk(g, baLinear(g, side * 8, -30, side * 38, -12, [[0, '#8d7830'], [1, '#3a2e12']]), p => {
      p.moveTo(side * 4, -13);
      p.quadraticCurveTo(side * 16, -34, side * 42, -36);
      p.quadraticCurveTo(side * 40, -24, side * 33, -22);
      p.quadraticCurveTo(side * 18, -20, side * 9, -6);
      p.closePath();
    }, 2.2);
    g.beginPath();
    baKingEye(g, side);
    g.fillStyle = '#120503';
    g.fill();
  }
  // 입: 안쪽은 불씨(불빛 겹에서 한 번 더 켠다)
  g.beginPath();
  baKingMaw(g, open);
  g.fillStyle = baRadial(g, 0, 24, 2, 0, 24, 40, [[0, '#fff2b0'], [0.3, '#ffb040'], [0.65, '#d8480f'], [1, '#3a0c04']]);
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = BA_INK;
  g.lineJoin = 'miter';
  g.stroke();
  g.lineJoin = 'round';
  if (pose === 1) {
    baKingCracks(g, '#140803', 6.5);
    baKingCracks(g, '#ff7a20', 3);
  }
}
function baKingGlow(g, pose, open) {
  // 불빛 겹(더하기 합성): 입 안 불씨 · 눈 · 2단계 틈
  g.beginPath();
  baKingMaw(g, open);
  g.fillStyle = baRadial(g, 0, 25, 1, 0, 25, 38, [[0, 'rgba(255,240,180,0.95)'], [0.35, 'rgba(255,160,50,0.8)'], [0.8, 'rgba(210,60,10,0.45)'], [1, 'rgba(120,20,0,0)']]);
  g.fill();
  for (const side of [-1, 1]) {
    g.beginPath();
    baKingEye(g, side);
    g.fillStyle = baLinear(g, side * 10, -8, side * 34, -20, [[0, '#fff6c8'], [0.5, '#ffae3a'], [1, '#e0400a']]);
    g.fill();
    // 눈동자(세로로 찢어진 검은 틈 대신 밝은 심지)
    g.fillStyle = 'rgba(255,255,240,0.95)';
    g.beginPath();
    g.ellipse(side * 20, -13, 3.2, 4.6, side * 0.5, 0, TAU);
    g.fill();
  }
  if (pose === 1) {
    baKingCracks(g, 'rgba(255,110,30,0.55)', 5);
    baKingCracks(g, 'rgba(255,226,150,0.95)', 1.7);
  }
}
function baKingFoot(g, side) {
  // 뿌리처럼 굽은 발톱 발
  for (let i = -1; i <= 1; i++) {
    baSpike(g, side * 22 + i * 7, -13, Math.PI / 2 - i * 0.32 - side * 0.12, 15, 5, 0, ['#3a2c10', '#6b5420', '#d8bc6a'], 1.8);
  }
}

// ───────────────────────── 왕거미 ─────────────────────────
// 높이 치켜든 큰 배(속에서 불씨가 비치고, 거미줄 무늬 핏줄이 빛난다) + 머리가슴 + 엄니. 다리 여덟은 매 프레임 그린다(몸 폭의 세 배)
function baQueenAbdomenPath(p) {
  p.moveTo(0, -186);
  p.bezierCurveTo(36, -186, 66, -160, 66, -124);
  p.bezierCurveTo(66, -88, 38, -62, 0, -62);
  p.bezierCurveTo(-38, -62, -66, -88, -66, -124);
  p.bezierCurveTo(-66, -160, -36, -186, 0, -186);
  p.closePath();
}
function baQueenAbdomen(g, hot) {
  // 실 돌기(배 끝)
  for (const side of [-1, 0, 1]) baSpike(g, side * 8, -180, -Math.PI / 2 + side * 0.42, 17, 5.4, 0, ['#2a1c3c', '#4a3868', '#a898d8'], 1.8);
  baInk(g, baRadial(g, -22, -158, 6, 0, -124, 76, [[0, hot ? '#7a3a52' : '#665290'], [0.45, hot ? '#421a30' : '#33244e'], [0.85, '#170d22'], [1, '#0c0612']]), baQueenAbdomenPath, 3);
  // 배를 감싼 마디 띠(양옆에서 가운데로)
  g.strokeStyle = hot ? 'rgba(255,170,150,0.22)' : 'rgba(190,176,255,0.24)';
  g.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const y = -161 + i * 23;
    const w = 42 + Math.sin(((i + 0.8) / 4.6) * Math.PI) * 20;
    g.beginPath();
    g.moveTo(-w, y + 5);
    g.quadraticCurveTo(0, y - 13, w, y + 5);
    g.stroke();
  }
  // 윗면 반사
  g.fillStyle = 'rgba(226,214,255,0.16)';
  g.beginPath();
  g.ellipse(-25, -162, 22, 10, -0.5, 0, TAU);
  g.fill();
  // 억센 털(윤곽)
  g.strokeStyle = '#1a1028';
  g.lineWidth = 1.8;
  g.beginPath();
  for (let i = 0; i < 40; i++) {
    const a = Math.PI * 0.86 + (i / 39) * Math.PI * 1.28;
    const x = Math.cos(a) * 65;
    const y = -124 + Math.sin(a) * 62;
    const l = 5 + baHash(i, 4) * 6;
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
  }
  g.stroke();
}
// 배 속 불씨가 비치는 무늬: 가운데 등불 모양 + 핏줄(거미줄처럼 퍼진다)
function baQueenMark(p) {
  // 불꽃 모양(아래가 둥글고 위로 갈라져 타오른다)
  p.moveTo(2, -172);
  p.quadraticCurveTo(12, -156, 9, -146);
  p.quadraticCurveTo(18, -150, 19, -160);
  p.quadraticCurveTo(31, -138, 24, -120);
  p.quadraticCurveTo(17, -104, 0, -104);
  p.quadraticCurveTo(-17, -104, -24, -120);
  p.quadraticCurveTo(-29, -136, -18, -150);
  p.quadraticCurveTo(-15, -142, -10, -141);
  p.quadraticCurveTo(-13, -156, 2, -172);
  p.closePath();
}
function baQueenVeins(g, color, width) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.beginPath();
  for (const side of [-1, 1]) {
    const veins = [[[23, -146], [36, -154], [42, -166]], [[27, -130], [44, -136], [57, -148]], [[23, -116], [42, -116], [62, -124]], [[13, -105], [30, -98], [52, -102]], [[40, -135], [42, -148]], [[44, -116], [50, -130]], [[34, -98], [44, -108]]];
    for (const v of veins) {
      g.moveTo(side * v[0][0], v[0][1]);
      for (let i = 1; i < v.length; i++) g.lineTo(side * v[i][0], v[i][1]);
    }
  }
  g.stroke();
}
function baQueenAbdomenGlow(g, hot) {
  g.beginPath();
  baQueenMark(g);
  g.fillStyle = baRadial(g, 0, -124, 2, 0, -128, 50, hot
    ? [[0, 'rgba(255,250,220,1)'], [0.35, 'rgba(255,190,80,0.95)'], [0.8, 'rgba(255,80,20,0.7)'], [1, 'rgba(200,30,0,0.2)']]
    : [[0, 'rgba(255,240,190,0.95)'], [0.4, 'rgba(255,170,60,0.75)'], [1, 'rgba(210,70,20,0.2)']]);
  g.fill();
  baQueenVeins(g, hot ? 'rgba(255,90,30,0.6)' : 'rgba(255,130,50,0.32)', 4);
  baQueenVeins(g, hot ? 'rgba(255,220,150,0.95)' : 'rgba(255,200,120,0.6)', 1.4);
}
function baQueenHead(g, open) {
  // 촉지(앞으로 굽은 짧은 다리 둘)
  for (const side of [-1, 1]) {
    baInk(g, '#2b1e40', p => {
      p.moveTo(side * 14, -40);
      p.quadraticCurveTo(side * (34 + open * 4), -36, side * (27 + open * 6), -12);
      p.quadraticCurveTo(side * (24 + open * 5), -6, side * (20 + open * 5), -12);
      p.quadraticCurveTo(side * 24, -28, side * 10, -30);
      p.closePath();
    }, 2);
  }
  // 머리가슴: 투구 같은 판
  baInk(g, baRadial(g, -12, -72, 3, 0, -54, 40, [[0, '#7c68a8'], [0.4, '#3f3060'], [1, '#150c20']]), p => {
    p.moveTo(-38, -52);
    p.quadraticCurveTo(-36, -80, 0, -84);
    p.quadraticCurveTo(36, -80, 38, -52);
    p.quadraticCurveTo(34, -34, 16, -30);
    p.lineTo(-16, -30);
    p.quadraticCurveTo(-34, -34, -38, -52);
    p.closePath();
  }, 2.8);
  // 이마 뿔 셋(왕관)
  for (const [x, len, a] of [[-15, 20, -0.34], [15, 20, 0.34], [0, 29, 0]]) baSpike(g, x, -78 + Math.abs(x) * 0.14, -Math.PI / 2 + a, len, 5.6, a * 6, ['#5a3c14', '#e0a84a', '#fff2c4'], 2);
  // 눈구멍
  g.fillStyle = '#0a040e';
  for (const [x, y, r] of BA_EYES.queenSpider) {
    g.beginPath();
    g.arc(x, y, r + 1.7, 0, TAU);
    g.fill();
  }
  // 털 결
  g.strokeStyle = 'rgba(176,160,226,0.4)';
  g.lineWidth = 1.1;
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const x = -32 + i * 4.3;
    const y = -44 + Math.abs(x) * 0.12;
    g.moveTo(x, y);
    g.lineTo(x * 1.06, y + 6);
  }
  g.stroke();
  // 엄니: 크고 휜 상아빛, 끝은 불에 달궈졌다
  for (const side of [-1, 1]) {
    baInk(g, baLinear(g, 0, -34, 0, 6, [[0, '#4a3420'], [0.3, '#d8c09a'], [0.72, '#fff4da'], [1, '#ff8a3a']]), p => {
      p.moveTo(side * 3, -35);
      p.quadraticCurveTo(side * (22 + open * 7), -30, side * (15 + open * 8), -8);
      p.quadraticCurveTo(side * (12 + open * 6), 2, side * (5 + open * 6), 6);
      p.quadraticCurveTo(side * (8 + open * 4), -10, side * 4, -22);
      p.closePath();
    }, 2.2);
  }
}
function baQueenEyesGlow(g) {
  for (const [x, y, r] of BA_EYES.queenSpider) {
    g.fillStyle = baRadial(g, x, y, 0, x, y, r * 1.25, [[0, '#ffffff'], [0.35, '#ffd0a0'], [0.7, '#ff4a3a'], [1, 'rgba(200,0,30,0)']]);
    g.beginPath();
    g.arc(x, y, r * 1.25, 0, TAU);
    g.fill();
  }
}
// 다리 여덟의 자리(1배): 뿌리 → 무릎(몸 위로 높이) → 발목 → 발끝. i = 0(앞) … 3(뒤)
const BA_QL = Object.freeze([
  Object.freeze({ rx: 22, ry: -44, kx: 66, ky: -92, ax: 84, ay: -34, fx: 78, fy: 14 }),
  Object.freeze({ rx: 28, ry: -52, kx: 92, ky: -122, ax: 122, ay: -50, fx: 124, fy: 4 }),
  Object.freeze({ rx: 28, ry: -60, kx: 98, ky: -148, ax: 138, ay: -78, fx: 150, fy: -20 }),
  Object.freeze({ rx: 24, ry: -68, kx: 78, ky: -168, ax: 116, ay: -112, fx: 134, fy: -52 }),
]);
const baLegPts = { rx: 0, ry: 0, kx: 0, ky: 0, ax: 0, ay: 0, fx: 0, fy: 0 };
// 걷기는 대각 네 다리씩. mode: 'walk' | 'aim'(앞다리를 치켜든다, k) | 'hang'(실에 매달려 오므린다) | 'spread'(포효 · 소환: 활짝, k) | 'still'
function baQueenLeg(i, side, mode, k, time, crouch) {
  const q = BA_QL[i];
  const out = baLegPts;
  const wave = time * 6 + ((i + (side > 0 ? 1 : 0)) % 2) * Math.PI;
  const walking = mode === 'walk';
  const lift = walking ? Math.max(0, Math.sin(wave)) * 13 : 0;
  const slide = walking ? Math.cos(wave) * 7 : 0;
  const sway = Math.sin(time * 1.8 + i * 1.3 + side) * 1.6;
  out.rx = q.rx;
  out.ry = q.ry + crouch;
  out.kx = q.kx + slide * 0.4;
  out.ky = q.ky + crouch * 1.5 - lift * 0.8 + sway;
  out.ax = q.ax + slide * 0.8;
  out.ay = q.ay + crouch * 0.8 - lift;
  out.fx = q.fx + slide;
  out.fy = q.fy - lift;
  if (mode === 'hang') {
    out.kx *= 0.62;
    out.ky = q.ky * 0.8 - 12;
    out.ax = q.ax * 0.52;
    out.ay = -34 - i * 7;
    out.fx = q.fx * 0.3;
    out.fy = -4 - i * 9;
  } else if (mode === 'aim' && i === 0) {
    out.kx = lerp(out.kx, 62, k);
    out.ky = lerp(out.ky, -126, k);
    out.ax = lerp(out.ax, 78, k);
    out.ay = lerp(out.ay, -156, k);
    out.fx = lerp(out.fx, 58, k);
    out.fy = lerp(out.fy, -190, k);
  } else if (mode === 'spread') {
    const up = i < 2 ? 1 : 0.35;
    out.kx = lerp(out.kx, q.kx * 1.18, k);
    out.ky = lerp(out.ky, q.ky - 26 * up, k);
    out.ax = lerp(out.ax, q.ax * 1.2, k);
    out.ay = lerp(out.ay, q.ay - 62 * up, k);
    out.fx = lerp(out.fx, q.fx * (i < 2 ? 1.02 : 1.12), k);
    out.fy = lerp(out.fy, q.fy - 118 * up * (i === 0 ? 1 : 0.8), k);
  }
  return out;
}
// 마디 하나: 굵은 끝 → 가는 끝(가운데가 불룩하다)
function baLimb(p, x0, y0, x1, y1, w0, w1, bulge) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d;
  const ny = dx / d;
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  const mw = ((w0 + w1) / 2) * bulge;
  p.moveTo(x0 + nx * w0, y0 + ny * w0);
  p.quadraticCurveTo(mx + nx * mw, my + ny * mw, x1 + nx * w1, y1 + ny * w1);
  p.lineTo(x1 - nx * w1, y1 - ny * w1);
  p.quadraticCurveTo(mx - nx * mw, my - ny * mw, x0 - nx * w0, y0 - ny * w0);
  p.closePath();
}
function baQueenLegs(g, back, mode, k, time, crouch) {
  // 뒤 다리(3 · 2)는 배보다 먼저, 앞 다리(1 · 0)는 나중에
  for (const i of back ? [3, 2] : [1, 0]) {
    for (const side of [-1, 1]) {
      const q = baQueenLeg(i, side, mode, k, time, crouch);
      const shade = i >= 2 ? '#1d1330' : '#2f2148';
      const lite = i >= 2 ? '#3a2b58' : '#5c4888';
      g.lineJoin = 'round';
      g.fillStyle = shade;
      g.strokeStyle = BA_INK;
      g.lineWidth = 2.4;
      g.beginPath();
      baLimb(g, side * q.rx, q.ry, side * q.kx, q.ky, 8, 7.4, 1.3);
      g.fill();
      g.stroke();
      g.beginPath();
      baLimb(g, side * q.kx, q.ky, side * q.ax, q.ay, 7.6, 4.8, 1.18);
      g.fill();
      g.stroke();
      g.beginPath();
      baLimb(g, side * q.ax, q.ay, side * q.fx, q.fy, 4.8, 0.6, 1.1);
      g.fill();
      g.stroke();
      // 윗면 빛 + 무릎 가시
      g.strokeStyle = lite;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(side * lerp(q.rx, q.kx, 0.25), lerp(q.ry, q.ky, 0.25) - 3);
      g.lineTo(side * lerp(q.rx, q.kx, 0.9), lerp(q.ry, q.ky, 0.9) - 3);
      g.moveTo(side * (lerp(q.kx, q.ax, 0.1) + 2), lerp(q.ky, q.ay, 0.1));
      g.lineTo(side * (lerp(q.kx, q.ax, 0.85) + 2), lerp(q.ky, q.ay, 0.85));
      g.stroke();
      g.fillStyle = '#e0a84a';
      g.strokeStyle = BA_INK;
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(side * (q.kx - 6), q.ky + 1);
      g.lineTo(side * (q.kx + 4), q.ky - 14);
      g.lineTo(side * (q.kx + 6), q.ky + 3);
      g.closePath();
      g.fill();
      g.stroke();
    }
  }
}

// ───────────────────────── 장수풍뎅이 ─────────────────────────
// 정면: 갑옷 어깨 · 갈라진 등껍질 · 하늘로 솟은 큰 뿔(끝이 갈라진다). open 0~1 등껍질이 벌어지고 불의 날개가 나온다
function baBeetleShellPath(p, side) {
  p.moveTo(side * 1, -146);
  p.bezierCurveTo(side * 44, -150, side * 82, -118, side * 80, -72);
  p.bezierCurveTo(side * 78, -40, side * 52, -22, side * 14, -20);
  p.quadraticCurveTo(side * 3, -80, side * 1, -146);
  p.closePath();
}
const BA_BEETLE_CRACKS = Object.freeze([
  [[18, -140], [27, -131], [24, -122], [38, -114]],
  [[50, -134], [52, -121], [64, -116], [66, -104]],
  [[77, -92], [71, -84], [75, -72]],
  [[38, -114], [46, -110]],
]);
function baBeetleCracks(g, side, color, width) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.beginPath();
  for (const crack of BA_BEETLE_CRACKS) {
    g.moveTo(side * crack[0][0], crack[0][1]);
    for (let i = 1; i < crack.length; i++) g.lineTo(side * crack[i][0], crack[i][1]);
  }
  g.stroke();
}
function baBeetleShell(g, side, hot) {
  baInk(g, baRadial(g, side * 22, -124, 6, side * 34, -84, 84, [[0, hot ? '#a04434' : '#8a4848'], [0.32, hot ? '#6a2220' : '#542832'], [0.72, '#26101a'], [1, '#0e060a']]), p => baBeetleShellPath(p, side), 3);
  // 세로 골(딱지날개 줄무늬)
  g.strokeStyle = 'rgba(8,3,6,0.6)';
  g.lineWidth = 2;
  for (const k of [0.3, 0.55, 0.78]) {
    g.beginPath();
    g.moveTo(side * (6 + 40 * k), -143 + 30 * k * k);
    g.quadraticCurveTo(side * (26 + 60 * k), -90, side * (14 + 44 * k), -24 - 14 * k);
    g.stroke();
  }
  // 윗면 반사
  g.strokeStyle = 'rgba(255,206,176,0.5)';
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(side * 16, -140);
  g.bezierCurveTo(side * 46, -138, side * 68, -116, side * 74, -88);
  g.stroke();
  baBeetleCracks(g, side, '#0c0405', 6.6);
  baBeetleCracks(g, side, hot ? '#ff5a1a' : '#ff8a2a', 2.8);
}
function baBeetleShellGlow(g, side, hot) {
  baBeetleCracks(g, side, hot ? 'rgba(255,70,20,0.65)' : 'rgba(255,130,40,0.42)', 5.6);
  baBeetleCracks(g, side, hot ? 'rgba(255,224,150,1)' : 'rgba(255,214,130,0.85)', 1.7);
}
// 갑옷 가슴 + 머리 + 큰 뿔(한 장으로 굽는다)
function baBeetleHornPath(p) {
  // 굵은 줄기 → 두 갈래 → 갈래마다 다시 둘(실제 장수풍뎅이의 머리 뿔)
  p.moveTo(-15, -58);
  p.quadraticCurveTo(-11, -104, -8, -140);
  p.quadraticCurveTo(-14, -158, -36, -168);
  p.quadraticCurveTo(-48, -174, -50, -192);
  p.quadraticCurveTo(-42, -184, -34, -182);
  p.quadraticCurveTo(-32, -196, -26, -208);
  p.quadraticCurveTo(-22, -190, -14, -176);
  p.quadraticCurveTo(-6, -166, 0, -163);
  p.quadraticCurveTo(6, -166, 14, -176);
  p.quadraticCurveTo(22, -190, 26, -208);
  p.quadraticCurveTo(32, -196, 34, -182);
  p.quadraticCurveTo(42, -184, 50, -192);
  p.quadraticCurveTo(48, -174, 36, -168);
  p.quadraticCurveTo(14, -158, 8, -140);
  p.quadraticCurveTo(11, -104, 15, -58);
  p.quadraticCurveTo(0, -47, -15, -58);
  p.closePath();
}
function baBeetleFront(g, hot) {
  // 가슴 방패: 넓은 어깨, 가장자리에 톱니
  baInk(g, baRadial(g, -18, -92, 6, 0, -66, 78, [[0, hot ? '#8e4038' : '#7a4650'], [0.4, '#42202c'], [1, '#12070c']]), p => {
    p.moveTo(0, -106);
    p.quadraticCurveTo(30, -110, 48, -94);
    p.lineTo(66, -98);
    p.lineTo(62, -80);
    p.lineTo(78, -76);
    p.lineTo(66, -60);
    p.quadraticCurveTo(54, -36, 28, -30);
    p.lineTo(-28, -30);
    p.quadraticCurveTo(-54, -36, -66, -60);
    p.lineTo(-78, -76);
    p.lineTo(-62, -80);
    p.lineTo(-66, -98);
    p.lineTo(-48, -94);
    p.quadraticCurveTo(-30, -110, 0, -106);
    p.closePath();
  }, 3);
  // 방패 가장자리 빛
  g.strokeStyle = 'rgba(255,200,170,0.42)';
  g.lineWidth = 2.6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-44, -91);
  g.quadraticCurveTo(-26, -104, -10, -102);
  g.moveTo(44, -91);
  g.quadraticCurveTo(26, -104, 10, -102);
  g.stroke();
  // 어깨 뿔(짧고 굵게, 앞으로)
  for (const side of [-1, 1]) baSpike(g, side * 40, -88, -Math.PI / 2 + side * 0.62, 38, 9, side * 7, ['#3a1a14', '#a86a3a', '#ffe0a8'], 2.4);
  // 머리 판
  baInk(g, baRadial(g, -8, -58, 2, 0, -46, 38, [[0, '#5e3240'], [0.6, '#2a121c'], [1, '#0e060a']]), p => {
    p.moveTo(-34, -56);
    p.quadraticCurveTo(-20, -70, 0, -70);
    p.quadraticCurveTo(20, -70, 34, -56);
    p.quadraticCurveTo(38, -38, 20, -26);
    p.quadraticCurveTo(0, -16, -20, -26);
    p.quadraticCurveTo(-38, -38, -34, -56);
    p.closePath();
  }, 2.8);
  // 눈구멍: 안쪽으로 찢어졌다
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(side * 13, -40);
    g.quadraticCurveTo(side * 22, -55, side * 36, -55);
    g.quadraticCurveTo(side * 34, -42, side * 25, -39);
    g.closePath();
    g.fillStyle = '#080204';
    g.fill();
  }
  // 턱: 불에 달궈진 집게 한 쌍
  for (const side of [-1, 1]) {
    baInk(g, baLinear(g, 0, -28, 0, -4, [[0, '#4a2430'], [0.6, '#c07a4a'], [1, '#ffd890']]), p => {
      p.moveTo(side * 17, -30);
      p.quadraticCurveTo(side * 27, -16, side * 11, -3);
      p.quadraticCurveTo(side * 14, -14, side * 5, -21);
      p.closePath();
    }, 2.2);
  }
  // 큰 뿔
  baInk(g, baLinear(g, 0, -56, 0, -206, [[0, '#2c1016'], [0.3, '#8a4a2c'], [0.62, '#e0a45c'], [1, '#fff6d4']]), baBeetleHornPath, 3);
  g.strokeStyle = 'rgba(255,250,224,0.65)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-5, -70);
  g.quadraticCurveTo(-5, -110, -3, -146);
  g.stroke();
  // 뿔 마디 홈
  g.strokeStyle = 'rgba(60,22,14,0.55)';
  g.lineWidth = 2;
  g.beginPath();
  for (const y of [-78, -94, -110, -126]) {
    g.moveTo(-10.5 - (y + 126) * -0.03, y);
    g.quadraticCurveTo(0, y + 5, 10.5, y);
  }
  g.stroke();
}
const BA_BEETLE_SEAMS = Object.freeze([
  [[24, -98], [30, -88], [24, -80], [32, -70]],
  [[52, -86], [46, -76], [54, -66], [46, -54]],
]);
function baBeetleSeams(g, color, width) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.beginPath();
  for (const side of [-1, 1]) {
    for (const seam of BA_BEETLE_SEAMS) {
      g.moveTo(side * seam[0][0], seam[0][1]);
      for (let i = 1; i < seam.length; i++) g.lineTo(side * seam[i][0], seam[i][1]);
    }
  }
  g.stroke();
}
function baBeetleFrontGlow(g) {
  baBeetleSeams(g, 'rgba(255,120,40,0.4)', 5);
  baBeetleSeams(g, 'rgba(255,214,130,0.85)', 1.6);
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(side * 14, -41);
    g.quadraticCurveTo(side * 22, -53, side * 34.5, -53.5);
    g.quadraticCurveTo(side * 32, -43, side * 25, -40.5);
    g.closePath();
    g.fillStyle = baLinear(g, side * 14, -42, side * 34, -52, [[0, '#fffbe0'], [0.45, '#ffc04a'], [1, '#ff4a10']]);
    g.fill();
  }
  // 뿔 뿌리에서 올라오는 불기운
  g.beginPath();
  baBeetleHornPath(g);
  g.fillStyle = baLinear(g, 0, -56, 0, -130, [[0, 'rgba(255,120,30,0.55)'], [1, 'rgba(255,120,30,0)']]);
  g.fill();
}
// 불의 날개 한 장(등껍질이 벌어질 때). k = 펼침, flick = 일렁임
function baBeetleWing(g, side, k, flick) {
  if (k <= 0.02) return;
  const reach = 60 + 78 * k;
  const rise = 40 + 74 * k;
  g.beginPath();
  g.moveTo(side * 12, -108);
  g.bezierCurveTo(side * (40 + 30 * k), -130 - rise * 0.6, side * (reach + 10), -130 - rise + flick * 6, side * (reach + 26), -112 - rise * 0.5 + flick * 9);
  g.quadraticCurveTo(side * (reach + 4), -96 - rise * 0.34, side * (reach + 14), -80 - rise * 0.12 + flick * 6);
  g.quadraticCurveTo(side * (reach - 12), -72, side * (reach - 8), -52 + flick * 5);
  g.quadraticCurveTo(side * 48, -56, side * 14, -74);
  g.closePath();
  g.fillStyle = baRadial(g, side * 16, -92, 4, side * 30, -104, 132, [[0, 'rgba(255,244,190,0.95)'], [0.28, 'rgba(255,176,60,0.8)'], [0.68, 'rgba(255,84,20,0.5)'], [1, 'rgba(190,24,0,0)']]);
  g.fill();
  g.strokeStyle = 'rgba(255,220,150,0.5)';
  g.lineWidth = 1.8;
  g.beginPath();
  for (const m of [0.25, 0.55, 0.85]) {
    g.moveTo(side * 14, -92);
    g.quadraticCurveTo(side * (40 + 30 * k), -110 - rise * (0.75 - m * 0.75), side * reach * (1.02 - m * 0.08), -104 - rise * (0.95 - m) + flick * 6);
  }
  g.stroke();
}
// 다리 세 쌍(굵고 톱니). 걸을 때 쿵쿵
const BA_BL = Object.freeze([
  Object.freeze({ rx: 34, ry: -34, kx: 66, ky: -46, fx: 70, fy: 4 }),
  Object.freeze({ rx: 46, ry: -46, kx: 92, ky: -62, fx: 104, fy: -6 }),
  Object.freeze({ rx: 48, ry: -58, kx: 100, ky: -88, fx: 122, fy: -26 }),
]);
function baBeetleLegs(g, time, mode) {
  for (const i of [2, 1, 0]) {
    const q = BA_BL[i];
    for (const side of [-1, 1]) {
      const wave = time * 5 + ((i + (side > 0 ? 1 : 0)) % 2) * Math.PI;
      const lift = mode === 'walk' ? Math.max(0, Math.sin(wave)) * 10 : 0;
      const slide = mode === 'walk' ? Math.cos(wave) * 4 : mode === 'charge' ? -6 : 0;
      const dark = i === 2 ? '#1c0c12' : '#331620';
      g.lineJoin = 'round';
      g.strokeStyle = BA_INK;
      g.lineWidth = 2.8;
      g.fillStyle = dark;
      g.beginPath();
      baLimb(g, side * q.rx, q.ry, side * (q.kx + slide), q.ky - lift, 9, 8, 1.2);
      g.fill();
      g.stroke();
      g.beginPath();
      baLimb(g, side * (q.kx + slide), q.ky - lift, side * (q.fx + slide), q.fy - lift, 8.6, 3, 1.1);
      g.fill();
      g.stroke();
      // 톱니 가시 둘
      g.fillStyle = '#b87a48';
      g.lineWidth = 1.6;
      g.beginPath();
      for (const m of [0.34, 0.62]) {
        const x = lerp(q.kx, q.fx, m) + slide;
        const y = lerp(q.ky, q.fy, m) - lift;
        g.moveTo(side * (x + 5), y - 6);
        g.lineTo(side * (x + 19), y - 3);
        g.lineTo(side * (x + 5), y + 5);
      }
      g.fill();
      g.stroke();
      // 발톱
      g.fillStyle = '#ffd890';
      g.beginPath();
      g.moveTo(side * (q.fx + slide - 5), q.fy - lift - 4);
      g.lineTo(side * (q.fx + slide + 9), q.fy - lift + 5);
      g.lineTo(side * (q.fx + slide - 4), q.fy - lift + 3);
      g.closePath();
      g.fill();
      g.stroke();
    }
  }
}

// ───────────────────────── 굽기 ─────────────────────────
// 부위 하나 = 상자(x0, y0, w, h, 1배 단위)에 그린 그림. 배율(렌더 배율 × 1.15)로 굽고, 배율이 바뀌면 새로 굽는다.
function baPart(x0, y0, w, h, draw) {
  return { x0, y0, w, h, draw, canvas: null, scale: 0, white: null };
}
const baParts = {
  king00: baPart(-112, -122, 224, 220, g => baKingBody(g, 0, 0)),
  king01: baPart(-112, -122, 224, 220, g => baKingBody(g, 0, 1)),
  king10: baPart(-112, -122, 224, 220, g => baKingBody(g, 1, 0)),
  king11: baPart(-112, -122, 224, 220, g => baKingBody(g, 1, 1)),
  kingGlow00: baPart(-60, -58, 120, 120, g => baKingGlow(g, 0, 0)),
  kingGlow01: baPart(-60, -58, 120, 120, g => baKingGlow(g, 0, 1)),
  kingGlow10: baPart(-60, -58, 120, 120, g => baKingGlow(g, 1, 0)),
  kingGlow11: baPart(-60, -58, 120, 120, g => baKingGlow(g, 1, 1)),
  kingFeet: baPart(-44, -20, 88, 28, g => { baKingFoot(g, -1); baKingFoot(g, 1); }),
  belly0: baPart(-82, -206, 164, 150, g => baQueenAbdomen(g, false)),
  belly1: baPart(-82, -206, 164, 150, g => baQueenAbdomen(g, true)),
  bellyGlow0: baPart(-70, -180, 140, 92, g => baQueenAbdomenGlow(g, false)),
  bellyGlow1: baPart(-70, -180, 140, 92, g => baQueenAbdomenGlow(g, true)),
  qhead0: baPart(-46, -114, 92, 126, g => baQueenHead(g, 0)),
  qhead1: baPart(-46, -114, 92, 126, g => baQueenHead(g, 1)),
  qeyes: baPart(-32, -76, 64, 30, g => baQueenEyesGlow(g)),
  shellL0: baPart(-92, -154, 96, 140, g => baBeetleShell(g, -1, false)),
  shellR0: baPart(-4, -154, 96, 140, g => baBeetleShell(g, 1, false)),
  shellL1: baPart(-92, -154, 96, 140, g => baBeetleShell(g, -1, true)),
  shellR1: baPart(-4, -154, 96, 140, g => baBeetleShell(g, 1, true)),
  shellGlowL0: baPart(-92, -154, 96, 140, g => baBeetleShellGlow(g, -1, false)),
  shellGlowR0: baPart(-4, -154, 96, 140, g => baBeetleShellGlow(g, 1, false)),
  shellGlowL1: baPart(-92, -154, 96, 140, g => baBeetleShellGlow(g, -1, true)),
  shellGlowR1: baPart(-4, -154, 96, 140, g => baBeetleShellGlow(g, 1, true)),
  front0: baPart(-86, -216, 172, 220, g => baBeetleFront(g, false)),
  front1: baPart(-86, -216, 172, 220, g => baBeetleFront(g, true)),
  frontGlow: baPart(-62, -214, 124, 196, g => baBeetleFrontGlow(g)),
};
let baScale = 2;
// 렌더 배율(카메라 줌 × 화면 배율)이 바뀌면 renderer.resize가 알린다. 그림은 다음에 쓸 때 다시 굽는다
// 등장 연출이 1.3~1.7배로 당겨 보므로 1.4배 여유를 두고 굽는다(메모리: 셋을 다 구워도 배율 2.6에서 30MB 아래)
export function bossArtScale(scale) {
  baScale = clamp(scale * 1.4, 1, 3.6);
}
function baBake(part) {
  if (part.canvas && Math.abs(part.scale - baScale) < 0.05) return part.canvas;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(part.w * baScale);
  canvas.height = Math.ceil(part.h * baScale);
  const g = canvas.getContext('2d');
  g.scale(baScale, baScale);
  g.translate(-part.x0, -part.y0);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  part.draw(g);
  part.canvas = canvas;
  part.scale = baScale;
  part.white = null;
  return canvas;
}
// 맞은 순간의 흰 실루엣(반 해상도)
function baWhite(part) {
  if (part.white) return part.white;
  const src = baBake(part);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(src.width / 2);
  canvas.height = Math.ceil(src.height / 2);
  const g = canvas.getContext('2d');
  g.drawImage(src, 0, 0, canvas.width, canvas.height);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  part.white = canvas;
  return canvas;
}
function baDraw(g, name, white = 0) {
  const part = baParts[name];
  g.drawImage(baBake(part), part.x0, part.y0, part.w, part.h);
  if (white > 0) {
    const was = g.globalAlpha;
    g.globalAlpha = was * white;
    g.drawImage(baWhite(part), part.x0, part.y0, part.w, part.h);
    g.globalAlpha = was;
  }
}
// 미리 굽기 목록(한 번에 하나씩: 등장 순간 프레임이 튀지 않게 renderer가 판 초반에 나눠 굽는다)
const BA_WARM = Object.freeze({
  kingBurr: ['kingFeet', 'king00', 'king01', 'kingGlow00', 'kingGlow01', 'king10', 'king11', 'kingGlow10', 'kingGlow11'],
  queenSpider: ['belly0', 'qhead0', 'qhead1', 'bellyGlow0', 'qeyes', 'belly1', 'bellyGlow1'],
  beetle: ['shellL0', 'shellR0', 'front0', 'frontGlow', 'shellGlowL0', 'shellGlowR0', 'shellL1', 'shellR1', 'front1', 'shellGlowL1', 'shellGlowR1'],
});
export function bossArtWarm(kind) {
  return (BA_WARM[kind] || []).map(name => () => baBake(baParts[name]));
}

// ───────────────────────── 한 마리 그리기 ─────────────────────────
// pose = { x, y(발밑), s(배율), time, phase2, open 0~1(입 · 등껍질 · 앞다리), roll(구르기 각), squash, lean(기울기), mode, k, crouch, alt(떠 있는 높이), white, shade }
// eyes 0~1 = 눈이 켜진 정도(등장: 어둠 속에서 하나씩), heat = 불씨 세기(1 보통, 포효 1.6)
const baPoseDefaults = { x: 0, y: 0, s: 1, time: 0, phase2: false, open: 0, roll: 0, sx: 1, sy: 1, lean: 0, mode: 'walk', k: 0, crouch: 0, alt: 0, loom: 0, white: 0, shadow: 1, eyes: 1, heat: 1 };
export function baPose(over) {
  return Object.assign({}, baPoseDefaults, over);
}
// 마지막으로 그린 자세(적 · 보스 객체마다): 눈 · 예고 · 우리 · 연출이 같은 몸 자리를 읽는다
const baPoses = new WeakMap();
export function baPoseFor(e) {
  let p = baPoses.get(e);
  if (!p) {
    p = baPose();
    baPoses.set(e, p);
  }
  return p;
}
export function baPoseSeen(e) {
  return baPoses.get(e) || null;
}
// v0.27 내려찍기(core/bossLeap.js)의 몸: 웅크림 → 불씨를 뿜으며 솟구침 → 하늘(그림자만 커진다) → 내리꽂힘 → 납작해졌다 튄다. 뛰는 중이면 true
const BA_SKY = 1080;
export function baLeapPose(e, p, t) {
  const st = e.state;
  p.loom = 0;
  if (st === 'leapCrouch') {
    const k = clamp(1 - e.timer / (e.timerMax || 1), 0, 1);
    p.crouch = 16 * k;
    p.sx = 1 + 0.15 * k;
    p.sy = 1 - 0.2 * k;
    p.heat = 1 + 0.6 * k;
    p.open = 0;
    p.mode = 'still';
    return true;
  }
  if (st === 'leapAir') {
    const past = (e.timerMax || 1) - e.timer;
    const up = clamp(past / 0.34, 0, 1);
    p.alt = BA_SKY * up * up;
    p.sx = 0.9;
    p.sy = 1.14;
    p.open = 1;
    p.heat = 1.5;
    p.mode = 'hang';
    p.loom = 0.3 + 0.25 * clamp((past - 0.3) / 0.8, 0, 1);
    return true;
  }
  if (st === 'leapDrop') {
    const k = clamp(e.timer / 0.2, 0, 1);
    p.alt = BA_SKY * k * k;
    p.sx = 0.92;
    p.sy = 1.12;
    p.open = 1;
    p.heat = 1.5;
    p.mode = 'hang';
    p.loom = 0.55 + 0.45 * clamp(1 - e.timer / (e.timerMax || 1), 0, 1);
    return true;
  }
  const since = e.leapAt === undefined ? 9 : t - e.leapAt;
  if (st === 'recover' && since >= 0 && since < 0.9) {
    const spring = Math.exp(-since * 5) * Math.cos(since * 15);
    p.sy = 1 - 0.32 * spring;
    p.sx = 1 + 0.26 * spring;
    p.crouch = 8;
    p.open = since < 0.4 ? 1 : 0;
    p.heat = 1.3;
    p.mode = 'still';
    return true;
  }
  return false;
}
// 몸 가운데(월드): 왕밤송이 = 공 가운데, 왕거미 = 배, 장수풍뎅이 = 등
export function baCenter(kind, p, out) {
  const cy = kind === 'kingBurr' ? BA_KING_CY : kind === 'queenSpider' ? -112 : -84;
  out.x = p.x;
  out.y = p.y + cy * p.s * p.sy - p.alt;
  return out;
}
function baShadow(g, rx, ry, alpha) {
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = 'rgba(2,3,8,0.55)';
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, 0, TAU);
  g.fill();
  g.restore();
}

// ① 몸(어둠 막 아래)
export function drawBossBody(g, kind, p) {
  g.save();
  g.translate(p.x, p.y);
  g.scale(p.s, p.s);
  const lift = clamp(1 - p.alt / 420, 0.25, 1);
  const wide = kind === 'queenSpider' ? 118 : kind === 'beetle' ? 104 : 66;
  if (p.loom > 0) {
    // 하늘에서 내려오는 그림자: 떨어질수록 커지고 짙어진다
    baShadow(g, wide * (0.5 + 0.6 * p.loom), wide * 0.34 * (0.5 + 0.6 * p.loom), 0.8 + 0.9 * p.loom);
  } else if (p.shadow > 0) baShadow(g, wide * lift, wide * 0.26 * lift, p.shadow * lift);
  g.translate(0, -p.alt / p.s);
  if (p.lean) g.rotate(p.lean);
  if (kind === 'kingBurr') {
    const pose = p.phase2 ? 1 : 0;
    if (!p.roll) baDraw(g, 'kingFeet', p.white);
    g.translate(0, BA_KING_CY * p.sy);
    if (p.roll) g.rotate(p.roll);
    g.scale(p.sx, p.sy);
    baDraw(g, `king${pose}${p.open > 0.5 ? 1 : 0}`, p.white);
  } else if (kind === 'queenSpider') {
    g.scale(p.sx, p.sy);
    baQueenLegs(g, true, p.mode, p.k, p.time, p.crouch);
    g.save();
    g.translate(0, p.crouch * 0.8 - p.open * 5 + Math.sin(p.time * 2.4) * 1.6);
    baDraw(g, p.phase2 ? 'belly1' : 'belly0', p.white);
    g.restore();
    baQueenLegs(g, false, p.mode, p.k, p.time, p.crouch);
    g.translate(0, p.crouch);
    baDraw(g, p.open > 0.4 ? 'qhead1' : 'qhead0', p.white);
  } else {
    g.scale(p.sx, p.sy);
    baBeetleLegs(g, p.time, p.mode);
    const hot = p.phase2 ? 1 : 0;
    const bob = Math.sin(p.time * 2.2) * 1.4 + p.crouch;
    g.translate(0, bob);
    // 등껍질 속(벌어지면 보이는 불씨)
    if (p.open > 0.02) {
      g.fillStyle = baRadial(g, 0, -92, 4, 0, -88, 62, [[0, '#fff6c8'], [0.35, '#ffb040'], [0.75, '#c83a0c'], [1, '#2a0804']]);
      g.beginPath();
      g.ellipse(0, -86, 52, 56, 0, 0, TAU);
      g.fill();
    }
    for (const side of [-1, 1]) {
      g.save();
      g.translate(side * 10, -30);
      g.rotate(side * p.open * 0.62);
      g.translate(-side * 10 + side * p.open * 9, 30 - p.open * 7);
      baDraw(g, `shell${side < 0 ? 'L' : 'R'}${hot}`, p.white);
      g.restore();
    }
    g.save();
    // 돌진 · 예고: 머리를 숙여 뿔을 겨눈다(k)
    if (p.mode === 'aim' || p.mode === 'charge') {
      g.translate(0, 9 * p.k);
      g.scale(1 + 0.05 * p.k, 1 - 0.13 * p.k);
    }
    baDraw(g, `front${hot}`, p.white);
    g.restore();
  }
  g.restore();
}

// ② 불빛(어둠 막 위, 더하기 합성). heat 0~1.6 = 불씨 세기(맥박)
export function drawBossGlow(g, kind, p, heat = p.heat) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.translate(p.x, p.y);
  g.scale(p.s, p.s);
  g.translate(0, -p.alt / p.s);
  if (p.lean) g.rotate(p.lean);
  const core = BA_CORE[kind];
  const base = g.globalAlpha;
  const halo = (x, y, r, color, a) => {
    g.globalAlpha = base * Math.min(1, a);
    g.drawImage(glowSprite(color, 128), x - r, y - r, r * 2, r * 2);
    g.globalAlpha = base;
  };
  if (kind === 'kingBurr') {
    g.translate(0, BA_KING_CY * p.sy);
    if (p.roll) g.rotate(p.roll);
    g.scale(p.sx, p.sy);
    halo(0, 24, 62 + 10 * heat, p.phase2 ? '#ff5a1e' : '#ff8a2a', 0.42 * heat);
    g.globalAlpha = base * Math.min(1, 0.75 + 0.25 * heat) * p.eyes;
    if (p.eyes < 0.98) {
      // 눈을 뜬다: 위아래로 벌어진다
      g.scale(1, 0.15 + 0.85 * p.eyes);
    }
    if (p.eyes > 0.01) baDraw(g, `kingGlow${p.phase2 ? 1 : 0}${p.open > 0.5 ? 1 : 0}`);
  } else if (kind === 'queenSpider') {
    g.scale(p.sx, p.sy);
    g.save();
    g.translate(0, p.crouch * 0.8 - p.open * 5 + Math.sin(p.time * 2.4) * 1.6);
    halo(core.x, core.y, 74 + 14 * heat, p.phase2 ? '#ff5a1e' : '#ff8a3a', (p.phase2 ? 0.6 : 0.42) * heat);
    g.globalAlpha = base * Math.min(1, 0.6 + 0.4 * heat);
    baDraw(g, p.phase2 ? 'bellyGlow1' : 'bellyGlow0');
    g.globalAlpha = base;
    g.restore();
    g.translate(0, p.crouch);
    if (p.eyes >= 0.98) baDraw(g, 'qeyes');
    else {
      // 여덟 눈이 하나씩 켜진다(큰 눈 둘이 마지막)
      const order = [6, 7, 4, 5, 2, 3, 0, 1];
      const on = p.eyes * order.length;
      for (let i = 0; i < order.length && i < on; i++) {
        const [x, y, r] = BA_EYES.queenSpider[order[i]];
        const k = Math.min(1, on - i);
        const size = r * (3.4 - 1.6 * k);
        g.globalAlpha = base * k;
        g.drawImage(glowSprite('#ff6a5a', 64), x - size, y - size, size * 2, size * 2);
        g.drawImage(glowSprite('#fff0e0', 64), x - r, y - r, r * 2, r * 2);
      }
      g.globalAlpha = base;
    }
  } else {
    g.scale(p.sx, p.sy);
    const bob = Math.sin(p.time * 2.2) * 1.4 + p.crouch;
    g.translate(0, bob);
    const hot = p.phase2 ? 1 : 0;
    if (p.open > 0.02) {
      const flick = Math.sin(p.time * 13);
      baBeetleWing(g, -1, p.open, flick);
      baBeetleWing(g, 1, p.open, -flick);
      halo(core.x, core.y, 70 + 30 * p.open, '#ffa040', 0.75 * p.open * heat);
    } else {
      halo(core.x, core.y, 82, hot ? '#ff5a1e' : '#ff8a3a', (hot ? 0.4 : 0.26) * heat);
    }
    for (const side of [-1, 1]) {
      g.save();
      g.translate(side * 10, -30);
      g.rotate(side * p.open * 0.62);
      g.translate(-side * 10 + side * p.open * 9, 30 - p.open * 7);
      g.globalAlpha = base * Math.min(1, 0.55 + 0.45 * heat);
      baDraw(g, `shellGlow${side < 0 ? 'L' : 'R'}${hot}`);
      g.restore();
    }
    g.save();
    if (p.mode === 'aim' || p.mode === 'charge') {
      g.translate(0, 9 * p.k);
      g.scale(1 + 0.05 * p.k, 1 - 0.13 * p.k);
    }
    g.globalAlpha = base * p.eyes;
    if (p.eyes > 0.01) baDraw(g, 'frontGlow');
    g.restore();
  }
  g.restore();
}

// 화면 검토용: 세 보스를 자세별로 크게(.work/tools/boss-sheet.mjs)
export function bossArtPreview(g, w, h) {
  bossArtScale(2.2);
  const cells = [
    ['kingBurr', {}], ['kingBurr', { open: 1, phase2: true }], ['queenSpider', {}], ['queenSpider', { open: 1, phase2: true, mode: 'aim', k: 1 }],
    ['beetle', {}], ['beetle', { open: 1, phase2: true, mode: 'still' }],
  ];
  const cw = w / 3;
  const ch = h / 2;
  cells.forEach(([kind, over], i) => {
    const p = baPose({ x: cw * ((i % 3) + 0.5), y: ch * (Math.floor(i / 3) + 1) - 46, s: 1.62, time: 0.8, ...over });
    drawBossBody(g, kind, p);
    drawBossGlow(g, kind, p, 1);
  });
}
