// v0.35 바다의 그림 창고 → v0.38 무엇이든 굽는다. 거북의 조각(turtleArt.js) · 내 배(voyageShipArt.js) · 바다의 적(seaMobArt.js)을 열쇠마다 한 장씩 구워 둔다.
//   한 장을 굽는 데 몇 ms가 들기도 한다. 곧 쓸 것은 줄에 세워 한 프레임에 조금씩 굽는다(yardPump). 창고는 판이 바뀌어도 남는다(다시 굽지 않게).
import { TAU, wrapAngle } from '../core/math.js';
import { brushKeep, brushMob } from './brush.js';
import { vmPaint } from './voyageMesh.js';
import { VS_BOX, vsBoat } from './voyageShipArt.js';

const VY_TURNS = 24; // 내 배의 뱃머리 방향
const vyFrames = new Map(); // 열쇠 → { canvas, box }
const vyJobs = [];
const vyQueued = new Set();
const vyBoats = new Map(); // 쌍돛을 달았나 → 면
let vyScale = 1.8;

// brush = 붓질의 크기(0 = 하지 않는다)
function vyBake({ key, box, draw, brush }) {
  const k = vyScale * (box.k || 1);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(box.w * k);
  canvas.height = Math.ceil(box.h * k);
  const g = canvas.getContext('2d', brush ? { willReadFrequently: true } : undefined);
  g.setTransform(k, 0, 0, k, -box.x * k, -box.y * k);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  draw(g);
  if (brush) brushMob(g, k, box.h * 0.7 * k, brush);
  const frame = { canvas: brush ? brushKeep(canvas) : canvas, box };
  vyFrames.set(key, frame);
  return frame;
}
// 지금 그릴 그림. 없으면 이 자리에서 굽는다
export function yardFrame(key, box, draw, brush = 0) {
  return vyFrames.get(key) || vyBake({ key, box, draw, brush });
}
export const yardPeek = key => vyFrames.get(key) || null;
// 미리 구울 그림. first = 줄의 맨 앞에
export function yardWarm(key, box, draw, brush = 0, first = false) {
  if (vyFrames.has(key) || vyQueued.has(key)) return;
  vyQueued.add(key);
  if (first) vyJobs.unshift({ key, box, draw, brush });
  else vyJobs.push({ key, box, draw, brush });
}
// ms만큼 굽는다. 남은 장 수를 돌려준다. 한 장이 길 수 있어 언제나 한 장은 넘겨도 된다
export function yardPump(ms) {
  const until = performance.now() + ms;
  while (vyJobs.length && performance.now() < until) {
    const job = vyJobs.shift();
    vyQueued.delete(job.key);
    if (!vyFrames.has(job.key)) vyBake(job);
  }
  return vyJobs.length;
}
export const yardLeft = () => vyJobs.length;
export const yardZoom = () => vyScale;
export function yardScale(k) {
  const next = Math.min(2.3, Math.max(1.2, k));
  if (Math.abs(next - vyScale) < 0.05) return;
  vyScale = next;
  yardClear();
}
export function yardClear() {
  for (const { canvas } of vyFrames.values()) canvas.width = canvas.height = 0;
  vyFrames.clear();
  vyJobs.length = 0;
  vyQueued.clear();
}
// 더 쓰지 않는 그림(지난 단계의 거북 · 장비를 달기 앞의 모습)을 버린다. keep = 남길 머리말들
export function yardForget(prefix, keep = []) {
  for (const [key, { canvas }] of vyFrames) if (key.startsWith(prefix) && !keep.some(head => key.startsWith(head))) { canvas.width = canvas.height = 0; vyFrames.delete(key); }
}
export const yardBytes = () => { let n = 0; for (const { canvas } of vyFrames.values()) n += canvas.width * canvas.height * 4; return n; };

// ── 내 배 ──
function vyBoatMesh(sails) {
  let mesh = vyBoats.get(sails);
  if (!mesh) vyBoats.set(sails, (mesh = vsBoat(sails)));
  return mesh;
}
const vyBoatKey = (sails, i) => `boat|${sails ? 1 : 0}|${i}`;
const vyBoatDraw = (sails, i) => g => vmPaint(g, vyBoatMesh(sails), (i / VY_TURNS) * TAU);
export function yardWarmBoat(sails = false, first = false) {
  for (let i = 0; i < VY_TURNS; i++) yardWarm(vyBoatKey(sails, i), VS_BOX, vyBoatDraw(sails, i), 1.6, first);
}
const vyOut = { canvas: null, box: null, rest: 0 };
// 내 배의 지금 모습. rest = 그림에서 더 돌려야 할 각
export function yardBoat(turn, sails = false) {
  const at = ((Math.round((turn / TAU) * VY_TURNS) % VY_TURNS) + VY_TURNS) % VY_TURNS;
  let used = at;
  let frame = vyFrames.get(vyBoatKey(sails, at));
  for (let d = 1; d <= 3 && !frame; d++) for (const s of [-d, d]) { const i = (at + s + VY_TURNS) % VY_TURNS; frame ||= vyFrames.get(vyBoatKey(sails, i)); if (frame) { used = i; break; } } // 옆 장으로 때운다
  if (!frame) frame = yardFrame(vyBoatKey(sails, at), VS_BOX, vyBoatDraw(sails, at), 1.6);
  else if (used !== at) yardWarm(vyBoatKey(sails, at), VS_BOX, vyBoatDraw(sails, at), 1.6, true);
  vyOut.canvas = frame.canvas;
  vyOut.box = frame.box;
  vyOut.rest = wrapAngle(turn - (used / VY_TURNS) * TAU);
  return vyOut;
}
// 창고에 넣지 않고 부른 자리에 바로 그린다(이야기 · 카드 · 도감처럼 한 번만 그리는 곳). 가운데가 (0, 0)
export function yardPaintBoat(g, turn = 0, sails = false) {
  vmPaint(g, vyBoatMesh(sails), turn);
}
