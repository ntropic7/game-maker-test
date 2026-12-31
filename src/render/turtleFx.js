// v0.38 판 위의 돌거북과 등대 불빛(갯마을). 그림 조각은 turtleArt.js, 굽는 창고는 voyageBake.js, 규칙은 core/voyage.js · voyageParts.js.
//   바다에서 위로: 그늘 · 물살 → 지느러미 · 꼬리 → 등딱지(마을 · 성벽 · 장비) → 등대(renderer가 과수원의 것을 그대로 세운다) → 등실의 유리 · 거울 → 불빛
// 머리는 언제나 내 배를 눈으로 좇는다. 배가 머리 바로 앞에 오면 옆으로 비켜서 주인공을 가리지 않는다.
// 인터페이스(voyageFx.js가 부른다): reset · handle · update · drawUnder · headItem · drawHead · drawLamp · drawBeam · drawOver · addLights · warm
import { SEA_SHELL, SEA_HOME, VOYAGE, VOYAGE_BEAM } from '../core/voyageTable.js';
import { beamShape } from '../core/voyage.js';
import { SHELL_X, SHELL_Y } from '../core/voyageHull.js';
import { TAU, clamp, wrapAngle } from '../core/math.js';
import { addFlash, addTrauma } from './camera.js';
import { glowSprite } from './particles.js';
import { PEN_INK, penFigure, penHash, penLimb } from './pen.js';
import { vqLace } from './voyageBits.js';
import { vsTaegeuk } from './voyageShipArt.js';
import { yardForget, yardFrame, yardPeek, yardWarm } from './voyageBake.js';
import { TU_TONES, TU_TURNS, tuCannon, tuDress, tuDrum, tuFin, tuHead, tuNeck, tuShell, tuTail } from './turtleArt.js';

export const TX_LAMP = 116; // 등실의 높이(등대 밑동에서 위로)
const TX_HEAD_Y = -152;
const TX_BOX = Object.freeze({
  shell: Object.freeze({ x: -126, y: -122, w: 252, h: 226 }),
  front: Object.freeze({ x: -26, y: -36, w: 126, h: 72 }),
  back: Object.freeze({ x: -24, y: -28, w: 84, h: 56 }),
  tail: Object.freeze({ x: -20, y: -16, w: 40, h: 56 }),
  neck: Object.freeze({ x: -76, y: -172, w: 152, h: 114 }),
  head: Object.freeze({ x: -76, y: -78, w: 152, h: 140 }),
  cannon: Object.freeze({ x: -24, y: -32, w: 58, h: 50 }),
  drum: Object.freeze({ x: -24, y: -36, w: 48, h: 48 }),
});
// 등딱지 위에 나와 있는 사람의 자리(가운데에서, 반지름을 1로 본 자리)
const TX_FOLK = Object.freeze([[-40, 30], [34, 40], [-62, 4], [60, 10], [-14, 46], [16, 50], [-70, -22]]);
const TX_BAKED = Object.freeze(['net', 'plates', 'thorns', 'rockets', 'bombs', 'drum']); // 등딱지 그림에 함께 굽는 장비(북은 자리만 비운다)

// 부른 자리에 돌거북 한 마리를 바로 그린다(도감 · 결과 화면 · 이야기). 등대 밑동이 (0, 0), 등대는 부른 쪽이 세운다
//   yaw = 고개를 돌린 각(0 = 북쪽, 시계 방향) · beat = 지느러미를 저은 만큼(0~1) · open = 입 · out = 머리와 다리를 내민 만큼(0 = 등딱지만 남은 돌)
//   baked = 등딱지를 구워 두고 붙인다(장면이 움직일 때)
export function txPaint(g, stage = 0, parts = {}, { yaw = 0.5, beat = 0.2, open = 0, out = 1, baked = false } = {}) {
  const at = (x, y, sx, sy, a, draw) => { g.save(); g.translate(x, y); g.scale(sx, sy); g.rotate(a); draw(); g.restore(); };
  if (out > 0.02) {
    const k = 0.5 + 0.5 * out;
    for (const q of [-1, 1]) at(q * 50 * k, 48 * k, q, 0.86, 0.85 + 0.2 * Math.sin(beat * TAU + q), () => tuFin(g, false, stage));
    at(0, 68 * k, 1, 1, 0.12, () => tuTail(g, stage));
    for (const q of [-1, 1]) at(q * 66 * k, -50 * k, q, 0.86, -0.3 + 0.5 * beat, () => tuFin(g, true, stage));
    const side = Math.sin(yaw) * 38 * out;
    const up = TX_HEAD_Y * (0.42 + 0.58 * out);
    if (out > 0.5) tuNeck(g, side, up, stage);
    at(side, up, 1.22, 1.22, 0, () => tuHead(g, yaw, stage, { open }));
  }
  const SEA_SHELL = c => { tuShell(c, stage, parts); tuDress(c, stage, parts); };
  if (baked) {
    const { canvas, box } = yardFrame(`turtle|${stage}|${TX_BAKED.filter(id => parts[id]).join('.')}`, TX_BOX.shell, SEA_SHELL);
    g.drawImage(canvas, box.x, box.y, box.w, box.h);
  } else SEA_SHELL(g);
  if (parts.cannon) for (const q of [-1, 1]) at(q * 58, -44, q, 1, 0, () => tuCannon(g));
  if (parts.drum) at(-46, 34, 1, 1, 0, () => tuDrum(g, (x, y, r) => vsTaegeuk(g, x, y, r, '#fff3d6')));
}

// 옆에서 본 돌거북(이야기 · 결과 화면처럼 하늘과 땅이 보이는 풍경). 등대 밑동이 (0, 0), 등대는 부른 쪽이 세운다
//   dir = 고개를 둔 쪽(-1 왼쪽, 1 오른쪽) · out = 머리와 다리를 내민 만큼(0 = 앉아 있는 돌) · beat = 지느러미를 저은 만큼(0~1)
export function txSide(g, stage = 0, parts = {}, { dir = 1, beat = 0.2, open = 0, out = 1 } = {}) {
  const flat = stage ? 0.72 : 0.6; // 풍경에서는 등딱지를 더 눕힌다
  const low = 16 * flat;
  const fin = (x, y, front, a) => { g.save(); g.translate(x, y); g.scale(x < 0 ? -1 : 1, flat * 0.9); g.rotate(a); tuFin(g, front, stage); g.restore(); };
  g.save();
  g.translate(0, low);
  if (out > 0.02) {
    const k = 0.5 + 0.5 * out;
    fin(-dir * 58 * k, 30 * flat * k, false, 0.5 + 0.25 * Math.sin(beat * TAU));
    fin(-dir * 40 * k, -56 * flat, false, -0.5);
  }
  g.save();
  g.scale(1, flat);
  const { canvas, box } = yardFrame(`turtle|${stage}|${TX_BAKED.filter(id => parts[id]).join('.')}`, TX_BOX.shell, c => { tuShell(c, stage, parts); tuDress(c, stage, parts); });
  g.drawImage(canvas, box.x, box.y, box.w, box.h);
  g.restore();
  if (out > 0.02) {
    const T = TU_TONES[stage];
    const hx = dir * (74 + 56 * out);
    const hy = 22 * flat - 30 * out;
    penFigure(g, () => penLimb(g, T.skin, 27, p => { p.moveTo(dir * 70, 26 * flat); p.quadraticCurveTo(dir * 96, 30 * flat, hx, hy + 6); }, { light: T.skinLit, shade: T.skinDark }), 3);
    fin(dir * 62, 40 * flat, true, 0.55 + 0.35 * Math.sin(beat * TAU));
    g.save(); g.translate(hx, hy); g.scale(1.28, 1.28); tuHead(g, dir > 0 ? 1.95 : TAU - 1.95, stage, { open }); g.restore();
  }
  if (parts.cannon) for (const q of [-1, 1]) { g.save(); g.translate(q * 58, -44 * flat); g.scale(q, 1); tuCannon(g); g.restore(); }
  if (parts.drum) { g.save(); g.translate(-46, 34 * flat); tuDrum(g, (x, y, r) => vsTaegeuk(g, x, y, r, '#fff3d6')); g.restore(); }
  g.restore();
}

export function createTurtleFx({ ctx, camera, particles, sprites, water }) {
  let clock = 0;
  let beat = 0; // 지느러미가 저은 바퀴
  let yaw = 0;
  let headX = 0;
  let shake = 0; // 등딱지가 맞아 덜컥인 세기
  let growAt = -9;
  let glad = -9; // 사람을 올린 때(등딱지의 사람들이 손을 흔든다)
  let shownStage = 0;
  let warmKey = '';
  let tidyAt = 0;
  let spinning = 0;
  let sparkLeft = 0;
  let outAt = -1; // 등대가 꺼진 때

  const stageKey = (stage, parts) => `turtle|${stage}|${TX_BAKED.filter(id => parts[id]).join('.')}`;
  const drawShell = (stage, parts) => g => {
    tuShell(g, stage, parts);
    tuDress(g, stage, parts);
  };
  const frames = {
    shell: (stage, parts) => yardFrame(stageKey(stage, parts), TX_BOX.shell, drawShell(stage, parts)),
    front: stage => yardFrame(`turtle-front|${stage}`, TX_BOX.front, g => tuFin(g, true, stage), 1.4),
    back: stage => yardFrame(`turtle-back|${stage}`, TX_BOX.back, g => tuFin(g, false, stage), 1.4),
    tail: stage => yardFrame(`turtle-tail|${stage}`, TX_BOX.tail, g => tuTail(g, stage), 1.4),
    neck: (stage, q) => yardFrame(`turtle-neck|${stage}|${q}`, TX_BOX.neck, g => tuNeck(g, q * 5, TX_HEAD_Y, stage), 1.4),
    head: (stage, i, open) => yardFrame(`turtle-head|${stage}|${i}|${open}`, TX_BOX.head, drawHead0(stage, i, open), 1.4),
    cannon: () => yardFrame('turtle-cannon', TX_BOX.cannon, g => tuCannon(g)),
    drum: () => yardFrame('turtle-drum', TX_BOX.drum, g => tuDrum(g, (x, y, r) => vsTaegeuk(g, x, y, r, '#fff3d6'))),
  };
  function drawHead0(stage, i, open) {
    return g => {
      g.scale(1.22, 1.22);
      tuHead(g, (i / TU_TURNS) * TAU, stage, { open: open * 0.9 });
    };
  }
  const put = ({ canvas, box }) => ctx.drawImage(canvas, box.x, box.y, box.w, box.h);

  function reset() {
    clock = beat = yaw = headX = shake = spinning = sparkLeft = 0;
    growAt = glad = -9;
    outAt = -1;
    shownStage = 0;
    warmKey = '';
    tidyAt = 0;
  }
  // 이 단계에서 보일 그림을 미리 굽는다
  function warmStage(stage, parts, first = false) {
    yardWarm(stageKey(stage, parts), TX_BOX.shell, drawShell(stage, parts), 0, first);
    yardWarm(`turtle-front|${stage}`, TX_BOX.front, g => tuFin(g, true, stage), 1.4, first);
    yardWarm(`turtle-back|${stage}`, TX_BOX.back, g => tuFin(g, false, stage), 1.4, first);
    yardWarm(`turtle-tail|${stage}`, TX_BOX.tail, g => tuTail(g, stage), 1.4, first);
    for (let i = 0; i < TU_TURNS; i++) if (Math.abs(wrapAngle((i / TU_TURNS) * TAU)) < 2.5) yardWarm(`turtle-head|${stage}|${i}|0`, TX_BOX.head, drawHead0(stage, i, 0), 1.4, first);
    for (let q = -9; q <= 9; q++) yardWarm(`turtle-neck|${stage}|${q}`, TX_BOX.neck, g => tuNeck(g, q * 5, TX_HEAD_Y, stage), 1.4, first);
  }
  const warm = () => warmStage(0, {}, true);

  function handle(event) {
    switch (event.type) {
      case 'turtleGrow':
        growAt = clock;
        glad = clock;
        addFlash(camera, 0.3, '#fff0c0');
        addTrauma(camera, 0.24);
        water.ring(SHELL_X, SHELL_Y, 70, 300, 0.8, '#ffe39a', 13);
        water.ring(SHELL_X, SHELL_Y, 60, 210, 0.6, '#ffffff', 7, 0.1);
        for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; water.splash(SHELL_X + Math.cos(a) * 108, SHELL_Y + Math.sin(a) * 90, 1.2, i * 0.012); }
        particles.burst(SEA_HOME.x, SEA_HOME.y - 60, 34, { kind: 'star', color: '#ffe08a', speed: 340, life: 0.9, size: 4 });
        return true;
      case 'voyPart':
        glad = clock;
        water.ring(SHELL_X, SHELL_Y, 40, 190, 0.6, '#ffe08a', 9);
        particles.burst(SEA_HOME.x, SEA_HOME.y - 30, 26, { kind: 'spark', color: '#ffe08a', speed: 330, life: 0.55, size: 3 });
        addFlash(camera, 0.14, '#fff2cc');
        return true;
      case 'voyKnock':
      case 'voySharkBite':
      case 'voyInk':
        shake = Math.min(1, shake + (event.kind === 'crab' || event.kind === 'eel' ? 0.22 : 0.55));
        return false;
      default:
        return false;
    }
  }
  const cheer = () => { glad = clock; };

  function update(dt, state) {
    const { voyage, player } = state;
    clock += dt;
    shake = Math.max(0, shake - dt * 3.6);
    if ((state.phase !== 'fallen' && state.result !== 'fallen') || state.lighthouse.hp > 0) outAt = -1;
    else if (outAt < 0) outAt = clock;
    shownStage = voyage.stage;
    const push = clamp(Math.hypot(voyage.flowX, voyage.flowY) / VOYAGE.scroll, 0.3, 2);
    beat = (beat + dt * 0.29 * (0.6 + push * 0.4)) % 1000;
    // 머리: 내 배를 본다. 불을 뿜을 때는 불이 가는 쪽을 본다. 배가 바로 앞이면 옆으로 비킨다
    const dx = player.x - (SEA_HOME.x + headX);
    const dy = player.y - (SEA_HOME.y - 148);
    const want = voyage.flame > 0.2 ? wrapAngle(voyage.flameA + Math.PI / 2) : Math.atan2(dx, -dy);
    yaw += clamp(clamp(want, -2.4, 2.4) - yaw, -1, 1) * Math.min(1, dt * 3.4);
    const front = player.y < SEA_HOME.y - 96 && player.y > SEA_HOME.y - 250 && Math.abs(player.x - SEA_HOME.x) < 78;
    const side = Math.sin(yaw);
    const goX = front ? (player.x >= SEA_HOME.x ? -44 : 44) : side * 32 + (side >= 0 ? 8 : -8);
    headX += (goX - headX) * Math.min(1, dt * 3);
    spinning = clamp((state.t - voyage.beam.spinAt) / VOYAGE_BEAM.spin, 0, 1);
    const key = stageKey(voyage.stage, voyage.parts);
    if (key !== warmKey) {
      warmKey = key;
      warmStage(voyage.stage, voyage.parts, true);
      tidyAt = clock + 2.5;
    }
    if (tidyAt && clock > tidyAt && yardPeek(key)) { // 지난 단계의 큰 그림을 버린다. 맨 처음 모습은 다음 판에 다시 쓴다
      tidyAt = 0;
      yardForget('turtle|', [key, 'turtle|0|']);
      for (const part of ['front', 'back', 'tail', 'neck', 'head']) yardForget(`turtle-${part}|`, [`turtle-${part}|${voyage.stage}`, `turtle-${part}|${voyage.stage + 1}`, `turtle-${part}|0`]);
    }
    // 불빛을 타고 흐르는 불티
    const s = beamShape(state);
    if (state.phase === 'dawn' || state.phase === 'ended' || state.phase === 'fallen') return; // 해가 떴거나 졌다
    sparkLeft += dt * (s.hot ? 46 : 16) * s.on * s.dim;
    while (sparkLeft >= 1) {
      sparkLeft -= 1;
      const u = 70 + Math.random() * (s.reach - 110);
      const v = (Math.random() - 0.5) * 1.5 * (s.half + u * s.tan);
      const c = Math.cos(s.a);
      const n = Math.sin(s.a);
      particles.spawn({ kind: 'glow', x: SEA_HOME.x + c * u - n * v, y: SEA_HOME.y + n * u + c * v, vx: c * 90, vy: n * 90 - 12, size: 2.4 + Math.random() * (s.hot ? 5 : 3), life: 0.5 + Math.random() * 0.4, color: s.hot ? '#ffb84a' : '#fff0c0' });
    }
  }

  // ── 물 위에 깔리는 것(인물 아래) ──
  function drawWake(state) {
    const { voyage } = state;
    const fast = clamp(Math.hypot(voyage.flowX, voyage.flowY) / VOYAGE.scroll, 0.4, 1.8);
    const side = clamp(voyage.flowX / VOYAGE.scroll, -1, 1);
    // 그늘
    ctx.fillStyle = 'rgba(4,14,30,0.42)';
    ctx.beginPath();
    ctx.ellipse(SHELL_X + 10, SHELL_Y + 15, SEA_SHELL.rx * 1.12, SEA_SHELL.ry * 1.1, 0, 0, TAU);
    ctx.fill();
    // 뒤로 길게 끌리는 물길: 가운데와 양옆 두 갈래
    for (let i = 0; i < 9; i++) {
      const k = ((clock * 0.24 * fast + i / 9) % 1);
      const y = SHELL_Y + 52 + k * 260;
      const w = 44 + k * 60;
      ctx.globalAlpha = (1 - k) * Math.min(1, k * 7) * 0.5;
      ctx.drawImage(vqLace(i), SHELL_X + Math.sin(i * 2.3) * 22 + side * k * 120 - w, y - w * 0.6, w * 2, w * 1.3);
    }
    for (const q of [-1, 1]) for (let i = 0; i < 8; i++) {
      const k = ((clock * 0.3 * fast + i / 8 + (q > 0 ? 0.06 : 0)) % 1);
      const x = SHELL_X + q * (76 + k * 66 + Math.sin(i * 1.7) * 7) + side * k * 120;
      const y = SHELL_Y - 34 + k * 268;
      const w = 20 + k * 26;
      ctx.globalAlpha = (1 - k) ** 1.2 * Math.min(1, k * 6) * 0.85;
      ctx.drawImage(vqLace(i + (q > 0 ? 3 : 0)), x - w, y - w * 0.8, w * 2, w * 1.6);
    }
    ctx.globalAlpha = 1;
  }
  // 등딱지 둘레에 부서지는 물. 앞쪽(북쪽)이 가장 희다
  function drawSurf() {
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + 0.1;
      const n = Math.sin(a); // -1 북쪽 · 1 남쪽
      const w = (15 + 7 * penHash(i, 3)) * (1 + 0.16 * Math.sin(clock * 2.4 + i * 1.9)) * (n < 0 ? 1.15 : 0.9);
      const out = 1.05 + 0.03 * Math.sin(clock * 1.9 + i);
      ctx.globalAlpha = 0.86 - 0.24 * n;
      ctx.drawImage(vqLace(i), SHELL_X + Math.cos(a) * SEA_SHELL.rx * out - w, SHELL_Y + 5 + n * SEA_SHELL.ry * out - w * 0.62, w * 2, w * 1.24);
    }
    ctx.globalAlpha = 1;
  }
  // 앞지느러미: 힘차게 뒤로 젓고 천천히 앞으로 되돌린다
  const stroke = (t, late = 0) => { const p = (((t - late) % 1) + 1) % 1; return p < 0.36 ? -0.46 + 1.0 * (0.5 - 0.5 * Math.cos((p / 0.36) * Math.PI)) : 0.54 - 1.0 * (0.5 - 0.5 * Math.cos(((p - 0.36) / 0.64) * Math.PI)); };
  function drawLimbs(state) {
    const stage = shownStage;
    const lean = clamp(state.voyage.flowX / VOYAGE.scroll, -1, 1);
    const back = frames.back(stage);
    const front = frames.front(stage);
    for (const q of [-1, 1]) {
      const a = 0.85 + 0.24 * Math.sin(beat * TAU + 1.2 + q * 0.5);
      ctx.save();
      ctx.translate(SEA_HOME.x + q * 50, SEA_HOME.y + 48);
      ctx.scale(q, 0.86);
      ctx.rotate(a);
      put(back);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(SEA_HOME.x, SEA_HOME.y + 68);
    ctx.rotate(Math.sin(beat * TAU * 1.5) * 0.24);
    put(frames.tail(stage));
    ctx.restore();
    for (const q of [-1, 1]) {
      const a = stroke(beat, q > 0 ? 0.04 : 0) + q * lean * 0.22;
      const x = SEA_HOME.x + q * 66;
      const y = SEA_HOME.y - 50;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(q, 0.86);
      ctx.rotate(a);
      put(front);
      ctx.restore();
      // 젓는 끝에 이는 물결
      const p = ((beat % 1) + 1) % 1;
      if (p < 0.4) {
        const tx = x + q * Math.cos(a) * 84;
        const ty = y + Math.sin(a) * 72 + 8;
        const w = 17 + 10 * Math.sin((p / 0.4) * Math.PI);
        ctx.globalAlpha = Math.sin((p / 0.4) * Math.PI) * 0.8;
        ctx.drawImage(vqLace(Math.floor(clock * 7) + (q > 0 ? 2 : 0)), tx - w, ty - w * 0.7, w * 2, w * 1.4);
        ctx.globalAlpha = 1;
      }
    }
  }
  function drawFolk(state) {
    const n = Math.min(TX_FOLK.length, shownStage ? 1 + Math.floor(state.stats.banked / 16) : Math.floor(state.stats.banked / 6));
    const happy = clock - glad < 2.6 || Math.hypot(state.player.x - SEA_HOME.x, state.player.y - SEA_HOME.y) < 170;
    for (let i = 0; i < n; i++) {
      const [x, y] = TX_FOLK[i];
      if (state.voyage.parts.drum && i === 0) continue;
      if (state.voyage.parts.bombs && i === 1) continue;
      if (state.voyage.parts.rockets && (i === 4 || i === 5)) continue;
      const hop = happy ? Math.abs(Math.sin(clock * 6 + i * 1.3)) * 4 : 0;
      sprites.draw(ctx, 'villager', SEA_HOME.x + x, SEA_HOME.y + y - hop, { time: clock * 1.2 + i * 0.4, moving: false, variant: i % 5, lit: true, air: true, flip: state.player.x < SEA_HOME.x + x, scale: 0.62, pose: happy ? 'cheer' : 'idle' });
    }
  }
  function drawBody(state) {
    const { parts } = state.voyage;
    const grow = clock - growAt;
    const pop = grow < 0.7 ? 1 + Math.sin(Math.min(1, grow / 0.7) * Math.PI) * 0.1 * (1 - grow) : 1;
    ctx.save();
    ctx.translate(SHELL_X + Math.sin(clock * 60) * shake * 2.4, SHELL_Y + Math.cos(clock * 47) * shake * 1.6);
    ctx.scale(pop, pop);
    ctx.translate(-SHELL_X, -SHELL_Y);
    drawLimbs(state);
    ctx.translate(SEA_HOME.x, SEA_HOME.y);
    put(frames.shell(shownStage, parts));
    if (parts.cannon) {
      const frame = frames.cannon();
      const { kick } = state.voyage;
      for (const q of [-1, 1]) {
        const k = kick && kick.side === q ? clamp(1 - (state.t - kick.at) / 0.35, 0, 1) : 0;
        ctx.save();
        ctx.translate(q * (58 - k * 9), -44 + k * 4);
        ctx.scale(q, 1);
        put(frame);
        ctx.restore();
      }
    }
    if (parts.drum) {
      const on = state.voyage.drumUntil > state.t;
      const k = on ? 1 + 0.09 * Math.max(0, Math.sin(clock * 20)) : 1;
      ctx.save();
      ctx.translate(-46, 34);
      ctx.scale(k, 2 - k);
      put(frames.drum());
      ctx.restore();
    }
    ctx.restore();
    if (grow < 0.5) { // 자라는 순간: 온몸이 금빛으로 번쩍인다
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = (1 - grow / 0.5) * 0.9;
      const r = 170;
      ctx.drawImage(glowSprite('#ffe08a'), SHELL_X - r, SHELL_Y - r, r * 2, r * 2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
  }
  function drawUnder(state, level = 1) {
    const s = beamShape(state);
    const k = beamK(s, level);
    if (k > 0.02 && level > 0) { // 0 = 해가 떴다: 등대는 불을 끈다
      drawGlow(s, s.a, k);
      if (state.voyage.parts.mirror) drawGlow({ ...s, reach: s.reach * 0.72 }, s.a + Math.PI, k * 0.7);
    }
    drawWake(state);
    drawBody(state);
    drawSurf();
    drawFolk(state);
  }

  // ── 머리 ── 등대 뒤(북쪽)에 서는 것이라 깊이 순서에 끼운다
  const head = { turtle: true };
  const headItem = push => push(SEA_HOME.y - 97, head);
  function drawHead(state) {
    const stage = shownStage;
    const bob = Math.sin(clock * 1.7) * 2.2;
    const q = clamp(Math.round(headX / 5), -9, 9);
    ctx.save();
    ctx.translate(SEA_HOME.x + Math.sin(clock * 60) * shake * 2, SEA_HOME.y);
    put(frames.neck(stage, q));
    const i = ((Math.round((yaw / TAU) * TU_TURNS) % TU_TURNS) + TU_TURNS) % TU_TURNS;
    ctx.translate(q * 5, TX_HEAD_Y + bob);
    ctx.rotate(Math.sin(clock * 1.3) * 0.03);
    put(frames.head(stage, i, state.voyage.flame > 0.2 ? 1 : 0));
    ctx.restore();
  }
  // 새벽 볕은 판 전체를 덮는다: 거북을 그 위에 제 빛깔로 한 번 더 그린다
  function drawDawn(state) {
    drawBody(state);
    drawSurf();
    drawHead(state);
    drawFolk(state);
  }
  // 거북 입(불을 뿜는 자리)
  const mouth = out => { out.x = SEA_HOME.x + headX + Math.sin(yaw) * 30; out.y = SEA_HOME.y + TX_HEAD_Y - Math.cos(yaw) * 22 + 8; return out; };

  // 이 자리에 있는 것이 머리 뒤에 가려지나
  const behindHead = (x, y) => y < SEA_HOME.y - 97 && y > SEA_HOME.y + TX_HEAD_Y - 52 && Math.abs(x - SEA_HOME.x - headX) < 38;

  // ── 등실에 다는 것(등대를 그린 다음) ──
  function drawLamp(state) {
    const { parts } = state.voyage;
    if (!parts.lens && !parts.mirror) return;
    const { a } = state.voyage.beam;
    const x = SEA_HOME.x;
    const y = SEA_HOME.y - TX_LAMP;
    if (parts.mirror) { // 뒷거울: 반대쪽에 세운 둥근 은거울
      const c = -Math.cos(a);
      const n = -Math.sin(a);
      ctx.save();
      ctx.translate(x + c * 19, y + n * 8);
      ctx.scale(0.36 + 0.64 * Math.abs(n), 1);
      for (const [r, color] of [[13.4, PEN_INK], [11.6, '#e0a94e'], [9.4, '#8fa6c4'], [8, '#eef6ff']]) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#a9c2de';
      ctx.beginPath(); ctx.ellipse(2, 2.4, 5.4, 4.6, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    if (parts.lens) { // 큰 유리: 불빛이 나가는 쪽에 세운 두꺼운 볼록 유리
      const c = Math.cos(a);
      const n = Math.sin(a);
      ctx.save();
      ctx.translate(x + c * 20, y + n * 9);
      ctx.scale(0.4 + 0.6 * Math.abs(n), 1);
      for (const [r, color] of [[16, PEN_INK], [14.2, '#d99b3c'], [11.4, '#7a4a20'], [10.2, '#fff2b8']]) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 1.4;
      for (const r of [3.4, 6.8]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); }
      ctx.restore();
    }
  }

  // ── 등대 불빛 ── 판정(core beamHits)과 같은 자리를 비춘다: 물에 닿은 띠 + 등실에서 내려오는 빛살
  const grads = new Map();
  function beamFill(reach, hot, white) {
    const key = `${Math.round(reach / 10)}|${hot ? 1 : 0}|${white ? 1 : 0}`;
    let fill = grads.get(key);
    if (!fill) {
      const c = white ? '255,238,176' : hot ? '255,158,48' : '255,190,84';
      fill = ctx.createLinearGradient(0, 0, reach + 26, 0);
      for (const [at, k] of [[0, 0.05], [0.1, 0.62], [0.2, 1], [0.58, 0.88], [0.78, 0.5], [0.9, 0.17], [1, 0]]) fill.addColorStop(at, `rgba(${c},${k})`);
      if (grads.size > 60) grads.clear();
      grads.set(key, fill);
    }
    return fill;
  }
  // 띠 하나: v축으로 q배 좁힌 사다리꼴에 둥근 끝
  function band(s, q, from = 0) {
    const far = s.reach + 26;
    const w0 = (s.half + from * s.tan) * q;
    const w1 = (s.half + far * s.tan) * q;
    ctx.beginPath();
    ctx.moveTo(from, -w0);
    ctx.lineTo(far - w1 * 0.5, -w1);
    ctx.quadraticCurveTo(far + w1 * 0.4, 0, far - w1 * 0.5, w1);
    ctx.lineTo(from, w0);
    ctx.closePath();
    ctx.fill();
  }
  // 물에 비친 띠(인물 아래): 물빛을 금빛으로 물들이고 빛 조각이 부서진다. 배와 적은 제 빛깔로 그 위에 선다
  function drawGlow(s, a, k) {
    ctx.save();
    ctx.translate(SEA_HOME.x, SEA_HOME.y);
    ctx.rotate(a);
    ctx.fillStyle = beamFill(s.reach, s.hot, false);
    for (const [q, alpha] of [[1.05, 0.16], [0.95, 0.24], [0.62, 0.16]]) { ctx.globalAlpha = alpha * k; band(s, q); }
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = s.hot ? '#ffe2a0' : '#fff6cc';
    for (let i = 0; i < 30; i++) {
      const t = clock * (0.9 + penHash(i, 5) * 0.7) + penHash(i, 9) * 7;
      const n = Math.floor(t);
      const f = t - n;
      const u = 70 + penHash(i * 7 + n, 11) * (s.reach - 90);
      const v = (penHash(i * 5 + n, 23) - 0.5) * 1.8 * (s.half + u * s.tan);
      ctx.globalAlpha = Math.sin(f * Math.PI) * 0.8 * k * (1 - (u / s.reach) ** 3);
      ctx.save();
      ctx.translate(u, v);
      ctx.rotate(-a);
      ctx.beginPath();
      const w = 3 + penHash(i, 31) * 8;
      ctx.ellipse(0, 0, w, 1.1 + w * 0.13, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  function drawRay(s, a, k, rich) {
    ctx.save();
    ctx.translate(SEA_HOME.x, SEA_HOME.y);
    ctx.rotate(a);
    ctx.fillStyle = beamFill(s.reach, s.hot, false);
    for (const [q, alpha] of rich ? [[1.06, 0.1], [0.94, 0.13], [0.72, 0.13]] : [[0.9, 0.24]]) { ctx.globalAlpha = alpha * k; band(s, q); }
    if (rich) {
      ctx.fillStyle = beamFill(s.reach, s.hot, true);
      ctx.globalAlpha = 0.15 * k;
      band(s, 0.4);
      // 빛살 몇 줄기가 천천히 어긋나며 흐른다
      const far = s.reach + 10;
      for (let i = 0; i < 6; i++) {
        const at = Math.sin(clock * (0.34 + i * 0.07) + i * 2.3) * 0.86;
        const wide = 0.05 + 0.05 * (0.5 + 0.5 * Math.sin(clock * 1.1 + i * 1.9));
        const w0 = s.half;
        const w1 = s.half + far * s.tan;
        ctx.globalAlpha = (0.13 + 0.09 * Math.sin(clock * 1.7 + i * 2.7)) * k;
        ctx.beginPath();
        ctx.moveTo(30, (at - wide) * w0);
        ctx.lineTo(far, (at - wide) * w1);
        ctx.lineTo(far, (at + wide) * w1);
        ctx.lineTo(30, (at + wide) * w0);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }
  // 등실에서 물 위의 띠까지 내려오는 빛살
  function drawShaft(s, a, k) {
    const c = Math.cos(a);
    const n = Math.sin(a);
    const far = s.reach * 0.92;
    const w = (s.half + far * s.tan) * 0.86;
    const lx = SEA_HOME.x;
    const ly = SEA_HOME.y - TX_LAMP;
    const x0 = SEA_HOME.x + c * far - n * w;
    const y0 = SEA_HOME.y + n * far + c * w;
    const x1 = SEA_HOME.x + c * far + n * w;
    const y1 = SEA_HOME.y + n * far - c * w;
    const fill = ctx.createLinearGradient(lx, ly, SEA_HOME.x + c * far, SEA_HOME.y + n * far);
    fill.addColorStop(0, s.hot ? 'rgba(255,186,80,0.62)' : 'rgba(255,222,150,0.56)');
    fill.addColorStop(0.3, s.hot ? 'rgba(255,170,64,0.26)' : 'rgba(255,206,120,0.2)');
    fill.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = fill;
    for (const [q, alpha] of [[1, 0.5], [0.5, 0.6]]) {
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      ctx.globalAlpha = alpha * k;
      ctx.beginPath();
      ctx.moveTo(lx - n * 7 * q, ly + c * 7 * q);
      ctx.lineTo(mx + (x0 - mx) * q, my + (y0 - my) * q);
      ctx.lineTo(mx + (x1 - mx) * q, my + (y1 - my) * q);
      ctx.lineTo(lx + n * 7 * q, ly - c * 7 * q);
      ctx.closePath();
      ctx.fill();
    }
  }
  // 등대가 꺼지는 순간: 두 번 껌뻑이고 나간다(그 전까지는 1)
  const TX_OUT = [[0.07, 1], [0.15, 0.12], [0.27, 0.85], [0.35, 0.08], [0.42, 0.45], [0.5, 0.05]];
  function lampLeft() {
    if (outAt < 0) return 1;
    const step = TX_OUT.find(([until]) => clock - outAt < until);
    return step ? step[1] : 0;
  }
  const beamK = (s, level) => s.on * s.dim * (0.45 + 0.55 * level) * (s.dim < 0.95 ? 0.92 + 0.08 * Math.sin(clock * 21) : 1) * lampLeft();
  function drawBeam(state, level) {
    const s = beamShape(state);
    const k = beamK(s, level);
    if (k <= 0.02) return;
    ctx.globalCompositeOperation = 'screen';
    if (spinning > 0 && spinning < 1) for (let i = 1; i <= 5; i++) drawRay(s, s.a - i * 0.17 * Math.sin(spinning * Math.PI), k * (1 - i / 6) * 0.8, false); // 바다를 쓸고 지나간 자국
    drawRay(s, s.a, k, true);
    drawShaft(s, s.a, k);
    if (state.voyage.parts.mirror) {
      const back = { ...s, reach: s.reach * 0.72 };
      drawRay(back, s.a + Math.PI, k * 0.72, true);
      drawShaft(back, s.a + Math.PI, k * 0.6);
    }
    // 등실의 눈부신 불
    const x = SEA_HOME.x;
    const y = SEA_HOME.y - TX_LAMP;
    const r = (34 + 5 * Math.sin(clock * 5)) * (s.hot ? 1.5 : 1);
    ctx.globalAlpha = 0.85 * k;
    ctx.drawImage(glowSprite(s.hot ? '#ffc24a' : '#ffeec0'), x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 0.7 * k;
    ctx.fillStyle = '#fffdf0';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(s.a);
    ctx.beginPath();
    ctx.moveTo(-26, 0); ctx.quadraticCurveTo(0, -5.4, 60, 0); ctx.quadraticCurveTo(0, 5.4, -26, 0);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  function addLights(lighting, state, level) {
    const s = beamShape(state);
    const lamp = lampLeft();
    const k = s.on * s.dim * (0.5 + 0.5 * level) * lamp;
    lighting.add(SHELL_X, SHELL_Y, 178, 0.9 * (0.6 + 0.4 * level) * (0.35 + 0.65 * lamp), '#ffdca0', 0.12 * lamp);
    if (k <= 0.02) return;
    lighting.addBeam(SEA_HOME.x, SEA_HOME.y, s.a, s.from, s.reach, s.half, s.tan, k);
    if (state.voyage.parts.mirror) lighting.addBeam(SEA_HOME.x, SEA_HOME.y, s.a + Math.PI, s.from, s.reach * 0.72, s.half, s.tan, k * 0.8);
    if (spinning > 0 && spinning < 1) lighting.add(SEA_HOME.x, SEA_HOME.y, 330, 0.6 * Math.sin(spinning * Math.PI), '#fff0c0', 0.12);
  }

  return { reset, handle, cheer, update, drawUnder, drawDawn, headItem, drawHead, behindHead, mouth, drawLamp, drawBeam, addLights, warm, warmStage };
}
