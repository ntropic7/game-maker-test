// 밤의 진행표: 나방 생성량, 밤의 물결, 재덩이·꼬리물이 등장, 길 잃은 주민 무리 배치, 이름 있는 주민, 보스.
// v0.19 과수원 1탄 장면표(config NIGHT_BEATS, 설계 afterlight-v019-stage1.md §2): 빛갉이 무리·밤송이·썩은 사과·도둑 부엉이,
// 우두머리 2번, 중간 보스 왕밤송이, 물결 4종(포위·몰려옴·돌진 띠·섞임), 보스 5:00(첫 판 4:30).
// v0.20(Core-N) 2탄 나루도 같은 코드로 장면표(FERRY_BEATS)를 돈다. 강 지도에 맞춘 갈래(빛갉이 북쪽 기슭, 포위 호, 기슭 돌진 띠)는
// 모두 state.terrain(나루)이 있을 때만 탄다. 깊은 밤(state.difficulty 'deep')은 나방 ×1.25 · 빛갉이 무리 +1(difficulty.js).
// 첫 판은 첫 60초 안내(온보딩)를 함께 진행한다. 조작은 잠그지 않고, 행동하면 바로 다음 단계로 넘어간다.
// v0.21(Core-R) 10분 과수원 3막(설계 afterlight-v021-growth.md §3): 막 전환(state.act·actAt, 사건 actChange), 밤거미·도깨비불·멧돼지 떼,
// 빛갉이 포위(3막), 우두머리 3번, 중간 보스 2번(왕밤송이·왕거미), 보스 9:00. 첫 판도 1분 뒤로는 보통 판과 같다(옛 첫 판 단축 없음).
// v0.22(Core-A) 빛을 잇는 밤(설계 afterlight-v022-signature.md §3·§8.1): 막은 그 막 보스가 쓰러져야 넘어간다(시간으로는 안 넘어감).
// 장면표 시각은 "명목 시각"이고 그 시각이 속한 막이 실제로 시작한 때로 옮겨 읽는다(beatAt). 적의 세기(나방 수·체력·속도 곡선)는
// "밤 시계"(판 시간)로 읽는다: 막이 일찍 시작해도 뛰지 않고, 보스를 끌어도 멈추지 않는다. 막 보스(state.actBoss)·성난 보스·
// 어둠 껍데기와 우리(captives.js)·빛 머금기(infusion.js)·첫 판 안내 6단계·처음 보는 것 한 줄.
import { ENEMIES, CLUSTER, LINE, NAMED, ONBOARDING, BITERS, EVENTS, EXPERIMENT, MISSION, ACT_BREAK, ENRAGE, CAPTIVES, STEP_DIM } from './config.js';
import { GROWTH_COPY } from './growthCopy.js';
import { clamp, dist2 } from './math.js';
import { emit, makeVillager, eventActive, announce } from './run.js';
import { itemChar } from './items.js';
import { spawnAround, spawnEnemy, spawnElite } from './enemies.js';
import { say } from './line.js';
import { spawnBoss, updateCaged } from './boss.js';
import { spawnHeron } from './heron.js';
import { showRuleTip } from './run.js';
import { spawnMidboss, midbossAlive, fleeMidboss, midbossMothScale, midbossName } from './midboss.js';
import { setupNightLanterns } from './pickups.js';
import { deepScale, deepGnawerExtra, stepInfo } from './difficulty.js';
import { queueEmber } from './embers.js';
import { emberMult } from './emberMult.js';
import { blocked, sideOf, TERRAIN_GROUND } from './terrain.js';
import { armShell, armCaptor, updateShells, cageNamedFor, cageCall, shellState, cagesLeft, v22Text, shellsSummary, captivesSummary } from './captives.js';
import { updateInfusion, infusionHud, infusionSummary } from './infusion.js';
import { KIT_ELITES } from './kit.js';
import { kitAura } from './kitDraft.js';

// v0.24(오너 테스트 #5): 판 중 안내 줄을 줄였다. 물결 시작 안내(WAVE_TIPS)·우두머리 안내(ELITE_TIPS)·빛갉이 첫 줄과 경보·
// 성난 보스 첫 줄·막 보스 경고 줄(shell.bossWarn)은 뺐다. 물결·빛갉이·보스는 "지금 할 일" 줄(objective.js)과 UI 경고 띠(사건)가 말한다.
// 첫 판 안내 문장. "줄이 길수록" 힌트는 아래에서 글자로 비교하므로 한 곳에 둔다(copy-audit §0-2).
const TUTORIAL_TO_LIGHTHOUSE = '등대로 데려가세요';
const TUTORIAL_BANK_AGAIN = '주민을 데려가면 등대 불빛이 터집니다';
const TUTORIAL_FIND_MORE = '많이 데려갈수록 크게 터집니다';

// [시각, 값] 표를 선형으로 읽는다(처음 앞·끝 뒤는 그 끝값)
export function lerpTable(table, t) {
  if (t <= table[0][0]) return table[0][1];
  for (let i = 0; i < table.length - 1; i++) {
    const [t0, v0] = table[i];
    const [t1, v1] = table[i + 1];
    if (t < t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
  }
  return table[table.length - 1][1];
}

export function mothRate(state) {
  const TIMELINE = state.night.timeline;
  // v0.22: 밤 시계(판 시간)로 읽는다. 장수풍뎅이전(보스가 나온 뒤)은 bossMothRate([보스가 나온 뒤 초, 값]). 표가 없는 밤(나루)은 옛 표 그대로.
  const bossTable = state.boss && TIMELINE.bossMothRate;
  let rate = bossTable ? lerpTable(bossTable, state.t - (state.stats.bossAt ?? state.t)) : lerpTable(TIMELINE.mothRate, state.t);
  if (state.firstNight) rate *= state.t < 60 ? TIMELINE.firstNightMothScale : TIMELINE.firstNightEase;
  else if (!state.options.firstVisit) rate *= TIMELINE.laterNightMoth; // 새 밤 첫 방문은 1.0배
  if (eventActive(state, 'fogBridge')) rate *= EVENTS.fogBridge.mothScale;
  if (state.night.mothScale) rate *= state.night.mothScale;
  if (state.options.firstVisit && state.night.firstVisitEase) rate *= state.night.firstVisitEase;
  // 물결마다 나방 배율이 다르다(v0.19: 몰려옴 ×3·섞임 ×3.5, 포위·돌진 띠는 따로 나방을 낸다 ×1)
  if (state.t < state.wave.activeUntil) rate *= state.wave.mult ?? TIMELINE.waveMultiplier;
  // 중간 보스(왕밤송이·왕거미)가 살아 있는 동안 나방은 절반(종류별 mothScale)
  if (midbossAlive(state)) rate *= midbossMothScale(state);
  if (eventActive(state, 'market')) rate *= EVENTS.market.mothScale;
  if (state.experiment) rate *= EXPERIMENT.mothRateByExp[state.experiment] ?? EXPERIMENT.mothRateScale;
  rate *= deepScale(state, 'mothRate'); // v0.20 깊은 밤 · v0.27 단계
  // v0.27 꺼져 가는 밤: 등대가 어두울수록 나방이 더 몰려든다
  if (stepInfo(state).id === 'dim') rate *= 1 + STEP_DIM.crowd * (1 - state.lighthouse.hp / state.lighthouse.maxHp);
  if (state.actBoss && state.actBoss.enraged) rate *= ENRAGE.crowd; // v0.22 성난 보스: 둘레 적 ×1.3
  rate *= emberMult(state, 'crowdRate'); // v0.27 욕심쟁이 등불
  return rate;
}

export function setupNight(state) {
  setupNightLanterns(state); // v0.20 나루 등롱(밤 데이터 lanternPosts). 과수원은 createRun이 이미 놓았다
  setupBeats(state);
  if (!state.firstNight) {
    // 두 번째 판부터는 안내를 건너뛰고 보리 할머니와 주민 한 명이 이미 함께한다.
    const bori = makeVillager(state, state.player.x - 10, state.player.y + 18, { named: 'bori', variant: 0 });
    const friend = makeVillager(state, state.player.x + 10, state.player.y + 36);
    for (const villager of [bori, friend]) {
      villager.status = 'line';
      state.line.push(villager);
    }
    state.stats.maxLine = 2;
    // v0.28 첫 창(무기 고르기)이 열린 동안은 서 있다. 지나온 길이 없으면 주민이 모두 주인공 자리에 겹쳐 선다: 아래쪽에서 걸어온 길을 깔아 둔다
    if (state.draft) {
      const { player } = state;
      state.trail = [];
      for (let back = LINE.spacing * 3; back >= 0; back -= 3) state.trail.push({ x: player.x, y: player.y + back });
    }
    for (let i = 0; i < CLUSTER.activeZones; i++) spawnCluster(state);
  }
}

function activeClusters(state) {
  const ids = new Set();
  for (const villager of state.lost) if (villager.cluster && villager.cluster !== 'caged') ids.add(villager.cluster);
  return ids;
}

export function spawnCluster(state, zoneId = null, named = null) {
  const ZONES = state.night.zones;
  const WORLD = state.world;
  const used = new Set([...activeClusters(state)].map(id => String(id).split(':')[0]));
  const free = ZONES.filter(zone => !used.has(zone.id));
  const zone = zoneId ? ZONES.find(item => item.id === zoneId) : state.rng.pick(free.length ? free : ZONES);
  const far = !named && state.rng.chance(CLUSTER.farChance);
  const anchor = far ? zone.far : zone;
  let size = state.rng.int(CLUSTER.minSize, CLUSTER.maxSize);
  if (far) size = Math.round(size * CLUSTER.farMultiplier);
  const clusterId = `${zone.id}:${state.t.toFixed(1)}`;
  const members = [];
  for (let i = 0; i < size; i++) {
    const angle = (i / size) * Math.PI * 2 + state.rng.range(-0.4, 0.4);
    const r = i === 0 ? 0 : state.rng.range(14, CLUSTER.spread);
    const x = clamp(anchor.x + Math.cos(angle) * r, 30, WORLD.width - 30);
    const y = clamp(anchor.y + Math.sin(angle) * r, 40, WORLD.height - 30);
    const villager = makeVillager(state, x, y, { cluster: clusterId, named: i === 0 ? named : null });
    state.lost.push(villager);
    members.push(villager);
  }
  emit(state, 'clusterAppeared', { x: anchor.x, y: anchor.y, count: size, far, named, zone: zone.id });
  return members;
}

// 실험: 9초·24초에 피오 근처(등대 반대쪽)로 느린 나방 떼. 연습 무리 다음, 새 동작(감기·떼기)을 실전에서 쓰게 한다.
function experimentOpening(state) {
  const director = state.director;
  director.openingDone = director.openingDone || 0;
  const wave = EXPERIMENT.opening[director.openingDone];
  if (!wave || state.t < wave.at) return;
  director.openingDone += 1;
  const { player } = state;
  const lighthouse = state.lighthouse;
  // 등대 반대쪽(피오 바깥쪽)으로. 맵 밖이면 안쪽으로 돌린다.
  let ax = player.x - lighthouse.x;
  let ay = player.y - lighthouse.y;
  const al = Math.hypot(ax, ay) || 1;
  ax /= al;
  ay /= al;
  const turn = state.rng.range(-0.9, 0.9);
  const dirX = ax * Math.cos(turn) - ay * Math.sin(turn);
  const dirY = ax * Math.sin(turn) + ay * Math.cos(turn);
  const d = EXPERIMENT.openingDistance;
  const cx = clamp(player.x + dirX * d, 80, state.world.width - 80);
  const cy = clamp(player.y + dirY * d, 120, state.world.height - 80);
  for (let i = 0; i < wave.count; i++) {
    const a = (i / wave.count) * Math.PI * 2;
    const r = i === 0 ? 0 : 16 + (i % 3) * 14;
    const moth = spawnEnemy(state, 'moth', cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    if (moth) {
      moth.speedScale = EXPERIMENT.openingSpeed;
    }
  }
  emit(state, 'openingSwarm', { x: cx, y: cy, count: wave.count });
}

export function updateDirector(state, dt) {
  const TIMELINE = state.night.timeline;
  const director = state.director;
  const bossDead = state.boss?.state === 'dead';
  // v0.20 새벽이 막힌 동안(누리는 등대, 구조 목표 모자람): 주민 무리가 다시 나오고 나방이 계속 온다
  const waiting = Boolean(state.dawnBlocked);
  if (state.phase !== 'playing' && state.phase !== 'cards') return;
  updateActs(state); // v0.21 막 전환 · v0.22 막 보스가 쓰러지면 다음 막, 성난 보스(판 중 사건은 밤 시계 그대로)
  updateShells(state); // v0.22 어둠 껍데기 닫기·금·경직 면역, 쓰러진 주인의 남은 우리
  updateInfusion(state, dt); // v0.22 빛 머금기 시간·처치 세기, 끝(infuseEnd)
  // v0.21 막 사이 숨 고르기: 쉼표 동안 새 적(나방·물결·장면·재덩이·꼬리물이)은 나오지 않는다. 중간 보스·보스는 예외(아래 updateBeats·보스).
  const resting = actBreakOn(state);
  if (state.experiment) experimentOpening(state);

  // 나방
  if ((!bossDead || waiting) && !resting) {
    director.mothCarry += (bossDead ? Math.min(mothRate(state), MISSION.blockedMothRate) : mothRate(state)) * dt;
    // 장날 동안 새로 생긴 나방은 반딧불 고리로 몰려간다(떼는 최대 swarmCap마리).
    let swarm = eventActive(state, 'market') ? state.enemies.filter(enemy => enemy.goal === 'market' && !enemy.dead).length : Infinity;
    while (director.mothCarry >= 1) {
      director.mothCarry -= 1;
      const toRing = swarm < EVENTS.market.swarmCap;
      spawnAround(state, 'moth', 480, 560, toRing ? { goal: 'market' } : undefined);
      if (toRing) swarm++;
    }
  }

  // 밤의 물결: 5초 전 예고 후 물결마다 다른 장면(v0.19 4종, v0.20 나루는 강에 맞춘 포위 호·기슭 돌진 띠). 쉼표 동안은 기다린다.
  if (!bossDead && !resting) updateWaves(state);
  // v0.19 1탄 장면(빛갉이·밤송이·사과·부엉이·우두머리·중간 보스)
  updateBeats(state);

  // 재덩이
  const lumpsFrom = state.firstNight ? TIMELINE.firstNightLumpsFrom : TIMELINE.lumpsFrom;
  if (state.t >= lumpsFrom && !bossDead && !resting && state.t >= director.nextLumpAt) {
    director.nextLumpAt = state.t + TIMELINE.lumpInterval;
    const alive = state.enemies.filter(enemy => enemy.kind === 'lump' && !enemy.dead).length;
    if (alive < ENEMIES.lump.maxAlive) spawnAround(state, 'lump', 420, 480);
  }

  // 꼬리물이: 줄이 길수록 동시에 더 많이 노린다.
  if (state.t >= TIMELINE.firstBiter && !bossDead && !resting && state.t >= director.nextBiterAt && (!state.firstNight || state.tutorial.done || state.tutorial.flags.biterSpawned)) {
    const n = state.line.length;
    const cap = n ? Math.min(BITERS.capMax + state.cards.owned.longLine, 1 + Math.floor(n / BITERS.capDiv)) : 1;
    const alive = state.enemies.filter(enemy => enemy.kind === 'biter' && !enemy.dead).length;
    if (alive < cap) {
      spawnAround(state, 'biter', 440, 500);
      // 상한이 높을수록(줄이 길수록) 더 자주 다시 나타난다.
      director.nextBiterAt = state.t + 6 / cap;
    } else {
      director.nextBiterAt = state.t + 1;
    }
    // 긴 줄을 오래 끌고 다니면 상한과 무관하게 한 마리를 보낸다(긴 줄의 위험을 실제로 겪게).
    if (n >= BITERS.guaranteeLine) {
      if (director.longLineSince === undefined) director.longLineSince = state.t;
      if (state.t - director.longLineSince >= BITERS.guaranteeAfter) {
        spawnAround(state, 'biter', 440, 500);
        director.longLineSince = state.t;
      }
    } else {
      director.longLineSince = undefined;
    }
  }

  // 주민 무리: 다 데려간 구역은 25초 뒤 다른 구역에 다시 채운다.
  if (!state.firstNight || state.t >= 60 || state.tutorial.done) {
    if (!director.clustersStarted) {
      director.clustersStarted = true;
      const missing = CLUSTER.activeZones - activeClusters(state).size;
      for (let i = 0; i < missing; i++) spawnCluster(state);
    }
    const active = activeClusters(state);
    const scheduled = director.refills.length;
    if (active.size + scheduled < CLUSTER.activeZones && (!bossDead || waiting)) {
      director.refills.push(state.t + (waiting ? MISSION.blockedRefill : CLUSTER.refillDelay));
    }
    director.refills = director.refills.filter(at => {
      if (state.t >= at) {
        if (!state.boss || waiting) spawnCluster(state);
        return false;
      }
      return true;
    });
  }

  // 이름 있는 주민: 80초 슬롯에 도담 또는 랑 한 명(판마다 회전, main.js가 정한다). 랑은 장날의 진행자이기도 하다.
  for (const info of NAMED) {
    if (info.id !== state.options.slot80 || director.namedDone[info.id] || state.t < info.at || state.boss) continue;
    director.namedDone[info.id] = true;
    const members = spawnCluster(state, info.zone, info.id);
    say(state, info.id, info.lines[0], 2.4);
    emit(state, 'namedAppeared', { named: info.id, x: members[0].x, y: members[0].y });
  }

  // 보스(v0.21 과수원 9:00, 첫 판도 같다. 나루 5:00). 남은 중간 보스는 보스가 오면 떠난다.
  if (!director.bossWarned && state.t >= bossWarnAt(state)) {
    director.bossWarned = true;
    emit(state, 'bossWarning', { boss: state.night.boss });
  }
  if (!state.boss && state.t >= bossArriveAt(state)) {
    if (state.night.boss === 'heron') spawnHeron(state);
    else {
      spawnBoss(state);
      armActBoss(state, state.boss); // v0.22 3막 보스: 껍데기 셋·우리 셋(누리는 옛 길 그대로)
    }
  }
  // 보스가 오면(어떤 길로든) 남은 왕밤송이는 보상 없이 떠난다
  if (state.boss && midbossAlive(state)) fleeMidboss(state);
  // 나루 첫 안내: 8초(또는 적이 처음 강 앞에서 머뭇거릴 때) 규칙을 한 줄로 알려 준다(프로필당 1회).
  // 검토 게이트 P0: 40초는 늦었다. 첫 판 첫 행동 전에 "적은 돌다리로만"을 읽게 한다.
  if (state.terrain && !director.ferryTip && (state.stats.stalls > 0 || state.t > 8)) {
    director.ferryTip = true;
    showRuleTip(state, 'ferryRule', '적은 돌다리로만 건너옵니다', 3.6);
  }
  updateCaged(state, dt);
}

// ── 첫 판 안내 ──
const STEPS = ['move', 'moths', 'bori', 'second', 'toLighthouse', 'bank', 'free', 'secondBank', 'done'];

function setStep(state, step, hint = null, tone = null) {
  state.tutorial.step = step;
  state.tutorial.stepAt = state.t;
  state.tutorial.hint = hint;
  state.tutorial.tone = hint ? tone : null; // 힌트 색(hud.hintTone)
  emit(state, 'tutorial', { step, hint });
}

export function updateTutorial(state, dt) {
  const tutorial = state.tutorial;
  if (state.firstNight) updateTeach(state); // v0.22 첫 판 안내 6단계(옛 단계가 끝난 뒤에도 이어진다)
  if (tutorial.done) return;
  const { player } = state;
  const elapsed = state.t - tutorial.stepAt;
  if (player.moving) tutorial.moved += Math.hypot(player.vx, player.vy) * dt;
  const flags = tutorial.flags;
  // 행동하면 바로, 안 해도 6초 뒤 다음 단계(잠금 없음).
  const timeout = elapsed >= ONBOARDING.stepTimeout;
  switch (tutorial.step) {
    case 'move':
      if (tutorial.moved > 40 || timeout) {
        setStep(state, 'moths');
        for (let i = 0; i < ONBOARDING.firstMoths; i++) {
          const moth = spawnEnemy(state, 'moth', player.x - 70 + i * 70, player.y - 230 - (i % 2) * 30, { speedScale: ONBOARDING.slowMothSpeed / ENEMIES.moth.speed, scripted: true });
          flags[`moth${i}`] = moth.id;
        }
      }
      break;
    case 'moths': {
      const alive = state.enemies.some(enemy => enemy.scripted && !enemy.dead);
      if (!alive || timeout) {
        // v0.22 안내 1단계(rescue): 보리 구하기
        setStep(state, 'bori', teach(state, 'rescue'), 'info');
        say(state, 'bori', NAMED[0].lines[0], 2.6);
      }
      break;
    }
    case 'bori': {
      const joined = state.line.some(villager => villager.named === 'bori');
      if (joined || timeout) {
        setStep(state, 'second');
        if (!state.lost.some(villager => villager.tutorialSecond) && !state.line.some(villager => villager.tutorialSecond)) {
          const villager = makeVillager(state, ONBOARDING.second.x, ONBOARDING.second.y, { variant: 1 });
          villager.tutorialSecond = true;
          state.lost.push(villager);
        }
        for (let i = 0; i < ONBOARDING.approachMoths; i++) {
          const angle = -Math.PI / 2 + (i - 2.5) * 0.4;
          spawnEnemy(state, 'moth', player.x + Math.cos(angle) * 300, player.y + Math.sin(angle) * 300, { speedScale: 0.85 });
        }
      }
      break;
    }
    case 'second': {
      const joined = state.line.some(villager => villager.tutorialSecond);
      if (joined || timeout) {
        // v0.22 안내 2단계(bank): 등대에 맡기기
        setStep(state, 'toLighthouse', teach(state, 'bank') || TUTORIAL_TO_LIGHTHOUSE, 'info');
        flags.beam = true;
        for (let i = 0; i < ONBOARDING.chaseMoths; i++) {
          const angle = Math.PI / 2 + (i - 3.5) * 0.3;
          spawnEnemy(state, 'moth', player.x + Math.cos(angle) * 260, player.y + Math.sin(angle) * 260, { speedScale: 0.9 });
        }
      }
      break;
    }
    case 'toLighthouse':
      if (state.lighthouse.pending || state.stats.banks > 0) {
        setStep(state, 'bank');
        flags.beam = false;
      } else if (elapsed > 10) {
        // 등대로 가지 않아도 잠그지 않는다: 안내를 접고 다음 상황을 연다.
        flags.beam = false;
        enterFree(state, null);
      }
      break;
    case 'bank':
      if (state.stats.cards.length > 0 || (state.stats.banks > 0 && elapsed > 8)) {
        // 첫 카드 뒤에는 다음 할 일(더 많은 주민 찾기)을 2.5초만 짧게 알려 준다.
        enterFree(state, TUTORIAL_FIND_MORE);
      }
      break;
    case 'free':
      if (flags.findHintAt && state.t - flags.findHintAt > 3 && tutorial.hint === TUTORIAL_FIND_MORE) {
        tutorial.hint = null;
        tutorial.tone = null;
        emit(state, 'tutorial', { step: 'free', hint: null });
      }
      if (state.stats.banks >= 2 || elapsed > 22) {
        setStep(state, 'done');
        tutorial.done = true;
      }
      break;
    default:
      break;
  }
}

// 자유 선택 지점: 왼쪽 어둠에 주민 3명과 꼬리물이, 오른쪽에 주민 1명.
function enterFree(state, hint) {
  const flags = state.tutorial.flags;
  setStep(state, 'free', hint);
  flags.findHintAt = state.t;
  const left = ONBOARDING.freeLeft;
  for (let i = 0; i < 3; i++) state.lost.push(makeVillager(state, left.x + (i - 1) * 24, left.y + (i % 2) * 20, { cluster: 'tutorial-left' }));
  state.lost.push(makeVillager(state, ONBOARDING.freeRight.x, ONBOARDING.freeRight.y, { cluster: 'tutorial-right' }));
  spawnEnemy(state, 'biter', left.x - 90, left.y - 120, { cooldown: 2.5 });
  flags.biterSpawned = true;
  emit(state, 'clusterAppeared', { x: left.x, y: left.y, count: 3, zone: 'west' });
  emit(state, 'clusterAppeared', { x: ONBOARDING.freeRight.x, y: ONBOARDING.freeRight.y, count: 1, zone: 'east' });
}

// 첫 판 전용 팁: 안내 단계가 끝난 뒤에도 핵심 규칙(꼬리 위험, 등대 맡기기)을 한 번씩 보여 준다.
// v0.24(오너 테스트 #5): '떨어진 주민을 데리러 가!' 줄은 뺐다(떨어진 주민 머리 위 되찾기 원형 타이머가 보여 준다).
export function updateFirstNightTips(state) {
  const WORLD = state.world;
  if (!state.firstNight || state.phase !== 'playing') return;
  const flags = state.tutorial.flags;
  // 두 번째 맡기기 뒤 약한 꼬리물이 한 마리로 "꼬리를 지키며 키우는 긴장"을 한 번 겪게 한다.
  if (!flags.teachBiter && state.stats.banks >= 2 && state.t >= 50 && state.line.length >= 2 && !state.boss) {
    flags.teachBiter = true;
    const tail = state.line[state.line.length - 1];
    const away = Math.atan2(tail.y - state.player.y, tail.x - state.player.x);
    spawnEnemy(state, 'biter', clamp(tail.x + Math.cos(away) * 230, 30, WORLD.width - 30), clamp(tail.y + Math.sin(away) * 230, 30, WORLD.height - 30), { hp: 80, maxHp: 80, cooldown: 0.8, teach: true });
  }
  // 아직 한 번도 맡기지 않았는데 줄이 생겼으면 20초마다 등대를 다시 알려 준다.
  if (state.stats.banks === 0 && state.line.length >= 2 && state.tutorial.step !== 'toLighthouse') {
    const key = `lh-${Math.floor(state.t / 20)}`;
    if (!flags[key]) {
      flags[key] = true;
      state.tip = { text: TUTORIAL_BANK_AGAIN, until: state.t + 2.6, tone: 'info' };
    }
  }
}

export const TUTORIAL_STEPS = STEPS;

// ── v0.22 첫 판 안내 단계(Core-A, 설계 §8.1) ──
// rescue(움직이기·보리 구하기) → bank(등대에 맡기기) → infuse(3명 이상 맡겨 첫 머금기) → card(첫 카드 창) → boss(첫 막 보스가 나올 때).
// 막히지 않는다(단계는 그 일이 일어날 때 한 줄을 띄울 뿐, 아무것도 안 해도 판은 흐른다).
// v0.23(오너 테스트 #4): 껍데기·작은 포획자를 없애 captor 단계(옛 5단계, 포획자 껍데기)를 뺐다. boss는 옛 "왕밤송이가 처음 껍데기를 닫을 때"에서
// "첫 막 보스가 나올 때 한 번"(armActBoss)으로 옮겼다. 그래서 5단계다.
// 첫 판 0~60초 규칙 보호는 옛 단계(move~free)가 그대로 맡는다. 단계 글은 작가 GROWTH_COPY.v22.tutorial[단계](없으면 자리 표시 글).
// state.tutorial.stage(마지막으로 띄운 단계) · state.tutorial.stages { 단계: 띄운 시각 } · 사건 tutorialStage { stage, index, text }
export const TEACH_STAGES = Object.freeze(['rescue', 'bank', 'infuse', 'card', 'boss']);
const TEACH_TEXT = Object.freeze({
  rescue: '할머니를 구하세요',
  bank: TUTORIAL_TO_LIGHTHOUSE,
  infuse: '3명 이상 데려가면 무기가 폭주합니다',
  card: '',
  boss: '보스를 잡으면 2막으로 넘어갑니다',
});

// 단계 글을 한 번만 낸다(이미 띄웠으면 null)
function teach(state, stage) {
  if (!state.firstNight) return null;
  const tutorial = state.tutorial;
  const memo = tutorial.stages || (tutorial.stages = {});
  if (memo[stage] !== undefined) return null;
  memo[stage] = state.t;
  tutorial.stage = stage;
  const text = v22Text(state, 'tutorial', stage, TEACH_TEXT[stage]);
  emit(state, 'tutorialStage', { stage, index: TEACH_STAGES.indexOf(stage) + 1, text });
  return text;
}

// 옛 단계 밖에서 일어나는 단계(3~5): 일어난 순간 안내 줄에 띄운다
function updateTeach(state) {
  const director = state.director;
  // 3 첫 머금기
  if (state.infusion && !(state.tutorial.stages && state.tutorial.stages.infuse !== undefined)) {
    const text = teach(state, 'infuse');
    if (text) announce(state, null, text, 3, 'gold');
  }
  // 4 첫 카드 창(무기·장비 설명은 UI가 카드에 붙인다. 여기서는 아이콘 한 줄)
  if (state.cards.offer && !(state.tutorial.stages && state.tutorial.stages.card !== undefined)) {
    const text = teach(state, 'card');
    if (text) announce(state, null, text, 3.4, 'info');
  }
  // 5 첫 막 보스가 나올 때(armActBoss가 director.teach에 적는다. 보스 경고 한 줄 대신 이 단계 글을 띄운다)
  const pending = director.teach;
  if (pending) {
    director.teach = null;
    const text = teach(state, pending.stage);
    if (text) announce(state, null, text, 3.6, 'danger');
  }
}

// ── v0.23 처음 보는 것(UI 팀): v0.22의 처음 보는 것 한 줄(등롱 · 봉인 상자 · 부엉이 · 시험 칸, updateFirstSeen)은 멈춤 카드로 옮겼다.
// 감지는 core/meet.js(sim.stepNight 끝, 사건 meet만 낸다), 카드 글은 ui/meetCards.js(도감과 한 표), 멈춤 · 프로필 1회는 main.js ──

// ───────── v0.19 1탄 장면표(NIGHT_BEATS) ─────────
// 진행자를 멈춘 테스트(helpers clearWorld가 mothCarry를 −1e9로 둔다)에서는 새 장면의 적도 나오지 않는다.
// 시각은 그대로 흘러 예고·시작 사건(물결)만 나간다. director.quiet(true/false)를 두면 그 값이 우선한다.
export function beatsQuiet(state) {
  const quiet = state.director.quiet;
  return quiet === undefined ? state.director.mothCarry < -1e6 : Boolean(quiet);
}

// 보스가 오는 시각: 진행표(과수원 9:00, 나루 5:00). v0.21: 첫 판 단축(4:30)은 없앴다.
// v0.22: 과수원은 3막 시작 + 1:40(명목 540 − 440). 3막이 아직이면 "앞 막 보스가 지금 쓰러진다"고 본 예상 시각(늘 지금보다 뒤, 유한).
export function bossArriveAt(state) {
  return beatEta(state, state.night.timeline.bossArrive);
}

export function bossWarnAt(state) {
  return beatEta(state, state.night.timeline.bossWarning);
}

// ── v0.22 막 시계(Core-A) ──
// 장면표의 시각(NIGHT_BEATS·TIMELINE)은 명목 시각이다. 명목 T가 속한 막 n(ACTS[n].at ≤ T)이 실제로 시작한 때 s_n이면 T는 s_n + (T − at_n)에 온다.
// director.actStarts[n] = 실제 시작 시각(1막 0). 막이 없는 밤(나루)은 T 그대로.
function nominalAct(acts, T) {
  let act = acts[0];
  for (const item of acts) if (T >= item.at) act = item;
  return act;
}

function actStartOf(state, n) {
  const starts = state.director.actStarts;
  const start = starts ? starts[n] : undefined;
  if (start !== undefined && start !== null) return start;
  // 막 번호만 바꾼 옛 테스트(state.act를 직접 둔 판): 그 막은 명목대로 시작한 것으로 본다
  if ((state.act || 1) >= n) {
    const act = state.night.acts.find(item => item.n === n);
    return act ? act.at : 0;
  }
  return null;
}

// 명목 T가 실제로 오는 때. 그 막이 아직 시작하지 않았으면 Infinity(오지 않는다).
export function beatAt(state, T) {
  const acts = state.night.acts;
  if (!acts) return T;
  const act = nominalAct(acts, T);
  if (act.n <= 1) return T;
  const start = actStartOf(state, act.n);
  return start === null ? Infinity : start + (T - act.at);
}

// 화면·예고용 예상 시각: 아직 시작하지 않은 막은 앞 막 보스가 지금 쓰러진다고 보고 잡는다(늘 지금보다 뒤이거나 같다, 유한).
// 명목 길이가 0보다 긴 것(보스 예고·도착, 사건)만 이 값으로 "오는지"를 본다(beatAt과 달리 막 시작 순간의 것은 미리 올 수 있어서).
export function beatEta(state, T) {
  const acts = state.night.acts;
  if (!acts) return T;
  const target = nominalAct(acts, T);
  let start = 0;
  let at = acts[0].at;
  for (const act of acts) {
    if (act.n > target.n) break;
    if (act.n <= 1) continue;
    const real = actStartOf(state, act.n);
    start = real !== null ? real : Math.max(state.t, start + (act.at - at));
    at = act.at;
  }
  return start + (T - target.at);
}

// 지금의 명목 시각(장면표의 [시각, 수] 표·문턱을 읽을 때): 지금 막 안에서만 흐른다(다음 막의 것은 그 막이 시작해야 온다)
export function nightNominal(state) {
  const acts = state.night.acts;
  if (!acts) return state.t;
  const n = state.act || 1;
  const act = acts.find(item => item.n === n) || acts[0];
  const next = acts.find(item => item.n === n + 1);
  const start = n <= 1 ? 0 : actStartOf(state, n) ?? act.at;
  const nominal = act.at + (state.t - start);
  return next ? Math.min(nominal, next.at - 0.001) : nominal;
}

// ── v0.21 막(Core-R) ── 밤 정의의 acts(과수원 ACTS)대로 at초에 n막. 막이 없는 밤(나루)은 판 내내 1막이다.
// state.act(1|2|3) · state.actAt(그 막 시작 시각, 장면표 시각) · 사건 actChange {act, name, banner}(이름은 작가 GROWTH_COPY.acts)
export function actName(n) {
  const act = GROWTH_COPY.acts && GROWTH_COPY.acts[n];
  return act ? act.name : null;
}

function updateActs(state) {
  const acts = state.night.acts;
  if (!acts) return;
  // 쉼표가 끝났으면 거둔다. 사건 actBreakEnd {act, sub}: 적이 다시 나오는 순간이라 그 막의 새 위협 한 줄(작가 GROWTH_COPY.acts[n].sub)을
  // 경고 띠로 띄운다(UI). 음악·하늘이 다음 막으로 들어가는 신호로도 쓸 수 있다.
  if (state.actBreak && state.t >= state.actBreak.until) {
    const copy = GROWTH_COPY.acts && GROWTH_COPY.acts[state.actBreak.act];
    emit(state, 'actBreakEnd', { act: state.actBreak.act, sub: copy ? copy.sub || null : null });
    state.actBreak = null;
  }
  // v0.22: 막은 그 막 보스(state.actBoss)가 쓰러져야(떠나도) 넘어간다. 시간으로는 넘어가지 않는다.
  const director = state.director;
  const ab = state.actBoss;
  if (ab) {
    const owner = director.actBossRef;
    const gone = !owner || (owner.type === 'beetle' ? owner.state === 'dead' : owner.dead);
    if (gone) {
      if (director.bossKilledAt) director.bossKilledAt[ab.act] = Math.round(state.t * 10) / 10;
      state.actBoss = null;
      director.actBossRef = null;
      const next = acts.find(item => item.n === ab.act + 1);
      if (next) startAct(state, next, ab.kind);
    } else if (!ab.enraged && state.t >= ab.enrageAt) {
      enrageActBoss(state, ab, owner);
    }
  }
}

// 다음 막을 연다(보스가 쓰러진 틱 다음): state.act·actAt, 사건 actChange, 그 막 장면 타이머, 숨 고르기·막 선물
// from = 방금 쓰러진 막 보스의 종류(불씨 능력 창이 그 보스의 능력을 꼭 하나 넣는다)
function startAct(state, act, from = null) {
  const director = state.director;
  state.act = act.n;
  state.actAt = state.t;
  if (director.actStarts) director.actStarts[act.n] = state.t;
  const copy = GROWTH_COPY.acts && GROWTH_COPY.acts[act.n];
  emit(state, 'actChange', { act: act.n, name: copy ? copy.name : null, banner: copy ? copy.banner : null });
  rescheduleBeats(state, act.n);
  if (act.n >= 2) startActBreak(state, act, from);
}

// 그 막에서 처음 나오는 장면(밤거미·도깨비불·부엉이·멧돼지 등)의 첫 시각을 실제 막 시작에 맞춘다
const BEAT_FROM = Object.freeze([['nextGnawerAt', 'gnawers'], ['nextBurrAt', 'burrs'], ['nextAppleAt', 'apples'], ['nextOwlAt', 'owls'], ['nextSpiderAt', 'spiders'], ['nextWispAt', 'wisps'], ['nextBoarAt', 'boars']]);
function rescheduleBeats(state, n) {
  const beats = state.night.beats;
  const beat = state.director.beat;
  const acts = state.night.acts;
  if (!beats || !beat || !acts) return;
  for (const [key, id] of BEAT_FROM) {
    const spec = beats[id];
    if (!spec || spec.from === undefined || nominalAct(acts, spec.from).n !== n) continue;
    beat[key] = beatAt(state, spec.from);
  }
}

// ── v0.22 막 보스(Core-A, 설계 §3.1·§3.2·§3.3) ──
// state.actBoss = { act, kind, id, spawnAt, enrageAt, enraged } | null. 주인 객체(중간 보스 적 또는 state.boss)는 director.actBossRef.
// 나오면 우리 셋(각 3명)을 진다. 이름 있는 사람은 마지막 우리(왕밤송이 모루·왕거미 랑, captives.cageNamedFor).
// v0.23: 껍데기는 닫지 않는다(config SHELL.at = []). 보스가 쓰러지면 그 자리에서 우리가 한꺼번에 열린다(captives.updateShells).
// 나올 때 한 줄: 첫 판의 첫 막 보스는 안내 단계 boss(다음 막·풀려남을 함께 말한다, updateTeach가 띄운다). 우리 안 이름 있는 사람은 부른다(cageCall).
// v0.24(오너 테스트 #5): 그 밖의 보스 경고 줄(shell.bossWarn "보스 등에 사람이 갇혔어!")은 뺐다. 보스는 지금 할 일 줄이 말한다.
export function armActBoss(state, owner) {
  const acts = state.night.acts;
  if (!acts || !owner) return;
  const act = acts.find(item => item.n === (state.act || 1)) || acts[0];
  const kind = owner.type === 'beetle' ? 'beetle' : owner.kind;
  state.actBoss = { act: act.n, kind, id: owner.id, spawnAt: state.t, enrageAt: stepInfo(state).id === 'moon' ? state.t + 1.5 : state.t + (act.enrageAfter ?? Infinity), enraged: false }; // v0.27 붉은 달 밤: 처음부터 분노
  state.director.actBossRef = owner;
  armShell(state, owner, { cages: CAPTIVES.cages, perCage: CAPTIVES.perCage, named: cageNamedFor(state, kind) });
  const teachBoss = state.firstNight && !(state.tutorial.stages && state.tutorial.stages.boss !== undefined);
  if (teachBoss) state.director.teach = { stage: 'boss', at: state.t };
  if (!beatsQuiet(state)) cageCall(state, owner);
}

// 성난 보스: 걷기 ×ENRAGE.speed(중간 보스는 enemy.speed, 장수풍뎅이는 boss.js가 boss.enraged를 본다), 공격 간격 ×pace(각 패턴 파일),
// 둘레 적(나방 생성) ×crowd(mothRate). 사건 bossEnrage { kind, id }(UI 경고 띠 boss.enrage).
// v0.24(오너 테스트 #5): 처음 보는 것 한 줄('seen-enrage')은 뺐다. 성남은 지금 할 일 줄과 경고 띠가 말한다.
function enrageActBoss(state, ab, owner) {
  ab.enraged = true;
  owner.enraged = true;
  if (owner.type !== 'beetle' && owner.speed) owner.speed *= ENRAGE.speed;
  emit(state, 'bossEnrage', { kind: ab.kind, id: ab.id });
}

// 막 보스의 명목 등장 시각(진행 막대): 1막·2막은 장면표 중간 보스(그 막 보스 종류), 3막은 TIMELINE.bossArrive
function actBossNominal(state, n) {
  const act = state.night.acts && state.night.acts.find(item => item.n === n);
  if (!act) return state.night.timeline.bossArrive;
  if (act.boss === 'beetle') return state.night.timeline.bossArrive;
  const beats = state.night.beats;
  const mb = beats ? beatMidbosses(beats).find(item => item.kind === act.boss) : null;
  return mb ? mb.at : state.night.timeline.bossArrive;
}

// ── v0.21 막 사이 숨 고르기(D5) ── 2막·3막 시작에 ACT_BREAK.dur초 쉼표.
// - state.actBreak = { act, until }(until = 막 시작 시각 + dur) · 사건 actBreak {act, dur}(소리: 등대 종) · hud.actBreak(남은 초)
// - 막 선물: 보통 레벨업 카드 흐름을 빛 없이 한 번 연다(카드 창은 맡기기·메아리가 끝나면 열린다). 사건 actGift {act}
// - 화면의 나방은 쉼표 동안 빛을 피해 바깥으로 물러난다(enemy.retreatUntil, enemies.updateMoth). 우두머리·연습·장날 나방은 그대로.
// - 쉼표 안에 올 차례였던 장면 타이머는 dur만큼 미룬다(쉼표가 끝나는 순간 한꺼번에 쏟아지지 않게, 간격은 그대로).
// - 중간 보스가 아직 살아 있어도 쉼표는 미루지 않는다(PM 결정): 새 적만 멈추고 중간 보스와는 계속 싸운다.
// 진행자를 멈춘 테스트(beatsQuiet)에서는 쉼표를 두지 않는다(막 번호만 바뀐다).
function startActBreak(state, act, from = null) {
  if (beatsQuiet(state)) return;
  const dur = ACT_BREAK.dur;
  const until = state.t + dur; // v0.22: 막은 보스가 쓰러진 때 시작한다(명목 at이 아니라 지금)
  state.actBreak = { act: act.n, until };
  const director = state.director;
  const beat = director.beat;
  if (beat) {
    for (const key of ['nextGnawerAt', 'nextBurrAt', 'nextAppleAt', 'nextOwlAt', 'nextSpiderAt', 'nextWispAt', 'nextBoarAt']) {
      if (beat[key] < until) beat[key] += dur;
    }
  }
  if (director.nextLumpAt < until) director.nextLumpAt += dur;
  if (director.nextBiterAt < until) director.nextBiterAt += dur;
  for (const enemy of state.enemies) {
    if (enemy.kind !== 'moth' || enemy.dead || enemy.elite || enemy.scripted || enemy.practice || enemy.goal) continue;
    enemy.retreatUntil = until;
  }
  emit(state, 'actBreak', { act: act.n, dur });
  // 숨 고르기 한마디는 누리만(작가 GROWTH_COPY.actBreak.nuri[캐릭터][막]). 누리는 아직 갇혀 있어 안내 줄에 누리 목소리로 띄운다.
  const lines = GROWTH_COPY.actBreak && GROWTH_COPY.actBreak.nuri && GROWTH_COPY.actBreak.nuri[itemChar(state)];
  const line = lines && lines[act.n];
  if (line) announce(state, 'nuri', line, 3, 'info');
  // 막 선물: 빛 없이 레벨업 카드 한 번(state.level은 그대로, 고를 카드 창만 하나 더)
  // v0.27: 불씨 능력이 있는 판은 레벨업 카드 대신 되찾은 불씨의 능력을 고른다(창이 두 번 겹쳐 열리지 않게)
  // (막은 보스가 쓰러진 틱에 넘어가고 불씨 수는 그 뒤에 센다. 그래서 어느 보스인지는 막이 알려 준다)
  if (!queueEmber(state, from)) state.cards.pendingLevels += 1;
  emit(state, 'actGift', { act: act.n, ember: Boolean(state.embers.open) });
}

// 지금 막 사이 쉼표인가
export function actBreakOn(state) {
  return Boolean(state.actBreak) && state.t < state.actBreak.until;
}

// 판 시작에 장면 진행 상태를 만든다(setupNight가 부른다). 물결 목록은 이 판에 맞춰 고친 사본이다.
// 장면표의 중간 보스 목록: v0.21 midbosses [{kind, warning, at}], 옛 장면표(나루)는 midboss 하나(왕밤송이)
function beatMidbosses(beats) {
  if (beats.midbosses) return beats.midbosses;
  return beats.midboss ? [{ kind: 'kingBurr', warning: beats.midboss.warning, at: beats.midboss.at }] : [];
}

function setupBeats(state) {
  const beats = state.night.beats || null;
  const TIMELINE = state.night.timeline;
  const director = state.director;
  // v0.21: 첫 판도 물결 수 그대로(옛 첫 판 돌진 띠 ×0.6 없음)
  director.waves = beats
    ? beats.waves.map(wave => ({ ...wave }))
    : TIMELINE.waves.map(at => ({ at, kind: 'surge', mult: TIMELINE.waveMultiplier, dur: TIMELINE.waveDuration }));
  // v0.22 막 시계: 막마다 실제 시작 시각(1막 0)과 막 보스가 쓰러진 시각(요약 acts), 껍데기 주인 목록(captives.js)
  director.actStarts = [null, 0, null, null];
  director.bossKilledAt = [null, null, null, null];
  director.actBossRef = null;
  director.shellOwners = [];
  state.actBoss = null;
  state.infusion = null;
  state.act = 1; // (beatAt이 막 번호를 읽는다: 아래 첫 시각을 정하기 전에 1막으로)
  // 첫 시각은 명목 시각을 실제로 옮긴 값(2막·3막 것은 그 막이 시작할 때 rescheduleBeats가 다시 정한다. 그 전에는 Infinity)
  director.beat = beats ? {
    nextGnawerAt: beatAt(state, beats.gnawers.from),
    gnawerGroups: 0,
    nextBurrAt: beatAt(state, beats.burrs.from),
    nextAppleAt: beatAt(state, beats.apples.from),
    nextOwlAt: beatAt(state, beats.owls.from),
    // v0.21 새 적(장면표에 없으면 오지 않는다: 나루)
    nextSpiderAt: beats.spiders ? beatAt(state, beats.spiders.from) : Infinity,
    nextWispAt: beats.wisps ? beatAt(state, beats.wisps.from) : Infinity,
    nextBoarAt: beats.boars ? beatAt(state, beats.boars.from) : Infinity,
    boarHerds: 0,
    elitesDone: 0,
    // 중간 보스 목록(과수원 midbosses 2번, 나루는 옛 midboss 1번)에서 예고·등장한 수
    midbossWarnIndex: 0,
    midbossSpawnIndex: 0,
    midbossWarned: false,
    midbossSpawned: false,
  } : null;
  director.midboss = null;
  // v0.21 막·거미줄 판(그림·HUD가 판 시작부터 읽는다)
  state.act = 1;
  state.actAt = 0;
  state.actBreak = null;
  state.webs = [];
  state.wave.kind = null;
  state.wave.mult = 1;
  state.wave.current = 0;
  Object.assign(state.stats, { midbossAt: null, midbossDefeatedAt: null, midbosses: [], elites: 0, stolen: 0, gnawersKilled: 0 });
  // v0.22 요약 칸(판 시작부터 0)
  state.stats.shells = { closed: 0, broken: 0, cracked: 0 };
  state.stats.captives = { freed: 0, banked: 0, named: [] };
  state.stats.infusion = { count: 0, time: 0, kills: 0, mark: 0 };
  // HUD 진행 막대 표식(물결·우두머리·중간 보스·보스). 판 중 사건 표식은 hud.event가 따로 준다.
  // v0.22: at은 명목 시각(nominal)을 지금 예상으로 옮긴 값이다(nightHud가 매번 beatEta로 다시 잰다)
  const marks = director.waves.map((wave, i) => ({ kind: 'wave', at: wave.at, nominal: wave.at, index: i + 1, wave: wave.kind }));
  if (beats) {
    for (const elite of elitesOf(state, beats)) marks.push({ kind: 'elite', at: elite.at, nominal: elite.at, ...(elite.captor ? { captor: true } : null) });
    for (const mb of beatMidbosses(beats)) marks.push({ kind: 'midboss', at: mb.at, nominal: mb.at, midboss: mb.kind });
  }
  marks.push({ kind: 'boss', at: state.night.timeline.bossArrive, nominal: state.night.timeline.bossArrive });
  marks.sort((a, b) => a.at - b.at);
  director.marks = marks;
}

// v0.28 주워 쓰는 판(과수원)은 속성을 품은 대장 다섯(kit.js KIT_ELITES). 첫 판과 나루는 원래 시각에 속성만 품는다
function elitesOf(state, beats) {
  return state.draft && state.night.acts && !state.firstNight ? KIT_ELITES : beats.elites;
}

// 물결: 예고(waveWarning) → 시작(waveStart). index는 몇 번째 물결인지(1부터).
function updateWaves(state) {
  const director = state.director;
  const waves = director.waves || [];
  const wave = waves[state.wave.index];
  if (!wave) return;
  const warningLead = state.night.beats ? state.night.beats.waveWarning : state.night.timeline.waveWarning;
  const at = beatAt(state, wave.at); // v0.22: 그 물결이 속한 막의 실제 시작에 맞춘 시각(막이 아직이면 Infinity)
  if (state.wave.warningAt === null && state.t >= at - warningLead) {
    state.wave.warningAt = state.t;
    // 돌진 띠는 예고 때 방향을 정한다(화면 가장자리 화살표가 그쪽을 가리키게)
    if (wave.kind === 'stream') pickStreamDir(state, wave);
    emit(state, 'waveWarning', { index: state.wave.index + 1, kind: wave.kind, at, dirX: wave.dirX, dirY: wave.dirY });
  }
  if (state.t >= at) {
    state.wave.activeUntil = at + wave.dur;
    state.wave.mult = wave.mult || 1;
    state.wave.kind = wave.kind;
    state.wave.index += 1;
    state.wave.current = state.wave.index;
    state.wave.warningAt = null;
    const detail = startWave(state, wave);
    emit(state, 'waveStart', { index: state.wave.index, kind: wave.kind, dur: wave.dur, ...detail });
  }
}

// 물결 장면의 적을 낸다. 사건 상세(자리·수)를 돌려준다.
function startWave(state, wave) {
  const { player } = state;
  if (beatsQuiet(state)) return { x: player.x, y: player.y, count: 0 };
  if (wave.kind === 'ring') {
    // 피오 둘레 반지름 r에 원으로 나타나 느리게 좁혀 온다(dur초 동안 speed)
    const scale = wave.speed / ENEMIES.moth.speed;
    // v0.20 나루(side): 피오가 선 기슭 쪽 호에만 같은 수를 고르게 놓는다(강 건너·물 위 자리는 건너뛴다. 남은 쪽은 강이 막는다)
    const arc = wave.side && state.terrain ? ringArc(state, wave.r) : null;
    let count = 0;
    for (let i = 0; i < wave.count; i++) {
      const a = arc ? arc[Math.floor((i * arc.length) / wave.count)] : (i / wave.count) * Math.PI * 2;
      const x = clamp(player.x + Math.cos(a) * wave.r, -20, state.world.width + 20);
      const y = clamp(player.y + Math.sin(a) * wave.r, -20, state.world.height + 20);
      if (spawnEnemy(state, 'moth', x, y, { formUntil: state.t + wave.dur, formScale: scale, wave: 'ring' })) count++;
    }
    if (arc) return { x: player.x, y: player.y, r: wave.r, count, side: sideOf(state, player.y), arcFrom: arc[0], arcTo: arc[arc.length - 1] };
    return { x: player.x, y: player.y, r: wave.r, count };
  }
  if (wave.kind === 'stream') {
    if (wave.dirX === undefined) pickStreamDir(state, wave);
    return spawnStream(state, wave);
  }
  if (wave.kind === 'surge') {
    for (let i = 0; i < (wave.apples || 0); i++) spawnAround(state, 'apple', 420, 480);
    return { x: player.x, y: player.y, count: wave.apples || 0 };
  }
  if (wave.kind === 'mixed') {
    for (let i = 0; i < (wave.burrs || 0); i++) spawnAround(state, 'burr', 420, 480);
    for (let i = 0; i < (wave.biters || 0); i++) spawnAround(state, 'biter', 440, 500);
    return { x: player.x, y: player.y, count: (wave.burrs || 0) + (wave.biters || 0) };
  }
  return { x: player.x, y: player.y, count: 0 };
}

// v0.20 나루 포위 호: 피오 둘레 반지름 r 원을 72등분해 나방이 설 수 있는 자리(물 밖, 피오와 같은 기슭. 피오가 다리 위면 두 기슭 모두)의
// 각도를 한 바퀴 순서대로 돌려준다(빈 구간이 끝나는 곳부터 시작해 호가 끊기지 않게). 모두 서거나 하나도 없으면 null(온 원).
const RING_ARC_STEPS = 72;
function ringArc(state, r) {
  const { player, world } = state;
  const mySide = sideOf(state, player.y);
  const ok = [];
  for (let k = 0; k < RING_ARC_STEPS; k++) {
    const a = (k / RING_ARC_STEPS) * Math.PI * 2;
    const x = clamp(player.x + Math.cos(a) * r, -20, world.width + 20);
    const y = clamp(player.y + Math.sin(a) * r, -20, world.height + 20);
    const side = sideOf(state, y);
    ok.push(!blocked(state, x, y, TERRAIN_GROUND) && side !== 'river' && (mySide === 'river' || side === mySide));
  }
  const total = ok.filter(Boolean).length;
  if (!total || total === RING_ARC_STEPS) return null;
  let start = 0;
  while (!(ok[start] && !ok[(start + RING_ARC_STEPS - 1) % RING_ARC_STEPS])) start++;
  const angles = [];
  for (let j = 0; j < RING_ARC_STEPS; j++) {
    const k = (start + j) % RING_ARC_STEPS;
    if (ok[k]) angles.push(((start + j) / RING_ARC_STEPS) * Math.PI * 2);
  }
  return angles;
}

// 돌진 띠 방향: 8방향 가운데 띠가 맵 안쪽에서 나타날 수 있는 쪽(피오 뒤쪽 dist 자리가 맵 안)을 무작위로
// v0.20 나루(bank): 강 위로는 못 나니 기슭을 따라 동·서로만 달린다(pickBankStream)
function pickStreamDir(state, wave) {
  if (wave.bank && state.terrain) {
    pickBankStream(state, wave);
    return;
  }
  const { player, world } = state;
  const ok = [];
  let best = null;
  let bestRoom = -Infinity;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const sx = player.x - dx * wave.dist;
    const sy = player.y - dy * wave.dist;
    const room = Math.min(sx, world.width - sx, sy, world.height - sy);
    if (room > -40) ok.push([dx, dy]);
    if (room > bestRoom) {
      bestRoom = room;
      best = [dx, dy];
    }
  }
  const [dirX, dirY] = ok.length ? ok[state.rng.int(0, ok.length - 1)] : best;
  wave.dirX = Math.round(dirX * 1000) / 1000;
  wave.dirY = Math.round(dirY * 1000) / 1000;
}

// 나루 돌진 띠 방향: 동(+1)·서(−1) 가운데 띠가 맵 안쪽에서 나타날 수 있는 쪽을 무작위로(둘 다 되면 rng)
function pickBankStream(state, wave) {
  const { player, world } = state;
  const ok = [];
  for (const dirX of [1, -1]) {
    const sx = player.x - dirX * wave.dist;
    if (Math.min(sx, world.width - sx) > -40) ok.push(dirX);
  }
  wave.dirX = ok.length === 2 ? ok[state.rng.int(0, 1)] : ok.length ? ok[0] : (player.x > world.width / 2 ? 1 : -1);
  wave.dirY = 0;
}

// 나루 돌진 띠의 가운데 y: 피오가 선 기슭 안에 띠 전체(너비 + 줄 엇갈림 여유 16)가 들어가게 피오 y를 맞춘다(다리 위면 가까운 기슭)
function bankStreamY(state, wave) {
  const { player, world, terrain } = state;
  const half = wave.width / 2 + 16;
  let side = sideOf(state, player.y);
  if (side === 'river') side = player.y < (terrain.top + terrain.bottom) / 2 ? 'north' : 'south';
  const lo = side === 'north' ? half : terrain.bottom + half;
  const hi = side === 'north' ? terrain.top - half : world.height - half;
  return lo <= hi ? clamp(player.y, lo, hi) : (lo + hi) / 2;
}

// 물결 3 「나방 떼 돌진」: 피오 뒤쪽 dist에 너비 width, rows줄의 빽빽한 띠. cross초 동안 speed로 곧게 날아간다.
// v0.20 나루(bank): 띠는 동·서로 달리고 가운데 y를 피오가 선 기슭 안으로 맞춘다(띠가 강에 걸리지 않게).
function spawnStream(state, wave) {
  const { player } = state;
  const dirX = wave.dirX;
  const dirY = wave.dirY;
  const nx = -dirY;
  const ny = dirX;
  const cx = player.x - dirX * wave.dist;
  const cy = wave.bank && state.terrain ? bankStreamY(state, wave) : player.y - dirY * wave.dist;
  const rows = Math.max(1, wave.rows);
  const perRow = Math.ceil(wave.count / rows);
  const until = state.t + wave.cross;
  let count = 0;
  for (let i = 0; i < wave.count; i++) {
    const row = i % rows;
    const col = Math.floor(i / rows);
    const lateral = (perRow > 1 ? col / (perRow - 1) - 0.5 : 0) * wave.width + (row % 2 ? 8 : -8) + state.rng.range(-5, 5);
    const back = row * 32 + state.rng.range(-6, 6);
    const moth = spawnEnemy(state, 'moth', cx + nx * lateral - dirX * back, cy + ny * lateral - dirY * back, {
      streamUntil: until,
      streamVx: dirX * wave.speed,
      streamVy: dirY * wave.speed,
      wave: 'stream',
    });
    if (moth) count++;
  }
  return { x: cx, y: cy, dirX, dirY, width: wave.width, count };
}

// [시각, 값] 계단 표에서 지금 값
function stepTable(table, t) {
  let value = table[0][1];
  for (const [at, v] of table) if (t >= at) value = v;
  return value;
}

function aliveCount(state, kind) {
  let n = 0;
  for (const enemy of state.enemies) if (enemy.kind === kind && !enemy.dead && !enemy.elite) n++;
  return n;
}

function updateBeats(state) {
  const beats = state.night.beats;
  const beat = state.director.beat;
  if (!beats || !beat || state.boss) return;
  const t = state.t;
  // v0.21 막 사이 쉼표: 새 적 장면은 멈추고(타이머는 startActBreak가 미뤄 두었다) 중간 보스 예고·등장만 본다
  if (actBreakOn(state)) {
    updateMidbossBeats(state, beats, beat, t, beatsQuiet(state));
    return;
  }
  const quiet = beatsQuiet(state);
  // v0.22: [시각, 수] 표와 문턱(포위·부엉이 둘)은 지금 막 안의 명목 시각으로 읽는다(다음 막 것은 그 막이 시작해야 온다)
  const nt = nightNominal(state);
  // 빛갉이 무리(맵 가장자리 → 등대). 보스 예고 조금 전부터는 새 무리가 없다. v0.21: 첫 판도 보통 무리(옛 첫 판 2마리 상한 없음).
  if (t >= beat.nextGnawerAt && t < bossWarnAt(state) - beats.gnawers.stopBeforeBoss) {
    const spec = beats.gnawers;
    beat.nextGnawerAt = t + state.rng.range(spec.every[0], spec.every[1]);
    if (!quiet) {
      const count = spec.counts[Math.min(beat.gnawerGroups, spec.counts.length - 1)] + deepGnawerExtra(state); // 깊은 밤 +1
      // v0.21 3막 빛갉이 포위: 한 무리를 맞은편 두 가장자리로 나눠 보낸다(한쪽만 막아서는 못 지킨다)
      if (spec.siegeFrom !== undefined && nt >= spec.siegeFrom && count >= 2 && !state.terrain) spawnGnawerSiege(state, count);
      else spawnGnawerGroup(state, count, beat.gnawerGroups === 0);
      beat.gnawerGroups += 1;
    }
  }
  // 밤송이(동시 상한 1 → 2)
  if (t >= beat.nextBurrAt) {
    beat.nextBurrAt = t + beats.burrs.every;
    if (!quiet && aliveCount(state, 'burr') < stepTable(beats.burrs.maxAlive, nt)) spawnAround(state, 'burr', 420, 480);
  }
  // 썩은 사과
  if (t >= beat.nextAppleAt) {
    beat.nextAppleAt = t + beats.apples.every;
    if (!quiet && aliveCount(state, 'apple') < beats.apples.maxAlive) spawnAround(state, 'apple', 440, 520);
  }
  // 도둑 부엉이(v0.21: 2막부터, 첫 판도 같다)
  if (t >= beat.nextOwlAt) {
    beat.nextOwlAt = t + beats.owls.every;
    if (!quiet) {
      const n = nt >= beats.owls.pairFrom ? 2 : 1;
      for (let i = 0; i < n; i++) spawnAround(state, 'owl', 460, 540);
    }
  }
  // v0.21 밤거미(2막~)·도깨비불(5:10~): 살아 있는 수가 상한([시각, 수] 표)보다 적으면 한 마리(화면 밖 고리에서)
  if (beats.spiders && t >= beat.nextSpiderAt) {
    beat.nextSpiderAt = t + beats.spiders.every;
    if (!quiet && aliveCount(state, 'spider') < stepTable(beats.spiders.maxAlive, nt)) spawnAround(state, 'spider', 440, 520);
  }
  if (beats.wisps && t >= beat.nextWispAt) {
    beat.nextWispAt = t + beats.wisps.every;
    if (!quiet && aliveCount(state, 'wisp') < stepTable(beats.wisps.maxAlive, nt)) spawnAround(state, 'wisp', 420, 500);
  }
  // v0.21 멧돼지 떼(3막~): 한 가장자리에서 3~5마리
  if (beats.boars && t >= beat.nextBoarAt) {
    const spec = beats.boars;
    beat.nextBoarAt = t + state.rng.range(spec.every[0], spec.every[1]);
    if (!quiet && aliveCount(state, 'boar') < spec.maxAlive) {
      spawnBoarHerd(state, state.rng.int(spec.herd[0], spec.herd[1]), beat.boarHerds === 0);
      beat.boarHerds += 1;
    }
  }
  // 우두머리(v0.21: 3번, 첫 판도 같다)
  const elite = elitesOf(state, beats)[beat.elitesDone];
  if (elite && t >= beatAt(state, elite.at)) {
    beat.elitesDone += 1;
    if (!quiet) {
      const kind = elite.kinds[Math.abs(Math.floor(state.seed) || 0) % elite.kinds.length];
      const enemy = state.draft ? spawnElite(state, kind, 430, 500, kitAura(state)) : spawnElite(state, kind);
      // v0.22 작은 포획자(elite.captor, 과수원 1:30 큰 나방): 우리 하나(2명)·50% 껍데기 한 번(v0.23 장면표에서 뺐다)
      if (enemy && elite.captor && state.night.acts) armCaptor(state, enemy);
    }
  }
  updateMidbossBeats(state, beats, beat, t, quiet);
}

// 중간 보스(v0.21: 왕밤송이 → 왕거미): 예고 → 등장. 앞 중간 보스가 남아 있으면 다음이 올 때 보상 없이 떠난다.
// (옛 테스트가 midbossWarned·midbossSpawned를 true로 두면 남은 예고·등장을 모두 건너뛴다). 막 사이 쉼표에도 그대로 온다.
function updateMidbossBeats(state, beats, beat, t, quiet) {
  const list = beatMidbosses(beats);
  // v0.22: 시각은 그 중간 보스가 속한 막의 실제 시작에 맞춘다(왕거미 = 2막 시작 + 3:00). 나오면 막 보스로 무장한다(과수원).
  const warnNext = list[beat.midbossWarnIndex];
  if (!beat.midbossWarned && warnNext && t >= beatAt(state, warnNext.warning)) {
    beat.midbossWarnIndex += 1;
    if (!quiet) emit(state, 'midbossWarning', { name: midbossName(warnNext.kind), at: beatAt(state, warnNext.at), kind: warnNext.kind });
  }
  const spawnNext = list[beat.midbossSpawnIndex];
  if (!beat.midbossSpawned && spawnNext && t >= beatAt(state, spawnNext.at)) {
    beat.midbossSpawnIndex += 1;
    if (!quiet) {
      if (midbossAlive(state)) fleeMidboss(state);
      const enemy = spawnMidboss(state, spawnNext.kind);
      armActBoss(state, enemy);
    }
  }
}

// 빛갉이 무리: 맵 가장자리 한 점(피오에게서 avoidPlayer 넘게 떨어진 곳을 먼저)에서 가장자리를 따라 나란히 나온다.
// v0.20 나루(northShare): 그 몫만큼 북쪽 기슭 가장자리에서 나와 돌다리를 건너 남쪽 부두 등대로 기어간다(돌다리가 길목).
function spawnGnawerGroup(state, count, first) {
  const spec = state.night.beats.gnawers;
  const { world, player } = state;
  const out = ENEMIES.gnawer.edgeOut;
  const banks = spec.northShare !== undefined && Boolean(state.terrain);
  let spot = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    spot = banks ? bankEdgeSpot(state, out, state.rng.chance(spec.northShare) ? 'north' : 'south') : edgeSpot(state, out);
    if (dist2(spot.x, spot.y, player.x, player.y) > spec.avoidPlayer * spec.avoidPlayer && outOfView(state, spot.x, spot.y)) break;
  }
  for (let i = 0; i < count; i++) {
    const offset = (i - (count - 1) / 2) * spec.spread;
    const x = spot.horizontal ? clamp(spot.x + offset, 20, world.width - 20) : spot.x;
    const y = spot.horizontal ? spot.y : clamp(spot.y + offset, 20, world.height - 20);
    spawnEnemy(state, 'gnawer', x, y);
  }
  emit(state, 'gnawerGroup', { x: spot.x, y: spot.y, count, first });
}

// v0.21 3막 빛갉이 포위: count마리를 맞은편 두 가장자리(피오에게서 먼 쪽 한 점과 그 맵 반대편 점)로 나눈다. 사건 gnawerGroup은 두 번(siege: true).
function spawnGnawerSiege(state, count) {
  const spec = state.night.beats.gnawers;
  const { world, player } = state;
  const out = ENEMIES.gnawer.edgeOut;
  let spot = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    spot = edgeSpot(state, out);
    if (dist2(spot.x, spot.y, player.x, player.y) > spec.avoidPlayer * spec.avoidPlayer && outOfView(state, spot.x, spot.y)) break;
  }
  const box = edgeBox(state);
  const other = { x: box.x0 + box.x1 - spot.x, y: box.y0 + box.y1 - spot.y, horizontal: spot.horizontal };
  const firstHalf = Math.ceil(count / 2);
  [[spot, firstHalf], [other, count - firstHalf]].forEach(([at, n]) => {
    if (n <= 0) return;
    for (let i = 0; i < n; i++) {
      const offset = (i - (n - 1) / 2) * spec.spread;
      const x = at.horizontal ? clamp(at.x + offset, 20, world.width - 20) : at.x;
      const y = at.horizontal ? at.y : clamp(at.y + offset, 20, world.height - 20);
      spawnEnemy(state, 'gnawer', x, y);
    }
    emit(state, 'gnawerGroup', { x: at.x, y: at.y, count: n, first: false, siege: true });
  });
}

// v0.21 멧돼지 떼: 맵 가장자리 한 점(피오에게서 avoidPlayer 넘게 떨어진 곳을 먼저)에서 가장자리를 따라 나란히 나온다.
// 사건 boarHerd {x, y, count, first}(첫 떼는 그림·소리가 크게 알릴 수 있게).
function spawnBoarHerd(state, count, first) {
  const spec = state.night.beats.boars;
  const { world, player } = state;
  let spot = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    spot = herdSpot(state) || edgeSpot(state, 24);
    if (dist2(spot.x, spot.y, player.x, player.y) > spec.avoidPlayer * spec.avoidPlayer) break;
  }
  for (let i = 0; i < count; i++) {
    const offset = (i - (count - 1) / 2) * spec.spread;
    const x = spot.horizontal ? clamp(spot.x + offset, 20, world.width - 20) : spot.x;
    const y = spot.horizontal ? spot.y : clamp(spot.y + offset, 20, world.height - 20);
    spawnEnemy(state, 'boar', x, y);
  }
  emit(state, 'boarHerd', { x: spot.x, y: spot.y, count, first });
}

// 넓은 마을에서는 벌레가 맵 안쪽에서 나온다: 화면에 보이는 자리에서 솟아나지 않게 가장 넓은 화면(펼친 폴드) 밖만 고른다
export const outOfView = (state, x, y) => !state.night.raidBox || Math.abs(x - state.player.x) > 350 || Math.abs(y - state.player.y) > 480;

// v0.31 넓은 마을: 등대로 기어오는 벌레가 나오는 네모(night.raidBox = 등대에서 가로 · 세로로 떨어진 거리). 없으면 맵 전체
function edgeBox(state) {
  const { width, height } = state.world;
  const half = state.night.raidBox;
  if (!half) return { x0: 0, y0: 0, x1: width, y1: height };
  const lh = state.lighthouse;
  return { x0: Math.max(0, lh.x - half.x), y0: Math.max(0, lh.y - half.y), x1: Math.min(width, lh.x + half.x), y1: Math.min(height, lh.y + half.y) };
}

// 네모 가장자리 바깥 out 자리 한 점(둘레 길이에 비례해 고른다). horizontal = 위·아래 가장자리
function edgeSpot(state, out) {
  const box = edgeBox(state);
  const width = box.x1 - box.x0;
  const height = box.y1 - box.y0;
  let u = state.rng.range(0, 2 * (width + height));
  if (u < width) return { x: box.x0 + u, y: box.y0 - out, horizontal: true };
  u -= width;
  if (u < width) return { x: box.x0 + u, y: box.y1 + out, horizontal: true };
  u -= width;
  if (u < height) return { x: box.x0 - out, y: box.y0 + u, horizontal: false };
  u -= height;
  return { x: box.x1 + out, y: box.y0 + Math.min(u, height), horizontal: false };
}

// v0.31 멧돼지 떼는 나를 쫓는다: 넓은 마을에서는 맵 끝이 너무 멀어, 내 둘레 화면 밖(herdOut)에서 맵 안에 드는 쪽을 고른다
function herdSpot(state) {
  const { player, world } = state;
  const out = state.night.raidBox ? state.night.beats.boars.out : 0;
  if (!out) return null;
  const a = state.rng.range(0, Math.PI * 2);
  for (let i = 0; i < 8; i++) {
    const t = a + (i / 8) * Math.PI * 2;
    const x = player.x + Math.cos(t) * out;
    const y = player.y + Math.sin(t) * out;
    if (x > 20 && x < world.width - 20 && y > 20 && y < world.height - 20) return { x, y, horizontal: Math.abs(Math.sin(t)) > Math.abs(Math.cos(t)) };
  }
  return null;
}

// 나루: 한 기슭(north·south)의 맵 가장자리 바깥 out 자리 한 점(그 기슭 둘레 길이에 비례). 옆 가장자리는 강에서 80 넘게 떨어진 곳만
// (무리가 옆 가장자리를 따라 늘어서도 물에 걸리지 않게).
const BANK_EDGE_RIVER_GAP = 80;
function bankEdgeSpot(state, out, side) {
  const { width, height } = state.world;
  const terrain = state.terrain;
  const y0 = side === 'north' ? 40 : terrain.bottom + BANK_EDGE_RIVER_GAP;
  const y1 = side === 'north' ? terrain.top - BANK_EDGE_RIVER_GAP : height - 40;
  const span = Math.max(0, y1 - y0);
  let u = state.rng.range(0, width + 2 * span);
  if (u < width) return { x: u, y: side === 'north' ? -out : height + out, horizontal: true, side };
  u -= width;
  if (u < span) return { x: -out, y: y0 + u, horizontal: false, side };
  u -= span;
  return { x: width + out, y: y0 + Math.min(u, span), horizontal: false, side };
}

// HUD(화면 위 막대·띠)와 테스트가 읽는 밤 장면 요약. sim.hudSnapshot이 펼쳐 넣는다.
export function nightHud(state) {
  const mb = state.director.midboss;
  // v0.21: kind('kingBurr' | 'queenSpider')로 아이콘을 고른다. 이름은 종류별(왕밤송이·왕거미)
  const midboss = mb && !mb.dead ? { name: mb.name || midbossName(mb.kind), hp: clamp(mb.hp / mb.maxHp, 0, 1), phase2: Boolean(mb.phase2), kind: mb.kind } : null;
  const elites = [];
  let gnawers = 0;
  let owls = 0;
  for (const enemy of state.enemies) {
    if (enemy.dead) continue;
    if (enemy.elite) elites.push({ id: enemy.id, kind: enemy.kind, hp: clamp(enemy.hp / enemy.maxHp, 0, 1) });
    if (enemy.kind === 'gnawer') gnawers++;
    else if (enemy.kind === 'owl') owls++;
  }
  // v0.21 막: hud.act { n, name, t } — t는 그 막에 들어선 뒤 지난 초(막 글씨를 처음 2초 띄울 때 쓴다)
  const n = state.act || 1;
  const act = { n, name: actName(n), t: Math.max(0, state.t - (state.actAt || 0)) };
  // v0.21 막 사이 쉼표: 남은 초(쉼표가 아니면 null)
  const actBreak = actBreakOn(state) ? Math.max(0, state.actBreak.until - state.t) : null;
  // v0.22 표식 시각은 명목을 지금 예상으로 옮긴 값(막이 늦어지면 뒤로 밀린다)
  const marks = (state.director.marks || []).map(mark => (mark.nominal === undefined ? mark : { ...mark, at: Math.round(beatEta(state, mark.nominal) * 10) / 10 }));
  return { midboss, elites, wave: waveHud(state), threats: { gnawers, owls }, bossDue: bossArriveAt(state), marks, act, actBreak,
    actBoss: actBossHud(state), night: { id: state.night.id, name: state.night.name, ...nightBarHud(state) }, infusion: infusionHud(state) }; // v0.22 PM: 옛 hud.night {id, name}을 덮지 않게 막 막대 칸을 더한다(UI 2차가 찾음)
}

// v0.22 hud.actBoss = { kind, hp, maxHp, shell: 'none'|'on'|'cracked', cagesLeft, enraged } | null
function actBossHud(state) {
  const ab = state.actBoss;
  const owner = ab ? state.director.actBossRef : null;
  if (!ab || !owner) return null;
  return { kind: ab.kind, look: owner.look || 1, hp: Math.max(0, Math.round(owner.hp)), maxHp: Math.round(owner.maxHp), shell: shellState(owner), cagesLeft: cagesLeft(owner), enraged: Boolean(ab.enraged) };
}

// v0.22 hud.night = { act, acts, actProgress(0~1, 그 막 보스가 나오기까지), bossAlive }. 보스가 나오면 1에서 쓰러질 때까지 기다린다.
function nightBarHud(state) {
  const acts = state.night.acts;
  const boss = state.boss;
  if (!acts) {
    const due = bossArriveAt(state);
    return { act: 1, acts: 1, actProgress: boss ? 1 : clamp(state.t / due, 0, 1), bossAlive: Boolean(boss && boss.state !== 'dead') };
  }
  const n = state.act || 1;
  if (state.actBoss) return { act: n, acts: acts.length, actProgress: 1, bossAlive: true };
  // 이 막 보스가 이미 쓰러졌다(3막 장수풍뎅이 뒤 새벽 기다림)
  if (state.director.bossKilledAt && state.director.bossKilledAt[n] !== null && state.director.bossKilledAt[n] !== undefined) {
    return { act: n, acts: acts.length, actProgress: 1, bossAlive: false };
  }
  const start = n <= 1 ? 0 : actStartOf(state, n) ?? state.actAt ?? 0;
  const due = beatAt(state, actBossNominal(state, n));
  const span = Math.max(1, due - start);
  return { act: n, acts: acts.length, actProgress: Number.isFinite(due) ? clamp((state.t - start) / span, 0, 1) : 0, bossAlive: false };
}

// 지금 물결: 예고 중이면 그 물결, 진행 중이면 그 물결, 아니면 다음 물결(warning·active 둘 다 false). index는 1부터.
function waveHud(state) {
  const waves = state.director.waves || [];
  const wave = state.wave;
  const active = state.t < wave.activeUntil;
  if (wave.warningAt !== null) {
    const next = waves[wave.index];
    return { index: wave.index + 1, kind: next ? next.kind : null, warning: true, active, dirX: next?.dirX, dirY: next?.dirY };
  }
  if (active) {
    const now = waves[wave.index - 1];
    return { index: wave.index, kind: wave.kind, warning: false, active: true, dirX: now?.dirX, dirY: now?.dirY };
  }
  const next = waves[wave.index];
  return { index: next ? wave.index + 1 : wave.index, kind: next ? next.kind : wave.kind, warning: false, active: false };
}

// 결과 화면·로그용 요약(sim.runSummary가 펼쳐 넣는다)
export function nightSummary(state) {
  const s = state.stats;
  return {
    midbossAt: s.midbossAt ?? null,
    midbossDefeatedAt: s.midbossDefeatedAt ?? null,
    elites: s.elites || 0,
    stolen: s.stolen || 0,
    gnawersKilled: s.gnawersKilled || 0,
    beaconLost: Math.round((s.beaconLost || 0) * 10) / 10,
    raids: s.raids ? { ...s.raids, log: s.raids.log.map(item => ({ ...item })) } : null, // v0.31 등대 습격(raid.js)
    // v0.21: 도달한 막(결과 화면이 "얼마나 갔나"를 먼저 보인다)과 중간 보스 기록 [{ id, kind, at, defeatedAt }]
    act: state.act || 1,
    midbosses: (s.midbosses || []).map(item => ({ ...item })),
    // v0.22 빛을 잇는 밤: 머금기 { count, time, kills } · 껍데기 { closed, broken, cracked } · 붙잡힌 사람 { freed, banked, named }
    // · 막 { at: [null, 0, t2, t3](막 시작), bossKilledAt: [t1, t2, t3](막 보스가 쓰러진 때) }. 막이 없는 밤(나루)은 1막 하나.
    infusion: infusionSummary(state),
    shells: shellsSummary(state),
    captives: captivesSummary(state),
    acts: actsSummary(state),
  };
}

function actsSummary(state) {
  const director = state.director;
  const r1 = value => (value === null || value === undefined ? null : Math.round(value * 10) / 10);
  if (!state.night.acts || !director.actStarts) {
    return { at: [null, 0], bossKilledAt: [r1(state.stats.bossDefeatedAt ?? null)] };
  }
  const n = state.night.acts.length;
  const at = [null];
  const killed = [];
  for (let i = 1; i <= n; i++) {
    at.push(r1(director.actStarts[i]));
    killed.push(r1(director.bossKilledAt[i]));
  }
  return { at, bossKilledAt: killed };
}
