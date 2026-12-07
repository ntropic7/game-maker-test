// 풀링한 입자: 처치 불씨, 빛 조각 반짝임, 충격파 고리, 떠오르는 글자. 할당 없이 재사용해 모바일 GC 끊김을 막는다.
import { TAU } from '../core/math.js';

const glowCache = new Map();

// 색별 방사형 빛 스프라이트를 한 번만 만들어 두고 drawImage로 재사용한다.
const glowCache64 = new Map(); // 기본 크기(64)는 문자열 키를 만들지 않고 색으로 바로 찾는다(입자마다 매 프레임 부르는 경로)
export function glowSprite(color, size = 64) {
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

  function spawn(options) {
    // 가장 오래된 슬롯부터 덮어써서 폭발이 몰려도 상한을 넘지 않는다.
    const particle = pool[cursor];
    cursor = (cursor + 1) % capacity;
    if (!particle.active) alive++;
    particle.active = true;
    particle.kind = options.kind || 'dot';
    particle.x = options.x;
    particle.y = options.y;
    particle.vx = options.vx || 0;
    particle.vy = options.vy || 0;
    particle.life = 0;
    particle.max = options.life || 0.6;
    particle.size = options.size ?? 3;
    // 글자는 기본으로 크기를 유지한다(줄어들면 읽기 어렵다).
    particle.endSize = options.endSize ?? (options.kind === 'text' ? particle.size : 0);
    particle.color = options.color || '#ffd27a';
    particle.alpha = options.alpha ?? 1;
    particle.drag = options.drag ?? 2.5;
    particle.gravity = options.gravity || 0;
    particle.additive = options.additive ?? true;
    particle.text = options.text || '';
    particle.font = options.font || 800;
    particle.width = options.width || 2;
    particle.rotation = options.rotation || 0;
    particle.spin = options.spin || 0;
    particle.delay = options.delay || 0;
    particle.image = options.image || null; // kind 'image': 미리 구운 캔버스(별·음표)를 그대로 그린다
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
      ctx.globalCompositeOperation = p.additive && p.kind !== 'text' ? 'lighter' : 'source-over';
      if (p.kind === 'glow') {
        const sprite = glowSprite(p.color);
        ctx.drawImage(sprite, p.x - size, p.y - size, size * 2, size * 2);
      } else if (p.kind === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(0.6, size * 0.45);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
        ctx.stroke();
      } else if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.width * (1 - t * 0.7);
        ctx.beginPath();
        ctx.arc(p.x, p.y, size, 0, TAU);
        ctx.stroke();
      } else if (p.kind === 'pop') {
        // v0.19 처치 팡(정지 프레임 대신): 가운데 흰 원판은 빠르게 줄고 바깥 고리는 퍼진다(한 입자로 두 겹)
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.2, p.size * 0.7 * (1 - t)), 0, TAU);
        ctx.fill();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.width * (1 - t) + 0.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, size, 0, TAU);
        ctx.stroke();
      } else if (p.kind === 'text') {
        ctx.font = `${p.font} ${size}px Afterlight, "Noto Sans KR", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(2, size * 0.22);
        ctx.strokeStyle = 'rgba(14,10,24,0.85)';
        const lift = -18 * Math.min(1, t * 3);
        ctx.strokeText(p.text, p.x, p.y + lift);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y + lift);
      } else if (p.kind === 'image') {
        if (p.image) ctx.drawImage(p.image, p.x - size, p.y - size, size * 2, size * 2);
      } else if (p.kind === 'shard') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(size * 0.55, 0);
        ctx.lineTo(0, size);
        ctx.lineTo(-size * 0.55, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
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

  return {
    spawn,
    burst,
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
