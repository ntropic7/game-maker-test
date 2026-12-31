// v0.28 함께 쓰는 무기 열 가지 · 속성 여섯을 판 안에 그린다(움직임은 core/tools.js · elements.js, 무기의 생김새는 armoryArt.js, 큰 한 방은 armoryVfx.js, 속성 조각은 toolArt.js).
// v0.36: 무기는 쇠로 된 물건이다(테두리 빛 = 속성, 쇠의 빛깔 = 대장간 별). 휘두른 자취는 빛이고, 때리는 순간은 strikeFx.js가 맡는다.
// 진화한 무기와 진화하는 순간은 evoFx.js가 그린다(v0.30): 여기서는 fusedEl이면 건너뛴다.
// 적의 공격 예고는 빨강이다. 이쪽은 그보다 옅게 그리고, 겹고리는 쓰지 않는다(오너 테스트 #4).
// 인터페이스(renderer.js): reset · handle(event, state) → 이 모듈만 쓰는 사건이면 true · update(dt, state) · drawUnder(state)
//   · addLights(lighting, state) · drawWorld(state)(조명 위) · drawFx(state)(폭발 층). 상태는 읽기만 한다.
import { TAU, clamp, easeOutCubic, lerp } from '../core/math.js';
import { TOOL_SPEC, fusedEl } from '../core/kit.js';
import { forgeLook, forgeStar } from '../core/items.js';
import { nextFuse } from '../core/fuse.js';
import { kiCanvas, kiName } from './kitIcon.js';
import { isOnScreen } from './camera.js';
import { eaGlow } from './emberArt.js';
import { VX_FORGED, vxBoom, vxHitFrames, vxPalette } from './vfxArt.js';
import { taBomb, taColor, taFleck, taIceStar, taPool } from './toolArt.js';
import { afChain, afFireField, afFrostRing } from './afflictArt.js';
import { createTraitFx } from './traitFx.js';
import { arPut } from './armoryArt.js';
import { avChain, avCyclone, avMagic, avNova, avPull, avRoar, avSlash, avWave } from './armoryVfx.js';

const TF_MAX = 90;
const bareOf = (state, id) => state.cards.owned[id] && !fusedEl(state, id); // 가졌고, 아직 진화하지 않았다

export function createToolFx({ ctx, camera, particles, strikes }) {
  let clock = 0;
  let items = []; // { kind, t, dur, … }
  let coilK = 0;
  let ballA = 0;
  const traits = createTraitFx({ ctx, camera, particles, strikes }); // v0.33 진화한 무기의 속성 특기

  function reset() {
    items = [];
    traits.reset();
    coilK = 0;
  }
  const lookOf = (state, id) => forgeLook(forgeStar(state, id)); // 대장간 별이 오르면 쇠가 은빛 · 흑금으로 바뀐다
  const tintOf = (state, id) => VX_FORGED[lookOf(state, id)]; // 벤 자취 · 터짐 · 번짐의 빛도 함께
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
    const pair = state.draft.fusing ? null : nextFuse(state);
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
      case 'toolSwat': // 벤 자취는 나를 따라오고, 맞은 자리에서만 번쩍인다
        push({ kind: 'slash', dur: 0.36, r: event.r, a: event.a, flip: event.flip, color: tintOf(state, 'swatter') });
        if (event.hits) strikes.strike(event.x, event.y, event.r * 0.42, tintOf(state, 'swatter'), { power: event.hits > 5 ? 1.1 : 0.8, a: event.a, dust: 4, ground: false });
        return true;
      case 'toolPulse':
        return true;
      case 'toolGong':
        strikes.strike(event.x, event.y - 8, 34, tintOf(state, 'gong'), { power: 0.5, ground: false, dust: 0 });
        return true;
      case 'toolMine': {
        push({ kind: 'boom', dur: 0.44, x: event.x, y: event.y - 6, r: event.r * 0.95, color: tintOf(state, 'landmine') });
        strikes.strike(event.x, event.y - 4, event.r * 0.8, tintOf(state, 'landmine'), { power: 0.9, dust: 5 });
        return true;
      }
      case 'toolThrow':
      case 'toolDrop':
      case 'elFire':
        return true;
      case 'toolPop': // 중력구: 끌어모은 떼와 함께 터진다
        if (near(event.x, event.y, event.r)) {
          push({ kind: 'nova', dur: 0.42, x: event.x, y: event.y, r: event.r * 0.98, color: tintOf(state, 'bubble') });
          strikes.strike(event.x, event.y, event.r * 0.9, tintOf(state, 'bubble'), { power: 0.9, dust: 4 });
          particles.burst(event.x, event.y, 9, { kind: 'spark', speed: 240, life: 0.3, size: 2.6, color: '#fff3d0' });
        }
        return true;
      case 'toolHit': // 맞은 자리의 별은 어느 무기든 renderer.sparkStruck이 그린다(여기서도 그리면 두 개가 겹쳤다)
        return true;
      case 'elZap':
        push({ kind: 'zap', dur: 0.3, points: event.points, seed: 1 + Math.floor(Math.random() * 9999), wide: 1.3 });
        if (near(event.points[1].x, event.points[1].y)) particles.burst(event.points[1].x, event.points[1].y, 5, { kind: 'spark', speed: 210, life: 0.24, size: 2.6, color: '#fff2a0' });
        return true;
      case 'elPop':
        push({ kind: 'nova', dur: 0.46, x: event.x, y: event.y, r: event.r * 0.95, color: '#ff9de0' });
        if (near(event.x, event.y, event.r)) {
          strikes.strike(event.x, event.y, event.r * 0.7, '#ff8ad6', { power: 0.6, dust: 3 });
          particles.burst(event.x, event.y, 9, { speed: 210, life: 0.55, size: 2.8, color: Math.random() < 0.5 ? '#ffd25a' : '#ff9de0', gravity: 190 });
        }
        return true;
      case 'elFrost':
        push({ kind: 'frost', dur: 0.72, x: event.x, y: event.y, r: event.r, seed: Math.floor(Math.random() * 99) });
        return true;
      case 'elFreeze':
        if (near(event.x, event.y)) push({ kind: 'ice', dur: 0.32, x: event.x, y: event.y, r: 24 });
        return true;
      case 'fuseReady':
        particles.burst(event.x, event.y - 16, 14, { speed: 130, life: 0.9, size: 3.2, color: taColor(event.el), gravity: -70 });
        return true;
      case 'chestGain': { // 보통 상자: 창 없이 바로 받는다. 받은 것이 상자에서 솟아 피오에게 간다
        const name = kiName(event.reward && (event.reward.icon || event.reward.id)) || kiName(event.reward && event.reward.id);
        if (name) push({ kind: 'gain', dur: 1.05, x: event.x, y: event.y - 20, icon: name, el: event.el || null });
        return false; // 상자가 열리는 빛은 pickupsFx가 그린다
      }
      case 'fuseLater':
        return true;
      default:
        return traits.handle(event);
    }
  }

  function update(dt, state) {
    clock += dt;
    traits.update(dt, state);
    for (let i = items.length - 1; i >= 0; i--) {
      items[i].t += dt;
      if (items[i].t >= items[i].dur) items.splice(i, 1);
    }
    const tools = state && state.tools;
    if (!tools) return;
    const live = state.phase === 'playing' || state.phase === 'cards' || state.phase === 'chest';
    coilK += ((live && state.cards.owned.coil && !fusedEl(state, 'coil') ? 1 : 0) - coilK) * (1 - Math.exp(-6 * dt));
    const ball = tools.flail.balls[0];
    if (ball) ballA += clamp(ball.vx / 26, -14, 14) * dt;
  }

  // ── 인물 아래 ──
  function drawUnder(state) {
    if (!state.draft) return;
    const { tools, elems, player } = state;
    if (tools && coilK > 0.03) avMagic(ctx, player.x, player.y - 8, tools.coil.r * (0.86 + 0.14 * coilK), clock, tintOf(state, 'coil'), 0.8 * coilK, clamp((state.t - tools.coil.pulseAt) / 0.42, 0, 1));
    traits.drawUnder(state);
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
    if (!tools) return;
    const shade = (x, y, rx) => {
      ctx.fillStyle = 'rgba(6,8,18,0.26)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, rx * 0.42, 0, 0, TAU);
      ctx.fill();
    };
    if (!fusedEl(state, 'landmine')) {
      const look = lookOf(state, 'landmine');
      for (const mine of tools.landmine.list) {
        if (!near(mine.x, mine.y)) continue;
        const armed = state.t >= mine.armAt;
        const drop = clamp(1 - (state.t - mine.at) / 0.16, 0, 1);
        const fly = mine.x0 === undefined ? 1 : clamp((state.t - mine.at) / Math.max(0.05, mine.armAt - mine.at), 0, 1); // 바다: 배에서 던져 물에 떨어진다
        const mx = mine.x0 === undefined ? mine.x : lerp(mine.x0, mine.x, fly);
        const my = mine.x0 === undefined ? mine.y : lerp(mine.y0, mine.y, fly) - Math.sin(fly * Math.PI) * 74;
        shade(mx, lerp(mine.y0 ?? mine.y, mine.y, fly) + 6, 15 * (0.5 + 0.5 * fly));
        arPut(ctx, 'landmine', mx, my - 3 - (mine.x0 === undefined ? drop * 16 : 0), 15, mine.id * 0.7 + (1 - fly) * 9, VX_FORGED[look], look, 1, 0.86);
        if (armed) { // 켜진 불빛이 깜빡인다
          const beat = 0.5 + 0.5 * Math.sin(clock * 9 + mine.id);
          eaGlow(ctx, '#ffd25a', mine.x, mine.y - 4, 13 + 5 * beat, 0.35 + 0.4 * beat);
        }
      }
    }
    if (!fusedEl(state, 'boomerang')) for (const b of tools.boomerang.list) if (near(b.x, b.y)) shade(b.x, b.y + b.r * 0.9 + 8, b.r * 0.8);
    if (!fusedEl(state, 'flail')) for (const ball of tools.flail.balls) if (near(ball.x, ball.y)) shade(ball.x, ball.y + ball.r + 5, ball.r * 0.9);
  }

  function addLights(lighting, state) {
    if (!state.draft) return;
    const { tools, elems, player } = state;
    for (let i = 0, used = 0; i < items.length && used < 8; i++) {
      const it = items[i];
      if ((it.kind !== 'boom' && it.kind !== 'nova' && it.kind !== 'zap') || it.small) continue;
      const k = 1 - it.t / it.dur;
      if (it.kind === 'zap') lighting.add(it.points[1].x, it.points[1].y, 90, 0.8 * k, '#ffe95c', 0.3 * k);
      else lighting.add(it.x, it.y, it.r * 1.4, 0.8 * k, vxPalette(it.color)[2], 0.24 * k);
      used++;
    }
    if (elems) {
      for (const patch of elems.patches) if (patch.kind === 'fire') lighting.add(patch.x, patch.y - 6, patch.r * 1.7, 0.85 * clamp((patch.until - state.t) / 0.5, 0, 1), '#ff9a4a', 0.26);
      for (const whirl of elems.whirls) lighting.add(whirl.x, whirl.y - 20, 80, 0.55, '#d6fff0', 0.12);
      traits.addLights(lighting, state);
    }
    if (!tools) return;
    const lit = (id, list, r) => {
      if (fusedEl(state, id)) return;
      for (let i = 0; i < list.length && i < 5; i++) if (near(list[i].x, list[i].y, 70)) lighting.add(list[i].x, list[i].y, r, 0.6);
    };
    lit('top', tools.top.list, 46);
    lit('boomerang', tools.boomerang.list, 46);
    lit('hoop', tools.hoop.list, 58);
    lit('flail', tools.flail.balls, 50);
    for (const wave of tools.spray.list) if (wave.vx !== undefined && state.t >= wave.at && near(wave.x, wave.y, 120)) lighting.add(wave.x - Math.cos(wave.a) * 16, wave.y - Math.sin(wave.a) * 16, wave.half * 1.5, 0.75 * clamp(wave.left / 90, 0, 1), '#ffe9b8', 0.12);
    if (bareOf(state, 'bubble')) for (const b of tools.bubble.list) if (near(b.x, b.y, 120)) lighting.add(b.x, b.y, b.popAt ? b.pull * 0.8 : b.r * 3, 0.6, '#ffdf9a', 0.1);
    if (coilK > 0.1) lighting.add(player.x, player.y - 8, tools.coil.r * 1.1, (0.42 + 0.4 * (1 - clamp((state.t - tools.coil.pulseAt) / 0.42, 0, 1))) * coilK, '#ffe9b8', 0.08);
  }

  // ── 판 위의 물건(깊이 정렬, renderer type 18): 칼바퀴 · 톱날 · 수리검 ──
  // v0.29: 조명 위에 얹어 그리던 것을 몹 · 나무와 같은 줄에 세웠다. 여럿이 돌면 몹도 주인공도 다 덮었다
  function collect(push, state) {
    const { tools } = state;
    if (!state.draft || !tools || state.phase === 'fallen') return;
    if (!fusedEl(state, 'hoop')) for (const hoop of tools.hoop.list) if (near(hoop.x, hoop.y)) push(hoop.y, hoop, 0);
    if (!fusedEl(state, 'top')) for (const top of tools.top.list) if (near(top.x, top.y)) push(top.y, top, 1);
    if (!fusedEl(state, 'boomerang')) for (const b of tools.boomerang.list) if (near(b.x, b.y)) push(b.y + 6, b, 2);
  }
  // 우리 무기가 주인공 몸에 겹치면 옅게(갓 던진 것 · 돌아온 것이 주인공 자리에 쌓인다)
  const offHero = (player, x, y, inner, span) => clamp((Math.hypot(x - player.x, y - player.y + 18) - inner) / span, 0.25, 1);
  // 지나온 자리의 흐린 겹: 빠르게 도는 쇠가 무엇인지 보이면서도 달리는 것이 느껴진다
  function smear(id, x, y, r, a, vx, vy, look, steps, gap) {
    const v = Math.hypot(vx, vy) || 1;
    const base = ctx.globalAlpha;
    for (let i = steps; i > 0; i--) {
      ctx.globalAlpha = base * (0.34 - 0.09 * i);
      arPut(ctx, id, x - (vx / v) * gap * i, y - (vy / v) * gap * i, r * (1 - 0.06 * i), a - 0.5 * i, VX_FORGED[look], look);
    }
    ctx.globalAlpha = base;
  }
  function drawItem(item, state) {
    const ref = item.ref;
    if (item.a === 0) { // 칼바퀴: 가는 쪽으로 구른다
      const born = offHero(state.player, ref.x, ref.y, ref.r * 0.3, ref.r * 0.9);
      const spin = clock * 11 * (ref.vx < 0 ? -1 : 1);
      ctx.globalAlpha = born * clamp((ref.until - state.t) / 0.2, 0, 1);
      const look = lookOf(state, 'hoop');
      smear('hoop', ref.x, ref.y - 4, ref.r * 1.16, spin, ref.vx, ref.vy, look, 2, ref.r * 0.42);
      arPut(ctx, 'hoop', ref.x, ref.y - 4, ref.r * 1.16 * (0.62 + 0.38 * born), spin, VX_FORGED[look], look);
      ctx.globalAlpha = 1;
      return;
    }
    ctx.globalAlpha = offHero(state.player, ref.x, ref.y, 8, 26);
    if (item.a === 1) {
      const look = lookOf(state, 'top');
      smear('top', ref.x, ref.y, ref.r * 1.24, clock * 19 + ref.id, ref.vx, ref.vy, look, 2, ref.r * 0.55);
      arPut(ctx, 'top', ref.x, ref.y, ref.r * 1.24, clock * 19 + ref.id, VX_FORGED[look], look);
    } else {
      const look = lookOf(state, 'boomerang');
      const spin = clock * 17 * (ref.side || 1) + ref.id;
      arPut(ctx, 'boomerang', ref.x, ref.y, ref.r * 1.3, spin - 0.55 * (ref.side || 1), VX_FORGED[look], look, 1.04, 1.04);
      arPut(ctx, 'boomerang', ref.x, ref.y, ref.r * 1.3, spin, VX_FORGED[look], look);
    }
    ctx.globalAlpha = 1;
  }

  // ── 조명 위 ──
  function drawWorld(state) {
    if (!state.draft || state.phase === 'fallen') return;
    const { tools, elems, player } = state;
    drawMarks(state);
    traits.drawWorld(state);
    drawReady(state);
    if (elems) {
      for (const patch of elems.patches) {
        if (patch.kind === 'pool' || !near(patch.x, patch.y, patch.r + 20)) continue;
        const k = clamp((state.t - patch.at) / 0.16, 0, 1) * clamp((patch.until - state.t) / 0.5, 0, 1);
        if (patch.kind === 'fire') afFireField(ctx, patch.x, patch.y, patch.r, clock, patch.id, k);
        else taPool(ctx, patch.x, patch.y - 6, patch.r, clock, patch.id, true, 0.85 * k);
      }
      for (const whirl of elems.whirls) if (near(whirl.x, whirl.y, whirl.r)) avCyclone(ctx, whirl.x, whirl.y + whirl.r * 0.34, whirl.r * 0.5, whirl.r * 1.36, clock + whirl.id, taColor('gust'), 0.9);
      for (const bomb of elems.bombs) {
        const k = clamp((state.t - bomb.at) / Math.max(0.05, bomb.hitAt - bomb.at), 0, 1);
        taBomb(ctx, lerp(bomb.x0, bomb.x, k), lerp(bomb.y0, bomb.y, k) - Math.sin(k * Math.PI) * 74, clock);
      }
    }
    if (!tools) return;
    if (tools.spray.list.length && !fusedEl(state, 'spray')) for (const wave of tools.spray.list) {
      if (wave.half0 === undefined || state.t < wave.at || !near(wave.x, wave.y, wave.half + 40)) continue;
      const gone = wave.run - wave.left;
      avWave(ctx, wave.x, wave.y, wave.a, wave.half * 1.08, 66 + 0.24 * gone, tintOf(state, 'spray'), clamp(gone / 34, 0, 1) * clamp(wave.left / 90, 0, 1), false, clock);
    }
    if (bareOf(state, 'flail')) {
      const look = lookOf(state, 'flail');
      for (const ball of tools.flail.balls) {
        const fast = clamp((ball.speed - 100) / 300, 0, 1);
        avChain(ctx, player.x + 5, player.y - 15, ball.x, ball.y, ball.r * 0.7, 1 - 0.55 * fast, look);
        if (fast > 0.15) smear('flail', ball.x, ball.y, ball.r * 1.34, ballA, ball.vx, ball.vy, look, 3, ball.r * 0.62 * fast);
        arPut(ctx, 'flail', ball.x, ball.y, ball.r * 1.34, ballA, VX_FORGED[look], look);
      }
    }
    if (bareOf(state, 'gong')) {
      for (const ring of tools.gong.rings) avRoar(ctx, ring.x, ring.y, ring.max * 1.06, clamp((ring.r / ring.max) * 0.74, 0.02, 0.98), tintOf(state, 'gong'));
      const k = (state.t - tools.gong.roarAt) / 0.42;
      if (k > 0 && k < 1) { // 울부짖는 순간만 범의 얼굴이 스친다
        ctx.globalAlpha = 0.9 * Math.min(1, k * 6) * (1 - clamp((k - 0.45) / 0.55, 0, 1));
        arPut(ctx, 'tiger', player.x, player.y - 92 - 6 * easeOutCubic(k), 30 * (0.72 + 0.42 * easeOutCubic(Math.min(1, k * 2.4))), 0, tintOf(state, 'gong'), lookOf(state, 'gong'));
        ctx.globalAlpha = 1;
      }
    }
    if (bareOf(state, 'bubble')) {
      const look = lookOf(state, 'bubble');
      for (const b of tools.bubble.list) {
        if (!near(b.x, b.y, b.r + 60)) continue;
        // 멈춰 서면 둘레의 빛줄이 안으로 빨려 들고, 터지기 직전 한 점으로 오그라든다
        const hold = b.popAt ? clamp((state.t - b.holdAt) / Math.max(0.05, b.popAt - b.holdAt), 0, 1) : 0;
        if (b.popAt) avPull(ctx, b.x, b.y, b.pull, clock, VX_FORGED[look], 0.9);
        const size = b.popAt ? (hold < 0.7 ? 1.1 + 0.35 * hold : 1.35 * (1 - (hold - 0.7) / 0.3) + 0.2) : clamp((state.t - b.at) / 0.18, 0.2, 1);
        arPut(ctx, 'bubble', b.x, b.y, b.r * 1.36 * size, 0.3 * Math.sin(clock * 2 + b.id), VX_FORGED[look], look);
      }
    }
    // 대검: 뒤로 젖혔다가 한 번에 훑는다. 칼이 지나간 자리에는 초승달이 남는다(drawFx의 slash)
    if (bareOf(state, 'swatter') && tools.swatter.swings.length) {
      const spec = TOOL_SPEC.swatter;
      const look = lookOf(state, 'swatter');
      for (const swing of tools.swatter.swings) {
        if (state.t < swing.t0) continue;
        const up = clamp((state.t - swing.t0) / spec.windup, 0, 1);
        const cut = clamp((state.t - swing.at) / 0.1, 0, 1);
        const fade = clamp(1 - (state.t - swing.at - 0.1) / 0.12, 0, 1);
        if (fade <= 0) continue;
        const a = swing.a + swing.flip * (state.t < swing.at ? -1.25 - 0.45 * easeOutCubic(up) : lerp(-1.7, 1.5, easeOutCubic(cut)));
        const reach = swing.r * 0.5;
        ctx.globalAlpha = (0.35 + 0.65 * up) * fade;
        arPut(ctx, 'swatter', player.x + Math.cos(a) * reach, player.y - 8 + Math.sin(a) * reach, swing.r * 0.52, a, VX_FORGED[look], look);
      }
      ctx.globalAlpha = 1;
    }
  }

  // 적 위 표시: 느려짐 서리 · 속성을 품은 대장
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
      // 느려진 몹(얼음 속성을 들기만 했을 때): 서리 한 송이. 얼거나 타거나 중독된 몸은 traitFx.js가 입힌다
      if (shown >= 34 || !(enemy.chillUntil > state.t) || enemy.frozenUntil > state.t || !near(enemy.x, enemy.y, 20)) continue;
      shown++;
      taFleck(ctx, 'frost', enemy.x + enemy.radius * 0.6, enemy.y - enemy.radius * 0.9, 4.2, clock, enemy.id, 0.85);
    }
  }

  // ── 폭발 층 ──
  function drawFx(state) {
    if (!state.draft) return;
    traits.drawFx();
    for (const it of items) {
      const k = it.t / it.dur;
      switch (it.kind) {
        case 'slash':
          avSlash(ctx, state.player.x, state.player.y - 8, it.r, it.a, clamp(k, 0.001, 0.999), it.color, it.flip);
          break;
        case 'boom':
          if (!near(it.x, it.y, it.r)) break;
          if (it.small) {
            if (k < 0.8) ctx.drawImage(vxHitFrames(it.color)[Math.floor(k * 5)], it.x - it.r * 0.62, it.y - it.r * 0.62, it.r * 1.24, it.r * 1.24);
          } else vxBoom(ctx, it.x, it.y, it.r, k, it.color);
          break;
        case 'zap':
          afChain(ctx, it.points, k, it.seed + Math.floor(it.t * 24) * 7, '#ffe95c', it.wide);
          break;
        case 'nova':
          if (near(it.x, it.y, it.r)) avNova(ctx, it.x, it.y, it.r, clamp(k, 0.001, 0.999), it.color, 0.4);
          break;
        case 'frost':
          if (it.t < 0.4) avRoar(ctx, it.x, it.y, it.r, clamp(it.t / 0.4, 0.001, 0.999), '#8fe3ff');
          afFrostRing(ctx, it.x, it.y, it.r, k, it.seed);
          break;
        case 'ice':
          taIceStar(ctx, it.x, it.y, it.r, k);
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
  return { reset, handle, update, drawUnder, collect, drawItem, addLights, drawWorld, drawFx };
}
