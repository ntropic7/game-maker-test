# v0.22 「빛을 잇는 밤」 QA 측정 계획 (QA, 2026-12-09 · 1차: 도구 준비)

근거: 설계 `docs/design/afterlight-v022-signature.md`(2판) §2 빛 머금기, §3 막과 보스·껍데기·우리·작은 포획자, §12.4 판 요약, §13 난이도와 검증 목표, §14 순서. 목표 새벽 비율은 v0.21 §3.6 그대로다(`docs/design/afterlight-v021-growth.md`).

원칙:
- 봇은 **안전망**이다. 깰 수 있는지, 성장 곡선이 설계대로인지, 시그니처가 판 안에서 일어나는지, 고장이 없는지를 본다. 재미의 증거가 아니다(사람 판정은 PM 내부 확인과 오너 테스트 #4).
- 이번 차례(1차)에는 config와 게임 코드를 고치지 않는다. 수치 조정은 병합 뒤 2차에서 한다.
- 무거운 실행(봇 묶음, 전체 테스트, 브라우저)은 모두 `.work/tools/browser-lock.sh <명령>`으로 감싼다. 워커는 2개 이하다. 이 PC는 메모리 4GB를 여러 세션이 함께 쓴다. 끝나면 `pgrep -af "node|chrom"`으로 남은 프로세스가 없는지 본다.
- 판정: 점 추정이 목표 안이면 PASS, 95% Wilson 구간이 목표와 겹치지 않으면 FAIL, 그 사이는 경계다. 경계 칸은 시드를 40으로 늘린다.

## 1. 도구(1차에 고친 것)

| 파일 | 바뀐 것 |
|---|---|
| `scripts/qa-signature.mjs`(새) | 시그니처 추적기(판을 연 직후 · 틱 · 사건 · 끝)와 표 셋(시그니처, 막과 보스, 시험 칸·★·버전), v0.22 계약 점검 줄. meta-sim과 balance가 함께 쓴다 |
| `scripts/meta-sim.mjs` | 판마다 `sig` 기록. 보고서 1-6절(시그니처 표 셋, 단계 · 캐릭터마다 + 단계마다 세 캐릭터 합). 3절 계약에 v0.22 상태·HUD·요약 키, 새 사건, 판 밖 API(`forgeCost`·`canForge`·`forgeWeapon`·`runHistory`), ★ 비용표 대조, 단계 ★가 판 요약 `forgeStars`와 같은지. 성장 단계에 ★(아래 1.2). 판 이어 하기 가게에 ★(실제 `forgeWeapon`이 있을 때만)와 규칙 `forge`("★ 먼저"). 해시에 lighthouse·boss·midboss·weapons·captives·infusion 더함 |
| `scripts/meta-ab.mjs`(새) | 같은 훈련 A/B. 단계(기본 중반) 프로필에서 봉인 해방과 ★만 바꿔(stage · noForge · noSeal · bare) 같은 시드 짝으로 돈다. 해방 규칙과 벼림 규칙(★ 올린 판 ≥ 안 올린 판)을 본다. `--parts`로 두 프로세스까지 나눈다 |
| `scripts/balance.mjs` | `--suite=v021`(기본)이 판 요약의 새 필드(infusion · shells · captives · acts · trial · forgeStars · version)를 남기고, 같은 추적기로 `sig`를 잰다. 보고서 끝에 같은 표 셋(그룹마다 + 좋은 봇 합) |

새 필드가 없으면(병합 전) 값은 null이고 표에는 "-"로 나온다. 막 시작과 보스 싸움만은 v0.21 사건(actChange · midbossSpawn · midbossKilled · bossArrive · bossDefeated)으로 채워 기준선 비교값을 남긴다. 표의 "원자료" 칸이 `v021/v021`이면 이 값이고, 병합 뒤에는 `summary/state`가 나와야 한다.

### 1.1 지표를 어떻게 재나(§13)

| 지표 | 잰 방법(요약 필드가 있으면 그것이 먼저) | 목표 |
|---|---|---|
| 첫 머금기 시각 | `state.infusion`이 처음 켜진 틱, 또는 첫 `infuse` 사건 중 이른 것 | 0:45 안인 판 ≥ 90% |
| 머금은 시간 비율 | `summary.infusion.time ÷ summary.time`(없으면 머금은 틱 합) | 중앙 30~50% |
| 머금은 동안 처치 비율 | `summary.infusion.kills ÷ summary.kills`(없으면 머금은 틱의 `state.stats.kills` 증가) | 중앙 ≥ 40% |
| 작은 포획자 껍데기 | `bossKind`가 막 보스(kingBurr · queenSpider · beetle)가 아닌 첫 `shellClose` → 같은 `bossId`의 `shellBreak` 시각 | 2:10 안에 깬 판 ≥ 70% |
| 막 보스 껍데기 | 막 보스 `shellClose`마다 끝을 셋으로 나눈다: 맡기기로 깸(`shellBreak`) · 금 감으로 끝(`shellCrack` 뒤 못 깸, 보스가 쓰러지거나 판이 끝남) · 닫힌 채 끝 | 깬 비율(합) ≥ 6/9, 새벽 판 깬 수 중앙 ≥ 6 |
| 붙잡혔던 사람 | `summary.captives.banked ÷ freed`(없으면 `captiveBanked.n` 합 ÷ `cageOpen.n` 합) | ≥ 60% |
| 막 시작 · 보스 | 막 시작 `summary.acts.at[2·3]`, 쓰러뜨림 `acts.bossKilledAt`, 나옴 `state.actBoss.spawnAt`, 성남 `actBoss.enraged`·`bossEnrage` | 중간 보스전 40~80초, 장수풍뎅이전 60~110초 |
| 새벽 판 길이 | 새벽 판의 `summary.time` | 중앙 9:30~11:00 |
| 시험 칸 · ★ · 버전 | `summary.trial`(없으면 `sealTrial`), `summary.forgeStars`, `summary.version` | 계약 확인 |

병합 뒤 Core-A에게 확인할 가정:
- 막 보스 `kind`가 kingBurr · queenSpider · beetle이고, 작은 포획자는 그 밖의 `bossKind`로 `shellClose`를 낸다.
- `state.infusion.until`은 `state.t`와 같은 판 시계다.
- 껍데기 사건의 `bossId`는 그 보스 객체마다 하나로 고정이다.

다르면 `scripts/qa-signature.mjs`의 `ACT_BOSS_KINDS`와 판정 줄만 고친다.

### 1.2 성장 단계에 대장간 ★(§6)

비용: ★1 60 · ★2 100 · ★3 160 · ★4 240 · ★5 340, 전설 ×1.5. 주 무기(`MAIN_WEAPON`)는 피오 빛탄(정체성, §7 등불 지팡이), 다올 불 장판(v0.21 처치 몫 1위), 도담 포탑이다.

| 단계 | v0.21 정의 | ★ | 설계 비용(v0.21 → v0.22) |
|---|---|---|---|
| 0 | 훈련 0, 처음 무기 2개 | 없음 | 0 → 0 |
| 초반 | 하트1·힘2·발1·손1 + 봉인 1 | ★0 | 305 → 305 |
| 중반 | 고르게 넓힌 훈련 + 특기 A1·B1 + 봉인 2 | 주 무기 ★2(160) | 1,010 → 1,170 |
| 끝 · 끝+깊은 밤 | 공통 훈련 전부 + 특기 전부 + 봉인 2 + 전설 | 열린 무기 모두 ★5(4 × 900 + 전설 1,350 = 4,950) | 4,140 → 9,090 |

- 병합 전에는 실제 `forgeWeapon`이 없어 대리가 `profile.meta.forge`에만 적는다. 판에는 듣지 않는다.
- 병합 뒤에는 실제 함수를 탄다. 계약 줄 "단계 ★ 사기 · 판 요약 forgeStars가 단계 ★와 같은 판"이 단계마다 다 맞아야 한다.

## 2. 기준선(병합 전 main = v0.21 마지막 수치 + 첫 판 보스 3.2)

| 단계(20시드, 사건 alt) | 피오 | 다올 | 도담 | 셋 합 | 목표 | v0.21 마지막(QA 3차, 40시드) |
|---|---|---|---|---|---|---|
| 튜토리얼(피오) | 새벽 25%(11–47) · 쓰러짐 중앙 8:00 | - | - | - | 성장 0과 같은 ≤ 15%(참고) | 18%(40시드, 첫 판 보스 3.2) |
| 성장 0 | 20%(8–42) | 10%(3–30) | 15%(5–36) | 15% | ≤ 15% | 25% · 10% · 10% |
| 초반 | 30%(15–52) | 50%(30–70) | 50%(30–70) | 43% | 35~60% | 43% · 48% · 48% |

- **이 기준선은 v0.21 마지막 수치와 같은 판이다.** 같은 시드 120판(성장 0·초반)이 QA 3차 원자료(`.work/ws/m3d-qa/artifacts/v021c/m3-a.json`)와 결과·시간·처치·맡김·레벨까지 모두 같았다.
  - 튜토리얼 20판은 PM이 고른 첫 판 보스 3.2 판(QA 3차 T1-f의 시드 1~20)과 같다. 40시드로 18%(시드 1~20은 5판, 21~40은 2판)다.
  - 결정성 PASS.
- 막과 보스(v0.21은 막이 시간으로 넘어간다: 3:40 · 7:20). v0.22에서는 막이 보스 죽음으로 넘어가므로 이 값과 비교한다.

  | 묶음 | 왕밤송이전 | 왕거미전 | 장수풍뎅이전 | 새벽 판 길이 중앙 |
  |---|---|---|---|---|
  | 튜토리얼 | 42초 | 39초 | 90초 | 10:31(5판) |
  | 성장 0(셋 합) | 41초 | 40초 | 70초 | 10:10(9판) |
  | 초반(셋 합) | 32초 | 49초 | 34초 | 9:35(26판) |

- 시그니처 칸(머금기, 껍데기, 우리, 시험 칸, ★, version)은 모두 "-"다. 병합 전이라 필드가 없다. 계약 점검 v0.22 줄도 모두 0 또는 없음이다.
- 봉인 도둑(성장 0 + 초반 합): 채 간 판 30%(36/120) · 끝내 잃은 판 2%. 줄→맡김 중앙은 9.5초다.
- 자동 표 전체: `docs/qa/afterlight-v022-baseline.md`. 원자료: `artifacts/v022/base-0early.json` · `base-first.json`(작업 공간).

## 3. 병합 1차 뒤 바로 돌릴 명령(순서대로)

작업 공간 루트에서 돌린다. `L=.work/tools/browser-lock.sh`(작업 공간에서는 `/home/ntrop/git/game-maker-test/.work/tools/browser-lock.sh`). 판 하나에 약 2.4초다(워커 2). 120판이면 약 5분이다.

```sh
# 0) 준비: 빌드, 메모리, 남은 프로세스
node scripts/build.mjs && node --check src/bundle.js
free -m; pgrep -af "node|chrom" | grep -v vscode-server

# 1) 계약과 결정성(짧게, 12판): 3절 v0.22 줄에서 "0"이나 "없음"이 있으면 그 팀에 먼저 알린다
$L node scripts/meta-sim.mjs --stages=0,mid --seeds=2 --workers=2 --determinism \
  --json=artifacts/v022/m1-contract.json --out=artifacts/v022/m1-contract.md --label="v0.22 병합 1차 계약"

# 2) 세로 조각(첫 2분 안 머금기 · 작은 포획자): 튜토리얼과 성장 0·초반
$L node scripts/meta-sim.mjs --stages=first --chars=pio --seeds=20 --workers=2 \
  --json=artifacts/v022/m1-first.json --out=artifacts/v022/m1-first.md --label="v0.22 1차 튜토리얼"
$L node scripts/meta-sim.mjs --stages=0,early --seeds=20 --workers=2 \
  --json=artifacts/v022/m1-0early.json --out=artifacts/v022/m1-0early.md --label="v0.22 1차 성장 0·초반"

# 3) 나머지 단계(★ 포함)
$L node scripts/meta-sim.mjs --stages=mid,end --seeds=20 --workers=2 \
  --json=artifacts/v022/m1-midend.json --out=artifacts/v022/m1-midend.md --label="v0.22 1차 중반·끝"
$L node scripts/meta-sim.mjs --stages=end-deep --seeds=20 --workers=2 \
  --json=artifacts/v022/m1-deep.json --out=artifacts/v022/m1-deep.md --label="v0.22 1차 깊은 밤"

# 3-1) 해방·벼림 규칙 A/B(중반, 세 캐릭터 × 변형 넷 × 20시드 = 240판, 두 프로세스로 약 20분)
$L bash -c 'for p in 0 1; do node scripts/meta-ab.mjs --out=artifacts/v022/m1-ab.jsonl --part=$p --parts=2 & done; wait'
node scripts/meta-ab.mjs --summary=artifacts/v022/m1-ab.jsonl > artifacts/v022/m1-ab.md

# 4) 경계 칸은 시드 21~40을 더한다(예: 성장 0)
$L node scripts/meta-sim.mjs --stages=0 --seeds=20 --first=21 --workers=2 \
  --json=artifacts/v022/m1-0-x.json --out=artifacts/v022/m1-0-x.md --label="v0.22 1차 성장 0 시드 21~40"

# 5) 판 이어 하기: 캐릭터마다 따로 잠금(10시드 × 규칙 다섯, 약 6분씩)
for c in pio daol dodam; do
  $L node scripts/meta-sim.mjs --mode=campaign --chars=$c --rules=cheap,power,seal,char,forge --forge=moru \
    --seeds=10 --max-runs=8 --workers=2 --json=artifacts/v022/m1-c-$c.json --out=artifacts/v022/m1-c-$c.md --label="v0.22 1차 판 이어 하기 $c"
done

# 6) 대조: 성장 체계 없는 판(모든 무기 열림, 훈련 없음)의 같은 표
$L node scripts/balance.mjs 20 --groups=pio,daol,dodam,first --workers=2 \
  --json=artifacts/v022/m1-balance.json --out=artifacts/v022/m1-balance.md

# 7) 합쳐 보고서
node scripts/meta-sim.mjs --from-json=artifacts/v022/m1-0early.json,artifacts/v022/m1-midend.json,artifacts/v022/m1-deep.json,artifacts/v022/m1-first.json,artifacts/v022/m1-c-pio.json,artifacts/v022/m1-c-daol.json,artifacts/v022/m1-c-dodam.json \
  --out=docs/qa/afterlight-v022-balance.md --label="v0.22 병합 1차"

# 8) 성능(남은 메모리 1GB 이상일 때만, 아니면 건너뛰고 적는다)
node scripts/build.mjs
$L timeout 1200 node scripts/node20.mjs scripts/perf.mjs --night orchard --throttle 1,4 --json artifacts/v022/m1-perf.json > artifacts/v022/m1-perf.txt 2>&1

# 9) 테스트
$L node --test --test-concurrency=2 test/core/ test/audio/ > artifacts/v022/m1-tests.txt 2>&1

# 10) 끝: 남은 프로세스 0
pgrep -af "node|chrom" | grep -v vscode-server
```

같은 시드 i×101과 장날·손주들 번갈아(사건 alt)는 v0.21과 같다. 그래서 기준선(2절)과 판마다 바로 비교된다.

## 4. 판정 기준(§13 · v0.21 §3.6)

| 항목 | 목표(좋은 봇) | 어디서 보나 |
|---|---|---|
| 성장 0 새벽 | ≤ 15% | 보고서 1-1 |
| 초반 새벽 | 35~60% | 1-1 |
| 중반 새벽(주 무기 ★2) | 75~90% | 1-1 |
| 끝 새벽(모두 ★5) | ≥ 95% | 1-1 |
| 끝 + 깊은 밤 | 60~80% | 1-1 |
| 판 이어 하기 | 첫 새벽 2~4판째, 중앙 3 | 2절 |
| 새벽 판 길이 | 9:30~11:00 | 1-6 막과 보스 |
| 중간 보스전 · 장수풍뎅이전 | 40~80초 · 60~110초 | 1-6 막과 보스 |
| 첫 머금기 | 0:45 안인 판 ≥ 90% | 1-6 시그니처 |
| 머금은 시간 비율 | 30~50% | 1-6 시그니처 |
| 머금은 동안 처치 | ≥ 40% | 1-6 시그니처 |
| 작은 포획자 껍데기 | 2:10 안에 깬 판 ≥ 70% | 1-6 시그니처 |
| 막 보스 껍데기 | 9개 중 6개 이상 맡기기로 깸(금 감으로 끝난 것은 따로) | 1-6 시그니처 |
| 붙잡혔던 사람 | ≥ 60% 맡김 | 1-6 시그니처 |
| 성능(3막 적 최대, CPU 1×) | 렌더 ≤ 8ms(지금 7.6ms), 시뮬 ≤ 2ms | perf.mjs |

v0.21에서 이어 보는 것:
- 등대 꺼짐 패배 ≤ 10%, 봉인 도둑(채 간 판 20~40% · 잃음 ≤ 10%), 엽전(새벽 판 350~450), 막 숨 고르기 중 새 적 0, 대장장이 모루가 이제 왕밤송이 마지막 우리에서 나오는지(1-4 이름 있는 주민).
- 해방 규칙(같은 훈련에서 풂 ≥ 안 풂)에 더해 **벼림 규칙**을 제안한다: 같은 훈련에서 ★를 올린 판 ≥ 안 올린 판. 병합 뒤 `scripts/meta-ab.mjs`로 잰다(3절 3-1).

## 5. 병합 뒤 볼 위험

- **막이 보스 죽음으로만 넘어간다.** 보스를 못 잡는 판은 길어진다. 판 시간 한도(meta-sim 1,500초)를 넘으면 "시간 초과"로 센다(보고서 1-3 마지막 칸). 성난 보스 판 비율도 본다.
- **봇이 보스를 등대로 끌고 오는가.** 껍데기 깬 비율이 낮으면 먼저 봇(Core-A 몫)인지 설계(반경·보스 속도)인지 가른다. 봇 한계는 따로 적는다(v0.21 다올 둥지처럼).
- **기본 피해 ×0.92와 머금기 ×1.35**: 머금은 시간 비율이 30%보다 낮으면 평균 화력이 v0.21보다 떨어져 성장 0·초반이 같이 내려간다. 기준선(2절)과 같은 시드로 비교한다.
- **성능**: 금빛 탄 색 바꿈. 렌더 여유가 0.4ms뿐이다.
- **결정성**: 새 상태(우리·껍데기·머금기)가 `state.rng`만 쓰는지는 `--determinism`과 같은 시드 두 번으로 본다.

## 6. PM에게 확인할 것

1. 주 무기: 중반 ★2를 피오 빛탄 · 다올 불 장판 · 도담 포탑에 준다. 다올은 처음 무기 순서로는 빛실이 먼저다. 처치 몫으로 불 장판을 골랐다.
2. 끝 ★5는 "열린 무기 모두(처음 무기 2 + 봉인 2 + 전설)"로 잡았다. 그러면 끝 단계 비용이 4,140에서 9,090이 된다. 판 이어 하기에서 이만큼 모으는 데 몇 판이 드는지도 병합 뒤 본다.
3. "막 보스 껍데기 9개 중 6개": 새벽 판에서 깬 수 중앙 ≥ 6과 전체 합 비율 ≥ 67% 둘 다로 본다. 쓰러진 판은 껍데기가 9개보다 적다.
