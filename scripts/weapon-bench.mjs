#!/usr/bin/env node
// v0.28 무기 재는 틀: 무기마다 단계별로, 진화한 뒤에 얼마나 세지는지 떼와 보스 앞에서 잰다(설계 docs/design/afterlight-v028-draft.md §5).
// 약속: 진화한 무기 ≥ 1.8 × 5단계, ≥ 1.5 × (5단계 + 따로 든 3단계 속성). test/core/v028-bench.test.js가 같은 함수로 지킨다.
// 쓰기: node scripts/weapon-bench.mjs [--weapons=swatter,coil] [--seeds=2] [--seconds=20] [--workers=2] [--levels] [--json=파일]
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { startNight, stepNight, drainEvents, STEP } from '../src/core/sim.js';
import { spawnEnemy } from '../src/core/enemies.js';
import { KIT_WEAPONS, KIT_ELEMENTS, KIT_BASE } from '../src/core/kit.js';
import { applyFuse } from '../src/core/fuse.js';

const CENTER = { x: 700, y: 1250 };
const EXP = { pio: 'bullets', daol: 'weaver', dodam: 'builder' };

// 조용한 밤 하나에 과녁만 놓고 seconds초를 돈다. 걷기 2.2초 · 서기 0.7초를 되풀이하며 크게 돈다(실제 손놀림에 가깝게).
// mode 'swarm': 쫓아오는 나방 60마리, 쓰러지면 다시 나온다 · 'boss': 느린 큰 적 하나와 나방 10마리
export function benchRun({ weapon, level = 5, element = null, fused = null, mode = 'swarm', seed = 1, seconds = 20, hp = 220, at = 200, watch = null }) {
  const def = KIT_WEAPONS.find(item => item.id === weapon);
  const char = def && def.chars ? def.chars[0] : 'pio';
  const state = startNight({ seed, firstNight: false, experiment: EXP[char], draft: { open: null } });
  state.draft.start = false;
  state.t = at; // 진화가 나올 즈음(3~5분): 혼자 있는 속성은 그 시각 나방 체력을 따라 세다
  quiet(state);
  const { player, cards } = state;
  player.x = CENTER.x;
  player.y = CENTER.y;
  state.trail = [{ x: player.x, y: player.y }];
  if (def) cards.owned[weapon] = level;
  if (element) cards.owned[element] = 3;
  if (fused) {
    cards.owned[fused] = 3;
    applyFuse(state, weapon, fused);
    state.draft.fusing = null;
    state.hitStop = 0;
    cards.holdUntil = 0;
  }
  state.stats.byWeapon = {};
  const want = mode === 'swarm' ? 60 : 10;
  const spawn = far => {
    const a = state.rng.range(0, Math.PI * 2);
    const r = far ? state.rng.range(300, 420) : state.rng.range(80, 400);
    spawnEnemy(state, 'moth', player.x + Math.cos(a) * r, player.y + Math.sin(a) * r, { hp, maxHp: hp, scripted: false });
  };
  for (let i = 0; i < want; i++) spawn(false);
  let big = null;
  if (mode === 'boss') big = spawnEnemy(state, 'moth', player.x + 140, player.y - 60, { hp: 1e8, maxHp: 1e8, radius: 46, speed: 60, elite: true });
  const warm = 3; // 자리 잡는 시간은 세지 않는다
  let before = {};
  let bigHp = 1e8;
  for (let i = 0; i < (seconds + warm) / STEP; i++) {
    const walk = char === 'dodam' ? 1.7 : def && def.signature === 'daol' ? 9 : 2.2; // 도담은 멈춰야 세운다. 다올의 실 무기는 쉬지 않고 감는다
    const beat = state.t % (char === 'dodam' ? 3 : 2.9);
    // 다올의 실 무기는 작은 원을 되풀이해 그린다(반지름 74): 크게 도는 걸음으로는 고리가 어쩌다 한 번 닫혀 재는 값이 운에 흔들렸다
    const a = def && def.signature === 'daol' ? state.t * 2.5 : state.t * 1.25 + (Math.floor(state.t / 7) % 2 ? Math.PI * 0.6 : 0);
    const pull = { x: (CENTER.x - player.x) / 260, y: (CENTER.y - player.y) / 260 };
    let ix = Math.cos(a) + pull.x;
    let iy = Math.sin(a) + pull.y;
    const d = Math.hypot(ix, iy) || 1;
    ix /= d;
    iy /= d;
    player.inv = 9;
    player.hearts = player.maxHearts;
    state.lighthouse.hp = state.lighthouse.maxHp;
    state.enemyShots.length = 0;
    state.pickups.length = 0;
    state.light = 0;
    Object.assign(cards, { pendingGold: 0, pendingLevels: 0 }); // 창이 열리면 시간이 느려진 채로 재게 된다
    cards.goldQueue.length = 0;
    if (def && !def.signature) player.fireCd = 1e9;
    stepNight(state, STEP, beat < walk ? { x: ix, y: iy } : { x: 0, y: 0 });
    const events = drainEvents(state);
    if (watch) watch(state, events); // 테스트가 같은 틀로 움직임을 본다
    let alive = 0;
    for (const enemy of state.enemies) if (!enemy.dead && enemy !== big) alive++;
    for (; alive < want; alive++) spawn(true);
    if (Math.abs(state.t - at - warm) < STEP / 2) {
      before = JSON.parse(JSON.stringify(state.stats.byWeapon));
      if (big) bigHp = big.hp;
    }
  }
  const dmg = id => ((state.stats.byWeapon[id] || { dmg: 0 }).dmg - ((before[id] || { dmg: 0 }).dmg)) / seconds;
  const kills = id => ((state.stats.byWeapon[id] || { kills: 0 }).kills - ((before[id] || { kills: 0 }).kills)) / seconds;
  if (big) return { weapon: (bigHp - big.hp) / seconds, element: 0, kills: 0 }; // 보스 앞: 보스가 받은 피해 모두
  return { weapon: dmg(weapon), element: element ? dmg(element) : 0, kills: kills(weapon) + (element ? kills(element) : 0) };
}

function quiet(state) {
  const { director } = state;
  state.enemies.length = 0;
  state.lost.length = 0;
  Object.assign(director, { openingDone: 99, cagedTimer: 1e9, mothCarry: -1e9, nextBiterAt: 1e9, nextLumpAt: 1e9, namedDone: { dodam: true, rang: true, moru: true } });
  state.night = { ...state.night, timeline: { ...state.night.timeline, clusters: [], bossArrive: 1e9, bossWarning: 1e9 }, beats: null, acts: null, waves: [] };
  director.waves = [];
  director.marks = [];
  director.clusters = [];
  state.event = null;
  state.lanterns = [];
  if (state.practice) state.practice = { ...state.practice, phase: 'done' };
}

// 한 무기의 표: 단계별 떼 · 보스 초당 피해, 속성마다 진화한 뒤의 배수
// hp = 떼 한 마리 체력: 단단하게 두면 적이 모자라 배수가 눌리지 않는다
export function benchWeapon(id, { seeds = 1, seconds = 20, levels = false, hp = 1500 } = {}) {
  const avg = given => {
    let spec = given;
    let weapon = 0;
    let element = 0;
    if (spec.mode === 'swarm') spec = { hp, ...spec };
    for (let seed = 1; seed <= seeds; seed++) {
      const out = benchRun({ weapon: id, seconds, seed, ...spec });
      weapon += out.weapon / seeds;
      element += out.element / seeds;
    }
    return { weapon, element, sum: weapon + element };
  };
  const row = { id, levels: {}, five: {}, fused: {} };
  // 다올은 무기 단계가 없어도 고리를 닫으면 친다. 그 몫을 빼고 견준다(안 빼면 실이 세 배가 돼도 1.4배로 보인다)
  const bare = {};
  for (const mode of ['swarm', 'boss']) bare[mode] = (KIT_WEAPONS.find(item => item.id === id) || {}).signature === 'daol' ? avg({ level: 0, mode }).weapon : 0;
  for (const mode of ['swarm', 'boss']) {
    if (levels) row.levels[mode] = [1, 2, 3, 4].map(level => avg({ level, mode }).weapon);
    row.five[mode] = avg({ mode }).weapon - bare[mode];
  }
  for (const el of KIT_ELEMENTS) {
    const out = { };
    for (const mode of ['swarm', 'boss']) {
      const both = avg({ mode, element: el.id });
      const fused = avg({ mode, fused: el.id });
      both.sum -= bare[mode];
      fused.weapon -= bare[mode];
      out[mode] = { both: both.sum, fused: fused.weapon, vsFive: fused.weapon / row.five[mode], vsBoth: fused.weapon / both.sum };
    }
    row.fused[el.id] = out;
  }
  return row;
}

function args() {
  const out = {};
  for (const arg of process.argv.slice(2)) {
    const [key, value] = arg.replace(/^--/, '').split('=');
    out[key] = value === undefined ? true : value;
  }
  return out;
}

if (!isMainThread && workerData && workerData.bench) {
  parentPort.on('message', job => parentPort.postMessage(benchWeapon(job.id, job.options)));
  parentPort.postMessage('ready');
} else if (isMainThread && process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const opt = args();
  const ids = opt.weapons ? opt.weapons.split(',') : KIT_WEAPONS.map(item => item.id);
  const options = { seeds: Number(opt.seeds) || 1, seconds: Number(opt.seconds) || 20, levels: Boolean(opt.levels), hp: Number(opt.hp) || 1500 };
  const rows = [];
  const queue = [...ids];
  await Promise.all(Array.from({ length: Math.min(ids.length, Number(opt.workers) || 2) }, () => new Promise((resolve, reject) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { bench: true } });
    const next = () => {
      const id = queue.shift();
      if (!id) {
        worker.terminate();
        resolve();
      } else worker.postMessage({ id, options });
    };
    worker.on('message', msg => {
      if (msg !== 'ready') rows.push(msg);
      next();
    });
    worker.on('error', reject);
  })));
  rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  const f = n => String(Math.round(n)).padStart(5);
  const x = n => n.toFixed(2).padStart(5);
  console.log(`기본 배율 ${KIT_BASE} · ${options.seconds}초 × ${options.seeds}판 · 떼(60마리) / 보스`);
  for (const row of rows) {
    const name = KIT_WEAPONS.find(item => item.id === row.id).name;
    if (options.levels) console.log(`${row.id.padEnd(10)} ${name}  떼 ${row.levels.swarm.map(f).join('')}${f(row.five.swarm)}   보스 ${row.levels.boss.map(f).join('')}${f(row.five.boss)}`);
    else console.log(`${row.id.padEnd(10)} ${name}  5단계 떼 ${f(row.five.swarm)} 보스 ${f(row.five.boss)}`);
    console.log(`   ${KIT_ELEMENTS.map(el => `${el.name} 떼×${x(row.fused[el.id].swarm.vsFive)}(${x(row.fused[el.id].swarm.vsBoth)}) 보스×${x(row.fused[el.id].boss.vsFive)}(${x(row.fused[el.id].boss.vsBoth)})`).join('\n   ')}`);
  }
  if (opt.json) writeFileSync(opt.json, JSON.stringify(rows));
}
