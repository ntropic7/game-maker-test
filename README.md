# Afterlight Caravan — 새벽빛 구조대

주민을 찾아 대열에 합류시키고, 연결된 빛줄기로 적을 쓸어내며 안전지대로 돌아오는 세로형 한 손 액션 게임 v0.7.0입니다. 현재 범위는 시작부터 누리 구출까지 이어지는 `불씨 과수원` 한 스테이지입니다.

## 무엇을 하는 게임인가

1. 탭하거나 드래그해 주민에게 이동합니다. 공격은 자동입니다.
2. 주민을 데리고 대시하면 피오와 주민 사이의 `빛줄기`가 적을 한꺼번에 공격합니다.
3. 의무병과 함께 세 마리 이상을 맞히면 회복하고, 정비공은 적중할 때마다 다음 대시를 앞당기며, 정찰병은 빛줄기 공격을 강화합니다.
4. 중앙 `안전지대`로 돌아오면 주민 구조가 완료되고 능력을 고릅니다.
5. 예고되는 `후방 기습·양쪽 사격·연속 돌진`을 피하고, 대열의 길이와 방향을 이용해 반격합니다.
6. 마지막에 불꽃 기둥 세 개를 끄고 잿불 장수풍뎅이를 쓰러뜨려 누리를 구합니다.

## v0.7에서 달라진 플레이

- 주민 대열이 보호 대상인 동시에 공격 범위가 되는 `빛줄기 대시`를 추가했습니다.
- 주민 두 명을 구조하면 첫 습격이 시작되어 새 전투를 바로 익히고, 끊어진 주민은 다시 구조할 수 있습니다.
- 직업 주민의 능력이 한 번으로 끝나지 않고 빛줄기 전투에서 계속 작동합니다.
- 발동·적중·세 마리 연속 적중에 전용 섬광, 움직이는 불꽃, 화면 문구와 효과음을 넣었습니다.
- 배경음이 효과음에 묻히던 음량 비율을 다시 맞추고, 출동 직후 기다림 없이 재생하도록 고쳤습니다.
- 기존의 밤 상황, 경로 선택, 구조 우선순위, 세 불꽃 기둥과 보스전은 그대로 이어집니다.

## 실행

Node.js 20 이상에서:

```bash
npm install
npm run dev
```

터미널에 표시되는 `http://127.0.0.1:4173`을 브라우저에서 여세요.

```bash
npm test
npm run capture
```

## 검증 상태

- 코어 21개, 오디오 4개, 자산 3개 테스트
- 3개 밤 × 2개 경로 × 2개 구조 우선순위 × 3개 호송 방식 = 36개 완주 조합
- Chromium UI 시나리오 12개와 모바일 캡처 15장으로 실제 화면과 버튼을 확인합니다.
- 무입력 자동 진행 불가, v0.4 저장 재화·장비 이전 확인
- 실제 사람의 재미와 자발적 재도전은 자동 검증과 분리해 `PENDING`

## 현재 문서

- [v0.7 빛줄기 전투 설계](docs/design/afterlight-stage1-v07-core-combat.md)
- [v0.7 음향 점검](docs/audio/afterlight-stage1-v07-audio-map.md)
- [v0.7 QA](docs/qa/afterlight-v07-qa.md)
- [v0.6 화면·전투 보상 재구성](docs/design/afterlight-stage1-v06-presentation-rebuild.md)
- [v0.6 모바일 표현 검토](docs/research/afterlight-v06-mobile-presentation-review.md)
- [v0.5 스테이지 설계](docs/design/afterlight-stage1-v05.md)
- [v0.5 제작 게이트](docs/production/afterlight-v05-gate.md)
- [v0.5 QA](docs/qa/afterlight-v05-qa.md)
- [v0.5 비코칭 사람 테스트](docs/playtests/afterlight-v05-replay-gate.md)
- [v0.5 아트 방향](docs/art/afterlight-v05-art-direction.md)
- [v0.5 음향 지도](docs/audio/afterlight-v05-audio-map.md)
- [Afterlight 제작팀 헌장](docs/team/afterlight-caravan-team-charter.md)

이전 Moment Menders 실행본은 `archive/`에 보존되어 있습니다.
