// DOM 화면: 시작(마을 + 캐릭터 고르기), HUD, 등불 카드(보통·금빛), 상자 열림, 멈춤(가방·설정), 도감, 결과.
// 판 중 원칙: 화면 중앙에 패널 없음(v0.20 카드 창은 아래쪽, HUD 첫 두 줄과 위쪽 판은 늘 보인다), 글자 요소는 적게, 판 중 버튼은 멈춤과 가방 줄 둘.
// HUD 세 줄: [하트 · 줄 칩 · 멈춤] / [레벨(빛) · 등대 불빛 · 새벽 바] / [가방 줄 · 우두머리]. 그 아래 중간 보스·보스 막대, 힌트 띠.
// 잠깐 뜨는 이름표(밤 이름·보스 이름)와 물결 띠는 힌트 띠를 빌려 쓰고, 힌트·배너가 오면 물러난다.
// HUD는 값이 바뀔 때만 DOM을 고쳐 매 프레임 비용을 줄인다.
import { windowsLit, NAMED_NAMES, formatTime, roadNext, stepOpen, stepUnlocked } from '../save.js';
import { uiOpenStory, uiStoryBook, uiStoryBookPaint, uiStoryPick } from './story.js';
import { UI_STORY_LABEL } from './storyText.js';
import { EVENTS, TIMELINE, NIGHTS, ROAD, START_SHOP } from '../core/config.js';
import { ITEM_BY_ID, evolutionOf } from '../core/items.js';
import { KIT_ELEMENTS, KIT_WEAPONS, KIT_WEAPON_BY_ID } from '../core/kit.js';
import { GROWTH_COPY } from '../core/growthCopy.js';
import { affordableCount, runHistory, startShopList, startCartCost, startCartFit } from '../growth.js';
import { icon, HEART, HEART_EMPTY, UI_SCARF, UI_EYES, UI_EVENT_ICON, UI_NIGHT_ICON, UI_BOSS_ICON, UI_NIGHT_BOSS, UI_LIFT_ICON, faceSvg, uiCharFace } from './icons.js';
import { cdxPicture } from '../render/codexArt.js';
import { ptStand, ptStandBox } from '../render/portraitArt.js';
import { ttLogo, ttMount } from './titleArt.js';
import { uiBannerModel, uiActBannerModel, UI_ACT_BANNER_MS } from './banner.js';
import { uiBossCardMarkup, uiEmberAlert } from './bossCard.js';
import { createGuideBand } from './guideBand.js';
import { bossTitle } from '../core/bossSpecial.js';
import { uiEmberMarkup, uiEmberPlay } from './emberCards.js';
import { uvHudUpdate, uvRouteMarkup, uvTurtleMarkup } from './voyageHud.js';
import { uiFormMarkup, uiFormTitle } from './formCards.js';
import { uiFuseBadge, uiKitAria, uiKitIcon, uiKitMarkup, uiKitPlay, uiKitText, uiKitWindow } from './kitCards.js';
import { uiKitBagKey, uiKitBagView, uiKitCodexFusions, uiKitCodexItems, uiKitFind, uiKitGainText, uiKitItemInfo, uiKitOn, uiKitStrip } from './kitBag.js';
import { uiCount, uiCountShort, uiEsc, uiGx, uiCatOf, uiCardMarkup, uiBagKey, uiBagStripModel, uiBagView, uiChestMarkup, uiCodexView, uiFill, uiIconOr, uiShardIcon, uiIsLegend, UI_ELITE_NAMES } from './bag.js';
import { uiResultMarkup, uiCharTiles, uiStartBlock, uiCodexRow, uiLastChar, uiCharById, uiSummaryChar, uiVillageView, UI_SHARD_START, UI_SHARD_STEP, UI_COPY_LABEL, uiCopyButton, uiCopyArea } from './result.js';
import { uiStepIntroHtml } from './stepIntro.js';
import { uiNodeName, uiStageOpen, uiStepVillage, uiStepOf, uiStepName, uiStepRule, uiStepPenalty, uiStepHard, uiStepHeal, uiStepMob, UI_STEP_ICON, uiAchieveBtn, uiAchieveView, uiCharSheet } from './meta.js';
import { uiStartShopRow, uiStartShopBody } from './startShop.js';
import { uiVillageMount } from './village.js';
import { uiArenaGroup, uiArenaMount } from './arena.js';
// v0.22 판 기록 · 설명서 · 아이콘 설명 · 글(작가 v22 묶음, 없으면 자리 표시)
import { uiRecordsView, uiRecordSummary, uiShortLog } from './records.js';
import { uiManualView } from './manual.js';
import { uiItemInfo, uiFindBagItem, uiTrialItem } from './itemInfo.js';
import { uiV22Text } from './v22copy.js';
// v0.22 판 기록 데이터: Core-M 계약(§12.6 runHistory) 임시 대체. 병합 때 '../growth.js'로 바꾼다(PM)
import { uiIntroMarkup } from './intro.js';
import { xsMount } from './introArt.js';
import { rvMount } from './resultArt.js';
import { AUDIO_CHEST } from '../audio/audio.js';
// v0.23 「친절한 밤」: 처음 보는 것 카드(한 표: meetCards.js, 도감과 같은 글) · 판 기록 복사를 나중에도(runLog.js)
import { uiMeetCard, uiMeetMarkup } from './meetCards.js';
import { uiRunLogFromHistory, uiRunLogText } from './runLog.js';
import { vnBossName, vnGate } from './villageNames.js';

const UI_VILLAGE_ORDER = ['bori', 'dodam', 'rang', 'nuri', 'neoul'];
// 팁 줄 화자 이름(사건 진행자의 "랑: …" 접두어가 없을 때 쓴다). v0.21 대장장이 모루(작가 §1.4)
const UI_SPEAKER_NAMES = { bori: '보리', dodam: '도담', rang: '랑', nuri: '누리', neoul: '너울', moru: '모루', pio: '피오', daol: '다올' };
// v0.21 주인공 목소리(core metaSay · 일어서기: 말하는 사람 = 캐릭터 id)는 시작 화면과 같은 캐릭터 얼굴로(도담은 마을 얼굴 그대로)
const UI_HERO_FACE = { pio: 'pio', daol: 'weaver' };
const uiSpeakerFace = id => (UI_HERO_FACE[id] ? uiCharFace(UI_HERO_FACE[id]) : faceSvg(id));
// 경고 띠에 띄운 말은 그동안(과 카드 창 · 멈춤으로 판 시간이 멈춘 사이) 힌트 줄에 다시 띄우지 않는다(코어 안내 줄과 같은 말이 두 번 보이지 않게)
const UI_HINT_QUIET_MS = 15000;
const UI_WAIT_NOTES = 2;
// 마을에 돌아온 주민의 한 마디 / 아직 못 만난 주민이 있는 곳(다음 판의 작은 목표)
// v0.29 시작 화면에 서는 자리 [가로 %, 한 걸음 뒤]: 넷일 때 · 너울까지 다섯일 때
const UI_STAND_SPOT = [
  { bori: [8, 0], rang: [22, 1], dodam: [81, 1], nuri: [94, 0] },
  { bori: [6, 0], neoul: [20, 1], dodam: [77, 1], rang: [87, 0], nuri: [97, 0] },
];
const UI_REMARKS = {
  bori: ['어젯밤엔 정말 고마웠다.', '과수원 길가'],
  dodam: ['등대에 대포 달아 놨다.', '과수원 동쪽'],
  rang: ['북 치면서 기다릴게!', '과수원 서쪽'],
  nuri: ['이번엔 안 잡혀갈게!', '장수풍뎅이 등 위'],
  neoul: ['또 놀러 오세요!', '갯마을 뱃사공'],
};
// 경고 띠(물결 예고·우두머리·중간 보스·보스 예고·등대 위험): 힌트 띠 자리에 짧게 한 줄. 문장은 작가 문서(afterlight-v019-new-copy.md) 그대로.
// 물결 예고는 예고가 끝날 때까지 깜빡이고, 나머지는 잠깐 떴다가 물러난다. tone: danger(빨강) · info(청록) · plain(보통)
// v0.27 보스 예고 띠: 이름과 까닭은 등장 연출의 이름 카드(bossCard.js)가 말하므로 여기서는 온다는 것만
const UI_BOSS_NEAR = '보스 등장!';
const UI_WAVE_NAME = '나방 떼가 몰려옵니다!';
const UI_WAVE_BIG = '몬스터 떼가 몰려옵니다!'; // 여러 종류가 한꺼번에(kind mixed)
const UI_WAVE_TONE = { ring: 'danger', surge: 'info', stream: 'danger', mixed: 'danger' };
const UI_ALERT_MS = 2200;
// v0.40 띠 하나가 적어도 떠 있는 시간. 보스를 잡으면 불씨 · 목표 · 상자 띠가 한순간에 겹쳐 "등대 불을 되찾았습니다!"가 0.1초 만에 바뀌었다.
// 그동안 온 띠는 줄을 서고(셋까지), 위험 띠만 바로 뜬다(밀려난 띠는 그 뒤에 다시)
const UI_ALERT_MIN_MS = 1300;
// v0.20 결과 연출 시각(초): 도장이 종이에 닿는 순간(style.css stamp-in 0.32초 + 0.62초의 55%), 새 도전 과제 띠가 뜨는 순간(.achv-new)
const UI_STAMP_HIT = 0.66;
const UI_ACHV_SHOW = 1.3;
// 새벽 바 표식 그림(hud.marks의 kind)
const UI_MARK_ICON = { wave: 'moth', elite: 'crown', midboss: 'burr' };
// v0.21 봉인 상자 그림(그림 팀 'seal'이 오면 그것, 아직이면 상자) · 무기 그림 · 무기 이름(전설은 작가 글)
const uiSealSvg = () => uiIconOr('seal', 'chest');
// v0.28 그린 아이콘 · 새 무기 이름(core/kit.js)이 먼저다
const uiWeaponSvg = id => uiKitIcon({ ...(ITEM_BY_ID[id] || {}), id, icon: id, cat: 'weapon' });
const uiWeaponName = id => (KIT_WEAPON_BY_ID[id] && KIT_WEAPON_BY_ID[id].name) || (ITEM_BY_ID[id] && ITEM_BY_ID[id].name) || (GROWTH_COPY.legends[id] && GROWTH_COPY.legends[id].name) || '';
// 사건 → 경고 띠(main.js route()가 ui.handleEvent(event)로 넘긴다). 물결 예고는 HUD(hud.wave)만으로도 뜬다.
// v0.21 캐릭터별 봉인 줄: 그 판 캐릭터 줄이 있으면 그것, 없으면 기본(안내) 줄(작가 §0)
const uiSealLine = (kind, char, vars = {}) => uiFill((GROWTH_COPY.seal.by[char] && GROWTH_COPY.seal.by[char][kind]) || GROWTH_COPY.seal[kind] || '', vars);
// v0.28(오너 테스트 #8): 띠의 수를 줄이고 두 번째 줄을 없앴다. v0.30(오너 테스트 #9): 이름만 덩그러니 띄우던 것을 보통 게임 알림처럼
// "보스 등장!", "나방 떼가 몰려옵니다!"로 쓴다.
// 눈으로 바로 보이는 일(대장 처치 · 보스 처치 · 보스 2단계 · 부활)은 띠를 띄우지 않는다: 상자 · 불 조각 · 화면 연출이 말한다
// 황금 상자 안에서 돌아갈 그림: 무기와 속성
const UI_KIT_REEL = [...KIT_WEAPONS, ...KIT_ELEMENTS];
const uiEventAlert = (event, ctx = {}) => {
  const char = ctx.char || 'pio';
  const at = `${Math.round(event.x || 0)}:${Math.round(event.y || 0)}`;
  switch (event.type) {
    // 무기 상자: 떨어짐 · 맡김(무기 이름) · 빼앗김
    case 'sealDrop': return { key: `sealDrop:${event.weapon || ''}:${at}`, text: event.legend ? GROWTH_COPY.seal.dropLegend : uiSealLine('drop', char), tone: 'gold', svg: uiSealSvg(), ms: 2600 };
    case 'sealBanked': return { key: `sealBanked:${event.weapon || ''}`, text: event.legend ? uiSealLine('bankedLegend', char) : uiSealLine('banked', char, { weapon: uiWeaponName(event.weapon) }), tone: 'gold', svg: event.weapon ? uiWeaponSvg(event.weapon) : uiSealSvg(), ms: 3000 };
    case 'sealTrial': return { key: `sealTrial:${event.weapon || ''}`, text: uiV22Text('trial.got', { weapon: uiWeaponName(event.weapon) }), tone: 'gold', svg: event.weapon ? uiWeaponSvg(event.weapon) : uiSealSvg(), ms: 3000 };
    case 'sealLost': return { key: `sealLost:${event.weapon || ''}`, text: uiSealLine('lost', char), tone: 'danger', svg: uiSealSvg(), ms: 2600 };
    // 보통 상자는 창 없이 바로 준다(lighthouse.openChestWindow): 무엇을 얻었는지 그림 + 이름
    case 'chestGain': return event.reward ? { key: `chestGain:${event.id ?? at}`, text: uiKitGainText(event.reward), tone: 'gold', svg: uiKitIcon(event.reward), ms: 1800 } : null;
    // 부엉이 둥지(25초 안에 데려오지 못하면 잃는다)
    case 'nestDrop': return { key: `nestDrop:${at}`, text: event.seal ? GROWTH_COPY.nest.drop.seal : GROWTH_COPY.nest.drop.villager, tone: 'danger', svg: event.seal ? uiSealSvg() : uiIconOr('nest', 'people'), ms: 2800 }; // v0.40 빼앗긴 것은 금빛이 아니다(금빛은 얻은 것)
    case 'nestGone': return event.seal ? null : { key: `nestGone:${at}`, text: GROWTH_COPY.nest.gone.villager, tone: 'danger', glyph: 'people', ms: 2400 };
    case 'bossEnrage': return { key: `bossEnrage:${event.id ?? event.kind ?? ''}`, text: uiV22Text('boss.enrage'), tone: 'danger', svg: uiActBossIcon(event.kind), ms: 2400 };
    case 'waveWarning': return { key: `wave:${event.index}`, text: event.kind === 'mixed' ? UI_WAVE_BIG : UI_WAVE_NAME, tone: UI_WAVE_TONE[event.kind] || 'danger', glyph: event.kind === 'mixed' ? 'crown' : 'moth', hold: true };
    case 'eliteSpawn': return { key: `elite:${event.kind}:${at}`, text: `${UI_ELITE_NAMES[event.kind] || (GROWTH_COPY.enemies[event.kind] ? `대장 ${GROWTH_COPY.enemies[event.kind]}` : '대장 몬스터')} 등장!`, tone: 'danger', glyph: 'crown' };
    case 'midbossWarning': return { key: `midbossWarning:${event.kind || 'kingBurr'}`, text: UI_BOSS_NEAR, tone: 'danger', svg: uiActBossIcon(event.kind || 'kingBurr') };
    case 'bossWarning': return { key: 'bossWarning', text: UI_BOSS_NEAR, tone: 'danger', svg: uiActBossIcon(event.boss || 'beetle') };
    case 'raidWarn': return { key: `raid:${event.round}`, text: '벌레 떼가 등대로 몰려옵니다!', tone: 'danger', glyph: 'tower', ms: 3200 }; // 6초 예고 내내 떠 있던 큰 띠는 반만: 나머지는 할 일 줄(등대를 지키세요!)이 맡는다
    case 'lighthouseLow': return { key: 'lighthouseLow', text: '등대가 위험합니다!', tone: 'danger', glyph: 'tower' };
    case 'missionDone': return { key: 'missionDone', text: '구출 목표 달성!', tone: 'gold', glyph: 'check', ms: 2400 };
    case 'dawnBlocked': return { key: `dawnBlocked:${event.need}`, text: `주민을 ${event.need}명 더 데려와야 합니다`, tone: 'info', face: 'nuri', ms: 3000 };
    default: return null;
  }
};
// 힌트 색: 코어가 hud.hintTone을 주면 그것을, 없으면 예전처럼 글자로 고른다
const UI_HINT_TONE = { danger: 'danger', gold: 'golden', info: 'guide' };
// 판 시작 밤 이름표·보스 이름표가 떠 있는 시간(ms). 결과 화면의 출발 단추가 켜지기까지의 시간(헛탭 방지, ms).
const UI_NIGHT_CARD_MS = 2400;
const UI_STEP_CARD_MS = 4200; // 단계 이름 + 규칙 한 줄
const UI_BOSS_NAME_MS = 3000;
// 힌트·배너에 막힌 이름표가 조용해지기를 기다리는 최대 시간(ms)
const UI_LABEL_WAIT_MS = 8000;
const UI_ARM_MS = 600;
// 상자: 뚜껑이 열리고(0.3초) 그림이 돌다가, 소리의 당첨 징글(AUDIO_CHEST: 보통 1.2초, 금빛 1.6초)과 같은 순간에 마지막 그림이 멈춘다.
// 보상이 여럿이면 앞 그림부터 0.18초 간격으로 먼저 멈춘다. 멈춘 뒤 0.35초에 받기 단추가 켜진다(헛탭 방지).
const UI_CHEST_OPEN_MS = 300;
const UI_CHEST_STAGGER_MS = 180;
const UI_CHEST_ARM_MS = 350;
const uiChestLandMs = gold => Math.round(((gold ? AUDIO_CHEST.spinGold : AUDIO_CHEST.spin) || (gold ? 1.6 : 1.2)) * 1000);

// 새벽 바: 보스 표식까지가 밤(달→보스), 보스 체력이 줄면 나머지가 해까지 차오른다.
const UI_BOSS_MARK = 0.84;
// ── v0.22 막 보스와 막 막대(설계 §3.1 · §12.3) ──
// 막 보스 그림 · 이름(hud.actBoss.kind): 1막 왕밤송이 · 2막 왕거미 · 3막 장수풍뎅이
const UI_ACT_BOSS_ICON = { kingBurr: 'burr', burr: 'burr', queenSpider: 'queenSpider', beetle: 'beetle' };
const uiActBossIcon = kind => uiIconOr(UI_ACT_BOSS_ICON[kind] || kind || 'beetle', 'crown');
// v0.29 보스 막대의 얼굴: 판에서 만난 그 그림(그림이 없으면 아이콘)
const uiBossFace = kind => {
  const art = cdxPicture(kind);
  return art ? `<img src="${art}" alt="" draggable="false">` : uiActBossIcon(kind);
};
// 체력 막대: 앞 칸이 먼저 줄고, 뒤의 밝은 칸(--w)이 뒤따라 줄어 방금 깎은 만큼이 보인다
const uiBarFill = (fill, percent) => {
  fill.style.width = `${percent}%`;
  fill.parentElement.style.setProperty('--w', `${percent}%`);
};
const uiClamp01 = value => Math.max(0, Math.min(1, Number(value) || 0));
// hud.night { act, acts, actProgress, bossAlive }(옛 hud.night { id, name }과 같은 칸에 얹힌다)가 막 막대 모양이면 그 값, 아니면 null.
// 막이 하나뿐인 밤(acts 1)은 옛 새벽 바(물결 · 우두머리 표식, 사건 "?")를 그대로 쓴다 — 칸 하나짜리 막 막대는
// 보여 줄 것이 없고, 막 문 한 줄("다음 막")도 맞지 않는다
function uiNightActsOf(s) {
  const n = s && s.night && typeof s.night === 'object' ? s.night : null;
  const acts = n ? Math.round(Number(n.acts)) : 0;
  const act = n ? Math.round(Number(n.act)) : 0;
  if (!(acts > 1) || !(act > 0)) return null;
  const done = s.phase === 'dawn' || s.phase === 'ended' || s.result === 'dawn';
  return { id: n.id, act: Math.min(acts, act), acts, progress: uiClamp01(n.actProgress), bossAlive: Boolean(n.bossAlive), done };
}
// 칸마다: 지난 막(다 참 · 보스 쓰러짐) · 지금 막(보스까지 차오름, 보스가 나와 살아 있으면 다 차고 보스 칸이 숨 쉰다) · 아직
function uiNightActsMarkup(n) {
  return Array.from({ length: n.acts }, (_, i) => {
    const k = i + 1;
    const state = n.done || k < n.act ? 'done' : k > n.act ? 'later' : n.bossAlive ? 'boss' : 'now';
    const fill = state === 'done' || state === 'boss' ? 100 : state === 'now' ? n.progress * 100 : 0;
    // v0.27 보스를 쓰러뜨린 칸 끝에는 되찾은 불씨가 켜진다
    return `<span class="dn-seg ${state}" data-act="${k}"><i class="dn-fill" style="width:${fill.toFixed(1)}%"></i><b class="dn-boss">${state === 'done' ? icon('ember') : uiActBossIcon(vnGate(n.id, k))}</b></span>`;
  }).join('');
}
function uiNightActsLabel(n) {
  if (n.done) return '클리어 직전';
  const boss = n.act < n.acts ? uiV22Text('boss.gate') : '보스전';
  return `${n.act}막, ${n.bossAlive ? boss : `보스까지 ${Math.round(n.progress * 100)}%`}`;
}
// 새벽 바 읽기 도우미의 사건 몫(옛 새벽 바 문장 그대로): 없으면 ''
function uiDawnEventLabel(ev) {
  if (!ev) return '';
  if (ev.stage === 'scheduled') return '사건 예정';
  const name = ev.name || EVENTS[ev.id]?.name || '';
  return `사건 ${name}${ev.stage === 'active' ? ' 진행 중' : ev.stage === 'done' ? ' 끝남' : ''}`;
}
// v0.22 막 칸의 길이(초): 그 막 시작(명목 at) → 그 막 보스 명목 시각(장면표 중간 보스 · 장수풍뎅이는 TIMELINE.bossArrive). 코어가 명목 시각을
// 실제 막 시작으로 옮겨 읽으므로(director.beatAt) 칸이 차오르는 길이와 같다. [{ n, at, span }]
function uiActSpans(nightId) {
  const night = NIGHTS[nightId] && NIGHTS[nightId].acts ? NIGHTS[nightId] : NIGHTS.orchard;
  const list = (night.beats && night.beats.midbosses) || [];
  return night.acts.map(act => {
    const mb = list.find(item => item.kind === act.boss);
    const due = mb ? mb.at : night.timeline.bossArrive;
    return { n: act.n, at: act.at, span: Math.max(1, due - act.at) };
  });
}
// v0.22 막 막대 안의 사건 표식 자리(PM 2차: 과수원 사건 장날 · 손주가 막 막대에도 보이게). 사건 시각 at(hud.event.at, 판 시계 — 막과 상관없이
// 그 시각에 온다)이 지금 막 칸(지금 막 시작 → 보스 예정) 안이면 그 칸 안, 보스와 다음 막 사이(보스전)면 그 칸 끝, 더 뒤면 다음 칸.
// 앞으로 올 막의 시작은 코어 beatEta처럼 명목 막 간격으로 보되 지금보다 앞일 수 없다(보스가 늦게 쓰러지면 사건 표식이 앞 칸 쪽으로 온다)
// → { seg(1부터), frac(0~1) }
function uiActEventSpot(s, n, at) {
  const spans = uiActSpans(s.night && s.night.id);
  const t = Number(s.t) || 0;
  const own = spans[n.act - 1];
  const into = s.act && Number.isFinite(Number(s.act.t)) ? Number(s.act.t) : null;
  let start = into === null ? (own ? own.at : 0) : Math.max(0, t - into);
  for (let k = n.act; k <= n.acts; k++) {
    const spec = spans[k - 1];
    if (!spec) break;
    const next = spans[k];
    if (!next || at <= start + spec.span) return { seg: k, frac: uiClamp01((at - start) / spec.span) };
    const nextStart = Math.max(k === n.act ? t : 0, start + (next.at - spec.at));
    if (at < nextStart) return { seg: k, frac: 1 };
    start = nextStart;
  }
  return { seg: n.acts, frac: 1 };
}
// 보스 체력 %(막 보스 hp/maxHp, 아니면 옛 hud.bossHp)
const bossRatio100 = (actBoss, s) => Math.round(100 * (actBoss ? uiClamp01((Number(actBoss.hp) || 0) / Math.max(1, Number(actBoss.maxHp) || 1)) : uiClamp01(s.bossHp)));
// v0.23: 껍데기 표시는 지웠다. 우리(갇힌 사람)는 남긴다(보스를 쓰러뜨리면 풀려난다)
function uiActBossLabel(name, pct, cages, enraged) {
  const parts = [`${name} 체력 ${pct}%`];
  if (cages) parts.push(`갇힌 우리 ${cages}개`);
  if (enraged) parts.push(uiV22Text('boss.enrage'));
  return parts.join(', ');
}
// 빛 머금기: 끝나기 이만큼 전부터 깜빡인다(캔버스의 주인공 고리와 같은 박자, 설계 §2)
const UI_INFUSE_BLINK = 1.5;
// 유인 표시 "따라옴 N"의 문턱과 갱신 간격(설계 6.2)
const UI_FOLLOW_MIN = 6;
const UI_FOLLOW_MS = 250;
// 첫 판 0~60초에는 금빛 관련 표시를 숨긴다(규칙 5개 보호, 설계 5절)
const UI_GOLD_QUIET = 60;
const uiReducedMotion = () => {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};
const uiRestart = (el, cls) => {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
};
// 한 요소의 일회성 연출 클래스는 하나만 남긴다(남아 있으면 나중에 선언된 규칙이 이겨 다음 연출이 안 보인다).
const UI_PILL_FX = ['bump', 'drop', 'lost', 'ding'];
const UI_HEART_FX = ['hit', 'heal'];
// v0.24 하트 한 줄에 둘 수(넘으면 두 줄)
const UI_HEART_ROW = 6;
const UI_MISSION_FX = ['bump', 'ding'];
const UI_TURTLE_FX = ['bump', 'grow'];
const uiFlash = (el, cls, group) => {
  el.classList.remove(...group);
  uiRestart(el, cls);
};
const uiFocus = el => {
  try { if (el) el.focus({ preventScroll: true }); } catch { /* 포커스 실패는 무시 */ }
};

export function createUI(root, handlers) {
  root.insertAdjacentHTML('beforeend', `
    <div class="hud" id="hud" hidden>
      <div class="hud-row">
        <div class="hud-life">
          <div class="hearts" id="hearts" role="img" aria-label="하트"></div>
          <span class="guard-mark" id="guard-mark" role="img" aria-label="목도리: 한 번 버틴다" hidden>${UI_SCARF}</span>
          <span class="revive-mark" id="revive-mark" role="img" aria-label="" hidden>${icon('train-revive')}<b aria-hidden="true"></b></span>
        </div>
        <div class="pill-group" id="pill-group">
          <div class="line-pill" id="line-pill" role="img" aria-label="줄 인원">
            <span class="lp-main"><span class="line-lamp" aria-hidden="true">${icon('villager')}</span><span class="seal-chip" id="seal-chip" aria-hidden="true" hidden>${uiSealSvg()}<b></b></span><span class="line-tag" aria-hidden="true">줄</span><b id="line-count">0</b><small id="line-max"></small></span>
            <span class="lp-sub" id="line-sub" aria-hidden="true" hidden></span>
          </div>
          <div class="mission-chip" id="mission-chip" role="img" aria-label="구출 목표" hidden>
            <i class="mc-face" id="mission-face" aria-hidden="true">${faceSvg('nuri')}</i>
            <span class="mc-text" aria-hidden="true"><span class="mc-top" id="mission-top">구출</span><span class="mc-main" id="mission-main"></span></span>
            <i class="mc-bar" aria-hidden="true"><em id="mission-fill"></em></i>
          </div>
          ${uvTurtleMarkup()}
        </div>
        <button class="icon-button pause-button" id="pause-btn" type="button" aria-label="일시정지"><span class="pause-glyph" aria-hidden="true"></span></button>
      </div>
      <div class="hud-row hud-row2">
        <div class="lh-chip" id="lh-chip" role="img" aria-label="레벨 1">
          <span class="lh-tower">${icon('mote')}</span><b id="level">1</b>
          <i class="lh-bar" aria-hidden="true"><em id="level-fill"></em></i>
          <span class="lh-next" id="lh-next" aria-hidden="true">${icon('lamp')}</span>
        </div>
        <div class="beacon-chip" id="beacon" role="img" aria-label="등대 체력" hidden>
          <span class="bc-tower" aria-hidden="true">${icon('tower')}</span>
          <i class="bc-bar" aria-hidden="true"><em id="beacon-fill"></em></i>
          <b class="bc-gnaw" id="beacon-gnaw" aria-hidden="true" hidden></b>
        </div>
        <span class="deep-chip" id="deep-chip" role="img" aria-label="단계" hidden></span>
        <div class="dawn" id="dawn" role="img" aria-label="새벽까지">
          <div class="dawn-track">
            <i class="dawn-fill" id="dawn-fill"></i>
            <span class="dawn-marks" id="dawn-marks" aria-hidden="true"></span>
            <span class="dawn-moon" id="dawn-moon" aria-hidden="true">${icon('moon')}</span>
            <span class="dawn-event" id="dawn-event" aria-hidden="true" hidden></span>
            <span class="dawn-boss" id="dawn-boss" style="left:${UI_BOSS_MARK * 100}%" aria-hidden="true">${icon(UI_BOSS_ICON.beetle)}</span>
            <span class="dn-acts" id="dawn-acts" aria-hidden="true" hidden></span>
            <span class="dawn-sun" aria-hidden="true">${icon('sun')}</span>
          </div>
        </div>
        ${uvRouteMarkup()}
      </div>
      <div class="hud-row hud-row3" id="hud-row3">
        <button class="bag-strip" id="bag-strip" type="button" aria-label="가방 열기" hidden><span class="bs-body" id="bag-body"></span><i class="bs-infuse" id="infusion" aria-hidden="true" hidden><em id="infusion-fill"></em></i></button>
        <span class="elite-chips" id="elites" role="img" aria-label="대장 체력" hidden></span>
      </div>
      <div class="boss-row midboss-row" id="midboss-row" role="img" aria-label="중간 보스 체력" hidden>
        <span class="boss-icon">${icon('burr')}</span><span class="boss-name mb-name" id="midboss-name" aria-hidden="true">왕밤송이</span><i><em id="midboss-fill"></em></i>
      </div>
      <div class="boss-row" id="boss-row" role="img" aria-label="보스 체력" hidden>
        <span class="boss-icon" id="boss-icon">${icon('beetle')}</span><span class="boss-name" id="boss-name" aria-hidden="true"></span><i><em id="boss-fill"></em></i>
        <span class="boss-cages" id="boss-cages" aria-hidden="true" hidden></span>
      </div>
      <div class="objective" id="objective" role="status" aria-live="polite" aria-atomic="true" hidden><i class="obj-icon" aria-hidden="true"></i><span class="obj-text"></span></div>
      <div class="quest" id="quest" role="status" hidden><div class="q-top" aria-hidden="true"><i class="q-icon"></i><b class="q-title"></b><span class="q-count"></span><span class="q-left"></span></div><div class="q-reward" aria-hidden="true"></div><i class="q-bar" aria-hidden="true"><em id="quest-fill"></em></i></div>
      <div class="hint" id="hint" aria-live="polite" hidden></div>
      <div class="wave-banner" id="wave-banner" role="status" hidden></div>
      <div class="night-card" id="night-card" role="status" hidden></div>
      <div class="bank-banner" id="bank-banner" role="status" hidden></div>
      <div class="act-banner" id="act-banner" role="status" hidden></div>
      <div class="breath-chip" id="breath-chip" role="status" hidden></div>
      <div class="boss-in" id="boss-in" role="status" hidden></div>
      <div class="guide-band" id="guide-band" role="status" hidden><span class="gb-what"></span><b class="gb-order"></b></div>
      <div class="infuse-chip" id="infuse-chip" role="img" hidden><i class="ifc-icon" aria-hidden="true">${icon('star')}</i><i class="ifc-bar" aria-hidden="true"><em id="infuse-chip-fill"></em></i></div>
      <div class="lift-cue" id="lift-cue" aria-hidden="true"><span class="lift-icon">${UI_LIFT_ICON}</span><b class="lift-text">손을 떼면 폭발</b></div>
    </div>
    <i class="cine-bar top" aria-hidden="true"></i><i class="cine-bar bottom" aria-hidden="true"></i>
    <div class="boss-card" id="boss-card" role="status" hidden></div>
    <div class="cards" id="cards" hidden></div>
    <div class="chest-overlay" id="chest" role="dialog" aria-modal="true" aria-labelledby="chest-title" hidden></div>
    <section class="meet-layer" id="meet" role="dialog" aria-modal="true" aria-labelledby="meet-name" aria-describedby="meet-what meet-how" hidden></section>
    <div class="screen" id="screen"></div>
    <section class="exp-intro" id="exp-intro" role="dialog" aria-modal="true" aria-labelledby="exp-intro-title" aria-describedby="exp-intro-line" hidden></section>
    <section class="codex-sheet" id="codex" role="dialog" aria-modal="true" aria-labelledby="codex-title" hidden></section>
    <div class="toast" id="toast" role="status" hidden></div>`);

  const $ = selector => root.querySelector(selector);
  const hud = $('#hud');
  const guideBand = createGuideBand(root);
  const cards = $('#cards');
  const chest = $('#chest');
  const screen = $('#screen');
  const toast = $('#toast');
  const guardMark = $('#guard-mark');
  const intro = $('#exp-intro');
  const codex = $('#codex');
  const meetLayer = $('#meet');
  const liftCue = $('#lift-cue');
  const beaconEl = $('#beacon');
  const bagStrip = $('#bag-strip');
  const elitesEl = $('#elites');
  const row3 = $('#hud-row3');
  const midRow = $('#midboss-row');
  const missionChip = $('#mission-chip');
  const deepChip = $('#deep-chip');
  const waveEl = $('#wave-banner');
  // v0.21 판 안 표시: 일어서기 표 · 줄의 봉인 칩 · 막 전환 큰 글씨 · 숨 고르기(둥지 방향은 캔버스 sealFx가 가장자리 배지로 그린다)
  const reviveMark = $('#revive-mark');
  const sealChip = $('#seal-chip');
  const actBanner = $('#act-banner');
  const breathChip = $('#breath-chip');
  const bossCardEl = $('#boss-card'); // v0.27 보스 이름 카드
  let emberStop = null; // v0.27 불씨 능력 카드 그림 멈추기
  let panelStop = null; // v0.28 설명 창의 움직이는 그림 멈추기
  let cineShown = false; // v0.27 보스 연출 중(HUD가 물러나 있다)
  let actTimer = 0;
  let reviveTimer = 0;
  let introToken = 0;
  let introKey = null;
  let introStop = null;
  let codexKey = null;
  const last = {};
  let toastTimer = 0;
  let cardToken = 0;
  let cardsLeaveTimer = 0;
  let rerollTimer = 0;
  let bannerTimer = 0;
  let bannerFloor = 0; // 떠 있는 귀환 명판("+5명" · "대폭발")의 아래 끝(CSS px, 없으면 0)
  let guardTimer = 0;
  let nightTimer = 0;
  let bossNameTimer = 0;
  let midNameTimer = 0;
  let waveTimer = 0;
  let alertKey = '';
  let alertNow = null; // 지금 떠 있는 띠와 뜬 시각
  let alertAt = 0;
  let armTimer = 0;
  let rankToken = 0;
  let achvCueTimer = 0;
  let chestToken = 0;
  let chestTimers = [];
  // 마지막 HUD 값(멈춤 화면의 가방이 읽는다)
  let lastHud = null;
  // 판마다 새로 센다: 첫 판 첫 카드 안내는 한 번만, 눈부신 귀환의 금빛 창 순번, "따라옴" 갱신 시각, 남은 다시 뽑기, 열린 상자.
  // v0.21: 막 선물 차례(actGift 사건 뒤 첫 카드 창), 숨 고르기 끝 시각(hud.actBreak가 없을 때 사건의 dur로)
  // sealFound: 이 판 캐릭터의 찾은 봉인 무기 id(판 시작 때 main.js가 setRunSeals로 넣고, 판 안에서 맡기면 더한다) — 가방의 봉인 무기 줄
  // hintQuiet: 경고 띠에 띄운 말 → 이 시각까지 힌트 줄에 같은 말을 다시 띄우지 않는다
  const run = { firstNight: false, slotsOpen: 0, slotNewAt: -1e9, offers: 0, goldChain: null, followAt: -1e9, follow: 0, nightDue: 0, bossNameDue: 0, bossNameT: 0, rerolls: null, chestKey: null, actGift: false, breathUntil: 0, breathAct: 0, sealFound: new Set(), hintQuiet: new Map(), nuriPending: false,
    // v0.22: stripLabel · infuseLabel(가방 줄 읽기 도우미) · pendingInfo(가방 줄 아이콘을 눌러 멈췄을 때 열 설명) · trialAt(시험 칸 맡김)
    stripLabel: '', infuseLabel: '', pendingInfo: null, trialAt: null,
    // v0.22 PM 2차: eventSpot(막 막대 안 사건 표식 자리, 사건이 시작되면 그 자리에 머문다)
    eventSpot: null };
  // 시작 화면에서 고른 캐릭터(마을을 오가도 기억한다)
  let titleChar = null;
  // v0.20(M2) 시작 화면에서 고른 밤 · 고른 단계
  let titleNight = 'orchard';
  let titleStep = 0; // v0.27 고른 단계(0 = 프로필에 저장된 값)
  let cart = []; // v0.32 담아 둔 시작 아이템(출동할 때 main이 값을 치르고, 비운다)
  // 열린 판(도감 · 도전 과제 · 캐릭터 정보)의 종류, 마지막으로 받은 프로필(멈춤의 도전 과제 탭이 읽는다)
  let panelKind = null;
  let lastProfile = null;
  // v0.21 마을: 열린 마을(컨트롤러)과 마지막에 본 건물 · 훈련 묶음 · 대장간 캐릭터(마을을 오가도 기억한다)
  let village = null;
  const villageMemo = { tab: 'training', group: 'common', char: null };
  // 결과 화면의 받은 엽전 합계가 올라가는 애니메이션
  let shardToken = 0;

  const set = (key, value, apply) => {
    if (last[key] === value) return;
    const before = last[key];
    last[key] = value;
    apply(value, before);
  };

  $('#pause-btn').addEventListener('click', () => handlers.onPause());
  // 가방 줄을 누르면 멈추고 가방이 열린다(멈춤 화면은 가방 탭이 먼저다)
  bagStrip.addEventListener('click', event => {
    run.pendingInfo = uiStripSlotAt(event);
    handlers.onPause();
  });
  // v0.22 아이콘을 누르면 설명(설계 §8.2): 손가락이 닿은 자리에서 가장 가까운 칸(무기 · 장비 · 시험 칸). 칸이 작아(26px) 가로 거리를 먼저 본다
  function uiStripSlotAt(event) {
    if (!event || !(event.detail > 0) || !Number.isFinite(event.clientX)) return null;
    let best = null;
    let bestD = Infinity;
    for (const el of bagStrip.querySelectorAll('.bs-slot[data-item]')) {
      const r = el.getBoundingClientRect();
      const d = Math.abs(event.clientX - (r.left + r.width / 2)) + 0.4 * Math.abs(event.clientY - (r.top + r.height / 2));
      if (d < bestD) {
        best = el;
        bestD = d;
      }
    }
    return best && bestD <= 36 ? best.dataset.item : null;
  }

  function dawnFill(s) {
    if (s.phase === 'dawn' || s.phase === 'ended' || s.result === 'dawn') return 1;
    if (s.nuriFree) return 0.97;
    if (s.bossHp !== null && s.bossHp !== undefined) return UI_BOSS_MARK + (1 - UI_BOSS_MARK) * 0.9 * (1 - s.bossHp);
    return UI_BOSS_MARK * Math.min(1, s.nightProgress || 0);
  }

  // 줄 칩 둘째 줄: 손주들 진행 중이면 "손주 N/4", 배다리가 닫혔으면(풀린 배다리) "배다리 ✕",
  // 아니면 피오를 쫓는 적이 6 이상일 때 "따라옴 N"(0.25초마다만 갱신). 사건 표시가 유인 표시보다 앞선다.
  function lineSub(s) {
    const ev = s.event;
    if (ev && ev.id === 'grandkids' && ev.stage === 'active' && ev.kidsTotal) return `kids:${ev.kidsFound || 0}/${ev.kidsTotal}`;
    const now = performance.now();
    if (now - run.followAt >= UI_FOLLOW_MS) {
      run.followAt = now;
      const quiet = s.firstNight && s.t < UI_GOLD_QUIET;
      run.follow = !quiet && s.phase === 'playing' && (s.following || 0) >= UI_FOLLOW_MIN ? s.following : 0;
    }
    return run.follow ? `follow:${run.follow}` : '';
  }

  function lineLabel(s, sub) {
    const extra = sub.startsWith('kids:') ? `, 손주 ${sub.slice(5)}` : sub.startsWith('follow:') ? `, 적 ${sub.slice(7)}` : '';
    const seals = Array.isArray(s.seals) ? s.seals.filter(Boolean).length : 0;
    return `줄 ${s.line}명, 최대 ${s.lineMax}명${extra}${seals ? `, ${uiFill(GROWTH_COPY.seal.chipAria, { n: seals })}` : ''}`;
  }

  // 셋째 줄(가방·우두머리)은 보일 것이 있을 때만 자리를 차지한다(힌트 띠 높이도 따라 내려간다)
  function refreshRow3() {
    const on = !bagStrip.hidden || !elitesEl.hidden;
    row3.classList.toggle('on', on);
    hud.classList.toggle('row3-on', on);
  }

  function updateHud(s) {
    lastHud = s;
    run.firstNight = Boolean(s.firstNight);
    // v0.29 판이 끝나는 순간 HUD가 물러난다: 새벽은 해돋이가 보이게, 졌을 때는 마지막 하트를 잠깐 본 뒤에
    set('endView', s.phase === 'dawn' ? 'dawn-on' : s.phase === 'fallen' ? 'lost-on' : '', name => { for (const c of ['dawn-on', 'lost-on']) root.classList.toggle(c, c === name); });
    set('hearts', `${s.hearts}/${s.maxHearts}`, (value, before) => {
      const hearts = $('#hearts');
      const prev = before ? Number(before.split('/')[0]) : s.hearts;
      // v0.24(오너 테스트 #5 "하트를 그림표기할거면 그림표기하고 중간에 숫자로 바뀌면 헷갈리지"): 하트는 몇 개든 그림으로만 보인다.
      // UI_HEART_ROW개를 넘으면(훈련 · 외투 · 심지가 겹칠 때) 두 줄로 쌓는다. 윗줄부터 차고, 잃으면 아랫줄 끝부터 빈다. 칸이 작아질 뿐 숫자로 바뀌지 않는다
      const two = s.maxHearts > UI_HEART_ROW;
      hearts.innerHTML = Array.from({ length: s.maxHearts }, (_, i) => `<span class="heart ${i < s.hearts ? 'full' : 'empty'}${i === s.hearts && s.hearts < prev ? ' broke' : ''}">${i < s.hearts ? HEART : HEART_EMPTY}</span>`).join('');
      hearts.classList.toggle('two', two);
      hearts.style.setProperty('--cols', String(two ? Math.ceil(s.maxHearts / 2) : s.maxHearts));
      hearts.classList.toggle('low', s.hearts <= 1);
      hearts.setAttribute('aria-label', `하트 ${s.hearts}/${s.maxHearts}`);
      if (s.hearts < prev) uiFlash(hearts, 'hit', UI_HEART_FX);
      else if (s.hearts > prev) uiFlash(hearts, 'heal', UI_HEART_FX);
    });

    // 잔칫상 목도리: 있는 동안 하트 옆에 작은 목도리. 쓰러질 피격을 막으면 날아가며 사라진다.
    set('guard', Boolean(s.guard), (value, before) => {
      clearTimeout(guardTimer);
      if (value) {
        guardMark.hidden = false;
        guardMark.classList.remove('fly');
        if (before !== undefined) uiRestart(guardMark, 'pop');
      } else if (before && !uiReducedMotion()) {
        uiRestart(guardMark, 'fly');
        guardTimer = setTimeout(() => { guardMark.hidden = true; guardMark.classList.remove('fly'); }, 700);
      } else {
        guardMark.hidden = true;
      }
    });

    // v0.21 일어서기 남은 수(hud.revives): 하트 옆 작은 해. 쓰고 나면(1 → 0) 날아가며 사라진다
    const revives = Math.max(0, Math.round(Number(s.revives) || 0));
    set('revives', revives, (value, before) => {
      clearTimeout(reviveTimer);
      reviveMark.setAttribute('aria-label', uiFill(GROWTH_COPY.reviveAria, { n: value }));
      reviveMark.querySelector('b').textContent = value > 1 ? String(value) : '';
      if (value > 0) {
        reviveMark.hidden = false;
        reviveMark.classList.remove('fly');
        if (before !== undefined && value > before) uiRestart(reviveMark, 'pop');
      } else if (before > 0 && !uiReducedMotion()) {
        uiRestart(reviveMark, 'fly');
        reviveTimer = setTimeout(() => { reviveMark.hidden = true; reviveMark.classList.remove('fly'); }, 700);
      } else {
        reviveMark.hidden = true;
      }
    });

    // v0.21 줄의 봉인 상자(hud.seals: 무기 id들): 줄 칩의 등불 자리에 봉인 칩(둘 이상이면 수), 전설이 있으면 금빛
    const seals = Array.isArray(s.seals) ? s.seals.filter(Boolean) : [];
    set('seals', seals.join(','), (value, before) => {
      const pillEl = $('#line-pill');
      sealChip.hidden = !seals.length;
      sealChip.querySelector('b').textContent = seals.length > 1 ? String(seals.length) : '';
      pillEl.classList.toggle('has-seal', seals.length > 0);
      pillEl.classList.toggle('legend-seal', seals.some(id => Boolean(GROWTH_COPY.legends[id]) || Boolean(ITEM_BY_ID[id] && ITEM_BY_ID[id].legend)));
      if (seals.length > (before ? before.split(',').filter(Boolean).length : 0)) uiRestart(sealChip, 'pop');
    });

    uvHudUpdate($, set, s, (el, name) => uiFlash(el, name, UI_TURTLE_FX)); // v0.38 갯마을: 거북과 바닷길
    const pill = $('#line-pill');
    set('line', `${s.line}/${s.lineMax}`, (value, before) => {
      $('#line-count').textContent = s.line;
      // "/12"는 적 문턱 ×12와 헷갈렸다(검토 회의 P0-2): 최대 인원은 줄이 꽉 찼을 때만 "가득"으로 보인다.
      $('#line-max').textContent = s.line >= s.lineMax ? ' 가득' : '';
      pill.classList.toggle('empty', s.line === 0);
      pill.classList.toggle('full', s.line >= s.lineMax);
      const prevLine = before ? Number(before.split('/')[0]) : s.line;
      if (s.line > prevLine) uiFlash(pill, 'bump', UI_PILL_FX);
      else if (s.line < prevLine) uiFlash(pill, s.droppedRecently ? 'lost' : 'drop', UI_PILL_FX);
    });
    // 금테: 사람 조건(n ≥ 금빛 문턱)을 채웠다. 적 조건은 등대 위 ×K가 보여 준다(두 숫자만 읽으면 된다).
    const goldOn = s.goldN > 0 && (s.lineN ?? s.line) >= s.goldN && !(s.firstNight && s.t < UI_GOLD_QUIET);
    set('lineGold', goldOn, (value, before) => {
      pill.classList.toggle('gold', value);
      if (value && before === false) uiFlash(pill, 'ding', UI_PILL_FX);
    });
    const sub = lineSub(s);
    set('lineSub', sub, value => {
      const el = $('#line-sub');
      pill.classList.toggle('sub-on', Boolean(value));
      el.hidden = !value;
      if (value.startsWith('kids:')) {
        const [found, total] = value.slice(5).split('/');
        el.className = 'lp-sub kids';
        el.innerHTML = `<i class="ls-icon" aria-hidden="true">${icon('child')}</i><span>손주 <b>${found}</b>/${total}</span>`;
      } else if (value.startsWith('follow:')) {
        el.className = 'lp-sub follow';
        el.innerHTML = `<i class="ls-eyes" aria-hidden="true">${UI_EYES}</i><b>${value.slice(7)}</b>`;
      } else {
        el.innerHTML = '';
      }
    });
    set('lineLabel', lineLabel(s, sub), value => pill.setAttribute('aria-label', value));

    // v0.20 구조 목표 칩(줄 칩에 붙은 작은 칸, 작가 §5.1): 진행 "구조 18/50"(사람 그림 + 얇은 막대),
    // 채우면 금빛 "달성"(체크) + "구조 53"(수는 계속 오른다), 누리가 먼저 와서 기다리면 누리 얼굴 + "7명만 더"가 청록으로 숨 쉰다.
    if (s.character) run.char = s.character;
    if (s.night) run.night = s.night.id;
    // 새벽 바 앞의 단계 칩(그림 + "2단계"). 5단계(붉은 달)는 새벽 바의 달도 붉다
    // v0.39 1단계에도 보인다(전에는 2단계부터): 늘 같은 자리에 있어야 숫자가 바뀐 것을 안다(오너 테스트 #15 "몰랐는데 내가2단계더라?")
    set('step', s.step || 1, step => {
      const info = uiStepOf(step);
      deepChip.hidden = false;
      deepChip.className = `deep-chip s-${info.id}`;
      deepChip.innerHTML = `${icon(UI_STEP_ICON[info.id])}<b aria-hidden="true">${step}<i>단계</i></b>`; // 좁은 화면에서는 숫자만(새벽 바의 사건 표시가 보스 그림과 겹치지 않게)
      deepChip.setAttribute('aria-label', uiStepName(step));
      hud.dataset.step = info.id; // v0.39 단계마다 HUD 판의 색이 다르다(style.css .hud[data-step])
      hud.classList.toggle('deep-night', step === 5);
      $('#dawn-moon').innerHTML = icon(step === 5 ? 'redMoon' : 'moon');
    });
    const mission = s.mission && typeof s.mission === 'object' && s.mission.goal > 0 ? s.mission : null;
    set('missionOn', Boolean(mission), on => {
      missionChip.hidden = !on;
      $('#pill-group').classList.toggle('with-mission', on);
    });
    if (mission) {
      const rescued = Math.max(0, Math.round(mission.rescued || 0));
      const goal = Math.round(mission.goal);
      const done = Boolean(mission.done) || rescued >= goal;
      const waiting = Boolean(mission.waiting) && !done;
      const need = Math.max(0, Math.round(mission.need ?? goal - rescued));
      set('mission', `${rescued}/${goal}/${done ? 1 : 0}/${waiting ? 1 : 0}/${need}`, (value, before) => {
        missionChip.classList.toggle('done', done);
        missionChip.classList.toggle('waiting', waiting);
        $('#mission-top').innerHTML = waiting ? '' : done ? `<i class="mc-check">${icon('check')}</i>달성` : `<i class="mc-ic">${icon('people')}</i>구출`;
        $('#mission-main').innerHTML = waiting
          ? `<b>${need}</b><small>명 더</small>`
          : done ? `<small>구출</small><b>${rescued}</b>` : `<b>${rescued}</b><small>/${goal}</small>`;
        $('#mission-fill').style.width = `${Math.min(100, Math.round((rescued / goal) * 100))}%`;
        missionChip.setAttribute('aria-label', waiting ? `주민 ${need}명 더 필요` : done ? `구출 ${rescued}명, 목표 달성` : `구출 ${rescued}명, 목표 ${goal}명`);
        // 처음 채운 순간에만 반짝(판이 바뀌면 다시)
        if (done && !run.missionDone && before !== undefined) uiFlash(missionChip, 'ding', UI_MISSION_FX);
        else if (before !== undefined && !done && rescued > Number(String(before).split('/')[0])) uiFlash(missionChip, 'bump', UI_MISSION_FX);
        run.missionDone = done;
      });
    }

    set('level', s.level, (value, before) => {
      $('#level').textContent = value;
      if (before !== undefined && value > before) uiRestart($('#lh-chip'), 'up');
    });
    set('levelFill', Math.round(s.levelProgress * 100), value => {
      $('#level-fill').style.width = `${value}%`;
      const next = $('#lh-next');
      next.style.setProperty('--p', String(value / 100));
      next.classList.toggle('near', value >= 75);
      $('#lh-chip').setAttribute('aria-label', `레벨 ${s.level}, 다음 레벨까지 ${100 - value}%`);
    });

    // v0.19 새벽 등대 불빛: 탑 + 막대. 40% 아래면 빨갛게 깜빡이고, 빛갉이가 붙어 갉으면 마릿수 딱지.
    const beacon = s.beacon;
    set('beaconOn', Boolean(beacon), on => { beaconEl.hidden = !on; });
    if (beacon) {
      const ratio = Math.max(0, Math.min(1, (beacon.hp || 0) / (beacon.maxHp || 1)));
      set('beaconFill', Math.round(ratio * 200), (value, before) => {
        $('#beacon-fill').style.width = `${value / 2}%`;
        if (before !== undefined && value < before) uiRestart(beaconEl, 'hit');
        else if (before !== undefined && value > before + 2) uiRestart(beaconEl, 'heal');
      });
      set('beaconLow', Boolean(beacon.low), value => beaconEl.classList.toggle('low', value));
      const gnawers = Math.max(0, Math.round(beacon.gnawers || 0));
      set('beaconGnaw', gnawers, (value, before) => {
        const badge = $('#beacon-gnaw');
        badge.hidden = !value;
        badge.textContent = value ? String(value) : '';
        beaconEl.classList.toggle('gnawed', value > 0);
        if (value > (before || 0)) uiRestart(badge, 'pop');
      });
      set('beaconLabel', `${Math.ceil(beacon.hp || 0)}/${beacon.maxHp}/${gnawers}/${beacon.low ? 1 : 0}`, () => {
        beaconEl.setAttribute('aria-label', `등대 체력 ${Math.ceil(beacon.hp || 0)}/${beacon.maxHp}${gnawers ? `, 등대벌레 ${gnawers}마리` : ''}${beacon.low ? ', 위험' : ''}`);
      });
    }

    // v0.19 가방 줄: 무기 4칸 + 장비 4칸. 가방 내용이 바뀔 때만 다시 그린다.
    const items = s.items;
    set('bagOn', Boolean(items), on => {
      bagStrip.hidden = !on;
      refreshRow3();
    });
    if (items) {
      const powers = s.embers ? s.embers.powers : [];
      const kit = uiKitOn(items);
      set('bagKey', (kit ? uiKitBagKey(items) : uiBagKey(items)) + powers.map(p => p.id).join(), () => {
        const open = kit ? items.slots.open || 0 : 0;
        if (open > run.slotsOpen && run.slotsOpen) run.slotNewAt = performance.now(); // v0.39 보스를 잡아 칸이 열렸다
        run.slotsOpen = open;
        const model = kit ? uiKitStrip(items, { powers, title: s.embers ? s.embers.title : undefined, opened: performance.now() - run.slotNewAt < 15000 }) : uiBagStripModel(items, { trialTag: uiV22Text('trial.tag'), powers });
        bagStrip.classList.toggle('kit', kit);
        bagStrip.dataset.n = String(powers.length); // 배의 장비는 다섯까지 는다: 많아지면 칸을 줄인다(style.css)
        $('#bag-body').innerHTML = model.html;
        run.stripLabel = model.label;
        bagStrip.setAttribute('aria-label', `${model.label}${run.infuseLabel}`);
        bagStrip.classList.toggle('ready', model.ready);
        bagStrip.classList.toggle('wide', Boolean(model.wide));
      });
    }

    // v0.22 빛 머금기(설계 §2, hud.infusion { left, dur, gold }): 가방 줄 위 금빛 막대가 줄고, 무기 칸이 금빛으로 빛난다.
    // 금빛 귀환으로 머금으면 더 밝게, 끝나기 1.5초 전부터 깜빡인다(캔버스의 주인공 고리와 같은 박자)
    const inf = s.infusion && typeof s.infusion === 'object' && Number(s.infusion.left) > 0 && s.phase !== 'ended' ? s.infusion : null;
    const infLeft = inf ? Math.max(0, Number(inf.left) || 0) : 0;
    const infDur = inf ? Math.max(infLeft, Number(inf.dur) || 0, 0.1) : 1;
    set('infusion', inf ? `${Math.round((infLeft / infDur) * 200)}|${inf.gold ? 1 : 0}|${infLeft <= UI_INFUSE_BLINK ? 1 : 0}|${Math.ceil(infLeft)}` : '', (value, before) => {
      $('#infusion').hidden = !inf;
      // 폭주 칩(그림 + 줄어드는 막대, 글 없음): 위쪽 가운데, 띠 · 힌트 · 막 큰 글씨가 뜬 동안은 물러난다
      const chipEl = $('#infuse-chip');
      chipEl.hidden = !inf;
      chipEl.classList.toggle('gold', Boolean(inf && inf.gold));
      chipEl.classList.toggle('end', Boolean(inf && infLeft <= UI_INFUSE_BLINK));
      hud.classList.toggle('infuse-on', Boolean(inf));
      if (inf) {
        $('#infuse-chip-fill').style.width = `${Math.min(100, (infLeft / infDur) * 100).toFixed(1)}%`;
        chipEl.setAttribute('aria-label', uiV22Text('infusion.aria', { n: Math.ceil(infLeft) }));
        if (!before) uiRestart(chipEl, 'show');
      }
      bagStrip.classList.toggle('infused', Boolean(inf));
      bagStrip.classList.toggle('infuse-gold', Boolean(inf && inf.gold));
      bagStrip.classList.toggle('infuse-end', Boolean(inf && infLeft <= UI_INFUSE_BLINK));
      if (inf) $('#infusion-fill').style.width = `${Math.min(100, (infLeft / infDur) * 100).toFixed(1)}%`;
      if (inf && !before) uiRestart(bagStrip, 'infuse-on');
      run.infuseLabel = inf ? `. ${uiV22Text('infusion.aria', { n: Math.ceil(infLeft) })}` : '';
      bagStrip.setAttribute('aria-label', `${run.stripLabel || '가방 열기'}${run.infuseLabel}`);
    });

    // v0.19 우두머리(정예) 체력: 왕관 + 작은 막대(머리 위 막대는 캔버스가 그린다)
    const elites = Array.isArray(s.elites) ? s.elites.filter(Boolean).slice(0, 2) : [];
    set('elites', elites.map(e => `${e.kind}:${Math.round((e.hp ?? 1) * 40)}`).join('|'), value => {
      elitesEl.hidden = !value;
      elitesEl.innerHTML = elites.map(e => `<i class="elite-chip" data-kind="${uiEsc(e.kind)}"><span class="ec-crown">${icon('crown')}</span><b><em style="width:${Math.max(0, Math.min(100, Math.round((e.hp ?? 1) * 100)))}%"></em></b></i>`).join('');
      elitesEl.setAttribute('aria-label', elites.map(e => `${UI_ELITE_NAMES[e.kind] || '대장'} 체력 ${Math.round((e.hp ?? 1) * 100)}%`).join(', ') || '대장 체력');
      refreshRow3();
    });

    set('dawn', Math.round(dawnFill(s) * 400), value => { $('#dawn-fill').style.width = `${value / 4}%`; });
    // v0.22 막 셋 진행 막대(설계 §3.1): 막마다 한 칸, 칸 끝에 그 막 보스. 지금 막은 보스가 나오기까지 차오르고(actProgress),
    // 보스가 살아 있으면 보스 칸에서 기다린다(보스가 쓰러져야 다음 막). 지난 막은 다 찬다. hud.night가 이 모양이 아니면 옛 새벽 바
    const nightActs = uiNightActsOf(s);
    set('nightActs', nightActs ? `${nightActs.act}|${nightActs.acts}|${Math.round(nightActs.progress * 200)}|${nightActs.bossAlive ? 1 : 0}|${nightActs.done ? 1 : 0}` : '', () => {
      const dawn = $('#dawn');
      const el = $('#dawn-acts');
      dawn.classList.toggle('acts', Boolean(nightActs));
      el.hidden = !nightActs;
      el.innerHTML = nightActs ? uiNightActsMarkup(nightActs) : '';
    });
    const wave = s.wave && typeof s.wave === 'object' ? s.wave : null;
    // 보스 오는 시각(v0.19 hud.bossDue: 보통 5:00, 첫 판 4:30). 없으면 밤 설정값. 보스 표식은 도착 15초 전부터 숨 쉰다.
    const bossDue = s.bossDue || TIMELINE.bossArrive;
    set('bossNear', s.t >= bossDue - 15 && s.bossHp === null && !s.nuriFree && s.phase === 'playing', value => { $('#dawn').classList.toggle('boss-near', value); });
    // v0.19 새벽 바 표식: 물결(나방) · 우두머리(왕관) · 중간 보스(밤송이). 지난 것은 흐려지고, 지금 물결은 빛난다. 보스는 따로 있는 표식이 맡는다.
    const marks = Array.isArray(s.marks) ? s.marks.filter(m => m && m.kind !== 'boss' && Number.isFinite(m.at)) : [];
    const nowWave = wave && wave.active ? wave.index : 0;
    set('marks', `${bossDue}|${marks.map(m => `${m.kind}${m.at}${m.at <= s.t ? 'p' : ''}${m.kind === 'wave' && m.index === nowWave ? 'n' : ''}`).join(',')}`, () => {
      $('#dawn-marks').innerHTML = marks.map(m => {
        const left = (Math.min(1, m.at / bossDue) * UI_BOSS_MARK * 100).toFixed(2);
        const past = m.at <= s.t && !(m.kind === 'wave' && m.index === nowWave);
        return `<i class="dmark ${m.kind}${past ? ' past' : ''}${m.kind === 'wave' && m.index === nowWave ? ' now' : ''}" style="left:${left}%">${icon(UI_MARK_ICON[m.kind] || 'moth')}</i>`;
      }).join('');
    });
    set('wave', Boolean(s.waveWarning || s.waveActive || (wave && (wave.warning || wave.active))), value => { $('#dawn').classList.toggle('wave', value); });

    // 새벽 바의 사건 표식: 판 시작부터 사건 시각(hud.event.at, v0.19 과수원 3:30) 자리에 "?", 예고부터 사건 아이콘으로 뒤집힌다.
    // v0.22 막 막대(과수원)에서는 막 칸 안에 작게: 사건이 올 것으로 보이는 막 칸 · 칸 안 비율(uiActEventSpot). 사건이 시작되면 그 자리에 머문다
    const ev = s.event;
    const evAt = ev ? Number(ev.at) || EVENTS.startAt : 0;
    if (!ev || !nightActs || ev.stage === 'scheduled' || ev.stage === 'announce') run.eventSpot = null;
    const spot = ev && nightActs ? run.eventSpot || uiActEventSpot(s, nightActs, evAt) : null;
    if (spot && (ev.stage === 'active' || ev.stage === 'done')) run.eventSpot = spot;
    set('event', ev ? `${ev.id}:${ev.stage}` : '', (value, before) => {
      const mark = $('#dawn-event');
      if (!ev) {
        mark.hidden = true;
        return;
      }
      const known = ev.stage !== 'scheduled';
      mark.hidden = false;
      mark.className = `dawn-event ${ev.id} ${ev.stage}`;
      mark.innerHTML = known ? icon(UI_EVENT_ICON[ev.id] || 'question') : icon('question');
      if (known && before && before.endsWith(':scheduled')) uiRestart(mark, 'flip');
    });
    // 자리: 옛 새벽 바는 보스 표식까지의 비율(left), 막 막대는 칸 번호 · 칸 수 · 칸 안 비율(CSS가 .dn-acts 칸 폭으로 잰다)
    const spotKey = !ev ? '' : spot ? `a${spot.seg}/${nightActs.acts}:${Math.round(spot.frac * 100)}` : `c${Math.round(Math.min(1, evAt / bossDue) * 1000)}`;
    set('eventSpot', spotKey, () => {
      const mark = $('#dawn-event');
      if (!ev) return;
      if (spot) {
        mark.style.left = '';
        mark.style.setProperty('--seg', String(spot.seg));
        mark.style.setProperty('--segs', String(nightActs.acts));
        mark.style.setProperty('--f', (Math.round(spot.frac * 100) / 100).toFixed(2));
      } else {
        mark.style.left = `${(Math.min(1, evAt / bossDue) * UI_BOSS_MARK * 100).toFixed(2)}%`;
      }
    });
    // 새벽 바 읽기 도우미: 막 막대면 막 · 보스까지, 사건이 있으면 그 몫을 붙인다(옛 새벽 바는 "새벽까지, …")
    const evLabel = uiDawnEventLabel(ev);
    set('dawnLabel', nightActs ? [uiNightActsLabel(nightActs), evLabel].filter(Boolean).join(', ') : evLabel ? `진행, ${evLabel}` : '진행', value => {
      $('#dawn').setAttribute('aria-label', value);
    });

    // v0.15 B 불씨 심지: 불씨가 준비된 채 엄지를 계속 대고 있으면(heat.hint), 또는 연습 무리에서 준비되면 아래쪽 1/3에
    // 큰 "손을 떼면 펑!". 절대 위치 + 투명도로만 켜고 꺼서 다른 HUD의 배치를 밀지 않는다. 카드 고르는 중에는 숨긴다.
    const practice = s.practice;
    const liftOn = s.phase === 'playing' && Boolean((s.heat && s.heat.hint === true) || (practice && practice.kind === 'graze' && practice.phase === 'ready'));
    set('lift', liftOn, value => {
      liftCue.classList.toggle('on', value);
      liftCue.setAttribute('aria-hidden', String(!value));
    });

    // v0.21 막 사이 숨 고르기(D5): hud.actBreak(남은 초) 동안 위쪽 가운데 "숨 고르기 N". HUD에 그 칸이 없으면 actBreak 사건의 dur로 센다
    const breathLeft = typeof s.actBreak === 'number'
      ? Math.max(0, s.actBreak)
      : run.breathUntil ? Math.max(0, (run.breathUntil - performance.now()) / 1000) : 0;
    set('breath', s.phase === 'ended' ? 0 : Math.ceil(breathLeft), (value, before) => {
      breathChip.hidden = !value;
      hud.classList.toggle('breath-on', Boolean(value));
      if (!value) {
        // v0.28 쉼이 끝날 때 새 적을 한 번 더 알리던 띠는 뺐다(쉼이 시작될 때 "2막 · 거미 출현"을 이미 크게 보였다)
        run.breathUntil = 0;
        run.breathAct = 0;
        run.nuriPending = false;
        breathChip.innerHTML = '';
        return;
      }
      if (!before) {
        breathChip.innerHTML = `<i class="bc-glow" aria-hidden="true"></i><span aria-hidden="true">${uiEsc(GROWTH_COPY.actBreak.label)}</span><b id="breath-left" aria-hidden="true">${value}</b>`;
        uiRestart(breathChip, 'show');
      } else {
        $('#breath-left').textContent = String(value);
      }
      breathChip.setAttribute('aria-label', uiFill(GROWTH_COPY.actBreak.aria, { n: value }));
    });

    // 팁 줄: 이름 있는 주민이 말하면 얼굴을 앞에 붙여 말풍선처럼 보인다(화자가 화면 밖에 있어도 누가 말하는지 보이게).
    // 금빛·눈부신 배너가 떠 있는 동안에는 팁을 숨긴다(보상 순간의 글자 겹침 방지, 검토 회의 P0-5).
    const goldBanner = run.goldBannerUntil && performance.now() < run.goldBannerUntil;
    const hintRaw = s.phase === 'cards' || s.phase === 'chest' || goldBanner ? '' : (s.hint || '');
    // v0.21 코어 안내 줄(봉인 · 둥지 · 일어서기 · 숨 고르기 누리 한마디)과 경고 띠가 같은 말이면 띠 하나만(띠는 실시간, 안내 줄은 판 시간이라
    // 카드 창 · 멈춤 뒤에 같은 말이 다시 보일 수 있었다)
    const hintText = hintRaw && (run.hintQuiet.get(hintRaw) || 0) > performance.now() ? '' : hintRaw;
    const speaker = hintText && s.hintSpeaker ? s.hintSpeaker : '';

    // 밤의 보스: 나오기 전에는 밤 정의로(새벽 바 표식), 나오면 bossType으로. v0.22 막 보스(hud.actBoss)가 있으면 그 종류
    const nightId = s.night?.id || 'orchard';
    const actBoss = s.actBoss && typeof s.actBoss === 'object' && s.actBoss.kind ? s.actBoss : null;
    const bossKind = actBoss ? actBoss.kind : UI_BOSS_ICON[s.bossType] ? s.bossType : UI_NIGHT_BOSS[nightId] || 'beetle';
    const bossName = bossTitle((actBoss && actBoss.look) || 1, vnBossName(bossKind)); // v0.33 '푸른 장수풍뎅이'
    set('bossKind', bossKind, value => {
      const glyph = uiActBossIcon(value);
      $('#dawn-boss').innerHTML = glyph;
      $('#boss-icon').innerHTML = uiBossFace(value);
      $('#boss-row').dataset.boss = value;
    });
    set('bossName', bossName, value => { $('#boss-name').textContent = value; });
    // 잠깐 뜨는 이름표(판 시작의 밤 이름, 보스 등장의 보스 이름)는 힌트·배너가 없을 때만 뜬다.
    // 막혀 있으면 몇 초까지 기다렸다가 조용해지면 뜨고, 그래도 안 되면 건너뛴다.
    const now = performance.now();
    const quiet = !hintText && !hud.classList.contains('banner-on') && !hud.classList.contains('wave-on') && s.phase === 'playing';
    set('night', nightId, () => {
      run.nightDue = !s.firstNight && s.t < 1.5 ? now + UI_LABEL_WAIT_MS : 0;
    });
    if (run.nightDue) {
      if (now > run.nightDue) run.nightDue = 0;
      else if (quiet) {
        run.nightDue = 0;
        if (introduced !== (s.step || 1)) showNightCard(nightId, s.night?.name, s.step || 1);
        introduced = 0;
      }
    }

    const bossVisible = Boolean(actBoss) || (s.bossHp !== null && s.bossHp !== undefined);
    set('boss', bossVisible, value => {
      const row = $('#boss-row');
      row.hidden = !value;
      endBossName();
      // 보스 이름표: 등장 순간에만 몇 초. 그 뒤는 아이콘 + 막대만.
      run.bossNameDue = value ? now + UI_LABEL_WAIT_MS : 0;
      run.bossNameT = value ? (Number(s.t) || 0) + UI_LABEL_WAIT_MS / 1000 : 0;
      if (value) uiRestart(row, 'enter');
    });
    if (run.bossNameDue && bossVisible) {
      // 기다림은 실제 시간과 판 시간이 둘 다 지나야 끝난다(느린 기기 · 부하에서 판 시간이 늦게 흘러 보스 공략 한 줄(3.6초)이 실제로는
      // 8초 넘게 남아도 이름표를 건너뛰지 않게)
      if (now > run.bossNameDue && !((Number(s.t) || 0) < run.bossNameT)) run.bossNameDue = 0;
      else if (quiet) {
        run.bossNameDue = 0;
        $('#boss-row').classList.add('named');
        bossNameTimer = setTimeout(endBossName, UI_BOSS_NAME_MS);
      }
    }
    if (bossVisible) {
      const bossRatio = actBoss ? Math.max(0, Math.min(1, (Number(actBoss.hp) || 0) / Math.max(1, Number(actBoss.maxHp) || 1))) : s.bossHp;
      set('bossFill', Math.round(bossRatio * 400), value => {
        uiBarFill($('#boss-fill'), value / 4);
        uiRestart($('#boss-row'), 'hurt');
      });
      set('bossPhase2', actBoss ? Boolean(actBoss.enraged) : s.bossPhase2, value => { $('#boss-row').classList.toggle('rage', Boolean(value)); });
    }
    // v0.22 남은 우리 · 성남(설계 §3.3): 작은 표와 읽기 도우미 한 줄. v0.23: 껍데기 표시(자물쇠 · 막대 무늬)는 지웠다
    const cages = actBoss ? Math.max(0, Math.round(Number(actBoss.cagesLeft) || 0)) : 0;
    const enraged = Boolean(actBoss && actBoss.enraged);
    set('bossCages', `${cages}|${enraged ? 1 : 0}|${bossVisible ? Math.round(Number(bossRatio100(actBoss, s)) || 0) : -1}`, () => {
      const row = $('#boss-row');
      row.classList.toggle('enraged', enraged);
      const cageEl = $('#boss-cages');
      cageEl.hidden = !cages;
      cageEl.innerHTML = cages ? `<i aria-hidden="true">${icon('people')}</i><b>${cages}</b>` : '';
      row.setAttribute('aria-label', uiActBossLabel(bossName, bossVisible ? bossRatio100(actBoss, s) : 0, cages, enraged));
    });
    // v0.22 금빛 예고 원 안에 보스가 들어왔다(hud.preview.bossIn, 원은 캔버스): 보스 그림 + "지금 맡겨!" 한 줄(폭발이 보스도 때린다)
    const bossIn = Boolean(s.preview && typeof s.preview === 'object' && s.preview.bossIn) && s.phase === 'playing';
    set('bossIn', bossIn, value => {
      const chip = $('#boss-in');
      chip.hidden = !value;
      hud.classList.toggle('boss-in-on', value);
      if (!value) return;
      chip.innerHTML = `<i aria-hidden="true">${uiActBossIcon(bossKind)}</i><span aria-hidden="true">${uiEsc(uiV22Text('preview.bossIn'))}</span>`;
      chip.setAttribute('aria-label', `${uiV22Text('preview.bossInAria')}. ${uiV22Text('preview.bossIn')}`);
      uiRestart(chip, 'show');
    });

    // v0.19 중간 보스(왕밤송이): 이름 + 막대. 나타나는 순간 이름이 크게 펼쳐졌다가 짧아진다.
    const mid = s.midboss && typeof s.midboss === 'object' && !actBoss ? s.midboss : null;
    set('midboss', Boolean(mid), value => {
      midRow.hidden = !value;
      clearTimeout(midNameTimer);
      midRow.classList.toggle('named', value);
      if (value) {
        uiRestart(midRow, 'enter');
        midNameTimer = setTimeout(() => midRow.classList.remove('named'), UI_BOSS_NAME_MS);
      }
    });
    if (mid) {
      set('midName', mid.name || '왕밤송이', value => {
        $('#midboss-name').textContent = value;
        midRow.setAttribute('aria-label', `${value} 체력`);
      });
      // v0.21 중간 보스 종류(hud.midboss.kind): 왕거미면 막대 앞 그림을 바꾼다
      set('midKind', mid.kind || 'kingBurr', value => {
        midRow.dataset.kind = value;
        midRow.querySelector('.boss-icon').innerHTML = uiBossFace(value);
      });
      set('midFill', Math.round(Math.max(0, Math.min(1, mid.hp ?? 1)) * 400), (value, before) => {
        uiBarFill($('#midboss-fill'), value / 4);
        if (before !== undefined) uiRestart(midRow, 'hurt');
      });
      set('midPhase2', Boolean(mid.phase2), value => midRow.classList.toggle('rage', value));
    }
    set('bossOn', bossVisible || Boolean(mid), value => hud.classList.toggle('boss-on', value));

    // v0.19 물결 예고 띠(나방이 에워싼다!): 예고 동안 깜빡인다. 물결이 시작되면 물러나고 시작 안내는 코어 힌트가 맡는다.
    set('waveWarn', wave && wave.warning ? `${wave.index}:${wave.kind}` : '', value => {
      if (value) showAlert(uiEventAlert({ type: 'waveWarning', index: wave.index, kind: wave.kind }));
      else {
        if (run.alertQueue) run.alertQueue = run.alertQueue.filter(item => !item.alert.hold);
        if (alertKey.startsWith('wave:')) hideWave();
      }
    });

    // v0.19 다시 뽑기 남은 수(카드 창이 열려 있으면 단추 숫자를 고친다)
    set('rerolls', Number.isFinite(s.rerolls) ? s.rerolls : null, value => {
      run.rerolls = value;
      updateReroll();
    });

    // v0.19 상자: phase 'chest'이고 보상이 있으면 열림 연출. 판으로 돌아오면 닫는다.
    if (s.phase === 'chest' && s.chest && Array.isArray(s.chest.rewards)) {
      // 상자 id가 있으면 그것으로(같은 보상 상자가 연달아 와도 따로 연다), 없으면 보상 모양으로 가린다
      const key = s.chest.id != null ? `id:${s.chest.id}` : `${s.chest.gold ? 'g' : 'n'}:${s.chest.rewards.map(r => `${r.id}:${r.level ?? ''}:${r.kind || ''}`).join(',')}`;
      if (run.chestKey !== key) showChest(s.chest, key);
    } else if (run.chestKey !== null) {
      hideChest();
    }

    // v0.23 지금 할 일(hud.objective { key, text, tone, icon }: main.js가 core/objective.js로 고르고 1초 안에 흔들리지 않게 고른다).
    // 위쪽 HUD 아래 고정 자리에 한 줄. 바뀔 때만 다시 그리고(깜빡임 없음), 힌트 · 띠 · 이름표는 그 아래로 내려간다(.hud.obj-on → --band)
    const obj = s.objective && typeof s.objective === 'object' && s.objective.text && !['dawn', 'fallen', 'ended'].includes(s.phase) ? s.objective : null;
    set('objective', obj ? `${obj.key}|${obj.text}|${obj.tone || ''}|${obj.icon || ''}` : '', (value, before) => {
      const el = $('#objective');
      el.hidden = !obj;
      // v0.27 보스전: "왕밤송이 처치하기"는 보스 막대(이름)가 대신한다 → 위쪽 줄이 얇아져 보스가 덜 가린다
      const bossLine = Boolean(obj && obj.tone === 'boss');
      el.hidden = !obj || bossLine;
      hud.classList.toggle('obj-on', Boolean(obj) && !bossLine);
      if (!obj) return;
      el.className = `objective tone-${obj.tone || 'guide'}`;
      el.querySelector('.obj-icon').innerHTML = obj.fuse ? uiFuseBadge(obj.fuse.weapon, obj.fuse.el) : uiIconOr(obj.icon || 'arrow', 'arrow'); // v0.28 진화 준비: 진화할 무기 그림
      el.querySelector('.obj-text').textContent = obj.text;
      el.setAttribute('aria-label', `지금 할 일: ${obj.text}`);
      if (before) uiRestart(el, 'swap');
    });

    // v0.26 사건 칸(hud.quest { id, title, done, total, left, dur, reward }, 설계 v026 §5.1): "지금 할 일" 줄 바로 아래.
    // 할 일과 진행(손주 찾기 2/4) · 남은 시간 · 보상 줄 · 줄어드는 막대. 칸이 뜨면 힌트 · 띠 자리가 그만큼 내려간다(.hud.quest-on → --qb)
    const quest = s.quest && typeof s.quest === 'object' && s.quest.title && !['dawn', 'fallen', 'ended'].includes(s.phase) ? s.quest : null;
    // v0.31 등대 습격은 남은 시간이 없다(left null): 시간 자리를 비우고 막대는 잡은 만큼 찬다
    const questTimed = Boolean(quest) && quest.left !== null;
    const questLeft = questTimed ? Math.ceil(Math.max(0, quest.left || 0)) : 0;
    set('quest', quest ? `${quest.id}|${quest.title}|${quest.done}/${quest.total}|${questLeft}|${quest.reward || ''}` : '', (value, before) => {
      const el = $('#quest');
      el.hidden = !quest;
      hud.classList.toggle('quest-on', Boolean(quest));
      if (!quest) return;
      el.className = `quest${questTimed && questLeft <= 10 ? ' hurry' : ''}${quest.tone === 'danger' ? ' danger' : ''}`;
      el.querySelector('.q-icon').innerHTML = uiIconOr(quest.id === 'raid' ? 'gnawer' : UI_EVENT_ICON[quest.id] || 'people', 'people');
      el.querySelector('.q-title').textContent = quest.title;
      el.querySelector('.q-count').textContent = `${quest.done}/${quest.total}`;
      el.querySelector('.q-left').textContent = questTimed ? formatTime(questLeft) : '';
      el.querySelector('.q-reward').textContent = quest.reward ? `보상: ${quest.reward}` : '';
      el.setAttribute('aria-label', `${quest.title} ${quest.done}/${quest.total}${questTimed ? `, ${questLeft}초 남음` : ''}${quest.reward ? `. 보상: ${quest.reward}` : ''}`);
      if (before && before.split('|')[0] !== quest.id) uiRestart(el, 'swap');
    });
    if (quest) $('#quest-fill').style.width = `${Math.max(0, Math.min(100, (questTimed ? (quest.left || 0) / Math.max(1, quest.dur || 1) : quest.done / Math.max(1, quest.total)) * 100)).toFixed(1)}%`;

    set('hint', `${speaker}|${s.hintTone || ''}|${hintText}`, () => {
      const hint = $('#hint');
      hint.hidden = !hintText;
      hud.classList.toggle('hint-on', Boolean(hintText));
      if (!hintText) return;
      // 힌트가 오면 잠깐 뜬 이름표(밤 이름·보스 이름)는 물러난다(같은 띠에 글자 하나).
      hideNightCard();
      endBossName();
      if (speaker) {
        const said = hintText.match(/^([^:：]{1,10})[:：]\s*(.+)$/);
        const name = said ? said[1] : UI_SPEAKER_NAMES[speaker] || '';
        hint.className = 'hint speech';
        hint.innerHTML = `<span class="hint-face" aria-hidden="true">${uiSpeakerFace(speaker)}</span><span class="hint-say">${name ? `<b class="hint-name">${uiEsc(name)}:</b> ` : ''}${uiEsc(said ? said[2] : hintText)}</span>`;
      } else {
        const tone = s.hintTone && UI_HINT_TONE[s.hintTone] ? UI_HINT_TONE[s.hintTone] : s.hintTone === null || s.hintTone === 'plain' ? '' : /꼬리/.test(hintText) ? 'danger' : /등대/.test(hintText) ? 'guide' : /금빛/.test(hintText) ? 'golden' : '';
        hint.className = `hint${tone ? ` ${tone}` : ''}`;
        hint.textContent = hintText;
      }
      uiRestart(hint, 'pop');
    });
  }

  // ── 경고 띠: 힌트 띠 자리에 짧은 한 줄(물결 예고·우두머리·중간 보스·보스 예고·등대 위험). 떠 있는 동안 힌트는 숨는다.
  // 같은 열쇠가 다시 오면 무시하고(HUD와 사건이 같은 물결을 두 번 알려도 한 번만), 새 경고가 오면 바꿔 단다 ──
  function showAlert(alert) {
    if (!alert || hud.hidden) return;
    if (alert.key && alert.key === alertKey && !waveEl.hidden) return;
    // v0.27 보스가 쓰러지고 불씨가 날아오는 동안 온 띠(봉인 상자 안내 등)는 불씨 띠와 카드 창 뒤로 미룬다. 위험 띠는 바로
    if (cineShown && alert.tone !== 'danger') { queueAlert(alert); return; }
    if (hud.classList.contains('guide-big')) { queueAlert(alert); return; } // v0.40 공격 안내를 읽는 동안은 시간이 거의 서 있다: 다 읽은 뒤에
    const now = performance.now();
    const unread = alertNow && !waveEl.hidden ? UI_ALERT_MIN_MS - (now - alertAt) : 0;
    if (unread > 0 && alert.tone !== 'danger' && !(alert.hold && alertNow.hold)) { // 물결 예고는 다음 물결 예고가 바로 잇는다
      queueAlert(alert);
      clearTimeout(waveTimer);
      waveTimer = setTimeout(hideWave, unread);
      return;
    }
    if (unread > 0 && !alertNow.hold) queueAlert(alertNow, true);
    alertNow = alert;
    alertAt = now;
    if (alert.text) run.hintQuiet.set(alert.text, performance.now() + UI_HINT_QUIET_MS);
    clearTimeout(waveTimer);
    alertKey = alert.key || '';
    waveEl.className = `wave-banner tone-${alert.tone || 'danger'}${alert.hold ? ' warn' : ' go'}${alert.sub ? ' two' : ''}`; // two = 두 줄(아래 표시들이 더 내려간다)
    // 그림: 얼굴(누리 등) · 이미 그린 그림(v0.21 봉인·무기, svg) · 아이콘 이름(glyph)
    const art = alert.face
      ? `<i class="wb-face" aria-hidden="true">${faceSvg(alert.face)}</i>`
      : `<i class="wb-icon" aria-hidden="true">${alert.svg || icon(alert.glyph || 'moth')}</i>`;
    // v0.26 둘째 줄(sub): 보스가 붙잡고 있는 것(이야기 한 줄)
    waveEl.innerHTML = alert.sub
      ? `${art}<span class="wb-lines"><span>${uiEsc(alert.text)}</span><small class="wb-sub">${uiEsc(alert.sub)}</small></span>`
      : `${art}<span>${uiEsc(alert.text)}</span>`;
    waveEl.hidden = false;
    hud.classList.add('wave-on');
    hideNightCard();
    endBossName();
    if (waveEl.scrollWidth > waveEl.clientWidth + 1) waveEl.classList.add('tight'); // 좁은 화면에서 넘치면 글자를 줄이고 줄을 바꾼다
    uiRestart(waveEl, 'show');
    // 물결 예고는 HUD가 예고를 끝낼 때 닫는다(없으면 길게 두었다 닫는다)
    waveTimer = setTimeout(hideWave, run.alertQueue && run.alertQueue.length ? UI_ALERT_MIN_MS : alert.hold ? 6000 : alert.ms || UI_ALERT_MS);
  }

  // 미뤄 둘 띠를 줄 세운다(first = 맨 앞에). 같은 띠는 한 번만, 넘치면 오래 기다린 것부터 버린다
  function queueAlert(alert, first = false) {
    const item = { alert, at: performance.now() };
    const rest = (run.alertQueue || []).filter(other => !alert.key || other.alert.key !== alert.key);
    run.alertQueue = (first ? [item, ...rest] : [...rest, item]).slice(-3);
  }

  function hideWave() {
    clearTimeout(waveTimer);
    alertKey = '';
    waveEl.hidden = true;
    waveEl.className = 'wave-banner';
    hud.classList.remove('wave-on');
    flushAlerts();
  }

  // v0.27 미뤄 둔 띠: 띠 자리가 비고 카드 창이 없을 때 하나씩(12초 지난 것은 버린다)
  function flushAlerts() {
    if (!run.alertQueue || !run.alertQueue.length || cineShown || hud.classList.contains('guide-big') || hud.hidden || uiCardsOpen() || !waveEl.hidden) return;
    const item = run.alertQueue.shift();
    if (performance.now() - item.at < 12000) showAlert(item.alert);
  }

  // ── v0.21 막 전환 큰 글씨(actChange · banner.js): 화면 가운데 위쪽에 "2막" + "달밤"을 2초. 패널 없이 글자만(누르는 것을 막지 않는다) ──
  // 카드 창(막 선물 · 레벨업)이 떠 있나(닫히는 중이면 아니다)
  const uiCardsOpen = () => !cards.hidden && !cards.classList.contains('leaving');
  function showActBanner(event) {
    if (hud.hidden) return;
    const model = uiActBannerModel(event, run.night);
    // 카드 창이 떠 있으면 창이 닫힌 뒤로 미룬다(실제 판은 2막·3막 시작과 같은 순간 막 선물 창이 열린다: 가운데 큰 글씨가 카드 제목을 덮지 않게)
    // v0.27 보스가 쓰러진 직후(불씨가 날아오는 동안)도 미룬다: 창이 닫힌 뒤, 창이 안 열리면 몇 초 뒤
    // v0.40 진화 · 각성하는 순간에도 미룬다: 가운데서 피어나는 무기 그림이 막 이름을 덮었다(끝나면 uiFusing이 띄운다)
    if (uiCardsOpen() || cineShown || fusingNow || event.later) {
      run.bannerAct = model.act;
      run.bannerLater = { act: model.act, sea: event.sea, at: performance.now() };
      if (event.later) setTimeout(flushActBanner, 5200);
      return;
    }
    // 바다 이름과 "대폭발"은 같은 자리에 뜬다: 폭발 글자가 먼저, 바다 이름은 그다음
    if (event.sea && hud.classList.contains('banner-on')) {
      run.bannerLater = { act: model.act, sea: event.sea, at: (run.bannerLater && run.bannerLater.at) || performance.now() };
      setTimeout(flushActBanner, 450);
      return;
    }
    run.bannerLater = null;
    clearTimeout(actTimer);
    actBanner.innerHTML = `<i class="ab-line" aria-hidden="true"></i><b class="ab-big">${uiGx(model.big)}</b>${model.sub ? `<span class="ab-sub">${uiEsc(model.sub)}</span>` : ''}<i class="ab-line" aria-hidden="true"></i>`;
    actBanner.className = `act-banner act-${model.act}${model.sea ? ' sea' : ''}`;
    actBanner.setAttribute('aria-label', model.label);
    actBanner.hidden = false;
    hud.classList.add('act-on'); // 큰 글씨가 떠 있는 2초 동안 숨 고르기 줄은 물러난다(겹침 방지)
    run.bannerAct = model.act;
    run.bannerSea = event.sea;
    run.bannerShownAt = performance.now();
    hideNightCard();
    uiRestart(actBanner, 'show');
    actTimer = setTimeout(hideActBanner, model.ms);
  }

  function hideActBanner() {
    clearTimeout(actTimer);
    hud.classList.remove('act-on');
    actBanner.hidden = true;
    actBanner.className = 'act-banner';
    actBanner.innerHTML = '';
  }

  let fusingNow = false;
  // 진화 · 각성하는 순간이 시작되면 떠 있던 막 이름을 거두고, 끝나면 다시 띄운다
  function uiFusing(on) {
    if (on === fusingNow) return;
    fusingNow = on;
    if (!on) { setTimeout(flushActBanner, 300); return; }
    if (actBanner.hidden) return;
    run.bannerLater = { act: run.bannerAct || 1, sea: run.bannerSea, at: performance.now() };
    hideActBanner();
  }

  // 미뤄 둔 막 큰 글씨: 카드 창이 모두 닫히면 띄운다(창이 너무 오래 열려 있었으면, 15초 넘게 지났으면 건너뛴다)
  function flushActBanner() {
    const later = run.bannerLater;
    if (!later || hud.hidden || uiCardsOpen() || cineShown || fusingNow) return;
    run.bannerLater = null;
    if (performance.now() - later.at <= 15000) showActBanner({ act: later.act, sea: later.sea });
  }

  // ── v0.21 막 선물(D5, 작가 §2.5): actGift 사건 뒤 처음 열리는 카드 창은 제목이 "달밤 선물!"(그 막 이름).
  // 창이 먼저 열려 있으면(사건 순서가 반대) 제목만 바꾼다 ──
  const uiGiftActName = act => (GROWTH_COPY.acts[act] ? GROWTH_COPY.acts[act].name : '');
  const uiActGiftHead = act => `<p class="cards-title act-title"><span class="at-text"><i class="at-moon" aria-hidden="true">${icon('moon')}</i>${uiEsc(uiFill(GROWTH_COPY.actBreak.giftTitle, { act: uiGiftActName(act) }))}</span><span class="cards-sub act-sub">${uiEsc(GROWTH_COPY.actBreak.giftSub)}</span></p>`;
  function markActGift(act) {
    run.actGift = act || run.breathAct || run.bannerAct || true;
    if (cards.hidden || cards.classList.contains('gold') || cards.classList.contains('leaving')) return;
    const title = cards.querySelector('.cards-title');
    if (!title) return;
    const giftAct = run.actGift === true ? 0 : run.actGift;
    title.outerHTML = uiActGiftHead(giftAct);
    cards.classList.add('act-gift');
    cards.setAttribute('aria-label', uiFill(GROWTH_COPY.actBreak.giftAria, { act: uiGiftActName(giftAct) }));
    run.actGift = false;
  }

  // ── v0.21 숨 고르기 누리 한마디(작가 §2.5, PM: 누리 한마디만): 막 선물을 고른 뒤(창이 없으면 막 큰 글씨 뒤) 누리 얼굴과 함께 띠로 한 번.
  // 코어도 쉼 시작에 같은 말을 안내 줄로 띄우지만(director announce), 막 선물 창이 그 위를 덮고 같은 순간의 다른 안내(봉인 맡김 등)에
  // 덮여 사라지기도 해서 UI가 창이 닫힌 뒤 띠로 한 번 보장한다. 안내 줄의 같은 말은 쉬게 한다(hintQuiet) ──
  const uiBreathLine = act => {
    const lines = act && GROWTH_COPY.actBreak.nuri && GROWTH_COPY.actBreak.nuri[run.char || 'pio'];
    return (lines && lines[act]) || '';
  };
  function sayBreathNuri() {
    if (!run.nuriPending || hud.hidden || !cards.hidden) return;
    const act = run.breathAct;
    const text = uiBreathLine(act);
    run.nuriPending = false;
    if (text) showAlert({ key: `breathNuri:${act}`, text, tone: 'info', face: 'nuri', ms: 3200 });
  }

  // ── 판 시작 밤 이름표: 힌트 자리에 "[밤 아이콘] 불씨 과수원"을 잠깐. 힌트·배너가 오면 바로 물러난다 ──
  // v0.27 2단계부터는 "2단계 바람 부는 밤" + 달라지는 규칙 한 줄(불씨 능력 창은 이것을 읽고 난 뒤에 열린다: core lighthouse EMBER_OPEN_STEP)
  function showNightCard(night, name, step = 1) {
    const card = $('#night-card');
    if (!name) return;
    const info = uiStepOf(step);
    const line = '<i class="nc-line" aria-hidden="true"></i>';
    card.innerHTML = step > 1
      ? `<span class="nc-top"><b class="nc-big">${step}<small>단계</small></b><span class="nc-icon" aria-hidden="true">${icon(UI_STEP_ICON[info.id])}</span><span class="nc-name">${uiEsc(info.name)}</span></span><span class="nc-rule">${uiStepMob(step, night) || uiEsc(uiStepRule(step, night))}</span>${uiStepPenalty(step, night) ? `<span class="nc-penalty"><small>페널티</small>${uiEsc(uiStepPenalty(step, night))}</span>` : ''}<span class="nc-hard">${uiEsc([uiStepHard(step), uiStepHeal(step, night)].filter(Boolean).join(' · '))}</span>`
      : `${line}<span class="nc-icon" aria-hidden="true">${icon(UI_NIGHT_ICON[night] || 'tree')}</span><span class="nc-name">${uiEsc(name)}</span>${line}`;
    card.className = `night-card night-${night}${step > 1 ? ` has-step s-${info.id}` : ''}`;
    card.hidden = false;
    uiRestart(card, 'show');
    clearTimeout(nightTimer);
    nightTimer = setTimeout(hideNightCard, step > 1 ? UI_STEP_CARD_MS : UI_NIGHT_CARD_MS);
  }

  function hideNightCard() {
    clearTimeout(nightTimer);
    const card = $('#night-card');
    if (card.hidden) return;
    card.hidden = true;
    card.className = 'night-card';
    card.innerHTML = '';
  }

  // 보스 이름표를 접는다(아이콘 + 막대만 남는다).
  function endBossName() {
    clearTimeout(bossNameTimer);
    $('#boss-row').classList.remove('named');
  }

  // ── 맡기기 배너. 보통은 줄 길이(1~3 / 4~7 / 8+)에 따라 크기·빛·시간이 커지고, 금빛·눈부신은 그 위 등급(금빛 명판) ──
  function bankBanner(event) {
    const banner = $('#bank-banner');
    if (!banner || hud.hidden) return;
    hideNightCard();
    endBossName();
    // 바다 이름이 떠 있을 때 터지면 이름이 물러난다. 방금 뜬 이름이면 폭발 글자가 지나간 뒤에 다시 띄운다
    if (!actBanner.hidden && run.bannerSea) {
      if (performance.now() - (run.bannerShownAt || 0) < 1100) {
        run.bannerLater = { act: run.bannerAct || 1, sea: run.bannerSea, at: performance.now() };
        setTimeout(flushActBanner, 900);
      }
      hideActBanner();
    }
    // v0.28 "충전 중"은 한 판에 두 번까지만(그 뒤로는 등대 둘레의 충전 원이 말한다)
    if (event.charged === false) run.waitNotes = (run.waitNotes || 0) + 1;
    const model = uiBannerModel(event, { waitNote: (run.waitNotes || 0) <= UI_WAIT_NOTES });
    // 눈부신 귀환은 금빛 창이 두 번 열린다(창 제목에 1/2, 2/2).
    run.goldChain = model.gold ? { total: model.tier === 'dazzling' ? 2 : 1, shown: 0 } : run.goldChain;
    const sep = '<i class="bb-sep" aria-hidden="true">·</i>';
    const part = item => `<span class="bb-${item.cls}">${uiEsc(item.text)}</span>`;
    const subline = model.sub.length ? `<span class="bb-sub">${model.sub.map(part).join(sep)}</span>` : '';
    // 글꼴에 ♥가 없어 회복은 하트 아이콘, 등대 회복은 등대 아이콘을 앞에 붙인다
    const tagIcon = { heal: 'heart', repair: 'tower' };
    const tags = model.tags.map(item => `<span class="bb-tag ${item.cls}">${tagIcon[item.cls] ? `<i class="bb-ic" aria-hidden="true">${icon(tagIcon[item.cls])}</i>` : ''}${uiEsc(item.text)}</span>`).join('');
    banner.className = `bank-banner ${model.gold ? `gold ${model.tier}` : `tier-${model.size}`}${model.tier === 'quiet' ? ' idle' : ''}`;
    // 눈부신 귀환: 명판 둘레에 별이 번갈아 터진다(금빛과 한눈에 구분).
    const sparks = model.tier === 'dazzling' ? [1, 2, 3, 4].map(n => `<i class="bb-spark s${n}" aria-hidden="true"></i>`).join('') : '';
    banner.innerHTML = `<p class="bb-line">${model.main.map(item => `<span class="bb-${item.cls}">${uiGx(item.text)}</span>`).join(sep)}</p>${subline || tags ? `<p class="bb-tags">${subline}${tags}</p>` : ''}${sparks}`;
    banner.hidden = false;
    run.goldBannerUntil = model.gold ? performance.now() + model.duration : 0;
    fitBanner(banner);
    bannerFloor = banner.offsetTop + banner.offsetHeight; // 움직임(transform)을 뺀 제자리
    hud.classList.add('banner-on');
    uiRestart(banner, 'show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(hideBanner, model.duration);
  }

  // 긴 배너(이름·장날이 붙은 금빛 등)는 화면 폭에 맞춰 글자를 줄인다(가로 넘침 방지).
  function fitBanner(banner) {
    banner.style.setProperty('--fit', '1');
    const room = hud.clientWidth - 20;
    const widest = Math.max(0, ...[...banner.querySelectorAll('.bb-line, .bb-tags')].map(el => el.offsetWidth));
    if (room > 0 && widest > room) banner.style.setProperty('--fit', String(Math.max(0.6, Math.floor((room / widest) * 100) / 100)));
  }

  function hideBanner() {
    clearTimeout(bannerTimer);
    const banner = $('#bank-banner');
    banner.hidden = true;
    bannerFloor = 0;
    banner.className = 'bank-banner';
    hud.classList.remove('banner-on');
  }

  // ── 레벨업 카드(v0.20 아래쪽 창, 넓은 카드 세로 목록): 고른 카드의 작은 등불에 불이 붙는다. 종류마다 띠·색·받침이 다르다(bag.js).
  // v0.20: 세로 목록(넓은 카드 셋)으로 바꿔 설명(desc)과 수치(지금 → 고른 뒤)를 싣는다. 머리 줄 오른쪽에 "다시 뽑기 (N)"
  // (금빛 창·남은 수 0이면 숨김). 금빛 창은 금테 머리띠와 금빛 카드 ──
  function updateReroll() {
    const button = cards.querySelector('#reroll-btn');
    if (!button) return;
    const n = run.rerolls;
    const on = Number.isFinite(n) && n > 0;
    button.hidden = !on;
    cards.classList.toggle('has-reroll', on);
    if (!on) return;
    button.querySelector('.rr-n').textContent = String(n);
    button.setAttribute('aria-label', `다시 뽑기, ${n}번 남음`);
  }

  function showCards(offer, opts = {}) {
    clearTimeout(cardsLeaveTimer);
    clearTimeout(rerollTimer);
    cardToken += 1;
    // v0.21 막 큰 글씨가 떠 있으면 접어 두었다가 창이 닫힌 뒤 다시 띄운다(카드 제목과 겹치지 않게)
    if (!actBanner.hidden) {
      run.bannerLater = { act: run.bannerAct || 1, sea: run.bannerSea, at: performance.now() };
      hideActBanner();
    }
    const token = cardToken;
    if (opts && Number.isFinite(opts.rerolls)) run.rerolls = opts.rerolls;
    stopEmberArt();
    const ember = offer.some(card => card.kind === 'ember'); // v0.27 불씨 능력 창
    const form = offer.some(card => card.kind === 'form'); // v0.27 진화 갈래 창(둘 중 하나)
    const gold = !form && offer.some(card => card.gold);
    const gift = offer.find(card => uiCatOf(card) === 'gift');
    // 무기 카드의 "진화 준비!"는 짝 장비를 이미 가졌는지로 정한다(마지막 HUD 값)
    const ctx = { gear: new Set((lastHud && lastHud.items && Array.isArray(lastHud.items.gear) ? lastHud.items.gear : []).filter(g => g && g.level > 0).map(g => g.id)) };
    let head;
    // v0.21 막 선물(D5): actGift 사건 뒤 처음 열린 창(또는 코어가 창에 표시를 달아 줄 때)
    const kit = ember || form ? null : uiKitWindow(offer); // v0.28 주워 쓰는 판의 창: start · level · gold · fuse
    if (ember || kit) run.actGift = false; // 막 선물은 불씨 능력이 대신한다
    const actGift = !gold && !ember && !form && Boolean(run.actGift || opts.actGift || offer.some(card => card && card.actGift));
    const giftAct = actGift ? (Number.isFinite(opts.actGift) ? opts.actGift : run.actGift === true ? run.breathAct : run.actGift || run.breathAct) : 0;
    if (actGift) run.actGift = false;
    if (kit) {
      if (kit === 'level') run.offers += 1;
    } else if (gold) {
      const chain = run.goldChain;
      let order = '';
      if (chain && chain.shown < chain.total) {
        chain.shown += 1;
        if (chain.total > 1) {
          order = `<span class="gt-order">${chain.shown}/${chain.total}</span>`;
        }
      }
      head = `<p class="cards-title gold-title"><span class="gt-text"><i class="gt-star" aria-hidden="true"></i>황금 카드${order}<i class="gt-star" aria-hidden="true"></i></span></p>`;
    } else if (actGift) {
      head = uiActGiftHead(giftAct);
    } else if (!ember && !form) {
      run.offers += 1;
      head = `<p class="cards-title">${gift ? '선물' : '레벨 업'}</p>`;
    }
    // 첫 판의 첫 카드에서만: 레벨 칩(빛 막대)과 카드의 관계를 한 줄로 알려 준다.
    const teach = !gold && !actGift && !ember && !form && !kit && run.firstNight && run.offers === 1 && Boolean(uiV22Text('tutorial.card'));
    if (teach) uiRestart($('#lh-chip'), 'teach');
    cards.className = `cards${teach ? ' teach' : ''}${gold ? ' gold' : ''}${actGift ? ' act-gift' : ''}${ember ? ' ember' : ''}${ember && opts.turtle ? ' sea' : ''}${form ? ' form' : ''}${kit ? ` kit kit-${kit}` : ''}`;
    cards.setAttribute('role', 'group');
    cards.setAttribute('aria-label', ember ? (opts.turtle ? '거북 장비 고르기' : '보스 능력 고르기') : kit ? uiKitAria(kit) : form ? `${uiFormTitle(offer)} 고르기` : gold ? '황금 카드 고르기' : actGift ? uiFill(GROWTH_COPY.actBreak.giftAria, { act: uiGiftActName(giftAct) }) : '카드 고르기');
    const reroll = gold ? '' : `<button class="reroll-btn" id="reroll-btn" type="button" hidden><i aria-hidden="true">${icon('reroll')}</i>다시 뽑기<b class="rr-n" aria-hidden="true">0</b></button>`;
    if (ember) cards.innerHTML = uiEmberMarkup(offer, { from: opts.from || null, n: opts.n || 1, reroll, turtle: opts.turtle || null });
    else if (form) cards.innerHTML = uiFormMarkup(offer);
    else if (kit) cards.innerHTML = uiKitMarkup(offer, { mode: kit, level: opts.level || 0, reroll: kit === 'gold' || kit === 'fuse' ? '' : reroll, later: kit === 'fuse', evo: uiKitOn(lastHud && lastHud.items) ? lastHud.items.evo : null });
    else cards.innerHTML = `<div class="cards-head">${head}${reroll}</div>
      ${teach ? `<p class="cards-sub teach-sub" id="cards-teach"><span class="cs-tower" aria-hidden="true">${icon('mote')}</span>${uiEsc(uiV22Text('tutorial.card'))}</p>` : ''}
      <div class="card-list count-${offer.length}">${offer.map((card, i) => uiCardMarkup(card, i, ctx)).join('')}</div>`;
    updateReroll();
    cards.hidden = false;
    uiRestart(cards, 'show');
    if (ember || form) emberStop = uiEmberPlay(cards, opts.char || 'pio', uiReducedMotion(), opts.turtle || null);
    else if (kit) emberStop = uiKitPlay(cards, opts.char || 'pio', uiReducedMotion());
    let locked = false;
    cards.querySelectorAll('[data-card]').forEach(button => button.addEventListener('click', () => {
      if (locked) return;
      locked = true;
      button.classList.add('lit');
      cards.classList.add('chosen');
      const id = button.dataset.card;
      // 불이 붙는 순간을 잠깐 보여 준 뒤 고른다(게임은 10% 속도라 0.24초는 체감 지연이 아니다).
      setTimeout(() => { if (token === cardToken) handlers.onCard(id); }, uiReducedMotion() ? 0 : 240);
    }));
    const laterBtn = cards.querySelector('#kc-later'); // v0.28 진화 창: 지금은 합치지 않는다
    if (laterBtn) laterBtn.addEventListener('click', () => {
      if (locked) return;
      locked = true;
      if (handlers.onFuseLater) handlers.onFuseLater();
    });
    const rerollBtn = cards.querySelector('#reroll-btn');
    if (rerollBtn) rerollBtn.addEventListener('click', () => {
      if (locked || rerollBtn.hidden) return;
      locked = true;
      cards.classList.add('rerolling');
      // 코어가 새 카드를 내면 main.js가 showCards를 다시 부른다(token이 바뀐다). 못 바꿨으면 잠시 뒤 다시 누를 수 있게 푼다.
      if (handlers.reroll) handlers.reroll();
      rerollTimer = setTimeout(() => {
        if (token !== cardToken) return;
        locked = false;
        cards.classList.remove('rerolling');
      }, 1200);
    });
  }

  function stopEmberArt() {
    if (emberStop) emberStop();
    emberStop = null;
  }

  function hideCards() {
    cardToken += 1;
    clearTimeout(cardsLeaveTimer);
    clearTimeout(rerollTimer);
    // v0.21 막 선물을 고른 뒤 누리 한마디 · 미뤄 둔 막 큰 글씨(이어서 다른 카드 창이 열리면 그 창이 닫힌 뒤로 미룬다)
    if (run.nuriPending) setTimeout(sayBreathNuri, 380);
    if (run.bannerLater) setTimeout(flushActBanner, 380);
    if (run.alertQueue && run.alertQueue.length) setTimeout(flushAlerts, run.bannerLater ? UI_ACT_BANNER_MS + 500 : 420);
    if (!cards.hidden && cards.classList.contains('chosen') && !uiReducedMotion()) {
      cards.classList.add('leaving');
      cardsLeaveTimer = setTimeout(() => {
        stopEmberArt();
        cards.hidden = true;
        cards.innerHTML = '';
        cards.className = 'cards';
      }, 220);
      return;
    }
    stopEmberArt();
    cards.hidden = true;
    cards.innerHTML = '';
    cards.className = 'cards';
  }

  // ── 상자 열림: 뚜껑이 열리고 → 그림이 룰렛처럼 돌다가 멈추고 → 보상 카드 + "받기"(handlers.claimChest).
  // 도는 동안 화면을 누르면 바로 멈춘다(기다리기 싫은 사람). 동작 줄이기면 돌지 않고 바로 보인다 ──
  function clearChestTimers() {
    chestTimers.forEach(timer => clearTimeout(timer));
    chestTimers = [];
  }

  function showChest(data, key = 'debug') {
    clearChestTimers();
    chestToken += 1;
    const token = chestToken;
    run.chestKey = key;
    const rewards = (data.rewards || []).slice(0, 3);
    chest.innerHTML = uiChestMarkup(data, lastHud && uiKitOn(lastHud.items) ? { draw: item => uiKitIcon(item, item.el || null), lines: text => text.split(' · ').map(uiKitText).join('<br>'), pool: UI_KIT_REEL } : null);
    chest.className = `chest-overlay${data.gold ? ' gold' : ''}${rewards.some(r => r.kind === 'evolution' || uiCatOf(r) === 'evolution') ? ' has-evo' : ''}`;
    chest.hidden = false;
    hideNightCard();
    const claim = chest.querySelector('#chest-claim');
    let landed = false;
    let claimed = false;
    const arm = () => {
      if (token !== chestToken) return;
      claim.disabled = false;
      chest.classList.add('armed');
      uiFocus(claim);
    };
    const land = () => {
      if (landed || token !== chestToken) return;
      landed = true;
      clearChestTimers();
      chest.classList.remove('stage-open', 'stage-spin');
      chest.classList.add('stage-land');
      const sr = chest.querySelector('#chest-sr');
      if (sr) sr.textContent = rewards.map(r => r.name).filter(Boolean).join(', ');
      const sub = chest.querySelector('#chest-sub');
      const evo = rewards.some(r => r.kind === 'evolution' || uiCatOf(r) === 'evolution');
      if (sub) {
        sub.textContent = evo ? '진화' : '';
        sub.classList.toggle('evo', evo);
      }
      chestTimers.push(setTimeout(arm, uiReducedMotion() ? 0 : UI_CHEST_ARM_MS));
    };
    if (uiReducedMotion()) land();
    else {
      // 그림마다 도는 시간: 마지막 그림이 징글 순간(landMs)에 멈추게, 앞 그림은 그보다 조금씩 먼저
      const landMs = uiChestLandMs(Boolean(data.gold));
      chest.querySelectorAll('.chest-slot').forEach((slot, i) => {
        slot.style.setProperty('--spin', `${Math.max(300, landMs - UI_CHEST_OPEN_MS - UI_CHEST_STAGGER_MS * (rewards.length - 1 - i))}ms`);
      });
      uiRestart(chest, 'stage-open');
      chestTimers.push(setTimeout(() => { if (token === chestToken && !landed) chest.classList.add('stage-spin'); }, UI_CHEST_OPEN_MS));
      chestTimers.push(setTimeout(land, landMs));
    }
    chest.onclick = event => {
      if (!landed && !event.target.closest('#chest-claim')) land();
    };
    claim.addEventListener('click', () => {
      if (claimed || claim.disabled || token !== chestToken) return;
      claimed = true;
      chest.classList.add('claimed');
      if (handlers.claimChest) handlers.claimChest();
      hideChest(true);
    });
  }

  function hideChest(animated = false) {
    clearChestTimers();
    chestToken += 1;
    run.chestKey = null;
    chest.onclick = null;
    if (chest.hidden) return;
    const done = () => {
      chest.hidden = true;
      chest.innerHTML = '';
      chest.className = 'chest-overlay';
    };
    if (animated && !uiReducedMotion()) {
      chest.classList.add('leaving');
      const token = chestToken;
      chestTimers.push(setTimeout(() => { if (token === chestToken) done(); }, 240));
    } else done();
  }

  // ── 설명 카드(intro.js): 다올·도담을 처음 할 때, 또는 시작 화면의 "?"에서 연다.
  // "시작"은 go()를 한 번만 부르고, "뒤로"·Esc는 닫기만 한다(아래 화면은 그대로 남아 있어 다시 고를 수 있다).
  function closeIntro(refocus = null) {
    if (introKey) {
      removeEventListener('keydown', introKey, true);
      introKey = null;
    }
    if (introStop) introStop();
    introStop = null;
    if (intro.hidden) return;
    introToken += 1;
    intro.hidden = true;
    intro.className = 'exp-intro';
    intro.innerHTML = '';
    if (refocus && refocus.isConnected) uiFocus(refocus);
  }

  function openIntro(id, go, origin) {
    const markup = uiIntroMarkup(id);
    if (!markup) {
      go();
      return;
    }
    closeIntro();
    const token = ++introToken;
    intro.className = `exp-intro exp-${id}`;
    intro.innerHTML = markup;
    intro.hidden = false;
    introStop = xsMount(intro.querySelector('.xi-art'), id, matchMedia('(prefers-reduced-motion: reduce)').matches);
    let done = false;
    intro.querySelector('#exp-intro-start').addEventListener('click', () => {
      if (done || token !== introToken) return;
      done = true;
      closeIntro();
      go();
    });
    intro.querySelector('#exp-intro-back').addEventListener('click', () => closeIntro(origin));
    introKey = event => {
      if (event.code !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      closeIntro(origin);
    };
    addEventListener('keydown', introKey, true);
    uiFocus(intro.querySelector('#exp-intro-start'));
  }

  // ── v0.32 시작 아이템 창(startShop.js): 시작 화면과 결과 화면의 한 줄이 연다. 담기만 하고 값은 출동할 때 main이 치른다 ──
  function takeCart() {
    const items = cart;
    cart = [];
    return items.length ? { items } : {};
  }
  // 한 줄 단추를 지금 담은 것으로 다시 그린다(누르면 창)
  function bindStartShop(char) {
    const row = $('#start-shop');
    if (!row) return;
    row.addEventListener('click', () => openStartShop(char, row));
  }
  function refreshStartShop(char) {
    const row = $('#start-shop');
    if (!row) return;
    row.outerHTML = uiStartShopRow(cart);
    bindStartShop(char);
  }
  function openStartShop(char, origin) {
    openPanel({ kind: 'shop', title: '시작 아이템', glyph: 'bag', body: '', origin });
    const body = codex.querySelector('#codex-body');
    const draw = focus => {
      const top = body.querySelector('#shop-list')?.scrollTop || 0;
      body.innerHTML = uiStartShopBody(lastProfile, char, cart);
      const list = body.querySelector('#shop-list');
      list.scrollTop = top;
      list.querySelectorAll('[data-shop]').forEach(button => button.addEventListener('click', () => pick(button.dataset.shop)));
      body.querySelector('#shop-ok').addEventListener('click', () => {
        closeCodex();
        uiFocus($('#start-shop'));
      });
      body.querySelector('#shop-last')?.addEventListener('click', () => {
        cart = startCartFit(lastProfile, lastProfile.startItems.last);
        if (!cart.length) showToast('엽전이 모자랍니다');
        change('#shop-ok');
      });
      if (focus) uiFocus(body.querySelector(focus));
    };
    const change = focus => {
      draw(focus);
      refreshStartShop(char);
    };
    const pick = id => {
      const item = startShopList(lastProfile).find(entry => entry.id === id);
      if (!item) return;
      if (!item.open) {
        showToast(item.quest ? `도전 과제: ${item.quest.line}` : '아직 팔지 않습니다');
        return;
      }
      if (cart.includes(id)) cart = cart.filter(other => other !== id);
      else if (cart.length >= START_SHOP.max) {
        showToast(`${START_SHOP.max}개까지 가져갈 수 있습니다`);
        return;
      } else if (item.price > (lastProfile.meta?.shards || 0) - startCartCost(cart)) {
        showToast('엽전이 모자랍니다');
        return;
      } else cart = [...cart, id];
      change(`[data-shop="${id}"]`);
    };
    draw();
  }

  // 출발 단추 공통: 처음 하는 캐릭터(data-intro)면 설명 카드를 거치고, 아니면 바로 출발한다. started()가 참이면 아무것도 하지 않는다.
  function startFrom(button, started, start) {
    if (started()) return;
    const { night, path, experiment, step } = button.dataset;
    const go = () => {
      if (started()) return;
      start();
      const opts = { ...(step ? { step: Number(step) } : {}), ...takeCart() };
      handlers.onStart(night, path, experiment || undefined, ...(Object.keys(opts).length ? [opts] : [])); // v0.27 단계 · v0.32 시작 아이템은 4번째 인자로
    };
    if (experiment && button.dataset.intro === '1') openIntro(experiment, go, button);
    else go();
  }

  // ── 판(시트): 도감(시작 화면 "도감" 줄) · 도전 과제(트로피 단추) · 캐릭터 정보(i 단추)가 한 자리를 쓴다. 닫기·Esc·바깥 누르기로 닫는다 ──
  let panelOrigin = null;
  codex.addEventListener('click', event => { if (event.target === codex) closeCodex(panelOrigin); });
  function closeCodex(refocus = null) {
    if (codexKey) {
      removeEventListener('keydown', codexKey, true);
      codexKey = null;
    }
    if (panelStop) panelStop();
    panelStop = null;
    if (codex.hidden) return;
    codex.hidden = true;
    codex.innerHTML = '';
    codex.className = 'codex-sheet';
    panelKind = null;
    panelOrigin = null;
    if (refocus && refocus.isConnected) uiFocus(refocus);
  }

  function openPanel({ kind, title, glyph, body, origin }) {
    closeCodex();
    panelKind = kind;
    panelOrigin = origin;
    codex.className = `codex-sheet panel-${kind.split(':')[0]}`;
    codex.innerHTML = `<div class="codex-card">
        <header class="codex-head"><h2 id="codex-title"><i aria-hidden="true">${icon(glyph)}</i>${uiEsc(title)}</h2><button class="ghost codex-close" id="codex-close" type="button">닫기</button></header>
        <div class="codex-body" id="codex-body">${body}</div>
      </div>`;
    codex.hidden = false;
    codex.querySelector('#codex-close').addEventListener('click', () => closeCodex(origin));
    codexKey = event => {
      if (event.code !== 'Escape' || storyClose) return; // 목록 위에 이야기 창이 열려 있으면 그쪽이 닫힌다
      event.preventDefault();
      event.stopPropagation();
      closeCodex(origin);
    };
    addEventListener('keydown', codexKey, true);
    uiFocus(codex.querySelector('#codex-close'));
  }

  // v0.23 도감(PM 추가 지시 1): 처음 보는 것 카드와 같은 표(meetCards.js)를 읽는다. 본 카드 · 켜짐은 main.js(handlers.meetSeen · meetOn)가 주고,
  // 하네스처럼 없으면 빈 값(스위치 없음). 시작 화면 도감 줄 · 멈춤의 "도감" · 설명서 머리의 "도감"이 모두 이 판을 연다
  function openCodex(profile, origin, char = null) {
    const meetOn = typeof handlers.meetOn === 'function' ? Boolean(handlers.meetOn()) : undefined;
    openPanel({ kind: 'codex', title: '도감', glyph: 'book', body: uiCodexView(profile, { seen: handlers.meetSeen?.() || {}, guided: handlers.guideSeen?.() || {}, char: char || titleChar || run.char || 'pio', meetOn, fusions: uiKitCodexFusions(profile && profile.found), items: uiKitCodexItems(profile && profile.found) }), origin });
    const toggle = codex.querySelector('#codex-meet-toggle');
    if (toggle) toggle.addEventListener('click', () => {
      const value = toggle.getAttribute('aria-checked') !== 'true';
      toggle.setAttribute('aria-checked', String(value));
      handlers.onToggle?.('meet', value);
    });
  }
  const openAchieve = (profile, origin) => openPanel({ kind: 'achv', title: '도전 과제', glyph: 'trophy', body: uiAchieveView(profile), origin });
  // 캐릭터 정보: 무기 다섯(v0.21 봉인 · 전설 포함)과 진화. 다올·도담은 움직이는 설명 카드로 이어진다(설명 카드의 "출동"은 그 캐릭터로 출발)
  function openCharSheet(charId, origin, onIntro) {
    const char = uiCharById(charId);
    openPanel({ kind: `info:${char.id}`, title: `${char.name} 정보`, glyph: 'info', body: uiCharSheet(char, lastProfile), origin });
    panelStop = uiKitPlay(codex, char.id, uiReducedMotion());
    const more = codex.querySelector('#info-intro');
    if (more && onIntro) more.addEventListener('click', () => {
      closeCodex();
      onIntro();
    });
  }

  // ── 소리 설정 스위치 ──
  // v0.23 처음 보는 적 카드, v0.40 처음 보는 공격의 안내: main.js가 settings.meet · guide를 줄 때만(하네스는 옛 네 칸)
  function switchesBlock(settings) {
    const list = [['music', '음악'], ['sfx', '효과음'], ['shake', '화면 흔들림'], ['vibrate', '진동'], ...('numbers' in settings ? [['numbers', '피해 숫자']] : []), ...('meet' in settings ? [['meet', '처음 보는 적 안내']] : []), ...('guide' in settings ? [['guide', '처음 보는 공격 안내']] : [])];
    return `<div class="switches">
      ${list.map(([key, label]) => `
        <button class="switch" type="button" role="switch" data-toggle="${key}" aria-checked="${Boolean(settings[key])}">
          <span>${label}</span><i class="knob" aria-hidden="true"></i>
        </button>`).join('')}
    </div>`;
  }

  function bindSwitches(settings) {
    screen.querySelectorAll('[data-toggle]').forEach(button => button.addEventListener('click', () => {
      const key = button.dataset.toggle;
      const value = !settings[key];
      settings[key] = value;
      button.setAttribute('aria-checked', String(value));
      handlers.onToggle(key, value);
    }));
  }

  // ── 시작 화면 = 등대 마을. 튜토리얼 뒤에는 캐릭터 고르기(세 칸) → 그 캐릭터의 출발 단추 → 스테이지 줄 → 도감 줄 ──
  function showTitle(profile) {
    closeArena();
    // 너울은 갯마을에서 만난 뒤에만 마을 얼굴 줄에 선다(첫 실행 화면은 그대로 4명).
    const people = profile.met?.neoul ? UI_VILLAGE_ORDER : UI_VILLAGE_ORDER.filter(id => id !== 'neoul');
    const lit = profile.windows ?? windowsLit(profile.totalRescued);
    const soundOn = Boolean(profile.settings.music || profile.settings.sfx);
    const firstNight = !profile.runs;
    const spots = UI_STAND_SPOT[people.length > 4 ? 1 : 0];
    // 첫 판은 언제나 피오의 튜토리얼 밤이다: 출동 단추 하나.
    if (!titleChar) titleChar = uiLastChar(profile);
    handlers.onTitleChar?.(titleChar);
    lastProfile = profile;
    // v0.27 단계 · v0.33 마을: 프로필에 저장된 것(길의 다음 칸이 열리면 save.applyRun이 그 칸으로 옮겨 둔다)
    titleNight = uiStageOpen(profile, profile.night) ? profile.night : 'orchard';
    titleStep = Math.max(1, Math.min(stepOpen(profile, titleNight), profile.steps?.[titleNight]?.sel || 1));
    cart = startCartFit(profile, cart); // 마을에서 엽전을 쓰고 왔으면 못 사게 된 것을 뺀다
    const startOpts = () => ({
      night: titleNight,
      step: titleStep,
      cart,
    });
    // v0.21 "마을" 단추(첫 판 뒤): 가진 재화와, 새로 할 수 있는 게 있으면 금빛 점
    let canBuy = 0;
    try { canBuy = affordableCount(profile); } catch { canBuy = 0; }
    const shards = uiVillageView(profile).shards;
    // v0.29 마을 · 도감 · 도전은 맨 아래 한 줄에 나란히(전에는 마을이 주인공 바로 아래 한 줄을 다 써서 주인공이 작았다)
    const villageRow = firstNight ? '' : `<button class="nav-tile title-village${canBuy ? ' has-buy' : ''}" id="title-village" type="button" aria-label="${uiEsc(canBuy ? uiFill(GROWTH_COPY.village.buttonAria, { n: canBuy }) : GROWTH_COPY.village.button)}">
          <i class="nt-icon" aria-hidden="true">${uiIconOr('building-village', 'house')}</i>
          <span class="nt-text" aria-hidden="true"><small>${uiEsc(GROWTH_COPY.village.button)}</small><b><i>${uiShardIcon()}</i>${uiCountShort(shards)}</b></span>
          ${canBuy ? '<i class="vb-dot" aria-hidden="true"></i>' : ''}
        </button>`;
    const start = firstNight
      ? `<div class="start-block"><button class="primary start-button" id="start-btn" type="button" data-night="orchard" data-path="title">출동</button></div>
         <p class="first-tip">화면을 끌어서 움직이세요. 공격은 자동입니다.</p>`
      : `<section class="char-pick" id="char-pick" aria-labelledby="char-title">
          <h2 class="char-head" id="char-title">캐릭터</h2>
          <div class="char-tiles" id="char-tiles">${uiCharTiles(profile, titleChar)}</div>
          <div class="char-start" id="char-start">${uiStartBlock(profile, titleChar, startOpts())}</div>
        </section>
        <div class="title-links" id="title-links">${villageRow}<button class="nav-tile title-arena" id="title-arena" type="button" aria-label="${uiEsc(GROWTH_COPY.arena.aria)}">
          <i class="nt-icon" aria-hidden="true">${uiKitIcon(KIT_WEAPON_BY_ID.swatter, null, 2)}</i>
          <span class="nt-text" aria-hidden="true"><small>${uiEsc(GROWTH_COPY.arena.name)}</small></span>
        </button>${uiCodexRow(profile)}${uiAchieveBtn(profile)}</div>`;
    closeIntro();
    closeCodex();
    closeVillage();
    screen.className = 'screen';
    screen.innerHTML = `<section class="title-screen${firstNight ? ' first' : ' returning has-char'}" aria-labelledby="title-logo">
      <canvas class="title-art" id="title-art" aria-hidden="true"></canvas>
      <button class="icon-button sound-btn" id="sound-btn" type="button" aria-pressed="${soundOn}" aria-label="소리">${icon(soundOn ? 'soundOn' : 'soundOff')}</button>
      ${uiTitleTools(firstNight)}
      <header class="title-top">
        <p class="eyebrow">AFTERLIGHT CARAVAN</p>
        <h1 class="logo" id="title-logo"><canvas id="title-logo-art" aria-hidden="true"></canvas><span>새벽빛 구조대</span></h1>
      </header>
      <section class="title-stage" id="title-stage" aria-label="등대 마을 사람들" data-char="${titleChar}">
        ${people.map(id => {
          const known = Boolean(profile.met?.[id]);
          const [, , wide, high] = ptStandBox(id);
          const [x, back] = spots[id];
          return `<button class="villager${known ? ' met' : ''}${back ? ' back' : ''}" type="button" data-villager="${id}" aria-pressed="false" aria-label="${known ? NAMED_NAMES[id] : '아직 못 만난 주민'}" style="--x:${x};--w:${wide};--h:${high}"><img src="${ptStand(id, known)}" alt=""></button>`;
        }).join('')}
        <p class="village-say" id="village-say" aria-live="polite"></p>
      </section>
      <div class="title-bottom">
        ${start}
      </div>
    </section>`;

    // v0.22 설명서(§8.3) · 판 기록(§9)
    $('#manual-btn').addEventListener('click', event => openManual(event.currentTarget, 0, { replay: Boolean(profile.tutorialDone) }));
    $('#records-btn')?.addEventListener('click', event => openRecords(event.currentTarget, profile, 'title'));
    // 이야기 목록(다시 보기)
    $('#story-btn')?.addEventListener('click', event => openStoryBook(event.currentTarget));

    // v0.29 시작 화면 그림(titleArt.js): 고른 캐릭터가 큰 달 앞에 서고, 구한 주민은 양옆에 선다. 창문은 구한 만큼 켜진다
    // 마을이나 줄거리가 덮고 있는 동안은 그림을 쉰다(보이지 않는 그림에 힘을 쓰지 않는다)
    const stage = $('#title-stage');
    ttLogo($('#title-logo-art'));
    ttMount({ canvas: $('#title-art'), stage, char: () => titleChar, night: () => (profile.tutorialDone ? titleNight : 'orchard'), step: () => (profile.tutorialDone ? uiStepOf(titleStep).id : 'calm'), towns: () => (profile.tutorialDone ? ROAD.filter(id => uiStageOpen(profile, id)) : []), lit: () => lit, asleep: () => Boolean(village || storyClose), reducedMotion: uiReducedMotion() });
    const say = $('#village-say');
    // 말풍선은 말한 사람 머리 위에 잠깐 떴다가 사라진다(CSS)
    const speak = id => {
      const known = Boolean(profile.met?.[id]);
      say.className = `village-say${known ? '' : ' unknown'}`;
      say.innerHTML = known ? `<b>${NAMED_NAMES[id]}</b>${UI_REMARKS[id][0]}` : `<b>못 만난 주민</b>${UI_REMARKS[id][1]}`;
      let who = null;
      screen.querySelectorAll('[data-villager]').forEach(button => {
        const on = button.dataset.villager === id;
        button.setAttribute('aria-pressed', String(on));
        if (on) who = button;
      });
      const half = say.offsetWidth / 2;
      const x = Math.max(half, Math.min(stage.clientWidth - half, who.offsetLeft)); // 주민의 offsetLeft는 몸 가운데(CSS translateX(-50%))
      say.style.left = `${x}px`;
      // 옆 사람 얼굴을 덮게 되면 그 머리 위까지 올리고, 올린 만큼 꼬리를 늘인다
      const base = stage.clientHeight - who.offsetTop + 7;
      let rise = 0;
      screen.querySelectorAll('.villager.met').forEach(other => {
        if (other === who || Math.abs(other.offsetLeft - x) > half + other.offsetWidth * 0.3) return;
        rise = Math.max(rise, stage.clientHeight - other.offsetTop + 2 - base);
      });
      say.style.bottom = `${base + rise}px`;
      say.style.setProperty('--tip', `${who.offsetLeft - x}px`);
      say.style.setProperty('--rise', `${rise}px`);
      say.classList.add('go');
    };
    const greeter = [...people].reverse().find(id => profile.met?.[id] && id !== titleChar);
    if (greeter && stage.clientHeight > 90) speak(greeter); // 칸이 낮으면 말풍선이 주인공을 가린다
    screen.querySelectorAll('[data-villager]').forEach(button => button.addEventListener('click', () => speak(button.dataset.villager)));
    let started = false;
    const bindStart = () => {
      const button = $('#start-btn');
      if (button) button.addEventListener('click', () => startFrom(button, () => started, () => { started = true; }));
      // 캐릭터 정보(i): 무기 넷과 진화. 다올·도담은 시트에서 움직이는 설명 카드로(설명 카드의 "출동"은 고른 단계 그대로)
      const info = $('#char-info');
      if (info) info.addEventListener('click', () => {
        if (started) return;
        const exp = uiCharById(titleChar).exp;
        openCharSheet(titleChar, info, exp ? () => openIntro(exp, () => {
          if (started) return;
          started = true;
          handlers.onStart(titleNight, 'title', exp, { step: titleStep, ...takeCart() });
        }, info) : null);
      });
      bindStartShop(titleChar); // v0.32 시작 아이템
      // v0.27 단계 칸 · v0.33 길판: 누르면 고르기만(main이 저장). 잠긴 칸은 여는 법 한 줄
      const pickNode = (night, step, focus) => {
        if (!stepUnlocked(profile, night, step)) {
          const next = roadNext(profile);
          showToast(`${uiNodeName(next.night, next.step)}를 먼저 클리어하세요`);
          return;
        }
        titleNight = night;
        titleStep = step;
        handlers.onStep?.(night, step);
        renderStart();
        uiFocus($(focus));
      };
      screen.querySelectorAll('#step-row [data-step]').forEach(node => node.addEventListener('click', () => {
        const step = Number(node.dataset.step);
        pickNode(uiStepVillage(profile, step, titleNight), step, `#step-${step}`);
      }));
      screen.querySelectorAll('#step-row [data-stage]').forEach(node => node.addEventListener('click', () => pickNode(node.dataset.stage, titleStep, `#stage-${node.dataset.stage}`)));
    };
    const renderStart = () => {
      $('#char-start').innerHTML = uiStartBlock(profile, titleChar, startOpts());
      bindStart();
    };
    bindStart();
    const achvBtn = $('#achv-btn');
    if (achvBtn) achvBtn.addEventListener('click', () => openAchieve(profile, achvBtn));
    // v0.21 마을 단추: 마을 화면을 연다(사고 푸는 것은 마을 안에서)
    $('#title-arena')?.addEventListener('click', () => { if (!started) handlers.onArena?.({ from: 'title', char: titleChar }); });
    const villageBtn = $('#title-village');
    if (villageBtn) villageBtn.addEventListener('click', () => { if (!started) openVillage(profile); });
    // 캐릭터 칸: 누르면 고르기만 한다(출발은 아래 단추). 고른 캐릭터의 한 줄과 출발 단추가 바뀐다.
    screen.querySelectorAll('.char-tile').forEach(tile => tile.addEventListener('click', () => {
      titleChar = tile.dataset.char;
      handlers.onTitleChar?.(titleChar);
      stage.dataset.char = titleChar; // 도담을 고르면 주민 자리의 도담은 비킨다
      screen.querySelectorAll('.char-tile').forEach(other => {
        const on = other === tile;
        other.classList.toggle('on', on);
        other.setAttribute('aria-pressed', String(on));
      });
      renderStart();
    }));
    const codexBtn = $('#codex-btn');
    if (codexBtn) codexBtn.addEventListener('click', () => openCodex(profile, codexBtn, titleChar));
    $('#sound-btn').addEventListener('click', event => {
      const button = event.currentTarget;
      const value = button.getAttribute('aria-pressed') !== 'true';
      handlers.onToggle('music', value);
      handlers.onToggle('sfx', value);
      button.setAttribute('aria-pressed', String(value));
      button.innerHTML = icon(value ? 'soundOn' : 'soundOff');
      showToast(value ? '소리 켬' : '소리 끔');
    });
  }

  // ── v0.21 마을 화면(village.js): 시작 화면의 "마을" · 결과의 "마을로"가 연다. 나가면 시작 화면(캐릭터 고르기)으로 돌아간다.
  // 사는 일은 main.js(handlers.onTrain · onBuyWeapon · onForge · onBuyEvo)가 새 프로필을 만들고 저장한다. 장면 바뀜은 handlers.onVillage(true|false)로 알린다 ──
  function closeVillage() {
    if (!village) return;
    village.destroy();
    village = null;
  }
  // ── v0.36 시험장: 판 위에 이름 줄과 고르는 판. 바꿔 끼우는 일은 main.js(onArena …) ──
  let arena = null;
  function openArena(profile, pick) {
    closeArena();
    lastProfile = profile;
    arena = uiArenaMount(root, profile, pick, {
      pick: change => handlers.onArenaPick(change),
      leave: () => handlers.onArenaLeave(),
      forge: weapon => handlers.onArenaLeave(weapon),
    });
  }
  function closeArena() {
    if (arena) arena.destroy();
    arena = null;
  }
  // 대장간에서 그 무기의 큰 창까지 바로 연다(시험장에서 돌아올 때)
  function openForge(profile, weapon) {
    villageMemo.tab = 'forge';
    villageMemo.char = uiArenaGroup(weapon);
    openVillage(profile, weapon);
  }

  // ── v0.22 시작 화면 로고 아래 작은 단추 둘: 설명서 · 기록(첫 실행은 설명서만) ──
  // ── 이야기(story.js): 어느 토막을 언제 여는지는 main.js가 정한다. 열린 것은 하나뿐이다 ──
  // onDone(finished): 끝 단추까지 가면 true, 건너뛰면 false, 밖에서 닫으면(closeStory) null
  let storyClose = null;
  function showStory(chapters, mode = 'replay', onDone = null) {
    if (storyClose) storyClose(null);
    storyClose = uiOpenStory(root, {
      chapters,
      mode,
      reducedMotion: uiReducedMotion(),
      sound: who => handlers.playCue?.({ type: 'storyLine', who }),
      onDone: finished => {
        storyClose = null;
        if (onDone) onDone(finished);
      },
    });
  }
  function closeStory() {
    if (storyClose) storyClose(null);
  }
  // v0.32 단계 소개(stepIntro.js): 단계가 바뀐 첫 판 앞에 뜬다. 닫는 것은 main.js(땅을 다 칠하고 읽을 틈도 지났을 때, 누르면 읽을 틈은 건너뛴다)
  let introduced = 0; // 이번 판에서 소개한 단계: 판 안의 이름표는 다시 띄우지 않는다
  function showStepIntro({ night, step }, onTap) {
    hideStepIntro();
    introduced = step;
    const sheet = document.createElement('section');
    sheet.className = `step-intro s-${uiStepOf(step).id}`;
    sheet.id = 'step-intro';
    sheet.innerHTML = uiStepIntroHtml(night, step);
    sheet.addEventListener('pointerdown', event => { event.preventDefault(); onTap(); });
    root.append(sheet);
  }
  function hideStepIntro() {
    root.querySelector('#step-intro')?.remove();
  }
  // 시작 화면 "이야기": 단계마다 한 줄. 고르면 그 위에 이야기 창이 열리고, 닫으면 목록으로 돌아온다
  function openStoryBook(origin) {
    const seen = handlers.storySeen?.() || {};
    const best = id => handlers.stepBest?.(id) || 0;
    openPanel({ kind: 'story', title: UI_STORY_LABEL.title, glyph: 'story', body: uiStoryBook(seen, id => NIGHTS[id].name, best), origin });
    uiStoryBookPaint(codex);
    codex.querySelectorAll('[data-story]').forEach(row => row.addEventListener('click', () => showStory(uiStoryPick(row.dataset.night, Number(row.dataset.story), seen, best(row.dataset.night)), 'replay', () => uiFocus(row))));
  }

  function uiTitleTools(firstNight) {
    return `<nav class="title-tools" id="title-tools" aria-label="${uiEsc(`${UI_STORY_LABEL.title}, ${uiV22Text('manualUi.button')}, ${uiV22Text('records.button')}`)}">
        <button class="tool-btn" id="story-btn" type="button"><i aria-hidden="true">${icon('story')}</i><span>${uiEsc(UI_STORY_LABEL.title)}</span></button>
        <button class="tool-btn" id="manual-btn" type="button"><i aria-hidden="true">${icon('question')}</i><span>${uiEsc(uiV22Text('manualUi.button'))}</span></button>
        ${firstNight ? '' : `<button class="tool-btn" id="records-btn" type="button"><i aria-hidden="true">${icon('record')}</i><span>${uiEsc(uiV22Text('records.button'))}</span></button>`}
      </nav>`;
  }

  // ── v0.23 판 기록 복사(결과 · 기록 화면 · 다시 연 결과가 같이 쓴다): 클립보드가 막히면 대비 칸(textarea)에 글을 펼쳐 고른다 ──
  // 칸이 스크롤 안에 있으면 그 스크롤만 움직여 보이게 한다(scrollIntoView는 바깥 .app까지 밀 수 있다)
  function copyLog(text, area, scroller = null) {
    const done = () => showToast(UI_COPY_LABEL.done);
    const fallback = () => {
      if (!area) {
        showToast(UI_COPY_LABEL.hold);
        return;
      }
      area.hidden = false;
      area.value = text;
      if (scroller) {
        const delta = area.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom + 8;
        if (delta > 0) scroller.scrollTop += delta;
      }
      try { area.focus({ preventScroll: true }); } catch { /* 포커스 실패는 무시 */ }
      area.select();
      let copied = false;
      try { copied = document.execCommand('copy'); } catch { copied = false; }
      showToast(copied ? UI_COPY_LABEL.done : UI_COPY_LABEL.hold);
    };
    try {
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, fallback);
      else fallback();
    } catch {
      fallback();
    }
  }
  // 한 판의 복사 글: main.js가 저장해 둔 그 판 기록(handlers.getRunLog), 없으면(하네스 · 옛 판) 그 판 history 항목으로 같은 꼴을 만든다
  const recordLogText = (profile, entry) => {
    let text = null;
    try { text = handlers.getRunLog?.(entry && entry.at) || null; } catch { text = null; }
    return text || uiRunLogText(uiRunLogFromHistory(profile, entry, { screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, ua: navigator.userAgent }));
  };

  // ── v0.22 판 기록(§9): 최근 30판 목록 → 판을 누르면 결과 화면을 그 기록으로(아래 단추 "뒤로") → 뒤로 가면 왔던 곳(시작 화면 · 망루)과 목록 ──
  // v0.23: 목록 위에 "최근 판 기록 복사"와 한 줄(판이 끝난 뒤에도 여기서 복사할 수 있어). 결과 화면의 복사와 같은 글이다
  function openRecords(origin, profile, from = 'title', focusIndex = null) {
    let list = [];
    try { list = runHistory(profile); } catch { list = []; }
    const recent = list.length ? `<p class="rec-recent" id="records-recent">${uiEsc(uiV22Text('records.recent', { n: list.length }))}</p>` : '';
    const copy = list.length ? `<div class="rec-copy">${uiCopyButton('records-copy', UI_COPY_LABEL.recent)}<p class="rec-copy-note" id="records-copy-note">${uiEsc(UI_COPY_LABEL.note)}</p>${uiCopyArea('records-copy-text')}</div>` : '';
    openPanel({ kind: 'records', title: uiV22Text('records.title'), glyph: 'moon', body: `${copy}${recent}${uiRecordsView(list)}`, origin });
    const copyBtn = codex.querySelector('#records-copy');
    if (copyBtn) copyBtn.addEventListener('click', () => copyLog(recordLogText(profile, list[0]), codex.querySelector('#records-copy-text')));
    codex.querySelectorAll('[data-record]').forEach(row => row.addEventListener('click', () => {
      const index = Number(row.dataset.record);
      showRecord(list[index], profile, from, index);
    }));
    if (focusIndex != null) {
      const row = codex.querySelector(`#record-${focusIndex}`);
      if (row) {
        uiFocus(row);
        try { row.scrollIntoView({ block: 'nearest' }); } catch { /* 스크롤 실패는 무시 */ }
      }
    }
  }

  // 결과 머리 그림(resultArt.js): 제목 바로 위에 주인공이 선다. 캔버스가 화면에서 빠지면 스스로 멈춘다
  function mountResultArt() {
    const canvas = $('#result-art');
    const scroller = $('#result-scroll');
    if (!canvas) return;
    rvMount(canvas, {
      char: canvas.dataset.char,
      kind: canvas.dataset.kind,
      night: canvas.dataset.night,
      turtle: canvas.dataset.turtle || '', // 갯마을 판의 돌거북 "단계:장비,장비"
      feet: $('#result-title').offsetTop - 3,
      reduced: uiReducedMotion(),
      hidden: () => scroller.scrollTop > canvas.offsetHeight,
    });
  }

  function showRecord(entry, profile, from, index) {
    if (!entry) return;
    closeCodex();
    if (village) {
      closeVillage();
      handlers.onVillage?.(false);
    }
    const { summary, result } = uiRecordSummary(entry);
    screen.className = 'screen dim result-dim record-dim';
    screen.innerHTML = uiResultMarkup({ summary, result });
    mountResultArt();
    uiFocus($('#result-title'));
    // v0.23 이 판 기록 복사(저장된 그 판 기록, 없으면 그 판 history 항목과 최근 12판 짧은 꼴)
    $('#record-copy').addEventListener('click', () => copyLog(recordLogText(profile, entry), $('#record-copy-text'), $('#result-scroll')));
    const back = () => {
      if (from === 'tower') {
        villageMemo.tab = 'tower';
        openVillage(profile);
        openRecords(screen.querySelector('#tower-runs'), profile, 'tower', index);
      } else {
        showTitle(profile);
        openRecords($('#records-btn'), profile, 'title', index);
      }
    };
    $('#record-back').addEventListener('click', back);
  }

  function openVillage(profile, weapon = null) {
    if (!profile) return;
    closeIntro();
    closeCodex();
    closeVillage();
    lastProfile = profile;
    screen.className = 'screen village-on';
    village = uiVillageMount(screen, profile, {
      tab: villageMemo.tab,
      group: villageMemo.group,
      char: villageMemo.char || titleChar || uiLastChar(profile), // 지금 고른 캐릭터의 무기부터
      onTrain: id => (handlers.onTrain ? handlers.onTrain(id) : null),
      // v0.36 무기 사기 · 진화 횟수 사기 · 시험장
      onBuyWeapon: (char, id) => (handlers.onBuyWeapon ? handlers.onBuyWeapon(char, id) : null),
      onBuyEvo: () => (handlers.onBuyEvo ? handlers.onBuyEvo() : null),
      // v0.22 대장간 강화 ★(§6): main이 growth.forgeWeapon을 불러 { ok, profile, star, cost, reason }을 돌려준다
      onForge: (char, id) => (handlers.onForge ? handlers.onForge(char, id) : null),
      onTry: (id, { star }) => handlers.onArena?.({ weapon: id, star, el: null, from: 'forge' }),
      open: weapon,
      onSeen: key => handlers.onSeen?.(key),
      onTab: id => { villageMemo.tab = id; },
      onGroup: id => { villageMemo.group = id; },
      onChar: id => { villageMemo.char = id; },
      onLeave: next => {
        closeVillage();
        handlers.onVillage?.(false);
        showTitle(next || lastProfile);
      },
      cue: event => handlers.playCue?.(event),
      toast: showToast,
      openAchieve: (origin, current) => openAchieve(current || lastProfile, origin),
      // v0.22 망루의 판 기록(§9): 돌아가기는 망루로
      openRecords: (origin, current) => openRecords(origin, current || lastProfile, 'tower'),
    });
    uiFocus(screen.querySelector('#village-title'));
    handlers.onVillage?.(true);
  }

  // ── 멈춤: [가방 | 설정] 탭. 가방 줄을 누르거나 멈춤을 누르면 가방이 먼저 열린다. 계속하기·처음부터·마을로는 늘 아래에 ──
  function showPause(settings) {
    const hasBag = Boolean(lastHud && lastHud.items);
    const tab = hasBag ? 'bag' : 'set';
    // v0.20 도전 과제 탭(프로필을 받은 뒤에만)
    const achv = Boolean(lastProfile);
    closeVillage();
    screen.className = 'screen dim';
    // v0.22 가방 줄 · 시험 칸 · 누르면 설명(§8.2) · 설명서 단추(§8.3)
    const trialItem = hasBag && lastHud.items.trial ? uiTrialItem(lastHud.items.trial, run.char || 'pio') : null;
    const bagOpts = { found: run.sealFound, trialItem, trialTag: uiV22Text('trial.tag'), tapHint: uiV22Text('icons.tapHint') };
    screen.innerHTML = `<section class="sheet pause-sheet" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <header class="ps-head${achv ? ' tabs-3' : ''}">
        <span class="ps-tools"><button class="ghost ps-manual" id="pause-manual" type="button"><i aria-hidden="true">${icon('question')}</i>${uiEsc(uiV22Text('manualUi.button'))}</button><button class="ghost ps-manual ps-codex" id="pause-codex" type="button"><i aria-hidden="true">${icon('book')}</i>도감</button></span>
        <h2 id="pause-title">일시정지</h2>
        <div class="ps-tabs" role="tablist" aria-label="멈춤 화면">
          <button class="ps-tab" id="tab-bag" type="button" role="tab" aria-selected="${tab === 'bag'}" aria-controls="pane-bag"><i aria-hidden="true">${icon('bag')}</i>가방</button>
          ${achv ? `<button class="ps-tab" id="tab-achv" type="button" role="tab" aria-selected="false" aria-controls="pane-achv"><i aria-hidden="true">${icon('trophy')}</i>도전</button>` : ''}
          <button class="ps-tab" id="tab-set" type="button" role="tab" aria-selected="${tab === 'set'}" aria-controls="pane-set"><i aria-hidden="true">${icon('soundOn')}</i>설정</button>
        </div>
      </header>
      <div class="ps-pane bag-pane" id="pane-bag" role="tabpanel" aria-labelledby="tab-bag" tabindex="0"${tab === 'bag' ? '' : ' hidden'}>${hasBag && uiKitOn(lastHud.items) ? uiKitBagView(lastHud) : uiBagView(lastHud, bagOpts)}</div>
      ${achv ? `<div class="ps-pane achv-pane" id="pane-achv" role="tabpanel" aria-labelledby="tab-achv" tabindex="0" hidden>${uiAchieveView(lastProfile)}</div>` : ''}
      <div class="ps-pane set-pane" id="pane-set" role="tabpanel" aria-labelledby="tab-set"${tab === 'set' ? '' : ' hidden'}>${switchesBlock(settings)}</div>
      <div class="ps-foot">
        <button class="primary" id="resume-btn" type="button">계속하기</button>
        <div class="row">
          <button class="ghost" id="restart-btn" type="button">처음부터</button>
          <button class="ghost" id="quit-btn" type="button">${icon('house')}마을로</button>
        </div>
      </div>
    </section>`;
    const tabs = achv ? ['bag', 'achv', 'set'] : ['bag', 'set'];
    const pick = name => {
      for (const id of tabs) {
        $(`#tab-${id}`).setAttribute('aria-selected', String(id === name));
        $(`#pane-${id}`).hidden = id !== name;
      }
    };
    for (const id of tabs) $(`#tab-${id}`).addEventListener('click', () => pick(id));
    $('#resume-btn').addEventListener('click', () => handlers.onResume());
    $('#restart-btn').addEventListener('click', () => handlers.onRestart());
    $('#quit-btn').addEventListener('click', () => handlers.onQuit());
    bindSwitches(settings);
    // v0.22 가방 줄(항목)을 누르면 설명 카드(Enter · 스페이스도), 설명서 단추
    screen.querySelectorAll('#pane-bag [data-info]').forEach(row => {
      row.addEventListener('click', () => openItemInfo(row.dataset.info, row));
      row.addEventListener('keydown', event => {
        if (event.code !== 'Enter' && event.code !== 'Space') return;
        event.preventDefault();
        openItemInfo(row.dataset.info, row);
      });
    });
    $('#pause-manual').addEventListener('click', event => openManual(event.currentTarget));
    // v0.23 멈춤에서도 도감(처음 보는 것 · 몬스터 글을 판 중에 다시 본다)
    $('#pause-codex').addEventListener('click', event => openCodex(lastProfile, event.currentTarget, run.char || 'pio'));
    uiFocus($('#resume-btn'));
    // 판 위 가방 줄의 아이콘을 눌러 멈췄으면 그 설명을 바로 연다(닫으면 "계속하기"로 판에 돌아간다)
    const pending = run.pendingInfo;
    run.pendingInfo = null;
    if (pending && hasBag) openItemInfo(pending, $('#resume-btn'), true);
  }

  // ── v0.22 아이콘 설명 카드(§8.2): 가방 항목(hud.items)으로 그린다. fromStrip(판 위 아이콘을 눌러 멈춤)이면 닫기 단추가 "계속하기"(판으로) ──
  function openItemInfo(id, origin = null, fromStrip = false) {
    const items = lastHud && lastHud.items;
    const kit = uiKitOn(items);
    const item = kit ? uiKitFind(items, id) : items ? uiFindBagItem(items, id, run.char || 'pio') : null;
    if (!item) return false;
    const gear = new Set((items.gear || []).filter(g => g && g.level > 0).map(g => g.id));
    const body = kit ? uiKitItemInfo(item, { sea: Boolean(lastHud && lastHud.voyage) }) : uiItemInfo(item, { gear, found: run.sealFound });
    const secret = item.sealed && !item.trial && uiIsLegend(item) && !run.sealFound.has(item.id);
    const evo = item.evolved && !kit ? evolutionOf(item.id, item.form || 'a') : null;
    openPanel({ kind: `item:${item.id}`, title: secret ? GROWTH_COPY.ui.secret : evo ? evo.name : item.name, glyph: 'info', body, origin });
    if (kit) panelStop = uiKitPlay(codex, run.char || 'pio', uiReducedMotion());
    if (fromStrip) {
      const close = codex.querySelector('#codex-close');
      const resume = close.cloneNode(false);
      resume.textContent = uiV22Text('icons.close');
      resume.classList.add('resume');
      close.replaceWith(resume);
      resume.addEventListener('click', () => {
        closeCodex();
        handlers.onResume();
      });
      uiFocus(resume);
    }
    return true;
  }

  // ── v0.22 설명서 5쪽(§8.3): 시작 화면 · 멈춤의 "설명서". 이전 · 다음(← → 키도) ──
  // opts.replay(시작 화면, 튜토리얼을 마친 프로필): "첫 판 안내 다시 하기" → handlers.onReplayTutorial(피오 첫 판을 다시 연다)
  function openManual(origin, page = 0, opts = {}) {
    openPanel({ kind: 'manual', title: uiV22Text('manualUi.button'), glyph: 'question', body: uiManualView(page, opts), origin });
    codex.querySelector('#codex-close').textContent = uiV22Text('manualUi.close');
    // v0.23 설명서 머리의 "도감"(처음 보는 것 카드 글 · 몬스터): 설명서 대신 도감을 연다(닫으면 설명서를 연 자리로)
    const jump = document.createElement('button');
    jump.className = 'ghost codex-jump';
    jump.id = 'manual-codex';
    jump.type = 'button';
    jump.innerHTML = `<i aria-hidden="true">${icon('book')}</i><span>도감</span>`;
    codex.querySelector('#codex-close').before(jump);
    jump.addEventListener('click', () => openCodex(lastProfile, origin, opts.char || null));
    const body = codex.querySelector('#codex-body');
    const flip = (step, focusId) => {
      const now = Number(body.querySelector('#manual')?.dataset.page) || 0;
      body.innerHTML = uiManualView(now + step, opts);
      const keep = body.querySelector(`#${focusId}`);
      uiFocus(keep && !keep.disabled ? keep : body.querySelector('#manual-next:not([disabled])') || body.querySelector('#manual-prev') || codex.querySelector('#codex-close'));
    };
    body.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.id === 'manual-next') flip(1, 'manual-next');
      else if (button.id === 'manual-prev') flip(-1, 'manual-prev');
      else if (button.id === 'manual-replay' && opts.replay) {
        closeCodex();
        handlers.onReplayTutorial?.();
      }
    });
    body.addEventListener('keydown', event => {
      if (event.code === 'ArrowRight') flip(1, 'manual-next');
      else if (event.code === 'ArrowLeft') flip(-1, 'manual-prev');
    });
  }

  // ── 결과: 어떻게 끝났나 → 새로 발견 → 이번 판 가방 → 무기별 처치 → 상자·등롱 → 캐릭터 단추(주 단추) → 도감 → 마을로.
  function showResult(summary, lines, village, result) {
    if (result && result.profile) lastProfile = result.profile;
    clearTimeout(achvCueTimer);
    closeIntro();
    closeCodex();
    closeVillage();
    hideChest();
    screen.className = 'screen dim result-dim';
    screen.innerHTML = uiResultMarkup({ summary, village, result, lines });
    mountResultArt();
    // v0.20 소리(main의 handlers.playCue): 도장이 종이에 닿는 순간(UI_STAMP_HIT초 뒤) 랭크 소리, 새 도전 과제 띠가 뜨는 순간 달성 소리.
    // 동작 줄이기면 도장은 바로 놓이므로 지금 울리고, 달성 소리는 0.6초 떨어뜨린다
    const still = uiReducedMotion();
    // v0.21 차오르는 차례: 도달 → 엽전 항목(하나씩) → 마을 식구 · 봉인 → 도장. seq = 도장 앞의 기다림(초, result.js가 정해 시트에 단다)
    const seq = Number($('.result-screen')?.dataset.seq) || 0;
    const stampEl = $('#rank-stamp');
    if (stampEl) handlers.playCue?.({ type: 'rankReveal', grade: stampEl.dataset.grade, ...(still ? {} : { delay: Math.round((UI_STAMP_HIT + seq) * 100) / 100 }) });
    const newlyCount = result && result.achievements && Array.isArray(result.achievements.newly) ? result.achievements.newly.length : 0;
    if (newlyCount && $('#achv-new')) {
      achvCueTimer = setTimeout(() => {
        if ($('#achv-new')) handlers.playCue?.({ type: 'achievementUnlocked', count: newlyCount });
      }, still ? (stampEl ? 600 : 0) : (UI_ACHV_SHOW + seq) * 1000);
    }
    // v0.21 받은 엽전 합계: 항목 줄이 차오르는 동안 0 → 합계로 올라간다(동작 줄이기면 바로)
    const totalEl = $('#shards-total');
    if (totalEl && !still) {
      const target = Number(totalEl.dataset.total) || 0;
      const rows = screen.querySelectorAll('#result-shards .sb-part').length;
      const token = ++shardToken;
      const begin = performance.now() + UI_SHARD_START * 1000;
      const span = Math.max(300, rows * UI_SHARD_STEP * 1000 + 200);
      totalEl.textContent = '+0';
      const tick = now => {
        if (token !== shardToken || !totalEl.isConnected) return;
        const t = Math.max(0, Math.min(1, (now - begin) / span));
        totalEl.textContent = `+${uiCount(target * t)}`;
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
    // v0.20 랭크 점수: 도장이 찍히는 순간(0.55초 + seq)부터 0 → 점수로 올라간다(동작 줄이기면 바로 점수)
    const scoreEl = $('#rank-score');
    if (scoreEl && !uiReducedMotion()) {
      const target = Number(scoreEl.dataset.score) || 0;
      const token = ++rankToken;
      scoreEl.textContent = '0';
      const begin = performance.now() + 550 + seq * 1000;
      const tick = now => {
        if (token !== rankToken || !scoreEl.isConnected) return;
        const t = Math.max(0, Math.min(1, (now - begin) / 700));
        scoreEl.textContent = String(Math.round(target * (1 - (1 - t) ** 3)));
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
    const scroller = $('#result-scroll');
    scroller.classList.toggle('scrolls', scroller.scrollHeight > scroller.clientHeight + 1);
    // 캐릭터 단추: 탭 한 번에 1탄으로 출발(확인창 없음). 결과가 뜬 직후의 헛탭(쓰러지며 화면을 누르던 손가락)으로
    // 출발하지 않도록 0.6초 뒤에 켠다(켜지기 전에는 눌리지 않는다). 처음 하는 캐릭터면 설명 카드를 먼저 연다.
    const goButtons = [...screen.querySelectorAll('.result-screen [data-night][data-path]')];
    let started = false;
    goButtons.forEach(button => button.addEventListener('click', () => {
      if (!button.classList.contains('armed')) return;
      startFrom(button, () => started, () => { started = true; });
    }));
    cart = [];
    bindStartShop(uiSummaryChar(summary)); // v0.32 다시 출동하기 전에 시작 아이템을 살 수 있다
    clearTimeout(armTimer);
    armTimer = setTimeout(() => goButtons.forEach(button => button.classList.add('armed')), uiReducedMotion() ? 250 : UI_ARM_MS);
    // v0.21 마을로: 판을 정리하고(main의 시작 화면) 바로 마을 화면을 연다. 새로 할 수 있는 게 있으면 단추가 금빛 점으로 빛난다
    $('#village-btn').addEventListener('click', () => {
      handlers.onQuit();
      openVillage(lastProfile);
    });
    // v0.23 판 기록 복사는 아래 단추 줄(펼치지 않아도 보인다). history는 최근 12판 짧은 꼴(마지막 판 summary는 그대로, records.uiShortLog)
    $('#copy-btn').addEventListener('click', () => copyLog(uiShortLog(handlers.getLog()), $('#copy-text'), scroller));
    uiFocus($('#result-title'));
  }

  // v0.31 깬 순간: 화면 어디를 눌러도 결과로 넘어간다. 움직이던 엄지가 바로 눌러 넘기지 않게 잠깐 뒤부터 받는다
  let victoryEl = null;
  function showVictory(onSkip) {
    hideVictory();
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'victory';
    el.id = 'victory';
    el.innerHTML = '<span>결과 보기</span>';
    const from = performance.now() + 1500;
    el.addEventListener('click', () => {
      if (performance.now() < from) return;
      hideVictory();
      onSkip();
    });
    root.appendChild(el);
    victoryEl = el;
  }
  function hideVictory() {
    if (victoryEl) victoryEl.remove();
    victoryEl = null;
  }

  function clearScreen() {
    hideVictory();
    closeArena();
    closeIntro();
    closeCodex();
    closeVillage();
    screen.className = 'screen';
    screen.innerHTML = '';
  }

  // ── v0.23 처음 보는 것 카드(멈춤, 지시서 §2): main.js가 판을 멈추고 연다(코어 사건 meet → 프로필에 본 적이 없으면).
  // 멈춘 화면의 진짜 대상 둘레에 밝은 고리, 둘레는 어둡게(그늘에 구멍), 카드는 아래쪽에서 꼬리로 대상을 가리킨다(대상이 카드 자리에 들면 카드를 위로).
  // 화면 밖 대상은 가장자리에 고리 + 그쪽 화살표. "알겠어"는 0.5초 뒤에 켜진다(움직이던 엄지가 바로 눌러 넘기지 않게).
  // 카드 밖을 눌러도 닫히지 않는다(층이 누름을 받아 조이스틱에 가지 않는다). 닫기는 handlers.onMeetDone(열쇠) → main.js가 다음 카드나 판으로 ──
  const UI_MEET_ARM_MS = 500;
  let meetToken = 0;
  let meetArmTimer = 0;
  let meetKey = null;
  // 위쪽 HUD 덩어리(하트 · 막대 · 가방 · 보스 막대 · 할 일 줄)의 아래 끝(앱 안 CSS px)
  function meetHudBottom(base) {
    let bottom = 0;
    for (const el of root.querySelectorAll('#hud .hud-row, #midboss-row, #boss-row, #objective')) {
      if (el.hidden || el.closest('[hidden]')) continue;
      const r = el.getBoundingClientRect();
      if (r.height > 0) bottom = Math.max(bottom, r.bottom - base.top);
    }
    return bottom;
  }
  // 위쪽에 떠 있는 것들(가방 줄 · 할 일 · 부탁 · 획득 · 막 이름 · 휴식 · 안내)의 아래 끝. 등대 위의 ×N 숫자가 이 아래로 비켜선다
  function notesBottom(base) {
    let bottom = 0;
    for (const el of root.querySelectorAll('#bag-strip, #objective, #quest, #hint, #wave-banner, #act-banner, #breath-chip, #guide-band')) {
      if (el.hidden || (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true }))) continue;
      const r = el.getBoundingClientRect();
      if (r.height > 0 && r.top - base.top < base.height * 0.4) bottom = Math.max(bottom, r.bottom - base.top);
    }
    return bottom;
  }
  function placeMeet(spot) {
    if (meetLayer.hidden || !spot) return;
    const base = root.getBoundingClientRect();
    const width = base.width || innerWidth;
    const height = base.height || innerHeight;
    let r = Math.max(28, Math.min(130, Number(spot.r) || 34));
    let x = Number.isFinite(spot.x) ? spot.x : width / 2;
    let y = Number.isFinite(spot.y) ? spot.y : height / 2;
    let edge = Number.isFinite(spot.edge) ? spot.edge : null;
    // 판 위 대상이 화면 밖이면 위쪽 HUD 아래 · 가장자리에서 조금 안쪽에 작은 고리 + 그쪽 화살표(화살표가 화면에 남게 모서리를 피한다).
    // 화면 안 대상은 HUD에 조금 걸려도 진짜 자리 그대로(멈춘 화면의 그 적 · 물건을 가리킨다). 화면(DOM) 대상(구조 칩 · 시험 칸)도 그대로
    const gut = parseFloat(root.style.getPropertyValue('--gut')) || 0; // 판 그림이 양옆으로 더 나간 폭(main.js resize)
    if (!spot.dom && !(x >= -gut && x <= width + gut && y >= 0 && y <= height)) {
      const margin = 60;
      const cx = Math.max(margin - gut, Math.min(width + gut - margin, x));
      const cy = Math.max(Math.min(height - margin, meetHudBottom(base) + 50), Math.min(height - margin, y));
      edge = Math.atan2(y - cy, x - cx);
      x = cx;
      y = cy;
      r = 30;
    }
    meetLayer.style.setProperty('--mx', `${x.toFixed(1)}px`);
    meetLayer.style.setProperty('--my', `${y.toFixed(1)}px`);
    meetLayer.style.setProperty('--mr', `${r.toFixed(1)}px`);
    meetLayer.style.setProperty('--ma', `${(edge ?? 0).toFixed(3)}rad`);
    meetLayer.classList.toggle('edge', edge !== null);
    const card = meetLayer.querySelector('#meet-card');
    if (!card) return;
    // 대상이 아래쪽 카드 자리에 들면 카드를 위로(HUD 아래) 올린다
    meetLayer.classList.remove('card-top');
    const low = card.getBoundingClientRect().top - base.top;
    meetLayer.classList.toggle('card-top', y + r > low - 10);
    const box = card.getBoundingClientRect();
    card.style.setProperty('--tx', `${Math.max(26, Math.min(box.width - 26, x - (box.left - base.left))).toFixed(1)}px`);
  }
  function showMeet(view = {}) {
    const card = uiMeetCard(view.key, view.char || run.char || 'pio');
    if (!card) return false;
    clearTimeout(meetArmTimer);
    const token = ++meetToken;
    meetKey = card.key;
    meetLayer.innerHTML = uiMeetMarkup(card, { index: view.index || 1, total: view.total || 1 });
    meetLayer.className = `meet-layer group-${card.group}`;
    meetLayer.setAttribute('aria-label', `새 몬스터: ${card.name}`);
    meetLayer.hidden = false;
    placeMeet(view);
    uiRestart(meetLayer.querySelector('#meet-card'), 'show');
    const ok = meetLayer.querySelector('#meet-ok');
    meetArmTimer = setTimeout(() => {
      if (token !== meetToken) return;
      ok.disabled = false;
      meetLayer.classList.add('armed');
      uiFocus(ok);
    }, UI_MEET_ARM_MS);
    ok.addEventListener('click', () => {
      if (ok.disabled || token !== meetToken) return;
      ok.disabled = true;
      handlers.onMeetDone?.(card.key);
    });
    return true;
  }
  function hideMeet() {
    clearTimeout(meetArmTimer);
    meetToken += 1;
    meetKey = null;
    if (meetLayer.hidden) return;
    meetLayer.hidden = true;
    meetLayer.className = 'meet-layer';
    meetLayer.innerHTML = '';
  }
  // 화면(DOM) 대상: 구조 칩(goal) · 시험 칸(trial). 보이면 { x, y, r }(앱 안 CSS px), 아니면 null
  function meetAnchor(key) {
    const sel = key === 'goal' ? '#mission-chip' : key === 'trial' ? '#bag-strip .bs-slot[data-trial]' : null;
    const el = sel ? root.querySelector(sel) : null;
    if (!el || el.closest('[hidden]')) return null;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const base = root.getBoundingClientRect();
    return { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2, r: Math.max(r.width, r.height) / 2 + 10 };
  }

  function showToast(text) {
    toast.textContent = text;
    toast.hidden = false;
    uiRestart(toast, 'pop');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 1800);
  }

  return {
    showStory,
    showStepIntro,
    hideStepIntro,
    showVictory,
    hideVictory,
    closeStory,
    storyOpen: () => Boolean(storyClose),
    showHud(show) {
      hud.hidden = !show;
      // 줄 서 있던 앞 판의 알림부터 버린다: 띠를 닫으면 다음 것이 바로 떠서, 새 판이 앞 판의 알림으로 시작했다
      run.alertQueue = [];
      run.bannerLater = null;
      hideMeet();
      hideBanner();
      hideNightCard();
      hideWave();
      hideChest();
      endBossName();
      clearTimeout(midNameTimer);
      hud.classList.remove('boss-on', 'row3-on', 'wave-on');
      $('#lh-chip').classList.remove('teach');
      clearTimeout(guardTimer);
      guardMark.hidden = true;
      guardMark.classList.remove('fly', 'pop');
      liftCue.classList.remove('on');
      liftCue.setAttribute('aria-hidden', 'true');
      // 판마다 새로: 가방·우두머리·중간 보스·등대 불빛은 첫 HUD 값이 올 때 다시 그린다
      bagStrip.hidden = true;
      $('#bag-body').innerHTML = '';
      $('#infusion').hidden = true;
      bagStrip.classList.remove('infused', 'infuse-gold', 'infuse-end', 'infuse-on');
      $('#boss-in').hidden = true;
      $('#infuse-chip').hidden = true;
      hud.classList.remove('boss-in-on', 'infuse-on', 'hint-on');
      $('#dawn').classList.remove('acts');
      $('#dawn-acts').hidden = true;
      $('#dawn-acts').innerHTML = '';
      $('#boss-row').classList.remove('enraged');
      $('#boss-cages').hidden = true;
      guideBand.show(null);
      // v0.23 지금 할 일 줄(판마다 새로, 첫 HUD 값이 오면 다시 그린다)
      $('#objective').hidden = true;
      hud.classList.remove('obj-on');
      run.stripLabel = '';
      run.slotsOpen = 0;
      run.slotNewAt = -1e9;
      run.infuseLabel = '';
      run.pendingInfo = null;
      run.trialAt = null;
      run.eventSpot = null;
      elitesEl.hidden = true;
      elitesEl.innerHTML = '';
      row3.classList.remove('on');
      midRow.hidden = true;
      midRow.classList.remove('named', 'rage');
      beaconEl.hidden = true;
      beaconEl.classList.remove('low', 'gnawed');
      lastHud = null;
      missionChip.hidden = true;
      missionChip.classList.remove('done', 'waiting', 'ding', 'bump');
      deepChip.hidden = true;
      hud.classList.remove('deep-night');
      $('#pill-group').classList.remove('with-mission');
      run.missionDone = false;
      // v0.21 판 안 표시(막 큰 글씨 · 숨 고르기 · 일어서기 · 줄의 봉인)도 판마다 새로
      hideActBanner();
      breathChip.hidden = true;
      breathChip.innerHTML = '';
      hud.classList.remove('breath-on');
      clearTimeout(reviveTimer);
      reviveMark.hidden = true;
      reviveMark.classList.remove('fly', 'pop');
      sealChip.hidden = true;
      $('#line-pill').classList.remove('has-seal', 'legend-seal');
      run.actGift = false;
      run.breathUntil = 0;
      run.breathAct = 0;
      run.bannerAct = 0;
      run.bannerSea = null;
      run.bannerLater = null;
      run.emberKind = null;
      run.alertQueue = [];
      run.nuriPending = false;
      run.hintQuiet = new Map();
      run.waitNotes = 0;
      if (show) {
        for (const key of Object.keys(last)) delete last[key];
        run.offers = 0;
        run.goldChain = null;
        run.followAt = -1e9;
        run.follow = 0;
        run.nightDue = 0;
        run.bossNameDue = 0;
        run.bossNameT = 0;
        run.rerolls = null;
        run.sealFound = new Set();
      }
    },
    // v0.21 이 판 캐릭터의 찾은 봉인 무기(growth.metaFor(...).found). showHud(true) 뒤에 부른다
    // v0.27 보스 연출: HUD가 물러나고 위아래 띠가 들어온다 · 포효하는 순간의 이름 카드(null이면 닫는다) · 되찾은 불씨 띠
    cinema(on) {
      cineShown = Boolean(on);
      root.classList.toggle('cine-on', cineShown);
    },
    bossCard(kind, again = false, step = 1) {
      const markup = kind ? uiBossCardMarkup(kind, again, step) : '';
      bossCardEl.hidden = !markup;
      bossCardEl.innerHTML = markup;
      if (markup) uiRestart(bossCardEl, 'show');
    },
    emberBand: n => showAlert(uiEmberAlert(n)),
    // v0.40 처음 겪는 공격의 안내(ui/guideBand.js): 글을 띄운다(null이면 닫는다) · 읽고 난 뒤 작게
    guide: view => { guideBand.show(view); if (!view) flushAlerts(); },
    guideSettle: () => { guideBand.settle(); flushAlerts(); },
    setRunSeals(found) {
      run.sealFound = new Set(Array.isArray(found) ? found.filter(id => typeof id === 'string') : []);
    },
    bankBanner,
    updateHud,
    // 사건 → 경고 띠(eliteSpawn·eliteKilled·midbossWarning·midbossPhase2·midbossKilled·bossWarning·lighthouseLow·waveWarning)
    // v0.21: 막 전환(actChange · actBreak · actGift)은 가운데 큰 글씨 · 숨 고르기 · 막 선물 창 제목, 봉인·둥지·일어서기는 경고 띠
    handleEvent(event) {
      if (!event || hud.hidden) return;
      if (event.type === 'sealBanked' && event.weapon) run.sealFound.add(event.weapon);
      // v0.22 시험 칸(작가 v22.trial.got: 이때는 봉인 맡김 줄 대신): 같은 봉인의 맡김 띠가 바로 뒤에 와도 시험 칸 줄을 남긴다
      if (event.type === 'sealTrial') run.trialAt = { weapon: event.weapon, at: performance.now() };
      if (event.type === 'sealBanked' && run.trialAt && run.trialAt.weapon === event.weapon && performance.now() - run.trialAt.at < 1500) return;
      // v0.27 막 보스 처치: "처치!" 띠 대신 불씨 띠(불씨가 주인공에게 닿을 때 main이 emberBand). 막 큰 글씨는 그 뒤로 미룬다
      if (event.type === 'emberGained') {
        run.emberKind = event.kind;
        return;
      }
      if (event.type === 'midbossKilled' && run.emberKind === event.kind) return;
      // v0.35 항해: 막이 바뀌었다는 말 대신, 새 바다에 들어설 때 그 바다의 이름
      if (event.type === 'voyLeg') {
        showActBanner({ act: event.act, sea: event.name });
        return;
      }
      if (event.type === 'actChange' && lastHud && lastHud.voyage) return;
      if (event.type === 'actChange') {
        showActBanner({ ...event, later: Boolean(run.emberKind) });
        return;
      }
      if (event.type === 'actBreak') {
        run.breathAct = Math.max(1, Math.round(Number(event.act) || run.bannerAct || 1));
        run.breathUntil = performance.now() + Math.max(0, Number(event.dur) || 10) * 1000;
        // 누리 한마디는 막 선물을 고른 뒤 띠로(창이 없으면 막 큰 글씨 뒤). 그때까지 코어 안내 줄의 같은 말은 쉰다
        run.nuriPending = true;
        const nuriLine = uiBreathLine(run.breathAct);
        if (nuriLine) run.hintQuiet.set(nuriLine, performance.now() + 120000);
        // 막 배너가 아직 없으면(actChange가 따로 오지 않으면) 같이 띄운다
        if (!run.bannerLater && (actBanner.hidden || run.bannerAct !== run.breathAct)) showActBanner({ act: run.breathAct });
        if (!run.bannerLater) setTimeout(sayBreathNuri, UI_ACT_BANNER_MS + 300);
        return;
      }
      if (event.type === 'actGift') {
        markActGift(Number(event.act) || 0);
        return;
      }
      showAlert(uiEventAlert(event, { char: run.char, firstNight: run.firstNight }));
    },
    // 그 밖의 짧은 경고(필요하면 main.js가 직접): tone은 danger · info · plain
    alert: (text, tone = 'danger', glyph = 'moth') => showAlert({ key: `direct:${text}`, text, tone, glyph }),
    showCards,
    hideCards,
    cardsVisible: () => !cards.hidden && !cards.classList.contains('leaving'),
    // 숫자키 선택도 탭과 같은 점화 연출을 거친다. 열린 카드가 없으면 false.
    pressCard(index) {
      if (cards.hidden || cards.classList.contains('leaving')) return false;
      const button = cards.querySelectorAll('[data-card]')[index];
      if (!button) return false;
      button.click();
      return true;
    },
    // 상자 열림(보통은 updateHud의 phase 'chest'가 연다. 화면 검토·하네스는 직접 부른다)
    showChest: data => showChest(data, `direct:${Date.now()}`),
    hideChest: () => hideChest(),
    chestVisible: () => !chest.hidden,
    showTitle,
    showPause,
    showResult,
    clearScreen,
    showToast,
    // v0.21 마을 화면(시작 화면·결과가 스스로 연다. 하네스·main은 직접 열 수도 있다)
    showVillage: profile => openVillage(profile),
    // v0.36 시험장
    showArena: openArena,
    hideArena: closeArena,
    arenaTick: dps => { if (arena) arena.tick(dps); },
    arenaTop: () => (arena ? arena.top() : 0),
    arenaSet: pick => { if (arena) arena.set(pick); },
    arenaOpen: () => Boolean(arena),
    showForge: openForge,
    villageOpen: () => (village ? village.tab() : null),
    // 설명 카드가 열려 있으면 그 실험 id(테스트·화면 검토용), 아니면 null.
    introOpen: () => (intro.hidden ? null : (intro.className.match(/exp-(weaver|builder)/) || [])[1] || null),
    codexOpen: () => !codex.hidden && panelKind === 'codex',
    // v0.23 처음 보는 것 카드(main.js가 판을 멈추고 연다) · 자리 다시 잡기(화면 크기 바뀜) · 닫기 · 열린 카드 열쇠 · 화면(DOM) 대상 자리
    showMeet,
    placeMeet,
    hideMeet,
    meetOpen: () => meetKey,
    meetAnchor,
    // v0.24 위쪽 HUD 덩어리의 아래 끝(앱 안 CSS px, HUD가 숨어 있으면 0): 렌더러가 보스를 그 아래로 담는다(main.js가 몇 프레임마다 잰다)
    hudBottom: () => (hud.hidden ? 0 : meetHudBottom(root.getBoundingClientRect())),
    bannerBottom: () => bannerFloor,
    notesBottom: () => (hud.hidden ? 0 : notesBottom(root.getBoundingClientRect())),
    // v0.40 보스가 위쪽 HUD 뒤에 서 있는 동안 HUD가 옅어진다
    seeThrough: on => set('seeThrough', Boolean(on), value => hud.classList.toggle('see', value)),
    fusing: on => uiFusing(Boolean(on)),
    // v0.23 도감(멈춤 · 하네스에서 바로 연다)
    openCodex: (profile, origin = null, char = null) => openCodex(profile || lastProfile, origin, char),
    // v0.20 열린 판: 'codex' | 'achv' | 'info:<캐릭터>' | null
    panelOpen: () => (codex.hidden ? null : panelKind),
  };
}
