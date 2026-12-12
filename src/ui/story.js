// v0.26 줄거리(설계 docs/design/afterlight-v026-story-flare.md §4.1). 오너 테스트 #6: "스토리가 좀 설명이 되면 좋을 듯",
// "몹들은 왜 그렇고 보스들은 왜 그런 보스일까?" → 그림 다섯 장, 장마다 한두 문장. 처음 켰을 때 한 번(시작 화면 위에),
// 그 뒤로는 시작 화면 "이야기" 단추로 다시 본다. 그림은 판 안 그림(sprites.js 정의)을 캔버스에 직접 그린다(새 그림 파일 없음).
// 저장: 본 적 있음(UI_STORY_KEY)은 프로필과 따로 둔다(프로필 정규화가 모르는 칸을 지운다, meetCards와 같은 까닭).
import { spriteSpec } from '../render/sprites.js';
import { glowSprite } from '../render/particles.js';
import { TAU } from '../core/math.js';

export const UI_STORY_KEY = 'afterlight-story-v1';
export const UI_STORY_PAGES = Object.freeze([
  Object.freeze({ scene: 'village', text: '과수원 마을 한가운데에는 밤새 불을 밝히는 등대가 있었어요.' }),
  Object.freeze({ scene: 'taken', text: '그런데 어느 밤, 커다란 장수풍뎅이가 등대지기 누리를 붙잡아 갔어요. 등대 불은 점점 약해졌어요.' }),
  Object.freeze({ scene: 'lost', text: '불이 약해지자 과수원 벌레들이 사나워졌어요. 밖에 있던 사람들은 어둠 속에서 길을 잃었어요.' }),
  Object.freeze({ scene: 'flare', text: '나방은 불빛만 보면 몰려들어요. 하지만 등대 불이 크게 일면 그 불 속으로 뛰어들어요.' }),
  Object.freeze({ scene: 'pio', text: '피오는 등불을 들고 길을 나섰어요. 길 잃은 사람들을 등대로 데려오면 등대가 다시 밝아져요.' }),
]);
export const UI_STORY_LABEL = Object.freeze({ title: '이야기', next: '다음', start: '출동', close: '닫기', skip: '건너뛰기', aria: '이야기 {i}/{n}' });

export function uiStoryRead(store) {
  try {
    const raw = JSON.parse((store && store.getItem(UI_STORY_KEY)) || 'null');
    return Boolean(raw && raw.seen);
  } catch {
    return false;
  }
}
export function uiStoryWrite(store, seen = true) {
  try {
    store.setItem(UI_STORY_KEY, JSON.stringify({ v: 1, seen: Boolean(seen) }));
    return true;
  } catch {
    return false;
  }
}

const usEsc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

// ── 그림: 판 안 그림 하나를 발밑 (x, y)에 scale로(flip이면 좌우 반전) ──
function usSprite(g, kind, x, y, scale, opts = {}, frame = 0, flip = false) {
  const spec = spriteSpec(kind);
  if (!spec) return;
  g.save();
  g.translate(x, y);
  g.scale(spec.art * scale * (flip ? -1 : 1), spec.art * scale);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  spec.draw(g, frame, { moving: false, variant: 0, lit: 0, named: null, pose: null, white: false, skin: null, look: '', ...opts });
  g.restore();
}

function usGlow(g, color, x, y, r, alpha) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = alpha;
  g.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  g.restore();
}

// 하늘 · 별 · 땅. dim(0~1)이 크면 더 어둡다(등대 불이 약해진 장면)
function usBackdrop(g, w, h, t, dim = 0) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, dim > 0.5 ? '#06070f' : '#0b1030');
  sky.addColorStop(0.62, dim > 0.5 ? '#141022' : '#2a2148');
  sky.addColorStop(1, dim > 0.5 ? '#0c0a12' : '#1a1428');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#f4ecd8';
  for (let i = 0; i < 34; i++) {
    const x = (((i * 73 + 17) % 101) / 101) * w;
    const y = (((i * 41 + 7) % 53) / 53) * h * 0.55;
    g.globalAlpha = (0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * (0.8 + (i % 5) * 0.3) + i))) * (1 - dim * 0.4);
    g.fillRect(x, y, i % 3 === 0 ? 1.6 : 1, i % 3 === 0 ? 1.6 : 1);
  }
  g.globalAlpha = 1;
  const ground = g.createLinearGradient(0, h * 0.7, 0, h);
  ground.addColorStop(0, dim > 0.5 ? '#141810' : '#1e2a1a');
  ground.addColorStop(1, dim > 0.5 ? '#0a0c08' : '#101810');
  g.fillStyle = ground;
  g.beginPath();
  g.moveTo(0, h * 0.74);
  g.quadraticCurveTo(w * 0.3, h * 0.7, w * 0.55, h * 0.74);
  g.quadraticCurveTo(w * 0.8, h * 0.78, w, h * 0.72);
  g.lineTo(w, h);
  g.lineTo(0, h);
  g.closePath();
  g.fill();
}

// 나방 한 마리(날개 그림 + 불씨 몸 + 두 눈). trail이면 불꼬리(불로 날아드는 중)
function usMoth(g, x, y, s, t, i, trailTo = null) {
  if (trailTo) {
    const dx = trailTo.x - x;
    const dy = trailTo.y - y;
    const d = Math.hypot(dx, dy) || 1;
    for (let k = 4; k >= 1; k--) usGlow(g, '#ffa040', x - (dx / d) * k * 7 * s, y - 10 * s - (dy / d) * k * 7 * s, (14 - k * 2) * s, 0.5 - k * 0.09);
    usGlow(g, '#ffa040', x, y - 10 * s, 14 * s, 0.85);
  }
  usSprite(g, 'moth', x, y + Math.sin(t * 9 + i) * 1.5 * s, s, {}, Math.floor(t * 14 + i) % 8);
  usGlow(g, '#ff9a4a', x, y - 8 * s, 7 * s, 0.5);
  g.fillStyle = '#ffd6e8';
  g.beginPath();
  g.arc(x - 4 * s, y - 15 * s, 1.5 * s, 0, TAU);
  g.arc(x + 4 * s, y - 15 * s, 1.5 * s, 0, TAU);
  g.fill();
}

function usTree(g, x, y, s, v) {
  usSprite(g, 'tree', x, y, s, { variant: v });
}

// 장면 다섯
const US_SCENES = {
  // 1 밤새 불을 밝히는 등대와 마을
  village(g, w, h, t) {
    usBackdrop(g, w, h, t, 0);
    const gx = w * 0.5;
    const gy = h * 0.8;
    const s = h / 260;
    usGlow(g, '#ffd27a', gx, gy - 128 * s, 90 * s * (1 + 0.04 * Math.sin(t * 2)), 0.7);
    usTree(g, w * 0.07, h * 0.86, s * 0.9, 1);
    usTree(g, w * 0.94, h * 0.88, s * 0.9, 2);
    usSprite(g, 'house', w * 0.22, h * 0.84, s * 0.85, { variant: 1, lit: 4 });
    usSprite(g, 'house', w * 0.78, h * 0.85, s * 0.85, { variant: 2, lit: 4 }, 0, true);
    usSprite(g, 'tower', gx, gy, s);
    usGlow(g, '#fff0c0', gx, gy - 116 * s, 26 * s, 0.9);
    usSprite(g, 'villager', w * 0.36, h * 0.92, s * 0.9, { variant: 2, pose: 'idle', lit: 1 });
    usSprite(g, 'villager', w * 0.63, h * 0.93, s * 0.9, { named: 'nuri', pose: 'idle', lit: 1 }, 0, true);
  },
  // 2 장수풍뎅이가 누리를 붙잡아 가고, 등대 불이 약해진다
  taken(g, w, h, t) {
    usBackdrop(g, w, h, t, 0.6);
    const s = h / 260;
    const lx = w * 0.26;
    const ly = h * 0.82;
    usGlow(g, '#ffc070', lx, ly - 116 * s, 30 * s * (0.8 + 0.2 * Math.sin(t * 5)), 0.35);
    usSprite(g, 'tower', lx, ly, s);
    usTree(g, w * 0.97, h * 0.86, s * 0.9, 0);
    const bx = w * 0.7 + Math.sin(t * 0.8) * 4;
    const by = h * 0.9;
    usSprite(g, 'boss', bx, by, s * 0.95, {}, Math.floor(t * 8) % 8);
    // 등 위 우리 안의 누리(등대 반대쪽으로 데려간다)
    const cx = bx - 10 * s;
    const cy = by - 74 * s;
    usSprite(g, 'cageBack', cx, cy, s);
    usSprite(g, 'villager', cx, cy - 2 * s, s * 0.95, { named: 'nuri', pose: 'crouch' });
    usSprite(g, 'cageFront', cx, cy, s);
  },
  // 3 사나워진 벌레들, 어둠 속에서 길을 잃은 사람들
  lost(g, w, h, t) {
    usBackdrop(g, w, h, t, 0.8);
    const s = h / 260;
    usTree(g, w * 0.12, h * 0.84, s, 3);
    usTree(g, w * 0.5, h * 0.8, s * 0.95, 1);
    usTree(g, w * 0.88, h * 0.86, s, 2);
    usSprite(g, 'villager', w * 0.3, h * 0.94, s * 0.9, { variant: 1, pose: 'crouch' });
    usSprite(g, 'villager', w * 0.7, h * 0.95, s * 0.9, { variant: 3, pose: 'crouch' }, 0, true);
    const moths = [[0.2, 0.5], [0.42, 0.36], [0.6, 0.54], [0.8, 0.4], [0.5, 0.62], [0.9, 0.62]];
    moths.forEach(([mx, my], i) => usMoth(g, w * mx + Math.sin(t * 1.3 + i) * 8 * s, h * my + Math.cos(t * 1.1 + i * 2) * 5 * s, s * 0.8, t, i));
  },
  // 4 불빛에 몰려들고, 크게 인 등대 불로 뛰어드는 나방
  flare(g, w, h, t) {
    usBackdrop(g, w, h, t, 0.3);
    const s = h / 260;
    const lx = w * 0.5;
    const ly = h * 0.86;
    const lamp = { x: lx, y: ly - 116 * s };
    const pulse = 0.5 + 0.5 * Math.sin(t * 3);
    usGlow(g, '#ffb050', lamp.x, lamp.y, (110 + 16 * pulse) * s, 0.75);
    usSprite(g, 'tower', lx, ly, s);
    usGlow(g, '#fff4d0', lamp.x, lamp.y, 34 * s, 1);
    // 나방이 바깥에서 불로 날아든다(되풀이)
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.4;
      const k = (t * 0.45 + i * 0.37) % 1;
      const r = (1 - k) * Math.min(w, h) * 0.62 + 12 * s;
      const x = lamp.x + Math.cos(a) * r * 1.4;
      const y = lamp.y + Math.sin(a) * r * 0.7 + 10 * s;
      if (k > 0.94) {
        usGlow(g, '#ffd27a', lamp.x + Math.cos(a) * 14 * s, lamp.y + Math.sin(a) * 8 * s, 12 * s, 0.9);
        continue;
      }
      usMoth(g, x, y, s * 0.7, t, i, lamp);
    }
  },
  // 5 등불을 든 피오가 사람들을 데리고 등대로
  pio(g, w, h, t) {
    usBackdrop(g, w, h, t, 0.15);
    const s = h / 260;
    const tx = w * 0.86;
    const ty = h * 0.8;
    usGlow(g, '#ffd27a', tx, ty - 116 * s * 0.8, 60 * s, 0.6);
    usSprite(g, 'tower', tx, ty, s * 0.8);
    usTree(g, w * 0.06, h * 0.84, s * 0.9, 2);
    const step = Math.floor(t * 9) % 8;
    const px = w * 0.52;
    const py = h * 0.93;
    usGlow(g, '#ffe6a0', px + 10 * s, py - 30 * s, 46 * s, 0.55);
    for (let i = 3; i >= 1; i--) usSprite(g, 'villager', px - i * 34 * s, py + (i % 2) * 2 * s, s * 0.9, { variant: i, moving: true, lit: 1 }, (step + i * 2) % 8);
    usSprite(g, 'pio', px, py, s, { moving: true }, step);
  },
};

export function uiStoryDraw(ctx, w, h, scene, t) {
  const draw = US_SCENES[scene] || US_SCENES.village;
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  draw(ctx, w, h, t);
  ctx.restore();
}

export function uiStoryMarkup(index, mode) {
  const n = UI_STORY_PAGES.length;
  const page = UI_STORY_PAGES[index];
  const last = index >= n - 1;
  const next = last ? (mode === 'first' ? UI_STORY_LABEL.start : UI_STORY_LABEL.close) : UI_STORY_LABEL.next;
  const dots = UI_STORY_PAGES.map((_, i) => `<i class="${i === index ? 'on' : ''}"></i>`).join('');
  return `<div class="story-card" role="document">
      <canvas class="story-art" id="story-art" aria-hidden="true"></canvas>
      <p class="story-text" id="story-text">${usEsc(page.text)}</p>
      <div class="story-foot">
        <button class="ghost story-skip" id="story-skip" type="button"${last ? ' hidden' : ''}>${usEsc(UI_STORY_LABEL.skip)}</button>
        <span class="story-dots" aria-hidden="true">${dots}</span>
        <button class="primary story-next" id="story-next" type="button">${usEsc(next)}</button>
      </div>
    </div>`;
}

// 줄거리 판을 연다. host = 화면 루트(앱), mode = 'first'(첫 실행, 끝 단추 "출동") | 'auto'(업데이트 뒤 한 번) | 'replay'(시작 화면 단추).
// onDone(started: 끝 단추를 눌렀나)은 닫힐 때 한 번. 돌려주는 함수로 밖에서 닫는다(테스트 · 화면 바뀜).
export function uiOpenStory(host, { mode = 'replay', onDone = null, reducedMotion = false } = {}) {
  const sheet = document.createElement('section');
  sheet.className = 'story-sheet';
  sheet.id = 'story';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  host.appendChild(sheet);
  let index = 0;
  let raf = 0;
  let closed = false;
  const t0 = performance.now();
  const paint = () => {
    const canvas = sheet.querySelector('#story-art');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const px = Math.min(2, globalThis.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * px) || canvas.height !== Math.round(h * px)) {
      canvas.width = Math.round(w * px);
      canvas.height = Math.round(h * px);
    }
    const g = canvas.getContext('2d');
    if (!g) return;
    g.setTransform(px, 0, 0, px, 0, 0);
    uiStoryDraw(g, w, h, UI_STORY_PAGES[index].scene, reducedMotion ? 1.2 : (performance.now() - t0) / 1000);
  };
  const loop = () => {
    if (closed) return;
    paint();
    if (!reducedMotion) raf = requestAnimationFrame(loop);
  };
  const close = (started = false) => {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(raf);
    removeEventListener('keydown', onKey, true);
    sheet.remove();
    if (onDone) onDone(started);
  };
  const advance = () => {
    if (index >= UI_STORY_PAGES.length - 1) {
      close(true);
      return;
    }
    index += 1;
    render();
  };
  const onKey = event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close(false);
    } else if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowRight') {
      event.preventDefault();
      advance();
    }
  };
  function render() {
    sheet.setAttribute('aria-label', UI_STORY_LABEL.aria.replace('{i}', String(index + 1)).replace('{n}', String(UI_STORY_PAGES.length)));
    sheet.innerHTML = uiStoryMarkup(index, mode);
    sheet.querySelector('#story-next').addEventListener('click', event => { event.stopPropagation(); advance(); });
    sheet.querySelector('#story-skip').addEventListener('click', event => { event.stopPropagation(); close(false); });
    // 그림이나 글을 눌러도 넘어간다(엄지 하나)
    sheet.querySelector('#story-art').addEventListener('click', advance);
    sheet.querySelector('#story-text').addEventListener('click', advance);
    paint();
    sheet.querySelector('#story-next').focus({ preventScroll: true });
  }
  addEventListener('keydown', onKey, true);
  render();
  raf = requestAnimationFrame(loop);
  return close;
}
