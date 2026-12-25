// v0.29 캐릭터 설명 카드의 그림(다올 · 도담). 전에는 점과 선으로 그린 SVG라 실제로 조종할 캐릭터가 보이지 않았다.
// 판 안 그림(인물 · 나방 · 불꽃 · 포탑 · 땅)을 그대로 써서 한 번 싸우는 모습을 되풀이한다. 넘치는 연출 없이 "무엇을 하면 무엇이 되는가"만.
// 그림 좌표는 판 단위 240×171(7:5). xsMount(canvas, id, reduced) → 멈추는 함수(동작 줄이기면 한 장만 그리고 null).
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { eaBeat, eaEnemy, eaFlame, eaGlow, eaHero, eaSprite, eaTurn } from '../render/emberArt.js';
import { faTurret } from '../render/formArt.js';
import { gdPaintScene } from '../render/groundArt.js';
import { HERO_GRIP } from '../render/heroFigure.js';
import { VX_KILL, vxBoom, vxDrawBolt, vxHitFrames, vxSwoosh } from '../render/vfxArt.js';

const XS_W = 240;
const XS_H = 240 * 5 / 7;
const xsPop = (g, x, y, r, k) => { if (k >= 0 && k < 1) g.drawImage(vxHitFrames('#ffcf6a')[Math.min(3, Math.floor(k * 4))], x - r, y - r, r * 2, r * 2); };
// 나방 한 마리: at초에 맞아 제 색 연기로 터진다. from → to로 날아온다
function xsMoth(g, clock, t, [x0, y0, x1, y1, on, at], s = 0.6) {
  if (t < on) return;
  const k = clamp((t - on) / Math.max(0.01, at - on), 0, 1);
  const x = lerp(x0, x1, k);
  const y = lerp(y0, y1, k);
  if (t < at) {
    g.save();
    g.globalAlpha *= clamp((t - on) / 0.25, 0, 1);
    eaEnemy(g, x, y, s, clock, x0 * 0.31 + y0);
    g.restore();
  } else {
    vxBoom(g, x, y - 12, 24, (t - at) / 0.42, VX_KILL.moth[2]);
    xsPop(g, x, y - 12, 15, (t - at) / 0.2);
  }
}

// ── 다올: 나방 무리를 실로 한 바퀴 두르면 안쪽이 불탄다 ──
const XS_LOOP = Object.freeze({ x: 124, y: 105, rx: 86, ry: 47, from: 2.5, go: 0.3, close: 2.95, out: 4.15, end: 4.7, round: 436 }); // round = 한 바퀴의 길이(다리는 이만큼 돈다)
const XS_CROWD = Object.freeze([[124, 92], [90, 106], [160, 104], [108, 128], [146, 130], [126, 112]]);
const XS_FIRE = Object.freeze(Array.from({ length: 17 }, (_, i) => {
  const a = i * 2.4;
  const d = 0.2 + 0.7 * Math.sqrt((i + 0.5) / 17);
  return Object.freeze([XS_LOOP.x + Math.cos(a) * XS_LOOP.rx * d, XS_LOOP.y + 4 + Math.sin(a) * XS_LOOP.ry * d]);
}).sort((a, b) => a[1] - b[1]));
const xsLoopAt = q => { const a = XS_LOOP.from + q * TAU; return [XS_LOOP.x + Math.cos(a) * XS_LOOP.rx, XS_LOOP.y + Math.sin(a) * XS_LOOP.ry]; };
function xsDaol(g, clock) {
  const L = XS_LOOP;
  const t = clock % L.end;
  const q = clamp((t - L.go) / (L.close - L.go), 0, 1);
  const lit = clamp((t - L.close) / 0.16, 0, 1) * (1 - clamp((t - L.out) / 0.3, 0, 1));
  if (lit > 0) {
    g.save();
    g.globalAlpha = 0.62 * lit;
    g.fillStyle = '#c8381e';
    g.beginPath();
    g.ellipse(L.x, L.y, L.rx, L.ry, 0, 0, TAU);
    g.fill();
    g.globalAlpha = 0.45 * lit;
    g.fillStyle = '#ff8a2e';
    g.beginPath();
    g.ellipse(L.x, L.y + 2, L.rx * 0.8, L.ry * 0.78, 0, 0, TAU);
    g.fill();
    g.restore();
  }
  // 발자국을 따라 남는 실: 어두운 테 → 색 → 밝은 심(판 안 실과 같은 세 겹)
  const shown = t < L.close ? 1 : lit;
  if (q > 0.004 && shown > 0.01) {
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.globalAlpha = shown;
    g.beginPath();
    const n = Math.max(2, Math.ceil(64 * q));
    for (let i = 0; i <= n; i++) {
      const [x, y] = xsLoopAt((i / n) * q);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    const hot = t >= L.close;
    for (const [w, c] of [[7.6, 'rgba(28,14,40,0.62)'], [4.6, hot ? '#ff9a3a' : '#a98af0'], [1.7, hot ? '#fff1c0' : '#f7f0ff']]) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.stroke();
    }
    g.restore();
  }
  const [hx, hy] = xsLoopAt(q);
  const hop = t > L.close ? clamp((t - L.close) / 0.5, 0, 1) : 0; // 고리를 이으면 폴짝
  const [nx] = xsLoopAt(Math.min(1, q + 0.02));
  const hero = () => { eaHero(g, 'daol', hx, hy + 3, 1, clock, q > 0 && q < 1 ? eaTurn(q * L.round, 'daol', 1) : false, q > 0 && q < 1 ? nx < hx : false, hop); };
  // 불에 타는 나방은 하나씩 터진다. 새로 도는 동안 다음 무리가 모여든다
  const items = XS_CROWD.map(([x, y], i) => [y, () => {
    const at = L.close + 0.35 + i * 0.11;
    if (t < at) xsMoth(g, clock, t + 9, [x, y, x, y, -9, at + 9], 0.6);
    else xsMoth(g, clock, t, [x, y, x, y, -9, at], 0.6);
    const back = clamp((t - (L.end - 0.35)) / 0.35, 0, 1);
    if (back > 0) { g.save(); g.globalAlpha *= back; eaEnemy(g, x, y - (1 - back) * 16, 0.6, clock, x * 0.31 + y); g.restore(); }
  }]);
  if (lit > 0) XS_FIRE.forEach(([x, y], i) => items.push([y, () => eaFlame(g, x, y, 25 + (i % 3) * 4, clock, i, lit)]));
  items.push([hy, hero]);
  items.sort((a, b) => a[0] - b[0]);
  for (const [, draw] of items) draw();
}

// ── 도담: 멈춰 서서 포탑을 세우고, 가까이 온 나방은 망치로 친다 ──
const XS_DODAM_END = 5.6;
const XS_TURRETS = Object.freeze([Object.freeze({ x: 92, y: 126, up: 1.2 }), Object.freeze({ x: 196, y: 132, up: 2.75 })]);
// [온 자리, 맞는 자리, 나타나는 때, 맞는 때, 쏘는 포탑(-1 = 망치)]
const XS_RAID = Object.freeze([
  [20, -6, 52, 66, 0.9, 1.78, 0], [118, -14, 112, 58, 1.2, 2.3, 0], [222, -10, 208, 62, 2.2, 3.2, 1], [16, 18, 50, 82, 2.3, 3.34, 0], [150, -14, 168, 62, 2.7, 3.76, 1], [96, 60, 133, 116, 2.9, 4.18, -1], [236, 30, 218, 84, 3.4, 4.5, 1],
]);
const XS_STEPS = Object.freeze([[-14, 126, 0], [64, 132, 0.75], [64, 132, 1.3], [164, 138, 2.25], [164, 138, XS_DODAM_END]]);
const xsRest = (t, from, to) => (t >= from && t < to ? (t - from) / (to - from) : -1);
function xsDodam(g, clock) {
  const t = clock % XS_DODAM_END;
  let step = 1;
  while (step < XS_STEPS.length - 1 && t >= XS_STEPS[step][2]) step += 1;
  const [ax, ay, at] = XS_STEPS[step - 1];
  const [bx, by, bt] = XS_STEPS[step];
  const k = clamp((t - at) / (bt - at), 0, 1);
  const hx = lerp(ax, bx, k);
  const hy = lerp(ay, by, k);
  const moving = ax !== bx && k < 1;
  // 포탑: 받침이 올라와 통 튀며 선다
  const items = XS_TURRETS.map((tower, i) => [tower.y, () => {
    const up = (t - tower.up) / 0.28;
    if (up <= 0) return;
    const size = 1.3 * (up < 1 ? 0.3 + 0.85 * easeOutCubic(up) + 0.12 * Math.sin(up * Math.PI) : 1.15 - 0.15 * clamp((up - 1) * 2, 0, 1));
    const next = XS_RAID.find(raid => raid[6] === i && t < raid[5] + 0.06) || XS_RAID.filter(raid => raid[6] === i).pop();
    const fire = t - (next[5] - 0.2);
    faTurret(g, tower.x, tower.y, size, Math.atan2(next[3] - 12 - (tower.y - 18), next[2] - tower.x), false, fire >= 0 && fire < 0.12 ? 1 - fire / 0.12 : 0);
    if (up < 1.6) xsPop(g, tower.x, tower.y - 14, 26, up / 1.6);
  }]);
  // 도담: 세우는 동안 두 번 두드리고, 다가온 나방은 크게 휘두른다
  const blow = [xsRest(t, 0.8, 1.02), xsRest(t, 1.02, 1.24), xsRest(t, 2.32, 2.54), xsRest(t, 2.54, 2.76), xsRest(t, 3.98, 4.22)].findIndex(v => v >= 0);
  const swing = [xsRest(t, 0.8, 1.02), xsRest(t, 1.02, 1.24), xsRest(t, 2.32, 2.54), xsRest(t, 2.54, 2.76), xsRest(t, 3.98, 4.22)][blow] ?? -1;
  const dir = blow === 4 || (t > 3.8 && t < 4.6) ? -1 : 1;
  items.push([hy, () => {
    eaGlow(g, '#ffb060', hx, hy - 20, 34, 0.35);
    eaSprite(g, 'dodam', hx, hy, 0.95, { moving, variant: swing >= 0 ? 1 : 0 }, eaBeat(clock, moving && eaTurn(hx - ax, 'dodam', 0.95)), dir < 0);
    if (swing < 0) return;
    const th = lerp(-Math.PI / 2 - 1.05, 0.62, clamp(swing / 0.7, 0, 1) ** 2);
    g.save();
    g.translate(hx + dir * HERO_GRIP.x, hy + HERO_GRIP.y);
    g.rotate((dir < 0 ? Math.PI - th : th) + Math.PI / 2);
    eaSprite(g, 'smithHammer', 0, 0, 1);
    g.restore();
    if (blow === 4) vxSwoosh(g, hx, hy - 20, 30, dir < 0 ? Math.PI + 1.9 : -1.9, dir < 0 ? Math.PI - 0.5 : 0.5, 10, '#ffd27a', 0.85 * clamp(swing * 2, 0, 1));
    else if (swing > 0.68) xsPop(g, hx + 28, hy - 8, 12, (swing - 0.68) / 0.32);
  }]);
  for (const raid of XS_RAID) items.push([lerp(raid[1], raid[3], clamp((t - raid[4]) / (raid[5] - raid[4]), 0, 1)), () => xsMoth(g, clock, t, raid, 0.62)]);
  items.sort((a, b) => a[0] - b[0]);
  for (const [, draw] of items) draw();
  for (const [, , x, y, , hit, by2] of XS_RAID) {
    if (by2 < 0) continue;
    const f = (t - hit + 0.2) / 0.2;
    if (f <= 0 || f >= 1) continue;
    const tower = XS_TURRETS[by2];
    const sx = lerp(tower.x, x, 0.34);
    const sy = lerp(tower.y - 18, y - 12, 0.34);
    vxDrawBolt(g, lerp(sx, x, f), lerp(sy, y - 12, f), x - sx, y - 12 - sy, 6, '#ffb04a');
  }
  // 되풀이 이음매: 끝에서 살짝 어두워졌다가 처음으로
  const seam = Math.max(clamp((t - XS_DODAM_END + 0.3) / 0.3, 0, 1), 1 - clamp(t / 0.25, 0, 1));
  if (seam > 0.01) { g.save(); g.globalAlpha = seam; g.fillStyle = '#16303a'; g.fillRect(0, 0, XS_W, XS_H); g.restore(); }
}

const XS_SCENE = Object.freeze({ weaver: [xsDaol, 3.42, 11], builder: [xsDodam, 4.14, 23] }); // [그리기, 멈춘 그림의 때, 땅 씨앗]
export function xsMount(canvas, id, reduced) {
  const [draw, still, seed] = XS_SCENE[id];
  const w = Math.max(200, canvas.clientWidth || 320);
  const h = Math.max(120, canvas.clientHeight || Math.round((w * 5) / 7));
  const px = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * px);
  canvas.height = Math.round(h * px);
  // 그림 칸을 꽉 채우게 맞춘다(낮은 화면에서는 칸이 납작해진다): 위아래를 조금 자른다
  const k = Math.max(canvas.width / XS_W, canvas.height / XS_H);
  const ox = (canvas.width - XS_W * k) / 2;
  const oy = (canvas.height - XS_H * k) * 0.6;
  const ground = document.createElement('canvas');
  ground.width = canvas.width;
  ground.height = canvas.height;
  const c = ground.getContext('2d');
  c.translate(ox, oy);
  c.scale(k, k);
  gdPaintScene(c, XS_W, XS_H, seed);
  c.setTransform(1, 0, 0, 1, 0, 0);
  const edge = c.createRadialGradient(canvas.width / 2, canvas.height * 0.54, canvas.height * 0.42, canvas.width / 2, canvas.height * 0.54, canvas.width * 0.66);
  edge.addColorStop(0, 'rgba(10,16,34,0)');
  edge.addColorStop(1, 'rgba(10,16,34,0.72)');
  c.fillStyle = edge;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const g = canvas.getContext('2d');
  const paint = clock => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.drawImage(ground, 0, 0);
    g.setTransform(k, 0, 0, k, ox, oy);
    draw(g, clock);
  };
  if (reduced) {
    paint(still);
    return null;
  }
  let raf = 0;
  let start = 0;
  let last = 0;
  const step = now => {
    if (!canvas.isConnected) return;
    raf = requestAnimationFrame(step);
    if (!start) start = now;
    if (now - last < 24) return; // 초당 약 40장
    last = now;
    paint((now - start) / 1000);
  };
  paint(0.3);
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}
