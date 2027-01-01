// v0.39 새 무기 소리(움직임 core/newTools.js · rigTools.js). 재료(쇠 · 돌 · 전기 · 터짐)는 armorySound.js의 것을 받아 쓴다.
// 피오는 잇달아 쏘는 총소리, 다올은 쇠가 맞물리는 소리, 도담은 나무와 태엽이 철컥거리는 기계 소리: 귀로도 셋이 갈린다.
export function newArmsSounds({ tone, hiss, thump, vary, noteHz, snap, smack, boom, clang, swish, zap, rubble }) {
  // 나무 기계가 철컥
  const clack = (vol, pan, delay = 0, pri = 0) => {
    hiss({ dur: 0.05, hold: 0.008, vol, type: 'bandpass', freq: vary(1500, 0.12), q: 1.6, attack: 0.001, delay, pan, pri });
    tone({ freq: vary(330, 0.08), to: 170, type: 'square', dur: 0.06, vol: vol * 0.24, attack: 0.001, filter: { freq: 1400 }, delay, pan, pri });
  };
  // 시위가 튕긴다
  const twang = (from, vol, dur, pan, pri = 0) => tone({ freq: vary(from, 0.03), to: from * 0.42, type: 'sawtooth', dur, vol, attack: 0.001, filter: { type: 'bandpass', freq: 1500, to: 700, q: 1.6 }, vib: { rate: 34, depth: from * 0.05 }, pan, pri });
  return {
    start: {
      nVortex: pan => { // 탄막: 드르르르
        for (let i = 0; i < 12; i++) hiss({ dur: 0.04, hold: 0.006, vol: 0.15, type: 'bandpass', freq: vary(1900, 0.1), q: 1.1, attack: 0.001, delay: i * 0.075, pan: pan + (i % 2 ? 0.25 : -0.25), pri: 0 });
        tone({ freq: 220, to: 520, type: 'sawtooth', dur: 0.95, vol: 0.03, attack: 0.1, filter: { type: 'bandpass', freq: 1500, q: 1.2 }, vib: { rate: 19, depth: 30 }, pan, pri: 1 });
      },
      nSun: pan => { // 일식: 소리가 가라앉으며 어두워진다
        for (const [from, to] of [[330, 110], [262, 87]]) tone({ freq: from, to, type: 'triangle', dur: 1.3, vol: 0.05, attack: 0.2, vib: { rate: 5, depth: 6 }, pan, pri: 1 });
        hiss({ dur: 1.1, vol: 0.05, type: 'bandpass', freq: 2600, to: 420, q: 1, attack: 0.3, pan, pri: 0 });
      },
      nCarpet: pan => { // 피유우웅
        for (const d of [0, 0.1]) tone({ freq: 2100 - d * 2200, to: 480, type: 'sine', dur: 0.52, vol: 0.03, attack: 0.06, delay: d, pan: -pan + d * 2, pri: 1 });
        hiss({ dur: 0.6, vol: 0.06, type: 'bandpass', freq: 3000, to: 620, q: 0.9, attack: 0.3, pan, pri: 0 });
      },
      nShear: pan => { // 큰 날이 벌어진다
        swish(480, 4400, 0.13, 0.42, pan, 0, 1);
        clang(1380, 0.026, 0.6, pan, 0.06, 1);
      },
      nBow: pan => { // 시위를 당긴다: 끼이익
        tone({ freq: 150, to: 310, type: 'sawtooth', dur: 0.5, vol: 0.036, attack: 0.1, filter: { type: 'bandpass', freq: 800, to: 1700, q: 2.2 }, trem: { rate: 26, depth: 0.7 }, pan, pri: 1 });
        tone({ freq: 392, to: 1175, type: 'sine', dur: 0.5, vol: 0.022, attack: 0.42, pan, pri: 0 });
      },
      nJail: pan => { // 기둥이 잇달아 박힌다
        for (let i = 0; i < 6; i++) { clang(vary(980 - i * 46, 0.02), 0.02, 0.3, pan + (i % 2 ? 0.3 : -0.3), i * 0.05); smack(0.24, pan, i * 0.05, 0); }
      },
      nWall: pan => { // 성벽이 솟는다
        hiss({ dur: 0.42, vol: 0.2, type: 'lowpass', freq: 480, to: 1300, attack: 0.05, trem: { rate: 21, depth: 0.5 }, pan, pri: 1 });
        for (const d of [0, 0.09, 0.18]) clack(0.16, pan, d);
      },
      nPot: pan => { // 보글보글 솟는다
        hiss({ dur: 0.4, vol: 0.14, type: 'lowpass', freq: 260, to: 900, attack: 0.2, pan, pri: 1 });
        for (let i = 0; i < 5; i++) tone({ freq: vary(260, 0.2), to: 620, type: 'sine', dur: 0.07, vol: 0.035, delay: i * 0.07, pan: pan + (i % 2 ? 0.2 : -0.2), pri: 0 });
      },
      nBeams: pan => { // 빛이 차올라 사방으로 뻗는다
        tone({ freq: 262, to: 1047, type: 'triangle', dur: 0.26, vol: 0.036, attack: 0.22, pan, pri: 1 });
        for (const semi of [0, 7, 12]) tone({ freq: noteHz(semi), type: 'sawtooth', dur: 1.5, vol: 0.013, attack: 0.05, hold: 0.9, delay: 0.24, filter: { freq: 2200 }, vib: { rate: 6, depth: 5 }, pan, pri: 1 });
      },
    },
    hit: {
      nSnip: pan => { // 싹둑
        for (const d of [0, 0.03]) clang(3000 + d * 9000, 0.017, 0.14, pan, d);
        swish(2600, 900, 0.16, 0.08, pan);
        smack(0.5, pan, 0.02, 0);
      },
      nBolt: pan => { // 퍽: 굵은 화살이 꽂힌다
        smack(0.55, pan, 0, 0);
        tone({ freq: vary(420, 0.06), to: 130, type: 'triangle', dur: 0.1, vol: 0.1, attack: 0.001, pan, pri: 0 });
      },
      nLob: pan => boom(0.7, pan, 0, 0),
      nBit: pan => {
        tone({ freq: vary(540, 0.1), to: 170, type: 'triangle', dur: 0.07, vol: 0.09, attack: 0.001, pan, pri: 0 });
        hiss({ dur: 0.09, vol: 0.1, type: 'bandpass', freq: 1600, to: 600, q: 0.7, attack: 0.001, pan, pri: 0 });
      },
      nSun: (pan, detail) => {
        if (detail.last) {
          boom(1.5, pan);
          [0, 7, 12, 19].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.8, vol: 0.024, attack: 0.002, delay: 0.03 + i * 0.03, pan, pri: 0 }));
        } else { // 고리가 조일 때마다 한 음씩 오른다
          const step = Number(detail.ring) || 1;
          tone({ freq: noteHz(step * 3), to: noteHz(step * 3 + 7), type: 'triangle', dur: 0.2, vol: 0.06, attack: 0.004, pan, pri: 0 });
          smack(0.4, pan, 0, 0);
        }
      },
      nCarpet: (pan, detail) => boom(0.85 + 0.05 * Math.min(4, Number(detail.n) || 0), pan),
      nShear: pan => { // 철커덕, 쾅
        clang(1720, 0.05, 0.7, pan, 0, 1);
        swish(4600, 700, 0.3, 0.16, pan, 0, 1);
        boom(1.25, pan, 0.03);
      },
      nRock: pan => { // 바위: 쿵, 와르르
        thump(vary(116, 0.05), 36, 0.2, 0.32, 0, 1);
        smack(0.72, pan);
        rubble(0.09, pan);
      },
      nBow: pan => { // 퉁, 쐐액
        twang(620, 0.1, 0.32, pan, 1);
        swish(5200, 900, 0.3, 0.3, pan, 0, 1);
        boom(1.2, pan, 0.04);
      },
      nJail: (pan, detail) => {
        if (detail.last) { boom(1.3, pan); zap(0.16, pan, 0, 1); } else { clang(740, 0.034, 0.5, pan, 0, 1); zap(0.1, pan, 0.04); }
      },
      nWall: (pan, detail) => {
        if (detail.last) { // 창이 한꺼번에 나간다
          for (const d of [0, 0.03, 0.06]) clang(2100 + d * 6000, 0.02, 0.3, pan, d, 1);
          swish(1200, 4800, 0.24, 0.16, pan, 0, 1);
          boom(1, pan, 0.03);
        } else { smack(0.6, pan); rubble(0.07, pan); }
      },
      nPot: (pan, detail) => {
        if (detail.last) boom(1.35, pan);
        else { boom(0.8, pan); hiss({ dur: 1.5, vol: 0.13, type: 'lowpass', freq: 620, to: 1700, attack: 0.1, trem: { rate: 17, depth: 0.4 }, pan, pri: 0 }); }
      },
      nBlob: pan => {
        tone({ freq: vary(460, 0.08), to: 110, type: 'triangle', dur: 0.11, vol: 0.1, attack: 0.001, pan, pri: 0 });
        hiss({ dur: 0.14, vol: 0.12, type: 'bandpass', freq: 1200, to: 460, q: 0.6, attack: 0.002, pan, pri: 0 });
      },
      nBeams: pan => {
        boom(1.3, pan);
        [12, 19, 24].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.7, vol: 0.026, attack: 0.002, delay: 0.02 + i * 0.03, pan, pri: 0 }));
      },
    },
    gap: { nBit: 70, nBlob: 90, nBolt: 90, nCarpet: 70, nSun: 200, nRock: 130 },
    cast: {
      gatling: pan => { // 두두두두
        for (let i = 0; i < 7; i++) { hiss({ dur: 0.035, hold: 0.006, vol: 0.15, type: 'bandpass', freq: vary(1700, 0.1), q: 0.9, attack: 0.001, delay: i * 0.052, pan, pri: 0 }); tone({ freq: vary(300, 0.06), to: 130, type: 'triangle', dur: 0.04, vol: 0.05, attack: 0.001, delay: i * 0.052, pan, pri: 0 }); }
      },
      ringshot: pan => { // 퐁, 차르르
        tone({ freq: vary(noteHz(12), 0.02), to: noteHz(7), type: 'triangle', dur: 0.12, vol: 0.075, attack: 0.001, pan, pri: 0 });
        hiss({ dur: 0.2, vol: 0.07, type: 'bandpass', freq: 1300, to: 3600, q: 1, attack: 0.01, trem: { rate: 40, depth: 0.5 }, pan, pri: 0 });
      },
      grenade: pan => { // 퉁
        tone({ freq: vary(360, 0.05), to: 150, type: 'triangle', dur: 0.12, vol: 0.13, attack: 0.001, pan, pri: 0 });
        hiss({ dur: 0.1, vol: 0.08, type: 'lowpass', freq: 1500, to: 400, attack: 0.002, pan, pri: 0 });
      },
    },
    rig: { // 설치물이 저마다 쏠 때
      set: pan => { clack(0.17, pan); clack(0.12, pan, 0.07); thump(vary(150, 0.06), 70, 0.08, 0.14, 0, 0); },
      anvil: pan => { clack(0.14, pan); swish(380, 1500, 0.1, 0.2, pan, 0.03); },
      ballista: pan => { twang(480, 0.06, 0.18, pan); swish(3600, 1500, 0.1, 0.1, pan); },
      pylon: pan => zap(0.09, pan),
    },
  };
}
