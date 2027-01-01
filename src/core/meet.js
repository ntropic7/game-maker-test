// v0.23 「친절한 밤」 처음 보는 것(UI 팀, 지시서 v023-ui §2): 판에서 처음 만나는 적 · 규칙 · 물건을 사건 meet { key, x, y, ref, id, r }로
// 판당 한 번씩 알린다. 시뮬레이션은 바꾸지 않는다(상태를 읽기만 하고 판당 기억 state.meet만 쓴다. 난수를 쓰지 않는다).
// 프로필에 본 적이 있는지 따져 판을 멈추고 카드를 띄우는 것은 main.js(화면 층)가 한다 — 봇 · 테스트 · meta-sim은 사건만 흘려보내고
// 같은 시드는 같은 결과다. 카드 글은 화면 쪽 표(src/ui/meetCards.js) 한 곳에 있다(도감도 같은 표를 읽는다).
// - 언제: 적 · 사람 · 물건은 피오 둘레 화면 상자(MEET_VIEW) 안에 처음 들어올 때, 보스는 나오는 순간, 규칙은 그 일이 처음 일어날 때.
// - 첫 판(튜토리얼)은 안내 단계를 따른다: 움직이기 동안은 없고, 나방 → 길 잃은 사람(보리) → 등대에 맡기기 → 그 밖(첫 맡기기 뒤) 차례.
// - ref: 화면 층이 멈춘 화면에서 대상을 다시 찾는 열쇠(meetTarget). enemy · boss · lost · pickup · lantern · lighthouse · player · event · dom
import { emit } from './run.js';

// 피오 둘레 화면 상자(월드 단위). 세로 화면은 가로 440(카메라 VIEW_WIDTH)을 보이고, 위쪽은 HUD가 덮어 아래보다 좁게 본다
export const MEET_VIEW = Object.freeze({ halfW: 190, up: 210, down: 330 });
// 몇 초마다 둘러보나(판 시간). 적 200마리를 훑어도 싸다
const MEET_EVERY = 0.2;
// 적 kind → 카드 열쇠. 애벌레는 썩은 사과 카드가 맡고, 새끼 거미는 왕거미 카드가 맡는다(카드 없음). 우두머리는 elite 하나
const MEET_ENEMY_KEY = Object.freeze({ moth: 'moth', biter: 'biter', lump: 'lump', gnawer: 'gnawer', burr: 'burr', apple: 'apple', worm: 'apple', owl: 'owl', spider: 'spider', wisp: 'wisp', hopper: 'hopper', starbug: 'starbug', bat: 'bat', boar: 'boar',
  crab: 'crab', star: 'star', shark: 'shark', puffer: 'puffer', jelly: 'jelly', octo: 'octo', eel: 'eel', hermit: 'hermit', angler: 'angler', marlin: 'marlin', nova: 'nova', lurker: 'lurker' });
// 모습(enemy.look)이 있으면 그것이 카드 열쇠다: 바다의 작은 물고기는 규칙으로는 나방이다
const meetMob = enemy => (typeof enemy.look === 'string' && enemy.look ? enemy.look : MEET_ENEMY_KEY[enemy.kind] || null);
// 보스 카드(나오는 순간 바로, 카드 사이 간격을 기다리지 않는다)
export const MEET_BOSS_KEYS = Object.freeze(['kingBurr', 'queenSpider', 'beetle', 'kingCrab', 'kingOcto', 'imugi', 'enrage']);
// 감지기가 낼 수 있는 열쇠 전부(카드 표와 맞는지 테스트가 본다)
export const MEET_KEYS = Object.freeze([
  'lost', 'bank', 'goal', 'infuse', 'gold', 'wave', 'nuri',
  'lantern', 'chest', 'seal', 'trial', 'nest',
  'moth', 'biter', 'lump', 'gnawer', 'burr', 'apple', 'owl', 'spider', 'wisp', 'boar', 'hopper', 'starbug', 'bat', 'elite',
  'fish', 'crab', 'star', 'shark', 'puffer', 'jelly', 'octo', 'eel', 'hermit', 'angler', 'marlin', 'nova', 'lurker',
  'kingBurr', 'queenSpider', 'beetle', 'kingCrab', 'kingOcto', 'imugi', 'enrage',
  'market', 'grandkids',
]);
// 첫 판 안내 단계(director STEPS 차례) · 열쇠마다 열리는 단계 번호(없으면 첫 맡기기 단계 'bank'부터)
const MEET_STEPS = Object.freeze(['move', 'moths', 'bori', 'second', 'toLighthouse', 'bank', 'free', 'secondBank', 'done']);
const MEET_STEP_FROM = Object.freeze({ moth: 1, lost: 2, bank: 4 });
// 등대에 맡기기 카드: 줄을 데리고 등대 원 가장자리에서 이만큼 안에 오면(첫 맡기기 직전, 피오 걸음으로 1초 안). 보통 판의 시작 자리(등대에서 300)는 아직 멀다
const MEET_BANK_NEAR = 140;

// 적 하나의 카드 열쇠(없으면 null): 우두머리 → elite, 중간 보스 → 그 kind, 그 밖은 표
export function meetEnemyKey(enemy) {
  if (!enemy) return null;
  if (enemy.elite && !enemy.voy) return 'elite'; // 바다의 우두머리(초롱아귀)는 제 카드가 있다
  if (enemy.midboss) return MEET_BOSS_KEYS.includes(enemy.kind) ? enemy.kind : 'kingBurr';
  return meetMob(enemy);
}

// 길 잃은 사람 하나의 카드 열쇠: 부엉이 둥지에 남은 것 → nest, 봉인 상자 → seal, 손주 → grandkids(사건 카드), 그 밖 → lost
export function meetLostKey(villager) {
  if (!villager) return null;
  if (villager.nest) return 'nest';
  if (villager.seal) return 'seal';
  if (villager.kid) return 'grandkids';
  return 'lost';
}

export function meetInView(state, x, y) {
  const dx = x - state.player.x;
  const dy = y - state.player.y;
  return Math.abs(dx) <= MEET_VIEW.halfW && dy >= -MEET_VIEW.up && dy <= MEET_VIEW.down;
}

// 첫 판 안내 중이면 그 단계에 맞는 열쇠만(구조 목표는 첫 맡기기 뒤). 안내가 끝났거나 첫 판이 아니면 모두
export function meetAllowed(state, key) {
  if (!state.firstNight || !state.tutorial || state.tutorial.done) return true;
  if (key === 'goal') return state.stats.banks >= 1;
  const at = MEET_STEPS.indexOf(state.tutorial.step);
  return at >= (MEET_STEP_FROM[key] ?? MEET_STEPS.indexOf('bank'));
}

// 지금 맡길 사람(봉인 상자 빼고) 수
const meetPeople = state => state.line.reduce((n, member) => n + (member.seal ? 0 : 1), 0);

// 이번 걸음에 처음 만난 것 후보: [{ key, x, y, ref, id, r }]. 상태를 바꾸지 않는다(테스트가 직접 부른다).
// done(이 판에서 이미 낸 열쇠)을 주면 그 열쇠는 건너뛴다(화면에 적이 많을 때 후보를 만들지 않게)
export function meetScan(state, done = null) {
  const found = [];
  const add = (key, x, y, ref, id = null, r = 20) => {
    if (done && done[key]) return;
    found.push({ key, x: Math.round(x), y: Math.round(y), ref, id, r: Math.round(r) });
  };
  const { player, lighthouse } = state;
  // 보스: 나오는 순간(화면 밖이어도)
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.fake || enemy.phase === 'wait') continue; // 사람인 척하는 꼬마아귀 · 아직 물 밖에서 기다리는 청새치
    const key = meetEnemyKey(enemy);
    if (!key) continue;
    if (enemy.midboss) add(key, enemy.x, enemy.y, 'enemy', enemy.id, enemy.radius || 36);
    else if (meetInView(state, enemy.x, enemy.y)) add(key, enemy.x, enemy.y, 'enemy', enemy.id, enemy.radius || 12);
  }
  const boss = state.boss;
  if (boss && boss.state !== 'dead') add(boss.type === 'imugi' ? 'imugi' : 'beetle', boss.x, boss.y, 'boss', boss.id ?? null, boss.radius || 40);
  // 성난 보스(막 보스가 성났을 때, 그 보스를 가리킨다)
  const ab = state.actBoss;
  const owner = ab && state.director ? state.director.actBossRef : null;
  if (ab && ab.enraged && owner) add('enrage', owner.x, owner.y, owner === state.boss ? 'boss' : 'enemy', owner.id ?? null, owner.radius || 40);
  // 길 잃은 사람 · 봉인 상자 · 둥지 · 손주
  for (const villager of state.lost) {
    const key = meetLostKey(villager);
    if (key && meetInView(state, villager.x, villager.y)) add(key, villager.x, villager.y, 'lost', villager.id, 12);
  }
  // 누리(장수풍뎅이가 쓰러지면 줄에 선다)
  if (state.nuri && state.nuri.status !== 'absorbing') add('nuri', state.nuri.x, state.nuri.y, 'lost', state.nuri.id, 14);
  // 땅의 등불 상자 · 등롱
  for (const pickup of state.pickups || []) {
    if ((pickup.kind === 'chest' || pickup.kind === 'goldChest') && meetInView(state, pickup.x, pickup.y)) add('chest', pickup.x, pickup.y, 'pickup', pickup.id, 18);
  }
  for (const lantern of state.lanterns || []) {
    if (meetInView(state, lantern.x, lantern.y)) add('lantern', lantern.x, lantern.y, 'lantern', lantern.id, 16);
  }
  // 등대에 맡기기: 아직 한 번도 안 맡겼고, 줄이 있고, 등대가 찼고, 등대 원 가까이 왔을 때(등대를 가리킨다)
  if (state.stats.banks === 0 && meetPeople(state) >= 1 && lighthouse.charge >= 1) {
    const near = lighthouse.radius + MEET_BANK_NEAR;
    if ((player.x - lighthouse.x) ** 2 + (player.y - lighthouse.y) ** 2 < near * near) add('bank', lighthouse.x, lighthouse.y, 'lighthouse', null, lighthouse.radius);
  }
  // 구조 목표(위의 구조 칩을 가리킨다: 화면 층이 그 칩을 찾는다). 첫 판은 첫 맡기기 뒤, 그 밖은 판이 열리자마자
  if (state.firstNight ? state.stats.banks >= 1 : state.t >= 0.5) add('goal', player.x, player.y, 'dom', null, 26);
  // 빛 머금기 · 금빛 귀환 · 물결 · 시험 칸: 위치가 없는 규칙은 피오나 등대를 가리킨다
  if (state.infusion) add('infuse', player.x, player.y, 'player', null, 30);
  if (state.stats.golds > 0) add('gold', lighthouse.x, lighthouse.y, 'lighthouse', null, lighthouse.radius);
  if (state.wave && state.wave.warningAt !== null && state.wave.warningAt !== undefined) add('wave', player.x, player.y, 'player', null, 30);
  if (state.trial && state.trial.weapon) add('trial', player.x, player.y, 'dom', null, 26);
  // 판 중 사건(시작되면): 장날 고리 · 가장 가까운 손주 · 풀린 배다리
  const ev = state.event;
  if (ev && ev.stage === 'active') {
    if (ev.id === 'market') add('market', ev.x, ev.y, 'event', null, Math.max(60, ev.r || 0));
    else if (ev.id === 'fogBridge') add('fogBridge', ev.x, ev.y, 'event', null, 50);
    else if (ev.id === 'grandkids') {
      let kid = null;
      let best = Infinity;
      for (const villager of state.lost) {
        if (!villager.kid || villager.status === 'homing') continue;
        const d = (villager.x - player.x) ** 2 + (villager.y - player.y) ** 2;
        if (d < best) {
          best = d;
          kid = villager;
        }
      }
      if (kid) add('grandkids', kid.x, kid.y, 'lost', kid.id, 12);
    }
  }
  return found;
}

// 매 걸음(sim.stepNight 끝). 판이 'playing'일 때 MEET_EVERY초마다 훑고, 판에서 처음인 열쇠마다 meet 사건을 하나 낸다
export function updateMeet(state) {
  if (state.phase !== 'playing') return;
  const memo = state.meet || (state.meet = { done: {}, nextAt: 0 });
  if (state.t < memo.nextAt) return;
  memo.nextAt = state.t + MEET_EVERY;
  for (const item of meetScan(state, memo.done)) {
    if (memo.done[item.key] || !meetAllowed(state, item.key)) continue;
    memo.done[item.key] = true;
    emit(state, 'meet', item);
  }
}

// 화면 층: 카드를 띄울 때(멈춘 화면) 대상이 지금 어디 있나 → { x, y, r } | null(사라졌으면 같은 열쇠의 다른 것이 화면 안에 있으면 그것)
// dom 대상(구조 칩 · 시험 칸)은 화면 층이 찾고, 못 찾으면 피오를 가리킨다(여기서는 피오)
export function meetTarget(state, ev) {
  if (!state || !ev) return null;
  const { player, lighthouse } = state;
  const at = (x, y, r) => ({ x, y, r });
  switch (ev.ref) {
    case 'enemy': {
      const enemy = state.enemies.find(item => item.id === ev.id && !item.dead)
        || state.enemies.find(item => !item.dead && meetEnemyKey(item) === ev.key && (item.midboss || meetInView(state, item.x, item.y)));
      if (enemy) return at(enemy.x, enemy.y, enemy.radius || 12);
      // 성난 보스가 장수풍뎅이로 바뀌어 있으면(막 보스) 그것
      return ev.key === 'enrage' && state.boss && state.boss.state !== 'dead' ? at(state.boss.x, state.boss.y, state.boss.radius || 40) : null;
    }
    case 'boss': {
      const boss = state.boss;
      return boss && boss.state !== 'dead' ? at(boss.x, boss.y, boss.radius || 40) : null;
    }
    case 'lost': {
      // 그 사람(이미 줄에 섰으면 줄에서) → 같은 열쇠의 다른 것(화면 안) → 길 잃은 사람 카드는 줄 끝 사람(줄을 서서 따라온다)
      const villager = state.lost.find(item => item.id === ev.id) || state.line.find(item => item.id === ev.id)
        || state.lost.find(item => meetLostKey(item) === ev.key && meetInView(state, item.x, item.y))
        || (ev.key === 'lost' ? [...state.line].reverse().find(item => !item.seal) : null);
      return villager ? at(villager.x, villager.y, 12) : null;
    }
    case 'pickup': {
      const pickup = (state.pickups || []).find(item => item.id === ev.id)
        || (state.pickups || []).find(item => (item.kind === 'chest' || item.kind === 'goldChest') && meetInView(state, item.x, item.y));
      return pickup ? at(pickup.x, pickup.y, 18) : null;
    }
    case 'lantern': {
      const lantern = (state.lanterns || []).find(item => item.id === ev.id);
      return lantern ? at(lantern.x, lantern.y, 16) : null;
    }
    case 'lighthouse':
      return at(lighthouse.x, lighthouse.y, lighthouse.radius);
    case 'event':
      return Number.isFinite(ev.x) && Number.isFinite(ev.y) ? at(ev.x, ev.y, ev.r || 50) : at(player.x, player.y, 30);
    default:
      return at(player.x, player.y, 30);
  }
}
