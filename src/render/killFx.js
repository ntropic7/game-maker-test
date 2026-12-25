// 쓰러지는 순간(v0.30 오너 테스트 #9 "이펙트가 좀더 타격감 있으면"): 하얗게 번쩍인 몸이 맞은 쪽으로 튕겨 나가며 돌다가 솜뭉치로 펑 터진다.
// 전에는 맞은 자리에서 곧바로 가시 돋친 별로 바뀌어, 때렸다는 느낌이 없고 몹의 공격처럼 보였다.
// 규칙은 이미 죽은 몹이라 건드리지 않는다. 그림만 0.2초 더 산다.
import { TAU, clamp } from '../core/math.js';
import { MB_BODY, mbDrawWhole } from './mobArt.js';
import { VX_KILL, VX_POP_FIT, vxPopFrames, vxWhiten } from './vfxArt.js';
import { isOnScreen, punchCamera } from './camera.js';

const KL_MAX = 44; // 한꺼번에 날아가는 몸
const KL_PX = 2.2; // 굽는 배율
const KL_ALT = Object.freeze({ owl: 27 }); // 부엉이 그림은 몸 가운데가 원점이다
// 화면을 미는 큰 한 방(px). 맞은 적이 없으면 밀지 않는다
const KL_PUNCH = Object.freeze({ toolSwat: 2.6, toolMine: 2.6, toolShock: 2.4, bigStarFall: 4.2, shellBoom: 2.4, bombletBoom: 1.8, crowStomp: 2.4, meteorFall: 2.4, firePillar: 1.8, hammer: 3.2 });
const KL_HEAVY = Object.freeze({ lump: 0.42, boar: 0.5, owl: 0.75, spider: 0.7, burr: 0.8, apple: 0.85 });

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
    mbDrawWhole(g, kind, 0, 2);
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
    const [, r, color, chips] = look;
    particles.spawn({ kind: 'anim', frames: vxPopFrames(color), x, y, size: r * s * VX_POP_FIT * 0.72, endSize: r * s * VX_POP_FIT * 1.06, life: 0.3 + r * 0.002, rotation: Math.random() * TAU });
    const count = busy > 0.5 ? 2 : r > 30 ? 6 : 3;
    chips.forEach((tone, i) => particles.burst(x, y, i ? Math.ceil(count / 2) : count, { kind: 'shard', color: tone, speed: 120 + r * 3, life: 0.6, size: 1.6 + r * 0.045 * s, gravity: 380, spin: 9, drag: 1.4, additive: false }));
  }

  // from = 때린 쪽(주인공이나 등대)
  function fling(event, fromX, fromY, busy) {
    const kind = event.kind;
    if (!VX_KILL[kind] || !MB_BODY[kind]) return;
    const s = event.elite ? 1.6 : 1;
    const mid = MB_BODY[kind][0] * s;
    if (!isOnScreen(camera, event.x, event.y, 40)) return;
    if (live >= (busy > 0.5 ? 26 : KL_MAX)) {
      pop(kind, event.x, event.y - mid, s, 1);
      return;
    }
    const slot = slots.find(item => !item.on);
    if (!slot) return;
    live++;
    const dx = event.x - fromX;
    const dy = event.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    sweepN++;
    sweepX += dx / d;
    sweepY += dy / d;
    const push = (150 + Math.random() * 110) * (KL_HEAVY[kind] || 1) * (event.elite ? 0.5 : 1);
    slot.on = true;
    slot.kind = kind;
    slot.s = s;
    slot.x = event.x;
    slot.y = event.y;
    slot.vx = (dx / d) * push;
    slot.vy = (dy / d) * push * 0.8;
    slot.lift = 60 + Math.random() * 60;
    slot.spin = (dx >= 0 ? 1 : -1) * (3 + Math.random() * 5) * (KL_HEAVY[kind] || 1);
    slot.flip = dx > 0 ? -1 : 1; // 맞은 쪽을 보며 밀려난다
    slot.t = 0;
    slot.dur = 0.15 + Math.random() * 0.07;
    slot.busy = busy;
    // 때린 쪽으로 튀는 불티 두엇: 맞은 방향이 읽힌다
    const back = Math.atan2(dy, dx);
    particles.burst(event.x, event.y - mid, busy > 0.5 ? 2 : 4, { kind: 'spark', color: '#fff1c4', angle: back, spread: 1.5, speed: 330, life: 0.24, size: 2.6 });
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
    punchCamera(camera, event.x - player.x, event.y - player.y, px * (event.hits === undefined && !many ? 0.6 : 1) + Math.min(1.4, many * 0.16) + (event.clap ? 0.8 : 0));
  }
  function update(dt) {
    if (sweepN >= 4) punchCamera(camera, sweepX, sweepY, Math.min(4, 1.4 + sweepN * 0.22));
    sweepN = sweepX = sweepY = 0;
    if (!live) return;
    for (const b of slots) {
      if (!b.on) continue;
      b.t += dt;
      const k = Math.exp(-dt * 5);
      b.vx *= k;
      b.vy *= k;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.t < b.dur) continue;
      b.on = false;
      live--;
      pop(b.kind, b.x, b.y - MB_BODY[b.kind][0] * b.s - b.lift * b.t * (1 - (b.t / b.dur) * 0.5), b.s, b.busy);
    }
  }

  function draw() {
    if (!live) return;
    for (const b of slots) {
      if (!b.on) continue;
      const body = klBody(b.kind);
      const k = clamp(b.t / b.dur, 0, 1);
      const first = Math.max(0, 1 - b.t / 0.06);
      const s = b.s * (1 - 0.16 * k);
      ctx.save();
      ctx.translate(b.x, b.y - body.mid * b.s - b.lift * b.t * (1 - k * 0.5));
      ctx.rotate(b.spin * b.t);
      ctx.scale(b.flip * s * (1 + 0.24 * first), s * (1 - 0.2 * first));
      ctx.drawImage(body.plain, -body.w / 2, body.mid - body.foot, body.w, body.h);
      ctx.globalAlpha = 1 - 0.55 * k;
      ctx.drawImage(body.white, -body.w / 2, body.mid - body.foot, body.w, body.h);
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
