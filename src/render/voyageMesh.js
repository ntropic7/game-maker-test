// v0.35 배를 굽는 작은 입체 틀(설계 docs/design/afterlight-v035-voyage.md §6).
// 배는 뱃머리를 어디로든 돌린다. 옆모습 한 장을 뒤집어 쓰던 v0.34의 배는 언제나 같은 쪽을 보아 "배를 탔다"는 느낌이 얇았다.
// 그래서 배를 면으로 짜 두고, 뱃머리 방향마다 한 장씩 구워 쓴다. 매 프레임 셈하지 않는다.
//   배의 자리 [s, f, z]: s 오른쪽(우현) · f 앞(뱃머리) · z 위. 화면은 남쪽 하늘에서 비스듬히 내려다본다
//   그리는 법은 다른 그림과 같다(pen.js): 바깥만 굵은 먹선 · 딱 끊기는 명암 · 빛은 왼쪽 위
import { PEN_INK } from './pen.js';
import { brushKeep, brushMob } from './brush.js';

export const VM_FLAT = 0.8; // 바닥이 눌리는 만큼(1이면 바로 위에서 본 것)
export const VM_RISE = 0.66; // 높이 1이 화면에서 올라가는 만큼
const VM_NEAR = [0.6, 0.8]; // 카메라에 가까운 정도: 남쪽일수록 · 높을수록
const VM_LIGHT = [-0.5, -0.42, 0.76]; // 빛이 드는 쪽(화면 왼쪽 · 위 · 하늘)

// 배의 자리를 화면의 자리로. turn = 뱃머리 방향(0 = 화면 위쪽, +면 오른쪽으로 돈다)
export function vmPoint(turn, s, f, z = 0) {
  const c = Math.cos(turn);
  const n = Math.sin(turn);
  return [s * c + f * n, (s * n - f * c) * VM_FLAT - z * VM_RISE];
}

const vmHex = color => {
  if (color[0] !== '#') return color.match(/\d+/g).slice(0, 3).map(Number); // 이미 한 번 섞은 색(rgb)
  return [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
};
const vmMixes = new Map();
// 색을 k만큼 다른 색 쪽으로
export function vmMix(color, to, k) {
  const key = `${color}|${to}|${k}`;
  let out = vmMixes.get(key);
  if (out === undefined) {
    const a = vmHex(color);
    const b = vmHex(to);
    out = `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;
    vmMixes.set(key, out);
  }
  return out;
}

// 면을 모으는 틀. lit: 0 = 명암 없이 제 빛깔(불빛 · 무늬), bias: 앞뒤 순서를 손으로 미는 값, line: 안쪽 선 굵기, both: 뒤에서도 보인다
export function vmMesh() {
  const faces = [];
  const mesh = {
    faces,
    face(pts, fill, o = {}) {
      faces.push({ pts, fill, line: 0.8, lit: 1, bias: 0, both: false, ...o });
      return mesh;
    },
    // 네모 상자. top · side 색을 따로 줄 수 있다
    box(s0, s1, f0, f1, z0, z1, fill, o = {}) {
      const side = o.side || fill;
      mesh.face([[s0, f0, z1], [s1, f0, z1], [s1, f1, z1], [s0, f1, z1]], o.top || fill, o);
      mesh.face([[s0, f0, z0], [s1, f0, z0], [s1, f0, z1], [s0, f0, z1]], side, o);
      mesh.face([[s1, f1, z0], [s0, f1, z0], [s0, f1, z1], [s1, f1, z1]], side, o);
      mesh.face([[s1, f0, z0], [s1, f1, z0], [s1, f1, z1], [s1, f0, z1]], side, o);
      mesh.face([[s0, f1, z0], [s0, f0, z0], [s0, f0, z1], [s0, f1, z1]], side, o);
      return mesh;
    },
    // 누운 원통(포신 · 통나무): (s,f,z)에서 (ds,df) 쪽으로 len만큼. r0 = 뒤, r1 = 앞
    tube(s, f, z, ds, df, len, r0, r1, fill, o = {}) {
      const n = o.n || 8;
      const d = Math.hypot(ds, df) || 1;
      const ux = ds / d;
      const uy = df / d;
      const ring = (t, r) => Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        return [s + ux * t - uy * Math.cos(a) * r, f + uy * t + ux * Math.cos(a) * r, z + Math.sin(a) * r];
      });
      const back = ring(0, r0);
      const front = ring(len, r1);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        mesh.face([back[i], back[j], front[j], front[i]], fill, { ...o, line: 0 });
      }
      mesh.face(front, o.mouth || fill, { ...o, both: true, line: o.line ?? 0.8 });
      mesh.face([...back].reverse(), fill, { ...o, both: true, line: o.line ?? 0.8 });
      return mesh;
    },
    // 선 원통(돛대 · 통 · 기둥)
    post(s, f, z0, z1, r0, r1, fill, o = {}) {
      const n = o.n || 8;
      const ring = (z, r) => Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        return [s + Math.cos(a) * r, f + Math.sin(a) * r, z];
      });
      const low = ring(z0, r0);
      const high = ring(z1, r1);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        mesh.face([low[i], low[j], high[j], high[i]], o.side || fill, { ...o, line: 0 });
      }
      mesh.face(high, o.top || fill, o);
      return mesh;
    },
    // 그 자리에 붓으로 바로 그리는 것(깃발 · 불빛 · 사람). draw(g, x, y, turn, stage) — stage 1 = 윤곽 깔기
    mark(s, f, z, draw, o = {}) {
      faces.push({ at: [s, f, z], draw, bias: 0, ...o });
      return mesh;
    },
    // 선체: 단면(station)을 이어 옆판 · 뱃전 · 갑판을 만든다.
    // station = { f, w 뱃전 반폭, b 물에 닿는 반폭, top 뱃전 높이, deck 갑판 높이 }. bow · stern으로 갈수록 좁아지고 들린다
    hull(stations, o) {
      const { side, deck, rail, band = null, inner = side, planks = 4, strakes = 2 } = o;
      const at = (st, sign, k) => [sign * (st.b + (st.w - st.b) * k), st.f, st.top * k];
      for (let i = 0; i < stations.length - 1; i++) {
        const a = stations[i];
        const b = stations[i + 1];
        for (const sign of [-1, 1]) {
          for (let k = 0; k < strakes; k++) {
            const k0 = k / strakes;
            const k1 = (k + 1) / strakes;
            const quad = sign > 0 ? [at(a, 1, k0), at(b, 1, k0), at(b, 1, k1), at(a, 1, k1)] : [at(b, -1, k0), at(a, -1, k0), at(a, -1, k1), at(b, -1, k1)];
            mesh.face(quad, band && k === strakes - 1 ? band : side, { line: 0, edge: [2, 3], bias: -3 }); // 윗변에만 널 이음선
          }
          // 뱃전 안쪽 면: 갑판이 뱃전보다 낮으면 보인다
          if (a.top > a.deck) {
            const lip = 0.9;
            const ia = [sign * a.w * lip, a.f, a.deck];
            const ib = [sign * b.w * lip, b.f, b.deck];
            const ta = [sign * a.w, a.f, a.top];
            const tb = [sign * b.w, b.f, b.top];
            mesh.face(sign > 0 ? [ib, ia, ta, tb] : [ia, ib, tb, ta], inner, { line: 0, bias: -2 });
          }
        }
        mesh.face([[-a.w * 0.9, a.f, a.deck], [a.w * 0.9, a.f, a.deck], [b.w * 0.9, b.f, b.deck], [-b.w * 0.9, b.f, b.deck]], deck, { line: 0, bias: -4 });
      }
      // 고물(뒤판)
      const last = stations[0];
      if (last.w > 1) mesh.face([at(last, -1, 0), at(last, 1, 0), at(last, 1, 1), at(last, -1, 1)], side, { bias: -2 });
      // 이물(앞판): 뱃머리 끝이 뾰족하지 않으면 널을 가로로 댄다
      const nose = stations[stations.length - 1];
      if (nose.w > 1) {
        mesh.face([at(nose, 1, 0), at(nose, -1, 0), at(nose, -1, 1), at(nose, 1, 1)], band || side, { bias: -1.5, both: true });
        mesh.face([[-nose.w, nose.f, nose.top], [nose.w, nose.f, nose.top], [nose.w, nose.f - 3, nose.top + 0.4], [-nose.w, nose.f - 3, nose.top + 0.4]], rail, { line: 0.5, both: true, bias: -0.9 });
      }
      // 갑판 널 이음선: 앞뒤로 긴 금
      if (planks) {
        mesh.mark(0, 0, 0, (g, x, y, turn, stage) => {
          if (stage) return;
          g.strokeStyle = 'rgba(30,14,10,0.42)';
          g.lineWidth = 0.7;
          for (let p = 1; p < planks * 2; p++) {
            const u = -0.9 + (p / planks) * 0.9;
            g.beginPath();
            stations.forEach((st, i) => {
              const q = vmPoint(turn, u * st.w, st.f, st.deck);
              if (i) g.lineTo(q[0], q[1]);
              else g.moveTo(q[0], q[1]);
            });
            g.stroke();
          }
        }, { at: [0, 0, 0], bias: -3.9, flat: true });
      }
      // 뱃전 테(위 테두리): 가장 밝은 띠
      for (const sign of [-1, 1]) {
        for (let i = 0; i < stations.length - 1; i++) {
          const a = stations[i];
          const b = stations[i + 1];
          const w = o.railWide ?? 2.4;
          mesh.face([[sign * a.w, a.f, a.top], [sign * b.w, b.f, b.top], [sign * Math.max(0, b.w - w), b.f, b.top + 0.4], [sign * Math.max(0, a.w - w), a.f, a.top + 0.4]], rail, { line: 0.5, both: true, bias: -1 });
        }
      }
      return mesh;
    },
  };
  return mesh;
}

function vmNormal(p) {
  const [a, b, c] = p;
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const d = Math.hypot(nx, ny, nz) || 1;
  return [nx / d, ny / d, nz / d];
}

// 세운 면들을 뱃머리 turn으로 놓고 그린다. line = 바깥 먹선 굵기
export function vmPaint(g, mesh, turn, { line = 2.2, ink = PEN_INK } = {}) {
  const c = Math.cos(turn);
  const n = Math.sin(turn);
  // 배의 자리 → 땅의 자리(동 · 남 · 위)
  const ground = ([s, f, z]) => [s * c + f * n, s * n - f * c, z];
  const list = [];
  for (const face of mesh.faces) {
    if (face.at) {
      const w = ground(face.at);
      list.push({ face, near: w[1] * VM_NEAR[0] + w[2] * VM_NEAR[1] + face.bias * 10, x: w[0], y: w[1] * VM_FLAT - w[2] * VM_RISE });
      continue;
    }
    const pts = face.pts.map(ground);
    // 땅의 자리는 남쪽이 +라서 손 방향이 뒤집힌다: 바깥을 보는 법선은 부호를 바꾼 것
    const normal = vmNormal(pts).map(v => -v);
    const front = normal[1] * VM_NEAR[0] + normal[2] * VM_NEAR[1];
    if (front < 0.02 && !face.both) continue;
    if (front < 0) for (let i = 0; i < 3; i++) normal[i] = -normal[i];
    let near = 0;
    for (const p of pts) near += p[1] * VM_NEAR[0] + p[2] * VM_NEAR[1];
    list.push({
      face, near: near / pts.length + face.bias * 10,
      flat: pts.map(p => [p[0], p[1] * VM_FLAT - p[2] * VM_RISE]),
      lit: normal[0] * VM_LIGHT[0] + normal[1] * VM_LIGHT[1] + normal[2] * VM_LIGHT[2],
    });
  }
  list.sort((a, b) => a.near - b.near);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const trace = pts => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  };
  if (line > 0) {
    g.fillStyle = ink;
    g.strokeStyle = ink;
    for (const item of list) {
      if (item.face.air) continue; // 윤곽을 두르지 않는 것(불빛)
      if (item.face.draw) { item.face.draw(g, item.x, item.y, turn, line); g.fillStyle = ink; g.strokeStyle = ink; continue; }
      g.lineWidth = line * 2;
      trace(item.flat);
      g.stroke();
      g.fill();
    }
  }
  for (const item of list) {
    const { face } = item;
    if (face.draw) { face.draw(g, item.x, item.y, turn, 0); continue; }
    let fill = face.fill;
    if (face.lit) {
      const t = item.lit;
      if (t > 0.86) fill = vmMix(fill, '#fff2c8', 0.16 * face.lit);
      else if (t > 0.45) fill = vmMix(fill, '#fff2c8', 0.04 * face.lit);
      else if (t > 0.05) fill = vmMix(fill, '#1a1038', 0.2 * face.lit);
      else fill = vmMix(fill, '#1a1038', 0.38 * face.lit);
    }
    trace(item.flat);
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = fill; // 이웃한 면 사이의 실금을 메운다
    g.lineWidth = 0.6;
    g.stroke();
    if (face.edge) {
      g.strokeStyle = 'rgba(24,10,14,0.5)';
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(item.flat[face.edge[0]][0], item.flat[face.edge[0]][1]);
      g.lineTo(item.flat[face.edge[1]][0], item.flat[face.edge[1]][1]);
      g.stroke();
    }
    if (face.line > 0) {
      g.strokeStyle = 'rgba(21,12,29,0.78)';
      g.lineWidth = face.line;
      trace(item.flat);
      g.stroke();
    }
  }
}

// 한 장 굽기. box = { x, y, w, h }(판 단위, 배 가운데가 0,0) · k = 판 1단위가 몇 픽셀인가
export function vmBake(mesh, turn, box, k, o = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(box.w * k);
  canvas.height = Math.ceil(box.h * k);
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.setTransform(k, 0, 0, k, -box.x * k, -box.y * k);
  vmPaint(g, mesh, turn, o);
  if (o.brush !== 0) brushMob(g, k, (o.foot ?? box.h * 0.7) * k, o.brush || 1.6);
  if (o.after) o.after(g, turn);
  return brushKeep(canvas);
}
