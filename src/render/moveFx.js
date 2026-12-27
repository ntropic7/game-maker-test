// v0.33 보스 특기를 그린다(움직임 core/bossMoves.js · core/bossSpecial.js). 설계 docs/design/afterlight-v033-road-and-bosses.md §2
// 예고는 모두 같은 빨강(VX_FOE)이고 모양이 곧 맞는 자리다: 띠 = 구르는 그림자, 휜 띠 = 그네, 가는 줄 = 거미줄, 끊긴 고리 = 땅이 갈라지는 자리(끊긴 데가 빠져나갈 틈), 부채꼴 = 휘두르는 자리.
// 갯마을 보스의 몸과 볼거리(긴 몸 · 다리 · 던진 집게 · 거품)는 shoreBossFx.js가 그리고, 여기서는 그 예고만 그린다.
// 보스마다 단계의 표시를 둘레에 두른다(잎 · 별 · 어둠 · 불티): 같은 보스라도 나타나는 순간 어느 단계인지 보인다.
// 인터페이스(renderer.js): reset · handle(event, state) → 이 모듈만 쓰는 사건이면 true · update(dt, state) · addLights(lighting, state)
//   · warm(step) · drawUnder(state)(땅) · drawWorld(state)(몸 위) · drawTele(state, blinkOn)(맨 위 예고) · hidesPlayer(state). 상태는 읽기만 한다.
import { BOSS_SPECIAL } from '../core/config.js';
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { arcAt, arcEase, inCone } from '../core/bossMoves.js';
import { stepInfo } from '../core/difficulty.js';
import { addTrauma, isOnScreen } from './camera.js';
import { BA_R, baPose, baPoseSeen, drawBossBody } from './bossArt.js';
import { mbDrawBurr } from './mobArt.js';
import { glowSprite } from './particles.js';
import { VX_FOE } from './vfxArt.js';

const MF_FALL = 0.55; // 밤송이가 하늘에서 떨어지는 시간
const MF_BURR_REACH = 118; // 십자 예고선의 길이(가시가 나는 거리보다 조금 짧게)

// ── 굽는 그림 ──
let mfBurrCache = null;
function mfBurr() {
  if (mfBurrCache) return mfBurrCache;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 144;
  const g = canvas.getContext('2d');
  g.scale(3, 3);
  g.translate(24, 41);
  mbDrawBurr(g, 1, 0);
  mfBurrCache = canvas;
  return canvas;
}
// 그림자 밤송이: 왕밤송이 그림을 밤빛으로 물들이고 눈만 붉게 남긴다
let mfShadeCache = null;
function mfShade() {
  if (mfShadeCache) return mfShadeCache;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 400;
  const g = canvas.getContext('2d');
  g.translate(200, 332);
  g.scale(2, 2);
  drawBossBody(g, 'kingBurr', baPose({ shadow: 0, open: 1, roll: 0.0001 }));
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(30,14,64,0.8)';
  g.fillRect(0, 0, 400, 400);
  g.globalCompositeOperation = 'source-over';
  mfShadeCache = canvas;
  return canvas;
}
// 바람 칼날: 붉은 초승달(날아가는 쪽이 +x)
let mfBladeCache = null;
function mfBlade() {
  if (mfBladeCache) return mfBladeCache;
  const canvas = document.createElement('canvas');
  canvas.width = 132;
  canvas.height = 168;
  const g = canvas.getContext('2d');
  g.scale(3, 3);
  g.translate(16, 28);
  const moon = grow => {
    g.beginPath();
    g.moveTo(-8 - grow, -23 - grow * 1.6);
    g.quadraticCurveTo(24 + grow * 1.4, 0, -8 - grow, 23 + grow * 1.6);
    g.quadraticCurveTo(7 - grow * 1.6, 0, -8 - grow, -23 - grow * 1.6);
    g.closePath();
  };
  moon(2.6);
  g.fillStyle = '#2a0410';
  g.fill();
  moon(0);
  g.fillStyle = '#f0313a';
  g.fill();
  g.beginPath();
  g.moveTo(-5, -15);
  g.quadraticCurveTo(16.5, 0, -5, 15);
  g.quadraticCurveTo(10.5, 0, -5, -15);
  g.closePath();
  g.fillStyle = '#ffd3c4';
  g.fill();
  mfBladeCache = canvas;
  return canvas;
}
const MF_LEAF = Object.freeze(['#e9a64e', '#b9cf6a', '#d9824a', '#8fbf72', '#e9a64e']);

export function createMoveFx({ ctx, camera, particles }) {
  let clock = 0;
  let tosses = []; // 밤송이를 하늘로 뿜는 순간 { x, y, t, n }
  const near = (x, y, r) => isOnScreen(camera, x, y, r);

  function reset() {
    tosses = [];
  }
  function handle(event) {
    const { x, y } = event;
    switch (event.type) {
      case 'burrToss':
        tosses.push({ x, y, t: 0, n: event.n });
        addTrauma(camera, 0.16);
        particles.burst(x, y, 9, { kind: 'shard', color: '#7a4a26', speed: 230, life: 0.6, size: 2.8, gravity: 420, spin: 9, additive: false });
        return true;
      case 'moveRing':
        if (event.kind !== 'quake') return true; // 이무기의 몸은 땅을 가르지 않는다
        addTrauma(camera, 0.5);
        particles.burst(x, y, 18, { kind: 'shard', color: '#5a4038', speed: 290, life: 0.7, size: 3.4, gravity: 520, spin: 9, additive: false });
        particles.burst(x, y, 10, { kind: 'smoke', color: 'rgba(70,50,44,0.5)', speed: 210, life: 0.6, size: 11, endSize: 26, additive: false });
        return true;
      case 'moveGo':
        if (event.kind === 'shadowRoll') particles.burst(x, y - 24, 8, { kind: 'smoke', color: 'rgba(48,26,92,0.5)', speed: 120, life: 0.5, size: 12, endSize: 26, additive: false });
        else if (event.kind === 'webSnap' && near(x, y, 260)) particles.burst(x, y, 2, { kind: 'dot', color: '#eef1ff', speed: 90, life: 0.4, size: 1.8 });
        return true;
      case 'windBlade':
        particles.burst(x + Math.cos(event.a) * 60, y - 20 + Math.sin(event.a) * 60, 6, { kind: 'smoke', color: 'rgba(224,255,240,0.32)', speed: 150, life: 0.35, size: 8, endSize: 20 });
        return true;
      case 'moveWarn':
      case 'bossSpecial':
        return true;
      default:
        return false;
    }
  }

  function update(dt, state) {
    clock += dt;
    for (let i = tosses.length - 1; i >= 0; i--) if ((tosses[i].t += dt) > 0.6) tosses.splice(i, 1);
    const moves = state && state.moves;
    if (!moves) return;
    for (const lane of moves.lanes) {
      if (lane.kind !== 'shadowRoll' || !lane.on || Math.random() > dt * 34) continue;
      const at = lane.u * lane.len;
      particles.spawn({ kind: 'smoke', x: lane.x + lane.dx * at + (Math.random() - 0.5) * 50, y: lane.y + lane.dy * at, vx: -lane.dx * 60, vy: -20, size: 12, endSize: 30, life: 0.5, color: 'rgba(48,26,92,0.45)', additive: false });
    }
    // 갈라지는 땅에서 튀는 돌
    for (const ring of moves.rings) {
      if (!ring.on || ring.kind !== 'quake' || ring.r > ring.r1) continue;
      for (let i = 0; i < 2; i++) {
        const a = mfSolid(ring, Math.random());
        const x = ring.x + Math.cos(a) * ring.r;
        const y = ring.y + Math.sin(a) * ring.r;
        if (near(x, y, 20)) particles.spawn({ kind: 'shard', x, y, vx: Math.cos(a) * 70, vy: -150 - Math.random() * 120, gravity: 640, size: 2 + Math.random() * 2.4, life: 0.45, spin: 8, color: Math.random() < 0.5 ? '#6a4a40' : '#ff7a4a', additive: false });
      }
    }
  }
  // 고리에서 틈이 아닌 곳의 각(q 0~1)
  function mfSolid(ring, q) {
    const n = ring.gaps.length;
    const k = Math.floor(q * n);
    const from = ring.gaps[k] + ring.gap;
    return from + (q * n - k) * (TAU / n - ring.gap * 2);
  }
  const bossesOf = state => {
    const out = [];
    const mb = state.director && state.director.midboss;
    if (mb && !mb.dead) out.push(mb);
    if (state.boss && state.boss.state !== 'dead') out.push(state.boss);
    return out;
  };

  function addLights(lighting, state) {
    const { moves } = state;
    if (moves) {
      for (const ring of moves.rings) {
        if (!ring.on || ring.kind !== 'quake') continue;
        for (let i = 0; i < 9; i++) {
          const a = mfSolid(ring, (i + 0.5) / 9);
          const x = ring.x + Math.cos(a) * ring.r;
          const y = ring.y + Math.sin(a) * ring.r;
          if (near(x, y, 60)) lighting.add(x, y, 70, 0.6, '#ff8a5a', 0.16);
        }
      }
      for (const arc of moves.arcs) if (arc.on && arc.kind === 'queenSwing') lighting.add(arc.x, arc.y - 40, 130, 0.7);
      for (const lane of moves.lanes) if (lane.kind === 'shadowRoll' && lane.on) lighting.add(lane.x + lane.dx * lane.u * lane.len, lane.y + lane.dy * lane.u * lane.len - 24, 90, 0.5, '#b89cff', 0.2);
    }
    for (const shot of state.enemyShots) if (shot.kind === 'blade') lighting.add(shot.x, shot.y, 46, 0.6);
    for (const hazard of state.hazards) if (hazard.kind === 'burrDrop' && !hazard.resolved) lighting.add(hazard.x, hazard.y, hazard.r + 30, 0.5);
  }

  // ── 땅: 갈라지며 퍼지는 고리(인물보다 먼저). 땅이 쩍 벌어지고 그 위로 바위가 솟는다. 끊긴 데가 빠져나갈 틈 ──
  const mfRough = (ring, i) => {
    const q = Math.sin((ring.id % 97) * 3.7 + i * 12.9) * 43758.5;
    return q - Math.floor(q);
  };
  function drawUnder(state) {
    const { moves } = state;
    if (!moves || !moves.rings.length) return;
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    for (const ring of moves.rings) {
      if (!ring.on || ring.kind !== 'quake') continue;
      const fade = clamp((ring.r1 - ring.r) / 90, 0, 1);
      const n = ring.gaps.length;
      const wide = TAU / n - ring.gap * 2;
      const points = Math.max(8, Math.round((wide * ring.r) / 26));
      const arcBand = (w, color, alpha) => {
        ctx.globalAlpha = fade * alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        mfRingPath(ring, ring.r);
        ctx.stroke();
      };
      // 달아오른 땅 → 쩍 갈라진 금(가운데가 밝다)
      arcBand(ring.band + 22, '#ff2a30', 0.2);
      arcBand(ring.band + 6, '#2a070c', 0.62);
      ctx.beginPath();
      for (let k = 0; k < n; k++) {
        const from = ring.gaps[k] + ring.gap;
        for (let i = 0; i <= points; i++) {
          const a = from + (i / points) * wide;
          const r = ring.r + (mfRough(ring, i * 3 + k * 61) - 0.5) * ring.band * 0.62;
          const x = ring.x + Math.cos(a) * r;
          const y = ring.y + Math.sin(a) * r;
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
      }
      ctx.globalAlpha = fade;
      for (const [w, color] of [[11, '#e0241f'], [6, '#ff7a35'], [2.4, '#fff0c4']]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.stroke();
      }
      // 솟은 돌: 크기와 기울기가 제각각이고 서로 떨어져 있다
      const rocks = Math.round((wide * ring.r) / 30);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#1a0a10';
      for (let k = 0; k < n; k++) {
        for (let i = 0; i < rocks; i++) {
          const q = mfRough(ring, i * 5 + k * 31);
          const big = i % 3 === 1 ? 1.35 : i % 3 ? 0.7 : 1;
          const a = ring.gaps[k] + ring.gap + ((i + 0.2 + q * 0.6) / rocks) * wide;
          const out = i % 2 ? 10 : -5;
          const x = ring.x + Math.cos(a) * (ring.r + out);
          const y = ring.y + Math.sin(a) * (ring.r + out);
          if (!near(x, y, 40)) continue;
          const h = (13 + 11 * q) * big;
          const w = (7 + 4 * mfRough(ring, i * 7 + k * 17)) * big;
          const lean = Math.cos(a) * 7 + (q - 0.5) * 9; // 바깥으로 밀려 기운다
          ctx.fillStyle = '#6d5560';
          ctx.beginPath();
          ctx.moveTo(x - w, y + 2);
          ctx.lineTo(x - w * 0.7 + lean, y - h * 0.72);
          ctx.lineTo(x + w * 0.1 + lean, y - h);
          ctx.lineTo(x + w * 0.8 + lean * 0.6, y - h * 0.5);
          ctx.lineTo(x + w, y + 3);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#9b7f86';
          ctx.beginPath();
          ctx.moveTo(x - w * 0.7 + lean, y - h * 0.72);
          ctx.lineTo(x + w * 0.1 + lean, y - h);
          ctx.lineTo(x + w * 0.8 + lean * 0.6, y - h * 0.5);
          ctx.lineTo(x + lean * 0.7, y - h * 0.48);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(x - w, y + 2);
          ctx.lineTo(x - w * 0.7 + lean, y - h * 0.72);
          ctx.lineTo(x + w * 0.1 + lean, y - h);
          ctx.lineTo(x + w * 0.8 + lean * 0.6, y - h * 0.5);
          ctx.lineTo(x + w, y + 3);
          ctx.closePath();
          ctx.stroke();
          ctx.fillStyle = '#ff5a30';
          ctx.fillRect(x - w * 0.7, y, w * 1.4, 2.6);
        }
      }
    }
    ctx.restore();
  }
  function mfRingPath(ring, r) {
    const n = ring.gaps.length;
    for (let i = 0; i < n; i++) {
      const from = ring.gaps[i] + ring.gap;
      const to = ring.gaps[i] - ring.gap + TAU / n;
      ctx.moveTo(ring.x + Math.cos(from) * r, ring.y + Math.sin(from) * r);
      ctx.arc(ring.x, ring.y, r, from, to);
    }
  }

  // ── 몸 위: 구르는 그림자 · 그네 줄 · 떨어지는 밤송이 · 바람 칼날 · 보스의 단계 표시 ──
  function drawWorld(state) {
    const { moves } = state;
    for (const b of bossesOf(state)) drawMark(state, b);
    if (moves) {
      for (const lane of moves.lanes) if (lane.kind === 'shadowRoll') drawShade(state, lane);
      for (const arc of moves.arcs) if (arc.kind === 'queenSwing') drawRope(state, arc);
      for (const lane of moves.lanes) if (lane.kind === 'webSnap' && lane.on) drawSnap(state, lane);
    }
    drawBurrs(state);
    drawBlades(state);
    drawGale(state);
  }
  function drawShade(state, lane) {
    const wait = clamp((state.t - lane.at) / 0.4, 0, 1);
    const at = lane.u * lane.len;
    const x = lane.x + lane.dx * at + (lane.on ? 0 : Math.sin(clock * 60 + lane.id) * 2.6);
    const y = lane.y + lane.dy * at;
    if (!near(x, y, 120)) return;
    const s = (lane.half / BA_R.kingBurr) * (0.6 + 0.4 * easeOutCubic(wait));
    const fade = Math.min(wait, lane.on ? clamp((1 - lane.u) / 0.12, 0, 1) : 1);
    ctx.save();
    ctx.globalAlpha = 0.4 * fade;
    ctx.fillStyle = '#0a0420';
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 60 * s, 17 * s, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.9 * fade;
    ctx.translate(x, y - 66 * s - (lane.on ? Math.abs(Math.sin(at * 0.03)) * 7 : 0));
    ctx.rotate(lane.on ? (lane.dx < 0 ? -1 : 1) * at * 0.022 : 0);
    ctx.drawImage(mfShade(), -100 * s, -100 * s, 200 * s, 200 * s);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.95 * fade;
    for (const side of [-1, 1]) ctx.drawImage(glowSprite('#ff3f42', 64), side * 19 * s - 15 * s, -10 * s - 15 * s, 30 * s, 30 * s);
    ctx.restore();
  }
  // 왕거미가 매달린 줄: 화면 위에서 배 끝까지
  function drawRope(state, arc) {
    const queen = state.director && state.director.midboss;
    if (!queen || queen.dead || !queen.sp) return;
    const p = baPoseSeen(queen);
    const x = p ? p.x : queen.x;
    const y = queen.y - (queen.sp.alt || 0) - 150;
    ctx.save();
    ctx.lineCap = 'round';
    for (const [w, color, a] of [[5, 'rgba(12,8,28,0.6)', 1], [2.4, '#eef1ff', 0.95]]) {
      ctx.globalAlpha = a;
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(arc.px, arc.py - 220);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    ctx.restore();
  }
  // 거미줄이 팽팽해지는 순간: 희게 번쩍이고 떨다가 끊어진다
  function drawSnap(state, lane) {
    const k = clamp((state.t - lane.go) / 0.22, 0, 1);
    const x1 = lane.x + lane.dx * lane.len;
    const y1 = lane.y + lane.dy * lane.len;
    const bow = Math.sin(clock * 90 + lane.id) * 7 * (1 - k);
    ctx.save();
    ctx.lineCap = 'round';
    for (const [w, color, a] of [[9 - 4 * k, 'rgba(255,90,96,0.9)', 0.55], [4.6 - 3 * k, '#ffffff', 1]]) {
      ctx.globalAlpha = a * (1 - k * k);
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(lane.x, lane.y);
      ctx.quadraticCurveTo((lane.x + x1) / 2 - lane.dy * bow, (lane.y + y1) / 2 + lane.dx * bow, x1, y1);
      ctx.stroke();
    }
    ctx.restore();
  }
  // 밤송이 비: 입에서 솟은 밤송이가 하늘로 사라졌다가 원 안으로 떨어진다
  function drawBurrs(state) {
    const art = mfBurr();
    for (const toss of tosses) {
      const k = toss.t / 0.6;
      for (let i = 0; i < toss.n; i++) {
        const a = ((i + 0.5) / toss.n - 0.5) * 1.5;
        const x = toss.x + Math.sin(a) * 200 * k;
        const y = toss.y - 520 * k * (1.2 - 0.2 * k);
        ctx.globalAlpha = 1 - k * k;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(k * 9 + i);
        ctx.drawImage(art, -22, -22, 44, 44);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    for (const hazard of state.hazards) {
      if (hazard.kind !== 'burrDrop' || hazard.resolved) continue;
      const left = hazard.dur - hazard.t;
      if (left > MF_FALL || !near(hazard.x, hazard.y, 300)) continue;
      const k = 1 - left / MF_FALL;
      ctx.save();
      ctx.translate(hazard.x, hazard.y - 14 - 460 * (1 - k * k));
      ctx.rotate(hazard.id + k * 5);
      ctx.drawImage(art, -26, -26, 52, 52);
      ctx.restore();
    }
  }
  function drawBlades(state) {
    const art = mfBlade();
    for (const shot of state.enemyShots) {
      if (shot.kind !== 'blade' || !near(shot.x, shot.y, 40)) continue;
      const s = (shot.r / 11) * Math.min(1, 0.5 + (2.8 - shot.life) * 3);
      ctx.save();
      ctx.globalAlpha = clamp(shot.life / 0.25, 0, 1);
      ctx.translate(shot.x, shot.y);
      ctx.rotate(Math.atan2(shot.vy, shot.vx));
      ctx.drawImage(art, -16 * s, -28 * s, 44 * s, 56 * s);
      ctx.restore();
    }
  }
  // 날갯바람: 보스에게서 바깥으로 흐르는 바람결(내가 밀리는 까닭)
  function drawGale(state) {
    const { boss } = state;
    if (!boss || !boss.sp || boss.sp.id !== 'wings' || !(boss.sp.k > 0)) return;
    const { k } = boss.sp;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#d8fff0';
    ctx.lineWidth = 2.6;
    ctx.globalAlpha = 0.42 * k;
    ctx.beginPath();
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + Math.sin(i * 7.3) * 0.1;
      const q = (clock * (1.1 + (i % 4) * 0.16) + i * 0.37) % 1;
      const r = 90 + 430 * q;
      const len = 46 * (1 - q) + 16;
      const c = Math.cos(a);
      const n = Math.sin(a);
      ctx.moveTo(boss.x + c * r, boss.y - 24 + n * r);
      ctx.lineTo(boss.x + c * (r + len), boss.y - 24 + n * (r + len));
    }
    ctx.stroke();
    ctx.restore();
  }

  // ── 단계 표시: 2 도는 잎과 바람결 · 3 박힌 별 · 4 피어오르는 어둠 · 5 붉은 불티 ──
  function drawMark(state, b) {
    const step = stepInfo(state).n;
    if (step < 2 || b.guest || !near(b.x, b.y, 160)) return;
    const p = baPoseSeen(b);
    const alt = p ? p.alt : 0;
    if (alt > 420 || (p && p.sink > 0.4)) return;
    const wide = b.radius * 1.5;
    const cy = b.y - b.radius * 1.15 - alt;
    ctx.save();
    if (step === 2) {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#d8fff0';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 2; i++) {
        const a = clock * 3.4 + i * Math.PI;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.ellipse(b.x, cy + 22 - i * 26, wide, wide * 0.3, 0, a, a + 1.5);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 5; i++) {
        const a = clock * 3 + (i / 5) * TAU;
        if (Math.sin(a) < -0.35) continue; // 몸 뒤로 돌아간 잎
        const x = b.x + Math.cos(a) * wide * 1.04;
        const y = cy + Math.sin(a) * wide * 0.32 + Math.sin(clock * 2 + i * 2) * 22;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(clock * 4 + i);
        ctx.fillStyle = MF_LEAF[i];
        ctx.strokeStyle = 'rgba(20,14,10,0.7)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-8, 0);
        ctx.quadraticCurveTo(0, -7, 8, 0);
        ctx.quadraticCurveTo(0, 7, -8, 0);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    } else if (step === 3) {
      ctx.lineJoin = 'round';
      for (let i = 0; i < 4; i++) {
        const a = clock * 1.1 + (i / 4) * TAU;
        const x = b.x + Math.cos(a) * wide * 0.98;
        const y = cy + Math.sin(a) * wide * 0.36 - 8;
        const front = Math.sin(a) > -0.35;
        if (!front) continue;
        const r = 8 + 1.6 * Math.sin(clock * 6 + i * 2);
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.6;
        ctx.drawImage(glowSprite('#c9b4ff', 64), x - 20, y - 20, 40, 40);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#fff4c8';
        ctx.strokeStyle = '#2f1c5a';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let j = 0; j < 10; j++) {
          const q = (j / 10) * TAU - Math.PI / 2 + clock * 0.8;
          const rr = j % 2 ? r * 0.46 : r;
          ctx.lineTo(x + Math.cos(q) * rr, y + Math.sin(q) * rr);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
      }
    } else if (step === 4) {
      const puff = glowSprite('#1c0f3c', 128);
      for (let i = 0; i < 6; i++) {
        const q = (clock * 0.42 + i / 6) % 1;
        const x = b.x + Math.sin(i * 2.4 + clock * 0.7) * wide * 0.9;
        const y = b.y + 8 - q * b.radius * 2.3 - alt;
        const r = 34 + 26 * q;
        ctx.globalAlpha = 0.62 * Math.sin(q * Math.PI);
        ctx.drawImage(puff, x - r, y - r, r * 2, r * 2);
      }
    } else {
      ctx.globalCompositeOperation = 'screen';
      const ember = glowSprite('#ff6a3a', 64);
      for (let i = 0; i < 9; i++) {
        const q = (clock * 0.6 + i / 9) % 1;
        const x = b.x + Math.sin(i * 1.9 + clock) * wide;
        const y = b.y - q * b.radius * 3 - alt;
        const r = 7 * (1 - q) + 2;
        ctx.globalAlpha = 0.9 * (1 - q);
        ctx.drawImage(ember, x - r, y - r, r * 2, r * 2);
      }
    }
    ctx.restore();
  }

  // ── 맨 위: 예고 ──
  function drawTele(state, blinkOn) {
    const { moves } = state;
    for (const hazard of state.hazards) if (hazard.kind === 'burrDrop' && !hazard.resolved) teleCross(hazard, blinkOn);
    if (state.boss && state.boss.sp && state.boss.sp.id === 'wings') teleWings(state.boss, blinkOn);
    if (!moves) return;
    ctx.save();
    for (const lane of moves.lanes) {
      if (lane.on && !lane.run) continue;
      if (lane.kind === 'webSnap') teleThread(state, lane, blinkOn);
      else if (lane.spin) teleSpin(state, lane, blinkOn);
      else teleLane(state, lane, blinkOn);
    }
    for (const cone of moves.cones) if (!cone.on) teleCone(state, cone, blinkOn);
    for (const arc of moves.arcs) {
      if (arc.R2) teleOval(state, arc, blinkOn);
      else teleArc(state, arc, blinkOn);
    }
    for (const ring of moves.rings) if (!ring.on) teleRing(state, ring, blinkOn);
    for (const mover of moves.movers) teleMover(state, mover, blinkOn);
    ctx.restore();
  }
  const mfK = (state, item) => clamp((state.t - item.at) / (item.go - item.at), 0, 1);
  const mfHot = (state, item, blinkOn) => item.go - state.t < 0.3 && blinkOn;
  // 떨어질 자리에서 가시가 튈 네 방향
  function teleCross(hazard, blinkOn) {
    if (!near(hazard.x, hazard.y, 160)) return;
    const k = clamp(hazard.t / hazard.dur, 0, 1);
    const hot = hazard.dur - hazard.t < 0.3 && blinkOn;
    const r1 = hazard.r + MF_BURR_REACH * easeOutCubic(k);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < hazard.spines; i++) {
      const a = hazard.aim + (i / hazard.spines) * TAU;
      ctx.moveTo(hazard.x + Math.cos(a) * hazard.r, hazard.y + Math.sin(a) * hazard.r);
      ctx.lineTo(hazard.x + Math.cos(a) * r1, hazard.y + Math.sin(a) * r1);
    }
    ctx.strokeStyle = 'rgba(30,6,6,0.5)';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = hot ? VX_FOE.hot : VX_FOE.line;
    ctx.globalAlpha = hot ? 1 : 0.4 + 0.5 * k;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();
  }
  // 첫 칼날 부채가 날아갈 길
  function teleWings(boss, blinkOn) {
    const { sp } = boss;
    if (sp.aim === null) return; // 다음 칼날의 방향이 아직 굳지 않았다
    const k = clamp(1 - (sp.next - sp.t) / (sp.n ? BOSS_SPECIAL.wings.lock : 1), 0, 1);
    const hot = sp.next - sp.t < 0.3 && blinkOn;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < sp.fan; i++) {
      const a = sp.aim + (i - (sp.fan - 1) / 2) * BOSS_SPECIAL.wings.spread;
      const r1 = 80 + 190 * easeOutCubic(k);
      ctx.moveTo(boss.x + Math.cos(a) * 74, boss.y - 20 + Math.sin(a) * 74);
      ctx.lineTo(boss.x + Math.cos(a) * r1, boss.y - 20 + Math.sin(a) * r1);
    }
    ctx.strokeStyle = 'rgba(30,6,6,0.5)';
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = hot ? VX_FOE.hot : VX_FOE.line;
    ctx.globalAlpha = hot ? 1 : 0.4 + 0.5 * k;
    ctx.lineWidth = 4.6;
    ctx.stroke();
    ctx.restore();
  }
  function teleLane(state, lane, blinkOn) {
    const k = lane.on ? 1 : mfK(state, lane);
    const hot = !lane.on && mfHot(state, lane, blinkOn);
    // 이미 지나간 자리는 지운다. 되돌아오는 몸은 돌아온 만큼 안전하다
    let from = 0;
    let to = lane.len;
    if (lane.on) {
      // 긴 몸이 지나는 동안은 몸이 곧 위험한 자리다: 머리 앞만 칠한다
      if (lane.back) { if (lane.u > 0.56) to = lane.pos; } else from = clamp(lane.pos, 0, lane.len);
    }
    if (to - from < 1) return;
    ctx.save();
    ctx.translate(lane.x, lane.y);
    ctx.rotate(lane.a);
    ctx.globalAlpha = lane.on ? 0.6 : 1;
    ctx.fillStyle = VX_FOE.area;
    ctx.fillRect(from, -lane.half, to - from, lane.half * 2);
    ctx.fillStyle = hot ? VX_FOE.fillHot : VX_FOE.fill;
    if (lane.kind === 'beam') ctx.fillRect(0, -lane.half * k, to, lane.half * 2 * k); // 빛줄기는 가운데에서 굵어진다
    else ctx.fillRect(from, -lane.half, Math.max(0, to * k - from), lane.half * 2);
    ctx.strokeStyle = VX_FOE.ink;
    ctx.lineWidth = 6;
    ctx.strokeRect(from, -lane.half, to - from, lane.half * 2);
    ctx.strokeStyle = hot ? VX_FOE.hot : VX_FOE.line;
    ctx.lineWidth = 2.8;
    ctx.strokeRect(from, -lane.half, to - from, lane.half * 2);
    if (!lane.on && lane.kind !== 'beam') {
      ctx.fillStyle = hot ? VX_FOE.hot : VX_FOE.arrow;
      // 되돌아오는 띠: 위쪽은 가는 화살표, 아래쪽은 오는 화살표
      const apart = lane.back ? lane.half * 0.46 : 0;
      for (let i = 1; i <= 3; i++) {
        mfArrow(lane.len * (i / 4), -apart, 0);
        if (apart) mfArrow(lane.len * (i / 4 - 0.1), apart, Math.PI);
      }
    }
    ctx.restore();
  }
  // 도는 다리: 띠와, 어느 쪽으로 도는지 보이는 앞자락
  function teleSpin(state, lane, blinkOn) {
    const k = lane.on ? 1 : mfK(state, lane);
    const hot = !lane.on && mfHot(state, lane, blinkOn);
    const dir = Math.sign(lane.spin);
    const r0 = lane.r0 || 0;
    ctx.save();
    ctx.translate(lane.x, lane.y);
    ctx.rotate(lane.a);
    ctx.fillStyle = VX_FOE.area;
    ctx.globalAlpha = lane.on ? 0.75 : 1;
    ctx.beginPath();
    ctx.arc(0, 0, lane.len, 0, dir * 0.4, dir < 0);
    ctx.arc(0, 0, r0, dir * 0.4, 0, dir > 0);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    // 돌기 시작하면 다리가 곧 위험한 자리다: 앞자락과 화살표만 남긴다
    if (!lane.on) {
      ctx.fillStyle = hot ? VX_FOE.fillHot : VX_FOE.fill;
      ctx.fillRect(r0, -lane.half, (lane.len - r0) * k, lane.half * 2);
    }
    if (!lane.on) for (const [w, color] of [[6, VX_FOE.ink], [2.8, hot ? VX_FOE.hot : VX_FOE.line]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.strokeRect(r0, -lane.half, lane.len - r0, lane.half * 2);
    }
    ctx.fillStyle = hot ? VX_FOE.hot : VX_FOE.arrow;
    for (let i = 1; i <= 3; i++) {
      const r = r0 + (lane.len - r0) * (i / 3.4);
      const a = dir * (0.17 + 0.06 * Math.sin(clock * 7));
      mfArrow(Math.cos(a) * r, Math.sin(a) * r, a + (dir * Math.PI) / 2);
    }
    ctx.restore();
  }
  // 부채꼴: 안쪽에서 바깥으로 차오른다. 차례를 기다리는 것(다리 휩쓸기)은 옅게 보인다
  function teleCone(state, cone, blinkOn) {
    const left = cone.go - state.t;
    const warn = Math.min(cone.go - cone.at, 1.15);
    const k = clamp(1 - left / warn, 0, 1);
    const hot = left < 0.3 && blinkOn;
    const wedge = (r0, r1) => {
      ctx.beginPath();
      ctx.arc(cone.x, cone.y, r1, cone.a - cone.half, cone.a + cone.half);
      ctx.arc(cone.x, cone.y, r0, cone.a + cone.half, cone.a - cone.half, true);
      ctx.closePath();
    };
    ctx.globalAlpha = left > warn ? 0.34 : 1;
    ctx.lineJoin = 'round';
    ctx.fillStyle = VX_FOE.area;
    wedge(cone.r0, cone.r1);
    ctx.fill();
    if (left > warn) { ctx.globalAlpha = 1; return; }
    ctx.strokeStyle = VX_FOE.ink;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = hot ? VX_FOE.hot : VX_FOE.line;
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.fillStyle = hot ? VX_FOE.fillHot : VX_FOE.fill;
    wedge(cone.r0, cone.r0 + (cone.r1 - cone.r0) * k);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // 타원 길(던진 집게): 갔다가 돌아오는 고리 모양의 띠. 지나간 자리는 지운다
  const ovalAt = { x: 0, y: 0 };
  const ovalNext = { x: 0, y: 0 };
  function ovalPath(arc, from, to, off) {
    const n = 44;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const u = from + ((to - from) * i) / n;
      arcAt(arc, Math.min(u, 0.995), ovalAt);
      arcAt(arc, Math.min(u, 0.995) + 0.005, ovalNext);
      const dx = ovalNext.x - ovalAt.x;
      const dy = ovalNext.y - ovalAt.y;
      const d = Math.hypot(dx, dy) || 1;
      ctx.lineTo(ovalAt.x - (dy / d) * off, ovalAt.y + (dx / d) * off);
    }
  }
  function teleOval(state, arc, blinkOn) {
    const k = arc.on ? 1 : mfK(state, arc);
    const hot = !arc.on && mfHot(state, arc, blinkOn);
    const from = arc.on ? arc.u : 0;
    if (from > 0.98) return;
    ctx.globalAlpha = arc.on ? 0.6 : 1;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    ctx.lineWidth = arc.half * 2;
    ctx.strokeStyle = VX_FOE.area;
    ovalPath(arc, from, 1, 0);
    ctx.stroke();
    if (k > 0.02) {
      ctx.strokeStyle = hot ? VX_FOE.fillHot : VX_FOE.fill;
      ovalPath(arc, from, arc.on ? 1 : k, 0);
      ctx.stroke();
    }
    for (const off of [-arc.half, arc.half]) {
      ovalPath(arc, from, 1, off);
      ctx.lineWidth = 6;
      ctx.strokeStyle = VX_FOE.ink;
      ctx.stroke();
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = hot ? VX_FOE.hot : VX_FOE.line;
      ctx.stroke();
    }
    if (!arc.on) {
      ctx.fillStyle = hot ? VX_FOE.hot : VX_FOE.arrow;
      for (let i = 1; i <= 6; i++) {
        arcAt(arc, i / 7, ovalAt);
        arcAt(arc, i / 7 + 0.01, ovalNext);
        mfArrow(ovalAt.x, ovalAt.y, Math.atan2(ovalNext.y - ovalAt.y, ovalNext.x - ovalAt.x));
      }
    }
    ctx.globalAlpha = 1;
  }
  // 떠도는 것: 거품은 흘러갈 쪽을, 물기둥은 발밑의 빨간 원을 보인다
  function teleMover(state, mover, blinkOn) {
    if (!near(mover.x, mover.y, 120)) return;
    const k = mover.on ? 1 : mfK(state, mover);
    const hot = !mover.on && mfHot(state, mover, blinkOn);
    const color = hot ? VX_FOE.hot : VX_FOE.line;
    ctx.globalAlpha = 1;
    if (mover.kind !== 'bubble') {
      ctx.beginPath();
      ctx.arc(mover.x, mover.y, mover.r, 0, TAU);
      ctx.fillStyle = VX_FOE.area;
      ctx.fill();
      ctx.strokeStyle = VX_FOE.ink;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.8;
      ctx.stroke();
      if (!mover.on) {
        ctx.beginPath();
        ctx.arc(mover.x, mover.y, mover.r * k, 0, TAU);
        ctx.fillStyle = hot ? VX_FOE.fillHot : VX_FOE.fill;
        ctx.fill();
      }
      return;
    }
    if (mover.on) return;
    ctx.lineCap = 'round';
    const from = mover.r + 8;
    const to = from + 70 * easeOutCubic(k);
    const c = Math.cos(mover.a);
    const n = Math.sin(mover.a);
    ctx.beginPath();
    ctx.moveTo(mover.x + c * from, mover.y - 8 + n * from);
    ctx.lineTo(mover.x + c * to, mover.y - 8 + n * to);
    ctx.strokeStyle = 'rgba(30,6,6,0.5)';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = color;
    mfArrow(mover.x + c * to, mover.y - 8 + n * to, mover.a);
  }
  function mfArrow(x, y, a) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-4, -12);
    ctx.lineTo(-4, 12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  function teleThread(state, lane, blinkOn) {
    const k = mfK(state, lane);
    const hot = mfHot(state, lane, blinkOn);
    const grow = easeOutCubic(clamp(k / 0.35, 0, 1)) * 0.5;
    const mx = lane.x + (lane.dx * lane.len) / 2;
    const my = lane.y + (lane.dy * lane.len) / 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mx - lane.dx * lane.len * grow, my - lane.dy * lane.len * grow);
    ctx.lineTo(mx + lane.dx * lane.len * grow, my + lane.dy * lane.len * grow);
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = 'rgba(30,6,6,0.8)';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.globalAlpha = hot ? 1 : 0.45 + 0.5 * k;
    ctx.strokeStyle = hot ? VX_FOE.hot : VX_FOE.line;
    ctx.lineWidth = hot ? 4 : 2 + 1.6 * k;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  function teleArc(state, arc, blinkOn) {
    const k = arc.on ? 1 : mfK(state, arc);
    const hot = !arc.on && mfHot(state, arc, blinkOn);
    const back = arc.a1 < arc.a0;
    const from = arc.on ? arc.a0 + (arc.a1 - arc.a0) * arcEase(arc.u) : arc.a0;
    const line = (r, to) => {
      ctx.beginPath();
      ctx.arc(arc.px, arc.py, r, from, to, back);
    };
    ctx.globalAlpha = arc.on ? 0.6 : 1;
    ctx.lineCap = 'butt';
    ctx.lineWidth = arc.half * 2;
    ctx.strokeStyle = VX_FOE.area;
    line(arc.R, arc.a1);
    ctx.stroke();
    ctx.strokeStyle = hot ? VX_FOE.fillHot : VX_FOE.fill;
    if (k > 0.01) {
      line(arc.R, arc.on ? arc.a1 : arc.a0 + (arc.a1 - arc.a0) * k);
      ctx.stroke();
    }
    for (const [w, color] of [[6, VX_FOE.ink], [2.8, hot ? VX_FOE.hot : VX_FOE.line]]) {
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      for (const r of [arc.R - arc.half, arc.R + arc.half]) {
        line(r, arc.a1);
        ctx.stroke();
      }
    }
    if (!arc.on) {
      ctx.fillStyle = hot ? VX_FOE.hot : VX_FOE.arrow;
      for (let i = 1; i <= 3; i++) {
        const a = arc.a0 + (arc.a1 - arc.a0) * (i / 4);
        mfArrow(arc.px + Math.cos(a) * arc.R, arc.py + Math.sin(a) * arc.R, a + (back ? -1 : 1) * (Math.PI / 2));
      }
    }
    ctx.globalAlpha = 1;
  }
  // 고리가 퍼질 자리: 몸 둘레의 띠(다른 예고와 같은 붉은 채움 + 테)와, 틈이 어디로 열리는지 보이는 옅은 고리 셋
  function teleRing(state, ring, blinkOn) {
    const k = mfK(state, ring);
    const hot = mfHot(state, ring, blinkOn);
    const pass = (r, w, color, alpha) => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      mfRingPath(ring, r);
      ctx.stroke();
    };
    ctx.lineCap = 'butt';
    for (let i = 3; i > 0; i--) {
      const seen = clamp(k * 2.4 - i * 0.42, 0, 1);
      const r = ring.r0 + (ring.speed < 0 ? -1 : 1) * i * 62; // 좁아지는 고리(이무기의 몸)는 안쪽으로
      if (seen <= 0) continue;
      pass(r, 7, VX_FOE.ink, seen * (0.34 - i * 0.05));
      pass(r, 3.4, hot ? VX_FOE.hot : VX_FOE.line, seen * (0.62 - i * 0.1));
    }
    const half = ring.band * 0.6;
    pass(ring.r0, half * 2, VX_FOE.fill, 1);
    pass(ring.r0, half * 2 * k, hot ? VX_FOE.fillHot : VX_FOE.fill, 1);
    for (const [w, color] of [[6, VX_FOE.ink], [2.8, hot ? VX_FOE.hot : VX_FOE.line]]) {
      pass(ring.r0 - half, w, color, 1);
      pass(ring.r0 + half, w, color, 1);
    }
    ctx.globalAlpha = 1;
  }

  // 피오가 띠 안에 있으면 맨 위에 실루엣을 한 번 더 그린다(고리는 인물 아래에 그려 가리지 않는다)
  function hidesPlayer(state) {
    const { moves, player } = state;
    if (!moves) return false;
    for (const lane of moves.lanes) {
      if (lane.on && !lane.run) continue;
      const x = player.x - lane.x;
      const y = player.y - lane.y;
      const along = x * lane.dx + y * lane.dy;
      if (along > -10 && along < lane.len + 10 && Math.abs(y * lane.dx - x * lane.dy) < lane.half + 12) return true;
    }
    for (const cone of moves.cones) if (!cone.on && inCone(cone, player.x, player.y, 12)) return true;
    return moves.arcs.some(arc => {
      const x = player.x - arc.px;
      const y = player.y - arc.py;
      if (!arc.R2) return Math.abs(Math.hypot(x, y) - arc.R) < arc.half + 12;
      const c = Math.cos(arc.rot || 0);
      const n = Math.sin(arc.rot || 0);
      return Math.abs(Math.hypot((x * c + y * n) / arc.R, (y * c - x * n) / arc.R2) - 1) * Math.min(arc.R, arc.R2) < arc.half + 12;
    });
  }

  // 처음 쓰는 순간 굽느라 멈칫하지 않게 판 앞머리에 구워 둔다(그림자 밤송이는 4 · 5단계에만 나온다)
  const warm = step => {
    mfBurr();
    mfBlade();
    if (step >= 4) mfShade();
  };
  return { reset, handle, update, addLights, drawUnder, drawWorld, drawTele, hidesPlayer, warm };
}
