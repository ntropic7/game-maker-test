// v0.40 처음 겪는 공격의 안내를 싸움터에 그린다(자리는 core/guide.js). 설계 docs/design/afterlight-v040-clear-eyes.md §3
// 색은 표식(aimFx.js)과 같은 약속이다: 하늘빛 = 내가 갈 곳, 금빛 = 때릴 곳. 붉은 것은 적의 예고가 이미 그린다.
//   어둠(drawShade)  시간이 느려진 동안 배경과 떼를 눌러 둔다. 붉은 예고와 표시는 그 뒤에 그려져 저만 밝다. 나 · 보스 · 갈 곳 둘레는 뚫려 있다
//   갈 곳            내 점에서 자리까지 갈매기가 흘러가고, 자리에는 고리와 "여기"
//   때릴 곳          큰 금빛 갈매기와 고리, "때리세요". 멀면 그쪽으로 갈매기가 흘러간다
import { TAU, clamp, wrapAngle } from '../core/math.js';
import { applyCameraTransform, worldToScreen } from './camera.js';
import { pfTextSprite } from './practiceFx.js';

const GX_INK = 'rgba(12,10,30,0.85)';
const GX_GO = '#57e6ff';
const GX_GO_LIT = '#e4fbff';
const GX_HIT = '#ffd24a';
const GX_HIT_LIT = '#fff3b8';
const GX_CELL = 8; // 어둠은 8분의 1 크기로 그려 늘린다(가장자리가 저절로 부드럽다)

export function createGuideFx({ ctx, camera }) {
  let view = null;
  let clock = 0;
  let shade = 0;
  let shown = 0; // 표시가 보이는 정도
  let near = 0; // 그 자리에 닿았으면 1
  const at = { x: 0, y: 0, on: false, pop: 0 }; // pop = 새 자리에 뜬 지(0~1)
  let veil = null;
  let hole = null;

  function reset() {
    view = null;
    shade = 0;
    shown = 0;
    near = 0;
    at.on = false;
  }
  // next = guidePlay.view() | null
  function update(dt, next, player) {
    clock += dt;
    if (!next || !view || next.id !== view.id) { at.on = false; shown = next ? Math.min(shown, 0.2) : shown; }
    view = next;
    shade += ((view && view.slow ? 1 : 0) - shade) * Math.min(1, dt * (view && view.slow ? 12 : 7));
    if (shade < 0.01) shade = 0;
    const spot = view && view.spot;
    shown = clamp(shown + (spot ? dt / 0.12 : -dt / 0.2), 0, 1);
    if (spot && spot.kind === 'go') {
      // 자리가 바뀌면 미끄러져 가지 않고 그 자리에 새로 뜬다(따라 움직이는 자리는 그대로 따라간다)
      if (!at.on || (!spot.follow && Math.hypot(spot.x - at.x, spot.y - at.y) > 16)) at.pop = 0;
      at.x = spot.x;
      at.y = spot.y;
      at.on = true;
      at.pop = Math.min(1, at.pop + dt / 0.2);
      const there = player && !spot.run && Math.hypot(at.x - player.x, at.y - player.y) < 20;
      near += ((there ? 1 : 0) - near) * Math.min(1, dt * 14);
    }
  }

  // ── 어둠 ──
  function holeAt(g, x, y, r) {
    const p = worldToScreen(camera, x, y);
    const q = (r * camera.zoom) / GX_CELL;
    g.drawImage(hole, p.x / GX_CELL - q, p.y / GX_CELL - q, q * 2, q * 2);
  }
  function drawShade(state) {
    if (shade < 0.02) return;
    const w = camera.viewW * camera.zoom;
    const h = camera.viewH * camera.zoom;
    if (!hole) {
      hole = document.createElement('canvas');
      hole.width = hole.height = 64;
      const c = hole.getContext('2d');
      const grad = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0.92)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = grad;
      c.fillRect(0, 0, 64, 64);
      veil = document.createElement('canvas');
    }
    const vw = Math.ceil(w / GX_CELL) + 1;
    const vh = Math.ceil(h / GX_CELL) + 1;
    if (veil.width !== vw || veil.height !== vh) { veil.width = vw; veil.height = vh; }
    const g = veil.getContext('2d');
    g.globalCompositeOperation = 'copy';
    g.fillStyle = 'rgba(9,7,26,0.62)';
    g.fillRect(0, 0, vw, vh);
    g.globalCompositeOperation = 'destination-out';
    holeAt(g, state.player.x, state.player.y - 14, 92);
    const boss = view && view.boss;
    if (boss && !boss.airborne) holeAt(g, boss.x, boss.y - 46, 150);
    const spot = view && view.spot;
    if (spot && spot.kind === 'hit') for (const s of spot.spots) holeAt(g, s.x, s.y, s.r + 46);
    else if (spot && spot.kind === 'go') holeAt(g, at.x, at.y, 62);
    const ratio = ctx.canvas.width / w;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = shade;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(veil, 0, 0, vw * GX_CELL * ratio, vh * GX_CELL * ratio);
    ctx.restore();
    applyCameraTransform(ctx, camera, ratio);
  }

  // ── 그리는 조각 ──
  function stroke(w, color) {
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  // (x, y)에서 a 쪽을 가리키는 갈매기
  function chevron(x, y, a, s, color, lit, alpha) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(-6, -9);
    ctx.lineTo(4, 0);
    ctx.lineTo(-6, 9);
    stroke(8, GX_INK);
    stroke(4.6, color);
    stroke(1.5, lit);
    ctx.restore();
  }
  function words(text, x, y, color, s = 1) {
    const size = (20 * s) / camera.zoom;
    const sprite = pfTextSprite(text, color, 'rgba(12,10,30,0.92)', 0.3);
    if (!sprite) return;
    const side = Math.max(0, camera.viewW / 2 - (sprite.w * size) / 2 - 10 / camera.zoom); // 보스가 화면 끝에 걸쳐도 글자는 잘리지 않는다
    const cx = clamp(x, camera.x - side, camera.x + side);
    ctx.drawImage(sprite.canvas, cx - (sprite.w * size) / 2, y - (sprite.h * size) / 2, sprite.w * size, sprite.h * size);
  }
  // 화면 밖이면 가장자리로 당긴다(위쪽 줄들 아래로). 돌려주는 값 = 당겼나
  const edge = { x: 0, y: 0, out: false };
  function clampSpot(x, y) {
    const z = camera.zoom;
    const left = camera.x - camera.viewW / 2 + 34 / z;
    const right = camera.x + camera.viewW / 2 - 34 / z;
    const top = camera.y - camera.viewH / 2 + 230 / z;
    const bottom = camera.y + camera.viewH / 2 - 60 / z;
    edge.x = clamp(x, left, right);
    edge.y = clamp(y, top, bottom);
    edge.out = Math.hypot(edge.x - x, edge.y - y) > 26;
    return edge;
  }
  // 나에게서 (x, y)까지 흘러가는 갈매기들. 가까우면 그리지 않는다
  function trail(x0, y0, x1, y1, r0, r1, color, lit) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const len = d - r0 - r1;
    if (len < 6) return;
    const a = Math.atan2(y1 - y0, x1 - x0);
    if (len < 44) { // 가까우면 하나만 제자리에서 밀어 준다
      const s = r0 + len / 2 + 4 * Math.sin(clock * 9);
      chevron(x0 + Math.cos(a) * s, y0 + Math.sin(a) * s, a, 1.08, color, lit, 1);
      return;
    }
    const gap = 24;
    const shift = (clock * 82) % gap;
    for (let s = shift; s < len; s += gap) {
      const k = clamp(Math.min(s, len - s) / 16, 0.15, 1);
      chevron(x0 + Math.cos(a) * (r0 + s), y0 + Math.sin(a) * (r0 + s), a, 1.08, color, lit, k);
    }
  }
  function ring(x, y, r, color, lit, turn = 0) {
    const n = 4;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * TAU;
      ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      ctx.arc(x, y, r, a, a + (TAU / n) * 0.7);
    }
    stroke(8, GX_INK);
    stroke(4.4, color);
    stroke(1.5, lit);
  }

  function drawGo(state, spot) {
    const { player } = state;
    if (spot.stone && !spot.stone.broken) { // 방패가 되어 줄 석등: 어느 것이 석등인지 알아야 "석등 뒤"를 안다
      ring(spot.stone.x, spot.stone.y - 22, 36, GX_GO, GX_GO_LIT, clock * -0.9);
      words('석등', spot.stone.x, spot.stone.y - 22 - 36 - 15 / camera.zoom, '#bff5ff', 0.9);
    }
    if (spot.run) { // 자리보다 방향이 중요하다
      const a = Math.atan2(at.y - player.y, at.x - player.x);
      for (let i = 0; i < 4; i++) {
        const beat = 0.35 + 0.65 * Math.max(0, Math.sin(clock * 9 - i * 0.9));
        chevron(player.x + Math.cos(a) * (34 + i * 27), player.y + Math.sin(a) * (34 + i * 27), a, 1.25 + i * 0.14, GX_GO, GX_GO_LIT, beat);
      }
      return;
    }
    const beat = 0.5 + 0.5 * Math.sin(clock * 7);
    const fresh = (1 - at.pop) * (1 - at.pop);
    const r = 26 + 2.6 * beat + 22 * fresh;
    if (spot.cx !== undefined) { // 둘레를 도는 길
      const a0 = Math.atan2(player.y - spot.cy, player.x - spot.cx);
      const a1 = Math.atan2(at.y - spot.cy, at.x - spot.cx);
      const r0 = Math.hypot(player.x - spot.cx, player.y - spot.cy);
      const r1 = Math.hypot(at.x - spot.cx, at.y - spot.cy);
      const off = wrapAngle(a1 - a0) * spot.turn; // 도는 쪽으로 얼마나 앞인가
      const sweep = spot.turn * (off > 0.3 ? off : 0.75); // 이미 그 자리면 앞으로 도는 쪽만 보여 준다
      const n = Math.max(3, Math.round((Math.abs(sweep) * r1) / 26));
      const go = (clock * 2.8) % 1;
      for (let i = 0; i < n; i++) {
        const q = (i + go) / n;
        const a = a0 + sweep * q;
        const rr = r0 + (r1 - r0) * Math.min(1, q * 1.4);
        const gone = q * Math.abs(sweep) * rr;
        if (gone < 22 || (off > 0.3 && (1 - q) * Math.abs(sweep) * rr < r - 4)) continue;
        chevron(spot.cx + Math.cos(a) * rr, spot.cy + Math.sin(a) * rr, a + (spot.turn * Math.PI) / 2, 1.08, GX_GO, GX_GO_LIT, clamp(Math.min(gone - 14, (1.15 - q) * 60) / 16, 0.15, 1));
      }
    } else trail(player.x, player.y, at.x, at.y, 20, r + 4, GX_GO, GX_GO_LIT);
    ctx.globalAlpha = shown * 0.24 * at.pop;
    ctx.fillStyle = GX_GO;
    ctx.beginPath();
    ctx.arc(at.x, at.y, r - 3, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = shown * at.pop;
    ring(at.x, at.y, r, GX_GO, GX_GO_LIT, clock * 1.4);
    const side = at.y > player.y + 12 ? 1 : -1; // 글은 내가 오는 길을 가리지 않는 쪽에
    if (near < 0.5) words('여기', at.x, at.y + side * (r + 17 / camera.zoom + 3 * beat), '#ffffff');
  }

  function drawHit(state, spot) {
    const { player } = state;
    const beat = 0.5 + 0.5 * Math.sin(clock * 9);
    let best = null;
    let close = Infinity;
    for (const s of spot.spots) {
      const d = Math.hypot(s.x - player.x, s.y - player.y);
      if (d < close) { close = d; best = s; }
    }
    for (const s of spot.spots) {
      const p = clampSpot(s.x, s.y);
      if (p.out) {
        const a = Math.atan2(s.y - p.y, s.x - p.x);
        chevron(p.x, p.y, a, 1.7 + 0.3 * beat, GX_HIT, GX_HIT_LIT, 1);
        continue;
      }
      if (s.own) continue;
      ring(s.x, s.y, s.r + 6 + 4 * beat, GX_HIT, GX_HIT_LIT, clock * 1.2);
      chevron(s.x, s.y - s.r - 24 - 10 * beat, Math.PI / 2, s === best ? 1.7 : 1.15, GX_HIT, GX_HIT_LIT, 1);
    }
    if (!best) return;
    const p = clampSpot(best.x, best.y);
    if (!p.out) words('때리세요', best.x, best.y + best.r + 24 / camera.zoom, '#ffe98a');
    if (close > 150) trail(player.x, player.y - 6, p.x, p.y, 24, best.r + (p.out || player.y < best.y ? 20 : 50), GX_HIT, GX_HIT_LIT); // 글자 앞에서 멎는다
  }
  // 내 점을 크게: 이것이 붉은 것에 닿으면 다친다
  function drawMe(state) {
    const { x, y } = state.player;
    for (let i = 0; i < 2; i++) {
      const q = (clock * 1.1 + i / 2) % 1;
      ctx.globalAlpha = shown * (1 - q);
      ctx.beginPath();
      ctx.arc(x, y, 44 - 30 * q, 0, TAU);
      stroke(5, GX_INK);
      stroke(2.6, GX_GO);
    }
    ctx.globalAlpha = shown;
    words('나', x, y + 34 / camera.zoom, '#bff5ff');
  }

  function drawMarks(state) {
    const spot = view && view.spot;
    if (!spot || shown < 0.02) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = shown;
    if (spot.kind === 'go') drawGo(state, spot);
    else if (spot.kind === 'hit') drawHit(state, spot);
    else drawMe(state);
    ctx.restore();
  }

  return { reset, update, drawShade, drawMarks };
}
