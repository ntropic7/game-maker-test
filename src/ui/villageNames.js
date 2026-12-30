// 마을마다 다른 보스: 판 안의 막 막대 · 결과 화면이 함께 읽는다. 이름은 save.js MONSTER_NAMES(도감과 같은 이름).
import { NIGHTS } from '../core/config.js';
import { MONSTER_NAMES } from '../save.js';

const vnNight = night => NIGHTS[night] || NIGHTS.orchard;
// n막의 보스 종류
export const vnGate = (night, act) => {
  const item = (vnNight(night).acts || NIGHTS.orchard.acts).find(a => a.n === act);
  return item ? item.boss : vnNight(night).boss;
};
export const vnBossName = kind => MONSTER_NAMES[kind] || '보스';
