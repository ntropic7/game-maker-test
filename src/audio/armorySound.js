// v0.36 무기 소리: 기본 무기 · 진화 · 속성 · ★5 필살 (오너 테스트 #13 "무기진화해도 멋도없고")
// 새 무기는 "겨누기 → 한 방 → 뒤끝"으로 때린다. 소리도 그 셋이다.
//   겨누기(castStart): 한 방이 떨어질 때까지 차오른다. 길이는 core/kit.js의 windup · charge · warn과 같다
//   한 방(castHit): 마른 '탁'이 먼저, 그 밑에 낮은 '쿵'. 이 둘이 붙어야 때린 소리로 들린다
//   뒤끝: 무기마다 재료가 다르다(쇠 · 물 · 돌 · 불 · 유리)
// 무기가 넷이라 소리가 겹친다: 자주 나는 것(기본 무기 · 속성)은 짧고 작게(pri 0), 진화의 큰 한 방은 pri 1, 필살만 2.
// audio.js가 합성 기본기를 넘겨주고, 돌려받은 표를 SOUNDS에 펼친다
import { newArmsSounds } from './newArmsSound.js';

export function armorySounds({ tone, hiss, thump, vary, noteHz, penta, plip, canPlay, sidePan, duck, clock }) {
  const side = (detail, listenerX, k = 0.6) => sidePan(detail, listenerX) * k;
  // ── 재료 ──
  const snap = (vol, pan, delay = 0, pri = 1) => hiss({ dur: 0.04, hold: 0.006, vol, type: 'highpass', freq: 2400, attack: 0.001, delay, pan, pri });
  // v0.37 '퍽': 폰 스피커는 300Hz 아래를 거의 못 낸다. 낮은 북만으로 만든 한 방은 폰에서 음악보다 20dB 넘게 작아 맞은 줄도 몰랐다.
  // 때리는 소리에는 모두 가운데 소리(500~1500Hz)를 붙인다. k 1이 진화한 무기의 한 방이다
  const smack = (k, pan, delay = 0, pri = 1) => {
    hiss({ dur: 0.12 + 0.12 * k, vol: 0.36 * k, type: 'bandpass', freq: vary(1350, 0.08), to: 460, q: 0.55, attack: 0.001, hold: 0.014 + 0.026 * k, delay, pan, pri });
    tone({ freq: vary(640, 0.05), to: 180, type: 'triangle', dur: 0.13 + 0.08 * k, vol: 0.2 * k, attack: 0.001, hold: 0.012 + 0.02 * k, delay, pan, pri });
  };
  const boom = (k, pan, delay = 0, pri = 1) => {
    snap(0.12 * k, pan, delay, pri);
    thump(vary(150, 0.05), 30, 0.27 * k, 0.28 + 0.24 * k, delay, pri);
    smack(0.85 * k, pan, delay, pri);
    hiss({ dur: 0.28 + 0.26 * k, vol: 0.13 * k, type: 'lowpass', freq: 2600, to: 240, attack: 0.003, delay, pan, pri });
  };
  // 쇠가 우는 '챙': 배음이 어긋난 높은 사인 셋
  const clang = (base, vol, dur, pan, delay = 0, pri = 0) => {
    for (const [ratio, k] of [[1, 1], [1.51, 0.6], [2.37, 0.36]]) tone({ freq: vary(base * ratio, 0.008), type: 'sine', dur: dur * (0.7 + k * 0.4), vol: vol * k, attack: 0.001, delay, pan, pri });
  };
  // 칼바람
  const swish = (from, to, vol, dur, pan, delay = 0, pri = 0) => hiss({ dur, vol, type: 'bandpass', freq: from, to, q: 1.3, attack: dur * 0.35, delay, pan, pri });
  // 짐승이 우는 소리: 거칠게 떠는 톱니 + 거친 숨
  const growl = (from, to, vol, dur, pan, pri = 1) => {
    tone({ freq: from, to, type: 'sawtooth', dur, vol, attack: 0.04, filter: { type: 'bandpass', freq: 640, to: 330, q: 1.1 }, vib: { rate: 27, depth: from * 0.16 }, pan, pri });
    hiss({ dur: dur * 0.9, vol: vol * 0.8, type: 'bandpass', freq: 900, to: 380, q: 0.8, attack: 0.05, trem: { rate: 31, depth: 0.7 }, pan, pri });
  };
  const zap = (vol, pan, delay = 0, pri = 0) => {
    hiss({ dur: 0.07, hold: 0.012, vol, type: 'highpass', freq: 2800, attack: 0.001, delay, pan, pri });
    tone({ freq: vary(118, 0.15), to: 52, type: 'sawtooth', dur: 0.11, vol: vol * 0.8, filter: { type: 'bandpass', freq: 1900, to: 700, q: 2 }, delay, pan, pri });
  };
  // 돌이 부서져 구르는 뒤끝
  const rubble = (vol, pan, delay = 0.06, n = 4, pri = 0) => {
    for (let i = 0; i < n; i++) hiss({ dur: 0.05, vol: vol * (1 - i / (n + 1)), type: 'bandpass', freq: vary(620, 0.35), q: 2.6, delay: delay + i * 0.055, pan: pan + (i % 2 ? 0.25 : -0.25), pri });
  };
  // 잇달아 나는 속성 소리는 0.3초 안에 이어지면 한 칸씩 올라간다: 줄줄이 터지는 게 귀로도 들린다
  const steps = { crash: [0, -1e9], boom: [0, -1e9], burst: [0, -1e9] };
  const climb = name => {
    const now = clock();
    const rec = steps[name];
    rec[0] = now - rec[1] < 300 ? Math.min(9, rec[0] + 1) : 0;
    rec[1] = now;
    return rec[0];
  };

  const fresh = newArmsSounds({ tone, hiss, thump, vary, noteHz, snap, smack, boom, clang, swish, zap, rubble }); // v0.39 새 무기

  // ── 진화한 무기가 겨눈다 ──
  const START = {
    ...fresh.start,
    cut: pan => { // 스르릉
      swish(700, 5200, 0.08, 0.36, pan);
      clang(2640, 0.02, 0.5, pan, 0.04);
    },
    tide: pan => { // 물이 일어선다
      hiss({ dur: 1.2, vol: 0.085, type: 'lowpass', freq: 260, to: 1500, attack: 0.4, pan: -pan * 0.5, panTo: pan, pri: 1 });
      tone({ freq: 66, to: 112, type: 'sine', dur: 0.9, vol: 0.07, attack: 0.35, pan, pri: 0 });
    },
    smite: pan => { // 하늘에서 내려온다
      tone({ freq: 1700, to: 260, type: 'sine', dur: 0.44, vol: 0.024, attack: 0.1, pan, pri: 0 });
      for (const d of [0.12, 0.26]) zap(0.028, pan, d);
    },
    tiger: pan => { // 숨을 들이쉰다
      hiss({ dur: 0.42, vol: 0.055, type: 'bandpass', freq: 280, to: 1250, q: 0.9, attack: 0.34, pan, pri: 0 });
      tone({ freq: 62, to: 84, type: 'sawtooth', dur: 0.42, vol: 0.04, attack: 0.3, filter: { freq: 360 }, vib: { rate: 22, depth: 9 }, pan, pri: 0 });
    },
    hole: pan => { // 모든 소리가 빨려 든다
      tone({ freq: 210, to: 36, type: 'sine', dur: 1.6, vol: 0.075, attack: 0.18, pan, pri: 1 });
      hiss({ dur: 1.6, vol: 0.05, type: 'bandpass', freq: 380, to: 2600, q: 1.4, attack: 1.3, spin: { rate: 2.4, depth: 0.6 }, pan, pri: 0 });
    },
    arrow: pan => { // 슈슈슈슉
      for (let i = 0; i < 6; i++) swish(vary(900, 0.1), 3200, 0.1, 0.17, pan + (i % 2 ? 0.3 : -0.3), i * 0.075);
    },
    comet: pan => {
      hiss({ dur: 0.85, vol: 0.085, type: 'bandpass', freq: 2700, to: 340, q: 0.9, attack: 0.16, pan: -pan, panTo: pan, pri: 1 });
      tone({ freq: 640, to: 130, type: 'sawtooth', dur: 0.75, vol: 0.02, filter: { freq: 1100 }, pan, pri: 0 });
    },
    beam: pan => { // 우웅 하고 차오른다
      tone({ freq: 196, to: 784, type: 'sawtooth', dur: 0.37, vol: 0.03, attack: 0.33, filter: { freq: 700, to: 3000 }, pan, pri: 0 });
      tone({ freq: 392, to: 1568, type: 'sine', dur: 0.37, vol: 0.026, attack: 0.33, pan, pri: 0 });
    },
    nova: pan => { // 빛을 들이마신다
      hiss({ dur: 0.44, vol: 0.05, type: 'bandpass', freq: 600, to: 5200, q: 1.1, attack: 0.41, pan, pri: 0 });
      tone({ freq: 294, to: 1175, type: 'triangle', dur: 0.43, vol: 0.026, attack: 0.38, pan, pri: 0 });
    },
    lotus: pan => {
      [0, 4, 7, 11].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.26, vol: 0.03, attack: 0.01, delay: i * 0.09, pan, pri: 0 }));
    },
    rain: pan => { // 바늘이 쏟아진다
      hiss({ dur: 1, vol: 0.036, type: 'highpass', freq: 3800, to: 5600, attack: 0.12, trem: { rate: 34, depth: 0.7 }, pan, pri: 0 });
      for (let i = 0; i < 5; i++) tone({ freq: vary(3400, 0.2), type: 'sine', dur: 0.06, vol: 0.007, attack: 0.001, delay: 0.16 + i * 0.13, pan: pan + (i % 2 ? 0.3 : -0.3), pri: 0 });
    },
    spear: pan => { // 챙
      clang(1760, 0.022, 0.34, pan);
      swish(900, 3400, 0.07, 0.18, pan);
    },
    guardian: pan => { // 낮은 합창이 일어선다
      for (const semi of [-12, -5, 0]) tone({ freq: noteHz(semi) * 0.985, to: noteHz(semi), type: 'triangle', dur: 0.8, vol: 0.026, attack: 0.12, pan, pri: 1 });
    },
    flare: pan => tone({ freq: noteHz(19), to: noteHz(26), type: 'sine', dur: 0.5, vol: 0.014, attack: 0.12, vib: { rate: 7, depth: 12 }, pan, pri: 0 }),
    cradle: pan => { // 줄을 하나씩 친다
      [0, 3, 7, 10].forEach((semi, i) => tone({ freq: noteHz(7 + semi), type: 'triangle', dur: 0.18, vol: 0.018, attack: 0.001, delay: i * 0.07, pan, pri: 0 }));
    },
    phoenix: pan => { // 봉황의 울음과 날갯짓
      tone({ freq: 740, to: 1480, type: 'sawtooth', dur: 0.4, vol: 0.05, attack: 0.05, filter: { type: 'bandpass', freq: 1700, q: 1.4 }, vib: { rate: 9, depth: 26 }, pan: -pan, panTo: pan, pri: 1 });
      hiss({ dur: 0.9, vol: 0.09, type: 'lowpass', freq: 700, to: 1500, attack: 0.12, trem: { rate: 6, depth: 0.6 }, pan: -pan, panTo: pan, pri: 0 });
    },
    house: pan => { // 큰 그림자가 덮인다
      tone({ freq: 430, to: 96, type: 'sine', dur: 0.48, vol: 0.045, attack: 0.08, pan, pri: 0 });
      hiss({ dur: 0.48, vol: 0.05, type: 'lowpass', freq: 240, to: 900, attack: 0.42, pan, pri: 0 });
    },
    train: pan => { // 뿌우 + 칙칙폭폭
      for (const freq of [523, 659, 784]) tone({ freq, type: 'square', dur: 0.42, vol: 0.011, attack: 0.03, filter: { freq: 1500 }, vib: { rate: 5, depth: 6 }, pan, pri: 1 });
      hiss({ dur: 1.6, vol: 0.055, type: 'lowpass', freq: 900, attack: 0.1, trem: { rate: 8, depth: 0.85 }, pan: -pan, panTo: pan, pri: 1 });
    },
    moon: pan => {
      swish(420, 1900, 0.1, 0.42, pan);
      clang(1480, 0.014, 0.5, pan);
    },
    thrust: pan => { // 칼이 튀어나간다
      swish(1500, 5200, 0.07, 0.16, pan);
      clang(2350, 0.017, 0.3, pan, 0.02);
    },
    vent: pan => hiss({ dur: 0.34, vol: 0.13, type: 'lowpass', freq: 220, to: 700, attack: 0.2, pan, pri: 0 }),
    breath: pan => hiss({ dur: 0.85, vol: 0.12, type: 'lowpass', freq: 420, to: 2000, attack: 0.07, trem: { rate: 19, depth: 0.45 }, pan, pri: 0 }),
    // ★5 필살: 하늘에서 거대한 무기가 떨어진다
    finish: pan => {
      tone({ freq: 1900, to: 210, type: 'sine', dur: 0.5, vol: 0.045, attack: 0.12, pan, pri: 2 });
      hiss({ dur: 0.5, vol: 0.07, type: 'bandpass', freq: 3400, to: 420, q: 0.9, attack: 0.3, pan, pri: 2 });
    },
  };

  // ── 맞는 순간 ──
  const HIT = {
    ...fresh.hit,
    cut: (pan, detail) => {
      if (!detail.second) { // 베는 순간은 높고 짧게, 다 멈춘 뒤에 터진다
        snap(0.13, pan);
        swish(5600, 1300, 0.09, 0.15, pan, 0, 1);
        clang(3100, 0.022, 0.42, pan, 0.01, 1);
      } else boom(1.1, pan);
    },
    tide: pan => { // 철썩
      thump(vary(118, 0.05), 34, 0.22, 0.42, 0, 1);
      smack(0.7, pan);
      hiss({ dur: 0.7, vol: 0.3, type: 'bandpass', freq: 1700, to: 520, q: 0.6, attack: 0.006, hold: 0.12, pan, pri: 1 });
    },
    storm: pan => { // 휘이익 쿵: 태풍이 떼를 처음 감아올리는 순간
      hiss({ dur: 0.6, vol: 0.26, type: 'bandpass', freq: 520, to: 2300, q: 0.8, attack: 0.02, hold: 0.08, spin: { rate: 3, depth: 0.5 }, pan, pri: 1 });
      smack(0.7, pan, 0.02);
      thump(vary(126, 0.06), 40, 0.2, 0.34, 0.02, 1);
    },
    smite: (pan, detail) => {
      if (detail.second) hiss({ dur: 0.8, vol: 0.2, type: 'lowpass', freq: 1100, to: 130, attack: 0.01, trem: { rate: 15, depth: 0.5 }, pan, pri: 0 });
      else {
        boom(1.3, pan);
        zap(0.09, pan, 0, 1);
        clang(410, 0.03, 0.7, pan, 0.02);
      }
    },
    tiger: pan => { // 어흥
      growl(136, 66, 0.42, 0.8, pan);
      smack(0.6, pan);
      thump(96, 34, 0.18, 0.4, 0, 1);
    },
    claw: pan => { // 좌악
      for (const d of [0, 0.035, 0.07]) swish(3400, 900, 0.3, 0.17, pan, d, 1);
      smack(0.6, pan, 0.03);
    },
    hole: pan => { // 한 점으로 오므라들었다가 터진다
      boom(1.25, pan);
      tone({ freq: 44, to: 28, type: 'sine', dur: 0.7, vol: 0.16, attack: 0.02, pan, pri: 1 });
    },
    arrow: pan => {
      smack(0.36, pan, 0, 0);
    },
    comet: pan => {
      boom(1.45, pan);
      rubble(0.1, pan, 0.14, 5);
    },
    beam: pan => { // 줄기가 나가는 동안 이어진다
      boom(0.6, pan);
      tone({ freq: 185, to: 165, type: 'sawtooth', dur: 0.8, vol: 0.036, attack: 0.02, hold: 0.45, filter: { freq: 2600, to: 1100 }, vib: { rate: 24, depth: 5 }, pan, pri: 1 });
      hiss({ dur: 0.8, vol: 0.05, type: 'bandpass', freq: 3000, to: 1700, q: 0.8, attack: 0.02, trem: { rate: 28, depth: 0.35 }, pan, pri: 1 });
    },
    nova: pan => {
      boom(1.35, pan);
      [12, 19, 24].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.6, vol: 0.026, attack: 0.002, delay: 0.02 + i * 0.03, pan, pri: 0 }));
    },
    lotus: pan => {
      boom(0.85, pan);
      hiss({ dur: 0.6, vol: 0.06, type: 'bandpass', freq: 420, to: 1900, q: 0.8, attack: 0.06, trem: { rate: 18, depth: 0.4 }, pan, pri: 0 });
      [7, 12, 16].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.4, vol: 0.02, delay: i * 0.03, pan, pri: 0 }));
    },
    rain: pan => {
      boom(0.8, pan);
      clang(2700, 0.026, 0.5, pan, 0.01, 1);
    },
    drop: pan => {
      hiss({ dur: 0.022, vol: 0.05, type: 'highpass', freq: 4200, attack: 0.001, pan, pri: 0 });
      tone({ freq: vary(760, 0.1), to: 260, type: 'triangle', dur: 0.05, vol: 0.07, attack: 0.001, pan, pri: 0 });
    },
    // 캐릭터 무기
    snipe: pan => { // 탕!
      thump(vary(210, 0.04), 50, 0.17, 0.26, 0, 1);
      smack(0.55, pan);
      hiss({ dur: 0.28, vol: 0.24, type: 'bandpass', freq: 3600, to: 700, q: 0.6, attack: 0.001, hold: 0.03, pan, pri: 1 });
    },
    post: pan => { // 별자리: 땡 + 펑
      for (const [freq, vol] of [[1318, 0.03], [1976, 0.018]]) tone({ freq: vary(freq, 0.03), type: 'triangle', dur: 0.22, vol, attack: 0.001, pan, pri: 0 });
      smack(0.36, pan, 0, 0);
    },
    guardian: pan => { // 큰 칼이 쓸고 지나간다
      swish(420, 2300, 0.34, 0.32, pan, 0, 1);
      snap(0.1, pan, 0.03);
      smack(0.9, pan, 0.03);
      thump(vary(116, 0.05), 36, 0.22, 0.42, 0.03, 1);
    },
    field: pan => {
      thump(vary(140, 0.06), 62, 0.1, 0.18, 0, 0);
      hiss({ dur: 0.2, vol: 0.14, type: 'bandpass', freq: 1000, to: 480, q: 0.6, attack: 0.004, hold: 0.02, pan, pri: 0 });
    },
    lasso: pan => { // 꽉 조인다
      tone({ freq: 230, to: 460, type: 'sawtooth', dur: 0.1, vol: 0.022, filter: { type: 'bandpass', freq: 900, q: 2 }, pan, pri: 0 });
      smack(0.5, pan, 0.05, 0);
    },
    cradle: pan => {
      tone({ freq: 190, to: 480, type: 'sawtooth', dur: 0.12, vol: 0.026, filter: { type: 'bandpass', freq: 900, q: 2 }, pan, pri: 0 });
      boom(0.9, pan, 0.05);
      clang(1240, 0.018, 0.4, pan, 0.05);
    },
    feather: pan => {
      tone({ freq: vary(520, 0.08), to: 150, type: 'triangle', dur: 0.09, vol: 0.09, attack: 0.001, pan, pri: 0 });
      hiss({ dur: 0.16, vol: 0.09, type: 'bandpass', freq: 700, to: 2200, q: 0.9, attack: 0.02, pan, pri: 0 });
    },
    house: (pan, detail) => { // 태산: 두 번째는 땅이 울린다
      if (detail.second) hiss({ dur: 0.8, vol: 0.22, type: 'lowpass', freq: 1000, to: 120, attack: 0.01, trem: { rate: 13, depth: 0.5 }, pan, pri: 0 });
      else {
        boom(1.5, pan);
        rubble(0.12, pan, 0.1, 6);
      }
    },
    cart: pan => { // 와장창
      smack(0.55, pan, 0, 0);
      [0, 0.05, 0.11].forEach((d, i) => tone({ freq: vary(420 - i * 70, 0.1), to: 180, type: 'square', dur: 0.05, vol: 0.02, filter: { freq: 1300 }, delay: d, pan: pan + (i - 1) * 0.25, pri: 0 }));
    },
    vent: pan => { // 쿠구궁
      boom(1.4, pan);
      hiss({ dur: 0.8, vol: 0.07, type: 'lowpass', freq: 520, to: 120, attack: 0.05, trem: { rate: 17, depth: 0.5 }, pan, pri: 0 });
    },
    lava: pan => {
      tone({ freq: vary(460, 0.08), to: 96, type: 'triangle', dur: 0.12, vol: 0.11, attack: 0.001, pan, pri: 0 });
      hiss({ dur: 0.15, vol: 0.12, type: 'bandpass', freq: 1100, to: 460, q: 0.6, attack: 0.002, hold: 0.016, pan, pri: 0 });
    },
    thrust: pan => {
      snap(0.1, pan);
      clang(2350, 0.03, 0.36, pan, 0, 1);
      smack(0.75, pan);
    },
    finish: pan => {
      duck(0.35, 0.7);
      boom(1.75, pan, 0, 2);
      tone({ freq: 52, to: 26, type: 'sine', dur: 0.9, vol: 0.2, attack: 0.01, pan, pri: 2 });
      [0, 7, 12, 19].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.9, vol: 0.03, attack: 0.003, delay: 0.04 + i * 0.035, pan, pri: 2 }));
      rubble(0.05, pan, 0.16, 6, 1);
    },
  };
  // 같은 소리가 겹쳐 뭉개지지 않게 종류마다 쉬는 시간(ms). 작은 것이 잇달아 떨어지는 것만 짧다
  const HIT_GAP = { lava: 90, arrow: 70, drop: 60, post: 110, feather: 90, claw: 120, tide: 240, storm: 260, ...fresh.gap };

  // ── 기본 무기가 나갈 때 ──
  const THROW = {
    ...fresh.cast,
    spray: pan => { // 파동: 슈웅
      hiss({ dur: 0.34, vol: 0.17, type: 'bandpass', freq: 380, to: 1700, q: 0.8, attack: 0.06, pan, pri: 0 });
      tone({ freq: 150, to: 74, type: 'sine', dur: 0.26, vol: 0.06, attack: 0.01, pan, pri: 0 });
    },
    boomerang: pan => hiss({ dur: 0.3, vol: 0.08, type: 'highpass', freq: 2600, to: 4200, attack: 0.03, trem: { rate: 24, depth: 0.85 }, pan, pri: 0 }),
    hoop: pan => { // 칼바퀴가 구른다
      hiss({ dur: 0.4, vol: 0.12, type: 'bandpass', freq: 900, to: 2300, q: 1.2, attack: 0.05, trem: { rate: 19, depth: 0.7 }, pan, pri: 0 });
      clang(2100, 0.008, 0.25, pan);
    },
    bubble: pan => tone({ freq: 74, to: 138, type: 'sine', dur: 0.34, vol: 0.07, attack: 0.05, vib: { rate: 13, depth: 7 }, pan, pri: 0 }), // 중력구: 우웅
    scatter: pan => { // 펑!
      smack(0.5, pan, 0, 0);
    },
    pong: pan => tone({ freq: vary(880, 0.05), to: 610, type: 'triangle', dur: 0.06, vol: 0.085, attack: 0.001, pan, pri: 0 }),
    twin: pan => tone({ freq: vary(noteHz(19), 0.02), to: noteHz(12), type: 'triangle', dur: 0.07, vol: 0.05, attack: 0.002, pan, pri: 0 }),
    needle: pan => {
      swish(2600, 5600, 0.1, 0.11, pan);
      clang(3800, 0.005, 0.12, pan);
    },
    lasso: pan => { for (const d of [0, 0.09]) swish(680, 1700, 0.14, 0.1, pan, d); },
    cart: pan => { // 덜컹덜컹
      thump(vary(120, 0.08), 62, 0.09, 0.16, 0, 0);
      hiss({ dur: 0.8, vol: 0.03, type: 'lowpass', freq: 420, attack: 0.05, trem: { rate: 13, depth: 0.7 }, pan, pri: 0 });
    },
    blaze: pan => hiss({ dur: 0.2, vol: 0.15, type: 'bandpass', freq: 380, to: 1300, q: 0.9, attack: 0.07, pan, pri: 0 }),
  };

  return {
    toolSwat: (detail, listenerX) => { // 대검: 쉬익, 퍽
      if (!canPlay('toolSwat', 200)) return;
      const pan = side(detail, listenerX, 0.5);
      swish(700, 3600, 0.12, 0.16, pan);
      if (!detail?.hits) return;
      snap(0.07, pan, 0.05, 0);
      smack(0.5, pan, 0.05, 0);
      clang(2500, 0.012, 0.25, pan, 0.05);
    },
    toolPulse: (detail, listenerX) => { // 수호진이 울린다
      if (!canPlay('toolPulse', 420)) return;
      const pan = side(detail, listenerX, 0.3);
      const k = Number(detail?.scale) || 1;
      thump(126, 62, 0.09 * k, 0.2, 0, 0);
      for (const semi of [-5, 2]) tone({ freq: noteHz(semi), type: 'triangle', dur: 0.34, vol: 0.04 * k, attack: 0.008, pan, pri: 0 });
    },
    toolGong: (detail, listenerX) => { // 포효: 어흥. 메아리는 작게
      if (!canPlay('toolGong', 180)) return;
      const k = Number(detail?.scale) || 1;
      growl(k < 1 ? 140 : 122, k < 1 ? 84 : 70, 0.2 * k, 0.42, side(detail, listenerX, 0.3), 0);
      thump(112, 50, 0.12 * k, 0.22, 0, 0);
    },
    toolThrow: (detail, listenerX) => {
      const id = THROW[detail?.id] ? detail.id : 'boomerang';
      if (!canPlay(`toolThrow:${id}`, id === 'spray' ? 420 : 300)) return;
      THROW[id](side(detail, listenerX, 0.4));
    },
    rigSet: (detail, listenerX) => { // 설치물이 펼쳐진다: 철컥
      if (canPlay('rigSet', 160)) fresh.rig.set(side(detail, listenerX));
    },
    rigShot: (detail, listenerX) => {
      const shot = fresh.rig[detail?.id];
      if (shot && detail.id !== 'set' && canPlay(`rigShot:${detail.id}`, detail.id === 'pylon' ? 260 : 150)) shot(side(detail, listenerX));
    },
    toolPop: (detail, listenerX) => { // 중력구: 훅 빨아들였다가 쿵
      if (!canPlay('toolPop', 130)) return;
      const pan = side(detail, listenerX);
      snap(0.05, pan, 0, 0);
      thump(vary(132, 0.08), 38, 0.18, 0.26, 0, 0);
      smack(0.5, pan, 0, 0);
    },
    castStart: (detail, listenerX) => {
      const kind = detail?.kind;
      if (!START[kind] || !canPlay(`castStart:${kind}`, 260)) return;
      START[kind](side(detail, listenerX));
    },
    castHit: (detail, listenerX) => {
      const kind = detail?.kind;
      if (!HIT[kind] || !canPlay(`castHit:${kind}${detail.second ? ':2' : ''}`, HIT_GAP[kind] || 160)) return;
      HIT[kind](side(detail, listenerX), detail);
    },
    // ── 속성 ── 여섯이 저마다 다른 재료: 전기 · 불 · 유리 · 거품 · 나무 · 화약
    elZap: (detail, listenerX) => {
      if (!canPlay('elZap', 90)) return;
      zap(0.12, side(detail?.points?.[0], listenerX, 0.5));
    },
    elChain: (detail, listenerX) => { // 번개가 적에서 적으로 튄다: 파지직
      if (!canPlay('elChain', 95)) return;
      const pan = side(detail?.points?.[0], listenerX);
      zap(0.17, pan);
      zap(0.1, pan + 0.2, 0.05);
      tone({ freq: vary(500, 0.08), to: 120, type: 'triangle', dur: 0.1, vol: 0.09, attack: 0.001, delay: 0.01, pan, pri: 0 });
    },
    elBurst: (detail, listenerX) => { // 불타던 적이 터진다: 펑, 화르르
      if (!canPlay('elBurst', 62)) return;
      const pan = side(detail, listenerX);
      const up = 1 + climb('burst') * 0.06;
      thump(vary(176, 0.06) * up, 52, 0.14, 0.18, 0, 0);
      hiss({ dur: 0.3, vol: 0.2, type: 'bandpass', freq: 620 * up, to: 2000, q: 0.7, attack: 0.004, trem: { rate: 23, depth: 0.4 }, pan, pri: 0 });
    },
    elShatter: (detail, listenerX) => { // 언 적이 깨진다: 쨍그랑
      if (!canPlay('elShatter', 70)) return;
      const pan = side(detail, listenerX);
      hiss({ dur: 0.09, vol: 0.12, type: 'highpass', freq: 3400, attack: 0.001, pan, pri: 0 });
      [0, 0.025, 0.06, 0.1].forEach((d, i) => tone({ freq: vary(noteHz(36 - i * 5), 0.06), type: 'triangle', dur: 0.12, vol: 0.055, attack: 0.001, delay: d, pan: pan + (i % 2 ? 0.2 : -0.2), pri: 0 }));
      if (detail?.big) smack(0.8, pan);
    },
    elCloud: (detail, listenerX) => { // 독구름: 부글, 푸슈
      if (!canPlay('elCloud', 260)) return;
      const pan = side(detail, listenerX);
      [0, 0.06, 0.13].forEach((d, i) => plip(d, 0.09, pan + (i - 1) * 0.2, 340 + i * 110, 0));
      hiss({ dur: 0.45, vol: 0.09, type: 'bandpass', freq: 1000, to: 480, q: 0.8, attack: 0.04, pan, pri: 0 });
    },
    elCrash: (detail, listenerX) => { // 날아간 적이 들이받는다: 볼링 핀이 딱딱딱. 이어질수록 높아진다
      if (!canPlay('elCrash', 48)) return;
      const pan = side(detail, listenerX);
      const freq = noteHz(penta(climb('crash')) - 12);
      tone({ freq, to: freq * 0.9, type: 'triangle', dur: 0.08, vol: 0.12, attack: 0.001, pan, pri: 0 });
      hiss({ dur: 0.07, hold: 0.012, vol: 0.18, type: 'bandpass', freq: 1700, q: 1.2, attack: 0.001, pan, pri: 0 });
    },
    elBoom: (detail, listenerX) => { // 줄줄이 터진다
      if (!canPlay('elBoom', 80)) return;
      const pan = side(detail, listenerX);
      const up = 1 + climb('boom') * 0.07;
      const k = detail?.gen ? 0.75 : 1;
      snap(0.06 * k, pan, 0, 0);
      thump(vary(142, 0.05) * up, 36, 0.17 * k, 0.3, 0, 0);
      hiss({ dur: 0.26, vol: 0.25 * k, type: 'bandpass', freq: 1300 * up, to: 420, q: 0.55, attack: 0.001, hold: 0.03, pan, pri: 0 });
    },
    elPop: (detail, listenerX) => {
      if (!canPlay('elPop', 120)) return;
      const pan = side(detail, listenerX);
      smack(0.5, pan, 0, 0);
    },
  };
}
