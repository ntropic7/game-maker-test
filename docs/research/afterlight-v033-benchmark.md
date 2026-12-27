# v0.33 벤치마크: 스테이지 구조 · 보스 · 상점 값

2026-12-27 조사. 오너 질문 네 가지에 답하려고 모았다.

1. 스테이지마다 단계를 따로 두나, 스테이지를 끝까지 깬 뒤 다음 단계로 가나
2. 스테이지는 몇 개가 알맞나
3. 다른 게임은 몇 판에 영구 아이템 하나를 사나
4. 유저가 오래 남는 게임은 무엇이 다른가

숫자의 출처는 셋이다. **스팀 공개 달성률**(전체 플레이어 가운데 그 지점까지 간 비율, 스팀 공개 API로 2026-12-27에 받음), 공개 위키, 업계 글. 추정은 추정이라고 적었다.

## 1. 한 칸 나아갈 때 몇 %가 남나

달성률을 차례로 놓고 앞 칸 대비 몇 %가 남는지 계산했다. **같은 방식으로 이어지는 칸끼리** 묶었다.

| 나아가는 방식 | 게임 | 남은 비율(전체 플레이어 가운데 %) | 칸마다 평균 |
|---|---|---|---|
| **새 장소** | Soulstone Survivors 장소 5곳 | 89 → 84 → 80 → 76 → 74 | **95%** |
| | Ball x Pit 8곳 | 90 → 76 → 65 → 56 → 49 → 45 → 41 → 36 | **88%** |
| | Vampire Survivors 1~3탄 | 88 → 78 → 62 | **84%** |
| | Halls of Torment 6곳 | 81 → 65 → 58 → 51 → 45 → 32 | **83%** |
| | HoloCure 5곳 | 81 → 62 → 49 → 35 → 17 | 68% |
| **장소와 단계를 번갈아** | Soulstone Survivors 단계 1~6 | 74 → 59 → 56 → 53 → 53 → 49 → 46 → 43 → 43 → 37 → 34 | **93%** |
| **단계마다 새로운 것이 하나씩** | Brotato 위험도 0~5 | 73 → 61 → 55 → 49 → 42 → 37 | **87%** |
| | 20 Minutes Till Dawn 어둠 1~15 | 73 → 58 → … → 12 | 단계마다 89% |
| **같은 장소, 보스가 바뀐 어려움** | HoloCure 어려운 1~4 | 62 → 34 → 23 → 18 → 8 | 59% |
| **같은 장소, 수치만 어려움** | Halls of Torment 고통 1~3 | 81 → 20 → 11 → 4 | **37%** |
| **같은 장소를 되풀이** | Ball x Pit 첫 장소 1 · 10 · 30번 | 90 → 35 → 8 | **29%** |

읽는 법과 한계: 달성률은 "그만둔 까닭"을 말해 주지 않는다. 칸마다 걸리는 시간이 다르고, 전부 스팀(PC)이다. 그래도 방향은 여덟 게임에서 같다. **새 장소로 넘어갈 때 덜 떠나고, 같은 장소를 되풀이시킬 때 가장 많이 떠난다.** 장소와 단계를 함께 바꾸는 방식이 가장 멀리까지 데려간다(단계 6에서도 처음 깬 사람의 절반이 남아 있다).

## 2. 다른 게임의 스테이지 구조

| 게임 | 스테이지 | 여는 법 | 어려운 단계 |
|---|---|---|---|
| Vampire Survivors | 기본 5 + 보너스 | 앞 스테이지에서 정한 레벨에 닿으면 | 스테이지마다 하이퍼, 뒤집힌 버전 |
| HoloCure | 5 + 시간 1 | n탄을 깨면 n+1탄 | 어려운 n탄은 **보스와 밤낮이 다르다**, 어려운 n을 깨면 어려운 n+1 |
| Halls of Torment | 6 | 앞 스테이지 보스 | 고통 단계 |
| Ball x Pit | 8 | 앞 스테이지를 서로 다른 캐릭터 2~5명으로 | 더 빠른 속도 |
| Soulstone Survivors | 5 | 앞 단계에서 1곳만 깨도 다음 단계 | 단계마다 적에게 새 성질 |
| Deep Rock Galactic: Survivor | 5(+2) | 앞 장소의 위험도 | 장소마다 위험도 1~5 |
| Megabonk | 2~3 | 앞 스테이지 | 장소마다 3단계 |
| Survivor.io(모바일) | 170~180장 넘게 이어지는 길 | 앞 장을 깨면 | 도전 · 시련으로 전용 보상 |

- 장르의 보통 크기는 **5~6곳**이다. 8곳은 한 판이 짧거나(약 15분) 여러 해 덧붙인 게임이다.
- 모바일(Survivor.io)은 짧은 장을 끝없이 잇는다. 대신 분석 글들은 "처음 한두 주가 지나면 매력을 잃는다", "몇 달을 같은 장에 갇혀 있는 일이 흔하다"고 적는다. 남은 사람을 붙든 것은 **목표가 여러 갈래**라는 점이었다(장 · 장비 · 도전 · 이벤트).

## 3. 상점 값

| 게임 | 영구 강화 한 칸 | 다 사면 | 첫 구매 |
|---|---|---|---|
| Vampire Survivors | 힘 200 → 440 → 720 → 1,040 → 1,400, 하나 살 때마다 나머지가 10%씩 비싸진다 | 약 203,000(0.2.13 버전) | 첫 판 뒤 |
| HoloCure | 첫 칸 150~300, 마지막 칸 36,000~60,000 | 1,716,775 | 첫 판 뒤 |
| Halls of Torment | 첫 축복 약 1,000 | 자료 없음 | 1~3판 |
| Subway Surfers(판마다 쓰는 아이템) | 시작 가속 2,000 · 점수 3,000 | — | — |
| Jetpack Joyride(판마다 쓰는 아이템) | 시작 가속 약 600~1,000 | — | — |

판당 수입을 믿을 만하게 적은 자료는 못 찾았다. 값과 후기를 놓고 추정하면 **첫 판 뒤에 하나, 처음 몇 판은 판마다 1~3개, 기본 강화를 다 사는 데 30~60판(한 판 20~30분, 15~25시간)**이다.

우리 v0.32: 한 판이 9~10분이고 1단계 약 430, 5단계 약 1,100주화를 준다. 공통 + 캐릭터 하나를 다 키우는 데 42,300주화 = 50~60판(9~10시간). 처음 4~5판은 판마다 하나, 뒤로는 2~3판에 하나다.

- 영구 강화는 **판 수로는 다른 게임과 같고, 시간으로는 짧은 편**이다. v0.32 값만 보면 더 올릴 까닭도 내릴 까닭도 크지 않다. v0.33에서 길을 넣고 다시 셈하니 벌이가 늘어 31판이면 다 샀다. 그래서 20% 올렸다(38~43판, 설계 문서 §6).
- 시작 아이템은 **비싸다.** 1단계 수입 430에 하나가 100~250이면 판 수입의 1/4~1/2이고 셋을 사면 번 것보다 많이 든다. 처음 온 사람은 영구 강화를 못 사게 된다. 판 수입의 1/5~1/3이 알맞다. 값은 봇으로 재서 정한다(§설계 문서).

## 4. 보스

HoloCure의 어려운 스테이지는 보스가 다르고 같은 장소라도 58%가 이어 간다. 수치만 올린 Halls of Torment 고통은 37%다. **같은 장소를 다시 쓰려면 보스가 다르게 싸워야 한다**는 오너의 말과 같은 방향이다.

## 5. 우리 게임의 결론

1. **길 하나로 잇는다.** 1단계로 스테이지를 끝까지 깨면 2단계 길이 열린다: `과수원 1 → 갯마을 1 → … → 과수원 2 → 갯마을 2 → …`. 한 칸 나아갈 때마다 장소와 단계 규칙이 함께 바뀐다. 다음에 갈 곳은 늘 하나다.
2. **스테이지는 5개를 목표로 한다.** 5곳 × 5단계 = 25밤, 한 판 10분이면 한 캐릭터로 처음부터 끝까지 4~7시간(실패 포함), 세 캐릭터로 12시간 이상이다. 한 번에 다 만들지 않는다. 2탄이 정말 다르게 느껴지는지 오너가 확인한 뒤 3탄을 만든다.
3. **단계는 수치만 올리지 않는다.** 단계마다 규칙 · 패널티 · 새 몹(v0.32)에 더해 **보스마다 그 단계의 패턴**이 있다.
4. **영구 강화 값은 벌이에 맞추고(20% 올림), 시작 아이템 값을 내린다.** 갯마을은 진주와 첫 클리어 보너스로 과수원보다 조금 더 준다.

## 출처

- 스팀 공개 달성률 API(ISteamUserStats/GetGlobalAchievementPercentagesForApp): 1794680 · 2218750 · 1942280 · 1966900 · 2066020 · 2062430 · 2420510 · 3405340. 사람이 읽는 화면 예: <https://steamcommunity.com/stats/1794680/achievements>
- HoloCure 위키: <https://holocure.wiki.gg/wiki/Stage> · <https://holocure.wiki.gg/wiki/Upgrade> · <https://holocure.wiki.gg/wiki/HoloCoin>
- Vampire Survivors: <https://www.destructoid.com/all-stages-and-how-to-unlock-them-in-vampire-survivors/> · <https://vampire-survivors.fandom.com/wiki/PowerUp?oldid=5168> · <https://mcbrideloorge.blogspot.com/2022/07/vampire-survivors-power-up-order.html>
- Brotato 위험도: <https://brotato.wiki.spellsandguns.com/Dangers> · 20 Minutes Till Dawn 어둠: <https://20minutestilldawn.wiki.gg/wiki/Darkness>
- Ball x Pit: <https://xboxplay.games/ball-x-pit/how-to-unlock-all-levels-in-ball-x-pit-68284> · <https://gameluster.com/breaking-the-brick-ceiling/>
- Deep Rock Galactic: Survivor: <https://bloxodes.com/wiki/deep-rock-galactic-survivor/biomes> · Megabonk: <https://gamerblurb.com/articles/megabonk-progression-guide-how-to-unlock-tiers-win-runs>
- Halls of Torment: <https://store.steampowered.com/app/2218750/Halls_of_Torment/> · <https://gamertweak.com/farm-gold-halls-of-torment>
- Survivor.io · Habby: <https://naavik.co/deep-dives/survivorio-archeros-footsteps/> · <https://mobilegamer.biz/the-design-secrets-powering-habbys-hit-machine/> · <https://mobilegamer.biz/two-months-in-survivor-io-passes-75m-from-37m-downloads/> · <https://www.pocketgamer.biz/how-innovation-and-iteration-has-transformed-survivorio/> · <https://www.deconstructoroffun.com/blog/2025/7/31/habbys-hybridcasual-empire-the-template-that-built-a-powerhouse>
- 판마다 쓰는 아이템: <https://www.appgamer.com/subway-surfers/strategy-guide/boosters-spending-your-coins>
