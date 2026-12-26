// 보스 특기가 판에 남기는 것(수치 config BOSS_SPECIAL, 특기는 bossSpecial.js): 왕거미의 알이 여물어 새끼가 나오고, 장수풍뎅이가 달린 길이 탄다.
// 상태: state.fires = [{ x, y, r, at, until }](그림과 봇이 읽는다) · 사건: eggHatch { x, y, n } · fireDrop { x, y, r, life }
import { BOSS_SPECIAL, PLAYER } from './config.js';
import { dist2 } from './math.js';
import { emit } from './run.js';
import { hurtPlayer } from './player.js';
import { spawnEnemy } from './enemies.js';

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
    const n = BOSS_SPECIAL.eggs.brood;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + egg.x;
      spawnEnemy(state, 'spiderling', egg.x + Math.cos(a) * 16, egg.y + Math.sin(a) * 12);
    }
    emit(state, 'eggHatch', { x: egg.x, y: egg.y, n });
  }
}

export function dropFire(state, x, y) {
  const spec = BOSS_SPECIAL.fireRun;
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
