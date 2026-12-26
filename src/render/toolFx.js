// v0.28 함께 쓰는 무기 열 가지 · 속성 여섯을 판 안에 그린다(움직임은 core/tools.js · elements.js, 무기의 빛 모양은 toolLight.js, 속성 조각은 toolArt.js).
// v0.31: 판 안의 내 무기는 먹선 없는 빛으로 그린다. 어깨 위에 떠 있던 징 · 벌집, 발밑의 모기향 받침은 없앴다. 때리는 순간은 strikeFx.js가 맡는다.
// 진화한 무기와 진화하는 순간은 evoFx.js가 그린다(v0.30): 여기서는 fusedEl이면 건너뛴다.
// 적의 공격 예고는 빨강이다. 이쪽은 그보다 옅게 그리고, 겹고리는 쓰지 않는다(오너 테스트 #4).
// 인터페이스(renderer.js): reset · handle(event, state) → 이 모듈만 쓰는 사건이면 true · update(dt, state) · drawUnder(state)
//   · addLights(lighting, state) · drawWorld(state)(조명 위) · drawFx(state)(폭발 층). 상태는 읽기만 한다.
import { TAU, clamp, lerp } from '../core/math.js';
import { TOOL_SPEC, fusedEl } from '../core/kit.js';
import { nextFuse } from '../core/fuse.js';
import { kiCanvas, kiName } from './kitIcon.js';
import { isOnScreen } from './camera.js';
import { eaGlow } from './emberArt.js';
import { vxBoom, vxCurl, vxHitFrames, vxPalette } from './vfxArt.js';
import { taBomb, taColor, taFire, taFleck, taFrostWave, taIceStar, taPool, taWhirl, taZap } from './toolArt.js';
import { lyBall, lyBoomerang, lyBubble, lyCoil, lyCord, lyHoop, lyMine, lySpray, lySwatPrint, lySwatter, lyTop, lyWave } from './toolLight.js';

const TF_MAX = 90;

export function createToolFx({ ctx, camera, particles, strikes }) {
  let clock = 0;
  let items = []; // { kind, t, dur, … }
  let sprayK = 0;
  let coilK = 0;
  let ballA = 0;

  function reset() {
    items = [];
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
      case 'toolSwat': {
        push({ kind: 'swat', dur: 0.4, x: event.x, y: event.y, r: event.r, a: event.a });
        strikes.strike(event.x, event.y, event.r, 'light', { power: event.hits > 5 ? 1.3 : 1, a: event.a, dust: 7 });
        return true;
      }
      case 'toolGong':
        strikes.strike(event.x, event.y - 8, 34, 'light', { power: 0.5, ground: false, dust: 0 });
        return true;
      case 'toolMine': {
        push({ kind: 'boom', dur: 0.44, x: event.x, y: event.y - 6, r: event.r * 0.95, color: 'light' });
        strikes.strike(event.x, event.y - 4, event.r * 0.8, 'light', { power: 0.9, dust: 5 });
        return true;
      }
      case 'toolThrow':
      case 'toolDrop':
      case 'elFire':
      case 'elPull':
        // 한자리에서 잇달아 빨아들이면 줄기가 겹쳐 머리카락처럼 보인다: 앞의 것이 돌고 있으면 새로 띄우지 않는다
        if (event.type === 'elPull' && near(event.x, event.y, event.r) && !items.some(it => it.kind === 'pull' && it.t < 0.2 && Math.hypot(it.x - event.x, it.y - event.y) < 46)) push({ kind: 'pull', dur: 0.3, x: event.x, y: event.y, r: event.r, seed: Math.random() * TAU });
        return true;
      case 'toolPop': // 비눗방울이 터진다
        if (near(event.x, event.y, event.r)) {
          strikes.strike(event.x, event.y, event.r * 0.86, 'light', { power: 0.6, ground: false, dust: 0 });
          particles.burst(event.x, event.y, 5, { kind: 'spark', speed: 190, life: 0.26, size: 2, color: '#f4fff8' });
        }
        return true;
      case 'toolHit': // 맞은 자리의 별은 어느 무기든 renderer.sparkStruck이 그린다(여기서도 그리면 두 개가 겹쳤다)
        return true;
      case 'elZap':
        push({ kind: 'zap', dur: event.solo ? 0.3 : 0.2, points: event.points, seed: 1 + Math.floor(Math.random() * 9999), wide: event.solo ? 1.3 : 0.9 });
        if (event.solo) {
          const p = event.points[1];
          if (near(p.x, p.y)) particles.burst(p.x, p.y, 5, { kind: 'spark', speed: 210, life: 0.24, size: 2.6, color: '#fff2a0' });
        }
        return true;
      case 'elPop':
        push({ kind: 'boom', dur: event.solo ? 0.46 : 0.34, x: event.x, y: event.y, r: event.r * 0.95, color: '#ff8ad6' });
        if (event.solo && near(event.x, event.y, event.r)) {
          strikes.strike(event.x, event.y, event.r * 0.7, '#ff8ad6', { power: 0.6, dust: 3 });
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
    const tools = state && state.tools;
    if (!tools) return;
    const live = state.phase === 'playing' || state.phase === 'cards' || state.phase === 'chest';
    sprayK += ((live && state.cards.owned.spray && tools.spray.live && !fusedEl(state, 'spray') ? 1 : 0) - sprayK) * (1 - Math.exp(-16 * dt));
    coilK += ((live && state.cards.owned.coil && !fusedEl(state, 'coil') ? 1 : 0) - coilK) * (1 - Math.exp(-6 * dt));
    const ball = tools.flail.balls[0];
    if (ball) ballA += clamp(ball.vx / 26, -14, 14) * dt;
  }

  // ── 인물 아래 ──
  function drawUnder(state) {
    if (!state.draft) return;
    const { tools, elems, player } = state;
    if (tools && coilK > 0.03) lyCoil(ctx, player.x, player.y - 8, tools.coil.r, clock, coilK);
    // 파리채가 바닥에 찍고 간 그물 자국
    for (const it of items) if (it.kind === 'swat' && it.t > 0.05) lySwatPrint(ctx, it.x, it.y, it.a, it.r, it.t - 0.05);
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
    if (tools && !fusedEl(state, 'landmine')) for (const mine of tools.landmine.list) if (near(mine.x, mine.y)) lyMine(ctx, mine.x, mine.y, clock, state.t >= mine.armAt, mine.id);
  }

  function addLights(lighting, state) {
    if (!state.draft) return;
    const { tools, elems, player } = state;
    for (let i = 0, used = 0; i < items.length && used < 8; i++) {
      const it = items[i];
      if ((it.kind !== 'boom' && it.kind !== 'zap') || it.small) continue;
      const k = 1 - it.t / it.dur;
      if (it.kind === 'zap') lighting.add(it.points[1].x, it.points[1].y, 90, 0.8 * k, '#ffe95c', 0.3 * k);
      else lighting.add(it.x, it.y, it.r * 1.4, 0.8 * k, vxPalette(it.color)[2], 0.24 * k);
      used++;
    }
    if (elems) {
      for (const patch of elems.patches) if (patch.kind === 'fire') lighting.add(patch.x, patch.y - 6, patch.r * 1.7, 0.85 * clamp((patch.until - state.t) / 0.5, 0, 1), '#ff9a4a', 0.26);
      for (const whirl of elems.whirls) lighting.add(whirl.x, whirl.y - 20, 80, 0.55, '#d6fff0', 0.12);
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
    if (sprayK > 0.1) lighting.add(player.x + Math.cos(tools.spray.a) * tools.spray.range * 0.5, player.y + Math.sin(tools.spray.a) * tools.spray.range * 0.5, tools.spray.range * 0.62, 0.6 * sprayK, '#c8f0ff', 0.16);
    if (coilK > 0.1) lighting.add(player.x, player.y - 8, tools.coil.r * 1.1, 0.5 * coilK, '#d8f0d0', 0.08);
  }

  // ── 판 위의 물건(깊이 정렬, renderer type 18): 굴렁쇠 · 팽이 · 부메랑 ──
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
  function drawItem(item, state) {
    const ref = item.ref;
    if (item.a === 0) {
      const born = offHero(state.player, ref.x, ref.y, ref.r * 0.3, ref.r * 0.9);
      lyHoop(ctx, ref.x, ref.y - 4, ref.r * (0.62 + 0.38 * born), clock, ref.vx / 265, born * clamp((ref.until - state.t) / 0.2, 0, 1));
      return;
    }
    ctx.globalAlpha = offHero(state.player, ref.x, ref.y, 8, 26);
    if (item.a === 1) lyTop(ctx, ref.x, ref.y, ref.r, clock, ref.id * 2.1);
    else lyBoomerang(ctx, ref.x, ref.y, ref.r, clock, ref.id);
    ctx.globalAlpha = 1;
  }

  // ── 조명 위 ──
  function drawWorld(state) {
    if (!state.draft || state.phase === 'fallen') return;
    const { tools, elems, player } = state;
    const cards = state.cards.owned;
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
    const bare = id => cards[id] && !fusedEl(state, id); // 가졌고, 아직 진화하지 않았다
    if (sprayK > 0.03) lySpray(ctx, player.x, player.y - 12, tools.spray.a, tools.spray.range, tools.spray.half, clock, sprayK);
    if (bare('flail')) {
      for (const ball of tools.flail.balls) {
        lyCord(ctx, player.x + 5, player.y - 15, ball.x, ball.y, clock);
        lyBall(ctx, ball.x, ball.y, ball.r, ballA, clamp((ball.speed - 100) / 300, 0, 1), ball.vx, ball.vy);
      }
    }
    if (bare('gong')) for (const ring of tools.gong.rings) lyWave(ctx, ring.x, ring.y, ring.r, ring.max, undefined, 0.6 + 0.4 * ring.scale);
    if (bare('bubble')) {
      for (const b of tools.bubble.list) {
        if (!near(b.x, b.y, b.r)) continue;
        // 갇힌 몹은 방울 속에서 몸이 떠오른다: 터지기 직전 방울이 부푼다
        const hold = b.popAt ? clamp(1 - (b.popAt - state.t) / 0.42, 0, 1) : 0;
        lyBubble(ctx, b.x, b.y - (b.popAt ? 12 : 0), b.r * (b.popAt ? 1.2 + 0.16 * hold : clamp((state.t - b.at) / 0.18, 0.2, 1)), clock, b.id, b.popAt ? 1 : 0.95);
      }
    }
    // 파리채: 쳐드는 동안은 비치게, 내리칠 때 또렷하게
    if (bare('swatter') && tools.swatter.swings.length) {
      const spec = TOOL_SPEC.swatter;
      for (const swing of tools.swatter.swings) {
        if (swing.hit || state.t < swing.t0) continue;
        const k = clamp((state.t - swing.t0) / spec.windup, 0, 1);
        const { reach } = swing;
        lySwatter(ctx, player.x + Math.cos(swing.a) * reach * (0.6 + 0.4 * k), player.y - 8 + Math.sin(swing.a) * reach * (0.6 + 0.4 * k), swing.a, swing.r, k ** 3, 0.12 + 0.4 * k);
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
        case 'swat': // 바닥에 닿은 채는 세 프레임만 머물고 걷힌다
          if (it.t < 0.13 && near(it.x, it.y, it.r)) lySwatter(ctx, it.x, it.y, it.a, it.r, 1, 1 - clamp((it.t - 0.05) / 0.08, 0, 1));
          break;
        case 'boom':
          if (!near(it.x, it.y, it.r)) break;
          if (it.small) {
            if (k < 0.8) ctx.drawImage(vxHitFrames(it.color)[Math.floor(k * 5)], it.x - it.r * 0.62, it.y - it.r * 0.62, it.r * 1.24, it.r * 1.24);
          } else vxBoom(ctx, it.x, it.y, it.r, k, it.color);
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
  return { reset, handle, update, drawUnder, collect, drawItem, addLights, drawWorld, drawFx };
}
