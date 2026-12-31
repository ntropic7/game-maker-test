// v0.37 떼의 수치와 움직이는 길(잎 모듈: enemies.js · loot.js · lighthouse.js가 함께 읽는다. 떼를 내보내는 일은 swarm.js)
// 설계 docs/design/afterlight-v037-finish.md
//
// 왜: 오너 테스트 #13 "같은게임같은행위 반복하는거같아서", "진화해도 멋도맛도없고". 잘 피하는 봇으로 과수원 서른여섯 판을 재어 보니
//   화면 안의 적(가운데값)   처음 2분 1마리 · 2~5분 5마리 · 그 뒤 10마리
//   등대가 터뜨린 적(가운데값)   한 번에 4마리. 등대로 돌아간 것의 절반은 셋 이하만 터졌다
// 떼가 '1초에 몇 마리'로 나오니 무기가 셀수록 화면이 비었다. 쓸어 버릴 것도, 등대로 끌고 갈 것도 없었다.
// 그래서 떼는 '둘레에 늘 몇 마리'로 채운다(floor). 세질수록 빨리 잡고, 잡은 만큼 빨리 다시 온다.

const swRows = rows => Object.freeze(rows.map(row => Object.freeze(row)));
export const SWARM = Object.freeze({
  // 이 네모 안의 나방을 센다(화면은 가로 205 · 세로 415쯤이다)
  nearX: 310, nearY: 520,
  // 화면 바로 밖 이 타원에서 나온다
  outX: Object.freeze([262, 300]), outY: Object.freeze([462, 505]),
  // 나는 185로 걷고 나방은 66으로 난다. 걷는 동안에는 떼가 늘 뒤에 처져 화면이 비었다. 그래서
  ahead: 0.72, spread: 1.15, // 걷는 중에는 이 몫이 가는 쪽(좌우 spread 라디안) 앞에서 나온다
  late: 1.3, // 화면 밖에 이만큼(초) 처진 나방은 앞쪽으로 돌아 나온다(다시 만들지 않고 옮긴다)
  floor: swRows([[0, 8], [14, 16], [40, 26], [90, 34], [165, 42], [220, 46], [330, 62], [440, 78], [540, 90]]),
  fill: swRows([[0, 5], [40, 9], [110, 14], [220, 22], [330, 32], [440, 43], [540, 52]]), // 1초에 채우는 수의 상한: 한 번에 쓸어 버리면 두세 숨은 비어 있다
  pack: swRows([[0, 7], [40, 13], [110, 21], [220, 31], [330, 42], [440, 54]]), // 한 덩이로 함께 온다: 졸졸 오면 하나씩 사라지고 만다. 뭉쳐 와야 한 번에 쓸린다
  who: Object.freeze({ weaver: 0.7, builder: 0.9 }), // 다올의 빛실과 도담의 등불은 피오의 활보다 넓게 못 쓴다: 수도 채우는 빠르기도 이 몫
  light: 1.35, // 빛 방울이 쌓이는 빠르기(예전 1초 나방 수의 몇 배). 큰 물결과 등대가 주던 몫까지 여기서 채운다
  step: Object.freeze([1, 1.06, 1.12, 1.16, 1.2]),
  boss: 0.5, // 막 보스와 싸우는 동안은 반만: 보스가 주인공이다
  lightBank: 40, // 아직 안 나온 빛 방울을 이만큼까지 모아 둔다
  // 등대로 돌아갈 때: 불빛을 본 벌레가 함께 몰려든다. 등대로 돌아간 것 넷 가운데 하나는 셋도 못 터뜨리고 끝났다(봇).
  // 주민 line명 이상을 데리고 불이 찬 등대에 from 안으로 다가서면, 등대 너머와 양옆에서 base + per × 사람 수만큼 날아와 등대 둘레(ring)에 모인다
  home: Object.freeze({ from: 350, line: 3, charge: 0.8, every: 8, base: 6, per: 2.6, max: 46, grow: Object.freeze([0.75, 1.25]), speed: 235, out: Object.freeze([330, 430]), side: 1.9, ring: Object.freeze([118, 190]), packs: 5 }),
});

// 떼가 모양을 지어 오는 장면(명목 시각. director.beatAt이 막 시작에 맞춘다). 네 번뿐이던 큰 물결(NIGHT_BEATS.waves) 사이를 채운다.
// 모양마다 비키는 법이 다르다: 줄은 옆으로 비켜 옆구리를 치고, 벽은 틈으로 빠지고, 소용돌이는 한쪽을 뚫고 나간다
//   flock 쐐기 · snake 굽이치는 줄 · wall 틈이 하나 있는 벽 · pincer 양쪽에서 · spiral 둘레를 돌며 좁혀 오기 · cross 네 쪽에서 차례로
export const SWARM_SCENES = Object.freeze([
  { at: 18, kind: 'flock', n: 13 }, { at: 78, kind: 'snake', n: 34 }, { at: 104, kind: 'wall', n: 19 }, { at: 121, kind: 'pincer', n: 17 },
  { at: 240, kind: 'spiral', n: 48 }, { at: 268, kind: 'snake', n: 50 }, { at: 291, kind: 'wall', n: 21, times: 2 }, { at: 338, kind: 'cross', n: 17 }, { at: 366, kind: 'spiral', n: 60 },
  { at: 448, kind: 'wall', n: 23, times: 3 }, { at: 492, kind: 'snake', n: 72 }, { at: 514, kind: 'cross', n: 23 },
].map(scene => Object.freeze(scene)));

// 이 판에 떼가 있나: 주워 쓰는 과수원 판. 첫 판(튜토리얼)은 처음 1분을 비워 둔다
export const swarmOn = state => Boolean(state.swarm) && !(state.firstNight && state.t < 60);

// [[시각, 값], …] 사이를 곧게 잇는다
export function swarmAt(table, t) {
  for (let i = 0; i < table.length - 1; i++) {
    const [t0, v0] = table[i];
    const [t1, v1] = table[i + 1];
    if (t < t1) return v0 + ((v1 - v0) * Math.max(0, t - t0)) / (t1 - t0);
  }
  return table[table.length - 1][1];
}

// 떼의 나방을 잡았을 때 빛 방울이 나오나. 벌이는 예전 그대로(1초에 나오던 만큼만)이고 수만 늘린다: 떼가 늘었다고 레벨이 세 배로 빨리 오르면 판이 싱거워진다
export function swarmPays(state) {
  if (!state.swarm) return true;
  if (state.swarm.light < 1) return false;
  state.swarm.light -= 1;
  return true;
}

// 등대가 터뜨린 적이 주는 빛(몇 마리에 1). 떼가 는 만큼 나눈다
export const swarmPerLight = (state, normal) => (state.swarm ? normal * 1.6 : normal);
// 대폭발의 문턱: 언제나 둘레에 있는 떼보다 많이 끌고 와야 한다
export const swarmGoldK = (state, normal) => (state.swarm ? Math.max(normal, Math.round(swarmAt(SWARM.floor, state.t) * 0.55)) : normal);

// 큰 물결(NIGHT_BEATS.waves의 둘러싸기와 가로지르기)의 수: 평소의 떼가 늘었으니 큰 물결은 그보다 커야 큰 물결이다
export const swarmBig = (state, count) => (state.swarm ? Math.round(count * 1.75) : count);

// 모양을 지은 나방의 한 틱(enemies.updateMoth가 가장 먼저 부른다). 길이 끝나면 false를 돌려주고, 그 뒤로는 여느 나방처럼 쫓는다.
// 자리를 정하지 않고 빠르기만 준다: 무기가 밀고 당기고 띄우는 것이 그대로 먹는다
export function swarmPath(state, moth, dt) {
  const p = moth.path;
  const s = state.t - p.t0;
  if (s >= p.last || state.t >= p.until) {
    moth.path = null;
    return false;
  }
  if (p.kind === 'snake') {
    const side = Math.cos(s * p.freq - p.lag) * p.amp * p.freq;
    moth.x += (p.dx * p.speed - p.dy * side) * dt;
    moth.y += (p.dy * p.speed + p.dx * side) * dt;
    moth.facing = p.dx * p.speed - p.dy * side > 0 ? 1 : -1;
    return true;
  }
  if (p.kind === 'home') { // 등대 불빛 둘레로 날아와 모인다
    const hx = p.x - moth.x;
    const hy = p.y - moth.y;
    const far = Math.hypot(hx, hy) || 1;
    if (far < 14) {
      moth.path = null;
      return false;
    }
    const step = Math.min(far, p.speed * dt);
    moth.x += (hx / far) * step;
    moth.y += (hy / far) * step;
    moth.facing = hx > 0 ? 1 : -1;
    return true;
  }
  // spiral: 지금 피오 둘레를 돌며 좁혀 온다. 가까워지면 길에서 풀려 달려든다
  const { player } = state;
  const rx = moth.x - player.x;
  const ry = moth.y - player.y;
  const r = Math.hypot(rx, ry) || 1;
  if (r < p.near) {
    moth.path = null;
    return false;
  }
  const inward = r > p.far ? p.inward * 2 : p.inward;
  moth.x += ((-ry / r) * p.turn * p.speed - (rx / r) * inward) * dt;
  moth.y += ((rx / r) * p.turn * p.speed - (ry / r) * inward) * dt;
  moth.facing = -ry * p.turn > 0 ? 1 : -1;
  return true;
}

// 장날의 나방은 고리로 가는 길이라 떼로 세지 않는다
export const swarmCounts = moth => moth.kind === 'moth' && !moth.dead && !moth.elite && !moth.goal && !moth.scripted && !moth.practice;
