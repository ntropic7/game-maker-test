// 밤 조명: 저해상도 어둠 막에 빛 스프라이트로 구멍을 내고(destination-out), 장면 위에 덮는다.
// 그 위에 따뜻한 색 빛을 더해 "등불이 밝힌 밤" 분위기를 낸다. 그라디언트를 매 프레임 만들지 않아 모바일에서도 가볍다.
// v0.29: 따뜻한 빛을 화면에 하나씩 가산하면 등대 · 등불 · 탄이 겹친 자리가 하얗게 타서 그림이 지워졌다.
// 이제 검은 판(저해상도)에 먼저 모아 섞고(겹쳐도 그 빛의 색까지만 밝아진다) 화면에는 한 번만 더한다. 화면 크기 가산이 한 번이라 더 가볍기도 하다.
import { glowSprite } from './particles.js';

const LIGHT_SCALE = 0.5; // 어둠 막 해상도 비율
const WARM_SCALE = 0.25; // 따뜻한 빛 판의 해상도 비율(번짐이라 거칠어도 된다)
const LIGHT_BANDS = Object.freeze([[1.3, 0.24], [1.08, 0.3], [0.9, 0.36], [0.66, 0.4]]); // 띠의 폭 · 지우는 몫
const WARM_CAP = 0.5; // 빛이 아무리 겹쳐도 화면에 더하는 양의 위 끝(그 빛 색의 비율)

function makeHoleSprite(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(0,0,0,1)');
  gradient.addColorStop(0.45, 'rgba(0,0,0,0.82)');
  gradient.addColorStop(0.75, 'rgba(0,0,0,0.35)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

// 등대 불빛 모양의 구멍: 모양(폭 · 벌어지는 만큼)마다 한 번만 굽고 돌려 붙인다. 겹친 띠 넷이 가장자리를 부드럽게 한다
const LIGHT_FAR = 1.08; // 판정보다 이만큼 멀리까지 스러진다
const beamHoles = new Map();
function beamHole(b, far, wide) {
  const key = `${Math.round((b.half / wide) * 50)}|${Math.round((b.from / b.reach) * 20)}`;
  let canvas = beamHoles.get(key);
  if (canvas) return canvas;
  const w = 256;
  const h = 128;
  canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  const fade = g.createLinearGradient(0, 0, w, 0);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(Math.min(0.4, b.from / b.reach), 'rgba(0,0,0,1)');
  fade.addColorStop(0.72, 'rgba(0,0,0,0.9)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade;
  const near = (b.half / wide) * (h / 2);
  const end = h / 2 / LIGHT_BANDS[0][0];
  for (const [q, k] of LIGHT_BANDS) {
    g.globalAlpha = k;
    g.beginPath();
    g.moveTo(0, h / 2 - near * q);
    g.lineTo(w, h / 2 - end * q);
    g.lineTo(w, h / 2 + end * q);
    g.lineTo(0, h / 2 + near * q);
    g.closePath();
    g.fill();
  }
  if (beamHoles.size > 40) beamHoles.clear();
  beamHoles.set(key, canvas);
  return canvas;
}

export function createLighting() {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const hole = makeHoleSprite();
  const warmCanvas = document.createElement('canvas');
  const warmCtx = warmCanvas.getContext('2d', { alpha: false });
  // 빛 목록은 객체를 재사용한다(프레임마다 빛 수십 개를 새로 만들지 않게). lightCount까지만 유효하다.
  const lights = [];
  let lightCount = 0;
  let dimK = 1; // v0.27 보스 등장 동안 둘레 불빛을 낮춘다(어둠 속에 보스만 남게)
  // 모양 있는 구멍(v0.13 안개 띠): 미리 구운 캔버스의 투명도 그대로 어둠 막을 지운다(둥근 구멍 여러 개보다 싸고 모양이 산다).
  const shapes = [];
  const beams = []; // v0.38 등대 불빛(갯마을): 점점 넓어지는 띠 모양의 구멍
  let lastCount = 0; // 계측: 직전 프레임의 빛 수(구멍·가산)
  let width = 1;
  let height = 1;

  return {
    resize(pixelWidth, pixelHeight) {
      width = Math.max(1, Math.round(pixelWidth * LIGHT_SCALE));
      height = Math.max(1, Math.round(pixelHeight * LIGHT_SCALE));
      canvas.width = width;
      canvas.height = height;
      warmCanvas.width = Math.max(1, Math.round(pixelWidth * WARM_SCALE));
      warmCanvas.height = Math.max(1, Math.round(pixelHeight * WARM_SCALE));
    },
    // 월드 좌표의 빛을 등록한다. warm: 가산할 색(없으면 구멍만), intensity 0~1
    add(x, y, radius, intensity = 1, warm = null, warmAlpha = 0.35) {
      let light = lights[lightCount];
      if (!light) {
        light = { x: 0, y: 0, radius: 0, intensity: 0, warm: null, warmAlpha: 0 };
        lights[lightCount] = light;
      }
      light.x = x;
      light.y = y;
      light.radius = radius;
      light.intensity = intensity * dimK;
      light.warm = warm;
      light.warmAlpha = warmAlpha * dimK;
      lightCount++;
    },
    dim(k) { dimK = k; },
    addShape(image, x, y, w, h, intensity = 1) {
      shapes.push({ image, x, y, w, h, intensity: intensity * dimK });
    },
    // (x, y)에서 a 쪽으로 뻗는 불빛. 반폭 = half + 거리 × tan
    addBeam(x, y, a, from, reach, half, tan, intensity = 1) {
      beams.push({ x, y, a, from, reach, half, tan, intensity: intensity * dimK });
    },
    // camera 변환 정보로 어둠 막을 그리고 main ctx(화면 좌표, setTransform 초기화 상태)에 합성한다.
    render(main, camera, pixelRatio, darkness, tint = '#050a18') {
      const scale = camera.zoom * pixelRatio * LIGHT_SCALE;
      const ox = (camera.viewW / 2 - camera.x + camera.offsetX) * scale;
      const oy = (camera.viewH / 2 - camera.y + camera.offsetY) * scale;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = tint;
      ctx.globalAlpha = darkness;
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < lightCount; i++) {
        const light = lights[i];
        const r = light.radius * scale;
        const x = light.x * scale + ox;
        const y = light.y * scale + oy;
        if (x + r < 0 || y + r < 0 || x - r > width || y - r > height) continue;
        ctx.globalAlpha = Math.min(1, light.intensity);
        ctx.drawImage(hole, x - r, y - r, r * 2, r * 2);
      }
      for (const shape of shapes) {
        const x = shape.x * scale + ox;
        const y = shape.y * scale + oy;
        const w = shape.w * scale;
        const h = shape.h * scale;
        if (x + w < 0 || y + h < 0 || x > width || y > height) continue;
        // 화면 밖 부분은 잘라 그린다(긴 안개 띠의 대부분이 화면 밖이라 채우기 면적이 크게 준다).
        const x0 = Math.max(0, x);
        const x1 = Math.min(width, x + w);
        const iw = shape.image.width;
        const sx = ((x0 - x) / w) * iw;
        const sw = ((x1 - x0) / w) * iw;
        if (sw <= 0.5) continue;
        ctx.globalAlpha = Math.min(1, shape.intensity);
        ctx.drawImage(shape.image, sx, 0, sw, shape.image.height, x0, y, x1 - x0, h);
      }
      shapes.length = 0;
      for (const b of beams) {
        const c = Math.cos(b.a) * scale;
        const n = Math.sin(b.a) * scale;
        const far = b.reach * LIGHT_FAR;
        const wide = (b.half + far * b.tan) * LIGHT_BANDS[0][0];
        ctx.setTransform(c, n, -n, c, b.x * scale + ox, b.y * scale + oy);
        ctx.globalAlpha = Math.min(1, b.intensity);
        ctx.drawImage(beamHole(b, far, wide), 0, -wide, far, wide * 2);
      }
      beams.length = 0;
      main.setTransform(1, 0, 0, 1, 0, 0);
      main.globalCompositeOperation = 'source-over';
      main.globalAlpha = 1;
      main.drawImage(canvas, 0, 0, main.canvas.width, main.canvas.height);
      // 따뜻한 빛 번짐: 검은 판에 섞어 모은 뒤 한 번만 더한다
      const ws = camera.zoom * pixelRatio * WARM_SCALE;
      const wx = (camera.viewW / 2 - camera.x + camera.offsetX) * ws;
      const wy = (camera.viewH / 2 - camera.y + camera.offsetY) * ws;
      const ww = warmCanvas.width;
      const wh = warmCanvas.height;
      let warmed = false;
      for (let i = 0; i < lightCount; i++) {
        const light = lights[i];
        if (!light.warm) continue;
        const r = light.radius * ws * 0.85;
        const x = light.x * ws + wx;
        const y = light.y * ws + wy;
        if (x + r < 0 || y + r < 0 || x - r > ww || y - r > wh) continue;
        if (!warmed) {
          warmed = true;
          warmCtx.globalAlpha = 1;
          warmCtx.fillStyle = '#000';
          warmCtx.fillRect(0, 0, ww, wh);
        }
        warmCtx.globalAlpha = Math.min(1, (light.warmAlpha * Math.min(1, light.intensity)) / WARM_CAP);
        warmCtx.drawImage(glowSprite(light.warm, 128), x - r, y - r, r * 2, r * 2);
      }
      if (warmed) {
        // v0.29 더하기(lighter) → 스크린: 밝은 돌바닥에 빛이 겹쳐도 하얗게 타지 않고 바닥 무늬가 남는다(드는 값은 같다)
        main.globalCompositeOperation = 'screen';
        main.globalAlpha = WARM_CAP;
        main.drawImage(warmCanvas, 0, 0, main.canvas.width, main.canvas.height);
      }
      main.globalAlpha = 1;
      main.globalCompositeOperation = 'source-over';
      lastCount = lightCount;
      lightCount = 0;
    },
    clear() { lightCount = 0; shapes.length = beams.length = 0; },
    count: () => lastCount,
  };
}
