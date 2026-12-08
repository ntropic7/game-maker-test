// v0.21 봉인 상자(설계 §2.4)·부엉이 둥지(D6 §10.2)·대장장이 모루(PM 결정 §2.5)·새벽 봉인 맡기기(Core-M).
// 떨굼(중간 보스·우두머리·보스) → 줄(꼬리·꽉 찬 줄·쏘지 않음) → 위험(끊김·부엉이·둥지) → 맡김(상자 창)·새벽 → 요약·저장.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, hudSnapshot, runSummary, claimChest, chooseCard, stepNight, drainEvents, STEP } from '../../src/core/sim.js';
import { META, WORLD } from '../../src/core/config.js';
import { gearMult } from '../../src/core/items.js';
import { spawnEnemy, spawnElite, settleEnemyDeaths } from '../../src/core/enemies.js';
import { spawnMidboss } from '../../src/core/midboss.js';
import { spawnBoss, defeatBoss } from '../../src/core/boss.js';
import { damageEnemy } from '../../src/core/damage.js';
import { dropSeal } from '../../src/core/loot.js';
import { dropFrom } from '../../src/core/line.js';
import { makeVillager } from '../../src/core/run.js';
import { missionGoal } from '../../src/core/mission.js';
import { updateMoru } from '../../src/core/moru.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { GROWTH_COPY } from '../../src/core/growthCopy.js';
import { applyRun, defaultProfile } from '../../src/save.js';
import { metaFor } from '../../src/growth.js';
import { run } from './helpers.js';
import { quietNight, placePlayer, addLine, bankAndResolve, first, all, LH } from './helpers12.js';

const pick = (obj, keys) => Object.fromEntries(keys.map(key => [key, obj[key]]));
const PIO = Object.freeze({ char: 'pio', train: {} });

// 생성이 멈춘 성장 판(피오는 쏘지 않는다: 시험 대상 적·부엉이를 쓰러뜨리지 않게)
function sealNight(options = {}) {
  const state = quietNight({ meta: PIO, ...options });
  state.player.fireCd = 1e9;
  state.events.length = 0;
  return state;
}

function runUntil(state, seconds, done, input = { x: 0, y: 0 }) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / STEP) && state.phase !== 'ended'; i++) {
    events.push(...run(state, STEP, input));
    if (done(state, events)) break;
  }
  return events;
}

// 서쪽 가장자리 가까이에서 부엉이가 item을 채어 맵 밖으로 나가게 한다(둥지까지). 그동안의 사건을 돌려준다.
function owlSteal(state, item) {
  item.x = 70;
  item.y = 700;
  const owl = spawnEnemy(state, 'owl', 82, 700);
  return { owl, events: runUntil(state, 8, () => !state.enemies.includes(owl)) };
}

// ── 떨굼 ──
test('봉인 드랍: 중간 보스는 어떤 kind든(enemy.midboss) 못 찾은 봉인을 순서대로 꼭 떨구고, 다 찾았으면 봉인 대신 엽전(sealCash)', () => {
  const state = sealNight();
  const boss = spawnMidboss(state);
  damageEnemy(state, boss, 1e9, 'shot');
  const events = run(state, STEP);
  assert.deepEqual(pick(first(events, 'sealDrop'), ['weapon', 'legend']), { weapon: 'orbit', legend: false });
  assert.ok(first(events, 'chestDropped')?.gold, '금빛 상자도 그대로 떨군다');
  const box = state.lost.find(item => item.seal === 'orbit');
  assert.ok(box);
  assert.deepEqual(pick(box, ['named', 'legend', 'status']), { named: null, legend: false, status: 'lost' });
  assert.deepEqual([state.tip.text, state.tip.speaker, state.tip.tone], [GROWTH_COPY.seal.by.pio.drop, 'pio', 'gold'], '주인공 목소리');
  // 왕거미(Core-R)도 같은 길: kind만 다른 중간 보스
  const queen = { id: 9001, kind: 'queenSpider', midboss: true, dead: true, x: 600, y: 500, hp: 0, maxHp: 3500, radius: 40 };
  state.enemies.push(queen);
  settleEnemyDeaths(state);
  assert.equal(state.events.filter(e => e.type === 'sealDrop').at(-1).weapon, 'meteor');
  assert.deepEqual(state.meta.sealQueue, []);
  // 셋째 중간 보스: 떨굴 봉인이 없으면 엽전 +30(요약 sealCash · parts)
  state.events.length = 0;
  state.enemies.push({ ...queen, id: 9002, settled: false });
  settleEnemyDeaths(state);
  assert.equal(state.events.filter(e => e.type === 'sealDrop').length, 0);
  assert.deepEqual(pick(state.events.find(e => e.type === 'sealCash'), ['amount']), { amount: META.shards.sealCash });
  assert.equal(state.tip.text, GROWTH_COPY.seal.allFound.replace('{n}', String(META.shards.sealCash)));
  const summary = runSummary(state);
  assert.deepEqual(pick(summary, ['midbossKills', 'sealCash']), { midbossKills: 3, sealCash: 1 });
  assert.deepEqual(summary.shards.parts.find(part => part.id === 'sealCash'), { id: 'sealCash', n: 1, amount: 30 });
  assert.deepEqual(summary.seals, [], '떨어지기만 한 봉인은 찾은 것이 아니다');
});

test('봉인 드랍: 우두머리는 25%(떨굴 봉인이 있을 때만 난수를 쓴다), 보스는 못 찾은 전설 봉인(누리가 챙기라고 말한다)', () => {
  const state = sealNight();
  const asked = [];
  let answer = true;
  state.rng.chance = p => { asked.push(p); return answer; };
  const killElite = () => {
    const elite = spawnElite(state, 'moth');
    damageEnemy(state, elite, 1e9, 'shot');
    return run(state, 0.2); // 우두머리 처치 정지 프레임(0.07초) 뒤에 뒤처리가 돈다
  };
  assert.equal(first(killElite(), 'sealDrop')?.weapon, 'orbit');
  assert.deepEqual(asked, [META.seal.eliteChance]);
  answer = false;
  assert.equal(first(killElite(), 'sealDrop'), undefined, '75%는 떨구지 않는다');
  state.meta.sealQueue.length = 0;
  asked.length = 0;
  answer = true;
  assert.equal(first(killElite(), 'sealDrop'), undefined);
  assert.deepEqual(asked, [], '떨굴 봉인이 없으면 난수를 쓰지 않는다');
  // 보스: 전설 봉인(은하수)
  state.events.length = 0;
  spawnBoss(state);
  defeatBoss(state, state.boss);
  const drop = state.events.find(e => e.type === 'sealDrop');
  assert.deepEqual(pick(drop, ['weapon', 'legend']), { weapon: 'milkyway', legend: true });
  assert.ok(state.lost.some(item => item.seal === 'milkyway' && item.legend));
  assert.deepEqual([state.tip.text, state.tip.speaker], [GROWTH_COPY.seal.nuri.legendDrop.pio, 'nuri']);
  assert.equal(state.meta.legendSeal, null, '한 판에 한 번');
});

test('봉인 드랍: 이미 찾은 전설은 보스가 떨구지 않고, 찾은 봉인은 대기열에서 빠진다(그다음 봉인부터)', () => {
  const state = sealNight({ meta: { char: 'pio', train: {}, found: ['orbit', 'milkyway'] } });
  assert.deepEqual(state.meta.sealQueue, ['meteor']);
  assert.equal(state.meta.legendSeal, null);
  spawnBoss(state);
  defeatBoss(state, state.boss);
  assert.equal(state.events.filter(e => e.type === 'sealDrop').length, 0);
});

// ── 줄 ──
test('봉인 상자 줄: 닿으면 꽉 찬 줄에도 꼬리에 서고(sealJoin · hud.seals), 쏘지 않으며 맡기기 인원(lineN)·최대 줄 기록에 안 든다', () => {
  const state = sealNight();
  placePlayer(state, 500, 1200);
  addLine(state, 12);
  const maxLine = state.stats.maxLine;
  const box = dropSeal(state, 500, 1200, 'orbit');
  const villager = makeVillager(state, 505, 1200);
  state.lost.push(villager);
  const events = run(state, STEP);
  assert.equal(state.line.at(-1), box, '줄 꼬리');
  assert.equal(box.status, 'line');
  assert.ok(state.lost.includes(villager), '꽉 찬 줄에 주민은 못 붙는다');
  assert.deepEqual(pick(first(events, 'sealJoin'), ['weapon', 'legend']), { weapon: 'orbit', legend: false });
  const hud = hudSnapshot(state);
  assert.deepEqual([hud.seals, hud.line, hud.lineN], [['orbit'], 13, 12]);
  assert.equal(state.stats.maxLine, maxLine);
  assert.equal(state.tip.text, GROWTH_COPY.seal.rule, '처음 줄에 서면 규칙 한 줄(프로필 1회)');
  assert.ok(state.stats.tipsNew.includes('sealRule'));
  const cd = box.fireCd;
  spawnEnemy(state, 'moth', 520, 1150, { speed: 0, scripted: true, hp: 999, maxHp: 999 });
  run(state, 1);
  assert.equal(box.fireCd, cd, '봉인 상자는 쏘지 않는다');
  // 두 번째로 줄에 서면 주인공 줄
  const second = dropSeal(state, state.player.x, state.player.y, 'meteor');
  run(state, STEP);
  assert.equal(second.status, 'line');
  assert.equal(state.tip.text, GROWTH_COPY.seal.by.pio.join);
});

test('가장 긴 행렬 기록(maxLine)은 사람만 센다: 봉인 상자 뒤로 주민이 붙어도 상자는 빠진다', () => {
  const state = sealNight();
  placePlayer(state, 500, 1200);
  state.stats.maxLine = 0;
  dropSeal(state, 500, 1200, 'orbit');
  run(state, STEP);
  const villager = makeVillager(state, 500, 1200);
  state.lost.push(villager);
  run(state, STEP);
  assert.equal(state.line.length, 2);
  assert.equal(state.stats.maxLine, 1);
});

test('맞아서 줄이 끊기면 봉인 상자는 그 자리에 남는다(덤불로 가지 않음, 시간 제한 없음 · seal.fell 안내) — 다시 닿으면 줄에 선다', () => {
  const state = sealNight();
  placePlayer(state, 500, 1200);
  addLine(state, 1);
  const box = dropSeal(state, 500, 1200, 'orbit');
  run(state, STEP);
  addLine(state, 1);
  assert.equal(state.line.indexOf(box), 1);
  const drops = state.stats.drops;
  state.events.length = 0;
  assert.equal(dropFrom(state, 1, 'biter'), 2, '상자와 그 뒤 주민');
  const dropped = state.events.find(e => e.type === 'villagerDropped');
  assert.deepEqual(pick(dropped, ['count', 'seals']), { count: 2, seals: 1 });
  assert.equal(state.stats.drops, drops + 1, '떨어진 사람만 센다');
  assert.equal(box.status, 'lost');
  assert.equal(state.tip.text, GROWTH_COPY.seal.fell);
  const at = { x: box.x, y: box.y };
  placePlayer(state, 500, 400); // 멀리 떨어져 기다린다
  run(state, 15);
  assert.deepEqual([box.x, box.y, box.status], [at.x, at.y, 'lost'], '그대로 남는다');
  assert.ok(state.lost.includes(box));
  placePlayer(state, box.x, box.y);
  const again = run(state, STEP);
  assert.ok(first(again, 'sealJoin'));
  assert.equal(state.line.at(-1), box);
});

// ── 맡김 ──
test('봉인 맡기기: 등대 원에 들어가면 주민보다 먼저 sealBanked + 등불 상자 창(chestOpened seal) → 받은 뒤 주민 맡기기, 사람 수에서 빠진다', () => {
  const state = sealNight();
  placePlayer(state, LH.x, LH.y + 300);
  addLine(state, 3);
  const box = dropSeal(state, LH.x, LH.y + 300, 'orbit');
  run(state, STEP);
  assert.equal(state.line.at(-1), box);
  placePlayer(state, LH.x, LH.y + 40);
  const events = run(state, STEP);
  assert.deepEqual(pick(first(events, 'sealBanked'), ['weapon', 'legend']), { weapon: 'orbit', legend: false });
  const chest = first(events, 'chestOpened');
  assert.ok(chest && chest.seal === 'orbit' && !chest.gold, '등불 상자 하나를 바로 연다');
  assert.equal(state.phase, 'chest');
  assert.equal(first(events, 'bankStart'), undefined, '주민 맡기기는 상자를 받은 뒤');
  assert.equal(state.line.length, 3);
  assert.equal(state.tip.text, GROWTH_COPY.seal.by.pio.banked.replace('{weapon}', '회전 등불'));
  claimChest(state);
  const after = runUntil(state, 3, (s, list) => list.some(e => e.type === 'bankResult'));
  assert.equal(first(after, 'bankStart').count, 3);
  assert.equal(state.stats.banked, 3, '봉인 상자는 맡긴 주민·구조 목표에 안 든다');
  assert.equal(hudSnapshot(state).mission.rescued, 3);
  const summary = runSummary(state);
  assert.deepEqual(summary.seals, ['orbit']);
  assert.equal(summary.chests, 1);
});

test('봉인 상자만 맡기면 등대 충전을 쓰지 않고(폭발·맡기기 기록 없음), 둘을 한 번에 맡기면 상자 창 하나 + 등대 앞 땅 상자 하나', () => {
  const state = sealNight();
  placePlayer(state, LH.x, LH.y + 300);
  dropSeal(state, LH.x, LH.y + 300, 'orbit');
  dropSeal(state, LH.x, LH.y + 300, 'meteor');
  run(state, STEP);
  assert.deepEqual(hudSnapshot(state).seals.sort(), ['meteor', 'orbit']);
  placePlayer(state, LH.x, LH.y + 40);
  const events = run(state, STEP);
  assert.equal(all(events, 'sealBanked').length, 2);
  assert.equal(all(events, 'chestOpened').length, 1);
  assert.equal(all(events, 'chestDropped').length, 1, '나머지 상자는 등대 앞 땅에');
  claimChest(state);
  const later = run(state, 1);
  assert.equal(first(later, 'bankStart'), undefined);
  assert.equal(state.lighthouse.charge, 1, '충전은 그대로');
  assert.equal(state.stats.banks, 0);
  assert.deepEqual(runSummary(state).seals.sort(), ['meteor', 'orbit']);
});

test('새벽이 오면 땅(둥지 포함)·줄의 봉인은 모두 맡긴 것으로 친다(sealBanked dawn, 누리 한마디) — 부엉이가 나르는 것만 빠진다', () => {
  const state = sealNight({ meta: { char: 'daol', train: {} }, experiment: 'weaver' });
  placePlayer(state, LH.x, LH.y + 400);
  const inLine = dropSeal(state, LH.x, LH.y + 400, 'iceField');
  run(state, STEP);
  assert.equal(inLine.status, 'line');
  const onGround = dropSeal(state, 200, 300, 'zapField');
  const nested = dropSeal(state, 800, 300, 'moonHalo');
  nested.nest = { t: state.t, life: META.nest.life };
  const carried = dropSeal(state, 600, 300, 'iceField');
  state.lost.splice(state.lost.indexOf(carried), 1);
  carried.status = 'carried'; // 부엉이가 나르는 중(목록 밖)
  // 누리 + 구조 목표를 채운 맡기기 → 새벽
  const nuri = makeVillager(state, state.player.x, state.player.y, { named: 'nuri', variant: 2 });
  nuri.status = 'line';
  state.line.unshift(nuri);
  state.stats.banked = missionGoal(state);
  state.events.length = 0;
  const events = bankAndResolve(state);
  assert.ok(first(events, 'dawn'));
  const banked = all(events, 'sealBanked');
  assert.deepEqual(banked.map(e => e.weapon).sort(), ['iceField', 'moonHalo', 'zapField']);
  assert.ok(banked.every(e => e.dawn === true));
  assert.ok(!state.line.some(item => item.seal) && !state.lost.some(item => item.seal));
  assert.equal(onGround.status, 'banked');
  assert.equal(carried.status, 'carried');
  assert.deepEqual([state.tip.text, state.tip.speaker], [GROWTH_COPY.seal.nuri.dawnBank.daol, 'nuri']);
  assert.deepEqual(runSummary(state).seals.sort(), ['iceField', 'moonHalo', 'zapField']);
});

// ── 부엉이 ──
test('부엉이는 봉인 상자를 가장 먼저 노린다: 피오 곁 주민보다 먼 상자, 줄 가운데 선 상자도', () => {
  const state = sealNight();
  placePlayer(state, 500, 1000);
  const near = makeVillager(state, 520, 980);
  state.lost.push(near);
  const box = dropSeal(state, 150, 300, 'orbit');
  const owl = spawnEnemy(state, 'owl', 300, 600);
  const marked = runUntil(state, 10, () => owl.state === 'mark');
  assert.equal(first(marked, 'owlMark')?.targetId, box.id);
  // 줄 가운데의 상자
  const lineNight = sealNight();
  placePlayer(lineNight, 500, 1000);
  addLine(lineNight, 1);
  const middle = dropSeal(lineNight, 500, 1000, 'orbit');
  run(lineNight, STEP);
  addLine(lineNight, 2);
  run(lineNight, 0.5);
  assert.equal(lineNight.line.indexOf(middle), 1);
  const owl2 = spawnEnemy(lineNight, 'owl', 520, 700);
  const marked2 = runUntil(lineNight, 10, () => owl2.state === 'mark');
  assert.equal(first(marked2, 'owlMark')?.targetId, middle.id, '꼬리가 아니라 상자');
  const grabbed = runUntil(lineNight, 3, () => owl2.state === 'carry');
  assert.equal(first(grabbed, 'owlGrab')?.villagerId, middle.id);
  assert.equal(lineNight.tip.text, GROWTH_COPY.seal.grab, '상자를 처음 채 가면 상자 안내(프로필 1회)');
});

test('부엉이 둥지(D6): 가장자리를 넘으면 나르던 봉인을 안쪽 둥지에 내려놓고(nestDrop) 25초 안에 닿으면 되찾는다(nestRescue), 다른 부엉이는 둥지를 노리지 않는다', () => {
  const state = sealNight();
  placePlayer(state, 500, 1300);
  const box = dropSeal(state, 500, 600, 'orbit');
  const { events } = owlSteal(state, box);
  const escape = first(events, 'owlEscape');
  assert.deepEqual(pick(escape, ['villagerId', 'seal']), { villagerId: box.id, seal: 'orbit' });
  const drop = first(events, 'nestDrop');
  assert.deepEqual(pick(drop, ['seal', 'id', 'life']), { seal: 'orbit', id: box.id, life: META.nest.life });
  assert.ok(state.lost.includes(box));
  assert.equal(box.status, 'lost');
  assert.deepEqual(box.nest, { t: box.nest.t, life: META.nest.life });
  assert.equal(box.x, META.nest.inset, '서쪽 가장자리 안쪽');
  assert.equal(first(events, 'sealLost'), undefined, '둥지에 있는 동안은 잃지 않았다');
  assert.deepEqual([state.tip.text, state.tip.speaker, state.tip.tone], [GROWTH_COPY.seal.by.pio.nestDrop, 'pio', 'gold']);
  assert.equal(runSummary(state).nested, 1);
  // 둥지 위 다른 부엉이는 그 상자를 노리지 않는다
  const owl2 = spawnEnemy(state, 'owl', box.x + 20, box.y);
  const seen = run(state, 2);
  assert.ok(!all(seen, 'owlMark').some(e => e.targetId === box.id));
  assert.notEqual(owl2.targetId, box.id);
  // 25초 안에 닿으면 되찾는다
  placePlayer(state, box.x, box.y);
  const rescue = run(state, STEP);
  assert.deepEqual(pick(first(rescue, 'nestRescue'), ['seal', 'id']), { seal: 'orbit', id: box.id });
  assert.ok(first(rescue, 'sealJoin'));
  assert.equal(box.nest, undefined);
  assert.equal(state.line.at(-1), box);
  assert.equal(state.tip.text, GROWTH_COPY.seal.by.pio.nestRescue);
  assert.equal(runSummary(state).nestRescued, 1);
});

test('부엉이 둥지: 25초가 지나면 사라진다(nestGone) — 봉인은 sealLost·요약 sealsLost, 주민은 stats.stolen(도둑 잡이 기준)과 예전 안내', () => {
  const state = sealNight();
  placePlayer(state, 500, 1300);
  const box = dropSeal(state, 500, 600, 'orbit');
  owlSteal(state, box);
  const villager = makeVillager(state, 500, 600);
  state.lost.push(villager);
  owlSteal(state, villager);
  assert.ok(villager.nest && state.lost.includes(villager));
  assert.equal(state.stats.stolen || 0, 0, '둥지에 있는 동안은 잃지 않았다');
  assert.equal(state.tip.text, GROWTH_COPY.nest.drop.villager);
  const events = runUntil(state, META.nest.life + 1, () => !state.lost.includes(villager));
  const gone = all(events, 'nestGone');
  assert.deepEqual(gone.map(e => e.seal), ['orbit', null]);
  assert.deepEqual(pick(first(events, 'sealLost'), ['weapon', 'legend']), { weapon: 'orbit', legend: false });
  assert.ok(!state.lost.includes(box) && !state.lost.includes(villager));
  assert.deepEqual([box.status, villager.status], ['stolen', 'stolen']);
  assert.equal(state.stats.stolen, 1, '사라진 주민만 센다(봉인은 사람이 아니다)');
  assert.equal(state.tip.text, GROWTH_COPY.nest.gone.villager, '예전 "채 갔어" 안내는 이제 사라질 때');
  const summary = runSummary(state);
  assert.deepEqual([summary.sealsLost, summary.seals, summary.stolen], [['orbit'], [], 1]);
});

// ── 대장장이 모루 ──
// 조용한 판(진행자 멈춤)에서는 모루도 나오지 않으므로, 모루가 나올 때만 진행자를 잠깐 깨운다.
function moruTick(state) {
  state.director.quiet = false;
  updateMoru(state);
  state.director.quiet = undefined;
}

test('대장장이 모루: 성장 판에서 대장간이 닫혀 있으면 2:30에 북쪽에 나와 부르고, 맡기면 moruRescued → applyRun이 대장간을 연다 · 선물 담금질', () => {
  const state = sealNight({ meta: { char: 'pio', train: {}, forge: false } });
  state.t = 149;
  moruTick(state);
  assert.ok(!state.lost.some(item => item.named === 'moru'), '2:30 전에는 없다');
  state.t = 150;
  moruTick(state);
  const moru = state.lost.find(item => item.named === 'moru');
  assert.ok(moru, '나온다');
  const zone = state.night.zones.find(item => item.id === 'north');
  assert.ok(Math.hypot(moru.x - zone.x, moru.y - zone.y) < 60, '북쪽 구역');
  assert.deepEqual(pick(state.events.find(e => e.type === 'namedAppeared'), ['named']), { named: 'moru' });
  assert.equal(state.bubbles.find(b => b.named === 'moru')?.text, GROWTH_COPY.moru.calls[0]);
  state.t = 150 + META.moru.recall;
  moruTick(state);
  assert.equal(state.bubbles.find(b => b.named === 'moru')?.text, GROWTH_COPY.moru.calls[1], '못 데려왔으면 한 번 더 부른다');
  // 데려가 맡긴다
  placePlayer(state, moru.x, moru.y);
  run(state, STEP);
  assert.equal(state.line.at(-1)?.named, 'moru');
  assert.equal(state.bubbles.find(b => b.named === 'moru')?.text, GROWTH_COPY.moru.join);
  for (const villager of state.line) { villager.x = LH.x; villager.y = LH.y + 60; }
  placePlayer(state, LH.x, LH.y + 40);
  const banked = runUntil(state, 4, (s, list) => list.some(e => e.type === 'bankResult'));
  assert.ok(first(banked, 'bankResult'));
  const after = run(state, 0.5); // 폭발 정지 프레임 뒤
  assert.ok(first(after, 'moruRescued') || first(banked, 'moruRescued'));
  assert.equal(state.bubbles.find(b => b.named === 'moru')?.text, GROWTH_COPY.moru.banked);
  const summary = runSummary(state);
  assert.equal(summary.moruRescued, true);
  assert.ok(summary.named.includes('moru'));
  const result = applyRun(defaultProfile(), { ...summary, character: 'pio' });
  assert.equal(result.profile.meta.buildings.forge, true);
  assert.ok(result.growth.opened.includes('forge'));
  assert.equal(result.profile.met.moru, true);
  // 선물 담금질: 다음 레벨업 창에 끼어들고, 고르면 그 판 끝까지 주는 피해 ×1.1
  assert.ok(state.cards.giftQueue.some(gift => gift.id === 'temper' && gift.from === 'moru'));
  state.cards.pendingLevels = 1;
  runUntil(state, 3, s => s.phase === 'cards');
  const card = state.cards.offer.find(item => item.id === 'gift:temper');
  assert.ok(card, state.cards.offer.map(item => item.id).join(','));
  assert.deepEqual(pick(card, ['name', 'line', 'from', 'effectCat']), { name: GROWTH_COPY.moru.gift.name, line: GROWTH_COPY.moru.gift.line, from: 'moru', effectCat: 'gear' });
  const before = gearMult(state, 'damage');
  chooseCard(state, 'gift:temper');
  assert.ok(Math.abs(gearMult(state, 'damage') - before * META.moru.temper) < 1e-9);
  assert.ok(runSummary(state).gifts.includes('temper'));
});

test('모루는 성장 없는 판·대장간이 열린 프로필·조용한 판에는 나오지 않고, 도담 판에서는 제자에게 다른 한마디(joinBy)', () => {
  const plain = quietNight();
  plain.t = 200;
  plain.director.quiet = false;
  updateMoru(plain);
  assert.ok(!plain.lost.some(item => item.named === 'moru'), '성장 없는 판');
  const open = sealNight({ meta: { char: 'pio', train: {}, forge: true } });
  open.t = 200;
  moruTick(open);
  assert.ok(!open.lost.some(item => item.named === 'moru'), '대장간이 열린 프로필');
  const quiet = sealNight();
  quiet.t = 200;
  updateMoru(quiet);
  assert.ok(!quiet.lost.some(item => item.named === 'moru'), '조용한 판(진행자 멈춤)');
  const dodam = sealNight({ experiment: 'builder', meta: { char: 'dodam', train: {} } });
  dodam.t = 150;
  moruTick(dodam);
  const moru = dodam.lost.find(item => item.named === 'moru');
  placePlayer(dodam, moru.x, moru.y);
  run(dodam, STEP);
  assert.equal(dodam.bubbles.find(b => b.named === 'moru')?.text, GROWTH_COPY.moru.joinBy.dodam);
  // growth.metaFor는 대장간이 닫힌 프로필이면 forge false를 싣는다(판에 모루가 나온다)
  assert.equal(metaFor(defaultProfile(), 'pio').forge, false);
});

// ── 한 판 전체(봇): 기록이 서로 맞는다 ──
test('봇 한 판(성장 판): 맡긴 봉인은 모두 떨어졌던 것이고 잃은 것과 겹치지 않으며, applyRun이 그 캐릭터의 찾은 봉인으로 남긴다', () => {
  const state = startNight({ seed: 11, firstNight: false, meta: { char: 'pio', train: { revive: 1 } } });
  const bot = createBot(STRATEGIES.balanced);
  for (let i = 0; i < 700 * 60 && state.phase !== 'ended'; i++) {
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    else if (state.phase === 'chest') claimChest(state);
    stepNight(state, STEP, bot.input(state));
    drainEvents(state);
  }
  const summary = runSummary(state);
  const log = state.stats.sealLog || { dropped: [], banked: [], lost: [] };
  for (const id of [...summary.seals, ...summary.sealsLost]) assert.ok(log.dropped.includes(id), id);
  assert.ok(!summary.seals.some(id => summary.sealsLost.includes(id)));
  assert.ok(!log.dropped.some(id => state.meta.sealQueue.includes(id)), '떨어진 봉인은 대기열에 없다');
  if (summary.result === 'dawn') assert.ok(!state.line.some(item => item.seal) && !state.lost.some(item => item.seal), '새벽이면 남은 봉인이 없다');
  const profile = applyRun(defaultProfile(), summary).profile;
  assert.deepEqual(profile.meta.weapons.pio.found, ['orbit', 'meteor', 'milkyway'].filter(id => summary.seals.includes(id)));
  assert.equal(profile.meta.shards, summary.shards.total);
  assert.ok(WORLD.width > 0);
});
