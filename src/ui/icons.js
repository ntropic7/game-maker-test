// UI 아이콘과 얼굴: 전부 인라인 SVG 문자열(외부 파일·폰트 없음).
// 카드 아이콘 문법(v0.11): 24×24, 선만(fill 없음), 굵기 2, 둥근 끝. 금빛 등불·도감·사건 아이콘도 같은 문법을 따른다.

export const ICONS = {
  split: '<path d="M12 20V9M12 9 6 3M12 9l6-6M12 9V2" />',
  tail: '<circle cx="5" cy="17" r="2.5"/><circle cx="11" cy="13" r="2.5"/><path d="M17 4h4v6a2 2 0 0 1-4 0Z" /><path d="M19 10v3" />',
  knot: '<path d="M4 12c4-8 12 8 16 0M4 12c4 8 12-8 16 0" />',
  long: '<circle cx="4" cy="12" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="22" cy="12" r="1.5"/>',
  echo: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="10"/>',
  wide: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><circle cx="12" cy="12" r="5"/>',
  bread: '<path d="M5 11a7 5 0 0 1 14 0v7H5Z"/><path d="M9 11v7M15 11v7"/>',
  cannon: '<path d="M4 18h16M7 18l2-6h6l2 6M12 12V6l5-2"/>',
  lullaby: '<path d="M9 18V5l10-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10Z"/>',
  tower: '<path d="M9 21h6l-1.2-11h-3.6Z"/><path d="M8 10h8M10 10V6.5h4V10M12 6.5V4"/>',
  lamp: '<path d="M10 4h4M12 2v2M8 7h8l-1 11H9Z"/><path d="M8 20h8"/>',
  beetle: '<ellipse cx="12" cy="15" rx="5.5" ry="6"/><path d="M12 9V4M9 5l3 3 3-3M6.5 13H3M6.5 17H3.5M17.5 13H21M17.5 17h3M12 9v12"/>',
  soundOn: '<path d="M4 9h4l5-4v14l-5-4H4Z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>',
  soundOff: '<path d="M4 9h4l5-4v14l-5-4H4Z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  people: '<circle cx="8" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.5"/><path d="M3 20a5 5 0 0 1 10 0M13 20a4 4 0 0 1 8 0"/>',
  house: '<path d="M4 11 12 4l8 7v9H4Z"/><path d="M10 20v-5h4v5"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  // ── v0.12 금빛 등불(진화 4 · 금빛 선물 3 · 심지) ──
  // 별가루 부채: 갈래 빛이 부채처럼 펼쳐지고 끝에 별 파편
  'evo-split': '<path d="M12 21 5.2 10.6M12 21V7.8M12 21l6.8-10.4"/><path d="M5.2 10.6a9.4 9.4 0 0 1 13.6 0"/><path d="M5 2.6v3.6M3.2 4.4h3.6M19 2.6v3.6M17.2 4.4h3.6"/>',
  // 불꼬리 혜성: 둥근 머리에서 꼬리 셋이 흐른다
  'evo-tail': '<circle cx="16.4" cy="7.6" r="3.8"/><path d="M13.7 10.3 4 20M12.8 6.4 5.6 10.2M17.6 11.3l-3.8 7.4"/>',
  // 은실 그물: 거미줄(바퀴살 셋 + 휜 테 + 안쪽 테)
  'evo-knot': '<path d="M12 3.5v17M4.6 7.8l14.8 8.4M19.4 7.8 4.6 16.2"/><path d="M12 3.5q3.2 3 7.4 4.3-1.1 4.2 0 8.4-4.2 1.3-7.4 4.3-3.2-3-7.4-4.3 1.1-4.2 0-8.4Q8.8 6.5 12 3.5Z"/><path d="m12 8.2 3.3 1.9v3.8L12 15.8l-3.3-1.9v-3.8Z"/>',
  // 소용돌이 등대: 안에서 밖으로 감기는 나선
  'evo-echo': '<path d="M10.6 12.6a1.5 1.5 0 0 1 3 0 3 3 0 0 1-6 0 4.5 4.5 0 0 1 9 0 6 6 0 0 1-12 0 7.5 7.5 0 0 1 15 0"/>',
  // 잔칫상: 상 위의 둥근 빵과 김
  'gold-bread': '<path d="M3 14.5h18M6 14.5 5 20.5M18 14.5l1 6"/><path d="M6.5 14.5a5.5 5 0 0 1 11 0"/><path d="M10 7c-.9-1.2.9-2.3 0-3.6M14 7c-.9-1.2.9-2.3 0-3.6"/>',
  // 쌍둥이 포: 받침 하나에 포 두 문
  'gold-cannon': '<path d="M2.5 20h19"/><path d="M4 20l1.3-4.4h5.4L12 20M12 20l1.3-4.4h5.4L20 20"/><path d="M8 15.6V10l3.2-1.6M16 15.6V8.4l3.2-1.6"/>',
  // 합창 자장가: 음표 둘과 초승달
  'gold-lullaby': '<path d="M6.5 19V10.5l7.5-1.8v8.6"/><circle cx="4.5" cy="19" r="2"/><circle cx="12" cy="17.3" r="2"/><path d="M19.2 2.6a4.2 4.2 0 1 0 2.6 7.2 3.4 3.4 0 0 1-2.6-7.2Z"/>',
  // 금빛 심지: 불꽃이 선 초
  wick: '<path d="M12 2.6c2.1 2.5 2.9 4 2.9 5.6a2.9 2.9 0 0 1-5.8 0c0-1.6.8-3.1 2.9-5.6Z"/><path d="M12 11.1v2"/><rect x="8.3" y="13.1" width="7.4" height="8" rx="1.2"/>',
  // ── v0.12 사건 · 목적지 ──
  // 반딧불 장날(랑의 북)
  drum: '<ellipse cx="12" cy="11" rx="7.2" ry="2.6"/><path d="M4.8 11v6c0 1.5 3.2 2.7 7.2 2.7s7.2-1.2 7.2-2.7v-6"/><path d="M8.4 7.6 5.2 2.8M15.6 7.6l3.2-4.8"/>',
  // 보리의 손주들(작은 아이, 머리 위 꽁지)
  child: '<circle cx="12" cy="9" r="3.6"/><path d="M12 5.4c.4-1.8 2-2.6 3.4-2.1"/><path d="M6.6 20.6v-1.4a5.4 5.4 0 0 1 10.8 0v1.4"/>',
  // 안개 나루(나룻배)
  boat: '<path d="M3 15.5h18l-2.8 4.5H5.8Z"/><path d="M12 15.5V3.5l6.2 9H12"/><path d="M12 6.5 7.4 12.5H12"/>',
  question: '<path d="M9.2 9.2a2.9 2.9 0 1 1 4.1 2.6c-.9.5-1.3 1.1-1.3 2.1"/><path d="M12 17.6v.1"/>',
  star: '<path d="M12 3.2l2.5 5.6 6 .6-4.5 4 1.3 6-5.3-3.1-5.3 3.1 1.3-6-4.5-4 6-.6Z"/>',
  // ── v0.13 안개 나루 ──
  // 풀린 배다리(사건): 기둥 둘 사이에 처진 밧줄 다리
  bridge: '<path d="M3.5 5v14M20.5 5v14"/><path d="M3.5 7.5Q12 14 20.5 7.5M3.5 15Q12 20 20.5 15"/><path d="M8.5 10.3v6.8M15.5 10.3v6.8"/>',
  // 안개 해오라기(보스): 볏 깃, 긴 부리, 짧은 목, 두 다리
  heron: '<circle cx="15.4" cy="5.2" r="1.9"/><path d="M17.2 5.8 22 7.8"/><path d="M13.7 4.5 9.4 3.5"/><path d="M14.6 7c-1.5 1.5-1 3.3-2.2 5.1"/><path d="M12.4 12.1c-3.6-.3-6.7 1.4-8.6 4.4 3.9.9 8.1.4 10.7-1.6.6-1.4-.4-2.6-2.1-2.8Z"/><path d="M10.2 17.3v4.4M12.7 17l.9 4.6"/>',
  // 뱃노래(너울의 선물): 물결 위의 음표
  song: '<path d="M10 14.5V5l8-1.8v9"/><circle cx="7.8" cy="14.5" r="2.2"/><circle cx="15.8" cy="12.2" r="2.2"/><path d="M2.5 20.5c1.6-1.1 3.2-1.1 4.8 0s3.2 1.1 4.8 0 3.2-1.1 4.8 0 3.2 1.1 4.8 0"/>',
  // 잠김(아직 못 가는 밤)
  lock: '<rect x="5.5" y="10.5" width="13" height="10" rx="2.2"/><path d="M8.6 10.5V8a3.4 3.4 0 0 1 6.8 0v2.5"/>',
  // ── v0.14 실험실 ──
  // 실험 A 빛실 올가미: 실이 한 바퀴 돌아 닫히는 고리(꼬리 끝이 고리를 가로지른다)
  'exp-thread': '<path d="M15.6 6.4a6 6 0 1 0-1.8 8.9"/><path d="M15.6 6.4c1.5 1.6 1.8 3.8.8 5.7"/><path d="M12.2 15.6c-1.8 2.4-4.8 3.8-8.2 3.6"/><circle cx="20" cy="15" r="1.2"/>',
  // 실험 B 스침 불꽃: 스칠 때 튀는 불똥(가운데 불씨와 사방 불티)
  'exp-graze': '<circle cx="12" cy="12" r="2.4"/><path d="M12 3.5v3.3M12 17.2v3.3M3.5 12h3.3M17.2 12h3.3M6 6l2.2 2.2M15.8 15.8 18 18M18 6l-2.2 2.2M8.2 15.8 6 18"/>',
  // 불씨 과수원(밤): 둥근 나무와 열매
  tree: '<path d="M12 21v-5.4M8.8 21h6.4"/><path d="M7.4 15.6h9.2a4.1 4.1 0 0 0 .7-8.1 5.4 5.4 0 0 0-10.6 0 4.1 4.1 0 0 0 .7 8.1Z"/><path d="M10.2 10.4h.01M14.2 11.8h.01"/>',
  // ── v0.15 실험 판 ──
  // 자동 사격 없음: 금지 원 + 빗금, 안쪽에 빛줄기 세 토막(사격)
  noShot: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/><path d="M7.6 16.4l1.5-1.5M14.9 9.1l1.5-1.5"/>',
  // v0.17 다올 장판 카드: 오래 타는 장판(고리 + 시계 바늘), 뜨거운 장판(고리 위 불꽃), 겹 장판(겹친 두 고리), 타는 빛실(물결 실 + 불꽃)
  fieldTime: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.6 1.8"/><path d="M9.5 3.5h5"/>',
  fieldPower: '<ellipse cx="12" cy="17" rx="8" ry="3.2"/><path d="M12 14.5c-2.4-1.6-2.6-4.4-.6-6.6.2 1.6 1.2 2.4 2.2 2.6.2-1.6-.2-3.2-1.2-4.6 3 1 4.6 4 3.6 6.6-.5 1.3-1.8 2-4 2Z"/>',
  fieldCount: '<ellipse cx="9" cy="14" rx="6" ry="3.4"/><ellipse cx="15" cy="10" rx="6" ry="3.4"/>',
  trailBurn: '<path d="M3 16c2.4-2.6 4.6-2.6 7 0s4.6 2.6 7 0"/><path d="M18.5 12.5c-1.6-1-1.8-3-.4-4.4.1 1 .8 1.6 1.4 1.7.2-1-.1-2-.8-2.9 2 .6 3 2.6 2.4 4.3-.3.8-1.2 1.3-2.6 1.3Z"/>',
  // 실험 전용 강화 카드(레벨업 등불). A: 긴 빛실(더 큰 고리 + 더하기), 날선 빛실(고리 + 칼날 반짝임)
  threadLong: '<path d="M16.4 4.6a7.4 7.4 0 1 0-2.2 11"/><path d="M16.4 4.6c1.9 2 2.2 4.7 1 7.1"/><path d="M12.4 16.4c-1.8 2.6-4.7 4.3-8.4 4.1"/><path d="M19.4 15.4v5.6M16.6 18.2h5.6"/>',
  threadSharp: '<path d="M14.2 6.6a6 6 0 1 0-1.8 8.9"/><path d="M14.2 6.6c1.5 1.6 1.8 3.8.8 5.7"/><path d="M10.8 15.8c-1.8 2.4-4.8 3.8-8.2 3.6"/><path d="M19.2 1.8l1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8-2.8-1.2 2.8-1.2Z"/>',
  // B: 긴 심지(구불구불 긴 심지 끝에 불티), 센 불씨(불꽃 + 스치는 속도 줄)
  fuseLong: '<path d="M2.6 20.6c2.6-.4 2.2-3.7 4.6-4.4 2.6-.8 3.6 1.9 6.1.9 2.3-.9 1.3-4 3.4-5.3"/><path d="M18.6 3.4l1.1 2.6 2.6 1.1-2.6 1.1-1.1 2.6-1.1-2.6-2.6-1.1 2.6-1.1Z"/>',
  heatFast: '<path d="M15.2 2.6c3 3.1 4.6 5.6 4.6 8.6a5.6 5.6 0 0 1-11.2 0c0-2.1.9-3.7 2.2-5.1.3 1.6 1 2.7 2.2 3.3-.3-2.8.4-4.6 2.2-6.8Z"/><path d="M14.2 18.6a2.1 2.1 0 0 1-2.1-2.1c0-1.2.9-2.2 2.1-3.6 1.2 1.4 2.1 2.4 2.1 3.6a2.1 2.1 0 0 1-2.1 2.1Z"/><path d="M1.8 9.6h4M1.2 13.6h4.6M2.2 17.6h3.6"/>',
  // 실험 변신 카드(레벨 3·6). A: 불씨 고리 · 당김 고리 · 달팽이 감기
  ringEmber: '<circle cx="12" cy="12" r="9.2"/><path d="M12.4 5.8c2.6 2.7 4 4.8 4 7.4a4.4 4.4 0 0 1-8.8 0c0-1.7.7-3 1.8-4.2.3 1.3.9 2.2 1.8 2.7-.3-2.3.3-3.8 1.2-5.9Z"/>',
  ringPull: '<circle cx="12" cy="12" r="9.5"/><path d="M12 5.5v4.2M10 7.8l2 2 2-2M12 18.5v-4.2M10 16.2l2-2 2 2M5.5 12h4.2M7.8 10l2 2-2 2M18.5 12h-4.2M16.2 10l-2 2 2 2"/>',
  spiral: '<path d="M12 12.6a1.4 1.4 0 1 1 1.4-1.4 2.8 2.8 0 0 1-5.6 0 4.2 4.2 0 0 1 8.4 0 5.6 5.6 0 0 1-11.2 0 7 7 0 0 1 9-6.7"/><path d="M19 2.4l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9Z"/>',
  // B: 연쇄 불씨 · 불길 길 · 불씨 주머니
  chainEmber: '<path d="M6.5 13.5l1.1 2.4 2.4 1.1-2.4 1.1-1.1 2.4-1.1-2.4L3 17l2.4-1.1Z"/><path d="M16.5 3.5l1.3 2.8 2.8 1.3-2.8 1.3-1.3 2.8-1.3-2.8-2.8-1.3 2.8-1.3Z"/><path d="M9.2 13.4c.6-2.4 2.2-4.3 4.4-5.2" stroke-dasharray="1.6 2.4"/>',
  fireLane: '<path d="M2.5 20h19"/><path d="M6.3 17.4c-1.8-1.5-1.8-3.6 0-5.8 1.8 2.2 1.8 4.3 0 5.8Z"/><path d="M12 17.4c-2.2-1.9-2.2-4.8 0-8.2 2.2 3.4 2.2 6.3 0 8.2Z"/><path d="M17.7 17.4c-1.8-1.5-1.8-3.6 0-5.8 1.8 2.2 1.8 4.3 0 5.8Z"/><path d="M4.5 6.5h.01M19.5 5h.01M9 3.5h.01"/>',
  emberPouch: '<path d="M9.2 8.6c-2.6 1.9-4.6 5-4.6 8.1a4.3 4.3 0 0 0 4.3 4.3h6.2a4.3 4.3 0 0 0 4.3-4.3c0-3.1-2-6.2-4.6-8.1"/><path d="M9.2 8.6h5.6M9.6 8.6 8.2 3.8h7.6l-1.4 4.8"/><path d="M12 18.4a1.8 1.8 0 0 1-1.8-1.8c0-1.1.8-1.9 1.8-3.1 1 1.2 1.8 2 1.8 3.1a1.8 1.8 0 0 1-1.8 1.8Z"/>',
  // ── v0.18 캐릭터 무기 카드(새 무기 → 2·3단계). 이름은 config.js WEAPON_CARDS의 icon과 같다 ──
  // 피오 반딧불: 적을 쫓아 휘어 나는 불빛 둘(물결 꼬리)
  firefly: '<circle cx="18.2" cy="6" r="2.6"/><path d="M15.6 6.8C12.4 8.2 11.8 4.4 8.4 5.6 6.2 6.4 4.8 8.4 3.6 10.6"/><circle cx="18.6" cy="16.4" r="2.6"/><path d="M16 17.2c-3.2 1.4-4.4-2.4-7.6-1-2 .8-3.2 2.6-4.2 4.6"/>',
  // 피오 회전 등불: 가운데(피오)를 도는 궤도 위의 등불 둘
  orbit: '<circle cx="12" cy="12" r="2.2"/><path d="M19.4 8.9A8 8 0 0 1 7.6 18.7M4.6 15.1A8 8 0 0 1 15.6 4.9"/><circle cx="18.1" cy="6.9" r="2.4"/><circle cx="5.9" cy="17.1" r="2.4"/>',
  // 다올 얼음 장판: 장판(타원) 위의 눈 결정
  iceField: '<ellipse cx="12" cy="18.6" rx="8.6" ry="3"/><path d="M12 3.4v10.2M7.6 6l8.8 5.1M16.4 6l-8.8 5.1"/><path d="M10.4 3.8 12 5.2l1.6-1.4"/>',
  // 다올 번개 장판: 장판에 내리꽂히는 번개와 튀는 불티
  zapField: '<ellipse cx="12" cy="18.6" rx="8.6" ry="3"/><path d="M14 2.6 9 10.2h4.6l-3 6.4"/><path d="M17.6 12.4l1.8-1.2M4.6 11.2l1.8 1.2"/>',
  // 도담 포탑: 세 다리 받침 위 둥근 머리, 비스듬한 포신과 탄
  turret: '<circle cx="12" cy="11.2" r="3.6"/><path d="M10.4 14.4 6.6 21M13.6 14.4l3.8 6.6M12 14.8V21"/><path d="M14.6 8.6l4-4"/><path d="M21.2 2.4h.01"/>',
  // 도담 불씨 지뢰: 땅 위의 둥근 지뢰, 깜빡이는 불씨와 경고 빛살
  mine: '<path d="M3.4 19.6h17.2"/><path d="M6.6 19.6a5.4 5 0 0 1 10.8 0"/><path d="M12 16.6h.01"/><path d="M12 11.6V9M7.6 13.2 5.9 11.5M16.4 13.2l1.7-1.7"/>',
  // 도담 화염 토템: 불꽃을 인 나무 기둥, 양옆으로 퍼지는 불 고리
  totem: '<path d="M7.6 21h8.8"/><rect x="9.6" y="11.2" width="4.8" height="9.8" rx="1"/><path d="M11 14.6h.01M13 14.6h.01"/><path d="M12 9.6c-1.8-1.1-2-3.3-.5-5 .2 1.2.9 1.8 1.7 2 .1-1.2-.2-2.4-.9-3.5 2.3.8 3.5 3 2.7 5-.4 1-1.3 1.5-3 1.5Z"/><path d="M5 10.4a8 8 0 0 0 0 7.4M19 10.4a8 8 0 0 1 0 7.4"/>',
  // 도담(설치 캐릭터): 비스듬한 망치와 불티 하나
  'exp-builder': '<path d="M12.8 4.7 19.3 11.2 16.2 14.3 9.7 7.8Z"/><path d="M4.2 19.8 12.9 11.1"/><path d="M5.6 3.6v4M3.6 5.6h4"/>',
  // ── v0.19 아이템(items.js의 icon 이름과 같다. 이미 있는 그림은 UI_ICON_ALIAS로 잇는다) ──
  // 무기: 별똥(떨어지는 별과 꼬리) · 빛실(구불구불한 실과 반짝임) · 허수아비(모자 쓴 십자 기둥)
  meteor: '<path d="M8.5 13.2l1.3 2.8 2.8 1.3-2.8 1.3-1.3 2.8-1.3-2.8-2.8-1.3 2.8-1.3Z"/><path d="M12.5 12.5 20 5M15.5 15.5l5-5M9.5 9.5l5-5"/>',
  silk: '<path d="M3 18.5c3.2 0 3.6-6 7.2-6s3.2 6 7 6c2.6 0 3.5-4.2 3.5-8"/><path d="M19.6 2.8v3.6M17.8 4.6h3.6"/>',
  scarecrow: '<circle cx="12" cy="7.6" r="2.5"/><path d="M8 4.7h8M10.1 4.7l.7-2.3h2.4l.7 2.3"/><path d="M12 10.1V21.5M4.5 12.8h15"/><path d="M4.5 12.8 3 15M19.5 12.8 21 15M9.5 21.5h5"/>',
  // 장비: 가벼운 신 · 부싯돌 · 큰 불씨 · 등잔 기름 · 반딧불 병 · 바람 방울 · 두꺼운 외투
  boots: '<path d="M8.6 3.5h4.6v9.3l4.4 1.7a2.2 2.2 0 0 1 1.4 2V19.5H6.2v-3.2l2.4-2.6Z"/><path d="M2.4 8.5h3.4M3 12h3"/>',
  flint: '<path d="M3.6 17.6 6.4 9.8l6.2-3.3 5.4 4.2-.9 7.6-7.6 2.2Z"/><path d="M18.2 2.4l.9 2 2 .9-2 .9-.9 2-.9-2-2-.9 2-.9Z"/>',
  bigEmber: '<path d="M12 6.4c2.4 2.6 3.6 4.4 3.6 6.6a3.6 3.6 0 0 1-7.2 0c0-1.5.6-2.6 1.6-3.6.2 1 .7 1.8 1.5 2.2-.2-1.9.1-3.4.5-5.2Z"/><path d="M3.5 3.5l3 3M20.5 3.5l-3 3M3.5 20.5l3-3M20.5 20.5l-3-3"/>',
  oil: '<path d="M12 2.8c3.6 4.6 6 7.9 6 11.1a6 6 0 0 1-12 0c0-3.2 2.4-6.5 6-11.1Z"/><path d="M9.4 14.4a2.6 2.6 0 0 0 2.6 2.6"/>',
  bottle: '<path d="M9 3h6M10 3v3.2L7 9.6V19a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V9.6L14 6.2V3"/><path d="M10.4 13.6h.01M13.6 16.2h.01M12.2 11.2h.01"/>',
  bell: '<path d="M12 2.8v2"/><path d="M6.4 16.4v-5a5.6 5.6 0 0 1 11.2 0v5l1.6 2H4.8Z"/><path d="M10 20.6a2 2 0 0 0 4 0"/>',
  coat: '<path d="M9 3 12 6l3-3 4.2 2.1L21 11l-3 1.2V21H6v-8.8L3 11l1.8-5.9Z"/><path d="M12 6v15M14.5 14.5h.01"/>',
  // 등대: 튼튼한 등대(방패 안의 등대)
  sturdy: '<path d="M12 2.8 19 5.8v5.4c0 4.8-3 8.4-7 10-4-1.6-7-5.2-7-10V5.8Z"/><path d="M10.2 16.4h3.6l-.6-5.2h-2.4ZM9.4 11.2h5.2"/>',
  // 구조대: 용감한 주민(깃발 든 사람) · 호루라기
  brave: '<circle cx="8.6" cy="6.6" r="2.6"/><path d="M4 20.5v-3.2a4.6 4.6 0 0 1 9.2 0v3.2"/><path d="M15 13.4 19.2 3.2M19.2 3.2l2.6 1.6-1.4 2.6"/>',
  whistle: '<path d="M2.8 10.6h9.8a4.6 4.6 0 1 1-4.4 6H4.8a2 2 0 0 1-2-2Z"/><path d="M12.6 10.6V7.6h4.2"/><path d="M18.4 4.6l1.6-1.6M19.6 8h2.4"/>',
  // 한 번: 주먹밥 · 등대 수리(등대 + 더하기) · 불꽃놀이(솟는 불줄기와 터짐) · 빛 주머니(별을 담은 주머니)
  rice: '<path d="M12 3.8c-1.6 0-8.2 10.4-8.2 13.6 0 2 1.6 2.6 8.2 2.6s8.2-.6 8.2-2.6c0-3.2-6.6-13.6-8.2-13.6Z"/><path d="M9 20v-4.6h6V20"/>',
  repair: '<path d="M7.6 21h6l-1.1-10h-3.8Z"/><path d="M7.2 11h6.8M9.2 11V7.6h2.8V11M10.6 7.6V5.4"/><path d="M18.6 3.6v6.2M15.5 6.7h6.2"/>',
  firework: '<path d="M4.5 20 12.6 11.9"/><path d="M15 3v3M15 12v3M11 8.2H8.2M22 8.2h-2.8M12.2 5.4l1.4 1.4M17.8 11l-1.4-1.4M12.2 11l1.4-1.4M17.8 5.4l-1.4 1.4"/>',
  pouch: '<path d="M9 7.6c-3 2-5 5.4-5 8.6A4 4 0 0 0 8 20.2h8a4 4 0 0 0 4-4c0-3.2-2-6.6-5-8.6"/><path d="M9 7.6h6M9.5 7.6 8 3.6h8l-1.5 4"/><path d="M12 11.4l.9 2 2 .9-2 .9-.9 2-.9-2-2-.9 2-.9Z"/>',
  // ── v0.19 무기 진화 11종(별가루 부채는 위 evo-split. 별 감기·불바다는 옛 그림을 잇는다) ──
  'evo-firefly': '<circle cx="9" cy="14.4" r="3"/><path d="M9 7.6V9.2M9 19.6v1.6M2.4 14.4H4M14 14.4h1.6M4.4 9.8l1.1 1.1M12.5 17.9l1.1 1.1M4.4 19l1.1-1.1"/><circle cx="18.2" cy="5.8" r="2.2"/><path d="M16.4 7.4c-1.4 1-2.4 2.3-3 3.8"/>',
  'evo-orbit': '<circle cx="12" cy="12" r="2.6"/><circle cx="12" cy="12" r="8.2"/><circle cx="12" cy="3.8" r="1.8"/><circle cx="19.1" cy="16.1" r="1.8"/><circle cx="4.9" cy="16.1" r="1.8"/>',
  'evo-meteor': '<path d="M3.5 3l6.4 6.4M10 2.6l6.4 6.4M16.4 2.8l4.8 4.8"/><circle cx="11.4" cy="10.8" r="1.8"/><circle cx="17.8" cy="10.4" r="1.8"/><path d="M5 21.2l2.4-2.4M11.5 21.2l2.4-2.4M18 21.2l2.4-2.4"/>',
  'evo-iceField': '<path d="M12 2.4v19.2M3.7 7.2l16.6 9.6M20.3 7.2 3.7 16.8"/><path d="M9.6 3.6 12 5.6l2.4-2M9.6 20.4 12 18.4l2.4 2M2.6 10.4l2.8.6.2 2.8M21.4 13.6l-2.8-.6-.2-2.8"/>',
  'evo-zapField': '<ellipse cx="12" cy="19.2" rx="9" ry="2.6"/><path d="M9.2 2.2 5.6 8.6h3.6l-2 5.2"/><path d="M17.2 2.2l-3.6 6.4h3.6l-2 5.2"/>',
  'evo-turret': '<circle cx="8.6" cy="13.4" r="3.4"/><path d="M7.2 16.6 4.8 21.2M10 16.6l2.4 4.6"/><path d="M11 10.8 14.2 7.6"/><path d="M14.2 7.6c1.6-2.6 4.2-3.6 6.8-3-1 1.2-1.3 2.3-1 3.5-1.2-.2-2.2 0-3 .8 1 .2 1.8.8 2.2 1.7-1.9.4-3.6-.1-5-1.6Z"/>',
  'evo-mine': '<path d="M2.4 20.6h19.2"/><path d="M3.4 20.6a3.6 3.2 0 0 1 7.2 0M13.4 20.6a3.6 3.2 0 0 1 7.2 0"/><path d="M7 14.4v-2.6M17 14.4v-2.6M10.2 9.4 13.8 5.8M13.8 9.4l-3.6-3.6M12 4.2V3"/>',
  'evo-totem': '<path d="M8.6 21.2h6.8M10.2 21.2l.9-8.4h1.8l.9 8.4"/><path d="M7.8 12.8h8.4"/><path d="M12 10.6c-2.6-1.6-2.9-4.6-.7-7 .3 1.7 1.2 2.5 2.3 2.8.3-1.6-.2-3.2-1-4.6 3.2 1.1 4.8 4.1 3.8 6.8-.6 1.4-1.8 2-4.4 2Z"/>',
  'evo-scarecrow': '<circle cx="12" cy="13.2" r="9"/><path d="M12 9.6v7.6M8.4 12.6h7.2"/><circle cx="12" cy="7.4" r="1.8"/><path d="M10.4 5.8 9.6 4M13.6 5.8l.8-1.8"/>',
  // ── v0.19 HUD·상자·가방 그림 ──
  // 등불 상자(둥근 뚜껑과 자물쇠)
  chest: '<path d="M3.5 10.4h17v9.4h-17Z"/><path d="M3.5 10.4a8.5 5.4 0 0 1 17 0"/><path d="M10.4 12.6h3.2v2.8h-3.2Z"/>',
  // 우두머리 왕관
  crown: '<path d="M3.6 17.4 2.6 7.4l5.4 4L12 5l4 6.4 5.4-4-1 10Z"/><path d="M4 20.6h16"/>',
  // 빛갉이(등에 빛을 훔친 애벌레)
  gnawer: '<circle cx="17.4" cy="9.6" r="3"/><circle cx="12" cy="13" r="2.6"/><circle cx="7.2" cy="15.4" r="2.2"/><circle cx="3.6" cy="17" r="1.5"/><path d="M18.4 6.6l1-2.6M16.4 6.7 16 4"/>',
  // 빛 방울(레벨 칩): 둥근 빛과 빛살
  mote: '<circle cx="12" cy="13.4" r="6"/><path d="M12 3v2.6M5 6.2l1.7 1.7M19 6.2l-1.7 1.7"/><path d="M9.8 12a2.4 2.4 0 0 1 2.2-1.6"/>',
  // 다시 뽑기(돌아가는 두 화살)
  reroll: '<path d="M19.8 11.4a8 8 0 0 0-14.2-4.6M4.2 12.6a8 8 0 0 0 14.2 4.6"/><path d="M5.2 3.4v3.8H9M18.8 20.6v-3.8H15"/>',
  // 가방
  bag: '<path d="M5.8 9a6.2 6.2 0 0 1 12.4 0v11.4H5.8Z"/><path d="M9.4 9V6.2a2.6 2.6 0 0 1 5.2 0V9"/><path d="M9 14.4h6"/>',
  // 갖춤 표시 · 닫힘(✕ 대신, 글꼴에 없다)
  check: '<path d="M4.8 12.6 9.8 17.6 19.4 6.4"/>',
  cross: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  // v0.20(M2) 깊은 밤(초승달 + 작은 별) · 도전 과제(트로피) · 캐릭터 정보(동그라미 i)
  moon: '<path d="M18.8 15.4A7.6 7.6 0 1 1 9.6 4.2a6 6 0 0 0 9.2 11.2Z"/><path d="M17 3.6v3.2M15.4 5.2h3.2"/>',
  trophy: '<path d="M7.8 4h8.4v5.2a4.2 4.2 0 0 1-8.4 0Z"/><path d="M7.8 6H4.6a3 3 0 0 0 3.6 4.2M16.2 6h3.2a3 3 0 0 1-3.6 4.2"/><path d="M12 13.4v3.2M8.4 20.4h7.2M9.6 16.6h4.8l.6 3.8H9Z"/>',
  info: '<circle cx="12" cy="12" r="8.6"/><path d="M12 11v5.4M12 7.6v.2"/>',
  // 도감(펼친 책)
  book: '<path d="M12 6.4C9.8 4.6 6.4 4 3 4.4v14.4c3.4-.4 6.8.2 9 2 2.2-1.8 5.6-2.4 9-2V4.4c-3.4-.4-6.8.2-9 2Z"/><path d="M12 6.4v14.4"/>',
  // 밤송이(가시 공) · 나방(물결 띠)
  burr: '<circle cx="12" cy="12" r="4.6"/><path d="M12 7.4 10.6 3.4h2.8ZM12 16.6l-1.4 4h2.8ZM7.4 12l-4-1.4v2.8ZM16.6 12l4-1.4v2.8Z"/><path d="M8.6 8.6 6 6M15.4 15.4 18 18M15.4 8.6 18 6M8.6 15.4 6 18"/>',
  moth: '<path d="M12 7.4v10.8"/><path d="M12 9.6C9 4.6 3 4.4 3 8.2c0 2.8 3.8 4 9 3.2M12 9.6c3-5 9-5.2 9-1.4 0 2.8-3.8 4-9 3.2"/><path d="M12 13.2c-3 .9-5.8 2.8-5 5.8 2 1 4-1 5-4M12 13.2c3 .9 5.8 2.8 5 5.8-2 1-4-1-5-4"/>',
  // ── v0.21 마을: 훈련 9종(이름은 growthCopy train), 건물 3종, 엽전, 봉인 상자, 전설 무기 3종(이름 = 무기 id) ──
  // 튼튼한 몸: 하트 + 더하기
  'train-heart': '<path d="M10 20.5s-6.4-4-6.4-9.2a3.6 3.6 0 0 1 6.4-2.3 3.6 3.6 0 0 1 6.4 2.3c0 5.2-6.4 9.2-6.4 9.2Z"/><path d="M19 2.6v6M16 5.6h6"/>',
  // 힘: 알통이 솟은 굽힌 팔(주먹이 위)
  'train-power': '<path d="M3 20.5h12.4a4.6 4.6 0 0 0 4.6-4.6V7.4A3.4 3.4 0 0 0 16.6 4h-1.4a3.2 3.2 0 0 0-3.2 3.2V9l1.4 1.2-.4 2.6c-1.4-1.6-3.2-2.4-5.4-2.1C5 11 3.2 13 3 15.6Z"/><path d="M15.2 6.6h2.4M15.2 9h2.4M6.6 16.4q2.6-2 5.2 0"/>',
  // 발놀림: 달리는 사람과 바람 줄
  'train-swift': '<circle cx="15.6" cy="4.6" r="2.1"/><path d="M14.6 7.6 11.6 13l3 2.8-1.4 4.8M11.6 13l-3.4 2.4-4 .6M9.6 8.6h4.4l3 2.4"/><path d="M2 8.6h3.4M1.6 12h3"/>',
  // 손놀림: 초시계와 빠른 바람 줄(쿨타임이 줄어든다)
  'train-haste': '<circle cx="14.4" cy="13.6" r="7"/><path d="M14.4 13.6l3-3M12.4 3.2h4M14.4 3.2v3.4M20.4 6.2l1.2-1.2"/><path d="M1.6 10.6h3.6M1.2 14.2h3.4M2 17.8h3"/>',
  // 갈퀴: 대나무 갈퀴(부채꼴 살 끝이 구부러진다)
  'train-reach': '<path d="M3 21 11.6 12.4"/><path d="M11.6 12.4 11.2 3.2M11.6 12.4 15.6 3.8M11.6 12.4 19 6.4M11.6 12.4 20.8 10.4M11.6 12.4 20.6 14.6"/><path d="M11.2 3.2 9.6 4.2M15.6 3.8l-1.8.6M19 6.4l-1.8.2M20.8 10.4l-1.6-.6M20.6 14.6l-1.4-1"/><path d="M12.4 7.2a5 5 0 0 1 4.4 5.6"/>',
  // 눈썰미: 반짝이는 눈
  'train-study': '<path d="M2 13s3.6-6.4 9.6-6.4S21.2 13 21.2 13s-3.6 6.4-9.6 6.4S2 13 2 13Z"/><circle cx="11.6" cy="13" r="2.8"/><path d="M19.6 1.6l.8 1.8 1.8.8-1.8.8-.8 1.8-.8-1.8-1.8-.8 1.8-.8Z"/>',
  // 등대 손질: 등대와 양옆 불빛 줄(불빛 최대가 늘어난다)
  'train-beacon': '<path d="M9.4 21.6h5.2l-1-10.4H10.4Z"/><path d="M8.8 11.2h6.4M10.4 11.2V7.6h3.2v3.6M12 7.6V5"/><path d="M6.6 6.4 2.6 4.8M6.6 9.4H2.4M17.4 6.4l4-1.6M17.4 9.4h4.2"/>',
  // 다시 뽑기(훈련): 카드 한 장과 도는 화살
  'train-reroll': '<rect x="3.4" y="2.8" width="10" height="14" rx="1.8"/><path d="M21 14.6a5 5 0 1 1-1.6-3.8"/><path d="M19.8 7.6v3.4h-3.4"/>',
  // 오뚝이: 둥근 몸과 머리, 양옆 흔들림 호와 바닥(쓰러져도 일어선다)
  'train-revive': '<circle cx="12" cy="15" r="6"/><circle cx="13.2" cy="6.2" r="3"/><path d="M3.4 12.6a9 9 0 0 0 .9 4.6M20.6 12.6a9 9 0 0 1-.9 4.6M8 22h8"/>',
  // 훈련장: 단청 지붕 정자 안의 큰 북(악사 랑의 장단)
  'bld-training': '<path d="M2 8.6Q12 2.4 22 8.6"/><path d="M5 7.4v13.6M19 7.4v13.6M3 21h18"/><circle cx="12" cy="14.2" r="3.8"/><path d="M12 12.6v3.2"/>',
  // 대장간: 모루와 망치, 튀는 불티
  'bld-forge': '<path d="M2.6 9.4h15v2.4a3.4 3.4 0 0 1-3.4 3.4h-.8l1 3.4h2.4v2.4H7.2v-2.4h2.4l1-3.4H8.4a5.8 5.8 0 0 1-5.8-5.8Z"/><path d="M13.4 7 18.4 2.6M16.6 1.6l3.4 2.8"/><path d="M8 4.8l-1-2M10.6 4.2l.2-2.2M5.6 6.6 3.8 5.4"/>',
  // 망루: 나무 다리 넷 위의 지붕 덮인 망대
  'bld-tower': '<path d="M7 21.6 9.2 10.4M17 21.6l-2.2-11.2"/><path d="M8.4 17.6l7.2-3.6M15.6 17.6 8.4 14"/><path d="M6.4 10.4h11.2M8.2 10.4V6.2h7.6v4.2"/><path d="M6.6 6.2 12 2.6l5.4 3.6"/>',
  // 엽전: 가운데 네모 구멍이 뚫린 놋쇠 동전(구멍 둘레 글자 자리 넷)
  coin: '<circle cx="12" cy="12" r="9.2"/><rect x="9.4" y="9.4" width="5.2" height="5.2" rx=".6"/><path d="M12 6.2h.01M12 17.8h.01M6.2 12h.01M17.8 12h.01"/>',
  // 봉인 상자: 뚜껑 달린 함 + 엇갈린 부적 + 인장
  seal: '<rect x="4" y="8.4" width="16" height="12" rx="1.6"/><path d="M3.2 8.4h17.6V5.2H3.2Z"/><path d="M7.4 20.4 16.6 8.4M16.6 20.4 7.4 8.4"/><circle cx="12" cy="14.4" r="2.2"/>',
  // 은하수: 가운데를 감아 도는 별 강 두 갈래와 반짝이는 별
  milkyway: '<circle cx="12" cy="12" r="1.8"/><path d="M13.8 11C17.4 8.8 19 5.2 16.6 2.6M10.2 13C6.6 15.2 5 18.8 7.4 21.4"/><path d="M8.6 9.2C6.6 9 4.6 7.6 3.8 5.4M15.4 14.8c2 .2 4 1.6 4.8 3.8"/><path d="M19.6 11.4v3M18.1 12.9h3M4.4 9.6v3M2.9 11.1h3"/>',
  // 달무리: 초승달을 두른 둥근 무리와 무리의 반짝임
  moonHalo: '<circle cx="12" cy="12" r="9.4"/><path d="M13.6 7.2a5 5 0 1 0 3 8.6 4 4 0 0 1-3-8.6Z"/><path d="M12 1.6v.01M12 22.4v.01M1.6 12h.01M22.4 12h.01"/>',
  // v0.21 새 적(도감·경고 띠, 이름 = 적 kind). 밤거미: 배(뒤)와 머리, 다리 여덟
  spider: '<ellipse cx="12" cy="9" rx="4" ry="3.6"/><circle cx="12" cy="15" r="2.4"/><path d="M9.8 13.4 5.4 9.6 3.4 12M9.6 15 4.6 14.2 2.8 17.4M10 16.6 6 18.4l-1.2 3.2M14.2 13.4l4.4-3.8 2 2.4M14.4 15l5-.8 1.8 3.2M14 16.6l4 1.8 1.2 3.2"/>',
  // 새끼 거미: 작은 몸과 짧은 다리 여섯, 옆에 작은 알
  spiderling: '<circle cx="10.6" cy="13.6" r="2.8"/><path d="M8.4 12.4 4.6 9.8M8 14.4 3.8 15M8.6 16 5.6 19.2M12.8 12.4l3.6-2.6M13.2 14.4l4 .6M12.6 16l3 3.2"/><circle cx="18.6" cy="5.6" r="2"/>',
  // 도깨비불: 혀가 셋인 불꽃에 눈구멍 둘과 비뚤어진 입
  wisp: '<path d="M12 21.4c-3.8 0-6.4-2.8-6.4-6.2 0-3.8 2.8-6 3.8-10 1 1.8 1.8 2.8 2.8 3.2.2-2.6 1.4-4.6 3-6.6.4 3 3.2 6 3.2 10.4 0 3.8-2.6 9.2-6.4 9.2Z"/><path d="M10 14.4h.01M14.2 14.4h.01M10.4 17.6q1.6 1 3.2 0"/>',
  // 멧돼지: 옆모습 몸통, 쐐기 머리와 흰 엄니, 짧은 다리
  boar: '<path d="M3.4 14.2c0-3.4 3-5.8 7-5.8 2.6 0 4.2.8 5.6 2l3.4-.4 1.6 3.2-1.8 2.2h-2.4c-1 1.8-3.4 2.8-6.4 2.8-4.2 0-7-1.6-7-4Z"/><path d="M18.4 15.2l1.6 2M6.4 17.6v3M10.4 18.4v2.8M14.2 17.8v2.8M10 8.6 11 6l1.8 2"/>',
  // 왕거미: 금빛 왕관 무늬가 있는 큰 배, 머리, 다리 여덟
  queenSpider: '<ellipse cx="12" cy="9.6" rx="5.2" ry="4.6"/><circle cx="12" cy="16.6" r="2.6"/><path d="M9.6 10.6l.6-2.6 1 1.2L12 6.8l.8 2.4 1-1.2.6 2.6"/><path d="M9.6 15.4 4.6 11.4 2.6 14M9.4 17.2 3.8 17l-1.4 3.4M14.4 15.4l5-4 2 2.6M14.6 17.2l5.6-.2 1.4 3.4"/>',
  // 불꽃 요새: 성가퀴가 난 돌 성채, 아치 문, 꼭대기 불꽃
  // v0.23 도감 · 처음 보는 것 카드(이름 = 적 kind). 나방 그림으로 떨어지던 적들
  // 도둑 부엉이: 귀깃이 선 알 모양 몸, 둥근 눈 둘, 부리, 접은 날개
  owl: '<path d="M12 21c-4 0-6.6-3-6.6-7.2V8.6L8 6.6l1.6 1.6h4.8L16 6.6l2.6 2v5.2c0 4.2-2.6 7.2-6.6 7.2Z"/><circle cx="9.6" cy="11.4" r="1.9"/><circle cx="14.4" cy="11.4" r="1.9"/><path d="M11.2 14.4h1.6L12 15.8Z"/><path d="M7.6 15.8c1.2.4 2 1.4 2.2 2.6M16.4 15.8c-1.2.4-2 1.4-2.2 2.6"/>',
  // 재덩이: 땅에 내려앉은 묵직한 덩이와 갈라진 땅
  lump: '<path d="M5 17.6c-.6-4.6 2-9.4 7-9.4s7.6 4.8 7 9.4Z"/><path d="M3 20.6h18"/><path d="M9.4 12.6h.01M14.6 12.6h.01"/><path d="M8.6 20.6l1.4-1.6M15.4 20.6 14 19"/>',
  // 꼬리물이: 크게 벌린 턱(오른쪽을 문다)과 눈
  biter: '<path d="M20 6.6 11.4 12 20 17.4"/><path d="M20 6.6A8.4 8.4 0 1 0 20 17.4"/><path d="M8.6 8.8h.01"/>',
  // 썩은 사과: 사과 몸, 꼭지, 엑스 눈(썩음)
  apple: '<path d="M12 7.4c-2.4-1.6-7-1-7 4.4 0 4.4 3 8.6 5.4 8.6.8 0 1.2-.4 1.6-.4s.8.4 1.6.4c2.4 0 5.4-4.2 5.4-8.6 0-5.4-4.6-6-7-4.4Z"/><path d="M12 7.4c0-2 .8-3.4 2.4-4"/><path d="M9.4 12.4l1.6 1.6M11 12.4l-1.6 1.6"/>',
  // 애벌레: 마디 넷과 더듬이
  worm: '<circle cx="5.6" cy="16" r="2.2"/><circle cx="9.8" cy="14.6" r="2.2"/><circle cx="14" cy="13.6" r="2.2"/><circle cx="18.2" cy="11" r="2.6"/><path d="M19.4 8.6l.8-2.2M17.2 8.4l-.6-2.2"/>',
  // 판 기록 복사: 겹친 종이 두 장
  copy: '<rect x="8.4" y="8.4" width="11.6" height="12.4" rx="2"/><path d="M15.6 8.4V5.6a2 2 0 0 0-2-2H5.6a2 2 0 0 0-2 2v8.8a2 2 0 0 0 2 2h2.8"/>',
  // 부엉이 둥지: 잔가지 사발 위로 머리 하나
  nest: '<path d="M3 12.6h18c-.6 4.4-4.4 7.4-9 7.4s-8.4-3-9-7.4Z"/><path d="M4.6 15.4h14.8M6.6 18h10.8"/><path d="M9.4 12.6c0-1.6 1.2-3 2.6-3s2.6 1.4 2.6 3"/>',
  fireTower: '<path d="M4 21.4V12.2h2.6v-2h2.6v2h5.6v-2h2.6v2H20v9.2Z"/><path d="M10 21.4v-3.6a2 2 0 0 1 4 0v3.6"/><path d="M12 8.6c-1.8-1.1-2-3.2-.5-4.8.2 1.1.9 1.7 1.6 1.9.2-1.1-.1-2.2-.8-3.1 2.2.8 3.3 2.8 2.6 4.6-.4 1-1.3 1.4-2.9 1.4Z"/>',
};

// v0.19 아이템 아이콘 이름 → 이미 있는 그림(같은 뜻의 옛 카드 그림을 그대로 쓴다). 없는 이름은 icon()이 하트로 떨어진다.
export const UI_ICON_ALIAS = {
  wideLight: 'wide', longLine: 'long', tailLantern: 'tail', blaze: 'fieldPower',
  'evo-silk': 'spiral', 'evo-blaze': 'fireLane', 'evo-tailLantern': 'evo-tail', rest: 'bread',
  turretGift: 'cannon', kingBurr: 'burr', elite: 'crown',
  // v0.21: 재화 id(shards) → 엽전 그림, 봉인 상자
  shards: 'coin', sealBox: 'seal',
};
// v0.21 훈련·건물 id → 그림 이름. 훈련 heart·reroll은 옛 그림(HUD 하트·다시 뽑기 버튼)과 이름이 겹쳐 train-를 붙였다.
// 캐릭터 특기 9종(설계 §2.2b)은 새로 그리지 않고 그 캐릭터 무기 그림을 잇는다(UI가 바꿔도 된다).
export const UI_TRAIN_ICON = {
  heart: 'train-heart', power: 'train-power', swift: 'train-swift', haste: 'train-haste', reach: 'train-reach',
  study: 'train-study', beacon: 'train-beacon', reroll: 'train-reroll', revive: 'train-revive',
  pioRate: 'split', pioReach: 'long', pioExtra: 'evo-split', daolThread: 'silk', daolField: 'wide', daolExtra: 'fieldCount',
  dodamReady: 'exp-builder', dodamLife: 'turret', dodamExtra: 'totem',
};
export const UI_BUILDING_ICON = { training: 'bld-training', forge: 'bld-forge', tower: 'bld-tower' };
export const uiHasIcon = name => Boolean(ICONS[name] || ICONS[UI_ICON_ALIAS[name]]);

// v0.15 "손을 떼면 펑!" 엄지 그림(색을 칠한 손가락 끝, 손톱이 보이는 쪽). 24×46 안에 그리고, 끝(아래)이 화면에 닿는 자리다.
// HUD 큰 안내(UI_LIFT_ICON)와 B 설명 그림의 엄지가 같은 모양을 쓴다.
export const UI_LIFT_FINGER = '<path d="M4 4.5a8 8 0 0 1 16 0V38a8 8 0 0 1-16 0Z" fill="#f6d2ad" stroke="#7a4a2a" stroke-width="1.8"/><path d="M7.6 34.8h8.8v2.6a4.4 4.4 0 0 1-8.8 0Z" fill="#fff3e8" stroke="#c98b62" stroke-width="1.1"/><path d="M7.2 20.5q4.8 2 9.6 0" fill="none" stroke="#c98b62" stroke-width="1.2" stroke-linecap="round"/>';
// HUD 안내 아이콘: 손가락이 닿았던 자리(호박색 고리)에서 떨어져 올라가고, 양옆에 위 화살표.
export const UI_LIFT_ICON = `<svg viewBox="0 0 44 56" aria-hidden="true"><ellipse class="lift-spot" cx="22" cy="51" rx="12" ry="3.6" fill="none" stroke="#ffb45a" stroke-width="2.4"/><g class="lift-finger" transform="translate(10 0)">${UI_LIFT_FINGER}</g><path class="lift-arrows" d="M4.5 30V16M1 19.5 4.5 16 8 19.5M39.5 30V16M36 19.5 39.5 16 43 19.5" fill="none" stroke="#fff4cc" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// 밤 → 아이콘, 보스 → 아이콘·이름(보스 막대 이름표와 새벽 바 표식)
// 실험 id → 아이콘 이름
export const UI_EXP_ICON = { thread: 'exp-thread', graze: 'exp-graze', weaver: 'exp-thread', builder: 'exp-builder' };
// 실험 판·캐릭터 무기 카드의 아이콘 이름. config.js VERB_CARDS·XFORM_CARDS·WEAPON_CARDS의 icon과 같다(테스트가 빠짐을 본다).
export const UI_EXP_CARD_ICONS = ['threadLong', 'threadSharp', 'fuseLong', 'heatFast', 'ringEmber', 'ringPull', 'spiral', 'chainEmber', 'fireLane', 'emberPouch', 'fieldTime', 'fieldPower', 'fieldCount', 'trailBurn',
  'firefly', 'orbit', 'iceField', 'zapField', 'turret', 'mine', 'totem'];
export const UI_NIGHT_ICON = { orchard: 'tree', ferry: 'boat' };
export const UI_BOSS_ICON = { beetle: 'beetle', heron: 'heron' };
export const UI_BOSS_NAME = { beetle: '잿불 장수풍뎅이', heron: '안개 해오라기' };
// 밤마다의 보스(보스가 나오기 전 새벽 바 표식용). 코어의 밤 정의와 같다.
export const UI_NIGHT_BOSS = { orchard: 'beetle', ferry: 'heron' };

// 다음 장소 실루엣(글자 없음, 잠김): 회색 언덕 위 꺼진 등 하나. 훅이 아니라 "더 있다"는 기척만 준다.
export const UI_HILL = '<svg viewBox="0 0 56 44" aria-hidden="true"><path d="M0 44V31Q10 25 19 26.5T34 19q9-6 22 2v23Z" fill="#33404b"/><path d="M0 44V36Q14 31 27 33.5T56 30v14Z" fill="#26313a"/><path d="M33.2 19.5V12.2h3.4v6.4" fill="none" stroke="#4a5865" stroke-width="1.6"/><path d="M32.3 12.4h5.2l-2.6-3.2Z" fill="#4a5865"/><circle cx="34.9" cy="15.3" r="1.1" fill="#56636e"/><circle cx="12" cy="9" r=".9" fill="#5b6873"/><circle cx="46" cy="6.5" r=".7" fill="#5b6873"/><circle cx="23" cy="5" r=".6" fill="#4b5862"/></svg>';
// 잠긴 안개 나루 실루엣(회색): 강물 띠, 나룻배를 이은 배다리, 꺼진 등롱 기둥, 안개 한 줄
export const UI_FERRY_LOCKED = '<svg viewBox="0 0 64 44" aria-hidden="true"><ellipse cx="22" cy="21" rx="20" ry="3.2" fill="#5c6a74" opacity=".22"/><ellipse cx="44" cy="18.5" rx="16" ry="2.6" fill="#5c6a74" opacity=".18"/><path d="M0 26h64v18H0Z" fill="#1d2832"/><path d="M4 31q4-2 8 0t8 0M38 37q4-2 8 0t8 0" fill="none" stroke="#33434f" stroke-width="1.4" stroke-linecap="round"/><path d="M14 27.5h36" stroke="#4d5a65" stroke-width="2.2" stroke-linecap="round"/><path d="M15 28.6h8l-1.4 3.4h-5.2ZM28 28.6h8l-1.4 3.4h-5.2ZM41 28.6h8l-1.4 3.4h-5.2Z" fill="#3d4954"/><path d="M54 27V11.5M54 12.5h-5" fill="none" stroke="#4d5a65" stroke-width="1.7" stroke-linecap="round"/><path d="M49 12.8v1.4" stroke="#4d5a65" stroke-width="1"/><path d="M47.4 14.4h3.2l-.4 4.6h-2.4Z" fill="#46535e"/></svg>';

export const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS[UI_ICON_ALIAS[name]] || ICONS.heart}</svg>`;
export const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5-8-11.2A4.6 4.6 0 0 1 12 6.6a4.6 4.6 0 0 1 8 3.2C20 16 12 21 12 21Z"/></svg>';

// 잔칫상 목도리(하트 옆 표식): 보리 할머니 수건과 같은 주황, 색을 칠한 작은 그림.
export const UI_SCARF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.6 8.4c5 3.4 11.8 3.4 16.8 0l.6 3.9c-5.4 3.7-12.6 3.7-18 0Z" fill="#ff9466" stroke="#ffe2cf" stroke-width="1.2" stroke-linejoin="round"/><path d="M14.2 13.6l.9 7.3 3.3-.9-1.4-7.2Z" fill="#e8704a" stroke="#ffe2cf" stroke-width="1.2" stroke-linejoin="round"/><path d="M7.4 10.6l.4 2.9M11 11.4v2.8M14.6 11.2l-.3 2.9" stroke="#c8553a" stroke-width="1.3" stroke-linecap="round"/></svg>';
// 따라오는 적: 어둠 속 발광하는 눈 두 개(적 읽기 문법과 같다)
export const UI_EYES = '<svg viewBox="0 0 16 10" aria-hidden="true"><circle cx="4.5" cy="5" r="2.6" fill="#ff8fb6"/><circle cx="11.5" cy="5" r="2.6" fill="#ff8fb6"/><circle cx="5.1" cy="4.4" r="0.9" fill="#fff4f8"/><circle cx="12.1" cy="4.4" r="0.9" fill="#fff4f8"/></svg>';

// 금빛 도감 칸 → 아이콘, 사건 → 아이콘
export const UI_CODEX_ICON = { split: 'evo-split', tailLantern: 'evo-tail', knot: 'evo-knot', echo: 'evo-echo', bread: 'gold-bread', cannon: 'gold-cannon', lullaby: 'gold-lullaby' };
export const UI_EVENT_ICON = { market: 'drum', grandkids: 'child', fogBridge: 'bridge' };

// 이름 있는 주민 얼굴(코드로 그린 작은 초상). 실루엣 차이: 보리=수건, 도담=머리띠, 랑=베레모, 누리=머리 묶음, 너울=삿갓과 흰 수염.
const UI_FACE_BASE = '<circle cx="16" cy="18" r="10" fill="#f6d2ad"/><circle cx="12.4" cy="18.6" r="1.3" fill="#3a2418"/><circle cx="19.6" cy="18.6" r="1.3" fill="#3a2418"/><circle cx="10.4" cy="21.6" r="1.7" fill="#f09a96" opacity=".7"/><circle cx="21.6" cy="21.6" r="1.7" fill="#f09a96" opacity=".7"/><path d="M14 22.6q2 1.6 4 0" stroke="#3a2418" fill="none" stroke-width="1.2" stroke-linecap="round"/>';
const UI_FACE_HAIR = {
  bori: '<path d="M6.5 19q-1-7 4-9" stroke="#cfd3d8" stroke-width="2.4" fill="none"/><path d="M4.6 17.5Q5 6 16 6t11.4 11.5Q23 12 16 12T4.6 17.5Z" fill="#d9744f"/><path d="M25.5 15.5l4.2 1.6-3.2 2.6Z" fill="#d9744f"/>',
  dodam: '<path d="M5.8 17Q6 7 16 7t10.2 10Q23 12.4 16 12.4T5.8 17Z" fill="#5a3a22"/><rect x="5.8" y="13.4" width="20.4" height="3" rx="1.5" fill="#7fb0d0"/>',
  rang: '<path d="M6 21q-1-6 2-9M26 21q1-6-2-9" stroke="#2c2236" stroke-width="2.6" fill="none"/><path d="M4.5 14.5Q6 6 16.5 6.5T27.5 13Q22 11 16 11.2T4.5 14.5Z" fill="#7a5ac8"/><circle cx="17" cy="5.6" r="1.7" fill="#7a5ac8"/>',
  nuri: '<circle cx="16" cy="6.2" r="3.6" fill="#f2c24a"/><path d="M5.8 18Q6 7.6 16 7.6T26.2 18Q24 12.6 20 12q-2.4 3-8.4 3-4 0-5.8 3Z" fill="#f2c24a"/>',
  // 너울: 넓은 삿갓(대살 무늬) + 덥수룩한 흰 수염·콧수염 + 흰 눈썹. 수염이 입을 덮고 볼과 눈은 그대로 둬 따뜻하게 웃는 얼굴로 읽힌다.
  // 모루(v0.21, 대장간 건물지기): 흰 상투와 놋 동곳, 이마의 검은 망건, 흰 눈썹, 입을 덮고 늘어진 흰 수염(도담의 파란 머리띠·갈색 머리와 다르다)
  moru: '<path d="M6 17.4Q6 8 16 8t10 9.4Q22.4 13 16 13T6 17.4Z" fill="#dedad2"/><ellipse cx="16" cy="6.6" rx="3.4" ry="2.8" fill="#dedad2" stroke="#b8b2a6" stroke-width=".6"/><path d="M11.6 6l8.8.8" stroke="#d8b060" stroke-width="1.2" stroke-linecap="round"/><rect x="6" y="13.2" width="20" height="2.6" rx="1.3" fill="#1e1a20"/><path d="M10.2 16.8q2-1.1 4 0M17.8 16.8q2-1.1 4 0" stroke="#f0ece4" stroke-width="1.7" fill="none" stroke-linecap="round"/><path d="M9.6 21.2q-.4 7.2 6.4 10.4 6.8-3.2 6.4-10.4-2 2.6-4.4 2.1-1.4-.9-2-.9t-2 .9q-2.4.5-4.4-2.1Z" fill="#f0ece4" stroke="#c9c1b2" stroke-width=".7"/><path d="M12.4 22.6q1.8-1.7 3.6-.5 1.8-1.2 3.6.5-1.8 1.1-3.6.4-1.8.7-3.6-.4Z" fill="#dcd6ca"/>',
  neoul: '<path d="M7 20.4q-.4 7.6 9 10.2 9.4-2.6 9-10.2-2.2 3.2-5 2.7-2.6-1.6-4-1.6t-4 1.6q-2.8.5-5-2.7Z" fill="#ece7dc" stroke="#c9c1b2" stroke-width=".7"/><path d="M12.2 23.4q1.9-1.9 3.8-.6 1.9-1.3 3.8.6-1.9 1.3-3.8.5-1.9.8-3.8-.5Z" fill="#d8d0c1"/><path d="M1.4 14.6 16 2.8l14.6 11.8q-14.6 3.2-29.2 0Z" fill="#d6b066"/><path d="M16 2.8 8.6 15.8M16 2.8l7.4 13M16 2.8v13.6" stroke="#a88442" stroke-width=".9" opacity=".75"/><path d="M1.4 14.6q14.6 3.2 29.2 0" stroke="#8a6630" stroke-width="1.2" fill="none" stroke-linecap="round"/><circle cx="16" cy="3" r="1.1" fill="#8a6630"/>',
};
const UI_UNKNOWN_FACE = '<circle cx="16" cy="18" r="10" fill="#1b2733"/><path d="M5.8 17Q6 7.6 16 7.6T26.2 17" fill="#1b2733"/><path d="M13.2 15.6a2.9 2.9 0 1 1 4.2 2.6c-1 .5-1.4 1.1-1.4 2.2" stroke="#6f8796" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="16" cy="24" r="1.2" fill="#6f8796"/>';
export const faceSvg = (id, known = true) => `<svg viewBox="0 0 32 32" aria-hidden="true">${known ? `${UI_FACE_BASE}${UI_FACE_HAIR[id] || ''}` : UI_UNKNOWN_FACE}</svg>`;

// ── v0.18 캐릭터 얼굴(시작 화면 캐릭터 패널·실험 결과 버튼) ──
// 피오와 다올은 같은 몸에 후드 색만 다르다(게임 그림과 같다: 피오 청록, 다올 보라). 뾰족한 후드 끝의 불씨 방울과 주황 목도리도 같다.
// 도담은 마을 얼굴(파란 머리띠)을 그대로 써서, 같은 화면 마을 줄의 도담과 같은 사람으로 읽히게 한다.
const UI_HOOD = { pio: ['#2fa596', '#5fd0bd'], weaver: ['#8c5fd0', '#bd98f2'] };
const uiHoodFace = ([cloak, light]) => `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9.6 9.4Q5.4 3.8 2.4 5.6q2.8 1 4.4 4.8Z" fill="${cloak}"/><circle cx="2.8" cy="5.6" r="2.3" fill="#ffb04a"/><circle cx="16" cy="17.6" r="13" fill="${cloak}"/>${UI_FACE_BASE}<path d="M7.2 16Q9 10.2 16 10.2T24.8 16Q21.4 13.2 16 14.2T7.2 16Z" fill="#3a2a2a"/><path d="M4 19Q3.6 6.2 16 6.2T28 19Q26.2 10 16 10T4 19Z" fill="${cloak}"/><path d="M10.6 8q3.4-1.5 7.6-.9" fill="none" stroke="${light}" stroke-width="1.6" stroke-linecap="round"/><path d="M7.2 27.6q8.8 4 17.6 0l-.6 4.4H7.8Z" fill="#f39a32"/></svg>`;
// 캐릭터 id(피오 'pio' · 다올 'weaver' · 도담 'builder')의 얼굴. 예전 실험(A·B)처럼 얼굴이 없으면 빈 문자열(아이콘을 대신 쓴다).
export const uiCharFace = id => (UI_HOOD[id] ? uiHoodFace(UI_HOOD[id]) : id === 'builder' ? faceSvg('dodam') : '');
