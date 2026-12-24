// v0.29 화면 가장자리 길잡이 배지: 화면 밖에 있는 것(주민 · 등대 · 보스 · 도둑 부엉이)을 그 모습 그대로 작은 배지로 가리킨다.
// 전에는 민무늬 주황 점이라 주울 것과 헷갈렸고, 무엇이 거기 있는지 알 수 없었다.
// 배지(그림)는 돌리지 않고 꼬리만 방향으로 돌린다. 둘 다 처음 쓸 때 한 번 굽는다. 단위는 CSS 픽셀.
import { TAU } from '../core/math.js';
import { penBlob, penDot, penFigure, penLine, penPart } from './pen.js';
import { figDrawKid, figDrawPerson } from './figureArt.js';
import { baPose, drawBossBody, drawBossGlow } from './bossArt.js';
import { IT_CHEST_FOOT, IT_CHEST_H, IT_CHEST_W, IT_LANTERN, IT_SEAL_FOOT, IT_SEAL_H, IT_SEAL_W, itChestSprite, itLanternSprite, itSealSprite } from './itemArt.js';
import { mbDrawWhole } from './mobArt.js';

const BD_SIZE = 44; // 배지 판 한 변
const BD_R = 13;
const bdCache = new Map();

function bdLamp(g) {
  penFigure(g, () => {
    penPart(g, '#8b92aa', p => { p.ellipse(0, 8.6, 6.4, 2, 0, 0, TAU); p.closePath(); }, { line: 0 });
    penPart(g, '#f2e6d4', p => { p.moveTo(-4, 8.4); p.lineTo(-2.6, -3.4); p.lineTo(2.6, -3.4); p.lineTo(4, 8.4); p.closePath(); }, { shade: '#a898aa', sx: 2, sy: 0, line: 0, inside: c => { c.fillStyle = '#c95b4c'; c.fillRect(-6, 2.2, 12, 3); c.fillRect(-6, -2.4, 12, 2.2); } });
    penPart(g, '#ffd45e', p => { p.rect(-2.6, -7.4, 5.2, 3.6); }, { line: 0.5 });
    penPart(g, '#3d8f88', p => { p.moveTo(-3.8, -7); p.quadraticCurveTo(-2, -10.6, 0, -11); p.quadraticCurveTo(2, -10.6, 3.8, -7); p.closePath(); }, { light: '#8fe0cc', lx: 0.8, ly: 0.8, line: 0.5 });
  }, 1.2);
}
function bdSkull(g) {
  penFigure(g, () => {
    for (const s of [-1, 1]) penPart(g, '#e2b86a', p => { p.moveTo(s * 5, -3.4); p.quadraticCurveTo(s * 10.6, -4, s * 9.4, -10); p.quadraticCurveTo(s * 6.6, -7.6, s * 3, -6.4); p.closePath(); }, { shade: '#8f5a30', light: '#fff0c4', sx: 0.8, sy: 1, lx: 0.6, ly: 0.7, line: 0.5 });
    penPart(g, '#efe4d2', p => { p.moveTo(-6.4, -1); p.quadraticCurveTo(-6.4, -7, 0, -7); p.quadraticCurveTo(6.4, -7, 6.4, -1); p.quadraticCurveTo(6, 2.6, 3.6, 3.6); p.lineTo(3.2, 7.4); p.lineTo(-3.2, 7.4); p.lineTo(-3.6, 3.6); p.quadraticCurveTo(-6, 2.6, -6.4, -1); p.closePath(); }, { shade: '#a89aa8', sx: 1.8, sy: 1, line: 0.6 });
    for (const s of [-1, 1]) penPart(g, '#2a0e18', p => { p.moveTo(s * 1.2, 0.8); p.lineTo(s * 4.8, -1.8); p.quadraticCurveTo(s * 4.8, 1.8, s * 2.4, 2); p.closePath(); }, { line: 0 });
    for (const s of [-1, 1]) penDot(g, '#ff5a3c', s * 3, 0.4, 0.9);
    penLine(g, '#5a4450', 0.8, p => { for (const x of [-1.4, 0, 1.4]) { p.moveTo(x, 4.8); p.lineTo(x, 7.2); } });
  }, 1.2);
}
function bdOwl(g) {
  penFigure(g, () => {
    penPart(g, '#4a63a8', p => { p.moveTo(-8, -9); p.quadraticCurveTo(-3, -6.6, 0, -6.6); p.quadraticCurveTo(3, -6.6, 8, -9); p.quadraticCurveTo(9, 0, 6, 5); p.quadraticCurveTo(0, 10, -6, 5); p.quadraticCurveTo(-9, 0, -8, -9); p.closePath(); }, { shade: '#2a3a72', light: '#8fa8e0', sx: 1.8, sy: 1.6, lx: 0.9, ly: 0.9, line: 0.5 });
    for (const s of [-1, 1]) { penBlob(g, '#f6e6c8', s * 3.3, -1, 3.3, 3.3, 0, { line: 0.6 }); penDot(g, '#ffb23e', s * 3.3, -0.8, 2.2); penDot(g, '#1a0f18', s * 3, -0.8, 1.1); }
    penPart(g, '#e2a848', p => { p.moveTo(-1.4, 1.6); p.lineTo(1.4, 1.6); p.lineTo(0, 4.6); p.closePath(); }, { line: 0.5 });
  }, 1.2);
}
const bdInk = (g, fill, path, line) => { g.beginPath(); path(); g.fillStyle = fill; g.strokeStyle = '#150c1d'; g.lineWidth = line * 2; g.stroke(); g.fill(); };
const bdOval = (g, x, y, rx, ry, fill) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fillStyle = fill; g.fill(); };
function bdHeron(g) {
  // 나루 도둑(해오라기): 흰 뺨, 검푸른 머리깃, 흰 댕기, 붉은 눈, 단검 부리
  bdInk(g, '#5a6476', () => g.ellipse(0, 2.4, 7.2, 8.2, 0, 0, TAU), 1.1);
  bdOval(g, 0, 0.6, 5.4, 3.8, '#eef2f6');
  bdInk(g, '#18222e', () => { g.moveTo(-6.4, -0.4); g.quadraticCurveTo(-6.2, -7.6, 0, -7.8); g.quadraticCurveTo(6.2, -7.6, 6.4, -0.4); g.quadraticCurveTo(0, -3.4, -6.4, -0.4); g.closePath(); }, 0.9);
  g.strokeStyle = '#f4f8fa';
  g.lineWidth = 1.3;
  g.beginPath();
  g.moveTo(4.6, -5.6);
  g.quadraticCurveTo(9, -7, 11.4, -4.4);
  g.stroke();
  bdOval(g, -2.6, -0.6, 1.4, 1.4, '#ff5a4a');
  bdOval(g, 2.6, -0.6, 1.4, 1.4, '#ff5a4a');
  bdInk(g, '#2c3036', () => { g.moveTo(-1, 1.2); g.lineTo(1, 1.2); g.lineTo(0.3, 6.4); g.closePath(); }, 0.6);
}
// 판에서 보는 그 그림을 배지에 담는다: [가운데 x, 가운데 y, 담을 반지름, 그리기]
const bdStamp = (g, canvas, w, h, ox, oy) => g.drawImage(canvas, -ox, -oy, w, h);
const bdBossFace = (g, kind) => { const p = baPose({ s: 1, time: 0.8, shadow: 0 }); drawBossBody(g, kind, p); drawBossGlow(g, kind, p, 1); };
const BD_SCENE = Object.freeze({
  heron: [0, 0, 12, bdHeron],
  gnaw: [4, -11, 23, g => mbDrawWhole(g, 'gnawer', 1, 2)],
  king: [0, -64, 78, g => bdBossFace(g, 'kingBurr')],
  queen: [0, -74, 88, g => bdBossFace(g, 'queenSpider')],
  chest: [0, -17, 25, g => bdStamp(g, itChestSprite(false, false), IT_CHEST_W, IT_CHEST_H, IT_CHEST_W / 2, IT_CHEST_FOOT)],
  goldChest: [0, -17, 25, g => bdStamp(g, itChestSprite(true, false), IT_CHEST_W, IT_CHEST_H, IT_CHEST_W / 2, IT_CHEST_FOOT)],
  lantern: [IT_LANTERN.lx, IT_LANTERN.ly + 4, 16, g => bdStamp(g, itLanternSprite(false), IT_LANTERN.w, IT_LANTERN.h, IT_LANTERN.ox, IT_LANTERN.oy)],
  seal: [0, -14, 19, g => bdStamp(g, itSealSprite(false, '#7fe8d0'), IT_SEAL_W, IT_SEAL_H, IT_SEAL_W / 2, IT_SEAL_FOOT)],
  sealGold: [0, -14, 19, g => bdStamp(g, itSealSprite(true, '#ffd23f'), IT_SEAL_W, IT_SEAL_H, IT_SEAL_W / 2, IT_SEAL_FOOT)],
  kid: [0, -20, 17, g => figDrawKid(g, 0, false, 0, 'idle', 1)],
});
// kind: 'lamp' 등대 · 'boss' · 'thief' · 'folk'(주민 무리) · 이름 있는 사람(보리 · 랑 …) · BD_SCENE의 것
export function bdBadge(kind, color) {
  const key = `${kind}|${color}`;
  let c = bdCache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = BD_SIZE * 2;
  const g = c.getContext('2d');
  g.scale(2, 2);
  g.translate(BD_SIZE / 2, BD_SIZE / 2);
  g.fillStyle = 'rgba(21,12,29,0.95)';
  g.beginPath(); g.arc(0, 0, BD_R + 2.6, 0, TAU); g.fill();
  g.fillStyle = color;
  g.beginPath(); g.arc(0, 0, BD_R + 0.9, 0, TAU); g.fill();
  const back = g.createLinearGradient(0, -BD_R, 0, BD_R);
  back.addColorStop(0, '#3c5673');
  back.addColorStop(1, '#22304a');
  g.fillStyle = back;
  g.beginPath(); g.arc(0, 0, BD_R - 1.1, 0, TAU); g.fill();
  g.save();
  if (kind === 'lamp') { g.scale(1.06, 1.06); bdLamp(g); }
  else if (kind === 'boss') bdSkull(g);
  else if (kind === 'thief' || kind === 'owl') bdOwl(g);
  else if (BD_SCENE[kind]) {
    const [cx, cy, r, draw] = BD_SCENE[kind];
    const k = (BD_R - 1.1) / r;
    g.beginPath(); g.arc(0, 0, BD_R - 1.1, 0, TAU); g.clip();
    g.scale(k, k);
    g.translate(-cx, -cy);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    draw(g);
  }
  else {
    // 사람은 얼굴만: 머리는 테 위로 조금 넘치고 어깨는 테 안에서 잘린다
    g.beginPath(); g.rect(-BD_SIZE, -BD_SIZE, BD_SIZE * 2, BD_SIZE + 2); g.arc(0, 0, BD_R - 1.1, 0, Math.PI); g.clip();
    const tall = kind === 'dodam';
    g.scale(tall ? 0.92 : 1.02, tall ? 0.92 : 1.02);
    g.translate(-1, tall ? 34 : 27.4);
    figDrawPerson(g, 0, false, kind === 'folk' ? { variant: 0 } : { named: kind }, null, false);
  }
  g.restore();
  bdCache.set(key, c);
  return c;
}
// 꼬리: 배지 바깥으로 뾰족하게 나온 화살(오른쪽을 가리키게 구워 두고 돌려 쓴다)
export function bdTail(color) {
  const key = `tail|${color}`;
  let c = bdCache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = BD_SIZE * 2;
  const g = c.getContext('2d');
  g.scale(2, 2);
  g.translate(BD_SIZE / 2, BD_SIZE / 2);
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(20.4, 0); g.lineTo(9.4, -8.4); g.lineTo(9.4, 8.4); g.closePath();
  g.fillStyle = color;
  g.strokeStyle = 'rgba(21,12,29,0.95)';
  g.lineWidth = 3.4;
  g.stroke();
  g.fill();
  bdCache.set(key, c);
  return c;
}
// 화면 좌표 (x, y)에 배지를 그린다. angle = 가리키는 쪽
export function bdDraw(ctx, kind, color, x, y, angle, scale = 1) {
  const s = BD_SIZE * scale;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.drawImage(bdTail(color), -s / 2, -s / 2, s, s);
  ctx.restore();
  ctx.drawImage(bdBadge(kind, color), x - s / 2, y - s / 2, s, s);
}
