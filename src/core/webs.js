// v0.21 거미줄 판(Core-R): 밤거미·왕거미가 뱉은 덩이가 떨어진 자리에 생기는 끈끈한 판. 설계: docs/design/afterlight-v021-growth.md §3.2
// state.webs = [{ id, x, y, r, t, life }]: t는 생긴 뒤 지난 초, life는 전체 수명(초). t ≥ life면 사라진다.
// 판 위에서는 피오(player.js)와 줄 주민(line.js)이 ×ENEMIES.spider.webSlow로 느려진다. 적은 느려지지 않는다(거미의 덫).
// 이 파일은 config·math·run만 읽는다: player.js·line.js가 읽어도 import 순환이 생기지 않게 따로 둔다.
import { ENEMIES } from './config.js';
import { dist2 } from './math.js';
import { emit, newId } from './run.js';

// 거미줄 판 하나를 깐다. 상한(webCap)을 넘으면 가장 오래된 판부터 지운다(성능·화면 가림 방지). 사건 webLand {x, y, r}.
export function addWeb(state, x, y, r = ENEMIES.spider.webR, life = ENEMIES.spider.webLife) {
  if (!state.webs) state.webs = [];
  const web = { id: newId(state), x, y, r, t: 0, life };
  state.webs.push(web);
  const cap = ENEMIES.spider.webCap;
  if (state.webs.length > cap) state.webs.splice(0, state.webs.length - cap);
  emit(state, 'webLand', { x, y, r });
  return web;
}

// 판 나이 먹이기(enemies.updateEnemies가 매 틱 부른다)
export function updateWebs(state, dt) {
  const webs = state.webs;
  if (!webs || !webs.length) return;
  let write = 0;
  for (let read = 0; read < webs.length; read++) {
    const web = webs[read];
    web.t += dt;
    if (web.t < web.life) webs[write++] = web;
  }
  webs.length = write;
}

// (x, y)의 이동 배율: 거미줄 판 위면 webSlow(겹쳐도 한 번만), 아니면 1
export function webSlowAt(state, x, y) {
  const webs = state.webs;
  if (!webs || !webs.length) return 1;
  for (let i = 0; i < webs.length; i++) {
    const web = webs[i];
    if (dist2(x, y, web.x, web.y) < web.r * web.r) return ENEMIES.spider.webSlow;
  }
  return 1;
}
