// v0.29 결과 화면 머리 그림(설계 docs/art/afterlight-v029-art-direction.md §6). 전에는 해 · 등불 아이콘 하나와 글뿐이었다.
// 클리어 = 떠오르는 해 앞에서 주인공과 누리, 주민이 뛴다. 쓰러짐 = 밤 풀밭에 주인공이 주저앉고 나방이 맴돈다. 등대가 꺼짐 = 불 꺼진 등대와 빛갉이.
// 풍경은 시작 화면 · 이야기와 같은 것(render/vistaArt.js), 사람과 몹은 판 안 그림이다. rvMount(...) → 멈추는 함수(동작 줄이기면 한 장만 그리고 null).
import { TAU, clamp } from '../core/math.js';
import { FIG_BEAT, FIG_BOX, figDrawKid, figDrawPerson } from '../render/figureArt.js';
import { folkShot, heroShot, shotHop } from '../render/heroShot.js';
import { mbDrawWhole } from '../render/mobArt.js';
import { penGlow } from '../render/pen.js';
import { prDrawHouse, prDrawStiltHouse, prDrawTower, prDrawTree } from '../render/propArt.js';
import { saSeaPine } from '../render/shoreArt.js';
import { vsNight } from '../render/vistaArt.js';
import { sxPaint } from '../render/seaMobFx.js';
import { txSide } from '../render/turtleFx.js';

const RV_TALL = 68; // 주인공 키(인물 단위)
const RV_TOWER = 156;
const RV_SKY = 44; // 맨 위 막 줄이 쓰는 높이(px): 주인공 머리는 그 아래

function rvAt(g, x, y, s, draw, flip = false) {
  g.save();
  g.translate(x, y);
  g.scale(flip ? -s : s, s);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  draw(g);
  g.restore();
}
const rvHop = (t, off) => (((t * 1.3 + off) % 1) + 1) % 1; // 저마다 다른 때에 뛴다

// v0.38 갯마을: 이번 판에 키운 돌거북이 장비를 단 모습 그대로 등대를 업고 있다. dark = 등대가 꺼졌다
function rvTurtle(g, x, y, s, { stage, parts }, dark = false) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.fillStyle = 'rgba(14,40,70,0.42)'; // 거북이 밀어 올린 물의 그늘과 흰 물결
  g.beginPath(); g.ellipse(0, 22, 134, 58, 0, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(226,246,252,0.8)';
  g.lineWidth = 4;
  for (const [r0, r1, a0, a1] of [[122, 56, 0.25, 1.25], [122, 56, 1.9, 2.9], [144, 68, 0.5, 1], [144, 68, 2.15, 2.6]]) { g.beginPath(); g.ellipse(0, 22, r0, r1, 0, a0, a1); g.stroke(); }
  txSide(g, stage, Object.fromEntries(parts.map(id => [id, true])), { dir: -1 });
  if (!dark) penGlow(g, 0, -116, 96, '#ffd27a', 0.6);
  prDrawTower(g);
  g.restore();
}
// 움직이지 않는 것: 풍경 · 등대 · 집 · 나무
function rvStage(w, h, px, feet, k, kind, shore, turtle) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * px);
  canvas.height = Math.round(h * px);
  const g = canvas.getContext('2d');
  g.scale(px, px);
  const win = kind === 'win';
  const ground = clamp((feet - 15 * k) / h, 0.2, 0.8);
  const place = shore ? 'shore' : undefined;
  vsNight(g, w, h, 0, win
    ? { px, place, tone: 'dawn', ground, moon: [0.5, 0.74, 34], halo: [1.35, 1.8], clear: [0.5, 0.3], clouds: [[0.12, 0.34, 0.9], [0.86, 0.26, 1]] }
    : { px, place, ground, dim: 0.22, moon: [0.15, 0.4, 15], clear: [0.5, 0.3], clouds: [[0.34, 0.3, 0.8], [0.9, 0.36, 1]] });
  const back = feet - 9 * k;
  if (kind === 'tower') {
    // 불 꺼진 등대: 제 모양에만 밤을 한 겹 씌운다
    const dark = document.createElement('canvas');
    dark.width = canvas.width;
    dark.height = canvas.height;
    const d = dark.getContext('2d');
    d.scale(px, px);
    if (turtle) rvTurtle(d, w * 0.7, feet - 30 * k, (feet - 34 * k) / RV_TOWER, turtle, true);
    else rvAt(d, w * 0.66, feet - 2, (feet - 6) / RV_TOWER, prDrawTower);
    d.globalCompositeOperation = 'source-atop';
    d.fillStyle = 'rgba(12,16,40,0.62)';
    d.fillRect(0, 0, w, h);
    g.drawImage(dark, 0, 0, w, h);
  } else {
    if (!turtle) rvAt(g, w * 0.88, back + 2 * k, Math.min(0.62 * k, (back - 10) / RV_TOWER), prDrawTower);
    rvAt(g, w * 0.1, back + 1 * k, 0.62 * k, c => (shore ? prDrawStiltHouse : prDrawHouse)(c, 1, win ? 1 : 0));
  }
  rvAt(g, w * (kind === 'tower' ? 0.13 : 0.235), back - 3 * k, 0.5 * k, c => (shore ? saSeaPine(c, 1) : prDrawTree(c, 0)));
  if (turtle) { if (kind !== 'tower') rvTurtle(g, w * 0.79, back - 12 * k, Math.min(0.5 * k, (back - 20 * k) / RV_TOWER), turtle); }
  else if (kind !== 'tower') rvAt(g, w * 0.775, back - 3 * k, 0.46 * k, c => prDrawTree(c, 2));
  if (win) {
    // 아침 볕이 땅까지 번진다
    const sun = g.createRadialGradient(w * 0.5, feet - 26 * k, 4, w * 0.5, feet - 26 * k, w * 0.52);
    sun.addColorStop(0, 'rgba(255,236,170,0.45)');
    sun.addColorStop(1, 'rgba(255,214,130,0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, w, h);
  }
  return canvas;
}

// 함께 뛰는 이웃: 자리 x · y, 크기, 뛰는 박자, 장 어긋남, 누구, 그리기
const RV_CROWD = Object.freeze([
  [-64, -5, 0.86, 0.34, 3, 'kid1', (c, i) => figDrawKid(c, i, false, 1, 'cheer', 1)],
  [62, -5, 0.86, 0.62, 1, 'kid2', (c, i) => figDrawKid(c, i, false, 2, 'cheer', 1)],
  [-39, 1, 0.98, 0.12, 0, 'nuri', (c, i) => figDrawPerson(c, i, false, { named: 'nuri', variant: 0 }, 'cheer', 1)],
  [38, 1, 0.98, 0.8, 2, 'folk2', (c, i) => figDrawPerson(c, i, false, { named: null, variant: 2 }, 'cheer', 1)],
]);
function rvWin(g, t, f, w, feet, k, char, px, still) {
  const cx = w * 0.5;
  // 해에서 뻗는 볕: 천천히 돈다(땅에 닿기 전에 옅어진다)
  const cy = feet - 26 * k;
  const far = w * 0.56;
  const beam = g.createRadialGradient(cx, cy, 20 * k, cx, cy, far);
  beam.addColorStop(0, 'rgba(255,246,206,0.34)');
  beam.addColorStop(1, 'rgba(255,236,170,0)');
  g.fillStyle = beam;
  g.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + t * 0.07;
    g.moveTo(cx, cy);
    g.arc(cx, cy, far, a, a + 0.22);
    g.closePath();
  }
  g.fill();
  for (const [x, y, s, off, n, id, draw] of RV_CROWD) shotHop(g, cx + x * k, feet + y * k, s * k, rvHop(t, off), 8 * k, c => folkShot(c, id, FIG_BEAT, f + n, s * k * px, FIG_BOX, draw, true));
  penGlow(g, cx, feet - 24 * k, 40 * k, '#fff0b0', 0.3);
  shotHop(g, cx, feet + 4 * k, k, rvHop(t, 0), 11 * k, c => heroShot(c, char, f, k * px, null, true));
}
// v0.38 바닷가로 떠밀려 온 판: 돌게 셋이 집게를 까딱이며 옆걸음으로 다가왔다 물러난다. [자리 x, y, 크기, 박자, 오른쪽을 보나]
const RV_CRABS = Object.freeze([[-62, -5, 0.62, 0, false], [47, -4, 0.56, 2.6, true], [-38, 8, 0.74, 4.4, false]]);
function rvDown(g, t, f, w, feet, k, char, px, still, shore) {
  const fly = 'moth'; // 둘레를 맴도는 것
  const cx = w * 0.5;
  penGlow(g, cx, feet - 10 * k, 44 * k, '#ffcf7a', 0.2 + 0.05 * Math.sin(t * 2.4));
  if (shore) {
    const crab = ([x, y, s, off, flip]) => rvAt(g, cx + (x + Math.sin(t * 1.3 + off) * 5) * k, feet + y * k, s * k, c => sxPaint(c, 'crab', Math.floor(t * 9 + off * 3) % 8), flip);
    crab(RV_CRABS[0]);
    crab(RV_CRABS[1]);
    rvAt(g, cx - 4 * k, feet - 3 * k, k * 1.08, c => heroShot(c, char, f % 2, k * 1.08 * px, 'down'));
    crab(RV_CRABS[2]);
    return;
  }
  for (const [i, off] of [[0, 0], [1, 2.1]]) {
    const a = t * 0.8 + off;
    rvAt(g, cx + Math.cos(a) * 58 * k, feet - 26 * k + Math.sin(a) * 9 * k, 0.56 * k, c => mbDrawWhole(c, fly, 0, (f * 2 + i * 3) % 8));
  }
  rvAt(g, cx - 4 * k, feet - 3 * k, k * 1.08, c => heroShot(c, char, f % 2, k * 1.08 * px, 'down'));
  const a = t * 0.8 + 4.2;
  rvAt(g, cx + Math.cos(a) * 60 * k, feet - 18 * k + Math.sin(a) * 9 * k, 0.6 * k, c => mbDrawWhole(c, fly, 0, (f * 2 + 5) % 8));
}
function rvTower(g, t, f, w, feet, k, char, px, still, shore) {
  const tx = w * (shore ? 0.7 : 0.66);
  const s = (shore ? feet - 34 * k : feet - 6) / RV_TOWER;
  const foot = shore ? feet - 30 * k : feet; // 등대 밑동: 갯마을에서는 거북 등 위
  // 꺼진 등실에서 오르는 연기
  for (let i = 0; i < 4; i++) {
    const q = (t * 0.32 + i / 4) % 1;
    g.globalAlpha = 0.75 * Math.sin(q * Math.PI);
    g.fillStyle = '#17142c';
    g.beginPath();
    g.arc(tx + (Math.sin(i * 2 + q * 3) * 5 + q * 14) * k * 0.6, foot - 122 * s - q * 26 * k, (3.4 + q * 6) * k * 0.72 + 1.2, 0, TAU);
    g.fill();
    g.fillStyle = '#6a6688';
    g.beginPath();
    g.arc(tx + (Math.sin(i * 2 + q * 3) * 5 + q * 14) * k * 0.6, foot - 122 * s - q * 26 * k, (3.4 + q * 6) * k * 0.72, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
  for (const [x, flip, n] of [[-24, false, 0], [25, true, 3]]) rvAt(g, tx + x * k, foot + (shore ? 6 : 3) * k, (shore ? 0.6 : 0.86) * k, c => (shore ? sxPaint(c, 'crab', (f + n) % 8) : mbDrawWhole(c, 'gnawer', 1, (f + n) % 8)), flip);
  penGlow(g, w * 0.33, feet - 22 * k, 42 * k, '#ffcf7a', 0.22);
  rvAt(g, w * 0.33, feet + 4 * k, k, c => heroShot(c, char, f, k * px));
}
const RV_SCENE = Object.freeze({ win: rvWin, down: rvDown, tower: rvTower });

// canvas = 머리 칸을 덮는 캔버스, feet = 발 디딜 높이(px, 제목 바로 위), hidden() = 스크롤로 안 보이는 동안 true
// turtle = 갯마을 판의 돌거북 "단계:장비,장비"(result.js). v0.37까지의 옛 기록에는 없다
export function rvMount(canvas, { char = 'pio', kind = 'win', night = 'orchard', turtle = '', feet, reduced = false, hidden = () => false }) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w < 60 || h < 60 || !(feet > 40)) return null;
  const px = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * px);
  canvas.height = Math.round(h * px);
  const k = clamp((feet - RV_SKY) / RV_TALL, 0.6, 1.7);
  const shore = night === 'shore';
  const [level, parts = ''] = turtle.split(':');
  const stage = rvStage(w, h, px, feet, k, kind, shore, shore ? { stage: clamp(Number(level) || 0, 0, 3), parts: parts.split(',').filter(Boolean) } : null);
  const g = canvas.getContext('2d');
  const paint = t => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.drawImage(stage, 0, 0);
    g.setTransform(px, 0, 0, px, 0, 0);
    RV_SCENE[kind](g, t, Math.floor(t * 9) % 8, w, feet, k, char, px, reduced, shore);
  };
  paint(0.2);
  if (reduced) return null;
  let raf = 0;
  let start = 0;
  let last = 0;
  const step = now => {
    if (!canvas.isConnected) return;
    raf = requestAnimationFrame(step);
    if (!start) start = now;
    if (now - last < 30 || hidden()) return;
    last = now;
    paint((now - start) / 1000);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}
