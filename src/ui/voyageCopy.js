// v0.38 갯마을에서만 쓰는 말과 그림 이름(돌거북이 등대를 업고 바다를 건너는 밤). 다른 마을과 같은 것은 여기에 적지 않는다.
import { VOYAGE_LEGS, VOYAGE_ROUTE, VOYAGE_STAGES } from '../core/voyageTable.js';
import { GROWTH_COPY } from '../core/growthCopy.js';

export const UV_TURTLE_ICONS = Object.freeze(['turtle-stone', 'turtle-village', 'turtle-fort', 'turtle-iron']);
export const uvTurtleName = stage => VOYAGE_STAGES[Math.max(0, Math.min(VOYAGE_STAGES.length - 1, stage || 0))].name;

// 장비 고르기 창의 머리(from = 'turtle' 거북이 자랐다 | 보스 이름)
export function uvPartHead(from, name) {
  return { title: from === 'turtle' ? `${name} 완성!` : `${GROWTH_COPY.enemies[from] || '보스'} 처치!`, sub: '거북에 달 장비를 하나 고르세요' };
}

// ── 단계마다 바다에서 달라지는 것(config STAGE_STEPS의 rule · penalty · mob 자리) ──
const UV_STEPS = Object.freeze({
  1: Object.freeze({ rule: '', penalty: '', mob: null }),
  2: Object.freeze({ rule: '떼 지어 붉은 길을 따라 바다를 가로지릅니다', penalty: '큰 파도가 바다를 휩쓸고 지나갑니다', mob: 'marlin' }),
  3: Object.freeze({ rule: '물고기가 떨어진 별을 먹으면 별복어가 됩니다', penalty: '별똥별에 맞으면 하트를 잃습니다', mob: 'nova' }),
  4: Object.freeze({ rule: '물에 빠진 사람인 척합니다. 불빛을 비추면 드러납니다', penalty: '불빛 밖은 캄캄하고, 등대 체력이 줄어듭니다', mob: 'lurker' }),
  5: Object.freeze({ rule: '보스가 처음부터 분노한 상태입니다', penalty: '폭풍우와 별똥별, 어둠이 차례로 옵니다. 등대에서 하트가 회복되지 않습니다', mob: null }),
});
export const uvStep = n => UV_STEPS[n] || UV_STEPS[1];
// 시작 화면의 "특징" 칸 · 처음 가는 날의 소개 카드
export const UV_TRAIT = Object.freeze({ name: '돌거북', icon: 'turtle-stone' });
export const UV_PLACE = Object.freeze({ ...UV_TRAIT, what: '돌거북이 등대를 업고 바다를 건넙니다', how: '등대 불빛은 내 배가 있는 쪽을 비춥니다' });

// ── 결과 화면: 왜 쓰러졌나(열쇠 = 다친 까닭) ──
export const UV_DEFEAT = Object.freeze({
  lighthouse: '적이 몰려오는 쪽에 배를 대면 등대 불빛이 그쪽을 비춥니다. 주민을 등대에 태우면 등대가 다시 밝아집니다.',
  moth: '물고기 떼는 등대 불빛 안에서 느려집니다. 떼를 불빛에 넣고 잡으세요.',
  crab: '돌게는 거북 등으로 기어올라 등대를 두드립니다. 오르기 전에 잡으세요.',
  shark: '상어는 붉은 길을 따라 똑바로 달려듭니다. 불빛을 비추면 물러납니다.',
  puffer: '복어는 부풀면 곧 터집니다. 멀리서 잡으면 다른 적이 다칩니다.',
  jelly: '해파리는 붉은 고리가 다 찼을 때만 위험합니다.',
  octo: '주꾸미가 등대로 뱉은 먹물은 불빛에 닿으면 사라집니다.',
  inkball: '주꾸미가 뱉은 먹물은 옆으로 피하세요.',
  eel: '바다뱀은 굽이치며 빠르게 다가옵니다. 가까이 오기 전에 잡으세요.',
  hermit: '소라게는 느리지만 단단합니다. 멀리서부터 때리세요.',
  angler: '초롱아귀는 물기 전에 붉은 원을 보입니다.',
  chomp: '아귀는 물기 전에 붉은 원을 보입니다.',
  bigWave: '큰 파도는 하얀 물길로 지나가거나 거북 뒤에 숨어서 피하세요.',
  marlin: '청새치 떼는 붉은 길을 따라 지나갑니다. 길 밖으로 나가세요.',
  nova: '별복어는 부풀면 크게 터집니다. 등대에 닿기 전에 잡으세요.',
  lurker: '꼬마아귀는 물에 빠진 사람인 척합니다. 등대 불빛을 비추면 드러납니다.',
  whirl: '소용돌이 한가운데에 들어가면 하트를 잃습니다.',
  surge: '큰 물결에는 끊긴 곳이 하나 있습니다. 거북 뒤에 숨어도 됩니다.',
  bolt: '벼락은 붉은 원 안에 떨어집니다. 멈추지 마세요.',
  skyStar: '별똥별은 붉은 원 안에 떨어집니다.',
  mortar: '하늘에서 떨어지는 바위는 붉은 원 안에 떨어집니다.',
  kingCrab: '보스의 몸에 닿으면 하트를 잃습니다.',
  clawSlam: '집게를 치켜들면 붉은 원에서 벗어나세요.',
  clawSweep: '집게를 옆으로 휘두를 때는 반대쪽이 비어 있습니다.',
  crabDash: '물속에 숨으면 옆에서 나타나 화면을 가로지릅니다. 붉은 길에서 벗어나세요.',
  kingOcto: '보스의 몸에 닿으면 하트를 잃습니다.',
  armSlap: '다리가 솟으면 붉은 길에서 벗어나세요.',
  armRise: '다리는 배가 가는 쪽에서 솟습니다. 방향을 바꾸며 피하세요.',
  armWhirl: '다리가 돌 때는 도는 쪽으로 같이 도세요.',
  imugi: '보스의 몸에 닿으면 하트를 잃습니다.',
  imugiPass: '이무기가 물속에 숨으면 곧 긴 몸으로 바다를 가로지릅니다. 붉은 길에서 벗어나세요.',
  imugiLunge: '이무기가 등대로 달려드는 길에서 벗어나세요.',
  water: '이무기가 입을 벌리면 곧 물을 뱉습니다. 옆으로 피하세요.',
  beam: '빛줄기 사이에는 빈 곳이 있습니다.',
  coil: '이무기가 긴 몸으로 에워싸면 끊긴 틈으로 빠져나오세요.',
});
export const UV_NEXT = '{boss}를 잡으면 더 먼 바다로 나아갑니다'; // 결과 화면의 다음 목표. 바다에는 막 번호가 없다
export const UV_DEFEAT_ANY = '주민을 등대에 많이 태울수록 거북이 자라고, 등대 불빛이 굵어집니다.';

// 어디서 쓰러졌나: 바다의 이름, 보스와 싸우던 때는 보스의 이름(요약 voyage.at)
export const uvWhere = at => (VOYAGE_LEGS[at] ? VOYAGE_LEGS[at].name : GROWTH_COPY.enemies[at] || '');
export const UV_BOSSES = Object.freeze(VOYAGE_ROUTE.map(act => act.boss)); // 결과 화면의 뱃길 줄

// 돌거북으로 치른 판인가: v0.37까지의 기록은 해적과 싸우던 배라 거북으로 보이지 않는다(그때는 swept 칸이 없었다)
export const uvTurtleOf = voyage => (voyage && voyage.swept !== undefined ? voyage : null);
// ── 결과 화면의 한 줄: [그림, 글] ──
export const uvRunStats = voyage => (uvTurtleOf(voyage) ? [[UV_TURTLE_ICONS[voyage.stage] || UV_TURTLE_ICONS[0], uvTurtleName(voyage.stage)]] : []);

// 무기별 피해 줄에 나오는 이름 [이름, 아이콘]. 열쇠는 피해의 까닭(damageEnemy의 cause)
export const UV_SOURCES = Object.freeze({
  beam: Object.freeze(['등대 불빛', 'tower']),
  puffer: Object.freeze(['복어 폭발', 'em-bombs']),
  jellypop: Object.freeze(['해파리 폭발', 'jelly']),
  whirl: Object.freeze(['소용돌이', 'em-swirl']),
  seaBolt: Object.freeze(['벼락', 'sea-bolt']), // 폭풍 바다의 벼락(번개 속성의 thunder와 다른 까닭)
  cannonball: Object.freeze(['천자총통', 'em-cannon']),
  rocket: Object.freeze(['신기전', 'em-rockets']),
  thorns: Object.freeze(['철갑 가시', 'em-thorns']),
  dragonfire: Object.freeze(['용머리', 'em-dragon']),
  thunderbomb: Object.freeze(['비격진천뢰', 'em-bombs']),
});
