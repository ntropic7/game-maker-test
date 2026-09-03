# Moment Menders v7 반응형 현장 기회 QA

- 빌드: `0.8.0`
- 검증일: 2026-08-21
- 대상: 브라우저 플레이어블 프로토타입, 390×844 Chromium

## 통과

- 게임 규칙 33/33, 오디오 5/5, 자산 2/2.
- 기존 v6 486개 조합 회귀.
- 신규 1,458개 조합: 3구역 × 9 seed × 2 초반 사건 × 3 기회 결과 × 3 기술 × 16/33/80ms. 모든 성공 입력 경로가 70초 안에 본 임무를 완료하고 요청한 기회 결과를 남김.
- 따라가기·연속 수집·우회 구조가 각각 다른 상태, 이벤트, 성공 효과를 사용함.
- 제안 중 핵심 목표가 계속 보이며, 선택은 상호배타적이고 무시·실패가 본 임무를 막지 않음.
- v3~v8 저장을 v9로 이전하고 동일 runId 중복 정산을 차단함.
- Playwright 390×844 실제 포인터 3/3: 세 구역 완주, 초반 안전/위험 6선택, follow/chain/detour 성공, 기회 무시.
- 최신 캡처에서 선택 가능·선택적임·세 행동 진행·세 효과·결과 수첩을 확인함. 캡처 중 발견한 `NaN초`, 원시 밀리초, 잘린 우회 라벨은 수정 후 재캡처함.

## 증거

- `npm run test:core`: 게임 33, 오디오 5 통과.
- `npm run test:assets`: 2 통과.
- `node --test test/ui-smoke.test.js`: 3 통과, 약 206초.
- `npm run check`, `git diff --check`: 통과.
- 캡처: `artifacts/v7-reactive-field-select.png`, `v7-market-opportunity-choice.png`, `v7-market-follow-active.png`, `v7-market-follow-effect.png`, `v7-market-chain-active.png`, `v7-market-chain-result.png`, `v7-market-detour-active.png`, `v7-market-detour-effect.png`.

## 미검증

- Android/iOS 실기기 터치, 저사양 성능·발열·메모리, 화면 읽기 도구.
- 실제 사람의 첫 30초 이해, 재미, 6회 반복 선택 분산, 자발적 재시도.
- 합성 프로토타입 음향의 장시간 피로도와 실제 스피커 믹스.

## 판정

기술 플레이어블 게이트는 통과 후보입니다. 사람 재미와 반복성 게이트는 비코칭 플레이테스트 전까지 미검증이며, 출시·리텐션 주장을 하지 않습니다.
