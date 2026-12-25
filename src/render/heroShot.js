// 크게 그리는 사람(시작 화면 · 결과). 인물마다 한 바퀴의 장을 한 번씩만 합쳐 두고(몸 · 손에 든 것 · 빛 번짐), 매 프레임은 그것을 놓기만 한다.
// 조종하는 세 사람은 두 장 사이를 섞어 숨이 매끄럽다. px = 그림 단위 하나가 차지하는 화면 점 수
import { CH_FRAMES, chTurn } from './heroLook.js';
import { heroDrawDaol, heroDrawDodam, heroDrawPio } from './heroFigure.js';
import { penAir } from './pen.js';
import { hopPose } from './gait.js';

const CH_WHO = Object.freeze({ pio: heroDrawPio, daol: heroDrawDaol, dodam: heroDrawDodam });
const CH_SHOT_BOX = Object.freeze({ x: -54, y: -73, w: 118, h: 84 });
const CH_SHOTS = 36;
const chShots = new Map();
let chMix = null;
const CH_BREATH = CH_FRAMES / 2; // 한 숨은 네 장(두 걸음에 한 장)

function chShotOf(set, f, px, box, draw) {
  const id = `${set}|${f}`;
  let canvas = chShots.get(id);
  if (canvas) chShots.delete(id);
  else {
    canvas = document.createElement('canvas');
    canvas.width = Math.ceil(box.w * px);
    canvas.height = Math.ceil(box.h * px);
    const g = canvas.getContext('2d');
    g.setTransform(px, 0, 0, px, -box.x * px, -box.y * px);
    draw(g, f);
    if (chShots.size >= CH_SHOTS) chShots.delete(chShots.keys().next().value);
  }
  chShots.set(id, canvas); // 최근에 쓴 것이 남는다
  return canvas;
}
// f는 소수도 된다. air = 발밑 그림자 없이(뛰는 동안: 그림자는 shotHop이 땅에 따로 놓는다)
export function heroShot(g, who, f, px, pose = null, air = false) {
  const name = CH_WHO[who] ? who : 'pio';
  const q = Math.min(12, px);
  const set = `${name}|${q.toFixed(2)}|${pose || ''}${air ? 'a' : ''}`;
  const draw = (c, k) => { penAir(air); CH_WHO[name](c, k, false, pose, false, ''); penAir(false); };
  const box = CH_SHOT_BOX;
  const shut = Math.abs(f - 5) < 0.01; // 꼭 5일 때만 눈을 감는다
  const i = chTurn(Math.floor(f / 2), CH_BREATH);
  const mix = shut || pose ? 0 : f / 2 - Math.floor(f / 2);
  const a = chShotOf(set, shut ? 5 : pose ? chTurn(Math.floor(f), 2) : i * 2, q, box, draw);
  let shot = a;
  if (mix > 0.01) {
    const b = chShotOf(set, ((i + 1) % CH_BREATH) * 2, q, box, draw);
    chMix = chMix || document.createElement('canvas');
    if (chMix.width !== a.width || chMix.height !== a.height) { chMix.width = a.width; chMix.height = a.height; }
    const c = chMix.getContext('2d');
    c.globalCompositeOperation = 'copy';
    c.globalAlpha = 1 - mix;
    c.drawImage(a, 0, 0);
    c.globalCompositeOperation = 'lighter'; // 두 장의 몫을 더해 정확히 한 장이 되게(빛 번짐이 아니다)
    c.globalAlpha = mix;
    c.drawImage(b, 0, 0);
    shot = chMix;
  }
  g.drawImage(shot, box.x, box.y, a.width / q, a.height / q);
}
// 이웃 한 사람(figureArt.js). id = 누구 · 어떤 자세, frames = 한 바퀴의 장수
export function folkShot(g, id, frames, f, px, box, draw, air = false) {
  const q = Math.min(12, px);
  const shot = chShotOf(`${id}|${q.toFixed(2)}${air ? 'a' : ''}`, chTurn(Math.floor(f), frames), q, box, (c, i) => { penAir(air); draw(c, i); penAir(false); });
  g.drawImage(shot, box.x, box.y, shot.width / q, shot.height / q);
}
// 제자리 뛰기(k 0~1): 그림자는 땅에 남고 몸만 무릎을 굽혔다가 뜬다. 원점은 발밑, s = 그림 배율, draw(g)는 그림자 없는(air) 그림
export function shotHop(g, x, y, s, k, high, draw) {
  const h = hopPose(k, high);
  g.save();
  g.translate(x, y);
  g.fillStyle = 'rgba(5,7,20,0.36)';
  g.beginPath();
  g.ellipse(0, 0, 13 * s * h.shadow, 3.8 * s * h.shadow, 0, 0, Math.PI * 2);
  g.fill();
  g.translate(0, -h.up);
  g.scale(s * h.sx, s * h.sy);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  draw(g);
  g.restore();
}
