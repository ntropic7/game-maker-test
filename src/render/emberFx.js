// v0.27 불씨 능력을 판 안에 그린다(움직임은 core/emberRun.js, 그림 조각은 emberArt.js).
// 능력 하나하나가 화면에서 한눈에 달라 보여야 한다: 불길 · 금빛 거미줄 · 구르는 밤송이 · 도는 빛줄기 · 불나방 떼 · 폭죽.
// 적의 공격은 빨강, 적의 거미줄은 희끄무레하다. 이쪽은 늘 주황과 금빛이라 겹쳐도 헷갈리지 않는다.
// 인터페이스(renderer.js): reset · handle(event, state) → 이 모듈만 쓰는 사건이면 true · update(dt, state) · drawUnder(state)
//   · addLights(lighting, state) · drawWorld(state)(조명 위) · drawFx(state)(폭발 층). 상태는 읽기만 한다.
import { TAU, clamp, lerp } from '../core/math.js';
import { addTrauma, addFlash, isOnScreen } from './camera.js';
import { eaGlow, eaFlame, eaRoller, eaWeb, eaSpider, eaFireMoth, eaThorn, eaBall, eaBurst, eaRingWave, eaBeams, eaFirework } from './emberArt.js';
import { EMBER_POWERS } from '../core/config.js';

const EF_WORK = Object.freeze(['#ff8ad0', '#ffd25a', '#7fe6ff', '#9affa0', '#ffa05a', '#c8a0ff']);
const EF_BURST_MAX = 44;
const EF_LOOK = Object.freeze({
  chain: Object.freeze({ dur: 0.4, color: '#ff8a3a', spokes: 8 }),
  posts: Object.freeze({ dur: 0.38, color: '#ff9a3a', spokes: 7 }),
  walker: Object.freeze({ dur: 0.62, color: '#ffc860', spokes: 0, light: 0.3 }),
  popup: Object.freeze({ dur: 0.75, color: '#ffd25a', spokes: 0 }),
  friend: Object.freeze({ dur: 0.36, color: '#ffb04a', spokes: 7 }),
  bite: Object.freeze({ dur: 0.24, color: '#ffc86a', spokes: 5 }),
  gain: Object.freeze({ dur: 0.7, color: '#ffb04a', spokes: 16 }),
});

export function createEmberFx({ ctx, camera, particles }) {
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
    const look = EF_LOOK[kind];
    if (!look) return;
    if (bursts.length >= EF_BURST_MAX) bursts.shift();
    bursts.push({ kind, x, y, r, t: 0, look, color: kind === 'popup' ? EF_WORK[Math.floor(Math.random() * EF_WORK.length)] : look.color });
  }

  function handle(event, state) {
    switch (event.type) {
      case 'emberBlast':
        burst(event.kind, event.x, event.y, event.kind === 'walker' ? event.r : event.r * 0.82);
        if (event.kind === 'walker') addTrauma(camera, 0.07);
        else if (event.kind === 'popup' && isOnScreen(camera, event.x, event.y, 40)) {
          addTrauma(camera, 0.045);
          particles.burst(event.x, event.y, 5, { speed: 170, life: 0.55, size: 2.4, color: EF_WORK[Math.floor(Math.random() * EF_WORK.length)], gravity: 160 });
        } else if (isOnScreen(camera, event.x, event.y, 40)) particles.burst(event.x, event.y, 3, { kind: 'spark', speed: 190, life: 0.3, size: 2.4, color: '#ffc870' });
        return true;
      case 'emberBite':
        burst('bite', event.x, event.y, 20);
        return true;
      case 'emberSpikes':
        particles.burst(event.x, event.y - 14, 8, { kind: 'spark', speed: 260, life: 0.26, size: 2.6, color: '#ffd890' });
        return true;
      case 'emberFriend':
        particles.burst(event.x, event.y - 8, 4, { speed: 70, life: 0.5, size: 3, color: '#ffc04a', gravity: -60 });
        return true;
      case 'emberBounce':
        if (isOnScreen(camera, event.x, event.y, 30)) particles.burst(event.x, event.y, 6, { kind: 'spark', speed: 200, life: 0.28, size: 2.4, color: '#ffb050' });
        return true;
      case 'emberWalk':
        burst('gain', event.x, event.y - 12, 120);
        return true;
      case 'emberFire':
        particles.burst(event.x, event.y, 7, { speed: 90, life: 0.6, size: 3, color: '#ff9a40', gravity: -110 });
        return true;
      case 'emberPicked':
        burst('gain', event.x, event.y - 14, 150);
        addFlash(camera, 0.22, '#ffcf8a');
        particles.burst(event.x, event.y - 14, 22, { speed: 210, life: 0.9, size: 3.6, color: '#ffb04a', gravity: -40 });
        return true;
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
      if (bursts[i].t >= bursts[i].look.dur) bursts.splice(i, 1);
    }
    const on = state && state.embers && state.embers.on;
    if (!on) return;
    let people = 0;
    for (const member of state.line) if (!member.seal) people++;
    const want = on.crowd ? Math.min(1, (people * on.crowd.per) / on.crowd.max) : 0;
    crowdK += (want - crowdK) * (1 - Math.exp(-5 * dt));
    soloK += ((on.solo && !state.line.length ? 1 : 0) - soloK) * (1 - Math.exp(-9 * dt));
    // 떠오르는 불티: 구르는 밤송이 · 가벼운 발(움직일 때만)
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

  // 인물 아래: 불길 바닥 빛 · 모닥불 바닥
  function drawUnder(state) {
    const embers = state.embers;
    if (!embers || !embers.on || !embers.ready) return;
    const fire = embers.fire;
    if (embers.on.stand && fire.r > 1) {
      const pl = state.player;
      eaGlow(ctx, '#ff7a2a', pl.x, pl.y, fire.r * 1.25, 0.5);
    }
  }

  function addLights(lighting, state) {
    const embers = state.embers;
    for (let i = 0, used = 0; i < bursts.length && used < 9; i++) {
      const b = bursts[i];
      const k = 1 - b.t / b.look.dur;
      const dim = b.look.light ?? 1;
      lighting.add(b.x, b.y, b.r * 1.5, 0.85 * k * dim, b.color, 0.35 * k * dim);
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
    if (state.t < embers.walkUntil) lighting.add(pl.x, pl.y - 12, 235, 0.9, '#ffe0a0', 0.16);
    if (embers.fire.r > 1) lighting.add(pl.x, pl.y, embers.fire.r * 1.5, 0.95, '#ff9a4a', 0.3);
    if (crowdK > 0.05) lighting.add(pl.x, pl.y - 8, 70 + 90 * crowdK, 0.8 * crowdK, '#ffb04a', 0.28);
    for (let i = 0; i < embers.balls.length && i < 8; i++) lighting.add(embers.balls[i].x, embers.balls[i].y, 52, 0.7, '#ff9a4a', 0.3);
    for (let i = 0; i < embers.friends.length && i < 8; i += 2) lighting.add(embers.friends[i].x, embers.friends[i].y, 46, 0.55, '#ffb04a', 0.2);
  }

  // 조명 위(어둠에 묻히지 않게)
  function drawWorld(state) {
    const embers = state.embers;
    if (!embers || !embers.on || !embers.ready || state.phase === 'fallen') return;
    const on = embers.on;
    const pl = state.player;
    if (on.webs) {
      for (const w of embers.webs) {
        if (!isOnScreen(camera, w.x, w.y, w.r + 10)) continue;
        eaWeb(ctx, w.x, w.y, w.r * clamp(w.t / 0.16, 0.4, 1), 0.62 * clamp((w.life - w.t) / 0.8, 0, 1), w.id * 1.7);
      }
      let shown = 0;
      for (const enemy of state.enemies) {
        if (enemy.dead || !(enemy.snaredUntil > state.t) || shown >= 26 || !isOnScreen(camera, enemy.x, enemy.y, 20)) continue;
        eaWeb(ctx, enemy.x, enemy.y - enemy.radius * 0.7, enemy.radius * 1.25, 0.8, enemy.id);
        shown++;
      }
    }
    if (on.trail) {
      for (const p of embers.trail) {
        if (!isOnScreen(camera, p.x, p.y, 40)) continue;
        const k = clamp(p.t / 0.12, 0, 1) * clamp((p.life - p.t) / 0.7, 0, 1);
        eaGlow(ctx, '#ff7a2a', p.x, p.y, p.r * 1.25, 0.42 * k);
        const side = p.id % 2 ? 1 : -1;
        eaFlame(ctx, p.x - 7 * side, p.y + 6, 27 * k, clock, p.id, 0.95);
        eaFlame(ctx, p.x + 8 * side, p.y - 1, 20 * k, clock, p.id + 0.5, 0.85);
      }
    }
    if (on.crowd && crowdK > 0.04) {
      eaGlow(ctx, '#ffb24a', pl.x, pl.y - 12, 26 + 50 * crowdK, 0.5 * crowdK);
      const n = 4 + Math.round(6 * crowdK);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + clock * 1.7;
        eaFlame(ctx, pl.x + Math.cos(a) * (17 + 7 * crowdK), pl.y + 3 + Math.sin(a) * 8, 9 + 17 * crowdK, clock, i, 0.35 + 0.6 * crowdK);
      }
    }
    if (on.solo && soloK > 0.05) eaGlow(ctx, '#8ae8ff', pl.x, pl.y - 6, 34, 0.55 * soloK);
    if (on.glass) {
      for (let i = 0; i < 3; i++) {
        const a = clock * 1.5 + (i / 3) * TAU;
        drawShard(pl.x + Math.cos(a) * 25, pl.y - 20 + Math.sin(a) * 9, 5.4, a);
      }
    }
    if (on.stand && embers.fire.r > 1) {
      const r = embers.fire.r;
      const n = clamp(Math.round(r / 6.4), 9, 28);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + clock * 0.3;
        eaFlame(ctx, pl.x + Math.cos(a) * r, pl.y + 4 + Math.sin(a) * r, 21 + r * 0.05, clock, i, 0.95);
      }
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = '#ffb050';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pl.x, pl.y, r, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (on.posts) {
      for (const lt of state.lanterns) {
        if (!lt.lit || !isOnScreen(camera, lt.x, lt.y - 30, 50)) continue;
        const kick = clamp(1 - (EMBER_POWERS.posts.every - (lt.ballCd ?? 1)) / 0.16, 0, 1);
        eaGlow(ctx, '#ff9a3a', lt.x, lt.y - 44, 30 + 16 * kick, 0.7 + 0.3 * kick);
        eaFlame(ctx, lt.x, lt.y - 38, 25 + 10 * kick, clock, lt.x, 1);
      }
      for (const ball of embers.balls) {
        if (!isOnScreen(camera, ball.x, ball.y, 40)) continue;
        eaGlow(ctx, '#ff8a3a', ball.x, ball.y, 24, 0.8);
        eaBall(ctx, ball.x, ball.y, Math.atan2(ball.vy, ball.vx), 0.95);
      }
    }
    if (on.spikes && state.phase !== 'ended') {
      // 다음 가시까지 어깨 위 가시가 자란다
      const k = clamp(1 - embers.spikeCd / on.spikes.every, 0.15, 1);
      for (let i = 0; i < 9; i++) {
        const a = Math.PI + (i / 8) * Math.PI;
        eaThorn(ctx, pl.x + Math.cos(a) * (17 + 5 * k), pl.y - 17 + Math.sin(a) * (17 + 5 * k), a, 0.3 + 0.36 * k);
      }
      for (const s of embers.spines) if (isOnScreen(camera, s.x, s.y, 30)) eaThorn(ctx, s.x, s.y, Math.atan2(s.vy, s.vx), 0.86);
    }
    if (on.brood) {
      for (const b of embers.brood) {
        if (!isOnScreen(camera, b.x, b.y, 30)) continue;
        eaGlow(ctx, '#ffb04a', b.x, b.y - 6 - (b.up || 0), 22, 0.6);
        eaSpider(ctx, b.x, b.y - (b.up || 0), 1.12, b.state === 'leap' ? 2 : Math.floor(clock * 9 + b.i) % 2, b.face < 0);
      }
    }
    if (embers.roller) {
      const ball = embers.roller;
      if (isOnScreen(camera, ball.x, ball.y, 60)) {
        eaGlow(ctx, '#ff7a2a', ball.x, ball.y, ball.r * 2.1, 0.75);
        eaFlame(ctx, ball.x - 8, ball.y - ball.r * 0.5, 24, clock, 1, 0.9);
        eaFlame(ctx, ball.x + 7, ball.y - ball.r * 0.55, 30, clock, 2, 0.9);
        eaRoller(ctx, ball.x, ball.y, ball.r, ball.a);
      }
    }
    if (on.friend) {
      for (const f of embers.friends) {
        if (!isOnScreen(camera, f.x, f.y, 30)) continue;
        eaGlow(ctx, '#ffa53a', f.x, f.y, f.target ? 24 : 18, 0.75);
        eaFireMoth(ctx, f.x, f.y, 0.72, clock, f.id, f.target ? Math.atan2(f.vy, f.vx) + Math.PI / 2 : 0);
      }
    }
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
        if (b.kind === 'popup') {
          // 하늘에서 떨어지는 불꽃 한 줄기
          const y = lerp(b.y - 330, b.y, k * k);
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.9 * k;
          ctx.strokeStyle = '#ffe9b0';
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(b.x, y);
          ctx.lineTo(b.x, y - 46);
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
          eaGlow(ctx, '#ffe6a0', b.x, y, 13, 0.95);
        } else eaGlow(ctx, '#ff9a3a', b.x, b.y, 10 + 14 * k, 0.5 + 0.5 * k);
      }
    }
    for (const b of bursts) {
      if (!isOnScreen(camera, b.x, b.y, b.r + 20)) continue;
      const k = b.t / b.look.dur;
      if (b.kind === 'popup') eaFirework(ctx, b.x, b.y, b.r * 0.9, k, b.color);
      else if (b.kind === 'walker') eaRingWave(ctx, b.x, b.y, b.r, k, b.color);
      else eaBurst(ctx, b.x, b.y, b.r, k, b.color, b.look.spokes);
    }
  }

  return { reset, handle, update, drawUnder, addLights, drawWorld, drawFx };
}
