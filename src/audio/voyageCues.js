// v0.38 갯마을의 소리: 등대를 업은 돌거북, 등대에 달려드는 바다의 것들, 등대를 붙드는 보스. audio.js의 합성 재료(tone · hiss · thump …)로 만든다.
// 귀로 먼저 알아야 하는 것은 둘이다: 등대가 맞고 있나(돌을 두드리는 '똑똑'부터 보스가 무는 '쾅'까지, 셀수록 낮고 크다)와
// 무엇이 달려드나(빨간 예고마다 다른 차오르는 소리). 사람을 등대에 올리는 소리와 등대가 터지는 소리는 과수원과 같은 것을 쓴다(cues.js SOUND).
// kit은 audio.js createAudio가 넘기는 재료 묶음이다. 이 파일은 audio.js를 읽지 않는다(서로 읽으면 묶음이 꼬인다).

// 사건 → 소리 이름. 여기 없는 사건(voyFlame { on: false } 등 그림만 있는 것)은 소리가 없다
const VA_SAME = ['beamCatch', 'voyDry', 'voyLatch', 'voyKnock', 'voyCling', 'voySharkAim', 'voyFlinch', 'voySharkDash', 'voySharkBite', 'voyPuff', 'voyBurst', 'voyZap', 'voySpit', 'voyInk', 'voySwallow',
  'voyFreed', 'voyRise', 'voyChomp', 'voyPop', 'voySchool', 'voySiege', 'voyLure', 'turtleGrow', 'voyPart', 'voyLeg', 'voyFront', 'voyFork', 'voyTurn', 'voyWhirl', 'voyCrumble', 'voySurge', 'voyDive', 'voyFire',
  'voyCannon', 'voyShellHit', 'voyRocket', 'voyRocketHit', 'voyThorn', 'voyFlame', 'voyDrum', 'voyBombs', 'voyBombHit',
  'voyWaveWarn', 'voyWaveGo', 'voyPodAim', 'voyPodGo', 'voyUnmask',
  'voyGripAim', 'voyWrapAim', 'voyLungeAim', 'voyLunge', 'voyBossBite', 'voyBossPart', 'voyBossCut', 'voyBossDown'];
export const VOYAGE_CUES = Object.freeze(Object.fromEntries(VA_SAME.map(name => [name, name])));

// HUD → 음악의 긴장도(0~4). 갈림길과 숨 돌릴 때는 고요, 바다가 깊어질수록 한 단계씩, 우두머리가 있거나 등대나 하트가 얼마 안 남으면 3
export function voyageMood(hud) {
  const { voyage } = hud;
  if (voyage.phase === 'fork' || voyage.phase === 'calm') return hud.t < 6 ? 1 : 0;
  if (hud.midboss && hud.midboss.hp > 0) return 4;
  const act = hud.act && Number.isFinite(hud.act.n) ? hud.act.n : 1;
  if ((hud.elites && hud.elites.length) || hud.beacon?.low || (Number.isFinite(hud.hearts) && hud.hearts <= 2)) return 3;
  return act >= 2 ? 2 : 1;
}

export function voyageSounds(kit) {
  const { duck, canPlay, vary, noteHz, drum, anvil, jingSynth, boatHorn, playSting, sidePan, roar, bubbles, plip, creak } = kit;
  // 배경음에 묻히지 않게 이 파일의 소리는 재료보다 크게 낸다(부수는 순간의 0.1초가 음악과 같은 크기: tools/cues.mjs · seamix.mjs로 잰 값)
  const LOUD = 1.75;
  const tone = o => kit.tone({ ...o, vol: o.vol * LOUD });
  const hiss = o => kit.hiss({ ...o, vol: o.vol * LOUD });
  const thump = (from, to, vol, dur, delay = 0, pri = 2) => kit.thump(from, to, Math.min(0.85, vol * LOUD), dur, delay, pri);
  const bell = (semi, vol, delay, dur, pri, pan) => kit.bell(semi, vol * LOUD, delay, dur, pri, pan);
  const knock = (delay, freq, vol, pan, pri) => kit.knock(delay, freq, vol * LOUD, pan, pri);
  const slosh = (delay, dur, vol, pan, pri) => kit.slosh(delay, dur, vol * LOUD, pan, pri);
  const clack = (delay, vol, pitch, pan, pri) => kit.clack(delay, vol * LOUD, pitch, pan, pri);
  const thunderclap = (delay, k, pan, pri) => kit.thunderclap(delay, k * 1.3, pan, pri);

  // ── 재료 ──
  // 폰 스피커는 280Hz 아래를 거의 내지 못한다: 낮은 '쿵'마다 배음이 있는 톱니를 얹어 가운데 소리로도 들리게 한다
  const growl = (delay, from, to, dur, vol, cut, pan, pri) => tone({ freq: from, to, type: 'sawtooth', dur, vol, attack: 0.002, delay, filter: { type: 'lowpass', freq: cut, to: Math.max(160, cut * 0.16), q: 0.9 }, pan, pri });
  // 나무배가 쪼개진다: '콰작' 하고 찢어지는 앞머리(저격의 '탕'처럼 위에서 아래로 훑는다) + 널빤지가 제각각 떨어지는 소리 n개
  const timber = (delay, vol, n, pan, pri = 2) => {
    hiss({ dur: 0.46, vol: vol * 1.9, type: 'bandpass', freq: 3600, to: 520, q: 0.5, attack: 0.001, delay, pan, pri: Math.min(3, pri + 1) });
    growl(delay, 330, 90, 0.36, vol * 1.05, 2600, pan, pri);
    for (let i = 0; i < n; i++) {
      const at = delay + 0.018 + (i / n) ** 1.3 * 0.3;
      const f = 150 + Math.random() * 330;
      tone({ freq: f, to: f * 0.82, type: 'triangle', dur: 0.09, vol: vol * (0.8 - (0.5 * i) / n), attack: 0.001, delay: at, pan: pan + (Math.random() - 0.5) * 0.5, pri });
      if (i % 2 === 0) hiss({ dur: 0.03, vol: vol * 0.5, type: 'bandpass', freq: 1500 + Math.random() * 1600, q: 2, attack: 0.001, delay: at, pan, pri: Math.max(0, pri - 1) });
    }
  };
  // 화약이 터진다. k가 클수록 크고 낮다
  const blast = (delay, k, pan, pri = 3) => {
    tone({ freq: 118 - 22 * k, to: 27, type: 'sine', dur: 0.34 + 0.3 * k, vol: 0.26 + 0.18 * k, attack: 0.002, delay, pan: pan * 0.5, pri });
    growl(delay, 200 - 30 * k, 48, 0.55 + 0.35 * k, 0.1 + 0.07 * k, 2300, pan, pri);
    hiss({ dur: 0.75 + 0.7 * k, vol: 0.17 + 0.12 * k, type: 'lowpass', freq: 3800, to: 220, q: 0.6, attack: 0.001, delay, pan, pri });
    hiss({ dur: 0.09, vol: 0.12 + 0.07 * k, type: 'bandpass', freq: 3200, to: 1000, q: 0.5, attack: 0.001, delay, pan, pri: Math.max(1, pri - 1) });
  };
  // 금빛: 맑은 종 둘(솔 → 레)이 짧게 오른다. '여기를 때리면 놓는다'는 신호는 어디서나 이 소리다
  const gold = (delay, vol, pan, pri = 2) => {
    bell(7, vol, delay, 0.42, pri, pan);
    bell(14, vol * 0.85, delay + 0.075, 0.6, pri, pan);
  };
  // 큰 북 '둥': 대취타의 용고. 가죽이 울리는 낮은 음 + 채가 닿는 소리
  const warDrum = (delay, vol, pri = 2) => {
    tone({ freq: vary(92, 0.02), to: 46, type: 'sine', dur: 0.62, vol, attack: 0.003, delay, pri });
    growl(delay, 240, 120, 0.42, vol * 0.46, 1300, 0, pri);
    hiss({ dur: 0.05, vol: vol * 0.45, type: 'bandpass', freq: 1500, to: 500, q: 0.6, attack: 0.001, delay, pri });
  };
  // 나발: 한 음을 길게 뻗다 끝이 살짝 솟는다
  const nabal = (delay, semi, dur, vol, pan = 0, pri = 3) => [[-7, 1], [6, 0.7]].forEach(([detune, share]) =>
    tone({ freq: noteHz(semi), bend: [[dur * 0.7, noteHz(semi)], [dur * 0.9, noteHz(semi + 1.6)]], type: 'sawtooth', detune, dur, vol: vol * share, attack: 0.07, hold: dur * 0.6, delay, filter: { type: 'lowpass', freq: 700, to: 1900, q: 1.4 }, vib: { rate: 5.2, depth: 2.2 }, pan, pri }));
  // 흐느끼는 바람(난파선 무덤 · 검은 바다)
  const wail = (delay, semi, dur, vol, pan = 0, pri = 2) =>
    tone({ freq: noteHz(semi), bend: [[dur * 0.35, noteHz(semi + 1.5)], [dur, noteHz(semi - 3)]], type: 'sine', dur, vol, attack: dur * 0.4, delay, vib: { rate: 4.4, depth: noteHz(semi) * 0.022 }, pan, pri });

  // 돌등딱지와 등대를 두드린다. k가 클수록 크고 낮다(0 = 돌게의 '똑', 1 = 보스가 무는 '쾅')
  const stone = (delay, vol, k, pan, pri = 2) => {
    tone({ freq: vary(640 - 350 * k, 0.05), to: 430 - 250 * k, type: 'triangle', dur: 0.09 + 0.12 * k, vol, attack: 0.001, delay, pan, pri });
    growl(delay, 280 - 130 * k, 96 - 46 * k, 0.16 + 0.3 * k, vol * 0.8, 1600, pan, pri);
    hiss({ dur: 0.05 + 0.08 * k, vol: vol * 0.7, type: 'bandpass', freq: 2200 - 900 * k, to: 640, q: 1, attack: 0.001, delay, pan, pri: Math.max(0, pri - 1) });
  };

  // 새 바다에 들어선다: 그 바다의 소리가 먼저 온다
  const seas = {
    shoal: () => { slosh(0, 1.2, 0.15, -0.4); boatHorn(0.1, { dur: 1.1, vol: 0.045, pan: 0.35, echo: true, pri: 3 }); warDrum(0.75, 0.24); },
    reef: () => { slosh(0, 1.1, 0.16, -0.45); slosh(0.35, 1.2, 0.17, 0.45); [0.2, 0.55, 0.8].forEach((d, i) => knock(d, 120 - i * 14, 0.1, i % 2 ? 0.4 : -0.4)); },
    graves: () => { creak(0, 46, 24, 1.1, 0.08, -0.35, 3); wail(0.15, 2, 1.7, 0.05, 0.3, 3); creak(0.7, 30, 52, 0.9, 0.06, 0.4); },
    fog: () => { boatHorn(0, { dur: 1.7, vol: 0.05, pan: 0.5, echo: true, pri: 3 }); hiss({ dur: 2, vol: 0.04, type: 'bandpass', freq: 420, to: 700, q: 1.4, attack: 1, pri: 2 }); },
    glow: () => { [-5, 2, 7, 11, 14, 19].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 1.3, vol: 0.045, attack: 0.3, delay: i * 0.13, vib: { rate: 5, depth: 8 }, pan: (i % 2 ? 1 : -1) * 0.4, pri: 3 })); bubbles(0.2, 1.2, 6, 0.03, 0, 320); },
    whirl: () => { hiss({ dur: 2, vol: 0.15, type: 'bandpass', freq: 300, to: 900, q: 1.1, attack: 0.7, wobble: { rate: 1.6, depth: 180 }, spin: { rate: 0.9, depth: 0.75 }, pri: 3 }); tone({ freq: 46, to: 74, type: 'sine', dur: 1.8, vol: 0.14, attack: 1, pri: 3 }); },
    storm: () => { thunderclap(0.05, 1.1, 0.3, 3); hiss({ dur: 2.2, vol: 0.12, type: 'bandpass', freq: 380, to: 1100, q: 0.8, attack: 0.9, wobble: { rate: 0.8, depth: 220 }, pan: -0.6, panTo: 0.6, pri: 3 }); warDrum(0.9, 0.28); },
    abyss: () => { tone({ freq: 44, to: 36, type: 'sine', dur: 2.6, vol: 0.2, attack: 0.5, pri: 3 }); growl(0.1, 110, 60, 2.2, 0.07, 900, 0, 3); wail(0.35, -10, 2, 0.05, -0.4, 3); [0.5, 1.3, 2.1].forEach((d, i) => warDrum(d, 0.24 + i * 0.03, 3)); },
  };

  return {
    // ── 등대 불빛 ──
    beamCatch: (detail, listenerX) => { // 불빛에 든 적이 지글거린다: 자주 나므로 아주 작게
      if (!canPlay('beamCatch', 260)) return;
      hiss({ dur: 0.16, vol: 0.026, type: 'highpass', freq: 4600, to: 2600, attack: 0.004, trem: { rate: 42, depth: 0.6 }, pan: sidePan(detail, listenerX), pri: 0 });
    },
    voyDry: (detail, listenerX) => { // 먹물이 불빛에 말라 사라진다
      if (!canPlay('voyDry', 160)) return;
      hiss({ dur: 0.2, vol: 0.05, type: 'bandpass', freq: 3200, to: 5200, q: 1.2, attack: 0.02, pan: sidePan(detail, listenerX), pri: 1 });
    },
    // ── 등대에 달려드는 것 ──
    voyLatch: (detail, listenerX) => { // 등딱지에 붙었다
      const small = detail?.kind !== 'crab';
      if (!canPlay(small ? 'voyLatchSmall' : 'voyLatch', small ? 240 : 160)) return;
      const pan = sidePan(detail, listenerX);
      if (small) { knock(0, 330, 0.035, pan, 0); return; }
      knock(0, 240, 0.08, pan, 1);
      hiss({ dur: 0.1, vol: 0.04, type: 'bandpass', freq: 900, to: 420, q: 1, attack: 0.004, pan, pri: 0 });
    },
    voyKnock: (detail, listenerX) => { // 등대를 두드린다: 돌게 '똑똑', 바다뱀 '깍', 소라게와 아귀 '쿵'
      const kind = detail?.kind || 'crab';
      if (!canPlay(`voyKnock:${kind}`, kind === 'crab' ? 300 : 260)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      if (kind === 'crab') { stone(0, 0.09, 0.05, pan, 1); stone(0.11, 0.11, 0.12, pan, 1); return; }
      if (kind === 'eel') { stone(0, 0.09, 0.2, pan, 1); clack(0.01, 0.06, 1.5, pan, 1); return; }
      if (kind === 'marlin') { stone(0, 0.11, 0.3, pan, 1); clack(0, 0.07, 1.25, pan, 1); return; }
      if (kind === 'lurker') { stone(0, 0.1, 0.22, pan, 1); clack(0.01, 0.06, 1.1, pan, 1); return; }
      stone(0, kind === 'angler' ? 0.22 : 0.19, 0.62, pan, 2);
      thump(104, 40, 0.24, 0.32, 0, 2);
      if (kind === 'angler') clack(0.01, 0.12, 0.6, pan, 2);
    },
    voyCling: (detail, listenerX) => { // 불가사리가 등실에 철썩 붙었다: 빛이 가려지듯 음이 가라앉는다
      if (!canPlay('voyCling', 400)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      hiss({ dur: 0.12, vol: 0.12, type: 'bandpass', freq: 1100, to: 380, q: 0.8, attack: 0.002, pan, pri: 2 });
      tone({ freq: noteHz(4), to: noteHz(-3), type: 'triangle', dur: 0.42, vol: 0.05, attack: 0.01, delay: 0.04, filter: { freq: 2200, to: 500 }, pan, pri: 2 });
    },
    voySharkAim: (detail, listenerX) => { // 빨간 길이 뜬다: 길이가 곧 남은 시간
      if (!canPlay('voySharkAim', 170)) return;
      const pan = sidePan(detail, listenerX);
      const dur = Math.max(0.3, Math.min(1.6, Number(detail?.dur) || 0.9));
      hiss({ dur, vol: 0.075, type: 'bandpass', freq: 380, to: 1500, q: 1.2, attack: dur * 0.85, pan, pri: 2 });
      tone({ freq: 92, to: 156, type: 'sawtooth', dur, vol: 0.035, attack: dur * 0.7, filter: { freq: 500, to: 1100 }, pan, pri: 1 });
    },
    voyFlinch: (detail, listenerX) => { // 겨누다 맞고 물러난다
      if (!canPlay('voyFlinch', 200)) return;
      const pan = sidePan(detail, listenerX);
      slosh(0, 0.34, 0.08, pan, 1);
      plip(0.03, 0.07, pan, 700, 1);
    },
    voySharkDash: (detail, listenerX) => {
      if (!canPlay('voySharkDash', 160)) return;
      const pan = sidePan(detail, listenerX);
      hiss({ dur: 0.42, vol: 0.17, type: 'bandpass', freq: 1700, to: 500, q: 0.7, attack: 0.02, pan, panTo: -pan * 0.6, pri: 2 });
      thump(120, 56, 0.12, 0.18, 0, 1);
    },
    voySharkBite: (detail, listenerX) => { // 상어가 등딱지를 들이받는다
      if (!canPlay('voySharkBite', 180)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      stone(0, 0.2, 0.5, pan, 2);
      clack(0.01, 0.12, 0.75, pan, 2);
      thump(120, 46, 0.22, 0.26, 0, 2);
    },
    voyPuff: (detail, listenerX) => { // 복어가 부푼다: 풍선처럼 차오른다. 다 차면 터진다
      if (!canPlay('voyPuff', 110)) return;
      const dur = Math.max(0.3, Math.min(1.2, Number(detail?.dur) || 0.65));
      tone({ freq: 210, to: 620, type: 'triangle', dur, vol: 0.06, attack: dur * 0.5, vib: { rate: 17, depth: 22 }, pan: sidePan(detail, listenerX), pri: 1 });
    },
    voyBurst: (detail, listenerX) => {
      if (!canPlay('voyBurst', 90)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      blast(0, detail?.good ? 0.34 : 0.5, pan, 2);
      plip(0.05, 0.06, pan, 520, 1);
    },
    voyZap: (detail, listenerX) => { // 해파리가 번쩍인다
      if (!canPlay('voyZap', 130)) return;
      const pan = sidePan(detail, listenerX);
      tone({ freq: 1500, to: 420, type: 'square', dur: 0.2, vol: 0.026, attack: 0.001, trem: { rate: 58, depth: 0.8 }, filter: { freq: 3600, to: 900 }, pan, pri: 1 });
      hiss({ dur: 0.16, vol: 0.05, type: 'highpass', freq: 3200, attack: 0.001, trem: { rate: 46, depth: 0.7 }, pan, pri: 1 });
    },
    voyPop: (detail, listenerX) => { // 해파리가 터지며 둘레의 적을 튕긴다
      if (!canPlay('voyPop', 100)) return;
      tone({ freq: 520, to: 190, type: 'sine', dur: 0.24, vol: 0.09, attack: 0.002, vib: { rate: 22, depth: 40 }, pan: sidePan(detail, listenerX), pri: 1 });
    },
    voySpit: (detail, listenerX) => { // 주꾸미가 먹물을 뱉는다
      if (!canPlay('voySpit', 130)) return;
      const pan = sidePan(detail, listenerX);
      tone({ freq: 330, to: 130, type: 'sine', dur: 0.13, vol: 0.1, attack: 0.002, pan, pri: 1 });
      hiss({ dur: 0.1, vol: 0.05, type: 'bandpass', freq: 1200, to: 500, q: 1, attack: 0.002, pan, pri: 0 });
    },
    voyInk: (detail, listenerX) => { // 먹물이 등대에 철퍽 묻는다
      if (!canPlay('voyInk', 180)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      hiss({ dur: 0.26, vol: 0.13, type: 'lowpass', freq: 1500, to: 260, q: 0.7, attack: 0.002, pan, pri: 2 });
      stone(0.01, 0.09, 0.3, pan, 1);
    },
    voySwallow: (detail, listenerX) => { // 초롱아귀가 사람을 꿀꺽 삼킨다
      if (!canPlay('voySwallow', 200)) return;
      const pan = sidePan(detail, listenerX);
      tone({ freq: 260, to: 72, type: 'sine', dur: 0.24, vol: 0.16, attack: 0.01, pan, pri: 2 });
      bubbles(0.16, 0.4, 4, 0.04, pan, 300, 1);
    },
    voyChomp: (detail, listenerX) => { // 입을 벌린다: 빨간 원이 차는 동안
      if (!canPlay('voyChomp', 300)) return;
      const pan = sidePan(detail, listenerX);
      creak(0, 42, 96, 0.75, 0.055, pan, 2);
      tone({ freq: 78, to: 132, type: 'sawtooth', dur: 0.8, vol: 0.05, attack: 0.5, filter: { freq: 420, to: 1100 }, pan, pri: 2 });
      clack(0.85, 0.15, 0.6, pan, 2);
    },
    voyFreed: (detail, listenerX) => { // 삼켰던 사람들이 떠오른다
      if (!canPlay('voyFreed', 300)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      bubbles(0, 0.8, 9, 0.04, pan, 340, 1);
      [0, 4, 7, 12].forEach((semi, i) => bell(semi, 0.055, 0.1 + i * 0.09, 0.6, 2, pan));
    },
    voyRise: (detail, listenerX) => { // 물 밑에서 떠오른다
      if (!canPlay('voyRise', 170)) return;
      plip(0, 0.05, sidePan(detail, listenerX), vary(480, 0.2), 0);
    },
    voySchool: (detail, listenerX) => { // 날치 떼가 몰려온다
      if (!canPlay('voySchool', 2200)) return;
      hiss({ dur: 0.9, vol: 0.04, type: 'bandpass', freq: 1500, to: 2800, q: 1.4, attack: 0.4, trem: { rate: 15, depth: 0.6 }, pan: sidePan(detail, listenerX), pri: 0 });
    },
    voySiege: detail => { // 등대 둘레에서 한꺼번에 떠오른다: 북 두 번과 거품
      if (!canPlay('voySiege', 1200)) return;
      warDrum(0, 0.26, 3);
      warDrum(0.24, 0.3, 3);
      bubbles(0, Math.max(0.5, Math.min(1.6, Number(detail?.dur) || 0.9)), 10, 0.045, 0, 260, 2);
    },
    voyLure: () => { // 사람을 태우고 돌아오는 배를 보고 물고기가 떠오른다: 곧 크게 터진다
      if (!canPlay('voyLure', 900)) return;
      bubbles(0, 0.5, 6, 0.035, 0, 420, 1);
      hiss({ dur: 0.6, vol: 0.045, type: 'bandpass', freq: 700, to: 2400, q: 1.2, attack: 0.5, pri: 1 });
    },
    // ── 거북 ──
    turtleGrow: detail => { // 거북이 자란다: 징과 북, 망치질 뒤에 나발이 길게 뻗고 화음이 열린다
      if (!canPlay('turtleGrow', 1500)) return;
      const stage = Math.max(1, Math.min(3, Number(detail?.stage) || 1));
      duck(0.75, 3);
      jingSynth(0, 1.05, 1);
      warDrum(0, 0.4, 3);
      [0.16, 0.3, 0.42, 0.52, 0.6, 0.67].forEach((d, i) => { anvil(d, 0.8 + i * 0.07); knock(d + 0.02, 150 + i * 22, 0.08, i % 2 ? 0.3 : -0.3, 3); });
      if (!playSting('evolve', { sfx: true, gain: 0.7 + stage * 0.08, delay: 0.72 })) {
        [-12, -5, 0, 4, 7, 12].forEach((semi, i) => tone({ freq: noteHz(semi), type: i < 2 ? 'sawtooth' : 'triangle', dur: 1.9, vol: 0.045, attack: 0.02, delay: 0.78 + i * 0.012, filter: { freq: 2600, to: 900 }, pri: 3 }));
      }
      nabal(0.78, -12 + stage * 2, 1.7, 0.05, 0, 3);
      warDrum(0.78, 0.42, 3);
      if (stage >= 2) { warDrum(1.14, 0.3, 3); warDrum(1.32, 0.34, 3); }
      if (stage >= 3) roar(0.8, 0.8); // 철갑 거북이 운다
    },
    voyPart: detail => { // 장비를 단다: 망치 세 번에 그 장비의 소리 하나
      if (!canPlay('voyPart', 500)) return;
      duck(0.5, 1.1);
      [0, 0.13, 0.24].forEach((d, i) => { anvil(d, 0.9 + i * 0.1); knock(d + 0.01, 170, 0.09, 0, 3); });
      const voice = { cannon: () => blast(0.42, 0.8, 0), rockets: () => [0, 0.06, 0.12, 0.18].forEach(d => hiss({ dur: 0.3, vol: 0.06, type: 'bandpass', freq: 900, to: 3800, q: 2, attack: 0.05, delay: 0.42 + d, pan: d * 5 - 0.5, pri: 3 })),
        dragon: () => roar(0.7, 0.9), drum: () => { warDrum(0.42, 0.36, 3); warDrum(0.66, 0.4, 3); }, bombs: () => blast(0.5, 0.6, 0), net: () => { slosh(0.36, 0.5, 0.14, 0, 3); creak(0.4, 60, 120, 0.4, 0.05, 0, 2); },
        mirror: () => [12, 19, 24].forEach((semi, i) => bell(semi, 0.08, 0.4 + i * 0.07, 0.9, 3, (i - 1) * 0.4)), lens: () => { [0, 7, 12, 16].forEach((semi, i) => bell(semi, 0.07, 0.4 + i * 0.05, 1.1, 3)); hiss({ dur: 0.8, vol: 0.06, type: 'bandpass', freq: 900, to: 4200, q: 1.4, attack: 0.5, delay: 0.38, pri: 2 }); },
        sails: () => hiss({ dur: 0.6, vol: 0.12, type: 'lowpass', freq: 500, to: 1800, attack: 0.2, delay: 0.38, pri: 3 }) }[detail?.id];
      if (voice) voice();
      else { clack(0.42, 0.13, 0.6, 0, 3); jingSynth(0.42, 1.5, 0.5); }
    },
    // ── 거북에 단 장비 ──
    voyCannon: () => { // 천자총통: 가장 큰 포. 쏜 뒤에 메아리가 바다를 건너온다
      if (!canPlay('voyCannon', 260)) return;
      duck(0.36, 0.6);
      blast(0, 1.05, 0, 3);
      tone({ freq: 70, to: 32, type: 'sine', dur: 0.6, vol: 0.09, attack: 0.05, delay: 0.32, pan: 0.5, pri: 1 });
      hiss({ dur: 0.7, vol: 0.035, type: 'lowpass', freq: 700, to: 140, attack: 0.08, delay: 0.32, pan: 0.5, pri: 1 });
    },
    voyShellHit: (detail, listenerX) => { // 큰 탄이 적을 꿰뚫는다
      if (!canPlay('voyShellHit', 140)) return;
      const pan = sidePan(detail, listenerX);
      const f = vary(240, 0.12);
      tone({ freq: f, to: f * 0.8, type: 'triangle', dur: 0.11, vol: 0.13, attack: 0.001, pan, pri: 1 });
      hiss({ dur: 0.07, vol: 0.1, type: 'bandpass', freq: 2100, to: 700, q: 0.8, attack: 0.001, pan, pri: 0 });
    },
    voyRocket: detail => { // 신기전: 불화살이 저마다 다른 높이로 '피융'
      if (!canPlay('voyRocket', 45)) return;
      const i = Math.max(0, Number(detail?.i) || 0);
      const pan = ((i % 5) - 2) * 0.25;
      hiss({ dur: 0.3, vol: 0.085, type: 'bandpass', freq: 1300 + (i % 4) * 260, to: 4200, q: 2, attack: 0.03, pan, pri: 1 });
      tone({ freq: 700 + (i % 4) * 90, to: 1900, type: 'triangle', dur: 0.2, vol: 0.014, attack: 0.03, pan, pri: 0 });
    },
    voyRocketHit: (detail, listenerX) => {
      if (!canPlay('voyRocketHit', 60)) return;
      const pan = sidePan(detail, listenerX);
      thump(190, 60, 0.12, 0.12, 0, 1);
      hiss({ dur: 0.3, vol: 0.1, type: 'bandpass', freq: 2500, to: 600, q: 0.6, attack: 0.001, pan, pri: 1 });
    },
    voyThorn: (detail, listenerX) => { // 철갑 가시가 붙은 것을 찌른다
      if (!canPlay('voyThorn', 130)) return;
      const pan = sidePan(detail, listenerX);
      tone({ freq: vary(1450, 0.08), to: 1150, type: 'triangle', dur: 0.13, vol: 0.06, attack: 0.001, pan, pri: 1 });
      hiss({ dur: 0.14, vol: 0.12, type: 'bandpass', freq: 3000, to: 1500, q: 1.6, attack: 0.002, trem: { rate: 48, depth: 0.7 }, pan, pri: 1 });
    },
    voyFlame: detail => { // 용머리가 불을 뿜는다(뿜기 시작할 때만)
      if (!detail?.on || !canPlay('voyFlame', 500)) return;
      hiss({ dur: 1.1, vol: 0.12, type: 'lowpass', freq: 500, to: 1500, q: 0.8, attack: 0.12, trem: { rate: 21, depth: 0.4 }, pri: 2 });
      tone({ freq: 84, to: 58, type: 'sawtooth', dur: 0.7, vol: 0.05, attack: 0.06, filter: { freq: 600, to: 260 }, vib: { rate: 9, depth: 7 }, pri: 2 });
    },
    voyDrum: detail => { // 북: 사람을 올릴 때마다 '둥 둥', 많이 올릴수록 크게
      if (!canPlay('voyDrum', 380)) return;
      const k = Math.max(0, Math.min(1, Number(detail?.k) || 0.3));
      warDrum(0.1, 0.2 + 0.12 * k);
      warDrum(0.32, 0.22 + 0.14 * k);
    },
    voyBombs: () => { // 비격진천뢰를 던진다: 통에서 '퐁' 하고 심지가 탄다
      if (!canPlay('voyBombs', 260)) return;
      tone({ freq: 210, to: 90, type: 'sine', dur: 0.14, vol: 0.13, attack: 0.002, pri: 2 });
      hiss({ dur: 0.7, vol: 0.03, type: 'highpass', freq: 3400, attack: 0.05, trem: { rate: 30, depth: 0.7 }, delay: 0.05, pri: 1 });
    },
    voyBombHit: (detail, listenerX) => {
      if (!canPlay('voyBombHit', 80)) return;
      blast(0, 0.45, sidePan(detail, listenerX) * 0.8, 2);
    },
    // ── 단계마다 하나씩(voyageNight.js) ──
    voyWaveWarn: detail => { // 큰 파도가 온다: 먼바다가 낮게 울고 물이 빠진다
      if (!canPlay('voyWaveWarn', 2500)) return;
      const dur = Math.max(0.8, Math.min(2.4, Number(detail?.dur) || 1.7));
      hiss({ dur, vol: 0.13, type: 'bandpass', freq: 190, to: 720, q: 0.8, attack: dur * 0.9, pri: 3 });
      growl(0, 62, 118, dur, 0.06, 700, 0, 3);
      boatHorn(0.06, { dur: 0.9, vol: 0.05, pan: 0, echo: true, pri: 3 });
    },
    voyWaveGo: () => { // 물벽이 내려온다: 콰아아. 다 지나갈 때까지 낮게 깔린다
      if (!canPlay('voyWaveGo', 2500)) return;
      hiss({ dur: 2.6, vol: 0.2, type: 'lowpass', freq: 2600, to: 420, q: 0.5, attack: 0.28, wobble: { rate: 3.1, depth: 260 }, pri: 3 });
      hiss({ dur: 1.5, vol: 0.09, type: 'bandpass', freq: 3400, to: 1300, q: 0.6, attack: 0.2, delay: 0.08, pri: 2 });
      growl(0, 120, 52, 1.9, 0.11, 1500, 0, 3);
    },
    voyPodAim: (detail, listenerX) => { // 청새치 떼의 붉은 길: 물을 가르는 지느러미가 가까워진다
      if (!canPlay('voyPodAim', 260)) return;
      const pan = sidePan(detail, listenerX);
      const dur = Math.max(0.5, Math.min(1.5, Number(detail?.dur) || 1.1));
      hiss({ dur, vol: 0.09, type: 'bandpass', freq: 900, to: 3200, q: 1.5, attack: dur * 0.85, trem: { rate: 19, depth: 0.55 }, pan, pri: 2 });
      [0, 0.16, 0.32].forEach((d, i) => tone({ freq: noteHz(-5 + i * 3), type: 'triangle', dur: 0.14, vol: 0.05, attack: 0.002, delay: d, pan, pri: 2 }));
    },
    voyPodGo: (detail, listenerX) => { // 줄지어 튀어나온다
      if (!canPlay('voyPodGo', 240)) return;
      const pan = sidePan(detail, listenerX);
      hiss({ dur: 0.9, vol: 0.14, type: 'bandpass', freq: 2600, to: 700, q: 0.7, attack: 0.02, pan, panTo: -pan, pri: 2 });
      [0, 0.13, 0.26, 0.39].forEach(d => { slosh(d, 0.24, 0.07, pan * (1 - d * 2), 1); });
    },
    voyUnmask: (detail, listenerX) => { // 사람인 척하던 것이 드러난다. 불빛에 들켰으면 기가 꺾인 소리, 덥석 물 때는 이를 부딪는 소리
      if (!canPlay('voyUnmask', 160)) return;
      const pan = sidePan(detail, listenerX);
      if (detail?.lit) {
        tone({ freq: 760, to: 210, type: 'triangle', dur: 0.3, vol: 0.09, attack: 0.002, vib: { rate: 24, depth: 30 }, pan, pri: 2 });
        hiss({ dur: 0.24, vol: 0.05, type: 'highpass', freq: 4200, to: 2400, attack: 0.004, trem: { rate: 40, depth: 0.6 }, pan, pri: 1 });
        return;
      }
      tone({ freq: 150, to: 420, type: 'sawtooth', dur: 0.34, vol: 0.07, attack: 0.03, filter: { freq: 700, to: 2200 }, pan, pri: 3 });
      slosh(0, 0.4, 0.13, pan, 2);
      clack(0.5, 0.15, 0.85, pan, 3);
    },
    // ── 길 ──
    voyLeg: detail => {
      if (!canPlay('voyLeg', 1500)) return;
      duck(0.4, 1.6);
      const sea = seas[detail?.id];
      if (sea) sea();
      else warDrum(0, 0.3, 3);
    },
    voyFront: detail => { // 떼가 몰려오는 쪽이 바뀐다: 그쪽에서 물결이 차오르고 북이 두 번
      if (!canPlay('voyFront', 900)) return;
      const pan = Math.max(-0.8, Math.min(0.8, Math.cos(Number(detail?.a) || 0) * 0.8));
      hiss({ dur: 1.3, vol: 0.075, type: 'bandpass', freq: 260, to: 900, q: 0.9, attack: 0.9, pan, pri: 1 });
      [0.1, 0.42].forEach((d, i) => tone({ freq: 128, to: 66, type: 'triangle', dur: 0.3, vol: 0.08 + i * 0.03, attack: 0.003, delay: d, pan, pri: 1 }));
    },
    voyFork: () => { // 갈림길 표지가 보인다: 왼쪽에서 한 번, 오른쪽에서 한 번
      if (!canPlay('voyFork', 1500)) return;
      bell(2, 0.07, 0, 0.9, 3, -0.6);
      bell(7, 0.07, 0.32, 1, 3, 0.6);
    },
    voyTurn: detail => { // 바다를 골랐다: 돛이 '펄럭' 부풀고 음이 그쪽에서 열린다
      if (!canPlay('voyTurn', 800)) return;
      const pan = detail?.side ? 0.45 : -0.45;
      hiss({ dur: 0.35, vol: 0.12, type: 'lowpass', freq: 420, to: 1700, attack: 0.12, pan, pri: 2 });
      [0, 7, 12].forEach((semi, i) => bell(semi, 0.05, 0.08 + i * 0.07, 0.6, 2, pan));
    },
    voyWhirl: () => { // 소용돌이가 떠내려온다: 물이 돈다
      if (!canPlay('voyWhirl', 900)) return;
      hiss({ dur: 1.3, vol: 0.14, type: 'bandpass', freq: 380, to: 1300, q: 1.1, attack: 0.3, spin: { rate: 1.5, depth: 0.8 }, pri: 3 });
      tone({ freq: 60, to: 104, type: 'sine', dur: 1.1, vol: 0.12, attack: 0.5, pri: 2 });
    },
    voyCrumble: (detail, listenerX) => { // 바위가 깨진다
      if (!canPlay('voyCrumble', 120)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      thump(130, 48, 0.24, 0.34, 0, 2);
      hiss({ dur: 0.24, vol: 0.13, type: 'bandpass', freq: 2900, to: 900, q: 0.8, attack: 0.001, pan, pri: 2 });
      [0.06, 0.11, 0.17].forEach((d, i) => tone({ freq: vary(900 - i * 170, 0.1), to: 500 - i * 80, type: 'triangle', dur: 0.05, vol: 0.05, attack: 0.001, delay: d, pan, pri: 1 }));
    },
    voySurge: () => { // 큰 물결이 몰려온다
      if (!canPlay('voySurge', 1200)) return;
      hiss({ dur: 2, vol: 0.17, type: 'lowpass', freq: 180, to: 900, q: 0.8, attack: 1.4, pri: 3 });
      thump(54, 28, 0.3, 1.2, 0.9, 2);
    },
    // ── 바다의 보스 ──
    voyDive: detail => { // 물속으로 들어가거나 솟는다
      if (!canPlay('voyDive', 400)) return;
      if (detail?.up) { thump(74, 28, 0.42, 0.7, 0, 3); slosh(0, 1.1, 0.22, 0, 3); return; }
      slosh(0, 0.9, 0.15, 0, 2);
      bubbles(0.3, 1.1, 9, 0.045, 0, 240, 2);
    },
    voyFire: (detail, listenerX) => { // 무쇠집게가 등에 진 난파선에서 술통을 던진다
      if (!canPlay(detail?.big ? 'voyFireBig' : 'voyFire', detail?.big ? 130 : 110)) return;
      const pan = sidePan(detail, listenerX);
      const k = detail?.big ? 1 : 0.6;
      if (detail?.mortar) { tone({ freq: 230, to: 84, type: 'triangle', dur: 0.22, vol: 0.2, attack: 0.002, pan, pri: 2 }); hiss({ dur: 0.7, vol: 0.03, type: 'bandpass', freq: 2400, to: 900, q: 2.4, attack: 0.05, delay: 0.1, pan, pri: 1 }); return; }
      growl(0, 170, 62, 0.26, 0.15 * k, 1200, pan, 1);
      hiss({ dur: 0.26, vol: 0.14 * k, type: 'bandpass', freq: 1000, to: 360, q: 0.6, attack: 0.001, pan, pri: 1 });
    },
    voyGripAim: detail => { // 집게를 벌려 등딱지로 다가온다: 쇠가 삐걱이며 차오른다. 닫히기 전에 때려야 한다
      if (!canPlay('voyGripAim', 600)) return;
      const dur = Math.max(0.8, Math.min(2.4, Number(detail?.dur) || 1.7));
      clack(0, 0.16, 0.55, 0, 3);
      clack(0.16, 0.14, 0.5, 0, 3);
      creak(0.2, 38, 104, dur * 0.8, 0.075, 0, 3);
      growl(0.1, 60, 170, dur * 0.95, 0.09, 700, 0, 2);
    },
    voyWrapAim: detail => { // 다리들이 솟아 등대를 감으러 온다
      if (!canPlay('voyWrapAim', 600)) return;
      const dur = Math.max(0.8, Math.min(2, Number(detail?.dur) || 1.2));
      slosh(0, 0.9, 0.2, 0, 3);
      bubbles(0.1, dur, 9, 0.05, 0, 220, 2);
      tone({ freq: 170, to: 68, type: 'sawtooth', dur, vol: 0.08, attack: 0.2, filter: { freq: 900, to: 320 }, vib: { rate: 6, depth: 14 }, pri: 3 });
    },
    voyLungeAim: detail => { // 이무기가 고개를 젖히고 숨을 들이쉰다: 이 소리가 끝나면 내리꽂힌다
      if (!canPlay('voyLungeAim', 600)) return;
      const dur = Math.max(0.8, Math.min(2.4, Number(detail?.dur) || 1.9));
      roar(0, 0.5);
      hiss({ dur, vol: 0.12, type: 'bandpass', freq: 260, to: 2200, q: 1, attack: dur * 0.9, pri: 3 });
      tone({ freq: 62, to: 172, type: 'sawtooth', dur, vol: 0.07, attack: dur * 0.75, filter: { freq: 380, to: 1500 }, pri: 3 });
    },
    voyLunge: () => { // 등대로 내리꽂힌다
      if (!canPlay('voyLunge', 300)) return;
      roar(0, 0.95);
      hiss({ dur: 0.42, vol: 0.2, type: 'bandpass', freq: 2600, to: 500, q: 0.7, attack: 0.02, pri: 3 });
    },
    voyBossBite: () => { // 보스가 등대를 문다: 이 판에서 가장 나쁜 소리. 돌이 우그러지고 등실의 유리가 떤다
      if (!canPlay('voyBossBite', 320)) return;
      duck(0.5, 0.8);
      stone(0, 0.32, 1, 0, 3);
      thump(82, 26, 0.5, 0.7, 0, 3);
      timber(0.02, 0.09, 5, 0, 2);
      for (let i = 0; i < 4; i++) tone({ freq: vary(2300 + i * 420, 0.04), type: 'sine', dur: 0.4, vol: 0.022, attack: 0.001, delay: 0.05 + i * 0.045, vib: { rate: 24, depth: 30 }, pan: (i - 1.5) * 0.3, pri: 2 });
    },
    voyBossPart: detail => { // 때릴 데가 금빛으로 빛난다: 떨림이 이어지는 동안 때리면 등대를 놓는다
      if (!canPlay('voyBossPart', 260)) return;
      const dur = Math.max(0.8, Math.min(2.4, Number(detail?.dur) || 1.6));
      gold(0, 0.095, 0, 3);
      bell(19, 0.06, 0.16, 0.9, 3);
      tone({ freq: noteHz(7), type: 'triangle', dur, vol: 0.026, attack: 0.1, hold: dur * 0.5, delay: 0.12, vib: { rate: 9, depth: 11 }, pri: 2 });
    },
    voyBossCut: () => { // 등대를 붙들던 것을 끊어 냈다: 껍데기가 울리는 가장 무거운 충돌
      if (!canPlay('voyBossCut', 240)) return;
      duck(0.55, 0.9);
      thump(100, 24, 0.55, 0.75, 0, 3);
      blast(0, 0.5, 0, 3);
      clack(0, 0.2, 0.5, 0, 3);
      timber(0, 0.19, 5, 0, 3);
      jingSynth(0.03, 1.15, 0.7);
      bell(12, 0.07, 0.05, 0.8, 3);
      bell(19, 0.05, 0.1, 0.8, 3);
    },
    voyBossDown: detail => { // 보스를 끝냈다
      if (!canPlay('voyBossDown', 2000)) return;
      duck(0.9, 3.4);
      blast(0, 1.6, 0, 3);
      thump(58, 20, 0.6, 1.7, 0.02, 3);
      timber(0.02, 0.17, 10, 0);
      if (!playSting('shell', { sfx: true, gain: detail?.last ? 1 : 0.85, delay: 0.04 })) [0, 4, 7, 12, 16, 19, 24].forEach((semi, i) => bell(semi, 0.08, 0.1 + i * 0.06, 1.6, 3, (i - 3) * 0.15));
      slosh(0.2, 1.8, 0.2, 0, 3);
      drum(0.3, 0.55, 3);
    },
    voyLost: () => { // 내 배가 부서진다: 뱃머리에서 고물까지 세 번 터지고(그림 render/voyageLost.js와 같은 때), 삐걱이며 잠긴다. 그 위로 fallen의 가락이 내려온다
      if (!canPlay('voyLost', 2000)) return;
      duck(0.75, 2.8);
      [0, 0.13, 0.26].forEach((d, i) => blast(d, i ? 0.7 : 1.2, (i - 1) * 0.3, 3));
      timber(0.03, 0.22, 12, 0, 3);
      creak(0.45, 46, 22, 1.2, 0.055, 0, 2);
      slosh(0.3, 1.5, 0.15, 0, 2);
      bubbles(0.8, 1.2, 9, 0.04, 0, 240, 2);
    },
  };
}
