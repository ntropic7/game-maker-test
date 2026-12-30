// v0.35 항해(갯마을)에서만 쓰는 말과 그림 이름. 등대 마을의 말(등대 · 불씨 · 줄)이 바다에 새어 나오지 않게 한곳에 모은다.
import { VOYAGE, VOYAGE_LEGS, VOYAGE_ROUTE, VOYAGE_SHIPS } from '../core/voyageTable.js';
import { GROWTH_COPY } from '../core/growthCopy.js';

export const UV_SHIP_ICONS = Object.freeze(['ship-skiff', 'ship-sail', 'ship-panok', 'ship-turtle']);
export const uvShipName = stage => VOYAGE_SHIPS[Math.max(0, Math.min(VOYAGE_SHIPS.length - 1, stage || 0))].name;

// 장비 고르기 창의 머리
export function uvPartHead(from, name) {
  return { title: from === 'ship' ? `${name} 완성!` : `${GROWTH_COPY.enemies[from] || '보스'} 격침!`, sub: '배에 달 장비를 하나 고르세요' };
}

// ── 단계마다 바다에서 달라지는 것(config STAGE_STEPS의 rule · penalty 자리). 새로 나오는 적이 있으면 mob { name, icon } ──
const UV_STEPS = Object.freeze({
  1: Object.freeze({ rule: '', penalty: '' }),
  2: Object.freeze({ rule: '', penalty: '돌풍이 불면 배가 밀립니다' }),
  3: Object.freeze({ rule: '떨어지는 별에 해적선도 부서집니다', penalty: '별똥별에 맞으면 하트를 잃습니다' }),
  4: Object.freeze({ rule: '어느 바다에서나 유령선이 나타납니다', penalty: '등불이 닿는 곳만 보입니다', mob: Object.freeze({ name: '유령선', icon: 'sea-ghost' }) }),
  5: Object.freeze({ rule: '보스가 처음부터 분노한 상태입니다', penalty: '하트가 거의 회복되지 않습니다' }),
});
export const uvStep = n => UV_STEPS[n] || UV_STEPS[1];
export const uvStepHeal = n => (n > 1 && n < 5 ? `주민 ${VOYAGE.heal[n - 1]}명마다 하트 회복` : '');
// 시작 화면의 "특징" 칸 · 처음 가는 날의 소개 카드
export const UV_TRAIT = Object.freeze({ name: '해전', icon: 'ship-turtle' });
export const UV_PLACE = Object.freeze({ ...UV_TRAIT, what: '배를 몰아 북쪽 바다로 나아갑니다', how: '금이 가서 빛나는 해적선을 들이받으세요' });

// ── 결과 화면: 왜 쓰러졌나(열쇠 = 다친 까닭) ──
export const UV_DEFEAT = Object.freeze({
  hull: '멀쩡한 배에 부딪히면 하트를 잃습니다. 금이 가서 빛나는 배만 들이받으세요.',
  rock: '바위에 부딪히면 하트를 잃습니다. 바위 사이 물길로 지나가세요.',
  powder: '화약배가 터지면 주변이 다 휩쓸립니다. 멀리 떨어지세요.',
  shark: '상어는 잠깐 멈췄다가 똑바로 달려듭니다. 옆으로 피하세요.',
  ball: '해적선은 쏘기 전에 붉게 빛납니다. 그때 자리를 옮기세요.',
  mortar: '하늘에서 떨어지는 포탄은 붉은 원 안에 떨어집니다.',
  surge: '큰 물결에는 끊긴 곳이 하나 있습니다. 그리로 지나가세요.',
  jelly: '해파리는 들이받지 말고 돌아서 가세요.',
  whirl: '소용돌이 가운데로 끌려가면 하트를 잃습니다. 가장자리로 지나가세요.',
  seaBolt: '벼락은 붉은 원 안에 떨어집니다. 멈추지 마세요.',
  skyStar: '별똥별은 붉은 원 안에 떨어집니다.',
  kingCrab: '보스의 몸에 부딪히면 하트를 잃습니다. 노랗게 빛나는 집게만 들이받으세요.',
  clawSlam: '내려친 집게는 잠시 물에 박힙니다. 비켜섰다가 그 집게를 들이받으세요.',
  clawSweep: '집게를 옆으로 휘두를 때는 반대쪽이 비어 있습니다.',
  crabDash: '물속에 숨으면 옆에서 나타나 화면을 가로지릅니다. 붉은 길에서 벗어나세요.',
  kingOcto: '보스의 몸에 부딪히면 하트를 잃습니다. 노랗게 빛나는 다리만 들이받으세요.',
  armSlap: '내려친 다리는 잠시 물에 붙어 있습니다. 비켜섰다가 그 다리를 들이받으세요.',
  armRise: '다리는 배가 가는 쪽에서 솟습니다. 방향을 바꾸며 피하세요.',
  armWhirl: '다리가 돌 때는 도는 쪽으로 같이 도세요.',
  ambush: '문어가 물속으로 사라지면 화면 가운데에서 솟아오릅니다.',
  imugi: '보스의 몸에 부딪히면 하트를 잃습니다. 머리가 노랗게 빛날 때만 들이받으세요.',
  imugiPass: '이무기가 물속에 숨으면 곧 긴 몸으로 바다를 가로지릅니다. 붉은 길에서 벗어나세요.',
  water: '이무기가 입을 벌리면 곧 물을 뱉습니다. 옆으로 피하세요.',
  bolt: '벼락은 배가 가는 쪽에 떨어집니다. 방향을 바꾸며 피하세요.',
  beam: '빛줄기 사이에는 빈 곳이 있습니다.',
  wrap: '이무기가 긴 몸으로 에워싸면 끊긴 틈으로 빠져나오세요.',
});
export const UV_NEXT = '{boss}를 잡으면 더 먼 바다로 나아갑니다'; // 결과 화면의 다음 목표. 바다에는 막 번호가 없다
export const UV_DEFEAT_ANY = '금이 가서 빛나는 배를 계속 들이받으세요. 사람을 많이 태울수록 배가 커지고 하트가 회복됩니다.';

// 어디서 쓰러졌나: 바다의 이름, 보스와 싸우던 때는 보스의 이름(요약 voyage.at)
export const uvWhere = at => (VOYAGE_LEGS[at] ? VOYAGE_LEGS[at].name : GROWTH_COPY.enemies[at] || '');
export const UV_BOSSES = Object.freeze(VOYAGE_ROUTE.map(act => act.boss)); // 결과 화면의 뱃길 줄

// ── 결과 화면의 한 줄: [그림, 글] ──
export function uvRunStats(voyage) {
  const list = [[UV_SHIP_ICONS[voyage.stage] || UV_SHIP_ICONS[0], voyage.ship], ['sea-ram', `충파 ${voyage.rams}번`]];
  if (voyage.chain > 1) list.push(['star', `${voyage.chain}척 연속`]);
  return list;
}

// 들이받은 것은 까닭이 셋으로 적힌다(남은 체력 ram · 물결 shock · 보스의 몸 burst). 표에서는 '충파' 한 줄로 모은다
export function uvShare(byWeapon) {
  const all = byWeapon || {};
  if (!all.shock && !all.broadside) return all; // 등대 마을의 burst는 등대 폭발이다
  const { ram, shock, burst, ...rest } = all;
  const list = [ram, shock, burst].filter(Boolean);
  if (!list.length) return all;
  return { ...rest, ram: { dmg: list.reduce((sum, row) => sum + (Number(row.dmg) || 0), 0), kills: list.reduce((sum, row) => sum + (Number(row.kills) || 0), 0) } };
}
// 무기별 피해 줄에 나오는 이름 [이름, 아이콘]. 열쇠는 피해의 까닭(damageEnemy의 cause)
export const UV_SOURCES = Object.freeze({
  ram: Object.freeze(['충파', 'sea-ram']),
  broadside: Object.freeze(['함포', 'em-cannon']),
  powder: Object.freeze(['화약배 폭발', 'em-bombs']),
  whirl: Object.freeze(['소용돌이', 'em-swirl']),
  seaBolt: Object.freeze(['벼락', 'sea-bolt']), // 폭풍 바다의 벼락(번개 속성의 thunder와 다른 까닭)
  cannonball: Object.freeze(['천자총통', 'em-cannon']),
  rocket: Object.freeze(['신기전', 'em-rockets']),
  thorns: Object.freeze(['철갑 가시', 'em-thorns']),
  dragonfire: Object.freeze(['용머리', 'em-dragon']),
  harpoon: Object.freeze(['작살', 'em-harpoon']),
  thunderbomb: Object.freeze(['비격진천뢰', 'em-bombs']),
});
