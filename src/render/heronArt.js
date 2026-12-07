// 안개 해오라기(v0.13 나루 보스) 그림과 연출. 이번 버전의 유일한 새 큰 자산이다.
// - 겁먹은 큰 물새: 안개빛 흰 몸, 긴 부리에 물고 다니는 훔친 등불, 등에 멘 갈대 바구니 속 누리.
// - 한 마리뿐이라 스프라이트 캐시 대신 매 프레임 벡터로 그린다(단색 채우기 + 미리 구운 빛 스프라이트만, 그라디언트 없음).
// - 날개는 위로 편 모양 하나를 세로로 뒤집어(scale y) 날갯짓을 만든다: 앞날개 가장자리가 늘 머리 쪽을 향한다.
// - 예고(빨간 띠 = 피하기)와 끝점 원(물이면 파란 원 + 물결, 땅이면 회색 원)은 최상위 예고 레이어에서 그린다.
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { HERON } from '../core/config.js';
import { glowSprite } from './particles.js';
import { addTrauma, addFlash, isOnScreen } from './camera.js';

const HR_SCALE = 1.35; // 아트 단위 → 월드 단위(피오의 약 2.5배: 보스다운 존재감)
const HR_INK = '#140f1f';
const HR_PAL = {
  body: '#dfe8eb', shade: '#adbec5', back: '#c3d1d7', wing: '#cfdce1', wingMid: '#93a9b3', wingTip: '#55707c',
  far: '#a7b7be', farMid: '#73888f', farTip: '#3f5561', crest: '#2a3844', beak: '#e7b54a', beakDark: '#ad7c2a', leg: '#d39f4a',
};
// 피격 섬광: 몸 색을 흰빛으로 바꿔 한 번 더 그리지 않고도 맞은 순간이 읽히게 한다.
const HR_FLASH = {
  body: '#ffffff', shade: '#f0f6f8', back: '#ffffff', wing: '#ffffff', wingMid: '#e8f0f4', wingTip: '#c8d8e0',
  far: '#eef4f6', farMid: '#d6e2e8', farTip: '#b0c4ce', crest: '#8aa0b0', beak: '#fff0c0', beakDark: '#f0d090', leg: '#f4d8a0',
};
const HR_HOVER_ALT = 82;
const HR_EYE = '#ffb36a';
const HR_EYE_DEEP = '#ff6144'; // v0.20 깊은 밤: 호박색 눈이 붉은 달빛 쪽으로(bestiaryFx 눈과 같은 섞기)

// 날개 그림자(예고 띠의 차오르는 끝을 미끄러져 가는 어두운 V자). 부드럽게 보이도록 투명도 겹으로 굽는다.
let hrShadowCanvas = null;
function hrWingShadow() {
  if (hrShadowCanvas) return hrShadowCanvas;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 96;
  const c = canvas.getContext('2d');
  c.translate(64, 48);
  for (const [s, a] of [[1.12, 0.12], [1, 0.22], [0.86, 0.35]]) {
    c.save();
    c.scale(s, s);
    c.fillStyle = `rgba(6,10,20,${a})`;
    c.beginPath();
    c.moveTo(26, 0);
    c.quadraticCurveTo(6, -6, -6, -40);
    c.quadraticCurveTo(-14, -20, -24, -6);
    c.lineTo(-34, 0);
    c.lineTo(-24, 6);
    c.quadraticCurveTo(-14, 20, -6, 40);
    c.quadraticCurveTo(6, 6, 26, 0);
    c.fill();
    c.restore();
  }
  hrShadowCanvas = canvas;
  return canvas;
}

// 안개 숨 장판 위의 소용돌이 결(빨간 채움 예고 위에 얹는 안개 무늬)
let hrSwirlCanvas = null;
export function mistSwirlSprite() {
  if (hrSwirlCanvas) return hrSwirlCanvas;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext('2d');
  c.translate(size / 2, size / 2);
  c.lineCap = 'round';
  for (let arm = 0; arm < 3; arm++) {
    for (const [w, a] of [[14, 0.12], [7, 0.22], [3, 0.4]]) {
      c.strokeStyle = `rgba(214,232,238,${a})`;
      c.lineWidth = w;
      c.beginPath();
      for (let j = 0; j <= 20; j++) {
        const u = j / 20;
        const r = 8 + u * 52;
        const ang = (arm / 3) * TAU + u * 2.6;
        if (j === 0) c.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
        else c.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      }
      c.stroke();
    }
  }
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 30);
  g.addColorStop(0, 'rgba(226,240,244,0.5)');
  g.addColorStop(1, 'rgba(226,240,244,0)');
  c.fillStyle = g;
  c.fillRect(-30, -30, 60, 60);
  hrSwirlCanvas = canvas;
  return canvas;
}

// 물결 아이콘(끝점 원 안): 흰 물결 두 줄. 화면 크기에 상관없이 경로로 그린다.
function hrWaveIcon(ctx, x, y, s, color) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [dy, w] of [[-5, 4.2], [5, 4.2]]) {
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      const px = x + (u - 0.5) * 26 * s;
      const py = y + dy * s + Math.sin(u * TAU * 1.5) * 3 * s;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = 'rgba(8,24,48,0.75)';
    ctx.lineWidth = w * s + 2.4;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = w * s;
    ctx.stroke();
  }
}

// (x, y)가 강물(다리 위 제외)인가: 그림만 정하는 데 쓴다(판정은 코어).
function hrInWater(state, x, y) {
  const terrain = state && state.terrain;
  if (!terrain) return false;
  for (const rect of terrain.water) {
    if (x < rect.x || x > rect.x + rect.w || y < rect.y || y > rect.y + rect.h) continue;
    return !terrain.crossings.some(c => c.open && x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
  }
  return false;
}

export function createHeronArt({ ctx, camera, particles, sprites, insideX }) {
  let clock = 0;
  // 화면 쪽 상태(코어 상태를 부드럽게 보여 주기 위한 값만): 고도, 날갯짓 위상, 방향 전환, 상태 시작 시각, 퇴장 연출
  const hv = {
    alt: 120, flap: 0, face: -1, last: null, since: 0, dropDone: false, arrived: false, phase2Seen: false, bx: 0, by: 0, breathAt: -10,
    deadAt: -1, deadX: 0, deadY: 0, deadFace: 1, feathers: 0, popAt: -10, soakAt: -10, riseAt: -10,
    eye: { x: 0, y: 0, dir: 1, show: false, dizzy: false }, lantern: { x: 0, y: 0, on: false }, top: 0, body: { x: 0, y: 0 },
  };
  const P = { tilt: 0, wingS: 1, wingRot: 0, wingLen: 1, farS: 1, droop: 0, hx: 30, hy: -8, nx: 36, ny: 4, beakAng: 0.1, beakLen: 1, beakOpen: 0, crest: 0, legs: 'trail', kick: 0, basket: true, lift: 0 };

  function reset() {
    hv.alt = 120;
    hv.arrived = false;
    hv.phase2Seen = false;
    hv.dropDone = false;
    hv.last = null;
    hv.deadAt = -1;
    hv.popAt = -10;
    hv.soakAt = -10;
    hv.riseAt = -10;
    hv.lantern.on = false;
    hv.eye.show = false;
  }

  const isHeron = boss => Boolean(boss && boss.type === 'heron');

  // ── 사건 → 연출 ──
  function handle(event, state) {
    const p = particles;
    const boss = state && state.boss;
    switch (event.type) {
      case 'heronTelegraph':
        hv.popAt = clock;
        p.spawn({ kind: 'ring', x: event.x2, y: event.y2, size: 8, endSize: HERON.endRadius + 6, life: 0.35, color: event.wet ? '#7cc4ff' : '#c8c8c8', width: 3 });
        return true;
      case 'heronPlunge': {
        // 내리꽂는 순간: 날개 깃털 두 장 + 짧은 흔들림(바람 줄은 그리는 쪽에서)
        const y = event.y - hv.alt * 0.9;
        featherBurst(event.x, y, 2, 120);
        addTrauma(camera, 0.25);
        return true;
      }
      case 'heronSoaked': {
        // 물에 빠짐: 물기둥·물방울·젖은 깃털, 꿈뻑이는 웃음(기절 문구는 발밑에 — 위쪽은 HUD 자리)
        hv.soakAt = clock;
        splash(event.x, event.y, 1.5);
        featherBurst(event.x, event.y - 20, 4, 150);
        p.spawn({ kind: 'text', text: '젖었다! 지금이야!', x: insideX(event.x, event.y + 46), y: event.y + 46, size: 22, life: 1.6, color: '#bfe8ff', additive: false });
        addTrauma(camera, 0.7);
        addFlash(camera, 0.28, '#d8f0ff');
        return true;
      }
      case 'heronRise': {
        hv.riseAt = clock;
        const wet = boss && boss.wet;
        if (wet) splash(event.x, event.y, 0.9);
        else p.burst(event.x, event.y - 4, 12, { kind: 'smoke', color: 'rgba(70,74,70,0.45)', speed: 110, life: 0.6, size: 8, endSize: 18, additive: false, gravity: -20 });
        if (wet) p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 10, endSize: 64, life: 0.4, color: '#6aa6ba', width: 2 });
        featherBurst(event.x, event.y - 30, 1, 100);
        return true;
      }
      case 'mistBreath': {
        // 안개 숨: 고개를 앞으로 내밀며 부리 둘레로 안개를 뿜는다(장판마다 안개 덩이가 날아가 떨어지는 것은 telegraph 'mist'에서)
        hv.breathAt = clock;
        const bx = hv.lantern.x;
        const by = hv.lantern.y - 8;
        p.burst(bx, by, 6, { kind: 'smoke', color: 'rgba(180,206,216,0.35)', speed: 100, life: 0.7, size: 7, endSize: 16, additive: false, drag: 2 });
        return true;
      }
      case 'telegraph':
        if (event.kind !== 'mist') return event.kind === 'plunge';
        if (isHeron(boss)) {
          // 안개 덩이가 해오라기 부리에서 장판 자리로 날아간다(인과가 보이게).
          const sx = hv.lantern.x;
          const sy = hv.lantern.y - 8;
          const t = 0.42;
          p.spawn({ kind: 'glow', x: sx, y: sy, vx: (event.x - sx) / t, vy: (event.y - sy) / t, drag: 0, size: 8, endSize: 15, life: t, color: '#a8ccd8', alpha: 0.4 });
        }
        return true;
      case 'hazardImpact':
        if (event.kind !== 'mist') return false;
        // 안개 장판이 터짐: 옅은 안개 고리와 물방울(잿불 장판의 돌 조각 대신). 흰 연기가 판을 덮지 않게 옅고 적게.
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: event.r * 0.4, endSize: event.r * 1.05, life: 0.3, color: '#6f9cac', width: 2.4 });
        p.burst(event.x, event.y, 4, { kind: 'smoke', color: 'rgba(150,184,196,0.28)', speed: 100, life: 0.55, size: 9, endSize: 18, additive: false, gravity: -10 });
        p.burst(event.x, event.y - 4, 4, { kind: 'dot', color: '#c8e4ec', speed: 140, life: 0.4, size: 1.5, gravity: 300, additive: false });
        addTrauma(camera, 0.2);
        return true;
      case 'bossArrive':
        if (!isHeron(boss)) return false;
        hv.arrived = true;
        featherBurst(event.x, event.y - 100, 4, 150);
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 100, size: 20, endSize: 120, life: 0.5, color: '#8fb8c6', width: 2.4 });
        addTrauma(camera, 0.35);
        return true;
      case 'bossRoar':
        if (!isHeron(boss)) return false;
        // 날갯짓 바람: 옅은 고리 하나 + 깃털 몇 장
        p.spawn({ kind: 'ring', x: event.x, y: event.y - hv.alt, size: 20, endSize: 190, life: 0.55, color: '#8fb8c6', width: 2.6 });
        featherBurst(event.x, event.y - hv.alt, 4, 180);
        addTrauma(camera, 0.4);
        return true;
      case 'bossPhase2':
        if (!isHeron(boss)) return false;
        hv.phase2Seen = true;
        // 겁에 질려 깃을 곤두세운다(빨간 포효 대신 차가운 섬광과 깃털)
        for (let i = 0; i < 2; i++) p.spawn({ kind: 'ring', x: event.x, y: event.y - hv.alt, size: 20, endSize: 230, life: 0.7, color: i === 1 ? '#ffd27a' : '#cfe4ee', width: 4, delay: i * 0.14 });
        featherBurst(event.x, event.y - hv.alt, 12, 260);
        addTrauma(camera, 0.7);
        addFlash(camera, 0.3, '#dcefff');
        return true;
      case 'bossHit':
        if (!isHeron(boss)) return false;
        p.burst(event.x, event.y - hv.alt, 3, { kind: 'spark', color: '#f0f8ff', speed: 150, life: 0.22, size: 2 });
        if (++hv.feathers % 6 === 0) featherBurst(event.x, event.y - hv.alt, 1, 80);
        return true;
      case 'bossDefeated':
        if (!isHeron(boss)) return false;
        hv.deadAt = clock;
        hv.deadX = boss.x;
        hv.deadY = boss.y;
        hv.deadFace = hv.face < 0 ? -1 : 1;
        featherBurst(event.x, event.y - hv.alt, 14, 280);
        p.burst(event.x, event.y - hv.alt, 10, { kind: 'smoke', color: 'rgba(200,220,228,0.35)', speed: 150, life: 1.2, size: 14, endSize: 34, additive: false, gravity: -14 });
        return false; // 렌더러의 공통 격파 연출(빛 폭발·섬광)도 함께 낸다
      case 'nuriFreed':
        if (!isHeron(boss)) return false;
        p.burst(event.x, event.y - 40, 14, { kind: 'shard', color: '#b8a060', speed: 200, life: 0.8, size: 3, gravity: 380, spin: 10, additive: false });
        p.burst(event.x, event.y - 30, 24, { kind: 'glow', color: '#ffb0c8', speed: 130, life: 1, size: 7, gravity: -50 });
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 30, size: 10, endSize: 70, life: 0.6, color: '#ffc0d8', width: 3 });
        return true;
      default:
        return false;
    }
  }

  function splash(x, y, s) {
    const p = particles;
    p.spawn({ kind: 'ring', x, y, size: 10 * s, endSize: 56 * s, life: 0.5, color: '#9fd0e0', width: 3 });
    p.spawn({ kind: 'ring', x, y, size: 6 * s, endSize: 92 * s, life: 0.8, color: '#5f98ac', width: 2, delay: 0.12 });
    p.burst(x, y - 10, Math.round(16 * s), { kind: 'dot', color: '#dff2f8', speed: 240 * s, life: 0.75, size: 2, gravity: 520, additive: false, alpha: 0.9, angle: -Math.PI / 2, spread: 2 });
    p.burst(x, y - 6, Math.round(5 * s), { kind: 'spark', color: '#ffffff', speed: 200 * s, life: 0.3, size: 1.8, angle: -Math.PI / 2, spread: 1.5 });
    p.spawn({ kind: 'glow', x, y: y - 20, size: 34 * s, life: 0.28, color: '#bfe6f4' });
  }

  function featherBurst(x, y, count, speed) {
    // 깃털: 작은 잿빛 흰 조각 몇 장이 천천히 내려앉는다(많으면 피오·적이 묻히므로 적게, 옅게).
    particles.burst(x, y, count, { kind: 'shard', color: '#b9c9cf', speed: speed * 0.7, life: 1.2, size: 2.3, gravity: 36, spin: 2.4, drag: 2.8, additive: false, alpha: 0.7 });
  }

  // ── 매 프레임: 고도·날갯짓·방향을 부드럽게 ──
  function update(dt, state) {
    clock += dt;
    const boss = state.boss;
    if (!isHeron(boss)) return;
    if (boss.state !== hv.last) {
      hv.last = boss.state;
      hv.since = clock;
    }
    const st = boss.state;
    let target = HR_HOVER_ALT + Math.sin(clock * 1.7) * 5;
    let rate = 3.5;
    if (st === 'enter') target = 124;
    else if (st === 'telegraph') target = 100;
    else if (st === 'stun') { target = 0; rate = 30; }
    else if (st === 'recover') { target = 0; rate = 30; }
    if (st === 'plunge') {
      const len = Math.hypot(boss.x2 - boss.x1, boss.y2 - boss.y1) || 1;
      const prog = clamp(Math.hypot(boss.x - boss.x1, boss.y - boss.y1) / len, 0, 1);
      hv.alt = 100 * (1 - prog) ** 1.25;
    } else if (st !== 'dead') {
      hv.alt += (target - hv.alt) * (1 - Math.exp(-rate * dt));
    }
    const rising = st === 'hover' && hv.alt < HR_HOVER_ALT - 12;
    const flapRate = st === 'enter' ? 9.5 : rising ? 14 : st === 'hover' ? 6.6 : 0;
    hv.flap += dt * flapRate;
    const prev = hv.face < 0 ? -1 : 1;
    let face = prev;
    if (st === 'plunge' || st === 'telegraph') {
      if (Math.abs(boss.dirX) > 0.22) face = boss.dirX > 0 ? 1 : -1;
    } else if (Math.abs(state.player.x - boss.x) > 24) {
      face = boss.facing >= 0 ? 1 : -1;
    }
    if (st !== 'dead') hv.face += (face - hv.face) * Math.min(1, dt * 12);
  }

  // 자세: 상태와 시각으로 날개·목·부리·다리를 정한다(P를 재사용, 할당 없음).
  function pose(boss, t) {
    const st = boss.state;
    const since = clock - hv.since;
    P.tilt = 0;
    P.wingRot = 0;
    P.wingLen = 1;
    P.droop = 0;
    P.hx = 30; P.hy = -9; P.nx = 37; P.ny = 5;
    P.beakAng = 0.12;
    P.beakLen = 1;
    P.beakOpen = 0;
    P.crest = 0;
    P.legs = 'trail';
    P.kick = 0;
    P.lift = 0;
    // 기본 날갯짓(위로 1 ~ 아래로 -0.85)
    let s = 0.075 + 0.925 * Math.sin(hv.flap);
    if (st === 'hover' && (t * 0.23) % 1 > 0.78 && hv.alt > HR_HOVER_ALT - 8) s = 0.32 + Math.sin(t * 3) * 0.05; // 가끔 날개를 펴고 미끄러진다
    P.wingS = s;
    P.farS = 0.075 + 0.925 * Math.sin(hv.flap - 0.35);
    const breath = clock - hv.breathAt;
    if (st === 'hover' && breath < 0.7) {
      // 숨을 내쉬는 0.7초: 목을 앞으로 쭉 내밀고 부리를 살짝 숙인다.
      const k = Math.sin((breath / 0.7) * Math.PI);
      P.hx += 9 * k;
      P.hy += 3 * k;
      P.nx += 6 * k;
      P.beakAng = 0.12 + 0.28 * k;
      P.crest = -0.3 * k;
    }
    if (st === 'telegraph') {
      // 예고: 몸을 젖혀 날개를 높이 들고, 목을 움츠렸다가 부리로 끝점을 겨눈다.
      const k = clamp(1 - boss.timer / (boss.telegraphMax || 1), 0, 1);
      P.tilt = -0.28 - k * 0.1;
      P.wingS = 1;
      P.farS = 0.96;
      P.wingRot = -0.12 + Math.sin(t * 40) * 0.03;
      P.hx = 20 - k * 4; P.hy = -20 - k * 2; P.nx = 30; P.ny = -2;
      const aim = Math.atan2(boss.y2 - (boss.y - hv.alt), Math.abs(boss.x2 - boss.x) + 1);
      P.beakAng = clamp(aim - P.tilt, -0.2, 1.35);
      P.crest = -0.25;
    } else if (st === 'plunge') {
      // 내리꽂기: 부리를 앞세운 창 모양. 날개는 뒤로 바짝 접는다.
      P.wingS = 0.62;
      P.farS = 0.58;
      P.wingRot = -1.28; // 위로 편 날개를 반시계로 눕혀 꼬리 쪽으로 바짝 접는다
      P.wingLen = 0.8;
      P.hx = 40; P.hy = -1; P.nx = 32; P.ny = -2;
      P.beakAng = 0;
      P.crest = -0.4;
    } else if (st === 'stun') {
      // 젖어서 기절: 물에 주저앉아 날개가 축 처지고, 목이 앞으로 늘어진다. 가끔 몸을 부르르 턴다.
      const shake = (since % 1.1) < 0.28;
      P.tilt = 0.08 + (shake ? Math.sin(t * 60) * 0.06 : 0);
      P.wingS = -0.62;
      P.farS = -0.58;
      P.wingRot = 0.95 + (shake ? Math.sin(t * 50) * 0.08 : Math.sin(t * 1.4) * 0.04); // 아래로 뒤집은 날개를 꼬리 쪽 물 위로 눕힌다
      P.wingLen = 1.05;
      P.droop = 1;
      P.hx = 33 + Math.sin(t * 2.2) * 2; P.hy = 6; P.nx = 36; P.ny = -12;
      P.beakAng = 0.55;
      P.crest = 1;
      P.legs = 'none';
      P.lift = 3;
    } else if (st === 'recover') {
      // 땅에 부리가 박혔다: 엉덩이를 들고 버둥거린다.
      P.tilt = 0.78;
      P.wingS = 0.45 + Math.sin(t * 22) * 0.4;
      P.farS = 0.4 + Math.sin(t * 22 - 0.5) * 0.35;
      P.wingRot = -0.35;
      P.hx = 38; P.hy = 4; P.nx = 30; P.ny = -4;
      P.beakAng = 0.1;
      P.beakLen = 0.5;
      P.legs = 'stuck';
      P.kick = Math.sin(t * 18);
      P.lift = 24;
    }
    return P;
  }

  // 몸 좌표(오른쪽을 봄, 아트 단위) → 월드 좌표
  function toWorld(out, ox, oy, face, tilt, lx, ly) {
    const c = Math.cos(tilt);
    const s = Math.sin(tilt);
    const x = (lx * c - ly * s) * HR_SCALE;
    const y = (lx * s + ly * c) * HR_SCALE;
    out.x = ox + x * face;
    out.y = oy + y;
    return out;
  }
  const tmp = { x: 0, y: 0 };
  const tmp2 = { x: 0, y: 0 };

  function drawWing(pal, far, S, rot, len, droop) {
    const wing = far ? pal.far : pal.wing;
    const mid = far ? pal.farMid : pal.wingMid;
    const tip = far ? pal.farTip : pal.wingTip;
    ctx.save();
    ctx.rotate(rot);
    // 날개(위로 편 모양)를 세로로 뒤집어 날갯짓을 만든다. 경로는 배율 아래에서 만들고,
    // 외곽선은 배율을 되돌린 뒤 그어 날개가 납작해져도 선 굵기가 같다.
    ctx.save();
    ctx.scale(len, S);
    ctx.beginPath();
    ctx.moveTo(7, 2);
    ctx.quadraticCurveTo(9, -22, 1, -36);
    ctx.quadraticCurveTo(-6, -50, -16, -58);
    ctx.lineTo(-19, -52);
    ctx.lineTo(-23, -55);
    ctx.lineTo(-24, -47);
    ctx.lineTo(-29, -48);
    ctx.lineTo(-27, -39);
    ctx.quadraticCurveTo(-26 - droop * 4, -20, -15, 2);
    ctx.closePath();
    ctx.fillStyle = mid;
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = HR_INK;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.save();
    ctx.scale(len, S);
    // 덮깃(안쪽 밝은 부분)
    ctx.beginPath();
    ctx.moveTo(6, 1);
    ctx.quadraticCurveTo(8, -20, 0, -32);
    ctx.quadraticCurveTo(-10, -26, -14, -10);
    ctx.quadraticCurveTo(-12, -2, -12, 2);
    ctx.closePath();
    ctx.fillStyle = wing;
    ctx.fill();
    // 날개 끝 어두운 깃
    ctx.beginPath();
    ctx.moveTo(-6, -48);
    ctx.quadraticCurveTo(-10, -53, -16, -58);
    ctx.lineTo(-19, -52);
    ctx.lineTo(-23, -55);
    ctx.lineTo(-24, -47);
    ctx.lineTo(-29, -48);
    ctx.lineTo(-27, -39);
    ctx.quadraticCurveTo(-20, -40, -6, -48);
    ctx.closePath();
    ctx.fillStyle = tip;
    ctx.fill();
    // 깃 결
    ctx.beginPath();
    for (const [x0, y0, x1, y1] of [[-2, -14, -18, -22], [-4, -24, -22, -32], [-6, -34, -24, -42]]) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
    ctx.restore();
    ctx.strokeStyle = far ? 'rgba(30,44,54,0.35)' : 'rgba(40,60,72,0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    if (droop > 0) {
      // 젖은 깃: 끝에 물방울이 맺힌다.
      ctx.fillStyle = '#cfeefa';
      for (const [x, y] of [[-20, -54], [-26, -46], [-12, -56]]) {
        ctx.beginPath();
        ctx.arc(x * len, (y + 3) * S, 1.6, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 새 한 마리를 그린다(ox, oy = 몸 중심 월드 좌표, face = ±1, alpha). nuri: 바구니에 누리가 있는지.
  function drawBird(pose, pal, ox, oy, face, alpha, nuri, lanternOn) {
    const tilt = pose.tilt;
    if (alpha <= 0.01) return;
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(face * HR_SCALE, HR_SCALE);
    ctx.rotate(tilt);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // 1) 먼 쪽 날개
    ctx.save();
    ctx.translate(2, -10);
    drawWing(pal, true, pose.farS * 0.92, pose.wingRot + 0.08, pose.wingLen * 0.94, pose.droop);
    ctx.restore();
    // 2) 다리
    if (pose.legs === 'trail') {
      for (const [y0, y1] of [[7, 9], [9, 13]]) {
        ctx.beginPath();
        ctx.moveTo(-6, y0);
        ctx.quadraticCurveTo(-26, y1 + 1, -46, y1);
        ctx.strokeStyle = HR_INK;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.strokeStyle = pal.leg;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    } else if (pose.legs === 'stuck' || pose.legs === 'stand') {
      const kick = pose.kick * 4;
      for (const [x0, k] of [[-4, 1], [3, -1]]) {
        ctx.beginPath();
        ctx.moveTo(x0, 9);
        ctx.lineTo(x0 - 6 + kick * k, 22);
        ctx.lineTo(x0 - 2 + kick * k, 34);
        ctx.strokeStyle = HR_INK;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.strokeStyle = pal.leg;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
    // 3) 꽁지깃
    ctx.beginPath();
    ctx.moveTo(-26, -1); ctx.lineTo(-39, -4); ctx.lineTo(-37, 0); ctx.lineTo(-40, 3); ctx.lineTo(-27, 4);
    ctx.closePath();
    ctx.fillStyle = pal.wingMid;
    ctx.fill();
    ctx.strokeStyle = HR_INK;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // 4) 몸통
    ctx.beginPath();
    ctx.moveTo(-32, -1);
    ctx.quadraticCurveTo(-18, -11.5, 2, -10.5);
    ctx.quadraticCurveTo(19, -10, 23, -2);
    ctx.quadraticCurveTo(24, 8, 8, 9.5);
    ctx.quadraticCurveTo(-13, 11, -25, 3);
    ctx.closePath();
    ctx.fillStyle = pal.body;
    ctx.fill();
    ctx.strokeStyle = HR_INK;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = pal.shade;
    ctx.beginPath();
    ctx.moveTo(-22, 4); ctx.quadraticCurveTo(-6, 10.5, 10, 8); ctx.quadraticCurveTo(-2, 7, -22, 4);
    ctx.fill();
    ctx.fillStyle = pal.back;
    ctx.beginPath();
    ctx.moveTo(-27, -3); ctx.quadraticCurveTo(-14, -10.5, 4, -9.6); ctx.quadraticCurveTo(-8, -5, -27, -3);
    ctx.fill();
    // 어깨의 검은 무늬(해오라기다운 표시)
    ctx.fillStyle = pal.crest;
    ctx.beginPath();
    ctx.ellipse(15, -5, 4.2, 2.6, -0.5, 0, TAU);
    ctx.fill();
    if (pose.droop > 0) {
      // 젖어 뭉친 가슴 깃(뾰족뾰족)
      ctx.strokeStyle = 'rgba(90,110,120,0.7)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) { ctx.moveTo(-14 + i * 5, 8); ctx.lineTo(-15 + i * 5, 12); }
      ctx.stroke();
    }
    // 5) 목(S자) + 머리 + 댕기깃 + 부리
    const hx = pose.hx;
    const hy = pose.hy;
    ctx.beginPath();
    ctx.moveTo(17, -5);
    ctx.quadraticCurveTo(pose.nx, pose.ny, hx, hy);
    ctx.strokeStyle = HR_INK;
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = pal.body;
    ctx.lineWidth = 6.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(80,100,112,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(19, -2);
    ctx.quadraticCurveTo(pose.nx + 1.5, pose.ny + 1.5, hx + 1, hy + 3);
    ctx.stroke();
    // 댕기깃(머리 뒤로 늘어진 검은 깃 두 가닥)
    const cd = pose.crest * 9;
    ctx.strokeStyle = pal.crest;
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(hx - 3, hy - 3);
    ctx.quadraticCurveTo(hx - 13, hy - 8 + cd * 0.4, hx - 25, hy - 6 + cd);
    ctx.moveTo(hx - 3, hy - 1.6);
    ctx.quadraticCurveTo(hx - 12, hy - 3 + cd * 0.4, hx - 21, hy + 1 + cd);
    ctx.stroke();
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(pose.beakAng * 0.45);
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.6, 5.2, 0, 0, TAU);
    ctx.fillStyle = pal.body;
    ctx.fill();
    ctx.strokeStyle = HR_INK;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // 검은 눈썹 줄(눈에서 댕기깃까지)
    ctx.fillStyle = pal.crest;
    ctx.beginPath();
    ctx.moveTo(-5.6, -2.6); ctx.quadraticCurveTo(0, -5.4, 4.4, -2.6); ctx.quadraticCurveTo(0, -3.4, -5.6, -1);
    ctx.fill();
    ctx.restore();
    // 부리(머리 앞에서 beakAng 방향으로)
    ctx.save();
    ctx.translate(hx + Math.cos(pose.beakAng) * 5, hy + Math.sin(pose.beakAng) * 5);
    ctx.rotate(pose.beakAng);
    const bl = 25 * pose.beakLen;
    const open = pose.beakOpen * 4;
    ctx.beginPath();
    ctx.moveTo(0, -2.6); ctx.lineTo(bl, 0); ctx.lineTo(0, 0.4);
    ctx.closePath();
    ctx.fillStyle = pal.beak;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0.4); ctx.lineTo(bl - 2, 0.8 + open); ctx.lineTo(0, 2.6);
    ctx.closePath();
    ctx.fillStyle = pal.beakDark;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -2.6); ctx.lineTo(bl, 0); ctx.lineTo(bl - 2, 0.8 + open); ctx.lineTo(0, 2.6);
    ctx.strokeStyle = HR_INK;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
    // 6) 가까운 날개
    ctx.save();
    ctx.translate(5, -9);
    drawWing(pal, false, pose.wingS, pose.wingRot, pose.wingLen, pose.droop);
    ctx.restore();
    ctx.restore();
    // 월드 좌표로: 부리 끝(등불 고리), 눈, 바구니 자리, 맨 위
    const beakTipX = hx + Math.cos(pose.beakAng) * (5 + 25 * pose.beakLen);
    const beakTipY = hy + Math.sin(pose.beakAng) * (5 + 25 * pose.beakLen);
    toWorld(tmp, ox, oy, face, tilt, beakTipX, beakTipY);
    if (pose.beakLen < 0.7) {
      // 부리가 땅에 박혔다: 등불은 부리 밑동에서 미끄러져 머리 옆 땅에 걸려 있다.
      toWorld(tmp, ox, oy, face, tilt, hx + 6, hy + 6);
    }
    hv.lantern.x = tmp.x;
    hv.lantern.y = tmp.y + 9;
    toWorld(tmp2, ox, oy, face, tilt, hx + 2.4, hy - 1.4);
    hv.eye.x = tmp2.x;
    hv.eye.y = tmp2.y;
    hv.eye.dir = face;
    hv.top = oy - 84;
    // 7) 바구니와 누리(등 위, 늘 똑바로 선다) — 날개 위에 그려 누리가 늘 보인다.
    toWorld(tmp2, ox, oy, face, tilt, -9, -13);
    hv.bx = tmp2.x;
    hv.by = tmp2.y;
    drawBasket(tmp2.x, tmp2.y, nuri, alpha);
    // 8) 부리에 매단 등불(늘 아래로 늘어진다)
    if (lanternOn) drawLantern(tmp.x, tmp.y, alpha);
    if (alpha < 1) ctx.globalAlpha = 1;
  }

  function drawBasket(x, y, nuri, alpha) {
    // 갈대 바구니: 뒤판 → 누리 → 엮은 앞판
    ctx.fillStyle = '#5a4428';
    ctx.beginPath();
    ctx.ellipse(x, y - 4, 13, 5, 0, Math.PI, TAU);
    ctx.fill();
    if (nuri) sprites.draw(ctx, 'villager', x, y + 3, { time: clock, named: 'nuri', pose: 'crouch', scale: 0.64, alpha });
    ctx.beginPath();
    ctx.moveTo(-13 + x, y - 4);
    ctx.quadraticCurveTo(x - 12, y + 7, x, y + 8);
    ctx.quadraticCurveTo(x + 12, y + 7, x + 13, y - 4);
    ctx.quadraticCurveTo(x, y - 1, x - 13, y - 4);
    ctx.closePath();
    ctx.fillStyle = '#b8955a';
    ctx.fill();
    ctx.strokeStyle = HR_INK;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(90,64,30,0.75)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let i = -2; i <= 2; i++) { ctx.moveTo(x + i * 4.6, y - 2.4); ctx.lineTo(x + i * 4, y + 6.4); }
    ctx.moveTo(x - 11, y + 1.6); ctx.quadraticCurveTo(x, y + 4.6, x + 11, y + 1.6);
    ctx.stroke();
    // 끈(몸통에 둘러 묶음)
    ctx.strokeStyle = '#7a5a30';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - 12, y - 3); ctx.lineTo(x - 15, y + 10);
    ctx.moveTo(x + 12, y - 3); ctx.lineTo(x + 15, y + 10);
    ctx.stroke();
  }

  function drawLantern(x, y, alpha) {
    const swing = Math.sin(clock * 3.1) * 1.5;
    ctx.strokeStyle = '#3a2a1e';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y - 9);
    ctx.lineTo(x + swing, y - 4);
    ctx.stroke();
    const lx = x + swing;
    ctx.fillStyle = HR_INK;
    ctx.fillRect(lx - 5, y - 5, 10, 13);
    ctx.fillStyle = '#ffc864';
    ctx.fillRect(lx - 4, y - 4, 8, 11);
    ctx.fillStyle = '#fff6d8';
    ctx.fillRect(lx - 2.2, y - 1.6, 4.4, 6);
    ctx.fillStyle = '#6a4626';
    ctx.fillRect(lx - 5.4, y - 5.6, 10.8, 2);
    ctx.fillRect(lx - 4.6, y + 6.4, 9.2, 1.8);
    hv.lantern.x = lx;
    hv.lantern.y = y + 1;
    hv.lantern.on = alpha > 0.05;
  }

  // ── 그림자(인물 아래, 땅 레이어): 높이 날수록 작고 옅다 ──
  function drawShadow(state) {
    const boss = state.boss;
    if (!isHeron(boss)) return;
    let x = boss.x;
    let y = boss.y;
    let alt = hv.alt;
    let a = 1;
    if (boss.state === 'dead') {
      const r = retreat();
      if (!r) return;
      x = r.x; y = r.y; alt = r.alt; a = r.alpha;
    }
    if (!isOnScreen(camera, x, y, 120)) return;
    const k = clamp(1 - alt / 260, 0.35, 1);
    ctx.globalAlpha = 0.42 * k * a;
    ctx.fillStyle = '#03070c';
    ctx.beginPath();
    ctx.ellipse(x, y, 40 * k, 11 * k, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // 퇴장 연출(쓰러진 뒤): 날개를 접고 고개를 숙였다가, 낮게 날아 둥지 쪽으로 사라진다.
  const ret = { x: 0, y: 0, alt: 0, alpha: 1, face: 1, phase: 0 };
  function retreat() {
    if (hv.deadAt < 0) return null;
    const t = clock - hv.deadAt;
    if (t > 4.4) return null;
    ret.face = hv.deadFace;
    if (t < 1.3) {
      ret.x = hv.deadX;
      ret.y = hv.deadY;
      ret.alt = Math.max(0, hv.alt * (1 - t / 0.5));
      ret.alpha = 1;
      ret.phase = 0;
      return ret;
    }
    const u = (t - 1.3) / 3.1;
    const nest = HERON.nest;
    ret.face = nest.x >= hv.deadX ? 1 : -1;
    ret.x = lerp(hv.deadX, nest.x, easeOutCubic(u) * 0.7);
    ret.y = lerp(hv.deadY, nest.y, easeOutCubic(u) * 0.7);
    ret.alt = 70 * Math.min(1, u * 2.5);
    ret.alpha = clamp(1 - (t - 2.8) / 1.6, 0, 1);
    ret.phase = 1;
    return ret;
  }

  // ── 본체 그리기. airborne: 하늘(인물 위) 패스인지. 반환: 그렸는지 ──
  function draw(state, airborne) {
    const boss = state.boss;
    if (!isHeron(boss)) return false;
    hv.eye.show = false;
    hv.lantern.on = false;
    const pal = boss.flash > 0 ? HR_FLASH : HR_PAL;
    if (boss.state === 'dead') {
      const r = retreat();
      if (!r) return false;
      const fly = r.phase === 1;
      if (airborne !== fly) return false;
      const p = P;
      p.tilt = fly ? -0.1 : 0.05;
      p.wingRot = fly ? 0 : -1.45;
      p.wingLen = fly ? 1 : 0.7;
      p.wingS = fly ? 0.075 + 0.925 * Math.sin(clock * 8) : 0.52;
      p.farS = fly ? 0.075 + 0.925 * Math.sin(clock * 8 - 0.35) : 0.48;
      p.droop = 0;
      const bow = fly ? 0 : clamp((clock - hv.deadAt - 0.5) / 0.5, 0, 1);
      p.hx = 28; p.hy = -6 + bow * 14; p.nx = 34; p.ny = -12 + bow * 4;
      p.beakAng = 0.2 + bow * 0.9;
      p.beakLen = 1;
      p.beakOpen = 0;
      p.crest = 0.8;
      p.legs = fly ? 'trail' : 'stand';
      p.kick = 0;
      // 물 위에서 쓰러졌으면(젖은 채) 선 자세 대신 물에 앉은 채로 날개를 접는다.
      const wet = !fly && hrInWater(state, r.x, r.y);
      if (wet) p.legs = 'none';
      const oy = r.y - (fly ? r.alt : wet ? 4 : Math.max(r.alt, 34 * HR_SCALE));
      if (wet) drawWaterRing(r.x, r.y);
      drawBird(p, HR_PAL, r.x, oy, r.face, r.alpha, false, true);
      if (wet) drawWaterFront(r.x, r.y);
      return true;
    }
    const st = boss.state;
    const grounded = st === 'stun' || st === 'recover';
    if (airborne === grounded) return false;
    const p = pose(boss, clock);
    const shake = st === 'telegraph' ? Math.sin(clock * 50) * 1.5 : boss.stagger > 0 ? Math.sin(clock * 70) * 3 : 0;
    const ox = boss.x + shake;
    const oy = boss.y - hv.alt - p.lift - (grounded ? 0 : 10);
    let face = hv.face;
    if (Math.abs(face) < 0.12) face = face < 0 ? -0.12 : 0.12;
    if (st === 'plunge') {
      // 부리가 진행 방향을 향하게 몸을 돌린다(고도가 줄어드는 만큼 화면 아래쪽으로 기운다).
      const len = Math.hypot(boss.x2 - boss.x1, boss.y2 - boss.y1) || 1;
      const vx = Math.abs(boss.dirX) * len;
      const vy = boss.dirY * len + 100;
      p.tilt = Math.atan2(vy, Math.max(1, vx));
    }
    if (st === 'stun') drawWaterRing(boss.x, boss.y);
    drawBird(p, pal, ox, oy, face, 1, true, true);
    if (st === 'stun') drawWaterFront(boss.x, boss.y);
    if (st === 'plunge') drawStreaks(boss, ox, oy);
    hv.eye.show = true;
    hv.eye.dizzy = st === 'stun';
    hv.body.x = ox;
    hv.body.y = oy;
    return true;
  }

  // 물에 주저앉은 자리: 뒤쪽 물결 고리(몸 아래)와 앞쪽 수면(몸 아랫부분을 덮어 반쯤 잠긴 것처럼)
  function drawWaterRing(x, y) {
    // 주저앉은 자리에서 잔물결 두 겹이 번진다.
    for (let i = 0; i < 2; i++) {
      const k = (clock * 0.8 + i * 0.5) % 1;
      ctx.strokeStyle = `rgba(190,230,240,${0.55 * (1 - k)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y, 34 + k * 46, 9 + k * 12, 0, 0, TAU);
      ctx.stroke();
    }
  }
  function drawWaterFront(x, y) {
    ctx.fillStyle = 'rgba(15,42,54,0.92)';
    ctx.beginPath();
    ctx.ellipse(x, y + 1, 44, 9, 0, 0, Math.PI);
    ctx.lineTo(x - 44, y + 1);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,236,246,0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(x, y + 1, 44, 6, 0, Math.PI * 1.02, Math.PI * 1.98, true);
    ctx.stroke();
    // 몸을 털 때 물방울이 튄다.
    const since = clock - hv.since;
    if ((since % 1.1) < 0.05 && Math.random() < 0.5) particles.burst(x, y - 26, 6, { kind: 'dot', color: '#dff4fa', speed: 140, life: 0.5, size: 1.6, gravity: 360, additive: false });
  }

  function drawStreaks(boss, ox, oy) {
    // 내리꽂는 동안 몸 뒤로 바람 줄 세 가닥
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const bx = -boss.dirX;
    const by = -boss.dirY - 0.25;
    const l = Math.hypot(bx, by) || 1;
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * 12;
      const px = ox + (-by / l) * off;
      const py = oy + (bx / l) * off;
      ctx.globalAlpha = 0.45 - Math.abs(i - 1) * 0.15;
      ctx.strokeStyle = '#e8f6ff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(px + (bx / l) * 30, py + (by / l) * 30);
      ctx.lineTo(px + (bx / l) * (90 + i * 10), py + (by / l) * (90 + i * 10));
      ctx.stroke();
    }
    ctx.restore();
  }

  // ── 조명 위: 등불 빛무리, 눈(발광 두 개), 기절 표시 ──
  function drawEyes(state) {
    const boss = state.boss;
    if (!isHeron(boss)) return;
    ctx.globalCompositeOperation = 'lighter';
    if (hv.lantern.on) {
      ctx.globalAlpha = 0.6 + 0.15 * Math.sin(clock * 6.3);
      ctx.drawImage(glowSprite('#ffcf7a', 64), hv.lantern.x - 16, hv.lantern.y - 16, 32, 32);
    }
    if (hv.eye.show) {
      const x = hv.eye.x;
      const y = hv.eye.y;
      const d = hv.eye.dir < 0 ? -1 : 1;
      if (hv.eye.dizzy) {
        // 젖어 기절: 눈을 질끈 감고(빛나는 > < ) 머리 위로 물방울 별이 돈다.
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = '#ffe0b0';
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (const side of [-1, 1]) {
          const ex = x + side * 2.6 * d;
          ctx.moveTo(ex - 2 * d * side, y - 2);
          ctx.lineTo(ex + 0.6 * d * side, y);
          ctx.lineTo(ex - 2 * d * side, y + 2);
        }
        ctx.stroke();
        // 머리 위를 도는 물방울 셋(어지러움) — 웃기되 아프지 않게
        for (let i = 0; i < 3; i++) {
          const a = clock * 4 + (i * TAU) / 3;
          const sx = x + Math.cos(a) * 18;
          const sy = y - 20 + Math.sin(a) * 6;
          ctx.beginPath();
          ctx.moveTo(sx, sy - 5);
          ctx.quadraticCurveTo(sx + 3.6, sy, sx, sy + 3);
          ctx.quadraticCurveTo(sx - 3.6, sy, sx, sy - 5);
          ctx.fillStyle = 'rgba(10,30,44,0.7)';
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = 'rgba(10,30,44,0.7)';
          ctx.stroke();
          ctx.fillStyle = '#cfeefa';
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'lighter';
      } else {
        // 발광 눈 두 개: 흰 머리 위에서도 보이게 어두운 테 + 호박색 홍채 + 흰 점, 그 위에 빛무리(가산)
        const hot = boss.state === 'telegraph' ? 1 : 0.75;
        const eyeColor = state.difficulty === 'deep' ? HR_EYE_DEEP : HR_EYE;
        const eye = glowSprite(eyeColor, 32);
        ctx.globalCompositeOperation = 'source-over';
        for (const side of [-1, 1]) {
          const ex = x + side * 2.3;
          ctx.fillStyle = '#2a160c';
          ctx.beginPath();
          ctx.arc(ex, y, 1.9, 0, TAU);
          ctx.fill();
          ctx.fillStyle = eyeColor;
          ctx.beginPath();
          ctx.arc(ex, y, 1.25, 0, TAU);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'lighter';
        for (const side of [-1, 1]) {
          const ex = x + side * 2.3;
          ctx.globalAlpha = hot;
          ctx.drawImage(eye, ex - 4.5, y - 4.5, 9, 9);
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#fff4e6';
          ctx.beginPath();
          ctx.arc(ex + 0.3 * d, y - 0.3, 0.55, 0, TAU);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // 등불 빛(조명 레이어): 해오라기는 훔친 등불 빛으로 어둠 속에서도 보인다.
  function addLights(lighting, state) {
    const boss = state.boss;
    if (!isHeron(boss) || !hv.lantern.on) return;
    lighting.add(hv.lantern.x, hv.lantern.y, 120, 0.9, '#ffcf7a', 0.26);
    if (boss.state !== 'dead') lighting.add(hv.body.x, hv.body.y, 90, 0.6);
  }

  // ── 예고(최상위 레이어): 빨간 띠(피하기) + 날개 그림자 + 끝점 원(물=파란 원·물결 / 땅=회색 원) ──
  function drawTelegraph(state, blinkOn) {
    const boss = state.boss;
    if (!isHeron(boss) || boss.state !== 'telegraph') return;
    const k = clamp(1 - boss.timer / (boss.telegraphMax || 1), 0, 1);
    const white = boss.timer < 0.3 && blinkOn;
    const dx = boss.x2 - boss.x1;
    const dy = boss.y2 - boss.y1;
    const len = Math.hypot(dx, dy) || 1;
    const half = HERON.width / 2;
    ctx.save();
    ctx.translate(boss.x1, boss.y1);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = 'rgba(255,60,60,0.08)';
    ctx.fillRect(0, -half, len, half * 2);
    ctx.fillStyle = white ? 'rgba(255,255,255,0.32)' : 'rgba(255,70,60,0.24)';
    ctx.fillRect(0, -half, len * k, half * 2);
    // 날개 그림자가 차오르는 끝을 따라 미끄러진다.
    ctx.globalAlpha = 0.55;
    ctx.drawImage(hrWingShadow(), len * k - 52, -half * 1.05, 80, half * 2.1);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = white ? '#ffffff' : '#ff5a4a';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, -half, len, half * 2);
    ctx.fillStyle = white ? '#ffffff' : 'rgba(255,120,100,0.8)';
    for (let i = 1; i <= 3; i++) {
      const ax = (len - HERON.endRadius) * (i / 4);
      ctx.beginPath();
      ctx.moveTo(ax + 12, 0); ctx.lineTo(ax - 4, -12); ctx.lineTo(ax - 4, 12);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // 끝점 원: 나타날 때 톡 커진다.
    const pop = clamp((clock - hv.popAt) / 0.25, 0, 1);
    const R = HERON.endRadius * (pop < 1 ? 0.6 + 0.4 * easeOutCubic(pop) + Math.sin(pop * Math.PI) * 0.12 : 1);
    const x = boss.x2;
    const y = boss.y2;
    ctx.beginPath();
    ctx.arc(x, y, R, 0, TAU);
    if (boss.wet) {
      ctx.fillStyle = white ? 'rgba(220,240,255,0.75)' : `rgba(34,118,226,${0.55 + 0.15 * k})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(6,20,44,0.8)';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = white ? '#ffffff' : '#8fd0ff';
      ctx.lineWidth = 3.4;
      ctx.stroke();
      hrWaveIcon(ctx, x, y + Math.sin(clock * 4) * 1.2, R / 40, '#ffffff');
      // 물이 기다린다: 원 밖으로 잔물결이 퍼진다.
      const rk = (clock * 1.4) % 1;
      ctx.globalAlpha = 0.6 * (1 - rk);
      ctx.strokeStyle = '#8fd0ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, R + 4 + rk * 18, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      // 땅: 갈색 흙 원 + 굵은 금. 물(파란 원·물결)과 색과 모양이 모두 다르게(검토 게이트 P0). 막바지에는 땅이 떨린다.
      const jx = k > 0.7 && !white ? Math.sin(clock * 46) * 1.4 : 0;
      ctx.fillStyle = white ? 'rgba(255,255,255,0.6)' : `rgba(132,92,52,${0.6 + 0.12 * k})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,12,6,0.8)';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = white ? '#ffffff' : '#f0c48a';
      ctx.lineWidth = 3.4;
      ctx.stroke();
      const s = R / 40;
      ctx.strokeStyle = white ? 'rgba(60,40,20,0.8)' : 'rgba(40,22,8,0.85)';
      ctx.lineWidth = 3.2 * s;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x + jx - 18 * s, y - 8 * s); ctx.lineTo(x + jx - 5 * s, y + 3 * s); ctx.lineTo(x + jx + 4 * s, y - 6 * s); ctx.lineTo(x + jx + 19 * s, y + 7 * s);
      ctx.moveTo(x + jx - 5 * s, y + 3 * s); ctx.lineTo(x + jx - 8 * s, y + 17 * s);
      ctx.moveTo(x + jx + 4 * s, y - 6 * s); ctx.lineTo(x + jx + 7 * s, y - 18 * s);
      ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'miter';
    }
  }

  // 피오가 예고 띠 안이거나 해오라기 그림에 가려졌는지(렌더러의 피오 실루엣 판단)
  function hidesPlayer(state) {
    const boss = state.boss;
    if (!isHeron(boss) || boss.state === 'dead') return false;
    const pl = state.player;
    if (boss.state === 'telegraph') {
      const dx = pl.x - boss.x1;
      const dy = pl.y - boss.y1;
      const len = Math.hypot(boss.x2 - boss.x1, boss.y2 - boss.y1) || 1;
      const ux = (boss.x2 - boss.x1) / len;
      const uy = (boss.y2 - boss.y1) / len;
      const along = dx * ux + dy * uy;
      const side = Math.abs(-dx * uy + dy * ux);
      if (along > 0 && along < len + HERON.endRadius && side < HERON.width / 2 + 10) return true;
    }
    return Math.abs(pl.x - hv.body.x) < 70 && pl.y - 30 < hv.body.y + 30 && pl.y - 30 > hv.body.y - 80;
  }

  // ── 새벽(나루): 해오라기가 낮게 날아와 배다리 등불에 부리의 등불을 내려놓고 둥지로 돌아간다(0.6~2.4초) ──
  const DAWN_DROP = 1.45;
  function drawDawn(t, lamp, onDrop) {
    if (t < 0.6 || t > 2.6) return;
    const p = P;
    const from = { x: lamp.x - 330, y: lamp.y - 170 };
    const to = { x: lamp.x - 70, y: lamp.y - 6 };
    let x;
    let y;
    const face = 1;
    let alpha = 1;
    if (t < DAWN_DROP) {
      const u = easeOutCubic((t - 0.6) / (DAWN_DROP - 0.6));
      x = lerp(from.x, to.x, u);
      y = lerp(from.y, to.y, u) - Math.sin(u * Math.PI) * 20;
    } else {
      // 내려놓은 뒤: 몸을 돌려 북동쪽(둥지)으로 날아오른다.
      const u = (t - DAWN_DROP) / (2.6 - DAWN_DROP);
      x = to.x + u * 220;
      y = to.y - u * 170;
      alpha = clamp(1 - (u - 0.55) / 0.45, 0, 1);
      if (!hv.dropDone) {
        hv.dropDone = true;
        onDrop();
        particles.spawn({ kind: 'ring', x: lamp.x, y: lamp.y, size: 8, endSize: 60, life: 0.6, color: '#ffd45a', width: 3 });
        particles.burst(lamp.x, lamp.y, 14, { kind: 'spark', color: '#ffe08a', speed: 160, life: 0.5, size: 2 });
        featherBurst(x, y, 3, 80);
      }
    }
    p.tilt = t < DAWN_DROP ? 0.12 : -0.25;
    p.wingRot = 0;
    p.wingLen = 1;
    p.wingS = 0.075 + 0.925 * Math.sin(clock * (t < DAWN_DROP ? 7 : 11));
    p.farS = 0.075 + 0.925 * Math.sin(clock * (t < DAWN_DROP ? 7 : 11) - 0.35);
    p.droop = 0;
    p.hx = 30; p.hy = -8; p.nx = 37; p.ny = 5;
    p.beakAng = t < DAWN_DROP ? 0.35 : 0.1;
    p.beakLen = 1;
    p.beakOpen = 0;
    p.crest = 0;
    p.legs = 'trail';
    p.kick = 0;
    drawBird(p, HR_PAL, x, y, face, alpha, false, t < DAWN_DROP);
  }

  return {
    reset,
    handle,
    update,
    draw,
    drawShadow,
    drawEyes,
    drawTelegraph,
    addLights,
    hidesPlayer,
    drawDawn,
    resetDawn() { hv.dropDone = false; },
    // 카메라·말풍선용: 그림의 맨 위(월드 y)와 바구니 자리
    top: () => hv.top,
    altitude: () => hv.alt,
    basket: () => ({ x: hv.bx, y: hv.by }),
  };
}
