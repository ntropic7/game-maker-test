// 쓰러지는 순간: 하얗게 번쩍인 몸이 맞은 쪽으로 빠르게 튕겨 나가다가 작은 빛으로 흩어진다. 위에서 내리친 무기에 맞으면 그 자리에서 납작해진다.
// v0.31: 몹 몸 색의 솜뭉치와 조각을 없앴다. 한꺼번에 스무 마리가 쓰러지면 보라색 부스러기가 화면을 메워 무엇이 살아 있는지 보이지 않았다(오너 테스트 #10).
// 규칙은 이미 죽은 몹이라 건드리지 않는다. 그림만 0.2초 더 산다.
import { TAU, clamp } from '../core/math.js';
import { MB_BODY, mbDrawWhole } from './mobArt.js';
import { VX_KILL, VX_POP_FIT, vxPopFrames, vxWhiten } from './vfxArt.js';
import { isOnScreen, punchCamera } from './camera.js';

const KL_MAX = 44; // 한꺼번에 날아가는 몸
const KL_PX = 2.2; // 굽는 배율
const KL_ALT = Object.freeze({ owl: 27, gull: 27 }); // 부엉이 · 갈매기 그림은 몸 가운데가 원점이다
const KL_POSE = Object.freeze({ fish: 1 }); // 날치는 물보라가 없는 자세로 튕겨 난다
// 화면을 미는 큰 한 방(px). 맞은 적이 없으면 밀지 않는다
const KL_PUNCH = Object.freeze({ toolSwat: 2.6, toolMine: 2.6, bigStarFall: 4.2, shellBoom: 2.4, bombletBoom: 1.8, crowStomp: 2.4, meteorFall: 2.4, firePillar: 1.8, hammer: 3.2 });
// 위에서 내리친 것에 맞으면 날아가지 않고 납작해진다. 한 번에 여섯까지만: 서른 마리가 한꺼번에 눌리면 화면이 가는 줄로 뒤덮였다
const KL_FLAT = new Set(['flail', 'anvil', 'totem']);
// v0.36 칼에 맞으면 몸이 두 동강으로 갈라진다(대검 · 수리검 · 칼바퀴와 그 진화 · 진화 전의 톱날)
const KL_BLADE = new Set(['swatter', 'boomerang', 'hoop']);
const KL_FLAT_MAX = 6;
const KL_HEAVY = Object.freeze({ lump: 0.42, boar: 0.5, owl: 0.75, spider: 0.7, burr: 0.8, apple: 0.85, starbug: 0.6, spiderEgg: 0.6, hermit: 0.38, mantis: 0.5, gull: 0.75, octo: 0.7, clam: 0.5 });
// 마을마다 모습이 다른 몹은 그 모습으로 쓰러진다
const klArt = event => (typeof event.look === 'string' && VX_KILL[event.look] ? event.look : event.kind);

// 몹 한 마리를 제 색과 하얀 색 두 장으로 굽는다
const klBodies = new Map();
function klBody(kind) {
  let body = klBodies.get(kind);
  if (body) return body;
  const [, half, tall] = MB_BODY[kind];
  const w = half * 2 + 44;
  const h = tall + 30;
  const foot = tall + 16;
  const paint = white => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w * KL_PX);
    canvas.height = Math.ceil(h * KL_PX);
    const g = canvas.getContext('2d');
    g.scale(KL_PX, KL_PX);
    g.translate(w / 2, foot);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.translate(0, -(KL_ALT[kind] || 0));
    mbDrawWhole(g, kind, KL_POSE[kind] || 0, 2);
    if (white) vxWhiten(g, canvas.width, canvas.height);
    return canvas;
  };
  body = { w, h, foot, mid: MB_BODY[kind][0], plain: paint(false), white: paint(true) };
  klBodies.set(kind, body);
  return body;
}

export function createKillFx({ ctx, particles, camera }) {
  const slots = Array.from({ length: KL_MAX }, () => ({ on: false }));
  let live = 0;

  function pop(kind, x, y, s, busy) {
    const look = VX_KILL[kind];
    if (!look) return;
    const [, r, , chips] = look;
    particles.spawn({ kind: 'anim', frames: vxPopFrames('light'), x, y, size: r * s * VX_POP_FIT * 0.7, endSize: r * s * VX_POP_FIT, life: 0.24 + r * 0.0016, rotation: Math.random() * TAU });
    // 조각은 덩치 큰 몹만(돌덩이 · 멧돼지 · 거미 · 부엉이)
    if (r > 30 && busy < 0.8) particles.burst(x, y, 4, { kind: 'shard', color: chips[0], speed: 120 + r * 3, life: 0.5, size: 1.4 + r * 0.04 * s, gravity: 420, spin: 9, drag: 1.4, additive: false });
  }

  // from = 때린 쪽(주인공이나 등대). stamp = 내리친 무기에 납작해지나(진화한 손 · 방망이는 크게 튕겨 낸다)
  function fling(event, fromX, fromY, busy, stamp = true) {
    const kind = klArt(event);
    if (!VX_KILL[kind] || !MB_BODY[kind]) return;
    const s = event.elite ? 1.6 : 1;
    const mid = MB_BODY[kind][0] * s;
    if (!isOnScreen(camera, event.x, event.y, 40)) return;
    if (live >= (busy > 0.5 ? 26 : KL_MAX)) {
      if (event.cause !== 'tide') pop(kind, event.x, event.y - mid, s, 1);
      return;
    }
    const slot = slots.find(item => !item.on);
    if (!slot) return;
    live++;
    // 때린 방향을 알면 그쪽으로(damage.markHit), 모르면 때린 이의 반대쪽으로
    const dx = event.hitX || event.hitY ? event.hitX : event.x - fromX;
    const dy = event.hitX || event.hitY ? event.hitY : event.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    sweepN++;
    sweepX += dx / d;
    sweepY += dy / d;
    if (event.cause === 'tide') {
      // 밀물에 휩쓸린 몹: 날아가지 않고 물결에 떠내려가다가 가라앉는다
      const away = Math.atan2(event.y - fromY, event.x - fromX) + (Math.random() - 0.5) * 0.9;
      const pull = 70 + Math.random() * 70;
      Object.assign(slot, { on: true, kind, s, x: event.x, y: event.y, vx: Math.cos(away) * pull, vy: Math.sin(away) * pull * 0.8, flat: false, tide: true, lift: 0, spin: (Math.random() < 0.5 ? -1 : 1) * (1.6 + Math.random() * 2.2), flip: Math.random() < 0.5 ? -1 : 1, t: 0, dur: 0.75 + Math.random() * 0.5, busy });
      sweepN--;
      sweepX -= dx / d;
      sweepY -= dy / d;
      return;
    }
    slot.tide = false;
    slot.cut = false;
    const flat = stamp && KL_FLAT.has(event.cause) && slots.reduce((n, b) => n + (b.on && b.flat ? 1 : 0), 0) < KL_FLAT_MAX;
    const push = flat ? 0 : (300 + Math.random() * 170) * (KL_HEAVY[kind] || 1) * (event.elite ? 0.5 : 1);
    slot.on = true;
    slot.kind = kind;
    slot.s = s;
    slot.x = event.x;
    slot.y = event.y;
    slot.vx = (dx / d) * push;
    slot.vy = (dy / d) * push * 0.8;
    slot.flat = flat;
    slot.cut = !flat && (KL_BLADE.has(event.cause) || (stamp && event.cause === 'top'));
    slot.lift = flat ? 0 : 90 + Math.random() * 80;
    slot.spin = flat ? 0 : (dx >= 0 ? 1 : -1) * (6 + Math.random() * 7) * (KL_HEAVY[kind] || 1);
    slot.flip = dx > 0 ? -1 : 1; // 맞은 쪽을 보며 밀려난다
    slot.t = 0;
    slot.dur = flat ? 0.2 : slot.cut ? 0.26 : 0.16 + Math.random() * 0.06;
    slot.busy = busy;
    // 때린 쪽으로 튀는 불티 두엇: 맞은 방향이 읽힌다
    const back = Math.atan2(dy, dx);
    if (!flat) particles.burst(event.x, event.y - mid, busy > 0.5 ? 1 : 3, { kind: 'spark', color: '#fff1c4', angle: back, spread: 1.1, speed: 380, life: 0.2, size: 2.4 });
  }

  // 큰 한 방이나 한꺼번에 여럿이 쓰러진 순간, 화면이 그쪽으로 한 번 밀린다
  let sweepN = 0;
  let sweepX = 0;
  let sweepY = 0;
  function feel(event, player) {
    const px = KL_PUNCH[event.type];
    if (!px || event.x === undefined || !isOnScreen(camera, event.x, event.y, 40)) return;
    if (event.hits === 0) return;
    const many = event.hits ?? event.kills ?? 0;
    punchCamera(camera, event.x - player.x, event.y - player.y, px * (event.hits === undefined && !many ? 0.6 : 1) + Math.min(1.4, many * 0.16));
  }
  function update(dt) {
    if (sweepN >= 4) punchCamera(camera, sweepX, sweepY, Math.min(4, 1.4 + sweepN * 0.22));
    sweepN = sweepX = sweepY = 0;
    if (!live) return;
    for (const b of slots) {
      if (!b.on) continue;
      b.t += dt;
      const k = Math.exp(-dt * (b.tide ? 0.8 : 5));
      b.vx *= k;
      b.vy *= k;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.t < b.dur) continue;
      b.on = false;
      live--;
      if (b.tide) {
        if (isOnScreen(camera, b.x, b.y, 10)) particles.spawn({ kind: 'ring', x: b.x, y: b.y, size: 5, endSize: 17, life: 0.4, color: '#d6eeff', width: 1.8 });
        continue;
      }
      pop(b.kind, b.x, b.y - (b.flat ? 6 : MB_BODY[b.kind][0] * b.s + b.lift * b.t * (1 - (b.t / b.dur) * 0.5)), b.s * (b.flat ? 0.8 : 1), b.busy);
    }
  }

  function draw() {
    if (!live) return;
    for (const b of slots) {
      if (!b.on) continue;
      const body = klBody(b.kind);
      const k = clamp(b.t / b.dur, 0, 1);
      if (b.tide) {
        // 물 위로 나온 만큼만 보이고, 뱅글 돌며 작아지고 가라앉는다
        const size = b.s * (1 - 0.34 * k);
        const dip = 6 + 26 * k * k;
        ctx.save();
        ctx.beginPath();
        ctx.rect(b.x - 70, b.y - 110, 140, 112);
        ctx.clip();
        ctx.translate(b.x, b.y - body.mid * size + dip * b.s + Math.sin(b.t * 9 + b.x) * 2);
        ctx.rotate(b.spin * b.t + Math.sin(b.t * 7) * 0.2);
        ctx.scale(b.flip * size, size);
        ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        ctx.drawImage(body.plain, -body.w / 2, body.mid - body.foot, body.w, body.h);
        ctx.restore();
        continue;
      }
      const first = Math.max(0, 1 - b.t / 0.06);
      const s = b.s * (1 - 0.3 * k * k);
      // 하얀 것은 처음 두 프레임뿐: 그 뒤는 제 색으로 날아간다(뿌연 유령처럼 보이지 않게)
      const white = b.t < 0.034 ? 0.94 : Math.max(0, 0.94 - (b.t - 0.034) / 0.045);
      ctx.save();
      if (b.flat) {
        const q = Math.min(1, b.t / 0.045);
        ctx.translate(b.x, b.y);
        ctx.scale(b.flip * b.s * (1 + 0.3 * q), b.s * (1 - 0.62 * q));
        ctx.globalAlpha = k > 0.45 ? (1 - k) / 0.55 : 1;
        ctx.drawImage(body.plain, -body.w / 2, -body.foot, body.w, body.h);
        ctx.globalAlpha *= white;
        if (white > 0.02) ctx.drawImage(body.white, -body.w / 2, -body.foot, body.w, body.h);
        ctx.restore();
        continue;
      }
      if (b.cut) { // 위아래 반쪽이 저마다 돌며 벌어진다
        const art = white > 0.3 ? body.white : body.plain;
        const half = art.height / 2;
        const lean = b.flip * 0.32;
        for (const q of [-1, 1]) {
          ctx.save();
          ctx.translate(b.x - q * lean * 26 * k, b.y - body.mid * b.s - b.lift * 0.5 * b.t + q * (3 + 24 * k) * b.s);
          ctx.rotate(lean + q * b.t * 5.4);
          ctx.scale(b.flip * s, s);
          ctx.globalAlpha = k > 0.55 ? (1 - k) / 0.45 : 1;
          ctx.drawImage(art, 0, q < 0 ? 0 : half, art.width, half, -body.w / 2, body.mid - body.foot + (q < 0 ? 0 : body.h / 2), body.w, body.h / 2);
          ctx.restore();
        }
        ctx.restore();
        continue;
      }
      ctx.translate(b.x, b.y - body.mid * b.s - b.lift * b.t * (1 - k * 0.5));
      ctx.rotate(b.spin * b.t);
      ctx.scale(b.flip * s * (1 + 0.24 * first), s * (1 - 0.2 * first));
      ctx.drawImage(body.plain, -body.w / 2, body.mid - body.foot, body.w, body.h);
      ctx.globalAlpha = white;
      if (white > 0.02) ctx.drawImage(body.white, -body.w / 2, body.mid - body.foot, body.w, body.h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // 판이 열리기 전에 한 종류씩 굽는다. 남은 일이 있으면 true
  const kinds = Object.keys(VX_KILL);
  let warmed = 0;
  function warmup() {
    if (warmed >= kinds.length) return false;
    klBody(kinds[warmed++]);
    return warmed < kinds.length;
  }

  function reset() {
    for (const b of slots) b.on = false;
    live = 0;
  }

  return { feel, fling, update, draw, warmup, reset, count: () => live };
}
