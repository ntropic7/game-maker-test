// 조종하는 세 사람의 무대: 따로 한 장에 그린 뒤 빛을 얹어 옮기는 일, 걸음 · 숨, 외형 열쇠. 그림은 heroPio · heroDaol · heroDodam
// 좌표: 발밑 가운데가 원점, 키 120. 부르는 쪽은 키 60을 기대하므로 chStage가 반으로 줄여 놓는다. 오른쪽을 본다. f 0~7은 한 걸음(멈춰 있으면 한 숨)
import { TAU, clamp } from '../core/math.js';
import { penOutline } from './pen.js';

export const CH_FRAMES = 8;
export const CH_SIZE = 0.486; // 키 120 → 60. 판에서의 키는 전 그림과 같다(더 크면 맞는 자리와 어긋난다)
export const CH_WAIST = 5; // 다리가 보이게 윗몸을 들어 올린 높이

// ───────────── 무대: 따로 한 장에 그린 뒤 빛을 얹어 옮긴다 ─────────────
// 빛은 인물 안에만 스민다(배경에 바로 그리는 화면에서도 둘레가 물들지 않는다)
export const CH_BOX = Object.freeze({ x: -112, y: -150, w: 242, h: 172 });
export function chSheet(canvas, w, h) {
  const c = canvas || document.createElement('canvas');
  if (c.width < w || c.height < h) {
    c.width = Math.max(c.width, w);
    c.height = Math.max(c.height, h);
  }
  const g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.clearRect(0, 0, w, h);
  return [c, g];
}
// 등불(오른쪽 위)은 따뜻하게, 반대쪽 발치는 밤빛으로. rim = 등불을 받는 가장자리의 가는 빛 테
export const CH_LIGHT = Object.freeze({
  id: 'lamp',
  wash: [{ x: -66, y: 14, r: 100, color: '#5a62c8', mode: 'multiply', alpha: 0.28 }, { x: 52, y: -80, r: 92, color: '#ffb648', mode: 'soft-light', alpha: 0.66 }],
  rim: { x: 50, y: -76, r: 80, color: '#ffcf82', dx: 1, dy: -0.3, alpha: 0.8 },
});
// 다올은 등불 대신 은바늘 · 빛실: 오른쪽 위에서 푸른 달빛이 스민다
export const CH_MOON = Object.freeze({
  id: 'moon',
  wash: [{ x: -66, y: 14, r: 100, color: '#5a50c0', mode: 'multiply', alpha: 0.24 }, { x: 44, y: -112, r: 100, color: '#c8f4ff', mode: 'soft-light', alpha: 0.6 }],
  rim: { x: 40, y: -96, r: 84, color: '#d2fbff', dx: 1, dy: -0.3, alpha: 0.7 },
});
// 한 장에 획이 수백 개라 토막 내어 구울 수 있게 한다: paint는 제너레이터이고 yield마다 쉬어 갈 수 있다.
// 그냥 부르면 끝까지 한 번에 돌고, heroSteps(() => 그리기, 밑종이)로 부르면 다음 토막을 그리는 next()를 돌려준다(sprites.js의 미리 굽기).
// 밑종이 = [null, null]. 굽는 쪽마다 제 것을 넘겨야 토막 사이에 다른 그림과 섞이지 않는다
let chSlow = null;
const chNowSheets = [null, null];
export function heroSteps(draw, sheets) {
  chSlow = sheets;
  try { return draw() || null; } finally { chSlow = null; }
}
export function chStage(g, paint, light = CH_LIGHT, box = CH_BOX) {
  const bake = chBake(g, paint, light, box, chSlow || chNowSheets);
  if (chSlow) return bake;
  while (!bake.next().done);
  return null;
}
function* chRun(steps, wrap) {
  let done = false;
  while (!done) {
    wrap(() => { done = steps.next().done; });
    if (!done) yield;
  }
}
function* chBake(g, paint, light, box, sheets) {
  g.save();
  g.scale(CH_SIZE, CH_SIZE);
  const m = g.getTransform();
  const px = Math.hypot(m.a, m.b) || 1;
  const line = clamp(4.3 - px * 0.5, 2.3, 4); // 크게 그리는 화면에서는 먹선을 조금 가늘게
  const xs = [];
  const ys = [];
  for (const [x, y] of [[box.x, box.y], [box.x + box.w, box.y], [box.x, box.y + box.h], [box.x + box.w, box.y + box.h]]) {
    xs.push(m.a * x + m.c * y + m.e);
    ys.push(m.b * x + m.d * y + m.f);
  }
  const ox = Math.max(0, Math.floor(Math.min(...xs)));
  const oy = Math.max(0, Math.floor(Math.min(...ys)));
  const w = Math.min(g.canvas.width, Math.ceil(Math.max(...xs))) - ox;
  const h = Math.min(g.canvas.height, Math.ceil(Math.max(...ys))) - oy;
  if (w > 0 && h > 0) {
    const [layer, c] = chSheet(sheets[0], w, h);
    sheets[0] = layer;
    const place = q => q.setTransform(m.a, m.b, m.c, m.d, m.e - ox, m.f - oy);
    place(c);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    yield* chRun(paint(c), step => step());
    // 칠한 자리에만 빛 한 겹. cut이면 그만큼 민 자기 모양을 빼서 가장자리만 남긴다
    const pour = (L, mode, cut) => {
      const [tint, t] = chSheet(sheets[1], w, h);
      sheets[1] = tint;
      t.drawImage(layer, 0, 0, w, h, 0, 0, w, h);
      if (cut) {
        t.globalCompositeOperation = 'destination-out';
        t.drawImage(layer, 0, 0, w, h, -(m.a * L.dx + m.c * L.dy), -(m.b * L.dx + m.d * L.dy), w, h);
      }
      t.globalCompositeOperation = 'source-in';
      place(t);
      const grad = t.createRadialGradient(L.x, L.y, 0, L.x, L.y, L.r);
      grad.addColorStop(0, L.color);
      grad.addColorStop(cut ? 0.5 : 0, L.color);
      grad.addColorStop(1, `${L.color.slice(0, 7)}00`);
      t.fillStyle = grad;
      t.fillRect(box.x - 40, box.y - 40, box.w + 80, box.h + 80);
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = mode;
      c.globalAlpha = L.alpha;
      c.drawImage(tint, 0, 0, w, h, 0, 0, w, h);
      c.restore();
    };
    for (const L of light.wash) { yield; pour(L, L.mode, false); }
    if (light.rim) { yield; pour(light.rim, 'source-atop', true); }
    yield;
    c.globalCompositeOperation = 'destination-over';
    yield* chRun(paint(c), step => penOutline(c, step, line, null));
    c.globalCompositeOperation = 'source-over';
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(layer, 0, 0, w, h, ox, oy, w, h);
  }
  g.restore();
}

// ───────────── 몸짓 ─────────────
export function chStride(f, moving, step, lift, hop) {
  const ph = (f / CH_FRAMES) * TAU;
  const run = moving ? 1 : 0;
  return {
    ph, run,
    bob: moving ? Math.abs(Math.sin(ph)) * hop : 0.6 + Math.sin(ph) * 1.1,
    flap: moving ? Math.sin(ph * 2) * 5 : Math.sin(ph) * 2.2,
    late: moving ? Math.sin(ph * 2 - 1.1) * 5 : Math.sin(ph - 0.9) * 2.2, // 끝자락은 한 박자 늦다
    foot(o) { return moving ? { dx: Math.cos(ph + o) * step, up: Math.max(0, Math.sin(ph + o)) * lift, turn: Math.sin(ph + o) > 0 ? 0.5 * Math.sin(ph + o) : -0.14 * Math.cos(ph + o) } : { dx: 0, up: 0, turn: 0 }; },
  };
}
// 두 마디 다리: 엉덩이와 발목 사이에서 무릎이 앞(오른쪽)으로 꺾인다
export function chKnee(hx, hy, ax, ay, len) {
  const dx = ax - hx;
  const dy = ay - hy;
  const d = Math.min(len * 2 - 0.1, Math.hypot(dx, dy) || 1);
  const out = Math.sqrt(Math.max(0, len * len - (d / 2) * (d / 2)));
  return [hx + dx / 2 + (dy / d) * out, hy + dy / 2 - (dx / d) * out];
}

// ── 외형 열쇠(signatureFx.lookKey): 'S{빛탄 단계}{e=진화}M{별똥별 단계}{e}C(은하수)H(달무리)' · 도담 'A'(불꽃 요새 갑옷) · 'E{번호}'(마지막으로 진화시킨 속성) ──
// 진화한 속성은 쓰는 물건에 밴다: 피오는 등불, 다올은 바늘과 빛실, 도담은 망치와 화덕. 번호 = HERO_ELEMENTS의 차례 + 1
export const HERO_ELEMENTS = Object.freeze(['thunder', 'flame', 'frost', 'venom', 'gust', 'blast']);
const chGlowOf = (core, mid, edge, glow) => Object.freeze({ core, mid, edge, glow });
const CH_GLOWS = Object.freeze([
  null,
  chGlowOf('#fffff0', '#ffec5c', '#c8901c', '#ffe95c'),
  chGlowOf('#fff2c0', '#ff9a34', '#d8401a', '#ff7a2c'),
  chGlowOf('#ffffff', '#9fe8ff', '#3a8fd8', '#8fe3ff'),
  chGlowOf('#fbffdc', '#a6e84f', '#4a8a1c', '#a6e84f'),
  chGlowOf('#ffffff', '#b4fbe4', '#3f9f8c', '#a8ffe6'),
  chGlowOf('#fff4fc', '#ff9de0', '#b83a8c', '#ff9de0'),
]);
// 몸에 드는 빛도 그 색으로
const chLit = new Map();
export function chLight(base, el) {
  if (!el) return base;
  const key = `${base.id}${el.glow}`;
  if (!chLit.has(key)) chLit.set(key, { id: key, wash: base.wash.map(L => (L.mode === 'soft-light' ? { ...L, color: el.glow } : L)), rim: { ...base.rim, color: el.core === '#ffffff' ? el.mid : el.core, alpha: 0.9 } });
  return chLit.get(key);
}
export const CH_STAFF = [1, 1.1, 1.2, 1.3, 1.42];
export function chLook(look) {
  const out = { staff: 1, staffEvo: false, star: 0, starEvo: false, cape: false, halo: false, el: null };
  if (!look) return out;
  const sm = /S(\d)(e?)/.exec(look);
  if (sm) { out.staff = clamp(Number(sm[1]) || 1, 1, 5); out.staffEvo = sm[2] === 'e'; }
  const mm = /M(\d)(e?)/.exec(look);
  if (mm) { out.star = Number(mm[1]) || 0; out.starEvo = mm[2] === 'e'; }
  out.cape = look.includes('C');
  out.halo = look.includes('H');
  const em = /E(\d)/.exec(look);
  if (em) out.el = CH_GLOWS[Number(em[1])] || null;
  return out;
}
