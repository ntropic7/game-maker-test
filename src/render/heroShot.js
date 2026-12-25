// 크게 그리는 사람(시작 화면 · 결과): 조종하는 세 사람은 여덟 장을 한 번씩만 구워 두고 사이를 섞고, 이웃은 구워 둔 장을 그대로 넘긴다.
// 크게 그리면 한 장에 획이 수백 개라, 매 장 새로 그리면 그 화면이 가장 무거운 화면이 된다. px = 그림 단위 하나가 차지하는 화면 점 수
import { CH_BOX, CH_FRAMES, CH_SIZE, chSheet, heroSteps } from './heroStage.js';
import { heroDrawPio } from './heroPio.js';
import { heroDrawDaol } from './heroDaol.js';
import { heroDrawDodam } from './heroDodam.js';

const CH_WHO = Object.freeze({ pio: heroDrawPio, daol: heroDrawDaol, dodam: heroDrawDodam });
const CH_SHOT_BOX = Object.freeze({ x: CH_BOX.x * CH_SIZE, y: CH_BOX.y * CH_SIZE, w: CH_BOX.w * CH_SIZE, h: CH_BOX.h * CH_SIZE });
const CH_SHOTS = 36;
const CH_SLICE_MS = 4;
const CH_PATIENCE = 24; // 이만큼 부르는 동안 찾지 않은 일감은 버린다(화면이 바뀌었다)
const chShots = new Map();
const chShotSheets = [null, null];
const chJobs = []; // 토막 내어 구울 장들 { set, id, canvas, draw, steps, idle }. 앞에서부터 한 장씩
let chMix = null;
const chShotF = i => (i === 5 ? 5.02 : i); // 꼭 5번 장일 때만 눈을 감는다

function chShotNew(set, f, px, box, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(box.w * px);
  canvas.height = Math.ceil(box.h * px);
  const g = canvas.getContext('2d');
  g.setTransform(px, 0, 0, px, -box.x * px, -box.y * px);
  return { set, id: `${set}|${f}`, canvas, draw: () => draw(g, f), steps: null, idle: 0 };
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
// 부를 때마다 맨 앞 일감을 몇 토막씩 굽는다(한 번에 CH_SLICE_MS까지)
function chShotWork(set) {
  const job = chJobs[0];
  if (!job) return;
  if (job.set !== set) { if (++job.idle > CH_PATIENCE) chJobs.shift(); return; }
  job.idle = 0;
  job.steps = job.steps || heroSteps(job.draw, chShotSheets);
  const end = performance.now() + CH_SLICE_MS;
  do {
    if (!job.steps || job.steps.next().done) { chShotKeep(job.id, job.canvas); chJobs.shift(); return; }
  } while (performance.now() < end);
}
// 구워 둔 장을 찾고, 없으면 일감으로 올린다. first = 아직 한 장도 없는 사람이라 먼저 굽는다
function chShotNeed(set, f, px, box, draw, first = false) {
  const had = chShotHad(`${set}|${f}`);
  if (!had && !chJobs.some(job => job.id === `${set}|${f}`)) chJobs.splice(first && chJobs.length ? (chJobs[0].steps ? 1 : 0) : chJobs.length, 0, chShotNew(set, f, px, box, draw));
  return had;
}
// 그 자리에서 한 장을 다 굽는다
function chShotNow(set, f, px, box, draw) {
  const job = chShotNew(set, f, px, box, draw);
  const at = chJobs.findIndex(other => other.id === job.id);
  if (at >= 0) chJobs.splice(at, 1);
  job.draw();
  chShotKeep(job.id, job.canvas);
  return job.canvas;
}
// f는 소수도 된다. 처음 한 장만 바로 굽고, 나머지가 구워지는 동안은 가까운 앞 장으로 버틴다
export function heroShot(g, who, f, px, pose = null) {
  const name = CH_WHO[who] ? who : 'pio';
  const q = Math.min(12, px);
  const set = `${name}|${q.toFixed(2)}|${pose || ''}`;
  const draw = (c, k) => CH_WHO[name](c, k, false, pose, false, '');
  const box = CH_SHOT_BOX;
  chShotWork(set);
  const i = Math.floor(f) % CH_FRAMES;
  let mix = f - Math.floor(f);
  let a = chShotNeed(set, mix > 0.01 ? chShotF(i) : i, q, box, draw);
  if (!a) {
    mix = 0;
    for (let k = 1; k < CH_FRAMES && !a; k++) a = chShotHad(`${set}|${chShotF((i + CH_FRAMES - k) % CH_FRAMES)}`);
    if (!a) a = chShotNow(set, chShotF(i), q, box, draw);
  }
  let shot = a;
  const b = mix > 0.01 ? chShotNeed(set, chShotF((i + 1) % CH_FRAMES), q, box, draw) : null;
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
  g.drawImage(shot, 0, 0, a.width, a.height, box.x, box.y, a.width / q, a.height / q);
}
// 이웃 한 사람(figureArt.js). id = 누구 · 어떤 자세, frames = 한 바퀴의 장수. 아직 한 장도 없으면 그리지 않는다(구워지는 대로 하나씩 들어선다).
// now = 한 번만 그리는 화면(동작 줄이기): 그 자리에서 굽는다
export function folkShot(g, id, frames, f, px, box, draw, now = false) {
  const q = Math.min(12, px);
  const set = `${id}|${q.toFixed(2)}`;
  chShotWork(set);
  const i = Math.floor(f) % frames;
  let shot = null;
  for (let k = 1; k < frames && !shot; k++) shot = chShotHad(`${set}|${(i + frames - k) % frames}`);
  shot = chShotNeed(set, i, q, box, draw, !shot) || shot;
  if (!shot && now) shot = chShotNow(set, i, q, box, draw);
  if (shot) g.drawImage(shot, box.x, box.y, shot.width / q, shot.height / q);
}
