// v0.21 마을 그림(아트): 등대 마을의 밤. UI 팀 마을 화면 위쪽(세로 폰 너비 × 약 220px)에 그린다. 설계: afterlight-v021-growth.md §1·§2.5·§6·§8.
// drawVillage(ctx, w, h, { people, buildings: { training, forge, tower }, t })
//   - ctx: UI 캔버스(기기 배율이 걸려 있어도 된다: 변환의 a값으로 배율을 읽어 또렷하게 굽는다). w·h는 CSS px.
//   - 마을 식구(people)가 늘면 불 켜진 집이 4채 → 24채로 는다(제곱근 곡선이라 처음 몇 판에도 눈에 띈다). 불이 아직 안 켜진 집터는
//     어두운 빈집으로 남아 "더 밝힐 곳"이 보인다(구한 사람이 마을을 다시 밝힌다, 설계 D1).
//   - 열린 건물(훈련장·대장간·망루)은 불이 켜지고, 잠긴 건물은 불 꺼진 실루엣이다.
//   - 잔잔한 움직임: 등대 빛줄기, 별 반짝임, 창 불빛 일렁임, 굴뚝 연기, 반딧불, 대장간 불티, 훈련장 횃불.
//   - t: 초(없으면 performance.now). 글자는 넣지 않는다(이름·수는 UI가 쓴다).
// 성능: 하늘·산·집·건물(움직이지 않는 것)은 크기·배율·집 수·건물 상태가 바뀔 때만 한 장으로 굽고, 프레임마다 움직이는 것만 그 위에 그린다.
// 그림은 판 안과 같은 코드(sprites.js의 집·등대·과수 나무)를 작게 써서 "같은 마을"로 읽히게 했다.
import { TAU, clamp } from '../core/math.js';
import { spriteSpec } from '../render/sprites.js';
import { glowSprite } from '../render/particles.js';

const VA_INK = '#140f1f';
const VA_HOUSES = 24;
// 집터: [가로 비율, 세로 비율, 배율, 켜지는 순서]. 뒷줄이 작고 앞줄이 크다. 켜지는 순서는 등대 가까운 가운데에서 바깥으로.
const VA_SLOTS = [
  // 뒷줄(언덕 위)
  [0.05, 0.585, 0.3, 20], [0.13, 0.575, 0.3, 14], [0.21, 0.58, 0.3, 9], [0.29, 0.57, 0.3, 6], [0.37, 0.575, 0.3, 4], [0.45, 0.565, 0.3, 7], [0.53, 0.575, 0.3, 11], [0.61, 0.57, 0.3, 16],
  // 가운데 줄
  [0.09, 0.71, 0.38, 18], [0.19, 0.7, 0.38, 12], [0.3, 0.705, 0.38, 2], [0.41, 0.695, 0.38, 0], [0.52, 0.7, 0.38, 1], [0.63, 0.705, 0.38, 5], [0.73, 0.72, 0.38, 10],
  // 앞줄
  [0.22, 0.875, 0.46, 13], [0.33, 0.885, 0.46, 3], [0.44, 0.875, 0.46, 8], [0.67, 0.89, 0.46, 15], [0.78, 0.9, 0.46, 19],
  // 가장자리(마지막에 켜진다)
  [0.03, 0.7, 0.36, 21], [0.955, 0.7, 0.34, 22], [0.93, 0.9, 0.44, 23], [0.915, 0.565, 0.28, 17],
];
const VA_FIREFLIES = 14;
const VA_STARS = 46;

// 집터 가로 자리: 집(지붕 폭 약 ±39 × 배율)이 그림 가장자리에서 잘리지 않게 안쪽으로 당긴다(오른쪽 끝 집이 잘리던 문제)
function vaSlotX(slot, w) {
  const half = 39 * 1.05 * slot[2] + 3;
  return clamp(slot[0] * w, half, w - half);
}

function vaHash(a, b) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// 식구 수 → 불 켜진 집 수(4~24). UI가 "불 켜진 집 {n}채" 읽기 도우미에 같은 값을 쓸 수 있다.
export function vaLitHouses(people) {
  const p = clamp(Number(people) || 0, 0, 1000);
  return clamp(4 + Math.round(20 * Math.sqrt(p / 1000)), 4, VA_HOUSES);
}

let vaCache = null; // { key, canvas, lit: [집터 번호…], w, h, scale }
let vaTemp = null; // 빈집을 어둡게 덮을 때 쓰는 작은 캔버스

function vaInk(g, fill, path, line = 1) {
  g.beginPath();
  path();
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = line;
  g.strokeStyle = VA_INK;
  g.lineJoin = 'round';
  g.stroke();
}

// 판 안 그림(sprites.js) 하나를 발밑 (x, y)에 scale로 그린다
function vaSprite(g, kind, x, y, scale, opts) {
  const spec = spriteSpec(kind);
  if (!spec) return;
  g.save();
  g.translate(x, y);
  g.scale(spec.art * scale, spec.art * scale);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  spec.draw(g, 0, opts);
  g.restore();
}

// 빈집(불 꺼진 집터): 집을 따로 그린 뒤 밤빛으로 덮어 어둡게(필터 없이, 모든 브라우저에서 같게)
function vaDarkHouse(g, x, y, scale, variant, px) {
  const W = 90;
  const H = 86;
  const need = Math.ceil(W * scale * px) + 2;
  const needH = Math.ceil(H * scale * px) + 2;
  if (!vaTemp || vaTemp.width < need || vaTemp.height < needH) {
    vaTemp = document.createElement('canvas');
    vaTemp.width = Math.max(need, 64);
    vaTemp.height = Math.max(needH, 64);
  }
  const c = vaTemp.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, vaTemp.width, vaTemp.height);
  c.scale(px, px);
  vaSprite(c, 'house', (W / 2) * scale, (H - 6) * scale, scale, { variant, lit: 0 });
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = 'rgba(12,16,36,0.62)';
  c.fillRect(0, 0, vaTemp.width, vaTemp.height);
  g.drawImage(vaTemp, 0, 0, need, needH, x - (W / 2) * scale, y - (H - 6) * scale, need / px, needH / px);
}

// ── 건물 셋(마을 그림 전용, 작은 크기에서 실루엣이 먼저 읽히게) ──
// 훈련장: 울타리 친 마당, 북 받침 위의 큰 북(악사 랑), 짚 과녁. 열리면 횃불 둘(불꽃은 움직이는 층에서)
function vaTraining(g, x, y, s, open) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = 'rgba(3,6,12,0.4)';
  g.beginPath();
  g.ellipse(0, 0, 40, 8, 0, 0, TAU);
  g.fill();
  // 마당 흙
  g.fillStyle = open ? '#5a4a36' : '#2e2a2c';
  g.beginPath();
  g.ellipse(0, -2, 36, 7, 0, 0, TAU);
  g.fill();
  // 울타리(말뚝 + 새끼줄)
  for (const px of [-34, -22, 22, 34]) vaInk(g, open ? '#7a5a3a' : '#3a3036', () => g.rect(px - 1.6, -14, 3.2, 14), 0.9);
  g.strokeStyle = open ? '#c8a070' : '#4a4246';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(-34, -10);
  g.quadraticCurveTo(-28, -7, -22, -10);
  g.moveTo(22, -10);
  g.quadraticCurveTo(28, -7, 34, -10);
  g.stroke();
  // 북 받침(X 다리) + 큰 북
  g.strokeStyle = VA_INK;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-9, -2); g.lineTo(5, -20);
  g.moveTo(9, -2); g.lineTo(-5, -20);
  g.stroke();
  g.strokeStyle = open ? '#6e4a2e' : '#3a3036';
  g.lineWidth = 1.6;
  g.stroke();
  vaInk(g, open ? '#c83a3a' : '#4a3a40', () => g.ellipse(0, -26, 11, 9, 0, 0, TAU), 1.3);
  vaInk(g, open ? '#f2e2c0' : '#5a5458', () => g.ellipse(-3.5, -26, 6.4, 8, 0, 0, TAU), 1);
  if (open) {
    // 태극 무늬 한 점(북 가죽)
    g.fillStyle = '#d83a3a';
    g.beginPath();
    g.arc(-3.5, -28, 2.2, 0, TAU);
    g.fill();
    g.fillStyle = '#3a6ad8';
    g.beginPath();
    g.arc(-3.5, -24, 2.2, 0, TAU);
    g.fill();
  }
  // 짚 과녁(오른쪽)
  vaInk(g, open ? '#7a5a3a' : '#3a3036', () => g.rect(16, -22, 2.4, 20), 0.9);
  vaInk(g, open ? '#d8b860' : '#4a4446', () => g.arc(17.2, -24, 6, 0, TAU), 1);
  if (open) {
    g.strokeStyle = '#c83a3a';
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(17.2, -24, 3.2, 0, TAU);
    g.stroke();
  }
  // 횃불 기둥(불꽃은 움직이는 층)
  for (const px of [-28, 28]) vaInk(g, open ? '#5a4030' : '#2e2a2e', () => g.rect(px - 1.2, -30, 2.4, 22), 0.8);
  g.restore();
}
// 대장간: 너른 처마의 작은 기와집, 열린 앞(화덕 불빛), 큰 굴뚝, 마당의 모루. 잠기면 덧문이 닫혀 있다.
function vaForge(g, x, y, s, open) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = 'rgba(3,6,12,0.45)';
  g.beginPath();
  g.ellipse(0, 0, 40, 8, 0, 0, TAU);
  g.fill();
  // 큰 굴뚝(돌)
  vaInk(g, open ? '#6a6460' : '#34323a', () => g.rect(14, -62, 10, 30), 1.1);
  // 벽
  vaInk(g, open ? '#6a5444' : '#2e2a30', () => g.rect(-28, -34, 56, 34), 1.3);
  g.fillStyle = open ? '#5a4636' : '#2a262c';
  for (let yy = -30; yy < -4; yy += 6) g.fillRect(-27, yy, 54, 0.8);
  // 기와지붕(처마 끝이 살짝 들린다)
  vaInk(g, open ? '#3a3e4a' : '#22222a', () => {
    g.moveTo(-38, -30);
    g.quadraticCurveTo(-30, -34, -24, -46);
    g.lineTo(24, -46);
    g.quadraticCurveTo(30, -34, 38, -30);
    g.quadraticCurveTo(0, -35, -38, -30);
    g.closePath();
  }, 1.4);
  g.strokeStyle = open ? 'rgba(150,160,190,0.4)' : 'rgba(80,80,100,0.3)';
  g.lineWidth = 0.8;
  g.beginPath();
  for (let i = -3; i <= 3; i++) {
    g.moveTo(i * 7, -45);
    g.lineTo(i * 8.4, -33);
  }
  g.stroke();
  // 열린 앞(화덕) 또는 닫힌 덧문
  if (open) {
    const glow = g.createRadialGradient(-6, -10, 1, -6, -12, 16);
    glow.addColorStop(0, '#fff0b0');
    glow.addColorStop(0.35, '#ffa040');
    glow.addColorStop(1, '#5a2010');
    vaInk(g, glow, () => g.rect(-20, -26, 26, 26), 1.2);
    // 화덕 안 모루 그림자
    g.fillStyle = 'rgba(30,14,8,0.75)';
    g.fillRect(-14, -8, 12, 3);
    g.fillRect(-11, -5, 6, 5);
  } else {
    vaInk(g, '#3a3036', () => g.rect(-20, -26, 26, 26), 1.2);
    g.strokeStyle = 'rgba(0,0,0,0.4)';
    g.lineWidth = 0.8;
    g.beginPath();
    for (const xx of [-13.5, -7, -0.5]) { g.moveTo(xx, -25); g.lineTo(xx, -1); }
    g.stroke();
  }
  // 작은 창
  vaInk(g, open ? '#ffcf6a' : '#1a2428', () => g.rect(12, -24, 9, 8), 1);
  // 마당 모루
  vaInk(g, open ? '#5a5a62' : '#2e2e34', () => { g.moveTo(24, -6); g.lineTo(38, -6); g.lineTo(40, -9); g.lineTo(36, -9); g.lineTo(34, -6); g.closePath(); }, 0.9);
  vaInk(g, open ? '#4a4a52' : '#28282e', () => g.rect(28, -6, 4, 6), 0.8);
  g.restore();
}
// 망루: 나무 다리 넷 + 엇갈린 버팀 + 지붕 덮인 망대, 꼭대기 등롱(열리면 빛), 깃발.
function vaTower(g, x, y, s, open) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = 'rgba(3,6,12,0.4)';
  g.beginPath();
  g.ellipse(0, 0, 22, 5.6, 0, 0, TAU);
  g.fill();
  const wood = open ? '#7a5a3a' : '#33303a';
  const leg = (x0, x1) => {
    g.strokeStyle = VA_INK;
    g.lineWidth = 4.4;
    g.beginPath();
    g.moveTo(x0, 0);
    g.lineTo(x1, -58);
    g.stroke();
    g.strokeStyle = wood;
    g.lineWidth = 2.6;
    g.stroke();
  };
  leg(-14, -8);
  leg(14, 8);
  g.strokeStyle = wood;
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(-13, -6); g.lineTo(10, -30);
  g.moveTo(13, -6); g.lineTo(-10, -30);
  g.moveTo(-10, -30); g.lineTo(8.6, -54);
  g.moveTo(10, -30); g.lineTo(-8.6, -54);
  g.stroke();
  // 망대(난간 + 작은 집)
  vaInk(g, open ? '#8a6a44' : '#3a3640', () => g.rect(-14, -64, 28, 6), 1.1);
  vaInk(g, open ? '#6a5040' : '#2e2a32', () => g.rect(-10, -78, 20, 14), 1.1);
  vaInk(g, open ? '#ffcf6a' : '#1a2428', () => g.rect(-4, -75, 8, 7), 0.9);
  vaInk(g, open ? '#4a3a44' : '#24222a', () => { g.moveTo(-15, -77); g.lineTo(0, -88); g.lineTo(15, -77); g.closePath(); }, 1.1);
  // 깃대와 깃발(열리면 붉은 깃발)
  g.strokeStyle = VA_INK;
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(0, -88);
  g.lineTo(0, -100);
  g.stroke();
  if (open) vaInk(g, '#e84a3a', () => { g.moveTo(0, -100); g.lineTo(9, -97); g.lineTo(0, -94); g.closePath(); }, 0.7);
  g.restore();
}

// 움직이지 않는 층(하늘·별 바탕·달·산·언덕·길·집·건물·등대)을 한 장으로 굽는다
function vaBake(w, h, px, litN, open) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * px));
  canvas.height = Math.max(1, Math.round(h * px));
  const g = canvas.getContext('2d');
  g.scale(px, px);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  // 하늘(위 짙은 남색 → 지평선 쪽 보랏빛)
  const sky = g.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0, '#081028');
  sky.addColorStop(0.65, '#16204a');
  sky.addColorStop(1, '#2c2a58');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  // 바탕 별(작은 점)
  g.fillStyle = 'rgba(230,236,255,0.75)';
  for (let i = 0; i < VA_STARS; i++) {
    const sx = vaHash(i, 1) * w;
    const sy = vaHash(i, 2) * h * 0.5;
    const r = 0.4 + vaHash(i, 3) * 0.7;
    g.beginPath();
    g.arc(sx, sy, r, 0, TAU);
    g.fill();
  }
  // 달(왼쪽 위, 판 안 2막 달과 같은 자리 느낌)
  const mx = w * 0.12;
  const my = h * 0.17;
  const halo = g.createRadialGradient(mx, my, 4, mx, my, 40);
  halo.addColorStop(0, 'rgba(220,230,255,0.35)');
  halo.addColorStop(1, 'rgba(160,180,255,0)');
  g.fillStyle = halo;
  g.fillRect(mx - 40, my - 40, 80, 80);
  g.fillStyle = '#f4f0e0';
  g.beginPath();
  g.arc(mx, my, 10, 0, TAU);
  g.fill();
  g.fillStyle = '#16204a';
  g.beginPath();
  g.arc(mx + 4.6, my - 2.6, 8.6, 0, TAU);
  g.fill();
  // 먼 산 두 겹
  const ridge = (base, amp, color, seed) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, h);
    g.lineTo(0, base);
    for (let i = 0; i <= 12; i++) {
      const x = (i / 12) * w;
      const y = base - amp * (0.4 + 0.6 * vaHash(i, seed)) * Math.sin((i / 12) * Math.PI * 1.4 + seed);
      g.lineTo(x, y);
    }
    g.lineTo(w, h);
    g.closePath();
    g.fill();
  };
  ridge(h * 0.5, h * 0.12, '#141c3e', 3);
  ridge(h * 0.56, h * 0.08, '#18223e', 7);
  // 언덕(뒤 → 앞)
  const hill = (y0, color, bulge) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, h);
    g.lineTo(0, y0);
    g.bezierCurveTo(w * 0.3, y0 - bulge, w * 0.6, y0 + bulge * 0.4, w, y0 - bulge * 0.6);
    g.lineTo(w, h);
    g.closePath();
    g.fill();
  };
  hill(h * 0.6, '#1a2a34', h * 0.05);
  hill(h * 0.72, '#1e3036', h * 0.04);
  hill(h * 0.86, '#243638', h * 0.03);
  // 등대로 가는 흙길(앞 가운데 → 오른쪽 언덕)
  g.strokeStyle = 'rgba(150,130,100,0.45)';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(w * 0.52, h);
  g.bezierCurveTo(w * 0.58, h * 0.88, w * 0.74, h * 0.82, w * 0.84, h * 0.66);
  g.stroke();
  g.strokeStyle = 'rgba(190,170,130,0.3)';
  g.lineWidth = 2.4;
  g.stroke();
  // 집·건물·나무를 뒤에서 앞으로(세로 자리 순서)
  const items = [];
  VA_SLOTS.forEach((slot, i) => items.push({ y: slot[1], i, kind: 'house' }));
  items.push({ y: 0.56, kind: 'tower' });
  items.push({ y: 0.9, kind: 'training' });
  items.push({ y: 0.905, kind: 'forge' });
  items.push({ y: 0.6, kind: 'tree', x: 0.7 });
  items.push({ y: 0.97, kind: 'tree', x: 0.07 });
  items.push({ y: 0.66, kind: 'lighthouse' });
  items.sort((a, b) => a.y - b.y);
  const litSet = new Set();
  const order = VA_SLOTS.map((slot, i) => [slot[3], i]).sort((a, b) => a[0] - b[0]);
  for (let k = 0; k < litN; k++) litSet.add(order[k][1]);
  for (const it of items) {
    if (it.kind === 'house') {
      const [, fy, sc] = VA_SLOTS[it.i];
      const x = vaSlotX(VA_SLOTS[it.i], w);
      const y = fy * h;
      const variant = Math.floor(vaHash(it.i, 9) * 4);
      if (litSet.has(it.i)) vaSprite(g, 'house', x, y, sc, { variant, lit: 2 + Math.floor(vaHash(it.i, 4) * 3) });
      else vaDarkHouse(g, x, y, sc, variant, px);
    } else if (it.kind === 'tower') {
      vaTower(g, w * 0.665, h * 0.56, 0.42, open.tower);
      // 열린 건물 앞에는 건물지기(구해 온 주민)가 서 있다: 망루 보리 할머니 · 훈련장 랑 · 대장간 모루
      if (open.tower) vaSprite(g, 'villager', w * 0.665 + 13, h * 0.565, 0.42, { named: 'bori', pose: 'idle', lit: 1 });
    } else if (it.kind === 'training') {
      vaTraining(g, w * 0.1, h * 0.9, 0.62, open.training);
      if (open.training) vaSprite(g, 'villager', w * 0.1 + 30, h * 0.93, 0.5, { named: 'rang', pose: 'walk', lit: 1 });
    } else if (it.kind === 'forge') {
      vaForge(g, w * 0.56, h * 0.905, 0.6, open.forge);
      if (open.forge) vaSprite(g, 'villager', w * 0.56 - 30, h * 0.935, 0.5, { named: 'moru', pose: 'idle', lit: 1 });
    } else if (it.kind === 'tree') vaSprite(g, 'tree', it.x * w, it.y * h, 0.5, { variant: it.x > 0.5 ? 1 : 2 });
    else if (it.kind === 'lighthouse') vaSprite(g, 'tower', w * 0.86, h * 0.66, 0.52, {});
  }
  // 앞쪽 풀숲 띠(아래 가장자리를 부드럽게)
  const grass = g.createLinearGradient(0, h * 0.9, 0, h);
  grass.addColorStop(0, 'rgba(20,32,34,0)');
  grass.addColorStop(1, 'rgba(14,22,26,0.85)');
  g.fillStyle = grass;
  g.fillRect(0, h * 0.9, w, h * 0.1);
  return { canvas, lit: [...litSet] };
}

// 움직이는 층: 등대 빛줄기, 별 반짝임, 창 불빛 일렁임, 굴뚝 연기, 반딧불, 대장간 불티, 훈련장 횃불, 망루 등롱
function vaLive(ctx, w, h, t, lit, open) {
  ctx.save();
  // 등대 빛줄기(천천히 돈다)
  const lx = w * 0.86;
  const ly = h * 0.66 - 116 * 0.52;
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 2; i++) {
    const a = t * 0.6 + i * Math.PI;
    const len = w * 0.9;
    const c = Math.cos(a);
    const s = Math.sin(a) * 0.45;
    const grad = ctx.createLinearGradient(lx, ly, lx + c * len, ly + s * len);
    grad.addColorStop(0, 'rgba(255,240,200,0.32)');
    grad.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + Math.cos(a - 0.12) * len, ly + Math.sin(a - 0.12) * len * 0.45);
    ctx.lineTo(lx + Math.cos(a + 0.12) * len, ly + Math.sin(a + 0.12) * len * 0.45);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 0.85;
  ctx.drawImage(glowSprite('#fff0c0'), lx - 14, ly - 14, 28, 28);
  ctx.globalAlpha = 0.25;
  ctx.drawImage(glowSprite('#9ff0dc', 128), lx - 46, ly - 30, 92, 92);
  // 별 반짝임(몇 개만 번갈아)
  const star = glowSprite('#e8f0ff');
  for (let i = 0; i < 9; i++) {
    const k = (t * 0.35 + vaHash(i, 21)) % 1;
    if (k > 0.25) continue;
    const a = Math.sin((k / 0.25) * Math.PI);
    const sx = vaHash(i, 22) * w;
    const sy = vaHash(i, 23) * h * 0.45;
    ctx.globalAlpha = a;
    ctx.drawImage(star, sx - 3, sy - 3, 6, 6);
  }
  // 불 켜진 집: 창 불빛 일렁임 + 굴뚝 연기(앞쪽 몇 채만)
  const warm = glowSprite('#ffcf7a');
  let smokes = 0;
  for (const i of lit) {
    const [, fy, sc] = VA_SLOTS[i];
    const x = vaSlotX(VA_SLOTS[i], w);
    const y = fy * h;
    const fl = 0.55 + 0.25 * Math.sin(t * (2 + vaHash(i, 5) * 2) + i) + 0.1 * Math.sin(t * 7.3 + i * 2);
    ctx.globalAlpha = fl * 0.5;
    const r = 26 * sc * 1.05;
    ctx.drawImage(warm, x - r, y - 30 * sc * 1.05 - r * 0.6, r * 2, r * 1.6);
    if (sc >= 0.38 && smokes < 9) {
      smokes++;
      ctx.globalCompositeOperation = 'source-over';
      const cx = x + 18 * sc * 1.05;
      const cy = y - 72 * sc * 1.05;
      for (let j = 0; j < 3; j++) {
        const k = (t * 0.22 + j / 3 + vaHash(i, 6)) % 1;
        ctx.globalAlpha = 0.22 * (1 - k);
        ctx.fillStyle = '#a8b0c4';
        ctx.beginPath();
        ctx.arc(cx + Math.sin(t * 0.8 + j + i) * 3 * k + k * 6, cy - k * 22, 2 + k * 4, 0, TAU);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'lighter';
    }
  }
  // 대장간: 화덕 불빛 맥박 + 굴뚝 연기 + 오르는 불티
  const fxp = w * 0.56;
  const fyp = h * 0.905;
  if (open.forge) {
    ctx.globalAlpha = 0.45 + 0.2 * Math.sin(t * 5.3);
    ctx.drawImage(glowSprite('#ff9a3a', 128), fxp - 30, fyp - 34, 44, 40);
    for (let j = 0; j < 6; j++) {
      const k = (t * 0.7 + j / 6) % 1;
      ctx.globalAlpha = 1 - k;
      const sx = fxp + 11 + Math.sin(t * 3 + j * 1.7) * 3 * k;
      const sy = fyp - 37 - k * 26;
      ctx.drawImage(glowSprite('#ffb45a'), sx - 2, sy - 2, 4, 4);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let j = 0; j < 3; j++) {
      const k = (t * 0.25 + j / 3) % 1;
      ctx.globalAlpha = 0.28 * (1 - k);
      ctx.fillStyle = '#9aa0b0';
      ctx.beginPath();
      ctx.arc(fxp + 11 + k * 8, fyp - 40 - k * 26, 2.4 + k * 5, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'lighter';
  }
  // 훈련장 횃불 둘
  if (open.training) {
    const tx = w * 0.1;
    const ty = h * 0.9;
    for (const dx of [-28, 28]) {
      const fx = tx + dx * 0.62;
      const fy = ty - 30 * 0.62;
      const fl = 0.75 + 0.25 * Math.sin(t * 11 + dx);
      ctx.globalAlpha = 0.6 * fl;
      ctx.drawImage(glowSprite('#ffb45a'), fx - 9, fy - 12, 18, 18);
      ctx.globalAlpha = fl;
      ctx.drawImage(glowSprite('#fff0c0'), fx - 2.5, fy - 5, 5, 6);
    }
  }
  // 망루 등롱
  if (open.tower) {
    const tx = w * 0.665;
    const ty = h * 0.56 - 71 * 0.42;
    ctx.globalAlpha = 0.6 + 0.2 * Math.sin(t * 2.4);
    ctx.drawImage(glowSprite('#ffcf7a'), tx - 10, ty - 10, 20, 20);
  }
  // 반딧불: 언덕 위를 느리게 떠돈다
  const fly = glowSprite('#d8ff8a');
  for (let i = 0; i < VA_FIREFLIES; i++) {
    const bx = vaHash(i, 31) * w;
    const by = h * (0.55 + vaHash(i, 32) * 0.4);
    const x = bx + Math.sin(t * (0.3 + vaHash(i, 33) * 0.4) + i) * 18;
    const y = by + Math.sin(t * (0.5 + vaHash(i, 34) * 0.5) + i * 2) * 8;
    const blink = 0.5 + 0.5 * Math.sin(t * (1.6 + vaHash(i, 35) * 2) + i * 3);
    ctx.globalAlpha = 0.25 + 0.65 * blink;
    ctx.drawImage(fly, x - 3, y - 3, 6, 6);
  }
  ctx.restore();
}

// UI가 부른다. 매 프레임 불러도 된다(굽기는 값이 바뀔 때만).
export function drawVillage(ctx, w, h, opts = {}) {
  if (!(w > 0) || !(h > 0)) return;
  const b = opts.buildings || {};
  const open = { training: Boolean(b.training), forge: Boolean(b.forge), tower: Boolean(b.tower) };
  const litN = vaLitHouses(opts.people);
  let px = 1;
  try {
    const m = ctx.getTransform();
    px = clamp(Math.hypot(m.a, m.b) || 1, 1, 3);
  } catch {
    px = 1;
  }
  const key = `${Math.round(w)}x${Math.round(h)}@${px}|${litN}|${open.training ? 1 : 0}${open.forge ? 1 : 0}${open.tower ? 1 : 0}`;
  if (!vaCache || vaCache.key !== key) {
    const baked = vaBake(w, h, px, litN, open);
    vaCache = { key, canvas: baked.canvas, lit: baked.lit };
  }
  const t = typeof opts.t === 'number' ? opts.t : performance.now() / 1000;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(vaCache.canvas, 0, 0, w, h);
  vaLive(ctx, w, h, t, vaCache.lit, open);
  ctx.restore();
}
