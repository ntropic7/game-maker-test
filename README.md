# Afterlight Caravan — 새벽빛 구조대

주민을 찾아 지키고 안전지대로 돌아오는 세로형 한 손 액션 게임 v0.6.0입니다. 현재 범위는 시작부터 누리 구출까지 이어지는 `불씨 과수원` 한 스테이지입니다.

## 무엇을 하는 게임인가

1. 탭하거나 드래그해 주민에게 이동합니다. 공격은 자동입니다.
2. 의무병은 체력을 회복하고, 정비공은 대시를 충전하며, 정찰병은 공격을 더 일찍 알려 줍니다.
3. 적을 연속으로 쓰러뜨려 콤보를 잇고 빛 조각을 주워 성장합니다.
4. 중앙 `안전지대`로 돌아오면 주민 구조가 완료되고 능력을 고릅니다.
5. 예고되는 `후방 기습·양쪽 사격·연속 돌진`에 이동과 `대시`로 대응합니다.
6. 마지막에 불꽃 기둥 세 개를 끄고 잿불 장수풍뎅이를 쓰러뜨려 누리를 구합니다.

## v0.6에서 달라진 플레이

- 출동마다 `강풍·번지는 불길·적 증원` 중 하나가 정해지고 공격 순서와 부가 위험이 달라집니다.
- 첫 귀환 뒤 `대열 좁히기·공격 강화·안전 강화` 중 하나를 골라 주민 간격, 공격 속도, 이동·귀환 성능을 바꿉니다.
- 성장 카드는 무작위 세 장 대신 공격·호송·기동이 한 장씩 나와 대응 수단이 운 때문에 사라지지 않습니다.
- 적 처치 뒤 빛 조각이 떨어지고 점수·콤보·레벨 상승으로 이어집니다.
- 피오, 직업 주민 3종, 적 4종을 전용 캐릭터 그림으로 교체했습니다.
- 설명 상자 중심 화면을 HP·구조·시간·점수 중심의 실제 전투 HUD로 다시 만들었습니다.
- 개발 문구를 제거하고 `안전지대·대시·부품`처럼 익숙하고 짧은 말로 통일했습니다.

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

- 코어 19개, 오디오 3개, 자산 3개 테스트
- 3개 밤 × 2개 경로 × 2개 구조 우선순위 × 3개 호송 방식 = 36개 완주 조합
- Chromium UI 시나리오 11개와 모바일 캡처 14장을 준비했습니다. 현재 Codex 샌드박스에서는 Chromium 프로세스와 로컬 포트가 차단되어 UI 시나리오는 건너뛰며, 일반 터미널의 `npm run capture`에서 실행합니다.
- 무입력 자동 진행 불가, v0.4 저장 재화·장비 이전 확인
- 실제 사람의 재미와 자발적 재도전은 자동 검증과 분리해 `PENDING`

## 현재 문서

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
