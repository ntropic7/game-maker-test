// 소리: 음악(1탄 과수원 적응형 층 4개·중간 보스·보스·정비·옛 구조곡), 징글(새벽·금빛 종·레벨업·진화·상자·나팔·경보·중간 보스 등장),
// 장날 북 루프를 디코딩해 재생하고, 효과음은 WebAudio로 합성한다(외부 샘플 없음).
// 음원은 모두 scripts/render-music.mjs가 코드로 합성한 원본이다.
// 모바일 자동재생 정책 때문에 첫 터치(unlock)에서 컨텍스트를 만든다. file://처럼 fetch가 막히면 <audio> 요소로 대신 재생한다.
//
// 신호 흐름
//   음악: 곡별 gain ─┬→ musicBus(음량·끄기) → focusFilter(카드 저역통과) → focusGain → duckGain(큰 순간 낮춤) → 최종 합
//   장날 북 루프 ────┘
//   갯마을 물소리(합성 루프) → ambBus(효과음 음량·끄기를 따름) → focusFilter
//   v0.34 뱃전에 갈라지는 물(같은 루프를 높고 빠르게) → 저역통과 → ambBus. 배의 빠르기를 따라 커지고 트인다(sail)
//   새벽 징글: stingBus(음악 음량을 따름) → 최종 합
//   효과음·금빛 종: 소리마다 gain → [StereoPanner] → sfxBus(음량·끄기) → 최종 합
//   v0.19 1탄 과수원: 구조곡 자리에 층 4개(stage)가 각자 gain(+리듬·긴장 층은 저역통과)을 거쳐 곡 gain으로 모인다(아래 AUDIO_STAGE).
//   v0.21 막 층(act2 한밤·act3 새벽 직전)도 같은 곡 gain으로 모인다(아래 AUDIO_ACTS). 마을 화면은 마을 테마(village) 한 곡이다.
import { voyageSounds } from './voyageCues.js';

const TRACK_URLS = {
  rescue: 'assets/audio/afterlight-rescue-theme.flac',
  rest: 'assets/audio/afterlight-rest-theme.flac',
  battle: 'assets/audio/afterlight-battle-theme.flac',
  shoreBoss: 'assets/audio/afterlight-shore-crew.flac', // v0.34 갯마을 막 보스(왕집게 · 왕문어) 「뱃사람 장단」: 점4분 60BPM
  shoreLast: 'assets/audio/afterlight-shore-imugi.flac', // v0.34 이무기 「여의주」: 40BPM 느린 걸음에서 몰아친다
  midboss: 'assets/audio/afterlight-midboss-theme.flac', // v0.19 중간 보스(왕밤송이) 곡: 144BPM 48박(20초) 루프
  village: 'assets/audio/afterlight-village-theme.flac', // v0.21 마을 테마: 12/8 점4분 60BPM 48박(48초) 루프, 마을 화면에서만
};
// 이 셋을 못 받으면(file:// 등) 모든 음악을 <audio> 요소로 대신 재생한다. 중간 보스 곡·과수원 층 하나를 못 받으면 그 곡만 빠진다.
const AUDIO_CORE_TRACKS = Object.freeze(['rescue', 'rest', 'battle']);
// v0.19 1탄 과수원 층(AUDIO_STAGE.stems 순서와 같다). 버퍼 이름은 'stage' + 층 이름.
const STAGE_URLS = {
  stageBase: 'assets/audio/afterlight-orchard-base.flac',
  stageRhythm: 'assets/audio/afterlight-orchard-rhythm.flac',
  stageMelody: 'assets/audio/afterlight-orchard-melody.flac',
  stageTension: 'assets/audio/afterlight-orchard-tension.flac',
};
// v0.21 과수원 막 층(AUDIO_ACTS.layers 순서): 과수원 층과 같은 길이·박자·조. 버퍼 이름은 'stage' + 막 층 이름(Act2·Act3).
const AUDIO_ACT_URLS = {
  stageAct2: 'assets/audio/afterlight-orchard-act2.flac',
  stageAct3: 'assets/audio/afterlight-orchard-act3.flac',
};
// 2탄 갯마을 층(AUDIO_SHORE.stems 순서). 버퍼 이름은 'shore' + 층 이름.
const SHORE_URLS = {
  shoreBase: 'assets/audio/afterlight-shore-base.flac',
  shoreRhythm: 'assets/audio/afterlight-shore-rhythm.flac',
  shoreMelody: 'assets/audio/afterlight-shore-melody.flac',
  shoreTension: 'assets/audio/afterlight-shore-tension.flac',
};
// 새벽 징글은 음악(음악 끄면 안 들림), 금빛 종과 v0.19 징글은 게임 반응이라 효과음 버스로 보낸다(음악을 꺼도 들림).
const STING_URLS = {
  dawn: 'assets/audio/afterlight-dawn-sting.flac',
  gold: 'assets/audio/afterlight-gold-sting.flac',
  levelup: 'assets/audio/afterlight-levelup-sting.flac', // 레벨업 1.4초
  evolve: 'assets/audio/afterlight-evolve-sting.flac', // 무기 진화 팡파르 3.4초
  chest: 'assets/audio/afterlight-chest-sting.flac', // 등불 상자 당첨 1.5초(룰렛 뒤)
  chestGold: 'assets/audio/afterlight-chestgold-sting.flac', // 금빛 상자 당첨 2.4초
  horn: 'assets/audio/afterlight-horn-sting.flac', // 물결·중간 보스 경고 나팔 2.6초
  alarm: 'assets/audio/afterlight-alarm-sting.flac', // 등대 위험 경보 2초
  midbossSting: 'assets/audio/afterlight-midboss-sting.flac', // 중간 보스 등장 3초
  mission: 'assets/audio/afterlight-mission-sting.flac', // v0.20 구조 목표 달성 1.8초(풍물 잔치)
  achievement: 'assets/audio/afterlight-achievement-sting.flac', // v0.20 도전 과제 달성 1.4초
  rankS: 'assets/audio/afterlight-rank-s.flac', // v0.20 결과 화면 랭크 도장(등급별)
  rankA: 'assets/audio/afterlight-rank-a.flac',
  rankB: 'assets/audio/afterlight-rank-b.flac',
  rankC: 'assets/audio/afterlight-rank-c.flac',
  rankD: 'assets/audio/afterlight-rank-d.flac',
  act2: 'assets/audio/afterlight-act2-sting.flac', // v0.21 2막 「한밤」 전환 징 3.2초(징·북·해금 하행·달빛 종)
  act3: 'assets/audio/afterlight-act3-sting.flac', // v0.21 3막 「새벽 직전」 전환 징 3초(징·북·장구 몰이·날라리 부름)
  seal: 'assets/audio/afterlight-seal-sting.flac', // v0.21 봉인 상자 맡김 2.4초(징·북·가야금 쓸어 올림·날라리 '따안!')
  shell: 'assets/audio/afterlight-shell-sting.flac', // v0.22 어둠 껍데기 깨짐 2.8초(붐·유리 흩어짐·등대 종·종 폭포·C장조 합창 — 판의 절정)
};
// 반딧불 장날 동안 과수원 층 위에 까는 북 루프(120BPM 16박 = 8초, 모노).
const AUDIO_LAYER_URLS = { festival: 'assets/audio/afterlight-market-drums.flac' };
// 곡별 빠르기. 루프가 정확히 정수 박이라 곡 시작 시각만 알면 박자 격자를 계산할 수 있다(장날 북·사건 예고 북 정렬).
// 갯마을 층은 12/8이라 점4분음표를 한 박으로 센다(80BPM = 0.75초).
const AUDIO_TRACK_BPM = { rescue: 112, rest: 84, battle: 132, stage: 120, midboss: 144, shoreStage: 80, village: 60, shoreBoss: 60, shoreLast: 40 };
// 장날 북은 이 빠르기의 곡(과수원 층) 위에서만 깐다. 깔리는 동안 리듬 층은 이만큼으로 물린다(북 두 벌이 엉키지 않게).
const AUDIO_FESTIVAL_BPM = 120;
const AUDIO_FESTIVAL_DUCK = 0.55;
// 받기 순서: 묶음 안은 함께, 묶음 사이는 차례로(제목 곡이 먼저 오게). 필요한 음원은 디코딩할 때 순서를 건너뛰어 바로 받는다.
// 갯마을 층은 그 뒤에, 결과 화면 징글(랭크·도전 과제)과 대체용 옛 구조곡은 맨 끝에 받는다.
const AUDIO_FETCH_ORDER = Object.freeze([
  ['rest'],
  // v0.22: 껍데기 깨짐 징글은 첫 판 1:30(작은 포획자)부터 울리므로 과수원 층과 함께 받는다.
  ['stageBase', 'stageRhythm', 'stageMelody', 'stageTension', 'levelup', 'chest', 'horn', 'alarm', 'mission', 'shell'],
  ['midboss', 'midbossSting', 'battle', 'evolve', 'chestGold', 'gold', 'festival', 'dawn'],
  // v0.21: 막 전환 징·봉인 징글·막 층(판 3분 40초부터)·마을 테마(첫 판 뒤 마을)는 그 뒤에 받는다. 막 층과 마을 테마는 쓸 때 디코딩한다.
  ['act2', 'act3', 'seal', 'stageAct2', 'stageAct3', 'village'],
  ['shoreBase', 'shoreRhythm', 'shoreMelody', 'shoreTension'],
  ['shoreBoss', 'shoreLast'], // v0.34 갯마을 보스 곡
  ['rankS', 'rankA', 'rankB', 'rankC', 'rankD', 'achievement', 'rescue'],
]);
// v0.20 결과 화면 랭크 도장: 등급별 징글·음량(음원끼리 크기를 S > A > B > C > D로 맞춘 값)·음악 낮춤(깊이, 초).
export const AUDIO_RANK = Object.freeze({
  S: Object.freeze({ sting: 'rankS', gain: 0.95, duck: 0.7, duckFor: 3.0 }),
  A: Object.freeze({ sting: 'rankA', gain: 1.0, duck: 0.55, duckFor: 2.2 }),
  B: Object.freeze({ sting: 'rankB', gain: 0.72, duck: 0.45, duckFor: 1.8 }),
  C: Object.freeze({ sting: 'rankC', gain: 0.68, duck: 0.4, duckFor: 1.6 }),
  D: Object.freeze({ sting: 'rankD', gain: 0.62, duck: 0.35, duckFor: 2.0 }),
});
// v0.19 등불 상자 룰렛(소리 기준): 틱이 점점 느려지다 이 초에 멈추고 당첨 징글이 울린다. UI 룰렛도 이 길이에 맞춘다.
export const AUDIO_CHEST = Object.freeze({ spin: 1.2, spinGold: 1.6 });
// 동시에 울리는 합성 음성 상한(우선순위별). 0: 잦은 소리(발사·피격·처치), 1: 보통, 2: 중요(피격·예고·보스), 3: 최고 순간(귀환 폭발·금빛 종·보스 격파·새벽).
// 잦은 소리는 일찍 막히고, 예산이 차면 높은 우선순위가 낮은 우선순위 음성을 빼앗아 폭발 같은 큰 순간이 늘 자리를 얻는다.
const AUDIO_VOICE_BUDGET = [14, 30, 40, 44];
const AUDIO_PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];
// v0.14 올가미 종: 연속(chain 1~8)마다 5음 음계를 한 칸씩 오른다(C5 기준 반음: C D E G A C' D' E').
const LOOP_CHIME_STEPS = Object.freeze([0, 2, 4, 7, 9, 12, 14, 16]);
export const loopChimeSemi = chain => LOOP_CHIME_STEPS[Math.max(1, Math.min(LOOP_CHIME_STEPS.length, Math.round(Number(chain) || 1))) - 1];
// v0.14 스침 틱: 열기 0~100이 반음 5~23(G5 근처 → 약 1.5옥타브 위)로 매끄럽게 오른다.
export const GRAZE_TICK_BASE = 5;
export const GRAZE_TICK_SPAN = 18;
export const grazeTickSemi = heat => GRAZE_TICK_BASE + GRAZE_TICK_SPAN * Math.max(0, Math.min(100, Number(heat) || 0)) / 100;
// v0.19 1탄 과수원 적응형 배경음. 같은 길이(120BPM 64박 = 32초)·같은 샘플레이트의 층(stem) 4개를 같은 순간에 함께 시작하고,
// 판 긴장도(0~4)에 따라 층마다 음량과 저역통과(cut, Hz. 없으면 열림)를 1~2초에 걸쳐 바꾼다. 층의 크기 비율은 render-music.mjs가 이 표로 맞춘다.
//   base: 패드·바닥 사인·등불 오르골·귀뚜라미 / rhythm: 킥·스네어·장구·하이햇·셰이커 + 8분 베이스
//   melody: 가야금(앞 8마디)·대금(뒤 8마디) / tension: 현 16분 오스티나토·북·꽹과리·징·차오름
// 단계: 0 고요(판 처음) · 1 싸움 · 2 물결(예고·진행) · 3 우두머리·등대 위험 · 4 중간 보스(전용 곡을 못 읽었을 때만 층으로 낸다).
// 0단계 리듬은 380Hz로 거른 낮은 고동(킥·베이스)만 남고, 2단계 긴장 층은 2kHz로 덮여 들어왔다가 3단계에서 열린다.
// 1단계 합은 옛 구조곡과 같은 크기(-16.1 LUFS)이고 3단계는 약 1dB 크다(크기보다 밀도로 긴장을 올린다).
export const AUDIO_STAGE = Object.freeze({
  bpm: 120,
  beats: 64,
  stems: Object.freeze(['base', 'rhythm', 'melody', 'tension']),
  levels: Object.freeze([
    Object.freeze({ base: 1, rhythm: 0.55, melody: 0.8, tension: 0, rhythmCut: 380 }),
    Object.freeze({ base: 1, rhythm: 1, melody: 1, tension: 0 }),
    Object.freeze({ base: 0.95, rhythm: 1, melody: 0.9, tension: 0.8, tensionCut: 2000 }),
    Object.freeze({ base: 0.9, rhythm: 1, melody: 0.82, tension: 1 }),
    Object.freeze({ base: 0.85, rhythm: 1.05, melody: 0.72, tension: 1.05 }),
  ]),
  rise: 1.2, // 올라갈 때 교차(초)
  fall: 2.2, // 내려갈 때 교차(초)
  hold: 4, // 낮은 단계로 내려가기 전에 기다리는 시간(초): 물결이 끝나자마자 뚝 떨어지지 않게
});
// 2탄 갯마을 적응형 배경음. 12/8(굿거리 느낌) 점4분음표 80BPM, 10마디 = 40박 = 정확히 30초, D단조(도리아 빛).
// 과수원과 같은 층 이름·단계·교차 규칙을 쓴다.
//   base: 물 위 낮은 지속음(D·A)·패드·물방울 / rhythm: 부드러운 장구 굿거리·북·물방울 타악 + 거문고 같은 낮은 뜯기
//   melody: 대금(1~4마디)·해금(5~8마디)·쉼(9~10마디) / tension: 해금 8분 오스티나토·아쟁 낮은 활·심장 북·징·차오름
export const AUDIO_SHORE = Object.freeze({
  bpm: 80,
  beats: 40,
  stems: Object.freeze(['base', 'rhythm', 'melody', 'tension']),
  levels: Object.freeze([
    Object.freeze({ base: 1, rhythm: 0.5, melody: 0.85, tension: 0, rhythmCut: 450 }),
    Object.freeze({ base: 1, rhythm: 1, melody: 1, tension: 0 }),
    Object.freeze({ base: 0.95, rhythm: 1, melody: 0.9, tension: 0.8, tensionCut: 2200 }),
    Object.freeze({ base: 0.9, rhythm: 1, melody: 0.82, tension: 1 }),
    Object.freeze({ base: 0.85, rhythm: 1.05, melody: 0.72, tension: 1.05 }),
  ]),
  rise: 1.2,
  fall: 2.2,
  hold: 4,
});
// v0.20 깊은 밤(어려움): 밤 음악(층·중간 보스·보스곡)을 어둡게 — 저역 셸프 +1dB(150Hz), 고역 셸프 -6dB(2.5kHz),
// 고요·싸움 단계(0·1)에도 긴장 층(0.45)을 700Hz로 덮어 낮은 심장 북·현이 깔린다. 음량 0.9로 크기는 보통 밤보다 약 0.5dB 낮게(더 크게 하지 않는다).
// 장면 곡(정비곡·징글)과 효과음은 그대로다.
export const AUDIO_DEEP = Object.freeze({ lowShelf: 1, lowFreq: 150, highShelf: -6, highFreq: 2500, gain: 0.9, tensionFloor: 0.45, tensionCut: 700, fade: 1.5 });
// v0.21 10분 3막(docs/design/afterlight-v021-growth.md §7): 과수원 층 4갈래 위에 막마다 층을 하나씩 더한다.
//   act2 「한밤」: 근음을 낮게 긋는 아쟁 · 어두운 패드 · 가야금·대금 주제의 빈자리를 길게 받는 해금 · 밤바람
//   act3 「새벽 직전」: 장구 16분 몰이 · 매 박 북과 당김 · 8마디 끝 북 몰아치기 · 높은 E 새벽빛 지속음
// gains[막]은 막 층 음량(1막은 4갈래만). 3막은 한밤 층을 조금 물리고 북·장구가 앞에 선다(밤이 깊어진 위로 새벽이 다가온다).
// 막 층은 긴장도와 상관없이 깔린다: 고요·싸움 단계(줄어든 강도)에서도 막 차이가 들려야 해서다. levelScale(층마다, 단계 0~4)은 긴장 층이
// 들어오는 물결·우두머리·중간 보스 단계에서 막 층을 조금 물려 전체 크기가 1~2dB 넘게 커지지 않게 하고(render-music.mjs가 이 표로 재 본다),
// 고요 단계에서는 북·장구 층을 반쯤 물려 고요가 깨지지 않게 한다.
// fade는 막이 바뀔 때 층이 올라오는 시간(초), stings는 막 전환 징글과 재생 음량(3막 징글은 낮은 북·징이 많아 폰에서 작게 들려 조금 키운다).
// rest는 막 사이 쉼표(actBreak, 약 10초): 긴장도를 level(고요)로 fall초에 걸쳐 낮추고 새 막 층을 미뤘다가, 쉼표가 끝나면 새 막 층과
// 긴장도를 함께 fade초에 걸쳐 올린다. 등대 종은 막 수만큼(2~3번) gap초 간격으로, 막 전환 징과 같은 순간이면 징 afterJing초 뒤에 친다.
export const AUDIO_ACTS = Object.freeze({
  layers: Object.freeze(['act2', 'act3']),
  gains: Object.freeze([
    Object.freeze({ act2: 0, act3: 0 }),
    Object.freeze({ act2: 0, act3: 0 }),
    Object.freeze({ act2: 1, act3: 0 }),
    Object.freeze({ act2: 0.7, act3: 1 }),
  ]),
  levelScale: Object.freeze({ act2: Object.freeze([1, 1, 0.9, 0.85, 0.85]), act3: Object.freeze([0.6, 1, 0.9, 0.85, 0.85]) }),
  fade: 2.5,
  stings: Object.freeze({ 2: Object.freeze({ sting: 'act2', gain: 0.75 }), 3: Object.freeze({ sting: 'act3', gain: 0.9 }) }),
  rest: Object.freeze({ dur: 10, level: 0, fall: 1.5, gap: 1.25, afterJing: 1.6 }),
  // v0.22 막은 보스가 쓰러져야 넘어간다: 같은 순간의 막 징은 승리 소리(금빛 종·화음)가 잦아드는 afterBoss초 뒤 박에, 이어 주는 바람과 함께 친다.
  afterBoss: 1.7,
});
// 막 n · 긴장도 단계 level의 막 층 음량 { act2, act3 }(엔진과 render-music.mjs가 함께 쓴다)
export const audioActMix = (act, level) => {
  const gains = AUDIO_ACTS.gains[Math.max(1, Math.min(AUDIO_ACTS.gains.length - 1, Math.round(Number(act) || 1)))];
  const step = Math.max(0, Math.min(AUDIO_STAGE.levels.length - 1, Math.round(Number(level) || 0)));
  return Object.fromEntries(AUDIO_ACTS.layers.map(layer => [layer, gains[layer] * AUDIO_ACTS.levelScale[layer][step]]));
};
// v0.21 장면 → 곡(setScene). 제목·결과는 정비곡, 마을은 마을 테마, 판은 그 밤의 층(구조곡 자리).
export const AUDIO_SCENES = Object.freeze({ title: 'rest', village: 'village', run: 'rescue', night: 'rescue', result: 'rest' });
// 밤 id → 적응형 층 세트. track은 재생 이름(status().track), keys는 버퍼 이름(spec.stems 순서), spec은 단계 표.
// 지금 밤의 세트만 디코딩해 두고, 밤이 바뀌면 다른 세트의 디코딩 버퍼는 놓는다(원본 바이트는 남겨 다시 디코딩만 한다).
// v0.21 acts는 그 세트의 막 층(층 이름 → 버퍼 이름). 처음 2막이 될 때 디코딩한다(1막에서 끝나는 판은 메모리를 쓰지 않는다).
const AUDIO_STAGE_SETS = Object.freeze({
  orchard: Object.freeze({ id: 'orchard', track: 'stage', keys: Object.freeze(Object.keys(STAGE_URLS)), spec: AUDIO_STAGE,
    acts: Object.freeze({ act2: 'stageAct2', act3: 'stageAct3' }) }),
  shore: Object.freeze({ id: 'shore', track: 'shoreStage', keys: Object.freeze(Object.keys(SHORE_URLS)), spec: AUDIO_SHORE }),
});
const AUDIO_STAGE_TRACKS = Object.freeze(Object.fromEntries(Object.values(AUDIO_STAGE_SETS).map(set => [set.track, set])));
// 갯마을 물소리 크기(물소리 버스 기준, 지금 곡별). 기본 음량에서 구조곡보다 폰 대역 약 12dB 아래.
// 보스곡에서는 3dB 더 낮게, 새벽·결과(정비곡)에는 6dB 낮게 남아 바다가 계속 들린다.
const AUDIO_WATER_LEVEL = Object.freeze({ rescue: 0.24, shoreStage: 0.22, midboss: 0.17, battle: 0.17, rest: 0.12, shoreBoss: 0.17, shoreLast: 0.17 });
// v0.33 물때에 따라 바다가 멀어졌다 가까워진다(위 크기에 곱한다)
const AUDIO_TIDE_LEVEL = Object.freeze({ low: 0.75, warn: 1.1, wave: 1.7, high: 1.55, ebb: 1.1 });

export function createAudio(options = {}) {
  const Context = options.AudioContext || globalThis.AudioContext || globalThis.webkitAudioContext;
  const fetcher = options.fetch || (globalThis.fetch ? globalThis.fetch.bind(globalThis) : null);
  const clock = options.clock || (() => globalThis.performance?.now?.() ?? Date.now());
  const later = options.setTimeout || globalThis.setTimeout;
  const cancel = options.clearTimeout || globalThis.clearTimeout;
  const MediaElement = options.Audio || globalThis.Audio;

  // 금빛 종 음원 음량(효과음 버스 기준). 3단계 폭발과 겹쳐도 리미터를 세게 누르지 않는 선에서 가장 크게 맞췄다.
  const GOLD_STING_GAIN = 0.85;
  // 장날 북 루프 음량(음악 버스 기준). 최고점이 구조곡보다 약 6dB, 평균이 약 11dB 낮게 깔린다(폰 스피커에서도 높은 북·방울이 들리게).
  const FESTIVAL_LEVEL = 0.4;

  let ctx = null;
  let mix = null;
  let musicBus = null;
  let stingBus = null;
  let sfxBus = null;
  let duckGain = null;
  let focusFilter = null;
  let focusGain = null;
  let noise = null;
  let musicOn = true;
  let sfxOn = true;
  let musicVolume = 0.7;
  let sfxVolume = 0.8;
  let wanted = null; // 재생하고 싶은 곡 이름(잠금 해제 전에도 기억)
  let playing = null; // { name, source|element, gain, startedAt(ctx 시간) }
  let fallback = !fetcher;
  let lastError = '';
  let held = false; // 일시정지·탭 숨김으로 일부러 멈춘 상태(제스처로 다시 켜지 않는다)
  let focus = false; // 카드 고르는 중: 음악을 낮추고 저역통과
  let focusTimer = null;
  let duckUntil = 0;
  let duckDepth = 0;
  let live = []; // 울리는 음성의 끝 시각(ctx 시간)
  let peakVoices = 0;
  let dropped = 0;
  let stolen = 0;
  let played = 0;
  let lastSting = null;
  let charged = true; // 지금 맡기는 줄이 충전된 등대로 가는지(흡수음 세기)
  let horn = null; // 보스 돌진 예고음(취소용)
  let lastCardChosenAt = -1;
  // v0.12 상태(모두 ctx 시간)
  let lastGoldAt = -1e9; // 금빛 종이 울린 시각: 바로 뒤 폭발은 반짝임을 비워 종에 자리를 내준다
  let lastGoldChosenAt = -1e9; // 금빛 카드 선택(공통 펼침) 시각: 이어지는 evolved는 고유 동기만 더한다
  let preview = { ticks: 0, top: -1, gold: false, at: -1e9, hiddenAt: null, lastTickAt: -1e9 }; // 등대 예고 한 번의 접근
  let savedAt = -1e9; // 잔칫상 목도리가 막은 시각
  let hurtAt = -1e9;
  let hurtVoices = []; // 방금 피격의 '아픔' 음(목도리가 막았으면 걷어 낸다)
  let kidHomeStep = 0;
  let kidHomeAt = -1e9;
  let wantFestival = false; // 장날 진행 중(북 겹침을 원함)
  let festival = null; // { source, gain, at }
  let festivalTimer = null;
  // 마을(밤) 상태
  let night = null; // setNight로 받은 밤 id('orchard' | 'shore' | null). 잠금 해제 전에도 기억한다
  let ambBus = null; // 물소리 버스
  let water = null; // { source, gain, lane, target }
  let waterBuffer = null;
  let warmed = false; // 잠금 해제 뒤 한가할 때 물소리 버퍼를 미리 만들도록 예약했는지
  const raw = {}; // 미리 받아 둔 ArrayBuffer
  const buffers = {};
  const elements = {};
  const lastPlayed = new Map();
  // 스침 틱 합치기: 속도 제한에 걸러진 틱 수(최대 4). 다음에 나는 틱을 그만큼 키운다.
  let grazeMerged = 0;
  let grazeMergedAt = -1e9;
  const ALL_URLS = { ...TRACK_URLS, ...STAGE_URLS, ...AUDIO_ACT_URLS, ...SHORE_URLS, ...STING_URLS, ...AUDIO_LAYER_URLS };
  // 층 세트의 원본 바이트는 디코딩한 뒤에도 남긴다(밤이 바뀌면 다른 세트의 디코딩 버퍼를 놓았다가 다시 디코딩만 한다).
  // v0.21: 막 층도 그 세트에 딸려 함께 놓고 다시 디코딩한다.
  const actKeysOf = set => Object.values(set?.acts || {});
  const STEM_KEYS = new Set(Object.values(AUDIO_STAGE_SETS).flatMap(set => [...set.keys, ...actKeysOf(set)]));
  // v0.21 쓸 때만 디코딩하는 음원: 막 층(2막부터)과 마을 테마(마을 화면에서만, 떠나면 디코딩 버퍼를 놓는다 — 48초라 약 9MB).
  // 잠금 해제 때 한꺼번에 디코딩하지 않아 1막·제목에서는 메모리를 쓰지 않는다. 원본 바이트는 남겨 다시 받지 않는다.
  const SHORE_BOSS_KEYS = ['shoreBoss', 'shoreLast']; // v0.34 갯마을 보스 곡(풀면 한 곡이 18MB쯤): 갯마을 밤에만 디코딩하고, 다른 밤이 되면 놓는다
  const LAZY_KEYS = new Set([...Object.keys(AUDIO_ACT_URLS), ...SHORE_BOSS_KEYS, 'village']);
  const KEEP_RAW = new Set([...STEM_KEYS, ...SHORE_BOSS_KEYS, 'village']);
  let act = 1; // v0.21 지금 막(1 초저녁 · 2 한밤 · 3 새벽 직전). 잠금 해제 전에도 기억한다
  // v0.21 막 사이 쉼표(actBreak): start~until(ctx 시간) 동안 긴장도를 낮추고 act막 층을 미룬다. pending은 끝난 뒤 한 번 올리기 전까지 참.
  const freshRest = () => ({ start: 0, until: 0, act: 1, pending: false, ended: false });
  let rest = freshRest();
  let focusAt = null; // 카드·상자·일시정지 창이 열린 시각(그동안 판 시간이 거의 멈추므로 쉼표가 끝나지 않는다)
  let actStingAt = -1e9; // 막 전환 징이 울리는(울릴) 시각: 같은 순간의 쉼표 등대 종은 징 다음으로 민다
  let restBells = null; // { at, strokes, voices } 아직 울리기 전이면 징 뒤로 옮길 수 있다
  // v0.22 상태(모두 ctx 시간)
  let bossDownAt = -1e9; // 막 보스·보스가 쓰러진 시각: 곧 이어지는 막 징을 승리 소리 뒤로 민다
  let shellBreakAt = -1e9; // 껍데기가 깨진 시각: 같은 순간 열리는 우리 가락은 유리가 흩어진 뒤에
  let infuseUntil = -1e9; // 빛 머금기가 끝날 대략의 시각: 머금은 중에 다시 맡기면 짧은 덧소리만
  // 저역통과를 거치는 층: 어느 단계에서든 cut이 있는 층(리듬)과, 깊은 밤에 덮어 까는 긴장 층.
  const cutStems = spec => spec.stems.filter(stem => stem === 'tension' || spec.levels.some(level => level[`${stem}Cut`]));
  // 깊은 밤 어둡게를 거는 곡(밤 음악). 정비곡(제목·새벽·결과)은 깊은 밤에도 그대로다.
  const NIGHT_MUSIC = new Set(['stage', 'shoreStage', 'midboss', 'battle', 'rescue', 'shoreBoss', 'shoreLast']);
  let trackBus = null; // 곡 gain이 모이는 곳 → 깊은 밤 셸프 → musicBus
  let deep = false; // v0.20 깊은 밤(setNight·setIntensity의 deep)
  let deepOn = false; // 지금 실제로 건 어둡게(밤 음악일 때만)
  let deepLanes = null; // { low, high, gain } 깊은 밤 셸프·음량 자동화
  const failed = {}; // 받기·디코딩에 실패한 음원
  const loading = {}; // 이름 → 받기 약속
  const inflight = {}; // 이름 → 디코딩 약속
  const stingElements = {}; // file:// 대체 재생에서 쓰는 징글 <audio>
  // v0.19 1탄 과수원 적응형 배경음 상태(아래 '과수원 층' 절)
  let stage = freshStage();
  // v0.19 빛 방울 음계: 연속으로 먹으면 한 칸씩 오르고 0.7초 쉬면 처음으로
  let moteStep = 0;
  let moteAt = -1e9;
  // v0.20 구조 목표 징글: 같은 맡기기에서 새벽이 열리면 새벽 징글이 그 순간을 맡도록 걷어 낸다
  let missionVoice = null;
  let missionAt = -1e9;

  async function fetchOne(name) {
    try {
      const response = await fetcher(ALL_URLS[name]);
      if (!response.ok) throw new Error(String(response.status));
      raw[name] = await response.arrayBuffer();
    } catch {
      failed[name] = true;
      if (AUDIO_CORE_TRACKS.includes(name)) fallback = true;
    }
  }
  const startFetch = name => loading[name] || (loading[name] = fetcher ? fetchOne(name) : Promise.resolve());
  // 페이지가 열리자마자 음원을 미리 받아 둔다(재생은 첫 터치 뒤). 묶음 차례(AUDIO_FETCH_ORDER)로 받아 제목 곡이 먼저 온다.
  const prefetch = fetcher
    ? (async () => {
      for (const group of AUDIO_FETCH_ORDER) await Promise.all(group.map(startFetch));
      await Promise.all(Object.keys(ALL_URLS).map(startFetch));
    })()
    : Promise.resolve();

  function ensure() {
    if (ctx) return ctx;
    if (!Context) return null;
    try {
      ctx = new Context();
    } catch (error) {
      lastError = `오디오를 켤 수 없어요: ${error?.message || error}`;
      return null;
    }
    // 1단 압축기는 전체를 부드럽게 모으고, 2단 리미터는 최고점만 눌러 클리핑을 막는다.
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 12;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.25;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -2;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.1;
    mix = ctx.createGain();
    mix.gain.value = 0.85;
    duckGain = ctx.createGain();
    focusGain = ctx.createGain();
    focusFilter = ctx.createBiquadFilter();
    focusFilter.type = 'lowpass';
    focusFilter.frequency.value = openCutoff();
    focusFilter.Q.value = 0.7;
    musicBus = ctx.createGain();
    stingBus = ctx.createGain();
    sfxBus = ctx.createGain();
    ambBus = ctx.createGain();
    applyVolumes();
    // 물소리는 음량·끄기는 효과음을 따르되, 음악처럼 큰 순간에 낮아지고 카드 고를 때 멀어진다.
    musicBus.connect(focusFilter);
    ambBus.connect(focusFilter);
    // v0.20 깊은 밤: 곡 → trackBus → 저역 셸프 → 고역 셸프 → 음량 → musicBus. 보통 밤·장면 곡에는 0dB·1이라 소리가 그대로다.
    trackBus = ctx.createGain();
    const deepLow = stereo(ctx.createBiquadFilter());
    deepLow.type = 'lowshelf';
    deepLow.frequency.value = AUDIO_DEEP.lowFreq;
    const deepHigh = stereo(ctx.createBiquadFilter());
    deepHigh.type = 'highshelf';
    deepHigh.frequency.value = AUDIO_DEEP.highFreq;
    const deepGain = ctx.createGain();
    trackBus.connect(deepLow);
    deepLow.connect(deepHigh);
    deepHigh.connect(deepGain);
    deepGain.connect(musicBus);
    deepLanes = { low: lane(deepLow.gain, 0), high: lane(deepHigh.gain, 0), gain: lane(deepGain.gain, 1) };
    // 상태가 있는 노드(필터·압축기 앞 합)는 채널 수를 스테레오로 고정한다. 모노 곡에 스테레오 물소리가 붙거나 조용해질 때
    // 브라우저가 채널 수에 맞춰 필터 상태를 비우면 그 순간 '딱' 소리가 났다(실제 Chromium 렌더에서 확인). 모노를 좌우로 복사한 값이라 소리는 같다.
    for (const node of [focusFilter, mix]) stereo(node);
    focusFilter.connect(focusGain);
    focusGain.connect(duckGain);
    duckGain.connect(mix);
    stingBus.connect(mix);
    sfxBus.connect(mix);
    mix.connect(compressor);
    compressor.connect(limiter);
    limiter.connect(ctx.destination);
    // 2초짜리 백색 잡음 버퍼를 한 번 만들어 모든 타격음에 재사용한다.
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    // iOS는 전화·Siri 뒤에 'interrupted'로 멈출 수 있다. 일부러 멈춘 게 아니면 다시 켜 본다(실패하면 다음 터치에서).
    ctx.onstatechange = () => {
      if (ctx.state !== 'running' && ctx.state !== 'closed' && !held) tryResume();
    };
    return ctx;
  }

  function stereo(node) {
    try {
      node.channelCount = 2;
      node.channelCountMode = 'explicit';
    } catch { /* 옛 브라우저: 기본 동작 그대로 */ }
    return node;
  }

  function openCutoff() {
    return Math.min(18000, (ctx?.sampleRate || 44100) / 2 - 200);
  }

  function tryResume() {
    if (!ctx || held || ctx.state === 'running' || ctx.state === 'closed') return;
    try {
      const result = ctx.resume?.();
      result?.catch?.(() => {});
    } catch { /* 제스처가 필요하면 다음 터치에서 다시 */ }
  }

  // 사용자가 화면을 만질 때마다(일시정지 중이 아니면) 멈춘 컨텍스트를 깨운다. iOS는 touchend에서만 풀리는 경우가 있다.
  if (typeof globalThis.addEventListener === 'function') {
    for (const type of ['pointerdown', 'touchend', 'keydown']) {
      globalThis.addEventListener(type, () => tryResume(), { capture: true, passive: true });
    }
    // 뒤로 가기 캐시(bfcache)로 돌아오면 컨텍스트가 멈춰 있을 수 있다.
    globalThis.addEventListener('pageshow', () => tryResume());
  }

  function applyVolumes() {
    if (musicBus) musicBus.gain.value = musicOn ? musicVolume : 0;
    if (stingBus) stingBus.gain.value = musicOn ? musicVolume : 0;
    if (sfxBus) sfxBus.gain.value = sfxOn ? sfxVolume : 0;
    if (ambBus) ambBus.gain.value = sfxOn ? sfxVolume : 0; // 물소리는 '작은 효과음'(설계 8장): 효과음을 끄면 함께 꺼진다
    for (const element of Object.values(elements)) element.volume = musicOn ? musicVolume * (focus ? 0.45 : 1) : 0;
  }

  // 음원 하나를 (아직이면 바로 받아) 디코딩한다. 디코딩이 끝날 때마다 원하던 곡이 완성됐는지 보고 바로 튼다.
  function decodeOne(name) {
    if (!ctx || buffers[name] || failed[name]) return Promise.resolve();
    if (!inflight[name]) {
      inflight[name] = startFetch(name).then(async () => {
        if (!raw[name] || buffers[name]) {
          // v0.21 기다리던 곡(마을 테마 등)을 받지 못했으면 대체 곡(musicTarget)으로 바로 넘어간다
          if (failed[name]) refreshMusic(0.6);
          return;
        }
        try {
          buffers[name] = await decode(raw[name].slice(0));
          if (!KEEP_RAW.has(name)) delete raw[name]; // 디코딩한 뒤에는 원본 바이트를 놓아 메모리를 아낀다(층·마을 테마는 다시 디코딩할 수 있게 남긴다)
        } catch (error) {
          failed[name] = true;
          lastError = `음악 디코딩 실패: ${error?.message || error}`;
          if (AUDIO_CORE_TRACKS.includes(name)) fallback = true;
        }
        refreshMusic(0.6);
      });
    }
    return inflight[name];
  }
  // 지금 틀어야 할 곡에 필요한 음원 이름(층이면 넷)
  const namesFor = track => (AUDIO_STAGE_TRACKS[track] ? AUDIO_STAGE_TRACKS[track].keys : track ? [track] : []);
  // 지금 밤의 층 세트(밤을 모르면 과수원). 다른 밤의 층은 그 밤이 될 때까지 디코딩하지 않는다.
  const activeSet = () => AUDIO_STAGE_SETS[night] || AUDIO_STAGE_SETS.orchard;
  const idleStem = name => STEM_KEYS.has(name) && !activeSet().keys.includes(name);
  // v0.21 쓸 때만 디코딩하는 음원(LAZY_KEYS)을 지금 쓰는가: 마을 테마는 마을 화면에서, 막 층은 지금 밤 세트가 2막 이상일 때, 갯마을 보스 곡은 갯마을 밤에.
  const lazyNeeded = name => (name === 'village' ? wanted === 'village' : SHORE_BOSS_KEYS.includes(name) ? night === 'shore' : act >= 2 && actKeysOf(activeSet()).includes(name));
  // 지금 원하는 곡에 필요한 음원을 먼저(함께), 그다음 나머지를 하나씩 디코딩한다.
  async function decodeAll() {
    await Promise.all(namesFor(musicTarget()).map(decodeOne));
    for (const name of Object.keys(ALL_URLS)) if (!(LAZY_KEYS.has(name) ? !lazyNeeded(name) : idleStem(name))) await decodeOne(name);
  }
  // 밤이 바뀌면 이 밤의 층을 디코딩하고, 다 되면 다른 밤의 층 디코딩 버퍼를 놓는다(약 23MB).
  // 지금 울리는 소스는 제 버퍼를 쥐고 있어 끊기지 않고, 그사이 다시 밤이 바뀌었으면 놓지 않는다.
  function ensureStageSet() {
    if (!ctx) return Promise.resolve();
    const set = activeSet();
    return Promise.all(set.keys.map(decodeOne)).then(() => {
      if (activeSet() !== set) return;
      for (const other of Object.values(AUDIO_STAGE_SETS)) {
        if (other === set || playing?.set === other) continue;
        for (const key of [...other.keys, ...actKeysOf(other)]) {
          if (!buffers[key]) continue;
          delete buffers[key];
          delete inflight[key];
        }
      }
      // 층이 먼저, 보스 곡은 그다음(첫 막 보스는 3분 뒤에 온다)
      if (night === 'shore') return Promise.all(SHORE_BOSS_KEYS.map(decodeOne));
      for (const key of SHORE_BOSS_KEYS) {
        if (!buffers[key] || playing?.name === key) continue;
        delete buffers[key];
        delete inflight[key];
      }
    });
  }

  // 옛 Safari는 decodeAudioData가 Promise를 돌려주지 않고 콜백만 받는다.
  function decode(data) {
    return new Promise((resolve, reject) => {
      const result = ctx.decodeAudioData(data, resolve, reject);
      if (result?.then) result.then(resolve, reject);
    });
  }

  function elementFor(name) {
    if (!elements[name]) {
      const element = new MediaElement(TRACK_URLS[name]);
      element.loop = true;
      element.preload = 'auto';
      element.addEventListener('error', () => { lastError = '음악 파일 없음'; });
      elements[name] = element;
    }
    return elements[name];
  }

  // 지금 틀어야 할 곡. 밤(구조곡 자리)은 그 밤의 층(과수원 stage · 갯마을 shoreStage)이고, 중간 보스가 살아 있으면 중간 보스 곡,
  // HUD가 보스를 알리면 보스곡이다(보스 예고 사건을 놓쳐도). 층을 못 읽었거나 file:// 대체 재생이면 옛 구조곡으로 둔다.
  function musicTarget() {
    if (wanted === 'village' && failed.village) return 'rest'; // v0.21 마을 테마를 못 읽으면 정비곡(제목 곡)으로
    if (wanted === 'battle' && night === 'shore' && !fallback && !failed.shoreLast) return 'shoreLast'; // v0.34 이무기 곡
    if (wanted !== 'rescue') return wanted;
    const set = AUDIO_STAGE_SETS[night];
    if (!set) return wanted;
    if (stage.boss) return night === 'shore' && !fallback && !failed.shoreLast ? 'shoreLast' : 'battle';
    if (stageMidboss() && night === 'shore' && !fallback && !failed.shoreBoss) return 'shoreBoss';
    if (stageMidboss() && (fallback || !failed.midboss)) return 'midboss';
    if (fallback || set.keys.some(key => failed[key])) return 'rescue';
    return set.track;
  }
  const stageReady = set => set.keys.every(key => buffers[key]);
  function refreshMusic(fade = 1, inDelay = 0) {
    if (!ctx) return;
    const name = musicTarget();
    if (name && playing?.name !== name) startTrack(name, fade, inDelay);
    // v0.21 막 층 디코딩이 끝났으면(2막에 들어선 뒤) 지금 울리는 층에 루프 위치를 맞춰 붙이고 막 음량까지 올린다.
    if (attachActLayers()) applyActMix(AUDIO_ACTS.fade);
  }

  function startTrack(name, fade, inDelay = 0) {
    if (!ctx || !musicOn || !name) return;
    if (playing?.name === name) return;
    const set = AUDIO_STAGE_TRACKS[name];
    const element = fallback && !set;
    if (element ? !MediaElement : !(set ? stageReady(set) : buffers[name])) return; // 아직 디코딩 전이면 지금 곡을 유지한다
    // 장날 북은 같은 빠르기(과수원 층) 위에서만 깐다. 중간 보스 곡이면 잠깐 걷었다가 층이 돌아오면 다시 깔고,
    // 다른 곡(보스·새벽·결과·옛 구조곡)으로 바뀌면 함께 걷어 낸다.
    if (AUDIO_TRACK_BPM[name] !== AUDIO_FESTIVAL_BPM) {
      if (name === 'midboss' || name === 'shoreBoss') stopFestival(fade);
      else setFestival(false, fade);
    }
    const now = ctx.currentTime;
    if (playing) {
      const old = playing;
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setValueAtTime(old.gain.gain.value, now);
      old.gain.gain.linearRampToValueAtTime(0, now + fade);
      later(() => {
        for (const source of old.sources || [old.source]) {
          try { source?.stop(); } catch { /* 이미 멈춤 */ }
          try { source?.disconnect(); } catch { /* 이미 끊김 */ }
        }
        try { old.gain.disconnect(); } catch { /* 이미 끊김 */ }
        old.element?.pause();
      }, fade * 1000 + 80);
      playing = null;
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.setValueAtTime(0, now + inDelay);
    gain.gain.linearRampToValueAtTime(1, now + inDelay + fade);
    gain.connect(trackBus);
    if (set) {
      playing = startStage(gain, now + inDelay, set);
      attachActLayers(now + inDelay); // v0.21 2·3막이면 막 층도 같은 시각에 함께 시작한다(표본 단위로 맞물린 루프)
      startFestival();
    } else if (!element) {
      const source = ctx.createBufferSource();
      source.buffer = buffers[name];
      source.loop = true;
      source.connect(gain);
      source.start(now + inDelay);
      playing = { name, source, gain, startedAt: now + inDelay };
      startFestival(); // 장날 중에 음악을 다시 켠 경우 새 곡의 박자에 맞춰 다시 깐다
    } else {
      // file://에서는 미디어 요소를 WebAudio에 연결하면 무음이 될 수 있어 요소 볼륨만 쓴다.
      const media = elementFor(name);
      media.currentTime = 0;
      media.volume = musicVolume * (focus ? 0.45 : 1);
      media.play().catch(() => { lastError = '음악 재생 막힘'; });
      playing = { name, element: media, gain, startedAt: now };
      for (const [other, otherElement] of Object.entries(elements)) if (other !== name) otherElement.pause();
    }
    // 곡이 바뀌면 그 곡에 맞는 물소리 크기와 깊은 밤 어둡게를 다시 맞춘다.
    applyNight(Math.max(1.5, fade));
    applyDeep();
  }

  // 미리 합성한 징글을 한 번 재생한다. 새벽 징글은 음악 버스(stingBus), 나머지는 효과음 버스로 보내고 최고 우선순위 음성 1개로 센다.
  // rate는 재생 속도(1.5 = 완전5도 위, 길이는 1/1.5), pan은 효과음 징글의 좌우(사건 쪽). 버퍼가 없으면 false(부른 쪽이 합성으로 대신한다).
  // file:// 대체 재생이면 효과음 징글을 <audio> 요소로 한 번 울린다(음성 예산·낮춤 밖, 요소 음량만).
  function playSting(name, { sfx = false, gain = 1, rate = 1, delay = 0.05, pan = 0 } = {}) {
    if (!ctx || (sfx ? !sfxOn : !musicOn)) return false;
    if (!buffers[name]) return sfx && fallback ? elementSting(name, gain) : false;
    const at = ctx.currentTime + delay;
    const end = at + (buffers[name].duration || 1.5) / rate + 0.03;
    const slot = sfx ? reserve(3, end) : null;
    if (sfx && !slot) return false;
    const source = ctx.createBufferSource();
    source.buffer = buffers[name];
    if (rate !== 1 && source.playbackRate) source.playbackRate.value = rate;
    let node = source;
    if (sfx || gain !== 1) {
      node = ctx.createGain();
      node.gain.value = gain;
      source.connect(node);
    }
    if (sfx && pan && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clampPan(pan);
      node.connect(panner);
      panner.connect(sfxBus);
    } else {
      node.connect(sfx ? sfxBus : stingBus);
    }
    source.start(at);
    const voice = { osc: source, gain: node, lfos: [], end, slot };
    if (slot) slot.voice = voice;
    lastSting = name;
    return voice; // 참(걷어 낼 때 쓴다)
  }
  function elementSting(name, gain) {
    if (!MediaElement || !STING_URLS[name]) return false;
    try {
      let media = stingElements[name];
      if (!media) {
        media = new MediaElement(STING_URLS[name]);
        media.preload = 'auto';
        stingElements[name] = media;
      }
      media.currentTime = 0;
      media.volume = Math.max(0, Math.min(1, sfxVolume * gain));
      media.play()?.catch?.(() => {});
      lastSting = name;
      return true;
    } catch {
      return false;
    }
  }

  // 카드 고르는 동안(게임 10% 속도) 음악을 멀리 들리게: 저역통과 + 음량 45%.
  function setFocus(on) {
    if (focusTimer !== null) { cancel(focusTimer); focusTimer = null; }
    if (focus === on) return;
    focus = on;
    if (!ctx) return;
    const now = ctx.currentTime;
    // v0.21 쉼표 중에 카드(막 선물 등)·상자 창이 열리면 판 시간이 거의 멈추므로, 창이 열려 있던 만큼 쉼표 끝을 늦춘다.
    if (on) {
      focusAt = now;
    } else if (focusAt !== null) {
      const opened = focusAt;
      focusAt = null;
      if (rest.pending) {
        rest.until += now - Math.max(opened, rest.start);
        updateStage();
      }
    }
    focusFilter.frequency.cancelScheduledValues(now);
    focusFilter.frequency.setTargetAtTime(on ? 700 : openCutoff(), now, on ? 0.08 : 0.15);
    focusGain.gain.cancelScheduledValues(now);
    focusGain.gain.setTargetAtTime(on ? 0.45 : 1, now, on ? 0.08 : 0.15);
    applyVolumes();
  }

  // ── v0.19 과수원 층(1탄 적응형 배경음) ──
  // 층 4개를 같은 순간(같은 start 시각)에 시작한다. 길이·샘플레이트가 같아 루프가 표본 단위로 맞물린다.
  // 단계가 오르면 AUDIO_STAGE.rise초, 내리면 hold초를 기다렸다가 fall초에 걸쳐 층 음량·저역통과를 옮긴다(지금 계산값에서 이어 가 튀지 않는다).
  // 단계는 HUD(setIntensity, 매 프레임)와 사건 신호(pulseIntensity, 몇 초 유지) 중 큰 쪽이다. HUD 연결이 없어도 사건만으로 움직인다.
  function freshStage() {
    return { hud: 1, level: 1, quick: true, lowerSince: null, pulse: 0, pulseUntil: 0, hudAt: -1e9, boss: false,
      midbossHud: false, midbossEvent: false, midbossDone: false, midbossOffSince: null, timer: null, timerAt: Infinity };
  }
  function resetStage() {
    if (stage.timer !== null) cancel(stage.timer);
    stage = freshStage();
  }
  const stageLevelOf = value => Math.max(0, Math.min(AUDIO_STAGE.levels.length - 1, Math.round(Number(value) || 0)));
  const stageMidboss = () => !stage.midbossDone && (stage.midbossEvent || stage.midbossHud);
  // 단계의 층 음량·저역통과. 장날 북이 깔려 있으면 리듬 층을 물리고, 깊은 밤에는 고요·싸움 단계에도 긴장 층을 낮게 덮어 깐다.
  function stageMix(level, spec) {
    const def = spec.levels[stageLevelOf(level)];
    const gains = {};
    const cuts = {};
    for (const stem of spec.stems) {
      let gain = (def[stem] || 0) * (stem === 'rhythm' && festival ? AUDIO_FESTIVAL_DUCK : 1);
      let cut = def[`${stem}Cut`] || openCutoff();
      if (stem === 'tension' && deep && gain < AUDIO_DEEP.tensionFloor) {
        gain = AUDIO_DEEP.tensionFloor;
        cut = Math.min(cut, AUDIO_DEEP.tensionCut);
      }
      gains[stem] = gain;
      cuts[stem] = cut;
    }
    return { gains, cuts };
  }
  const mixKeyOf = () => `${stage.level}/${festival ? 1 : 0}/${deep ? 1 : 0}`;
  function startStage(gain, at, set) {
    const spec = set.spec;
    const mix = stageMix(stage.level, spec);
    const stems = {};
    const withCut = cutStems(spec);
    spec.stems.forEach((stem, i) => {
      const source = ctx.createBufferSource();
      source.buffer = buffers[set.keys[i]];
      source.loop = true;
      const level = ctx.createGain();
      let node = source;
      let cut = null;
      if (withCut.includes(stem)) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.Q.value = -3; // 봉우리 없이 부드럽게(버터워스)
        source.connect(filter);
        node = filter;
        cut = lane(filter.frequency, mix.cuts[stem], true);
      }
      node.connect(level);
      level.connect(gain);
      stems[stem] = { source, gain: lane(level.gain, mix.gains[stem]), cut };
    });
    // 모든 층을 같은 시각에 시작한다(표본 단위로 맞물린 루프).
    for (const stem of spec.stems) stems[stem].source.start(at);
    return { name: set.track, set, source: stems[spec.stems[0]].source, sources: spec.stems.map(stem => stems[stem].source), stems, gain, startedAt: at,
      mixLevel: stage.level, mixKey: mixKeyOf(), acts: {} };
  }
  function applyStageMix(time) {
    if (!playing?.stems) return;
    const key = mixKeyOf();
    if (playing.mixKey === key) return;
    const spec = playing.set.spec;
    const span = time ?? (stage.level >= playing.mixLevel ? spec.rise : spec.fall);
    playing.mixKey = key;
    playing.mixLevel = stage.level;
    const mix = stageMix(stage.level, spec);
    for (const stem of spec.stems) {
      const node = playing.stems[stem];
      glide(node.gain, [[span, mix.gains[stem]]]);
      if (node.cut) glide(node.cut, [[span, mix.cuts[stem]]]);
    }
    applyActMix(span); // v0.21 막 층도 같은 교차 시간에 긴장도 배율을 따른다
  }

  // ── v0.21 막 층(과수원 층 위의 2막 「한밤」·3막 「새벽 직전」) ──
  // 막 층은 그 밤 층 세트(acts)에 딸린 같은 길이 루프다. 들릴 막(목표 음량 > 0)이 되어야 붙인다: 층이 새로 시작할 때는 같은 시각에
  // 함께 시작하고(startAt), 이미 울리는 중이면 지금 루프 위치(offset)에 맞춰 0에서 들어온다. 곡이 바뀌면 층과 함께 멈춘다(sources).
  // 음량은 audioActMix(막, 긴장도)이고, 막이 바뀌면 AUDIO_ACTS.fade초, 긴장도가 바뀌면 층과 같은 교차 시간에 걸쳐 옮긴다.
  // 쉼표 중인가: 끝 시각 전이거나, 창(카드·상자·일시정지)이 열려 있어 판 시간이 멈춘 동안. 쉼표 중에는 들어설 막(rest.act) 바로 앞 막의 층을 쓴다.
  // v0.22 코어가 쉼표 끝(actBreakEnd)을 알리면(ended) 창이 열려 있어도 바로 끝난다.
  const resting = () => rest.pending && !rest.ended && !!ctx && (ctx.currentTime < rest.until || focusAt !== null);
  const mixAct = () => (resting() ? Math.min(act, rest.act - 1) : act);
  const actTarget = layer => audioActMix(mixAct(), stage.level)[layer] || 0;
  function attachActLayers(startAt = null) {
    if (!ctx || !playing?.stems || !playing.set.acts) return false;
    const now = ctx.currentTime;
    const loopLength = playing.sources[0].buffer.duration;
    let attached = false;
    for (const [layer, key] of Object.entries(playing.set.acts)) {
      const target = actTarget(layer);
      if (playing.acts[layer] || !buffers[key] || target <= 0) continue;
      const source = ctx.createBufferSource();
      source.buffer = buffers[key];
      source.loop = true;
      const level = ctx.createGain();
      source.connect(level);
      level.connect(playing.gain);
      const at = startAt ?? Math.max(now + 0.05, playing.startedAt);
      const offset = startAt === null ? (((at - playing.startedAt) % loopLength) + loopLength) % loopLength : 0;
      source.start(at, offset);
      playing.acts[layer] = { source, gain: lane(level.gain, startAt === null ? 0 : target) };
      playing.sources.push(source);
      attached = true;
    }
    return attached && startAt === null;
  }
  // 붙은 막 층을 목표 음량으로 옮긴다. 들릴 막이 되었는데 아직 안 붙은 층(디코딩된 것)은 먼저 0에서 붙인다.
  function applyActMix(span = AUDIO_ACTS.fade) {
    if (!ctx || !playing?.acts) return;
    attachActLayers();
    for (const [layer, node] of Object.entries(playing.acts)) glide(node.gain, [[span, actTarget(layer)]]);
  }
  const clampAct = value => Math.max(1, Math.min(AUDIO_ACTS.gains.length - 1, Math.round(Number(value) || 1)));
  // 막 층 디코딩(처음 2막 이상이 될 때). 다 되면 refreshMusic이 지금 울리는 층에 붙인다.
  const decodeActs = () => { for (const key of actKeysOf(activeSet())) decodeOne(key); };
  // 막 바꾸기. 같은 막이면 아무것도 하지 않는다. 쉼표 중이면 층은 쉼표가 끝날 때 올라온다(mixAct).
  function setActValue(value, fade = AUDIO_ACTS.fade) {
    const n = clampAct(value);
    if (n === act) return;
    act = n;
    if (!ctx) return;
    if (n >= 2) decodeActs();
    applyActMix(fade);
  }
  // 막 사이 쉼표 시작(actBreak). 들어설 막(next, 없으면 지금 막)의 층을 쉼표 동안 디코딩해 두고, 이미 올라오던 층은 다시 내린다.
  // v0.22 쉼표 끝(코어 actBreakEnd): 엔진 시계(창 열린 시간 보정)보다 판 시계가 정확하므로 그 순간 새 막 층과 긴장도를 함께 올린다.
  function endRest() {
    if (!ctx || !rest.pending) return;
    rest.ended = true;
    updateStage();
  }
  function startRest(seconds, next) {
    if (!ctx) return;
    const now = ctx.currentTime;
    rest = { start: now, until: now + Math.max(1, Math.min(30, Number(seconds) || AUDIO_ACTS.rest.dur)), act: clampAct(next ?? act), pending: true };
    if (rest.act >= 2) decodeActs();
    applyActMix(AUDIO_ACTS.rest.fall);
    updateStage();
  }
  // quick: 다음 HUD 값으로 바로 맞춘다(기다림 없이 0.4초). 판 시작·중간 보스 격파 뒤 첫 HUD에서만 쓴다.
  function updateStage(quick = false) {
    if (!ctx) return;
    const now = ctx.currentTime;
    // 사건을 놓친 경우의 안전장치: HUD가 이어서 '중간 보스 없음'을 2.5초 넘게 말하면 사건 표시를 푼다.
    if (stage.midbossEvent && !stage.midbossHud && now - stage.hudAt < 0.5) {
      if (stage.midbossOffSince === null) stage.midbossOffSince = now;
      else if (now - stage.midbossOffSince > 2.5) stage.midbossEvent = false;
    } else {
      stage.midbossOffSince = null;
    }
    let want = Math.max(stage.hud, now < stage.pulseUntil ? stage.pulse : 0);
    // v0.21 막 사이 쉼표: 기다림 없이 고요 단계로 내려(rest.fall초) 숨을 돌리고, 끝나면 새 막 층과 함께 fade초에 걸쳐 올린다.
    const restingNow = resting();
    let span = quick ? 0.4 : undefined;
    let restEnded = false;
    if (restingNow) {
      want = Math.min(want, AUDIO_ACTS.rest.level);
      if (want !== stage.level) span = AUDIO_ACTS.rest.fall;
      stage.level = want;
      stage.lowerSince = null;
    } else if (rest.pending) {
      rest.pending = false;
      restEnded = true;
      stage.level = want;
      stage.lowerSince = null;
      span = AUDIO_ACTS.fade;
    } else if (quick || want >= stage.level) {
      stage.level = want;
      stage.lowerSince = null;
    } else if (stage.lowerSince === null) {
      stage.lowerSince = now;
    } else if (now - stage.lowerSince >= activeSet().spec.hold) {
      stage.level = want;
      stage.lowerSince = null;
    }
    // 곡 바꾸기: 층 → 중간 보스 곡은 등장 징글이 덮는 동안 빠르게, 중간 보스 곡 → 층은 격파 소리가 지나간 뒤 천천히.
    const target = musicTarget();
    if (wanted === 'rescue' && playing && playing.name !== target) {
      if (target === 'midboss' || target === 'shoreBoss') startTrack(target, 0.8);
      else if (playing.name === 'midboss' || playing.name === 'shoreBoss') startTrack(target, 2.0, 1.0);
      else startTrack(target, 1.2);
    }
    applyStageMix(span);
    if (restEnded) applyActMix(AUDIO_ACTS.fade); // 긴장도가 그대로여도(층 믹스가 같아도) 미뤘던 막 층은 올린다
    // HUD가 끊겨도(사건만으로) 신호가 끝나거나 내려갈 때가 되면 다시 본다. 같은 시각이면 타이머를 다시 만들지 않는다.
    let next = Infinity;
    if (stage.pulseUntil > now) next = stage.pulseUntil;
    if (stage.lowerSince !== null) next = Math.min(next, stage.lowerSince + activeSet().spec.hold);
    if (restingNow && focusAt === null) next = Math.min(next, rest.until);
    if (next !== stage.timerAt) {
      if (stage.timer !== null) cancel(stage.timer);
      stage.timer = null;
      stage.timerAt = next;
      if (next < Infinity) stage.timer = later(() => { stage.timer = null; stage.timerAt = Infinity; updateStage(); }, Math.max(30, (next - now) * 1000 + 20));
    }
  }

  // ── v0.20 깊은 밤 ──
  // 깊은 밤이면 밤 음악(층·중간 보스·보스곡·옛 구조곡)에만 셸프·음량을 AUDIO_DEEP.fade초에 걸쳐 건다. 정비곡이 되면 같은 속도로 푼다.
  function applyDeep() {
    if (!ctx || !deepLanes) return;
    const on = deep && NIGHT_MUSIC.has(musicTarget());
    if (on === deepOn) return;
    deepOn = on;
    const fade = AUDIO_DEEP.fade;
    glide(deepLanes.low, [[fade, on ? AUDIO_DEEP.lowShelf : 0]]);
    glide(deepLanes.high, [[fade, on ? AUDIO_DEEP.highShelf : 0]]);
    glide(deepLanes.gain, [[fade, on ? AUDIO_DEEP.gain : 1]]);
  }
  function setDeep(value) {
    if (value === undefined || !!value === deep) return;
    deep = !!value;
    applyDeep();
    applyStageMix();
  }

  // ── 장날 북 루프 ──
  // 지금 버퍼로 재생 중인 과수원 층에서 0.5초 뒤 처음 오는 박(시작 꾸밈의 '둥!'과 같은 박)부터, 곡의 4마디 위치에 맞춘 지점으로 루프를 시작한다.
  // 미디어 요소 대체 재생(file://)이나 빠르기가 다른 곡에서는 시계를 맞출 수 없고, 북 음원을 못 읽었으면 없이 지나간다(선택 겹침).
  function startFestival() {
    if (!wantFestival || !ctx || festival || fallback || !buffers.festival || !playing?.source || AUDIO_TRACK_BPM[playing.name] !== AUDIO_FESTIVAL_BPM) return;
    const beat = 60 / AUDIO_FESTIVAL_BPM;
    const phrase = beat * 16;
    const now = ctx.currentTime;
    const origin = playing.startedAt;
    const at = now + gridDelay(1, 0.5);
    const offset = (((at - origin) % phrase) + phrase) % phrase;
    const source = ctx.createBufferSource();
    source.buffer = buffers.festival;
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(FESTIVAL_LEVEL, at + beat);
    source.connect(gain);
    gain.connect(musicBus);
    source.start(at, offset);
    festival = { source, gain, at, offset };
    applyStageMix(); // 리듬 층을 물린다
    // 끝 사건을 놓쳐도(판 중단 등) 사건 길이(32초)보다 조금 길게 지나면 스스로 걷어 낸다.
    festivalTimer = later(() => { festivalTimer = null; setFestival(false); }, (at - now + 36) * 1000);
  }

  function stopFestival(fade = 1) {
    if (festivalTimer !== null) { cancel(festivalTimer); festivalTimer = null; }
    if (!festival || !ctx) { festival = null; return; }
    const { source, gain } = festival;
    festival = null;
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + fade);
    try { source.stop(now + fade + 0.05); } catch { /* 이미 멈춤 */ }
    later(() => { try { source.disconnect(); gain.disconnect(); } catch { /* 이미 끊김 */ } }, (fade + 0.3) * 1000);
    applyStageMix(); // 리듬 층을 되돌린다
  }

  function setFestival(on, fade = 1) {
    wantFestival = !!on;
    if (wantFestival) startFestival();
    else stopFestival(fade);
  }

  // 지금 버퍼로 재생 중인 곡의 박자 격자에서, minDelay 뒤 처음 오는 격자점(unit박 단위)까지 남은 초. 격자를 모르면 minDelay.
  function gridDelay(unit = 0.5, minDelay = 0) {
    const bpm = playing?.source ? AUDIO_TRACK_BPM[playing.name] : 0;
    if (!ctx || !bpm) return minDelay;
    const step = (60 / bpm) * unit;
    const now = ctx.currentTime;
    const from = now + minDelay - playing.startedAt;
    if (from <= 0) return playing.startedAt - now;
    return playing.startedAt + Math.ceil(from / step - 1e-6) * step - now;
  }
  const beatLength = () => 60 / ((playing?.source && AUDIO_TRACK_BPM[playing.name]) || AUDIO_TRACK_BPM.rescue);

  // ── 자동화 경로와 갯마을 물소리 ──
  // 값마다 마지막으로 예약한 자동화 경로를 직접 기억한다. 바꾸는 도중에 다시 바꿔도 계산한 지금 값에서 이어 가므로 튀지 않는다
  // (램프 중에 .value가 램프 값을 돌려주지 않는 브라우저가 있다). exp는 주파수처럼 지수로 움직이는 값.
  function lane(param, value, exp = false) {
    param.value = value;
    return { param, exp, points: [[0, value]] };
  }
  function laneValue(item, t) {
    const points = item.points;
    if (t <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      const [t1, v1] = points[i];
      if (t < t1) {
        const [t0, v0] = points[i - 1];
        const k = (t - t0) / (t1 - t0);
        return item.exp ? v0 * (v1 / v0) ** k : v0 + (v1 - v0) * k;
      }
    }
    return points[points.length - 1][1];
  }
  // steps: [[지금부터 초, 값], ...]를 차례로 잇는 램프(직선, exp면 지수). 지금 값에서 출발한다.
  function glide(item, steps) {
    const now = ctx.currentTime;
    const from = laneValue(item, now);
    item.param.cancelScheduledValues(now);
    item.param.setValueAtTime(from, now);
    item.points = [[now, from]];
    let last = now;
    for (const [at, value] of steps) {
      const time = Math.max(last + 0.01, now + at);
      if (item.exp) item.param.exponentialRampToValueAtTime(value, time);
      else item.param.linearRampToValueAtTime(value, time);
      item.points.push([time, value]);
      last = time;
    }
  }

  // 고정 난수(선형 합동, 0~1). 상태를 Int32Array 칸에 두어 32비트로 정확히 돌고, 부를 때마다 숫자 상자를 만들지 않는다.
  function seededRandom(seed) {
    const state = new Int32Array([seed]);
    return () => {
      state[0] = Math.imul(state[0], 1664525) + 1013904223;
      return (state[0] >>> 0) / 4294967296;
    };
  }

  // 첫 갯마을 출발이 끊기지 않게, 잠금 해제 뒤 한가할 때 물소리 루프를 미리 만들어 둔다(한 번, 약 1.8MB).
  // 노드는 만들지 않으므로 과수원 소리에는 영향이 없다. 그 전에 갯마을이 시작되면 그때 바로 만든다.
  function warmShore() {
    if (warmed || !ctx) return;
    warmed = true;
    const work = () => {
      try { waterLoop(); } catch { /* 필요할 때 다시 만든다 */ }
    };
    if (typeof globalThis.requestIdleCallback === 'function') globalThis.requestIdleCallback(work, { timeout: 4000 });
    else later(work, 2500);
  }

  // 물소리는 갯마을인 동안 흐른다. setNight·곡 전환·잠금 해제에서 부른다. 같은 상태면 아무것도 바꾸지 않는다.
  let tideAt = null; // 지금 물때(tidePhase 사건의 phase). 밤이 바뀌면 비운다
  function applyNight(fade = 1.5) {
    if (ctx) setWater(night === 'shore', fade);
  }

  // 갯마을 물소리(9.6초 반복, 스테레오 24kHz, 고정 난수). 잠금 해제 뒤 한가할 때(그 전에 갯마을이 시작되면 그때) 한 번 만든다
  // (내려받는 음원 없음, 약 1.8MB 메모리).
  // 물 흐름(160~900Hz 띠 잡음, 천천히 부푼다) + 작은 거품 '퐁'(위로 휘는 사인) + 갯바위에 찰랑이는 물결 네 번.
  // 흐름은 한 채널만 만들고 오른쪽은 고리 반 바퀴(4.8초) 어긋나게 읽어 좌우가 다른 물결이 된다(계산을 반으로).
  // 흐름의 이음매는 0.6초 등전력 교차, 거품·물결은 끝을 넘으면 앞에 더해 이음매가 없다. 3kHz 위는 거의 없어 차갑게 쉬익거리지 않는다.
  // 크기는 에너지를 더해 계산해 한 번에 RMS 0.1로 쓴다(최고점은 약 0.6). 실제 크기는 AUDIO_WATER_LEVEL과 효과음 음량이 정한다.
  function waterLoop() {
    if (waterBuffer) return waterBuffer;
    const rate = 24000;
    const seconds = 9.6;
    const frames = Math.round(rate * seconds);
    const overlap = Math.round(rate * 0.6);
    const TAU = Math.PI * 2;
    const rand = seededRandom(5303);
    // 1) 흐름: 2극 저역통과(900Hz) + 1극 고역통과(160Hz) 잡음. 부풂은 고리 길이에 정수 번 돌아 이음매에서 맞는다.
    const smooth = 1 - Math.exp((-TAU * 900) / rate);
    const keep = Math.exp((-TAU * 160) / rate);
    const bed = new Float32Array(frames + overlap);
    const p1 = rand() * TAU;
    const p2 = rand() * TAU;
    let s = 9001; // 흐름 잡음은 지역 변수 선형 합동(가장 빠르다)
    let l1 = 0;
    let l2 = 0;
    let high = 0;
    let last = 0;
    let swell = 1;
    let energy = 0;
    for (let i = 0; i < bed.length; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      l1 += (s / 2147483648 - l1) * smooth;
      l2 += (l1 - l2) * smooth;
      high = keep * (high + l2 - last);
      last = l2;
      if ((i & 63) === 0) swell = 0.72 + 0.16 * Math.sin((TAU * 2 * i) / frames + p1) + 0.12 * Math.sin((TAU * 5 * i) / frames + p2);
      bed[i] = high * swell;
      if (i < frames) energy += bed[i] * bed[i];
    }
    const unit = 1 / Math.sqrt(energy / frames); // 흐름 RMS 1 기준으로 거품·물결 크기를 정한다
    // 2) 거품: 초당 약 1.6무리, 무리마다 1~4개. 큰 거품일수록 낮고 길다(420~1500Hz, 살아 있는 동안 음높이가 오른다).
    const events = [];
    let extra = 0;
    const add = (at, wave, pan) => {
      let sum = 0;
      for (let j = 0; j < wave.length; j++) sum += wave[j] * wave[j];
      extra += sum; // 등전력 팬이라 좌우를 합친 에너지는 파형 에너지와 같다
      events.push([Math.round(at * rate), wave, Math.cos(((pan + 1) * Math.PI) / 4), Math.sin(((pan + 1) * Math.PI) / 4)]);
    };
    const bubble = (f0, amp) => {
      const tau = 0.003 + 5 / f0;
      const wave = new Float32Array(Math.round(tau * 5 * rate));
      const fall = Math.exp(-1 / (tau * rate));
      const rise = 0.0015 * rate;
      let env = 1;
      let phase = 0;
      for (let j = 0; j < wave.length; j++) {
        phase += (TAU * f0 * (1 + (0.9 * j) / wave.length)) / rate;
        wave[j] = Math.sin(phase) * (j < rise ? j / rise : 1) * env * amp;
        env *= fall;
      }
      return wave;
    };
    for (let t = rand() * 0.3; t < seconds; t += -Math.log(1 - rand() * 0.98) / 1.6) {
      const pan = (rand() * 2 - 1) * 0.65;
      const count = 1 + Math.floor(rand() * rand() * 4);
      for (let b = 0, at = t; b < count; b++, at += 0.015 + rand() * 0.05) {
        const f0 = 420 * (1500 / 420) ** rand();
        add(at, bubble(f0, (1 + rand()) * Math.sqrt(600 / f0)), pan + (rand() - 0.5) * 0.2);
      }
    }
    // 3) 갯바위에 찰랑이는 물결: 공명 띠(300~520Hz)가 오르내리는 잡음, 0.55~0.8초. 고리 안 네 번, 자리를 바꿔 가며.
    const lap = (at, dur, f0, f1, pan) => {
      const wave = new Float32Array(Math.round(dur * rate));
      const r = 0.985;
      const peakAt = Math.round(wave.length * 0.35);
      const fall = Math.exp(-5 / wave.length);
      let y1 = 0;
      let y2 = 0;
      let c = 0;
      let env = 1;
      let sum = 0;
      for (let j = 0; j < wave.length; j++) {
        if ((j & 15) === 0) c = 2 * r * Math.cos((TAU * f0 * (f1 / f0) ** (j / wave.length)) / rate);
        const y = (1 - r) * (rand() * 2 - 1) + c * y1 - r * r * y2;
        y2 = y1;
        y1 = y;
        let shape = env;
        if (j < peakAt) {
          const k = j / peakAt;
          shape = k * k * (3 - 2 * k); // 부드럽게 차오름
        } else {
          env *= fall;
        }
        wave[j] = y * shape;
        sum += wave[j] * wave[j];
      }
      const scale = 0.9 / Math.sqrt(sum / wave.length);
      for (let j = 0; j < wave.length; j++) wave[j] *= scale;
      add(at, wave, pan);
    };
    [[0.9, 0.7, 320, 520, -0.45], [3.5, 0.55, 460, 330, 0.5], [5.7, 0.8, 300, 470, 0.15], [8.2, 0.6, 420, 300, -0.2]]
      .forEach(([at, dur, f0, f1, pan]) => lap(at, dur, f0, f1, pan));
    // 4) 한 번에 쓰기: 흐름(이음매 교차, 오른쪽은 반 바퀴 어긋남) + 거품·물결, 전체 RMS 0.1.
    const scale = 0.1 / Math.sqrt((2 * frames + extra) / (2 * frames));
    const buffer = ctx.createBuffer(2, frames, rate);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    const gain = unit * scale;
    for (let i = 0; i < frames; i++) {
      left[i] = (i < overlap ? bed[i] * Math.sqrt(i / overlap) + bed[frames + i] * Math.sqrt(1 - i / overlap) : bed[i]) * gain;
    }
    const half = frames >> 1;
    for (let i = 0; i < frames; i++) right[i] = left[i < half ? i + half : i - half];
    for (const [start, wave, gl, gr] of events) {
      for (let j = 0; j < wave.length; j++) {
        const k = (start + j) % frames;
        left[k] += wave[j] * gl * scale;
        right[k] += wave[j] * gr * scale;
      }
    }
    waterBuffer = buffer;
    return buffer;
  }

  // 물소리 켜고 끄기(fade초에 걸쳐). 끌 때는 0까지 내린 뒤 멈춘다. 끄는 도중 다시 켜면 새 루프가 겹쳐 들어온다(교차).
  function setWater(on, fade = 1.5) {
    if (!ctx) return;
    const target = on ? (AUDIO_WATER_LEVEL[musicTarget()] ?? AUDIO_WATER_LEVEL[wanted] ?? AUDIO_WATER_LEVEL.rest) * (AUDIO_TIDE_LEVEL[tideAt] || 1) : 0;
    if (on && !water) {
      const source = ctx.createBufferSource();
      source.buffer = waterLoop();
      source.loop = true;
      const gain = ctx.createGain();
      source.connect(gain);
      gain.connect(ambBus);
      water = { source, gain, lane: lane(gain.gain, 0), target: 0 };
      source.start(ctx.currentTime, Math.random() * 9);
    }
    if (!water || water.target === target) return;
    water.target = target;
    glide(water.lane, [[fade, target]]);
    if (!on) {
      const old = water;
      water = null;
      try { old.source.stop(ctx.currentTime + fade + 0.05); } catch { /* 이미 멈춤 */ }
      later(() => { try { old.source.disconnect(); old.gain.disconnect(); } catch { /* 이미 끊김 */ } }, (fade + 0.3) * 1000);
    }
  }

  // v0.34 뱃전에 갈라지는 물: main.js가 배에 탄 동안 매 프레임 빠르기(0~1)를 넘긴다. 부르지 않으면(멈춤 · 카드 창 · 판 끝) 스스로 잦아든다.
  let bow = null; // { source, gain, filter, at }
  function setBow(k) {
    if (!ctx || !(k > 0) && !bow) return;
    const now = ctx.currentTime;
    if (!bow) {
      const source = ctx.createBufferSource();
      source.buffer = waterLoop();
      source.loop = true;
      source.playbackRate.value = 1.7;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 500;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(ambBus);
      source.start(now, Math.random() * 9);
      bow = { source, gain, filter, at: -1 };
    }
    if (now - bow.at < 0.1) return;
    bow.at = now;
    const v = Math.max(0, Math.min(1.4, k));
    bow.gain.gain.cancelScheduledValues(now);
    bow.gain.gain.setTargetAtTime(0.5 * v * v, now, 0.16);
    bow.gain.gain.setTargetAtTime(0, now + 0.4, 0.25);
    bow.filter.frequency.cancelScheduledValues(now);
    bow.filter.frequency.setTargetAtTime(420 + 2300 * v, now, 0.2);
  }
  function stopBow() {
    if (!bow) return;
    const old = bow;
    bow = null;
    try { old.gain.gain.cancelScheduledValues(ctx.currentTime); old.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.12); old.source.stop(ctx.currentTime + 0.7); } catch { /* 이미 멈춤 */ }
    later(() => { try { old.source.disconnect(); old.filter.disconnect(); old.gain.disconnect(); } catch { /* 이미 끊김 */ } }, 1000);
  }

  // 쿨다운 문. 통과한 이름과 그 전 시각을 기억해 두었다가, 그 소리가 음성을 하나도 얻지 못하면(예산이 가득) play()가 쿨다운을 되돌린다.
  // 그래야 잦은 소리끼리 같은 순서로 부딪쳐도 늘 뒤에 오는 소리만 굶지 않고, 자리가 나는 다음 사건에서 차례를 얻는다.
  let granted = 0; // 지금까지 얻은 음성 수
  let gate = null; // { key, prev }
  // 굶은 소리: 0.4초 넘게 한 번도 소리를 내지 못한 소리는 같은 우선순위에서 곧 끝날 음성 하나를 넘겨받을 수 있다(20ms 페이드, 딸깍 없음).
  // 잦은 소리(우선순위 0)가 예산을 가득 채운 판에서도 종류마다 차례가 돌아온다. 더 높은 우선순위 음성은 건드리지 않는다.
  let hungry = false;
  const lastSounded = new Map();
  function canPlay(name, cooldownMs) {
    const now = clock();
    const prev = lastPlayed.get(name) ?? -1e9;
    if (now - prev < cooldownMs) return false;
    lastPlayed.set(name, now);
    gate = { key: name, prev };
    return true;
  }

  // 음성 예약: 우선순위 예산을 넘으면 더 낮은 우선순위 음성을 빼앗고(빠르게 페이드), 없으면 거절한다.
  // onended에 기대지 않고 끝 시각으로 센다(멈춘 컨텍스트에서도 정확). 전체 상한은 가장 높은 예산(44)이다.
  function voiceCount() {
    const now = ctx.currentTime;
    if (live.length && live.some(entry => entry.end <= now)) live = live.filter(entry => entry.end > now);
    return live.length;
  }
  function silence(voice) {
    if (!voice) return;
    const now = ctx.currentTime;
    try {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), now);
      voice.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
      voice.osc.stop(now + 0.03);
    } catch { /* 이미 끝남 */ }
    for (const lfo of voice.lfos || []) {
      try { lfo.stop(now + 0.03); } catch { /* 이미 끝남 */ }
    }
    // 걷어 낸 음성은 예산에서도 바로 뺀다(원래 끝 시각까지 자리를 차지하지 않게).
    if (voice.slot) voice.slot.end = Math.min(voice.slot.end, now + 0.03);
  }
  function reserve(pri, end) {
    if (voiceCount() >= AUDIO_VOICE_BUDGET[pri]) {
      let victim = -1;
      for (let i = 0; i < live.length; i++) {
        if (live[i].pri < pri && (victim < 0 || live[i].pri < live[victim].pri || (live[i].pri === live[victim].pri && live[i].end < live[victim].end))) victim = i;
      }
      if (victim < 0 && hungry) {
        for (let i = 0; i < live.length; i++) if (live[i].pri === pri && (victim < 0 || live[i].end < live[victim].end)) victim = i;
      }
      if (victim < 0) {
        dropped++;
        return null;
      }
      silence(live[victim].voice);
      live.splice(victim, 1);
      stolen++;
    }
    const entry = { end, pri, voice: null };
    live.push(entry);
    peakVoices = Math.max(peakVoices, live.length);
    granted++;
    return entry;
  }

  // ── 합성 기본기 ──
  const clampPan = value => Math.max(-1, Math.min(1, value || 0));
  // 소리 하나의 출력 끝단. 팬이 있으면 StereoPanner를 거친다(옛 iOS처럼 없으면 가운데).
  // panTo는 소리 길이 동안 그쪽으로 옮겨 가고, spin {rate, depth}는 LFO로 좌우를 돈다(소용돌이).
  function output(gain, at, end, lfos, pan, panTo, spin) {
    if ((pan || panTo !== null || spin) && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(clampPan(pan), at);
      if (panTo !== null) panner.pan.linearRampToValueAtTime(clampPan(panTo), end);
      if (spin) {
        const lfo = ctx.createOscillator();
        const depth = ctx.createGain();
        lfo.frequency.value = spin.rate;
        depth.gain.value = spin.depth;
        lfo.connect(depth);
        depth.connect(panner.pan);
        lfo.start(at);
        lfo.stop(end);
        lfos.push(lfo);
      }
      gain.connect(panner);
      panner.connect(sfxBus);
    } else {
      gain.connect(sfxBus);
    }
  }

  // 'pluck': 빠른 상승 뒤 감쇠, 'swell': attack을 길게(예고음). hold는 정점을 그만큼 유지한 뒤 감쇠(패드·뱃고동).
  // bend [[초, Hz], ...]는 여러 점을 지나는 음높이 곡선이다. 있으면 to 대신 쓴다.
  function tone({ freq = 440, to = null, bend = null, type = 'sine', dur = 0.12, vol = 0.15, attack = 0.004, hold = 0, delay = 0, detune = 0, filter = null, vib = null, pan = 0, panTo = null, spin = null, pri = 1 }) {
    if (!ctx || !sfxOn) return null;
    const at = ctx.currentTime + delay;
    const end = at + dur + 0.03;
    const slot = reserve(pri, end);
    if (!slot) return null;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    // 예약 전 기본값(1)을 0으로: 늦게 시작하는 음은 시작 시각이 샘플 사이에 떨어지면 첫 샘플이 음량 예약보다 한 프레임 먼저 나와
    // 음량 1로 '딱' 하고 새어 나올 수 있었다(실제 Chromium 오프라인 렌더에서 0.9 크기의 1샘플 튐 확인).
    gain.gain.value = 0;
    osc.type = type;
    osc.detune.value = detune;
    osc.frequency.setValueAtTime(freq, at);
    if (bend) for (const [time, value] of bend) osc.frequency.exponentialRampToValueAtTime(Math.max(20, value), at + Math.min(time, dur));
    else if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + dur);
    const peak = Math.max(0.0002, vol);
    const rise = Math.min(attack, dur * 0.9);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + rise);
    if (hold > 0) gain.gain.setValueAtTime(peak, at + Math.min(dur * 0.95, rise + hold));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    let node = osc;
    if (filter) {
      const biquad = ctx.createBiquadFilter();
      biquad.type = filter.type || 'lowpass';
      biquad.frequency.setValueAtTime(filter.freq || 2000, at);
      if (filter.to) biquad.frequency.exponentialRampToValueAtTime(Math.max(30, filter.to), at + dur);
      biquad.Q.value = filter.q || 0.8;
      node.connect(biquad);
      node = biquad;
    }
    const lfos = [];
    if (vib) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = vib.rate;
      depth.gain.value = vib.depth;
      lfo.connect(depth);
      depth.connect(osc.frequency);
      lfo.start(at);
      lfo.stop(end);
      lfos.push(lfo);
    }
    node.connect(gain);
    output(gain, at, end, lfos, pan, panTo, spin);
    osc.start(at);
    osc.stop(end);
    slot.voice = { osc, gain, lfos, end, slot };
    return slot.voice;
  }

  // 걸러진 잡음. wobble {rate, depth}는 필터 주파수를 LFO로 흔든다(소용돌이의 휘도는 바람).
  // trem {rate, depth}는 음량을 LFO로 떨게 한다(깃털 털기 '부르르', 물 내뿜기 '푸').
  function hiss({ dur = 0.1, vol = 0.12, type = 'bandpass', freq = 1800, to = null, q = 0.9, delay = 0, attack = 0.003, pan = 0, panTo = null, spin = null, wobble = null, trem = null, pri = 1 }) {
    if (!ctx || !sfxOn) return null;
    const at = ctx.currentTime + delay;
    const end = at + dur + 0.03;
    const slot = reserve(pri, end);
    if (!slot) return null;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    // 2초 잡음을 되감아 쓴다. 되감지 않으면 0.8초보다 긴 잡음(바람·잔향 꼬리)이 시작 위치에 따라 중간에 뚝 끊길 수 있었다.
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, at);
    if (to) filter.frequency.exponentialRampToValueAtTime(Math.max(30, to), at + dur);
    filter.Q.value = q;
    const lfos = [];
    if (wobble) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = wobble.rate;
      depth.gain.value = wobble.depth;
      lfo.connect(depth);
      depth.connect(filter.frequency);
      lfo.start(at);
      lfo.stop(end);
      lfos.push(lfo);
    }
    const gain = ctx.createGain();
    gain.gain.value = 0; // 늦게 시작하는 잡음의 첫 샘플이 음량 예약보다 먼저 새지 않게(tone과 같은 이유)
    const rise = Math.min(attack, dur * 0.9);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), at + rise);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    source.connect(filter);
    let node = filter;
    if (trem) {
      // 기본 음량 1-depth/2에 ±depth/2 흔들림을 더해 [1-depth, 1] 사이를 오간다.
      const shake = ctx.createGain();
      shake.gain.value = 1 - trem.depth / 2;
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = trem.rate;
      depth.gain.value = trem.depth / 2;
      lfo.connect(depth);
      depth.connect(shake.gain);
      lfo.start(at);
      lfo.stop(end);
      lfos.push(lfo);
      filter.connect(shake);
      node = shake;
    }
    node.connect(gain);
    output(gain, at, end, lfos, pan, panTo, spin);
    source.start(at, Math.random() * 1.2);
    source.stop(end);
    slot.voice = { osc: source, gain, lfos, end, slot };
    return slot.voice;
  }

  // 큰 순간에 음악을 잠깐 낮춘다. 이미 더 깊게 낮춘 중이면 얕은 요청은 무시한다(겹친 낮춤이 음악을 튀게 하지 않도록).
  // 같거나 더 깊은 요청은 깊이를 바꾸되 끝은 더 늦은 쪽을 지킨다(금빛 종 바로 뒤 폭발이 종의 낮춤을 일찍 끝내지 않게).
  function duck(amount = 0.45, duration = 0.5) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const active = now < duckUntil;
    if (active && amount < duckDepth) return;
    const until = Math.max(now + duration, active ? duckUntil : 0);
    const span = until - now;
    duckDepth = amount;
    duckUntil = until;
    duckGain.gain.cancelScheduledValues(now);
    duckGain.gain.setValueAtTime(duckGain.gain.value, now);
    duckGain.gain.linearRampToValueAtTime(1 - amount, now + 0.05);
    duckGain.gain.setValueAtTime(1 - amount, now + Math.max(0.05, span * 0.45));
    duckGain.gain.linearRampToValueAtTime(1, until);
  }

  function stopHorn() {
    if (!horn || !ctx) return;
    for (const voice of horn) silence(voice);
    horn = null;
  }


  const vary = (value, spread = 0.04) => value * (1 + (Math.random() - 0.5) * spread * 2);
  const noteHz = semitones => 523.25 * 2 ** (semitones / 12); // 0 = C5
  const penta = step => AUDIO_PENTA[Math.max(0, Math.min(AUDIO_PENTA.length - 1, step))];
  const bell = (semi, vol, delay = 0, dur = 0.5, pri = 2, pan = 0) => {
    tone({ freq: noteHz(semi), type: 'triangle', dur, vol, delay, pri, pan });
    tone({ freq: noteHz(semi + 12), type: 'sine', dur: dur * 0.7, vol: vol * 0.35, delay: delay + 0.005, pri, pan });
  };
  const thump = (from, to, vol, dur, delay = 0, pri = 2) => tone({ freq: from, to, type: 'sine', dur, vol, attack: 0.004, delay, pri });
  const drum = (vol, delay, pri = 2) => {
    thump(vary(118, 0.03), 52, vol, 0.42, delay, pri);
    hiss({ dur: 0.09, vol: vol * 0.35, type: 'lowpass', freq: 700, to: 160, delay, pri });
  };
  // 오르골: 사인 기음 + 아주 짧은 높은 비배음(빗살 '틱'). 보리의 손주들 사건의 목소리.
  const musicBox = (semi, vol, delay = 0, pan = 0, pri = 2) => {
    tone({ freq: noteHz(semi), type: 'sine', dur: 0.8, vol, attack: 0.003, delay, pan, pri });
    tone({ freq: noteHz(semi) * 5.95, type: 'sine', dur: 0.05, vol: vol * 0.22, delay, pan, pri });
  };
  // 장날 북. 'low'(둥): 음높이가 떨어지는 낮은 북, 'high'(딱): 채로 친 높은 면.
  const festDrum = (kind, delay, pan = 0, accent = 1) => {
    if (kind === 'low') {
      tone({ freq: vary(150, 0.03), to: 62, type: 'sine', dur: 0.34, vol: 0.2 * accent, attack: 0.003, delay, pan, pri: 2 });
      hiss({ dur: 0.06, vol: 0.05 * accent, type: 'lowpass', freq: 900, to: 250, delay, pan, pri: 2 });
    } else {
      tone({ freq: vary(360, 0.03), to: 300, type: 'triangle', dur: 0.1, vol: 0.09 * accent, attack: 0.002, delay, pan, pri: 2 });
      hiss({ dur: 0.035, vol: 0.045 * accent, type: 'bandpass', freq: 2200, q: 1.4, delay, pan, pri: 2 });
    }
  };
  // 악사 랑의 피리: 비브라토 있는 삼각파. 마지막 음은 조금 길게 끈다.
  const flute = (notes, delay, step, vol = 0.045, pan = 0) => notes.forEach((semi, i) => {
    const last = i === notes.length - 1;
    tone({ freq: noteHz(semi), type: 'triangle', dur: last ? 0.5 : step * 1.2, vol, attack: 0.025, hold: last ? 0.15 : 0, delay: delay + i * step, vib: { rate: 5.5, depth: noteHz(semi) * 0.006 }, pan, pri: 2 });
  });
  // 등대 예고 틱: 짧은 나무 실로폰 같은 '똑'(기음 + 빨리 사라지는 비배음).
  const woodTick = (semi, vol, delay = 0) => {
    tone({ freq: noteHz(semi), type: 'sine', dur: 0.08, vol, attack: 0.002, delay, pri: 2 });
    tone({ freq: noteHz(semi) * 2.42, type: 'sine', dur: 0.03, vol: vol * 0.45, attack: 0.001, delay, pri: 2 });
  };
  // 사건 위치가 피오의 왼쪽인지 오른쪽인지(-0.7~0.7). 위치를 모르면 0.
  const sidePan = (detail, listenerX) => (Number.isFinite(listenerX) && Number.isFinite(detail?.x)
    ? Math.max(-0.7, Math.min(0.7, (detail.x - listenerX) / 400)) : 0);

  // ── 날개 · 물 · 나무 소리 재료 ──
  // 날갯짓 한 번: 낮게 거른 바람이 '훅' 부풀었다 사라진다. bright가 클수록 가깝고 밝다.
  const flap = (delay, vol, pan = 0, bright = 1, pri = 2) =>
    hiss({ dur: 0.26, vol, type: 'lowpass', freq: 1100 * bright, to: 260, q: 0.9, attack: 0.05, delay, pan, pri });
  // 물방울 '퐁': 위로 휘며 빨리 사라지는 사인(작은 거품). 차갑게 높지 않은 700~1300Hz.
  const plip = (delay, vol, pan = 0, base = 900, pri = 2) =>
    tone({ freq: vary(base, 0.12), to: base * 1.7, type: 'sine', dur: 0.07, vol, attack: 0.002, delay, pan, pri });
  // 속이 빈 나무 '똑': 낮은 삼각파 + 빨리 사라지는 2.7배 부분음.
  const knock = (delay, freq, vol, pan = 0, pri = 2) => {
    tone({ freq, to: freq * 0.95, type: 'triangle', dur: 0.15, vol, attack: 0.002, delay, pan, pri });
    tone({ freq: freq * 2.7, type: 'sine', dur: 0.04, vol: vol * 0.3, attack: 0.001, delay, pan, pri });
  };
  // 밧줄 삐걱: 아주 낮은 톱니(초당 40~90번 '걸렸다 미끄러짐')를 나무 울림 대역으로 거른다. 빨라지면 팽팽해지고, 느려지면 풀린다.
  const creak = (delay, from, to, dur, vol, pan = 0, pri = 2) =>
    tone({ freq: from, to, type: 'sawtooth', dur, vol, attack: dur * 0.25, delay, filter: { type: 'bandpass', freq: 950, to: to > from ? 1250 : 800, q: 5 }, pan, pri });
  // 너울의 뱃고동: 새벽 예고와 같은 C3+G3 열린 5도(따뜻하게, 무섭지 않게). echo면 물 건너 메아리가 작고 어둡게 돌아온다.
  function boatHorn(delay, { dur = 1.5, vol = 0.04, pan = 0.35, echo = true, pri = 2 } = {}) {
    [[-24, -5, 1], [-24, 5, 0.7], [-17, -4, 0.8], [-17, 6, 0.56]].forEach(([semi, detune, share]) =>
      tone({ freq: noteHz(semi), type: 'sawtooth', detune, dur, vol: vol * share, attack: 0.18, hold: dur * 0.47, delay, filter: { freq: 650, q: 0.7 }, vib: { rate: 0.7, depth: 0.6 }, pan, pri }));
    if (!echo) return;
    [[-24, 0.36], [-17, 0.28]].forEach(([semi, share]) =>
      tone({ freq: noteHz(semi), type: 'sawtooth', dur: dur * 0.8, vol: vol * share, attack: 0.2, hold: dur * 0.2, delay: delay + 0.45, filter: { freq: 380 }, pan: Math.max(-0.85, Math.min(0.85, pan * 1.7)), pri: 1 }));
  }
  // 등대 예고의 '한 번의 접근'. 맡기기·금빛 귀환으로 끝나고, 원이 1.2초 넘게 꺼졌다가 다시 켜지면(또는 6초 넘게 소식이 없으면) 새 접근이다.
  // 원이 가장자리에서 깜빡여도 같은 접근으로 보므로 틱과 '팅'이 되풀이되지 않는다.
  function resetApproach() {
    preview = { ticks: 0, top: -1, gold: false, at: ctx ? ctx.currentTime : 0, hiddenAt: null, lastTickAt: -1e9 };
  }
  function touchApproach(kind) {
    const now = ctx.currentTime;
    const reshown = kind === 'show' && preview.hiddenAt !== null && now - preview.hiddenAt > 1.2;
    if (reshown || now - preview.at > 6) resetApproach();
    preview.at = now;
    preview.hiddenAt = kind === 'hide' ? now : kind === 'show' ? null : preview.hiddenAt;
  }

  // 금빛 종 음원을 못 읽은 경우(file:// 등)의 대체: 같은 장3도 종 부분음을 즉석 합성한다.
  function goldBellSynth(delay, ratio = 1, level = 1) {
    const base = noteHz(-12) * ratio; // C4
    [[0.5, 0.05, 1.3], [1, 0.09, 1.0], [1.25, 0.05, 0.7], [1.5, 0.05, 0.6], [2, 0.11, 0.9], [3, 0.05, 0.45], [4, 0.045, 0.35], [6.02, 0.025, 0.2]]
      .forEach(([r, vol, dur], i) => tone({ freq: base * r, type: 'sine', dur, vol: vol * level, attack: 0.003, delay, pan: i % 2 ? 0.25 : -0.25, pri: 3 }));
    hiss({ dur: 0.9, vol: 0.02 * level, type: 'bandpass', freq: 1500, to: 5000, q: 1.2, attack: 0.25, delay, pri: 3 });
  }

  // 금빛 펼침(약 1.5초): 아래에서 위로 쓸려 오르는 반짝임과 따뜻한 화음이 부풀었다가 높은 종으로 맺는다. 금빛 카드 선택·첫 발현에 쓴다.
  function goldReveal(delay = 0) {
    hiss({ dur: 0.9, vol: 0.02, type: 'bandpass', freq: 1200, to: 6000, q: 0.9, attack: 0.6, delay, pri: 2 });
    [0, 2, 4, 7, 9, 12, 14, 16, 19].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.35, vol: 0.022, delay: delay + 0.045 * i, pan: -0.5 + i * 0.12, pri: 2 }));
    [-19, -12, -8, -5].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 1.4, vol: 0.03, attack: 0.25, hold: 0.3, delay: delay + 0.02 * i, filter: { freq: 1600 }, pri: 2 }));
    bell(24, 0.04, delay + 0.45, 1.0, 2);
  }

  // 금빛 카드 첫 발현의 고유 동기. 공통 펼침 위에 얹혀 카드마다 다른 소리 정체성을 준다.
  const EVOLVE_MOTIFS = {
    // 별가루 부채: 네 갈래 별 파편이 왼쪽에서 오른쪽으로 부채처럼 퍼진다
    split: d => [19, 21, 24, 26].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.28, vol: 0.03, delay: d + i * 0.05, pan: -0.6 + i * 0.4, pri: 2 })),
    // 불꼬리 혜성: 따뜻한 바람이 왼쪽에서 오른쪽으로 쓸고, 작은 불티가 튄다
    tailLantern: d => {
      hiss({ dur: 0.6, vol: 0.05, type: 'bandpass', freq: 500, to: 2500, q: 1, attack: 0.2, delay: d, pan: -0.6, panTo: 0.6, pri: 2 });
      for (let i = 0; i < 3; i++) hiss({ dur: 0.012, vol: 0.02, type: 'highpass', freq: 3000, delay: d + 0.2 + i * 0.09, pan: 0.2 * i, pri: 2 });
      bell(19, 0.03, d + 0.35, 0.6, 2);
    },
    // 은실 그물: 은빛 종 세 개가 겹쳐 반짝인다
    knot: d => [16, 23, 28].forEach((semi, i) => {
      tone({ freq: noteHz(semi), type: 'sine', dur: 0.6, vol: 0.03, attack: 0.006, delay: d + i * 0.06, pan: (i - 1) * 0.4, pri: 2 });
      tone({ freq: noteHz(semi) * 2.76, type: 'sine', dur: 0.15, vol: 0.008, delay: d + i * 0.06, pan: (i - 1) * 0.4, pri: 2 });
    }),
    // 소용돌이 등대: 짧게 도는 바람과 낮은 울림
    echo: d => {
      hiss({ dur: 1.0, vol: 0.04, type: 'bandpass', freq: 2000, to: 500, q: 1.2, attack: 0.3, delay: d, wobble: { rate: 3.5, depth: 220 }, spin: { rate: 1.2, depth: 0.6 }, pri: 2 });
      tone({ freq: 70, to: 55, type: 'sine', dur: 0.8, vol: 0.05, attack: 0.25, delay: d, pri: 2 });
    },
    // 잔칫상(보리): 따뜻한 F장조 화음과 두 번의 부드러운 심장 박동(하트가 늘고 다 찬다)
    bread: d => {
      [-19, -15, -12, -7].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 1.0, vol: 0.035, attack: 0.08, delay: d + i * 0.03, filter: { freq: 1500 }, pri: 2 }));
      thump(80, 55, 0.12, 0.16, d + 0.05);
      thump(80, 55, 0.1, 0.16, d + 0.27);
    },
    // 쌍둥이 포(도담): 좌우 두 포성과 짧은 나팔 두 음(솔→도)
    cannon: d => {
      tone({ freq: 260, to: 130, type: 'sine', dur: 0.12, vol: 0.08, delay: d, pan: -0.5, pri: 2 });
      tone({ freq: 292, to: 146, type: 'sine', dur: 0.12, vol: 0.08, delay: d + 0.06, pan: 0.5, pri: 2 });
      tone({ freq: noteHz(-5), type: 'triangle', dur: 0.2, vol: 0.04, delay: d + 0.2, vib: { rate: 6, depth: 3 }, pri: 2 });
      tone({ freq: noteHz(0), type: 'triangle', dur: 0.5, vol: 0.045, hold: 0.15, delay: d + 0.38, vib: { rate: 6, depth: 4 }, pri: 2 });
    },
    // 합창 자장가(랑): 부드러운 '우-' 합창 화음
    lullaby: d => [-8, -5, 0].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sawtooth', detune: i % 2 ? 6 : -6, dur: 1.2, vol: 0.018, attack: 0.25, hold: 0.3, delay: d + i * 0.04, filter: { freq: 1000, q: 1.6 }, vib: { rate: 5, depth: 2 }, pan: (i - 1) * 0.3, pri: 2 })),
    // 금빛 심지: 촛불이 '화르륵' 커지고 종이 도→솔→도로 오른다
    wick: d => {
      hiss({ dur: 0.45, vol: 0.05, type: 'lowpass', freq: 400, to: 1800, attack: 0.15, delay: d, pri: 2 });
      [0, 7, 12].forEach((semi, i) => bell(semi, 0.04, d + 0.1 + i * 0.1, 0.5, 2));
    },
  };

  // 귀환 폭발: 1~3명 / 4~7명 / 8명 이상. 저음 붐 + 반짝임 + 화음. 메아리 폭발은 작고 낮춤 없음.
  // 금빛 종이 방금 울렸으면 반짝임 폭포와 맨 위 종은 비운다(종의 반짝임이 그 자리를 채운다).
  function burstSound(n, kills, echo) {
    const tier = n >= 8 ? 3 : n >= 4 ? 2 : 1;
    const s = echo ? 0.45 : 1;
    const P = echo ? 2 : 3;
    const gold = !echo && ctx.currentTime - lastGoldAt < 0.45;
    if (!echo) duck([0, 0.35, 0.55, 0.75][tier], [0, 0.6, 1.0, 1.8][tier]);
    if (tier === 1) {
      thump(72, 40, 0.34 * s, 0.45, 0, P);
      hiss({ dur: 0.25, vol: 0.1 * s, type: 'lowpass', freq: 1000, to: 200, pri: P });
      hiss({ dur: 0.4, vol: 0.03 * s, type: 'highpass', freq: 5000, delay: 0.03, pri: P });
      [-12, -8, -5, 0].forEach((semi, i) => bell(semi, 0.06 * s, 0.02 + i * 0.03, 0.6, P));
    } else if (tier === 2) {
      thump(84, 34, 0.42 * s, 0.75, 0, P);
      hiss({ dur: 0.4, vol: 0.13 * s, type: 'lowpass', freq: 1600, to: 180, pri: P });
      hiss({ dur: 0.75, vol: 0.05 * s, type: 'highpass', freq: 5500, to: 8000, delay: 0.04, pri: P });
      [-24, -17, -12, -8, -5, -1, 2].forEach((semi, i) =>
        tone({ freq: noteHz(semi), type: i < 2 ? 'sine' : 'triangle', dur: 1.1, vol: (i < 2 ? 0.09 : 0.055) * s, attack: 0.01, delay: 0.02 + i * 0.022, pri: P }));
      if (!gold) [12, 16, 19, 24].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.4, vol: 0.035 * s, delay: 0.18 + i * 0.05, pri: P }));
    } else {
      // 가장 큰 폭발: 이중 붐, 넓은 잡음 파도, 3옥타브 화음, 반짝임 폭포, 마지막 높은 종.
      thump(92, 30, 0.5 * s, 1.3, 0, P);
      thump(62, 28, 0.3 * s, 1.0, 0.09, P);
      hiss({ dur: 1.1, vol: 0.16 * s, type: 'lowpass', freq: 3000, to: 160, attack: 0.01, pri: P });
      hiss({ dur: 1.5, vol: 0.06 * s, type: 'highpass', freq: 6000, to: 9000, delay: 0.05, attack: 0.2, pri: P });
      [-36, -24, -17, -12, -8, -5, 0, 4, 7].forEach((semi, i) =>
        tone({ freq: noteHz(semi), type: i < 2 ? 'sine' : 'triangle', dur: 1.9, vol: (i < 2 ? 0.1 : 0.05) * s, attack: 0.015, delay: 0.02 + i * 0.018, pri: P }));
      tone({ freq: noteHz(-12), type: 'sawtooth', detune: -8, dur: 1.8, vol: 0.03 * s, attack: 0.08, filter: { freq: 1800, to: 500 }, pri: P });
      tone({ freq: noteHz(-5), type: 'sawtooth', detune: 8, dur: 1.8, vol: 0.03 * s, attack: 0.08, filter: { freq: 1800, to: 500 }, pri: P });
      if (!gold) {
        [12, 14, 16, 19, 21, 24, 26, 28].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.45, vol: 0.035 * s, delay: 0.2 + i * 0.045, pri: P }));
        tone({ freq: noteHz(36), type: 'sine', dur: 1.6, vol: 0.03 * s, attack: 0.02, delay: 0.62, pri: P });
      }
    }
    // 끌고 온 적을 많이 쓰러뜨리면 반짝임이 더 붙는다(최대 6개).
    const extra = Math.min(6, Math.floor((kills || 0) / 3));
    for (let i = 0; i < extra; i++) tone({ freq: noteHz(penta(6 + i)), type: 'sine', dur: 0.25, vol: 0.025 * s, delay: 0.3 + i * 0.06, pri: 1 });
  }

  function roar(scale = 1, pitch = 1) {
    duck(0.5, 1.6);
    tone({ freq: 92 * pitch, to: 52 * pitch, type: 'sawtooth', dur: 1.2, vol: 0.15 * scale, attack: 0.12, filter: { freq: 650, to: 260 }, vib: { rate: 7, depth: 7 }, pri: 2 });
    tone({ freq: 138 * pitch, to: 78 * pitch, type: 'square', dur: 0.95, vol: 0.045 * scale, attack: 0.1, delay: 0.08, filter: { freq: 480 }, vib: { rate: 5.5, depth: 5 }, pri: 2 });
    hiss({ dur: 1.2, vol: 0.15 * scale, type: 'lowpass', freq: 900, to: 140, q: 0.7, attack: 0.1, pri: 2 });
    thump(48 * pitch, 30, 0.25 * scale, 0.9, 0.02);
  }

  // ── v0.19 소리 재료 ──
  // 북 굴림: 처음엔 느리게(0.22초) 시작해 점점 빨라지고 커지다가 끝에서 크게 한 번. 몰려오는 떼의 예고.
  function drumRoll(delay, dur) {
    let t = 0;
    let gap = 0.22;
    while (t < dur) {
      drum(0.12 + 0.12 * (t / dur), delay + t, 2);
      t += gap;
      gap = Math.max(0.06, gap * 0.82);
    }
    drum(0.34, delay + dur, 2);
  }
  // 뿔피리 음원을 못 읽었을 때의 대체: 낮은 톱니 두 겹이 부풀었다가 두 번째에 5도가 더해진다.
  function hornSynth(delay = 0) {
    [[0, 1.0, [-21, -14]], [1.2, 1.0, [-21, -14, -9]]].forEach(([at, dur, notes]) => notes.forEach((semi, i) =>
      tone({ freq: noteHz(semi), type: 'sawtooth', detune: i % 2 ? 6 : -6, dur, vol: 0.05 - i * 0.01, attack: 0.15, hold: dur * 0.5, delay: delay + at, filter: { freq: 900, q: 1.2 }, vib: { rate: 5, depth: 1.5 }, pri: 2 })));
    drum(0.3, delay);
    drum(0.32, delay + 1.2);
  }
  // 상자 당첨 음원을 못 읽었을 때의 대체: 따-단 두 화음 + 종 + 동전 짤랑.
  function chestSynth(delay, gold) {
    [-5, -1, 2].forEach(semi => tone({ freq: noteHz(semi), type: 'sawtooth', dur: 0.09, vol: 0.025, delay, filter: { freq: 2400 }, pri: 3 }));
    [0, 4, 7].forEach(semi => tone({ freq: noteHz(semi), type: 'sawtooth', dur: gold ? 0.9 : 0.5, vol: 0.03, attack: 0.01, delay: delay + 0.12, filter: { freq: 2600, to: 1200 }, pri: 3 }));
    [12, 16, 19, 24].forEach((semi, i) => bell(semi, 0.04, delay + 0.14 + i * 0.05, 0.5, 3));
    for (let i = 0; i < (gold ? 10 : 6); i++) tone({ freq: vary(3200, 0.2), type: 'sine', dur: 0.06, vol: 0.018, delay: delay + 0.18 + i * 0.05, pan: (Math.random() - 0.5) * 0.8, pri: 2 });
    if (gold) goldReveal(delay + 0.2);
  }
  // 랭크 도장 음원을 못 읽었을 때의 대체: 낮은 '쾅'(사인 쿵 + 종이 '탁') 뒤에 등급만큼 밝은 종.
  function rankSynth(grade, delay) {
    thump(130, 50, grade === 'D' ? 0.2 : 0.32, 0.3, delay, 3);
    hiss({ dur: 0.05, vol: 0.08, type: 'bandpass', freq: 1600, q: 0.9, delay, pri: 3 });
    const notes = { S: [0, 4, 7, 12, 16, 19, 24], A: [0, 4, 7, 12, 16], B: [5, 9, 12], C: [-5, 0], D: [4, 2, 0] }[grade];
    notes.forEach((semi, i) => bell(semi, grade === 'D' ? 0.04 : 0.055, delay + 0.12 + i * (grade === 'D' ? 0.3 : 0.07), 0.7, 3));
    if (grade === 'S') goldReveal(delay + 0.2);
  }
  // v0.19 무기 진화의 고유 동기(진화 팡파르 정점 위에 얹는다). 같은 무기라도 진화 전과 다르게 들리도록 그 무기의 소리를 크게 키운 모양.
  const WEAPON_EVOLVE_MOTIFS = {
    // 별가루 부채(빛탄): 별 파편이 왼쪽에서 오른쪽으로 부채처럼
    split: d => EVOLVE_MOTIFS.split(d),
    // 도깨비 반딧불: 반딧불이 여기저기서 반짝이다 작게 '퐁퐁' 터진다
    firefly: d => [0, 0.07, 0.15, 0.22, 0.3].forEach((t, i) => {
      tone({ freq: noteHz([19, 24, 21, 26, 28][i]), type: 'sine', dur: 0.2, vol: 0.03, delay: d + t, pan: [-0.6, 0.5, -0.2, 0.7, 0][i], pri: 2 });
      tone({ freq: vary(500, 0.1), to: 200, type: 'sine', dur: 0.08, vol: 0.04, delay: d + t + 0.04, pan: [-0.6, 0.5, -0.2, 0.7, 0][i], pri: 2 });
    }),
    // 해무리(회전 등불): 둥글게 도는 바람과 높아지는 울림
    orbit: d => {
      hiss({ dur: 1.0, vol: 0.05, type: 'bandpass', freq: 600, to: 2400, q: 1.2, attack: 0.3, delay: d, spin: { rate: 2.2, depth: 0.8 }, pri: 2 });
      tone({ freq: noteHz(-5), to: noteHz(7), type: 'triangle', dur: 0.9, vol: 0.035, attack: 0.3, delay: d, filter: { freq: 2000 }, pri: 2 });
    },
    // 유성우(별똥): 떨어지는 휘파람 셋과 먼 쿵
    meteor: d => [[0, -0.6], [0.18, 0.5], [0.33, 0]].forEach(([t, pan]) => {
      tone({ freq: 2400, to: 600, type: 'sine', dur: 0.32, vol: 0.025, delay: d + t, pan, pri: 2 });
      thump(130, 45, 0.12, 0.3, d + t + 0.3, 2);
    }),
    // 별 감기(빛실): 위로 감겨 오르는 5음 음계와 도는 반짝임
    silk: d => [0, 2, 4, 7, 9, 12, 14, 16].forEach((semi, i) => tone({ freq: noteHz(semi + 12), type: 'sine', dur: 0.3, vol: 0.026, delay: d + i * 0.045, pan: Math.sin(i * 0.9) * 0.6, pri: 2 })),
    // 불바다(불 장판): '화르륵' 번지는 불과 튀는 불티
    blaze: d => {
      hiss({ dur: 0.8, vol: 0.07, type: 'lowpass', freq: 300, to: 2200, attack: 0.25, delay: d, trem: { rate: 16, depth: 0.4 }, pri: 2 });
      for (let i = 0; i < 6; i++) hiss({ dur: 0.014, vol: 0.022, type: 'highpass', freq: vary(3400, 0.2), delay: d + 0.15 + Math.random() * 0.6, pan: (Math.random() - 0.5) * 1.2, pri: 1 });
    },
    // 눈보라(얼음 장판): 찬 바람과 유리 같은 얼음 조각
    iceField: d => {
      hiss({ dur: 0.9, vol: 0.04, type: 'highpass', freq: 4500, to: 2200, attack: 0.3, delay: d, spin: { rate: 1.5, depth: 0.6 }, pri: 2 });
      [28, 31, 33, 36].forEach((semi, i) => { tone({ freq: noteHz(semi), type: 'sine', dur: 0.25, vol: 0.022, delay: d + 0.1 + i * 0.06, pan: (i - 1.5) * 0.35, pri: 2 }); tone({ freq: noteHz(semi) * 2.76, type: 'sine', dur: 0.08, vol: 0.008, delay: d + 0.1 + i * 0.06, pri: 2 }); });
    },
    // 천둥 장판(번개 장판): '파직' + 우르릉
    zapField: d => {
      hiss({ dur: 0.08, vol: 0.12, type: 'highpass', freq: 2500, delay: d, pri: 2 });
      hiss({ dur: 0.9, vol: 0.09, type: 'lowpass', freq: 420, to: 80, attack: 0.04, delay: d + 0.04, trem: { rate: 10, depth: 0.5 }, pri: 2 });
    },
    // 불새 포탑: 쇠 '철컹' 뒤 새가 날아오르는 휘파람
    turret: d => {
      knock(d, 260, 0.1);
      tone({ freq: 1250, type: 'triangle', dur: 0.2, vol: 0.025, delay: d + 0.02, filter: { type: 'bandpass', freq: 1800, q: 4 }, pri: 2 });
      tone({ freq: noteHz(19), to: noteHz(31), type: 'sine', dur: 0.35, vol: 0.03, delay: d + 0.2, vib: { rate: 14, depth: 30 }, pri: 2 });
    },
    // 연쇄 지뢰: 펑-펑-펑 이어 터진다
    mine: d => [0, 0.12, 0.22].forEach((t, i) => { thump(150 - i * 15, 45, 0.14, 0.3, d + t, 2); hiss({ dur: 0.2, vol: 0.05, type: 'lowpass', freq: 2000, to: 300, delay: d + t, pan: (i - 1) * 0.4, pri: 2 }); }),
    // 봉화대(화염 토템): 크게 일어나는 불길과 낮은 뿔 소리
    totem: d => {
      hiss({ dur: 0.9, vol: 0.06, type: 'lowpass', freq: 250, to: 1500, attack: 0.3, delay: d, pri: 2 });
      tone({ freq: noteHz(-21), type: 'sawtooth', dur: 0.8, vol: 0.03, attack: 0.2, hold: 0.3, delay: d + 0.1, filter: { freq: 800 }, pri: 2 });
    },
    // 도깨비 허수아비: 장난스럽게 출렁이는 '뿌잉-' 두 번과 불 고리
    scarecrow: d => {
      [0, 0.25].forEach((t, i) => tone({ freq: noteHz(7 + i * 5), to: noteHz(14 + i * 5), type: 'triangle', dur: 0.22, vol: 0.035, delay: d + t, vib: { rate: 12, depth: 25 }, pri: 2 }));
      hiss({ dur: 0.6, vol: 0.05, type: 'bandpass', freq: 500, to: 1800, q: 1, attack: 0.15, delay: d + 0.3, spin: { rate: 2.5, depth: 0.7 }, pri: 2 });
    },
  };
  // 카드 고름의 종류별 꼬리(v0.19 카드 종류 cat): 무기는 칼날 '샥', 장비는 '툭', 등대는 낮은 종, 구조대는 피리 두 음, 한 번은 '퐁'.
  const CARD_FLAVOR = {
    weapon: d => {
      hiss({ dur: 0.14, vol: 0.03, type: 'bandpass', freq: 1800, to: 6000, q: 2, attack: 0.02, delay: d, pri: 2 });
      tone({ freq: noteHz(19), type: 'triangle', dur: 0.35, vol: 0.03, delay: d + 0.04, pri: 2 });
      tone({ freq: noteHz(19) * 2.76, type: 'sine', dur: 0.1, vol: 0.01, delay: d + 0.04, pri: 2 });
    },
    gear: d => {
      hiss({ dur: 0.08, vol: 0.03, type: 'lowpass', freq: 900, to: 300, delay: d, pri: 2 });
      bell(9, 0.04, d + 0.02, 0.4);
    },
    lighthouse: d => {
      bell(-12, 0.05, d, 0.9);
      tone({ freq: noteHz(7), type: 'sine', dur: 0.5, vol: 0.02, delay: d + 0.05, pri: 2 });
    },
    caravan: d => flute([12, 16], d, 0.08, 0.035),
    instant: d => {
      tone({ freq: 500, to: 900, type: 'sine', dur: 0.06, vol: 0.04, delay: d, pri: 2 });
      hiss({ dur: 0.1, vol: 0.015, type: 'highpass', freq: 5000, delay: d + 0.03, pri: 2 });
    },
  };

  // ── v0.21 소리 재료 ──
  // 징(합성, 음원이 없을 때): 낮은 부분음이 쌍으로 조금 어긋나 천천히 맥놀이하며 '우웅' 살짝 오른다(채에 천을 감은 부드러운 시작).
  function jingSynth(delay, ratio = 1, level = 1) {
    const f0 = 92 * ratio;
    [[1, 0.09, 2.6], [2.04, 0.05, 1.8], [2.71, 0.035, 1.3], [3.36, 0.022, 0.9]].forEach(([r, vol, dur]) => {
      tone({ freq: f0 * r, to: f0 * r * 1.03, type: 'sine', dur, vol: vol * level, attack: 0.015, delay, pri: 3 });
      tone({ freq: f0 * r + 1.2 * r, to: (f0 * r + 1.2 * r) * 1.03, type: 'sine', dur: dur * 0.9, vol: vol * 0.6 * level, attack: 0.015, delay, pri: 3 });
    });
    hiss({ dur: 0.08, vol: 0.05 * level, type: 'lowpass', freq: 400, delay, pri: 3 });
  }
  // 등대 종(막 사이 쉼표): 낮고 둥근 청동 종 한 번(허밍·으뜸·단3도·5도·옥타브 부분음이 저마다 다른 빠르기로 사라진다).
  // 등대 위험 경보(높고 빠른 '댕댕댕')와 달리 A3에서 느긋하게 울려 '숨 돌려'로 들리게 한다.
  function lighthouseBell(delay, level = 1) {
    const f = 220;
    return [[0.5, 0.05, 2.8], [1, 0.07, 2.4], [1.2, 0.035, 1.6], [1.5, 0.028, 1.3], [2, 0.03, 1.1]]
      .map(([r, vol, dur], i) => tone({ freq: f * r, type: 'sine', dur, vol: vol * level, attack: 0.004, delay, pan: i % 2 ? 0.15 : -0.15, pri: 3 }))
      .concat(hiss({ dur: 0.05, vol: 0.04 * level, type: 'bandpass', freq: 2400, q: 1.2, delay, pri: 3 }));
  }
  function restBellsAt(delay, strokes) {
    const voices = [];
    for (let i = 0; i < strokes; i++) voices.push(...lighthouseBell(delay + i * AUDIO_ACTS.rest.gap, i === strokes - 1 ? 0.85 : 1));
    restBells = { at: ctx.currentTime + delay, strokes, voices };
  }
  // 대장간 망치 '깡': 모루의 어긋난 쇳소리 부분음 + 망치가 닿는 짧은 딸깍과 둔한 울림.
  function anvil(delay, ratio = 1) {
    const f = 880 * ratio;
    [[1, 0.06, 0.5], [2.76, 0.035, 0.3], [5.4, 0.02, 0.16], [8.93, 0.01, 0.08]].forEach(([r, vol, dur]) => tone({ freq: f * r, type: 'sine', dur, vol, attack: 0.001, delay, pri: 3 }));
    hiss({ dur: 0.03, vol: 0.08, type: 'highpass', freq: 3000, delay, pri: 3 });
    thump(220, 120, 0.06, 0.05, delay, 3);
  }
  // 봉인 맡김 음원을 못 읽었을 때의 대체: 북·징 + 가야금처럼 쓸어 오르는 5음 + C장조 '따안' + 종.
  function sealSynth(delay) {
    drum(0.34, delay, 3);
    jingSynth(delay, 1.2, 0.7);
    [0, 2, 4, 7, 9, 12, 14, 16, 19].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.25, vol: 0.03, delay: delay + i * 0.028, pan: -0.5 + i * 0.12, pri: 3 }));
    [0, 4, 7, 12].forEach(semi => tone({ freq: noteHz(semi), type: 'sawtooth', dur: 1.0, vol: 0.026, attack: 0.02, delay: delay + 0.32, filter: { freq: 2600, to: 1100 }, pri: 3 }));
    [12, 16, 19, 24].forEach((semi, i) => bell(semi, 0.05, delay + 0.36 + i * 0.06, 0.7, 3));
  }
  // 거미 다리 '사각사각': 떨리는 높은 잡음 + 드문드문 마른 딸깍(왕거미 예고·소환·떠남).
  function skitter(delay, dur, vol, pan = 0, pri = 2) {
    hiss({ dur, vol, type: 'bandpass', freq: 3600, q: 2.2, attack: dur * 0.3, delay, trem: { rate: 28, depth: 0.85 }, pan, pri });
    for (let t = 0.05; t < dur; t += 0.16 + Math.random() * 0.1) {
      hiss({ dur: 0.02, vol: vol * 0.8, type: 'bandpass', freq: vary(2600, 0.2), q: 2, delay: delay + t, pan: clampPan(pan + (Math.random() - 0.5) * 0.4), pri: Math.min(pri, 1) });
    }
  }
  // 도깨비불 심지: 순간이동 뒤 터지기까지(기본 0.9초) 점점 빨라지며 오르는 틱 여섯과 지글거림. 같은 자리(120 안) 심지는 하나로 본다.
  // 동시에 셋까지만 낸다(틱은 미리 예약해 음성을 차지하므로). 터지거나 잡히면 endFuse가 남은 틱을 걷어 낸다.
  let fuses = []; // { x, y, end, voices }
  function startFuse(detail, pan) {
    const now = ctx.currentTime;
    fuses = fuses.filter(fuse => fuse.end > now);
    if (fuses.length >= 3) return;
    const dur = Math.max(0.4, Math.min(1.6, Number(detail?.fuse) || 0.9));
    const voices = [0.04, 0.33, 0.58, 0.76, 0.88, 0.955].map((k, i) =>
      tone({ freq: noteHz([14, 16, 19, 21, 24, 26][i]), type: 'triangle', dur: 0.05, vol: 0.03 + i * 0.005, attack: 0.002, delay: k * dur, pan, pri: 2 }));
    voices.push(hiss({ dur, vol: 0.016, type: 'bandpass', freq: 3500, to: 5000, q: 2, attack: dur * 0.6, trem: { rate: 22, depth: 0.7 }, pan, pri: 1 }));
    fuses.push({ x: detail?.x, y: detail?.y, end: now + dur, voices });
  }
  function endFuse(detail) {
    const now = ctx.currentTime;
    fuses = fuses.filter(fuse => fuse.end > now);
    let best = -1;
    let bestDistance = Infinity;
    fuses.forEach((fuse, i) => {
      const distance = Number.isFinite(detail?.x) && Number.isFinite(fuse.x) ? Math.hypot(detail.x - fuse.x, (detail.y || 0) - (fuse.y || 0)) : 0;
      if (distance < bestDistance) { best = i; bestDistance = distance; }
    });
    if (best < 0 || bestDistance > 120) return null;
    const [fuse] = fuses.splice(best, 1);
    for (const voice of fuse.voices) silence(voice);
    return fuse;
  }

  // ── v0.22 소리 재료 ──
  // 진화 변신(설계 §7): 주인공이 0.5초 빛나는 동안 떨리며 차오르는 빛, 0.5초에 고리가 퍼지는 '화악'(낮은 쿵 + 돌며 퍼지는 바람).
  // 진화 팡파르의 금관(0.45~0.9초)과 부딪지 않게 0.5초 소리는 음높이 없는 바람·울림으로만 낸다.
  function transformSynth(d = 0) {
    hiss({ dur: 0.5, vol: 0.04, type: 'bandpass', freq: 700, to: 5000, q: 1.1, attack: 0.45, delay: d, trem: { rate: 18, depth: 0.5 }, pri: 3 });
    tone({ freq: noteHz(-12), to: noteHz(0), type: 'triangle', dur: 0.5, vol: 0.026, attack: 0.4, delay: d, vib: { rate: 9, depth: 6 }, pri: 3 });
    thump(100, 45, 0.18, 0.4, d + 0.5, 3);
    hiss({ dur: 0.8, vol: 0.06, type: 'bandpass', freq: 3000, to: 900, q: 0.8, attack: 0.01, delay: d + 0.5, spin: { rate: 3, depth: 0.7 }, pri: 3 });
  }
  // 껍데기 깨짐 음원을 못 읽었을 때의 대체: 낮은 붐 + 흩어지는 유리 '찡' + 등대 종(C) + C장조 종 폭포.
  function shellSynth(delay, small = false) {
    const s = small ? 0.7 : 1;
    thump(110, 34, 0.42 * s, 0.7, delay, 3);
    hiss({ dur: 0.45, vol: 0.12 * s, type: 'highpass', freq: 3000, to: 7000, attack: 0.003, delay, pri: 3 });
    for (let i = 0; i < 9; i++) tone({ freq: vary(2400 + i * 520, 0.15), type: 'sine', dur: 0.08 + Math.random() * 0.12, vol: 0.03 * s, attack: 0.001, delay: delay + 0.01 + (i / 9) ** 1.6 * 0.5, pan: (Math.random() - 0.5) * 1.2, pri: 3 });
    goldBellSynth(delay + 0.04, 1, 0.8 * s);
    [12, 16, 19, 24, 28].forEach((semi, i) => bell(semi, 0.05 * s, delay + 0.2 + i * 0.06, 0.8, 3));
  }
  // ── v0.33 갯마을 재료: 물 · 집게 · 거품 · 문어 다리 ──
  // 물이 철썩: 낮게 거른 잡음이 부풀었다 잦아든다
  const slosh = (delay, dur, vol, pan = 0, pri = 2) =>
    hiss({ dur, vol, type: 'lowpass', freq: 1300, to: 240, q: 0.8, attack: dur * 0.2, delay, trem: { rate: 7, depth: 0.35 }, pan, pri });
  // 집게가 맞부딪는 '딱'(마른 조가비 두 장). pitch가 낮을수록 큰 집게
  const clack = (delay, vol, pitch = 1, pan = 0, pri = 2) => {
    hiss({ dur: 0.03, vol, type: 'bandpass', freq: 2300 * pitch, q: 1.6, attack: 0.001, delay, pan, pri });
    tone({ freq: 620 * pitch, to: 410 * pitch, type: 'triangle', dur: 0.08, vol: vol * 0.9, attack: 0.001, delay, pan, pri });
  };
  // 보글보글: dur초 동안 거품 n개가 점점 잦고 높게 올라온다
  const bubbles = (delay, dur, n, vol, pan = 0, base = 420, pri = 1) => {
    for (let i = 0; i < n; i++) plip(delay + dur * (1 - (1 - i / n) ** 1.7), vol * (0.6 + (0.4 * i) / n), pan + (i % 2 ? 0.18 : -0.18), base * (1 + (0.7 * i) / n), pri);
  };
  // 문어 다리가 늘어나는 젖은 소리
  const stretchy = (delay, dur, vol, pan = 0, pri = 2) =>
    tone({ freq: 70, to: 128, type: 'sawtooth', dur, vol, attack: dur * 0.7, delay, filter: { type: 'bandpass', freq: 380, to: 900, q: 3 }, vib: { rate: 8, depth: 5 }, pan, pri });
  // 가까운 번개: 찢어지는 소리 뒤로 낮은 울림
  const thunderclap = (delay, k, pan = 0, pri = 2) => {
    hiss({ dur: 0.09, vol: 0.13 * k, type: 'highpass', freq: 3600, to: 700, attack: 0.001, delay, pan, pri });
    tone({ freq: 1900, to: 140, type: 'sawtooth', dur: 0.12, vol: 0.05 * k, attack: 0.001, delay, filter: { type: 'bandpass', freq: 1800, to: 500, q: 0.9 }, pan, pri });
    thump(130, 34, 0.22 * k, 0.36, delay + 0.01, pri);
  };
  // 보스 예고(moveWarn): dur초 동안 무엇이 오는지 재료로 들린다. 끝의 '틱'은 moveWarn이 낸다
  const SHORE_WARN = {
    crabDash: (dur, pan) => { // 다리 여덟이 갯벌을 점점 빨리 딛는다
      for (let i = 0; i < 6; i++) clack(dur * (1 - (1 - i / 6) ** 1.6), 0.03 + i * 0.005, 1.5, pan + (i % 2 ? 0.15 : -0.15), 1);
      tone({ freq: 64, to: 118, type: 'sawtooth', dur, vol: 0.05, attack: dur * 0.8, filter: { freq: 320, to: 900 }, pan, pri: 2 });
    },
    clawSweep: (dur, pan) => { // 큰 집게가 벌어진다
      clack(0, 0.06, 0.75, pan);
      creak(0.03, 34, 88, dur * 0.9, 0.055, pan, 2);
    },
    claw: (dur, pan) => { // 집게를 뒤로 젖힌다
      creak(0.02, 30, 74, dur * 0.85, 0.05, pan, 2);
      tone({ freq: 240, to: 620, type: 'triangle', dur, vol: 0.022, attack: dur * 0.85, pan, pri: 2 });
    },
    bubble: (dur, pan) => { // 입에서 거품이 부글거린다
      bubbles(0, dur, 9, 0.045, pan, 520);
      hiss({ dur, vol: 0.035, type: 'bandpass', freq: 1500, to: 3200, q: 1.2, attack: dur * 0.7, trem: { rate: 18, depth: 0.7 }, pan, pri: 2 });
    },
    armRise: (dur, pan) => { // 뻘 밑에서 거품이 올라온다
      bubbles(0, dur * 0.9, 7, 0.05, pan, 300);
      stretchy(0, dur, 0.04, pan);
    },
    armSlap: (dur, pan) => {
      stretchy(0, dur, 0.06, pan);
      slosh(0, 0.5, 0.05, pan, 1);
    },
    armFan: dur => {
      stretchy(0, dur, 0.05, -0.3);
      stretchy(0.04, dur, 0.05, 0.3);
      hiss({ dur, vol: 0.04, type: 'bandpass', freq: 260, to: 900, q: 1.1, attack: dur * 0.85, trem: { rate: 9, depth: 0.5 }, pri: 2 });
    },
    ambush: (dur, pan) => { // 발밑이 끓는다
      bubbles(0, dur, 11, 0.06, pan, 240, 2);
      tone({ freq: 36, to: 72, type: 'sawtooth', dur, vol: 0.07, attack: dur * 0.8, filter: { freq: 200, to: 560 }, pan, pri: 3 });
    },
    imugiPass: (dur, pan) => { // 먼 데서 물이 갈라지며 다가온다
      hiss({ dur: dur + 0.2, vol: 0.13, type: 'lowpass', freq: 140, to: 760, q: 0.8, attack: dur * 0.95, pan, pri: 3 });
      tone({ freq: 34, to: 66, type: 'sawtooth', dur, vol: 0.07, attack: dur * 0.85, filter: { freq: 160, to: 420 }, pan, pri: 3 });
    },
    wrap: dur => { // 긴 몸이 둘레를 감으며 비늘이 쓸린다
      hiss({ dur, vol: 0.06, type: 'bandpass', freq: 900, to: 2300, q: 1.3, attack: dur * 0.6, trem: { rate: 21, depth: 0.75 }, pan: -0.6, panTo: 0.6, pri: 2 });
      creak(0.05, 26, 60, dur * 0.9, 0.05, 0, 2);
    },
    bolt: (dur, pan) => { // 하늘이 지직거린다
      tone({ freq: 118, to: 236, type: 'sawtooth', dur, vol: 0.03, attack: dur * 0.8, filter: { type: 'highpass', freq: 900 }, pan, pri: 2 });
      for (let i = 0; i < 7; i++) hiss({ dur: 0.018, vol: 0.035 + i * 0.005, type: 'highpass', freq: 4200, delay: dur * (1 - (1 - i / 7) ** 1.8), pan: (i % 2 ? 1 : -1) * 0.3, pri: 1 });
    },
    spout: (dur, pan) => { // 땅 밑에서 물이 차오른다
      hiss({ dur, vol: 0.07, type: 'bandpass', freq: 240, to: 1500, q: 1.1, attack: dur * 0.85, pan, pri: 2 });
      bubbles(0, dur, 7, 0.04, pan, 360);
    },
    beam: (dur, pan) => { // 여의주가 달아오른다
      for (const [semi, detune] of [[-5, 0], [2, 6]]) tone({ freq: noteHz(semi), to: noteHz(semi + 12), type: 'triangle', dur, vol: 0.026, attack: dur * 0.85, detune, vib: { rate: 12, depth: 9 }, pan, pri: 2 });
    },
  };
  SHORE_WARN.armClock = SHORE_WARN.armFan;
  SHORE_WARN.armWhirl = SHORE_WARN.armFan;
  // 다리가 갯벌을 내리친 순간
  const armSplat = pan => {
    thump(105, 36, 0.3, 0.34, 0, 2);
    slosh(0, 0.4, 0.12, pan);
    hiss({ dur: 0.06, vol: 0.08, type: 'bandpass', freq: 900, to: 400, attack: 0.001, pan, pri: 2 });
  };
  const SHORE_GO = {
    crabDash: pan => {
      thump(120, 48, 0.2, 0.3, 0, 2);
      for (let i = 0; i < 7; i++) clack(i * 0.055, 0.045 - i * 0.003, vary(1.4, 0.1), pan + (i % 2 ? 0.12 : -0.12), 1);
      hiss({ dur: 0.5, vol: 0.09, type: 'lowpass', freq: 1500, to: 300, attack: 0.02, pan, panTo: -pan, pri: 2 });
    },
    clawSweep: pan => { // 부웅 휘두르고 끝에서 '딱'
      hiss({ dur: 0.3, vol: 0.13, type: 'bandpass', freq: 500, to: 3000, q: 0.9, attack: 0.06, pan, panTo: -pan, pri: 3 });
      clack(0.15, 0.11, 0.62, pan, 3);
      thump(110, 40, 0.24, 0.3, 0.06, 2);
    },
    claw: pan => { // 던진 집게가 돌며 난다
      hiss({ dur: 1, vol: 0.11, type: 'bandpass', freq: 420, to: 1700, attack: 0.15, trem: { rate: 9, depth: 0.6 }, pan, panTo: -pan, pri: 2 });
      thump(150, 60, 0.16, 0.25, 0, 2);
    },
    armSlap: armSplat,
    armFan: armSplat,
    armClock: armSplat,
    armWhirl: () => hiss({ dur: 1.6, vol: 0.09, type: 'bandpass', freq: 300, to: 700, attack: 0.4, trem: { rate: 5, depth: 0.6 }, pan: -0.6, panTo: 0.6, pri: 2 }),
    bubble: pan => [0, 0.05, 0.11].forEach(d => plip(d, 0.045, pan, 700, 1)),
    imugiPass: pan => { // 큰 몸이 갯벌을 가르고 지나간다
      thump(58, 26, 0.45, 1.1, 0, 3);
      hiss({ dur: 1.3, vol: 0.2, type: 'lowpass', freq: 1300, to: 200, q: 0.8, attack: 0.12, trem: { rate: 12, depth: 0.4 }, pan, panTo: -pan, pri: 3 });
    },
    spout: pan => slosh(0, 1.2, 0.09, pan),
    beam: pan => {
      tone({ freq: noteHz(19), to: noteHz(14), type: 'sawtooth', dur: 0.5, vol: 0.035, attack: 0.004, filter: { type: 'bandpass', freq: 2600, to: 1500, q: 1.4 }, pan, pri: 2 });
      hiss({ dur: 0.4, vol: 0.09, type: 'highpass', freq: 2400, to: 900, attack: 0.002, pan, pri: 2 });
      thump(140, 44, 0.2, 0.3, 0, 2);
    },
  };
  // 막 보스(껍데기가 셋)와 작은 포획자(우두머리, 껍데기 하나)를 가른다. 모르는 종류는 막 보스로 본다(절정을 줄이지 않게).
  const ACT_BOSS_KINDS = new Set(['kingBurr', 'queenSpider', 'beetle', 'kingCrab', 'kingOcto', 'imugi']);

  // 사운드 이름 → 합성. detail은 사건 객체(인원수·콤보·예고 길이 등), listenerX는 피오의 x(방향이 있는 사건만 쓴다).
  const SOUNDS = {
    ui: () => tone({ freq: 660, to: 880, type: 'triangle', dur: 0.07, vol: 0.08, pri: 2 }),
    // 이야기 말풍선: 말하는 사람마다 높이가 다른 짧은 세 마디(누리가 가장 높고 도담이 가장 낮다)
    storyLine: detail => {
      const base = { nuri: 840, pio: 690, daol: 560, dodam: 390 }[detail?.who] || 600;
      [0, 3, -2].forEach((semi, i) => tone({ freq: vary(base * 2 ** (semi / 12), 0.03), to: base * 2 ** ((semi - 1.5) / 12), type: 'triangle', dur: 0.055, vol: 0.055, delay: i * 0.072, pri: 1 }));
    },
    // 발사(초당 5회): 거의 안 들리는 숨결 같은 '픽'. 리듬감만 준다.
    shoot: () => {
      if (!canPlay('shoot', 110)) return;
      tone({ freq: vary(1500, 0.08), to: 900, type: 'sine', dur: 0.035, vol: 0.016, pri: 0 });
    },
    // v0.30 맞는 소리: 스치는 숨소리뿐이라 때린 느낌이 없었다(오너 테스트 #9). 짧은 '퍽'(낮은 북 + 마른 소리)
    hit: () => {
      if (!canPlay('hit', 62)) return;
      thump(vary(215, 0.12), 88, 0.085, 0.06, 0, 0);
      hiss({ dur: 0.036, vol: 0.06, type: 'bandpass', freq: vary(2500, 0.14), to: 900, q: 0.9, pri: 0 });
    },
    // 처치: 콤보가 오를수록 펜타토닉으로 한 칸씩 올라간다. 13콤보 이상은 맨 위 세 음을 오간다.
    kill: detail => {
      if (!canPlay('kill', 40)) return;
      const combo = Math.max(1, detail?.combo || 1);
      const step = combo <= 13 ? combo - 1 : 10 + (combo % 3);
      const f = noteHz(penta(step) - 12);
      tone({ freq: f, to: f * 0.94, type: 'triangle', dur: 0.11, vol: 0.06, delay: 0.02, pri: 0 });
      // v0.30 터지는 몸: 아래로 뚝 떨어지는 '펑'이 먼저, 음은 그 위에 얹힌다
      thump(vary(260, 0.1), 62, 0.13, 0.09, 0, 0);
      hiss({ dur: 0.06, vol: 0.05, type: 'lowpass', freq: 3400, to: 500, pri: 0 });
      if (detail?.kind === 'lump') thump(130, 60, 0.14, 0.18, 0, 1);
      // v0.19 새 적: 밤송이는 가시가 부서지는 '바삭', 부엉이는 깃털 '푸스스', 빛갉이는 빛이 풀려나는 작은 '퐁'
      else if (detail?.kind === 'burr') hiss({ dur: 0.06, vol: 0.035, type: 'bandpass', freq: 3200, q: 1.5, delay: 0.01, pri: 0 });
      else if (detail?.kind === 'owl') hiss({ dur: 0.22, vol: 0.04, type: 'lowpass', freq: 1400, to: 400, attack: 0.03, pri: 0 });
      else if (detail?.kind === 'gnawer') tone({ freq: noteHz(12), to: noteHz(19), type: 'sine', dur: 0.12, vol: 0.025, delay: 0.03, pri: 0 });
      // v0.21 새 적: 거미는 마른 껍질 '빠직'(새끼는 작게), 도깨비불은 불꽃이 흩어지는 '푸스스', 멧돼지는 묵직한 '쿵'
      else if (detail?.kind === 'spider' || detail?.kind === 'spiderling') hiss({ dur: 0.05, vol: detail.kind === 'spider' ? 0.04 : 0.02, type: 'bandpass', freq: 2800, q: 1.8, delay: 0.01, pri: 0 });
      else if (detail?.kind === 'wisp') hiss({ dur: 0.2, vol: 0.03, type: 'highpass', freq: 2200, to: 900, delay: 0.01, pri: 0 });
      else if (detail?.kind === 'boar') thump(110, 50, 0.12, 0.2, 0, 0);
      // v0.32 메뚜기는 마른 다리 '딱', 박쥐는 짧은 '찍', 별벌레는 별이 풀려나는 '팅'
      else if (detail?.kind === 'hopper') hiss({ dur: 0.03, vol: 0.03, type: 'bandpass', freq: 3900, q: 2.4, pri: 0 });
      else if (detail?.kind === 'bat') tone({ freq: vary(2900, 0.08), to: 1700, type: 'square', dur: 0.05, vol: 0.008, filter: { freq: 4200 }, pri: 0 });
      else if (detail?.kind === 'starbug') [19, 24].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.3, vol: 0.03, delay: 0.02 + i * 0.06, pri: 1 }));
      else if (detail?.kind === 'spiderEgg') hiss({ dur: 0.09, vol: 0.05, type: 'bandpass', freq: 1700, to: 700, q: 1.1, pri: 0 });
    },
    // 합류: 줄이 길수록 높아지는 '딩'. 이름 있는 주민은 5도 위 반짝임이 더해진다.
    join: detail => {
      const n = Math.max(1, detail?.count || 1);
      const semi = penta(n - 1);
      bell(semi, 0.11, 0, 0.42, 1);
      hiss({ dur: 0.16, vol: 0.02, type: 'highpass', freq: 6000, delay: 0.02, pri: 1 });
      if (detail?.named === 'neoul') {
        // 뱃사공 너울: 반짝임 대신 한 옥타브 아래 따뜻한 종과, 그의 소리인 뱃고동이 아주 작게 숨 쉰다.
        bell(semi - 12, 0.07, 0.07, 0.8, 1);
        boatHorn(0.05, { dur: 0.7, vol: 0.016, pan: 0, echo: false, pri: 1 });
      } else if (detail?.named) {
        bell(semi + 7, 0.06, 0.09, 0.5, 1);
      }
    },
    // 되찾기: 따뜻한 F장조 add9 화음(느린 상승) + 줄 높이의 딩.
    recover: detail => {
      [-19, -15, -12, -5].forEach((semi, i) => tone({ freq: noteHz(semi), type: i ? 'triangle' : 'sine', dur: 0.85, vol: 0.06, attack: 0.04, delay: i * 0.03, pri: 1 }));
      bell(penta(Math.max(0, (detail?.count || 1) - 1)), 0.07, 0.1, 0.45, 1);
    },
    // 떨어짐: 낮고 부드러운 '툭' + 실이 끊기는 짧은 튕김 + 작게 내려가는 두 음. 비명·유리 소리는 쓰지 않는다.
    drop: () => {
      if (!canPlay('drop', 120)) return;
      thump(150, 68, 0.22, 0.17, 0, 2);
      hiss({ dur: 0.06, vol: 0.06, type: 'lowpass', freq: 500, to: 180, pri: 2 });
      tone({ freq: 700, to: 660, type: 'triangle', dur: 0.16, vol: 0.05, delay: 0.035, pri: 2 });
      hiss({ dur: 0.018, vol: 0.04, type: 'highpass', freq: 3500, delay: 0.035, pri: 2 });
      tone({ freq: noteHz(-5), type: 'sine', dur: 0.22, vol: 0.04, delay: 0.14, pri: 1 });
      tone({ freq: noteHz(-8), type: 'sine', dur: 0.3, vol: 0.035, delay: 0.26, pri: 1 });
    },
    bankStart: detail => {
      charged = detail?.charged !== false;
      resetApproach(); // 들어갔으면 이번 접근은 끝
      hiss({ dur: 0.3, vol: charged ? 0.04 : 0.025, type: 'bandpass', freq: 500, to: 1800, q: 0.8, attack: 0.15, pri: 2 });
    },
    // 흡수: 한 명마다 한 음씩 오르는 아르페지오. 마지막 사람에서 폭발 직전 상승음(충전된 등대일 때만).
    absorb: detail => {
      const index = Math.max(1, detail?.index || 1);
      const count = Math.max(index, detail?.count || index);
      const s = charged ? 1 : 0.6;
      const semi = penta(index - 1) - 12;
      bell(semi, (0.06 + Math.min(0.04, index * 0.004)) * s, 0, 0.3, 2);
      if (index === count && charged) {
        hiss({ dur: 0.24, vol: 0.05 + Math.min(0.05, count * 0.005), type: 'highpass', freq: 900, to: 7000, q: 0.6, attack: 0.2, pri: 2 });
        tone({ freq: 55, to: 90, type: 'sine', dur: 0.24, vol: 0.12, attack: 0.2, pri: 2 });
      }
    },
    bankQuiet: () => {
      bell(0, 0.05, 0, 0.45);
      bell(7, 0.04, 0.08, 0.5);
    },
    burst: detail => burstSound(Math.max(1, detail?.count || 1), detail?.kills || 0, !!detail?.echo),
    // 레벨업(v0.19): 1.4초 징글(바람 → 가야금·종 아르페지오 → C장조 종 화음과 반짝임). 다섯 레벨마다 위 옥타브 반짝임이 더 붙는다.
    // 음원이 없으면 옛 합성 종으로 대신한다.
    levelUp: detail => {
      if (!canPlay('levelUp', 250)) return; // 한 프레임에 레벨이 둘 올라도 징글은 한 번(겹치면 두 배로 커진다)
      duck(0.35, 1.0);
      if (playSting('levelup', { sfx: true, gain: 0.5, delay: 0.02 })) {
        if ((detail?.level || 0) % 5 === 0) [24, 28, 31, 36].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.5, vol: 0.022, delay: 0.45 + i * 0.06, pan: -0.45 + i * 0.3, pri: 2 }));
        return;
      }
      [0, 4, 7, 12, 16].forEach((semi, i) => bell(semi, 0.07, i * 0.06, 0.45));
      [24, 28, 31].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.6, vol: 0.03, delay: 0.32 + i * 0.05, pri: 2 }));
    },
    // 카드 펼침: 종이가 펼쳐지는 바람 + 두 음. 방금 카드를 골랐으면(연속 카드) 살짝 늦춰 겹치지 않게 한다.
    // 금빛 등불 창은 더 밝은 바람 위로 C6·E6·G6 종이 위로 펼쳐지고 금빛 반짝임이 맺힌다(예고 '팅'과 같은 화음을 풀어 친 것).
    cardsOffered: detail => {
      const gap = ctx.currentTime - lastCardChosenAt < 0.05 ? 0.16 : 0;
      if (detail?.gold) {
        hiss({ dur: 0.32, vol: 0.035, type: 'bandpass', freq: 500, to: 3200, q: 0.7, attack: 0.14, delay: gap, pri: 2 });
        [12, 16, 19].forEach((semi, i) => bell(semi, 0.05, gap + 0.04 + i * 0.07, 0.6, 2, (i - 1) * 0.3));
        [24, 28, 31].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.5, vol: 0.016, delay: gap + 0.26 + i * 0.05, pan: (i - 1) * 0.4, pri: 2 }));
        return;
      }
      hiss({ dur: 0.26, vol: 0.035, type: 'bandpass', freq: 400, to: 2200, q: 0.7, attack: 0.12, delay: gap, pri: 2 });
      bell(7, 0.06, gap + 0.04, 0.35);
      bell(14, 0.05, gap + 0.12, 0.45);
    },
    // 카드 고름. 금빛 카드(진화·금빛 선물·금빛 심지)는 같은 '딸깍' 뒤에 1.5초 금빛 펼침이 이어진다.
    cardChosen: detail => {
      lastCardChosenAt = ctx.currentTime;
      thump(320, 200, 0.08, 0.08);
      bell(-5, 0.07, 0.01, 0.3);
      bell(2, 0.06, 0.04, 0.35);
      const kind = detail?.kind;
      if (kind === 'gift') [9, 12, 16].forEach((semi, i) => bell(semi, 0.04, 0.12 + i * 0.06, 0.5));
      // v0.19 무기 진화 카드(evo:…)는 바로 뒤 evolved의 진화 팡파르가 정점이라 여기서는 종 하나만 친다.
      if (kind === 'evolve' && String(detail?.id || '').startsWith('evo:')) {
        lastGoldChosenAt = ctx.currentTime;
        bell(7, 0.05, 0.08, 0.5);
        return;
      }
      if (kind === 'evolve' || kind === 'goldGift' || kind === 'wick') {
        lastGoldChosenAt = ctx.currentTime;
        bell(7, 0.05, 0.08, 0.5);
        goldReveal(0.1);
        return;
      }
      CARD_FLAVOR[detail?.cat]?.(0.08);
    },
    // 첫 발현(1.5초 과장 연출): 카드마다 다른 동기. 금빛 카드 선택 소리 없이 왔으면 공통 펼침도 함께 낸다.
    // v0.19 무기 진화(id = 무기 id, 상자·금빛 창 어디서든): 진화 팡파르(3.4초) 정점(0.9초)에 그 무기의 고유 동기를 얹고 음악을 크게 낮춘다.
    // 음원이 없으면 금빛 펼침으로 대신한다. 옛 금빛 진화(불꼬리 혜성·은실 그물·소용돌이 등대 등)는 예전 그대로.
    evolved: detail => {
      const weapon = WEAPON_EVOLVE_MOTIFS[detail?.id];
      if (weapon) {
        if (!canPlay(`evolved:${detail.id}`, 600)) return;
        duck(0.7, 3.0);
        if (!playSting('evolve', { sfx: true, gain: 0.85, delay: 0.02 })) goldReveal(0);
        transformSynth(0.02); // v0.22 변신: 0.5초 빛남 → 고리가 퍼지며 새 모습(그림과 같은 박자)
        weapon(0.95);
        return;
      }
      const id = EVOLVE_MOTIFS[detail?.id] ? detail.id : 'wick';
      if (!canPlay(`evolved:${id}`, 600)) return;
      if (ctx.currentTime - lastGoldChosenAt > 0.5) goldReveal(0);
      EVOLVE_MOTIFS[id](0.12);
    },
    // 피오 피격: 둔탁한 쿵 + 내려가는 두 음. 하트 1개 남으면 심장 박동 두 번.
    // 잔칫상 목도리가 막은 피격(scarfSaved와 같은 순간)이면 '아픔' 음은 빼고 쿵만 남긴다.
    hurt: detail => {
      if (!canPlay('hurt', 200)) return;
      duck(0.35, 0.45);
      thump(190, 60, 0.28, 0.22);
      hiss({ dur: 0.16, vol: 0.09, type: 'lowpass', freq: 900, to: 200, pri: 2 });
      if (ctx.currentTime - savedAt < 0.2) return;
      hurtAt = ctx.currentTime;
      hurtVoices = [tone({ freq: noteHz(-9), to: noteHz(-10), type: 'triangle', dur: 0.24, vol: 0.06, delay: 0.03, filter: { freq: 1400 }, pri: 2 })];
      if (detail?.hearts === 1) {
        hurtVoices.push(thump(70, 45, 0.2, 0.14, 0.3), thump(70, 45, 0.15, 0.14, 0.48));
      }
      // v0.19 밤송이 가시에 찔림: 짧고 날카로운 '콕'
      if (detail?.cause === 'spine') hurtVoices.push(hiss({ dur: 0.035, vol: 0.07, type: 'highpass', freq: 3500, pri: 2 }), tone({ freq: 1900, to: 1300, type: 'sine', dur: 0.05, vol: 0.025, pri: 2 }));
    },
    heal: () => {
      tone({ freq: noteHz(4), type: 'sine', dur: 0.25, vol: 0.05, pri: 1 });
      tone({ freq: noteHz(9), type: 'sine', dur: 0.35, vol: 0.05, delay: 0.08, pri: 1 });
    },
    // 예고음. 꼬리물이: 높은 떨림, 재덩이·재비: 낮은 울림, 보스 돌진: 예고 시간 동안 올라가는 뿔피리.
    // 0.3초 전에 작은 '틱'(화면의 흰 깜빡임과 같은 문법).
    telegraph: detail => {
      const kind = detail?.kind;
      const dur = Math.max(0.4, Math.min(2.5, detail?.dur || 1));
      if (kind === 'biter') {
        if (!canPlay('tele-biter', 180)) return;
        tone({ freq: vary(1250, 0.03), to: 1500, type: 'sine', dur, vol: 0.04, attack: 0.12, vib: { rate: 14, depth: 55 }, pri: 1 });
        tone({ freq: 2600, type: 'sine', dur: 0.04, vol: 0.03, delay: dur - 0.3, pri: 1 });
      } else if (kind === 'slam' || kind === 'ash') {
        if (!canPlay('tele-ground', kind === 'ash' ? 400 : 200)) return;
        const s = kind === 'ash' ? 0.8 : 1;
        hiss({ dur, vol: 0.12 * s, type: 'lowpass', freq: 160, to: 260, q: 0.7, attack: dur * 0.8, pri: 1 });
        tone({ freq: 52, to: 60, type: 'sine', dur, vol: 0.13 * s, attack: dur * 0.8, pri: 1 });
        hiss({ dur: 0.05, vol: 0.04, type: 'bandpass', freq: 1800, delay: dur - 0.3, pri: 1 });
      } else if (kind === 'charge') {
        stopHorn();
        horn = [
          tone({ freq: 98, to: 196, type: 'sawtooth', dur: dur + 0.1, vol: 0.08, attack: dur * 0.9, detune: -6, filter: { freq: 300, to: 1800, q: 1.2 }, pri: 2 }),
          tone({ freq: 98, to: 196, type: 'sawtooth', dur: dur + 0.1, vol: 0.06, attack: dur * 0.9, detune: 7, filter: { freq: 300, to: 1800, q: 1.2 }, pri: 2 }),
          hiss({ dur: dur + 0.1, vol: 0.1, type: 'lowpass', freq: 140, to: 400, attack: dur * 0.85, pri: 2 }),
          tone({ freq: 2000, type: 'sine', dur: 0.05, vol: 0.04, delay: dur - 0.3, pri: 2 }),
        ];
      }
    },
    biterDash: () => {
      if (!canPlay('biterDash', 80)) return;
      hiss({ dur: 0.18, vol: 0.05, type: 'bandpass', freq: 700, to: 2200, q: 1, attack: 0.05, pri: 0 });
    },
    impact: detail => {
      if (detail?.kind === 'ash') {
        if (!canPlay('impact-ash', 150)) return;
        hiss({ dur: 0.22, vol: 0.06, type: 'lowpass', freq: 1300, to: 300, pri: 1 });
        thump(110, 60, 0.08, 0.15, 0, 1);
      } else if (detail?.kind === 'starRow') {
        // 줄지어 떨어지는 별: 한 줄에 셋씩 일곱 번, 가볍게 (v0.33)
        if (!canPlay('impact-star', 110)) return;
        thump(vary(140, 0.08), 52, 0.13, 0.2, 0, 1);
        tone({ freq: vary(noteHz(26), 0.04), type: 'triangle', dur: 0.16, vol: 0.02, attack: 0.002, pri: 0 });
      } else if (detail?.kind === 'bolt') {
        if (canPlay('impact-bolt', 90)) thunderclap(0, 1);
      } else if (detail?.kind === 'armRise' || detail?.kind === 'water') {
        // 뻘을 뚫고 다리가 솟는다 · 물덩이가 떨어진다
        if (!canPlay('impact-wet', 130)) return;
        thump(120, 44, 0.2, 0.26, 0, 1);
        slosh(0, 0.4, 0.1, 0, 1);
        [0.05, 0.12].forEach(d => plip(d, 0.04, 0, 460, 0));
      } else if (detail?.kind === 'clawSlam') {
        if (!canPlay('impact-claw', 120)) return;
        thump(92, 34, 0.32, 0.4, 0, 2);
        clack(0, 0.12, 0.6, 0, 2);
        slosh(0.03, 0.4, 0.08, 0, 1);
      } else {
        if (!canPlay('impact-slam', 120)) return;
        thump(95, 38, 0.26, 0.32, 0, 1);
        hiss({ dur: 0.2, vol: 0.09, type: 'lowpass', freq: 700, to: 150, pri: 1 });
      }
    },
    // 밤의 물결 예고(v0.19 kind별): 몰려오는 떼(surge·stream)는 점점 빨라지는 북 굴림, 에워쌈(ring)·섞임(mixed)은 경고 나팔
    // (섞임은 나팔 뒤에 북 굴림까지). 나팔 음원이 없으면 북 굴림으로 대신한다.
    waveWarning: detail => {
      if (!canPlay('waveWarning', 1500)) return;
      const kind = detail?.kind;
      duck(0.35, 2.4);
      if (kind === 'surge' || kind === 'stream') {
        drumRoll(0, 1.8);
        return;
      }
      if (!playSting('horn', { sfx: true, gain: kind === 'mixed' ? 0.7 : 0.6 })) drumRoll(0, 1.6);
      else if (kind === 'mixed') drumRoll(1.25, 1.1);
    },
    // 물결 시작: 큰 북 + 낮은 울림, 그리고 떼가 오는 모양의 바람(에워쌈은 빙 돌고, 돌진은 한쪽에서 가로지른다).
    waveStart: (detail, listenerX) => {
      drum(0.34, 0);
      tone({ freq: 110, to: 104, type: 'sawtooth', dur: 0.7, vol: 0.05, attack: 0.08, filter: { freq: 700 }, pri: 2 });
      const kind = detail?.kind;
      if (kind === 'ring') {
        hiss({ dur: 1.6, vol: 0.05, type: 'bandpass', freq: 600, to: 1800, q: 1, attack: 0.5, spin: { rate: 1.4, depth: 0.7 }, pri: 1 });
      } else if (kind === 'surge') {
        // 띠가 가로지르는 방향(dirX)이 있으면 그 반대쪽에서 들어와 그쪽으로 지나간다
        const from = Number.isFinite(detail?.dirX) && detail.dirX ? -Math.sign(detail.dirX) * 0.6 : sidePan(detail, listenerX) || -0.6;
        hiss({ dur: 1.4, vol: 0.06, type: 'bandpass', freq: 500, to: 2200, q: 0.9, attack: 0.6, pan: from, panTo: -from, pri: 1 });
      } else if (kind) {
        hiss({ dur: 1.0, vol: 0.04, type: 'bandpass', freq: 500, to: 1600, q: 1, attack: 0.4, pri: 1 });
      }
    },
    bossWarning: () => {
      duck(0.4, 2.0);
      [0, 0.5, 0.9, 1.2, 1.4].forEach((at, i) => drum(0.16 + i * 0.04, at));
      tone({ freq: 73.4, to: 82.4, type: 'sawtooth', dur: 1.8, vol: 0.06, attack: 1.2, filter: { freq: 400, to: 900 }, pri: 2 });
    },
    // 보스 도착: 땅이 울리는 착지. 포효는 bossRoar에서.
    bossArrive: () => {
      duck(0.45, 1.2);
      thump(70, 28, 0.45, 1.0);
      hiss({ dur: 0.9, vol: 0.12, type: 'lowpass', freq: 500, to: 90, pri: 2 });
    },
    // ── v0.27 보스 연출(render/bossStage.js) ──
    // 떨어져 내린다: 땅이 꺼지는 저음 두 겹 + 흙이 쏟아지는 소리. 거미는 가볍게 내려앉는다.
    cineLand: detail => {
      if (!canPlay('cineLand', 500)) return;
      if (detail?.kind === 'queenSpider') {
        thump(88, 36, 0.3, 0.6, 0, 3);
        skitter(0.05, 0.5, 0.05);
        return;
      }
      if (detail?.kind === 'kingOcto') { // 물컹한 몸이 갯벌에 철퍽
        thump(82, 30, 0.4, 0.8, 0, 3);
        slosh(0, 0.8, 0.17, 0, 3);
        bubbles(0.25, 0.6, 5, 0.04, 0, 340);
        return;
      }
      if (detail?.kind === 'imugi') slosh(0.05, 1.3, 0.14, 0, 3);
      duck(0.6, 1.0);
      thump(64, 22, 0.6, 1.3, 0, 3);
      thump(130, 48, 0.3, 0.35, 0, 3);
      hiss({ dur: 1.1, vol: 0.16, type: 'lowpass', freq: 900, to: 90, pri: 3 });
      hiss({ dur: 0.5, vol: 0.06, type: 'bandpass', freq: 2600, to: 900, q: 1.2, delay: 0.05, pri: 2 });
    },
    // 내려찍기: 웅크리며 조여드는 저음 · 솟구치는 바람(떨어지는 소리는 cineLand)
    bossLeap: detail => {
      if (!canPlay('bossLeap', 800)) return;
      if (detail?.under) { // 왕집게가 갯벌을 파고든다
        slosh(0, 0.6, 0.09, 0, 3);
        for (let i = 0; i < 5; i++) clack(i * 0.08, 0.035, 1.3, (i % 2 ? 1 : -1) * 0.2, 1);
        return;
      }
      tone({ freq: 58, to: 116, type: 'sawtooth', dur: 0.5, vol: 0.09, attack: 0.3, filter: { freq: 260, to: 700 }, pri: 3 });
      hiss({ dur: 0.5, vol: 0.05, type: 'bandpass', freq: 400, to: 1400, q: 1, attack: 0.42, pri: 2 });
    },
    bossLeapUp: detail => {
      if (!canPlay('bossLeapUp', 800)) return;
      if (detail?.under) { // 다 숨었다: 뻘 밑에서 부글거리며 따라온다
        slosh(0, 0.4, 0.1, 0, 3);
        bubbles(0.1, 0.9, 8, 0.05, 0, 260, 2);
        return;
      }
      thump(120, 44, 0.32, 0.4, 0, 3);
      hiss({ dur: 0.7, vol: 0.13, type: 'bandpass', freq: 500, to: 3400, q: 0.8, attack: 0.06, pri: 3 });
      tone({ freq: 1500, to: 380, type: 'sine', dur: 1.0, vol: 0.025, attack: 0.3, delay: 0.95, pri: 2 });
    },
    // ── v0.27 불씨 능력: 자주 나는 소리라 작고 짧게, 능력마다 다른 재료로 ──
    // 고른 순간: 불이 확 붙고 금빛 화음이 오른다
    emberPick: () => {
      hiss({ dur: 0.6, vol: 0.12, type: 'bandpass', freq: 420, to: 2400, q: 0.7, attack: 0.05, pri: 3 });
      thump(130, 52, 0.22, 0.35, 0, 3);
      [0, 7, 12, 16].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.55, vol: 0.055, attack: 0.004, delay: 0.05 + i * 0.07, pri: 3 }));
    },
    emberBlast: (detail, listenerX) => {
      const kind = detail?.kind;
      const pan = sidePan(detail, listenerX);
      if (kind === 'popup') {
        if (!canPlay('emberPop', 55)) return;
        thump(vary(210, 0.12), 70, 0.13, 0.16, 0, 1);
        hiss({ dur: 0.4, vol: 0.045, type: 'highpass', freq: vary(3200, 0.2), delay: 0.03, attack: 0.02, pan, pri: 1 });
      } else if (kind === 'walker') {
        if (!canPlay('emberPulse', 300)) return;
        thump(96, 42, 0.16, 0.4, 0, 2);
        tone({ freq: noteHz(-5), to: noteHz(-12), type: 'sine', dur: 0.5, vol: 0.05, attack: 0.01, pri: 1 });
      } else if (kind === 'surf' || kind === 'guard' || kind === 'swirl') {
        // v0.33 물결이 터진다. 방패는 방울이 '퐁' 깨지는 소리가 앞선다
        if (!canPlay('emberSea', 200)) return;
        if (kind === 'guard') [0, 0.03].forEach((d, i) => plip(d, 0.09, pan, 980 + i * 420, 2));
        thump(vary(130, 0.06), 46, 0.18, 0.3, 0, 2);
        slosh(0, 0.6, 0.15, pan);
      } else {
        if (!canPlay('emberBoom', 70)) return;
        thump(vary(170, 0.1), 54, kind === 'friend' ? 0.1 : 0.14, 0.2, 0, 1);
        hiss({ dur: 0.16, vol: 0.06, type: 'bandpass', freq: vary(1500, 0.15), to: 480, q: 0.8, pan, pri: 1 });
      }
    },
    emberSpikes: () => {
      if (!canPlay('emberSpikes', 200)) return;
      hiss({ dur: 0.2, vol: 0.1, type: 'bandpass', freq: 3800, to: 1500, q: 1.4, pri: 2 });
      tone({ freq: 520, to: 210, type: 'square', dur: 0.12, vol: 0.03, filter: { freq: 1600 }, pri: 2 });
    },
    // 물방울 방패가 다시 부풀었다 · 소용돌이가 돌기 시작한다
    emberGuard: () => {
      if (canPlay('emberGuard', 500)) [0, 0.07, 0.14].forEach((d, i) => plip(d, 0.045, 0, 420 + i * 130, 1));
    },
    emberSwirl: (detail, listenerX) => {
      if (!canPlay('emberSwirl', 500)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      hiss({ dur: 1.5, vol: 0.06, type: 'bandpass', freq: 360, to: 1100, attack: 0.6, trem: { rate: 6, depth: 0.5 }, pan, pri: 1 });
    },
    // 걷는 등대: 등대 종 두 음 + 불이 도는 바람
    emberWalk: () => {
      [0, 7].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.9, vol: 0.075, attack: 0.004, delay: i * 0.12, pri: 2 }));
      hiss({ dur: 0.9, vol: 0.05, type: 'bandpass', freq: 500, to: 1900, q: 0.8, attack: 0.3, pri: 2 });
    },
    emberBite: (detail, listenerX) => {
      if (!canPlay('emberBite', 110)) return;
      const pan = sidePan(detail, listenerX);
      hiss({ dur: 0.05, vol: 0.05, type: 'bandpass', freq: 2600, q: 2, pan, pri: 1 });
      tone({ freq: vary(320, 0.1), to: 170, type: 'triangle', dur: 0.08, vol: 0.05, pan, pri: 1 });
    },
    emberFriend: (detail, listenerX) => {
      if (!canPlay('emberFriend', 160)) return;
      const pan = sidePan(detail, listenerX);
      tone({ freq: noteHz(12), to: noteHz(19), type: 'triangle', dur: 0.2, vol: 0.035, pan, pri: 1 });
    },
    emberFire: () => {
      if (!canPlay('emberFire', 900)) return;
      hiss({ dur: 0.8, vol: 0.09, type: 'bandpass', freq: 380, to: 1500, q: 0.7, attack: 0.08, pri: 2 });
    },
    emberBounce: (detail, listenerX) => {
      if (!canPlay('emberBounce', 260)) return;
      thump(vary(150, 0.08), 70, 0.08, 0.14, 0, 1);
      hiss({ dur: 0.05, vol: 0.03, type: 'bandpass', freq: 900, q: 1.4, pan: sidePan(detail, listenerX), pri: 1 });
    },
    // ── v0.27 둘째 진화 ── 자주 나는 것(빛기둥 · 튀는 반딧불)은 짧고 작게, 가끔 나는 것(큰 별 · 포탄)은 묵직하게
    formBeam: (detail, listenerX) => {
      if (!canPlay('formBeam', 500)) return; // 빛줄기가 반 바퀴 돌 때마다 한 번: 쏘는 소리가 아니라 크게 휘두르는 바람 소리
      const pan = sidePan(detail, listenerX) * 0.4;
      hiss({ dur: 0.6, vol: 0.03, type: 'bandpass', freq: 460, to: 1500, q: 0.9, attack: 0.22, pan, pri: 0 });
      tone({ freq: noteHz(-5), to: noteHz(0), type: 'triangle', dur: 0.42, vol: 0.02, attack: 0.14, pan, pri: 0 });
    },
    formHop: (detail, listenerX) => {
      if (!canPlay('formHop', 75)) return;
      const left = Math.max(0, Math.min(8, Number(detail?.left) || 0));
      tone({ freq: noteHz(penta(6 + (8 - left))), type: 'sine', dur: 0.07, vol: 0.016, attack: 0.002, pan: sidePan({ x: detail?.x1 }, listenerX) * 0.6, pri: 0 });
    },
    formToss: () => {
      if (!canPlay('formToss', 500)) return;
      hiss({ dur: 0.95, vol: 0.05, type: 'bandpass', freq: 420, to: 1300, q: 1, attack: 0.3, pri: 1 });
      tone({ freq: noteHz(0), to: noteHz(7), type: 'triangle', dur: 0.4, vol: 0.026, attack: 0.05, pri: 0 });
    },
    formStarWarn: (detail, listenerX) => {
      if (!canPlay('formStarWarn', 300)) return;
      tone({ freq: 1500, to: 420, type: 'sine', dur: 0.8, vol: 0.026, attack: 0.2, pan: sidePan(detail, listenerX) * 0.7, pri: 1 });
    },
    formStarFall: (detail, listenerX) => {
      if (!canPlay('formStarFall', 200)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      thump(120, 32, 0.3, 0.6, 0, 2);
      hiss({ dur: 0.7, vol: 0.09, type: 'lowpass', freq: 2200, to: 160, attack: 0.01, pan, pri: 2 });
      [12, 19, 24].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.5, vol: 0.028, delay: 0.03 + i * 0.05, pan, pri: 1 }));
    },
    formFlame: (detail, listenerX) => {
      if (!canPlay('formFlame', 160)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      hiss({ dur: 0.42, vol: 0.065, type: 'bandpass', freq: 320, to: 1900, q: 0.8, attack: 0.05, trem: { rate: 21, depth: 0.4 }, pan, pri: 1 });
      thump(vary(140, 0.08), 56, 0.1, 0.2, 0, 1);
    },
    formFrost: (detail, listenerX) => {
      if (!canPlay('formFrost', 130)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      const up = Math.max(0, Math.min(3, (Number(detail?.gen) || 1) - 1)) * 4;
      [0, 0.04, 0.08].forEach((d, i) => tone({ freq: vary(noteHz(19 + up + i * 4), 0.02), type: 'sine', dur: 0.16, vol: 0.022, attack: 0.002, delay: d, pan: pan + (i - 1) * 0.25, pri: 0 }));
      hiss({ dur: 0.09, vol: 0.026, type: 'highpass', freq: 5200, pan, pri: 0 });
    },
    formShot: (detail, listenerX) => {
      if (!canPlay('formShot', 120)) return;
      thump(vary(128, 0.08), 46, 0.13, 0.18, 0, 1);
      hiss({ dur: 0.09, vol: 0.035, type: 'lowpass', freq: 1200, to: 300, pan: sidePan(detail, listenerX) * 0.6, pri: 0 });
    },
    formShell: (detail, listenerX) => {
      if (!canPlay('formShell', 110)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      thump(vary(150, 0.08), 40, 0.17, 0.32, 0, 1);
      hiss({ dur: 0.3, vol: 0.06, type: 'lowpass', freq: 1900, to: 220, pan, pri: 1 });
    },
    formPop: (detail, listenerX) => {
      if (!canPlay('formPop', 140)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      [0, 0.05, 0.1].forEach((d, i) => tone({ freq: vary(520 + i * 90, 0.06), to: 260, type: 'sine', dur: 0.08, vol: 0.03, delay: d, pan: pan + (i - 1) * 0.3, pri: 0 }));
    },
    formStomp: (detail, listenerX) => {
      if (!canPlay('formStomp', 240)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      thump(98, 40, 0.13, 0.2, 0, 1);
      tone({ freq: vary(240, 0.08), to: 150, type: 'square', dur: 0.05, vol: 0.02, filter: { freq: 1100 }, delay: 0.01, pan, pri: 0 });
    },
    // ── v0.28 줍는 무기 · 속성 · 진화 ── 무기가 넷이라 소리가 겹친다: 휘두르고 던지는 소리는 짧고 작게, 진화만 크게
    toolSwat: (detail, listenerX) => {
      if (!canPlay('toolSwat', 260)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      hiss({ dur: 0.1, vol: 0.035, type: 'bandpass', freq: 900, to: 3000, q: 1, attack: 0.03, pan, pri: 0 });
      thump(vary(210, 0.08), 90, 0.06, 0.16, 0.07, 0);
      hiss({ dur: 0.03, vol: 0.05, type: 'highpass', freq: 2200, delay: 0.07, pan, pri: 0 });
    },
    toolGong: () => {
      if (!canPlay('toolGong', 700)) return;
      thump(130, 70, 0.1, 0.16, 0, 0);
      [[174, 1.1, 0.034], [262, 0.8, 0.018], [471, 0.55, 0.012], [733, 0.3, 0.007]].forEach(([freq, dur, vol]) => tone({ freq: vary(freq, 0.01), type: 'sine', dur, vol, attack: 0.004, vib: { rate: 5, depth: 2 }, pri: 0 }));
    },
    toolThrow: (detail, listenerX) => {
      const id = detail?.id || 'top';
      if (!canPlay(`toolThrow:${id}`, id === 'spray' ? 420 : 300)) return;
      const pan = sidePan(detail, listenerX) * 0.4;
      if (id === 'spray') hiss({ dur: 0.22, vol: 0.022, type: 'highpass', freq: 3600, to: 5200, attack: 0.02, pan, pri: 0 });
      else if (id === 'scatter') { // 펑!
        thump(vary(176, 0.08), 58, 0.12, 0.17, 0, 0);
        hiss({ dur: 0.1, vol: 0.06, type: 'bandpass', freq: 2100, to: 520, q: 0.7, attack: 0.002, pan, pri: 0 });
      } else if (id === 'pong') tone({ freq: vary(880, 0.05), to: 610, type: 'triangle', dur: 0.06, vol: 0.036, attack: 0.001, pan, pri: 0 });
      else if (id === 'twin') tone({ freq: vary(noteHz(19), 0.02), to: noteHz(12), type: 'triangle', dur: 0.07, vol: 0.014, attack: 0.002, pan, pri: 0 });
      else if (id === 'needle') hiss({ dur: 0.11, vol: 0.03, type: 'highpass', freq: 3000, to: 6400, attack: 0.02, pan, pri: 0 });
      else if (id === 'lasso') for (const d of [0, 0.09]) hiss({ dur: 0.1, vol: 0.028, type: 'bandpass', freq: 620, to: 1400, q: 1.3, attack: 0.04, delay: d, pan, pri: 0 });
      else if (id === 'cart') { // 덜컹덜컹
        thump(vary(120, 0.08), 62, 0.09, 0.16, 0, 0);
        hiss({ dur: 0.8, vol: 0.03, type: 'lowpass', freq: 420, attack: 0.05, trem: { rate: 13, depth: 0.7 }, pan, pri: 0 });
      } else if (id === 'blaze') hiss({ dur: 0.2, vol: 0.026, type: 'bandpass', freq: 300, to: 1000, q: 0.9, attack: 0.07, pan, pri: 0 });
      else hiss({ dur: 0.16, vol: 0.026, type: 'bandpass', freq: id === 'hoop' ? 500 : 800, to: id === 'boomerang' ? 2200 : 1500, q: 1.1, attack: 0.05, pan, pri: 0 });
    },
    // v0.31 진화한 무기(core/casts.js). 나타나는 소리는 무엇이 오는지 알게(경적 · 휘파람 · 불길), 때리는 소리는 낮고 묵직하게
    castStart: (detail, listenerX) => {
      const kind = detail?.kind;
      if (!canPlay(`castStart:${kind}`, 260)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      if (kind === 'truck') { // 빵빵 + 부릉
        for (const d of [0, 0.15]) for (const freq of [392, 494]) tone({ freq, type: 'square', dur: 0.1, vol: 0.016, delay: d, filter: { freq: 1900 }, pan, pri: 1 });
        tone({ freq: 62, to: 88, type: 'sawtooth', dur: 1.3, vol: 0.05, attack: 0.2, filter: { freq: 420 }, vib: { rate: 24, depth: 7 }, pan: -pan, panTo: pan, pri: 1 });
      } else if (kind === 'moon') hiss({ dur: 0.42, vol: 0.055, type: 'bandpass', freq: 420, to: 1900, q: 1.2, attack: 0.12, pan, pri: 0 });
      else if (kind === 'whale') { // 물 밑에서 올라오는 울음
        tone({ freq: 108, to: 196, type: 'sine', dur: 0.5, vol: 0.075, attack: 0.16, vib: { rate: 5, depth: 8 }, pan, pri: 1 });
        hiss({ dur: 0.4, vol: 0.03, type: 'lowpass', freq: 260, to: 900, attack: 0.2, pan, pri: 0 });
      } else if (kind === 'vent') hiss({ dur: 0.24, vol: 0.035, type: 'lowpass', freq: 360, to: 160, attack: 0.03, pan, pri: 0 });
      else if (kind === 'rocket') for (let i = 0; i < 3; i++) tone({ freq: vary(820 + i * 140, 0.06), to: 1900 + i * 160, type: 'sine', dur: 0.26, vol: 0.011, delay: i * 0.045, pan: pan + (i - 1) * 0.35, pri: 0 });
      else if (kind === 'comet') {
        hiss({ dur: 0.85, vol: 0.085, type: 'bandpass', freq: 2700, to: 340, q: 0.9, attack: 0.16, pan: -pan, panTo: pan, pri: 1 });
        tone({ freq: 640, to: 130, type: 'sawtooth', dur: 0.75, vol: 0.02, filter: { freq: 1100 }, pan, pri: 0 });
      } else if (kind === 'breath') hiss({ dur: 0.85, vol: 0.06, type: 'lowpass', freq: 380, to: 1700, attack: 0.07, trem: { rate: 19, depth: 0.45 }, pan, pri: 0 });
      // 캐릭터 무기의 진화
      else if (kind === 'bloom') { // 해바라기: 활짝 피며 씨를 쏟는다
        [0, 4, 7].forEach((semi, i) => tone({ freq: noteHz(12 + semi), type: 'triangle', dur: 0.16, vol: 0.02, delay: i * 0.05, pan, pri: 0 }));
        hiss({ dur: 0.7, vol: 0.034, type: 'bandpass', freq: 1500, to: 2600, q: 1, attack: 0.05, trem: { rate: 26, depth: 0.7 }, pan, pri: 0 });
      } else if (kind === 'spear') { // 빛의 창: 챙
        for (const [freq, vol] of [[1760, 0.018], [2637, 0.012]]) tone({ freq: vary(freq, 0.01), type: 'sine', dur: 0.34, vol, attack: 0.002, pan, pri: 0 });
        hiss({ dur: 0.18, vol: 0.036, type: 'bandpass', freq: 900, to: 3400, q: 1.2, attack: 0.05, pan, pri: 0 });
      } else if (kind === 'guardian') { // 수호신: 낮은 합창이 일어선다
        for (const semi of [-12, -5, 0]) tone({ freq: noteHz(semi) * 0.985, to: noteHz(semi), type: 'triangle', dur: 0.8, vol: 0.026, attack: 0.12, pan, pri: 1 });
      } else if (kind === 'flare') tone({ freq: noteHz(19), to: noteHz(26), type: 'sine', dur: 0.5, vol: 0.014, attack: 0.12, vib: { rate: 7, depth: 12 }, pan, pri: 0 });
      else if (kind === 'sew') hiss({ dur: 0.9, vol: 0.026, type: 'bandpass', freq: 1300, q: 1.6, attack: 0.02, trem: { rate: 11, depth: 0.9 }, pan, pri: 0 }); // 재봉틀이 돈다
      else if (kind === 'cradle') [0, 3, 7, 10].forEach((semi, i) => tone({ freq: noteHz(7 + semi), type: 'triangle', dur: 0.18, vol: 0.018, attack: 0.001, delay: i * 0.07, pan, pri: 0 })); // 실을 하나씩 건다
      else if (kind === 'phoenix') { // 봉황의 울음과 날갯짓
        tone({ freq: 740, to: 1480, type: 'sawtooth', dur: 0.36, vol: 0.022, attack: 0.05, filter: { type: 'bandpass', freq: 1700, q: 2 }, vib: { rate: 9, depth: 26 }, pan: -pan, panTo: pan, pri: 1 });
        hiss({ dur: 0.9, vol: 0.05, type: 'lowpass', freq: 700, to: 1500, attack: 0.12, trem: { rate: 6, depth: 0.6 }, pan: -pan, panTo: pan, pri: 0 });
      } else if (kind === 'house') tone({ freq: 760, to: 210, type: 'sine', dur: 0.55, vol: 0.03, attack: 0.04, pan, pri: 0 }); // 휘이익
      else if (kind === 'train') { // 뿌우 + 칙칙폭폭
        for (const freq of [523, 659, 784]) tone({ freq, type: 'square', dur: 0.42, vol: 0.011, attack: 0.03, filter: { freq: 1500 }, vib: { rate: 5, depth: 6 }, pan, pri: 1 });
        hiss({ dur: 1.6, vol: 0.055, type: 'lowpass', freq: 900, attack: 0.1, trem: { rate: 8, depth: 0.85 }, pan: -pan, panTo: pan, pri: 1 });
      }
    },
    castHit: (detail, listenerX) => {
      const kind = detail?.kind;
      if (!canPlay(`castHit:${kind}`, kind === 'lava' || kind === 'stab' ? 90 : kind === 'rocket' || kind === 'post' ? 110 : 160)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      if (kind === 'hands') { // 짝!
        thump(vary(150, 0.05), 46, 0.2, 0.44, 0, 1);
        hiss({ dur: 0.085, vol: 0.13, type: 'highpass', freq: 1300, pan, pri: 1 });
      } else if (kind === 'club') { // 뚝딱!
        thump(vary(118, 0.05), 36, 0.24, 0.48, 0, 1);
        for (const [freq, d] of [[620, 0], [880, 0.09]]) tone({ freq: vary(freq, 0.02), type: 'triangle', dur: 0.07, vol: 0.04, delay: d, pan, pri: 1 });
        hiss({ dur: 0.12, vol: 0.06, type: 'lowpass', freq: 1700, to: 260, pan, pri: 0 });
      } else if (kind === 'bell') { // 범종: 낮고 길게
        thump(92, 44, 0.18, 0.34, 0, 1);
        [[98, 2.4, 0.07], [196, 1.7, 0.038], [262, 1.1, 0.02], [415, 0.8, 0.013], [587, 0.45, 0.009]].forEach(([freq, dur, vol]) => tone({ freq: vary(freq, 0.006), type: 'sine', dur, vol, attack: 0.004, vib: { rate: 2.4, depth: 1.6 }, pri: 1 }));
      } else if (kind === 'whale') { // 첨벙
        thump(vary(detail.down ? 128 : 104, 0.05), 34, 0.28, detail.down ? 0.34 : 0.44, 0, 1);
        hiss({ dur: 0.5, vol: 0.095, type: 'bandpass', freq: 1500, to: 420, q: 0.7, attack: 0.006, pan, pri: 1 });
      } else if (kind === 'vent') { // 쿠구궁
        thump(88, 28, 0.42, 0.56, 0, 2);
        hiss({ dur: 0.6, vol: 0.11, type: 'lowpass', freq: 2300, to: 170, attack: 0.005, pan, pri: 1 });
      } else if (kind === 'lava') {
        thump(vary(172, 0.08), 58, 0.11, 0.19, 0, 0);
        hiss({ dur: 0.13, vol: 0.032, type: 'lowpass', freq: 1500, to: 280, pan, pri: 0 });
      } else if (kind === 'rocket') { // 펑, 자글자글
        thump(vary(196, 0.08), 64, 0.12, 0.23, 0, 0);
        [0.05, 0.1, 0.17, 0.25].forEach((d, i) => hiss({ dur: 0.03, vol: 0.026 - i * 0.004, type: 'highpass', freq: 3000 + i * 500, delay: d, pan: pan + (i % 2 ? 0.3 : -0.3), pri: 0 }));
      // 캐릭터 무기
      } else if (kind === 'snipe') { // 탕!
        thump(vary(210, 0.04), 50, 0.17, 0.26, 0, 1);
        hiss({ dur: 0.2, vol: 0.1, type: 'bandpass', freq: 3600, to: 700, q: 0.6, attack: 0.001, pan, pri: 1 });
      } else if (kind === 'post') { // 핀볼 기둥: 땡 + 펑
        for (const [freq, vol] of [[1318, 0.03], [1976, 0.018]]) tone({ freq: vary(freq, 0.03), type: 'triangle', dur: 0.22, vol, attack: 0.001, pan, pri: 0 });
        thump(vary(160, 0.08), 60, 0.12, 0.2, 0, 0);
      } else if (kind === 'guardian') { // 큰 지팡이가 쓸고 지나간다
        hiss({ dur: 0.34, vol: 0.09, type: 'bandpass', freq: 260, to: 1300, q: 0.8, attack: 0.09, pan, pri: 1 });
        thump(vary(116, 0.05), 38, 0.22, 0.4, 0.04, 1);
      } else if (kind === 'field' || kind === 'garden') { // 장판이 바닥에 깔린다
        thump(vary(140, 0.06), 62, 0.1, 0.18, 0, 0);
        hiss({ dur: 0.18, vol: 0.036, type: 'lowpass', freq: 1200, to: 320, attack: 0.004, pan, pri: 0 });
      } else if (kind === 'petal') {
        tone({ freq: vary(700, 0.1), to: 330, type: 'sine', dur: 0.1, vol: 0.03, pan, pri: 0 });
        hiss({ dur: 0.16, vol: 0.03, type: 'highpass', freq: 2600, to: 4600, attack: 0.02, pan, pri: 0 });
      } else if (kind === 'stab') { // 탁
        thump(vary(240, 0.06), 100, 0.12, 0.09, 0, 0);
        hiss({ dur: 0.03, vol: 0.05, type: 'highpass', freq: 2800, attack: 0.001, pan, pri: 0 });
      } else if (kind === 'seam') { // 실을 죽 당긴다
        hiss({ dur: 0.2, vol: 0.05, type: 'bandpass', freq: 900, to: 3200, q: 1.6, attack: 0.05, pan, pri: 0 });
        thump(vary(140, 0.05), 56, 0.14, 0.2, 0.14, 0);
      } else if (kind === 'lasso' || kind === 'cradle') { // 꽉 조인다
        const big = kind === 'cradle';
        tone({ freq: big ? 190 : 230, to: big ? 420 : 460, type: 'sawtooth', dur: 0.1, vol: 0.022, filter: { type: 'bandpass', freq: 900, q: 2 }, pan, pri: 0 });
        thump(vary(big ? 122 : 150, 0.05), big ? 42 : 58, big ? 0.2 : 0.14, big ? 0.32 : 0.22, 0.05, big ? 1 : 0);
      } else if (kind === 'feather') {
        thump(vary(168, 0.08), 64, 0.09, 0.16, 0, 0);
        tone({ freq: vary(noteHz(24), 0.03), type: 'sine', dur: 0.2, vol: 0.012, pan, pri: 0 });
      } else if (kind === 'anvil') { // 쿵 + 땡
        thump(vary(112, 0.05), 38, 0.22, 0.34, 0, 1);
        for (const [freq, dur, vol] of [[931, 0.5, 0.034], [1489, 0.32, 0.02], [2217, 0.2, 0.012]]) tone({ freq: vary(freq, 0.01), type: 'sine', dur, vol, attack: 0.001, pan, pri: 1 });
      } else if (kind === 'house') { // 쿠웅: 두 번째는 조금 작게
        const k = detail.second ? 0.6 : 1;
        thump(86, 26, 0.42 * k, 0.6, 0, 2);
        hiss({ dur: 0.5, vol: 0.1 * k, type: 'lowpass', freq: 1500, to: 160, attack: 0.004, pan, pri: 1 });
      } else if (kind === 'cart') { // 와장창
        thump(vary(138, 0.06), 50, 0.16, 0.24, 0, 0);
        [0, 0.05, 0.11].forEach((d, i) => tone({ freq: vary(420 - i * 70, 0.1), to: 180, type: 'square', dur: 0.05, vol: 0.02, filter: { freq: 1300 }, delay: d, pan: pan + (i - 1) * 0.25, pri: 0 }));
      }
    },
    toolPop: (detail, listenerX) => { // 비눗방울이 터진다
      if (!canPlay('toolPop', 130)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      tone({ freq: vary(560, 0.08), to: 1150, type: 'sine', dur: 0.07, vol: 0.045, pan, pri: 0 });
      thump(vary(190, 0.08), 84, 0.07, 0.15, 0.015, 0);
    },
    elZap: (detail, listenerX) => {
      if (!canPlay('elZap', 90)) return;
      const pan = sidePan(detail?.points?.[0], listenerX) * 0.5;
      tone({ freq: vary(110, 0.1), type: 'sawtooth', dur: 0.08, vol: 0.034, filter: { type: 'bandpass', freq: 1800, q: 3 }, pan, pri: 0 });
      hiss({ dur: 0.05, vol: 0.045, type: 'highpass', freq: 3400, pan, pri: 0 });
    },
    elPop: (detail, listenerX) => {
      if (!canPlay('elPop', 120)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      thump(vary(165, 0.08), 52, 0.12, 0.28, 0, 0);
      hiss({ dur: 0.18, vol: 0.05, type: 'lowpass', freq: 2100, to: 300, pan, pri: 0 });
    },
    // v0.33 속성의 특기: 벼락 · 얼음이 깨짐 · 회오리가 나감 · 두 번째 폭발
    traitBolt: (detail, listenerX) => {
      if (!canPlay('traitBolt', 110)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      hiss({ dur: 0.06, vol: 0.06, type: 'highpass', freq: 3000, attack: 0.001, pan, pri: 0 });
      tone({ freq: vary(96, 0.1), to: 44, type: 'sawtooth', dur: 0.16, vol: 0.036, filter: { type: 'bandpass', freq: 1200, q: 1.4 }, pan, pri: 0 });
      thump(vary(120, 0.06), 44, 0.14, 0.22, 0.02, 0);
    },
    traitShatter: (detail, listenerX) => {
      if (!canPlay('traitShatter', 200)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      hiss({ dur: 0.12, vol: 0.045, type: 'highpass', freq: 4200, attack: 0.001, pan, pri: 0 });
      [0, 0.03, 0.07].forEach((d, i) => tone({ freq: vary(noteHz(31 - i * 5), 0.03), type: 'triangle', dur: 0.09, vol: 0.02, attack: 0.001, delay: d, pan: pan + (i - 1) * 0.2, pri: 0 }));
    },
    traitGust: (detail, listenerX) => {
      if (!canPlay('traitGust', 420)) return;
      hiss({ dur: 0.5, vol: 0.036, type: 'bandpass', freq: 620, to: 1700, q: 1.1, attack: 0.14, spin: { rate: 2.6, depth: 0.5 }, pan: sidePan(detail, listenerX) * 0.5, pri: 0 });
    },
    traitBoom: (detail, listenerX) => {
      if (!canPlay('traitBoom', 160)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      thump(vary(138, 0.06), 34, 0.26, 0.42, 0, 1);
      hiss({ dur: 0.32, vol: 0.075, type: 'lowpass', freq: 2400, to: 220, attack: 0.002, pan, pri: 1 });
    },
    // ── v0.33 보스 특기(core/bossSpecial.js) ── 예고(dur초)는 무엇이 오는지 재료로 들리고, 끝나기 0.25초 전에 모두 같은 '틱'이 난다
    moveWarn: (detail, listenerX) => {
      const kind = detail?.kind;
      if (!canPlay(`moveWarn-${kind}`, 300)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      const dur = Math.max(0.4, Math.min(1.6, Number(detail?.dur) || 1.1));
      if (SHORE_WARN[kind]) SHORE_WARN[kind](dur, pan);
      else if (kind === 'burrDrop') tone({ freq: 1500, to: 380, type: 'sine', dur: dur * 0.8, vol: 0.03, attack: dur * 0.45, delay: dur * 0.2, pan, pri: 2 }); // 하늘에서 내려오는 휘파람
      else if (kind === 'shadowRoll') for (const side of [-1, 1]) hiss({ dur, vol: 0.055, type: 'bandpass', freq: 170, to: 620, q: 1.7, attack: dur * 0.8, trem: { rate: 11, depth: 0.7 }, pan: side * 0.7, pri: 2 });
      else if (kind === 'queenSwing') {
        creak(0.05, 38, 92, dur * 0.9, 0.05, pan, 2);
        tone({ freq: 230, to: 540, type: 'triangle', dur, vol: 0.024, attack: dur * 0.8, pan, pri: 2 });
      } else if (kind === 'webSnap') {
        // 줄이 하나씩 걸리고 점점 팽팽해진다
        for (let i = 0; i < 5; i++) tone({ freq: noteHz(10 + i * 3), type: 'triangle', dur: 0.06, vol: 0.02, attack: 0.002, delay: i * 0.07, pan: pan + (i - 2) * 0.15, pri: 1 });
        tone({ freq: 300, to: 820, type: 'sawtooth', dur, vol: 0.022, attack: dur * 0.85, filter: { type: 'bandpass', freq: 1700, q: 2.4 }, pan, pri: 2 });
      } else if (kind === 'blade') {
        // 등껍질이 열리고 날개가 떤다
        tone({ freq: 72, to: 132, type: 'sawtooth', dur, vol: 0.06, attack: dur * 0.7, filter: { freq: 420, to: 1700 }, pan, pri: 2 });
        hiss({ dur, vol: 0.05, type: 'bandpass', freq: 700, to: 1500, q: 1, attack: dur * 0.6, trem: { rate: 26, depth: 0.8 }, pan, pri: 2 });
      } else if (kind === 'starRow') for (const [i, freq] of [1900, 2500, 2100].entries()) tone({ freq, to: freq * 0.3, type: 'sine', dur: dur * 0.75, vol: 0.017, attack: 0.25, delay: dur * 0.2 + i * 0.08, pan: (i - 1) * 0.5, pri: 2 });
      else {
        // 뿔을 쳐드는 동안 땅이 떤다
        tone({ freq: 38, to: 78, type: 'sawtooth', dur, vol: 0.08, attack: dur * 0.75, filter: { freq: 220, to: 620 }, pan, pri: 3 });
        hiss({ dur, vol: 0.06, type: 'lowpass', freq: 160, to: 420, attack: dur * 0.8, trem: { rate: 13, depth: 0.6 }, pan, pri: 2 });
      }
      tone({ freq: 2100, type: 'sine', dur: 0.05, vol: 0.034, delay: dur - 0.25, pan, pri: 2 });
    },
    // 모양이 움직이기 시작한 순간: 그림자가 구름 · 그네가 훑고 지나감 · 거미줄이 한꺼번에 튕김
    moveGo: (detail, listenerX) => {
      const kind = detail?.kind;
      if (!canPlay(`moveGo-${kind}`, 300)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      if (SHORE_GO[kind]) SHORE_GO[kind](pan);
      else if (kind === 'webSnap') {
        hiss({ dur: 0.12, vol: 0.1, type: 'highpass', freq: 2600, attack: 0.001, pri: 2 });
        for (const side of [-1, 1]) tone({ freq: vary(820, 0.05), to: 180, type: 'triangle', dur: 0.24, vol: 0.05, attack: 0.001, pan: side * 0.4, pri: 2 });
        thump(170, 60, 0.18, 0.18, 0, 2);
      } else if (kind === 'queenSwing') {
        hiss({ dur: 0.95, vol: 0.15, type: 'bandpass', freq: 260, to: 1500, q: 0.8, attack: 0.42, pan, panTo: -pan, pri: 3 });
        thump(80, 40, 0.16, 0.7, 0.2, 2);
      } else {
        hiss({ dur: 0.9, vol: 0.085, type: 'lowpass', freq: 620, to: 190, q: 0.9, attack: 0.06, trem: { rate: 16, depth: 0.7 }, pan, panTo: -pan, pri: 2 });
        thump(84, 44, 0.12, 0.35, 0, 2);
      }
    },
    // 뿔로 땅을 친다: 쿵 소리 뒤로 돌이 쏟아지며 멀어진다
    moveRing: detail => {
      if (!canPlay('moveRing', 300)) return;
      if (detail?.kind === 'wrap') { // 똬리가 조여든다
        hiss({ dur: 2, vol: 0.1, type: 'bandpass', freq: 700, to: 1700, q: 1.1, attack: 0.5, trem: { rate: 17, depth: 0.7 }, pan: -0.7, panTo: 0.7, pri: 3 });
        tone({ freq: 44, to: 82, type: 'sawtooth', dur: 2, vol: 0.06, attack: 1.4, filter: { freq: 240, to: 620 }, pri: 3 });
        return;
      }
      thump(98, 26, 0.5, 0.85, 0, 3);
      hiss({ dur: 0.9, vol: 0.13, type: 'lowpass', freq: 1500, to: 130, attack: 0.004, trem: { rate: 15, depth: 0.5 }, pri: 3 });
      for (let i = 0; i < 6; i++) hiss({ dur: 0.06, vol: 0.05 - i * 0.005, type: 'bandpass', freq: vary(620, 0.3), q: 3, delay: 0.1 + i * 0.11, pan: (i % 2 ? 1 : -1) * 0.3, pri: 1 });
    },
    burrToss: (detail, listenerX) => {
      if (!canPlay('burrToss', 300)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      thump(190, 62, 0.26, 0.24, 0, 2);
      hiss({ dur: 0.34, vol: 0.09, type: 'bandpass', freq: 520, to: 2700, q: 0.9, attack: 0.02, pan, pri: 2 });
    },
    windBlade: (detail, listenerX) => {
      if (!canPlay('windBlade', 220)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      for (let i = 0; i < 3; i++) hiss({ dur: 0.2, vol: 0.065, type: 'bandpass', freq: vary(1100, 0.08), to: 4200, q: 1.8, attack: 0.03, delay: i * 0.045, pan: pan + (i - 1) * 0.2, pri: 2 });
      thump(130, 56, 0.12, 0.2, 0, 1);
    },
    // 진화(그림 evoFx.js와 같은 박자): 0.36초에 속성이 날아와 붙고 → 0.84초까지 점점 빨리 번쩍이다가 → 새 모습이 튀어나오며 팡파르 → 1.24초에 화면을 쓴다(fuseWipe). 속성마다 마지막 음색이 다르다
    fused: detail => {
      if (!canPlay('fused', 600)) return;
      duck(0.7, 3.2);
      for (const side of [-1, 1]) hiss({ dur: 0.34, vol: 0.05, type: 'bandpass', freq: 500, to: 2600, q: 1.1, attack: 0.28, pan: side * 0.7, pri: 3 });
      thump(210, 90, 0.07, 0.34, 0.35, 3);
      for (let i = 1; i <= 8; i++) tone({ freq: noteHz(i * 2), type: 'triangle', dur: 0.06, vol: 0.018 + i * 0.003, attack: 0.003, delay: 0.36 + 0.48 * (i / 9) ** (1 / 1.7), pri: 3 });
      transformSynth(0.34);
      if (!playSting('evolve', { sfx: true, gain: 0.95, delay: 0 })) goldReveal(0.5); // 팡파르는 0.9초에 커진다: 새 모습이 튀어나오는 때
      const d = 0.94;
      if (detail?.el === 'thunder') for (let i = 0; i < 4; i++) tone({ freq: 90 + i * 30, type: 'sawtooth', dur: 0.09, vol: 0.04, delay: d + i * 0.07, filter: { type: 'bandpass', freq: 1700 + i * 300, q: 3 }, pan: (i % 2 ? 0.5 : -0.5), pri: 2 });
      else if (detail?.el === 'flame') hiss({ dur: 0.9, vol: 0.075, type: 'lowpass', freq: 300, to: 2300, attack: 0.2, delay: d, trem: { rate: 16, depth: 0.4 }, pri: 2 });
      else if (detail?.el === 'frost') [24, 28, 31, 36].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.4, vol: 0.028, delay: d + i * 0.05, pan: (i - 1.5) * 0.3, pri: 2 }));
      else if (detail?.el === 'venom') for (let i = 0; i < 5; i++) tone({ freq: vary(300 + i * 60, 0.05), to: 620 + i * 70, type: 'sine', dur: 0.1, vol: 0.035, delay: d + i * 0.08, pan: (i - 2) * 0.25, pri: 2 });
      else if (detail?.el === 'gust') hiss({ dur: 1, vol: 0.075, type: 'bandpass', freq: 500, to: 2400, q: 1.2, attack: 0.3, delay: d, spin: { rate: 2.2, depth: 0.8 }, pri: 2 });
      else [0, 0.09, 0.2].forEach((t, i) => thump(160 - i * 20, 44, 0.18, 0.36, d + t, 2));
    },
    fuseWipe: () => {
      if (!canPlay('fuseWipe', 600)) return;
      thump(96, 28, 0.55, 0.85, 0, 3);
      hiss({ dur: 0.9, vol: 0.14, type: 'lowpass', freq: 3200, to: 160, attack: 0.006, pri: 3 });
      [0, 7, 12, 16, 19].forEach((semi, i) => bell(semi, 0.045, 0.05 + i * 0.05, 0.9, 3));
    },
    // ── v0.27 스테이지 단계 ── 돌풍: 멀리서 일어나 화면을 훑고 지나간다 · 별똥별: 높은 데서 내려오는 휘파람과 유리알 부서지는 착지
    windWarn: detail => {
      const from = -Math.sign(detail?.dx || 1) * 0.5;
      hiss({ dur: 1.7, vol: 0.07, type: 'bandpass', freq: 320, to: 900, q: 1.3, attack: 1.2, pan: from, pri: 2 });
      tone({ freq: 330, to: 440, type: 'sine', dur: 1.5, vol: 0.014, attack: 1, vib: { rate: 3, depth: 16 }, pan: from, pri: 1 });
    },
    windBlow: detail => {
      const from = -Math.sign(detail?.dx || 1) * 0.5;
      const dur = Number(detail?.dur) || 5;
      hiss({ dur, vol: 0.13, type: 'bandpass', freq: 700, to: 460, q: 0.8, attack: 0.5, pan: from, panTo: -from, wobble: { rate: 0.9, depth: 260 }, pri: 2 });
      hiss({ dur: dur * 0.8, vol: 0.045, type: 'highpass', freq: 2600, delay: 0.2, attack: 0.9, pan: from, panTo: -from, pri: 1 });
    },
    starFall: (detail, listenerX) => {
      if (!canPlay('starFall', 260)) return;
      const lead = Math.max(0, (Number(detail?.dur) || 1.4) - 0.95);
      tone({ freq: 2300, to: 560, type: 'sine', dur: 0.95, vol: 0.026, attack: 0.25, delay: lead, pan: sidePan(detail, listenerX), pri: 2 });
    },
    starHit: (detail, listenerX) => {
      if (!canPlay('starHit', 90)) return;
      const pan = sidePan(detail, listenerX);
      thump(150, 44, 0.24, 0.35, 0, 2);
      hiss({ dur: 0.3, vol: 0.08, type: 'highpass', freq: 2400, pan, pri: 2 });
      [19, 24, 28].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.4, vol: 0.026, delay: 0.03 + i * 0.05, pan, pri: 1 }));
    },
    // ── v0.32 단계마다 나오는 몹 ── 메뚜기: 마른 날개 비비는 소리가 떼로 다가온다 · 뛸 때는 작은 용수철
    hopperPack: (detail, listenerX) => {
      if (!canPlay('hopperPack', 900)) return;
      const pan = sidePan(detail, listenerX);
      for (let i = 0; i < 9; i++) hiss({ dur: 0.05, vol: 0.05 + 0.004 * i, type: 'bandpass', freq: vary(4300, 0.12), q: 5, delay: i * 0.07 + (i % 3) * 0.015, pan, pri: 2 });
      tone({ freq: 150, to: 210, type: 'sawtooth', dur: 0.6, vol: 0.026, attack: 0.2, filter: { freq: 700, to: 1200 }, pan, pri: 1 });
    },
    hopperJump: (detail, listenerX) => {
      if (!canPlay('hopperJump', 130)) return;
      tone({ freq: vary(210, 0.1), to: 520, type: 'triangle', dur: 0.1, vol: 0.036, pan: sidePan(detail, listenerX), pri: 0 });
    },
    // 박쥐: 높은 찍찍 소리가 점점 잦아지고(예고 동안), 가죽 날개가 한꺼번에 지나간다
    batWarn: (detail, listenerX) => {
      if (!canPlay('batWarn', 500)) return;
      const pan = sidePan(detail, listenerX);
      const dur = Number(detail?.dur) || 1.2;
      for (let i = 0; i < 8; i++) {
        const at = dur * (1 - (1 - i / 8) ** 1.6);
        tone({ freq: vary(3300, 0.1), to: vary(2500, 0.1), type: 'square', dur: 0.045, vol: 0.011 + 0.0012 * i, delay: at, filter: { freq: 5200 }, pan: pan + (i % 2 ? 0.14 : -0.14), pri: 2 });
      }
      hiss({ dur: dur + 0.1, vol: 0.05, type: 'bandpass', freq: 380, to: 900, q: 1.4, attack: dur * 0.85, pan, pri: 1 });
    },
    batFly: (detail, listenerX) => {
      if (!canPlay('batFly', 400)) return;
      const pan = sidePan(detail, listenerX);
      for (let i = 0; i < 6; i++) hiss({ dur: 0.07, vol: 0.085 - i * 0.008, type: 'lowpass', freq: 900, to: 260, delay: i * 0.075, pan: pan * (1 - i / 3), pri: 2 });
      hiss({ dur: 0.6, vol: 0.07, type: 'bandpass', freq: 1500, to: 420, q: 0.8, attack: 0.05, pan, panTo: -pan, pri: 2 });
    },
    // 별벌레가 별을 부른다: 유리알 세 음이 불안하게 올라간다 · 별을 삼키면 꿀꺽 · 내가 주우면 환하게 터진다
    starbugCall: (detail, listenerX) => {
      if (!canPlay('starbugCall', 400)) return;
      const pan = sidePan(detail, listenerX);
      [12, 18, 23].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.32, vol: 0.026, delay: i * 0.12, vib: { rate: 9, depth: 22 }, pan, pri: 2 }));
    },
    starEat: (detail, listenerX) => {
      if (!canPlay('starEat', 200)) return;
      const pan = sidePan(detail, listenerX);
      tone({ freq: 620, to: 130, type: 'triangle', dur: 0.22, vol: 0.06, pan, pri: 1 });
      tone({ freq: 90, to: 150, type: 'sawtooth', dur: 0.4, vol: 0.045, delay: 0.16, attack: 0.05, filter: { freq: 420, to: 760 }, pan, pri: 1 });
    },
    starPick: () => {
      if (!canPlay('starPick', 120)) return;
      thump(150, 40, 0.34, 0.42, 0, 2);
      hiss({ dur: 0.4, vol: 0.1, type: 'highpass', freq: 2600, to: 900, pri: 2 });
      [12, 16, 19, 24].forEach((semi, i) => bell(semi, 0.055, i * 0.045, 0.55, 2));
    },
    // 거미 알이 갈라진다: 마른 껍질 두 번, 새끼들이 흩어지는 잔 발소리
    eggHatch: (detail, listenerX) => {
      if (!canPlay('eggHatch', 160)) return;
      const pan = sidePan(detail, listenerX);
      [0, 0.09].forEach((at, i) => hiss({ dur: 0.05, vol: 0.075 + i * 0.02, type: 'bandpass', freq: 2300 - i * 500, q: 1.6, delay: at, pan, pri: 1 }));
      for (let i = 0; i < 6; i++) hiss({ dur: 0.02, vol: 0.026, type: 'bandpass', freq: vary(3400, 0.2), q: 3, delay: 0.17 + i * 0.045, pan: pan + (i % 2 ? 0.12 : -0.12), pri: 0 });
    },
    // 보스가 지나간 길에 불이 붙는다(잇달아 떨어지므로 성기게 낸다)
    fireDrop: (detail, listenerX) => {
      if (!canPlay('fireDrop', 210)) return;
      const pan = sidePan(detail, listenerX);
      hiss({ dur: 0.34, vol: 0.055, type: 'lowpass', freq: 520, to: 1500, attack: 0.05, pan, pri: 1 });
      thump(92, 50, 0.1, 0.13, 0, 0);
    },
    // 마지막에 함께 온 작은 보스가 쓰러진다
    guestKilled: (detail, listenerX) => {
      if (!canPlay('guestKilled', 300)) return;
      const pan = sidePan(detail, listenerX);
      thump(120, 34, 0.42, 0.55, 0, 2);
      hiss({ dur: 0.5, vol: 0.12, type: 'lowpass', freq: 2600, to: 220, pan, pri: 2 });
      [7, 12, 19].forEach((semi, i) => bell(semi, 0.05, 0.12 + i * 0.07, 0.6, 2));
    },
    // 어둠 속에서 눈을 뜬다: 낮게 깔린 불협 두 음 + 불씨가 확 붙는 소리
    cineEyes: () => {
      if (!canPlay('cineEyes', 500)) return;
      tone({ freq: noteHz(-26), type: 'sawtooth', dur: 0.7, vol: 0.07, attack: 0.02, filter: { freq: 300, to: 900 }, pri: 3 });
      tone({ freq: noteHz(-20), type: 'sawtooth', dur: 0.7, vol: 0.05, attack: 0.02, filter: { freq: 300, to: 1100 }, pri: 3 });
      hiss({ dur: 0.5, vol: 0.08, type: 'bandpass', freq: 500, to: 1600, q: 0.8, attack: 0.05, pri: 3 });
    },
    // 여덟 눈이 하나씩: 유리알 같은 소리가 차례로 높아진다
    cineEye: detail => {
      const i = Math.max(0, Math.min(7, Number(detail?.i) || 0));
      tone({ freq: noteHz([0, 1, 5, 6, 10, 11, 15, 18][i]), type: 'triangle', dur: 0.34, vol: 0.05 + i * 0.004, attack: 0.002, pan: (i % 2 ? 1 : -1) * 0.35, pri: 3 });
      tone({ freq: noteHz([-24, -23, -19, -18, -14, -13, -9, -6][i]), type: 'sine', dur: 0.4, vol: 0.05, attack: 0.01, pri: 3 });
    },
    // 어둠 속 발소리: 한 걸음마다 더 크게
    cineStep: detail => {
      const k = 0.7 + 0.25 * (Number(detail?.i) || 0);
      thump(74, 26, 0.42 * k, 0.8, 0, 3);
      hiss({ dur: 0.5, vol: 0.1 * k, type: 'lowpass', freq: 700, to: 110, pri: 3 });
      tone({ freq: 220, to: 150, type: 'square', dur: 0.06, vol: 0.02 * k, filter: { freq: 900 }, delay: 0.02, pri: 2 });
    },
    // v0.33 왕집게 등장: 어둠 속에서 큰 집게가 두 번 맞부딪는다
    cineSnap: detail => {
      const i = Number(detail?.i) || 0;
      clack(0, 0.13 + i * 0.05, 0.62 - i * 0.08, i ? 0.25 : -0.25, 3);
      thump(120, 46, 0.18 + i * 0.08, 0.3, 0.01, 3);
    },
    // 왕문어 머리의 등불이 깜박인다 · 이무기 뒤로 번개가 친다
    cineLamp: detail => {
      if (detail?.kind === 'imugi') {
        thunderclap(0, 1.5, 0, 3);
        hiss({ dur: 1.4, vol: 0.12, type: 'lowpass', freq: 420, to: 90, attack: 0.05, trem: { rate: 9, depth: 0.5 }, delay: 0.08, pri: 3 });
        return;
      }
      const i = Math.max(0, Math.min(2, Number(detail?.i) || 0));
      tone({ freq: noteHz([-12, -7, 0][i]), type: 'triangle', dur: 0.5, vol: 0.055 + i * 0.01, attack: 0.03, vib: { rate: 6, depth: 6 }, pri: 3 });
      hiss({ dur: 0.3, vol: 0.05, type: 'bandpass', freq: 500, to: 1300, attack: 0.05, pri: 2 });
      bubbles(0.05, 0.3, 3, 0.035, 0, 320);
    },
    // 이무기가 바다에서 몸을 일으킨다
    cineRise: () => {
      if (!canPlay('cineRise', 800)) return;
      duck(0.5, 1.6);
      hiss({ dur: 1.7, vol: 0.18, type: 'lowpass', freq: 180, to: 1500, q: 0.8, attack: 1, trem: { rate: 8, depth: 0.35 }, pri: 3 });
      tone({ freq: 34, to: 74, type: 'sawtooth', dur: 1.6, vol: 0.09, attack: 1.2, filter: { freq: 180, to: 520 }, pri: 3 });
      bubbles(0.2, 1.2, 8, 0.045, 0, 240, 2);
    },
    // ── v0.33 갯마을 보스 · 몹 · 물때 ──
    // 왕집게가 큰 집게를 치켜든다(내리찍기 예고)
    crabClaw: (detail, listenerX) => {
      if (!canPlay('crabClaw', 300)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      const dur = Math.max(0.4, Math.min(1.6, Number(detail?.dur) || 1));
      creak(0, 36, 82, dur * 0.85, 0.055, pan, 2);
      tone({ freq: 2100, type: 'sine', dur: 0.05, vol: 0.034, delay: dur - 0.25, pan, pri: 2 });
    },
    // 왕문어: 먹물 속으로 숨음 · 솟구침 · 화면에 먹물
    octoHide: (detail, listenerX) => {
      if (!canPlay('octoHide', 300)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      hiss({ dur: 0.7, vol: 0.13, type: 'lowpass', freq: 1600, to: 140, attack: 0.04, pan, pri: 2 });
      [700, 560, 440, 340].forEach((hz, i) => tone({ freq: hz, to: hz * 0.6, type: 'sine', dur: 0.09, vol: 0.04, delay: 0.1 + i * 0.09, pan, pri: 1 }));
    },
    octoBurst: (detail, listenerX) => {
      if (!canPlay('octoBurst', 300)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      thump(96, 32, 0.4, 0.5, 0, 3);
      slosh(0, 0.6, 0.17, pan, 3);
      stretchy(0, 0.3, 0.06, pan);
    },
    inkScreen: () => {
      if (!canPlay('inkScreen', 800)) return;
      duck(0.35, 1.2);
      hiss({ dur: 0.18, vol: 0.18, type: 'lowpass', freq: 2200, to: 300, attack: 0.002, pri: 3 });
      thump(140, 50, 0.24, 0.24, 0, 2);
      [0.12, 0.22, 0.34, 0.5].forEach((d, i) => plip(d, 0.045, (i % 2 ? 1 : -1) * 0.5, 380, 1));
    },
    // 이무기: 가라앉음 · 떠오름 · 물덩이를 머금음 · 뱉음
    imugiSink: () => {
      if (!canPlay('imugiSink', 500)) return;
      thump(70, 28, 0.3, 0.9, 0, 3);
      slosh(0, 1, 0.16, 0, 3);
      bubbles(0.3, 0.9, 7, 0.045, 0, 280);
    },
    imugiSurface: () => {
      if (!canPlay('imugiSurface', 500)) return;
      slosh(0, 0.8, 0.18, 0, 3);
      roar(0.5, 0.62);
    },
    imugiSpitAim: (detail, listenerX) => {
      if (!canPlay('imugiSpitAim', 300)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      const dur = Math.max(0.4, Math.min(1.4, Number(detail?.dur) || 0.8));
      bubbles(0, dur, 8, 0.045, pan, 280);
      tone({ freq: 58, to: 104, type: 'sawtooth', dur, vol: 0.05, attack: dur * 0.8, filter: { type: 'bandpass', freq: 300, to: 760, q: 1.6 }, pan, pri: 2 });
    },
    imugiSpit: (detail, listenerX) => {
      if (!canPlay('imugiSpit', 200)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      thump(210, 80, 0.18, 0.16, 0, 2);
      hiss({ dur: 0.3, vol: 0.11, type: 'bandpass', freq: 800, to: 2400, attack: 0.02, pan, pri: 2 });
    },
    bubblePop: (detail, listenerX) => {
      if (canPlay('bubblePop', 70)) plip(0, 0.05, sidePan(detail, listenerX) * 0.6, 820, 0);
    },
    // 가시조개: 숨음 · 올라옴 · 가시를 뱉음
    clamDig: (detail, listenerX) => {
      if (canPlay('clamDig', 260)) hiss({ dur: 0.4, vol: 0.035, type: 'lowpass', freq: 900, to: 260, attack: 0.1, trem: { rate: 14, depth: 0.6 }, pan: sidePan(detail, listenerX) * 0.7, pri: 0 });
    },
    clamRise: (detail, listenerX) => {
      if (!canPlay('clamRise', 200)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      hiss({ dur: 0.35, vol: 0.05, type: 'lowpass', freq: 500, to: 1300, attack: 0.25, trem: { rate: 16, depth: 0.6 }, pan, pri: 1 });
      plip(0.2, 0.04, pan, 520, 1);
    },
    clamFire: (detail, listenerX) => {
      if (!canPlay('clamFire', 120)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      clack(0, detail?.elite ? 0.07 : 0.05, detail?.elite ? 0.8 : 1.15, pan, 1);
      hiss({ dur: 0.12, vol: 0.05, type: 'bandpass', freq: 2800, to: 1100, q: 1.6, attack: 0.002, pan, pri: 1 });
    },
    // 해파리가 물속으로 숨어 헤엄쳐 온다
    jellyDive: (detail, listenerX) => {
      if (!canPlay('jellyDive', 160)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      hiss({ dur: 0.3, vol: 0.045, type: 'lowpass', freq: 1500, to: 300, attack: 0.03, pan, pri: 1 });
      [560, 430].forEach((hz, i) => tone({ freq: hz, to: hz * 0.6, type: 'sine', dur: 0.08, vol: 0.03, delay: i * 0.08, pan, pri: 0 }));
    },
    // 물때: 종이 두 번 울리고 바다가 다가온다 → 밀려든다 → 빠진다
    tideWarn: detail => {
      if (!canPlay('tideWarn', 2000)) return;
      const dur = Math.max(2, Math.min(9, Number(detail?.dur) || 7));
      [0, 0.75].forEach(d => {
        tone({ freq: noteHz(-5), type: 'triangle', dur: 1.3, vol: 0.075, attack: 0.002, delay: d, pri: 3 });
        tone({ freq: noteHz(-5) * 2.76, type: 'sine', dur: 0.5, vol: 0.03, attack: 0.002, delay: d, pri: 2 });
      });
      hiss({ dur: dur + 0.4, vol: 0.13, type: 'lowpass', freq: 130, to: 620, q: 0.8, attack: dur * 0.92, trem: { rate: 0.8, depth: 0.25 }, pri: 3 });
    },
    tideWave: () => {
      if (!canPlay('tideWave', 2000)) return;
      duck(0.45, 1.8);
      thump(60, 26, 0.42, 1.5, 0, 3);
      hiss({ dur: 2.4, vol: 0.24, type: 'lowpass', freq: 1900, to: 260, q: 0.7, attack: 0.5, trem: { rate: 5, depth: 0.25 }, pan: -0.4, panTo: 0.4, pri: 3 });
      hiss({ dur: 1.8, vol: 0.07, type: 'bandpass', freq: 3200, to: 1100, q: 0.7, attack: 0.6, delay: 0.1, pri: 2 });
    },
    tideEbb: () => {
      if (!canPlay('tideEbb', 2000)) return;
      hiss({ dur: 2.8, vol: 0.09, type: 'lowpass', freq: 1200, to: 180, q: 0.8, attack: 0.5, trem: { rate: 1.3, depth: 0.4 }, pri: 2 });
      bubbles(0.8, 1.6, 6, 0.03, 0, 420);
    },
    tideRide: () => { // 물마루가 배를 들어 올려 밀어 준다: 철썩 뒤로 쭉 미끄러져 오른다
      if (!canPlay('tideRide', 800)) return;
      slosh(0, 0.8, 0.2, 0, 3);
      thump(96, 40, 0.24, 0.4, 0, 2);
      hiss({ dur: 0.9, vol: 0.09, type: 'bandpass', freq: 500, to: 2600, q: 0.8, attack: 0.5, delay: 0.1, pri: 2 });
      tone({ freq: noteHz(-5), to: noteHz(7), type: 'triangle', dur: 0.7, vol: 0.05, attack: 0.3, delay: 0.12, pri: 2 });
    },
    // ── v0.34 배와 바다의 떼 ──
    boatHop: (detail, listenerX) => { // 배에 오르내린다: 널빤지를 딛는 소리와 찰랑
      if (!canPlay('boatHop', 130)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      knock(0, 172, 0.075, pan);
      slosh(0.03, 0.32, 0.075, pan, 1);
    },
    // 뱃머리로 들이받는다: 뱃전의 '퉁'과 물보라, 이어서 받을수록 한 음씩 오르는 맑은 소리. 대장과 보스는 배가 울리도록 크게
    shipRam: (detail, listenerX) => {
      const pan = sidePan(detail, listenerX) * 0.4;
      if (detail?.big) {
        if (!canPlay('shipRamBig', 240)) return;
        thump(104, 34, 0.42, 0.5, 0, 3);
        knock(0, 126, 0.14, pan);
        creak(0.04, 58, 34, 0.35, 0.05, pan, 2);
        slosh(0.02, 0.5, 0.13, pan, 2);
        return;
      }
      if (!canPlay('shipRam', 55)) return;
      thump(168, 66, 0.17, 0.11, 0, 2);
      hiss({ dur: 0.13, vol: 0.06, type: 'bandpass', freq: 1700, to: 520, q: 0.8, attack: 0.002, pan, pri: 1 });
      const step = AUDIO_PENTA[Math.max(0, Math.min(12, (Number(detail?.combo) || 1) - 1))];
      tone({ freq: noteHz(step), type: 'triangle', dur: 0.16, vol: 0.05, attack: 0.002, pan, pri: 2 });
    },
    shipSting: (detail, listenerX) => { // 해파리에 감전된다: 지직거리다 뚝
      if (!canPlay('shipSting', 300)) return;
      const pan = sidePan(detail, listenerX) * 0.4;
      duck(0.35, 0.6);
      tone({ freq: 92, type: 'sawtooth', dur: 0.55, vol: 0.09, attack: 0.002, filter: { type: 'bandpass', freq: 1500, to: 500, q: 0.8 }, vib: { rate: 47, depth: 40 }, pan, pri: 3 });
      hiss({ dur: 0.5, vol: 0.1, type: 'highpass', freq: 2600, to: 5200, attack: 0.002, trem: { rate: 38, depth: 0.85 }, pan, pri: 3 });
      thump(150, 46, 0.26, 0.24, 0, 2);
    },
    // 날치 떼: 물속으로 다가온다 → 지느러미를 편다(예고) → 한꺼번에 뛰어오른다. 물이 빠지면 뻘에서 파닥인다
    schoolCome: (detail, listenerX) => {
      if (canPlay('schoolCome', 900)) bubbles(0, 0.7, 6, 0.03, sidePan(detail, listenerX) * 0.8, 340, 1);
    },
    fishAim: (detail, listenerX) => {
      if (!canPlay('fishAim', 180)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      const dur = Math.max(0.25, Math.min(1, Number(detail?.dur) || 0.42));
      hiss({ dur, vol: 0.075, type: 'bandpass', freq: 900, to: 3000, q: 1.3, attack: dur * 0.8, trem: { rate: 32, depth: 0.85 }, pan, pri: 2 });
      tone({ freq: noteHz(2), to: noteHz(9), type: 'triangle', dur, vol: 0.026, attack: dur * 0.8, pan, pri: 1 });
    },
    fishLeap: (detail, listenerX) => {
      if (!canPlay('fishLeap', 160)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      slosh(0, 0.36, 0.11, pan, 2);
      hiss({ dur: 0.5, vol: 0.055, type: 'bandpass', freq: 2600, to: 1100, q: 1, attack: 0.03, trem: { rate: 26, depth: 0.8 }, pan, pri: 1 });
    },
    fishFlop: (detail, listenerX) => {
      if (!canPlay('fishFlop', 110)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      thump(210, 96, 0.08, 0.07, 0, 0);
      hiss({ dur: 0.06, vol: 0.04, type: 'bandpass', freq: 1500, to: 700, attack: 0.002, pan, pri: 0 });
    },
    // 게 구멍이 끓는다 → 게가 튀어나온다
    crabHole: (detail, listenerX) => {
      if (!canPlay('crabHole', 260)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      bubbles(0, Math.max(0.5, Math.min(1.4, Number(detail?.dur) || 0.9)), 7, 0.045, pan, 230, 2);
    },
    crabPop: (detail, listenerX) => {
      if (!canPlay('crabPop', 90)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      plip(0, 0.045, pan, 300, 1);
      clack(0.05, 0.028, 1.5, pan, 0);
    },
    bloom: () => { // 해파리 밭이 물속에서 빛나며 떠오른다: 유리 같은 음이 번갈아 올라온다
      if (!canPlay('bloom', 1500)) return;
      [-5, 2, 6, 11, 14].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 1.1, vol: 0.04, attack: 0.35, delay: i * 0.16, vib: { rate: 5, depth: 9 }, pan: (i % 2 ? 1 : -1) * 0.35, pri: 2 }));
      bubbles(0.2, 1.2, 7, 0.03, 0, 300);
    },
    starSplash: (detail, listenerX) => { // 바다에 별이 떨어졌다: 깊은 '풍덩'과 퍼지는 물결
      if (!canPlay('starSplash', 200)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      thump(84, 28, 0.36, 0.55, 0, 3);
      slosh(0, 0.9, 0.18, pan, 3);
      bubbles(0.3, 0.7, 5, 0.035, pan, 280);
    },
    castaway: (detail, listenerX) => { // 물에 뜬 사람이 부른다: 멀리서 '어이, 어이'
      if (!canPlay('castaway', 2500)) return;
      const pan = sidePan(detail, listenerX) * 0.8;
      [0, 0.34].forEach(d => tone({ freq: noteHz(-3), bend: [[0.07, noteHz(1)], [0.24, noteHz(-1)]], type: 'triangle', dur: 0.26, vol: 0.045, attack: 0.03, delay: d, filter: { type: 'bandpass', freq: 900, q: 0.8 }, vib: { rate: 6, depth: 5 }, pan, pri: 2 }));
    },
    tideSweep: detail => { // 벌레가 물에 휩쓸린다: 많을수록 길게
      if (!canPlay('tideSweep', 140)) return;
      bubbles(0, 0.5, Math.max(2, Math.min(7, Math.round((Number(detail?.count) || 1) / 2))), 0.05, 0, 520);
    },
    tideHaul: detail => { // 쓸려 간 자리에 진주가 남았다
      if (!canPlay('tideHaul', 800)) return;
      const n = Math.max(1, Math.min(6, Number(detail?.pearls) || 1));
      for (let i = 0; i < Math.min(5, n + 2); i++) bell([0, 4, 7, 12, 16][i], 0.055, i * 0.08, 0.7, 2);
    },
    tideBoss: () => { // 보스가 물결에 비틀거린다
      if (!canPlay('tideBoss', 800)) return;
      slosh(0, 0.8, 0.2, 0, 3);
      thump(84, 30, 0.4, 0.7, 0, 3);
      creak(0.1, 60, 30, 0.5, 0.05, 0, 2);
    },
    shellOpen: (detail, listenerX) => { // 조가비를 열었다
      if (!canPlay('shellOpen', 160)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      clack(0, 0.07, 1.1, pan, 2);
      bell(detail?.drop === 'pearl' ? 12 : 7, 0.06, 0.06, 0.6, 2, pan);
      if (detail?.drop === 'pearl') bell(19, 0.045, 0.14, 0.7, 2, pan);
    },
    jarOpen: (detail, listenerX) => { // 떠내려온 항아리가 깨진다: 오지그릇 '짝' + 든 것
      if (!canPlay('jarOpen', 120)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      knock(0, 250, 0.08, pan);
      hiss({ dur: 0.08, vol: 0.05, type: 'highpass', freq: 2400, delay: 0.005, pan, pri: 2 });
      bell(detail?.drop === 'pearl' ? 12 : 7, 0.05, 0.07, 0.6, 2, pan);
      if (detail?.drop === 'pearl') bell(19, 0.04, 0.15, 0.7, 2, pan);
    },
    // 물속에 붙들렸던 막 보스가 떠난다(먹이를 놓침): 몸을 끌고 물로 돌아간다
    shoreBossLeave: (detail, listenerX) => {
      if (!canPlay('shoreBossLeave', 1000)) return;
      slosh(0, 1.4, 0.12, sidePan(detail, listenerX) * 0.6);
      bubbles(0.5, 1, 6, 0.04, 0, 300);
    },
    octoPhase2: () => {
      if (!canPlay('octoPhase2', 2000)) return;
      duck(0.45, 1.8);
      slosh(0, 0.6, 0.15, 0, 3);
      stretchy(0.05, 1, 0.08, 0, 3);
      roar(0.7, 0.95);
      drum(0.3, 0.9);
      drum(0.34, 1.15);
    },
    // 포효: 몸집마다 다르게(밤송이 거친 포효 · 거미 높은 비명 · 장수풍뎅이 깊은 울음) + 땅울림 + 불길
    cineRoar: detail => {
      if (!canPlay('cineRoar', 1000)) return;
      const kind = detail?.kind;
      if (kind === 'queenSpider') {
        tone({ freq: 880, to: 420, type: 'sawtooth', dur: 1.1, vol: 0.07, attack: 0.04, filter: { type: 'bandpass', freq: 1700, to: 900, q: 1.6 }, vib: { rate: 19, depth: 70 }, pri: 3 });
        tone({ freq: 1244, to: 587, type: 'sawtooth', dur: 0.95, vol: 0.04, attack: 0.05, filter: { type: 'bandpass', freq: 2400, to: 1200, q: 1.8 }, vib: { rate: 23, depth: 90 }, delay: 0.03, pri: 3 });
        roar(0.7, 1.1);
        skitter(0.1, 1.1, 0.05);
      } else if (kind === 'kingCrab') { // 큰 집게를 세 번 맞부딪고 목을 긁는다
        [0, 0.16, 0.32].forEach((d, i) => clack(d, 0.12 + i * 0.02, 0.6 - i * 0.05, (i - 1) * 0.25, 3));
        creak(0.05, 42, 26, 1, 0.07, 0, 3);
        roar(0.75, 1.35);
      } else if (kind === 'kingOcto') { // 물속에서 우는 듯 꿀렁이는 소리
        stretchy(0, 1.2, 0.09, 0, 3);
        roar(0.85, 0.95);
        bubbles(0.1, 1.2, 10, 0.05, 0, 260, 2);
      } else if (kind === 'imugi') { // 가장 깊고 길게, 위에 휘파람 같은 울음이 하나 얹힌다
        roar(1.25, 0.6);
        tone({ freq: noteHz(-3), bend: [[0.5, noteHz(4)], [1.5, noteHz(-8)]], type: 'triangle', dur: 1.7, vol: 0.06, attack: 0.2, vib: { rate: 5, depth: 14 }, pri: 3 });
        slosh(0.1, 1.6, 0.12, 0, 3);
      } else roar(1.15, kind === 'beetle' ? 0.72 : 1.2);
      thump(44, 24, 0.5, 1.6, 0.02, 3);
      hiss({ dur: 1.5, vol: 0.09, type: 'bandpass', freq: 380, to: 1500, q: 0.6, attack: 0.12, pri: 3 });
    },
    // 몸에 금이 가며 빛이 샌다(세 번, 점점 높게)
    cineCrack: detail => {
      const i = Math.max(0, Math.min(2, Number(detail?.i) || 0));
      hiss({ dur: 0.07, vol: 0.14, type: 'bandpass', freq: 2000 + i * 700, q: 2, pri: 3 });
      thump(150 + i * 40, 60, 0.24, 0.22, 0, 3);
      tone({ freq: noteHz([-12, -5, 0][i]), to: noteHz([0, 7, 12][i]), type: 'triangle', dur: 0.5, vol: 0.06, attack: 0.02, delay: 0.03, pri: 3 });
      if (i === 2) hiss({ dur: 0.4, vol: 0.07, type: 'highpass', freq: 600, to: 7000, attack: 0.36, delay: 0.02, pri: 3 });
    },
    // 불씨를 되찾았다: 따뜻한 종 셋이 화음으로, 모은 만큼 한 음씩 더 쌓인다
    emberGet: detail => {
      if (!canPlay('emberGet', 800)) return;
      const n = Math.max(1, Math.min(3, Number(detail?.n) || 1));
      duck(0.5, 1.6);
      [[0, 7, 12], [0, 7, 12, 16], [0, 7, 12, 16, 19, 24]][n - 1].forEach((semi, i) => bell(semi, 0.085, 0.02 + i * 0.09, 1.4, 3));
      hiss({ dur: 0.6, vol: 0.06, type: 'bandpass', freq: 700, to: 2600, q: 0.8, attack: 0.08, pri: 3 });
      thump(120, 60, 0.2, 0.3, 0, 3);
    },
    // 새벽: 불씨가 하나씩 등대로 돌아간다(들어갈 때마다 한 음씩 위로)
    emberHome: detail => {
      const n = Math.max(1, Math.min(3, Number(detail?.n) || 1));
      const semi = [0, 7, 12][n - 1];
      bell(semi, 0.1, 0, 1.6, 3);
      bell(semi + 12, 0.05, 0.05, 1.2, 3);
      hiss({ dur: 0.35, vol: 0.05, type: 'bandpass', freq: 900 + n * 500, q: 0.9, attack: 0.03, pri: 3 });
      thump(96 + n * 22, 48, 0.22, 0.34, 0, 3);
    },
    bossRoar: () => {
      if (!canPlay('bossRoar', 1500)) return;
      roar(1, 1);
    },
    bossCharge: () => {
      stopHorn();
      hiss({ dur: 0.45, vol: 0.12, type: 'bandpass', freq: 300, to: 1400, q: 1.1, attack: 0.05, pri: 2 });
      thump(75, 40, 0.24, 0.3);
    },
    // 돌등 충돌 기절: 짧은 돌 깨지는 '딱' + 둔탁한 쿵 + 따뜻한 금빛 종(유리처럼 날카롭지 않게 낮은 음역).
    bossStun: detail => {
      if (!canPlay('bossStun', 400)) return; // 보스 감기(bossWrapped count 2)와 core의 기절 사건이 한꺼번에 와도 한 번만
      stopHorn();
      duck(0.4, 0.7);
      hiss({ dur: 0.05, vol: 0.16, type: 'bandpass', freq: 2400, q: 2, pri: 2 });
      thump(220, 100, 0.26, 0.25);
      bell(-3, 0.07, 0.05, 0.8);
      bell(4, 0.05, 0.1, 0.9);
      if (detail?.broken) hiss({ dur: 0.55, vol: 0.08, type: 'lowpass', freq: 600, to: 120, delay: 0.05, pri: 2 });
    },
    bossRecover: () => {
      tone({ freq: 90, to: 70, type: 'sawtooth', dur: 0.35, vol: 0.06, attack: 0.05, filter: { freq: 400 }, pri: 1 });
    },
    bossPhase2: () => {
      roar(1.1, 0.8);
      tone({ freq: 110, to: 220, type: 'sawtooth', dur: 1.3, vol: 0.05, attack: 1.1, detune: 12, filter: { freq: 300, to: 1500 }, delay: 0.3, pri: 2 });
      drum(0.3, 1.5);
      drum(0.34, 1.75);
    },
    bossHit: detail => {
      if (detail?.cause === 'burst') stopHorn(); // 폭발 경직이 돌진 예고를 취소한다
      if (!canPlay('bossHit', 80)) return;
      thump(vary(170, 0.05), 95, 0.08, 0.08, 0, 0);
    },
    ashRain: () => {
      if (!canPlay('ashRain', 500)) return;
      [0, 0.12, 0.26].forEach(at => hiss({ dur: 0.5, vol: 0.03, type: 'highpass', freq: 4500, to: 1500, delay: at, attack: 0.1, pri: 1 }));
    },
    caged: () => {
      if (!canPlay('caged', 1000)) return;
      tone({ freq: noteHz(-3), type: 'triangle', dur: 0.3, vol: 0.04, filter: { freq: 900 }, pri: 1 });
      tone({ freq: noteHz(-5), type: 'triangle', dur: 0.4, vol: 0.04, delay: 0.2, filter: { freq: 900 }, pri: 1 });
    },
    // 보스 격파: 낮은 붐으로 어둠이 무너지고, 금빛 종이 한 옥타브 아래로 크게 한 번 울린 뒤(밤이 깨지는 큰 종),
    // 위로 쓸려 올라가는 바람과 함께 장조 화음이 피어난다. 금빛 귀환보다 길고 깊은 정점이다.
    bossDefeated: () => {
      bossDownAt = ctx.currentTime;
      stopHorn();
      duck(0.8, 2.6);
      if (!playSting('gold', { sfx: true, gain: 0.6, rate: 0.5, delay: 0.03 })) goldBellSynth(0.03, 0.5, 0.7);
      thump(62, 24, 0.5, 1.6, 0, 3);
      hiss({ dur: 1.4, vol: 0.14, type: 'lowpass', freq: 2000, to: 100, pri: 3 });
      hiss({ dur: 1.7, vol: 0.05, type: 'highpass', freq: 400, to: 9000, delay: 0.4, attack: 1.0, pri: 3 });
      [-24, -17, -12, -8, -5, 2].forEach((semi, i) =>
        tone({ freq: noteHz(semi), type: i < 1 ? 'sine' : 'triangle', dur: 2.4, vol: i < 1 ? 0.08 : 0.055, attack: 0.6, delay: 0.5 + i * 0.03, pri: 3 }));
      [12, 16, 19, 24, 28, 31].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.5, vol: 0.035, delay: 0.9 + i * 0.08, pri: 3 }));
    },
    nuriFreed: () => {
      [-7, -3, 0, 5, 9].forEach((semi, i) => bell(semi, 0.06, i * 0.08, 0.6));
    },
    // 새벽: 미리 합성한 징글(IV→V→I)을 재생하고, 없으면 같은 진행을 즉석 합성한다.
    dawn: () => {
      // 목표를 채운 그 맡기기에서 새벽이 열리면(같은 순간) 구조 목표 징글은 걷고 새벽 징글이 맡는다
      if (missionVoice && ctx.currentTime - missionAt < 0.6) silence(missionVoice);
      missionVoice = null;
      duck(0.9, 3.0);
      if (playSting('dawn')) return;
      [[-19, -15, -12], [-17, -13, -10], [-24, -12, -8, -5, 0]].forEach((chord, step) =>
        chord.forEach(semi => tone({ freq: noteHz(semi), type: 'triangle', dur: step === 2 ? 2.4 : 1.0, vol: 0.05, attack: 0.25, delay: step * 0.75, pri: 3 })));
      [0, 4, 5, 9, 2, 7, 11, 14, 12, 16, 19, 24].forEach((semi, i) => bell(semi, 0.06, i < 8 ? i * 0.36 : 1.5 + (i - 8) * 0.11, 0.8, 3));
    },
    // 쓰러짐: 꾸짖지 않는 부드러운 하강(A단조 패드 위 펜타토닉 네 음).
    fallen: detail => {
      if (detail?.cause === 'lighthouse') return; // 같은 순간의 lighthouseOut이 낸다
      stopHorn();
      duck(0.6, 2.2);
      [-15, -12, -8].forEach(semi => tone({ freq: noteHz(semi), type: 'sine', dur: 2.0, vol: 0.045, attack: 0.3, pri: 2 }));
      [9, 7, 4, 0].forEach((semi, i) => tone({ freq: noteHz(semi - 12), type: 'triangle', dur: 0.7, vol: 0.06, delay: 0.1 + i * 0.3, filter: { freq: 1800 }, pri: 2 }));
    },
    lighthouseReady: () => {
      if (!canPlay('lighthouseReady', 400)) return;
      tone({ freq: noteHz(12), type: 'sine', dur: 0.4, vol: 0.04, pri: 1 });
      tone({ freq: noteHz(19), type: 'sine', dur: 0.5, vol: 0.03, delay: 0.07, pri: 1 });
    },
    // 등대 포. 쌍둥이 포(twin)는 왼쪽·오른쪽 두 포성이 55ms 간격으로(둘째는 조금 높게).
    cannon: detail => {
      if (!canPlay('cannon', 150)) return;
      if (detail?.twin) {
        tone({ freq: 260, to: 130, type: 'sine', dur: 0.12, vol: 0.07, pan: -0.45, pri: 0 });
        hiss({ dur: 0.08, vol: 0.026, type: 'lowpass', freq: 1500, to: 400, pan: -0.45, pri: 0 });
        tone({ freq: 292, to: 146, type: 'sine', dur: 0.12, vol: 0.07, delay: 0.055, pan: 0.45, pri: 0 });
        hiss({ dur: 0.08, vol: 0.026, type: 'lowpass', freq: 1700, to: 450, delay: 0.055, pan: 0.45, pri: 0 });
        return;
      }
      thump(260, 130, 0.08, 0.12, 0, 0);
      hiss({ dur: 0.08, vol: 0.03, type: 'lowpass', freq: 1500, to: 400, pri: 0 });
    },
    tailPulse: () => {
      if (!canPlay('tailPulse', 250)) return;
      tone({ freq: 440, to: 660, type: 'sine', dur: 0.12, vol: 0.03, pri: 0 });
    },
    named: (detail, listenerX) => {
      if (!canPlay('named', 800)) return;
      if (detail?.named === 'neoul') {
        // 너울이 나타남(갯마을 80초): 멀리서 짧은 뱃고동(물 건너 메아리)과 종 하나. 뱃고동이 그의 동기가 된다.
        boatHorn(0, { dur: 0.8, vol: 0.028, pan: sidePan(detail, listenerX) || 0.4, pri: 1 });
        bell(7, 0.035, 0.35, 0.5, 1);
        return;
      }
      bell(12, 0.04, 0, 0.4, 1);
      bell(16, 0.035, 0.1, 0.5, 1);
    },
    bubble: () => {
      if (!canPlay('bubble', 600)) return;
      tone({ freq: 700, to: 900, type: 'sine', dur: 0.06, vol: 0.025, pri: 0 });
    },

    // ── v0.12 금빛 귀환 ──
    // 예고 원이 켜짐: 거의 들리지 않는 숨 들이쉬는 바람(1.5초에 한 번).
    previewShow: () => {
      touchApproach('show');
      if (!canPlay('previewShow', 1500)) return;
      hiss({ dur: 0.32, vol: 0.012, type: 'bandpass', freq: 500, to: 1400, q: 0.8, attack: 0.16, pri: 1 });
      tone({ freq: noteHz(0), type: 'sine', dur: 0.3, vol: 0.008, attack: 0.1, pri: 1 });
    },
    // 예고 원이 꺼짐: 소리 없음(맡기기 소리와 겹치지 않게). 접근 시각만 갱신한다.
    previewHide: () => touchApproach('hide'),
    // ×K 단계 틱: 5·10·15·20·25에서 G5부터 반음씩 오른다(25 = B5, 금빛 '팅'의 도로 이끄는 음).
    // 한 접근에서 이미 지난 단계는 다시 울리지 않고(최대 5번), 한 프레임에 여러 단계를 넘으면 70ms 간격으로 나눈다.
    previewTick: detail => {
      touchApproach('tick');
      const step = Number.isFinite(detail?.step) ? detail.step : Math.floor((detail?.K || 0) / 5) * 5;
      const index = Math.max(0, Math.min(4, Math.round(step / 5) - 1));
      if (index <= preview.top || preview.ticks >= 5) return;
      preview.top = index;
      preview.ticks += 1;
      const now = ctx.currentTime;
      const delay = Math.max(0, preview.lastTickAt + 0.07 - now);
      preview.lastTickAt = now + delay;
      woodTick(7 + index, 0.045 + index * 0.004, delay);
      // 금빛이 약속된 뒤의 틱은 위 옥타브 반짝임이 살짝 붙는다.
      if (preview.gold) tone({ freq: noteHz(19 + index), type: 'sine', dur: 0.12, vol: 0.012, delay: delay + 0.01, pri: 2 });
    },
    // 금빛 약속 '팅': C6·E6·G6 종을 거의 동시에 치고 C7 반짝임. 한 접근에 한 번(깜빡임 대비 2.5초 쿨다운도).
    previewGold: () => {
      touchApproach('gold');
      if (preview.gold || !canPlay('previewGold', 2500)) return;
      preview.gold = true;
      [12, 16, 19].forEach((semi, i) => bell(semi, 0.05, i * 0.008, 0.7, 2, (i - 1) * 0.25));
      tone({ freq: noteHz(24), type: 'sine', dur: 0.5, vol: 0.02, delay: 0.03, pri: 2 });
      hiss({ dur: 0.35, vol: 0.012, type: 'highpass', freq: 6000, attack: 0.02, pri: 2 });
    },
    // 금빛 귀환: 금빛 종 음원(1.5초)이 바로 울리고, 뒤따르는 폭발은 반짝임을 비워 종과 겹친다.
    // 데려온 사람이 많을수록 왕관 종이 높고(n 6~7: E6, 8~9: G6, 10+: C7), 끌고 온 적 K가 많을수록 반짝임이 붙는다(최대 6).
    // 눈부신 귀환은 종을 완전5도 위로 한 번 더 치고(0.38초), 더 높은 반짝임 폭포와 열린 하늘 화음을 더한다.
    goldReturn: detail => {
      if (!canPlay('goldReturn', 500)) return;
      const dazzling = detail?.tier === 'dazzling';
      const n = Math.max(1, detail?.n || 6);
      const K = Math.max(0, detail?.K || 0);
      lastGoldAt = ctx.currentTime;
      resetApproach();
      duck(dazzling ? 0.78 : 0.72, dazzling ? 2.5 : 2.2);
      if (!playSting('gold', { sfx: true, gain: GOLD_STING_GAIN, delay: 0.02 })) goldBellSynth(0.02);
      bell(n >= 10 ? 24 : n >= 8 ? 19 : 16, 0.045, 0.24, 0.9, 2);
      const glints = dazzling ? 0 : Math.min(6, Math.max(0, Math.floor((K - 8) / 4))); // 눈부신 귀환은 아래 폭포가 대신한다
      for (let i = 0; i < glints; i++) tone({ freq: noteHz(penta(9 + i)), type: 'sine', dur: 0.3, vol: 0.02, delay: 0.5 + i * 0.07, pan: i % 2 ? 0.4 : -0.4, pri: 2 });
      if (dazzling) {
        if (!playSting('gold', { sfx: true, gain: GOLD_STING_GAIN * 0.55, rate: 1.5, delay: 0.38 })) goldBellSynth(0.38, 1.5, 0.55);
        [24, 26, 28, 31, 33, 36].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.4, vol: 0.016, delay: 0.62 + i * 0.06, pan: -0.5 + i * 0.2, pri: 2 }));
        [12, 19].forEach(semi => tone({ freq: noteHz(semi), type: 'sine', dur: 1.3, vol: 0.018, attack: 0.3, hold: 0.3, delay: 0.5, pri: 2 }));
      }
    },
    // 별가루 부채의 별 파편(약 초당 1회): 아주 작은 반짝. 자주 나므로 380ms에 한 번, 음높이를 바꿔 귀가 지치지 않게.
    starShards: () => {
      if (!canPlay('starShards', 380)) return;
      const semi = [12, 14, 16, 19, 21][Math.floor(Math.random() * 5)];
      tone({ freq: vary(noteHz(semi), 0.004), type: 'triangle', dur: 0.12, vol: 0.022, pan: (Math.random() - 0.5) * 0.6, pri: 0 });
      tone({ freq: noteHz(semi + 12), type: 'sine', dur: 0.07, vol: 0.008, delay: 0.02, pri: 0 });
    },
    // 불꼬리 혜성이 꼬리물이를 태움: 짧고 따뜻한 지글 + 작은 불티 두 번 + 낮은 '훅'.
    cometBurn: () => {
      if (!canPlay('cometBurn', 170)) return;
      hiss({ dur: 0.16, vol: 0.035, type: 'bandpass', freq: vary(2000, 0.15), to: 900, q: 0.9, pri: 0 });
      for (let i = 0; i < 2; i++) hiss({ dur: 0.012, vol: 0.018, type: 'highpass', freq: 3000, delay: 0.02 + Math.random() * 0.1, pri: 0 });
      hiss({ dur: 0.08, vol: 0.03, type: 'lowpass', freq: 500, to: 200, pri: 0 });
    },
    // 은실 그물: 휙 던지는 바람 + 은빛 '칭'(비배음 2.76배가 섞인 맑은 종, 부드러운 시작).
    netCast: () => {
      if (!canPlay('netCast', 250)) return;
      hiss({ dur: 0.12, vol: 0.03, type: 'bandpass', freq: 700, to: 3200, q: 1, attack: 0.04, pri: 1 });
      tone({ freq: noteHz(16), type: 'sine', dur: 0.55, vol: 0.04, attack: 0.006, delay: 0.06, pri: 1 });
      tone({ freq: noteHz(16) * 2.76, type: 'sine', dur: 0.18, vol: 0.012, delay: 0.06, pri: 1 });
      tone({ freq: noteHz(23), type: 'sine', dur: 0.45, vol: 0.025, delay: 0.075, pri: 1 });
    },
    // 그물 덕에 주민이 스스로 돌아옴: 부드러운 두 음 차임(A5·E6).
    netRejoin: () => {
      if (!canPlay('netRejoin', 200)) return;
      tone({ freq: noteHz(9), type: 'sine', dur: 0.45, vol: 0.035, attack: 0.012, pri: 1 });
      tone({ freq: noteHz(16), type: 'sine', dur: 0.5, vol: 0.022, attack: 0.012, delay: 0.07, pri: 1 });
    },
    // v0.26 등대 불길: 나방이 불로 빨려 드는 바람(높은 대역이 안으로 좁혀 듦) + 낮게 이는 불 숨. 끌린 수가 많을수록 길고 조금 크다.
    // 타는 소리는 따로 내지 않는다: 불에 닿아 쓰러지는 처치마다 보통 처치음(콤보로 음이 오른다)이 이어져 타닥타닥이 된다.
    flare: detail => {
      const n = Math.min(40, detail?.count || 0);
      if (!n || !canPlay('flare', 300)) return;
      const lamp = detail.source === 'lantern';
      const dur = lamp ? 0.55 : 0.85 + n * 0.015;
      const vol = lamp ? 0.035 : 0.05 + n * 0.001;
      hiss({ dur, vol, type: 'bandpass', freq: 3200, to: 520, q: 1.1, attack: dur * 0.45, pri: 2 });
      tone({ freq: lamp ? 150 : 82, to: lamp ? 210 : 124, type: 'sine', dur: dur * 0.8, vol: vol * 0.9, attack: dur * 0.4, pri: 2 });
    },
    // 소용돌이 등대(2.5초): 높은 대역에서 낮은 대역으로 쓸려 내려가며(안으로 빨려 듦) 좌우로 도는 바람 + 낮은 울림, 끝에 부드러운 '쑥'.
    vortex: detail => {
      if (!canPlay('vortex', 1000)) return;
      const dur = Math.max(1, Math.min(4, detail?.dur || 2.5));
      hiss({ dur, vol: 0.08, type: 'bandpass', freq: 2400, to: 380, q: 1.3, attack: dur * 0.35, wobble: { rate: 3.2, depth: 260 }, spin: { rate: 0.9, depth: 0.65 }, pri: 2 });
      hiss({ dur: dur * 0.9, vol: 0.03, type: 'highpass', freq: 3500, to: 1800, attack: dur * 0.3, delay: 0.05, spin: { rate: 0.9, depth: -0.65 }, pri: 1 });
      tone({ freq: 72, to: 50, type: 'sine', dur, vol: 0.045, attack: dur * 0.4, vib: { rate: 3.2, depth: 3 }, pri: 2 });
      tone({ freq: noteHz(-12), to: noteHz(-17), type: 'triangle', dur: 0.4, vol: 0.03, delay: dur - 0.3, filter: { freq: 900 }, pri: 1 });
    },
    // 잔칫상 목도리가 쓰러질 피격을 막음: 목도리가 휙 날아가는 바람 + 안도 화음(Csus4 → C). 분명히 들리게 최고 우선순위.
    scarfSaved: () => {
      if (!canPlay('scarfSaved', 800)) return;
      savedAt = ctx.currentTime;
      if (ctx.currentTime - hurtAt < 0.2) for (const voice of hurtVoices) silence(voice); // 같은 순간의 '아픔' 음을 걷어 낸다
      hurtVoices = [];
      duck(0.5, 1.4);
      hiss({ dur: 0.42, vol: 0.07, type: 'bandpass', freq: 350, to: 2600, q: 0.9, attack: 0.12, pan: -0.2, panTo: 0.6, pri: 3 });
      hiss({ dur: 0.3, vol: 0.03, type: 'highpass', freq: 2500, to: 6000, attack: 0.1, delay: 0.05, pan: 0.3, panTo: 0.7, pri: 3 });
      tone({ freq: noteHz(-24), type: 'sine', dur: 1.2, vol: 0.07, attack: 0.05, hold: 0.3, delay: 0.1, pri: 3 });
      [-7, 0].forEach(semi => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.36, vol: 0.055, attack: 0.02, delay: 0.12, pri: 3 }));
      [-8, -5, 0, 4].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 1.0, vol: 0.055, attack: 0.03, hold: 0.2, delay: 0.42 + i * 0.012, pri: 3 }));
      bell(12, 0.04, 0.48, 0.7, 3);
    },
    // 합창 자장가로 적이 잠듦: 부드러운 '우-' 합창 패드(E4·G4·C5, 잠든 적이 많으면 E5까지).
    chorus: detail => {
      if (!canPlay('chorus', 1200)) return;
      const notes = (detail?.count || 0) >= 6 ? [-8, -5, 0, 4] : [-8, -5, 0];
      notes.forEach((semi, i) => {
        for (const cents of [-7, 7]) {
          tone({ freq: noteHz(semi), type: 'sawtooth', detune: cents, dur: 1.7, vol: 0.012, attack: 0.35, hold: 0.4, delay: 0.04 * i, filter: { freq: 1000, q: 1.6 }, vib: { rate: 5 + i * 0.3, depth: 2.5 }, pan: (i - 1) * 0.3 + cents * 0.02, pri: 1 });
        }
      });
    },
    // 판 중 사건 예고(130초). 장날: 사건 쪽에서 부르고 반대쪽이 받는 북(둥 둥 딱 / 둥 둥 딱 / 둥-딱-둥!) + 랑의 피리 '솔-라-도!'.
    // 손주들: 보리가 부르는 단3도 하행(솔→미) 두 번과, 묻는 듯 끝이 열린 오르골 선율. 걱정스럽지만 무섭지 않게.
    // 구조곡이 버퍼로 흐르면 첫 타를 곡의 8분음 격자에 맞춘다.
    eventAnnounce: (detail, listenerX) => {
      if (!canPlay('eventAnnounce', 2000)) return;
      const beat = beatLength();
      const t0 = gridDelay(0.5, 0.05);
      if (detail?.id === 'grandkids') {
        duck(0.2, 3.0);
        [[0, 7], [1, 4], [3, 7], [4, 4], [6, 9], [7, 7], [8, 4], [9, 2]].forEach(([eighth, semi]) =>
          musicBox(semi, eighth >= 6 ? 0.04 : 0.05, t0 + eighth * beat * 0.5, eighth < 6 ? (eighth < 3 ? -0.2 : 0.2) : 0));
        [-19, -15, -12, -10].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 2.6, vol: 0.018, attack: 0.4, hold: 1.2, delay: t0 + i * 0.02, filter: { freq: 1200 }, pri: 2 }));
        return;
      }
      const side = sidePan(detail, listenerX);
      // v0.33 떠내려온 배: 물때의 뱃고동과 같은 때에 온다. 1.3초 뒤에 짧은 뱃노래 한 마디만(겹치지 않게)
      if (detail?.id === 'boat') {
        flute([9, 12, 9, 7, 4], 1.3, beat * 0.45, 0.042, side * 0.6);
        return;
      }
      const call = side || -0.6;
      const answer = -call * 0.7;
      duck(0.22, 2.6);
      [[0, 'low', call], [0.5, 'low', call], [1, 'high', call], [1.5, 'low', answer], [2, 'low', answer], [2.5, 'high', answer],
        [3, 'low', 0], [3.25, 'high', 0], [3.5, 'low', 0]].forEach(([at, kind, pan]) => festDrum(kind, t0 + at * beat, pan, at >= 3 ? 1.15 : 1));
      flute([7, 9, 12], t0 + 3 * beat, beat * 0.25, 0.045, side * 0.5);
    },
    // 사건 시작(140초). 장날: 좌우를 오가며 빨라지는 북 굴림이 박 위의 '둥!'에 닿고 피리가 오른다(이어 북 겹침이 깔린다).
    // 손주들: 숨바꼭질이 시작되는 오르골 상행.
    eventStart: (detail, listenerX) => {
      if (!canPlay('eventStart', 2000)) return;
      if (detail?.id === 'grandkids') {
        [0, 4, 7, 12].forEach((semi, i) => musicBox(semi, 0.045, 0.07 * i, (i - 1.5) * 0.25));
        return;
      }
      if (detail?.id === 'boat') {
        [0, 0.17].forEach((at, i) => knock(at, i ? 150 : 178, 0.07, sidePan(detail, listenerX))); // 뱃전이 물가에 툭툭 닿는다
        return;
      }
      const t = gridDelay(1, 0.5);
      duck(0.2, 1.4);
      [0.5, 0.38, 0.28, 0.2, 0.13, 0.07].forEach((before, i) => festDrum('high', t - before, i % 2 ? 0.5 : -0.5, 0.7 + i * 0.06));
      festDrum('low', t, 0, 1.2);
      flute([0, 2, 4, 7, 9, 12], t, 0.045, 0.04);
    },
    // 사건 끝(172초). 성공은 따뜻하게, 실패는 담담하게(벌주지 않는다).
    eventEnd: detail => {
      if (!canPlay('eventEnd', 2000)) return;
      const ok = !!detail?.success;
      if (detail?.id === 'grandkids') {
        if (ok) [0, 4, 7, 12, 16].forEach((semi, i) => musicBox(semi, 0.04, 0.08 * i, (i - 2) * 0.2));
        else [7, 4, 0].forEach((semi, i) => musicBox(semi, 0.035, 0.16 * i, 0)); // 솔-미-도: 아이들이 집으로 걸어가는 담담한 마침
        return;
      }
      if (ok) {
        duck(0.3, 1.4);
        if (detail?.id !== 'boat') [[0, 'low'], [0.18, 'low'], [0.27, 'high'], [0.36, 'low']].forEach(([at, kind], i) => festDrum(kind, at, i % 2 ? 0.4 : -0.4, i === 3 ? 1.2 : 1));
        [0, 4, 7, 12].forEach((semi, i) => bell(semi, 0.05, 0.36 + i * 0.05, 0.8, 2));
        flute([12, 14, 12, 16], 0.5, 0.07, 0.035);
      } else {
        if (detail?.id !== 'boat') festDrum('low', 0, 0, 0.7);
        tone({ freq: noteHz(-5), type: 'triangle', dur: 0.3, vol: 0.035, delay: 0.1, pri: 2 });
        tone({ freq: noteHz(0), type: 'triangle', dur: 0.6, vol: 0.035, delay: 0.35, pri: 2 });
      }
    },
    // 손주를 찾음: '찾았다!' 꾸밈음 + 본음. 찾은 순서(1~4)마다 한 단계씩 오르고, 넷째는 반짝임이 붙는다.
    kidFound: detail => {
      if (!canPlay('kidFound', 120)) return;
      const index = Math.max(1, Math.min(4, Math.round(detail?.index || 1)));
      const [grace, main] = [[2, 4], [4, 7], [7, 9], [9, 12]][index - 1];
      musicBox(grace, 0.03, 0);
      musicBox(main, 0.05, 0.07);
      if (index === 4) [16, 19, 24].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.35, vol: 0.02, delay: 0.16 + 0.05 * i, pri: 2 }));
    },
    // 손주 넷을 한 번에 맡김: 예고의 열린 선율(…레)이 C장조로 풀린다. 금빛 종·폭발과 같은 순간이라 0.8초 뒤 '대답'처럼 들어간다.
    kidsAll: () => {
      if (!canPlay('kidsAll', 1500)) return;
      [0, 4, 7, 12, 16].forEach((semi, i) => musicBox(semi, 0.045, 0.8 + 0.09 * i, (i - 2) * 0.2));
      [-24, -17, -12, -8].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 1.6, vol: 0.03, attack: 0.25, hold: 0.4, delay: 0.8 + 0.02 * i, filter: { freq: 1400 }, pri: 2 }));
    },
    // 사건이 끝난 뒤 남은 손주가 등대에 도착: 아주 작은 오르골 한 음(도착할 때마다 한 칸씩 오른다).
    kidHome: () => {
      if (!canPlay('kidHome', 120)) return;
      const now = ctx.currentTime;
      if (now - kidHomeAt > 2) kidHomeStep = 0;
      kidHomeAt = now;
      musicBox([12, 14, 16, 19][kidHomeStep++ % 4], 0.028, 0);
    },
    // 새벽 끝 다음 마을 예고: 물 건너 배의 따뜻한 뱃고동(C3+G3 열린 5도, 멀리서 들리게 저역통과, 실루엣이 있는 오른쪽).
    // 0.45초 뒤 물 너머 메아리가 더 작고 어둡게 돌아온다. 새벽 징글의 마지막 C장조 위에 얹힌다.
    dawnTeaser: () => {
      if (!canPlay('dawnTeaser', 3000)) return;
      [[-24, -5, 0.05], [-24, 5, 0.035], [-17, -4, 0.04], [-17, 6, 0.028]].forEach(([semi, detune, vol]) =>
        tone({ freq: noteHz(semi), type: 'sawtooth', detune, dur: 1.5, vol, attack: 0.18, hold: 0.7, filter: { freq: 650, q: 0.7 }, vib: { rate: 0.7, depth: 0.6 }, pan: 0.35, pri: 2 }));
      [[-24, 0.018], [-17, 0.014]].forEach(([semi, vol]) =>
        tone({ freq: noteHz(semi), type: 'sawtooth', dur: 1.2, vol, attack: 0.2, hold: 0.3, delay: 0.45, filter: { freq: 380 }, pan: 0.6, pri: 1 }));
      hiss({ dur: 1.6, vol: 0.012, type: 'lowpass', freq: 600, attack: 0.5, pri: 1 });
    },
    // 새 밤이 열림(결과 화면, 약 1.2초): 공기 문이 열리는 바람, 위로 펼쳐지는 아르페지오, 따뜻한 열린 화음, 높은 반짝임.
    // 갯마을이 열렸으면 멀리서 너울의 뱃고동이 작게 울린다.
    nightUnlocked: detail => {
      if (!canPlay('nightUnlocked', 2000)) return;
      duck(0.45, 1.6);
      hiss({ dur: 0.6, vol: 0.03, type: 'bandpass', freq: 800, to: 4000, q: 0.8, attack: 0.35, pri: 3 });
      [0, 4, 7, 9, 12, 16].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.45, vol: 0.04, attack: 0.004, delay: 0.05 + i * 0.06, pan: -0.5 + i * 0.2, pri: 3 }));
      [-12, -5, 0, 4].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 1.0, vol: 0.035, attack: 0.08, hold: 0.2, delay: 0.4 + i * 0.015, filter: { freq: 2400 }, pri: 3 }));
      bell(19, 0.045, 0.5, 0.8, 3);
      if (detail?.id === 'shore') boatHorn(0.55, { dur: 0.7, vol: 0.02, pan: 0.4, echo: false, pri: 3 });
    },
    // ── v0.14 핵심 재미 실험(A 빛실 올가미 · B 스침 불꽃) ──
    // 모든 소리는 등대 폭발(최고 우선순위 3, 가장 약한 1단계도 둥 0.34)보다 작고 음악보다 크게 둔다: 둥 0.2~0.26, 종 0.05~0.07, 틱 0.02~0.04.
    // 우선순위는 잦은 것(틱·불꽃·타격)이 0, 고리·파도·감기가 2라 폭주해도 중요한 소리가 자리를 빼앗는다. 효과음 끄기·잠금·정지는 play()가 먼저 거른다.
    // 올가미 닫힘: 연속(chain)마다 한 음씩 오르는 맑은 종. 종류별 끝맺음 — snare 휙 감기, ember 따뜻한 불티 꼬리, pull 안쪽 휘감김→종, spiral 위로 펼친 3음.
    loopClosed: (detail, listenerX) => {
      if (!canPlay('loopClosed', 90)) return;
      const kind = detail?.kind || 'snare';
      const semi = loopChimeSemi(detail?.chain);
      const pan = sidePan(detail, listenerX) * 0.6;
      const kills = Math.max(0, detail?.kills || 0);
      const lead = kind === 'pull' ? 0.13 : 0;
      duck(0.12, 0.3);
      if (kind === 'pull') hiss({ dur: 0.14, vol: 0.05, type: 'bandpass', freq: 2600, to: 500, q: 1, attack: 0.05, pan, pri: 2 });
      else hiss({ dur: 0.25, vol: 0.035, type: 'bandpass', freq: 700, to: 3200, q: 0.9, attack: 0.08, pan, pri: 2 });
      thump(vary(150, 0.04), 70, 0.07 + Math.min(0.07, kills * 0.004), 0.22, lead, 2);
      bell(semi, 0.07, lead + 0.02, 0.7, 2, pan);
      tone({ freq: noteHz(semi + 7), type: 'sine', dur: 0.45, vol: 0.025, delay: lead + 0.04, pan, pri: 2 });
      if (detail?.gold) {
        [12, 16, 19, 24].forEach((step, i) => tone({ freq: noteHz(semi + step), type: 'sine', dur: 0.3, vol: 0.02, delay: lead + 0.08 + i * 0.05, pan: -0.45 + i * 0.3, pri: 2 }));
        hiss({ dur: 0.5, vol: 0.012, type: 'highpass', freq: 6000, attack: 0.05, delay: lead + 0.05, pri: 2 });
      }
      if (kind === 'ember') {
        hiss({ dur: 0.5, vol: 0.02, type: 'lowpass', freq: 600, to: 200, delay: 0.05, pri: 1 });
        for (let i = 0; i < 6; i++) hiss({ dur: 0.016, vol: 0.02, type: 'highpass', freq: vary(3500, 0.2), delay: 0.1 + Math.random() * 0.45, pri: 0 });
      } else if (kind === 'spiral') {
        [7, 12, 16].forEach((step, i) => tone({ freq: noteHz(semi + step), type: 'triangle', dur: 0.4, vol: 0.03, delay: 0.06 + i * 0.06, pan: (i - 1) * 0.3, pri: 2 }));
      }
      for (let i = 0; i < Math.min(3, detail?.rescued || 0); i++) tone({ freq: noteHz(penta(5 + i)), type: 'sine', dur: 0.2, vol: 0.02, delay: 0.3 + i * 0.06, pri: 1 });
    },
    // 당김 고리(0.6초): 높은 대역에서 낮은 대역으로 쓸려 들어가며 부푸는 바람 + 안쪽으로 감기는 낮은 울림. 끝나면 loopClosed(pull)가 이어서 종을 친다.
    loopPull: (detail, listenerX) => {
      if (!canPlay('loopPull', 300)) return;
      const dur = Math.max(0.3, Math.min(1.2, detail?.dur || 0.6));
      const pan = sidePan(detail, listenerX) * 0.5;
      hiss({ dur, vol: 0.06, type: 'bandpass', freq: 2600, to: 420, q: 1.2, attack: dur * 0.65, pan, spin: { rate: 1.6, depth: 0.35 }, pri: 2 });
      hiss({ dur: dur * 0.9, vol: 0.02, type: 'highpass', freq: 4500, to: 1800, attack: dur * 0.5, delay: 0.03, pan, pri: 1 });
      tone({ freq: 70, to: 150, type: 'sine', dur, vol: 0.06, attack: dur * 0.6, pan, pri: 2 });
    },
    // 달팽이 감기 별 폭발: 6갈래가 쓸 때마다(sweep 1·2) 크고 공기 같은 바람이 훑고 지나가며 별빛 음이 부채꼴로 흩어진다. 2번째는 완전5도 위.
    starBurst: (detail, listenerX) => {
      if (!canPlay('starBurst', 150)) return;
      const lift = detail?.sweep === 2 ? 7 : 0;
      const pan = sidePan(detail, listenerX) * 0.5;
      duck(0.22, 0.6);
      hiss({ dur: 0.7, vol: 0.07, type: 'bandpass', freq: 500, to: 5500, q: 0.7, attack: 0.1, pan, pri: 2 });
      hiss({ dur: 0.55, vol: 0.025, type: 'highpass', freq: 5000, to: 9000, attack: 0.08, delay: 0.04, pri: 2 });
      thump(110, 55, 0.12, 0.3, 0, 2);
      [12, 16, 19, 24, 28, 31].forEach((step, i) => tone({ freq: noteHz(step + lift), type: 'sine', dur: 0.4, vol: 0.026, delay: 0.04 + i * 0.045, pan: -0.7 + i * 0.28, pri: 2 }));
      // v0.19 별 실타래(빛실 진화, wrap): 실이 감겨 오르는 5음 음계가 빙 돈다
      if (detail?.wrap) [0, 2, 4, 7, 9].forEach((step, i) => tone({ freq: noteHz(step + 12 + lift), type: 'triangle', dur: 0.25, vol: 0.018, delay: 0.3 + i * 0.04, pan: Math.sin(i * 1.2) * 0.6, pri: 1 }));
    },
    // 불씨 고리 시작: 작게 탁탁 튀는 불티(고리는 동시에 3개까지). 일부러 조용하다.
    emberRing: (detail, listenerX) => {
      if (!canPlay('emberRing', 200)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      hiss({ dur: 0.28, vol: 0.015, type: 'lowpass', freq: 700, to: 250, attack: 0.05, pan, pri: 1 });
      for (let i = 0; i < 4; i++) hiss({ dur: 0.014, vol: 0.014, type: 'highpass', freq: vary(3200, 0.2), delay: 0.03 + Math.random() * 0.25, pan, pri: 0 });
    },
    // 보스 감기: 밧줄이 팽팽해지다 '탁' 조이는 소리. 두 번째(count 2)는 더 세게 조이고 높다(cues.js가 기절 소리를 이어 붙인다).
    bossWrapped: (detail, listenerX) => {
      if (!canPlay('bossWrapped', 150)) return;
      const second = (detail?.count || 1) >= 2;
      const pan = sidePan(detail, listenerX) * 0.6;
      creak(0, second ? 60 : 50, second ? 140 : 110, 0.22, 0.035, pan, 2);
      hiss({ dur: 0.04, vol: second ? 0.12 : 0.09, type: 'bandpass', freq: second ? 3200 : 2600, q: 2, delay: 0.2, pan, pri: 2 });
      thump(second ? 220 : 190, 90, second ? 0.17 : 0.13, 0.15, 0.2, 2);
    },
    // 스침 틱: 열기(0~100)가 오를수록 음높이가 1.5옥타브 오른다. 초당 약 12번으로 줄이고, 줄인 만큼 그 틱을 살짝 키운다(떼가 몰려도 기관총처럼 되지 않게).
    graze: (detail, listenerX) => {
      const now = ctx.currentTime;
      if (!canPlay('graze', 83)) {
        grazeMerged = Math.min(4, grazeMerged + 1);
        grazeMergedAt = now;
        return;
      }
      const merged = now - grazeMergedAt < 0.25 ? grazeMerged : 0;
      grazeMerged = 0;
      const semi = grazeTickSemi(detail?.heat);
      const pan = sidePan(detail, listenerX) * 0.6;
      const vol = 0.03 + merged * 0.005;
      tone({ freq: noteHz(semi), type: 'sine', dur: 0.07, vol, attack: 0.002, pan, pri: 0 });
      tone({ freq: noteHz(semi) * 2.42, type: 'sine', dur: 0.03, vol: vol * 0.4, attack: 0.001, pan, pri: 0 });
      hiss({ dur: 0.015, vol: 0.012, type: 'highpass', freq: 5000, pan, pri: 0 });
    },
    // 열기 25 도달: 부드러운 '준비됐어' 두 음 핑.
    heatReady: (detail, listenerX) => {
      if (!canPlay('heatReady', 250)) return;
      const pan = sidePan(detail, listenerX) * 0.4;
      bell(12, 0.035, 0, 0.5, 1, pan);
      bell(19, 0.03, 0.09, 0.6, 1, pan);
    },
    // 떼기 파도: 깊은 북 한 번 + 머리에서 꼬리로 가는 바람(길이는 points의 가장 늦은 delay를 따른다). 큰 떼기는 머리·꼬리 양쪽에서 가운데로 모이는 바람과 겹친 북, 낮은 화음이 더 붙는다.
    releaseWave: (detail, listenerX) => {
      if (!canPlay('releaseWave', 150)) return;
      const points = Array.isArray(detail?.points) ? detail.points : [];
      const span = points.reduce((max, point) => Math.max(max, Number.isFinite(point?.delay) ? point.delay : 0), 0);
      const length = Math.max(0.25, Math.min(1.8, span + 0.18));
      const big = !!detail?.big;
      const weight = 0.7 + 0.3 * Math.max(0, Math.min(100, detail?.heat ?? 25)) / 100;
      const first = points[0];
      const last = points[points.length - 1];
      const headPan = sidePan(first, listenerX) * 0.7;
      const tailPan = sidePan(last, listenerX) * 0.7;
      duck(big ? 0.3 : 0.18, length + 0.4);
      thump(vary(120, 0.03), 46, 0.22 * weight, 0.45, 0, 2);
      hiss({ dur: 0.12, vol: 0.06 * weight, type: 'lowpass', freq: 900, to: 150, pri: 2 });
      if (!big) {
        hiss({ dur: length, vol: 0.06, type: 'bandpass', freq: 350, to: 2400, q: 0.9, attack: length * 0.35, pan: headPan, panTo: tailPan, pri: 2 });
        return;
      }
      const mid = (headPan + tailPan) / 2;
      hiss({ dur: length, vol: 0.05, type: 'bandpass', freq: 350, to: 2400, q: 0.9, attack: length * 0.35, pan: headPan, panTo: mid, pri: 2 });
      hiss({ dur: length, vol: 0.05, type: 'bandpass', freq: 350, to: 2400, q: 0.9, attack: length * 0.35, pan: tailPan, panTo: mid, pri: 2 });
      thump(78, 32, 0.26, 0.9, 0.03, 2);
      drum(0.16, 0.14, 2);
      [-24, -17, -12, -5].forEach((step, i) => tone({ freq: noteHz(step), type: 'triangle', dur: 0.8, vol: 0.04, attack: 0.01, delay: 0.04 + i * 0.02, pri: 2 }));
      bell(7, 0.04, 0.12, 0.9, 2);
      hiss({ dur: 0.7, vol: 0.02, type: 'highpass', freq: 5000, to: 8000, attack: 0.1, delay: 0.05, pri: 2 });
    },
    // 파도 한 점이 터짐: 아주 가벼운 틱. 점이 많으니 70ms에 한 번만 낸다.
    releaseHit: (detail, listenerX) => {
      if (!canPlay('releaseHit', 70)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      tone({ freq: vary(760, 0.12), to: 520, type: 'sine', dur: 0.04, vol: 0.02, attack: 0.002, pan, pri: 0 });
    },
    // 맞아서 열기가 흩어짐: 불씨가 사그라들며 사방으로 튀는 '치지직' + 내려앉는 음.
    heatLost: (detail, listenerX) => {
      if (!canPlay('heatLost', 200)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      hiss({ dur: 0.4, vol: 0.045, type: 'highpass', freq: 4000, to: 1500, q: 0.7, trem: { rate: 28, depth: 0.7 }, pan, pri: 2 });
      tone({ freq: 620, to: 190, type: 'triangle', dur: 0.3, vol: 0.03, pan, pri: 2 });
      for (let i = 0; i < 5; i++) hiss({ dur: 0.012, vol: 0.016, type: 'highpass', freq: vary(3500, 0.25), delay: 0.04 + Math.random() * 0.3, pan: pan + (Math.random() - 0.5) * 0.8, pri: 0 });
    },
    // 연쇄 불씨: 작게 '퐁'.
    chainEmber: (detail, listenerX) => {
      if (!canPlay('chainEmber', 70)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      tone({ freq: vary(420, 0.08), to: 180, type: 'sine', dur: 0.07, vol: 0.05, attack: 0.002, pan, pri: 0 });
      hiss({ dur: 0.03, vol: 0.02, type: 'bandpass', freq: 2200, q: 1.2, pan, pri: 0 });
    },
    // 불길 길 한 점: 낮은 불꽃 숨소리. 점이 많으니 250ms에 한 번만, 낮고 작게.
    fireLane: (detail, listenerX) => {
      if (!canPlay('fireLane', 250)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      hiss({ dur: 0.3, vol: 0.028, type: 'lowpass', freq: 800, to: 350, q: 0.7, attack: 0.06, trem: { rate: 14, depth: 0.5 }, pan, pri: 0 });
    },
    // 새 동작 금빛(고리·떼기): 금빛 귀환과 같은 종 음원 경로를 재사용한다. 창이 2번이면 완전5도 위로 한 번 더 친다.
    goldMove: detail => {
      if (!canPlay('goldMove', 500)) return;
      const windows = Math.max(1, detail?.windows || 1);
      lastGoldAt = ctx.currentTime;
      duck(0.5, 1.2);
      if (!playSting('gold', { sfx: true, gain: GOLD_STING_GAIN * 0.8, delay: 0.02 })) goldBellSynth(0.02, 1, 0.8);
      if (windows >= 2) {
        if (!playSting('gold', { sfx: true, gain: GOLD_STING_GAIN * 0.5, rate: 1.5, delay: 0.38 })) goldBellSynth(0.38, 1.5, 0.5);
      }
    },

    // ── v0.19 1탄 「불씨 과수원」 완성판(docs/design/afterlight-v019-stage1.md §9.3) ──
    // 크기 규칙은 v0.14와 같다: 잦은 소리(빛 방울·가시·별똥 진화·불티)는 우선순위 0으로 작게, 예고·경고는 2, 큰 순간(상자·진화·중간 보스·경보)은 징글(3).
    // 위치가 있는 사건은 피오 기준 좌우로 둔다(sidePan). 잦은 사건은 쿨다운으로 거른다.

    // 빛 방울 먹기(코어가 0.1초에 한 번 묶어 보냄): 유리구슬 같은 '팅'. 연속이면 5음 음계로 한 칸씩 오르고(C6부터), 0.7초 쉬면 처음으로.
    // 맨 위(8칸)에 닿으면 위 세 음을 오간다. 한 번에 많이 먹으면(5 이상) 한 옥타브 아래가 받친다.
    moteGain: (detail, listenerX) => {
      if (!canPlay('moteGain', 60)) return;
      const now = ctx.currentTime;
      if (now - moteAt > 0.7) moteStep = 0;
      moteAt = now;
      const step = moteStep <= 8 ? moteStep : 6 + (moteStep % 3);
      moteStep += 1;
      const semi = penta(step) + 12;
      const amount = Math.max(1, Number(detail?.amount) || 1);
      const vol = 0.022 + Math.min(0.016, Math.log2(amount) * 0.005);
      const pan = sidePan(detail, listenerX) * 0.5;
      tone({ freq: noteHz(semi), type: 'sine', dur: 0.09, vol, attack: 0.002, pan, pri: 0 });
      tone({ freq: noteHz(semi) * 2.76, type: 'sine', dur: 0.035, vol: vol * 0.35, attack: 0.001, pan, pri: 0 });
      if (amount >= 5) tone({ freq: noteHz(semi - 12), type: 'triangle', dur: 0.12, vol: vol * 0.6, pan, pri: 0 });
    },
    // 땅 물건 줍기: 주먹밥(냠냠 + 따뜻한 두 음), 자석(끌어당기는 '위잉' 1.1초), 폭죽(쉭-펑 + 탁탁), 빛 주머니(툭 + 짤랑).
    pickup: (detail, listenerX) => {
      const kind = detail?.kind;
      const pan = sidePan(detail, listenerX) * 0.5;
      if (!canPlay(`pickup:${kind}`, kind === 'magnet' ? 400 : 150)) return;
      if (kind === 'heal') {
        hiss({ dur: 0.05, vol: 0.05, type: 'bandpass', freq: 900, q: 1.5, pan, pri: 1 });
        hiss({ dur: 0.05, vol: 0.045, type: 'bandpass', freq: 750, q: 1.5, delay: 0.09, pan, pri: 1 });
        bell(4, 0.06, 0.1, 0.4, 1, pan);
        bell(9, 0.055, 0.18, 0.55, 1, pan);
      } else if (kind === 'magnet') {
        tone({ freq: 220, to: 880, type: 'sine', dur: 1.1, vol: 0.045, attack: 0.3, vib: { rate: 9, depth: 14 }, pan, pri: 2 });
        tone({ freq: 330, to: 1320, type: 'triangle', dur: 1.1, vol: 0.02, attack: 0.35, filter: { freq: 2400 }, pan, pri: 1 });
        hiss({ dur: 1.0, vol: 0.03, type: 'bandpass', freq: 600, to: 3600, q: 1.2, attack: 0.5, spin: { rate: 2, depth: 0.5 }, pri: 1 });
        bell(19, 0.04, 0.02, 0.4, 2, pan);
      } else if (kind === 'bomb') {
        duck(0.3, 0.8);
        tone({ freq: 900, to: 2600, type: 'sine', dur: 0.18, vol: 0.03, pan, pri: 2 });
        hiss({ dur: 0.18, vol: 0.04, type: 'highpass', freq: 2500, to: 5000, pan, pri: 2 });
        thump(140, 45, 0.3, 0.5, 0.18, 2);
        hiss({ dur: 0.45, vol: 0.12, type: 'lowpass', freq: 2200, to: 200, delay: 0.18, pri: 2 });
        for (let i = 0; i < 10; i++) hiss({ dur: 0.015, vol: 0.03, type: 'highpass', freq: vary(3500, 0.3), delay: 0.25 + Math.random() * 0.6, pan: (Math.random() - 0.5) * 1.2, pri: 1 });
        [12, 16, 19].forEach((semi, i) => bell(semi, 0.03, 0.22 + i * 0.05, 0.5, 2, (i - 1) * 0.4));
      } else if (kind === 'pouch') {
        thump(200, 110, 0.08, 0.08, 0, 1);
        [16, 19, 21, 24].forEach((semi, i) => {
          tone({ freq: noteHz(semi), type: 'sine', dur: 0.2, vol: 0.035, delay: 0.04 + i * 0.045, pan, pri: 1 });
          tone({ freq: noteHz(semi) * 2.76, type: 'sine', dur: 0.05, vol: 0.012, delay: 0.04 + i * 0.045, pan, pri: 1 });
        });
      } else {
        bell(12, 0.04, 0, 0.35, 1, pan);
      }
    },
    // 불꽃놀이 카드(한 번): 화면 곳곳에서 세 발이 쉭-펑 터지고 탁탁 튄다.
    firework: () => {
      if (!canPlay('firework', 600)) return;
      duck(0.45, 1.6);
      [[0, -0.5], [0.15, 0.45], [0.3, 0]].forEach(([d, pan], i) => {
        tone({ freq: 700, to: 2400, type: 'sine', dur: 0.2, vol: 0.025, delay: d, pan, pri: 2 });
        thump(150 - i * 15, 45, 0.24, 0.5, d + 0.2, 2);
        hiss({ dur: 0.5, vol: 0.1, type: 'lowpass', freq: 2600, to: 220, delay: d + 0.2, pan, pri: 2 });
        [12, 16, 19].forEach((semi, j) => bell(semi + i * 2, 0.03, d + 0.24 + j * 0.04, 0.5, 2, pan));
      });
      for (let i = 0; i < 14; i++) hiss({ dur: 0.015, vol: 0.03, type: 'highpass', freq: vary(3500, 0.3), delay: 0.4 + Math.random() * 0.9, pan: (Math.random() - 0.5) * 1.4, pri: 1 });
    },
    // 등불 상자가 떨어짐(우두머리·중간 보스): 나무 상자 '쿵'과 마법 반짝임. 금빛 상자는 더 밝고 종이 넷.
    chestDropped: (detail, listenerX) => {
      if (!canPlay('chestDropped', 500)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      const gold = !!detail?.gold;
      thump(120, 55, 0.2, 0.3, 0, 2);
      knock(0.02, 180, 0.08, pan);
      knock(0.12, 150, 0.05, pan);
      hiss({ dur: 0.6, vol: gold ? 0.04 : 0.025, type: 'bandpass', freq: 2000, to: 6000, q: 1, attack: 0.2, delay: 0.1, pan, pri: 2 });
      (gold ? [12, 16, 19, 24] : [12, 19]).forEach((semi, i) => bell(semi, 0.05, 0.15 + i * 0.07, 0.6, 2, pan));
    },
    // 상자 열기(시간 멈춤): 룰렛 틱이 45ms에서 점점 느려지다 AUDIO_CHEST.spin(금빛 spinGold)초에 멈추고 당첨 징글이 울린다.
    chestOpened: detail => {
      if (!canPlay('chestOpened', 800)) return;
      const gold = !!detail?.gold;
      const spin = gold ? AUDIO_CHEST.spinGold : AUDIO_CHEST.spin;
      duck(gold ? 0.65 : 0.55, spin + (gold ? 2.2 : 1.4));
      let t = 0;
      let gap = 0.045;
      for (let i = 0; t < spin - 0.04; i++) {
        woodTick(i % 2 ? 9 : 7, 0.035 + Math.min(0.015, i * 0.001), t);
        t += gap;
        gap *= gold ? 1.11 : 1.14;
      }
      if (!playSting(gold ? 'chestGold' : 'chest', { sfx: true, gain: gold ? 0.8 : 0.7, delay: spin })) chestSynth(spin, gold);
    },
    // 상자 보상 받기: 가져가는 바람과 두 음(진화가 함께면 진화 팡파르가 이어진다).
    chestClaimed: () => {
      if (!canPlay('chestClaimed', 400)) return;
      hiss({ dur: 0.18, vol: 0.03, type: 'bandpass', freq: 800, to: 2600, q: 0.9, attack: 0.06, pri: 2 });
      bell(12, 0.045, 0.05, 0.35, 2);
      bell(19, 0.04, 0.11, 0.45, 2);
    },
    // 진화 준비(최대 단계 무기 + 짝 장비): 금빛 종 셋이 위로 펼쳐지는 작은 알림.
    evoReady: () => {
      if (!canPlay('evoReady', 1500)) return;
      [12, 19, 24].forEach((semi, i) => bell(semi, 0.04, i * 0.08, 0.7, 2));
      hiss({ dur: 0.6, vol: 0.015, type: 'highpass', freq: 6000, attack: 0.2, pri: 1 });
    },
    // 카드 다시 뽑기: 카드를 섞는 종이 소리 네 번 + 두 음.
    rerolled: () => {
      if (!canPlay('rerolled', 200)) return;
      for (let i = 0; i < 4; i++) hiss({ dur: 0.04, vol: 0.04, type: 'bandpass', freq: vary(2600, 0.2), q: 1.4, delay: i * 0.05, pan: i % 2 ? 0.3 : -0.3, pri: 2 });
      bell(7, 0.04, 0.2, 0.3, 2);
      bell(14, 0.035, 0.26, 0.4, 2);
    },
    // 꺼진 등롱 밝히기: 따뜻한 '화르륵' + 낮은 숨 + 종 두 음(E5·A5) + 불티.
    lanternLit: (detail, listenerX) => {
      if (!canPlay('lanternLit', 250)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      hiss({ dur: 0.4, vol: 0.07, type: 'lowpass', freq: 300, to: 1600, q: 0.8, attack: 0.12, pan, pri: 2 });
      hiss({ dur: 0.25, vol: 0.02, type: 'highpass', freq: 3000, attack: 0.05, delay: 0.05, pan, pri: 1 });
      tone({ freq: 95, to: 140, type: 'sine', dur: 0.3, vol: 0.08, attack: 0.08, pan, pri: 2 });
      bell(4, 0.05, 0.18, 0.6, 2, pan);
      bell(9, 0.045, 0.27, 0.8, 2, pan);
      for (let i = 0; i < 3; i++) hiss({ dur: 0.012, vol: 0.02, type: 'highpass', freq: vary(3200, 0.2), delay: 0.1 + Math.random() * 0.3, pan, pri: 0 });
    },
    // 등롱이 다시 꺼짐(75초 뒤): 작게 사그라드는 바람과 내려가는 음.
    lanternDim: (detail, listenerX) => {
      if (!canPlay('lanternDim', 400)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      hiss({ dur: 0.5, vol: 0.03, type: 'lowpass', freq: 1400, to: 200, attack: 0.02, pan, pri: 1 });
      tone({ freq: noteHz(9), to: noteHz(4), type: 'sine', dur: 0.4, vol: 0.022, delay: 0.05, pan, pri: 1 });
    },

    // ── v0.19 무기 ──
    // 별똥 예고(그림자 0.5초): 떨어지는 휘파람. 유성우(진화)는 0.25초마다라 작게, 300ms에 한 번.
    meteorWarn: (detail, listenerX) => {
      const evolved = !!detail?.evolved;
      if (!canPlay('meteorWarn', evolved ? 900 : 120)) return; // 유성우(0.25초마다)는 휘파람이 비처럼 겹치지 않게 드물게
      const pan = sidePan(detail, listenerX) * 0.7;
      tone({ freq: vary(2600, 0.05), to: 700, type: 'sine', dur: 0.5, vol: evolved ? 0.01 : 0.022, attack: 0.15, pan, pri: evolved ? 0 : 1 });
      hiss({ dur: 0.5, vol: 0.012, type: 'bandpass', freq: 4000, to: 1200, q: 1.5, attack: 0.3, pan, pri: 0 });
    },
    // 별똥 충돌: 쿵 + 부서지는 바람 + 별가루 두 음. 유성우는 작게(110ms에 한 번).
    meteorFall: (detail, listenerX) => {
      const evolved = !!detail?.evolved;
      if (!canPlay('meteorFall', evolved ? 180 : 60)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      const s = evolved ? 0.5 : 1;
      thump(vary(160, 0.06), 45, 0.16 * s, 0.3, 0, evolved ? 0 : 1);
      hiss({ dur: 0.25, vol: 0.07 * s, type: 'lowpass', freq: 2600, to: 300, pan, pri: evolved ? 0 : 1 });
      const semi = [19, 21, 24, 26][Math.floor(Math.random() * 4)];
      tone({ freq: noteHz(semi), type: 'triangle', dur: 0.25, vol: 0.022 * s, delay: 0.03, pan, pri: 0 });
      if (!evolved) tone({ freq: noteHz(semi + 7), type: 'sine', dur: 0.2, vol: 0.012, delay: 0.06, pan, pri: 0 });
    },
    // 도깨비 반딧불 폭발: 작은 '퐁' + 지글 + 높은 반짝.
    fireflyBurst: (detail, listenerX) => {
      if (!canPlay('fireflyBurst', 90)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      tone({ freq: vary(700, 0.1), to: 220, type: 'sine', dur: 0.09, vol: 0.06, attack: 0.002, pan, pri: 0 });
      hiss({ dur: 0.12, vol: 0.035, type: 'bandpass', freq: vary(2400, 0.15), to: 900, q: 1, pan, pri: 0 });
      tone({ freq: noteHz(penta(7 + Math.floor(Math.random() * 3))), type: 'sine', dur: 0.12, vol: 0.015, delay: 0.02, pan, pri: 0 });
    },
    // 불바다: 장판이 꺼지며 작은 불 웅덩이 셋이 튄다(일렁이는 불길 + '퐁' 셋).
    emberSpread: (detail, listenerX) => {
      if (!canPlay('emberSpread', 200)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      hiss({ dur: 0.35, vol: 0.05, type: 'bandpass', freq: 700, to: 2400, q: 0.9, attack: 0.05, trem: { rate: 18, depth: 0.5 }, pan, pri: 1 });
      [0.05, 0.12, 0.2].forEach((d, i) => tone({ freq: vary(380, 0.1), to: 160, type: 'sine', dur: 0.08, vol: 0.05, delay: d, pan: pan + (i - 1) * 0.25, pri: 0 }));
    },
    // 눈보라: 언 적이 깨지며 얼음 조각이 흩어진다(유리 같은 짧은 '칭칭').
    iceShards: (detail, listenerX) => {
      if (!canPlay('iceShards', 120)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      hiss({ dur: 0.05, vol: 0.05, type: 'highpass', freq: 4000, pan, pri: 0 });
      [0, 0.03, 0.065].forEach((d, i) => tone({ freq: vary(noteHz(24 + i * 3), 0.03), type: 'sine', dur: 0.12, vol: 0.026, delay: d, pan: pan + (i - 1) * 0.3, pri: 0 }));
    },
    // 천둥 장판(1.5초마다 장판 안 모두에게): 날카로운 '파직' + 낮은 우르릉.
    thunder: (detail, listenerX) => {
      if (!canPlay('thunder', 250)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      hiss({ dur: 0.07, vol: 0.12, type: 'highpass', freq: 2500, attack: 0.001, pan, pri: 1 });
      tone({ freq: 70, type: 'sawtooth', dur: 0.12, vol: 0.03, filter: { type: 'bandpass', freq: 1200, q: 2 }, pan, pri: 1 });
      hiss({ dur: 0.7, vol: 0.09, type: 'lowpass', freq: 400, to: 90, attack: 0.03, delay: 0.03, trem: { rate: 11, depth: 0.5 }, pan, pri: 1 });
    },
    // 도담 「멈추면 뚝딱」: 망치를 치켜드는 동안(dur, 기본 0.35초) 오르는 바람과 삐걱.
    buildCharge: (detail, listenerX) => {
      if (!canPlay('buildCharge', 300)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      const dur = Math.max(0.2, Math.min(0.6, detail?.dur || 0.35));
      hiss({ dur, vol: 0.035, type: 'bandpass', freq: 400, to: 1800, q: 1.2, attack: dur * 0.8, pan, pri: 1 });
      creak(0, 45, 80, dur, 0.02, pan, 1);
    },
    // 뚝딱(설치): 낮은 '뚝' + 높은 '딱'(나무망치 두 번). 포탑은 쇠 울림, 토템은 불씨가 붙는다.
    // 판의 첫 「멈추면 뚝딱」(first)은 '해냈다' 두 음이 더 붙는다(연습 성공과 같은 순간).
    buildPlaced: (detail, listenerX) => {
      if (!canPlay('buildPlaced', 120)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      knock(0, 190, 0.1, pan);
      thump(150, 80, 0.08, 0.1, 0, 2);
      knock(0.11, 330, 0.085, pan);
      if (detail?.kind === 'turret') tone({ freq: 1250, type: 'triangle', dur: 0.18, vol: 0.02, delay: 0.12, filter: { type: 'bandpass', freq: 1800, q: 4 }, pan, pri: 1 });
      else if (detail?.kind === 'totem') hiss({ dur: 0.3, vol: 0.04, type: 'lowpass', freq: 400, to: 1400, attack: 0.1, delay: 0.12, pan, pri: 1 });
      if (detail?.first) {
        bell(7, 0.045, 0.22, 0.45, 2, pan);
        bell(12, 0.045, 0.3, 0.6, 2, pan);
      }
    },
    // 고쳐 세움(내 설치물 곁에서 멈춤): 가벼운 망치 세 번 + 반짝.
    buildRepair: (detail, listenerX) => {
      if (!canPlay('buildRepair', 300)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      [0, 0.07, 0.14].forEach((d, i) => knock(d, 380 + i * 40, 0.05, pan));
      bell(12, 0.035, 0.2, 0.4, 1, pan);
      bell(16, 0.03, 0.26, 0.5, 1, pan);
    },
    // 허수아비 세움: 말뚝 '쿵' + 짚 바스락 + 장난스러운 '뿌잉'(적을 끌어모은다).
    scarecrowPlaced: (detail, listenerX) => {
      if (!canPlay('scarecrowPlaced', 300)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      thump(130, 60, 0.14, 0.18, 0, 2);
      knock(0.02, 160, 0.08, pan);
      hiss({ dur: 0.3, vol: 0.04, type: 'bandpass', freq: 3200, q: 0.8, attack: 0.04, delay: 0.06, trem: { rate: 24, depth: 0.7 }, pan, pri: 1 });
      tone({ freq: noteHz(7), to: noteHz(14), type: 'triangle', dur: 0.22, vol: 0.03, delay: 0.14, vib: { rate: 12, depth: 20 }, pan, pri: 1 });
    },
    // 허수아비가 불타며 터짐: '화르륵' 뒤 '펑'과 불티. 진화(도깨비 허수아비)는 더 크게, 두 번째 터짐(second)은 불 고리가 빙 돈다.
    scarecrowBurst: (detail, listenerX) => {
      if (!canPlay('scarecrowBurst', 150)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      const big = !!detail?.evolved || (detail?.r || detail?.radius || 0) >= 80;
      hiss({ dur: 0.25, vol: 0.05, type: 'lowpass', freq: 400, to: 2000, attack: 0.15, pan, pri: 1 });
      thump(vary(130, 0.05), 42, big ? 0.24 : 0.18, 0.4, 0.18, 2);
      hiss({ dur: 0.45, vol: big ? 0.12 : 0.09, type: 'lowpass', freq: 2400, to: 250, delay: 0.18, pan, pri: 2 });
      for (let i = 0; i < 5; i++) hiss({ dur: 0.014, vol: 0.02, type: 'highpass', freq: vary(3400, 0.25), delay: 0.22 + Math.random() * 0.4, pan: pan + (Math.random() - 0.5) * 0.6, pri: 0 });
      if (detail?.second) hiss({ dur: 0.9, vol: 0.05, type: 'bandpass', freq: 500, to: 1600, q: 1, attack: 0.2, delay: 0.25, spin: { rate: 2.5, depth: 0.7 }, pri: 1 });
    },
    // v0.18 무기의 임시 연결을 제 소리로: 불씨 지뢰 '펑', 화염 토템 숨, 얼음 장판 '서걱', 번개 장판 '지직'.
    // 지뢰: 줄불 지뢰(진화)가 이어 터지면(chain) 조금씩 높아져 '타닥타닥' 번지는 줄불처럼.
    mineBoom: (detail, listenerX) => {
      if (!canPlay('mineBoom', 100)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      const lift = detail?.chain ? 1 + Math.min(4, Number(detail.chain) || 1) * 0.08 : 1;
      thump(vary(150, 0.08) * lift, 48, 0.16, 0.25, 0, 0);
      hiss({ dur: 0.2, vol: 0.06, type: 'lowpass', freq: 2200 * lift, to: 300, pan, pri: 0 });
      hiss({ dur: 0.015, vol: 0.03, type: 'highpass', freq: 3000, delay: 0.03, pan, pri: 0 });
    },
    // 불새 포탑(진화)의 꿰뚫는 불새 탄: 밝게 휘익 나는 짧은 새소리(잦으니 140ms에 한 번, 작게).
    phoenixShot: (detail, listenerX) => {
      if (!canPlay('phoenixShot', 140)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      tone({ freq: vary(1400, 0.06), to: 2600, type: 'sine', dur: 0.08, vol: 0.022, attack: 0.004, pan, pri: 0 });
      hiss({ dur: 0.08, vol: 0.015, type: 'bandpass', freq: 2500, to: 4500, q: 1.2, pan, pri: 0 });
    },
    // 화염 토템 숨. 봉화대(진화)는 더 넓고 밝게 '화르르'(0.8초마다라 작게).
    totemPulse: (detail, listenerX) => {
      if (!canPlay('totemPulse', 300)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      const evolved = !!detail?.evolved;
      hiss({ dur: evolved ? 0.4 : 0.3, vol: evolved ? 0.04 : 0.035, type: 'lowpass', freq: 300, to: evolved ? 1800 : 1200, attack: 0.1, pan, pri: 0 });
      tone({ freq: 90, to: 120, type: 'sine', dur: 0.25, vol: 0.04, attack: 0.08, pri: 0 });
      if (evolved) hiss({ dur: 0.014, vol: 0.018, type: 'highpass', freq: vary(3400, 0.2), delay: 0.12, pan, pri: 0 });
    },
    // 얼음 장판이 얼림. 눈보라(진화)는 찬 바람이 조금 더 길게 분다.
    freeze: (detail, listenerX) => {
      if (!canPlay('freeze', 250)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      const evolved = !!detail?.evolved;
      hiss({ dur: evolved ? 0.55 : 0.35, vol: 0.04, type: 'highpass', freq: 5000, to: evolved ? 1800 : 2500, attack: 0.05, pan, pri: 1 });
      [24, 28, 31].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.25, vol: 0.02, delay: i * 0.04, pan, pri: 1 }));
    },
    fieldZap: (detail, listenerX) => {
      if (!canPlay('fieldZap', 120)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      tone({ freq: 90, type: 'sawtooth', dur: 0.07, vol: 0.03, filter: { type: 'bandpass', freq: 1600, q: 3 }, pan, pri: 0 });
      hiss({ dur: 0.04, vol: 0.04, type: 'highpass', freq: 3000, pan, pri: 0 });
    },

    // ── v0.19 밤의 적 ──
    // 밤송이가 부푼다(0.8초): 삐걱 오르는 소리와 '스-읍' 부풂, 0.25초 전 작은 '틱'. 큰 밤송이(가시 16)는 낮고 크게.
    burrCharge: (detail, listenerX) => {
      if (!canPlay('burrCharge', 160)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      const big = (detail?.count || 8) > 8;
      const dur = Math.max(0.4, Math.min(1.2, detail?.dur || 0.8));
      hiss({ dur, vol: big ? 0.06 : 0.04, type: 'bandpass', freq: 300, to: big ? 1100 : 1500, q: 1.4, attack: dur * 0.85, pan, pri: 1 });
      creak(0.05, big ? 38 : 50, big ? 75 : 95, dur * 0.9, big ? 0.035 : 0.025, pan, 1);
      tone({ freq: 2400, type: 'sine', dur: 0.04, vol: 0.025, delay: dur - 0.25, pan, pri: 1 });
    },
    // 가시 발사: 짧은 '피슝'이 사방으로(가시 수의 절반, 3~6개).
    burrFire: (detail, listenerX) => {
      if (!canPlay('burrFire', 120)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      const n = Math.min(5, Math.max(3, Math.round((detail?.count || 8) / 3)));
      thump(220, 120, 0.06, 0.06, 0, 0);
      for (let i = 0; i < n; i++) hiss({ dur: 0.07, vol: 0.03, type: 'bandpass', freq: vary(3000, 0.2), to: 1200, q: 2, delay: i * 0.012, pan: pan + (i / (n - 1) - 0.5) * 0.8, pri: 0 });
    },
    // 썩은 사과가 터져 애벌레 셋: 철퍽 + '뽁' + 꼼지락 세 번.
    appleSplit: (detail, listenerX) => {
      if (!canPlay('appleSplit', 80)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      hiss({ dur: 0.14, vol: 0.08, type: 'lowpass', freq: 1200, to: 250, attack: 0.004, pan, pri: 1 });
      tone({ freq: 320, to: 110, type: 'sine', dur: 0.12, vol: 0.09, attack: 0.003, pan, pri: 1 });
      hiss({ dur: 0.12, vol: 0.04, type: 'bandpass', freq: 900, to: 500, q: 2, attack: 0.01, delay: 0.03, trem: { rate: 30, depth: 0.6 }, pan, pri: 0 });
      [0.06, 0.1, 0.14].forEach((d, i) => tone({ freq: vary(900 + i * 150, 0.05), to: 1500, type: 'sine', dur: 0.04, vol: 0.02, delay: d, pan: pan + (i - 1) * 0.3, pri: 0 }));
    },
    // 도둑 부엉이 예고(0.9초 맴돎): 부드러운 '부엉-부엉'(무섭지 않게).
    owlMark: (detail, listenerX) => {
      if (!canPlay('owlMark', 500)) return;
      const pan = sidePan(detail, listenerX) * 0.8;
      [[0, 0.24], [0.32, 0.36]].forEach(([d, len], i) => {
        tone({ freq: i ? 392 : 440, to: i ? 370 : 415, type: 'sine', dur: len, vol: 0.06, attack: 0.05, delay: d, vib: { rate: 6, depth: 4 }, pan, pri: 2 });
        tone({ freq: i ? 784 : 880, type: 'sine', dur: len * 0.8, vol: 0.012, attack: 0.06, delay: d, pan, pri: 2 });
        hiss({ dur: len, vol: 0.015, type: 'bandpass', freq: 900, q: 2, attack: 0.05, delay: d, pan, pri: 1 });
      });
    },
    // 부엉이가 주민을 채 감: 휙 내려꽂는 바람 + 주민의 짧게 오르는 '앗'(목소리 아님) + 날갯짓 셋.
    owlGrab: (detail, listenerX) => {
      if (!canPlay('owlGrab', 400)) return;
      const pan = sidePan(detail, listenerX) * 0.8;
      duck(0.2, 0.6);
      hiss({ dur: 0.3, vol: 0.09, type: 'bandpass', freq: 2200, to: 600, q: 1, attack: 0.03, pan: pan - 0.2, panTo: pan, pri: 2 });
      tone({ freq: noteHz(4), to: noteHz(9), type: 'triangle', dur: 0.14, vol: 0.05, delay: 0.12, filter: { freq: 2600 }, pan, pri: 2 });
      [0.25, 0.42, 0.59].forEach((d, i) => flap(d, 0.05 - i * 0.01, pan, 1.2));
    },
    // 부엉이가 가장자리를 넘어 주민을 잃음: 멀어지는 날갯짓과 아쉬운 하행(E–C–A). 꾸짖지 않게.
    owlEscape: (detail, listenerX) => {
      if (!canPlay('owlEscape', 800)) return;
      const pan = sidePan(detail, listenerX) * 0.8;
      [4, 0, -3].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.45, vol: 0.04, delay: i * 0.22, filter: { freq: 1600 }, pan, pri: 2 }));
      [0, 0.3].forEach((d, i) => flap(d, 0.03 - i * 0.01, pan, 0.8));
    },
    // 부엉이를 쓰러뜨려 주민이 떨어짐: 안도의 '툭' + 오르는 두 음 + 날개 털림.
    owlDrop: (detail, listenerX) => {
      if (!canPlay('owlDrop', 300)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      thump(160, 90, 0.1, 0.12, 0, 2);
      bell(7, 0.05, 0.06, 0.4, 2, pan);
      bell(12, 0.05, 0.14, 0.55, 2, pan);
      flap(0, 0.04, pan, 1);
    },
    // 빛갉이가 등대에 붙음: 오독오독 네 번과 낮은 투덜거림.
    gnawStart: (detail, listenerX) => {
      if (!canPlay('gnawStart', 400)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      [0, 0.07, 0.15, 0.21].forEach(d => hiss({ dur: 0.025, vol: 0.045, type: 'bandpass', freq: vary(2400, 0.15), q: 2, delay: d, pan, pri: 1 }));
      tone({ freq: noteHz(-3), to: noteHz(-6), type: 'triangle', dur: 0.2, vol: 0.02, delay: 0.05, filter: { freq: 1000 }, pan, pri: 1 });
    },

    // ── v0.19 새벽 등대 지키기 ──
    // 등대 갉힘(코어 0.5초에 한 번까지, 소리 450ms): 둔한 '오독' 두 번 + 빛이 빨려 드는 작은 하강. 불빛이 낮을수록 하강이 낮다.
    lighthouseHit: (detail, listenerX) => {
      if (!canPlay('lighthouseHit', 450)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      const left = Number.isFinite(detail?.hp) && detail?.maxHp > 0 ? Math.max(0, Math.min(1, detail.hp / detail.maxHp)) : 1;
      [0, 0.06].forEach(d => hiss({ dur: 0.035, vol: 0.05, type: 'bandpass', freq: vary(1300, 0.1), q: 1.6, delay: d, pan, pri: 1 }));
      thump(140, 90, 0.05, 0.06, 0, 1);
      tone({ freq: noteHz(7 - (1 - left) * 7), to: noteHz(-1 - (1 - left) * 7), type: 'sine', dur: 0.22, vol: 0.022, delay: 0.04, pan, pri: 1 });
    },
    // 등대 위험(불빛 40% 아래, 한 번): 청동 종 '댕-댕-댕' 경보. 음원이 없으면 종 세 번을 합성한다.
    lighthouseLow: (detail, listenerX) => {
      if (!canPlay('lighthouseLow', 3000)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      duck(0.45, 2.0);
      if (playSting('alarm', { sfx: true, gain: 0.6, pan })) return;
      [0, 0.42, 0.84].forEach((d, i) => {
        bell(9, 0.07 + i * 0.01, d, 0.8, 3, pan);
        bell(12, 0.04, d + 0.005, 0.6, 3, pan);
      });
    },
    // 등대가 꺼짐(밤이 진다): 낮은 종 한 번, 빛이 꺼지는 바람, 내려앉는 네 음.
    lighthouseOut: () => {
      stopHorn();
      duck(0.8, 2.5);
      thump(80, 30, 0.3, 1.2, 0, 3);
      hiss({ dur: 1.4, vol: 0.08, type: 'lowpass', freq: 1800, to: 120, attack: 0.02, pri: 3 });
      bell(-24, 0.08, 0.05, 2.0, 3);
      bell(-17, 0.05, 0.07, 1.6, 3);
      [4, 0, -5, -8].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.6, vol: 0.04, delay: 0.3 + i * 0.22, filter: { freq: 1400 }, pri: 3 }));
    },
    // 불빛이 참: 따뜻하게 오르는 두 음. 맡기기 회복은 폭발이 가라앉을 즈음(0.45초 뒤), 자연 회복은 작게, 등대 수리(가득)는 화음까지.
    lighthouseRepair: (detail, listenerX) => {
      if (!canPlay('lighthouseRepair', 350)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      const source = detail?.source;
      const full = source === 'card' || source === 'repair' || (detail?.amount >= 10 && detail?.hp >= detail?.maxHp);
      const soft = source === 'regen' ? 0.5 : 1;
      const d = source === 'bank' ? 0.45 : 0;
      tone({ freq: noteHz(0), type: 'sine', dur: 0.3, vol: 0.03 * soft, attack: 0.03, delay: d, pan, pri: 1 });
      tone({ freq: noteHz(7), type: 'sine', dur: 0.4, vol: 0.028 * soft, attack: 0.03, delay: d + 0.08, pan, pri: 1 });
      if (full) {
        [-12, -5, 0, 4].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.9, vol: 0.035, attack: 0.08, delay: d + 0.15 + i * 0.02, filter: { freq: 2000 }, pri: 2 }));
        bell(12, 0.05, d + 0.3, 0.7, 2);
      }
    },

    // ── v0.19 우두머리·중간 보스 ──
    // 우두머리 등장: 낮은 금관이 단2도(A2+B♭2)로 부딪으며 부풀고, 큰 북 두 번, 쇳소리 긁힘.
    eliteSpawn: (detail, listenerX) => {
      if (!canPlay('eliteSpawn', 1500)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      duck(0.35, 1.6);
      [[-27, -6, 0.045], [-26, 6, 0.045], [-15, 0, 0.03]].forEach(([semi, detune, vol]) =>
        tone({ freq: noteHz(semi), type: 'sawtooth', detune, dur: 1.4, vol, attack: 0.35, hold: 0.4, filter: { freq: 500, to: 1400, q: 1.2 }, pan, pri: 2 }));
      drum(0.3, 0);
      drum(0.26, 0.35);
      hiss({ dur: 0.6, vol: 0.03, type: 'bandpass', freq: 3200, to: 1800, q: 4, attack: 0.2, delay: 0.2, trem: { rate: 16, depth: 0.6 }, pan, pri: 2 });
    },
    // 우두머리 쓰러짐: 큰 붐 + 밝은 장조 찌르기 + 반짝임 폭포(등불 상자가 떨어진다).
    eliteKilled: (detail, listenerX) => {
      if (!canPlay('eliteKilled', 600)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      duck(0.45, 1.4);
      thump(110, 32, 0.38, 0.8, 0, 3);
      hiss({ dur: 0.6, vol: 0.12, type: 'lowpass', freq: 2400, to: 160, pri: 3 });
      [-12, -5, 0, 4, 7].forEach((semi, i) => tone({ freq: noteHz(semi), type: i < 2 ? 'sawtooth' : 'triangle', dur: 0.5, vol: i < 2 ? 0.03 : 0.045, attack: 0.01, delay: 0.05 + i * 0.01, filter: { freq: 2400, to: 900 }, pri: 3 }));
      [12, 16, 19, 24, 28].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.35, vol: 0.03, delay: 0.15 + i * 0.05, pan: pan + (i - 2) * 0.2, pri: 2 }));
    },
    // 중간 보스 예고(5초 전): 경고 나팔 + 낮게 차오르는 땅 울림. 나팔 음원이 없으면 합성 뿔피리.
    midbossWarning: () => {
      if (!canPlay('midbossWarning', 3000)) return;
      duck(0.45, 2.6);
      if (!playSting('horn', { sfx: true, gain: 0.75 })) hornSynth(0);
      tone({ freq: 55, to: 62, type: 'sine', dur: 2.4, vol: 0.08, attack: 1.6, pri: 2 });
    },
    // 중간 보스 등장: 큰 북·징·부딪는 금관·가시 긁힘 징글(3초). 음악은 같은 순간 중간 보스 곡으로 바뀐다(cues → midbossMusic).
    midbossSpawn: () => {
      if (!canPlay('midbossSpawn', 3000)) return;
      duck(0.6, 2.6);
      if (playSting('midbossSting', { sfx: true, gain: 0.85 })) return;
      roar(1, 1.25);
      drum(0.32, 0);
    },
    // 굴러 돌진 예고(예고선 dur초, 기본 1.1초): 차오르는 굴림과 낮은 톱니, 0.3초 전 '틱'(보스 돌진 예고와 같은 문법).
    midbossCharge: (detail, listenerX) => {
      if (!canPlay('midbossCharge', 400)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      const dur = Math.max(0.3, Math.min(1.6, detail?.dur || 1.1));
      hiss({ dur, vol: 0.1, type: 'lowpass', freq: 160, to: 700, q: 0.8, attack: dur * 0.7, trem: { rate: 14, depth: 0.6 }, pan, pri: 2 });
      tone({ freq: 60, to: 120, type: 'sawtooth', dur, vol: 0.04, attack: dur * 0.8, filter: { freq: 300, to: 1200 }, pan, pri: 2 });
      tone({ freq: 2000, type: 'sine', dur: 0.05, vol: 0.035, delay: Math.max(0, dur - 0.3), pan, pri: 2 });
    },
    // 굴러 돌진(0.9초): 가시 공이 땅을 구르며 지나가는 덜덜 울림과 쇄도하는 바람(구르는 방향으로 옮겨 간다).
    midbossRoll: (detail, listenerX) => {
      if (!canPlay('midbossRoll', 400)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      const to = Number.isFinite(detail?.dirX) ? Math.max(-0.8, Math.min(0.8, pan + detail.dirX * 0.8)) : -pan;
      hiss({ dur: 0.9, vol: 0.1, type: 'lowpass', freq: 500, to: 200, q: 0.8, attack: 0.05, trem: { rate: 18, depth: 0.7 }, pan, panTo: to, pri: 2 });
      hiss({ dur: 0.55, vol: 0.08, type: 'bandpass', freq: 500, to: 2000, q: 0.9, attack: 0.05, pan, panTo: to, pri: 2 });
      thump(90, 50, 0.12, 0.3, 0, 2);
    },
    // 가시 고리 예고(dur초): 큰 밤송이처럼 부풀며 삐걱, 0.25초 전 '틱'.
    midbossNovaCharge: (detail, listenerX) => {
      if (!canPlay('midbossNovaCharge', 400)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      const dur = Math.max(0.4, Math.min(1.6, detail?.dur || 1));
      hiss({ dur, vol: 0.07, type: 'bandpass', freq: 250, to: 1000, q: 1.4, attack: dur * 0.85, pan, pri: 2 });
      creak(0.05, 32, 70, dur * 0.9, 0.045, pan, 2);
      tone({ freq: 2200, type: 'sine', dur: 0.05, vol: 0.035, delay: dur - 0.25, pan, pri: 2 });
    },
    // 가시 소용돌이 예고(2단계): 도는 바람이 차오른다.
    midbossSpiralCharge: (detail, listenerX) => {
      if (!canPlay('midbossSpiralCharge', 400)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      const dur = Math.max(0.4, Math.min(1.6, detail?.dur || 0.8));
      hiss({ dur, vol: 0.06, type: 'bandpass', freq: 400, to: 1800, q: 1.2, attack: dur * 0.8, spin: { rate: 3, depth: 0.6 }, pan, pri: 2 });
      tone({ freq: 2200, type: 'sine', dur: 0.05, vol: 0.035, delay: dur - 0.25, pan, pri: 2 });
    },
    // 가시 소용돌이(dur초, 0.12초마다 두 갈래): 빙빙 도는 바람 위로 '피슝'이 고르게 이어진다(음성을 아끼려 0.24초마다).
    midbossSpiral: (detail, listenerX) => {
      if (!canPlay('midbossSpiral', 500)) return;
      const dur = Math.max(0.5, Math.min(3, detail?.dur || 2));
      hiss({ dur, vol: 0.05, type: 'bandpass', freq: 1600, to: 2600, q: 1.5, attack: 0.1, spin: { rate: 2.5, depth: 0.8 }, pri: 1 });
      for (let t = 0; t < dur; t += 0.24) hiss({ dur: 0.06, vol: 0.024, type: 'bandpass', freq: vary(3000, 0.15), to: 1400, q: 2, delay: t, pan: Math.sin(t * 6) * 0.7, pri: 0 });
    },
    // 보스가 와서 왕밤송이가 굴러 떠남: 멀어지는 굴림(보상 없음, 담담하게).
    midbossLeave: (detail, listenerX) => {
      if (!canPlay('midbossLeave', 1000)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      hiss({ dur: 1.4, vol: 0.08, type: 'lowpass', freq: 600, to: 150, q: 0.8, attack: 0.05, trem: { rate: 16, depth: 0.6 }, pan, panTo: pan < 0 ? -0.9 : 0.9, pri: 2 });
    },
    // 빛갉이 무리가 가장자리에 나타남: 작은 발들이 사각사각 기어 오는 소리(첫 무리는 조금 크게).
    gnawerGroup: (detail, listenerX) => {
      if (!canPlay('gnawerGroup', 1500)) return;
      const pan = sidePan(detail, listenerX) * 0.8;
      const s = detail?.first ? 1.3 : 1;
      hiss({ dur: 0.9, vol: 0.035 * s, type: 'bandpass', freq: 3000, q: 2, attack: 0.3, trem: { rate: 26, depth: 0.8 }, pan, pri: 1 });
      [0.1, 0.35, 0.6].forEach(d => hiss({ dur: 0.025, vol: 0.03 * s, type: 'bandpass', freq: vary(2400, 0.15), q: 2, delay: d, pan, pri: 1 }));
      tone({ freq: noteHz(-8), to: noteHz(-9), type: 'triangle', dur: 0.5, vol: 0.02 * s, attack: 0.1, delay: 0.2, filter: { freq: 900 }, pan, pri: 1 });
    },
    // v0.31 등대 습격: 마을 종을 네 번 급하게 친다
    raidWarn: () => {
      if (!canPlay('raidWarn', 3000)) return;
      [0, 0.3, 0.6, 0.9].forEach((d, i) => {
        tone({ freq: noteHz(7), type: 'triangle', dur: 0.55, vol: 0.075, attack: 0.002, delay: d, pri: 3 });
        tone({ freq: noteHz(7) * 2.76, type: 'sine', dur: 0.26, vol: 0.035, attack: 0.002, delay: d, pri: 2 });
        tone({ freq: noteHz(-17), type: 'sine', dur: 0.3, vol: i ? 0.03 : 0.05, attack: 0.004, delay: d, pri: 2 });
        hiss({ dur: 0.025, vol: 0.05, type: 'highpass', freq: 2600, delay: d, pri: 2 });
      });
    },
    // 다 막아 냈다: 밝은 종 셋이 차례로
    raidWin: () => {
      if (!canPlay('raidWin', 1500)) return;
      [0, 4, 7, 12].forEach((n, i) => tone({ freq: noteHz(n), type: 'triangle', dur: 0.4, vol: 0.055, attack: 0.004, delay: i * 0.09, pri: 3 }));
    },
    // 큰 나방(우두머리)이 작은 나방을 부름: 퍼덕이는 바람과 낮은 울림.
    eliteSummon: (detail, listenerX) => {
      if (!canPlay('eliteSummon', 800)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      [0, 0.12, 0.24].forEach((d, i) => flap(d, 0.05 - i * 0.01, pan, 1.3));
      tone({ freq: noteHz(-15), to: noteHz(-14), type: 'sawtooth', dur: 0.6, vol: 0.025, attack: 0.15, filter: { freq: 800 }, pan, pri: 2 });
    },
    // 부엉이가 채기를 놓침: 헛손질하는 날갯짓 바람.
    owlMiss: (detail, listenerX) => {
      if (!canPlay('owlMiss', 400)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      hiss({ dur: 0.25, vol: 0.06, type: 'bandpass', freq: 1800, to: 700, q: 1, attack: 0.03, pan, pri: 1 });
      flap(0.18, 0.035, pan, 1);
    },
    // 가시 고리(16개): 부풀었다 '파바박' 사방으로.
    midbossNova: (detail, listenerX) => {
      if (!canPlay('midbossNova', 300)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      thump(180, 70, 0.14, 0.2, 0, 2);
      hiss({ dur: 0.3, vol: 0.08, type: 'bandpass', freq: 1200, to: 4000, q: 0.8, attack: 0.02, pan, pri: 2 });
      for (let i = 0; i < 8; i++) hiss({ dur: 0.06, vol: 0.028, type: 'bandpass', freq: vary(3200, 0.2), to: 1400, q: 2, delay: 0.02 + i * 0.015, pan: Math.sin(i * 0.8) * 0.7, pri: 1 });
    },
    // 껍질이 갈라짐(체력 절반): 쩍 갈라지는 소리 + 낮은 삐걱 + 차오르는 긴장음 + 북 두 번.
    midbossPhase2: () => {
      if (!canPlay('midbossPhase2', 2000)) return;
      duck(0.45, 1.8);
      hiss({ dur: 0.12, vol: 0.12, type: 'bandpass', freq: 1800, q: 1.5, pri: 2 });
      creak(0.05, 40, 28, 0.5, 0.05, 0, 2);
      [0.1, 0.18, 0.3].forEach(d => hiss({ dur: 0.04, vol: 0.07, type: 'bandpass', freq: vary(2400, 0.2), q: 2, delay: d, pri: 2 }));
      tone({ freq: 82, to: 165, type: 'sawtooth', dur: 1.2, vol: 0.05, attack: 1.0, detune: 10, filter: { freq: 300, to: 1500 }, delay: 0.25, pri: 2 });
      drum(0.3, 1.3);
      drum(0.34, 1.55);
    },
    // 왕밤송이 격파(큰 승리): 큰 붐 + 금빛 종 + 천천히 피는 C장조 화음 + 반짝임 폭포. 음악은 격파 소리 뒤에 과수원 층으로 돌아온다.
    midbossKilled: () => {
      if (!canPlay('midbossKilled', 3000)) return;
      bossDownAt = ctx.currentTime; // v0.22 곧 이어지는 막 징을 이 승리 소리 뒤로 민다
      stopHorn();
      duck(0.75, 2.6);
      lastGoldAt = ctx.currentTime;
      if (!playSting('gold', { sfx: true, gain: 0.75, delay: 0.03 })) goldBellSynth(0.03, 1, 0.75);
      thump(70, 26, 0.45, 1.3, 0, 3);
      hiss({ dur: 1.1, vol: 0.13, type: 'lowpass', freq: 2200, to: 120, pri: 3 });
      [-24, -17, -12, -8, -5, 0, 4].forEach((semi, i) => tone({ freq: noteHz(semi), type: i < 1 ? 'sine' : 'triangle', dur: 1.8, vol: i < 1 ? 0.08 : 0.045, attack: 0.3, delay: 0.35 + i * 0.03, pri: 3 }));
      [12, 16, 19, 24, 28, 31].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.45, vol: 0.03, delay: 0.6 + i * 0.07, pan: -0.5 + i * 0.2, pri: 3 }));
    },
    // 설치물이 수명을 다함: 아주 작은 나무 '톡'(자주 나므로 작게).
    buildGone: (detail, listenerX) => {
      if (!canPlay('buildGone', 300)) return;
      knock(0, 230, 0.03, sidePan(detail, listenerX) * 0.5, 0);
    },

    // ── v0.20 한 판 더: 구조 목표·랭크·도전 과제 ──
    // 구조 목표 달성(판에 한 번): 풍물 잔치 징글(꽹과리·북·날라리, 1.8초). 같은 순간의 맡기기 폭발이 먼저 터지도록 0.45초 뒤에 들어간다.
    missionDone: () => {
      if (!canPlay('missionDone', 3000)) return;
      duck(0.45, 2.2);
      missionAt = ctx.currentTime;
      missionVoice = playSting('mission', { sfx: true, gain: 0.7, delay: 0.45 }) || null;
      if (missionVoice) return;
      [0.45, 0.67, 0.89].forEach((d, i) => drum(0.22 + i * 0.04, d, 3));
      [7, 12, 14, 16].forEach((semi, i) => bell(semi, 0.05, 0.5 + i * 0.12, 0.6, 3));
    },
    // 누리가 등대에서 기다림(목표가 모자라 새벽이 미뤄짐): 부드럽지만 조금 조이는 신호 — 낮은 D·A 지속음이 부풀고,
    // 누리의 '아직이야' 두 음(A5 → C6, 끝이 열린 단3도)과 작은 심장 북 두 번. 꾸짖지 않게, 6초에 한 번.
    dawnBlocked: (detail, listenerX) => {
      if (!canPlay('dawnBlocked', 6000)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      duck(0.2, 1.8);
      [[-22, 0.035], [-15, 0.025]].forEach(([semi, vol]) => tone({ freq: noteHz(semi), type: 'triangle', dur: 1.7, vol, attack: 0.45, hold: 0.5, filter: { freq: 900 }, pri: 2 }));
      musicBox(9, 0.045, 0.12, pan);
      musicBox(12, 0.04, 0.44, pan);
      thump(70, 45, 0.12, 0.14, 0.75, 2);
      thump(70, 45, 0.09, 0.14, 0.93, 2);
    },
    // 결과 화면 랭크 도장(audio.rankStamp가 부른다): 등급별 징글을 delay초 뒤에, 음악을 등급만큼 낮춘다. 음원이 없으면 합성 도장.
    rankStamp: detail => {
      if (!canPlay('rankStamp', 1200)) return;
      const grade = String(detail?.grade || 'C').toUpperCase();
      const spec = AUDIO_RANK[grade] || AUDIO_RANK.C;
      const delay = Math.max(0, Math.min(3, Number(detail?.delay) || 0));
      duck(spec.duck, spec.duckFor + delay);
      if (playSting(spec.sting, { sfx: true, gain: spec.gain, delay: 0.02 + delay })) return;
      rankSynth(AUDIO_RANK[grade] ? grade : 'C', delay);
    },
    // 도전 과제 달성(audio.achievement가 부른다): 맑은 종 징글. 한 번에 여럿이면 위로 종이 더 붙는다(최대 3).
    achievement: detail => {
      if (!canPlay('achievement', 500)) return;
      const count = Math.max(1, Math.min(4, Math.round(Number(detail?.count) || 1)));
      duck(0.3, 1.3);
      if (!playSting('achievement', { sfx: true, gain: 0.42, delay: 0.02 })) [16, 19, 24].forEach((semi, i) => bell(semi + 12, 0.05, i * 0.07, 0.8, 3));
      for (let i = 1; i < count; i++) bell([28, 31, 36][i - 1], 0.035, 0.45 + i * 0.12, 0.6, 2, (i % 2 ? 0.3 : -0.3));
    },

    // ── v0.21 막·쉼표·막 선물 ──
    // 막 전환(2막 한밤·3막 새벽 직전): 막 징글을 지금 곡의 다음 박에 맞춰 울리고 음악을 잠깐 낮춘다. 층은 cues → setAct가 올린다.
    // 같은 순간 쉼표 등대 종이 먼저 예약돼 있었으면 징 다음으로 옮긴다. 음원이 없으면 합성 징 + 북. 1막(판 시작)은 소리 없이.
    actChange: detail => {
      const n = Math.round(Number(detail?.act) || 0);
      if (n < 2 || !canPlay(`actChange:${n}`, 4000)) return;
      const now = ctx.currentTime;
      // v0.22 막은 보스가 쓰러져야 넘어간다: 승리 소리(금빛 종·화음)가 잦아드는 afterBoss초 뒤 박에 징을 치고,
      // 그 사이를 위로 쓸리는 바람으로 잇는다(승리 → 징 → 등대 종이 한 줄로 들린다).
      const afterBoss = now - bossDownAt < 2.5;
      const delay = gridDelay(1, afterBoss ? Math.max(0.05, bossDownAt + AUDIO_ACTS.afterBoss - now) : 0.05);
      if (afterBoss) hiss({ dur: 0.6, vol: 0.035, type: 'bandpass', freq: 400, to: 2600, q: 0.9, attack: 0.55, delay: Math.max(0, delay - 0.6), pri: 3 });
      actStingAt = now + delay;
      duck(0.4, 2.8 + delay);
      const spec = AUDIO_ACTS.stings[n] || AUDIO_ACTS.stings[3];
      if (!playSting(spec.sting, { sfx: true, gain: spec.gain, delay })) {
        jingSynth(delay, n >= 3 ? 1.12 : 1);
        drum(0.3, delay, 3);
        if (n >= 3) [0.25, 0.5].forEach(d => drum(0.24, delay + d, 3));
      }
      if (restBells && restBells.at > now - 0.01 && restBells.at < actStingAt + AUDIO_ACTS.rest.afterJing) {
        for (const voice of restBells.voices) silence(voice);
        restBellsAt(actStingAt + AUDIO_ACTS.rest.afterJing - now, restBells.strokes);
      }
    },
    // 막 사이 쉼표(약 10초)의 시작: 등대 종을 들어설 막 수만큼(2~3번) 느긋하게 친다. 막 전환 징이 방금(또는 곧) 울리면 징 다음에.
    // 음악을 낮추고 새 막 층을 미루는 일은 cues → audio.actBreak가 한다.
    actBreak: detail => {
      if (!canPlay('actBreak', 3000)) return;
      const now = ctx.currentTime;
      const strokes = Math.max(2, Math.min(3, Math.round(Number(detail?.act) || act + 1)));
      const at = actStingAt > now - 1.2 ? Math.max(now + 0.05, actStingAt + AUDIO_ACTS.rest.afterJing) : now + 0.05;
      duck(0.25, 1.5);
      restBellsAt(at - now, strokes);
    },
    // 막 선물 카드가 열림: 레벨업(밝은 C장조 종 아르페지오)과 다르게 — 복주머니 끈이 풀리는 '스르륵', 작은 방울 짤랑,
    // 대금 두 음 부름(G4→C5)과 따뜻한 F장조 화음, 낮은 징 한 번. 느리고 따뜻하게 "선물이야"로 들린다.
    actGift: () => {
      if (!canPlay('actGift', 1500)) return;
      duck(0.4, 1.6);
      hiss({ dur: 0.3, vol: 0.04, type: 'bandpass', freq: 900, to: 2600, q: 1.1, attack: 0.18, pri: 3 });
      for (let i = 0; i < 7; i++) tone({ freq: vary(4200, 0.08), type: 'sine', dur: 0.07, vol: 0.016, delay: 0.18 + i * 0.045 + Math.random() * 0.02, pan: (Math.random() - 0.5) * 0.8, pri: 2 });
      [[-5, 0.3, 0.28], [0, 0.62, 0.75]].forEach(([semi, d, len]) => tone({ freq: noteHz(semi), type: 'triangle', dur: len, vol: 0.045, attack: 0.05, hold: len * 0.4, delay: d, vib: { rate: 5, depth: noteHz(semi) * 0.007 }, filter: { freq: 2200 }, pri: 3 }));
      [-19, -15, -12, -7, -3].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 1.2, vol: 0.03, attack: 0.25, delay: 0.55 + i * 0.03, filter: { freq: 1600 }, pri: 3 }));
      jingSynth(0.55, 1.3, 0.45);
    },
    // 일어서기(한 판에 한 번, 하트 2개로): 빛이 번쩍이며 둘레 적을 밀어내는 '화악'(낮은 붐 + 퍼지는 바람)이 먼저,
    // 그 위로 따뜻한 C장조가 차오르고 심장이 다시 뛴다(두 번), 위로 흩어지는 종.
    revive: () => {
      if (!canPlay('revive', 2000)) return;
      stopHorn();
      duck(0.6, 2.0);
      thump(110, 34, 0.38, 0.7, 0.02, 3);
      hiss({ dur: 0.7, vol: 0.12, type: 'lowpass', freq: 3000, to: 200, attack: 0.01, delay: 0.02, pri: 3 });
      hiss({ dur: 0.9, vol: 0.035, type: 'highpass', freq: 5000, to: 9000, attack: 0.1, delay: 0.04, pri: 3 });
      [-12, -5, 0, 4, 7].forEach((semi, i) => tone({ freq: noteHz(semi), type: i ? 'triangle' : 'sine', dur: 1.3, vol: i ? 0.035 : 0.06, attack: 0.3, delay: 0.1 + i * 0.03, filter: { freq: 2600 }, pri: 3 }));
      thump(70, 45, 0.2, 0.15, 0.55, 3);
      thump(70, 45, 0.24, 0.15, 0.75, 3);
      [12, 16, 19, 24].forEach((semi, i) => bell(semi, 0.045, 0.3 + i * 0.07, 0.7, 3, (i - 1.5) * 0.3));
    },

    // ── v0.21 봉인 상자(득템은 등대까지) ──
    // 떨어짐(중간 보스·우두머리·보스): 큰 처치 소리가 지나간 뒤(0.3초) 무거운 상자 '쿵'과 봉인이 숨 쉬는 5도(E·B), 위로 오르는 종 셋.
    // 전설 봉인은 금빛 펼침이 더해진다.
    sealDrop: (detail, listenerX) => {
      if (!canPlay('sealDrop', 600)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      const d = 0.3;
      thump(110, 48, 0.24, 0.35, d, 2);
      knock(d + 0.02, 150, 0.08, pan);
      [[-8, -4], [-1, 4]].forEach(([semi, detune], i) => tone({ freq: noteHz(semi), type: 'triangle', detune, dur: 1.1, vol: 0.03, attack: 0.25, hold: 0.3, delay: d + 0.08, filter: { freq: 1600 }, vib: { rate: 3.2 + i, depth: 2 }, pan, pri: 2 }));
      [7, 12, 16].forEach((semi, i) => bell(semi, 0.05, d + 0.2 + i * 0.09, 0.7, 2, pan));
      if (detail?.legend) goldReveal(d + 0.25);
    },
    // 줄에 섬: 자물쇠 '딸깍-착' + 따뜻한 5도 종 + 맴도는 반짝임(주민 합류보다 무겁고 귀하게). 전설은 높은 종이 하나 더.
    sealJoin: (detail, listenerX) => {
      if (!canPlay('sealJoin', 300)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      knock(0, 420, 0.06, pan);
      knock(0.07, 330, 0.07, pan);
      bell(7, 0.08, 0.1, 0.6, 2, pan);
      bell(14, 0.06, 0.18, 0.7, 2, pan);
      hiss({ dur: 0.6, vol: 0.02, type: 'bandpass', freq: 3000, to: 6000, q: 1.2, attack: 0.2, delay: 0.12, spin: { rate: 2.5, depth: 0.5 }, pri: 1 });
      if (detail?.legend) bell(24, 0.05, 0.3, 0.9, 2, pan);
    },
    // 등대에 맡김(크고 기쁘게): 봉인 징글(징·북·가야금 쓸어 올림·날라리 '따안!'·종)을 맡기기 폭발 바로 뒤(0.12초)에 울리고 음악을 크게 낮춘다.
    // 징글의 정점은 0.5초 안에 끝나, 같은 순간 열리는 등불 상자 룰렛의 당첨음(1.2초)과 겹치지 않는다. 전설이면 금빛 종이 5도 위로 겹친다.
    sealBanked: detail => {
      if (!canPlay('sealBanked', 1200)) return;
      stopHorn();
      duck(0.65, 2.4);
      if (!playSting('seal', { sfx: true, gain: 0.95, delay: 0.12 })) sealSynth(0.12); // 폰 대역에서 금빛 상자 당첨음(0.8)만큼 크게
      if (!detail?.legend) return;
      lastGoldAt = ctx.currentTime;
      if (!playSting('gold', { sfx: true, gain: 0.55, rate: 1.5, delay: 0.42 })) goldBellSynth(0.42, 1.5, 0.55);
    },
    // 부엉이가 채 가 그 판에서 잃음: 봉인 반짝임이 멀어지며 사그라지고, 아쉬운 하행(E–C–A–E)과 낮은 종 한 번, 멀어지는 날갯짓. 꾸짖지 않게.
    sealLost: (detail, listenerX) => {
      if (!canPlay('sealLost', 1500)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      duck(0.3, 1.6);
      hiss({ dur: 1.0, vol: 0.03, type: 'bandpass', freq: 6000, to: 1200, q: 1.2, attack: 0.05, pan, panTo: pan < 0 ? -0.9 : 0.9, pri: 2 });
      [4, 0, -3, -8].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.55, vol: 0.045, delay: 0.1 + i * 0.2, filter: { freq: 1500 }, pan, pri: 2 }));
      bell(-15, 0.05, 0.9, 1.4, 2, pan);
      [0.15, 0.4].forEach((d, i) => flap(d, 0.03 - i * 0.01, pan, 0.9));
    },
    // 부엉이 둥지에 내려놓음(되찾을 수 있다, 경고): 둥지 잔가지 '바스락' + 낮게 깔리는 '부-엉' + 높은 단2도 경고 두 번. 봉인이면 봉인 반짝임.
    nestDrop: (detail, listenerX) => {
      if (!canPlay('nestDrop', 800)) return;
      const pan = sidePan(detail, listenerX) * 0.8;
      for (let i = 0; i < 4; i++) hiss({ dur: 0.03, vol: 0.05, type: 'bandpass', freq: vary(2200, 0.2), q: 1.8, delay: i * 0.05, pan, pri: 2 });
      tone({ freq: 330, to: 311, type: 'sine', dur: 0.36, vol: 0.05, attack: 0.05, delay: 0.12, vib: { rate: 6, depth: 4 }, pan, pri: 2 });
      [[0.5, 16], [0.62, 17], [0.86, 16], [0.98, 17]].forEach(([d, semi]) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.1, vol: 0.04, attack: 0.004, delay: d, pan, pri: 2 }));
      if (detail?.seal) hiss({ dur: 0.7, vol: 0.02, type: 'bandpass', freq: 3000, to: 6000, q: 1.2, attack: 0.2, delay: 0.2, pan, pri: 1 });
    },
    // 둥지에서 되찾음(안도): 숨을 내쉬는 바람 + 따뜻하게 오르는 장3도·5도 종. 봉인이면 자물쇠 '딸깍'과 높은 종이 더해진다.
    nestRescue: (detail, listenerX) => {
      if (!canPlay('nestRescue', 600)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      hiss({ dur: 0.5, vol: 0.04, type: 'lowpass', freq: 1400, to: 300, attack: 0.08, pan, pri: 2 });
      [[0, 0.06], [4, 0.1], [7, 0.16]].forEach(([semi, d]) => bell(semi, 0.06, d, 0.6, 2, pan));
      [-12, -5].forEach(semi => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.9, vol: 0.035, attack: 0.1, delay: 0.08, filter: { freq: 1500 }, pan, pri: 2 }));
      if (detail?.seal) {
        knock(0.02, 420, 0.05, pan);
        bell(19, 0.05, 0.3, 0.8, 2, pan);
      }
    },
    // 둥지째 사라짐(작고 슬프게): 작은 반짝임이 꺼지고 내려가는 단3도(C5→A4) 두 음. 봉인이면 아주 작은 낮은 종.
    nestGone: (detail, listenerX) => {
      if (!canPlay('nestGone', 800)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      hiss({ dur: 0.5, vol: 0.015, type: 'bandpass', freq: 5000, to: 2000, q: 1.4, attack: 0.02, pan, pri: 1 });
      [[0, 0.05], [-3, 0.3]].forEach(([semi, d]) => tone({ freq: noteHz(semi), type: 'triangle', dur: 0.45, vol: 0.03, delay: d, filter: { freq: 1400 }, pan, pri: 1 }));
      if (detail?.seal) bell(-15, 0.03, 0.55, 1.0, 1, pan);
    },

    // ── v0.21 마을(UI가 playCue로 가짜 사건을 보낸다) ──
    // 훈련장 구매 { type: 'train', id, level }: 랑의 북 '둥-둥 딱!' 위로 단계만큼 높아지는 종 세 음과 빛 조각이 차오르는 바람.
    train: detail => {
      if (!canPlay('train', 250)) return;
      const lv = Math.max(1, Math.min(5, Math.round(Number(detail?.level) || 1)));
      duck(0.3, 1.0);
      festDrum('low', 0, -0.2);
      festDrum('low', 0.16, 0.2, 0.85);
      festDrum('high', 0.3, 0, 1.1);
      [0, 2, 4].forEach((step, i) => bell(penta(lv + step), 0.06, 0.32 + i * 0.07, 0.6, 3));
      hiss({ dur: 0.35, vol: 0.025, type: 'bandpass', freq: 1500, to: 6000, q: 0.9, attack: 0.25, delay: 0.3, pri: 3 });
    },
    // 대장간 봉인 풀기 { type: 'unseal', weapon, legend }: 망치 '깡! 깡!' → 봉인이 '쩍' 갈라지며 쇠사슬 조각이 흩어지고 → 따뜻한 화음과 종이 핀다.
    // 전설 무기는 금빛 펼침이 더해진다.
    unseal: detail => {
      if (!canPlay('unseal', 600)) return;
      duck(0.45, 2.0);
      anvil(0, 1);
      anvil(0.28, 1.15);
      hiss({ dur: 0.1, vol: 0.12, type: 'bandpass', freq: 2200, q: 1.2, delay: 0.56, pri: 3 });
      thump(140, 55, 0.2, 0.3, 0.56, 3);
      for (let i = 0; i < 6; i++) tone({ freq: vary(2400 + i * 260, 0.1), type: 'sine', dur: 0.12, vol: 0.022, delay: 0.6 + i * 0.045, pan: (i % 2 ? 1 : -1) * (0.2 + i * 0.1), pri: 2 });
      [-19, -12, -8, -5, 0].forEach((semi, i) => tone({ freq: noteHz(semi), type: i ? 'triangle' : 'sine', dur: 1.4, vol: i ? 0.04 : 0.06, attack: 0.15, delay: 0.66 + i * 0.03, filter: { freq: 2400 }, pri: 3 }));
      [12, 16, 19, 24].forEach((semi, i) => bell(semi, 0.05, 0.78 + i * 0.07, 0.7, 3));
      if (detail?.legend) goldReveal(0.75);
    },

    // ── v0.21 새 적 ──
    // 밤거미가 거미줄 덩이를 뱉음: 젖은 '퉤' + 덩이가 날아가는 짧은 바람(거미 쪽 → 떨어질 자리 쪽).
    spiderSpit: (detail, listenerX) => {
      if (!canPlay('spiderSpit', 150)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      const to = Number.isFinite(detail?.tx) ? sidePan({ x: detail.tx }, listenerX) * 0.7 : pan;
      hiss({ dur: 0.07, vol: 0.06, type: 'bandpass', freq: 1400, to: 600, q: 1.4, attack: 0.004, pan, pri: 1 });
      tone({ freq: 520, to: 260, type: 'sine', dur: 0.08, vol: 0.05, pan, pri: 1 });
      hiss({ dur: 0.3, vol: 0.025, type: 'bandpass', freq: 900, to: 1800, q: 1.6, attack: 0.08, delay: 0.04, pan, panTo: to, pri: 0 });
    },
    // 거미줄 판이 생김: 끈적한 '철퍽' + 줄이 늘어나는 고무 같은 떨림 + 가는 실 반짝임.
    webLand: (detail, listenerX) => {
      if (!canPlay('webLand', 150)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      hiss({ dur: 0.16, vol: 0.07, type: 'lowpass', freq: 1300, to: 260, attack: 0.004, pan, pri: 1 });
      tone({ freq: 190, to: 140, type: 'triangle', dur: 0.28, vol: 0.04, attack: 0.01, vib: { rate: 17, depth: 14 }, pan, pri: 1 });
      tone({ freq: noteHz(19), type: 'sine', dur: 0.35, vol: 0.012, attack: 0.05, delay: 0.05, vib: { rate: 9, depth: 6 }, pan, pri: 0 });
    },
    // 도깨비불 순간이동: 휘도는 바람 '휘익'과 푸른 불꽃이 떠오르는 기묘한 꺾임, 이어서 심지 동안 점점 빨라지며 오르는 틱(startFuse).
    // 심지 동안 잡히면 cues가 wispSnuff로, 터지면 wispBoom이 남은 틱을 걷어 낸다.
    wispBlink: (detail, listenerX) => {
      const pan = sidePan(detail, listenerX) * 0.7;
      if (canPlay('wispBlink', 120)) {
        hiss({ dur: 0.22, vol: 0.045, type: 'bandpass', freq: 2600, to: 700, q: 1.3, attack: 0.03, spin: { rate: 6, depth: 0.4 }, pan, pri: 1 });
        tone({ freq: noteHz(7), bend: [[0.08, noteHz(14)], [0.3, noteHz(9)]], type: 'sine', dur: 0.3, vol: 0.03, attack: 0.02, vib: { rate: 9, depth: 18 }, pan, pri: 1 });
      }
      startFuse(detail, pan);
    },
    // 도깨비불 폭발(고리 안 피오는 하트 1, 둘레 적도 다친다): 남은 틱을 걷고, 푸른 불이 '펑' 터지는 둥근 폭발 + 흩어지는 꺾임.
    wispBoom: (detail, listenerX) => {
      endFuse(detail);
      if (!canPlay('wispBoom', 90)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      thump(150, 45, 0.22, 0.32, 0, 2);
      hiss({ dur: 0.38, vol: 0.1, type: 'lowpass', freq: 2600, to: 220, attack: 0.004, pan, pri: 2 });
      hiss({ dur: 0.3, vol: 0.03, type: 'bandpass', freq: 3200, to: 1200, q: 1.5, delay: 0.03, spin: { rate: 7, depth: 0.5 }, pan, pri: 1 });
      tone({ freq: noteHz(19), to: noteHz(7), type: 'sine', dur: 0.32, vol: 0.025, delay: 0.04, vib: { rate: 11, depth: 25 }, pan, pri: 1 });
    },
    // 심지 동안 도깨비불을 잡음(터지지 않음): 틱을 걷고 불꽃이 '푸시식' 꺼진다. 심지가 없던 도깨비불이면 소리 없음(처치음은 따로).
    wispSnuff: (detail, listenerX) => {
      if (!endFuse(detail)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      hiss({ dur: 0.3, vol: 0.05, type: 'highpass', freq: 2500, to: 900, attack: 0.01, pan, pri: 1 });
      tone({ freq: noteHz(12), to: noteHz(0), type: 'sine', dur: 0.2, vol: 0.025, pan, pri: 1 });
    },
    // 멧돼지 조준(0.9초 예고선, 떼로 거의 함께): '킁킁' 콧김 두 번 + 앞발로 땅 긁기 + 낮게 차오르는 울림, 돌진 0.3초 전 '틱'(예고 문법).
    // 떼의 조준은 0.3초 안이면 하나로 합친다.
    boarAim: (detail, listenerX) => {
      if (!canPlay('boarAim', 300)) return;
      const pan = sidePan(detail, listenerX) * 0.7;
      const dur = Math.max(0.4, Math.min(1.6, Number(detail?.dur) || 0.9));
      [0, 0.14].forEach((d, i) => hiss({ dur: 0.09, vol: 0.06 - i * 0.01, type: 'bandpass', freq: 520, to: 380, q: 2.2, attack: 0.01, delay: d, trem: { rate: 40, depth: 0.5 }, pan, pri: 2 }));
      hiss({ dur: 0.22, vol: 0.05, type: 'lowpass', freq: 900, to: 300, attack: 0.02, delay: 0.3, trem: { rate: 18, depth: 0.6 }, pan, pri: 1 });
      tone({ freq: 55, to: 80, type: 'sawtooth', dur, vol: 0.03, attack: dur * 0.8, filter: { freq: 220, to: 700 }, pan, pri: 2 });
      tone({ freq: 2000, type: 'sine', dur: 0.05, vol: 0.035, delay: Math.max(0, dur - 0.3), pan, pri: 2 });
    },
    // 멧돼지 돌진(1.2초, 떼): 발굽이 땅을 두드리는 '두두두두' 울림과 지나가는 바람. 떼가 함께 달려도 0.35초 안이면 한 번.
    boarCharge: (detail, listenerX) => {
      if (!canPlay('boarCharge', 350)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      hiss({ dur: 1.1, vol: 0.09, type: 'lowpass', freq: 420, to: 260, q: 0.8, attack: 0.04, trem: { rate: 11, depth: 0.85 }, pan, pri: 1 });
      hiss({ dur: 0.6, vol: 0.05, type: 'bandpass', freq: 500, to: 1800, q: 0.9, attack: 0.1, pan, panTo: -pan, pri: 1 });
      for (let i = 0; i < 5; i++) thump(95, 50, 0.07, 0.07, i * 0.2, 1);
    },

    // ── v0.21 왕거미(중간 보스 2): 사건은 왕밤송이와 같은 이름 + kind 'queenSpider'. cues.js의 CUE_QUEEN_SOUND가 이 소리로 바꾼다 ──
    // 예고(5초 전): 경고 나팔은 같고, 땅 울림 대신 수많은 다리가 사각사각 다가온다.
    queenWarning: () => {
      if (!canPlay('queenWarning', 3000)) return;
      duck(0.45, 2.6);
      if (!playSting('horn', { sfx: true, gain: 0.75 })) hornSynth(0);
      skitter(0.3, 2.0, 0.035);
    },
    // 등장: 중간 보스 징글을 4도 아래(0.75배 속도, 4초)로 무겁게 — A단조로 끝나 중간 보스 곡(D단조)의 딸림으로 이어진다.
    // 위로 '쉬익' 실 바람과 다리 긁힘. 음원이 없으면 낮은 포효 + 북.
    queenSpawn: () => {
      if (!canPlay('queenSpawn', 3000)) return;
      duck(0.6, 3.2);
      if (!playSting('midbossSting', { sfx: true, gain: 0.85, rate: 0.75 })) {
        roar(1, 0.9);
        drum(0.32, 0);
      }
      hiss({ dur: 0.9, vol: 0.06, type: 'bandpass', freq: 4200, to: 1800, q: 1.4, attack: 0.25, delay: 0.1, pri: 2 });
      skitter(0.2, 1.2, 0.04);
    },
    // 실 당기기 예고선(1초): 팽팽해지는 실 — 오르는 삐걱임과 가늘게 떨리는 높은 현, 0.3초 전 '틱'.
    queenPullCharge: (detail, listenerX) => {
      if (!canPlay('queenPullCharge', 400)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      const dur = Math.max(0.4, Math.min(1.6, Number(detail?.dur) || 1));
      creak(0.02, 45, 110, dur * 0.95, 0.04, pan, 2);
      tone({ freq: noteHz(16), to: noteHz(23), type: 'sawtooth', dur, vol: 0.016, attack: dur * 0.8, filter: { type: 'bandpass', freq: 2200, q: 4 }, vib: { rate: 13, depth: 12 }, pan, pri: 2 });
      tone({ freq: 2000, type: 'sine', dur: 0.05, vol: 0.035, delay: Math.max(0, dur - 0.3), pan, pri: 2 });
    },
    // 실 당기기: '휙!' 잡아채는 바람(왕거미 쪽으로) + 굵은 실이 튕기는 낮은 '팅'.
    queenPull: (detail, listenerX) => {
      if (!canPlay('queenPull', 400)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      hiss({ dur: 0.35, vol: 0.09, type: 'bandpass', freq: 2400, to: 500, q: 1, attack: 0.02, pan: -pan, panTo: pan, pri: 2 });
      tone({ freq: 220, to: 160, type: 'sawtooth', dur: 0.45, vol: 0.04, attack: 0.003, filter: { type: 'bandpass', freq: 700, to: 400, q: 3 }, vib: { rate: 24, depth: 8 }, pan, pri: 2 });
      thump(120, 60, 0.12, 0.18, 0.02, 2);
    },
    // 거미줄 부채 예고: 배가 부풀며 '스으읍' 들이쉬고, 0.25초 전 '틱'.
    queenFanCharge: (detail, listenerX) => {
      if (!canPlay('queenFanCharge', 400)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      const dur = Math.max(0.4, Math.min(1.6, Number(detail?.dur) || 0.9));
      hiss({ dur, vol: 0.06, type: 'bandpass', freq: 500, to: 1400, q: 1.2, attack: dur * 0.85, pan, pri: 2 });
      tone({ freq: 70, to: 95, type: 'sine', dur, vol: 0.06, attack: dur * 0.8, pan, pri: 2 });
      tone({ freq: 2200, type: 'sine', dur: 0.05, vol: 0.035, delay: Math.max(0, dur - 0.25), pan, pri: 2 });
    },
    // 거미줄 부채(덩이 다섯): 젖은 '퉤'가 왼쪽에서 오른쪽으로 부채처럼 퍼진다(덩이 수만큼, 3~7).
    queenFan: (detail, listenerX) => {
      if (!canPlay('queenFan', 300)) return;
      const pan = sidePan(detail, listenerX) * 0.4;
      const n = Math.max(3, Math.min(7, Math.round(Number(detail?.count ?? detail?.targets?.length) || 5)));
      thump(160, 80, 0.12, 0.14, 0, 2);
      for (let i = 0; i < n; i++) {
        const p = clampPan(pan + (i / (n - 1) - 0.5) * 1.2);
        hiss({ dur: 0.08, vol: 0.05, type: 'bandpass', freq: vary(1300, 0.1), to: 600, q: 1.4, delay: 0.02 + i * 0.045, pan: p, pri: 1 });
        tone({ freq: vary(480, 0.08), to: 250, type: 'sine', dur: 0.08, vol: 0.035, delay: 0.02 + i * 0.045, pan: p, pri: 1 });
      }
    },
    // 새끼 거미 소환 예고: 알주머니가 꿈틀거리며 부푼다, 0.25초 전 '틱'.
    queenSummonCharge: (detail, listenerX) => {
      if (!canPlay('queenSummonCharge', 400)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      const dur = Math.max(0.4, Math.min(1.6, Number(detail?.dur) || 0.8));
      hiss({ dur, vol: 0.04, type: 'bandpass', freq: 800, to: 2400, q: 2, attack: dur * 0.8, trem: { rate: 18, depth: 0.6 }, pan, pri: 2 });
      tone({ freq: 2200, type: 'sine', dur: 0.05, vol: 0.035, delay: Math.max(0, dur - 0.25), pan, pri: 2 });
    },
    // 새끼 거미 여섯 마리: 알주머니가 '뽁' 터지고 작은 다리들이 사방으로 흩어진다(작은 '찍' 몇 번).
    queenSummon: (detail, listenerX) => {
      if (!canPlay('queenSummon', 500)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      tone({ freq: 340, to: 120, type: 'sine', dur: 0.12, vol: 0.08, pan, pri: 2 });
      hiss({ dur: 0.14, vol: 0.06, type: 'lowpass', freq: 1500, to: 300, pan, pri: 2 });
      skitter(0.06, 0.8, 0.03, pan, 1);
      for (let i = 0; i < 4; i++) tone({ freq: vary(2800, 0.12), to: 3400, type: 'sine', dur: 0.04, vol: 0.016, delay: 0.1 + i * 0.09, pan: clampPan(pan + (i % 2 ? 0.5 : -0.5)), pri: 1 });
    },
    // 체력 절반(거미줄이 커지고 소환이 잦아진다): 실이 끊어질 듯 우는 해금 같은 꺾임 + 낮은 '쉬익' + 북 두 번.
    queenPhase2: () => {
      if (!canPlay('queenPhase2', 2000)) return;
      duck(0.45, 1.8);
      tone({ freq: noteHz(4), bend: [[0.25, noteHz(8)], [0.9, noteHz(3)]], type: 'sawtooth', dur: 0.95, vol: 0.03, attack: 0.05, filter: { type: 'bandpass', freq: 1150, q: 1.6 }, vib: { rate: 6, depth: 10 }, pri: 2 });
      hiss({ dur: 1.0, vol: 0.06, type: 'bandpass', freq: 3800, to: 1400, q: 1.2, attack: 0.3, pri: 2 });
      drum(0.3, 0.9);
      drum(0.34, 1.15);
    },
    // 왕거미 격파(큰 승리): 굵은 실이 '퉁' 끊어지며 내려앉고, 왕밤송이 격파와 같은 금빛 종 + 천천히 피는 C장조 화음 + 반짝임.
    queenKilled: () => {
      if (!canPlay('queenKilled', 3000)) return;
      bossDownAt = ctx.currentTime;
      stopHorn();
      duck(0.75, 2.6);
      tone({ freq: 196, to: 98, type: 'sawtooth', dur: 0.5, vol: 0.05, attack: 0.002, filter: { type: 'bandpass', freq: 600, to: 250, q: 2.5 }, pri: 3 });
      lastGoldAt = ctx.currentTime;
      if (!playSting('gold', { sfx: true, gain: 0.75, delay: 0.12 })) goldBellSynth(0.12, 1, 0.75);
      thump(70, 26, 0.45, 1.3, 0.05, 3);
      hiss({ dur: 1.1, vol: 0.12, type: 'lowpass', freq: 2200, to: 120, delay: 0.05, pri: 3 });
      [-24, -17, -12, -8, -5, 0, 4].forEach((semi, i) => tone({ freq: noteHz(semi), type: i < 1 ? 'sine' : 'triangle', dur: 1.8, vol: i < 1 ? 0.08 : 0.045, attack: 0.3, delay: 0.42 + i * 0.03, pri: 3 }));
      [12, 16, 19, 24, 28, 31].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.45, vol: 0.03, delay: 0.68 + i * 0.07, pan: -0.5 + i * 0.2, pri: 3 }));
    },
    // 보스가 와서 왕거미가 떠남: 다리가 멀어지는 사각거림(보상 없음, 담담하게).
    queenLeave: (detail, listenerX) => {
      if (!canPlay('queenLeave', 1000)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      hiss({ dur: 1.4, vol: 0.04, type: 'bandpass', freq: 3200, to: 2000, q: 2, attack: 0.05, trem: { rate: 26, depth: 0.8 }, pan, panTo: pan < 0 ? -0.9 : 0.9, pri: 2 });
    },

    // ── v0.21 전설 무기(사건 이름은 cues.js의 CUE_LEGEND_SOUND 한곳에서 잇는다) ──
    // 은하수(피오): 별 강이 도는 동안 낮게 흐르는 반짝임. 1.6초에 한 번까지만 새로 얹어(앞 소리가 잦아들 때쯤) 지속음처럼 이어지되
    // 쌓이지 않는다. 가장 낮은 우선순위라 바쁜 순간에는 먼저 빠진다(과하지 않게).
    milkywayFlow: () => {
      if (!canPlay('milkywayFlow', 1600)) return;
      hiss({ dur: 1.8, vol: 0.014, type: 'bandpass', freq: 2400, to: 3600, q: 1.6, attack: 0.6, spin: { rate: 0.6, depth: 0.7 }, pri: 0 });
      const notes = [16, 19, 21, 24, 26, 28];
      for (let i = 0; i < 3; i++) tone({ freq: noteHz(notes[Math.floor(Math.random() * notes.length)]), type: 'sine', dur: 0.5, vol: 0.012, attack: 0.02, delay: 0.15 + i * 0.45 + Math.random() * 0.1, pan: Math.sin(i * 2.1) * 0.6, pri: 0 });
      tone({ freq: noteHz(-24), type: 'sine', dur: 1.7, vol: 0.02, attack: 0.6, hold: 0.4, pri: 0 });
    },
    // 달무리(다올): 원 위에 달무리가 떠 1.5초 동안 끌어모은다 — 돌며 안으로 빨려 드는 바람, 낮게 오르는 울림, 떨리는 달빛 종.
    moonHaloPull: (detail, listenerX) => {
      if (!canPlay('moonHaloPull', 500)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      const dur = Math.max(0.8, Math.min(2.5, Number(detail?.pull ?? detail?.dur) || 1.5));
      hiss({ dur, vol: 0.06, type: 'bandpass', freq: 3000, to: 500, q: 1.1, attack: dur * 0.85, spin: { rate: 2.2, depth: 0.6 }, pan, pri: 2 });
      tone({ freq: 48, to: 72, type: 'sine', dur, vol: 0.08, attack: dur * 0.9, pan, pri: 2 });
      [24, 28, 31].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: dur * 0.9, vol: 0.012, attack: 0.3, delay: i * 0.1, vib: { rate: 7, depth: 9 }, pan, pri: 1 }));
    },
    // 달무리 내리침: 큰 '쿵!' + 퍼지는 바람 + 달빛 화음(A단조 종)이 번쩍인다.
    moonHaloSlam: (detail, listenerX) => {
      if (!canPlay('moonHaloSlam', 400)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      duck(0.3, 0.6);
      thump(120, 32, 0.4, 0.6, 0, 2);
      hiss({ dur: 0.5, vol: 0.12, type: 'lowpass', freq: 3200, to: 180, attack: 0.004, pan, pri: 2 });
      hiss({ dur: 0.6, vol: 0.03, type: 'highpass', freq: 5000, to: 8000, delay: 0.03, pan, pri: 1 });
      [9, 12, 16, 21].forEach((semi, i) => bell(semi, 0.045, 0.03 + i * 0.03, 0.8, 2, clampPan(pan + (i - 1.5) * 0.25)));
    },
    // 불꽃 망루(도담) 세움: 나무 기둥 '착착착' + 불이 '화르륵' 붙고 종 둘.
    fireTowerBuild: (detail, listenerX) => {
      if (!canPlay('fireTowerBuild', 500)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      [0, 0.09, 0.18].forEach((d, i) => knock(d, 200 - i * 20, 0.09, pan));
      thump(140, 60, 0.16, 0.25, 0.2, 2);
      hiss({ dur: 0.55, vol: 0.07, type: 'lowpass', freq: 400, to: 2400, attack: 0.2, delay: 0.24, pan, pri: 2 });
      bell(7, 0.05, 0.42, 0.6, 2, pan);
      bell(14, 0.04, 0.5, 0.7, 2, pan);
    },
    // 불꽃 탄 발사(1.2초마다 여러 적에게): 박격포 같은 '퐁'을 표적 수만큼(최대 넷) + 오르는 휘파람.
    fireTowerShot: (detail, listenerX) => {
      if (!canPlay('fireTowerShot', 250)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      const n = Math.max(1, Math.min(4, Math.round(Number(detail?.count ?? detail?.targets?.length) || 3)));
      for (let i = 0; i < n; i++) {
        tone({ freq: 240, to: 110, type: 'sine', dur: 0.1, vol: 0.07, delay: i * 0.06, pan, pri: 1 });
        tone({ freq: 700, to: 1500, type: 'sine', dur: 0.22, vol: 0.012, delay: i * 0.06 + 0.03, pan: clampPan(pan + (i - (n - 1) / 2) * 0.3), pri: 0 });
      }
    },
    // 불꽃 탄이 터짐: 작은 불꽃 '펑'(자주 나므로 작게, 90ms에 한 번).
    fireTowerShell: (detail, listenerX) => {
      if (!canPlay('fireTowerShell', 90)) return;
      const pan = sidePan(detail, listenerX) * 0.6;
      thump(170, 60, 0.1, 0.16, 0, 0);
      hiss({ dur: 0.22, vol: 0.06, type: 'lowpass', freq: 2600, to: 300, attack: 0.003, pan, pri: 0 });
      hiss({ dur: 0.05, vol: 0.02, type: 'highpass', freq: 4000, delay: 0.02, pan, pri: 0 });
    },

    // ── v0.22 빛 머금기(설계 §2): 맡기면 무기가 빛을 머금는다 ──
    // 머금기 시작 { dur, n, gold }: 맡기기 폭발 바로 위로(0.1초) 반짝임이 아래에서 위로 올라 무기에 실린다 — 5음 음계 종이 왼쪽에서 오른쪽으로 오르고,
    // 바람이 위로 쓸리고, 따뜻한 5도가 잠깐 남는다. 머금는 시간이 길수록 더 높이 오르고(4~8음), 금빛이면 한 옥타브 위 반짝임이 겹친다.
    // 이미 머금은 중에 다시 맡기면(남은 시간에 더함) 높은 세 음만 짧게 얹는다(맡길 때마다 같은 큰 소리가 되풀이되지 않게).
    infuse: detail => {
      if (!canPlay('infuse', 250)) return;
      const now = ctx.currentTime;
      const dur = Math.max(0.5, Math.min(15, Number(detail?.dur) || 3));
      const gold = !!detail?.gold;
      const topUp = now < infuseUntil;
      infuseUntil = now + dur;
      const d = 0.1;
      const count = topUp ? 3 : Math.max(4, Math.min(8, Math.round(3 + dur / 2)));
      const from = topUp ? 8 : 4;
      for (let i = 0; i < count; i++) {
        tone({ freq: noteHz(penta(from + i)), type: 'triangle', dur: 0.32, vol: 0.034, attack: 0.004, delay: d + i * 0.045, pan: -0.45 + (0.9 * i) / Math.max(1, count - 1), pri: 2 });
      }
      if (topUp) return;
      hiss({ dur: 0.5, vol: 0.03, type: 'bandpass', freq: 900, to: 6000, q: 0.9, attack: 0.35, delay: d, pri: 2 });
      [0, 7].forEach(semi => tone({ freq: noteHz(semi), type: 'sine', dur: 0.9, vol: 0.024, attack: 0.15, delay: d + 0.22, vib: { rate: 5, depth: 3 }, pri: 2 }));
      if (gold) [24, 28, 31].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.45, vol: 0.018, delay: d + 0.3 + i * 0.06, pan: (i - 1) * 0.5, pri: 2 }));
    },
    // 머금기가 끝남: 빛이 빠지는 '후-' 숨(위에서 아래로 쓸리는 바람)과 작게 내려가는 세 음(G5·E5·C5). 꾸짖지 않게.
    infuseEnd: () => {
      if (!canPlay('infuseEnd', 400)) return;
      infuseUntil = -1e9;
      hiss({ dur: 0.6, vol: 0.03, type: 'bandpass', freq: 2600, to: 400, q: 0.8, attack: 0.08, pri: 1 });
      [7, 4, 0].forEach((semi, i) => tone({ freq: noteHz(semi), type: 'sine', dur: 0.35, vol: 0.022, delay: 0.05 + i * 0.12, pri: 1 }));
    },
    // 머금은 동안의 발사(cues.js가 state.infusion을 보고 고른다): 같은 '픽'을 4도 위 삼각파로(배음이 조금 더 있어 밝게 들린다).
    // 음성 하나·같은 간격(사격음과 같은 쿨다운)이라 무겁지 않다.
    shootLit: () => {
      if (!canPlay('shoot', 110)) return;
      tone({ freq: vary(2000, 0.08), to: 1200, type: 'triangle', dur: 0.035, vol: 0.016, pri: 0 });
    },

    // ── v0.22 어둠 껍데기(설계 §3.2): 등대 곁에서 맡겨야 깨진다 ──
    // 껍데기를 닫음 { bossKind, index, x, y }: 무거운 쇠 뚜껑이 닫히는 낮은 '쿠웅-철컥'(어긋난 낮은 부분음이 맥놀이) + 낮은 단2도 금관 경고 두 번(A2→G#2).
    shellClose: (detail, listenerX) => {
      if (!canPlay('shellClose', 600)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      duck(0.35, 1.4);
      thump(90, 38, 0.3, 0.5, 0, 3);
      [[1, 0.06, 1.2], [1.47, 0.04, 0.9], [2.09, 0.03, 0.7], [2.76, 0.02, 0.5]].forEach(([r, vol, dur]) => {
        tone({ freq: 98 * r, type: 'triangle', dur, vol, attack: 0.004, pan, pri: 3 });
        tone({ freq: 98 * r + 2.1, type: 'sine', dur: dur * 0.9, vol: vol * 0.6, attack: 0.004, pan, pri: 3 });
      });
      hiss({ dur: 0.08, vol: 0.08, type: 'bandpass', freq: 1400, q: 1.5, delay: 0.05, pan, pri: 3 });
      hiss({ dur: 0.5, vol: 0.035, type: 'bandpass', freq: 2500, to: 600, q: 1.2, attack: 0.3, pan, pri: 2 });
      [[0.35, -27], [0.75, -28]].forEach(([d, semi]) => tone({ freq: noteHz(semi), type: 'sawtooth', dur: 0.36, vol: 0.05, attack: 0.04, delay: d, filter: { freq: 700, q: 1.2 }, pan, pri: 3 }));
    },
    // 껍데기를 닫은 보스가 등대 폭발 반경 안으로 들어옴 { bossId, bossKind }(코어가 1초에 한 번까지): "지금 맡겨!" 신호 —
    // 짧고 또렷하게 오르는 두 음(G5 → C6, 0.26초). 맡기기 폭발과 같은 C장조라 곧 이어질 폭발과 어울리고, 경보(낮은 금관·단2도)와 달리 밝은 종소리라 무섭지 않다.
    // 판의 다른 소리 위에서도 들리도록 가장 높은 우선순위로 내고, 음악은 아주 잠깐(0.3초) 살짝만 낮춘다.
    bossInRange: () => {
      if (!canPlay('bossInRange', 900)) return;
      duck(0.2, 0.3);
      bell(7, 0.08, 0, 0.14, 3);
      bell(12, 0.09, 0.08, 0.18, 3);
    },
    // 무기가 껍데기에 튕김 { x, y }(코어가 0.15초에 한 번까지): 아주 짧고 작은 쇳소리 '팅'. 120ms 간격, 음높이를 조금씩 바꿔 귀가 지치지 않게.
    shellPing: (detail, listenerX) => {
      if (!canPlay('shellPing', 120)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      const f = vary(3100, 0.06);
      tone({ freq: f, type: 'sine', dur: 0.04, vol: 0.012, attack: 0.001, pan, pri: 0 });
      tone({ freq: f * 1.53, type: 'sine', dur: 0.025, vol: 0.006, attack: 0.001, pan, pri: 0 });
    },
    // 껍데기에 금이 감 { bossId }(닫은 지 30초, 막힘 방지): 마른 '쩌적'이 몇 번 이어지고 낮게 삐걱이며, 유리가 버티는 가는 울음.
    shellCrack: (detail, listenerX) => {
      if (!canPlay('shellCrack', 800)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      [0, 0.07, 0.11, 0.2, 0.26, 0.38].forEach((d, i) => hiss({ dur: 0.03 + (i % 2) * 0.02, vol: 0.06 - i * 0.006, type: 'bandpass', freq: vary(2600 + i * 300, 0.15), q: 2.2, delay: d, pan, pri: 2 }));
      creak(0.05, 55, 38, 0.5, 0.03, pan, 2);
      tone({ freq: 4200, to: 3600, type: 'sine', dur: 0.25, vol: 0.01, delay: 0.1, pan, pri: 1 });
    },
    // 껍데기가 깨짐 { bossKind, index, x, y }(이번 판의 절정): 깨짐 징글(붐·유리 흩어짐·등대 종·종 폭포·C장조 합창)을 크게 울리고 음악을 깊게 낮춘다.
    // 맡기기 폭발(C장조)과 같은 순간이라 같은 조로 얹힌다. 작은 포획자는 조금 작고 밝게(0.7·1.12배), 막 보스의 마지막(셋째) 껍데기는 금빛 종이 5도 위로 더해진다.
    shellBreak: (detail, listenerX) => {
      if (!canPlay('shellBreak', 800)) return;
      const pan = sidePan(detail, listenerX) * 0.4;
      const small = Boolean(detail?.bossKind) && !ACT_BOSS_KINDS.has(detail.bossKind);
      shellBreakAt = ctx.currentTime;
      stopHorn();
      duck(0.8, 2.8);
      if (!playSting('shell', { sfx: true, gain: small ? 0.7 : 0.95, rate: small ? 1.12 : 1, delay: 0.02, pan })) shellSynth(0.02, small);
      if (!small && Number(detail?.index) >= 3) {
        lastGoldAt = ctx.currentTime;
        if (!playSting('gold', { sfx: true, gain: 0.5, rate: 1.5, delay: 0.5 })) goldBellSynth(0.5, 1.5, 0.5);
      }
    },
    // 우리가 열림 { named, n, x, y }(껍데기가 깨질 때 사람들이 쏟아진다): 나무 빗장 '덜컥'과 문 삐걱 + 풀려나는 짧은 가락(오르는 네 음).
    // 이름 있는 사람이면 가락이 길어지고(일곱 음) 그 사람 소리가 붙는다(랑: 장구, 누리: 오르골, 모루: 망치). 껍데기 깨짐과 같은 순간이면 유리가 흩어진 뒤(0.55초)에 연다.
    cageOpen: (detail, listenerX) => {
      if (!canPlay('cageOpen', 300)) return;
      const pan = sidePan(detail, listenerX) * 0.5;
      const d = Math.max(0, shellBreakAt + 0.55 - ctx.currentTime);
      const named = detail?.named || null;
      knock(d, 180, 0.09, pan);
      knock(d + 0.06, 140, 0.08, pan);
      creak(d + 0.08, 70, 120, 0.35, 0.025, pan, 2);
      const notes = named ? [0, 4, 7, 9, 12, 16, 19] : [0, 4, 7, 12];
      notes.forEach((semi, i) => {
        const last = i === notes.length - 1;
        tone({ freq: noteHz(semi), type: 'triangle', dur: last ? 0.6 : 0.24, vol: 0.04, attack: 0.004, delay: d + 0.3 + i * 0.09, pan, pri: 2 });
        tone({ freq: noteHz(semi + 12), type: 'sine', dur: 0.12, vol: 0.012, attack: 0.002, delay: d + 0.3 + i * 0.09, pan, pri: 1 });
      });
      const end = d + 0.3 + notes.length * 0.09;
      if (named === 'rang') [0, 0.12, 0.24].forEach((t, i) => festDrum(i === 1 ? 'low' : 'high', end + t, pan));
      else if (named === 'nuri') [12, 16, 19].forEach((semi, i) => musicBox(semi, 0.04, end + i * 0.12, pan));
      else if (named === 'moru') anvil(end, 1.1);
      else if (named) bell(24, 0.04, end, 0.7, 2, pan);
    },
    // 붙잡혔던 사람을 맡김 { n, named }(맡기기 안에서): 기존 맡기기 소리 위에 작게 — 폭발이 지나간 뒤(0.35초) 따뜻한 '고마워' 두 음과 작은 반짝임.
    // 셋 이상이면 한 음 더, 이름 있는 사람이 있으면 높은 종 하나.
    captiveBanked: detail => {
      if (!canPlay('captiveBanked', 400)) return;
      const n = Math.max(1, Math.round(Number(detail?.n) || 1));
      (n >= 3 ? [16, 19, 24] : [16, 19]).forEach((semi, i) => bell(semi, 0.04, 0.35 + i * 0.08, 0.5, 2));
      hiss({ dur: 0.4, vol: 0.015, type: 'highpass', freq: 5000, delay: 0.38, pri: 1 });
      if (Array.isArray(detail?.named) ? detail.named.length : detail?.named) bell(28, 0.035, 0.62, 0.7, 2);
    },
    // 보스가 성남 { kind }(오래 살아 있어 빨라진다): 낮은 포효 + 빨라지는 북 굴림 + 단2도로 부딪는 낮은 금관이 부푼다.
    bossEnrage: () => {
      if (!canPlay('bossEnrage', 3000)) return;
      roar(0.9, 0.85);
      drumRoll(0.2, 0.9);
      [[-27, -8], [-26, 8], [-15, 0]].forEach(([semi, detune]) => tone({ freq: noteHz(semi), type: 'sawtooth', detune, dur: 1.3, vol: 0.04, attack: 0.5, hold: 0.3, delay: 0.25, filter: { freq: 600, to: 1600, q: 1.2 }, pri: 2 }));
    },
    // 마을 대장간 강화 { type: 'forge', weapon, star, legend }(UI가 playCue로 보낸다): 망치 '깡 깡 깡'(점점 높게) → 담금질 '치익' →
    // ★ 수만큼 위로 오르는 종과 반짝임("벼린 무기는 빛을 더 잘 머금는다"). 전설은 금빛 펼침.
    forge: detail => {
      if (!canPlay('forge', 500)) return;
      const star = Math.max(1, Math.min(5, Math.round(Number(detail?.star) || 1)));
      duck(0.4, 1.8);
      [0, 0.22, 0.44].forEach((d, i) => anvil(d, 1 + i * 0.06));
      hiss({ dur: 0.4, vol: 0.06, type: 'highpass', freq: 2500, to: 6000, attack: 0.02, delay: 0.62, pri: 3 });
      for (let i = 0; i < star; i++) bell(penta(5 + i * 2), 0.05, 0.75 + i * 0.08, 0.7, 3);
      hiss({ dur: 0.7, vol: 0.02, type: 'bandpass', freq: 3000, to: 8000, q: 1, attack: 0.3, delay: 0.75, pri: 2 });
      if (detail?.legend) goldReveal(0.8);
    },
  };

  // v0.35 항해의 소리(voyageCues.js): 같은 재료로 만든 소리를 이 표에 더한다
  Object.assign(SOUNDS, voyageSounds({ tone, hiss, duck, canPlay, vary, noteHz, thump, drum, bell, knock, creak, plip, bubbles, slosh, clack, thunderclap, roar, anvil, jingSynth, boatHorn, playSting, sidePan }));

  // 장면 곡 전환(music·setScene). 장면 전환(keepFocus 없음)은 카드 집중·장날 북·긴장도·막을 처음으로 되돌린다.
  function playMusic(name, fade = 1.0, opts = {}) {
    if (!opts.keepFocus) {
      setFocus(false);
      setFestival(false, 0.5);
      resetStage();
      act = 1;
      rest = freshRest();
    }
    wanted = name;
    applyNight(Math.max(1.5, fade)); // 갯마을: 곡마다 물소리 크기를 맞춘다
    if (!ctx) return; // 잠금 해제(unlock)가 디코딩 뒤 이어서 재생한다
    for (const key of namesFor(musicTarget())) decodeOne(key); // 아직 디코딩 전이면 이 곡부터
    refreshMusic(fade, opts.inDelay || 0);
    applyDeep(); // 정비곡(새벽·결과·제목)이 되면 깊은 밤 어둡게를 푼다
    if (!opts.keepFocus) applyActMix(Math.min(1, fade)); // 같은 층이 이어지면(처음부터 다시) 막 층을 걷는다
    // 마을을 떠나면 곡이 다 걷힌 뒤 마을 테마의 디코딩 버퍼(약 9MB)를 놓는다. 그사이 다시 마을로 오면 그대로 쓴다.
    if (wanted !== 'village' && buffers.village) {
      later(() => {
        if (wanted === 'village') return;
        delete buffers.village;
        delete inflight.village;
      }, (fade + 0.5) * 1000);
    }
  }

  // 이름 있는 소리 하나를 낸다(효과음 끄기·잠금·일시정지는 먼저 거른다). 음성을 하나도 얻지 못하면 쿨다운을 되돌린다.
  function playSound(name, detail, listenerX) {
    if (!ctx || !sfxOn || held) return;
    const sound = SOUNDS[name];
    if (!sound) return;
    played++;
    const before = granted;
    const now = clock();
    gate = null;
    hungry = now - (lastSounded.get(name) ?? -1e9) > 400;
    sound(detail, listenerX);
    hungry = false;
    if (granted > before) lastSounded.set(name, now);
    else if (gate) lastPlayed.set(gate.key, gate.prev); // 소리를 못 냈으면 쿨다운을 쓰지 않은 것으로
    gate = null;
  }

  return {
    // 첫 사용자 동작에서 호출: 컨텍스트 생성·재개, 음원 디코딩 후 원하던 곡 재생
    unlock() {
      const context = ensure();
      if (!context) return;
      held = false;
      tryResume();
      // 옛 iOS는 제스처 안에서 실제로 소리를 한 번 내야 풀린다(1샘플 무음).
      try {
        const silent = context.createBufferSource();
        silent.buffer = context.createBuffer(1, 1, context.sampleRate);
        silent.connect(context.destination);
        silent.start(0);
      } catch { /* 무시 */ }
      applyNight(0.8); // 잠금 해제 전에 정한 밤이 갯마을이면 물소리를 깐다
      // 원하는 곡의 음원부터 디코딩하고, 하나가 끝날 때마다 그 곡이 준비됐으면 바로 튼다(전부 기다리지 않는다).
      return decodeAll().then(() => {
        refreshMusic(0.6);
        warmShore();
      });
    },
    // 장면 곡 전환. main.js의 장면 전환(제목·시작·결과)은 카드 집중과 장날 북을 풀고, 판 안의 전환(cues)은 keepFocus로 유지한다.
    // v0.19: 과수원 밤의 구조곡('rescue')은 과수원 층으로 튼다(musicTarget). 장면 전환은 과수원 층의 긴장도·중간 보스 상태도 처음으로 되돌린다.
    // v0.21: 장면 전환은 막도 1막으로 되돌린다. 'village'(마을 테마)는 이때 디코딩해 틀고, 다른 곡이 되면 그 디코딩 버퍼를 놓는다.
    music: playMusic,
    // v0.21 장면 배경음(main.js·UI가 부른다): 'title' 제목 · 'village' 마을 테마 · 'run' 판(그 밤의 층) · 'result' 결과(AUDIO_SCENES).
    // 모르는 이름은 제목 곡. 장면 전환이라 music과 같이 카드 집중·장날 북·긴장도·막을 처음으로 되돌린다.
    setScene(name, { fade = 1.2 } = {}) { playMusic(AUDIO_SCENES[name] || AUDIO_SCENES.title, fade); },
    // v0.21 막(1 초저녁 · 2 한밤 · 3 새벽 직전). cues.js가 actChange 사건에서, main.js의 HUD(musicIntensity → setIntensity의 act)가 매 프레임 넘긴다.
    // 막 층을 fade초(기본 2.5초)에 걸쳐 올린다. 처음 2막이 되면 막 층을 디코딩해 지금 루프 위치에 맞춰 붙인다. 징글은 사건 소리(actChange)가 낸다.
    // 잠금 해제 전에도 기억한다. 같은 막이면 아무것도 하지 않는다.
    setAct(n, { fade = AUDIO_ACTS.fade } = {}) { setActValue(n, fade); },
    act: () => act,
    // v0.21 막 사이 쉼표(cues.js가 actBreak {act, dur}에서 부른다): dur초(기본 10초) 동안 긴장도를 고요 단계로 낮추고 act막 층을 미뤘다가,
    // 끝나면 새 막 층과 긴장도를 함께 AUDIO_ACTS.fade초에 걸쳐 올린다. 카드·상자 창이 열린 동안은 끝나지 않는다. 등대 종은 사건 소리가 낸다.
    actBreak(dur = AUDIO_ACTS.rest.dur, { act: next } = {}) { startRest(dur, next); },
    // v0.22 쉼표 끝(cues.js가 actBreakEnd에서 부른다): 판 시계로 끝난 순간 바로 올린다. 사건을 놓치면 엔진 시계가 대신 끝낸다.
    actBreakEnd() { endRest(); },
    // ── v0.19·v0.20 밤 적응형 배경음(과수원·갯마을) ──
    // main.js가 밤 동안 매 프레임 HUD로 부른다: audio.setIntensity(mood.level, mood) — mood = cues.js의 musicIntensity(hud).
    // 0 고요 · 1 싸움 · 2 물결 · 3 우두머리·등대 위험 · 4 중간 보스. 오를 때는 바로(1.2초 교차), 내릴 때는 4초 기다렸다 2.2초에 걸쳐.
    // midboss가 true인 동안은 중간 보스 곡, boss가 true면 보스곡(밤에서만; 다른 장면 곡에는 영향이 없다).
    // deep(true·false)은 깊은 밤 어둡게를 켜고 끈다(undefined면 그대로). 같은 값이면 거의 일을 하지 않는다.
    // v0.21 act(1~3)는 HUD의 막(없으면 undefined → 그대로)이다. 막 사건(actChange)을 놓쳐도 HUD가 막 층을 맞춘다(징글 없이).
    // v0.34 배의 빠르기(0 멈춤 ~ 1 가장 빠름): 뱃전에 갈라지는 물소리. 배에 타지 않은 밤이나 걷는 동안은 0을 넘긴다
    sail: setBow,
    // v0.33 물때: 물이 찬 동안 바닷소리가 커진다
    tide(phase) {
      tideAt = phase;
      applyNight(phase === 'wave' ? 1.2 : 2.5);
    },
    setIntensity(level, { midboss = false, boss = false, deep: deepNow, act: actNow } = {}) {
      setDeep(deepNow);
      if (actNow !== undefined && actNow !== null) setActValue(actNow);
      stage.hud = stageLevelOf(level);
      stage.midbossHud = !!midboss;
      stage.boss = !!boss;
      stage.hudAt = ctx ? ctx.currentTime : 0;
      const quick = stage.quick;
      stage.quick = false;
      updateStage(quick);
    },
    // 사건 신호(cues.js): seconds초 동안 긴장도를 적어도 level로 둔다. 더 높은 신호가 이미 있으면 무시하고, 같으면 늘인다.
    // replace면 지금 신호를 이것으로 바꾼다(우두머리를 쓰러뜨려 3 → 짧은 2로 내릴 때). level 0이면 신호를 지운다.
    pulseIntensity(level, seconds, { replace = false } = {}) {
      const now = ctx ? ctx.currentTime : 0;
      const value = stageLevelOf(level);
      if (!value || !(seconds > 0)) {
        stage.pulse = 0;
        stage.pulseUntil = 0;
      } else if (replace || value > stage.pulse || now >= stage.pulseUntil) {
        stage.pulse = value;
        stage.pulseUntil = now + seconds;
      } else if (value === stage.pulse) {
        stage.pulseUntil = Math.max(stage.pulseUntil, now + seconds);
      }
      updateStage();
    },
    // 중간 보스 등장(true)·격파(false) 사건. 격파 뒤에는 HUD가 잠깐 남아 있어도 다시 중간 보스 곡으로 돌아가지 않는다(다음 판까지).
    midbossMusic(on) {
      if (on) {
        stage.midbossEvent = true;
        stage.midbossDone = false;
      } else {
        stage.midbossEvent = false;
        stage.midbossDone = true;
        stage.quick = true; // 층은 격파 소리 뒤(1초)에 돌아오므로, 그사이 첫 HUD 값으로 바로 맞춘다
      }
      updateStage();
    },
    // 밤 바꾸기(v0.13, v0.20). main.js가 판 시작에 state.night.id(+ 깊은 밤이면 { deep: true })를, 제목 화면에 고른 마을을 넘긴다.
    // 밤마다 제 층 세트를 쓴다(과수원 stage, 갯마을 shoreStage). 갯마을은 물소리를 깐다.
    // 이 밤의 층을 디코딩하고(다른 밤의 층 디코딩 버퍼는 놓는다) 그 약속을 돌려준다. deep을 생략하면 보통 밤(어둡게 끔).
    // 잠금 해제 전에 불러도 기억했다가 첫 터치에서 적용한다. 같은 값을 다시 넘기면 아무것도 바꾸지 않는다.
    setNight(id, { fade = 1.5, deep: deepNight = false } = {}) {
      night = id || null;
      tideAt = null;
      if (night !== 'shore') stopBow();
      setDeep(deepNight);
      applyNight(Math.max(0.05, fade));
      const ready = ensureStageSet();
      refreshMusic(1.2); // 구조곡이 흐르는 중이면 밤의 층 ↔ 옛 구조곡이 바뀔 수 있다
      return ready;
    },
    night: () => night,
    play: playSound,
    // v0.20 결과 화면 랭크 도장(UI가 도장이 종이에 닿는 순간 부른다): grade 'S'~'D'. delay초 뒤에 '쾅'(애니메이션 착지에 맞출 때).
    // 등급별 징글(AUDIO_RANK)이 효과음 버스로 울리고 음악(정비곡)을 잠깐 낮춘다. 음원이 없으면 합성 도장으로 대신한다.
    rankStamp(grade, { delay = 0 } = {}) { playSound('rankStamp', { grade, delay }); },
    // v0.20 도전 과제 달성(UI가 달성 알림을 띄울 때 부른다): count는 이번에 새로 깬 수(2 이상이면 종이 더 붙는다).
    achievement(count = 1) { playSound('achievement', { count }); },
    // 반딧불 장날 북 겹침 켜기·끄기(cues.js가 eventStart/eventEnd에서 부른다). 음악 쪽이라 효과음을 꺼도 동작한다.
    festival(on) { setFestival(!!on); },
    // 카드 집중. 끌 때는 다음 틱으로 미뤄서, 같은 묶음에 cardChosen 뒤 cardsOffered가 이어지면 깜빡이지 않는다.
    cardsFocus(on) {
      if (on) { setFocus(true); return; }
      if (!focus || focusTimer !== null) return;
      focusTimer = later(() => { focusTimer = null; setFocus(false); }, 0);
    },
    setFocus(on) { setFocus(!!on); },
    sounds: () => Object.keys(SOUNDS),
    setMusic(on) {
      musicOn = !!on;
      applyVolumes();
      if (musicOn) refreshMusic(0.6);
    },
    setSfx(on) {
      sfxOn = !!on;
      applyVolumes();
    },
    setVolumes({ music, sfx }) {
      if (music !== undefined) musicVolume = music;
      if (sfx !== undefined) sfxVolume = sfx;
      applyVolumes();
    },
    suspend() {
      held = true;
      try { ctx?.suspend?.()?.catch?.(() => {}); } catch { /* 무시 */ }
      for (const element of Object.values(elements)) element.pause();
    },
    resume() {
      held = false;
      tryResume();
      if (fallback && playing?.element && musicOn) playing.element.play().catch(() => {});
    },
    status() {
      const now = ctx ? ctx.currentTime : 0;
      return {
        state: ctx?.state || 'locked',
        track: playing?.name || null,
        wanted,
        decoded: Object.keys(buffers),
        failed: Object.keys(failed),
        fallback,
        focus,
        held,
        musicOn,
        sfxOn,
        musicVolume,
        sfxVolume,
        voices: ctx ? voiceCount() : 0,
        peakVoices,
        dropped,
        stolen,
        played,
        lastSting,
        duck: now < duckUntil ? { depth: duckDepth, left: Math.round((duckUntil - now) * 100) / 100 } : null,
        festival: festival ? { at: festival.at, offset: festival.offset } : null,
        // v0.19·v0.20 밤 층: set은 지금 울리는 층 세트(orchard·shore), level은 지금 적용한 긴장도, mix는 층별 지금 음량(전환 중이면 계산값), cut은 저역통과(Hz)
        stage: {
          set: playing?.set?.id || null,
          deep,
          deepOn,
          level: stage.level,
          hud: stage.hud,
          pulse: ctx && ctx.currentTime < stage.pulseUntil ? stage.pulse : 0,
          midboss: stageMidboss(),
          boss: stage.boss,
          target: musicTarget(),
          mix: playing?.stems && ctx ? Object.fromEntries(playing.set.spec.stems.map(stem => [stem, Math.round(laneValue(playing.stems[stem].gain, now) * 1000) / 1000])) : null,
          cut: playing?.stems && ctx ? Object.fromEntries(cutStems(playing.set.spec).map(stem => [stem, Math.round(laneValue(playing.stems[stem].cut, now))])) : null,
          // v0.21 막: act는 지금 막, acts는 붙어 있는 막 층의 지금 음량(전환 중이면 계산값). 아직 붙은 층이 없으면 빈 객체.
          // rest는 막 사이 쉼표가 남은 초(창이 열린 동안에는 0이 되어도 끝나지 않고, 닫히면 열려 있던 만큼 늘어난다), 쉼표가 아니면 0.
          act,
          rest: ctx && resting() ? Math.round(Math.max(0, rest.until - now) * 100) / 100 : 0,
          acts: playing?.acts && ctx ? Object.fromEntries(Object.entries(playing.acts).map(([layer, node]) => [layer, Math.round(laneValue(node.gain, now) * 1000) / 1000])) : null,
        },
        preview: { ticks: preview.ticks, top: preview.top, gold: preview.gold },
        // 마을과 물소리의 지금 크기
        night: { id: night, water: water ? Math.round(laneValue(water.lane, now) * 1000) / 1000 : 0 },
        error: lastError,
      };
    },
  };
}
