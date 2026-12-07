// 밤의 진행표: 나방 생성량, 밤의 물결, 재덩이·꼬리물이 등장, 길 잃은 주민 무리 배치, 이름 있는 주민, 보스.
// v0.19 과수원 1탄 장면표(config NIGHT_BEATS, 설계 afterlight-v019-stage1.md §2): 빛갉이 무리·밤송이·썩은 사과·도둑 부엉이,
// 우두머리 2번, 중간 보스 왕밤송이, 물결 4종(포위·몰려옴·돌진 띠·섞임), 보스 5:00(첫 판 4:30).
// v0.20(Core-N) 2탄 나루도 같은 코드로 장면표(FERRY_BEATS)를 돈다. 강 지도에 맞춘 갈래(빛갉이 북쪽 기슭, 포위 호, 기슭 돌진 띠)는
// 모두 state.terrain(나루)이 있을 때만 탄다. 깊은 밤(state.difficulty 'deep')은 나방 ×1.25 · 빛갉이 무리 +1(difficulty.js).
// 첫 판은 첫 60초 안내(온보딩)를 함께 진행한다. 조작은 잠그지 않고, 행동하면 바로 다음 단계로 넘어간다.
import { ENEMIES, CLUSTER, NAMED, ONBOARDING, BITERS, EVENTS, EXPERIMENT, MIDBOSS, MISSION } from './config.js';
import { clamp, dist2 } from './math.js';
import { emit, makeVillager, showTip, eventActive } from './run.js';
import { spawnAround, spawnEnemy, spawnElite } from './enemies.js';
import { say } from './line.js';
import { spawnBoss, updateCaged } from './boss.js';
import { spawnHeron } from './heron.js';
import { showRuleTip } from './run.js';
import { spawnMidboss, midbossAlive, fleeMidboss } from './midboss.js';
import { setupNightLanterns } from './pickups.js';
import { deepScale, deepGnawerExtra } from './difficulty.js';
import { blocked, sideOf, TERRAIN_GROUND } from './terrain.js';

// v0.19 안내 문장(작가 afterlight-v019-new-copy.md §1·§2·§5). 경고 띠 문장은 UI가 사건으로 띄운다.
const WAVE_TIPS = Object.freeze({ ring: '틈으로 빠져나가!', surge: '등대로 끌고 가!', stream: '옆으로 비켜!', mixed: '꼬리를 지켜!' });
const ELITE_TIPS = Object.freeze({ moth: '졸개 부르기 전에 잡아!', lump: '빨간 원 밖으로!', burr: '부풀면 물러나!' });
// 물결 시작 안내 색: 몰려오는 물결(surge)은 "등대로 끌고 가"라는 길 안내(청록), 나머지는 위협(빨강)
const WAVE_TIP_TONE = Object.freeze({ ring: 'danger', surge: 'info', stream: 'danger', mixed: 'danger' });
// 첫 판 안내 문장. "줄이 길수록" 힌트는 아래에서 글자로 비교하므로 한 곳에 둔다(copy-audit §0-2).
const TUTORIAL_TO_LIGHTHOUSE = '등대까지 데려가!';
const TUTORIAL_BANK_AGAIN = '등대에 맡겨야 터져!';
const TUTORIAL_FIND_MORE = '줄이 길수록 크게 터져!';

export function mothRate(state) {
  const TIMELINE = state.night.timeline;
  const table = TIMELINE.mothRate;
  let rate = table[table.length - 1][1];
  for (let i = 0; i < table.length - 1; i++) {
    const [t0, r0] = table[i];
    const [t1, r1] = table[i + 1];
    if (state.t >= t0 && state.t < t1) {
      rate = r0 + ((r1 - r0) * (state.t - t0)) / (t1 - t0);
      break;
    }
  }
  if (state.firstNight) rate *= state.t < 60 ? TIMELINE.firstNightMothScale : TIMELINE.firstNightEase;
  else if (!state.options.firstVisit) rate *= TIMELINE.laterNightMoth; // 새 밤 첫 방문은 1.0배
  if (eventActive(state, 'fogBridge')) rate *= EVENTS.fogBridge.mothScale;
  if (state.night.mothScale) rate *= state.night.mothScale;
  if (state.options.firstVisit && state.night.firstVisitEase) rate *= state.night.firstVisitEase;
  // 물결마다 나방 배율이 다르다(v0.19: 몰려옴 ×3·섞임 ×3.5, 포위·돌진 띠는 따로 나방을 낸다 ×1)
  if (state.t < state.wave.activeUntil) rate *= state.wave.mult ?? TIMELINE.waveMultiplier;
  // 왕밤송이가 살아 있는 동안 나방은 절반
  if (midbossAlive(state)) rate *= MIDBOSS.mothScale;
  if (eventActive(state, 'market')) rate *= EVENTS.market.mothScale;
  if (state.experiment) rate *= EXPERIMENT.mothRateByExp[state.experiment] ?? EXPERIMENT.mothRateScale;
  if (state.difficulty === 'deep') rate *= deepScale(state, 'mothRate'); // v0.20 깊은 밤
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
  if (state.experiment) experimentOpening(state);

  // 나방
  if (!bossDead || waiting) {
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

  // 밤의 물결: 5초 전 예고 후 물결마다 다른 장면(v0.19 4종, v0.20 나루는 강에 맞춘 포위 호·기슭 돌진 띠).
  if (!bossDead) updateWaves(state);
  // v0.19 1탄 장면(빛갉이·밤송이·사과·부엉이·우두머리·중간 보스)
  updateBeats(state);

  // 재덩이
  const lumpsFrom = state.firstNight ? TIMELINE.firstNightLumpsFrom : TIMELINE.lumpsFrom;
  if (state.t >= lumpsFrom && !bossDead && state.t >= director.nextLumpAt) {
    director.nextLumpAt = state.t + TIMELINE.lumpInterval;
    const alive = state.enemies.filter(enemy => enemy.kind === 'lump' && !enemy.dead).length;
    if (alive < ENEMIES.lump.maxAlive) spawnAround(state, 'lump', 420, 480);
  }

  // 꼬리물이: 줄이 길수록 동시에 더 많이 노린다.
  if (state.t >= TIMELINE.firstBiter && !bossDead && state.t >= director.nextBiterAt && (!state.firstNight || state.tutorial.done || state.tutorial.flags.biterSpawned)) {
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

  // 보스(v0.19 과수원 5:00, 첫 판 4:30). 남은 왕밤송이는 보스가 오면 떠난다.
  if (!director.bossWarned && state.t >= bossWarnAt(state)) {
    director.bossWarned = true;
    emit(state, 'bossWarning', { boss: state.night.boss });
  }
  if (!state.boss && state.t >= bossArriveAt(state)) {
    if (state.night.boss === 'heron') spawnHeron(state);
    else spawnBoss(state);
  }
  // 보스가 오면(어떤 길로든) 남은 왕밤송이는 보상 없이 떠난다
  if (state.boss && midbossAlive(state)) fleeMidboss(state);
  // 나루 첫 안내: 8초(또는 적이 처음 강 앞에서 머뭇거릴 때) 규칙을 한 줄로 알려 준다(프로필당 1회).
  // 검토 게이트 P0: 40초는 늦었다. 첫 판 첫 행동 전에 "적은 돌다리로만"을 읽게 한다.
  if (state.terrain && !director.ferryTip && (state.stats.stalls > 0 || state.t > 8)) {
    director.ferryTip = true;
    showRuleTip(state, 'ferryRule', '적은 돌다리로만 건너와.', 3.6);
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
        setStep(state, 'bori');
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
        setStep(state, 'toLighthouse', TUTORIAL_TO_LIGHTHOUSE, 'info');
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

// 첫 판 전용 팁: 안내 단계가 끝난 뒤에도 핵심 규칙(꼬리 위험·되찾기, 등대 맡기기)을 한 번씩 보여 준다.
export function updateFirstNightTips(state) {
  const WORLD = state.world;
  if (!state.firstNight || state.phase !== 'playing') return;
  const flags = state.tutorial.flags;
  if (state.stats.drops > 0) showTip(state, '떨어진 주민을 데리러 가!', 2.8, undefined, null, 'info');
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

// ───────── v0.19 1탄 장면표(NIGHT_BEATS) ─────────
// 진행자를 멈춘 테스트(helpers clearWorld가 mothCarry를 −1e9로 둔다)에서는 새 장면의 적도 나오지 않는다.
// 시각은 그대로 흘러 예고·시작 사건(물결)만 나간다. director.quiet(true/false)를 두면 그 값이 우선한다.
export function beatsQuiet(state) {
  const quiet = state.director.quiet;
  return quiet === undefined ? state.director.mothCarry < -1e6 : Boolean(quiet);
}

// 보스가 오는 시각: 과수원 첫 판은 4:30(NIGHT_BEATS.firstNight), 그 밖에는 진행표(과수원·나루 5:00)
export function bossArriveAt(state) {
  const beats = state.night.beats;
  return state.firstNight && beats ? beats.firstNight.bossArrive : state.night.timeline.bossArrive;
}

export function bossWarnAt(state) {
  const beats = state.night.beats;
  return state.firstNight && beats ? beats.firstNight.bossWarning : state.night.timeline.bossWarning;
}

// 판 시작에 장면 진행 상태를 만든다(setupNight가 부른다). 물결 목록은 이 판에 맞춰 고친 사본이다.
function setupBeats(state) {
  const beats = state.night.beats || null;
  const TIMELINE = state.night.timeline;
  const director = state.director;
  const first = state.firstNight;
  director.waves = beats
    ? beats.waves.map(wave => ({ ...wave, count: wave.kind === 'stream' && first ? Math.round(wave.count * beats.firstNight.streamScale) : wave.count }))
    : TIMELINE.waves.map(at => ({ at, kind: 'surge', mult: TIMELINE.waveMultiplier, dur: TIMELINE.waveDuration }));
  director.beat = beats ? {
    nextGnawerAt: first ? beats.gnawers.firstNightFrom : beats.gnawers.from,
    gnawerGroups: 0,
    nextBurrAt: beats.burrs.from,
    nextAppleAt: beats.apples.from,
    nextOwlAt: beats.owls.from,
    elitesDone: 0,
    midbossWarned: false,
    midbossSpawned: false,
  } : null;
  director.midboss = null;
  state.wave.kind = null;
  state.wave.mult = 1;
  state.wave.current = 0;
  Object.assign(state.stats, { midbossAt: null, midbossDefeatedAt: null, elites: 0, stolen: 0, gnawersKilled: 0 });
  // HUD 진행 막대 표식(물결·우두머리·중간 보스·보스). 판 중 사건 표식은 hud.event가 따로 준다.
  const marks = director.waves.map((wave, i) => ({ kind: 'wave', at: wave.at, index: i + 1, wave: wave.kind }));
  if (beats) {
    for (const elite of beats.elites) if (!(first && elite.skipFirstNight)) marks.push({ kind: 'elite', at: elite.at });
    marks.push({ kind: 'midboss', at: beats.midboss.at });
  }
  marks.push({ kind: 'boss', at: bossArriveAt(state) });
  marks.sort((a, b) => a.at - b.at);
  director.marks = marks;
}

// 물결: 예고(waveWarning) → 시작(waveStart). index는 몇 번째 물결인지(1부터).
function updateWaves(state) {
  const director = state.director;
  const waves = director.waves || [];
  const wave = waves[state.wave.index];
  if (!wave) return;
  const warningLead = state.night.beats ? state.night.beats.waveWarning : state.night.timeline.waveWarning;
  if (state.wave.warningAt === null && state.t >= wave.at - warningLead) {
    state.wave.warningAt = state.t;
    // 돌진 띠는 예고 때 방향을 정한다(화면 가장자리 화살표가 그쪽을 가리키게)
    if (wave.kind === 'stream') pickStreamDir(state, wave);
    emit(state, 'waveWarning', { index: state.wave.index + 1, kind: wave.kind, at: wave.at, dirX: wave.dirX, dirY: wave.dirY });
  }
  if (state.t >= wave.at) {
    state.wave.activeUntil = wave.at + wave.dur;
    state.wave.mult = wave.mult || 1;
    state.wave.kind = wave.kind;
    state.wave.index += 1;
    state.wave.current = state.wave.index;
    state.wave.warningAt = null;
    const detail = startWave(state, wave);
    emit(state, 'waveStart', { index: state.wave.index, kind: wave.kind, dur: wave.dur, ...detail });
    // 시작 안내(판당 1회). 진행자를 멈춘 밤(장면 적이 나오지 않는 테스트)에서는 띄우지 않는다.
    if (state.night.beats && WAVE_TIPS[wave.kind] && !beatsQuiet(state)) showTip(state, WAVE_TIPS[wave.kind], 2.4, `wave-${wave.kind}`, null, WAVE_TIP_TONE[wave.kind] || 'danger');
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
  const quiet = beatsQuiet(state);
  // 빛갉이 무리(맵 가장자리 → 등대). 보스 예고 조금 전부터는 새 무리가 없다.
  if (t >= beat.nextGnawerAt && t < bossWarnAt(state) - beats.gnawers.stopBeforeBoss) {
    const spec = beats.gnawers;
    beat.nextGnawerAt = t + state.rng.range(spec.every[0], spec.every[1]);
    if (!quiet) {
      const count = spec.counts[Math.min(beat.gnawerGroups, spec.counts.length - 1)] + deepGnawerExtra(state); // 깊은 밤 +1
      spawnGnawerGroup(state, state.firstNight ? Math.min(count, spec.firstNightMax) : count, beat.gnawerGroups === 0);
      beat.gnawerGroups += 1;
    }
  }
  // 밤송이(동시 상한 1 → 2)
  if (t >= beat.nextBurrAt) {
    beat.nextBurrAt = t + beats.burrs.every;
    if (!quiet && aliveCount(state, 'burr') < stepTable(beats.burrs.maxAlive, t)) spawnAround(state, 'burr', 420, 480);
  }
  // 썩은 사과
  if (t >= beat.nextAppleAt) {
    beat.nextAppleAt = t + beats.apples.every;
    if (!quiet && aliveCount(state, 'apple') < beats.apples.maxAlive) spawnAround(state, 'apple', 440, 520);
  }
  // 도둑 부엉이(첫 판에는 없다)
  if (!state.firstNight && t >= beat.nextOwlAt) {
    beat.nextOwlAt = t + beats.owls.every;
    if (!quiet) {
      const n = t >= beats.owls.pairFrom ? 2 : 1;
      for (let i = 0; i < n; i++) spawnAround(state, 'owl', 460, 540);
    }
  }
  // 우두머리
  const elite = beats.elites[beat.elitesDone];
  if (elite && t >= elite.at) {
    beat.elitesDone += 1;
    if (!quiet && !(state.firstNight && elite.skipFirstNight)) {
      const kind = elite.kinds[Math.abs(Math.floor(state.seed) || 0) % elite.kinds.length];
      if (spawnElite(state, kind) && ELITE_TIPS[kind]) showRuleTip(state, `elite-${kind}`, ELITE_TIPS[kind], 2.4, null, 'danger');
    }
  }
  if (state.phase === 'playing') gnawAlarm(state);
  // 중간 보스 왕밤송이: 예고 → 등장
  if (!beat.midbossWarned && t >= beats.midboss.warning) {
    beat.midbossWarned = true;
    if (!quiet) emit(state, 'midbossWarning', { name: MIDBOSS.name, at: beats.midboss.at });
  }
  if (!beat.midbossSpawned && t >= beats.midboss.at) {
    beat.midbossSpawned = true;
    if (!quiet) spawnMidboss(state);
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
    if (dist2(spot.x, spot.y, player.x, player.y) > spec.avoidPlayer * spec.avoidPlayer) break;
  }
  for (let i = 0; i < count; i++) {
    const offset = (i - (count - 1) / 2) * spec.spread;
    const x = spot.horizontal ? clamp(spot.x + offset, 20, world.width - 20) : spot.x;
    const y = spot.horizontal ? spot.y : clamp(spot.y + offset, 20, world.height - 20);
    spawnEnemy(state, 'gnawer', x, y);
  }
  emit(state, 'gnawerGroup', { x: spot.x, y: spot.y, count, first });
  if (first) showRuleTip(state, 'gnawer', '빛갉이가 등대를 갉아먹어!', 2.6, null, 'danger');
}

// 빛갉이가 붙어 갉는데 피오가 등대에서 멀면 알린다(판당 2번까지, 30초 간격)
function gnawAlarm(state) {
  const beat = state.director.beat;
  if ((beat.gnawAlarms || 0) >= 2 || state.t - (beat.gnawAlarmAt ?? -1e9) < 30) return;
  const LH = state.lighthouse;
  if (dist2(state.player.x, state.player.y, LH.x, LH.y) < 420 * 420) return;
  if (!state.enemies.some(enemy => enemy.kind === 'gnawer' && enemy.state === 'gnaw' && !enemy.dead)) return;
  beat.gnawAlarms = (beat.gnawAlarms || 0) + 1;
  beat.gnawAlarmAt = state.t;
  showTip(state, '등대가 갉히고 있어!', 2.4, `gnawAlarm-${beat.gnawAlarms}`, null, 'danger');
}

// 맵 가장자리 바깥 out 자리 한 점(둘레 길이에 비례해 고른다). horizontal = 위·아래 가장자리
function edgeSpot(state, out) {
  const { width, height } = state.world;
  let u = state.rng.range(0, 2 * (width + height));
  if (u < width) return { x: u, y: -out, horizontal: true };
  u -= width;
  if (u < width) return { x: u, y: height + out, horizontal: true };
  u -= width;
  if (u < height) return { x: -out, y: u, horizontal: false };
  u -= height;
  return { x: width + out, y: Math.min(u, height), horizontal: false };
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
  const midboss = mb && !mb.dead ? { name: MIDBOSS.name, hp: clamp(mb.hp / mb.maxHp, 0, 1), phase2: Boolean(mb.phase2) } : null;
  const elites = [];
  let gnawers = 0;
  let owls = 0;
  for (const enemy of state.enemies) {
    if (enemy.dead) continue;
    if (enemy.elite) elites.push({ id: enemy.id, kind: enemy.kind, hp: clamp(enemy.hp / enemy.maxHp, 0, 1) });
    if (enemy.kind === 'gnawer') gnawers++;
    else if (enemy.kind === 'owl') owls++;
  }
  return { midboss, elites, wave: waveHud(state), threats: { gnawers, owls }, bossDue: bossArriveAt(state), marks: state.director.marks || [] };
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
  };
}
