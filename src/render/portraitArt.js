// v0.29 얼굴 그림(설계 docs/art/afterlight-v029-art-direction.md §6). 전에는 화면마다 살구색 동그라미에 점 눈을 찍은 얼굴(icons.js)이라
// 판 안 인물과 다른 사람처럼 보였다. 이제 판 안 그림(figureArt.js)을 그대로 당겨 그려, 화면의 얼굴과 판의 인물이 한 사람이다.
//   ptFace(id, known)  동그란 얼굴(말풍선 · 카드 · 마을). known이 거짓이면 그 사람의 그림자 + 물음표
//   ptBust(id)         캐릭터 칸의 상반신(손에 든 무기까지)
// 둘 다 한 번 구워 data URL로 돌려준다. 캔버스가 없는 곳(노드 테스트)에서는 빈 문자열.
import { TAU } from '../core/math.js';
import { figDrawKid, figDrawPerson } from './figureArt.js';
import { hsHas, hsUrl } from './heroSheet.js';
import { heroDrawDaol, heroDrawDodam, heroDrawPio } from './heroFigure.js';

const PT_FACE_PX = 160;
const PT_BUST_W = 504; // 넓은 칸(펼친 폴드)에서도 얼굴이 글자 위에 오게 가로로 넓게 굽고, 좁은 칸은 양옆을 잘라 쓴다
const PT_BUST_H = 288;
// cx · cy: 얼굴 그림의 가운데(인물 좌표, 발밑이 0), r: 그 반지름에 들어오는 만큼 · bg: 뒷배경(가운데 → 가장자리)
const PT_LOOK = Object.freeze({
  pio: { draw: (g, pose) => heroDrawPio(g, 1, false, pose, false, ''), cx: -0.4, cy: -50.4, r: 15.4, bg: ['#ffd079', '#d5702c'] },
  daol: { draw: (g, pose) => heroDrawDaol(g, 1, false, pose, false, ''), cx: 0.6, cy: -49.6, r: 16.6, bg: ['#7fe3d2', '#1f7c84'] },
  dodam: { draw: (g, pose) => heroDrawDodam(g, 1, false, pose, false, ''), cx: 1.0, cy: -48.8, r: 15.6, bg: ['#ffc06a', '#c25a26'] },
  bori: { person: 'bori', cx: 2.2, cy: -47.2, r: 14.8, bg: ['#a8d88a', '#3d7a52'] },
  rang: { person: 'rang', cx: 0, cy: -51.4, r: 15.8, bg: ['#ffd77e', '#c67c2e'] },
  nuri: { person: 'nuri', cx: 1.4, cy: -41.6, r: 14.6, bg: ['#a6e2ff', '#3d84bc'] },
  neoul: { person: 'neoul', cx: 1.0, cy: -47.6, r: 17.4, bg: ['#8fe0cc', '#2a7f80'] },
  moru: { person: 'moru', cx: 1.4, cy: -49.4, r: 16.2, bg: ['#ffb070', '#a5402c'] },
});
const PT_ALIAS = Object.freeze({ weaver: 'daol', builder: 'dodam' });
const PT_BUST = Object.freeze({
  pio: { cx: -2.5, top: -71.4, h: 45, bg: ['#2f9c8c', '#123f4c'], glow: '#ffe08a' },
  daol: { cx: 2, top: -69.6, h: 45, bg: ['#7a56cc', '#2c1a58'], glow: '#b8fff0' },
  dodam: { cx: -1.6, top: -66.6, h: 45, bg: ['#d8743a', '#5a2420'], glow: '#ffd98a' },
});
const ptCache = new Map();

function ptCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}
function ptDraw(g, look, pose) {
  if (look.person) figDrawPerson(g, 0, false, { named: look.person, variant: 0 }, pose, 1);
  else look.draw(g, pose);
}
// 뒷배경: 두 색 원 + 뒤에서 퍼지는 넓은 빛살(얼굴이 앞으로 나와 보이게)
export function ptBackdrop(g, x, y, r, bg, rays) {
  const grad = g.createRadialGradient(x, y - r * 0.1, r * 0.1, x, y, r);
  grad.addColorStop(0, bg[0]);
  grad.addColorStop(1, bg[1]);
  g.fillStyle = grad;
  g.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
  g.save();
  g.globalAlpha = 0.16;
  g.fillStyle = '#ffffff';
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * TAU + 0.2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * r * 2, y + Math.sin(a) * r * 2);
    g.lineTo(x + Math.cos(a + TAU / rays / 2) * r * 2, y + Math.sin(a + TAU / rays / 2) * r * 2);
    g.closePath();
    g.fill();
  }
  g.restore();
}
// 물음표(글꼴이 아직 안 왔을 때도 그려지게 선으로). (x, y) = 가운데, s = 높이
function ptQuestion(g, x, y, s, color) {
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = s * 0.17;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.arc(x, y - s * 0.22, s * 0.24, Math.PI * 1.02, Math.PI * 2.3);
  g.quadraticCurveTo(x, y + s * 0.08, x, y + s * 0.2);
  g.stroke();
  g.beginPath();
  g.arc(x, y + s * 0.44, s * 0.1, 0, TAU);
  g.fill();
}
function ptBakeFace(look, known) {
  const canvas = ptCanvas(PT_FACE_PX, PT_FACE_PX);
  if (!canvas) return '';
  const g = canvas.getContext('2d');
  const half = PT_FACE_PX / 2;
  const k = half / (look.r * (known ? 1 : 1.22)); // 그림자는 모자 끝까지 보여야 누군지 짐작이 간다
  g.beginPath();
  g.arc(half, half, half - 0.5, 0, TAU);
  g.clip();
  const figure = c => {
    c.save();
    c.translate(half - look.cx * k, half - look.cy * k);
    c.scale(k, k);
    ptDraw(c, look, 'bust');
    c.restore();
  };
  if (known) {
    ptBackdrop(g, half, half, half, look.bg, 9);
    figure(g);
    return hsUrl(canvas);
  }
  // 아직 못 만난 사람: 모자와 머리 모양만 보이는 그림자 + 물음표
  g.fillStyle = '#18222f';
  g.fillRect(0, 0, PT_FACE_PX, PT_FACE_PX);
  const shade = ptCanvas(PT_FACE_PX, PT_FACE_PX);
  const s = shade.getContext('2d');
  figure(s);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = '#3d5266';
  s.fillRect(0, 0, PT_FACE_PX, PT_FACE_PX);
  g.drawImage(shade, 0, 0);
  ptQuestion(g, half, half * 1.2, PT_FACE_PX * 0.44, '#a9c0cf');
  return hsUrl(canvas);
}
export function ptFace(id, known = true) {
  const name = PT_ALIAS[id] || id;
  const look = PT_LOOK[name];
  if (!look) return '';
  const key = `f:${name}:${known ? 1 : 0}`;
  if (!ptCache.has(key)) ptCache.set(key, ptBakeFace(look, known));
  return ptCache.get(key);
}
// 배경 없이 얼굴만(위쪽 칸 · 알림의 24칸 아이콘): [누구, 변형, 얼굴 x, 얼굴 y(인물 단위), 놓을 x, 놓을 y, 배율]. 그림이 아직 없으면 빈 문자열이라 부르는 쪽이 제 아이콘을 쓴다
const PT_ICON = Object.freeze({ villager: [['folk', 0, 1.3, -44.8, 12, 15.4, 0.84]], people: [['folk', 2, 2.1, -45.7, 7.2, 15, 0.66], ['folk', 1, 0.5, -49.7, 16.6, 16, 0.64]], child: [['kid', 0, 1.4, -33.9, 12, 15, 0.86]] });
export function ptIcon(id) {
  const list = PT_ICON[id];
  if (!list || !hsHas('folk', 'big')) return '';
  const key = `i:${id}`;
  if (ptCache.has(key)) return ptCache.get(key);
  const canvas = ptCanvas(96, 96);
  if (!canvas) return '';
  const g = canvas.getContext('2d');
  g.scale(4, 4);
  g.beginPath();
  g.moveTo(-2, -2); g.lineTo(26, -2); g.lineTo(26, 17); g.quadraticCurveTo(24, 24, 17, 24); g.lineTo(7, 24); g.quadraticCurveTo(0, 24, -2, 17);
  g.clip(); // 가슴 아래는 둥글게 자른다
  for (const [who, variant, fx, fy, x, y, k] of list) {
    g.save();
    g.translate(x - fx * k, y - fy * k);
    g.scale(k, k);
    if (who === 'kid') figDrawKid(g, 0, false, variant, 'bust', 1);
    else figDrawPerson(g, 0, false, { variant }, 'bust', 1);
    g.restore();
  }
  ptCache.set(key, hsUrl(canvas));
  return ptCache.get(key);
}
// 서 있는 주민(시작 화면). 배경 없이 온몸. known이 거짓이면 어두운 그림자 + 물음표
// 칸 [왼쪽, 위, 폭, 높이](인물 단위, 발끝 가운데가 0,0): 사람마다 몸에 꼭 맞게 잘라야 화면에서 서로 붙여 세울 수 있다
const PT_STAND = Object.freeze({ bori: [-18.0, -60.4, 37.9, 62.4], dodam: [-24.0, -59.0, 40.3, 62.1], rang: [-14.8, -64.9, 38.5, 68.3], nuri: [-14.8, -54.5, 32.2, 56.6], neoul: [-23.7, -69.3, 47.9, 72.0], moru: [-15.2, -64.5, 36.3, 67.7] });
const PT_HALO = 8; // 등불 빛이 번질 자리. 그림만 양옆으로 이만큼 넓고, 서는 자리는 몸에 맞춘 칸 그대로다(style.css .villager img)
export const ptStandBox = id => PT_STAND[id] || PT_STAND.bori;
export function ptStand(id, known = true) {
  const look = PT_LOOK[PT_ALIAS[id] || id];
  if (!look) return '';
  const key = `s:${id}:${known ? 1 : 0}`;
  if (ptCache.has(key)) return ptCache.get(key);
  const K = 4.4;
  const [left, top, wide, high] = ptStandBox(id);
  const canvas = ptCanvas(Math.round((wide + PT_HALO * 2) * K), Math.round(high * K));
  if (!canvas) return '';
  const g = canvas.getContext('2d');
  g.scale(K, K);
  g.translate(PT_HALO - left, -top);
  // 도담은 주인공 그림이라 주민 키로 줄여 세운다
  if (look.person) figDrawPerson(g, 0, false, { named: look.person, variant: 0 }, 'idle', known ? 1 : 0);
  else { g.scale(0.96, 0.96); look.draw(g, null); }
  if (!known) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#142a40';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.globalCompositeOperation = 'source-over';
    ptQuestion(g, (PT_HALO - left) * K, -20 * K - top * K, 22 * K, '#8fb0c6');
  }
  ptCache.set(key, hsUrl(canvas));
  return ptCache.get(key);
}
export function ptBust(id) {
  const name = PT_ALIAS[id] || id;
  const look = PT_LOOK[name];
  const frame = PT_BUST[name];
  if (!look || !frame) return '';
  const key = `b:${name}`;
  if (ptCache.has(key)) return ptCache.get(key);
  const canvas = ptCanvas(PT_BUST_W, PT_BUST_H);
  if (!canvas) return '';
  const g = canvas.getContext('2d');
  const k = PT_BUST_H / frame.h;
  ptBackdrop(g, PT_BUST_W / 2, PT_BUST_H * 0.4, PT_BUST_W * 0.56, frame.bg, 13);
  const glow = g.createRadialGradient(PT_BUST_W / 2, PT_BUST_H * 0.42, 4, PT_BUST_W / 2, PT_BUST_H * 0.42, PT_BUST_H * 0.6);
  glow.addColorStop(0, frame.glow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = 0.34;
  g.fillStyle = glow;
  g.fillRect(0, 0, PT_BUST_W, PT_BUST_H);
  g.globalAlpha = 1;
  g.save();
  g.translate(PT_BUST_W / 2 - frame.cx * k, -frame.top * k);
  g.scale(k, k);
  look.draw(g, null);
  g.restore();
  ptCache.set(key, hsUrl(canvas));
  return ptCache.get(key);
}
