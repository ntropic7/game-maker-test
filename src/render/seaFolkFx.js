// v0.38 바다에 빠진 사람(갯마을). 함지박을 타고 떠서 흘러오고, 가까이 가면 줄에 묶여 내 배 뒤를 따라온다. 규칙은 core/line.js · voyage.js 그대로다.
//   한 사람 = 함지박 뒤쪽 테 → 사람 → 함지박 앞쪽 → 작은 등불 → 물결 고리. 등불이 있어 멀리서도 사람인 줄 안다.
//   줄은 배 꽁무니에서 시작해 함지박마다 늘어진다. 내 배가 다가오면 두 팔을 흔든다.
import { VOYAGE } from '../core/voyageTable.js';
import { PEN_INK } from './pen.js';
import { smTubBack, smTubFront, smTubLamp } from './seaMobArt.js';
import { VS_DECK } from './voyageShipArt.js';
import { vmPoint } from './voyageMesh.js';
import { yardFrame, yardWarm } from './voyageBake.js';

const SF_BACK = Object.freeze({ x: -26, y: -22, w: 52, h: 26 });
const SF_FRONT = Object.freeze({ x: -30, y: -14, w: 60, h: 28 });
const SF_LAMP = Object.freeze({ x: -14, y: -36, w: 40, h: 40 });
const SF_NEAR = 250; // 이 안에 내 배가 오면 손을 흔든다
const sfFront = k => g => smTubFront(g, k);

export function createSeaFolk({ ctx, sprites, water }) {
  const frames = {
    back: () => yardFrame('tub-back', SF_BACK, smTubBack, 1.2),
    front: k => yardFrame(`tub-front|${k}`, SF_FRONT, sfFront(k), 1.2),
    lamp: () => yardFrame('tub-lamp', SF_LAMP, smTubLamp),
  };
  const put = ({ canvas, box }) => ctx.drawImage(canvas, box.x, box.y, box.w, box.h);
  function warm() {
    yardWarm('tub-back', SF_BACK, smTubBack, 1.2);
    for (const k of [0, 1, 2]) yardWarm(`tub-front|${k}`, SF_FRONT, sfFront(k), 1.2);
    yardWarm('tub-lamp', SF_LAMP, smTubLamp);
  }

  const look = { time: 0, moving: false, variant: 0, named: null, lit: true, air: true, flip: false, scale: 1, pose: 'idle' };
  // 함지박에 탄 사람 하나. s = 크기, lamp = 등불을 꽂았나
  function drawTub(x, y, s, who, clock, { pose, lamp, tilt = 0 }) {
    const small = Boolean(who.kid || who.child);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(s, s);
    put(frames.back());
    look.time = clock * 1.3 + who.id * 0.37;
    look.variant = who.variant;
    look.named = who.named;
    look.flip = (who.facing || (who.id % 2 ? -1 : 1)) < 0;
    look.pose = pose;
    look.scale = small ? 0.74 : 0.92;
    sprites.draw(ctx, small ? 'kid' : 'villager', 0, small ? -3 : -1, look);
    put(frames.front(who.id % 3));
    if (lamp) {
      ctx.translate(look.flip ? 13 : -13, -7);
      if (look.flip) ctx.scale(-1, 1);
      put(frames.lamp());
    }
    ctx.restore();
    water.wadeRing(x, y + 6 * s, 21 * s, 0.92);
  }
  // 물에 떠 있는 사람
  function drawFloat(who, state, clock) {
    const bob = Math.sin(clock * 1.9 + (who.bob || 0)) * 2;
    const { player } = state;
    const near = Math.hypot(player.x - who.x, player.y - who.y) < SF_NEAR;
    const wave = near || Math.sin(clock * 1.1 + who.id * 2) > -0.1;
    const lured = who.lured ? Math.sin(clock * 7) * 0.05 : 0;
    drawTub(who.x, who.y + bob, 0.9, who, clock, { pose: wave ? 'cheer' : 'idle', lamp: true, tilt: Math.sin(clock * 1.4 + who.id) * 0.06 + lured });
  }
  // 사람인 척하는 꼬마아귀(core/voyageNight.js): 등불이 푸르스름하고 손을 흔들지 않는다
  function drawFake(foe, clock) {
    drawTub(foe.x, foe.y + Math.sin(clock * 1.9 + (foe.bob || 0)) * 1.2, 0.9, foe, clock * 0.25, { pose: 'idle', lamp: false, tilt: 0 });
  }
  // 줄에 매달린 사람
  function drawTowed(who, state, clock) {
    const bob = Math.sin(clock * 2.6 + who.id) * 1.5;
    const glad = state.t - (who.joinedAt ?? -9) < 1.1 || Math.hypot(who.x - VOYAGE.home.x, who.y - VOYAGE.home.y) < 210;
    drawTub(who.x, who.y + bob, 0.74, who, clock, { pose: glad ? 'cheer' : 'idle', lamp: who.id % 3 === 0, tilt: Math.sin(clock * 2.2 + who.id) * 0.05 });
  }
  // 줄: 배 꽁무니 → 첫 함지박 → 다음 함지박. 물에 살짝 잠겨 늘어진다
  function drawRopes(state) {
    const { line, player, voyage } = state;
    if (!line.length) return;
    const [tx, ty] = vmPoint(voyage.turn, 0, VS_DECK.tail[0], VS_DECK.tail[1]);
    for (const [w, color] of [[4.6, PEN_INK], [2.5, '#d9b27a']]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      let x = player.x + tx;
      let y = player.y + ty;
      ctx.moveTo(x, y);
      for (const who of line) {
        const d = Math.hypot(who.x - x, who.y - y);
        if (d > 260) { x = who.x; y = who.y - 3; ctx.moveTo(x, y); continue; } // 방금 줄에 붙어 멀리서 달려오는 사람
        ctx.quadraticCurveTo((x + who.x) / 2, (y + who.y) / 2 + Math.max(0, 12 - d * 0.16), who.x, who.y - 3);
        x = who.x;
        y = who.y - 3;
      }
      ctx.stroke();
    }
  }
  // 물에 뜬 상자(봉인 상자 · 떨어진 물건)의 물결
  const wadeBox = (x, y) => water.wadeRing(x, y + 2, 17, 0.9);

  function addLights(lighting, state) {
    let room = 22;
    for (const who of state.lost) {
      if (!who.afloat || room-- <= 0) continue;
      lighting.add(who.x, who.y - 14, 66, 0.92, '#ffdf9a', 0.24);
    }
    for (const who of state.line) lighting.add(who.x, who.y - 10, 50, 0.7, '#ffdf9a', 0.1);
  }
  // 깜깜한 밤에도 작은 등불이 반짝인다(어둠 위)
  function drawOver(state, clock, glow) {
    ctx.globalCompositeOperation = 'screen';
    const g = glow('#ffcf6a');
    for (const who of state.lost) {
      if (!who.afloat || who.seal) continue;
      const r = 13 + 3 * Math.sin(clock * 5 + who.id);
      const side = (who.facing || (who.id % 2 ? -1 : 1)) < 0 ? 1 : -1;
      ctx.globalAlpha = 0.8;
      ctx.drawImage(g, who.x + side * 6 - r, who.y - 22 - r, r * 2, r * 2);
    }
    const green = glow('#a8ff7a');
    for (const foe of state.enemies) {
      if (foe.phase !== 'fake' || foe.dead) continue;
      const r = 15 + 2 * Math.sin(clock * 3 + foe.id);
      ctx.globalAlpha = 0.9;
      ctx.drawImage(green, foe.x + 9 - r, foe.y - 25 - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  return { warm, drawFloat, drawFake, drawTowed, drawRopes, drawTub, wadeBox, addLights, drawOver };
}
