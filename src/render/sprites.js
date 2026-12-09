// 코드로 그리는 캐릭터·적·사물 스프라이트. 처음 쓸 때 화면 배율에 맞춰 오프스크린 캔버스에 한 번 그려 두고(drawImage 재사용),
// 매 프레임 경로를 다시 그리지 않아 적이 많아도 가볍다. 좌우 반전도 캐시에 미리 구워 save/restore·변환 없이 그린다.
// 모든 좌표는 월드 단위이며 원점은 발밑 중앙이다. 그리기 함수는 "아트 단위"로 그리고 SPEC.art 배율로 키운다.
import { TAU, clamp } from '../core/math.js';

const SPRITE_FRAMES = 8;
const INK = '#140f1f'; // 외곽선: 어두운 땅 위에서도 실루엣이 끊기지 않게 모든 인물에 두른다.

// 팔레트: 따뜻한 등불(호박·금)과 차가운 밤(청록·남색)의 대비. 적은 재·잿불 색 + 발광 눈.
export const PALETTE = {
  lantern: '#ffd27a',
  lanternCore: '#fff6d8',
  ember: '#ff9a3c',
  teal: '#5fe3c4',
  pioCloak: '#2fa596',
  pioCloakLight: '#5fd0bd',
  pioCloakDark: '#1a5f60',
  scarf: '#f39a32',
  skin: '#f6cba3',
  skinShade: '#dc9f7c',
  blush: '#f2907c',
  eyeDark: '#241a2c',
};

// 적 눈 위치(아트 배율 적용 후 월드 단위, 오른쪽을 볼 때 기준). 눈은 조명 위 레이어에서 따로 그린다.
// 적 눈 위치(아트 배율 적용 후 월드 단위, 오른쪽을 볼 때 기준). 눈은 조명 위 레이어에서 따로 그려 어둠 속에서도 읽힌다.
// pose별 값: 꼬리물이 0 걷기/1 웅크림/2 돌진, 보스 0 걷기/1 돌진 자세/2 기절
export const ENEMY_EYES = {
  moth: [{ x: 0, y: -24.6, spread: 1.9 }],
  biter: [{ x: 16.8, y: -13, spread: 1.5 }, { x: 16.8, y: -8.8, spread: 1.5 }, { x: 21, y: -10.4, spread: 1.6 }],
  lump: [{ x: 2.3, y: -30, spread: 4.4 }, { x: 2.3, y: -30, spread: 4.4 }],
  boss: [{ x: 51, y: -44, spread: 3.6 }, { x: 49, y: -37, spread: 3.6 }, { x: 50, y: -40, spread: 3.6 }],
};

const VILLAGER_LOOKS = [
  { coat: '#e2b25a', dark: '#a8752e', trim: '#7a4a24', head: 'straw', hat: '#e9cf8a', hatDark: '#b8964e', hair: '#5a3a28' },
  { coat: '#78b0d8', dark: '#4a7aa4', trim: '#2e4a68', head: 'beanie', hat: '#e85a4a', hatDark: '#a83a30', hair: '#3a2a22' },
  { coat: '#9ccf86', dark: '#62945a', trim: '#3a5e34', head: 'bob', hat: '#3a2a22', hatDark: '#22160f', hair: '#3a2a22', ribbon: '#ffd34d' },
  { coat: '#d9906a', dark: '#a2603e', trim: '#5e3422', head: 'cap', hat: '#3e6a8a', hatDark: '#2a4a62', hair: '#2a1e18' },
  { coat: '#c8a2e0', dark: '#8e6aaa', trim: '#5a3a78', head: 'hood', hat: '#efe3c8', hatDark: '#c2b292', hair: '#6a4a30' },
];

// 이름 있는 주민: 실루엣이 다른 소품을 갖는다(보리=두건·앞치마, 도담=망치·가죽 앞치마, 랑=북, 누리=분홍 외투·노란 핀).
const NAMED_LOOKS = {
  bori: { coat: '#7a5a8a', dark: '#4e3860', trim: '#3a2648', head: 'kerchief', hat: '#e0583e', hatDark: '#a8382a', hair: '#d8d4cc', apron: '#f2ead8', stoop: 1.5 },
  dodam: { coat: '#6a7a86', dark: '#44525e', trim: '#2a3440', head: 'bandana', hat: '#b8402e', hatDark: '#7e2a1e', hair: '#2a1a12', apron: '#8a5a32', apronDark: '#5e3a1e', beard: '#3a2418', prop: 'hammer', wide: 1.18 },
  rang: { coat: '#3e8a8e', dark: '#265e62', trim: '#f2c25a', head: 'beret', hat: '#c23a5a', hatDark: '#8a2440', hair: '#3a2418', prop: 'drum' },
  nuri: { coat: '#f28ab0', dark: '#c45a84', trim: '#fff0f4', head: 'pigtail', hat: '#5a3424', hatDark: '#3a2016', hair: '#5a3424', pin: '#ffd23a', small: 0.86 },
  // 너울(v0.13): 늙은 뱃사공. 넓은 삿갓, 어깨 뒤로 멘 긴 노, 덥수룩한 흰 수염, 웃는 눈. 쪽빛 저고리 + 새끼줄 허리띠.
  neoul: { coat: '#36587e', dark: '#223a58', trim: '#c89a52', head: 'satgat', hat: '#d9b468', hatDark: '#9c7838', hair: '#ece8e0', beard: '#f2eee6', beardStyle: 'bushy', prop: 'oar', stoop: 1.2, wide: 1.06, smile: true },
  // 모루(v0.21): 도담의 스승인 늙은 대장장이(마을 대장간지기). 플레이 캐릭터 도담(붉은 머리띠·검은 짧은 수염·어깨 망치)과
  // 한눈에 갈리게: 흰 상투에 검은 망건, 가슴까지 늘어진 흰 수염과 흰 눈썹, 그을린 검은 가죽 앞치마, 어깨에 멘 쇠집게(끝에 달군 쇳조각).
  moru: { coat: '#5e4a3e', dark: '#3e2e26', trim: '#2a1e16', head: 'topknot', hat: '#1e1a20', hatDark: '#3a3440', hair: '#dedad2', apron: '#2e2620', apronDark: '#4a3a30', beard: '#f0ece4', beardStyle: 'long', prop: 'tongs', stoop: 1.6, wide: 1.08 },
};

function spEllipse(ctx, x, y, rx, ry, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, TAU);
  ctx.fill();
}

function spShadow(ctx, w, alpha = 0.42) {
  ctx.fillStyle = `rgba(3,6,12,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, w, w * 0.34, 0, 0, TAU);
  ctx.fill();
}

// 채우고 외곽선(INK)을 두르는 도우미. path는 경로를 그리는 함수.
function spInk(ctx, fill, path, line = 1.3) {
  ctx.beginPath();
  path();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = line;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

// 등불: 금속 갓·유리·심지 빛. bright 0~1(0이면 꺼진 등불)
function spLantern(ctx, x, y, w, h, bright) {
  if (bright > 0) {
    const halo = ctx.createRadialGradient(x, y + h * 0.5, 0, x, y + h * 0.5, w * 1.9);
    halo.addColorStop(0, `rgba(255,226,150,${0.55 * bright})`);
    halo.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(x - w * 2, y + h * 0.5 - w * 2, w * 4, w * 4);
  }
  spInk(ctx, bright > 0 ? '#ffc864' : '#4a4652', () => ctx.roundRect(x - w / 2, y, w, h, w * 0.3), 1.1);
  if (bright > 0) {
    const core = ctx.createRadialGradient(x, y + h * 0.55, 0, x, y + h * 0.55, w * 0.6);
    core.addColorStop(0, '#ffffff');
    core.addColorStop(0.45, PALETTE.lanternCore);
    core.addColorStop(1, 'rgba(255,214,122,0)');
    ctx.fillStyle = core;
    ctx.fillRect(x - w / 2, y, w, h);
  }
  ctx.fillStyle = '#6a4626';
  ctx.fillRect(x - w * 0.62, y - 1.2, w * 1.24, 2.2);
  ctx.fillRect(x - w * 0.5, y + h - 0.8, w, 1.8);
  ctx.strokeStyle = '#6a4626';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y - 2, 1.6, Math.PI, TAU);
  ctx.stroke();
}

// 잔칫상 목도리(보리의 금빛 선물): 보리 두건과 같은 붉은 실에 크림 줄무늬, 앞으로 늘어진 술 달린 끝과 금 매듭.
// 피오 원래의 주황 목도리 위에 두껍게 감아 "선물 받은 목도리"가 한눈에 다르게 보이게 한다.
function spGuardScarf(ctx, flap) {
  const red = '#e84a3a';
  const cream = '#fff4dc';
  // 뒤로 휘날리는 긴 끝(원래 목도리보다 길고 넓다)
  spInk(ctx, red, () => { ctx.moveTo(-4, -24); ctx.quadraticCurveTo(-13, -24 + flap, -19, -18 + flap * 1.4); ctx.lineTo(-16.5, -14.5 + flap); ctx.quadraticCurveTo(-10, -18.5, -3, -20.5); ctx.closePath(); }, 1.1);
  ctx.strokeStyle = cream;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-11, -22.4 + flap * 0.6); ctx.lineTo(-9.6, -19.4 + flap * 0.5);
  ctx.moveTo(-15.4, -19.6 + flap * 1.1); ctx.lineTo(-13.6, -17 + flap);
  ctx.stroke();
  // 목에 두껍게 감긴 부분
  spInk(ctx, red, () => { ctx.ellipse(0, -23.4, 8.8, 3.6, 0, 0, TAU); }, 1.2);
  ctx.fillStyle = cream;
  for (const x of [-5, 0, 5]) ctx.fillRect(x - 0.7, -26.4, 1.4, 6);
  // 앞으로 늘어진 끝(술 달림)
  spInk(ctx, red, () => { ctx.moveTo(2.2, -22.4); ctx.lineTo(8, -21.4); ctx.lineTo(7.4, -10.6); ctx.lineTo(2, -11.4); ctx.closePath(); }, 1.2);
  ctx.fillStyle = cream;
  ctx.fillRect(2.4, -18.6, 5.2, 1.4);
  ctx.fillRect(2.3, -15, 5.2, 1.4);
  ctx.strokeStyle = red;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const x of [2.8, 4.6, 6.4]) { ctx.moveTo(x, -11); ctx.lineTo(x - 0.3, -8.4); }
  ctx.stroke();
  // 금 매듭(금빛 선물 표시)
  spEllipse(ctx, 3.4, -22.6, 2, 2, '#ffd45a');
  spEllipse(ctx, 3, -23.1, 0.8, 0.8, '#fffbe8');
}

// ── 피오: 뾰족 후드를 쓴 어린 구조대원, 장대 끝에 큰 등불. f=프레임, pose: walk|idle|down|cheer, guard=잔칫상 목도리 ──
// v0.17 다올(장판 캐릭터): 피오와 같은 몸에 망토만 보라로(그리는 동안만 팔레트를 바꿨다 되돌린다).
const WEAVER_CLOAK = { pioCloak: '#8c5fd0', pioCloakLight: '#bd98f2', pioCloakDark: '#4a2e7a' };
// v0.22 은하수(전설) 별빛 망토: 짙은 밤하늘 남색(망토·후드가 한눈에 바뀐다). 별 점과 빛나는 단은 spStarCape가 얹는다
const STAR_CLOAK = { pioCloak: '#2c3c8c', pioCloakLight: '#6e8ee0', pioCloakDark: '#141c4c' };
function withPioPalette(cloak, draw) {
  if (!cloak) return draw();
  const saved = { pioCloak: PALETTE.pioCloak, pioCloakLight: PALETTE.pioCloakLight, pioCloakDark: PALETTE.pioCloakDark };
  Object.assign(PALETTE, cloak);
  try {
    return draw();
  } finally {
    Object.assign(PALETTE, saved);
  }
}

// ── v0.22 주인공 외형(설계 §7): 열쇠 'S{빛탄 단계}{e=진화}M{별똥별 단계}{e}C(은하수)H(달무리)' — signatureFx.lookKey가 만든다.
// 폰에서 피오 그림이 약 47×56px라 작은 소품은 그리지 않고, 무기마다 크게 보이는 모습 하나만 바꾼다.
//   빛탄 = 등불 지팡이(단계마다 등불이 커진다, 진화 = 금테와 날개 + 별 꼭지), 별똥별 = 별 모자(후드 끝 큰 별, 진화 = 꼬리별 + 금테 후드),
//   은하수 = 별빛 망토(남색 망토와 등 뒤로 긴 자락, 별 점·빛나는 단), 다올 달무리 = 머리 위 달무리 고리 + 초승달 머리띠.
const SP_STAFF_SCALE = [1, 1.14, 1.28, 1.42, 1.56];
function spLookCape(look) {
  return Boolean(look) && look.includes('C');
}
function spLookOf(look) {
  const out = { staff: 1, staffEvo: false, star: 0, starEvo: false, cape: false, halo: false };
  if (!look) return out;
  const sm = /S(\d)(e?)/.exec(look);
  if (sm) { out.staff = Number(sm[1]) || 1; out.staffEvo = sm[2] === 'e'; }
  const mm = /M(\d)(e?)/.exec(look);
  if (mm) { out.star = Number(mm[1]) || 0; out.starEvo = mm[2] === 'e'; }
  out.cape = look.includes('C');
  out.halo = look.includes('H');
  return out;
}
// 다섯 갈래 별(채움 + 먹선 + 흰 반짝)
function spStar(ctx, x, y, r, fill, rot = -Math.PI / 2) {
  spInk(ctx, fill, () => {
    for (let i = 0; i < 10; i++) {
      const a = rot + (i / 10) * TAU;
      const rr = i % 2 === 0 ? r : r * 0.45;
      if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  }, 1.1);
  spEllipse(ctx, x - r * 0.18, y - r * 0.22, r * 0.22, r * 0.18, '#fffbe8');
}
// 별빛 망토: 등 뒤로 길게 늘어진 자락(망토보다 먼저 = 몸 뒤)
function spStarCapeBack(ctx, flap) {
  spInk(ctx, PALETTE.pioCloakDark, () => {
    ctx.moveTo(-6, -25);
    ctx.quadraticCurveTo(-17, -20 + flap, -21, -6 + flap * 1.2);
    ctx.quadraticCurveTo(-15, -1.5, -6, -3);
    ctx.quadraticCurveTo(-9, -14, -4, -24);
    ctx.closePath();
  }, 1.2);
  // 자락 안쪽 별 점(흰·금)
  for (const [x, y, c] of [[-14, -16, '#ffffff'], [-18, -8, '#ffe08a'], [-10, -9, '#ffffff'], [-12, -4.5, '#cfe0ff']]) spEllipse(ctx, x + flap * 0.3, y + flap * 0.5, 0.8, 0.8, c);
}
// 별빛 망토: 망토 위 별 점과 빛나는 단(망토를 그린 뒤)
function spStarCapeFront(ctx) {
  for (const [x, y, c, r] of [[-6, -18, '#ffffff', 0.8], [4.5, -20, '#ffe08a', 0.9], [-3, -9, '#ffffff', 0.7], [7, -8.5, '#cfe0ff', 0.7], [-8.5, -12, '#ffe08a', 0.7]]) spEllipse(ctx, x, y, r, r, c);
  ctx.strokeStyle = '#a8c8ff';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-10.6, -6.2); ctx.quadraticCurveTo(0, -4.2, 10.2, -6.2);
  ctx.stroke();
}
// 별 모자: 후드 끝 방울 자리에 큰 별(단계마다 조금 커진다), 진화(유성우)는 꼬리별과 후드 금테
function spStarHat(ctx, tipX, tipY, level, evo) {
  const r = evo ? 8.4 : 5.6 + level * 0.45;
  if (evo) {
    // 꼬리별: 별 뒤로 금빛 꼬리가 흩날린다(그림 칸 안에서 끝나게 짧게)
    spInk(ctx, '#ffe08a', () => { ctx.moveTo(tipX + 1, tipY - 2.5); ctx.quadraticCurveTo(tipX - 6, tipY - 8, tipX - 9.5, tipY - 5); ctx.quadraticCurveTo(tipX - 5, tipY - 2, tipX + 1, tipY + 3); ctx.closePath(); }, 0.9);
    ctx.fillStyle = '#fffbe8';
    ctx.beginPath();
    ctx.moveTo(tipX, tipY - 0.8); ctx.quadraticCurveTo(tipX - 5, tipY - 5, tipX - 7.5, tipY - 4); ctx.quadraticCurveTo(tipX - 4, tipY - 1.2, tipX, tipY + 1.2);
    ctx.fill();
  }
  spStar(ctx, tipX, tipY, r, evo ? '#ffe45a' : '#ffd23f', -Math.PI / 2 + 0.25);
}
// 등불 지팡이 진화(별가루 부채): 등불에 금테와 작은 날개 둘, 꼭대기 별
function spStaffEvo(ctx, w, h) {
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(-w / 2 - 0.8, 4.5 - 0.8, w + 1.6, h + 1.6, w * 0.3);
  ctx.stroke();
  for (const side of [-1, 1]) {
    spInk(ctx, '#fff0b0', () => {
      ctx.moveTo(side * (w / 2), 4.5 + h * 0.35);
      ctx.quadraticCurveTo(side * (w / 2 + 6), 4.5 + h * 0.05, side * (w / 2 + 7.5), 4.5 - 1.5);
      ctx.quadraticCurveTo(side * (w / 2 + 4.5), 4.5 + h * 0.3, side * (w / 2 + 5), 4.5 + h * 0.55);
      ctx.quadraticCurveTo(side * (w / 2 + 2), 4.5 + h * 0.5, side * (w / 2), 4.5 + h * 0.6);
      ctx.closePath();
    }, 0.9);
  }
  spStar(ctx, 0, 4.5 - 4.2, 2.8, '#ffd23f');
}
// 다올 달무리 머리띠: 머리 위에 뜬 은빛 달무리 고리 + 이마의 초승달
function spMoonHalo(ctx) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(1, -46.5, 9, 2.8, 0, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = '#e4ecff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(200,214,255,0.55)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.ellipse(1, -46.5, 11.5, 3.8, 0, 0, TAU);
  ctx.stroke();
  // 초승달(이마, 후드 앞쪽)
  spInk(ctx, '#f4f6ff', () => { ctx.arc(6.4, -39.4, 2.9, 0, TAU); }, 0.9);
  ctx.fillStyle = PALETTE.pioCloak;
  ctx.beginPath();
  ctx.arc(7.6, -40.2, 2.4, 0, TAU);
  ctx.fill();
}

function drawPio(ctx, f, moving, pose, guard, look = '') {
  const phase = (f / SPRITE_FRAMES) * TAU;
  const L = look && pose !== 'down' ? spLookOf(look) : null;
  spShadow(ctx, 11);
  if (pose === 'down') {
    // 쓰러짐: 무릎 꿇고 고개 숙임, 등불은 땅에 놓여 희미하다.
    spLantern(ctx, 13, -9, 7, 8, 0.25 + (f % 2) * 0.1);
    spInk(ctx, PALETTE.pioCloakDark, () => { ctx.moveTo(-11, -1); ctx.quadraticCurveTo(-12, -16, 0, -18); ctx.quadraticCurveTo(10, -16, 9, -1); ctx.closePath(); });
    spInk(ctx, PALETTE.pioCloak, () => { ctx.arc(1, -21, 9.5, 0, TAU); });
    spEllipse(ctx, 4, -19, 5, 4, PALETTE.skinShade);
    spInk(ctx, PALETTE.pioCloak, () => { ctx.moveTo(-7, -26); ctx.quadraticCurveTo(-14, -30, -16, -22); ctx.quadraticCurveTo(-12, -24, -8, -20); });
    spEllipse(ctx, -16, -22, 2.4, 2.4, '#ffb04a');
    return;
  }
  const bob = moving ? Math.abs(Math.sin(phase)) * 2 : Math.sin(phase) * 0.5;
  const leg = moving ? Math.sin(phase) * 3.6 : 0;
  ctx.translate(0, -bob);
  // 장화
  spInk(ctx, '#3a2c3a', () => { ctx.roundRect(-5.5 + leg * 0.5, -6, 4.6, 6.4, 2); }, 1.1);
  spInk(ctx, '#3a2c3a', () => { ctx.roundRect(1 - leg * 0.5, -6, 4.6, 6.4, 2); }, 1.1);
  // 목도리 꼬리(뒤로 휘날림)
  const flap = moving ? Math.sin(phase * 2) * 2.4 : Math.sin(phase) * 0.8;
  spInk(ctx, PALETTE.scarf, () => { ctx.moveTo(-3, -23); ctx.quadraticCurveTo(-11, -22 + flap, -15, -18 + flap * 1.2); ctx.lineTo(-13, -15.5 + flap); ctx.quadraticCurveTo(-8, -18, -2, -20); ctx.closePath(); }, 1.1);
  if (L && L.cape) spStarCapeBack(ctx, flap);
  // 망토: 아래로 퍼지는 종 모양
  spInk(ctx, PALETTE.pioCloak, () => {
    ctx.moveTo(-7, -24);
    ctx.quadraticCurveTo(-10.5, -13, -11 - flap * 0.4, -5.5);
    ctx.quadraticCurveTo(0, -3.5, 10.5, -5.5);
    ctx.quadraticCurveTo(10, -13, 7, -24);
    ctx.closePath();
  });
  ctx.fillStyle = PALETTE.pioCloakDark;
  ctx.beginPath();
  ctx.moveTo(-9.6, -10); ctx.quadraticCurveTo(-10.5, -7, -10.4, -6); ctx.quadraticCurveTo(-5, -4.6, -2, -4.6); ctx.quadraticCurveTo(-6, -8, -9.6, -10);
  ctx.fill();
  // 망토 단추(등불 빛을 받는 금색)
  spEllipse(ctx, 1.5, -15, 1.1, 1.1, '#ffd27a');
  spEllipse(ctx, 1.5, -11, 1.1, 1.1, '#ffd27a');
  if (L && L.cape) spStarCapeFront(ctx);
  // 목도리
  spInk(ctx, PALETTE.scarf, () => { ctx.ellipse(0, -23.2, 7.6, 2.9, 0, 0, TAU); }, 1.1);
  if (guard) spGuardScarf(ctx, flap);
  // 후드(큰 머리 실루엣) + 뒤로 꺾인 뾰족 끝과 불씨 방울
  spInk(ctx, PALETTE.pioCloak, () => {
    ctx.moveTo(-6, -38);
    ctx.quadraticCurveTo(-12, -43, -17, -39 + flap * 0.3);
    ctx.quadraticCurveTo(-12, -38, -10, -33);
    ctx.lineTo(-6, -36);
    ctx.closePath();
  });
  spInk(ctx, PALETTE.pioCloak, () => { ctx.arc(0, -31.5, 10.6, 0, TAU); });
  ctx.fillStyle = PALETTE.pioCloakLight;
  ctx.beginPath();
  ctx.ellipse(3.5, -38.5, 4.5, 2, 0.35, 0, TAU);
  ctx.fill();
  if (L && L.star > 0) {
    spStarHat(ctx, -17.2, -39.6 + flap * 0.3, L.star, L.starEvo);
    if (L.starEvo) {
      // 유성우: 후드 앞 가장자리에 금테
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, -31.5, 10.6, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
  } else {
    spEllipse(ctx, -17.2, -39 + flap * 0.3, 2.6, 2.6, '#ffb04a');
    spEllipse(ctx, -17.6, -39.6 + flap * 0.3, 1.1, 1.1, '#fff0c0');
  }
  // 얼굴(후드 안쪽, 진행 방향으로 살짝 치우침)
  spEllipse(ctx, 1.8, -30.5, 7.4, 7, '#16454a');
  spEllipse(ctx, 2.2, -30, 6.6, 6.3, PALETTE.skin);
  ctx.fillStyle = '#3a2a2a';
  ctx.beginPath();
  ctx.moveTo(-4.4, -34); ctx.quadraticCurveTo(1, -38.5, 8.6, -33); ctx.quadraticCurveTo(4, -35, 2, -33.4); ctx.quadraticCurveTo(-1, -35, -4.4, -34);
  ctx.fill();
  // 눈: 큰 눈동자 + 반짝이(깜빡임 프레임)
  const blink = f === 5;
  if (blink) {
    ctx.strokeStyle = PALETTE.eyeDark;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-1.4, -30); ctx.lineTo(1, -30);
    ctx.moveTo(4.2, -30); ctx.lineTo(6.6, -30);
    ctx.stroke();
  } else {
    spEllipse(ctx, -0.2, -30, 1.5, 2, PALETTE.eyeDark);
    spEllipse(ctx, 5.4, -30, 1.5, 2, PALETTE.eyeDark);
    spEllipse(ctx, 0.3, -30.8, 0.6, 0.7, '#ffffff');
    spEllipse(ctx, 5.9, -30.8, 0.6, 0.7, '#ffffff');
  }
  spEllipse(ctx, -2.2, -27.4, 1.6, 0.9, PALETTE.blush);
  spEllipse(ctx, 7.6, -27.4, 1.4, 0.9, PALETTE.blush);
  ctx.strokeStyle = '#8a4a3a';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(2.8, -27.6, 1.2, 0.2, Math.PI - 0.2);
  ctx.stroke();
  // 등불 장대: 손에서 앞으로 뻗고, 끝에 큰 등불이 흔들린다.
  const swing = moving ? Math.sin(phase * 2 + 0.6) * 0.16 : Math.sin(phase) * 0.05;
  const ls = L ? SP_STAFF_SCALE[clamp(L.staff, 1, 5) - 1] : 1;
  // 2단계부터 장대가 길어져 등불이 머리 곁까지 올라간다: 빛탄은 발치에서 나가 그 섬광이 몸 아래쪽을 덮으므로,
  // 등불을 위로 올려야 "단계마다 커지는 등불 지팡이"가 싸우는 중에도 보인다(5단계 끝이 머리 높이)
  const lift = (ls - 1) * 38;
  const tipX = 15.5 + (ls - 1) * 3;
  const tipY = -26.5 - lift;
  spEllipse(ctx, 7.5, -16.5, 2.2, 2.2, PALETTE.skin);
  ctx.strokeStyle = L && L.staffEvo ? '#c8a050' : '#7a5230';
  ctx.lineWidth = 1.8 + (ls - 1) * 1.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(5.5, -13); ctx.quadraticCurveTo(10 + (ls - 1) * 0.8, -24 - lift * 0.7, tipX, tipY - 0.5);
  ctx.stroke();
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(swing / ls);
  ctx.strokeStyle = '#4a3020';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(0, 3);
  ctx.stroke();
  const lw = 8.6 * ls;
  const lh = 10.5 * ls;
  spLantern(ctx, 0, 4.5, lw, lh, 1);
  if (L && L.staffEvo) spStaffEvo(ctx, lw, lh);
  ctx.restore();
  if (L && L.halo) spMoonHalo(ctx);
}

// ── 사람(주민) 공통: look=외형, pose: walk|idle|crouch|cheer, lit=등불 켜짐 ──
function drawPerson(ctx, f, moving, look, pose, lit) {
  const phase = (f / SPRITE_FRAMES) * TAU;
  const small = look.small || 1;
  const wide = look.wide || 1;
  spShadow(ctx, 8 * wide);
  ctx.scale(small, small);
  const crouch = pose === 'crouch';
  const cheer = pose === 'cheer';
  const bob = moving ? Math.abs(Math.sin(phase)) * 1.6 : cheer ? Math.abs(Math.sin(phase)) * 2.4 : Math.sin(phase) * 0.4;
  const leg = moving ? Math.sin(phase) * 3 : 0;
  ctx.translate(0, -bob);
  const top = crouch ? -12 : -19.5; // 몸통 윗선
  const headY = crouch ? -17.5 : -25 + (look.stoop ? 0.8 : 0);
  const headX = look.stoop ? 1.6 : 0;
  if (!crouch) {
    spInk(ctx, '#2e2a36', () => { ctx.roundRect(-4.4 + leg * 0.5, -6.5, 3.6, 6.8, 1.6); }, 1);
    spInk(ctx, '#2e2a36', () => { ctx.roundRect(0.8 - leg * 0.5, -6.5, 3.6, 6.8, 1.6); }, 1);
  }
  // 망치(어깨에 멘 큰 망치는 몸 뒤)
  if (look.prop === 'hammer') {
    const lift = cheer ? -6 + Math.sin(phase * 2) * 2 : 0;
    ctx.save();
    ctx.translate(-5, top + 3 + lift);
    ctx.rotate(cheer ? -0.4 : -0.75);
    if (look.hammerScale) ctx.scale(look.hammerScale, look.hammerScale); // 주인공 도담은 망치가 더 크다
    spInk(ctx, '#8a5a32', () => { ctx.roundRect(-1, -14, 2.2, 16, 1); }, 1);
    spInk(ctx, '#7a8088', () => { ctx.roundRect(-5, -18.5, 10, 5.8, 1.2); }, 1.1);
    ctx.fillStyle = '#b8c0c8';
    ctx.fillRect(-4.2, -18, 8.4, 1.4);
    ctx.restore();
  }
  // 쇠집게(모루): 오른 어깨 뒤로 비스듬히 멘 긴 집게, 끝에 달군 쇳조각(대장장이로 읽히게, 도담 망치와 반대쪽)
  if (look.prop === 'tongs') {
    const lift = cheer ? -4 + Math.sin(phase * 2) * 1.6 : 0;
    ctx.save();
    ctx.translate(5.4, top + 4 + lift);
    ctx.rotate(cheer ? 0.25 : 0.5);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-1.2, 2); ctx.lineTo(-0.6, -19);
    ctx.moveTo(1.2, 2); ctx.lineTo(0.6, -19);
    ctx.stroke();
    ctx.strokeStyle = '#6a6e76';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    spEllipse(ctx, 0, -5, 1.4, 1.4, '#8a8e96');
    spInk(ctx, '#ff8a3a', () => { ctx.roundRect(-2.2, -23.4, 4.4, 4.4, 1); }, 0.9);
    ctx.fillStyle = '#ffe08a';
    ctx.fillRect(-1, -22.4, 2, 1.6);
    ctx.restore();
  }
  // 노(너울): 몸 뒤로 비스듬히 멘 긴 자루, 날은 삿갓 위로 솟는다(망치와 반대 방향이라 실루엣이 다르다).
  if (look.prop === 'oar') {
    const lift = cheer ? -3 + Math.sin(phase * 2) * 1.6 : 0;
    ctx.save();
    ctx.translate(-8.6, -2 + lift);
    ctx.rotate(cheer ? 0.48 : 0.36);
    spInk(ctx, '#8a6238', () => { ctx.roundRect(-1.1, -44, 2.2, 44, 1); }, 1);
    spInk(ctx, '#b0844e', () => { ctx.moveTo(-1.2, -38); ctx.quadraticCurveTo(-4.4, -44, -3.8, -52); ctx.quadraticCurveTo(0, -55.5, 3.8, -52); ctx.quadraticCurveTo(4.4, -44, 1.2, -38); ctx.closePath(); }, 1);
    ctx.fillStyle = 'rgba(255,240,200,0.22)';
    ctx.fillRect(-2.6, -51, 1.4, 10);
    ctx.restore();
  }
  // 몸통(외투)
  const bw = 6.2 * wide;
  spInk(ctx, look.coat, () => {
    if (crouch) {
      ctx.moveTo(-bw - 1.2, -1);
      ctx.quadraticCurveTo(-bw - 1.5, top - 1, 0, top - 1.5);
      ctx.quadraticCurveTo(bw + 1.5, top - 1, bw + 1.2, -1);
      ctx.closePath();
    } else {
      ctx.moveTo(-bw * 0.82, top);
      ctx.quadraticCurveTo(-bw * 1.1, -10, -bw * 1.05, -5);
      ctx.quadraticCurveTo(0, -3.4, bw * 1.05, -5);
      ctx.quadraticCurveTo(bw * 1.1, -10, bw * 0.82, top);
      ctx.closePath();
    }
  });
  ctx.fillStyle = look.dark;
  ctx.beginPath();
  ctx.moveTo(-bw * 1.02, crouch ? -4 : -8); ctx.quadraticCurveTo(-bw * 1.05, crouch ? -1.4 : -5.4, -bw * 0.3, crouch ? -1.2 : -4.4); ctx.quadraticCurveTo(-bw * 0.8, -6.5, -bw * 1.02, crouch ? -4 : -8);
  ctx.fill();
  // 앞치마(보리·도담)
  if (look.apron) {
    spInk(ctx, look.apron, () => { ctx.roundRect(-bw * 0.55, top + 3.5, bw * 1.1, crouch ? 8 : 12.5, [1, 1, 3, 3]); }, 1);
    ctx.fillStyle = look.apronDark || 'rgba(0,0,0,0.12)';
    ctx.fillRect(-bw * 0.3, top + 8, bw * 0.6, 2.6);
  } else {
    ctx.fillStyle = look.trim;
    ctx.fillRect(-bw * 0.95, crouch ? -5 : -9.4, bw * 1.9, 1.7);
  }
  // v0.22 불꽃 요새 갑옷(도담): 성가퀴 모양 돌 가슴판 + 불꽃 문장 + 앞 어깨의 큰 돌판(한눈에 "요새를 입었다")
  if (look.armor && !crouch) {
    const pw = bw * 0.82;
    spInk(ctx, '#8a8e98', () => {
      ctx.moveTo(-pw, top + 2.5);
      for (let k = 0; k < 4; k++) {
        const x0 = -pw + (k * 2 * pw) / 4;
        const x1 = x0 + (2 * pw) / 8;
        ctx.lineTo(x0, top - 0.5); ctx.lineTo(x1, top - 0.5); ctx.lineTo(x1, top + 2.5); ctx.lineTo(x0 + (2 * pw) / 4, top + 2.5);
      }
      ctx.lineTo(pw, top + 12.5);
      ctx.quadraticCurveTo(0, top + 14.5, -pw, top + 12.5);
      ctx.closePath();
    }, 1.1);
    ctx.strokeStyle = '#5e626c';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-pw + 0.6, top + 7); ctx.lineTo(pw - 0.6, top + 7);
    ctx.moveTo(-pw * 0.3, top + 2.6); ctx.lineTo(-pw * 0.3, top + 7);
    ctx.moveTo(pw * 0.35, top + 7); ctx.lineTo(pw * 0.35, top + 12.6);
    ctx.stroke();
    // 불꽃 문장(가슴 한가운데)
    spInk(ctx, '#ff8a3a', () => { ctx.moveTo(0, top + 3.6); ctx.quadraticCurveTo(3, top + 7.5, 1.6, top + 10.5); ctx.quadraticCurveTo(0, top + 11.6, -1.6, top + 10.5); ctx.quadraticCurveTo(-3, top + 7.5, 0, top + 3.6); ctx.closePath(); }, 0.8);
    spEllipse(ctx, 0, top + 9, 0.9, 1.3, '#ffe08a');
    // 앞 어깨 돌판(크게, 몸 윤곽 밖으로 살짝)
    spInk(ctx, '#9a9ea8', () => { ctx.ellipse(bw * 0.86, top + 2.2, 4.4, 3.4, -0.3, 0, TAU); }, 1.1);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.ellipse(bw * 0.78, top + 1.2, 2.2, 1, -0.3, 0, TAU);
    ctx.fill();
  }
  // 북(랑): 허리 앞에 작은 북, 어깨끈
  if (look.prop === 'drum') {
    ctx.strokeStyle = '#5a3a22';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-4.5, top + 1); ctx.lineTo(4, -9);
    ctx.stroke();
    const dx = crouch ? 6 : 4.5;
    const dy = crouch ? -6 : -10;
    spInk(ctx, '#c83a3a', () => { ctx.roundRect(dx - 4.6, dy - 3.4, 9.2, 7.4, 2); }, 1.1);
    spInk(ctx, '#f6e6c4', () => { ctx.ellipse(dx, dy - 3.4, 4.6, 1.7, 0, 0, TAU); }, 1);
    ctx.strokeStyle = '#f2c25a';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(dx - 4.2, dy); ctx.lineTo(dx - 1.4, dy + 3.4); ctx.lineTo(dx + 1.4, dy); ctx.lineTo(dx + 4.2, dy + 3.4);
    ctx.stroke();
  }
  // 팔과 등불
  const lightOn = lit ? 1 : 0;
  if (crouch) {
    // 구조 신호: 한 팔을 높이 흔든다. 등불은 발치에 꺼진 채 놓여 있다.
    const wave = Math.sin(phase * 2) * 0.55;
    spLantern(ctx, -9, -7, 5, 6, lightOn * 0.6);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4.5, top + 2.5); ctx.lineTo(9.5 + wave * 2.4, top - 8 - Math.abs(wave) * 1.6);
    ctx.stroke();
    ctx.strokeStyle = look.coat;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    spEllipse(ctx, 10 + wave * 2.4, top - 9 - Math.abs(wave) * 1.6, 1.8, 1.8, PALETTE.skin);
  } else if (cheer) {
    const wave = Math.sin(phase * 2) * 0.6;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const tx = side * (8.5 + (side > 0 ? wave : -wave) * 2);
      const ty = top - 9 - Math.abs(wave) * 1.2;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(side * 4.5, top + 2.5); ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.strokeStyle = look.coat;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      if (side > 0 && !look.prop) spLantern(ctx, tx, ty - 9, 5.4, 6.6, lightOn);
      spEllipse(ctx, tx, ty, 1.7, 1.7, PALETTE.skin);
    }
  } else {
    const lx = 7.4 * wide;
    const ly = -14 + (moving ? Math.sin(phase * 2) * 0.8 : 0);
    if (look.prop === 'drum') {
      // 북채로 북을 두드린다.
      const hit = Math.sin(phase * 2) > 0 ? -2.5 : 0;
      ctx.strokeStyle = '#e8d2a0';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-1, -16); ctx.lineTo(3, -16 + hit - 1.5);
      ctx.stroke();
      spEllipse(ctx, -1.5, -15.5, 1.6, 1.6, PALETTE.skin);
    }
    ctx.strokeStyle = '#5a3c22';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(lx, ly - 3); ctx.lineTo(lx, ly);
    ctx.stroke();
    spLantern(ctx, lx, ly, 5.2, 6.4, lightOn);
    spEllipse(ctx, lx - 0.4, ly - 3.4, 1.7, 1.7, PALETTE.skin);
  }
  // 머리
  const hx = headX;
  const hy = headY;
  const hr = 6.6;
  if (look.head === 'pigtail') {
    spInk(ctx, look.hair, () => { ctx.arc(hx - 7, hy + 1, 2.6, 0, TAU); }, 1);
    spInk(ctx, look.hair, () => { ctx.arc(hx + 7, hy + 1, 2.6, 0, TAU); }, 1);
  }
  if (look.head === 'kerchief') {
    // 할머니 쪽머리
    spInk(ctx, look.hair, () => { ctx.arc(hx - 5.5, hy - 4.5, 2.8, 0, TAU); }, 1);
  }
  spInk(ctx, PALETTE.skin, () => { ctx.arc(hx, hy, hr, 0, TAU); }, 1.2);
  if (look.beard && !look.beardStyle) {
    spInk(ctx, look.beard, () => { ctx.moveTo(hx - 5.6, hy + 0.5); ctx.quadraticCurveTo(hx, hy + 9.5, hx + 5.6, hy + 0.5); ctx.quadraticCurveTo(hx, hy + 3.5, hx - 5.6, hy + 0.5); }, 1);
  }
  // 머리 장식(모자·두건·머리카락)
  const H = look.hat;
  switch (look.head) {
    case 'straw':
      spInk(ctx, H, () => { ctx.ellipse(hx, hy - 3.6, 10.5, 3, 0, 0, TAU); }, 1.1);
      spInk(ctx, H, () => { ctx.ellipse(hx, hy - 5.4, 5.4, 3.8, 0, Math.PI, TAU); ctx.closePath(); }, 1.1);
      ctx.fillStyle = '#c2513f';
      ctx.fillRect(hx - 5.3, hy - 5.2, 10.6, 1.4);
      break;
    case 'beanie':
      spInk(ctx, H, () => { ctx.ellipse(hx, hy - 3, 7, 6, 0, Math.PI, TAU); ctx.closePath(); }, 1.1);
      ctx.fillStyle = look.hatDark;
      ctx.fillRect(hx - 7, hy - 3.6, 14, 2.2);
      spInk(ctx, '#f4ecd8', () => { ctx.arc(hx, hy - 9.6, 2.2, 0, TAU); }, 1);
      break;
    case 'bob':
      spInk(ctx, look.hair, () => { ctx.arc(hx, hy - 1, 7.2, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(hx + 7.2, hy + 2); ctx.lineTo(hx + 4, hy - 3); ctx.lineTo(hx - 4, hy - 3); ctx.lineTo(hx - 7.2, hy + 2); ctx.closePath(); }, 1.1);
      spEllipse(ctx, hx + 4.5, hy - 5.5, 2, 1.4, look.ribbon);
      break;
    case 'cap':
      spInk(ctx, H, () => { ctx.ellipse(hx, hy - 3, 6.8, 5.2, 0, Math.PI, TAU); ctx.closePath(); }, 1.1);
      spInk(ctx, look.hatDark, () => { ctx.ellipse(hx + 6, hy - 3.2, 4.4, 1.4, 0, 0, TAU); }, 1);
      break;
    case 'hood':
      spInk(ctx, H, () => { ctx.arc(hx, hy - 0.5, 7.8, Math.PI * 0.85, Math.PI * 2.15); ctx.quadraticCurveTo(hx, hy - 3, hx - 7.2, hy + 3); ctx.closePath(); }, 1.1);
      spEllipse(ctx, hx - 1, hy + 7, 4.2, 1.6, look.hatDark);
      break;
    case 'kerchief':
      // 붉은 두건: 머리를 덮고 턱 아래에서 묶는다.
      spInk(ctx, H, () => { ctx.arc(hx, hy - 0.6, 7.4, Math.PI * 0.92, Math.PI * 2.08); ctx.quadraticCurveTo(hx + 6, hy - 1.5, hx + 3.6, hy - 2.4); ctx.quadraticCurveTo(hx, hy - 4, hx - 3.6, hy - 2.4); ctx.quadraticCurveTo(hx - 6, hy - 1.5, hx - 7.4, hy + 1.6); ctx.closePath(); }, 1.1);
      ctx.fillStyle = '#ffe2a0';
      for (const [dx, dy] of [[-3.5, -5], [1, -6.2], [4.6, -4]]) spEllipse(ctx, hx + dx, hy + dy, 0.8, 0.8, '#ffe2a0');
      spInk(ctx, H, () => { ctx.moveTo(hx - 1, hy + 6); ctx.lineTo(hx + 3.5, hy + 9); ctx.lineTo(hx + 2, hy + 5.5); ctx.closePath(); }, 0.9);
      break;
    case 'bandana':
      spInk(ctx, look.hair, () => { ctx.arc(hx, hy - 1, 6.8, Math.PI, TAU); ctx.closePath(); }, 1);
      spInk(ctx, H, () => { ctx.roundRect(hx - 7, hy - 5.2, 14, 3, 1.2); }, 1);
      spInk(ctx, H, () => { ctx.moveTo(hx - 6.6, hy - 4); ctx.lineTo(hx - 10.4, hy - 6.4); ctx.lineTo(hx - 9.8, hy - 2.4); ctx.closePath(); }, 0.9);
      break;
    case 'beret':
      spInk(ctx, look.hair, () => { ctx.arc(hx, hy, 6.8, Math.PI * 0.9, Math.PI * 1.6); ctx.lineTo(hx - 3, hy - 2); ctx.closePath(); }, 1);
      spInk(ctx, H, () => { ctx.ellipse(hx + 1, hy - 5, 8.2, 3.4, -0.18, 0, TAU); }, 1.1);
      spEllipse(ctx, hx + 2.5, hy - 8.6, 1, 1.4, look.hatDark);
      break;
    case 'satgat':
      // 삿갓: 넓고 낮은 원뿔(엮은 결과 테두리). 귀밑으로 흰 머리가 삐져나온다.
      spEllipse(ctx, hx - 6.2, hy + 0.6, 1.8, 2.4, look.hair);
      spEllipse(ctx, hx + 6.2, hy + 0.6, 1.8, 2.4, look.hair);
      spInk(ctx, H, () => { ctx.moveTo(hx - 12.4, hy - 2.4); ctx.quadraticCurveTo(hx - 4.4, hy - 7.2, hx, hy - 12.8); ctx.quadraticCurveTo(hx + 4.4, hy - 7.2, hx + 12.4, hy - 2.4); ctx.quadraticCurveTo(hx, hy + 0.2, hx - 12.4, hy - 2.4); ctx.closePath(); }, 1.1);
      ctx.strokeStyle = look.hatDark;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      for (const k of [-0.66, -0.33, 0, 0.33, 0.66]) { ctx.moveTo(hx + k * 1.4, hy - 11.6); ctx.lineTo(hx + k * 11.6, hy - 2.2 + Math.abs(k) * 0.6); }
      ctx.moveTo(hx - 11.2, hy - 2.6); ctx.quadraticCurveTo(hx, hy - 0.2, hx + 11.2, hy - 2.6);
      ctx.stroke();
      spEllipse(ctx, hx, hy - 12.4, 1.3, 1, look.hatDark);
      break;
    case 'topknot':
      // 상투(모루): 흰 머리를 정수리에 틀어 올리고 놋 동곳을 꽂았다. 이마에 검은 망건.
      spInk(ctx, look.hair, () => { ctx.arc(hx, hy - 0.8, 6.9, Math.PI, TAU); ctx.closePath(); }, 1);
      spInk(ctx, look.hair, () => { ctx.ellipse(hx - 0.4, hy - 9.4, 2.8, 2.4, 0, 0, TAU); }, 1);
      ctx.strokeStyle = '#d8b060';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(hx - 3.8, hy - 9.8); ctx.lineTo(hx + 3, hy - 9);
      ctx.stroke();
      spInk(ctx, H, () => { ctx.roundRect(hx - 6.9, hy - 4.6, 13.8, 2.6, 1); }, 0.9);
      ctx.fillStyle = look.hatDark;
      ctx.fillRect(hx - 6, hy - 4, 12, 0.7);
      break;
    case 'pigtail':
      spInk(ctx, look.hair, () => { ctx.arc(hx, hy - 0.8, 7, Math.PI * 1.02, Math.PI * 1.98); ctx.quadraticCurveTo(hx + 2, hy - 4, hx - 2, hy - 3.2); ctx.quadraticCurveTo(hx - 5, hy - 3, hx - 7, hy - 0.8); ctx.closePath(); }, 1.1);
      // 노란 머리핀(별 모양)
      ctx.save();
      ctx.translate(hx + 4.6, hy - 5.4);
      ctx.fillStyle = look.pin;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 1.2 : 2.8;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    default:
      break;
  }
  // 얼굴
  const blink = f === 3;
  if (look.smile) {
    // 웃는 눈(초승달)과 흰 눈썹: 무뚝뚝한 말투와 달리 따뜻한 얼굴
    ctx.strokeStyle = PALETTE.eyeDark;
    ctx.lineWidth = 1.05;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(hx - 2, hy + 1.2, 1.3, Math.PI * 1.15, Math.PI * 1.85);
    ctx.moveTo(hx + 1.44, hy + 0.61);
    ctx.arc(hx + 2.6, hy + 1.2, 1.3, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.strokeStyle = look.hair;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(hx - 3.6, hy - 1.4); ctx.lineTo(hx - 0.6, hy - 1.9);
    ctx.moveTo(hx + 1.2, hy - 1.9); ctx.lineTo(hx + 4.2, hy - 1.4);
    ctx.stroke();
  } else if (blink) {
    ctx.strokeStyle = PALETTE.eyeDark;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hx - 3, hy + 0.4); ctx.lineTo(hx - 1, hy + 0.4);
    ctx.moveTo(hx + 1.6, hy + 0.4); ctx.lineTo(hx + 3.6, hy + 0.4);
    ctx.stroke();
  } else {
    spEllipse(ctx, hx - 2, hy + 0.4, 1, 1.35, PALETTE.eyeDark);
    spEllipse(ctx, hx + 2.6, hy + 0.4, 1, 1.35, PALETTE.eyeDark);
    spEllipse(ctx, hx - 1.7, hy - 0.1, 0.4, 0.45, '#ffffff');
    spEllipse(ctx, hx + 2.9, hy - 0.1, 0.4, 0.45, '#ffffff');
  }
  spEllipse(ctx, hx - 3.8, hy + 2.6, 1.3, 0.7, PALETTE.blush);
  spEllipse(ctx, hx + 4.4, hy + 2.6, 1.3, 0.7, PALETTE.blush);
  if (look.beardStyle === 'bushy') {
    // 덥수룩한 흰 수염과 콧수염(입을 덮는다)
    spInk(ctx, look.beard, () => {
      ctx.moveTo(hx - 6.2, hy + 1.6);
      ctx.quadraticCurveTo(hx - 7.6, hy + 6.6, hx - 3.8, hy + 10);
      ctx.quadraticCurveTo(hx - 1.2, hy + 12.8, hx + 1.2, hy + 10.6);
      ctx.quadraticCurveTo(hx + 4.4, hy + 12.4, hx + 6.2, hy + 8.4);
      ctx.quadraticCurveTo(hx + 7.8, hy + 5, hx + 6.6, hy + 1.6);
      ctx.quadraticCurveTo(hx + 3.2, hy + 4.4, hx + 0.3, hy + 3.4);
      ctx.quadraticCurveTo(hx - 2.8, hy + 4.4, hx - 6.2, hy + 1.6);
      ctx.closePath();
    }, 1);
    ctx.strokeStyle = 'rgba(140,130,120,0.55)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(hx - 3, hy + 6); ctx.lineTo(hx - 2.2, hy + 9);
    ctx.moveTo(hx + 0.4, hy + 6.4); ctx.lineTo(hx + 0.6, hy + 9.6);
    ctx.moveTo(hx + 3.4, hy + 6); ctx.lineTo(hx + 3, hy + 8.8);
    ctx.stroke();
    spInk(ctx, look.beard, () => { ctx.ellipse(hx - 1.5, hy + 3.4, 2.7, 1.3, 0.25, 0, TAU); }, 0.8);
    spInk(ctx, look.beard, () => { ctx.ellipse(hx + 2.3, hy + 3.4, 2.7, 1.3, -0.25, 0, TAU); }, 0.8);
  } else if (look.beardStyle === 'long') {
    // 가슴까지 늘어진 흰 수염(끝이 뾰족), 처진 콧수염, 흰 눈썹(늙은 대장장이)
    spInk(ctx, look.beard, () => {
      ctx.moveTo(hx - 4.6, hy + 2.4);
      ctx.quadraticCurveTo(hx - 4.4, hy + 9, hx + 0.6, hy + 14.6);
      ctx.quadraticCurveTo(hx + 5, hy + 9, hx + 5.2, hy + 2.4);
      ctx.quadraticCurveTo(hx + 0.3, hy + 5, hx - 4.6, hy + 2.4);
      ctx.closePath();
    }, 1);
    ctx.strokeStyle = 'rgba(140,130,120,0.55)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(hx - 1.6, hy + 6); ctx.lineTo(hx - 0.4, hy + 11);
    ctx.moveTo(hx + 1.8, hy + 6); ctx.lineTo(hx + 1.2, hy + 10.6);
    ctx.stroke();
    spInk(ctx, look.beard, () => { ctx.moveTo(hx - 4.4, hy + 4.4); ctx.quadraticCurveTo(hx - 2, hy + 2, hx + 0.3, hy + 3); ctx.quadraticCurveTo(hx + 2.6, hy + 2, hx + 5, hy + 4.4); ctx.quadraticCurveTo(hx + 0.3, hy + 4, hx - 4.4, hy + 4.4); ctx.closePath(); }, 0.8);
    ctx.strokeStyle = look.hair;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx - 3.8, hy - 1.6); ctx.lineTo(hx - 0.6, hy - 1.2);
    ctx.moveTo(hx + 1.2, hy - 1.2); ctx.lineTo(hx + 4.4, hy - 1.6);
    ctx.stroke();
  } else if (cheer || pose === 'crouch') {
    // 웃는 입(환호) 또는 부르는 입(구조 신호)
    spEllipse(ctx, hx + 0.4, hy + 3.4, 1.2, cheer ? 1 : 0.8, '#7a2e2e');
  }
}

// ── 보리의 손주(kid): 머리가 큰 아이 비율. 넷 모두 보리 두건과 같은 붉은 목도리를 둘러 "한 가족"으로 읽힌다. ──
// variant 0 노랑 우비, 1 파랑 멜빵, 2 분홍 원피스(쪽머리 둘), 3 초록 외투(털모자). 렌더러가 0.75배로 그린다.
const KID_LOOKS = [
  { coat: '#f2c14e', dark: '#c08a2e', head: 'raincoat', hat: '#f2c14e', hatDark: '#c08a2e', hair: '#5a3a28', boots: '#d9483a' },
  { coat: '#5b8fd6', dark: '#3a62a0', head: 'messy', hat: '#5a3a28', hatDark: '#3a2418', hair: '#6a4426', boots: '#3a2c3a', shirt: '#f6ead2' },
  { coat: '#ef8fae', dark: '#c0607e', head: 'buns', hat: '#2a1e1a', hatDark: '#1a1210', hair: '#2a1e1a', boots: '#7a3a4a', ribbon: '#ffd34d' },
  { coat: '#7cc47a', dark: '#4f8f4e', head: 'knit', hat: '#f0883e', hatDark: '#b85a22', hair: '#3a2a22', boots: '#3a2c3a' },
];
const KID_SCARF = '#d9483a';

function drawKid(ctx, f, moving, variant, pose, lit) {
  const look = KID_LOOKS[(variant || 0) % KID_LOOKS.length];
  const phase = (f / SPRITE_FRAMES) * TAU;
  const crouch = pose === 'crouch';
  spShadow(ctx, crouch ? 8 : 7);
  const bob = moving ? Math.abs(Math.sin(phase)) * 1.6 : crouch ? Math.sin(phase) * 0.35 : Math.sin(phase) * 0.4;
  ctx.translate(0, -bob);
  const headY = crouch ? -15.5 : -21;
  const hr = 8.2;
  if (crouch) {
    // 웅크려 앉아 무릎을 안았다. 꺼진 작은 등불이 발치에 있다.
    spLantern(ctx, 10, -6, 4.2, 5, 0);
    spInk(ctx, look.coat, () => { ctx.moveTo(-8.5, 0); ctx.quadraticCurveTo(-9.5, -10, 0, -10.5); ctx.quadraticCurveTo(9.5, -10, 8.5, 0); ctx.closePath(); });
    // 무릎(둥근 두 덩이)과 감싼 팔
    spInk(ctx, look.dark, () => { ctx.ellipse(-3.2, -3.6, 3.4, 3, 0, 0, TAU); }, 1);
    spInk(ctx, look.dark, () => { ctx.ellipse(3.2, -3.6, 3.4, 3, 0, 0, TAU); }, 1);
    spInk(ctx, look.coat, () => { ctx.roundRect(-7.4, -7.4, 14.8, 3.6, 1.8); }, 1);
    spEllipse(ctx, -6.4, -5.6, 1.6, 1.6, PALETTE.skin);
    spEllipse(ctx, 6.4, -5.6, 1.6, 1.6, PALETTE.skin);
  } else {
    const leg = moving ? Math.sin(phase) * 2.4 : 0;
    spInk(ctx, look.boots, () => { ctx.roundRect(-4 + leg * 0.5, -4.6, 3.4, 5, 1.5); }, 1);
    spInk(ctx, look.boots, () => { ctx.roundRect(0.6 - leg * 0.5, -4.6, 3.4, 5, 1.5); }, 1);
    spInk(ctx, look.coat, () => {
      ctx.moveTo(-4.6, -13.5);
      ctx.quadraticCurveTo(-7.2, -8, -6.6, -3.6);
      ctx.quadraticCurveTo(0, -2.2, 6.6, -3.6);
      ctx.quadraticCurveTo(7.2, -8, 4.6, -13.5);
      ctx.closePath();
    });
    if (look.shirt) {
      // 멜빵: 셔츠 위 두 끈
      ctx.fillStyle = look.shirt;
      ctx.fillRect(-3.2, -13, 6.4, 3.4);
      ctx.fillStyle = look.dark;
      ctx.fillRect(-3, -13, 1.3, 4.6);
      ctx.fillRect(1.7, -13, 1.3, 4.6);
    } else {
      ctx.fillStyle = look.dark;
      ctx.beginPath();
      ctx.moveTo(-6.4, -6); ctx.quadraticCurveTo(-6.6, -4, -2, -3.4); ctx.quadraticCurveTo(-5, -5, -6.4, -6);
      ctx.fill();
    }
    // 작은 등불(줄에 있으면 켜진다)
    const swing = moving ? Math.sin(phase * 2) * 0.6 : 0;
    ctx.strokeStyle = '#5a3c22';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(6.6, -10.5 + swing); ctx.lineTo(6.6, -8.4 + swing);
    ctx.stroke();
    spLantern(ctx, 6.6, -8.4 + swing, 4, 4.8, lit ? 1 : 0);
    spEllipse(ctx, 6.2, -11, 1.5, 1.5, PALETTE.skin);
  }
  // 붉은 목도리(보리와 같은 색)
  spInk(ctx, KID_SCARF, () => { ctx.ellipse(0, headY + 6.6, 5.4, 1.9, 0, 0, TAU); }, 1);
  spInk(ctx, KID_SCARF, () => { ctx.moveTo(-3.4, headY + 7); ctx.lineTo(-6.6, headY + 10.6); ctx.lineTo(-4.4, headY + 11.2); ctx.lineTo(-1.8, headY + 7.6); ctx.closePath(); }, 0.9);
  // 머리 뒤 장식(쪽머리·우비 모자 뒤판)
  const hx = 0;
  const hy = headY;
  if (look.head === 'buns') {
    spInk(ctx, look.hair, () => { ctx.arc(hx - 7.2, hy - 4.6, 3, 0, TAU); }, 1);
    spInk(ctx, look.hair, () => { ctx.arc(hx + 7.2, hy - 4.6, 3, 0, TAU); }, 1);
    spEllipse(ctx, hx - 7.2, hy - 1.8, 1.6, 1, KID_SCARF);
    spEllipse(ctx, hx + 7.2, hy - 1.8, 1.6, 1, KID_SCARF);
  }
  if (look.head === 'raincoat') spInk(ctx, look.hat, () => { ctx.arc(hx, hy + 0.6, hr + 1.8, Math.PI * 0.9, Math.PI * 2.1); ctx.closePath(); }, 1.1);
  spInk(ctx, PALETTE.skin, () => { ctx.arc(hx, hy, hr, 0, TAU); }, 1.2);
  switch (look.head) {
    case 'raincoat':
      spInk(ctx, look.hat, () => { ctx.arc(hx, hy - 0.6, hr + 0.8, Math.PI * 1.02, Math.PI * 1.98); ctx.quadraticCurveTo(hx, hy - 4.6, hx - hr - 0.6, hy - 1.4); ctx.closePath(); }, 1.1);
      ctx.fillStyle = look.hatDark;
      ctx.fillRect(hx - 6, hy - 5.4, 12, 1.2);
      break;
    case 'messy':
      spInk(ctx, look.hair, () => {
        ctx.moveTo(hx - hr, hy - 0.5);
        ctx.quadraticCurveTo(hx - hr, hy - hr - 1.5, hx, hy - hr - 0.8);
        ctx.quadraticCurveTo(hx + hr, hy - hr - 1.5, hx + hr, hy - 0.5);
        ctx.lineTo(hx + 4.5, hy - 4); ctx.lineTo(hx + 2, hy - 2.4); ctx.lineTo(hx - 0.5, hy - 4.2); ctx.lineTo(hx - 3, hy - 2.6); ctx.lineTo(hx - 5.4, hy - 4);
        ctx.closePath();
      }, 1.1);
      // 삐친 머리카락
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hx + 1, hy - hr - 0.4); ctx.quadraticCurveTo(hx + 3, hy - hr - 4, hx + 5.4, hy - hr - 3);
      ctx.stroke();
      ctx.strokeStyle = look.hair;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      break;
    case 'buns':
      spInk(ctx, look.hair, () => { ctx.arc(hx, hy - 0.8, hr + 0.4, Math.PI * 1.02, Math.PI * 1.98); ctx.quadraticCurveTo(hx + 2, hy - 4.6, hx - 1.5, hy - 3.6); ctx.quadraticCurveTo(hx - 5, hy - 3.4, hx - hr - 0.4, hy - 0.8); ctx.closePath(); }, 1.1);
      spEllipse(ctx, hx + 4, hy - 6.4, 1.8, 1.2, look.ribbon);
      break;
    case 'knit':
      // 귀덮개 달린 털모자 + 방울
      spInk(ctx, look.hat, () => { ctx.ellipse(hx, hy - 2.6, hr + 0.6, hr - 0.6, 0, Math.PI, TAU); ctx.closePath(); }, 1.1);
      spInk(ctx, look.hat, () => { ctx.roundRect(hx - hr - 0.4, hy - 3, 3.2, 6.4, 1.4); }, 1);
      spInk(ctx, look.hat, () => { ctx.roundRect(hx + hr - 2.8, hy - 3, 3.2, 6.4, 1.4); }, 1);
      ctx.fillStyle = look.hatDark;
      ctx.fillRect(hx - hr, hy - 3.4, hr * 2, 1.6);
      spInk(ctx, '#fff4e0', () => { ctx.arc(hx, hy - hr - 2.4, 2.4, 0, TAU); }, 1);
      break;
    default:
      break;
  }
  // 얼굴: 큰 눈과 반짝이. 웅크린 아이는 자주 깜빡인다(프레임 2·6).
  const blink = crouch ? (f === 2 || f === 6) : f === 4;
  const ey = hy + 1.2;
  if (blink) {
    ctx.strokeStyle = PALETTE.eyeDark;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(hx - 4, ey); ctx.lineTo(hx - 1.6, ey);
    ctx.moveTo(hx + 1.6, ey); ctx.lineTo(hx + 4, ey);
    ctx.stroke();
  } else {
    spEllipse(ctx, hx - 2.8, ey, 1.35, 1.75, PALETTE.eyeDark);
    spEllipse(ctx, hx + 2.8, ey, 1.35, 1.75, PALETTE.eyeDark);
    spEllipse(ctx, hx - 2.4, ey - 0.6, 0.55, 0.6, '#ffffff');
    spEllipse(ctx, hx + 3.2, ey - 0.6, 0.55, 0.6, '#ffffff');
  }
  spEllipse(ctx, hx - 5, ey + 2.6, 1.4, 0.8, PALETTE.blush);
  spEllipse(ctx, hx + 5, ey + 2.6, 1.4, 0.8, PALETTE.blush);
  if (crouch) {
    // 걱정스러운 눈썹과 작은 입(부르는 중)
    ctx.strokeStyle = '#5a3a2a';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(hx - 4.4, ey - 3.2); ctx.lineTo(hx - 1.8, ey - 3.8);
    ctx.moveTo(hx + 4.4, ey - 3.2); ctx.lineTo(hx + 1.8, ey - 3.8);
    ctx.stroke();
    spEllipse(ctx, hx, ey + 3.6, 1, 0.8, '#7a2e2e');
  } else {
    ctx.strokeStyle = '#8a4a3a';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(hx, ey + 2.6, 1.3, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
}

// ── 등대 포신(도담의 선물). 회전 중심이 캔버스 가운데(포신 뒤끝)이고 오른쪽을 겨눈다. variant 1 = 쌍둥이 포(금테) ──
// 흰·빨강 등대 몸통 위에서도 읽히게 어두운 무쇠 포신 + 둥근 받침, 테두리 띠만 구리(기본)·금(쌍둥이)색.
function drawCannonBarrel(ctx, variant) {
  const gold = variant === 1;
  const iron = '#3a3846';
  const band = gold ? '#ffd45a' : '#c9884a';
  spInk(ctx, iron, () => { ctx.moveTo(-1, -4.4); ctx.lineTo(16, -3.6); ctx.lineTo(16, 3.6); ctx.lineTo(-1, 4.4); ctx.closePath(); }, 1.3);
  ctx.fillStyle = 'rgba(200,210,230,0.35)';
  ctx.fillRect(0, -1.6, 15, 1.4);
  ctx.fillStyle = band;
  ctx.fillRect(5.5, -4, 2, 8);
  spInk(ctx, band, () => { ctx.roundRect(15, -5, 4, 10, 1.4); }, 1.2);
  spEllipse(ctx, 17, 0, 1.2, 2.6, '#140f1f');
  // 둥근 받침(등대 벽에 박힌 쇠 고리)
  spInk(ctx, '#4a4656', () => { ctx.arc(0, 0, 6.2, 0, TAU); }, 1.3);
  ctx.strokeStyle = band;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 4.4, 0, TAU);
  ctx.stroke();
  spEllipse(ctx, 0, 0, 1.6, 1.6, gold ? '#fff0b0' : '#e8b880');
}

// ── v0.18 도담(설치 캐릭터)과 설치물. 주인공 도담은 이름 있는 주민 외형(NAMED_LOOKS.dodam)을 약 1.3배로, 망치는 더 크게 그린다. ──
// 망치를 휘두르는 동안은 등에 멘 망치를 빼고(손에 든 망치는 rosterFx가 돌려 그린다) 같은 몸을 쓴다.
const DODAM_HERO = { ...NAMED_LOOKS.dodam, hammerScale: 1.25 };
const DODAM_SWING = { ...DODAM_HERO, prop: null };
// v0.22 불꽃 요새(전설)를 가진 도담: 돌 요새 갑옷(성가퀴 모양 가슴판 + 큰 어깨 돌판 + 불꽃 문장)
const DODAM_HERO_ARMOR = { ...DODAM_HERO, armor: true };
const DODAM_SWING_ARMOR = { ...DODAM_SWING, armor: true };

// 포탑 받침: 쇠테를 두른 짧은 나무 통(대장장이가 세운 받침). 앞에 불씨 창이 있어 등불처럼 은은히 빛난다.
// 포신(cannon 스프라이트)은 rosterFx가 통 위(발밑에서 14 위)에 겨눈 방향으로 돌려 얹는다.
function drawTurretBase(ctx) {
  spShadow(ctx, 12.5, 0.48);
  // 통 몸통(아래가 살짝 좁은 나무 통)
  spInk(ctx, '#7a4e2c', () => {
    ctx.moveTo(-9.6, -11.6);
    ctx.quadraticCurveTo(-11.2, -6, -9, 0);
    ctx.quadraticCurveTo(0, 1.6, 9, 0);
    ctx.quadraticCurveTo(11.2, -6, 9.6, -11.6);
    ctx.closePath();
  }, 1.2);
  // 나뭇결 그늘(오른쪽)
  ctx.fillStyle = '#5a3820';
  ctx.beginPath();
  ctx.moveTo(4.6, -11.2); ctx.quadraticCurveTo(7.4, -6, 5.6, 0.4); ctx.lineTo(8.8, 0); ctx.quadraticCurveTo(10.8, -6, 9.4, -11.4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,22,10,0.5)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(-4.6, -11); ctx.quadraticCurveTo(-5.4, -6, -4.4, 0.6);
  ctx.moveTo(0.8, -11.2); ctx.lineTo(0.8, 1);
  ctx.stroke();
  // 쇠테 두 줄(리벳)
  for (const y of [-9.2, -2.6]) {
    spInk(ctx, '#4a4656', () => { ctx.moveTo(-10.4, y - 1); ctx.quadraticCurveTo(0, y + 0.8, 10.4, y - 1); ctx.lineTo(10.2, y + 0.9); ctx.quadraticCurveTo(0, y + 2.7, -10.2, y + 0.9); ctx.closePath(); }, 0.9);
    spEllipse(ctx, -6, y + 0.6, 0.7, 0.7, '#a8acb8');
    spEllipse(ctx, 6, y + 0.6, 0.7, 0.7, '#a8acb8');
  }
  // 불씨 창(앞면): 안에서 주황 불빛이 샌다
  spInk(ctx, '#2a1a14', () => { ctx.roundRect(-3, -7.2, 6, 3.6, 1.4); }, 0.9);
  spEllipse(ctx, 0, -5.4, 2.2, 1.1, '#ffb45a');
  spEllipse(ctx, 0, -5.6, 1.1, 0.6, '#fff0c0');
  // 뚜껑(위 타원)과 회전 굴대
  spInk(ctx, '#9a6a3e', () => { ctx.ellipse(0, -11.6, 9.6, 3, 0, 0, TAU); }, 1.1);
  ctx.strokeStyle = 'rgba(60,34,16,0.55)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.ellipse(0, -11.6, 6.4, 1.9, 0, 0, TAU);
  ctx.stroke();
  spInk(ctx, '#3a3846', () => { ctx.roundRect(-2.6, -15, 5.2, 4, 1.2); }, 1);
}

// 불씨 지뢰: 구운 흙빛 알에 쇠띠, 위 꼭지가 불씨 구멍. variant 1(무장)은 갈라진 틈에서 불빛이 샌다.
// 깜빡이는 불빛 자체는 조명 위 레이어에서 rosterFx가 덧그린다.
function drawMineEgg(ctx, armed) {
  spShadow(ctx, 6.6, 0.5);
  spInk(ctx, '#5e3c32', () => { ctx.ellipse(0, -6.4, 5.8, 6.8, 0, 0, TAU); }, 1.2);
  ctx.fillStyle = '#3e2620';
  ctx.beginPath();
  ctx.ellipse(1.2, -4.2, 4.4, 4.4, 0, -0.2, Math.PI * 0.9);
  ctx.fill();
  ctx.fillStyle = '#5a5664';
  ctx.fillRect(-5.7, -7.4, 11.4, 1.9);
  spEllipse(ctx, -2.2, -9.8, 1.3, 2.1, 'rgba(255,214,180,0.3)');
  spInk(ctx, '#3a3846', () => { ctx.roundRect(-1.7, -14.6, 3.4, 2.6, 0.9); }, 0.9);
  if (armed) {
    ctx.strokeStyle = '#ff8a3a';
    ctx.lineWidth = 0.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3.6, -3.2); ctx.lineTo(-2, -4.6); ctx.lineTo(-2.6, -5.4);
    ctx.moveTo(2.4, -11); ctx.lineTo(3.4, -9.6); ctx.lineTo(2.8, -8.6);
    ctx.moveTo(3.2, -3); ctx.lineTo(1.8, -2);
    ctx.stroke();
  }
}

// 화염 토템: 돌 받침 위 새긴 나무 기둥(불빛이 새는 눈·입), 양옆 날개 판자, 꼭대기 쇠 화로. 불꽃 머리는 rosterFx가 덧그린다.
function drawTotemPole(ctx) {
  spShadow(ctx, 9.5, 0.48);
  spInk(ctx, '#6a6466', () => { ctx.roundRect(-8.4, -5.4, 16.8, 5.8, 2.2); }, 1.1);
  ctx.fillStyle = '#8a8486';
  ctx.fillRect(-6.4, -4.8, 5, 1.4);
  // 날개 판자(뒤)
  spInk(ctx, '#9a6a3e', () => { ctx.moveTo(-4.6, -22.5); ctx.lineTo(-11.8, -26); ctx.lineTo(-10.6, -20.4); ctx.lineTo(-4.6, -18.6); ctx.closePath(); }, 1);
  spInk(ctx, '#9a6a3e', () => { ctx.moveTo(4.6, -22.5); ctx.lineTo(11.8, -26); ctx.lineTo(10.6, -20.4); ctx.lineTo(4.6, -18.6); ctx.closePath(); }, 1);
  // 기둥
  spInk(ctx, '#8a5a34', () => { ctx.roundRect(-5.4, -30.6, 10.8, 26, 2.4); }, 1.2);
  ctx.fillStyle = '#6a4226';
  ctx.fillRect(1.8, -29.6, 3, 24.4);
  // 새긴 띠
  ctx.fillStyle = '#5a3418';
  ctx.fillRect(-5.2, -12.6, 10.4, 1.4);
  ctx.fillRect(-5.2, -9.4, 10.4, 1.1);
  // 얼굴: 불빛이 새는 눈과 입
  spEllipse(ctx, -2.3, -22.4, 1.8, 1.3, '#2a1608');
  spEllipse(ctx, 2.3, -22.4, 1.8, 1.3, '#2a1608');
  spEllipse(ctx, -2.3, -22.4, 1, 0.65, '#ffb45a');
  spEllipse(ctx, 2.3, -22.4, 1, 0.65, '#ffb45a');
  spInk(ctx, '#2a1608', () => { ctx.roundRect(-2.6, -18.4, 5.2, 2.6, 1); }, 0.6);
  ctx.fillStyle = '#ff9a4a';
  ctx.fillRect(-1.8, -17.6, 3.6, 0.9);
  // 꼭대기 쇠 화로와 숯
  spInk(ctx, '#4a4656', () => { ctx.moveTo(-8.4, -34); ctx.lineTo(8.4, -34); ctx.lineTo(5.4, -29.6); ctx.lineTo(-5.4, -29.6); ctx.closePath(); }, 1.1);
  spEllipse(ctx, 0, -34, 7.2, 1.7, '#ff7a30');
  spEllipse(ctx, 0, -34.2, 4, 0.9, '#ffd27a');
}

// 대장장이 망치(휘두르기 연출용). 손잡이 끝(쥔 곳)이 원점이고 위(-y)를 향한다.
function drawSmithHammer(ctx) {
  spInk(ctx, '#8a5a32', () => { ctx.roundRect(-1.2, -16.5, 2.4, 17.5, 1); }, 1);
  spInk(ctx, '#7a8088', () => { ctx.roundRect(-5.6, -21.6, 11.2, 6.4, 1.3); }, 1.1);
  ctx.fillStyle = '#c8d0d8';
  ctx.fillRect(-4.8, -21, 9.6, 1.5);
  ctx.fillStyle = '#5a5e68';
  ctx.fillRect(-5.2, -16.6, 10.4, 1.2);
}

// ── 장날 기둥: 꼭대기에 작은 깃발. 기둥 사이 등불 줄은 조명 위 레이어에서 따로 그린다. ──
function drawMarketPole(ctx, variant) {
  spShadow(ctx, 6, 0.4);
  spInk(ctx, '#6a4a32', () => { ctx.roundRect(-1.8, -44, 3.6, 44, 1.2); }, 1.1);
  spInk(ctx, '#8a6a4a', () => { ctx.roundRect(-3, -46, 6, 3, 1); }, 1);
  const colors = ['#e0583e', '#f2c25a', '#5fc9b0'];
  spInk(ctx, colors[variant % 3], () => { ctx.moveTo(1.8, -45); ctx.lineTo(10, -42); ctx.lineTo(1.8, -38.6); ctx.closePath(); }, 0.9);
}

// 적 팔레트(같은 실루엣, 색만 바꾼다). ash = 과수원(v0.12 그대로), 나루: mist(물안개 나방)·reed(갈대 꼬리물이)·mud(진흙 덩이)
const MOTH_SKINS = {
  ash: { back: '#3e3540', wing: '#7a6e72', under: '#544a52', vein: 'rgba(30,24,30,0.55)', spot: '#ff7a32', spotCore: '#2a1418', dust: 'rgba(220,210,200,0.5)', body: ['#5a4a4c', '#ff8a3a', '#ffd08a'], ring: 'rgba(60,24,10,0.6)', head: '#4a3e44', antenna: '#8a7c80' },
  mist: { back: '#6f8791', wing: '#b8ccd4', under: '#8aa1ab', vein: 'rgba(36,58,70,0.5)', spot: '#7fe3e0', spotCore: '#12323a', dust: 'rgba(240,250,255,0.65)', body: ['#4a5e68', '#5fd6d2', '#d6fbf8'], ring: 'rgba(16,46,56,0.55)', head: '#55707a', antenna: '#a9c4cc' },
};
const BITER_SKINS = {
  ash: { legs: '#120818', tail: '#2a1238', tailTip: '#e070d0', body: ['#3a1648', '#0e0614'], spine: '#1a0a24', spineEdge: '#c050b8', rim: 'rgba(230,110,220,0.55)', jaw: '#1a0a24', fang: '#f4e8f0' },
  reed: { legs: '#1a2210', tail: '#3c4826', tailTip: '#c9b46a', body: ['#5b6b3e', '#1c2412'], spine: '#2c361c', spineEdge: '#c9b46a', rim: 'rgba(214,196,120,0.6)', jaw: '#222a14', fang: '#f2ecd2' },
};
const LUMP_SKINS = {
  ash: { arm: '#2e282b', shell: ['#6a5e60', '#3c3437', '#1e191c'], spot: 'rgba(150,140,140,0.22)', crack: ['#ff5a1a', '#ffc070'], brow: 'rgba(16,12,16,0.85)', top: null },
  mud: { arm: '#3a2e24', shell: ['#76624c', '#5a4a3c', '#271d16'], spot: 'rgba(30,22,16,0.3)', crack: ['#ff7a2a', '#ffd090'], brow: 'rgba(14,12,10,0.85)', top: '#3e5560', topLight: 'rgba(170,214,226,0.4)' },
};

// ── 재나방(moth): 잿빛 날개 두 쌍, 날갯짓, 희미한 불씨 몸통. 땅 위에 떠 있다. ──
function drawAshMoth(ctx, f, skin) {
  const S = MOTH_SKINS[skin] || MOTH_SKINS.ash;
  const phase = (f / SPRITE_FRAMES) * TAU;
  const flap = 0.35 + Math.abs(Math.cos(phase)) * 0.65; // 날개 펼침 비율
  const hover = Math.sin(phase) * 1.4;
  spShadow(ctx, 7, 0.3);
  ctx.translate(0, -18 + hover);
  // 뒷날개(작고 어두움)
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side * (0.5 + flap * 0.5), 1);
    spInk(ctx, S.back, () => { ctx.moveTo(1, 1); ctx.quadraticCurveTo(10, 3, 11, 9); ctx.quadraticCurveTo(5, 11, 1, 5); ctx.closePath(); }, 1);
    ctx.restore();
  }
  // 앞날개(크고 재 가루가 묻은 회갈색, 불씨 눈무늬)
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side * flap, 1);
    spInk(ctx, S.wing, () => {
      ctx.moveTo(1, -1);
      ctx.quadraticCurveTo(8, -12, 17, -11);
      ctx.quadraticCurveTo(18.5, -5, 15, -1);
      ctx.lineTo(16, 1.5);
      ctx.quadraticCurveTo(9, 4.5, 1, 2.5);
      ctx.closePath();
    }, 1.1);
    ctx.fillStyle = S.under;
    ctx.beginPath();
    ctx.moveTo(1.5, 1.6); ctx.quadraticCurveTo(9, 3.6, 15.5, 1); ctx.quadraticCurveTo(10, -1, 1.5, -0.4);
    ctx.fill();
    ctx.strokeStyle = S.vein;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(2, -0.5); ctx.lineTo(15, -9);
    ctx.moveTo(3, 0); ctx.lineTo(16, -3);
    ctx.stroke();
    spEllipse(ctx, 11.5, -5.5, 2.4, 2.4, S.spot);
    spEllipse(ctx, 11.5, -5.5, 1, 1, S.spotCore);
    ctx.fillStyle = S.dust;
    for (const [x, y] of [[6, -6], [14, -8.5], [8, -2], [15.5, -2.5]]) {
      ctx.fillRect(x, y, 0.9, 0.9);
    }
    ctx.restore();
  }
  // 몸통: 털 난 머리 + 불씨로 빛나는 배
  const body = ctx.createLinearGradient(0, -5, 0, 9);
  body.addColorStop(0, S.body[0]);
  body.addColorStop(0.45, S.body[1]);
  body.addColorStop(1, S.body[2]);
  spInk(ctx, body, () => { ctx.ellipse(0, 2.5, 2.9, 6.6, 0, 0, TAU); }, 1);
  ctx.strokeStyle = S.ring;
  ctx.lineWidth = 0.6;
  for (const y of [2, 4.6, 7]) {
    ctx.beginPath();
    ctx.moveTo(-2.4, y); ctx.lineTo(2.4, y);
    ctx.stroke();
  }
  spInk(ctx, S.head, () => { ctx.arc(0, -5.5, 3.6, 0, TAU); }, 1);
  ctx.strokeStyle = S.antenna;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-1.2, -8.4); ctx.quadraticCurveTo(-3, -12, -5.5, -12.8);
  ctx.moveTo(1.2, -8.4); ctx.quadraticCurveTo(3, -12, 5.5, -12.8);
  ctx.stroke();
}

// ── 꼬리물이(biter): 낮고 길쭉한 포식자 그림자. 갈고리 등지느러미, 벌린 턱, 채찍 꼬리. pose 0 걷기, 1 웅크림(예고), 2 돌진 ──
function drawBiter(ctx, f, pose, skin) {
  const S = BITER_SKINS[skin] || BITER_SKINS.ash;
  const phase = (f / SPRITE_FRAMES) * TAU;
  spShadow(ctx, 13, 0.36);
  const low = pose === 1 ? 4 : 0;
  const stretch = pose === 2 ? 1.25 : 1;
  ctx.translate(0, low);
  ctx.scale(stretch, pose === 2 ? 0.85 : 1);
  // 다리(가늘고 빠름)
  ctx.strokeStyle = S.legs;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  const legs = pose === 2 ? [[-6, -12], [6, -12]] : [[-8, 0], [-3, 2], [4, 1], [9, 3]];
  legs.forEach(([x, o], i) => {
    const k = pose === 2 ? 0 : Math.sin(phase * 2 + i * 1.7) * 2.6;
    ctx.beginPath();
    ctx.moveTo(x, -8);
    ctx.lineTo(x + k + (pose === 2 ? o : 1), pose === 2 ? -4 : -3.5);
    ctx.lineTo(x + k * 1.3 + (pose === 2 ? o * 1.2 : 0), -0.5);
    ctx.stroke();
  });
  // 꼬리: 뒤로 휘는 채찍 + 끝 갈고리
  const tw = Math.sin(phase * 2) * 3;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-12, -10);
  ctx.quadraticCurveTo(-20, -14 + tw, -24, -20 + tw * 0.5);
  ctx.stroke();
  ctx.strokeStyle = S.tail;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = S.tailTip;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-24, -20 + tw * 0.5); ctx.quadraticCurveTo(-27, -22 + tw * 0.5, -25.5, -24.5 + tw * 0.5);
  ctx.stroke();
  // 몸통: 등이 굽은 길쭉한 그림자
  const arch = pose === 1 ? 4 : 0;
  const body = ctx.createLinearGradient(0, -20 - arch, 0, -5);
  body.addColorStop(0, S.body[0]);
  body.addColorStop(1, S.body[1]);
  spInk(ctx, body, () => {
    ctx.moveTo(-14, -9);
    ctx.quadraticCurveTo(-8, -19 - arch, 4, -17 - arch * 0.6);
    ctx.quadraticCurveTo(12, -17, 19, -12 + arch * 0.4);
    ctx.lineTo(20.5, -9 + arch * 0.4);
    ctx.quadraticCurveTo(10, -5, -2, -6);
    ctx.quadraticCurveTo(-10, -6, -14, -9);
    ctx.closePath();
  }, 1.2);
  // 등의 갈고리 가시(자홍 테두리)
  ctx.fillStyle = S.spine;
  ctx.strokeStyle = S.spineEdge;
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 4; i++) {
    const x = -9 + i * 5;
    const y = -16 - arch * (i < 2 ? 0.9 : 0.6) + (i === 0 ? 2 : 0);
    ctx.beginPath();
    ctx.moveTo(x - 2, y + 1.5);
    ctx.quadraticCurveTo(x - 1, y - 5, x - 4, y - 6.5);
    ctx.quadraticCurveTo(x + 1, y - 4.5, x + 2, y + 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // 등선 림라이트
  ctx.strokeStyle = S.rim;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-10, -13.5); ctx.quadraticCurveTo(0, -19 - arch, 12, -16.5);
  ctx.stroke();
  // 턱: 벌린 아래턱과 휜 송곳니
  const jaw = pose === 1 ? 4.5 : pose === 2 ? 3 : 1.4 + Math.abs(Math.sin(phase)) * 1.2;
  spInk(ctx, S.jaw, () => { ctx.moveTo(13, -9); ctx.lineTo(22, -9 + jaw); ctx.lineTo(13, -6); ctx.closePath(); }, 1);
  ctx.fillStyle = S.fang;
  for (const x of [15, 18]) {
    ctx.beginPath();
    ctx.moveTo(x, -9.6); ctx.lineTo(x + 1.6, -9.6); ctx.lineTo(x + 0.4, -7 + jaw * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 1, -8.2 + jaw); ctx.lineTo(x + 2.4, -8.2 + jaw); ctx.lineTo(x + 1.4, -10.4 + jaw);
    ctx.closePath();
    ctx.fill();
  }
}

// ── 재덩이(lump): 무거운 재 덩어리, 불씨 균열. pose 1 = 두 팔을 치켜든 내려찍기 예고 ──
function drawLump(ctx, f, pose, skin) {
  const S = LUMP_SKINS[skin] || LUMP_SKINS.ash;
  const phase = (f / SPRITE_FRAMES) * TAU;
  spShadow(ctx, 20, 0.45);
  const tilt = pose === 1 ? 0 : Math.sin(phase) * 0.05;
  ctx.rotate(tilt);
  const raise = pose === 1;
  // 팔(돌덩이): 예고 때는 어깨 위로 치켜든다.
  for (const side of [-1, 1]) {
    const ax = side * (raise ? 20 : 19);
    const ay = raise ? -36 : -14 + Math.sin(phase + side) * 1.2;
    spInk(ctx, S.arm, () => { ctx.ellipse(ax, ay, raise ? 5.6 : 6.4, raise ? 9 : 6, side * (raise ? -0.35 : 0.2), 0, TAU); }, 1.3);
  }
  // 몸: 울퉁불퉁한 재 덩어리
  const shell = ctx.createRadialGradient(-6, -32, 3, 0, -20, 24);
  shell.addColorStop(0, S.shell[0]);
  shell.addColorStop(0.55, S.shell[1]);
  shell.addColorStop(1, S.shell[2]);
  spInk(ctx, shell, () => {
    const pts = [[-18, -2], [-21, -12], [-18, -24], [-11, -33], [-2, -36], [8, -34], [16, -27], [20, -16], [18, -4], [8, 0], [-6, 0]];
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i % pts.length];
      ctx.quadraticCurveTo(x0 + (x1 - x0) * 0.5 + (y1 - y0) * 0.18, y0 + (y1 - y0) * 0.5 - (x1 - x0) * 0.18, x1, y1);
    }
    ctx.closePath();
  }, 1.5);
  // 재 얼룩
  ctx.fillStyle = 'rgba(150,140,140,0.25)';
  for (const [x, y, r] of [[-8, -28, 4], [6, -30, 3], [-12, -14, 3.4], [10, -12, 2.6]]) spEllipse(ctx, x, y, r, r * 0.7, S.spot);
  if (S.top) {
    // 진흙 덩이: 윗면은 젖은 청회색 흙(물기 어린 덮개)과 흘러내린 자국
    ctx.fillStyle = S.top;
    ctx.beginPath();
    ctx.moveTo(-17, -25); ctx.quadraticCurveTo(-13, -35, -2, -36.4); ctx.quadraticCurveTo(12, -35.6, 17, -26);
    ctx.quadraticCurveTo(10, -22, 6, -25); ctx.quadraticCurveTo(2, -19, -2, -24); ctx.quadraticCurveTo(-8, -21, -11, -25); ctx.quadraticCurveTo(-14, -22, -17, -25);
    ctx.fill();
    ctx.fillStyle = S.topLight;
    ctx.beginPath();
    ctx.ellipse(-6, -32.5, 6, 1.8, -0.2, 0, TAU);
    ctx.fill();
  }
  // 불씨 균열: 프레임마다 밝기가 맥동한다
  const glow = raise ? 1 : 0.6 + Math.sin(phase * 2) * 0.3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const cracks = [[[-2, -35], [-4, -26], [1, -20], [-3, -10], [0, -1]], [[-17, -22], [-10, -18], [-11, -10]], [[16, -26], [9, -20], [12, -11], [8, -4]]];
  for (const [w, color, a] of [[3.4, S.crack[0], 0.45 * glow], [1.5, S.crack[1], glow]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.globalAlpha = Math.min(1, a);
    ctx.beginPath();
    for (const crack of cracks) {
      ctx.moveTo(crack[0][0], crack[0][1]);
      for (let i = 1; i < crack.length; i++) ctx.lineTo(crack[i][0], crack[i][1]);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // 눈두덩(눈은 발광 레이어에서)
  ctx.fillStyle = S.brow;
  ctx.beginPath();
  ctx.ellipse(2, -26, 7.5, 2.8, 0, 0, TAU);
  ctx.fill();
}

// ── 보스: 잿불 장수풍뎅이(옆모습, 오른쪽을 봄). pose 0 걷기, 1 돌진 자세(머리 숙임), 2 기절(딱지 열림·핵 노출). phase2: 균열 더 붉고 많음 ──
function drawBeetleBoss(ctx, f, pose, phase2) {
  const phase = (f / SPRITE_FRAMES) * TAU;
  spShadow(ctx, 62, 0.5);
  const charge = pose === 1;
  const stun = pose === 2;
  const pulse = 0.65 + Math.sin(phase * 2) * 0.35;
  const crackColor = phase2 ? '#ff4a1a' : '#ff8a2a';
  ctx.save();
  if (charge) ctx.rotate(0.07);
  if (stun) ctx.rotate(-0.05);
  // 다리 3쌍(가까운 쪽만 굵게)
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const kick = charge ? -6 : stun ? 3 : Math.sin(phase + i * 2.1) * 4;
    const bx = -18 + i * 20;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(bx, -24);
    ctx.lineTo(bx - 10 + kick, -14);
    ctx.lineTo(bx - 14 + kick * 1.4, 0);
    ctx.stroke();
    ctx.strokeStyle = '#2e1c22';
    ctx.lineWidth = 4.4;
    ctx.stroke();
    ctx.strokeStyle = '#ffb060';
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(bx - 10 + kick, -14);
    ctx.lineTo(bx - 7 + kick, -17);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // 머리·가슴(앞쪽) + 큰 뿔
  ctx.save();
  ctx.translate(36, -40);
  ctx.rotate(charge ? 0.55 : stun ? 0.35 : 0);
  spInk(ctx, '#2a1820', () => { ctx.ellipse(6, 4, 17, 14, 0.2, 0, TAU); }, 2);
  ctx.fillStyle = 'rgba(255,160,90,0.18)';
  ctx.beginPath();
  ctx.ellipse(2, -3, 10, 4.5, 0.2, 0, TAU);
  ctx.fill();
  // 큰 뿔: 앞으로 뻗었다가 위로 휜다(돌진 때는 정면으로 겨눈다)
  spInk(ctx, '#e6c08a', () => {
    ctx.moveTo(14, 0);
    ctx.quadraticCurveTo(30, -2, 38, -18);
    ctx.quadraticCurveTo(40, -24, 37, -28);
    ctx.quadraticCurveTo(36, -18, 26, -10);
    ctx.quadraticCurveTo(20, -6, 13, -7);
    ctx.closePath();
  }, 1.8);
  ctx.fillStyle = '#fff0c8';
  ctx.beginPath();
  ctx.moveTo(18, -4); ctx.quadraticCurveTo(30, -6, 36, -20); ctx.quadraticCurveTo(30, -10, 18, -6);
  ctx.fill();
  // 작은 뿔
  spInk(ctx, '#c89a6a', () => { ctx.moveTo(0, -8); ctx.quadraticCurveTo(6, -22, 14, -22); ctx.quadraticCurveTo(8, -16, 7, -7); ctx.closePath(); }, 1.4);
  ctx.restore();
  // 딱지날개(등껍질)
  if (stun) {
    // 기절: 딱지가 양옆으로 들려 불씨 핵이 드러난다.
    const core = ctx.createRadialGradient(-4, -46, 2, -4, -44, 26);
    core.addColorStop(0, '#fffbe0');
    core.addColorStop(0.35, '#ffd060');
    core.addColorStop(0.8, '#ff6a1a');
    core.addColorStop(1, 'rgba(120,30,10,0.9)');
    spInk(ctx, core, () => { ctx.ellipse(-4, -42, 30, 22, 0, 0, TAU); }, 2);
    ctx.strokeStyle = 'rgba(255,255,230,0.8)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + phase * 0.2;
      ctx.beginPath();
      ctx.moveTo(-4 + Math.cos(a) * 6, -42 + Math.sin(a) * 4);
      ctx.lineTo(-4 + Math.cos(a) * 16, -42 + Math.sin(a) * 11);
      ctx.stroke();
    }
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(-4 + side * 6, -54);
      ctx.rotate(side * 0.9);
      spInk(ctx, '#3a2028', () => { ctx.ellipse(side * 14, -8, 30, 13, 0, 0, TAU); }, 2);
      ctx.strokeStyle = crackColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(side * -6, -8); ctx.lineTo(side * 10, -12); ctx.lineTo(side * 26, -6);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    const shell = ctx.createRadialGradient(-20, -66, 6, -6, -42, 52);
    shell.addColorStop(0, phase2 ? '#6a2e2a' : '#5a3440');
    shell.addColorStop(0.6, phase2 ? '#3a1618' : '#2e1a24');
    shell.addColorStop(1, '#120a0e');
    spInk(ctx, shell, () => {
      ctx.moveTo(-50, -26);
      ctx.quadraticCurveTo(-56, -64, -14, -74);
      ctx.quadraticCurveTo(26, -74, 34, -46);
      ctx.quadraticCurveTo(36, -22, 18, -18);
      ctx.quadraticCurveTo(-20, -12, -50, -26);
      ctx.closePath();
    }, 2.2);
    // 하이라이트
    ctx.fillStyle = 'rgba(255,200,170,0.12)';
    ctx.beginPath();
    ctx.ellipse(-18, -62, 20, 6, -0.15, 0, TAU);
    ctx.fill();
    // 딱지 이음선
    ctx.strokeStyle = '#0e070a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-48, -30); ctx.quadraticCurveTo(-8, -40, 30, -44);
    ctx.stroke();
    // 불씨 균열(맥동)
    const cracks = [
      [[-40, -48], [-30, -44], [-24, -54], [-12, -50], [-4, -60]],
      [[-22, -30], [-10, -36], [2, -30], [14, -38], [26, -32]],
      [[-6, -70], [-2, -62], [8, -64], [16, -56]],
    ];
    if (phase2) cracks.push([[-46, -34], [-36, -28], [-28, -34]], [[20, -64], [24, -54], [30, -52]], [[-30, -64], [-20, -66], [-16, -58]]);
    for (const [w, color, a] of [[5, crackColor, 0.4 * pulse], [2, '#ffd890', pulse]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.globalAlpha = Math.min(1, a + (charge ? 0.3 : 0));
      ctx.beginPath();
      for (const crack of cracks) {
        ctx.moveTo(crack[0][0], crack[0][1]);
        for (let i = 1; i < crack.length; i++) ctx.lineTo(crack[i][0], crack[i][1]);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// ── 과수원 나무: 둥근 수관 + 불씨 열매. variant 3 이상은 가장자리 숲(짙은 침엽수) ──
function drawOrchardTree(ctx, variant) {
  if (variant >= 4 && variant <= 6) {
    drawWillow(ctx, variant - 4);
    return;
  }
  if (variant >= 3) {
    spShadow(ctx, 22, 0.5);
    ctx.fillStyle = '#2a1e18';
    ctx.fillRect(-2.5, -10, 5, 10);
    // variant 7 = 나루 가장자리 침엽수(물기 어린 청록)
    const tones = variant === 7 ? ['#0f262c', '#132f36', '#173840'] : ['#12302e', '#173a36', '#1c4440'];
    for (let i = 0; i < 3; i++) {
      const y = -10 - i * 14;
      const w = 20 - i * 5;
      spInk(ctx, tones[i], () => { ctx.moveTo(-w, y); ctx.lineTo(0, y - 24); ctx.lineTo(w, y); ctx.quadraticCurveTo(0, y + 4, -w, y); }, 1.4);
    }
    return;
  }
  spShadow(ctx, 26, 0.5);
  spInk(ctx, '#4a3022', () => { ctx.moveTo(-4.5, 0); ctx.quadraticCurveTo(-2, -12, -4, -24); ctx.lineTo(4, -24); ctx.quadraticCurveTo(2, -12, 4.5, 0); ctx.closePath(); }, 1.4);
  ctx.strokeStyle = '#4a3022';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-1, -18); ctx.lineTo(-9, -28);
  ctx.moveTo(1, -20); ctx.lineTo(10, -30);
  ctx.stroke();
  const tones = [['#1f4a40', '#2b6252', '#3b7a5e'], ['#234638', '#305e48', '#43785a'], ['#1e4444', '#2a5c58', '#3a7468']][variant % 3];
  const blobs = [[-13, -34, 14], [12, -36, 14], [0, -48, 16], [-6, -40, 13], [7, -27, 11], [-10, -26, 10]];
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  for (const [x, y, r] of blobs) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }
  ctx.stroke();
  blobs.forEach(([x, y, r], i) => spEllipse(ctx, x, y, r, r * 0.95, tones[i % 2]));
  // 윗면 밝은 잎
  for (const [x, y, r] of [[-9, -42, 8], [6, -52, 9], [14, -40, 7]]) spEllipse(ctx, x, y, r, r * 0.6, tones[2]);
  ctx.fillStyle = 'rgba(190,240,200,0.14)';
  ctx.beginPath();
  ctx.ellipse(-2, -56, 9, 3.6, -0.3, 0, TAU);
  ctx.fill();
  // 불씨 열매(빛나는 주황)
  const fruit = [[-12, -36], [9, -42], [2, -30], [-16, -27], [14, -30], [-3, -50]].slice(0, 3 + (variant % 3) + 1);
  for (const [x, y] of fruit) {
    spEllipse(ctx, x, y, 3.2, 3.2, 'rgba(255,150,60,0.35)');
    spEllipse(ctx, x, y, 2.2, 2.2, '#ffa64a');
    spEllipse(ctx, x - 0.6, y - 0.7, 0.8, 0.8, '#fff0c0');
  }
}

// ── 나루 버드나무: 기운 줄기, 낮은 둥근 수관, 늘어진 가지 줄기(청록) ──
function drawWillow(ctx, k) {
  spShadow(ctx, 28, 0.5);
  spInk(ctx, '#3a3026', () => { ctx.moveTo(-5, 0); ctx.quadraticCurveTo(-1, -12, -6, -26); ctx.lineTo(2, -27); ctx.quadraticCurveTo(5, -12, 5, 0); ctx.closePath(); }, 1.4);
  const tones = [['#1b403e', '#265650', '#3a7068'], ['#1d443c', '#2a5c4e', '#3e7462'], ['#183a40', '#245050', '#36686a']][k % 3];
  const blobs = [[-15, -38, 13], [13, -40, 13], [0, -48, 15], [-5, -36, 12], [8, -32, 10]];
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  for (const [x, y, r] of blobs) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }
  ctx.stroke();
  blobs.forEach(([x, y, r], i) => spEllipse(ctx, x, y, r, r * 0.9, tones[i % 2]));
  for (const [x, y, r] of [[-8, -46, 8], [7, -52, 8], [15, -42, 6]]) spEllipse(ctx, x, y, r, r * 0.55, tones[2]);
  // 늘어진 가지: 수관 아래로 흘러내리는 가는 줄(끝을 엇갈리게 해 바람결처럼 보이게)
  ctx.lineCap = 'round';
  for (const [w, color] of [[2.4, INK], [1.2, tones[2]]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const x = -22 + i * 5.5;
      const top = -30 - (i % 2) * 4;
      const len = 14 + ((i * 5 + k * 3) % 4) * 4;
      ctx.moveTo(x, top);
      ctx.quadraticCurveTo(x + (i % 2 ? 2 : -2), top + len * 0.6, x + (i % 3) - 1, top + len);
    }
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(190,240,230,0.12)';
  ctx.beginPath();
  ctx.ellipse(-3, -57, 9, 3.4, -0.3, 0, TAU);
  ctx.fill();
}

function drawRock(ctx, variant) {
  if (variant >= 10) {
    // 나루 바위: 젖은 청회색 + 이끼 + 물기 반짝임
    spShadow(ctx, 11);
    const w = 8 + (variant % 3) * 2;
    spInk(ctx, '#46565f', () => { ctx.moveTo(-w, 0); ctx.quadraticCurveTo(-w * 1.05, -w * 0.9, -w * 0.2, -w * 1.05); ctx.quadraticCurveTo(w * 0.9, -w, w, 0); ctx.closePath(); }, 1.3);
    spEllipse(ctx, -w * 0.3, -w * 0.72, w * 0.42, w * 0.18, 'rgba(210,236,246,0.24)');
    ctx.fillStyle = '#3a5a48';
    ctx.beginPath();
    ctx.ellipse(w * 0.2, -1.5, w * 0.6, 2.2, 0, Math.PI, TAU);
    ctx.fill();
    return;
  }
  spShadow(ctx, 11);
  const w = 8 + (variant % 3) * 2;
  spInk(ctx, '#48565a', () => { ctx.moveTo(-w, 0); ctx.quadraticCurveTo(-w * 1.05, -w * 0.9, -w * 0.2, -w * 1.05); ctx.quadraticCurveTo(w * 0.9, -w, w, 0); ctx.closePath(); }, 1.3);
  spEllipse(ctx, -w * 0.3, -w * 0.7, w * 0.42, w * 0.2, 'rgba(200,230,220,0.18)');
  ctx.fillStyle = '#3a5a44';
  ctx.beginPath();
  ctx.ellipse(w * 0.3, -1.5, w * 0.5, 2, 0, Math.PI, TAU);
  ctx.fill();
}

function drawBush(ctx, variant) {
  spShadow(ctx, 14);
  if (variant >= 10) {
    // 나루 덤불: 푸른 물풀 빛, 흰 물꽃 몇 송이
    const tones = [['#1a403e', '#275852'], ['#1e443c', '#2e6050'], ['#183a42', '#265456']][variant % 3];
    const blobs = [[-7, -7, 7], [6, -7, 7], [0, -11, 8]];
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (const [x, y, r] of blobs) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }
    ctx.stroke();
    blobs.forEach(([x, y, r], i) => spEllipse(ctx, x, y, r, r * 0.9, tones[i % 2]));
    if (variant % 2 === 0) for (const [x, y] of [[-6, -9], [4, -13], [7, -6]]) spEllipse(ctx, x, y, 1.3, 1.3, '#d8ecf4');
    return;
  }
  const tones = [['#1f4a3c', '#2c624c'], ['#24483a', '#386a4c'], ['#1e4040', '#2a5a52']][variant % 3];
  const blobs = [[-7, -7, 7], [6, -7, 7], [0, -11, 8]];
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (const [x, y, r] of blobs) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }
  ctx.stroke();
  blobs.forEach(([x, y, r], i) => spEllipse(ctx, x, y, r, r * 0.9, tones[i % 2]));
  if (variant % 2 === 0) for (const [x, y] of [[-6, -9], [4, -13], [7, -6]]) spEllipse(ctx, x, y, 1.3, 1.3, variant === 0 ? '#f2a0c0' : '#f4e6a0');
}

// 반딧불 버섯: 청록 갓이 은은히 빛난다(조명 위에서 점광 추가).
function drawMushrooms(ctx) {
  for (const [x, s] of [[-5, 1], [3, 0.8], [8, 0.6]]) {
    ctx.fillStyle = '#d8cfc0';
    ctx.fillRect(x - 0.8 * s, -6 * s, 1.6 * s, 6 * s);
    spInk(ctx, '#5fe3c4', () => { ctx.ellipse(x, -6 * s, 4 * s, 2.6 * s, 0, Math.PI, TAU); ctx.closePath(); }, 0.9);
    spEllipse(ctx, x - 1 * s, -7.4 * s, 0.8 * s, 0.6 * s, '#e6fff8');
  }
}

function drawStump(ctx) {
  spShadow(ctx, 10);
  spInk(ctx, '#5a3e2a', () => { ctx.moveTo(-8, 0); ctx.lineTo(-7, -8); ctx.lineTo(7, -8); ctx.lineTo(8, 0); ctx.closePath(); }, 1.2);
  spInk(ctx, '#b08a5a', () => { ctx.ellipse(0, -8, 7, 2.6, 0, 0, TAU); }, 1);
  ctx.strokeStyle = '#7a5a3a';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.ellipse(0, -8, 3.6, 1.2, 0, 0, TAU);
  ctx.stroke();
}

function drawFence(ctx) {
  spShadow(ctx, 18, 0.3);
  for (const x of [-16, 0, 16]) spInk(ctx, '#6a4a32', () => { ctx.moveTo(x - 1.8, 0); ctx.lineTo(x - 1.8, -14); ctx.lineTo(x, -16.5); ctx.lineTo(x + 1.8, -14); ctx.lineTo(x + 1.8, 0); ctx.closePath(); }, 1);
  spInk(ctx, '#7a563a', () => { ctx.rect(-18, -12, 36, 2.6); }, 0.9);
  spInk(ctx, '#7a563a', () => { ctx.rect(-18, -6, 36, 2.6); }, 0.9);
}

function drawCrates(ctx) {
  spShadow(ctx, 14, 0.35);
  spInk(ctx, '#8a6238', () => { ctx.rect(-12, -11, 11, 11); }, 1.1);
  spInk(ctx, '#7a5430', () => { ctx.rect(-1, -9, 9, 9); }, 1.1);
  ctx.strokeStyle = '#5a3a20';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-12, -11); ctx.lineTo(-1, 0);
  ctx.moveTo(-1, -9); ctx.lineTo(8, 0);
  ctx.stroke();
  spInk(ctx, '#6a4630', () => { ctx.ellipse(11, -6, 4, 6, 0, 0, TAU); }, 1.1);
  ctx.strokeStyle = '#3a2a20';
  ctx.beginPath();
  ctx.moveTo(7.2, -8); ctx.lineTo(14.8, -8);
  ctx.moveTo(7.2, -4); ctx.lineTo(14.8, -4);
  ctx.stroke();
}

// ── 마을 집: 돌 토대, 나무 벽, 기와 지붕, 굴뚝. lit = 켜진 창 수(0~4) ──
// P = 집 색(과수원은 v0.12 그대로, 나루는 젖은 청회색 벽·어두운 지붕으로 재채색)
const HOUSE_ORCHARD = { wall: '#6a5a4a', wallLine: '#5a4c3e', base: '#55555a', baseStone: '#6a6a70', chimney: '#5a4a44', roofs: [['#a04a38', '#7a3428'], ['#2f6e6a', '#1f4e4c'], ['#8a6a2e', '#6a4e1e'], ['#6a4a7a', '#4a3258']] };
const HOUSE_FERRY = { wall: '#5a6670', wallLine: '#4a5660', base: '#4e4034', baseStone: '#625040', chimney: '#4c5256', roofs: [['#2f5e66', '#1f4248'], ['#4a5a76', '#33405a'], ['#6e4c3e', '#4c3228'], ['#3e6a5a', '#2a4a40']] };
function drawHouse(ctx, variant, lit) {
  spShadow(ctx, 38, 0.5);
  drawHouseBody(ctx, variant, lit, HOUSE_ORCHARD);
}

// ── 나루 기둥 집: 과수원 집을 재채색해 물가 기둥 위에 올리고 문 앞에 사다리를 놓는다. ──
function drawStiltHouse(ctx, variant, lit) {
  spShadow(ctx, 40, 0.5);
  for (const x of [-26, -9, 9, 26]) spInk(ctx, '#4a3a2a', () => { ctx.rect(x - 1.8, -11, 3.6, 11); }, 1);
  ctx.strokeStyle = '#3a2c20';
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-26, -9); ctx.lineTo(-9, -2); ctx.moveTo(26, -9); ctx.lineTo(9, -2);
  ctx.stroke();
  ctx.save();
  ctx.translate(0, -10);
  drawHouseBody(ctx, variant, lit, HOUSE_FERRY);
  ctx.restore();
  ctx.strokeStyle = '#5a4430';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-4.4, -10); ctx.lineTo(-5.6, 0); ctx.moveTo(4.4, -10); ctx.lineTo(5.6, 0);
  for (const y of [-7.5, -4.5, -1.5]) { ctx.moveTo(-5, y); ctx.lineTo(5, y); }
  ctx.stroke();
}

function drawHouseBody(ctx, variant, lit, P) {
  const roofs = P.roofs;
  const [roof, roofDark] = roofs[variant % roofs.length];
  spInk(ctx, P.wall, () => { ctx.rect(-30, -40, 60, 40); }, 1.6);
  ctx.fillStyle = P.wallLine;
  for (let y = -36; y < -4; y += 6) ctx.fillRect(-29, y, 58, 0.8);
  spInk(ctx, P.base, () => { ctx.rect(-31, -7, 62, 7); }, 1.2);
  ctx.fillStyle = P.baseStone;
  for (const x of [-26, -14, -2, 10, 22]) ctx.fillRect(x, -6, 7, 2.2);
  // 굴뚝
  spInk(ctx, P.chimney, () => { ctx.rect(14, -70, 8, 18); }, 1.2);
  spInk(ctx, roof, () => { ctx.moveTo(-37, -38); ctx.lineTo(0, -68); ctx.lineTo(37, -38); ctx.closePath(); }, 1.8);
  ctx.fillStyle = roofDark;
  ctx.beginPath();
  ctx.moveTo(0, -68); ctx.lineTo(37, -38); ctx.lineTo(4, -38); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 0.8;
  for (let i = 1; i < 4; i++) {
    const y = -38 - i * 7;
    const w = 37 * (1 - (i * 7) / 30);
    ctx.beginPath();
    ctx.moveTo(-w, y); ctx.lineTo(w, y);
    ctx.stroke();
  }
  // 문(빛이 새어 나옴)
  spInk(ctx, '#3a2a1e', () => { ctx.roundRect(-6, -24, 12, 24, [6, 6, 0, 0]); }, 1.2);
  if (lit > 0) {
    ctx.fillStyle = 'rgba(255,200,110,0.55)';
    ctx.fillRect(-1, -22, 2, 21);
  }
  const windows = [[-24, -34], [14, -34], [-24, -20], [14, -20]];
  windows.forEach(([x, y], i) => {
    const on = i < lit;
    if (on) {
      ctx.fillStyle = 'rgba(255,200,110,0.3)';
      ctx.fillRect(x - 2, y - 2, 14, 14);
    }
    spInk(ctx, on ? '#ffcf6a' : '#1a2428', () => { ctx.rect(x, y, 10, 9); }, 1.2);
    if (on) spEllipse(ctx, x + 3.5, y + 3, 2.4, 2, '#fff4d0');
    ctx.strokeStyle = '#3a2a1e';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x + 5, y); ctx.lineTo(x + 5, y + 9);
    ctx.moveTo(x, y + 4.5); ctx.lineTo(x + 10, y + 4.5);
    ctx.stroke();
  });
}

// ── 등대 탑 ──
function drawLighthouseTower(ctx) {
  spShadow(ctx, 38, 0.5);
  // 돌 받침
  spInk(ctx, '#6a6a66', () => { ctx.ellipse(0, -3, 30, 9, 0, 0, TAU); }, 1.6);
  const body = ctx.createLinearGradient(-22, 0, 22, 0);
  body.addColorStop(0, '#efe8d8');
  body.addColorStop(0.55, '#c8c0b0');
  body.addColorStop(1, '#8c857a');
  spInk(ctx, body, () => { ctx.moveTo(-23, -4); ctx.lineTo(-15, -98); ctx.lineTo(15, -98); ctx.lineTo(23, -4); ctx.closePath(); }, 2);
  ctx.fillStyle = '#b8443a';
  for (const [y0, y1] of [[-26, -42], [-60, -76]]) {
    const w0 = 23 - (-y0 / 98) * 8;
    const w1 = 23 - (-y1 / 98) * 8;
    ctx.beginPath();
    ctx.moveTo(-w0, y0); ctx.lineTo(-w1, y1); ctx.lineTo(w1, y1); ctx.lineTo(w0, y0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.beginPath();
  ctx.moveTo(6, -4); ctx.lineTo(4, -98); ctx.lineTo(15, -98); ctx.lineTo(23, -4);
  ctx.closePath();
  ctx.fill();
  // 작은 창 두 개(따뜻한 빛)
  spInk(ctx, '#ffcf6a', () => { ctx.roundRect(-3, -56, 6, 8, [3, 3, 0, 0]); }, 1);
  spInk(ctx, '#ffcf6a', () => { ctx.roundRect(-2.5, -88, 5, 7, [2.5, 2.5, 0, 0]); }, 1);
  // 문(안에서 빛이 새어 나온다)
  spInk(ctx, '#ffd890', () => { ctx.roundRect(-7, -20, 14, 17, [7, 7, 0, 0]); }, 1.4);
  ctx.fillStyle = '#c88a40';
  ctx.fillRect(-7, -6, 14, 3);
  // 전망대 난간
  spInk(ctx, '#3a3a40', () => { ctx.rect(-22, -103, 44, 6); }, 1.4);
  ctx.strokeStyle = '#3a3a40';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let x = -20; x <= 20; x += 5) { ctx.moveTo(x, -103); ctx.lineTo(x, -109); }
  ctx.moveTo(-21, -109); ctx.lineTo(21, -109);
  ctx.stroke();
  // 등실 유리
  const glass = ctx.createRadialGradient(0, -116, 2, 0, -116, 16);
  glass.addColorStop(0, '#ffffff');
  glass.addColorStop(0.5, '#ffe6a8');
  glass.addColorStop(1, '#f0b060');
  spInk(ctx, glass, () => { ctx.rect(-12, -126, 24, 20); }, 1.6);
  ctx.strokeStyle = '#3a3a40';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (const x of [-4, 4]) { ctx.moveTo(x, -126); ctx.lineTo(x, -106); }
  ctx.stroke();
  spInk(ctx, '#7a3430', () => { ctx.moveTo(-16, -126); ctx.quadraticCurveTo(0, -146, 16, -126); ctx.closePath(); }, 1.6);
  spEllipse(ctx, 0, -142, 2.6, 2.6, '#ffd27a');
}

// ── 돌등(보스 무대): variant 0 멀쩡, 1 금감, 2 부서짐 ──
function drawStoneLantern(ctx, variant) {
  spShadow(ctx, 15, 0.45);
  if (variant === 2) {
    for (const [x, y, r] of [[-9, -4, 7], [6, -4, 6], [0, -10, 5], [11, -8, 4], [-3, -2, 4]]) spInk(ctx, '#6a6c66', () => { ctx.ellipse(x, y, r, r * 0.7, 0.3, 0, TAU); }, 1.1);
    spEllipse(ctx, 0, -6, 4, 2, 'rgba(255,140,60,0.45)');
    return;
  }
  spInk(ctx, '#7d8079', () => { ctx.rect(-12, -6, 24, 6); }, 1.2);
  spInk(ctx, '#8a8c84', () => { ctx.rect(-5, -26, 10, 20); }, 1.2);
  spInk(ctx, '#9a9c94', () => { ctx.rect(-13, -41, 26, 15); }, 1.2);
  ctx.fillStyle = 'rgba(255,200,110,0.4)';
  ctx.fillRect(-9, -39.5, 18, 12);
  spInk(ctx, '#ffd27a', () => { ctx.rect(-6, -38, 12, 9); }, 1);
  spEllipse(ctx, 0, -33.5, 3, 3, '#fff4d0');
  spInk(ctx, '#6e716a', () => { ctx.moveTo(-17, -41); ctx.quadraticCurveTo(0, -50, 0, -54); ctx.quadraticCurveTo(0, -50, 17, -41); ctx.closePath(); }, 1.4);
  ctx.fillStyle = 'rgba(80,140,90,0.5)';
  ctx.fillRect(-12, -4, 6, 2);
  if (variant === 1) {
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-3, -26); ctx.lineTo(1, -18); ctx.lineTo(-2, -10); ctx.lineTo(2, -6);
    ctx.moveTo(8, -41); ctx.lineTo(4, -33);
    ctx.stroke();
  }
}

// 누리가 갇힌 재 우리(보스 등 위). 누리 스프라이트는 따로 그린다.
function drawCageBack(ctx) {
  spInk(ctx, 'rgba(60,30,30,0.55)', () => { ctx.roundRect(-13, -28, 26, 28, 7); }, 1.6);
}
function drawCageFront(ctx) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const x of [-9, -3, 3, 9]) { ctx.moveTo(x, -27); ctx.lineTo(x, -1); }
  ctx.stroke();
  ctx.strokeStyle = '#5a3a30';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.strokeStyle = '#ff9a4a';
  ctx.lineWidth = 0.8;
  ctx.globalAlpha = 0.7;
  ctx.stroke();
  ctx.globalAlpha = 1;
  spInk(ctx, '#4a2a24', () => { ctx.roundRect(-14, -31, 28, 5, 2); }, 1.2);
  spInk(ctx, '#4a2a24', () => { ctx.roundRect(-14, -2, 28, 4, 2); }, 1.2);
  spInk(ctx, '#4a2a24', () => { ctx.arc(0, -33, 3, Math.PI, TAU); }, 1);
}

// ── 나루 소품(v0.13) ──
// 갈대 덤불: 가는 줄기와 부들 이삭. 8프레임으로 바람에 살짝 흔들린다(f).
function drawReeds(ctx, f, variant) {
  const sway = Math.sin((f / SPRITE_FRAMES) * TAU) * 1.6;
  spShadow(ctx, 12, 0.35);
  const n = 7 + (variant % 3) * 2;
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    for (let i = pass; i < n; i += 2) {
      const x0 = -10 + (i / (n - 1)) * 20;
      const h = 21 + ((i * 7 + variant * 3) % 5) * 3.4;
      const lean = ((i % 3) - 1) * 3.2 + sway * (h / 30);
      const tone = pass === 0 ? '#3a5236' : i % 3 === 0 ? '#5e7e56' : '#4d6b4a';
      ctx.beginPath();
      ctx.moveTo(x0, 0);
      ctx.quadraticCurveTo(x0 + lean * 0.3, -h * 0.5, x0 + lean, -h);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.strokeStyle = tone;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      if (i % 3 === 0) spInk(ctx, '#6e4c30', () => { ctx.ellipse(x0 + lean, -h - 1.5, 1.5, 3.4, lean * 0.03, 0, TAU); }, 0.8);
    }
  }
  // 휘어진 넓은 잎 두 장
  for (const side of [-1, 1]) {
    spInk(ctx, '#45603f', () => { ctx.moveTo(side * 2, 0); ctx.quadraticCurveTo(side * 9, -9, side * 15 + sway, -13); ctx.quadraticCurveTo(side * 8, -6, side * 4, 0); ctx.closePath(); }, 0.9);
  }
}

// 말뚝(배 매는 기둥): 나무 기둥 + 밧줄 고리
function drawPost(ctx) {
  spShadow(ctx, 5, 0.4);
  spInk(ctx, '#5e4632', () => { ctx.roundRect(-3, -16, 6, 16, 1.5); }, 1.1);
  spInk(ctx, '#80634a', () => { ctx.ellipse(0, -16, 3, 1.3, 0, 0, TAU); }, 0.9);
  ctx.strokeStyle = '#c8a060';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, -10, 3.8, 1.5, 0, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = 'rgba(20,30,34,0.35)';
  ctx.fillRect(-3, -4, 6, 4);
}

// 그물 건조대: A자 다리 두 개 + 가로대 + 늘어진 그물과 주황 찌
function drawNetRack(ctx) {
  spShadow(ctx, 30, 0.35);
  ctx.lineCap = 'round';
  for (const x of [-24, 24]) {
    for (const lean of [-5, 5]) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(x + lean, 0); ctx.lineTo(x, -36);
      ctx.stroke();
      ctx.strokeStyle = '#6a4e34';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  spInk(ctx, '#7a5a3c', () => { ctx.rect(-30, -37, 60, 2.8); }, 1);
  // 그물: 가로대에서 처진 격자(위 → 아래로 늘어짐)
  ctx.strokeStyle = 'rgba(206,216,206,0.8)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  for (let i = 0; i <= 9; i++) {
    const x = -21 + i * 4.7;
    const sag = Math.sin((i / 9) * Math.PI) * 6;
    ctx.moveTo(x, -34); ctx.lineTo(x + 1.2, -14 + sag);
  }
  for (let j = 0; j <= 4; j++) {
    const y = -34 + j * 5;
    ctx.moveTo(-21, y);
    ctx.quadraticCurveTo(0, y + j * 1.6 + 2, 21, y);
  }
  ctx.stroke();
  for (let i = 0; i < 5; i++) spInk(ctx, i % 2 ? '#e8a03a' : '#f2d07a', () => { ctx.ellipse(-16 + i * 8, -13 + Math.sin((i / 4) * Math.PI) * 5, 1.8, 1.4, 0, 0, TAU); }, 0.7);
}

// 엎어 둔 작은 배: 판자 결과 용골, 양 끝 받침돌
function drawBoatUp(ctx, variant) {
  spShadow(ctx, 30, 0.4);
  const wood = variant ? '#66503a' : '#7a5a3c';
  const dark = variant ? '#4a3a2a' : '#5a4230';
  spInk(ctx, '#56606a', () => { ctx.ellipse(-26, -2, 5, 3.4, 0, 0, TAU); }, 1);
  spInk(ctx, '#56606a', () => { ctx.ellipse(27, -2, 5, 3.4, 0, 0, TAU); }, 1);
  // 뒤집힌 선체: 오른쪽 끝(이물)이 뾰족하게 들리고, 아래 테두리(뱃전)가 밝은 띠로 보인다.
  spInk(ctx, wood, () => { ctx.moveTo(-31, -3); ctx.quadraticCurveTo(-30, -14, -14, -17); ctx.lineTo(16, -17); ctx.quadraticCurveTo(30, -16, 37, -9); ctx.lineTo(34, -3); ctx.quadraticCurveTo(0, 1, -31, -3); ctx.closePath(); }, 1.3);
  ctx.strokeStyle = dark;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (const k of [0.35, 0.65]) { ctx.moveTo(-30 + k * 2, -3 - k * 12); ctx.quadraticCurveTo(0, -3 - k * 17 - 2, 34 - k * 4, -4 - k * 8); }
  ctx.stroke();
  ctx.strokeStyle = '#a07a50';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-29, -2.6); ctx.quadraticCurveTo(0, 0.6, 33, -3.4);
  ctx.stroke();
  ctx.strokeStyle = '#3a2a1e';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-14, -17); ctx.lineTo(16, -17); ctx.quadraticCurveTo(30, -16, 37, -9);
  ctx.stroke();
  ctx.fillStyle = 'rgba(200,220,230,0.14)';
  ctx.fillRect(-12, -16, 26, 1.6);
}

// 해오라기 둥지: 갈대 덤불 위 납작한 둥지, 안에 모아 둔 등불 4개가 켜져 있다.
function drawNest(ctx) {
  spShadow(ctx, 34, 0.45);
  ctx.lineCap = 'round';
  // 받침(마른 갈대 줄기 다발)
  for (let i = 0; i < 9; i++) {
    const x = -16 + i * 4;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x, 0); ctx.lineTo(x * 0.8 + (i % 2 ? 2 : -2), -20);
    ctx.stroke();
    ctx.strokeStyle = i % 2 ? '#7a6a42' : '#5e5236';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  // 둥지 뒤 테두리
  spInk(ctx, '#5a4630', () => { ctx.ellipse(0, -24, 30, 10, 0, Math.PI, TAU); ctx.closePath(); }, 1.4);
  // 모아 둔 등불(가운데가 가장 밝다)
  for (const [x, y, w, h] of [[-15, -36, 5.6, 6.8], [-4, -40, 6.6, 8], [8, -38, 6, 7.2], [17, -34, 5, 6]]) spLantern(ctx, x, y, w, h, 1);
  // 둥지 앞 테두리(가지·갈대가 엇갈려 엮인 그릇)
  spInk(ctx, '#6a5236', () => { ctx.ellipse(0, -23, 32, 11, 0, 0, Math.PI); ctx.lineTo(-32, -26); ctx.quadraticCurveTo(0, -18, 32, -26); ctx.closePath(); }, 1.4);
  ctx.strokeStyle = '#8a7048';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const x = -28 + i * 8;
    ctx.moveTo(x, -24 + Math.abs(x) * 0.08); ctx.quadraticCurveTo(x + 4, -18, x + 9, -21 + Math.abs(x) * 0.05);
  }
  ctx.stroke();
  ctx.strokeStyle = '#3e3020';
  ctx.beginPath();
  for (const [x0, y0, x1, y1] of [[-34, -27, -22, -19], [30, -29, 36, -22], [-8, -14, 10, -15]]) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
  ctx.stroke();
}

// 다리 등불 기둥: variant 0 = 돌다리(돌 받침 + 쇠기둥 + 등갓), 1 = 배다리(나무 장대 + 매단 종이 등롱)
function drawLampPost(ctx, variant, lit) {
  spShadow(ctx, 7, 0.4);
  const on = lit === undefined ? 1 : lit;
  if (variant === 0) {
    spInk(ctx, '#5f666c', () => { ctx.rect(-6, -8, 12, 8); }, 1.1);
    spInk(ctx, '#737b82', () => { ctx.rect(-7, -10, 14, 2.6); }, 1);
    spInk(ctx, '#2e3236', () => { ctx.rect(-1.4, -42, 2.8, 32); }, 1);
    spLantern(ctx, 0, -52, 8, 10, on);
    spInk(ctx, '#2e3236', () => { ctx.moveTo(-6, -53); ctx.lineTo(0, -58); ctx.lineTo(6, -53); ctx.closePath(); }, 1);
    return;
  }
  spInk(ctx, '#6a4e34', () => { ctx.rect(-1.6, -50, 3.2, 50); }, 1);
  spInk(ctx, '#6a4e34', () => { ctx.rect(-1, -50, 13, 2.2); }, 0.9);
  ctx.strokeStyle = '#3a2a1e';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(10, -48); ctx.lineTo(10, -45);
  ctx.stroke();
  if (on > 0) {
    const halo = ctx.createRadialGradient(10, -39, 0, 10, -39, 12);
    halo.addColorStop(0, `rgba(255,214,140,${0.55 * on})`);
    halo.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(-2, -51, 24, 24);
  }
  spInk(ctx, on > 0 ? '#f2b84a' : '#5a5048', () => { ctx.ellipse(10, -39, 5.6, 6.4, 0, 0, TAU); }, 1);
  if (on > 0) spEllipse(ctx, 10, -38.4, 3, 3.6, '#fff2c8');
  ctx.strokeStyle = 'rgba(90,50,20,0.45)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.ellipse(10, -39, 2.6, 6.2, 0, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = '#3a2a1e';
  ctx.fillRect(7.6, -46, 4.8, 1.6);
  ctx.fillRect(8.2, -33, 3.6, 1.4);
}

// 배다리 나룻배(위에서 본 작은 배, 가로로 길다). 원점은 배 한가운데.
function drawPontoonBoat(ctx, variant) {
  const tones = [['#6a4a30', '#3a2a1c', '#8c6c48'], ['#5e4430', '#33251a', '#80623f'], ['#70503a', '#3e2c20', '#926e4c'], ['#644832', '#382818', '#86663f']][variant % 4];
  spInk(ctx, tones[0], () => { ctx.moveTo(-52, 0); ctx.quadraticCurveTo(-42, -14, 0, -14); ctx.quadraticCurveTo(42, -14, 52, 0); ctx.quadraticCurveTo(42, 14, 0, 14); ctx.quadraticCurveTo(-42, 14, -52, 0); ctx.closePath(); }, 1.4);
  ctx.fillStyle = tones[1];
  ctx.beginPath();
  ctx.moveTo(-45, 0); ctx.quadraticCurveTo(-36, -10, 0, -10); ctx.quadraticCurveTo(36, -10, 45, 0); ctx.quadraticCurveTo(36, 10, 0, 10); ctx.quadraticCurveTo(-36, 10, -45, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(14,40,50,0.4)';
  ctx.beginPath();
  ctx.ellipse(-4, 2, 30, 6, 0, 0, TAU);
  ctx.fill();
  for (const x of [-26, 24]) spInk(ctx, tones[2], () => { ctx.rect(x - 2.6, -10, 5.2, 20); }, 0.9);
  ctx.strokeStyle = tones[2];
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-46, -3); ctx.quadraticCurveTo(-36, -12.4, 0, -12.4); ctx.quadraticCurveTo(36, -12.4, 46, -3);
  ctx.stroke();
}

function lookOf(opts) {
  if (opts.named && NAMED_LOOKS[opts.named]) return NAMED_LOOKS[opts.named];
  return VILLAGER_LOOKS[(opts.variant || 0) % VILLAGER_LOOKS.length];
}

// 종류 → 그리기 함수와 캔버스 크기(월드 단위, 아트 배율 포함). foot은 캔버스 위쪽에서 발밑까지 거리.
const SPEC = {
  // variant 0 피오, 1 피오+목도리, 2 다올(보라 망토), 3 다올+목도리(v0.17 새 캐릭터: 같은 몸에 보라 팔레트)
  pio: { w: 62, h: 70, foot: 66, art: 1.15, draw: (ctx, f, o) => withPioPalette(o.variant >= 2 ? WEAVER_CLOAK : spLookCape(o.look) ? STAR_CLOAK : null, () => drawPio(ctx, f, o.moving, o.pose, o.variant === 1 || o.variant === 3, o.look)) },
  villager: { w: 34, h: 44, foot: 40, art: 1.1, draw: (ctx, f, o) => drawPerson(ctx, f, o.moving, lookOf(o), o.pose || 'walk', o.lit) },
  kid: { w: 34, h: 44, foot: 40, art: 1.1, draw: (ctx, f, o) => drawKid(ctx, f, o.moving, o.variant || 0, o.pose || 'walk', o.lit) },
  cannon: { w: 44, h: 18, foot: 9, art: 1, static: true, draw: (ctx, f, o) => drawCannonBarrel(ctx, o.variant || 0) },
  // v0.18 도담(설치 캐릭터): 이름 있는 주민 도담을 약 1.3배(아트 1.45, 망치 1.25배)로. variant 1 = 망치 휘두르는 중(등 망치 없음).
  // 쓰러지면(pose crouch) 발치 등불이 꺼진다.
  dodam: { w: 86, h: 76, foot: 66, art: 1.45, draw: (ctx, f, o) => drawPerson(ctx, f, o.moving, o.look === 'A' ? (o.variant === 1 ? DODAM_SWING_ARMOR : DODAM_HERO_ARMOR) : o.variant === 1 ? DODAM_SWING : DODAM_HERO, o.pose || 'walk', o.pose !== 'crouch') },
  turretBase: { w: 30, h: 24, foot: 18, art: 1, static: true, draw: ctx => drawTurretBase(ctx) },
  mineEgg: { w: 18, h: 20, foot: 16, art: 1, static: true, draw: (ctx, f, o) => drawMineEgg(ctx, o.variant === 1) },
  totem: { w: 30, h: 44, foot: 40, art: 1, static: true, draw: ctx => drawTotemPole(ctx) },
  smithHammer: { w: 24, h: 46, foot: 41, art: 1.8, static: true, draw: ctx => drawSmithHammer(ctx) },
  marketPole: { w: 24, h: 56, foot: 50, art: 1, static: true, draw: (ctx, f, o) => drawMarketPole(ctx, o.variant || 0) },
  moth: { w: 44, h: 46, foot: 42, art: 1.05, draw: (ctx, f, o) => drawAshMoth(ctx, f, o.skin) },
  biter: { w: 66, h: 40, foot: 34, art: 1.05, draw: (ctx, f, o) => drawBiter(ctx, f, o.variant || 0, o.skin) },
  lump: { w: 62, h: 70, foot: 62, art: 1.15, draw: (ctx, f, o) => drawLump(ctx, f, o.variant || 0, o.skin) },
  boss: { w: 170, h: 120, foot: 104, art: 1.1, draw: (ctx, f, o) => drawBeetleBoss(ctx, f, (o.variant || 0) % 10, (o.variant || 0) >= 10) },
  tree: { w: 70, h: 82, foot: 76, art: 1.1, static: true, draw: (ctx, f, o) => drawOrchardTree(ctx, o.variant || 0) },
  rock: { w: 30, h: 26, foot: 22, art: 1, static: true, draw: (ctx, f, o) => drawRock(ctx, o.variant || 0) },
  bush: { w: 36, h: 30, foot: 26, art: 1, static: true, draw: (ctx, f, o) => drawBush(ctx, o.variant || 0) },
  mushroom: { w: 24, h: 16, foot: 13, art: 1, static: true, draw: ctx => drawMushrooms(ctx) },
  stump: { w: 24, h: 18, foot: 14, art: 1, static: true, draw: ctx => drawStump(ctx) },
  crates: { w: 36, h: 22, foot: 18, art: 1, static: true, draw: ctx => drawCrates(ctx) },
  fence: { w: 42, h: 24, foot: 20, art: 1, static: true, draw: ctx => drawFence(ctx) },
  house: { w: 84, h: 82, foot: 76, art: 1.05, static: true, draw: (ctx, f, o) => drawHouse(ctx, o.variant || 0, o.lit || 0) },
  tower: { w: 84, h: 160, foot: 154, art: 1, static: true, draw: ctx => drawLighthouseTower(ctx) },
  stone: { w: 40, h: 60, foot: 55, art: 1, static: true, draw: (ctx, f, o) => drawStoneLantern(ctx, o.variant || 0) },
  cageBack: { w: 34, h: 40, foot: 36, art: 1, static: true, draw: ctx => drawCageBack(ctx) },
  cageFront: { w: 34, h: 42, foot: 36, art: 1, static: true, draw: ctx => drawCageFront(ctx) },
  // 나루(v0.13)
  fhouse: { w: 88, h: 96, foot: 86, art: 1.05, static: true, draw: (ctx, f, o) => drawStiltHouse(ctx, o.variant || 0, o.lit || 0) },
  reeds: { w: 40, h: 48, foot: 42, art: 1, draw: (ctx, f, o) => drawReeds(ctx, f, o.variant || 0) },
  post: { w: 14, h: 24, foot: 20, art: 1, static: true, draw: ctx => drawPost(ctx) },
  netRack: { w: 72, h: 48, foot: 42, art: 1, static: true, draw: ctx => drawNetRack(ctx) },
  boatUp: { w: 76, h: 30, foot: 24, art: 1, static: true, draw: (ctx, f, o) => drawBoatUp(ctx, o.variant || 0) },
  nest: { w: 84, h: 66, foot: 50, art: 1.15, static: true, draw: ctx => drawNest(ctx) },
  lamp: { w: 36, h: 66, foot: 60, art: 1, static: true, draw: (ctx, f, o) => drawLampPost(ctx, o.variant || 0, o.lit) },
  pboat: { w: 112, h: 34, foot: 17, art: 1, static: true, draw: (ctx, f, o) => drawPontoonBoat(ctx, o.variant || 0) },
};

export function createSprites() {
  let cache = new Map();
  // 배율이 바뀌기 직전의 캐시. 새 배율 그림이 다 구워질 때까지(굽기 예산을 넘는 프레임에서) 대신 그려 끊김을 막는다.
  let stale = null;
  let staleFrames = 0;
  let pixelScale = 2;
  // 이번 프레임에 즉석으로 굽느라 쓴 시간(ms). 예산을 넘으면 옛 배율 그림으로 버티고 나머지는 대기열로 미룬다.
  let spentMs = 0;
  const BUILD_BUDGET_MS = 3;
  // 계측: 그리는 중에 즉석으로 구운 수(이번 프레임·누적 최대). 미리 굽기가 잘 되면 판 중에는 거의 0이다.
  let frameBuilds = 0;
  let peakBuilds = 0;
  let demandBuilds = 0;
  // 미리 굽기 대기열: [kind, frame, opts] 또는 함수(다른 모듈의 캐시 굽기). 프레임마다 정해진 시간만큼 처리한다.
  const queue = [];
  const queued = new Set();

  function build(kind, spec, frame, opts, flip) {
    const sprite = document.createElement('canvas');
    sprite.width = Math.ceil(spec.w * pixelScale);
    sprite.height = Math.ceil(spec.h * pixelScale);
    const sctx = sprite.getContext('2d');
    sctx.scale(pixelScale, pixelScale);
    sctx.translate(spec.w / 2, spec.foot);
    if (flip) sctx.scale(-1, 1);
    sctx.scale(spec.art, spec.art);
    spec.draw(sctx, frame, opts);
    if (opts.white) {
      // 피격 섬광용 흰 실루엣: 그린 모양 안쪽만 흰색으로 덮는다.
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.globalCompositeOperation = 'source-in';
      sctx.fillStyle = '#fff8ec';
      sctx.fillRect(0, 0, sprite.width, sprite.height);
    }
    return sprite;
  }

  function keyOf(kind, frame, o, lit, flip) {
    // 이름 있는 주민은 외형이 이름으로 정해져 variant를 쓰지 않는다: 키에서 빼야 미리 구운 그림이 그대로 맞는다.
    const variant = kind === 'villager' && o.named ? 0 : o.variant || 0;
    // v0.22 look = 주인공 외형 열쇠(무기마다 큰 모습, signatureFx.lookKey). 같은 열쇠면 같은 그림이라 캐시를 같이 쓴다
    return `${kind}|${frame}|${o.moving ? 1 : 0}|${variant}|${lit}|${o.named || ''}|${o.pose || ''}|${flip}|${o.white ? 1 : 0}|${o.skin || ''}|${o.look || ''}`;
  }

  function buildOpts(o, lit) {
    return { moving: !!o.moving, variant: o.variant || 0, lit, named: o.named || null, pose: o.pose || null, white: !!o.white, skin: o.skin || null, look: o.look || '' };
  }

  // 미리 굽기 하나: 이미 있으면 건너뛴다.
  function warm(kind, frame, o) {
    const spec = SPEC[kind];
    if (!spec) return;
    const lit = typeof o.lit === 'number' ? o.lit : o.lit ? 1 : 0;
    const flip = o.flip ? 1 : 0;
    const f = spec.static ? 0 : frame % SPRITE_FRAMES;
    const key = keyOf(kind, f, o, lit, flip);
    if (cache.has(key)) return;
    cache.set(key, build(kind, spec, f, buildOpts(o, lit), flip));
  }

  return {
    setScale(scale) {
      const rounded = Math.round(scale * 4) / 4;
      if (rounded !== pixelScale) {
        pixelScale = rounded;
        // 바로 비우지 않고 옛 그림을 잠시 남긴다(배율이 내려가는 순간은 이미 프레임이 밀리는 때라 한꺼번에 다시 굽지 않는다).
        if (cache.size) stale = cache;
        staleFrames = 0;
        cache = new Map();
      }
    },
    // 프레임 시작: 즉석 굽기 예산을 되돌리고, 오래된 옛 배율 캐시를 버린다.
    beginFrame() {
      if (frameBuilds > peakBuilds) peakBuilds = frameBuilds;
      frameBuilds = 0;
      spentMs = 0;
      if (stale && ++staleFrames > 240) stale = null;
    },
    // 카메라 변환이 적용된 ctx에 그린다. time은 초, flip은 좌우 반전(캐시에 구움), scale은 추가 배율.
    // pose(사람): walk|idle|crouch|cheer|down, named: 이름 있는 주민 외형, skin: 적 팔레트(나루 mist·reed·mud)
    draw(ctx, kind, x, y, opts) {
      const spec = SPEC[kind];
      if (!spec) return;
      const o = opts || {};
      const frame = spec.static ? 0 : Math.floor((o.time || 0) * (o.frameRate || 9)) % SPRITE_FRAMES;
      const lit = typeof o.lit === 'number' ? o.lit : o.lit ? 1 : 0;
      const flip = o.flip ? 1 : 0;
      const key = keyOf(kind, frame, o, lit, flip);
      let sprite = cache.get(key);
      if (!sprite) {
        const old = stale && spentMs > BUILD_BUDGET_MS ? stale.get(key) : null;
        if (old) {
          sprite = old;
          if (!queued.has(key)) {
            queued.add(key);
            queue.push([kind, frame, { ...o, lit }, key]);
          }
        } else {
          const t0 = performance.now();
          sprite = build(kind, spec, frame, buildOpts(o, lit), flip);
          cache.set(key, sprite);
          spentMs += performance.now() - t0;
          frameBuilds++;
          demandBuilds++;
        }
      }
      const scale = o.scale || 1;
      const alpha = o.alpha ?? 1;
      if (alpha <= 0) return;
      if (alpha !== 1) ctx.globalAlpha = alpha;
      const w = spec.w * scale;
      const h = spec.h * scale;
      ctx.drawImage(sprite, x - w / 2, y - spec.foot * scale, w, h);
      if (alpha !== 1) ctx.globalAlpha = 1;
    },
    // 미리 굽기 예약: 스프라이트 한 장(kind, frame, opts) 또는 함수 하나
    prewarm(kind, frame = 0, opts = {}) {
      if (typeof kind === 'function') queue.push(kind);
      else queue.push([kind, frame, opts, null]);
    },
    // 대기열을 ms만큼만 처리한다(판 시작 직후 가벼운 프레임들에 나눠 굽는다).
    pump(ms) {
      if (!queue.length) return 0;
      const end = performance.now() + ms;
      let done = 0;
      while (queue.length && (done === 0 || performance.now() < end)) {
        const job = queue.shift();
        if (typeof job === 'function') job();
        else {
          warm(job[0], job[1], job[2]);
          if (job[3]) queued.delete(job[3]);
        }
        done++;
      }
      return done;
    },
    clearQueue() { queue.length = 0; queued.clear(); },
    pending: () => queue.length,
    size: () => cache.size,
    // 계측(성능 프로브용): 판 시작 뒤 즉석 굽기 누적·한 프레임 최대. resetCounters로 구간을 나눈다.
    counters: () => ({ demand: demandBuilds, peak: Math.max(peakBuilds, frameBuilds) }),
    resetCounters() { demandBuilds = 0; peakBuilds = 0; frameBuilds = 0; },
  };
}

// v0.19 우두머리(1.6배)를 늘려 그리면 흐려진다: bestiaryFx가 같은 그리기 함수로 큰 해상도 그림을 따로 굽도록 정의만 읽게 한다.
export function spriteSpec(kind) {
  return SPEC[kind] || null;
}
