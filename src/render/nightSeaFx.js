// v0.39 바다의 밤을 그린다(규칙은 core/voyageNight.js, 그림은 nightSeaArt.js). 오너 테스트 #15 "몰랐는데 내가2단계더라?": 어느 단계인지 물만 보아도 알아야 한다.
//   2 폭풍우 · 빗방울이 물을 때리고 큰 파도가 밀려온다   3 별똥별 · 유성이 물에 비쳐 스친다   4 깜깜한 밤 · 물 밑에서 눈이 뜬다   5 붉은 달 · 물에 비친 달이 물결에 부서진다
// 큰 파도는 세 가지를 함께 보인다: 어디로 오나(위쪽 빨간 꺾쇠) · 어디가 비었나(하얀 물길) · 거북 뒤는 안전하다(하얀 그늘)
import { SEA_HOME, VOYAGE, VOYAGE_FOES, VOYAGE_NIGHT } from '../core/voyageTable.js';
import { waveLee } from '../core/voyageNight.js';
import { TAU, clamp } from '../core/math.js';
import { addTrauma, isOnScreen } from './camera.js';
import { NS_WAVE, nsBreaker, nsDropWaves } from './nightSeaArt.js';
import { seaTone } from './voyageSea.js';
import { VX_FOE } from './vfxArt.js';

const NF_DROPS = 46; // 물을 때리는 빗방울의 수
const NF_STRIP = 8; // 파도를 이만한 폭으로 잘라 그린다(빈틈 쪽으로 낮아지게)
const NF_HUD = 122; // 위쪽 줄들이 가리는 만큼 아래에 예고를 둔다
const nfHash = (i, k) => { const v = Math.sin(i * 53.7 + k * 191.3) * 27183.1; return v - Math.floor(v); };
const nfEase = k => { const q = clamp(k, 0, 1); return q * q * (3 - 2 * q); };

export function createNightSeaFx({ ctx, camera, water }) {
  let clock = 0;
  let step = 'calm';
  let rain = 0;
  let moon = 0;
  let nextStreak = 0.4;
  let crashed = 0; // 거북에 부딪힌 파도
  const streaks = [];

  function reset() {
    clock = rain = moon = crashed = 0;
    nextStreak = 0.4;
    streaks.length = 0;
  }
  function handle(event) {
    switch (event.type) {
      case 'voyWaveWarn':
        addTrauma(camera, 0.1);
        return true;
      case 'voyWaveGo':
        addTrauma(camera, 0.2);
        return true;
      default:
        return false;
    }
  }
  // id = 이 판의 단계
  function update(dt, state, id, tone, dawned) {
    clock += dt;
    step = dawned ? 'calm' : id;
    rain += ((step === 'wind' ? 1 : 0) - rain) * Math.min(1, dt * 1.4);
    moon += ((step === 'moon' ? 1 : 0) - moon) * Math.min(1, dt * 1.4);
    for (let i = streaks.length - 1; i >= 0; i--) if ((streaks[i].t += dt) > streaks[i].d) streaks.splice(i, 1);
    if (step === 'star') {
      nextStreak -= dt;
      if (nextStreak <= 0) {
        nextStreak = 0.35 + Math.random() * 0.8;
        streaks.push({ u: Math.random() * 1.1 - 0.2, v: Math.random() - 0.5, t: 0, d: 0.5 + Math.random() * 0.4, len: 90 + Math.random() * 130, w: 1.6 + Math.random() * 1.8 });
      }
    }
    const { wave } = state.voyage;
    if (!wave || !wave.on) return;
    // 파도가 부서지는 물보라
    if (Math.random() < dt * 9) {
      const x = camera.x + (Math.random() - 0.5) * camera.viewW;
      if (rise(wave, x) > 0.8) water.splash(x, wave.y + 12, 0.34 + Math.random() * 0.24);
    }
    if (crashed !== wave.id && wave.y > SEA_HOME.y - VOYAGE.shell.ry - 20) { // 거북이 파도를 몸으로 막는다
      crashed = wave.id;
      for (let i = 0; i < 9; i++) { const a = Math.PI * (1.08 + (i / 8) * 0.84); water.splash(SEA_HOME.x + Math.cos(a) * 104, SEA_HOME.y - 10 + Math.sin(a) * 82, 1.3, i * 0.015); }
      addTrauma(camera, 0.3);
    }
  }

  // ── 물에 비치는 것 ── 바다 바로 위, 모든 것의 아래
  function drawSky() {
    if (moon > 0.02) { // 물에 비친 붉은 달: 가로로 부서진 조각들
      const r = 118;
      const x = camera.x + camera.viewW * 0.2;
      const y = camera.y - camera.viewH * 0.12;
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 24; i++) {
        const q = (i + 0.5) / 24;
        const at = (q * 2 - 1) * r;
        const half = Math.sqrt(Math.max(0, r * r - at * at)) * (0.78 + 0.22 * Math.sin(clock * 1.7 + i * 1.9));
        const off = Math.sin(clock * 1.1 + i * 0.9) * (3 + q * 15);
        ctx.globalAlpha = moon * (0.36 - q * 0.2) * (0.8 + 0.2 * Math.sin(clock * 2.3 + i * 3));
        ctx.fillStyle = i % 3 ? '#ff6a58' : '#ffa08a';
        ctx.beginPath();
        ctx.ellipse(x + off, y + at * (1 + q * 0.36), half, 3.1, 0, 0, TAU);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (streaks.length) { // 물에 비쳐 스치는 유성
      ctx.globalCompositeOperation = 'screen';
      ctx.lineCap = 'round';
      for (const s of streaks) {
        const k = s.t / s.d;
        const x = camera.x + (s.u - 0.5 + 0.5) * camera.viewW - camera.viewW * 0.35 - k * 150;
        const y = camera.y + s.v * camera.viewH + k * 250;
        const a = Math.sin(k * Math.PI);
        for (const [w, color, alpha] of [[s.w * 3.4, '#8a5cff', 0.26], [s.w, '#fff0ff', 0.75]]) {
          ctx.globalAlpha = a * alpha;
          ctx.strokeStyle = color;
          ctx.lineWidth = w;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + s.len * 0.51, y - s.len * 0.86);
          ctx.stroke();
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (rain > 0.02) { // 물을 때리는 빗방울: 동그랗게 번진다
      ctx.strokeStyle = '#dcebea';
      for (let i = 0; i < NF_DROPS; i++) {
        const beat = clock * 1.9 + nfHash(i, 1);
        const n = Math.floor(beat);
        const q = beat - n;
        const x = camera.x + (nfHash(i, n % 97 + 2) - 0.5) * camera.viewW;
        const y = camera.y + (nfHash(i, n % 89 + 120) - 0.5) * camera.viewH;
        ctx.globalAlpha = rain * (1 - q) * 0.62;
        ctx.lineWidth = 1.7 * (1 - q * 0.5);
        ctx.beginPath();
        ctx.ellipse(x, y, 2 + q * 11, 1.2 + q * 5.4, 0, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  // ── 큰 파도 ──
  // 거북 뒤의 그늘(그림): 등딱지에 닿기 시작할 때부터 벌어진다
  const leeAt = y => (y < SEA_HOME.y - 16 ? VOYAGE_NIGHT.wave.lee * nfEase((y - SEA_HOME.y + 108) / 92) : waveLee(y));
  // 이 자리의 파도 높이 0(빈틈) ~ 1
  function rise(wave, x) {
    let k = 1;
    for (const hole of wave.holes) k = Math.min(k, (Math.abs(x - hole.x) - hole.half + 8) / 40);
    const lee = leeAt(wave.y);
    if (lee > 0) k = Math.min(k, (Math.abs(x - SEA_HOME.x) - lee + 8) / 40);
    return nfEase(k);
  }
  // 어둠 속에서도 파도는 잘 보여야 한다
  function addLights(lighting, state) {
    const { wave } = state.voyage;
    if (!wave || !wave.on) return;
    for (let x = Math.ceil((camera.x - camera.viewW / 2) / 62) * 62; x < camera.x + camera.viewW / 2 + 30; x += 62) {
      const k = rise(wave, x);
      if (k > 0.1) lighting.add(x, wave.y - 44 * k, 92, 0.92 * k, '#cfeef2', 0.06);
    }
  }
  // 비어 있는 물길과 거북 뒤의 그늘을 하얗게 보인다
  function drawLanes(state) {
    const { wave } = state.voyage;
    if (!wave || state.phase !== 'playing') return;
    const show = wave.on ? 1 : clamp(1 - (wave.go - state.t) / VOYAGE_NIGHT.wave.warn, 0, 1) ** 0.5;
    const top = Math.max(wave.y + 14, camera.y - camera.viewH / 2);
    const bottom = camera.y + camera.viewH / 2;
    ctx.setLineDash([13, 11]);
    ctx.lineDashOffset = -clock * 70;
    ctx.lineWidth = 2.6;
    for (const hole of wave.holes) {
      if (Math.abs(hole.x - camera.x) > camera.viewW / 2 + hole.half || top > bottom) continue;
      const long = Math.min(520, bottom - top);
      const fade = ctx.createLinearGradient(0, top, 0, top + long);
      fade.addColorStop(0, 'rgba(214,252,255,0.26)');
      fade.addColorStop(1, 'rgba(214,252,255,0)');
      ctx.globalAlpha = show;
      ctx.fillStyle = fade;
      ctx.fillRect(hole.x - hole.half, top, hole.half * 2, long);
      const edge = ctx.createLinearGradient(0, top, 0, top + long);
      edge.addColorStop(0, 'rgba(236,255,255,0.9)');
      edge.addColorStop(1, 'rgba(236,255,255,0)');
      ctx.strokeStyle = edge;
      ctx.beginPath();
      for (const s of [-1, 1]) { ctx.moveTo(hole.x + s * hole.half, top); ctx.lineTo(hole.x + s * hole.half, top + long); }
      ctx.stroke();
    }
    const { leeLong } = VOYAGE_NIGHT.wave;
    const from = Math.max(SEA_HOME.y + 40, wave.y);
    const end = SEA_HOME.y + leeLong * 0.86;
    if (from < end) {
      const a = waveLee(from);
      const b = waveLee(end);
      ctx.globalAlpha = show * 0.9;
      ctx.fillStyle = 'rgba(214,252,255,0.13)';
      ctx.strokeStyle = 'rgba(236,255,255,0.7)';
      ctx.beginPath();
      ctx.moveTo(SEA_HOME.x - a, from);
      ctx.lineTo(SEA_HOME.x - b, end);
      ctx.moveTo(SEA_HOME.x + b, end);
      ctx.lineTo(SEA_HOME.x + a, from);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(SEA_HOME.x - a, from);
      ctx.lineTo(SEA_HOME.x - b, end);
      ctx.lineTo(SEA_HOME.x + b, end);
      ctx.lineTo(SEA_HOME.x + a, from);
      ctx.fill();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  const collect = (push, state) => { const { wave } = state.voyage; if (wave && wave.on) push(wave.y + 2, { breaker: wave }); };
  const swell = x => 0.94 + 0.08 * Math.sin(x * 0.019 + clock * 3); // 물마루가 천천히 오르내린다
  function drawWave(wave, tone) {
    const art = nsBreaker(tone, Math.floor(clock * 7));
    const { w, up, down, px } = NS_WAVE;
    const left = camera.x - camera.viewW / 2 - NF_STRIP;
    const right = camera.x + camera.viewW / 2 + NF_STRIP;
    const slide = Math.floor((clock * 34) / NF_STRIP) * NF_STRIP;
    const x0 = Math.floor(left / NF_STRIP) * NF_STRIP;
    for (let x = x0; x < right; x += NF_STRIP) {
      const whole = rise(wave, x) > 0.995 && rise(wave, x + NF_STRIP) > 0.995;
      const wide = whole ? NF_STRIP : 2; // 빈틈 쪽 비탈은 가늘게 잘라 매끈하게 낮아진다
      for (let d = 0; d < NF_STRIP; d += wide) {
        const k = whole ? 1 : rise(wave, x + d + 1);
        if (k < 0.1) continue;
        const tall = k * swell(x + d);
        ctx.globalAlpha = Math.min(1, k * 2.4);
        ctx.drawImage(art, ((((x + slide) % w) + w) % w + d) * px, 0, wide * px, (up + down) * px, x + d, wave.y - up * tall, wide + 0.7, (up + down) * tall);
      }
    }
    ctx.globalAlpha = 1;
    // 비탈에는 잘게 자른 조각의 층이 계단처럼 보인다: 물마루와 같은 거품(먹선 → 그늘 → 흰 거품)을 이어 덮는다
    const puffs = [];
    let last = null;
    for (let x = x0; x < right; x += 1.5) {
      const k = rise(wave, x);
      if (k < 0.13 || k > 0.97) { last = null; continue; }
      const y = wave.y - 71 * k * swell(x);
      const r = (2.6 + 5.4 * k) * (0.66 + 0.7 * nfHash(puffs.length, 5)); // 크기가 들쭉날쭉해야 구슬이 아니라 거품으로 보인다
      if (last && Math.hypot(x - last[0], y - last[1]) < (r + last[2]) * 0.52) continue;
      puffs.push(last = [x, y, r + Math.sin(x * 1.7 + clock * 5) * 0.6]);
    }
    const C = seaTone(tone);
    for (const [color, grow, dy] of [['#0a1420', 2.2, 0], [C.crest, 0.6, 1], [C.foam, -0.9, -0.7]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const [x, y, r] of puffs) { ctx.moveTo(x + r + grow, y + dy); ctx.arc(x, y + dy, r + grow, 0, TAU); }
      ctx.fill();
    }
  }

  // ── 빨간 예고 ──
  function drawTele(state, blinkOn) {
    drawLanes(state);
    const { wave, pods } = state.voyage;
    if (wave && !wave.on) { // 위쪽 끝에서 내려오는 꺾쇠. 빈틈 앞에는 없다
      const k = clamp(1 - (wave.go - state.t) / VOYAGE_NIGHT.wave.warn, 0, 1);
      const y = camera.y - camera.viewH / 2 + NF_HUD / camera.zoom;
      const show = nfEase(k * 4);
      const band = ctx.createLinearGradient(0, y - 34, 0, y + 70);
      band.addColorStop(0, 'rgba(255,48,58,0.5)');
      band.addColorStop(1, 'rgba(255,48,58,0)');
      ctx.fillStyle = band;
      for (let x = Math.floor((camera.x - camera.viewW / 2) / 16) * 16; x < camera.x + camera.viewW / 2; x += 16) {
        const open = rise(wave, x + 8);
        if (open < 0.05) continue;
        ctx.globalAlpha = show * open * (0.7 + 0.3 * Math.sin(clock * 9));
        ctx.fillRect(x, y - 34, 16.5, 104);
      }
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (let x = Math.ceil((camera.x - camera.viewW / 2) / 46) * 46; x < camera.x + camera.viewW / 2; x += 46) {
        if (rise(wave, x) < 0.8) continue;
        for (let i = 0; i < 2; i++) {
          const q = (clock * 1.7 + i * 0.5) % 1;
          ctx.globalAlpha = show * Math.sin(q * Math.PI);
          for (const [width, color] of [[9, VX_FOE.ink], [5, blinkOn ? VX_FOE.hot : VX_FOE.line]]) {
            ctx.lineWidth = width;
            ctx.strokeStyle = color;
            ctx.beginPath();
            ctx.moveTo(x - 13, y - 6 + q * 46);
            ctx.lineTo(x, y + 7 + q * 46);
            ctx.lineTo(x + 13, y - 6 + q * 46);
            ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = 1;
    }
    for (const pod of pods || []) { // 청새치가 지나갈 길
      if (pod.rest) continue;
      const { lane, radius } = VOYAGE_FOES.marlin;
      const half = lane.side + radius + 4;
      const k = clamp((state.t - pod.from) / (pod.go - pod.from), 0, 1);
      const gone = clamp((state.t - pod.go) / 0.9, 0, 1);
      const hot = k > 0.7 && k < 1 && blinkOn;
      ctx.save();
      ctx.translate(pod.x, pod.y);
      ctx.rotate(pod.angle);
      ctx.globalAlpha = 1 - gone * 0.8;
      ctx.fillStyle = VX_FOE.area;
      ctx.fillRect(0, -half, pod.len, half * 2);
      ctx.fillStyle = hot ? VX_FOE.fillHot : VX_FOE.fill;
      ctx.fillRect(0, -half, pod.len * k, half * 2);
      for (const [w, color] of [[6, VX_FOE.ink], [2.8, hot ? VX_FOE.hot : VX_FOE.line]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        for (const s of [-1, 1]) { ctx.moveTo(0, s * half); ctx.lineTo(pod.len, s * half); }
        ctx.stroke();
      }
      ctx.strokeStyle = VX_FOE.arrow;
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      for (let u = ((clock * 260) % 74) + 10; u < pod.len; u += 74) { ctx.beginPath(); ctx.moveTo(u - 13, -half * 0.5); ctx.lineTo(u + 5, 0); ctx.lineTo(u - 13, half * 0.5); ctx.stroke(); }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // ── 사람인 척하는 것 ── 함지박 밑의 커다란 그늘과, 가끔 뜨는 두 눈
  function drawFakes(state) {
    for (const foe of state.enemies) {
      if (foe.kind !== 'lurker' || foe.phase !== 'fake' || foe.dead || !isOnScreen(camera, foe.x, foe.y, 60)) continue;
      const beat = (clock * 0.36 + (foe.id || 0) * 0.31) % 1;
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#01060a';
      ctx.beginPath();
      ctx.ellipse(foe.x, foe.y + 9, 31, 16, 0, 0, TAU);
      ctx.fill();
      if (beat > 0.8) continue;
      const open = clamp(Math.sin((beat / 0.8) * Math.PI) * 3, 0, 1);
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#b6ff8a';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(foe.x + s * 10, foe.y + 15, 3.4, 2 * open, s * 0.3, 0, TAU); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }

  // 배에 탄 사람 · 판의 그림이 읽는 것
  return { reset, handle, update, addLights, drawSky, drawFakes, collect, drawWave, drawTele, drop: nsDropWaves, get rain() { return rain; } };
}
