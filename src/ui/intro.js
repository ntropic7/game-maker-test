// 캐릭터 설명 카드(순수 마크업). v0.19: 다올·도담을 처음 할 때, 또는 시작 화면의 "?"를 누르면 판보다 먼저 뜬다.
// "사격 없음" 같은 판 중 칩 대신 여기서 한 번 싸우는 방식을 보여 준다(오너 v0.18 의견).
// v0.14 오너 테스트: "A B 각각 뭘 하는 건지 못 느꼈어. 탄막만 줄어든 느낌." → 엄지가 무엇을 하는지 판 전에 그림 한 장과 두 줄로 보여 준다.
// 그림은 인라인 SVG + CSS 애니메이션(약 2.6초 반복). 동작 줄이기 설정이면 애니메이션 없이 기본 스타일 = 정지 그림이 보인다.
// 그래서 각 요소의 기본 스타일(style.css .xi-*)은 "한 장으로 이해되는 정지 그림"이고, 키프레임이 그 위를 덮어 움직인다.
// 이벤트 연결(시작·뒤로·Esc)은 ui.js가 맡는다. 설계: docs/design/afterlight-v015-verb-first.md §1, §3, §4
import { icon, UI_EXP_ICON, UI_LIFT_FINGER } from './icons.js';

// 실험별 설명 문구. title은 동작의 이름(빛실 올가미·불씨 심지), kicker는 실험실 카드에 쓴 행동 이름이다.
export const UI_INTRO_COPY = {
  // v0.17 새 캐릭터 다올(장판): 그림은 빛실 그림을 같이 쓴다(원이 닫히면 안이 불탄다)
  // v0.18: 장판 무기(얼음·번개)를 레벨업에서 더한다는 말을 한 줄 덧붙였다(320×568에서도 스크롤 없이 든다)
  weaver: {
    letter: '다올',
    em: '',
    title: '다올',
    kicker: '장판',
    line: '지나간 자리에 빛실이 남아. 한 바퀴 돌아 원을 닫으면 그 안이 불 장판이 돼.',
    rule: ['한 바퀴면 충분해.', '원을 닫으면 불 장판'],
    ruleIcon: 'fieldPower',
    art: '그림: 다올이 나방 무리를 빙 둘러 원을 그린다. 원이 닫히는 순간 번쩍이며 안쪽이 불 장판이 된다.',
  },
  // v0.19 도담(설치) 「멈추면 뚝딱」: 손을 떼고 멈춰 서면 포탑을 세우고, 걷는 동안엔 지뢰를 떨군다(설계 §3.3)
  builder: {
    letter: '도담',
    em: '',
    title: '도담',
    kicker: '설치',
    line: '손을 떼고 멈춰 서면 그 자리에 포탑을 뚝딱 세워. 걷는 동안엔 지뢰를 떨구고, 가까이 온 적은 망치로 밀어내.',
    rule: ['뚝딱. 됐다.', '멈추면 포탑, 걸으면 지뢰'],
    ruleIcon: 'turret',
    art: '그림: 도담이 멈춰 서면 그 자리에 포탑이 뚝딱 솟고, 걷는 동안엔 지뢰를 떨군다. 포탑이 나방을 쏘고, 내려온 나방은 지뢰가 펑 터뜨린다.',
  },
  thread: {
    letter: 'A',
    title: '빛실 올가미',
    kicker: '원 그려 잡기',
    line: '걸어온 길이 5초 동안 빛실로 남아요. 적을 빙 둘러 원을 닫으면 안쪽이 한꺼번에 터지고, 몇 초 동안 탄막이 두 배가 돼요.',
    rule: ['자동 사격은 그대로예요', '원을 닫으면 탄막 ×2'],
    art: '그림: 등불이 나방 다섯 마리를 빙 둘러 원을 그려요. 원이 닫히는 순간 번쩍이며 안쪽 나방이 한꺼번에 사라져요.',
  },
  graze: {
    letter: 'B',
    title: '불씨 심지',
    kicker: '스치고 떼기',
    line: '적 곁을 스치면 지나온 길에 불씨가 붙어요. 불씨가 모이면 손을 떼서 그 길을 터뜨려요(가득 차면 저절로). 터지면 몇 초 동안 탄막이 두 배가 돼요.',
    rule: ['자동 사격은 그대로예요', '손을 떼서 펑, 탄막 ×2'],
    art: '그림: 등불이 나방 사이를 누비며 불씨 길을 남겨요. 엄지를 떼면 그 길이 머리부터 꼬리까지 터지며 나방이 사라져요.',
  },
};

// ── A 빛실 올가미 그림(280×200): 등불 점이 나방 5마리를 반시계로 한 바퀴 감고, 닫히면 번쩍 → 나방이 터져 사라진다.
// 고리 중심 (140, 100), 반지름 62. 실은 아래(140, 162)에서 시작해 반시계로 돈다(sweep 0). 등불은 같은 자리에서 -360도 돈다.
const UI_XI_LOOP = 'M140 162A62 62 0 1 0 140 38A62 62 0 1 0 140 162';
const UI_XI_MOTHS = [[140, 100], [114, 84], [166, 82], [118, 122], [162, 120]];
// 나방(적 읽기 문법: 잿빛 날개 + 분홍 눈무늬 + 불씨 몸통). 원점 중심, 폭 약 30.
const uiXiMoth = (x, y, cls, extra = '') => `<g transform="translate(${x} ${y})"><g class="${cls}"${extra}>
    <circle class="xi-mark" r="16"/>
    <path class="xi-wing" d="M0 0C-4-8-13-11-14.5-4.5-15 .5-7 3.5 0 2ZM0 0C4-8 13-11 14.5-4.5 15 .5 7 3.5 0 2Z"/>
    <circle class="xi-eye" cx="-8.4" cy="-4.2" r="1.9"/><circle class="xi-eye" cx="8.4" cy="-4.2" r="1.9"/>
    <ellipse class="xi-body" cy="1.6" rx="2.2" ry="5"/>
  </g></g>`;
// 네 갈래 별(터짐 불꽃)
const UI_XI_STAR = 'M0-10 2.2-2.2 10 0 2.2 2.2 0 10-2.2 2.2-10 0-2.2-2.2Z';
// 바닥: 등불 빛 웅덩이 + 풀 점(그림의 무대)
const UI_XI_GROUND = `<ellipse class="xi-pool" cx="140" cy="104" rx="132" ry="88"/>
  <g class="xi-grass">${[[26, 40], [58, 22], [232, 30], [258, 64], [30, 178], [250, 172], [92, 190], [204, 188], [16, 110], [266, 132]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6"/>`).join('')}</g>`;

function uiXiThreadArt() {
  const moths = UI_XI_MOTHS.map(([x, y]) => uiXiMoth(x, y, 'xi-moth')).join('');
  const pops = UI_XI_MOTHS.map(([x, y]) => `<g transform="translate(${x} ${y})"><path class="xi-pop" d="${UI_XI_STAR}"/></g>`).join('');
  return `<svg class="xi-svg" viewBox="0 0 280 200" aria-hidden="true" focusable="false">
    ${UI_XI_GROUND}
    <circle class="xi-fill" cx="140" cy="100" r="62"/>
    <path class="xi-thread-glow" d="${UI_XI_LOOP}" pathLength="100"/>
    <path class="xi-thread" d="${UI_XI_LOOP}" pathLength="100"/>
    <path class="xi-static-only xi-chev" d="M195.5 78.5 202 66.5l6.5 11.5"/>
    <circle class="xi-ring" cx="140" cy="100" r="62"/>
    ${moths}
    ${pops}
    <text class="xi-count" x="166" y="190">×5</text>
    <g class="xi-orbit"><g transform="translate(140 162)">
      <circle class="xi-pio-glow" r="15"/><circle class="xi-pio" r="6.5"/>
    </g></g>
  </svg>`;
}

// ── B 불씨 심지 그림(280×200): 등불 점이 나방 4마리 사이를 누비며 불씨 길(심지)을 남긴다 → 엄지를 뗀다 →
// 길이 머리(오른쪽)부터 꼬리(왼쪽)까지 타들어 가며 터지고, 불이 지나간 나방이 사라진다.
// 길은 캣멀롬 곡선(11점)을 베지어로 바꾼 것이고, 등불의 이동 키프레임(style.css xb-pio)은 같은 길을 호 길이 등간격으로 짚는다.
const UI_XB_PATH = 'M20 136C24.7 131 38.7 115 48 106C57.3 97 67.3 81.7 76 82C84.7 82.3 92 98.7 100 108C108 117.3 116 137.7 124 138C132 138.3 140 119.3 148 110C156 100.7 164 82.3 172 82C180 81.7 188 99 196 108C204 117 212 135 220 136C228 137 237.7 121.3 244 114C250.3 106.7 255.7 95.7 258 92';
// 나방 4마리(가운데 줄)와 불이 지나가는 차례(머리 쪽 나방부터 사라진다: --k 0~3)
const UI_XB_MOTHS = [[76, 108, 3], [124, 110, 2], [172, 108, 1], [220, 110, 0]];
// 스칠 때 튀는 불똥: 길의 꼭짓점과 나방 사이, 등불이 지나가는 순서(--k)
const UI_XB_SPARKS = [[76, 94, 0], [124, 125, 1], [172, 94, 2], [220, 124, 3]];
// 터지는 점 7곳(머리 → 꼬리 순서 --k)
const UI_XB_BURSTS = [[254.4, 98.3], [215, 133.4], [180.3, 87], [141.9, 118.5], [104.9, 114.9], [64.5, 88.2], [24.9, 130.6]];

function uiXiGrazeArt() {
  const moths = UI_XB_MOTHS.map(([x, y, k]) => uiXiMoth(x, y, 'xb-moth', ` style="--k:${k}"`)).join('');
  const sparks = UI_XB_SPARKS.map(([x, y, k]) => `<g transform="translate(${x} ${y})"><path class="xb-spark" style="--k:${k}" d="${UI_XI_STAR}"/></g>`).join('');
  const bursts = UI_XB_BURSTS.map(([x, y], k) => `<g transform="translate(${x} ${y})"><circle class="xb-burst" style="--k:${k}" r="15"/></g>`).join('');
  return `<svg class="xi-svg" viewBox="0 0 280 200" aria-hidden="true" focusable="false">
    ${UI_XI_GROUND}
    <path class="xb-fuse-glow" d="${UI_XB_PATH}" pathLength="100"/>
    <path class="xb-fuse" d="${UI_XB_PATH}" pathLength="100"/>
    <path class="xb-burn" d="${UI_XB_PATH}" pathLength="100"/>
    ${bursts}
    ${moths}
    ${sparks}
    <text class="xb-boom" x="232" y="64">펑!</text>
    <g class="xb-pio">
      <circle class="xb-ready" r="13"/><circle class="xi-pio-glow" r="15"/><circle class="xi-pio" r="6.5"/>
    </g>
    <g transform="translate(238 142)">
      <ellipse class="xb-spot" cx="12" cy="50" rx="11" ry="3.4"/>
      <g class="xb-thumb">${UI_LIFT_FINGER}</g>
      <path class="xb-arrow" d="M-8 34V18M-13 23l5-5 5 5"/>
    </g>
  </svg>`;
}

// ── v0.18 도담 설치 그림(280×200, 3.2초 반복): 도담이 왼쪽에서 오른쪽으로 걸어가고(발자취가 남는다), 지나간 자리에
// 포탑 A(17%) → 불씨 지뢰(34%) → 포탑 B(51%)가 차례로 솟는다. 포탑 A가 왼쪽 나방을 두 발 쏘아 맞히고(23~37%),
// 가운데 나방이 내려와 지뢰를 밟으면 펑(53%), 포탑 B가 오른쪽 나방을 맞힌다(57~71%). 86% 뒤 흐려지고 다시.
// 정지 그림(동작 줄이기·기본 스타일) = 다 걸은 도담 + 발자취 + 설치물 셋 + 날아가는 탄 + 방향 표시.
// 탄의 시작점은 포신 끝(포탑 머리 중심에서 18만큼, 포신 각도 방향), 끝점은 노리는 나방이다(style.css xd-shot-* 키프레임과 같은 수).
const UI_XD_TRAIL = 'M34 152Q138 156 242 148';
const UI_XD_MOTHS = { a: [66, 64], b: [138, 40], c: [214, 72] };
// 포탑: 받침 중심(x, y), 포신 각도(도, 위가 0·시계 방향 +, 머리 중심에서 나방을 겨눈 각). 머리 중심은 받침에서 15.5 위다.
const UI_XD_HEAD = 15.5;
const UI_XD_TIP = 18;
const UI_XD_TURRETS = { a: [80, 151, -11.1], c: [196, 150, 16.1] };
const uiXdTurret = (key, [x, y, angle]) => `<g transform="translate(${x} ${y})"><g class="xd-pop xd-pop-${key}">
    <path class="xd-t-base" d="M-12 0h24l-4-9.6h-16Z"/>
    <g transform="translate(0 -${UI_XD_HEAD}) rotate(${angle})"><rect class="xd-t-barrel" x="-3.2" y="-${UI_XD_TIP}" width="6.4" height="12.5" rx="2.4"/></g>
    <circle class="xd-t-head" cy="-${UI_XD_HEAD}" r="8"/><circle class="xd-t-eye" cy="-${UI_XD_HEAD}" r="2.6"/>
  </g></g>`;
// 탄 두 발(같은 길, 두 번째는 0.256초 늦게): 포신 끝에서 출발한다
function uiXdShots(key, [x, y, angle]) {
  const rad = (angle * Math.PI) / 180;
  const tx = Math.round((x + UI_XD_TIP * Math.sin(rad)) * 10) / 10;
  const ty = Math.round((y - UI_XD_HEAD - UI_XD_TIP * Math.cos(rad)) * 10) / 10;
  return [1, 2].map(n => `<g transform="translate(${tx} ${ty})"><circle class="xd-shot xd-shot-${key} xd-s${n}" r="3"/></g>`).join('');
}
// 도담(발 중심이 원점, 오른쪽을 본다): 장화 · 외투 · 앞치마 · 얼굴 · 머리 · 파란 머리띠(마을 얼굴과 같다) · 어깨에 멘 망치
const UI_XD_DODAM = `<ellipse class="xd-shadow" cy="1" rx="11" ry="3.2"/>
  <g class="xd-bob">
    <rect class="xd-boot" x="-6.6" y="-7.2" width="5.2" height="7.8" rx="2.2"/><rect class="xd-boot" x="1.4" y="-7.2" width="5.2" height="7.8" rx="2.2"/>
    <path class="xd-coat" d="M-10.4-5.6Q-11.8-19.4 0-21.8Q11.8-19.4 10.4-5.6Q0-3.2-10.4-5.6Z"/>
    <path class="xd-apron" d="M-5.6-5V-15.8H5.6V-5Q0-3.6-5.6-5Z"/>
    <path class="xd-handle" d="M7.6-11.6 14.8-30.4"/>
    <rect class="xd-hammer" x="9.2" y="-36.4" width="12.4" height="7.2" rx="1.6" transform="rotate(21 15.4 -32.8)"/>
    <circle class="xd-skin" cy="-28.4" r="8.8"/>
    <path class="xd-hair" d="M-8.8-28.8Q-9-37.8 0-37.8T8.8-28.8Q6.8-33.4 0-33.4T-8.8-28.8Z"/>
    <rect class="xd-band" x="-9.1" y="-32" width="18.2" height="3.1" rx="1.5"/>
    <circle class="xd-eye" cx="-2" cy="-27.6" r="1.2"/><circle class="xd-eye" cx="4" cy="-27.6" r="1.2"/>
    <circle class="xd-blush" cx="-4.6" cy="-24.6" r="1.5"/><circle class="xd-blush" cx="6.6" cy="-24.6" r="1.5"/>
    <circle class="xd-skin" cx="8" cy="-12.4" r="2.5"/>
  </g>`;

function uiXiBuilderArt() {
  const [ax, ay] = UI_XD_MOTHS.a;
  const [bx, by] = UI_XD_MOTHS.b;
  const [cx, cy] = UI_XD_MOTHS.c;
  const hit = (key, x, y) => `<g transform="translate(${x} ${y})"><path class="xd-hit xd-hit-${key}" d="${UI_XI_STAR}"/></g>`;
  return `<svg class="xi-svg" viewBox="0 0 280 200" aria-hidden="true" focusable="false">
    ${UI_XI_GROUND}
    <path class="xd-trail" d="${UI_XD_TRAIL}" pathLength="100"/>
    <path class="xi-static-only xd-chev" d="M214 142.6 220.6 148.4 214 154.2"/>
    ${uiXdTurret('a', UI_XD_TURRETS.a)}
    <g transform="translate(138 152)"><g class="xd-pop xd-pop-m">
      <path class="xd-m-dome" d="M-11 0A11 8.6 0 0 1 11 0Z"/><circle class="xd-m-light" cy="-4.2" r="2.6"/>
    </g></g>
    ${uiXdTurret('c', UI_XD_TURRETS.c)}
    ${uiXiMoth(ax, ay, 'xd-moth xd-moth-a')}
    <g class="xd-dive">${uiXiMoth(bx, by, 'xd-moth xd-moth-b')}</g>
    ${uiXiMoth(cx, cy, 'xd-moth xd-moth-c')}
    ${uiXdShots('a', UI_XD_TURRETS.a)}
    ${uiXdShots('c', UI_XD_TURRETS.c)}
    ${hit('a', ax, ay)}${hit('c', cx, cy)}
    <g transform="translate(138 147)"><circle class="xd-burst" r="24"/></g>
    <g transform="translate(138 145) scale(1.5)"><path class="xd-flash" d="${UI_XI_STAR}"/></g>
    <text class="xd-boom" x="154" y="124">펑!</text>
    <g class="xd-dodam">${UI_XD_DODAM}</g>
  </svg>`;
}

// 설명 카드 전체 마크업. id가 실험이 아니면 빈 문자열.
export function uiIntroMarkup(id) {
  const copy = UI_INTRO_COPY[id];
  if (!copy) return '';
  const art = id === 'builder' ? uiXiBuilderArt() : id === 'thread' || id === 'weaver' ? uiXiThreadArt() : uiXiGrazeArt();
  return `<div class="xi-card">
      <header class="xi-head">
        <p class="xi-kicker"><i aria-hidden="true">${icon(UI_EXP_ICON[id])}</i>${copy.kicker}</p>
        <h2 class="xi-title" id="exp-intro-title">${copy.em === '' ? '' : `<em>${copy.em || `실험 ${copy.letter}`}</em> · `}${copy.title}</h2>
      </header>
      <div class="xi-stage" role="img" aria-label="${copy.art}">${art}</div>
      <p class="xi-line" id="exp-intro-line">${copy.line}</p>
      <p class="xi-rule" id="exp-intro-rule"><i class="xi-rule-icon" aria-hidden="true">${icon(copy.ruleIcon || 'split')}</i><span class="xi-rule-text"><span>${copy.rule[0]}</span><span class="xi-rule-sep"> · </span><b>${copy.rule[1]}</b></span></p>
      <div class="xi-actions">
        <button class="ghost xi-back" id="exp-intro-back" type="button">뒤로</button>
        <button class="primary xi-go" id="exp-intro-start" type="button">출동<i aria-hidden="true">${icon('arrow')}</i></button>
      </div>
    </div>`;
}
