// v0.39 새 무기를 판 위에 놓는 그림(생김새 newArmsArt.js). 판(newArmsFx.js) · 카드 장면(newArmsScenes.js) · 아이콘(armoryIcon.js)이 함께 부른다.
// 여기 함수는 상태를 모른다: 자리 · 크기 · 진행도만 받는다. u = 그림 단위 100이 되는 크기, look = 대장간 모습 0~2.
import { TAU, clamp, easeOutBack, easeOutCubic, lerp } from '../core/math.js';
import { arPut } from './armoryArt.js';
import { avPlunge } from './armoryVfx.js';
import { NV_FOOT, nvString } from './newArmsArt.js';

// 발밑(x, y)에 세운다. 눌리고 늘어나도 발은 땅에 붙는다
export function nvStand(g, id, x, y, u, color, look, sx = 1, sy = 1, tilt = 0) {
  g.save();
  g.translate(x, y);
  if (tilt) g.rotate(tilt);
  arPut(g, id, 0, -(NV_FOOT[id] / 100) * u * sy, u, 0, color, look, sx, sy);
  g.restore();
}
// 접힌 채 날아오는 꾸러미가 땅에 닿아 펼쳐지는 정도: 0 접힘 → 1 다 섰다(살짝 넘쳤다 돌아온다)
export const nvPop = k => (k <= 0 ? 0 : k >= 1 ? 1 : easeOutBack(k));

// ───────── 도담의 설치물 ───────── kick = 막 쏜 뒤 1 → 0
// 투석기: 팔이 뒤로 누웠다가 넘어간다. load = 바위가 담긴 정도
export function nvCatapult(g, x, y, u, a, kick, load, color, look, pop = 1) {
  const face = Math.cos(a) < 0 ? -1 : 1;
  nvStand(g, 'catabase', x, y, u, color, look, face * (1 + 0.05 * kick), pop * (1 - 0.06 * kick));
  const px = x + face * 0.08 * u;
  const py = y - 1.42 * u * pop;
  const turn = lerp(2.72, 5.16, kick > 0.72 ? 1 : easeOutCubic(kick / 0.72)); // 넘어간 팔은 잠깐 머물다 돌아온다
  const arm = face > 0 ? turn : Math.PI - turn;
  const cos = Math.cos(arm);
  const sin = Math.sin(arm);
  arPut(g, 'cataarm', px + cos * 0.56 * u, py + sin * 0.56 * u * pop, u, arm, color, look, 1, face);
  if (load > 0.35) arPut(g, 'boulder', px + cos * 1.62 * u + sin * face * 0.16 * u, py + sin * 1.62 * u - Math.abs(cos) * 0.2 * u, u * 0.3 * clamp((load - 0.35) / 0.3, 0, 1), 0, color, look);
}
// 풍차: 날개가 돈다
export function nvMill(g, x, y, u, turn, color, look, pop = 1, sail = 0.74) {
  nvStand(g, 'millbase', x, y, u, color, look, 1, pop);
  arPut(g, 'millsail', x, y - 1.84 * u * pop, u * sail * pop, turn, color, look);
}
// 쇠뇌: 시위를 당겼다가 쏜다. load = 당긴 정도 0~1
export function nvCrossbow(g, x, y, u, a, kick, load, color, look, pop = 1) {
  nvStand(g, 'bowbase', x, y, u, color, look, 1, pop);
  const back = kick * u * 0.18;
  const bx = x - Math.cos(a) * back;
  const by = y - 0.84 * u * pop - Math.sin(a) * back;
  const s = u * 0.84 * pop;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const at = (lx, ly) => [bx + (cos * lx - sin * ly) * (s / 100), by + (sin * lx + cos * ly) * (s / 100)];
  arPut(g, 'crossbow', bx, by, s, a, color, look);
  const draw = -34 - 62 * load;
  const [x0, y0] = at(-34, -142);
  const [x1, y1] = at(-34, 142);
  const [mx, my] = at(draw, 0);
  nvString(g, x0, y0, x1, y1, mx, my, color, Math.max(1, s * 0.03));
  if (load > 0.2) { const [ox, oy] = at(draw + 104, 0); arPut(g, 'bolt', ox, oy, s * 0.72, a, color, look); }
}
// 벼락탑 · 탐조등: 세로로 선 것
export const nvPost = (g, x, y, u, color, look, pop = 1) => nvStand(g, 'coilpost', x, y, u, color, look, 1, pop);
export const nvBeacon = (g, x, y, u, color, look, pop = 1) => nvStand(g, 'beacon', x, y, u, color, look, 1, pop);
// 목책 말뚝: a = 막아선 쪽. 그쪽으로 기운다. jab = 막 찌른 뒤 1 → 0
export function nvStake(g, x, y, u, a, color, look, pop = 1, jab = 0) {
  const cos = Math.cos(a);
  nvStand(g, 'stake', x + cos * jab * 7, y + Math.sin(a) * jab * 7, u, color, look, 1, pop * (1 + 0.08 * jab), cos * 0.52);
}
// 화염통: 통은 서 있고 입만 돈다
export function nvDrum(g, x, y, u, a, hot, t, color, look, pop = 1) {
  const shake = hot * Math.sin(t * 46) * 0.012;
  nvStand(g, 'drum', x, y, u, color, look, 1 + shake, pop * (1 - shake));
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  arPut(g, 'nozzle', x + cos * u * 0.54, y - 1.24 * u * pop + sin * u * 0.4, u * 0.72 * pop, a, color, look, 1, cos < 0 ? -1 : 1);
}
// 화염통의 입 끝
export const nvMuzzle = (x, y, u, a) => ({ x: x + Math.cos(a) * u * 1.24, y: y - 1.24 * u + Math.sin(a) * u * 1.08 });

// ───────── 다올의 가위 ───────── (x, y) = 축, open = 벌어진 각
export function nvShears(g, x, y, u, a, open, color, look) {
  arPut(g, 'shear', x, y, u, a + open, color, look, 1, -1);
  arPut(g, 'shear', x, y, u, a - open, color, look);
}
// 말뚝과 말뚝을 잇는 새끼줄
export function nvRope(g, x0, y0, x1, y1, w) {
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2 + w * 1.6;
  g.lineCap = 'round';
  for (const [k, tone] of [[2.1, '#2a1a14'], [1, '#e8cf98']]) {
    g.strokeStyle = tone;
    g.lineWidth = w * k;
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(mx, my, x1, y1);
    g.stroke();
  }
}
// 단죄: 하늘의 큰 가위. len = 날 길이, slim = 날의 너비(판 위에서는 좁게: 넓은 날이 화면을 통째로 가렸다)
export function nvJudge(g, x, y, len, a, open, color, look, alpha = 1, slim = 1) {
  if (alpha <= 0.02) return;
  const u = (len / 574) * 100;
  const off = (268 / 100) * u;
  const base = g.globalAlpha;
  g.globalAlpha = base * alpha;
  for (const s of [1, -1]) { const to = a + open * s; arPut(g, 'judge', x + Math.cos(to) * off, y + Math.sin(to) * off, u, to, color, look, 1, -s * slim); }
  g.globalAlpha = base;
}

// ───────── 진화한 설치물 ─────────
// 천궁: pull = 당긴 정도 0~1, 놓으면 시위가 앞으로 튕긴다(pull < 0)
export function nvSkybow(g, x, y, u, a, pull, color, look, alpha = 1, arrows = 1, fan = 0) {
  if (alpha <= 0.02) return;
  const base = g.globalAlpha;
  g.globalAlpha = base * alpha;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const s = u / 100;
  const at = (lx, ly) => [x + (cos * lx - sin * ly) * s, y + (sin * lx + cos * ly) * s];
  const mid = -46 - 104 * pull;
  const [x0, y0] = at(-50, -262);
  const [x1, y1] = at(-50, 262);
  const [mx, my] = at(mid, 0);
  arPut(g, 'skybow', x, y, u, a, color, look, 1, 1 - 0.07 * Math.max(0, pull));
  nvString(g, x0, y0, x1, y1, mx, my, color, Math.max(1.4, u * 0.03));
  if (pull > 0.02) for (let i = 0; i < arrows; i++) {
    const to = a + (i - (arrows - 1) / 2) * fan * 0.4;
    const far = ((mid + 168) / 100) * u;
    arPut(g, 'arrow', x + Math.cos(to) * far, y + Math.sin(to) * far, u * 1.3, to, color, look);
  }
  g.globalAlpha = base;
}
// 성벽 한 칸: a = 바깥쪽. 앞(아래)에 선 것일수록 크게 보인다
export function nvRampart(g, x, y, u, a, color, look, rise = 1, thrust = 0) {
  if (rise <= 0.02) return;
  nvStand(g, 'rampart', x + Math.cos(a) * thrust * 20, y + Math.sin(a) * thrust * 15, u, color, look, 1, rise * (1 + 0.14 * thrust), Math.cos(a) * 0.16);
}
// 용광로
export function nvFurnace(g, x, y, u, t, color, look, rise = 1) {
  const boil = Math.sin(t * 21) * 0.016;
  nvStand(g, 'furnace', x, y, u, color, look, 1 + boil, rise * (1 - boil));
}
// 뇌옥의 기둥: 하늘에서 떨어져 박힌다. fall = 1(하늘) → 0(땅)
export function nvBar(g, x, y, u, fall, color, look, alpha = 1) {
  if (alpha <= 0.02) return;
  const base = g.globalAlpha;
  const h = 360 * fall * fall;
  if (fall > 0.02) avPlunge(g, x, y - h - u * 1.4, u * 0.9, 170, color, alpha * 0.9);
  g.globalAlpha = base * alpha;
  nvStand(g, 'coilpost', x, y - h, u, color, look, 1, 1);
  g.globalAlpha = base;
}
export const nvRing = (n, off = 0) => Array.from({ length: n }, (_, i) => off + (i / n) * TAU);
