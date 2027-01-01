// v0.38 바다를 건너는 밤의 "땅": 바다 한 장(voyageSea.js)이 화면을 채우고 거북이 나아가는 만큼 흘러온다. 구간이 바뀌면 물빛이 섞이며 넘어간다.
// v0.39 단계마다 물빛이 다르다(voyageSea.js SEA_STEPS): tone = 구간.단계
// world.js와 같은 약속: { props, houses, paths, ready(until), dress(단계), drop(), drawGround(target, camera) } + sail(state, dt, dawned)
import { clamp } from '../core/math.js';
import { SEA_DRIFT, createSea, seaDrop, seaKey, seaLeg, seaWarm } from './voyageSea.js';
import { yardLeft, yardPump, yardWarmBoat } from './voyageBake.js';
import { heroSheetsReady } from './heroSheet.js';

// 다음에 올 수 있는 바다: 미리 굽는다
const VW_NEXT = Object.freeze({ shoal: ['reef', 'graves'], reef: ['fog', 'glow', 'abyss'], graves: ['fog', 'glow', 'abyss'], fog: ['whirl'], glow: ['whirl'], whirl: ['storm', 'reef', 'graves'], storm: ['abyss'], abyss: ['dawn'] });

// warm() = 거북 · 함지박 · 바다의 적처럼 판의 그림 쪽(voyageFx.js)이 굽는 것
export function buildVoyageWorld(warm = () => {}) {
  const sea = createSea();
  let step = 'calm';
  let tone = 'shoal';
  let from = null;
  let mix = 1;
  let clock = 0;
  let side = 0;
  let flow = 0;
  let drift = 0; // 새벽에는 판의 시계가 멈춘다: 물은 여기서 계속 흘린다(voyageFx.js와 같은 셈)
  let heave = 1;
  let rest = 0;
  let faces = false; // 주민 그림판이 다 읽힌 뒤에 판을 연다
  let asked = false;
  heroSheetsReady.then(() => { faces = true; });

  function ask() {
    if (asked) return;
    asked = true;
    yardWarmBoat(false);
    warm();
  }
  return {
    props: [],
    houses: [],
    paths: [],
    get tone() { return tone; },
    // 밤 소개 화면이 떠 있는 동안: 첫 바다와 거북
    ready(until = Infinity) {
      ask();
      while (seaWarm(seaKey('shoal', step))) if (performance.now() > until) return false;
      if (until === Infinity) return true; // 판이 바로 열리면 남은 그림은 판에서 조금씩 굽는다
      return faces && yardPump(until - performance.now()) === 0;
    },
    dress(id) { step = id || 'calm'; },
    drop() {},
    // 판이 열릴 때
    launch() {
      tone = seaKey('shoal', step);
      from = null;
      mix = 1;
      clock = side = flow = rest = drift = 0;
      heave = 1;
      ask();
    },
    sail(state, dt, dawned) {
      const { voyage } = state;
      if (!voyage) return;
      clock += dt;
      if (dawned) drift += dt * SEA_DRIFT;
      side = voyage.seaX;
      flow = voyage.seaY + drift;
      const { route } = voyage;
      const want = dawned ? 'dawn' : route && route.leg ? seaKey(route.leg, step) : tone; // 보스와 싸우는 동안은 그 앞의 바다 그대로
      if (want !== tone) {
        from = mix < 0.5 && from ? from : tone;
        tone = want;
        mix = 0;
      }
      if (mix < 1) {
        mix = Math.min(1, mix + dt / (dawned ? 2.6 : 3));
        if (mix >= 1) from = null;
      }
      const leg = seaLeg(tone);
      const rough = leg === 'storm' || step === 'wind' || (voyage.boss && voyage.boss.kind === 'imugi');
      heave += ((rough ? 1.7 : leg === 'whirl' || leg === 'abyss' ? 1.25 : 1) - heave) * Math.min(1, dt * 0.8);
      rest += dt;
      if (rest > 0.22) { // 한 번에 한 장만: 갈림길에 닿기 전에 두 바다가 다 구워진다
        rest = 0;
        const next = (VW_NEXT[leg] || []).map(id => seaKey(id, step));
        if (!next.some(seaWarm) && !from) seaDrop([tone, ...next]);
      }
    },
    drawGround(target, camera) {
      sea.draw(target, camera, { tone, from, mix: clamp(mix, 0, 1), side, flow, clock, heave });
    },
    left: yardLeft,
  };
}
