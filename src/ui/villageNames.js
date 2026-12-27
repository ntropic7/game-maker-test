// v0.33 마을마다 다른 이름과 그림: 판 안의 경고 띠 · 막 막대 · 결과 화면 · 불씨 창이 함께 읽는다.
// 같은 일을 하는 몹도 마을마다 모습과 이름이 다르다(config SHORE_LOOKS). 여기 없는 이름은 save.js MONSTER_NAMES(도감과 같은 이름).
import { NIGHTS } from '../core/config.js';
import { MONSTER_NAMES } from '../save.js';

const vnNight = night => NIGHTS[night] || NIGHTS.orchard;
// n막의 보스 종류
export const vnGate = (night, act) => {
  const item = (vnNight(night).acts || NIGHTS.orchard.acts).find(a => a.n === act);
  return item ? item.boss : vnNight(night).boss;
};
export const vnBossName = kind => MONSTER_NAMES[kind] || '보스';
// 같은 일을 하는 몹의 이 마을 모습(등대벌레 → 불가사리, 부엉이 → 갈매기)
export const vnLook = (night, kind) => vnNight(night).looks?.[kind] || kind;
// 떼로 몰려오는 가장 흔한 몹
const VN_SWARM = Object.freeze({
  orchard: Object.freeze({ wave: '나방 떼가 몰려옵니다!', icon: 'moth', raid: '벌레 떼가 등대로 몰려옵니다!' }),
  shore: Object.freeze({ wave: '돌게 떼가 몰려옵니다!', icon: 'crab', raid: '불가사리 떼가 등대로 몰려옵니다!' }),
});
export const vnSwarm = night => VN_SWARM[night] || VN_SWARM.orchard;
