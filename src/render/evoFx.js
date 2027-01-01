// 진화하는 순간의 연출(v0.30)을 판 안에 그린다. 그림 조각 armoryIcon.js.
// 일섬 · 용 · 화산 …은 castFx.js, 사람과 기계가 나오는 무기와 그 진화는 charFx.js, v0.39에 새로 생긴 무기는 newArmsFx.js가 그린다. 여기서 불러 렌더러에는 한 덩어리로 보인다.
// 바탕 무기는 toolFx · rosterFx · arsenalFx · threadFx가 그리고, 진화한 무기는 여기서만 그린다(그쪽은 fusedEl이면 건너뛴다).
// 도는 빛 · 포탄 · 솟는 기둥처럼 state.formFx에 있는 것은 formFx.js가 같은 조각으로 그린다.
// 인터페이스(renderer.js): reset · handle(event, state) → 이 모듈만 쓰는 사건이면 true · update(dt, state) · drawUnder · collect(push, state) · drawItem(item, state)
//   · addLights(lighting, state) · drawWorld(조명 위) · drawFx(폭발 층) · drawTop(state, drawHero)(맨 위: 진화 연출). 상태는 읽기만 한다.
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { FUSE_SPEC, KIT_AWAKE, fusedName, isAwake } from '../core/kit.js';
import { addTrauma, addFlash } from './camera.js';
import { createCastFx } from './castFx.js';
import { createCharFx } from './charFx.js';
import { createNewArmsFx } from './newArmsFx.js';
import { eaGlow } from './emberArt.js';
import { kiCanvas, kiForm } from './kitIcon.js';
import { liRgba } from './lightArt.js';
import { pfTextSprite } from './practiceFx.js';
import { taColor, taFleck } from './toolArt.js';
import { vxAwake, vxBand, vxPalette } from './vfxArt.js';
import { avNova } from './armoryVfx.js';
import { AI_EVO } from './armoryIcon.js';
import { evWhite } from './evoArt.js';

const EF_CAST = 10; // collect의 a: 10부터는 castFx, 20부터는 charFx, 40부터는 newArmsFx의 것
const EF_CHAR = 20;
const EF_NEW = 40;
// 진화하는 순간(초): 속성이 날아들고 → 하얀 그림자가 번갈아 바뀌고 → 새 모습이 튀어나온다 → 멎은 시간이 풀리며 물결이 화면을 쓴다
const EF_JOIN = 0.36;
const EF_SHOW = 0.84;
const EF_STOP = FUSE_SPEC.stop;
const EF_CROWN = 84; // 이만큼 큰 한 방부터 금빛 고리를 두른다
const EF_CROWN_FOR = 0.42;
const EF_GOLD = '#ffd24a'; // v0.36 각성은 뒷부분(새 모습이 튀어나오는 데부터)만 금빛으로 보인다
const EF_SHAPES = Object.freeze({ thunder: 'spark', flame: 'dot', frost: 'spark', venom: 'dot', gust: 'spark', blast: 'dot' });

export function createEvoFx({ ctx, camera, particles, strikes }) {
  const casts = createCastFx({ ctx, camera, particles, strikes });
  const chars = createCharFx({ ctx, camera, particles, strikes });
  const fresh = createNewArmsFx({ ctx, camera, particles, strikes });
  let clock = 0;
  let wipes = []; // 진화한 순간 화면을 쓸어 가는 물결 { t, dur, x, y, r, el }
  let crowns = []; // 각성한 무기가 크게 때린 자리의 금빛 고리 { t, x, y, r }
  let fusing = null; // 진화 연출 { weapon, el, t, popped, stop(멎은 시간이 풀리는 때), awake }

  function reset() {
    wipes = [];
    crowns = [];
    fusing = null;
    casts.reset();
    chars.reset();
    fresh.reset();
  }
  // 각성한 무기의 한 방: 속성의 그림은 그대로 두고 금빛 고리와 불티를 얹는다. 작은 것(깃털 · 화살)은 불티 몇 개만
  function gild({ x, y, r, kind }) {
    if (Math.abs(x - camera.x) > camera.viewW / 2 + r || Math.abs(y - camera.y) > camera.viewH / 2 + r) return;
    const big = r >= EF_CROWN && kind !== 'cut' && kind !== 'tide' && kind !== 'beam'; // 길게 뻗는 것에는 둥근 고리가 어울리지 않는다
    particles.burst(x, y - 10, big ? 12 : 4, { kind: 'spark', speed: big ? 520 : 300, life: big ? 0.6 : 0.4, size: big ? 4 : 3, color: EF_GOLD, gravity: 260, drag: 1.4 });
    if (big && crowns.length < 4) crowns.push({ t: 0, x, y, r });
  }
  function handle(event, state) {
    if (event.type === 'castHit' && event.weapon && isAwake(state, event.weapon)) gild(event);
    if (fresh.handle(event, state) || chars.handle(event, state) || casts.handle(event, state)) return true;
    switch (event.type) {
      case 'fused':
        fusing = { weapon: event.weapon, el: event.el, t: 0, popped: false, stop: EF_STOP, awake: false };
        return true;
      case 'awake':
        fusing = { weapon: event.weapon, el: event.el, t: EF_SHOW, popped: false, stop: EF_SHOW + KIT_AWAKE.stop, awake: true };
        return true;
      case 'fuseWipe': {
        const color = taColor(event.el);
        wipes.push({ t: 0, dur: 0.85, x: event.x, y: event.y, r: event.r, el: event.el, awake: event.awake });
        addFlash(camera, 0.24, event.awake ? EF_GOLD : color);
        addTrauma(camera, 0.6);
        particles.burst(event.x, event.y - 12, 46, { kind: EF_SHAPES[event.el], speed: 520, life: 0.9, size: 4, color, drag: 1.8 });
        if (event.awake) particles.burst(event.x, event.y - 12, 34, { kind: 'spark', speed: 660, life: 1, size: 5, color: EF_GOLD, drag: 1.7 });
        return true;
      }
      default:
        return false;
    }
  }

  // real = 실제로 흐른 시간: 공격 안내를 읽느라 판이 느려져도 진화하는 순간은 제 빠르기로 지나간다
  function update(dt, state, real = dt) {
    clock += dt;
    for (const it of wipes) it.t += dt;
    wipes = wipes.filter(it => it.t < it.dur);
    for (const it of crowns) it.t += dt;
    crowns = crowns.filter(it => it.t < EF_CROWN_FOR);
    if (fusing) {
      fusing.t += real;
      if (!fusing.popped && fusing.t >= EF_SHOW) {
        fusing.popped = true;
        addFlash(camera, 0.2, '#fff6dc');
        addTrauma(camera, 0.3);
      }
      if (fusing.t > fusing.stop + 1.05) fusing = null;
    }
    casts.update(dt, state);
    chars.update(dt, state);
    fresh.update(dt, state);
  }

  function drawUnder(state) {
    chars.drawUnder(state);
    fresh.drawUnder(state);
    casts.drawUnder(state);
  }

  function addLights(lighting, state) {
    if (!state.draft || !state.tools) return;
    casts.addLights(lighting, state);
    chars.addLights(lighting, state);
    fresh.addLights(lighting, state);
    for (const it of wipes) {
      const k = 1 - it.t / it.dur;
      lighting.add(it.x, it.y, it.r * 1.4, k, taColor(it.el), 0.22 * k);
    }
  }

  // ── 판 위의 물건(깊이 정렬, renderer type 19) ──
  function collect(add, state) {
    if (!state.draft || state.phase === 'fallen') return;
    casts.collect((y, ref, a) => add(y, ref, EF_CAST + a), state);
    chars.collect((y, ref, a) => add(y, ref, EF_CHAR + a), state);
    fresh.collect((y, ref, a) => add(y, ref, EF_NEW + a), state);
  }
  function drawItem(item, state) {
    if (item.a >= EF_NEW) fresh.drawItem({ ref: item.ref, a: item.a - EF_NEW }, state);
    else if (item.a >= EF_CHAR) chars.drawItem({ ref: item.ref, a: item.a - EF_CHAR }, state);
    else casts.drawItem({ ref: item.ref, a: item.a - EF_CAST }, state);
  }

  // ── 조명 위 ──
  function drawWorld(state) {
    if (!state.draft || state.phase === 'fallen') return;
    chars.drawWorld(state);
    casts.drawWorld(state);
    fresh.drawWorld(state);
  }

  // ── 폭발 층 ──
  function drawFx(state) {
    if (!state.draft) return;
    casts.drawFx(state);
    chars.drawFx(state);
    fresh.drawFx(state);
    for (const it of crowns) {
      const k = it.t / EF_CROWN_FOR;
      vxBand(ctx, it.x, it.y, it.r * (0.72 + 0.5 * (1 - (1 - k) ** 2.2)), 9 * (1 - k * 0.7), EF_GOLD, (1 - k) * 0.9);
    }
    for (const it of wipes) drawWipe(it, clamp(it.t / it.dur, 0, 0.999));
  }
  // 진화한 순간 화면을 쓸어 가는 물결: 속성 색 띠 하나 + 그 위를 달리는 속성 조각
  function drawWipe(it, k) {
    const e = 1 - (1 - k) ** 2.4;
    const r = it.r * (0.06 + 0.98 * e);
    vxBand(ctx, it.x, it.y, r, 38 * (1 - k * 0.8), taColor(it.el), (1 - k) * 0.95);
    if (it.awake) vxBand(ctx, it.x, it.y, r * 0.86, 24 * (1 - k * 0.8), EF_GOLD, (1 - k) * 0.95); // 각성: 금빛 물결이 한 겹 더 따라간다
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU + it.r;
      taFleck(ctx, it.el, it.x + Math.cos(a) * r, it.y + Math.sin(a) * r, 16 * (1 - k * 0.5), clock, i, 1 - k);
    }
  }

  // ── 진화하는 순간(맨 위) ── drawHero = 주인공 몸만 다시 그리는 함수(어둠 위로 올린다)
  // 뒤로 뻗는 빛살: 끝으로 갈수록 사라진다
  function rays(x, y, r, turn, color, alpha) {
    const fill = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    fill.addColorStop(0, liRgba(color, 1));
    fill.addColorStop(0.45, liRgba(color, 0.62));
    fill.addColorStop(1, liRgba(color, 0));
    ctx.fillStyle = fill;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = turn + (i / 12) * TAU;
      const w = i % 2 ? 0.075 : 0.13;
      ctx.moveTo(x, y);
      ctx.arc(x, y, r * (i % 2 ? 0.8 : 1), a - w, a + w);
    }
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  function drawTop(state, drawHero) {
    if (!fusing) return;
    const { el, weapon, t, stop, awake } = fusing;
    const { x, y } = state.player; // 판이 다시 움직이면 주인공을 따라간다(제자리에 남은 이름이 주인공을 가렸다)
    const color = awake ? vxAwake(taColor(el)) : taColor(el);
    const P = vxPalette(color);
    const gold = awake ? vxPalette(EF_GOLD) : P; // 뒤로 뻗는 빛살
    const out = clamp((t - stop) / 0.32, 0, 1);
    const cy = y - 112;
    const old = kiCanvas(weapon, null, 256);
    ctx.save();
    if (out < 1) {
      ctx.globalAlpha = 0.76 * clamp((awake ? t - EF_SHOW + 0.05 : t) / 0.1, 0, 1) * (1 - out);
      ctx.fillStyle = '#080718';
      ctx.fillRect(camera.x - camera.viewW, camera.y - camera.viewH, camera.viewW * 2, camera.viewH * 2);
      ctx.globalAlpha = 1;
      if (t < stop && drawHero) drawHero();
    }
    if (t < EF_SHOW) {
      const join = clamp((t - 0.06) / (EF_JOIN - 0.06), 0, 1);
      const flick = clamp((t - EF_JOIN) / (EF_SHOW - EF_JOIN), 0, 1);
      const s = 104 * (0.6 + 0.4 * easeOutCubic(clamp(t / 0.12, 0, 1))) * (1 + 0.5 * flick * flick);
      eaGlow(ctx, color, x, cy, s * (0.7 + 0.7 * flick), 0.95);
      if (flick > 0) rays(x, cy, 80 + 150 * flick * flick, t * 1.6, P[2], 0.5 * flick);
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
        const face = beat % 2 ? evWhite(kiForm(weapon, el, 256)) : evWhite(old);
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
      const s = 2.75 * pop * (1 - 0.55 * out);
      const fade = 1 - out;
      rays(x, cy, (awake ? 420 : 330) * Math.min(1, 0.55 + k * 4), t * 0.9, gold[2], 0.62 * fade);
      rays(x, cy, (awake ? 260 : 200) * Math.min(1, 0.55 + k * 4), -t * 1.2 + 0.2, gold[3], 0.6 * fade);
      eaGlow(ctx, awake ? EF_GOLD : color, x, cy, awake ? 190 : 150, fade);
      if (k < 0.46) avNova(ctx, x, cy, awake ? 190 : 150, clamp(k / 0.46, 0.001, 0.999), color, 0.04, true);
      if (fade > 0.02) {
        ctx.globalAlpha = fade;
        ctx.save(); // 64칸 아이콘 그림을 크게: 판 위에서 볼 바로 그 모습이다
        ctx.translate(x, lerp(cy, y - 40, out * out));
        ctx.scale(s, s);
        ctx.translate(-32, -32);
        AI_EVO[weapon](ctx, clock, color);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
      if (k < 0.1) {
        const flash = kiForm(weapon, el, 256);
        ctx.globalAlpha = 1 - k / 0.1;
        ctx.drawImage(evWhite(flash), x - 32 * s, cy - 32 * s, 64 * s, 64 * s);
        ctx.globalAlpha = 1;
      }
      // 새 이름: 무기는 머리 위, 이름은 발밑. 주인공은 가리지 않는다
      const grow = clamp((k - 0.05) / 0.12, 0, 1);
      const name = grow > 0 ? pfTextSprite(fusedName(weapon, el), taColor(el), 'rgba(12,8,22,0.96)', 0.26, '#ffffff') : null;
      if (name) {
        const size = (awake ? 30 : 40) * (1.7 - 0.7 * easeOutCubic(grow));
        ctx.globalAlpha = grow * (1 - clamp((t - (stop + 0.75)) / 0.3, 0, 1));
        const title = awake ? pfTextSprite('각성', EF_GOLD, 'rgba(12,8,22,0.96)', 0.26, '#fffbe0') : null;
        const down = title ? 74 : 34;
        if (title) ctx.drawImage(title.canvas, x - (title.w * size * 1.6) / 2, y + 36 - (title.h * size * 1.6) / 2, title.w * size * 1.6, title.h * size * 1.6);
        ctx.drawImage(name.canvas, x - (name.w * size) / 2, y + down - (name.h * size) / 2, name.w * size, name.h * size);
      }
    }
    ctx.restore();
  }

  return { reset, handle, update, drawUnder, collect, drawItem, addLights, drawWorld, drawFx, drawTop, fusing: () => fusing };
}
