// 장소의 공기: 반딧불, 불씨 열매·버섯의 은은한 빛, 떠오르는 불티, 보스 격파 뒤 내리는 재.
// 위치는 고정 시드로 정하고 움직임은 시간의 사인 함수라 상태를 저장하지 않는다(할당 없음).
import { WORLD } from '../core/config.js';
import { TAU } from '../core/math.js';
import { createRng } from '../core/rng.js';
import { glowSprite } from './particles.js';
import { isOnScreen } from './camera.js';

// look(v0.13): 마을마다 공기 색을 바꾼다(떠오르는 불티 · 내리는 재).
export function createAmbience(world, look = {}) {
  const moteColor = look.mote || '#ffb45a';
  const ashColors = look.ash || ['#ffb070', '#8a8488'];
  const flyColor = look.fly || '#d8ff9a'; // 과수원은 반딧불, 갯마을은 물가의 푸른 빛
  const rng = createRng(77031);
  const flies = [];
  for (let i = 0; i < 120; i++) { // v0.32 넓어진 마을 전체에(전에는 옛 마을 자리에만 있었다)
    flies.push({ x: rng.range(30, WORLD.width - 30), y: rng.range(40, WORLD.height - 40), ph: rng.range(0, TAU), sp: rng.range(0.4, 0.9), r: rng.range(14, 30) });
  }
  // 나무 열매 빛: 가장자리 숲을 뺀 과수원 나무만
  const fruitTrees = world.props.filter(prop => prop.kind === 'tree' && !prop.edge && prop.variant < 3);
  const mushrooms = world.props.filter(prop => prop.kind === 'mushroom');
  let emberCarry = 0;

  return {
    addLights(lighting, camera, clock, air = null) {
      if (air && air.quiet) return; // v0.32 깜깜한 밤: 주인공 둘레만 보인다
      for (const tree of fruitTrees) {
        if (!isOnScreen(camera, tree.x, tree.y - 40, 60)) continue;
        lighting.add(tree.x, tree.y - 40, 52, 0.32);
      }
      for (const m of mushrooms) {
        if (!isOnScreen(camera, m.x, m.y, 40)) continue;
        lighting.add(m.x, m.y - 4, 34, 0.45);
      }
    },
    // 조명 위에 그린다. night: 1=한밤, 0=새벽(반딧불이 사라진다)
    // air = 단계의 공기(stepLook.js air): 알갱이 색 · 떨어지는가 · 반딧불과 열매 빛을 끄는가
    drawOver(ctx, camera, clock, dt, particles, night, air = null) {
      const quiet = Boolean(air && air.quiet);
      ctx.globalCompositeOperation = 'screen';
      const fly = glowSprite(flyColor, 32);
      const warm = glowSprite('#ffae5a', 32);
      const teal = glowSprite('#5fe3c4', 32);
      if (night > 0.05 && !quiet) {
        for (const f of flies) {
          const x = f.x + Math.sin(clock * f.sp + f.ph) * f.r;
          const y = f.y + Math.sin(clock * f.sp * 1.3 + f.ph * 2) * f.r * 0.6;
          if (!isOnScreen(camera, x, y, 10)) continue;
          const blink = Math.sin(clock * 2.2 + f.ph * 3);
          if (blink < -0.2) continue;
          ctx.globalAlpha = (0.35 + blink * 0.6) * night;
          ctx.drawImage(fly, x - 5, y - 5, 10, 10);
        }
      }
      for (const tree of quiet ? [] : fruitTrees) {
        if (!isOnScreen(camera, tree.x, tree.y - 40, 50)) continue;
        ctx.globalAlpha = 0.28 + Math.sin(clock * 1.3 + tree.x) * 0.06;
        ctx.drawImage(warm, tree.x - 26, tree.y - 70, 52, 52);
      }
      for (const m of quiet ? [] : mushrooms) {
        if (!isOnScreen(camera, m.x, m.y, 30)) continue;
        ctx.globalAlpha = 0.4 + Math.sin(clock * 1.7 + m.x) * 0.12;
        ctx.drawImage(teal, m.x - 12, m.y - 16, 24, 24);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      // 바닥에서 천천히 떠오르는 불티(초당 약 4개)
      const tone = air && air.mote !== undefined ? air.mote : moteColor;
      const fall = (air && air.fall) || 0;
      emberCarry += dt * (fall ? 9 : 4) * night;
      if (!tone) emberCarry = 0;
      while (emberCarry >= 1) {
        emberCarry -= 1;
        particles.spawn({
          kind: 'dot', x: camera.x + (Math.random() - 0.5) * camera.viewW, y: camera.y + (fall ? Math.random() - 0.6 : Math.random() * 0.5) * camera.viewH,
          vx: (Math.random() - 0.5) * 10, vy: fall ? 26 * fall + Math.random() * 20 * fall : -18 - Math.random() * 14, drag: 0.2, size: 1.1 + Math.random() * 0.8, life: 2.6, color: tone, alpha: 0.8,
        });
      }
    },
    // 보스 격파 뒤: 어둠이 재가 되어 화면 위에서 흩날려 내린다. timer는 남은 초.
    ashFall(particles, camera, timer) {
      const rate = Math.min(1, timer / 3) * 3;
      for (let i = 0; i < rate; i++) {
        if (Math.random() > 0.8) continue;
        particles.spawn({
          kind: 'shard', x: camera.x + (Math.random() - 0.5) * camera.viewW * 1.1, y: camera.y - camera.viewH / 2 + Math.random() * 60,
          vx: 14 + Math.random() * 20, vy: 40 + Math.random() * 30, drag: 0.3, gravity: 6, size: 1.4 + Math.random() * 1.4,
          life: 3.2, color: Math.random() < 0.2 ? ashColors[0] : ashColors[1], spin: 4, rotation: Math.random() * 3, additive: false, alpha: 0.85,
        });
      }
    },
  };
}
