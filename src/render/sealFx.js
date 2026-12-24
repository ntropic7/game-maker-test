// v0.21 봉인 상자와 부엉이 둥지(아트). 설계: docs/design/afterlight-v021-growth.md §2.4·§5(D2·D6)·§8·§10.2.
// - 봉인 상자: 주민 객체에 seal(무기 id)·legend(bool)가 붙은 것. 줄에 서면 실에 매달려 둥실 떠서 따라오고(빛이 새는 틈),
//   떨어지면 땅에 앉아 들썩이며 빛기둥을 세운다(멀리서도 "주워 가라"가 보이게). 전설은 금빛 상자·금 부적·반짝임.
//   부엉이가 채 가면 발톱에 매단 끈 끝에서 흔들리고(bestiaryFx가 carried로 부른다), 맡기면 등대로 빨려 들며 부적이 흩어진다.
// - 부엉이 둥지(D6): state.lost 객체 중 nest { t(내려앉은 판 시각), life } 가 있는 것. 나뭇가지 둥지 위의 상자(또는 웅크린 주민),
//   남은 시간 고리(끝나 갈수록 붉고 깜빡인다). 화면 밖 둥지 방향은 UI 화살표(남은 초)가 맡는다.
// - 봉인을 다 찾은 뒤 중간 보스를 쓰러뜨리면(sealCash) 상자 대신 엽전이 솟아 흩어진다.
// 인터페이스(renderer.js가 부른다): reset · prewarm · handle(event, state) · update(dt, state, busy) · addLights(lighting, state)
//   · drawLine(v) · drawGround(v) · drawNest(v, state) · drawAbsorb(v, x, y, k) · drawCarried(v, x, y, swing) → true
//   · drawWorld(state)(조명 위 빛기둥·반짝임) · drawTop(state)(둥지 시간 고리) · drawScreen(state, w, h)(땅에 떨어진 상자의 가장자리 배지) · marked(v)(주민 점 표시에서 뺀다)
// 성능: 상자·둥지는 처음 한 번 구운 캔버스(색 조합 8가지 + 둥지 2장)를 drawImage. 봉인은 판에 한두 개라 비용이 거의 없다.
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { glowSprite } from './particles.js';
import { addTrauma, addFlash, isOnScreen } from './camera.js';
import { bxEdgeSpot, bxEdgeBadge, bxEdgeBudget } from './bestiaryFx.js';
import { vxColumn } from './vfxArt.js';
import { IT_NEST, IT_SEAL_FOOT, IT_SEAL_H, IT_SEAL_W, itCoinSprite, itNestSprite, itSealSprite } from './itemArt.js';
import { GROWTH_COPY } from '../core/growthCopy.js';

const SL_INK = '#150c1d';
const SL_DROP = 0.62; // 떨어지는 상자가 튀어 올랐다 내려앉는 시간
// 무기 → 캐릭터 색(부적 가운데 보석): 피오 청록 · 다올 보라 · 도담 주황. 모르면 호박빛.
const SL_CHAR = { split: 0, firefly: 0, orbit: 0, meteor: 0, milkyway: 0, silk: 1, blaze: 1, iceField: 1, zapField: 1, moonHalo: 1, turret: 2, mine: 2, totem: 2, scarecrow: 2, fireTower: 2 };
const SL_GEM = ['#5fe3c4', '#b48aff', '#ff9a3a', '#ffd27a'];

// 둥지 남은 몫(1 → 0). 코어는 nest.t에 내려앉은 '판 시각'을 적는다(loot.js { t: state.t, life }, 사라짐 = state.t ≥ t + life).
// 경과 시간으로 읽으면 판 중반엔 늘 0이 되어 고리가 처음부터 붉게 깜빡였다. main.js nestMarks와 같은 읽기(옛 경과값도 받아 준다).
function slNestLeft(state, nest) {
  const life = Number(nest.life) || 25;
  const t0 = Number(nest.t) || 0;
  const since = state.t - t0;
  const passed = since >= 0 && since <= life + 1 ? since : t0;
  return clamp(1 - passed / life, 0, 1);
}

// 둥지에서 데려올 때 둥지 위에 띄우는 글자(작가 확정본 GROWTH_COPY.nest.rescue). 문장이 없으면 글자 없이 반짝임만.
function slRescueText(seal) {
  const nest = GROWTH_COPY.nest;
  const text = nest && nest.rescue && nest.rescue[seal ? 'seal' : 'villager'];
  return typeof text === 'string' ? text : '';
}
function slTone(v) {
  const c = SL_CHAR[v.seal];
  return c === undefined ? 3 : c;
}

export function createSealFx({ ctx, camera, particles, sprites }) {
  let clock = 0;
  let busy = 0;
  const dropAt = new WeakMap(); // 상자 → 떨어진 시각(clock): 튀어 올랐다 내려앉는다
  const dropFrom = new WeakMap(); // 상자 → 쓰러진 자리 {x, y}: 등대 곁에서 튀어 나간 상자(sealDrop fromX·fromY)가 거기서 날아온다
  const lastPos = new Map(); // 무기 id → 마지막 자리(잃음 연출 자리)
  // 둥지 추적: 이번 프레임에 본 둥지와 자리. 사라지면(데려옴·사라짐 사건과 짝지어) 그 자리에 연출.
  const nests = [];
  let nestRescue = 0;
  let nestGone = 0;
  let stamp = 0;
  const lights = [];
  for (let i = 0; i < 6; i++) lights.push({ on: false, t: 0, dur: 1, x: 0, y: 0, r: 0, color: '#ffe08a' });
  const spot = { x: 0, y: 0, angle: 0, d2: 0 };

  function reset() {
    lastPos.clear();
    nests.length = 0;
    nestRescue = 0;
    nestGone = 0;
    for (const l of lights) l.on = false;
  }

  function prewarm() {
    sprites.prewarm(() => {
      for (let tone = 0; tone < 4; tone++) {
        itSealSprite(false, SL_GEM[tone]);
        itSealSprite(true, SL_GEM[tone]);
      }
      itNestSprite(false);
      itNestSprite(true);
      for (const color of ['#ffd23f', '#ffe6a0', '#fff0c0', '#c9a2ff', '#ffc94a']) glowSprite(color);
    });
  }

  function light(x, y, r, dur, color) {
    let pick = lights[0];
    for (const l of lights) {
      if (!l.on) { pick = l; break; }
      if (l.t / l.dur > pick.t / pick.dur) pick = l;
    }
    pick.on = true;
    pick.t = 0;
    pick.dur = dur;
    pick.x = x;
    pick.y = y;
    pick.r = r;
    pick.color = color;
  }

  function findSeal(list, weapon) {
    if (!list) return null;
    for (const v of list) if (v.seal && (weapon === undefined || v.seal === weapon)) return v;
    return null;
  }

  // ── 사건 → 연출 ──
  function handle(event, state) {
    const p = particles;
    const q = 1 - busy * 0.45;
    const n = count => Math.max(1, Math.round(count * q));
    switch (event.type) {
      case 'sealDrop': {
        const gold = Boolean(event.legend);
        const v = state && findSeal(state.lost, event.weapon);
        if (v) dropAt.set(v, clock);
        const x = event.x ?? (v ? v.x : camera.x);
        const y = event.y ?? (v ? v.y : camera.y);
        // 등대 곁에서 튀어 나간 상자(META.seal.minFromLighthouse): 쓰러진 자리에서 불꽃이 터지고 상자가 거기서 날아간다
        if (v && event.fromX != null && Math.hypot(event.fromX - x, event.fromY - y) > 40) {
          dropFrom.set(v, { x: event.fromX, y: event.fromY });
          p.burst(event.fromX, event.fromY - 20, n(10), { kind: 'spark', color: gold ? '#ffd23f' : '#fff0c0', speed: 200, life: 0.45, size: 2.4 });
        }
        p.spawn({ kind: 'ring', x, y, size: 8, endSize: gold ? 120 : 80, life: 0.6, color: gold ? '#ffd23f' : '#ffe6a0', width: gold ? 6 : 4 });
        p.burst(x, y - 20, n(gold ? 30 : 18), { kind: 'spark', color: gold ? '#ffd23f' : '#fff0c0', speed: gold ? 320 : 240, life: 0.55, size: 2.6 });
        p.burst(x, y - 20, n(8), { kind: 'glow', color: gold ? '#ffe08a' : '#fff4d0', speed: 90, life: 1, size: 4, gravity: -60 });
        light(x, y - 20, gold ? 220 : 150, 0.6, gold ? '#ffd23f' : '#ffe6a0');
        if (gold) {
          addFlash(camera, 0.28, '#ffe08a');
          addTrauma(camera, 0.3);
        }
        return true;
      }
      case 'sealJoin': {
        const v = state && findSeal(state.line, event.weapon);
        if (!v) return true;
        const gold = Boolean(v.legend);
        p.spawn({ kind: 'ring', x: v.x, y: v.y - 16, size: 26, endSize: 6, life: 0.32, color: gold ? '#ffd23f' : '#fff0c0', width: 3 });
        p.burst(v.x, v.y - 16, n(12), { kind: 'spark', color: gold ? '#ffd23f' : '#ffe08a', speed: 160, life: 0.4, size: 2.2 });
        light(v.x, v.y - 14, 90, 0.35, '#ffe08a');
        return true;
      }
      case 'sealBanked': {
        // 맡김: 등대 등실에서 부적이 흩날리고 빛기둥이 솟는다(전설은 금빛·화면이 번쩍)
        const lh = state && state.lighthouse;
        if (!lh) return true;
        const gold = Boolean(event.legend);
        const lx = lh.x;
        const ly = lh.y - 116;
        p.burst(lx, ly, n(14), { kind: 'shard', color: gold ? '#fffbe6' : '#f2dc8a', speed: 260, life: 1.4, size: 3.4, gravity: 120, spin: 6, drag: 1.6, additive: false });
        p.burst(lx, ly, n(6), { kind: 'shard', color: '#d8483a', speed: 200, life: 1.2, size: 2.4, gravity: 140, spin: 8, drag: 1.6, additive: false });
        p.burst(lx, ly, n(gold ? 50 : 30), { kind: 'spark', color: gold ? '#ffd23f' : '#fff0c0', speed: gold ? 460 : 340, life: 0.8, size: 3 });
        p.spawn({ kind: 'ring', x: lx, y: ly, size: 16, endSize: gold ? 240 : 160, life: 0.7, color: gold ? '#ffd23f' : '#ffe6a0', width: gold ? 14 : 10 });
        light(lx, ly, gold ? 320 : 220, 1.1, gold ? '#ffd23f' : '#fff0c0');
        addFlash(camera, gold ? 0.55 : 0.3, gold ? '#ffe08a' : '#fff4d0');
        addTrauma(camera, gold ? 0.5 : 0.3);
        return true;
      }
      case 'sealLost': {
        // 잃음: 마지막 자리에서 찢긴 부적과 어두운 연기
        const at = lastPos.get(event.weapon);
        if (!at) return true;
        p.burst(at.x, at.y - 20, n(10), { kind: 'shard', color: '#f2dc8a', speed: 120, life: 1.2, size: 2.6, gravity: 80, spin: 6, drag: 2, additive: false });
        p.burst(at.x, at.y - 20, n(8), { kind: 'smoke', color: 'rgba(50,40,60,0.5)', speed: 50, life: 1, size: 8, endSize: 18, additive: false, gravity: -30 });
        return true;
      }
      case 'sealCash': {
        // 봉인을 다 찾았다: 상자 대신 엽전이 분수처럼 솟았다 떨어진다(글자는 UI 알림)
        const x = event.x;
        const y = event.y;
        if (x === undefined || !isOnScreen(camera, x, y, 120)) return true;
        const coin = itCoinSprite();
        const count = n(12);
        for (let i = 0; i < count; i++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
          const sp = 220 + Math.random() * 160;
          p.spawn({ kind: 'image', image: coin, x, y: y - 20, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: 7, endSize: 6, life: 0.9 + Math.random() * 0.3, gravity: 620, drag: 0.6, additive: false, delay: i * 0.02 });
        }
        p.spawn({ kind: 'ring', x, y: y - 16, size: 10, endSize: 90, life: 0.5, color: '#ffd23f', width: 4 });
        light(x, y - 20, 170, 0.6, '#ffd23f');
        return true;
      }
      case 'nestDrop': {
        // 부엉이가 둥지에 내려놓았다: 잔가지·깃털이 튄다
        const x = event.x;
        const y = event.y;
        if (x === undefined) return true;
        p.burst(x, y - 8, n(10), { kind: 'shard', color: '#8a6a44', speed: 140, life: 0.8, size: 2.4, gravity: 300, spin: 8, additive: false });
        p.burst(x, y - 16, n(5), { kind: 'shard', color: '#8a8ea8', speed: 70, life: 1.3, size: 2.6, gravity: 40, spin: 4, drag: 2.5, additive: false });
        p.spawn({ kind: 'ring', x, y, size: 10, endSize: 44, life: 0.4, color: event.seal ? '#ffd23f' : '#c9a2ff', width: 3 });
        light(x, y - 10, 110, 0.5, '#c9a2ff');
        return true;
      }
      case 'nestRescue':
        nestRescue++;
        return true;
      case 'nestGone':
        nestGone++;
        return true;
      default:
        return false;
    }
  }

  // ── 갱신: 봉인 자리 기록(잃음 연출), 둥지가 사라진 자리(데려옴 = 반짝, 사라짐 = 잔가지가 흩어진다) ──
  function update(dt, state, busyNow = 0) {
    clock += dt;
    busy = busyNow;
    for (const l of lights) if (l.on && (l.t += dt) >= l.dur) l.on = false;
    if (!state) return;
    stamp++;
    for (const v of state.line) if (v.seal) remember(v);
    for (const v of state.lost) {
      if (v.seal) remember(v);
      if (v.nest) seeNest(v);
    }
    for (const e of state.enemies) if (e.carrying && e.carrying.seal) remember(e.carrying);
    // 이번 프레임에 안 보인 둥지 = 방금 사라졌다
    for (let i = nests.length - 1; i >= 0; i--) {
      const nn = nests[i];
      if (nn.stamp === stamp) continue;
      nests.splice(i, 1);
      if (nestRescue > 0) {
        nestRescue--;
        particles.burst(nn.x, nn.y - 16, 14, { kind: 'spark', color: nn.seal ? '#ffd23f' : '#ffe08a', speed: 180, life: 0.45, size: 2.2 });
        particles.spawn({ kind: 'ring', x: nn.x, y: nn.y - 10, size: 30, endSize: 6, life: 0.35, color: '#fff0c0', width: 3 });
        const text = slRescueText(nn.seal);
        if (text) particles.spawn({ kind: 'text', text, x: nn.x, y: nn.y - 44, vy: -28, size: 18, life: 1.3, color: nn.seal ? '#ffd23f' : '#fff0c0', additive: false });
      } else {
        if (nestGone > 0) nestGone--;
        particles.burst(nn.x, nn.y - 6, 12, { kind: 'shard', color: '#7a5a38', speed: 110, life: 0.9, size: 2.4, gravity: 260, spin: 7, additive: false });
        particles.burst(nn.x, nn.y - 10, 6, { kind: 'smoke', color: 'rgba(50,40,60,0.45)', speed: 40, life: 1, size: 8, endSize: 16, additive: false, gravity: -30 });
      }
    }
    if (!nests.length) {
      nestRescue = 0;
      nestGone = 0;
    }
  }
  function remember(v) {
    let at = lastPos.get(v.seal);
    if (!at) {
      at = { x: 0, y: 0 };
      lastPos.set(v.seal, at);
    }
    at.x = v.x;
    at.y = v.y;
  }
  function seeNest(v) {
    for (const nn of nests) {
      if (nn.v === v) {
        nn.x = v.x;
        nn.y = v.y;
        nn.stamp = stamp;
        return;
      }
    }
    nests.push({ v, x: v.x, y: v.y, seal: Boolean(v.seal), stamp });
  }

  // ── 조명: 땅에 떨어진 상자(빛이 새는 상자라 넉넉히), 둥지, 사건 빛 ──
  function addLights(lighting, state) {
    for (const v of state.lost) {
      if (!(v.seal || v.nest) || !isOnScreen(camera, v.x, v.y, 80)) continue;
      if (v.seal) lighting.add(v.x, v.y - 16, v.legend ? 86 : 70, 0.85, v.legend ? '#ffd23f' : '#ffe6a0', 0.16);
      else lighting.add(v.x, v.y - 10, 66, 0.8);
    }
    for (const l of lights) {
      if (!l.on) continue;
      const k = 1 - l.t / l.dur;
      lighting.add(l.x, l.y, l.r, k, l.color, 0.22 * k);
    }
  }

  // 상자 한 장: 발밑 (x, y)에서 lift만큼 띄우고 rot만큼 기울인다
  function paintBox(v, x, y, lift, rot, scale = 1) {
    const img = itSealSprite(Boolean(v.legend), SL_GEM[slTone(v)]);
    const w = IT_SEAL_W * scale;
    const h = IT_SEAL_H * scale;
    if (!rot) {
      ctx.drawImage(img, x - w / 2, y - lift - IT_SEAL_FOOT * scale, w, h);
      return;
    }
    ctx.save();
    ctx.translate(x, y - lift - 9 * scale);
    ctx.rotate(rot);
    ctx.drawImage(img, -w / 2, -(IT_SEAL_FOOT - 9) * scale, w, h);
    ctx.restore();
  }
  function shadow(x, y, w) {
    ctx.fillStyle = 'rgba(3,6,12,0.38)';
    ctx.beginPath();
    ctx.ellipse(x, y, w, w * 0.3, 0, 0, TAU);
    ctx.fill();
  }

  // 줄에 선 상자: 실에 매달려 둥실 떠서 흔들린다(사람처럼 걷지 않는 "물건"으로 읽히게)
  function drawLine(v) {
    const bob = Math.sin(clock * 3.2 + v.id * 0.7) * 2;
    const lift = 8 + bob;
    shadow(v.x, v.y, 9 - bob * 0.6);
    paintBox(v, v.x, v.y, lift, Math.sin(clock * 2.4 + v.id) * 0.09);
  }

  // 땅에 떨어진 상자: 앉아서 가끔 들썩인다(안의 무기가 나가고 싶어 한다). 막 떨어졌으면 튀어 올랐다 내려앉는다.
  function drawGround(v) {
    const since = clock - (dropAt.get(v) ?? -9);
    let lift = 0;
    let sq = 1;
    const from = since < SL_DROP ? dropFrom.get(v) : null;
    if (from) {
      // 튀어 나가는 상자: 쓰러진 자리에서 떨어질 자리까지 높은 포물선으로 날아간다(그림자는 땅을 따라온다)
      const k = since / SL_DROP;
      const e = 1 - (1 - k) * (1 - k);
      const fx = from.x + (v.x - from.x) * e;
      const fy = from.y + (v.y - from.y) * e;
      const arc = Math.min(140, 46 + Math.hypot(v.x - from.x, v.y - from.y) * 0.25);
      shadow(fx, fy, 7 + 4 * k);
      paintBox(v, fx, fy, Math.sin(k * Math.PI) * arc, (1 - k) * 0.6 * Math.sign(v.x - from.x || 1));
      return;
    }
    if (since < SL_DROP) {
      const k = since / SL_DROP;
      lift = Math.sin(k * Math.PI) * 46;
    } else if (since < SL_DROP + 0.2) {
      const k = (since - SL_DROP) / 0.2;
      sq = 1 + 0.14 * (1 - k);
    }
    const beat = (clock * 0.62 + v.id * 0.37) % 1;
    let rot = 0;
    if (beat < 0.16 && lift === 0) {
      // 들썩: 짧게 좌우로 흔들리며 톡 뜬다
      const k = beat / 0.16;
      rot = Math.sin(k * TAU * 2) * 0.12 * (1 - k);
      lift = Math.sin(k * Math.PI) * 2.4;
    }
    shadow(v.x, v.y, 11);
    if (sq !== 1) {
      ctx.save();
      ctx.translate(v.x, v.y);
      ctx.scale(sq, 1 / sq);
      paintBox(v, 0, 0, 0, 0);
      ctx.restore();
    } else paintBox(v, v.x, v.y, lift, rot);
  }

  // 둥지: 뒤 → (상자 또는 웅크린 주민) → 앞 테두리. 상자는 그릇에 반쯤 잠긴다.
  function drawNest(v) {
    ctx.drawImage(itNestSprite(false), v.x - IT_NEST.ox, v.y - IT_NEST.oy, IT_NEST.w, IT_NEST.h);
    if (v.seal) paintBox(v, v.x, v.y - 3, 0, Math.sin(clock * 1.3 + v.id) * 0.04, 0.92);
    else sprites.draw(ctx, v.kid ? 'kid' : 'villager', v.x, v.y - 3, { time: clock + v.id * 0.37, moving: false, variant: v.variant, named: v.named, pose: 'crouch', lit: false, flip: (v.id % 2) === 1, scale: v.kid ? 0.75 : 1 });
    ctx.drawImage(itNestSprite(true), v.x - IT_NEST.ox, v.y - IT_NEST.oy, IT_NEST.w, IT_NEST.h);
  }

  // 등대로 빨려 드는 상자: 작아지며 날아든다(renderer 흡수 경로가 자리·진행 k를 준다)
  function drawAbsorb(v, x, y, k) {
    paintBox(v, x, y, 6, k * 2.4, 1 - k * 0.55);
    if (Math.random() < 0.7) particles.spawn({ kind: 'glow', x, y: y - 14, size: 7, life: 0.35, color: v.legend ? '#ffd23f' : '#fff0c0' });
  }

  // 부엉이가 채 가는 상자: 발톱에서 늘어진 끈 끝에 매달려 흔들린다(bestiaryFx.paintCarried가 부른다)
  function drawCarried(v, x, y, swing) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(swing * 1.4);
    ctx.strokeStyle = SL_INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-2, 2);
    ctx.lineTo(0, 12);
    ctx.lineTo(2, 2);
    ctx.stroke();
    ctx.strokeStyle = '#a8845a';
    ctx.lineWidth = 1;
    ctx.stroke();
    paintBox(v, 0, 30, 0, 0, 0.92);
    ctx.restore();
    return true;
  }

  // ── 조명 위(탄 아래): 떨어진 상자의 빛기둥·반짝임, 줄 상자의 새는 빛 ──
  function drawWorld(state) {
    ctx.globalCompositeOperation = 'lighter';
    for (const v of state.lost) {
      if (!v.seal || !isOnScreen(camera, v.x, v.y - 100, 160)) continue;
      const gold = Boolean(v.legend);
      const pulse = 0.75 + 0.25 * Math.sin(clock * 3 + v.id);
      if (!v.nest) {
        // 빛기둥(멀리서도 보인다): 상자와 같은 결, 전설은 굵은 금빛
        // 기둥 밑동은 뚜껑 위에서 끝낸다(상자 몸까지 덮으면 부적 띠·보석이 하얗게 날아갔다: 진짜 판 사진)
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        vxColumn(ctx, v.x, v.y - 26, gold ? 28 : 19, gold ? 220 : 180, gold ? 'gold' : 'light', 0.62 * pulse);
        // 발밑 맥박 고리("주워 가")
        const ring = (clock * 0.8 + v.id * 0.3) % 1;
        ctx.globalAlpha = (1 - ring) * 0.7;
        ctx.strokeStyle = gold ? '#ffd23f' : '#ffe6a0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(v.x, v.y, 12 + ring * 22, (12 + ring * 22) * 0.38, 0, 0, TAU);
        ctx.stroke();
      }
      // 빛 무리는 뚜껑 위로 올려(가운데 y-40) 상자 그림이 보이게 한다
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (v.nest ? 0.5 : 0.42) * pulse;
      ctx.drawImage(glowSprite(gold ? '#ffd23f' : '#fff0c0'), v.x - 22, v.y - 62, 44, 44);
      sparkle(v, gold ? 4 : 3, 18, gold);
    }
    for (const v of state.line) {
      if (!v.seal || !isOnScreen(camera, v.x, v.y, 40)) continue;
      const gold = Boolean(v.legend);
      const lift = 8 + Math.sin(clock * 3.2 + v.id * 0.7) * 2;
      ctx.globalAlpha = 0.45 + 0.15 * Math.sin(clock * 5 + v.id);
      ctx.drawImage(glowSprite(gold ? '#ffd23f' : '#fff0c0'), v.x - 18, v.y - lift - 30, 36, 36);
      if (gold) sparkle(v, 3, 14, true, lift);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  function sparkle(v, count, r, gold, lift = 0) {
    const spr = glowSprite(gold ? '#fff0c0' : '#fff4d0');
    for (let i = 0; i < count; i++) {
      const a = clock * 1.8 + (i * TAU) / count + v.id;
      const sx = v.x + Math.cos(a) * r;
      const sy = v.y - 14 - lift + Math.sin(a) * r * 0.36 - 4;
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(clock * 6 + i);
      ctx.drawImage(spr, sx - 3.5, sy - 3.5, 7, 7);
    }
  }

  // ── 맨 위: 둥지 남은 시간 고리(줄어드는 호, 끝나 갈수록 붉어지고 30% 아래에서 깜빡인다) ──
  function drawTop(state) {
    for (const v of state.lost) {
      const nest = v.nest;
      if (!nest || !isOnScreen(camera, v.x, v.y, 60)) continue;
      const k = slNestLeft(state, nest);
      const x = v.x;
      const y = v.y - 8;
      const R = 30;
      const blink = k < 0.3 && Math.floor(clock * 8) % 2 === 1;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(20,12,30,0.5)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(x, y, R, R * 0.5, 0, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = blink ? '#ffffff' : k < 0.3 ? '#ff6a4a' : k < 0.6 ? '#ffb45a' : v.seal ? '#ffd23f' : '#d8b8ff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      // 위에서부터 시계 방향으로 줄어든다(타원이라 각을 그대로 쓴다)
      ctx.ellipse(x, y, R, R * 0.5, 0, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.01, k));
      ctx.stroke();
    }
  }

  // ── 화면 가장자리: 땅에 떨어진 봉인 상자(금빛 맥박). 위협 표시 다음, 상자 표시보다 먼저 ──
  // 둥지는 여기서 그리지 않는다: UI가 남은 초를 단 화살표(ui.updateNests ← main.js nestMarks)를 같은 가장자리에 띄운다(겹치면 두 개로 보였다)
  function drawScreen(state, w, h) {
    let used = bxEdgeBudget.used;
    const max = bxEdgeBudget.max;
    for (const v of state.lost) {
      if (used >= max) break;
      if (!v.seal || v.nest) continue;
      if (!bxEdgeSpot(camera, w, h, v.x, v.y - 14, spot)) continue;
      const gold = Boolean(v.legend);
      bxEdgeBadge(ctx, spot.x, spot.y, spot.angle, gold ? 'sealGold' : 'seal', gold ? '#ffd23f' : '#ffe6a0', true, false, clock);
      used++;
    }
    bxEdgeBudget.used = used;
  }

  // renderer의 주민 점 표시에서 뺄 것(봉인은 여기 배지가, 둥지는 UI 화살표가 가리킨다)
  function marked(v) {
    return Boolean(v.seal || v.nest);
  }

  return { reset, prewarm, handle, update, addLights, drawLine, drawGround, drawNest, drawAbsorb, drawCarried, drawWorld, drawTop, drawScreen, marked };
}
