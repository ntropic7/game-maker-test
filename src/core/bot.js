// 밸런스·완주 검증용 봇. 사람처럼 이동 벡터 하나만 출력하고 카드는 정해진 규칙으로 고른다.
// 전략 매개변수: bankAt(몇 명 모이면 맡기나), lure(적을 끌고 갈 때까지 기다리나), useStones(보스를 돌등에 박게 하나),
// weapons(false면 v0.18 무기 카드를 고르지 않는 대조군), noWeapons(['iceField', …] 그 무기만 고르지 않는 탐침).
// 봇 결과는 완주 가능성과 균형의 근거일 뿐 재미의 증거가 아니다.
import { BOSS, PLAYER, HEAT, ENEMIES, THREAD, BUILDER, WEAVER, MIDBOSS, INFUSION } from './config.js';
import { dist2 } from './math.js';
import { lineMax, goldThresholds, lighthouseRecharge } from './run.js';
import { burstRadius, countK } from './lighthouse.js';
import { routeTarget, sideOf, blocked } from './terrain.js';
import { itemsOn, gearMult } from './items.js';
import { fireTowerHud } from './legend.js';
import { KIT_ELEMENT_BY_ID, KIT_WEAPONS } from './kit.js';
import { stepInfo } from './difficulty.js';
import { arcAt, inGap } from './bossMoves.js';

export const STRATEGIES = Object.freeze({
  timid: { bankAt: 2, lure: 0, useStones: false },
  // v0.19 좋은 봇(balanced·greedy·threadLoop·builder)은 주민을 매단 부엉이를 따라잡을 수 있으면 쫓는다(owlChase, botChaseOwl)
  balanced: { bankAt: 5, lure: 0, useStones: true, owlChase: true },
  greedy: { bankAt: 10, lure: 0, useStones: true, owlChase: true },
  charged: { bankAt: 5, lure: 0, waitCharge: true, useStones: true },
  // 유인: 줄 6명 이상 + 등대 폭발 반경 안 적 K가 문턱 이상일 때만 들어간다(금빛 귀환 측정·검증용).
  lure: { bankAt: 6, lure: 0, lureK: 12, waitCharge: true, useStones: true },
  // 나루 0단계 측정용: 건널 곳 고르기만 다르다(7명 모이면 바로 맡김).
  pontoonOnly: { bankAt: 7, lure: 0, useStones: true, crossing: 'pontoon' },
  stoneOnly: { bankAt: 7, lure: 0, useStones: true, crossing: 'stone' },
  mixed: { bankAt: 7, lure: 0, useStones: true, crossing: 'mixed' },
  // v0.15 실험 봇(QA). 실험 판에는 자동 사격이 없다. 모두 연습 무리를 먼저 하고 bankAt은 같다(6). 동작은 아래 EXPERIMENT_BOTS.
  // threadNaive는 실험을 끈 판(baseline-bank6)에서는 balanced 이동 + bankAt 6 그대로다(짝 대조군).
  threadLoop: { bankAt: 6, lure: 0, useStones: true, mode: 'threadLoop', owlChase: true },
  threadNaive: { bankAt: 6, lure: 0, useStones: true, mode: 'threadNaive' },
  grazeRelease: { bankAt: 6, lure: 0, useStones: true, mode: 'grazeRelease' },
  grazeNaive: { bankAt: 6, lure: 0, useStones: true, mode: 'grazeNaive' },
  // 참는 스침: 열기 80(또는 심지 점수 20)까지 참고, 위협 떼기도 열기 50부터(그 아래에서 맞으면 방패가 열기를 대신 잃는다).
  grazePatient: { bankAt: 6, lure: 0, useStones: true, mode: 'grazeRelease', hotAt: 80, threatAt: 50, scoreAt: 20 },
  // v0.18 도담(설치, experiment 'builder') 봇. builder = 닻 둘레를 작게 돌며 포탑을 모으고 적을 포탑 사이로 끌고 다닌다(아래 builderBot).
  // builderNaive = balanced 이동 그대로(배치를 생각하지 않는 대조군). 둘 다 bankAt 6.
  builder: { bankAt: 6, lure: 0, useStones: true, mode: 'builder', anchorLH: 320, owlChase: true },
  builderNaive: { bankAt: 6, lure: 0, useStones: true, mode: 'builderNaive' },
});

// 몇 명부터 맡기러 가나. v0.32 단계가 오르면 더 많이 데려와야 하트가 찬다(STAGE_STEPS healMin, 5단계 0 = 안 찬다):
// 다쳤으면 그 수를 채워서 가고, 모자라면 위급해도 서두르지 않는다(가 봐야 차지 않는다). 새벽이 구조 목표에 막혀 있으면 1명부터
function bankPlan(state, base, n) {
  const { player } = state;
  const healMin = stepInfo(state).healMin || 0;
  return {
    at: state.dawnBlocked ? 1 : Math.min(Math.max(base, player.hearts < player.maxHearts ? healMin : 0), lineMax(state)),
    urgent: n > 0 && player.hearts <= 2 && healMin > 0 && (healMin <= 3 || n >= healMin),
  };
}

// 나루: 등대 둘레를 맴도는 목표가 강 쪽으로 넘어가면 등대 쪽 기슭 안으로 당긴다(맴돌기 전용).
function bankSide(state, goal, lighthouse) {
  if (!state.terrain || sideOf(state, goal.y) === sideOf(state, lighthouse.y)) return goal;
  return { x: goal.x, y: lighthouse.y < state.terrain.top ? state.terrain.top - 40 : state.terrain.bottom + 40 };
}

// ───────── v0.20 나루 길 찾기(Core-N, 최소): 모든 봇이 강 건너 목표로 갈 때 다리를 거친다 ─────────
// 과수원(지형 없음)에서는 목표를 그대로 돌려준다(기존 봇 동작 불변).
// 목표(goal)가 피오와 다른 기슭이면 건널 곳 경유점을 돌려준다(기본 이동과 같은 규칙: 다리 위에서는 고른 다리를 지킨다).
function botRoute(state, memory, strategy, goal) {
  const { player } = state;
  if (!state.terrain || sideOf(state, goal.y) === sideOf(state, player.y)) return goal;
  memory.crossing = sideOf(state, player.y) === 'river' && memory.crossing ? memory.crossing : pickCrossing(state, strategy || {});
  return routeTarget(state, player, goal.x, goal.y, 'person', memory.crossing);
}

// (x, y)로 가는 단위 방향(나루면 다리 경유점 쪽)
function botAimAt(state, memory, strategy, x, y) {
  const goal = botRoute(state, memory, strategy, { x, y });
  return unit(goal.x - state.player.x, goal.y - state.player.y);
}

// 나루: 둘레를 도는 중심(cx, cy)을 피오가 선 기슭 안(물가에서 r + 20)으로 당긴다(강 쪽으로 도는 고리는 물에 막혀 닫히지 않는다)
function botKeepBank(state, cx, cy, r) {
  const terrain = state.terrain;
  if (!terrain) return { cx, cy };
  const side = sideOf(state, state.player.y);
  if (side === 'north') return { cx, cy: Math.min(cy, terrain.top - r - 20) };
  if (side === 'south') return { cx, cy: Math.max(cy, terrain.bottom + r + 20) };
  return { cx, cy };
}

// 나루: 피오가 다리 위나 다리 입구(다리 폭 ±30, 앞뒤 60) 곁인가. 도담 봇은 여기서 막힌 설치 비켜서기를 하지 않는다
// (길목에 세운 포탑에 밀려 다리를 영영 못 건너고 제자리에서 떨던 봇: 1919시드 570초)
function botNearCrossing(state) {
  const terrain = state.terrain;
  if (!terrain) return false;
  const { player } = state;
  return terrain.crossings.some(c => player.x > c.x - 30 && player.x < c.x + c.w + 30 && player.y > c.y - 60 && player.y < c.y + c.h + 60);
}

// 나루: (cx, cy) 둘레 반지름 r 고리가 강 띠(물가 6 여유)에 걸리는가
function botRingWet(state, cx, cy, r) {
  const terrain = state.terrain;
  return Boolean(terrain) && cy + r > terrain.top - 6 && cy - r < terrain.bottom + 6;
}

// 해오라기전(나루, 돌등을 쓰는 좋은 봇): 강을 등지고 등대 쪽 물가에 선다. 해오라기가 피오 쪽으로 내리꽂으면 끝점이 강에 떨어져 3초 젖는다.
// 다리 앞(±45)은 비킨다(다리 위 끝점은 마른 땅).
function botHeronSpot(state) {
  const terrain = state.terrain;
  const { player, world } = state;
  let gx = Math.max(70, Math.min(world.width - 70, player.x));
  for (const c of terrain.crossings) if (gx > c.x - 45 && gx < c.x + c.w + 45) gx = gx < c.cx ? c.x - 45 : c.x + c.w + 45;
  return { x: gx, y: state.lighthouse.y > terrain.bottom ? terrain.bottom + 22 : terrain.top - 22 };
}

// 나루에서 강 건너 목표로 갈 때 쓸 건널 곳. mixed: 꼬리 가까이 꼬리물이가 2마리 이상이면 배다리, 아니면 돌다리.
function pickCrossing(state, strategy) {
  const crossings = state.terrain.crossings.filter(item => item.open);
  const byId = id => crossings.find(item => item.id === id) || null;
  if (strategy.crossing === 'pontoon' || strategy.crossing === 'stone') return byId(strategy.crossing);
  if (strategy.crossing === 'mixed') {
    const tail = state.line[state.line.length - 1] || state.player;
    const threats = state.enemies.filter(enemy => enemy.kind === 'biter' && !enemy.dead && (enemy.x - tail.x) ** 2 + (enemy.y - tail.y) ** 2 < 160 * 160).length;
    return byId(threats >= 2 ? 'pontoon' : 'stone');
  }
  return null; // 가장 가까운 곳
}


function norm(x, y) {
  const length = Math.hypot(x, y);
  return length < 1e-6 ? { x: 0, y: 0 } : { x: x / length, y: y / length };
}

export function createBot(strategy = STRATEGIES.balanced) {
  const memory = { wanderAngle: 0 };
  return {
    strategy,
    memory, // QA 계측용(실험 봇의 판 안 기록)
    input(state) {
      const dir = baseInput(state);
      // v0.19 등대 지키기: 빛갉이가 붙어 등대가 위험하면 모든 봇이 등대로 가서 떼어 낸다(botGuardBeacon, QA가 나중에 다듬는다)
      const guard = botGuardBeacon(state, memory);
      memory.errand = Boolean(guard); // 목표가 baseInput과 다른 심부름(scripts/sharp-bot.mjs가 읽는다)
      if (guard) return guard;
      // (v0.22 껍데기 보스를 등대로 끌고 가기 botShellGoal·botShellSteer는 v0.23에서 껍데기와 함께 뺐다: 보스는 그냥 싸워서 잡는다)
      // v0.19 주민을 매단 부엉이 쫓기(좋은 봇만). 등대 지키기가 먼저다.
      const owl = botChaseOwl(state, memory, strategy);
      if (owl) memory.errand = true;
      if (owl) return owl;
      return strategy.mode ? EXPERIMENT_BOTS[strategy.mode](state, dir, memory, strategy) : dir;
    },
    pickCard(state) {
      return strategy.mode ? pickExperimentCard(state, strategy) : pickBaseCard(state);
    },
  };
  function baseInput(state) {
      const LH = state.lighthouse;
      if (state.lighthouse.pending) {
        // 맡기기가 시작되면 유인 대기 기록을 지운다.
        memory.lureSince = undefined;
        memory.lureGiveUp = false;
      }
      if (state.phase !== 'playing') return { x: 0, y: 0 };
      const { player } = state;
      let goal = null;
      const inLine = state.line.length;
      const nuriInLine = state.line.some(villager => villager.named === 'nuri');
      const boss = state.boss && state.boss.state !== 'dead' ? state.boss : null;

      if (nuriInLine || (state.tutorial.step === 'toLighthouse' && inLine)) {
        goal = LH;
      } else if (boss && boss.state !== 'enter' && strategy.useStones && boss.type === 'heron' && state.terrain) {
        // v0.20 해오라기전: 돌등 대신 강을 등지고 물가에 선다(botHeronSpot). 줄 3명 이상이고 충전이면 맡기러 간다.
        goal = botHeronSpot(state);
        if (inLine >= 3 && state.lighthouse.charge >= 1) goal = LH;
      } else if (boss && boss.state !== 'enter' && strategy.useStones) {
        // 보스와 나 사이에 돌등이 오도록, 보스 반대편 돌등 뒤에 선다.
        const stones = state.stones.filter(stone => !stone.broken);
        let best = null;
        let bestScore = Infinity;
        for (const stone of stones) {
          const dir = norm(stone.x - boss.x, stone.y - boss.y);
          const spot = { x: stone.x + dir.x * 70, y: stone.y + dir.y * 70 };
          const score = dist2(spot.x, spot.y, player.x, player.y);
          if (score < bestScore) { bestScore = score; best = spot; }
        }
        goal = best;
        if (inLine >= 3 && state.lighthouse.charge >= 1) goal = LH;
      }
      // v0.28 진화 준비: 줄이 비었어도 등대로 간다(보스가 돌진하는 동안은 위에서 고른 자리를 지킨다)
      if (!goal && state.draft && state.draft.readyAt !== null && !state.draft.skip) goal = LH;
      if (!goal) {
        // v0.22 머금기: 3명(INFUSION.minBank) 이상 모아 맡기는 쪽을 고른다(겁쟁이 bankAt 2도 3으로)
        // v0.22 QA 2차: 새벽이 구조 목표에 막혀 있으면(state.dawnBlocked: 장수풍뎅이가 쓰러졌는데 목표 미달) 1명이라도 맡긴다(머금기보다 새벽이 먼저)
        const plan = bankPlan(state, Math.max(strategy.bankAt, INFUSION.minBank), inLine);
        const wantBank = inLine >= plan.at || plan.urgent;
        if (wantBank) {
          const nearby = state.enemies.filter(enemy => dist2(enemy.x, enemy.y, player.x, player.y) < 200 * 200).length;
          let lureReady = !strategy.lure || nearby >= strategy.lure || player.hearts <= 2 || state.lighthouse.charge < 1;
          if (strategy.lureK && state.lighthouse.charge >= 1 && player.hearts > 2) {
            // 반경 안 적이 문턱에 차거나 20초를 기다렸으면 들어간다(무한 대기 방지).
            if (memory.lureSince === undefined) memory.lureSince = state.t;
            const k = countK(state, burstRadius(inLine));
            // 20초를 기다렸으면 맡길 때까지 계속 들어간다(타이머는 맡기기를 시작해야 지운다).
            if (state.t - memory.lureSince > 20) memory.lureGiveUp = true;
            lureReady = k >= Math.min(strategy.lureK, goldThresholds(state).k) || memory.lureGiveUp;
          }
          // v0.22 머금기: 충전된 맡기기만 무기에 빛을 싣는다. 충전 전이면 사람을 더 모으다가(줄이 가득 차거나 하트가 위급하면 바로)
          // 충전이 3초 안에 차면 등대 곁에서 기다린다. waitCharge 전략은 옛 규칙 그대로(늘 기다림).
          const soon = botChargeSoon(state);
          const full = inLine >= lineMax(state);
          const chargeReady = state.lighthouse.charge >= 1 || player.hearts <= 1 || (!strategy.waitCharge && full);
          if (lureReady && chargeReady) goal = LH;
          else if (!chargeReady && !strategy.waitCharge && !soon) {
            goal = null; // 충전까지 멀면 사람을 더 모은다(아래 길 잃은 주민 찾기)
          } else if (!chargeReady) {
            // 충전이 끝날 때까지 등대 밖에서 맴돈다.
            memory.wanderAngle += 0.025;
            goal = bankSide(state, { x: LH.x + Math.cos(memory.wanderAngle) * 190, y: LH.y + Math.sin(memory.wanderAngle) * 190 }, LH);
          }
          else {
            // 적을 모으려고 등대 근처를 맴돈다.
            memory.wanderAngle += 0.02;
            goal = bankSide(state, { x: LH.x + Math.cos(memory.wanderAngle) * 230, y: LH.y + Math.sin(memory.wanderAngle) * 230 }, LH);
          }
        }
      }
      if (!goal) {
        let best = null;
        let bestD = Infinity;
        for (const villager of state.lost) {
          if (villager.status === 'hiding' && !villager.canRejoin) continue;
          const weight = botVillagerWeight(villager);
          const d = dist2(villager.x, villager.y, player.x, player.y) * weight;
          if (d < bestD) { bestD = d; best = villager; }
        }
        goal = best || { x: LH.x + Math.cos(state.t * 0.4) * 260, y: LH.y + Math.sin(state.t * 0.4) * 260 };
      }

      // 나루: 목표가 강 건너편이면 건널 곳을 거친다.
      if (state.terrain && sideOf(state, goal.y) !== sideOf(state, player.y)) {
        memory.crossing = sideOf(state, player.y) === 'river' && memory.crossing ? memory.crossing : pickCrossing(state, strategy);
        goal = routeTarget(state, player, goal.x, goal.y, 'person', memory.crossing);
      }
      let dir = norm(goal.x - player.x, goal.y - player.y);
      // 위험 회피: 가까운 적, 예고 장판, 꼬리물이 돌진선, 보스 돌진 띠.
      let ax = 0;
      let ay = 0;
      for (const enemy of state.enemies) {
        if (BOT_HARMLESS.has(enemy.kind)) continue; // v0.19 빛갉이·부엉이는 닿아도 아프지 않다(중간 보스는 아래 botNightDanger)
        const d2 = dist2(enemy.x, enemy.y, player.x, player.y);
        if (d2 > 110 * 110) continue;
        const d = Math.sqrt(d2) || 1;
        const weight = enemy.kind === 'lump' ? 2.2 : 1;
        ax += ((player.x - enemy.x) / d) * (110 - d) / 110 * weight;
        ay += ((player.y - enemy.y) / d) * (110 - d) / 110 * weight;
      }
      const night = botNightDanger(state);
      ax += night.x;
      ay += night.y;
      for (const hazard of state.hazards) {
        if (hazard.resolved) continue;
        const d = Math.sqrt(dist2(hazard.x, hazard.y, player.x, player.y)) || 1;
        if (d < hazard.r + 40) {
          ax += ((player.x - hazard.x) / d) * 3;
          ay += ((player.y - hazard.y) / d) * 3;
        }
      }
      if (boss && (boss.state === 'telegraph' || boss.state === 'charge' || boss.state === 'plunge')) {
        // 돌진 띠의 수직 방향으로 비켜선다. v0.19(QA): 돌진하는 동안(charge)에도 비킨다. 예고 때만 비키면 돌진이 시작되는 순간
        // 목표(주민·등대) 쪽으로 다시 띠 안에 들어가 맞았다(보스전이 길어지자 timid 봇 죽음의 대부분이 돌진).
        // v0.20: 해오라기 내리꽂기(plunge)도 같다(물가에 서는 봇이 내리꽂는 동안 제자리로 돌아가 맞았다).
        const px = player.x - boss.x;
        const py = player.y - boss.y;
        const side = px * boss.dirY - py * boss.dirX > 0 ? 1 : -1;
        const along = px * boss.dirX + py * boss.dirY;
        const off = Math.abs(px * boss.dirY - py * boss.dirX);
        if (along > 0 && off < BOSS.chargeWidth) {
          ax += boss.dirY * side * 4;
          ay += -boss.dirX * side * 4;
        }
      }
      memory.goalDir = dir; // 실험 봇이 읽는다(기존 전략 동작은 그대로)
      memory.goalPoint = goal;
      memory.wantBank = Boolean(goal === LH);
      dir = norm(dir.x + ax * 0.9, dir.y + ay * 0.9);
      return dir;
  }
  function pickBaseCard(state) {
      const offer = state.cards.offer || [];
      // 선물 > 갈래 빛 > 넓은 등대 > 매듭 > 나머지 순(단순 고정 선호). v0.18 무기 카드는 그 앞(pickByPreference).
      const order = itemsOn(state) ? ITEM_ORDER : ['gift:bread', 'gift:cannon', 'gift:lullaby', 'split', 'wideLight', 'knot', 'echo', 'tailLantern', 'longLine', 'rest'];
      return pickByPreference(state, offer, order, strategy);
  }
}

// ───────── v0.18 카드 고르기: 무기 카드 ─────────
// 등급 순서: ① 금빛 창의 금빛 카드(진화·금빛 선물·금빛 심지, 예전처럼 맨 앞) ② 새 무기(아직 0단계인 무기 카드)
// ③ 가진 무기 올리기 ④ 기존 선호 순서(order, 목록에 없는 id는 이 등급 맨 앞 = 예전 규칙). 같은 등급 안에서는 제안 순서를 지킨다(안정 정렬).
// v0.17까지의 봇은 무기 카드 id가 선호 목록에 없어 indexOf −1로 "우연히" 맨 앞이었다. ②·③을 명시해 새 무기를 먼저, 그다음 올리기로 고정하고,
// 다올의 장판 카드처럼 목록에 없는 보통 카드보다 무기를 앞에 둔다. ④ 안의 상대 순서(대조군의 보통 카드 고르기)는 바뀌지 않는다.
// strategy.weapons === false(무기 대조군): 무기 카드는 맨 뒤(제안된 카드가 모두 무기일 때만 어쩔 수 없이 고른다).
// strategy.noWeapons = ['iceField', …]: 그 무기 카드만 맨 뒤(무기 하나를 빼고 재는 QA 탐침).
// v0.19 아이템 카드(Core-A): ⓪ 진화(금빛 창 맨 앞) ⓪.5 위급한 한 번 카드(하트 2 이하면 주먹밥, 등대 불빛 40% 이하면 수리)
// ①② 무기 ②.5 가진 무기의 진화 짝 장비(evoFor) ③ ITEM_ORDER ⑧ 그 밖의 한 번 카드. 모르는 id도 멈추지 않는다(③ 맨 앞 = 옛 규칙).
// v0.21(Core-W) 무기 5단계·전설: ⓪.8 새 전설(새 무기보다 먼저, 확실히 세다) ①.5 전설 올리기 ②.7 무기 4·5단계(지금 3·4단계).
// 진화가 5단계 + 짝 장비라서 4·5단계 올리기는 짝 장비(②.5) 뒤에 둔다(짝 장비를 먼저 모아 5단계에 바로 진화).
const GOLD_CARD_KINDS = new Set(['evolve', 'goldGift', 'wick']);
// (옛 카드의 상대 순서 갈래 빛 > 넓은 등대 > 매듭 > 메아리 > 꼬리 등불 > 긴 행렬 > 쉼은 그대로 두고 새 아이템을 끼운다)
const ITEM_ORDER = ['gift:bread', 'gift:cannon', 'gift:lullaby', 'gift:song', 'split', 'cannon', 'wideLight', 'flint', 'oil', 'bigEmber', 'bottle', 'boots', 'knot', 'sturdy', 'echo', 'tailLantern', 'brave', 'coat', 'bell', 'whistle', 'longLine', 'rice', 'pouch', 'firework', 'repair', 'rest'];
function cardTier(state, card, strategy) {
  if (GOLD_CARD_KINDS.has(card.kind)) return 0;
  if (card.kind === 'instant') {
    if (card.id === 'rice' && state.player.hearts <= 2) return 0.5;
    if (card.id === 'repair' && state.lighthouse.hp <= state.lighthouse.maxHp * 0.4) return 0.5;
    return 8;
  }
  if (card.weapon) {
    if (strategy && (strategy.weapons === false || (strategy.noWeapons && strategy.noWeapons.includes(card.id)))) return 9;
    const owned = state.cards.owned[card.id] || 0;
    if (card.legend) return owned === 0 ? 0.8 : 1.5;
    if (owned === 0) return 1;
    return owned >= 3 ? 2.7 : 2;
  }
  if (card.evoFor) return 2.5;
  return 3;
}
// v0.28 주워 쓰는 판: 진화를 되도록 빨리 여러 번 하는 사람처럼 고른다. 첫 무기와 진화 짝은 시드로 돌려 모두 고르게 시험한다.
// 진화 준비가 되는 카드 > 속성(키울 무기가 있을 때) > 가장 많이 키운 무기 > 새 무기(셋까지) > 진화한 무기 > 장비 · 마을
function kitTier(state, card) {
  if (card.fuse) return 0.2;
  const owned = state.cards.owned;
  const level = owned[card.id] || 0;
  if (card.cat === 'element') {
    const any = Object.keys(owned).some(id => owned[id] > 0 && KIT_ELEMENT_BY_ID[id]);
    return level ? 1 : any ? 2.4 : 1.1;
  }
  if (card.cat === 'weapon') {
    if (card.plus) return 2.1;
    const others = KIT_WEAPONS.filter(item => !item.signature && owned[item.id] > 0).length;
    return level ? 1.4 - level * 0.05 : others < 3 ? 1.5 : 2.6;
  }
  return 3;
}
export function pickByPreference(state, offer, order, strategy = {}) {
  if (offer[0]?.kind === 'fuse') return offer[(state.seed + state.draft.fusions.length) % offer.length].id;
  if (offer[0]?.start) return (offer.find(card => card.id === strategy.start) || offer[state.seed % offer.length]).id;
  // v0.27 진화 갈래 창: 시드와 무기로 갈라 두 갈래가 고르게 시험된다(strategy.form 'a' | 'b'면 그것만, { split: 'b', '*': 'a' }면 무기마다)
  if (offer[0]?.kind === 'form') {
    const { weapon } = offer[0].evo;
    const own = strategy.form && typeof strategy.form === 'object' ? strategy.form[weapon] || strategy.form['*'] : strategy.form;
    const want = own || ((state.seed + weapon.length) % 2 ? 'b' : 'a');
    return (offer.find(card => card.form === want) || offer[0]).id;
  }
  const ranked = offer.map((card, index) => ({ card, index, tier: card.kit && card.kind === 'card' && !card.legend && !(strategy.noWeapons && strategy.noWeapons.includes(card.id)) ? kitTier(state, card) : cardTier(state, card, strategy), pref: order.indexOf(card.id) }));
  ranked.sort((a, b) => a.tier - b.tier || a.pref - b.pref || a.index - b.index);
  return ranked[0]?.card.id;
}

// ───────── v0.15 실험 봇(QA 전용): 엄지가 무기 ─────────
// 실험 판에는 자동 사격이 없다. 적을 쓰러뜨리는 것은 엄지 동작(A 감기, B 떼기)과 등대 폭발뿐이다.
// 모든 실험 봇은 ① 연습 무리를 먼저 한다(A: 점선 원을 따라 돈다, B: 통로 입구 → 출구로 걷고 준비되면 뗀다).
// ② 그 뒤 전략대로 움직인다. naive 봇은 연습만 하고 동작을 일부러 쓰지 않는 대조군이다("동작이 꼭 필요한가"를 본다).
// 기존 전략의 동작은 바꾸지 않는다: createBot이 baseInput(balanced와 같은 이동)을 먼저 계산하고 mode가 있으면 아래 후처리를 얹는다.
// 봇은 "되는지·공정한지"를 재는 도구일 뿐 재미의 증거가 아니다.
const BOT_TAU = Math.PI * 2;
// 실험 봇 보통 카드 선호. 목록에 없는 id(금빛 창 카드)는 맨 앞(= 첫 장).
// v0.14 순서(선물 > 갈래 빛 > 넓은 등대 > 매듭 > 메아리 > 꼬리 등불 > 긴 행렬)를 그대로 두고 동작 강화 카드만 끼운다:
// threadNaive는 실험을 끈 판(대조군 baseline-bank6)에서도 이 순서로 고르므로, 기존 카드의 상대 순서가 바뀌면 대조군이 달라진다.
const PLAIN_ORDER = ['gift:bread', 'gift:cannon', 'gift:lullaby', 'split', 'threadSharp', 'heatFast', 'wideLight', 'threadLong', 'fuseLong', 'knot', 'echo', 'tailLantern', 'longLine', 'rest'];
// 보스 둘레를 도는 반지름: 보스는 피오가 70 안이면 걷지 않는다(제자리 보스를 감는다). 돌진 띠 판정(보스 반지름 + 10 = 56)보다 바깥.
const BOT_BOSS_ORBIT = 62;

// 변신 카드: 달팽이 감기가 나오면 그것, 그 밖에는 시드로 돌려 고른다(시드별로 변신이 고르게 나뉘어 비교할 수 있다).
// 보통 카드는 v0.18 무기 등급(새 무기 > 무기 올리기)을 먼저 보고 PLAIN_ORDER로 고른다(pickByPreference).
function pickExperimentCard(state, strategy = {}) {
  const offer = state.cards.offer || [];
  const xform = offer.filter(card => card.kind === 'xform');
  if (xform.length) {
    const spiral = xform.find(card => card.id === 'spiral');
    return (spiral || xform[state.seed % xform.length]).id;
  }
  return pickByPreference(state, offer, itemsOn(state) ? ITEM_ORDER : PLAIN_ORDER, strategy);
}

function unit(x, y) {
  const d = Math.hypot(x, y);
  return d < 1e-6 ? { x: 0, y: 0, d: 0 } : { x: x / d, y: y / d, d };
}

// 원 궤도 입력: (cx, cy) 둘레 반지름 r을 dir 방향(+1/−1)으로 돈다. 원에서 멀면 접선과 안쪽 성분을 섞어 나선으로 붙는다.
function botOrbit(state, cx, cy, r, dir) {
  const { player } = state;
  const rel = unit(player.x - cx, player.y - cy);
  if (rel.d < 1) return { x: 1, y: 0 };
  const radial = Math.max(-2.5, Math.min(2.5, (r - rel.d) / Math.max(12, r * 0.35)));
  const v = unit(-rel.y * dir + rel.x * radial, rel.x * dir + rel.y * radial);
  return { x: v.x, y: v.y };
}

// 띠 모양 위험(덮치는 꼬리물이·보스 돌진)에서 비켜서는 힘. 띠 안이면 띠의 옆쪽(지금 있는 쪽, 거의 한가운데면 side 쪽)으로 민다.
function botBandPush(player, ox, oy, dirX, dirY, length, width, weight, side) {
  const px = player.x - ox;
  const py = player.y - oy;
  const along = px * dirX + py * dirY;
  if (along < -24 || along > length + 24) return null;
  const nx = -dirY;
  const ny = dirX;
  const off = px * nx + py * ny;
  if (Math.abs(off) >= width) return null;
  const s = Math.abs(off) > 4 ? Math.sign(off) : side;
  const w = ((width - Math.abs(off)) / width) * weight + weight * 0.25;
  return { x: nx * s * w, y: ny * s * w };
}

// 실험 봇 공용 피하기. orbit({cx, cy, r, dir})이 있으면 그 고리 안쪽(중심에서 r − 12 안)의 나방·꼬리물이는 감을 몫이라 피하지 않는다.
// 바깥의 가까운 적(나방 mothRange · 꼬리물이 56 · 재덩이 92), 예고 장판(내려찍기·잿불), 덮치는 꼬리물이 선, 보스 돌진 띠를 피한다.
function botDanger(state, orbit = null, { mothRange = 46 } = {}) {
  const { player } = state;
  let ax = 0;
  let ay = 0;
  // 띠 위험에서 비켜설 쪽(띠 한가운데일 때): 고리를 도는 중이면 도는 방향, 아니면 +1
  const side = orbit && orbit.dir ? orbit.dir : 1;
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.practice || BOT_HARMLESS.has(enemy.kind)) continue;
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const d = Math.hypot(dx, dy) || 1;
    if (enemy.kind === 'biter' && (enemy.state === 'telegraph' || enemy.state === 'dash') && enemy.dirX !== undefined) {
      const length = Math.hypot((enemy.aimX ?? enemy.x) - enemy.x, (enemy.aimY ?? enemy.y) - enemy.y) + 30;
      const push = botBandPush(player, enemy.x, enemy.y, enemy.dirX, enemy.dirY, length, BOT_BITER_BAND, 3, botBandSide(player, enemy, side));
      if (push) { ax += push.x; ay += push.y; }
    }
    if (enemy.kind === 'lump') {
      if (d < 92) { const w = ((92 - d) / 92) * 2.2; ax += (dx / d) * w; ay += (dy / d) * w; }
      continue;
    }
    const range = enemy.kind === 'biter' ? 56 : mothRange;
    if (d > range) continue;
    if (orbit && Math.hypot(enemy.x - orbit.cx, enemy.y - orbit.cy) < orbit.r - 12) continue;
    const w = ((range - d) / range) * 2.2;
    ax += (dx / d) * w;
    ay += (dy / d) * w;
  }
  for (const hazard of state.hazards) {
    if (hazard.resolved) continue;
    const reach = hazard.r + PLAYER.radius * 0.6 + 26;
    const dx = player.x - hazard.x;
    const dy = player.y - hazard.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < reach) {
      const w = 1 + (3 * (reach - d)) / reach;
      ax += (dx / d) * w;
      ay += (dy / d) * w;
    }
  }
  const boss = state.boss && state.boss.state !== 'dead' ? state.boss : null;
  if (boss && boss.type === 'heron' && (boss.state === 'telegraph' || boss.state === 'plunge')) {
    // v0.20 해오라기 내리꽂기: 예고·내리꽂는 동안 끝점까지 남은 띠(폭 70)를 비킨다
    const length = Math.hypot(boss.x2 - boss.x, boss.y2 - boss.y);
    const push = botBandPush(player, boss.x, boss.y, boss.dirX, boss.dirY, length, boss.radius * 0.7 + 10 + 22, 4, botBandSide(player, boss, side));
    if (push) { ax += push.x; ay += push.y; }
  } else if (boss && (boss.state === 'telegraph' || boss.state === 'charge')) {
    const length = boss.state === 'charge' ? BOSS.chargeSpeed * Math.max(0, boss.timer) : (boss.chargeLength || 600);
    const push = botBandPush(player, boss.x, boss.y, boss.dirX, boss.dirY, length, boss.radius + 10 + 22, 4, botBandSide(player, boss, side));
    if (push) { ax += push.x; ay += push.y; }
  }
  const night = botNightDanger(state, side);
  return { x: ax + night.x, y: ay + night.y };
}

// ───────── v0.19 1탄 새 위협(QA가 나중에 다듬는 최소 회피) ─────────
// v0.21: 도깨비불 몸은 닿아도 아프지 않고(터짐 고리만 피한다), 왕거미는 아래 중간 보스 규칙으로 피한다.
const BOT_HARMLESS = new Set(['gnawer', 'owl', 'kingBurr', 'wisp', 'queenSpider']);

// v0.21 새 위협(Core-R, 좋은 봇이 다루는 최소 회피): 거미줄 판 피하기 · 도깨비불 예고 자리와 심지 고리 벗어나기
// · 멧돼지 예고선·돌진 띠 비키기 · 왕거미 실 예고선 비키기와 부채 덩이가 떨어질 자리 피하기
const BOT_WEB_MARGIN = 26;
const BOT_WISP_MARGIN = 24;
function botBeastDanger(state, side) {
  const { player } = state;
  let ax = 0;
  let ay = 0;
  const push = (cx, cy, reach, weight) => {
    const dx = player.x - cx;
    const dy = player.y - cy;
    const d = Math.hypot(dx, dy);
    if (d >= reach) return;
    const w = ((reach - d) / reach) * weight + weight * 0.15;
    if (d < 1e-3) { ax += side * w; return; }
    ax += (dx / d) * w;
    ay += (dy / d) * w;
  };
  for (const web of state.webs || []) push(web.x, web.y, web.r + BOT_WEB_MARGIN, 1.8);
  for (const enemy of state.enemies) {
    if (enemy.dead) continue;
    if (enemy.kind === 'wisp') {
      const r = (enemy.ringR || ENEMIES.wisp.ringR) + PLAYER.hurtRadius + BOT_WISP_MARGIN;
      if (enemy.phase === 'blinkAim') push(enemy.tx, enemy.ty, r, 3.2);
      else if (enemy.phase === 'fuse') push(enemy.x, enemy.y, r, 4);
    } else if (enemy.kind === 'hopper') {
      // v0.32 메뚜기가 내려앉을 자리
      if (enemy.phase === 'crouch' || enemy.phase === 'air') push(enemy.tx, enemy.ty, enemy.radius + PLAYER.hurtRadius + 22, 2.6);
    } else if (enemy.kind === 'boar' && (enemy.phase === 'aim' || enemy.phase === 'charge')) {
      const spec = ENEMIES.boar;
      const dirX = Math.cos(enemy.angle);
      const dirY = Math.sin(enemy.angle);
      const left = enemy.phase === 'aim' ? spec.chargeTime : Math.max(0, spec.chargeTime - enemy.t);
      const band = botBandPush(player, enemy.x, enemy.y, dirX, dirY, spec.chargeSpeed * left + 20, enemy.radius + PLAYER.hurtRadius + 16, 4, botBandSide(player, { dirX, dirY }, side));
      if (band) { ax += band.x; ay += band.y; }
    }
  }
  // v0.32 박쥐 떼가 지나갈 길 · 장수풍뎅이가 남긴 불
  for (const lane of (state.stepRun && state.stepRun.lanes) || []) {
    const dirX = Math.cos(lane.angle);
    const dirY = Math.sin(lane.angle);
    const band = botBandPush(player, lane.x - (dirX * lane.len) / 2, lane.y - (dirY * lane.len) / 2, dirX, dirY, lane.len, lane.w / 2 + PLAYER.hurtRadius + 16, 3.6, botBandSide(player, { dirX, dirY }, side));
    if (band) { ax += band.x; ay += band.y; }
  }
  for (const fire of state.fires || []) push(fire.x, fire.y, fire.r + PLAYER.hurtRadius + 14, 2.4);
  const mb = state.director && state.director.midboss;
  if (mb && !mb.dead && mb.kind === 'queenSpider') {
    const spec = MIDBOSS.queenSpider;
    if (mb.state === 'pullAim') {
      const dx = mb.tx - mb.x;
      const dy = mb.ty - mb.y;
      const len = Math.hypot(dx, dy) || 1;
      const band = botBandPush(player, mb.x, mb.y, dx / len, dy / len, len, spec.pullWidth + PLAYER.hurtRadius + 18, 4.5, botBandSide(player, { dirX: dx / len, dirY: dy / len }, side));
      if (band) { ax += band.x; ay += band.y; }
    } else if (mb.state === 'fanAim' || mb.state === 'fan') {
      const r = (mb.phase2 ? spec.webR2 : spec.webR) + 10;
      for (const spot of mb.targets || []) push(spot.x, spot.y, r, 2.2);
    }
  }
  // v0.33 보스 특기의 띠 · 휜 띠 · 고리(bossMoves.js)
  const { moves } = state;
  if (moves) {
    for (const lane of moves.lanes) {
      const gone = lane.run ? lane.u * lane.len - 30 : 0;
      if (!lane.run && lane.on) continue; // 이미 친 줄
      const band = botBandPush(player, lane.x + lane.dx * gone, lane.y + lane.dy * gone, lane.dx, lane.dy, lane.len - gone, lane.half + PLAYER.hurtRadius + 14, lane.kind === 'webSnap' ? 1.6 : 4, botBandSide(player, { dirX: lane.dx, dirY: lane.dy }, side));
      if (band) { ax += band.x; ay += band.y; }
    }
    for (const arc of moves.arcs) {
      // 길에서 가장 가까운 자리를 비킨다
      let best = Infinity;
      for (let i = Math.floor(arc.u * 12); i <= 12; i++) {
        arcAt(arc, i / 12, botSpot);
        const d2 = dist2(botSpot.x, botSpot.y, player.x, player.y);
        if (d2 < best) { best = d2; botNear.x = botSpot.x; botNear.y = botSpot.y; }
      }
      push(botNear.x, botNear.y, arc.half + PLAYER.hurtRadius + 40, 5);
    }
    for (const ring of moves.rings) {
      const dx = player.x - ring.x;
      const dy = player.y - ring.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < ring.r - 20 || d > ring.r + ring.speed * 1.1 + 40) continue;
      const a = Math.atan2(dy, dx);
      if (inGap(ring, a, 0.14)) continue;
      let turn = Math.PI;
      for (const g of ring.gaps) {
        const off = Math.atan2(Math.sin(g - a), Math.cos(g - a));
        if (Math.abs(off) < Math.abs(turn)) turn = off;
      }
      const s = Math.sign(turn) * 3.4;
      ax += (-dy / d) * s;
      ay += (dx / d) * s;
    }
  }
  return { x: ax, y: ay };
}
const botSpot = { x: 0, y: 0 };
const botNear = { x: 0, y: 0 };

// 가시(적 탄) 비키기 · 왕밤송이 몸(넓게)과 돌진 예고선 비키기
function botNightDanger(state, side = 1) {
  const { player } = state;
  let ax = 0;
  let ay = 0;
  for (const shot of state.enemyShots || []) {
    const rx = player.x - shot.x;
    const ry = player.y - shot.y;
    const d = Math.hypot(rx, ry);
    if (d > 120 || d < 1e-6) continue;
    const speed = Math.hypot(shot.vx, shot.vy) || 1;
    const ux = shot.vx / speed;
    const uy = shot.vy / speed;
    if (rx * ux + ry * uy <= 0) continue; // 이미 지나갔다
    const off = rx * -uy + ry * ux; // 가시 길에서 옆으로 떨어진 거리(부호 = 쪽)
    const reach = (shot.r || 5) + PLAYER.hurtRadius + 10;
    if (Math.abs(off) >= reach) continue;
    const s = Math.abs(off) > 1 ? Math.sign(off) : side;
    const w = (1 - d / 120) * 2.4 + 0.4;
    ax += -uy * s * w;
    ay += ux * s * w;
  }
  const mb = state.director && state.director.midboss;
  if (mb && !mb.dead) {
    const dx = player.x - mb.x;
    const dy = player.y - mb.y;
    const d = Math.hypot(dx, dy) || 1;
    const range = mb.radius + 100;
    if (d < range) {
      const w = ((range - d) / range) * 3.2;
      ax += (dx / d) * w;
      ay += (dy / d) * w;
    }
    if ((mb.state === 'rollAim' || mb.state === 'roll') && mb.dirX !== undefined) {
      const push = botBandPush(player, mb.x, mb.y, mb.dirX, mb.dirY, (mb.rollLength || 340) + 30, mb.radius + PLAYER.hurtRadius + 24, 4, botBandSide(player, mb, side));
      if (push) { ax += push.x; ay += push.y; }
    }
  }
  const beast = botBeastDanger(state, side);
  return { x: ax + beast.x, y: ay + beast.y };
}

// 등대 지키기: 빛갉이가 붙어 갉는데 불빛이 80% 아래이거나, 셋 이상 붙었거나, 불빛이 절반 아래인데 등대 200 안으로 기어 오면
// 등대 둘레를 돈다(붙은 녀석·가까운 녀석이 없어질 때까지). 피오는 다가가면 쏘고, 다올은 빛실로 태우고, 도담은 망치·지뢰로 친다.
// 보스전에도 지킨다(등대가 꺼지면 진다). 누리를 데려가는 중에는 하지 않는다. (QA가 나중에 다듬는 최소 규칙)
function botGuardBeacon(state, memory) {
  if (state.phase !== 'playing' || state.line.some(villager => villager.named === 'nuri')) {
    memory.guarding = false;
    return null;
  }
  const LH = state.lighthouse;
  let gnawing = 0;
  let near = 0;
  for (const enemy of state.enemies) {
    if (enemy.kind !== 'gnawer' || enemy.dead) continue;
    if (enemy.state === 'gnaw') gnawing++;
    else if (dist2(enemy.x, enemy.y, LH.x, LH.y) < 200 * 200) near++;
  }
  const ratio = LH.maxHp > 0 ? LH.hp / LH.maxHp : 1;
  // v0.31 등대 습격: 예고가 뜨면 돌아가 다 잡을 때까지 등대 둘레를 돈다
  if (state.raid && state.raid.stage !== 'idle') { memory.guarding = true; near += 1; }
  if (!memory.guarding && ((gnawing > 0 && ratio < 0.8) || gnawing >= 3 || (near > 0 && ratio < 0.5))) memory.guarding = true;
  if (memory.guarding && gnawing + near === 0) memory.guarding = false;
  if (!memory.guarding) return null;
  const { player } = state;
  const rel = unit(player.x - LH.x, player.y - LH.y);
  memory.guardDir = memory.guardDir || 1;
  // v0.20 나루: 등대가 강 건너면 다리를 거쳐 간다(botAimAt, 과수원은 곧장)
  const orbit = rel.d > 140 ? botAimAt(state, memory, null, LH.x, LH.y) : botOrbit(state, LH.x, LH.y, 62, memory.guardDir);
  const avoid = botDanger(state, null, { mothRange: 40 });
  const v = unit(orbit.x + avoid.x * 0.7, orbit.y + avoid.y * 0.7);
  return { x: v.x, y: v.y };
}
const BOT_BITER_BAND = 13 + 9 + 12; // 덮치는 꼬리물이 몸 반지름 + 피오 피격 반지름 + 여유

// v0.19 도둑 부엉이 쫓기(QA): ① 주민을 매단 부엉이(carry)를 가장자리에 닿기 전에 따라잡아 잡을 수 있으면
// (range 안, 따라잡는 시간 + 잡는 데 드는 시간(kill, 캐릭터별) < 남은 시간) 쫓는다. ② 다올·도담은 자동 사격이 없어
// 피오 곁(near 안)으로 와서 주민 위를 맴도는(mark) 부엉이도 먼저 친다(피오는 자동 사격이 맡는다).
// 부엉이가 갈 자리(lead초 앞)로 간다. 피오는 다가가면 자동 사격·무기가 잡고, 도담은 몸으로 부딪혀 망치·지뢰로 친다.
// 다올은 가까워지면 그 자리를 작게 감는다(고리·빛실 화상). 누리를 데려가는 중이거나 하트 1이면 쫓지 않는다.
// 봇 탐침(v0.19 합친 판): 쫓지 않으면 다올 판마다 주민 약 1.5명, 도담 1명을 잃었다.
const OWL_CHASE = Object.freeze({ range: 460, lead: 0.5, orbitR: 46, near: 220, kill: Object.freeze({ pio: 0.6, daol: 1.6, dodam: 1.8 }) });
function botChaseOwl(state, memory, strategy) {
  if (!strategy.owlChase || state.phase !== 'playing') return null;
  const { player } = state;
  if (player.hearts <= 1 || state.line.some(villager => villager.named === 'nuri')) return null;
  const spec = ENEMIES.owl;
  const char = state.experiment === 'weaver' ? 'daol' : state.experiment === 'builder' ? 'dodam' : 'pio';
  const speed = PLAYER.speed * (char === 'daol' ? WEAVER.speedScale : 1) * gearMult(state, 'speed');
  const killTime = OWL_CHASE.kill[char];
  const { width, height } = state.world;
  let best = null;
  let bestReach = Infinity;
  const mySide = state.terrain ? sideOf(state, player.y) : null;
  for (const enemy of state.enemies) {
    if (enemy.kind !== 'owl' || enemy.dead) continue;
    // v0.20 나루: 강 건너 기슭의 부엉이는 다리로 돌아가야 해서 따라잡지 못한다(강 위를 나는 부엉이는 기슭을 따라 쫓는다)
    if (mySide && mySide !== 'river' && sideOf(state, enemy.y) !== mySide && sideOf(state, enemy.y) !== 'river') continue;
    const d = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    let reach;
    if (enemy.state === 'carry') {
      if (d > OWL_CHASE.range) continue;
      // 가장자리까지 남은 시간(carrySpeed) 대 따라잡는 시간(내 속도 − 부엉이 속도, 40 안이면 닿은 셈) + 잡는 시간
      const edge = enemy.dirX > 0 ? width - enemy.x : enemy.dirX < 0 ? enemy.x : enemy.dirY > 0 ? height - enemy.y : enemy.y;
      const escape = (Math.max(0, edge) + spec.edgeOut) / spec.carrySpeed;
      reach = Math.max(0, d - 40) / Math.max(40, speed - spec.carrySpeed);
      if (reach + killTime > escape) continue;
    } else if (char !== 'pio' && enemy.state === 'mark' && d <= OWL_CHASE.near) {
      reach = d / speed; // 주민 위를 맴도는 부엉이: 그 자리로
    } else continue;
    if (reach < bestReach) { bestReach = reach; best = enemy; }
  }
  if (!best) { memory.owlTarget = null; return null; }
  if (memory.owlTarget !== best.id) memory.owlChases = (memory.owlChases || 0) + 1;
  memory.owlTarget = best.id;
  const carrying = best.state === 'carry';
  const lx = best.x + (carrying ? (best.dirX || 0) * spec.carrySpeed * OWL_CHASE.lead : 0);
  const ly = best.y + (carrying ? (best.dirY || 0) * spec.carrySpeed * OWL_CHASE.lead : 0);
  const aim = state.experiment === 'weaver' && Math.hypot(lx - player.x, ly - player.y) < OWL_CHASE.orbitR * 2.2
    ? botOrbit(state, lx, ly, OWL_CHASE.orbitR, memory.loopDir || 1)
    : botAimAt(state, memory, strategy, lx, ly);
  const avoid = botDanger(state, null, { mothRange: 40 });
  const v = unit(aim.x + avoid.x * 0.7, aim.y + avoid.y * 0.7);
  return { x: v.x, y: v.y };
}

// 띠 한가운데에 있을 때 비켜설 쪽: 띠 방향의 왼쪽(+1)·오른쪽(−1) 중 고리 진행 방향(side)과 맞는 쪽
function botBandSide(player, source, side) {
  const nx = -source.dirY;
  const ny = source.dirX;
  // 고리를 도는 중이면 진행 방향(접선)과 같은 쪽으로 비켜서야 원을 벗어나지 않는다.
  const vx = player.vx;
  const vy = player.vy;
  const dot = vx * nx + vy * ny;
  if (Math.abs(dot) > 20) return Math.sign(dot);
  return side >= 0 ? 1 : -1;
}

// 길 잃은 주민 중 갈 곳(baseInput과 같은 규칙: 떨어진 주민을 먼저, 다시 못 붙는 숨은 주민은 빼고 가장 가까운 곳)
function botVillager(state) {
  const { player } = state;
  let best = null;
  let bestD = Infinity;
  for (const villager of state.lost) {
    if (villager.status === 'hiding' && !villager.canRejoin) continue;
    const weight = botVillagerWeight(villager);
    const d = ((villager.x - player.x) ** 2 + (villager.y - player.y) ** 2) * weight;
    if (d < bestD) { bestD = d; best = villager; }
  }
  return best;
}

// 길 잃은 주민 거리 가중(작을수록 먼저): 떨어진 주민 0.4, v0.22 우리에서 나온 사람(captive) 0.3(v0.23: 막 보스가 쓰러진 자리에 쏟아진다)
function botVillagerWeight(villager) {
  if (villager.captive) return 0.3;
  return villager.status === 'dropped' ? 0.4 : 1;
}

// 충전이 3초 안에 차는가(맡기러 가기 전에 잠깐 기다릴 만한가)
function botChargeSoon(state) {
  const LH = state.lighthouse;
  if (LH.charge >= 1) return false;
  return (1 - LH.charge) * lighthouseRecharge(state) <= 3;
}

// 스침용 피하기: 가까운 나방·꼬리물이가 0.35초 안에 (접촉 거리 + margin)보다 가까이 올지 예측해 그 반대쪽으로 비킨다.
// 나방은 피오를 향해 곧장 오므로(실험 B에는 유인이 없다) 지금 거리만 보면 늦는다. margin이 클수록 안전하게 스친다.
function botAvoidContact(state, margin) {
  const { player } = state;
  let ax = 0;
  let ay = 0;
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.practice || enemy.kind === 'lump') continue;
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > 110) continue;
    const contact = enemy.radius + PLAYER.hurtRadius + margin;
    let evx = 0;
    let evy = 0;
    if (enemy.kind === 'moth') {
      // 나방은 피오를 향해 온다. 실험 A에서 빛실에 끌려가는 나방은 실 가운데로, 실에 엉킨 나방은 거의 서 있다.
      const thread = state.thread;
      const tangled = enemy.tangledUntil > state.t ? THREAD.tangle.slow : 1;
      const speed = enemy.speed * (enemy.speedScale || 1) * tangled;
      if (enemy.lured && thread && thread.lureOn) {
        const to = unit(thread.lureX - enemy.x, thread.lureY - enemy.y);
        evx = to.x * speed;
        evy = to.y * speed;
      } else {
        evx = (-dx / d) * speed;
        evy = (-dy / d) * speed;
      }
    } else if (enemy.state === 'dash') {
      evx = enemy.dirX * ENEMIES.biter.dashSpeed;
      evy = enemy.dirY * ENEMIES.biter.dashSpeed;
    }
    const wx = evx - player.vx;
    const wy = evy - player.vy;
    const w2 = wx * wx + wy * wy;
    const tau = w2 > 1e-6 ? Math.max(0, Math.min(0.35, -(dx * wx + dy * wy) / w2)) : 0;
    const cx = dx + wx * tau;
    const cy = dy + wy * tau;
    const dmin = Math.hypot(cx, cy);
    if (dmin >= contact) continue;
    const away = dmin > 1e-3 ? { x: -cx / dmin, y: -cy / dmin } : { x: -dx / d, y: -dy / d };
    const w = (1 - dmin / contact) * 3 + 0.5;
    ax += away.x * w;
    ay += away.y * w;
  }
  return { x: ax, y: ay };
}

// 목표 점으로 가되 위험은 피한다(실험 봇 공용 이동)
function botGo(state, x, y, opts) {
  const { player } = state;
  const aim = unit(x - player.x, y - player.y);
  const avoid = botDanger(state, null, opts);
  const v = unit(aim.x + avoid.x * 0.9, aim.y + avoid.y * 0.9);
  return { x: v.x, y: v.y };
}

// 연습 무리(v0.15): 판 시작 1.2초에 피오 옆에 조는 나방이 나온다. 연습이 진행 중이면 연습 입력을, 아니면 null을 돌려준다.
// A: 점선 원(x, y, r)을 따라 돈다(한 바퀴 돌면 처음 지나간 자리에 다시 닿아 닫히고 안쪽 연습 나방이 모두 터진다).
// B: 입구(ax, ay) → 출구(bx, by)로 통로를 지나가며 스친다. phase가 'ready'(불씨 준비 + 통로 통과)이면 한 틱 뗀다.
//    출구에 닿았는데 아직 준비가 안 되었으면 출구 → 입구로 다시 지나간다(같은 나방은 0.5초 뒤 다시 스칠 수 있다).
function botPractice(state, memory) {
  const practice = state.practice;
  if (!practice || state.phase !== 'playing' || (practice.phase !== 'show' && practice.phase !== 'ready')) return null;
  const { player } = state;
  if (practice.kind === 'thread') {
    if (!memory.practiceDir) {
      const rx = player.x - practice.x;
      const ry = player.y - practice.y;
      memory.practiceDir = rx * player.vy - ry * player.vx >= 0 ? 1 : -1;
    }
    return botOrbit(state, practice.x, practice.y, practice.r, memory.practiceDir);
  }
  memory.practiceLeg = memory.practiceLeg || 0;
  let tx = memory.practiceLeg % 2 === 0 ? practice.ax : practice.bx;
  let ty = memory.practiceLeg % 2 === 0 ? practice.ay : practice.by;
  let to = unit(tx - player.x, ty - player.y);
  if (to.d < 14) {
    memory.practiceLeg += 1;
    tx = memory.practiceLeg % 2 === 0 ? practice.ax : practice.bx;
    ty = memory.practiceLeg % 2 === 0 ? practice.ay : practice.by;
    to = unit(tx - player.x, ty - player.y);
  }
  const move = { x: to.x, y: to.y };
  if (practice.phase === 'ready' && state.heat && state.heat.ready) {
    memory.lastRelease = state.t;
    memory.practiceReleases = (memory.practiceReleases || 0) + 1;
    return { ...move, released: true };
  }
  return move;
}

// 감을 무리 찾기: 피오 range 안 적(나방 1 · 덮치지 않는 꼬리물이 1 · 재덩이 0.5)마다 둘레 70 안 이웃 무게를 세어
// 가장 무거운 무리(무게 minWeight 이상)의 무게중심과 퍼짐(무게중심에서 90 안의 가장 먼 적까지)을 돌려준다.
function botCluster(state, range, minWeight) {
  const { player } = state;
  const weight = enemy => (enemy.kind === 'moth' ? 1 : enemy.kind === 'lump' ? 0.5 : enemy.state === 'dash' || enemy.state === 'telegraph' ? 0 : 1);
  const pool = [];
  const mySide = state.terrain ? sideOf(state, player.y) : null; // v0.20 나루: 강 건너 무리는 감을 수 없다
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.practice) continue;
    if ((enemy.x - player.x) ** 2 + (enemy.y - player.y) ** 2 > range * range) continue;
    if (mySide && mySide !== 'river' && sideOf(state, enemy.y) !== mySide) continue;
    if (weight(enemy) > 0) pool.push(enemy);
  }
  let best = null;
  for (const seed of pool) {
    let w = 0;
    for (const other of pool) if ((other.x - seed.x) ** 2 + (other.y - seed.y) ** 2 < 70 * 70) w += weight(other);
    if (w < minWeight) continue;
    const d = Math.hypot(seed.x - player.x, seed.y - player.y);
    if (!best || w > best.w + 0.01 || (Math.abs(w - best.w) <= 0.01 && d < best.d)) best = { seed, w, d };
  }
  if (!best) return null;
  let cx = 0;
  let cy = 0;
  let count = 0;
  for (const other of pool) {
    if ((other.x - best.seed.x) ** 2 + (other.y - best.seed.y) ** 2 >= 70 * 70) continue;
    cx += other.x;
    cy += other.y;
    count++;
  }
  cx /= count;
  cy /= count;
  let spread = 0;
  for (const other of pool) {
    const d = Math.hypot(other.x - cx, other.y - cy);
    if (d < 90) spread = Math.max(spread, d);
  }
  return { cx, cy, spread, w: best.w, count };
}

// 고리 중심이 등대 원에 닿으면 줄이 맡겨진다: 줄이 있으면 고리 전체가 등대 원 밖에 머물게 중심을 밀어낸다.
function botClearOfLighthouse(state, cx, cy, r) {
  const LH = state.lighthouse;
  if (!state.line.length) return { cx, cy };
  const need = LH.radius + r + 18;
  let away = unit(cx - LH.x, cy - LH.y);
  if (away.d >= need) return { cx, cy };
  if (away.d < 1) away = unit(state.player.x - LH.x, state.player.y - LH.y);
  if (away.d < 1e-6) away = { x: 0, y: 1 };
  return { cx: LH.x + away.x * need, cy: LH.y + away.y * need };
}

// threadLoop(v0.15): 사람처럼 감는 봇. 연습 → (누리는 등대로) → 충전된 등대에 줄 6명(하트 2 이하면 1명)이면 맡기기 →
// 보스가 있으면 보스 둘레를 돌며 감기(6초 안 두 번이면 기절) → 피오 240 안의 가장 빽빽한 무리(무게 3 이상)를
// 반지름 "퍼짐 + 34"(44 이상, 실 상한이 허락하는 한 바퀴 둘레 안, 110 이하)로 돈다 → 무리가 없으면 길 잃은 주민에게 간다.
// 도는 동안 고리 바깥의 가까운 적·장판·덮치는 선·보스 돌진 띠는 피하고(고리 안쪽 적은 감을 몫이라 두고),
// 0.35초 안에 몸에 닿을 것 같은 적은 예측해 비킨다(빛실 방패가 있으면 덜 비킨다).
function threadLoopBot(state, base, memory, strategy) {
  const thread = state.thread;
  if (!thread || state.phase !== 'playing') return base;
  const practice = botPractice(state, memory);
  if (practice) return practice;
  if (state.line.some(villager => villager.named === 'nuri')) { memory.orbit = null; return base; }
  const { player } = state;
  const LH = state.lighthouse;
  const boss = state.boss && state.boss.state !== 'dead' ? state.boss : null;
  const n = state.line.length;
  const charged = LH.charge >= 1 && !LH.pending && !LH.absorbing.length;
  // v0.22 QA 2차: 새벽이 구조 목표에 막혀 있으면(state.dawnBlocked) 1명부터 맡긴다(도담 봇과 같은 습관)
  const plan = bankPlan(state, strategy.bankAt || 6, n);
  const bankNow = charged && n > 0 && (n >= plan.at || plan.urgent || (boss && n >= 4));
  if (bankNow) {
    memory.orbit = null;
    return botThreadSteer(state, botAimAt(state, memory, strategy, LH.x, LH.y), null);
  }
  if (boss && boss.state !== 'enter') {
    // v0.20 나루: 강 위·강 건너의 해오라기는 감을 수 없다 → 물에서 먼 등대 쪽 땅으로 물러나 해오라기를 땅 위로 끌어낸다
    // (해오라기는 피오 둘레 120을 맴돈다. 물가에 서면 절반은 강 위라 감을 수 없었다)
    if (state.terrain && sideOf(state, boss.y) !== sideOf(state, player.y)) {
      memory.orbit = null;
      const terrain = state.terrain;
      const inland = LH.y > terrain.bottom ? terrain.bottom + 240 : terrain.top - 240;
      return botThreadSteer(state, botAimAt(state, memory, strategy, Math.max(120, Math.min(state.world.width - 120, player.x)), inland), null);
    }
    return botWrapBoss(state, boss, memory);
  }
  // 무리 고르기(0.1초마다): 지금 도는 고리 중심에서 60 넘게 옮겨 가면 새 고리, 아니면 중심을 천천히 따라간다.
  const rMax = Math.max(30, (thread.max - 30) / BOT_TAU);
  if (state.t >= (memory.scanAt ?? -1)) {
    memory.scanAt = state.t + 0.1;
    let cluster = botCluster(state, memory.orbit ? 300 : 240, 3);
    // v0.20 나루: 물가에 몰린 무리는 고리가 강에 걸려 닫히지 않는다(봇이 끝없이 맴돌았다) → 그 무리는 두고 주민에게 간다
    if (cluster && state.terrain && botRingWet(state, cluster.cx, cluster.cy, Math.max(44, Math.min(rMax, 110, cluster.spread + 34)))) cluster = null;
    if (cluster) {
      const r = Math.max(44, Math.min(rMax, 110, cluster.spread + 34));
      const spot = botClearOfLighthouse(state, cluster.cx, cluster.cy, r);
      const orbit = memory.orbit;
      if (!orbit || Math.hypot(orbit.cx - spot.cx, orbit.cy - spot.cy) > 60) {
        const rel = unit(player.x - spot.cx, player.y - spot.cy);
        const dir = memory.loopDir || (rel.x * player.vy - rel.y * player.vx >= 0 ? 1 : -1);
        memory.loopDir = dir;
        memory.orbit = { cx: spot.cx, cy: spot.cy, r, dir, since: state.t, lostAt: null };
        memory.loopAttempts = (memory.loopAttempts || 0) + 1;
      } else {
        orbit.cx += (spot.cx - orbit.cx) * 0.25;
        orbit.cy += (spot.cy - orbit.cy) * 0.25;
        orbit.r = r;
        orbit.lostAt = null;
      }
    } else if (memory.orbit) {
      memory.orbit.lostAt = memory.orbit.lostAt ?? state.t;
      if (state.t - memory.orbit.lostAt > 0.6) memory.orbit = null;
    }
  }
  const orbit = memory.orbit;
  if (orbit) return botThreadSteer(state, botOrbit(state, orbit.cx, orbit.cy, orbit.r, orbit.dir), orbit);
  // 무리가 없으면 길 잃은 주민에게. 줄이 가득 찼거나 데려갈 주민이 없으면 등대 옆(등대 원 밖)에서 충전을 기다린다.
  const villager = n < lineMax(state) ? botVillager(state) : null;
  const wait = unit(player.x - LH.x, player.y - LH.y);
  const waitR = n > 0 ? LH.radius + 90 : LH.radius + 40;
  const goal = villager || { x: LH.x + (wait.d < 1 ? 0 : wait.x) * waitR, y: LH.y + (wait.d < 1 ? 1 : wait.y) * waitR };
  return botThreadSteer(state, botAimAt(state, memory, strategy, goal.x, goal.y), null);
}

// 빛실 봇 조향: 목표 방향 + 위험 피하기(고리 안쪽 적 제외) + 예측 접촉 피하기(빛실 방패가 있으면 덜 비킨다)
function botThreadSteer(state, aim, orbit) {
  const avoid = botDanger(state, orbit);
  const dodge = botAvoidContact(state, state.thread.length >= THREAD.shieldAt ? 6 : 12);
  const v = unit(aim.x + avoid.x * 0.9 + dodge.x, aim.y + avoid.y * 0.9 + dodge.y);
  return { x: v.x, y: v.y };
}

// 보스 감기: 반지름 62로 보스 둘레를 돈다(보스는 피오가 70 안이면 걷지 않는다). 한 바퀴마다 고리가 닫혀 보스를 감고,
// 6초 안에 두 번이면 3초 기절(그동안 고리 피해 ×3). 돌진 예고·돌진 중에는 띠 밖으로 비켜선다(도는 방향 쪽).
// 줄이 있는데 보스가 등대 원 가까이 있으면 고리가 등대 원에 닿아 줄이 맡겨지므로, 보스 바깥쪽으로 걸어 보스를 끌어낸다.
function botWrapBoss(state, boss, memory) {
  const { player } = state;
  const LH = state.lighthouse;
  memory.orbit = null;
  const r = BOT_BOSS_ORBIT;
  if (!memory.bossDir) {
    const rx = player.x - boss.x;
    const ry = player.y - boss.y;
    memory.bossDir = memory.loopDir || (rx * player.vy - ry * player.vx >= 0 ? 1 : -1);
  }
  const fromLH = unit(boss.x - LH.x, boss.y - LH.y);
  if (state.line.length && fromLH.d < LH.radius + r + 16 && boss.state === 'walk') {
    const ux = fromLH.d < 1 ? 0 : fromLH.x;
    const uy = fromLH.d < 1 ? -1 : fromLH.y;
    return botThreadSteer(state, unit(boss.x + ux * 120 - player.x, boss.y + uy * 120 - player.y), null);
  }
  const orbit = { cx: boss.x, cy: boss.y, r, dir: memory.bossDir };
  return botThreadSteer(state, botOrbit(state, boss.x, boss.y, r, memory.bossDir), orbit);
}

// threadNaive: 연습만 하고, 그 뒤에는 balanced 이동 그대로(고리를 일부러 만들지 않는다). 우연히 닫히는 고리를 센다.
function threadNaiveBot(state, base, memory) {
  if (state.thread && state.phase === 'playing') {
    const practice = botPractice(state, memory);
    if (practice) return practice;
  }
  return base;
}

// 심지 점수: 지금 떼면 심지(지나온 길)를 따라 24마다 터질 자리 반경 안에 드는 적 수(한 적은 한 번만 센다). 떼기 판단에 쓴다.
function botFuseScore(state) {
  const heat = state.heat;
  const { player } = state;
  const radius = HEAT.radiusBase + HEAT.radiusPerHeat * heat.value;
  const spots = [{ x: player.x, y: player.y }];
  let walked = 0;
  let prev = { x: player.x, y: player.y };
  for (let i = heat.path.length - 1; i >= 0 && spots.length < 40; i--) {
    const point = heat.path[i];
    walked += Math.hypot(point.x - prev.x, point.y - prev.y);
    prev = point;
    if (walked >= HEAT.fuse.blastSpacing) {
      spots.push(point);
      walked = 0;
    }
  }
  let count = 0;
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.practice) continue;
    const reach = (radius + enemy.radius * 0.5) ** 2;
    for (const spot of spots) {
      if ((enemy.x - spot.x) ** 2 + (enemy.y - spot.y) ** 2 <= reach) { count++; break; }
    }
  }
  // 보스는 금빛 셈처럼 6마리로 친다(심지가 보스 곁을 지나면 떼기 파도가 보스에 한 번 닿는다).
  const boss = state.boss;
  if (boss && boss.state !== 'dead' && boss.state !== 'enter') {
    const reach = (radius + boss.radius) ** 2;
    if (spots.some(spot => (boss.x - spot.x) ** 2 + (boss.y - spot.y) ** 2 < reach)) count += 6;
  }
  return count;
}

// 위협: 곧 맞을 것 같은가(접촉 거리 + 10 안으로 다가오는 적, 덮치는 꼬리물이 선 안, 터지기 직전 장판 안, 보스 돌진 띠 안, 하트 2 이하).
// 열기 25 이상이면 맞아도 방패가 열기를 대신 잃지만, 그 전에 떼면 그 열기로 주변을 쓸고 1초 무적도 얻는다.
function botThreatened(state, strategy = {}) {
  const { player } = state;
  let near = 0;
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.practice) continue;
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const d = Math.hypot(dx, dy);
    const contact = enemy.radius + PLAYER.hurtRadius;
    if (enemy.kind === 'biter' && (enemy.state === 'dash' || enemy.state === 'telegraph') && d < 120) {
      const push = botBandPush(player, enemy.x, enemy.y, enemy.dirX || 0, enemy.dirY || 0, 420, BOT_BITER_BAND, 1, 1);
      if (push) return true;
    }
    if (d < contact + 10) return true;
    if (d < contact + 26) near++;
  }
  for (const hazard of state.hazards) {
    if (hazard.resolved || hazard.dur - hazard.t > 0.3) continue;
    if ((hazard.x - player.x) ** 2 + (hazard.y - player.y) ** 2 < (hazard.r + PLAYER.radius * 0.6 + 6) ** 2) return true;
  }
  const boss = state.boss && state.boss.state !== 'dead' ? state.boss : null;
  if (boss && boss.state === 'charge' && botBandPush(player, boss.x, boss.y, boss.dirX, boss.dirY, BOSS.chargeSpeed * Math.max(0, boss.timer), boss.radius + 10, 1, 1)) return true;
  return near >= (strategy.nearThreat || 4) || player.hearts <= (strategy.heartsThreat || 2);
}

// 스침 이동: 가장 가까운 무리(무게 3 이상, 피오 260 안)를 "퍼짐 + 26" 반지름으로 돈다(바깥 나방을 접촉 거리 + 띠 안에서 스친다).
// 무리가 없으면 목표(주민·등대·보스) 쪽으로 가되, 60 안의 나방·꼬리물이는 접선으로 스쳐 지나간다.
function botGrazeMove(state, memory, goal) {
  const { player } = state;
  if (state.t >= (memory.scanAt ?? -1)) {
    memory.scanAt = state.t + 0.1;
    const cluster = botCluster(state, memory.orbit ? 300 : 260, 3);
    if (cluster) {
      const r = Math.max(40, Math.min(120, cluster.spread + 26));
      const spot = botClearOfLighthouse(state, cluster.cx, cluster.cy, r);
      const orbit = memory.orbit;
      if (!orbit || Math.hypot(orbit.cx - spot.cx, orbit.cy - spot.cy) > 60) {
        const rel = unit(player.x - spot.cx, player.y - spot.cy);
        memory.loopDir = memory.loopDir || (rel.x * player.vy - rel.y * player.vx >= 0 ? 1 : -1);
        memory.orbit = { cx: spot.cx, cy: spot.cy, r, dir: memory.loopDir, lostAt: null };
      } else {
        orbit.cx += (spot.cx - orbit.cx) * 0.25;
        orbit.cy += (spot.cy - orbit.cy) * 0.25;
        orbit.r = r;
        orbit.lostAt = null;
      }
    } else if (memory.orbit) {
      memory.orbit.lostAt = memory.orbit.lostAt ?? state.t;
      if (state.t - memory.orbit.lostAt > 0.6) memory.orbit = null;
    }
  }
  const orbit = memory.orbit;
  if (orbit) {
    const move = botOrbit(state, orbit.cx, orbit.cy, orbit.r, orbit.dir);
    // 스치려면 나방 띠 안까지 다가가야 한다: 가까운 적은 예측 접근 거리로만 피한다(불씨 방패가 있으면 더 바짝).
    const avoid = botDanger(state, null, { mothRange: 0 });
    const dodge = botAvoidContact(state, state.heat.value >= HEAT.shieldAt ? 8 : 16);
    const v = unit(move.x + avoid.x * 0.9 + dodge.x, move.y + avoid.y * 0.9 + dodge.y);
    return { x: v.x, y: v.y };
  }
  const aim = unit(goal.x - player.x, goal.y - player.y);
  let tx = aim.x;
  let ty = aim.y;
  let target = null;
  let bestD = 60;
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.practice || (enemy.kind !== 'moth' && enemy.kind !== 'biter') || enemy.state === 'dash') continue;
    const d = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (d < bestD) { bestD = d; target = enemy; }
  }
  if (target) {
    // 접선으로 스쳐 지나가기: 목표 쪽 접선 + 띠 한가운데로 모으는 성분
    const rel = unit(player.x - target.x, player.y - target.y);
    let sx = -rel.y;
    let sy = rel.x;
    if (sx * aim.x + sy * aim.y < 0) { sx = -sx; sy = -sy; }
    const want = target.radius + PLAYER.hurtRadius + HEAT.band * 0.5;
    const radial = Math.max(-1, Math.min(1, (want - rel.d) / 12));
    tx = sx + rel.x * radial * 0.9 + aim.x * 0.4;
    ty = sy + rel.y * radial * 0.9 + aim.y * 0.4;
  }
  const avoid = botDanger(state, null, { mothRange: 0 });
  const dodge = botAvoidContact(state, state.heat.value >= HEAT.shieldAt ? 8 : 16);
  const v = unit(tx + avoid.x * 0.9 + dodge.x, ty + avoid.y * 0.9 + dodge.y);
  return { x: v.x, y: v.y };
}

// grazeRelease(v0.15 불씨 심지): 연습 → (누리는 등대로) → 충전된 등대에 줄 6명이면 맡기기 → 그 밖에는 적 무리 둘레를 스치며 돈다
// (보스가 있으면 보스 둘레 62를 돈다: 심지가 보스 곁을 지나 떼기 파도가 보스에 닿는다).
// 떼기: 열기 50 이상이고 심지 점수(지금 떼면 휩쓸릴 적, 보스는 6) 3 이상 · 위협이면 열기 25부터 · 심지 점수 12 이상이면 열기 25부터.
// grazePatient는 문턱이 높다(열기 80, 위협 떼기는 열기 50부터, 심지 점수 20).
function grazeReleaseBot(state, base, memory, strategy) {
  if (state.phase !== 'playing' || !state.heat) return base;
  const practice = botPractice(state, memory);
  if (practice) return practice;
  if (state.line.some(villager => villager.named === 'nuri')) { memory.orbit = null; return botGrazeTrigger(state, base, memory, strategy); }
  const { player } = state;
  const LH = state.lighthouse;
  const boss = state.boss && state.boss.state !== 'dead' && state.boss.state !== 'enter' ? state.boss : null;
  const n = state.line.length;
  const charged = LH.charge >= 1 && !LH.pending && !LH.absorbing.length;
  const bankAt = Math.min(strategy.bankAt || 6, lineMax(state));
  let move;
  // 스침 봇의 이동은 모두 예측 접근 거리로 나방을 피한다(불씨 방패가 있으면 더 바짝 스친다).
  const margin = state.heat.value >= HEAT.shieldAt ? 8 : 16;
  const steer = (aim, orbit) => {
    const avoid = botDanger(state, orbit, { mothRange: 0 });
    const dodge = botAvoidContact(state, margin);
    return unit(aim.x + avoid.x * 0.9 + dodge.x, aim.y + avoid.y * 0.9 + dodge.y);
  };
  if (charged && n > 0 && (n >= bankAt || player.hearts <= 2 || (boss && n >= 4))) {
    memory.orbit = null;
    move = steer(unit(LH.x - player.x, LH.y - player.y), null);
  } else if (boss) {
    // 보스 둘레 62를 돈다: 심지가 보스 곁을 지나 떼기 파도가 보스에 닿는다(보스는 피오가 70 안이면 걷지 않는다).
    memory.orbit = null;
    memory.bossDir = memory.bossDir || memory.loopDir || 1;
    const fromLH = unit(boss.x - LH.x, boss.y - LH.y);
    if (n && fromLH.d < LH.radius + BOT_BOSS_ORBIT + 16 && boss.state === 'walk') {
      move = steer(unit(boss.x + (fromLH.d < 1 ? 0 : fromLH.x) * 120 - player.x, boss.y + (fromLH.d < 1 ? -1 : fromLH.y) * 120 - player.y), null);
    } else {
      move = steer(botOrbit(state, boss.x, boss.y, BOT_BOSS_ORBIT, memory.bossDir), { cx: boss.x, cy: boss.y, r: 0, dir: memory.bossDir });
    }
  } else {
    const villager = n < lineMax(state) ? botVillager(state) : null;
    let goal = villager;
    if (!goal) {
      const wait = unit(player.x - LH.x, player.y - LH.y);
      const waitR = n > 0 ? LH.radius + 90 : LH.radius + 40;
      goal = { x: LH.x + (wait.d < 1 ? 0 : wait.x) * waitR, y: LH.y + (wait.d < 1 ? 1 : wait.y) * waitR };
    }
    move = botGrazeMove(state, memory, goal);
  }
  return botGrazeTrigger(state, { x: move.x, y: move.y }, memory, strategy);
}

// 떼기 판단(grazeRelease·grazePatient 공용): ① 열기 hotAt 이상이고 심지에 걸릴 적(심지 점수)이 3 이상 ② 열기 threatAt 이상에서 위협
// ③ 열기가 준비됐고 심지 점수가 scoreAt 이상(떼 한가운데를 지나왔다) ④ 열기 가득 — 중 하나면 뗀다.
function botGrazeTrigger(state, move, memory, strategy) {
  const heat = state.heat;
  if (!heat.ready || state.t - (memory.lastRelease ?? -9) < 0.3) return move;
  const hotAt = strategy.hotAt || 50;
  const threatAt = strategy.threatAt || HEAT.ready;
  const scoreAt = strategy.scoreAt || 12;
  const score = botFuseScore(state);
  const release = score >= scoreAt || (heat.value >= hotAt && score >= 3) || heat.value >= HEAT.max - 0.5
    || (heat.value >= threatAt && botThreatened(state, strategy));
  if (!release) return move;
  memory.lastRelease = state.t;
  return { ...move, released: true };
}

// grazeNaive: 연습만 하고, 그 뒤에는 balanced 이동 그대로 다니다가 열기 25가 되면 바로 뗀다. 스치려 하지 않는데도 모이는 "공짜 열기"를 잰다.
function grazeNaiveBot(state, base, memory) {
  if (state.phase !== 'playing' || !state.heat) return base;
  const practice = botPractice(state, memory);
  if (practice) return practice;
  if (state.heat.ready && state.t - (memory.lastRelease ?? -9) > 0.3) {
    memory.lastRelease = state.t;
    return { ...base, released: true };
  }
  return base;
}

// ───────── v0.18 도담(설치) 봇(QA 전용) ─────────
// 도담은 쏘지 않는다. 발밑에 포탑(3초마다, 간격 50)·불씨 지뢰(1.6초, 간격 30)·화염 토템(6초)이 저절로 선다. 어디를 걷고 서느냐가 배치다.
// builder(유능한 대장장이):
//  ① 누리가 줄에 있으면 등대로(기본 이동) ② 충전된 등대에 줄 6명(하트 2 이하면 1명, 보스전이면 4명)이면 맡기기
//  ③ 보스: 기본 이동(보스 반대편 돌등 뒤에 서기 · 돌진 띠 비키기)에 막힌 설치 비켜서기만 얹는다(포탑·지뢰가 돌등 곁에 쌓여 돌등에 박혀 기절한 보스를 쏜다)
//  ④ 압박(피오 200 안 적 무게 ≥ holdAt)이 오면 닻 둘레를 반지름 loopR(55)로 돈다. 닻 = 등대에서 anchorLH(320) 안이면 등대 둘레(원 밖 70),
//     아니면 피오 가까운 포탑들의 무게중심, 그것도 없으면 지금 자리(줄이 있으면 등대 원에 닿지 않게 민다).
//     쫓아오는 적이 포탑 사정거리 안과 지뢰 위를 지나게 된다(포탑 사이로 끌고 다니기). 압박이 holdUntil 아래로 줄거나 holdMax초가 지나면 주민에게.
//  ⑤ 그 밖에는 길 잃은 주민에게(기본 이동의 목표). 데려갈 주민이 없으면 등대 옆 닻을 돈다.
//  ⑥ 설치 쿨다운이 끝났는데 같은 종류 설치물 간격 안이라 막히면 막은 설치물에서 비켜선다(간격 밖으로).
//  모든 이동에 실험 봇 공용 피하기(가까운 적·장판·돌진 띠)와 예측 접촉 피하기를 얹는다. 망치(30 안 적)는 저절로 휘두른다.
// v0.19 「멈추면 뚝딱」: 포탑·토템·허수아비는 멈춰 서야 선다(지뢰는 걷는 동안). 그래서 두 봇 모두 준비된 설치물이 있고
//  둘레가 조용하면(가까운 적·위험 없음) 잠깐 멈춘다(builderStillPause). builder는 같은 종류 간격 안이면(고쳐 세우기가 되므로)
//  먼저 비켜선 뒤 멈춘다(수명이 얼마 안 남은 설치물 곁이면 그대로 멈춰 고친다). builderNaive는 비켜서지 않고 그 자리에 멈춘다.
const BUILD_LISTS = Object.freeze([['turret', 'turrets'], ['mine', 'mines'], ['totem', 'totems'], ['scarecrow', 'scarecrows']]);
// towerHold: 전설 불꽃 요새가 준비됐을 때 멈춰 있는 최대 시간(요새는 멈춘 지 1.5초에 선다, v0.21)
const BUILDER_BOT_STILL = Object.freeze({ safe: 60, holdMax: 1.1, towerHold: 1.75, rest: 0.6, danger: 0.25, repairBelow: 0.3 });

// 막힌 설치: 쿨다운이 0.25초 안으로 끝났는데(또는 멈춰 세울 설치물이 준비됐는데) 피오 자리가 같은 종류 설치물 간격 안이면
// 막은 설치물에서 멀어지는 방향(가까울수록 세게)을 돌려준다. 막히지 않았으면 null. 수명이 repairBelow 아래로 남은 설치물은
// 고쳐 세울 몫이라 막지 않는다(allowRepair).
function builderBlocked(state, allowRepair = true) {
  const builds = state.builds;
  if (!builds) return null;
  const { player } = state;
  let ax = 0;
  let ay = 0;
  let blocked = false;
  for (const [kind, key] of BUILD_LISTS) {
    const soon = kind === 'mine' ? builds.cds[kind] <= 0.25 : (builds.ready || []).includes(kind) || builds.cds[kind] <= 0.25;
    if (!(state.cards.owned[kind] > 0) || !soon || !builds[key]) continue;
    const spacing = BUILDER[kind].spacing || 40;
    for (const item of builds[key]) {
      const dx = player.x - item.x;
      const dy = player.y - item.y;
      const d = Math.hypot(dx, dy);
      if (d >= spacing) continue;
      if (allowRepair && kind !== 'mine' && builderWorn(state, kind, item)) continue;
      blocked = true;
      const w = (spacing - d) / spacing + 0.6;
      if (d < 1e-3) ax += w;
      else {
        ax += (dx / d) * w;
        ay += (dy / d) * w;
      }
    }
  }
  return blocked ? { x: ax, y: ay } : null;
}

// 고쳐 세울 만큼 낡았나: 남은 수명(허수아비는 체력도)이 repairBelow 아래
function builderWorn(state, kind, item) {
  const left = BUILDER_BOT_STILL.repairBelow;
  if (kind === 'scarecrow' && item.maxHp && item.hp / item.maxHp < left) return true;
  if (!Number.isFinite(item.until)) return false;
  const life = kind === 'turret' ? BUILDER.turret.life[0] : kind === 'totem' ? BUILDER.totem.life : BUILDER.scarecrow.life[0];
  return item.until - state.t < life * left;
}

// v0.19 멈춰 세우기: 준비된 설치물이 있고 둘레가 조용하면 멈춘다(true). 최대 holdMax초, 멈춤이 끝나면 rest초는 다시 멈추지 않는다.
// 조용함: 60(+몸) 안에 적이 없고 공용 피하기 힘(가까운 적·예고 장판·덮치는 선·보스 돌진 띠)이 거의 없다.
// aside면 같은 종류 간격 안(고쳐 세우기가 될 자리)에서는 멈추지 않는다(조향의 비켜서기가 먼저 간격 밖으로 뺀다).
function builderStillPause(state, memory, { aside = true } = {}) {
  const builds = state.builds;
  const spec = BUILDER_BOT_STILL;
  const end = () => {
    if (memory.stillSince != null) memory.stillRestUntil = state.t + spec.rest;
    memory.stillSince = null;
    return false;
  };
  // v0.21 전설 불꽃 요새가 준비됐으면 세울 설치물이 없어도 멈춘다(요새는 멈춘 지 LEGEND.fireTower.still초에 선다)
  const tower = fireTowerHud(state);
  const towerWant = Boolean(tower && tower.ready);
  if (!builds || ((!builds.ready || !builds.ready.length) && !towerWant)) return end();
  const { player } = state;
  // v0.20 나루: 배다리 위(설치물을 못 세우는 곳)에서는 멈추지 않는다(Core-N, builder.buildGround와 같은 판정)
  if (state.terrain && blocked(state, player.x, player.y, 'ground')) return end();
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.practice) continue;
    const reach = spec.safe + enemy.radius;
    if ((enemy.x - player.x) ** 2 + (enemy.y - player.y) ** 2 < reach * reach) return end();
  }
  const danger = botDanger(state);
  if (Math.hypot(danger.x, danger.y) > spec.danger) return end();
  if (memory.stillSince == null) {
    if (state.t < (memory.stillRestUntil ?? 0)) return false;
    if (aside && builderBlocked(state)) return false;
    memory.stillSince = state.t;
    memory.stills = (memory.stills || 0) + 1;
  }
  if (state.t - memory.stillSince > (towerWant ? spec.towerHold : spec.holdMax)) return end();
  memory.stillTime = (memory.stillTime || 0) + 1 / 60;
  return true;
}

// 피오 range 안 적 무게(나방 1 · 꼬리물이 1.5 · 재덩이 2, 연습 무리 제외)
function builderPressure(state, range) {
  const { player } = state;
  let w = 0;
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.practice) continue;
    if ((enemy.x - player.x) ** 2 + (enemy.y - player.y) ** 2 > range * range) continue;
    w += enemy.kind === 'moth' ? 1 : enemy.kind === 'biter' ? 1.5 : 2;
  }
  return w;
}

// 닻: 피오 near 안 포탑들의 무게중심. 없으면 null
function turretCentroid(state, near) {
  const { player } = state;
  let cx = 0;
  let cy = 0;
  let count = 0;
  for (const turret of state.builds.turrets) {
    if ((turret.x - player.x) ** 2 + (turret.y - player.y) ** 2 > near * near) continue;
    cx += turret.x;
    cy += turret.y;
    count++;
  }
  return count ? { x: cx / count, y: cy / count, count } : null;
}

// 설치 봇 조향: 목표 방향 + 막힌 설치 비켜서기 + 위험 피하기 + 예측 접촉 피하기
// + (맡기러 가는 길이 아니면) 줄을 데리고 등대 원에 들어가지 않게 원 둘레로 미끄러진다(작은 줄을 우연히 맡겨 충전을 쓰지 않게).
function builderSteer(state, aim, orbit, memory, { aside = true, bank = false } = {}) {
  const avoid = botDanger(state, orbit);
  const dodge = botAvoidContact(state, 10);
  let sx = 0;
  let sy = 0;
  if (aside && !botNearCrossing(state)) {
    const push = builderBlocked(state);
    if (push) {
      sx = push.x * 1.6;
      sy = push.y * 1.6;
      memory.asideTicks = (memory.asideTicks || 0) + 1;
    }
  }
  if (!bank && state.line.length) {
    const LH = state.lighthouse;
    const rel = unit(state.player.x - LH.x, state.player.y - LH.y);
    const edge = LH.radius + 34;
    if (rel.d < edge + 40) {
      const k = (2 * (edge + 40 - rel.d)) / 40;
      sx += (rel.d < 1 ? 0 : rel.x) * k;
      sy += (rel.d < 1 ? 1 : rel.y) * k;
    }
  }
  const v = unit(aim.x + sx + avoid.x * 0.9 + dodge.x, aim.y + sy + avoid.y * 0.9 + dodge.y);
  return { x: v.x, y: v.y };
}

function builderBot(state, base, memory, strategy) {
  if (!state.builds || state.phase !== 'playing') return base;
  if (state.line.some(villager => villager.named === 'nuri')) { memory.hold = null; return base; }
  const { player } = state;
  const LH = state.lighthouse;
  const boss = state.boss && state.boss.state !== 'dead' && state.boss.state !== 'enter' ? state.boss : null;
  const n = state.line.length;
  const charged = LH.charge >= 1 && !LH.pending && !LH.absorbing.length;
  // v0.22 QA 2차: 새벽이 구조 목표에 막혀 있으면(state.dawnBlocked) 1명부터 맡기고 닻 둘레 돌기를 하지 않는다.
  // 보스를 빨리 잡는 도담은 장수풍뎅이가 목표 전에 쓰러지기도 해서, 줄 5명·남은 주민 11명인 채 닻만 돌다 판이 끝나지 않았다(QA 시드 31).
  const blocked = Boolean(state.dawnBlocked);
  const plan = bankPlan(state, strategy.bankAt || 6, n);
  const bankAt = plan.at;
  const loopR = strategy.loopR || 55;
  if (charged && n > 0 && (n >= bankAt || plan.urgent || (boss && n >= 4))) {
    memory.hold = null;
    memory.stillSince = null;
    return builderSteer(state, botAimAt(state, memory, strategy, LH.x, LH.y), null, memory, { bank: true });
  }
  // v0.19 멈춰 세우기(준비된 설치물이 있고 둘레가 조용할 때 잠깐 멈춘다)
  if (builderStillPause(state, memory)) return { x: 0, y: 0 };
  if (boss) {
    // 보스: 기본 이동(돌등 뒤에 서기 · 줄 3명 이상이고 충전이면 등대 · 돌진 띠 비키기) 그대로에 막힌 설치 비켜서기만 얹는다.
    // 돌등 뒤에 서 있으면 포탑·지뢰가 돌등 곁에 쌓이고, 돌등에 박혀 기절한 보스(받는 피해 ×3)를 포탑이 쏜다.
    memory.hold = null;
    const push = botNearCrossing(state) ? null : builderBlocked(state);
    if (!push) return base;
    memory.asideTicks = (memory.asideTicks || 0) + 1;
    const v = unit(base.x + push.x * 1.2, base.y + push.y * 1.2);
    return { x: v.x, y: v.y };
  }
  // 압박이 오면 닻 둘레를 돈다(히스테리시스: holdAt 이상이면 시작, holdUntil 이하이거나 holdMax초가 지나면 끝, 끝난 뒤 holdRest초는 다시 시작하지 않는다).
  const pressure = builderPressure(state, 200);
  const holdAt = strategy.holdAt ?? 7;
  const holdUntil = strategy.holdUntil ?? 3;
  const holdMax = strategy.holdMax ?? 10;
  if (memory.hold && (blocked || pressure <= holdUntil || state.t - memory.hold.since > holdMax)) {
    memory.hold = null;
    memory.holdRestUntil = state.t + (strategy.holdRest ?? 3);
  }
  if (!blocked && !memory.hold && pressure >= holdAt && state.t >= (memory.holdRestUntil ?? 0)) {
    // 닻: 등대 가까이(anchorLH 안)면 등대 둘레(원 밖 70), 아니면 피오 가까운 포탑들의 무게중심, 그것도 없으면 지금 자리
    const fromLH = unit(player.x - LH.x, player.y - LH.y);
    const nearLH = strategy.anchorLH && fromLH.d < strategy.anchorLH;
    const centroid = nearLH ? null : turretCentroid(state, 160);
    const ax = nearLH ? LH.x + (fromLH.d < 1 ? 0 : fromLH.x) * (LH.radius + 70) : centroid ? centroid.x : player.x;
    const ay = nearLH ? LH.y + (fromLH.d < 1 ? 1 : fromLH.y) * (LH.radius + 70) : centroid ? centroid.y : player.y;
    const clear = botClearOfLighthouse(state, ax, ay, loopR);
    const anchor = state.terrain ? botKeepBank(state, clear.cx, clear.cy, loopR) : clear; // 나루: 닻 고리가 강에 걸리지 않게
    const rel = unit(player.x - anchor.cx, player.y - anchor.cy);
    memory.hold = { cx: anchor.cx, cy: anchor.cy, since: state.t, dir: memory.loopDir || (rel.x * player.vy - rel.y * player.vx >= 0 ? 1 : -1) };
    memory.loopDir = memory.hold.dir;
    memory.holds = (memory.holds || 0) + 1;
  }
  if (memory.hold) {
    const hold = memory.hold;
    memory.holdTime = (memory.holdTime || 0) + 1 / 60;
    // 닻 둘레의 적도 피한다(도담은 고리로 감지 않는다: 안쪽 적도 닿으면 아프다)
    return builderSteer(state, botOrbit(state, hold.cx, hold.cy, loopR, hold.dir), null, memory);
  }
  // 주민에게(기본 이동의 목표). 줄이 가득 찼거나 데려갈 주민이 없으면 등대 옆(원 밖)을 닻으로 돈다(충전을 기다리며 포탑을 등대 곁에 모은다).
  const villager = n < lineMax(state) ? botVillager(state) : null;
  if (villager) return builderSteer(state, botAimAt(state, memory, strategy, villager.x, villager.y), null, memory);
  const wait = unit(player.x - LH.x, player.y - LH.y);
  const waitR = n > 0 ? LH.radius + 90 : LH.radius + 50;
  const cx = LH.x + (wait.d < 1 ? 0 : wait.x) * waitR;
  const cy = LH.y + (wait.d < 1 ? 1 : wait.y) * waitR;
  if (state.terrain) {
    // 나루: 등대 옆 닻이 강 건너면 다리로 먼저 건너고, 같은 기슭이면 고리가 강에 걸리지 않게 당긴다
    if (sideOf(state, cy) !== sideOf(state, player.y)) return builderSteer(state, botAimAt(state, memory, strategy, cx, cy), null, memory);
    const bank = botKeepBank(state, cx, cy, loopR);
    return builderSteer(state, botOrbit(state, bank.cx, bank.cy, loopR, memory.loopDir || 1), null, memory);
  }
  return builderSteer(state, botOrbit(state, cx, cy, loopR, memory.loopDir || 1), null, memory);
}

// builderNaive: balanced 이동 그대로(bankAt 6). 배치·비켜서기를 생각하지 않는다.
// v0.19: 포탑·토템·허수아비는 멈춰야 서므로, 맡기러 가는 길이 아니면 준비됐을 때 그 자리에 잠깐 멈춘다(비켜서지 않는다).
function builderNaiveBot(state, base, memory) {
  if (!state.builds || state.phase !== 'playing' || memory.wantBank) return base;
  if (state.line.some(villager => villager.named === 'nuri')) return base;
  if (builderStillPause(state, memory, { aside: false })) return { x: 0, y: 0 };
  return base;
}

const EXPERIMENT_BOTS = { threadLoop: threadLoopBot, threadNaive: threadNaiveBot, grazeRelease: grazeReleaseBot, grazeNaive: grazeNaiveBot, builder: builderBot, builderNaive: builderNaiveBot };
