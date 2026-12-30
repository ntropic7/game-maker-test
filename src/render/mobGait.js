// 몹 한 마리의 지금 몸짓: 걸음의 몇째 장인가, 어느 쪽을 보나, 몸이 얼마나 기울고 밀리나.
// 전에는 시계로만 장을 넘겨 빠른 몹은 발이 땅에서 미끄러지고, 오르내릴 때도 옆모습 그대로 밀려다녔다(오너 테스트 #9: 그림이 그냥 좌우로 상하로 움직이는 것 같다).
// 몸(조명 아래)과 눈(조명 위)을 따로 그리므로 한 프레임에 한 번만 셈해 둘이 나눠 쓴다. 게임 상태는 읽기만 한다.
import { SHORE_MOBS } from '../core/config.js';
import { TAU } from '../core/math.js';
import { gaitSpeed } from './gait.js';
import { MB_STEPS, mbHopSlip } from './mobArt.js';
import { vxHitState } from './vfxArt.js';

// 자세마다 하나. stride = 한 바퀴에 나아가는 거리(그림에서 디딘 발이 뒤로 밀리는 길이로 잰 값), most = 1초에 도는 바퀴의 한도, hz = 시계로 도는 빠르기
const MG_STEP = Object.freeze({
  moth: [{ hz: 3 }],
  biter: [{ stride: 32, most: 3.2 }, { hz: 1.4 }, { stride: 88, most: 3.6 }],
  lump: [{ stride: 46, most: 1.25 }, { hz: 0.8 }],
  gnawer: [{ stride: 25, most: 2.2 }, { hz: 1.5 }],
  burr: [{ stride: 18, most: 5 }, { hz: 0.8 }, { hz: 0.8 }],
  apple: [{ stride: 40, most: 1.9 }],
  worm: [{ stride: 34, most: 3.6 }],
  owl: [{ hz: 1.5 }, { hz: 2.4 }, { hz: 2 }], // 1 = 노리는 중, 2 = 주민을 물고 난다(그림은 같다)
  spider: [{ stride: 30, most: 2.8 }, { hz: 0.7 }, { hz: 0.7 }],
  spiderling: [{ stride: 25, most: 4.6 }],
  wisp: [{ hz: 1.5 }, { hz: 2.4 }],
  boar: [{ stride: 34, most: 2.8 }, { hz: 0.9 }, { stride: 100, most: 3.6 }, { hz: 0.6 }],
  hopper: [{ hz: 1.1 }, { hz: 0.6 }, { hz: 3.4 }], // 앉기 · 웅크리기 · 뛰기
  bat: [{ hz: 3.1 }],
  starbug: [{ stride: 27, most: 2.6 }, { hz: 1.3 }],
  spiderEgg: [{ hz: 0.8 }, { hz: 2 }],
  // v0.33 갯마을(짱뚱어의 튀기와 해파리의 갓은 판의 시각에 맞춘다: 아래 mgBeat)
  crab: [{ stride: 27, most: 3.4 }],
  fish: [{ hz: 2.2 }],
  skipper: [{ hz: 1.6 }, { hz: 1.6 }, { stride: 80, most: 3.6 }],
  hermit: [{ stride: 40, most: 1.4 }, { hz: 0.9 }],
  starfish: [{ stride: 26, most: 2 }, { hz: 1.5 }],
  clam: [{ hz: 0.5 }, { hz: 1 }, { hz: 0.9 }],
  gull: [{ hz: 1.3 }, { hz: 2.2 }, { hz: 1.8 }],
  octo: [{ stride: 34, most: 2 }, { hz: 0.8 }, { hz: 1.2 }],
  jelly: [{ hz: 0.54 }, { hz: 3 }, { hz: 0.5 }],
  mantis: [{ stride: 30, most: 2.8 }, { hz: 0.9 }, { stride: 96, most: 3.6 }, { hz: 0.6 }],
});
// 규칙이 정한 박자를 그림이 그대로 따라야 하는 몹: 튀어 오른 그림일 때 앞으로 나아가고, 갓을 오므릴 때 쭉 미끄러진다
const mgBeat = Object.freeze({
  skipper: (e, pose) => (pose === 0 ? mgState / SHORE_MOBS.skipper.hop + (e.phase || 0) : -1),
  jelly: (e, pose) => (pose === 0 ? (mgState * 3.4 + (e.id || 0)) / TAU + 0.5 : -1),
});
// 옆모습 몹은 오르내릴 때 머리를 가는 쪽으로 숙이거나 든다(가는 각도의 몫). 달려들 때는 더 크게 튼다
const MG_PITCH = Object.freeze({ biter: 0.34, boar: 0.3, gnawer: 0.3, worm: 0.36, hopper: 0.3, starbug: 0.2, skipper: 0.3, mantis: 0.24 });
const MG_CHARGE = Object.freeze({ biter: 0.62, boar: 0.5, skipper: 0.62, mantis: 0.44 });
// 앞모습 몹은 가는 쪽으로 몸을 기울인다
const MG_BANK = Object.freeze({ moth: 0.2, wisp: 0.16, owl: 0.2, spider: 0.05, spiderling: 0.12, burr: 0.08, bat: 0.2, crab: 0.05, fish: 0.05, starfish: 0.1, gull: 0.18, octo: 0.06, jelly: 0.22 });
// 맞는 순간 밀리고 눌리는 정도(가벼운 몹은 크게, 무거운 몹은 조금)
const MG_LIGHT = Object.freeze({ moth: 1.15, biter: 0.8, lump: 0.4, gnawer: 0.9, burr: 0.75, apple: 0.8, worm: 1, owl: 0.7, spider: 0.6, spiderling: 1.2, wisp: 1, boar: 0.5, hopper: 1, bat: 1.2, starbug: 0.6, spiderEgg: 0.5, crab: 1.1, fish: 1, skipper: 0.9, hermit: 0.35, starfish: 0.9, clam: 0.3, gull: 0.7, octo: 0.7, jelly: 1, mantis: 0.45 });
const MG_FLIP = 0.12; // 돌아서는 데 걸리는 시간
const MG_HOLD = 0.28; // 돌아선 뒤 이만큼은 다시 돌아서지 않는다(코어의 facing은 나와 거의 같은 세로줄에 서면 프레임마다 뒤집힌다)
const mgClamp = (v, m) => (v > m ? m : v < -m ? -m : v);
let mgState = 0; // 판의 시각: 떠오름(enemy.tossAt)은 화면 시계가 아니라 판의 시각으로 적힌다
export const mobTime = t => { mgState = t; };

// 돌려주는 것: step = 굽는 장 번호, f = 그 장의 자리(0~8), p = 돈 바퀴 수, dir = 보는 쪽, wide = 돌아설 때의 몸 너비,
// tilt = 기울기(보는 쪽 기준, +는 머리를 숙임), ox · oy = 그리는 자리의 밀림, tall = 서 있을 때의 숨, thud = 이번 프레임에 발을 쿵 디뎠다
export function mobPose(e, kind, pose, want, now, frozen, size = 1) {
  const g = gaitSpeed(e, now);
  if (g.at === now) return g;
  const dt = g.at === undefined ? 0 : Math.min(0.1, now - g.at);
  g.at = now;
  if (g.dir === undefined) {
    g.dir = want;
    g.turned = -9;
    g.sway = 0;
    g.tilt = 0;
  }
  const steps = MB_STEPS[kind];
  const list = MG_STEP[kind];
  const s = list[pose < list.length ? pose : 0];
  const before = g.p;
  // 맞아서 뒤로 밀리는 동안은 걷지 않는다: 다리를 멈추고 고개가 살짝 들린다
  const shoved = g.v > 60 && g.dx * want < -30 && pose !== 2;
  if (!frozen) {
    if (s.stride) {
      const turn = (shoved ? 0 : g.step) / (s.stride * size);
      const cap = s.most * dt;
      g.p += turn > cap ? cap + (turn - cap) * 0.3 : turn;
    } else g.p += s.hz * dt;
    const beat = mgBeat[kind] ? mgBeat[kind](e, pose) : -1;
    if (beat >= 0) g.p = beat;
    if (want !== g.dir && now - g.turned > MG_HOLD) {
      g.dir = want;
      g.turned = now;
    }
  }
  g.step = 0;
  const lap = g.p - Math.floor(g.p);
  g.frame = Math.floor(lap * steps) % steps;
  g.f = (g.frame * 8) / steps;
  const k = (now - g.turned) / MG_FLIP;
  g.wide = k < 1 ? 0.35 + 0.65 * k : 1;
  const go = Math.min(1, g.v / 36); // 서 있으면 0, 걸으면 1
  let tilt = 0;
  if (MG_PITCH[kind]) {
    const charge = pose === 2 && MG_CHARGE[kind];
    tilt = shoved ? -0.16 : mgClamp(Math.atan2(g.dy, Math.abs(g.dx) + 10) * (charge || MG_PITCH[kind]), charge ? 0.72 : 0.34) * go;
    if ((kind === 'boar' || kind === 'mantis') && pose === 1 && typeof e.angle === 'number') tilt = mgClamp(Math.atan2(Math.sin(e.angle), Math.abs(Math.cos(e.angle)) + 0.2) * 0.4, 0.5);
  } else if (MG_BANK[kind]) tilt = (g.dx / (g.v + 14)) * MG_BANK[kind] * g.dir;
  g.sway += (tilt - g.sway) * Math.min(1, dt * 11);
  g.tilt = g.sway;
  g.ox = 0;
  g.oy = 0;
  g.thud = false;
  g.tall = frozen ? 1 : 1 + Math.sin(now * 3.2 + (e.id || 0)) * 0.024 * (1 - go);
  if (kind === 'moth') {
    // 곧은 줄로 밀려오지 않게 저마다 조금씩 비틀거린다
    const id = e.id || 0;
    if (!frozen) {
      g.ox = Math.sin(now * 2.3 + id * 1.7) * 2.6 * size;
      g.oy = Math.sin(now * 1.9 + id * 2.9) * 2 * size;
    }
  } else if (kind === 'apple' || (kind === 'lump' && pose === 0)) {
    // 디딘 동안은 그 자리에 붙어 있다가, 뜬 동안(발을 든 동안) 나아간다
    const slip = mbHopSlip(kind, lap) * s.stride * size * Math.min(1, g.v / 24);
    if (g.v > 1) {
      g.ox = (g.dx / g.v) * slip;
      g.oy = (g.dy / g.v) * slip;
    }
    // 쿵: 사과는 내려앉는 순간(0.84), 잿덩이는 두 발이 번갈아 닿는 순간(0.34 · 0.84)
    const was = before - Math.floor(before);
    g.thud = (was < 0.84 && lap >= 0.84) || (kind === 'lump' && was < 0.34 && lap >= 0.34);
    g.foot = kind === 'lump' ? (lap < 0.5 ? -1 : 1) : 0;
  }
  // 고래 · 방망이 · 토네이도에 떠오른 몹: 몸이 솟으며 한 바퀴 돌고 떨어진다(그림자는 castFx가 땅에 그린다)
  g.up = 0;
  if (e.tossAt !== undefined) {
    const k = (mgState - e.tossAt) / e.tossFor;
    if (k > 0 && k < 1) {
      const spin = ((e.id || 0) % 2 ? 1 : -1) * k * k * (3 - 2 * k) * (e.tossH > 26 ? TAU : 0.7 * Math.sin(k * Math.PI));
      // 그림은 발밑을 축으로 돈다: 몸 한가운데를 축으로 도는 것처럼 되돌려 놓는다
      const mid = (e.radius || 14) * 0.95;
      g.up = e.tossH * 4 * k * (1 - k) + mid * (1 - Math.cos(spin));
      g.oy -= g.up;
      g.ox -= mid * Math.sin(spin) * g.dir;
      g.tilt += spin;
    }
  }
  const hit = vxHitState(e, now);
  if (hit.push > 0.02 && !frozen) {
    // 맞은 쪽으로 밀리며 납작 눌렸다가 되튕긴다. 가벼운 몹은 크게, 무거운 몹은 조금
    const light = MG_LIGHT[kind] || 0.8;
    const q = hit.push * light;
    const bend = hit.bend * light;
    g.ox += hit.kx * 11 * q * size;
    g.oy += hit.ky * 7 * q * size;
    g.tilt += hit.kx * g.dir * 0.42 * q; // 앞에서 맞으면 고개가 젖혀지고, 뒤에서 맞으면 앞으로 숙는다
    g.wide *= 1 + 0.32 * bend;
    g.tall *= 1 - 0.27 * bend;
  }
  return g;
}
// 날갯짓에 맞춘 오르내림(-1~1): 내리칠 때 솟는다
export const mobFlap = f => Math.sin((f / 8) * TAU - 0.9);
