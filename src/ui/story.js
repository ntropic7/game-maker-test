// v0.26 줄거리, v0.27 다시 씀(설계 docs/design/afterlight-v027-embers.md §2). 오너 테스트 #7: "스토리라인은 어느정도 봤는데 아직 이해가
// 되진 않아. 보스몹들이 왜 그 몹이어야 하지?" → 이야기를 한 줄기로 묶는다: 등대 불씨가 셋으로 깨졌다 → 셋이 하나씩 삼키고 커졌다(보스) →
// 되찾으면 아침. 글보다 그림이 먼저 말하게 장마다 짧은 움직임이 되풀이된다. 처음 켰을 때(또는 이야기가 바뀐 뒤) 한 번, 그 뒤로는 "이야기" 단추.
// 그림은 판 안 그림(sprites.js 정의 · bossArt.js)을 캔버스에 직접 그린다(새 그림 파일 없음).
// 저장: 본 적 있음(UI_STORY_KEY)은 프로필과 따로 둔다(프로필 정규화가 모르는 칸을 지운다, meetCards와 같은 까닭).
import { spriteSpec } from '../render/sprites.js';
import { glowSprite } from '../render/particles.js';
import { baPose, drawBossBody, drawBossGlow } from '../render/bossArt.js';
import { bsDrawEmber } from '../render/bossStage.js';
import { TAU, clamp, lerp, easeInCubic, easeOutCubic, easeInOutSine } from '../core/math.js';

export const UI_STORY_KEY = 'afterlight-story-v2'; // v0.27 이야기가 바뀌었으니 예전에 본 사람에게도 한 번 더
export const UI_STORY_PAGES = Object.freeze([
  Object.freeze({ scene: 'ember', text: '과수원 마을 등대에는 밤새 꺼지지 않는 큰 불씨가 있었어요.' }),
  Object.freeze({ scene: 'crash', text: '어느 밤, 불빛에 홀린 장수풍뎅이가 등대를 들이받았어요. 불씨는 세 조각으로 깨졌어요.' }),
  Object.freeze({ scene: 'swallow', text: '밤송이, 거미, 장수풍뎅이가 한 조각씩 삼켰어요. 불씨를 삼킨 셋은 집채만큼 커졌어요.' }),
  Object.freeze({ scene: 'lost', text: '등대가 어두워지자 마을 사람들은 길을 잃었어요. 등대지기 누리는 장수풍뎅이에게 잡혀갔어요.' }),
  Object.freeze({ scene: 'hope', text: '사람들을 구하고 불씨 셋을 되찾으면 아침이 와요. 피오가 등불을 들고 길을 나서요.' }),
]);
export const UI_STORY_LABEL = Object.freeze({ title: '이야기', next: '다음', start: '출동', close: '닫기', skip: '건너뛰기', aria: '이야기 {i}/{n}' });
// 움직임 줄이기: 장마다 가장 많이 말하는 순간 한 장
const US_STILL = Object.freeze({ ember: 1.2, crash: 1.75, swallow: 4.2, lost: 1.2, hope: 4.6 });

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

// 보스 한 마리(판 안 보스 그림을 그대로): (x, y) 발밑, grow 0 = 작은 벌레(불씨 없음) ~ 1 = 불씨를 삼킨 큰 몸
// cold = 아직 불씨를 삼키지 않은 보통 벌레(색이 식어 있다. filter를 모르는 브라우저에서는 그냥 같은 색)
function usBoss(g, kind, x, y, s, over = {}, glow = 1, cold = 0) {
  const p = baPose({ x, y, s, ...over });
  if (cold > 0.01) g.filter = `grayscale(${(0.7 * cold).toFixed(2)}) brightness(${(1 - 0.25 * cold).toFixed(2)})`;
  drawBossBody(g, kind, p);
  if (cold > 0.01) g.filter = 'none';
  if (glow > 0.01) {
    g.save();
    g.globalAlpha *= Math.min(1, glow);
    drawBossGlow(g, kind, p, p.heat);
    g.restore();
  }
}
const usBump = (t, at, dur) => (t < at || t > at + dur ? 0 : Math.sin(((t - at) / dur) * Math.PI));
// 등대 등실 자리(등대 그림 발밑 기준)
const usLamp = (x, y, s) => ({ x, y: y - 116 * s });

// 장면 다섯(t = 흐른 초, 장마다 되풀이)
const US_SCENES = {
  // 1 밤새 꺼지지 않는 큰 불씨: 등실 안의 불씨가 숨 쉬듯 타고, 빛줄기가 마을을 훑는다
  ember(g, w, h, t) {
    usBackdrop(g, w, h, t, 0);
    const s = h / 235;
    const gx = w * 0.5;
    const gy = h * 0.92;
    const lamp = usLamp(gx, gy, s);
    // 등대 불빛 두 줄기(천천히 돈다)
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const side of [-1, 1]) {
      const a = side * (0.95 + 0.22 * Math.sin(t * 0.7)) - Math.PI / 2;
      const grad = g.createRadialGradient(lamp.x, lamp.y, 6, lamp.x, lamp.y, w * 0.62);
      grad.addColorStop(0, 'rgba(255,224,150,0.5)');
      grad.addColorStop(1, 'rgba(255,190,90,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(lamp.x, lamp.y);
      g.arc(lamp.x, lamp.y, w * 0.62, a - 0.17, a + 0.17);
      g.closePath();
      g.fill();
    }
    g.restore();
    usGlow(g, '#ffc060', lamp.x, lamp.y, 118 * s * (1 + 0.04 * Math.sin(t * 2)), 0.75);
    usTree(g, w * 0.07, h * 0.9, s * 0.85, 1);
    usTree(g, w * 0.94, h * 0.92, s * 0.85, 2);
    usSprite(g, 'house', w * 0.23, h * 0.9, s * 0.78, { variant: 1, lit: 4 });
    usSprite(g, 'house', w * 0.77, h * 0.91, s * 0.78, { variant: 2, lit: 4 }, 0, true);
    usSprite(g, 'tower', gx, gy, s);
    bsDrawEmber(g, lamp.x, lamp.y + 2 * s, 15 * s, t, 1);
    usSprite(g, 'villager', w * 0.37, h * 0.97, s * 0.8, { variant: 2, pose: 'idle', lit: 1 });
    usSprite(g, 'villager', w * 0.63, h * 0.97, s * 0.8, { named: 'nuri', pose: 'idle', lit: 1 }, 0, true);
  },
  // 2 들이받는 순간: 날아온다(0~0.9) → 쾅 → 세 조각이 흩어지고 등대가 어두워진다 → 되풀이
  crash(g, w, h, time) {
    const t = time % 4.6;
    const hit = 0.95;
    const past = t - hit;
    const shake = past > 0 ? Math.exp(-past * 5) * 7 : 0;
    g.save();
    g.translate(Math.sin(t * 70) * shake, Math.cos(t * 61) * shake);
    const dark = clamp(past / 0.8, 0, 1);
    usBackdrop(g, w, h, t, dark * 0.75);
    const s = h / 235;
    const lx = w * 0.42;
    const ly = h * 0.94;
    const lamp = usLamp(lx, ly, s);
    usTree(g, w * 0.06, h * 0.92, s * 0.85, 0);
    usTree(g, w * 0.95, h * 0.93, s * 0.85, 2);
    usGlow(g, '#ffc060', lamp.x, lamp.y, 110 * s, 0.75 * (1 - dark * 0.86));
    usSprite(g, 'tower', lx, ly, s);
    if (past < 0) bsDrawEmber(g, lamp.x, lamp.y + 2 * s, 15 * s, t, 1);
    // 장수풍뎅이: 오른쪽 위에서 날아와 부딪고 튕겨 나간다(아직 작고 불씨가 없다)
    const k = clamp(t / hit, 0, 1);
    const bx = past < 0 ? lerp(w * 1.12, lamp.x + 24 * s, easeInCubic(k)) : lamp.x + 24 * s + Math.min(past, 1.1) * w * 0.33;
    const by = past < 0 ? lerp(h * 0.16, lamp.y + 40 * s, easeInCubic(k)) : lamp.y + 40 * s - 60 * s * Math.sin(Math.min(past, 1.1) / 1.1 * Math.PI * 0.8) + Math.min(past, 1.1) ** 2 * 62 * s;
    usBoss(g, 'beetle', bx, by, 0.4 * s, { time: t * 3, mode: 'charge', k: 1, open: past < 0 ? 1 : 0.3, lean: past < 0 ? -0.5 : 0.9 * Math.min(1, past * 2), eyes: 1, heat: 0.2, shadow: 0 }, 0, 1);
    // 쾅
    if (past > 0) {
      const f = Math.exp(-past * 6);
      usGlow(g, '#fff4d0', lamp.x, lamp.y, 170 * s * (1 - f * 0.4), f);
      g.save();
      g.globalAlpha = f;
      g.strokeStyle = '#fff0c0';
      g.lineWidth = 5 * s;
      g.beginPath();
      g.arc(lamp.x, lamp.y, (20 + 260 * (1 - f)) * s, 0, TAU);
      g.stroke();
      g.restore();
      // 세 조각: 왼쪽 · 위 · 오른쪽으로
      const to = [[-0.36, 0.34, 0.5], [0.06, 0.05, 1.0], [0.5, 0.46, 0.62]];
      to.forEach(([dx, dy, up], i) => {
        const f2 = clamp(past / 1.7, 0, 1);
        const e = easeOutCubic(f2);
        for (let j = 5; j >= 0; j--) {
          const q = clamp(e - j * 0.035, 0, 1);
          const x = lamp.x + dx * w * q;
          const y = lamp.y + (dy * h * q * q - Math.sin(q * Math.PI) * h * 0.3 * up);
          if (j) usGlow(g, '#ff9a40', x, y, (13 - j * 1.6) * s, 0.4 - j * 0.05);
          else bsDrawEmber(g, x, y, 8.5 * s, t + i, 1);
        }
      });
    }
    g.restore();
  },
  // 3 한 조각씩 삼키고 커진다: 세 칸. 작은 벌레 → 불씨가 떨어진다 → 꿀꺽 → 부풀어 오른다
  swallow(g, w, h, time) {
    const t = time % 7.2;
    const cells = [
      { kind: 'kingBurr', sky: ['#1c1030', '#43203a'], big: 0.62, small: 0.22, mouth: -24 },
      { kind: 'queenSpider', sky: ['#100c2c', '#2c1c50'], big: 0.5, small: 0.17, mouth: -18 },
      { kind: 'beetle', sky: ['#220c14', '#5a2018'], big: 0.5, small: 0.18, mouth: -20 },
    ];
    const s = h / 235;
    const cw = w / 3;
    const slant = 16 * s;
    cells.forEach((cell, i) => {
      const x0 = i * cw;
      g.save();
      g.beginPath();
      g.moveTo(x0 + (i ? slant : -4), 0);
      g.lineTo(x0 + cw + (i < 2 ? slant : 4), 0);
      g.lineTo(x0 + cw + (i < 2 ? -slant : 4), h);
      g.lineTo(x0 + (i ? -slant : -4), h);
      g.closePath();
      g.clip();
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, cell.sky[0]);
      sky.addColorStop(1, cell.sky[1]);
      g.fillStyle = sky;
      g.fillRect(x0 - slant * 2, 0, cw + slant * 4, h);
      g.fillStyle = '#0c0a12';
      g.fillRect(x0 - slant * 2, h * 0.9, cw + slant * 4, h * 0.1);
      const at = 0.5 + i * 0.45; // 왼쪽부터 차례로
      const fall = clamp((t - at) / 0.7, 0, 1);
      const gulp = at + 0.7;
      const up = clamp((t - gulp - 0.15) / 0.7, 0, 1);
      const swell = up <= 0 ? 0 : 1 - Math.exp(-up * 5) * Math.cos(up * 9) * (1 - up);
      const cx = x0 + cw / 2;
      const cy = h * 0.93;
      const size = lerp(cell.small, cell.big, clamp(swell, 0, 1.15)) * s;
      const squash = 1 + 0.18 * usBump(t, gulp, 0.18);
      const lit = clamp((t - gulp) / 0.5, 0, 1);
      if (i === 1) usWeb(g, cx, h * 0.06, cw * 0.62, 0.55 - 0.3 * lit);
      if (lit > 0) usGlow(g, '#ff7a2a', cx, cy - 70 * s * swell, 100 * s * swell, 0.55);
      usBoss(g, cell.kind, cx, cy, size, { time: t + i, sx: squash, sy: 1 / squash, eyes: lit, heat: 0.75 + 0.3 * Math.sin(t * 4 + i) * lit, open: usBump(t, gulp + 0.3, 1.1) > 0.25 ? 1 : 0, mode: 'still' }, lit, 1 - lit);
      if (fall > 0 && fall < 1) bsDrawEmber(g, cx, lerp(-20 * s, cy + cell.mouth * s, easeInCubic(fall)), 8 * s, t + i, 1);
      const flash = usBump(t, gulp, 0.3);
      if (flash > 0) usGlow(g, '#fff0c0', cx, cy + cell.mouth * s, 60 * s, flash);
      g.restore();
      if (i) {
        g.strokeStyle = 'rgba(255,210,130,0.75)';
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(x0 + slant, 0);
        g.lineTo(x0 - slant, h);
        g.stroke();
      }
    });
  },
  // 4 어두워진 마을: 길 잃은 사람들, 멀어지는 장수풍뎅이의 뿔에 매달린 우리 속 누리
  lost(g, w, h, t) {
    usBackdrop(g, w, h, t, 0.85);
    const s = h / 235;
    // 불 꺼진 등대(멀리)
    usSprite(g, 'tower', w * 0.13, h * 0.8, s * 0.5);
    usGlow(g, '#ff9a40', w * 0.13, h * 0.8 - 58 * s, 13 * s, 0.25 + 0.15 * Math.sin(t * 7));
    const bx = w * 0.56 + Math.sin(t * 0.5) * 7 * s;
    const by = h * 0.83 - Math.abs(Math.sin(t * 2.2)) * 2.5 * s;
    usBoss(g, 'beetle', bx, by, 0.66 * s, { time: t, mode: 'walk', heat: 0.9 + 0.15 * Math.sin(t * 5) }, 1);
    // 큰 뿔 끝에 사슬로 매달린 우리: 몸 옆으로 크게 빼서 누리가 바로 보이게
    const hx = bx + 27 * s;
    const hy = by - 118 * s;
    const cx = bx + 74 * s + Math.sin(t * 2.3) * 5 * s;
    const cy = by - 62 * s;
    g.strokeStyle = '#120a08';
    g.lineWidth = 3.6 * s;
    g.beginPath();
    g.moveTo(hx, hy);
    g.quadraticCurveTo(hx + 34 * s, hy - 10 * s, cx, cy - 46 * s);
    g.stroke();
    g.strokeStyle = '#c79a5a';
    g.lineWidth = 1.7 * s;
    g.stroke();
    usGlow(g, '#ffb0c8', cx, cy - 20 * s, 46 * s, 0.55 + 0.1 * Math.sin(t * 3));
    usSprite(g, 'cageBack', cx, cy, s * 1.45);
    usSprite(g, 'villager', cx, cy - 3 * s, s * 1.3, { named: 'nuri', pose: 'crouch', lit: 1 });
    usSprite(g, 'cageFront', cx, cy, s * 1.45);
    usTree(g, w * 0.97, h * 0.93, s * 0.95, 2);
    // 길 잃은 사람들(머리 위 물음표 대신 웅크린 몸)
    usSprite(g, 'villager', w * 0.2, h * 0.97, s * 0.85, { variant: 1, pose: 'crouch' });
    usSprite(g, 'villager', w * 0.34, h * 0.99, s * 0.85, { variant: 3, pose: 'crouch' }, 0, true);
    usSprite(g, 'villager', w * 0.85, h * 0.99, s * 0.85, { variant: 2, pose: 'crouch' }, 0, true);
    [[0.27, 0.42], [0.43, 0.6], [0.1, 0.62]].forEach(([mx, my], i) => usMoth(g, w * mx + Math.sin(t * 1.3 + i) * 8 * s, h * my + Math.cos(t * 1.1 + i * 2) * 5 * s, s * 0.7, t, i));
  },
  // 5 불씨 셋이 하나씩 등대로 돌아가면 하늘이 밝아진다. 앞에는 등불을 든 피오와 구한 사람들
  hope(g, w, h, time) {
    const t = time % 7.4;
    const s = h / 235;
    const landed = [1.3, 2.4, 3.5].reduce((n, at) => n + clamp((t - at) / 0.35, 0, 1), 0);
    const dawn = easeInOutSine(clamp((t - 3.5) / 1.6, 0, 1)) * (1 - clamp((t - 6.9) / 0.5, 0, 1));
    usBackdrop(g, w, h, t, 0.3 * (1 - dawn));
    if (dawn > 0) {
      const sky = g.createLinearGradient(0, 0, 0, h * 0.8);
      sky.addColorStop(0, 'rgba(255,170,120,0.25)');
      sky.addColorStop(1, 'rgba(255,214,140,0.95)');
      g.save();
      g.globalAlpha = dawn * 0.85;
      g.fillStyle = sky;
      g.fillRect(0, 0, w, h * 0.76);
      g.restore();
      usGlow(g, '#ffe0a0', w * 0.3, h * 0.74, 150 * s * dawn, 0.8 * dawn);
    }
    const tx = w * 0.79;
    const ty = h * 0.88;
    const lamp = usLamp(tx, ty, s * 0.9);
    usGlow(g, '#ffc060', lamp.x, lamp.y, (22 + 34 * landed) * s, 0.3 + 0.2 * landed);
    usTree(g, w * 0.05, h * 0.9, s * 0.8, 2);
    usSprite(g, 'tower', tx, ty, s * 0.9);
    if (landed > 0) bsDrawEmber(g, lamp.x, lamp.y + 2 * s, (4 + 3.6 * landed) * s, t, 1);
    // 불씨 셋: 왼쪽 위에서 하나씩 등실로
    [[0.12, 0.2], [0.3, 0.12], [0.48, 0.2]].forEach(([ex, ey], i) => {
      const k = easeInOutSine(clamp((t - 0.5 - i * 1.1) / 0.8, 0, 1));
      if (k >= 1) return;
      const x = lerp(w * ex, lamp.x, k);
      const y = lerp(h * ey, lamp.y, k) - Math.sin(k * Math.PI) * 26 * s;
      bsDrawEmber(g, x, y + Math.sin(t * 2 + i) * 2.5 * s, 9 * s, t + i * 1.3, clamp(t / 0.3, 0, 1));
    });
    const step = Math.floor(t * 9) % 8;
    const px = w * 0.5;
    const py = h * 0.97;
    usGlow(g, '#ffe6a0', px + 10 * s, py - 30 * s, 46 * s, 0.55);
    for (let i = 3; i >= 1; i--) usSprite(g, 'villager', px - i * 32 * s, py + (i % 2) * 2 * s, s * 0.88, { variant: i, moving: true, lit: 1 }, (step + i * 2) % 8);
    usSprite(g, 'pio', px, py, s * 1.05, { moving: true }, step);
  },
};
// 거미줄(가운데 칸 위)
function usWeb(g, x, y, r, alpha) {
  g.save();
  g.globalAlpha = Math.max(0, alpha);
  g.strokeStyle = '#cfd4ff';
  g.lineWidth = 1;
  const arms = 9;
  for (let i = 0; i < arms; i++) {
    const a = (i / (arms - 1)) * Math.PI;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    g.stroke();
  }
  for (let ring = 1; ring <= 4; ring++) {
    g.beginPath();
    for (let i = 0; i < arms; i++) {
      const a = (i / (arms - 1)) * Math.PI;
      const q = (r * ring) / 4.4;
      if (i) g.quadraticCurveTo(x + Math.cos(a - 0.2) * q * 0.88, y + Math.sin(a - 0.2) * q * 0.88, x + Math.cos(a) * q, y + Math.sin(a) * q);
      else g.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    g.stroke();
  }
  g.restore();
}

export function uiStoryDraw(ctx, w, h, scene, t) {
  const draw = US_SCENES[scene] || US_SCENES.ember;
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
  let t0 = performance.now(); // 장을 넘길 때마다 처음부터(그림의 순서가 이야기다)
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
    const scene = UI_STORY_PAGES[index].scene;
    uiStoryDraw(g, w, h, scene, reducedMotion ? US_STILL[scene] : (performance.now() - t0) / 1000);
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
    t0 = performance.now();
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
