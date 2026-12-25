// 걸음: 다리를 시계가 아니라 실제로 나아간 거리로 움직인다. 시계로 돌리면 빠른 사람은 발이 땅에서 미끄러져 그림을 밀고 가는 것처럼 보인다(오너 테스트 #9).
// 한 바퀴(두 걸음)에 나아가는 거리는 art/figures의 달리기에서 디딘 발이 땅에 붙어 있게 잰 값이다(월드 단위).
export const GAIT_STRIDE = Object.freeze({ pio: 76, daol: 66, dodam: 72, folk: 62, kid: 47 });
const GAIT_JUMP = 70; // 한 프레임에 이보다 멀리 가면 걸은 것이 아니라 옮겨진 것이다
const gaits = new WeakMap();

function gaitOf(who, now) {
  let g = gaits.get(who);
  if (!g) {
    g = { x: who.x, y: who.y, t: now, p: ((who.id || 0) * 0.37) % 1, step: 0, dt: 0, v: 0, dx: 0, dy: 0 };
    gaits.set(who, g);
  }
  const dt = now - g.t;
  if (dt > 0) {
    const mx = who.x - g.x;
    const my = who.y - g.y;
    const d = Math.hypot(mx, my);
    const seen = dt < 0.25 && d < GAIT_JUMP; // 화면 밖에 있다가 다시 보인 몸은 그사이 걸음을 세지 않는다
    g.step = seen ? d : 0;
    const k = Math.min(1, dt * 12);
    g.v += ((seen ? d / dt : 0) - g.v) * k;
    g.dx += ((seen ? mx / dt : 0) - g.dx) * k;
    g.dy += ((seen ? my / dt : 0) - g.dy) * k;
    g.x = who.x;
    g.y = who.y;
    g.t = now;
    g.dt = dt;
  }
  return g;
}

// 걸음이 돈 바퀴 수. stride = 한 바퀴에 나아가는 거리, most = 1초에 도는 바퀴의 한도(아주 빠르면 다리가 떨리는 것처럼 보여 반만 따라간다)
export function gaitTurn(who, stride, now, most = 3) {
  const g = gaitOf(who, now);
  if (g.step > 0) {
    const turn = g.step / stride;
    const cap = most * g.dt;
    g.p += turn > cap ? cap + (turn - cap) * 0.35 : turn;
    g.step = 0;
  }
  return g.p;
}
// 부드럽게 따라가는 속도 { v, dx, dy }(기울기 · 먼지 · 몸 늘어남이 읽는다). gaitTurn 다음에 부른다
export const gaitSpeed = (who, now) => gaitOf(who, now);

// 제자리에서 한 번 뛰기. k = 0~1: 무릎을 굽혔다가(0~0.2) 차고 올라(0.2~0.8) 내려앉으며 눌린다(0.8~1).
// 돌려주는 것: up = 뜬 높이(월드), sx · sy = 몸의 눌림과 늘어남, shadow = 바닥 그림자의 크기(0~1). 그림자는 바닥에 남고 몸만 뜬다
const HOP = { up: 0, sx: 1, sy: 1, shadow: 1 };
export function hopPose(k, height, deep = 1) {
  if (k < 0.2) {
    const e = Math.sin((k / 0.2) * Math.PI * 0.5);
    HOP.up = 0;
    HOP.sy = 1 - 0.16 * e * deep;
    HOP.sx = 1 + 0.12 * e * deep;
    HOP.shadow = 1 + 0.08 * e;
  } else if (k < 0.8) {
    const u = (k - 0.2) / 0.6;
    const fast = Math.abs(1 - 2 * u); // 뜨고 내릴 때 빠르다 = 길어진다
    HOP.up = height * 4 * u * (1 - u);
    HOP.sy = 1 + (0.13 * fast - 0.03) * deep;
    HOP.sx = 1 - (0.09 * fast - 0.03) * deep;
    HOP.shadow = 1 - 0.38 * 4 * u * (1 - u);
  } else {
    const e = 1 - (k - 0.8) / 0.2;
    HOP.up = 0;
    HOP.sy = 1 - 0.2 * e * e * deep;
    HOP.sx = 1 + 0.16 * e * e * deep;
    HOP.shadow = 1 + 0.12 * e * e;
  }
  return HOP;
}
