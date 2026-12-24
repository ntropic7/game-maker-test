# Moment Menders 자산 출처 기록

> 2026-12-25: 게임이 쓰지 않는 그림(`assets/art` · `assets/decor` · `assets/icons`), 굵기 700 글꼴, `archive/`를 폴더에서 지웠다. 아래 기록은 git 기록(`ad9e8b0`까지)에 남은 파일의 출처다.

- `assets/art/*.svg`, `assets/icons/gesture-*.svg`, `assets/decor/{fountain-sparkle,alley-wind,birthday-confetti}.svg`: 2026-08-20, 저장소 안에서 원본 SVG 도형으로 작성. 외부 자산, 다운로드 음원, 상표·캐릭터 참조 없음.
- `src/audio.js`: Web Audio 표준 오실레이터와 게인 노드만 사용한 합성음. 외부 오디오 파일 없음.
- `assets/art/{frozen-fountain-square,windless-bakery-alley,birthday-second-plaza}.png`: 2026-08-20 OpenAI 내장 ImageGen으로 이 프로젝트에서 새로 생성. 입력·참조 이미지는 없으며, 특정 작가·게임·프랜차이즈 스타일을 요청하지 않았다. 각 프롬프트는 세로 2:3 스토리북 구아슈·종이 오리기형 2.5D, 모바일 큰 형태, UI·텍스트·로고·워터마크 금지, 수리·청소·골동품·숨은그림·저작권 캐릭터 회피를 공통 조건으로 사용했다. 생성 실행 ID는 `exec-28d3c7f0-8320-4ef3-9e0d-0293eeac9085`, `exec-896689f0-aeb5-4e08-b9dc-2514d85dd2de`, `exec-e826d784-6821-4acb-98d0-1daa4617bb92`이다.
- `assets/art/lantern-market-v3.png`: 2026-08-20 OpenAI 내장 ImageGen으로 생성한 v3 등불 시장 전용 배경. 입력 이미지는 없고, 세로 2:3 모바일 장면·중앙 조작 여백·안개·시장 가판·등불·과일 상자·텍스트와 워터마크 금지를 조건으로 사용했다. 생성 실행 ID는 `exec-d36f5f92-7937-4bd8-a410-dfbfe089c050`이다.
- `assets/fonts/*`: SIL Open Font License의 Noto Sans KR 400/700/800. 보존된 Project Lightup 사본에서 가져왔으며 `assets/fonts/OFL.txt`를 함께 둔다.
- `assets/art/afterlight/ember-orchard-stage.png`: 2026-08-31 OpenAI 내장 ImageGen으로 새로 생성한 Afterlight Caravan 불씨 과수원 배경. 입력·참조 이미지는 없으며 특정 작품 스타일을 요청하지 않았다. 세로 탑다운, 중앙 전투 여백, 어두운 청록 토양, 검은 과수와 호박색 불씨, 캐릭터·UI·텍스트·로고·워터마크 금지를 조건으로 사용했다. 생성 실행 ID는 `exec-b777850c-6ef9-4dae-b7a8-4b65e19f4361`이다.
- `assets/art/afterlight/pio-rescuer-portrait.png`: 2026-08-31 OpenAI 내장 ImageGen으로 새로 생성한 피오 대표 초상. 입력·참조 이미지는 없으며 특정 작품 스타일을 요청하지 않았다. 사각 등불창, 청록 구조 망토, 따뜻한 등불, 기존 게임 캐릭터·텍스트·로고·워터마크 금지를 조건으로 사용했다. 생성 실행 ID는 `exec-9267d140-c048-4747-ac33-6706ab6a7210`이다. 요청한 투명 배경 대신 어두운 그라데이션이 생성되어 투명 컷아웃이 아닌 패널용 초상으로만 사용한다.
- `assets/art/afterlight/ember-orchard-stage-v2.png`: 2026-09-01 OpenAI 내장 ImageGen으로 기존 `ember-orchard-stage.png`를 참조해 편집·재생성한 v0.5 대표 배경. 검은 과수원, 상단 철제 대문과 벌레 둥지, 좌측 폐온실과 수리소, 우측 관개 수로와 불길, 중앙의 넓은 호송·전투 공간을 요청했다. 기존 게임·프랜차이즈·캐릭터·텍스트·UI·로고·워터마크는 금지했고, 청록과 호박색의 원본 팔레트만 이어받았다. 생성 실행 ID는 `exec-d326c94b-dd83-415e-8dfa-84e7fb6ae176`이다.
- `assets/art/afterlight/character-atlas-v1.png`: 2026-09-03 OpenAI 내장 ImageGen으로 새로 생성한 4×2 캐릭터 시트. 프로젝트의 피오 초상과 불씨 과수원 배경만 스타일·팔레트 참조로 사용했다. 위 행은 피오·의무병·정비공·정찰병, 아래 행은 추격 벌레·원거리 벌레·돌진 벌레·잿불 장수풍뎅이이며, 탑다운 모바일 가독성, 서로 다른 실루엣, 텍스트·UI·로고·워터마크·기존 게임 및 프랜차이즈 표현 금지를 조건으로 사용했다. 생성 실행 ID는 `exec-9e07c60f-3aef-4e63-9239-286e4c594244`이다. 생성 결과의 체크무늬가 실제 투명이 아닌 RGB 이미지로 포함되어 v0.6에서는 밝은 무채색 배경만 런타임에서 제거하며, 출시용 시트는 수작업 알파 정리와 프레임 분리가 필요하다.

세 생성 배경은 프로토타입용이다. 출시 전에는 역이미지·상표·트레이드드레스와 생성 서비스의 당시 상업 이용 조건을 다시 검토하고, 필요한 경우 인간 아티스트가 구도·건물·소품을 재설계한다. 새 자산은 사용처, 제작자, 입력/참조, 라이선스, 모바일 가독성 확인을 이 파일에 추가한다. 출처가 불명확하거나 특정 게임의 보호되는 표현을 닮은 자산은 사용하지 않는다.
