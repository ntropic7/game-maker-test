// v0.19 새 무기·진화·단계 연출(아트2). 렌더러가 레이어 순서대로 부른다(rosterFx·threadFx와 같은 방식). 설계: afterlight-v019-stage1.md §3·§9.1
// - 피오 별똥별(state.meteors): 땅 그림자 예고 → 하늘에서 비스듬히 떨어지는 별 → 충돌 고리·불티·그을음. 단계마다 별이 크고 꼬리가 길다.
//   유성우(진화)는 보랏빛 푸른 가는 별비. 사건 meteorWarn·meteorFall(상태가 없어도 사건만으로 그린다).
// - 도담 허수아비(builds.scarecrows): 등불을 든 과수원 허수아비(깊이 정렬 type 15), 끌어모으는 고리 맥박, 체력 눈금, 터지기 전 불붙음,
//   불타며 터짐(scarecrowBurst). 도깨비 허수아비(진화)는 뿔·푸른 도깨비불 등불·푸른 고리, 터진 자리의 불 고리(builds.fires kind 'ring').
//   2단계부터 왼팔에도 등불, 적이 붙으면(touching) 떨고, 고쳐 세우면(repairedAt) 통통 튀며 반짝인다.
// - 「멈추면 뚝딱」: 발밑 망치 고리(builds.charge.k), 머리 위 준비 아이콘(builds.ready), 뚝딱 글자(buildPlaced), 고쳐 세움 반짝임(buildRepair),
//   첫 설치물 빛(glowUntil). (망치를 치켜들고 내려치는 도담 몸짓은 rosterFx.drawHero)
// - 진화 12종 변신: state.cards.evolved가 켜지는 순간(사건은 golden.js가 받으므로 상태를 지켜본다) 무기 색·모양으로 빛이 모였다 터진다.
// - 진화: 도깨비 반딧불 폭발(fireflyBurst), 불바다 불 웅덩이(state.thread.pools), 눈보라 얼음 조각(탄 from 'iceShard' + iceShards),
//   천둥 장판 벼락(thunder), 줄불 지뢰 심지(지뢰끼리 이어진 불씨 줄).
// 성능: 연출은 고정 크기 풀(슬롯 재사용), 그림은 처음 한 번 구운 캔버스 + glowSprite. 색은 고정 문자열 + globalAlpha(프레임마다 문자열·객체를 만들지 않는다).
//   바쁠 때(busy) 입자 수를 줄인다. 상태 필드가 없으면(코어가 아직 안 채웠으면) 조용히 건너뛴다.
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { glowSprite } from './particles.js';
import { addTrauma, addFlash, isOnScreen } from './camera.js';
import { starSprite } from './golden.js';
import { pfTextSprite } from './practiceFx.js';
import { rxFlameSprite, rxSnowSprite, rxBolt, RX_HERO_SCALE } from './rosterFx.js';

const AX_INK = '#140f1f';
const AX_WEAPONS = ['split', 'firefly', 'orbit', 'meteor', 'silk', 'blaze', 'iceField', 'zapField', 'turret', 'mine', 'totem', 'scarecrow'];
const AX_DAOL = 4; // AX_WEAPONS 앞 넷은 피오, 다음 넷은 다올(장판), 끝 넷은 도담(설치)
const AX_DASH = [7, 7]; // 점선(프레임마다 배열을 새로 만들지 않게)
const AX_DASH_FINE = [3, 6];
const AX_DASH_FUSE = [4, 5];
const AX_NO_DASH = [];
// 진화 변신 색: a = 고리·불티, b = 심·섬광, star = 별 조각 빛깔
const AX_EVO_LOOK = {
  split: { a: '#ffd45a', b: '#fff4c8', star: 'gold' },
  firefly: { a: '#5ff0ff', b: '#e8ffff', star: 'silver' },
  orbit: { a: '#ff9a3a', b: '#ffe08a', star: 'warm' },
  meteor: { a: '#b9a8ff', b: '#e8f0ff', star: 'silver' },
  silk: { a: '#d8b0ff', b: '#fff0b0', star: 'gold' },
  blaze: { a: '#ff5a2a', b: '#ffc46a', star: 'warm' },
  iceField: { a: '#9fdcff', b: '#f4fcff', star: 'silver' },
  zapField: { a: '#ffe27a', b: '#cfe6ff', star: 'gold' },
  turret: { a: '#ff6a2a', b: '#ffe08a', star: 'warm' },
  mine: { a: '#ff8a3d', b: '#fff0c0', star: 'warm' },
  totem: { a: '#ffb45a', b: '#fff0c0', star: 'warm' },
  scarecrow: { a: '#6fb8ff', b: '#e0f4ff', star: 'silver' },
};
const AX_EVO_DUR = 1.15; // 변신 연출 길이
const AX_EVO_BANG = 0.32; // 모였던 빛이 터지는 시각
// 허수아비(설계 §3.3): 끌어모으는 반지름(단계별·진화), 그림 배율. v0.21 5단계(코어 BUILDER.scarecrow.taunt와 같은 값)
const AX_SCARE_TAUNT = [150, 180, 210, 230, 250];
const AX_SCARE_EVO_TAUNT = 260;
const AX_SCARE_SCALE = [1, 1.1, 1.2, 1.26, 1.32];
const AX_SCARE_W = 36;
const AX_SCARE_H = 60;
const AX_SCARE_FOOT = 55;
const AX_LANTERN_X = 12.4; // 허수아비 등불(오른팔 끝) 자리, 발밑 기준(그림 단위)
const AX_LANTERN_Y = -18.8;
const AX_METEOR_WARN = 0.5; // 별똥별 그림자 예고(설계 0.5초)
const AX_BUILD_KINDS = ['turret', 'totem', 'scarecrow', 'mine'];
const AX_KIND_RIM = { turret: '#ffb45a', totem: '#ff7a30', scarecrow: '#ffd27a', mine: '#ff9a3a', hammer: '#e8dcc8' };

function axLevel(state, id) {
  const owned = state.cards && state.cards.owned;
  return (owned && owned[id]) || 0;
}
function axEvolved(state, id) {
  const evolved = state.cards && state.cards.evolved;
  return Boolean(evolved && evolved[id]);
}
// 준비 목록 항목: 'turret' 같은 문자열 또는 { kind } (코어 모양이 바뀌어도 읽힌다)
function axKindOf(entry) {
  return typeof entry === 'string' ? entry : (entry && entry.kind) || 'hammer';
}
// 두 수로 만드는 0~1 고정 난수(매 프레임 할당 없이 자리·위상을 정한다)
function axHash(a, b) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
// 등장 배율: 0 → 1.2 → 1
function axPop(age, dur) {
  if (age >= dur) return 1;
  if (age <= 0) return 0.01;
  const k = age / dur;
  return k < 0.6 ? easeOutCubic(k / 0.6) * 1.2 : 1.2 - 0.2 * ((k - 0.6) / 0.4);
}

// 사건 연출 풀(슬롯 재사용). 빈 슬롯이 없으면 가장 많이 진행된 것을 덮는다.
function axPool(n) {
  const list = [];
  for (let i = 0; i < n; i++) list.push({ on: false, t: 0, dur: 1, x: 0, y: 0, r: 0, vx: 0, vy: 0, a: 0, seed: 0, level: 1, evolved: false, main: false, fired: false, kind: '' });
  return list;
}
function axTake(pool) {
  let pick = pool[0];
  for (const item of pool) {
    if (!item.on) return item;
    if (item.t / item.dur > pick.t / pick.dur) pick = item;
  }
  return pick;
}
function axAge(pool, dt) {
  let any = false;
  for (const item of pool) {
    if (!item.on) continue;
    item.t += dt;
    if (item.t >= item.dur) item.on = false;
    else any = true;
  }
  return any;
}
function axAny(pool) {
  for (const item of pool) if (item.on) return true;
  return false;
}

// ── 한 번 굽는 그림(월드 단위로 그리고 px배 해상도로 굽는다) ──
function axCanvas(w, h, px) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * px);
  canvas.height = Math.ceil(h * px);
  const g = canvas.getContext('2d');
  g.scale(px, px);
  return { canvas, g };
}
// 채우고 잉크 외곽선(인물·설치물과 같은 화풍)
function axInk(g, fill, path, line = 1.1) {
  g.beginPath();
  path();
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = line;
  g.strokeStyle = AX_INK;
  g.lineJoin = 'round';
  g.stroke();
}
function axOval(g, x, y, rx, ry, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.fill();
}

// 허수아비: 땅에 박은 말뚝·팔 막대, 지푸라기를 채운 체크무늬 셔츠(기운 헝겊), 웃는 자루 머리, 밀짚모자, 오른팔 끝에 매단 작은 등불.
// evil(도깨비 허수아비) = 쪽빛 셔츠, 뿔 두 개, 푸른 도깨비불 등불, 빛나는 실눈과 송곳니 웃음. white = 맞을 때 덮는 흰 실루엣(그림자 없음).
// lamps 2(2단계부터) = 왼팔 끝에도 등불을 하나 더 단다(단계가 오른 것이 한눈에 보이게).
const axScareCache = [null, null, null, null, null, null, null, null];
function axScarecrowSprite(evil, white, lamps = 1) {
  const key = (evil ? 1 : 0) + (white ? 2 : 0) + (lamps > 1 ? 4 : 0);
  if (axScareCache[key]) return axScareCache[key];
  const { canvas, g } = axCanvas(AX_SCARE_W, AX_SCARE_H, 4);
  g.translate(AX_SCARE_W / 2, AX_SCARE_FOOT);
  g.lineCap = 'round';
  const wood = '#7a5230';
  const shirt = evil ? '#3d3876' : '#cf4f36';
  const shirtDark = evil ? '#262250' : '#97321f';
  const patch = evil ? '#7464c4' : '#e8b45a';
  const straw = '#efd682';
  const strawDark = '#b8924a';
  const burlap = evil ? '#cbb39c' : '#e8cc92';
  const hat = '#e4c47c';
  const band = evil ? '#4a2c8a' : '#c8382e';
  if (!white) axOval(g, 0, 0, 10.5, 3.4, 'rgba(3,6,12,0.45)');
  // 말뚝
  axInk(g, wood, () => g.roundRect(-1.7, -32, 3.4, 32.4, 1), 1);
  // 옷자락 밑으로 삐져나온 지푸라기
  g.beginPath();
  for (let i = -3; i <= 3; i++) {
    g.moveTo(i * 2.1, -15.4);
    g.lineTo(i * 2.7 + (i % 2) * 0.7, -10.4 + Math.abs(i) * 0.55);
  }
  g.strokeStyle = strawDark;
  g.lineWidth = 1.3;
  g.stroke();
  g.strokeStyle = straw;
  g.lineWidth = 0.7;
  g.stroke();
  // 팔 막대
  axInk(g, wood, () => g.roundRect(-14.4, -28.8, 28.8, 3, 1), 0.9);
  // 소매 끝 지푸라기 손
  for (const side of [-1, 1]) {
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = -0.75 + i * 0.5;
      g.moveTo(side * 12, -26.6);
      g.lineTo(side * (12 + Math.cos(a) * 4.2), -26.6 + Math.sin(a) * 3.8);
    }
    g.strokeStyle = strawDark;
    g.lineWidth = 1.4;
    g.stroke();
    g.strokeStyle = straw;
    g.lineWidth = 0.8;
    g.stroke();
  }
  // 소매
  axInk(g, shirt, () => { g.moveTo(-4.8, -29.8); g.lineTo(-12.4, -29.2); g.lineTo(-12.4, -24); g.lineTo(-4.8, -22.8); g.closePath(); }, 1);
  axInk(g, shirt, () => { g.moveTo(4.8, -29.8); g.lineTo(12.4, -29.2); g.lineTo(12.4, -24); g.lineTo(4.8, -22.8); g.closePath(); }, 1);
  // 몸통(아래로 퍼지는 셔츠)
  axInk(g, shirt, () => { g.moveTo(-6, -30.4); g.lineTo(6, -30.4); g.lineTo(8.6, -14.6); g.quadraticCurveTo(0, -12.8, -8.6, -14.6); g.closePath(); }, 1.1);
  g.strokeStyle = shirtDark;
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(-7, -24.4); g.lineTo(7, -24.4);
  g.moveTo(-7.8, -19.2); g.lineTo(7.8, -19.2);
  g.moveTo(-2.4, -30); g.lineTo(-3.2, -13.6);
  g.moveTo(2.4, -30); g.lineTo(3.2, -13.6);
  g.moveTo(-10, -26.4); g.lineTo(-10, -24.4);
  g.moveTo(10, -26.4); g.lineTo(10, -24.4);
  g.stroke();
  // 기운 헝겊 + 바늘땀
  axInk(g, patch, () => g.roundRect(1.6, -23, 4.4, 4.2, 0.6), 0.7);
  g.strokeStyle = 'rgba(40,20,10,0.7)';
  g.lineWidth = 0.45;
  g.beginPath();
  for (let i = 0; i < 3; i++) {
    g.moveTo(2.2 + i * 1.5, -23.5); g.lineTo(2.6 + i * 1.5, -22.4);
    g.moveTo(2.2 + i * 1.5, -18.3); g.lineTo(2.6 + i * 1.5, -19.4);
  }
  g.stroke();
  axOval(g, -0.4, -27.6, 0.75, 0.75, '#2a1a14');
  axOval(g, -0.6, -21.4, 0.75, 0.75, '#2a1a14');
  // 목 끈
  axInk(g, strawDark, () => g.roundRect(-3.4, -32, 6.8, 2.2, 0.8), 0.8);
  // 자루 머리 + 그늘 + 꿰맨 자국
  axInk(g, burlap, () => g.arc(0, -38, 7.4, 0, TAU), 1.1);
  g.fillStyle = 'rgba(120,80,40,0.22)';
  g.beginPath();
  g.ellipse(2.6, -37, 4.4, 6, 0, -1.3, 1.7);
  g.fill();
  g.strokeStyle = 'rgba(110,74,40,0.55)';
  g.lineWidth = 0.5;
  g.beginPath();
  g.moveTo(-6.4, -41); g.lineTo(-5, -40.2);
  g.moveTo(-6.9, -38.4); g.lineTo(-5.4, -38);
  g.stroke();
  if (!evil) {
    // 동그란 눈 + 반짝이, 볼, 꿰맨 웃음
    axOval(g, -2.6, -38.6, 1.2, 1.45, '#2a1a24');
    axOval(g, 2.6, -38.6, 1.2, 1.45, '#2a1a24');
    axOval(g, -2.2, -39.2, 0.45, 0.5, '#ffffff');
    axOval(g, 3, -39.2, 0.45, 0.5, '#ffffff');
    axOval(g, -4.6, -35.8, 1.4, 0.8, 'rgba(242,120,110,0.7)');
    axOval(g, 4.6, -35.8, 1.4, 0.8, 'rgba(242,120,110,0.7)');
    g.strokeStyle = '#5a3422';
    g.lineWidth = 0.8;
    g.beginPath();
    g.arc(0, -36.8, 2.7, 0.2 * Math.PI, 0.8 * Math.PI);
    g.stroke();
    g.lineWidth = 0.5;
    g.beginPath();
    for (const a of [0.32, 0.5, 0.68]) {
      const x = Math.cos(a * Math.PI) * 2.7;
      const y = -36.8 + Math.sin(a * Math.PI) * 2.7;
      g.moveTo(x, y - 0.8); g.lineTo(x, y + 0.8);
    }
    g.stroke();
  } else {
    // 도깨비: 치켜 올라간 빛나는 실눈, 송곳니 웃음
    g.fillStyle = '#1a1030';
    for (const side of [-1, 1]) {
      g.beginPath();
      g.ellipse(side * 2.7, -38.8, 1.9, 1, side * 0.42, 0, TAU);
      g.fill();
    }
    g.fillStyle = '#8ff6ff';
    for (const side of [-1, 1]) {
      g.beginPath();
      g.ellipse(side * 2.7, -38.8, 1.1, 0.5, side * 0.42, 0, TAU);
      g.fill();
    }
    axInk(g, '#2a1430', () => { g.moveTo(-3.6, -36.4); g.quadraticCurveTo(0, -32.6, 3.6, -36.4); g.quadraticCurveTo(0, -35.2, -3.6, -36.4); }, 0.6);
    g.fillStyle = '#fff6e8';
    g.beginPath();
    g.moveTo(-2, -35.9); g.lineTo(-1.3, -34.4); g.lineTo(-0.7, -35.7);
    g.moveTo(0.8, -35.7); g.lineTo(1.4, -34.4); g.lineTo(2.1, -35.9);
    g.fill();
  }
  // 밀짚모자(챙 + 둥근 꼭대기 + 띠), 도깨비는 뿔이 모자를 뚫고 나온다
  if (evil) {
    // 도깨비 뿔: 모자 양옆에서 솟은 짧고 굵은 원뿔(끝이 붉다)
    for (const side of [-1, 1]) {
      axInk(g, '#f2e6cc', () => {
        g.moveTo(side * 3, -47.2);
        g.quadraticCurveTo(side * 5.4, -51.4, side * 7.6, -54.4);
        g.quadraticCurveTo(side * 8.4, -50.4, side * 7.4, -46.4);
        g.closePath();
      }, 1);
      g.fillStyle = '#e0584a';
      g.beginPath();
      g.moveTo(side * 6.6, -52.6);
      g.lineTo(side * 7.6, -54.4);
      g.lineTo(side * 8.1, -52);
      g.closePath();
      g.fill();
    }
  }
  axInk(g, hat, () => g.ellipse(0, -43.6, 11.8, 3, 0, 0, TAU), 1);
  axInk(g, hat, () => { g.moveTo(-5.9, -44); g.quadraticCurveTo(-5.6, -50.6, 0, -51); g.quadraticCurveTo(5.6, -50.6, 5.9, -44); g.closePath(); }, 1);
  g.fillStyle = band;
  g.fillRect(-5.8, -46.6, 11.6, 1.9);
  g.strokeStyle = strawDark;
  g.lineWidth = 0.5;
  g.beginPath();
  for (let i = -4; i <= 4; i++) {
    g.moveTo(i * 2.4, -42); g.lineTo(i * 2.6, -41);
  }
  g.stroke();
  // 등불(오른팔 끝에 매달림, 2단계부터 왼팔에도). 불빛 번짐은 조명 위에서 따로 그린다.
  for (let i = 0; i < lamps; i++) {
    const lx = i ? -AX_LANTERN_X : AX_LANTERN_X;
    g.strokeStyle = '#4a3020';
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(lx, -25.6); g.lineTo(lx, -22.6);
    g.stroke();
    axInk(g, '#3a3040', () => g.roundRect(lx - 2.1, -23, 4.2, 1.5, 0.5), 0.7);
    axInk(g, evil ? '#86e4ff' : '#ffcf6a', () => g.roundRect(lx - 2.3, -21.7, 4.6, 5.6, 1.3), 0.8);
    axOval(g, lx, AX_LANTERN_Y, 1.3, 1.9, evil ? '#eaffff' : '#fffbe8');
    axInk(g, '#3a3040', () => g.roundRect(lx - 1.9, -16.4, 3.8, 1.3, 0.5), 0.6);
  }
  if (white) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#fff8ec';
    g.fillRect(0, 0, canvas.width, canvas.height);
  }
  axScareCache[key] = canvas;
  return canvas;
}

// 준비 아이콘(22×22): 어두운 둥근 받침 + 종류 색 테 + 설치물 모양. 도담 머리 위에 작게 띄운다(HUD 대신).
const axIconCache = new Map();
function axIconSprite(kind) {
  let canvas = axIconCache.get(kind);
  if (canvas) return canvas;
  const made = axCanvas(22, 22, 4);
  canvas = made.canvas;
  const g = made.g;
  g.lineCap = 'round';
  g.fillStyle = 'rgba(22,15,12,0.88)';
  g.beginPath();
  g.roundRect(1.6, 1.6, 18.8, 18.8, 5.4);
  g.fill();
  g.strokeStyle = AX_KIND_RIM[kind] || AX_KIND_RIM.hammer;
  g.lineWidth = 1.5;
  g.stroke();
  if (kind === 'turret') {
    axInk(g, '#8a5a32', () => g.roundRect(6.2, 11.6, 9.6, 6.4, 1.6), 0.9);
    g.fillStyle = '#4a4656';
    g.fillRect(6.2, 13.6, 9.6, 1.2);
    g.save();
    g.translate(11, 11.4);
    g.rotate(-0.55);
    axInk(g, '#3a3846', () => g.roundRect(-0.6, -2.1, 8.4, 4.2, 1.1), 0.9);
    g.fillStyle = '#c9884a';
    g.fillRect(6.4, -2.3, 1.6, 4.6);
    g.restore();
    axOval(g, 11, 11.4, 1.6, 1.6, '#e8b880');
  } else if (kind === 'totem') {
    axInk(g, '#8a5a34', () => g.roundRect(8.6, 8.4, 4.8, 9.8, 1.2), 0.9);
    axOval(g, 10, 11.6, 0.8, 0.6, '#ffb45a');
    axOval(g, 12, 11.6, 0.8, 0.6, '#ffb45a');
    axInk(g, '#4a4656', () => { g.moveTo(7.2, 8.4); g.lineTo(14.8, 8.4); g.lineTo(13.4, 6.6); g.lineTo(8.6, 6.6); g.closePath(); }, 0.8);
    g.fillStyle = '#ff7a30';
    g.beginPath(); g.moveTo(11, 1.8); g.quadraticCurveTo(14.4, 5, 13, 7); g.lineTo(9, 7); g.quadraticCurveTo(7.6, 5, 11, 1.8); g.fill();
    g.fillStyle = '#ffe08a';
    g.beginPath(); g.moveTo(11, 3.8); g.quadraticCurveTo(12.6, 5.6, 12, 7); g.lineTo(10, 7); g.quadraticCurveTo(9.4, 5.6, 11, 3.8); g.fill();
  } else if (kind === 'scarecrow') {
    axInk(g, '#7a5230', () => g.roundRect(10.2, 12, 1.6, 7, 0.5), 0.7);
    axInk(g, '#7a5230', () => g.roundRect(4.6, 12.4, 12.8, 1.6, 0.5), 0.7);
    axInk(g, '#cf4f36', () => { g.moveTo(8.2, 12); g.lineTo(13.8, 12); g.lineTo(14.8, 17.4); g.lineTo(7.2, 17.4); g.closePath(); }, 0.8);
    axInk(g, '#e8cc92', () => g.arc(11, 9.4, 2.9, 0, TAU), 0.8);
    axOval(g, 10, 9.2, 0.45, 0.55, '#2a1a24');
    axOval(g, 12, 9.2, 0.45, 0.55, '#2a1a24');
    axInk(g, '#e4c47c', () => g.ellipse(11, 6.6, 5.6, 1.5, 0, 0, TAU), 0.8);
    axInk(g, '#e4c47c', () => { g.moveTo(8.4, 6.4); g.quadraticCurveTo(8.6, 3.2, 11, 3.1); g.quadraticCurveTo(13.4, 3.2, 13.6, 6.4); g.closePath(); }, 0.8);
    axOval(g, 17, 15, 1.2, 1.5, '#ffcf6a');
  } else if (kind === 'mine') {
    axInk(g, '#5e3c32', () => g.ellipse(11, 12.6, 4.4, 5.2, 0, 0, TAU), 0.9);
    g.fillStyle = '#5a5664';
    g.fillRect(6.7, 11.4, 8.6, 1.5);
    axInk(g, '#3a3846', () => g.roundRect(9.6, 6.2, 2.8, 2.2, 0.7), 0.7);
    axOval(g, 11, 5.2, 1.5, 1.5, '#ffb45a');
    axOval(g, 11, 5.2, 0.7, 0.7, '#fff0c0');
  } else {
    // 모르는 종류: 망치
    g.save();
    g.translate(11, 11);
    g.rotate(-0.6);
    axInk(g, '#8a5a32', () => g.roundRect(-0.9, -2, 1.8, 9.6, 0.6), 0.7);
    axInk(g, '#7a8088', () => g.roundRect(-4, -6, 8, 4.4, 0.9), 0.8);
    g.restore();
  }
  axIconCache.set(kind, canvas);
  return canvas;
}

// 별똥별 꼬리(가로 128×24): 오른쪽 끝(머리)이 가장 밝고 왼쪽(꼬리)으로 사라진다. 돌려서 그린다.
const axStreakCache = {};
function axStreakSprite(tint) {
  if (axStreakCache[tint]) return axStreakCache[tint];
  const w = 128;
  const h = 24;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  const halo = c.createLinearGradient(0, 0, 0, h);
  const rgb = tint === 'cool' ? '170,190,255' : '255,200,110';
  halo.addColorStop(0, `rgba(${rgb},0)`);
  halo.addColorStop(0.5, `rgba(${rgb},0.75)`);
  halo.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = halo;
  c.fillRect(0, 0, w, h);
  const core = c.createLinearGradient(0, h * 0.38, 0, h * 0.62);
  core.addColorStop(0, 'rgba(255,252,236,0)');
  core.addColorStop(0.5, 'rgba(255,255,250,1)');
  core.addColorStop(1, 'rgba(255,252,236,0)');
  c.fillStyle = core;
  c.fillRect(0, h * 0.38, w, h * 0.24);
  c.globalCompositeOperation = 'destination-in';
  const fade = c.createLinearGradient(0, 0, w, 0);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(0.7, 'rgba(0,0,0,0.7)');
  fade.addColorStop(1, 'rgba(0,0,0,1)');
  c.fillStyle = fade;
  c.fillRect(0, 0, w, h);
  axStreakCache[tint] = canvas;
  return canvas;
}

// 얼음 조각(16×6): 길쭉한 마름모, 푸른 결 + 흰 테. 오른쪽이 날아가는 쪽.
let axShardCache = null;
function axShardSprite() {
  if (axShardCache) return axShardCache;
  const { canvas, g } = axCanvas(16, 6, 4);
  g.translate(8, 3);
  g.beginPath();
  g.moveTo(7.6, 0); g.lineTo(0.4, -2.6); g.lineTo(-7.4, 0); g.lineTo(0.4, 2.6);
  g.closePath();
  const fill = g.createLinearGradient(-7, -2, 7, 2);
  fill.addColorStop(0, 'rgba(120,190,255,0.85)');
  fill.addColorStop(1, 'rgba(236,250,255,0.95)');
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = '#f4fcff';
  g.lineWidth = 0.7;
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.beginPath();
  g.moveTo(-3, -0.6); g.lineTo(5, -0.3);
  g.stroke();
  axShardCache = canvas;
  return canvas;
}

export function createArsenalFx({ ctx, camera, particles, sprites }) {
  let clock = 0;
  let busy = 0;
  // 진화 지켜보기: 무기마다 켜졌는지(판 시작 뒤 첫 갱신에 채운다)
  const evoFlags = new Uint8Array(AX_WEAPONS.length);
  let evoReady = false;
  const impacts = axPool(14); // 별똥별 충돌
  const warns = axPool(12); // 별똥별 예고(state.meteors가 없을 때만 사건으로)
  const flourishes = axPool(10); // 진화 변신
  const scareBursts = axPool(6); // 허수아비 불타 터짐
  const scareGhosts = axPool(4); // 타며 주저앉는 허수아비
  const pools = axPool(18); // 불바다 불 웅덩이(상태 state.thread.pools가 없을 때만 사건으로)
  const bornAt = new WeakMap(); // 상태 물건(불 웅덩이·불 고리) → 처음 본 렌더 시각(켜지는 연출)
  const thunders = axPool(8); // 천둥 벼락
  const pops = axPool(6); // 뚝딱 글자
  const sparkles = axPool(6); // 고쳐 세움 반짝임
  const scareSeen = new Map(); // 허수아비 id → { born, hp, hitAt }(세워지는 톡 효과·맞는 떨림)
  const readySince = new Map(); // 준비 아이콘 종류 → 나타난 시각(톡 튀어나옴)
  let lastScareFx = -9; // 같은 허수아비 등장 사건이 두 번 오면 한 번만
  let lastScareX = 0;
  let lastScareY = 0;
  let lastCharge = -9;
  let lastPopAt = -9;
  // 처치를 여럿 내는 새 무기·진화(렌더러가 한 프레임 처치 연출 수를 제한한다). 코어 WEAPON_KILL_CAUSES와 같은 이름.
  const killCauses = new Set(['meteor', 'halo', 'fireflyBurst', 'starWrap', 'emberPool', 'iceShard', 'thunder', 'phoenix', 'scarecrow']);

  function reset() {
    for (const pool of [impacts, warns, flourishes, scareBursts, scareGhosts, pools, thunders, pops, sparkles]) for (const item of pool) item.on = false;
    scareSeen.clear();
    readySince.clear();
    evoReady = false;
    lastScareFx = -9;
    lastCharge = -9;
    lastPopAt = -9;
  }

  // 판 시작 미리 굽기: 캐릭터에 맞는 그림만
  function prewarm(state) {
    if (state.experiment === 'builder') {
      sprites.prewarm(() => {
        axScarecrowSprite(false, false, 1);
        axScarecrowSprite(false, true, 1);
        axScarecrowSprite(false, false, 2);
        axScarecrowSprite(false, true, 2);
        for (const kind of AX_BUILD_KINDS) axIconSprite(kind);
        pfTextSprite('뚝딱!', '#ffe6a8');
        for (const color of ['#ffd27a', '#ffb45a', '#6fb8ff', '#ff7a30']) glowSprite(color);
      });
    } else if (state.experiment === 'weaver') {
      sprites.prewarm(() => {
        axShardSprite();
        for (const color of ['#ff6a2a', '#d8b0ff', '#e8e0ff']) glowSprite(color);
        glowSprite('#ff6a2a', 128);
      });
    } else {
      sprites.prewarm(() => {
        axStreakSprite('warm');
        axStreakSprite('cool');
        for (const color of ['#ffe08a', '#fff4c8', '#bfd4ff', '#7ff8ff']) glowSprite(color);
        glowSprite('#ffe08a', 128);
      });
    }
  }

  // ── 사건 → 연출 ──
  function handle(event, state) {
    switch (event.type) {
      case 'meteorWarn':
        onMeteorWarn(event, state);
        return true;
      case 'meteorFall':
        onMeteorFall(event, state);
        return true;
      case 'fireflyBurst':
        onFireflyBurst(event);
        return true;
      case 'emberSpread':
        onEmberSpread(event, state);
        return true;
      case 'iceShards':
        onIceShards(event);
        return true;
      case 'thunder':
        onThunder(event);
        return true;
      case 'scarecrowPlaced':
        onScarePlaced(event, state);
        return true;
      case 'scarecrowBurst':
        onScareBurst(event, state);
        return true;
      case 'buildCharge':
        onBuildCharge(event, state);
        return true;
      case 'buildPlaced':
        // 먼지·망치 내려치기는 rosterFx가 먼저 그리고 넘겨준다. 여기서는 뚝딱 글자(지뢰는 걸으며 떨구는 것이라 뺀다).
        if (event.kind === 'scarecrow') onScarePlaced(event, state);
        if (event.kind !== 'mine') addPop(event.x, event.y, Boolean(event.first));
        if (event.first) {
          // 판의 첫 「멈추면 뚝딱」(연습 성공): 금빛 고리가 크게 퍼진다(설치물 빛은 glowUntil 동안 paintFirstGlow)
          particles.spawn({ kind: 'ring', x: event.x, y: event.y - 10, size: 12, endSize: 120, life: 0.6, color: '#ffe08a', width: 5 });
          particles.burst(event.x, event.y - 24, 18, { kind: 'spark', color: '#fff2c4', speed: 320, life: 0.5, size: 2.4 });
        }
        return true;
      case 'buildRepair':
        onBuildRepair(event);
        return true;
      default:
        return false;
    }
  }

  function onMeteorWarn(event, state) {
    if (Array.isArray(state.meteors)) return; // 상태가 있으면 상태로 그린다
    const w = axTake(warns);
    w.on = true;
    w.t = 0;
    w.dur = AX_METEOR_WARN;
    w.x = event.x;
    w.y = event.y;
    w.r = event.r || 44;
    w.evolved = Boolean(event.evolved) || axEvolved(state, 'meteor');
    w.level = axLevel(state, 'meteor') || 1;
    w.seed = Math.random() * 1000;
  }

  function onMeteorFall(event, state) {
    const p = particles;
    const evo = Boolean(event.evolved) || axEvolved(state, 'meteor');
    const level = axLevel(state, 'meteor') || 1;
    const r = event.r || (evo ? 36 : level >= 3 ? 54 : 44);
    const x = event.x;
    const y = event.y;
    const it = axTake(impacts);
    it.on = true;
    it.t = 0;
    it.dur = evo ? 0.36 : 0.5;
    it.x = x;
    it.y = y;
    it.r = r;
    it.evolved = evo;
    it.level = level;
    it.seed = Math.random() * TAU;
    const q = 1 - busy * 0.5;
    if (evo) {
      p.burst(x, y - 6, Math.round(7 * q), { kind: 'spark', color: '#dfe8ff', speed: 260, life: 0.28, size: 2 });
      p.spawn({ kind: 'glow', x, y: y - 6, size: r * 0.8, life: 0.14, color: '#bfd4ff' });
      if (Math.random() < 0.5 * q) p.spawn({ kind: 'image', image: starSprite('silver', Math.floor(Math.random() * 6)), x, y: y - 10, vx: (Math.random() - 0.5) * 120, vy: -90 - Math.random() * 60, size: 7, endSize: 1, life: 0.5, drag: 2, gravity: 160 });
    } else {
      p.burst(x, y - 6, Math.round((10 + level * 4) * q), { kind: 'spark', color: '#ffe08a', speed: 300 + level * 40, life: 0.4, size: 2.4 });
      p.burst(x, y - 4, Math.round((4 + level * 2) * q), { kind: 'shard', color: '#4a3a3a', speed: 200, life: 0.6, size: 2.6, gravity: 420, spin: 10, additive: false });
      p.spawn({ kind: 'glow', x, y: y - 8, size: r * 1.1, life: 0.2, color: '#fff4c8' });
      for (let i = 0; i < 2 + level; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
        p.spawn({ kind: 'image', image: starSprite('gold', i % 6), x, y: y - 8, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, size: 8 + level, endSize: 1, life: 0.55, drag: 2.2, gravity: 200 });
      }
      p.burst(x, y - 2, 3, { kind: 'smoke', color: 'rgba(60,46,50,0.45)', speed: 60, life: 0.7, size: 8, endSize: 18, additive: false, gravity: -30 });
      // 3단계 큰 별똥별이 여럿을 한꺼번에 쓰러뜨릴 때만 살짝 흔든다(자주 떨어지므로 아껴 쓴다)
      if (level >= 3 && (event.kills || 0) >= 2) addTrauma(camera, 0.08);
    }
    // 그을음 자국(땅 아래 층, 천천히 옅어진다)
    p.spawn({ kind: 'decal', x, y, size: r * 0.42, endSize: r * 0.5, life: evo ? 0.8 : 1.4, color: 'rgba(18,10,14,0.4)', additive: false });
  }

  function onFireflyBurst(event) {
    const p = particles;
    const q = busy > 0.5 ? 0.6 : 1;
    p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 6, endSize: (event.r || 36) * 1.1, life: 0.26, color: '#7ff8ff', width: 3.5 });
    p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 4, endSize: (event.r || 36) * 0.75, life: 0.22, color: '#e8ffff', width: 1.6, delay: 0.04 });
    p.spawn({ kind: 'glow', x: event.x, y: event.y, size: 26, life: 0.16, color: '#bff8ff' });
    p.burst(event.x, event.y, Math.round(8 * q), { kind: 'spark', color: '#c8fbff', speed: 220, life: 0.26, size: 2 });
    if (q === 1) p.burst(event.x, event.y, 3, { kind: 'glow', color: '#5ff0ff', speed: 70, life: 0.45, size: 4, gravity: -80 });
  }

  function onEmberSpread(event, state) {
    const list = Array.isArray(event.pools) ? event.pools : null;
    if (state.thread && Array.isArray(state.thread.pools)) {
      // 웅덩이는 상태(thread.pools)로 그린다. 여기서는 흩뿌리는 순간의 불티만.
      if (list) for (const src of list) particles.burst(src.x, src.y - 6, 5, { kind: 'spark', color: '#ffb45a', speed: 160, life: 0.35, size: 2, gravity: -60 });
      particles.spawn({ kind: 'glow', x: event.x, y: event.y - 6, size: 44, life: 0.25, color: '#ff8a3d' });
      return;
    }
    const n = list ? Math.min(6, list.length) : Math.max(1, Math.min(6, Number(event.pools) || 3));
    const seed = Math.random() * TAU;
    for (let i = 0; i < n; i++) {
      const src = list ? list[i] : null;
      const pl = axTake(pools);
      pl.on = true;
      pl.t = 0;
      pl.x = src ? src.x : event.x + Math.cos(seed + (i * TAU) / n) * 42;
      pl.y = src ? src.y : event.y + Math.sin(seed + (i * TAU) / n) * 34;
      pl.r = (src && src.r) || 26;
      pl.dur = src && src.until != null ? Math.max(0.4, src.until - state.t) : 3;
      pl.seed = Math.random() * 100;
      particles.burst(pl.x, pl.y - 6, 4, { kind: 'spark', color: '#ffb45a', speed: 150, life: 0.35, size: 2, gravity: -60 });
    }
    particles.spawn({ kind: 'glow', x: event.x, y: event.y - 6, size: 40, life: 0.25, color: '#ff8a3d' });
  }

  // 눈보라: 언 채 쓰러진 적이 깨지는 순간(날아가는 얼음 조각은 코어 탄 from 'iceShard'를 drawShots가 그린다)
  function onIceShards(event) {
    const p = particles;
    const snow = rxSnowSprite();
    p.spawn({ kind: 'ring', x: event.x, y: event.y - 14, size: 6, endSize: 44, life: 0.24, color: '#dff4ff', width: 3 });
    p.spawn({ kind: 'glow', x: event.x, y: event.y - 14, size: 26, life: 0.16, color: '#e8f8ff' });
    const m = busy > 0.5 ? 3 : 6;
    for (let i = 0; i < m; i++) {
      const a = Math.random() * TAU;
      p.spawn({ kind: 'image', image: snow, x: event.x, y: event.y - 14, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120 - 20, size: 4, endSize: 1, life: 0.5, drag: 2.4 });
    }
  }

  function onThunder(event) {
    const th = axTake(thunders);
    th.on = true;
    th.t = 0;
    th.dur = 0.42;
    th.x = event.x;
    th.y = event.y;
    th.r = event.r || 70;
    th.seed = Math.floor(Math.random() * 997);
    th.a = event.x + (Math.random() - 0.5) * 70; // 벼락이 시작하는 하늘 자리
    const p = particles;
    p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 10, endSize: th.r, life: 0.32, color: '#ffe27a', width: 5 });
    p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 6, endSize: th.r * 0.8, life: 0.28, color: '#c8b4ff', width: 2.5, delay: 0.04 });
    p.burst(event.x, event.y - 10, busy > 0.5 ? 8 : 16, { kind: 'spark', color: '#fff2c4', speed: 340, life: 0.3, size: 2.4 });
    p.spawn({ kind: 'glow', x: event.x, y: event.y - 12, size: 70, life: 0.18, color: '#fff0c0' });
    // 장판마다 자주 내리치므로 화면 번쩍임은 아주 옅게, 흔들림은 없다
    addFlash(camera, 0.05, '#efe6ff');
  }

  function scareTaunt(sc, state) {
    if (typeof sc.taunt === 'number' && sc.taunt > 1) return sc.taunt;
    if (axEvolved(state, 'scarecrow')) return AX_SCARE_EVO_TAUNT;
    return AX_SCARE_TAUNT[Math.min(5, Math.max(1, axLevel(state, 'scarecrow') || 1)) - 1];
  }

  function onScarePlaced(event, state) {
    if (clock - lastScareFx < 0.1 && Math.abs(event.x - lastScareX) < 4 && Math.abs(event.y - lastScareY) < 4) return;
    lastScareFx = clock;
    lastScareX = event.x;
    lastScareY = event.y;
    const evo = event.evolved != null ? Boolean(event.evolved) : axEvolved(state, 'scarecrow');
    const p = particles;
    const tint = evo ? '#6fb8ff' : '#ffb45a';
    p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 10, endSize: 90, life: 0.5, color: tint, width: 4 });
    p.burst(event.x, event.y - 20, 10, { kind: 'shard', color: '#efd682', speed: 150, life: 0.6, size: 2.4, gravity: 300, spin: 9, additive: false });
    p.spawn({ kind: 'glow', x: event.x + AX_LANTERN_X, y: event.y + AX_LANTERN_Y, size: 26, life: 0.3, color: evo ? '#bfe8ff' : '#fff0c0' });
  }

  function onScareBurst(event, state) {
    const evo = event.evolved != null ? Boolean(event.evolved) : axEvolved(state, 'scarecrow');
    const r = event.r || 60;
    const b = axTake(scareBursts);
    b.on = true;
    b.t = 0;
    b.dur = 0.55;
    b.x = event.x;
    b.y = event.y;
    b.r = r;
    b.evolved = evo;
    b.seed = Math.random() * TAU;
    if (!event.second) {
      // 타며 주저앉는 잔상(도깨비 허수아비의 두 번째 터짐은 빈자리라 잔상 없음). 불 고리는 상태 builds.fires(kind 'ring')로 그린다.
      const g = axTake(scareGhosts);
      g.on = true;
      g.t = 0;
      g.dur = 0.6;
      g.x = event.x;
      g.y = event.y;
      g.evolved = evo;
      g.level = axLevel(state, 'scarecrow') || 1;
    }
    const p = particles;
    const q = 1 - busy * 0.45;
    const fire = evo ? '#7fc8ff' : '#ff9a3c';
    p.burst(event.x, event.y - 22, Math.round(14 * q), { kind: 'shard', color: '#efd682', speed: 260, life: 0.8, size: 2.8, gravity: 380, spin: 10, additive: false });
    p.burst(event.x, event.y - 22, Math.round(18 * q), { kind: 'spark', color: fire, speed: 320, life: 0.45, size: 2.6 });
    p.burst(event.x, event.y - 18, Math.round(10 * q), { kind: 'glow', color: evo ? '#5fb0ff' : '#ff8a3d', speed: 110, life: 0.7, size: 6, gravity: -110 });
    p.burst(event.x, event.y - 10, 5, { kind: 'smoke', color: 'rgba(56,44,44,0.5)', speed: 70, life: 0.9, size: 10, endSize: 22, additive: false, gravity: -30 });
    p.spawn({ kind: 'glow', x: event.x, y: event.y - 18, size: r * 1.2, life: 0.22, color: evo ? '#d8f0ff' : '#fff0c0' });
    addTrauma(camera, Math.min(0.26, 0.12 + (event.kills || 0) * 0.015));
  }

  function onBuildCharge(event, state) {
    if (clock - lastCharge < 0.25) return;
    lastCharge = clock;
    const pl = state.player;
    particles.spawn({ kind: 'ring', x: pl.x, y: pl.y, size: 30, endSize: 14, life: 0.22, color: '#ffe2a8', width: 2.5 });
  }

  function addPop(x, y, big = false) {
    if (clock - lastPopAt < 0.2 && !big) return;
    lastPopAt = clock;
    const pp = axTake(pops);
    pp.on = true;
    pp.t = 0;
    pp.dur = big ? 1.1 : 0.75;
    pp.x = x;
    pp.y = y - 46;
    pp.level = big ? 2 : 1;
    pp.seed = (Math.random() - 0.5) * 0.3;
  }

  function onBuildRepair(event) {
    const s = axTake(sparkles);
    s.on = true;
    s.t = 0;
    s.dur = 0.7;
    s.x = event.x;
    s.y = event.y;
    s.seed = Math.random() * TAU;
    const p = particles;
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.42;
      p.spawn({ kind: 'image', image: starSprite('gold', i % 6), x: event.x + (i - 2) * 6, y: event.y - 22, vx: Math.cos(a) * 50, vy: -70 - i * 8, size: 6 + (i % 2) * 2, endSize: 1, life: 0.7, drag: 1.4, delay: i * 0.04 });
    }
    p.burst(event.x, event.y - 18, 6, { kind: 'spark', color: '#ffe8a8', speed: 160, life: 0.3, size: 2 });
    addPop(event.x, event.y);
  }

  // 처치 강조(렌더러가 한꺼번에 쓰러지는 무기 처치에만 부른다): 원인마다 작은 표시 하나
  function onKill(event) {
    const p = particles;
    const x = event.x;
    const y = event.y - 14;
    switch (event.cause) {
      case 'meteor':
        p.spawn({ kind: 'image', image: starSprite('gold', Math.floor(Math.random() * 6)), x, y, vy: -50, size: 7, endSize: 1, life: 0.4, drag: 2 });
        return true;
      case 'thunder':
        p.burst(x, y, 4, { kind: 'spark', color: '#fff2b0', speed: 240, life: 0.22, size: 2 });
        return true;
      case 'iceShard':
        p.burst(x, y, 4, { kind: 'shard', color: '#cfeeff', speed: 160, life: 0.45, size: 2.4, gravity: 300, spin: 9, additive: false });
        return true;
      case 'phoenix':
      case 'halo':
      case 'emberPool':
        p.burst(x, y, 3, { kind: 'glow', color: '#ff9a3a', speed: 60, life: 0.45, size: 4, gravity: -90 });
        return true;
      case 'starWrap':
        p.spawn({ kind: 'image', image: starSprite('gold', Math.floor(Math.random() * 6)), x, y, vy: -40, size: 6, endSize: 1, life: 0.4, drag: 2 });
        return true;
      case 'fireflyBurst':
        p.spawn({ kind: 'glow', x, y, size: 14, life: 0.2, color: '#7ff8ff' });
        return true;
      case 'scarecrow':
        p.burst(x, y, 3, { kind: 'shard', color: '#efd682', speed: 140, life: 0.5, size: 2.2, gravity: 300, spin: 9, additive: false });
        return true;
      default:
        return false;
    }
  }

  // ── 진화 변신: 상태를 지켜보다 켜지는 순간 무기 자리마다 빛이 모였다 터진다 ──
  function watchEvolutions(state) {
    const evo = state.cards && state.cards.evolved;
    if (!evo) return;
    if (!evoReady) {
      for (let i = 0; i < AX_WEAPONS.length; i++) evoFlags[i] = evo[AX_WEAPONS[i]] ? 1 : 0;
      evoReady = true;
      return;
    }
    for (let i = 0; i < AX_WEAPONS.length; i++) {
      const on = evo[AX_WEAPONS[i]] ? 1 : 0;
      if (on && !evoFlags[i]) startFlourish(i, state);
      evoFlags[i] = on;
    }
  }

  function addFlourish(id, x, y, main) {
    const f = axTake(flourishes);
    f.on = true;
    f.t = 0;
    f.dur = AX_EVO_DUR;
    f.kind = id;
    f.x = x;
    f.y = y;
    f.main = main;
    f.fired = false;
    f.seed = Math.random() * TAU;
  }

  function startFlourish(index, state) {
    const id = AX_WEAPONS[index];
    const pl = state.player;
    addFlourish(id, pl.x, pl.y - 18, true);
    let extra = 0;
    if (index >= AX_DAOL && index < AX_DAOL + 4) {
      // 장판 무기: 깔린 장판마다
      const loops = state.thread && state.thread.loops;
      if (id !== 'silk' && loops) for (const loop of loops) if (extra < 3 && loop.cx != null) { addFlourish(id, loop.cx, loop.cy, false); extra++; }
    } else if (index >= AX_DAOL + 4 && state.builds) {
      const b = state.builds;
      const list = id === 'turret' ? b.turrets : id === 'mine' ? b.mines : id === 'totem' ? b.totems : b.scarecrows;
      if (list) for (const item of list) if (extra < 4) { addFlourish(id, item.x, item.y - 16, false); extra++; }
    }
    addTrauma(camera, 0.3);
    addFlash(camera, 0.2, AX_EVO_LOOK[id].b);
  }

  // 터지는 순간의 입자(무기마다 다른 모양)
  function fireFlourish(f) {
    const p = particles;
    const look = AX_EVO_LOOK[f.kind];
    const big = f.main ? 1 : 0.6;
    const q = 1 - busy * 0.4;
    p.spawn({ kind: 'ring', x: f.x, y: f.y, size: 8, endSize: 110 * big, life: 0.5, color: look.a, width: 5 });
    p.spawn({ kind: 'glow', x: f.x, y: f.y, size: 70 * big, life: 0.28, color: look.b });
    p.burst(f.x, f.y, Math.round(20 * big * q), { kind: 'spark', color: look.a, speed: 380, life: 0.5, size: 2.6 });
    const stars = Math.round((f.main ? 8 : 4) * q);
    for (let i = 0; i < stars; i++) {
      const a = f.seed + (i / stars) * TAU;
      p.spawn({ kind: 'image', image: starSprite(look.star, i % 6), x: f.x, y: f.y, vx: Math.cos(a) * 210 * big, vy: Math.sin(a) * 210 * big, size: 9 * big + 3, endSize: 1, life: 0.8, drag: 2.4 });
    }
    if (!f.main) return;
    switch (f.kind) {
      case 'firefly':
      case 'scarecrow':
        // 도깨비불이 빙글 돌며 떠오른다
        for (let i = 0; i < 8; i++) {
          const a = f.seed + (i / 8) * TAU;
          p.spawn({ kind: 'glow', x: f.x + Math.cos(a) * 20, y: f.y + Math.sin(a) * 12, vx: Math.cos(a + 1.2) * 90, vy: -60 + Math.sin(a + 1.2) * 50, size: 7, life: 1, color: '#5ff0ff', drag: 1.4, gravity: -40 });
        }
        break;
      case 'orbit':
      case 'blaze':
      case 'turret':
      case 'totem':
      case 'mine': {
        const flame = rxFlameSprite();
        for (let i = 0; i < 10; i++) {
          const a = f.seed + (i / 10) * TAU;
          p.spawn({ kind: 'image', image: flame, x: f.x + Math.cos(a) * 26, y: f.y + Math.sin(a) * 18, vx: Math.cos(a) * 120, vy: Math.sin(a) * 90 - 40, size: 7, endSize: 2, life: 0.6, drag: 2.2, gravity: -60 });
        }
        break;
      }
      case 'iceField': {
        const snow = rxSnowSprite();
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * TAU;
          const sp = 80 + Math.random() * 200;
          p.spawn({ kind: 'image', image: snow, x: f.x, y: f.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: 4 + Math.random() * 3, endSize: 1, life: 0.9, drag: 2 });
        }
        break;
      }
      case 'meteor':
        for (let i = 0; i < 8; i++) p.spawn({ kind: 'spark', x: f.x + (i - 4) * 14, y: f.y - 70 - (i % 3) * 16, vx: -80, vy: 320, size: 2.6, life: 0.4, color: '#dfe6ff', delay: i * 0.03 });
        break;
      case 'zapField':
        p.burst(f.x, f.y, 14, { kind: 'spark', color: '#ffffff', speed: 420, life: 0.28, size: 2.2 });
        break;
      default:
        break;
    }
  }

  // ── 갱신 ──
  function update(dt, state, busyNow = 0) {
    clock += dt;
    busy = busyNow;
    axAge(impacts, dt);
    axAge(warns, dt);
    axAge(scareBursts, dt);
    axAge(scareGhosts, dt);
    axAge(pools, dt);
    axAge(thunders, dt);
    axAge(pops, dt);
    axAge(sparkles, dt);
    for (const f of flourishes) {
      if (!f.on) continue;
      f.t += dt;
      if (!f.fired && f.t >= AX_EVO_BANG) {
        f.fired = true;
        fireFlourish(f);
      }
      if (f.t >= f.dur) f.on = false;
    }
    if (!state) return;
    watchEvolutions(state);
    // 불 웅덩이 불티(상태 웅덩이 또는 사건 웅덩이), 도깨비 불 고리의 푸른 불씨
    const rate = 1 - busy * 0.6;
    const statePools = state.thread && Array.isArray(state.thread.pools) ? state.thread.pools : null;
    if (statePools) for (const pl of statePools) poolSpark(pl.x, pl.y, pl.r || 30, dt * rate);
    else for (const pl of pools) if (pl.on) poolSpark(pl.x, pl.y, pl.r, dt * rate);
    const builds = state.builds;
    if (builds && builds.fires) {
      for (const f of builds.fires) {
        if (f.kind !== 'ring' || Math.random() >= dt * 12 * rate) continue;
        const a = Math.random() * TAU;
        const r = f.r || 60;
        particles.spawn({ kind: 'glow', x: f.x + Math.cos(a) * r, y: f.y + Math.sin(a) * r, vx: 0, vy: -50, size: 4, life: 0.5, color: '#6fb8ff', gravity: -40, drag: 1 });
      }
    }
    if (builds) trackBuilds(builds, state);
  }

  function poolSpark(x, y, r, chance) {
    if (Math.random() >= chance * 9) return;
    const a = Math.random() * TAU;
    const d = Math.random() * r * 0.7;
    particles.spawn({ kind: 'spark', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.7, vx: (Math.random() - 0.5) * 20, vy: -70 - Math.random() * 50, size: 2, life: 0.4, color: Math.random() < 0.5 ? '#ffb45a' : '#ff6a2a', drag: 1 });
  }

  // 상태 물건(불 웅덩이·불 고리)이 켜지고 꺼지는 정도: 처음 본 때부터 0.15초에 켜지고, 끝나기 0.4초 전부터 꺼진다.
  function stateFade(item, now) {
    let born = bornAt.get(item);
    if (born === undefined) {
      born = clock;
      bornAt.set(item, born);
    }
    return clamp((clock - born) / 0.15, 0, 1) * clamp((item.until - now) / 0.4, 0, 1);
  }

  // 허수아비 등장 시각·맞음, 준비 아이콘 등장 시각을 기억한다(상태는 건드리지 않는다).
  function trackBuilds(builds, state) {
    const list = builds.scarecrows;
    if (list) {
      for (const sc of list) {
        let rec = scareSeen.get(sc.id);
        if (!rec) {
          // 등장 시각은 렌더 시계로(카드 고르는 중처럼 판 시각이 느려져도 톡 솟는 연출은 제 속도로)
          rec = { born: clock, hp: sc.hp, hitAt: -9 };
          scareSeen.set(sc.id, rec);
        } else if (sc.hp < rec.hp - 0.01) {
          if (clock - rec.hitAt > 0.18) rec.hitAt = clock;
          rec.hp = sc.hp;
        } else rec.hp = sc.hp;
      }
      if (scareSeen.size > list.length + 8) {
        for (const id of scareSeen.keys()) {
          let alive = false;
          for (const sc of list) if (sc.id === id) alive = true;
          if (!alive) scareSeen.delete(id);
        }
      }
    }
    const ready = builds.ready;
    for (const kind of AX_BUILD_KINDS) {
      let has = false;
      if (ready) for (const entry of ready) if (axKindOf(entry) === kind) has = true;
      if (has && !readySince.has(kind)) readySince.set(kind, clock);
      else if (!has && readySince.has(kind)) readySince.delete(kind);
    }
  }

  // ── 조명: 어둠에 구멍만(싸다). 따뜻한 빛은 조명 위 가산 그림이 맡는다. ──
  function addLights(lighting, state) {
    const builds = state.builds;
    if (builds && builds.scarecrows) {
      const two = scareLamps(state, axEvolved(state, 'scarecrow')) > 1;
      for (const sc of builds.scarecrows) {
        if (!isOnScreen(camera, sc.x, sc.y, 80)) continue;
        lighting.add(sc.x + (two ? 0 : AX_LANTERN_X), sc.y + AX_LANTERN_Y, two ? 68 : 58, 0.8);
      }
    }
    const meteors = state.meteors;
    if (Array.isArray(meteors)) {
      for (const m of meteors) if (m.impactAt > state.t - 0.02 && isOnScreen(camera, m.x, m.y, 60)) lighting.add(m.x, m.y - 6, (m.r || 44) * 1.2, 0.25 + 0.5 * meteorK(m, state.t));
    }
    for (const it of impacts) if (it.on) lighting.add(it.x, it.y - 8, it.r * 2, 1 - it.t / it.dur);
    const statePools = state.thread && Array.isArray(state.thread.pools) ? state.thread.pools : null;
    if (statePools) {
      for (const pl of statePools) if (isOnScreen(camera, pl.x, pl.y, 60)) lighting.add(pl.x, pl.y - 4, (pl.r || 30) * 1.8, 0.8 * clamp((pl.until - state.t) / 0.4, 0, 1));
    } else for (const pl of pools) if (pl.on) lighting.add(pl.x, pl.y - 4, pl.r * 1.8, 0.8 * poolFade(pl));
    if (builds && builds.fires) {
      for (const f of builds.fires) if (f.kind === 'ring' && isOnScreen(camera, f.x, f.y, (f.r || 60) + 40)) lighting.add(f.x, f.y - 6, (f.r || 60) * 1.4, 0.7 * clamp((f.until - state.t) / 0.5, 0, 1));
    }
    if (builds) forGlowing(builds, state, (item) => lighting.add(item.x, item.y - 20, 110, 0.9));
    for (const th of thunders) if (th.on) lighting.add(th.x, th.y - 10, th.r * 1.8, 1 - th.t / th.dur);
    for (const b of scareBursts) if (b.on) lighting.add(b.x, b.y - 10, b.r * 1.6, 1 - b.t / b.dur);
    for (const f of flourishes) if (f.on && f.t > AX_EVO_BANG) lighting.add(f.x, f.y, f.main ? 180 : 90, 1 - (f.t - AX_EVO_BANG) / (f.dur - AX_EVO_BANG));
  }

  // ── 깊이 정렬: 허수아비와 타며 주저앉는 잔상 ──
  function collect(pushDraw, state) {
    const builds = state.builds;
    if (builds && builds.scarecrows) {
      for (const sc of builds.scarecrows) if (isOnScreen(camera, sc.x, sc.y - 30, 70)) pushDraw(sc.y - 0.5, sc, 0); // 도담 발밑이면 도담 뒤로
    }
    for (const g of scareGhosts) if (g.on) pushDraw(g.y, g, 1);
  }

  function drawItem(item, state) {
    if (item.a === 0) paintScarecrow(item.ref, state);
    else if (item.a === 1) paintScareGhost(item.ref);
  }

  function scareLamps(state, evo) {
    return evo || (axLevel(state, 'scarecrow') || 1) >= 2 ? 2 : 1;
  }

  function scareScale(state, evo) {
    const level = Math.min(5, Math.max(1, axLevel(state, 'scarecrow') || 1));
    return AX_SCARE_SCALE[level - 1] * (evo ? 1.1 : 1);
  }

  // 허수아비: 바람에 살랑, 맞으면 흰빛과 떨림, 체력이 줄수록 기울고, 터지기 1초 전부터 부르르 떤다.
  // 기울기: 바람에 살랑 + 체력이 줄수록 기울고 + 맞으면 떨고 + 터지기 1초 전부터 부르르
  function scareRot(sc, state, rec) {
    const hpK = sc.maxHp ? clamp(sc.hp / sc.maxHp, 0, 1) : 1;
    const left = sc.until != null ? sc.until - state.t : 9;
    const hitAge = rec ? clock - rec.hitAt : 9;
    let rot = Math.sin(clock * 1.6 + sc.id * 1.7) * 0.045 + (1 - hpK) * 0.12 * (sc.id % 2 ? 1 : -1);
    if (hitAge < 0.2) rot += Math.sin(hitAge * 60) * 0.1 * (1 - hitAge / 0.2);
    // 적이 붙어 갉는 동안(touching) 잘게 떤다(붙은 수만큼 세게)
    if (sc.touching > 0) rot += Math.sin(clock * 34 + sc.id) * 0.022 * Math.min(3, sc.touching);
    if (left < 1) rot += Math.sin(clock * 48 + sc.id) * 0.06 * (1 - Math.max(0, left));
    return rot;
  }

  // 고쳐 세운 직후(repairedAt) 통통 튀며 하얗게 반짝인다(0 → 1 → 0, 0.3초)
  function repairK(item, now) {
    if (item.repairedAt == null) return 0;
    const k = (now - item.repairedAt) / 0.3;
    return k >= 0 && k < 1 ? Math.sin(k * Math.PI) * (1 - k * 0.4) : 0;
  }

  function paintScarecrow(sc, state) {
    const evo = Boolean(sc.evolved) || axEvolved(state, 'scarecrow');
    const rec = scareSeen.get(sc.id);
    const bounce = repairK(sc, state.t);
    const pop = axPop(rec ? clock - rec.born : 1, 0.32) * (1 + 0.14 * bounce);
    const s = scareScale(state, evo) * pop;
    const hitAge = rec ? clock - rec.hitAt : 9;
    const white = Math.max(hitAge < 0.12 ? 1 - hitAge / 0.12 : 0, bounce * 0.7);
    const rot = scareRot(sc, state, rec);
    const lamps = scareLamps(state, evo);
    const canvas = axScarecrowSprite(evo, false, lamps);
    ctx.save();
    ctx.translate(sc.x, sc.y);
    ctx.rotate(rot);
    ctx.drawImage(canvas, -(AX_SCARE_W / 2) * s, -AX_SCARE_FOOT * s, AX_SCARE_W * s, AX_SCARE_H * s);
    if (white > 0.01) {
      ctx.globalAlpha = white;
      ctx.drawImage(axScarecrowSprite(evo, true, lamps), -(AX_SCARE_W / 2) * s, -AX_SCARE_FOOT * s, AX_SCARE_W * s, AX_SCARE_H * s);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // 타며 주저앉는 허수아비(터진 뒤 0.6초): 검게 그을려 가라앉고 옅어진다.
  function paintScareGhost(g) {
    const k = clamp(g.t / g.dur, 0, 1);
    const alpha = (1 - k) * (1 - k);
    if (alpha <= 0.02) return;
    const s = AX_SCARE_SCALE[Math.min(5, Math.max(1, g.level)) - 1] * (g.evolved ? 1.1 : 1) * (1 - 0.25 * k);
    ctx.save();
    ctx.translate(g.x, g.y + k * 10);
    ctx.rotate(k * 0.5 * (g.x % 2 ? 1 : -1));
    ctx.globalAlpha = alpha;
    ctx.drawImage(axScarecrowSprite(g.evolved, false, g.evolved || g.level >= 2 ? 2 : 1), -(AX_SCARE_W / 2) * s, -AX_SCARE_FOOT * s, AX_SCARE_W * s, AX_SCARE_H * s);
    // 그을음: 어두운 덧칠(흰 실루엣을 어둡게 쓰지 않고 검은 반투명 원판으로)
    ctx.globalAlpha = alpha * 0.55;
    ctx.fillStyle = '#1a0c08';
    ctx.beginPath();
    ctx.ellipse(0, -28 * s, 12 * s, 22 * s, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ── 인물 아래(땅): 멈춤 망치 고리의 홈과 차오르는 호 ──
  function drawUnder(state) {
    const builds = state.builds;
    if (!builds || state.experiment !== 'builder') return;
    const ch = builds.charge;
    if (!ch || !(ch.k > 0)) return;
    const pl = state.player;
    const k = clamp(ch.k, 0, 1);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = '#140c08';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(pl.x, pl.y + 1, 25, 10, 0, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = k >= 0.98 ? '#fff4d8' : '#ffcf6a';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.ellipse(pl.x, pl.y + 1, 25, 10, 0, -Math.PI / 2, -Math.PI / 2 + TAU * k);
    ctx.stroke();
    // 네 눈금(망치가 네 번 두드리는 자리)
    ctx.strokeStyle = 'rgba(20,12,8,0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = -Math.PI / 2 + (i * TAU) / 4;
      const cx = pl.x + Math.cos(a) * 25;
      const cy = pl.y + 1 + Math.sin(a) * 10;
      ctx.moveTo(cx, cy - 2.6);
      ctx.lineTo(cx, cy + 2.6);
    }
    ctx.stroke();
    ctx.restore();
  }

  // ── 조명 위(월드): 별똥별 예고, 허수아비 고리·등불·체력, 불 웅덩이, 도깨비 불 고리, 줄불 지뢰 심지, 망치 고리 빛 ──
  function drawWorld(state) {
    const meteors = state.meteors;
    const hasMeteors = Array.isArray(meteors) && meteors.length;
    const builds = state.builds;
    const scare = builds && builds.scarecrows && builds.scarecrows.length;
    const chainMines = builds && builds.mines && builds.mines.length > 1 && axEvolved(state, 'mine');
    const charging = builds && builds.charge && builds.charge.k > 0 && state.experiment === 'builder';
    const statePools = state.thread && Array.isArray(state.thread.pools) && state.thread.pools.length ? state.thread.pools : null;
    const fires = builds && builds.fires && builds.fires.length ? builds.fires : null;
    if (!hasMeteors && !axAny(warns) && !scare && !axAny(pools) && !statePools && !fires && !chainMines && !charging && !builds) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (hasMeteors) for (const m of meteors) if (m.impactAt > state.t - 0.02) paintMeteorWarn(m.x, m.y, m.r || 44, meteorK(m, state.t), Boolean(m.evolved) || axEvolved(state, 'meteor'), axLevel(state, 'meteor') || 1, m.id || 0);
    for (const w of warns) if (w.on) paintMeteorWarn(w.x, w.y, w.r, w.t / w.dur, w.evolved, w.level, w.seed);
    ctx.globalCompositeOperation = 'lighter';
    if (chainMines) paintFuses(builds.mines, state);
    if (statePools) {
      for (const pl of statePools) paintPool(pl.x, pl.y, pl.r || 30, stateFade(pl, state.t), pl.id || 0);
    } else for (const pl of pools) if (pl.on) paintPool(pl.x, pl.y, pl.r, poolFade(pl), pl.seed);
    if (fires) for (const f of fires) if (f.kind === 'ring') paintScareRing(f.x, f.y, f.r || 60, stateFade(f, state.t), f.x * 0.37 + f.y * 0.11);
    if (scare) paintScareAuras(builds.scarecrows, state);
    if (charging) paintChargeGlow(state);
    if (builds) paintFirstGlow(builds, state);
    ctx.restore();
  }

  // 첫 「멈추면 뚝딱」 설치물(glowUntil): 2초 동안 크게 빛나며 고리가 퍼진다(연습 성공 표시)
  function forGlowing(builds, state, fn) {
    const now = state.t;
    if (builds.turrets) for (const item of builds.turrets) if (item.glowUntil > now) fn(item);
    if (builds.totems) for (const item of builds.totems) if (item.glowUntil > now) fn(item);
    if (builds.scarecrows) for (const item of builds.scarecrows) if (item.glowUntil > now) fn(item);
  }
  function paintFirstGlow(builds, state) {
    forGlowing(builds, state, glowOne);
  }
  function glowOne(item) {
    const beat = 0.75 + 0.25 * Math.sin(clock * 10);
    const ph = (clock * 1.6) % 1;
    ctx.globalAlpha = 0.42 * beat;
    ctx.drawImage(glowSprite('#ffe8a8', 128), item.x - 40, item.y - 60, 80, 80);
    ctx.globalAlpha = 0.8 * (1 - ph);
    ctx.strokeStyle = '#fff2c4';
    ctx.lineWidth = 3 * (1 - ph) + 0.6;
    ctx.beginPath();
    ctx.arc(item.x, item.y, 14 + ph * 46, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function meteorK(m, now) {
    const at = m.at != null ? m.at : m.impactAt - AX_METEOR_WARN;
    const span = Math.max(0.05, m.impactAt - at);
    return clamp((now - at) / span, 0, 1);
  }

  // 별똥별 예고: 땅에 그림자(어두운 타원)가 커지고, 피해 반지름에 금빛 점선 고리, 안쪽이 차오른다. 마지막 0.1초 흰 깜빡임.
  function paintMeteorWarn(x, y, r, k, evo, level, seed) {
    if (!isOnScreen(camera, x, y, r + 20)) return;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.16 + 0.34 * k;
    ctx.fillStyle = '#0a0614';
    const sr = r * (0.25 + 0.55 * k);
    ctx.beginPath();
    ctx.ellipse(x, y, sr, sr * 0.55, 0, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    const final = k > 0.8 && Math.floor(clock * 24) % 2 === 0;
    const tint = evo ? '#bfd4ff' : '#ffe08a';
    ctx.globalAlpha = (0.08 + 0.12 * k) * (evo ? 0.8 : 1);
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.arc(x, y, r * k, 0, TAU);
    ctx.fill();
    ctx.setLineDash(evo ? AX_DASH_FINE : AX_DASH);
    ctx.lineDashOffset = -clock * 40 - seed;
    ctx.globalAlpha = final ? 1 : 0.4 + 0.45 * k;
    ctx.strokeStyle = final ? '#ffffff' : tint;
    ctx.lineWidth = (evo ? 1.6 : 2.2) + (level >= 3 ? 0.8 : 0);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
    ctx.setLineDash(AX_NO_DASH);
    if (level >= 2 && !evo) {
      // 2단계부터 안쪽 겹고리(더 세 보이게)
      ctx.globalAlpha = 0.25 + 0.4 * k;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x, y, r * (0.62 - 0.12 * k), 0, TAU);
      ctx.stroke();
    }
    // 가운데 반짝 표적
    const gs = 5 + 6 * k;
    ctx.globalAlpha = 0.5 + 0.5 * k;
    ctx.drawImage(glowSprite(evo ? '#e8f0ff' : '#fff4c8'), x - gs, y - gs, gs * 2, gs * 2);
    ctx.globalAlpha = 1;
  }

  // 줄불 지뢰: 가까운 지뢰끼리 불씨 심지로 이어진다(흐르는 점선). 한 경로로 모아 두 번 긋는다.
  function paintFuses(mines, state) {
    const reach = 90 * 90;
    ctx.beginPath();
    let any = false;
    for (let i = 0; i < mines.length; i++) {
      const a = mines[i];
      if (!isOnScreen(camera, a.x, a.y, 100)) continue;
      for (let j = i + 1; j < mines.length; j++) {
        const b = mines[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (dx * dx + dy * dy > reach) continue;
        ctx.moveTo(a.x, a.y - 8);
        ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + 6, b.x, b.y - 8);
        any = true;
      }
    }
    if (!any) return;
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = '#ff6a2a';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.setLineDash(AX_DASH_FUSE);
    ctx.lineDashOffset = -clock * 30;
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#ffc46a';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.setLineDash(AX_NO_DASH);
    ctx.globalAlpha = 1;
  }

  function poolFade(pl) {
    return clamp(pl.t / 0.15, 0, 1) * clamp((pl.dur - pl.t) / 0.4, 0, 1);
  }

  // 불 웅덩이(불바다): 땅에 붉은 번짐 + 일렁이는 불꽃 혀 셋(웅덩이가 크면 넷) + 밝은 심
  function paintPool(x, y, r, k, seed) {
    if (k <= 0.01 || !isOnScreen(camera, x, y, r + 30)) return;
    ctx.globalAlpha = 0.55 * k * (0.85 + 0.15 * Math.sin(clock * 11 + seed));
    ctx.drawImage(glowSprite('#ff6a2a', 128), x - r * 1.2, y - r * 0.9, r * 2.4, r * 1.8);
    ctx.globalAlpha = 0.4 * k;
    ctx.drawImage(glowSprite('#ffd27a'), x - r * 0.45, y - r * 0.4, r * 0.9, r * 0.8);
    const flame = rxFlameSprite();
    const n = r > 32 ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const a = seed + i * 2.1;
      const fx = x + Math.cos(a) * r * 0.45;
      const fy = y + Math.sin(a) * r * 0.32;
      const flick = 0.65 + 0.35 * Math.sin(clock * (12 + i * 1.7) + seed + i);
      const fh = (12 + 4 * i) * flick * k;
      ctx.globalAlpha = 0.9 * k;
      ctx.drawImage(flame, fx - fh * 0.33, fy - fh * 0.92, fh * 0.66, fh);
    }
  }

  // 도깨비 허수아비 불 고리(builds.fires kind 'ring', 3초): 푸른 도깨비불 혀가 둘레를 따라 일렁인다
  function paintScareRing(x, y, R, k, seed) {
    if (k <= 0.01 || !isOnScreen(camera, x, y, R + 30)) return;
    ctx.globalAlpha = 0.3 * k;
    ctx.strokeStyle = '#3a7aff';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(x, y, R, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.8 * k;
    ctx.strokeStyle = '#bfe8ff';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    const glow = glowSprite('#6fb8ff');
    const core = glowSprite('#e0f4ff');
    const n = busy > 0.5 ? 9 : 14;
    for (let i = 0; i < n; i++) {
      const a = seed + (i / n) * TAU + clock * 0.4;
      const fx = x + Math.cos(a) * R;
      const fy = y + Math.sin(a) * R;
      const s = (7 + 4 * Math.sin(clock * 9 + i * 1.9)) * k;
      ctx.globalAlpha = 0.85 * k;
      ctx.drawImage(glow, fx - s, fy - s * 1.6, s * 2, s * 2.4);
      ctx.globalAlpha = 0.7 * k;
      ctx.drawImage(core, fx - s * 0.35, fy - s * 0.9, s * 0.7, s * 0.9);
    }
    ctx.globalAlpha = 1;
  }

  // 허수아비: 끌어모으는 고리(안쪽에서 바깥으로 퍼지는 맥박 + 옅은 끝 고리), 등불 빛, 체력 눈금, 터지기 직전 불붙음
  function paintScareAuras(list, state) {
    const evoAll = axEvolved(state, 'scarecrow');
    const flame = rxFlameSprite();
    for (const sc of list) {
      const evo = evoAll || Boolean(sc.evolved);
      const tint = evo ? '#6fb8ff' : '#ffb45a';
      const lamp = glowSprite(evo ? '#7fd8ff' : '#ffd27a');
      const taunt = scareTaunt(sc, state);
      if (!isOnScreen(camera, sc.x, sc.y, taunt * 0.6)) continue;
      const rec = scareSeen.get(sc.id);
      const s = scareScale(state, evo) * axPop(rec ? clock - rec.born : 1, 0.32) * (1 + 0.14 * repairK(sc, state.t));
      // 끝 고리(끌어모으는 범위)
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = tint;
      ctx.lineWidth = 2;
      ctx.setLineDash(AX_DASH);
      ctx.lineDashOffset = clock * 18;
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, taunt, 0, TAU);
      ctx.stroke();
      ctx.setLineDash(AX_NO_DASH);
      // 맥박: 바깥에서 안으로 조여 드는 고리 두 줄(끌어당김)
      for (let j = 0; j < 2; j++) {
        const ph = (clock * 0.8 + sc.id * 0.37 + j * 0.5) % 1;
        const rr = lerp(taunt, 26, easeOutCubic(ph));
        ctx.globalAlpha = 0.42 * Math.sin(ph * Math.PI);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(sc.x, sc.y, rr, 0, TAU);
        ctx.stroke();
      }
      // 등불(허수아비와 같은 기울기로 돌린 자리). 2단계부터 왼팔 등불도.
      const rot = scareRot(sc, state, rec);
      const cr = Math.cos(rot);
      const sr = Math.sin(rot);
      const lamps = scareLamps(state, evo);
      ctx.globalAlpha = 0.85;
      for (let i = 0; i < lamps; i++) {
        const ax = i ? -AX_LANTERN_X : AX_LANTERN_X;
        const lx = sc.x + (ax * cr - AX_LANTERN_Y * sr) * s;
        const ly = sc.y + (ax * sr + AX_LANTERN_Y * cr) * s;
        const ls = (13 + 2 * Math.sin(clock * 9 + sc.id + i * 2)) * s;
        ctx.drawImage(lamp, lx - ls, ly - ls, ls * 2, ls * 2);
      }
      // 터지기 1.2초 전부터 지푸라기에 불이 붙는다
      const left = sc.until != null ? sc.until - state.t : 9;
      const hpK = sc.maxHp ? clamp(sc.hp / sc.maxHp, 0, 1) : 1;
      const burn = Math.max(clamp(1 - left / 1.2, 0, 1), hpK < 0.25 ? 0.5 : 0);
      if (burn > 0) {
        for (let i = 0; i < 3; i++) {
          const fx = sc.x + (i - 1) * 6 * s;
          const fy = sc.y - (16 + (i % 2) * 8) * s;
          const fh = (10 + 8 * burn) * (0.7 + 0.3 * Math.sin(clock * (13 + i * 2) + i)) * s;
          ctx.globalAlpha = burn;
          ctx.drawImage(flame, fx - fh * 0.33, fy - fh * 0.92, fh * 0.66, fh);
        }
      }
      // 체력 눈금(다쳤을 때만): 발밑 작은 막대
      if (hpK < 0.999) {
        ctx.globalCompositeOperation = 'source-over';
        const w = 24 * s;
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = '#140c10';
        ctx.fillRect(sc.x - w / 2 - 1, sc.y + 5, w + 2, 4.4);
        ctx.fillStyle = hpK > 0.5 ? (evo ? '#7fd8ff' : '#ffcf6a') : hpK > 0.25 ? '#ff9a3a' : '#ff5a4a';
        ctx.fillRect(sc.x - w / 2, sc.y + 6, w * hpK, 2.4);
        ctx.globalCompositeOperation = 'lighter';
      }
    }
    ctx.globalAlpha = 1;
  }

  // 망치 고리 빛(조명 위): 차오르는 호를 따라 번지는 금빛과 끝의 불씨
  function paintChargeGlow(state) {
    const pl = state.player;
    const k = clamp(state.builds.charge.k, 0, 1);
    const end = -Math.PI / 2 + TAU * k;
    ctx.globalAlpha = 0.3 + 0.3 * k;
    ctx.strokeStyle = '#ffb45a';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.ellipse(pl.x, pl.y + 1, 25, 10, 0, -Math.PI / 2, end);
    ctx.stroke();
    const hx = pl.x + Math.cos(end) * 25;
    const hy = pl.y + 1 + Math.sin(end) * 10;
    const hs = 8 + 6 * k;
    ctx.globalAlpha = 0.9;
    ctx.drawImage(glowSprite('#fff0c0'), hx - hs, hy - hs, hs * 2, hs * 2);
    if (k > 0.85) {
      ctx.globalAlpha = (k - 0.85) / 0.15 * 0.5;
      ctx.drawImage(glowSprite('#ffd27a'), pl.x - 34, pl.y - 14, 68, 30);
    }
    ctx.globalAlpha = 1;
  }

  // ── 탄 층(조명 위): 떨어지는 별똥별(하늘 → 땅) ──
  function drawShots(state) {
    const meteors = state.meteors;
    const hasMeteors = Array.isArray(meteors) && meteors.length;
    let ice = false;
    if (state.experiment === 'weaver') for (const shot of state.shots) if (shot.from === 'iceShard') { ice = true; break; }
    if (!hasMeteors && !axAny(warns) && !ice) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (ice) paintIceShots(state);
    const evoAll = axEvolved(state, 'meteor');
    const level = axLevel(state, 'meteor') || 1;
    if (hasMeteors) for (const m of meteors) if (m.impactAt > state.t) paintFallingStar(m.x, m.y, meteorK(m, state.t), Boolean(m.evolved) || evoAll, level, m.id || 0);
    for (const w of warns) if (w.on) paintFallingStar(w.x, w.y, w.t / w.dur, w.evolved, w.level, w.seed);
    ctx.restore();
  }

  // 떨어지는 별: 오른쪽 위 하늘에서 가속하며 내려온다. 꼬리는 미리 구운 줄기를 돌려 그린다.
  // 단계: 1 금빛 작은 별 → 2 꼬리 둘(쌍둥이 줄기) → 3 큰 별·긴 꼬리. 유성우(진화)는 가늘고 푸른 별비.
  function paintFallingStar(x, y, k, evo, level, id) {
    // 오른쪽 위 하늘(별똥별마다 조금씩 다른 각도)에서 과녁으로. 너무 높이서 오면 화면 밖에서만 떨어지므로 280 위에서 시작한다.
    const drift = (axHash(id, 3) - 0.5) * 40;
    const sx = x + 95 + drift;
    const sy = y - 280;
    const ex = x;
    const ey = y - 6;
    const e = k * k;
    const hx = lerp(sx, ex, e);
    const hy = lerp(sy, ey, e);
    if (!isOnScreen(camera, hx, hy, 80)) return;
    const ang = Math.atan2(ey - sy, ex - sx);
    const size = evo ? 0.75 : level >= 5 ? 1.55 : level >= 4 ? 1.45 : level >= 3 ? 1.35 : level >= 2 ? 1.12 : 1; // v0.21 4·5단계 별똥이 더 크다
    const len = (50 + 90 * k) * size * (evo ? 1.3 : 1);
    const w = (evo ? 9 : 14) * size;
    const streak = axStreakSprite(evo ? 'cool' : 'warm');
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(ang);
    ctx.globalAlpha = 0.5 + 0.5 * k;
    ctx.drawImage(streak, -len, -w / 2, len, w);
    if (level >= 2 && !evo) {
      // 쌍둥이 줄기: 옅은 둘째 꼬리가 살짝 비켜 따라온다
      ctx.globalAlpha = 0.35;
      ctx.drawImage(streak, -len * 0.75, -w * 0.9, len * 0.75, w * 0.6);
    }
    ctx.restore();
    const hs = (evo ? 7 : 10) * size * (0.8 + 0.2 * Math.sin(clock * 30 + id));
    ctx.globalAlpha = 1;
    ctx.drawImage(glowSprite(evo ? '#bfd4ff' : '#ffe08a'), hx - hs * 1.6, hy - hs * 1.6, hs * 3.2, hs * 3.2);
    ctx.drawImage(starSprite(evo ? 'silver' : 'gold', Math.floor(clock * 16 + id) % 6), hx - hs, hy - hs, hs * 2, hs * 2);
  }

  // ── 폭발·입자 위: 별똥별 충돌, 허수아비 터짐, 얼음 조각, 천둥 벼락, 진화 변신, 고쳐 세움 ──
  function drawFx(state) {
    const any = axAny(impacts) || axAny(scareBursts) || axAny(thunders) || axAny(flourishes) || axAny(sparkles);
    if (!any) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const it of impacts) if (it.on) paintImpact(it);
    for (const b of scareBursts) if (b.on) paintScareBurst(b);
    for (const th of thunders) if (th.on) paintThunder(th);
    for (const s of sparkles) if (s.on) paintSparkle(s);
    for (const f of flourishes) if (f.on) paintFlourish(f);
    ctx.restore();
  }

  function paintImpact(it) {
    const k = clamp(it.t / it.dur, 0, 1);
    const fade = 1 - k;
    const r = it.r;
    if (k < 0.4) {
      const s = r * (0.9 - 0.5 * k);
      ctx.globalAlpha = (1 - k / 0.4) * 0.8;
      ctx.drawImage(glowSprite(it.evolved ? '#e8f0ff' : '#fff4c8', 128), it.x - s, it.y - 6 - s, s * 2, s * 2);
    }
    const rr = Math.max(1, r * (0.3 + 0.85 * easeOutCubic(k)));
    ctx.beginPath();
    ctx.arc(it.x, it.y, rr, 0, TAU);
    ctx.globalAlpha = 0.45 * fade;
    ctx.strokeStyle = it.evolved ? '#7f9cff' : '#ff9a3a';
    ctx.lineWidth = (it.evolved ? 6 : 10) * fade + 2;
    ctx.stroke();
    ctx.globalAlpha = 0.95 * fade;
    ctx.strokeStyle = it.evolved ? '#e8f0ff' : '#fff2c4';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    if (!it.evolved && k < 0.5) {
      // 별 모양 빛살 네 갈래(충돌 순간)
      const len = r * (0.6 + 0.8 * k) * (it.level >= 3 ? 1.25 : 1);
      ctx.globalAlpha = (1 - k / 0.5) * 0.8;
      ctx.strokeStyle = '#fff8e0';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = it.seed + (i * Math.PI) / 2;
        ctx.moveTo(it.x + Math.cos(a) * 6, it.y - 6 + Math.sin(a) * 6);
        ctx.lineTo(it.x + Math.cos(a) * len, it.y - 6 + Math.sin(a) * len);
      }
      ctx.stroke();
    }
  }

  // 허수아비 불타 터짐: 불꽃 혀가 둘레를 따라 서서 퍼지는 고리 + 안쪽 섬광
  function paintScareBurst(b) {
    const k = clamp(b.t / b.dur, 0, 1);
    const fade = 1 - k;
    const rr = lerp(16, b.r, easeOutCubic(Math.min(1, k * 1.4)));
    if (k < 0.45) {
      const s = b.r * (0.8 + 0.3 * k);
      ctx.globalAlpha = (1 - k / 0.45) * 0.75;
      ctx.drawImage(glowSprite(b.evolved ? '#bfe8ff' : '#ffd27a', 128), b.x - s, b.y - 14 - s, s * 2, s * 2);
    }
    ctx.beginPath();
    ctx.arc(b.x, b.y, rr, 0, TAU);
    ctx.globalAlpha = 0.4 * fade;
    ctx.strokeStyle = b.evolved ? '#3a7aff' : '#ff5a1a';
    ctx.lineWidth = 14 * fade + 3;
    ctx.stroke();
    ctx.globalAlpha = 0.9 * fade;
    ctx.strokeStyle = b.evolved ? '#cfeeff' : '#ffc46a';
    ctx.lineWidth = 3;
    ctx.stroke();
    const flame = b.evolved ? null : rxFlameSprite();
    const glow = glowSprite('#6fb8ff');
    const n = busy > 0.5 ? 8 : 12;
    ctx.globalAlpha = 0.85 * fade;
    for (let i = 0; i < n; i++) {
      const a = b.seed + (i / n) * TAU;
      const fx = b.x + Math.cos(a) * rr;
      const fy = b.y + Math.sin(a) * rr;
      const fh = 15 * (0.7 + 0.3 * axHash(i, b.seed)) * (0.55 + 0.45 * fade);
      if (flame) ctx.drawImage(flame, fx - fh * 0.31, fy - fh * 0.92, fh * 0.62, fh);
      else ctx.drawImage(glow, fx - fh * 0.4, fy - fh * 0.9, fh * 0.8, fh * 1.1);
    }
  }

  // 눈보라 얼음 조각(코어 탄 from 'iceShard'): 날아가는 쪽으로 돌린 얼음 조각 + 짧은 서리 꼬리
  function paintIceShots(state) {
    const sprite = axShardSprite();
    const glint = glowSprite('#dff4ff');
    ctx.beginPath();
    for (const shot of state.shots) {
      if (shot.from !== 'iceShard') continue;
      const sp = Math.hypot(shot.vx, shot.vy) || 1;
      ctx.moveTo(shot.x, shot.y);
      ctx.lineTo(shot.x - (shot.vx / sp) * 16, shot.y - (shot.vy / sp) * 16);
    }
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#9fdcff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.globalAlpha = 1;
    for (const shot of state.shots) {
      if (shot.from !== 'iceShard') continue;
      ctx.drawImage(glint, shot.x - 7, shot.y - 7, 14, 14);
      ctx.save();
      ctx.translate(shot.x, shot.y);
      ctx.rotate(Math.atan2(shot.vy, shot.vx));
      ctx.drawImage(sprite, -10, -3.6, 20, 7.2);
      ctx.restore();
    }
  }

  // 천둥 장판: 하늘에서 장판 가운데로 굵은 벼락(세 겹) + 장판 둘레 전기 고리
  function paintThunder(th) {
    const t = th.t;
    const fade = t < 0.06 ? 1 : clamp(1 - (t - 0.06) / (th.dur - 0.06), 0, 1);
    const flick = Math.floor(t / 0.05);
    const top = camera.y - camera.viewH / 2 - 40;
    ctx.beginPath();
    rxBolt(ctx, th.a, top, th.x, th.y - 10, 14, 26, th.seed + flick * 11, true);
    rxBolt(ctx, th.x, th.y - 10, th.x + th.r * 0.7 * Math.cos(th.seed), th.y + th.r * 0.5 * Math.sin(th.seed), 4, 8, th.seed + 5 + flick, false);
    ctx.globalAlpha = 0.3 * fade;
    ctx.strokeStyle = '#9a6aff';
    ctx.lineWidth = 16;
    ctx.stroke();
    ctx.globalAlpha = 0.8 * fade;
    ctx.strokeStyle = '#ffe27a';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.globalAlpha = fade;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    // 장판 둘레 전기 고리(지직이는 점선)
    ctx.setLineDash(AX_DASH_FINE);
    ctx.lineDashOffset = -clock * 160;
    ctx.globalAlpha = 0.7 * fade;
    ctx.strokeStyle = '#fff2b0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(th.x, th.y, th.r * (0.85 + 0.15 * fade), 0, TAU);
    ctx.stroke();
    ctx.setLineDash(AX_NO_DASH);
    const s = 24 + 30 * fade;
    ctx.globalAlpha = fade;
    ctx.drawImage(glowSprite('#fff0c0'), th.x - s, th.y - 10 - s, s * 2, s * 2);
    ctx.globalAlpha = 1;
  }

  function paintSparkle(s) {
    const k = clamp(s.t / s.dur, 0, 1);
    const fade = 1 - k;
    ctx.globalAlpha = 0.85 * fade;
    ctx.strokeStyle = '#ffe08a';
    ctx.lineWidth = 3 * fade + 1;
    ctx.beginPath();
    ctx.arc(s.x, s.y - 12, 8 + 26 * easeOutCubic(k), 0, TAU);
    ctx.stroke();
    // 십자 반짝(고쳐졌다)
    const cs = 10 * Math.sin(Math.min(1, k * 2) * Math.PI) + 2;
    ctx.globalAlpha = fade;
    ctx.strokeStyle = '#fffbe8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x - cs, s.y - 30); ctx.lineTo(s.x + cs, s.y - 30);
    ctx.moveTo(s.x, s.y - 30 - cs); ctx.lineTo(s.x, s.y - 30 + cs);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // 진화 변신: (0~0.32초) 바깥에서 고리와 빛 알갱이가 빙글 돌며 모인다 → 터지며 빛살 여덟 갈래와 고리가 퍼진다.
  function paintFlourish(f) {
    const look = AX_EVO_LOOK[f.kind];
    const R = f.main ? 96 : 54;
    const glowA = glowSprite(look.a);
    if (f.t < AX_EVO_BANG) {
      const k = f.t / AX_EVO_BANG;
      const rr = lerp(R, 10, easeOutCubic(k));
      ctx.globalAlpha = 0.3 + 0.6 * k;
      ctx.strokeStyle = look.a;
      ctx.lineWidth = 3 + 3 * k;
      ctx.beginPath();
      ctx.arc(f.x, f.y, rr, 0, TAU);
      ctx.stroke();
      const n = f.main ? 8 : 5;
      for (let i = 0; i < n; i++) {
        const a = f.seed + (i / n) * TAU + k * 3;
        const s = 5 + 4 * k;
        ctx.drawImage(glowA, f.x + Math.cos(a) * rr - s, f.y + Math.sin(a) * rr - s, s * 2, s * 2);
      }
      const cs = (14 + 26 * k) * (f.main ? 1 : 0.6);
      ctx.globalAlpha = k;
      ctx.drawImage(glowSprite(look.b), f.x - cs, f.y - cs, cs * 2, cs * 2);
    } else {
      const k = clamp((f.t - AX_EVO_BANG) / (f.dur - AX_EVO_BANG), 0, 1);
      const fade = 1 - k;
      const len = R * (0.8 + 1.1 * easeOutCubic(Math.min(1, k * 2)));
      ctx.globalAlpha = 0.5 * fade * fade;
      ctx.fillStyle = look.b;
      for (let i = 0; i < 8; i++) {
        const a = f.seed + (i * TAU) / 8 + k * 0.6;
        const wa = 0.06 + (i % 2) * 0.03;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x + Math.cos(a - wa) * len, f.y + Math.sin(a - wa) * len);
        ctx.lineTo(f.x + Math.cos(a + wa) * len, f.y + Math.sin(a + wa) * len);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 0.8 * fade;
      ctx.strokeStyle = look.a;
      ctx.lineWidth = 8 * fade + 1.5;
      ctx.beginPath();
      ctx.arc(f.x, f.y, R * (0.3 + 0.9 * easeOutCubic(k)), 0, TAU);
      ctx.stroke();
      const s = (f.main ? 60 : 34) * (1 - k * 0.6);
      ctx.globalAlpha = fade;
      ctx.drawImage(glowSprite(look.b), f.x - s, f.y - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1;
  }

  // ── 맨 위(월드): 도담 머리 위 준비 아이콘, 뚝딱 글자 ──
  function drawTop(state) {
    const builds = state.builds;
    const showIcons = builds && state.experiment === 'builder' && state.phase === 'playing';
    if (!showIcons && !axAny(pops)) return;
    ctx.save();
    if (showIcons) paintReady(builds, state);
    if (axAny(pops)) paintPops();
    ctx.restore();
  }

  // 준비된 설치물 아이콘: 머리 위에 나란히(오래 기다린 것부터). 세우는 중인 종류는 커지고 둘레에 차오르는 고리.
  function paintReady(builds, state) {
    const ready = builds.ready;
    const ch = builds.charge;
    const chargeKind = ch && ch.k > 0 ? ch.kind : null;
    const n = ready ? Math.min(4, ready.length) : 0;
    if (!n) return;
    const pl = state.player;
    const bob = Math.sin(clock * 3.2) * 1.4;
    const size = 20;
    const gap = 22;
    const y = pl.y - 88 * RX_HERO_SCALE - 4 + bob; // 주인공 그림 배율(rosterFx)에 맞춘 머리 위
    let x = pl.x - ((n - 1) * gap) / 2;
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < n; i++, x += gap) {
      const kind = axKindOf(ready[i]);
      const since = readySince.has(kind) ? clock - readySince.get(kind) : 1;
      const pop = axPop(since, 0.28);
      const active = kind === chargeKind;
      const s = size * pop * (active ? 1.2 + 0.08 * Math.sin(clock * 20) : 1);
      ctx.globalAlpha = 1;
      ctx.drawImage(axIconSprite(kind), x - s / 2, y - s / 2, s, s);
      if (active) {
        ctx.strokeStyle = '#fff2c4';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(x, y, s * 0.62, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(ch.k, 0, 1));
        ctx.stroke();
      }
      if (since < 0.3) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 1 - since / 0.3;
        ctx.drawImage(glowSprite('#ffe08a'), x - 14, y - 14, 28, 28);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    ctx.globalAlpha = 1;
  }

  // 뚝딱!: 톡 튀어 커졌다가 살짝 떠오르며 사라진다(구운 글자 그림)
  function paintPops() {
    const sprite = pfTextSprite('뚝딱!', '#ffe6a8');
    ctx.globalCompositeOperation = 'source-over';
    for (const pp of pops) {
      if (!pp.on) continue;
      const k = pp.t / pp.dur;
      const pop = k < 0.18 ? easeOutCubic(k / 0.18) * 1.3 : k < 0.32 ? 1.3 - 0.3 * ((k - 0.18) / 0.14) : 1;
      const size = (pp.level > 1 ? 21 : 15) * pop;
      const y = pp.y - 12 * easeOutCubic(k);
      ctx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      if (sprite) {
        const w = sprite.w * size;
        const h = sprite.h * size;
        ctx.save();
        ctx.translate(pp.x, y);
        ctx.rotate(pp.seed);
        ctx.drawImage(sprite.canvas, -w / 2, -h / 2, w, h);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  return {
    killCauses,
    reset,
    prewarm,
    handle,
    onKill,
    update,
    addLights,
    collect,
    drawItem,
    drawEnemy() { return false; },
    drawEnemyOver() {},
    drawUnder,
    drawWorld,
    drawShots,
    drawFx,
    drawTop,
    drawScreen() {},
  };
}
