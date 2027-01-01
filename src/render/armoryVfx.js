// v0.36 무기고의 한 방: 베기 · 가르기 · 빛줄기 · 물결 · 폭발 · 할퀴기 · 구멍 · 마법진 · 태풍(설계 docs/design/afterlight-v036-arsenal.md §2).
// 저격과 빛의 창이 시원했던 까닭은 "굵고 밝은 것 하나가 화면을 가로지른다"였다. 그래서 여기 것은 모두 크고, 하얀 심이 굵고, 0.4초 안에 사라진다.
// 결이 있는 것(베기 · 빛줄기 · 물결 · 소용돌이)은 색마다 한 번 구워 두고, 판에서는 그 그림을 돌리고 늘여 놓기만 한다(폰에서 가볍게).
// k = 진행도 0~1, P = vxPalette 다섯 색(테 · 진한 · 바탕 · 밝은 · 심지).
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { penHash } from './pen.js';
import { liCanvas, liDisc, liFbm, liFireFrames, liNeedle, liParse, liRgba, liRing, liStep, liTail, LI_FIRE } from './lightArt.js';
import { vxPalette, vxPlain } from './vfxArt.js';

const avCache = new Map();
function avBake(key, w, h, draw) {
  let out = avCache.get(key);
  if (!out) {
    out = liCanvas(w, h);
    const g = out.getContext('2d');
    g.lineCap = 'round';
    g.lineJoin = 'round';
    draw(g, w, h);
    avCache.set(key, out);
  }
  return out;
}
// 점마다 셈해 굽는다: paint(u, v) → [뜨거움 0~1, 진하기 0~1]
function avGrain(key, w, h, P, paint) {
  return avBake(key, w, h, g => {
    const image = g.createImageData(w, h);
    const stops = [liParse(P[1]), liParse(P[2]), liParse(P[3]), liParse(P[4]), [255, 255, 255]];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [heat, alpha] = paint(x / w, y / h);
      if (alpha <= 0.004) continue;
      const t = clamp(heat, 0, 0.9999) * 4;
      const i = Math.floor(t);
      const q = t - i;
      const at = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) image.data[at + c] = stops[i][c] + (stops[i + 1][c] - stops[i][c]) * q;
      image.data[at + 3] = Math.min(255, alpha * 255);
    }
    g.putImageData(image, 0, 0);
  });
}

// ── 베기 ── 오른쪽(+x)을 보는 초승달. 바깥이 하얗게 서고 안쪽으로 결이 찢어진다. 세 장: 막 벤 것 · 벌어진 것 · 흩어지는 것
const AV_SLASH = 256;
function avSlashFrame(color, f) {
  const P = vxPalette(color);
  return avGrain(`slash|${color}|${f}`, AV_SLASH, AV_SLASH, P, (u, v) => {
    const x = (u - 0.42) * 2.32;
    const y = (v - 0.5) * 2.32;
    const d = Math.hypot(x, y);
    const a = Math.atan2(y, x); // -1.9(꼬리) → 1.5(머리)
    const s = (a + 1.95) / 3.5;
    if (s < 0 || s > 1 || d > 1.06) return [0, 0];
    const fat = Math.sin(Math.min(1, s * 1.1) * Math.PI * 0.94) ** 0.7; // 가운데가 굵다
    const inner = 1 - (0.5 + f * 0.05) * fat;
    if (d < inner - 0.02) return [0, 0];
    const t = clamp((d - inner) / (1 - inner + 0.001), 0, 1); // 0 안쪽 → 1 날
    const grain = liFbm(a * 3.4 + 4, d * 13 + f * 3);
    const tear = f * 0.24 + (1 - t) * 0.5;
    const body = liStep(tear - 0.16, tear + 0.16, grain + t * 0.42);
    const edge = 1 - liStep(0.985, 1.03, d);
    const ends = liStep(0, 0.2, s) * (1 - liStep(0.93, 1, s));
    const heat = 0.12 + t ** 1.5 * 0.95 + (grain - 0.5) * 0.3 - f * 0.14;
    return [heat, clamp(body * edge * ends * (0.35 + 0.65 * t) * 1.25, 0, 1)];
  });
}
// r = 날이 닿는 반지름, a = 벤 쪽, flip = 거꾸로 휘두름
export function avSlash(g, x, y, r, a, k, color, flip = 1, alpha = 1) {
  if (k <= 0 || k >= 1) return;
  const f = k < 0.3 ? 0 : k < 0.62 ? 1 : 2;
  const swing = easeOutCubic(Math.min(1, k / 0.3));
  const s = r * 2.32 * (0.9 + 0.12 * easeOutCubic(k));
  const base = g.globalAlpha;
  g.save();
  g.translate(x, y);
  g.rotate(a - flip * (1 - swing) * 1.5);
  if (flip < 0) g.scale(1, -1);
  g.globalAlpha = base * alpha * (k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5);
  g.drawImage(avSlashFrame(color, f), -s * 0.42, -s * 0.5, s, s);
  if (k < 0.2) { g.globalCompositeOperation = 'lighter'; g.globalAlpha *= 0.55; g.drawImage(avSlashFrame(color, 0), -s * 0.42, -s * 0.5, s, s); }
  g.restore();
}

// 양 끝이 뾰족한 긴 줄(볼록하다). 원점이 가운데
function avLens(g, reach, w, color, bow = 0) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(-reach, 0);
  g.quadraticCurveTo(0, -w * 2 + bow, reach, 0);
  g.quadraticCurveTo(0, w * 2 + bow, -reach, 0);
  g.fill();
}

// ── 가르기(일섬) ── 화면을 가로지르는 한 줄. 하얀 속에 검은 금이 가고, 그 자리가 벌어졌다가 닫힌다. x · y = 가운데
export function avCut(g, x, y, a, len, w, k, color) {
  if (k <= 0 || k >= 1) return;
  const P = vxPalette(color);
  const open = k < 0.16 ? easeOutCubic(k / 0.16) : (1 - (k - 0.16) / 0.84) ** 1.6;
  const reach = len * (0.5 + 0.06 * k) * easeOutCubic(Math.min(1, k / 0.1));
  const base = g.globalAlpha;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalAlpha = base * Math.min(1, open * 1.6);
  avLens(g, reach * 1.05, w * 1.7 * open + 3, liRgba(P[2], 0.3));
  avLens(g, reach, w * 1.12 * open + 1.8, P[2]);
  avLens(g, reach * 0.99, w * 0.84 * open + 1.4, P[4]);
  avLens(g, reach * 0.98, w * 0.6 * open + 1, '#ffffff');
  if (k > 0.05) avLens(g, reach * 0.9, w * 0.17 * open, P[0]); // 갈라진 금
  g.restore();
  g.globalAlpha = base;
}
// 가르기 전의 금: 실처럼 가는 빛이 뻗고, 그 위를 빛 한 점이 달린다
export function avCutLine(g, x, y, a, len, k, color) {
  if (k <= 0) return;
  const P = vxPalette(color);
  const reach = len * 0.5 * easeOutCubic(Math.min(1, k * 2.2));
  const base = g.globalAlpha;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalAlpha = base * (0.5 + 0.5 * k);
  avLens(g, reach, 3.4 + 3 * k, liRgba(P[2], 0.5));
  avLens(g, reach, 1.5, '#ffffff');
  const at = -reach + 2 * reach * ((k * 1.6) % 1);
  g.translate(at, 0);
  liNeedle(g, 26, 5, '#ffffff');
  liNeedle(g, 20, 4, P[4], Math.PI / 2);
  g.restore();
  g.globalAlpha = base;
}

// ── 빛줄기(섬광포) ── 흐르는 결을 구워 두 번 겹쳐 흘린다. 하얀 심 · 밝은 몸 · 색 번짐
const AV_BEAM_W = 256;
const AV_BEAM_H = 96;
const avBeamTex = color => {
  const P = vxPalette(color);
  return avGrain(`beam|${color}`, AV_BEAM_W, AV_BEAM_H, P, (u, v) => {
    const y = Math.abs(v - 0.5) * 2;
    const a = u * TAU;
    // 양 끝이 이어지게 원 위에서 결을 읽는다
    const n = liFbm(Math.cos(a) * 2.2 + v * 7 + 11, Math.sin(a) * 2.2 + v * 7 + 3);
    const edge = 0.7 + (n - 0.5) * 0.62;
    const core = 1 - liStep(0.18, 0.5 + (n - 0.5) * 0.3, y);
    const body = 1 - liStep(edge * 0.72, edge, y);
    const halo = (1 - y) ** 2 * 0.34;
    return [0.3 + core * 0.72 + (n - 0.5) * 0.3 - y * 0.25, clamp(body * 0.95 + halo, 0, 1)];
  });
};
const avHalo = color => {
  const P = vxPalette(color);
  return avGrain(`halo|${color}`, 128, 64, [P[1], P[1], P[2], P[2], P[3]], (u, v) => {
    const y = Math.abs(v - 0.5) * 2;
    return [0.6 - y * 0.4, (1 - y) ** 2.2 * liStep(0, 0.1, u) * (1 - liStep(0.86, 1, u))];
  });
};
// (x, y)에서 a 쪽으로 len, 굵기 w(반폭). k = 세기 0~1, t = 흐르는 시각
export function avBeam(g, x, y, a, len, w, t, color, k = 1) {
  if (k <= 0.02) return;
  const P = vxPalette(color);
  const tex = avBeamTex(color);
  const base = g.globalAlpha;
  const wide = w * (0.35 + 0.65 * k) * (1 + 0.05 * Math.sin(t * 61));
  g.save();
  g.translate(x, y);
  g.rotate(a);
  // 바깥 번짐
  g.globalAlpha = base * k * 0.62;
  g.drawImage(avHalo(color), -wide * 0.5, -wide * 3, len + wide, wide * 6);
  g.beginPath();
  g.rect(0, -wide * 1.6, len, wide * 3.2);
  g.clip();
  const h = wide * 2.9;
  const tile = h * (AV_BEAM_W / AV_BEAM_H) * 1.25;
  for (const [speed, op, squash] of [[1500, 'source-over', 1], [2300, 'lighter', 0.7]]) {
    g.globalCompositeOperation = op;
    g.globalAlpha = base * k * (op === 'lighter' ? 0.6 : 1);
    const shift = (t * speed) % tile;
    for (let at = shift - tile; at < len; at += tile) g.drawImage(tex, at, (-h * squash) / 2, tile + (op === 'lighter' ? 0 : 0.4), h * squash);
  }
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = base * k;
  g.fillStyle = '#ffffff';
  g.fillRect(0, -wide * 0.34, len, wide * 0.68);
  g.restore();
  // 총구 · 끝의 빛
  const flare = (px, py, r) => {
    g.globalAlpha = base * k;
    liDisc(g, px, py, r, [[0, '#ffffff'], [0.36, '#ffffff'], [0.6, liRgba(P[3], 0.8)], [1, liRgba(P[2], 0)]]);
  };
  flare(x, y, wide * 2.1 * (0.94 + 0.08 * Math.sin(t * 47)));
  g.globalAlpha = base;
}
// 모으는 빛: 둘레의 빛줄이 안으로 빨려 들고 가운데가 부푼다
export function avCharge(g, x, y, r, k, t, color) {
  if (k <= 0) return;
  const P = vxPalette(color);
  const base = g.globalAlpha;
  g.save();
  g.translate(x, y);
  for (let i = 0; i < 11; i++) {
    const p = (t * 2.6 + penHash(i, 5)) % 1;
    const a = i * 2.4 + penHash(i, 9) * 2;
    const d = r * (1.5 - 1.3 * p);
    g.save();
    g.rotate(a);
    g.translate(d, 0);
    g.globalAlpha = base * k * Math.sin(p * Math.PI);
    g.rotate(Math.PI);
    liTail(g, r * 0.5 * (1 - p * 0.4), 2.6, '#ffffff', P[2]);
    g.restore();
  }
  g.globalAlpha = base * Math.min(1, k * 1.3);
  liDisc(g, 0, 0, r * (0.3 + 0.55 * k), [[0, '#ffffff'], [0.45, '#ffffff'], [0.7, liRgba(P[3], 0.8)], [1, liRgba(P[2], 0)]]);
  g.restore();
  g.globalAlpha = base;
}

// ── 물결 ── 오른쪽으로 밀려온다. 앞머리가 하얗게 말리고 뒤로 길게 끌린다. big = 해일(거품 머리가 크다)
const AV_WAVE_W = 256;
const AV_WAVE_H = 384;
const avWaveTex = (color, big, dim = 0) => {
  const P = vxPalette(color);
  return avGrain(`wave|${color}|${big ? 1 : 0}|${dim}`, AV_WAVE_W, AV_WAVE_H, P, (u, v) => {
    const s = (v - 0.5) * 2; // -1 ~ 1 물결을 따라
    const lip = 0.94 - (big ? 0.34 : 0.62) * s * s - 0.035 * (big ? 1 + Math.sin(v * 37) * 0.5 : 0); // 앞머리가 선 자리
    const curl = big ? 0.03 * Math.abs(Math.sin(v * 21 + 0.7)) : 0;
    const d = lip + curl - u; // 앞머리에서 뒤로
    if (d < -0.02 || u < 0.01) return [0, 0];
    const depth = (big ? 0.78 : 0.6) * (1 - 0.55 * s * s);
    const t = clamp(d / depth, 0, 1);
    const n = liFbm(u * 5 - v * 1.4 + 2, v * 15 + 7);
    const streak = liFbm(u * 2.4 + 9, v * 34 + 1);
    const ends = 1 - liStep(0.8, 1, Math.abs(s) + (n - 0.5) * 0.12);
    const foam = 1 - liStep(0.05, big ? 0.24 : 0.17, d + (n - 0.5) * (big ? 0.2 : 0.1));
    const body = liStep(t * 0.86 - 0.12, t * 0.86 + 0.26, streak + (1 - t) * 0.2);
    const front = liStep(-0.02, 0.012, d);
    if (dim) return [0.12 + foam * 0.34 + (n - 0.5) * 0.4, clamp((foam * 0.8 + body * (1 - t) * 0.9) * ends * front, 0, 1)];
    return [0.2 + foam * 0.95 + (1 - t) * 0.3 + (n - 0.5) * 0.35 - t * 0.2, clamp((foam + body * (1 - t) * 0.9) * ends * front, 0, 1)];
  });
};
// (x, y) = 앞머리 가운데, half = 반폭, deep = 뒤로 끌리는 길이
export function avWave(g, x, y, a, half, deep, color, alpha = 1, big = false, t = 0) {
  if (alpha <= 0.02) return;
  const tex = avWaveTex(color, big);
  const base = g.globalAlpha;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalAlpha = base * alpha;
  if (big) { // 뒤따르는 짙은 물결 둘
    const dim = avWaveTex(color, true, 1);
    g.globalAlpha = base * alpha * 0.6;
    g.drawImage(dim, -deep * 1.72, -half * 0.8, deep * 1.1, half * 1.6);
    g.globalAlpha = base * alpha * 0.9;
    g.drawImage(dim, -deep * 1.32, -half * 0.92, deep * 1.1, half * 1.84);
    g.globalAlpha = base * alpha;
  }
  g.drawImage(tex, -deep * 0.95, -half * (1 + 0.02 * Math.sin(t * 9)), deep * 1.02, half * 2 * (1 + 0.02 * Math.sin(t * 9)));
  g.restore();
  g.globalAlpha = base;
}

// ── 초신성 ── 하얗게 부풀고, 빛살이 화면 끝까지 뻗고, 불껍질이 퍼진다
const avStar = (color, seed) => avBake(`star|${color}|${seed}`, 512, 512, g => {
  const P = vxPalette(color);
  g.translate(256, 256);
  for (let i = 0; i < 22; i++) {
    const long = penHash(i, 11 + seed);
    const len = 130 + long * 122;
    g.save();
    g.rotate((i / 22) * TAU + (penHash(i, 13 + seed) - 0.5) * 0.26);
    g.translate(len, 0);
    g.scale(-1, 1);
    const grad = g.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0, liRgba(P[2], 0)); grad.addColorStop(0.5, liRgba(P[3], 0.85)); grad.addColorStop(1, '#ffffff');
    g.fillStyle = grad;
    const w = 9 + (1 - long) * 11;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(len, -w); g.lineTo(len, w); g.closePath(); g.fill();
    g.restore();
  }
  liDisc(g, 0, 0, 120, [[0, '#ffffff'], [0.5, '#ffffff'], [0.72, liRgba(P[4], 0.8)], [1, liRgba(P[3], 0)]]);
});
const avFires = new Map();
const avFire = color => {
  let list = avFires.get(color);
  if (!list) { list = liFireFrames(vxPalette(color)); avFires.set(color, list); }
  return list;
};
// 하얗게 차는 것은 터지는 순간(0.06초)뿐이고, 불껍질은 곧 가운데부터 뚫려 테만 남는다: 잇달아 터지면 그 속의 보스와 적이 통째로 안 보였다(v0.40, 다올의 각성 연꽃).
// solid = 카드 · 그림 칸 · 진화하는 순간처럼 가릴 것이 없는 데서는 처음 그대로
export function avNova(g, x, y, r, k, color, turn = 0.3, solid = false) {
  if (k <= 0 || k >= 1) return;
  const P = vxPalette(color);
  const was = g.globalAlpha;
  const base = was * (solid || k < 0.1 ? 1 : Math.max(0.74, 1 - (k - 0.1) * 2));
  const u = solid ? k : Math.min(1, k * 1.45);
  const ray = solid ? 0.5 : 0.28;
  const e = easeOutCubic(Math.min(1, k * 1.7));
  // 불껍질: 퍼지며 찢어진다
  const frames = avFire(color);
  const f = Math.min(frames.length - 1, Math.floor(clamp((u - 0.04) / 0.9, 0, 0.999) * frames.length));
  const s = (r * 2 * (0.42 + 0.66 * e) * LI_FIRE.side) / (LI_FIRE.r * 2);
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.globalAlpha = base * (k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4);
  g.drawImage(frames[f], -s / 2, -s / 2, s, s);
  g.rotate(1.9);
  g.globalAlpha *= 0.7;
  g.drawImage(frames[Math.min(frames.length - 1, f + 1)], -s * 0.4, -s * 0.4, s * 0.8, s * 0.8);
  if (k < ray) {
    const q = r * 2.9 * (0.42 + 0.72 * easeOutCubic(k / ray));
    g.globalAlpha = base * (1 - (k / ray) ** 2);
    g.drawImage(avStar(color, 0), -q / 2, -q / 2, q, q);
  }
  g.restore();
  g.globalAlpha = was;
  liRing(g, x, y, r * (0.3 + 0.78 * e), r * 0.26 * (1 - k) + 1.5, P, clamp((1 - k) * 0.9, 0, 0.62));
}

// ── 할퀴기 ── 나란한 세 줄이 차례로 찢는다
export function avClaw(g, x, y, r, a, k, color) {
  if (k <= 0 || k >= 1) return;
  const P = vxPalette(color);
  const base = g.globalAlpha;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  for (let i = -1; i <= 1; i++) {
    const q = clamp((k - (i + 1) * 0.07) / 0.86, 0, 1);
    if (q <= 0 || q >= 1) continue;
    const grow = easeOutCubic(Math.min(1, q / 0.22));
    const thin = q < 0.22 ? 1 : (1 - (q - 0.22) / 0.78) ** 1.4;
    g.save();
    g.translate(0, i * r * 0.42);
    const len = r * (i ? 1.02 : 1.24);
    const bend = r * 0.2;
    const w = r * 0.13 * thin;
    const claw = (kw, color2) => {
      g.fillStyle = color2;
      g.beginPath();
      g.moveTo(-len, bend * 0.6);
      g.quadraticCurveTo(-len * 0.1, -bend - w * kw, -len + 2 * len * grow, bend * 0.4);
      g.quadraticCurveTo(-len * 0.1, -bend + w * kw * 1.5, -len, bend * 0.6);
      g.fill();
    };
    g.globalAlpha = base * Math.min(1, thin * 1.5);
    claw(2.2, liRgba(P[2], 0.5));
    claw(1.35, P[2]);
    claw(0.92, P[4]);
    claw(0.5, '#ffffff');
    g.restore();
  }
  g.restore();
  g.globalAlpha = base;
}

// ── 블랙홀 ── 소용돌이 팔이 감겨 들고 가운데는 아무것도 비치지 않는다
const avSwirl = color => {
  const P = vxPalette(color);
  return avGrain(`swirl|${color}`, 320, 320, P, (u, v) => {
    const x = (u - 0.5) * 2;
    const y = (v - 0.5) * 2;
    const d = Math.hypot(x, y);
    if (d > 1 || d < 0.1) return [0, 0];
    const a = Math.atan2(y, x) + Math.log(d + 0.08) * 3.1;
    const arm = 0.5 + 0.5 * Math.cos(a * 3);
    const n = liFbm(Math.cos(a) * 2.4 + d * 5 + 6, Math.sin(a) * 2.4 + 4);
    const dens = arm ** 1.6 * 0.85 + (n - 0.42) * 0.9;
    const fade = liStep(0.12, 0.3, d) * (1 - liStep(0.5, 1, d));
    return [1.05 - d * 0.95 + (n - 0.5) * 0.5, clamp(dens * fade * 1.15, 0, 1)];
  });
};
export function avHole(g, x, y, r, t, color, k = 1) {
  if (k <= 0.02) return;
  const P = vxPalette(color);
  const base = g.globalAlpha;
  const tex = avSwirl(color);
  g.save();
  g.translate(x, y);
  g.globalAlpha = base * k * 0.5; // 둘레가 어두워진다
  liDisc(g, 0, 0, r * 1.05, [[0, 'rgba(4,2,14,1)'], [0.5, 'rgba(4,2,14,0.7)'], [1, 'rgba(4,2,14,0)']]);
  for (const [spin, size, a] of [[-5.2, 1, 1], [-8.4, 0.66, 0.9]]) {
    g.save();
    g.rotate(t * spin);
    g.globalAlpha = base * k * a;
    const s = r * 2 * size * (0.4 + 0.6 * k);
    g.drawImage(tex, -s / 2, -s / 2, s, s);
    g.restore();
  }
  // 빨려 드는 빛줄
  for (let i = 0; i < 9; i++) {
    const p = (t * 1.5 + penHash(i, 21)) % 1;
    const a = i * 2.4 - p * 2.2 - t * 1.4;
    const d = r * (1.12 - 0.86 * p * p);
    g.save();
    g.rotate(a);
    g.translate(d, 0);
    g.rotate(Math.PI - 0.7);
    g.globalAlpha = base * k * Math.sin(p * Math.PI) * 0.9;
    liTail(g, r * 0.34, 2.4, '#ffffff', P[2]);
    g.restore();
  }
  const c = r * 0.3 * (0.94 + 0.06 * Math.sin(t * 17));
  g.globalAlpha = base * k;
  liDisc(g, 0, 0, c * 1.7, [[0, '#030108'], [0.54, '#030108'], [0.6, '#ffffff'], [0.72, liRgba(P[3], 0.9)], [1, liRgba(P[2], 0)]]);
  g.restore();
  g.globalAlpha = base;
}

// ── 마법진 ── 두 겹의 글자 고리가 서로 반대로 돈다
const avRune = (color, ring) => avBake(`rune|${color}|${ring}`, 440, 440, g => {
  const P = vxPalette(color);
  g.translate(220, 220);
  g.strokeStyle = liRgba(P[3], 0.95);
  g.fillStyle = liRgba(P[3], 0.95);
  g.shadowColor = P[2];
  g.shadowBlur = 14;
  if (!ring) { // 바깥: 굵은 테 안에 팔괘 여덟
    g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 202, 0, TAU); g.stroke();
    g.lineWidth = 2.4; g.beginPath(); g.arc(0, 0, 150, 0, TAU); g.stroke();
    for (let i = 0; i < 8; i++) {
      g.save(); g.rotate((i / 8) * TAU); g.translate(176, 0); g.rotate(Math.PI / 2); g.lineWidth = 6;
      for (let j = 0; j < 3; j++) { // 이은 줄(양)과 끊긴 줄(음)
        const y = -13 + j * 13;
        g.beginPath();
        if ((i >> j) & 1) { g.moveTo(-22, y); g.lineTo(22, y); } else { g.moveTo(-22, y); g.lineTo(-7, y); g.moveTo(7, y); g.lineTo(22, y); }
        g.stroke();
      }
      g.restore();
      const a = ((i + 0.5) / 8) * TAU;
      g.beginPath(); g.arc(Math.cos(a) * 176, Math.sin(a) * 176, 4.5, 0, TAU); g.fill();
    }
  } else { // 안: 여덟 모 별과 감기는 물결 셋
    g.lineWidth = 4;
    g.beginPath(); for (let i = 0; i <= 8; i++) { const a = ((i * 3) / 8) * TAU; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 140, Math.sin(a) * 140); } g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 52, 0, TAU); g.stroke();
    for (let i = 0; i < 3; i++) { g.save(); g.rotate((i / 3) * TAU); g.lineWidth = 9; g.beginPath(); g.arc(18, 0, 22, Math.PI * 0.9, TAU * 0.98); g.stroke(); g.restore(); }
  }
});
// pulse = 막 울린 뒤 0~1(고리가 밝아졌다 가라앉는다)
export function avMagic(g, x, y, r, t, color, k = 1, pulse = 1) {
  if (k <= 0.02) return;
  const P = vxPalette(color);
  const base = g.globalAlpha;
  const s = r * 2.2;
  const lit = (1 - pulse) ** 2;
  g.save();
  g.translate(x, y);
  g.globalAlpha = base * k * (0.14 + 0.26 * lit);
  liDisc(g, 0, 0, r, [[0, liRgba(P[2], 0)], [0.55, liRgba(P[2], 0.35)], [0.94, liRgba(P[2], 0.9)], [1, liRgba(P[2], 0)]]);
  for (const [ring, spin] of [[0, 0.5], [1, -0.8]]) {
    g.save();
    g.rotate(t * spin);
    g.globalAlpha = base * k * (0.5 + 0.5 * lit);
    g.drawImage(avRune(color, ring), -s / 2, -s / 2, s, s);
    g.restore();
  }
  g.restore();
  g.globalAlpha = base;
}

// ── 태풍 ── 층층이 도는 바람 고리. 아래가 좁고 위가 넓다. blades = 함께 도는 조각을 놓는 함수
const avGale = color => {
  const P = vxPalette(color);
  return avGrain(`gale|${color}`, 256, 256, P, (u, v) => {
    const x = (u - 0.5) * 2;
    const y = (v - 0.5) * 2;
    const d = Math.hypot(x, y);
    if (d > 1 || d < 0.3) return [0, 0];
    const a = Math.atan2(y, x);
    const n = liFbm(Math.cos(a) * 1.6 + d * 2 + 3, Math.sin(a) * 1.6 + d * 9 + 5);
    const band = liStep(0.34, 0.62, d) * (1 - liStep(0.86, 1, d));
    const cut = liStep(0.36, 0.62, n + 0.18 * Math.sin(a * 2 + d * 4));
    return [0.1 + cut * 0.52 + (d - 0.6) * 0.5 + (n - 0.5) * 0.3, clamp(band * (0.24 + cut * 0.9), 0, 1)];
  });
};
export function avCyclone(g, x, y, r, high, t, color, k = 1, blades = null) {
  if (k <= 0.02) return;
  const tex = avGale(color);
  const P = vxPalette(color);
  const base = g.globalAlpha;
  const n = 8;
  g.save();
  g.globalAlpha = base * k * 0.5;
  g.translate(x, y);
  g.save(); g.scale(1, 0.42); liDisc(g, 0, 0, r * 1.2, [[0, 'rgba(6,8,18,0.8)'], [1, 'rgba(6,8,18,0)']]); g.restore();
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const wide = r * (0.42 + 0.95 * u ** 1.25);
    const sway = Math.sin(t * 3 + u * 3.4) * r * 0.16 * u;
    const py = -high * u;
    g.save();
    g.translate(sway, py);
    g.scale(1, 0.4);
    g.rotate(t * (9 - 3.4 * u) + i * 1.3);
    g.globalAlpha = base * k * (0.92 - 0.24 * u);
    g.drawImage(tex, -wide * 1.12, -wide * 1.12, wide * 2.24, wide * 2.24);
    g.restore();
    if (blades && i % 2) {
      for (let j = 0; j < 2; j++) {
        const a = -t * (9 - 3.4 * u) * 0.9 + i * 1.7 + j * Math.PI;
        g.globalAlpha = base * k;
        blades(g, sway + Math.cos(a) * wide * 0.95, py + Math.sin(a) * wide * 0.38, a, Math.sin(a) > 0 ? 1 : 0.72);
      }
    }
  }
  // 가운데를 꿰는 빛 기둥
  const grad = g.createLinearGradient(0, 0, 0, -high);
  grad.addColorStop(0, liRgba(P[4], 0.55)); grad.addColorStop(1, liRgba(P[3], 0));
  g.globalAlpha = base * k;
  g.fillStyle = grad;
  g.beginPath(); g.moveTo(-r * 0.12, 0); g.lineTo(r * 0.12, 0); g.lineTo(r * 0.3, -high); g.lineTo(-r * 0.3, -high); g.closePath(); g.fill();
  g.restore();
  g.globalAlpha = base;
}

// ── 떨어지는 것의 꼬리 ── 위에서 내리꽂히는 빛줄 셋
export function avPlunge(g, x, y, w, high, color, alpha = 1) {
  if (alpha <= 0.02) return;
  const P = vxPalette(color);
  const base = g.globalAlpha;
  for (const [dx, kw, kh] of [[0, 1, 1], [-0.42, 0.3, 0.8], [0.44, 0.26, 0.72]]) {
    const grad = g.createLinearGradient(0, y - high * kh, 0, y);
    grad.addColorStop(0, liRgba(P[2], 0)); grad.addColorStop(0.45, liRgba(P[2], 0.75)); grad.addColorStop(0.8, P[3]); grad.addColorStop(1, '#ffffff');
    g.globalAlpha = base * alpha * (dx ? 0.95 : 0.85);
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(x + dx * w - w * kw * 0.42, y); g.lineTo(x + dx * w, y - high * kh); g.lineTo(x + dx * w + w * kw * 0.42, y); g.closePath(); g.fill();
  }
  g.globalAlpha = base;
}
// 불꼬리(혜성 · 불화살 · 추적탄): 오른쪽이 머리, 원점 = 머리. 흔들리는 불 세 겹
export function avTrail(g, x, y, a, len, w, t, color, alpha = 1) {
  if (alpha <= 0.02) return;
  const P = vxPalette(color);
  const base = g.globalAlpha;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  for (const [kl, kw, tone, op, f] of [[1, 1, P[2], 0.5, 13], [0.8, 0.74, P[2], 0.95, 17], [0.62, 0.52, P[3], 1, 23], [0.42, 0.3, '#ffffff', 1, 29]]) {
    const wob = Math.sin(t * f) * w * 0.2;
    const l = len * kl * (0.94 + 0.08 * Math.sin(t * f * 1.7));
    g.globalAlpha = base * alpha * op;
    g.fillStyle = tone;
    g.beginPath();
    g.moveTo(w * kw * 0.7, 0);
    g.quadraticCurveTo(w * kw * 0.5, -w * kw, -w * 0.4, -w * kw * 0.94);
    g.quadraticCurveTo(-l * 0.5, -w * kw * 0.5 + wob, -l, wob * 1.4);
    g.quadraticCurveTo(-l * 0.5, w * kw * 0.5 + wob, -w * 0.4, w * kw * 0.94);
    g.quadraticCurveTo(w * kw * 0.5, w * kw, w * kw * 0.7, 0);
    g.fill();
  }
  g.restore();
  g.globalAlpha = base;
}
// 울부짖음: 앞에서 뒤로 겹치는 소리 활 넷
export function avRoar(g, x, y, r, k, color) {
  if (k <= 0 || k >= 1) return;
  const P = vxPalette(color);
  for (let i = 0; i < 3; i++) {
    const q = clamp(k * 1.35 - i * 0.14, 0, 1);
    if (q <= 0 || q >= 1) continue;
    liRing(g, x, y, r * easeOutCubic(q), r * 0.11 * (1 - q) + 2, P, (1 - q) * (1 - i * 0.24) * 1.1);
  }
}

// ── 미리 굽기 ── 진화가 가까운 무기의 결을 한 번에 하나씩 굽는다. 구웠으면 true(그 프레임은 이것만)
const AV_BODIES = Object.freeze({
  swatter: [color => avFire(color), color => avStar(color, 0)],
  coil: [],
  spray: [color => avWaveTex(color, true), color => avWaveTex(color, true, 1)],
  top: [color => avGale(color)],
  boomerang: [],
  hoop: [],
  flail: [color => avFire(color), color => avStar(color, 0)],
  gong: [],
  bubble: [color => avSwirl(color), color => avFire(color), color => avStar(color, 0)],
  landmine: [color => avFire(color), color => avStar(color, 0)],
  firefly: [color => avFire(color)],
  meteor: [color => avFire(color), color => avStar(color, 0)],
  split: [color => avBeamTex(color), color => avHalo(color)],
  scatter: [color => avFire(color), color => avStar(color, 0)],
});
// 진화 전 무기의 한 방(기본 빛 · 은빛 · 흑금)
const AV_BARE = Object.freeze({
  swatter: [0, 1, 2].map(f => color => avSlashFrame(color, f)),
  coil: [color => avRune(color, 0), color => avRune(color, 1)],
  spray: [color => avWaveTex(color, false)],
  bubble: [color => avSwirl(color)],
  landmine: [color => avFire(color), color => avStar(color, 0)],
  top: [], boomerang: [], hoop: [], flail: [], gong: [], firefly: [], meteor: [], orbit: [],
});
const avReady = new Set();
export function avWarm(weapon, color) {
  const list = (vxPlain(color) && AV_BARE[weapon]) || AV_BODIES[weapon] || [];
  for (let i = 0; i < list.length; i++) {
    const key = `${weapon}|${color}|${i}`;
    if (avReady.has(key)) continue;
    avReady.add(key);
    list[i](color);
    return true;
  }
  return false;
}

// ── 쇠사슬 ── 고리 두 가지(옆 · 앞)를 번갈아 꿴다. slack = 늘어진 정도 0~1
const AV_LINK = Object.freeze([['#e6edf8', '#93a1bd', '#333d56'], ['#f4fbff', '#7fc0ec', '#1f4a78'], ['#ffdf8a', '#b8862e', '#3a2410']]);
const avLink = (look, edge) => avBake(`link|${look}|${edge}`, 48, 32, g => {
  const [hi, mid, low] = AV_LINK[look] || AV_LINK[0];
  g.translate(24, 16);
  g.beginPath();
  g.ellipse(0, 0, 18, edge ? 3.4 : 9.4, 0, 0, TAU);
  g.lineWidth = edge ? 6.4 : 9; g.strokeStyle = low; g.stroke();
  g.lineWidth = edge ? 3.8 : 5.4; g.strokeStyle = mid; g.stroke();
  g.lineWidth = edge ? 1.4 : 1.8; g.strokeStyle = hi;
  g.beginPath(); g.ellipse(0, edge ? -0.6 : -1.2, 17.4, edge ? 3 : 9, 0, Math.PI * 1.04, Math.PI * 1.9); g.stroke();
});
export function avChain(g, x0, y0, x1, y1, w, slack = 0.4, look = 0) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const d = Math.hypot(dx, dy);
  if (d < 6) return;
  const n = Math.max(2, Math.round(d / (w * 0.86)));
  const sag = Math.min(34, d * 0.26) * slack;
  let px = x0;
  let py = y0;
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    const x = x0 + dx * k;
    const y = y0 + dy * k + Math.sin(k * Math.PI) * sag;
    const a = Math.atan2(y - py, x - px);
    const s = Math.hypot(x - px, y - py) * 1.44;
    const h = w * 0.98;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    g.save();
    g.transform(cos, sin, -sin, cos, (x + px) / 2, (y + py) / 2);
    g.drawImage(avLink(look, i % 2), -s / 2, -h / 2, s, h);
    g.restore();
    px = x;
    py = y;
  }
}

// ── 끌어당김 ── 둘레가 어두워지고 빛줄이 감기며 안으로 든다(중력구)
export function avPull(g, x, y, r, t, color, k = 1) {
  if (k <= 0.02) return;
  const P = vxPalette(color);
  const base = g.globalAlpha;
  g.save();
  g.translate(x, y);
  g.globalAlpha = base * k * 0.42;
  liDisc(g, 0, 0, r, [[0, 'rgba(6,4,18,1)'], [0.6, 'rgba(6,4,18,0.55)'], [1, 'rgba(6,4,18,0)']]);
  for (let i = 0; i < 12; i++) {
    const p = (t * 2.1 + penHash(i, 41)) % 1;
    const a = i * 2.4 - p * 1.5;
    const d = r * (1.02 - 0.8 * p * p);
    g.save();
    g.rotate(a);
    g.translate(d, 0);
    g.rotate(Math.PI - 0.55);
    g.globalAlpha = base * k * Math.sin(p * Math.PI);
    liTail(g, r * 0.36 * (1 - 0.4 * p), 2.4, '#ffffff', P[2]);
    g.restore();
  }
  g.restore();
  g.globalAlpha = base;
}
