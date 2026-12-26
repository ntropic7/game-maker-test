// v0.32 단계가 오를 때마다 보스가 하나씩 달라진다(수치 config STEP_BOSS). 앞 단계에서 바뀐 것은 뒤 단계에서도 그대로 나온다.
//   2단계부터 왕밤송이가 세 번 이어서 구른다(midboss.js) · 3단계부터 왕거미가 새끼 거미 대신 알을 낳는다(queenSpider.js, 부화는 여기)
//   4단계부터 장수풍뎅이가 돌진한 자리에 불이 남는다(boss.js가 dropFire, 닿으면 다친다) · 5단계는 장수풍뎅이가 반쯤 다치면 왕밤송이가 함께 나온다
// 상태: state.fires = [{ x, y, r, at, until }](그림과 봇이 읽는다) · 사건: eggHatch { x, y, n } · fireDrop { x, y, r, life }
import { PLAYER, STEP_BOSS } from './config.js';
import { dist2 } from './math.js';
import { emit } from './run.js';
import { stepInfo } from './difficulty.js';
import { hurtPlayer } from './player.js';
import { spawnEnemy } from './enemies.js';

export const stepBossOn = (state, key) => stepInfo(state).n >= STEP_BOSS[key].from;

// 다 여문 알에서 새끼 거미가 나온다. 왕거미가 없어지면 남은 알도 사라진다
export function hatchEggs(state) {
  let ripe = null;
  const queen = state.director.midboss;
  const alive = queen && !queen.dead && queen.kind === 'queenSpider';
  for (const egg of state.enemies) {
    if (egg.kind !== 'spiderEgg' || egg.dead || (alive && !egg.ready)) continue;
    egg.dead = true;
    egg.dissolved = true;
    if (alive) (ripe ||= []).push(egg);
  }
  for (const egg of ripe || []) {
    const n = STEP_BOSS.eggs.brood;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + egg.x;
      spawnEnemy(state, 'spiderling', egg.x + Math.cos(a) * 16, egg.y + Math.sin(a) * 12);
    }
    emit(state, 'eggHatch', { x: egg.x, y: egg.y, n });
  }
}

export function dropFire(state, x, y) {
  const spec = STEP_BOSS.fire;
  (state.fires ||= []).push({ x, y, r: spec.r, at: state.t + spec.lag, until: state.t + spec.life });
  emit(state, 'fireDrop', { x, y, r: spec.r, life: spec.life });
}

export function updateBossFires(state) {
  const fires = state.fires;
  if (!fires || !fires.length) return;
  const { player } = state;
  for (let i = fires.length - 1; i >= 0; i--) {
    const fire = fires[i];
    if (state.t >= fire.until) { fires.splice(i, 1); continue; }
    if (state.t < fire.at) continue;
    if (dist2(player.x, player.y, fire.x, fire.y) < (fire.r + PLAYER.hurtRadius * 0.4) ** 2) hurtPlayer(state, 'bossFire');
  }
}
