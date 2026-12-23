// 카메라: 플레이어를 부드럽게 따라가고 이동 방향으로 조금 앞을 보여 준다. 충격(trauma)의 제곱에 비례해 흔들린다.
import { clamp, damp } from '../core/math.js';

export const VIEW_WIDTH = 440; // 세로 화면에서 가로로 보이는 월드 크기(단위). 폰 폭이 달라도 보이는 범위가 같다.
// v0.24 펼친 폴드처럼 세로가 짧은 화면(오너 기기 749×702, 앱 폭 560으로 묶여 560×702): 폭에만 맞추면 세로로 551만 보이고
// 위쪽 HUD를 빼면 430쯤이라 적이 코앞에서 나타났다(세로 폰은 780~890). 세로로 적어도 이만큼은 보이게 줌을 낮춘다(그만큼 가로가 넓어진다).
// 780 = 16:9 폰(360×640 · 320×568)이 폭 440에서 보는 세로. 그래서 세로 폰은 모두 그대로고, 세로가 그보다 짧은 화면만 바뀐다
export const VIEW_MIN_HEIGHT = 780;

export function createCamera() {
  return { x: 0, y: 0, zoom: 1, viewW: VIEW_WIDTH, viewH: 800, baseZoom: 1, baseW: VIEW_WIDTH, baseH: 800, trauma: 0, time: 0, offsetX: 0, offsetY: 0, flash: 0, flashColor: '#fff3c4' };
}

export function resizeCamera(camera, cssWidth, cssHeight) {
  camera.zoom = Math.min(cssWidth / VIEW_WIDTH, cssHeight / VIEW_MIN_HEIGHT);
  camera.viewW = cssWidth / camera.zoom;
  camera.viewH = cssHeight / camera.zoom;
  camera.baseZoom = camera.zoom;
  camera.baseW = camera.viewW;
  camera.baseH = camera.viewH;
}

// v0.27 화면 크기로 정한 배율에 k를 곱한다(보스전 물러나기 · 등장 연출 당기기). 보이는 폭 · 높이도 함께 바뀐다
export function zoomCamera(camera, k) {
  camera.zoom = camera.baseZoom * k;
  camera.viewW = camera.baseW / k;
  camera.viewH = camera.baseH / k;
}

export function addTrauma(camera, amount) {
  camera.trauma = Math.min(1, camera.trauma + amount);
  // v0.22 흔들림을 청한 기록: 그다음 렌더에서 흔들림이 0이면 설정(화면 흔들림 끔)이 지운 것이다(renderer가 움직임 줄이기로 읽는다)
  camera.kick = (camera.kick || 0) + amount;
}

export function addFlash(camera, amount, color = '#fff3c4') {
  camera.flash = Math.max(camera.flash, amount);
  camera.flashColor = color;
}

export function snapCamera(camera, x, y, world) {
  camera.x = clampAxis(x, camera.viewW, world.width);
  camera.y = clampAxis(y, camera.viewH, world.height);
}

function clampAxis(value, view, size) {
  // 월드가 화면보다 작으면 가운데 고정, 크면 가장자리 밖을 보여 주지 않는다(살짝 여유를 둔다).
  const margin = 40;
  if (size + margin * 2 <= view) return size / 2;
  return clamp(value, view / 2 - margin, size - view / 2 + margin);
}

export function updateCamera(camera, target, world, dt, lookX = 0, lookY = 0) {
  camera.time += dt;
  const tx = clampAxis(target.x + lookX, camera.viewW, world.width);
  const ty = clampAxis(target.y + lookY, camera.viewH, world.height);
  camera.x = damp(camera.x, tx, 6, dt);
  camera.y = damp(camera.y, ty, 6, dt);
  camera.trauma = Math.max(0, camera.trauma - dt * 1.7);
  camera.flash = Math.max(0, camera.flash - dt * 3.2);
  const shake = camera.trauma * camera.trauma;
  // 서로 다른 주파수의 사인 합으로 무작위처럼 보이되 프레임마다 튀지 않는 흔들림을 만든다.
  const t = camera.time * 38;
  camera.offsetX = shake * 14 * (Math.sin(t * 1.13) * 0.6 + Math.sin(t * 2.71) * 0.4);
  camera.offsetY = shake * 14 * (Math.sin(t * 1.37 + 1.7) * 0.6 + Math.sin(t * 2.29 + 0.4) * 0.4);
}

// 월드 좌표 → 화면(CSS px) 좌표
export function worldToScreen(camera, x, y) {
  return {
    x: (x - camera.x + camera.offsetX) * camera.zoom + (camera.viewW * camera.zoom) / 2,
    y: (y - camera.y + camera.offsetY) * camera.zoom + (camera.viewH * camera.zoom) / 2,
  };
}

export function applyCameraTransform(ctx, camera, pixelRatio) {
  const scale = camera.zoom * pixelRatio;
  ctx.setTransform(scale, 0, 0, scale,
    (camera.viewW / 2 - camera.x + camera.offsetX) * scale,
    (camera.viewH / 2 - camera.y + camera.offsetY) * scale);
}

export function isOnScreen(camera, x, y, pad = 60) {
  return Math.abs(x - camera.x) < camera.viewW / 2 + pad && Math.abs(y - camera.y) < camera.viewH / 2 + pad;
}
