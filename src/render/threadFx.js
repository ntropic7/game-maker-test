// 다올의 실과 원을 두른 큰 장판을 그린다(v0.31에 빛으로 다시 그림). 움직임 core/thread.js. 렌더러가 레이어 순서대로 부른다.
// 진화한 실(오로라) · 저절로 깔리는 장판 · 꽃밭은 charFx.js가 그린다. 실과 레이스의 모양은 charArt.js(카드 속 장면도 같은 그림을 쓴다).
// - 실: 지나온 길이 빛줄기로 남는다. 인물 아래에 깔고, 어두운 데서도 보이게 하얀 심만 조명 위에 한 번 더 긋는다.
// - 닫힘 예고: 원을 닫을 수 있는 점에 다가가면 이음매가 반짝이고, 안에 들 적에게 테가 둘리고 "×N"이 뜬다(state.thread.near · preview).
// - loopClosed: 빛이 둘레를 한 바퀴 돌고 안쪽이 번쩍인다. 그 자리에 큰 장판(emberRing)이 남는다.
// - bossWrapped(보스 감기) · threadSnap · threadShield(실이 대신 끊어진다) · 점선 원 안내(thread.guide)
// state.thread가 없으면 아무것도 하지 않는다. 상태는 읽기만 한다.
import { TAU, clamp, lerp, easeOutCubic, damp } from '../core/math.js';
import { forgeLook, forgeStar } from '../core/items.js';
import { fusedEl } from '../core/kit.js';
import { addTrauma } from './camera.js';
import { chLace, chThread } from './charArt.js';
import { MB_BODY, mobArtOf } from './mobArt.js';
import { pfArrowHead, pfFont, pfLabel, pfTextSprite } from './practiceFx.js';
import { taTint } from './toolArt.js';
import { lyHalo, lyStar } from './toolLight.js';
import { VX_FORGED, vxPalette, vxPlain } from './vfxArt.js';

const THR_KILL_CAUSES = new Set(['loop', 'snare', 'ember', 'pull', 'spiral', 'wrap', 'emberRing', 'star']);
const THR_LAP = 0.2; // 빛이 둘레를 한 바퀴 도는 시간
const THR_LIFE = 0.62;
const THR_WIDE = 6.4; // 실의 굵기(1단계)
// 몸 크기는 mobArt의 MB_BODY(가운데 높이 · 테 반지름). 우두머리(enemy.elite)는 ×1.6
const thrBodyScale = e => (e.elite ? 1.6 : 1);
// "×N" 글자는 수마다 한 번만 만든다(매 프레임 문자열을 새로 만들지 않게)
const thrBadgeText = [];
const thrBadge = n => thrBadgeText[n] || (thrBadgeText[n] = `×${n}`);

// 닫힌 도형의 둘레 누적 길이 [0, l1, l1+l2, ..., total]
function thrPerimeter(poly) {
  const n = poly.length;
  const cum = new Float32Array(n + 1);
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    cum[i + 1] = cum[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  return cum;
}
const thrAt = { x: 0, y: 0 };
function thrPointAt(poly, cum, s) {
  const n = poly.length;
  const to = clamp(s, 0, cum[n]);
  let i = 0;
  while (i < n - 1 && cum[i + 1] < to) i++;
  const a = poly[i];
  const b = poly[(i + 1) % n];
  const u = clamp((to - cum[i]) / (cum[i + 1] - cum[i] || 1e-6), 0, 1);
  thrAt.x = a.x + (b.x - a.x) * u;
  thrAt.y = a.y + (b.y - a.y) * u;
  return thrAt;
}
function thrPoly(c, poly, cx = 0, cy = 0, k = 1) {
  c.beginPath();
  for (let i = 0; i < poly.length; i++) {
    const x = cx + (poly[i].x - cx) * k;
    const y = cy + (poly[i].y - cy) * k;
    if (i) c.lineTo(x, y); else c.moveTo(x, y);
  }
  c.closePath();
}

export function createThreadFx({ ctx, camera, particles, strikes }) {
  let clock = 0;
  let nearK = 0; // 부드럽게 따라가는 near(0~1)
  let guideK = 0;
  let guideShape = null;
  const guideAt = { x: 0, y: 0, r: 0 }; // 점선 원 안내 자리(0.25초마다 바뀌는 무게중심을 부드럽게 따라간다)
  // 미리 보기 배지: 0.066초마다 갱신되는 값을 깜빡이지 않게 잠깐 붙잡고, 자리는 부드럽게 따라간다
  let badgeK = 0;
  let badgeN = 0;
  let badgeHold = 0;
  let badgePop = 0;
  const badge = { x: 0, y: 0, nx: 0, ny: 0 }; // 배지 자리, 이음매(닫을 점) 자리
  const snaps = []; // 끊어지는 실 { pts, t }
  const loops = []; // 닫힘 연출
  const rings = new Map(); // 큰 장판 id → { poly, cx, cy, r, reach, until, born, ended }
  const wraps = []; // 보스 감기
  const trail = []; // 실 + 지금 내 자리(그릴 때마다 다시 채운다)

  function reset() {
    nearK = 0;
    guideK = 0;
    guideShape = null;
    badgeK = 0;
    badgeN = 0;
    badgeHold = 0;
    badgePop = 0;
    snaps.length = 0;
    loops.length = 0;
    rings.clear();
    wraps.length = 0;
  }
  const silkTint = state => VX_FORGED[forgeLook(forgeStar(state, 'silk'))];
  const fieldColor = state => (state && taTint(state, 'blaze')) || VX_FORGED[state ? forgeLook(forgeStar(state, 'blaze')) : 0];

  // ── 사건 → 연출 ──
  function handle(event, state) {
    switch (event.type) {
      case 'loopClosed':
        closeLoop(event, state);
        return true;
      case 'emberRing':
        addRing(event);
        return true;
      case 'emberRingEnd': {
        const ring = rings.get(event.id);
        if (ring && !ring.ended) ring.ended = 0.35;
        return true;
      }
      case 'starBurst':
        strikes.strike(event.x, event.y, 120, 'light', { power: 1.4, dust: 8 });
        return true;
      case 'loopPull':
        return true;
      case 'bossWrapped': {
        const second = (event.count || 1) >= 2;
        wraps.push({ x: event.x, y: event.y - 44, t: 0, dur: second ? 0.7 : 0.5, second });
        strikes.strike(event.x, event.y - 44, second ? 96 : 72, 'light', { power: second ? 1.8 : 1.2, ground: false, dust: 4 });
        addTrauma(camera, second ? 0.5 : 0.3);
        return true;
      }
      case 'threadSnap': { // 하트 대신 실이 끊어졌다: 마디마다 끊어져 떨어진다
        const pts = event.points || [];
        if (pts.length >= 2) snaps.push({ pts, t: 0 });
        for (let i = 0; i < pts.length; i += 2) {
          const a = Math.random() * TAU;
          particles.spawn({ kind: 'spark', x: pts[i].x, y: pts[i].y, vx: Math.cos(a) * 110, vy: Math.sin(a) * 110 - 30, size: 2.2, life: 0.3, color: '#fff6d8' });
        }
        addTrauma(camera, 0.22);
        return true;
      }
      case 'threadCatch': { // v0.33 실이 탄을 막았다: 닿은 자리가 짧게 번쩍이고 조각이 튄다
        particles.spawn({ kind: 'ring', x: event.x, y: event.y, size: 4, endSize: 14, life: 0.18, color: '#fff0b8', width: 3.5 });
        particles.burst(event.x, event.y, 4, { kind: 'spark', color: '#fff6d8', speed: 130, life: 0.26, size: 2.2 });
        return true;
      }
      case 'threadShield':
        strikes.strike(event.x, event.y - 22, 34, 'light', { power: 0.6, ground: false, dust: 0 });
        return true;
      default:
        return false;
    }
  }

  function closeLoop(event, state) {
    const poly = event.poly && event.poly.length >= 3 ? event.poly : null;
    const chain = Math.max(1, event.chain || 1);
    const gold = Boolean(event.gold);
    const { cx, cy } = event;
    const r = Math.max(30, event.r || 60);
    const color = fieldColor(state);
    if (poly) loops.push({ poly, cum: thrPerimeter(poly), cx, cy, r, t: 0, color });
    strikes.strike(cx, cy, r * 0.9, color, { power: Math.min(2, 0.9 + 0.12 * chain + (gold ? 0.6 : 0)), dust: 8, ground: false, delay: 0.05 });
    if (chain >= 2) particles.spawn({ kind: 'text', text: `${chain}연속`, x: cx, y: cy - 8, size: 16 + Math.min(10, chain * 1.4), life: 1, color: chain >= 4 || gold ? '#ffd45a' : '#fff6d8', additive: false });
  }
  function addRing(event) {
    if (!event.poly || event.poly.length < 3) return;
    let reach = 0;
    for (const point of event.poly) reach = Math.max(reach, Math.hypot(point.x - event.cx, point.y - event.cy));
    rings.set(event.id, { id: event.id, poly: event.poly, cx: event.cx, cy: event.cy, r: event.r || reach * 0.8, reach, until: event.until, born: clock, ended: 0 });
  }

  // 원으로 쓰러뜨린 적 자리에 빛을 얹는다(처치 입자는 렌더러가 이미 그렸다)
  function onKill(event) {
    if (!THR_KILL_CAUSES.has(event.cause)) return false;
    particles.burst(event.x, event.y - 14, 3, { kind: 'spark', color: '#fff0b8', speed: 200, life: 0.3, size: 2.2 });
    return true;
  }

  // ── 갱신 ──
  function update(dt, state) {
    clock += dt;
    const th = state && state.thread;
    nearK += ((th ? th.near || 0 : 0) - nearK) * Math.min(1, dt * 18);
    const wantGuide = th && th.guide ? 1 : 0;
    if (wantGuide) {
      const g = th.guide;
      if (!guideShape) Object.assign(guideAt, { x: g.x, y: g.y, r: g.r });
      else {
        guideAt.x = damp(guideAt.x, g.x, 4, dt);
        guideAt.y = damp(guideAt.y, g.y, 4, dt);
        guideAt.r = damp(guideAt.r, g.r, 4, dt);
      }
      guideShape = guideAt;
    }
    guideK += (wantGuide - guideK) * Math.min(1, dt * 5);
    if (guideK < 0.01 && !wantGuide) guideShape = null;
    updateBadge(th && th.preview, state, dt);
    for (const [list, life] of [[snaps, 0.45], [loops, THR_LIFE]]) {
      for (let i = list.length - 1; i >= 0; i--) {
        list[i].t += dt;
        if (list[i].t > life) list.splice(i, 1);
      }
    }
    for (let i = wraps.length - 1; i >= 0; i--) {
      wraps[i].t += dt;
      if (wraps[i].t > wraps[i].dur) wraps.splice(i, 1);
    }
    // 큰 장판: 상태(thread.loops)에 남아 있는 것이 기준이다. 사건을 놓쳐도 그려지고, 시간이 다 되면 꺼진다
    const live = th && th.loops;
    if (live) for (const loop of live) if (!rings.has(loop.id) && loop.poly && loop.until != null) addRing(loop);
    for (const [id, ring] of rings) {
      if (ring.ended) {
        ring.ended -= dt;
        if (ring.ended <= 0) rings.delete(id);
      } else if ((ring.until != null && state && state.t >= ring.until) || (live && ring.born < clock - 0.3 && !live.some(loop => loop.id === id))) ring.ended = 0.35;
    }
  }
  // 배지는 닫을 이음매에서 내 반대쪽으로 비켜 위에 뜬다(나와 안에 든 적을 가리지 않게)
  function updateBadge(pv, state, dt) {
    if (pv && pv.count > 0 && state.phase === 'playing') {
      const pl = state.player;
      if (pv.count > badgeN || badgeK < 0.05) badgePop = 1;
      badgeN = pv.count;
      const d = Math.hypot(pv.x - pl.x, pv.y - pl.y) || 1;
      const tx = pv.x + ((pv.x - pl.x) / d) * 24;
      const ty = pv.y + ((pv.y - pl.y) / d) * 14 - 34;
      const fresh = badgeK < 0.05;
      badge.x = fresh ? tx : damp(badge.x, tx, 16, dt);
      badge.y = fresh ? ty : damp(badge.y, ty, 16, dt);
      badge.nx = fresh ? pv.x : damp(badge.nx, pv.x, 22, dt);
      badge.ny = fresh ? pv.y : damp(badge.ny, pv.y, 22, dt);
      badgeHold = 0.14;
    } else badgeHold -= dt;
    const want = badgeHold > 0 ? 1 : 0;
    badgeK += (want - badgeK) * Math.min(1, dt * (want ? 16 : 9));
    badgePop = Math.max(0, badgePop - dt * 6);
  }

  // ── 조명 ── 어둠 속에서도 길과 장판이 보이게 구멍을 낸다
  function addLights(lighting, state) {
    const th = state && state.thread;
    if (th && th.points && th.points.length > 1) {
      const pts = th.points;
      const n = pts.length;
      let last = -999;
      let used = 0;
      for (let i = 0; i < n && used < 14; i++) {
        const d = pts[i].d ?? i * 6;
        if (d - last < 44) continue;
        last = d;
        used++;
        lighting.add(pts[i].x, pts[i].y - 2, 46, 0.45 + 0.4 * (i / n));
      }
      if (th.sea) for (let i = 4; i < th.sea.points.length; i += 7) lighting.add(th.sea.points[i].x, th.sea.points[i].y - 2, 50, 0.7);
      if (nearK > 0.02 && th.nearX != null) lighting.add(th.nearX, th.nearY - 2, 70, 0.6 * nearK, '#ffd45a', 0.26 * nearK);
    }
    const color = vxPalette(fieldColor(state))[2];
    for (const ring of rings.values()) lighting.add(ring.cx, ring.cy - 4, ring.reach * 1.2, 0.85 * fieldK(ring, state), color, 0.12 * fieldK(ring, state));
  }

  // ── 인물 아래 ──
  function fieldK(ring, state) {
    if (ring.ended) return ring.ended / 0.35;
    const left = ring.until != null ? ring.until - state.t : 9;
    return Math.min(1, (clock - ring.born) / 0.18) * (left < 1.2 ? 0.45 + 0.55 * (left / 1.2) * (0.8 + 0.2 * Math.sin(clock * 30)) : 1);
  }
  // 원을 두른 자리의 큰 장판: 빛으로 뜬 레이스를 원 모양대로 자른다. 꽃밭으로 진화했으면 그 안의 풀과 꽃은 charFx가 심는다
  function drawField(ring, state) {
    const k = fieldK(ring, state);
    if (k <= 0.02) return;
    const color = fieldColor(state);
    const P = vxPalette(color);
    ctx.save();
    thrPoly(ctx, ring.poly);
    ctx.globalAlpha = 0.24 * k;
    ctx.fillStyle = P[2];
    ctx.fill();
    ctx.globalAlpha = 1;
    if (vxPlain(color)) {
      ctx.clip();
      chLace(ctx, ring.cx, ring.cy, ring.reach * 1.05, clock * 0.3 + ring.id, color, 0.85 * k);
    }
    ctx.restore();
    thrPoly(ctx, ring.poly);
    for (const [w, tone, q] of [[13, P[2], 0.3], [6, P[2], 0.95], [2.8, '#ffffff', 1]]) {
      ctx.globalAlpha = q * k;
      ctx.strokeStyle = tone;
      ctx.lineWidth = w;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function silkTrail(state) {
    const th = state.thread;
    trail.length = 0;
    for (const point of th.points) trail.push(point);
    trail.push(state.player);
    return trail;
  }
  const silkWidth = state => THR_WIDE * (state.thread.silkWidth || 1) * (nearK > 0.6 ? 1 + 0.2 * Math.sin(clock * 18) : 1);
  const silkShown = state => state.thread && state.thread.points && state.thread.points.length > 1 && !fusedEl(state, 'silk'); // 진화한 실(오로라)은 charFx.js
  function drawUnder(state) {
    if (!rings.size && !silkShown(state)) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const ring of rings.values()) drawField(ring, state);
    if (silkShown(state)) chThread(ctx, silkTrail(state), silkWidth(state), clock, silkTint(state));
    ctx.restore();
  }
  // v0.36 바다: 뱃머리에서 배로 뻗은 실(core/seaArms.js). 배 위로 걸리므로 조명 위에서 한 번에 그린다
  function drawSea(state) {
    const { sea } = state.thread;
    if (!sea || sea.points.length < 3 || !silkShown(state)) return;
    chThread(ctx, sea.points, silkWidth(state) * 0.92, clock, silkTint(state), 0.95);
    const tip = sea.points[sea.points.length - 1];
    lyStar(ctx, tip.x, tip.y, 10 + 3 * Math.sin(clock * 16), 0, clock * 1.4, 0.01);
  }

  // ── 조명 위 ──
  function drawWorld(state) {
    const th = state.thread;
    if (!th) return;
    const pl = state.player;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (silkShown(state)) chThread(ctx, silkTrail(state), silkWidth(state), clock, silkTint(state), 0.55, true);
    drawSea(state);
    // 닫힘 예고: 닫을 수 있는 점이 가까우면 나와 그 점 사이가 이어지고 이음매가 반짝인다
    if (nearK > 0.03 && th.nearX != null) {
      const { nearX: nx, nearY: ny } = th;
      const beat = 0.5 + 0.5 * Math.sin(clock * (10 + nearK * 10));
      for (const [w, tone, q] of [[5, '#ffc53a', 0.8], [1.8, '#fffbe0', 0.95]]) {
        ctx.globalAlpha = nearK * q;
        ctx.strokeStyle = tone;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(pl.x, pl.y);
        ctx.lineTo(nx, ny);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      lyHalo(ctx, nx, ny, 26 + 12 * beat, '#ffd45a', 0.5 * nearK);
      if (nearK > 0.4) lyStar(ctx, nx, ny, (7 + 3 * beat) * nearK, 0, clock * 0.3, 0.01);
    }
    drawPreview(th.preview, state);
    if (guideK > 0.02 && guideShape) drawGuide();
    ctx.restore();
  }
  // 점선 원 안내(한동안 원을 못 닫았을 때): 천천히 도는 점과 그 위를 달리는 화살촉
  function drawGuide() {
    const g = guideShape;
    const a = guideK * (0.55 + 0.12 * Math.sin(clock * 4));
    ctx.save();
    ctx.setLineDash([0.1, 11]);
    ctx.lineDashOffset = -clock * 14;
    ctx.lineWidth = 3.8;
    ctx.strokeStyle = '#fff6d8';
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(g.x, g.y, g.r, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    const sweep = clock * 2.4;
    for (const [w, tone, q] of [[5, '#ffd45a', 0.7], [2, '#ffffff', 0.95]]) {
      ctx.globalAlpha = q * guideK;
      ctx.strokeStyle = tone;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.r, sweep - 1.1, sweep);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const hx = g.x + Math.cos(sweep) * g.r;
    const hy = g.y + Math.sin(sweep) * g.r;
    lyHalo(ctx, hx, hy, 14, '#fff6d8', guideK * 0.9);
    pfArrowHead(ctx, hx, hy, -Math.sin(sweep), Math.cos(sweep), 0.9, guideK * 0.95);
    ctx.restore();
  }
  // 지금 닫으면 생길 원을 옅은 금빛으로 채우고, 안에 들 적의 몸에 테를 두른다
  function drawPreview(pv, state) {
    if (!pv || !pv.count) return;
    const beat = 0.5 + 0.5 * Math.sin(clock * 9);
    if (pv.poly && pv.poly.length >= 3) {
      thrPoly(ctx, pv.poly);
      ctx.globalAlpha = 0.09 + 0.05 * beat;
      ctx.fillStyle = '#ffd66e';
      ctx.fill();
    }
    ctx.beginPath();
    for (const e of state.enemies) {
      if (!e.inPreview || e.dead) continue;
      const body = MB_BODY[mobArtOf(e)] || MB_BODY.moth;
      const bs = thrBodyScale(e);
      const r = body[1] * bs + beat * 1.5;
      ctx.moveTo(e.x + r, e.y - body[0] * bs);
      ctx.arc(e.x, e.y - body[0] * bs, r, 0, TAU);
    }
    for (const [w, tone, q] of [[4.2, '#ffbe46', 0.5], [1.8, '#fff8d6', 0.9]]) {
      ctx.globalAlpha = q;
      ctx.strokeStyle = tone;
      ctx.lineWidth = w;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // ── 폭발 층 ──
  function drawFx() {
    if (!loops.length && !wraps.length && !snaps.length) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const L of loops) drawLoop(L);
    for (const w of wraps) drawWrap(w);
    for (const sn of snaps) drawSnap(sn);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  function drawLoop(L) {
    const { poly, t } = L;
    const P = vxPalette(L.color);
    if (t < 0.24) { // 안쪽이 하얗게 번쩍인다
      thrPoly(ctx, poly);
      ctx.globalAlpha = 0.62 * (1 - t / 0.24);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    if (t < THR_LAP) { // 빛이 둘레를 한 바퀴 돈다
      const total = L.cum[poly.length];
      const head = (total * t) / THR_LAP;
      for (const [w, tone, q] of [[16, P[2], 0.4], [8, P[3], 0.95], [4, '#ffffff', 1]]) {
        ctx.globalAlpha = q;
        ctx.strokeStyle = tone;
        ctx.lineWidth = w;
        ctx.beginPath();
        for (let i = 0; i <= 12; i++) {
          const q2 = thrPointAt(poly, L.cum, Math.max(0, head - total * 0.42 * (1 - i / 12)));
          if (i) ctx.lineTo(q2.x, q2.y); else ctx.moveTo(q2.x, q2.y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      const at = thrPointAt(poly, L.cum, head);
      lyStar(ctx, at.x, at.y, 14, 0, clock, 0.01);
      return;
    }
    // 한 바퀴 돈 뒤: 테가 밖으로 밀려 나가며 사라진다
    const k = (t - THR_LAP) / (THR_LIFE - THR_LAP);
    thrPoly(ctx, poly, L.cx, L.cy, 1 + 0.16 * easeOutCubic(k));
    for (const [w, tone, q] of [[15, P[2], 0.5], [6, '#ffffff', 1]]) {
      ctx.globalAlpha = q * (1 - k);
      ctx.strokeStyle = tone;
      ctx.lineWidth = w * (1 - k * 0.8);
      ctx.stroke();
    }
  }
  // 보스 감기: 빛 고리 셋이 보스 몸을 조인다
  function drawWrap(w) {
    const k = clamp(w.t / w.dur, 0, 1);
    const fade = 1 - k * k;
    const P = vxPalette('light');
    for (let i = 0; i < 3; i++) {
      const kk = clamp(k * 1.3 - i * 0.12, 0, 1);
      const rx = lerp(86, 28, easeOutCubic(kk));
      ctx.beginPath();
      ctx.ellipse(w.x, w.y + 26 - i * 28 + Math.sin(kk * 6 + i) * 2, rx, rx * 0.38, 0, 0, TAU);
      for (const [wide, tone, q] of [[w.second ? 17 : 13, P[2], 0.4], [w.second ? 8 : 6, P[2], 1], [w.second ? 4 : 3, '#ffffff', 1]]) {
        ctx.globalAlpha = q * fade;
        ctx.strokeStyle = tone;
        ctx.lineWidth = wide;
        ctx.stroke();
      }
    }
  }
  // 끊어지는 실: 마디마다 가운데로 줄어들며 아래로 떨어진다
  function drawSnap(sn) {
    const k = clamp(sn.t / 0.45, 0, 1);
    const shrink = 1 - 0.75 * k;
    ctx.beginPath();
    for (let i = 0; i < sn.pts.length - 1; i++) {
      const a = sn.pts[i];
      const b = sn.pts[i + 1];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 + 26 * k * k * (0.6 + 0.1 * ((i * 7) % 5));
      const hx = ((b.x - a.x) / 2) * shrink;
      const hy = ((b.y - a.y) / 2) * shrink;
      ctx.moveTo(mx - hx, my - hy);
      ctx.lineTo(mx + hx, my + hy);
    }
    for (const [w, tone, q] of [[7, '#ffc53a', 0.5], [2.6, '#ffffff', 0.95]]) {
      ctx.globalAlpha = q * (1 - k);
      ctx.strokeStyle = tone;
      ctx.lineWidth = w * (1 - k * 0.6);
      ctx.stroke();
    }
  }

  // ── 맨 위: 이음매 점과 "×N" 배지, 원 안내 글자(입자 · 적 위에 그려 언제나 읽힌다) ──
  function drawTop(state) {
    const th = state.thread;
    if (!th) return;
    if (guideK > 0.02 && guideShape && state.phase !== 'cards') { // 고르기 창 뒤로 비치지 않게
      // 글자는 원 아래. 아래쪽 안내 · 조이스틱 자리에 걸리면 원 위로 올린다
      const g = guideShape;
      const view = camera.viewW / 2 - 90;
      const below = g.y + g.r + 24;
      const ly = below <= camera.y + camera.viewH / 2 - 150 ? below : g.y - g.r - 22;
      const lx = clamp(g.x, camera.x - view, camera.x + view);
      const big = state.boss || state.director.midboss;
      const onFace = big && !big.dead && Math.abs(big.x - lx) < 120 && ly > big.y - 170 && ly < big.y + 40; // 보스 얼굴 위에는 글자를 얹지 않는다
      if (!onFace) pfLabel(ctx, '원을 그리세요', lx, ly, 19, guideK * (0.82 + 0.12 * Math.sin(clock * 4)));
    }
    if (badgeK <= 0.01 || badgeN <= 0) return;
    ctx.save();
    ctx.globalAlpha = badgeK;
    lyStar(ctx, badge.nx, badge.ny, 8 + 2 * Math.sin(clock * 9), 0, clock * 0.3, 0.01);
    // 어두운 알약 + 금빛 테 + 금빛 숫자. 수가 늘면 톡 커진다
    const text = thrBadge(badgeN);
    const size = (21 + Math.min(9, badgeN * 0.55)) * (1 + 0.3 * badgePop);
    const sprite = pfTextSprite(text, '#ffe08a', null, 0); // 글자 그림을 한 번만 굽는다(테두리는 알약이 맡는다)
    if (!sprite) ctx.font = pfFont(size);
    const w = sprite ? sprite.tw * size : ctx.measureText(text).width;
    const h = size * 1.12;
    const padX = size * 0.36;
    const view = camera.viewW / 2 - 8;
    const bx = clamp(badge.x, camera.x - view + w / 2 + padX, camera.x + view - w / 2 - padX);
    const by = badge.y;
    ctx.globalAlpha = 0.82 * badgeK;
    ctx.fillStyle = 'rgba(28,16,6,0.92)';
    ctx.beginPath();
    ctx.roundRect(bx - w / 2 - padX, by - h / 2, w + padX * 2, h, h / 2);
    ctx.fill();
    ctx.globalAlpha = badgeK;
    ctx.strokeStyle = '#ffd45a';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    if (sprite) ctx.drawImage(sprite.canvas, bx - (sprite.w * size) / 2, by + size * 0.04 - (sprite.h * size) / 2, sprite.w * size, sprite.h * size);
    else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffe08a';
      ctx.fillText(text, bx, by + size * 0.04);
    }
    ctx.restore();
  }

  return { reset, handle, update, addLights, drawUnder, drawWorld, drawFx, drawTop, onKill, killCauses: THR_KILL_CAUSES };
}
