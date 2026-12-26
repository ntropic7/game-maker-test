// v0.28 「진화한 무기는 언제나 세진다」 약속(설계 docs/design/afterlight-v028-draft.md §5). 오너 테스트 #8 "진화했는데 무기가 더 약해진 것 같다"
// 재는 틀은 scripts/weapon-bench.mjs와 같은 함수다. 무기 × 속성 모든 짝을 떼나 보스 앞에서 한 번씩 재므로 씨앗 운이 조금 섞인다:
// 여기서는 약속(1.8배 · 1.5배)보다 조금 낮은 선으로 지키고, 수치를 고칠 때는 틀을 여러 씨앗으로 직접 돌려 약속을 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { benchRun } from '../../scripts/weapon-bench.mjs';
import { FUSE_SPEC, KIT_ELEMENTS, KIT_WEAPONS } from '../../src/core/kit.js';

const FIVE = 1.6; // 5단계 무기보다
const BOTH = 1.25; // 5단계 무기 + 따로 든 3단계 속성보다
// 보스 앞은 과녁이 하나라 운을 많이 탄다(지뢰 · 허수아비는 몇 초에 한 번 친다): 가벼운 대신 길게, 씨앗 셋으로 잰다
// 떼 앞도 씨앗 둘(v0.31): 팽이처럼 혼자 떠도는 무기는 씨앗 하나로는 떼를 벗어난 판이 걸리기도 한다
const PLAN = { swarm: { seeds: [1, 4], seconds: 9, hp: 1500 }, boss: { seeds: [3, 4, 5], seconds: 18 } };
const run = (weapon, mode, extra) => {
  const { seeds, ...rest } = PLAN[mode];
  let sum = 0;
  for (const seed of seeds) {
    const out = benchRun({ weapon, mode, seed, ...rest, ...extra });
    sum += (out.weapon + out.element) / seeds.length;
  }
  return sum;
};

for (const [n, def] of KIT_WEAPONS.entries()) {
  test(`${def.name}: 어떤 속성과 합쳐도 5단계의 ${FIVE}배, 따로 들었을 때의 ${BOTH}배를 넘는다`, () => {
    const five = { swarm: run(def.id, 'swarm'), boss: run(def.id, 'boss') };
    assert.ok(five.swarm > 0 && five.boss > 0, `${def.id} 5단계: 떼 ${five.swarm} · 보스 ${five.boss}`);
    const gains = [];
    KIT_ELEMENTS.forEach((el, k) => {
      const mode = (n + k) % 2 ? 'boss' : 'swarm';
      const fused = run(def.id, mode, { fused: el.id });
      const both = run(def.id, mode, { element: el.id });
      const text = `${el.name} ${def.name}(${mode === 'boss' ? '보스' : '떼'}): 5단계의 ${(fused / five[mode]).toFixed(2)}배 · 둘 다의 ${(fused / both).toFixed(2)}배`;
      assert.ok(fused >= five[mode] * FIVE && fused >= both * BOTH, text);
      if (mode === 'swarm') gains.push(fused / five.swarm);
    });
    // 진화 카드에 적는 "공격력 N배"(FUSE_SPEC.times)는 떼 앞에서 실제로 세지는 만큼이다
    const real = gains.sort((a, b) => a - b)[1];
    const told = FUSE_SPEC.times[def.id];
    assert.ok(real > told * 0.6 && real < told * 1.6, `${def.name}: 카드에는 ${told}배, 실제 ${real.toFixed(2)}배`);
  });
}

test('단계가 오를수록 세진다: 1 < 3 < 5단계(모든 무기, 떼 앞)', () => {
  for (const def of KIT_WEAPONS) {
    const [one, three, five] = [1, 3, 5].map(level => run(def.id, 'swarm', { level }));
    assert.ok(one > 0 && three > one * 1.15 && five > three * 1.15, `${def.name}: ${[one, three, five].map(Math.round).join(' → ')}`);
  }
});
