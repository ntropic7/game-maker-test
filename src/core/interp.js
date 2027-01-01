// v0.19 렌더 보간: 계산은 1/60초 고정인데 90·120Hz 폰 화면은 그보다 자주 그린다. 그대로 그리면 한 프레임 건너 한 번만
// 움직여 덜컥거린다(오너: "이동이 뻑뻑하다"). 계산 한 걸음 전에 위치(px, py)를 기억해 두고, 그릴 때만 이전↔지금 사이
// (alpha = 남은 누적 / STEP)로 옮겨 그린 뒤 되돌린다. 계산(결정론)에는 영향이 없다. 설계: afterlight-v019-stage1.md §8
const INTERP_TELEPORT = 80; // 한 걸음에 이보다 많이 움직였으면(되부름·순간이동) 보간하지 않는다

function interpLists(state) {
  const { tools, elems, voyage } = state; // v0.28 새 무기 · 회오리 · v0.33 독구름
  return [state.line, state.lost, state.enemies, state.shots, state.enemyShots, state.pickups, state.orbiters,
    ...(tools ? interpTools(tools) : []), elems && elems.whirls, elems && elems.clouds, elems && elems.gusts,
    ...(voyage ? [voyage.shells, voyage.rockets, voyage.bombs, voyage.rocks] : [])]; // 갯마을: 거북이 쏜 것 · 흐르는 바위
}
// v0.31 용의 마디 · 해와 달 · 나타났다 사라지는 공격(casts) · 캐릭터 무기까지
function interpTools(tools) {
  const { scatter, snipe, pong, twin, needle, kite, gatling, gatlingEvo, ringshot, ballista } = tools;
  return [tools.top.list, tools.boomerang.list, tools.hoop.list, tools.flail.balls, tools.bubble.list, tools.spray.list, tools.casts, tools.coil.dragon && tools.coil.dragon.seg, tools.sky && tools.sky.list,
    scatter && scatter.list, snipe && snipe.spears, pong && pong.list, pong && pong.table && pong.table.posts, twin && twin.list, twin && twin.shots, needle && needle.list, kite && kite.list,
    gatling && gatling.list, gatlingEvo && gatlingEvo.list, ringshot && ringshot.list, ballista && ballista.bolts]; // v0.39 빛탄 · 쇠뇌의 화살(세워 둔 것은 움직이지 않는다)
}

function interpSingles(state) {
  const { tools, voyage } = state;
  return [state.player, state.boss, state.midboss, state.nuri,
    tools && tools.top.storm, tools && tools.pong && tools.pong.ball, voyage && voyage.cam]; // 갯마을의 창
}

function remember(entity) {
  entity.px = entity.x;
  entity.py = entity.y;
}

// stepNight 바로 전에 부른다
export function snapshotPositions(state) {
  for (const entity of interpSingles(state)) if (entity) remember(entity);
  for (const list of interpLists(state)) {
    if (!list) continue;
    for (let i = 0; i < list.length; i++) remember(list[i]);
  }
}

const interpMoved = [];

function shift(entity, alpha) {
  if (entity.px === undefined || entity.dead) return;
  const dx = entity.x - entity.px;
  const dy = entity.y - entity.py;
  if (dx === 0 && dy === 0) return;
  if (dx * dx + dy * dy > INTERP_TELEPORT * INTERP_TELEPORT) return;
  entity.ix = entity.x;
  entity.iy = entity.y;
  entity.x = entity.px + dx * alpha;
  entity.y = entity.py + dy * alpha;
  interpMoved.push(entity);
}

// 그리기 직전: alpha(0~1)만큼 이전 위치 쪽으로 옮긴다. 반드시 restoreInterpolation과 짝으로 부른다.
export function applyInterpolation(state, alpha) {
  interpMoved.length = 0;
  if (!(alpha < 0.999)) return;
  const a = Math.max(0, alpha);
  for (const entity of interpSingles(state)) if (entity) shift(entity, a);
  for (const list of interpLists(state)) {
    if (!list) continue;
    for (let i = 0; i < list.length; i++) shift(list[i], a);
  }
}

export function restoreInterpolation() {
  for (let i = 0; i < interpMoved.length; i++) {
    const entity = interpMoved[i];
    entity.x = entity.ix;
    entity.y = entity.iy;
  }
  interpMoved.length = 0;
}
