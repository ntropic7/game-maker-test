// v0.35 항해(갯마을)에서만 쓰는 말과 그림 이름. 등대 마을의 말(등대 · 불씨 · 줄)이 바다에 새어 나오지 않게 한곳에 모은다.
import { VOYAGE_SHIPS } from '../core/voyageTable.js';

export const UV_SHIP_ICONS = Object.freeze(['ship-skiff', 'ship-sail', 'ship-panok', 'ship-turtle']);
export const uvShipName = stage => VOYAGE_SHIPS[Math.max(0, Math.min(VOYAGE_SHIPS.length - 1, stage || 0))].name;

// 장비 고르기 창의 머리
const UV_BOSS_NAME = Object.freeze({ kingCrab: '왕집게', kingOcto: '왕문어', imugi: '이무기' });
export function uvPartHead(from, name) {
  return { title: from === 'ship' ? `${name} 완성!` : `${UV_BOSS_NAME[from] || '보스'} 격침!`, sub: '배에 달 장비를 하나 고르세요' };
}

// 무기별 피해 줄에 나오는 이름 [이름, 아이콘]. 열쇠는 피해의 까닭(damageEnemy의 cause)
export const UV_SOURCES = Object.freeze({
  ram: Object.freeze(['충파', 'em-thorns']),
  shock: Object.freeze(['충파 물결', 'em-thorns']),
  broadside: Object.freeze(['함포', 'em-cannon']),
  powder: Object.freeze(['화약선 폭발', 'em-bombs']),
  whirl: Object.freeze(['소용돌이', 'em-swirl']),
  seaBolt: Object.freeze(['벼락', 'sea-bolt']), // 폭풍 바다의 벼락(번개 속성의 thunder와 다른 까닭)
  cannonball: Object.freeze(['천자총통', 'em-cannon']),
  rocket: Object.freeze(['신기전', 'em-rockets']),
  thorns: Object.freeze(['철갑 가시', 'em-thorns']),
  dragonfire: Object.freeze(['용머리', 'em-dragon']),
  harpoon: Object.freeze(['작살', 'em-harpoon']),
  thunderbomb: Object.freeze(['비격진천뢰', 'em-bombs']),
});
