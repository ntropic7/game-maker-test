// 한 손 조작: 화면 아무 곳이나 누른 지점이 조이스틱 중심이 된다. 손가락이 반경을 넘으면 중심이 따라와 방향 전환이 늦지 않다.
// PC에서는 WASD·방향키를 쓴다. 테스트·봇은 setOverride로 같은 입력 경로를 사용한다.
const KEY_DIRECTIONS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

// v0.19 조이스틱: 중심에서 deadPx 안은 정지, fullPx에서 최고 속도(예전에는 반경 58 전체에 비례해 너무 많이 끌어야 했다).
// 중심이 따라오는 반경(radius)은 그대로 두어 방향 전환은 즉시 반영된다.
export function createInput(surface, { radius = 56, deadPx = 5, fullPx = 28 } = {}) {
  const stick = { active: false, id: null, ox: 0, oy: 0, kx: 0, ky: 0, radius };
  const pressed = new Set();
  let override = null;
  let enabled = true;
  let anyInputAt = 0;
  // 불씨 심지: 0.15초 넘게 누르고 있다가 뗀 순간(또는 스페이스)을 한 번 알린다. 짧은 탭은 무시한다(config HEAT.holdMs와 같은 값).
  let downAt = 0;
  let pendingRelease = false;

  const local = event => {
    const rect = surface.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const onDown = event => {
    if (!enabled || stick.active) return;
    event.preventDefault();
    const point = local(event);
    stick.active = true;
    stick.id = event.pointerId;
    stick.ox = stick.kx = point.x;
    stick.oy = stick.ky = point.y;
    anyInputAt = performance.now();
    downAt = anyInputAt;
    surface.setPointerCapture?.(event.pointerId);
  };
  const onMove = event => {
    if (!stick.active || event.pointerId !== stick.id) return;
    const point = local(event);
    let dx = point.x - stick.ox;
    let dy = point.y - stick.oy;
    const length = Math.hypot(dx, dy);
    if (length > radius) {
      // 중심을 손가락 쪽으로 끌어와 반대 방향 전환이 즉시 반영되게 한다.
      stick.ox = point.x - (dx / length) * radius;
      stick.oy = point.y - (dy / length) * radius;
      dx = point.x - stick.ox;
      dy = point.y - stick.oy;
    }
    stick.kx = stick.ox + dx;
    stick.ky = stick.oy + dy;
  };
  const onUp = event => {
    if (event.pointerId !== stick.id) return;
    if (performance.now() - downAt >= 150) pendingRelease = true;
    stick.active = false;
    stick.id = null;
    surface.releasePointerCapture?.(event.pointerId);
  };
  const onKeyDown = event => {
    if (enabled && event.code === 'Space') {
      event.preventDefault();
      pendingRelease = true;
      return;
    }
    if (!enabled || !KEY_DIRECTIONS[event.code]) return;
    event.preventDefault();
    pressed.add(event.code);
    anyInputAt = performance.now();
  };
  const onKeyUp = event => pressed.delete(event.code);
  const reset = () => {
    stick.active = false;
    stick.id = null;
    pressed.clear();
    pendingRelease = false;
  };

  surface.addEventListener('pointerdown', onDown);
  surface.addEventListener('pointermove', onMove);
  surface.addEventListener('pointerup', onUp);
  surface.addEventListener('pointercancel', onUp);
  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', onKeyUp);
  addEventListener('blur', reset);

  return {
    stick,
    // 크기 0~1의 이동 벡터
    vector() {
      if (override) return override;
      let x = 0;
      let y = 0;
      for (const code of pressed) {
        x += KEY_DIRECTIONS[code][0];
        y += KEY_DIRECTIONS[code][1];
      }
      if (x || y) {
        const length = Math.hypot(x, y);
        return { x: x / length, y: y / length };
      }
      if (!stick.active) return { x: 0, y: 0 };
      const dx = stick.kx - stick.ox;
      const dy = stick.ky - stick.oy;
      const length = Math.hypot(dx, dy);
      if (length < deadPx) return { x: 0, y: 0 };
      // 정지 구간 밖은 0부터 다시 늘려 미세 조작이 튀지 않게 하고, fullPx에서 최고 속도에 닿는다.
      const scaled = Math.min(1, (length - deadPx) / (fullPx - deadPx));
      return { x: (dx / length) * scaled, y: (dy / length) * scaled };
    },
    setOverride(vector) { override = vector ? { x: vector.x, y: vector.y } : null; if (vector && vector.released) pendingRelease = true; },
    // 뗀 순간을 한 번만 돌려준다(그다음 시뮬 한 걸음에만 실린다).
    consumeRelease() {
      const value = pendingRelease;
      pendingRelease = false;
      return value;
    },
    setEnabled(value) { enabled = value; if (!value) reset(); },
    lastInputAt: () => anyInputAt,
    reset,
  };
}
