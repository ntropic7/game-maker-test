// v0.28 새 무기 열 가지 · 속성 여섯 · 진화 순간을 판 안에 그린다(움직임은 core/tools.js · elements.js · fuse.js, 그림 조각은 toolArt.js).
// 규칙: 진화한 무기는 어디서 보아도 속성 색이 보인다. 옛 무기(탄환 · 반딧불 · 등불 · 운석 · 실 · 장판 · 포탑 …)는 옛 그림 위에 속성 빛을 덧입힌다.
// 적의 공격 예고는 빨강이다. 이쪽은 그보다 옅게 그리고, 겹고리는 쓰지 않는다(오너 테스트 #4).
// 인터페이스(renderer.js): reset · handle(event, state) → 이 모듈만 쓰는 사건이면 true · update(dt, state) · drawUnder(state)
//   · addLights(lighting, state) · drawWorld(state)(조명 위) · drawFx(state)(폭발 층) · drawTop(state)(맨 위: 진화 연출). 상태는 읽기만 한다.
import { TAU, clamp, lerp } from '../core/math.js';
import { TOOL_SPEC, KIT_ELEMENTS, fusedEl, fusedName } from '../core/kit.js';
import { nextFuse } from '../core/fuse.js';
import { kiCanvas, kiName } from './kitIcon.js';
import { pfTextSprite } from './practiceFx.js';
import { addTrauma, addFlash, isOnScreen } from './camera.js';
import { eaGlow, eaBurst } from './emberArt.js';
import { vxBand, vxBoom, vxCurl, vxHitFrames } from './vfxArt.js';
import {
  taBee, taBomb, taBoomerang, taChain, taCoil, taCoilBase, taColor, taFire, taFlail, taFleck, taFrostWave, taGong, taHive, taHoop, taIceStar, taMine, taPool,
  taSpray, taSwatter, taTop, taWave, taWhirl, taZap,
} from './toolArt.js';

const TF_MAX = 90;
const TF_FUSE = 0.62; // 멎은 동안(FUSE_SPEC.stop)
const TF_NAME = 1.35; // 새 이름이 떠 있는 동안
const TF_SHAPES = Object.freeze({ thunder: 'spark', flame: 'dot', frost: 'spark', venom: 'dot', gust: 'spark', blast: 'dot' });

export function createToolFx({ ctx, camera, particles }) {
  let clock = 0;
  let items = []; // { kind, t, dur, … }
  let fusing = null; // 진화 연출 { weapon, el, x, y, t, icon }
  let sprayK = 0;
  let coilK = 0;
  let ballA = 0;
  let puffAt = 0;

  function reset() {
    items = [];
    fusing = null;
    sprayK = 0;
    coilK = 0;
  }
  function push(item) {
    if (items.length >= TF_MAX) items.shift();
    item.t = 0;
    // 연쇄 폭발: 큰 터짐은 한 번에 넷까지만. 그 뒤는 작은 별 하나로 줄여 아래의 몹과 주인공이 보인다(열다섯이 겹치면 화면이 분홍 벽이 됐다)
    if (item.kind === 'boom') item.small = items.reduce((n, it) => n + (it.kind === 'boom' && !it.small && it.t < 0.26 ? 1 : 0), 0) >= 4;
    items.push(item);
  }
  const near = (x, y, r = 60) => isOnScreen(camera, x, y, r);
  // 진화할 준비가 되면 등대 위에 진화할 무기가 떠서 돌고, 등대 둘레 바닥이 그 속성 색으로 물든다(여기로 오라는 표시)
  function drawReady(state) {
    const pair = fusing || state.phase === 'fuse' ? null : nextFuse(state);
    const lh = state.lighthouse;
    if (!pair || !near(lh.x, lh.y - 90, 170)) return;
    const y = lh.y - 178 + Math.sin(clock * 2.6) * 5;
    const beat = 0.5 + 0.5 * Math.sin(clock * 5);
    eaGlow(ctx, taColor(pair.el), lh.x, lh.y + 6, 96, 0.3 + 0.16 * beat);
    eaGlow(ctx, taColor(pair.el), lh.x, y, 46, 0.6 + 0.3 * beat);
    for (let i = 0; i < 5; i++) {
      const a = clock * 1.9 + (i / 5) * TAU;
      taFleck(ctx, pair.el, lh.x + Math.cos(a) * 39, y + Math.sin(a) * 15, 7.4, clock, i, 0.95);
    }
    const s = 50 + 3 * beat;
    ctx.drawImage(kiCanvas(pair.weapon, pair.el), lh.x - s / 2, y - s / 2, s, s);
  }

  function handle(event, state) {
    switch (event.type) {
      case 'toolSwat': {
        const el = fusedEl(state, 'swatter');
        push({ kind: 'swat', dur: 0.26, x: event.x, y: event.y, r: event.r, a: event.a, el });
        if (near(event.x, event.y, event.r)) {
          addTrauma(camera, event.hits > 5 ? 0.07 : 0.035);
          particles.burst(event.x, event.y, 6, { kind: 'smoke', color: 'rgba(190,180,160,0.4)', speed: 150, life: 0.32, size: 5, endSize: 13, additive: false });
        }
        return true;
      }
      case 'toolGong':
        push({ kind: 'ring', dur: 0.4 });
        return true;
      case 'toolMine': {
        const el = fusedEl(state, 'landmine');
        push({ kind: 'boom', dur: 0.4, x: event.x, y: event.y - 6, r: event.r * 0.95, color: taColor(el) || '#ffb04a', spokes: 9 });
        if (near(event.x, event.y, event.r)) particles.burst(event.x, event.y - 6, 6, { kind: 'spark', speed: 250, life: 0.34, size: 2.6, color: taColor(el) || '#ffd08a', gravity: 220 });
        return true;
      }
      case 'toolThrow':
      case 'toolDrop':
      case 'elFire':
      case 'elPull':
        // 한자리에서 잇달아 빨아들이면 줄기가 겹쳐 머리카락처럼 보인다: 앞의 것이 돌고 있으면 새로 띄우지 않는다
        if (event.type === 'elPull' && near(event.x, event.y, event.r) && !items.some(it => it.kind === 'pull' && it.t < 0.2 && Math.hypot(it.x - event.x, it.y - event.y) < 46)) push({ kind: 'pull', dur: 0.3, x: event.x, y: event.y, r: event.r, seed: Math.random() * TAU });
        return true;
      case 'toolHit':
      case 'beeSting': {
        const id = event.type === 'beeSting' ? 'hive' : event.id;
        if (near(event.x, event.y, 20)) particles.hit(event.x, event.y, 13, taColor(fusedEl(state, id)) || 'light');
        return true;
      }
      case 'elZap':
        push({ kind: 'zap', dur: event.solo ? 0.3 : 0.2, points: event.points, seed: 1 + Math.floor(Math.random() * 9999), wide: event.solo ? 1.3 : 0.9 });
        if (event.solo) {
          const p = event.points[1];
          if (near(p.x, p.y)) particles.burst(p.x, p.y, 5, { kind: 'spark', speed: 210, life: 0.24, size: 2.6, color: '#fff2a0' });
        }
        return true;
      case 'elPop':
        push({ kind: 'boom', dur: event.solo ? 0.42 : 0.3, x: event.x, y: event.y, r: event.r * 0.95, color: '#ff8ad6', spokes: event.solo ? 12 : 7 });
        if (event.solo && near(event.x, event.y, event.r)) {
          addTrauma(camera, 0.04);
          particles.burst(event.x, event.y, 9, { speed: 210, life: 0.55, size: 2.8, color: Math.random() < 0.5 ? '#ffd25a' : '#ff9de0', gravity: 190 });
        }
        return true;
      case 'elFrost':
        push({ kind: 'frost', dur: 0.5, x: event.x, y: event.y, r: event.r });
        return true;
      case 'elFreeze':
        if (near(event.x, event.y)) push({ kind: 'ice', dur: 0.32, x: event.x, y: event.y, r: 24 });
        return true;
      case 'elSpread':
        push({ kind: 'spread', dur: 0.22, x0: event.x0, y0: event.y0, x1: event.x1, y1: event.y1, seed: Math.random() * 9 });
        return true;
      case 'fuseReady':
        particles.burst(event.x, event.y - 16, 14, { speed: 130, life: 0.9, size: 3.2, color: taColor(event.el), gravity: -70 });
        return true;
      case 'fused':
        fusing = { weapon: event.weapon, el: event.el, x: event.x, y: event.y, t: 0 };
        return true;
      case 'fuseWipe': {
        const color = taColor(event.el);
        push({ kind: 'wipe', dur: 0.85, x: event.x, y: event.y, r: event.r, el: event.el });
        addFlash(camera, 0.24, color);
        addTrauma(camera, 0.55);
        particles.burst(event.x, event.y - 12, 46, { kind: TF_SHAPES[event.el], speed: 520, life: 0.9, size: 4, color, drag: 1.8 });
        return true;
      }
      case 'chestGain': { // 보통 상자: 창 없이 바로 받는다. 받은 것이 상자에서 솟아 피오에게 간다
        const name = kiName(event.reward && (event.reward.icon || event.reward.id)) || kiName(event.reward && event.reward.id);
        if (name) push({ kind: 'gain', dur: 1.05, x: event.x, y: event.y - 20, icon: name, el: event.el || null });
        return false; // 상자가 열리는 빛은 pickupsFx가 그린다
      }
      case 'fuseLater':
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
    if (fusing) {
      fusing.t += dt;
      if (fusing.t > TF_NAME + 0.3) fusing = null;
    }
    const tools = state && state.tools;
    if (!tools) return;
    const live = state.phase === 'playing' || state.phase === 'cards' || state.phase === 'chest';
    sprayK += ((live && state.cards.owned.spray && tools.spray.live ? 1 : 0) - sprayK) * (1 - Math.exp(-16 * dt));
    coilK += ((live && state.cards.owned.coil ? 1 : 0) - coilK) * (1 - Math.exp(-6 * dt));
    const ball = tools.flail.balls[0];
    if (ball) ballA += clamp(ball.vx / 26, -14, 14) * dt;
    // 떠도는 조각: 굴렁쇠 · 부메랑 · 팽이 · 벌(진화했을 때만, 조금씩)
    puffAt -= dt;
    if (puffAt > 0) return;
    puffAt = 0.05;
    for (const [id, list] of [['hoop', tools.hoop.list], ['boomerang', tools.boomerang.list], ['top', tools.top.list], ['flail', tools.flail.balls]]) {
      const el = fusedEl(state, id);
      if (!el) continue;
      for (let i = 0; i < list.length && i < 3; i++) {
        const p = list[i];
        if (near(p.x, p.y, 30)) particles.spawn({ kind: 'dot', additive: false, x: p.x + (Math.random() - 0.5) * (p.r || 16), y: p.y + (Math.random() - 0.5) * (p.r || 16), vx: 0, vy: el === 'flame' ? -46 : -8, life: 0.42, size: 3.2, endSize: 0.4, color: taColor(el), alpha: 0.9 });
      }
    }
  }

  // ── 인물 아래 ──
  function drawUnder(state) {
    if (!state.draft) return;
    const { tools, elems, player } = state;
    if (tools && coilK > 0.03) {
      const el = fusedEl(state, 'coil');
      taCoil(ctx, player.x, player.y - 8, tools.coil.r, clock, el, coilK * 0.95);
      taCoilBase(ctx, player.x - 19, player.y + 6, clock, 0.44);
    }
    if (elems) {
      for (const patch of elems.patches) {
        if (!near(patch.x, patch.y, patch.r + 20)) continue;
        const k = clamp((state.t - patch.at) / 0.16, 0, 1) * clamp((patch.until - state.t) / 0.5, 0, 1);
        if (patch.kind === 'pool') taPool(ctx, patch.x, patch.y, patch.r, clock, patch.id, false, 0.8 * k);
        else if (patch.kind === 'fire') {
          ctx.globalAlpha = 0.5 * k;
          ctx.fillStyle = '#1c0c08';
          ctx.beginPath();
          ctx.ellipse(patch.x, patch.y, patch.r * 0.96, patch.r * 0.7, 0, 0, TAU);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
    }
    if (tools) {
      const el = fusedEl(state, 'landmine');
      for (const mine of tools.landmine.list) if (near(mine.x, mine.y)) taMine(ctx, mine.x, mine.y, clock, state.t >= mine.armAt, mine.id, el);
    }
  }

  function addLights(lighting, state) {
    if (!state.draft) return;
    const { tools, elems, player } = state;
    for (let i = 0, used = 0; i < items.length && used < 8; i++) {
      const it = items[i];
      if ((it.kind !== 'boom' && it.kind !== 'zap' && it.kind !== 'wipe') || it.small) continue;
      const k = 1 - it.t / it.dur;
      if (it.kind === 'zap') lighting.add(it.points[1].x, it.points[1].y, 90, 0.8 * k, '#ffe95c', 0.3 * k);
      else lighting.add(it.x, it.y, it.r * 1.4, (it.kind === 'wipe' ? 1 : 0.8) * k, it.color || taColor(it.el), 0.24 * k);
      used++;
    }
    if (elems) {
      for (const patch of elems.patches) if (patch.kind === 'fire') lighting.add(patch.x, patch.y - 6, patch.r * 1.7, 0.85 * clamp((patch.until - state.t) / 0.5, 0, 1), '#ff9a4a', 0.26);
      for (const whirl of elems.whirls) lighting.add(whirl.x, whirl.y - 20, 80, 0.55, '#d6fff0', 0.12);
    }
    if (!tools) return;
    const lit = (id, list, r) => {
      const el = fusedEl(state, id);
      // 진화하기 전에는 둘레만 밝힌다(색 빛은 진화한 무기만: 더 싸고, 진화한 것이 더 도드라진다)
      for (let i = 0; i < list.length && i < 5; i++) if (near(list[i].x, list[i].y, 70)) lighting.add(list[i].x, list[i].y, el ? r * 1.5 : r, el ? 0.9 : 0.6, el ? taColor(el) : null, 0.3);
    };
    lit('top', tools.top.list, 46);
    lit('boomerang', tools.boomerang.list, 46);
    lit('hoop', tools.hoop.list, 58);
    lit('flail', tools.flail.balls, 50);
    if (sprayK > 0.1) lighting.add(player.x + Math.cos(tools.spray.a) * tools.spray.range * 0.5, player.y + Math.sin(tools.spray.a) * tools.spray.range * 0.5, tools.spray.range * 0.62, 0.6 * sprayK, taColor(fusedEl(state, 'spray')) || '#c8f0ff', 0.16);
    if (coilK > 0.1) lighting.add(player.x, player.y - 8, tools.coil.r * 1.1, 0.5 * coilK, taColor(fusedEl(state, 'coil')) || '#d8f0d0', 0.08);
  }

  // ── 판 위의 물건(깊이 정렬, renderer type 18): 굴렁쇠 · 팽이 · 부메랑 ──
  // v0.29: 조명 위에 얹어 그리던 것을 몹 · 나무와 같은 줄에 세웠다. 여럿이 돌면 몹도 주인공도 다 덮었다
  function collect(push, state) {
    const { tools } = state;
    if (!state.draft || !tools || state.phase === 'fallen') return;
    for (const hoop of tools.hoop.list) if (near(hoop.x, hoop.y)) push(hoop.y, hoop, 0);
    for (const top of tools.top.list) if (near(top.x, top.y)) push(top.y, top, 1);
    for (const b of tools.boomerang.list) if (near(b.x, b.y)) push(b.y + 6, b, 2);
  }
  // 우리 무기가 주인공 몸에 겹치면 옅게(갓 던진 것 · 돌아온 것이 주인공 자리에 쌓인다)
  const offHero = (player, x, y, inner, span) => clamp((Math.hypot(x - player.x, y - player.y + 18) - inner) / span, 0.25, 1);
  function drawItem(item, state) {
    const ref = item.ref;
    if (item.a === 0) {
      const born = offHero(state.player, ref.x, ref.y, ref.r * 0.3, ref.r * 0.9);
      taHoop(ctx, ref.x, ref.y - 4, ref.r * (0.62 + 0.38 * born), clock, ref.vx / 265, fusedEl(state, 'hoop'), born * clamp((ref.until - state.t) / 0.2, 0, 1));
      return;
    }
    ctx.globalAlpha = offHero(state.player, ref.x, ref.y, 8, 26);
    if (item.a === 1) taTop(ctx, ref.x, ref.y, ref.r, clock, ref.id * 2.1, fusedEl(state, 'top'));
    else taBoomerang(ctx, ref.x, ref.y, ref.r, clock, ref.id, fusedEl(state, 'boomerang'));
    ctx.globalAlpha = 1;
  }

  // ── 조명 위 ──
  function drawWorld(state) {
    if (!state.draft || state.phase === 'fallen') return;
    const { tools, elems, player } = state;
    const cards = state.cards.owned;
    drawFusedOld(state);
    drawMarks(state);
    drawReady(state);
    if (elems) {
      for (const patch of elems.patches) {
        if (patch.kind === 'pool' || !near(patch.x, patch.y, patch.r + 20)) continue;
        const k = clamp((state.t - patch.at) / 0.16, 0, 1) * clamp((patch.until - state.t) / 0.5, 0, 1);
        if (patch.kind === 'fire') taFire(ctx, patch.x, patch.y, patch.r, clock, patch.id, k);
        else taPool(ctx, patch.x, patch.y - 6, patch.r, clock, patch.id, true, 0.85 * k);
      }
      for (const whirl of elems.whirls) if (near(whirl.x, whirl.y, whirl.r)) taWhirl(ctx, whirl.x, whirl.y, whirl.r, clock, 0.92, whirl.id);
      for (const bomb of elems.bombs) {
        const k = clamp((state.t - bomb.at) / Math.max(0.05, bomb.hitAt - bomb.at), 0, 1);
        taBomb(ctx, lerp(bomb.x0, bomb.x, k), lerp(bomb.y0, bomb.y, k) - Math.sin(k * Math.PI) * 74, clock);
      }
    }
    if (!tools) return;
    if (sprayK > 0.03) {
      const el = fusedEl(state, 'spray');
      taSpray(ctx, player.x, player.y - 12, tools.spray.a, tools.spray.range, tools.spray.half, clock, el, sprayK);
    }
    if (cards.flail) {
      const el = fusedEl(state, 'flail');
      tools.flail.balls.forEach((ball, i) => {
        taChain(ctx, player.x + 5, player.y - 15, ball.x, ball.y, el);
        taFlail(ctx, ball.x, ball.y, ball.r, ballA + i, clamp((ball.speed - 120) / 260, 0, 1), clock, el);
      });
    }
    if (tools.gong.rings.length) {
      const el = fusedEl(state, 'gong');
      for (const ring of tools.gong.rings) taWave(ctx, ring.x, ring.y, ring.r, ring.max, clock, el);
    }
    if (cards.gong) {
      const ring = items.find(item => item.kind === 'ring');
      taGong(ctx, player.x - 23, player.y - 31, 0.62, ring ? 1 - ring.t / ring.dur : 0, fusedEl(state, 'gong'));
    }
    if (cards.hive) {
      const el = fusedEl(state, 'hive');
      taHive(ctx, player.x + 22, player.y - 34 + Math.sin(clock * 2.2) * 1.6, 0.62);
      for (const bee of tools.hive.bees) {
        if (!near(bee.x, bee.y)) continue;
        ctx.globalAlpha = offHero(player, bee.x, bee.y, 10, 26);
        taBee(ctx, bee.x, bee.y, 0.78, clock, bee.id, bee.stuck ? bee.id % 2 === 0 : bee.vx < 0, el);
      }
      ctx.globalAlpha = 1;
    }
    // 파리채: 들어 올리는 동안
    if (tools.swatter.swings.length) {
      const el = fusedEl(state, 'swatter');
      const spec = TOOL_SPEC.swatter;
      for (const swing of tools.swatter.swings) {
        if (swing.hit || state.t < swing.t0) continue;
        const k = clamp((state.t - swing.t0) / spec.windup, 0, 1);
        const reach = spec.reach + swing.r * 0.25;
        taSwatter(ctx, player.x + Math.cos(swing.a) * reach * (0.5 + 0.5 * k), player.y - 8 + Math.sin(swing.a) * reach * (0.5 + 0.5 * k), swing.a, swing.r, k * k, clock, el, 0.35 + 0.65 * k);
      }
    }
  }

  // 옛 무기가 진화하면 옛 그림 위에 속성 빛을 덧입힌다
  function drawFusedOld(state) {
    const el = id => fusedEl(state, id);
    const split = el('split');
    const turret = el('turret');
    const firefly = el('firefly');
    if (split || turret || firefly) {
      let shown = 0;
      for (const shot of state.shots) {
        const e = shot.from === 'pio' ? split : shot.from === 'turret' || shot.from === 'phoenix' ? turret : shot.from === 'firefly' ? firefly : null;
        if (!e || shown >= 70 || !near(shot.x, shot.y, 20)) continue;
        shown++;
        const v = Math.hypot(shot.vx, shot.vy) || 1;
        if (shown % 2) continue;
        taFleck(ctx, e, shot.x - (shot.vx / v) * 13, shot.y - (shot.vy / v) * 13, shot.r * 1.05, clock, shown);
      }
    }
    const orbit = el('orbit');
    if (orbit && state.orbiters) state.orbiters.forEach((orb, i) => {
      eaGlow(ctx, taColor(orbit), orb.x, orb.y, orb.r * 1.9, 0.75);
      for (let j = 0; j < 3; j++) {
        const a = clock * 5 + (j / 3) * TAU + i;
        taFleck(ctx, orbit, orb.x + Math.cos(a) * orb.r * 0.95, orb.y + Math.sin(a) * orb.r * 0.95, 5.4, clock, i * 3 + j);
      }
    });
    const meteor = el('meteor');
    if (meteor && state.meteors) for (const star of state.meteors) {
      const k = clamp(1 - (star.impactAt - state.t) / Math.max(0.1, star.impactAt - star.at), 0, 1);
      if (k > 0.3) taFleck(ctx, meteor, star.x + (1 - k) * 90, star.y - (1 - k) * 260, 13, clock, star.id);
    }
    const builds = state.builds;
    if (builds) {
      for (const [id, list, up] of [['turret', builds.turrets, 26], ['totem', builds.totems, 40], ['scarecrow', builds.scarecrows, 40]]) {
        const e = el(id);
        if (!e) continue;
        for (const item of list) {
          if (!near(item.x, item.y)) continue;
          eaGlow(ctx, taColor(e), item.x, item.y - up * 0.5, 34, 0.55);
          for (let j = 0; j < 3; j++) {
            const a = clock * 2.6 + (j / 3) * TAU + item.id;
            taFleck(ctx, e, item.x + Math.cos(a) * 20, item.y - up * 0.5 + Math.sin(a) * 11, 5.6, clock, item.id + j);
          }
        }
      }
    }
    // 실: 실을 따라 속성 조각이 흐른다 · 장판: 가장자리에
    const silk = el('silk');
    if (silk && state.thread && state.thread.points.length > 4) {
      const pts = state.thread.points;
      const n = Math.min(16, Math.floor(pts.length / 5));
      const flow = (clock * 9) % 5;
      for (let i = 0; i < n; i++) {
        const p = pts[Math.min(pts.length - 1, Math.floor(i * (pts.length / n) + flow))];
        if (p && near(p.x, p.y)) taFleck(ctx, silk, p.x, p.y, 6.4, clock, i, 0.9);
      }
    }
    const blaze = el('blaze');
    if (blaze && state.thread) for (const field of state.thread.loops) {
      if (field.kind !== 'ember' || !near(field.cx, field.cy, field.r + 20)) continue;
      eaGlow(ctx, taColor(blaze), field.cx, field.cy, field.r * 1.1, 0.34);
      for (let i = 0; i < 9; i++) {
        const a = clock * 0.8 + (i / 9) * TAU;
        taFleck(ctx, blaze, field.cx + Math.cos(a) * field.r * 0.8, field.cy + Math.sin(a) * field.r * 0.8, 7, clock, i, 0.9);
      }
    }
  }

  // 적 위 표시: 중독 방울 · 느려짐 서리(얼음 · 불은 옛 그림이 맡는다) · 속성을 품은 대장
  function drawMarks(state) {
    let shown = 0;
    for (const enemy of state.enemies) {
      if (enemy.dead) continue;
      if (enemy.aura && near(enemy.x, enemy.y, 60)) {
        const color = taColor(enemy.aura);
        eaGlow(ctx, color, enemy.x, enemy.y - 6, enemy.radius * 3, 0.7);
        for (let i = 0; i < 5; i++) {
          const a = clock * 2.4 + (i / 5) * TAU;
          taFleck(ctx, enemy.aura, enemy.x + Math.cos(a) * enemy.radius * 1.5, enemy.y - 6 + Math.sin(a) * enemy.radius * 1.1, 8, clock, i);
        }
        continue;
      }
      if (shown >= 34) continue;
      const venom = enemy.venom;
      const chill = enemy.chillUntil > state.t && !(enemy.frozenUntil > state.t);
      if (!venom && !chill) continue;
      if (!near(enemy.x, enemy.y, 20)) continue;
      shown++;
      if (venom) {
        const k = (clock * 1.3 + enemy.id * 0.37) % 1;
        taFleck(ctx, 'venom', enemy.x + Math.sin(enemy.id + clock * 3) * enemy.radius * 0.7, enemy.y - enemy.radius - k * 13, 4.4 + venom.n * 0.4, clock, enemy.id, 1 - k * 0.7);
      }
      if (chill) taFleck(ctx, 'frost', enemy.x + enemy.radius * 0.6, enemy.y - enemy.radius * 0.9, 4.2, clock, enemy.id, 0.85);
    }
  }

  // ── 폭발 층 ──
  function drawFx(state) {
    if (!state.draft) return;
    for (const it of items) {
      const k = it.t / it.dur;
      switch (it.kind) {
        case 'swat':
          if (near(it.x, it.y, it.r)) {
            taSwatter(ctx, it.x, it.y, it.a, it.r, 1, clock, it.el, clamp((1 - k) * 1.6, 0, 1));
          }
          break;
        case 'boom':
          if (!near(it.x, it.y, it.r)) break;
          if (it.small) {
            if (k < 0.8) ctx.drawImage(vxHitFrames(it.color)[Math.floor(k * 5)], it.x - it.r * 0.62, it.y - it.r * 0.62, it.r * 1.24, it.r * 1.24);
          } else eaBurst(ctx, it.x, it.y, it.r, k, it.color, it.spokes);
          break;
        case 'zap':
          taZap(ctx, it.points, k, it.seed + Math.floor(it.t * 24), it.wide);
          break;
        case 'frost':
          taFrostWave(ctx, it.x, it.y, it.r, k);
          break;
        case 'ice':
          taIceStar(ctx, it.x, it.y, it.r, k);
          break;
        case 'spread':
          taFleck(ctx, 'flame', lerp(it.x0, it.x1, k), lerp(it.y0, it.y1, k) - Math.sin(k * Math.PI) * 14, 8, clock, it.seed, 1 - k * 0.4);
          break;
        case 'pull':
          drawPull(it, k);
          break;
        case 'wipe':
          drawWipe(it, k);
          break;
        case 'gain':
          drawGain(it, k, state.player);
          break;
        default:
          break;
      }
    }
  }
  // 상자에서 나온 것: 0.6초 동안 솟아 커지고, 피오에게 날아가며 작아진다
  function drawGain(it, k, pl) {
    const up = clamp(k / 0.55, 0, 1);
    const go = clamp((k - 0.62) / 0.38, 0, 1) ** 2;
    const x = lerp(it.x, pl.x, go);
    const y = lerp(it.y - 62 * (1 - (1 - up) ** 3), pl.y - 18, go);
    const s = 58 * (0.5 + 0.5 * Math.min(1, up * 1.8)) * (1 - go * 0.62);
    eaGlow(ctx, taColor(it.el) || '#ffe08a', x, y, s * 0.95, 0.85);
    ctx.drawImage(kiCanvas(it.icon), x - s / 2, y - s / 2, s, s);
  }
  // 바람: 바깥에서 안으로 감겨 드는 굵은 줄기 넷
  function drawPull(it, k) {
    const d = it.r * (1.02 - k * 0.6);
    for (let i = 0; i < 4; i++) {
      const a = it.seed + (i / 4) * TAU + k * 2.2;
      vxCurl(ctx, it.x, it.y, d, d * 0.42, a, a + 1.25, 7, taColor('gust'), 0.85 * Math.sin(k * Math.PI));
    }
  }
  // 진화한 순간 화면을 쓸어 가는 물결: 속성 색 띠 하나 + 그 위를 달리는 속성 조각
  function drawWipe(it, k) {
    const e = 1 - (1 - k) ** 2.4;
    const r = it.r * (0.06 + 0.98 * e);
    vxBand(ctx, it.x, it.y, r, 34 * (1 - k * 0.8), taColor(it.el), (1 - k) * 0.9);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU + it.r;
      taFleck(ctx, it.el, it.x + Math.cos(a) * r, it.y + Math.sin(a) * r, 15 * (1 - k * 0.5), clock, i, 1 - k);
    }
  }

  // ── 맨 위: 멎은 동안 둘레가 가라앉고 속성이 무기로 빨려 든다 ── icon(id, size) = 아이콘 캔버스(없으면 빛만)
  function drawTop(state, icon) {
    if (!fusing) return;
    const { x, y, el, weapon, t } = fusing;
    const k = clamp(t / TF_FUSE, 0, 1);
    const out = clamp((t - TF_FUSE) / 0.5, 0, 1);
    const color = taColor(el);
    const cy = y - 78;
    ctx.save();
    ctx.globalAlpha = 0.66 * clamp(t / 0.1, 0, 1) * (1 - out);
    ctx.fillStyle = '#05060f';
    ctx.fillRect(camera.x - camera.viewW, camera.y - camera.viewH, camera.viewW * 2, camera.viewH * 2);
    ctx.globalAlpha = 1;
    // 사방에서 모여드는 속성 조각
    for (let i = 0; i < 16; i++) {
      const at = clamp((k - (i % 4) * 0.07) / 0.62, 0, 1);
      if (at >= 1 || at <= 0) continue;
      const a = (i / 16) * TAU + k * 2.2;
      const d = 170 * (1 - at) ** 1.5;
      taFleck(ctx, el, x + Math.cos(a) * d, cy + Math.sin(a) * d, 9 + 5 * (1 - at), clock, i);
    }
    const grow = k < 0.62 ? 0.75 + 0.25 * (k / 0.62) : 1 + 0.55 * Math.sin(clamp((k - 0.62) / 0.38, 0, 1) * Math.PI * 0.5);
    eaGlow(ctx, color, x, cy, 60 + 90 * k, 0.9 * (1 - out));
    if (k > 0.55 && out < 1) vxBoom(ctx, x, cy, 74, clamp((t - TF_FUSE * 0.55) / 0.46, 0, 0.999), color, 0.1);
    const image = icon && icon(weapon);
    if (image) {
      const s = 84 * grow * (1 + out * 0.5);
      ctx.globalAlpha = 1 - out;
      ctx.drawImage(image, x - s / 2, cy - s / 2, s, s);
    }
    // 새 이름: 빛이 가득 찰 때 튀어나와 물결이 지나갈 때까지 남는다
    const born = clamp((t - TF_FUSE * 0.6) / 0.14, 0, 1);
    const name = born > 0 ? pfTextSprite(fusedName(weapon, el), color, 'rgba(12,8,22,0.94)', 0.26, '#ffffff') : null;
    if (name) {
      const s = 27 * (1.35 - 0.35 * born);
      ctx.globalAlpha = born * (1 - clamp((t - TF_NAME) / 0.3, 0, 1));
      ctx.drawImage(name.canvas, x - (name.w * s) / 2, cy + 52 - (name.h * s) / 2, name.w * s, name.h * s);
    }
    ctx.restore();
  }

  return { reset, handle, update, drawUnder, collect, drawItem, addLights, drawWorld, drawFx, drawTop, fusing: () => fusing };
}
export const TF_ELEMENT_IDS = Object.freeze(KIT_ELEMENTS.map(item => item.id));
