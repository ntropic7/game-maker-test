// v0.24 (오너 테스트 #5): 판을 멈추는 카드는 특수몹만 · 세로가 짧은 화면(펼친 폴드)의 카메라.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MEET_KEYS, MEET_BOSS_KEYS } from '../../src/core/meet.js';
import { UI_MEET_CARDS, UI_MEET_POPUP, uiMeetCard } from '../../src/ui/meetCards.js';
import { createCamera, resizeCamera, VIEW_WIDTH, VIEW_MIN_HEIGHT } from '../../src/render/camera.js';

test('v0.24 처음 보는 것: 판을 멈추는 카드는 특수몹 열둘뿐이고, 보스 · 규칙 · 물건 · 사건 · 보이는 대로 피하는 적은 도감에만 있다', () => {
  assert.deepEqual([...UI_MEET_POPUP].sort(), ['bat', 'biter', 'boar', 'gnawer', 'hopper', 'lurker', 'marlin', 'nova', 'owl', 'spider', 'starbug', 'wisp']); // v0.32 과수원 단계의 새 몹 셋 · v0.39 바다 단계의 새 몹 셋(단계마다 무엇이 다른지 한 번은 멈춰서 본다)
  for (const key of UI_MEET_POPUP) {
    const card = uiMeetCard(key);
    assert.equal(card.group, 'enemy', `${key}: 적 카드`);
    assert.equal(card.popup, true, `${key}: 멈춤 카드`);
  }
  // 보스(성남 포함)는 카드가 없다: "보스도 뭐 보스다 이런설명 필요 없잖아"
  for (const key of MEET_BOSS_KEYS) assert.equal(uiMeetCard(key).popup, false, `${key}: 보스 카드 없음`);
  // 빨간 원 · 가시처럼 보이는 대로 피하면 되는 적과 흔한 적: "빨간범위 나오는건 당연히 피해야겠지"
  for (const key of ['moth', 'lump', 'burr', 'apple', 'elite']) assert.equal(uiMeetCard(key).popup, false, `${key}: 카드 없음`);
  // 규칙 · 물건 · 사건(할 일은 위쪽 "지금 할 일" 줄이 말한다)
  for (const key of ['lost', 'bank', 'goal', 'infuse', 'gold', 'wave', 'nuri', 'lantern', 'chest', 'seal', 'trial', 'nest', 'market', 'grandkids']) {
    assert.equal(uiMeetCard(key).popup, false, `${key}: 카드 없음`);
  }
  // 도감은 그대로 모든 칸을 읽는다(감지기 열쇠마다 글이 있다)
  for (const key of MEET_KEYS) assert.ok(UI_MEET_CARDS[key] && UI_MEET_CARDS[key].what, `${key}: 도감 글`);
});

test('v0.24 카메라: 세로 폰은 그대로 가로 440을 보고, 세로가 짧은 화면(펼친 폴드 560×702)은 세로로 적어도 780을 본다', () => {
  const cam = createCamera();
  const view = (w, h) => {
    resizeCamera(cam, w, h);
    return { zoom: cam.zoom, w: cam.viewW, h: cam.viewH };
  };
  // 세로 폰: 폭 440에 맞춘다(전과 같다)
  for (const [w, h] of [[320, 568], [360, 640], [390, 844], [411, 829], [412, 915], [560, 1000]]) {
    const v = view(w, h);
    assert.ok(Math.abs(v.w - VIEW_WIDTH) < 1e-6, `${w}×${h}: 가로 ${v.w}`);
    assert.ok(Math.abs(v.zoom - w / VIEW_WIDTH) < 1e-9, `${w}×${h}: 줌 ${v.zoom}`);
    assert.ok(v.h >= VIEW_MIN_HEIGHT - 2, `${w}×${h}: 세로 ${v.h}`);
  }
  // 오너의 펼친 폴드(앱 폭 560으로 묶임): 전에는 440×551이었다 → 622×780
  const fold = view(560, 702);
  assert.ok(Math.abs(fold.h - VIEW_MIN_HEIGHT) < 1e-6, `세로 ${fold.h}`);
  assert.ok(fold.w > 600 && fold.w < 640, `가로 ${fold.w}`);
  assert.ok(Math.abs(fold.zoom - 0.9) < 1e-9, `줌 ${fold.zoom}`);
  // 어떤 화면이든 가로 440 · 세로 780 아래로는 줄지 않는다(가로로 긴 창도)
  for (const [w, h] of [[560, 360], [560, 560], [300, 300], [560, 780], [480, 600]]) {
    const v = view(w, h);
    assert.ok(v.w >= VIEW_WIDTH - 1e-6 && v.h >= VIEW_MIN_HEIGHT - 1e-6, `${w}×${h}: ${v.w}×${v.h}`);
    assert.ok(Math.abs(v.w * v.zoom - w) < 1e-6 && Math.abs(v.h * v.zoom - h) < 1e-6, `${w}×${h}: 화면을 꼭 채운다`);
  }
});
