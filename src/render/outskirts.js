// 맵 밖의 숲. 카메라가 언제나 주인공을 화면 가운데 두므로(오너 테스트 #9 "화면중심은 캐릭터가 되어야") 맵 끝에 서면 맵 밖이 화면 절반까지 보인다.
// 들어갈 수 없는 곳으로 한눈에 읽히게 빽빽한 나무로 채우고, 멀어질수록 밤에 잠겨 화면 바탕색(OK_NIGHT)으로 사라지게 한다.
// 어둡고 흐려도 되는 자리라 낮은 해상도로 한 장만 굽는다(1740×2310 단위에 8MB 아래). 맵 안쪽은 비워 둔다.
import { createRng } from '../core/rng.js';
import { clamp } from '../core/math.js';
import { prDrawBush, prDrawTree } from './propArt.js';
import { tileCut, tileDraw } from './tiles.js';

export const OK_NIGHT = '#0b1620'; // 화면을 지우는 색(renderer)과 같다
// 가장 넓게 볼 때(펼친 폴드의 보스전 691×867)의 반 화면 + 흔들림. 더 넓은 화면에서는 바탕색이 이어진다
const OK_X = 372;
const OK_TOP = 492;
const OK_BOTTOM = 420;
const OK_SCALE = 0.7;
const OK_SHADES = 5; // 거리에 따라 어두워지는 단계
const OK_BOX = Object.freeze({ w: 84, h: 98, foot: 88 });
const OK_EDGE = Object.freeze({ side: 84, top: 28, bottom: 122 }); // 이 안쪽은 판의 테두리 나무(world.js · ferry.js)가 선다

function okTree(variant, shade, bush) {
  const canvas = document.createElement('canvas');
  canvas.width = OK_BOX.w;
  canvas.height = OK_BOX.h;
  const g = canvas.getContext('2d');
  g.translate(OK_BOX.w / 2, OK_BOX.foot);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  if (bush) prDrawBush(g, variant);
  else prDrawTree(g, variant);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = 0.26 + 0.62 * (shade / (OK_SHADES - 1));
  g.fillStyle = OK_NIGHT;
  g.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

// 조각조각 굽는다(yield마다 부르는 쪽이 쉰다). 돌려주는 값 = { canvas, draw }
// plan = { width, height, trees: 나무 종류들, soil: 나무 사이 땅색, seam: 이만큼 안쪽부터 덮는다(음수 = 맵 밖 땅이 더 칠해져 있다),
//   exits: 길이 나가는 자리 [{ x, y, dx, dy }], road: 길 색, water: [위 끝, 아래 끝] 옆으로 이어지는 강(나무를 심지 않는다) }
export function* buildOutskirts(plan) {
  const { width, height, trees, soil, seam, exits = [], road = null, water = null, wash = null } = plan;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round((width + OK_X * 2) * OK_SCALE);
  canvas.height = Math.round((height + OK_TOP + OK_BOTTOM) * OK_SCALE);
  const g = canvas.getContext('2d');
  g.setTransform(OK_SCALE, 0, 0, OK_SCALE, OK_X * OK_SCALE, OK_TOP * OK_SCALE);
  const rng = createRng(20261225);

  // 땅: 맵 둘레는 숲 그늘, 멀수록 밤
  const away = (x, y) => Math.max(-x, x - width, -y, y - height, 0);
  g.fillStyle = soil;
  g.fillRect(-OK_X, -OK_TOP, width + OK_X * 2, height + OK_TOP + OK_BOTTOM);
  if (road) for (const e of exits) {
    const far = 230;
    const fade = g.createLinearGradient(e.x, e.y, e.x + e.dx * far, e.y + e.dy * far);
    fade.addColorStop(0, road);
    fade.addColorStop(1, 'rgba(11,22,32,0)');
    g.strokeStyle = fade;
    g.lineWidth = 62;
    g.lineCap = 'butt';
    g.beginPath();
    g.moveTo(e.x - e.dx * 34, e.y - e.dy * 34);
    g.lineTo(e.x + e.dx * far, e.y + e.dy * far);
    g.stroke();
  }
  // 안쪽을 오려 낸다. 이음매는 26 폭으로 부드럽게 풀린다
  g.globalCompositeOperation = 'destination-out';
  const L = seam;
  const T = seam;
  const R = width - seam;
  const B = height - seam;
  const soft = 26;
  g.fillStyle = '#000';
  g.fillRect(L + soft, T + soft, R - L - soft * 2, B - T - soft * 2);
  for (const [x0, y0, x1, y1, x, y, w, h] of [
    [L, 0, L + soft, 0, L, T + soft, soft, B - T - soft * 2], [R, 0, R - soft, 0, R - soft, T + soft, soft, B - T - soft * 2],
    [0, T, 0, T + soft, L + soft, T, R - L - soft * 2, soft], [0, B, 0, B - soft, L + soft, B - soft, R - L - soft * 2, soft],
  ]) {
    const fade = g.createLinearGradient(x0, y0, x1, y1);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(1, 'rgba(0,0,0,1)');
    g.fillStyle = fade;
    g.fillRect(x, y, w, h);
  }
  g.globalCompositeOperation = 'source-over';

  // 나무: 뒤(위)에서 앞으로. 길이 나가는 자리는 숲속으로 사라질 때까지 비우고, 강 위로는 가지가 넘어오지 않게 덤불만 둔다
  const arts = new Map();
  const art = (variant, shade, bush) => {
    const key = `${variant}|${shade}|${bush ? 1 : 0}`;
    if (!arts.has(key)) arts.set(key, okTree(variant, shade, bush));
    return arts.get(key);
  };
  const onRoad = (x, y) => exits.some(e => {
    const along = (x - e.x) * e.dx + (y - e.y) * e.dy;
    const side = Math.abs((x - e.x) * e.dy - (y - e.y) * e.dx);
    return along > -70 && along < 250 && side < 52 * (1 - clamp(along / 250, 0, 1)) + 6;
  });
  let row = 0;
  for (let y0 = -OK_TOP + 30; y0 < height + OK_BOTTOM + 70; y0 += 36, row++) {
    if (row % 6 === 5) yield;
    for (let x0 = -OK_X - 10 + (row % 2) * 25; x0 < width + OK_X + 40; x0 += 50) {
      const x = x0 + rng.range(-10, 10);
      const y = y0 + rng.range(-8, 8);
      const pick = rng.next();
      if (x > -OK_EDGE.side && x < width + OK_EDGE.side && y > -OK_EDGE.top && y < height + OK_EDGE.bottom) continue;
      if (onRoad(x, y)) continue;
      if (water && y > water[0] - 14 && y < water[1] + 20) continue;
      const bush = Boolean(water) && y >= water[1] + 20 && y < water[1] + 104;
      const shade = Math.min(OK_SHADES - 1, Math.floor((away(x, y - 30) / 330) * OK_SHADES));
      const size = 1.02 + pick * 0.3;
      g.drawImage(art(bush ? row % 3 : trees[Math.floor(pick * trees.length)], shade, bush), x - (OK_BOX.w / 2) * size, y - OK_BOX.foot * size, OK_BOX.w * size, OK_BOX.h * size);
    }
  }
  // 바깥 끝은 바탕색으로 사라진다
  const edge = (x0, y0, x1, y1, x, y, w, h) => {
    const fade = g.createLinearGradient(x0, y0, x1, y1);
    fade.addColorStop(0, OK_NIGHT);
    fade.addColorStop(1, 'rgba(11,22,32,0)');
    g.fillStyle = fade;
    g.fillRect(x, y, w, h);
  };
  const tall = height + OK_TOP + OK_BOTTOM;
  edge(-OK_X, 0, -OK_X + 210, 0, -OK_X, -OK_TOP, 210, tall);
  edge(width + OK_X, 0, width + OK_X - 210, 0, width + OK_X - 210, -OK_TOP, 210, tall);
  edge(0, -OK_TOP, 0, -OK_TOP + 280, -OK_X, -OK_TOP, width + OK_X * 2, 280);
  edge(0, height + OK_BOTTOM, 0, height + OK_BOTTOM - 230, -OK_X, height + OK_BOTTOM - 230, width + OK_X * 2, 230);

  // v0.32 단계마다 숲도 그 밤의 색을 띤다(칠한 자리에만 덮는다)
  if (wash) {
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = wash[1];
    g.fillStyle = wash[0];
    g.fillRect(-OK_X, -OK_TOP, width + OK_X * 2, height + OK_TOP + OK_BOTTOM);
    g.restore();
  }
  // 맵 안쪽은 비어 있다: 안쪽 조각은 담지 않고, 화면이 안쪽만 보고 있으면 그리지 않는다
  const inside = (x0, y0, x1, y1) => x0 > 30 && y0 > 30 && x1 < width - 30 && y1 < height - 30;
  const tiles = yield* tileCut(canvas, { left: -OK_X, top: -OK_TOP, scale: OK_SCALE, empty: inside });
  return {
    draw(target, camera) {
      const halfW = camera.viewW / 2 + 30;
      const halfH = camera.viewH / 2 + 30;
      if (!inside(camera.x - halfW, camera.y - halfH, camera.x + halfW, camera.y + halfH)) tileDraw(target, tiles, camera, 30);
    },
  };
}
