// v0.34 갯마을의 떼와 바다에서 하는 일의 그림(규칙 core/shoreMobs.js · shorePacks.js · sail.js, 물은 shoreFx.js). shoreFx.js가 부른다.
//   날치 떼     물 밑의 검은 그늘 한 덩이 + 마리마다 위에서 본 몸(fishArt.js). 겨누면 날개를 펴고 앞에 물결이 달린다. 뛰면 물 위로 떠서 그림자를 남긴다
//   게 구멍     진흙 둔덕이 솟고 거품이 끓는다. 게가 그 자리에서 튀어나온다
//   게 행렬     줄마다 지나갈 쪽으로 흐르는 발자국
//   해파리 밭   솟기 전에 물 밑이 빛나고, 배에 탄 동안은 둘레에 닿으면 안 되는 고리가 뜬다
//   배 댈 자리  태운 사람이 있으면 등대 섬 둘레에 금빛 줄이 뜬다
// 층: drawUnder(땅 · 물 바로 위, 인물 아래) · drawFish(깊이 정렬 차례) · drawFishGlow(어둠 위 눈빛) · drawOverDark(어둠 위 줄)
import { SAIL, SHORE_MOBS } from '../core/config.js';
import { TAU, clamp, lerp } from '../core/math.js';
import { SHORE_ISLES } from '../core/shoreMap.js';
import { isleEdge } from '../core/tideField.js';
import { isOnScreen } from './camera.js';
import { glowSprite } from './particles.js';
import { vxHitState } from './vfxArt.js';

const PF_LIFT = 38; // 뛰어오른 날치가 뜨는 높이
const PF_CHIEF = 1.65; // 대장 날치의 크기(그림은 따로 굽는다: sprites fishChief)
const PF_LAY = 0.84; // 물에 누운 몸은 위아래로 조금 납작하다(땅이 비스듬히 보이는 만큼)
const PF_SPLASH = 10; // 한 프레임에 튀는 물보라의 수
const PF_STING = Object.freeze([44, 33]); // 배가 감전되는 자리(sailRam.js: 뱃전에서 44, 위아래는 짧다)

// 둥글게 번진 검은 그늘: 물 밑의 떼
let pfShade = null;
function pfShadeSprite() {
  if (pfShade) return pfShade;
  pfShade = document.createElement('canvas');
  pfShade.width = pfShade.height = 96;
  const g = pfShade.getContext('2d');
  const grad = g.createRadialGradient(48, 48, 6, 48, 48, 48);
  grad.addColorStop(0, 'rgba(6,14,38,0.9)');
  grad.addColorStop(0.55, 'rgba(6,14,38,0.56)');
  grad.addColorStop(1, 'rgba(6,14,38,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 96, 96);
  return pfShade;
}
// 게 구멍: 솟은 진흙 둔덕과 검은 구멍
let pfHole = null;
function pfHoleSprite() {
  if (pfHole) return pfHole;
  const px = 3;
  pfHole = document.createElement('canvas');
  pfHole.width = 76 * px;
  pfHole.height = 48 * px;
  const g = pfHole.getContext('2d');
  g.scale(px, px);
  g.translate(38, 25);
  const ring = (rx, ry, y, color, seed) => {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i <= 26; i++) {
      const a = (i / 26) * TAU;
      const k = 1 + 0.07 * Math.sin(a * 5 + seed) + 0.05 * Math.sin(a * 9 - seed);
      const x = Math.cos(a) * rx * k;
      const q = y + Math.sin(a) * ry * k;
      if (i) g.lineTo(x, q);
      else g.moveTo(x, q);
    }
    g.fill();
  };
  ring(33, 19.4, 2, 'rgba(18,10,26,0.62)', 1);
  ring(31, 17.6, 0, '#5d4c55', 2);
  ring(29, 15.6, -1.4, '#8d7871', 2);
  ring(24, 12.4, -2.4, '#b09a88', 3);
  ring(20.4, 10.6, -0.6, '#4a3844', 3);
  ring(18.4, 9, 0.6, '#150c1d', 4);
  // 파낸 흙덩이
  for (const [x, y, r] of [[-27, 8, 3.4], [-20, 13.4, 2.6], [25, 9.6, 3], [31, 2, 2.2], [9, 15.4, 2.6], [-32, -1, 2.2], [17, -12, 2]]) {
    g.fillStyle = '#2a1c28';
    g.beginPath();
    g.ellipse(x + 0.6, y + 1.2, r + 0.8, r * 0.76 + 0.8, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#9c867a';
    g.beginPath();
    g.ellipse(x, y, r, r * 0.76, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#c4b09c';
    g.beginPath();
    g.ellipse(x - r * 0.25, y - r * 0.3, r * 0.5, r * 0.34, 0, 0, TAU);
    g.fill();
  }
  return pfHole;
}
// 거품 한 알
let pfBubble = null;
function pfBubbleSprite() {
  if (pfBubble) return pfBubble;
  pfBubble = document.createElement('canvas');
  pfBubble.width = pfBubble.height = 40;
  const g = pfBubble.getContext('2d');
  g.scale(4, 4);
  g.fillStyle = 'rgba(214,240,244,0.55)';
  g.beginPath();
  g.arc(5, 5, 4, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(24,18,40,0.7)';
  g.lineWidth = 0.9;
  g.stroke();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(3.6, 3.4, 1.3, 0.9, -0.7, 0, TAU);
  g.fill();
  return pfBubble;
}
// 위에서 본 날치의 두 눈빛
let pfEyes = null;
function pfEyesSprite() {
  if (pfEyes) return pfEyes;
  const px = 4;
  pfEyes = document.createElement('canvas');
  pfEyes.width = 16 * px;
  pfEyes.height = 24 * px;
  const g = pfEyes.getContext('2d');
  g.scale(px, px);
  for (const s of [-1, 1]) {
    const y = 12 + s * 5.6;
    const halo = g.createRadialGradient(8, y, 0, 8, y, 5.6);
    halo.addColorStop(0, '#ffd23fcc');
    halo.addColorStop(0.45, '#ffb03a55');
    halo.addColorStop(1, '#ffb03a00');
    g.fillStyle = halo;
    g.fillRect(2, y - 6, 12, 12);
    g.fillStyle = '#ffe89a';
    g.beginPath();
    g.arc(8, y, 1.5, 0, TAU);
    g.fill();
  }
  return pfEyes;
}

// 배를 댈 자리: 등대 섬 물가에서 SAIL.dock만큼 바깥(sail.homeEdge와 같은 셈)
let pfDock = null;
function pfDockPath() {
  if (pfDock) return pfDock;
  const isle = SHORE_ISLES[0];
  pfDock = new Path2D();
  for (let i = 0; i <= 90; i++) {
    const a = (i / 90) * TAU;
    let r = isle.rx;
    for (let n = 0; n < 6; n++) r += SAIL.dock - isleEdge(isle, isle.x + Math.cos(a) * r, isle.y + Math.sin(a) * r);
    const x = isle.x + Math.cos(a) * r;
    const y = isle.y + Math.sin(a) * r;
    if (i) pfDock.lineTo(x, y);
    else pfDock.moveTo(x, y);
  }
  pfDock.closePath();
  return pfDock;
}

// colorOf() = 그 단계의 물빛 { foam, glint }
export function createPackFx({ ctx, camera, particles, sprites, colorOf }) {
  let clock = 0;
  let splashes = 0;
  let dock = 0; // 배 댈 자리 줄이 떠 있는 정도(0~1)
  let sting = 0; // 감전 고리가 떠 있는 정도(0~1)
  const swims = new WeakMap(); // 날치 → { p 헤엄 바퀴, a 보는 쪽, was, at }
  const pits = []; // 끓는 구멍 { x, y, t, warn, life }
  const lanes = []; // 게 행렬의 줄 { y, dir, t, life }

  function drops(x, y, n, power, dx = 0, dy = 0) {
    const C = colorOf();
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const v = (50 + Math.random() * 90) * power;
      particles.spawn({ kind: 'shard', x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 5, vx: Math.cos(a) * v + dx * 60 * power, vy: Math.sin(a) * v + dy * 40 * power, gravity: 330, drag: 0.6, size: 1.5 + Math.random() * 2, life: 0.4 + Math.random() * 0.2, color: Math.random() < 0.55 ? C.foam : C.glint, spin: 3, additive: false, alpha: 0.95 });
    }
  }
  function ripple(x, y, size, life = 0.45) {
    particles.spawn({ kind: 'ring', x, y, size: size * 0.35, endSize: size, life, color: colorOf().foam, width: 2.4, alpha: 0.7, additive: false });
  }

  function handle(event) {
    switch (event.type) {
      case 'fishLeap': // 떼가 한꺼번에 물을 박차고 오른다
        if (isOnScreen(camera, event.x, event.y, 60)) {
          drops(event.x, event.y, 6 + Math.min(8, event.n), 1.3, Math.cos(event.a), Math.sin(event.a));
          ripple(event.x, event.y, 44);
        }
        return true;
      case 'fishFlop':
        return true;
      case 'fishAim':
      case 'schoolCome':
        return true;
      case 'crabHole':
        pits.push({ x: event.x, y: event.y, t: 0, warn: event.dur, life: event.dur + event.n * SHORE_MOBS.hole.every + 1.3 });
        return true;
      case 'crabPop':
        for (let i = 0; i < 4; i++) particles.spawn({ kind: 'shard', x: event.x + (Math.random() - 0.5) * 10, y: event.y - 4, vx: (Math.random() - 0.5) * 130, vy: -90 - Math.random() * 90, gravity: 460, drag: 0.7, spin: 8, size: 1.8 + Math.random() * 1.8, life: 0.42, color: i % 2 ? '#9c867a' : '#5d4c55', additive: false });
        return true;
      case 'waveStart':
        if (event.kind === 'march' && event.lanes) for (const lane of event.lanes) lanes.push({ y: lane.y, dir: lane.dir, t: 0, life: 9 });
        return false;
      case 'bloom':
        return true;
      case 'eliteSpawn':
        if (event.look === 'fish') for (let variant = 0; variant < 3; variant++) for (let f = 0; f < 8; f++) sprites.prewarm('fishChief', f, { variant });
        return false;
      case 'shipSting': { // 배가 감전됐다: 뱃전을 타고 튀는 보랏빛 불꽃
        for (let i = 0; i < 16; i++) {
          const a = Math.random() * TAU;
          particles.spawn({ kind: 'spark', x: event.x, y: event.y - 14, vx: Math.cos(a) * (180 + Math.random() * 200), vy: Math.sin(a) * (140 + Math.random() * 150), size: 2.6, life: 0.32, color: i % 3 ? '#e2b8ff' : '#fff2ff', drag: 1.4 });
        }
        drops(event.x, event.y, 10, 1.4);
        ripple(event.x, event.y, 80, 0.5);
        return true;
      }
      case 'castaway':
        drops(event.x, event.y, 8, 0.8);
        ripple(event.x, event.y, 46, 0.8);
        return true;
      default:
        return false;
    }
  }

  function update(dt, state) {
    clock += dt;
    splashes = 0;
    for (const list of [pits, lanes]) {
      for (let i = list.length - 1; i >= 0; i--) {
        list[i].t += dt;
        if (list[i].t >= list[i].life) list.splice(i, 1);
      }
    }
    const sea = Boolean(state.sail && state.sail.on) && state.phase === 'playing';
    const riders = sea && state.line.length > 0;
    dock = clamp(dock + (riders ? dt * 3 : -dt * 4), 0, 1);
    sting = clamp(sting + (sea ? dt * 3 : -dt * 5), 0, 1);
    // 끓는 구멍의 거품
    if (dt > 0) {
      for (const pit of pits) {
        if (pit.t > pit.warn + 0.3 || Math.random() > dt * 26 || !isOnScreen(camera, pit.x, pit.y, 30)) continue;
        const a = Math.random() * TAU;
        particles.spawn({ kind: 'image', image: pfBubbleSprite(), x: pit.x + Math.cos(a) * 12, y: pit.y + Math.sin(a) * 5, vx: Math.cos(a) * 10, vy: -26 - Math.random() * 26, drag: 0.8, size: 1.6 + Math.random() * 2, endSize: 4 + Math.random() * 3, life: 0.38 + Math.random() * 0.2, additive: false });
      }
    }
  }

  // ── 인물 아래 ──
  function drawUnder(state) {
    // 게 행렬: 지나갈 줄을 따라 발자국이 흐른다
    if (lanes.length) {
      const halfW = camera.viewW / 2 + 30;
      ctx.fillStyle = '#1c1026';
      for (const lane of lanes) {
        if (!isOnScreen(camera, camera.x, lane.y, 30)) continue;
        const k = Math.min(1, lane.t * 3) * Math.min(1, (lane.life - lane.t) * 1.2);
        const gap = 46;
        const slide = ((clock * 128 * lane.dir) % gap + gap) % gap;
        for (let x = Math.floor((camera.x - halfW) / gap) * gap + slide; x < camera.x + halfW; x += gap) {
          ctx.globalAlpha = 0.34 * k;
          ctx.beginPath();
          for (const [ox, oy] of [[0, -9], [9, 0], [0, 9]]) { ctx.moveTo(x + (ox - 4) * lane.dir, lane.y + oy - 2.6); ctx.lineTo(x + (ox + 5) * lane.dir, lane.y + oy); ctx.lineTo(x + (ox - 4) * lane.dir, lane.y + oy + 2.6); }
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
    for (const pit of pits) {
      if (!isOnScreen(camera, pit.x, pit.y, 50)) continue;
      const grow = clamp(pit.t / (pit.warn * 0.55), 0, 1);
      const shake = pit.t < pit.warn ? Math.sin(clock * 46) * 1.2 * grow : 0;
      const s = (0.35 + 0.65 * (1 - (1 - grow) ** 3)) * (1 + 0.04 * Math.sin(clock * 22));
      ctx.globalAlpha = Math.min(1, pit.t * 6) * Math.min(1, (pit.life - pit.t) * 1.6);
      ctx.drawImage(pfHoleSprite(), pit.x - 38 * s + shake, pit.y - 25 * s, 76 * s, 48 * s);
    }
    ctx.globalAlpha = 1;
    const { schools } = state;
    if (schools) {
      const shade = pfShadeSprite();
      for (const school of schools) {
        if (!(school.left > 0) || !isOnScreen(camera, school.x, school.y, 130)) continue;
        const wide = 24 + 11 * Math.sqrt(school.left);
        // 물 밑의 떼는 검은 덩어리로 먼저 보인다. 뛰어오른 동안은 그늘이 옅어진다
        ctx.save();
        ctx.translate(school.x, school.y);
        ctx.scale(1, PF_LAY);
        ctx.rotate(school.a);
        ctx.globalAlpha = school.phase === 'leap' ? 0.22 : 0.44;
        ctx.drawImage(shade, -wide * 1.36, -wide, wide * 2.6, wide * 2);
        if (school.phase === 'aim') {
          // 겨눈 쪽으로 달려 나가는 물결 셋: 어디로 뛰어내릴지 물이 먼저 말한다
          const k = clamp(school.t / SHORE_MOBS.fish.warn, 0, 1);
          ctx.strokeStyle = colorOf().foam;
          ctx.lineCap = 'round';
          for (let i = 0; i < 3; i++) {
            const at = clamp(k * 1.7 - i * 0.24, 0, 1);
            if (at <= 0) continue;
            const x = wide * 0.7 + i * 46 + at * 26;
            const h = wide * (0.62 - i * 0.1);
            ctx.globalAlpha = Math.sin(Math.min(1, at) * Math.PI * 0.8) * (0.85 - i * 0.16);
            ctx.lineWidth = 4.4 - i * 0.7;
            ctx.beginPath();
            ctx.moveTo(x - 15, -h);
            ctx.quadraticCurveTo(x + 9, -h * 0.42, x + 11, 0);
            ctx.quadraticCurveTo(x + 9, h * 0.42, x - 15, h);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    // 물에 뜬 해파리 둘레의 감전 고리: 배로 건드리면 안 되는 자리
    if (sting > 0.02) {
      const [rx, ry] = PF_STING;
      ctx.lineCap = 'round';
      for (const jelly of state.enemies) {
        if (jelly.look !== 'jelly' || jelly.dead || !isOnScreen(camera, jelly.x, jelly.y, 60)) continue;
        const k = jelly.phase === 'rise' ? clamp(jelly.t / SHORE_MOBS.jelly.bloom.rise, 0, 1) : jelly.phase === 'sink' ? clamp(1 - jelly.t / 0.7, 0, 1) : jelly.phase === 'float' ? 1 : 0;
        if (k <= 0) continue;
        const beat = 0.5 + 0.5 * Math.sin(clock * 5 + jelly.id);
        ctx.globalAlpha = sting * k * (0.12 + 0.08 * beat);
        ctx.fillStyle = '#c77dff';
        ctx.beginPath();
        ctx.ellipse(jelly.x, jelly.y, rx * (0.6 + 0.4 * k), ry * (0.6 + 0.4 * k), 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = sting * k * (0.5 + 0.3 * beat);
        ctx.strokeStyle = '#e6c2ff';
        ctx.lineWidth = 2;
        ctx.setLineDash([11, 8]);
        ctx.lineDashOffset = -clock * 22;
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.globalAlpha = 1;
    }
  }

  // ── 날치 한 마리 ── fade = 물러나는 떼가 흐려지는 정도
  const fishOpts = { turn: 0, variant: 0, white: false, alpha: 1, flip: false };
  function drawFish(fish, t, fade) {
    const frozen = fish.frozenUntil > t;
    const hit = vxHitState(fish, clock);
    const s = fish.elite ? PF_CHIEF : 1;
    const jolt = frozen ? 0 : hit.push;
    const x = fish.x + hit.kx * 11 * jolt;
    const y = fish.y + hit.ky * 8 * jolt;
    let v = swims.get(fish);
    if (!v) {
      v = { p: ((fish.id || 0) * 0.37) % 1, a: fish.heading || 0, was: 'swim', at: clock, air: 0, pose: 0, s };
      swims.set(fish, v);
    }
    const dt = clamp(clock - v.at, 0, 0.1);
    v.at = clock;
    v.s = s;
    if (fish.burnUntil > t && Math.random() < 0.35) particles.spawn({ kind: 'spark', x: x + (Math.random() - 0.5) * 16, y: y - 6, vx: (Math.random() - 0.5) * 30, vy: -60 - Math.random() * 40, size: 2.2, life: 0.35, color: Math.random() < 0.5 ? '#ffb35c' : '#c9a2ff' });
    fishOpts.white = false;
    fishOpts.alpha = fade;
    if (fish.swim === 'flop') { // 물이 빠진 갯벌: 옆으로 누워 파닥인다
      if (v.was !== 'flop' && splashes < PF_SPLASH) { splashes++; drops(x, y, 3, 0.7); }
      v.was = 'flop';
      v.pose = 3;
      if (!frozen) v.p += dt * 1.5;
      v.air = fish.air * PF_LIFT;
      const wane = clamp((SHORE_MOBS.fish.flop * 0.95 - fish.flopT) / 1.4, 0.35, 1); // 말라 갈수록 잦아든다
      fishOpts.turn = v.p;
      fishOpts.variant = 0;
      fishOpts.flip = (fish.id || 0) % 2 === 1;
      fishOpts.scale = s;
      sprites.draw(ctx, 'fishFlop', x, y - v.air * wane, fishOpts);
      if (hit.white > 0.01) {
        fishOpts.white = true;
        fishOpts.alpha = hit.white * fade;
        sprites.draw(ctx, 'fishFlop', x, y - v.air * wane, fishOpts);
      }
      return;
    }
    fishOpts.flip = false;
    fishOpts.scale = 1;
    const { flare } = fish; // 등대 불길로 날아드는 중(flare.js)
    const pose = flare || fish.swim === 'leap' ? 2 : fish.swim === 'aim' ? 1 : 0;
    const want = flare ? Math.atan2(flare.y - fish.y, flare.x - fish.x) : fish.heading || 0;
    v.a += Math.atan2(Math.sin(want - v.a), Math.cos(want - v.a)) * Math.min(1, dt * 13);
    if (!frozen) v.p += dt * (pose === 2 ? 1.6 : pose === 1 ? 3.4 : 2.2);
    const air = flare ? 0.9 : fish.air || 0;
    v.air = air * PF_LIFT * (0.6 + 0.4 * s);
    v.pose = pose;
    // 물에 드는 순간의 물보라
    if (v.was === 'leap' && fish.swim !== 'leap' && splashes < PF_SPLASH && isOnScreen(camera, x, y, 20)) {
      splashes++;
      drops(x, y, fish.elite ? 10 : 3, fish.elite ? 1.2 : 0.8, Math.cos(v.a) * 0.6, Math.sin(v.a) * 0.6);
      if (splashes % 3 === 1) ripple(x, y, 20 * s, 0.4);
    }
    v.was = fish.swim;
    if (pose === 2) sprites.shade(ctx, x, y, (15 - air * 3) * s, 0.36 * fade);
    const shake = pose === 1 && !frozen ? Math.sin(clock * 62 + (fish.id || 0)) * 1.1 : 0;
    const lay = PF_LAY + (1 - PF_LAY) * Math.min(1, air * 1.6);
    const grow = 1 + air * 0.16 + 0.12 * hit.bend;
    ctx.save();
    ctx.translate(x + shake, y - v.air);
    ctx.scale(grow, lay * (1 + air * 0.16 - 0.16 * hit.bend));
    ctx.rotate(v.a + (pose === 0 ? Math.sin(clock * 2.3 + (fish.id || 0) * 1.7) * 0.09 : 0));
    fishOpts.turn = v.p;
    fishOpts.variant = pose;
    fishOpts.alpha = fade * (pose === 0 ? 0.9 : 1);
    const sheet = fish.elite ? 'fishChief' : 'fish';
    sprites.draw(ctx, sheet, 0, 0, fishOpts);
    if (hit.white > 0.01) {
      fishOpts.white = true;
      fishOpts.alpha = hit.white * fade;
      sprites.draw(ctx, sheet, 0, 0, fishOpts);
    }
    ctx.restore();
  }

  // ── 어둠 위의 눈빛 ── 렌더러 drawEyes의 '더하기' 합성 안에서 부른다
  function drawFishGlow(fish, t, fade) {
    const v = swims.get(fish);
    if (!v || v.at !== clock) return;
    const s = v.s;
    const x = fish.x;
    const y = fish.y - v.air;
    if (v.pose === 3) {
      const eye = glowSprite('#ffd23f', 32);
      const side = (fish.id || 0) % 2 === 1 ? -1 : 1;
      ctx.globalAlpha = 0.8 * fade;
      ctx.drawImage(eye, x + side * 14 * s - 5 * s, y - 13 * s - 5 * s, 10 * s, 10 * s);
      ctx.globalAlpha = 1;
      return;
    }
    if (fish.flare) { // 불길로 날아드는 몸에 불꼬리가 늘어진다
      const flame = glowSprite('#ffa040', 32);
      for (let k = 5; k >= 1; k--) {
        const size = 27 - k * 3.5;
        ctx.globalAlpha = 0.66 - k * 0.1;
        ctx.drawImage(flame, x - Math.cos(v.a) * k * 8 - size / 2, y - Math.sin(v.a) * k * 8 - size / 2, size, size);
      }
    }
    if (v.pose === 1) {
      const glow = glowSprite('#ff9a4a', 64);
      ctx.globalAlpha = 0.34 * fade;
      ctx.drawImage(glow, x - 25 * s, y - 25 * s, 50 * s, 50 * s);
    }
    if (fish.sleep > 0) { ctx.globalAlpha = 1; return; }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s * (PF_LAY + (1 - PF_LAY) * Math.min(1, v.air / PF_LIFT)));
    ctx.rotate(v.a);
    ctx.globalAlpha = (v.pose === 0 ? 0.78 : 1) * fade;
    ctx.drawImage(pfEyesSprite(), 2, -12, 16, 24);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ── 어둠 위 ── 태운 사람이 있으면 배를 댈 자리(등대 섬 물가)에 금빛 줄이 돈다
  function drawOverDark(state, k) {
    if (dock <= 0.02) return;
    const isle = SHORE_ISLES[0];
    if (!isOnScreen(camera, isle.x, isle.y, 330)) return;
    const near = clamp(1 - (isleEdge(isle, state.player.x, state.player.y) - SAIL.dock) / 320, 0, 1);
    const beat = 0.5 + 0.5 * Math.sin(clock * lerp(3, 7, near));
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#ffd45a';
    ctx.globalAlpha = k * dock * (0.1 + 0.12 * near * beat);
    ctx.lineWidth = 15;
    ctx.stroke(pfDockPath());
    ctx.globalAlpha = k * dock * (0.5 + 0.35 * near);
    ctx.lineWidth = 3;
    ctx.setLineDash([16, 13]);
    ctx.lineDashOffset = -clock * 20;
    ctx.stroke(pfDockPath());
    ctx.restore();
  }

  return {
    reset() { pits.length = 0; lanes.length = 0; dock = 0; sting = 0; },
    handle,
    update,
    drawUnder,
    drawFish,
    drawFishGlow,
    drawOverDark,
    // 대장 왕관이 얹힐 높이(뜬 만큼 따라간다)
    fishLift: fish => { const v = swims.get(fish); return v ? v.air : 0; },
    // 미리 굽기: 날치 세 자세와 파닥이는 모습
    warm(steps) {
      for (const white of [false, true]) {
        for (let variant = 0; variant < 3; variant++) for (let f = 0; f < steps; f++) sprites.prewarm('fish', f, { variant, white });
        for (const flip of [false, true]) for (let f = 0; f < 4; f++) sprites.prewarm('fishFlop', f, { variant: 0, flip, white });
      }
      sprites.prewarm(() => { pfShadeSprite(); pfHoleSprite(); pfBubbleSprite(); pfEyesSprite(); pfDockPath(); });
    },
  };
}
