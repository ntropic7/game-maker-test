// v0.18 캐릭터별 무기 연출(피오 탄막 · 다올 장판 · 도담 설치). 렌더러가 레이어 순서대로 부른다(threadFx·grazeFx와 같은 방식).
// - 피오(기본 판): 반딧불 유도탄(state.shots의 from 'firefly') = 휘어 나는 연두빛 불빛과 짧은 굽은 꼬리,
//   회전 등불(state.orbiters) = 피오 둘레를 도는 작은 종이 등과 옅은 원 궤적, orbitHit 불티.
// - 다올(experiment 'weaver'): 언 적(enemy.frozenUntil)에 얼음 껍질, freeze 눈송이 폭발,
//   fieldZap = 화면 위 하늘에서 내리치는 번개와 적에서 적으로 튀는 전기. 장판 안 얼음·번개 무늬는 threadFx.drawRing이 그린다.
// - 도담(experiment 'builder'): 주인공 도담(대장장이, 망치 휘두르기), 포탑(받침 + 겨누는 포신)·불씨 지뢰·화염 토템·불 자리,
//   세우기·사라짐·포탑 탄(무쇠 불씨 탄)·지뢰 폭발·불 고리.
// 성능: 사건 연출은 고정 크기 풀(슬롯 재사용)에 담고, 눈송이·얼음 껍질·불꽃·종이 등은 한 번 구운 캔버스를 drawImage로 그린다.
//   색은 고정 문자열 + globalAlpha로 바꿔 프레임마다 문자열·객체를 새로 만들지 않는다. 바쁠 때(busy) 입자 수를 줄인다.
import { BUILDER, DAOL_WEAPONS } from '../core/config.js';
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { glowSprite } from './particles.js';
import { addTrauma, isOnScreen } from './camera.js';
import { sgInfused } from './signatureFx.js';
import { HERO_GRIP } from './heroFigure.js';
import { hopPose } from './gait.js';
import { VX_BOOM_FIT, VX_KILL, vxBand, vxBoomFrames, vxDrawBolt, vxLightning, vxPalette, vxSwoosh } from './vfxArt.js';
import { KIT_ELEMENT_BY_ID } from '../core/kit.js';
import { penBlob, penDot, penFigure, penLimb, penLine, penOnly, penPart } from './pen.js';

const RX_TRAIL_N = 10; // 반딧불 꼬리 표본 수(그릴 때는 길이로 자른다)
const RX_TRAIL_LEN = 34; // 반딧불 꼬리 길이(월드 단위)
const RX_ZAP_DUR = 0.18; // 번개 한 번
const RX_BOOM_DUR = 0.42; // 지뢰 폭발 고리
const RX_PULSE_DUR = 0.45; // 토템 불 고리
const RX_GHOST_DUR = 0.42; // 사라지는 설치물 잔상
const RX_SWING_HIT = 0.07; // 망치가 땅을 때리는 시각(사건 뒤)
const RX_SWING_HOLD = 0.24; // 이 시간 동안 망치를 손에 든다(등에 멘 망치는 빠진다)
const RX_TURRET_SCALE = 1.25; // 포탑 받침 배율(폰 화면에서 기본 무기가 또렷하게)
const RX_TURRET_PIVOT = 17.5; // 포신 굴대 높이(받침 15 × 배율 − 1, 코어 포구 기준 14와 거의 같다)
const RX_MINE_SCALE = 1.2; // 지뢰 알 배율
// 주인공 크기는 sprites.js의 art가 정한다(v0.19 오너: "플레이어 크기가 좀 큰 것 같다" → 그때 키를 v0.29 그림도 그대로 지킨다)
// 언 적 얼음 껍질: 종류별 [몸 가운데 높이(발에서 위로), 폭, 높이](월드 단위)
// v0.19 새 적(아트1 그림 기준 반지름): 빛갉이 12·밤송이 13·썩은 사과 14·애벌레 7·도둑 부엉이 14(날아서 몸이 발 위 10~20)·왕밤송이 36.
// 우두머리(enemy.elite)는 반지름이 ×1.6이라 그릴 때 ×1.6(rxBodyScale).
const RX_ICE_BODY = { // v0.29 새 몸 크기(mobArt)
  moth: [18, 39, 37], biter: [16, 62, 34], lump: [32, 72, 68],
  gnawer: [16, 42, 32], burr: [19, 46, 44], apple: [19, 38, 40], worm: [7, 24, 16], owl: [30, 46, 42], kingBurr: [38, 86, 82],
  spider: [17, 48, 36], spiderling: [7, 22, 16], wisp: [28, 36, 46], boar: [24, 66, 48], queenSpider: [46, 124, 92],
};
function rxBodyScale(e) {
  return e.elite ? 1.6 : 1;
}

// 단계별 값(코어 byLevel과 같은 규칙: 1단계 = 첫 값)
function rxLevelValue(values, level) {
  return values[Math.min(values.length, Math.max(1, level)) - 1];
}
function rxLevel(state, id) {
  return (state.cards && state.cards.owned && state.cards.owned[id]) || 0;
}
// 두 수로 만드는 0~1 고정 난수(번개 꺾임·불꽃 자리를 매 프레임 할당 없이 정한다)
function rxHash(a, b) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
// 등장 배율: 0 → 1.18 → 1
function rxPop(age, dur) {
  if (age >= dur || age < -0.05) return 1; // 음수(수명이 단계와 안 맞는 경우)는 다 자란 것으로 본다
  if (age <= 0) return 0;
  const k = age / dur;
  return k < 0.6 ? easeOutCubic(k / 0.6) * 1.18 : 1.18 - 0.18 * ((k - 0.6) / 0.4);
}
// 망치 각도(쥔 곳 → 망치 머리 방향). 머리 위 뒤쪽에서 앞쪽 땅으로 내려친 뒤 살짝 튀어 오른다.
function rxSwingAngle(t, dir) {
  const k = clamp(t / RX_SWING_HIT, 0, 1);
  let th = lerp(-Math.PI / 2 - 1.05, 0.62, k * k);
  if (t > RX_SWING_HIT) th -= 0.24 * Math.sin(clamp((t - RX_SWING_HIT) / 0.15, 0, 1) * Math.PI);
  return dir < 0 ? Math.PI - th : th;
}

// 사건 연출 풀: 정해진 수의 슬롯을 돌려 쓴다(빈 슬롯이 없으면 가장 많이 진행된 것을 덮는다).
function rxPool(n) {
  const list = [];
  for (let i = 0; i < n; i++) list.push({ on: false, t: 0, dur: 1, x: 0, y: 0, r: 0, a: 0, kind: '', fire: false, points: null, seed: 0, topX: 0 });
  return list;
}
function rxTake(pool) {
  let pick = pool[0];
  for (const item of pool) {
    if (!item.on) return item;
    if (item.t / item.dur > pick.t / pick.dur) pick = item;
  }
  return pick;
}
function rxAge(pool, dt) {
  for (const item of pool) {
    if (!item.on) continue;
    item.t += dt;
    if (item.t >= item.dur) {
      item.on = false;
      item.points = null;
    }
  }
}

// 번개 한 가닥 경로(a → b, n마디 지그재그). fork면 중간에서 곁가지를 하나 낸다. 꺾임은 seed로 고정(깜빡임마다 seed를 바꾼다).
export function rxBolt(c, ax, ay, bx, by, n, amp, seed, fork) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  c.moveTo(ax, ay);
  let forkX = 0;
  let forkY = 0;
  let hasFork = false;
  const at = Math.floor(n * 0.55);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const off = (rxHash(seed, i) - 0.5) * 2 * amp * (0.35 + 0.65 * Math.sin(t * Math.PI));
    const px = ax + dx * t + nx * off;
    const py = ay + dy * t + ny * off;
    c.lineTo(px, py);
    if (fork && i === at) {
      forkX = px;
      forkY = py;
      hasFork = true;
    }
  }
  c.lineTo(bx, by);
  if (!hasFork) return;
  // 곁가지: 진행 방향으로 비스듬히 짧게 세 마디
  const side = rxHash(seed, 99) < 0.5 ? -1 : 1;
  let px = forkX;
  let py = forkY;
  c.moveTo(px, py);
  for (let i = 1; i <= 3; i++) {
    px += (dx / len) * 13 + nx * side * 10 + (rxHash(seed, 50 + i) - 0.5) * 8;
    py += (dy / len) * 13 + ny * side * 10 + (rxHash(seed, 60 + i) - 0.5) * 8;
    c.lineTo(px, py);
  }
}

// ── 한 번 굽는 캔버스(월드 단위로 그리고 px배 해상도로 굽는다) ──
function rxCanvas(w, h, px) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * px);
  canvas.height = Math.ceil(h * px);
  const g = canvas.getContext('2d');
  g.scale(px, px);
  return { canvas, g };
}

// 눈송이(16×16): 여섯 갈래 가지 + 옅은 푸른 후광
let rxSnowCache = null;
export function rxSnowSprite() {
  if (rxSnowCache) return rxSnowCache;
  const { canvas, g } = rxCanvas(16, 16, 3);
  const c = 8;
  const halo = g.createRadialGradient(c, c, 0, c, c, 8);
  halo.addColorStop(0, 'rgba(190,232,255,0.65)');
  halo.addColorStop(1, 'rgba(150,210,255,0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, 16, 16);
  g.strokeStyle = '#f4fcff';
  g.lineCap = 'round';
  g.lineWidth = 1.15;
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    g.moveTo(c, c);
    g.lineTo(c + ca * 6.4, c + sa * 6.4);
    const bx = c + ca * 3.9;
    const by = c + sa * 3.9;
    for (const s of [-1, 1]) {
      g.moveTo(bx, by);
      g.lineTo(bx + Math.cos(a + s * 0.8) * 2.3, by + Math.sin(a + s * 0.8) * 2.3);
    }
  }
  g.stroke();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(c, c, 1.3, 0, TAU);
  g.fill();
  rxSnowCache = canvas;
  return canvas;
}

// 언 적의 얼음 껍질(종류별 크기): 각진 얼음 덩이, 반투명 푸른 채움 + 흰 테 + 면 결 + 반짝 빗금.
// cracked(얼음 장판 3단계: 언 적이 1.5배 아프게 맞는다)는 금이 간 껍질로 "깨지기 쉽다"를 보여 준다.
const rxIceCache = {};
const RX_ICE_SHAPE = [[0, -1], [0.62, -0.8], [1, -0.18], [0.9, 0.52], [0.42, 1], [-0.38, 0.95], [-0.92, 0.46], [-1, -0.24], [-0.58, -0.84]];
function rxIceShell(kind, cracked) {
  const base = RX_ICE_BODY[kind] ? kind : 'moth';
  const key = cracked ? `${base}|c` : base;
  if (rxIceCache[key]) return rxIceCache[key];
  const body = RX_ICE_BODY[base];
  const w = body[1];
  const h = body[2];
  const pad = 7;
  const { canvas, g } = rxCanvas(w + pad * 2, h + pad * 2, 3);
  g.translate(pad + w / 2, pad + h / 2);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const rx = w / 2;
  const ry = h / 2;
  const facet = (points, fill) => {
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x * rx, y * ry) : g.moveTo(x * rx, y * ry)));
    g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
  };
  // v0.29: 옅은 선으로만 그린 투명한 돌멩이 같던 것을 얼음덩이로(두꺼운 테 · 면마다 다른 밝기). 가운데는 비쳐 누가 얼었는지 보인다
  facet(RX_ICE_SHAPE, 'rgba(110,190,246,0.36)');
  facet([RX_ICE_SHAPE[8], RX_ICE_SHAPE[0], RX_ICE_SHAPE[1], [0.3, -0.52], [-0.36, -0.46]], 'rgba(246,253,255,0.72)');
  facet([RX_ICE_SHAPE[7], RX_ICE_SHAPE[8], [-0.36, -0.46], [-0.56, 0.12]], 'rgba(206,238,255,0.5)');
  facet([RX_ICE_SHAPE[2], RX_ICE_SHAPE[3], RX_ICE_SHAPE[4], [0.4, 0.5], [0.58, -0.1]], 'rgba(38,96,176,0.42)');
  facet([RX_ICE_SHAPE[4], RX_ICE_SHAPE[5], RX_ICE_SHAPE[6], [-0.4, 0.56], [0.4, 0.5]], 'rgba(56,122,204,0.4)');
  facet(RX_ICE_SHAPE);
  g.strokeStyle = '#17396e';
  g.lineWidth = 4;
  g.stroke();
  g.strokeStyle = '#8fd8ff';
  g.lineWidth = 1.6;
  g.stroke();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(-0.7 * rx, -0.16 * ry); g.lineTo(-0.44 * rx, -0.56 * ry);
  g.moveTo(-0.68 * rx, 0.16 * ry); g.lineTo(-0.66 * rx, 0.12 * ry);
  g.stroke();
  if (cracked) {
    // 금: 가운데서 갈라져 나가는 지그재그(짙은 푸른 선 + 흰 빛 테)
    g.beginPath();
    g.moveTo(0.1 * rx, -0.95 * ry); g.lineTo(0.02 * rx, -0.45 * ry); g.lineTo(0.24 * rx, -0.12 * ry); g.lineTo(0.06 * rx, 0.3 * ry); g.lineTo(0.3 * rx, 0.7 * ry);
    g.moveTo(0.24 * rx, -0.12 * ry); g.lineTo(0.62 * rx, 0.02 * ry); g.lineTo(0.94 * rx, -0.08 * ry);
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 2.6;
    g.stroke();
    g.strokeStyle = '#23508e';
    g.lineWidth = 1.2;
    g.stroke();
  }
  rxIceCache[key] = { canvas, w: w + pad * 2, h: h + pad * 2, cy: body[0] };
  return rxIceCache[key];
}

// 땅에서 솟은 얼음 결정 한 무더기(14×16, 뿌리 = 아래 가운데)
let rxCrystalCache = null;
export function rxCrystalSprite() {
  if (rxCrystalCache) return rxCrystalCache;
  const { canvas, g } = rxCanvas(14, 16, 4);
  g.translate(7, 13.5);
  g.lineJoin = 'round';
  const shard = (x, h, w, tilt) => {
    g.save();
    g.translate(x, 0);
    g.rotate(tilt);
    g.beginPath();
    g.moveTo(0, -h); g.lineTo(w, -h * 0.4); g.lineTo(w * 0.62, 0.6); g.lineTo(-w * 0.62, 0.6); g.lineTo(-w, -h * 0.4);
    g.closePath();
    g.strokeStyle = '#17396e';
    g.lineWidth = 1.7;
    g.stroke();
    g.fillStyle = '#5ab4f0';
    g.fill();
    g.beginPath();
    g.moveTo(0, -h); g.lineTo(0, 0.6); g.lineTo(-w * 0.62, 0.6); g.lineTo(-w, -h * 0.4);
    g.closePath();
    g.fillStyle = '#d8f4ff';
    g.fill();
    g.restore();
  };
  shard(-3.6, 6.4, 1.9, -0.38);
  shard(3.4, 7.2, 2, 0.32);
  shard(0, 11, 2.5, 0);
  rxCrystalCache = canvas;
  return canvas;
}

// 불꽃 혀(16×24): 바깥 주황 → 노랑 → 흰 심. 아래 가운데(높이의 92%)가 뿌리.
let rxFlameCache = null;
// gold = v0.22 빛을 머금은 불꽃(미리 구운 금빛 변형: 같은 모양, 바깥 금·안쪽 흰 금). 머금는 동안 색만 바꿔 그린다
let rxGoldFlameCache = null;
let rxBlueFlameCache = null;
export function rxFlameSprite(gold = false) {
  if (gold === 'blue') {
    if (!rxBlueFlameCache) rxBlueFlameCache = rxBakeFlame(['#152c64', '#2f6fdc', '#58aeff', '#bfeaff', '#ffffff']);
    return rxBlueFlameCache;
  }
  if (gold) {
    if (!rxGoldFlameCache) rxGoldFlameCache = rxBakeFlame(['#8a4c0c', '#f09a14', '#ffc62e', '#ffee8c', '#fffdf0']);
    return rxGoldFlameCache;
  }
  if (!rxFlameCache) rxFlameCache = rxBakeFlame(['#7a2210', '#ec4f1e', '#ff8f2c', '#ffd258', '#fffbe0']);
  return rxFlameCache;
}
// 불꽃 한 송이(16×24, 뿌리 = 아래 가운데): 끝이 휜 큰 혀 + 곁불 둘. v0.29: 번진 물방울 세 겹 대신 테와 네 톤으로 또렷하게
function rxBakeFlame([edge, deep, mid, light, core]) {
  const { canvas, g } = rxCanvas(16, 24, 5);
  g.lineJoin = 'round';
  const tongue = (w, top, foot, lean) => {
    g.moveTo(8 + lean, top);
    g.bezierCurveTo(8 + lean * 0.2 + w * 0.2, top + (foot - top) * 0.3, 8 + w * 1.1, top + (foot - top) * 0.42, 8 + w, top + (foot - top) * 0.72);
    g.quadraticCurveTo(8 + w * 0.8, foot, 8, foot);
    g.quadraticCurveTo(8 - w * 0.8, foot, 8 - w, top + (foot - top) * 0.72);
    g.bezierCurveTo(8 - w * 1.05, top + (foot - top) * 0.46, 8 - w * 0.1 + lean * 0.4, top + (foot - top) * 0.34, 8 + lean, top);
  };
  const side = (dir, top) => {
    g.moveTo(8 + dir * 6.2, top);
    g.quadraticCurveTo(8 + dir * 7.4, 17, 8 + dir * 5, 20.6);
    g.lineTo(8 + dir * 1.6, 19.4);
    g.quadraticCurveTo(8 + dir * 4.6, 16.4, 8 + dir * 6.2, top);
  };
  g.beginPath();
  tongue(5.2, 1.6, 22, 1.5);
  side(1, 11.6);
  side(-1, 9.4);
  g.strokeStyle = edge;
  g.lineWidth = 1.9;
  g.stroke();
  g.fillStyle = deep;
  g.fill();
  for (const [w, top, foot, lean, color] of [[4.3, 5.2, 21.4, 1.1, mid], [3, 10, 20.8, 0.7, light], [1.7, 14, 20, 0.3, core]]) {
    g.beginPath();
    tongue(w, top, foot, lean);
    g.fillStyle = color;
    g.fill();
  }
  return canvas;
}

// 불꽃은 테와 톤이 있는 그림이라, 빛 더하기 층 안에서 불려도 보통 합성으로 그린다
export function rxPutFlame(ctx, image, x, y, w, h) {
  const mode = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(image, x, y, w, h);
  ctx.globalCompositeOperation = mode;
}

// 회전 등불(14×18): 손잡이 고리와 뚜껑이 달린 작은 등. 가운데가 기준점.
let rxLanternCache = null;
export function rxLanternSprite() {
  if (rxLanternCache) return rxLanternCache;
  const { canvas, g } = rxCanvas(14, 18, 5);
  g.translate(7, 9.4);
  penFigure(g, () => {
    penLimb(g, '#ffcf5a', 1, p => p.arc(0, -6.2, 1.9, Math.PI, TAU), { inner: 0 });
    penBlob(g, '#ffb53a', 0, 0.6, 4.7, 5, 0, { shade: '#dd6f1e', light: '#fff3b4', sx: 1.4, sy: 1.6, lx: 0.9, ly: 1, line: 0 });
    penOnly(() => { penDot(g, '#fff8d4', -0.4, 1, 2.1, 2.9); penLine(g, 'rgba(120,48,16,0.55)', 0.6, p => { p.ellipse(0, 0.6, 2.4, 4.9, 0, 0, TAU); }); });
    penPart(g, '#7a4a2a', p => p.roundRect(-3.2, -5.6, 6.4, 2, 0.8), { light: '#c98a4e', line: 0 });
    penPart(g, '#7a4a2a', p => p.roundRect(-2.6, 4.8, 5.2, 1.7, 0.7), { light: '#c98a4e', line: 0 });
  }, 1);
  rxLanternCache = canvas;
  return canvas;
}

// 반딧불(30×24, 오른쪽이 머리): 빛나는 꽁무니 · 어두운 등딱지 · 날개 둘(up = 날갯짓)
const rxFlyCache = new Map();
function rxFlySprite(color, up) {
  const key = `${color}${up}`;
  let hit = rxFlyCache.get(key);
  if (hit) return hit;
  const { canvas, g } = rxCanvas(30, 24, 4);
  const P = vxPalette(color);
  g.translate(15, 12);
  const wing = (rot, len) => { g.save(); g.translate(2.4, -3); g.rotate(rot); penBlob(g, '#dff2ff', 0, -len * 0.62, len * 0.36, len * 0.7, 0, { shade: '#9cc0e0', line: 0 }); g.restore(); };
  penFigure(g, () => {
    wing(up ? 0.35 : 0.9, 6.4);
    // 등불 배
    penBlob(g, P[2], -3.4, 0.8, 7, 5.8, 0.06, { shade: P[1], light: P[3], sx: 2, sy: 2.2, lx: 1.4, ly: 1.5, line: 0 });
    penBlob(g, '#5a4080', 4.6, 0.2, 3.6, 3.5, 0, { shade: '#382352', light: '#8f70b4', sx: 1, sy: 1.1, line: 0 });
    wing(up ? -0.75 : -0.15, 6);
    penOnly(() => {
      penDot(g, P[4], -4.6, -0.4, 2.7, 2.1);
      penDot(g, '#fff6d0', 6, -0.4, 1.15, 1.4);
      penDot(g, '#1a1026', 6.4, -0.2, 0.6, 0.8);
    });
  }, 1.5);
  rxFlyCache.set(key, canvas);
  return canvas;
}

// 날아가는 쪽(angle)을 보는 반딧불 한 마리. 판 안과 무기 카드(kitArt.js)가 같이 쓴다
export function rxFly(g, x, y, size, color, clock, angle) {
  const left = Math.cos(angle) < 0;
  g.save();
  g.translate(x, y);
  g.rotate(angle + (left ? Math.PI : 0));
  if (left) g.scale(-1, 1);
  g.drawImage(rxFlySprite(color, Math.sin(clock * 40 + x) > 0 ? 1 : 0), -size, -size * 0.8, size * 2, size * 1.6);
  g.restore();
}

// v0.19 도깨비 반딧불(반딧불 진화): 푸른 도깨비불 한 점(24×14). 오른쪽이 머리(날아가는 쪽), 왼쪽으로 꼬리가 흩날린다. 머리에 작은 두 눈.
let rxWispCache = null;
let rxGoldWispCache = null;
export function rxWispSprite(gold = false) {
  if (gold) {
    if (!rxGoldWispCache) rxGoldWispCache = rxBakeWisp(['rgba(255,226,120,0.6)', 'rgba(255,180,40,0)'], ['rgba(255,170,30,0.85)', 'rgba(255,224,90,0.95)', 'rgba(255,252,226,1)'], '#5a3a08');
    return rxGoldWispCache;
  }
  if (!rxWispCache) rxWispCache = rxBakeWisp(['rgba(120,240,255,0.6)', 'rgba(60,150,255,0)'], ['rgba(70,150,255,0.85)', 'rgba(110,235,255,0.95)', 'rgba(236,255,255,1)'], '#123a5a');
  return rxWispCache;
}
function rxBakeWisp(haloStops, tongues, eye) {
  const { canvas, g } = rxCanvas(24, 14, 4);
  g.translate(17, 7);
  const halo = g.createRadialGradient(0, 0, 0, 0, 0, 7);
  halo.addColorStop(0, haloStops[0]);
  halo.addColorStop(1, haloStops[1]);
  g.fillStyle = halo;
  g.fillRect(-17, -7, 24, 14);
  const tongue = (head, tail, wide, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(head, 0);
    g.bezierCurveTo(head, -wide * 1.1, -wide * 0.6, -wide * 1.05, tail, -wide * 0.35);
    g.quadraticCurveTo(tail + 3, 0, tail, wide * 0.35);
    g.bezierCurveTo(-wide * 0.6, wide * 1.05, head, wide * 1.1, head, 0);
    g.fill();
  };
  tongue(5.2, -16, 4.6, tongues[0]);
  tongue(4.4, -11, 3.4, tongues[1]);
  tongue(3.4, -5, 2.2, tongues[2]);
  g.fillStyle = eye;
  g.beginPath();
  g.ellipse(1.6, -1.2, 0.7, 0.95, 0, 0, TAU);
  g.ellipse(1.6, 1.2, 0.7, 0.95, 0, 0, TAU);
  g.fill();
  return canvas;
}

// v0.19 불새 포탑 탄(포탑 진화): 불새 한 마리(26×18). 오른쪽이 부리, 뒤로 젖힌 불꽃 날개 두 장과 갈라진 꼬리. frame 0/1 = 날개 올림/내림.
const rxBirdCache = [null, null];
export function rxFirebirdSprite(frame) {
  if (rxBirdCache[frame]) return rxBirdCache[frame];
  const { canvas, g } = rxCanvas(26, 18, 4);
  g.translate(17, 9);
  const up = frame === 0 ? 1 : -0.35;
  const halo = g.createRadialGradient(-2, 0, 0, -2, 0, 10);
  halo.addColorStop(0, 'rgba(255,170,70,0.55)');
  halo.addColorStop(1, 'rgba(255,80,20,0)');
  g.fillStyle = halo;
  g.fillRect(-17, -9, 26, 18);
  // 갈라진 꼬리
  g.fillStyle = 'rgba(255,80,30,0.9)';
  g.beginPath();
  g.moveTo(-5, 0); g.quadraticCurveTo(-11, -1.5, -16, -4.5); g.quadraticCurveTo(-12, -0.5, -15, 1.5); g.quadraticCurveTo(-11, 1.5, -16.5, 5); g.quadraticCurveTo(-10, 2.5, -5, 1.4);
  g.closePath();
  g.fill();
  // 날개(위·아래 한 쌍): 몸 가운데에서 뒤로 젖힌 불꽃 잎
  for (let side = -1; side <= 1; side += 2) {
    const lift = side < 0 ? up : -up;
    g.fillStyle = 'rgba(255,110,40,0.92)';
    g.beginPath();
    g.moveTo(1, side * 1);
    g.quadraticCurveTo(-3, side * (3 + 4.2 * Math.abs(lift)), -10, side * (2.5 + 5.6 * Math.abs(lift)));
    g.quadraticCurveTo(-5, side * 2.4, -3.2, side * 0.6);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(255,214,110,0.95)';
    g.beginPath();
    g.moveTo(0, side * 0.8);
    g.quadraticCurveTo(-3, side * (2.2 + 2.4 * Math.abs(lift)), -7.4, side * (2 + 3.4 * Math.abs(lift)));
    g.quadraticCurveTo(-3.6, side * 1.6, -2.4, side * 0.4);
    g.closePath();
    g.fill();
  }
  // 몸(물방울) + 흰 심 + 부리
  g.fillStyle = '#ff8a3a';
  g.beginPath();
  g.ellipse(-0.5, 0, 5.4, 2.6, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#ffe9a8';
  g.beginPath();
  g.ellipse(0.8, -0.2, 3.4, 1.4, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#fff8e0';
  g.beginPath();
  g.moveTo(4.6, -1); g.lineTo(8.4, 0.2); g.lineTo(4.6, 1.2);
  g.closePath();
  g.fill();
  g.fillStyle = '#3a1408';
  g.beginPath();
  g.arc(2.8, -0.8, 0.55, 0, TAU);
  g.fill();
  rxBirdCache[frame] = canvas;
  return canvas;
}

// v0.19 봉화대(화염 토템 진화): 돌을 쌓은 받침 + 나무 기둥 틀 + 꼭대기 큰 쇠 화로(30×66, 발밑 기준점 62). 불꽃은 조명 위에서 크게 덧그린다.
const RX_BEACON_W = 34;
const RX_BEACON_H = 66;
const RX_BEACON_FOOT = 62;
const RX_BEACON_TOP = 53; // 발밑에서 화로 숯까지
let rxBeaconCache = null;
export function rxBeaconSprite() {
  if (rxBeaconCache) return rxBeaconCache;
  const { canvas, g } = rxCanvas(RX_BEACON_W, RX_BEACON_H, 4);
  g.translate(RX_BEACON_W / 2, RX_BEACON_FOOT);
  const ink = (fill, path, line = 1.1) => {
    g.beginPath();
    path();
    g.fillStyle = fill;
    g.fill();
    g.lineWidth = line;
    g.strokeStyle = '#140f1f';
    g.lineJoin = 'round';
    g.stroke();
  };
  g.fillStyle = 'rgba(3,6,12,0.48)';
  g.beginPath();
  g.ellipse(0, 0, 14, 4.4, 0, 0, TAU);
  g.fill();
  // 아래 돌 받침(넓게)과 위 돌 받침(좁게): 돌 이음매
  ink('#6e686c', () => g.roundRect(-13, -12, 26, 12.4, 2.4), 1.2);
  ink('#7e787c', () => g.roundRect(-10, -22, 20, 10.6, 2), 1.1);
  g.strokeStyle = 'rgba(30,24,30,0.55)';
  g.lineWidth = 0.7;
  g.beginPath();
  g.moveTo(-12.6, -6); g.lineTo(12.6, -6);
  g.moveTo(-6, -12); g.lineTo(-6, -6); g.moveTo(5, -12); g.lineTo(5, -6); g.moveTo(-1, -6); g.lineTo(-1, 0);
  g.moveTo(-9.6, -17); g.lineTo(9.6, -17);
  g.moveTo(-2, -22); g.lineTo(-2, -17); g.moveTo(4, -17); g.lineTo(4, -11.6);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.fillRect(-12, -11.4, 9, 1.2);
  // 나무 기둥 틀(가운데 기둥 + 비스듬한 버팀대 둘)
  ink('#8a5a34', () => g.roundRect(-3.6, -48, 7.2, 27, 1.6), 1.1);
  ink('#7a4e2c', () => { g.moveTo(-9, -22); g.lineTo(-3.4, -42); g.lineTo(-1.4, -41); g.lineTo(-6.6, -22); g.closePath(); }, 0.9);
  ink('#7a4e2c', () => { g.moveTo(9, -22); g.lineTo(3.4, -42); g.lineTo(1.4, -41); g.lineTo(6.6, -22); g.closePath(); }, 0.9);
  g.fillStyle = '#5a3418';
  g.fillRect(-3.4, -36, 6.8, 1.4);
  g.fillRect(-3.4, -29, 6.8, 1.2);
  // 불빛이 새는 새긴 얼굴(토템의 얼굴을 물려받았다)
  g.fillStyle = '#2a1608';
  g.beginPath();
  g.ellipse(-1.6, -32.6, 1.2, 0.9, 0, 0, TAU);
  g.ellipse(1.6, -32.6, 1.2, 0.9, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#ffb45a';
  g.beginPath();
  g.ellipse(-1.6, -32.6, 0.6, 0.45, 0, 0, TAU);
  g.ellipse(1.6, -32.6, 0.6, 0.45, 0, 0, TAU);
  g.fill();
  // 큰 쇠 화로(테두리 리벳) + 숯
  ink('#4a4656', () => { g.moveTo(-12.6, -RX_BEACON_TOP); g.lineTo(12.6, -RX_BEACON_TOP); g.lineTo(8, -46.6); g.lineTo(-8, -46.6); g.closePath(); }, 1.2);
  g.fillStyle = '#a8acb8';
  for (const x of [-8, -2.6, 2.6, 8]) {
    g.beginPath();
    g.arc(x, -50.2, 0.7, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#ff6a2a';
  g.beginPath();
  g.ellipse(0, -RX_BEACON_TOP, 11, 2.4, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#ffd27a';
  g.beginPath();
  g.ellipse(0, -RX_BEACON_TOP - 0.3, 6.4, 1.3, 0, 0, TAU);
  g.fill();
  rxBeaconCache = canvas;
  return canvas;
}

// v0.19 단계별 모습 값(1~3단계). v0.21 무기 5단계: 4·5단계도 눈에 보이게 커진다(코어 수치: 반딧불 5·6마리, 등불 5개·5단계 큰 등불,
// 지뢰 4단계 더 크게·5단계 큰 불, 토템 4·5단계 더 넓게). 그림 배율은 코어 닿는 범위가 커지는 만큼만 키운다.
const RX_FLY_BODY = [10, 11.5, 13, 14, 15.5]; // 반딧불 몸 빛 크기
const RX_FLY_TRAIL = [1, 1.25, 1.5, 1.6, 1.75]; // 꼬리 길이 배율
const RX_ORB_SCALE = [1, 1.16, 1.32, 1.36, 1.7]; // 회전 등불 크기(5단계 닿는 반지름 13 → 18)
const RX_MINE_LEVEL = [1, 1.25, 1.25, 1.35, 1.5]; // 지뢰 알 배율(RX_MINE_SCALE에 곱한다)
const RX_TOTEM_SCALE = [1, 1.16, 1.16, 1.24, 1.32];
function rxEvolved(state, id) {
  const evolved = state.cards && state.cards.evolved;
  return Boolean(evolved && evolved[id]);
}
// 주인공 몸짓(피오·다올·도담 하나뿐): 걷는 쪽으로 기울기, 딛는 순간 눌림·뜨는 순간 늘어남, 서 있을 때 숨쉬기
const rxPose = { lean: 0, side: 1, turn: 0, foot: -1, stop: 1, on: false };

// 무기와 합친 속성의 색(없으면 null)
export function rxFusedColor(state, id) {
  const pair = state.draft && state.draft.fused && state.draft.fused[id];
  return pair ? KIT_ELEMENT_BY_ID[pair.el].color : null;
}

export function createRosterFx({ ctx, camera, particles, sprites }) {
  let clock = 0;
  let busy = 0;
  const trails = new WeakMap(); // 반딧불 탄 → 꼬리 표본(탄이 사라지면 함께 사라진다)
  const aims = new Map(); // 포탑 id → 마지막으로 겨눈 방향(사라짐 잔상용)
  const booms = rxPool(10); // 지뢰 폭발 고리
  const pulses = rxPool(10); // 토템 불 고리
  const zaps = rxPool(16); // 번개
  const ghosts = rxPool(8); // 사라지는 포탑·토템
  const swing = { on: false, t: 0, dir: 1, hits: 0 }; // 도담 망치 휘두르기(주인공 하나)
  const killCauses = new Set(['mine', 'totem', 'zap', 'fire']); // 한꺼번에 여럿 쓰러뜨리는 무기(렌더러가 처치 연출 수를 제한한다)
  // v0.19 설치물 등장·고쳐 세움 시각(id → {born, rep, seen}). 불새 포탑·봉화대처럼 수명이 바뀌어도 톡 솟는 연출이 맞게 처음 본 시각을 쓴다.
  const builtAt = new Map();
  const fireBorn = new WeakMap(); // 불 자리 → 처음 본 렌더 시각(타오르기 시작)
  let scanStamp = 0;
  let popsThisFrame = 0; // 처치 팡: 한 프레임 상한(큰 폭발에 하얗게 날지 않게)

  function reset() {
    for (const pool of [booms, pulses, zaps, ghosts]) for (const item of pool) { item.on = false; item.points = null; }
    aims.clear();
    swing.on = false;
    builtAt.clear();
    Object.assign(rxPose, { lean: 0, side: 1, turn: 0, foot: -1, stop: 1, on: false });
  }

  // 판 시작 미리 굽기: 캐릭터에 맞는 스프라이트·캔버스만 대기열에 넣는다.
  function prewarm(state) {
    if (state.experiment === 'builder') {
      sprites.prewarm('turretBase');
      sprites.prewarm('totem');
      sprites.prewarm('mineEgg', 0, { variant: 0 });
      sprites.prewarm('mineEgg', 0, { variant: 1 });
      sprites.prewarm('cannon', 0, { variant: 0 });
      sprites.prewarm('cannon', 0, { variant: 1 });
      sprites.prewarm('smithHammer');
      sprites.prewarm(() => {
        rxFlameSprite();
        rxBeaconSprite();
        rxFirebirdSprite(0);
        rxFirebirdSprite(1);
        glowSprite('#ff6a2a', 128);
        glowSprite('#ffd27a', 128);
        for (const color of ['#ff7a30', '#ffc46a', '#ff9a3a', '#ff5a3a', '#fff0c0', '#ffb45a', '#ffe0a0']) glowSprite(color);
      });
    } else if (state.experiment === 'weaver') {
      sprites.prewarm(() => {
        rxSnowSprite();
        rxCrystalSprite();
        for (const cracked of [false, true]) for (const kind of Object.keys(RX_ICE_BODY)) rxIceShell(kind, cracked);
        for (const color of ['#e8f4ff', '#bfe0ff', '#cfeeff', '#dff4ff', '#9fdcff']) glowSprite(color);
      });
    } else {
      sprites.prewarm(() => {
        rxLanternSprite();
        rxWispSprite();
        rxFlameSprite();
        for (const color of ['#c8ff5a', '#f6ffd8', '#ffc860', '#fff4c8', '#ff7a30', '#e2ff6a', '#9cf04a', '#5ff0ff', '#ff9a3a']) glowSprite(color);
      });
    }
  }

  // ── 사건 → 연출 ──
  function handle(event, state) {
    const p = particles;
    const q = 1 - busy * 0.45; // 바쁠 때 입자 줄이기
    switch (event.type) {
      case 'enemyKilled':
        // v0.19 처치 팡(정지 프레임 대신 손맛): 흰 원판이 줄며 고리가 퍼진다. 처치 연출은 렌더러가 이어서 그리므로 넘긴다.
        onKillPop(event);
        return false;
      case 'fireflies':
        // 반딧불을 풀어 놓는 순간: 피오 등불에서 연두 불티가 톡 튄다(도깨비 반딧불은 푸른 불티)
        p.burst(event.x + 10, event.y - 10, Math.max(2, Math.round(4 * q)), { kind: 'spark', color: rxEvolved(state, 'firefly') ? '#a8f4ff' : '#d8ff8a', speed: 120, life: 0.3, size: 1.8 });
        return true;
      case 'orbitHit': {
        const halo = rxEvolved(state, 'orbit');
        p.burst(event.x, event.y - 14, Math.max(2, Math.round((halo ? 7 : 5) * q)), { kind: 'spark', color: halo ? '#ff9a3a' : '#ffd27a', speed: 190, life: 0.25, size: 2 });
        p.spawn({ kind: 'glow', x: event.x, y: event.y - 14, size: halo ? 20 : 15, life: 0.14, color: halo ? '#ffc46a' : '#ffe8a8' });
        return true;
      }
      case 'shotHit':
        if (event.from === 'firefly') {
          const wisp = rxEvolved(state, 'firefly');
          p.burst(event.x, event.y, 4, { kind: 'spark', color: wisp ? '#bff8ff' : '#d8ff8a', speed: 160, life: 0.22, size: 2 });
          p.spawn({ kind: 'glow', x: event.x, y: event.y, size: 13, life: 0.12, color: wisp ? '#5ff0ff' : '#c8ff5a' });
          return true;
        }
        if (event.from === 'turret' || event.from === 'phoenix') {
          const bird = event.from === 'phoenix';
          p.burst(event.x, event.y, bird ? 5 : 3, { kind: 'spark', color: bird ? '#ffc46a' : '#ff9a4a', speed: 180, life: 0.2, size: 2.2 });
          if (bird) p.spawn({ kind: 'glow', x: event.x, y: event.y, size: 14, life: 0.12, color: '#ff7a30' });
          else if (busy < 0.6) p.burst(event.x, event.y, 2, { kind: 'shard', color: '#3a3440', speed: 120, life: 0.4, size: 1.8, gravity: 320, spin: 9, additive: false });
          return true;
        }
        return false;
      case 'freeze':
        onFreeze(event, state);
        return true;
      case 'fieldZap':
        onZap(event, state);
        return true;
      case 'buildPlaced':
        // 망치 내려치기·먼지는 여기서, "뚝딱!" 글자는 arsenalFx가 이어 받는다(그래서 넘긴다)
        onPlaced(event, state);
        return false;
      case 'buildRepair':
        onRepair(event, state);
        return false;
      case 'buildGone':
        onGone(event, state);
        return true;
      case 'turretShot': {
        // 포구 섬광(그려진 포신 끝: 굴대 RX_TURRET_PIVOT, 포신 길이 19) + 겨눈 방향으로 튀는 불티. 불새 포탑은 더 크고 붉다.
        const ca = Math.cos(event.aim);
        const sa = Math.sin(event.aim);
        const bird = event.evolved != null ? Boolean(event.evolved) : rxEvolved(state, 'turret');
        const reach = 19 * turretScale(state) / RX_TURRET_SCALE;
        const mx = event.x + ca * reach;
        const my = event.y + 14 - RX_TURRET_PIVOT * turretScale(state) / RX_TURRET_SCALE + sa * reach;
        p.spawn({ kind: 'glow', x: mx, y: my, size: bird ? 22 : 14, life: bird ? 0.14 : 0.09, color: bird ? '#ff9a3a' : '#ffc46a' });
        if (busy < 0.6) p.burst(mx, my, bird ? 4 : 2, { kind: 'spark', color: bird ? '#ffd27a' : '#ffb45a', speed: 230, life: 0.16, size: 1.8, angle: event.aim, spread: 0.6 });
        return true;
      }
      case 'mineBoom': {
        const chain = event.evolved != null ? Boolean(event.evolved) : rxEvolved(state, 'mine');
        // 이웃 지뢰 불씨 줄을 타고 옮겨 붙어 터진 것(event.chain)은 흰 불꽃이 한 번 더 튄다
        if (event.chain) p.burst(event.x, event.y - 10, Math.round(8 * q), { kind: 'spark', color: '#fff6d8', speed: 260, life: 0.25, size: 2 });
        const b = rxTake(booms);
        b.on = true;
        b.t = 0;
        b.dur = RX_BOOM_DUR;
        b.x = event.x;
        b.y = event.y;
        b.r = event.r || BUILDER.mine.radius[0];
        b.fire = Boolean(event.fire) || chain;
        b.kind = chain ? 'chain' : '';
        p.burst(event.x, event.y - 8, Math.round((chain ? 20 : 16) * q), { kind: 'spark', color: chain ? '#ffd27a' : '#ffb45a', speed: 340, life: 0.4, size: 2.4 });
        p.burst(event.x, event.y - 6, Math.round(7 * q), { kind: 'shard', color: '#4a2e26', speed: 230, life: 0.7, size: 2.8, gravity: 420, spin: 10, additive: false });
        p.burst(event.x, event.y - 6, 4, { kind: 'smoke', color: 'rgba(60,44,40,0.5)', speed: 80, life: 0.8, size: 9, endSize: 20, additive: false, gravity: -30 });
        p.spawn({ kind: 'glow', x: event.x, y: event.y - 10, size: b.r * 0.75, life: 0.16, color: '#fff0c0' });
        if (b.fire) p.burst(event.x, event.y - 6, Math.round(8 * q), { kind: 'glow', color: '#ff8a3d', speed: 60, life: 0.7, size: 5, gravity: -90 });
        // 연쇄로 여러 개가 한꺼번에 터지면 흔들림은 한 번 몫만(상한)
        addTrauma(camera, Math.min(chain ? 0.12 : 0.22, (chain ? 0.05 : 0.08) + (event.kills || 0) * 0.02));
        return true;
      }
      case 'totemPulse': {
        const beacon = event.evolved != null ? Boolean(event.evolved) : rxEvolved(state, 'totem');
        const pu = rxTake(pulses);
        pu.on = true;
        pu.t = 0;
        pu.dur = beacon ? RX_PULSE_DUR * 1.2 : RX_PULSE_DUR;
        pu.x = event.x;
        pu.y = event.y;
        pu.r = event.r || BUILDER.totem.radius[0];
        pu.seed = Math.random() * TAU;
        pu.kind = beacon ? 'beacon' : '';
        const topY = event.y - (beacon ? RX_BEACON_TOP : 38);
        p.burst(event.x, topY, Math.max(2, Math.round((beacon ? 9 : 5) * q)), { kind: 'spark', color: '#ffc46a', speed: beacon ? 200 : 130, life: 0.35, size: 2, gravity: -80 });
        return true;
      }
      case 'hammer':
        onHammer(event, state);
        return true;
      default:
        return false;
    }
  }

  // 처치: 몹 몸 색으로 펑 터지고 조각이 튄다(vfxArt VX_KILL). 한 프레임에 8개까지, 바쁘면 절반.
  function onKillPop(event) {
    if (event.cause === 'dissolve') return;
    if (popsThisFrame >= (busy > 0.5 ? 5 : 9)) return;
    popsThisFrame++;
    const look = VX_KILL[event.kind];
    if (!look) return;
    const s = event.elite ? 1.6 : 1;
    const y = event.y - look[0] * s;
    const big = look[1] * s;
    if (big > 70) {
      // 막 보스: 몸 곳곳이 차례로 터진다(한 장을 크게 늘리면 납작한 종이 별이 된다)
      const frames = vxBoomFrames(look[2]);
      for (let i = 0; i < 9; i++) {
        const last = i === 8;
        const far = last ? 0 : big * (0.3 + (i % 3) * 0.16);
        particles.spawn({ kind: 'anim', frames, x: event.x + Math.cos(i * 2.4) * far, y: y + Math.sin(i * 2.4) * far * 0.8, size: (last ? big * 0.68 : big * (0.3 + (i % 3) * 0.07)) * VX_BOOM_FIT, life: last ? 0.62 : 0.46, delay: i * 0.075 });
      }
    } else particles.spawn({ kind: 'anim', frames: vxBoomFrames(look[2]), x: event.x, y, size: look[1] * s * VX_BOOM_FIT, life: 0.3 + look[1] * 0.002, rotation: Math.floor(Math.random() * 4) * 1.57 });
    const chips = busy > 0.5 ? 2 : look[1] > 30 ? 5 : 3;
    look[3].forEach((color, i) => particles.burst(event.x, y, i ? Math.ceil(chips / 2) : chips, { kind: 'shard', color, speed: 130 + look[1] * 3, life: 0.6, size: 1.6 + look[1] * 0.045 * s, gravity: 380, spin: 9, drag: 1.4, additive: false }));
  }

  function onFreeze(event, state) {
    const p = particles;
    const snow = rxSnowSprite();
    const level = rxLevel(state, 'iceField') || 1;
    const storm = rxEvolved(state, 'iceField');
    // 단계가 오를수록 눈송이가 많고 고리가 크다(눈보라는 더 크게)
    const n = Math.round(Math.min(storm ? 36 : 26 + level * 2, 8 + (event.count || 1) * 2 + level * 2) * (1 - busy * 0.4));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const sp = 60 + Math.random() * 170;
      p.spawn({ kind: 'image', image: snow, x: event.x + Math.cos(a) * 10, y: event.y - 10 + Math.sin(a) * 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, size: 3.5 + Math.random() * 3, endSize: 1, life: 0.6 + Math.random() * 0.4, drag: 2.6, gravity: 30 });
    }
    p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 12, endSize: storm ? 160 : 100 + level * 7, life: 0.44, color: storm ? '#bfeaff' : '#8fd0ff', width: storm ? 13 : 10 });
    p.spawn({ kind: 'glow', x: event.x, y: event.y - 8, size: 46, life: 0.22, color: '#9fdcff', alpha: 0.6 });
    // 막 언 적마다 서리 반짝임(최대 24마리)
    const dur = rxLevelValue(DAOL_WEAPONS.iceField.freeze, rxLevel(state, 'iceField') || 1);
    let m = 0;
    for (const e of state.enemies) {
      if (m >= 24) break;
      if (!(e.frozenUntil > state.t) || e.frozenUntil - state.t < dur - 0.12) continue;
      m++;
      const body = RX_ICE_BODY[e.kind] || RX_ICE_BODY.moth;
      const bs = rxBodyScale(e);
      p.spawn({ kind: 'image', image: snow, x: e.x + 6 * bs, y: e.y - (body[0] + 6) * bs, vx: 10, vy: -26, size: 5.5 * bs, endSize: 1.5, life: 0.55, drag: 2 });
      p.spawn({ kind: 'glow', x: e.x, y: e.y - body[0] * bs, size: body[1] * 0.42 * bs, life: 0.16, color: '#9fdcff', alpha: 0.7 });
    }
    addTrauma(camera, 0.08);
  }

  function onZap(event, state) {
    const pts = event.points;
    if (!pts || !pts.length) return;
    const z = rxTake(zaps);
    z.on = true;
    z.t = 0;
    z.dur = RX_ZAP_DUR;
    z.points = pts;
    // 번개 장판 단계(굵기·빛)와 천둥 장판 진화(금빛·보랏빛 벼락)
    z.r = rxLevel(state, 'zapField') || 1;
    z.fire = rxEvolved(state, 'zapField');
    z.seed = Math.floor(Math.random() * 997);
    z.topX = pts[0].x + (Math.random() - 0.5) * 90;
    // 맞은 자리마다 짧은 별 하나와 불티 몇: 번진 빛과 고리를 줄기마다 띄우면 장판이 하얗게 묻힌다
    const p = particles;
    const tint = z.fire ? 'gold' : '#9a8cff';
    p.hit(pts[0].x, pts[0].y - 14, 19, tint);
    p.burst(pts[0].x, pts[0].y - 14, busy > 0.5 ? 3 : 5, { kind: 'spark', color: z.fire ? '#ffe27a' : '#cfc8ff', speed: 240, life: 0.22, size: 2 });
    for (let i = 1; i < pts.length; i++) p.hit(pts[i].x, pts[i].y - 14, 12, tint);
  }

  function onPlaced(event, state) {
    const p = particles;
    const x = event.x;
    const y = event.y;
    if (event.kind !== 'mine') {
      // 「멈추면 뚝딱」: 치켜든 망치를 내려친다(휘두르기 그림을 그대로 쓴다). 설치물 자리에 쾅.
      const pl = state.player;
      swing.on = true;
      swing.t = 0;
      swing.dir = pl.facing < 0 ? -1 : 1;
      swing.hits = 0;
      // 고리는 설치 하나에 하나: 허수아비와 판의 첫 설치는 arsenalFx가 더 큰 고리를 띄운다
      if (event.kind !== 'scarecrow' && !event.first) p.spawn({ kind: 'ring', x, y: y - 1, size: 8, endSize: 42, life: 0.34, color: event.kind === 'totem' ? '#ff9a4a' : '#ffe2a8', width: 4, delay: RX_SWING_HIT });
      p.burst(x, y - 6, 10, { kind: 'spark', color: '#ffd27a', speed: 230, life: 0.34, size: 2.2, gravity: 380, delay: RX_SWING_HIT });
      p.burst(x, y - 4, 6, { kind: 'shard', color: '#9a6a3e', speed: 160, life: 0.5, size: 2.2, gravity: 420, spin: 10, additive: false, delay: RX_SWING_HIT });
      p.burst(x, y - 2, 4, { kind: 'smoke', color: 'rgba(90,76,70,0.4)', speed: 50, life: 0.5, size: 5, endSize: 11, additive: false, delay: RX_SWING_HIT });
      addTrauma(camera, 0.06);
    }
    if (event.kind === 'turret') {
      p.spawn({ kind: 'glow', x, y: y - 10, size: 26, life: 0.22, color: '#ffe0a0', delay: RX_SWING_HIT });
    } else if (event.kind === 'mine') {
      p.burst(x, y - 4, 3, { kind: 'spark', color: '#ff9a4a', speed: 90, life: 0.25, size: 1.8 });
    } else if (event.kind === 'totem') {
      // 불이 붙는다: 불씨가 솟는다
      const top = totemBeacon(state, findTotem(state, event.id)) ? RX_BEACON_TOP : 34;
      p.burst(x, y - top, 10, { kind: 'glow', color: '#ffb45a', speed: 70, life: 0.6, size: 4, gravity: -110, delay: RX_SWING_HIT });
      p.spawn({ kind: 'glow', x, y: y - top, size: 30, life: 0.3, color: '#ffc46a', delay: RX_SWING_HIT });
    }
  }

  // 고쳐 세움: 같은 망치 내려치기 + 그 설치물이 한 번 통통 튀며 하얗게 반짝인다(반짝이 별·뚝딱 글자는 arsenalFx)
  function onRepair(event, state) {
    const pl = state.player;
    swing.on = true;
    swing.t = 0;
    swing.dir = pl.facing < 0 ? -1 : 1;
    swing.hits = 0;
    let rec = builtAt.get(event.id);
    if (!rec) {
      rec = { born: -9, rep: -9, seen: scanStamp };
      builtAt.set(event.id, rec);
    }
    rec.rep = clock + RX_SWING_HIT;
    particles.burst(event.x, event.y - 6, 8, { kind: 'spark', color: '#ffe8a8', speed: 200, life: 0.3, size: 2, gravity: 300, delay: RX_SWING_HIT });
  }

  function onGone(event, state) {
    const p = particles;
    const x = event.x;
    const y = event.y;
    builtAt.delete(event.id);
    if (event.kind === 'scarecrow') return; // 허수아비는 터지며 사라진다(arsenalFx scarecrowBurst가 불길·잔상을 그린다)
    if (event.kind === 'turret' || event.kind === 'totem') {
      const g = rxTake(ghosts);
      g.on = true;
      g.t = 0;
      g.dur = RX_GHOST_DUR;
      g.kind = event.kind;
      g.fire = event.kind === 'totem' && totemBeacon(state, findTotem(state, event.id)); // 봉화대 잔상
      g.x = x;
      g.y = y;
      g.a = aims.has(event.id) ? aims.get(event.id) : -Math.PI / 2;
      aims.delete(event.id);
      // 무너짐: 나뭇조각·쇳조각이 튀고 먼지가 인다
      p.burst(x, y - 10, 6, { kind: 'shard', color: event.kind === 'turret' ? '#6a4426' : '#8a5a34', speed: 140, life: 0.6, size: 2.6, gravity: 380, spin: 9, additive: false });
      p.burst(x, y - 14, 3, { kind: 'shard', color: '#4a4656', speed: 120, life: 0.5, size: 2, gravity: 380, spin: 9, additive: false });
      p.burst(x, y - 4, 4, { kind: 'smoke', color: 'rgba(80,70,66,0.45)', speed: 50, life: 0.6, size: 6, endSize: 13, additive: false, gravity: -20 });
      if (event.kind === 'totem') p.burst(x, y - 36, 8, { kind: 'spark', color: '#ff9a4a', speed: 140, life: 0.4, size: 2, gravity: -60 });
    } else {
      // 밀려난 지뢰는 불씨가 꺼진다
      p.burst(x, y - 8, 3, { kind: 'spark', color: '#c87a4a', speed: 60, life: 0.3, size: 1.6 });
    }
  }

  function onHammer(event, state) {
    const p = particles;
    const dir = state.player.facing < 0 ? -1 : 1;
    swing.on = true;
    swing.t = 0;
    swing.dir = dir;
    swing.hits = event.hits || 0;
    const q = 1 - busy * 0.45;
    const ix = event.x + dir * 28;
    const iy = event.y + 2;
    // 쾅: 망치가 땅에 닿는 순간(RX_SWING_HIT 뒤) 충격파 고리(망치 범위 40)와 대장간 불티
    p.spawn({ kind: 'ring', x: event.x, y: event.y - 2, size: 10, endSize: 42, life: 0.3, color: '#ffe2a8', width: 4, delay: RX_SWING_HIT });
    p.burst(ix, iy, Math.round((7 + Math.min(10, swing.hits * 2)) * q), { kind: 'spark', color: '#ffcf7a', speed: 270, life: 0.38, size: 2.2, gravity: 420, delay: RX_SWING_HIT });
    p.spawn({ kind: 'glow', x: ix, y: iy - 4, size: 24, life: 0.14, color: '#fff0c0', delay: RX_SWING_HIT });
    p.burst(ix, iy, 3, { kind: 'smoke', color: 'rgba(90,76,70,0.4)', speed: 60, life: 0.5, size: 5, endSize: 12, additive: false, delay: RX_SWING_HIT });
    addTrauma(camera, 0.07);
  }

  // 처치 강조: 번개에 쓰러진 적은 푸른 전기 불티가 한 번 더 튄다.
  function onKill(event) {
    if (event.cause !== 'zap') return false;
    particles.burst(event.x, event.y - 14, 4, { kind: 'spark', color: '#cfe8ff', speed: 230, life: 0.25, size: 2 });
    return true;
  }

  // ── 갱신 ──
  function update(dt, state, busyNow = 0) {
    clock += dt;
    busy = busyNow;
    popsThisFrame = 0;
    rxAge(booms, dt);
    rxAge(pulses, dt);
    rxAge(zaps, dt);
    rxAge(ghosts, dt);
    if (swing.on) {
      swing.t += dt;
      if (swing.t > 0.34) swing.on = false;
    }
    if (!state) return;
    sampleTrails(state);
    updatePose(state, dt);
    if (state.builds) {
      scanBuilds(state.builds, state);
      ambient(state.builds, dt, state);
    }
  }

  // 주인공 몸짓(오너 테스트 #9 "그림이 그냥 좌우로 움직이는 것 같다"): 다리는 나아간 거리만큼 돌고(gait.js), 발을 디딜 때마다 흙먼지가 뒤로 튄다.
  // 구운 달리기는 앞으로 숙인 자세라 위아래로 갈 때는 세워 준다. 멈추면 몸이 뒤로 젖혀지며 한 번 눌렸다 펴진다.
  function updatePose(state, dt) {
    const pl = state.player;
    const down = state.phase === 'fallen' || state.result === 'fallen';
    const on = pl.moving && !down;
    const dir = pl.facing < 0 ? -1 : 1;
    const speed = Math.hypot(pl.vx, pl.vy);
    const side = speed > 1 ? Math.abs(pl.vx) / speed : 1;
    rxPose.side += ((on ? side : 1) - rxPose.side) * Math.min(1, dt * 12);
    if (rxPose.on && !on && !down) {
      rxPose.stop = 0;
      if (busy < 0.7) for (let i = 0; i < 3; i++) footDust(pl, dir, 7 + i * 2, 1.15);
    } else if (!rxPose.on && on && busy < 0.7) for (let i = 0; i < 2; i++) footDust(pl, dir, -5, 1.2);
    rxPose.on = on;
    rxPose.stop = Math.min(1, rxPose.stop + dt / 0.24);
    const target = on ? dir * (0.05 * rxPose.side - 0.19 * (1 - rxPose.side)) : 0;
    rxPose.lean += (target - rxPose.lean) * Math.min(1, dt * 12);
    if (!on) { rxPose.foot = -1; return; }
    // 한 바퀴에 두 번 디딘다
    const foot = Math.floor(rxPose.turn * 2 + 0.06);
    if (foot !== rxPose.foot && rxPose.foot >= 0 && busy < 0.8 && state.phase === 'playing') for (let i = 0; i < 2; i++) footDust(pl, dir, 6, 1);
    rxPose.foot = foot;
  }
  function footDust(pl, dir, ahead, k) {
    particles.spawn({
      kind: 'smoke', x: pl.x + dir * ahead * rxPose.side + (Math.random() - 0.5) * 5, y: pl.y + 1 + (Math.random() - 0.5) * 3,
      vx: -pl.vx * 0.16 + (Math.random() - 0.5) * 26, vy: -pl.vy * 0.12 - 9 - Math.random() * 12, size: 3.2 * k, endSize: 9.5 * k, life: 0.34 + Math.random() * 0.12, color: 'rgba(176,160,134,0.42)', additive: false,
    });
  }
  // 그리기 직전의 몸: 달릴 때의 눌림은 구운 장에 들어 있다. 여기서는 위아래로 갈 때의 몸 너비와, 멈춘 순간의 눌림, 서서 쉬는 숨만 얹는다
  function heroBody(player, turn, time) {
    rxPose.turn = turn;
    const dir = player.facing < 0 ? -1 : 1;
    ctx.translate(player.x, player.y);
    if (player.hop !== undefined) {
      // 새벽 만세(dawn.js가 뛰는 때를 준다): 그림자는 땅에 두고 몸만 뜬다
      const h = hopPose(player.hop, 15);
      sprites.shade(ctx, 0, 0, 13 * h.shadow, 0.42);
      ctx.translate(0, -h.up);
      ctx.scale(h.sx, h.sy);
      return;
    }
    if (rxPose.on) {
      ctx.rotate(rxPose.lean);
      ctx.scale(0.9 + 0.1 * rxPose.side, 1);
      return;
    }
    const e = 1 - rxPose.stop;
    const br = Math.sin(time * 2.3);
    ctx.rotate(rxPose.lean - dir * 0.15 * e * e);
    const dip = Math.sin(rxPose.stop * Math.PI) * e;
    ctx.scale(1 - 0.012 * br + 0.1 * dip, 1 + 0.02 * br - 0.14 * dip);
  }

  // 설치물 처음 본 시각 기록(포탑·토템). 사라진 것은 몇 프레임마다 지운다.
  function scanBuilds(builds, state) {
    scanStamp++;
    if (builds.turrets) scanList(builds.turrets, rxLevelValue(BUILDER.turret.life, rxLevel(state, 'turret') || 1), state);
    if (builds.totems) scanList(builds.totems, BUILDER.totem.life, state);
    if (builtAt.size > 48 && scanStamp % 30 === 0) for (const [id, rec] of builtAt) if (rec.seen !== scanStamp) builtAt.delete(id);
  }
  function scanList(list, life, state) {
    for (const item of list) {
      let rec = builtAt.get(item.id);
      if (!rec) {
        // 등장 시각은 렌더 시계로 둔다(판 시각이 느려지거나 멈춰도 톡 솟는 연출은 제 속도로).
        // 수명이 정해진 것은 남은 수명으로 이미 지난 시간을 짐작해 뺀다(빨리 감은 뒤 처음 그려도 다시 솟지 않게).
        const past = Number.isFinite(item.until) ? Math.max(0, state.t - (item.until - life)) : 0;
        rec = { born: clock - past, rep: -9, seen: scanStamp };
        builtAt.set(item.id, rec);
      }
      rec.seen = scanStamp;
    }
  }

  function bornOf(item) {
    const rec = builtAt.get(item.id);
    return rec ? clock - rec.born : 1;
  }
  // 고쳐 세운 직후 통통(0 → 1.16 → 1)과 흰빛. 코어가 남긴 repairedAt(판 시각)을 먼저 보고, 없으면 buildRepair 사건 시각을 쓴다.
  function repairBounce(item, state) {
    let k;
    if (item.repairedAt != null) k = (state.t - item.repairedAt) / 0.3;
    else {
      const rec = builtAt.get(item.id);
      if (!rec) return 0;
      k = (clock - rec.rep) / 0.3;
    }
    return k >= 0 && k < 1 ? Math.sin(k * Math.PI) * (1 - k * 0.4) : 0;
  }

  // 봉화대인가: 토템마다 세울 때의 진화 여부(코어 tm.evolved). 그 필드가 없으면 지금 진화 여부.
  function totemBeacon(state, tm) {
    if (tm && tm.evolved != null) return Boolean(tm.evolved);
    return rxEvolved(state, 'totem');
  }
  function findTotem(state, id) {
    const list = state.builds && state.builds.totems;
    if (list) for (const tm of list) if (tm.id === id) return tm;
    return null;
  }

  // 반딧불 꼬리 표본: 3 이상 움직였을 때만 새 점을 넣는다(고리 버퍼, 할당은 탄마다 처음 한 번).
  function sampleTrails(state) {
    for (const shot of state.shots) {
      if (shot.from !== 'firefly') continue;
      let tr = trails.get(shot);
      if (!tr) {
        tr = { xs: new Float32Array(RX_TRAIL_N), ys: new Float32Array(RX_TRAIL_N), n: 0, head: 0, phase: Math.random() * TAU };
        trails.set(shot, tr);
      }
      if (tr.n) {
        const last = (tr.head + RX_TRAIL_N - 1) % RX_TRAIL_N;
        const dx = shot.x - tr.xs[last];
        const dy = shot.y - tr.ys[last];
        if (dx * dx + dy * dy < 9) continue;
      }
      tr.xs[tr.head] = shot.x;
      tr.ys[tr.head] = shot.y;
      tr.head = (tr.head + 1) % RX_TRAIL_N;
      if (tr.n < RX_TRAIL_N) tr.n++;
    }
  }

  // 설치물 주변 잔불: 불 자리에서 불티가 오르고, 토템 머리에서 불씨가 가끔 뜬다(바쁘면 줄인다).
  function ambient(builds, dt, state) {
    const p = particles;
    const rate = 1 - busy * 0.6;
    for (const fire of builds.fires) {
      // 지뢰 불 자리만(도깨비 허수아비 불 고리 kind 'ring'은 arsenalFx가 둘레에 푸른 불씨를 띄운다)
      if (fire.kind === 'ring' || Math.random() >= dt * 14 * rate) continue;
      const R = fire.r || BUILDER.mine.fireRadius;
      const a = Math.random() * TAU;
      const d = Math.random() * R * 0.7;
      p.spawn({ kind: 'spark', x: fire.x + Math.cos(a) * d, y: fire.y + Math.sin(a) * d * 0.75, vx: (Math.random() - 0.5) * 20, vy: -70 - Math.random() * 60, size: 2, life: 0.4 + Math.random() * 0.3, color: Math.random() < 0.5 ? '#ffb45a' : '#ff7a30', drag: 1 });
    }
    for (const totem of builds.totems) {
      const beacon = totemBeacon(state, totem);
      if (Math.random() >= dt * (beacon ? 12 : 4) * rate) continue;
      // 봉화대는 큰 화로에서 불티 기둥이 계속 솟는다
      p.spawn({ kind: 'glow', x: totem.x + (Math.random() - 0.5) * (beacon ? 16 : 6), y: totem.y - (beacon ? RX_BEACON_TOP + 12 : 44), vx: (Math.random() - 0.5) * 16, vy: (beacon ? -90 : -40) - Math.random() * 30, size: beacon ? 3.2 : 2.6, life: beacon ? 0.9 : 0.6, color: '#ffb45a', drag: 1.2 });
    }
  }

  // ── 조명: 포탑·토템·불 자리·폭발·번개가 어둠에 구멍만 낸다(저해상도 막). 따뜻한 빛은 조명 위 레이어의
  //   가산 불꽃·섬광이 맡는다(전체 해상도 가산 번짐은 비싸서 쓰지 않는다). 구멍도 drawImage 한 번씩이라 꼭 필요한 것만. ──
  function addLights(lighting, state) {
    const builds = state.builds;
    if (builds) {
      for (const t of builds.turrets) if (isOnScreen(camera, t.x, t.y, 80)) lighting.add(t.x, t.y - 10, 52, 0.75);
      for (const tm of builds.totems) {
        if (!isOnScreen(camera, tm.x, tm.y, 140)) continue;
        const beacon = totemBeacon(state, tm);
        lighting.add(tm.x, tm.y - (beacon ? 46 : 30), beacon ? 130 : 86, 0.9);
      }
      // 지뢰 불 자리(불 고리는 arsenalFx가 밝힌다)
      for (const f of builds.fires) if (f.kind !== 'ring' && isOnScreen(camera, f.x, f.y, 80)) lighting.add(f.x, f.y - 6, (f.r || BUILDER.mine.fireRadius) * 1.65, 0.85 * clamp((f.until - state.t) / 0.45, 0, 1));
    }
    for (const b of booms) if (b.on) lighting.add(b.x, b.y - 10, b.r * 1.7, 1 - b.t / b.dur);
    for (const z of zaps) if (z.on && z.points) lighting.add(z.points[0].x, z.points[0].y - 14, 84, 0.7 * (1 - z.t / z.dur));
    // 회전 등불은 피오 빛 안에서 돌고, 지뢰·반딧불은 조명 위 가산 불빛이 어둠 속에서도 보이므로 구멍을 내지 않는다
    // (반딧불은 피오에게서 멀리 날아간 몇 마리만 땅을 비춘다). 햇무리는 넓어서 고리에 구멍 넷.
    let n = 0;
    const pl = state.player;
    for (const shot of state.shots) {
      if (shot.from !== 'firefly' || n >= 6) continue;
      const dx = shot.x - pl.x;
      const dy = shot.y - pl.y;
      if (dx * dx + dy * dy < 140 * 140) continue;
      n++;
      lighting.add(shot.x, shot.y, 30, 0.5);
    }
    if (rxEvolved(state, 'orbit') && state.orbiters && state.orbiters.length) {
      for (let i = 0; i < state.orbiters.length; i += 2) lighting.add(state.orbiters[i].x, state.orbiters[i].y, 56, 0.7);
    }
  }

  // ── 깊이 정렬: 포탑·토템(서 있는 설치물)과 무너지는 잔상은 인물과 같은 줄에서 y로 정렬한다 ──
  function collect(pushDraw, state) {
    const builds = state.builds;
    if (builds) {
      // 발밑에 막 세운 설치물(도담과 같은 y)은 도담 뒤로(0.5 위로 정렬): 멈춰 서서 여럿 세워도 도담이 가려지지 않는다
      // 진화한 포탑 · 토템(박격포 · 장승)은 evoFx.js가 그린다
      if (!rxFusedColor(state, 'turret')) for (const t of builds.turrets) if (isOnScreen(camera, t.x, t.y - 14, 60)) pushDraw(t.y - 0.5, 13, t, 0);
      if (!rxFusedColor(state, 'totem')) for (const tm of builds.totems) if (isOnScreen(camera, tm.x, tm.y - 30, 70)) pushDraw(tm.y - 0.5, 13, tm, 1);
    }
    for (const g of ghosts) if (g.on) pushDraw(g.y, 13, g, 2);
  }

  function drawItem(item, state) {
    if (item.a === 0) paintTurret(item.ref, state);
    else if (item.a === 1) paintTotem(item.ref, state);
    else paintGhost(item.ref);
  }

  // 끝나기 2초 전부터 깜빡인다(마지막 0.7초는 빠르게). 수명이 끝없으면(불새 포탑) 깜빡이지 않는다.
  function expireAlpha(left) {
    if (!(left < 2)) return 1;
    return Math.floor(clock * (left < 0.7 ? 16 : 8)) % 2 ? 0.4 : 1;
  }

  // 포탑 받침 배율: 3단계는 조금 크게, 5단계(세 발씩)는 더, 불새 포탑은 더
  function turretScale(state) {
    const level = rxLevel(state, 'turret') || 1;
    return RX_TURRET_SCALE * (level >= 5 ? 1.18 : level >= 3 ? 1.1 : 1) * (rxEvolved(state, 'turret') ? 1.08 : 1);
  }

  // 포탑 단계: 1 = 구리띠 포신 하나, 2 = 뒤에 붉은 깃발(더 빨리 쏜다), 3 = 금테 쌍포신 + 큰 받침 + 금술 깃발.
  // 불새 포탑(진화) = 쌍포신 + 받침 양옆 불꽃 날개·볏(조명 위 paintTurretGlows), 끝없는 수명이라 깜빡이지 않는다.
  function paintTurret(t, state) {
    const level = rxLevel(state, 'turret') || 1;
    const bird = rxEvolved(state, 'turret');
    const bounce = repairBounce(t, state);
    const pop = rxPop(bornOf(t), 0.28) * (1 + 0.16 * bounce);
    if (pop <= 0.02) return;
    const alpha = expireAlpha(t.until - state.t);
    const base = turretScale(state) * pop;
    if (level >= 2 && !bird) paintPennant(t, base / RX_TURRET_SCALE, alpha, level >= 3);
    sprites.draw(ctx, 'turretBase', t.x, t.y, { scale: base, alpha });
    if (bounce > 0.01) sprites.draw(ctx, 'turretBase', t.x, t.y, { scale: base, alpha: bounce * 0.8, white: true });
    // 반동: 쏜 직후 0.09초 동안 포신이 뒤로 밀린다(코어 cd가 방금 발사 간격으로 채워졌는지로 읽는다)
    const interval = rxLevelValue(BUILDER.turret.fire, level);
    const recoil = t.cd > interval - 0.09 ? clamp((t.cd - (interval - 0.09)) / 0.09, 0, 1) : 0;
    // 아직 한 번도 안 쏜 포탑(코어 기본값 위쪽)은 비스듬히 쉬는 자세로 그린다(굴뚝처럼 보이지 않게)
    const aim = t.aim === -Math.PI / 2 ? (t.id % 2 ? -0.42 : Math.PI + 0.42) : t.aim;
    aims.set(t.id, aim);
    const py = t.y - RX_TURRET_PIVOT * base / RX_TURRET_SCALE;
    const bs = pop * (level >= 3 || bird ? 1.08 : 1);
    if (t.cannon) {
      // v0.27 대포 포탑: 굵은 포신 하나. 쏘는 순간 크게 물러난다
      const kick = t.shellAt === undefined ? 0 : clamp(1 - (state.t - t.shellAt) / 0.22, 0, 1);
      paintBarrel(t.x, py - 1, aim, kick * 2.4, pop * 1.72, alpha, 1);
    } else if (level >= 5 && !bird) {
      // v0.21 5단계(세 발씩 부채꼴): 세 포신. 양쪽은 조금 벌어지고 가운데가 앞으로 나온다
      const ox = -Math.sin(aim) * 4.4 * bs;
      const oy = Math.cos(aim) * 4.4 * bs;
      paintBarrel(t.x - ox, py - oy, aim - 0.12, recoil * 0.6, bs, alpha, 1);
      paintBarrel(t.x + ox, py + oy, aim + 0.12, recoil * 0.6, bs, alpha, 1);
      paintBarrel(t.x, py, aim, recoil, bs * 1.06, alpha, 1);
    } else if (level >= 3 || bird) {
      // 쌍포신: 겨눈 방향에 수직으로 비켜 둘(뒤쪽 것을 먼저)
      const ox = -Math.sin(aim) * 2.7 * bs;
      const oy = Math.cos(aim) * 2.7 * bs;
      paintBarrel(t.x - ox, py - oy, aim, recoil, bs, alpha, 1);
      paintBarrel(t.x + ox, py + oy, aim, recoil * 0.6, bs, alpha, 1);
    } else {
      paintBarrel(t.x, py, aim, recoil, bs, alpha, level >= 2 ? 1 : 0);
    }
  }

  // 받침 뒤 작은 깃대와 나부끼는 깃발(2단계 붉은 깃발, 3단계는 금술 단 큰 깃발)
  function paintPennant(t, s, alpha, gold) {
    const side = t.id % 2 ? 1 : -1;
    const px = t.x + side * 7.5 * s;
    const top = t.y - (gold ? 38 : 34) * s;
    const wave = Math.sin(clock * 7 + t.id) * 1.6;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#4a3020';
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px, t.y - 9 * s);
    ctx.lineTo(px, top);
    ctx.stroke();
    const len = (gold ? 15 : 12) * s;
    ctx.fillStyle = '#d8402e';
    ctx.beginPath();
    ctx.moveTo(px, top);
    ctx.quadraticCurveTo(px - side * len * 0.5, top + 1 + wave, px - side * len, top + 3 + wave * 1.4);
    ctx.lineTo(px, top + (gold ? 9 : 7.5) * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#140f1f';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    if (gold) {
      ctx.fillStyle = '#ffd45a';
      ctx.beginPath();
      ctx.arc(px, top - 1, 1.6, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#ffd45a';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(px - side * len * 0.35, top + 2.2 + wave * 0.6);
      ctx.lineTo(px - side * len * 0.35, top + 5.2 + wave * 0.6);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // 포신: 회전 중심이 받침 위 굴대. 왼쪽을 겨눌 때는 위아래를 뒤집어 띠·광택이 늘 위로 오게 한다.
  function paintBarrel(x, y, aim, recoil, scale, alpha, variant) {
    const back = recoil * 3;
    ctx.save();
    ctx.translate(x - Math.cos(aim) * back, y - Math.sin(aim) * back);
    ctx.rotate(aim);
    if (Math.cos(aim) < 0) ctx.scale(1, -1);
    sprites.draw(ctx, 'cannon', 0, 0, { variant, scale: scale, alpha });
    ctx.restore();
  }

  // 토템 단계: 1 = 기둥, 2 = 크게(불 고리도 넓다), 3 = 날개 판에 작은 화로 둘(느리게 하는 불). 봉화대(진화) = 돌 받침 위 큰 쇠 화로.
  function paintTotem(tm, state) {
    const beacon = totemBeacon(state, tm);
    const bounce = repairBounce(tm, state);
    const pop = rxPop(bornOf(tm), 0.3) * (1 + 0.14 * bounce);
    if (pop <= 0.02) return;
    const alpha = expireAlpha(tm.until - state.t);
    if (beacon) {
      const canvas = rxBeaconSprite();
      ctx.globalAlpha = alpha;
      ctx.drawImage(canvas, tm.x - (RX_BEACON_W / 2) * pop, tm.y - RX_BEACON_FOOT * pop, RX_BEACON_W * pop, RX_BEACON_H * pop);
      ctx.globalAlpha = 1;
      return;
    }
    const level = Math.min(5, Math.max(1, rxLevel(state, 'totem') || 1));
    const s = pop * RX_TOTEM_SCALE[level - 1];
    sprites.draw(ctx, 'totem', tm.x, tm.y, { scale: s, alpha });
    if (bounce > 0.01) sprites.draw(ctx, 'totem', tm.x, tm.y, { scale: s, alpha: bounce * 0.8, white: true });
  }

  // 사라지는 설치물: 가라앉으며 옅어지고, 포신은 고개를 떨군다.
  function paintGhost(g) {
    const k = clamp(g.t / g.dur, 0, 1);
    const alpha = (1 - k) * (1 - k);
    if (alpha <= 0.01) return;
    const sink = k * 7;
    const scale = 1 - 0.2 * k;
    if (g.kind === 'turret') {
      sprites.draw(ctx, 'turretBase', g.x, g.y + sink, { scale: scale * RX_TURRET_SCALE, alpha });
      paintBarrel(g.x, g.y - RX_TURRET_PIVOT * scale + sink, g.a + k * 1.2 * (Math.cos(g.a) < 0 ? -1 : 1), 0, scale, alpha, 0);
    } else if (g.fire) {
      const canvas = rxBeaconSprite();
      ctx.globalAlpha = alpha;
      ctx.drawImage(canvas, g.x - (RX_BEACON_W / 2) * scale, g.y + sink - RX_BEACON_FOOT * scale, RX_BEACON_W * scale, RX_BEACON_H * scale);
      ctx.globalAlpha = 1;
    } else {
      sprites.draw(ctx, 'totem', g.x, g.y + sink, { scale, alpha });
    }
  }

  // ── 주인공 도담: 이름 있는 주민 외형 1.25배. 망치를 휘두르는 동안은 손에 든 망치를 돌려 그린다. ──
  // v0.19 「멈추면 뚝딱」: 멈춰 고리가 차는 동안(builds.charge.k) 망치를 앞쪽 아래에서 머리 위 뒤로 천천히 치켜든다.
  //   고리가 차면 buildPlaced에서 그대로 내려친다(휘두르기 그림이 치켜든 자세에서 시작하므로 이어진다).
  //   걷는 쪽으로 기울고 딛을 때 눌리며, 서 있을 때 숨을 쉰다(rxPose).
  // look = v0.22 외형 열쇠(signatureFx.lookKey: 'A' = 불꽃 요새 돌 갑옷), glow = 진화 번쩍임(0~1, 흰 실루엣을 겹친다)
  // turn = 걸음이 돈 바퀴 수(gait.js)
  function drawHero(player, state, alpha, down, look = '', glow = 0, turn = 0) {
    const swinging = swing.on && swing.t < RX_SWING_HOLD && !down;
    const ch = state.builds && state.builds.charge;
    const windK = !swinging && !down && ch && ch.k > 0 ? clamp(ch.k, 0, 1) : 0;
    const dir = player.facing < 0 ? -1 : 1;
    ctx.save();
    if (down) ctx.translate(player.x, player.y);
    else heroBody(player, turn, clock);
    const heroOpts = { time: clock, air: player.hop !== undefined, turn: player.moving && !down ? turn : undefined, moving: player.moving && !down, flip: dir < 0, alpha, pose: down ? 'crouch' : null, variant: swinging || windK > 0 ? 1 : 0, look: down ? '' : look };
    sprites.draw(ctx, 'dodam', 0, 0, heroOpts);
    if (glow > 0 && !down) rxHeroGlow('dodam', heroOpts, glow);
    if (swinging || windK > 0) {
      const hd = swinging ? swing.dir : dir;
      let angle;
      if (swinging) angle = rxSwingAngle(swing.t, hd);
      else {
        const th = lerp(0.62, -Math.PI / 2 - 1.05, easeOutCubic(windK));
        angle = hd < 0 ? Math.PI - th : th;
      }
      ctx.translate(hd * HERO_GRIP.x, HERO_GRIP.y);
      ctx.rotate(angle + Math.PI / 2);
      sprites.draw(ctx, 'smithHammer', 0, 0, { alpha, look });
      if (windK > 0.85) {
        // 다 치켜들면 망치 머리가 반짝(곧 내려친다)
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = (windK - 0.85) / 0.15;
        ctx.drawImage(glowSprite('#fff0c0'), -13, -39, 26, 26);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    ctx.restore();
  }

  // ── 주인공 피오·다올(renderer type 7이 부른다): 같은 피오 그림에 기울기·딛기·숨쉬기를 얹는다. variant는 sprites.js 'pio'와 같다. ──
  // time: 렌더러 시계(반투명 겹쳐 그리기 drawPlayerGhost와 같은 걷기 프레임이 되게 그대로 받는다)
  // look = v0.22 외형 열쇠(무기마다 큰 모습: 등불 지팡이·별 모자·별빛 망토·달무리 머리띠), glow = 진화 번쩍임(0~1)
  function drawRunner(player, state, alpha, down, variant, time = clock, look = '', glow = 0, turn = 0) {
    if (down) {
      ctx.save();
      ctx.translate(player.x, player.y);
      sprites.draw(ctx, 'pio', 0, 0, { time, moving: false, flip: player.facing < 0, alpha, pose: 'down', variant });
      ctx.restore();
      return;
    }
    ctx.save();
    heroBody(player, turn, time);
    const runOpts = { time, air: player.hop !== undefined, turn: player.moving ? turn : undefined, moving: player.moving, flip: player.facing < 0, alpha, pose: null, variant, look };
    sprites.draw(ctx, 'pio', 0, 0, runOpts);
    if (glow > 0) rxHeroGlow('pio', runOpts, glow);
    ctx.restore();
  }

  // v0.22 진화 순간 0.5초: 같은 그림의 흰 실루엣을 겹쳐 주인공이 빛난다(뒤에 금빛 한 장). 새 모습은 그 아래서 드러난다
  const rxGlowOpts = { time: 0, air: false, turn: undefined, moving: false, flip: false, alpha: 1, pose: null, variant: 0, look: '', white: true };
  function rxHeroGlow(kind, opts, glow) {
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.7 * glow;
    ctx.drawImage(glowSprite('#ffe08a'), -34, -58, 68, 68);
    ctx.globalCompositeOperation = 'source-over';
    rxGlowOpts.time = opts.time;
    rxGlowOpts.turn = opts.turn;
    rxGlowOpts.air = opts.air;
    rxGlowOpts.moving = opts.moving;
    rxGlowOpts.flip = opts.flip;
    rxGlowOpts.pose = opts.pose;
    rxGlowOpts.variant = opts.variant;
    rxGlowOpts.look = opts.look;
    rxGlowOpts.alpha = 0.9 * glow;
    sprites.draw(ctx, kind, 0, 0, rxGlowOpts);
    ctx.globalAlpha = 1;
  }

  // ── 인물 아래(땅 위): 불씨 지뢰 몸통(2단계부터 크게) ──
  function drawUnder(state) {
    const builds = state.builds;
    if (!builds || !builds.mines.length) return;
    const arm = BUILDER.mine.arm;
    const scale = mineScale(state);
    for (const m of builds.mines) {
      if (!isOnScreen(camera, m.x, m.y, 40)) continue;
      const age = state.t - (m.armAt - arm);
      const drop = age < 0.2 ? 1 - Math.max(0, age) / 0.2 : 0; // 톡 떨어져 놓인다
      sprites.draw(ctx, 'mineEgg', m.x, m.y - drop * drop * 12, { variant: state.t >= m.armAt ? 1 : 0, scale });
    }
  }

  function mineScale(state) {
    const level = Math.min(5, Math.max(1, rxLevel(state, 'mine') || 1));
    return RX_MINE_SCALE * RX_MINE_LEVEL[level - 1] * (rxEvolved(state, 'mine') ? 1.06 : 1);
  }

  // ── 조명 위(월드): 회전 등불, 불 자리 불꽃, 지뢰 불빛, 포탑 불씨 창, 토템 불꽃, 언 적 얼음 껍질 ──
  function drawWorld(state) {
    if (state.orbiters && state.orbiters.length && !rxFusedColor(state, 'orbit')) drawOrbiters(state); // 풍등은 evoFx.js
    const builds = state.builds;
    if (builds) {
      ctx.globalCompositeOperation = 'screen';
      if (builds.fires.length) paintFires(builds, state);
      paintMineLights(builds, state);
      paintTurretGlows(builds, state);
      paintTotemFlames(builds, state);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    if (state.experiment === 'weaver' && rxLevel(state, 'iceField')) paintFrozen(state);
    // 화염 토템 3단계: 불 고리에 맞아 느려진 적(emberUntil)은 몸이 불씨처럼 달아오른다
    if (builds && builds.totems.length && rxLevelValue(BUILDER.totem.slow, rxLevel(state, 'totem')) && !state.thread) paintScorched(state);
  }

  function paintScorched(state) {
    const ember = glowSprite('#ff7a30');
    ctx.globalCompositeOperation = 'screen';
    for (const e of state.enemies) {
      if (!(e.emberUntil > state.t) || e.dead || !isOnScreen(camera, e.x, e.y, 30)) continue;
      const body = RX_ICE_BODY[e.kind] || RX_ICE_BODY.moth;
      const bs = rxBodyScale(e);
      const s = (body[1] * 0.42 + 2 * Math.sin(clock * 15 + e.id)) * bs;
      ctx.globalAlpha = 0.5;
      ctx.drawImage(ember, e.x - s, e.y - body[0] * bs - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // 회전 등불 단계: 1 = 작은 종이 등 둘, 2 = 더 큰 등 셋·짙은 궤적, 3 = 큰 등 넷·등 위 불꽃·바깥으로 밀어내는 고리 맥박.
  function drawOrbiters(state) {
    if (state.weaponFx && state.weaponFx.toss > 0.02) return; // v0.27 던지는 등불이 날아가는 동안은 formFx.js가 그린다
    if (rxEvolved(state, 'orbit')) {
      paintHalo(state);
      return;
    }
    const orbs = state.orbiters;
    const pl = state.player;
    const cx = pl.x;
    const cy = pl.y - 14;
    const r = Math.hypot(orbs[0].x - cx, orbs[0].y - cy);
    if (r < 4) return;
    const level = Math.min(5, Math.max(1, rxLevel(state, 'orbit') || 1));
    const sc = RX_ORB_SCALE[level - 1];
    // 등불마다 뒤로 끌리는 꼬리 하나(단계가 오르면 길고 굵다). v0.29: 원을 통째로 두른 띠와 바깥 맥박 고리는 뺐다(흰 훌라후프처럼 보였다)
    const tail = 0.5 + 0.08 * (level - 1);
    const trailColor = rxFusedColor(state, 'orbit') || '#ffbe4a';
    for (const o of orbs) vxSwoosh(ctx, cx, cy, r, o.a - tail, o.a, (6 + level) * sc, trailColor, 0.7);
    ctx.globalCompositeOperation = 'screen';
    const halo = glowSprite('#ffc860');
    const hs = 16 * sc;
    ctx.globalAlpha = 0.55;
    for (const o of orbs) ctx.drawImage(halo, o.x - hs, o.y - hs, hs * 2, hs * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const lantern = rxLanternSprite();
    const lw = 13.4 * sc;
    const lh = 17.2 * sc;
    for (const o of orbs) ctx.drawImage(lantern, o.x - lw / 2, o.y - lh * 0.53, lw, lh);
    if (level >= 3) {
      // 등 꼭대기 작은 불꽃
      const flame = rxFlameSprite();
      ctx.globalAlpha = 0.95;
      for (let i = 0; i < orbs.length; i++) {
        const o = orbs[i];
        const fh = 9 * (0.8 + 0.2 * Math.sin(clock * 17 + i * 2));
        rxPutFlame(ctx, flame, o.x - fh * 0.33, o.y - lh * 0.5 - fh * 0.85, fh * 0.66, fh);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // 햇무리(회전 등불 진화): 피오를 해로 삼은 빛 테(주황 번짐 · 금빛 선 · 흰 심 + 바깥 무지개 기운)와 천천히 도는 빛살,
  // 숨 쉬듯 커졌다 작아지는(weaponFx.halo.r) 고리를 따라 불덩이 등불 여섯.
  function paintHalo(state) {
    const orbs = state.orbiters;
    const pl = state.player;
    const cx = pl.x;
    const cy = pl.y - 14;
    const fx = state.weaponFx && state.weaponFx.halo;
    let R = fx && fx.r > 0 ? fx.r : 0;
    if (!R && orbs.length) R = Math.hypot(orbs[0].x - cx, orbs[0].y - cy);
    if (R < 4) return;
    vxBand(ctx, cx, cy, R, 5, '#ffa63a', 0.5);
    ctx.globalCompositeOperation = 'screen';
    // 빛살 열두 갈래
    ctx.globalAlpha = 0.13;
    ctx.fillStyle = '#ffd27a';
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = clock * 0.35 + (i * TAU) / 12;
      ctx.moveTo(cx + Math.cos(a - 0.035) * R * 0.84, cy + Math.sin(a - 0.035) * R * 0.84);
      ctx.lineTo(cx + Math.cos(a) * R * (1.28 + 0.06 * Math.sin(clock * 3 + i)), cy + Math.sin(a) * R * (1.28 + 0.06 * Math.sin(clock * 3 + i)));
      ctx.lineTo(cx + Math.cos(a + 0.035) * R * 0.84, cy + Math.sin(a + 0.035) * R * 0.84);
    }
    ctx.fill();
    if (!orbs.length) {
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      return;
    }
    // 불덩이마다 뒤로 끌리는 불 꼬리
    ctx.globalCompositeOperation = 'source-over';
    for (const o of orbs) { const a = Math.atan2(o.y - cy, o.x - cx); vxSwoosh(ctx, cx, cy, R, a - 0.62, a, 13, 'fire', 0.8); }
    const glow = glowSprite('#ff9a3a');
    const flame = rxFlameSprite();
    for (let i = 0; i < orbs.length; i++) {
      const o = orbs[i];
      const flick = 0.85 + 0.15 * Math.sin(clock * 19 + i * 1.7);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.5;
      ctx.drawImage(glow, o.x - 19, o.y - 19, 38, 38);
      const fh = 26 * flick;
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      rxPutFlame(ctx, flame, o.x - fh * 0.33, o.y + 6 - fh * 0.92, fh * 0.66, fh);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // 지뢰 불 자리(3단계·줄불 지뢰): 반지름은 코어 f.r(범위 장비 반영). 도깨비 허수아비 불 고리(kind 'ring')는 arsenalFx가 그린다.
  function paintFires(builds, state) {
    const flame = rxFlameSprite();
    const bed = glowSprite('#ff6a2a', 128);
    for (const f of builds.fires) {
      if (f.kind === 'ring') continue;
      const R = f.r || BUILDER.mine.fireRadius;
      if (!isOnScreen(camera, f.x, f.y, R + 20)) continue;
      let born = fireBorn.get(f);
      if (born === undefined) {
        born = clock;
        fireBorn.set(f, born);
      }
      const k = clamp((clock - born) / 0.15, 0, 1) * clamp((f.until - state.t) / 0.45, 0, 1);
      if (k <= 0.01) continue;
      // 타는 땅(주황 번짐) + 일렁이는 불꽃 혀 7개
      ctx.globalAlpha = 0.58 * k * (0.85 + 0.15 * Math.sin(clock * 13 + f.x));
      ctx.drawImage(bed, f.x - R * 1.2, f.y - R * 0.95, R * 2.4, R * 1.9);
      for (let i = 0; i < 7; i++) {
        const a = i * 2.39996 + f.x * 0.37;
        const d = R * 0.72 * Math.sqrt((i + 0.5) / 7);
        const fx = f.x + Math.cos(a) * d;
        const fy = f.y + Math.sin(a) * d * 0.75;
        const flick = 0.65 + 0.35 * Math.sin(clock * (11 + i * 1.3) + i * 2.1 + f.y);
        const fh = (14 + 8 * rxHash(i, f.x)) * flick * k;
        const fw = fh * 0.66;
        ctx.globalAlpha = 0.9 * k;
        rxPutFlame(ctx, flame, fx - fw / 2, fy - fh * 0.92, fw, fh);
      }
    }
  }

  // 지뢰 불빛 단계: 1 = 깜빡이는 불씨, 2 = 더 크고 밝게, 3 = 꼭지에 작은 불꽃(터진 자리에 불). 줄불 지뢰는 달아오른 흰 심.
  function paintMineLights(builds, state) {
    if (!builds.mines.length) return;
    const hot = glowSprite('#ff9a3a');
    const dim = glowSprite('#ff5a3a');
    const core = glowSprite('#fff0c0');
    const flame = rxFlameSprite();
    const arm = BUILDER.mine.arm;
    const level = Math.min(5, Math.max(1, rxLevel(state, 'mine') || 1));
    const chain = rxEvolved(state, 'mine');
    const scale = mineScale(state);
    const grow = scale / RX_MINE_SCALE;
    for (const m of builds.mines) {
      if (!isOnScreen(camera, m.x, m.y, 30)) continue;
      const age = state.t - (m.armAt - arm);
      const drop = age < 0.2 ? 1 - Math.max(0, age) / 0.2 : 0;
      const y = m.y - 15 * scale - drop * drop * 12;
      if (m.chainAt !== undefined) {
        // 줄불로 옮겨 붙어 곧(0.1초) 터진다: 하얗게 달아오른다
        const s = 14 * grow;
        ctx.globalAlpha = 1;
        ctx.drawImage(core, m.x - s, y - s, s * 2, s * 2);
        ctx.drawImage(hot, m.x - s * 1.4, y - s * 1.4, s * 2.8, s * 2.8);
        continue;
      }
      if (state.t >= m.armAt) {
        // 무장: 밝게 깜빡이며 맥박친다(지뢰마다 위상이 다르다)
        const b = 0.5 + 0.5 * Math.sin(clock * (chain ? 11 : 8) + m.id * 1.9);
        const s = (6 + 5 * b) * grow * (chain ? 1.25 : 1);
        ctx.globalAlpha = 0.5 + 0.5 * b;
        ctx.drawImage(hot, m.x - s, y - s, s * 2, s * 2);
        ctx.globalAlpha = 0.6 + 0.4 * b;
        const cs = (chain ? 3.6 : 2.6) * grow;
        ctx.drawImage(core, m.x - cs, y - cs, cs * 2, cs * 2);
        if (level >= 3 || chain) {
          const fh = (8 + 2 * b) * grow;
          ctx.globalAlpha = 0.95;
          rxPutFlame(ctx, flame, m.x - fh * 0.33, y + 1 - fh * 0.92, fh * 0.66, fh);
        }
      } else {
        // 무장 중: 어둑한 붉은 불씨
        ctx.globalAlpha = 0.35 + 0.2 * Math.sin(clock * 5 + m.id);
        ctx.drawImage(dim, m.x - 4, y - 4, 8, 8);
      }
    }
  }

  // 포탑 불씨 창 + 불새 포탑의 불꽃 날개·볏(받침 양옆으로 펼친 불꽃 혀, 숨 쉬듯 펄럭인다)
  function paintTurretGlows(builds, state) {
    if (!builds.turrets.length || rxFusedColor(state, 'turret')) return;
    const gold = sgInfused(state); // v0.22 머금는 동안 포탑 불빛·불새 불꽃이 금빛(미리 구운 금빛 불꽃)
    const glow = glowSprite(gold ? '#ffcc22' : '#ffb45a');
    const hot = glowSprite(gold ? '#ffd23f' : '#ff8a3d'); // v0.21 3차: 토템 불 고리 안 포탑(turret.boosted)은 토템 불빛 색으로 더 크고 빠르게 일렁인다
    const level = rxLevel(state, 'turret') || 1;
    const bird = rxEvolved(state, 'turret');
    const flame = bird ? rxFlameSprite(gold) : null;
    const aura = bird ? glowSprite(gold ? '#ffb43a' : '#ff7a30') : null;
    for (const t of builds.turrets) {
      if (!isOnScreen(camera, t.x, t.y, 50)) continue;
      const pop = rxPop(bornOf(t), 0.28);
      const a = expireAlpha(t.until - state.t);
      const s = turretScale(state) * pop / RX_TURRET_SCALE;
      const boosted = Boolean(t.boosted);
      ctx.globalAlpha = (boosted ? 0.8 + 0.2 * Math.sin(clock * 18 + t.id) : 0.6 + 0.2 * Math.sin(clock * 9 + t.id)) * a * Math.min(1, pop);
      const gs = (level >= 3 ? 12 : 10) * (boosted ? 1.6 : 1) * (gold ? 1.25 : 1);
      ctx.drawImage(boosted ? hot : glow, t.x - gs, t.y - 5.5 * RX_TURRET_SCALE * s - gs, gs * 2, gs * 2);
      if (!bird || pop <= 0.05) continue;
      const flap = Math.sin(clock * 6 + t.id) * 0.18;
      const wy = t.y - 13 * s;
      ctx.globalAlpha = 0.55;
      ctx.drawImage(aura, t.x - 26 * s, wy - 22 * s, 52 * s, 36 * s);
      ctx.globalAlpha = 0.95;
      for (let side = -1; side <= 1; side += 2) {
        for (let j = 0; j < 3; j++) {
          ctx.save();
          ctx.translate(t.x + side * (10 + j * 3) * s, wy + j * 2 * s);
          ctx.rotate(side * (1.05 + j * 0.28 + flap));
          const fh = (17 - j * 3.5) * s * (0.85 + 0.15 * Math.sin(clock * 14 + j + t.id));
          rxPutFlame(ctx, flame, -fh * 0.33, -fh * 0.92, fh * 0.66, fh);
          ctx.restore();
        }
      }
      // 볏: 굴대 위로 솟는 불꽃 한 줄기
      const ch = 15 * s * (0.85 + 0.15 * Math.sin(clock * 16 + t.id));
      rxPutFlame(ctx, flame, t.x - ch * 0.33, t.y - RX_TURRET_PIVOT * s - 3 * s - ch * 0.85, ch * 0.66, ch);
    }
  }

  // 토템 불꽃 단계: 2단계 불꽃 1.2배, 3단계 흰 심 + 날개 판 끝 작은 화로 둘. 봉화대는 큰 화로에서 두 배 넘는 불꽃.
  function paintTotemFlames(builds, state) {
    if (!builds.totems.length || rxFusedColor(state, 'totem')) return;
    const gold = sgInfused(state); // v0.22 머금는 동안 토템 불꽃이 금빛(미리 구운 금빛 불꽃)
    const flame = rxFlameSprite(gold);
    const glow = glowSprite(gold ? '#ffcc22' : '#ff8a3d');
    const eye = glowSprite(gold ? '#fff0a0' : '#ffb45a');
    const white = glowSprite('#fff4c8');
    const level = Math.min(5, Math.max(1, rxLevel(state, 'totem') || 1));
    for (const tm of builds.totems) {
      if (!isOnScreen(camera, tm.x, tm.y - 30, 70)) continue;
      const beacon = totemBeacon(state, tm);
      const pulse = beacon ? 0.8 : BUILDER.totem.pulse;
      const pop = rxPop(bornOf(tm), 0.3);
      if (pop <= 0.02) continue;
      const a = expireAlpha(tm.until - state.t);
      const since = pulse - (tm.pulseAt - state.t); // 마지막 불 고리 뒤 지난 시간
      const flare = since >= 0 && since < 0.22 ? 1 - since / 0.22 : 0;
      const flick = 0.86 + 0.1 * Math.sin(clock * 17 + tm.id) + 0.06 * Math.sin(clock * 31 + tm.id * 2);
      const sc = beacon ? 1 : RX_TOTEM_SCALE[level - 1];
      const big = beacon ? 2.3 : level >= 3 ? 1.32 : level >= 2 ? 1.22 : 1;
      const baseY = tm.y - (beacon ? RX_BEACON_TOP : 34 * sc) * pop;
      const fh = (17 + flare * 12) * flick * pop * big;
      const fw = (11 + flare * 5) * flick * pop * big;
      const gs = (20 + flare * 16) * pop * big;
      ctx.globalAlpha = (0.6 + 0.3 * flare) * a;
      ctx.drawImage(glow, tm.x - gs, baseY - 6 - gs, gs * 2, gs * 2);
      ctx.globalAlpha = a;
      rxPutFlame(ctx, flame, tm.x - fw / 2, baseY + 1 - fh * 0.92, fw, fh);
      if (beacon) {
        // 봉화대: 큰 불꽃 양옆으로 작은 불 혀 둘 + 흰 심
        for (let side = -1; side <= 1; side += 2) {
          const sh = fh * 0.62 * (0.85 + 0.15 * Math.sin(clock * 13 + side * 2 + tm.id));
          rxPutFlame(ctx, flame, tm.x + side * 6.5 * pop - sh * 0.3, baseY + 1 - sh * 0.92, sh * 0.6, sh);
        }
        ctx.globalAlpha = 0.85 * a;
        ctx.drawImage(white, tm.x - 7, baseY - 10, 14, 14);
        ctx.globalAlpha = (0.6 + 0.4 * flare) * a;
        ctx.drawImage(eye, tm.x - 1.6 * pop - 3, tm.y - 32.6 * pop - 3, 6, 6);
        ctx.drawImage(eye, tm.x + 1.6 * pop - 3, tm.y - 32.6 * pop - 3, 6, 6);
        continue;
      }
      if (level >= 3) {
        // 느려지게 하는 흰 불 심 + 날개 판 끝 작은 화로
        ctx.globalAlpha = 0.75 * a;
        ctx.drawImage(white, tm.x - 4 * pop, baseY - 8 * pop, 8 * pop, 8 * pop);
        ctx.globalAlpha = a;
        for (let side = -1; side <= 1; side += 2) {
          const sh = 12 * pop * (0.8 + 0.2 * Math.sin(clock * 15 + side + tm.id));
          rxPutFlame(ctx, flame, tm.x + side * 11.4 * sc * pop - sh * 0.33, tm.y - 25.6 * sc * pop - sh * 0.9, sh * 0.66, sh);
        }
      }
      // 새긴 눈에서 새는 불빛(불 고리를 낼 때 더 밝다)
      ctx.globalAlpha = (0.5 + 0.5 * flare) * a;
      ctx.drawImage(eye, tm.x - 2.3 * sc * pop - 3, tm.y - 22.4 * sc * pop - 3, 6, 6);
      ctx.drawImage(eye, tm.x + 2.3 * sc * pop - 3, tm.y - 22.4 * sc * pop - 3, 6, 6);
    }
  }

  // 언 적: 얼음 껍질(처음 0.12초 톡 커졌다 자리 잡고, 녹기 0.35초 전부터 깜빡인다). 눈보라(진화)는 껍질 둘레에 흰 서리 빛.
  function paintFrozen(state) {
    const now = state.t;
    const level = rxLevel(state, 'iceField');
    const dur = rxLevelValue(DAOL_WEAPONS.iceField.freeze, level);
    const cracked = rxLevelValue(DAOL_WEAPONS.iceField.shatter, level) > 1 || level >= 3;
    const storm = rxEvolved(state, 'iceField');
    const frost = storm ? glowSprite('#e8f8ff') : null;
    for (const e of state.enemies) {
      if (!(e.frozenUntil > now) || e.dead) continue;
      if (!isOnScreen(camera, e.x, e.y, 40)) continue;
      const shell = rxIceShell(e.kind, cracked);
      const left = e.frozenUntil - now;
      const age = dur - left;
      const bs = rxBodyScale(e);
      const pop = (age < 0.12 ? 1.25 - 0.25 * (Math.max(0, age) / 0.12) : 1) * bs;
      const w = shell.w * pop;
      const h = shell.h * pop;
      const cy = shell.cy * bs;
      if (frost) {
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.45 + 0.15 * Math.sin(clock * 6 + e.id);
        ctx.drawImage(frost, e.x - w * 0.75, e.y - cy - h * 0.75, w * 1.5, h * 1.5);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = left < 0.35 ? (Math.floor(clock * 20) % 2 ? 0.35 : 0.8) : 0.92;
      ctx.drawImage(shell.canvas, e.x - w / 2, e.y - cy - h / 2, w, h);
    }
    ctx.globalAlpha = 1;
  }

  // ── 탄: 반딧불(연두 불빛 + 굽은 꼬리, 도깨비 반딧불은 푸른 도깨비불)과 포탑 탄(무쇠 불씨 탄, 불새 포탑은 불새). 렌더러 drawShots 다음에 부른다. ──
  function drawShots(state) {
    let fireflies = 0;
    let bolts = 0;
    let birds = 0;
    for (const shot of state.shots) {
      if (shot.from === 'firefly') fireflies++;
      else if (shot.from === 'turret') bolts++;
      else if (shot.from === 'phoenix') birds++;
    }
    if (!fireflies && !bolts && !birds) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (fireflies && !rxFusedColor(state, 'firefly')) { // 도깨비불은 evoFx.js
      if (rxEvolved(state, 'firefly')) paintWisps(state);
      else paintFireflies(state);
    }
    // 불새 포탑 탄은 from 'phoenix'(진화 뒤 새로 쏜 탄). 진화 전에 쏜 무쇠 탄은 그대로 무쇠 탄.
    if (bolts) paintBolts(state);
    if (birds) paintFirebirds(state);
    ctx.restore();
  }

  // 꼬리 경로: 머리에서 뒤로 maxLen만큼(표본 사이를 잘라 길이를 맞춘다)
  function trailPath(shot, tr, maxLen) {
    ctx.moveTo(shot.x, shot.y);
    let px = shot.x;
    let py = shot.y;
    let left = maxLen;
    for (let i = 1; i <= tr.n && left > 0; i++) {
      const idx = (tr.head - i + RX_TRAIL_N * 2) % RX_TRAIL_N;
      let qx = tr.xs[idx];
      let qy = tr.ys[idx];
      const d = Math.hypot(qx - px, qy - py);
      if (d < 0.01) continue;
      if (d > left) {
        qx = px + ((qx - px) * left) / d;
        qy = py + ((qy - py) * left) / d;
      }
      left -= d;
      ctx.lineTo(qx, qy);
      px = qx;
      py = qy;
    }
  }

  // 반딧불: 꽁무니가 빛나는 벌레 한 마리 + 날아온 길을 따라 굽는 꼬리. 단계가 오르면 몸과 꼬리가 커진다.
  // v0.29: 흰 빛점 셋을 겹쳐 더하던 것을 벌레 그림으로 바꿨다(무엇이 날아가는지 보이게)
  function paintFireflies(state) {
    const level = Math.min(5, Math.max(1, rxLevel(state, 'firefly') || 1));
    const color = rxFusedColor(state, 'firefly') || (sgInfused(state) ? '#ffcc22' : '#b8f04a');
    const P = vxPalette(color);
    const glow = glowSprite(color);
    const len = RX_TRAIL_LEN * RX_FLY_TRAIL[level - 1];
    const body = RX_FLY_BODY[level - 1];
    const size = 7 + body * 0.42; // 몸 폭 22~27(전에는 37~45: 주인공 키만 한 벌레 아홉 마리가 주인공을 덮었다)
    const pl = state.player;
    const off = shot => clamp((Math.hypot(shot.x - pl.x, shot.y - pl.y + 18) - 14) / 34, 0.2, 1); // 주인공 몸에 겹치면 옅게
    ctx.globalCompositeOperation = 'source-over';
    for (const [k, color2, w, alpha] of [[0.8, P[1], 3.4, 0.45], [0.62, P[2], 2.2, 0.85], [0.34, P[3], 1.2, 1]]) {
      ctx.strokeStyle = color2;
      ctx.lineWidth = w + (level >= 3 ? 0.5 : 0);
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      for (const shot of state.shots) {
        if (shot.from !== 'firefly' || off(shot) < 0.7) continue;
        const tr = trails.get(shot);
        if (tr && tr.n >= 2) trailPath(shot, tr, len * k);
      }
      ctx.stroke();
    }
    for (const shot of state.shots) {
      if (shot.from !== 'firefly') continue;
      const tr = trails.get(shot);
      const ph = tr ? tr.phase : 0;
      const pulse = 0.78 + 0.22 * Math.sin(clock * 22 + ph);
      ctx.globalCompositeOperation = 'screen';
      const clear = off(shot);
      ctx.globalAlpha = 0.72 * pulse * clear;
      ctx.drawImage(glow, shot.x - size * 1.15, shot.y - size * 1.15, size * 2.3, size * 2.3);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = clear;
      const left = shot.vx < 0;
      ctx.save();
      ctx.translate(shot.x, shot.y);
      ctx.rotate(Math.atan2(shot.vy, shot.vx) + (left ? Math.PI : 0));
      if (left) ctx.scale(-1, 1);
      ctx.drawImage(rxFlySprite(color, Math.sin(clock * 40 + ph) > 0 ? 1 : 0), -size, -size * 0.8, size * 2, size * 1.6);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // 도깨비 반딧불(진화): 푸른 도깨비불이 날아가는 쪽으로 머리를 두고 꼬리를 흩날린다(맞으면 펑 — fireflyBurst는 arsenalFx).
  function paintWisps(state) {
    ctx.globalCompositeOperation = 'screen';
    const gold = sgInfused(state); // v0.22 머금는 동안 금빛 도깨비불(미리 구운 금빛 변형)
    const wisp = rxWispSprite(gold);
    const glow = glowSprite(gold ? '#ffcc22' : '#5ff0ff');
    for (const shot of state.shots) {
      if (shot.from !== 'firefly') continue;
      const tr = trails.get(shot);
      if (tr && tr.n >= 2) {
        // v0.23 PM(오너 테스트 #4: 긴 청록 꼬리가 별똥별처럼 보여 적·적 탄을 가렸다): 꼬리 길이 ×1.4 → ×0.9, 굵기 7 → 4, 진하기 0.3 → 0.2
        ctx.beginPath();
        trailPath(shot, tr, RX_TRAIL_LEN * 0.9);
        ctx.globalAlpha = 0.2;
        ctx.strokeStyle = gold ? '#ffb000' : '#3a8cff';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.beginPath();
        trailPath(shot, tr, RX_TRAIL_LEN * 0.5);
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = gold ? '#fff4c0' : '#bff8ff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      const ph = tr ? tr.phase : 0;
      const flick = 0.85 + 0.15 * Math.sin(clock * 26 + ph);
      ctx.globalAlpha = 0.6; // v0.23 PM: 빛무리 0.8·26px → 0.6·20px
      ctx.drawImage(glow, shot.x - 10, shot.y - 10, 20, 20);
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(shot.x, shot.y);
      ctx.rotate(Math.atan2(shot.vy, shot.vx));
      ctx.scale(1, flick);
      ctx.drawImage(wisp, -20.4, -8.4, 28.8, 16.8);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function paintBolts(state) {
    const color = rxFusedColor(state, 'turret') || (sgInfused(state) ? 'gold' : 'fire');
    for (const shot of state.shots) if (shot.from === 'turret') vxDrawBolt(ctx, shot.x, shot.y, shot.vx, shot.vy, 5.2, color, 0.9);
    ctx.globalAlpha = 1;
  }

  // 불새 포탑 탄: 날개를 퍼덕이는 불새(두 장 번갈아) + 뒤로 길게 끌리는 불 꼬리
  function paintFirebirds(state) {
    ctx.globalCompositeOperation = 'screen';
    ctx.beginPath();
    for (const shot of state.shots) {
      if (shot.from !== 'phoenix') continue;
      const sp = Math.hypot(shot.vx, shot.vy) || 1;
      ctx.moveTo(shot.x - (shot.vx / sp) * 6, shot.y - (shot.vy / sp) * 6);
      ctx.lineTo(shot.x - (shot.vx / sp) * 26, shot.y - (shot.vy / sp) * 26);
    }
    ctx.globalAlpha = 0.4 * (1 - busy * 0.3);
    ctx.strokeStyle = '#ff4a1a';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#ffb45a';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    const frame = Math.floor(clock * 14) % 2;
    const bird = rxFirebirdSprite(frame);
    ctx.globalAlpha = 1;
    for (const shot of state.shots) {
      if (shot.from !== 'phoenix') continue;
      ctx.save();
      ctx.translate(shot.x, shot.y);
      ctx.rotate(Math.atan2(shot.vy, shot.vx));
      ctx.drawImage(bird, -17, -9, 26, 18);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // ── 폭발·입자 위: 지뢰 폭발 고리, 토템 불 고리, 망치 궤적, 번개 ──
  function drawFx(state) {
    let any = swing.on && swing.t < 0.22;
    for (const item of booms) any = any || item.on;
    for (const item of pulses) any = any || item.on;
    for (const item of zaps) any = any || item.on;
    if (!any) return;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const b of booms) if (b.on) paintBoom(b);
    for (const pu of pulses) if (pu.on) paintPulse(pu);
    if (swing.on && swing.t < 0.22) paintSwing(state);
    for (const z of zaps) if (z.on) paintZap(z);
    ctx.restore();
  }

  // 지뢰 폭발: 섬광 원판 + 퍼지는 고리. 줄불 지뢰는 고리가 두 겹(흰 금빛 안쪽 고리가 늦게 따라온다).
  function paintBoom(b) {
    const k = clamp(b.t / b.dur, 0, 1);
    const fade = 1 - k;
    if (k < 0.5) {
      // 섬광 원판
      ctx.globalAlpha = (1 - k / 0.5) * 0.7;
      const s = b.r * (0.75 + 0.4 * k);
      ctx.drawImage(glowSprite('#ffd27a', 128), b.x - s, b.y - 8 - s, s * 2, s * 2);
    }
    const rr = Math.max(1, b.r * easeOutCubic(Math.min(1, k * 1.7)));
    ctx.beginPath();
    ctx.arc(b.x, b.y, rr, 0, TAU);
    ctx.globalAlpha = 0.45 * fade;
    ctx.strokeStyle = '#ff6a2a';
    ctx.lineWidth = 12 * fade + 2;
    ctx.stroke();
    ctx.globalAlpha = 0.95 * fade;
    ctx.strokeStyle = '#fff0c0';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    if (b.kind === 'chain' && k > 0.12) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, Math.max(1, rr * 0.68), 0, TAU);
      ctx.globalAlpha = 0.8 * fade;
      ctx.strokeStyle = '#ffe08a';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  // 토템 불 고리: 둘레를 따라 불꽃 혀가 서서 퍼진다. 봉화대는 불꽃이 촘촘하고 크며 고리가 두 겹.
  function paintPulse(pu) {
    const k = clamp(pu.t / pu.dur, 0, 1);
    const fade = 1 - k;
    const beacon = pu.kind === 'beacon';
    const rr = lerp(14, pu.r, easeOutCubic(k));
    ctx.beginPath();
    ctx.arc(pu.x, pu.y, rr, 0, TAU);
    ctx.globalAlpha = 0.35 * fade;
    ctx.strokeStyle = '#ff5a1a';
    ctx.lineWidth = (beacon ? 18 : 14) * fade + 3;
    ctx.stroke();
    ctx.globalAlpha = 0.9 * fade;
    ctx.strokeStyle = '#ffc46a';
    ctx.lineWidth = 3;
    ctx.stroke();
    if (beacon) {
      ctx.beginPath();
      ctx.arc(pu.x, pu.y, rr * 0.8, 0, TAU);
      ctx.globalAlpha = 0.5 * fade;
      ctx.strokeStyle = '#fff0c0';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    const flame = rxFlameSprite();
    const n = (busy > 0.5 ? 8 : 12) + (beacon ? 6 : 0);
    ctx.globalAlpha = 0.85 * fade;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + pu.seed;
      const fx = pu.x + Math.cos(a) * rr;
      const fy = pu.y + Math.sin(a) * rr;
      const fh = (beacon ? 17 : 13) * (0.7 + 0.3 * rxHash(i, pu.seed)) * (0.55 + 0.45 * fade);
      const fw = fh * 0.62;
      rxPutFlame(ctx, flame, fx - fw / 2, fy - fh * 0.92, fw, fh);
    }
  }

  // 망치 궤적: 머리 위에서 앞쪽 땅까지 휘두른 호(망치 머리가 지난 자리)
  function paintSwing(state) {
    const pl = state.player;
    const dir = swing.dir;
    const gx = pl.x + dir * HERO_GRIP.x;
    const gy = pl.y + HERO_GRIP.y;
    const th0 = rxSwingAngle(0, dir);
    const th = rxSwingAngle(Math.min(swing.t, RX_SWING_HIT), dir);
    const fade = swing.t < RX_SWING_HIT ? 1 : clamp(1 - (swing.t - RX_SWING_HIT) / 0.15, 0, 1);
    if (fade <= 0.01) return;
    ctx.beginPath();
    ctx.arc(gx, gy, 29, th0, th, dir < 0);
    ctx.globalAlpha = 0.3 * fade;
    ctx.strokeStyle = '#ffb45a';
    ctx.lineWidth = 13;
    ctx.stroke();
    ctx.globalAlpha = 0.85 * fade;
    ctx.strokeStyle = '#fff0c0';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // 번개: 적의 머리 위에서 내리꽂히는 굵은 줄기, 이어서 적에서 적으로 짧은 전기(0.025초 간격으로 차례로 튄다).
  // 0.04초마다 꺾임이 바뀌어 지직거린다. 단계가 오르면 줄기가 굵다. 천둥 장판(진화)은 금빛.
  // 화면 위끝에서부터 그으면 장판마다 넷씩 치는 줄기가 등대와 하늘을 덮는다: 머리 위 210에서 시작한다
  function paintZap(z) {
    const pts = z.points;
    if (!pts) return;
    const t = z.t;
    const fade = t < 0.06 ? 1 : clamp(1 - (t - 0.06) / (z.dur - 0.06), 0, 1);
    const flick = Math.floor(t / 0.04);
    const w = (z.r >= 3 ? 1.25 : z.r >= 2 ? 1.12 : 1) * (0.45 + 0.55 * fade);
    const P = vxPalette(z.fire ? 'gold' : '#8a7cff');
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = Math.min(1, fade * 1.6);
    vxLightning(ctx, pts[0].x + (z.topX - pts[0].x) * 0.7, pts[0].y - 224, pts[0].x, pts[0].y - 14, 1.6 * w, 9 * w, z.seed + flick * 13, P, busy > 0.5 ? 0 : 1);
    for (let i = 1; i < pts.length; i++) {
      if (t < 0.025 * i) break;
      vxLightning(ctx, pts[i - 1].x, pts[i - 1].y - 14, pts[i].x, pts[i].y - 14, 4.4 * w, 4.4 * w, z.seed + i * 29 + flick * 7, P);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'screen';
  }

  return { reset, prewarm, handle, onKill, update, addLights, collect, drawItem, drawHero, drawRunner, drawUnder, drawWorld, drawShots, drawFx, killCauses };
}
