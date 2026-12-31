// v0.33 갯마을 보스 셋의 그림(설계 docs/design/afterlight-v033-road-and-bosses.md §5). 붓 · 굽기 · 단계 빛깔은 bossArt.js를 그대로 쓴다.
// 공통 문법도 같다: 정면을 보는 큰 몸 + 훔쳐 간 등대 불이 속에서 비친다. 불이 있는 자리가 곧 그 보스가 커진 까닭이다.
//   무쇠집게 = 불을 집은 집게 하나만 엄청나게 커졌다 · 대왕문어 = 삼킨 불이 머리에 등롱처럼 켜졌다 · 이무기 = 불을 여의주로 삼아 감고 있다
// 기준 크기(1배)는 판정 반지름(56 · 60 · 64). 원점은 발밑 가운데, 위가 음수. 다리 · 집게 · 긴 몸은 매 프레임 그린다.
import { TAU, lerp } from '../core/math.js';
import { BA_KIT, baRegister } from './bossArt.js';

const { withSkin: sbSkin, INK, tone: sbTone, ink: saInkIt, linear: saLinear, radial: saRadial, spike: saSpikeIt, limb: saLimb, hash: saHash, stepAt: saStepAt, draw: saDraw } = BA_KIT;

// ───────────────────────── 무쇠집게 ─────────────────────────
// 넓은 등딱지 + 뿔 달린 자루눈 + 따개비. 집게 하나가 몸보다 크고, 그 손바닥 속에서 불이 탄다
const SB_CRAB_BODY = p => {
  p.moveTo(0, -128);
  p.bezierCurveTo(34, -131, 60, -124, 78, -108);
  p.lineTo(98, -106);
  p.lineTo(88, -92);
  p.lineTo(100, -82);
  p.lineTo(86, -76);
  p.bezierCurveTo(82, -56, 60, -38, 30, -33);
  p.quadraticCurveTo(0, -28, -30, -33);
  p.bezierCurveTo(-60, -38, -82, -56, -86, -76);
  p.lineTo(-100, -82);
  p.lineTo(-88, -92);
  p.lineTo(-98, -106);
  p.lineTo(-78, -108);
  p.bezierCurveTo(-60, -124, -34, -131, 0, -128);
  p.closePath();
};
const SB_CRAB_CRACKS = Object.freeze([
  [[-60, -118], [-52, -108], [-56, -98], [-44, -90]],
  [[12, -127], [8, -116], [18, -108], [12, -97]],
  [[-22, -126], [-26, -117], [-18, -110]],
  [[68, -112], [58, -104], [62, -94]],
]);
function sbCracks(g, cracks, color, width) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.beginPath();
  for (const crack of cracks) {
    g.moveTo(crack[0][0], crack[0][1]);
    for (let i = 1; i < crack.length; i++) g.lineTo(crack[i][0], crack[i][1]);
  }
  g.stroke();
}
function sbBarnacle(g, x, y, r) {
  saInkIt(g, saRadial(g, x - r * 0.4, y - r * 0.8, 0.5, x, y, r * 1.3, [[0, '#f4efe0'], [0.6, '#b9ad9a'], [1, '#6a5e58']]), p => {
    p.moveTo(x - r, y + r * 0.35);
    p.quadraticCurveTo(x - r * 0.8, y - r * 0.9, x - r * 0.42, y - r * 0.95);
    p.lineTo(x + r * 0.42, y - r * 0.95);
    p.quadraticCurveTo(x + r * 0.8, y - r * 0.9, x + r, y + r * 0.35);
    p.quadraticCurveTo(x, y + r * 0.8, x - r, y + r * 0.35);
    p.closePath();
  }, 1.6);
  g.fillStyle = '#2a1c1e';
  g.beginPath();
  g.ellipse(x, y - r * 0.86, r * 0.42, r * 0.2, 0, 0, TAU);
  g.fill();
}
function sbCrabShell(g, hot) {
  // 등딱지: 윗면은 달빛을 받고, 앞면은 그늘이다
  saInkIt(g, saRadial(g, -26, -122, 6, 0, -84, 104, [[0, hot ? '#c98a5e' : '#b08c62'], [0.34, hot ? '#8a4a34' : '#775338'], [0.72, '#3a2420'], [1, '#170d10']]), SB_CRAB_BODY, 3.2);
  g.save();
  g.beginPath();
  SB_CRAB_BODY(g);
  g.clip();
  // 앞면(그늘)
  g.fillStyle = saLinear(g, 0, -92, 0, -30, [[0, 'rgba(30,14,16,0.92)'], [0.5, 'rgba(46,24,22,0.86)'], [1, 'rgba(12,6,10,0.95)']]);
  g.beginPath();
  g.moveTo(-104, -84);
  g.quadraticCurveTo(-60, -98, -36, -88);
  g.quadraticCurveTo(0, -78, 36, -88);
  g.quadraticCurveTo(60, -98, 104, -84);
  g.lineTo(104, -20);
  g.lineTo(-104, -20);
  g.closePath();
  g.fill();
  // 등의 골(H 모양)과 혹
  g.strokeStyle = 'rgba(24,10,12,0.55)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-24, -128);
  g.quadraticCurveTo(-34, -112, -22, -98);
  g.moveTo(24, -128);
  g.quadraticCurveTo(34, -112, 22, -98);
  g.moveTo(-28, -112);
  g.quadraticCurveTo(0, -104, 28, -112);
  g.stroke();
  for (let i = 0; i < 26; i++) {
    const x = -78 + saHash(i, 1) * 156;
    const y = -124 + saHash(i, 2) * 30 + (Math.abs(x) / 80) * 10;
    const r = 1.6 + saHash(i, 3) * 2.6;
    g.fillStyle = 'rgba(255,226,178,0.3)';
    g.beginPath();
    g.arc(x - r * 0.3, y - r * 0.3, r, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(20,8,10,0.4)';
    g.beginPath();
    g.arc(x + r * 0.4, y + r * 0.5, r * 0.8, 0, TAU);
    g.fill();
  }
  g.restore();
  // 앞 테두리의 이빨(금빛 뼈)
  for (let i = 0; i < 9; i++) {
    const k = (i - 4) / 4;
    if (Math.abs(k) < 0.02) continue;
    const x = k * 82;
    const y = -88 + Math.abs(Math.abs(k) - 0.55) * 12;
    saSpikeIt(g, x, y, Math.PI / 2 - k * 0.7, 15 + 5 * Math.abs(k), 6.4, 0, ['#6a3a1c', '#d79a52', '#fff0c4'], 2);
  }
  // 윗면 반사
  g.strokeStyle = 'rgba(255,232,196,0.55)';
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-70, -111);
  g.quadraticCurveTo(-46, -124, -12, -124);
  g.stroke();
  sbBarnacle(g, -66, -100, 8);
  sbBarnacle(g, -52, -106, 6);
  sbBarnacle(g, -58, -94, 5);
  sbBarnacle(g, 48, -114, 7);
  sbBarnacle(g, 60, -108, 5);
  if (hot) {
    sbCracks(g, SB_CRAB_CRACKS, '#140606', 6.4);
    sbCracks(g, SB_CRAB_CRACKS, '#ff8a2a', 2.8);
  }
}
// 얼굴: 입덮개 두 장과 수염, 자루눈 구멍. open이면 입이 벌어져 거품이 인다
function sbCrabFace(g, open) {
  g.fillStyle = '#0a0408';
  g.beginPath();
  g.ellipse(0, -56, 30, 21, 0, 0, TAU);
  g.fill();
  if (open) {
    for (let i = 0; i < 15; i++) {
      const x = -22 + saHash(i, 5) * 44;
      const y = -62 + saHash(i, 6) * 26;
      const r = 3 + saHash(i, 7) * 4.6;
      saInkIt(g, 'rgba(214,240,255,0.9)', p => p.arc(x, y, r, 0, TAU), 1.2);
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(x - r * 0.3, y - r * 0.35, r * 0.3, 0, TAU);
      g.fill();
    }
  }
  for (const side of [-1, 1]) {
    const o = open * 11;
    saInkIt(g, saLinear(g, 0, -78, 0, -34, [[0, '#b27a4e'], [0.5, '#6e4230'], [1, '#2e1818']]), p => {
      p.moveTo(side * (2 + o), -74);
      p.quadraticCurveTo(side * (22 + o), -80, side * (27 + o), -64);
      p.quadraticCurveTo(side * (26 + o), -44, side * (12 + o), -36);
      p.lineTo(side * (3 + o), -40);
      p.closePath();
    }, 2.4);
    g.strokeStyle = 'rgba(255,220,170,0.4)';
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(side * (7 + o), -70);
    g.quadraticCurveTo(side * (19 + o), -72, side * (21 + o), -60);
    g.stroke();
    g.strokeStyle = '#d9a86a';
    g.lineWidth = 1.5;
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      g.moveTo(side * (3 + o), -68 + i * 6);
      g.lineTo(side * (o - 1.5), -65 + i * 6);
    }
    g.stroke();
  }
}
// 자루눈 하나(뿌리가 원점). 눈알 위에 뿔이 솟았다
function sbCrabEye(g, side) {
  saInkIt(g, saLinear(g, -6, 0, 6, 0, [[0, '#a5734a'], [1, '#43261f']]), p => {
    p.moveTo(-6, 4);
    p.quadraticCurveTo(-4, -20, -5, -36);
    p.lineTo(5, -36);
    p.quadraticCurveTo(4, -20, 6, 4);
    p.closePath();
  }, 2.2);
  saSpikeIt(g, side * 1, -54, -Math.PI / 2 + side * 0.25, 22, 5, side * 3, ['#6a3a1c', '#d79a52', '#fff0c4'], 1.8);
  saInkIt(g, saRadial(g, -3, -52, 1, 0, -46, 14, [[0, '#7a3a2a'], [1, '#1c0a10']]), p => p.ellipse(0, -46, 10.5, 12.5, 0, 0, TAU), 2.4);
  // 눈꺼풀(안쪽으로 눌러 쏘아본다)
  g.fillStyle = '#0a0306';
  g.beginPath();
  g.ellipse(0, -45, 7.6, 8.4, 0, 0, TAU);
  g.fill();
}
function sbCrabEyeGlow(g, side) {
  g.save();
  g.beginPath();
  g.moveTo(side * -9, -44);
  g.lineTo(side * 9, -54);
  g.lineTo(side * 12, -32);
  g.lineTo(side * -10, -32);
  g.closePath();
  g.clip();
  g.fillStyle = saRadial(g, 0, -44, 0.5, 0, -45, 8.6, [[0, '#fffbe0'], [0.4, '#ffd070'], [0.8, '#ff7a1e'], [1, 'rgba(220,60,0,0)']]);
  g.beginPath();
  g.ellipse(0, -45, 7.8, 8.6, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#3a0c04';
  g.fillRect(-1.5, -50, 3, 11);
  g.restore();
}
// 큰 집게. 원점 = 손목, 위(-y)로 뻗는다. 손바닥과 고정 손가락이 한 장, 움직이는 손가락이 한 장(축 -30, -66)
const SB_CLAW_PALM = p => {
  p.moveTo(-15, 5);
  p.bezierCurveTo(-34, -8, -50, -34, -45, -64);
  p.quadraticCurveTo(-34, -74, -20, -70);
  p.quadraticCurveTo(-6, -64, 4, -72);
  // 안쪽 이빨(고정 손가락)
  p.lineTo(8, -84);
  p.lineTo(14, -80);
  p.lineTo(13, -98);
  p.lineTo(20, -95);
  p.lineTo(17, -113);
  p.lineTo(23, -112);
  p.quadraticCurveTo(20, -132, 6, -150);
  p.quadraticCurveTo(38, -136, 45, -102);
  p.bezierCurveTo(52, -68, 44, -20, 15, 5);
  p.quadraticCurveTo(0, 12, -15, 5);
  p.closePath();
};
// 손바닥 껍질이 갈라진 틈(불꽃 모양)으로 속의 불이 보인다
const SB_CLAW_FLAME = p => {
  p.moveTo(4, -70);
  p.quadraticCurveTo(10, -58, 8, -50);
  p.quadraticCurveTo(15, -52, 17, -60);
  p.quadraticCurveTo(25, -44, 19, -30);
  p.quadraticCurveTo(12, -18, -1, -18);
  p.quadraticCurveTo(-15, -18, -20, -31);
  p.quadraticCurveTo(-23, -44, -14, -54);
  p.quadraticCurveTo(-12, -47, -7, -46);
  p.quadraticCurveTo(-9, -58, 4, -70);
  p.closePath();
};
const SB_CLAW_CRACKS = Object.freeze([
  [[18, -34], [28, -38], [30, -50], [40, -56]],
  [[-18, -38], [-30, -40], [-34, -52]],
  [[10, -20], [18, -12], [16, -4]],
  [[16, -60], [26, -72], [24, -84], [34, -94]],
]);
function sbClawPalm(g) {
  saInkIt(g, saRadial(g, -20, -62, 6, 2, -56, 98, [[0, '#fff6da'], [0.3, '#f0cf94'], [0.62, '#c07a48'], [1, '#54261c']]), SB_CLAW_PALM, 3.4);
  // 껍질의 혹
  for (let i = 0; i < 20; i++) {
    const x = -38 + saHash(i, 11) * 76;
    const y = -8 - saHash(i, 12) * 112;
    if (y < -70 && x < 16) continue;
    if (Math.abs(x) < 24 && y > -72 && y < -14) continue;
    const r = 1.8 + saHash(i, 13) * 2.4;
    g.fillStyle = 'rgba(255,248,220,0.55)';
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(96,40,24,0.35)';
    g.beginPath();
    g.arc(x + r * 0.6, y + r * 0.7, r * 0.8, 0, TAU);
    g.fill();
  }
  // 바깥 등의 톱니
  for (let i = 0; i < 6; i++) {
    const k = i / 5;
    const x = lerp(30, 45, Math.sin(k * Math.PI * 0.8));
    const y = lerp(-14, -112, k);
    saSpikeIt(g, x, y, -0.25 - k * 0.5, 13 - 3 * k, 5.6, 0, ['#8a4a28', '#e0a860', '#fff2cc'], 1.8);
  }
  // 왼쪽 가장자리의 빛
  g.strokeStyle = 'rgba(255,255,240,0.7)';
  g.lineWidth = 3.4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-26, -8);
  g.quadraticCurveTo(-42, -32, -39, -58);
  g.stroke();
  // 속이 비치는 틈
  g.beginPath();
  SB_CLAW_FLAME(g);
  g.fillStyle = saRadial(g, 0, -34, 2, 0, -38, 34, [[0, '#fff2b0'], [0.35, '#ffb040'], [0.75, '#d2480f'], [1, '#4a1006']]);
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = '#2a0c0a';
  g.stroke();
  sbCracks(g, SB_CLAW_CRACKS, '#3a120c', 5);
  sbCracks(g, SB_CLAW_CRACKS, '#ff9a3a', 2.2);
}
const SB_CLAW_FINGER = p => {
  p.moveTo(-45, -62);
  p.bezierCurveTo(-58, -92, -50, -136, -6, -162);
  p.quadraticCurveTo(-20, -138, -20, -122);
  p.lineTo(-14, -117);
  p.lineTo(-22, -108);
  p.lineTo(-13, -101);
  p.lineTo(-21, -92);
  p.lineTo(-10, -85);
  p.lineTo(-14, -66);
  p.quadraticCurveTo(-28, -54, -45, -62);
  p.closePath();
};
function sbClawFinger(g) {
  saInkIt(g, saLinear(g, -52, -110, -10, -90, [[0, '#fff6da'], [0.4, '#eec48a'], [0.8, '#a65e38'], [1, '#54261c']]), SB_CLAW_FINGER, 3.2);
  g.strokeStyle = 'rgba(255,255,240,0.75)';
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-45, -80);
  g.quadraticCurveTo(-48, -112, -26, -138);
  g.stroke();
  g.fillStyle = 'rgba(96,40,24,0.4)';
  for (const [x, y] of [[-34, -86], [-38, -104], [-30, -120]]) {
    g.beginPath();
    g.arc(x, y, 3, 0, TAU);
    g.fill();
  }
  saInkIt(g, '#6a3420', p => p.arc(-30, -67, 8, 0, TAU), 2.2);
  g.fillStyle = '#e8b878';
  g.beginPath();
  g.arc(-32, -69, 3.6, 0, TAU);
  g.fill();
}
function sbClawGlow(g, hot) {
  g.beginPath();
  SB_CLAW_FLAME(g);
  g.fillStyle = saRadial(g, 0, -33, 1, 0, -38, 38, hot
    ? [[0, 'rgba(255,252,226,1)'], [0.35, 'rgba(255,196,86,0.95)'], [0.8, 'rgba(255,84,20,0.7)'], [1, 'rgba(200,30,0,0.2)']]
    : [[0, 'rgba(255,242,194,0.95)'], [0.4, 'rgba(255,170,60,0.8)'], [1, 'rgba(210,70,20,0.2)']]);
  g.fill();
  sbCracks(g, SB_CLAW_CRACKS, hot ? 'rgba(255,90,30,0.65)' : 'rgba(255,130,50,0.4)', 5);
  sbCracks(g, SB_CLAW_CRACKS, 'rgba(255,220,150,0.95)', 1.5);
  // 두 손가락 사이로 새는 빛
  g.save();
  g.translate(-4, -90);
  g.scale(0.52, 1);
  g.fillStyle = saRadial(g, 0, 18, 1, 0, 0, 50, [[0, 'rgba(255,196,96,0.72)'], [0.4, 'rgba(255,130,40,0.34)'], [1, 'rgba(255,90,20,0)']]);
  g.fillRect(-50, -50, 100, 100);
  g.restore();
}
// 작은 집게(먹이 집는 쪽). 원점 = 손목
function sbMiniClaw(g) {
  saInkIt(g, saRadial(g, -5, -18, 2, 0, -14, 32, [[0, '#f4dcae'], [0.5, '#b0764a'], [1, '#4e281e']]), p => {
    p.moveTo(-8, 3);
    p.quadraticCurveTo(-18, -12, -14, -26);
    p.quadraticCurveTo(-12, -42, 0, -52);
    p.quadraticCurveTo(-4, -38, -1, -28);
    p.quadraticCurveTo(3, -40, 13, -48);
    p.quadraticCurveTo(17, -30, 13, -16);
    p.quadraticCurveTo(10, -2, 7, 3);
    p.closePath();
  }, 2.4);
}
// 다리 세 쌍: 옆으로 벌린 게 다리(무릎이 등보다 높다)
const SB_CL = Object.freeze([
  Object.freeze({ rx: 46, ry: -44, kx: 88, ky: -62, fx: 98, fy: 8 }),
  Object.freeze({ rx: 58, ry: -54, kx: 114, ky: -84, fx: 134, fy: -2 }),
  Object.freeze({ rx: 62, ry: -66, kx: 120, ky: -112, fx: 150, fy: -26 }),
]);
function sbCrabLegs(g, p) {
  for (const i of [2, 1, 0]) {
    const q = SB_CL[i];
    for (const side of [-1, 1]) {
      const foot = saStepAt(p, (i + (side > 0 ? 1 : 0)) % 2, 24);
      const ox = foot.x * side;
      const hang = p.mode === 'hang';
      const kick = hang ? Math.sin(p.time * 9 + i * 2 + side) * 5 : 0;
      const spread = p.mode === 'brace' ? 10 * p.k : 0;
      const rx = q.rx + p.sway * side;
      const ry = q.ry + p.crouch - p.hop;
      const kx = q.kx + ox * 0.5 + spread * 0.6;
      const ky = hang ? q.ky + 20 + kick : q.ky + foot.y * 0.3 + p.crouch * 0.9 - foot.up * 0.8 - p.hop * 0.5;
      const fx = hang ? q.fx * 0.72 : q.fx + ox + spread;
      const fy = hang ? q.fy + 26 + kick : q.fy + foot.y - foot.up;
      g.lineJoin = 'round';
      g.strokeStyle = INK;
      g.lineWidth = 2.8;
      g.fillStyle = sbTone(i === 2 ? '#3a2420' : i === 1 ? '#533429' : '#694332');
      g.beginPath();
      saLimb(g, side * rx, ry, side * kx, ky, 10, 8, 1.2);
      g.fill();
      g.stroke();
      g.beginPath();
      saLimb(g, side * kx, ky, side * fx, fy, 7.6, 0.8, 1.16);
      g.fill();
      g.stroke();
      // 윗면 빛 + 무릎 가시 + 발끝
      g.strokeStyle = sbTone(i === 2 ? '#6e4836' : '#a8734e');
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(side * lerp(rx, kx, 0.2), lerp(ry, ky, 0.2) - 4);
      g.lineTo(side * lerp(rx, kx, 0.92), lerp(ry, ky, 0.92) - 4);
      g.stroke();
      g.fillStyle = sbTone('#e0a860');
      g.strokeStyle = INK;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(side * (kx - 6), ky);
      g.lineTo(side * (kx + 5), ky - 15);
      g.lineTo(side * (kx + 6), ky + 2);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = sbTone('#f6d9a0');
      g.beginPath();
      saLimb(g, side * lerp(kx, fx, 0.74), lerp(ky, fy, 0.74), side * fx, fy, 3, 0.4, 1);
      g.fill();
    }
  }
}
// 큰 집게 팔: 어깨 → 팔꿈치 → 손목. 손목 자리(claw.x, claw.y)에 닿도록 팔꿈치를 바깥으로 꺾는다
const SB_ARM = Object.freeze([64, 50]);
const sbElbow = { x: 0, y: 0 };
function sbElbowAt(sx, sy, wx, wy, bend) {
  const dx = wx - sx;
  const dy = wy - sy;
  const d = Math.max(1, Math.hypot(dx, dy));
  const [a, b] = SB_ARM;
  const reach = Math.min(d, a + b - 1);
  const along = (a * a - b * b + reach * reach) / (2 * reach);
  const off = Math.sqrt(Math.max(0, a * a - along * along)) * bend;
  const k = d > a + b - 1 ? (d * a) / (a + b) : along;
  sbElbow.x = sx + (dx / d) * k - (dy / d) * off;
  sbElbow.y = sy + (dy / d) * k + (dx / d) * off;
  return sbElbow;
}
// 집게의 자리: 정해 주지 않으면(p.claw 없음) 옆에 치켜들고 천천히 흔든다(농게의 손짓)
const sbClawIdle = { x: 0, y: 0, a: 0, open: 0, back: false };
function sbClawAt(p) {
  if (p.claw) return p.claw;
  const wave = Math.sin(p.time * 2.1);
  const c = sbClawIdle;
  c.x = 108 + wave * 5 + p.sway;
  c.y = -84 - wave * 6 - p.hop + p.crouch * 0.6;
  c.a = -0.08 + wave * 0.07;
  c.open = 0.16 + 0.14 * Math.max(0, Math.sin(p.time * 4.2)) + p.open * 0.3;
  c.back = false;
  return c;
}
function sbCrabArm(g, p, claw) {
  const sx = 60 + p.sway;
  const sy = -64 + p.crouch - p.hop;
  const e = sbElbowAt(sx, sy, claw.x, claw.y, claw.bend ?? -1);
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.lineWidth = 3;
  const bone = (x0, y0, x1, y1, w0, w1, fill, lite) => {
    g.fillStyle = sbTone(fill);
    g.beginPath();
    saLimb(g, x0, y0, x1, y1, w0, w1, 1.34);
    g.fill();
    g.stroke();
    g.strokeStyle = sbTone(lite);
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(lerp(x0, x1, 0.2) - 4, lerp(y0, y1, 0.2) - 4);
    g.lineTo(lerp(x0, x1, 0.8) - 4, lerp(y0, y1, 0.8) - 4);
    g.stroke();
    g.strokeStyle = INK;
    g.lineWidth = 3;
  };
  const joint = (x, y, r) => {
    g.fillStyle = sbTone('#c08050');
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    g.stroke();
    g.fillStyle = sbTone('#f2cf9c');
    g.beginPath();
    g.arc(x - r * 0.3, y - r * 0.36, r * 0.36, 0, TAU);
    g.fill();
  };
  bone(sx, sy, e.x, e.y, 12, 12, '#6a4230', '#a8734e');
  bone(e.x, e.y, claw.x, claw.y, 14, 12, '#8a5838', '#c48a5c');
  joint(e.x, e.y, 13);
  joint(claw.x, claw.y, 14);
}
export function sbClawBody(g, claw, white = 0) {
  g.save();
  g.translate(claw.x, claw.y);
  g.rotate(claw.a);
  if (claw.s) g.scale(claw.s, claw.s);
  g.save();
  g.translate(-30, -66);
  g.rotate(-claw.open);
  g.translate(30, 66);
  saDraw(g, 'clawFinger', white);
  g.restore();
  saDraw(g, 'clawPalm', white);
  g.restore();
}
export function sbClawLight(g, claw, hot, heat, halo) {
  g.save();
  g.translate(claw.x, claw.y);
  g.rotate(claw.a);
  if (claw.s) g.scale(claw.s, claw.s);
  halo(0, -44, 78 + 14 * heat, hot ? '#ff5a1e' : '#ff8a3a', (hot ? 0.62 : 0.46) * heat);
  const was = g.globalAlpha;
  g.globalAlpha = was * Math.min(1, 0.65 + 0.35 * heat);
  saDraw(g, hot ? 'clawGlow1' : 'clawGlow0');
  g.globalAlpha = was;
  g.restore();
}
function sbCrabEyesAt(g, p, draw) {
  for (const side of [-1, 1]) {
    g.save();
    g.translate(side * 24, -92);
    g.rotate(side * 0.2 + Math.sin(p.time * 1.7 + side) * 0.06 + p.sway * 0.012 + (p.duck || 0) * side * 0.9);
    draw(side);
    g.restore();
  }
}
function sbCrabMove(g, p) {
  g.translate(p.sway, p.crouch - p.hop + Math.sin(p.time * 2.3) * 1.3);
  g.rotate((p.sway / 4) * 0.03);
}
baRegister('kingCrab', {
  r: 56,
  core: Object.freeze({ x: 0, y: -96, r: 30 }),
  eyes: Object.freeze([Object.freeze([-33, -137, 7]), Object.freeze([33, -137, 7])]),
  top: 214,
  wide: 120,
  cy: -82,
  parts: {
    crabShell0: [-108, -138, 216, 112, g => sbCrabShell(g, false)],
    crabShell1: [-108, -138, 216, 112, g => sbCrabShell(g, true)],
    crabFace0: [-44, -84, 88, 56, g => sbCrabFace(g, 0)],
    crabFace1: [-44, -84, 88, 56, g => sbCrabFace(g, 1)],
    crabEyeL: [-18, -84, 36, 92, g => sbCrabEye(g, -1)],
    crabEyeR: [-18, -84, 36, 92, g => sbCrabEye(g, 1)],
    crabEyeGlowL: [-14, -60, 28, 30, g => sbCrabEyeGlow(g, -1)],
    crabEyeGlowR: [-14, -60, 28, 30, g => sbCrabEyeGlow(g, 1)],
    crabCrackGlow: [-80, -134, 160, 60, g => { sbCracks(g, SB_CRAB_CRACKS, 'rgba(255,100,30,0.6)', 5.4); sbCracks(g, SB_CRAB_CRACKS, 'rgba(255,224,150,1)', 1.7); }],
    clawPalm: [-54, -158, 118, 174, g => sbClawPalm(g)],
    clawFinger: [-62, -168, 64, 122, g => sbClawFinger(g)],
    clawGlow0: [-54, -146, 108, 150, g => sbClawGlow(g, false)],
    clawGlow1: [-54, -146, 108, 150, g => sbClawGlow(g, true)],
    miniClaw: [-20, -56, 40, 64, g => sbMiniClaw(g)],
  },
  warm: ['crabShell0', 'crabFace0', 'crabFace1', 'crabEyeL', 'crabEyeR', 'crabEyeGlowL', 'crabEyeGlowR', 'clawPalm', 'clawFinger', 'clawGlow0', 'miniClaw', 'crabShell1', 'crabCrackGlow', 'clawGlow1'],
  // p.only = 'claw' | 'body': 바다에서는 물에 잠긴 몸과 물 위로 뻗은 집게를 따로 그린다
  body(g, p) {
    g.scale(p.sx, p.sy);
    const claw = sbClawAt(p);
    if (p.only === 'claw') {
      sbCrabArm(g, p, claw);
      sbClawBody(g, claw, p.white);
      return;
    }
    if (!p.bare && claw.back && !p.only) {
      sbCrabArm(g, p, claw);
      sbClawBody(g, claw, p.white);
    }
    sbCrabLegs(g, p);
    // 작은 집게: 입으로 가져갔다 내린다
    const eat = Math.sin(p.time * 3.1);
    g.save();
    sbCrabMove(g, p);
    saDraw(g, p.phase2 ? 'crabShell1' : 'crabShell0', p.white);
    sbCrabEyesAt(g, p, side => saDraw(g, side < 0 ? 'crabEyeL' : 'crabEyeR', p.white));
    saDraw(g, p.open > 0.5 ? 'crabFace1' : 'crabFace0', p.white);
    g.fillStyle = sbTone('#6a4230');
    g.strokeStyle = INK;
    g.lineWidth = 2.6;
    g.beginPath();
    saLimb(g, -60, -58, -78, -34, 9, 8, 1.15);
    g.fill();
    g.stroke();
    g.beginPath();
    saLimb(g, -78, -34, -58 + eat * 2, -26 - eat * 3, 8, 6.4, 1.1);
    g.fill();
    g.stroke();
    g.translate(-58 + eat * 2, -26 - eat * 3);
    g.rotate(0.52 + eat * 0.12);
    saDraw(g, 'miniClaw', p.white);
    g.restore();
    if (!claw.back && !p.only) {
      sbCrabArm(g, p, p.bare ? { x: 104, y: -96 + p.crouch, bend: -1 } : claw);
      if (!p.bare) sbClawBody(g, claw, p.white);
    }
  },
  glow(g, p, heat, halo) {
    g.scale(p.sx, p.sy);
    const base = g.globalAlpha;
    const claw = sbClawAt(p);
    if (!p.bare && p.only !== 'body') sbClawLight(g, claw, p.phase2, heat, halo);
    if (p.only === 'claw') return;
    g.save();
    sbCrabMove(g, p);
    if (p.phase2) {
      g.globalAlpha = base * Math.min(1, 0.5 + 0.5 * heat);
      saDraw(g, 'crabCrackGlow');
    }
    if (p.eyes > 0.01) {
      sbCrabEyesAt(g, p, side => {
        g.globalAlpha = base * p.eyes;
        halo(0, -45, 20, '#ff9a4a', 0.5 * p.eyes);
        g.save();
        g.translate(0, -45);
        g.scale(1, 0.15 + 0.85 * p.eyes);
        g.translate(0, 45);
        saDraw(g, side < 0 ? 'crabEyeGlowL' : 'crabEyeGlowR');
        g.restore();
      });
    }
    g.globalAlpha = base;
    g.restore();
  },
});

// ───────────────────────── 긴 다리(문어) ─────────────────────────
// pts = [x0, y0, x1, y1, …] 뿌리에서 끝까지. 폭은 w0에서 w1로 가늘어진다. suck = 빨판이 보이는 쪽(+1 · -1, 0이면 없음)
const sbEdge = { lx: [], ly: [], rx: [], ry: [], w: [] };
export function sbTentacle(g, pts, w0, w1, { body = '#7a3560', lite = '#c87aa0', pale = '#f2c6d2', suck = 1, ink = 3 } = {}) {
  const n = pts.length / 2;
  const { lx, ly, rx, ry, w } = sbEdge;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1) * 2;
    const b = Math.min(n - 1, i + 1) * 2;
    const dx = pts[b] - pts[a];
    const dy = pts[b + 1] - pts[a + 1];
    const d = Math.hypot(dx, dy) || 1;
    const k = i / (n - 1);
    const r = lerp(w0, w1, k ** 0.8);
    w[i] = r;
    lx[i] = pts[i * 2] - (dy / d) * r;
    ly[i] = pts[i * 2 + 1] + (dx / d) * r;
    rx[i] = pts[i * 2] + (dy / d) * r;
    ry[i] = pts[i * 2 + 1] - (dx / d) * r;
  }
  const smooth = (xs, ys, from, step) => {
    let i = from;
    for (let c = 1; c < n; c++) {
      const j = i + step;
      const mx = (xs[i] + xs[j]) / 2;
      const my = (ys[i] + ys[j]) / 2;
      g.quadraticCurveTo(xs[i], ys[i], mx, my);
      i = j;
    }
    g.lineTo(xs[i], ys[i]);
  };
  g.beginPath();
  g.moveTo(lx[0], ly[0]);
  smooth(lx, ly, 0, 1);
  g.quadraticCurveTo(pts[n * 2 - 2] * 2 - pts[n * 2 - 4], pts[n * 2 - 1] * 2 - pts[n * 2 - 3], rx[n - 1], ry[n - 1]);
  smooth(rx, ry, n - 1, -1);
  g.closePath();
  g.fillStyle = sbTone(body);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = INK;
  g.lineWidth = ink * 2;
  g.stroke();
  g.fill();
  // 등 쪽 빛(빨판 반대쪽)
  const [bx, by] = suck < 0 ? [lx, ly] : [rx, ry];
  g.strokeStyle = sbTone(lite);
  for (const [from, to, width] of [[0, Math.ceil(n * 0.6), 0.34], [Math.ceil(n * 0.6) - 1, n - 1, 0.26]]) {
    g.lineWidth = Math.max(1.2, w[from] * width);
    g.beginPath();
    for (let i = from; i < to; i++) {
      const x = lerp(bx[i], pts[i * 2], 0.42);
      const y = lerp(by[i], pts[i * 2 + 1], 0.42);
      if (i === from) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  if (!suck) return;
  // 빨판: 배 쪽 가장자리를 따라 작아진다
  const [ux, uy] = suck < 0 ? [rx, ry] : [lx, ly];
  g.strokeStyle = sbTone('#4a1c38');
  g.lineWidth = 1.3;
  g.fillStyle = sbTone(pale);
  g.beginPath();
  for (let i = 1; i < n - 1; i++) {
    for (const h of n < 9 ? [0, 0.5] : [0]) {
      const x = lerp(lerp(ux[i], pts[i * 2], 0.36), lerp(ux[i + 1], pts[i * 2 + 2], 0.36), h);
      const y = lerp(lerp(uy[i], pts[i * 2 + 1], 0.36), lerp(uy[i + 1], pts[i * 2 + 3], 0.36), h);
      const r = Math.max(1.1, w[i] * 0.36);
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, TAU);
    }
  }
  g.fill();
  g.stroke();
}

// ───────────────────────── 대왕문어 ─────────────────────────
// 큰 머리가 등롱처럼 속에서 빛난다(가로 살이 비친다). 눈은 가로로 째졌고 눈썹 돌기가 뿔 같다
const SB_OCTO_HEAD = p => {
  p.moveTo(-38, -38);
  p.bezierCurveTo(-48, -62, -80, -88, -76, -136);
  p.bezierCurveTo(-72, -186, -34, -208, 2, -206);
  p.bezierCurveTo(42, -206, 78, -182, 77, -134);
  p.bezierCurveTo(78, -88, 48, -62, 38, -38);
  p.quadraticCurveTo(0, -18, -38, -38);
  p.closePath();
};
// 등롱 살: 머리 둥근 면을 따라 휜 가로줄
function sbLampRibs(g, color, width) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i < 5; i++) {
    const y = -186 + i * 20;
    const w = [36, 52, 58, 56, 46][i];
    g.moveTo(-w, y + 5);
    g.quadraticCurveTo(0, y + 15, w, y + 5);
  }
  g.moveTo(-26, -196);
  g.quadraticCurveTo(-44, -146, -24, -98);
  g.moveTo(26, -196);
  g.quadraticCurveTo(44, -146, 24, -98);
  g.stroke();
}
const SB_OCTO_RINGS = Object.freeze([[-58, -128, 8], [-52, -164, 7], [58, -132, 8], [50, -168, 6], [-28, -194, 5], [30, -194, 5], [-64, -100, 5], [64, -102, 5]]);
function sbLampHead(g, hot) {
  saInkIt(g, saRadial(g, -28, -172, 8, 0, -126, 96, [[0, hot ? '#e08a9a' : '#d294b4'], [0.35, hot ? '#a04462' : '#944a78'], [0.75, '#481c40'], [1, '#1e0a20']]), SB_OCTO_HEAD, 3.2);
  g.save();
  g.beginPath();
  SB_OCTO_HEAD(g);
  g.clip();
  // 아래쪽 그늘(눈 밑)
  g.fillStyle = saLinear(g, 0, -96, 0, -24, [[0, 'rgba(24,6,26,0)'], [0.6, 'rgba(24,6,26,0.5)'], [1, 'rgba(12,2,16,0.85)']]);
  g.fillRect(-90, -110, 180, 100);
  // 살갗의 얼룩과 돌기
  for (let i = 0; i < 34; i++) {
    const a = saHash(i, 21) * TAU;
    const d = 0.55 + saHash(i, 22) * 0.45;
    const x = Math.cos(a) * 72 * d;
    const y = -132 + Math.sin(a) * 68 * d;
    if (Math.abs(x) < 40 && y > -176 && y < -90) continue;
    const r = 2 + saHash(i, 23) * 4;
    g.fillStyle = 'rgba(255,206,224,0.24)';
    g.beginPath();
    g.ellipse(x, y, r, r * 0.8, 0, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(28,6,28,0.4)';
    g.beginPath();
    g.ellipse(x + r * 0.4, y + r * 0.5, r * 0.7, r * 0.5, 0, 0, TAU);
    g.fill();
  }
  g.restore();
  // 고리 무늬
  for (const [x, y, r] of SB_OCTO_RINGS) {
    g.strokeStyle = 'rgba(30,8,34,0.75)';
    g.lineWidth = 4;
    g.beginPath();
    g.ellipse(x, y, r, r * 0.86, 0, 0, TAU);
    g.stroke();
    g.strokeStyle = hot ? '#ffb060' : '#e8a8c4';
    g.lineWidth = 1.8;
    g.stroke();
  }
  // 등롱 창: 속이 비치는 얇은 살갗
  g.fillStyle = saRadial(g, 0, -142, 4, 0, -146, 62, [[0, '#ffe6b0'], [0.35, '#f08a4a'], [0.75, 'rgba(160,50,70,0.75)'], [1, 'rgba(120,40,80,0)']]);
  g.beginPath();
  g.ellipse(0, -146, 58, 56, 0, 0, TAU);
  g.fill();
  sbLampRibs(g, 'rgba(66,14,44,0.6)', 3.4);
  // 윗면 반사
  g.fillStyle = 'rgba(255,240,250,0.32)';
  g.beginPath();
  g.ellipse(-34, -182, 20, 9, -0.6, 0, TAU);
  g.fill();
}
function sbOctoFace(g, open) {
  // 다리가 갈라지는 치마
  saInkIt(g, saLinear(g, 0, -62, 0, -4, [[0, '#7c3660'], [0.6, '#44183a'], [1, '#1e081e']]), p => {
    p.moveTo(-46, -54);
    p.quadraticCurveTo(-68, -34, -76, -16);
    p.quadraticCurveTo(-56, -22, -46, -8);
    p.quadraticCurveTo(-36, -22, -20, -6);
    p.quadraticCurveTo(-8, -20, 0, -4);
    p.quadraticCurveTo(8, -20, 20, -6);
    p.quadraticCurveTo(36, -22, 46, -8);
    p.quadraticCurveTo(56, -22, 76, -16);
    p.quadraticCurveTo(68, -34, 46, -54);
    p.quadraticCurveTo(0, -40, -46, -54);
    p.closePath();
  }, 2.8);
  if (open) {
    // 부리: 아래턱 먼저, 위턱이 덮는다
    g.fillStyle = '#0c0310';
    g.beginPath();
    g.ellipse(0, -24, 24, 17, 0, 0, TAU);
    g.fill();
    saInkIt(g, saLinear(g, 0, -24, 0, -8, [[0, '#d8a060'], [1, '#5a3420']]), p => {
      p.moveTo(-15, -18);
      p.quadraticCurveTo(0, -2, 15, -18);
      p.quadraticCurveTo(6, -16, 0, -23);
      p.quadraticCurveTo(-6, -16, -15, -18);
      p.closePath();
    }, 2);
    saInkIt(g, saLinear(g, 0, -42, 0, -14, [[0, '#6a3c24'], [0.5, '#d8a060'], [1, '#fff0c8']]), p => {
      p.moveTo(-20, -30);
      p.quadraticCurveTo(-12, -44, 0, -43);
      p.quadraticCurveTo(12, -44, 20, -30);
      p.quadraticCurveTo(10, -32, 0, -13);
      p.quadraticCurveTo(-10, -32, -20, -30);
      p.closePath();
    }, 2.2);
  }
  // 눈두덩과 뿔 돌기
  for (const side of [-1, 1]) {
    saInkIt(g, saRadial(g, side * 34 - 5, -84, 2, side * 34, -72, 30, [[0, '#d68aae'], [0.5, '#83406a'], [1, '#34122f']]), p => p.ellipse(side * 35, -72, 25, 22, side * 0.2, 0, TAU), 2.8);
    g.fillStyle = '#10040f';
    g.beginPath();
    g.ellipse(side * 34, -69, 16, 12.5, side * 0.16, 0, TAU);
    g.fill();
    saInkIt(g, saLinear(g, side * 10, -92, side * 60, -78, [[0, '#e6a6c4'], [1, '#6a2c54']]), p => {
      p.moveTo(side * 9, -70);
      p.quadraticCurveTo(side * 30, -94, side * 60, -86);
      p.quadraticCurveTo(side * 76, -98, side * 80, -120);
      p.quadraticCurveTo(side * 84, -88, side * 62, -74);
      p.quadraticCurveTo(side * 34, -82, side * 15, -64);
      p.closePath();
    }, 2.6);
  }
}
function sbOctoEyesGlow(g) {
  for (const side of [-1, 1]) {
    g.save();
    g.beginPath();
    g.moveTo(side * 14, -65);
    g.quadraticCurveTo(side * 34, -80, side * 54, -74);
    g.lineTo(side * 52, -56);
    g.lineTo(side * 16, -54);
    g.closePath();
    g.clip();
    g.translate(side * 34, -68);
    g.fillStyle = saRadial(g, 0, 0, 1, 0, 0, 15, [[0, '#fffce6'], [0.35, '#ffe27a'], [0.75, '#ff9a20'], [1, 'rgba(230,80,0,0)']]);
    g.beginPath();
    g.ellipse(0, 0, 14.5, 11, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#2a0a10';
    g.fillRect(-9, -2.4, 18, 4.8);
    g.restore();
  }
}
function sbOctoLamp(g, hot) {
  g.fillStyle = saRadial(g, 0, -140, 3, 0, -146, 62, hot
    ? [[0, 'rgba(255,252,226,1)'], [0.25, 'rgba(255,206,100,0.95)'], [0.6, 'rgba(255,110,30,0.6)'], [1, 'rgba(220,40,10,0)']]
    : [[0, 'rgba(255,246,206,0.98)'], [0.25, 'rgba(255,190,86,0.8)'], [0.6, 'rgba(240,110,50,0.4)'], [1, 'rgba(200,50,40,0)']]);
  g.beginPath();
  g.ellipse(0, -146, 62, 60, 0, 0, TAU);
  g.fill();
  g.save();
  g.globalCompositeOperation = 'destination-out';
  sbLampRibs(g, 'rgba(0,0,0,0.42)', 3.4);
  g.restore();
  // 불꽃 심
  g.fillStyle = saRadial(g, 0, -134, 1, 0, -140, 30, [[0, '#ffffff'], [0.5, '#fff0b8'], [1, 'rgba(255,190,80,0)']]);
  g.beginPath();
  g.moveTo(2, -176);
  g.quadraticCurveTo(20, -154, 17, -136);
  g.quadraticCurveTo(14, -118, 0, -118);
  g.quadraticCurveTo(-15, -118, -17, -137);
  g.quadraticCurveTo(-16, -150, -8, -156);
  g.quadraticCurveTo(-5, -150, -2, -150);
  g.quadraticCurveTo(-4, -166, 2, -176);
  g.closePath();
  g.fill();
  if (!hot) return;
  g.lineWidth = 2.4;
  g.strokeStyle = 'rgba(255,170,80,0.95)';
  g.beginPath();
  for (const [x, y, r] of SB_OCTO_RINGS) {
    g.moveTo(x + r, y);
    g.ellipse(x, y, r, r * 0.86, 0, 0, TAU);
  }
  g.stroke();
}
// 다리 여덟: 뒤 셋은 머리보다 먼저, 앞 다섯은 나중에. ang = 땅에서 뻗은 쪽(화면 각), len = 길이
const SB_OL = Object.freeze([
  Object.freeze({ ang: -2.72, len: 150, bend: -1, back: true }),
  Object.freeze({ ang: -0.42, len: 150, bend: 1, back: true }),
  Object.freeze({ ang: 3.04, len: 176, bend: -1, back: true }),
  Object.freeze({ ang: 0.1, len: 176, bend: 1, back: true }),
  Object.freeze({ ang: 2.62, len: 170, bend: 1, back: false }),
  Object.freeze({ ang: 0.52, len: 170, bend: -1, back: false }),
  Object.freeze({ ang: 2.06, len: 120, bend: -1, back: false }),
  Object.freeze({ ang: 1.08, len: 120, bend: 1, back: false }),
]);
const sbPts = new Array(20).fill(0);
function sbOctoArm(g, q, i, p) {
  const { mode, k, time } = p;
  const n = 10;
  const side = Math.cos(q.ang) < 0 ? -1 : 1;
  const rx = Math.cos(q.ang) * 44;
  const ry = -30 + Math.sin(q.ang) * 16;
  // 걸을 때 한 다리씩 당겼다 민다
  const pull = Math.sin(p.walk * TAU + i * 1.7) * p.go;
  const len = q.len * (1 + pull * 0.12) * (mode === 'plunge' ? 1 - 0.45 * k : mode === 'whirl' ? 1.1 : 1);
  const lift = mode === 'raise' ? k : mode === 'hang' ? 0.5 : 0;
  for (let j = 0; j < n; j++) {
    const u = j / (n - 1);
    const wave = Math.sin(time * 2.2 - u * 5 + i * 1.9) * 13 * u * (1 - lift * 0.5);
    let ang = q.ang + q.bend * (u ** 3) * 1.5 + (mode === 'whirl' ? p.roll + u * 1.1 : 0);
    let d = len * (u - 0.2 * u ** 4);
    if (mode === 'hang') { ang = q.ang * 0.4 + (Math.PI / 2) * 0.6; d *= 0.7; }
    let x = rx + Math.cos(ang) * d - Math.sin(ang) * wave * 0.5;
    let y = ry + 30 * Math.min(1, u * 2.4) + Math.sin(ang) * d * 0.5 + wave * 0.45;
    // 끝을 말아 올린다
    y -= Math.max(0, u - 0.72) * (62 + 20 * Math.sin(time * 1.6 + i));
    if (lift && mode === 'raise') {
      // 치켜든다: 옆으로 벌렸다가 위로
      const ux = rx * 1.2 + side * (54 + 46 * Math.sin(u * 2.6) + (i % 3) * 14) * Math.min(1, u * 1.6);
      const uy = ry - 176 * u * (1 - (i % 3) * 0.1) + wave;
      x = lerp(x, ux, lift);
      y = lerp(y, uy, lift);
    } else if (mode === 'plunge') {
      // 땅속으로 꽂았다: 끝이 보이지 않는다
      const ux = rx * 1.3 + Math.cos(q.ang) * 62 * u;
      const uy = ry - Math.sin(u * Math.PI) * 44 + 34 * u;
      x = lerp(x, ux, k);
      y = lerp(y, uy, k);
    }
    sbPts[j * 2] = x + p.sway * (1 - u);
    sbPts[j * 2 + 1] = y + (p.crouch - p.hop) * (1 - u);
  }
  const tip = mode === 'plunge' ? lerp(2, 11, k) : 2;
  sbTentacle(g, sbPts, 17, tip, { body: q.back ? '#4c1e40' : '#80396a', lite: q.back ? '#7a3c62' : '#cf82a8', suck: mode === 'raise' ? side : side * (q.bend * side > 0 ? 1 : -1), ink: 2 });
}
function sbOctoMove(g, p) {
  const breathe = Math.sin(p.time * 1.9);
  const late = Math.sin(p.walk * TAU - 0.8) * p.go;
  g.translate(p.sway + late * 3, p.crouch - p.hop);
  g.translate(0, -30);
  g.rotate(late * 0.05 + Math.sin(p.time * 1.1) * 0.025);
  g.scale(1 + breathe * 0.018, 1 - breathe * 0.022);
  g.translate(0, 30);
}
baRegister('kingOcto', {
  r: 60,
  core: Object.freeze({ x: 0, y: -144, r: 36 }),
  eyes: Object.freeze([Object.freeze([-34, -68, 11]), Object.freeze([34, -68, 11])]),
  top: 212,
  wide: 122,
  cy: -112,
  parts: {
    octoHead0: [-84, -214, 168, 200, g => sbLampHead(g, false)],
    octoHead1: [-84, -214, 168, 200, g => sbLampHead(g, true)],
    octoFace0: [-90, -128, 180, 132, g => sbOctoFace(g, 0)],
    octoFace1: [-90, -128, 180, 132, g => sbOctoFace(g, 1)],
    octoLampGlow0: [-70, -210, 140, 128, g => sbOctoLamp(g, false)],
    octoLampGlow1: [-70, -210, 140, 128, g => sbOctoLamp(g, true)],
    octoEyeGlow: [-58, -84, 116, 34, g => sbOctoEyesGlow(g)],
  },
  warm: ['octoHead0', 'octoFace0', 'octoFace1', 'octoLampGlow0', 'octoEyeGlow', 'octoHead1', 'octoLampGlow1'],
  body(g, p) {
    g.scale(p.sx, p.sy);
    SB_OL.forEach((q, i) => { if (q.back) sbOctoArm(g, q, i, p); });
    g.save();
    sbOctoMove(g, p);
    saDraw(g, p.phase2 ? 'octoHead1' : 'octoHead0', p.white);
    g.restore();
    SB_OL.forEach((q, i) => { if (!q.back) sbOctoArm(g, q, i, p); });
    sbOctoMove(g, p);
    saDraw(g, p.open > 0.5 ? 'octoFace1' : 'octoFace0', p.white);
  },
  glow(g, p, heat, halo) {
    g.scale(p.sx, p.sy);
    sbOctoMove(g, p);
    const base = g.globalAlpha;
    halo(0, -144, 96 + 18 * heat, p.phase2 ? '#ff5a1e' : '#ff8a4a', (p.phase2 ? 0.6 : 0.44) * heat);
    g.globalAlpha = base * Math.min(1, 0.62 + 0.38 * heat);
    saDraw(g, p.phase2 ? 'octoLampGlow1' : 'octoLampGlow0');
    g.globalAlpha = base;
    if (p.eyes <= 0.01) return;
    for (const side of [-1, 1]) halo(side * 34, -68, 26, '#ffb04a', 0.4 * p.eyes);
    g.globalAlpha = base * p.eyes;
    g.translate(0, -68);
    g.scale(1, 0.12 + 0.88 * p.eyes);
    g.translate(0, 68);
    saDraw(g, 'octoEyeGlow');
    g.globalAlpha = base;
  },
});

// ───────────────────────── 이무기 ─────────────────────────
// 똬리 튼 큰 뱀. 짧은 뿔과 갈기 · 수염은 용을 닮다 말았고, 훔쳐 온 등대 불을 여의주처럼 감고 있다
// 정면(서 있을 때): 똬리 · 목 마디 · 머리 · 여의주. 위에서 본 몸(지나갈 때 · 에워쌀 때): 마디 · 머리 · 꼬리
const SB_SCALE = Object.freeze({ lite: '#a9b468', mid: '#5d6f3c', deep: '#2b3a26', dark: '#121a14' });
// 비늘 무늬: (x, y) 격자에 반달을 겹쳐 놓는다. 부르는 쪽이 클립한다
function sbScales(g, x0, y0, x1, y1, w, h, dir = 1) {
  g.lineWidth = 1.6;
  for (let row = 0, y = y0; y <= y1; y += h, row++) {
    for (let x = x0 + (row % 2 ? w / 2 : 0); x <= x1; x += w) {
      g.beginPath();
      g.arc(x, y, w * 0.56, dir > 0 ? 0 : Math.PI, dir > 0 ? Math.PI : TAU);
      g.strokeStyle = 'rgba(10,18,10,0.55)';
      g.stroke();
      g.beginPath();
      g.arc(x, y - dir * 1.8, w * 0.44, dir > 0 ? 0.5 : Math.PI + 0.5, dir > 0 ? Math.PI - 0.5 : TAU - 0.5);
      g.strokeStyle = 'rgba(214,230,150,0.3)';
      g.stroke();
    }
  }
}
// 똬리 한 바퀴의 앞쪽 반: 두께 t인 관을 비스듬히 본 모양
function sbCoilLoop(g, cx, cy, rx, ry, t, hot) {
  const band = p => {
    p.moveTo(cx - rx - t * 0.5, cy);
    p.bezierCurveTo(cx - rx - t * 0.42, cy + ry * 1.36 + t * 0.5, cx + rx + t * 0.42, cy + ry * 1.36 + t * 0.5, cx + rx + t * 0.5, cy);
    p.bezierCurveTo(cx + rx + t * 0.36, cy - t * 0.62, cx + rx - t * 0.3, cy - t * 0.56, cx + rx - t * 0.46, cy - t * 0.2);
    p.bezierCurveTo(cx + rx * 0.62, cy + ry * 0.5, cx - rx * 0.62, cy + ry * 0.5, cx - rx + t * 0.46, cy - t * 0.2);
    p.bezierCurveTo(cx - rx + t * 0.3, cy - t * 0.56, cx - rx - t * 0.36, cy - t * 0.62, cx - rx - t * 0.5, cy);
    p.closePath();
  };
  // 뒤쪽 반(어둡다)
  saInkIt(g, '#1a261a', p => p.ellipse(cx, cy - t * 0.2, rx + t * 0.3, ry + t * 0.34, 0, 0, TAU), 3);
  saInkIt(g, saLinear(g, 0, cy - t * 0.6, 0, cy + ry + t * 0.72, [[0, SB_SCALE.lite], [0.26, hot ? '#8a7a3c' : '#71844a'], [0.66, SB_SCALE.deep], [1, SB_SCALE.dark]]), band, 3.2);
  g.save();
  g.beginPath();
  band(g);
  g.clip();
  for (let i = 0; i < 30; i++) {
    // 결을 따라 휜 비늘 줄
    const k = (i / 29) * 2 - 1;
    const x = cx + k * (rx + t * 0.5);
    const bow = Math.sqrt(Math.max(0, 1 - k * k));
    const top = cy - t * 0.4 + bow * (ry * 0.62 + t * 0.12);
    for (let j = 0; j < 4; j++) {
      const y = top + j * t * 0.21 + (i % 2) * t * 0.1;
      g.beginPath();
      g.arc(x, y, t * 0.16, 0.15 + k * 0.5, Math.PI - 0.15 + k * 0.5);
      g.strokeStyle = 'rgba(10,18,10,0.55)';
      g.lineWidth = 1.7;
      g.stroke();
      g.beginPath();
      g.arc(x, y - 1.6, t * 0.12, 0.6 + k * 0.5, Math.PI - 0.6 + k * 0.5);
      g.strokeStyle = 'rgba(222,236,160,0.32)';
      g.stroke();
    }
  }
  // 배 비늘(아래 가장자리로 살짝 보인다)
  g.strokeStyle = 'rgba(236,214,150,0.5)';
  g.lineWidth = t * 0.16;
  g.beginPath();
  g.moveTo(cx - rx - t * 0.4, cy + t * 0.26);
  g.bezierCurveTo(cx - rx - t * 0.24, cy + ry * 1.3 + t * 0.42, cx + rx + t * 0.24, cy + ry * 1.3 + t * 0.42, cx + rx + t * 0.4, cy + t * 0.26);
  g.stroke();
  g.restore();
}
function sbImuCoil(g, hot) {
  // 뒤에서 솟은 꼬리
  saInkIt(g, saLinear(g, 100, -20, 150, -120, [[0, SB_SCALE.deep], [0.7, SB_SCALE.mid], [1, SB_SCALE.lite]]), p => {
    p.moveTo(86, -40);
    p.bezierCurveTo(124, -44, 150, -62, 134, -96);
    p.quadraticCurveTo(128, -108, 118, -112);
    p.bezierCurveTo(120, -84, 112, -70, 78, -66);
    p.closePath();
  }, 3);
  for (const [x, y, a, len] of [[122, -106, -2.0, 30], [128, -108, -1.35, 34], [134, -100, -0.7, 28]]) saSpikeIt(g, x, y, a, len, 8, 4, ['#6a2f14', '#d8843a', '#ffe0a0'], 2);
  sbCoilLoop(g, 0, -26, 96, 26, 46, hot);
  sbCoilLoop(g, 4, -58, 64, 18, 40, hot);
  // 등지느러미(똬리 등에 솟은 불빛 갈기)
  for (let i = 0; i < 9; i++) {
    const k = (i / 8) * 2 - 1;
    const x = k * 104;
    const y = -44 + Math.sqrt(1 - k * k * 0.9) * 26 - 18;
    if (Math.abs(k) < 0.2) continue;
    saSpikeIt(g, x, y + 8, -Math.PI / 2 + k * 0.8, 17 + 5 * Math.abs(k), 7, k * 5, ['#6a2f14', '#d8843a', '#ffe0a0'], 2);
  }
}
// 목 마디(앞에서 본다): 가운데 배 비늘, 양옆 비늘, 뒤로 갈기
function sbImuNeck(g) {
  for (const side of [-1, 1]) saSpikeIt(g, side * 26, -4, -Math.PI / 2 + side * 1.02, 24, 8, side * -4, ['#6a2f14', '#d8843a', '#ffe0a0'], 2);
  const slab = p => {
    p.moveTo(-33, -14);
    p.quadraticCurveTo(0, -20, 33, -14);
    p.quadraticCurveTo(39, 2, 30, 16);
    p.quadraticCurveTo(0, 24, -30, 16);
    p.quadraticCurveTo(-39, 2, -33, -14);
    p.closePath();
  };
  saInkIt(g, saLinear(g, -34, 0, 34, 0, [[0, SB_SCALE.mid], [0.2, SB_SCALE.lite], [0.5, SB_SCALE.mid], [1, SB_SCALE.dark]]), slab, 2.8);
  g.save();
  g.beginPath();
  slab(g);
  g.clip();
  sbScales(g, -36, -14, 36, 22, 11, 9);
  g.restore();
  saInkIt(g, saLinear(g, -18, 0, 20, 0, [[0, '#fbeec2'], [0.5, '#dcc27c'], [1, '#8c7038']]), p => {
    p.moveTo(-17, -16);
    p.quadraticCurveTo(0, -20, 17, -16);
    p.quadraticCurveTo(21, 4, 15, 18);
    p.quadraticCurveTo(0, 24, -15, 18);
    p.quadraticCurveTo(-21, 4, -17, -16);
    p.closePath();
  }, 2);
}
// 머리(정면). 원점 = 목이 붙는 자리
function sbImuHead(g, open) {
  // 갈기(뒤)
  for (let i = 0; i < 5; i++) {
    for (const side of [-1, 1]) {
      const a = -Math.PI / 2 + side * (0.62 + i * 0.36);
      saSpikeIt(g, side * (22 + i * 4), -56 + i * 11, a, 46 - i * 4, 11, side * 8, ['#6a2414', '#e07a30', '#ffe6a4'], 2.2);
    }
  }
  // 뿔(갈래 둘)
  for (const side of [-1, 1]) {
    saInkIt(g, saLinear(g, 0, -70, 0, -128, [[0, '#5a3a22'], [0.45, '#caa060'], [1, '#fff2cc']]), p => {
      p.moveTo(side * 10, -74);
      p.quadraticCurveTo(side * 17, -98, side * 13, -126);
      p.quadraticCurveTo(side * 25, -112, side * 25, -99);
      p.quadraticCurveTo(side * 36, -104, side * 45, -118);
      p.quadraticCurveTo(side * 45, -92, side * 27, -84);
      p.quadraticCurveTo(side * 26, -76, side * 25, -68);
      p.closePath();
    }, 2.4);
  }
  const jaw = open * 21;
  if (open) {
    // 벌린 입 속
    saInkIt(g, saRadial(g, 0, -8, 2, 0, -6, 34, [[0, '#ffd890'], [0.35, '#e0601e'], [0.8, '#4a0c10'], [1, '#1c0408']]), p => {
      p.moveTo(-26, -26);
      p.lineTo(26, -26);
      p.quadraticCurveTo(26, 8, 17, jaw + 4);
      p.quadraticCurveTo(0, jaw + 12, -17, jaw + 4);
      p.quadraticCurveTo(-26, 8, -26, -26);
      p.closePath();
    }, 2.6);
  }
  // 아래턱
  saInkIt(g, saLinear(g, 0, -10 + jaw, 0, 16 + jaw, [[0, '#dcc27c'], [1, '#6a5228']]), p => {
    p.moveTo(-24, -14 + jaw);
    p.quadraticCurveTo(-20, 12 + jaw, 0, 15 + jaw);
    p.quadraticCurveTo(20, 12 + jaw, 24, -14 + jaw);
    p.quadraticCurveTo(0, -2 + jaw, -24, -14 + jaw);
    p.closePath();
  }, 2.6);
  for (const side of [-1, 1]) saSpikeIt(g, side * 13, -8 + jaw, -Math.PI / 2, 11 + open * 4, 3.6, side * 2, ['#d8c8a0', '#fff4d8', '#ffffff'], 1.6);
  // 머리: 넓은 이마에서 주둥이로 좁아진다
  saInkIt(g, saRadial(g, -14, -70, 4, 0, -42, 62, [[0, '#d2dc88'], [0.35, '#728448'], [0.75, '#33452c'], [1, '#141e16']]), p => {
    p.moveTo(-14, -80);
    p.quadraticCurveTo(-34, -78, -42, -60);
    p.lineTo(-54, -56);
    p.lineTo(-44, -46);
    p.lineTo(-52, -36);
    p.lineTo(-37, -32);
    p.quadraticCurveTo(-31, -16, -20, -8);
    p.quadraticCurveTo(0, 0, 20, -8);
    p.quadraticCurveTo(31, -16, 37, -32);
    p.lineTo(52, -36);
    p.lineTo(44, -46);
    p.lineTo(54, -56);
    p.lineTo(42, -60);
    p.quadraticCurveTo(34, -78, 14, -80);
    p.quadraticCurveTo(0, -84, -14, -80);
    p.closePath();
  }, 3);
  // 콧등의 판과 콧구멍
  g.strokeStyle = 'rgba(12,22,12,0.6)';
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i < 4; i++) {
    const w = 13 - i * 0.8;
    g.moveTo(-w, -66 + i * 10);
    g.quadraticCurveTo(0, -59 + i * 10, w, -66 + i * 10);
  }
  g.moveTo(-15, -76);
  g.quadraticCurveTo(-16, -44, -17, -28);
  g.moveTo(15, -76);
  g.quadraticCurveTo(16, -44, 17, -28);
  g.stroke();
  g.fillStyle = '#0c120c';
  for (const side of [-1, 1]) {
    g.beginPath();
    g.ellipse(side * 9, -17, 4.4, 2.8, side * -0.5, 0, TAU);
    g.fill();
  }
  // 윗입술의 송곳니
  for (const side of [-1, 1]) saSpikeIt(g, side * 19, -11, Math.PI / 2, 17 + open * 5, 4.4, side * -2, ['#e0d0a8', '#fff6dc', '#ffffff'], 1.8);
  // 눈구멍 + 눈두덩 뼈
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(side * 14, -40);
    g.quadraticCurveTo(side * 24, -56, side * 40, -56);
    g.quadraticCurveTo(side * 39, -41, side * 28, -37);
    g.closePath();
    g.fillStyle = '#070b06';
    g.fill();
    saInkIt(g, saLinear(g, side * 12, -60, side * 46, -64, [[0, '#8c9c56'], [1, '#e0d490']]), p => {
      p.moveTo(side * 11, -44);
      p.quadraticCurveTo(side * 22, -66, side * 50, -70);
      p.quadraticCurveTo(side * 44, -58, side * 40, -55);
      p.quadraticCurveTo(side * 24, -56, side * 15, -39);
      p.closePath();
    }, 2.2);
  }
}
function sbImuHeadGlow(g, open) {
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(side * 15.5, -41);
    g.quadraticCurveTo(side * 25, -54, side * 38.5, -54);
    g.quadraticCurveTo(side * 37, -42, side * 28, -38.5);
    g.closePath();
    g.fillStyle = saLinear(g, side * 15, -40, side * 38, -52, [[0, '#fffde4'], [0.45, '#ffe070'], [1, '#ff8a20']]);
    g.fill();
    g.fillStyle = '#2a1204';
    g.beginPath();
    g.ellipse(side * 27, -46.5, 1.9, 7, side * 0.5, 0, TAU);
    g.fill();
  }
  if (!open) return;
  g.fillStyle = saRadial(g, 0, -4, 1, 0, -2, 28, [[0, 'rgba(255,244,196,0.95)'], [0.4, 'rgba(255,160,50,0.75)'], [1, 'rgba(230,60,10,0)']]);
  g.beginPath();
  g.ellipse(0, -2, 24, 24, 0, 0, TAU);
  g.fill();
}
// 여의주: 유리알 속에 등대 불. 원점 = 가운데
function sbOrb(g) {
  saInkIt(g, saRadial(g, -8, -10, 2, 0, 0, 27, [[0, '#fffbe2'], [0.3, '#ffd27a'], [0.7, '#e07a2c'], [1, '#6a2410']]), p => p.arc(0, 0, 25, 0, TAU), 2.8);
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, 19, Math.PI * 1.08, Math.PI * 1.45);
  g.stroke();
}
function sbOrbGlow(g, hot) {
  g.fillStyle = saRadial(g, 0, 2, 1, 0, 0, 25, hot
    ? [[0, '#ffffff'], [0.4, '#ffe49a'], [0.8, 'rgba(255,120,30,0.8)'], [1, 'rgba(255,60,10,0.2)']]
    : [[0, 'rgba(255,255,240,0.95)'], [0.45, 'rgba(255,206,110,0.8)'], [1, 'rgba(240,110,30,0.15)']]);
  g.beginPath();
  g.arc(0, 0, 25, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.beginPath();
  g.moveTo(1, -18);
  g.quadraticCurveTo(12, -4, 9, 6);
  g.quadraticCurveTo(6, 15, 0, 15);
  g.quadraticCurveTo(-8, 15, -10, 5);
  g.quadraticCurveTo(-9, -3, -4, -7);
  g.quadraticCurveTo(-2, -3, 0, -4);
  g.quadraticCurveTo(-2, -12, 1, -18);
  g.closePath();
  g.fill();
}
// ── 위에서 본 몸(+x가 머리 쪽). 폭 ±44, 마디 간격 SB_SEG ──
export const SB_SEG = 27;
export const sbWithSkin = (skin, draw) => sbSkin(skin, draw); // 몸 밖에 따로 그릴 때: 그 보스의 단계 빛깔로
function sbImuSeg(g) {
  const slab = p => {
    p.moveTo(-25, -40);
    p.quadraticCurveTo(2, -47, 24, -42);
    p.quadraticCurveTo(34, 0, 24, 42);
    p.quadraticCurveTo(2, 47, -25, 40);
    p.quadraticCurveTo(-12, 0, -25, -40);
    p.closePath();
  };
  saInkIt(g, saLinear(g, 0, -46, 0, 46, [[0, SB_SCALE.dark], [0.16, SB_SCALE.mid], [0.4, SB_SCALE.lite], [0.62, SB_SCALE.mid], [1, SB_SCALE.dark]]), slab, 3);
  g.save();
  g.beginPath();
  slab(g);
  g.clip();
  g.lineWidth = 1.8;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 9; j++) {
      const x = -20 + i * 13;
      const y = -44 + j * 11 + (i % 2) * 5.5;
      g.beginPath();
      g.arc(x, y, 6.4, -Math.PI / 2, Math.PI / 2);
      g.strokeStyle = 'rgba(10,18,10,0.55)';
      g.stroke();
      g.beginPath();
      g.arc(x - 1.6, y, 5, -0.9, 0.9);
      g.strokeStyle = 'rgba(222,236,160,0.34)';
      g.stroke();
    }
  }
  g.restore();
  // 옆 갈기와 등지느러미(뒤로 눕는다)
  for (const side of [-1, 1]) saSpikeIt(g, 4, side * 40, Math.PI - side * 0.75, 21, 7, 0, ['#6a2f14', '#d8843a', '#ffe0a0'], 2);
  saSpikeIt(g, 16, 0, Math.PI, 34, 8, 0, ['#ffe6a4', '#e07a30', '#7a2c14'], 2);
}
function sbImuTopHead(g) {
  // 갈기
  for (let i = 0; i < 4; i++) for (const side of [-1, 1]) saSpikeIt(g, -2 - i * 3, side * (12 + i * 9), Math.PI - side * (0.12 + i * 0.24), 46 - i * 3, 10, side * 5, ['#6a2414', '#e07a30', '#ffe6a4'], 2.2);
  // 뿔
  for (const side of [-1, 1]) saSpikeIt(g, 14, side * 18, Math.PI - side * 0.34, 52, 7, side * -7, ['#8a5a30', '#d8ac68', '#fff4d0'], 2.2);
  saInkIt(g, saLinear(g, 0, -42, 0, 42, [[0, SB_SCALE.dark], [0.2, SB_SCALE.mid], [0.44, '#c2ce7a'], [0.66, SB_SCALE.mid], [1, SB_SCALE.dark]]), p => {
    p.moveTo(-6, -34);
    p.quadraticCurveTo(14, -46, 36, -38);
    p.lineTo(46, -46);
    p.lineTo(52, -32);
    p.quadraticCurveTo(76, -26, 96, -20);
    p.quadraticCurveTo(110, -12, 110, 0);
    p.quadraticCurveTo(110, 12, 96, 20);
    p.quadraticCurveTo(76, 26, 52, 32);
    p.lineTo(46, 46);
    p.lineTo(36, 38);
    p.quadraticCurveTo(14, 46, -6, 34);
    p.quadraticCurveTo(4, 0, -6, -34);
    p.closePath();
  }, 3);
  g.strokeStyle = 'rgba(12,22,12,0.6)';
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i < 5; i++) {
    const w = 17 - i * 1.6;
    g.moveTo(26 + i * 13, -w);
    g.quadraticCurveTo(34 + i * 13, 0, 26 + i * 13, w);
  }
  g.moveTo(24, -19);
  g.quadraticCurveTo(66, -13, 92, -9);
  g.moveTo(24, 19);
  g.quadraticCurveTo(66, 13, 92, 9);
  g.stroke();
  for (const side of [-1, 1]) {
    g.fillStyle = '#0c120c';
    g.beginPath();
    g.ellipse(101, side * 7, 3.6, 2.4, side * 0.5, 0, TAU);
    g.fill();
    g.beginPath();
    g.ellipse(52, side * 25, 11, 6.4, side * -0.24, 0, TAU);
    g.fill();
    saInkIt(g, '#d8d088', p => {
      p.moveTo(36, side * 24);
      p.quadraticCurveTo(50, side * 14, 68, side * 20);
      p.quadraticCurveTo(52, side * 21, 38, side * 30);
      p.closePath();
    }, 1.8);
  }
}
function sbImuTopGlow(g) {
  for (const side of [-1, 1]) {
    g.fillStyle = saRadial(g, 53, side * 25.5, 0.5, 53, side * 25.5, 10, [[0, '#fffde4'], [0.5, '#ffe070'], [1, 'rgba(255,130,20,0.1)']]);
    g.beginPath();
    g.ellipse(53, side * 25.6, 10, 5.4, side * -0.24, 0, TAU);
    g.fill();
  }
}
function sbImuTail(g) {
  for (const [a, len] of [[Math.PI - 0.5, 50], [Math.PI + 0.5, 50], [Math.PI, 66]]) saSpikeIt(g, -4, 0, a, len, 13, 0, ['#7a2c14', '#e07a30', '#ffe6a4'], 2.4);
  saInkIt(g, saLinear(g, 0, -18, 0, 18, [[0, SB_SCALE.dark], [0.45, SB_SCALE.lite], [1, SB_SCALE.dark]]), p => {
    p.moveTo(26, -17);
    p.quadraticCurveTo(0, -14, -16, 0);
    p.quadraticCurveTo(0, 14, 26, 17);
    p.closePath();
  }, 2.6);
}
// 긴 몸을 자리 목록대로 그린다. spots(i, out) → i번째 마디(0 = 머리 바로 뒤)의 { x, y, a, s, hide }. 꼬리부터 그려 앞 마디가 뒤를 덮는다
const sbSpot = { x: 0, y: 0, a: 0, s: 1, hide: false };
export function sbSnake(g, n, spots, head, white = 0) {
  for (let i = n - 1; i >= 0; i--) {
    spots(i, sbSpot);
    if (sbSpot.hide) continue;
    g.save();
    g.translate(sbSpot.x, sbSpot.y);
    g.rotate(sbSpot.a);
    g.scale(sbSpot.s, sbSpot.s);
    saDraw(g, i === n - 1 ? 'imuTail' : 'imuSeg', white);
    g.restore();
  }
  if (!head) return;
  g.save();
  g.translate(head.x, head.y);
  g.rotate(head.a);
  if (head.s) g.scale(head.s, head.s);
  sbWhiskers(g, head.time || 0, true);
  saDraw(g, 'imuTop', white);
  g.restore();
}
export function sbSnakeGlow(g, head, halo) {
  g.save();
  g.translate(head.x, head.y);
  g.rotate(head.a);
  if (head.s) g.scale(head.s, head.s);
  halo(112, 0, 74, '#ffb04a', 0.6);
  g.translate(112, 0);
  g.scale(0.8, 0.8);
  saDraw(g, 'orbGlow1');
  g.scale(1.25, 1.25);
  g.translate(-112, 0);
  saDraw(g, 'imuTopGlow');
  g.restore();
}
// 수염: 정면은 콧방울 옆에서 아래로 늘어지고, 위에서 볼 때는 뒤로 흩날린다
function sbWhiskers(g, time, top) {
  g.lineCap = 'round';
  for (const [w, color] of [[6.4, INK], [3, sbTone('#ffd890')]]) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    for (const side of [-1, 1]) {
      const q = Math.sin(time * 3 + side) * 9;
      if (top) {
        g.moveTo(92, side * 16);
        g.bezierCurveTo(100, side * (44 + q), 50, side * (62 + q), 4, side * (56 - q));
      } else {
        g.moveTo(side * 21, -16);
        g.bezierCurveTo(side * 50, -30 + q, side * 62, 14 + q, side * (54 + q), 50 - q * 0.4);
      }
    }
    g.stroke();
  }
}
const SB_NECK = 7;
const sbNeckAt = { x: 0, y: 0, s: 1, a: 0 };
// 목 마디의 자리(0 아래 … SB_NECK 머리). lean = 머리가 앞으로 나온 정도(p.k, 'strike'), 'rear' = 뒤로 젖힌다, 'low' = 늘어졌다
function sbNeckSpot(i, p) {
  const u = i / SB_NECK;
  const o = sbNeckAt;
  const sway = Math.sin(p.time * 1.5) * 9 * (1 - 0.5 * p.k);
  const { mode, k } = p;
  let h = 98;
  let x = Math.sin(u * Math.PI) * -18 + sway * u + p.sway * u * 1.4;
  let bow = 0;
  if (mode === 'rear') { h += 26 * k; x += Math.sin(u * Math.PI) * 16 * k; }
  if (mode === 'strike') { h -= 46 * k; bow = 18 * k * u; x += (p.aim || 0) * 34 * k * u; }
  if (mode === 'low') { h -= 74 * k; x += u * u * 74 * k; bow = 20 * u * k; }
  o.x = x;
  o.y = -56 - h * u + bow + p.crouch * u - p.hop * u;
  o.s = 1.06 - 0.16 * u + (mode === 'strike' ? 0.16 * k * u : 0);
  o.a = Math.sin(u * Math.PI * 1.6 + 0.5) * 0.12 + (mode === 'low' ? 0.5 * u * k : 0);
  return o;
}
function sbImuHeadOn(g, p, draw) {
  const o = sbNeckSpot(SB_NECK, p);
  const s = 1.16 + (p.mode === 'strike' ? 0.2 * p.k : 0) + (p.mode === 'rear' ? 0.05 * p.k : 0);
  g.save();
  g.translate(o.x, o.y + 6);
  g.rotate((p.mode === 'low' ? 0.55 * p.k : 0) + Math.sin(p.time * 1.5 + 0.6) * 0.05 + (p.aim || 0) * 0.12);
  g.scale(s, s);
  draw();
  g.restore();
}
// 여의주는 똬리 위, 목 앞에 뜬다
const sbOrbY = p => -92 + Math.sin(p.time * 2) * 3 + (p.mode === 'low' ? 12 * p.k : 0);
baRegister('imugi', {
  r: 64,
  core: Object.freeze({ x: 0, y: -92, r: 30 }),
  eyes: Object.freeze([Object.freeze([-27, -195, 7]), Object.freeze([27, -195, 7])]),
  top: 278,
  wide: 132,
  cy: -96,
  parts: {
    imuCoil0: [-134, -146, 296, 184, g => sbImuCoil(g, false)],
    imuCoil1: [-134, -146, 296, 184, g => sbImuCoil(g, true)],
    imuNeck: [-52, -30, 104, 58, g => sbImuNeck(g)],
    imuHead0: [-82, -134, 164, 156, g => sbImuHead(g, 0)],
    imuHead1: [-82, -134, 164, 182, g => sbImuHead(g, 1)],
    imuHeadGlow0: [-46, -62, 92, 90, g => sbImuHeadGlow(g, 0)],
    imuHeadGlow1: [-46, -62, 92, 90, g => sbImuHeadGlow(g, 1)],
    orb: [-30, -30, 60, 60, g => sbOrb(g)],
    orbGlow0: [-30, -30, 60, 60, g => sbOrbGlow(g, false)],
    orbGlow1: [-30, -30, 60, 60, g => sbOrbGlow(g, true)],
    imuSeg: [-40, -64, 80, 128, g => sbImuSeg(g)],
    imuTop: [-62, -72, 176, 144, g => sbImuTopHead(g)],
    imuTopGlow: [38, -36, 30, 72, g => sbImuTopGlow(g)],
    imuTail: [-76, -34, 108, 68, g => sbImuTail(g)],
  },
  warm: ['imuCoil0', 'imuNeck', 'imuHead0', 'imuHead1', 'orb', 'imuHeadGlow0', 'imuHeadGlow1', 'orbGlow0', 'imuSeg', 'imuTop', 'imuTopGlow', 'imuTail', 'orbGlow1', 'imuCoil1'],
  body(g, p) {
    g.scale(p.sx, p.sy);
    g.save();
    g.translate(p.sway * 0.5, p.crouch * 0.3);
    const breathe = Math.sin(p.time * 1.8) * 0.012;
    g.scale(1 + breathe, 1 - breathe);
    saDraw(g, p.phase2 ? 'imuCoil1' : 'imuCoil0', p.white);
    g.restore();
    if (p.only === 'coil') return; // 목을 뻗어 무는 동안: 똬리만(목과 머리는 voyageBossFx.paintLunge)
    for (let i = 0; i < SB_NECK; i++) {
      const o = sbNeckSpot(i, p);
      g.save();
      g.translate(o.x, o.y);
      g.rotate(o.a);
      g.scale(o.s, o.s);
      saDraw(g, 'imuNeck', p.white);
      g.restore();
    }
    if (!p.bare) {
      g.save();
      g.translate(p.sway * 0.6, sbOrbY(p));
      saDraw(g, 'orb', p.white);
      g.restore();
    }
    sbImuHeadOn(g, p, () => {
      sbWhiskers(g, p.time, false);
      saDraw(g, p.open > 0.5 ? 'imuHead1' : 'imuHead0', p.white);
    });
  },
  glow(g, p, heat, halo) {
    if (p.only === 'coil') return;
    g.scale(p.sx, p.sy);
    const base = g.globalAlpha;
    if (!p.bare) {
      g.save();
      g.translate(p.sway * 0.6, sbOrbY(p));
      halo(0, 0, 92 + 26 * heat, p.phase2 ? '#ff6a26' : '#ff9a4a', (p.phase2 ? 0.7 : 0.52) * heat);
      g.globalAlpha = base * Math.min(1, 0.7 + 0.3 * heat);
      saDraw(g, p.phase2 ? 'orbGlow1' : 'orbGlow0');
      g.restore();
    }
    sbImuHeadOn(g, p, () => {
      g.globalAlpha = base * p.eyes;
      if (p.eyes > 0.01) {
        for (const side of [-1, 1]) halo(side * 27, -46, 24, '#ffb84a', 0.42 * p.eyes);
        g.translate(0, -46);
        g.scale(1, 0.12 + 0.88 * p.eyes);
        g.translate(0, 46);
        saDraw(g, p.open > 0.5 ? 'imuHeadGlow1' : 'imuHeadGlow0');
      }
      g.globalAlpha = base;
    });
  },
});

// ── 이야기 그림(storyShoreArt.js)이 쓰는 두 가지: 무엇을 감은 몸 한 토막과 앞에서 본 얼굴 ──
// 한 토막 = (x0, y0)에서 (cx, cy)를 지나 (x1, y1)로 휜 굵은 띠: 등가시 → 먹선 → 비늘빛 세 겹 → 반달 비늘
export function sbWrapBand(g, x0, y0, cx, cy, x1, y1, w) {
  const at = u => {
    const v = 1 - u;
    return [v * v * x0 + 2 * v * u * cx + u * u * x1, v * v * y0 + 2 * v * u * cy + u * u * y1, Math.atan2(v * (cy - y0) + u * (y1 - cy), v * (cx - x0) + u * (x1 - cx))];
  };
  const long = Math.hypot(cx - x0, cy - y0) + Math.hypot(x1 - cx, y1 - cy);
  const spikes = Math.max(2, Math.round(long / (w * 0.72)));
  for (let i = 0; i < spikes; i++) {
    const [x, y, a] = at((i + 0.5) / spikes);
    saSpikeIt(g, x + Math.sin(a) * w * 0.4, y - Math.cos(a) * w * 0.4, a - Math.PI / 2 + 0.3, w * 0.46, w * 0.2, w * 0.1, ['#6a2f14', '#d8843a', '#ffe0a0'], w * 0.07);
  }
  g.lineCap = 'round';
  for (const [size, color, up] of [[1.16, INK, 0], [1, SB_SCALE.deep, 0], [0.72, SB_SCALE.mid, 0.1], [0.26, SB_SCALE.lite, 0.24]]) {
    g.strokeStyle = color;
    g.lineWidth = w * size;
    g.beginPath(); g.moveTo(x0, y0 - w * up); g.quadraticCurveTo(cx, cy - w * up, x1, y1 - w * up); g.stroke();
  }
  g.strokeStyle = SB_SCALE.dark;
  g.lineWidth = Math.max(0.7, w * 0.045);
  g.globalAlpha *= 0.62;
  const rows = Math.max(3, Math.round(long / (w * 0.3)));
  for (let i = 0; i < rows; i++) {
    const [x, y, a] = at((i + 0.5) / rows);
    for (let j = 0; j < 3; j++) {
      const off = (j - 1 + (i % 2) * 0.5 - 0.25) * w * 0.29;
      g.beginPath(); g.arc(x - Math.sin(a) * off, y + Math.cos(a) * off, w * 0.15, a - 1.3, a + 1.3); g.stroke();
    }
  }
  g.globalAlpha /= 0.62;
}
export function sbImuFace(g, x, y, s, { time = 0, open = 0, eyes = 1, turn = 0 } = {}) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(s, s);
  sbWhiskers(g, time, false);
  saDraw(g, open > 0.5 ? 'imuHead1' : 'imuHead0', 0);
  if (eyes > 0.01) {
    g.globalAlpha *= Math.min(1, eyes);
    saDraw(g, open > 0.5 ? 'imuHeadGlow1' : 'imuHeadGlow0');
  }
  g.restore();
}
