// v0.31 진화할 때마다 자라는 빛 날개. 오너 테스트 #10 "외형도 같이 바뀔 포인트가 있으면 좋겠다. 아니면 진화를 하면 바뀌게 해야 하나"
// 1번 = 작은 날개 · 2번 = 큰 날개 · 3번 = 두 쌍 · 4번부터 머리 위 고리. 색은 진화할 때 쓴 속성이다(위 날개 = 마지막 진화, 아래 날개 = 그 앞, 고리 = 그 앞의 앞).
// 주인공 몸 뒤에 그린다. 떼 속에서 내 자리를 찾기도 쉬워진다. 판 상태(state.draft.fusions)를 읽기만 한다.
import { KIT_ELEMENT_BY_ID, isAwake } from '../core/kit.js';
import { clamp } from '../core/math.js';
import { liBody, liPut, liRgba } from './lightArt.js';
import { lyHalo } from './toolLight.js';
import { vxPalette } from './vfxArt.js';

const HW_SIZE = [0, 0.66, 0.88, 0.98, 1.1, 1.2]; // 진화한 수마다 위 날개 크기
const HW_LOW = [0, 0, 0, 0.62, 0.74, 0.84]; // 아래 날개
const HW_POP = 0.55; // 새로 돋는 시간
const HW_GOLD = '#ffcb45'; // v0.36 각성한 무기의 날개
// 깃 다섯 장짜리 왼쪽 날개. 뿌리 = 그림 가운데의 오른쪽 아래(HW_ROOT)
const HW_W = 78;
const HW_H = 96;
const HW_ROOT = { x: 30, y: 16 };
const HW_FEATHERS = [[-58, -40, -16, -44, 11.5], [-64, -21, -26, -29, 11], [-58, -3, -28, -11, 10], [-46, 12, -24, 4, 9], [-31, 23, -16, 15, 7.6]]; // 끝 x, y · 휘는 점 x, y · 굵기
const hwBody = color => {
  const P = vxPalette(color);
  return liBody(`hw|${P[2]}`, HW_W, HW_H, 2, P, c => {
    c.translate(HW_ROOT.x, HW_ROOT.y);
    const feather = ([x, y, bx, by, w]) => {
      const a = Math.atan2(y - by, x - bx) + Math.PI / 2;
      const nx = Math.cos(a) * w;
      const ny = Math.sin(a) * w;
      c.beginPath();
      c.moveTo(2, -4);
      c.quadraticCurveTo(bx + nx * 0.9, by + ny * 0.9, x, y);
      c.quadraticCurveTo(bx - nx * 0.9, by - ny * 0.9, 2, 5);
      c.closePath();
    };
    for (const row of HW_FEATHERS) {
      feather(row);
      c.fill();
    }
  }, { rim: 4.8, glow: 6 });
};
function hwPair(g, color, x, y, s, open, tilt, alpha) {
  if (s <= 0.02 || alpha <= 0.02) return;
  const body = hwBody(color);
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  for (const side of [1, -1]) {
    g.save();
    g.translate(x + side * -1.5, y);
    g.scale(side * s * open, s);
    g.rotate(tilt);
    g.translate(-HW_ROOT.x, -HW_ROOT.y);
    liPut(g, body, 0, 0, HW_W, HW_H);
    g.restore();
  }
  g.globalAlpha = was;
}
function hwRing(g, color, x, y, r, t, alpha) {
  const P = vxPalette(color);
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y + Math.sin(t * 2.2) * 0.8);
  g.scale(1, 0.34);
  for (const [w, c] of [[6, liRgba(P[2], 0.4)], [3.2, P[3]], [1.4, '#ffffff']]) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();
}

// tints = 진화한 무기의 빛(차례대로, 각성한 것은 금빛), at = 마지막 날개가 돋기 시작한 뒤 흐른 시간, rise = 각성한 수. 원점 = 발밑 가운데
export function hwDraw(g, tints, t, { moving = false, at = 9, alpha = 1, rise = 0 } = {}) {
  const n = Math.min(5, tints.length);
  if (!n) return;
  const k = clamp(at / HW_POP, 0, 1);
  const pop = k >= 1 ? 1 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; // 조금 넘쳤다가 제 크기로
  const grow = (list, i) => (list[i - 1] || 0) + (list[i] - (list[i - 1] || 0)) * pop;
  const color = i => tints[i] || 'light';
  const big = 0.8 * (1 + 0.1 * Math.min(3, rise)); // 각성할 때마다 한 뼘 더 펼친다
  const beat = moving ? Math.sin(t * 9) : Math.sin(t * 2.6);
  const open = 0.94 + 0.08 * beat;
  lyHalo(g, 0, -34, 50 * big * grow(HW_SIZE, n), vxPalette(color(n - 1))[2], 0.3 * alpha);
  if (n >= 3) hwPair(g, color(n - 2), 0, -26, grow(HW_LOW, n) * big, open, -0.62 - 0.05 * beat, 0.8 * alpha);
  hwPair(g, color(n - 1), 0, -33, grow(HW_SIZE, n) * big, open, 0.06 + 0.07 * beat, 0.9 * alpha);
  if (n >= 4) hwRing(g, color(n - 3), 0, -69, 10.5 * (n === 4 ? pop : 1), t, 0.95 * alpha);
}
// 판에서 부르는 틀: 진화한 수가 늘면 새 날개가 돋는다
export function createHeroWings(ctx) {
  let seen = 0;
  let rise = 0;
  let born = -9;
  let tints = [];
  return {
    reset() {
      seen = 0;
      rise = 0;
      born = -9;
      tints = [];
    },
    // delay = 진화 연출에서 새 모습이 튀어나오는 때까지 기다린다
    draw(state, clock, moving, alpha, delay = 0.84) {
      const list = state.draft && state.draft.fusions;
      if (!list || !list.length) return;
      const awake = list.filter(item => isAwake(state, item.weapon)).length;
      if (list.length !== seen || awake !== rise) {
        born = list.length === seen ? clock : seen || list.length === 1 ? clock + delay : clock - 9; // 각성은 그 자리에서 금빛으로 다시 돋는다
        seen = list.length;
        rise = awake;
        tints = list.map(({ weapon, el }) => (isAwake(state, weapon) ? HW_GOLD : KIT_ELEMENT_BY_ID[el].color));
      }
      if (clock < born) hwDraw(ctx, tints.slice(0, -1), clock, { moving, alpha, rise });
      else hwDraw(ctx, tints, clock, { moving, at: clock - born, alpha, rise });
    },
  };
}
