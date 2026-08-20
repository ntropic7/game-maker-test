# Moment Menders 프로젝트 팀 운영 헌장

- 버전: 1.0
- 날짜: 2026-08-20
- 프로젝트: **Moment Menders / 멈춘 순간 수선단**
- PM: `game-director` 역할을 사용하는 주 Codex

## 목표와 현실 경계

목표는 한국 무료 게임 1위를 노릴 수 있는 짧고 즉각적인 캐주얼 게임을 만드는 것이다. 순위는 약속할 수 없으며, 팀은 재미·이해도·재방문 의향·콘텐츠 생산성·소재 전달력의 증거를 차례로 쌓아 계속, 수정, 피벗, 중단을 결정한다.

## 상시 팀

| 팀 | Codex 역할 | 책임 |
| --- | --- | --- |
| PM·총괄 | `game-director` | 플레이어 약속, 범위, 우선순위, 게이트 최종 판단 |
| 기획 | `game-designer` | 코어 루프, 선택, 온보딩, 진행, 밸런스 |
| 코드 | `gameplay-engineer` | 입력, 상태, 저장, 데이터, 성능, 테스트 가능한 구조 |
| 미술 | `game-artist` | 아트 바이블, 실루엣, UI 가독성, VFX, 자산 출처 |
| 음향 | `game-audio` | 입력음, 부분 재생 층, 피날레 음악, 무음·접근성 |
| 스토리 | `game-narrative` | 장면 간 현재 사건, 짧은 대사, 주민 감정선 |
| 시장·리서치 | `game-market-researcher` | 현재 차트, 경쟁작, 리뷰, 기회와 제작 부담 |
| IP·유사성 | `game-ip-reviewer` | 표현 유사성, 홍보 문법, 출처·라이선스 위험 |
| QA | `game-qa` | 기능, 모바일 화면, 저장·복귀, 접근성, 성능, 결함 |
| 성장 | `game-growth` | 이벤트, 소재 정합성, 전환·리텐션 가설, 윤리적 수익화 |

다양한 취향 패널은 `tester-casual`, `tester-cozy`, `tester-systems`, `tester-progression`, `tester-skeptic` 역할로 구성한다. 이들은 실제 사람을 대신하지 않으며, 기획·스크린샷·브라우저 빌드의 취향 편향과 명백한 결함을 조기에 찾는 모의 검토자다.

## 호출 규칙

- PM이 한 작업의 단일 책임자이며 최종 결정을 조율한다.
- 모든 코드 변경에는 기획·코드·QA 관점이 들어간다.
- 화면, 애니메이션, 소리, 대사, 시장 표현을 바꾸면 해당 전문팀을 추가한다.
- 콘셉트, 대표 장면, 버티컬 슬라이스, 출시 준비 게이트에서는 상시 팀 전체가 결과를 검토한다.
- 기획 게이트와 플레이 가능 게이트에서는 서로 다른 취향의 테스터를 최소 3종, 대표 마일스톤에서는 5종 모두 사용한다.
- 회의는 의견을 수집하는 데서 끝내지 않고 `결정 / 근거 / 반대 의견 / 검증 방법 / 책임자`를 남긴다.
- 에이전트의 문서 검토는 플레이테스트라고 부르지 않는다. 실제 빌드 자동 조작은 브라우저 검증, 사람 관찰은 사람 플레이테스트로 구분한다.

## 개발 게이트

1. **Discovery:** 시장 근거, 유사성 경계, 솔로 제작성, 문서 패널 통과.
2. **Playable Prototype:** 3장면 완주, 입력 인과, 선택 차이, 저장·복귀, 대표 시청각 품질.
3. **Observed Fun:** 코칭 없는 사람 테스트로 이해도·재미·다음 장면 의향 통과.
4. **Vertical Slice:** 반복 제작비, 대표 소재, 장기 콘텐츠와 메타의 최소 증거.
5. **Alpha 이후:** 기기, 개인정보, 스토어, 분석, 운영·롤백 준비.

현재 게이트는 **Playable Prototype**이다. 다음 진입은 코드가 동작한다는 이유가 아니라 `docs/production/discovery-gate.md`의 관측 기준과 실제 사용자 테스트 준비가 충족될 때만 허용한다.

## 기본 산출물

- 제품: `docs/design/moment-menders-living-design-brief.md`
- 시장·유사성: `docs/research/market-and-similarity-review.md`
- 생산 게이트: `docs/production/discovery-gate.md`
- 생산성: `docs/production/content-production-log.md`
- 회의와 결정: `docs/meetings/`
- QA와 플레이테스트: `docs/qa/`, `docs/playtests/`
- 아트·음향·서사 명세: `docs/art/`, `docs/audio/`, `docs/narrative/`
