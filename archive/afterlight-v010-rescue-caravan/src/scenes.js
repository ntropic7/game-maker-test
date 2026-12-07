export const ZONES = Object.freeze([
  { id: 'ember', name: '불씨 과수원', chapter: '1-1', subtitle: '누리와 주민을 구출하세요.', durationMs: 360000, rescueGoal: 12, sky: '#091a28', ground: '#173b3b', accent: '#ffbf69', bossName: '잿불 장수풍뎅이' },
  { id: 'marsh', name: '안개 습지', chapter: '1-2', subtitle: '준비 중', durationMs: 360000, rescueGoal: 14, sky: '#10273a', ground: '#1b4649', accent: '#8ff0d0', bossName: '늪지 파수꾼' }
]);

export const STAGE1_ACTS = Object.freeze([
  { id: 1, short: '구조', title: '주민 3명 구조', detail: '주민에게 가까이 가세요.' },
  { id: 2, short: '탈출로', title: '탈출로 확보', detail: '안전한 길과 지름길 중 하나를 선택하세요.' },
  { id: 3, short: '구출', title: '고립된 주민 구출', detail: '가족과 수리 작업대를 확보하세요.' },
  { id: 4, short: '결전', title: '누리 구출', detail: '불꽃 기둥을 끄고 보스를 처치하세요.' }
]);

export const RUN_CONDITIONS = Object.freeze([
  { id: 'crosswind', icon: 'wind', name: '강풍', badge: '적의 탄환이 휘어집니다', detail: '바람 때문에 적의 탄환이 옆으로 휘어집니다.', patternOrder: ['charge-lane', 'rear-raid', 'crossfire'] },
  { id: 'spreading-fire', icon: 'flame', name: '번지는 불길', badge: '공격 후 불길이 남습니다', detail: '적의 공격이 끝난 자리에 불길이 남습니다.', patternOrder: ['crossfire', 'rear-raid', 'charge-lane'] },
  { id: 'ambush-night', icon: 'tail-enemy', name: '적 증원', badge: '공격마다 적이 추가됩니다', detail: '공격이 시작될 때마다 적이 한 마리 더 나타납니다.', patternOrder: ['rear-raid', 'charge-lane', 'crossfire'] }
]);

export const CONVOY_TACTICS = Object.freeze([
  { id: 'compact', icon: 'tail-shield', name: '대열 좁히기', badge: '주민 간격 감소', detail: '주민들이 가까이 따라옵니다.', tradeoff: '공격 속도 -12%' },
  { id: 'assault', icon: 'double-shot', name: '공격 강화', badge: '공격 속도 +20%', detail: '적을 더 빠르게 공격합니다.', tradeoff: '주민 간격 증가' },
  { id: 'beacon', icon: 'safe-zone', name: '안전 강화', badge: '안전지대 범위 증가', detail: '주민을 더 쉽게 대피시킵니다.', tradeoff: '이동 속도 -8% · 방패 1회' }
]);

export const THREAT_PATTERNS = Object.freeze([
  { id: 'rear-raid', name: '후방 기습', short: '뒤쪽을 지키세요!', color: '#ff63ae', warning: '호송대 뒤쪽에 적이 나타납니다.', counter: '뒤쪽으로 이동해 대시' },
  { id: 'crossfire', name: '양쪽 사격', short: '중앙에서 벗어나세요!', color: '#d99cff', warning: '양쪽에서 탄환이 날아옵니다.', counter: '빈 공간으로 이동' },
  { id: 'charge-lane', name: '연속 돌진', short: '붉은 경로를 피하세요!', color: '#ff7b62', warning: '적이 두 번 연속 돌진합니다.', counter: '경고선 밖으로 이동' }
]);

export const ROUTES = Object.freeze([
  { id: 'safe', icon: 'shield', name: '안전한 길', badge: '주민 4명', detail: '체력을 2 회복하고 적이 적게 나타납니다.', target: 7 },
  { id: 'bold', icon: 'flame', name: '위험한 지름길', badge: '주민 6명 · 부품 +2', detail: '더 많은 주민을 구할 수 있지만 불길과 적이 늘어납니다.', target: 9 }
]);

export const UPGRADES = Object.freeze([
  { id: 'twin', category: 'attack', icon: 'double-shot', name: '두 갈래 탄환', detail: '탄환을 한 발 더 발사합니다.', result: '동시에 두 방향 공격', counter: '양쪽 사격에 유리', max: 2 },
  { id: 'pierce', category: 'attack', icon: 'pierce', name: '관통탄', detail: '탄환이 적 하나를 관통합니다.', result: '일직선의 적을 함께 공격', counter: '밀집한 적에게 유리', max: 2 },
  { id: 'bankshot', category: 'attack', icon: 'return-wave', name: '충격파', detail: '대피할 때 주변 적에게 피해를 줍니다.', result: '안전지대 주변의 적 공격', counter: '적 증원에 유리', max: 1 },
  { id: 'orbit', category: 'escort', icon: 'guard-light', name: '수호 불빛', detail: '주민 주변을 도는 불빛이 적을 공격합니다.', result: '호송대 주변 자동 공격', counter: '후방 기습에 유리', max: 2 },
  { id: 'trailguard', category: 'escort', icon: 'tail-shield', name: '보호막', detail: '주민 이탈을 한 번 막습니다.', result: '첫 후방 기습 방어', counter: '후방 기습에 유리', max: 1 },
  { id: 'vital', category: 'escort', icon: 'heart', name: '체력 강화', detail: '최대 체력과 현재 체력이 2 늘어납니다.', result: '최대 체력 +2', counter: '불길에 유리', max: 2 },
  { id: 'haste', category: 'mobility', icon: 'boots', name: '신속', detail: '이동과 공격 속도가 18% 빨라집니다.', result: '이동·공격 속도 +18%', counter: '연속 돌진에 유리', max: 2 },
  { id: 'magnet', category: 'mobility', icon: 'rescue-range', name: '구조 범위', detail: '더 멀리 있는 주민도 합류합니다.', result: '구조 범위 증가', counter: '불길 주변 구조에 유리', max: 2 }
]);

export const GEARS = Object.freeze([
  { id: 'pike', icon: 'lantern-spear', name: '등불 창', detail: '대피할 때 가까운 적을 관통합니다.', counter: '공격형 장비' },
  { id: 'ward', icon: 'moss-shield', name: '이끼 방패', detail: '대피할 때 피해를 한 번 막는 방패를 얻습니다.', counter: '방어형 장비' }
]);

export const PREPARATIONS = Object.freeze([
  { id: 'flare', icon: 'signal', name: '구조 신호탄', detail: '부품 3개 · 다음 출동의 구조 범위 증가' },
  { id: 'bandage', icon: 'bandage', name: '응급 붕대', detail: '부품 3개 · 다음 출동 최대 체력 +2' }
]);

export const STORY = Object.freeze({
  intro: { speaker: '피오', text: '누리가 아직 과수원 안에 있어. 주민들을 데리고 함께 돌아오자.' },
  emberClear: { speaker: '누리', text: '다들 무사해서 다행이야. 이제 과수원도 다시 밝아질 거야.' },
  ending: { speaker: '피오', text: '구조 완료. 다음 출동도 이 기세로 가자!' }
});

export const GUIDE_STEPS = Object.freeze([
  { id: 'move', title: '주민에게 이동하세요', detail: '화면을 누르거나 드래그해 이동합니다.', line: '먼저 주민 세 명을 찾자!' },
  { id: 'escort', title: '주민을 모으세요', detail: '주민이 많을수록 공격력이 올라갑니다.', line: '좋아! 주민들이 뒤따라오고 있어.' },
  { id: 'return', title: '안전지대로 돌아가세요', detail: '중앙의 초록 원으로 주민을 데려오세요.', line: '이제 중앙 안전지대로 돌아가자!' },
  { id: 'route', title: '강화 효과를 선택하세요', detail: '이번 출동에 적용할 효과를 고릅니다.', line: '우리에게 필요한 효과를 고르자.' },
  { id: 'tail', title: '뒤쪽의 적을 막으세요', detail: '분홍 경고가 보이면 뒤쪽으로 대시하세요.', line: '뒤쪽에 적이 나타났어!' },
  { id: 'family', title: '고립된 주민을 구하세요', detail: '구조 지점을 잠시 지키면 주민이 합류합니다.', line: '원 안을 지키면 구조할 수 있어.' },
  { id: 'boss', title: '누리를 구출하세요', detail: '불꽃 기둥 세 개를 끄고 보스를 처치하세요.', line: '붉은 경고선만 피하면 돼!' }
]);
