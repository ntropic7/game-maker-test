// 조종하는 세 사람의 큰 그림(시작 화면 · 결과). 그리는 법은 heroPio · heroDaol · heroDodam에 있다
import { CH_BOX, CH_FRAMES, CH_SIZE, chSheet, heroSteps } from './heroStage.js';
import { heroDrawPio } from './heroPio.js';
import { heroDrawDaol } from './heroDaol.js';
import { heroDrawDodam } from './heroDodam.js';

// 여덟 장을 한 번씩만 구워 두고 사이를 섞는다.
// 크게 그리면 한 장에 획이 수백 개라, 매 장 새로 그리던 시작 화면이 가장 무거운 화면이 된다. f는 소수도 된다. px = 그림 단위 하나가 차지하는 화면 점 수
// 처음 한 장만 바로 굽고, 나머지는 부를 때마다 한 토막씩 구우며 그동안은 가까운 앞 장으로 버틴다
const CH_WHO = Object.freeze({ pio: heroDrawPio, daol: heroDrawDaol, dodam: heroDrawDodam });
const CH_SHOTS = 20;
const chShots = new Map();
const chShotSheets = [null, null];
let chWait = null; // 토막 내어 굽는 중인 한 장 { set, id, canvas, steps }
let chMix = null;
const chShotF = i => (i === 5 ? 5.02 : i); // 꼭 5번 장일 때만 눈을 감는다
function chShotNew(set, who, f, px, pose, slow) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(CH_BOX.w * CH_SIZE * px);
  canvas.height = Math.ceil(CH_BOX.h * CH_SIZE * px);
  const g = canvas.getContext('2d');
  g.setTransform(px, 0, 0, px, -CH_BOX.x * CH_SIZE * px, -CH_BOX.y * CH_SIZE * px);
  const draw = () => CH_WHO[who](g, f, false, pose, false, '');
  const id = `${set}|${f}`;
  if (slow) chWait = { set, id, canvas, steps: heroSteps(draw, chShotSheets) };
  else { draw(); chShotKeep(id, canvas); }
  return canvas;
}
function chShotKeep(id, canvas) {
  chShots.delete(id);
  if (chShots.size >= CH_SHOTS) chShots.delete(chShots.keys().next().value);
  chShots.set(id, canvas);
}
function chShotHad(id) {
  const had = chShots.get(id);
  if (had) chShotKeep(id, had); // 최근에 쓴 것이 남는다
  return had || null;
}
export function heroShot(g, who, f, px, pose = null) {
  const name = CH_WHO[who] ? who : 'pio';
  const q = Math.min(12, px);
  const set = `${name}|${q.toFixed(2)}|${pose || ''}`;
  if (chWait && chWait.set !== set) chWait = null;
  if (chWait && (!chWait.steps || chWait.steps.next().done)) { chShotKeep(chWait.id, chWait.canvas); chWait = null; }
  const i = Math.floor(f) % CH_FRAMES;
  let mix = f - Math.floor(f);
  const need = k => {
    const had = chShotHad(`${set}|${k}`);
    if (!had && !chWait) chShotNew(set, name, k, q, pose, true);
    return had;
  };
  let a = need(mix > 0.01 ? chShotF(i) : i);
  if (!a) {
    mix = 0;
    for (let k = 1; k < CH_FRAMES && !a; k++) a = chShotHad(`${set}|${chShotF((i + CH_FRAMES - k) % CH_FRAMES)}`);
    if (!a) { chWait = null; a = chShotNew(set, name, chShotF(i), q, pose, false); }
  }
  let shot = a;
  const b = mix > 0.01 ? need(chShotF((i + 1) % CH_FRAMES)) : null;
  if (b) {
    const [canvas, c] = chSheet(chMix, a.width, a.height);
    chMix = canvas;
    c.globalAlpha = 1 - mix;
    c.drawImage(a, 0, 0);
    c.globalCompositeOperation = 'lighter'; // 두 장의 몫을 더해 정확히 한 장이 되게(빛 번짐이 아니다)
    c.globalAlpha = mix;
    c.drawImage(b, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    shot = canvas;
  }
  g.drawImage(shot, 0, 0, a.width, a.height, CH_BOX.x * CH_SIZE, CH_BOX.y * CH_SIZE, a.width / q, a.height / q);
}
