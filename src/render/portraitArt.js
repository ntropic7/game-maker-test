// v0.29 얼굴 그림(설계 docs/art/afterlight-v029-art-direction.md §6). 전에는 화면마다 살구색 동그라미에 점 눈을 찍은 얼굴(icons.js)이라
// 판 안 인물과 다른 사람처럼 보였다. 이제 판 안 그림(figureArt.js)을 그대로 당겨 그려, 화면의 얼굴과 판의 인물이 한 사람이다.
//   ptFace(id, known)  동그란 얼굴(말풍선 · 카드 · 마을). known이 거짓이면 그 사람의 그림자 + 물음표
//   ptBust(id)         캐릭터 칸의 상반신(손에 든 무기까지)
// 둘 다 한 번 구워 data URL로 돌려준다. 캔버스가 없는 곳(노드 테스트)에서는 빈 문자열.
import { TAU } from '../core/math.js';
import { figDrawPerson } from './figureArt.js';
import { heroDrawPio } from './heroPio.js';
import { heroDrawDaol } from './heroDaol.js';
import { heroDrawDodam } from './heroDodam.js';

const PT_FACE_PX = 160;
const PT_BUST_W = 504; // 넓은 칸(펼친 폴드)에서도 얼굴이 글자 위에 오게 가로로 넓게 굽고, 좁은 칸은 양옆을 잘라 쓴다
const PT_BUST_H = 288;
// cx · cy: 얼굴 그림의 가운데(인물 좌표, 발밑이 0), r: 그 반지름에 들어오는 만큼 · bg: 뒷배경(가운데 → 가장자리)
const PT_LOOK = Object.freeze({
  pio: { draw: (g, pose) => heroDrawPio(g, 1, false, pose, false, ''), cx: 1.6, cy: -47.4, r: 20.4, bg: ['#ffd079', '#d5702c'] },
  daol: { draw: (g, pose) => heroDrawDaol(g, 1, false, pose, false, ''), cx: 0.6, cy: -47.6, r: 21.4, bg: ['#7fe3d2', '#1f7c84'] },
  dodam: { draw: (g, pose) => heroDrawDodam(g, 1, false, pose, false, ''), cx: 2.6, cy: -42.6, r: 21, bg: ['#ffc06a', '#c25a26'] },
  bori: { person: 'bori', cx: 2.6, cy: -26.2, r: 18.4, bg: ['#a8d88a', '#3d7a52'] },
  rang: { person: 'rang', cx: 1.2, cy: -31.4, r: 20.2, bg: ['#ffd77e', '#c67c2e'] },
  nuri: { person: 'nuri', cx: 0.8, cy: -24, r: 17.4, bg: ['#a6e2ff', '#3d84bc'] },
  neoul: { person: 'neoul', cx: 0.8, cy: -31.6, r: 23.4, bg: ['#8fe0cc', '#2a7f80'] },
  moru: { person: 'moru', cx: 2.6, cy: -28.4, r: 20.4, bg: ['#ffb070', '#a5402c'] },
});
const PT_ALIAS = Object.freeze({ weaver: 'daol', builder: 'dodam' });
const PT_BUST = Object.freeze({
  pio: { cx: 6, top: -73, h: 66, bg: ['#2f9c8c', '#123f4c'], glow: '#ffe08a' },
  daol: { cx: 2, top: -73, h: 66, bg: ['#7a56cc', '#2c1a58'], glow: '#b8fff0' },
  dodam: { cx: 5, top: -70, h: 66, bg: ['#d8743a', '#5a2420'], glow: '#ffd98a' },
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
    return canvas.toDataURL('image/png');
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
  return canvas.toDataURL('image/png');
}
export function ptFace(id, known = true) {
  const name = PT_ALIAS[id] || id;
  const look = PT_LOOK[name];
  if (!look) return '';
  const key = `f:${name}:${known ? 1 : 0}`;
  if (!ptCache.has(key)) ptCache.set(key, ptBakeFace(look, known));
  return ptCache.get(key);
}
// 서 있는 주민(시작 화면). 배경 없이 온몸. known이 거짓이면 어두운 그림자 + 물음표
// 칸 [왼쪽, 위, 폭, 높이](인물 단위, 발끝 가운데가 0,0): 사람마다 몸에 꼭 맞게 잘라야 화면에서 서로 붙여 세울 수 있다
const PT_STAND = Object.freeze({ bori: [-19, -45, 39.5, 49], dodam: [-25, -58, 58, 62], rang: [-17, -56.4, 38, 60.4], nuri: [-17.6, -39.4, 37.6, 43.4], neoul: [-24.6, -68, 51, 72], moru: [-17.6, -51.6, 42.2, 55.6] });
export const ptStandBox = id => PT_STAND[id] || PT_STAND.bori;
export function ptStand(id, known = true) {
  const look = PT_LOOK[PT_ALIAS[id] || id];
  if (!look) return '';
  const key = `s:${id}:${known ? 1 : 0}`;
  if (ptCache.has(key)) return ptCache.get(key);
  const K = 3.4;
  const [left, top, wide, high] = ptStandBox(id);
  const canvas = ptCanvas(Math.round(wide * K), Math.round(high * K));
  if (!canvas) return '';
  const g = canvas.getContext('2d');
  g.scale(K, K);
  g.translate(-left, -top);
  // 도담은 주인공 그림이라 주민 키로 줄여 세운다
  if (look.person) figDrawPerson(g, 0, false, { named: look.person, variant: 0 }, 'idle', known ? 1 : 0);
  else { g.scale(0.84, 0.84); look.draw(g, null); }
  if (!known) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#142a40';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.globalCompositeOperation = 'source-over';
    ptQuestion(g, -left * K, -20 * K - top * K, 22 * K, '#8fb0c6');
  }
  ptCache.set(key, canvas.toDataURL('image/png'));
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
  ptCache.set(key, canvas.toDataURL('image/png'));
  return ptCache.get(key);
}
