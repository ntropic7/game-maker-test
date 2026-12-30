// v0.31 등대 습격(오너 테스트 #10 "등대를 지켜야겠다라는 생각이 든적은 없긴한데 1스테이지라 1스테이지부터 빡셀필욘 없다고 보고,
// 다른 스테이지, 혹은 첫 스테이지의 다른 단계에서 조정이 되면 될듯하네"). 1단계는 그대로 두고 2단계부터 판마다 세 번 온다.
// 흐름: 예고(RAID.warn초) → 등대벌레 떼가 한쪽(뒤로 갈수록 두세 쪽)에서 줄지어 등대로 기어와 갉는다 → 다 잡으면 등대 앞에 상자, 등대 체력도 조금 찬다.
// 시간 제한은 없다: 등대 체력이 곧 남은 시간이다. 놔두면 등대가 꺼져 판이 끝나므로 하던 일을 멈추고 돌아갈 까닭이 된다.
// 상태: state.raid = { stage: 'idle' | 'warn' | 'on', round, startAt, angles, total } · 벌레는 enemy.raid = 몇 번째 습격
// 사건: raidWarn { x, y, round, dur } · raidStart { round, count } · raidWin { x, y, round }
// 판 기록: stats.raids = { come, won, log: [{ at 시작한 때, n 마리, away 그때 주인공과 등대의 거리, dur 다 잡는 데 걸린 초(못 막았으면 null), lost 그동안 깎인 등대 체력 }] }
import { ENEMIES, RAID } from './config.js';
import { clamp } from './math.js';
import { announce, emit } from './run.js';
import { stepInfo } from './difficulty.js';
import { actBreakOn, beatAt, beatsQuiet, outOfView } from './director.js';
import { midbossAlive } from './midboss.js';
import { spawnEnemy } from './enemies.js';
import { dropChest } from './loot.js';
import { repairLighthouse } from './beacon.js';

const raidOff = state => state.firstNight || !state.night.raidBox || stepInfo(state).n < RAID.from || beatsQuiet(state);

export function updateRaid(state) {
  if (state.phase !== 'playing' || raidOff(state)) return;
  if (!state.raid) state.raid = { stage: 'idle', round: 0, startAt: 0, angles: [], total: 0 };
  const raid = state.raid;
  if (raid.stage === 'idle') planRaid(state, raid);
  else if (raid.stage === 'warn') {
    // 등대로 돌아오는 동안 다른 벌레까지 겹치지 않게 평소 무리는 미룬다
    if (state.t >= raid.startAt) startRaid(state, raid);
  } else if (raidLeft(state) === 0) winRaid(state, raid);
  if (raid.stage !== 'idle' && state.director.beat) state.director.beat.nextGnawerAt = Math.max(state.director.beat.nextGnawerAt, state.t + RAID.rest);
}

// 다음 습격: 보스 · 막 사이 숨 고르기와 겹치지 않게 기다리고, 너무 늦었으면 그 차례는 거른다
function planRaid(state, raid) {
  const times = state.night.raids || RAID.at; // v0.34 마을마다 다르다(갯마을은 모두 밀물에 헤엄쳐 온다)
  if (raid.round >= times.length) return;
  const due = beatAt(state, times[raid.round]) - RAID.warn;
  if (state.t < due) return;
  if (state.t > due + RAID.late) { raid.round += 1; return; }
  if (actBreakOn(state) || state.boss || midbossAlive(state)) return;
  raid.stage = 'warn';
  raid.startAt = state.t + RAID.warn;
  raid.angles = raidAngles(state, RAID.sides[raid.round] + (stepInfo(state).n >= RAID.moreFrom ? 1 : 0));
  state.stats.raids ??= { come: 0, won: 0, log: [] };
  state.stats.raids.come += 1;
  const lh = state.lighthouse;
  emit(state, 'raidWarn', { x: lh.x + Math.cos(raid.angles[0]) * 90, y: lh.y + Math.sin(raid.angles[0]) * 90, round: raid.round + 1, dur: RAID.warn });
}

// 몰려올 방향: 둘 이상이면 고르게 벌린다
function raidAngles(state, sides) {
  const a0 = state.rng.range(0, Math.PI * 2);
  return Array.from({ length: sides }, (_, i) => a0 + (i / sides) * Math.PI * 2 + (i ? state.rng.range(-0.3, 0.3) : 0));
}

function startRaid(state, raid) {
  const lh = state.lighthouse;
  const { world } = state;
  const step = stepInfo(state).n;
  const count = RAID.counts[Math.min(RAID.counts.length, step - RAID.from + 1) - 1][raid.round];
  const big = RAID.bigs[raid.round];
  const base = ENEMIES.gnawer;
  let left = count;
  raid.angles.forEach((angle, side) => {
    const n = Math.round(left / (raid.angles.length - side));
    left -= n;
    // 나올 자리가 화면 안이면 조금씩 돌려 화면 밖을 찾는다
    let a = angle;
    const at = (t, r) => [lh.x + Math.cos(t) * r, lh.y + Math.sin(t) * r];
    for (let i = 0; i < 12 && !outOfView(state, ...at(a, RAID.out)); i++) a = angle + (i % 2 ? -1 : 1) * (Math.floor(i / 2) + 1) * 0.45;
    const nx = -Math.sin(a);
    const ny = Math.cos(a);
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / RAID.row);
      const inRow = Math.min(RAID.row, n - row * RAID.row);
      const off = ((i % RAID.row) - (inRow - 1) / 2) * RAID.gap;
      const [x0, y0] = at(a, RAID.out + row * RAID.gap);
      const chief = i === 0 && side < big;
      const x = clamp(x0 + nx * off, 10, world.width - 10);
      const y = clamp(y0 + ny * off, 10, world.height - 10);
      const bug = spawnEnemy(state, 'gnawer', x, y, { raid: raid.round + 1, gnaw: RAID.gnaw * (chief ? RAID.big.gnaw : 1), ...(chief ? { elite: true, radius: base.radius * RAID.big.size } : null) });
      if (!bug) continue;
      bug.speed *= RAID.speed;
      if (chief) { bug.hp *= RAID.big.hp; bug.maxHp = bug.hp; bug.speed *= RAID.big.speed; }
    }
  });
  raid.stage = 'on';
  raid.total = raidLeft(state);
  raid.lostFrom = state.stats.beaconLost || 0;
  state.stats.raids.log.push({ at: Math.round(state.t), n: raid.total, away: Math.round(Math.hypot(state.player.x - lh.x, state.player.y - lh.y)), dur: null, lost: null });
  emit(state, 'raidStart', { round: raid.round + 1, count: raid.total });
}

function raidLeft(state) {
  let n = 0;
  for (const enemy of state.enemies) if (enemy.raid && !enemy.dead) n++;
  return n;
}

function winRaid(state, raid) {
  const lh = state.lighthouse;
  raid.stage = 'idle';
  raid.round += 1;
  state.stats.raids.won += 1;
  const note = state.stats.raids.log.at(-1);
  note.dur = Math.round(state.t - note.at);
  note.lost = Math.round(((state.stats.beaconLost || 0) - raid.lostFrom) * 10) / 10;
  dropChest(state, lh.x, lh.y + 118, RAID.gold[raid.round - 1]);
  repairLighthouse(state, RAID.heal, 'raid');
  announce(state, null, '등대를 지켰습니다!', 2.6, 'gold');
  emit(state, 'raidWin', { x: lh.x, y: lh.y, round: raid.round });
}

// 습격 중인가(예고 포함): 등대 표시 · 할 일 줄 · 봇이 읽는다
export const raidOn = state => Boolean(state.raid && state.raid.stage !== 'idle');

// 사건 칸: 남은 벌레와 보상. left가 null이면 남은 시간 대신 잡은 만큼 막대가 찬다
export function raidQuest(state) {
  const raid = state.raid;
  if (!raid || raid.stage !== 'on') return null;
  const total = Math.max(1, raid.total);
  return { id: 'raid', title: state.night.looks ? '불가사리' : '등대벌레', done: Math.min(total, Math.max(0, total - raidLeft(state))), total, left: null, dur: 1, reward: RAID.gold[raid.round] ? '황금 상자' : '상자', tone: 'danger' };
}
