// v0.35 배 그림 창고. 면으로 짠 배(voyageShipArt.js)를 뱃머리 방향마다 한 장씩 구워 두고, 그릴 때는 가장 가까운 장을 조금 돌려 붙인다.
//   큰 배 한 장은 굽는 데 몇 ms가 든다. 필요한 장이 아직 없으면 옆 장으로 때우고 줄에 세워 한 프레임에 조금씩 굽는다(pump).
//   금이 간 배는 따로 굽는다: 돛이 찢기고, 금빛 테를 두르고, 선체에 금이 간다. 창고는 판이 바뀌어도 남는다(다시 굽지 않게).
import { vgFit } from './voyageGear.js';
import { TAU, wrapAngle } from '../core/math.js';
import { brushKeep, brushMob } from './brush.js';
import { vmMesh, vmPaint, vmPoint } from './voyageMesh.js';
import { VS_BOX, VS_FOE_BOX, vsFoeShip, vsMyShip } from './voyageShipArt.js';

const VY_MINE = Object.freeze({ n: 13, step: 8 * Math.PI / 180 }); // 내 배는 북쪽에서 ±48°만 돈다
const VY_TURNS = Object.freeze({ raft: 12, powder: 16, sloop: 24, galley: 24, flag: 20 });
const VY_CRACKED = Object.freeze({ sloop: 16, galley: 16, flag: 12, raft: 12, powder: 16 }); // 금이 간 배는 천천히 돈다
const VY_GOLD = '#ffc53d';

const vyFrames = new Map(); // 열쇠 → { canvas, box }
const vyMeshes = new Map();
const vyJobs = [];
const vyQueued = new Set();
let vyScale = 1.8;

const vyRand = (i, k) => { const v = Math.sin(i * 91.7 + k * 47.3) * 9631.7; return v - Math.floor(v); };

// 찢긴 돛: 돛 조각을 듬성듬성 떼어 낸다(무늬도 함께)
function vyTear(mesh) {
  const out = vmMesh();
  let i = 0;
  for (const face of mesh.faces) {
    if (face.at && face.bias === 6) continue;
    if (face.lit === 0 && face.bias === 1.5) { i += 1; if (vyRand(i, 3) < 0.42 || vyRand(Math.floor(i / 5), 8) < 0.2) continue; }
    out.faces.push(face);
  }
  return out;
}
// 선체에 번진 금빛 금: 갑판을 가로지르고 옆구리로 흘러내린다
function vyCrackMarks(mesh, st) {
  if (!st) return mesh;
  const f0 = st[0].f;
  const f1 = st[st.length - 1].f;
  const at = f => { for (let i = 1; i < st.length; i++) if (f <= st[i].f) return st[i]; return st[st.length - 1]; };
  const bolts = [];
  for (let i = 0; i < 4; i++) {
    const f = f0 + (f1 - f0) * (0.2 + i * 0.2);
    const q = at(f);
    const side = i % 2 ? 1 : -1;
    const pts = [[side * q.w, f, q.top]];
    for (let k = 1; k <= 5; k++) pts.push([side * q.w * (1 - k * 0.32), f + (vyRand(i * 7 + k, 2) - 0.5) * 24, q.deck + 0.6]);
    bolts.push({ pts, bias: -3.4 });
    const down = [[side * q.w, f, q.top]];
    for (let k = 1; k <= 3; k++) down.push([side * (q.w + (q.b - q.w) * k * 0.33), f + (vyRand(i * 5 + k, 4) - 0.5) * 16, q.top * (1 - k * 0.32)]);
    bolts.push({ pts: down, bias: -1.2, side });
  }
  for (const { pts, bias, side } of bolts) {
    mesh.mark(...pts[1], (g, x, y, turn, stage) => {
      if (stage || (side && Math.sin(turn) * side < 0.05)) return;
      const line = pts.map(p => vmPoint(turn, ...p));
      for (const [w, color] of [[5.4, 'rgba(255,170,40,0.55)'], [2.6, '#ffd75e'], [1.1, '#fffbe0']]) {
        g.strokeStyle = color;
        g.lineWidth = w;
        g.beginPath();
        line.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
        g.stroke();
      }
    }, { bias });
  }
  return mesh;
}

function vyMesh(kind, skin, cracked, stage, parts) {
  const key = kind === 'mine' ? `mine|${stage}|${parts}` : `${kind}|${skin}|${cracked ? 1 : 0}`;
  let item = vyMeshes.get(key);
  if (!item) {
    if (kind === 'mine') {
      const { mesh } = vsMyShip(stage);
      if (parts) vgFit(mesh, stage, parts.split(','));
      item = { mesh, box: VS_BOX[stage] };
    }
    else {
      const { mesh, st } = vsFoeShip(kind, skin);
      item = { mesh: cracked ? vyCrackMarks(vyTear(mesh), st) : mesh, box: VS_FOE_BOX[kind] };
    }
    vyMeshes.set(key, item);
  }
  return item;
}

function vyBake(job) {
  const { mesh, box } = vyMesh(job.kind, job.skin, job.cracked, job.stage, job.parts);
  const k = vyScale;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(box.w * k);
  canvas.height = Math.ceil(box.h * k);
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.setTransform(k, 0, 0, k, -box.x * k, -box.y * k);
  if (job.cracked) vmPaint(g, mesh, job.turn, { line: 5, ink: VY_GOLD });
  vmPaint(g, mesh, job.turn);
  brushMob(g, k, box.h * 0.7 * k, 1.6);
  const frame = { canvas: brushKeep(canvas), box, at: 0 };
  vyFrames.set(job.key, frame);
  return frame;
}

function vyQueue(job, first = false) {
  if (vyFrames.has(job.key) || vyQueued.has(job.key)) return;
  vyQueued.add(job.key);
  if (first) vyJobs.unshift(job);
  else vyJobs.push(job);
}
function vyRun() {
  const job = vyJobs.shift();
  if (!job) return false;
  vyQueued.delete(job.key);
  if (!vyFrames.has(job.key)) vyBake(job);
  return true;
}
// 도감의 그림: 창고에 넣지 않고 부른 자리에 바로 그린다(한 번만 그리는 곳). 가운데가 (0, 0)
export function yardDraw(g, kind, { skin = 'pirate', cracked = false, stage = 0, parts = '', turn = 0 } = {}) {
  const { mesh } = vyMesh(kind, skin, cracked, stage, parts);
  if (cracked) vmPaint(g, mesh, turn, { line: 5, ink: VY_GOLD });
  vmPaint(g, mesh, turn);
}
// ms만큼 굽는다. 남은 장 수를 돌려준다. 한 장이 길 수 있어 언제나 한 장은 넘겨도 된다
export function yardPump(ms) {
  const until = performance.now() + ms;
  while (vyJobs.length && performance.now() < until) vyRun();
  return vyJobs.length;
}
export const yardLeft = () => vyJobs.length;
export function yardScale(k) {
  const next = Math.min(2.1, Math.max(1.2, k));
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
// 더 쓰지 않는 그림과 그 면(지난 단계의 배 · 장비를 달기 앞의 모습)을 버린다. keep = 남길 머리말들
export function yardForget(prefix, keep = []) {
  const drop = key => key.startsWith(prefix) && !keep.some(head => key.startsWith(head));
  for (const [key, { canvas }] of vyFrames) if (drop(key)) { canvas.width = canvas.height = 0; vyFrames.delete(key); }
  for (const key of vyMeshes.keys()) if (drop(`${key}|`)) vyMeshes.delete(key);
}
export const yardBytes = () => { let n = 0; for (const { canvas } of vyFrames.values()) n += canvas.width * canvas.height * 4; return n; };

function vyMineJob(stage, parts, i) {
  return { key: `mine|${stage}|${parts}|${i}`, kind: 'mine', stage, parts, turn: (i - (VY_MINE.n - 1) / 2) * VY_MINE.step };
}
function vyFoeJob(kind, skin, cracked, i) {
  const n = (cracked ? VY_CRACKED : VY_TURNS)[kind];
  return { key: `${kind}|${skin}|${cracked ? 1 : 0}|${i}`, kind, skin, cracked, turn: (i / n) * TAU };
}
// 미리 구울 것: 내 배 한 단계
export function yardWarmMine(stage, parts = '', first = false) {
  const mid = (VY_MINE.n - 1) / 2;
  const order = Array.from({ length: VY_MINE.n }, (_, i) => i).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
  for (const i of first ? order.reverse() : order) vyQueue(vyMineJob(stage, parts, i), first);
}
// 적의 배 한 가지. headings = [가운데 방향, 폭]만 굽는다(없으면 모두)
export function yardWarmFoe(kind, skin = 'pirate', cracked = false, span = null) {
  const n = (cracked ? VY_CRACKED : VY_TURNS)[kind];
  for (let i = 0; i < n; i++) if (!span || Math.abs(wrapAngle((i / n) * TAU - span[0])) <= span[1]) vyQueue(vyFoeJob(kind, skin, cracked, i));
}
export const yardReadyMine = (stage, parts = '') => { for (let i = 0; i < VY_MINE.n; i++) if (!vyFrames.has(`mine|${stage}|${parts}|${i}`)) return false; return true; };

const vyOut = { canvas: null, box: null, rest: 0 };
function vyPick(make, n, step, at, full) {
  const want = make(at);
  let frame = vyFrames.get(want.key);
  let used = at;
  if (!frame) {
    vyQueue(want, true);
    // 옆 장으로 때운다
    for (let d = 1; d <= (full ? 3 : 2) && !frame; d++) {
      for (const s of [-d, d]) {
        const i = full ? (at + s + n) % n : at + s;
        if (i < 0 || i >= n) continue;
        frame = vyFrames.get(make(i).key);
        if (frame) { used = i; break; }
      }
    }
    if (!frame) {
      // 하나도 없다: 지금 굽는다
      vyQueued.delete(want.key);
      const q = vyJobs.indexOf(want);
      if (q >= 0) vyJobs.splice(q, 1);
      frame = vyBake(want);
      used = at;
    }
  }
  vyOut.canvas = frame.canvas;
  vyOut.box = frame.box;
  vyOut.index = used;
  return vyOut;
}
// 내 배의 지금 모습. rest = 그림에서 더 돌려야 할 각
export function yardMine(stage, parts, turn) {
  const mid = (VY_MINE.n - 1) / 2;
  const at = Math.max(0, Math.min(VY_MINE.n - 1, Math.round(turn / VY_MINE.step + mid)));
  const out = vyPick(i => vyMineJob(stage, parts, i), VY_MINE.n, VY_MINE.step, at, false);
  out.rest = turn - (out.index - mid) * VY_MINE.step;
  return out;
}
export function yardFoe(kind, skin, cracked, turn) {
  const n = (cracked ? VY_CRACKED : VY_TURNS)[kind];
  const at = ((Math.round((turn / TAU) * n) % n) + n) % n;
  const out = vyPick(i => vyFoeJob(kind, skin, cracked, i), n, TAU / n, at, true);
  out.rest = wrapAngle(turn - (out.index / n) * TAU);
  return out;
}
