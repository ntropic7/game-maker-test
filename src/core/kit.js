// v0.28 판마다 주워 쓰는 무기 · 속성 · 진화의 목록과 수치(설계 docs/design/afterlight-v028-draft.md).
// 오너 테스트 #8: "무기가 거의 고정 세 개", "진화는 한 개뿐", "중간부턴 업그레이드할 게 없다" → 모든 캐릭터가 함께 쓰는 무기를 판마다 네 개 줍고,
// 무기 5단계 + 속성 3단계를 등대에서 합친다. 어떤 무기든 어떤 속성과도 합쳐지고, 합친 무기는 끝없이 오른다.
// 이 파일은 잎 모듈이다(config만 읽는다): items.js가 배율을 여기서 읽어도 import 고리가 생기지 않는다.
// 켜는 법: startNight({ draft: { open: [무기 id…], avoid: [지난 판 첫 창 id…] } }). 없으면 v0.27 규칙 그대로다.
import { PIO_WEAPONS, DAOL_WEAPONS, BUILDER, THREAD, PLAYER } from './config.js';

export const KIT_WEAPON_SLOTS = 4; // 기본 무기 말고 네 칸(v0.39 처음에는 KIT_SLOT_FROM칸만 열려 있다)
export const KIT_SLOT_FROM = 2; // 처음 열린 무기 칸. 보스를 쓰러뜨릴 때마다 하나씩 열린다(오너 테스트 #15 "거의 첫보스전에 다모아서 의미가없는듯")
export const KIT_ELEMENT_SLOTS = 2;
export const KIT_GEAR_SLOTS = 4; // v0.39 세 장의 종류가 늘 달라서 장비와 마을이 전보다 자주 나온다: 칸을 하나씩 늘려 고를 것이 바닥나지 않게 한다
export const KIT_VILLAGE_SLOTS = 4;
export const KIT_WEAPON_MAX = 5;
export const KIT_ELEMENT_MAX = 3;

// 단계별 수치. 배열은 [1, 2, 3, 4, 5]단계. 카드 글은 이 수치에서 바로 만든다(kitLine): 글과 수치가 어긋날 수 없다
export const TOOL_SPEC = Object.freeze({
  // 대검: 가까운 적 쪽을 크게 벤다(half = 부채의 반각). 3단계부터 앞뒤로 두 번
  swatter: Object.freeze({ damage: [30, 38, 46, 58, 74], every: [1.02, 1.02, 1.02, 1.02, 1.02], radius: [164, 166, 168, 170, 172], half: 1.08, swings: [1, 1, 2, 2, 2], look: 214, windup: 0.15, gap: 0.26, push: 250 }),
  // 수호진: 발밑의 진이 tick초마다 한 번씩 크게 울린다. 안에 든 적은 다치고 조금 느려진다
  coil: Object.freeze({ damage: [19, 26, 34, 43, 52], radius: [146, 148, 150, 152, 154], tick: 0.76, push: 46, slow: 0.86 }),
  // 파동: 떼 쪽으로 초승달 물결이 밀려간다. 갈수록 넓어지고(half → half × grow) 닿은 적을 밀어낸다
  spray: Object.freeze({ damage: [13, 17, 20, 24, 30], count: [1, 1, 2, 2, 3], every: [1.35, 1.3, 1.3, 1.25, 1.15], range: [240, 255, 272, 295, 320], half: [40, 44, 48, 54, 62], grow: 1.5, speed: 440, gap: 0.16, fan: 0.26, push: 200, look: 270 }),
  // 풍차(도담): 떼 쪽에 세우면 바람으로 적을 끌어당겨 날개로 벤다. v0.39 전에는 저 혼자 튕겨 다니는 톱날이었다(설치형 도담에게 맞게 땅에 세운다)
  top: Object.freeze({ damage: [7, 8, 9, 10, 11], r: [72, 76, 80, 86, 94], max: [1, 1, 2, 2, 3], every: [4, 4, 3.6, 3.6, 3.2], life: 12, tick: 0.4, pull: 1.6, force: 70, toss: 150, push: 40, boss: 2.2 }),
  // 수리검: 멀리 갔다가 내게 돌아온다. 오가며 모두 꿰뚫는다
  boomerang: Object.freeze({ damage: [22, 28, 34, 42, 52], count: [1, 1, 2, 2, 3], every: [1.25, 1.25, 1.25, 1.25, 1.25], far: [270, 272, 274, 276, 280], r: [22, 22, 23, 23, 24], speed: 330, look: 320, again: 0.3, knock: 4 }),
  // 칼바퀴: 걷는 쪽으로 굴러가며 모두 뚫는다
  hoop: Object.freeze({ damage: [52, 55, 58, 60, 62], count: [1, 1, 2, 2, 3], every: [1.7, 1.65, 1.65, 1.6, 1.55], r: [26, 30, 32, 36, 42], life: [1.4, 1.5, 1.6, 1.8, 2], speed: 265, fan: 0.42, push: 150 }),
  // 철퇴: 줄에 매달려 끌려온다. 빨리 휘두를수록 아프다. 줄에 닿은 적도 chain배로 다친다
  // v0.36 줄은 거의 길어지지 않는다: 단계마다 길어지면 공이 떼 바깥을 돌아 5단계가 4단계보다 약했다(재는 틀). 대신 공이 커진다
  flail: Object.freeze({ damage: [54, 68, 84, 102, 125], len: [156, 156, 156, 156, 156], r: [30, 33, 36, 40, 44], again: 0.28, slowAt: 80, fastAt: 330, minScale: 0.55, maxScale: 1.6, push: 190, chain: 0.4, chainR: 9 }),
  // 포효: 울부짖을 때마다 소리가 퍼지며 밀어낸다. 3단계부터 두 번 울린다
  gong: Object.freeze({ damage: [22, 28, 34, 43, 54], radius: [186, 189, 192, 196, 200], every: [2.1, 2.1, 2.1, 2.1, 2.1], rings: [1, 1, 2, 2, 2], speed: 400, second: 0.32, secondScale: 0.6, band: 22, push: 290 }),
  // 중력구: 떼 쪽으로 날아가 닿으면 멈춰 서서 둘레(pop × pull배)의 적을 hold초 동안 끌어당긴 뒤 터진다
  bubble: Object.freeze({ damage: [24, 25, 26, 28, 31], count: [1, 2, 2, 3, 3], every: [1.5, 1.5, 1.5, 1.5, 1.5], r: [17, 19, 21, 23, 26], pop: [54, 58, 62, 67, 73], speed: 190, life: 2.2, look: 330, turn: 3.2, hold: 0.5, pull: 1.6, force: 260, push: 150 }),
  // 지뢰: 걸을 때 발밑에 놓는다
  landmine: Object.freeze({ damage: [26, 36, 47, 61, 78], radius: [104, 105, 106, 107, 109], every: [0.76, 0.76, 0.76, 0.76, 0.76], max: [8, 10, 11, 12, 14], arm: 0.4, trigger: 68, spacing: 34, push: 130, walk: 60 }),
  // ── v0.31 캐릭터마다 따로 나오는 무기(charTools.js) ──
  // 산탄(피오): 가까운 적 쪽으로 부채꼴. 코앞에서 쏠수록 많이 맞고 크게 밀린다
  scatter: Object.freeze({ damage: [36, 42, 49, 58, 70], pellets: [6, 7, 8, 9, 11], every: [1.2, 1.15, 1.1, 1, 0.9], range: [176, 184, 194, 204, 220], pierce: [1, 2, 2, 2, 3], half: 0.5, speed: 620, r: 8, push: 210, look: 220, boss: 0.6 }),
  // 저격(피오): 가장 튼튼한 적을 aim초 겨눈 뒤 한 줄로 꿰뚫는다
  snipe: Object.freeze({ damage: [110, 156, 182, 238, 310], shots: [1, 1, 2, 2, 3], every: [1.9, 1.8, 1.75, 1.6, 1.4], len: 470, w: 12, aim: 0.36, gap: 0.16, look: 380, push: 170, rest: 0.3 }),
  // 핑퐁(피오): 공이 적에서 적으로 튕긴다. 곁에 다른 적이 없으면 내게 돌아왔다가 다시 간다
  pong: Object.freeze({ damage: [60, 64, 69, 75, 84], balls: [1, 1, 2, 2, 3], bounces: [7, 9, 9, 11, 13], every: [1.35, 1.3, 1.3, 1.2, 1.1], speed: 500, r: 11, look: 320, hop: 200, push: 110, boss: 0.45 }),
  // 분신(피오): 뒤를 따라다니면서 저마다 가까운 적을 쏜다
  twin: Object.freeze({ count: [1, 1, 2, 2, 3], damage: [80, 84, 86, 90, 96], fire: [0.46, 0.4, 0.4, 0.34, 0.28], pierce: [1, 1, 1, 2, 2], far: 60, range: 230, speed: 480, r: 7, boss: 0.45 }),
  // 실(다올): 지나간 길이 곧 무기다. damage는 초당. fresh초 만에 다시 닿으면 touch배 한 방, 닿아 있는 동안은 tick초마다 조금씩
  silk: Object.freeze({ damage: [34, 48, 62, 78, 96], tick: 0.3, fresh: 0.9, touch: 2.4, push: 70 }),
  // 장판(다올): 적이 모인 곳에 저절로 깔린다. damage는 초당, land = 깔리는 순간의 배수
  blaze: Object.freeze({ damage: [11, 14, 17, 21, 27], r: [50, 56, 62, 70, 80], count: [1, 1, 2, 2, 2], every: [2.4, 2.3, 2.3, 2.2, 2], time: [2.8, 3, 3, 3.3, 3.6], tick: 0.3, look: 250, fly: 0.26, land: 3, boss: 2.4 }),
  // 바늘(다올): 꿰뚫고 지나간 자리에 실이 남는다
  needle: Object.freeze({ damage: [17, 19, 24, 25, 26], count: [1, 2, 2, 3, 4], every: [1.45, 1.4, 1.35, 1.25, 1.1], range: [250, 265, 280, 300, 320], seam: [1.4, 1.6, 1.8, 2.1, 2.4], seamHit: 0.22, seamR: 9, tick: 0.3, speed: 660, r: 13 }),
  // 올가미(다올): 떼에 던져 가운데로 끌어모은 뒤 조인다
  lasso: Object.freeze({ damage: [36, 46, 60, 77, 98], r: [66, 72, 80, 88, 98], count: [1, 1, 1, 2, 2], every: [2.1, 2, 1.85, 1.8, 1.65], look: 260, fly: 0.24, pull: 0.42, to: 20, stun: 0.35, boss: 1.8 }),
  // 연(다올): 실에 매달려 날면서 떼를 덮친다. 연줄에 닿은 적도 line배로 다친다
  kite: Object.freeze({ damage: [15, 18, 21, 25, 30], count: [1, 1, 2, 2, 3], len: [145, 158, 172, 188, 208], r: [23, 25, 27, 30, 34], speed: 330, turn: 5.4, again: 0.4, line: 0.3, lineR: 8, push: 130, boss: 1.6 }),
  // 투석기(도담): 세워 두면 떼를 골라 바위를 던진다. v0.39 전에는 내 둘레에 저절로 떨어지는 바위였다
  anvil: Object.freeze({ damage: [36, 42, 48, 56, 66], r: [56, 60, 64, 69, 75], max: [1, 1, 2, 2, 3], fire: [1.5, 1.45, 1.45, 1.35, 1.25], every: [4.4, 4.2, 3.8, 3.8, 3.4], life: 16, look: 300, flight: 0.52, stun: 0.45, push: 120, boss: 2.1 }),
  // 수레(도담): 떼 쪽으로 굴러가며 앞의 적을 밀고 가다가 끝에서 부서진다
  cart: Object.freeze({ damage: [34, 41, 50, 54, 66], count: [1, 1, 1, 2, 2], r: [28, 30, 32, 35, 39], run: [300, 330, 360, 400, 440], every: [2.1, 1.95, 1.85, 1.85, 1.65], speed: 310, blast: 58, blastHit: 1.4, again: 0.3, push: 330, look: 300, boss: 1.6 }),
  // ── v0.39 셋의 길에 맞춰 새로 만든 아홉(newTools.js · rigTools.js) ──
  // 연발탄(피오): burst발을 gap마다 쏟아붓는다. 겨눈 쪽에서 양옆 sweep만큼 훑는다
  gatling: Object.freeze({ damage: [28, 30, 33, 37, 42], burst: [12, 14, 17, 20, 24], every: [1.25, 1.2, 1.15, 1.1, 1], range: [290, 300, 310, 325, 340], pierce: [0, 0, 1, 1, 2], gap: 0.042, sweep: 0.3, speed: 660, r: 7, look: 300, push: 70, boss: 0.5 }),
  // 고리탄(피오): 사방으로 한꺼번에 퍼진다
  ringshot: Object.freeze({ damage: [42, 43, 44, 45, 46], shots: [14, 16, 18, 21, 25], rings: [1, 1, 2, 2, 3], every: [1.6, 1.55, 1.5, 1.45, 1.35], range: [230, 240, 255, 270, 290], pierce: [1, 1, 1, 2, 2], gap: 0.17, speed: 360, r: 9, look: 290, push: 120, boss: 0.42 }),
  // 유탄(피오): 떼 위로 넘겨 터뜨리고, 터진 자리에서 작은 탄 bits개가 튀어 한 번 더 터진다
  grenade: Object.freeze({ damage: [24, 28, 32, 37, 44], r: [58, 62, 66, 70, 76], count: [1, 1, 2, 2, 3], bits: [3, 3, 4, 4, 5], every: [1.7, 1.65, 1.6, 1.5, 1.4], look: 320, fly: 0.46, bitR: 38, bitHit: 0.42, bitAt: 0.22, out: [34, 74], push: 160, boss: 2.6 }),
  // 가위(다올): 앞의 적을 두 날 사이로 몰아 자른다. 3단계부터 이어서 자른다
  scissors: Object.freeze({ damage: [28, 32, 37, 43, 52], len: [176, 180, 184, 190, 198], snips: [1, 1, 2, 2, 3], every: [1.15, 1.15, 1.15, 1.12, 1.1], half: 0.5, windup: 0.16, gap: 0.24, look: 220, squeeze: 170, boss: 2.2 }),
  // 쇠뇌(도담): 세워 두면 가장 튼튼한 적에게 굵은 화살을 쏜다. 꿰뚫고 지나간다
  ballista: Object.freeze({ damage: [86, 100, 114, 130, 150], max: [1, 1, 2, 2, 3], fire: [1.15, 1.1, 1.1, 1, 0.9], every: [4.4, 4.2, 3.8, 3.8, 3.4], life: 16, look: 420, speed: 900, range: 560, r: 13, push: 160, rest: 0.6, boss: 0.9 }),
  // 벼락탑(도담): 둘레의 적에게 전기가 튄다. 두 탑이 wire 안에 서면 그 사이에 전깃줄이 걸린다
  pylon: Object.freeze({ damage: [30, 36, 40, 44, 48], max: [2, 2, 3, 3, 4], fire: 0.72, links: [4, 4, 5, 5, 6], hop: 120, reach: [184, 190, 196, 204, 214], wire: 330, wireHit: 0.5, tick: 0.3, every: [3.8, 3.4, 3.2, 3, 2.8], life: 14, boss: 1.3 }),
  // 목책(도담): 떼 앞에 뾰족한 말뚝이 늘어선다. 닿은 적은 찔리고 밀려난다
  spikes: Object.freeze({ damage: [30, 38, 48, 60, 76], stakes: [5, 6, 7, 8, 9], max: [1, 2, 2, 3, 3], every: [3.2, 3, 2.8, 2.6, 2.4], life: 10, step: 0.33, toss: 96, r: 18, again: 0.45, push: 260, boss: 1.3 }),
  // 화염통(도담): 세워 두면 가까운 적 쪽으로 돌면서 불을 뿜는다
  flamer: Object.freeze({ damage: [7, 8, 9, 10, 12], range: [156, 162, 168, 176, 186], half: [0.4, 0.42, 0.44, 0.46, 0.5], max: [1, 1, 2, 2, 3], every: [4.4, 4.2, 3.8, 3.8, 3.4], life: 13, tick: 0.2, turn: 3, toss: 110, boss: 1.4 }),
  // 탐조등(도담): 작은 등대를 세운다. 빛줄기가 돌면서 닿은 적을 태운다
  lamp: Object.freeze({ damage: [28, 32, 36, 41, 48], len: [236, 246, 258, 272, 290], half: 15, spin: [2.1, 2.2, 2.3, 2.4, 2.6], max: [1, 1, 2, 2, 3], every: [5, 4.8, 4.4, 4.2, 3.8], life: 16, again: 0.34, push: 90, boss: 1.8 }),
});

// 속성 여섯. solo = 혼자 있을 때 하는 일, fuse = 진화한 무기에 맞은 적의 상태(타다 · 얼다 · 중독), trait = 때린 자리에 남기는 특기(traits.js)
// solo의 hit = 기준 한 방(elUnit: 나방 체력을 따라 천천히 큰다)의 몇 배, fuse · trait의 share = 그 무기가 준 피해의 몇 배
// v0.33 오너 메모 #12 "속성에 따라 색칠? 이런 것만 바뀌는 것 같아. 기능적으로라도 조금 바꿔 주고": 맞은 적마다 튀던 작은 불티 대신, every초마다 큰 것 하나가 자리에 남는다
// 혼자 있는 속성은 재료다: 3단계라도 5단계 무기의 1/3쯤만 한다. 이보다 세면 합치는 순간 오히려 약해진다(재는 틀로 확인, 오너 테스트 #8)
export const ELEMENT_SPEC = Object.freeze({
  thunder: Object.freeze({
    solo: Object.freeze({ every: [1.5, 1.35, 1.2], count: [1, 2, 3], chain: [1, 2, 2], hit: 3.2, range: 300, jump: 110 }),
    // 맞은 적에서 옆 적으로 벼락 chains줄이 튄다. 한 줄이 reach 안의 적을 jumps마리까지 잇고, 맞은 적은 stun초 굳는다(rest초에 한 번)
    fuse: Object.freeze({ again: 0.22, every: 0.3, chains: 3, jumps: 5, reach: 140, stun: 0.26, rest: 0.9, most: 9, share: 0.8 }),
  }),
  flame: Object.freeze({
    solo: Object.freeze({ every: [2.3, 2.1, 1.8], r: [48, 56, 66], life: [2.4, 2.8, 3.2], hit: 0.55, range: 300 }), // hit = 초당
    // 몸에 불이 붙어 타고(dps), 쓰러지면 r만큼 터지며 옆 적에게 옮는다(heat = 받은 피해의 몫. 그 적 체력의 full배까지. depth번까지 이어진다)
    fuse: Object.freeze({ again: 0.3, time: 2.2, dps: 0.32, boss: 0.7, heat: 0.36, full: 1.2, r: 64, most: 5, depth: 3, queue: 26 }),
  }),
  frost: Object.freeze({
    solo: Object.freeze({ every: [3, 2.7, 2.3], r: [92, 112, 134], slow: [1.8, 2.2, 2.6], freeze: [0, 0, 0.9], hit: 1.4 }),
    // 닿자마자 freeze초 동안 통째로 언다. 언 적은 다음 한 방에 shatter배로 맞고 깨지며, 파편이 r 안의 적 shards마리에게 튀어 그 적도 언다
    fuse: Object.freeze({ again: 0.2, slowTime: 2, freeze: 1.1, gap: 2.2, shatter: 1.75, boss: 0.4, shard: 0.44, shards: 5, r: 78 }),
  }),
  venom: Object.freeze({
    solo: Object.freeze({ every: [0.62, 0.54, 0.46], r: [32, 38, 45], life: [2.6, 3.1, 3.6], hit: 0.5, cap: 12 }), // hit = 초당
    // 맞을수록 깊이 중독되고(base + per × 겹), 쓰러진 자리에 life초 동안 독구름이 남는다. rot = 쓰러진 적 체력의 몫이 구름의 힘이 된다. 보스에게 가장 세다(boss)
    fuse: Object.freeze({ again: 0.2, time: 4, base: 0.26, per: 0.06, max: 6, boss: 1.1, cloud: 0.5, rot: 0.3, r: 62, grow: 1.7, life: 2.6, clouds: 6, most: 6 }),
  }),
  gust: Object.freeze({
    solo: Object.freeze({ count: [1, 1, 2], r: [70, 86, 100], pull: [120, 140, 165], hit: 0.1, tick: 0.4, speed: 78, look: 260 }),
    // 맞은 적이 push만큼 날아가며 적 crash마리까지 들이받는다. 받힌 적도 depth번까지 이어서 날아간다
    fuse: Object.freeze({ again: 0.3, boss: 0.45, share: 1, push: 1000, daze: 0.42, toss: 22, max: 26, crash: 3, depth: 1, self: 0.55 }),
  }),
  blast: Object.freeze({
    solo: Object.freeze({ every: [2.1, 1.9, 1.6], r: [52, 60, 70], count: [1, 1, 2], hit: 0.85, range: 290, flight: 0.45 }),
    // 맞은 자리 spots곳이 delay초 뒤 터진다. 그 폭발에 쓰러진 적도 depth번까지 이어서 터진다(next = 받은 피해의 몫)
    fuse: Object.freeze({ again: 0.25, every: 0.3, delay: 0.32, spots: 3, r: 82, push: 260, most: 7, share: 0.66, next: 0.66, depth: 3 }),
  }),
});

// 옛 무기를 새 무기와 나란히 맞추는 배율(재는 틀로 맞춘 뒤, 봇 144판에서 진화한 무기가 낸 처치 몫으로 다시 고름: 포탑 41% · 허수아비 6%). 카드에 보이는 피해 숫자에도 곱한다
export const KIT_TUNE = Object.freeze({ split: 1.8, firefly: 4, orbit: 1.8, meteor: 1.35, turret: 1.85, totem: 1.8, scarecrow: 2.5 });
export const KIT_RING_FIELD = 1.5; // 원을 둘러 깐 큰 장판은 저절로 깔리는 장판보다 이만큼 더 뜨겁다(원 그리기는 의무가 아니라 덤이다)
export const KIT_RING = Object.freeze([1.4, 1.75, 2.1, 2.45, 2.8]); // 다올이 원을 닫는 순간의 한 방도 장판 단계를 따라 세진다(예전엔 1단계와 5단계가 같아 올려도 티가 안 났다)
// v0.36 철갑병은 서 있는 동안 아무 일도 하지 않다가 14초 뒤에야 터져서 스물여덟 가운데 가장 약했다: 발밑이 아니라 떼 한가운데(look 안)로 뛰어들고, 짧게 서고(life), after초가 지나 crowd마리가 모이면 바로 터진다(세 배로 자주 터지는 대신 한 번은 hit배)
// (바다에서는 배까지 헤엄쳐 가 밟으므로 every · life · crowd를 쓰지 않는다). blast · taunt = 1단계부터 넓게
export const KIT_CROW = Object.freeze({ every: 0.25, life: 0.42, hit: 0.42, look: 250, after: 0.7, crowd: Object.freeze([4, 5, 6, 7, 8]), blast: Object.freeze([1.45, 1.4, 1.2, 1.1, 1.05]), taunt: Object.freeze([1.35, 1.2, 1.1, 1.05, 1]) });
export const KIT_BUILD_EVERY = Object.freeze({ scarecrow: 0.6 }); // 도담 설치물을 다시 세울 때까지의 배수(옛 규칙 18초는 네 무기를 함께 쓰는 판에서 너무 드물다)
// v0.31 도담은 걷는 중에도 세운다: 준비되고 이만큼(초) 지나면 발밑에 저절로 선다. 멈추면 기다리지 않는다(builder.standBuild).
// 넓어진 마을에서는 걷는 시간이 길어, 멈춰야만 서던 설치물이 뒤에 남고 도담만 혼자 약해졌다(봇 20판 가운데 새벽 14, 다른 둘은 40판 모두)
export const KIT_BUILD_WALK = 1.6;
// v0.31 줍는 판의 망치(config BUILDER.hammer를 덮는다): 더 넓게, 더 자주 휘두르고 피해는 포탑 단계를 따른다.
// 도담의 무기는 모두 땅에 서 있어서 몸 가까이를 지키는 것이 망치뿐이다(봇 100판: 맞은 것의 일곱에 다섯이 달라붙은 나방)
// v0.36 망치 피해는 포탑 단계마다 고른 값(power)이고, 포탑이 진화하면 fused배다. 포탑 한 발의 배율을 그대로 쓰면 진화한 뒤 망치만 약해진다(대포는 한 발이 몰아서 세다)
export const KIT_HAMMER = Object.freeze({ trigger: 40, radius: 58, knock: 230, cooldown: 0.4, power: Object.freeze([1.3, 1.5, 1.8, 2.2, 2.7]), fused: 1.8 });
// v0.31 캐릭터가 처음부터 드는 무기(탄환 · 포탑)는 단계가 오를수록 한 발도 세진다: 5단계에도 주운 무기의 삼 분의 일이라 다섯 번 올릴 까닭이 없었다
// v0.36 토템 · 철갑병은 단계가 올라도 큰 적에게는 늘 같은 세기였다(재는 틀: 1단계 91 · 5단계 96). 운석은 3단계에 갑자기 세 배가 됐다
const KIT_SIGN = Object.freeze({
  split: Object.freeze([2, 2, 2.05, 2.2, 2.5]), turret: Object.freeze([2.6, 2.6, 2.7, 2.9, 3.4]),
  totem: Object.freeze([0.6, 0.75, 1, 1.25, 1.6]), scarecrow: Object.freeze([0.7, 0.85, 1, 1.2, 1.6]), meteor: Object.freeze([1, 1, 0.8, 0.8, 0.85]),
});
const kitTuned = (id, values) => values.map((value, i) => Math.round(value * (KIT_TUNE[id] || 1) * (KIT_SIGN[id] ? KIT_SIGN[id][i] : 1) * 10) / 10);
export const KIT_SPLIT_PIERCE = Object.freeze([0, 0, 1, 1, 2]); // 탄환 · 포탑 단계별 꿰뚫기(v0.28 판만)
// 반딧불은 첫 무기로 골라도 할 일을 하게 1단계부터 넷, 한 번씩 꿰뚫는다(v0.28 판만. 나머지 수치는 PIO_WEAPONS.firefly)
export const KIT_FIREFLY = Object.freeze({ ...PIO_WEAPONS.firefly, count: Object.freeze([4, 5, 5, 6, 7]), pierce: Object.freeze([1, 1, 2, 2, 3]), interval: Object.freeze([1.3, 1.2, 1.15, 1.1, 1]), damage: Object.freeze([14, 15, 17, 19, 21]), boss: 0.45 });

// v0.36 위성 · 운석도 같다: 가까이서 도는 위성은 1단계에 거의 닿지 않았고, 운석은 2.4초에 하나였다
export const KIT_ORBIT = Object.freeze({ ...PIO_WEAPONS.orbit, radius: Object.freeze([124, 125, 126, 127, 128]), hitR: Object.freeze([17, 17, 18, 18, 20]), damage: Object.freeze([15, 18, 21, 24, 27]), count: Object.freeze([2, 3, 4, 5, 5]) });
export const KIT_METEOR = Object.freeze({ ...PIO_WEAPONS.meteor, interval: Object.freeze([2, 1.9, 1.6, 1.6, 1.4]), count: Object.freeze([2, 2, 3, 4, 4]), radius: Object.freeze([50, 52, 56, 60, 62]) });

// 진화한 무기의 움직임 수치(evoTools.js · armory.js · charTools.js). 피해는 5단계 수치 × hit.
// v0.31 오너 테스트 #10 "그 무기에 속성만 입힌 것 같다" → 진화하면 아예 다른 것이 된다. 바탕 무기의 코드는 하나도 쓰지 않는다.
// v0.36 오너 테스트 #13 "쾌감있는 무기가 저격나가고 창형태로되는거 말곤 진화해도 멋도맛도없다" → 모두 겨누기(windup) → 크고 드문 한 방 → 뒤끝의 셋을 갖는다.
export const EVO_SPEC = Object.freeze({
  // 일섬: 떼를 가로질러 금이 간다(windup) → 한 칼에 모두 멈춘다(hit) → gap초 뒤 그 줄이 통째로 터진다(hit2)
  swatter: Object.freeze({ cuts: 1, every: 1.8, look: 270, len: 660, half: 46, windup: 0.4, gap: 0.28, stun: 0.5, push: 280, toss: 48, hit: 0.8, hit2: 2, boss: 1.5 }),
  // 용: 떼 사이를 누비고 다닌다. seg = 몸 마디 수, step = 마디 사이 틱, every초마다 breath초 동안 숨결을 뿜는다
  coil: Object.freeze({ heads: 1, seg: 13, step: 4, speed: 340, turn: 3.7, look: 270, leash: 310, r: 28, again: 0.32, hit: 0.6, every: 2.8, breath: 0.95, range: 262, half: 0.36, tick: 0.15, breathHit: 0.38 }),
  // 해일: 내 뒤(back)에서 일어나 떼를 쓸고 간다. 앞줄은 가운데가 앞서고 끝은 lag만큼 뒤처진다. carry = 물결에 실려 가는 몫, crests = 물마루 수
  spray: Object.freeze({ sides: 1, every: 3, look: 300, back: 170, run: 860, speed: 600, half: 165, lag: 58, band: 46, crests: 2, gap: 130, carry: 0.5, push: 420, toss: 26, hit: 2, hit2: 1.3, boss: 1.5 }),
  // 태풍: 떼를 쫓아다니며 pull 안을 빨아들이고, core에 든 적을 띄워 돌린다. 처음 휩쓸리는 순간이 큰 한 방(grab)이다: 조금씩 깎이기만 하면 몰고 다녀도 후련하지 않았다
  top: Object.freeze({ storms: 1, speed: 170, look: 350, core: 78, pull: 185, force: 190, spin: 230, tick: 0.25, hit: 0.18, grab: 1.7, fresh: 2.5, toss: 66, boss: 4.6 }),
  // 월광: 커다란 초승달 칼날 하나가 far까지 갔다가 돌아온다
  boomerang: Object.freeze({ moons: 1, every: 1.85, look: 340, r: 74, far: 430, out: 0.6, hit: 1.6, push: 200, boss: 1.6 }),
  // 천검: 칼 swords자루가 내 둘레에서 min ↔ max로 커졌다 작아진다. 가장 커진 순간 thrust만큼 사방으로 뻗는다
  hoop: Object.freeze({ swords: 12, min: 62, max: 172, breath: 2.4, band: 26, again: 0.42, hit: 0.6, push: 230, spin: 3.2, thrust: 116, thrustFor: 0.24, thrustHit: 1.6, boss: 1.8 }),
  // 천벌: 하늘에서 거대한 망치가 떨어진다. 잡은 적은 빛을 bonus배로 떨어뜨린다. second초 뒤 땅울림(r2 · hit2)이 한 번 더
  flail: Object.freeze({ hammers: 1, every: 1.9, look: 230, r: 130, windup: 0.46, stun: 0.5, push: 320, hit: 0.9, toss: 48, bonus: 2, second: 0.16, r2: 200, hit2: 0.35, boss: 1.6 }),
  // 백호: 울부짖는 소리에 화면 안의 적이 모두 멈추고(stun), 큰 발톱 claws번이 떼를 할퀸다
  gong: Object.freeze({ every: 3.3, windup: 0.42, radius: 430, speed: 760, stun: 0.75, push: 240, hit: 1.1, claws: 3, clawLook: 330, clawAt: 0.22, clawGap: 0.17, clawR: 98, clawHit: 2.6, boss: 1.5 }),
  // 블랙홀: grow초 동안 벌어져 hold초 동안 pull 안을 삼키다가 크게 터진다
  bubble: Object.freeze({ holes: 1, every: 3, look: 310, grow: 0.28, hold: 1.4, core: 50, pull: 185, force: 260, spin: 180, tick: 0.25, tickHit: 0.6, r: 165, hit: 6, push: 340, toss: 58, stun: 0.3, boss: 2 }),
  // 화산: 걷는 길에 생긴다. 적이 near 안에 오거나 hold초가 지나면 터지고, 용암 bombs개가 떨어진다
  landmine: Object.freeze({ every: 2.2, max: 4, near: 100, arm: 0.5, hold: 4, r: 108, hit: 2.4, push: 260, toss: 58, bombs: 9, span: 1, from: 62, to: 184, bombR: 50, bombHit: 0.95, spacing: 90 }),
  // 신기전: 불화살 count발이 솟았다가(rise초) 떼 spots곳 위로 쏟아진다
  firefly: Object.freeze({ every: 1.7, count: 14, look: 350, rise: 0.62, gap: 0.04, high: 200, r: 56, spread: 104, spots: 3, push: 110, hit: 0.5, boss: 1.6 }),
  // 행성: 커다란 행성 둘이 내 둘레를 돌며 밀어 버린다
  orbit: Object.freeze({ planets: 2, far: 142, r: 42, spin: 2.4, again: 0.42, push: 360, hit: 2.2 }),
  // 혜성: from만큼 먼 하늘에서 비스듬히 떨어진다. 땅에 가까운 low부터는 지나는 적도 치고, 떨어진 자리가 크게 터진 뒤 불길 burns곳이 남는다
  meteor: Object.freeze({ comets: 1, every: 2.8, look: 290, from: 620, speed: 980, r: 46, low: 250, push: 280, hit: 1.6, boom: 156, boomHit: 3.6, toss: 60, stun: 0.3, burns: 5, burn: 1.9, burnR: 52, tick: 0.3, burnHit: 0.3, boss: 1.4 }),
  // ── 캐릭터 무기 ──
  // 섬광포: charge초 모았다가 굵은 빛줄기로 fire초 동안 sweep만큼 훑는다. turn · track = 모으는 동안 · 쏘는 동안 과녁을 따라 도는 빠르기(초당 라디안)
  split: Object.freeze({ beams: 1, every: 2.3, look: 330, charge: 0.36, fire: 0.8, sweep: 0.5, turn: 7, track: 2.6, len: 580, half: 30, tick: 0.1, push: 130, hit: 1, boss: 0.65 }),
  // 초신성: 빛을 charge초 빨아들였다가 r만큼 터진다. 빛살 rays가닥이 rayLen까지 뻗는다
  scatter: Object.freeze({ every: 2.1, look: 270, charge: 0.42, r: 225, push: 420, stun: 0.35, toss: 44, hit: 3.2, rays: 10, rayLen: 390, rayHalf: 17, rayHit: 1.2, boss: 1.6 }),
  // 빛의 창: 머리 위에 뜬 창 count개가 차례로 날아간다. 창 하나는 every초 뒤 다시 뜬다(오너가 좋아한 것이라 그대로 둔다)
  snipe: Object.freeze({ count: 5, every: 1.7, gap: 0.2, look: 420, speed: 1150, run: 620, r: 21, push: 200, hit: 1.5, boss: 1.25 }),
  // 성좌: 내 둘레 별 posts개 사이를 빛이 별 모양으로 달린다. 별에 닿을 때마다 둘레가 터진다
  pong: Object.freeze({ posts: 5, far: 172, spin: 0.35, speed: 900, r: 26, push: 240, hit: 1.5, boom: 88, boomHit: 1.7, boss: 1.8 }),
  // 수호신: 거대한 수호신이 나타나 큰 칼을 좌우로 휘두른다
  twin: Object.freeze({ every: 1.8, look: 250, windup: 0.34, gap: 0.36, swings: 2, r: 215, half: 1.35, push: 340, stun: 0.3, hit: 6, boss: 1.6 }),
  // 오로라: 실 위로 장막이 서고, every초마다 장막을 따라 빛이 달린다(run초). reach = 장막에서 닿는 거리
  silk: Object.freeze({ every: 1.5, run: 0.5, reach: 66, push: 200, hit: 1 }),
  // 연꽃: 떼 beds곳 밑에서 큰 연꽃이 open초 동안 피며 적을 모으고(drag) 터진다. 꽃잎 petals장이 petalFar까지 날아가고, 자리는 time초 동안 탄다
  blaze: Object.freeze({ every: 2.3, beds: 2, r: 112, open: 0.5, drag: 130, stun: 0.3, toss: 56, push: 240, hit: 5, petals: 8, petalFar: 190, petalR: 26, petalFor: 0.34, petalHit: 1.6, time: 2.2, boss: 2 }),
  // 만천화우: 침 drops개가 span초 동안 떼 위로 쏟아지고, after초 뒤 박힌 침이 한꺼번에 터진다
  needle: Object.freeze({ every: 2.3, look: 280, r: 140, drops: 32, span: 0.85, dropR: 40, hit: 1.3, after: 0.24, burstHit: 4.4, stun: 0.5, toss: 42, push: 170, boss: 1.1 }),
  // 천라지망: 하늘에서 그물이 덮여 실 nodes가닥이 걸리고 한꺼번에 조인다
  lasso: Object.freeze({ nets: 1, every: 2.5, look: 280, r: 172, nodes: 7, weave: 0.2, tight: 0.2, to: 52, stun: 0.6, toss: 44, push: 220, lineHit: 1, hit: 2.8, boss: 1.4 }),
  // 봉황: dive초 동안 떼를 스치듯 내려왔다 올라간다. 깃털 feathers개가 떨어져 터진다
  kite: Object.freeze({ birds: 1, every: 2.5, look: 290, wide: 660, rise: 230, dive: 0.95, r: 94, push: 230, hit: 5, feathers: 9, featherR: 54, featherHit: 1.5, boss: 2 }),
  // 태산: 하늘에서 산이 떨어져 깔아뭉개고, second초 뒤 땅이 한 번 더 뒤집힌다
  anvil: Object.freeze({ peaks: 1, every: 2.6, look: 270, warn: 0.46, r: 142, push: 300, stun: 0.75, toss: 50, hit: 3, second: 0.3, r2: 196, hit2: 1.3, boss: 1.4 }),
  // 철마: 떼와 떼를 잇는 철길이 깔리고(lay초) 기차 cars칸이 지나간다
  cart: Object.freeze({ every: 3, look: 320, lay: 0.34, run: 760, speed: 820, cars: 4, gap: 76, r: 46, again: 0.2, carHit: 0.42, push: 280, hit: 3.6, boss: 1 }),
  // 도담 설치물 셋: 날아가고 끌어당기고 걷는 것은 evoForms.js(config WEAPON_FORMS), 여기는 때리는 순간의 세기만
  // 공성포: 포탄이 떨어진 자리에서 모두 떠오르며 튕겨 나간다 · 대장군: 칼로 땅을 찍어 끌려온 적을 띄운다 · 거신: 밟은 둘레를 날린다
  // shells = 한 번에 쏘는 포탄 수 · echo = echoAt초 뒤 그 배만큼 넓게 한 번 더(0이면 없다) · body = 몸집
  turret: Object.freeze({ body: 1, shells: 1, size: 1.22, push: 250, toss: 34, stun: 0.25, boss: 2.9 }),
  totem: Object.freeze({ body: 1, echo: 0, echoAt: 0.24, toss: 26, stun: 0.3 }),
  scarecrow: Object.freeze({ body: 1, echo: 0, echoAt: 0.18, size: 1.36, push: 230, toss: 30, stun: 0.25 }),
  // ── v0.39 새 무기의 진화 ──
  // 탄막: 빛탄이 arms갈래로 소용돌이치며 fire초 동안 사방을 채운다
  gatling: Object.freeze({ arms: 3, every: 2.1, fire: 1.5, gap: 0.055, spin: 3.4, speed: 330, run: 430, r: 11, pierce: 3, push: 120, hit: 0.62, look: 330, boss: 0.7 }),
  // 일식: 떼 위에 검은 해가 떠 빛 고리를 rings번 퍼뜨리고, 마지막에 boom만큼 터진다
  ringshot: Object.freeze({ every: 3.1, look: 320, open: 0.36, r: 200, rings: 5, gap: 0.27, push: 90, hit: 1.5, boom: 250, boomHit: 3.6, toss: 46, stun: 0.3, boss: 1.8 }),
  // 융단폭격: 떼를 가로지르는 줄을 따라 폭탄 bombs개가 차례로 떨어진다. rows = 나란한 줄 수
  grenade: Object.freeze({ rows: 1, apart: 124, every: 2.5, look: 300, len: 600, bombs: 9, gap: 0.055, warn: 0.34, r: 88, push: 240, toss: 46, hit: 1.5, boss: 1.3 }),
  // 단죄: 하늘에서 큰 가위가 내려와 두 날이 닫힌다(close초). 사이에 든 적은 가운데로 몰리고, 닫히는 순간 잘린다
  scissors: Object.freeze({ snips: 1, every: 2.2, look: 290, len: 640, wide: 0.46, warn: 0.22, close: 0.3, gap: 0.5, half: 54, squeeze: 340, stun: 0.45, toss: 44, hit: 0.9, hit2: 2.8, boss: 1.6 }),
  // 천궁: 큰 활이 당겨졌다가(draw초) 화면을 가르는 화살이 나간다. after초 뒤 지나간 길이 한 번 더 터진다
  ballista: Object.freeze({ arrows: 1, fan: 0.24, every: 2.3, look: 420, draw: 0.5, len: 940, half: 42, push: 320, toss: 50, stun: 0.35, hit: 2.6, after: 0.2, hit2: 1, boss: 1.2 }),
  // 뇌옥: 기둥 poles개가 떼를 에워싸 꽂히고, hold초 동안 벼락 벽에 갇힌 뒤 한가운데로 큰 벼락이 떨어진다
  pylon: Object.freeze({ jails: 1, every: 2.9, look: 310, r: 138, poles: 5, drop: 0.28, hold: 0.95, tick: 0.16, tickHit: 0.42, hit: 4, toss: 58, stun: 0.4, push: 260, boss: 1.8 }),
  // 철옹성: 내 둘레에 쇠벽이 솟아 적을 밀어내고, hold초 뒤 창이 사방으로 뻗는다. walls = 겹
  spikes: Object.freeze({ walls: 1, step: 84, every: 2.7, look: 290, r: 122, rise: 0.26, hold: 0.75, tick: 0.2, tickHit: 0.5, thrust: 285, hit: 2.8, push: 380, stun: 0.3, toss: 36, boss: 1.8 }),
  // 용광로: 떼 한가운데에 용광로가 솟아 쇳물을 jets줄기로 뿜으며 돌고, 끝나면 쇳덩이 blobs개가 튄다
  flamer: Object.freeze({ every: 3.2, look: 300, rise: 0.3, time: 1.7, jets: 3, len: 235, half: 26, spin: 3.1, again: 0.3, hit: 1.5, blobs: 8, from: 90, to: 210, blobR: 56, blobHit: 1.7, push: 150, toss: 40, boss: 1.8 }),
  // 백야: 내 자리에서 빛줄기 beams개가 뻗어 turn만큼 돌며 쓸고, 마지막에 온 둘레가 하얗게 터진다
  lamp: Object.freeze({ beams: 4, every: 2.8, look: 340, time: 1.1, turn: 1.6, len: 470, half: 22, hit: 1.9, flash: 320, flashHit: 1.9, stun: 0.35, push: 200, boss: 1.6 }),
});

// v0.36 각성: 진화한 무기를 at번 더 키우면 한 번 더 바뀐다. 전에는 둘째 진화(4분쯤) 뒤 새벽까지 나오는 것이 "공격력 +12%" 카드뿐이라 판의 뒤 절반에 새로 볼 것이 없었다.
// 숫자만 커지지 않게 무기마다 개수나 모양이 눈에 띄게 달라진다(EVO_AWAKE). stop = 화면이 멎는 시간 · guard = 그 뒤 무적 · power = 개수가 늘어도 떼가 모자라 덜 세지는 무기의 덤(재는 틀에서 진화 직후의 1.9배쯤)
export const KIT_AWAKE = Object.freeze({ at: 3, stop: 0.44, guard: 1.2 });
export const EVO_AWAKE = Object.freeze({
  swatter: Object.freeze({ cuts: 2, what: '두 줄로 엇갈려 벱니다' }),
  coil: Object.freeze({ heads: 2, what: '용이 두 마리가 됩니다' }),
  spray: Object.freeze({ sides: 2, what: '앞뒤에서 함께 밀려옵니다' }),
  top: Object.freeze({ storms: 2, what: '태풍이 둘이 됩니다' }),
  boomerang: Object.freeze({ moons: 2, what: '칼날을 두 개씩 던집니다' }),
  hoop: Object.freeze({ swords: 20, max: 204, thrust: 176, power: 1.4, what: '칼이 스무 자루가 됩니다' }),
  flail: Object.freeze({ hammers: 3, what: '망치가 세 번 떨어집니다' }),
  gong: Object.freeze({ claws: 6, clawGap: 0.11, radius: 520, power: 1.1, what: '발톱으로 여섯 번 할큅니다' }),
  bubble: Object.freeze({ holes: 2, power: 1.25, what: '블랙홀이 둘씩 열립니다' }),
  landmine: Object.freeze({ max: 6, every: 1.5, bombs: 15, to: 232, what: '용암이 훨씬 많이 쏟아집니다' }),
  firefly: Object.freeze({ count: 26, spots: 5, gap: 0.025, power: 1.2, what: '불화살이 스물여섯 발이 됩니다' }),
  orbit: Object.freeze({ planets: 4, what: '행성이 넷이 됩니다' }),
  meteor: Object.freeze({ comets: 3, what: '혜성이 셋씩 떨어집니다' }),
  split: Object.freeze({ beams: 3, what: '빛줄기가 세 갈래가 됩니다' }),
  scatter: Object.freeze({ r: 262, rays: 18, rayLen: 470, power: 1.15, what: '빛살이 두 배로 뻗습니다' }),
  snipe: Object.freeze({ count: 9, gap: 0.115, what: '창이 아홉 자루가 됩니다' }),
  pong: Object.freeze({ posts: 7, speed: 1350, boom: 104, what: '별이 일곱 개가 됩니다' }),
  twin: Object.freeze({ swings: 4, gap: 0.26, r: 240, power: 1.1, what: '칼을 네 번 휘두릅니다' }),
  silk: Object.freeze({ every: 0.8, run: 0.36, reach: 88, power: 1.2, what: '빛이 두 배 더 자주 달립니다' }),
  blaze: Object.freeze({ beds: 4, petals: 12, petalFar: 224, power: 1.3, what: '연꽃이 두 배로 핍니다' }),
  needle: Object.freeze({ drops: 56, r: 178, power: 1.2, what: '더 넓게 두 배로 쏟아집니다' }),
  lasso: Object.freeze({ nets: 2, power: 1.1, what: '그물을 둘씩 던집니다' }),
  kite: Object.freeze({ birds: 2, what: '봉황이 두 마리가 됩니다' }),
  anvil: Object.freeze({ peaks: 3, what: '산이 셋씩 떨어집니다' }),
  cart: Object.freeze({ cars: 9, r: 50, power: 1.35, what: '기차가 두 배로 길어집니다' }),
  turret: Object.freeze({ body: 1.22, shells: 3, what: '포탄을 세 발씩 쏩니다' }),
  totem: Object.freeze({ body: 1.3, echo: 1.4, what: '더 커져서 두 번씩 내리찍습니다' }),
  scarecrow: Object.freeze({ body: 1.15, size: 1.6, echo: 1.5, power: 1.3, what: '커지고, 땅울림이 두 번 퍼집니다' }),
  gatling: Object.freeze({ arms: 5, what: '소용돌이가 다섯 갈래가 됩니다' }),
  ringshot: Object.freeze({ rings: 9, gap: 0.16, boom: 290, what: '빛 고리가 아홉 번 퍼집니다' }),
  grenade: Object.freeze({ rows: 3, what: '폭탄이 세 줄로 떨어집니다' }),
  scissors: Object.freeze({ snips: 3, gap: 0.3, what: '가위가 세 번 닫힙니다' }),
  ballista: Object.freeze({ arrows: 3, what: '화살이 세 대가 됩니다' }),
  pylon: Object.freeze({ jails: 2, what: '감옥이 둘씩 생깁니다' }),
  spikes: Object.freeze({ walls: 2, thrust: 350, what: '성벽이 두 겹이 됩니다' }),
  flamer: Object.freeze({ jets: 6, len: 275, what: '쇳물을 여섯 줄기로 뿜습니다' }),
  lamp: Object.freeze({ beams: 8, what: '빛줄기가 여덟 개가 됩니다' }),
});

// v0.33 속성마다 진화한 무기가 움직이는 법도 달라진다: 번개 = 더 자주(every, 늘 돌아다니는 것은 fast), 얼음 = 더 크게(size), 독 = 더 오래(time), 바람 = 더 멀리 · 빠르게(reach).
// 화염 · 폭발은 때린 자리에 남는 것이 크다. EVO_MOLD = 무기마다 어느 수치가 그 넷에 드나(같은 낱말이라도 무기마다 뜻이 다르다: 기차의 gap은 칸 사이 거리다)
export const EL_MOLD = Object.freeze({
  thunder: Object.freeze({ every: 0.82, fast: 1.2 }), flame: Object.freeze({}), frost: Object.freeze({ size: 1.2 }), venom: Object.freeze({ time: 1.4 }), gust: Object.freeze({ reach: 1.25 }), blast: Object.freeze({}),
});
const EVO_MOLD = Object.freeze({
  swatter: { every: ['every', 'windup'], size: ['half'], time: ['stun'], reach: ['len', 'look'] },
  coil: { every: ['again', 'tick', 'every'], size: ['r'], time: ['breath'], reach: ['speed', 'range'] },
  spray: { every: ['every'], size: ['half'], time: ['run'], reach: ['speed', 'run'] },
  top: { every: ['tick'], fast: ['speed'], size: ['core'], time: [], reach: ['speed', 'pull', 'force'] },
  boomerang: { every: ['every'], size: ['r'], time: [], reach: ['far', 'look'] },
  hoop: { every: ['again', 'breath'], size: ['band'], time: [], reach: ['max', 'thrust'] },
  flail: { every: ['every', 'windup'], size: ['r', 'r2'], time: ['stun'], reach: ['look'] },
  gong: { every: ['every'], size: ['radius', 'clawR'], time: ['stun'], reach: ['radius', 'speed', 'clawLook'] },
  bubble: { every: ['every'], size: ['r', 'core'], time: ['hold'], reach: ['pull', 'force', 'look'] },
  landmine: { every: ['every'], size: ['r', 'bombR'], time: ['span'], reach: ['to'] },
  firefly: { every: ['every'], size: ['r'], time: [], reach: ['look', 'spread'] },
  orbit: { every: ['again'], size: ['r'], time: [], reach: ['far', 'spin'] },
  meteor: { every: ['every'], size: ['r', 'boom', 'burnR'], time: ['burn'], reach: ['speed', 'look'] },
  split: { every: ['every', 'charge'], size: ['half'], time: ['fire'], reach: ['len', 'sweep'] },
  scatter: { every: ['every', 'charge'], size: ['r', 'rayHalf'], time: ['stun'], reach: ['rayLen'] },
  snipe: { every: ['every', 'gap'], size: ['r'], time: [], reach: ['run', 'speed'] },
  pong: { every: [], fast: ['speed'], size: ['r', 'boom'], time: [], reach: ['far', 'speed'] },
  twin: { every: ['every', 'windup', 'gap'], size: ['r'], time: ['stun'], reach: ['half'] },
  silk: { every: ['every', 'run'], size: ['reach'], time: [], reach: ['reach'] },
  blaze: { every: ['every', 'open'], size: ['r', 'petalR'], time: ['time'], reach: ['petalFar', 'drag'] },
  needle: { every: ['every', 'span'], size: ['r', 'dropR'], time: ['stun'], reach: ['look'] },
  lasso: { every: ['every', 'weave'], size: ['r'], time: ['stun'], reach: ['look'] },
  kite: { every: ['every'], size: ['r', 'featherR'], time: [], reach: ['wide', 'look'] },
  anvil: { every: ['every'], size: ['r', 'r2'], time: ['stun'], reach: ['look'] },
  cart: { every: ['every'], size: ['r'], time: [], reach: ['run', 'speed'] },
  gatling: { every: ['every', 'gap'], size: ['r'], time: ['fire'], reach: ['speed', 'run'] },
  ringshot: { every: ['every', 'gap'], size: ['r', 'boom'], time: ['stun'], reach: ['look', 'r'] },
  grenade: { every: ['every', 'gap'], size: ['r'], time: [], reach: ['len', 'look'] },
  scissors: { every: ['every', 'close'], size: ['half'], time: ['stun'], reach: ['len', 'look'] },
  ballista: { every: ['every', 'draw'], size: ['half'], time: ['stun'], reach: ['len', 'look'] },
  pylon: { every: ['every', 'tick'], size: ['r'], time: ['hold'], reach: ['look'] },
  spikes: { every: ['every', 'tick'], size: ['r'], time: ['hold'], reach: ['thrust'] },
  flamer: { every: ['every', 'again'], size: ['half', 'blobR'], time: ['time'], reach: ['len', 'to'] },
  lamp: { every: ['every', 'time'], size: ['half'], time: ['stun'], reach: ['len', 'flash'] },
});
const evoMolded = new Map();
// 이 판에서 진화한 무기의 움직임 수치(합친 속성의 몫이 든 것). 그림도 같은 것을 읽는다
export function evoSpec(state, id) {
  const el = fusedEl(state, id);
  const awake = isAwake(state, id);
  if (!el || (!awake && (!EVO_MOLD[id] || !Object.keys(EL_MOLD[el]).length))) return EVO_SPEC[id];
  const key = `${id}|${el}|${awake ? 1 : 0}`;
  let spec = evoMolded.get(key);
  if (!spec) {
    spec = { ...EVO_SPEC[id], ...(awake ? EVO_AWAKE[id] : null) };
    if (EVO_MOLD[id]) for (const [kind, k] of Object.entries(EL_MOLD[el])) for (const field of EVO_MOLD[id][kind] || []) spec[field] *= k;
    evoMolded.set(key, Object.freeze(spec));
  }
  return spec;
}
// 캐릭터 기본 무기(빛줄기 · 포탄 · 장승 · 로봇: evoForms.js)가 같은 몫을 곱할 때
export function elMold(state, id, kind) {
  const el = fusedEl(state, id);
  return (el && EL_MOLD[el][kind]) || 1;
}

// 진화한 무기: 5단계 모양에 더하는 것(빼는 것은 없다). power = 한 방 배율(재는 틀 scripts/weapon-bench.mjs로 맞춘 값)
export const FUSE_SPEC = Object.freeze({
  perLevel: 0.12, // 진화한 뒤 한 단계마다 한 방 +12%
  slots: 3, // 한 창에 보이는 짝 수
  stop: 1.24, // 합치는 순간 화면이 멎는 시간. 그 사이 렌더(evoFx.js)가 속성이 붙고 → 하얀 그림자로 바뀌고 → 새 모습이 튀어나오는 장면을 보인다
  guard: 2.2, // 그 뒤 무적(멎은 시간은 세지 않는다)
  wipe: Object.freeze({ r: 430, hit: 3.2, boss: 0.05 }), // 진화하는 순간 화면을 쓸어 버린다(깨무는 벌레 체력의 hit배: 덩치도 쓰러진다. 큰 적과 보스는 제 체력의 boss만큼)
  power: Object.freeze({
    split: 6.59, silk: 2.4, blaze: 2.97, turret: 0.86, totem: 2.4, scarecrow: 2.73, firefly: 3.67, orbit: 5.35, meteor: 3.4,
    swatter: 3.37, coil: 6.73, spray: 9.52, top: 14.2, boomerang: 4.41, hoop: 4.22, flail: 4.33, gong: 4.71, bubble: 2.13, landmine: 3.44,
    scatter: 1.63, snipe: 0.82, pong: 1.47, twin: 0.71, needle: 2.2, lasso: 1.54, kite: 2.86, anvil: 2.88, cart: 5.14,
    gatling: 3.58, ringshot: 1.98, grenade: 4.35, scissors: 2.46, ballista: 2.32, pylon: 2.62, spikes: 2.71, flamer: 10.08, lamp: 2.91,
  }),
  // 카드에 적는 배수: 떼를 상대로 5단계 무기의 몇 배나 세지나(재는 틀 scripts/weapon-bench.mjs, 여섯 속성의 가운데. 시험이 어긋나지 않는지 본다)
  times: Object.freeze({
    swatter: 6.5, coil: 6.5, spray: 5, top: 3.5, boomerang: 5.5, hoop: 6.5, flail: 6.5, gong: 7, bubble: 5, landmine: 7, firefly: 6.5, orbit: 7.5, meteor: 4,
    split: 7, silk: 6.5, blaze: 4, turret: 7.5, totem: 5, scarecrow: 5, scatter: 6.5, snipe: 4.5, pong: 6, twin: 6, needle: 4, lasso: 5.5, kite: 4.5, anvil: 4.5, cart: 6,
    gatling: 6, ringshot: 5, grenade: 4.5, scissors: 4.5, ballista: 4, pylon: 4.5, spikes: 5, flamer: 4, lamp: 5,
  }),
  // 짝마다 고르는 배율: 속성을 따로 든 것보다 덜 세지는 짝은 올리고, 넘치는 짝은 낮춘다(재는 틀로 맞춘 값)
  pairPower: Object.freeze({
    split: Object.freeze({ thunder: 1.12, flame: 0.9, frost: 1.08, venom: 0.67, gust: 1.18, blast: 1.15 }),
    silk: Object.freeze({ thunder: 0.96, flame: 0.86, frost: 1.29, venom: 0.81, gust: 1.49, blast: 0.78 }),
    blaze: Object.freeze({ thunder: 0.86, flame: 0.75, frost: 1.19, venom: 0.6, gust: 1.8, blast: 1.2 }),
    turret: Object.freeze({ thunder: 0.93, flame: 0.87, gust: 1.14, blast: 1.17 }),
    totem: Object.freeze({ thunder: 0.96, flame: 1.05, frost: 1.42, venom: 1.1, gust: 0.81, blast: 0.79 }),
    scarecrow: Object.freeze({ thunder: 0.92, flame: 1.04, frost: 0.95, gust: 0.79, blast: 1.38 }),
    firefly: Object.freeze({ thunder: 1.05, flame: 0.8, frost: 1.15, venom: 0.77, gust: 1.8, blast: 0.75 }),
    orbit: Object.freeze({ thunder: 1.39, flame: 1.17, frost: 0.94, venom: 1.04, gust: 0.63 }),
    meteor: Object.freeze({ thunder: 1.22, flame: 0.87, venom: 0.73, gust: 1.2, blast: 1.08 }),
    swatter: Object.freeze({ flame: 0.87, frost: 0.97, venom: 0.85, gust: 1.79, blast: 0.8 }),
    coil: Object.freeze({ thunder: 1.07, flame: 0.66, frost: 1.31, venom: 0.59, gust: 1.78 }),
    spray: Object.freeze({ thunder: 1.18, frost: 0.79, venom: 1.26, gust: 0.58, blast: 1.49 }),
    top: Object.freeze({ thunder: 1.11, flame: 1.12, frost: 1.49, venom: 1.11, gust: 0.66, blast: 0.73 }),
    boomerang: Object.freeze({ flame: 0.9, frost: 1.07, venom: 0.75, gust: 1.5, blast: 0.92 }),
    hoop: Object.freeze({ flame: 0.85, frost: 1.31, venom: 0.86, gust: 1.08 }),
    flail: Object.freeze({ flame: 0.88, frost: 0.88, venom: 1.1, gust: 1.15, blast: 1.04 }),
    gong: Object.freeze({ flame: 0.78, frost: 0.84, venom: 0.83, gust: 1.8 }),
    bubble: Object.freeze({ flame: 1.68, frost: 1.38, venom: 1.2, gust: 0.59, blast: 0.59 }),
    landmine: Object.freeze({ thunder: 0.85, flame: 0.94, frost: 1.04, venom: 0.87, gust: 1.3, blast: 1.08 }),
    scatter: Object.freeze({ thunder: 0.88, flame: 0.73, frost: 1.76, venom: 0.92, gust: 1.14, blast: 0.84 }),
    snipe: Object.freeze({ thunder: 1.26, flame: 0.73, frost: 1.32, venom: 0.75, gust: 1.06, blast: 1.04 }),
    pong: Object.freeze({ thunder: 1.09, flame: 1.04, venom: 0.93, blast: 0.95 }),
    twin: Object.freeze({ thunder: 0.95, flame: 0.82, venom: 0.94, gust: 1.14, blast: 1.21 }),
    needle: Object.freeze({ thunder: 0.96, flame: 0.62, frost: 1.54, venom: 0.64, gust: 1.75, blast: 0.97 }),
    lasso: Object.freeze({ thunder: 1.06, flame: 1.33, frost: 1.22, venom: 1.21, gust: 0.72, blast: 0.67 }),
    kite: Object.freeze({ thunder: 1.42, flame: 1.04, frost: 0.87, venom: 0.94, blast: 0.83 }),
    anvil: Object.freeze({ thunder: 0.91, flame: 0.88, gust: 1.22 }),
    cart: Object.freeze({ thunder: 1.43, flame: 0.93, frost: 0.76, venom: 0.89, gust: 0.82, blast: 1.35 }),
    gatling: Object.freeze({ thunder: 0.85, flame: 0.58, frost: 1.26, venom: 0.63, gust: 1.8 }),
    grenade: Object.freeze({ thunder: 1.42, flame: 0.84, frost: 0.73, venom: 0.85, blast: 1.34 }),
    ringshot: Object.freeze({ thunder: 0.84, flame: 0.68, frost: 1.11, venom: 0.86, gust: 1.8, blast: 0.9 }),
    scissors: Object.freeze({ thunder: 1.74, flame: 0.91, frost: 0.83, gust: 0.69, blast: 1.13 }),
    ballista: Object.freeze({ thunder: 1.31, flame: 0.77, venom: 0.86, gust: 1.14 }),
    pylon: Object.freeze({ flame: 0.77, frost: 1.49, venom: 0.82, gust: 1.08 }),
    spikes: Object.freeze({ thunder: 0.9, flame: 0.75, frost: 1.29, venom: 0.91, gust: 1.29 }),
    flamer: Object.freeze({ thunder: 0.86, flame: 0.74, frost: 1.21, venom: 0.78, gust: 1.74 }),
    lamp: Object.freeze({ thunder: 0.93, flame: 0.74, frost: 1.06, venom: 0.91, gust: 1.72, blast: 0.88 }),
  }),
  // 캐릭터 기본 무기의 모양이 커지는 몫(개수 · 크기). 함께 쓰는 무기는 EVO_SPEC이 맡는다
  extra: Object.freeze({
    split: Object.freeze({ pierce: 1, r: 1.3 }), silk: Object.freeze({ width: 1.6, big: 2.4, life: 1.6, cap: 1.5 }), blaze: Object.freeze({ max: 1 }), turret: Object.freeze({ max: 1, pierce: 1 }), totem: Object.freeze({ radius: 1.15 }), scarecrow: Object.freeze({ radius: 1.15 }),
  }),
});

// 누적 빛 문턱(레벨 2부터). 상한이 없다: 9분 판에 22~25번 오른다(v0.27은 6:40에 29번을 다 올리고 그 뒤가 비었다)
// v0.36 벌레가 두 배로 나오니(KIT_NIGHT.mothRate) 빛도 그만큼 는다. 8단계부터 값을 올려 오르는 빠르기를 그대로 둔다
const KIT_LIGHT_STEPS = [20, 34, 52, 71, 91, 112, 129, 145, 175, 207, 242, 280, 321, 365, 411, 460, 511, 566, 596, 625, 651, 677, 702, 728, 753];
const KIT_LIGHT_MORE = 24; // 표가 끝난 뒤 한 단계마다 늘어나는 값
export const KIT_LIGHT_LEVELS = Object.freeze((() => {
  const out = [];
  let sum = 0;
  for (let i = 0; i < 90; i++) {
    sum += i < KIT_LIGHT_STEPS.length ? KIT_LIGHT_STEPS[i] : KIT_LIGHT_STEPS[KIT_LIGHT_STEPS.length - 1] + KIT_LIGHT_MORE * (i - KIT_LIGHT_STEPS.length + 1);
    out.push(sum);
  }
  return out;
})());
export const KIT_FIRST_LIGHT_LEVELS = Object.freeze([3, ...KIT_LIGHT_LEVELS.slice(1)]); // 첫 판(튜토리얼)은 첫 등대에서 첫 창

// 카드 뽑기 무게(kitDraft.js)
export const KIT_OFFER = Object.freeze({
  weights: Object.freeze({ ownWeapon: 3.2, ownElement: 3.4, newWeapon: 2.4, newElement: 2.4, fused: 2, ownGear: 1.5, newGear: 1.2, ownVillage: 1.1, newVillage: 0.8 }),
  freshUntil: 4, // 이 창까지는
  freshEarly: 0.6, // 무기 카드가 새 무기일 몫(칸이 비어 있을 때)
  fresh: 0.34, // 그 뒤
  lead: 0.45, // 무기 · 속성 카드가 가장 많이 키운 것일 몫
  dryMax: 2, // 가장 많이 키운 것이 이만큼 안 나오면 다음 창에 꼭 나온다
  goldGain: 2, // 금빛 창 카드는 두 단계씩
  starPull: 0.15, // 대장간 ★마다 그 무기가 새 무기 카드로 나올 무게
});

// 속성을 품은 대장: 쓰러뜨리면 그 속성이 든 상자를 떨군다(색으로 보인다). 과수원 장면표의 대장 시각을 이것으로 바꾼다
export const KIT_ELITES = Object.freeze([
  Object.freeze({ at: 42, kinds: Object.freeze(['moth']) }),
  Object.freeze({ at: 90, kinds: Object.freeze(['moth']) }),
  Object.freeze({ at: 225, kinds: Object.freeze(['burr', 'moth']) }),
  Object.freeze({ at: 340, kinds: Object.freeze(['lump', 'burr']) }),
  Object.freeze({ at: 500, kinds: Object.freeze(['boar']) }),
]);

// 마을 아이템의 마지막 단계(v0.27까지는 금빛 진화였다). 켜면 cards.evolved[id]
export const KIT_TOP = Object.freeze({
  tailLantern: '줄 뒤를 노리는 적부터 태웁니다',
  echo: '폭발한 뒤 적을 등대로 빨아들입니다',
  knot: '떨어진 주민이 알아서 돌아옵니다',
});

// 느려짐(enemies.fieldSlow): 얼음 속성 · 모기향 연기
export const KIT_SLOW = Object.freeze({ chill: 0.55, coil: TOOL_SPEC.coil.slow });

// 막 보스가 1초에 깎이는 몫의 상한(damage.soakBoss). 진화한 무기 넷은 v0.27의 상한(5%)을 늘 채워 보스전이 20초 남짓으로 끝났다(봇 84판, v0.27은 40초쯤).
// stun = 기절한 장수풍뎅이는 이만큼 배로 받는다(전에는 상한이 없어 한 번 기절하면 8초 만에 끝나기도 했다)
// last = 마지막 보스의 몫: 기절과 등대 폭발이 더해져 막 보스보다 빨리 끝났다(봇 63판: 왕밤송이 41초 · 왕거미 39초 · 장수풍뎅이 27초)
// v0.37 각성한 무기 앞에서 막 보스가 18~19초, 마지막 보스가 31초에 끝났다(봇 36판). 몰아치고 피하고 다시 때리는 대목이 두세 번은 돌아야 보스로 남는다 → 36초 · 60초쯤
export const KIT_SOAK = Object.freeze({ perSec: 0.024, burst: 3, over: 0.1, stun: 2, last: 0.62 });

// 주워 쓰는 판의 밤: 시각에 따라 체력에 곱한다(difficulty.deepScale). v0.27의 EMBER_NIGHT(능력을 얻을 때마다 밤이 세진다) 자리다.
// 진화하는 순간 적도 함께 단단해지면 "진화했는데 약해진 것 같다"가 된다. 그래서 무엇을 얻었는지와 상관없이 시각으로만 오른다
//
// v0.36 떼의 벌레와 센 적을 나눈다(오너 테스트 #13 "진화해도 멋도맛도없다"). 전에는 둘이 같은 표로 단단해져서, 진화한 무기로 한 번 때려도
// 3막의 벌레가 거의 안 죽었다(봇 18판, 멀쩡한 벌레가 한 방에 죽은 몫: 1단계 7% · 2단계와 4단계 0%).
//   떼의 벌레(mothHp)  한 방에 쓸려 나간다. 대신 두세 배로 몰려온다(mothRate) → 휘두를 때마다 떼가 사라진다(60~90%)
//   센 적(hp · guests)  밤송이 · 거미 · 도깨비불 · 멧돼지 · 재덩이가 더 단단하고 더 자주 온다 → 난이도는 이쪽이 맡는다. 피할 것이 있는 적이다
const kitRows = rows => Object.freeze(rows.map(row => Object.freeze(row)));
export const KIT_NIGHT = Object.freeze({
  mothHp: kitRows([[0, 1], [90, 1], [200, 1.1], [270, 1], [330, 0.8], [440, 0.55], [540, 0.45]]),
  // v0.37 각성(KIT_AWAKE)으로 뒤 절반의 무기가 두세 배 세져, 전의 값(끝에 6배)으로는 봇이 36판을 모두 깼다
  hp: kitRows([[0, 1.3], [60, 1.8], [120, 3], [200, 5.4], [330, 10.4], [440, 15.8], [540, 20.5]]),
  bossHp: kitRows([[0, 1.7], [180, 3.1], [390, 5.2], [500, 7.6]]),
  mothRate: kitRows([[0, 1.1], [120, 1.3], [200, 1.8], [330, 2.6], [440, 3.2]]),
  guests: kitRows([[0, 1], [60, 1.25], [150, 1.6], [220, 2.1], [330, 2.6], [440, 2.9]]), // 센 적이 오는 간격을 나누고, 함께 있을 수 있는 수에 곱한다(director.updateBeats)
  // 단계(1~5)마다 곱하는 몫. 떼의 벌레는 STAGE_STEPS의 체력 배율 대신 이것만 받는다: 세 배로 단단해지면 3단계부터 진화한 무기를 맞고도 절반 넘게 서 있었다
  // (멀쩡한 벌레가 한 방에 죽은 몫: 1 · 2단계 85%, 3단계 43%, 4단계 30%). 어려워지는 몫은 피할 것이 있는 센 적이 더 자주 와서 맡는다
  step: Object.freeze({ mothHp: Object.freeze([1, 1.45, 1.8, 1.9, 2.1]), guests: Object.freeze([1, 1, 1.2, 1.3, 1.3]) }),
  // 마을마다 한 번 더 곱하는 몫({ mothRate, guests, mote }).
  village: Object.freeze({}),
});
export const kitVillage = (state, key) => (state.draft && KIT_NIGHT.village[state.night?.id]?.[key]) || 1;

// 기본 배율: v0.27의 INFUSION.baseScale(0.76) 자리. 무기 칸이 다섯이라 하나하나는 조금 낮춘다(봇으로 맞춘 값)
export const KIT_BASE = 0.8;

const kitFreeze = def => Object.freeze(def);
const kitW = (id, name, what, extra = {}) => kitFreeze({ id, cat: 'weapon', name, icon: id, max: KIT_WEAPON_MAX, what, chars: null, signature: null, ...extra });
// 단위 없는 길이(크기 · 거리 · 속도)는 처음 단계의 몇 %인지로 보인다: "크기 54 → 60"은 아무 뜻이 없다
const KIT_PCT = new Set(['크기', '범위', '폭발 범위', '거리', '속도', '줄 길이', '유인 범위']);
const kitStat = (key, label, values, unit = '', extra = {}) => kitFreeze({ key, label, values, unit, pct: KIT_PCT.has(label) && !unit, lower: label === '쿨타임', gain: null, ...extra });
const toolStat = (id, key, label, unit = '', extra = {}) => kitStat(key, label, TOOL_SPEC[id][key], unit, extra);

// 무기 목록. price = 대장간에서 사는 값(엽전). 없으면 처음부터 갖고 있다(v0.36 오너 테스트 #13 "무기언락자체도 돈으로 하는게 좋지않을까?"). what = 처음 얻을 때 카드 한 줄. stats = 단계마다 바뀌는 수치(카드 글이 여기서 나온다)
export const KIT_WEAPONS = Object.freeze([
  // ── 피오: 탄막 ── 첫 줄이 처음부터 드는 무기(네 칸에 세지 않는다)
  kitW('split', '탄환', '가까운 적을 자동으로 쏩니다', { chars: ['pio'], signature: 'pio', stats: [kitStat('shots', '탄환', PIO_WEAPONS.split.spread.map(list => list.length), '발'), kitStat('pierce', '관통', KIT_SPLIT_PIERCE, '번'), kitStat('damage', '피해', kitTuned('split', PIO_WEAPONS.split.damageScale.map(value => value * PLAYER.shotDamage))), kitStat('r', '크기', PIO_WEAPONS.split.r)] }),
  kitW('scatter', '산탄', '가까운 적에게 총알을 넓게 뿌립니다', { chars: ['pio'], stats: [toolStat('scatter', 'pellets', '총알', '발'), toolStat('scatter', 'damage', '피해'), toolStat('scatter', 'pierce', '관통', '번'), toolStat('scatter', 'range', '거리'), toolStat('scatter', 'every', '쿨타임', '초')] }),
  kitW('snipe', '저격', '가장 튼튼한 적을 노려 꿰뚫습니다', { chars: ['pio'], stats: [toolStat('snipe', 'shots', '연속', '발'), toolStat('snipe', 'damage', '피해'), toolStat('snipe', 'every', '쿨타임', '초')] }),
  kitW('gatling', '연발탄', '총알을 쉬지 않고 쏟아붓습니다', { chars: ['pio'], stats: [toolStat('gatling', 'burst', '총알', '발'), toolStat('gatling', 'pierce', '관통', '번'), toolStat('gatling', 'damage', '피해'), toolStat('gatling', 'every', '쿨타임', '초')] }),
  kitW('grenade', '유탄', '터지면 작은 탄이 튀어 또 터집니다', { chars: ['pio'], stats: [toolStat('grenade', 'count', '유탄', '발'), toolStat('grenade', 'bits', '작은 탄', '개'), toolStat('grenade', 'damage', '피해'), toolStat('grenade', 'r', '폭발 범위'), toolStat('grenade', 'every', '쿨타임', '초')] }),
  kitW('boomerang', '수리검', '던지면 적을 베고 돌아옵니다', { chars: ['pio'], stats: [toolStat('boomerang', 'count', '수리검', '개'), toolStat('boomerang', 'damage', '피해'), toolStat('boomerang', 'far', '거리'), toolStat('boomerang', 'every', '쿨타임', '초')] }),
  kitW('firefly', '추적탄', '적을 끝까지 쫓아가는 탄을 쏩니다', { chars: ['pio'], stats: [kitStat('count', '추적탄', KIT_FIREFLY.count, '발'), kitStat('damage', '피해', kitTuned('firefly', KIT_FIREFLY.damage)), kitStat('pierce', '관통', KIT_FIREFLY.pierce, '번'), kitStat('interval', '쿨타임', KIT_FIREFLY.interval, '초')] }),
  kitW('pong', '연쇄탄', '적에서 적으로 튕겨 다닙니다', { chars: ['pio'], price: 700, stats: [toolStat('pong', 'balls', '연쇄탄', '발'), toolStat('pong', 'bounces', '튕기는 횟수', '번'), toolStat('pong', 'damage', '피해'), toolStat('pong', 'every', '쿨타임', '초')] }),
  kitW('ringshot', '고리탄', '사방으로 한꺼번에 쏩니다', { chars: ['pio'], price: 900, stats: [toolStat('ringshot', 'rings', '연속', '번'), toolStat('ringshot', 'shots', '총알', '발'), toolStat('ringshot', 'damage', '피해'), toolStat('ringshot', 'every', '쿨타임', '초')] }),
  kitW('twin', '분신', '분신이 따라다니면서 같이 쏩니다', { chars: ['pio'], price: 1500, stats: [toolStat('twin', 'count', '분신', '명'), toolStat('twin', 'pierce', '관통', '번'), toolStat('twin', 'damage', '피해'), toolStat('twin', 'fire', '쿨타임', '초')] }),
  kitW('bubble', '중력구', '적을 한데 끌어당겼다가 터집니다', { chars: ['pio'], price: 1600, stats: [toolStat('bubble', 'count', '중력구', '개'), toolStat('bubble', 'damage', '피해'), toolStat('bubble', 'pop', '폭발 범위'), toolStat('bubble', 'every', '쿨타임', '초')] }),
  kitW('meteor', '운석', '적이 있는 곳에 운석이 떨어집니다', { chars: ['pio'], price: 2200, stats: [kitStat('count', '운석', KIT_METEOR.count, '개'), kitStat('radius', '폭발 범위', KIT_METEOR.radius), kitStat('interval', '쿨타임', KIT_METEOR.interval, '초')] }),
  // ── 다올: 근거리와 장판 ── 첫 두 줄이 처음부터 드는 무기
  kitW('silk', '실', '지나간 길에 적을 태우는 실이 남습니다', { chars: ['daol'], signature: 'daol', stats: [toolStat('silk', 'damage', '피해', '/초'), kitStat('life', '지속 시간', [0, 1, 2, 3, 4].map(i => THREAD.lifetime + DAOL_WEAPONS.silk.lifePerLevel * i), '초'), kitStat('width', '굵기', DAOL_WEAPONS.silk.width.map(v => Math.round(v * 100)), '%')] }),
  kitW('blaze', '장판', '적이 모인 곳에 장판을 깝니다', { chars: ['daol'], signature: 'daol', stats: [toolStat('blaze', 'count', '장판', '개'), toolStat('blaze', 'damage', '피해', '/초'), toolStat('blaze', 'r', '크기'), toolStat('blaze', 'every', '쿨타임', '초')] }),
  kitW('needle', '은침', '적을 꿰뚫고 지나간 자리에 실을 남깁니다', { chars: ['daol'], stats: [toolStat('needle', 'count', '은침', '개'), toolStat('needle', 'damage', '피해'), toolStat('needle', 'seam', '실 지속 시간', '초'), toolStat('needle', 'every', '쿨타임', '초')] }),
  kitW('lasso', '올가미', '적을 한데 모아 꽉 조입니다', { chars: ['daol'], stats: [toolStat('lasso', 'count', '올가미', '개'), toolStat('lasso', 'damage', '피해'), toolStat('lasso', 'r', '크기'), toolStat('lasso', 'every', '쿨타임', '초')] }),
  kitW('swatter', '대검', '큰 칼로 앞의 적을 한꺼번에 벱니다', { chars: ['daol'], stats: [toolStat('swatter', 'swings', '연속', '번'), toolStat('swatter', 'damage', '피해'), toolStat('swatter', 'radius', '거리'), toolStat('swatter', 'every', '쿨타임', '초')] }),
  kitW('scissors', '가위', '앞의 적을 두 날로 몰아 자릅니다', { chars: ['daol'], stats: [toolStat('scissors', 'snips', '연속', '번'), toolStat('scissors', 'damage', '피해'), toolStat('scissors', 'len', '거리'), toolStat('scissors', 'every', '쿨타임', '초')] }),
  kitW('coil', '수호진', '발밑의 진이 울릴 때마다 주변 적이 다칩니다', { chars: ['daol'], stats: [toolStat('coil', 'damage', '피해'), toolStat('coil', 'radius', '범위')] }),
  kitW('spray', '파동', '물결이 밀려가며 적을 밀어냅니다', { chars: ['daol'], price: 300, stats: [toolStat('spray', 'count', '파동', '번'), toolStat('spray', 'damage', '피해'), toolStat('spray', 'half', '크기'), toolStat('spray', 'every', '쿨타임', '초')] }),
  kitW('orbit', '위성', '내 주위를 돌면서 적을 때립니다', { chars: ['daol'], price: 500, stats: [kitStat('count', '위성', KIT_ORBIT.count, '개'), kitStat('damage', '피해', kitTuned('orbit', KIT_ORBIT.damage)), kitStat('hitR', '크기', KIT_ORBIT.hitR), kitStat('radius', '거리', KIT_ORBIT.radius)] }),
  kitW('gong', '포효', '울부짖어 주변 적을 밀어냅니다', { chars: ['daol'], price: 700, stats: [toolStat('gong', 'rings', '연속', '번'), toolStat('gong', 'damage', '피해'), toolStat('gong', 'radius', '범위'), toolStat('gong', 'every', '쿨타임', '초')] }),
  kitW('hoop', '칼바퀴', '걷는 쪽의 적에게 굴러가며 가릅니다', { chars: ['daol'], price: 900, stats: [toolStat('hoop', 'count', '칼바퀴', '개'), toolStat('hoop', 'damage', '피해'), toolStat('hoop', 'r', '크기'), toolStat('hoop', 'every', '쿨타임', '초')] }),
  kitW('kite', '송골매', '송골매가 날아다니며 적을 덮칩니다', { chars: ['daol'], price: 1000, stats: [toolStat('kite', 'count', '송골매', '마리'), toolStat('kite', 'damage', '피해'), toolStat('kite', 'len', '줄 길이'), toolStat('kite', 'r', '크기')] }),
  kitW('flail', '철퇴', '철퇴를 끌고 다닙니다. 빠를수록 세집니다', { chars: ['daol'], price: 1200, stats: [toolStat('flail', 'damage', '피해'), toolStat('flail', 'r', '크기')] }),
  // ── 도담: 설치 ── 첫 줄이 처음부터 드는 무기
  kitW('turret', '포탑', '포탑을 세웁니다. 멈춰 있으면 더 빠릅니다', { chars: ['dodam'], signature: 'dodam', stats: [kitStat('max', '최대', BUILDER.turret.max, '개'), kitStat('damage', '피해', kitTuned('turret', [0, 1, 2, 3, 4].map(() => BUILDER.turret.damage))), kitStat('shots', '한 번에', BUILDER.turret.shots, '발'), kitStat('pierce', '관통', KIT_SPLIT_PIERCE, '번'), kitStat('fire', '쿨타임', BUILDER.turret.fire, '초'), kitStat('life', '지속 시간', BUILDER.turret.life, '초')] }),
  kitW('totem', '토템', '불을 뿜는 토템을 세웁니다', { chars: ['dodam'], stats: [kitStat('max', '최대', BUILDER.totem.max, '개'), kitStat('damage', '피해', kitTuned('totem', [0, 1, 2, 3, 4].map(() => BUILDER.totem.damage))), kitStat('radius', '범위', BUILDER.totem.radius), kitStat('slow', '감속', BUILDER.totem.slow, '', { gain: '맞은 적이 느려짐' })] }),
  kitW('anvil', '투석기', '떼에 바위를 던지는 투석기를 세웁니다', { chars: ['dodam'], stats: [toolStat('anvil', 'max', '최대', '대'), toolStat('anvil', 'damage', '피해'), toolStat('anvil', 'r', '폭발 범위'), toolStat('anvil', 'fire', '쿨타임', '초')] }),
  kitW('ballista', '쇠뇌', '튼튼한 적을 노려 꿰뚫는 쇠뇌를 세웁니다', { chars: ['dodam'], stats: [toolStat('ballista', 'max', '최대', '대'), toolStat('ballista', 'damage', '피해'), toolStat('ballista', 'fire', '쿨타임', '초')] }),
  kitW('pylon', '벼락탑', '탑을 세웁니다. 탑 사이에 전기가 흐릅니다', { chars: ['dodam'], stats: [toolStat('pylon', 'max', '최대', '개'), toolStat('pylon', 'links', '맞는 적', '마리'), toolStat('pylon', 'damage', '피해'), toolStat('pylon', 'reach', '거리')] }),
  kitW('spikes', '목책', '떼 앞을 뾰족한 말뚝으로 막습니다', { chars: ['dodam'], stats: [toolStat('spikes', 'max', '최대', '개'), toolStat('spikes', 'stakes', '말뚝', '개'), toolStat('spikes', 'damage', '피해')] }),
  kitW('landmine', '지뢰', '지나간 자리에 지뢰를 놓습니다', { chars: ['dodam'], stats: [toolStat('landmine', 'damage', '피해'), toolStat('landmine', 'radius', '폭발 범위'), toolStat('landmine', 'max', '최대', '개'), toolStat('landmine', 'every', '쿨타임', '초')] }),
  kitW('top', '풍차', '적을 끌어당겨 베는 풍차를 세웁니다', { chars: ['dodam'], price: 400, stats: [toolStat('top', 'max', '최대', '개'), toolStat('top', 'damage', '피해'), toolStat('top', 'r', '크기')] }),
  kitW('scarecrow', '철갑병', '떼로 뛰어들어 적을 모은 뒤 폭발합니다', { chars: ['dodam'], price: 700, stats: [kitStat('max', '최대', BUILDER.scarecrow.max, '개'), kitStat('burstDamage', '폭발 피해', kitTuned('scarecrow', BUILDER.scarecrow.burstDamage.map(v => v * KIT_CROW.hit))), kitStat('taunt', '유인 범위', BUILDER.scarecrow.taunt.map((v, i) => Math.round(v * KIT_CROW.taunt[i]))), kitStat('hp', '체력', BUILDER.scarecrow.hp)] }),
  kitW('flamer', '화염통', '돌면서 불을 뿜는 통을 세웁니다', { chars: ['dodam'], price: 900, stats: [toolStat('flamer', 'max', '최대', '개'), toolStat('flamer', 'damage', '피해'), toolStat('flamer', 'range', '거리')] }),
  kitW('lamp', '탐조등', '빛줄기가 도는 작은 등대를 세웁니다', { chars: ['dodam'], price: 1200, stats: [toolStat('lamp', 'max', '최대', '개'), toolStat('lamp', 'damage', '피해'), toolStat('lamp', 'len', '거리'), toolStat('lamp', 'spin', '속도')] }),
  kitW('cart', '충차', '쇠머리 충차가 적을 밀고 나갑니다', { chars: ['dodam'], price: 1500, stats: [toolStat('cart', 'count', '충차', '대'), toolStat('cart', 'damage', '피해'), toolStat('cart', 'run', '거리'), toolStat('cart', 'every', '쿨타임', '초')] }),
]);
export const KIT_WEAPON_BY_ID = Object.freeze(Object.fromEntries(KIT_WEAPONS.map(item => [item.id, item])));
// 사야 나오는 무기, 싼 것부터. 판에서 무기 상자로 만나면 그 판에 바로 써 보고 반값에 살 수 있다(growth.weaponPrice)
export const KIT_SALE = Object.freeze(KIT_WEAPONS.filter(item => item.price).sort((a, b) => a.price - b.price).map(item => item.id));
// 전설(3막 보스가 떨구는 봉인 상자. 대장간에서 엽전으로 푼다)
export const KIT_LEGENDS = Object.freeze({ pio: 'milkyway', daol: 'moonHalo', dodam: 'fireTower' });
// 대장간 목록: 처음부터 드는 무기 → 나머지 → 전설
export const kitForgeIds = char => [
  ...KIT_WEAPONS.filter(item => item.signature === char).map(item => item.id),
  ...KIT_WEAPONS.filter(item => item.chars.includes(char) && item.signature !== char).map(item => item.id),
  KIT_LEGENDS[char],
];

const kitE = (id, name, pre, color, dark, what, fused, stats) => kitFreeze({ id, cat: 'element', name, pre, icon: `el-${id}`, max: KIT_ELEMENT_MAX, color, dark, what, fused, stats });
const soloStat = (id, key, label, unit = '') => kitStat(key, label, ELEMENT_SPEC[id].solo[key], unit);
// 속성: what = 혼자 있을 때, fused = 무기와 합쳤을 때, pre = 진화한 무기 이름 앞에 붙는 말(벼락 토네이도)
export const KIT_ELEMENTS = Object.freeze([
  kitE('thunder', '번개', '벼락', '#ffe95c', '#a8761a', '가까운 적에게 벼락이 떨어집니다', '맞은 적이 감전되고 옆으로 벼락이 튑니다', [soloStat('thunder', 'count', '벼락', '번'), soloStat('thunder', 'every', '쿨타임', '초')]),
  kitE('flame', '화염', '화염', '#ff8a3c', '#a03a10', '적이 모인 곳에 불이 납니다', '맞은 적이 불타고, 쓰러지면 터져 번집니다', [soloStat('flame', 'r', '범위'), soloStat('flame', 'life', '지속 시간', '초')]),
  kitE('frost', '얼음', '얼음', '#8fe3ff', '#2a6f9a', '주변 적을 느리게 하고 가끔 얼립니다', '맞으면 통째로 얼고, 한 번 더 치면 깨집니다', [soloStat('frost', 'r', '범위'), soloStat('frost', 'freeze', '빙결', '초'), soloStat('frost', 'every', '쿨타임', '초')]),
  kitE('venom', '독', '맹독', '#a6e84f', '#4a7a1c', '지나간 자리에 독을 남깁니다', '맞은 적이 독에 녹습니다. 보스에게 강합니다', [soloStat('venom', 'r', '범위'), soloStat('venom', 'life', '지속 시간', '초')]),
  kitE('gust', '바람', '돌풍', '#d6fff0', '#3f8f7c', '회오리가 적을 빨아들입니다', '맞은 적이 멀리 날아가 적들을 들이받습니다', [soloStat('gust', 'count', '회오리', '개'), soloStat('gust', 'r', '크기')]),
  kitE('blast', '폭발', '폭발', '#bb8cff', '#5b3aa8', '적이 모인 곳에 폭탄을 던집니다', '맞은 적이 잠시 뒤 줄줄이 터집니다', [soloStat('blast', 'count', '폭탄', '개'), soloStat('blast', 'r', '폭발 범위'), soloStat('blast', 'every', '쿨타임', '초')]),
]);
export const KIT_ELEMENT_BY_ID = Object.freeze(Object.fromEntries(KIT_ELEMENTS.map(item => [item.id, item])));

// v0.31 진화하면 다른 것이 된다(팽이 → 토네이도). "번개 왕팽이"는 아무리 봐도 팽이에 번개를 입힌 것이다(오너 테스트 #10).
// v0.33 그 이름 앞에 속성마다 정해진 말이 붙는다: 벼락 토네이도 · 얼음 토네이도(오너 메모 #12 "속성이 다르면 수식어를 다르게"). 하는 일도 다르다(EL_MOLD · trait).
// what = 카드 · 가방의 한 줄. show = 아직 진화하지 않은 무기 카드에 미리 보이는 그림의 속성(든 속성이 있으면 그것). form = 옛 진화 움직임을 함께 켜는 표시. 나머지는 EVO_SPEC
const kitEvo = (name, what, show, form = null, names = null) => kitFreeze({ name, what, show, form, names });
export const KIT_EVOLVED = Object.freeze({
  swatter: kitEvo('일섬', '한 칼에 가르고, 그 줄이 터집니다', 'thunder'),
  coil: kitEvo('용', '용이 떼를 누비며 숨결을 뿜습니다', 'flame', null, kitFreeze({ thunder: '뇌룡', flame: '화룡', frost: '빙룡', venom: '독룡', gust: '풍룡', blast: '폭룡' })),
  spray: kitEvo('해일', '큰 물결이 적을 모두 쓸어 갑니다', 'frost'),
  top: kitEvo('태풍', '적을 빨아들여 하늘로 띄웁니다', 'gust', null, kitFreeze({ gust: '초강력 태풍' })),
  boomerang: kitEvo('월광', '큰 초승달 칼날이 떼를 벱니다', 'thunder'),
  hoop: kitEvo('천검', '칼 열두 자루가 돌다가 뻗어 나갑니다', 'thunder'),
  flail: kitEvo('천벌', '큰 망치가 떨어집니다. 경험치 2배', 'flame'),
  gong: kitEvo('백호', '적을 모두 멈춰 세우고 할큅니다', 'frost'),
  bubble: kitEvo('블랙홀', '떼를 삼켰다가 크게 터집니다', 'venom'),
  landmine: kitEvo('화산', '걸어간 길에서 용암이 터집니다', 'flame'),
  firefly: kitEvo('신기전', '불화살이 비처럼 쏟아집니다', 'blast'),
  orbit: kitEvo('행성', '행성 두 개가 돌며 적을 밀어냅니다', 'flame'),
  meteor: kitEvo('혜성', '혜성이 떨어져 떼를 날려 버립니다', 'frost'),
  split: kitEvo('섬광포', '굵은 빛줄기로 적을 훑습니다', 'thunder', 'b'),
  scatter: kitEvo('초신성', '빛을 모았다가 사방으로 터집니다', 'flame'),
  snipe: kitEvo('빛의 창', '창 다섯 개가 적에게 날아갑니다', 'thunder'),
  pong: kitEvo('성좌', '별 사이로 빛이 달리며 터집니다', 'blast'),
  twin: kitEvo('수호신', '거대한 수호신이 칼을 휘두릅니다', 'thunder'),
  silk: kitEvo('오로라', '오로라가 실을 타고 적을 태웁니다', 'gust'),
  blaze: kitEvo('연꽃', '떼 밑에서 큰 연꽃이 피며 터집니다', 'blast'),
  needle: kitEvo('만천화우', '침이 비처럼 쏟아져 함께 터집니다', 'frost'),
  lasso: kitEvo('천라지망', '그물이 덮어 꼼짝 못 하게 조입니다', 'venom'),
  kite: kitEvo('봉황', '적을 덮치고 깃털을 떨어뜨립니다', 'flame'),
  turret: kitEvo('공성포', '적이 모인 곳에 큰 포탄을 쏩니다', 'flame', 'b'),
  totem: kitEvo('대장군', '주변 적을 끌어당겨 태웁니다', 'gust', 'b'),
  scarecrow: kitEvo('거신', '쇠 거인이 걸어 다니며 밟습니다', 'thunder', 'b'),
  anvil: kitEvo('태산', '하늘에서 산이 떨어집니다', 'gust'),
  cart: kitEvo('철마', '철길이 깔리고 기차가 지나갑니다', 'flame'),
  gatling: kitEvo('탄막', '빛탄이 소용돌이치며 사방을 채웁니다', 'thunder'),
  ringshot: kitEvo('일식', '검은 해가 떠 빛 고리를 퍼뜨립니다', 'blast'),
  grenade: kitEvo('융단폭격', '폭탄이 줄지어 떨어지며 터집니다', 'flame'),
  scissors: kitEvo('단죄', '하늘에서 큰 가위가 내려와 자릅니다', 'frost'),
  ballista: kitEvo('천궁', '화면을 가르는 큰 화살을 쏩니다', 'thunder'),
  pylon: kitEvo('뇌옥', '떼를 벼락 감옥에 가둡니다', 'thunder'),
  spikes: kitEvo('철옹성', '쇠벽이 솟고 창이 사방으로 뻗습니다', 'blast'),
  flamer: kitEvo('용광로', '용광로가 솟아 쇳물을 뿜습니다', 'flame'),
  lamp: kitEvo('백야', '빛줄기가 돌다가 하얗게 터집니다', 'frost'),
});

// 피해 원인 → 무기 id(damage.js가 무기별 피해를 세고, 진화한 무기의 속성을 부른다). 속성 자신의 피해(el-…)는 여기 없다: 되풀이해 물리지 않는다
export const KIT_CAUSE_WEAPON = Object.freeze({
  shot: 'split', star: 'split', pillar: 'split',
  firefly: 'firefly', fireflyBurst: 'firefly',
  orbit: 'orbit', halo: 'orbit',
  meteor: 'meteor', crater: 'meteor',
  burn: 'silk', starWrap: 'silk',
  loop: 'blaze', ember: 'blaze', emberPool: 'blaze', firePillar: 'blaze', ring: 'blaze',
  turret: 'turret', phoenix: 'turret', shell: 'turret',
  totem: 'totem',
  scarecrow: 'scarecrow', stomp: 'scarecrow',
  milkyway: 'milkyway', milkyDust: 'milkyway', moonHalo: 'moonHalo', fireTower: 'fireTower',
  swatter: 'swatter', coil: 'coil', dragon: 'coil', breath: 'coil', spray: 'spray', top: 'top', storm: 'top', boomerang: 'boomerang', hoop: 'hoop', flail: 'flail', gong: 'gong', bubble: 'bubble', hole: 'bubble', landmine: 'landmine',
  silk: 'silk', veil: 'silk', flare: 'silk', field: 'blaze', petal: 'blaze', needle: 'needle', stitch: 'needle', lasso: 'lasso', kite: 'kite', kiteLine: 'kite',
  scatter: 'scatter', snipe: 'snipe', pong: 'pong', twin: 'twin', anvil: 'anvil', cart: 'cart',
  gatling: 'gatling', ringshot: 'ringshot', grenade: 'grenade', scissors: 'scissors', ballista: 'ballista', pylon: 'pylon', spikes: 'spikes', flamer: 'flamer', lamp: 'lamp',
});

// ── 도우미(상태를 읽기만 한다) ──
export function createDraft(options) {
  if (!options) return null;
  return {
    open: Array.isArray(options.open) ? [...options.open] : null, // 카드에 나오는 무기(null = 모두)
    evoMax: options.evoMax > 0 ? options.evoMax : Infinity, // 이 판에 진화할 수 있는 수(v0.36, 저장에서는 META.evo). 적지 않으면 제한이 없다
    avoid: Array.isArray(options.avoid) ? [...options.avoid] : [], // 지난 판 첫 창에 나온 것(첫 창에서 뒤로 미룬다)
    start: true, // 첫 무기 고르기가 밀려 있다
    windows: 0, // 레벨업 창 수
    fused: {}, // 무기 id → { el, t, plus(진화한 뒤 더 올린 단계) }
    fusions: [], // 진화한 순서 [{ weapon, el, t }]
    fusing: null, // 진화 연출 { weapon, el, t0 }
    waking: [], // 각성할 무기 id: 카드 창이 닫히면 fuse.js가 차례로 터뜨린다
    dry: { weapon: 0, element: 0 }, // 가장 많이 키운 무기 · 속성이 안 나온 창 수(운이 나쁠 때 채워 준다)
    hits: [], // 진화한 무기가 맞힌 것(damage.js가 넣고 elements.js가 비운다)
    readyAt: null, // 진화가 준비된 시각(HUD "등대에서 진화")
    want: false, // 준비된 채 등대 원에 들어왔다(진화 창이 열릴 때까지 기억한다)
    skip: false, // "나중에"를 눌렀다(원 밖으로 나가면 풀린다)
    startOffer: [], // 첫 창에 나온 무기 id(다음 판에서 뒤로 미룬다)
    finish: {}, // 대장간 ★5 무기로 잡은 수(finisher.js: 다 차면 필살)
    fullTold: false, // 진화를 다 썼다고 알렸나(한 판에 한 번)
  };
}

export const kitDef = id => KIT_WEAPON_BY_ID[id] || KIT_ELEMENT_BY_ID[id] || null;
export const isElement = id => Boolean(KIT_ELEMENT_BY_ID[id]);
export function fusedEl(state, weaponId) {
  const item = state.draft && state.draft.fused[weaponId];
  return item ? item.el : null;
}
// 진화한 뒤 더 올린 단계 수(owned는 5에서 멈춘다: 단계 표를 읽는 옛 코드가 넘친 칸을 읽지 않게)
export function fusePlus(state, weaponId) {
  const item = state.draft && state.draft.fused[weaponId];
  return item ? item.plus : 0;
}
// 진화한 무기가 각성했나(KIT_AWAKE)
export const isAwake = (state, weaponId) => fusePlus(state, weaponId) >= KIT_AWAKE.at;
// 진화한 무기의 덧붙는 모양(없으면 fallback). key = count · radius · r …
export function fuseExtra(state, weaponId, key, fallback) {
  if (!fusedEl(state, weaponId)) return fallback;
  const extra = FUSE_SPEC.extra[weaponId];
  return extra && extra[key] !== undefined ? extra[key] : fallback;
}
// 무기 한 방 배율(items.weaponPower가 곱한다)
export function draftPower(state, weaponId) {
  const sign = KIT_SIGN[weaponId];
  const tune = (KIT_TUNE[weaponId] || 1) * (sign ? sign[Math.max(1, Math.min(5, state.cards.owned[weaponId] || 1)) - 1] : 1);
  if (!fusedEl(state, weaponId)) return tune;
  const form = FUSE_SPEC.pairPower[weaponId] && FUSE_SPEC.pairPower[weaponId][fusedEl(state, weaponId)];
  const rise = (isAwake(state, weaponId) && EVO_AWAKE[weaponId].power) || 1;
  return tune * rise * (form || 1) * (FUSE_SPEC.power[weaponId] || 1.5) * (1 + FUSE_SPEC.perLevel * fusePlus(state, weaponId));
}
// 도담의 망치: 포탑의 무기 배율(items.weaponPower)에 곱하는 몫. 포탑 몫을 빼고 망치 몫을 넣는다
export function hammerShare(state) {
  const level = Math.max(1, Math.min(5, state.cards.owned.turret || 1));
  const fused = fusedEl(state, 'turret') ? KIT_HAMMER.fused * (1 + FUSE_SPEC.perLevel * fusePlus(state, 'turret')) : 1;
  return (KIT_TUNE.turret * KIT_HAMMER.power[level - 1] * fused) / draftPower(state, 'turret');
}
// 가진 속성 [{ id, level }](칸 순서 = 목록 순서)
export function ownedElements(state) {
  const owned = state.cards.owned;
  return KIT_ELEMENTS.filter(item => (owned[item.id] || 0) > 0).map(item => ({ id: item.id, level: owned[item.id] }));
}
// 이 캐릭터에게 나오는 무기인가(기본 무기 포함)
export const kitFor = (item, char) => item.chars.includes(char);
export function kitOpen(state, id) {
  const def = KIT_WEAPON_BY_ID[id];
  if (!def || !state.draft) return false;
  if (def.signature) return true;
  return !state.draft.open || state.draft.open.includes(id);
}
// 앞으로 더 진화할 수 있는 수. 0이면 새 속성도 진화 예고도 나오지 않는다
export const evoLeft = state => (state.draft ? Math.max(0, state.draft.evoMax - state.draft.fusions.length) : 0);
// 지금 열린 무기 칸: 막이 하나 끝날 때마다(보스를 쓰러뜨릴 때마다) 하나씩 는다
export const kitSlots = state => Math.min(KIT_WEAPON_SLOTS, KIT_SLOT_FROM + Math.max(0, (state.act || 1) - 1));
// 네 칸에 든 무기 수(기본 무기와 전설 시험 칸은 세지 않는다)
export function draftWeaponCount(state, char) {
  const owned = state.cards.owned;
  let n = 0;
  const trial = state.trial ? state.trial.weapon : null; // 봉인 상자에서 바로 얻은 무기는 칸을 쓰지 않는다
  for (const item of KIT_WEAPONS) if (item.signature !== char && item.id !== trial && kitFor(item, char) && (owned[item.id] || 0) > 0) n++;
  return n;
}
// 무기 이름: 진화하면 새 이름(벼락 토네이도)
export function kitName(state, id) {
  const def = kitDef(id);
  if (!def) return id;
  const el = state ? fusedEl(state, id) : null;
  return el ? fusedName(id, el) : def.name;
}
// 속성을 모르면(아직 안 가졌으면) 수식어 없이
export const fusedName = (weaponId, el = null) => {
  const { name, names } = KIT_EVOLVED[weaponId];
  return el ? (names && names[el]) || `${KIT_ELEMENT_BY_ID[el].pre} ${name}` : name;
};

// 진화 카드의 숫자(오너 테스트 #8 "진화했는데 약해진 것 같다"): 아예 다른 무기라 한 방끼리는 견줄 수 없다. 재어 본 배수 하나만 적는다
export const fuseGain = (weaponId, plus = 0) => `공격력 ${Math.round(FUSE_SPEC.times[weaponId] * (1 + FUSE_SPEC.perLevel * plus) * 10) / 10}배`;
// 진화하면 무엇이 되나: 무기 카드와 가방이 그림과 이름으로 미리 보인다(오너 테스트 #10 "이거 진화해서 쓰고 싶다")
export function kitInto(state, weaponId) {
  if (!KIT_EVOLVED[weaponId] || fusedEl(state, weaponId) || !evoLeft(state)) return null;
  const [own] = ownedElements(state).sort((a, b) => b.level - a.level);
  return { weapon: weaponId, name: fusedName(weaponId, own ? own.id : null), el: own ? own.id : KIT_EVOLVED[weaponId].show };
}

// 단계 카드 한 줄: 나아지는 수치만 "부메랑 1 → 2개 · 피해 22 → 26"(크기는 "크기 +11%")
const kitAt = (stat, level) => stat.values[Math.min(stat.values.length, level) - 1];
const kitShow = value => (value >= 10 ? Math.round(value) : value); // 10이 넘으면 소수점은 읽기만 어렵다
export function kitLine(def, level, was = level - 1) {
  if (was < 1) return def.what;
  const parts = [];
  for (const stat of def.stats) {
    const from = kitAt(stat, was);
    const to = kitAt(stat, level);
    if (from === to || (stat.lower ? to > from : to < from)) continue;
    if (stat.gain) parts.push(stat.gain);
    else if (stat.pct) parts.push(`${stat.label} +${Math.round((to / from - 1) * 100)}%`);
    else parts.push(from === 0 ? `${stat.label} ${kitShow(to)}${stat.unit}` : `${stat.label} ${kitShow(from)} → ${kitShow(to)}${stat.unit}`);
  }
  return parts.slice(0, 2).join(' · '); // 카드 한 줄: 앞에서부터 두 가지(목록이 중요한 것부터다)
}
// 지금 단계의 수치 줄(가방 · 정보 창)
export function kitNow(def, level) {
  if (level < 1) return '';
  const parts = [];
  for (const stat of def.stats) {
    const value = kitAt(stat, level);
    if (!value) continue;
    if (stat.gain) parts.push(stat.gain);
    else if (stat.pct) {
      if (level > 1) parts.push(`${stat.label} ${Math.round((value / stat.values[0]) * 100)}%`);
    } else parts.push(`${stat.label} ${kitShow(value)}${stat.unit}`);
  }
  return parts.join(' · ');
}

// 처음부터 갖고 있는 무기 + 산 무기 id(기본 무기는 언제나 있으니 뺀다). 판 옵션 draft.open
export function kitOpenIds(bought = []) {
  return KIT_WEAPONS.filter(item => !item.signature && (!item.price || bought.includes(item.id))).map(item => item.id);
}
