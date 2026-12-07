// 새벽 연출(감정의 보상): 지평선(화면 위)부터 하늘이 따뜻해지고 어둠이 걷히며,
// 이번 밤에 구한 주민과 누리가 등대 문에서 한 명씩 나와 등대 앞에 모여 손을 흔든다.
// 판이 끝나 결과 화면이 떠도 뒤에서 계속 이어진다(렌더러 시계 기준).
// v0.13: 모이는 자리는 이 밤의 등대(state.lighthouse). 나루의 새벽 끝 예고는 먼 언덕(새벽 언덕) 위 불빛 하나.
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { glowSprite } from './particles.js';

const DAWN_RISE = 3.0; // 어둠이 다 걷히는 데 걸리는 초
const MAX_GATHER = 16;
const TEASER_W = 236; // 새벽 끝 예고(안개 나루) 그림 크기(CSS px)
const TEASER_H = 128;

// 새벽 끝 예고: 강 건너 먼 기슭의 작은 부두 등대(아직 꺼져 있다)와 잔잔한 물. 화면 좌표로 한 번만 굽는다.
// 실루엣은 검정이 아니라 새벽빛에 물든 보랏빛이라 무섭지 않고 "가 볼 곳"으로 읽힌다.
function buildTeaser(pixelRatio) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(TEASER_W * pixelRatio);
  canvas.height = Math.ceil(TEASER_H * pixelRatio);
  const c = canvas.getContext('2d');
  c.scale(pixelRatio, pixelRatio);
  c.translate(TEASER_W - 228, 4);
  const W = 210;
  // 새벽 안개 띠(왼쪽으로 갈수록 사라진다)
  // 새벽 물안개: 뒤의 나무·집을 덮어 실루엣이 깨끗한 배경 위에 서게 한다(가운데 거의 불투명 → 가장자리 투명).
  c.save();
  c.translate(W * 0.66, 62);
  c.scale(1, 0.62);
  const haze = c.createRadialGradient(0, 0, 4, 0, 0, W * 0.6);
  haze.addColorStop(0, 'rgba(255,228,200,0.96)');
  haze.addColorStop(0.5, 'rgba(255,214,182,0.8)');
  haze.addColorStop(0.8, 'rgba(255,204,168,0.35)');
  haze.addColorStop(1, 'rgba(255,200,160,0)');
  c.fillStyle = haze;
  c.fillRect(-W, -W, W * 2, W * 2);
  c.restore();
  // 먼 기슭(낮은 언덕 선)
  const shoreY = 66;
  const hill = c.createLinearGradient(20, 0, W, 0);
  hill.addColorStop(0, 'rgba(120,104,140,0)');
  hill.addColorStop(0.3, 'rgba(120,104,140,0.75)');
  hill.addColorStop(1, 'rgba(112,96,134,0.95)');
  c.fillStyle = hill;
  c.beginPath();
  c.moveTo(20, shoreY);
  c.quadraticCurveTo(60, shoreY - 7, 96, shoreY - 4);
  c.quadraticCurveTo(140, shoreY - 1, 166, shoreY - 12);
  c.quadraticCurveTo(190, shoreY - 18, W, shoreY - 14);
  c.lineTo(W, shoreY + 3);
  c.lineTo(20, shoreY + 3);
  c.closePath();
  c.fill();
  // 부두: 물 위로 뻗은 널판과 말뚝
  const tone = '#665880';
  c.fillStyle = tone;
  c.fillRect(132, shoreY - 2, 44, 3.2);
  for (const x of [134, 146, 158, 170]) c.fillRect(x, shoreY, 2, 7);
  // 부두 등대: 가늘고 작은 탑, 꺼진 등실, 뾰족 지붕. 뒤에 새벽빛 무리를 두어 눈이 먼저 간다.
  const bx = 178;
  const by = shoreY - 9;
  const halo = c.createRadialGradient(bx, by - 34, 2, bx, by - 34, 46);
  halo.addColorStop(0, 'rgba(255,236,206,0.9)');
  halo.addColorStop(0.5, 'rgba(255,214,176,0.35)');
  halo.addColorStop(1, 'rgba(255,206,170,0)');
  c.fillStyle = halo;
  c.fillRect(bx - 50, by - 84, 100, 100);
  c.fillStyle = tone;
  c.beginPath();
  c.moveTo(bx - 7, by + 6);
  c.lineTo(bx - 4.6, by - 40);
  c.lineTo(bx + 4.6, by - 40);
  c.lineTo(bx + 7, by + 6);
  c.closePath();
  c.fill();
  c.fillStyle = 'rgba(255,214,190,0.22)';
  c.fillRect(bx - 5.2, by - 26, 10.4, 2.4);
  c.fillRect(bx - 6, by - 10, 12, 2.4);
  c.fillStyle = tone;
  c.fillRect(bx - 7.5, by - 43, 15, 3);
  c.fillStyle = '#4e4466';
  c.fillRect(bx - 5, by - 53, 10, 10);
  c.fillStyle = 'rgba(255,230,210,0.18)';
  c.fillRect(bx - 3.6, by - 51.6, 7.2, 7.2);
  c.fillStyle = tone;
  c.beginPath();
  c.moveTo(bx - 7, by - 53);
  c.lineTo(bx, by - 61);
  c.lineTo(bx + 7, by - 53);
  c.closePath();
  c.fill();
  // 물: 기슭 아래 옅은 띠
  const water = c.createLinearGradient(0, shoreY + 3, 0, shoreY + 34);
  water.addColorStop(0, 'rgba(255,214,186,0.5)');
  water.addColorStop(1, 'rgba(255,214,186,0)');
  const fade = c.createLinearGradient(30, 0, W, 0);
  c.fillStyle = water;
  c.globalAlpha = 1;
  c.fillRect(30, shoreY + 3, W - 30, 31);
  c.globalCompositeOperation = 'destination-in';
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(0.25, 'rgba(0,0,0,1)');
  fade.addColorStop(1, 'rgba(0,0,0,1)');
  c.fillStyle = fade;
  c.fillRect(0, 0, W, TEASER_H);
  // 사각형 테두리가 보이지 않게 전체를 타원형으로 부드럽게 지운다(가장자리 → 투명).
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'destination-in';
  const cw = canvas.width;
  const ch = canvas.height;
  c.translate(cw * 0.64, ch * 0.5);
  c.scale(cw * 0.64, ch * 0.5);
  const mask = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(0.55, 'rgba(0,0,0,1)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = mask;
  c.fillRect(-1.2, -1.2, 2.4, 2.4);
  return canvas;
}

// 나루 새벽 끝 예고: 먼 언덕 실루엣과 그 꼭대기의 불빛 하나(아직 아무도 가 보지 않은 다음 장소). 글자 없이 그림만.
function buildHillTeaser(pixelRatio) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(TEASER_W * pixelRatio);
  canvas.height = Math.ceil(TEASER_H * pixelRatio);
  const c = canvas.getContext('2d');
  c.scale(pixelRatio, pixelRatio);
  c.translate(TEASER_W - 228, 4);
  const W = 210;
  c.save();
  c.translate(W * 0.62, 66);
  c.scale(1, 0.6);
  const haze = c.createRadialGradient(0, 0, 4, 0, 0, W * 0.6);
  haze.addColorStop(0, 'rgba(255,226,198,0.95)');
  haze.addColorStop(0.5, 'rgba(255,212,180,0.78)');
  haze.addColorStop(0.8, 'rgba(255,204,168,0.32)');
  haze.addColorStop(1, 'rgba(255,200,160,0)');
  c.fillStyle = haze;
  c.fillRect(-W, -W, W * 2, W * 2);
  c.restore();
  // 겹친 언덕 두 줄(먼 것이 옅다). 가운데 높은 언덕 꼭대기에 작은 집과 불빛 하나.
  const far = c.createLinearGradient(20, 0, W, 0);
  far.addColorStop(0, 'rgba(150,128,162,0)');
  far.addColorStop(0.3, 'rgba(150,128,162,0.6)');
  far.addColorStop(1, 'rgba(146,124,160,0.75)');
  c.fillStyle = far;
  c.beginPath();
  c.moveTo(24, 76);
  c.quadraticCurveTo(70, 58, 104, 66);
  c.quadraticCurveTo(150, 74, 196, 56);
  c.lineTo(W, 60);
  c.lineTo(W, 86);
  c.lineTo(24, 86);
  c.closePath();
  c.fill();
  const near = c.createLinearGradient(30, 0, W, 0);
  near.addColorStop(0, 'rgba(112,94,132,0)');
  near.addColorStop(0.28, 'rgba(112,94,132,0.85)');
  near.addColorStop(1, 'rgba(104,88,126,0.95)');
  c.fillStyle = near;
  const peakX = 138;
  const peakY = 34;
  c.beginPath();
  c.moveTo(30, 92);
  c.quadraticCurveTo(84, 84, 112, 52);
  c.quadraticCurveTo(peakX, peakY - 2, 162, 50);
  c.quadraticCurveTo(186, 70, W, 74);
  c.lineTo(W, 100);
  c.lineTo(30, 100);
  c.closePath();
  c.fill();
  // 꼭대기: 작은 집 실루엣과 불빛 하나
  c.fillStyle = '#5e4e78';
  c.fillRect(peakX - 7, peakY - 7, 14, 9);
  c.beginPath();
  c.moveTo(peakX - 9, peakY - 6); c.lineTo(peakX, peakY - 14); c.lineTo(peakX + 9, peakY - 6);
  c.closePath();
  c.fill();
  const halo = c.createRadialGradient(peakX + 2, peakY - 3, 0, peakX + 2, peakY - 3, 24);
  halo.addColorStop(0, 'rgba(255,224,160,0.95)');
  halo.addColorStop(0.35, 'rgba(255,200,130,0.4)');
  halo.addColorStop(1, 'rgba(255,190,120,0)');
  c.fillStyle = halo;
  c.fillRect(peakX - 24, peakY - 28, 52, 52);
  c.fillStyle = '#ffe6b0';
  c.fillRect(peakX, peakY - 4.5, 3.4, 3.4);
  // 언덕으로 오르는 작은 길(점선)
  c.strokeStyle = 'rgba(255,220,190,0.35)';
  c.lineWidth = 1;
  c.setLineDash([2, 3]);
  c.beginPath();
  c.moveTo(70, 92); c.quadraticCurveTo(110, 80, 120, 62); c.quadraticCurveTo(126, 48, peakX - 4, peakY + 2);
  c.stroke();
  c.setLineDash([]);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'destination-in';
  const cw = canvas.width;
  const ch = canvas.height;
  c.translate(cw * 0.64, ch * 0.5);
  c.scale(cw * 0.64, ch * 0.5);
  const mask = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(0.55, 'rgba(0,0,0,1)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = mask;
  c.fillRect(-1.2, -1.2, 2.4, 2.4);
  return canvas;
}

export function createDawnScene() {
  let startAt = -1;
  let teaserAt = -1;
  let teaserKind = 'ferry';
  let teaserCanvas = null;
  let teaserRatio = 0;
  let teaserBuilt = '';
  const lh = { x: 0, y: 0 };
  const figures = [];

  function start(clock, state) {
    if (startAt >= 0) return;
    startAt = clock;
    figures.length = 0;
    lh.x = state.lighthouse.x;
    lh.y = state.lighthouse.y;
    const stats = state.stats || {};
    // 이름 있는 주민: 누리가 맨 앞, 나머지는 이번 밤에 맡긴 순서
    const named = ['nuri', ...new Set((stats.namedBanked || []).filter(id => id !== 'nuri'))];
    const generic = clamp((stats.banked || 0) - named.length, 3, MAX_GATHER - named.length);
    const list = [...named.map(id => ({ named: id, variant: 0 })), ...Array.from({ length: generic }, (_, i) => ({ named: null, variant: (i * 3 + 1) % 5 }))];
    // 등대 앞 반원 두 줄. 가운데 앞자리가 누리.
    const order = list.map((_, i) => i);
    list.forEach((fig, i) => {
      const row = i < 7 ? 0 : 1;
      const inRow = row === 0 ? Math.min(7, list.length) : list.length - 7;
      const j = row === 0 ? i : i - 7;
      // 가운데부터 좌우로 번갈아 채운다
      const slot = j === 0 ? 0 : (j % 2 ? 1 : -1) * Math.ceil(j / 2);
      const spread = row === 0 ? 0.26 : 0.2;
      const a = Math.PI / 2 + slot * spread;
      const r = row === 0 ? 74 : 104;
      fig.tx = lh.x + Math.cos(a) * r * 1.25;
      fig.ty = lh.y + 8 + Math.sin(a) * r * 0.75;
      fig.appear = 0.35 + order[i] * 0.16;
      fig.id = i;
      fig.inRow = inRow;
    });
    figures.push(...list);
  }

  // 나룻배: 작은 배, 노 젓는 사공, 장대 끝 켜진 등불(희망의 신호). 물결에 따라 흔들린다.
  function drawFerry(ctx, x, y, clock, alpha) {
    const bob = Math.sin(clock * 1.7) * 1.4;
    const tilt = Math.sin(clock * 1.3) * 0.05;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.rotate(tilt);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#62567e';
    ctx.beginPath();
    ctx.moveTo(-18, -3);
    ctx.quadraticCurveTo(-14, 4, 0, 4);
    ctx.quadraticCurveTo(14, 4, 19, -4);
    ctx.lineTo(-18, -3);
    ctx.closePath();
    ctx.fill();
    // 사공(삿갓 실루엣)과 삿대
    ctx.fillRect(-3, -12, 5, 9);
    ctx.beginPath();
    ctx.moveTo(-6.5, -12);
    ctx.lineTo(-0.5, -17);
    ctx.lineTo(5.5, -12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#62567e';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(2, -9);
    ctx.lineTo(-12, 10);
    ctx.moveTo(12, -3);
    ctx.lineTo(12, -16);
    ctx.stroke();
    // 등불
    ctx.fillStyle = '#ffd27a';
    ctx.fillRect(10.4, -19.5, 3.2, 4);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * (0.75 + 0.25 * Math.sin(clock * 3.3));
    ctx.drawImage(glowSprite('#ffc870', 32), 12 - 11, -17.5 - 11, 22, 22);
    ctx.restore();
  }

  function drawTeaser(ctx, w, pixelRatio, clock) {
    const k = easeOutCubic(clamp((clock - teaserAt) / 0.8, 0, 1));
    if (k <= 0) return;
    if (!teaserCanvas || teaserRatio !== pixelRatio || teaserBuilt !== teaserKind) {
      teaserCanvas = teaserKind === 'hill' ? buildHillTeaser(pixelRatio) : buildTeaser(pixelRatio);
      teaserRatio = pixelRatio;
      teaserBuilt = teaserKind;
    }
    // 오른쪽 위 지평선(상단 HUD 두 줄 아래). 떠오르며 서서히 나타난다.
    // 캔버스 오른쪽 끝은 화면 밖까지 두고(잘린 테두리가 보이지 않게) 그림은 안쪽으로 당겨 그렸다.
    const x = w - TEASER_W + 4;
    const y = 100 + (1 - k) * 8;
    const ox = x + (TEASER_W - 228);
    ctx.globalAlpha = k;
    ctx.drawImage(teaserCanvas, x, y, TEASER_W, TEASER_H);
    // 물빛 반짝임(짧은 가로줄) — 강이 있는 나루 예고만
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#ffe8d0';
    for (let i = 0; i < (teaserKind === 'hill' ? 0 : 5); i++) {
      const sx = ox + 74 + i * 26 + Math.sin(clock * 0.9 + i) * 6;
      const sy = y + 78 + (i % 3) * 7;
      ctx.globalAlpha = k * (0.25 + 0.25 * Math.sin(clock * 2.4 + i * 1.7));
      ctx.fillRect(sx, sy, 12 - (i % 2) * 4, 1.2);
    }
    ctx.globalCompositeOperation = 'source-over';
    // 새 세 마리가 강 쪽으로 날아간다.
    ctx.strokeStyle = '#6c5e86';
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.globalAlpha = k * 0.9;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const bx = ox + 70 + i * 16 + ((clock - teaserAt) * 9) % 40;
      const by = y + 26 + (i % 2) * 7 + Math.sin(clock * 2 + i) * 1.5;
      const flap = 2.2 + Math.sin(clock * 9 + i * 2) * 1.4;
      ctx.moveTo(bx - 4, by - flap);
      ctx.quadraticCurveTo(bx - 1.5, by - 0.5, bx, by);
      ctx.quadraticCurveTo(bx + 1.5, by - 0.5, bx + 4, by - flap);
    }
    ctx.stroke();
    if (teaserKind === 'hill') {
      // 언덕 꼭대기 불빛이 숨 쉬듯 깜빡인다.
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = k * (0.55 + 0.35 * Math.sin(clock * 2.6));
      ctx.drawImage(glowSprite('#ffd890', 32), ox + 138 + 2 - 12, y + 4 + 34 - 3 - 12, 24, 24);
      ctx.globalCompositeOperation = 'source-over';
    } else {
      drawFerry(ctx, ox + 112, y + 88, clock, k);
    }
    ctx.globalAlpha = 1;
  }

  return {
    start,
    reset() { startAt = -1; teaserAt = -1; figures.length = 0; },
    active: () => startAt >= 0,
    // 새벽 끝 예고(dawnTeaser 사건)를 켠다. 결과 화면이 뜬 뒤에도 뒤에서 그대로 남는다. kind: 'ferry'(과수원) | 'hill'(나루)
    teaser(clock, kind = 'ferry') {
      if (teaserAt < 0) teaserAt = clock;
      teaserKind = kind;
    },
    // 말풍선 위치: 새벽 모임에 선 이름 있는 주민(예: 누리)의 자리
    figure(named) {
      const fig = figures.find(item => item.named === named && item.x !== undefined);
      return fig ? { x: fig.x, y: fig.y } : null;
    },
    // 0~1 진행도(어둠 걷힘)
    progress(clock) {
      if (startAt < 0) return 0;
      return easeOutCubic(clamp((clock - startAt) / DAWN_RISE, 0, 1));
    },
    collect(pushDraw, clock) {
      if (startAt < 0) return;
      const t = clock - startAt;
      for (const fig of figures) {
        const k = clamp((t - fig.appear) / 0.8, 0, 1);
        if (t < fig.appear) continue;
        const e = easeOutCubic(k);
        fig.x = lh.x + (fig.tx - lh.x) * e;
        fig.y = lh.y + 4 + (fig.ty - lh.y - 4) * e;
        fig.walking = k < 1;
        fig.alpha = Math.min(1, k * 4);
        pushDraw(fig.y, 11, fig);
      }
    },
    drawItem(ctx, sprites, fig, clock) {
      sprites.draw(ctx, 'villager', fig.x, fig.y, {
        time: clock * (fig.walking ? 1.6 : 1) + fig.id * 0.29, moving: fig.walking, named: fig.named, variant: fig.variant, lit: true,
        pose: fig.walking ? 'walk' : 'cheer', flip: fig.tx < lh.x, alpha: fig.alpha,
      });
    },
    // 하늘빛(화면 좌표): 위쪽 지평선에서 번지는 주황·금빛, 해 빛무리, 느린 빛살, 땅을 데우는 부드러운 빛
    drawSky(ctx, w, h, pixelRatio, clock, particles, camera) {
      const t = clock - startAt;
      const k = easeOutCubic(clamp(t / DAWN_RISE, 0, 1));
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, `rgba(255,150,100,${0.55 * k})`);
      g.addColorStop(0.16, `rgba(255,190,140,${0.25 * k})`);
      g.addColorStop(0.45, `rgba(255,215,170,${0.04 * k})`);
      g.addColorStop(1, 'rgba(255,225,180,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      // 해 빛무리(위쪽 가운데, 서서히 떠오른다)
      const sunY = -h * 0.08 + (1 - k) * h * 0.1;
      ctx.globalAlpha = 0.4 * k;
      ctx.drawImage(glowSprite('#ffc890', 128), w / 2 - w * 0.8, sunY - w * 0.8, w * 1.6, w * 1.6);
      // 빛살
      ctx.globalAlpha = 0.06 * k;
      ctx.fillStyle = '#ffe8c8';
      for (let i = 0; i < 7; i++) {
        const a = Math.PI / 2 + (i - 3) * 0.24 + Math.sin(clock * 0.3 + i) * 0.04;
        const len = h * 1.3;
        const wa = 0.05 + (i % 3) * 0.02;
        ctx.beginPath();
        ctx.moveTo(w / 2, sunY);
        ctx.lineTo(w / 2 + Math.cos(a - wa) * len, sunY + Math.sin(a - wa) * len);
        ctx.lineTo(w / 2 + Math.cos(a + wa) * len, sunY + Math.sin(a + wa) * len);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      // 등대 둘레에서 빛 꽃가루가 천천히 떠오른다(월드 좌표 입자)
      if (t < 12 && Math.random() < 0.6) {
        const a = Math.random() * TAU;
        const r = 40 + Math.random() * 160;
        particles.spawn({ kind: 'glow', x: lh.x + Math.cos(a) * r, y: lh.y + Math.sin(a) * r * 0.6, vx: (Math.random() - 0.5) * 8, vy: -20 - Math.random() * 20, drag: 0.2, size: 3 + Math.random() * 3, life: 2.8, color: Math.random() < 0.3 ? '#ffc0d8' : '#ffe6a0', alpha: 0.8 });
      }
      if (teaserAt >= 0) drawTeaser(ctx, w, pixelRatio, clock);
      if (camera) camera.trauma = Math.min(camera.trauma, 0.2);
    },
  };
}
