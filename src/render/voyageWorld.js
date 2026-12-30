// v0.35 항해하는 밤의 "땅": 바다 한 장(voyageSea.js)이 화면을 채우고 창과 함께 흐른다. 구간이 바뀌면 물빛이 섞이며 넘어간다.
// world.js와 같은 약속: { props, houses, paths, ready(until), dress(단계), drop(), drawGround(target, camera) } + sail(state, dt, dawned)
import { clamp } from '../core/math.js';
import { SEA_DRIFT, createSea, seaDrop, seaWarm } from './voyageSea.js';
import { yardLeft, yardPump, yardWarmFoe, yardWarmMine } from './voyageBake.js';
import { heroSheetsReady } from './heroSheet.js';

// 다음에 올 수 있는 바다: 미리 굽는다
const VW_NEXT = Object.freeze({ fleet: ['reef', 'graves'], reef: ['fog', 'glow', 'armada'], graves: ['fog', 'glow', 'armada'], fog: ['whirl'], glow: ['whirl'], whirl: ['storm', 'reef', 'graves'], storm: ['armada'], armada: ['storm', 'dawn'], dawn: [] });

export function buildVoyageWorld() {
  const sea = createSea();
  let tone = 'fleet';
  let from = null;
  let mix = 1;
  let clock = 0;
  let flow = 0;
  let drift = 0; // 새벽에는 판의 시계가 멈춘다: 물은 여기서 계속 흘린다(voyageFx.js와 같은 셈)
  let heave = 1;
  let rest = 0;
  let faces = false; // 우리 안의 사람 그림은 주민 그림판이 다 읽힌 뒤에 굽는다
  let asked = false;
  heroSheetsReady.then(() => { faces = true; });

  function ask() {
    if (asked) return;
    asked = true;
    yardWarmMine(0);
    yardWarmFoe('raft');
    yardWarmFoe('sloop');
    yardWarmFoe('powder');
    yardWarmMine(1);
  }
  return {
    props: [],
    houses: [],
    paths: [],
    get tone() { return tone; },
    // 밤 소개 화면이 떠 있는 동안: 첫 바다와 첫 배들
    ready(until = Infinity) {
      ask();
      while (seaWarm('fleet')) if (performance.now() > until) return false;
      if (until === Infinity) return true; // 판이 바로 열리면 남은 배는 판에서 조금씩 굽는다
      return faces && yardPump(until - performance.now()) === 0;
    },
    dress() {},
    drop() {},
    // 판이 열릴 때
    launch() {
      tone = 'fleet';
      from = null;
      mix = 1;
      clock = flow = rest = drift = 0;
      heave = 1;
      ask();
    },
    sail(state, dt, dawned) {
      const { voyage } = state;
      if (!voyage) return;
      clock += dt;
      if (dawned) drift += dt * SEA_DRIFT;
      flow = voyage.flow + drift;
      const { route } = voyage;
      const want = dawned ? 'dawn' : voyage.boss && voyage.boss.kind === 'imugi' ? 'storm' : (route && route.leg) || tone;
      if (want !== tone) {
        from = mix < 0.5 && from ? from : tone;
        tone = want;
        mix = 0;
      }
      if (mix < 1) {
        mix = Math.min(1, mix + dt / (dawned ? 2.6 : 3));
        if (mix >= 1) from = null;
      }
      heave += ((tone === 'storm' ? 1.7 : tone === 'whirl' ? 1.25 : 1) - heave) * Math.min(1, dt * 0.8);
      rest += dt;
      if (rest > 0.22) { // 한 번에 한 장만: 갈림길에 닿기 전에 두 바다가 다 구워진다
        rest = 0;
        const next = VW_NEXT[tone] || [];
        if (!next.some(seaWarm) && !from) seaDrop([tone, ...next]);
      }
    },
    drawGround(target, camera) {
      sea.draw(target, camera, { tone, from, mix: clamp(mix, 0, 1), flow, clock, heave });
    },
    left: yardLeft,
  };
}
