// 캐릭터 설명 카드(순수 마크업). 다올·도담을 처음 할 때, 또는 캐릭터 정보의 "하는 법"을 누르면 판보다 먼저 뜬다.
// v0.14 오너 테스트: "각각 뭘 하는 건지 못 느꼈어." → 무엇을 하면 무엇이 되는지 판 전에 그림 하나와 두 줄로 보여 준다.
// v0.29: 그림은 판 안 캐릭터가 실제로 한 번 싸우는 모습이다(introArt.js, 캔버스). 동작 줄이기 설정이면 한 장만 그린다.
// 그림 붙이기(xsMount)와 이벤트 연결(시작·뒤로·Esc)은 ui.js가 맡는다.
import { icon, UI_EXP_ICON } from './icons.js';

export const UI_INTRO_COPY = {
  weaver: {
    title: '다올',
    kicker: '장판',
    line: '지나간 길에 적을 태우는 실이 남고, 장판은 저절로 깔립니다. 적을 한 바퀴 두르면 안쪽까지 다 탑니다.',
    art: '다올이 나방들을 실로 한 바퀴 두르자 안쪽이 불탑니다',
  },
  builder: {
    title: '도담',
    kicker: '설치',
    line: '걸어가면서도 포탑을 세우고, 멈춰 있으면 더 빨리 세웁니다. 가까이 온 적은 망치로 때립니다.',
    art: '도담이 멈춘 자리마다 포탑이 서서 나방을 쏘고, 다가온 나방은 망치로 때립니다',
  },
};

// 설명 카드 전체 마크업. 설명이 없는 캐릭터면 빈 문자열.
export function uiIntroMarkup(id) {
  const copy = UI_INTRO_COPY[id];
  if (!copy) return '';
  return `<div class="xi-card">
      <header class="xi-head">
        <p class="xi-kicker"><i aria-hidden="true">${icon(UI_EXP_ICON[id])}</i>${copy.kicker}</p>
        <h2 class="xi-title" id="exp-intro-title">${copy.title}</h2>
      </header>
      <div class="xi-stage" role="img" aria-label="${copy.art}"><canvas class="xi-art" data-intro-art="${id}"></canvas></div>
      <p class="xi-line" id="exp-intro-line">${copy.line}</p>
      <div class="xi-actions">
        <button class="ghost xi-back" id="exp-intro-back" type="button">뒤로</button>
        <button class="primary xi-go" id="exp-intro-start" type="button">출동<i aria-hidden="true">${icon('arrow')}</i></button>
      </div>
    </div>`;
}
