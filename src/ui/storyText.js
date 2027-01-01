// 이야기의 글과 순서: 스테이지마다 한 편, 단계마다 한 토막(설계 docs/design/afterlight-v031-impact.md §9, 다시 쓴 까닭 afterlight-v040-clear-eyes.md §4)
// v0.31(오너 테스트 #10 "아직도 문장이 어색하고 스토리를 좀더 만져봣으면"): 피오 혼자 지난 일을 설명하던 다섯 장을 버리고 네 사람이 주고받는 말로 바꿨다.
// v0.40(오너 테스트 #16 "왜 내가 보스들과 싸우고있는지 왜 배를타고 거북이가 등대를 갖고가는지등등 설명이 되어야지"): 말만으로는 까닭이 전해지지 않았다.
// 장마다 그림 아래에 까닭 한 줄(note)을 두고, 네 사람의 말은 그 일을 겪는 말로만 쓴다. note는 "~습니다", 말은 반말이다.
//   과수원: 벌레는 불빛 안으로 못 들어온다 → 장수풍뎅이가 등대를 깨고 셋이 불을 하나씩 삼켰다 → 셋에게서 불을 되찾아야 등대가 켜진다
//   갯마을: 이무기가 불을 여의주로 알고 삼켰다 → 사람들이 바다로 떠내려갔다(배를 타는 까닭) → 등대가 서 있던 돌거북이 불을 찾으러 나섰다(거북이 등대를 업고 가는 까닭)
//   누리: 등대지기. 겁이 많고 자꾸 잡혀간다 · 피오: 겁 없고 급하다 · 다올: 느긋하고 잘 놀린다 · 도담: 어른스럽고 밥이 먼저다
// 토막 이름: intro = 처음 켰을 때 · s2~s5 = 과수원 그 단계로 처음 출동할 때 · c1~c5 = 처음 깼을 때 · h1~h5와 k1~k5 = 갯마을의 같은 자리
// h0 = 과수원 1단계를 깬 바로 뒤(갯마을 등대가 꺼진다)
// 한 줄 = [말하는 사람, 말, 장이 열린 뒤 몇 초에 뜨나(없으면 앞 줄을 읽을 만큼 뒤)]. 때를 적은 줄은 그림(storyArt.js · storyShoreArt.js)의 움직임과 맞춘 것이다
import { ROAD } from '../core/config.js';

export const UI_STORY_KEY = 'afterlight-story-v6'; // 이야기를 새로 쓰면 숫자를 올린다: 예전에 본 사람에게도 처음부터 다시 보인다
export const UI_STORY_WHO = Object.freeze({ pio: '피오', daol: '다올', dodam: '도담', nuri: '누리' });

const usPage = (scene, note, ...lines) => Object.freeze({ scene, note, lines: Object.freeze(lines.map(line => Object.freeze(line))) });
export const UI_STORY_CHAPTERS = Object.freeze({
  intro: Object.freeze([
    usPage('ember', '밤이면 벌레 떼가 마을로 내려오지만, 등대 불빛 안으로는 들어오지 못합니다.',
      ['nuri', '피오, 아직 안 자?'],
      ['pio', '벌레 소리 때문에 잠이 안 와.'],
      ['nuri', '등대 켜 놨으니까 괜찮아.']),
    usPage('crash', '그날 밤, 장수풍뎅이가 등대를 들이받았습니다.',
      ['pio', '어? 저기 뭐 날아온다.', 1],
      ['nuri', '장수풍뎅이다! 이쪽으로 온다!', 2.1],
      ['pio', '등대가 깨졌어! 불이 다 쏟아진다!', 3.8]),
    usPage('swallow', '쏟아진 불을 왕밤송이, 왕거미, 장수풍뎅이가 하나씩 삼켰습니다.',
      ['pio', '불을 먹더니 엄청 커졌어!', 2.4],
      ['nuri', '저 불이 없으면 등대를 다시 못 켜!']),
    usPage('lost', '등대지기 누리는 잡혀가고, 마을 사람들은 벌레를 피해 숨었습니다.',
      ['nuri', '으악! 놔! 이거 놔!'],
      ['pio', '누리야!'],
      ['daol', '사람들도 벌레 때문에 못 나오고 있어.']),
    usPage('hope', '셋에게서 불을 되찾아야 등대가 켜집니다. 그때까지 남은 불을 지켜야 합니다.',
      ['dodam', '숨은 사람들을 등대로 데려오자. 등불이 모이면 벌레도 못 버틸 거야.'],
      ['daol', '좋아. 흩어져서 찾자.'],
      ['pio', '불도 되찾고 누리도 데려올게!']),
  ]),
  c1: Object.freeze([
    usPage('home', '불 셋이 모두 돌아와 등대가 다시 켜졌습니다.',
      ['nuri', '살았다… 다들 고마워!'],
      ['pio', '장수풍뎅이는 불 뱉고 도망갔어.'],
      ['dodam', '그럼 또 오겠네.'],
      ['nuri', '그런 말 좀 하지 마.']),
  ]),
  s2: Object.freeze([
    usPage('taken', '장수풍뎅이가 등대 불을 또 빼앗았습니다. 누리도 또 잡혀갔습니다.',
      ['nuri', '진짜로 또 왔잖아! 왜 맨날 나만 잡아가!'],
      ['pio', '누리야, 조금만 기다려!']),
    usPage('swarm', '오늘은 회오리바람이 붑니다. 벌레 떼도 등대로 곧장 몰려옵니다.',
      ['dodam', '저게 다 등대로 오는 거야?'],
      ['daol', '등대 꺼지면 끝이야. 종 치면 바로 돌아와.', 3.4],
      ['pio', '알았어. 회오리 조심해!']),
  ]),
  c2: Object.freeze([
    usPage('home', '바람이 그치고 등대가 다시 켜졌습니다.',
      ['nuri', '벌레가 그렇게 많이 올 줄은 몰랐네. 다들 고생했어.'],
      ['daol', '넌 안 잡혀가는 연습부터 해.'],
      ['nuri', '그게 연습한다고 돼?']),
  ]),
  s3: Object.freeze([
    usPage('stars', '별똥별이 쏟아지는 밤, 벌레들이 등대 불을 또 훔쳐 갔습니다.',
      ['daol', '하늘 봐. 별똥별이야!'],
      ['pio', '우와! …어? 이쪽으로 떨어지는데?'],
      ['dodam', '떨어진 별은 먼저 주워. 벌레가 먹으면 또 커져.'],
      ['nuri', '구경 그만하고 나 좀 구해 줘!']),
  ]),
  c3: Object.freeze([
    usPage('home', '되찾은 불로 등대가 다시 켜졌습니다.',
      ['pio', '나 아까 별똥별 보고 소원 빌었어.'],
      ['nuri', '뭐라고 빌었는데?'],
      ['pio', '너 좀 그만 잡혀가라고.'],
      ['nuri', '야!']),
  ]),
  s4: Object.freeze([
    usPage('dim', '등대 기름이 떨어져 불이 약해졌습니다. 어두워지자 박쥐까지 나왔습니다.',
      ['dodam', '큰일 났다. 이러다 꺼지겠어.'],
      ['pio', '그럼 어떡해?'],
      ['dodam', '사람들이 등불을 하나씩 들고 있잖아. 데려올 때마다 불이 다시 커질 거야.', 4.8]),
  ]),
  c4: Object.freeze([
    usPage('home', '기름을 가득 채운 등대가 다시 환해졌습니다.',
      ['nuri', '기름 잔뜩 사 왔어! 이제 안 꺼져.'],
      ['dodam', '잘했다. 무거웠을 텐데.'],
      ['nuri', '팔 떨어지는 줄 알았어.']),
  ]),
  s5: Object.freeze([
    usPage('moon', '붉은 달이 뜨자 벌레들이 사나워졌습니다. 오늘이 가장 위험한 밤입니다.',
      ['daol', '달이 빨개. 벌레들이 잔뜩 화났나 봐.'],
      ['pio', '오늘 이기면 이제 안 오겠지?'],
      ['dodam', '그래. 빨리 끝내고 아침 먹자.'],
      ['nuri', '내 밥도 남겨 놔!']),
  ]),
  c5: Object.freeze([
    usPage('away', '장수풍뎅이가 산 너머로 달아났습니다. 과수원 마을은 이제 안전합니다.',
      ['nuri', '이제 진짜 안 오겠지?'],
      ['pio', '드디어 끝났다…'],
      ['daol', '아직 이무기 남았는데?'],
      ['pio', '…아, 맞다.']),
  ]),
  // ── 갯마을 ──
  h0: Object.freeze([
    usPage('far', '그런데 바다 건너 갯마을의 등대가 꺼졌습니다.',
      ['nuri', '이제 좀 자자…', 0.9],
      ['daol', '어? 저기 갯마을 등대 꺼졌다.', 2.7],
      ['nuri', '거긴 한 번도 꺼진 적 없는데…'],
      ['pio', '가 보자!']),
  ]),
  h1: Object.freeze([
    usPage('sea', '갯마을에 도착했습니다. 등대는 꺼져 있고 사람이 하나도 없습니다.',
      ['daol', '여기 갯마을 맞아? 왜 이렇게 깜깜해.', 1.8],
      ['nuri', '저기 봐! 등대에 뭐가 감겨 있어!', 4.2]),
    usPage('snake', '이무기가 등대 불을 여의주로 알고 삼켰습니다. 게와 문어도 하나씩 가져갔습니다.',
      ['pio', '이무기가 왜 불을 먹어?'],
      ['dodam', '여의주를 삼키면 용이 되거든.'],
      ['pio', '그거 여의주 아닌데! 얼른 되찾아 오자!']),
    usPage('snatch', '이무기가 일으킨 파도에 사람들이 떠내려가고, 누리도 또 잡혀갔습니다.',
      ['nuri', '왜 또 나야! 나 이 동네 사람도 아니잖아!'],
      ['daol', '사람들이 바다에 떠 있어!'],
      ['dodam', '배를 타고 가서 건져야겠다.']),
    usPage('wake', '갯마을 등대는 돌거북의 등에 서 있었습니다. 불을 빼앗기자 자던 거북이 깨어났습니다.',
      ['daol', '거북이 일어났어! 등대를 업고 바다로 나간다!', 3.2],
      ['dodam', '빼앗긴 불을 찾으러 가는 거야.', 5.3]),
    usPage('sail', '돌거북이 불을 찾는 동안, 우리는 배를 타고 돌거북과 등대를 지킵니다.',
      ['pio', '우리도 같이 가자!'],
      ['dodam', '떠 있는 사람들은 건져서 거북 등에 태우자.'],
      ['daol', '셋한테서 불을 다 찾으면 끝이야!']),
  ]),
  k1: Object.freeze([
    usPage('port', '불 셋이 모두 돌아왔습니다. 돌거북은 제자리로 가서 다시 잠들었습니다.',
      ['nuri', '갯마을 등대도 켰다!'],
      ['pio', '이무기는 불 뱉고 바다 밑으로 도망갔어.'],
      ['nuri', '얼른 집에 가자. 우리 등대 비워 놨잖아.']),
  ]),
  h2: Object.freeze([
    usPage('boat', '이무기가 폭풍을 몰고 돌아왔습니다. 돌거북도 다시 바다로 나갔습니다.',
      ['nuri', '나 이번엔 배에서 안 내릴 거야. 그럼 못 잡아가겠지?'],
      ['daol', '이무기 바다에 사는데?'],
      ['nuri', '…빨리 내려 줘!'],
      ['pio', '늦었어! 온다!', 6.4]),
  ]),
  k2: Object.freeze([
    usPage('port', '폭풍이 그치고 돌거북도 다시 잠들었습니다.',
      ['nuri', '뱃멀미가 제일 무서웠어.'],
      ['pio', '이무기보다?'],
      ['nuri', '응.']),
  ]),
  h3: Object.freeze([
    usPage('seastar', '별똥별이 바다로 쏟아지는 밤, 이무기가 등대 불을 또 노립니다.',
      ['pio', '별똥별이 바다에도 떨어지네.'],
      ['nuri', '별을 저렇게 많이 주웠으니까 나는 안 데려가겠지?'],
      ['daol', '저기 벌써 온다.']),
  ]),
  k3: Object.freeze([
    usPage('port', '되찾은 불로 갯마을 등대가 다시 켜졌습니다.',
      ['pio', '용이 되려면 어떻게 해야 돼?'],
      ['nuri', '몰라. 나 잡아가는 건 아닌 것 같아.']),
  ]),
  h4: Object.freeze([
    usPage('ink', '달도 별도 없는 밤입니다. 바다에 보이는 빛은 등대 하나뿐입니다.',
      ['nuri', '오늘은 바다가 왜 이렇게 까매?'],
      ['dodam', '등대 불빛만 보고 가야 돼. 멀리 가지 마.'],
      ['pio', '근데 누리 어디 갔어?', 6.1],
      ['daol', '벌써 잡혀갔어.']),
  ]),
  k4: Object.freeze([
    usPage('port', '캄캄하던 바다에 등대 불이 다시 켜졌습니다.',
      ['nuri', '이무기가 이제 말도 걸더라.'],
      ['pio', '뭐래?'],
      ['nuri', '다음에 또 보재.']),
  ]),
  h5: Object.freeze([
    usPage('redsea', '붉은 달이 떴습니다. 이무기가 불을 모두 삼켜 용이 되려고 합니다.',
      ['nuri', '이무기가 오늘 진짜로 용이 된대!'],
      ['pio', '누가 그래?'],
      ['nuri', '자기가 그랬어! 빨리 좀 와!'],
      ['dodam', '용 되기 전에 불부터 찾아오자.']),
  ]),
  k5: Object.freeze([
    usPage('leave', '이무기가 불을 돌려주고 떠났습니다. 갯마을 바다도 이제 안전합니다.',
      ['nuri', '진짜 여의주는 산에 가서 찾아보겠대.'],
      ['pio', '산? 탄광 마을 있는 데?'],
      ['dodam', '거기도 등대가 있지.'],
      ['nuri', '…나 이번엔 진짜 집에 있을 거야.']),
  ]),
});
export const UI_STORY_IDS = Object.freeze(Object.keys(UI_STORY_CHAPTERS));

// 이야기 목록(시작 화면 "이야기"): 스테이지마다 묶고, 단계마다 한 줄. before = 출동 앞, after = 깬 뒤
export const UI_STORY_STAGES = Object.freeze([
  Object.freeze({ night: 'orchard', steps: Object.freeze([1, 2, 3, 4, 5].map(n => Object.freeze({ n, before: n === 1 ? 'intro' : `s${n}`, after: Object.freeze(n === 1 && ROAD.includes('shore') ? ['c1', 'h0'] : [`c${n}`]) }))) }),
  Object.freeze({ night: 'shore', steps: Object.freeze([1, 2, 3, 4, 5].map(n => Object.freeze({ n, before: `h${n}`, after: Object.freeze([`k${n}`]) }))) }),
].filter(stage => ROAD.includes(stage.night)));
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

// 마을의 첫 이야기: 왜 싸우는지가 여기 있다. 그 마을에 몇 단계로 들어가든 아직 안 봤으면 맨 먼저 보인다
// (v0.39까지는 고른 단계의 토막만 보여서, 예전 버전에서 1단계를 깬 사람은 배와 돌거북의 까닭을 한 번도 못 봤다)
export const UI_STORY_MAIN = Object.freeze({ orchard: Object.freeze(['intro']), shore: Object.freeze(['h0', 'h1']) });
// 지금 보여 줄 토막들. when = 'title'(처음 켰을 때) | 'start'(night 마을 step단계로 출동) | 'clear'(깼다)
export function uiStoryQueue(when, step, seen, night = 'orchard') {
  const stage = UI_STORY_STAGES.find(item => item.night === night) || UI_STORY_STAGES[0];
  const row = stage.steps.find(item => item.n === step) || { before: '', after: [] };
  const want = when === 'title' ? UI_STORY_MAIN.orchard : when === 'clear' ? row.after : [...UI_STORY_MAIN[stage.night], row.before];
  return [...new Set(want)].filter(id => UI_STORY_CHAPTERS[id] && !seen[id]);
}
