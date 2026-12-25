// v0.27 둘째 진화의 움직임(core/evoForms.js)이 남기는 것을 판 안에 그린다: 도는 빛 · 큰 운석과 구덩이 · 솟는 기둥 · 포탄 · 발 구른 자리.
// v0.30: 이 움직임은 이제 진화한 무기(kit.js KIT_EVOLVED form 'b')만 쓴다. 그래서 금 · 주황으로 못 박혀 있던 색을 합친 속성의 색으로 바꿨다.
//   무기의 몸(도깨비불 · 박격포 · 장승 · 로봇 …)은 evoFx.js가 그린다.
// 적의 공격 예고는 빨강이라 이쪽 표시는 속성 색이다. 겹고리는 과녁처럼 보여 쓰지 않는다(오너 테스트 #4).
// 인터페이스(renderer.js): reset · handle(event, state) → 이 모듈만 쓰는 사건이면 true · update(dt, state) · drawUnder(state)
//   · addLights(lighting, state) · drawWorld(state)(조명 위) · drawFx(state)(폭발 층). 상태는 읽기만 한다.
import { TAU, clamp, lerp } from '../core/math.js';
import { addTrauma, isOnScreen } from './camera.js';
import { fusedEl } from '../core/kit.js';
import { eaGlow, eaBurst, eaRingWave } from './emberArt.js';
import { evBeams, evFountain, evRock, evShell, evTrail } from './evoArt.js';
import { faShell, faSwirl } from './formArt.js';
import { rxCrystalSprite, rxLanternSprite } from './rosterFx.js';
import { taColor, taFire, taFleck, taZap } from './toolArt.js';

const FF_MAX = 60;
const FF_HOP = 0.24;
const FF_PILLAR = 0.62;
const FF_FROST = 0.6;
const FF_TAIL = 7; // 던지는 등불 꼬리 표본 수

export function createFormFx({ ctx, camera, particles }) {
  let clock = 0;
  let items = []; // { kind: hop | burst | pillar | frost | wave, t, dur, … }
  let tails = []; // 던지는 등불: 등불마다 지난 자리 [{ x, y }]
  let sweep = null; // 도는 빛기둥 { a, k }: 계산(1/60초)보다 자주 그려도 끊기지 않게 각도를 스스로 돌린다

  function reset() {
    items = [];
    tails = [];
    sweep = null;
  }
  function push(item) {
    if (items.length >= FF_MAX) items.shift();
    item.t = 0;
    items.push(item);
  }
  const near = (x, y, r = 60) => isOnScreen(camera, x, y, r);
  const tint = (state, id) => taColor(fusedEl(state, id)) || '#ffb04a'; // 합친 속성의 색

  function handle(event, state) {
    switch (event.type) {
      case 'pillar':
        return true; // 반 바퀴마다 한 번(소리만). 줄기는 state.formFx.beam을 보고 늘 그린다
      case 'fireflyHop':
        if (near((event.x0 + event.x1) / 2, (event.y0 + event.y1) / 2, 100)) push({ kind: 'hop', dur: FF_HOP, x0: event.x0, y0: event.y0, x1: event.x1, y1: event.y1, el: fusedEl(state, 'firefly') });
        return true;
      case 'orbitToss':
        tails = [];
        return true;
      case 'bigStarWarn':
        return true;
      case 'bigStarFall':
        push({ kind: 'burst', dur: 0.6, x: event.x, y: event.y - 8, r: event.r * 1.05, color: tint(state, 'meteor'), spokes: 16 });
        if (near(event.x, event.y, event.r)) {
          addTrauma(camera, 0.2);
          particles.burst(event.x, event.y - 10, 16, { kind: 'spark', speed: 330, life: 0.45, size: 3, color: tint(state, 'meteor'), gravity: 260 });
        }
        return true;
      case 'firePillar':
        push({ kind: 'pillar', dur: FF_PILLAR, x: event.x, y: event.y, r: event.r, el: fusedEl(state, 'blaze') });
        if (near(event.x, event.y)) particles.burst(event.x, event.y - 20, 6, { speed: 110, life: 0.6, size: 3.2, color: tint(state, 'blaze'), gravity: -150 });
        return true;
      case 'iceSpread':
        for (const p of event.points) if (near(p.x, p.y, 80)) push({ kind: 'frost', dur: FF_FROST, x0: event.x, y0: event.y, x1: p.x, y1: p.y });
        return true;
      case 'netZap':
        return true;
      case 'shellShot':
        if (near(event.x, event.y)) {
          particles.spawn({ kind: 'glow', x: event.x, y: event.y, size: 26, life: 0.14, color: tint(state, 'turret') });
          particles.burst(event.x, event.y, 3, { kind: 'smoke', color: 'rgba(120,104,104,0.4)', speed: 40, life: 0.5, size: 6, endSize: 13, additive: false, gravity: -30 });
        }
        return true;
      case 'shellBoom':
        push({ kind: 'burst', dur: 0.44, x: event.x, y: event.y - 8, r: event.r * 0.92, color: tint(state, 'turret'), spokes: 11 });
        if (near(event.x, event.y, event.r)) {
          if (event.kills > 2) addTrauma(camera, 0.06);
          particles.burst(event.x, event.y - 8, 5, { kind: 'spark', speed: 240, life: 0.35, size: 2.6, color: tint(state, 'turret'), gravity: 200 });
        }
        return true;
      case 'bomblets':
        return true;
      case 'bombletBoom':
        push({ kind: 'burst', dur: 0.36, x: event.x, y: event.y - 6, r: event.r * 0.95, color: '#ffb04a', spokes: 7 });
        return true;
      case 'crowStomp':
        push({ kind: 'wave', dur: 0.36, x: event.x, y: event.y, r: event.r, color: tint(state, 'scarecrow') });
        if (near(event.x, event.y)) addTrauma(camera, 0.05);
        if (near(event.x, event.y)) particles.burst(event.x, event.y, 5, { kind: 'smoke', color: 'rgba(150,130,96,0.42)', speed: 90, life: 0.42, size: 5, endSize: 12, additive: false });
        return true;
      default:
        return false;
    }
  }

  function update(dt, state) {
    clock += dt;
    for (let i = items.length - 1; i >= 0; i--) {
      items[i].t += dt;
      if (items[i].t >= items[i].dur) items.splice(i, 1);
    }
    const beam = state && state.formFx && state.formFx.beam;
    if (!beam) sweep = null;
    else {
      if (!sweep) sweep = { a: beam.a, k: 0 };
      // 싸우는 동안은 환하게, 닿는 적이 없으면 옅게, 판이 끝나면(새벽 · 쓰러짐) 사라진다
      const live = state.phase === 'playing' || state.phase === 'cards' || state.phase === 'chest';
      sweep.k += clamp((live ? (state.t - beam.hitAt < 1.6 ? 1 : 0.38) : 0) - sweep.k, -dt * 1.6, dt * 3);
      if (state.phase === 'playing') sweep.a += beam.rate * dt;
      const off = Math.atan2(Math.sin(beam.a - sweep.a), Math.cos(beam.a - sweep.a));
      sweep.a += Math.abs(off) > 0.6 ? off : off * Math.min(1, dt * 14);
    }
    // 던지는 등불의 지난 자리
    const fx = state && state.weaponFx;
    const orbs = state && state.orbiters;
    if (!fx || !(fx.toss > 0.02) || !orbs || !orbs.length) {
      if (tails.length) tails = [];
      return;
    }
    for (let i = 0; i < orbs.length; i++) {
      const tail = tails[i] || (tails[i] = []);
      tail.push({ x: orbs[i].x, y: orbs[i].y });
      if (tail.length > FF_TAIL) tail.shift();
    }
  }

  // 인물 아래: 큰 별이 떨어질 자리와 구덩이 · 회오리 · 포탄 그림자 · 발 구른 자리
  function drawUnder(state) {
    const form = state.formFx;
    if (form) {
      for (const crater of form.craters) {
        if (!near(crater.x, crater.y, crater.r)) continue;
        const k = clamp((state.t - crater.at) / 0.12, 0, 1) * clamp((crater.until - state.t) / 0.5, 0, 1);
        ctx.globalAlpha = 0.6 * k;
        ctx.fillStyle = '#170a0c';
        ctx.beginPath();
        ctx.ellipse(crater.x, crater.y, crater.r, crater.r * 0.72, 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
        eaGlow(ctx, tint(state, 'meteor'), crater.x, crater.y, crater.r * 1.25, 0.5 * k); // 붉은 원은 적의 공격이다. 내 구덩이는 속성 색
      }
      for (const star of form.stars) {
        if (!near(star.x, star.y, star.r)) continue;
        const k = clamp((state.t - star.at) / (star.impactAt - star.at), 0, 1);
        ctx.globalAlpha = 0.16 + 0.12 * k;
        ctx.fillStyle = tint(state, 'meteor');
        ctx.beginPath();
        ctx.ellipse(star.x, star.y, star.r * (0.35 + 0.65 * k), star.r * 0.72 * (0.35 + 0.65 * k), 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      for (const shell of form.shells) shadow(shell, state.t, 9);
      for (const piece of form.bomblets) shadow(piece, state.t, 6);
    }
    if (state.builds) for (const totem of state.builds.totems) if (totem.swirl > 1 && near(totem.x, totem.y, totem.swirl)) faSwirl(ctx, totem.x, totem.y, totem.swirl * 0.8, clock, 0.62 * clamp((totem.until - state.t) / 0.6, 0, 1), tint(state, 'totem'));
    for (const item of items) if (item.kind === 'wave' && near(item.x, item.y)) eaRingWave(ctx, item.x, item.y, item.r, item.t / item.dur, item.color);
  }
  function shadow(shot, t, r) {
    const k = clamp((t - shot.at) / (shot.hitAt - shot.at), 0, 1);
    const x = lerp(shot.x0, shot.x, k);
    const y = lerp(shot.y0 + (shot.y0 === shot.y ? 0 : 12), shot.y, k);
    if (!near(x, y, 20)) return;
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#05060c';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.45, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function addLights(lighting, state) {
    let used = 0;
    for (const item of items) {
      if (used >= 10) break;
      const k = 1 - item.t / item.dur;
      if (item.kind === 'burst') lighting.add(item.x, item.y, item.r * 1.6, 0.85 * k, item.color, 0.3 * k);
      else if (item.kind === 'pillar') lighting.add(item.x, item.y - 24, 120, 0.9 * k, taColor(item.el) || '#ff9a4a', 0.26 * k);
      else continue;
      used++;
    }
    const form = state.formFx;
    if (!form) return;
    if (sweep && form.beam) {
      for (const side of [0, Math.PI]) for (const q of [0.38, 0.78]) {
        lighting.add(state.player.x + Math.cos(sweep.a + side) * form.beam.length * q, state.player.y - 8 + Math.sin(sweep.a + side) * form.beam.length * q, 66, 0.6 * sweep.k, tint(state, 'split'), 0.16 * sweep.k);
      }
    }
    for (const crater of form.craters) lighting.add(crater.x, crater.y, crater.r * 1.5, 0.8 * clamp((crater.until - state.t) / 0.5, 0, 1), tint(state, 'meteor'), 0.22);
    for (const star of form.stars) lighting.add(star.x, star.y - 10, star.r * 1.3, 0.55, tint(state, 'meteor'), 0.2);
    for (let i = 0; i < form.shells.length && i < 6; i++) lighting.add(form.shells[i].x, form.shells[i].y, 40, 0.4, tint(state, 'turret'), 0.12);
    if (form.net) for (const link of form.net.links) for (const q of [0.25, 0.75]) lighting.add(lerp(link.x0, link.x1, q), lerp(link.y0, link.y1, q), 64, 0.5, '#d8c4ff', 0.16);
  }

  function airborne(shot, t, lift) {
    const k = clamp((t - shot.at) / (shot.hitAt - shot.at), 0, 1);
    return { k, x: lerp(shot.x0, shot.x, k), y: lerp(shot.y0, shot.y - 6, k) - Math.sin(k * Math.PI) * lift };
  }

  // 조명 위(어둠에 묻히지 않게)
  function drawWorld(state) {
    if (state.phase === 'fallen') return;
    const form = state.formFx;
    if (form) {
      for (const crater of form.craters) {
        if (!near(crater.x, crater.y, crater.r)) continue;
        const k = clamp((state.t - crater.at) / 0.15, 0, 1) * clamp((crater.until - state.t) / 0.5, 0, 1);
        const el = fusedEl(state, 'meteor');
        if (!el || el === 'flame') taFire(ctx, crater.x, crater.y, crater.r * 0.9, clock, crater.id, k);
        else for (let i = 0; i < 12; i++) {
          const a = i * 2.4 + crater.id;
          const d = crater.r * (0.25 + 0.62 * ((i * 0.618) % 1));
          taFleck(ctx, el, crater.x + Math.cos(a) * d, crater.y + Math.sin(a) * d * 0.72, (8 + (i % 3) * 2.4) * k, clock, i + crater.id, 0.95);
        }
      }
      if (form.net && form.net.links.length) paintNet(form.net, state);
      for (const piece of form.bomblets) {
        const at = airborne(piece, state.t, 34);
        if (near(at.x, at.y, 20)) faShell(ctx, at.x, at.y, 4.6, clock + piece.x);
      }
      for (const shell of form.shells) {
        const at = airborne(shell, state.t, 74);
        if (near(at.x, at.y, 30)) evShell(ctx, at.x, at.y, 8.6, clock, fusedEl(state, 'turret'));
      }
      for (const star of form.stars) {
        const k = clamp((state.t - star.at) / (star.impactAt - star.at), 0, 1);
        if (k > 0.2 && near(star.x, star.y, 260)) evRock(ctx, star.x, star.y - 14, 34, (k - 0.2) / 0.8, clock, star.id, fusedEl(state, 'meteor'));
      }
    }
    if (state.experiment === 'weaver') paintWraps(state);
    if (tails.length) paintToss(state);
  }

  // 번개 그물: 장판과 장판(그리고 다올) 사이에 늘 흐르는 번개. 때리는 순간 굵고 환하다
  function paintNet(net, state) {
    const kick = clamp(1 - (state.t - net.hitAt) / 0.2, 0, 1);
    const flick = Math.floor(clock * 15);
    net.links.forEach((link, i) => taZap(ctx, [{ x: link.x0, y: link.y0 }, { x: link.x1, y: link.y1 }], 0.3 * (1 - kick), 17 + flick * 31 + i * 7, 0.7 + 0.5 * kick));
  }

  // 가시덩굴에 걸린 적: 초록 줄기 두 가닥이 몸을 감고 잎이 돋는다
  function paintWraps(state) {
    let shown = 0;
    for (const enemy of state.enemies) {
      if (enemy.dead || !(enemy.silkUntil > state.t) || shown >= 30 || !near(enemy.x, enemy.y, 20)) continue;
      shown++;
      const r = enemy.radius * 1.15;
      for (const [w, color] of [[4.6, '#14261a'], [2.8, '#79c24e'], [1, '#e2ffc0']]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        for (let i = 0; i < 2; i++) {
          const y = enemy.y - enemy.radius * (0.35 + i * 0.85);
          ctx.moveTo(enemy.x + r, y);
          ctx.ellipse(enemy.x, y, r, r * 0.34, i ? 0.24 : -0.24, 0, TAU);
        }
        ctx.stroke();
      }
    }
  }

  // 던지는 등불: 지나온 자리에 굵어지는 불빛 띠, 등불은 커진다
  function paintToss(state) {
    for (const tail of tails) {
      if (tail.length < 3) continue;
      for (const [w, color, alpha] of [[8.6, '#74400a', 0.42], [6.6, '#ffb53a', 0.85], [2.6, '#fff0a4', 0.95]]) {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let side = 0; side < 2; side++) {
          for (let j = 0; j < tail.length; j++) {
            const i = side ? tail.length - 1 - j : j;
            const p = tail[Math.max(0, i - 1)];
            const q = tail[Math.min(tail.length - 1, i + 1)];
            const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
            const half = ((i / (tail.length - 1)) * w) * (side ? -1 : 1);
            const px = tail[i].x - ((q.y - p.y) / d) * half;
            const py = tail[i].y + ((q.x - p.x) / d) * half;
            if (!side && j === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
        }
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    const orbs = state.orbiters || [];
    const s = 1.35 + 0.35 * (state.weaponFx ? state.weaponFx.toss : 0);
    for (const orb of orbs) {
      eaGlow(ctx, '#ffd27a', orb.x, orb.y, 22 * s, 0.45);
      ctx.drawImage(rxLanternSprite(), orb.x - 7 * s, orb.y - 9.6 * s, 14 * s, 18 * s);
    }
  }

  // 폭발 층
  function drawFx(state) {
    const beam = state && state.formFx && state.formFx.beam;
    if (sweep && beam && sweep.k > 0.01) {
      evBeams(ctx, state.player.x, state.player.y - 8, sweep.a, beam.length * Math.min(1, 0.4 + 1.5 * sweep.k), beam.width, clock, fusedEl(state, 'split'), 0.94 * sweep.k, 15);
    }
    for (const item of items) {
      const k = item.t / item.dur;
      switch (item.kind) {
        case 'hop': {
          const mx = lerp(item.x0, item.x1, Math.min(1, k * 2.2));
          const my = lerp(item.y0, item.y1, Math.min(1, k * 2.2));
          if (item.el === 'thunder') taZap(ctx, [{ x: item.x0, y: item.y0 }, { x: mx, y: my }], k * 0.8, 23 + Math.round(item.x0 + item.y0), 0.8);
          else {
            // 통 튄 자취: 끝이 굵어지는 굽은 띠
            const pts = [];
            for (let i = 0; i <= 6; i++) pts.push({ x: lerp(item.x0, mx, i / 6), y: lerp(item.y0, my, i / 6) - Math.sin((i / 6) * Math.PI) * 13 });
            evTrail(ctx, pts, 6 * (1 - k * 0.6), item.el, 1 - k);
          }
          break;
        }
        case 'pillar':
          if (near(item.x, item.y, 140)) {
            ctx.globalAlpha = 0.9;
            evFountain(ctx, item.x, item.y + 6, item.r * 0.88, 108, clamp(k, 0.001, 0.999), clock, item.el); // 더 높으면 등대와 주인공을 통째로 가린다
            ctx.globalAlpha = 1;
          }
          break;
        case 'frost': {
          const grow = Math.min(1, k * 4);
          const fade = 1 - clamp((k - 0.4) / 0.6, 0, 1);
          const x = lerp(item.x0, item.x1, grow);
          const y = lerp(item.y0, item.y1, grow);
          ctx.save();
          ctx.lineCap = 'round';
          for (const [width, color, alpha] of [[9, '#4fa8f0', 0.32], [2.6, '#f0fbff', 0.9]]) {
            ctx.globalAlpha = alpha * fade;
            ctx.lineWidth = width;
            ctx.strokeStyle = color;
            ctx.beginPath();
            ctx.moveTo(item.x0, item.y0 - 4);
            ctx.lineTo(x, y - 4);
            ctx.stroke();
          }
          ctx.globalAlpha = fade;
          const s = 17 * grow;
          ctx.drawImage(rxCrystalSprite(), (item.x0 + x) / 2 - s / 2, (item.y0 + y) / 2 - s * 0.95, s, s * 1.14);
          ctx.restore();
          break;
        }
        case 'burst':
          if (near(item.x, item.y, item.r)) eaBurst(ctx, item.x, item.y, item.r, clamp(k, 0.001, 0.999), item.color, item.spokes);
          break;
        default:
          break;
      }
    }
  }

  return { reset, handle, update, drawUnder, addLights, drawWorld, drawFx, killCauses: new Set(['pillar', 'crater', 'firePillar', 'iceSpread', 'net', 'shell', 'bomblet', 'stomp']) };
}
