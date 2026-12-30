// v0.35 항해의 소리: 내 배와 해적선이 부딪고 쏘고 가라앉는 소리를 audio.js의 합성 재료(tone · hiss · thump …)로 만든다.
// 듣는 차례가 곧 놀이의 차례다: 금이 간다(맑은 종 둘) → 내닫는다(차오르는 바람) → 부순다(나무가 쪼개지는 '콰작'과 낮은 쿵) → 일제 포격(쿠구구궁).
// 이어 부술수록 부서지는 소리 위의 음이 5음 음계를 한 칸씩 오른다. 내 포는 묵직하고 짧게, 해적의 포는 마르고 멀게 들리게 갈랐다.
// kit은 audio.js createAudio가 넘기는 재료 묶음이다. 이 파일은 audio.js를 읽지 않는다(서로 읽으면 묶음이 꼬인다).

// 사건 → 소리 이름. 여기 없는 사건(voyFlame { on: false } 등 그림만 있는 것)은 소리가 없다
export const VOYAGE_CUES = Object.freeze({
  voyBoard: 'voyBoard', voyGrow: 'voyGrow', voyBoom: 'voyBoom', voyCrack: 'voyCrack', voyLunge: 'voyLunge', voySmash: 'voySmash',
  voyBump: 'voyBump', voyCrush: 'voyCrush', voyGuns: 'voyGuns', voyShell: 'voyShell', voySplash: 'voySplash', voyRock: 'voyRock',
  voySunk: 'voySunk', voyAim: 'voyAim', voyFire: 'voyFire', voyDash: 'voyDash', voyGhost: 'voyGhost', voyLeg: 'voyLeg',
  voyFork: 'voyFork', voyTurn: 'voyTurn', voyDive: 'voyDive', voySurge: 'voySurge', voyBossPart: 'voyBossPart', voyBossRam: 'voyBossRam',
  voyBossBreak: 'voyBossBreak', voyBossSmash: 'voyBossSmash', voyPart: 'voyPart', voyCannon: 'voyCannon', voyRocket: 'voyRocket',
  voyRocketHit: 'voyRocketHit', voyThorn: 'voyThorn', voyFlame: 'voyFlame', voyHook: 'voyHook', voyHooked: 'voyHooked', voyDrum: 'voyDrum',
  voyBombs: 'voyBombs', voyBombHit: 'voyBombHit', voyBlock: 'voyBlock', voyShotDown: 'voyShotDown', elGust: 'voyGust', voyWhirlIn: 'voyWhirlIn', voySpat: 'voySpat',
});

// 이어 부수기의 음: 도 레 미 솔 라 …(반음). 끝까지 오르면 맨 위에 머문다
const VA_CHAIN = Object.freeze([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]);
export const voyageChainSemi = chain => VA_CHAIN[Math.max(0, Math.min(VA_CHAIN.length - 1, Math.round(Number(chain) || 1) - 1))];

// HUD → 음악의 긴장도(0~4). 갈림길과 숨 돌릴 때는 고요, 바다가 깊어질수록 한 단계씩, 해적 기함이 있거나 하트가 얼마 안 남으면 3
export function voyageMood(hud) {
  const { voyage } = hud;
  if (voyage.phase === 'fork' || voyage.phase === 'calm') return hud.t < 6 ? 1 : 0;
  if (hud.midboss && hud.midboss.hp > 0) return 4;
  const act = hud.act && Number.isFinite(hud.act.n) ? hud.act.n : 1;
  if ((hud.elites && hud.elites.length) || (Number.isFinite(hud.hearts) && hud.hearts <= 2)) return 3;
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
  // 포 한 문: 배 안에서 듣는 포라 낮은 '퉁'이 앞서고 연기 '푸'가 짧게 따른다
  const gun = (delay, vol, pitch, pan, pri, full = true) => {
    tone({ freq: vary(150 * pitch, 0.05), to: 50 * pitch, type: 'sine', dur: 0.3, vol, attack: 0.002, delay, pan, pri });
    if (full) growl(delay, 230 * pitch, 66 * pitch, 0.3, vol * 0.6, 1700 * pitch, pan, pri);
    hiss({ dur: 0.28, vol: vol * 0.95, type: 'bandpass', freq: 1900 * pitch, to: 420, q: 0.5, attack: 0.001, delay, pan, pri });
  };
  // 화약이 터진다. k가 클수록 크고 낮다
  const blast = (delay, k, pan, pri = 3) => {
    tone({ freq: 118 - 22 * k, to: 27, type: 'sine', dur: 0.34 + 0.3 * k, vol: 0.26 + 0.18 * k, attack: 0.002, delay, pan: pan * 0.5, pri });
    growl(delay, 200 - 30 * k, 48, 0.55 + 0.35 * k, 0.1 + 0.07 * k, 2300, pan, pri);
    hiss({ dur: 0.75 + 0.7 * k, vol: 0.17 + 0.12 * k, type: 'lowpass', freq: 3800, to: 220, q: 0.6, attack: 0.001, delay, pan, pri });
    hiss({ dur: 0.09, vol: 0.12 + 0.07 * k, type: 'bandpass', freq: 3200, to: 1000, q: 0.5, attack: 0.001, delay, pan, pri: Math.max(1, pri - 1) });
  };
  // 금빛: 맑은 종 둘(솔 → 레)이 짧게 오른다. '이제 들이받을 수 있다'는 신호는 어디서나 이 소리다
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
  // 흐느끼는 바람(유령선 · 난파선 무덤)
  const wail = (delay, semi, dur, vol, pan = 0, pri = 2) =>
    tone({ freq: noteHz(semi), bend: [[dur * 0.35, noteHz(semi + 1.5)], [dur, noteHz(semi - 3)]], type: 'sine', dur, vol, attack: dur * 0.4, delay, vib: { rate: 4.4, depth: noteHz(semi) * 0.022 }, pan, pri });

  // 새 바다에 들어선다: 북 두 번 뒤에 그 바다의 소리가 온다
  const seas = {
    fleet: () => { nabal(0.05, -17, 1.15, 0.05); warDrum(0.5, 0.26); warDrum(0.78, 0.3); },
    armada: () => { nabal(0.05, -17, 0.8, 0.055, -0.3); nabal(0.6, -12, 1.3, 0.055, 0.3); [0, 0.25, 0.5, 0.62, 0.75, 1].forEach((d, i) => warDrum(d, 0.2 + i * 0.025, 3)); },
    reef: () => { slosh(0, 1.1, 0.16, -0.45); slosh(0.35, 1.2, 0.17, 0.45); [0.2, 0.55, 0.8].forEach((d, i) => knock(d, 120 - i * 14, 0.1, i % 2 ? 0.4 : -0.4)); },
    graves: () => { creak(0, 46, 24, 1.1, 0.08, -0.35, 3); wail(0.15, 2, 1.7, 0.05, 0.3, 3); creak(0.7, 30, 52, 0.9, 0.06, 0.4); },
    fog: () => { boatHorn(0, { dur: 1.7, vol: 0.05, pan: 0.5, echo: true, pri: 3 }); hiss({ dur: 2, vol: 0.04, type: 'bandpass', freq: 420, to: 700, q: 1.4, attack: 1, pri: 2 }); },
    glow: () => { [-5, 2, 7, 11, 14, 19].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 1.3, vol: 0.045, attack: 0.3, delay: i * 0.13, vib: { rate: 5, depth: 8 }, pan: (i % 2 ? 1 : -1) * 0.4, pri: 3 })); bubbles(0.2, 1.2, 6, 0.03, 0, 320); },
    whirl: () => { hiss({ dur: 2, vol: 0.15, type: 'bandpass', freq: 300, to: 900, q: 1.1, attack: 0.7, wobble: { rate: 1.6, depth: 180 }, spin: { rate: 0.9, depth: 0.75 }, pri: 3 }); tone({ freq: 46, to: 74, type: 'sine', dur: 1.8, vol: 0.14, attack: 1, pri: 3 }); },
    storm: () => { thunderclap(0.05, 1.1, 0.3, 3); hiss({ dur: 2.2, vol: 0.12, type: 'bandpass', freq: 380, to: 1100, q: 0.8, attack: 0.9, wobble: { rate: 0.8, depth: 220 }, pan: -0.6, panTo: 0.6, pri: 3 }); warDrum(0.9, 0.28); },
  };

  return {
    // ── 부수기 ──
    voyCrack: (detail, listenerX) => { // 금이 갔다: 나무가 '쩍' 갈라지고 금빛 종
      if (!canPlay('voyCrack', 90)) return;
      const pan = sidePan(detail, listenerX);
      hiss({ dur: 0.055, vol: 0.12, type: 'bandpass', freq: 1900, to: 900, q: 1.6, attack: 0.001, pan, pri: 2 });
      knock(0.004, 260, 0.09, pan);
      gold(0.03, 0.08, pan);
    },
    voyLunge: (detail, listenerX) => { // 내닫는다: 물을 가르며 차오르는 짧은 바람과 '이얏' 대신 돛대가 우는 소리
      if (!canPlay('voyLunge', 120)) return;
      const pan = sidePan({ x: detail?.tx }, listenerX) * 0.6;
      hiss({ dur: 0.24, vol: 0.13, type: 'bandpass', freq: 460, to: 3400, q: 0.9, attack: 0.18, panTo: pan, pri: 2 });
      tone({ freq: 74, to: 168, type: 'sawtooth', dur: 0.22, vol: 0.05, attack: 0.16, filter: { freq: 420, to: 1500 }, pri: 2 });
    },
    voySmash: (detail, listenerX) => { // 들이받아 부순다: 이 판에서 가장 자주, 가장 시원하게 들려야 하는 소리
      const pan = sidePan({ x: detail?.sx }, listenerX) * 0.5;
      if (detail?.soft) { // 뗏목과 작은 배를 그대로 밟고 지나간다
        if (!canPlay('voySmashSoft', 60)) return;
        thump(150, 52, 0.22, 0.16, 0, 2);
        timber(0, 0.1, 3, pan, 1);
        return;
      }
      if (!canPlay('voySmash', 70)) return;
      const chain = Math.max(1, Number(detail?.chain) || 1);
      const big = Boolean(detail?.big);
      const k = Math.min(1, (chain - 1) / 9);
      duck(big ? 0.62 : 0.4 + 0.12 * k, big ? 1 : 0.42);
      thump(big ? 92 : 118, big ? 25 : 34, big ? 0.52 : 0.38 + 0.06 * k, big ? 0.95 : 0.6, 0, 3);
      timber(0, big ? 0.2 : 0.17, big ? 9 : 5, pan);
      slosh(0.05, big ? 0.9 : 0.5, big ? 0.17 : 0.1, pan, 2);
      const semi = voyageChainSemi(chain);
      bell(semi, 0.09, 0.03, 0.55, 3, pan);
      if (chain >= 3) bell(semi + 7, 0.05, 0.06, 0.5, 2, pan);
      if (chain >= 6) tone({ freq: noteHz(semi + 12), type: 'sawtooth', dur: 0.4, vol: 0.02, attack: 0.01, delay: 0.05, filter: { freq: 3200, to: 1100 }, pan, pri: 2 });
      if (big) { jingSynth(0.02, 0.9, 0.75); [0, 0.1, 0.19].forEach(d => warDrum(0.16 + d, 0.22)); }
    },
    voyGuns: detail => { // 함포: 평소에는 한 번에 '퉁', 들이받은 뒤에는 차례로 '쿠구구궁'
      const ports = Math.max(1, Math.min(7, Number(detail?.ports) || 1));
      if (detail?.all) {
        if (!canPlay('voyVolley', 180)) return;
        for (let i = 0; i < ports + 1; i++) gun(0.02 + i * 0.042, 0.23 - i * 0.012, 0.95 - i * 0.03, (i % 2 ? 1 : -1) * 0.35, 2, i === 0 || i === ports);
        thump(66, 27, 0.26, 0.5, 0.03, 2);
        return;
      }
      if (!canPlay('voyGuns', 120)) return;
      gun(0, 0.12 + ports * 0.012, 1.08, 0, 1);
      if (ports >= 3) gun(0.035, 0.1, 0.98, 0.2, 0);
    },
    voyShell: (detail, listenerX) => { // 탄이 배에 박힌다
      if (!canPlay('voyShell', 140)) return;
      const pan = sidePan(detail, listenerX);
      const f = vary(detail?.big ? 240 : 330, 0.12);
      tone({ freq: f, to: f * 0.8, type: 'triangle', dur: 0.11, vol: detail?.big ? 0.13 : 0.08, attack: 0.001, pan, pri: 1 });
      hiss({ dur: 0.07, vol: detail?.big ? 0.1 : 0.06, type: 'bandpass', freq: 2100, to: 700, q: 0.8, attack: 0.001, pan, pri: 0 });
    },
    voySplash: (detail, listenerX) => { // 빗나간 탄이 물기둥을 올린다
      if (!canPlay('voySplash', 260)) return;
      hiss({ dur: 0.24, vol: 0.045, type: 'bandpass', freq: 1500, to: 420, q: 0.6, attack: 0.012, pan: sidePan(detail, listenerX), pri: 0 });
    },
    voySunk: (detail, listenerX) => { // 부수지 못한 배가 가라앉는다: 길게 삐걱이며 거품으로
      if (!canPlay('voySunk', 260)) return;
      const pan = sidePan(detail, listenerX);
      creak(0, 52, 28, 0.6, 0.05, pan, 1);
      bubbles(0.15, 0.7, 6, 0.035, pan, 260, 1);
    },
    voyBoom: (detail, listenerX) => { // 화약배가 터진다
      if (!canPlay('voyBoom', 130)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      duck(0.42, 0.8);
      blast(0, 1, pan);
      slosh(0.12, 0.8, 0.12, pan, 2);
      timber(0.05, 0.08, 4, pan, 1);
    },
    voyRock: (detail, listenerX) => { // 바위가 깨진다
      if (!canPlay('voyRock', 120)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      thump(130, 48, 0.24, 0.34, 0, 2);
      hiss({ dur: 0.24, vol: 0.13, type: 'bandpass', freq: 2900, to: 900, q: 0.8, attack: 0.001, pan, pri: 2 });
      [0.06, 0.11, 0.17].forEach((d, i) => tone({ freq: vary(900 - i * 170, 0.1), to: 500 - i * 80, type: 'triangle', dur: 0.05, vol: 0.05, attack: 0.001, delay: d, pan, pri: 1 }));
    },
    voyBump: (detail, listenerX) => { // 금 가지 않은 배나 바위에 부딪혔다: 둔하고 답답한 '퍽'. 맑은 음이 없다
      if (!canPlay('voyBump', 220)) return;
      const pan = sidePan(detail, listenerX) * 0.4;
      const k = detail?.safe ? 0.5 : 1;
      thump(96, 44, 0.32 * k, 0.24, 0, 2);
      growl(0, 150, 62, 0.4, 0.17 * k, 1000, pan, 2);
      hiss({ dur: 0.24, vol: 0.16 * k, type: 'bandpass', freq: 640, to: 300, q: 0.7, attack: 0.001, pan, pri: 2 });
      creak(0.05, 64, 38, 0.32, 0.11 * k, pan, 1);
    },
    voyCrush: (detail, listenerX) => { // 작은 것이 뱃머리에 튕겨 나간다: 많이 겹치므로 아주 짧고 작게
      if (!canPlay('voyCrush', 65)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      plip(0, 0.06, pan, vary(620, 0.25), 0);
      hiss({ dur: 0.045, vol: 0.05, type: 'bandpass', freq: 1300, to: 700, q: 1, attack: 0.001, pan, pri: 0 });
    },
    // ── 사람과 배 ──
    voyBoard: detail => { // 사람이 갑판에 오른다: 널빤지 '톡'과 반가운 두 음. 탄 사람이 늘수록 살짝 높다
      if (!canPlay('voyBoard', 75)) return;
      const n = Math.max(0, Number(detail?.n) || 0);
      const semi = [0, 2, 4, 7, 9][n % 5];
      knock(0, 260, 0.06, 0, 1);
      tone({ freq: noteHz(semi + (detail?.kid ? 12 : 5)), to: noteHz(semi + (detail?.kid ? 14 : 7)), type: 'triangle', dur: 0.24, vol: 0.075, attack: 0.008, delay: 0.02, pri: 1 });
    },
    voyGrow: detail => { // 배가 커진다: 징과 북, 망치질 뒤에 나발이 길게 뻗고 화음이 열린다
      if (!canPlay('voyGrow', 1500)) return;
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
      if (stage >= 3) roar(0.8, 0.8); // 거북선의 용머리가 운다
    },
    voyPart: detail => { // 장비를 단다: 망치 세 번에 그 장비의 소리 하나
      if (!canPlay('voyPart', 500)) return;
      duck(0.5, 1.1);
      [0, 0.13, 0.24].forEach((d, i) => { anvil(d, 0.9 + i * 0.1); knock(d + 0.01, 170, 0.09, 0, 3); });
      const voice = { cannon: () => blast(0.42, 0.8, 0), rockets: () => [0, 0.06, 0.12, 0.18].forEach(d => hiss({ dur: 0.3, vol: 0.06, type: 'bandpass', freq: 900, to: 3800, q: 2, attack: 0.05, delay: 0.42 + d, pan: d * 5 - 0.5, pri: 3 })),
        dragon: () => roar(0.7, 0.9), drum: () => { warDrum(0.42, 0.36, 3); warDrum(0.66, 0.4, 3); }, bombs: () => blast(0.5, 0.6, 0),
        sails: () => hiss({ dur: 0.6, vol: 0.12, type: 'lowpass', freq: 500, to: 1800, attack: 0.2, delay: 0.38, pri: 3 }) }[detail?.id];
      if (voice) voice();
      else { clack(0.42, 0.13, 0.6, 0, 3); jingSynth(0.42, 1.5, 0.5); }
    },
    // ── 배에 단 장비 ──
    voyCannon: () => { // 천자총통: 가장 큰 포. 쏜 뒤에 메아리가 바다를 건너온다
      if (!canPlay('voyCannon', 260)) return;
      duck(0.36, 0.6);
      blast(0, 1.05, 0, 3);
      tone({ freq: 70, to: 32, type: 'sine', dur: 0.6, vol: 0.09, attack: 0.05, delay: 0.32, pan: 0.5, pri: 1 });
      hiss({ dur: 0.7, vol: 0.035, type: 'lowpass', freq: 700, to: 140, attack: 0.08, delay: 0.32, pan: 0.5, pri: 1 });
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
    voyThorn: (detail, listenerX) => { // 철갑 가시가 뱃전을 긁는다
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
    voyHook: detail => { // 작살을 쏜다: 사슬이 풀려 나간다
      if (!canPlay('voyHook', 200)) return;
      gun(0, 0.13, 1.25, 0, 2);
      for (let i = 0; i < 6; i++) tone({ freq: vary(2100, 0.1), type: 'square', dur: 0.022, vol: 0.035, attack: 0.001, delay: 0.03 + i * 0.032, filter: { type: 'bandpass', freq: 2600, q: 3 }, pri: 1 });
    },
    voyHooked: (detail, listenerX) => { // 박혔다: 쇠가 나무에 꽂히고 줄이 팽팽해진다
      if (!canPlay('voyHooked', 160)) return;
      const pan = sidePan(detail, listenerX);
      knock(0, 270, 0.17, pan);
      tone({ freq: 1320, to: 1180, type: 'triangle', dur: 0.16, vol: 0.065, attack: 0.001, pan, pri: 2 });
      creak(0.05, 40, 96, 0.4, 0.05, pan, 2);
    },
    voyDrum: detail => { // 전투북: 부술 때마다 '둥 둥', 달아오를수록 크게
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
    voyBlock: (detail, listenerX) => { // 방패판이 탄을 튕긴다
      if (!canPlay('voyBlock', 90)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      clack(0, 0.17, 0.8, pan, 2);
      tone({ freq: 980, to: 860, type: 'triangle', dur: 0.14, vol: 0.07, attack: 0.001, pan, pri: 1 });
    },
    voyGust: (detail, listenerX) => { // 바람을 머금은 배가 부서졌다: 돌풍이 한 번 휙 휘몰아친다
      if (!canPlay('voyGust', 180)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      hiss({ dur: 0.46, vol: 0.13, type: 'bandpass', freq: 340, to: 1900, q: 1.1, attack: 0.05, pan, pri: 1 });
      hiss({ dur: 0.5, vol: 0.06, type: 'bandpass', freq: 1500, to: 420, q: 0.9, attack: 0.16, delay: 0.1, pan: -pan, pri: 0 });
    },
    voyShotDown: (detail, listenerX) => { // 피오의 탄환이 포탄을 맞혔다: 쇳조각이 튀는 짧은 '팅'. 자주 나므로 작게
      if (!canPlay('voyShotDown', 110)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      tone({ freq: vary(1480), to: 990, type: 'triangle', dur: 0.07, vol: 0.045, attack: 0.001, pan, pri: 1 });
      hiss({ dur: 0.09, vol: 0.05, type: 'highpass', freq: 2600, to: 1500, attack: 0.001, pan, pri: 1 });
    },
    // ── 해적 ──
    voyAim: (detail, listenerX) => { // 심지에 불이 붙었다(붉은 예고): 길이가 곧 남은 시간
      if (!canPlay('voyAim', 170)) return;
      const pan = sidePan(detail, listenerX);
      const dur = Math.max(0.25, Math.min(1.4, Number(detail?.dur) || 0.6));
      if (detail?.kind === 'shark') { hiss({ dur, vol: 0.06, type: 'bandpass', freq: 380, to: 1300, q: 1.2, attack: dur * 0.85, pan, pri: 1 }); return; }
      hiss({ dur, vol: 0.036, type: 'highpass', freq: 3000, to: 5200, attack: dur * 0.85, trem: { rate: 34, depth: 0.75 }, pan, pri: 1 });
    },
    voyFire: (detail, listenerX) => { // 해적의 포: 내 포보다 마르고 멀다. 구포(mortar)는 통에서 '퐁' 솟는다
      if (!canPlay(detail?.big ? 'voyFireBig' : 'voyFire', detail?.big ? 130 : 110)) return;
      const pan = sidePan(detail, listenerX);
      const k = detail?.big ? 1 : 0.6;
      if (detail?.mortar) { tone({ freq: 230, to: 84, type: 'triangle', dur: 0.22, vol: 0.2, attack: 0.002, pan, pri: 2 }); hiss({ dur: 0.7, vol: 0.03, type: 'bandpass', freq: 2400, to: 900, q: 2.4, attack: 0.05, delay: 0.1, pan, pri: 1 }); return; }
      growl(0, 170, 62, 0.26, 0.15 * k, 1200, pan, 1);
      hiss({ dur: 0.26, vol: 0.14 * k, type: 'bandpass', freq: 1000, to: 360, q: 0.6, attack: 0.001, pan, pri: 1 });
    },
    voyDash: (detail, listenerX) => {
      if (!canPlay('voyDash', 160)) return;
      const pan = sidePan(detail, listenerX);
      hiss({ dur: 0.42, vol: 0.17, type: 'bandpass', freq: 1700, to: 500, q: 0.7, attack: 0.02, pan, panTo: -pan * 0.6, pri: 2 });
      thump(120, 56, 0.12, 0.18, 0, 1);
    },
    voyGhost: (detail, listenerX) => {
      if (!canPlay('voyGhost', 1300)) return;
      const pan = sidePan(detail, listenerX);
      wail(0, 5, 1.2, 0.034, pan, 1);
      creak(0.3, 30, 44, 0.7, 0.035, pan, 1);
    },
    voyFlag: () => { // 해적 기함: 저쪽의 나발과 큰북. 내 나발보다 낮고 비틀린다
      if (!canPlay('voyFlag', 2000)) return;
      duck(0.45, 2);
      nabal(0, -24, 1.3, 0.07, 0.25);
      nabal(0.06, -23, 1.2, 0.035, -0.25);
      [0, 0.42, 0.84, 1.05].forEach((d, i) => warDrum(d, 0.3 + i * 0.03, 3));
    },
    // ── 길 ──
    voyLeg: detail => {
      if (!canPlay('voyLeg', 1500)) return;
      duck(0.4, 1.6);
      const sea = seas[detail?.id];
      if (sea) sea();
      else warDrum(0, 0.3, 3);
    },
    voyFork: () => { // 갈림길 표지가 보인다: 왼쪽에서 한 번, 오른쪽에서 한 번
      if (!canPlay('voyFork', 1500)) return;
      bell(2, 0.07, 0, 0.9, 3, -0.6);
      bell(7, 0.07, 0.32, 1, 3, 0.6);
    },
    voyTurn: detail => { // 물길을 골랐다: 돛이 '펄럭' 부풀고 음이 그쪽에서 열린다
      if (!canPlay('voyTurn', 800)) return;
      const pan = detail?.side ? 0.45 : -0.45;
      hiss({ dur: 0.35, vol: 0.12, type: 'lowpass', freq: 420, to: 1700, attack: 0.12, pan, pri: 2 });
      [0, 7, 12].forEach((semi, i) => bell(semi, 0.05, 0.08 + i * 0.07, 0.6, 2, pan));
    },
    voySurge: () => { // 큰 물결이 몰려온다
      if (!canPlay('voySurge', 1200)) return;
      hiss({ dur: 2, vol: 0.17, type: 'lowpass', freq: 180, to: 900, q: 0.8, attack: 1.4, pri: 3 });
      thump(54, 28, 0.3, 1.2, 0.9, 2);
    },
    voyWhirlIn: () => { // 소용돌이에 붙들렸다: 물이 둘레를 돈다
      if (!canPlay('voyWhirlIn', 900)) return;
      hiss({ dur: 1.3, vol: 0.14, type: 'bandpass', freq: 380, to: 1300, q: 1.1, attack: 0.3, spin: { rate: 1.5, depth: 0.8 }, pri: 3 });
      tone({ freq: 60, to: 104, type: 'sine', dur: 1.1, vol: 0.12, attack: 0.5, pri: 2 });
    },
    voySpat: detail => { // 소용돌이가 뱉어 낸다
      if (!canPlay(detail?.foe ? 'voySpatFoe' : 'voySpat', 300)) return;
      slosh(0, detail?.foe ? 0.4 : 0.7, detail?.foe ? 0.07 : 0.17, 0, 2);
      if (!detail?.foe) tone({ freq: 120, to: 420, type: 'triangle', dur: 0.3, vol: 0.06, attack: 0.05, pri: 2 });
    },
    // ── 바다의 보스 ──
    voyDive: detail => { // 물속으로 들어가거나 솟는다
      if (!canPlay('voyDive', 400)) return;
      if (detail?.up) { thump(74, 28, 0.42, 0.7, 0, 3); slosh(0, 1.1, 0.22, 0, 3); return; }
      slosh(0, 0.9, 0.15, 0, 2);
      bubbles(0.3, 1.1, 9, 0.045, 0, 240, 2);
    },
    voyBossPart: detail => { // 집게가 박혔다 · 다리가 늘어졌다 · 머리가 숙었다: 큰 금빛. 떨림이 이어지는 동안이 기회다
      if (!canPlay('voyBossPart', 260)) return;
      const dur = Math.max(0.8, Math.min(2.4, Number(detail?.dur) || 1.6));
      gold(0, 0.095, 0, 3);
      bell(19, 0.06, 0.16, 0.9, 3);
      tone({ freq: noteHz(7), type: 'triangle', dur, vol: 0.026, attack: 0.1, hold: dur * 0.5, delay: 0.12, vib: { rate: 9, depth: 11 }, pri: 2 });
    },
    voyBossRam: () => { // 보스의 약해진 데를 들이받았다: 껍데기가 울리는 가장 무거운 충돌
      if (!canPlay('voyBossRam', 240)) return;
      duck(0.55, 0.9);
      thump(100, 24, 0.55, 0.75, 0, 3);
      blast(0, 0.5, 0, 3);
      clack(0, 0.2, 0.5, 0, 3);
      timber(0, 0.19, 5, 0, 3);
      jingSynth(0.03, 1.15, 0.7);
      bell(12, 0.07, 0.05, 0.8, 3);
      bell(19, 0.05, 0.1, 0.8, 3);
    },
    voyBossBreak: () => { // 온몸에 금이 갔다: 소리가 빠지고 금빛만 떨린다. 들이받기를 기다리는 고요
      if (!canPlay('voyBossBreak', 2000)) return;
      duck(0.85, 3.2);
      thump(70, 24, 0.5, 1.3, 0, 3);
      timber(0, 0.13, 8, 0);
      [0, 7, 12, 16, 19].forEach((semi, i) => bell(semi, 0.07, 0.12 + i * 0.09, 1.6, 3, (i - 2) * 0.2));
      for (let i = 0; i < 4; i++) warDrum(1 + i * 0.75, 0.24 + i * 0.03, 2); // 심장처럼
    },
    voyBossSmash: detail => { // 보스를 끝냈다
      if (!canPlay('voyBossSmash', 2000)) return;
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
