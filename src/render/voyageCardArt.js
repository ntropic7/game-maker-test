// v0.35 배의 장비를 고르는 카드의 움직이는 그림(창 ui/emberCards.js). 능력 그림(emberArt.js)처럼 따로 그린 그림이 아니라,
// 판에서 보는 그대로의 배에 그 장비를 달고 실제 크기의 바다 한 칸에서 한 번 써 보인다: 고르면 배가 이렇게 바뀐다.
//   지금까지 단 장비도 함께 실려 있다. 움직임은 모두 시각 t만으로 정해진다(판의 상태를 읽지 않는다).
import { VOYAGE_SHIPS } from '../core/voyageTable.js';
import { TAU, clamp, easeOutCubic, lerp } from '../core/math.js';
import { eaGlow, eaHeart, eaHero } from './emberArt.js';
import { vxBlast } from './vfxArt.js';
import { vmPoint } from './voyageMesh.js';
import { VO_DECK, voOars } from './voyageDeck.js';
import { yardFoe, yardMine } from './voyageBake.js';
import { vjHook, vjRocket } from './voyageGearFx.js';
import { VQ_SPLASH, vqFireball, vqHotBall, vqLace, vqMyBall, vqScrap, vqSplash } from './voyageBits.js';
import { createSea } from './voyageSea.js';

const VC_SIDE = Object.freeze([176, 208, 244, 264]); // 카드 한 변이 비추는 바다의 폭(배가 커질수록 넓게)
let vcSea = null;
const vcRand = (i, k = 1) => { const v = Math.sin(i * 73.1 + k * 19.7) * 8317.3; return v - Math.floor(v); };
const vcIn = (t, from, dur) => clamp((t - from) / dur, 0, 1);

// 한 장면이 쓰는 붓. W = 폭, 배와 적과 터짐을 판과 같은 그림으로 놓는다
function vcBrush(g, t, { stage, parts, char, clock }) {
  const W = VC_SIDE[stage];
  const ship = VOYAGE_SHIPS[stage];
  const deck = VO_DECK[stage];
  const key = [...parts].sort().join(','); // 판의 창고(voyageBake.js)와 같은 열쇠: 고른 뒤 그대로 쓴다
  const spot = (x, y, turn, s, f, z = 0) => { const [a, b] = vmPoint(turn, s, f, z); return [x + a, y + b]; };
  return {
    g, t, W, stage, ship, spot,
    sea(speed) {
      vcSea = vcSea || createSea();
      vcSea.draw(g, { x: W / 2, y: W / 2, viewW: W, viewH: W }, { tone: 'fleet', flow: clock * speed + 300, clock });
    },
    // 지나온 물길: at(age) = 그만큼 전의 배 자리
    wake(at, speed, n = 7) {
      for (let i = n; i >= 1; i--) {
        const age = i * 0.13;
        const [x, y, turn] = at(t - age);
        const [bx, by] = spot(x, y, turn, 0, -ship.back);
        const r = ship.half * (0.9 + i * 0.1);
        g.globalAlpha = 0.72 * (1 - i / (n + 1));
        g.drawImage(vqLace(i + Math.floor(t * 6)), bx - r, by + speed * age - r * 0.75, r * 2, r * 1.5);
      }
      g.globalAlpha = 1;
    },
    mine(x, y, turn, { rush = 0, white = 0 } = {}) {
      voOars(g, stage, x, y, turn, 0.4 + rush, t);
      const frame = yardMine(stage, key, turn);
      g.save();
      g.translate(x, y + Math.sin(t * 1.9) * 1.4);
      g.rotate(frame.rest);
      g.scale(1 - rush * 0.03, 1 + rush * 0.045);
      g.drawImage(frame.canvas, frame.box.x, frame.box.y, frame.box.w, frame.box.h);
      if (white > 0.02) {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = white;
        g.drawImage(frame.canvas, frame.box.x, frame.box.y, frame.box.w, frame.box.h);
      }
      g.restore();
      const [hx, hy] = spot(x, y, turn, 0, deck.hero[0], deck.hero[1]);
      eaHero(g, char, hx, hy, 0.94, t);
    },
    foe(x, y, turn, { cracked = false, white = 0, alpha = 1, scale = 0.92 } = {}) {
      if (alpha <= 0.02) return;
      if (cracked) eaGlow(g, '#ffc84a', x, y, 78 * scale, alpha * 0.9);
      const frame = yardFoe('sloop', 'pirate', cracked, turn);
      g.save();
      g.translate(x, y + Math.sin(t * 1.7 + x) * 1.4);
      g.rotate(frame.rest);
      g.scale(scale, scale);
      g.globalAlpha = alpha;
      g.drawImage(frame.canvas, frame.box.x, frame.box.y, frame.box.w, frame.box.h);
      if (white > 0.02) {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = white * alpha;
        g.drawImage(frame.canvas, frame.box.x, frame.box.y, frame.box.w, frame.box.h);
      }
      g.restore();
      g.globalAlpha = 1;
    },
    blast(x, y, r, from, color = 'fire', dur = 0.5) {
      const k = (t - from) / dur;
      if (k > 0 && k < 1) vxBlast(g, x, y, r, k, color, 0.34, x);
    },
    splash(x, y, s, from) {
      const k = (t - from) / 0.6;
      if (k > 0 && k < 1) g.drawImage(vqSplash(Math.floor(k * VQ_SPLASH)), x - 48 * s, y - 86 * s, 96 * s, 120 * s);
    },
    scraps(x, y, from, n = 11, power = 1) {
      const k = (t - from) / 0.85;
      if (k <= 0 || k >= 1) return;
      for (let i = 0; i < n; i++) {
        const a = vcRand(i, 3) * TAU;
        const d = easeOutCubic(k) * (34 + vcRand(i, 4) * 62) * power;
        g.save();
        g.translate(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.72 - Math.sin(k * Math.PI) * (26 + vcRand(i, 5) * 34));
        g.rotate(a + k * (vcRand(i, 6) - 0.5) * 16);
        g.globalAlpha = Math.min(1, (1 - k) * 2.4);
        g.drawImage(vqScrap(i % 5), -20, -10, 40, 20);
        g.restore();
      }
    },
    ring(x, y, r0, r1, from, dur, color, w) {
      const k = (t - from) / dur;
      if (k <= 0 || k >= 1) return;
      g.globalAlpha = 1 - k;
      g.strokeStyle = color;
      g.lineWidth = w * (1 - k * 0.7);
      g.beginPath(); g.ellipse(x, y, lerp(r0, r1, easeOutCubic(k)), lerp(r0, r1, easeOutCubic(k)) * 0.82, 0, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    },
  };
}
// 배의 방향 h로 d만큼 나아간 자리
const vcAhead = (x, y, h, d) => [x + Math.sin(h) * d, y - Math.cos(h) * d * 0.86];

// 장면마다 한 바퀴의 길이(초)와 그리는 법. b = 붓, t는 한 바퀴 안의 시각
const VC_SCENES = Object.freeze({
  cannon: { loop: 2.4, still: 0.72, draw(b, t) {
    const { g, W, ship } = b;
    const h = 0.72;
    const kick = t > 0.45 ? Math.exp(-(t - 0.45) * 6) * 9 : 0;
    const [x, y] = [W * 0.31 - Math.sin(h) * kick, W * 0.7 + Math.cos(h) * kick];
    b.wake(() => [x, y, h], 62);
    const shots = [[0.6, 0.58], [0.86, 0.8]].map(([k, at]) => ({ p: vcAhead(x, y, h, W * k), hit: at }));
    const back = vcIn(t, 2.05, 0.3);
    for (const { p, hit } of shots) b.foe(p[0], p[1] + (t > hit ? (t - hit) * 10 : 0), h + 1.7, { cracked: t > hit && back < 0.5, white: t > hit ? Math.max(0, 1 - (t - hit) / 0.16) : 0, alpha: t > 2.05 ? Math.abs(1 - back * 2) : 1 });
    b.mine(x, y, h);
    const [mx, my] = vcAhead(x, y, h, ship.bow * 0.92);
    b.blast(mx, my - 10, 46, 0.45, 'fire', 0.4);
    if (t > 0.45 && t < 1.4) {
      const d = ship.bow + (t - 0.45) * 460;
      const [px, py] = vcAhead(x, y, h, d);
      g.strokeStyle = 'rgba(255,214,140,0.5)';
      g.lineWidth = 16;
      g.lineCap = 'round';
      const [qx, qy] = vcAhead(x, y, h, Math.max(ship.bow, d - 60));
      g.beginPath(); g.moveTo(qx, qy - 8); g.lineTo(px, py - 8); g.stroke();
      g.drawImage(vqMyBall(), px - 29, py - 37, 58, 58);
    }
    for (const { p, hit } of shots) { b.blast(p[0], p[1] - 8, 52, hit, 'gold', 0.4); b.scraps(p[0], p[1], hit, 7, 0.8); }
  } },
  rockets: { loop: 2.5, still: 0.92, draw(b, t) {
    const { g, W } = b;
    const h = 0.16;
    const [x, y] = [W * 0.46, W * 0.74];
    b.wake(() => [x, y, h], 62);
    const aims = [[0.2, 0.17], [0.78, 0.2]].map(([u, v]) => [W * u, W * v]);
    const landed = side => t > 1.12 + side * 0.03;
    const back = vcIn(t, 2.15, 0.3);
    aims.forEach(([ax, ay], i) => b.foe(ax, ay, i ? 3.6 : 2.7, { cracked: landed(i) && back < 0.5, white: t > 1 && t < 1.5 ? 0.5 + 0.5 * Math.sin(t * 60) : 0, alpha: t > 2.15 ? Math.abs(1 - back * 2) : 1 }));
    b.mine(x, y, h);
    const [sx, sy] = b.spot(x, y, h, -10, -12, 40);
    for (let i = 0; i < 12; i++) {
      const from = 0.3 + i * 0.045;
      const k = (t - from) / 0.72;
      const [ax, ay] = aims[i % 2];
      const ex = ax + (vcRand(i, 1) - 0.5) * 46;
      const ey = ay + (vcRand(i, 2) - 0.5) * 34;
      if (k >= 1) { b.blast(ex, ey - 4, 36, from + 0.72, 'fire', 0.36); continue; }
      if (k <= 0) continue;
      const e = k * k * 0.55 + k * 0.45;
      const cx = sx + ((i % 6) - 2.5) * W * 0.17;
      const cy = sy - W * 0.34;
      const at = q => [(1 - q) ** 2 * sx + 2 * (1 - q) * q * cx + q * q * ex, (1 - q) ** 2 * sy + 2 * (1 - q) * q * cy + q * q * ey];
      const [px, py] = at(e);
      const [nx, ny] = at(e + 0.02);
      vjRocket(g, px, py, Math.atan2(ny - py, nx - px), 0.8 + 0.3 * Math.sin(t * 60 + i));
    }
  } },
  thorns: { loop: 2.4, still: 0.66, draw(b, t) {
    const { W, ship } = b;
    const h = 0.62;
    const hit = 0.62;
    const go = easeOutCubic(vcIn(t, 0.38, 0.24)) - easeOutCubic(vcIn(t, 1.3, 0.9));
    const reach = W * 0.24;
    const at = q => { void q; return vcAhead(W * 0.3, W * 0.76, h, reach * go); };
    const [x, y] = at(t);
    b.wake(q => [...at(q), h], 62);
    const [ex, ey] = vcAhead(W * 0.3, W * 0.76, h, reach + ship.bow + 26);
    const back = vcIn(t, 1.9, 0.4);
    if (t < hit) b.foe(ex, ey, h + 1.75);
    else b.foe(ex, ey, h + 1.75, { alpha: back });
    b.mine(x, y, h, { rush: t > 0.38 && t < 0.8 ? 1 : 0 });
    b.ring(ex, ey, 18, 104, hit, 0.5, '#ffffff', 12);
    b.blast(ex, ey - 6, 70, hit, 'light', 0.5);
    b.scraps(ex, ey, hit, 15, 1.15);
    for (let i = 0; i < 4; i++) b.splash(ex + Math.cos(i * 1.7) * 46, ey + 12 + Math.sin(i * 1.7) * 24, 0.8, hit + 0.03 * i);
  } },
  dragon: { loop: 2.4, still: 1.1, draw(b, t) {
    const { g, W, ship } = b;
    const h = 0.7;
    const [x, y] = [W * 0.3, W * 0.72];
    b.wake(() => [x, y, h], 62);
    const [ex, ey] = vcAhead(x, y, h, ship.bow + W * 0.36);
    const back = vcIn(t, 2.1, 0.3);
    const on = t > 0.15 && t < 1.95;
    b.foe(ex, ey, h + 2.5, { cracked: t > 1.15 && back < 0.5, white: on && t > 0.4 ? 0.28 + 0.28 * Math.sin(t * 34) : 0, alpha: t > 2.1 ? Math.abs(1 - back * 2) : 1 });
    b.mine(x, y, h);
    const [mx, my] = vcAhead(x, y, h, ship.bow + 12);
    if (on) eaGlow(g, '#ff8a3a', ...vcAhead(x, y, h, ship.bow + 70), 96, 0.9);
    for (let i = 0; i < 26; i++) {
      const life = 0.52;
      const born = Math.floor((t - 0.15) / life - i / 26) * life + (i / 26) * life + 0.15;
      const k = (t - born) / life;
      if (k < 0 || k >= 1 || born < 0.1 || born > 1.8) continue;
      const a = h - Math.PI / 2 + (vcRand(i + Math.floor(born * 9), 5) + vcRand(i, 7) - 1) * 0.4;
      const d = (1 - Math.exp(-2.2 * k)) * W * 0.56;
      const r = (8 + 27 * k ** 0.8) * (0.85 + vcRand(i, 9) * 0.35);
      g.save();
      g.translate(mx + Math.cos(a) * d, my - 14 + Math.sin(a) * d * 0.86);
      g.rotate(i + t * 3);
      g.globalAlpha = k > 0.72 ? (1 - k) / 0.28 : 1;
      g.drawImage(vqFireball(Math.floor(k * 5)), -r * 1.25, -r * 1.25, r * 2.5, r * 2.5);
      g.restore();
    }
    g.globalAlpha = 1;
  } },
  harpoon: { loop: 2.8, still: 0.86, draw(b, t) {
    const { g, W, ship } = b;
    const h = 0.6;
    const pull = easeOutCubic(vcIn(t, 0.62, 0.6));
    const ram = 1.62;
    const go = easeOutCubic(vcIn(t, 1.45, 0.18)) - easeOutCubic(vcIn(t, 2.0, 0.6));
    const at = () => vcAhead(W * 0.28, W * 0.76, h, W * 0.1 * go);
    const [x, y] = at();
    b.wake(() => [x, y, h], 62);
    const far = vcAhead(W * 0.28, W * 0.76, h, W * 0.8);
    const near = vcAhead(W * 0.28, W * 0.76, h, W * 0.1 + ship.bow + 22);
    const ex = lerp(far[0], near[0], pull);
    const ey = lerp(far[1], near[1], pull);
    const back = vcIn(t, 2.35, 0.4);
    if (t < ram) b.foe(ex, ey, h + lerp(1.8, 1.2, pull), { cracked: t > 0.66, white: t > 0.5 ? Math.max(0, 1 - (t - 0.5) / 0.14) : 0 });
    else b.foe(far[0], far[1], h + 1.8, { alpha: back });
    b.mine(x, y, h, { rush: t > 1.45 && t < 1.8 ? 1 : 0 });
    if (t > 0.34 && t < 1.4) {
      const k = vcIn(t, 0.34, 0.16);
      const [x0, y0] = b.spot(x, y, h, -15, 6, 26);
      vjHook(g, x0, y0, lerp(x0, ex, k), lerp(y0, ey - 12, k), pull > 0 ? 2 * Math.sin(t * 60) : 12 * (1 - k));
    }
    b.blast(near[0], near[1] - 6, 66, ram, 'gold', 0.5);
    b.scraps(near[0], near[1], ram, 13);
  } },
  drum: { loop: 2.6, still: 1.2, draw(b, t) {
    const { g, W, ship } = b;
    const h = 0;
    const [x, y] = [W * 0.5, W * 0.72];
    const on = 0.8;
    b.wake(() => [x, y, h], 62);
    if (t > on) for (let i = 0; i < 2; i++) {
      const k = ((t - on) / 0.44 + i * 0.5) % 1;
      const r = ship.half + 14 + k * W * 0.34;
      g.globalAlpha = (1 - k) * 0.85 * Math.min(1, (2.6 - t) * 4);
      g.strokeStyle = i ? '#ff8a4a' : '#ffd36a';
      g.lineWidth = 8 * (1 - k) + 1.5;
      g.beginPath(); g.ellipse(x, y + 6, r, r * 0.8, 0, 0, TAU); g.stroke();
    }
    g.globalAlpha = 1;
    b.mine(x, y, h, { white: t > on ? 0.16 * Math.exp(-((t - on) % 0.22) * 14) : 0 });
    // 빨라지는 탄: 북이 울리기 전에는 드문드문, 울린 뒤에는 쏟아진다
    const shots = [];
    for (let at = 0.1; at < on; at += 0.36) shots.push(at);
    for (let at = on; at < 2.5; at += 0.09) shots.push(at);
    shots.forEach((from, i) => {
      const k = (t - from) / 0.5;
      if (k <= 0 || k >= 1) return;
      const a = -Math.PI / 2 + (from < on ? 0 : (((i * 7) % 5) - 2) * 0.24);
      const [hx, hy] = b.spot(x, y, h, 0, VO_DECK[b.stage].hero[0], VO_DECK[b.stage].hero[1] + 30);
      const d = k * W * 0.86;
      const px = hx + Math.cos(a) * d;
      const py = hy + Math.sin(a) * d;
      g.lineCap = 'round';
      for (const [w, color] of [[8, 'rgba(255,170,60,0.55)'], [4, '#fff3bd']]) { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(px, py); g.lineTo(px - Math.cos(a) * 17, py - Math.sin(a) * 17); g.stroke(); }
    });
  } },
  bombs: { loop: 2.6, still: 0.9, draw(b, t) {
    const { g, W, ship } = b;
    const h = 0.3;
    const hit = 0.56;
    const go = easeOutCubic(vcIn(t, 0.36, 0.2)) - easeOutCubic(vcIn(t, 1.6, 0.8));
    const [x, y] = vcAhead(W * 0.38, W * 0.82, h, W * 0.13 * go);
    b.wake(() => [x, y, h], 62);
    const [ex, ey] = vcAhead(W * 0.38, W * 0.82, h, W * 0.13 + ship.bow + 20);
    const back = vcIn(t, 2.15, 0.35);
    b.foe(ex, ey, h + 1.7, { cracked: true, alpha: t < hit ? 1 : back });
    b.mine(x, y, h, { rush: t > 0.36 && t < 0.75 ? 1 : 0 });
    b.blast(ex, ey - 6, 60, hit, 'gold', 0.45);
    b.scraps(ex, ey, hit, 11);
    [[0.13, 0.3], [0.5, 0.1], [0.89, 0.36]].forEach(([u, v], i) => {
      const land = hit + 0.62 + i * 0.09;
      const k = vcIn(t, hit, land - hit);
      const bx = lerp(ex, W * u, k);
      const by = lerp(ey, W * v, k);
      if (k > 0 && k < 1) {
        g.save();
        g.translate(bx, by - Math.sin(k * Math.PI) * 56);
        g.rotate(t * 10 + i);
        g.drawImage(vqMyBall(), -20, -20, 40, 40);
        g.fillStyle = Math.sin(t * 50) > 0 ? '#fff2b0' : '#ff9a3a';
        g.beginPath(); g.arc(10, -8, 4.4, 0, TAU); g.fill();
        g.restore();
      }
      b.blast(W * u, W * v, 66, land, 'fire', 0.55);
    });
  } },
  plates: { loop: 2.4, still: 0.74, draw(b, t) {
    const { g, W, ship } = b;
    const h = 0.12;
    const [x, y] = [W * 0.4, W * 0.7];
    b.wake(() => [x, y, h], 62);
    b.mine(x, y, h);
    const reach = ship.half + 26;
    [[0.7, -0.72], [1.3, -0.28], [1.9, -1.1]].forEach(([at, a], i) => {
      const [cx, cy] = [x + Math.cos(a) * reach, y - 8 + Math.sin(a) * reach];
      const k = (t - at) / 0.32;
      if (k < 0) {
        const d = (at - t) * W * 0.95;
        if (d < W) g.drawImage(vqHotBall(), cx + Math.cos(a) * d - 20, cy + Math.sin(a) * d - 20, 40, 40);
        return;
      }
      if (k >= 1) return;
      g.globalAlpha = 1 - k;
      for (const [w, color] of [[12 * (1 - k) + 3, 'rgba(214,60,44,0.9)'], [5, '#ffe9b0']]) {
        g.strokeStyle = color;
        g.lineWidth = w;
        g.beginPath(); g.arc(x, y - 8, reach + 16 * k, a - 0.62, a + 0.62); g.stroke();
      }
      for (let j = 0; j < 7; j++) { const q = a + (vcRand(j, i) - 0.5) * 1.8; const d = k * (18 + vcRand(j, i + 4) * 34); g.fillStyle = '#ffe08a'; g.beginPath(); g.arc(cx + Math.cos(q) * d, cy + Math.sin(q) * d, 2.8 * (1 - k * 0.5), 0, TAU); g.fill(); }
      g.globalAlpha = 1;
    });
    // 하트 둘
    for (let i = 0; i < 2; i++) { const pop = vcIn(t, 0.1 + i * 0.14, 0.22); const s = W * 0.044 * (pop < 1 ? 1.4 * Math.sin(pop * 2.2) : 1 + 0.06 * Math.sin(t * 5 + i)); if (pop > 0) eaHeart(g, W * (0.11 + i * 0.14), W * 0.13, s); }
  } },
  sails: { loop: 2.6, still: 0.5, draw(b, t) {
    const { g, W } = b;
    const at = q => { const p = (q / 2.6) * TAU; return [W * (0.5 + 0.2 * Math.sin(p)), W * 0.62, Math.cos(p) * 0.5]; };
    const [x, y, h] = at(t);
    b.wake(at, 250, 9);
    b.mine(x, y, h, { rush: 0.5 });
    g.lineCap = 'round';
    g.strokeStyle = '#f2fdff';
    for (let i = 0; i < 15; i++) {
      const k = (t * (1.3 + vcRand(i, 2) * 0.7) + vcRand(i, 3)) % 1;
      const px = W * vcRand(i, 1);
      g.globalAlpha = 0.5 * Math.sin(k * Math.PI);
      g.lineWidth = 1.6 + vcRand(i, 4) * 1.6;
      g.beginPath(); g.moveTo(px, k * W * 1.25 - W * 0.15); g.lineTo(px, k * W * 1.25 - W * 0.15 + W * 0.17); g.stroke();
    }
    g.globalAlpha = 1;
  } },
});

export const vcHas = id => Boolean(VC_SCENES[id]);
// (0, 0)~(size, size)에 장비 그림 한 장. t = 초(null이면 멈춘 그림). opt = { stage, parts(이미 단 것), char }
export function vcDraw(g, id, size, t, opt) {
  const scene = VC_SCENES[id];
  if (!scene) return false;
  const now = t === null ? scene.still : t % scene.loop;
  const b = vcBrush(g, now, { stage: clamp(opt.stage || 1, 1, 3), parts: [...new Set([...(opt.parts || []), id])], char: opt.char || 'pio', clock: t === null ? 3 : t });
  g.save();
  g.beginPath();
  g.rect(0, 0, size, size);
  g.clip();
  g.scale(size / b.W, size / b.W);
  b.sea(id === 'sails' ? 250 : 62);
  scene.draw(b, now);
  g.restore();
  return true;
}
