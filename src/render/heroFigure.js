// 조종하는 세 사람을 놓는다. 몸은 원화를 오려 관절을 넣고 구운 장이고(heroSheet.js), 여기서는 장을 고른 뒤 손에 든 물건 · 바뀐 모습 · 빛을 얹는다
// 좌표: 발밑 가운데가 원점, 키 60 남짓, 오른쪽을 본다. f 0~8이 한 걸음(멈춰 있으면 한 숨). 서서 f가 꼭 5면 눈을 감는다
import { TAU } from '../core/math.js';
import { penHaze, penShadow } from './pen.js';
import { CH_FRAMES, CH_STAFF, HERO_WALK, chLook, chTurn } from './heroLook.js';
import { hsDense, hsHas, hsPin, hsPut } from './heroSheet.js';

const HF_DENSE = 3.7; // 화면 점이 그림 단위보다 이만큼 촘촘하면 큰 장을 쓴다(시작 화면 · 카드 · 결과)
// 물건을 쥔 자리에서 빛나는 곳까지: 등불 불꽃 · 바늘 끝 · 망치 머리 · 휘두르는 망치 머리
const HF_FLAME = Object.freeze({ x: -3.4, y: -17.8 });
const HF_TIP = Object.freeze({ x: 4, y: -32.6 });
const HF_HAMMER = Object.freeze({ x: -6.1, y: -12.4 });
const HF_SWING = -32.6;
const HF_LIFT = 24; // 지팡이가 자라면 이만큼 비례해 들어 올린다(발치가 땅에 남게)
// 판에서 도담이 망치를 쥔 자리(발밑 기준, 월드 단위. rosterFx와 소개 그림이 이 점을 축으로 망치를 돌린다)
export const HERO_GRIP = Object.freeze({ x: 4, y: -24.8 });

const hfStep = f => chTurn(Math.floor(f + 1e-6), CH_FRAMES);
const hfPace = f => chTurn(Math.round((f * HERO_WALK) / CH_FRAMES), HERO_WALK);
const hfShut = f => Math.abs(f - 5) < 0.01;

const hfBreath = f => hfStep(f) >> 1; // 한 숨은 네 장
// 큰 장: 손에 든 것까지 한 장에 들어 있다. 큰 장을 못 받았으면 얼굴 그림도 판의 장으로 그린다
function hfLarge(g, who, f, pose) {
  if (pose === 'down') hsPut(g, who, 'big', `d${chTurn(Math.floor(f), 2)}`);
  else {
    hsPut(g, who, 'big', `i${pose === 'bust' ? 0 : hfBreath(f)}`);
    if (!pose && hfShut(f)) hsPut(g, who, 'big', 'b5'); // 눈가만 덮는다
  }
}
// 판의 몸 한 장 + 바뀐 자리(extra = 덧그림 이름들). 물건을 쥔 자리를 돌려준다
function hfBody(g, who, name, extra, shut) {
  hsPut(g, who, 'play', name);
  for (const over of extra) if (over) hsPut(g, who, 'play', `${name}+${over}`);
  if (shut) hsPut(g, who, 'play', 'b5');
  return hsPin(who, name);
}
// 쥔 자리로 옮겨 물건을 그린다
function hfHeld(g, pin, draw) {
  g.save();
  g.translate(pin[0], pin[1]);
  g.rotate(pin[2]);
  draw();
  g.restore();
}
const hfFrame = (f, moving) => (moving ? `w${hfPace(f)}` : `i${hfBreath(f)}`);

// ───────────── 피오 ─────────────
// 빛탄이 자라면 지팡이가 커지고 진화하면 금빛 날개가 돋는다. 별똥별은 머리의 별, 은하수는 밤하늘 망토, 보호막은 붉은 목도리
export function heroDrawPio(g, f, moving, pose, guard, look = '') {
  const down = pose === 'down';
  const L = chLook(look);
  if (pose !== 'bust') penShadow(g, down ? 18 : 15, down ? 5 : 4.4, 0.42);
  const lampAt = (pin, s, r, alpha) => hfHeld(g, pin, () => penHaze(g, HF_FLAME.x * s, HF_FLAME.y * s + (1 - s) * HF_LIFT, r, L.el ? L.el.glow : '#ffb03c', alpha));
  const extra = [L.cape && 'C', guard && 'G'];
  if (hsHas('pio', 'big') && (pose === 'bust' || (!moving && !guard && hsDense(g) > HF_DENSE))) {
    hfLarge(g, 'pio', f, pose);
    if (!pose) lampAt(hsPin('pio', `i${hfBreath(f)}`), 1, 20, 0.45);
    return;
  }
  if (down) {
    hsPut(g, 'pio', 'play', `d${chTurn(Math.floor(f), 2)}`);
    return;
  }
  const pin = hfBody(g, 'pio', hfFrame(f, moving), extra, !moving && hfShut(f));
  const s = CH_STAFF[L.staff - 1];
  hfHeld(g, pin, () => {
    g.save();
    g.translate(0, (1 - s) * HF_LIFT);
    g.scale(s, s);
    hsPut(g, 'pio', 'play', `staff${L.staffEvo ? 'e' : ''}${L.elAt}`);
    g.restore();
    hsPut(g, 'pio', 'play', 'hand');
  });
  lampAt(pin, s, L.el ? 25 : 20, L.staffEvo ? 0.75 : L.el ? 0.65 : 0.45);
  if (L.star > 0) {
    const k = L.starEvo ? 1.3 : 0.86 + L.star * 0.07;
    penHaze(g, pin[3], pin[4], 12 * k, '#ffd75a', L.starEvo ? 0.7 : 0.4);
    g.save();
    g.translate(pin[3], pin[4]);
    g.rotate(-0.12);
    g.scale(k, k);
    hsPut(g, 'pio', 'play', L.starEvo ? 'stare' : 'star');
    g.restore();
  }
}

// ───────────── 다올 ─────────────
// 빛실은 몸을 두르므로 뒤쪽 반은 몸보다 먼저, 앞쪽 반은 나중에 긋는다
function hfThread(g, el, bob, front) {
  g.save();
  g.translate(-1, -17.6 - bob);
  g.rotate(0.25);
  g.lineCap = 'round';
  const arc = () => { g.beginPath(); g.ellipse(0, 0, 17.4, 3.6, 0, front ? 0 : Math.PI, front ? Math.PI : TAU); g.stroke(); };
  for (const [color, w] of el ? [[`${el.glow}66`, 4.4], [el.mid, 2], [el.core, 1]] : [['rgba(96,240,210,0.4)', 4], ['#6ff0d4', 1.8], ['#f4fffb', 0.9]]) {
    g.strokeStyle = color;
    g.lineWidth = w;
    arc();
  }
  g.restore();
}
// 달무리는 머리 뒤에 뜨고, 진화한 속성은 바늘과 빛실에 든다
export function heroDrawDaol(g, f, moving, pose, guard, look = '') {
  const down = pose === 'down';
  const L = chLook(look);
  if (pose !== 'bust') penShadow(g, down ? 22 : 14, down ? 5 : 4.2, 0.42);
  const tipAt = (pin, r, alpha) => hfHeld(g, pin, () => penHaze(g, HF_TIP.x, HF_TIP.y, r, L.el ? L.el.glow : '#bfe8ff', alpha));
  if (hsHas('daol', 'big') && (pose === 'bust' || (!moving && !guard && !L.halo && hsDense(g) > HF_DENSE))) {
    hfLarge(g, 'daol', f, pose);
    if (!pose) tipAt(hsPin('daol', `i${hfBreath(f)}`), 10, 0.6);
    return;
  }
  if (down) {
    hsPut(g, 'daol', 'play', `d${chTurn(Math.floor(f), 2)}`);
    return;
  }
  const name = hfFrame(f, moving);
  const pin = hsPin('daol', name);
  const bob = moving ? Math.abs(Math.sin((f / CH_FRAMES) * TAU)) * 1.35 : 0;
  if (L.halo) {
    penHaze(g, pin[3], pin[4], 25, '#aebcff', 0.6);
    g.save();
    g.translate(pin[3], pin[4]);
    hsPut(g, 'daol', 'play', 'halo');
    g.restore();
  }
  hfThread(g, L.el, bob, false);
  hfBody(g, 'daol', name, [guard && 'G'], !moving && hfShut(f));
  hfThread(g, L.el, bob, true);
  hfHeld(g, pin, () => { hsPut(g, 'daol', 'play', `staff${L.elAt}`); hsPut(g, 'daol', 'play', 'hand'); });
  tipAt(pin, L.el ? 14 : 10, L.el ? 0.9 : 0.7);
}

// ───────────── 도담 ─────────────
// swinging = 두 손을 배 앞에 모은 몸. 망치와 쥔 손은 rosterFx가 HERO_GRIP에서 돌려 그린다(heroDrawHammer)
export function heroDrawDodam(g, f, moving, pose, swinging, look = '') {
  const down = pose === 'crouch' || pose === 'down';
  const L = chLook(look);
  if (pose !== 'bust') penShadow(g, down ? 18 : 16, down ? 5.2 : 4.8, 0.44);
  const embers = (pin, alpha) => hfHeld(g, pin, () => penHaze(g, HF_HAMMER.x, HF_HAMMER.y, 13, L.el ? L.el.glow : '#ff8a2e', alpha));
  if (hsHas('dodam', 'big') && (pose === 'bust' || (!moving && !swinging && !L.armor && hsDense(g) > HF_DENSE))) {
    hfLarge(g, 'dodam', f, down ? 'down' : pose);
    if (!pose) embers(hsPin('dodam', `i${hfBreath(f)}`), 0.25);
    return;
  }
  if (down) {
    hsPut(g, 'dodam', 'play', `d${chTurn(Math.floor(f), 2)}`);
    return;
  }
  const name = swinging ? (moving ? `s${hfPace(f) >> 1}` : 't0') : hfFrame(f, moving);
  const pin = hfBody(g, 'dodam', name, [L.armor && 'A'], !moving && !swinging && hfShut(f));
  if (swinging) return;
  hfHeld(g, pin, () => { hsPut(g, 'dodam', 'play', `staff${L.elAt}`); hsPut(g, 'dodam', 'play', 'hand'); });
  embers(pin, L.el ? 0.6 : 0.25);
}
// 휘두르는 망치: 자루를 쥔 두 손까지 한 그림(어느 각도로 돌려도 손이 자루에 붙어 있다). 원점 = 두 손 사이
export function heroDrawHammer(g, look = '') {
  const L = chLook(look);
  hsPut(g, 'dodam', 'play', `swing${L.elAt}`);
  penHaze(g, 0, HF_SWING, 15, L.el ? L.el.glow : '#ff8a2e', L.el ? 0.6 : 0.35);
}
// 손 없이 망치만(마을 대장간의 간판). 원점 = 망치 머리
export function heroDrawSign(g, s) {
  g.save();
  g.scale(s, s);
  g.rotate(0.436); // 구운 망치는 왼쪽으로 25도 기울어 있다
  g.translate(-HF_HAMMER.x, -HF_HAMMER.y);
  hsPut(g, 'dodam', 'play', 'staff0');
  g.restore();
}
