// v0.30 진화한 무기를 판 안에 그린다 + 진화하는 순간의 연출(그림 조각 evoArt.js, 움직임 core/evoTools.js · tools.js · weapons.js · evoForms.js).
// 바탕 무기는 toolFx · rosterFx · arsenalFx · threadFx가 그리고, 진화한 무기는 여기서만 그린다(그쪽은 fusedEl이면 건너뛴다).
// 도는 빛 · 포탄 · 솟는 기둥 · 큰 운석처럼 state.formFx에 있는 것은 formFx.js가 같은 조각으로 그린다.
// 인터페이스(renderer.js): reset · handle(event, state) → 이 모듈만 쓰는 사건이면 true · update(dt, state) · drawUnder · collect(push, state) · drawItem(item, state)
//   · addLights(lighting, state) · drawWorld(조명 위) · drawFx(폭발 층) · drawTop(state, drawHero)(맨 위: 진화 연출). 상태는 읽기만 한다.
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { EVO_SPEC, FUSE_SPEC, TOOL_SPEC, fusedEl, fusedName } from '../core/kit.js';
import { addTrauma, addFlash, isOnScreen } from './camera.js';
import { eaGlow } from './emberArt.js';
import { kiCanvas } from './kitIcon.js';
import { pfTextSprite } from './practiceFx.js';
import { taBee, taChain, taColor, taFleck, taTop } from './toolArt.js';
import { vxBand, vxBoom, vxPalette } from './vfxArt.js';
import {
  evBell, evClap, evClapHit, evCloud, evDrop, evFuse, evJangseung, evKing, evLantern, evMace, evMaceTrail, evMine, evMortar, evQueen, evRobot, evRock, evShow, evSprinkler, evSprinklerHead,
  evStar, evTrail, evVine, evWheel, evWhite, evWisp,
} from './evoArt.js';

const EF_MAX = 70;
const EF_TAIL = 11; // 여왕벌이 지난 자리 표본 수
// 진화하는 순간(초): 속성이 날아들고 → 하얀 그림자가 번갈아 바뀌고 → 새 모습이 튀어나온다 → 멎은 시간이 풀리며 물결이 화면을 쓴다
const EF_JOIN = 0.36;
const EF_SHOW = 0.84;
const EF_STOP = FUSE_SPEC.stop;
const EF_NAME = EF_STOP + 0.75; // 새 이름이 떠 있는 동안
const EF_SHAPES = Object.freeze({ thunder: 'spark', flame: 'dot', frost: 'spark', venom: 'dot', gust: 'spark', blast: 'dot' });

export function createEvoFx({ ctx, camera, particles }) {
  let clock = 0;
  let items = []; // { kind, t, dur, … }
  let fusing = null; // 진화 연출 { weapon, el, x, y, t, popped }
  let tail = []; // 여왕벌이 지난 자리
  let cloudK = 0;
  let sprayK = 0;
  let bellK = 0;
  let maceK = 0;

  function reset() {
    items = [];
    fusing = null;
    tail = [];
    cloudK = 0;
    sprayK = 0;
    bellK = 0;
    maceK = 0;
  }
  function push(item) {
    if (items.length >= EF_MAX) items.shift();
    item.t = 0;
    items.push(item);
  }
  const near = (x, y, r = 60) => isOnScreen(camera, x, y, r);
  // 주인공 몸에 겹치면 옅게
  const offHero = (player, x, y, inner, span) => clamp((Math.hypot(x - player.x, y - player.y + 18) - inner) / span, 0.25, 1);

  function handle(event, state) {
    switch (event.type) {
      case 'toolSwat': {
        if (!event.clap) return false;
        push({ kind: 'clap', dur: 0.36, x: event.x, y: event.y, r: event.r, a: event.a, wide: event.wide, el: fusedEl(state, 'swatter') });
        if (near(event.x, event.y, event.r)) addTrauma(camera, event.hits > 4 ? 0.12 : 0.06);
        return true;
      }
      case 'toolRain':
        if (near(event.x, event.y)) push({ kind: 'drop', dur: 0.4, x: event.x, y: event.y, r: event.r, el: fusedEl(state, 'coil'), seed: 1 + Math.floor(Math.random() * 900) });
        return true;
      case 'toolShock':
        push({ kind: 'shock', dur: 0.36, x: event.x, y: event.y, r: event.r, el: fusedEl(state, 'top') });
        if (near(event.x, event.y, event.r)) addTrauma(camera, event.hits > 3 ? 0.08 : 0.04);
        return true;
      case 'toolMine': {
        const el = fusedEl(state, 'landmine');
        if (!el) return false;
        push({ kind: 'boom', dur: 0.42, x: event.x, y: event.y - 6, r: event.r, color: taColor(el), turn: event.x });
        if (near(event.x, event.y, event.r)) {
          addTrauma(camera, 0.06);
          particles.burst(event.x, event.y - 6, 7, { kind: 'spark', speed: 290, life: 0.36, size: 3, color: taColor(el), gravity: 220 });
        }
        return true;
      }
      case 'toolGong':
        if (!event.bell) return false;
        bellK = 1;
        addTrauma(camera, 0.05);
        return true;
      case 'toolTurn':
        if (near(event.x, event.y)) particles.burst(event.x, event.y, 4, { kind: 'smoke', color: 'rgba(200,190,170,0.4)', speed: 110, life: 0.3, size: 5, endSize: 12, additive: false });
        return true;
      case 'queenDash':
        return true;
      case 'fused':
        fusing = { weapon: event.weapon, el: event.el, x: event.x, y: event.y, t: 0, popped: false };
        return true;
      case 'fuseWipe': {
        const color = taColor(event.el);
        push({ kind: 'wipe', dur: 0.85, x: event.x, y: event.y, r: event.r, el: event.el });
        addFlash(camera, 0.24, color);
        addTrauma(camera, 0.6);
        particles.burst(event.x, event.y - 12, 46, { kind: EF_SHAPES[event.el], speed: 520, life: 0.9, size: 4, color, drag: 1.8 });
        return true;
      }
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
    if (fusing) {
      fusing.t += dt;
      if (!fusing.popped && fusing.t >= EF_SHOW) {
        fusing.popped = true;
        addFlash(camera, 0.2, '#fff6dc');
        addTrauma(camera, 0.3);
      }
      if (fusing.t > EF_NAME + 0.3) fusing = null;
    }
    bellK = Math.max(0, bellK - dt * 1.7);
    const tools = state && state.tools;
    if (!tools || !state.draft) return;
    const live = state.phase === 'playing' || state.phase === 'cards' || state.phase === 'chest';
    cloudK += ((live && fusedEl(state, 'coil') ? 1 : 0) - cloudK) * (1 - Math.exp(-5 * dt));
    sprayK += ((live && fusedEl(state, 'spray') && tools.spray.live ? 1 : 0) - sprayK) * (1 - Math.exp(-14 * dt));
    maceK += ((live && fusedEl(state, 'flail') ? 1 : 0) - maceK) * (1 - Math.exp(-3 * dt));
    const { queen } = tools.hive;
    if (!queen) return;
    if (queen.left > 0) tail.push({ x: queen.x, y: queen.y });
    else if (tail.length) tail.shift();
    while (tail.length > EF_TAIL) tail.shift();
  }

  // ── 인물 아래 ──
  function drawUnder(state) {
    if (!state.draft || !state.tools) return;
    const mineEl = fusedEl(state, 'landmine');
    if (mineEl) {
      const list = state.tools.landmine.list;
      let lines = 0;
      for (let i = 0; i < list.length && lines < 14; i++) {
        for (let j = i + 1; j < list.length && j < i + 4; j++) {
          const d = Math.hypot(list[i].x - list[j].x, list[i].y - list[j].y);
          if (d > EVO_SPEC.landmine.chain * 0.62 || !near(list[i].x, list[i].y, 90)) continue;
          evFuse(ctx, list[i].x, list[i].y - 2, list[j].x, list[j].y - 2, clock, mineEl, list[i].boomAt || list[j].boomAt ? 1 : 0);
          lines++;
        }
      }
      for (const mine of list) if (near(mine.x, mine.y)) evMine(ctx, mine.x, mine.y, clock, state.t >= mine.armAt, mine.id, mineEl, 1, mine.boomAt ? 1 : 0);
    }
  }

  function addLights(lighting, state) {
    if (!state.draft || !state.tools) return;
    const { tools, player } = state;
    let used = 0;
    for (const it of items) {
      if (used >= 8 || (it.kind !== 'boom' && it.kind !== 'wipe' && it.kind !== 'drop')) continue;
      const k = 1 - it.t / it.dur;
      const wide = it.kind === 'drop' ? 1.6 : 1.4;
      lighting.add(it.x, it.y, it.r * wide, (it.kind === 'wipe' ? 1 : 0.75) * k, it.color || taColor(it.el), 0.22 * k);
      used++;
    }
    const lit = (el, x, y, r, a = 0.95) => { if (near(x, y, r)) lighting.add(x, y, r, a, taColor(el), 0.26); };
    const each = (id, list, r) => {
      const el = fusedEl(state, id);
      if (el) for (let i = 0; i < list.length && i < 6; i++) lit(el, list[i].x, list[i].y, list[i].r ? list[i].r * 1.4 + r : r);
    };
    each('top', tools.top.list, 60);
    each('boomerang', tools.boomerang.list, 50);
    each('hoop', tools.hoop.list, 60);
    each('flail', tools.flail.balls, 52);
    if (tools.hive.queen && fusedEl(state, 'hive')) lit(fusedEl(state, 'hive'), tools.hive.queen.x, tools.hive.queen.y, 80);
    if (sprayK > 0.1) lighting.add(player.x, player.y - 12, tools.spray.range * 1.05, 0.6 * sprayK, taColor(fusedEl(state, 'spray')) || '#c8f0ff', 0.1);
    if (cloudK > 0.1) lighting.add(player.x, player.y - 8, tools.coil.r * 1.2, 0.5 * cloudK, taColor(fusedEl(state, 'coil')) || '#d8f0d0', 0.06);
    const orbit = fusedEl(state, 'orbit');
    if (orbit && state.orbiters) for (let i = 0; i < state.orbiters.length; i += 3) lit(orbit, state.orbiters[i].x, state.orbiters[i].y, 62, 0.7);
    const { builds } = state;
    if (builds) {
      each('turret', builds.turrets, 74);
      each('totem', builds.totems, 96);
      each('scarecrow', builds.scarecrows, 86);
    }
  }

  // ── 판 위의 물건(깊이 정렬, renderer type 19) ──
  function collect(add, state) {
    const { tools, builds } = state;
    if (!state.draft || !tools || state.phase === 'fallen') return;
    if (fusedEl(state, 'hoop')) for (const item of tools.hoop.list) if (near(item.x, item.y, 80)) add(item.y + 10, item, 0);
    if (fusedEl(state, 'top')) for (const item of tools.top.list) if (near(item.x, item.y, 80)) add(item.y + 20, item, 1);
    if (fusedEl(state, 'boomerang')) for (const item of tools.boomerang.list) if (near(item.x, item.y, 70)) add(item.y + 8, item, 2);
    if (!builds) return;
    if (fusedEl(state, 'turret')) for (const item of builds.turrets) if (near(item.x, item.y - 20, 70)) add(item.y - 0.5, item, 3);
    if (fusedEl(state, 'totem')) for (const item of builds.totems) if (near(item.x, item.y - 50, 90)) add(item.y - 0.5, item, 4);
    if (fusedEl(state, 'scarecrow')) for (const item of builds.scarecrows) if (near(item.x, item.y - 40, 80)) add(item.y - 0.5, item, 5);
  }
  // 설치물: 서는 순간 톡 커지고, 사라지기 전 2초 동안 깜박인다
  const born = new WeakMap();
  function standing(item, state) {
    if (!born.has(item)) born.set(item, clock);
    const q = clamp((clock - born.get(item)) / 0.3, 0, 1);
    const left = item.until - state.t;
    ctx.globalAlpha = left < 2 && Math.floor(clock * (left < 0.7 ? 16 : 8)) % 2 ? 0.45 : 1;
    return q < 1 ? 1.18 * Math.sin(q * 1.9) / Math.sin(1.9) * (0.4 + 0.6 * q) + 0.02 : 1;
  }
  function drawItem(item, state) {
    const ref = item.ref;
    ctx.save();
    switch (item.a) {
      case 0: {
        const k = offHero(state.player, ref.x, ref.y, ref.r * 0.3, ref.r * 0.9);
        evWheel(ctx, ref.x, ref.y - 4, ref.r * (0.7 + 0.3 * k), clock, ref.vx / EVO_SPEC.hoop.speed, fusedEl(state, 'hoop'), k * clamp((ref.until - state.t) / 0.2, 0, 1));
        break;
      }
      case 1:
        ctx.globalAlpha = offHero(state.player, ref.x, ref.y, 14, 40);
        if (ref.king) evKing(ctx, ref.x, ref.y, ref.r, clock, ref.id * 2.1, fusedEl(state, 'top'));
        else taTop(ctx, ref.x, ref.y, ref.r * 0.95, clock, ref.id * 2.1, fusedEl(state, 'top')); // 왕팽이는 하나, 나머지는 작은 팽이로 따라 돈다
        break;
      case 2:
        ctx.globalAlpha = offHero(state.player, ref.x, ref.y, 10, 30);
        evStar(ctx, ref.x, ref.y, ref.r, clock, ref.id, fusedEl(state, 'boomerang'), ref.stayUntil ? 1 : 0);
        break;
      case 3: {
        const s = standing(ref, state);
        const kick = ref.shellAt === undefined ? 0 : clamp(1 - (state.t - ref.shellAt) / 0.26, 0, 1);
        evMortar(ctx, ref.x, ref.y, 0.72 * s, ref.aim, kick, clock, fusedEl(state, 'turret'));
        break;
      }
      case 4: {
        const s = standing(ref, state);
        const since = ref.pulseAt === undefined ? 9 : ref.pulseAt - state.t;
        evJangseung(ctx, ref.x, ref.y, 0.7 * s, clock, fusedEl(state, 'totem'), clamp(1 - since / 0.2, 0, 1) * (since >= 0 ? 1 : 0));
        break;
      }
      case 5: {
        const s = standing(ref, state);
        const stomp = ref.stompedAt === undefined ? 0 : clamp(1 - (state.t - ref.stompedAt) / 0.24, 0, 1);
        evRobot(ctx, ref.x, ref.y, 0.72 * s, clock, fusedEl(state, 'scarecrow'), { walk: ref.walking && !stomp ? (clock * 1.5) % 1 : null, flip: Boolean(ref.flip), stomp });
        break;
      }
      default:
        break;
    }
    ctx.restore();
  }

  // ── 조명 위 ──
  function drawWorld(state) {
    if (!state.draft || state.phase === 'fallen') return;
    const { tools, player } = state;
    const el = id => fusedEl(state, id);
    const orbit = el('orbit');
    if (orbit && state.orbiters) {
      for (let i = 0; i < state.orbiters.length; i++) {
        const orb = state.orbiters[i];
        if (!near(orb.x, orb.y)) continue;
        const k = orb.k ?? 0.5;
        evLantern(ctx, orb.x, orb.y, orb.r, clock, i, orbit, clamp(k / 0.1, 0, 1) * clamp((1 - k) / 0.14, 0, 1));
      }
    }
    const silk = el('silk');
    if (silk && state.thread && state.thread.points.length > 2) {
      const pts = state.thread.points;
      evVine(ctx, [...pts, { x: player.x, y: player.y }], 7.4 * Math.min(1.5, state.thread.silkWidth || 1), clock, silk, 0.96);
    }
    const firefly = el('firefly');
    if (firefly) for (const shot of state.shots) if (shot.from === 'firefly' && near(shot.x, shot.y)) {
      ctx.globalAlpha = offHero(player, shot.x, shot.y, 14, 34);
      evWisp(ctx, shot.x, shot.y, 10, shot.vx, shot.vy, clock, shot.id || 0, firefly);
      ctx.globalAlpha = 1;
    }
    if (!tools) return;
    const cloud = el('coil');
    if (cloudK > 0.03) evCloud(ctx, player.x, player.y - 8, tools.coil.r, clock, cloud, cloudK * 0.92);
    const spray = el('spray');
    if (sprayK > 0.03 && spray) {
      evSprinkler(ctx, player.x, player.y - 12, tools.spray.a, tools.spray.arms || 4, tools.spray.range, tools.spray.half, clock, spray, sprayK * 0.9);
      evSprinklerHead(ctx, player.x, player.y - 47 + Math.sin(clock * 3) * 1.4, 0.56, tools.spray.a);
    }
    const flail = el('flail');
    if (flail && tools.flail.balls.length > 1) {
      const [ball] = tools.flail.balls;
      const reach = Math.hypot(ball.x - player.x, ball.y - player.y + 12);
      evMaceTrail(ctx, player.x, player.y - 12, reach, tools.flail.spin || 0, ball.r, flail, maceK);
      for (const b of tools.flail.balls) {
        taChain(ctx, player.x + 3, player.y - 15, b.x, b.y, flail);
        evMace(ctx, b.x, b.y, b.r, clock * 7, clock, flail);
      }
    }
    const gong = el('gong');
    if (gong) {
      for (const ring of tools.gong.rings) drawRing(ring, gong);
      evBell(ctx, player.x - 25, player.y - 34, 0.44, bellK, clock, gong);
    }
    const hive = el('hive');
    if (hive && tools.hive.queen) {
      for (const bee of tools.hive.bees) {
        if (!near(bee.x, bee.y)) continue;
        ctx.globalAlpha = offHero(player, bee.x, bee.y, 10, 26);
        taBee(ctx, bee.x, bee.y, 0.78, clock, bee.id, bee.stuck ? bee.id % 2 === 0 : bee.vx < 0, hive);
      }
      ctx.globalAlpha = 1;
      const { queen } = tools.hive;
      evTrail(ctx, tail, 20, hive, 0.75);
      evQueen(ctx, queen.x, queen.y, 0.95, queen.left > 0 ? queen.a : queen.vx < 0 ? Math.PI : 0, clock, hive, queen.left > 0 ? 1 : 0);
    }
    // 쌍파리채: 벌렸다가 마주친다
    if (el('swatter')) for (const swing of tools.swatter.swings) {
      if (swing.hit || state.t < swing.t0) continue;
      const k = clamp((state.t - swing.t0) / Math.max(0.05, swing.at - swing.t0), 0, 1);
      const reach = TOOL_SPEC.swatter.reach + swing.r * 0.3;
      evClap(ctx, player.x + Math.cos(swing.a) * reach, player.y - 8 + Math.sin(swing.a) * reach, swing.a, swing.r, EVO_SPEC.swatter.wide, k * k * 0.9, clock, null, 0.4 + 0.6 * k);
    }
    // 운석: 비스듬히 떨어진다
    const meteor = el('meteor');
    if (meteor && state.meteors) for (const star of state.meteors) {
      const k = clamp(1 - (star.impactAt - state.t) / Math.max(0.1, star.impactAt - star.at), 0, 1);
      if (k > 0.25 && near(star.x, star.y, 200)) evRock(ctx, star.x, star.y - 4, 10, (k - 0.25) / 0.75, clock, star.id, meteor);
    }
  }
  // 범종의 울림: 나갈 때는 굵은 띠, 되돌아올 때는 안으로 빗금이 선 띠
  function drawRing(ring, el) {
    const k = clamp(ring.r / ring.max, 0, 1);
    const color = taColor(el);
    const P = vxPalette(color);
    vxBand(ctx, ring.x, ring.y, ring.r, 20 * (ring.back ? 0.5 + 0.5 * k : 1 - 0.45 * k), color, 0.88);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = P[3];
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + clock * 0.6;
      const from = ring.r + (ring.back ? 12 : 14);
      const to = from + (ring.back ? 16 : 11) * (0.6 + 0.4 * ((i * 7) % 3) / 2);
      ctx.moveTo(ring.x + Math.cos(a) * from, ring.y + Math.sin(a) * from);
      ctx.lineTo(ring.x + Math.cos(a) * to, ring.y + Math.sin(a) * to);
    }
    ctx.globalAlpha = 0.8;
    ctx.stroke();
    ctx.restore();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + clock * (ring.back ? -1.2 : 1.2);
      taFleck(ctx, el, ring.x + Math.cos(a) * ring.r, ring.y + Math.sin(a) * ring.r, 8, clock, i, 0.95);
    }
  }

  // ── 폭발 층 ──
  function drawFx(state) {
    if (!state.draft) return;
    for (const it of items) {
      const k = clamp(it.t / it.dur, 0, 0.999);
      if (it.kind === 'wipe') drawWipe(it, k);
      else if (!near(it.x, it.y, it.r + 40)) continue;
      else if (it.kind === 'clap') {
        evClap(ctx, it.x, it.y, it.a, it.r, it.wide, 1, clock, it.el, clamp((1 - k) * 1.9, 0, 1));
        evClapHit(ctx, it.x, it.y, it.a + Math.PI / 2, it.r * 1.1, k, it.el);
      } else if (it.kind === 'drop') evDrop(ctx, it.x, it.y, it.r, k, it.el, it.seed, clock);
      else if (it.kind === 'boom') vxBoom(ctx, it.x, it.y, it.r * 0.95, k, it.color, 0.2);
      else if (it.kind === 'shock') {
        vxBand(ctx, it.x, it.y, it.r * (0.3 + 0.7 * easeOutCubic(k)), 15 * (1 - k) + 1, taColor(it.el), (1 - k) * 0.9);
      }
    }
  }
  // 진화한 순간 화면을 쓸어 가는 물결: 속성 색 띠 하나 + 그 위를 달리는 속성 조각
  function drawWipe(it, k) {
    const e = 1 - (1 - k) ** 2.4;
    const r = it.r * (0.06 + 0.98 * e);
    vxBand(ctx, it.x, it.y, r, 38 * (1 - k * 0.8), taColor(it.el), (1 - k) * 0.95);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU + it.r;
      taFleck(ctx, it.el, it.x + Math.cos(a) * r, it.y + Math.sin(a) * r, 16 * (1 - k * 0.5), clock, i, 1 - k);
    }
  }

  // ── 진화하는 순간(맨 위) ── drawHero = 주인공 몸만 다시 그리는 함수(어둠 위로 올린다)
  function rays(x, y, r, turn, color, alpha) {
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = turn + (i / 12) * TAU;
      const w = i % 2 ? 0.1 : 0.16;
      const d = r * (i % 2 ? 0.8 : 1);
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a - w) * d, y + Math.sin(a - w) * d);
      ctx.lineTo(x + Math.cos(a + w) * d, y + Math.sin(a + w) * d);
    }
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  function drawTop(state, drawHero) {
    if (!fusing) return;
    const { x, y, el, weapon, t } = fusing;
    const color = taColor(el);
    const P = vxPalette(color);
    const out = clamp((t - EF_STOP) / 0.32, 0, 1);
    const cy = y - 104;
    const old = kiCanvas(weapon, null, 256);
    ctx.save();
    if (out < 1) {
      ctx.globalAlpha = 0.76 * clamp(t / 0.1, 0, 1) * (1 - out);
      ctx.fillStyle = '#080718';
      ctx.fillRect(camera.x - camera.viewW, camera.y - camera.viewH, camera.viewW * 2, camera.viewH * 2);
      ctx.globalAlpha = 1;
      if (t < EF_STOP && drawHero) drawHero();
    }
    if (t < EF_SHOW) {
      const join = clamp((t - 0.06) / (EF_JOIN - 0.06), 0, 1);
      const flick = clamp((t - EF_JOIN) / (EF_SHOW - EF_JOIN), 0, 1);
      const s = 88 * (0.6 + 0.4 * easeOutCubic(clamp(t / 0.12, 0, 1))) * (1 + 0.42 * flick * flick);
      eaGlow(ctx, color, x, cy, s * (0.7 + 0.7 * flick), 0.95);
      if (flick > 0) rays(x, cy, 70 + 130 * flick * flick, t * 1.6, P[2], 0.34 * flick);
      // 속성이 왼쪽 위와 오른쪽 위에서 휘어 들어와 무기에 붙는다
      if (join < 1) {
        const q = join * join;
        const badge = kiCanvas(`el-${el}`, null, 128);
        for (const side of [-1, 1]) {
          const px = x + side * (1 - q) * 132 * Math.cos(q * 1.1);
          const py = cy - 24 * Math.sin(q * Math.PI) + (1 - q) * 34;
          const w = 46 * (1 - 0.45 * q);
          ctx.globalAlpha = clamp(join * 6, 0, 1);
          ctx.drawImage(badge, px - w / 2, py - w / 2, w, w);
          for (let i = 1; i < 5; i++) taFleck(ctx, el, px + side * i * 13 * (1 - q * 0.4), py + Math.sin(clock * 11 + i * 1.7) * 7, 8 - i, clock, i, 1 - i * 0.18);
        }
        ctx.globalAlpha = 1;
        const shake = Math.sin(t * 60) * 1.6 * join;
        ctx.drawImage(old, x - s / 2 + shake, cy - s / 2, s, s);
      } else {
        // 옛 모습과 새 모습의 하얀 그림자가 점점 빨리 번갈아 비친다
        const beat = Math.floor((flick ** 1.7) * 9);
        const face = beat % 2 ? evWhite(kiCanvas(weapon, el, 256)) : evWhite(old);
        ctx.drawImage(face, x - s / 2, cy - s / 2, s, s);
        for (let i = 0; i < 14; i++) {
          const q = (flick * 1.7 + i / 14) % 1;
          const a = (i / 14) * TAU + t * 3;
          taFleck(ctx, el, x + Math.cos(a) * (150 * (1 - q) + 26), cy + Math.sin(a) * (150 * (1 - q) + 26), 8 + 4 * (1 - q), clock, i, Math.min(1, q * 3));
        }
      }
    } else {
      const k = t - EF_SHOW;
      const pop = 1 + 0.62 * Math.exp(-k * 13) * Math.cos(k * 26);
      const s = 2.02 * pop * (1 - 0.45 * out);
      const fade = 1 - out;
      rays(x, cy, 206 * Math.min(1, 0.55 + k * 4), t * 0.9, P[2], 0.42 * fade);
      rays(x, cy, 132 * Math.min(1, 0.55 + k * 4), -t * 1.2 + 0.2, P[3], 0.5 * fade);
      eaGlow(ctx, color, x, cy, 128, fade);
      if (k < 0.4) vxBoom(ctx, x, cy, 116, clamp(k / 0.4, 0, 0.999), color, 0.04);
      if (fade > 0.02) {
        ctx.globalAlpha = fade;
        evShow(ctx, weapon, x, lerp(cy, y - 40, out * out), s, clock, el);
        ctx.globalAlpha = 1;
      }
      if (k < 0.1) {
        const flash = kiCanvas(weapon, el, 256);
        ctx.globalAlpha = 1 - k / 0.1;
        ctx.drawImage(evWhite(flash), x - 32 * s, cy - 32 * s, 64 * s, 64 * s);
        ctx.globalAlpha = 1;
      }
      // 새 이름
      const grow = clamp((k - 0.05) / 0.12, 0, 1);
      const name = grow > 0 ? pfTextSprite(fusedName(weapon, el), color, 'rgba(12,8,22,0.96)', 0.26, '#ffffff') : null;
      if (name) {
        const size = 34 * (1.5 - 0.5 * easeOutCubic(grow));
        ctx.globalAlpha = grow * (1 - clamp((t - EF_NAME) / 0.3, 0, 1));
        ctx.drawImage(name.canvas, x - (name.w * size) / 2, cy + 76 - (name.h * size) / 2, name.w * size, name.h * size);
      }
    }
    ctx.restore();
  }

  return { reset, handle, update, drawUnder, collect, drawItem, addLights, drawWorld, drawFx, drawTop, fusing: () => fusing };
}
