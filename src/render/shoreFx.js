// v0.33 갯마을의 물: 차오르고 밀려오고 빠지는 바다를 그린다(규칙 core/tide.js · 땅 높이 core/tideField.js · 물가 모양 waterPath.js).
// 이 마을의 규칙은 글보다 물이 먼저 보여야 한다: 갯골에 물이 차오르고, 흰 물마루가 섬 쪽으로 달려오고, 잠긴 자리는 발목이 보이지 않는다.
// 물은 땅 바로 위에 깔린다(인물 아래). 잠긴 인물 · 몹 · 사물은 발치에 물 접시를 덧그려 "물속에 섰다"로 읽히게 한다.
// v0.34 배를 모는 마을: 내가 모는 배(뱃전 · 탄 사람 · 뱃길 · 물보라)도 여기서 그린다(규칙 core/sail.js). 날치 떼 · 게 구멍 · 해파리 밭은 packFx.js에 맡긴다.
// 인터페이스(renderer.js scene.fx): reset · warm · handle · startDawn · update · drawUnder · wade(item) · drawSail · drawHopper · drawFloat(villager) · bob · collect · drawItem ·
//   drawFish · fishLift · drawFishGlow · addLights · drawOverDark · drawTop
import { SAIL, TIDE } from '../core/config.js';
import { TAU, clamp, lerp } from '../core/math.js';
import { SAIL_HERO, SAIL_SEATS, sailHulls } from '../core/sail.js';
import { nearestLand, tideHeight } from '../core/tideField.js';
import { isOnScreen } from './camera.js';
import { itCoinSprite } from './itemArt.js';
import { pwPearl } from './powerArt.js';
import { SA_FERRY_SEATS } from './shoreArt.js';
import { createWaterPath } from './waterPath.js';
import { createPackFx } from './packFx.js';

const SH_LOW = 0.075; // 썰물에도 갯골 바닥에는 물이 남아 있다(걷는 데는 지장 없다)
const SH_COLORS = Object.freeze({
  calm: { shallow: 'rgba(58,142,172,0.52)', deep: 'rgba(26,88,136,0.56)', abyss: 'rgba(14,48,96,0.55)', glint: '#bfeaf4', foam: '#eefafa', face: '#2f88ac', wade: 'rgba(66,150,178,0.72)' },
  wind: { shallow: 'rgba(112,142,112,0.5)', deep: 'rgba(62,96,84,0.58)', abyss: 'rgba(34,58,56,0.55)', glint: '#dfe8c4', foam: '#f6f5e2', face: '#6f8f78', wade: 'rgba(112,142,112,0.72)' },
  star: { shallow: 'rgba(96,104,222,0.5)', deep: 'rgba(58,54,172,0.58)', abyss: 'rgba(32,28,118,0.55)', glint: '#d8d0ff', foam: '#f2efff', face: '#5f5cd0', wade: 'rgba(100,106,220,0.7)' },
  dim: { shallow: 'rgba(76,98,114,0.52)', deep: 'rgba(38,52,66,0.62)', abyss: 'rgba(18,26,36,0.6)', glint: '#a9bac6', foam: '#dbe4ea', face: '#4c6272', wade: 'rgba(78,100,116,0.74)' },
  moon: { shallow: 'rgba(140,80,126,0.5)', deep: 'rgba(88,42,92,0.6)', abyss: 'rgba(48,20,60,0.56)', glint: '#eec4dc', foam: '#fbeaf2', face: '#8a4a80', wade: 'rgba(138,82,126,0.72)' },
});
const SH_TILE = 260; // 물결 무늬 한 장이 덮는 월드 크기
let shPearl = null; // 튀어 오르는 진주 한 알
function shPearlSprite() {
  if (shPearl) return shPearl;
  shPearl = document.createElement('canvas');
  shPearl.width = shPearl.height = 48;
  const g = shPearl.getContext('2d');
  g.scale(4, 4);
  pwPearl(g, 6, 6, 4.4);
  return shPearl;
}

// 잔물결 무늬: 끝이 가는 초승달 물결을 흩뿌린 한 장(가장자리가 이어진다)
const shGlints = new Map();
function shGlintTile(color) {
  if (shGlints.has(color)) return shGlints.get(color);
  const px = 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SH_TILE * px;
  const g = canvas.getContext('2d');
  g.scale(px, px);
  g.fillStyle = color;
  const wave = (x, y, l, h) => {
    g.beginPath();
    g.moveTo(x - l, y + h * 0.4);
    g.quadraticCurveTo(x - l * 0.4, y - h * 1.1, x, y - h * 0.1);
    g.quadraticCurveTo(x + l * 0.4, y - h * 1.2, x + l, y + h * 0.3);
    g.quadraticCurveTo(x + l * 0.42, y - h * 0.5, x, y + h * 0.55);
    g.quadraticCurveTo(x - l * 0.42, y - h * 0.4, x - l, y + h * 0.4);
    g.fill();
  };
  for (let i = 0; i < 30; i++) {
    const r = k => { const v = Math.sin(i * 91.7 + k * 47.3) * 9631.7; return v - Math.floor(v); };
    const x = r(1) * SH_TILE;
    const y = ((i + r(2) * 0.8) / 30) * SH_TILE;
    const l = 7 + r(3) * 15;
    g.globalAlpha = 0.3 + r(4) * 0.55;
    for (const ox of [-SH_TILE, 0, SH_TILE]) for (const oy of [-SH_TILE, 0, SH_TILE]) if (x + ox > -30 && x + ox < SH_TILE + 30 && y + oy > -12 && y + oy < SH_TILE + 12) wave(x + ox, y + oy, l, 2.2 + r(5) * 2);
  }
  shGlints.set(color, canvas);
  return canvas;
}

// 물마루의 거품 한 송이: 동그란 거품 여럿이 뭉친 모양(아래는 물빛 그늘)
const shPuffs = new Map();
function shPuffSprite(step) {
  if (shPuffs.has(step)) return shPuffs.get(step);
  const C = SH_COLORS[step] || SH_COLORS.calm;
  const px = 3;
  const canvas = document.createElement('canvas');
  canvas.width = 32 * px;
  canvas.height = 24 * px;
  const g = canvas.getContext('2d');
  g.scale(px, px);
  const balls = [[8, 13, 6], [16, 9, 7.4], [24, 13, 5.8], [12, 16, 5], [20, 16, 5.2]];
  const blob = (dx, dy, k, color) => { g.fillStyle = color; g.beginPath(); for (const [x, y, r] of balls) { g.moveTo(x + dx + r * k, y + dy); g.arc(x + dx, y + dy, r * k, 0, TAU); } g.fill(); };
  blob(0, 0.6, 1.14, 'rgba(14,26,54,0.55)');
  blob(0, 0, 1, C.glint);
  blob(-0.6, -1.5, 0.86, C.foam);
  shPuffs.set(step, canvas);
  return canvas;
}

export function createShoreWater() {
  const maker = createWaterPath();
  let key = '';
  let full = null; // 물이 덮은 자리
  let deep = null;
  let abyss = null;
  let band = null; // 물마루가 지나간 안쪽
  let patterns = null;
  let patternKey = '';
  const edge = [];

  // level 0~1의 물을 그린다. wave = 물마루가 도는 중
  function draw(target, camera, level, clock, step, wave = false) {
    const C = SH_COLORS[step] || SH_COLORS.calm;
    const halfW = camera.viewW / 2 + 26;
    const halfH = camera.viewH / 2 + 26;
    const [l, t, r, b] = [camera.x - halfW, camera.y - halfH, camera.x + halfW, camera.y + halfH];
    const moved = maker.frame(l, t, r, b);
    // 물가가 숨 쉬듯 오르내린다
    const sway = wave ? 0 : Math.round(Math.sin(clock * 1.5) * 3) * 0.004 * Math.min(1, level * 6);
    const at = Math.min(1, level + sway);
    const next = `${at.toFixed(3)}|${wave ? 1 : 0}`;
    if (moved || next !== key) {
      key = next;
      full = maker.trace(at, edge);
      deep = maker.trace(at - 0.15);
      abyss = maker.trace(at - 0.42);
      band = wave ? maker.trace(at - TIDE.band) : null;
    }
    if (patternKey !== step) {
      patternKey = step;
      patterns = [target.createPattern(shGlintTile(C.glint), 'repeat'), target.createPattern(shGlintTile(C.glint), 'repeat')];
    }
    target.save();
    target.lineJoin = 'round';
    target.lineCap = 'round';
    // 물가의 젖은 땅
    target.strokeStyle = 'rgba(20,20,44,0.3)';
    target.lineWidth = 11;
    target.stroke(full);
    target.fillStyle = C.shallow;
    target.fill(full, 'evenodd');
    target.fillStyle = C.deep;
    target.fill(deep, 'evenodd');
    target.fillStyle = C.abyss;
    target.fill(abyss, 'evenodd');
    // 반짝이는 잔물결 두 겹이 엇갈려 흐른다
    patterns.forEach((pattern, i) => {
      const k = i ? 0.82 : 0.5;
      const m = new DOMMatrix();
      m.translateSelf(clock * (i ? -5 : 8) + Math.sin(clock * 0.6 + i) * 5, clock * (i ? 3.4 : 2.2));
      m.scaleSelf(k, k * (i ? 0.9 : 1));
      pattern.setTransform(m);
      target.globalAlpha = i ? 0.17 : 0.34;
      target.fillStyle = pattern;
      target.fill(i ? deep : full, 'evenodd');
    });
    // 거품: 넓고 옅은 띠 위에 끊어진 흰 줄
    target.strokeStyle = C.foam;
    target.globalAlpha = 0.26;
    target.lineWidth = 7.5;
    target.stroke(full);
    target.globalAlpha = 0.8;
    target.lineWidth = 2;
    target.setLineDash([58, 9, 21, 6, 83, 13, 12, 8]);
    target.lineDashOffset = -clock * 6;
    target.stroke(full);
    target.globalAlpha = 0.45;
    target.lineWidth = 3.6;
    target.setLineDash([17, 71, 33, 49]);
    target.lineDashOffset = clock * 4;
    target.stroke(full);
    target.setLineDash([]);
    if (band) {
      // 물마루: 서 있는 물의 앞면(어두운 청록) 위로 흰 마루가 한 뼘 솟는다
      const crest = new Path2D(full);
      crest.addPath(band);
      target.globalAlpha = 0.5;
      target.strokeStyle = '#0c1430';
      target.lineWidth = 9;
      target.stroke(full);
      target.globalAlpha = 0.95;
      target.fillStyle = C.face;
      target.fill(crest, 'evenodd');
      // 물마루 뒤로 끌리는 거품 줄
      target.strokeStyle = C.foam;
      target.globalAlpha = 0.34;
      target.lineWidth = 6;
      target.setLineDash([22, 14, 9, 20]);
      target.lineDashOffset = clock * 60;
      target.stroke(band);
      target.setLineDash([]);
      target.globalAlpha = 1;
      const puff = shPuffSprite(step);
      const [hw, hh] = [camera.viewW / 2 + 20, camera.viewH / 2 + 20];
      for (let i = 0; i < edge.length; i += 2) {
        const x = edge[i];
        const y = edge[i + 1];
        if (Math.abs(x - camera.x) > hw || Math.abs(y - camera.y) > hh) continue;
        const k = 0.8 + 0.42 * Math.abs(Math.sin(x * 0.37 + y * 0.61)) + 0.12 * Math.sin(clock * 13 + i);
        target.drawImage(puff, x - 16 * k, y - 17 * k, 32 * k, 24 * k);
      }
    }
    target.restore();
  }
  return { draw, edge, maker };
}

// 발치에 덧그리는 물 접시: 물빛 타원 위에 흰 물테
const shWade = new Map();
function shWadeSprite(step) {
  if (shWade.has(step)) return shWade.get(step);
  const C = SH_COLORS[step] || SH_COLORS.calm;
  const px = 3;
  const canvas = document.createElement('canvas');
  canvas.width = 72 * px;
  canvas.height = 34 * px;
  const g = canvas.getContext('2d');
  g.scale(px, px);
  g.translate(36, 17);
  g.fillStyle = C.wade;
  g.beginPath();
  g.ellipse(0, 1, 26, 10, 0, 0, TAU);
  g.fill();
  g.lineCap = 'round';
  g.strokeStyle = C.foam;
  for (const [rx, ry, w, a, cuts] of [[26, 10, 2.4, 0.95, [[0.1, 1.2], [1.5, 2.7], [3.1, 4.4], [4.8, 6.1]]], [32, 13.4, 1.4, 0.5, [[0.5, 1.7], [2.2, 3.2], [3.9, 5.6]]]]) {
    g.lineWidth = w;
    g.globalAlpha = a;
    for (const [a0, a1] of cuts) { g.beginPath(); g.ellipse(0, 1, rx, ry, 0, a0, a1); g.stroke(); }
  }
  shWade.set(step, canvas);
  return canvas;
}
let shArrow = null;
function shArrowSprite() {
  if (shArrow) return shArrow;
  const px = 3;
  shArrow = document.createElement('canvas');
  shArrow.width = 44 * px;
  shArrow.height = 40 * px;
  const g = shArrow.getContext('2d');
  g.scale(px, px);
  g.translate(20, 20);
  const path = () => { g.beginPath(); g.moveTo(18, 0); g.lineTo(0, -15); g.lineTo(2, -6); g.lineTo(-14, -5); g.lineTo(-14, 5); g.lineTo(2, 6); g.lineTo(0, 15); g.closePath(); };
  g.lineJoin = 'round';
  path();
  g.strokeStyle = '#0c1c2c';
  g.lineWidth = 6;
  g.stroke();
  g.fillStyle = '#7ff0d8';
  g.fill();
  g.save();
  path();
  g.clip();
  g.fillStyle = '#d9fff4';
  g.fillRect(-16, -16, 40, 13);
  g.restore();
  return shArrow;
}

export function createShoreFx({ ctx, camera, particles, sprites, stepOf }) {
  const water = createShoreWater();
  const land = createWaterPath();
  let landPath = null;
  let clock = 0;
  let spray = 0;
  const shore = { x: 0, y: 0 };
  let point = 0; // 화살표가 떠 있는 정도(0~1)
  let pointAt = 0;
  const opened = new Map(); // 조개 id → 연 때
  const packs = createPackFx({ ctx, camera, particles, sprites, colorOf: () => SH_COLORS[stepOf()] || SH_COLORS.calm });

  const tideOf = state => (state && state.tide) || null;
  const levelOf = tide => Math.max(SH_LOW, tide ? tide.level : 0);
  const wetNow = (tide, x, y) => tide && tide.level > TIDE.warnLevel && tideHeight(x, y) < tide.level - TIDE.shallow * 0.5;

  function splash(x, y, n, power) {
    const C = SH_COLORS[stepOf()] || SH_COLORS.calm;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2;
      const v = (60 + Math.random() * 90) * power;
      particles.spawn({ kind: 'shard', x: x + (Math.random() - 0.5) * 18, y: y + (Math.random() - 0.5) * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gravity: 320, drag: 0.6, size: 1.6 + Math.random() * 2.2, life: 0.5 + Math.random() * 0.25, color: Math.random() < 0.5 ? C.foam : C.glint, spin: 3, additive: false, alpha: 0.95 });
    }
  }

  // ── 떠내려온 배(core/driftBoat.js) ── 배 안쪽 → 탄 사람(뒷줄 · 앞줄) → 앞쪽 옆구리 → 물테 차례로 그린다
  let boatPulse = -10; // 마지막으로 뛰어내린 때(배가 들썩인다)
  let boatGlow = 0; // 옆에 붙어 있는 정도(0~1)
  const boatOf = state => (state && state.event && state.event.boat) || null;
  function drawBoat(boat, state) {
    const C = SH_COLORS[stepOf()] || SH_COLORS.calm;
    const tide = tideOf(state);
    const afloat = tide && tide.level > TIDE.warnLevel * 0.4 && !boat.aground;
    const kick = Math.max(0, 1 - (clock - boatPulse) / 0.4);
    const bob = afloat ? Math.sin(clock * 1.9) * 1.8 : 0;
    const tilt = afloat ? Math.sin(clock * 1.25) * 0.028 + kick * 0.05 * Math.sin(clock * 22) : 0.055;
    const x = boat.x;
    const y = boat.y + bob + kick * 2;
    // 배가 지나온 물살
    if (afloat) {
      ctx.save();
      ctx.strokeStyle = C.foam;
      ctx.lineCap = 'round';
      for (const [oy, len, w, a] of [[-3, 54, 2.6, 0.5], [6, 74, 2.2, 0.38], [13, 46, 1.8, 0.26]]) {
        const sway = Math.sin(clock * 2.4 + oy) * 3;
        ctx.globalAlpha = a;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(x - boat.dir * 62, boat.y + oy);
        ctx.quadraticCurveTo(x - boat.dir * (62 + len * 0.5), boat.y + oy + 4 + sway, x - boat.dir * (62 + len), boat.y + oy + 1);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt * boat.dir);
    ctx.scale(boat.dir, 1);
    sprites.draw(ctx, 'ferry', 0, 0, { variant: 0 });
    for (let seat = 0; seat < SA_FERRY_SEATS.length; seat++) {
      const villager = boat.riders.find(item => item.seat === seat);
      if (!villager) continue;
      const [sx, sy] = SA_FERRY_SEATS[seat];
      const wave = boat.near || Math.sin(clock * 0.9 + seat * 2.4) > 0.3; // 손을 흔들어 부른다
      sprites.draw(ctx, 'villager', sx, sy, { time: clock * (boat.near ? 1.5 : 1) + seat * 0.41, moving: false, variant: villager.variant, pose: wave ? 'cheer' : 'idle', lit: true, air: true, flip: (seat % 2 === 0) !== (boat.dir < 0) });
    }
    sprites.draw(ctx, 'ferry', 0, 0, { variant: 1 });
    ctx.restore();
    if (afloat) {
      const beat = 1 + Math.sin(clock * 2.3) * 0.03;
      ctx.globalAlpha = 0.85;
      ctx.drawImage(shWadeSprite(stepOf()), x - 92 * beat, boat.y - 14, 184 * beat, 34);
      ctx.globalAlpha = 1;
    }
  }
  // 옆에 있는 동안 뱃머리에서 던져 준 밧줄이 손까지 이어진다: 여기 있으면 내린다는 뜻
  function drawRope(boat, state) {
    if (boatGlow <= 0.02) return;
    const { player } = state;
    const side = player.x > boat.x ? 1 : -1;
    const [ax, ay] = [boat.x + side * 44, boat.y - 30];
    const [bx, by] = [player.x, player.y - 17];
    const sag = 12 + Math.sin(clock * 3) * 2;
    ctx.save();
    ctx.globalAlpha = boatGlow;
    ctx.lineCap = 'round';
    for (const [width, color] of [[4.6, 'rgba(24,16,30,0.85)'], [2.4, '#e6cf98']]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo((ax + bx) / 2, Math.max(ay, by) + sag, bx, by);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ── 내가 모는 배(core/sail.js) ── 배 안쪽 → 탄 사람 → 주인공(뱃머리) → 앞쪽 옆구리 → 물테. 여섯이 넘으면 뒤에 달린 배도 같은 그림이다
  let ramKick = -10; // 마지막으로 들이받은 때(배가 덜컹인다)
  let shockAt = -10; // 해파리에 감전된 때(배가 부르르 떤다)
  let wakePuff = 0;
  const wakeLine = []; // 뱃길 한쪽 물결의 점들(x, y, 간 방향), 매 프레임 다시 쓴다
  function drawHull(x, y, dir, lean, riders, hero, afloat, order = 0) {
    const shock = Math.max(0, 1 - (clock - shockAt) / 0.7);
    const kick = Math.max(0, 1 - (clock - boatPulse) / 0.4) + Math.max(0, 1 - (clock - ramKick) / 0.3) * 1.2 + shock * 1.5;
    if (shock > 0) x += Math.sin(clock * 74) * 2.6 * shock;
    const bob = afloat ? Math.sin(clock * 2.3 + order * 1.7) * 1.7 : 0;
    const tilt = afloat ? Math.sin(clock * 1.6 + order) * 0.022 + lean + kick * 0.05 * Math.sin(clock * 24) : 0.05;
    ctx.save();
    ctx.translate(x, y + bob + kick * 1.5);
    ctx.rotate(tilt * dir);
    ctx.scale(dir, 1);
    sprites.draw(ctx, 'ferry', 0, 0, { variant: 0 });
    ctx.restore();
    // 사람은 뒤집지 않고 제자리에 세운다
    for (const { villager, seat } of riders) {
      const [sx, sy] = SAIL_SEATS[seat];
      const cheer = clock - ramKick < 0.9 || Math.sin(clock * 0.8 + seat * 2.1) > 0.7;
      sprites.draw(ctx, villager.kid ? 'kid' : 'villager', x + sx * dir, y + sy + bob - lean * sx * dir * 0.8, { time: clock * 1.3 + seat * 0.41, moving: false, variant: villager.variant, named: villager.named, pose: cheer ? 'cheer' : 'idle', lit: true, air: true, flip: villager.facing < 0, scale: villager.kid ? 0.75 : 1 });
    }
    if (hero) hero(x + SAIL_HERO[0] * dir, y + SAIL_HERO[1] + bob);
    ctx.save();
    ctx.translate(x, y + bob + kick * 1.5);
    ctx.rotate(tilt * dir);
    ctx.scale(dir, 1);
    sprites.draw(ctx, 'ferry', 0, 0, { variant: 1 });
    ctx.restore();
    if (afloat) {
      const beat = 1 + Math.sin(clock * 2.3 + order) * 0.03;
      ctx.globalAlpha = 0.85;
      ctx.drawImage(shWadeSprite(stepOf()), x - 88 * beat, y - 13, 176 * beat, 33);
      ctx.globalAlpha = 1;
    }
  }
  function drawSailRow(state, hero) {
    const { sail, player, line } = state;
    const hulls = sailHulls(state);
    // 배에 막 오를 때는 세워 둔 자리에서 미끄러져 온다
    const slide = sail.from ? clamp((state.t - sail.at) / 0.3, 0, 1) : 1;
    const rows = hulls.map((hull, n) => ({ ...hull, n, riders: [] }));
    line.forEach((villager, i) => { if (villager.aboard) rows[Math.floor(i / SAIL.seats)].riders.push({ villager, seat: i % SAIL.seats }); });
    if (slide < 1) { rows[0].x = lerp(sail.from.x, player.x, slide); rows[0].y = lerp(sail.from.y, player.y, slide); }
    const lean = clamp(player.vy / SAIL.speed, -1, 1) * 0.13 - clamp(sail.v / SAIL.speed, 0, 1) * 0.045;
    // 뗏목을 잇는 밧줄
    ctx.save();
    ctx.lineCap = 'round';
    for (let n = 1; n < rows.length; n++) {
      const a = rows[n - 1];
      const b = rows[n];
      for (const [width, color] of [[4.4, 'rgba(24,16,30,0.8)'], [2.2, '#e6cf98']]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(a.x - a.dir * 60, a.y - 18);
        ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + 4, b.x + b.dir * 62, b.y - 24);
        ctx.stroke();
      }
    }
    ctx.restore();
    for (const row of [...rows].sort((a, b) => a.y - b.y)) drawHull(row.x, row.y, row.dir, row.n ? lean * 0.5 : lean, row.riders, row.n ? null : hero, true, row.n);
  }
  // 뱃길: 지나온 길을 따라 벌어지며 옅어지는 물거품 두 줄과 가운데 거품
  function drawWake(state) {
    const { sail, trail } = state;
    if (!sail || !sail.on || trail.length < 8) return;
    const C = SH_COLORS[stepOf()] || SH_COLORS.calm;
    const strong = clamp((sail.v - 60) / 200, 0, 1);
    if (strong <= 0.02) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = C.foam;
    const n = trail.length;
    const reach = Math.min(n - 3, 74);
    // 배 바로 뒤의 흰 거품길
    for (let i = 5; i < reach * 0.62; i += 3) {
      const p = trail[n - 1 - i];
      const k = 1 - i / (reach * 0.62);
      ctx.globalAlpha = strong * k * 0.34;
      ctx.lineWidth = 8 + (1 - k) * 22 + Math.sin(clock * 9 + i) * 2;
      const q = trail[Math.max(0, n - 4 - i)];
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
    // 양옆으로 벌어지는 물결: 길의 방향을 넓게 고르고, 점 사이의 가운데를 잇는 곡선으로 그어 급하게 돌아도 각지지 않는다
    ctx.lineCap = 'butt';
    for (const side of [-1, 1]) {
      let count = 0;
      for (let i = 6; i <= reach; i += 4, count++) {
        const p = trail[n - 1 - i];
        const ahead = trail[Math.min(n - 1, n - 1 - i + 7)];
        const behind = trail[Math.max(0, n - 1 - i - 7)];
        const dx = ahead.x - behind.x;
        const dy = ahead.y - behind.y;
        const d = Math.hypot(dx, dy) || 1;
        const w = 13 + i * 0.62 + Math.sin(clock * 5 + i * 0.6) * 1.4;
        const at = count * 4;
        wakeLine[at] = p.x - (dy / d) * w * side;
        wakeLine[at + 1] = p.y + (dx / d) * w * side * 0.72;
        wakeLine[at + 2] = dx / d;
        wakeLine[at + 3] = dy / d;
      }
      for (let c = 1; c < count - 1; c++) {
        const at = c * 4;
        const x0 = wakeLine[at - 4]; const y0 = wakeLine[at - 3];
        const x1 = wakeLine[at]; const y1 = wakeLine[at + 1];
        const x2 = wakeLine[at + 4]; const y2 = wakeLine[at + 5];
        // 안쪽으로 접힌 물결(뒤로 가야 할 선이 앞으로 간다)은 긋지 않는다
        if ((x2 - x0) * wakeLine[at + 2] + (y2 - y0) * wakeLine[at + 3] > -6) continue;
        const k = 1 - c / (count - 1);
        ctx.globalAlpha = strong * k * 0.78;
        ctx.lineWidth = 1.4 + k * 4.4;
        ctx.beginPath();
        ctx.moveTo((x0 + x1) / 2, (y0 + y1) / 2);
        ctx.quadraticCurveTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 여덟 모 반짝임 하나(열 수 있는 것)
  function glint(x, y, size, twinkle, k) {
    if (twinkle < 0.1) return;
    const r = size * twinkle;
    ctx.globalAlpha = k * twinkle;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const q = i % 2 ? r * 0.2 : r; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    ctx.closePath();
    ctx.fill();
  }

  // 얻은 엽전: 동전과 "+3"이 나란히 떠오른다
  function gain(x, y, coins, delay) {
    const same = { y, vy: -26, life: 1, additive: false, delay, lift: 18 };
    particles.spawn({ ...same, kind: 'image', image: itCoinSprite(), x: x - 13, size: 8, endSize: 8 });
    particles.spawn({ ...same, kind: 'text', text: `+${coins}`, x: x + 7, size: 17, color: '#ffe27a' });
  }

  return {
    reset() { opened.clear(); point = 0; spray = 0; boatPulse = -10; boatGlow = 0; ramKick = -10; shockAt = -10; packs.reset(); },
    warm: packs.warm,
    drawFish: packs.drawFish,
    fishLift: packs.fishLift,
    drawFishGlow: packs.drawFishGlow,
    startDawn() { point = 0; },
    handle(event, state) {
      if (event.type === 'enemyKilled' && event.cause === 'tide') splash(event.x, event.y, 5, 0.9);
      if (event.type === 'boatHop') { boatPulse = clock; splash(event.x, event.y + 6, 5, 0.7); return true; }
      if (event.type === 'shipSting') shockAt = clock;
      if (packs.handle(event, state)) return true;
      if (event.type === 'tideRide') { // 물마루가 배를 들어 올려 밀어 준다
        splash(event.x, event.y, 22, 1.5);
        particles.spawn({ kind: 'ring', x: event.x, y: event.y, size: 26, endSize: 96, life: 0.5, color: '#eefafa', width: 5, additive: false });
        return true;
      }
      if (event.type === 'starSplash') { // 바다에 떨어진 별: 물기둥이 솟고 물결이 퍼진다
        splash(event.x, event.y, 26, 1.9);
        for (let i = 0; i < 2; i++) particles.spawn({ kind: 'ring', x: event.x, y: event.y, size: 20 + i * 26, endSize: event.r * (0.72 + i * 0.28), life: 0.55 + i * 0.12, color: i ? '#cfe6ff' : '#fff6dc', width: 6 - i * 2, additive: false, delay: i * 0.08 });
        return true;
      }
      if (event.type === 'ram') { // 뱃머리에서 튀는 물
        ramKick = clock;
        for (let i = 0; i < 9 + event.count * 3; i++) {
          const a = Math.atan2(event.dy, event.dx) + (Math.random() - 0.5) * 2.2;
          const v = 90 + Math.random() * 170;
          particles.spawn({ kind: 'shard', x: event.x, y: event.y - 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - 60, gravity: 300, drag: 0.7, size: 2 + Math.random() * 3, life: 0.5, color: Math.random() < 0.6 ? '#eefafa' : '#bfeaf4', spin: 4, additive: false });
        }
        return true;
      }
      if (event.type === 'tideBoss') { splash(event.x, event.y, 26, 1.7); return true; }
      if (event.type === 'jarOpen') { // 깨진 조각이 튄다
        for (let i = 0; i < 9; i++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
          const v = 80 + Math.random() * 90;
          particles.spawn({ kind: 'shard', x: event.x, y: event.y - 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gravity: 420, drag: 0.8, spin: 8, size: 2.4 + Math.random() * 2, life: 0.5 + Math.random() * 0.2, color: i % 3 ? '#b8735a' : '#f2e6cc', additive: false });
        }
      }
      if (event.type === 'shellOpen' || event.type === 'jarOpen') {
        if (event.type === 'shellOpen') opened.set(event.id, clock);
        splash(event.x, event.y - 4, 7, 0.7);
        if (event.coins) {
          particles.spawn({ kind: 'image', image: shPearlSprite(), x: event.x, y: event.y - 10, vy: -125, gravity: 210, size: 9, endSize: 8, life: 0.8, additive: false });
          gain(event.x, event.y - 44, event.coins, 0.18);
        }
      }
      // 물마루에 쓸어 보낸 값(tideHaul)과 떼를 가르며 들이받은 값(ramCombo): 몇 마리인지와 진주를 주인공 머리 위에
      if ((event.type === 'tideHaul' || event.type === 'ramCombo') && state) {
        const { x, y } = state.player;
        particles.spawn({ kind: 'text', text: `${event.count}마리 처치!`, x, y: y - 92, vy: -12, size: 21, life: 1.7, color: '#c8f6ff', additive: false });
        for (let i = 0; i < event.pearls; i++) particles.spawn({ kind: 'image', image: shPearlSprite(), x: x + (i - (event.pearls - 1) / 2) * 15, y: y - 60, vy: -110, gravity: 230, size: 8, endSize: 7, life: 0.85, additive: false, delay: i * 0.05 });
        gain(x, y - 62, event.coins, 0.35);
      }
      return false;
    },
    update(dt, state) {
      clock += dt;
      packs.update(dt, state);
      const tide = tideOf(state);
      if (!tide) return;
      const boat = boatOf(state);
      boatGlow = clamp(boatGlow + (boat && boat.near && state.phase === 'playing' ? dt * 5 : -dt * 5), 0, 1);
      const { player } = state;
      const danger = !state.sail && state.phase === 'playing' && ((tide.phase === 'warn' && tideHeight(player.x, player.y) < 1) || (tide.phase === 'wave' || tide.phase === 'high') && wetNow(tide, player.x, player.y));
      point = clamp(point + (danger ? dt * 4 : -dt * 5), 0, 1);
      if (danger) {
        nearestLand(player.x, player.y, 8, shore);
        const want = Math.atan2(shore.y - player.y, shore.x - player.x);
        const turn = Math.atan2(Math.sin(want - pointAt), Math.cos(want - pointAt));
        pointAt += turn * Math.min(1, dt * 10);
      }
      // 빠르게 몰 때 뱃머리에서 갈라지는 물
      const sail = state.sail;
      if (sail && sail.on && sail.v > 150 && dt > 0) {
        wakePuff += dt * (sail.v - 110) * 0.16;
        const ux = player.vx / sail.v;
        const uy = player.vy / sail.v;
        while (wakePuff >= 1) {
          wakePuff -= 1;
          const side = Math.random() < 0.5 ? -1 : 1;
          particles.spawn({ kind: 'shard', x: player.x + ux * 58 - uy * side * 9, y: player.y + uy * 22 + ux * side * 6 - 2, vx: ux * 40 - uy * side * (60 + Math.random() * 50), vy: uy * 40 + ux * side * (45 + Math.random() * 40) - 46, gravity: 260, drag: 0.6, size: 1.6 + Math.random() * 2.6, life: 0.42, color: Math.random() < 0.65 ? '#eefafa' : '#bfeaf4', spin: 3, additive: false, alpha: 0.95 });
        }
      }
      // 물마루에서 튀는 물보라
      if (tide.phase !== 'wave' || !(dt > 0)) return;
      spray += dt * 90;
      const { edge } = water;
      while (spray >= 1) {
        spray -= 1;
        if (!edge.length) continue;
        const i = Math.floor((Math.random() * edge.length) / 2) * 2;
        if (!isOnScreen(camera, edge[i], edge[i + 1], 6)) continue;
        const C = SH_COLORS[stepOf()] || SH_COLORS.calm;
        particles.spawn({ kind: 'shard', x: edge[i], y: edge[i + 1] - 7, vx: (Math.random() - 0.5) * 70, vy: -50 - Math.random() * 80, gravity: 260, drag: 0.5, size: 1.6 + Math.random() * 2.4, life: 0.55, color: Math.random() < 0.6 ? C.foam : C.glint, spin: 3, additive: false, alpha: 0.95 });
      }
    },
    drawUnder(state) {
      const tide = tideOf(state);
      water.draw(ctx, camera, levelOf(tide), clock, stepOf(), Boolean(tide) && tide.phase === 'wave');
      if (state && state.sail) drawWake(state);
      if (state) packs.drawUnder(state);
    },
    // 몸을 그린 바로 뒤: 물에 선 것의 발치를 물로 덮는다
    wade(item, state) {
      const tide = tideOf(state);
      if (!tide || tide.level <= TIDE.warnLevel) return;
      const { type, ref } = item;
      if ((type === 5 || type === 7) && state.sail && state.sail.on) return;
      let w = 0;
      if (type === 1) w = ref.kind === 'tiderock' ? 19 : ref.kind === 'stake' && !ref.variant ? 8 : ref.kind === 'pots' ? 19 : ref.kind === 'fhouse' ? 36 : 0;
      else if (type === 5 || type === 7) w = 15;
      else if (type === 8) w = ref.airborne || ref.midboss || ref.kind === 'owl' || ref.kind === 'bat' || ref.look === 'clam' || ref.look === 'jelly' || ref.look === 'fish' || ref.hatchUntil > state.t ? 0 : (ref.r || 11) * 1.35;
      if (!w || !wetNow(tide, ref.x, ref.y)) return;
      const k = w / 26;
      const beat = 1 + Math.sin(clock * 3 + ref.x * 0.05) * 0.05;
      if (type === 1) ctx.globalAlpha = 0.55; // 사물의 물테는 옅게: 눈은 사람과 몹을 따라가야 한다
      ctx.drawImage(shWadeSprite(stepOf()), ref.x - 36 * k * beat, ref.y - 19 * k, 72 * k * beat, 34 * k);
      ctx.globalAlpha = 1;
    },
    drawSail(state, hero) { drawSailRow(state, hero); },
    drawHopper(ref) { // 배로 뛰어오르는 사람
      const k = clamp(ref.hopK || 0, 0, 1);
      sprites.draw(ctx, ref.kid ? 'kid' : 'villager', ref.x, ref.y - Math.sin(k * Math.PI) * 30, { time: clock * 1.6 + ref.id * 0.37, moving: false, variant: ref.variant, named: ref.named, pose: 'cheer', lit: true, air: true, flip: ref.facing < 0, scale: ref.kid ? 0.75 : 1 });
    },
    // 물에 뜬 사람: 허리 아래는 잠기고 나무토막을 붙잡고 있다. 그렸으면 true
    drawFloat(ref) {
      if (!ref.wet || ref.seal || ref.nest) return false;
      const bob = Math.sin(clock * 2.2 + ref.id) * 1.6;
      const y = ref.y + bob;
      ctx.save();
      ctx.beginPath();
      ctx.rect(ref.x - 40, y - 70, 80, 71);
      ctx.clip();
      const look = { time: clock * 1.2 + ref.id * 0.37, moving: false, variant: ref.variant, named: ref.named, pose: 'cheer', lit: false, air: true, flip: ref.id % 2 === 1 };
      sprites.draw(ctx, ref.kid ? 'kid' : 'villager', ref.x, y + 13, ref.kid ? { ...look, scale: 0.75 } : look);
      ctx.restore();
      ctx.save();
      ctx.translate(ref.x, y + 1);
      ctx.rotate(Math.sin(clock * 1.7 + ref.id) * 0.09);
      sprites.draw(ctx, 'driftwood', 0, 0, {});
      ctx.restore();
      ctx.drawImage(shWadeSprite(stepOf()), ref.x - 27, y - 5, 54, 25);
      return true;
    },
    // 물에 뜬 배는 물결에 까닥인다(배가 아니거나 바닥에 얹혀 있으면 0)
    bob(prop, state) {
      const tide = tideOf(state);
      if ((prop.kind !== 'boat' && prop.kind !== 'mast') || prop.variant === 2 || !tide || tide.level <= TIDE.warnLevel) return 0;
      const deep = clamp((tide.level - tideHeight(prop.x, prop.y)) * 4, 0, 1);
      return deep;
    },
    collect(push, state) {
      const tide = tideOf(state);
      if (!tide) return;
      for (const shell of tide.shells) if (isOnScreen(camera, shell.x, shell.y, 40)) push(shell.y, shell);
      for (const jar of tide.jars) if (isOnScreen(camera, jar.x, jar.y, 40)) push(jar.y, jar);
      const boat = boatOf(state);
      if (boat && isOnScreen(camera, boat.x, boat.y - 30, 130)) push(boat.y + 6, boat);
      const moor = state.sail && !state.sail.on && state.sail.moor;
      if (moor && isOnScreen(camera, moor.x, moor.y - 30, 130)) push(moor.y - 4, moor);
    },
    drawItem(item, state) {
      if (state && state.sail && item.ref === state.sail.moor) {
        drawHull(item.ref.x, item.ref.y, item.ref.dir, 0, [], null, levelOf(tideOf(state)) > TIDE.warnLevel);
        return;
      }
      if (item.ref.riders) {
        drawBoat(item.ref, state);
        drawRope(item.ref, state);
        return;
      }
      if (item.ref.tx !== undefined) {
        // 떠내려온 항아리: 물에서는 허리까지 잠겨 기우뚱거리고, 물가에 닿으면 선다
        const jar = item.ref;
        const afloat = wetNow(tideOf(state), jar.x, jar.y);
        ctx.save();
        if (afloat) { ctx.beginPath(); ctx.rect(jar.x - 30, jar.y - 60, 60, 61); ctx.clip(); }
        ctx.translate(jar.x, jar.y + (afloat ? 6 + Math.sin(clock * 2.4 + jar.id) * 1.6 : 0));
        ctx.rotate(afloat ? Math.sin(clock * 1.8 + jar.id) * 0.16 : 0.05);
        sprites.draw(ctx, 'jar', 0, 0, {});
        ctx.restore();
        if (afloat) ctx.drawImage(shWadeSprite(stepOf()), jar.x - 27, jar.y - 11, 54, 25);
        return;
      }
      const shell = item.ref;
      const tide = tideOf(state);
      const under = wetNow(tide, shell.x, shell.y);
      const at = opened.get(shell.id);
      const pop = shell.open && at !== undefined ? clamp((clock - at) / 0.3, 0, 1) : 1;
      const s = shell.open ? 0.9 + Math.sin(pop * Math.PI) * 0.3 : 1 + Math.max(0, Math.sin(clock * 1.6 + shell.id * 1.9) - 0.86) * 0.7;
      sprites.draw(ctx, 'pearlshell', shell.x, shell.y, { variant: shell.open ? 1 : 0, scale: s, alpha: under ? 0.42 : 1 });
    },
    addLights(lighting, state) {
      const tide = tideOf(state);
      if (!tide) return;
      if (state.sail) for (const hull of state.sail.on ? sailHulls(state) : state.sail.moor ? [state.sail.moor] : []) if (isOnScreen(camera, hull.x, hull.y - 50, 170)) lighting.add(hull.x - hull.dir * 40, hull.y - 60, 118 + Math.sin(clock * 5) * 4, 0.95, '#ffd08a', 0.24);
      for (const shell of tide.shells) if (!shell.open && !wetNow(tide, shell.x, shell.y) && isOnScreen(camera, shell.x, shell.y, 50)) lighting.add(shell.x, shell.y - 6, 40, 0.5, '#ffe6f0', 0.16);
      for (const jar of tide.jars) if (isOnScreen(camera, jar.x, jar.y, 60)) lighting.add(jar.x, jar.y - 12, 58, 0.8, '#ffe2b0', 0.16);
      const boat = boatOf(state); // 배의 등롱
      if (boat && isOnScreen(camera, boat.x, boat.y - 50, 170)) lighting.add(boat.x, boat.y - 40, 150 + Math.sin(clock * 5) * 4, boat.riders.length ? 1 : 0.7, '#ffd08a', 0.26);
    },
    // 어둠 위: 뭍 테두리(예고 동안) · 조개 반짝임
    drawOverDark(state, k) {
      const tide = tideOf(state);
      if (!tide || k <= 0.02) return;
      packs.drawOverDark(state, k);
      if (tide.phase === 'warn' || tide.phase === 'wave') {
        const halfW = camera.viewW / 2 + 26;
        const halfH = camera.viewH / 2 + 26;
        if (land.frame(camera.x - halfW, camera.y - halfH, camera.x + halfW, camera.y + halfH) || !landPath) landPath = land.trace(0.99);
        const near = tide.phase === 'wave' ? 1 : tide.t / tide.dur;
        const beat = 0.5 + 0.5 * Math.sin(clock * lerp(4, 11, near));
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#8ff5de';
        ctx.globalAlpha = k * Math.min(1, tide.t * 2 + (tide.phase === 'wave' ? 1 : 0)) * (0.12 + beat * 0.14);
        ctx.lineWidth = 9;
        ctx.stroke(landPath);
        ctx.globalAlpha *= 3;
        ctx.lineWidth = 2;
        ctx.stroke(landPath);
        ctx.restore();
      }
      for (const shell of tide.shells) {
        if (shell.open || wetNow(tide, shell.x, shell.y) || !isOnScreen(camera, shell.x, shell.y, 20)) continue;
        glint(shell.x - 6, shell.y - 13, 7, Math.sin(clock * 2.3 + shell.id * 2.1), k);
      }
      // 항아리는 소품과 달리 열 수 있다: 뚜껑이 자주 반짝인다
      for (const jar of tide.jars) if (isOnScreen(camera, jar.x, jar.y, 30)) glint(jar.x + 5, jar.y - 24, 10, Math.sin(clock * 3.4 + jar.id * 2.1), k);
      ctx.globalAlpha = 1;
    },
    drawTop(state) {
      if (point <= 0.02) return;
      const { player } = state;
      const push = Math.sin(clock * 9) * 4;
      const d = 52 + push;
      ctx.save();
      ctx.globalAlpha = point;
      ctx.translate(player.x + Math.cos(pointAt) * d, player.y - 14 + Math.sin(pointAt) * d * 0.94);
      ctx.rotate(pointAt);
      ctx.drawImage(shArrowSprite(), -16, -16, 35, 32);
      ctx.restore();
    },
  };
}

// 확인용(도구 v33-shore.mjs): 멈춘 물 한 장
export function sfxWaterStill(target, camera, level, step, wave = false) {
  createShoreWater().draw(target, camera, level, 3.2, step, wave);
}
