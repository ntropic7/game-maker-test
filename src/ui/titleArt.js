// v0.29 시작 화면 그림(설계 docs/art/afterlight-v029-art-direction.md §6). 전에는 판 그림을 어둡게 깔고 그 위에 단추만 쌓아,
// 켜자마자 보이는 화면에 주인공이 없었다. 이제 큰 달 앞에 고른 주인공이 서고, 산 너머로 장수풍뎅이의 그림자가 불빛 눈을 뜨고,
// 오른쪽 언덕에는 등대가 서 있다. 구한 주민은 HTML 단추(ui.js .villager)로 주인공 양옆에 선다.
// 움직이지 않는 것(하늘 · 산 · 땅 · 등대 · 보스 그림자)은 한 장으로 굽고, 주인공 · 등대 빛 · 눈빛 · 별만 매번 그린다.
import { TAU, clamp } from '../core/math.js';
import { spriteSpec } from '../render/sprites.js';
import { glowSprite } from '../render/particles.js';
import { baPose, drawBossBody, drawBossGlow } from '../render/bossArt.js';
import { heroShot, shotHop } from '../render/heroShot.js';
import { penGlow } from '../render/pen.js';
import { vsNight } from '../render/vistaArt.js';

const TT_TALL = 70; // 주인공 그림의 키(인물 단위: 망치 · 바늘 끝까지)
// 마을마다 산(바다) 너머로 비치는 보스와 앞에 선 것들. tall = 보스 그림의 키(발끝에서 뿔 끝까지)
// sea = 돌아온 화면(하늘이 좁다)에서 바다의 폭(칸 높이의 몫). 바다가 넓으면 달과 보스가 물에 잠긴다. 바다의 보스는 rise배로 크게, 머리만 물 위로 내민다
const TT_PLACE = Object.freeze({
  orchard: Object.freeze({ boss: 'beetle', tall: 205, pose: Object.freeze({ mode: 'idle', k: 0 }), house: 'house',
    more: Object.freeze([['tree', 0.035, 20, 0.72, 1], ['tree', 0.3, 9, 0.46, 2]]) }),
  shore: Object.freeze({ boss: 'imugi', tall: 270, pose: Object.freeze({ mode: 'rear', k: 1 }), house: 'fhouse', place: 'shore', sea: 0.3, rise: 1.9,
    more: Object.freeze([['seapine', 0.035, 22, 0.8, 1], ['boat', 0.33, 16, 0.6, 1]]) }),
});
const TT_LOW = 60; // 칸이 이보다 낮으면 주인공과 주민을 세우지 않는다
const TT_STEP = 1 / 40; // 초당 40장까지만

function ttSprite(g, kind, x, y, scale, opts) {
  const spec = spriteSpec(kind);
  if (!spec) return;
  g.save();
  g.translate(x, y);
  g.scale(spec.art * scale, spec.art * scale);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  spec.draw(g, 0, { moving: false, variant: 0, lit: 0, named: null, pose: null, white: false, skin: null, look: '', ...opts });
  g.restore();
}
// 산 너머 보스 그림자: 몸은 한 색 그림자, 갈라진 틈과 눈만 불빛(따로 구워 밝기를 숨 쉬게 한다)
function ttTitan(w, h, px, boss, spec) {
  const layer = draw => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * px);
    canvas.height = Math.round(h * px);
    const g = canvas.getContext('2d');
    g.scale(px, px);
    draw(g);
    return canvas;
  };
  const pose = baPose({ x: boss.x, y: boss.y, s: boss.s, time: 1.2, ...spec.pose, eyes: 1, heat: 1, shadow: 0 });
  const body = layer(g => {
    drawBossBody(g, spec.boss, pose);
    g.globalCompositeOperation = 'source-in';
    const tone = g.createLinearGradient(0, boss.y - 190 * boss.s, 0, boss.y);
    tone.addColorStop(0, '#0b1030');
    tone.addColorStop(1, '#18234c');
    g.fillStyle = tone;
    g.fillRect(0, 0, w, h);
  });
  const glow = layer(g => drawBossGlow(g, spec.boss, pose, 1));
  return { body, glow };
}

// ── 로고: 글자마다 살짝 기울여 둥글게 세우고, 인물과 같은 먹선 · 두 톤으로 칠한다. 앞 세 글자는 새벽빛(금), 뒤 세 글자는 구조대 옷 빛깔(민트) ──
// 글꼴이 늦게 오면 온 뒤에 한 번 더 굽는다. 크기는 CSS(.logo canvas)가 정한다
const TT_LOGO = Object.freeze([['새', -6, 5], ['벽', -3, 1.4], ['빛', -1, -0.6], ['구', 1, -0.6], ['조', 3, 1.4], ['대', 6, 5]]);
const TT_LOGO_VIEW = Object.freeze([372, 84]);
const TT_GOLD = Object.freeze(['#fff7cc', '#ffd460', '#ff9a33', '#a8481c']);
const TT_MINT = Object.freeze(['#ffffff', '#b8f6e2', '#4fd0ae', '#1c7a72']);
export function ttLogo(canvas) {
  const bake = () => {
    const [vw, vh] = TT_LOGO_VIEW;
    const px = Math.min(3, (globalThis.devicePixelRatio || 1) * 1.4);
    canvas.width = Math.round(vw * px);
    canvas.height = Math.round(vh * px);
    const g = canvas.getContext('2d');
    g.scale(px, px);
    g.font = '800 58px Afterlight, "Noto Sans KR", sans-serif';
    g.textAlign = 'center';
    g.lineJoin = 'round';
    const at = i => 32 + i * 58 + (i > 2 ? 17 : 0);
    const each = draw => TT_LOGO.forEach(([ch, turn, drop], i) => {
      g.save();
      g.translate(at(i), 59 + drop);
      g.rotate((turn * Math.PI) / 180);
      draw(ch, i < 3 ? TT_GOLD : TT_MINT);
      g.restore();
    });
    // 먹선(아래로 두껍게) → 옆면 → 앞면 두 톤 → 위쪽 빛
    each(ch => { g.strokeStyle = '#150c1d'; g.lineWidth = 13; g.strokeText(ch, 0, 5); g.strokeText(ch, 0, 0); });
    each((ch, c) => { g.fillStyle = c[3]; g.strokeStyle = c[3]; g.lineWidth = 2.4; g.strokeText(ch, 0, 4); g.fillText(ch, 0, 4); });
    each((ch, c) => {
      const tone = g.createLinearGradient(0, -48, 0, 6);
      tone.addColorStop(0, c[0]);
      tone.addColorStop(0.44, c[1]);
      tone.addColorStop(0.46, c[1]);
      tone.addColorStop(1, c[2]);
      g.fillStyle = tone;
      g.strokeStyle = tone;
      g.lineWidth = 2;
      g.strokeText(ch, 0, 0);
      g.fillText(ch, 0, 0);
    });
    // '빛' 옆에서 반짝이는 별
    for (const [x, y, r] of [[at(2) + 27, 15, 11], [at(2) + 14, 5.5, 5]]) {
      g.beginPath();
      for (let j = 0; j < 8; j++) { const a = (j / 8) * TAU; const q = j % 2 ? r * 0.27 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
      g.closePath();
      g.strokeStyle = '#150c1d';
      g.lineWidth = 4;
      g.stroke();
      g.fillStyle = '#fffbe2';
      g.fill();
    }
  };
  bake();
  document.fonts?.load?.('800 58px Afterlight', '새벽빛구조대').then(bake, () => {});
}

// ── v0.39 고른 단계의 하늘(오너 테스트 #15 "몰랐는데 내가 2단계더라?"): 2 빗줄기와 번개 · 3 보랏빛에 떨어지는 별 · 4 먹물 같은 어둠 · 5 붉은 달밤 ──
// 구워 둔 풍경에 색을 곱하고 그 위에 날씨를 그린다. 등대 불빛과 주인공은 이 위에 그려서 물들지 않는다
const TT_SKY = Object.freeze({ wind: ['#71888c', 0.94], star: ['#8a72f0', 0.86], dim: ['#2b3140', 0.95], moon: ['#e84a62', 0.9] });
const ttRand = (i, k) => { const q = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return q - Math.floor(q); };
function ttSky(g, w, h, feet, t, id) {
  const look = TT_SKY[id];
  if (!look) return;
  g.save();
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = look[1];
  g.fillStyle = look[0];
  g.fillRect(0, 0, w, h);
  g.restore();
  g.save();
  g.lineCap = 'round';
  if (id === 'wind') {
    for (let pass = 0; pass < 2; pass++) { // 먼 비는 가늘고 느리게, 가까운 비는 굵고 빠르게
      g.strokeStyle = pass ? 'rgba(222,238,246,0.5)' : 'rgba(190,212,224,0.3)';
      g.lineWidth = pass ? 1.7 : 1;
      g.beginPath();
      for (let i = 0; i < 34; i++) {
        const long = (pass ? 26 : 15) + ttRand(i, 3) * 16;
        const y = ((ttRand(i, 1) + t * (pass ? 1.5 : 1) * (0.8 + 0.4 * ttRand(i, 2))) % 1) * (feet + 60) - 30;
        const x = ((ttRand(i, 4 + pass) * 1.3 - (y / (feet + 60)) * 0.24 + 1) % 1.1) * w;
        g.moveTo(x, y);
        g.lineTo(x - long * 0.3, y + long);
      }
      g.stroke();
    }
    const q = t % 6.4;
    const flash = q < 0.1 ? 1 : q > 0.18 && q < 0.26 ? 0.55 : 0;
    if (flash) { g.globalAlpha = 0.3 * flash; g.fillStyle = '#e6f0ff'; g.fillRect(0, 0, w, h); }
  } else if (id === 'star') {
    for (let i = 0; i < 5; i++) {
      const k = (t * 0.34 + i * 0.21) % 1;
      if (k > 0.4) continue;
      const u = k / 0.4;
      const round = Math.floor(t * 0.34 + i * 0.21);
      const x = (0.25 + 0.85 * ttRand(i, round)) * w - u * w * 0.34;
      const y = (0.04 + 0.3 * ttRand(i + 9, round)) * feet + u * feet * 0.46;
      const fade = Math.sin(u * Math.PI);
      const tail = g.createLinearGradient(x, y, x + w * 0.16, y - feet * 0.215);
      tail.addColorStop(0, `rgba(255,246,214,${0.95 * fade})`);
      tail.addColorStop(1, 'rgba(190,165,255,0)');
      g.strokeStyle = tail;
      g.lineWidth = 3.4;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + w * 0.16, y - feet * 0.215);
      g.stroke();
      g.globalAlpha = fade;
      g.drawImage(glowSprite('#fff0c0'), x - 9, y - 9, 18, 18);
      g.globalAlpha = 1;
    }
  }
  g.restore();
}

// 쉬는 틈에 한 토막씩 한다(없는 브라우저는 잠깐 뒤에)
const ttRest = work => (typeof globalThis.requestIdleCallback === 'function' ? globalThis.requestIdleCallback(work, { timeout: 3000 }) : setTimeout(work, 400));

// canvas는 시작 화면을 덮고(같은 스크롤 안), stage는 주인공이 설 칸. char()는 지금 고른 캐릭터 id, lit()은 켜진 창문 수(0~16),
// asleep()이 참이면(마을 화면이 덮고 있을 때) 그리지 않는다
// night()는 지금 고른 마을: 바뀌면 풍경과 보스 그림자를 그 마을 것으로 바꾼다. towns()는 고를 수 있는 마을들: 쉬는 틈에 미리 구워 둔다
export function ttMount({ canvas, stage, char, night = () => 'orchard', step = () => 'calm', towns = () => [], lit = () => 0, asleep = () => false, reducedMotion = false }) {
  let raf = 0;
  let stopped = false;
  let last = -1;
  let scene = null; // 크기가 바뀔 때만 다시 굽는 것
  const kept = {}; // 마을마다 하나씩 남겨 둔다: 길판에서 마을을 오갈 때 다시 굽지 않는다
  let shown = char();
  let popAt = -9;
  const t0 = performance.now();

  // 이 마을의 그림에 드는 크기와 이름표(key가 같으면 구워 둔 것을 그대로 쓴다)
  function measure(at) {
    // offset 값은 스크롤과 등장 움직임(transform)에 흔들리지 않는다: 화면을 밀어도 다시 굽지 않는다
    const w = canvas.offsetWidth;
    const h = canvas.offsetHeight;
    if (!(w > 0) || !(h > 0)) return null;
    const px = Math.min(2, globalThis.devicePixelRatio || 1);
    const feet = stage.offsetTop + stage.offsetHeight - 6;
    const room = stage.offsetHeight;
    const windows = clamp(Math.round(lit()) || 0, 0, 16);
    const tall = clamp(room - 10, 0, Math.min(290, w * 0.6));
    return { at, w, h, px, feet, windows, tall, key: `${w}x${h}@${px}:${feet}:${room}:${windows}:${at}` };
  }

  function layout() {
    const size = measure(TT_PLACE[night()] ? night() : 'orchard');
    if (!size) return null;
    const { at, w, h, px, tall, key } = size;
    if (scene && scene.key === key) return scene;
    if (canvas.width !== Math.round(w * px) || canvas.height !== Math.round(h * px)) {
      canvas.width = Math.round(w * px);
      canvas.height = Math.round(h * px);
    }
    stage.style.setProperty('--u', Math.min(tall / TT_TALL * 0.62, w / 235).toFixed(3)); // 주민의 배율(ui.js .villager)
    stage.classList.toggle('low', tall < TT_LOW);
    if (!kept[at] || kept[at].key !== key) for (const made of bake(size)) kept[at] = made || kept[at];
    return (scene = kept[at]);
  }

  // 한 마을을 굽는다. 토막마다 yield로 쉬어, 미리 구울 때 화면이 오래 멈추지 않는다. 마지막에만 다 된 그림을 내놓는다
  function* bake({ at, w, h, px, feet, windows, tall, key }) {
    const place = TT_PLACE[at];
    const horizon = feet - clamp(tall * 0.42, 22, 64);
    const s = w / 411;
    const lamp = { x: w * 0.865, y: 0, k: clamp(tall / 150, 0.5, 1.05) * Math.min(1.2, s) };
    const towerFoot = horizon + 13 * s;
    if (lamp.x - 30 * lamp.k < w / 2 + 186) lamp.k = Math.min(lamp.k, (towerFoot - stage.offsetTop + 8) / 159); // 등실이 로고에 가리지 않게
    lamp.y = towerFoot - 116 * lamp.k;
    // 보스 그림자. 하늘이 넓은 첫 화면: 주인공 머리 위로 크게 솟아 달을 등진다(포스터처럼). 단추가 많은 돌아온 화면: 왼쪽 능선 위에 작게
    const air = horizon - stage.offsetTop - 6;
    const poster = air > 250;
    const loom = poster ? Math.min(air * 0.72, w * 0.8) : Math.max(84, air * 0.86);
    const boss = poster ? { x: w * 0.5, y: feet - tall - 14 * s + loom * 0.26 } : { x: w * 0.2, y: horizon - Math.max(16 * s, (air - loom) * 0.9) };
    boss.s = loom / place.tall;
    const sea = poster || !place.sea ? 0 : clamp(air * place.sea, 14, 40);
    if (sea) {
      boss.s *= place.rise;
      boss.y = horizon - sea + loom * place.rise * 0.74;
    }
    const ground = horizon / h;
    const moonAt = poster ? Math.max(boss.y - loom * 0.74, stage.offsetTop + loom * 0.38) : feet - tall * 0.66; // 로고 뒤로 숨지 않게
    const moon = [0.5, clamp(moonAt / horizon, 0.2, 0.95), (poster ? loom * 0.36 : tall * 0.46) / (Math.min(w, h * 1.6) / 380)];
    const vista = { px, place: place.place, horizon: sea ? 1 - sea / horizon : 0, ground, moon, halo: [1.55, 1.24], peaks: clamp(air / 400, 0.4, 0.62), dip: poster ? null : [boss.x / w, 0.2, 0.62], seed: 4, clouds: [[0.03, 0.2, 1.1], [0.78, 0.5, 1], [0.97, 0.16, 1.2], [0.2, 0.62, 0.8]] };
    const titan = ttTitan(w, Math.ceil(feet), px, boss, place);
    yield null;
    const front = document.createElement('canvas');
    front.width = Math.round(w * px);
    front.height = Math.round(h * px);
    const g = front.getContext('2d');
    g.scale(px, px);
    vsNight(g, w, h, 0, { ...vista, part: 'front' });
    yield null;
    // 언덕 위의 등대와 집 몇 채
    // 집 넷의 창문 열여섯은 지금까지 구한 만큼 켜진다
    const homes = [[0.71, 12, 0.5, 1], [0.985, 17, 0.56, 0], [0.13, 11, 0.5, 2], [0.24, 15, 0.54, 3]];
    homes.forEach(([x, y, k, variant], i) => ttSprite(g, place.house, w * x, horizon + y * s, k * lamp.k, { variant, lit: clamp(windows - i * 4, 0, 4) }));
    for (const [kind, x, y, k, variant] of place.more) ttSprite(g, kind, w * x, horizon + y * s, k * lamp.k, { variant });
    ttSprite(g, 'tower', lamp.x, towerFoot, lamp.k, {});
    // 아래로 갈수록 어두운 밤: 단추 · 글이 읽히게
    const dark = g.createLinearGradient(0, feet - 6, 0, Math.min(h, feet + 150));
    dark.addColorStop(0, 'rgba(7,14,24,0)');
    dark.addColorStop(0.3, 'rgba(7,14,24,0.55)');
    dark.addColorStop(1, 'rgba(7,14,24,0.86)');
    g.fillStyle = dark;
    g.fillRect(0, feet - 6, w, h - feet + 6);
    yield { key, w, h, px, feet, tall, lamp, vista, titan, front, x: w / 2, k: tall / TT_TALL };
  }

  // 고를 수 있는 다른 마을을 쉬는 틈에 한 토막씩 구워 둔다: 길판에서 마을을 처음 바꿀 때 멈칫하지 않는다
  let warming = null; // { at, steps }
  let resting = false;
  const rest = () => {
    if (resting || stopped) return;
    resting = true;
    ttRest(warm);
  };
  function warm() {
    resting = false;
    if (stopped) return;
    if (!warming) {
      for (const at of towns()) {
        const size = TT_PLACE[at] ? measure(at) : null;
        if (size && (!kept[at] || kept[at].key !== size.key)) { warming = { at, steps: bake(size) }; break; }
      }
      if (!warming) return;
    }
    const { value, done } = warming.steps.next();
    if (value) kept[warming.at] = value;
    if (value || done) warming = null;
    rest();
  }

  function paint(t) {
    const S = layout();
    if (!S) return;
    const g = canvas.getContext('2d');
    g.setTransform(S.px, 0, 0, S.px, 0, 0);
    vsNight(g, S.w, S.h, t, { ...S.vista, part: 'back' });
    // 보스 그림자: 느리게 숨 쉬고 가끔 눈을 깜빡인다
    const th = Math.ceil(S.feet);
    const breathe = Math.sin(t * 0.9) * 1.6;
    g.drawImage(S.titan.body, 0, breathe, S.w, th);
    const blink = t % 5.2 < 0.16 ? 0.15 : 1;
    g.save();
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = (0.66 + 0.2 * Math.sin(t * 2.1)) * blink;
    g.drawImage(S.titan.glow, 0, breathe, S.w, th);
    g.restore();
    g.drawImage(S.front, 0, 0, S.w, S.h);
    ttSky(g, S.w, S.h, S.feet, t, step());
    // 등대 빛줄기 둘과 등실의 불
    const L = S.lamp;
    g.save();
    g.globalCompositeOperation = 'screen';
    for (const side of [0, Math.PI]) {
      const a = Math.PI * 1.08 + side + Math.sin(t * 0.35) * 0.32;
      const far = S.w * 0.95;
      const beam = g.createRadialGradient(L.x, L.y, 4, L.x, L.y, far);
      beam.addColorStop(0, 'rgba(255,236,176,0.4)');
      beam.addColorStop(1, 'rgba(255,220,140,0)');
      g.fillStyle = beam;
      g.beginPath();
      g.moveTo(L.x, L.y);
      g.arc(L.x, L.y, far, a - 0.085, a + 0.085);
      g.closePath();
      g.fill();
    }
    const flick = 1 + 0.05 * Math.sin(t * 6.3) + 0.03 * Math.sin(t * 11);
    const r = 30 * L.k * flick;
    g.globalAlpha = 0.7;
    g.drawImage(glowSprite('#ffc860'), L.x - r, L.y - r, r * 2, r * 2);
    g.restore();
    if (S.tall < TT_LOW) return;
    const id = char();
    if (id !== shown) { shown = id; popAt = t; }
    const pop = clamp((t - popAt) / 0.46, 0, 1); // 다른 캐릭터를 고르면 폴짝
    const x0 = S.x - 2 * S.k;
    penGlow(g, x0 + 6 * S.k, S.feet - 30 * S.k, 46 * S.k, '#ffd98a', 0.24);
    // 구워 둔 여덟 장을 천천히 이어 붙인다. 5번 장에 막 들어선 잠깐만 눈을 감는다(두 숨에 한 번)
    const f = (t * 3) % 8;
    const shot = f >= 5 && f < 5.42 && Math.floor((t * 3) / 8) % 2 === 0 ? 5 : f;
    if (pop < 1) shotHop(g, x0, S.feet, S.k, pop, S.tall * 0.1, c => heroShot(c, id, shot, S.k * S.px, null, true));
    else {
      g.save();
      g.translate(x0, S.feet);
      g.scale(S.k, S.k);
      g.lineJoin = 'round';
      g.lineCap = 'round';
      heroShot(g, id, shot, S.k * S.px);
      g.restore();
    }
    // 떠다니는 불티
    g.save();
    g.globalCompositeOperation = 'screen';
    for (let i = 0; i < 9; i++) {
      const k = (t * (0.05 + 0.012 * (i % 4)) + i * 0.37) % 1;
      const x = S.w * (0.06 + 0.88 * ((i * 0.618) % 1)) + Math.sin(t * 0.8 + i * 2) * 12;
      const y = S.feet - k * S.tall * 1.25;
      g.globalAlpha = Math.sin(k * Math.PI) * 0.8;
      const q = 3 + (i % 3);
      g.drawImage(glowSprite('#ffe08a'), x - q, y - q, q * 2, q * 2);
    }
    g.restore();
  }

  const repaint = () => {
    if (stopped) return;
    if (!canvas.isConnected) stop(); // 다른 화면으로 넘어가 그림 칸이 사라졌다
    else if (!asleep()) paint(reducedMotion ? 0.6 : (performance.now() - t0) / 1000);
  };
  const resized = () => { // 접었다 펴면 크기가 바뀐다: 다른 마을도 새 크기로 다시 구워 둔다
    repaint();
    rest();
  };
  const frame = now => {
    const t = (now - t0) / 1000;
    if (t - last >= TT_STEP) {
      last = t;
      repaint();
    }
    if (!stopped) raf = requestAnimationFrame(frame);
  };
  function stop() {
    stopped = true;
    cancelAnimationFrame(raf);
    removeEventListener('resize', resized);
  }
  paint(0.6);
  if (!reducedMotion) raf = requestAnimationFrame(frame);
  addEventListener('resize', resized);
  setTimeout(rest, 600); // 첫 화면이 뜬 다음에
  return { repaint, stop };
}
