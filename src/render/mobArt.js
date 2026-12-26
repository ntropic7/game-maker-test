// v0.29 몹 그림(설계 docs/art/afterlight-v029-art-direction.md §3). 전 몹은 어두운 몸에 가는 선이라 밤 땅에 묻히고 눈만 떠다녔다.
// 종류마다 멀리서도 갈리는 윤곽 하나(나방 = 톱니 날개, 꼬리물이 = 큰 턱, 잿덩이 = 두 주먹, 밤송이 = 벌어진 껍질 속 밤톨 …)와 제 색 하나를 준다.
// 보스(bossArt.js)와 같은 재료를 쓴다: 굵은 먹선, 뼈빛 → 금빛 뿔 · 발톱, 어두운 몸에서 빛나는 눈.
// 그리는 함수는 모두 (g, pose, f, 색 묶음) 꼴이고 원점은 발밑 가운데(부엉이만 몸 가운데), 오른쪽을 본다. 굽기 · 자리 · 눈빛은 부르는 쪽
// (sprites.js · bestiaryFx.js · nightBeasts.js)이 맡고, 눈 자리는 여기 함수(mb…Eye)로 알려 준다.
import { TAU } from '../core/math.js';
import { penFigure, penPart, penBlob, penLimb, penOnly, penSide, penDot, penLine, penFill, penShadow, penBall, penSpike } from './pen.js';
import { brushKeep, brushMob } from './brush.js';
import { mbDrawBat, mbDrawHopper, mbDrawSpiderEgg, mbDrawStarbug, smBatBob, smHopperEye, smStarbugEye } from './stepMobArt.js';

const MB_FRAMES = 8;
const MB_BONE = Object.freeze(['#c08a3c', '#f2d48a', '#fff6d6']); // 뿔 · 발톱 · 엄니(보스와 같은 금빛 뼈)
const MB_SIDES = Object.freeze([-1, 1]);

// ───────────── 나방(moth): 재투성이 톱니 날개 + 복슬복슬한 목털 + 깃털 더듬이. 날갯짓 여덟 장 ─────────────
export const MB_MOTH = Object.freeze({
  ash: { wing: '#a27cb8', wingLight: '#d3addb', wingShade: '#6d4a8c', band: '#462a63', low: '#7d5796', lowShade: '#523574', ring: '#ffe6b4', core: '#f58a3a', fur: '#f0dfe0', furShade: '#bf9cb4', belly: '#8d6278', bellyDark: '#5b3b54', head: '#4d3159', ant: '#ecd3dc', halo: '#5f437c' },
  mist: { wing: '#86b2c4', wingLight: '#cdeaf0', wingShade: '#4f7c94', band: '#2b4e66', low: '#5f91a6', lowShade: '#39647a', ring: '#f2fff8', core: '#5fd6cc', fur: '#eef8f8', furShade: '#a3c4cc', belly: '#5f8390', bellyDark: '#3c5b68', head: '#2f4b5a', ant: '#dcf2f4', halo: '#3f6d80' },
});
const mbUp = f => Math.sin((f / MB_FRAMES) * TAU);
export const mbMothBob = f => mbUp(f - 0.7) * 3.4 - 2.4; // 날개를 내리칠 때 몸이 솟는다(그림자는 땅에)
export const MB_MOTH_EYE = Object.freeze({ x: 0, y: -25.4, spread: 3 });
export function mbDrawMoth(g, pose, f, P = MB_MOTH.ash) {
  const up = mbUp(f);
  const tx = 24.8 - up * up * 4.4;
  const ty = -31 - up * 12.5;
  penShadow(g, 10 + up * 1.4, 3.3, 0.36);
  g.translate(0, mbMothBob(f));
  penFigure(g, () => {
    for (const s of MB_SIDES) penSide(g, s, () => {
      // 아랫날개
      penPart(g, P.low, p => {
        p.moveTo(2, -20);
        p.quadraticCurveTo(13, -21 - up * 2, 18, -13 - up * 4);
        p.quadraticCurveTo(19, -8 - up * 3.4, 15, -4.6 - up * 2.4);
        p.lineTo(12, -8.4 - up * 1.8);
        p.lineTo(8.6, -3.4 - up);
        p.quadraticCurveTo(4, -9, 2, -13);
        p.closePath();
      }, { shade: P.lowShade, sx: 2.4, sy: 2, line: 0.8 });
      // 윗날개: 앞 가장자리는 크게 휘고 뒤는 불에 탄 톱니
      penPart(g, P.wing, p => {
        p.moveTo(2, -26);
        p.quadraticCurveTo(10, -38 - up * 5, tx, ty);
        p.quadraticCurveTo(tx + 2.6, ty + 5, tx - 0.6, ty + 10.4);
        p.lineTo(tx - 4.6, ty + 8.4);
        p.lineTo(tx - 5.6, ty + 15);
        p.lineTo(tx - 10, ty + 12);
        p.lineTo(tx - 12, ty + 18);
        p.quadraticCurveTo(8, -15, 2, -17);
        p.closePath();
      }, {
        shade: P.wingShade, light: P.wingLight, sx: 3, sy: 3.4, lx: 1.6, ly: 2, line: 0.9,
        inside: c => {
          // 가장자리 그을음 띠와 눈알 무늬(천적을 겁주는 큰 눈)
          c.strokeStyle = P.band;
          c.lineWidth = 3.4;
          c.lineJoin = 'round';
          c.beginPath();
          c.moveTo(tx + 1, ty + 1);
          c.lineTo(tx - 0.6, ty + 10.4);
          c.lineTo(tx - 4.6, ty + 8.4);
          c.lineTo(tx - 5.6, ty + 15);
          c.lineTo(tx - 10, ty + 12);
          c.lineTo(tx - 12, ty + 18);
          c.stroke();
        },
      });
      penDot(g, P.band, tx - 9.6, ty + 7, 4.4, 4, -0.4);
      penDot(g, P.ring, tx - 9.6, ty + 7, 3.4, 3, -0.4);
      penDot(g, P.core, tx - 9.2, ty + 7.2, 1.9, 1.8);
    });
    // 배
    penPart(g, P.belly, p => { p.moveTo(-5, -18); p.quadraticCurveTo(-5.4, -8, 0, -4.4); p.quadraticCurveTo(5.4, -8, 5, -18); p.closePath(); }, {
      shade: P.bellyDark, sx: 2, sy: 1, line: 0.8,
      inside: c => { c.strokeStyle = P.bellyDark; c.lineWidth = 1.2; c.beginPath(); for (const y of [-13.4, -10.2, -7.2]) { c.moveTo(-6, y); c.quadraticCurveTo(0, y + 2, 6, y); } c.stroke(); },
    });
    // 더듬이(깃털)
    for (const s of MB_SIDES) penSide(g, s, () => {
      penLimb(g, P.ant, 1.3, p => { p.moveTo(2.4, -30); p.quadraticCurveTo(4.6, -37, 10.6, -38.4); }, { inner: 0 });
      penLimb(g, P.ant, 1, p => { p.moveTo(4.6, -34.6); p.lineTo(6.8, -33.4); p.moveTo(6.8, -36.8); p.lineTo(8.8, -34.8); }, { inner: 0 });
    });
    // 목털: 아래가 뾰족뾰족한 털 깃
    penPart(g, P.fur, p => {
      p.moveTo(-8.6, -24.4);
      p.quadraticCurveTo(-9.4, -19, -7.4, -15.6); p.lineTo(-5, -18); p.lineTo(-3.2, -13.2); p.lineTo(0, -17); p.lineTo(3.2, -13.2); p.lineTo(5, -18); p.lineTo(7.4, -15.6);
      p.quadraticCurveTo(9.4, -19, 8.6, -24.4);
      p.quadraticCurveTo(0, -30, -8.6, -24.4);
      p.closePath();
    }, { shade: P.furShade, sx: 2.2, sy: 2.4, line: 0.8 });
    // 머리
    penBlob(g, P.head, 0, -26.2, 7.2, 5.8, 0, { light: P.lowShade, lx: 1, ly: 1.4, line: 0.8 });
  }, 1.9, 0.9, P.halo);
}

// ───────────── 꼬리물이(biter): 몸 절반이 턱인 밤 짐승. pose 0 걷기, 1 웅크려 노림(입을 벌린다), 2 돌진 ─────────────
export const MB_BITER = Object.freeze({
  night: { body: '#8a45b8', light: '#c886ec', shade: '#542477', belly: '#d79ae6', mane: ['#3b1758', '#7a3aa4', '#ff8ae6'], gum: '#7c1440', maw: '#2c0820', tail: '#ff8ae6', halo: '#6a3290' },
  reed: { body: '#6f9a4e', light: '#b3d57e', shade: '#3f6432', belly: '#d2e2a0', mane: ['#2c4a22', '#5a8438', '#d8f08a'], gum: '#7c2a30', maw: '#241410', tail: '#d8f08a', halo: '#466a34' },
});
const MB_BITER_HEAD = [[15, -15], [10, -11.5], [20, -14]];
const MB_BITER_OPEN = [0.2, 0.62, 0.5];
// 몸통의 자리(할당 없이): rise = 땅에서 뜬 높이, tilt = 앞뒤로 까딱이는 각, long = 늘어남(돌진)
const mbBiterOut = { rise: 0, tilt: 0, long: 1 };
function mbBiterBody(pose, f) {
  const ph = (f / MB_FRAMES) * TAU;
  const o = mbBiterOut;
  o.rise = pose === 1 ? 0 : pose === 2 ? 3 + Math.abs(Math.sin(ph)) * 4 : 2.6 + Math.abs(Math.sin(ph)) * 2.4;
  o.tilt = pose === 1 ? 0 : pose === 2 ? Math.sin(ph + 0.9) * 0.11 : Math.sin(ph * 2 + 0.6) * 0.045;
  o.long = pose === 2 ? 1 + Math.sin(ph) * 0.07 : 1;
  return o;
}
export function mbBiterEye(pose, f = 0, out = { x: 0, y: 0 }) {
  const [hx, hy] = MB_BITER_HEAD[pose];
  const { rise, tilt, long } = mbBiterBody(pose, f);
  const x = (hx + 3.2) * long;
  const y = hy - 5.2;
  out.x = x * Math.cos(tilt) - y * Math.sin(tilt);
  out.y = x * Math.sin(tilt) + y * Math.cos(tilt) - rise;
  return out;
}
export const MB_BITER_SPREAD = 2.7;
export function mbDrawBiter(g, pose, f, P = MB_BITER.night) {
  const ph = (f / MB_FRAMES) * TAU;
  const [hx, hy] = MB_BITER_HEAD[pose];
  const { rise, tilt, long } = mbBiterBody(pose, f);
  const back = pose === 1 ? -20 : pose === 2 ? -16 : -19;
  const tailUp = pose === 1 ? 9 : pose === 2 ? -2 + Math.sin(ph + 2.4) * 5 : Math.sin(ph + 1) * 6;
  const tailX = pose === 2 ? -36 : pose === 1 ? -26 : -31;
  const open = MB_BITER_OPEN[pose] + (pose === 0 ? Math.max(0, Math.sin(ph)) * 0.16 : pose === 1 ? Math.sin(ph * 2) * 0.05 : Math.sin(ph) * 0.08);
  const bob = 0;
  penShadow(g, (pose === 2 ? 25 : 21) - rise * 0.5, 4.6 - rise * 0.12, 0.4, -3);
  penFigure(g, () => {
    // 다리: 걸을 때는 대각선 두 발씩, 돌진할 때는 앞발과 뒷발이 함께 벌어졌다 모인다. 발은 땅을 딛는 동안 뒤로 밀린다
    const leg = (x, front, near, color) => {
      const o = pose === 2 ? (front ? 0 : Math.PI) + (near ? 0 : 0.5) : front === near ? 0 : Math.PI;
      const amp = pose === 1 ? 0 : pose === 2 ? 12 : 7.4;
      const dx = Math.sin(ph + o) * amp;
      const lift = pose === 1 ? 0 : Math.max(0, Math.cos(ph + o)) * (pose === 2 ? 7 : 5);
      const hipY = -7.5 - rise * 0.8;
      const kx = x + dx * 0.35 + (front ? -2.6 : 2.8);
      penLimb(g, color, 4.8, p => { p.moveTo(x * long, hipY); p.lineTo(kx, hipY * 0.52 - lift * 0.55); });
      penLimb(g, color, 4, p => { p.moveTo(kx, hipY * 0.52 - lift * 0.55); p.lineTo(x + dx + 1, -1.8 - lift); });
      penLimb(g, color, 3.6, p => { p.moveTo(x + dx + 0.6, -1.7 - lift); p.lineTo(x + dx + 4.2, -1.4 - lift * 0.8); });
      if (near) penOnly(() => { for (const k of [0, 1.7]) penLine(g, '#fff6e4', 1.1, p => { p.moveTo(x + dx + 4.2 + k * 0.6, -1.8 - lift * 0.8 + k * 0.5); p.lineTo(x + dx + 6.2 + k * 0.6, -0.7 - lift * 0.8 + k * 0.5); }); });
    };
    leg(7, true, false, P.shade);
    leg(-12, false, false, P.shade);
    g.save();
    g.translate(0, -rise);
    g.rotate(tilt);
    g.scale(long, 1 / long);
    // 꼬리 끝(빛나는 갈고리)
    penPart(g, P.tail, p => {
      p.moveTo(tailX + 3, -13 - tailUp); p.quadraticCurveTo(tailX - 6, -17 - tailUp, tailX - 5, -25 - tailUp);
      p.quadraticCurveTo(tailX + 0.6, -21 - tailUp, tailX + 6, -15.4 - tailUp); p.closePath();
    }, { line: 0.8 });
    // 등 가시 갈기
    for (let i = 0; i < 5; i++) {
      const k = i / 4;
      const x = hx - 9 - k * (hx - 9 - tailX - 9);
      const y = -13 + (back + 13) * Math.sin(Math.PI * (0.92 - k * 0.72)) - (k > 0.7 ? tailUp * 0.5 : 0) + bob * -0.4;
      penSpike(g, x, y + 2, -Math.PI / 2 - 0.62 - k * 0.3, 12.5 - k * 4.4, 3.4 - k * 0.8, -2, P.mane, { line: 0.7 });
    }
    // 몸통: 굵은 목에서 꼬리로 가늘어진다
    penPart(g, P.body, p => {
      p.moveTo(hx - 2, hy - 8 - bob);
      p.quadraticCurveTo(-3, back - 6 - bob, -14, back + 7 - bob * 0.5);
      p.quadraticCurveTo(-22, back + 11, tailX + 1, -15 - tailUp);
      p.quadraticCurveTo(tailX + 3, -9 - tailUp * 0.6, -16, -5);
      p.quadraticCurveTo(-4, -1.6, hx - 2, hy + 8);
      p.closePath();
    }, {
      shade: P.shade, light: P.light, sx: 1, sy: 4.4, lx: 0.6, ly: 1.8,
      inside: c => { c.fillStyle = P.belly; c.beginPath(); c.ellipse(0, -2, 17, 4.4, -0.06, 0, TAU); c.fill(); },
    });
    g.restore();
    leg(9, true, true, P.body);
    leg(-9, false, true, P.body);
    g.save();
    g.translate(0, -rise);
    g.rotate(tilt);
    g.scale(long, 1 / long);
    // 아래턱(벌어지는 만큼 돈다)
    g.save();
    g.translate(hx - 5, hy + 3 - bob);
    g.rotate(open * 0.62);
    penPart(g, P.maw, p => { p.moveTo(-2, -4); p.lineTo(17, -5); p.lineTo(16, 1); p.lineTo(-1, 4); p.closePath(); }, { line: 0 });
    penOnly(() => { for (let i = 0; i < 4; i++) penFill(g, '#fff6e4', p => { p.moveTo(4.6 + i * 3.4, 0.6); p.lineTo(6.3 + i * 3.4, -4.4 + (i === 3 ? -1.6 : 0)); p.lineTo(8 + i * 3.4, 0.6); p.closePath(); }); });
    penPart(g, P.body, p => { p.moveTo(-4, -2); p.quadraticCurveTo(-3, 6.4, 7, 6.2); p.quadraticCurveTo(17, 5.6, 19.4, -1.4); p.quadraticCurveTo(12, 2.4, 3, 0.4); p.closePath(); }, { shade: P.shade, sx: 0.6, sy: 2.4 });
    g.restore();
    // 머리 위쪽: 납작한 이마 + 위로 들린 코 + 윗니
    g.save();
    g.translate(hx - 5, hy - bob);
    g.rotate(-open * 0.3);
    penPart(g, P.gum, p => { p.moveTo(2, 0); p.lineTo(19, 0); p.lineTo(17, 3.4); p.lineTo(3, 3.6); p.closePath(); }, { line: 0 });
    penOnly(() => { for (let i = 0; i < 5; i++) penFill(g, '#fff6e4', p => { const x = 5.4 + i * 3.1; const l = i === 4 ? 6.6 : i % 2 ? 3.6 : 4.6; p.moveTo(x - 1.6, 0.2); p.lineTo(x, l); p.lineTo(x + 1.6, 0.2); p.closePath(); }); });
    // 뒤로 젖힌 뿔 둘
    penSpike(g, 0, -8, -Math.PI * 0.8, 12, 3, 3, MB_BONE, { line: 0.8 });
    penPart(g, P.body, p => {
      p.moveTo(-6, 2);
      p.quadraticCurveTo(-8, -10.6, 3, -11.6);
      p.quadraticCurveTo(12, -12, 16, -7.4);
      p.quadraticCurveTo(21.4, -7, 21.6, -2.4);
      p.quadraticCurveTo(21, 1.8, 15, 1.6);
      p.quadraticCurveTo(6, 0.6, 0, 3.4);
      p.closePath();
    }, { shade: P.shade, light: P.light, sx: 0.8, sy: 2.8, lx: 0.8, ly: 1.8 });
    // 눈두덩(화난 눈썹)과 콧구멍
    penFill(g, '#2a0d3c', p => { p.moveTo(3.4, -7.8); p.quadraticCurveTo(8, -8, 12, -3.4); p.quadraticCurveTo(7.4, -2, 4.4, -4); p.closePath(); });
    penDot(g, '#2a0d3c', 18.6, -4.4, 0.9, 0.7);
    penSpike(g, 3.6, -9.6, -Math.PI * 0.72, 10.6, 2.8, 2.4, MB_BONE, { line: 0.8 });
    g.restore();
    g.restore();
  }, 1.9, 0.9, P.halo);
}

// ───────────── 잿덩이(lump): 식지 않은 재가 뭉친 돌덩이. 두 주먹이 크다. pose 0 뒤뚱뒤뚱, 1 두 주먹을 치켜듦(내려찍기 예고) ─────────────
export const MB_LUMP = Object.freeze({
  ash: { rock: '#8d7a88', light: '#c9b6bd', shade: '#574658', dark: '#3b2d40', crack: '#ff8a2e', hot: '#ffe08a', ash: '#e4dad8', halo: '#5c4a60' },
  mud: { rock: '#7c7460', light: '#b9ae8c', shade: '#4c4636', dark: '#312d22', crack: '#ff8a2e', hot: '#ffe08a', ash: '#8fb06a', halo: '#55503c' },
});
export const MB_LUMP_SPREAD = 6.2;
// 걸음의 몸(할당 없이): side = 디딘 발 쪽(-1 · 1), up = 뜬 발의 높이(0~1), tilt · x · y = 몸통, press = 디딜 때의 눌림
const mbLumpOut = { side: 1, up: 0, tilt: 0, x: 0, y: 0, press: 0 };
function mbLumpBody(pose, f) {
  const o = mbLumpOut;
  if (pose === 1) { o.side = 1; o.up = 0; o.tilt = 0; o.x = 0; o.y = 2; o.press = 0; return o; }
  const u = ((f / MB_FRAMES) * 2) % 2;
  const k = u % 1;
  o.side = u < 1 ? 1 : -1;
  o.up = k < 0.68 ? Math.sin((k / 0.68) * Math.PI) : 0; // 들었다가 빨리 내려놓고 잠깐 버틴다
  o.press = k < 0.68 ? 0 : Math.sin(((k - 0.68) / 0.32) * Math.PI);
  const lean = Math.sin(Math.min(1, k / 0.68) * Math.PI);
  o.tilt = o.side * lean * 0.1;
  o.x = o.side * lean * 4;
  o.y = -lean * 3 + o.press * 2.6;
  return o;
}
export function mbLumpEye(pose, f = 0, out = { x: 0, y: 0 }) {
  const { tilt, x, y, press } = mbLumpBody(pose, f);
  const ex = 1.5 * (1 + press * 0.05);
  const ey = -36.4 * (1 - press * 0.06);
  out.x = x + ex * Math.cos(tilt) - ey * Math.sin(tilt);
  out.y = y + ex * Math.sin(tilt) + ey * Math.cos(tilt);
  return out;
}
function mbRock(g, x, y, r, seed, P, o) {
  penPart(g, P.rock, p => {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + seed;
      const k = r * (0.92 + ((i * 7 + seed * 10) % 3) * 0.07);
      if (i === 0) p.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
      else p.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    }
    p.closePath();
  }, { shade: P.shade, light: P.light, sx: r * 0.26, sy: r * 0.3, lx: 1.2, ly: 1.8, ...o });
}
export function mbDrawLump(g, pose, f, P = MB_LUMP.ash) {
  const ph = (f / MB_FRAMES) * TAU;
  const w = mbLumpBody(pose, f);
  const { side, up, tilt, press } = w;
  const wx = w.x;
  const wy = w.y;
  penShadow(g, 25 + press * 2 - up * 1.5, 6.4, 0.45);
  penFigure(g, () => {
    // 발: 디딘 발은 그대로, 다른 발은 번쩍 들었다 내려놓는다
    for (const q of MB_SIDES) { const lifts = pose === 0 && q !== side ? up : 0; mbRock(g, q * 12 + (lifts ? -q * lifts * 1.6 : 0), -5 - lifts * 8.5, 7.4, 0.3 + q * 0.4, P, {}); }
    // 뒤 주먹(치켜들면 머리 위)
    if (pose === 1) for (const s of MB_SIDES) {
      penLimb(g, P.shade, 10, p => { p.moveTo(s * 19, -32); p.quadraticCurveTo(s * 34, -37, s * 30, -52); }, { light: P.rock });
    }
    // 몸통: 어깨가 넓은 바윗덩이
    g.save();
    g.translate(wx, wy);
    g.rotate(tilt);
    g.scale(1 + press * 0.05, 1 - press * 0.06);
    penPart(g, P.rock, p => {
      p.moveTo(-9, -53); p.lineTo(6, -55); p.lineTo(18, -48); p.lineTo(25, -33); p.lineTo(23, -16); p.lineTo(14, -6); p.lineTo(-4, -4); p.lineTo(-18, -8);
      p.lineTo(-25, -22); p.lineTo(-23, -38); p.lineTo(-17, -47); p.closePath();
    }, {
      shade: P.shade, light: P.light, sx: 6, sy: 6, lx: 2, ly: 2.6,
      inside: c => {
        // 깎인 면
        c.fillStyle = 'rgba(255,240,240,0.14)';
        c.beginPath(); c.moveTo(-17, -47); c.lineTo(-9, -53); c.lineTo(2, -46); c.lineTo(-8, -40); c.closePath(); c.fill();
        c.fillStyle = 'rgba(30,16,36,0.2)';
        c.beginPath(); c.moveTo(18, -48); c.lineTo(25, -33); c.lineTo(23, -16); c.lineTo(13, -24); c.lineTo(12, -38); c.closePath(); c.fill();
      },
    });
    // 갈라진 틈(속불)
    const cracks = [[[-21, -30], [-14, -26], [-16, -19], [-9, -14]], [[21, -29], [15, -23], [17, -16], [10, -10]], [[-3, -53], [1, -47], [-2, -43]], [[-4, -13], [0, -9], [-1, -5]]];
    for (const [color, w] of [[P.dark, 4.6], [P.crack, 2.6], [P.hot, 1]]) penLine(g, color, w, p => { for (const c of cracks) { p.moveTo(c[0][0], c[0][1]); for (let i = 1; i < c.length; i++) p.lineTo(c[i][0], c[i][1]); } });
    // 얼굴: 무거운 눈썹 바위 아래 깊은 눈, 벌어진 입에서 불빛
    penFill(g, P.dark, p => { p.moveTo(-12, -40); p.lineTo(15, -40); p.lineTo(13, -32); p.lineTo(-10, -32); p.closePath(); });
    penFill(g, P.dark, p => { p.moveTo(-9, -27); p.lineTo(-5, -25); p.lineTo(-1, -27.6); p.lineTo(4, -25); p.lineTo(8, -27.4); p.lineTo(12, -25.6); p.lineTo(9, -18.6); p.lineTo(4, -20.6); p.lineTo(0, -18); p.lineTo(-4, -20.6); p.lineTo(-7.6, -19); p.closePath(); });
    penFill(g, P.crack, p => { p.moveTo(-6.4, -25); p.lineTo(-1, -25.8); p.lineTo(4, -23.6); p.lineTo(9, -25.2); p.lineTo(7.4, -21); p.lineTo(4, -22); p.lineTo(0, -20); p.lineTo(-4, -22); p.closePath(); });
    penPart(g, P.light, p => { p.moveTo(-16, -44); p.lineTo(-2, -45.4); p.lineTo(1.6, -39.6); p.lineTo(5, -45.4); p.lineTo(18, -43); p.lineTo(16, -37.6); p.lineTo(4.6, -38.4); p.lineTo(1.4, -35.4); p.lineTo(-2.6, -38.4); p.lineTo(-14, -38); p.closePath(); }, { shade: P.rock, sx: 1, sy: 2.2 });
    // 머리 위 재 더미(식은 흰 재)
    penPart(g, P.ash, p => { p.moveTo(-15, -49); p.quadraticCurveTo(-12, -57, -4, -56); p.quadraticCurveTo(3, -61, 9, -55); p.quadraticCurveTo(17, -54, 17, -48); p.lineTo(10, -50.6); p.lineTo(5, -48); p.lineTo(-1, -51); p.lineTo(-7, -48); p.closePath(); }, { shade: 'rgba(90,70,96,0.42)', sx: 2, sy: 2.4 });
    g.restore();
    // 앞 주먹
    if (pose === 1) {
      const shake = Math.sin(ph * 2) * 0.8;
      for (const s of MB_SIDES) {
        const x = s * 29 + shake;
        mbRock(g, x, -59, 12.4, 0.2 + s * 0.3, P, {});
        // 손가락 마디 틈과 달아오른 금
        penLine(g, P.dark, 1.3, p => { for (const d of [-5, 0, 5]) { p.moveTo(x + d, -68); p.lineTo(x + d, -62.6); } });
        penLine(g, P.crack, 2, p => { p.moveTo(x - 6, -58); p.lineTo(x - 1, -54); p.lineTo(x + 5, -57.6); });
        penLine(g, P.hot, 0.8, p => { p.moveTo(x - 5, -57.6); p.lineTo(x - 1, -54.4); p.lineTo(x + 4, -57.2); });
      }
    } else for (const s of MB_SIDES) {
      // 주먹은 발과 엇갈려 앞뒤로 흔들리고, 디딜 때 함께 처진다
      const swing = (s === side ? 1 : -0.7) * up;
      const fx = s * 27 + wx * 0.8 - s * Math.max(0, swing) * 3.4;
      const fy = -10 + wy * 0.6 - Math.max(0, swing) * 9 + press * 1.6;
      penLimb(g, P.shade, 8, p => { p.moveTo(s * 21 + wx, -32 + wy); p.quadraticCurveTo(s * 31 + wx, -24 + wy, fx, fy - 4); });
      mbRock(g, fx, fy, 9.8, 0.4 + s * 0.5, P, {});
      penLine(g, P.crack, 1.4, p => { p.moveTo(fx - 4, fy - 2); p.lineTo(fx, fy + 1.4); p.lineTo(fx + 3.6, fy - 1.6); });
    }
  }, 2.2, 1, P.halo);
}

// ───────────── 빛갉이(gnawer): 훔친 빛 주머니를 진 갑충 애벌레. 자리(마디 · 머리 · 턱)는 부르는 쪽 자세 계산(bxGnawPose)을 그대로 쓴다 ─────────────
export const MB_GNAWER = Object.freeze({
  night: { plate: '#5f86d6', light: '#b4d0ff', shade: '#30488e', soft: '#223266', head: '#3a549e', headLight: '#8fb0f4', headShade: '#1f2f62', leg: '#2a3c74', halo: '#3f5aa2', moss: null },
  moss: { plate: '#6fa36a', light: '#c4e6a8', shade: '#3a6242', soft: '#264430', head: '#4d7a50', headLight: '#a8d08c', headShade: '#28452e', leg: '#2e5036', halo: '#467a4c', moss: '#b8dc7a' },
});
// 마디 자리(할당 없이): pose 0 물결치며 기어감, 1 앞몸을 들고 턱을 딱딱
export const MB_GNAW_R = Object.freeze([5.4, 6.4, 7.0, 7.0, 6.6]);
const mbGnawSeg = { x: new Float32Array(5), y: new Float32Array(5), hx: 0, hy: 0, open: 0 };
const MB_GNAW_REAR = Object.freeze([0, 0, 1.6, 4.8, 9]);
const MB_GNAW_PUSH = Object.freeze([0, 0, 0, 0.6, 1.6]);
export function mbGnawPose(pose, f) {
  const ph = (f / MB_FRAMES) * TAU;
  const s = mbGnawSeg;
  for (let i = 0; i < 5; i++) {
    const r = MB_GNAW_R[i];
    s.x[i] = -15 + i * 5.6;
    if (pose === 0) {
      s.y[i] = -r + 0.6 - Math.max(0, Math.sin(ph - i * 1.15)) * 6;
      s.x[i] += Math.cos(ph - i * 1.15) * 1.9; // 솟은 마디 쪽으로 몸이 모였다가 펴진다
    }
    else {
      s.x[i] += MB_GNAW_PUSH[i];
      s.y[i] = -r + 0.6 - MB_GNAW_REAR[i] - Math.sin(ph * 2) * (i >= 3 ? 1.3 : 0.3);
    }
  }
  s.hx = s.x[4] + (pose === 0 ? 6.4 : 5.8);
  s.hy = s.y[4] - (pose === 0 ? 1.2 : 4);
  s.open = pose === 1 ? 1.2 + Math.max(0, Math.sin(ph * 2)) * 3.4 : 0.7 + Math.abs(Math.sin(ph)) * 0.8;
  return s;
}
export function mbDrawGnawer(g, pose, f, P = MB_GNAWER.night) {
  const ph = (f / MB_FRAMES) * TAU;
  const s = mbGnawPose(pose, f);
  const R = MB_GNAW_R;
  penShadow(g, 18, 4.4, 0.4);
  penFigure(g, () => {
    // 다리
    for (let i = 0; i < 5; i++) {
      const k = Math.sin(ph - i * 1.15);
      const y = s.y[i] + R[i] - 2;
      penLimb(g, P.leg, 2.4, p => { p.moveTo(s.x[i], y); p.lineTo(s.x[i] + 1.6 + k * 1.6, Math.min(-0.8, y + 3)); }, { inner: 0.6 });
    }
    // 마디: 겹겹이 포갠 등딱지
    for (let i = 0; i < 5; i++) {
      const x = s.x[i];
      const y = s.y[i];
      const r = R[i] + 0.9;
      penBlob(g, P.soft, x, y + 0.6, r, r * 0.92, 0, { line: 0.7 });
      penPart(g, P.plate, p => { p.moveTo(x - r, y + 1.6); p.quadraticCurveTo(x - r * 0.98, y - r * 1.12, x + 0.4, y - r * 1.06); p.quadraticCurveTo(x + r * 1.06, y - r * 0.94, x + r * 1.04, y + 2.4); p.quadraticCurveTo(x, y - 0.6, x - r, y + 1.6); p.closePath(); }, { shade: P.shade, light: P.light, sx: 1.8, sy: 1.8, lx: 1, ly: 1.7, line: 0.8 });
      if (P.moss && i !== 2) penDot(g, P.moss, x - 1.4, y - r + 1.2, 2.4, 1.3);
    }
    // 훔친 빛 주머니: 등딱지 위에 붙은 유리 같은 금빛 알
    const cx = s.x[2] - 0.6;
    const cy = s.y[2] - R[2] - 1.6;
    penBlob(g, penBall(g, cx, cy, 9, ['#fffdf0', '#ffe690', '#ffb63e', '#c96a14']), cx, cy, 8.8, 7, -0.08, { line: 0.8 });
    penDot(g, 'rgba(255,255,255,0.95)', cx - 3.4, cy - 2.8, 2.2, 1.3, -0.5);
    penLine(g, 'rgba(160,80,10,0.7)', 1, p => { p.moveTo(cx - 5, cy + 4.4); p.quadraticCurveTo(cx, cy + 6.4, cx + 5.6, cy + 3.6); });
    // 큰 턱(사슴벌레처럼 앞으로 굽었다): 위 · 아래
    const { hx, hy, open } = s;
    penPart(g, MB_BONE[1], p => { p.moveTo(hx + 3, hy - 3.4); p.quadraticCurveTo(hx + 12, hy - 7 - open * 0.7, hx + 14.4, hy + 0.6 - open * 0.9); p.quadraticCurveTo(hx + 10.4, hy - 2 - open * 0.3, hx + 4.4, hy + 1); p.closePath(); }, { shade: MB_BONE[0], sx: 0.6, sy: 1.2, line: 0.8 });
    penPart(g, MB_BONE[1], p => { p.moveTo(hx + 3, hy + 2); p.quadraticCurveTo(hx + 10, hy + 6.4 + open, hx + 13, hy + 1.4 + open * 0.9); p.quadraticCurveTo(hx + 9, hy + 3, hx + 4, hy - 0.4); p.closePath(); }, { shade: MB_BONE[0], sx: 0.6, sy: 1.2, line: 0.8 });
    // 머리
    penBlob(g, P.head, hx, hy, 7, 6.6, 0, { shade: P.headShade, light: P.headLight, sx: 1.6, sy: 2, lx: 1, ly: 1.7, line: 0.8 });
    penFill(g, 'rgba(10,14,34,0.55)', p => { p.ellipse(hx + 2.6, hy - 0.6, 3.6, 3, 0.1, 0, TAU); });
    // 더듬이(끝에 훔친 빛 방울)
    penLimb(g, P.headShade, 1.3, p => { p.moveTo(hx - 1, hy - 5.6); p.quadraticCurveTo(hx - 2.4, hy - 11, hx - 6, hy - 12); p.moveTo(hx + 1.6, hy - 6); p.quadraticCurveTo(hx + 1.6, hy - 12, hx - 0.8, hy - 14); }, { inner: 0 });
    penBlob(g, '#ffd86e', hx - 6.2, hy - 12.2, 1.9, 1.9, 0, { line: 0.5 });
    penBlob(g, '#ffd86e', hx - 1, hy - 14.2, 1.8, 1.8, 0, { line: 0.5 });
  }, 1.9, 0.9, P.halo);
}

// ───────────── 밤송이(burr): 벌어진 가시 껍질 속에서 윤나는 밤톨이 노려본다. pose 0 보통, 1 부풀기(가시가 곤두서고 끝이 달아오른다), 2 쉬기(처짐) ─────────────
export const MB_BURR = Object.freeze({
  orchard: { back: ['#4a4a18', '#8a8a2c', '#e6dc7a'], front: ['#6c6a22', '#b4b23e', '#fff3a4'], hot: ['#8a4a14', '#f0a030', '#fff2b0'], shell: '#8c8a30', shellShade: '#4e4e1c', shellLight: '#d2ce62', gap: '#2a1408', nut: '#a4561f', nutLight: '#f0a860', nutShade: '#5e2a10', cap: '#e8c896', mouth: '#2a0f08', halo: '#6a6a24' },
  caltrop: { back: ['#20343e', '#46707e', '#bfe6ee'], front: ['#2e4c58', '#6a9caa', '#e8fbff'], hot: ['#8a4a14', '#f0a030', '#fff2b0'], shell: '#5a8492', shellShade: '#2c4a56', shellLight: '#a8d4de', gap: '#0c1a20', nut: '#d8ceb0', nutLight: '#fffbe8', nutShade: '#8f866c', cap: '#6a5f4a', mouth: '#14242a', halo: '#40707e' },
});
export const mbBurrCenter = (pose, f) => (pose === 1 ? -17 : pose === 2 ? -15 : -17.4 - Math.abs(mbUp(f / 2)) * 1.6);
const MB_BURR_TURN = TAU / 6; // 한 바퀴(여덟 장)에 도는 각: 가시 무늬가 셋마다 같아 이만큼 돌면 처음 그림으로 이어진다
export function mbDrawBurr(g, pose, f, P = MB_BURR.orchard) {
  const cy = mbBurrCenter(pose, f);
  const ph = (f / MB_FRAMES) * TAU;
  const puff = pose === 1 ? 1.16 : pose === 2 ? 0.92 : 1;
  const droop = pose === 2 ? 0.34 : 0;
  penShadow(g, 13.5 * puff, 4, 0.42);
  penFigure(g, () => {
    // 짧은 발(쉴 때만 내민다: 다닐 때는 구른다)
    if (pose === 2) for (const s of MB_SIDES) penLimb(g, P.nutShade, 3.4, p => { p.moveTo(s * 5, cy + 11); p.lineTo(s * 6.4 + Math.sin(ph) * s * 1.2, -1.4); });
    // 뒤 가시(윤곽)
    const n = 18;
    const roll = pose === 0 ? (f / MB_FRAMES) * MB_BURR_TURN : 0;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.1 + roll;
      const down = Math.max(0, Math.sin(a + Math.PI / 2 + Math.PI)); // 위쪽 가시일수록 처진다
      const side = Math.cos(a) >= 0 ? 1 : -1;
      const len = (8.6 + (i % 3) * 2.2) * puff;
      penSpike(g, Math.cos(a) * 11.4 * puff, cy + Math.sin(a) * 11 * puff, a + droop * down * side, len, 3.1, ((i % 3) - 1) * 1.6, pose === 1 ? P.hot : P.back, { line: 0.6 });
    }
    // 껍질 공
    penBlob(g, P.shell, 0, cy, 13.4 * puff, 12.8 * puff, 0, { shade: P.shellShade, light: P.shellLight, sx: 3.6, sy: 3.8, lx: 1.6, ly: 2, line: 0.9 });
    // 앞 가시(얼굴 둘레)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.24 + roll;
      const r = 10.6 * puff;
      penSpike(g, Math.cos(a) * r, cy + Math.sin(a) * r * 0.96, a + (Math.sin(a) < 0 ? droop * (Math.cos(a) >= 0 ? 1 : -1) : 0), 6.8 * puff, 2.4, 0, pose === 1 ? P.hot : P.front, { line: 0.55 });
    }
    // 벌어진 틈과 밤톨
    penPart(g, P.gap, p => { const w = 10.2 * puff; const h = 8.4 * puff; p.moveTo(-w, cy + 0.6); p.lineTo(-w * 0.62, cy - h * 0.66); p.lineTo(-w * 0.3, cy - h * 0.62); p.lineTo(0, cy - h); p.lineTo(w * 0.34, cy - h * 0.6); p.lineTo(w * 0.66, cy - h * 0.7); p.lineTo(w, cy + 0.6); p.lineTo(w * 0.6, cy + h * 0.82); p.lineTo(w * 0.2, cy + h * 0.7); p.lineTo(-w * 0.2, cy + h); p.lineTo(-w * 0.62, cy + h * 0.74); p.closePath(); }, { line: 0.7 });
    penPart(g, P.nut, p => { p.moveTo(0, cy - 7.4 * puff); p.quadraticCurveTo(8.6 * puff, cy - 5.4 * puff, 8.2 * puff, cy + 1.6); p.quadraticCurveTo(6 * puff, cy + 7 * puff, 0, cy + 7 * puff); p.quadraticCurveTo(-6 * puff, cy + 7 * puff, -8.2 * puff, cy + 1.6); p.quadraticCurveTo(-8.6 * puff, cy - 5.4 * puff, 0, cy - 7.4 * puff); p.closePath(); }, { shade: P.nutShade, light: P.nutLight, sx: 2, sy: 2.6, lx: 1.2, ly: 1.6, line: 0.7 });
    // 찌푸린 눈썹 · 입
    const ey = cy - 1.4;
    for (const s of MB_SIDES) penLine(g, P.mouth, 1.7, p => { p.moveTo(s * 1.8, ey - 1.4 + (pose === 2 ? -1 : 0)); p.lineTo(s * 6.6, ey - 3.8 + (pose === 2 ? 1.6 : 0)); });
    if (pose === 1) { penFill(g, P.mouth, p => { p.ellipse(0, cy + 4.2, 3.4, 2.4, 0, 0, TAU); }); penFill(g, '#ff9a2e', p => { p.ellipse(0, cy + 4.8, 2.2, 1.3, 0, 0, TAU); }); }
    else penLine(g, P.mouth, 1.3, p => { if (pose === 2) { p.moveTo(-2, cy + 4.6); p.lineTo(2, cy + 4.6); } else { p.moveTo(-3, cy + 4.4); p.lineTo(-1.4, cy + 3.2); p.lineTo(0, cy + 4.6); p.lineTo(1.4, cy + 3.2); p.lineTo(3, cy + 4.4); } });
  }, 1.8, 0.9, P.halo);
}

// ───────────── 썩은 사과(apple): 깡충 뛰는 큰 입. 곰팡이가 흘러내리고 벌레가 내다본다 ─────────────
export const MB_APPLE = Object.freeze({
  rot: { skin: '#c8323e', light: '#ff8a7a', shade: '#7c1430', rot: '#7f8a2c', rotDark: '#4c5418', rotLight: '#c8d45a', maw: '#2c0814', flesh: '#f6dc9a', stem: '#6e4522', leaf: '#8a9a34', worm: '#d8ea84', fume: '#a8c83c', halo: '#7a2438' },
  drowned: { skin: '#6f7fc4', light: '#c4d0ff', shade: '#3a4482', rot: '#3f8a72', rotDark: '#235a4a', rotLight: '#8fe0c0', maw: '#141632', flesh: '#dfe8f4', stem: '#3e4a4a', leaf: '#4a8a70', worm: '#d8eef4', fume: '#9fe8ee', halo: '#46549a' },
});
// 깡충 뛰기: 뜬 높이와 납작 눌림(할당 없이 같은 자리에 돌려준다)
const mbHopOut = { hop: 0, sx: 1, sy: 1, cy: 0 };
export function mbAppleHop(f) {
  const k = (((f / MB_FRAMES) % 1) + 1) % 1;
  const o = mbHopOut;
  if (k < 0.2) { const e = Math.sin((k / 0.2) * Math.PI * 0.5); o.hop = 0; o.sx = 1 + 0.17 * e; o.sy = 1 - 0.23 * e; }
  else if (k < 0.84) { const u = (k - 0.2) / 0.64; const fast = Math.abs(1 - 2 * u); o.hop = 4 * u * (1 - u) * 15; o.sx = 1.03 - 0.13 * fast; o.sy = 0.97 + 0.17 * fast; }
  else { const e = 1 - (k - 0.84) / 0.16; o.hop = 0; o.sx = 1 + 0.2 * e; o.sy = 1 - 0.22 * e; }
  o.cy = -13.6 * o.sy - o.hop; // 몸 가운데: 눌려도 바닥은 땅에 붙는다
  return o;
}
// 뛰거나 성큼 딛는 몸은 땅에 붙은 동안 제자리에 있고 뜬 동안 나아간다. 코어의 자리는 고르게 가므로 그 차이를 한 바퀴 거리의 몫으로 돌려준다
export function mbHopSlip(kind, k) {
  if (kind === 'apple') return k < 0.2 ? 0.02 - k : k < 0.84 ? 0.02 + (k - 0.2) / 0.64 - k : 1.02 - k; // 땅: 0.84 → 다음 0.2
  const u = (k * 2) % 1; // 잿덩이: 한 바퀴에 두 걸음, 발을 든 0.68 동안만 나아간다
  return ((u < 0.68 ? u / 0.68 : 1) - u - 0.12) * 0.5;
}
export function mbDrawApple(g, pose, f, P = MB_APPLE.rot) {
  const { hop, sx, sy, cy } = mbAppleHop(f);
  const ph = (f / MB_FRAMES) * TAU;
  penShadow(g, 13.4 * sx - hop * 0.34, 4.2 - hop * 0.09, 0.42 - hop * 0.008);
  // 썩은 김(위로 꼬불꼬불)
  g.save();
  g.globalAlpha = 0.7;
  for (const [x, o] of [[-6, 0], [6.4, 2.4]]) penLine(g, P.fume, 1.5, p => { const y = -32 + (13.6 + cy) * 0.8; p.moveTo(x, y); p.quadraticCurveTo(x + 3.4 + Math.sin(ph + o), y - 3.6, x, y - 7); p.quadraticCurveTo(x - 3.4 + Math.sin(ph + o), y - 10.4, x + 0.6, y - 13.6); });
  g.restore();
  g.save();
  g.translate(0, cy);
  g.scale(sx, sy);
  penFigure(g, () => {
    // 꼭지와 시든 잎
    penLimb(g, P.stem, 2.6, p => { p.moveTo(0.4, -11); p.quadraticCurveTo(0, -15.6, 3.2, -18); });
    penPart(g, P.leaf, p => { p.moveTo(1.6, -14.6); p.quadraticCurveTo(7, -20, 12.4, -16); p.quadraticCurveTo(8.4, -11.6, 1.6, -14.6); p.closePath(); }, { shade: P.rotDark, sx: 0.4, sy: 1.6, line: 0.7 });
    // 사과 몸: 어깨가 둘로 솟고 아래가 좁다
    penPart(g, P.skin, p => {
      p.moveTo(0, -11.4);
      p.quadraticCurveTo(5, -16, 11.4, -12.2); p.quadraticCurveTo(17, -7.6, 15, 1.6); p.quadraticCurveTo(12, 12.6, 4.6, 13.4); p.quadraticCurveTo(0, 11.6, -4.6, 13.4);
      p.quadraticCurveTo(-12, 12.6, -15, 1.6); p.quadraticCurveTo(-17, -7.6, -11.4, -12.2); p.quadraticCurveTo(-5, -16, 0, -11.4); p.closePath();
    }, {
      shade: P.shade, light: P.light, sx: 3.4, sy: 3.4, lx: 1.5, ly: 2,
      inside: c => {
        // 흘러내리는 곰팡이
        c.fillStyle = P.rot;
        c.beginPath(); c.moveTo(-18, -16); c.lineTo(2, -16); c.quadraticCurveTo(0, -8.6, -3, -9.4); c.quadraticCurveTo(-5, -10, -5.6, -5.6); c.quadraticCurveTo(-7, -1.4, -8.8, -5); c.quadraticCurveTo(-10.4, -8, -11.6, -1.4); c.quadraticCurveTo(-13, 3.4, -15, 0); c.lineTo(-19, 0); c.closePath(); c.fill();
        c.fillStyle = P.rotLight;
        for (const [x, y, r] of [[-8.6, -10, 1.7], [-12, -6.4, 1.2], [-4, -12, 1]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
      },
    });
    penDot(g, 'rgba(255,255,255,0.72)', 5.6, -10.4, 2.8, 1.3, 0.4);
    // 갈라진 큰 입: 이빨은 하얀 과육
    const jaw = 1 + Math.min(1, hop / 9) * 3.4; // 뜬 동안 입을 쩍 벌린다
    penPart(g, P.maw, p => { p.moveTo(-10.6, 2.6); p.quadraticCurveTo(0, 5, 10.8, 1.6); p.quadraticCurveTo(9.4, 9.6 + jaw, 0.4, 10 + jaw); p.quadraticCurveTo(-8, 9.6 + jaw, -10.6, 2.6); p.closePath(); }, { line: 0.8 });
    penFill(g, P.flesh, p => { for (let i = 0; i < 5; i++) { const x = -8 + i * 3.9; const y = 3.5 + Math.sin((i / 4) * Math.PI) * 0.9; p.moveTo(x - 1.8, y); p.lineTo(x, y + 3.8); p.lineTo(x + 1.8, y); } });
    penFill(g, P.flesh, p => { for (let i = 0; i < 3; i++) { const x = -4 + i * 4.2; const y = 9.6 + jaw - Math.abs(i - 1) * 0.9; p.moveTo(x - 1.7, y); p.lineTo(x, y - 3.4); p.lineTo(x + 1.7, y); } });
    // 벌레 구멍과 내다보는 벌레
    penBlob(g, P.maw, 11.6, -4, 2.9, 2.6, 0, { line: 0.6 });
    penBlob(g, P.worm, 12.8 + Math.sin(ph) * 0.8, -4.8, 2.5, 2.2, 0.2, { line: 0.7 });
    penDot(g, '#2a1a10', 13.6 + Math.sin(ph) * 0.8, -5.2, 0.7);
    // 눈구멍(찌푸림)
    for (const s of MB_SIDES) penFill(g, P.maw, p => { p.moveTo(s * 1.4, -2.2); p.quadraticCurveTo(s * 4, -7, s * 9.4, -7.4); p.quadraticCurveTo(s * 9, -1.6, s * 5, -0.8); p.quadraticCurveTo(s * 2.4, -0.8, s * 1.4, -2.2); p.closePath(); });
  }, 1.9, 0.9, P.halo);
  g.restore();
}

// ───────────── 애벌레(worm): 사과에서 튀어나온 통통한 연두 벌레 ─────────────
export const MB_WORM = Object.freeze({
  lime: { body: '#c2dc5a', light: '#f2ffb0', shade: '#7e9a34', head: '#8a3f24', headLight: '#d88a58', halo: '#66802a' },
  mist: { body: '#b4d2de', light: '#f4ffff', shade: '#6f93a4', head: '#2e4458', headLight: '#7fa8c0', halo: '#51778a' },
});
export function mbDrawWorm(g, pose, f, P = MB_WORM.lime) {
  const ph = (f / MB_FRAMES) * TAU;
  penShadow(g, 10, 2.8, 0.36);
  penFigure(g, () => {
    const R = [2.6, 3.5, 4.2, 4.3];
    let hx = 0;
    let hy = 0;
    // 꽁무니 가시
    const back = Math.max(0, Math.sin(ph * 2)) * 3.8;
    penSpike(g, -10.4 + Math.cos(ph * 2) * 1.3, -3 - back, Math.PI + 0.7, 5, 1.5, 1.2, MB_BONE, { line: 0.5 });
    for (let i = 0; i < 4; i++) {
      const lift = Math.max(0, Math.sin(ph * 2 - i * 1.3)) * 3.8;
      const x = -8.4 + i * 4.1 + Math.cos(ph * 2 - i * 1.3) * 1.3;
      const y = -R[i] + 0.2 - lift;
      if (i > 0) penSpike(g, x - 0.4, y - R[i] + 1.2, -Math.PI / 2 - 0.35, 3.4, 1.5, -0.6, [P.shade, P.light], { line: 0.5 });
      penBlob(g, P.body, x, y, R[i], R[i], 0, {
        shade: P.shade, light: P.light, sx: 1.1, sy: 1.6, lx: 0.7, ly: 1.1, line: 0.7,
        inside: c => { c.fillStyle = P.head; c.globalAlpha = 0.7; c.beginPath(); c.ellipse(x - 0.6, y - R[i] * 0.52, 1.1, 0.9, 0, 0, TAU); c.fill(); c.globalAlpha = 1; },
      });
      if (i === 3) { hx = x + 4.4; hy = y - 0.8; }
    }
    // 큰 집게턱 둘
    penSpike(g, hx + 2.2, hy + 2.4, 0.62, 5.4, 1.5, -2, MB_BONE, { line: 0.5 });
    penSpike(g, hx + 3, hy + 0.6, 0.1, 5, 1.3, 1.6, MB_BONE, { line: 0.5 });
    for (const [x, a] of [[-1.6, -2.1], [1.2, -1.5]]) penSpike(g, hx + x, hy - 2.6, a, 4.2, 0.9, 0.5, P.head, { line: 0.4 });
    penBlob(g, P.head, hx, hy, 4.5, 4.1, 0, { light: P.headLight, lx: 0.9, ly: 1.3, line: 0.7 });
  }, 1.4, 0.7, P.halo);
}
export function mbWormEye(f, out) {
  const ph = (f / MB_FRAMES) * TAU;
  const lift = Math.max(0, Math.sin(ph * 2 - 3 * 1.3)) * 3.8;
  out.x = -8.4 + 3 * 4.1 + 4.4 + Math.cos(ph * 2 - 3 * 1.3) * 1.3;
  out.y = -4 + 0.2 - lift - 0.8;
  return out;
}

// 앞에서 본 날개 한 쌍(부엉이 · 해오라기): 손목에서 한 번 꺾이고 깃 여섯이 칼날처럼 벌어진다. 어깨깃은 밝은 겹
const MB_WING_TIP = Object.freeze([[34, -7.6], [33, -0.6], [29.4, 5.8], [24, 10.4], [17, 12.8], [9.6, 12.6]]);
const MB_WING_GAP = Object.freeze([[26, -5.8], [24.4, -1], [21, 2.8], [16.4, 5.4], [10.8, 7]]);
const MB_OWL_WING = Object.freeze({ far: '#46538f', farShade: '#262e58', vane: '#8595d6', near: '#7283cc', nearShade: '#4b5899', nearLight: '#c0ccff' });
const MB_HERON_WING = Object.freeze({ far: '#2c3448', farShade: '#141a28', vane: '#6d7c98', near: '#8e9bb4', nearShade: '#55617a', nearLight: '#e6eef8' });
function mbWings(g, flap, W) {
  const T = MB_WING_TIP;
  const G = MB_WING_GAP;
  for (const s of MB_SIDES) penSide(g, s, () => {
    g.save();
    g.translate(6, -3);
    g.rotate(-(0.06 + flap * 0.62));
    penPart(g, W.far, p => {
      p.moveTo(-1, -5);
      p.quadraticCurveTo(7, -16, 19, -14.6);
      p.quadraticCurveTo(28, -13.4, T[0][0], T[0][1]);
      for (let i = 0; i < 5; i++) { p.lineTo(G[i][0], G[i][1]); p.quadraticCurveTo(G[i][0] + 4, G[i][1] - 0.6 + i * 0.5, T[i + 1][0], T[i + 1][1]); }
      p.quadraticCurveTo(3, 9, -1, 6.6);
      p.closePath();
    }, { shade: W.farShade, sx: 0.8, sy: 3.4, inside: c => {
      c.strokeStyle = W.vane; c.lineWidth = 1.5; c.lineCap = 'round'; c.beginPath();
      T.forEach(([x, y], i) => { c.moveTo(12 - i * 0.9, -7 + i * 2); c.lineTo(x - 2.6, y - 1); }); c.stroke();
      c.strokeStyle = 'rgba(21,14,40,0.7)'; c.lineWidth = 0.9; c.beginPath();
      G.forEach(([x, y], i) => { c.moveTo(9 - i, -5 + i * 1.9); c.lineTo(x, y); }); c.stroke();
    } });
    penPart(g, W.near, p => {
      p.moveTo(-1, -5); p.quadraticCurveTo(7, -16, 19, -14.6); p.quadraticCurveTo(24, -13.8, 26.6, -11.4);
      p.quadraticCurveTo(23, -10.4, 21, -7.4); p.quadraticCurveTo(18, -7.6, 15.4, -3.8); p.quadraticCurveTo(12, -4.6, 9, 0); p.quadraticCurveTo(5, -1.4, -1, 3); p.closePath();
    }, { shade: W.nearShade, light: W.nearLight, sx: 0.8, sy: 2.6, lx: 0.8, ly: 1.8, line: 0.7 });
    g.restore();
  });
}
// 가슴 털 세 겹(톱니 끝)
function mbBreast(g, colors, ink) {
  [[3.4, 7.4], [6.8, 6.4], [10, 4.4]].forEach(([y, w], n) => penPart(g, colors[n], p => {
    p.moveTo(-w, y - 5); p.quadraticCurveTo(0, y - 8, w, y - 5);
    for (let i = 0; i <= 4; i++) { const x = w - (i * w) / 2; p.lineTo(x, y - 1); if (i < 4) p.lineTo(x - w / 4, y + 1.6); }
    p.closePath();
  }, { line: 0.6, ink }));
}
const mbBirdBody = p => { p.moveTo(-12, -4); p.quadraticCurveTo(-14, 6, -7.6, 13); p.lineTo(-4.6, 11.8); p.lineTo(-2, 15.4); p.lineTo(0.4, 12.6); p.lineTo(3, 15.2); p.lineTo(5, 11.8); p.lineTo(8, 12.8); p.quadraticCurveTo(14, 6, 12, -4); p.closePath(); };

// ───────────── 도둑 부엉이(owl): 눈만 뚫은 복면을 쓰고 발톱을 세운 큰 새. 원점 = 몸 가운데 ─────────────
export function mbDrawOwl(g, pose, f) {
  const ph = (f / MB_FRAMES) * TAU;
  const flap = Math.sin(ph);
  const wave = Math.sin(ph * 2) * 1.8;
  penFigure(g, () => {
    // 복면 매듭 끈
    penPart(g, '#c23a4c', p => { p.moveTo(8, -9); p.quadraticCurveTo(15, -13 + wave, 23, -8.6 + wave); p.lineTo(19.4, -5 + wave); p.quadraticCurveTo(13, -7.4, 8, -5.4); p.closePath(); }, { shade: '#6e1c34', sx: 0, sy: 1.4, line: 0.7 });
    penPart(g, '#c23a4c', p => { p.moveTo(8, -7); p.quadraticCurveTo(13, -4 + wave * 0.6, 19, 0 + wave); p.lineTo(14, 1.4 + wave * 0.6); p.quadraticCurveTo(11, -3, 7.4, -4.4); p.closePath(); }, { shade: '#6e1c34', sx: 0, sy: 1.4, line: 0.7 });
    mbWings(g, flap, MB_OWL_WING);
    // 꼬리깃
    for (const [x, a] of [[-4.4, 0.34], [4.4, -0.34], [-1.8, 0.1], [1.8, -0.1]]) penSpike(g, x, 9, Math.PI / 2 + a, 11, 3, 0, ['#46538f', '#2a3260'], { line: 0.7 });
    // 앞으로 뻗은 발톱
    for (const s of MB_SIDES) {
      for (const k of [-1, 0, 1]) penSpike(g, s * 6.4 + k * 2.2, 13.4, Math.PI / 2 - k * 0.5, 8, 1.7, k * 2.4 + s * 0.6, MB_BONE, { line: 0.6 });
      penBlob(g, '#b9812e', s * 6.4, 12.8, 3.4, 2.4, 0, { light: '#f0c264', lx: 0.6, ly: 0.9, line: 0.6 });
    }
    // 몸: 가슴 털이 톱니로 겹친다
    penPart(g, '#5f6fb4', mbBirdBody, { shade: '#333d74', light: '#a9b8f2', sx: 3, sy: 2.6, lx: 1.4, ly: 1 });
    mbBreast(g, ['#d9c8cc', '#c2aebd', '#a893ac'], 'rgba(50,34,66,0.75)');
    // 머리
    penBlob(g, '#5a69ac', 0, -9.4, 12.2, 8.6, 0, { shade: '#333d74', light: '#a9b8f2', sx: 2, sy: 2.6, lx: 1.2, ly: 1.6 });
    // 복면: 바깥 끝이 뾰족하게 솟는다
    penPart(g, '#c23a4c', p => { p.moveTo(-14.2, -13); p.quadraticCurveTo(-6, -13.4, 0, -9); p.quadraticCurveTo(6, -13.4, 14.2, -13); p.quadraticCurveTo(12.6, -5, 7.4, -2.8); p.quadraticCurveTo(3, -2, 0, -4.4); p.quadraticCurveTo(-3, -2, -7.4, -2.8); p.quadraticCurveTo(-12.6, -5, -14.2, -13); p.closePath(); }, { shade: '#7a1f38', light: '#ff8c8c', sx: 1, sy: 2.4, lx: 0.6, ly: 1.1, line: 0.8 });
    for (const s of MB_SIDES) penDot(g, '#160a16', s * 4.7, -7.2, 4, 3.3, s * -0.2);
    // 귀깃: 콧등에서 시작해 눈썹처럼 치켜 올라간다
    for (const s of MB_SIDES) penSide(g, s, () => penPart(g, '#6f80c8', p => { p.moveTo(0.4, -8.4); p.quadraticCurveTo(5, -11.6, 9.4, -12.6); p.quadraticCurveTo(14, -16, 17.6, -25); p.quadraticCurveTo(9.4, -21.6, 5.6, -17); p.quadraticCurveTo(1.4, -14.6, 0, -12); p.closePath(); }, { shade: '#3a467f', light: '#c0ccff', sx: 0.6, sy: 2, lx: 0.8, ly: 1.4, line: 0.8 }));
    // 갈고리 부리
    penPart(g, '#f6b63a', p => { p.moveTo(-3.2, -6); p.quadraticCurveTo(0, -8.6, 3.2, -6); p.quadraticCurveTo(3.4, -1.4, 0.4, 3.6); p.quadraticCurveTo(-3.4, -1.4, -3.2, -6); p.closePath(); }, { shade: '#a45c14', light: '#fff0b0', sx: 1.4, sy: 0.6, lx: 0.9, ly: 0.8, line: 0.8 });
  }, 1.9, 0.9, '#4c5aa0');
}

// ───────────── 나루 도둑 해오라기: 부엉이와 같은 날갯짓 · 눈 자리. 검은 머리깃이 복면이고, 흰 댕기 깃 둘과 단검 부리 ─────────────
export function mbDrawHeron(g, pose, f) {
  const ph = (f / MB_FRAMES) * TAU;
  const flap = Math.sin(ph);
  const wave = Math.sin(ph * 2) * 1.8;
  penFigure(g, () => {
    // 뒤로 날리는 댕기 깃
    penSpike(g, 7, -13, -0.36 + wave * 0.03, 19, 1.7, 5 + wave, ['#cfd9e8', '#ffffff'], { line: 0.5 });
    penSpike(g, 7, -10.6, -0.1 + wave * 0.04, 15, 1.4, 4 + wave, ['#a9b6cc', '#ffffff'], { line: 0.5 });
    mbWings(g, flap, MB_HERON_WING);
    for (const [x, a] of [[-3.6, 0.3], [3.6, -0.3], [0, 0]]) penSpike(g, x, 9, Math.PI / 2 + a, 9, 3, 0, ['#4a5670', '#1c2334'], { line: 0.7 });
    // 뒤로 늘어뜨린 긴 다리
    for (const s of MB_SIDES) {
      penLimb(g, '#e0a92c', 2.2, p => { p.moveTo(s * 3.6, 10); p.lineTo(s * 5.6, 17 + wave * 0.3); p.lineTo(s * 4.4, 22 + wave * 0.5); }, { inner: 0.6, light: '#ffe690' });
      for (const k of [-1, 0, 1]) penSpike(g, s * 4.4, 21.6 + wave * 0.5, Math.PI / 2 - k * 0.62, 6.4, 1.3, k * 1.4, MB_BONE, { line: 0.5 });
    }
    penPart(g, '#3b475e', mbBirdBody, { shade: '#1b2233', light: '#8493ae', sx: 3, sy: 2.6, lx: 1.4, ly: 1 });
    mbBreast(g, ['#eef2f6', '#d2dae4', '#aeb9c8'], 'rgba(40,50,70,0.7)');
    // 머리: 흰 뺨 위로 검은 머리깃이 눈을 덮고 양옆으로 뻗는다
    penBlob(g, '#dfe6ee', 0, -7.4, 10.4, 8.2, 0, { shade: '#93a0b4', light: '#ffffff', sx: 1.8, sy: 2.2, lx: 1, ly: 1.2 });
    penPart(g, '#28324a', p => {
      p.moveTo(-15.4, -11.4); p.quadraticCurveTo(-10, -12.6, -9.4, -14.4); p.quadraticCurveTo(-6, -20.6, 0, -20.4); p.quadraticCurveTo(6, -20.6, 9.4, -14.4); p.quadraticCurveTo(10, -12.6, 15.4, -11.4);
      p.quadraticCurveTo(12, -4.4, 7, -3.6); p.quadraticCurveTo(3, -3.4, 0, -6.4); p.quadraticCurveTo(-3, -3.4, -7, -3.6); p.quadraticCurveTo(-12, -4.4, -15.4, -11.4); p.closePath();
    }, { shade: '#121828', light: '#6d80b4', sx: 1.6, sy: 2.6, lx: 1, ly: 1.7 });
    for (const s of MB_SIDES) penFill(g, '#0c0812', p => { p.moveTo(s * 0.8, -6.8); p.quadraticCurveTo(s * 4, -10.6, s * 9, -10.4); p.quadraticCurveTo(s * 7.8, -5, s * 3.8, -4.8); p.closePath(); });
    // 단검 부리
    penSpike(g, 0, -6.6, Math.PI / 2, 18, 3.4, 0, ['#5a4a34', '#e0b04a', '#fff0b4'], { shade: '#7a5a24', sx: 1.6, sy: 0, line: 0.8 });
    penLine(g, 'rgba(40,24,20,0.8)', 0.7, p => { p.moveTo(0, -4); p.lineTo(0, 7); });
  }, 1.9, 0.9, '#5e6c8a');
}

// ───────────── 거미(spider): 앞모습. 마디 굵은 다리 여덟이 몸보다 높이 꺾인다. pose 0 걷기, 1 겨눔(앞다리를 치켜든다), 2 뱉음 ─────────────
const MB_SP_FOOT = Object.freeze([[14, 4], [22.6, 2.2], [27, -3], [23.4, -8.6]]);
const MB_SP_KNEE = Object.freeze([[10, -17], [15.6, -22.6], [17.8, -25], [13.8, -27.4]]);
export function mbSpiderBob(pose, f) {
  if (pose === 2) return 1.4;
  if (pose === 1) return 0;
  return -Math.abs(mbUp(f)) * 2.2;
}
export const mbSpiderHeadY = (pose, f) => (pose === 1 ? -11.4 : pose === 2 ? -8.8 : -10) + mbSpiderBob(pose, f);
// 끝이 뾰족한 정강이: 무릎에서 발끝까지 굽은 칼날 하나(끝이 정확히 발 자리에 닿는다)
function mbShank(g, kx, ky, fx, fy, w, bend, fill, o) {
  const long = Math.hypot(fx - kx, fy - ky) || 1;
  const run = Math.sqrt(Math.max(1, long * long - bend * bend));
  penSpike(g, kx, ky, Math.atan2(fy - ky, fx - kx) - Math.atan2(bend, run), run, w, bend, fill, o);
}
function mbSpiderLeg(g, i, s, pose, ph, by) {
  // 대각 네 다리씩 번갈아 들어 앞으로 뻗고, 디딘 다리는 몸 쪽으로 당긴다
  const wave = ph + ((i + (s > 0 ? 1 : 0)) % 2) * Math.PI;
  const lift = pose === 0 ? Math.max(0, Math.sin(wave)) * 7 : 0;
  const slide = pose === 0 ? Math.cos(wave) * -3.2 : 0;
  let fx = s * (MB_SP_FOOT[i][0] + slide);
  let fy = MB_SP_FOOT[i][1] - lift - slide * 0.5;
  let kx = s * (MB_SP_KNEE[i][0] + slide * 0.4);
  let ky = MB_SP_KNEE[i][1] - lift * 0.55 + by;
  if (pose === 1 && i === 0) { fx = s * 13; fy = -28 + by; kx = s * 18.4; ky = -15 + by; }
  else if (pose === 2) { fx *= 1.1; ky += 2.4; }
  const ax = s * 5.4;
  const ay = -11 + (i - 1.5) * -1.2 + by;
  const far = i > 1; // 뒤쪽 다리는 어둡다
  // 정강이 → 허벅지 → 무릎 가시(왕거미와 같은 금빛)
  mbShank(g, kx, ky, fx, fy, 2.5, s * -2.4, far ? ['#4a3482', '#241640'] : ['#6d50b4', '#2c1b50'], { line: 0.7, light: far ? '#6a51aa' : '#a68be6', lx: 0.8, ly: 0.7 });
  penLimb(g, far ? '#47327c' : '#6a4eb0', 4.4, p => { p.moveTo(ax, ay); p.quadraticCurveTo((ax + kx) / 2 - s * 1, (ay + ky) / 2 - 1.6, kx, ky); }, { inner: 0.7, light: far ? '#6a51aa' : '#b49af0' });
  penSpike(g, kx - s * 0.8, ky + 1.4, -Math.PI / 2 + s * 0.62, 7, 2.2, s * 0.8, MB_BONE, { line: 0.6 });
}
export function mbDrawSpider(g, pose, f) {
  const ph = (f / MB_FRAMES) * TAU;
  const by = mbSpiderBob(pose, f);
  const headY = mbSpiderHeadY(pose, f);
  const ay = (pose === 1 ? -24 : -20) + by;
  penShadow(g, 23, 6, 0.42);
  penFigure(g, () => {
    // 뒤쪽 다리 → 배 → 앞쪽 다리 → 머리
    for (const i of [3, 2]) for (const s of MB_SIDES) mbSpiderLeg(g, i, s, pose, ph, by);
    for (let k = -4; k <= 4; k++) { const a = -Math.PI / 2 + k * 0.42; penSpike(g, Math.cos(a) * 10.6, ay + Math.sin(a) * 9, a + k * 0.03, 5.6 - Math.abs(k) * 0.3, 1.7, 0, ['#4b3482', '#8a6bd0'], { line: 0.5 }); }
    penBlob(g, '#6b4db0', 0, ay, 13, 11, 0, {
      shade: '#301c58', light: '#b79cf2', sx: 3.4, sy: 3.6, lx: 1.5, ly: 2,
      inside: c => {
        // 등 무늬: 초승달과 갈비 줄
        c.strokeStyle = 'rgba(38,20,74,0.75)'; c.lineWidth = 1.6; c.lineCap = 'round'; c.beginPath();
        for (const m of MB_SIDES) for (const [x, y, x2, y2] of [[7.4, -5, 11.6, -6.4], [8.2, -1, 12.8, -1], [7.4, 3, 11.6, 4.6]]) { c.moveTo(m * x, ay + y); c.lineTo(m * x2, ay + y2); }
        c.stroke();
        c.fillStyle = '#ffe39a'; c.beginPath(); c.arc(0, ay - 2.2, 6, -0.5, Math.PI + 0.5); c.quadraticCurveTo(-2.4, ay + 1.6, 0, ay + 1.2); c.quadraticCurveTo(2.4, ay + 1.6, Math.cos(-0.5) * 6, ay - 2.2 + Math.sin(-0.5) * 6); c.closePath(); c.fill();
      },
    });
    for (const i of [1, 0]) for (const s of MB_SIDES) mbSpiderLeg(g, i, s, pose, ph, by);
    // 엄니: 굵은 턱 끝에 굽은 이빨
    for (const s of MB_SIDES) penSide(g, s, () => {
      penSpike(g, 3.4, headY + 6.6, Math.PI / 2 - 0.05, pose === 1 ? 10 : 8, 2.1, 2.2, MB_BONE, { line: 0.6 });
      penBlob(g, '#5b3f9c', 3.6, headY + 5.4, 2.9, 3.2, 0, { shade: '#2f1b56', light: '#a68be6', sx: 0.9, sy: 1.2, lx: 0.6, ly: 0.8, line: 0.6 });
    });
    penPart(g, '#8263cc', p => { p.moveTo(-9.6, headY - 1.6); p.quadraticCurveTo(-8.6, headY - 8, 0, headY - 8); p.quadraticCurveTo(8.6, headY - 8, 9.6, headY - 1.6); p.quadraticCurveTo(8.8, headY + 5.6, 0, headY + 6.4); p.quadraticCurveTo(-8.8, headY + 5.6, -9.6, headY - 1.6); p.closePath(); }, { shade: '#46307c', light: '#d6c2ff', sx: 2, sy: 2.4, lx: 1.1, ly: 1.7 });
    // 눈구멍은 찌푸린 꼴. 그 위로 작은 눈 넷
    penFill(g, '#180b2c', p => { p.moveTo(0, headY - 0.6); p.quadraticCurveTo(4, headY - 4, 8.6, headY - 3.2); p.quadraticCurveTo(8, headY + 2.8, 3.4, headY + 3.8); p.quadraticCurveTo(0, headY + 4.2, -3.4, headY + 3.8); p.quadraticCurveTo(-8, headY + 2.8, -8.6, headY - 3.2); p.quadraticCurveTo(-4, headY - 4, 0, headY - 0.6); p.closePath(); });
    for (const [x, y, r] of [[-5, -5.4, 1.1], [5, -5.4, 1.1], [-1.8, -5.9, 0.9], [1.8, -5.9, 0.9]]) { penDot(g, '#7a1636', x, headY + y, r + 0.5); penDot(g, '#ff8aa0', x, headY + y, r * 0.8); }
  }, 1.9, 0.9, '#5a4296');
}
// ───────────── 새끼 거미(spiderling): 눈이 큰 털공 ─────────────
export const mbSpiderlingBob = f => -Math.abs(mbUp(f)) * 2.4;
export function mbDrawSpiderling(g, pose, f) {
  const ph = (f / MB_FRAMES) * TAU;
  penShadow(g, 9, 2.6, 0.36);
  const by = mbSpiderlingBob(f);
  penFigure(g, () => {
    // 등 뒤로 솟은 배
    penBlob(g, '#5d439c', 0, -11 + by, 5.4, 4.8, 0, { shade: '#2f1b56', light: '#9c80dc', sx: 1.4, sy: 1.8, lx: 0.8, ly: 1.1, line: 0.7, inside: c => { c.fillStyle = '#ffe39a'; c.beginPath(); c.arc(0, -13.2 + by, 1.7, 0, Math.PI); c.fill(); } });
    for (let i = 0; i < 3; i++) for (const s of MB_SIDES) {
      const w = ph + ((i + (s > 0 ? 1 : 0)) % 2) * Math.PI;
      const up = Math.max(0, Math.sin(w)) * 3.8;
      const out = Math.cos(w) * -1.9;
      const kx = s * (7.6 + i * 1.3 + out * 0.4);
      const ky = -11.6 + i * 2 + by - up * 0.4;
      mbShank(g, kx, ky, s * (10 + i * 1.6 + out), -0.6 - up + (i - 1) * 1.1, 1.5, s * -1.2, ['#6d50b4', '#2c1b50'], { line: 0.5 });
      penLimb(g, '#6d50b4', 2.3, p => { p.moveTo(s * 3, -6 + by); p.lineTo(kx, ky); }, { inner: 0.4, light: '#a68be6' });
    }
    for (const s of MB_SIDES) penSide(g, s, () => penSpike(g, 1.8, -3.4 + by, Math.PI / 2 - 0.1, 4.4, 1.2, 1, MB_BONE, { line: 0.4 }));
    penBlob(g, '#8a68d6', 0, -6.4 + by, 6.2, 5, 0, { shade: '#4b3288', light: '#d6c0ff', sx: 1.6, sy: 1.8, lx: 0.9, ly: 1.4 });
    penFill(g, '#180b2c', p => { p.moveTo(0, -7 + by); p.quadraticCurveTo(3, -9 + by, 5.2, -8 + by); p.quadraticCurveTo(4.8, -4 + by, 0, -3.8 + by); p.quadraticCurveTo(-4.8, -4 + by, -5.2, -8 + by); p.quadraticCurveTo(-3, -9 + by, 0, -7 + by); p.closePath(); });
  }, 1.4, 0.7, '#5a4296');
}

// ───────────── 도깨비불(wisp): 불꽃 몸에 외뿔 도깨비 얼굴. pose 0 떠다님, 1 부풀기(터지기 직전, 붉게) ─────────────
function mbFlame(p, cx, base, w, top, sway) {
  p.moveTo(cx, base);
  p.bezierCurveTo(cx - w * 1.3, base, cx - w * 1.25, base - w * 1.5, cx - w * 0.72, base - w * 2.05);
  p.quadraticCurveTo(cx - w * 0.5 + sway * 0.4, base - w * 2.3, cx - w * 0.62 + sway, base - (top - 3) * 0.92);
  p.quadraticCurveTo(cx - w * 0.1 + sway * 0.6, base - w * 2.5, cx + sway * 1.2, base - top);
  p.quadraticCurveTo(cx + w * 0.42 + sway * 0.4, base - w * 2.4, cx + w * 0.7 + sway * 0.9, base - top * 0.8);
  p.quadraticCurveTo(cx + w * 0.62, base - w * 2, cx + w * 0.86, base - w * 1.8);
  p.bezierCurveTo(cx + w * 1.32, base - w * 1.3, cx + w * 1.26, base, cx, base);
  p.closePath();
}
export function mbDrawWisp(g, pose, f) {
  const ph = (f / MB_FRAMES) * TAU;
  const sway = Math.sin(ph) * 2.4;
  const hot = pose === 1;
  const C = hot ? { out: '#c42a5a', mid: '#ff6a3a', core: '#ffe07a', deep: '#6a1034', halo: '#8a1c48' } : { out: '#3a50c8', mid: '#36b8d8', core: '#c4fff0', deep: '#1c2468', halo: '#2f45a8' };
  const w = hot ? 13.4 : 11.4;
  penFigure(g, () => {
    penPart(g, C.out, p => mbFlame(p, 0, 0, w, 40 + Math.cos(ph) * 1.6, sway), { shade: C.deep, sx: 2, sy: 1.4, line: 0.8 });
  }, 1.8, 0.9, C.halo);
  penFill(g, C.mid, p => mbFlame(p, 0.2, -1.8, w * 0.8, 30 + Math.sin(ph) * 2, sway * 0.8));
  penFill(g, C.core, p => mbFlame(p, 0.4, -3.4, w * 0.56, 19 + Math.cos(ph) * 1.6, sway * 0.5));
  // 외뿔
  penFigure(g, () => { penSpike(g, 0.4, -20.6, -Math.PI / 2 + 0.12, 9.6, 3, 1.4, MB_BONE, { line: 0.7 }); }, 1);
  // 얼굴: 찢어진 눈구멍 · 크게 웃는 입
  for (const s of MB_SIDES) penFill(g, C.deep, p => { p.moveTo(s * 1.4, -13); p.quadraticCurveTo(s * 4, -18.4, s * 9.4, -18.6); p.quadraticCurveTo(s * 9, -12.4, s * 5, -11.4); p.quadraticCurveTo(s * 2.2, -11.2, s * 1.4, -13); p.closePath(); });
  const o = hot ? 3 + Math.sin(ph * 2) : 0;
  penFill(g, C.deep, p => { p.moveTo(-7.6, -8.6); p.quadraticCurveTo(0, -5.6, 7.8, -9); p.quadraticCurveTo(6, -1.4 + o * 0.4, 0, -1.6 + o * 0.4); p.quadraticCurveTo(-6, -1.6 + o * 0.4, -7.6, -8.6); p.closePath(); });
  penFill(g, '#ffffff', p => { for (const [x, l, u] of [[-4.8, 3, -7.6], [-1.6, 2.4, -6.8], [1.8, 2.4, -6.9], [5, 3.2, -7.9]]) { p.moveTo(x - 1.4, u); p.lineTo(x, u + l); p.lineTo(x + 1.4, u); } });
}
export const MB_WISP_EYE = Object.freeze({ y: -15, spread: 5 });

// ───────────── 멧돼지(boar): 어깨가 산처럼 솟은 돌진꾼. 옆모습. pose 0 걷기, 1 겨눔(고개를 숙이고 땅을 긁는다), 2 돌진, 3 헐떡임 ─────────────
export const mbBoarDrop = pose => (pose === 1 ? 4 : pose === 3 ? 5 : pose === 2 ? 2 : 0);
export const mbBoarLean = pose => (pose === 1 ? -2.2 : pose === 2 ? 1.5 : 0);
// 몸통의 자리(할당 없이): rise = 뜬 높이, tilt = 앞뒤로 까딱이는 각, long = 늘어남. 축은 몸 가운데(0, -20)
const mbBoarOut = { rise: 0, tilt: 0, long: 1 };
function mbBoarBody(pose, f) {
  const ph = (f / MB_FRAMES) * TAU;
  const o = mbBoarOut;
  o.rise = pose === 0 ? Math.abs(Math.sin(ph)) * 3 : pose === 2 ? 1 + Math.abs(Math.sin(ph)) * 6 : pose === 3 ? Math.sin(ph) * 0.9 : 0;
  o.tilt = pose === 0 ? Math.sin(ph * 2 + 0.5) * 0.045 : pose === 2 ? Math.sin(ph + 0.9) * 0.13 : 0;
  o.long = pose === 2 ? 1 + Math.sin(ph) * 0.08 : 1;
  return o;
}
// 눈 자리(오른쪽을 볼 때, 발밑 기준)
export function mbBoarEye(pose, f, out) {
  const drop = mbBoarDrop(pose);
  const a = drop * 0.06;
  // 머리는 (9 + lean, …)에서 a만큼 돌려 그린다. 눈구멍 가운데 = (6.6, -3.6)
  const { rise, tilt, long } = mbBoarBody(pose, f);
  const x = (9 + mbBoarLean(pose) + Math.cos(a) * 6.6 + Math.sin(a) * 3.6) * long;
  const y = (drop * 0.5 + Math.sin(a) * 6.6 - Math.cos(a) * 3.6) / long;
  out.x = x * Math.cos(tilt) - y * Math.sin(tilt);
  out.y = x * Math.sin(tilt) + y * Math.cos(tilt) - 20 - rise;
  return out;
}
export function mbDrawBoar(g, pose, f) {
  const { rise, tilt, long } = mbBoarBody(pose, f);
  const drop = mbBoarDrop(pose);
  const lean = mbBoarLean(pose);
  const ph = (f / MB_FRAMES) * TAU;
  const C = { body: '#8a5238', light: '#e6a06c', shade: '#45211f', near: '#5e3226', far: '#2f1718', ruff: '#4c2520', mane: ['#2a1214', '#b0481e', '#ffb03a', '#fff0b0'], snout: '#c97a6a', snoutDark: '#6a2e2e' };
  penShadow(g, (pose === 2 ? 27 : 23) - rise * 0.6, 5.4 - rise * 0.16, 0.42, -2);
  const bodyIn = () => { g.save(); g.translate(0, -20 - rise); g.rotate(tilt); g.scale(long, 1 / long); g.translate(0, 20); };
  penFigure(g, () => {
    const leg = (x, front, near) => {
      // 걷기: 대각선 두 발씩. 돌진: 앞 두 발과 뒤 두 발이 벌어졌다 모인다
      const o = pose === 2 ? (front ? 0 : Math.PI) + (near ? 0 : 0.55) : (front === near ? 0 : Math.PI) + (near ? 0 : 0.35);
      const amp = pose === 2 ? 14 : pose === 0 ? 7.6 : 0;
      let dx = Math.sin(ph + o) * amp;
      let lift = amp ? Math.max(0, Math.cos(ph + o)) * (pose === 2 ? 8.4 : 5) : 0;
      if (pose === 1 && front && near) { dx = -4 + Math.sin(ph * 2) * 7; lift = Math.max(0, Math.sin(ph * 2 + 1)) * 4; }
      const color = near ? C.near : C.far;
      const top = -15 - rise + x * tilt;
      const kx = x + dx * 0.42 + (front ? 1.6 : -0.8) + lift * (front ? 0.4 : -0.2);
      const ky = -8.6 - rise * 0.4 - lift * 0.62;
      const hx = x + dx;
      // 허벅지는 굵고 발목은 가늘다. 갈라진 발굽
      penLimb(g, color, near ? 8.4 : 7, p => { p.moveTo((x + lean) * long, top); p.lineTo(kx, ky); }, { light: near ? '#a4664a' : '' });
      penLimb(g, color, near ? 4.6 : 4, p => { p.moveTo(kx, ky); p.lineTo(hx, -3.4 - lift); });
      penPart(g, near ? '#d9b27a' : '#6b4a34', p => { const hy = -lift; p.moveTo(hx - 3, hy - 4); p.lineTo(hx + 2.8, hy - 4); p.lineTo(hx + 5.2, hy + 0.3); p.lineTo(hx + 1.2, hy + 0.3); p.lineTo(hx + 0.4, hy - 1.4); p.lineTo(hx - 0.4, hy + 0.3); p.lineTo(hx - 3.4, hy + 0.3); p.closePath(); }, { shade: near ? '#7a4e2a' : '#3a2418', sx: 1.2, sy: 1.2, line: 0.6 });
    };
    leg(-14, false, false);
    leg(9, true, false);
    bodyIn();
    // 꼬리: 끝에 불씨 털
    penLimb(g, C.near, 2, p => { p.moveTo(-22 + lean, -22); p.quadraticCurveTo(-30, -26 + Math.sin(ph * 2) * 2, -29, -19); });
    penSpike(g, -29, -20, Math.PI / 2 + 0.3, 6, 2, 1, C.mane, { line: 0.5 });
    // 갈기: 불씨가 붙은 뻣뻣한 털이 머리 뒤에서 엉덩이까지. 겨눌 때 곤두서고 돌진할 때 뒤로 눕는다
    for (let i = 9; i >= 0; i--) {
      const k = i / 9;
      const x = 11 - k * 33 + lean;
      const y = -36 - Math.sin((1 - k * 0.9) * Math.PI * 0.6) * 4.6 + k * k * 13;
      const back = pose === 2 ? 0.62 : pose === 1 ? -0.1 : 0.16;
      penSpike(g, x, y + 3.4, -Math.PI / 2 - 0.28 - k * 0.42 - back, 16.4 - k * 6 + (pose === 1 ? 3 : 0) + (i % 2) * 1.8, 3.4, -2, C.mane, { line: 0.6 });
    }
    // 몸통: 어깨가 산처럼 높고 엉덩이로 낮아진다
    penPart(g, C.body, p => {
      p.moveTo(14 + lean, -12);
      p.quadraticCurveTo(21 + lean, -35, 6 + lean, -40.4);
      p.quadraticCurveTo(-9 + lean, -40.6, -19 + lean, -28.6);
      p.quadraticCurveTo(-28 + lean, -20, -20.6 + lean, -12.4);
      p.quadraticCurveTo(-14, -9.4, -8, -11.6);
      p.quadraticCurveTo(2, -7.4, 14 + lean, -12);
      p.closePath();
    }, { shade: C.shade, light: C.light, sx: 2, sy: 7, lx: 1.1, ly: 2.6, inside: c => {
      // 어깨 근육과 옆구리 흉터
      c.strokeStyle = 'rgba(50,20,20,0.6)'; c.lineWidth = 1.5; c.lineCap = 'round'; c.beginPath();
      c.moveTo(-1 + lean, -34); c.quadraticCurveTo(-8 + lean, -24, -2 + lean, -14);
      for (const [x, y] of [[-14, -25], [-18, -19], [-13, -18]]) { c.moveTo(x + lean, y); c.lineTo(x + lean - 3, y + 2.6); }
      c.stroke();
      c.strokeStyle = '#f0b896'; c.lineWidth = 1.2; c.beginPath();
      for (const x of [-11.4, -8.4, -5.6]) { c.moveTo(x + lean, -31.4); c.lineTo(x + lean + 1.4, -26.4); }
      c.stroke();
    } });
    g.restore();
    leg(-9.6, false, true);
    leg(13, true, true);
    bodyIn();
    // 머리 뒤 털 다발: 머리와 몸을 가른다
    penPart(g, C.ruff, p => {
      p.moveTo(7 + lean, -38 + drop * 0.4); p.lineTo(-0.6 + lean, -35.6); p.lineTo(2 + lean, -31.4); p.lineTo(-4 + lean, -28); p.lineTo(0 + lean, -24.4); p.lineTo(-4.4 + lean, -20.4); p.lineTo(0.4 + lean, -17.8); p.lineTo(-2.4 + lean, -13); p.lineTo(4 + lean, -13.2); p.lineTo(5 + lean, -8.6);
      p.quadraticCurveTo(16 + lean, -12, 15 + lean, -26); p.quadraticCurveTo(14 + lean, -35, 7 + lean, -38 + drop * 0.4); p.closePath();
    }, { shade: '#2c1213', light: '#9a5c40', sx: -1.4, sy: 3, lx: 0.9, ly: 1.2 });
    // 머리
    g.save();
    g.translate(9 + lean, -20 + drop * 0.5);
    g.rotate(drop * 0.06);
    // 귀(한쪽은 찢겼다)
    penPart(g, C.near, p => { const back = pose === 2 ? -5 : 0; p.moveTo(-4, -8); p.quadraticCurveTo(-9 + back, -15, -5 + back * 1.4, -20.6 + (pose === 2 ? 5 : 0)); p.lineTo(-2 + back, -16.4 + (pose === 2 ? 3 : 0)); p.lineTo(0.4 + back, -18.6 + (pose === 2 ? 4 : 0)); p.quadraticCurveTo(3.4, -14, 3, -8.6); p.closePath(); }, { shade: C.shade, light: '#b87a56', sx: 1, sy: 1, lx: 0.7, ly: 0.9, line: 0.8 });
    penPart(g, C.body, p => {
      p.moveTo(-9, -5); p.quadraticCurveTo(-5, -13, 4, -12.4); p.quadraticCurveTo(9, -11.6, 12, -8); p.quadraticCurveTo(17, -6.6, 20.4, -3.6); p.quadraticCurveTo(22.4, 0, 20.8, 5);
      p.quadraticCurveTo(13, 9.4, 4, 9.6); p.quadraticCurveTo(-8, 8, -9, -5); p.closePath();
    }, { shade: C.shade, light: C.light, sx: 1, sy: 3.2, lx: 0.9, ly: 2 });
    // 주둥이 주름과 코
    penLine(g, 'rgba(50,20,20,0.7)', 1, p => { p.moveTo(14.4, -5.4); p.quadraticCurveTo(13.4, -2.6, 14.6, 0); p.moveTo(11.8, -4.6); p.quadraticCurveTo(10.8, -2, 11.8, 0.4); });
    penPart(g, C.snout, p => { p.ellipse(20.4, 0.8, 3.7, 5.6, 0.14, 0, TAU); p.closePath(); }, { shade: C.snoutDark, light: '#f2b0a0', sx: 0.9, sy: 1.8, lx: 0.6, ly: 1, line: 0.8 });
    penDot(g, '#330f12', 20.9, -1, 1, 1.5); penDot(g, '#330f12', 20.6, 3, 1, 1.5);
    // 벌린 입과 엄니: 앞니 하나는 코 위까지 휘어 오른다
    penFill(g, '#2a0b10', p => { p.moveTo(17.6, 5.4); p.quadraticCurveTo(10, 7.4, 4.4, 5.6); p.quadraticCurveTo(9, 10.2, 17.6, 5.4); p.closePath(); });
    penSpike(g, 6.2, 8.4, -0.92, 10.4, 2.5, -3.4, MB_BONE, { line: 0.7 });
    penSpike(g, 11.4, 8.2, -0.5, 16.6, 3.3, -7, MB_BONE, { line: 0.8 });
    // 눈구멍과 찌푸린 눈썹
    penFill(g, '#220a0e', p => { p.moveTo(1.6, -7); p.quadraticCurveTo(7, -7.2, 11.6, -2.2); p.quadraticCurveTo(6.4, 0, 2.6, -2.2); p.closePath(); });
    penPart(g, C.near, p => { p.moveTo(-0.4, -10); p.quadraticCurveTo(7, -10, 12.6, -3.2); p.quadraticCurveTo(7, -5.8, 0.4, -6.6); p.closePath(); }, { light: '#c98a60', lx: 0.5, ly: 0.9, line: 0.6 });
    // 콧김
    if (pose !== 0) penOnly(() => { for (const [x, y, r] of [[26.4, 4, 2.4], [29.8, 2.4, 1.7]]) penDot(g, `rgba(236,226,232,${0.5 + 0.3 * Math.sin(ph * 2)})`, x + Math.sin(ph * 2) * 1.6, y, r); });
    g.restore();
    g.restore();
  }, 2.1, 1, '#7a4430');
}

// ───────────── 어둠 위에 뜨는 눈(조명 위 레이어). 예전엔 동그란 빛 번짐 두 개라 몹마다 같은 눈이었다. 이제 눈꼬리가 선 눈 모양에 흰 심. ─────────────
// shape: 'slant' 치켜뜬 눈 · 'round' 동그란 눈 · 'owl' 큰 고리 눈. 깊은 밤에는 붉은 달빛 쪽으로 60% 섞는다(종류 구별은 남고 더 사납게)
export const mbEye = (color, r, spread, shape = 'slant') => ({ color, r, spread, shape, deep: '', baked: [null, null, null, null] });
export const MB_EYES = Object.freeze({
  moth: mbEye('#ff5f9e', 2.3, MB_MOTH_EYE.spread),
  mothMist: mbEye('#7ff0ea', 2.3, MB_MOTH_EYE.spread),
  biter: mbEye('#ff5ad0', 2.1, 2.2),
  lump: mbEye('#ffb04a', 3, 6.2),
  gnawer: mbEye('#8ae0ff', 1.8, 1.7),
  gnawerMoss: mbEye('#d8ff6a', 1.8, 1.7),
  burr: mbEye('#ffd23f', 2.1, 3.6),
  burrCaltrop: mbEye('#7ff0ea', 2.1, 3.6),
  apple: mbEye('#ffe060', 2.4, 4.8),
  appleDrowned: mbEye('#9ff0ff', 2.4, 4.8),
  worm: mbEye('#ff9a6a', 1.3, 1.2, 'round'),
  owl: mbEye('#ffc23a', 3.1, 4.6, 'owl'),
  heron: mbEye('#ff5a4a', 2.8, 3.6, 'round'),
  spider: mbEye('#ff3a5a', 2.3, 3),
  spiderling: mbEye('#ff6a7a', 1.7, 2, 'round'),
  wisp: mbEye('#ff5a3a', 2.3, 5),
  wispFuse: mbEye('#ffd06a', 2.6, 5),
  boar: mbEye('#ff6040', 2, 1.8),
  hopper: mbEye('#ff5a3a', 2.4, 0.01, 'round'),
  bat: mbEye('#ff4a5a', 2.3, 4),
  starbug: mbEye('#ffe27a', 2, 1.9),
});
function mbDeepColor(hex) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c, t) => Math.round(c * 0.4 + t * 0.6);
  return `#${((1 << 24) | (mix((n >> 16) & 255, 255) << 16) | (mix((n >> 8) & 255, 42) << 8) | mix(n & 255, 42)).toString(16).slice(1)}`;
}
// 구운 눈 한 쌍 { canvas, w, h }. 가운데 = 두 눈 사이
export function mbEyeSprite(spec, sleep = false, deep = false) {
  const slot = (deep ? 2 : 0) + (sleep ? 1 : 0);
  if (spec.baked[slot]) return spec.baked[slot];
  if (deep && !spec.deep) spec.deep = mbDeepColor(spec.color);
  const color = deep ? spec.deep : spec.color;
  const { r, spread, shape } = spec;
  const px = 5;
  const w = spread * 2 + r * 5;
  const h = r * 5;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * px);
  canvas.height = Math.ceil(h * px);
  const g = canvas.getContext('2d');
  g.scale(px, px);
  for (const s of MB_SIDES) {
    g.save();
    g.translate(w / 2 + s * spread, h / 2);
    const halo = g.createRadialGradient(0, 0, 0, 0, 0, r * 2.4);
    halo.addColorStop(0, sleep ? `${color}66` : `${color}cc`);
    halo.addColorStop(0.45, sleep ? `${color}22` : `${color}55`);
    halo.addColorStop(1, `${color}00`);
    g.fillStyle = halo;
    g.fillRect(-r * 2.5, -r * 2.5, r * 5, r * 5);
    if (sleep) {
      g.strokeStyle = '#fff4fa';
      g.lineWidth = r * 0.36;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(0, -r * 0.4, r * 0.75, 0.2 * Math.PI, 0.8 * Math.PI);
      g.stroke();
    } else if (shape === 'slant') {
      // 바깥 끝이 올라간 눈: 위 눈꺼풀은 곧고 아래는 둥글다
      g.scale(s, 1);
      const eye = k => { g.beginPath(); g.moveTo(-r * 1.05 * k, r * 0.34 * k); g.lineTo(r * 1.2 * k, -r * 0.72 * k); g.quadraticCurveTo(r * 1.1 * k, r * 0.62 * k, r * 0.05 * k, r * 0.78 * k); g.quadraticCurveTo(-r * 0.7 * k, r * 0.78 * k, -r * 1.05 * k, r * 0.34 * k); g.closePath(); g.fill(); };
      g.fillStyle = color;
      eye(1);
      g.fillStyle = '#fff8f0';
      g.translate(r * 0.08, r * 0.1);
      eye(0.56);
    } else {
      if (shape === 'owl') {
        // 안쪽으로 처진 눈꺼풀이 윗눈을 자른다: 노려보는 눈
        g.scale(s, 1);
        g.beginPath();
        g.moveTo(-r * 1.4, r * 0.02);
        g.lineTo(r * 1.4, -r * 0.92);
        g.lineTo(r * 1.4, r * 1.4);
        g.lineTo(-r * 1.4, r * 1.4);
        g.clip();
      }
      g.fillStyle = color;
      g.beginPath();
      g.arc(0, 0, r * (shape === 'owl' ? 0.95 : 0.8), 0, TAU);
      g.fill();
      g.fillStyle = '#fff8f0';
      g.beginPath();
      g.arc(0, 0, r * (shape === 'owl' ? 0.62 : 0.46), 0, TAU);
      g.fill();
      if (shape === 'owl') { g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.ellipse(0, 0, r * 0.2, r * 0.5, 0, 0, TAU); g.fill(); }
    }
    g.restore();
  }
  return (spec.baked[slot] = { canvas, w, h });
}

// ───────────── 온전한 몹 한 마리(몸 + 눈). 판 안에서는 눈을 어둠 위 레이어에 따로 그리므로, 판 밖 그림(카드 · 도감 · 이야기 · 설명)만 쓴다 ─────────────
const mbAt = { x: 0, y: 0 };
const mbPutAt = (x, y) => { mbAt.x = x; mbAt.y = y; };
const MB_WHOLE = Object.freeze({
  moth: [mbDrawMoth, (pose, f) => mbPutAt(MB_MOTH_EYE.x, MB_MOTH_EYE.y + mbMothBob(f))],
  biter: [mbDrawBiter, (pose, f) => mbBiterEye(pose, f, mbAt)],
  lump: [mbDrawLump, (pose, f) => mbLumpEye(pose, f, mbAt)],
  gnawer: [mbDrawGnawer, (pose, f) => { const s = mbGnawPose(pose, f); mbPutAt(s.hx + 2.6, s.hy - 0.6); }],
  burr: [mbDrawBurr, (pose, f) => mbPutAt(0, mbBurrCenter(pose, f) - 0.8)],
  apple: [mbDrawApple, (pose, f) => { const { cy, sy } = mbAppleHop(f); mbPutAt(0, cy - 4 * sy); }],
  worm: [mbDrawWorm, (pose, f) => { mbWormEye(f, mbAt); mbAt.x += 0.6; }],
  owl: [mbDrawOwl, () => mbPutAt(0, -7.4)],
  spider: [mbDrawSpider, (pose, f) => mbPutAt(0, mbSpiderHeadY(pose, f) + 0.2)],
  spiderling: [mbDrawSpiderling, (pose, f) => mbPutAt(0, -7 + mbSpiderlingBob(f) * 0.9)],
  wisp: [mbDrawWisp, () => mbPutAt(0, MB_WISP_EYE.y)],
  boar: [mbDrawBoar, (pose, f) => mbBoarEye(pose, f, mbAt)],
  hopper: [mbDrawHopper, (pose, f) => mbPutAt(...smHopperEye(pose, f))],
  bat: [mbDrawBat, (pose, f) => mbPutAt(0, smBatBob(f) - 6.2)],
  starbug: [mbDrawStarbug, (pose, f) => mbPutAt(...smStarbugEye(pose, f))],
  spiderEgg: [mbDrawSpiderEgg, () => mbPutAt(0, 0)],
});
// 그 자세 · 그 장의 눈 자리(발밑 기준, 오른쪽을 볼 때). 돌려주는 자리는 하나를 되쓴다
export function mbEyeAt(kind, pose, f) {
  MB_WHOLE[kind][1](pose, f);
  return mbAt;
}
// 한 바퀴를 몇 장으로 굽나(느리게 도는 몸은 장이 많아야 매끈하다). 그리는 함수의 f는 언제나 0~8이다
export const MB_STEPS = Object.freeze({ moth: 8, biter: 12, lump: 12, gnawer: 12, burr: 8, apple: 16, worm: 8, owl: 12, spider: 12, spiderling: 8, wisp: 12, boar: 12, hopper: 4, bat: 8, starbug: 8, spiderEgg: 4 });
// 몸 가운데 높이 · 두르는 테 반지름 · 정수리 높이(판 단위, 발밑이 0). 감기는 실 · 묶는 그물 · 잠든 음표처럼 몸에 맞춰 얹는 이펙트가 쓴다
export const MB_BODY = Object.freeze({
  moth: Object.freeze([21, 13.5, 37]), biter: Object.freeze([16, 19, 38]), lump: Object.freeze([27, 27, 58]), gnawer: Object.freeze([12, 16, 28]), burr: Object.freeze([17, 19, 40]), apple: Object.freeze([18, 17, 44]),
  worm: Object.freeze([6, 10, 13]), owl: Object.freeze([30, 19, 52]), spider: Object.freeze([15, 19, 35]), spiderling: Object.freeze([7, 10, 16]), wisp: Object.freeze([20, 14, 44]), boar: Object.freeze([19, 22, 46]),
  hopper: Object.freeze([15, 17, 40]), bat: Object.freeze([25, 17, 50]), starbug: Object.freeze([20, 21, 50]), spiderEgg: Object.freeze([18, 18, 42]),
  kingBurr: Object.freeze([60, 56, 150]), queenSpider: Object.freeze([70, 62, 190]),
});
// 그림이 다 들어가는 칸: 너비 · 높이 · 발밑 자리(그리는 단위)
const MB_BOX = Object.freeze({
  moth: [70, 66, 57], biter: [92, 62, 51], lump: [106, 98, 87], gnawer: [68, 58, 46], burr: [66, 68, 50], apple: [54, 70, 61],
  worm: [40, 26, 19], owl: [92, 72, 38], spider: [70, 56, 44], spiderling: [38, 28, 20], wisp: [50, 58, 52], boar: [92, 74, 63],
  hopper: [82, 62, 52], bat: [76, 64, 57], starbug: [82, 72, 64], spiderEgg: [56, 54, 47],
});
const mbStamps = new Map();
// 붓질까지 마친 몸 한 장(카드 · 도감 · 줄거리 · 결과 · 쓰러지는 몸이 함께 쓴다). 배율은 √2 계단으로 올려 굽는다
function mbStamp(kind, pose, f, px) {
  const key = `${kind}|${pose}|${f.toFixed(1)}|${px.toFixed(2)}`;
  let canvas = mbStamps.get(key);
  if (canvas) return canvas;
  if (mbStamps.size >= 120) mbStamps.delete(mbStamps.keys().next().value);
  const [w, h, foot] = MB_BOX[kind];
  canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * px);
  canvas.height = Math.ceil(h * px);
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.scale(px, px);
  c.translate(w / 2, foot);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  MB_WHOLE[kind][0](c, pose, f);
  brushMob(c, px, foot * px);
  canvas = brushKeep(canvas);
  mbStamps.set(key, canvas);
  return canvas;
}
export function mbDrawWhole(g, kind, pose = 0, f = 0) {
  const eyeAt = MB_WHOLE[kind][1];
  const m = g.getTransform();
  const px = Math.min(6, Math.max(1, 2 ** (Math.ceil(Math.log2(Math.max(0.5, Math.hypot(m.a, m.b))) * 2 - 0.02) / 2)));
  const [w, h, foot] = MB_BOX[kind];
  g.drawImage(mbStamp(kind, pose, f, px), -w / 2, -foot, w, h);
  eyeAt(pose, f);
  if (!MB_EYES[kind]) return; // 거미 알은 눈이 몸에 그려져 있다
  const eye = mbEyeSprite(MB_EYES[kind]);
  g.drawImage(eye.canvas, mbAt.x - eye.w / 2, mbAt.y - eye.h / 2, eye.w, eye.h);
}
// 대장의 왕관(밑변 가운데가 원점, 폭 약 16)
export function mbDrawCrown(g) {
  penFigure(g, () => {
    penPart(g, '#ffcf3f', p => { p.moveTo(-7.4, -0.6); p.lineTo(-7.8, -9.4); p.lineTo(-3.6, -5.2); p.lineTo(0, -11.6); p.lineTo(3.6, -5.2); p.lineTo(7.8, -9.4); p.lineTo(7.4, -0.6); p.closePath(); }, { shade: '#c8861a', light: '#fff4b0', sx: 1.6, sy: 1.8, lx: 0.9, ly: 1, line: 0.7 });
    for (const [x, y] of [[-7.8, -9.4], [0, -11.6], [7.8, -9.4]]) penBlob(g, '#fff6d0', x, y, 1.5, 1.5, 0, { line: 0.6 });
    penBlob(g, '#ff4a6a', 0, -3.6, 1.8, 1.8, 0, { line: 0.6 });
  }, 1.4);
}
