// v0.32 단계마다 다른 밤의 겉모습 한 표(오너 테스트 #11 "1단계 2단계 차이를 못느끼겠어. 똑같은데?").
// v0.31까지 단계의 색은 어둠 막에 섞은 옅은 색뿐이라 같은 청록 풀밭에 같은 나무였다. 이제 땅의 색 · 땅에 놓인 것 · 나무 색 · 밤 색 · 떠다니는 것이 단계마다 다르다.
//   ground = 땅 색 묶음(groundArt.js GD의 칸을 바꾼다) · wash = 땅을 다 칠한 뒤 덮는 옅은 색 · prop = 나무 · 덤불 · 바위에 입히는 색 · forest = 맵 밖 숲에 덮는 색
//   sky = 어둠 막의 색 { r, g, b, k(섞는 몫), dark(더할 진하기) } · air = 떠다니는 것 { mote 알갱이 색(null = 없음), fall 떨어지는 빠르기(없으면 떠오른다), quiet 반딧불과 열매 빛을 끈다 }
// 색 규칙: 빨강은 몹의 공격 표시가 쓰므로 5단계 땅도 새빨갛게 하지 않는다(어두운 자줏빛). 금빛 · 주황 점은 주울 것의 색이라 땅에 두지 않는다.
const slLook = look => Object.freeze({ ...look, ground: look.ground && Object.freeze({ ...look.ground, stone: Object.freeze(look.ground.stone) }) });
export const STEP_LOOKS = Object.freeze({
  calm: slLook({ ground: null, wash: null, prop: null, forest: null, sky: null }),
  // 바람: 가을 끝의 누런 들판. 풀이 한쪽으로 눕고 낙엽이 쌓였다
  wind: slLook({
    ground: {
      grass: '#80733f', patch: '#96874a', dusk: '#6a5f38', deep: '#554c30', blade: '#c2ad62', bladeLow: '#574c2c',
      rim: '#554b32', road: '#8c7a62', roadLight: '#a08d72', roadDark: '#6e5e4b',
      stone: ['#93917f', '#a09d8a', '#868472', '#8d8a7a'], stoneLight: '#cbc7ae', stoneDark: '#5c5a4a', grout: '#55523f', soil: '#5c4a3a', ridge: '#7c674f', ridgeLight: '#9a8364',
    },
    wash: ['#8a6a24', 0.08], prop: ['#b97c1e', 0.55], forest: ['#54441c', 0.5], sky: { r: 24, g: 27, b: 24, k: 0.75, dark: 0 }, air: { mote: null },
  }),
  // 별똥별: 보랏빛 들판. 별이 떨어진 구덩이가 군데군데 빛난다
  star: slLook({
    ground: {
      grass: '#4c4a86', patch: '#5b589c', dusk: '#3d3b70', deep: '#302f5c', blade: '#8481cc', bladeLow: '#32305f',
      rim: '#363462', road: '#726f98', roadLight: '#8582ac', roadDark: '#58557c',
      stone: ['#8585b0', '#9292bc', '#7877a4', '#7f7ea8'], stoneLight: '#c3c0ea', stoneDark: '#4b4976', grout: '#434170', soil: '#4a3f66', ridge: '#685a86', ridgeLight: '#8576a4',
    },
    wash: ['#5a3ca8', 0.12], prop: ['#5b46c0', 0.42], forest: ['#2c2468', 0.5], sky: { r: 24, g: 12, b: 70, k: 0.8, dark: 0.03 }, air: { mote: '#c3b6ff', fall: 1 },
  }),
  // 깜깜한 밤: 빛바랜 잿빛 땅. 주인공 둘레만 보인다
  dim: slLook({
    ground: {
      grass: '#48535c', patch: '#535f68', dusk: '#3a444d', deep: '#2f383f', blade: '#707d86', bladeLow: '#333c44',
      rim: '#353e46', road: '#66686f', roadLight: '#74767e', roadDark: '#505258',
      stone: ['#7b8088', '#868b93', '#6f747c', '#757a82'], stoneLight: '#a9b0b8', stoneDark: '#454a52', grout: '#3e434b', soil: '#454246', ridge: '#5b575a', ridgeLight: '#726d70',
    },
    wash: ['#1c242c', 0.2], prop: ['#222c36', 0.5], forest: ['#0a0e14', 0.6], sky: { r: 3, g: 5, b: 11, k: 0.95, dark: 0.34 }, air: { mote: '#8d969e', fall: 0.5, quiet: true },
  }),
  // 붉은 달: 자줏빛으로 물든 땅. 갈라진 틈과 시든 덩굴
  moon: slLook({
    ground: {
      grass: '#5d3b50', patch: '#6d465c', dusk: '#4b2f43', deep: '#3b2537', blade: '#93657c', bladeLow: '#3d2737',
      rim: '#3f2838', road: '#77616c', roadLight: '#88707b', roadDark: '#5b4852',
      stone: ['#8a7682', '#96818d', '#7c6975', '#836f7b'], stoneLight: '#c4a9b6', stoneDark: '#4f3f4a', grout: '#473743', soil: '#4c3240', ridge: '#6b4a58', ridgeLight: '#86606e',
    },
    wash: ['#7a1c34', 0.12], prop: ['#74243c', 0.5], forest: ['#3a0e1e', 0.55], sky: { r: 62, g: 10, b: 22, k: 0.85, dark: 0.03 }, air: { mote: '#ff7a6a' },
  }),
});
export const stepLook = id => STEP_LOOKS[id] || STEP_LOOKS.calm;
