// 이야기의 글과 순서: 스테이지마다 한 편, 단계마다 한 토막(설계 docs/design/afterlight-v031-impact.md §9)
// v0.31(오너 테스트 #10 "아직도 문장이 어색하고 스토리를 좀더 만져봣으면", "스테이지마다 스토리를 만드는건가?"):
// 피오 혼자 지난 일을 설명하던 다섯 장을 버렸다. 설명하는 글은 끝말을 바꿔도 네 번 다 어색하다는 말을 들었다.
// 이제 네 사람이 그 자리에서 주고받는 말만 적는다. 알아야 할 것(불빛 · 등대로 데려오기 · 습격)은 말 속에 하나씩만 섞는다.
//   누리: 등대지기. 겁이 많고 자꾸 잡혀간다 · 피오: 겁 없고 급하다 · 다올: 느긋하고 잘 놀린다 · 도담: 어른스럽고 밥이 먼저다
// 토막 이름: intro = 처음 켰을 때 · s2~s5 = 과수원 그 단계로 처음 출동할 때 · c1~c5 = 처음 깼을 때 · h1~h5와 k1~k5 = 갯마을의 같은 자리
// h0 = 과수원 1단계를 깬 바로 뒤(갯마을 등대가 꺼진다). 1단계를 이미 깬 사람에게는 갯마을로 처음 출동할 때 보인다
// 한 줄 = [말하는 사람, 말, 장이 열린 뒤 몇 초에 뜨나(없으면 앞 줄을 읽을 만큼 뒤)]
import { ROAD } from '../core/config.js';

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
      ['daol', '아직 이무기 남았는데?'],
      ['pio', '…아, 맞다.']),
  ]),
  // ── 갯마을 ──
  h0: Object.freeze([
    usPage('far',
      ['nuri', '이제 좀 자자…', 0.3],
      ['daol', '어? 저기 갯마을 등대 꺼졌다.', 2.1],
      ['nuri', '거긴 한 번도 꺼진 적 없는데…'],
      ['pio', '가 보자!']),
  ]),
  h1: Object.freeze([
    usPage('sea',
      ['daol', '여기 갯마을 맞아? 왜 이렇게 깜깜해.', 0.5],
      ['dodam', '사람도 하나도 안 보이네.'],
      ['nuri', '저기 봐! 등대에 뭐가 감겨 있어!', 4.2]),
    usPage('snake',
      ['pio', '이무기다! 등대 불을 가져갔어!'],
      ['dodam', '여의주인 줄 아나 봐.'],
      ['pio', '게랑 문어도 하나씩 주워 갔어!', 4]),
    usPage('snatch',
      ['nuri', '왜 또 나야! 나 이 동네 사람도 아니잖아!'],
      ['pio', '누리야!'],
      ['daol', '마을 사람들도 바다로 떠내려가고 있어!']),
    usPage('wake',
      ['dodam', '어? 등대 불이 다시 켜졌다.', 0.4],
      ['daol', '등대를 업고 있던 돌거북이 일어났어!', 2.5],
      ['pio', '우리도 배 타고 같이 가자! 이무기한테 등대 뺏기면 안 돼!', 4.9]),
  ]),
  k1: Object.freeze([
    usPage('port',
      ['nuri', '갯마을 등대도 켰다!'],
      ['pio', '이무기는 바다 밑으로 도망갔어.'],
      ['dodam', '돌거북도 도로 자리에 앉았네.'],
      ['nuri', '얼른 집에 가자. 우리 등대 비워 놨잖아.']),
  ]),
  h2: Object.freeze([
    usPage('boat',
      ['nuri', '나 이번엔 배에서 안 내릴 거야. 그럼 못 잡아가겠지?'],
      ['daol', '이무기 바다에 사는데?'],
      ['nuri', '…빨리 내려 줘!'],
      ['pio', '늦었어! 온다!', 5.2]),
  ]),
  k2: Object.freeze([
    usPage('port',
      ['nuri', '뱃멀미가 제일 무서웠어.'],
      ['pio', '이무기보다?'],
      ['nuri', '응.']),
  ]),
  h3: Object.freeze([
    usPage('seastar',
      ['pio', '별똥별이 바다에도 떨어지네.'],
      ['nuri', '별을 저렇게 많이 주웠으니까 나는 안 데려가겠지?'],
      ['daol', '저기 벌써 온다.']),
  ]),
  k3: Object.freeze([
    usPage('port',
      ['pio', '용이 되려면 어떻게 해야 돼?'],
      ['nuri', '몰라. 나 잡아가는 건 아닌 것 같아.']),
  ]),
  h4: Object.freeze([
    usPage('ink',
      ['nuri', '오늘은 바다가 왜 이렇게 까매?'],
      ['dodam', '달도 별도 없어. 등대 불빛만 보고 가야 돼.'],
      ['pio', '근데 누리 어디 갔어?', 5],
      ['daol', '벌써 잡혀갔어.']),
  ]),
  k4: Object.freeze([
    usPage('port',
      ['nuri', '이무기가 이제 말도 걸더라.'],
      ['pio', '뭐래?'],
      ['nuri', '다음에 또 보재.']),
  ]),
  h5: Object.freeze([
    usPage('redsea',
      ['nuri', '이무기가 오늘 진짜로 용이 된대!'],
      ['pio', '누가 그래?'],
      ['nuri', '자기가 그랬어! 빨리 좀 와!'],
      ['dodam', '용 되기 전에 불부터 찾아오자.']),
  ]),
  k5: Object.freeze([
    usPage('leave',
      ['nuri', '이무기가 불 놓고 갔어. 진짜 여의주는 산에서 찾겠대.'],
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
    const old = raw && Number(raw.v) < 3 ? 'h1' : ''; // v0.38 갯마을의 첫 이야기가 바뀌었다(해적 → 등대를 업은 돌거북): 예전 것을 본 사람에게도 한 번 보인다
    return Object.fromEntries(UI_STORY_IDS.filter(id => seen[id] && id !== old).map(id => [id, true]));
  } catch {
    return {};
  }
}
export function uiStoryWrite(store, seen) {
  try {
    store.setItem(UI_STORY_KEY, JSON.stringify({ v: 3, seen }));
    return true;
  } catch {
    return false;
  }
}
export const uiStoryAll = () => Object.fromEntries(UI_STORY_IDS.map(id => [id, true]));

// 지금 보여 줄 토막들. when = 'title'(처음 켰을 때) | 'start'(night 마을 step단계로 출동) | 'clear'(깼다)
// 출동 앞에서는 길에서 바로 앞 자리(앞 마을의 같은 단계, 첫 마을이면 끝 마을의 앞 단계)의 뒷이야기도 아직이면 먼저 보인다.
// 예전 버전에서 깬 사람에게 이야기가 건너뛰지 않게
export function uiStoryQueue(when, step, seen, night = 'orchard') {
  const at = Math.max(0, UI_STORY_STAGES.findIndex(item => item.night === night));
  const row = (i, n) => (UI_STORY_STAGES[i] && UI_STORY_STAGES[i].steps.find(item => item.n === n)) || { after: [] };
  const last = at > 0 ? row(at - 1, step) : row(UI_STORY_STAGES.length - 1, step - 1);
  const want = when === 'title' ? ['intro'] : when === 'clear' ? row(at, step).after : [...last.after, row(at, step).before];
  return want.filter(id => UI_STORY_CHAPTERS[id] && !seen[id]);
}
