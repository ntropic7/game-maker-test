// 풀링한 입자: 처치 불씨, 빛 조각 반짝임, 충격파 고리, 떠오르는 글자. 할당 없이 재사용해 모바일 GC 끊김을 막는다.
// v0.29: 불티 · 고리 · 연기 · 파편을 모두 빛 더하기 대신 제 색의 모양으로 그린다(vfxArt.js와 같은 결). 더하기는 번짐(glow)에만 쓴다.
import { TAU } from '../core/math.js';
import { itHeartSprite } from './itemArt.js';
import { vxBand, vxBoomAlpha, vxBoomStep, vxHitFrames, vxIsBoom, vxPuffFrames } from './vfxArt.js';

const glowCache = new Map();

// 색별 방사형 빛 스프라이트를 한 번만 만들어 두고 drawImage로 재사용한다.
const glowCache64 = new Map(); // 기본 크기(64)는 문자열 키를 만들지 않고 색으로 바로 찾는다(입자마다 매 프레임 부르는 경로)
export function glowSprite(color, size = 64) {
  if (color.length === 9) color = color.slice(0, 7); // 각성한 무기의 색(#rrggbbff): 번짐은 그 속성 색 그대로
  if (size === 64) {
    const hit = glowCache64.get(color);
    if (hit) return hit;
  }
  const key = `${color}:${size}`;
  if (glowCache.has(key)) return glowCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, color);
  gradient.addColorStop(0.35, color.length === 7 ? `${color}88` : color);
  gradient.addColorStop(1, color.length === 7 ? `${color}00` : 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  glowCache.set(key, canvas);
  if (size === 64) glowCache64.set(color, canvas);
  return canvas;
}

export function createParticles(capacity = 1800) {
  const pool = Array.from({ length: capacity }, () => ({ active: false }));
  let cursor = 0;
  let alive = 0;

  // 고리는 한 자리에 하나: 거의 같은 때 같은 곳에서 여러 연출이 저마다 고리를 띄우면 과녁처럼 겹친다. 큰 것만 남긴다
  const recentRings = [];
  function ringTwin(options) {
    const reach = Math.max(options.size ?? 3, options.endSize ?? 0);
    for (let i = recentRings.length - 1; i >= 0; i--) {
      const old = recentRings[i];
      if (!old.active || old.kind !== 'ring' || old.life > 0.24) { recentRings.splice(i, 1); continue; }
      if ((old.x - options.x) ** 2 + (old.y - options.y) ** 2 > 60 * 60) continue;
      if (Math.max(old.size, old.endSize) >= reach) return old;
      old.active = false; // 새 고리가 더 크다: 앞의 것을 걷는다
      alive--;
      recentRings.splice(i, 1);
    }
    return null;
  }

  function spawn(options) {
    if (options.kind === 'ring' && !options.delay) {
      const twin = ringTwin(options);
      if (twin) return twin;
    }
    // 가장 오래된 슬롯부터 덮어써서 폭발이 몰려도 상한을 넘지 않는다.
    const particle = pool[cursor];
    cursor = (cursor + 1) % capacity;
    if (!particle.active) alive++;
    particle.active = true;
    const heart = options.text === '♥'; // 게임 글꼴에 없는 글자라 기기마다 다르게 나온다 → 그림으로 띄운다
    particle.kind = heart ? 'image' : options.kind || 'dot';
    particle.x = options.x;
    particle.y = options.y;
    particle.vx = options.vx || 0;
    particle.vy = options.vy || 0;
    particle.life = 0;
    particle.max = options.life || 0.6;
    particle.size = (options.size ?? 3) * (heart ? 0.66 : 1);
    // 글자는 기본으로 크기를 유지한다(줄어들면 읽기 어렵다).
    particle.endSize = heart ? particle.size * 0.8 : options.endSize ?? (options.kind === 'text' || options.kind === 'anim' ? particle.size : 0);
    particle.color = options.color || '#ffd27a';
    particle.alpha = options.alpha ?? 1;
    particle.drag = options.drag ?? 2.5;
    particle.gravity = options.gravity || 0;
    particle.additive = options.additive ?? true;
    particle.text = options.text || '';
    particle.lift = options.lift ?? (particle.kind === 'text' ? 18 : 0); // 처음에 톡 떠오르는 높이(글자 옆에 붙는 그림은 같은 값을 준다)
    particle.font = options.font || 800;
    particle.width = options.width || 2;
    particle.rotation = options.rotation || 0;
    particle.spin = options.spin || 0;
    particle.delay = options.delay || 0;
    // 연기 색 'rgba(r,g,b,a)'의 a: 0.35~0.6이 보통이다. 송이는 테가 있어 더 진하게 그린다
    particle.haze = particle.kind === 'smoke' && particle.color[0] === 'r' ? Math.min(1, (parseFloat(particle.color.slice(particle.color.lastIndexOf(',') + 1)) || 0.5) * 1.7) : 1;
    particle.image = heart ? itHeartSprite() : options.image || null; // kind 'image': 미리 구운 캔버스(별·음표)를 그대로 그린다
    if (particle.kind === 'ring' && !particle.delay) recentRings.push(particle);
    particle.frames = options.frames || null; // kind 'anim': 미리 구운 프레임 묶음을 수명 동안 차례로 넘긴다(vfxArt.js)
    return particle;
  }

  function burst(x, y, count, options) {
    for (let i = 0; i < count; i++) {
      const angle = (options.angle ?? 0) + (options.spread ?? TAU) * (Math.random() - 0.5) + (options.spread === undefined ? Math.random() * TAU : 0);
      const speed = (options.speed || 120) * (0.35 + Math.random() * 0.65);
      spawn({
        ...options,
        x: x + (Math.random() - 0.5) * (options.jitter || 0),
        y: y + (Math.random() - 0.5) * (options.jitter || 0),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: (options.life || 0.6) * (0.7 + Math.random() * 0.6),
        size: (options.size ?? 3) * (0.7 + Math.random() * 0.6),
      });
    }
  }

  function update(dt) {
    hitsThisFrame = 0;
    for (const p of pool) {
      if (!p.active) continue;
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.life += dt;
      if (p.life >= p.max) { p.active = false; alive--; continue; }
      const drag = Math.exp(-p.drag * dt);
      p.vx *= drag;
      p.vy = p.vy * drag + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.spin * dt;
    }
  }

  // layer: 'under'(그림자·연기) 또는 'over'(빛·글자). 카메라 변환이 적용된 ctx에 그린다.
  function draw(ctx, layer) {
    for (const p of pool) {
      if (!p.active || p.delay > 0) continue;
      const isOver = p.kind !== 'smoke' && p.kind !== 'decal';
      if ((layer === 'over') !== isOver) continue;
      const t = p.life / p.max;
      const size = p.size + (p.endSize - p.size) * t;
      const alpha = p.alpha * (p.kind === 'text' ? (t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25) : 1 - t * t);
      if (alpha <= 0.01 || size <= 0.05) continue;
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = p.additive && (p.kind === 'glow' || p.kind === 'dot') ? 'screen' : 'source-over';
      if (p.kind === 'glow') {
        ctx.globalAlpha = alpha * 0.66;
        const sprite = glowSprite(p.color);
        ctx.drawImage(sprite, p.x - size, p.y - size, size * 2, size * 2);
      } else if (p.kind === 'spark') {
        // 날아가는 쪽이 도톰하고 꼬리가 뾰족한 쐐기(가는 선은 밝은 땅에서 묻힌다)
        const v = Math.hypot(p.vx, p.vy);
        if (v < 1) continue;
        const nx = p.vx / v;
        const ny = p.vy / v;
        const w = Math.max(0.7, size * 0.62);
        const tail = Math.min(26, v * 0.052 + w);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(p.x + nx * w * 1.5, p.y + ny * w * 1.5);
        ctx.lineTo(p.x - ny * w, p.y + nx * w);
        ctx.lineTo(p.x - nx * tail, p.y - ny * tail);
        ctx.lineTo(p.x + ny * w, p.y - nx * w);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'ring') {
        ctx.globalAlpha = 1;
        vxBand(ctx, p.x, p.y, size, p.width * (1 - t * 0.7) * 1.2, p.color, alpha * 0.9);
      } else if (p.kind === 'anim') {
        const frames = p.frames;
        if (!frames) continue;
        const boom = vxIsBoom(frames); // 터짐 그림은 제 빠르기로 넘긴다(vfxArt.vxBoomStep)
        const at = boom ? vxBoomStep(t, frames.length) : Math.min(frames.length - 1, Math.floor(t * frames.length));
        const image = frames[at];
        ctx.globalAlpha = p.alpha * (boom ? vxBoomAlpha(at, frames.length) : 1);
        if (p.rotation) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.drawImage(image, -size, -size, size * 2, size * 2);
          ctx.restore();
        } else ctx.drawImage(image, p.x - size, p.y - size, size * 2, size * 2);
      } else if (p.kind === 'smoke') {
        // 연기는 부풀었다 파먹히며 사라지는 송이(vxPuffFrames). 색 문자열의 진하기는 옅은 연기일수록 옅게만 쓴다
        const frames = vxPuffFrames(p.color);
        const top = Math.max(p.size, p.endSize);
        const puff = (top > 18 ? 18 + (top - 18) * 0.55 : top) * 1.3 * (0.7 + 0.3 * t);
        ctx.globalAlpha = Math.min(0.92, p.alpha * p.haze);
        ctx.drawImage(frames[Math.min(5, Math.floor(t * 6))], p.x - puff, p.y - puff, puff * 2, puff * 2);
      } else if (p.kind === 'text') {
        ctx.font = `${p.font} ${size}px Afterlight, "Noto Sans KR", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(2, size * 0.22);
        ctx.strokeStyle = 'rgba(14,10,24,0.85)';
        const lift = -p.lift * Math.min(1, t * 3);
        ctx.strokeText(p.text, p.x, p.y + lift);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y + lift);
      } else if (p.kind === 'image') {
        if (p.image) ctx.drawImage(p.image, p.x - size, p.y - size - p.lift * Math.min(1, t * 3), size * 2, size * 2);
      } else if (p.kind === 'shard') {
        // 두 면이 보이는 조각: 어두운 테 → 제 색 → 밝은 반쪽
        const c = Math.cos(p.rotation) * size;
        const n = Math.sin(p.rotation) * size;
        const chip = k => {
          ctx.beginPath();
          ctx.moveTo(p.x + n * k, p.y - c * k);
          ctx.lineTo(p.x + c * 0.62 * k, p.y + n * 0.62 * k);
          ctx.lineTo(p.x - n * k, p.y + c * k);
          ctx.lineTo(p.x - c * 0.62 * k, p.y - n * 0.62 * k);
          ctx.closePath();
          ctx.fill();
        };
        ctx.fillStyle = '#1a0f22';
        chip(1.62);
        ctx.fillStyle = p.color;
        chip(1.12);
        ctx.globalAlpha = alpha * 0.4;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(p.x + n * 1.1, p.y - c * 1.1);
        ctx.lineTo(p.x - n * 1.1, p.y + c * 1.1);
        ctx.lineTo(p.x - c * 0.68, p.y - n * 0.68);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, size, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // 맞은 자리의 별(여러 발이 한꺼번에 맞으면 앞의 몇 개만: 별이 몹을 덮지 않게)
  let hitsThisFrame = 0;
  function hit(x, y, size = 13, color = 'light') {
    if (hitsThisFrame >= 8) return;
    hitsThisFrame++;
    spawn({ kind: 'anim', frames: vxHitFrames(color), x, y, size: size * (1.1 + Math.random() * 0.35), endSize: size * 1.35, life: 0.18, rotation: Math.random() * TAU });
  }

  return {
    spawn,
    burst,
    hit,
    update,
    draw,
    count: () => alive,
    clear() {
      for (const p of pool) p.active = false;
      alive = 0;
    },
    // 떠 있는 글자만 지운다(새벽이 오면 "기절! 지금 공격" 같은 전투 글자가 남지 않게).
    clearTexts() {
      for (const p of pool) {
        if (p.active && p.kind === 'text') {
          p.active = false;
          alive--;
        }
      }
    },
  };
}
