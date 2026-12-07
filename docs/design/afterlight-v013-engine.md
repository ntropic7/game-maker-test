# Afterlight Caravan v0.13 엔진 계약서 (v0.12 계약에 더하는 내용)

- 기준 문서: `docs/design/afterlight-v012-engine.md`, `docs/design/afterlight-v011-engine.md`
- 설계: `docs/design/afterlight-v013-misty-ferry.md`. 끝의 PM 부록(0단계 측정)이 최종 기준이다.
- 수치와 데이터는 `src/core/config.js`(`NIGHTS`, `FERRY_ZONES`, `HERON`)가 단일 출처다.

## 1. 밤(night)

`startNight({ night: 'orchard' | 'ferry', ... })`로 고른다. 튜토리얼 첫 판은 언제나 과수원이다.

| 상태 | 뜻 |
|---|---|
| `state.night` | 밤 정의. `{id, name, world, playerStart?, zones, timeline, terrain?, boss, events}` |
| `state.world` | `{width, height, lighthouse:{x,y}}`. 렌더·카메라는 전역 `WORLD` 대신 이것을 쓴다(밤마다 등대 위치가 다르다). |
| `state.lighthouse.x/y` | 이 밤의 등대 위치(과수원 500,700 / 나루 560,880) |
| `state.terrain` | 과수원은 `null`. 나루는 아래 |
| `state.night.goldK` | 이 밤의 금빛 적 문턱(나루 8, 없으면 12). `goldThresholds(state)`와 HUD `goldK`가 반영한다. 판 요약에도 `goldN`·`goldK`로 실린다(아깝다 1줄이 쓴다) |
| `state.options.firstVisit` | 이 밤 첫 방문이면 true(나루는 나방 ×0.8 추가). 나루 보스 체력은 첫 방문이든 다시 오든 1.0배(`night.laterBossHp`) |

### 안개 나루 지형 (`state.terrain`)
- `water[]`: `{x, y, w, h}`. 강 띠 하나 `{-400, 600, 1800, 140}`. 맵 밖까지 이어져서 적이 강 끝을 돌아오지 못한다(F1)
- `crossings[]`: `{id, name, x, y, w, h, ground, open, cx}`
  - **돌다리** `stone`: x 470~550, y 590~750. 사람과 적이 모두 건넌다. 등대 바로 앞 큰길이다.
  - **배다리** `pontoon`: x 810~890, y 590~750. 사람(피오·주민)만 건넌다. `open=false`면 사람도 못 건넌다(사건 "풀린 배다리").
- `top`(600), `bottom`(740): 강 띠의 위·아래 기슭
- **규칙**
  - 물에는 아무도 못 들어간다. **나방도 강 위로 못 난다.**
  - 적은 강 건너편 목표를 돌다리로 돌아서 쫓는다.
  - 배다리 앞에서는 0.8초 서성인다(`enemy.stallT`). 우회를 시작할 때, 그리고 우회 중 배다리 기슭 구역에 들어설 때마다(6초에 한 번, `enemy.stalledAt`) 서성인다. 땅 적이 서성일 때 `enemyStalled` 사건이 나간다.
  - **배다리 출렁임**(피오만): 배다리 위에 가만히(30px/s 미만) 1.0초 서 있으면 가까운 기슭 쪽으로 40px 밀려난다. 사건은 `pontoonSway {x, y}`, 규칙 팁은 "배다리는 출렁여서 오래 서 있을 수 없어요"다. 배다리가 안전지대가 되지 않게 한다(F18).
  - 넉백, 소용돌이 끌기, 먼 나방 되부르기, 보스 소환, 누리 등장은 모두 지형을 지킨다. 물에 들어가지 않고, 피오가 있는 기슭에서 일어난다.
  - 등대 폭발은 지형과 상관없이 반경 안 모두에게 닿는다(강 건너 적도 터진다).
- **나루 좌표**
  - 등대 (560, 880), 피오 시작 (560, 1060)
  - 구역: north (480,300)/far (480,160), east (860,410)/far (930,310), west (160,420)/far (80,320), south (520,1250)/far (470,1330)
  - 해오라기 둥지 (880, 190)(그림 소품)
- **적 추가 필드**: `routing`(강 건너 목표를 돌다리로 우회 중), `stallT`(서성임 남은 초), `stalledAt`(마지막 서성임 시각)
- **피오 추가 필드**: `lastCrossing`(`'stone'|'pontoon'`, 마지막으로 지난 다리), `lastCrossingAt`, `pontoonStill`(배다리 위 정지 누적 초)

## 2. 보스: 안개 해오라기 (`state.boss.type === 'heron'`)

과수원 보스는 `type: 'beetle'`이다(기존 필드는 그대로).

해오라기 필드: `{type:'heron', x, y, radius, hp, maxHp, state, timer, telegraphMax, x1, y1, x2, y2, wet, dirX, dirY, phase2, stagger, flash, facing, home, soakedUntil}`

**상태 흐름**: `enter`(둥지에서 무대로 날아옴) → `hover`(피오에게서 약 120 거리를 맴돎, `HERON.hoverDistance`)

| 상태 | 내용 |
|---|---|
| `telegraph` | 내리꽂기 예고 1.2초, 2단계 1.0초, 연속 두 번째 0.9초. 선분 `(x1,y1)→(x2,y2)`(폭 70)과 끝점 원 r40. `wet`이 true면 끝점이 물이다(파란 원과 물결 표시), 아니면 회색 원 |
| `plunge` | 선분을 따라 560/s로 내리꽂는다. 피오와 닿으면 하트 1(원인 `plunge`), 주민과 닿으면 떨어짐 |
| `stun` | 끝점이 물이면 **젖어서 3초 기절**. 받는 피해 ×3. 기절 중에는 `soaked: true`. 사건 `heronSoaked` |
| `recover` | 땅에 꽂혔으면 0.8초 뒤 다시 날아오른다 |
| `breath` | 안개 숨. 9초마다 장판 `hazards[]` `kind:'mist'` 원 5개(r60, 예고 1.0초, 피해 1) |
| `dead` | 쓰러짐. 날개를 접고 물러난다. 누리가 풀려나 줄 맨 앞에 붙는다(기존 `nuriFreed`) |

**그 밖**
- 2단계(체력 50% 이하): 꼬리물이 2와 나방 12를 부른다. 20초마다 갇힌 주민 3명이 남쪽 기슭(y ≥ 760, 등대 300 안)에 떨어진다.
- 평소 받는 피해는 ×0.4(깃털)다. 금빛 폭발 연동(경직 3초, 40n, K 가중 6)은 v0.12와 같다.

**사건**

| 사건 | 필드 | 쓰임 |
|---|---|---|
| `heronTelegraph` | `x1, y1, x2, y2, wet, dur` | 날개 그림자 선, 끝점 원, 물결 표시. 예고음 |
| `heronPlunge` | `x, y` | 내리꽂는 순간 |
| `heronSoaked` | `x, y` | 물에 빠짐. 물보라, 깃털 털기. 너울 말풍선 "옳지, 젖었다!" |
| `heronRise` | `x, y` | 다시 날아오름 |
| `telegraph` | `kind:'mist'` | 안개 숨(재 비 코드 재사용, 색만 다름) |
| `bossWarning`, `bossArrive`, `bossRoar`, `bossPhase2` | `boss`('beetle'\|'heron') | 기존 사건에 보스 종류가 붙는다(필드 이름은 `boss`. `type`은 사건 종류라 쓰지 않는다) |
| `bossDefeated`, `bossHit` | | 기존 |

패배 힌트(사망 원인 `plunge`): "물을 등지고 서면 해오라기가 강에 빠져요"

## 3. 사람과 사건 (나루)

**뱃사공 너울** `named: 'neoul'`
- 80초에 동쪽 구역(배다리 북쪽 근처)에 고정으로 나온다.
- 대사: 합류 "건너려면 배다리로 와.", 맡김 "등불 고맙구먼."
- 선물 **뱃노래**(`gift: 'song'`): 마지막으로 건넌 다리가 배다리이고(`player.lastCrossing === 'pontoon'`) 20초 안에 충전 폭발로 맡기면, 다음 충전이 10초가 아니라 6초(`GIFTS.song.recharge`)다.
- 그림: 나이 든 뱃사공. 삿갓, 노, 덥수룩한 수염, 따뜻한 눈.

**사건 `fogBridge` "풀린 배다리"**(진행자 너울, 나루 **두 번째 방문**부터 나온다. 첫 방문은 사건이 없다)
- 130초: 팁 "너울: 안개에 배다리가 풀렸구먼!"
- 140초: `crossingClosed {id:'pontoon'}`. 배다리 위의 사람은 가까운 기슭으로 옮겨진다. 피오와 다른 기슭에 남은 줄 끝은 그 자리에 떨어진다(`villagerDropped` 원인 `bridge`). 그 기슭에 남으니 돌다리로 되찾을 수 있다(F5).
- 140~172초: 북쪽 나방 ×1.2
- 172초: `crossingOpened`
- 성공: 진행 중 금빛, 또는 종료 후 8초 안 금빛 1회

**사건 공통 수정**: 사건이 끝난 뒤 8초 안에 시작한 맡기기도 사건 맡기기로 센다(장날 "174초 눈부신" 결함). `state.event.graceUntil = endAt + 8`

`grandkids`(재사용): 나루에서는 아이가 `NIGHTS.ferry.kidSpots`에 나온다. 북쪽 2곳 (400,500)·(960,470), 남쪽 2곳 (300,880)·(930,960)이고 다리 가까이다(QA 권고). 밤에 맞지 않는 사건(나루의 장날 등)은 만들지 않는다(F17).

## 4. HUD 추가 (`hudSnapshot`)
- `night`: `{id, name}`
- `crossings`: `[{id, open}]`(나루만). 배다리가 닫혔을 때 아이콘이나 문구에 쓴다.
- `bossType`: `'beetle' | 'heron' | null`

## 5. 저장과 판 사이 흐름 (`src/save.js`, 가산 필드)
- `unlocked: {ferry: bool}`. 열림 조건은 `tutorialDone && (금빛 도감 ≥ 4 || 튜토리얼 뒤 판 수 ≥ 4)`이다.
- `nights: {orchard: {runs, clears, goldBest, maxK, lastEvent}, ferry: {…}}`
- `met.neoul`
- `ferryWindows`(0~12): 나루 건넛마을 창문. 나루 판에서 맡긴 6명마다 1칸이고 판당 최대 4칸이다. `renderer.render(..., { nightWindows })`로 넘긴다.
- `history[]` 항목 추가 필드: `night`, `startPath('card'|'tile'|'title'|'retry')`, `nextStartDelay`(ms, 결과 화면이 뜬 뒤 다음 출발까지), `pickedNight`
- `planRun(profile, nightId?)`: `{night, firstNight, event, slot80, firstVisit}`. nightId를 생략하면 추천 밤이다(방금 열린 밤, 아니면 직전과 다른 밤).
  - 나루 첫 방문은 `event: null`이다. 그다음은 풀린 배다리부터 시작해 손주들과 번갈아 나온다.
- 과수원은 `planNight(profile)`가 사건을 고른다.
- `applyRun()` 반환에 추가되는 필드

| 필드 | 내용 |
|---|---|
| `faceCard` | 결과 화면의 **주 버튼**. `{night, nightName, named, line, isNew}`. 예: `{night:'ferry', named:'neoul', line:'등불 켜 두마. 또 와.'}`. 고르는 순서는 방금 열린 밤 → **쓰러진 판이면 같은 밤**(`ferryRetry`, `orchardRetry`) → 안 본 사건이 있는 밤 → 다른 밤이다 |
| `otherNight` | `{night, nightName, event, eventName, named, record}` 또는 null. 작은 타일 |
| `nearMissLine` | 아깝다 1줄(문자열) 또는 null. 예: "1:30 도담과 9명 · 1마리 모자라 금빛을 놓쳤어요" |
| `unlockedNow` | `{id, name}` 또는 null. 이번 판으로 열렸으면 |

## 6. main.js와 테스트 창구
- `start({night, event, firstNight, slot80, seed})`: 밤을 강제한다.
- `startNight(nightId, startPath)`: UI가 얼굴 카드나 밤 타일을 누르면 부른다(`ui.onStart(night, path)` 콜백).
- 결과 화면이 뜬 시각부터 출발까지를 재서 `history`에 남긴다.
- 기록 복사(`getLog`)에는 마지막 판 요약과 답 말고도 최근 12판의 `history`(판마다 답, 시작 경로, 다음 출발까지 시간, 다리 선택)와 `nights`가 실린다. 세션 끝에 한 번만 복사해도 오너 테스트 판정에 필요한 기록이 모두 남는다.
- `debug.jump(t)`, `autoplay('pontoonOnly'|'stoneOnly'|'mixed'|…)`

## 7. 소유권(같음)

| 담당 | 고칠 수 있는 파일 |
|---|---|
| 아트·VFX | `src/render/**` |
| 사운드 | `src/audio/**`, `scripts/render-music.mjs`, `assets/audio/*.wav` |
| UI/UX | `src/ui/**`, `src/style.css`, `index.html`, `test/ui.test.mjs` |
| QA | `test/core/**`, `scripts/balance.mjs`, `scripts/shots.mjs`, `scripts/playlog.mjs`, `scripts/perf.mjs`, `docs/qa/**` |
| PM | `src/core/**`, `src/main.js`, `src/input.js`, `src/save.js` |

## 8. QA 반영 최종 수치 (2026-12-01)

| 항목 | 값 | 근거 |
|---|---|---|
| `HERON.hp` | 2300 | 2900에서 보스전 중앙 105초 → 권고 |
| `HERON.plungeInterval` | 6 | 5초에서 균형 봇 사망 7/21이 내리꽂기 |
| `NIGHTS.ferry.goldK` | 8 | K 10에서 유인 봇 금빛 1.27회/판 |
| `NIGHTS.ferry.firstVisitEase` | 0.8 | 0.85에서 균형 봇 첫 방문 70% |
| `NIGHTS.ferry.laterBossHp` | 1.0 | 다시 온 나루 클리어 60% |
| `NIGHTS.ferry.kidSpots` | 북 2·남 2 | 네 구석 배치로 넷 한 번에 0~2/30 |

결함 처리 표는 `docs/qa/afterlight-v013-qa.md`에 있다.

## 9. 검토 게이트 추가분 (2026-12-01)

- **판 요약**(`runSummary`, 오너 로그 `summary`)
  - `crossings: {stone, pontoon}`: 피오가 다리에 올라선 횟수. 나루만 있고 과수원은 `null`
  - `firstCrossing: {id, t}`
  - `history` 항목에도 같은 필드가 붙는다.
- **규칙 팁 키**(프로필당 1회)
  - `ferryRule`: 8초 또는 첫 서성임
  - `pontoonPeople`: 배다리에 처음 올라설 때
  - `heronWater`: 해오라기 등장 때
  - `pontoonSway`: 배다리 출렁임
- **피오 추가 필드**: `onCrossing`(지금 올라선 다리 id 또는 null)
