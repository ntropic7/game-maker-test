// 판 중 사건(v0.12) 연출: 반딧불 장날과 보리의 손주들.
// - 장날: 예고(130초) 동안 장터 자리에 청록 표지등, 시작(140초)부터 반딧불 고리(반딧불 32개, 상한 40)와 등불 줄, 춤추는 주민
// - 손주들: 웅크린 아이 머리 위의 따뜻한 깜빡임, 아이마다 가장자리 표시, 찾음·다 모임·집에 옴의 작은 연출
// 위치·움직임은 시간의 사인 함수라 저장할 상태가 거의 없고, 그림은 미리 구운 스프라이트만 쓴다.
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { glowSprite } from './particles.js';
import { worldToScreen, isOnScreen } from './camera.js';
import { starSprite } from './golden.js';

const FEST_FLIES = 32; // 반딧불 고리 입자 수(설계 상한 40)
const FEST_POLES = 6;
const FEST_LANTERN_COLORS = ['#e8583e', '#f2b84a', '#4fc9b0'];
const FEST_KID_COLORS = ['#f2c14e', '#5b8fd6', '#ef8fae', '#7cc47a'];

// 종이 등불(장날 등불 줄): 둥근 몸통 + 살 + 위아래 뚜껑. 색 3종.
const festLanternCache = new Map();
function festLanternSprite(color) {
  let canvas = festLanternCache.get(color);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = 30;
  canvas.height = 40;
  const c = canvas.getContext('2d');
  c.translate(15, 20);
  c.fillStyle = '#3a2a22';
  c.fillRect(-4, -15, 8, 3);
  c.fillRect(-3, 12, 6, 3);
  c.beginPath();
  c.ellipse(0, 0, 11, 13, 0, 0, TAU);
  c.fillStyle = color;
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = '#140f1f';
  c.stroke();
  const core = c.createRadialGradient(0, 1, 0, 0, 1, 10);
  core.addColorStop(0, 'rgba(255,250,220,0.95)');
  core.addColorStop(1, 'rgba(255,250,220,0)');
  c.fillStyle = core;
  c.fill();
  c.strokeStyle = 'rgba(60,30,20,0.45)';
  c.lineWidth = 1.2;
  for (const k of [-0.5, 0, 0.5]) {
    c.beginPath();
    c.ellipse(0, 0, Math.abs(11 * k) + 0.5, 13, 0, 0, TAU);
    c.stroke();
  }
  festLanternCache.set(color, canvas);
  return canvas;
}

// 세로 빛줄기 결(장날 예고 표지등). 아래가 밝고 위로 사라진다.
let festBeam = null;
function festBeamSprite() {
  if (festBeam) return festBeam;
  festBeam = document.createElement('canvas');
  festBeam.width = 32;
  festBeam.height = 128;
  const c = festBeam.getContext('2d');
  const across = c.createLinearGradient(0, 0, 32, 0);
  across.addColorStop(0, 'rgba(120,240,210,0)');
  across.addColorStop(0.5, 'rgba(170,255,230,0.9)');
  across.addColorStop(1, 'rgba(120,240,210,0)');
  c.fillStyle = across;
  c.fillRect(0, 0, 32, 128);
  c.globalCompositeOperation = 'destination-in';
  const up = c.createLinearGradient(0, 0, 0, 128);
  up.addColorStop(0, 'rgba(0,0,0,0)');
  up.addColorStop(1, 'rgba(0,0,0,1)');
  c.fillStyle = up;
  c.fillRect(0, 0, 32, 128);
  return festBeam;
}

export function createFestivalFx({ ctx, camera, particles }) {
  let clock = 0;
  // 반딧불마다 고정된 위상·속도(결정적, 할당 없음)
  const flies = Array.from({ length: FEST_FLIES }, (_, i) => ({
    base: (i / FEST_FLIES) * TAU + Math.sin(i * 12.9898) * 0.3,
    speed: (0.35 + ((i * 7) % 5) * 0.08) * (i % 3 === 0 ? -1 : 1),
    off: ((i * 37) % 17) - 8,
    ph: i * 1.7,
    warm: i % 2 === 0,
  }));
  const market = { openAt: -1, endAt: -1, x: 0, y: 0, r: 90, pulseAt: -10 };
  // 등불 줄은 장날마다 한 번 오프스크린에 구워 두고(줄·종이 등불 / 가산 빛무리 두 장) 프레임마다 drawImage 2번으로 그린다.
  const garland = { body: null, glow: null, x: NaN, y: NaN, r: 0, left: 0, top: 0, w: 0, h: 0 };
  let kidPulseAt = -10;
  const markerPulse = { market: -10, bridge: -10 };

  function reset() {
    market.openAt = -1;
    market.endAt = -1;
    market.pulseAt = -10;
    kidPulseAt = -10;
    markerPulse.market = -10;
    markerPulse.bridge = -10;
  }

  function handle(event, state) {
    const p = particles;
    switch (event.type) {
      case 'eventAnnounce':
        if (event.id === 'fogBridge') {
          // 풀린 배다리 예고(130초): 배다리 자리에 물빛 고리 세 겹
          markerPulse.bridge = clock;
          for (let i = 0; i < 3; i++) p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 14, endSize: 110, life: 0.9, color: '#9fd8e8', width: 3, delay: i * 0.3 });
          return true;
        }
        if (event.id === 'market') {
          market.pulseAt = clock;
          markerPulse.market = clock;
          for (let i = 0; i < 3; i++) p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 16, endSize: 120, life: 0.9, color: '#7fe8d0', width: 4, delay: i * 0.3 });
        } else {
          kidPulseAt = clock;
          for (const marker of state.event?.markers || []) {
            p.spawn({ kind: 'ring', x: marker.x, y: marker.y - 10, size: 10, endSize: 70, life: 0.8, color: '#ffc8a0', width: 3 });
          }
        }
        return true;
      case 'eventStart':
        if (event.id === 'fogBridge') return true; // 배다리가 풀리는 그림은 ferry.js(crossingClosed)가 그린다
        if (event.id === 'market') {
          market.openAt = clock;
          market.endAt = -1;
          market.x = event.x;
          market.y = event.y;
          market.r = event.r || 90;
          markerPulse.market = clock;
          // 반딧불이 한가운데서 터져 나와 고리로 퍼진다.
          p.burst(event.x, event.y - 20, 26, { kind: 'glow', color: '#e8ff9a', speed: 200, life: 0.9, size: 4, drag: 2.4 });
          p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 20, endSize: market.r + 30, life: 0.6, color: '#ffe08a', width: 4 });
        } else {
          kidPulseAt = clock;
          for (const villager of state.lost) {
            if (!villager.kid) continue;
            p.spawn({ kind: 'image', image: starSprite('warm', villager.variant % 6), x: villager.x, y: villager.y - 30, size: 12, endSize: 0, life: 0.6 });
          }
        }
        return true;
      case 'eventEnd':
        if (event.id === 'market' && market.openAt >= 0) {
          market.endAt = clock;
          p.burst(market.x, market.y - 20, 20, { kind: 'glow', color: '#e8ff9a', speed: 160, life: 1.2, size: 3.5, drag: 1.2, gravity: -30 });
        }
        return true;
      case 'kidFound': {
        // 찾은 수만큼 별이 머리 위에 떠오른다(글자 없이 "몇 번째"를 보여 준다).
        const count = clamp(event.index || 1, 1, 4);
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 12, size: 8, endSize: 46, life: 0.45, color: '#ffc8a0', width: 3 });
        for (let i = 0; i < count; i++) {
          p.spawn({ kind: 'image', image: starSprite('warm', i), x: event.x + (i - (count - 1) / 2) * 13, y: event.y - 44, vy: -16, drag: 0.5, size: 8, endSize: 6, life: 1.1, delay: i * 0.08 });
        }
        for (let i = 0; i < 3; i++) p.spawn({ kind: 'text', text: '♥', x: event.x + (i - 1) * 8, y: event.y - 30, vy: -34 - i * 6, size: 9, life: 0.8, color: '#ff9ab0', delay: 0.1 + i * 0.06, additive: false });
        return true;
      }
      case 'kidsAll': {
        // 손주 넷이 한 번에 돌아옴: 네 아이 색의 고리와 하트, 꽃가루
        for (let i = 0; i < 4; i++) p.spawn({ kind: 'ring', x: event.x, y: event.y - 40, size: 20, endSize: 150 + i * 30, life: 0.8, color: FEST_KID_COLORS[i], width: 4, delay: i * 0.12 });
        for (let i = 0; i < 10; i++) p.spawn({ kind: 'text', text: '♥', x: event.x + (Math.random() - 0.5) * 80, y: event.y - 60 - Math.random() * 30, vy: -40 - Math.random() * 30, size: 10 + (i % 3) * 2, life: 1.3, color: i % 2 ? '#ff9ab0' : '#ffc0d0', delay: i * 0.05, additive: false });
        for (let i = 0; i < 4; i++) p.burst(event.x, event.y - 80, 8, { kind: 'shard', color: FEST_KID_COLORS[i], speed: 300, life: 1.2, size: 3, gravity: 220, spin: 9, drag: 1.4, additive: false });
        return true;
      }
      case 'kidHome':
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 12, size: 8, endSize: 40, life: 0.5, color: '#ffc8a0', width: 3 });
        for (let i = 0; i < 3; i++) p.spawn({ kind: 'text', text: '♥', x: event.x + (i - 1) * 8, y: event.y - 28, vy: -30 - i * 5, size: 9, life: 0.8, color: '#ff9ab0', delay: i * 0.08, additive: false });
        return true;
      default:
        return false;
    }
  }

  // 장날 고리가 펼쳐진 정도(0~1): 시작 0.6초에 펼쳐지고, 끝나면 1초 동안 흩어진다.
  function marketOpen() {
    if (market.openAt < 0) return 0;
    const open = easeOutCubic(clamp((clock - market.openAt) / 0.6, 0, 1));
    if (market.endAt < 0) return open;
    return open * clamp(1 - (clock - market.endAt) / 1, 0, 1);
  }

  function update(dt, state) {
    clock += dt;
    const event = state.event;
    // 사건 화면을 놓친 경우(빨리 감기 등)에도 상태에 맞춰 고리를 연다.
    if (event && event.id === 'market' && event.stage === 'active' && market.openAt < 0) {
      market.openAt = clock;
      market.x = event.x;
      market.y = event.y;
      market.r = event.r || 90;
    }
    if (market.endAt >= 0 && clock - market.endAt > 1.2) {
      market.openAt = -1;
      market.endAt = -1;
    }
    // 집으로 걷는 손주: 발자국 반짝임
    if (event && event.id === 'grandkids' && event.stage === 'done' && Math.random() < dt * 6) {
      for (const villager of state.lost) {
        if (villager.status !== 'homing' || !isOnScreen(camera, villager.x, villager.y, 20)) continue;
        particles.spawn({ kind: 'dot', x: villager.x, y: villager.y - 2, size: 1.6, life: 0.7, color: '#ffd8a8', alpha: 0.8 });
      }
    }
  }

  // 장날 기둥(깊이 정렬 대상): 고리 바깥 반경에 6개
  function collect(pushDraw, state) {
    const open = marketOpen();
    if (open <= 0) return;
    const R = market.r + 22;
    for (let i = 0; i < FEST_POLES; i++) {
      const a = (i / FEST_POLES) * TAU + 0.3;
      const x = market.x + Math.cos(a) * R;
      const y = market.y + Math.sin(a) * R;
      if (!isOnScreen(camera, x, y - 30, 60)) continue;
      pushDraw(y, 12, null, i, open);
    }
  }

  function drawItem(sprites, item) {
    const i = item.a;
    const open = item.b;
    const R = market.r + 22;
    const a = (i / FEST_POLES) * TAU + 0.3;
    sprites.draw(ctx, 'marketPole', market.x + Math.cos(a) * R, market.y + Math.sin(a) * R, { variant: i, scale: 0.4 + 0.6 * open, alpha: open });
  }

  function addLights(lighting, state) {
    // 장날 고리 자체에는 빛을 더하지 않는다: 춤추는 주민 8명이 각자 등불 빛을 갖고 있어 고리 안이 이미 밝고,
    // 큰 빛 하나를 더하면 조명 합성 비용만 늘어난다(측정 약 0.4ms). 등불 줄·반딧불은 조명 위에 그려 밝게 보인다.
    const event = state.event;
    if (event && event.id === 'market' && event.stage === 'announce') {
      const pulse = 0.7 + 0.3 * Math.sin(clock * 5);
      lighting.add(event.x, event.y - 20, 110, 0.85 * pulse, '#5fe3c4', 0.22 * pulse);
    }
  }

  // 조명 위: 장날 고리·등불 줄·표지등, 웅크린 손주의 깜빡임
  function drawOver(state, busy) {
    const event = state.event;
    if (event && event.id === 'market' && event.stage === 'announce' && isOnScreen(camera, event.x, event.y - 100, 200)) drawBeacon(event);
    const open = marketOpen();
    if (open > 0 && isOnScreen(camera, market.x, market.y, market.r + 160)) drawMarket(open, busy);
    if (event && event.id === 'grandkids') drawKidLights(state);
  }

  function drawBeacon(event) {
    const pulse = 0.65 + 0.35 * Math.sin(clock * 5);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55 * pulse;
    ctx.drawImage(festBeamSprite(), event.x - 22, event.y - 330, 44, 330);
    ctx.globalAlpha = 0.9 * pulse;
    ctx.drawImage(glowSprite('#7fe8d0'), event.x - 30, event.y - 30, 60, 60);
    // 땅 위 고리가 1초마다 퍼진다.
    const k = (clock * 0.9) % 1;
    ctx.globalAlpha = (1 - k) * 0.7;
    ctx.strokeStyle = '#7fe8d0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(event.x, event.y, 20 + k * 70, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  // 기둥 꼭대기를 잇는 처진 줄 + 줄마다 종이 등불 3개. 장날 자리가 정해지면 한 번만 굽는다.
  function bakeGarland(x0, y0, r) {
    const R = r + 22;
    const pad = 24;
    const px = 2; // 월드 1단위당 픽셀(폰 2배 화면 ≈ 1.8)
    garland.x = x0;
    garland.y = y0;
    garland.r = r;
    garland.left = x0 - R - pad;
    garland.top = y0 - R - 44 - pad;
    garland.w = (R + pad) * 2;
    garland.h = R * 2 + 44 + pad * 2;
    const make = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(garland.w * px);
      canvas.height = Math.ceil(garland.h * px);
      const c = canvas.getContext('2d');
      c.scale(px, px);
      c.translate(-garland.left, -garland.top);
      return { canvas, c };
    };
    const body = make();
    const glow = make();
    const tops = [];
    for (let i = 0; i < FEST_POLES; i++) {
      const a = (i / FEST_POLES) * TAU + 0.3;
      tops.push({ x: x0 + Math.cos(a) * R, y: y0 + Math.sin(a) * R - 44 });
    }
    body.c.strokeStyle = 'rgba(40,26,20,0.85)';
    body.c.lineWidth = 1.2;
    body.c.beginPath();
    for (let i = 0; i < FEST_POLES; i++) {
      const a = tops[i];
      const b = tops[(i + 1) % FEST_POLES];
      body.c.moveTo(a.x, a.y);
      body.c.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + 16, b.x, b.y);
    }
    body.c.stroke();
    const halo = glowSprite('#ffd890', 32);
    for (let i = 0; i < FEST_POLES; i++) {
      const a = tops[i];
      const b = tops[(i + 1) % FEST_POLES];
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2 + 16;
      for (let j = 1; j <= 3; j++) {
        const u = j / 4;
        // 2차 곡선 위의 점(처짐 포함)
        const lx = (1 - u) * (1 - u) * a.x + 2 * (1 - u) * u * cx + u * u * b.x;
        const ly = (1 - u) * (1 - u) * a.y + 2 * (1 - u) * u * cy + u * u * b.y + 5;
        glow.c.drawImage(halo, lx - 13, ly - 13, 26, 26);
        body.c.drawImage(festLanternSprite(FEST_LANTERN_COLORS[(i + j) % 3]), lx - 4, ly - 5, 8, 10.6);
      }
    }
    garland.body = body.canvas;
    garland.glow = glow.canvas;
  }

  function drawMarket(open, busy) {
    const x0 = market.x;
    const y0 = market.y;
    const r = market.r;
    const scatter = market.endAt >= 0 ? clamp((clock - market.endAt) / 1, 0, 1) : 0;
    ctx.save();
    // 등불 줄: 기둥이 다 선 뒤에 나타난다(구운 그림 2장).
    if (garland.x !== x0 || garland.y !== y0 || garland.r !== r) bakeGarland(x0, y0, r);
    const show = clamp((open - 0.5) * 2, 0, 1);
    if (show > 0) {
      ctx.globalAlpha = show;
      ctx.drawImage(garland.body, garland.left, garland.top, garland.w, garland.h);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = show * (0.62 + 0.08 * Math.sin(clock * 2.3)) * (1 - busy * 0.3);
      ctx.drawImage(garland.glow, garland.left, garland.top, garland.w, garland.h);
    }
    // 반딧불 고리: 춤추는 원 둘레를 돌며 깜빡인다. 물결과 겹치면 조금 옅게.
    ctx.globalCompositeOperation = 'lighter';
    const warm = glowSprite('#ffe08a', 32);
    const green = glowSprite('#e8ff9a', 32);
    const spread = 1 + scatter * 1.6;
    for (const fly of flies) {
      const ang = fly.base + clock * fly.speed;
      const rr = (r * (0.3 + 0.7 * open) + fly.off + Math.sin(clock * 1.3 + fly.ph) * 9) * spread;
      const fx = x0 + Math.cos(ang) * rr;
      const fy = y0 + Math.sin(ang) * rr - 14 - Math.sin(clock * 2.1 + fly.ph) * 7;
      const blink = 0.6 + 0.4 * Math.sin(clock * 3.1 + fly.ph);
      ctx.globalAlpha = open * blink * (1 - busy * 0.3);
      ctx.drawImage(fly.warm ? warm : green, fx - 7, fy - 7, 14, 14);
    }
    ctx.restore();
  }

  function drawKidLights(state) {
    let any = false;
    for (const villager of state.lost) {
      if (!villager.kid || villager.status === 'homing' || villager.status === 'hiding') continue;
      if (!isOnScreen(camera, villager.x, villager.y, 30)) continue;
      if (!any) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        any = true;
      }
      // 작은 등불 신호가 깜빡인다(어둠 속에서 아이를 찾게).
      const blink = Math.max(0, Math.sin(clock * 5 + villager.id));
      ctx.globalAlpha = 0.25 + 0.75 * blink;
      ctx.drawImage(glowSprite('#ffc890', 32), villager.x - 9, villager.y - 38, 18, 18);
    }
    if (any) ctx.restore();
  }

  // 화면 가장자리 표시: 장날(청록, 북 모양)과 손주(따뜻한 색, 아이 얼굴). 화면 안에 보이면 그리지 않는다.
  function drawIndicators(state, w, h, top) {
    const event = state.event;
    if (!event || (event.stage !== 'announce' && event.stage !== 'active')) return;
    const margin = 30;
    for (const marker of event.markers) {
      const s = worldToScreen(camera, marker.x, marker.y - 14);
      if (s.x > margin && s.x < w - margin && s.y > top && s.y < h - margin) continue;
      const cx = w / 2;
      const cy = (h + top) / 2;
      const dx = s.x - cx;
      const dy = s.y - cy;
      const scale = Math.min((w / 2 - margin) / Math.abs(dx || 1e-6), ((h - top) / 2 - margin) / Math.abs(dy || 1e-6));
      const x = cx + dx * scale;
      // 위쪽 가운데는 DOM 팁 줄(약 95~140px)이 덮으므로 그 아래로 내린다.
      const y = Math.abs(x - cx) < 150 ? Math.max(cy + dy * scale, 148) : cy + dy * scale;
      const angle = Math.atan2(dy, dx);
      if (marker.kind === 'market') {
        const since = clock - markerPulse.market;
        const pop = since < 1.2 ? 1 + 0.45 * Math.sin(since * 16) * (1 - since / 1.2) : 1 + 0.08 * Math.sin(clock * 6);
        drawMarketMarker(x, y, angle, pop);
      } else if (marker.kind === 'bridge') {
        const since = clock - markerPulse.bridge;
        const pop = since < 1.2 ? 1 + 0.45 * Math.sin(since * 16) * (1 - since / 1.2) : 1 + 0.08 * Math.sin(clock * 6);
        drawBridgeMarker(x, y, angle, pop, event.stage === 'active');
      } else {
        const since = clock - kidPulseAt;
        const pop = since < 1.2 ? 1 + 0.4 * Math.sin(since * 16) * (1 - since / 1.2) : 1 + 0.06 * Math.sin(clock * 5 + marker.x);
        drawKidMarker(x, y, angle, pop);
      }
    }
  }

  function pointer(angle, dist, color) {
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(dist + 7, 0);
    ctx.lineTo(dist - 1, -5.5);
    ctx.lineTo(dist - 1, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawMarketMarker(x, y, angle, pop) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pop, pop);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.5;
    ctx.drawImage(glowSprite('#5fe3c4', 32), -22, -22, 44, 44);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    pointer(angle, 14, '#7fe8d0');
    ctx.fillStyle = '#0f2a2a';
    ctx.strokeStyle = '#7fe8d0';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, TAU);
    ctx.fill();
    ctx.stroke();
    // 북 모양: 몸통 + 윗면 + 지그재그 줄
    ctx.fillStyle = '#e8583e';
    ctx.fillRect(-6.5, -3, 13, 8);
    ctx.fillStyle = '#fff0d8';
    ctx.beginPath();
    ctx.ellipse(0, -3, 6.5, 2.4, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#ffd45a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-6, 0.5); ctx.lineTo(-3, 4.5); ctx.lineTo(0, 0.5); ctx.lineTo(3, 4.5); ctx.lineTo(6, 0.5);
    ctx.stroke();
    ctx.restore();
  }

  // 풀린 배다리 표시: 물빛 원 안에 작은 배 두 척(풀렸으면 사이가 벌어지고 판자가 없다)
  function drawBridgeMarker(x, y, angle, pop, loose) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pop, pop);
    pointer(angle, 14, '#9fd8e8');
    ctx.fillStyle = '#0f2a36';
    ctx.strokeStyle = '#9fd8e8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, TAU);
    ctx.fill();
    ctx.stroke();
    const gap = loose ? 3.2 : 0;
    ctx.fillStyle = '#c8955a';
    for (const [dx, dy] of [[-gap, -3.4], [gap, 3.4]]) {
      ctx.beginPath();
      ctx.ellipse(dx, dy, 7.6, 2.4, 0, 0, TAU);
      ctx.fill();
    }
    if (!loose) {
      ctx.fillStyle = '#ffe2a8';
      ctx.fillRect(-1.6, -6.6, 3.2, 13.2);
    } else {
      ctx.strokeStyle = '#ff9a8a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-4, -8); ctx.lineTo(4, 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawKidMarker(x, y, angle, pop) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pop, pop);
    pointer(angle, 11, '#ffc8a0');
    ctx.fillStyle = '#ffc8a0';
    ctx.strokeStyle = 'rgba(40,20,20,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, TAU);
    ctx.fill();
    ctx.stroke();
    // 아이 얼굴: 머리 + 눈 + 붉은 목도리
    ctx.fillStyle = '#f6cba3';
    ctx.beginPath();
    ctx.arc(0, -1, 5.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#5a3a28';
    ctx.beginPath();
    ctx.arc(0, -2.4, 5.4, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = '#241a2c';
    ctx.fillRect(-2.4, -0.6, 1.3, 1.6);
    ctx.fillRect(1.1, -0.6, 1.3, 1.6);
    ctx.fillStyle = '#d9483a';
    ctx.fillRect(-4, 4, 8, 2.2);
    ctx.restore();
  }

  // 장날 등불 줄을 예고 때 미리 굽는다(렌더러의 미리 굽기 대기열이 부른다). 시작 때 같은 자리·반경이면 다시 굽지 않는다.
  function prebake(event, r) {
    if (!event || event.id !== 'market' || !(event.x > 0)) return;
    if (garland.x !== event.x || garland.y !== event.y || garland.r !== r) bakeGarland(event.x, event.y, r);
  }

  return { reset, handle, update, collect, drawItem, addLights, drawOver, drawIndicators, marketOpen, prebake };
}
