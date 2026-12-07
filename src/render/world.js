// 불씨 과수원 맵: 땅(풀·길·광장)을 오프스크린 캔버스 하나에 미리 그려 두고, 나무·바위·집 같은 소품 목록을 만든다.
// 고정 시드라 매 판 같은 마을이다(장소의 누적감). 월드 1단위 = 미리 그린 땅 1픽셀(어둠 아래라 약간 흐려도 된다).
import { WORLD, ZONES } from '../core/config.js';
import { createRng } from '../core/rng.js';
import { TAU, dist, clamp } from '../core/math.js';
import { BOSS } from '../core/config.js';

const GROUND_SCALE = 1.5; // 땅 캔버스 해상도(월드 1단위당 픽셀). 폰 2배 화면에서 풀잎이 뭉개지지 않게 약간 높인다.

export function buildWorld() {
  const rng = createRng(20261129);
  const width = WORLD.width;
  const height = WORLD.height;
  const lh = WORLD.lighthouse;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * GROUND_SCALE);
  canvas.height = Math.round(height * GROUND_SCALE);
  const ctx = canvas.getContext('2d');
  ctx.scale(GROUND_SCALE, GROUND_SCALE);

  // 바탕: 짙은 밤 풀밭에 색 얼룩을 겹쳐 평면감을 없앤다.
  ctx.fillStyle = '#16302d';
  ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < 140; i++) {
    const x = rng.range(0, width);
    const y = rng.range(0, height);
    const r = rng.range(40, 140);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    const tone = rng.pick(['rgba(40,78,64,0.35)', 'rgba(22,50,48,0.4)', 'rgba(52,84,62,0.25)', 'rgba(18,38,44,0.35)']);
    gradient.addColorStop(0, tone);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // 흙 드러난 자리·이끼 덩어리(구역마다 땅 느낌이 달라지게)
  for (let i = 0; i < 46; i++) {
    const x = rng.range(0, width);
    const y = rng.range(0, height);
    const r = rng.range(18, 46);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    const tone = rng.pick(['rgba(72,62,44,0.45)', 'rgba(60,84,52,0.45)', 'rgba(36,70,58,0.5)']);
    gradient.addColorStop(0, tone);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.7, rng.range(0, 3), 0, TAU);
    ctx.fill();
  }
  // 과수원 이랑: 북동·남서 두 곳에 갈아 놓은 밭줄
  for (const [ox, oy, rows] of [[620, 300, 7], [180, 1000, 6], [760, 1060, 5]]) {
    for (let r = 0; r < rows; r++) {
      const y = oy + r * 16;
      ctx.strokeStyle = 'rgba(64,52,38,0.5)';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ox, y);
      ctx.quadraticCurveTo(ox + 70, y + rng.range(-4, 4), ox + 150, y + rng.range(-3, 3));
      ctx.stroke();
      ctx.strokeStyle = 'rgba(96,120,70,0.4)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  // 등대에서 네 구역으로 뻗은 흙길
  const paths = ZONES.map(zone => ({ from: lh, to: zone.far, mid: { x: (lh.x + zone.x) / 2 + rng.range(-60, 60), y: (lh.y + zone.y) / 2 + rng.range(-60, 60) } }));
  for (const [width2, color] of [[46, 'rgba(58,62,48,0.55)'], [34, 'rgba(84,80,60,0.55)'], [18, 'rgba(106,98,72,0.35)']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width2;
    ctx.lineCap = 'round';
    for (const path of paths) {
      ctx.beginPath();
      ctx.moveTo(path.from.x, path.from.y);
      ctx.quadraticCurveTo(path.mid.x, path.mid.y, path.to.x, path.to.y);
      ctx.stroke();
    }
  }
  // 길 위 자갈
  for (const path of paths) {
    for (let i = 0; i < 70; i++) {
      const t = rng.next();
      const x = (1 - t) ** 2 * path.from.x + 2 * (1 - t) * t * path.mid.x + t * t * path.to.x + rng.range(-14, 14);
      const y = (1 - t) ** 2 * path.from.y + 2 * (1 - t) * t * path.mid.y + t * t * path.to.y + rng.range(-14, 14);
      ctx.fillStyle = rng.pick(['#5b5a4a', '#6e6a54', '#4a4b40']);
      ctx.beginPath();
      ctx.ellipse(x, y, rng.range(1.2, 2.8), rng.range(0.8, 1.8), rng.range(0, 3), 0, TAU);
      ctx.fill();
    }
  }

  // 등대 광장: 둥근 돌바닥
  const plaza = ctx.createRadialGradient(lh.x, lh.y, 10, lh.x, lh.y, 130);
  plaza.addColorStop(0, '#5a5f55');
  plaza.addColorStop(0.75, '#454b45');
  plaza.addColorStop(1, 'rgba(60,66,60,0)');
  ctx.fillStyle = plaza;
  ctx.beginPath();
  ctx.arc(lh.x, lh.y, 130, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,34,32,0.45)';
  ctx.lineWidth = 1.2;
  for (let ring = 1; ring <= 4; ring++) {
    const r = ring * 24;
    const count = 8 + ring * 6;
    ctx.beginPath();
    ctx.arc(lh.x, lh.y, r, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + ring * 0.3;
      ctx.beginPath();
      ctx.moveTo(lh.x + Math.cos(a) * (r - 24), lh.y + Math.sin(a) * (r - 24));
      ctx.lineTo(lh.x + Math.cos(a) * r, lh.y + Math.sin(a) * r);
      ctx.stroke();
    }
  }

  // 보스 무대 둘레: 돌등이 서는 자리를 따라 박힌 낡은 디딤돌
  for (let i = 0; i < 54; i++) {
    const a = (i / 54) * TAU;
    const r = BOSS.lanternDistance + rng.range(-4, 4);
    ctx.fillStyle = rng.pick(['rgba(110,112,100,0.32)', 'rgba(90,94,86,0.32)']);
    ctx.beginPath();
    ctx.ellipse(lh.x + Math.cos(a) * r, lh.y + Math.sin(a) * r, rng.range(5, 8), rng.range(3, 5), a, 0, TAU);
    ctx.fill();
  }
  // 꽃무리(집 근처와 길가에 몰려 핀다)
  for (let i = 0; i < 40; i++) {
    const cx = rng.range(40, width - 40);
    const cy = rng.range(60, height - 40);
    const color = rng.pick(['#e8d27a', '#e89ab0', '#9ec8f0', '#f4f0e0', '#f0a070']);
    for (let j = 0; j < 9; j++) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx + rng.range(-12, 12), cy + rng.range(-8, 8), rng.range(1.1, 2), 0, TAU);
      ctx.fill();
    }
  }

  // 풀잎·꽃·낙엽
  for (let i = 0; i < 2600; i++) {
    const x = rng.range(0, width);
    const y = rng.range(0, height);
    if (dist(x, y, lh.x, lh.y) < 120) continue;
    const kind = rng.next();
    if (kind < 0.82) {
      ctx.strokeStyle = rng.pick(['#2f5a4a', '#3a6a52', '#28493f', '#477a5a']);
      ctx.lineWidth = 1;
      ctx.beginPath();
      const h = rng.range(3, 7);
      ctx.moveTo(x, y);
      ctx.lineTo(x + rng.range(-2, 2), y - h);
      ctx.moveTo(x + 1.5, y);
      ctx.lineTo(x + 1.5 + rng.range(-2, 2), y - h * 0.8);
      ctx.stroke();
    } else if (kind < 0.92) {
      ctx.fillStyle = rng.pick(['#e8d27a', '#e89ab0', '#9ec8f0', '#f4f0e0']);
      ctx.beginPath();
      ctx.arc(x, y, rng.range(1, 1.8), 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = rng.pick(['#8a5a2a', '#a8642e', '#6a4a2a']);
      ctx.beginPath();
      ctx.ellipse(x, y, 2.2, 1.2, rng.range(0, 3), 0, TAU);
      ctx.fill();
    }
  }

  // 소품: 가장자리 숲, 과수원 나무, 바위, 울타리, 마을 집
  const props = [];
  const clearOf = (x, y, pad) => {
    if (dist(x, y, lh.x, lh.y) < 150 + pad) return false;
    for (const zone of ZONES) {
      if (dist(x, y, zone.x, zone.y) < 70 + pad || dist(x, y, zone.far.x, zone.far.y) < 60 + pad) return false;
    }
    for (const path of paths) {
      for (let t = 0; t <= 1; t += 0.05) {
        const px = (1 - t) ** 2 * path.from.x + 2 * (1 - t) * t * path.mid.x + t * t * path.to.x;
        const py = (1 - t) ** 2 * path.from.y + 2 * (1 - t) * t * path.mid.y + t * t * path.to.y;
        if (dist(x, y, px, py) < 34 + pad) return false;
      }
    }
    return props.every(prop => dist(x, y, prop.x, prop.y) > (prop.kind === 'tree' ? 44 : 26));
  };
  // 테두리 숲(맵 끝을 자연스럽게 막는다)
  for (let x = 20; x < width; x += 46) {
    for (const y of [26, height - 6]) props.push({ kind: 'tree', x: x + rng.range(-10, 10), y: y + rng.range(-6, 6), variant: rng.next() < 0.6 ? 3 : rng.int(0, 2), edge: true });
  }
  for (let y = 70; y < height - 20; y += 50) {
    for (const x of [8, width - 8]) props.push({ kind: 'tree', x: x + rng.range(-6, 6), y: y + rng.range(-10, 10), variant: rng.next() < 0.6 ? 3 : rng.int(0, 2), edge: true });
  }
  for (let i = 0; i < 400 && props.filter(p => p.kind === 'tree' && !p.edge).length < 46; i++) {
    const x = rng.range(70, width - 70);
    const y = rng.range(90, height - 60);
    if (clearOf(x, y, 10)) props.push({ kind: 'tree', x, y, variant: rng.int(0, 2) });
  }
  for (let i = 0; i < 300 && props.filter(p => p.kind === 'rock').length < 24; i++) {
    const x = rng.range(60, width - 60);
    const y = rng.range(80, height - 60);
    if (clearOf(x, y, 0)) props.push({ kind: 'rock', x, y, variant: rng.int(0, 2) });
  }
  // 마을 집: 등대 대각선 방향, 보스 무대(반경 320) 밖
  const houses = [];
  for (const angle of [-2.36, -0.78, 0.78, 2.36]) {
    const r = 395;
    const x = lh.x + Math.cos(angle) * r * 0.82;
    const y = lh.y + Math.sin(angle) * r;
    houses.push({ kind: 'house', x, y, variant: houses.length });
  }
  props.push(...houses);
  // 집마다 상자·통 더미
  for (const house of houses) props.push({ kind: 'crates', x: house.x + (house.x < lh.x ? 40 : -40), y: house.y + 6, variant: 0 });
  // 덤불·그루터기·반딧불 버섯
  for (const [kind, count, pad] of [['bush', 30, 0], ['stump', 8, 0], ['mushroom', 14, 0]]) {
    let placed = 0;
    for (let i = 0; i < 400 && placed < count; i++) {
      const x = rng.range(60, width - 60);
      const y = rng.range(80, height - 60);
      if (clearOf(x, y, pad)) { props.push({ kind, x, y, variant: rng.int(0, 2) }); placed++; }
    }
  }
  for (const zone of ZONES) {
    for (let i = 0; i < 2; i++) {
      const a = rng.range(0, TAU);
      const x = zone.x + Math.cos(a) * 78;
      const y = zone.y + Math.sin(a) * 60;
      if (x > 40 && x < width - 40 && y > 60 && y < height - 40) props.push({ kind: 'fence', x, y, variant: 0 });
    }
  }
  // 나무 밑 낙엽(소품 위치가 정해진 뒤 땅에 덧그린다)
  for (const prop of props) {
    if (prop.kind !== 'tree' || prop.edge) continue;
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = rng.pick(['#8a5a2a', '#a8642e', '#6a4a2a', '#c0783a']);
      ctx.beginPath();
      ctx.ellipse(prop.x + rng.range(-26, 26), prop.y + rng.range(-8, 12), 2.2, 1.2, rng.range(0, 3), 0, TAU);
      ctx.fill();
    }
  }
  // 맵 가장자리를 어둡게(숲 그늘)
  const edge = ctx.createLinearGradient(0, 0, 0, height);
  edge.addColorStop(0, 'rgba(4,10,14,0.6)');
  edge.addColorStop(0.06, 'rgba(4,10,14,0)');
  edge.addColorStop(0.94, 'rgba(4,10,14,0)');
  edge.addColorStop(1, 'rgba(4,10,14,0.6)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, width, height);

  // 화면에 보이는 땅 부분만 잘라 그린다.
  function drawGround(target, camera) {
    const halfW = camera.viewW / 2 + 40;
    const halfH = camera.viewH / 2 + 40;
    const sx = clamp(camera.x - halfW, 0, width);
    const sy = clamp(camera.y - halfH, 0, height);
    const ex = clamp(camera.x + halfW, 0, width);
    const ey = clamp(camera.y + halfH, 0, height);
    if (ex > sx && ey > sy) target.drawImage(canvas, sx * GROUND_SCALE, sy * GROUND_SCALE, (ex - sx) * GROUND_SCALE, (ey - sy) * GROUND_SCALE, sx, sy, ex - sx, ey - sy);
  }
  return { canvas, scale: GROUND_SCALE, props, houses, paths, drawGround };
}
