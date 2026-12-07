# Afterlight Caravan v0.12 엔진 계약서 (v0.11 계약에 더하는 내용)

- 기준 문서: `docs/design/afterlight-v011-engine.md`(구조, 화면 원칙, 소유권은 그대로 유효)
- 설계: `docs/design/afterlight-v012-golden-return.md`
- 이 문서는 v0.12에서 **새로 생기거나 바뀌는** 상태, 사건, HUD, 저장, 테스트 창구만 적는다.
- 수치는 모두 `src/core/config.js`가 단일 출처다(`GOLD`, `EVENTS`, `GOLD_CARDS`). 아래 숫자는 설명용이다.

## 1. 새 규칙 한눈에

| 기능 | 요약 |
|---|---|
| 금빛 귀환 | 충전된 등대에 맡길 때 **사람 n ≥ 6** 그리고 **반경 R 안 적 K ≥ 12**(가정)이면 금빛이다. 첫 판 문턱은 5·8이다. n ≥ 10이고 K ≥ 25면 눈부신 귀환이고 금빛 등불을 2번 고른다. |
| K 세는 법 | 폭발 피해를 주기 **전에** 등대 중심 R(= min(500, 140+30n)) 안의 살아 있는 적 수. 보스는 6으로 센다. |
| 예고 원 | 등대가 충전됐고 줄이 있고 피오가 등대 원 가장자리에서 260 안이면, 등대에 반경 R 점선 원과 ×K 숫자를 그린다. 두 문턱을 다 넘으면 금색 실선이 된다. |
| 금빛 등불 | 금빛 귀환 뒤 3장 중 1장을 고르는 창이다. 진화 4장, 금빛 선물 3장, 채움 1장(금빛 심지)으로 구성된다. |
| 꼬리물이 | 체력 40, 동시 상한 1+floor(n/3), 줄 8명 이상이면 쿨다운 3.2초, 줄 6명 이상이 25초 지속되면 1마리 보장 생성 |
| 판 중 사건 | 130초 예고 → 140초 시작 → 172초 끝. `market`(반딧불 장날, 진행자 랑)과 `grandkids`(보리의 손주들) 2종이다. 튜토리얼이 있는 첫 판에는 사건이 없다. |
| 이름 있는 주민 회전 | 80초 슬롯에 도담 또는 랑이 나온다. 랑은 장날의 진행자다. 한 판에 넷 다 만나지 않는다. |
| 보스 금빛 연동 | 보스가 폭발 반경 안에 있을 때 금빛이면 경직 3초, 피해 40n. 갇힌 주민은 20초마다 3명이다. |

## 2. 상태 추가·변경(읽기 전용 계약)

### `state.options`
`startNight(options)`로 받은 값이다. main.js가 프로필에서 계산해 넘긴다. 코어는 프로필을 직접 읽지 않는다.
- `event`: `'market' | 'grandkids' | null`
- `slot80`: `'dodam' | 'rang' | null`. 80초에 나오는 이름 있는 주민이다.
- `codex`: `{split, tailLantern, knot, echo, bread, cannon, lullaby}`. 이미 점등된 금빛 도감이다. 금빛 창 후보를 고를 때 미점등을 우선한다.
- `tipsSeen`: `{key: true}`. 프로필에 이미 본 "나중에 드러나는 규칙" 팁이다. 금빛 규칙 팁은 `goldRule-6-12`, `#2`, `#3`처럼 최대 3번 기록된다.
- `goldSeen`: 프로필이 금빛 귀환을 한 번이라도 봤는지. true면 금빛 규칙 팁을 띄우지 않는다.

### `state.event`
사건이 없는 판은 `null`이다. 사건이 있으면:

| 필드 | 뜻 |
|---|---|
| `id` | `'market' \| 'grandkids'` |
| `stage` | `'scheduled'`(130초 전) → `'announce'`(130~140) → `'active'`(140~172) → `'done'` |
| `announceAt`, `startAt`, `endAt` | 130, 140, 172 |
| `host` | `'rang'` 또는 `'bori'` |
| `x`, `y` | 장날 고리 중심. 손주들은 첫 아이 위치다. 가장자리 마커용이다. |
| `r` | 장날 고리 반경 90. 손주들은 0이다. |
| `markers[]` | `{x, y, kind}`. 예고·진행 중 화면 가장자리 마커를 그릴 지점이다. 장날은 1개, 손주들은 아직 데려오지 않은 아이마다 1개. |
| `kidsTotal`, `kidsFound`, `kidsHome` | 손주 수 4, 줄에 붙은 수, 맡긴 수 |
| `golds` | 사건 진행 중 금빛 귀환 수 |
| `bestK` | 사건 진행 중 최대 K |
| `success` | 장날은 진행 중 금빛 1회 이상, 손주들은 4명을 한 번에 맡김 |

### 주민(`state.line[]`, `state.lost[]`) 추가 필드
- `kid: true`: 손주다. 0.75배로 그린다. `variant`는 0~3이다. 줄에서 2명 몫으로 센다.
- `dancing: true`: 장날 고리 안에서 춤추는 주민이다. `danceAngle`(라디안) 위치에 서 있다. 합류하면 false가 된다.
- `status: 'homing'`: 172초에 남은 손주가 등대로 걸어가는 중이다. 등대에 닿으면 사라진다(`kidHome` 사건).
- `netUntil`: 은실 그물 진화가 있을 때, 떨어진 주민이 스스로 돌아오기 시작하는 시각이다.

### 등대
- `state.lighthouse.preview`: 매 스텝 계산한다.
  - 필드: `{show, n, R, K, nGold, kGold, gold, dazzling}`
  - `show`는 예고 원과 ×K를 그릴지 여부다. 첫 판 0~60초에는 항상 false다.
  - `gold`는 지금 들어가면 금빛인지(n ≥ nGold 그리고 K ≥ kGold, 손주 4명 예외 포함), `dazzling`은 눈부신 귀환인지다.
- `state.lighthouse.vortex`: `null | {x, y, r, until}`. 소용돌이 등대 진화가 적을 끌어당기는 중이다.

### 그 밖의 상태
- `state.nets[]`: 은실 그물 `{x, y, r, until}`. 안의 적은 멈춘다.
- `state.player.guard`: 잔칫상 목도리. true면 하트 0이 되는 피격 1회를 막는다.
- `state.cards`:
  - `offer`의 카드 `kind`가 늘었다: `'card' | 'gift' | 'evolve' | 'goldGift' | 'wick' | 'rest'`
  - 금빛 창 카드에는 `gold: true`와 `note`가 붙는다. `note`는 "갈래 빛 진화" 또는 "갈래 빛 포함"(기본 카드가 없을 때 함께 받음)이고, 없으면 null이다.
  - `offerGold`: 지금 열린 창이 금빛 창이면 true
  - `pendingGold`: 남은 금빛 창 수
  - `evolved`: `{split, tailLantern, knot, echo}`(boolean)
  - `goldGifts`: `{bread, cannon, lullaby}`(boolean)
- `state.following`: 피오 200 안에서 피오를 쫓는 적 수. HUD "따라옴 N"에 쓴다.
- 적 추가 필드
  - `sleep`: 합창 자장가로 잠든 남은 초. 잠든 적은 받는 피해가 ×1.5다.
  - `netted`: 그물에 묶여 있는 마지막 시각(숫자). `netted > state.t`면 묶인 상태다.
  - `goal`: 장날 나방의 목표가 고리면 `'market'`

### `state.stats` 추가
- `golds`, `dazzling`, `maxK`, `kidsAll`(손주 4명 한 번에), `goldLog[]`(`{t, n, k, tier, named[], kidsAll}`), `goldWindows`, `tipsNew[]`
- `bankLog[]` 항목에 `k`, `tier('quiet'|'normal'|'gold'|'dazzling')`, `named[]`, `event`가 붙는다.

## 3. 사건(`state.events`) 추가·변경

| 사건 | 필드 | 쓰임 |
|---|---|---|
| `previewShow` / `previewHide` | `n`, `K` | 예고 원이 켜지고 꺼질 때(소리를 살짝 띄울 때) |
| `previewTick` | `K`, `step(5,10,15,20,25)` | K가 단계를 넘을 때마다 반음씩 오르는 틱 |
| `previewGold` | `n`, `K` | 접근 중 처음 금빛 조건을 만족할 때. "팅" 화음과 금 실선 전환. 한 번 접근에 1회 |
| `goldReturn` | `x`, `y`, `n`, `K`, `tier('gold'|'dazzling')`, `named[]`, `kids(bool)` | 금빛 귀환. 0.35초 슬로, 금빛 섬광, 하늘 빛기둥 2초, 금빛 종 스팅. `burst`보다 먼저 온다. |
| `bankResult` | 기존 필드 + `k`, `tier`, `named(첫 이름 있는 주민 id 또는 null)`, `event('market'|null)` | 배너. 0인 항목은 생략한다. 금빛이면 "9명 · 끌고 온 적 18 · 금빛 귀환!", 이름 있는 주민과 함께면 "도담과 함께 · 금빛 귀환!" |
| `cardsOffered` | 기존 + `gold(bool)` | 금빛 창이면 금 테두리 등불 3개 |
| `cardChosen` | 기존 + `kind` | `evolve`·`goldGift`·`wick`이면 진화 연출 |
| `evolved` | `id`(`split`·`tailLantern`·`knot`·`echo`·`bread`·`cannon`·`lullaby`·`wick`), `x`, `y` | 금빛 카드를 고른 직후 1.5초 과장 연출(첫 발현) |
| `starShards` | `x`, `y` | 별가루 부채의 별 파편 4갈래 |
| `cometBurn` | `x`, `y` | 불꼬리 혜성이 덮치던 꼬리물이를 태움 |
| `netCast` | `x`, `y`, `r` | 은실 그물 |
| `netRejoin` | `x`, `y` | 그물 진화로 주민이 스스로 돌아옴 |
| `vortex` | `x`, `y`, `r`, `dur` | 소용돌이 등대 시작 |
| `scarfSaved` | `x`, `y` | 잔칫상 목도리가 쓰러질 피격을 막음 |
| `cannon` | 기존 + `twin(bool)` | 쌍둥이 포 |
| `chorus` | `x`, `y`, `count` | 합창 자장가로 적이 잠듦 |
| `eventAnnounce` | `id`, `host`, `x`, `y` | 130초. 장날은 북소리 예고, 손주들은 보리 대사 |
| `eventStart` | `id`, `x`, `y`, `r` | 140초 |
| `eventEnd` | `id`, `success` | 172초 |
| `kidFound` | `index`, `x`, `y` | 손주가 줄에 붙음. 찾는 차임 |
| `kidsAll` | `x`, `y` | 손주 4명을 한 번에 맡김. 완료 화음 |
| `kidHome` | `x`, `y` | 172초 뒤 남은 손주가 등대에 도착 |
| `dawnTeaser` | `x`, `y` | 새벽 장면 끝 0.8초. 부두 등대와 나룻배 실루엣, 뱃고동, 누리 말풍선 |
| `nearMiss` | `need`, `n`, `k` | 반경 안 적은 문턱 이상인데 사람이 모자라 보통 귀환. 판당 2번까지. 팁 "한 명만 더였으면 금빛!"이 함께 나온다(검토 회의 P0-3) |
| `tip` | 기존 | 나중에 드러나는 규칙 팁 1줄 |

## 4. HUD(`hudSnapshot`) 추가

- `lineN`: 지금 줄의 맡기기 인원 n(손주는 2명 몫). 줄 칩 금테 기준(`lineN >= goldN`)
- `preview`: `state.lighthouse.preview` 그대로
- `following`: 숫자. UI는 6 이상일 때만 "따라옴 N"을 보인다.
- `goldN`, `goldK`: 이번 판 금빛 문턱(첫 판 5·8, 이후 6·12. 가정)
- `golds`: 이번 판 금빛 귀환 수
- `event`: `null | {id, stage, at(140), host, kidsFound, kidsTotal}`. 새벽 바 140초 지점에 판 시작부터 "?"를 그리고, `stage`가 announce 이후면 사건 아이콘으로 바꾼다.
- `offerGold`: 지금 창이 금빛인지
- `guard`: 잔칫상 목도리가 있는지
- `hintSpeaker`: 팁 줄을 말하는 이름 있는 주민 id(`'rang'`, `'bori'` 등). 없으면 null이다. 사건 예고는 진행자가 화면 밖에 있어도 이 줄로 나온다(예: "랑: 장날이다! 다들 와!").

## 5. 저장(`src/save.js`, PM 소유, 가산 필드만)

프로필에 다음 필드를 더한다. 기존 필드는 그대로이고, v0.11 기록으로 소급 점등하지 않는다.
- `gold: {split, tailLantern, knot, echo, bread, cannon, lullaby}`: 금빛 도감. 처음 고른 금빛 카드가 점등된다.
- `events: {market, grandkids}`: 처음 본 사건
- `lastEvent`
- `tips: {key: true}`
- `records.goldReturns`(판 최다), `records.maxK`

`applyRun(profile, summary)`의 반환에 다음을 더한다.
- `scene`: 오늘 밤의 장면 한 줄(없으면 null). 예: "2:48 도담과 9명 · 금빛 귀환"
- `next`: 다음에 열 것 한 줄(항상 있음). 예: "다음 밤: 보리의 손주들이 숨어 있어요"
- `codex`: `{gold: [{id, name, lit, new}], events: [{id, name, lit, new}], goldLit, goldTotal, eventsSeen, eventsTotal}`
- `destination`: `{name: '안개 나루', goldNeed: 4, eventsNeed: 2, gold, events, open}`
- `defeatHint`: 쓰러졌을 때 사망 원인별 힌트 한 줄

`planNight(profile)`은 다음 판의 `{firstNight, event, slot80}`를 정한다. main.js가 `startNight`에 넘기고, 결과 화면의 "다음 밤"도 같은 함수로 미리 계산한다.

**main.js → UI**: `ui.showResult(summary, lines, answers, village, result)`. 다섯 번째 인자 `result`에는 `applyRun`의 반환이 그대로 들어간다(`scene`, `next{kind,id,text}`, `codex`, `destination`, `defeatHint`, `records{golds, goldBest, goldRecord, maxBurst, maxK}`).

**말풍선**: `state.bubbles[]` 항목에 `x`, `y`가 있으면(null이 아니면) 그 월드 좌표 위에 띄운다. 금빛 귀환 때 "약속 지켰다!"가 등대 위에 뜬다.

## 6. 테스트 창구 추가(`window.__afterlight`)

- `start(options?)`: `{event, firstNight, slot80, seed}`로 판을 강제한다. 생략하면 프로필 계획을 따른다.
- `plan()`: 지금 프로필로 정한 다음 판 계획
- `debug.offerGold(named?)`: 지금 판에 금빛 창을 바로 연다. `named`는 함께 온 주민 id 배열이고, 기본값은 `['dodam']`이다. UI·아트 캡처용이다.
- `debug.jump(t)`: 렌더 없이 t초까지 빠르게 진행한다. `fastForward`와 같지만 절대 시각이다.
- `autoplay('lure')`: 유인 봇. n ≥ 문턱이고 K ≥ 문턱일 때만 등대로 들어간다.

## 7. 소유권(v0.11과 같음)

| 담당 | 고칠 수 있는 파일 |
|---|---|
| 아트·VFX | `src/render/**` |
| 사운드 | `src/audio/**`, `scripts/render-music.mjs`, `assets/audio/*.wav` |
| UI/UX | `src/ui/**`, `src/style.css`, `index.html` |
| QA | `test/**`, `scripts/balance.mjs`, `scripts/shots.mjs`, `scripts/playlog.mjs`, `docs/qa/**` |
| PM | `src/core/**`, `src/main.js`, `src/input.js`, `src/save.js`, 통합 |
