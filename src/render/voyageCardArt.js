// v0.38 거북에 다는 장비를 고르는 카드의 움직이는 그림(창 ui/emberCards.js). 따로 그린 그림이 아니라
// 판에서 보는 그대로의 돌거북과 등대에 그 장비를 달고 작은 바다 한 칸에서 한 번 써 보인다: 고르면 거북이 이렇게 바뀐다.
//   지금까지 단 장비도 함께 실려 있다. 장면마다 정해진 한 바퀴를 돈다(판의 상태는 읽지 않는다).
import { VOYAGE } from '../core/voyageTable.js';
import { TAU, clamp, easeOutCubic, lerp } from '../core/math.js';
import { eaGlow, eaHeart, eaHero } from './emberArt.js';
import { PEN_INK } from './pen.js';
import { prDrawTower } from './propArt.js';
import { sxFrame } from './seaMobFx.js';
import { createSeaFolk } from './seaFolkFx.js';
import { createTurtleFx } from './turtleFx.js';
import { vxBlast } from './vfxArt.js';
import { vmPoint } from './voyageMesh.js';
import { VS_DECK } from './voyageShipArt.js';
import { yardBoat, yardFrame } from './voyageBake.js';
import { vjRocket, vjShell, vjThorns } from './voyageGearFx.js';
import { VQ_SPLASH, vqFireball, vqHotBall, vqLace, vqMyBall, vqSplash } from './voyageBits.js';
import { createSea } from './voyageSea.js';
import { figDrawKid, figDrawPerson } from './figureArt.js';

const VC_TOWER = Object.freeze({ x: -52, y: -166, w: 104, h: 184 });
const vcRand = (i, k = 1) => { const v = Math.sin(i * 73.1 + k * 19.7) * 8317.3; return v - Math.floor(v); };
const vcIn = (t, from, dur) => clamp((t - from) / dur, 0, 1);
const vcNone = () => {};
let vcSea = null;

// 카드 한 장(캔버스 하나)의 작은 무대: 돌거북 · 함지박 · 가짜 판 상태
const vcRooms = new WeakMap();
function vcRoom(g) {
  let room = vcRooms.get(g);
  if (room) return room;
  const { home } = VOYAGE;
  const camera = { x: home.x, y: home.y, viewW: 400, viewH: 400, zoom: 1, offsetX: 0, offsetY: 0, trauma: 0 };
  const water = {
    ring: vcNone, splash: vcNone, smoke: vcNone,
    wadeRing(x, y, r, a) { g.strokeStyle = '#eefcff'; g.lineWidth = 2; g.globalAlpha = a * 0.7; g.beginPath(); g.ellipse(x, y, r, r * 0.46, 0, 0.2, Math.PI - 0.2); g.stroke(); g.globalAlpha = 1; },
  };
  const sprites = { draw(c, kind, x, y, o) { c.save(); c.translate(x, y); c.scale((o.flip ? -1 : 1) * (o.scale || 1), o.scale || 1); if (kind === 'kid') figDrawKid(c, 0, false, o.variant || 0, o.pose || 'idle', 1); else figDrawPerson(c, 0, false, { variant: o.variant || 0, named: null }, o.pose || 'idle', 1); c.restore(); } };
  room = {
    camera,
    turtle: createTurtleFx({ ctx: g, camera, particles: { spawn: vcNone, burst: vcNone }, sprites, water }),
    folk: createSeaFolk({ ctx: g, sprites, water }),
    last: 0,
    id: '',
    state: {
      t: 10, stats: { banked: 0 }, player: { x: home.x, y: home.y }, line: [], lost: [],
      voyage: { stage: 1, parts: {}, flowX: 0, flowY: VOYAGE.scroll, flame: 0, flameA: 0, kick: null, drumUntil: 0, drumK: 1, beam: { a: 0, on: 1, cover: 0, wrap: 0, wind: 1, spinAt: -9, spinFrom: 0, hotUntil: 0 } },
    },
  };
  vcRooms.set(g, room);
  return room;
}

// 한 장면이 쓰는 붓: 판과 같은 그림을 판의 좌표(등대 = 0, 0)에 놓는다
function vcBrush(g, t, dt, { stage, parts, char, clock }) {
  const { home } = VOYAGE;
  const room = vcRoom(g);
  const { state, turtle, folk } = room;
  const { voyage } = state;
  voyage.stage = stage;
  voyage.parts = Object.fromEntries(parts.map(id => [id, 1]));
  voyage.flame = 0;
  voyage.kick = null;
  voyage.drumUntil = 0;
  voyage.beam.on = 0;
  const X = x => home.x + x;
  const Y = y => home.y + y;
  return {
    g, t, dt, voyage, state, clock,
    // 거북이 보는 쪽 = 내 배의 자리
    look(x, y) { state.player.x = X(x); state.player.y = Y(y); },
    turtle({ thorns = 0 } = {}) {
      turtle.update(dt, state);
      turtle.drawUnder(state, 1);
      if (thorns > 0) vjThorns(g, thorns);
      turtle.drawHead(state);
    },
    tower() {
      const { canvas, box } = yardFrame('card-tower', VC_TOWER, prDrawTower);
      g.drawImage(canvas, home.x + box.x, home.y + 2 + box.y, box.w, box.h);
      turtle.drawLamp(state);
    },
    beam(k = 1) { turtle.drawBeam(state, k); },
    mouth: () => { const at = turtle.mouth({}); return [at.x - home.x, at.y - home.y]; },
    dark(k) { g.fillStyle = `rgba(6,14,38,${k})`; g.fillRect(home.x - 400, home.y - 400, 800, 800); },
    boat(x, y, turn, { sails = parts.includes('sails'), white = 0 } = {}) {
      const at = yardBoat(turn, sails);
      g.save();
      g.translate(X(x), Y(y) + Math.sin(t * 2.1) * 1.4);
      g.rotate(at.rest);
      g.drawImage(at.canvas, at.box.x, at.box.y, at.box.w, at.box.h);
      if (white > 0.02) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = white; g.drawImage(at.canvas, at.box.x, at.box.y, at.box.w, at.box.h); }
      g.restore();
      const [hx, hy] = vmPoint(turn, 0, VS_DECK.hero[0], VS_DECK.hero[1]);
      eaHero(g, char, X(x) + hx, Y(y) + hy, 0.94, t);
    },
    // 뱃전 뒤로 지나온 물길
    wake(at, n = 7, speed = 62) {
      for (let i = n; i >= 1; i--) {
        const age = i * 0.13;
        const [x, y, turn] = at(t - age);
        const [bx, by] = vmPoint(turn, 0, VS_DECK.tail[0], 0);
        const r = 17 * (0.9 + i * 0.1);
        g.globalAlpha = 0.72 * (1 - i / (n + 1));
        g.drawImage(vqLace(i + Math.floor(t * 6)), X(x) + bx - r, Y(y) + by + speed * age - r * 0.75, r * 2, r * 1.5);
      }
      g.globalAlpha = 1;
    },
    tub(x, y, id, { s = 0.9, glad = true } = {}) { folk.drawTub(X(x), Y(y) + Math.sin(t * 2 + id) * 2, s, { id, variant: (id * 3 + 1) % 5, child: id % 4 === 2, named: null, facing: id % 2 ? -1 : 1 }, clock, { pose: glad ? 'cheer' : 'idle', lamp: true, tilt: Math.sin(t * 1.4 + id) * 0.06 }); },
    rope(pts) {
      for (const [w, color] of [[4.6, PEN_INK], [2.5, '#e2bc82']]) {
        g.strokeStyle = color;
        g.lineWidth = w;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.beginPath();
        pts.forEach(([x, y], i) => {
          if (!i) { g.moveTo(X(x), Y(y)); return; }
          const [px, py] = pts[i - 1];
          g.quadraticCurveTo(X((px + x) / 2), Y((py + y) / 2 + Math.max(0, 14 - Math.hypot(x - px, y - py) * 0.12)), X(x), Y(y));
        });
        g.stroke();
      }
    },
    // 바다의 적. turn = 위에서 본 것의 머리 방향(위가 0)
    foe(kind, x, y, { turn = 0, flip = false, white = 0, alpha = 1, scale = 1, lift = 0, pose = 0 } = {}) {
      if (alpha <= 0.02) return;
      const { canvas, box } = sxFrame(kind, Math.floor(clock * 9 + x) & 7, pose);
      g.save();
      g.translate(X(x), Y(y) - lift);
      g.rotate(turn);
      g.scale(flip ? -scale : scale, scale);
      g.globalAlpha = alpha;
      g.drawImage(canvas, box.x, box.y, box.w, box.h);
      if (white > 0.02) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, white) * alpha; g.drawImage(canvas, box.x, box.y, box.w, box.h); }
      g.restore();
      g.globalAlpha = 1;
    },
    blast(x, y, r, from, color = 'fire', dur = 0.5) {
      const k = (t - from) / dur;
      if (k > 0 && k < 1) vxBlast(g, X(x), Y(y), r, k, color, 0.34, x);
    },
    splash(x, y, s, from) {
      const k = (t - from) / 0.6;
      if (k > 0 && k < 1) g.drawImage(vqSplash(Math.floor(k * VQ_SPLASH)), X(x) - 48 * s, Y(y) - 86 * s, 96 * s, 120 * s);
    },
    ring(x, y, r0, r1, from, dur, color, w) {
      const k = (t - from) / dur;
      if (k <= 0 || k >= 1) return;
      g.globalAlpha = 1 - k;
      g.strokeStyle = color;
      g.lineWidth = w * (1 - k * 0.7);
      const r = lerp(r0, r1, easeOutCubic(k));
      g.beginPath(); g.ellipse(X(x), Y(y), r, r * 0.84, 0, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    },
    at: (x, y) => [X(x), Y(y)],
  };
}

// 장면마다: loop = 한 바퀴의 길이(초) · still = 멈춘 그림의 때 · view = [가운데 x, y, 한 변](등대가 0, 0) · dark = 밤의 짙기
const VC_SCENES = Object.freeze({
  // 천자총통: 큰 적 둘을 한 줄로 꿰뚫는다
  cannon: { loop: 2.4, still: 0.72, view: [58, -66, 336], dark: 0.2, draw(b, t) {
    const a = -0.66;
    const from = [84, -58];
    const spots = [104, 186].map(d => [from[0] + Math.cos(a) * d, from[1] + Math.sin(a) * d]);
    const hit = [0.6, 0.74];
    b.look(120, -90);
    if (t > 0.42) b.voyage.kick = { side: 1, at: b.state.t - (t - 0.42) };
    b.turtle();
    b.tower();
    const back = vcIn(t, 1.9, 0.4);
    spots.forEach(([x, y], i) => {
      const gone = vcIn(t, hit[i], 0.5);
      b.foe(i ? 'hermit' : 'puffer', x, y + 12, { flip: true, alpha: t < hit[i] ? 1 : t < 1.9 ? 1 - gone : back, white: t > hit[i] ? 1 - gone : 0, lift: t > hit[i] && t < 1.9 ? gone * 30 : 0, scale: i ? 0.8 : 1 });
    });
    b.blast(from[0] + 12, from[1] - 12, 44, 0.42, 'fire', 0.36);
    if (t > 0.42 && t < 1.1) { const d = (t - 0.42) * 560; vjShell(b.g, ...b.at(from[0] + Math.cos(a) * d, from[1] + Math.sin(a) * d - 6), a); }
    spots.forEach(([x, y], i) => b.blast(x, y - 8, 58, hit[i], 'gold', 0.45));
  } },
  // 신기전: 로켓 화살 열두 발이 적을 찾아간다
  rockets: { loop: 2.5, still: 0.92, view: [0, -74, 340], dark: 0.24, draw(b, t) {
    const aims = [[-122, -150], [118, -166], [134, -52]];
    b.look(-60, -120);
    b.turtle();
    b.tower();
    const back = vcIn(t, 2.05, 0.35);
    aims.forEach(([x, y], i) => {
      const land = 1.04 + i * 0.05;
      const gone = vcIn(t, land + 0.12, 0.4);
      b.foe(['star', 'puffer', 'star'][i], x, y, { alpha: t < land ? 1 : t < 2.05 ? 1 - gone : back, white: t > land - 0.1 ? 1 - gone : 0 });
    });
    for (let i = 0; i < 12; i++) {
      const from = 0.3 + i * 0.045;
      const k = (t - from) / 0.72;
      const [ax, ay] = aims[i % 3];
      const ex = ax + (vcRand(i, 1) - 0.5) * 46;
      const ey = ay + (vcRand(i, 2) - 0.5) * 34;
      if (k >= 1) { b.blast(ex, ey - 4, 34, from + 0.72, 'fire', 0.36); continue; }
      if (k <= 0) continue;
      const e = k * k * 0.55 + k * 0.45;
      const [sx, sy] = [(i % 2 ? 1 : -1) * 12, 44];
      const cx = ((i % 6) - 2.5) * 62;
      const cy = -150;
      const at = q => [(1 - q) ** 2 * sx + 2 * (1 - q) * q * cx + q * q * ex, (1 - q) ** 2 * sy + 2 * (1 - q) * q * cy + q * q * ey];
      const [px, py] = at(e);
      const [nx, ny] = at(e + 0.02);
      vjRocket(b.g, ...b.at(px, py), Math.atan2(ny - py, nx - px), 0.8 + 0.3 * Math.sin(t * 60 + i));
    }
  } },
  // 철갑 가시: 등딱지에 달라붙은 적을 찔러 떨어뜨린다
  thorns: { loop: 2.4, still: 0.8, view: [0, -26, 296], dark: 0.18, draw(b, t) {
    const hit = 0.72;
    b.look(60, 120);
    const out = t < hit ? 0 : t < hit + 0.09 ? (t - hit) / 0.09 : Math.max(0, 1 - ((t - hit - 0.09) / 0.4) ** 2);
    b.turtle({ thorns: out });
    b.tower();
    [[-100, -20, 0], [102, 6, 1], [-58, 62, 0], [66, 58, 1]].forEach(([x, y, flip], i) => {
      const far = easeOutCubic(vcIn(t, hit, 0.5));
      const back = vcIn(t, 1.75, 0.5);
      const near = 1 - 0.5 * (1 - vcIn(t, 0, 0.3));
      const q = t < hit ? 1 / near : t < 1.75 ? 1 + far * 0.72 : 1.9 - 0.9 * easeOutCubic(back);
      b.foe('crab', x * q, y * q, { flip: Boolean(flip), white: t > hit ? 1 - vcIn(t, hit, 0.3) : 0, alpha: t > hit && t < 1.75 ? 1 - vcIn(t, hit + 0.25, 0.4) : t >= 1.75 ? back : 1, lift: t > hit && t < 1.75 ? Math.sin(far * Math.PI) * 34 : 3 * Math.abs(Math.sin(t * 9 + i)) });
      b.blast(x * 1.1, y * 1.1 - 6, 34, hit + i * 0.02, 'light', 0.36);
    });
  } },
  // 용머리: 거북이 불을 뿜는다
  dragon: { loop: 2.4, still: 1.1, view: [66, -130, 330], dark: 0.22, draw(b, t) {
    const { g } = b;
    const a = -0.42;
    const on = t > 0.2 && t < 1.95;
    b.look(170, -180);
    b.voyage.flame = on ? 1 : 0;
    b.voyage.flameA = a;
    b.turtle();
    b.tower();
    const [mx, my] = b.mouth();
    const back = vcIn(t, 2.05, 0.3);
    const burn = vcIn(t, 1.2, 0.6);
    b.foe('eel', mx + 134, my - 40, { turn: a - Math.PI / 2 + Math.sin(t * 5) * 0.14, white: on && t > 0.45 ? 0.3 + 0.3 * Math.sin(t * 34) : 0, alpha: t > 2.05 ? back : 1 - burn });
    if (on) eaGlow(g, '#ff8a3a', ...b.at(mx + 80, my - 34), 110, 0.9);
    for (let i = 0; i < 26; i++) {
      const life = 0.52;
      const born = Math.floor((t - 0.2) / life - i / 26) * life + (i / 26) * life + 0.2;
      const k = (t - born) / life;
      if (k < 0 || k >= 1 || born < 0.15 || born > 1.8) continue;
      const q = a + (vcRand(i + Math.floor(born * 9), 5) + vcRand(i, 7) - 1) * 0.4;
      const d = (1 - Math.exp(-2.2 * k)) * 190;
      const r = (8 + 27 * k ** 0.8) * (0.85 + vcRand(i, 9) * 0.35);
      g.save();
      g.translate(...b.at(mx + Math.cos(q) * d, my + Math.sin(q) * d * 0.9));
      g.rotate(i + t * 3);
      g.globalAlpha = k > 0.72 ? (1 - k) / 0.28 : 1;
      g.drawImage(vqFireball(Math.floor(k * 5)), -r * 1.25, -r * 1.25, r * 2.5, r * 2.5);
      g.restore();
    }
    g.globalAlpha = 1;
  } },
  // 구명줄: 멀리 뜬 사람에게도 줄이 닿는다
  net: { loop: 2.8, still: 1.3, view: [0, 150, 330], dark: 0.2, draw(b, t) {
    b.look(0, 150);
    b.turtle();
    b.tower();
    const from = [[-128, 96], [126, 130], [-112, 252], [118, 262]];
    const boat = [0, 156];
    const seat = i => [boat[0] + 26 * Math.sin(i * 0.9 + t * 0.6), boat[1] + 58 + i * 25];
    const tubs = from.map(([x, y], i) => {
      const thrown = vcIn(t, 0.3 + i * 0.26, 0.2);
      const k = easeOutCubic(vcIn(t, 0.55 + i * 0.26, 0.5));
      const [sx, sy] = seat(i);
      const leave = vcIn(t, 2.5, 0.3);
      return { x: lerp(x, sx, k), y: lerp(y, sy, k), thrown: leave > 0 ? 0 : thrown, k: leave > 0 ? 0 : k, i, alpha: leave };
    });
    b.wake(() => [boat[0], boat[1], 0]);
    for (const q of tubs) if (q.thrown > 0 && q.k < 0.96) b.rope([boat, [lerp(boat[0], q.x, q.thrown), lerp(boat[1], q.y, q.thrown)]]);
    const tail = tubs.filter(q => q.k >= 0.96);
    if (tail.length) b.rope([[boat[0], boat[1] + 26], ...tail.map(q => [q.x, q.y])]);
    b.boat(boat[0], boat[1], 0);
    for (const q of [...tubs].sort((m, n) => m.y - n.y)) b.tub(q.x, q.y, q.i, { s: lerp(0.9, 0.78, q.k) });
  } },
  // 북: 울리는 동안 모든 무기가 빨라진다
  drum: { loop: 2.6, still: 1.2, view: [46, -14, 330], dark: 0.2, draw(b, t) {
    const { g } = b;
    const on = 0.8;
    const boat = [138, 62];
    b.look(boat[0], boat[1]);
    if (t > on) b.voyage.drumUntil = b.state.t + 1;
    if (t > on) for (let i = 0; i < 2; i++) {
      const k = ((t - on) / 0.5 + i * 0.5) % 1;
      const r = 100 + k * 90;
      g.globalAlpha = (1 - k) * 0.9 * Math.min(1, (2.6 - t) * 4);
      g.strokeStyle = i ? '#ff8a4a' : '#ffd36a';
      g.lineWidth = 9 * (1 - k) + 1.5;
      g.beginPath(); g.ellipse(...b.at(0, -6), r, r * 0.84, 0, 0, TAU); g.stroke();
    }
    g.globalAlpha = 1;
    b.turtle();
    b.tower();
    b.wake(() => [boat[0], boat[1], 0]);
    b.boat(boat[0], boat[1], 0, { white: t > on ? 0.2 * Math.exp(-((t - on) % 0.25) * 14) : 0 });
    // 빨라지는 탄: 북이 울리기 전에는 드문드문, 울린 뒤에는 쏟아진다
    const shots = [];
    for (let at = 0.1; at < on; at += 0.36) shots.push(at);
    for (let at = on; at < 2.5; at += 0.09) shots.push(at);
    shots.forEach((from, i) => {
      const k = (t - from) / 0.5;
      if (k <= 0 || k >= 1) return;
      const a = -Math.PI / 2 + (from < on ? 0 : (((i * 7) % 5) - 2) * 0.24);
      const d = 24 + k * 210;
      const [px, py] = b.at(boat[0] + Math.cos(a) * d, boat[1] - 34 + Math.sin(a) * d);
      g.lineCap = 'round';
      for (const [w, color] of [[9, 'rgba(255,170,60,0.55)'], [4.6, '#fff3bd']]) { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(px, py); g.lineTo(px - Math.cos(a) * 19, py - Math.sin(a) * 19); g.stroke(); }
    });
  } },
  // 비격진천뢰: 등대가 터질 때 폭탄이 사방으로 날아간다
  bombs: { loop: 2.6, still: 1.16, view: [0, -34, 380], dark: 0.24, draw(b, t) {
    const { g } = b;
    const go = 0.5;
    b.look(40, 130);
    b.turtle();
    b.tower();
    b.blast(0, -96, 92, go - 0.06, 'gold', 0.5);
    b.ring(0, -10, 60, 176, go, 0.6, '#ffe08a', 13);
    for (let i = 0; i < 7; i++) {
      const a = i * (TAU / 7) + 0.4;
      const far = 132 + (i % 3) * 20;
      const [ex, ey] = [Math.cos(a) * far, -10 + Math.sin(a) * far * 0.9];
      const land = go + 0.58 + i * 0.05;
      const k = vcIn(t, go, land - go);
      if (k > 0 && k < 1) {
        g.save();
        g.translate(...b.at(ex * k, lerp(-90, ey, k) - Math.sin(k * Math.PI) * 66));
        g.rotate(t * 10 + i);
        g.drawImage(vqMyBall(), -22, -22, 44, 44);
        g.fillStyle = Math.sin(t * 50) > 0 ? '#fff2b0' : '#ff9a3a';
        g.beginPath(); g.arc(11, -9, 4.8, 0, TAU); g.fill();
        g.restore();
      }
      b.blast(ex, ey, 66, land, 'fire', 0.55);
    }
  } },
  // 방패판: 등대로 날아온 것을 튕겨 낸다
  plates: { loop: 2.4, still: 0.74, view: [0, -40, 306], dark: 0.18, draw(b, t) {
    const { g } = b;
    b.look(-60, 120);
    b.turtle();
    b.tower();
    [[0.7, -0.6], [1.2, -2.5], [1.7, 0.42]].forEach(([at, a], i) => {
      const [cx, cy] = [Math.cos(a) * 104, -10 + Math.sin(a) * 88];
      const k = (t - at) / 0.34;
      if (k < 0) {
        const d = (at - t) * 250;
        if (d < 190) g.drawImage(vqHotBall(), ...b.at(cx + Math.cos(a) * d - 21, cy + Math.sin(a) * d - 21), 42, 42);
        return;
      }
      if (k >= 1) return;
      g.globalAlpha = 1 - k;
      for (const [w, color] of [[13 * (1 - k) + 3, 'rgba(120,180,240,0.9)'], [5, '#f4fbff']]) {
        g.strokeStyle = color;
        g.lineWidth = w;
        g.beginPath(); g.ellipse(...b.at(0, -10), 108 + 16 * k, 92 + 14 * k, 0, a - 0.5, a + 0.5); g.stroke();
      }
      for (let j = 0; j < 7; j++) { const q = a + (vcRand(j, i) - 0.5) * 1.8; const d = k * (18 + vcRand(j, i + 4) * 34); g.fillStyle = '#ffe08a'; g.beginPath(); g.arc(...b.at(cx + Math.cos(q) * d, cy + Math.sin(q) * d), 3.4 * (1 - k * 0.5), 0, TAU); g.fill(); }
      g.globalAlpha = 1;
    });
    const pop = vcIn(t, 0.1, 0.24);
    if (pop > 0) eaHeart(g, ...b.at(0, -176), 17 * (pop < 1 ? 1.4 * Math.sin(pop * 2.2) : 1 + 0.06 * Math.sin(t * 5)));
  } },
  // 쌍돛: 배가 빨라진다
  sails: { loop: 2.6, still: 0.5, view: [0, 150, 236], dark: 0.12, draw(b, t) {
    const { g } = b;
    const at = q => { const p = (q / 2.6) * TAU; return [52 * Math.sin(p), 158, Math.cos(p) * 0.5]; };
    const [x, y, turn] = at(t);
    b.wake(at, 9, 230);
    b.boat(x, y, turn);
    g.lineCap = 'round';
    g.strokeStyle = '#f2fdff';
    for (let i = 0; i < 15; i++) {
      const k = (t * (1.3 + vcRand(i, 2) * 0.7) + vcRand(i, 3)) % 1;
      const [px, py] = b.at(-118 + 236 * vcRand(i, 1), 10 + k * 290);
      g.globalAlpha = 0.5 * Math.sin(k * Math.PI);
      g.lineWidth = 1.6 + vcRand(i, 4) * 1.6;
      g.beginPath(); g.moveTo(px, py); g.lineTo(px, py + 40); g.stroke();
    }
    g.globalAlpha = 1;
  } },
  // 뒷거울 · 큰 유리: 불빛이 바뀐다
  mirror: { loop: 4, still: 0.6, view: [0, -20, 400], dark: 0.5, draw(b, t) { vcLight(b, t, true); } },
  lens: { loop: 4, still: 0.6, view: [0, -20, 400], dark: 0.5, draw(b, t) { vcLight(b, t, false); } },
});
// 불빛이 바다를 훑고, 닿은 물고기가 탄다
function vcLight(b, t, both) {
  const a = -0.7 + 0.55 * Math.sin((t / 4) * TAU);
  b.voyage.beam.on = 1;
  b.voyage.beam.a = a;
  b.look(Math.cos(a) * 150, Math.sin(a) * 150);
  b.turtle();
  b.tower();
  // 바다에 비친 금빛(판에서는 어둠을 여는 조명이 맡는다)
  for (const back of both ? [0, 1] : [0]) for (let d = 96; d < 240; d += 36) {
    const q = a + back * Math.PI;
    eaGlow(b.g, '#ffa51e', ...b.at(Math.cos(q) * d, Math.sin(q) * d), 54 + d * (both ? 0.1 : 0.2), 0.62);
  }
  const spots = both ? [[132, -108], [-132, 78]] : [[146, -60], [104, -134], [150, -140]];
  spots.forEach(([x, y], i) => {
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(y, x) - a - (both && i ? Math.PI : 0)), Math.cos(Math.atan2(y, x) - a - (both && i ? Math.PI : 0))));
    const lit = clamp(1 - off / (both ? 0.34 : 0.56), 0, 1);
    b.foe(['puffer', 'star', 'puffer'][i], x, y, { flip: x > 0, white: lit > 0.1 ? 0.25 + 0.3 * Math.abs(Math.sin(t * 16 + i)) : 0 });
    if (lit > 0.1) eaGlow(b.g, '#ffb04a', ...b.at(x, y - 10), 52, 0.9 * lit);
  });
}

export const vcHas = id => Boolean(VC_SCENES[id]);
// (0, 0)~(size, size)에 장비 그림 한 장. t = 초(null이면 멈춘 그림). opt = { stage, parts(이미 단 것), char }
export function vcDraw(g, id, size, t, opt) {
  const scene = VC_SCENES[id];
  if (!scene) return false;
  const now = t === null ? scene.still : t % scene.loop;
  const clock = t === null ? 3 : t;
  const room = vcRoom(g);
  const dt = room.id === id && t !== null ? clamp(clock - room.last, 0, 0.1) : 0.4; // 첫 장은 거북이 고개를 돌린 다음이다
  room.id = id;
  room.last = clock;
  const { home } = VOYAGE;
  const [vx, vy, W] = scene.view;
  room.camera.x = home.x + vx;
  room.camera.y = home.y + vy;
  room.camera.viewW = room.camera.viewH = W;
  const b = vcBrush(g, now, dt, { stage: clamp(opt.stage || 1, 0, 3), parts: [...new Set([...(opt.parts || []), id])], char: opt.char || 'pio', clock });
  g.save();
  g.beginPath();
  g.rect(0, 0, size, size);
  g.clip();
  g.scale(size / W, size / W);
  g.translate(W / 2 - home.x - vx, W / 2 - home.y - vy);
  vcSea = vcSea || createSea();
  vcSea.draw(g, room.camera, { tone: 'shoal', flow: clock * (id === 'sails' ? 250 : 62) + 300, clock });
  if (scene.dark) b.dark(scene.dark);
  scene.draw(b, now);
  if (b.voyage.beam.on) b.beam(1);
  g.restore();
  return true;
}
