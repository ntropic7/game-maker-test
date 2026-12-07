# Afterlight Caravan v0.11 엔진 계약서

2026-11-30 / 메인 에이전트(PM·통합 담당)

설계 기준은 [통합 설계](afterlight-v011-lantern-caravan.md)다. 이 문서는 여러 담당자가 동시에 작업해도 서로를 깨뜨리지 않게 하는 구조, 상태, 사건, 소유권 규칙을 정한다.

## 구조

| 층 | 파일 | 역할 | DOM |
|---|---|---|---|
| 시뮬레이션 | `src/core/*.js` | 규칙, 수치, 결정적 진행(시드 고정), 사건 발행 | 없음(Node 테스트 대상) |
| 렌더 | `src/render/*.js` | 캔버스 그리기, 조명, 스프라이트, 입자, 카메라 | canvas |
| 소리 | `src/audio/*.js` | 음악 교차 재생, 합성 효과음, 사건 → 소리(`cues.js`) | 없음 |
| UI | `src/ui/*.js`, `src/style.css`, `index.html` | HUD, 등불 카드, 시작(마을), 일시정지, 결과 | DOM |
| 통합 | `src/main.js`, `src/input.js`, `src/save.js` | 고정 간격 루프, 입력, 저장, 수명주기, 테스트 창구 | 둘 다 |

- `npm run build`: `scripts/build.mjs`가 `src/main.js`부터 ES 모듈을 한 스코프의 `src/bundle.js`로 묶는다.
  - **최상위 이름은 프로젝트 전체에서 겹치면 안 된다.**
  - import 별칭(`as`)과 default export는 금지다.
  - 순환 import도 금지다.
- 브라우저는 `src/bundle.js` 하나만 읽는다. 개발 서버, file://, claude.ai 아티팩트 모두 같다.
- 외부 라이브러리와 네트워크는 쓰지 않는다.
  - 그림은 전부 코드로 그린다(Canvas 2D, 오프스크린 스프라이트 캐시).
  - 음악은 `assets/audio/*.wav` 3곡(직접 합성)을 쓰고, 폰트는 `assets/fonts/noto-sans-kr-{400,800}.woff2`다.

## 시뮬레이션 상태(읽기 전용 계약)

렌더와 UI는 `state`를 읽기만 한다. 바꾸는 것은 `src/core`와 `src/main.js`뿐이다. 좌표는 월드 단위다(월드 1000×1400, 등대 (500,700), 화면 가로 440단위).

- `state.phase`: `playing` | `cards`(카드 선택, `timeScale` 0.1) | `dawn`(새벽 연출, `endTimer` 0→3.4) | `fallen`(쓰러짐, 0→1.8) | `ended`. 결과는 `state.result`에 `dawn` 또는 `fallen`으로 남는다.
- `state.t`: 밤 경과 초. 보스는 220초에 등장하고 210초에 예고된다.
- `state.player`: `{x, y, vx, vy, hearts, maxHearts, inv(무적 남은 초), facing(±1), moving, hurt}`
- `state.line[]`: 피오를 따르는 주민. 0번이 피오 바로 뒤다.
  - 필드: `{id, x, y, variant(0~4), named(null|'bori'|'dodam'|'rang'|'nuri'), moving, facing, joining}`
- `state.lost[]`: 줄 밖의 주민.
  - `status`: `lost`(웅크림, 합류 가능) | `dropped`(떨어짐, `timer`/`timerMax` 동안 되찾기) | `hiding`(덤불로 걷는 중)
  - `cluster`: 무리 식별자
- `state.enemies[]`: `{id, kind('moth'|'biter'|'lump'), x, y, radius, hp, maxHp, state, timer, flash, stun, facing, aimX, aimY(꼬리물이 예고 끝점)}`
  - 꼬리물이 `state`: `approach` → `telegraph`(0.9초) → `dash` → `recover`
  - 재덩이 `state`: `walk` → `telegraph`(1.0초, `hazards`에 원) → `walk`
- `state.hazards[]`: 예고 장판 `{kind('slam'|'ash'), x, y, r, t, dur, resolved}`. `t/dur`가 채움 비율이다.
- `state.shots[]`: `{x, y, vx, vy, life, damage, from('pio'|'villager'|'cannon'), r}`
- `state.lighthouse`: `{x, y, radius, charge(0~1, 1이면 폭발 가능), absorbing[](빨려 드는 중인 주민, absorbFromX/Y), absorbed[], pending, flash, echoes[]}`
- `state.boss`: 보스가 없으면 `null`.
  - 필드: `{x, y, radius, hp, maxHp, state, timer, telegraphMax, dirX, dirY, chargeLength, phase2, stagger, flash, facing, targetStone, hintStone, hintUntil}`
  - `chargeLength`: 무대 끝까지 실제로 달릴 거리. 예고 띠 길이와 같다.
  - `targetStone`: 돌진 경로 위 첫 돌등의 인덱스(없으면 -1).
  - `hintStone`: 첫 돌진에서만 강조할 돌등. `hintUntil`까지 보인다.
  - `state` 값: `enter`, `walk`, `telegraph`, `charge`, `recover`, `stun`, `dead`
- `state.stones[]`: 보스 무대 돌등 `{x, y, r, hits, broken, crack}`
- `state.bubbles[]`: 말풍선 `{named, text, until}`. 동시에 최대 2개다.
- `state.tutorial`: `{step, hint(화면 문구 또는 null), done, flags}`. step은 `move` → `moths` → `bori` → `second` → `toLighthouse` → `bank` → `free` → `done` 순서다.
- `state.cards`: `{offer(null|카드[]), pendingLevels, owned{split,tailLantern,knot,longLine,echo,wideLight: 0~2}, gifts{bread,cannon,lullaby}}`
  - 카드 필드: `{id, name, line, icon, level, kind('card'|'gift'), from}`
- `state.wave`: `{index, warningAt(예고 중이면 시각), activeUntil}`
- 요약 API:
  - `hudSnapshot(state)`: HUD용.
    - `droppedRecently`는 꼬리 피격으로 줄이 줄어든 직후 0.6초 동안 true다(맡기기와 구분).
    - `hint`는 첫 판 안내 문구이거나, 진행 중인 팁(`state.tip`)이다.
    - `firstNight`와 `banks`는 첫 카드 설명에 쓴다.
  - `runSummary(state)`: 결과와 오너 로그용

## 사건(`state.events` → `drainEvents`)

모든 사건에 `type`과 `t`가 있다. 위치가 있는 사건은 `x`와 `y`도 있다.

| 사건 | 추가 필드 | 쓰임 |
|---|---|---|
| `shot`, `shotHit` | `from` | 총구 빛, 명중 불티 |
| `enemyHit`, `enemyKilled` | `kind`, `cause('shot'|'burst'|'tail'|'cannon'|'dissolve')`, `combo` | 피격 섬광, 처치 폭발 |
| `villagerJoined`, `villagerRecovered` | `count`, `named` | 합류 고리, 차임 |
| `villagerDropped` | `count`, `cause`, `remaining` | 실 끊김, 툭 소리 |
| `villagerHiding`, `bubble`, `clusterAppeared`, `namedAppeared` | | 보조 |
| `bankStart` | `count`, `charged` | 맡기기 시작 |
| `absorb` | `index`, `count`, `named` | 인원마다 상승음 |
| `burst` | `radius`, `count`, `kills`, `echo` | 귀환 폭발(인원별 단계 연출) |
| `bankQuiet` | | 충전 중 맡기기 |
| `light` | `amount`, `total` | 빛 숫자 |
| `levelUp` | `level` | 레벨 연출 |
| `cardsOffered`, `cardChosen` | | 카드 |
| `playerHit` | `hearts`, `cause` | 피격 연출 |
| `heal` | | 회복 연출 |
| `fallen` | | 쓰러짐 |
| `telegraph` | `kind('biter'|'slam'|'ash'|'charge')` | 예고음 |
| `biterDash`, `slam`, `hazardImpact` | | 공격 발동 |
| `waveWarning`, `waveStart` | | 밤의 물결 |
| `bossWarning`, `bossArrive`, `bossRoar`, `bossCharge` | | 보스 등장과 돌진 |
| `bossStun` | `stoneX`, `stoneY`, `broken` | 돌등 충돌 기절 |
| `bossRecover`, `bossPhase2`, `bossHit` | | 보스 상태와 피격 |
| `bossDefeated`, `nuriFreed` | | 보스 격파, 누리 해방 |
| `ashRain`, `cagedVillagers` | | 보스 패턴 |
| `dawn`, `runEnd` | | 새벽과 판 종료 |
| `lighthouseReady`, `cannon`, `tailPulse`, `tutorial` | | 보조 |
| `hurtPulse` | `r` | 피격 순간 주변 적을 밀어내는 등불 펄스 |
| `bankResult` | `count`, `kills`, `light`, `healed`, `charged`, `record` | 맡기기 한 번의 결과. UI 배너 "N명 맡김 · ×K 처치 · +M 빛"에 쓴다. |
| `tip` | `text` | 한 판에 한 번씩 뜨는 짧은 팁. 첫 떨어짐, 등대 재안내, 보스 첫 돌진에 쓴다. |
| `hazardFizzle` | `kind` | 예고 중 주인이 쓰러져 불발한 장판 |

## 화면 원칙(설계 회의 합의, 바꾸려면 PM 승인)

1. 판 중 입력은 이동 하나뿐이다. 버튼은 일시정지 하나다.
2. 판 중 화면 중앙 60%에는 DOM 패널을 띄우지 않는다. 카드는 하단 1/3이다.
3. 동시에 보이는 텍스트 요소는 3개 이하다.
4. 예고 문법은 셋뿐이다. 빨간 채움 = 피하기, 보라 점선 = 꼬리 노림, 흰 깜빡임 = 0.3초 뒤 발동. 예고는 0.9초 이상이고, 어둠 위 최상위 레이어에 그린다.
5. 적은 어둠 속에서도 발광하는 눈 2개로 읽혀야 한다.
6. 피하는 표현이 있다.
   - 장르 표준 표현을 그대로 쓰지 않는다: 경험치 보석 흡수, 궤도 구슬, 서바이버식 카드 레이아웃.
   - 비명이나 유리 깨짐 같은 차가운 소리를 쓰지 않는다.
7. 성능 예산: 390×844@2 헤드리스에서 적 200마리일 때 렌더 6ms 이하. 계측은 `__afterlight.fps().renderMs`로 한다.

## 테스트 창구(`window.__afterlight`)

- 읽기: `state`, `scene`, `profile`, `hud()`, `summary()`, `audio()`, `fps()`, `render()`
- 조작:
  - `start()`, `title()`, `pause(bool)`
  - `setInput({x,y}|null)`: 같은 입력 경로로 이동을 대신한다.
  - `card(index)`
  - `autoplay(name|null, {cards})`: 봇이 입력을 대신한다.
  - `fastForward(seconds)`: 렌더 없이 진행한다.
  - `resetProfile()`
  - `lockQuality(dpr|null)`, `quality()`: 렌더 배율 고정(캡처·측정용)과 현재 값. 평소에는 프레임이 밀리면 배율이 0.25씩 자동으로 내려간다(최저 1).
- 상태를 직접 바꾸는 테스트는 `test/core`(Node)에서만 한다. 브라우저 테스트는 입력 경로만 쓴다.

## 소유권(병렬 작업 규칙)

| 담당 | 고칠 수 있는 파일 | 금지 |
|---|---|---|
| 아트·VFX | `src/render/**` | core, ui, audio, main |
| 사운드 | `src/audio/**`, `scripts/render-music.mjs`, `assets/audio/*.wav`(새 곡 추가 가능) | 나머지 |
| UI/UX | `src/ui/**`, `src/style.css`, `index.html` | 나머지 |
| QA | `test/**`, `scripts/balance.mjs`, `scripts/shots.mjs`, `docs/qa/**` | src 전부(결함은 보고) |
| PM(메인) | `src/core/**`, `src/main.js`, `src/input.js`, `src/save.js`, 통합 | — |

다른 층에 필요한 변경은 직접 하지 말고 "요청" 목록으로 보고한다(예: 사건 필드 추가, 상태 필드 추가).
