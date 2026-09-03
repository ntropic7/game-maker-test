const freeze=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};

export const BUILDINGS=freeze([
  {id:'heart',name:'시계심장',x:.50,y:.86,kind:'heart',resident:'피오',cost:0,manualRequired:0,yield:0},
  {id:'bakery',name:'달빵집',x:.22,y:.57,kind:'bakery',resident:'누리',cost:0,manualRequired:2,yield:2},
  {id:'bell',name:'종탑',x:.50,y:.20,kind:'bell',resident:'종지기',cost:6,manualRequired:2,yield:3,upgrade:'speed'},
  {id:'fountain',name:'달빛 분수',x:.78,y:.48,kind:'fountain',resident:'모아',cost:6,manualRequired:2,yield:3,upgrade:'shield'},
  {id:'post',name:'새벽 우체국',x:.80,y:.18,kind:'post',resident:'로아',cost:0,manualRequired:1,yield:0,future:true,final:true}
]);

export const FINAL_SEALS=freeze([
  {id:'bread',name:'달빵 봉인',x:.31,y:.62},
  {id:'bell',name:'종빛 봉인',x:.50,y:.40},
  {id:'water',name:'물결 봉인',x:.69,y:.43}
]);

export const BUILDING_BY_ID=freeze(Object.fromEntries(BUILDINGS.map(item=>[item.id,item])));
export const WORLD=freeze({
  id:'lantern-market',name:'시간실 야시장',background:'lantern-market-v3.png',heartId:'heart',
  chapter:{id:'dawn-post',number:1,name:'새벽 긴급 배달',goal:'누리가 쓴 모아의 생일 초대장을 새벽 첫차 전에 보내세요',next:'2장 · 비 내리는 역전 — 도착한 초대장을 지키려다 비에 갇힌 피오를 도와요'},
  choiceText:{bell:'빠른 종길 · 모든 자동 운행 25% 가속',fountain:'안전한 물길 · 경로마다 첫 절단 자동 방어'},
  nextChapter:'새벽 우체국 · 다음 장에서 새로운 주민 요청 개방'
});

// 자산 검사와 이전 공개 API가 단일 통합 구역에서도 안정적으로 동작하도록 한 구역 목록을 유지한다.
export const DISTRICTS=freeze([{id:WORLD.id,name:WORLD.name,background:WORLD.background}]);
export const CONTRACTS=freeze({});
