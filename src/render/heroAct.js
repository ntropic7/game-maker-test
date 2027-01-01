// 주인공이 지금 무슨 몸짓을 하는지 정한다(v0.39 오너 테스트 #15 "배를탈거면 배타는 모션 다른행동하면 다른액션이여야지").
// 사건(쏘기 · 베기 · 설치 · 건지기 · 맡기기 · 맞기)과 움직임(달리기 · 노 젓기)을 읽어 손 놓을 자리, 몸의 기울기, 무기가 향한 쪽을 낸다. 그리기는 heroRig.js.
//   뭍: 하는 일이 없으면 null(heroFigure.js의 달리기 · 서기를 그대로 쓴다). 달리는 중이면 다리는 달리고 윗몸만 바뀐다.
//   바다: 배가 가면 두 손으로 노를 젓고 무기는 등에 멘다. 싸울 때는 한 손으로 노를 잡고 한 손으로 쏘거나 벤다. 사람을 건지면 밧줄로 끌어올린다.
// 각도는 화면의 각(0 = 오른쪽, 아래가 +). 몸 안의 자리는 발밑이 원점인 그림 단위이고 늘 오른쪽을 본다(왼쪽을 볼 때는 통째로 뒤집는다)
import { TAU, clamp, damp, lerp, wrapAngle } from '../core/math.js';
import { HR_LEANS, hrBody, hrReach, hrReady, hrHeadOf } from './heroRig.js';
import { hsPin } from './heroSheet.js';
import { vmPoint } from './voyageMesh.js';
import { VS_DECK } from './voyageShipArt.js';

const HA_ART = 0.88; // 그림 단위 하나의 월드 크기(sprites.js 주인공의 art)
const HA_STERN = Object.freeze([6, -39, 10]); // 노를 거는 놋좆: 배의 [옆, 앞, 높이]
// 무기마다의 몸짓. aim = 겨누고 쏜다 · lob = 어깨 너머로 던진다 · raise = 치켜든다 · slash = 벤다 · thrust = 찌른다 · plant = 땅에 내리꽂는다 · push = 두 손으로 민다
export const HERO_MOVES = Object.freeze({
  split: 'aim', scatter: 'aim', gatling: 'aim', snipe: 'aim', pong: 'aim', grenade: 'lob', boomerang: 'lob', bubble: 'lob', firefly: 'raise', ringshot: 'raise', meteor: 'raise', twin: null,
  swatter: 'slash', scissors: 'slash', spray: 'slash', hoop: 'slash', flail: 'slash', needle: 'thrust', lasso: 'lob', kite: 'lob', blaze: 'plant', coil: 'plant', silk: null, orbit: 'raise', gong: 'raise',
  cart: 'push', landmine: null,
});
const HA_KICK = Object.freeze({ split: 0.55, scatter: 1.15, gatling: 0.8, snipe: 1.6, pong: 0.8 }); // 쏠 때 밀리는 만큼
const HA_ACTS = Object.freeze({ // dur = 걸리는 시간(초) · rank = 센 몸짓이 약한 몸짓을 끊는다 · rest = 같은 몸짓을 다시 할 때까지
  lob: { dur: 0.42, rank: 2, rest: 0.5 }, raise: { dur: 0.55, rank: 2, rest: 1.5 }, slash: { dur: 0.36, rank: 2, rest: 0.1 }, thrust: { dur: 0.36, rank: 2, rest: 0.4 },
  plant: { dur: 0.52, rank: 2, rest: 1.9 }, push: { dur: 0.42, rank: 2, rest: 0.5 }, hammer: { dur: 0.36, rank: 3, rest: 0 },
  reach: { dur: 0.5, rank: 3, rest: 0.5 }, haul: { dur: 0.72, rank: 3, rest: 0.35 }, cheer: { dur: 0.95, rank: 4, rest: 1.2 }, ouch: { dur: 0.34, rank: 5, rest: 0 },
});
const HA_BUSY = Object.freeze(['raise', 'plant', 'push', 'hammer', 'haul', 'cheer', 'ouch']); // 두 손을 다 쓰는 몸짓(배에서는 노를 놓는다)
const HA_BACK = Object.freeze({ pio: -2.35, daol: -2.1, dodam: -2.15 }); // 등에 멘 무기의 머리가 향한 쪽
const haSeg = (k, a, b) => clamp((k - a) / (b - a), 0, 1);
const haOut = k => 1 - (1 - k) * (1 - k);
const haIn = k => k * k;
const haWho = state => (state.experiment === 'builder' ? 'dodam' : state.experiment === 'weaver' ? 'daol' : 'pio');

export function createHeroAct() {
  let clock = 0;
  let last = -1; // 마지막으로 자세를 낸 때
  let act = null; // { id, t, dur, rank, a, who }
  const rests = {};
  const aim = { until: -9, a: 0, kickAt: -9, kick: 0 };
  let combo = -1; // 베기는 내려 베기와 올려 베기를 번갈아
  let stroke = 0; // 노 젓는 바퀴
  let speed = 0;
  let face = 1;
  let faceAt = -9;
  let out = null; // 이번 프레임의 자세
  const cur = { on: 0, nx: 0, ny: 0, fx: 0, fy: 0, a: 0, lean: 0, tilt: 0, lift: 0, fresh: true };

  function reset() {
    act = null;
    out = null;
    last = -1;
    Object.assign(aim, { until: -9, kickAt: -9 });
    Object.assign(cur, { on: 0, fresh: true, lean: 0, tilt: 0, lift: 0 });
    for (const id of Object.keys(rests)) delete rests[id];
  }

  // ── 사건 ──
  function start(id, a, extra = null) {
    const spec = HA_ACTS[id];
    if (act && act.rank > spec.rank && act.t < act.dur * 0.85) return;
    if (act && act.rank === spec.rank && act.t < act.dur * 0.72) return;
    if (clock < (rests[id] || -9)) return;
    rests[id] = clock + spec.dur + spec.rest;
    act = { id, t: 0, dur: spec.dur, rank: spec.rank, a, ...extra };
    if (id === 'slash') combo = -combo;
  }
  function shoot(a, kick) {
    aim.a = a;
    aim.until = clock + 0.5;
    if (clock - aim.kickAt > 0.1 || kick > aim.kick) { aim.kickAt = clock; aim.kick = kick; }
  }
  // 가장 가까운 적이 있는 쪽(사건에 각이 없을 때)
  function lookAt(state) {
    const { player } = state;
    let best = 420 * 420;
    let a = player.facing < 0 ? Math.PI : 0;
    for (const foe of state.enemies) {
      if (foe.dead || foe.airborne) continue;
      const d = (foe.x - player.x) ** 2 + (foe.y - player.y) ** 2;
      if (d < best) { best = d; a = Math.atan2(foe.y - player.y, foe.x - player.x); }
    }
    return a;
  }
  function use(state, weapon, a) {
    const move = HERO_MOVES[weapon];
    if (!move) return;
    const to = a === undefined ? lookAt(state) : a;
    if (move === 'aim') shoot(to, HA_KICK[weapon] || 0.7);
    else start(move, to);
  }
  function handle(event, state) {
    if (!state || !state.player) return;
    switch (event.type) {
      case 'shot': {
        if (event.from !== 'pio') return;
        let shot = null;
        for (let i = state.shots.length - 1; i >= 0 && !shot; i--) if (state.shots[i].from === 'pio') shot = state.shots[i];
        use(state, 'split', shot ? Math.atan2(shot.vy, shot.vx) : undefined);
        return;
      }
      case 'toolThrow': use(state, event.id, event.id === 'ringshot' ? undefined : event.a); return;
      case 'toolSwat': use(state, 'swatter', event.a); return;
      case 'toolGong': use(state, 'gong'); return;
      case 'toolPulse': use(state, 'coil'); return;
      case 'fireflies': use(state, 'firefly'); return;
      case 'meteorWarn': use(state, 'meteor'); return;
      case 'castHit': case 'castStart': if (event.weapon && HERO_MOVES[event.weapon]) use(state, event.weapon, event.a); return;
      case 'rigSet': start('hammer', lookAt(state)); return;
      case 'villagerJoined': case 'villagerRecovered': case 'kidFound': case 'moruRescued':
        start(state.voyage ? 'haul' : 'reach', Math.atan2(event.y - state.player.y, event.x - state.player.x), { who: event.id, px: event.x, py: event.y });
        return;
      case 'bankStart': start('cheer', -Math.PI / 2); return;
      case 'playerHit': start('ouch', 0); return;
      default:
    }
  }

  // ── 자세 ── 몸 안의 자리로 손을 놓는다. c = 두 어깨의 가운데, r = 팔 길이를 15로 본 배율
  function strike(T, k, th, c, r) {
    const put = (hand, x, y, side) => { hand.x = c.x + x * r; hand.y = c.y + y * r; if (side) hand.side = side; };
    switch (act.id) {
      case 'slash': {
        const s = haOut(haSeg(k, 0.1, 0.48));
        const mid = clamp(th, -0.9, 0.7);
        const [from, to] = combo > 0 ? [mid - 2.1, mid + 1.1] : [mid + 1.3, mid - 1.9];
        const f = lerp(from, to, s);
        put(T.near, -3 + 14 * Math.cos(f), 3 + 13 * Math.sin(f));
        put(T.far, 9 - 13 * s, 8 - 5 * s);
        T.a = f - combo * 0.5 * (1 - s) + combo * 0.25 * s;
        T.lean = lerp(combo > 0 ? -0.7 : -0.3, combo > 0 ? 1 : 0.5, s);
        T.glow = s * (1 - haSeg(k, 0.6, 1));
        break;
      }
      case 'thrust': {
        const s = haOut(haSeg(k, 0.16, 0.36)) * (1 - 0.35 * haSeg(k, 0.66, 1));
        const f = clamp(th, -1.2, 0.8);
        put(T.near, lerp(-15, 13, s) * Math.cos(f) + 1, lerp(3, 4, s) + 13 * s * Math.sin(f));
        put(T.far, lerp(15, -2, s), lerp(2, 9, s));
        T.a = f;
        T.lean = lerp(-0.7, 1, s);
        T.glow = s * (1 - haSeg(k, 0.55, 1));
        break;
      }
      case 'lob': {
        const s = haOut(haSeg(k, 0.16, 0.46));
        const f = lerp(-2.45, clamp(th, -1, 0.5) + 0.25, s);
        put(T.near, -2 + 14 * Math.cos(f), 1 + 14 * Math.sin(f));
        put(T.far, lerp(14, 0, s), lerp(-5, 9, s));
        T.a = f + 0.5 * (s - 1);
        T.lean = lerp(-0.85, 0.85, s);
        T.glow = haSeg(k, 0, 0.25) * (1 - haSeg(k, 0.5, 1));
        break;
      }
      case 'raise': {
        const up = haOut(haSeg(k, 0, 0.3)) * (1 - haIn(haSeg(k, 0.72, 1)));
        put(T.near, lerp(4, 14, up), lerp(4, -9, up));
        put(T.far, lerp(12, -9, up), lerp(4, 9, up));
        T.a = -Math.PI / 2 + 0.16 + Math.sin(act.t * 44) * 0.05 * up;
        T.lean = -0.5 * up;
        T.lift = 2.5 * up;
        T.glow = up;
        break;
      }
      case 'plant': {
        const up = haOut(haSeg(k, 0, 0.3));
        const s = haIn(haSeg(k, 0.34, 0.5));
        put(T.near, lerp(lerp(3, 12, up), 11, s), lerp(lerp(2, -12, up), 12, s));
        put(T.far, lerp(lerp(9, 14, up), 15, s), lerp(lerp(4, -6, up), 15, s));
        T.a = lerp(-Math.PI / 2 + 0.1, 1.32, s);
        T.both = true;
        T.lean = lerp(-0.6 * up, 1.6, s) * (1 - haSeg(k, 0.82, 1) * 0.6);
        T.glow = s * (1 - haSeg(k, 0.6, 1));
        break;
      }
      case 'push': {
        const s = haOut(haSeg(k, 0.25, 0.5)) * (1 - haSeg(k, 0.75, 1) * 0.5);
        put(T.near, lerp(0, 15, s), 5);
        put(T.far, lerp(6, 20, s), 3);
        T.at = 'back';
        T.lean = lerp(-0.6, 1.2, s);
        break;
      }
      case 'reach': { // 뭍에서 사람을 줄에 세울 때: 그쪽으로 손을 내밀어 부른다
        const s = haOut(haSeg(k, 0, 0.3)) * (1 - haSeg(k, 0.75, 1));
        const f = clamp(th, -1.5, 0.9) + Math.sin(act.t * 20) * 0.22;
        T.far.x = lerp(T.far.x, T.fx + 15 * r * Math.cos(f), s);
        T.far.y = lerp(T.far.y, T.fy + 15 * r * Math.sin(f), s);
        T.far.side = f < -0.5 ? -1 : 1;
        T.lean = 0.5 * s;
        break;
      }
      case 'haul': { // 배에서 사람을 건질 때: 허리를 숙여 밧줄을 잡고 몸을 젖히며 당긴다
        const down = haOut(haSeg(k, 0, 0.2));
        const pull = haSeg(k, 0.26, 0.72);
        const tug = pull + 0.09 * Math.sin(pull * Math.PI * 4); // 두 번에 나눠 당긴다
        put(T.near, lerp(lerp(6, 15, down), 1, tug), lerp(lerp(6, 11, down), 6, tug));
        put(T.far, lerp(lerp(10, 20, down), 6, tug), lerp(lerp(6, 11, down), 5, tug));
        T.at = 'back';
        T.lean = lerp(1.5 * down, -1, tug) * (1 - haSeg(k, 0.86, 1));
        T.pull = haSeg(k, 0.1, 0.2) * (1 - haSeg(k, 0.8, 0.86));
        T.slack = 1 - haSeg(k, 0.26, 0.4);
        break;
      }
      case 'cheer': { // 등대에 사람을 맡길 때: 무기를 번쩍 들고 주먹을 쥔다
        const up = haOut(haSeg(k, 0, 0.16)) * (1 - haIn(haSeg(k, 0.84, 1)));
        const beat = Math.abs(Math.sin(k * Math.PI * 2.5));
        put(T.near, lerp(-4, -12, up), lerp(4, -13 - 2 * beat, up));
        put(T.far, lerp(10, 15, up), lerp(4, -13 - 3 * beat, up), up > 0.4 ? -1 : 1);
        T.a = -1.95 + 0.16 * beat;
        T.lean = -0.45 * up;
        T.lift = 4 * beat * up;
        T.glow = up;
        break;
      }
      case 'ouch': {
        const s = haOut(haSeg(k, 0, 0.2)) * (1 - haSeg(k, 0.7, 1));
        put(T.near, -14 * s, lerp(4, -5, s));
        put(T.far, lerp(10, 17, s), lerp(4, -7, s), -1);
        T.a = -2.5;
        T.lean = -1;
        T.tilt = -0.12 * s;
        T.shut = k < 0.75;
        break;
      }
      default:
    }
  }

  // 이번 프레임의 자세. null = 몸짓 없이 구운 달리기 · 서기를 그린다
  // player.x · y = 발밑(월드), turn = 걸음이 돈 바퀴 수, swing = 도담의 망치 { th, glow } (휘두르거나 치켜든 각). 한 프레임에 여러 번 불러도 처음 낸 자세를 돌려준다
  function pose(player, state, { turn = 0, guard = false, swing = null } = {}) {
    const now = clock;
    if (now === last) return out;
    const { x, y } = player;
    const who = haWho(state);
    const dt = last < 0 || now - last > 0.3 ? 0.016 : now - last;
    last = now;
    if (!hrReady(who) || player.hop !== undefined || player.cheer) { out = null; cur.on = 0; cur.fresh = true; return null; }
    const sea = Boolean(state.voyage);
    const moving = player.moving && !sea;
    const aiming = now < aim.until;
    const busy = Boolean(act) || Boolean(swing) || aiming;
    cur.on = sea ? 1 : clamp(cur.on + (busy ? dt / 0.05 : -dt / 0.14), 0, 1);
    if (!cur.on) { out = null; cur.fresh = true; return null; }
    // 어느 쪽을 보나: 뭍에서 달리면 가는 쪽, 서 있거나 배 위면 하는 일이 있는 쪽
    let dir = player.facing < 0 ? -1 : 1;
    if (!moving && (act || aiming) && !(act && (act.id === 'cheer' || act.id === 'ouch'))) {
      const side = Math.cos(act ? act.a : aim.a);
      const want = Math.abs(side) < 0.2 ? face : side < 0 ? -1 : 1;
      if (want !== face && (now - faceAt > 0.3 || act)) { face = want; faceAt = now; }
      dir = face;
    } else if (now - faceAt > 0.25) { if (dir !== face) faceAt = now; face = dir; } else dir = face;
    if (moving) dir = player.facing < 0 ? -1 : 1;
    const local = a => wrapAngle(dir > 0 ? a : Math.PI - a);
    const T = { near: { x: 0, y: 0, side: 1 }, far: { x: 0, y: 0, side: 1 }, a: 0, at: 'hand', lean: 0, tilt: 0, lift: 0, glow: 0, pull: 0, slack: 0, shut: false, both: false };
    const run = ((Math.floor(turn * 12 + 1e-6) % 12) + 12) % 12;
    const k = act ? clamp(act.t / act.dur, 0, 1) : 0;
    // 몸을 먼저 고른다(어깨의 자리가 거기서 나온다)
    const pick = lean => { let best = 0; for (let i = 1; i < HR_LEANS.length; i++) if (Math.abs(HR_LEANS[i] - lean) < Math.abs(HR_LEANS[best] - lean)) best = i; return best; };
    const lean = pick(cur.lean);
    const shutNow = act && act.id === 'ouch' && k < 0.75 && !moving;
    const body = shutNow ? 'x0' : moving ? `r${run}` : `l${lean}`;
    const pins = hrBody(who, body);
    const r = hrReach(who) / 15;
    const c = { x: (pins.nx + pins.fx) / 2, y: (pins.ny + pins.fy) / 2 };
    T.fx = pins.fx;
    T.fy = pins.fy;
    // 바탕: 무기를 든 채 달리거나 서 있는 몸
    const [cx, cy, ca] = hsPin(who, moving ? `w${run}` : 'i0');
    const sway = Math.sin(now * 2.3);
    Object.assign(T.near, { x: cx, y: cy + (moving ? 0 : sway * 0.5) });
    Object.assign(T.far, { x: 13 + (moving ? 6 * Math.sin(turn * TAU) : 0), y: -18 + sway * 0.4 });
    T.a = hrHeadOf(who, ca);
    let oar = null;
    let hold = 'none';
    if (sea) {
      const { voyage } = state;
      const v = Math.hypot(player.vx || 0, player.vy || 0);
      speed = damp(speed, v, 8, dt);
      const pace = clamp(speed / 170, 0, 1);
      const sailing = speed > 14;
      stroke += dt * (sailing ? lerp(0.75, 1.35, pace) : 0.28);
      const amp = sailing ? lerp(0.6, 1, pace) : 0.22;
      const p = stroke * TAU;
      hold = act && HA_BUSY.includes(act.id) ? 'none' : busy || swing ? 'far' : sailing ? 'both' : 'far';
      if (swing) hold = 'none';
      const [hx, hy] = vmPoint(voyage.turn, 0, VS_DECK.hero[0], VS_DECK.hero[1]);
      const [sx, sy] = vmPoint(voyage.turn, ...HA_STERN);
      const S = { x: ((sx - hx) * dir) / HA_ART, y: (sy - hy) / HA_ART };
      // 손잡이: 밀 때는 앞으로 낮게, 당길 때는 뒤로 높게 돈다. 놓으면 뱃전에 기대 둔다
      const H = hold === 'none' ? { x: 4, y: -11 } : { x: 9 - 9 * amp * Math.cos(p), y: -22 + 4 * amp * Math.sin(p) };
      const d = Math.hypot(H.x - S.x, H.y - S.y) || 1;
      const ux = (H.x - S.x) / d;
      const uy = (H.y - S.y) / d;
      oar = { hx: H.x, hy: H.y, sx: S.x, sy: S.y, dip: hold === 'none' ? 0 : amp * Math.max(0, Math.cos(p + 0.5)), behind: S.y < -12 };
      if (hold === 'both') {
        Object.assign(T.near, { x: H.x - ux * 2, y: H.y - uy * 2 });
        Object.assign(T.far, { x: H.x + ux * 4.5, y: H.y + uy * 4.5 });
        T.at = 'back';
        T.both = true;
      } else if (hold === 'far') { Object.assign(T.far, { x: H.x + ux * 2, y: H.y + uy * 2 }); T.both = true; }
      T.lean = hold === 'none' ? 0 : -Math.cos(p - 0.35) * (hold === 'both' ? 1.1 : 0.4) * amp + 0.1;
      if (hold === 'both') { T.tilt = T.lean * 0.06; T.lift = Math.max(0, -T.lean) * 1.2; } // 당길 때 몸이 젖혀지며 발뒤꿈치가 든다
    }
    const rowLean = T.lean;
    if (aiming && (!act || act.rank < 2) && !swing) {
      const th = clamp(local(aim.a), -1.75, 1);
      const kick = aim.kick * Math.exp(-(now - aim.kickAt) / 0.07);
      const reach = (13.2 - 5.2 * kick) * r;
      const fa = th - 0.2 * kick;
      T.near.x = pins.nx + 2 + reach * Math.cos(fa);
      T.near.y = pins.ny + 1.5 + reach * Math.sin(fa);
      if (hold !== 'far') { T.far.x = T.near.x + 6.5 * Math.cos(fa); T.far.y = T.near.y + 6.5 * Math.sin(fa) + 1; }
      T.a = fa;
      T.lean = (hold === 'far' ? rowLean * 0.5 : 0.35) - 0.8 * kick;
      T.tilt = -0.05 * kick;
      T.glow = clamp(kick * 1.2, 0, 1);
      T.at = 'hand';
    }
    if (act) {
      T.at = 'hand';
      strike(T, k, local(act.a), c, r);
      if (hold === 'far' && oar) { const d = Math.hypot(oar.hx - oar.sx, oar.hy - oar.sy) || 1; T.far.x = oar.hx + ((oar.hx - oar.sx) / d) * 2; T.far.y = oar.hy + ((oar.hy - oar.sy) / d) * 2; T.far.side = 1; }
    }
    if (swing) { // 도담: 두 손으로 자루를 쥐고 머리 위에서 내려친다
      const th = swing.th;
      T.near.x = c.x + (3 + 9.5 * Math.cos(th)) * r;
      T.near.y = c.y + (5 + 9.5 * Math.sin(th)) * r;
      T.far.x = T.near.x - 7 * Math.cos(th);
      T.far.y = T.near.y - 7 * Math.sin(th);
      T.a = th;
      T.at = 'hand';
      T.both = true;
      T.lean = clamp(lerp(-1, 1, (th + 2.6) / 3.2), -1, 1);
      T.glow = swing.glow || 0;
    }
    // 부드럽게 따라간다. 빠른 몸짓은 거의 그대로
    const quick = act || swing || aiming ? 42 : 18;
    if (cur.fresh) Object.assign(cur, { nx: cx, ny: cy, fx: pins.fx + 5, fy: pins.fy + 13, a: hrHeadOf(who, ca), lean: sea ? T.lean : 0, tilt: 0, lift: 0, fresh: false }); // 구운 그림의 손에서 시작한다
    cur.nx = damp(cur.nx, T.near.x, quick, dt);
    cur.ny = damp(cur.ny, T.near.y, quick, dt);
    cur.fx = damp(cur.fx, T.far.x, quick, dt);
    cur.fy = damp(cur.fy, T.far.y, quick, dt);
    cur.a += wrapAngle(T.a - cur.a) * (1 - Math.exp(-quick * dt));
    cur.lean = damp(cur.lean, T.lean, quick * 0.75, dt);
    cur.tilt = damp(cur.tilt, T.tilt + (moving ? cur.lean * 0.07 : (cur.lean - HR_LEANS[lean]) * 0.1), 30, dt);
    cur.lift = damp(cur.lift, T.lift, 30, dt);
    let rope = null;
    if (T.pull > 0.02) {
      const person = state.line.find(v => v.id === act.who);
      const px = person ? person.x : act.px;
      const py = (person ? person.y : act.py) - 12;
      rope = { x: ((px - x) * dir) / HA_ART, y: (py - y) / HA_ART, slack: T.slack };
      if (Math.hypot(rope.x, rope.y) > 120) rope = null;
    }
    out = {
      who, dir, tilt: cur.tilt, lift: cur.lift, body, guard, shade: !sea, at: T.at, glow: T.glow, oar, rope,
      a: T.at === 'back' ? HA_BACK[who] : cur.a, both: T.both,
      near: { x: cur.nx, y: cur.ny, side: T.near.side }, far: { x: cur.fx, y: cur.fy, side: T.far.side },
    };
    return out;
  }

  function update(dt) {
    clock += dt;
    if (act) { act.t += dt; if (act.t >= act.dur) act = null; }
  }
  return { reset, handle, update, pose, now: () => clock, doing: () => (act ? act.id : clock < aim.until ? 'aim' : null) };
}
