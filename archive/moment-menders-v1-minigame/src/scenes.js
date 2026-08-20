export const SCENES = [
  {
    id: 'fountain-square',
    title: '멈춘 분수 광장',
    leadChoices: ['water', 'bell'],
    flows: [
      { id: 'water', gesture: 'connect', label: '물줄기 잇기', requires: [] },
      { id: 'bell', gesture: 'rhythm', label: '종 박자 맞추기', requires: [] },
      { id: 'bird', gesture: 'swipe', label: '피오 밀어 보내기', requires: ['water', 'bell'] }
    ]
  },
  {
    id: 'wind-alley',
    title: '바람 없는 골목',
    leadChoices: ['kite', 'lantern'],
    flows: [
      { id: 'kite', gesture: 'connect', label: '연줄 잇기', requires: [] },
      { id: 'lantern', gesture: 'hold', label: '등불 고정하기', requires: [] },
      { id: 'awning', gesture: 'swipe', label: '풍차 천 펴기', requires: ['kite', 'lantern'] }
    ]
  },
  {
    id: 'birthday-second',
    title: '생일의 1초',
    leadChoices: ['candle', 'clap'],
    flows: [
      { id: 'candle', gesture: 'hold', label: '촛불 고정하기', requires: [] },
      { id: 'clap', gesture: 'rhythm', label: '박수 박자 맞추기', requires: [] },
      { id: 'balloon', gesture: 'swipe', label: '풍선 밀기', requires: ['candle', 'clap'] }
    ]
  }
];

export const SCENE_BY_ID = Object.freeze(Object.fromEntries(SCENES.map(scene => [scene.id, scene])));
