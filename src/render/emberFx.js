// v0.27 불씨 능력을 판 안에 그린다(움직임은 core/emberRun.js, 그림 조각은 powerArt.js · castArt.js).
// 능력 하나하나가 화면에서 한눈에 달라 보여야 한다: 불길 · 끈끈이 · 불덩이 · 도는 빛줄기 · 빛 구슬 · 종이비행기 · 폭죽.
// 적의 공격은 빨강, 적의 거미줄은 희끄무레하다. 이쪽은 늘 금빛이고, 몹처럼 생긴 것은 하나도 없다(v0.31).
// 인터페이스(renderer.js): reset · handle(event, state) → 이 모듈만 쓰는 사건이면 true · update(dt, state) · drawUnder(state)
//   · addLights(lighting, state) · drawWorld(state)(조명 위) · drawFx(state)(폭발 층). 상태는 읽기만 한다.
import { TAU, clamp, easeOutCubic, lerp } from '../core/math.js';
import { addTrauma, addFlash, isOnScreen } from './camera.js';
import { caBloom, caFlames } from './castArt.js';
import { eaBeams, eaGlow } from './emberArt.js';
import { liRing } from './lightArt.js';
import { pwArrow, pwBubble, pwFireball, pwGoo, pwGum, pwHearth, pwLamp, pwOrb, pwPearl, pwPlane, pwRise, pwSplash, pwSwirl, pwWake, pwWarm } from './powerArt.js';
import { emberPearls } from '../core/emberMult.js';
import { vxPalette } from './vfxArt.js';
import { EMBER_POWERS } from '../core/config.js';

const EF_BURST_MAX = 44;
// 한 방짜리는 모두 strikeFx가 그린다(섬광 · 빛살 · 고리 · 땅 자국). 여기서 직접 그리는 것은 넓게 퍼지는 고리(걷는 등대)와 불꽃놀이뿐
const EF_HIT = Object.freeze({
  chain: Object.freeze({ color: 'flame', size: 0.76, power: 0.5, dust: 2 }),
  posts: Object.freeze({ color: 'flame', size: 0.86, power: 0.6, dust: 3 }),
  friend: Object.freeze({ color: 'light', size: 0.76, power: 0.5, dust: 2 }),
});
const EF_LOOK = Object.freeze({ walker: Object.freeze({ dur: 0.55 }), popup: Object.freeze({ dur: 0.72 }), surf: Object.freeze({ dur: 0.6, sea: true }), guard: Object.freeze({ dur: 0.55, sea: true }), swirl: Object.freeze({ dur: 0.5, sea: true }) });
const EF_LIGHT = vxPalette('light');

export function createEmberFx({ ctx, camera, particles, strikes }) {
  let clock = 0;
  let bursts = [];
  let soloK = 0; // 가벼운 발 켜짐 0~1
  let crowdK = 0; // 긴 줄의 힘 세기 0~1
  let sparkAt = 0;

  function reset() {
    bursts = [];
    soloK = 0;
    crowdK = 0;
    sparkAt = 0;
  }
  function burst(kind, x, y, r) {
    if (bursts.length >= EF_BURST_MAX) bursts.shift();
    bursts.push({ kind, x, y, r, t: 0, dur: EF_LOOK[kind].dur, seed: Math.floor(Math.random() * 6) });
  }

  function handle(event, state) {
    switch (event.type) {
      case 'emberBlast': {
        const hit = EF_HIT[event.kind];
        if (hit) strikes.strike(event.x, event.y, event.r * hit.size, hit.color, hit);
        else {
          burst(event.kind, event.x, event.y, event.r);
          if (EF_LOOK[event.kind].sea) addTrauma(camera, event.kind === 'swirl' ? 0.05 : 0.11);
          else if (event.kind === 'walker') addTrauma(camera, 0.06);
          else if (isOnScreen(camera, event.x, event.y, 40)) addTrauma(camera, 0.045);
        }
        return true;
      }
      case 'emberBite':
        strikes.strike(event.x, event.y, 24, 'light', { power: 0.4, dust: 0, ground: false });
        return true;
      case 'emberSpikes':
        particles.burst(event.x, event.y - 14, 8, { kind: 'spark', speed: 260, life: 0.26, size: 2.6, color: '#ffe6a4' });
        return true;
      case 'emberFriend':
        particles.burst(event.x, event.y - 8, 4, { kind: 'spark', speed: 120, life: 0.35, size: 2.4, color: '#ffe6a4', gravity: -60 });
        return true;
      case 'emberBounce':
        if (isOnScreen(camera, event.x, event.y, 30)) strikes.strike(event.x, event.y, 26, 'flame', { power: 0.4, dust: 2, ground: false });
        return true;
      case 'emberWalk':
        strikes.strike(event.x, event.y - 12, 96, 'light', { power: 0.8, dust: 0, ground: false });
        return true;
      case 'emberFire':
        particles.burst(event.x, event.y, 7, { kind: 'spark', speed: 120, life: 0.45, size: 2.6, color: '#ffc870', gravity: -90 });
        return true;
      case 'emberPicked':
        strikes.strike(event.x, event.y - 14, 120, 'light', { power: 1.2, dust: 0, ground: false });
        addFlash(camera, 0.22, '#ffe2ac');
        particles.burst(event.x, event.y - 14, 18, { kind: 'spark', speed: 260, life: 0.7, size: 3, color: '#ffd888', gravity: -40 });
        return true;
      case 'emberGuard': // 물방울 방패가 다시 생겼다
        particles.burst(event.x, event.y - 18, 7, { kind: 'spark', speed: 90, life: 0.4, size: 2.4, color: '#c9f2ff', gravity: -50 });
        return true;
      case 'emberSwirl':
      case 'emberReady':
        return true;
      default:
        return false;
    }
  }

  function update(dt, state) {
    clock += dt;
    for (let i = bursts.length - 1; i >= 0; i--) {
      bursts[i].t += dt;
      if (bursts[i].t >= bursts[i].dur) bursts.splice(i, 1);
    }
    const on = state && state.embers && state.embers.on;
    if (!on) return;
    pwWarm();
    let people = 0;
    for (const member of state.line) if (!member.seal) people++;
    const want = on.crowd ? Math.min(1, (people * on.crowd.per) / on.crowd.max) : 0;
    crowdK += (want - crowdK) * (1 - Math.exp(-5 * dt));
    soloK += ((on.solo && !state.line.length ? 1 : 0) - soloK) * (1 - Math.exp(-9 * dt));
    // 떠오르는 불티: 불덩이 · 가벼운 발(움직일 때만)
    sparkAt -= dt;
    if (sparkAt > 0) return;
    sparkAt = 0.045;
    const ball = state.embers.roller;
    if (ball && isOnScreen(camera, ball.x, ball.y, 40)) {
      particles.spawn({ kind: 'glow', x: ball.x + (Math.random() - 0.5) * 18, y: ball.y + (Math.random() - 0.5) * 18, vx: -ball.vx * 0.08, vy: -ball.vy * 0.08 - 26, life: 0.42, size: 10, endSize: 2, color: '#ff8a3a', alpha: 0.75 });
    }
    if (soloK > 0.5 && state.player.moving) {
      const pl = state.player;
      particles.spawn({ kind: 'spark', x: pl.x + (Math.random() - 0.5) * 22, y: pl.y - 4 - Math.random() * 30, vx: -pl.vx * 0.9, vy: -pl.vy * 0.9, life: 0.24, size: 2.6, color: '#a8f0ff', alpha: 0.8 });
    }
  }

  // 인물 아래: 끈끈이(땅에 눌어붙어 있어야 밟는 것으로 보인다)
  function drawUnder(state) {
    const embers = state.embers;
    if (!embers || !embers.on || !embers.ready) return;
    const { swirl } = embers;
    if (embers.on.swirl && swirl.on && isOnScreen(camera, swirl.x, swirl.y, swirl.r + 10)) {
      const k = clamp(swirl.t / 0.25, 0, 1);
      pwSwirl(ctx, swirl.x, swirl.y, swirl.r * (0.5 + 0.5 * easeOutCubic(k)), clock, 0.9 * k * clamp((embers.on.swirl.dur - swirl.t) / 0.2, 0.3, 1));
    }
    if (embers.on.surf && state.player.moving) pwWake(ctx, state.player.x, state.player.y, Math.atan2(state.player.vy, state.player.vx), embers.surf.k, clock);
    if (!embers.on.webs) return;
    for (const w of embers.webs) {
      if (!isOnScreen(camera, w.x, w.y, w.r + 10)) continue;
      pwGoo(ctx, w.x, w.y, w.r * 0.92, 0.85 * clamp((w.life - w.t) / 0.8, 0, 1), w.id, easeOutCubic(clamp(w.t / 0.2, 0, 1)));
    }
  }

  function addLights(lighting, state) {
    const embers = state.embers;
    for (let i = 0, used = 0; i < bursts.length && used < 9; i++) {
      const b = bursts[i];
      const k = 1 - b.t / b.dur;
      const dim = b.kind === 'walker' ? 0.3 : 1;
      lighting.add(b.x, b.y, b.r * 1.5, 0.85 * k * dim, EF_LOOK[b.kind].sea ? '#7fdcff' : EF_LIGHT[2], 0.35 * k * dim);
      used++;
    }
    if (!embers || !embers.on || !embers.ready) return;
    const pl = state.player;
    if (embers.on.trail) {
      for (let i = embers.trail.length - 1, used = 0; i >= 0 && used < 14; i -= 3) {
        const p = embers.trail[i];
        if (!isOnScreen(camera, p.x, p.y, 60)) continue;
        lighting.add(p.x, p.y - 6, 58, 0.75 * clamp((p.life - p.t) / 0.7, 0, 1), '#ff9a4a', 0.2);
        used++;
      }
    }
    if (embers.roller) lighting.add(embers.roller.x, embers.roller.y, 92, 0.9, '#ff9a4a', 0.35);
    if (embers.swirl.on) lighting.add(embers.swirl.x, embers.swirl.y, embers.swirl.r * 1.3, 0.8, '#7fdcff', 0.24);
    if (state.t < embers.walkUntil) lighting.add(pl.x, pl.y - 12, 235, 0.9, '#ffe0a0', 0.16);
    if (embers.fire.r > 1) lighting.add(pl.x, pl.y, embers.fire.r * 1.5, 0.95, '#ff9a4a', 0.3);
    if (crowdK > 0.05) lighting.add(pl.x, pl.y - 8, 70 + 90 * crowdK, 0.8 * crowdK, '#ffb04a', 0.28);
    for (let i = 0; i < embers.balls.length && i < 8; i++) lighting.add(embers.balls[i].x, embers.balls[i].y, 52, 0.7, '#ff9a4a', 0.3);
    for (let i = 0; i < embers.friends.length && i < 8; i += 2) lighting.add(embers.friends[i].x, embers.friends[i].y, 46, 0.55, '#ffd27a', 0.2);
  }

  // 조명 위(어둠에 묻히지 않게)
  function drawWorld(state) {
    const embers = state.embers;
    if (!embers || !embers.on || !embers.ready || state.phase === 'fallen') return;
    const on = embers.on;
    const pl = state.player;
    if (on.webs) {
      let shown = 0;
      for (const enemy of state.enemies) {
        if (enemy.dead || !(enemy.snaredUntil > state.t) || shown >= 26 || !isOnScreen(camera, enemy.x, enemy.y, 20)) continue;
        pwGum(ctx, enemy.x, enemy.y + 2, enemy.radius * 0.95, clock, enemy.id, 0.9);
        shown++;
      }
    }
    if (on.trail) {
      for (const p of embers.trail) {
        if (!isOnScreen(camera, p.x, p.y, 40)) continue;
        const k = clamp(p.t / 0.12, 0, 1) * clamp((p.life - p.t) / 0.7, 0, 1);
        const side = p.id % 2 ? 1 : -1;
        caFlames(ctx, p.x - 4 * side, p.y + 4, p.r * 0.72 * (0.6 + 0.4 * k), clock, p.id, 'flame', 0.9 * k);
      }
    }
    if (on.crowd) pwRise(ctx, pl.x, pl.y, crowdK, clock, 5 + Math.round(4 * crowdK));
    if (on.solo && soloK > 0.05) eaGlow(ctx, '#8ae8ff', pl.x, pl.y - 6, 34, 0.55 * soloK);
    if (on.glass) {
      for (let i = 0; i < 3; i++) {
        const a = clock * 1.5 + (i / 3) * TAU;
        drawShard(pl.x + Math.cos(a) * 25, pl.y - 20 + Math.sin(a) * 9, 5.4, a);
      }
    }
    if (on.stand) pwHearth(ctx, pl.x, pl.y + 4, embers.fire.r, clock, 0.95);
    if (on.pearl) {
      // 주운 만큼 알이 늘어나는 목걸이가 허리를 돈다
      const k = Math.min(1, (emberPearls(state) * on.pearl.per) / on.pearl.max);
      const n = k > 0 ? 1 + Math.round(k * 7) : 0;
      for (let i = 0; i < n; i++) {
        const a = clock * 1.1 + (i / n) * TAU;
        pwPearl(ctx, pl.x + Math.cos(a) * 24, pl.y - 15 + Math.sin(a) * 8, 2.9);
      }
    }
    if (on.guard) {
      const { guard } = embers;
      const left = guard.up ? 0 : guard.at - state.t;
      // 다시 생기기 3초 전부터 작게 부풀어 올라온다
      if (guard.up) pwBubble(ctx, pl.x, pl.y - 19, 33, clock, 0.95);
      else if (left < 3) pwBubble(ctx, pl.x, pl.y - 19, 33 * (1 - left / 3), clock, 0.4);
    }
    if (on.posts) {
      for (const lt of state.lanterns) {
        if (!lt.lit || !isOnScreen(camera, lt.x, lt.y - 30, 50)) continue;
        const kick = clamp(1 - (EMBER_POWERS.posts.every - (lt.ballCd ?? 1)) / 0.16, 0, 1);
        pwLamp(ctx, lt.x, lt.y - 44, kick);
      }
      for (const ball of embers.balls) {
        if (!isOnScreen(camera, ball.x, ball.y, 40)) continue;
        pwFireball(ctx, ball.x, ball.y, 8, Math.atan2(ball.vy, ball.vx), clock);
      }
    }
    if (on.spikes && state.phase !== 'ended') {
      // 다음에 쏠 때까지 화살 다섯이 머리 위에 하나씩 뜬다
      const k = clamp(1 - embers.spikeCd / on.spikes.every, 0, 1);
      for (let i = 0; i < 5; i++) {
        const show = clamp(k * 5 - i, 0, 1);
        const a = -Math.PI / 2 + (i - 2) * 0.42;
        if (show > 0) pwArrow(ctx, pl.x + Math.cos(a) * 40, pl.y - 24 + Math.sin(a) * 36, a, 0.3 + 0.08 * show, 0.8 * show);
      }
      for (const s of embers.spines) if (isOnScreen(camera, s.x, s.y, 30)) pwArrow(ctx, s.x, s.y, Math.atan2(s.vy, s.vx), 0.72);
    }
    if (on.brood) {
      for (const b of embers.brood) {
        if (!isOnScreen(camera, b.x, b.y, 30)) continue;
        const leap = b.state === 'leap';
        const turn = state.t * 1.7 + (b.i / on.brood.count) * TAU; // emberRun.js가 도는 각
        const a = leap ? Math.atan2(b.ty - b.hy, b.tx - b.hx) : Math.atan2(Math.cos(turn) * 0.46, -Math.sin(turn));
        pwPlane(ctx, b.x, b.y - (leap ? 34 * clamp(b.t / on.brood.leap, 0, 1) : 34), 0.6, a, 1, leap ? 1 : 0);
      }
    }
    if (embers.roller) {
      const ball = embers.roller;
      if (isOnScreen(camera, ball.x, ball.y, 60)) pwFireball(ctx, ball.x, ball.y, ball.r * 0.86, Math.atan2(ball.vy, ball.vx), clock);
    }
    if (on.friend) for (const f of embers.friends) if (isOnScreen(camera, f.x, f.y, 30)) pwOrb(ctx, f.x, f.y, f.target ? 8 : 6.4, clock, f.id, f.target ? f.vx : 0, f.target ? f.vy : 0);
    if (state.t < embers.walkUntil) {
      const left = embers.walkUntil - state.t;
      const k = clamp(left / 0.6, 0, 1) * (left < 1.5 ? 0.7 + 0.3 * Math.sin(clock * 16) : 1);
      eaBeams(ctx, pl.x, pl.y - 16, 205, clock * 2.3, 0.5 * k);
      ctx.globalAlpha = 0.85 * k;
      ctx.strokeStyle = '#ffe2a0';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(pl.x, pl.y - 8, 33, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(left / (embers.walkDur || left), 0, 1));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (on.quick) {
      const lh = state.lighthouse;
      if (isOnScreen(camera, lh.x, lh.y - 116, 60)) {
        ctx.globalAlpha = 0.8;
        ctx.strokeStyle = '#ffd890';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = clock * 5 + (i / 3) * TAU;
          ctx.moveTo(lh.x + Math.cos(a) * 30, lh.y - 116 + Math.sin(a) * 11);
          ctx.ellipse(lh.x, lh.y - 116, 30, 11, 0, a, a + 0.9);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }
  function drawShard(x, y, s, a) {
    eaGlow(ctx, '#bfeaff', x, y, s * 2.6, 0.6);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(a) * 0.4);
    ctx.fillStyle = 'rgba(214,244,255,0.92)';
    ctx.strokeStyle = '#5aa6d8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.5);
    ctx.lineTo(s * 0.7, 0);
    ctx.lineTo(0, s * 1.2);
    ctx.lineTo(-s * 0.7, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 폭발 층: 예약된 폭발의 심지 · 폭죽이 떨어지는 줄 · 터짐
  function drawFx(state) {
    const embers = state.embers;
    if (embers && embers.on && embers.ready) {
      for (const b of embers.blasts) {
        if (state.t < b.born || !isOnScreen(camera, b.x, b.y, 200)) continue;
        const k = clamp((state.t - b.born) / Math.max(0.01, b.at - b.born), 0, 1);
        if (b.kind === 'popup') pwOrb(ctx, b.x, lerp(b.y - 330, b.y, k * k), 4.4, clock, b.x, 0, 1); // 하늘에서 떨어지는 불꽃 한 줄기
        else eaGlow(ctx, EF_LIGHT[2], b.x, b.y, 10 + 14 * k, 0.5 + 0.5 * k);
      }
    }
    for (const b of bursts) {
      if (!isOnScreen(camera, b.x, b.y, b.r + 20)) continue;
      const k = b.t / b.dur;
      if (EF_LOOK[b.kind].sea) pwSplash(ctx, b.x, b.y, b.r, k, b.seed);
      else if (b.kind === 'popup') caBloom(ctx, b.x, b.y, b.r * 0.9, k, b.seed % 2 ? 'flame' : 'light', b.seed);
      else liRing(ctx, b.x, b.y, b.r * (0.24 + 0.76 * easeOutCubic(k)), b.r * 0.2 * (1 - k) + 2, EF_LIGHT, (1 - k) * 0.85);
    }
  }

  return { reset, handle, update, drawUnder, addLights, drawWorld, drawFx };
}
