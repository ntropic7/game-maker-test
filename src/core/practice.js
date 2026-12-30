// v0.15 연습 무리: 실험 판 1.2초에(갯마을은 처음 갯벌을 밟을 때) 피오 옆에 조는 나방이 나온다. 따라 할 모양(A 점선 원, B 통로 화살표)이 보이고, 해 보면 한꺼번에 터진다.
// v0.14 오너 테스트에서 새 동작을 한 번도 제대로 못 써 봤다(A 고리 1번, B 떼기 0번). 첫 3초 안에 반드시 한 번 성공하게 한다.
// 조는 나방(enemy.practice)은 움직이지 않고 닿아도 아프지 않다(enemies.js). 다 잡으면 practiceDone, 16초까지 못 잡으면 깨어난다.
// phase: 'show'(따라 할 모양) → B만 'ready'(불씨 준비, 느려짐, 손 떼기 안내) → 'fired'(떼서 타들어 가는 중) → 'done' | 'missed'
// 설계: docs/design/afterlight-v015-verb-first.md §2
import { EXPERIMENT, OVERDRIVE } from './config.js';
import { clamp } from './math.js';
import { emit, addOverdrive } from './run.js';
import { spawnEnemy } from './enemies.js';
import { atSea } from './sail.js';

export function updatePractice(state) {
  if (!state.experiment || state.experiment === 'builder') return; // 도담은 연습 대신 첫 포탑 안내(builder.js)
  const spec = EXPERIMENT.practice;
  if (!state.practice) {
    // v0.34 갯마을은 배를 탄 채 시작한다: 미끄러지는 배로는 작은 원을 그리기 어렵고 조는 게는 들이받히지도 않는다. 물이 빠져 처음 갯벌을 밟으면 낸다
    const afoot = !state.sail || (!atSea(state) && state.tide.phase === 'low');
    if (state.phase === 'playing' && state.t >= spec.at && afoot) startPractice(state);
    return;
  }
  const practice = state.practice;
  if (practice.phase === 'done' || practice.phase === 'missed') return;
  const alive = state.enemies.filter(enemy => enemy.practice && !enemy.dead);
  practice.left = alive.length;
  if (!alive.length) {
    endSlow(state);
    practice.phase = 'done';
    practice.endedAt = state.t;
    clearPracticeTip(state, practice);
    emit(state, 'practiceDone', { kind: practice.kind, x: practice.x, y: practice.y, kills: practice.count });
    addOverdrive(state, OVERDRIVE.practice, 'practice'); // 첫 맛보기: 연습 성공 = 탄막 폭주
    return;
  }
  if (state.sail ? state.t >= practice.startedAt + spec.timeout || state.tide.phase === 'warn' : state.t >= spec.timeout) {
    // 못 잡은 나방은 깨어나 평소처럼 움직인다.
    for (const moth of alive) moth.practice = false;
    endSlow(state);
    practice.phase = 'missed';
    practice.endedAt = state.t;
    clearPracticeTip(state, practice);
    emit(state, 'practiceMissed', { kind: practice.kind, x: practice.x, y: practice.y, left: alive.length });
    return;
  }
  if (practice.kind !== 'graze') return;
  // B: 연습 중 불씨가 준비되면 잠깐 느려지고 "손을 떼세요!". 떼었거나(불씨가 비면) 2초가 지나면 원래 빠르기로.
  const heat = state.heat;
  // 통로를 다 지났거나(가운데에서 축 방향 +50) 연습 나방을 모두 스쳤을 때만 안내한다(통로 한가운데서 떼라고 하지 않게).
  const ux = practice.bx - practice.ax;
  const uy = practice.by - practice.ay;
  const ul = Math.hypot(ux, uy) || 1;
  const along = ((state.player.x - practice.x) * ux + (state.player.y - practice.y) * uy) / ul;
  const grazed = alive.filter(moth => moth.grazeAt !== undefined).length + (practice.count - alive.length);
  const through = along >= 50 || grazed >= practice.count;
  if (practice.phase === 'show' && heat && heat.ready && through && state.phase === 'playing') {
    practice.phase = 'ready';
    practice.slowUntil = state.t + spec.slowMax;
    if (state.timeScale === 1) state.timeScale = spec.slowScale;
    emit(state, 'practiceReady', { kind: practice.kind, x: state.player.x, y: state.player.y });
  } else if (practice.phase === 'ready' || practice.phase === 'fired') {
    if (state.t >= practice.slowUntil) endSlow(state);
    if (!heat || !heat.ready) {
      endSlow(state);
      // 떼고 나서 심지 파도가 아직 타들어 가는 중이면 'fired'(안내를 다시 띄우지 않는다). 다 탔는데 나방이 남았으면 다시 'show'.
      const burning = heat && (heat.waves.length > 0 || heat.releases.size > 0);
      practice.phase = burning ? 'fired' : 'show';
    }
  }
}

// 연습이 끝나면 위쪽 연습 안내 글을 바로 내린다(남아 있으면 "아직 연습 중"처럼 보였다).
function clearPracticeTip(state, practice) {
  if (state.tip && state.tip.text === practice.tipText) state.tip = null;
}

function endSlow(state) {
  if (state.timeScale === EXPERIMENT.practice.slowScale) state.timeScale = 1;
}

function startPractice(state) {
  const spec = EXPERIMENT.practice;
  const { player, lighthouse, world } = state;
  // 등대 방향과 수직인 옆쪽(맵 안쪽 여유가 큰 쪽)에 둔다.
  let ux = player.x - lighthouse.x;
  let uy = player.y - lighthouse.y;
  const ul = Math.hypot(ux, uy) || 1;
  ux /= ul;
  uy /= ul;
  let side = player.x <= world.width / 2 ? 1 : -1;
  if (Math.abs(player.x - world.width / 2) < 40) side = state.rng.chance(0.5) ? 1 : -1;
  const px = -uy * side;
  const py = ux * side;
  const x = clamp(player.x + px * spec.distance, 110, world.width - 110);
  const y = clamp(player.y + py * spec.distance, 150, world.height - 110);
  const ids = [];
  const add = (mx, my) => {
    const moth = spawnEnemy(state, 'moth', mx, my, { practice: true });
    if (moth) ids.push(moth.id);
  };
  // 다올(weaver)은 빛실 연습(점선 원)을 같이 쓴다: kind는 'thread'(아트·UI가 연습 모양을 kind로 고른다)
  const ringKind = state.experiment === 'thread' || state.experiment === 'weaver';
  const practice = { kind: ringKind ? 'thread' : state.experiment, phase: 'show', x: Math.round(x), y: Math.round(y), r: 0, ax: 0, ay: 0, bx: 0, by: 0, ids, left: 0, count: 0, startedAt: state.t, slowUntil: -1, endedAt: -1 };
  if (ringKind) {
    const ring = spec.ring;
    add(x, y);
    for (let i = 0; i < ring.count - 1; i++) {
      const a = (i / (ring.count - 1)) * Math.PI * 2;
      add(x + Math.cos(a) * ring.r, y + Math.sin(a) * ring.r);
    }
    practice.r = ring.guideR;
    // 할 일("빙 둘러!")은 연습 원 옆 캔버스 글자가 맡고, 힌트 줄은 결과만 말한다(새 문장·점검표 A08)
    practice.tipText = state.experiment === 'weaver' ? '실로 원을 그리면 안쪽이 불탑니다' : '원을 그리면 안쪽이 터집니다';
    state.tip = { text: practice.tipText, until: state.t + 5, speaker: null, tone: 'info' };
  } else {
    // 통로 축은 피오에서 통로 가운데로. 두 줄은 축 양옆 28.
    const corridor = spec.corridor;
    const dx = x - player.x;
    const dy = y - player.y;
    const dl = Math.hypot(dx, dy) || 1;
    const ax = dx / dl;
    const ay = dy / dl;
    const nx = -ay;
    const ny = ax;
    for (let row = -1; row <= 1; row += 2) {
      for (let i = 0; i < corridor.perRow; i++) {
        const s = (i - (corridor.perRow - 1) / 2) * corridor.spacing;
        add(x + ax * s + nx * row * (corridor.gap / 2), y + ay * s + ny * row * (corridor.gap / 2));
      }
    }
    const half = ((corridor.perRow - 1) / 2) * corridor.spacing + 35;
    practice.ax = Math.round(x - ax * half);
    practice.ay = Math.round(y - ay * half);
    practice.bx = Math.round(x + ax * (half + 30));
    practice.by = Math.round(y + ay * (half + 30));
    practice.tipText = '나방 사이로 지나가세요';
    state.tip = { text: practice.tipText, until: state.t + 5, speaker: null, tone: 'info' };
  }
  practice.count = ids.length;
  practice.left = ids.length;
  state.practice = practice;
  emit(state, 'practiceStart', { kind: practice.kind, x: practice.x, y: practice.y, r: practice.r, ax: practice.ax, ay: practice.ay, bx: practice.bx, by: practice.by, count: ids.length });
}
