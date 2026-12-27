// 이야기의 글과 순서: 스테이지마다 한 편, 단계마다 한 토막(설계 docs/design/afterlight-v031-impact.md §9)
// v0.31(오너 테스트 #10 "아직도 문장이 어색하고 스토리를 좀더 만져봣으면", "스테이지마다 스토리를 만드는건가?"):
// 피오 혼자 지난 일을 설명하던 다섯 장을 버렸다. 설명하는 글은 끝말을 바꿔도 네 번 다 어색하다는 말을 들었다.
// 이제 네 사람이 그 자리에서 주고받는 말만 적는다. 알아야 할 것(불빛 · 등대로 데려오기 · 습격)은 말 속에 하나씩만 섞는다.
//   누리: 등대지기. 겁이 많고 자꾸 잡혀간다 · 피오: 겁 없고 급하다 · 다올: 느긋하고 잘 놀린다 · 도담: 어른스럽고 밥이 먼저다
// 토막 이름: intro = 처음 켰을 때 · s2~s5 = 그 단계로 처음 출동할 때 · c1~c5 = 그 단계를 처음 깼을 때
// 한 줄 = [말하는 사람, 말, 장이 열린 뒤 몇 초에 뜨나(없으면 앞 줄을 읽을 만큼 뒤)]
export const UI_STORY_KEY = 'afterlight-story-v5'; // 이야기를 새로 쓰면 숫자를 올린다: 예전에 본 사람에게도 처음부터 다시 보인다
export const UI_STORY_WHO = Object.freeze({ pio: '피오', daol: '다올', dodam: '도담', nuri: '누리' });

const usPage = (scene, ...lines) => Object.freeze({ scene, lines: Object.freeze(lines.map(line => Object.freeze(line))) });
export const UI_STORY_CHAPTERS = Object.freeze({
  intro: Object.freeze([
    usPage('ember',
      ['nuri', '피오, 아직 안 자?'],
      ['pio', '벌레 소리 때문에 잠이 안 와.'],
      ['nuri', '등대 켜 놨으니까 괜찮아. 벌레는 불빛 안으로 못 들어와.']),
    usPage('crash',
      ['pio', '어? 저기 뭐 날아온다.', 0.3],
      ['nuri', '장수풍뎅이다! 등대 쪽으로 온다!', 1.5],
      ['pio', '등대가 깨졌어! 불이 다 쏟아진다!', 3.3]),
    usPage('swallow',
      ['nuri', '쟤네가 불을 주워 먹고 있어!', 0.4],
      ['pio', '커진다… 누리야, 뛰어!', 2.4]),
    usPage('lost',
      ['nuri', '으악! 놔! 이거 놔!'],
      ['pio', '누리야!'],
      ['daol', '피오! 사람들도 벌레 때문에 못 나오고 숨어 있어.'],
      ['dodam', '등대로 데려오면 돼. 거긴 아직 불이 남아서 안전해.']),
    usPage('hope',
      ['pio', '그럼 사람들부터 데려오자! 불도 뺏어 오고, 누리도 찾아야지!'],
      ['daol', '좋아. 흩어져서 찾자.'],
      ['dodam', '해 뜨기 전에 끝내자.']),
  ]),
  c1: Object.freeze([
    usPage('home',
      ['nuri', '살았다… 등대 불도 다시 켰어!'],
      ['pio', '장수풍뎅이는 불 뱉고 도망갔어.'],
      ['dodam', '그럼 또 오겠네.'],
      ['nuri', '…그런 말 좀 하지 마.']),
  ]),
  s2: Object.freeze([
    usPage('taken',
      ['nuri', '진짜로 또 왔잖아! 왜 맨날 나만 잡아가!'],
      ['pio', '누리야, 조금만 기다려!']),
    usPage('swarm',
      ['dodam', '벌레 떼가 등대 쪽으로도 오고 있어.'],
      ['daol', '등대 꺼지면 끝이야. 종 치면 바로 돌아와.'],
      ['pio', '알았어. 근데 바람이 왜 이렇게 세?']),
  ]),
  c2: Object.freeze([
    usPage('home',
      ['nuri', '벌레가 그렇게 많이 올 줄은 몰랐네. 다들 고생했어.'],
      ['daol', '넌 안 잡혀가는 연습부터 해.'],
      ['nuri', '그게 연습한다고 돼?']),
  ]),
  s3: Object.freeze([
    usPage('stars',
      ['daol', '하늘 봐. 별똥별이야!'],
      ['pio', '우와! …어? 이쪽으로 떨어지는데?'],
      ['dodam', '떨어진 별은 먼저 주워. 벌레가 먹으면 또 커져.'],
      ['nuri', '구경 그만하고 나 좀 구해 줘!']),
  ]),
  c3: Object.freeze([
    usPage('home',
      ['pio', '나 아까 별똥별 보고 소원 빌었어.'],
      ['nuri', '뭐라고 빌었는데?'],
      ['pio', '너 좀 그만 잡혀가라고.'],
      ['nuri', '야!']),
  ]),
  s4: Object.freeze([
    usPage('dim',
      ['dodam', '큰일 났다. 등대 기름이 거의 다 떨어졌어.'],
      ['pio', '그럼 불 꺼지는 거야?'],
      ['dodam', '사람들이 등불을 하나씩 들고 있잖아. 데려올 때마다 불이 다시 커질 거야.'],
      ['daol', '깜깜해지니까 박쥐도 나왔어. 서두르자.']),
  ]),
  c4: Object.freeze([
    usPage('home',
      ['nuri', '기름 잔뜩 사 왔어! 이제 안 꺼져.'],
      ['dodam', '잘했다. 무거웠을 텐데.'],
      ['nuri', '팔 떨어지는 줄 알았어.']),
  ]),
  s5: Object.freeze([
    usPage('moon',
      ['daol', '달이 빨개. 벌레들이 잔뜩 화났나 봐.'],
      ['pio', '오늘 이기면 이제 안 오겠지?'],
      ['dodam', '그래. 빨리 끝내고 아침 먹자.'],
      ['nuri', '내 밥도 남겨 놔!']),
  ]),
  c5: Object.freeze([
    usPage('away',
      ['nuri', '장수풍뎅이가 산 너머로 날아갔어! 이제 안 올 거야!'],
      ['pio', '드디어 끝났다…'],
      ['daol', '근데 강 건너 나루 말이야. 저기 등대, 원래 꺼져 있었어?'],
      ['pio', '…아니?']),
  ]),
});
export const UI_STORY_IDS = Object.freeze(Object.keys(UI_STORY_CHAPTERS));

// 이야기 목록(시작 화면 "이야기"): 스테이지마다 묶고, 단계마다 한 줄. before = 출동 앞, after = 깬 뒤
export const UI_STORY_STAGES = Object.freeze([
  Object.freeze({ night: 'orchard', steps: Object.freeze([1, 2, 3, 4, 5].map(n => Object.freeze({ n, before: n === 1 ? 'intro' : `s${n}`, after: `c${n}` }))) }),
]);
export const UI_STORY_LABEL = Object.freeze({
  title: '이야기', next: '다음', start: '출동', close: '닫기', skip: '건너뛰기', aria: '이야기 {i}/{n}',
  step: '{n}단계 {name}', locked: '{n}단계에 출동하면 열립니다',
});

// ── 본 토막: 프로필과 따로 둔다(프로필 정규화가 모르는 칸을 지운다, meetCards와 같은 까닭) ──
export function uiStoryRead(store) {
  try {
    const raw = JSON.parse((store && store.getItem(UI_STORY_KEY)) || 'null');
    const seen = (raw && raw.seen) || {};
    return Object.fromEntries(UI_STORY_IDS.filter(id => seen[id]).map(id => [id, true]));
  } catch {
    return {};
  }
}
export function uiStoryWrite(store, seen) {
  try {
    store.setItem(UI_STORY_KEY, JSON.stringify({ v: 1, seen }));
    return true;
  } catch {
    return false;
  }
}
export const uiStoryAll = () => Object.fromEntries(UI_STORY_IDS.map(id => [id, true]));

// 지금 보여 줄 토막들. when = 'title'(처음 켰을 때) | 'start'(night 마을 step단계로 출동) | 'clear'(깼다)
// 출동 앞에서는 앞 단계의 뒷이야기도 아직이면 먼저 보인다(예전 버전에서 깬 사람에게 이야기가 건너뛰지 않게)
export function uiStoryQueue(when, step, seen, night = 'orchard') {
  const stage = UI_STORY_STAGES.find(item => item.night === night);
  const row = n => (stage && stage.steps.find(item => item.n === n)) || {};
  const want = when === 'title' ? ['intro'] : when === 'clear' ? [row(step).after] : [row(step - 1).after, row(step).before];
  return want.filter(id => UI_STORY_CHAPTERS[id] && !seen[id]);
}
