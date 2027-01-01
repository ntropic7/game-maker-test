// v0.27 보스 연출(설계 docs/design/afterlight-v027-embers.md §3): 등장 · 처치 · 전투 카메라 · 되찾은 불씨.
// 그리기 값만 바꾼다(코어 상태는 읽기만). 등장: main.js가 사건(midbossSpawn · bossArrive)에서 intro()를 부르면 판을 멈추고(holding())
// 이 시간표가 흐른다 — 어두워지며 카메라가 보스로 간다 → 불씨와 눈만 보이는 몸이 나타난다 → 포효(이름) → 돌아온다. 탭하면 skip().
// 처치: 사건 midbossKilled · bossDefeated → 몸이 떨리며 빛이 새고(판은 멈춘다) → 터진다 → 삼켰던 불씨가 떠올라 주인공에게 날아온다.
// 봇 · 빨리 감기 · 디버그(muted)에서는 등장을 건너뛰고 처치는 바로 터진다.
// 소리 · 이름표는 drain()이 돌려주는 신호({ type, kind })를 main.js가 읽어 붙인다(여기서는 부르지 않는다).
import { TAU, clamp, lerp, easeOutCubic, easeInCubic, easeInOutSine } from '../core/math.js';
import { glowSprite } from './particles.js';
import { addTrauma, addFlash } from './camera.js';
import { VX_BOOM_FIT, vxBoomFrames } from './vfxArt.js';
import { BA_R, BA_TOP, BA_CORE, baPose, baPoseFor, drawBossBody, drawBossGlow } from './bossArt.js';

// 등장 시간(초): pan 카메라 이동, reveal 어둠 속 등장, hold 포효 뒤 이름 읽기, out 돌아오기. 처음 만난 보스는 길게, 다시 만나면 짧게
export const BS_INTRO = Object.freeze({
  long: Object.freeze({ pan: 0.5, reveal: 1.3, hold: 1.8, out: 0.45 }),
  short: Object.freeze({ pan: 0.35, reveal: 0.72, hold: 1.08, out: 0.35 }),
});
// 처치 시간(초): shake 떨림(판 멈춤), rise 불씨가 떠오름, fly 주인공에게 날아옴
// 처치: 떨림(shake) → 터짐 · 불씨가 솟음(rise) → 주인공에게 날아감(fly). back = 터진 뒤 카메라가 주인공에게 돌아오는 시간(그동안도 판은 멈춰 있다)
export const BS_DEATH = Object.freeze({ shake: 1.0, back: 0.42, rise: 0.75, fly: 0.62, tail: 0.5 });
const BS_FIGHT_ZOOM = 0.9; // 보스전 동안 카메라가 이만큼 물러난다(큰 몸과 넓은 싸움터)
const BS_WIDTH = Object.freeze({ kingBurr: 230, queenSpider: 316, beetle: 262, kingCrab: 330, kingOcto: 300, imugi: 330 }); // 그림 폭(1배): 등장 때 화면에 꽉 차게
const BS_LAST = Object.freeze({ queenSpider: 'spread', kingOcto: 'raise', imugi: 'rear' }); // 쓰러지며 떨 때의 자세
// 터질 때 튀는 조각 둘과 불꽃의 색
const BS_BITS = Object.freeze({
  kingBurr: Object.freeze(['#7a6a34', '#4c3f1a', '#ffb43c']), queenSpider: Object.freeze(['#3a2b58', '#e0a84a', '#b48aff']), beetle: Object.freeze(['#542832', '#ffb27a', 'fire']),
  kingCrab: Object.freeze(['#a8734e', '#f6d9a0', 'fire']), kingOcto: Object.freeze(['#7a3560', '#f2c6d2', '#ff9ad0']), imugi: Object.freeze(['#33452c', '#d2dc88', 'fire']),
});

// 불씨 하나(되찾은 것 · 떠다니는 것 · 새벽에 등대로 들어가는 것이 같은 그림). r = 불꽃 반지름
export function bsDrawEmber(g, x, y, r, time, alpha = 1) {
  if (alpha <= 0.01) return;
  const was = g.globalCompositeOperation;
  const base = g.globalAlpha;
  g.globalCompositeOperation = 'screen';
  const flick = 1 + Math.sin(time * 11) * 0.07 + Math.sin(time * 23.7) * 0.05;
  g.globalAlpha = base * alpha * 0.55;
  const halo = r * 4.4 * flick;
  g.drawImage(glowSprite('#ff9a3a', 128), x - halo, y - halo, halo * 2, halo * 2);
  g.globalAlpha = base * alpha;
  g.fillStyle = '#ff8a2a';
  bsFlame(g, x, y, r * flick, time);
  g.fillStyle = '#ffd060';
  bsFlame(g, x, y + r * 0.16, r * 0.68 * flick, time + 0.4);
  g.fillStyle = '#fffbe6';
  bsFlame(g, x, y + r * 0.3, r * 0.36, time + 0.9);
  g.globalAlpha = base;
  g.globalCompositeOperation = was;
}
function bsFlame(g, x, y, r, time) {
  const w = Math.sin(time * 9) * r * 0.16;
  g.beginPath();
  g.moveTo(x + w, y - r * 1.75);
  g.quadraticCurveTo(x + r * 0.5, y - r * 0.9, x + r * 0.88, y - r * 0.1);
  g.quadraticCurveTo(x + r * 1.02, y + r * 0.86, x, y + r);
  g.quadraticCurveTo(x - r * 1.02, y + r * 0.86, x - r * 0.88, y - r * 0.1);
  g.quadraticCurveTo(x - r * 0.62, y - r * 0.72, x - r * 0.34, y - r * 0.9);
  g.quadraticCurveTo(x - r * 0.2, y - r * 1.1, x + w, y - r * 1.75);
  g.closePath();
  g.fill();
}
// 몸에서 새는 빛줄기(더하기 합성): 삼각 줄기 count개가 rot에서 돌며 뻗는다
function bsRays(g, x, y, count, length, half, rot, alpha, inner, outer) {
  if (alpha <= 0.01) return;
  const base = g.globalAlpha;
  g.globalAlpha = base * Math.min(1, alpha);
  const grad = g.createRadialGradient(x, y, 4, x, y, length);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.beginPath();
  for (let i = 0; i < count; i++) {
    const a = rot + (i / count) * TAU + Math.sin(i * 7.3) * 0.22;
    const len = length * (0.72 + 0.28 * Math.sin(i * 3.1 + rot * 5));
    const w = half * (0.7 + 0.5 * Math.sin(i * 5.7));
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a - w) * len, y + Math.sin(a - w) * len);
    g.lineTo(x + Math.cos(a + w) * len, y + Math.sin(a + w) * len);
    g.closePath();
  }
  g.fill();
  g.globalAlpha = base;
}

export function createBossStage({ ctx, camera, particles }) {
  let clock = 0;
  let intro = null; // { kind, e, x, y, s, t, tm, fired }
  let death = null; // { kind, x, y, s, t, pose, n, quick, fired, ex, ey }
  let landed = new WeakSet(); // 등장 연출을 마친 보스: 코어의 enter(내려앉기 시간) 동안 다시 떨어지지 않는다
  let fight = 0; // 전투 카메라 0 → 1
  let muted = false;
  let reduce = false;
  let wet = null; // v0.35 바다의 보스: 먼지와 진흙 대신 물이 솟는다. wet(x, y, n, power)
  let waiting = null; // 등장을 기다리는 보스(카드 창이 닫히면 시작한다): 그때까지 보이지 않는다
  let gained = 0; // 주인공 둘레를 도는 불씨 수(날아와 닿은 것만)
  let home = null; // 새벽에 등대로 돌아가는 불씨 { x, y(등실), t, n, in(들어간 수) }
  const out = [];
  const cueNow = { alt: 0, sink: 0, eyes: 1, heat: 1, open: 0, mode: 'still', k: 0, sx: 1, sy: 1, dy: 0, lean: 0, shadow: 1, walk: 0, go: 0 };
  const hidden = { ...cueNow, alt: 6000, eyes: 0, heat: 0, shadow: 0 };
  const viewNow = { on: false, follow: 0, x: 0, y: 0, zoom: 1, dark: 0, fight: 1, lean: 0 };

  function reset() {
    intro = null;
    death = null;
    landed = new WeakSet();
    fight = 0;
    gained = 0;
    home = null;
    waiting = null;
    out.length = 0;
  }
  const signal = (type, kind, extra) => out.push(extra ? { type, kind, ...extra } : { type, kind });

  // ── 등장 ──
  const bsSize = (kind, e) => e.artSize || (e.radius || BA_R[kind]) / BA_R[kind];
  function startIntro(kind, e, long) {
    waiting = null;
    if (muted || !BA_R[kind]) return false;
    const s = bsSize(kind, e);
    intro = { kind, e, x: e.x, y: e.y, s, t: 0, tm: long ? BS_INTRO.long : BS_INTRO.short, fired: 0, long };
    signal('introStart', kind, { long });
    return true;
  }
  function introEnd() {
    if (!intro) return;
    landed.add(intro.e);
    signal('introEnd', intro.kind);
    intro = null;
  }
  // 탭: 아직 어둠 속이면 포효로, 포효 뒤면 끝으로
  function skip() {
    if (!intro) return false;
    const { pan, reveal, hold } = intro.tm;
    if (intro.t < pan + reveal - 0.05) {
      if (intro.t < 0.25) return false; // 막 시작했을 때 이어지던 손가락 움직임으로 넘어가지 않게
      intro.t = pan + reveal - 0.02;
    } else if (intro.t > pan + reveal + 0.35) intro.t = Math.max(intro.t, pan + reveal + hold);
    return true;
  }
  // 시간표를 지나는 순간 한 번만(at 초를 넘으면 fire)
  function beat(sc, index, at, fire) {
    if (sc.t < at || (sc.fired >> index) & 1) return;
    sc.fired |= 1 << index;
    fire();
  }
  function dustRing(x, y, n, speed) {
    if (wet) { wet(x, y, Math.ceil(n * 0.4), speed / 260); return; }
    particles.burst(x, y - 4, n, { kind: 'smoke', color: 'rgba(120,104,90,0.42)', speed, life: 0.9, size: 13, endSize: 30, additive: false });
  }
  // 물에서 솟는 보스 둘레로 튀는 물
  function mudUp(sc, n, power) {
    if (wet) { wet(sc.x, sc.y, Math.max(2, Math.ceil(n * 0.7)), power); return; }
    dustRing(sc.x, sc.y, Math.ceil(n * 0.6), 190 * power);
    particles.burst(sc.x, sc.y - 6, n, { kind: 'shard', color: '#6d6a74', speed: 330 * power, life: 0.8, size: 3.6, gravity: 560, spin: 9, additive: false });
    particles.burst(sc.x, sc.y - 6, Math.ceil(n * 0.6), { kind: 'shard', color: '#9fd0e2', speed: 280 * power, life: 0.6, size: 2.6, gravity: 520, additive: false });
  }
  function updateIntro(dt) {
    const sc = intro;
    sc.t += dt;
    const { pan, reveal, hold, out: back } = sc.tm;
    const p1 = clamp((sc.t - pan) / reveal, 0, 1);
    const roar = pan + reveal;
    const since = sc.t - roar;
    const c = cueNow;
    c.alt = 0;
    c.sink = 0;
    c.eyes = 1;
    c.heat = 1;
    c.open = 0;
    c.mode = 'still';
    c.k = 0;
    c.sx = 1;
    c.sy = 1;
    c.dy = 0;
    c.lean = 0;
    c.shadow = 1;
    c.walk = 0;
    c.go = 0;
    const at = k => pan + reveal * k;
    if (sc.kind === 'kingBurr') {
      // 하늘에서 떨어진다 → 쿵 → 눈을 뜬다
      const fall = clamp(p1 / 0.42, 0, 1);
      c.alt = 640 * (1 - easeInCubic(fall));
      const after = clamp((p1 - 0.42) / 0.3, 0, 1);
      if (fall >= 1) {
        const spring = Math.exp(-after * 5) * Math.cos(after * 16);
        c.sy = 1 - 0.3 * spring;
        c.sx = 1 + 0.24 * spring;
      }
      c.eyes = clamp((p1 - 0.62) / 0.16, 0, 1);
      c.heat = 0.2 + 0.8 * clamp((p1 - 0.6) / 0.4, 0, 1);
      beat(sc, 0, at(0.42), () => {
        addTrauma(camera, 0.85);
        dustRing(sc.x, sc.y, 26, 300);
        particles.burst(sc.x, sc.y - 20, 18, { kind: 'shard', color: '#7a6a34', speed: 340, life: 0.9, size: 3.4, gravity: 420, spin: 9, additive: false });
        particles.spawn({ kind: 'ring', x: sc.x, y: sc.y, size: 30, endSize: 250, life: 0.6, color: '#ffb04a', width: 8 });
        signal('land', sc.kind);
      });
      beat(sc, 1, at(0.64), () => signal('eyes', sc.kind));
    } else if (sc.kind === 'queenSpider') {
      // 실을 타고 내려온다 → 여덟 눈이 하나씩 켜진다
      const down = clamp(p1 / 0.72, 0, 1);
      c.alt = 460 * (1 - easeOutCubic(down));
      c.mode = down < 0.94 ? 'hang' : 'still';
      c.eyes = clamp((p1 - 0.22) / 0.62, 0, 1);
      c.heat = 0.55 + 0.35 * Math.sin(sc.t * 9);
      beat(sc, 0, at(0.7), () => {
        addTrauma(camera, 0.4);
        dustRing(sc.x, sc.y, 14, 200);
        signal('land', sc.kind);
      });
      for (let i = 0; i < 8; i++) beat(sc, 2 + i, at(0.22 + (i / 8) * 0.62), () => signal('eye', sc.kind, { i }));
    } else if (sc.kind === 'kingCrab') {
      // 갯벌에서 불타는 집게가 먼저 솟아 두 번 딸깍거리고, 그다음 몸이 한꺼번에 튀어 오른다
      const claw = easeOutCubic(clamp(p1 / 0.26, 0, 1));
      const burst = easeOutCubic(clamp((p1 - 0.7) / 0.12, 0, 1));
      c.sink = 1 - 0.42 * claw - 0.58 * burst;
      c.eyes = clamp((p1 - 0.78) / 0.12, 0, 1);
      c.heat = 0.5 + 0.6 * claw;
      c.open = p1 > 0.3 && p1 < 0.66 ? 0.5 + 0.5 * Math.abs(Math.sin((p1 - 0.3) * 17.4)) : 0;
      beat(sc, 0, at(0.02), () => mudUp(sc, 12, 0.6));
      for (let i = 0; i < 2; i++) beat(sc, 1 + i, at(0.36 + i * 0.18), () => signal('snap', sc.kind, { i }));
      beat(sc, 3, at(0.72), () => {
        addTrauma(camera, 0.85);
        mudUp(sc, 30, 1.3);
        signal('land', sc.kind);
      });
      beat(sc, 4, at(0.84), () => signal('eyes', sc.kind));
    } else if (sc.kind === 'kingOcto') {
      // 먹물 웅덩이가 번지고, 등롱 같은 머리가 천천히 떠올라 깜빡깜빡 불이 들어온다
      const up = easeInOutSine(clamp((p1 - 0.12) / 0.66, 0, 1));
      const lamp = p1 < 0.4 ? 0.12 : p1 < 0.46 ? 0.8 : p1 < 0.54 ? 0.2 : p1 < 0.6 ? 0.95 : p1 < 0.66 ? 0.35 : 1;
      c.sink = 1 - up;
      c.heat = lamp;
      c.eyes = clamp((p1 - 0.8) / 0.14, 0, 1);
      c.mode = 'raise';
      c.k = 0.35 * up;
      if (p1 > 0 && p1 < 0.8 && Math.random() < dt * 26) particles.spawn({ kind: 'smoke', x: sc.x + (Math.random() - 0.5) * 190 * sc.s, y: sc.y + (Math.random() - 0.5) * 34, vx: (Math.random() - 0.5) * 30, vy: -16, size: 16, endSize: 40, life: 0.9, color: 'rgba(16,10,30,0.7)', additive: false });
      for (let i = 0; i < 3; i++) beat(sc, i, at([0.4, 0.54, 0.66][i]), () => signal('lamp', sc.kind, { i }));
      beat(sc, 3, at(0.78), () => { mudUp(sc, 14, 0.7); signal('land', sc.kind); });
      beat(sc, 4, at(0.84), () => signal('eyes', sc.kind));
    } else if (sc.kind === 'imugi') {
      // 땅이 끓다가 눈 둘이 먼저 켜지고, 머리부터 높이 솟은 뒤 여의주에 불이 붙는다
      const up = easeInOutSine(clamp((p1 - 0.16) / 0.66, 0, 1));
      c.sink = 0.86 * (1 - up);
      c.shadow = up;
      c.eyes = clamp((p1 - 0.04) / 0.12, 0, 1);
      c.heat = p1 < 0.84 ? 0.15 : 0.15 + 1.1 * clamp((p1 - 0.84) / 0.12, 0, 1);
      c.mode = 'rear';
      c.k = 0.5 * up;
      if (p1 < 0.84) {
        addTrauma(camera, dt * 1.5);
        if (Math.random() < dt * 24) mudUp(sc, 3, 0.7);
      }
      beat(sc, 0, at(0.05), () => signal('eyes', sc.kind));
      beat(sc, 1, at(0.2), () => signal('rise', sc.kind));
      beat(sc, 2, at(0.86), () => { addTrauma(camera, 0.4); signal('lamp', sc.kind, { i: 2 }); });
    } else {
      // 어둠 속에서 쿵, 쿵, 쿵 걸어 나온다
      const step = p1 * 3;
      const k = clamp(step - Math.floor(step), 0, 1);
      const walked = clamp((Math.floor(step) + easeOutCubic(clamp(k * 1.7, 0, 1))) / 3, 0, 1);
      c.dy = -150 * (1 - walked) * sc.s;
      c.mode = 'walk';
      // 한 걸음마다 두 무리의 다리가 번갈아 디딘다: 발을 옮기는 동안만 몸이 나아간다
      c.walk = walked * 1.5;
      c.go = 1;
      c.lean = Math.sin(walked * 3 * Math.PI) * 0.035;
      c.eyes = clamp((p1 - 0.12) / 0.2, 0, 1);
      c.heat = 0.35 + 0.65 * p1;
      for (let i = 0; i < 3; i++) {
        beat(sc, i, at((i + 0.6) / 3), () => {
          addTrauma(camera, 0.42);
          dustRing(sc.x, sc.y - 150 * (1 - (i + 1) / 3) * sc.s, 10, 170);
          signal('step', sc.kind, { i });
        });
      }
    }
    if (since >= 0) {
      // 포효: 입 · 앞다리 · 불의 날개가 벌어지고 불씨가 타오른다
      const up = easeOutCubic(clamp(since / 0.18, 0, 1));
      const down = 1 - clamp((since - hold * 0.62) / 0.4, 0, 1);
      const k = up * down;
      const tremble = Math.sin(clock * 62) * 0.012 * k;
      c.open = k;
      c.heat = 1 + 0.45 * k;
      c.sx = 1 + 0.1 * k + tremble;
      c.sy = 1 + 0.13 * k - tremble;
      c.eyes = 1;
      c.dy = 0;
      if (sc.kind === 'queenSpider') { c.mode = 'spread'; c.k = k; } else if (sc.kind === 'kingOcto') { c.mode = 'raise'; c.k = 0.35 + 0.65 * k; } else if (sc.kind === 'imugi') { c.mode = 'rear'; c.k = 0.5 + 0.5 * k; }
      beat(sc, 14, roar, () => {
        const cx = sc.x;
        const cy = sc.y + BA_CORE[sc.kind].y * sc.s;
        addTrauma(camera, 1);
        addFlash(camera, 0.42, '#ff9a4a');
        particles.spawn({ kind: 'ring', x: cx, y: cy, size: 40, endSize: 420, life: 0.75, color: '#ff8a3a', width: 20 });
        particles.burst(cx, cy, 46, { kind: 'spark', color: '#ffb04a', speed: 520, life: 0.8, size: 3 });
        dustRing(sc.x, sc.y, 18, 330);
        signal('roar', sc.kind, { long: sc.long });
      });
      if (since < hold && Math.random() < dt * 60) {
        particles.spawn({ kind: 'glow', x: sc.x + (Math.random() - 0.5) * 190 * sc.s, y: sc.y - Math.random() * 30, vx: (Math.random() - 0.5) * 30, vy: -90 - Math.random() * 110, size: 3.4, endSize: 0.6, life: 1.3, color: Math.random() < 0.5 ? '#ff9a3a' : '#ffd27a', drag: 0.4 });
      }
    }
    if (sc.t >= roar + hold + back) introEnd();
  }

  // ── 처치 ──
  // n = 이제까지 되찾은 불씨 수(이번 것 포함). quick = 떨림 없이 바로 터진다(봇 · 빨리 감기)
  // sea = 바다의 보스: 떨림 없이 그 자리에서 터지고(폭발과 가라앉는 몸은 voyageBossFx.js), 판은 잠깐만 멈춘다
  function startDeath(kind, e, n, sea = false) {
    if (!BA_R[kind]) return;
    if (sea) {
      intro = null;
      death = { kind, x: e.x, y: e.y, s: bsSize(kind, e), t: BS_DEATH.shake, held: !muted, pose: null, n: 0, fired: 0, ex: 0, ey: 0, gone: true, sea: true };
      signal('deathStart', kind, { n: 0 });
      return;
    }
    const last = baPoseFor(e);
    const s = bsSize(kind, e);
    const pose = baPose({ ...last, x: e.x, y: e.y, s, alt: 0, roll: 0, sx: 1, sy: 1, open: 1, eyes: 1, white: 0, crouch: 0, go: 0, hop: 0, sway: 0, mode: BS_LAST[kind] || 'still', k: 1, phase2: true, sink: 0, bare: false, aim: 0, shadow: 1 });
    intro = null;
    death = { kind, x: e.x, y: e.y, s, t: muted ? BS_DEATH.shake : 0, held: !muted, pose, n, fired: 0, ex: 0, ey: 0, gone: false };
    signal('deathStart', kind, { n });
  }
  function updateDeath(dt, state) {
    const d = death;
    d.t += dt;
    const { shake, rise, fly, tail } = BS_DEATH;
    const cx = d.x;
    const cy = d.y + BA_CORE[d.kind].y * d.s;
    if (d.t < shake) {
      const k = d.t / shake;
      d.pose.x = d.x + Math.sin(clock * 70) * (2 + 6 * k);
      d.pose.sx = 1 + 0.1 * k + Math.sin(clock * 44) * 0.02 * k;
      d.pose.sy = 1 + 0.08 * k - Math.sin(clock * 44) * 0.02 * k;
      d.pose.heat = 1 + 1.3 * k;
      d.pose.white = 0.55 * k * k;
      addTrauma(camera, dt * (0.9 + 1.6 * k));
      if (Math.random() < dt * 50) {
        const a = Math.random() * TAU;
        particles.spawn({ kind: 'spark', x: cx, y: cy, vx: Math.cos(a) * (180 + 240 * k), vy: Math.sin(a) * (180 + 240 * k), size: 2.8, life: 0.5, color: '#ffd27a' });
      }
      for (let i = 0; i < 3; i++) beat(d, 4 + i, shake * (0.12 + i * 0.3), () => signal('crack', d.kind, { i }));
      return;
    }
    if (d.sea) beat(d, 0, shake, () => signal('boom', d.kind, { n: 0 }));
    beat(d, 0, shake, () => {
      addTrauma(camera, 1);
      addFlash(camera, reduce ? 0.35 : 0.8, '#fff0c0');
      const shell = BS_BITS[d.kind];
      // 몸 곳곳이 차례로 터지고 가운데가 마지막에 크게 터진다
      const tone = shell[2];
      for (let i = 0; i < 10; i++) {
        const last = i === 9;
        const far = last ? 0 : (44 + (i % 3) * 24) * d.s;
        particles.spawn({ kind: 'anim', frames: vxBoomFrames(i % 3 === 1 ? 'light' : tone), x: cx + Math.cos(i * 2.4) * far, y: cy + Math.sin(i * 2.4) * far * 0.8, size: (last ? 118 : 46 + (i % 4) * 9) * d.s * VX_BOOM_FIT, life: last ? 0.7 : 0.48, delay: i * 0.08 });
      }
      particles.burst(cx, cy, 60, { kind: 'spark', color: '#ffd27a', speed: 640, life: 1, size: 3.4 });
      particles.burst(cx, cy, 40, { kind: 'shard', color: shell[0], speed: 460, life: 1.5, size: 5, gravity: 320, spin: 9, drag: 1.1, additive: false });
      particles.burst(cx, cy, 18, { kind: 'shard', color: shell[1], speed: 380, life: 1.4, size: 4.2, gravity: 340, spin: 9, additive: false });
      particles.burst(cx, cy, 16, { kind: 'smoke', color: 'rgba(80,66,70,0.5)', speed: 190, life: 1.4, size: 20, endSize: 44, additive: false, gravity: -20 });
      particles.burst(cx, cy, 30, { kind: 'glow', color: '#ffe08a', speed: 300, life: 1.8, size: 5.4, drag: 2, gravity: 16 });
      particles.spawn({ kind: 'ring', x: cx, y: cy, size: 40, endSize: 520, life: 0.9, color: '#ffc23a', width: 24 });
      signal('boom', d.kind, { n: d.n });
    });
    if (d.n) beat(d, 2, shake + rise, () => signal('emberFly', d.kind, { n: d.n }));
    // 삼켰던 불씨: 떠올라 한 번 커졌다가 주인공에게 날아온다
    const t = d.t - shake;
    const pl = state && state.player;
    if (!d.n) {
      d.gone = true;
      if (t > tail) {
        signal('deathEnd', d.kind);
        death = null;
      }
      return;
    }
    if (t < rise) {
      const k = easeOutCubic(t / rise);
      d.ex = cx;
      d.ey = cy - 92 * k;
      if (Math.random() < dt * 40) particles.spawn({ kind: 'glow', x: d.ex + (Math.random() - 0.5) * 30, y: d.ey + 10, vx: (Math.random() - 0.5) * 40, vy: -50 - Math.random() * 50, size: 3, endSize: 0.5, life: 0.8, color: '#ffc860', drag: 0.6 });
    } else if (t < rise + fly && pl) {
      const k = easeInOutSine((t - rise) / fly);
      d.ex = lerp(cx, pl.x, k);
      d.ey = lerp(cy - 92, pl.y - 34, k) - Math.sin(k * Math.PI) * 70;
      if (Math.random() < dt * 90) particles.spawn({ kind: 'glow', x: d.ex, y: d.ey, vx: (Math.random() - 0.5) * 50, vy: (Math.random() - 0.5) * 50, size: 3.6, endSize: 0.5, life: 0.6, color: Math.random() < 0.5 ? '#ff9a3a' : '#ffe08a', drag: 1.2 });
    } else {
      beat(d, 1, 0, () => {
        d.gone = true;
        gained = Math.max(gained, d.n);
        const x = pl ? pl.x : d.x;
        const y = pl ? pl.y - 24 : d.y;
        addTrauma(camera, 0.3);
        addFlash(camera, 0.24, '#ffd27a');
        particles.spawn({ kind: 'ring', x, y, size: 14, endSize: 150, life: 0.55, color: '#ffd27a', width: 6 });
        particles.burst(x, y, 34, { kind: 'spark', color: '#ffd27a', speed: 300, life: 0.6, size: 2.6 });
        signal('emberGet', d.kind, { n: d.n });
      });
      if (t > rise + fly + tail) {
        signal('deathEnd', d.kind);
        death = null;
      }
    }
  }

  // ── 내려찍기(core/bossLeap.js) ── 웅크림: 불티가 몸으로 빨려 든다 · 솟구침: 흙먼지 · 쿵: 충격 고리 셋 + 돌조각
  function leapFx(event) {
    const { x, y } = event;
    if (event.type === 'bossLeap') {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + Math.random() * 0.3;
        particles.spawn({ kind: 'spark', x: x + Math.cos(a) * 130, y: y - 40 + Math.sin(a) * 90, vx: -Math.cos(a) * 250, vy: -Math.sin(a) * 170, size: 2.4, life: 0.48, color: '#ffb04a' });
      }
    } else if (event.type === 'bossLeapUp') {
      addTrauma(camera, 0.4);
      dustRing(x, y, 22, 280);
      particles.burst(x, y - 30, 26, { kind: 'spark', color: '#ffb04a', speed: 360, life: 0.6, size: 2.8 });
      particles.spawn({ kind: 'ring', x, y, size: 30, endSize: 170, life: 0.45, color: '#ffcf8a', width: 6 });
    } else {
      addTrauma(camera, 1);
      addFlash(camera, reduce ? 0.1 : 0.22, '#ff9a4a');
      const r = event.r || 112;
      particles.spawn({ kind: 'ring', x, y, size: r * 0.4, endSize: r * 1.7, life: 0.6, color: '#ff9a3a', width: 18 });
      dustRing(x, y, 30, 360);
      particles.burst(x, y - 6, 26, { kind: 'shard', color: '#6a5a48', speed: 380, life: 0.9, size: 4, gravity: 520, spin: 9, additive: false });
      particles.burst(x, y - 20, 34, { kind: 'spark', color: '#ffb04a', speed: 440, life: 0.55, size: 2.8 });
    }
  }

  // main.js가 판을 멈춰야 하는 동안(등장 전체 · 처치의 떨림부터 카메라가 주인공에게 돌아올 때까지).
  // 카메라가 주인공을 떠나 있는 동안에는 판이 흐르지 않는다(안 보이는 데서 맞지 않게)
  function holding() {
    return Boolean(intro) || Boolean(death && death.held && death.t < BS_DEATH.shake + BS_DEATH.back);
  }
  const introOn = () => Boolean(intro);
  // 말풍선 · 숫자가 물러나 있어야 하는 동안(등장 · 처치 · 불씨가 주인공에게 닿을 때까지)
  const quiet = () => Boolean(intro) || Boolean(death && !death.gone);

  // dt = 보이는 시간(판이 멈춰도 흐른다). bossNear = 싸우는 보스가 가까이 있나(전투 카메라)
  function update(dt, state, bossNear) {
    clock += dt;
    if (intro) updateIntro(dt);
    if (death) updateDeath(dt, state);
    if (home) updateHome(dt, state && state.player);
    // 되찾은 수는 코어(state.embers)가 정하고, 날아오는 중인 것만 늦게 센다
    const got = state && state.embers ? state.embers.got : 0;
    if (!death && gained !== got) gained = got;
    const want = bossNear || intro ? 1 : 0;
    fight += (want - fight) * Math.min(1, dt * (want ? 2.6 : 1.2));
  }

  function view() {
    const v = viewNow;
    v.on = false;
    v.follow = 0;
    v.zoom = 1;
    v.dark = 0;
    v.fight = lerp(1, BS_FIGHT_ZOOM, fight);
    v.lean = fight; // 보스전에 들어선 만큼(0 → 1): 위쪽에 막대가 붙은 만큼 화면을 내려 잡는다(renderer viewLift)
    if (intro) {
      const sc = intro;
      const { pan, reveal, hold } = sc.tm;
      const p0 = easeInOutSine(clamp(sc.t / pan, 0, 1));
      const p3 = easeInOutSine(clamp((sc.t - pan - reveal - hold) / sc.tm.out, 0, 1));
      const since = sc.t - pan - reveal;
      const top = BA_TOP[sc.kind] * sc.s;
      v.on = true;
      v.follow = p0 * (1 - p3);
      v.x = sc.x;
      v.y = sc.y - top * 0.44;
      // 몸이 화면 높이의 절반, 폭의 9할을 넘지 않게 당긴다(기준은 물러난 전투 배율이 아니라 보통 배율)
      const full = clamp(Math.min((0.5 * camera.baseH) / top, (0.92 * camera.baseW) / (BS_WIDTH[sc.kind] * sc.s)), 1.05, 1.7);
      const push = since < 0 ? lerp(0.86, 1, clamp((sc.t - pan) / reveal, 0, 1)) : since < 0.12 ? lerp(1, 0.84, since / 0.12) : lerp(0.84, 0.94, easeOutCubic(clamp((since - 0.12) / hold, 0, 1)));
      v.zoom = reduce ? lerp(1, full * 0.86, v.follow) : lerp(1, full * push, v.follow);
      v.dark = since < 0 ? p0 : lerp(1, 0.18, clamp(since / 0.14, 0, 1)) * (1 - p3);
    } else if (death && death.held && death.t < BS_DEATH.shake + BS_DEATH.back) {
      const d = death;
      const inK = d.sea ? easeOutCubic(clamp((d.t - BS_DEATH.shake) / 0.12, 0, 1)) * 0.5 : easeOutCubic(clamp(d.t / 0.35, 0, 1));
      const outK = easeInOutSine(clamp((d.t - BS_DEATH.shake - 0.1) / (BS_DEATH.back - 0.1), 0, 1));
      v.on = true;
      v.follow = inK * (1 - outK) * 0.82;
      v.x = d.x;
      v.y = d.y + BA_CORE[d.kind].y * d.s;
      v.zoom = 1 + (reduce ? 0.06 : 0.22) * v.follow;
      v.dark = d.t < BS_DEATH.shake ? 0.55 * inK : 0.25 * (1 - outK);
    }
    return v;
  }

  // 보스 그림이 읽는 등장 자세(그 보스가 등장 중일 때만)
  const cue = e => (intro && intro.e === e ? cueNow : waiting && waiting === e ? hidden : null);
  const hasLanded = e => landed.has(e);

  // ── 그리기 ──
  // 처치 중인 몸(조명 아래, 인물 다음)
  function drawBody() {
    if (!death || death.t >= BS_DEATH.shake) return;
    drawBossBody(ctx, death.kind, death.pose);
  }
  function addLights(lighting, state) {
    if (intro) {
      const c = cueNow;
      const y = intro.y + c.dy + (BA_CORE[intro.kind].y + c.sink * BA_TOP[intro.kind] * 0.5) * intro.s - c.alt;
      lighting.add(intro.x, y, 90 + 90 * c.heat, 0.3 + 0.36 * c.heat, '#ff7a2a', 0.1 * c.heat);
    }
    if (death) {
      if (death.t < BS_DEATH.shake) {
        const k = death.t / BS_DEATH.shake;
        lighting.add(death.x, death.y + BA_CORE[death.kind].y * death.s, 170 + 190 * k, 0.8 + 0.2 * k, '#ffb04a', 0.12 + 0.16 * k);
      } else if (!death.gone) lighting.add(death.ex, death.ey, 150, 0.95, '#ffc860', 0.24);
    }
    if (home && home.in) lighting.add(home.x, home.y, 130 + 90 * home.in, 0.6 + 0.12 * home.in, '#ffd27a', 0.1 + 0.05 * home.in);
    // 둘레를 도는 불씨만큼 주인공 불빛이 넓어진다
    if (gained > 0 && !home && state && state.player) lighting.add(state.player.x, state.player.y - 18, 96 + 26 * gained, 0.4 + 0.1 * gained, '#ffb860', 0.05 * gained);
  }
  // 조명 위: 처치 중인 몸의 불빛과 빛줄기, 떠오른 불씨, 주인공 둘레를 도는 불씨
  function drawOver(state) {
    if (intro) {
      const c = cueNow;
      const since = intro.t - intro.tm.pan - intro.tm.reveal;
      if (since >= 0) {
        const k = 1 - clamp(since / (intro.tm.hold * 0.8), 0, 1);
        ctx.globalCompositeOperation = 'screen';
        bsRays(ctx, intro.x, intro.y + BA_CORE[intro.kind].y * intro.s, 16, 400 * intro.s, 0.03, clock * 0.35, 0.34 * k, 'rgba(255,170,70,0.75)', 'rgba(255,90,20,0)');
        ctx.globalCompositeOperation = 'source-over';
      } else if (intro.kind === 'queenSpider' && c.alt > 2) {
        // 내려오는 실 한 줄
        const y = intro.y - c.alt - BA_TOP.queenSpider * intro.s * 0.95;
        ctx.strokeStyle = 'rgba(236,236,255,0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(intro.x, camera.y - camera.viewH);
        ctx.lineTo(intro.x, y);
        ctx.stroke();
      }
    }
    if (death) {
      const d = death;
      const cx = d.x;
      const cy = d.y + BA_CORE[d.kind].y * d.s;
      if (d.t < BS_DEATH.shake) {
        const k = d.t / BS_DEATH.shake;
        ctx.globalCompositeOperation = 'screen';
        bsRays(ctx, cx, cy, 4 + Math.floor(k * 9), (150 + 420 * k) * d.s, 0.045 + 0.05 * k, d.t * 1.3, 0.35 + 0.65 * k, 'rgba(255,236,170,0.95)', 'rgba(255,120,30,0)');
        ctx.globalCompositeOperation = 'source-over';
        drawBossGlow(ctx, d.kind, d.pose, d.pose.heat);
        ctx.globalCompositeOperation = 'screen';
        const r = (30 + 120 * k * k) * d.s;
        ctx.globalAlpha = 0.5 + 0.5 * k;
        ctx.drawImage(glowSprite('#fff0c0', 128), cx - r, cy - r, r * 2, r * 2);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      } else if (!d.gone) {
        const t = d.t - BS_DEATH.shake;
        const big = t < BS_DEATH.rise ? 14 + 16 * Math.sin(clamp(t / BS_DEATH.rise, 0, 1) * Math.PI * 0.62) : lerp(28, 9, (t - BS_DEATH.rise) / BS_DEATH.fly);
        if (t < BS_DEATH.rise) {
          ctx.globalCompositeOperation = 'screen';
          bsRays(ctx, d.ex, d.ey, 10, 210, 0.06, clock * 0.8, 0.55 * (1 - t / BS_DEATH.rise), 'rgba(255,220,130,0.9)', 'rgba(255,140,40,0)');
          ctx.globalCompositeOperation = 'source-over';
        }
        bsDrawEmber(ctx, d.ex, d.ey, big, clock);
      }
    }
  }
  // 새벽: 되찾은 불씨가 하나씩 등대 등실로 날아 들어간다. 들어갈 때마다 등대가 한 번씩 크게 밝아진다(판은 멈추지 않는다)
  // 불씨 셋이 피오를 떠나 등대 꼭대기 둘레를 크게 돌다가 하나씩 등실로 빨려 든다. 맡기기 폭발의 빛이 걷힌 뒤에 들어가야 보인다
  const HOME = { out: 0.55, first: 0.8, gap: 0.34, dive: 0.42, ring: 96 };
  const homeK = i => clamp((home.t - HOME.first - i * HOME.gap) / HOME.dive, 0, 1);
  function homeAt(i, pl) {
    const lift = easeInOutSine(clamp(home.t / HOME.out, 0, 1));
    const dive = homeK(i) ** 2;
    const orbit = clock * 1.5 + (i / home.n) * TAU;
    const a = orbit + home.t * 3.4 + dive * 1.6;
    const ring = HOME.ring * (1 - dive);
    const x = lerp(pl.x + Math.cos(orbit) * 27, home.x + Math.cos(a) * ring, lift);
    const y = lerp(pl.y - 20 + Math.sin(orbit) * 9, home.y + 6 + Math.sin(a) * ring * 0.42, lift) - Math.sin(lift * Math.PI) * 24;
    return { x, y, r: lerp(3.8, 13, lift) * (1 - 0.35 * dive) };
  }
  function goHome(x, y) {
    if (gained > 0 && !home) home = { x, y, t: 0, n: gained, in: 0 };
  }
  function updateHome(dt, pl) {
    home.t += dt;
    // 꼬리: 큰 불씨가 지나간 자리에 잔불
    if (pl) for (let i = home.in; i < home.n; i++) {
      const at = homeAt(i, pl);
      particles.spawn({ kind: 'glow', x: at.x, y: at.y, size: at.r * 0.62, life: 0.34, color: '#ff9a3a', gravity: 30 });
    }
    while (home.in < home.n && homeK(home.in) >= 1) {
      home.in++;
      addFlash(camera, reduce ? 0.12 : 0.24, '#ffe2a0');
      addTrauma(camera, 0.3);
      particles.spawn({ kind: 'ring', x: home.x, y: home.y, size: 14, endSize: 130 + home.in * 46, life: 0.6, color: '#ffc05a', width: 11 });
      particles.burst(home.x, home.y, 22, { kind: 'spark', color: '#ffd27a', speed: 300, life: 0.7, size: 2.8 });
      out.push({ type: 'emberHome', n: home.in });
    }
  }
  // 불씨가 다 들어가기 전에는 새벽 하늘을 미룬다(renderer가 읽는다)
  const homing = () => Boolean(home) && home.in < home.n;

  // 주인공 둘레를 도는 불씨(되찾은 만큼): 뒤에 있는 것은 인물 뒤, 앞에 있는 것은 인물 앞
  function drawOrbit(state, front) {
    if (gained <= 0 || !state || !state.player || state.phase === 'ended') return;
    const pl = state.player;
    if (home) {
      if (!front) return;
      for (let i = home.in; i < home.n; i++) {
        const at = homeAt(i, pl);
        bsDrawEmber(ctx, at.x, at.y, at.r, clock + i * 1.7, 1);
      }
      return;
    }
    for (let i = 0; i < gained; i++) {
      const a = clock * 1.5 + (i / gained) * TAU;
      const sin = Math.sin(a);
      if (front !== sin >= 0) continue;
      bsDrawEmber(ctx, pl.x + Math.cos(a) * 27, pl.y - 20 + sin * 9 + Math.sin(clock * 3 + i * 2) * 2, 3.6 + 0.7 * sin, clock + i * 1.7, 0.86 + 0.14 * sin);
    }
  }

  return {
    reset,
    intro: startIntro,
    death: startDeath,
    leap: leapFx,
    wait: e => { waiting = muted ? null : e; },
    skip,
    holding,
    introOn,
    quiet,
    update,
    view,
    cue,
    hasLanded,
    drawBody,
    drawOver,
    drawOrbit,
    addLights,
    onWater: splash => { wet = splash || null; },
    mute: on => { muted = Boolean(on); },
    calm: on => { reduce = Boolean(on); },
    goHome,
    homing,
    embers: () => gained,
    // 이름표 · 소리 신호를 비워 돌려준다(main.js가 프레임마다)
    drain: () => (out.length ? out.splice(0, out.length) : null),
  };
}
