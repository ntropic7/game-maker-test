// 금빛 귀환(v0.12) 연출. 렌더러가 레이어 순서대로 부른다.
// - 예고 원(흰 점선 → 금 실선)과 ×K 숫자, 등대 화살표의 금빛 판정
// - 금빛 귀환: 금 섬광, 하늘로 솟는 빛기둥(눈부신 귀환은 이중 기둥과 별 반짝임), 금빛 불씨
// - 진화: 별가루 탄과 별 파편, 불꼬리 혜성 꼬리, 은실 그물·묶인 적·되돌아오는 실, 소용돌이, 첫 발현 1.5초 과장 연출
// - 금빛 선물: 목도리(피오 스프라이트에 구움)와 날아가는 목도리, 쌍둥이 포신과 포구 섬광, 잠든 적의 음표와 합창
// 성능: 매 프레임 그라디언트나 오프스크린 그리기를 하지 않는다. 처음 한 번 구운 스프라이트(drawImage)와 짧은 경로만 쓴다.
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { EVOLVE } from '../core/config.js';
import { lineWeight, goldThresholds } from '../core/run.js';
import { glowSprite } from './particles.js';
import { worldToScreen, addFlash, addTrauma, isOnScreen } from './camera.js';

const GFX_GOLD = '#ffd45a';
const GFX_GOLD_DEEP = '#ffb340';
const GFX_SILVER = '#e4ecf8';

function gfxCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w));
  canvas.height = Math.max(1, Math.ceil(h));
  return canvas;
}

// 네 갈래 별(별가루 부채의 파편, 금빛 반짝임). 회전은 미리 구운 6장 중에서 고른다(매 프레임 변환 없음).
const gfxStarCache = { gold: [], silver: [], warm: [] }; // 색 → 회전 프레임 6장(문자열 키 없이 배열로: 탄마다 부르는 경로)
export function starSprite(tint = 'gold', frame = 0) {
  const frames = gfxStarCache[tint] || gfxStarCache.gold;
  let canvas = frames[frame];
  if (canvas) return canvas;
  const size = 48;
  canvas = gfxCanvas(size, size);
  const c = canvas.getContext('2d');
  const m = size / 2;
  const glow = c.createRadialGradient(m, m, 0, m, m, m);
  const halo = tint === 'silver' ? '200,220,255' : tint === 'warm' ? '255,170,90' : '255,200,90';
  glow.addColorStop(0, `rgba(${halo},0.75)`);
  glow.addColorStop(0.28, `rgba(${halo},0.28)`);
  glow.addColorStop(1, `rgba(${halo},0)`);
  c.fillStyle = glow;
  c.fillRect(0, 0, size, size);
  const turn = (frame / 6) * (Math.PI / 2);
  c.fillStyle = tint === 'silver' ? '#f4f8ff' : '#fffbe6';
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? size * 0.085 : size * 0.44;
    const a = turn - Math.PI / 2 + (i * Math.PI) / 4;
    c.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r);
  }
  c.closePath();
  c.fill();
  frames[frame] = canvas;
  return canvas;
}

// 음표(♪/♫)를 경로로 그려 둔다(글꼴에 기대지 않는다). kind 0 ♪, 1 ♫. 어둠에서도 읽히게 부드러운 빛무리를 함께 굽는다.
const gfxNoteCache = new Map();
export function noteSprite(kind = 0, color = '#e6dcff') {
  const key = `${kind}:${color}`;
  let canvas = gfxNoteCache.get(key);
  if (canvas) return canvas;
  const size = 40;
  canvas = gfxCanvas(size, size);
  const c = canvas.getContext('2d');
  const glow = c.createRadialGradient(20, 22, 0, 20, 22, 20);
  glow.addColorStop(0, 'rgba(255,240,255,0.35)');
  glow.addColorStop(1, 'rgba(255,240,255,0)');
  c.fillStyle = glow;
  c.fillRect(0, 0, size, size);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const head = (x, y) => { c.beginPath(); c.ellipse(x, y, 5.2, 3.8, -0.45, 0, TAU); };
  const path = () => {
    if (kind === 0) {
      head(15, 29);
      c.moveTo(19.6, 28); c.lineTo(19.6, 9);
      c.moveTo(19.6, 9); c.quadraticCurveTo(25, 12, 27, 18);
    } else {
      head(11, 30);
      head(26, 27);
      c.moveTo(15.6, 29); c.lineTo(15.6, 11);
      c.moveTo(30.6, 26); c.lineTo(30.6, 8);
      c.moveTo(15.6, 11); c.lineTo(30.6, 8);
    }
  };
  c.strokeStyle = 'rgba(24,14,36,0.9)';
  c.lineWidth = 5;
  path();
  c.stroke();
  if (kind === 0) { head(15, 29); c.fillStyle = 'rgba(24,14,36,0.9)'; c.fill(); } else { head(11, 30); c.fill(); head(26, 27); c.fill(); }
  c.strokeStyle = color;
  c.lineWidth = 2.2;
  path();
  c.stroke();
  c.fillStyle = color;
  if (kind === 0) { head(15, 29); c.fill(); } else { head(11, 30); c.fill(); head(26, 27); c.fill(); }
  gfxNoteCache.set(key, canvas);
  return canvas;
}

// 은실 그물 원판(반경 1 = 캔버스 반폭). 바큇살 10개 + 처진 동심 고리 4개 + 이슬 반짝임.
let gfxWeb = null;
function webSprite() {
  if (gfxWeb) return gfxWeb;
  const r = 70;
  const px = 2.2;
  const half = (r + 6) * px;
  gfxWeb = gfxCanvas(half * 2, half * 2);
  const c = gfxWeb.getContext('2d');
  c.translate(half, half);
  c.scale(px, px);
  const spokes = 10;
  const path = () => {
    c.beginPath();
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * TAU;
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    for (const k of [0.28, 0.52, 0.76, 0.98]) {
      for (let i = 0; i <= spokes; i++) {
        const a0 = (i / spokes) * TAU;
        const a1 = ((i + 1) / spokes) * TAU;
        const x0 = Math.cos(a0) * r * k;
        const y0 = Math.sin(a0) * r * k;
        const mid = (a0 + a1) / 2;
        const sag = r * k * 0.86;
        if (i === 0) c.moveTo(x0, y0);
        if (i < spokes) c.quadraticCurveTo(Math.cos(mid) * sag, Math.sin(mid) * sag, Math.cos(a1) * r * k, Math.sin(a1) * r * k);
      }
    }
  };
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(170,200,255,0.22)';
  c.lineWidth = 4.2;
  path();
  c.stroke();
  c.strokeStyle = 'rgba(16,20,36,0.45)';
  c.lineWidth = 2;
  path();
  c.stroke();
  c.strokeStyle = GFX_SILVER;
  c.lineWidth = 1.05;
  path();
  c.stroke();
  c.fillStyle = '#ffffff';
  for (let i = 0; i < spokes; i += 2) {
    for (const k of [0.52, 0.98]) {
      const a = (i / spokes) * TAU;
      c.beginPath();
      c.arc(Math.cos(a) * r * k, Math.sin(a) * r * k, 1.3, 0, TAU);
      c.fill();
    }
  }
  return gfxWeb;
}

// 빛기둥 결: 가로는 가운데가 밝고 가장자리가 투명, 세로는 아래(등불실)가 가장 밝고 위로 갈수록 옅어진다.
const gfxPillarCache = new Map();
function pillarSprite(kind) {
  let canvas = gfxPillarCache.get(kind);
  if (canvas) return canvas;
  const w = 64;
  const h = 256;
  canvas = gfxCanvas(w, h);
  const c = canvas.getContext('2d');
  const across = c.createLinearGradient(0, 0, w, 0);
  if (kind === 'core') {
    across.addColorStop(0, 'rgba(255,250,232,0)');
    across.addColorStop(0.3, 'rgba(255,250,232,0.55)');
    across.addColorStop(0.5, 'rgba(255,255,248,1)');
    across.addColorStop(0.7, 'rgba(255,250,232,0.55)');
    across.addColorStop(1, 'rgba(255,250,232,0)');
  } else {
    across.addColorStop(0, 'rgba(255,190,70,0)');
    across.addColorStop(0.25, 'rgba(255,196,80,0.32)');
    across.addColorStop(0.5, 'rgba(255,214,110,0.8)');
    across.addColorStop(0.75, 'rgba(255,196,80,0.32)');
    across.addColorStop(1, 'rgba(255,190,70,0)');
  }
  c.fillStyle = across;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'destination-in';
  const up = c.createLinearGradient(0, 0, 0, h);
  up.addColorStop(0, 'rgba(0,0,0,0.25)');
  up.addColorStop(0.55, 'rgba(0,0,0,0.75)');
  up.addColorStop(1, 'rgba(0,0,0,1)');
  c.fillStyle = up;
  c.fillRect(0, 0, w, h);
  gfxPillarCache.set(kind, canvas);
  return canvas;
}

export function createGoldenFx({ ctx, camera, particles, sprites }) {
  let clock = 0;
  // 예고 원 상태(부드럽게 커지고 사라지며, 금빛으로 바뀐다)
  const pv = { alpha: 0, r: 0, gold: 0, K: 0, kGold: 12, n: 0, dazzling: 0, pop: 0, tickPop: 0, goldFlash: 0, ringPulse: 0, visible: false, slide: 0, below: 0 };
  const goldFx = []; // 금빛 귀환 빛기둥 {x, y, t, dur, tier, carry}
  const shows = []; // 첫 발현 연출 {id, t, x, y}
  const rejoins = []; // 은실로 되돌아오는 주민 {id, t}
  const scarves = []; // 날아가는 목도리 {x, y, vx, vy, t, rot, spin}
  // 포신 회전축(등대 중심 기준). a = 등대 포(왼쪽), b = 쌍둥이 포(오른쪽, 코어의 발사 지점과 같다)
  const barrels = {
    a: { dx: -15, dy: -60, angle: Math.PI + 0.55, target: Math.PI + 0.55, recoil: 0 },
    b: { dx: 21, dy: -53, angle: -0.55, target: -0.55, recoil: 0, pop: 1 },
  };
  let cometFlare = 0;
  let emberCarry = 0;

  function reset() {
    pv.alpha = 0; pv.r = 0; pv.gold = 0; pv.pop = 0; pv.tickPop = 0; pv.goldFlash = 0; pv.ringPulse = 0; pv.visible = false;
    goldFx.length = 0;
    shows.length = 0;
    rejoins.length = 0;
    scarves.length = 0;
    barrels.a.recoil = 0;
    barrels.b.recoil = 0;
    barrels.b.pop = 1;
    cometFlare = 0;
  }

  // 첫 발현 연출 찾기(매 프레임 부르므로 클로저 없이 반복문으로)
  function findShow(id) {
    for (let i = 0; i < shows.length; i++) if (shows[i].id === id) return shows[i];
    return null;
  }

  function goldColorSpark(count, x, y, speed = 420, life = 0.7, size = 2.8) {
    particles.burst(x, y, count, { kind: 'spark', color: GFX_GOLD, speed, life, size });
  }

  // ── 사건 → 연출 ──
  function handle(event, state) {
    const p = particles;
    switch (event.type) {
      case 'previewShow':
        pv.r = state.lighthouse.radius;
        pv.pop = 1;
        return true;
      case 'previewTick':
        pv.tickPop = 1;
        pv.ringPulse = 1;
        return true;
      case 'previewGold': {
        pv.goldFlash = 1;
        pv.tickPop = 1;
        // 원 둘레(화면에 보이는 쪽)에 금빛 반짝임이 한 바퀴 돈다.
        const lh = state.lighthouse;
        const R = state.lighthouse.preview.R || pv.r;
        for (let i = 0; i < 28; i++) {
          const a = (i / 28) * TAU;
          const x = lh.x + Math.cos(a) * R;
          const y = lh.y + Math.sin(a) * R;
          if (!isOnScreen(camera, x, y, 20)) continue;
          p.spawn({ kind: 'image', image: starSprite('gold', i % 6), x, y, size: 7 + (i % 3) * 2, endSize: 0, life: 0.6, delay: (i % 7) * 0.03 });
        }
        return true;
      }
      case 'previewHide':
        return true;
      case 'goldReturn': {
        const dazzling = event.tier === 'dazzling';
        goldFx.push({ x: event.x, y: event.y, t: 0, dur: dazzling ? 2.6 : 2.2, tier: event.tier, carry: 0, rain: 0 });
        // soft: 실험의 새 동작 금빛(goldMove)은 등대 귀환보다 한 단계 작게 흔든다.
        addFlash(camera, event.soft ? 0.55 : dazzling ? 0.95 : 0.85, '#ffd98a');
        addTrauma(camera, event.soft ? 0.55 : 1);
        const lampY = event.y - 116;
        p.burst(event.x, lampY, dazzling ? 46 : 30, { kind: 'spark', color: GFX_GOLD, speed: 600, life: 0.9, size: 3.2 });
        p.burst(event.x, lampY, 6, { kind: 'glow', color: '#ffe08a', speed: 260, life: 0.9, size: 8, gravity: -40 });
        p.spawn({ kind: 'ring', x: event.x, y: lampY, size: 20, endSize: 150, life: 0.55, color: '#ffd45a', width: 7 });
        if (dazzling) {
          for (let i = 0; i < 16; i++) {
            const a = Math.random() * TAU;
            const r = 60 + Math.random() * 260;
            p.spawn({ kind: 'image', image: starSprite('gold', i % 6), x: event.x + Math.cos(a) * r, y: event.y - 60 + Math.sin(a) * r * 0.7, size: 8 + Math.random() * 10, endSize: 0, life: 0.7 + Math.random() * 0.6, delay: Math.random() * 1.2, vy: -20 });
          }
        }
        return true;
      }
      case 'starShards':
        p.spawn({ kind: 'image', image: starSprite('gold', 1), x: event.x, y: event.y, size: 14, endSize: 4, life: 0.24 });
        for (let i = 0; i < 4; i++) {
          const a = Math.PI / 4 + (i * Math.PI) / 2;
          p.spawn({ kind: 'spark', x: event.x, y: event.y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, color: '#fff2b0', size: 2, life: 0.16 });
        }
        return true;
      case 'cometBurn':
        p.burst(event.x, event.y - 10, 10, { kind: 'spark', color: '#ff9a3c', speed: 220, life: 0.35, size: 2.4, gravity: -80 });
        p.burst(event.x, event.y - 10, 4, { kind: 'glow', color: '#ffb347', speed: 70, life: 0.4, size: 9, gravity: -90 });
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 10, size: 8, endSize: 34, life: 0.3, color: '#ff8a3a', width: 3 });
        return true;
      case 'netCast':
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 12, endSize: event.r || 70, life: 0.3, color: GFX_SILVER, width: 3.5 });
        p.spawn({ kind: 'glow', x: event.x, y: event.y - 8, size: 36, life: 0.28, color: '#dbe8ff' });
        p.burst(event.x, event.y - 6, 12, { kind: 'spark', color: '#f4f8ff', speed: 200, life: 0.35, size: 1.8 });
        return true;
      case 'netRejoin':
        rejoins.push({ id: event.id, t: 0, x: event.x, y: event.y });
        p.spawn({ kind: 'image', image: starSprite('silver', 2), x: event.x, y: event.y - 14, size: 16, endSize: 0, life: 0.45 });
        return true;
      case 'vortex':
        // 바깥에서 안으로 조여 드는 금 고리(끌어당김의 시작)
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: event.r || 300, endSize: 24, life: 0.6, color: GFX_GOLD, width: 5 });
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: (event.r || 300) * 0.7, endSize: 12, life: 0.7, color: '#fff2c4', width: 3, delay: 0.12 });
        return true;
      case 'scarfSaved': {
        const facing = state.player.facing || 1;
        scarves.push({ x: event.x, y: event.y - 30, vx: -facing * 60, vy: -120, t: 0, rot: 0, spin: -facing * 1.8 });
        addFlash(camera, 0.42, '#ffd8a8');
        addTrauma(camera, 0.35);
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 18, size: 10, endSize: 90, life: 0.5, color: '#ffd0a0', width: 5 });
        p.spawn({ kind: 'glow', x: event.x, y: event.y - 22, size: 60, life: 0.35, color: '#ffe2b0' });
        p.burst(event.x, event.y - 22, 18, { kind: 'spark', color: '#ffc890', speed: 240, life: 0.45, size: 2.2 });
        for (let i = 0; i < 5; i++) p.spawn({ kind: 'text', text: '♥', x: event.x + (i - 2) * 8, y: event.y - 34, vy: -40 - i * 5, size: 10 + (i % 2) * 3, life: 0.9, color: '#ff9ab0', delay: 0.1 + i * 0.05, additive: false });
        return true;
      }
      case 'cannon': {
        const twin = Boolean(event.twin);
        const barrel = twin ? barrels.b : barrels.a;
        // 방금 쏜 포탄(포구 위치)에서 겨눈 방향을 읽는다.
        for (let i = state.shots.length - 1; i >= 0; i--) {
          const shot = state.shots[i];
          if (shot.from !== 'cannon' || Math.abs(shot.x - event.x) > 2 || Math.abs(shot.y - event.y) > 2) continue;
          barrel.target = Math.atan2(shot.vy, shot.vx);
          break;
        }
        barrel.angle = barrel.target;
        barrel.recoil = 1;
        const lh = state.lighthouse;
        const mx = lh.x + barrel.dx + Math.cos(barrel.angle) * 15;
        const my = lh.y + barrel.dy + Math.sin(barrel.angle) * 15;
        p.spawn({ kind: 'glow', x: mx, y: my, size: twin ? 34 : 26, life: 0.18, color: twin ? '#ffe08a' : '#ffb45a' });
        p.burst(mx, my, twin ? 7 : 4, { kind: 'spark', color: twin ? GFX_GOLD : '#ffb45a', speed: 260, life: 0.22, size: 2.2, angle: barrel.angle, spread: 0.7 });
        p.spawn({ kind: 'smoke', x: mx, y: my, vx: Math.cos(barrel.angle) * 30, vy: -18, size: 6, endSize: 14, life: 0.5, color: 'rgba(80,70,70,0.4)', additive: false });
        return true;
      }
      case 'chorus': {
        let n = 0;
        for (const enemy of state.enemies) {
          if (!(enemy.sleep > 0) || n >= 16) continue;
          if (!isOnScreen(camera, enemy.x, enemy.y, 30)) continue;
          p.spawn({ kind: 'image', image: noteSprite(n % 2, n % 3 === 0 ? '#ffe6a0' : '#e6dcff'), x: enemy.x + 4, y: enemy.y - 30, vy: -46, vx: (Math.random() - 0.5) * 20, drag: 0.6, size: 9, endSize: 7, life: 1.1, delay: n * 0.025, additive: false });
          n++;
        }
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 40, size: 30, endSize: 260, life: 0.9, color: '#d8c8ff', width: 4 });
        return true;
      }
      case 'evolved':
        startShowcase(event, state);
        return true;
      default:
        return false;
    }
  }

  function startShowcase(event, state) {
    const p = particles;
    const pl = state.player;
    const x = pl.x;
    const y = pl.y;
    shows.push({ id: event.id, t: 0, x, y });
    // 공통: 금빛 등불이 켜지는 고리와 불티
    p.spawn({ kind: 'ring', x, y: y - 20, size: 10, endSize: 80, life: 0.55, color: GFX_GOLD, width: 4 });
    p.spawn({ kind: 'glow', x, y: y - 22, size: 46, life: 0.35, color: '#fff0c0' });
    goldColorSpark(14, x, y - 22, 260, 0.55, 2.4);
    switch (event.id) {
      case 'split':
        p.spawn({ kind: 'image', image: starSprite('gold', 0), x, y: y - 24, size: 44, endSize: 8, life: 0.5 });
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU;
          p.spawn({ kind: 'image', image: starSprite('gold', i % 6), x, y: y - 22, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, drag: 2.2, size: 11, endSize: 2, life: 1.1 });
        }
        break;
      case 'tailLantern':
        cometFlare = 1;
        break;
      case 'knot':
        p.burst(x, y - 14, 16, { kind: 'spark', color: '#f4f8ff', speed: 260, life: 0.5, size: 1.8 });
        break;
      case 'echo':
        break;
      case 'bread':
        p.spawn({ kind: 'ring', x, y: y - 24, size: 30, endSize: 6, life: 0.5, color: '#ffc8a0', width: 3, delay: 0.1 });
        for (let i = 0; i < 6; i++) p.spawn({ kind: 'text', text: '♥', x: x + (i - 2.5) * 9, y: y - 40, vy: -36 - i * 4, size: 10 + (i % 2) * 3, life: 1, color: '#ff9ab0', delay: 0.12 + i * 0.05, additive: false });
        break;
      case 'cannon':
        barrels.b.pop = 0;
        break;
      case 'lullaby':
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          p.spawn({ kind: 'image', image: noteSprite(i % 2, i % 3 === 0 ? '#ffe6a0' : i % 3 === 1 ? '#e6dcff' : '#ffc8e0'), x: x + Math.cos(a) * 18, y: y - 26 + Math.sin(a) * 10, vx: Math.cos(a) * 70, vy: -60 + Math.sin(a) * 30, drag: 1.2, size: 11, endSize: 8, life: 1.4, delay: i * 0.03, additive: false });
        }
        break;
      case 'wick':
        p.burst(x, y - 26, 14, { kind: 'glow', color: '#ffd45a', speed: 120, life: 1, size: 6, gravity: -110, drag: 1.6 });
        p.spawn({ kind: 'ring', x: state.lighthouse.x, y: state.lighthouse.y, size: 30, endSize: state.lighthouse.radius + 30, life: 0.7, color: GFX_GOLD, width: 5 });
        break;
      default:
        break;
    }
  }

  // ── 매 프레임 갱신 ──
  function update(dt, state, busy) {
    clock += dt;
    const lh = state.lighthouse;
    const preview = lh.preview;
    const show = Boolean(preview && preview.show) && state.phase === 'playing';
    pv.visible = show;
    if (show) {
      if (pv.alpha <= 0.01) pv.r = lh.radius;
      if (preview.K !== pv.K) pv.pop = Math.max(pv.pop, 0.7);
      pv.K = preview.K;
      pv.kGold = preview.kGold || 12;
      pv.n = preview.n;
      pv.nGold = preview.nGold || 6;
      pv.isGold = Boolean(preview.gold);
      pv.alpha = Math.min(1, pv.alpha + dt * 6);
      pv.r += ((preview.R || pv.r) - pv.r) * (1 - Math.exp(-12 * dt));
      pv.gold += ((preview.gold ? 1 : 0) - pv.gold) * (1 - Math.exp(-14 * dt));
      pv.dazzling += ((preview.dazzling ? 1 : 0) - pv.dazzling) * (1 - Math.exp(-10 * dt));
    } else {
      pv.alpha = Math.max(0, pv.alpha - dt * 5);
    }
    pv.pop = Math.max(0, pv.pop - dt * 5);
    pv.tickPop = Math.max(0, pv.tickPop - dt * 3.2);
    pv.goldFlash = Math.max(0, pv.goldFlash - dt * 2.2);
    pv.ringPulse = Math.max(0, pv.ringPulse - dt * 2.4);

    for (let i = goldFx.length - 1; i >= 0; i--) {
      const fx = goldFx[i];
      fx.t += dt;
      if (fx.t >= fx.dur) { goldFx.splice(i, 1); continue; }
      // 기둥이 하늘에 닿은 뒤: 금빛 반짝이가 등대 둘레로 천천히 내려앉는다(보상의 여운).
      if (fx.t > 0.3 && fx.t < 1.6) {
        fx.rain += dt * (fx.tier === 'dazzling' ? 28 : 18) * (1 - busy * 0.4);
        const top = camera.y - camera.viewH / 2;
        while (fx.rain >= 1) {
          fx.rain -= 1;
          const spread = fx.tier === 'dazzling' ? 260 : 190;
          const star = Math.random() < 0.35;
          particles.spawn({
            kind: star ? 'image' : 'glow', image: star ? starSprite('gold', Math.floor(Math.random() * 6)) : null,
            x: fx.x + (Math.random() - 0.5) * spread * 2, y: top + Math.random() * (fx.y - top) * 0.7,
            vx: (Math.random() - 0.5) * 16, vy: 30 + Math.random() * 30, drag: 0.3, size: star ? 4 + Math.random() * 3 : 2 + Math.random() * 1.6,
            life: 1.4 + Math.random() * 0.8, color: Math.random() < 0.5 ? GFX_GOLD : '#ffe9a8', alpha: 0.9,
          });
        }
      }
      // 빛기둥을 따라 금빛 불씨가 하늘로 오른다(바쁠 때는 줄인다).
      if (fx.t < fx.dur - 0.5) {
        fx.carry += dt * (fx.tier === 'dazzling' ? 36 : 24) * (1 - busy * 0.5);
        while (fx.carry >= 1) {
          fx.carry -= 1;
          const spread = fx.tier === 'dazzling' ? 70 : 44;
          particles.spawn({
            kind: 'glow', x: fx.x + (Math.random() - 0.5) * spread, y: fx.y - 110 - Math.random() * 60,
            vx: (Math.random() - 0.5) * 30, vy: -90 - Math.random() * 120, drag: 0.4, size: 2.2 + Math.random() * 2.6,
            life: 1 + Math.random() * 0.6, color: Math.random() < 0.3 ? '#fff4d0' : Math.random() < 0.5 ? GFX_GOLD : GFX_GOLD_DEEP,
          });
        }
      }
    }
    for (let i = shows.length - 1; i >= 0; i--) {
      shows[i].t += dt;
      if (shows[i].t > 1.6) shows.splice(i, 1);
    }
    for (let i = rejoins.length - 1; i >= 0; i--) {
      rejoins[i].t += dt;
      if (rejoins[i].t > 0.7) rejoins.splice(i, 1);
    }
    for (let i = scarves.length - 1; i >= 0; i--) {
      const s = scarves[i];
      s.t += dt;
      s.vy += 120 * dt;
      s.vx *= Math.exp(-0.8 * dt);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.spin * dt;
      if (s.t > 1.4) scarves.splice(i, 1);
    }
    cometFlare = Math.max(0, cometFlare - dt * 0.7);
    for (const key of ['a', 'b']) {
      const barrel = barrels[key];
      barrel.recoil = Math.max(0, barrel.recoil - dt * 6);
      barrel.angle += (barrel.target - barrel.angle) * (1 - Math.exp(-18 * dt));
    }
    barrels.b.pop = Math.min(1, barrels.b.pop + dt * 2.2);
    // 불꼬리 혜성: 꼬리 5명에서 불티가 흩날린다.
    if (state.cards.evolved.tailLantern && state.line.length && state.phase !== 'cards') {
      emberCarry += dt * (state.player.moving ? 26 : 10) * (1 - busy * 0.6) * (1 + cometFlare * 2);
      const n = state.line.length;
      const from = Math.max(0, n - EVOLVE.comet.tail);
      while (emberCarry >= 1) {
        emberCarry -= 1;
        const v = state.line[from + Math.floor(Math.random() * (n - from))];
        particles.spawn({ kind: 'spark', x: v.x + (Math.random() - 0.5) * 10, y: v.y - 2 + (Math.random() - 0.5) * 4, vx: (Math.random() - 0.5) * 40, vy: -40 - Math.random() * 50, drag: 1.5, color: Math.random() < 0.5 ? '#ffb347' : '#ff7a2a', size: 2, life: 0.45 });
      }
    }
  }

  // ── 조명 ──
  // 금빛 귀환은 따로 빛을 더하지 않는다: 폭발 빛(렌더러)이 이미 반경을 밝히고 금 기둥은 어둠 위에 그린다.
  // (큰 가산 빛 하나가 전체 해상도 채우기 약 180만 픽셀 = 귀환 2초 동안 가장 큰 비용이었다)
  function addLights(lighting, state) {
    if (state.cards.evolved.tailLantern && state.line.length) {
      const n = state.line.length;
      for (let i = Math.max(0, n - EVOLVE.comet.tail); i < n; i++) {
        const v = state.line[i];
        lighting.add(v.x, v.y - 10, EVOLVE.comet.radius, 0.7, '#ff9a3c', 0.16 + cometFlare * 0.2);
      }
    }
    const vortex = state.lighthouse.vortex;
    if (vortex && state.t < vortex.until) lighting.add(vortex.x, vortex.y - 20, vortex.r * 0.8, 0.6, '#ffd45a', 0.14);
  }

  // ── 등대 포신(등대 스프라이트 바로 뒤에 그린다) ──
  function drawTowerExtras(state) {
    const cards = state.cards;
    const level = cards.owned?.cannon || 0;
    const one = level >= 1 || cards.gifts.cannon;
    const two = level >= 3 || cards.goldGifts.cannon;
    if (!one && !two) return;
    const lh = state.lighthouse;
    if (one) drawBarrel(lh.x + barrels.a.dx, lh.y + barrels.a.dy, barrels.a, 0, 1);
    if (two) {
      const pop = barrels.b.pop;
      // 처음 나타날 때 톡 튀어나온다(0 → 1.25 → 1)
      const scale = pop < 1 ? (pop < 0.6 ? easeOutCubic(pop / 0.6) * 1.25 : 1.25 - 0.25 * ((pop - 0.6) / 0.4)) : 1;
      drawBarrel(lh.x + barrels.b.dx, lh.y + barrels.b.dy, barrels.b, 1, scale);
    }
  }

  function drawBarrel(x, y, barrel, variant, scale) {
    if (scale <= 0.01) return;
    const back = barrel.recoil * 3.5;
    ctx.save();
    ctx.translate(x - Math.cos(barrel.angle) * back, y - Math.sin(barrel.angle) * back);
    ctx.rotate(barrel.angle);
    sprites.draw(ctx, 'cannon', 0, 0, { variant, scale });
    ctx.restore();
  }

  // ── 조명 위, 탄보다 아래: 예고 원, 그물, 소용돌이, 혜성 꼬리, 은실 ──
  function drawWorldOver(state, busy) {
    drawPreviewRing(state);
    drawVortex(state);
    drawNets(state);
    drawTethers(state);
    drawComet(state, busy);
  }

  function drawPreviewRing(state) {
    if (pv.alpha <= 0.01 || pv.r <= 1) return;
    const lh = state.lighthouse;
    const breathe = 0.5 + 0.5 * Math.sin((clock * TAU) / 0.6);
    const a = pv.alpha;
    const g = pv.gold;
    const r = pv.r;
    ctx.save();
    ctx.lineCap = 'round';
    // 원 안쪽 가장자리의 옅은 띠: "이 안이 휘말린다"를 면으로 읽게 한다(적을 가리지 않을 만큼 옅고 좁게).
    ctx.globalAlpha = a * (0.06 + 0.03 * breathe);
    ctx.strokeStyle = g > 0.5 ? '#ffe08a' : '#ffffff';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(lh.x, lh.y, Math.max(1, r - 7), 0, TAU);
    ctx.stroke();
    if (g < 0.99) {
      ctx.globalAlpha = a * (1 - g) * (0.4 + 0.2 * breathe);
      ctx.strokeStyle = 'rgba(14,10,24,0.6)';
      ctx.lineWidth = 4.6;
      ctx.setLineDash([16, 12]);
      ctx.lineDashOffset = -clock * 12;
      ctx.beginPath();
      ctx.arc(lh.x, lh.y, r, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = a * (1 - g) * (0.5 + 0.2 * breathe);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (g > 0.01) {
      ctx.beginPath();
      ctx.arc(lh.x, lh.y, r, 0, TAU);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a * g * (0.16 + 0.08 * breathe + pv.goldFlash * 0.3);
      ctx.strokeStyle = '#ffc94a';
      ctx.lineWidth = 16;
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = a * g * 0.55;
      ctx.strokeStyle = 'rgba(40,24,8,0.7)';
      ctx.lineWidth = 5.4;
      ctx.stroke();
      ctx.globalAlpha = a * g * (0.82 + 0.18 * breathe);
      ctx.strokeStyle = GFX_GOLD;
      ctx.lineWidth = 3.4;
      ctx.stroke();
      if (pv.dazzling > 0.05) {
        // 눈부신 귀환 예고: 바깥 고리 하나와 둘레를 도는 별
        ctx.globalAlpha = a * pv.dazzling * (0.5 + 0.3 * breathe);
        ctx.strokeStyle = '#fff6d8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(lh.x, lh.y, r + 9, 0, TAU);
        ctx.stroke();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 8; i++) {
          const ang = clock * 0.5 + (i / 8) * TAU;
          const sx = lh.x + Math.cos(ang) * r;
          const sy = lh.y + Math.sin(ang) * r;
          if (!isOnScreen(camera, sx, sy, 20)) continue;
          ctx.globalAlpha = a * pv.dazzling;
          ctx.drawImage(starSprite('gold', (i + Math.floor(clock * 8)) % 6), sx - 9, sy - 9, 18, 18);
        }
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    if (pv.ringPulse > 0) {
      // ×K가 5마리 단위를 넘을 때 원이 한 번 두근거린다.
      const k = 1 - pv.ringPulse;
      ctx.globalAlpha = a * pv.ringPulse * 0.6;
      ctx.strokeStyle = g > 0.5 ? GFX_GOLD : '#ffffff';
      ctx.lineWidth = 2 + pv.ringPulse * 3;
      ctx.beginPath();
      ctx.arc(lh.x, lh.y, r + k * 16, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawVortex(state) {
    const vortex = state.lighthouse.vortex;
    const showVortex = findShow('echo');
    if (vortex && state.t < vortex.until) {
      const left = vortex.until - state.t;
      const age = EVOLVE.vortex.duration - left;
      const alpha = clamp(age / 0.25, 0, 1) * clamp(left / 0.6, 0, 1);
      swirl(vortex.x, vortex.y, vortex.r, alpha, 2.6);
    }
    if (showVortex) {
      // 첫 발현: 피오 둘레의 작은 소용돌이 + 등대의 소용돌이
      const k = showVortex.t / 1.5;
      const alpha = clamp(showVortex.t / 0.2, 0, 1) * clamp((1.5 - showVortex.t) / 0.4, 0, 1);
      swirl(state.player.x, state.player.y - 10, 80 - k * 20, alpha, 4);
      swirl(state.lighthouse.x, state.lighthouse.y, 190, alpha * 0.9, 3.2);
    }
  }

  // 금빛 소용돌이: 다섯 갈래 나선 팔(두 번 겹쳐 빛번짐) + 안으로 빨려 드는 빛 알갱이
  function swirl(x, y, r, alpha, speed) {
    if (alpha <= 0.01) return;
    const rot = clock * speed;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const [w, color, aa] of [[11, '#ffb340', 0.16], [3.2, '#ffe9a0', 0.55]]) {
      ctx.globalAlpha = alpha * aa;
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      for (let arm = 0; arm < 5; arm++) {
        const base = (arm / 5) * TAU + rot;
        for (let j = 0; j <= 16; j++) {
          const u = j / 16;
          const rr = r * (1 - u) + 18 * u;
          const ang = base + u * 2.7;
          const px = x + Math.cos(ang) * rr;
          const py = y + Math.sin(ang) * rr * 0.92;
          if (j === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
    }
    const mote = glowSprite(GFX_GOLD, 32);
    for (let i = 0; i < 22; i++) {
      const f = (clock * 0.8 + i / 22) % 1;
      const rr = r * (1 - f) + 14;
      const ang = i * 2.39 + rot * 1.2 + f * 4;
      ctx.globalAlpha = alpha * Math.sin(f * Math.PI);
      ctx.drawImage(mote, x + Math.cos(ang) * rr - 5, y + Math.sin(ang) * rr * 0.92 - 5, 10, 10);
    }
    ctx.restore();
  }

  function drawNets(state) {
    const showNet = findShow('knot');
    if (!state.nets.length && !showNet) return;
    const web = webSprite();
    const hold = EVOLVE.net.hold;
    for (const net of state.nets) {
      const left = net.until - state.t;
      if (left <= 0) continue;
      const age = hold - left;
      const grow = easeOutCubic(clamp(age / 0.22, 0, 1));
      const alpha = (0.45 + 0.55 * clamp(left / hold, 0, 1)) * clamp(left / 0.5, 0, 1);
      const r = (net.r || 70) * grow * (1 + 0.03 * Math.sin(clock * 3 + net.x));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(net.x, net.y);
      ctx.rotate(net.x * 0.37 + age * 0.05);
      ctx.scale(1, 0.82);
      ctx.drawImage(web, -r - 6, -r - 6, (r + 6) * 2, (r + 6) * 2);
      ctx.restore();
    }
    if (showNet) {
      // 첫 발현: 피오 둘레로 큰 은실 그물이 펼쳐졌다 사라진다.
      const k = showNet.t;
      const r = 30 + easeOutCubic(clamp(k / 0.45, 0, 1)) * 80;
      ctx.save();
      ctx.globalAlpha = clamp((1.5 - k) / 0.6, 0, 1) * 0.9;
      ctx.translate(state.player.x, state.player.y - 6);
      ctx.rotate(k * 0.6);
      ctx.scale(1, 0.82);
      ctx.drawImage(web, -r - 6, -r - 6, (r + 6) * 2, (r + 6) * 2);
      ctx.restore();
    }
    // 그물에 묶인 적: 몸을 가로지르는 은실 두 가닥 + 그물 중심으로 이어진 한 가닥(한 경로로 모아 한 번에 그린다)
    if (!state.nets.length) return;
    ctx.beginPath();
    let any = false;
    for (const enemy of state.enemies) {
      if (!(enemy.netted > state.t) || !isOnScreen(camera, enemy.x, enemy.y, 30)) continue;
      const cy = enemy.y - (enemy.kind === 'moth' ? 18 : enemy.kind === 'lump' ? 22 : 10);
      const s = enemy.kind === 'lump' ? 14 : 9;
      ctx.moveTo(enemy.x - s, cy - s); ctx.lineTo(enemy.x + s, cy + s * 0.8);
      ctx.moveTo(enemy.x + s, cy - s); ctx.lineTo(enemy.x - s, cy + s * 0.8);
      let best = null;
      let bestD = Infinity;
      for (const net of state.nets) {
        const d = (net.x - enemy.x) ** 2 + (net.y - enemy.y) ** 2;
        if (d < bestD) { bestD = d; best = net; }
      }
      if (best) { ctx.moveTo(enemy.x, cy); ctx.quadraticCurveTo((enemy.x + best.x) / 2, (cy + best.y) / 2 + 8, best.x, best.y); }
      any = true;
    }
    if (any) {
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(16,20,36,0.5)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.strokeStyle = GFX_SILVER;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  // 은실로 묶인(곧 스스로 돌아올) 떨어진 주민: 줄 끝까지 이어진 가는 은실. 되돌아오는 순간에는 실이 팽팽히 당겨진다.
  function drawTethers(state) {
    const tail = state.line.length ? state.line[state.line.length - 1] : state.player;
    ctx.lineCap = 'round';
    let any = false;
    for (const villager of state.lost) {
      if (villager.status !== 'dropped' || villager.netUntil === undefined) continue;
      if (!any) { ctx.beginPath(); any = true; }
      const sway = Math.sin(clock * 3 + villager.id) * 10;
      ctx.moveTo(villager.x, villager.y - 12);
      ctx.quadraticCurveTo((villager.x + tail.x) / 2 + sway, (villager.y + tail.y) / 2 + 14, tail.x, tail.y - 12);
    }
    if (any) {
      ctx.globalAlpha = 0.5 + 0.15 * Math.sin(clock * 4);
      ctx.strokeStyle = GFX_SILVER;
      ctx.lineWidth = 1.1;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = -clock * 18;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    for (const rj of rejoins) {
      const index = state.line.findIndex(v => v.id === rj.id);
      if (index < 0) continue;
      const v = state.line[index];
      const anchor = index > 0 ? state.line[index - 1] : state.player;
      const k = rj.t / 0.7;
      const slack = (1 - k) * 18 * Math.sin(k * 20);
      const mx = (v.x + anchor.x) / 2;
      const my = (v.y + anchor.y) / 2 - 12;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = '#f4f8ff';
      ctx.lineWidth = 2.2 * (1 - k * 0.5);
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y - 12);
      ctx.quadraticCurveTo(mx, my + slack, v.x, v.y - 12);
      ctx.stroke();
      // 실을 타고 흐르는 반짝임
      const tx = lerp(anchor.x, v.x, 1 - k);
      const ty = lerp(anchor.y, v.y, 1 - k) - 12;
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(starSprite('silver', 3), tx - 8, ty - 8, 16, 16);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  }

  // 불꼬리 혜성: 줄 끝 5명을 잇는 불의 띠 + 마지막 주민 뒤로 뻗는 불꼬리
  function drawComet(state, busy) {
    const showTail = findShow('tailLantern');
    if (!state.cards.evolved.tailLantern || !state.line.length) return;
    const line = state.line;
    const n = line.length;
    const from = Math.max(0, n - EVOLVE.comet.tail);
    const last = line[n - 1];
    const prev = n >= 2 ? line[n - 2] : state.player;
    let dx = last.x - prev.x;
    let dy = last.y - prev.y;
    const d = Math.hypot(dx, dy) || 1;
    dx /= d;
    dy /= d;
    const flare = 1 + cometFlare * 1.6;
    const len = (30 + Math.sin(clock * 13) * 5 + Math.sin(clock * 7.3) * 3) * flare;
    // 불꼬리는 발치(땅)에 흐른다: 주민 몸과 얼굴을 덮지 않게.
    const lift = 3;
    const tipX = last.x + dx * len;
    const tipY = last.y - lift + dy * len;
    const nx = -dy;
    const ny = dx;
    const dim = 1 - busy * 0.3;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const anchor = from > 0 ? line[from - 1] : state.player;
    const path = () => {
      ctx.beginPath();
      ctx.moveTo((anchor.x + line[from].x) / 2, (anchor.y + line[from].y) / 2 - lift);
      for (let i = from; i < n; i++) ctx.lineTo(line[i].x, line[i].y - lift);
    };
    for (const [w, color, a] of [[14, '#ff5a14', 0.14], [6, '#ffa040', 0.3], [2.2, '#fff0c0', 0.55]]) {
      path();
      ctx.globalAlpha = a * dim * (0.9 + 0.1 * Math.sin(clock * 21));
      ctx.strokeStyle = color;
      ctx.lineWidth = w * (0.8 + 0.2 * flare);
      ctx.stroke();
    }
    // 마지막 주민 뒤 불꼬리(물방울 모양 두 겹)
    for (const [wid, color, a] of [[8, '#ff7a2a', 0.45], [4, '#ffd27a', 0.6]]) {
      const w = wid * (0.85 + 0.15 * flare);
      ctx.globalAlpha = a * dim;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(last.x + nx * w, last.y - lift + ny * w);
      ctx.quadraticCurveTo(last.x + dx * len * 0.55 + nx * w * 0.9, last.y - lift + dy * len * 0.55 + ny * w * 0.9, tipX, tipY);
      ctx.quadraticCurveTo(last.x + dx * len * 0.55 - nx * w * 0.9, last.y - lift + dy * len * 0.55 - ny * w * 0.9, last.x - nx * w, last.y - lift - ny * w);
      ctx.arc(last.x, last.y - lift, w, Math.atan2(-ny, -nx), Math.atan2(ny, nx), true);
      ctx.fill();
    }
    if (showTail) {
      // 첫 발현: 피오에서 꼬리 끝까지 불덩이가 줄을 타고 달린다.
      const k = clamp(showTail.t / 0.7, 0, 1);
      const points = [state.player, ...line];
      const f = k * (points.length - 1);
      const i = Math.min(points.length - 2, Math.floor(f));
      const u = f - i;
      if (points.length >= 2 && showTail.t < 0.9) {
        const bx = lerp(points[i].x, points[i + 1].x, u);
        const by = lerp(points[i].y, points[i + 1].y, u) - 12;
        ctx.globalAlpha = 1 - clamp((showTail.t - 0.7) / 0.2, 0, 1);
        ctx.drawImage(glowSprite('#ffb347'), bx - 26, by - 26, 52, 52);
        ctx.drawImage(glowSprite('#fff0c0'), bx - 10, by - 10, 20, 20);
      }
    }
    ctx.restore();
  }

  // ── 폭발·파티클 위: 금빛 기둥, 첫 발현, 날아가는 목도리 ──
  function drawFxOver(state) {
    for (const fx of goldFx) drawGoldPillar(fx);
    for (const show of shows) drawShowcase(show, state);
  }

  // 입자 위(눈 레이어 직전): 날아가는 목도리, 피오가 두른 목도리의 금 반짝임
  function drawOverParticles(state) {
    drawScarves();
    const pl = state.player;
    if (pl.guard && state.phase !== 'fallen') {
      // 잔칫상 목도리: 1.4초마다 금 매듭이 반짝이고, 목 둘레가 따뜻하게 빛난다(밤에도 "지켜 주는 목도리"가 보이게).
      const dir = pl.facing < 0 ? -1 : 1;
      const k = (clock % 1.4) / 1.4;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.35 + 0.15 * Math.sin(clock * 4);
      ctx.drawImage(glowSprite('#ff9a7a', 32), pl.x - 14, pl.y - 40, 28, 22);
      if (k < 0.3) {
        ctx.globalAlpha = Math.sin((k / 0.3) * Math.PI);
        ctx.drawImage(starSprite('gold', Math.floor(k * 20) % 6), pl.x + dir * 4 - 8, pl.y - 34, 16, 16);
      }
      ctx.restore();
    }
  }

  function drawGoldPillar(fx) {
    const t = fx.t;
    const dazzling = fx.tier === 'dazzling';
    const y0 = fx.y - 116;
    const sky = camera.y - camera.viewH / 2 - 80;
    if (sky >= y0) return;
    const top = lerp(y0, sky, easeOutCubic(clamp(t / 0.3, 0, 1)));
    const grow = clamp(t / 0.12, 0, 1);
    const fade = t > 1.1 ? Math.max(0, 1 - (t - 1.1) / (fx.dur - 1.1)) : 1;
    const W = (dazzling ? 70 : 50) * grow * (0.35 + 0.65 * fade) * (1 + 0.05 * Math.sin(clock * 31));
    const height = y0 - top + 26;
    const outer = pillarSprite('gold');
    const core = pillarSprite('core');
    // 눈부신 귀환은 0.4초 뒤 넓은 빛을 절반으로 낮춘다(배너·숫자·피오가 흰 번짐에 묻히지 않게, 검토 회의 P0-5).
    const calm = dazzling && t > 0.4 ? 0.5 : 1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (dazzling) {
      // 이중 기둥: 넓은 바깥 빛 + 서로 감기는 두 가는 기둥
      ctx.globalAlpha = 0.4 * fade * calm;
      ctx.drawImage(outer, fx.x - W * 1.9, top, W * 3.8, height);
      for (const side of [-1, 1]) {
        const sx = fx.x + side * Math.cos(t * 3.4) * 30;
        ctx.globalAlpha = 0.8 * fade;
        ctx.drawImage(core, sx - 9, top, 18, height);
      }
    }
    ctx.globalAlpha = 0.85 * fade;
    ctx.drawImage(outer, fx.x - W, top, W * 2, height);
    ctx.globalAlpha = 0.95 * fade;
    ctx.drawImage(core, fx.x - W * 0.34, top, W * 0.68, height);
    // 등불실의 빛 꽃(맥동)
    const flare = (dazzling ? 160 : 120) * (0.8 + 0.2 * Math.sin(clock * 18)) * (0.4 + 0.6 * fade);
    ctx.globalAlpha = 0.85 * fade * calm;
    ctx.drawImage(glowSprite('#ffcf5a', 128), fx.x - flare / 2, y0 - flare / 2, flare, flare);
    // 기둥 꼭대기 하늘의 빛 번짐(솟는 동안만)
    if (t < 0.6) {
      ctx.globalAlpha = (1 - t / 0.6) * 0.8;
      ctx.drawImage(glowSprite('#fff4d0', 128), fx.x - 70, top - 70, 140, 140);
    }
    ctx.restore();
  }

  function drawScarves() {
    for (const s of scarves) {
      const k = s.t / 1.4;
      ctx.save();
      ctx.globalAlpha = 1 - k * k;
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      // 펄럭이는 띠(붉은 목도리 + 크림 줄무늬). 따뜻한 빛무리 위에 그려 밝은 섬광 속에서도 보인다.
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(glowSprite('#ffb08a', 32), -26, -20, 52, 40);
      ctx.globalCompositeOperation = 'source-over';
      const wave = s.t * 14;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const u = i / 8;
        const px = -20 + u * 40;
        const py = Math.sin(wave + u * 5) * 5;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = '#140f1f';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = '#d9483a';
      ctx.lineWidth = 6.4;
      ctx.stroke();
      ctx.strokeStyle = '#fff1d6';
      ctx.lineWidth = 6.4;
      ctx.setLineDash([2, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  function drawShowcase(show, state) {
    const k = show.t;
    if (show.id === 'cannon') {
      // 쌍둥이 포 첫 발현: 두 포신이 하늘로 축포를 쏜다(0.25초, 0.55초)
      const lh = state.lighthouse;
      for (const [at, px, py] of [[0.25, lh.x + barrels.a.dx, lh.y + barrels.a.dy], [0.55, lh.x + barrels.b.dx, lh.y + barrels.b.dy]]) {
        if (k < at || k > at + 0.5) continue;
        const u = (k - at) / 0.5;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 1 - u;
        const sy = py - 20 - easeOutCubic(u) * 90;
        ctx.drawImage(starSprite('gold', Math.floor(k * 20) % 6), px - 12, sy - 12, 24, 24);
        ctx.restore();
      }
    }
    if (show.id === 'bread' || show.id === 'wick') {
      // 목에 감긴 목도리(또는 심지 불꽃)가 한동안 따뜻하게 빛난다.
      const pl = state.player;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp((1.5 - k) / 0.6, 0, 1) * (0.6 + 0.3 * Math.sin(clock * 10));
      ctx.drawImage(glowSprite(show.id === 'bread' ? '#ffb08a' : '#ffd45a'), pl.x - 30, pl.y - 56, 60, 60);
      ctx.restore();
    }
    if (show.id === 'knot' && state.line.length) {
      // 은실이 피오와 줄 전체를 한 번 훑는다.
      const pl = state.player;
      ctx.save();
      ctx.globalAlpha = clamp((1.2 - k) / 0.5, 0, 1);
      ctx.strokeStyle = '#f4f8ff';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 4]);
      ctx.lineDashOffset = -clock * 40;
      ctx.beginPath();
      ctx.moveTo(pl.x, pl.y - 12);
      for (const v of state.line) ctx.lineTo(v.x, v.y - 12);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ── 눈 위: 잠든 적의 음표 ──
  function drawSleep(state) {
    let any = false;
    for (const enemy of state.enemies) {
      if (!(enemy.sleep > 0)) continue;
      if (!isOnScreen(camera, enemy.x, enemy.y, 30)) continue;
      any = true;
      const phase = (clock * 0.85 + enemy.id * 0.37) % 1;
      const head = enemy.kind === 'moth' ? 34 : enemy.kind === 'lump' ? 48 : 26;
      const x = enemy.x + 8 + Math.sin(phase * TAU) * 3;
      const y = enemy.y - head - phase * 16;
      ctx.globalAlpha = Math.sin(phase * Math.PI) * Math.min(1, enemy.sleep / 0.4);
      ctx.drawImage(noteSprite(enemy.id % 2, enemy.id % 3 === 0 ? '#ffe6a0' : '#e6dcff'), x - 6, y - 6, 12, 12);
    }
    if (any) ctx.globalAlpha = 1;
  }

  // ── 화면 좌표: ×K 숫자(등대 위, 화면 안으로 당겨서) ──
  function drawScreen(state, w, h) {
    if (pv.alpha <= 0.01) return;
    const lh = state.lighthouse;
    // 숫자는 등대 위에 둔다. 피오가 등대 위쪽에서 다가오면(줄이 등대 위로 늘어서므로) 등대 아래로 옮겨 피오와 줄을 가리지 않는다.
    const pl = state.player;
    pv.below += ((pl.y < lh.y - 40 ? 1 : 0) - pv.below) * 0.15;
    const s = worldToScreen(camera, lh.x, lerp(lh.y - 182, lh.y + 70, pv.below));
    const inside = s.x > 40 && s.x < w - 40 && s.y > 116 && s.y < h - 130;
    let x = inside ? s.x : clamp(s.x, 74, w - 74);
    const y = inside ? s.y : clamp(s.y, 132, h - 150);
    // 그래도 피오가 숫자 자리에 오면 옆으로 비켜 세운다.
    const ps = worldToScreen(camera, pl.x, pl.y - 24);
    const near = Math.abs(ps.x - x) < 64 && Math.abs(ps.y - y) < 70;
    const side = ps.x > x ? -1 : 1;
    pv.slide += ((near ? side * 78 : 0) - pv.slide) * 0.18;
    x = clamp(x + pv.slide, 40, w - 40);
    const ready = pv.K >= pv.kGold;
    const breathe = 0.5 + 0.5 * Math.sin((clock * TAU) / 0.6);
    const scale = 1 + pv.pop * 0.16 + pv.tickPop * 0.28 + pv.goldFlash * 0.12;
    const a = pv.alpha;
    ctx.save();
    if (pv.gold > 0.02) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a * pv.gold * (0.5 + 0.25 * breathe + pv.goldFlash * 0.4);
      ctx.drawImage(glowSprite('#ffc94a', 64), x - 52, y - 40, 104, 74);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = a;
    const size = Math.round(27 * scale);
    ctx.font = `800 ${size}px Afterlight, "Noto Sans KR", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    // 원 안에 적이 하나도 없으면 숫자와 막대는 쉰다("×0"은 읽을 것이 없다). 모자란 사람 수만 남긴다
    if (pv.K > 0) {
      const label = `×${pv.K}`;
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(14,10,24,0.88)';
      ctx.strokeText(label, x, y);
      ctx.fillStyle = ready ? GFX_GOLD : '#ffffff';
      ctx.fillText(label, x, y);
      // 금빛 문턱까지 남은 정도(글자 없는 작은 막대). 다 차면 금색.
      const bw = 42;
      const fill = clamp(pv.K / Math.max(1, pv.kGold), 0, 1);
      ctx.fillStyle = 'rgba(14,10,24,0.78)';
      ctx.beginPath();
      ctx.roundRect(x - bw / 2 - 2, y + 16, bw + 4, 8, 4);
      ctx.fill();
      ctx.fillStyle = ready ? GFX_GOLD : 'rgba(255,255,255,0.88)';
      if (fill > 0) {
        ctx.beginPath();
        ctx.roundRect(x - bw / 2, y + 18, Math.max(4, bw * fill), 4, 2);
        ctx.fill();
      }
    }
    // 금빛까지 무엇이 모자란지 한 줄: 사람이 먼저(사람 +1), 그다음 적(적 +3). 다 차면 "금빛!".
    // 장날에는 적이 저절로 차고 사람 1명이 모자란 경우가 대부분이라, 이 한 줄이 "1명만 더" 결정을 만든다.
    const needN = Math.max(0, (pv.nGold || 6) - pv.n);
    const needK = Math.max(0, pv.kGold - pv.K);
    const hint = pv.isGold ? '대폭발' : needN > 0 ? `주민 +${needN}` : needK > 0 ? `적 +${needK}` : '대폭발';
    ctx.font = '800 15px Afterlight, "Noto Sans KR", sans-serif';
    const tw = ctx.measureText(hint).width + 16;
    ctx.fillStyle = pv.isGold ? 'rgba(255,201,74,0.95)' : 'rgba(14,10,24,0.82)';
    ctx.beginPath();
    ctx.roundRect(x - tw / 2, y + 30, tw, 22, 11);
    ctx.fill();
    ctx.fillStyle = pv.isGold ? '#3a2408' : needN > 0 ? '#ffe7a8' : '#ffffff';
    ctx.fillText(hint, x, y + 41.5);
    ctx.restore();
  }

  // 금빛 귀환 동안 카메라가 등대 쪽을 함께 담도록 끌어당기는 지점과 세기(0~0.6). 흡수 동안 피오가 멀어져도
  // 빛기둥이 화면에 들어온다. 피오를 화면 안에 두는 범위 제한은 렌더러가 한다.
  const focus = { x: 0, y: 0, w: 0 };
  function cameraFocus() {
    focus.w = 0;
    for (const fx of goldFx) {
      const t = fx.t;
      const w = (t < 0.2 ? t / 0.2 : t < 1.3 ? 1 : Math.max(0, 1 - (t - 1.3) / 0.7)) * 0.6;
      if (w > focus.w) {
        focus.w = w;
        focus.x = fx.x;
        focus.y = fx.y - 100;
      }
    }
    return focus;
  }

  // 등대 화살표 금빛 판정: 충전됐고 맡기기 인원 n이 금빛 문턱 이상
  function lighthouseGoldReady(state) {
    return state.lighthouse.charge >= 1 && lineWeight(state) >= goldThresholds(state).n;
  }

  return {
    reset,
    handle,
    update,
    addLights,
    drawTowerExtras,
    drawWorldOver,
    drawFxOver,
    drawOverParticles,
    drawSleep,
    drawScreen,
    lighthouseGoldReady,
    cameraFocus,
    goldActive: () => goldFx.length > 0,
  };
}
