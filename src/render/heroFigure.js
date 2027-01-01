// 조종하는 세 사람을 놓는다. 몸은 원화를 오려 관절을 넣고 구운 장이고(heroSheet.js), 여기서는 장을 고른 뒤 손에 든 물건 · 바뀐 모습 · 빛을 얹는다
// 좌표: 발밑 가운데가 원점, 키 60 남짓, 오른쪽을 본다. f 0~8이 한 걸음(멈춰 있으면 한 숨). 서서 f가 꼭 5면 눈을 감는다
import { TAU } from '../core/math.js';
import { penHaze, penShadow } from './pen.js';
import { CH_FRAMES, CH_STAFF, HERO_WALK, chLook, chTurn } from './heroLook.js';
import { hsDense, hsHas, hsPin, hsPut, hsStamp } from './heroSheet.js';

const HF_DENSE = 3.7; // 화면 점이 그림 단위보다 이만큼 촘촘하면 큰 장을 쓴다(시작 화면 · 카드 · 결과)
// 물건을 쥔 자리에서 빛나는 곳까지: 등불 불꽃 · 바늘 끝 · 망치 머리 · 휘두르는 망치 머리
export const HF_FLAME = Object.freeze({ x: -3.4, y: -17.8 });
export const HF_TIP = Object.freeze({ x: 4, y: -32.6 });
export const HF_HAMMER = Object.freeze({ x: -6.1, y: -12.4 });
const HF_SWING = -32.6;
export const HF_LIFT = 24; // 지팡이가 자라면 이만큼 비례해 들어 올린다(발치가 땅에 남게)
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
// ── 장비(v0.31): 고르면 바로 몸에 걸친다. 장화 · 패딩은 옷 색(덧그림 B · V), 나머지는 따로 구운 물건을 자리표(pin)의 뒤쪽 일곱 수에 단다 ──
// 톱니바퀴는 무기를 빠르게 하는 물건이라 무기 뒤에 붙어 돈다(등불 · 바늘 막이 · 망치 머리 둘레로 이가 나온다). [쥔 손이 원점인 자리 x, y, 배율]
const HF_COG = Object.freeze({ pio: Object.freeze([-3.2, -16.4, 1.7]), daol: Object.freeze([1.2, -10, 1.25]), dodam: Object.freeze([-6.1, -12.4, 1.5]) });
const hfSway = f => Math.sin((f / CH_FRAMES) * TAU);
function hfHang(g, who, name, x, y, turn, k = 1) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(k, k);
  hsStamp(g, who, 'play', name);
  g.restore();
}
export function hfWorn(g, who, gear, pin, f, moving) {
  const swing = hfSway(f) * (moving ? 0.24 : 0.05);
  if (gear.bell) hfHang(g, who, 'magnet', pin[8], pin[9], -0.18 + swing * 0.6);
  if (gear.bottle) hfHang(g, who, 'sand', pin[10], pin[11], swing);
  if (gear.bigEmber) hfHang(g, who, 'lens', pin[5], pin[6], pin[7]);
}
// 이가 여덟이라 한 바퀴에 45도씩 돌면 걸음이 되풀이될 때 이어진다
export const hfCog = (g, who, gear, f, moving) => { if (gear.oil) hfHang(g, who, 'cog', HF_COG[who][0], HF_COG[who][1], (f / CH_FRAMES) * (TAU / 8) * (moving ? 2 : 1), HF_COG[who][2]); };
// 숫돌로 간 무기: 끝에서 별 모양 빛이 반짝인다
export function hfGlint(g, gear, x, y, f) {
  if (!gear.flint) return;
  const r = 3 + 4.6 * Math.max(0, Math.sin((f / CH_FRAMES) * TAU + 0.6));
  penHaze(g, x, y, r * 1.7, '#ffffff', 0.7);
  g.fillStyle = '#ffffff';
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const d = i % 2 ? r * 0.2 : r;
    g.lineTo(x + Math.cos(i * TAU / 8) * d, y + Math.sin(i * TAU / 8) * d);
  }
  g.closePath();
  g.fill();
}
const hfFrame = (f, moving, pose) => (pose === 'cheer' ? `h${hfBreath(f)}` : moving ? `w${hfPace(f)}` : `i${hfBreath(f)}`); // h = 무기를 번쩍 들고 좋아하는 네 장(깬 순간)

// ───────────── 피오 ─────────────
// 빛탄이 자라면 지팡이가 커지고 진화하면 금빛 날개가 돋는다. 별똥별은 머리의 별, 은하수는 밤하늘 망토, 보호막은 붉은 목도리
export function heroDrawPio(g, f, moving, pose, guard, look = '') {
  const down = pose === 'down';
  const L = chLook(look);
  if (pose !== 'bust') penShadow(g, down ? 18 : 15, down ? 5 : 4.4, 0.42);
  const lampAt = (pin, s, r, alpha) => hfHeld(g, pin, () => penHaze(g, HF_FLAME.x * s, HF_FLAME.y * s + (1 - s) * HF_LIFT, r, L.el ? L.el.glow : '#ffb03c', alpha));
  const extra = [L.cape ? 'C' : L.gear.coat && 'V', L.gear.boots && 'B', guard && 'G'];
  if (pose !== 'cheer' && hsHas('pio', 'big') && (pose === 'bust' || (!moving && !guard && hsDense(g) > HF_DENSE))) {
    hfLarge(g, 'pio', f, pose);
    if (!pose) lampAt(hsPin('pio', `i${hfBreath(f)}`), 1, 20, 0.45);
    return;
  }
  if (down) {
    hsPut(g, 'pio', 'play', `d${chTurn(Math.floor(f), 2)}`);
    return;
  }
  const pin = hfBody(g, 'pio', hfFrame(f, moving, pose), extra, !moving && !pose && hfShut(f));
  const s = CH_STAFF[L.staff - 1];
  hfWorn(g, 'pio', L.gear, pin, f, moving);
  hfHeld(g, pin, () => {
    g.save();
    g.translate(0, (1 - s) * HF_LIFT);
    g.scale(s, s);
    hfCog(g, 'pio', L.gear, f, moving);
    hsPut(g, 'pio', 'play', `staff${L.staffEvo ? 'e' : ''}${L.elAt}`);
    g.restore();
    hsPut(g, 'pio', 'play', 'hand');
  });
  lampAt(pin, s, L.el ? 25 : 20, L.staffEvo ? 0.75 : L.el ? 0.65 : 0.45);
  hfHeld(g, pin, () => hfGlint(g, L.gear, (HF_FLAME.x + 6) * s, (HF_FLAME.y - 7) * s + (1 - s) * HF_LIFT, f));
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
export function hfThread(g, el, bob, front) {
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
  if (pose !== 'cheer' && hsHas('daol', 'big') && (pose === 'bust' || (!moving && !guard && !L.halo && hsDense(g) > HF_DENSE))) {
    hfLarge(g, 'daol', f, pose);
    if (!pose) tipAt(hsPin('daol', `i${hfBreath(f)}`), 10, 0.6);
    return;
  }
  if (down) {
    hsPut(g, 'daol', 'play', `d${chTurn(Math.floor(f), 2)}`);
    return;
  }
  const name = hfFrame(f, moving, pose);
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
  hfBody(g, 'daol', name, [L.gear.coat && 'V', L.gear.boots && 'B', guard && 'G'], !moving && !pose && hfShut(f));
  hfThread(g, L.el, bob, true);
  hfWorn(g, 'daol', L.gear, pin, f, moving);
  hfHeld(g, pin, () => { hfCog(g, 'daol', L.gear, f, moving); hsPut(g, 'daol', 'play', `staff${L.elAt}`); hsPut(g, 'daol', 'play', 'hand'); });
  tipAt(pin, L.el ? 14 : 10, L.el ? 0.9 : 0.7);
  hfHeld(g, pin, () => hfGlint(g, L.gear, HF_TIP.x, HF_TIP.y + 3, f));
}

// ───────────── 도담 ─────────────
// swinging = 두 손을 배 앞에 모은 몸. 망치와 쥔 손은 rosterFx가 HERO_GRIP에서 돌려 그린다(heroDrawHammer)
export function heroDrawDodam(g, f, moving, pose, swinging, look = '') {
  const down = pose === 'crouch' || pose === 'down';
  const L = chLook(look);
  if (pose !== 'bust') penShadow(g, down ? 18 : 16, down ? 5.2 : 4.8, 0.44);
  const embers = (pin, alpha) => hfHeld(g, pin, () => penHaze(g, HF_HAMMER.x, HF_HAMMER.y, 13, L.el ? L.el.glow : '#ff8a2e', alpha));
  if (pose !== 'cheer' && hsHas('dodam', 'big') && (pose === 'bust' || (!moving && !swinging && !L.armor && hsDense(g) > HF_DENSE))) {
    hfLarge(g, 'dodam', f, down ? 'down' : pose);
    if (!pose) embers(hsPin('dodam', `i${hfBreath(f)}`), 0.25);
    return;
  }
  if (down) {
    hsPut(g, 'dodam', 'play', `d${chTurn(Math.floor(f), 2)}`);
    return;
  }
  const name = swinging ? (moving ? `s${hfPace(f) >> 1}` : 't0') : hfFrame(f, moving, pose);
  const pin = hfBody(g, 'dodam', name, [L.armor ? 'A' : L.gear.coat && 'V', L.gear.boots && 'B'], !moving && !swinging && !pose && hfShut(f));
  hfWorn(g, 'dodam', L.gear, pin, f, moving);
  if (swinging) return;
  hfHeld(g, pin, () => { hfCog(g, 'dodam', L.gear, f, moving); hsPut(g, 'dodam', 'play', `staff${L.elAt}`); hsPut(g, 'dodam', 'play', 'hand'); });
  embers(pin, L.el ? 0.6 : 0.25);
  hfHeld(g, pin, () => hfGlint(g, L.gear, HF_HAMMER.x + 6, HF_HAMMER.y - 6, f));
}
// 휘두르는 망치: 자루를 쥔 두 손까지 한 그림(어느 각도로 돌려도 손이 자루에 붙어 있다). 원점 = 두 손 사이
export function heroDrawHammer(g, look = '') {
  const L = chLook(look);
  if (L.gear.oil) hfHang(g, 'dodam', 'cog', 0, HF_SWING, 0, HF_COG.dodam[2]);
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
