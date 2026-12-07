// 게임 전체가 공유하는 수학·기하 도구. DOM에 의존하지 않아 Node 테스트에서 그대로 쓴다.

export const TAU = Math.PI * 2;

export const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, value) => (b === a ? 0 : clamp((value - a) / (b - a), 0, 1));
export const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
export const dist = (ax, ay, bx, by) => Math.sqrt(dist2(ax, ay, bx, by));
export const len = (x, y) => Math.sqrt(x * x + y * y);

// 프레임 속도와 무관하게 같은 비율로 목표에 다가가도록 지수 감쇠를 쓴다.
export const damp = (current, target, sharpness, dt) => lerp(current, target, 1 - Math.exp(-sharpness * dt));

export function approach(value, target, step) {
  return value < target ? Math.min(target, value + step) : Math.max(target, value - step);
}

export function wrapAngle(angle) {
  let a = (angle + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

export const easeOutCubic = t => 1 - (1 - t) ** 3;
export const easeInCubic = t => t * t * t;
export const easeInOutSine = t => -(Math.cos(Math.PI * t) - 1) / 2;
export function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}

// 선분 AB와 CD의 교차점. 교차하지 않으면 null, 교차하면 각 선분 위 비율(t, u)과 좌표를 돌려준다.
export function segmentIntersection(ax, ay, bx, by, cx, cy, dx, dy) {
  const rX = bx - ax;
  const rY = by - ay;
  const sX = dx - cx;
  const sY = dy - cy;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-9) return null;
  const qpX = cx - ax;
  const qpY = cy - ay;
  const t = (qpX * sY - qpY * sX) / denom;
  const u = (qpX * rY - qpY * rX) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u, x: ax + rX * t, y: ay + rY * t };
}

export function closestPointOnSegment(px, py, ax, ay, bx, by) {
  const abX = bx - ax;
  const abY = by - ay;
  const lengthSquared = abX * abX + abY * abY;
  const t = lengthSquared ? clamp(((px - ax) * abX + (py - ay) * abY) / lengthSquared, 0, 1) : 0;
  return { x: ax + abX * t, y: ay + abY * t, t };
}

export function distToSegment(px, py, ax, ay, bx, by) {
  const c = closestPointOnSegment(px, py, ax, ay, bx, by);
  return dist(px, py, c.x, c.y);
}

// 짝-홀 규칙. points는 [{x,y}, ...] 형태의 닫힌 다각형(마지막→처음 자동 연결).
export function pointInPolygon(px, py, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i].x;
    const yi = points[i].y;
    const xj = points[j].x;
    const yj = points[j].y;
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function polygonArea(points) {
  let area = 0;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    area += (points[j].x + points[i].x) * (points[j].y - points[i].y);
  }
  return Math.abs(area / 2);
}

export function polygonCentroid(points) {
  let x = 0;
  let y = 0;
  for (const point of points) {
    x += point.x;
    y += point.y;
  }
  return { x: x / points.length, y: y / points.length };
}
