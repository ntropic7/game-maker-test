// DOM 화면: 시작(마을 + 캐릭터 고르기), HUD, 등불 카드(보통·금빛), 상자 열림, 멈춤(가방·설정), 도감, 결과.
// 판 중 원칙: 화면 중앙에 패널 없음(v0.20 카드 창은 아래쪽, HUD 첫 두 줄과 위쪽 판은 늘 보인다), 글자 요소는 적게, 판 중 버튼은 멈춤과 가방 줄 둘.
// HUD 세 줄: [하트 · 줄 칩 · 멈춤] / [레벨(빛) · 등대 불빛 · 새벽 바] / [가방 줄 · 우두머리]. 그 아래 중간 보스·보스 막대, 힌트 띠.
// 잠깐 뜨는 이름표(밤 이름·보스 이름)와 물결 띠는 힌트 띠를 빌려 쓰고, 힌트·배너가 오면 물러난다.
// HUD는 값이 바뀔 때만 DOM을 고쳐 매 프레임 비용을 줄인다.
import { windowsLit, NAMED_NAMES, josa, isDeepUnlocked } from '../save.js';
import { EVENTS, TIMELINE } from '../core/config.js';
import { ITEM_BY_ID } from '../core/items.js';
import { GROWTH_COPY } from '../core/growthCopy.js';
import { affordableCount } from '../growth.js';
import { icon, HEART, UI_SCARF, UI_EYES, UI_EVENT_ICON, UI_NIGHT_ICON, UI_BOSS_ICON, UI_BOSS_NAME, UI_NIGHT_BOSS, UI_LIFT_ICON, faceSvg, uiCharFace } from './icons.js';
import { uiBannerModel, uiActBannerModel, UI_ACT_BANNER_MS } from './banner.js';
import { uiEsc, uiCatOf, uiCardMarkup, uiBagKey, uiBagStripModel, uiBagView, uiChestMarkup, uiCodexView, uiFill, uiIconOr, uiShardIcon, uiItemIconName, UI_ELITE_NAMES } from './bag.js';
import { uiResultMarkup, uiSurveyAnswered, uiSurveyLabel, UI_SURVEY, uiCharTiles, uiStartBlock, uiCodexRow, uiLastChar, uiCharById, uiResultGrowth, uiVillageView, UI_SHARD_START, UI_SHARD_STEP } from './result.js';
import { uiStageTiles, uiStageOpen, uiAchieveBtn, uiAchieveView, uiCharSheet, uiGiftPick, uiGiftLine } from './meta.js';
import { uiVillageMount } from './village.js';
import { uiIntroMarkup } from './intro.js';
import { AUDIO_CHEST } from '../audio/audio.js';

const UI_VILLAGE_ORDER = ['bori', 'dodam', 'rang', 'nuri', 'neoul'];
// 팁 줄 화자 이름(사건 진행자의 "랑: …" 접두어가 없을 때 쓴다). v0.21 대장장이 모루(작가 §1.4)
const UI_SPEAKER_NAMES = { bori: '보리', dodam: '도담', rang: '랑', nuri: '누리', neoul: '너울', moru: '모루', pio: '피오', daol: '다올' };
// v0.21 주인공 목소리(core metaSay · 일어서기: 말하는 사람 = 캐릭터 id)는 시작 화면과 같은 캐릭터 얼굴로(도담은 마을 얼굴 그대로)
const UI_HERO_FACE = { pio: 'pio', daol: 'weaver' };
const uiSpeakerFace = id => (UI_HERO_FACE[id] ? uiCharFace(UI_HERO_FACE[id]) : faceSvg(id));
// 경고 띠에 띄운 말은 그동안(과 카드 창 · 멈춤으로 판 시간이 멈춘 사이) 힌트 줄에 다시 띄우지 않는다(코어 안내 줄과 같은 말이 두 번 보이지 않게)
const UI_HINT_QUIET_MS = 15000;
// 마을에 돌아온 주민의 한 마디 / 아직 못 만난 주민이 있는 곳(다음 판의 작은 목표). 말투는 캐릭터마다 다르다(설계 §10).
const UI_REMARKS = {
  bori: ['어젯밤 고마웠단다. 화덕에 빵 구워 두마.', '과수원 길가에 누가 웅크리고 있어'],
  dodam: ['등대에 포 달아 뒀다. 든든할 거다.', '동쪽 어둠에서 망치 소리가 들려'],
  rang: ['등대 계단에서 북을 칠게. 둥, 둥!', '서쪽 어둠에서 북소리가 들려'],
  nuri: ['피오, 오늘 밤도 같이 가자!', '장수풍뎅이 등에 누가 갇혀 있어'],
  neoul: ['등불 켜 두마. 또 와.', '강 건너에서 노 젓는 소리가 들려'],
};
// 경고 띠(물결 예고·우두머리·중간 보스·보스 예고·등대 위험): 힌트 띠 자리에 짧게 한 줄. 문장은 작가 문서(afterlight-v019-new-copy.md) 그대로.
// 물결 예고는 예고가 끝날 때까지 깜빡이고, 나머지는 잠깐 떴다가 물러난다. tone: danger(빨강) · info(청록) · plain(보통)
const UI_WAVE_TEXT = { ring: '나방이 에워싼다!', surge: '나방이 몰려온다!', stream: '나방 떼가 돌진한다!', mixed: '전부 몰려온다!' };
const UI_WAVE_TONE = { ring: 'danger', surge: 'info', stream: 'danger', mixed: 'danger' };
const UI_ALERT_MS = 2200;
// v0.20 결과 연출 시각(초): 도장이 종이에 닿는 순간(style.css stamp-in 0.32초 + 0.62초의 55%), 새 도전 과제 띠가 뜨는 순간(.achv-new)
const UI_STAMP_HIT = 0.66;
const UI_ACHV_SHOW = 1.3;
// 새벽 바 표식 그림(hud.marks의 kind)
const UI_MARK_ICON = { wave: 'moth', elite: 'crown', midboss: 'burr' };
// v0.21 봉인 상자 그림(그림 팀 'seal'이 오면 그것, 아직이면 상자) · 무기 그림 · 무기 이름(전설은 작가 글)
const uiSealSvg = () => uiIconOr('seal', 'chest');
const uiWeaponSvg = id => icon(uiItemIconName(ITEM_BY_ID[id] || { id, icon: id }, 'weapon'));
const uiWeaponName = id => (ITEM_BY_ID[id] && ITEM_BY_ID[id].name) || (GROWTH_COPY.legends[id] && GROWTH_COPY.legends[id].name) || '';
// v0.21 왕거미 그림(그림 팀 'queenSpider'가 오면 그것, 아직이면 왕관)
const uiQueenSvg = () => uiIconOr('queenSpider', 'crown');
// 사건 → 경고 띠(main.js route()가 ui.handleEvent(event)로 넘긴다). 물결 예고는 HUD(hud.wave)만으로도 뜬다.
// v0.21 캐릭터별 봉인 줄: 그 판 캐릭터 줄이 있으면 그것, 없으면 기본(안내) 줄(작가 §0)
const uiSealLine = (kind, char, vars = {}) => uiFill((GROWTH_COPY.seal.by[char] && GROWTH_COPY.seal.by[char][kind]) || GROWTH_COPY.seal[kind] || '', vars);
const uiEventAlert = (event, ctx = {}) => {
  const char = ctx.char || 'pio';
  switch (event.type) {
    // v0.21 봉인 상자(§2.4, 작가 §2.3): 떨굼(금빛) · 맡김(무기 이름, 금빛) · 잃음(위험). 전설이 떨어지면 막 풀려난 누리가 말한다.
    // 코어 안내 줄보다 조금 길게 띄워 같은 말이 두 번 보이지 않게 한다(띠가 떠 있는 동안 힌트는 숨는다)
    case 'sealDrop':
      if (event.legend) return { key: `sealDrop:${event.weapon || ''}`, text: (GROWTH_COPY.seal.nuri.legendDrop && GROWTH_COPY.seal.nuri.legendDrop[char]) || GROWTH_COPY.seal.dropLegend, tone: 'gold', face: 'nuri', ms: 3400 };
      return { key: `sealDrop:${event.weapon || ''}:${Math.round(event.x || 0)}`, text: uiSealLine('drop', char), tone: 'gold', svg: uiSealSvg(), ms: 3000 };
    case 'sealBanked':
      if (event.legend) return { key: `sealBanked:${event.weapon || ''}`, text: uiSealLine('bankedLegend', char), tone: 'gold', svg: event.weapon ? uiWeaponSvg(event.weapon) : uiSealSvg(), ms: 3400 };
      return { key: `sealBanked:${event.weapon || ''}`, text: uiSealLine('banked', char, { weapon: uiWeaponName(event.weapon) }), tone: 'gold', svg: event.weapon ? uiWeaponSvg(event.weapon) : uiSealSvg(), ms: 3400 };
    case 'sealLost': return { key: `sealLost:${event.weapon || ''}`, text: uiSealLine('lost', char), tone: 'danger', svg: uiSealSvg(), ms: 3000 };
    // v0.21 부엉이 둥지(D6, 작가 §2.6): 채 간 것이 둥지에 25초 남는다 → 데리러 가라. 되찾음은 캔버스 글자(그림 팀),
    // 봉인이 사라질 때는 sealLost가 같이 오므로 주민일 때만 띠를 띄운다
    // 봉인은 코어 안내 줄과 같은 말(그 판 주인공 nestDrop 줄이 있으면 그것, loot.js metaSay)
    case 'nestDrop': return { key: `nestDrop:${Math.round(event.x || 0)}:${Math.round(event.y || 0)}`, text: event.seal ? ((GROWTH_COPY.seal.by[char] && GROWTH_COPY.seal.by[char].nestDrop) || GROWTH_COPY.nest.drop.seal) : GROWTH_COPY.nest.drop.villager, tone: event.seal ? 'gold' : 'danger', svg: event.seal ? uiSealSvg() : icon('people'), ms: 3400 };
    case 'nestGone': return event.seal ? null : { key: `nestGone:${Math.round(event.x || 0)}`, text: GROWTH_COPY.nest.gone.villager, tone: 'danger', glyph: 'people', ms: 2800 };
    // v0.21 일어서기(§2.6): 그 판 주인공 말
    case 'revive': return { key: `revive:${Math.round(event.x || 0)}`, text: (GROWTH_COPY.reviveBy && GROWTH_COPY.reviveBy[char]) || GROWTH_COPY.revive, tone: 'gold', glyph: 'sun', ms: 2400 };
    case 'waveWarning': return { key: `wave:${event.index}`, text: UI_WAVE_TEXT[event.kind] || UI_WAVE_TEXT.surge, tone: UI_WAVE_TONE[event.kind] || 'danger', glyph: event.kind === 'mixed' ? 'burr' : 'moth', hold: true };
    case 'eliteSpawn': {
      const name = UI_ELITE_NAMES[event.kind] || '대장';
      return { key: `elite:${event.kind}:${Math.round(event.x || 0)}`, text: `${name}${josa(name, '이', '가')} 나타났다!`, tone: 'danger', glyph: 'crown' };
    }
    case 'eliteKilled': return { key: `eliteKilled:${Math.round(event.x || 0)}`, text: '대장을 쓰러뜨렸다!', tone: 'plain', glyph: 'crown' };
    // v0.21 중간 보스 2 왕거미: 같은 사건 이름에 kind가 붙는다(작가 enemyWarn). 왕밤송이는 예전 문장 그대로
    case 'midbossWarning': return event.kind === 'queenSpider'
      ? { key: 'midbossWarning:queenSpider', text: GROWTH_COPY.enemyWarn.queenSpider, tone: 'danger', svg: uiQueenSvg() }
      : { key: 'midbossWarning', text: '왕밤송이가 굴러온다!', tone: 'danger', glyph: 'burr' };
    case 'midbossPhase2': return event.kind === 'queenSpider'
      ? { key: 'midbossPhase2:queenSpider', text: GROWTH_COPY.enemyWarn.queenSpiderPhase2, tone: 'danger', svg: uiQueenSvg() }
      : { key: 'midbossPhase2', text: '왕밤송이가 화났다!', tone: 'danger', glyph: 'burr' };
    case 'midbossKilled': return event.kind === 'queenSpider'
      ? { key: 'midbossKilled:queenSpider', text: GROWTH_COPY.enemyWarn.queenSpiderKilled, tone: 'plain', svg: uiQueenSvg() }
      : { key: 'midbossKilled', text: '왕밤송이를 쓰러뜨렸다!', tone: 'plain', glyph: 'burr' };
    case 'bossWarning': return { key: 'bossWarning', text: '장수풍뎅이가 온다!', tone: 'danger', glyph: 'beetle' };
    case 'lighthouseLow': return { key: 'lighthouseLow', text: '등대가 꺼져 간다!', tone: 'danger', glyph: 'tower' };
    // v0.20 구조 목표(문장은 mission.js와 같다. 작가 문장이 오면 바꾼다). 코어 힌트(2.6초·3.2초)보다 조금 길게 띄워 같은 말이 두 번 보이지 않게 한다.
    case 'missionDone': return { key: 'missionDone', text: `구조 목표 ${event.goal}명 달성!`, tone: 'gold', glyph: 'check', ms: 2800 };
    case 'dawnBlocked': return { key: `dawnBlocked:${event.need}`, text: `주민 ${event.need}명만 더 데려와 ${ctx.char === 'dodam' ? '줘요' : '줘'}!`, tone: 'info', face: 'nuri', ms: 3400 };
    default: return null;
  }
};
// 힌트 색: 코어가 hud.hintTone을 주면 그것을, 없으면 예전처럼 글자로 고른다
const UI_HINT_TONE = { danger: 'danger', gold: 'golden', info: 'guide' };
// 판 시작 밤 이름표·보스 이름표가 떠 있는 시간(ms). 결과 화면의 출발 단추가 켜지기까지의 시간(헛탭 방지, ms).
const UI_NIGHT_CARD_MS = 2400;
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
const UI_MISSION_FX = ['bump', 'ding'];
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
          <span class="guard-mark" id="guard-mark" role="img" aria-label="잔칫상 목도리: 한 번은 쓰러지지 않아" hidden>${UI_SCARF}</span>
          <span class="revive-mark" id="revive-mark" role="img" aria-label="" hidden>${icon('sun')}<b aria-hidden="true"></b></span>
        </div>
        <div class="pill-group" id="pill-group">
          <div class="line-pill" id="line-pill" role="img" aria-label="줄 인원">
            <span class="lp-main"><span class="line-lamp" aria-hidden="true"></span><span class="seal-chip" id="seal-chip" aria-hidden="true" hidden>${uiSealSvg()}<b></b></span><span class="line-tag" aria-hidden="true">줄</span><b id="line-count">0</b><small id="line-max"></small></span>
            <span class="lp-sub" id="line-sub" aria-hidden="true" hidden></span>
          </div>
          <div class="mission-chip" id="mission-chip" role="img" aria-label="구조 목표" hidden>
            <i class="mc-face" id="mission-face" aria-hidden="true">${faceSvg('nuri')}</i>
            <span class="mc-text" aria-hidden="true"><span class="mc-top" id="mission-top">구조</span><span class="mc-main" id="mission-main"></span></span>
            <i class="mc-bar" aria-hidden="true"><em id="mission-fill"></em></i>
          </div>
        </div>
        <button class="icon-button pause-button" id="pause-btn" type="button" aria-label="잠깐 멈춤"><span class="pause-glyph" aria-hidden="true"></span></button>
      </div>
      <div class="hud-row hud-row2">
        <div class="lh-chip" id="lh-chip" role="img" aria-label="레벨 1">
          <span class="lh-tower">${icon('mote')}</span><b id="level">1</b>
          <i class="lh-bar" aria-hidden="true"><em id="level-fill"></em></i>
          <span class="lh-next" id="lh-next" aria-hidden="true">${icon('lamp')}</span>
        </div>
        <div class="beacon-chip" id="beacon" role="img" aria-label="등대 불빛" hidden>
          <span class="bc-tower" aria-hidden="true">${icon('tower')}</span>
          <i class="bc-bar" aria-hidden="true"><em id="beacon-fill"></em></i>
          <b class="bc-gnaw" id="beacon-gnaw" aria-hidden="true" hidden></b>
        </div>
        <span class="deep-chip" id="deep-chip" role="img" aria-label="깊은 밤" hidden>${icon('moon')}<b aria-hidden="true">깊은 밤</b></span>
        <div class="dawn" id="dawn" role="img" aria-label="새벽까지">
          <div class="dawn-track">
            <i class="dawn-fill" id="dawn-fill"></i>
            <span class="dawn-marks" id="dawn-marks" aria-hidden="true"></span>
            <span class="dawn-moon" aria-hidden="true"></span>
            <span class="dawn-event" id="dawn-event" aria-hidden="true" hidden></span>
            <span class="dawn-boss" id="dawn-boss" style="left:${UI_BOSS_MARK * 100}%" aria-hidden="true">${icon(UI_BOSS_ICON.beetle)}</span>
            <span class="dawn-sun" aria-hidden="true"></span>
          </div>
        </div>
      </div>
      <div class="hud-row hud-row3" id="hud-row3">
        <button class="bag-strip" id="bag-strip" type="button" aria-label="가방 열기" hidden></button>
        <span class="elite-chips" id="elites" role="img" aria-label="우두머리 체력" hidden></span>
      </div>
      <div class="boss-row midboss-row" id="midboss-row" role="img" aria-label="중간 보스 체력" hidden>
        <span class="boss-icon">${icon('burr')}</span><span class="boss-name mb-name" id="midboss-name" aria-hidden="true">왕밤송이</span><i><em id="midboss-fill"></em></i>
      </div>
      <div class="boss-row" id="boss-row" role="img" aria-label="보스 체력" hidden>
        <span class="boss-icon" id="boss-icon">${icon('beetle')}</span><span class="boss-name" id="boss-name" aria-hidden="true"></span><i><em id="boss-fill"></em></i>
      </div>
      <div class="hint" id="hint" aria-live="polite" hidden></div>
      <div class="wave-banner" id="wave-banner" role="status" hidden></div>
      <div class="night-card" id="night-card" role="status" hidden></div>
      <div class="bank-banner" id="bank-banner" role="status" hidden></div>
      <div class="act-banner" id="act-banner" role="status" hidden></div>
      <div class="breath-chip" id="breath-chip" role="status" hidden></div>
      <div class="lift-cue" id="lift-cue" aria-hidden="true"><span class="lift-icon">${UI_LIFT_ICON}</span><b class="lift-text">손을 떼면 펑!</b></div>
    </div>
    <div class="cards" id="cards" hidden></div>
    <div class="chest-overlay" id="chest" role="dialog" aria-modal="true" aria-labelledby="chest-title" hidden></div>
    <div class="screen" id="screen"></div>
    <section class="exp-intro" id="exp-intro" role="dialog" aria-modal="true" aria-labelledby="exp-intro-title" aria-describedby="exp-intro-line exp-intro-rule" hidden></section>
    <section class="codex-sheet" id="codex" role="dialog" aria-modal="true" aria-labelledby="codex-title" hidden></section>
    <div class="toast" id="toast" role="status" hidden></div>`);

  const $ = selector => root.querySelector(selector);
  const hud = $('#hud');
  const cards = $('#cards');
  const chest = $('#chest');
  const screen = $('#screen');
  const toast = $('#toast');
  const guardMark = $('#guard-mark');
  const intro = $('#exp-intro');
  const codex = $('#codex');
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
  let actTimer = 0;
  let reviveTimer = 0;
  let introToken = 0;
  let introKey = null;
  let codexKey = null;
  const last = {};
  let toastTimer = 0;
  let cardToken = 0;
  let cardsLeaveTimer = 0;
  let rerollTimer = 0;
  let bannerTimer = 0;
  let guardTimer = 0;
  let nightTimer = 0;
  let bossNameTimer = 0;
  let midNameTimer = 0;
  let waveTimer = 0;
  let alertKey = '';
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
  const run = { firstNight: false, offers: 0, goldChain: null, followAt: -1e9, follow: 0, nightDue: 0, bossNameDue: 0, rerolls: null, chestKey: null, actGift: false, breathUntil: 0, breathAct: 0, sealFound: new Set(), hintQuiet: new Map(), nuriPending: false };
  // 시작 화면에서 고른 캐릭터(마을을 오가도 기억한다)
  let titleChar = null;
  // v0.20(M2) 시작 화면에서 고른 밤 · 밤마다 깊은 밤 켬 · 캐릭터마다 고른 시작 선물(고르면 main도 저장한다)
  let titleNight = 'orchard';
  const titleDeep = { orchard: false, ferry: false };
  const titleGift = {};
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
  bagStrip.addEventListener('click', () => handlers.onPause());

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
    if (s.crossings && s.crossings.some(item => item.id === 'pontoon' && !item.open)) return 'bridge:closed';
    const now = performance.now();
    if (now - run.followAt >= UI_FOLLOW_MS) {
      run.followAt = now;
      const quiet = s.firstNight && s.t < UI_GOLD_QUIET;
      run.follow = !quiet && s.phase === 'playing' && (s.following || 0) >= UI_FOLLOW_MIN ? s.following : 0;
    }
    return run.follow ? `follow:${run.follow}` : '';
  }

  function lineLabel(s, sub) {
    const extra = sub.startsWith('kids:') ? `, 손주 ${sub.slice(5)}` : sub.startsWith('follow:') ? `, 따라오는 적 ${sub.slice(7)}` : sub === 'bridge:closed' ? ', 배다리 닫힘' : '';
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
    set('hearts', `${s.hearts}/${s.maxHearts}`, (value, before) => {
      const hearts = $('#hearts');
      const prev = before ? Number(before.split('/')[0]) : s.hearts;
      // v0.21 훈련(튼튼한 몸 +3)과 장비가 겹치면 하트가 9개를 넘는다: 그때는 하트 하나 + "7/10"으로 줄인다(첫 줄 폭 지키기).
      // 좁은 화면(380 미만)은 일어서기 표 · 목도리 · 구조 목표 칩까지 한 줄에 들어가야 해서 7개부터 줄인다
      const compact = s.maxHearts >= (hud.clientWidth > 0 && hud.clientWidth < 380 ? 7 : 9);
      hearts.innerHTML = compact
        ? `<span class="heart ${s.hearts > 0 ? 'full' : 'empty'}${s.hearts < prev ? ' broke' : ''}">${HEART}</span><b class="hearts-n">${s.hearts}<small>/${s.maxHearts}</small></b>`
        : Array.from({ length: s.maxHearts }, (_, i) => `<span class="heart ${i < s.hearts ? 'full' : 'empty'}${i === s.hearts && s.hearts < prev ? ' broke' : ''}">${HEART}</span>`).join('');
      hearts.classList.toggle('compact', compact);
      hearts.classList.toggle('many', s.maxHearts > 6);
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
        el.innerHTML = `<i class="ls-eyes" aria-hidden="true">${UI_EYES}</i><span>따라옴 <b>${value.slice(7)}</b></span>`;
      } else if (value === 'bridge:closed') {
        el.className = 'lp-sub bridge';
        el.innerHTML = `<i class="ls-icon" aria-hidden="true">${icon('bridge')}</i><span>배다리</span><i class="ls-x" aria-hidden="true">${icon('cross')}</i>`;
      } else {
        el.innerHTML = '';
      }
    });
    set('lineLabel', lineLabel(s, sub), value => pill.setAttribute('aria-label', value));

    // v0.20 구조 목표 칩(줄 칩에 붙은 작은 칸, 작가 §5.1): 진행 "구조 18/50"(사람 그림 + 얇은 막대),
    // 채우면 금빛 "달성"(체크) + "구조 53"(수는 계속 오른다), 누리가 먼저 와서 기다리면 누리 얼굴 + "7명만 더"가 청록으로 숨 쉰다.
    if (s.character) run.char = s.character;
    // v0.20(M2) 깊은 밤 판이면 새벽 바 앞에 보랏빛 "깊은 밤" 칩(새벽 바의 달도 보랏빛)
    set('deep', s.difficulty === 'deep', on => {
      deepChip.hidden = !on;
      hud.classList.toggle('deep-night', on);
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
        $('#mission-top').innerHTML = waiting ? '' : done ? `<i class="mc-check">${icon('check')}</i>달성` : `<i class="mc-ic">${icon('people')}</i>구조`;
        $('#mission-main').innerHTML = waiting
          ? `<b>${need}</b><small>명만 더</small>`
          : done ? `<small>구조</small><b>${rescued}</b>` : `<b>${rescued}</b><small>/${goal}</small>`;
        $('#mission-fill').style.width = `${Math.min(100, Math.round((rescued / goal) * 100))}%`;
        missionChip.setAttribute('aria-label', waiting ? `누리가 등대에서 기다려. 주민 ${need}명만 더` : done ? `구조 ${rescued}명, 목표 달성` : `구조 ${rescued}명, 목표 ${goal}명`);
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
        beaconEl.setAttribute('aria-label', `등대 불빛 ${Math.ceil(beacon.hp || 0)}/${beacon.maxHp}${gnawers ? `, 빛갉이 ${gnawers}마리가 갉는 중` : ''}${beacon.low ? ', 꺼질 것 같아' : ''}`);
      });
    }

    // v0.19 가방 줄: 무기 4칸 + 장비 4칸. 가방 내용이 바뀔 때만 다시 그린다.
    const items = s.items;
    set('bagOn', Boolean(items), on => {
      bagStrip.hidden = !on;
      refreshRow3();
    });
    if (items) {
      set('bagKey', uiBagKey(items), () => {
        const model = uiBagStripModel(items);
        bagStrip.innerHTML = model.html;
        bagStrip.setAttribute('aria-label', model.label);
        bagStrip.classList.toggle('ready', model.ready);
      });
    }

    // v0.19 우두머리(정예) 체력: 왕관 + 작은 막대(머리 위 막대는 캔버스가 그린다)
    const elites = Array.isArray(s.elites) ? s.elites.filter(Boolean).slice(0, 2) : [];
    set('elites', elites.map(e => `${e.kind}:${Math.round((e.hp ?? 1) * 40)}`).join('|'), value => {
      elitesEl.hidden = !value;
      elitesEl.innerHTML = elites.map(e => `<i class="elite-chip" data-kind="${uiEsc(e.kind)}"><span class="ec-crown">${icon('crown')}</span><b><em style="width:${Math.max(0, Math.min(100, Math.round((e.hp ?? 1) * 100)))}%"></em></b></i>`).join('');
      elitesEl.setAttribute('aria-label', elites.map(e => `${UI_ELITE_NAMES[e.kind] || '우두머리'} 체력 ${Math.round((e.hp ?? 1) * 100)}%`).join(', ') || '우두머리 체력');
      refreshRow3();
    });

    set('dawn', Math.round(dawnFill(s) * 400), value => { $('#dawn-fill').style.width = `${value / 4}%`; });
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
    const ev = s.event;
    set('event', ev ? `${ev.id}:${ev.stage}` : '', (value, before) => {
      const mark = $('#dawn-event');
      const dawn = $('#dawn');
      if (!ev) {
        mark.hidden = true;
        dawn.setAttribute('aria-label', '새벽까지');
        return;
      }
      const known = ev.stage !== 'scheduled';
      const at = Math.min(1, (ev.at || EVENTS.startAt) / bossDue) * UI_BOSS_MARK;
      mark.hidden = false;
      mark.style.left = `${(at * 100).toFixed(2)}%`;
      mark.className = `dawn-event ${ev.id} ${ev.stage}`;
      mark.innerHTML = known ? icon(UI_EVENT_ICON[ev.id] || 'question') : icon('question');
      const name = ev.name || EVENTS[ev.id]?.name || '';
      dawn.setAttribute('aria-label', known ? `새벽까지, 사건 ${name}${ev.stage === 'active' ? ' 진행 중' : ev.stage === 'done' ? ' 끝남' : ''}` : '새벽까지, 밤 중간에 무슨 일이 생겨');
      if (known && before && before.endsWith(':scheduled')) uiRestart(mark, 'flip');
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
        // 쉼이 끝나 적이 다시 나오는 순간 그 막의 새 위협을 경고 띠로(작가 §2.5: acts[n].sub)
        const act = run.breathAct || (s.act && s.act.n) || 0;
        const sub = before > 0 && act && GROWTH_COPY.acts[act] ? GROWTH_COPY.acts[act].sub : null;
        if (sub && s.phase === 'playing') showAlert({ key: `actSub:${act}`, text: sub, tone: 'danger', glyph: 'moth', ms: 2600 });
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

    // 밤의 보스: 나오기 전에는 밤 정의로(새벽 바 표식), 나오면 bossType으로.
    const nightId = s.night?.id || 'orchard';
    const bossKind = UI_BOSS_ICON[s.bossType] ? s.bossType : UI_NIGHT_BOSS[nightId] || 'beetle';
    set('bossKind', bossKind, value => {
      $('#dawn-boss').innerHTML = icon(UI_BOSS_ICON[value]);
      $('#dawn-boss').classList.toggle('heron', value === 'heron');
      $('#boss-icon').innerHTML = icon(UI_BOSS_ICON[value]);
      $('#boss-name').textContent = UI_BOSS_NAME[value] || '';
      $('#boss-row').setAttribute('aria-label', `${UI_BOSS_NAME[value] || '보스'} 체력`);
      $('#boss-row').dataset.boss = value;
    });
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
        showNightCard(nightId, s.night?.name);
      }
    }

    const bossVisible = s.bossHp !== null && s.bossHp !== undefined;
    set('boss', bossVisible, value => {
      const row = $('#boss-row');
      row.hidden = !value;
      endBossName();
      // 보스 이름표: 등장 순간에만 몇 초. 그 뒤는 아이콘 + 막대만.
      run.bossNameDue = value ? now + UI_LABEL_WAIT_MS : 0;
      if (value) uiRestart(row, 'enter');
    });
    if (run.bossNameDue && bossVisible) {
      if (now > run.bossNameDue) run.bossNameDue = 0;
      else if (quiet) {
        run.bossNameDue = 0;
        $('#boss-row').classList.add('named');
        bossNameTimer = setTimeout(endBossName, UI_BOSS_NAME_MS);
      }
    }
    if (bossVisible) {
      set('bossFill', Math.round(s.bossHp * 400), value => {
        $('#boss-fill').style.width = `${value / 4}%`;
        uiRestart($('#boss-row'), 'hurt');
      });
      set('bossPhase2', s.bossPhase2, value => { $('#boss-row').classList.toggle('rage', Boolean(value)); });
    }

    // v0.19 중간 보스(왕밤송이): 이름 + 막대. 나타나는 순간 이름이 크게 펼쳐졌다가 짧아진다.
    const mid = s.midboss && typeof s.midboss === 'object' ? s.midboss : null;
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
        midRow.querySelector('.boss-icon').innerHTML = value === 'queenSpider' ? uiQueenSvg() : icon('burr');
      });
      set('midFill', Math.round(Math.max(0, Math.min(1, mid.hp ?? 1)) * 400), (value, before) => {
        $('#midboss-fill').style.width = `${value / 4}%`;
        if (before !== undefined) uiRestart(midRow, 'hurt');
      });
      set('midPhase2', Boolean(mid.phase2), value => midRow.classList.toggle('rage', value));
    }
    set('bossOn', bossVisible || Boolean(mid), value => hud.classList.toggle('boss-on', value));

    // v0.19 물결 예고 띠(나방이 에워싼다!): 예고 동안 깜빡인다. 물결이 시작되면 물러나고 시작 안내는 코어 힌트가 맡는다.
    set('waveWarn', wave && wave.warning ? `${wave.index}:${wave.kind}` : '', value => {
      if (value) showAlert(uiEventAlert({ type: 'waveWarning', index: wave.index, kind: wave.kind }));
      else if (alertKey.startsWith('wave:')) hideWave();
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

    set('hint', `${speaker}|${s.hintTone || ''}|${hintText}`, () => {
      const hint = $('#hint');
      hint.hidden = !hintText;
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
    if (alert.text) run.hintQuiet.set(alert.text, performance.now() + UI_HINT_QUIET_MS);
    clearTimeout(waveTimer);
    alertKey = alert.key || '';
    waveEl.className = `wave-banner tone-${alert.tone || 'danger'}${alert.hold ? ' warn' : ' go'}`;
    // 그림: 얼굴(누리 등) · 이미 그린 그림(v0.21 봉인·무기, svg) · 아이콘 이름(glyph)
    const art = alert.face
      ? `<i class="wb-face" aria-hidden="true">${faceSvg(alert.face)}</i>`
      : `<i class="wb-icon" aria-hidden="true">${alert.svg || icon(alert.glyph || 'moth')}</i>`;
    waveEl.innerHTML = `${art}<span>${uiEsc(alert.text)}</span>`;
    waveEl.hidden = false;
    hud.classList.add('wave-on');
    hideNightCard();
    endBossName();
    uiRestart(waveEl, 'show');
    // 물결 예고는 HUD가 예고를 끝낼 때 닫는다(없으면 길게 두었다 닫는다)
    waveTimer = setTimeout(hideWave, alert.hold ? 6000 : alert.ms || UI_ALERT_MS);
  }

  function hideWave() {
    clearTimeout(waveTimer);
    alertKey = '';
    waveEl.hidden = true;
    waveEl.className = 'wave-banner';
    hud.classList.remove('wave-on');
  }

  // ── v0.21 막 전환 큰 글씨(actChange · banner.js): 화면 가운데 위쪽에 "2막" + "달밤"을 2초. 패널 없이 글자만(누르는 것을 막지 않는다) ──
  // 카드 창(막 선물 · 레벨업)이 떠 있나(닫히는 중이면 아니다)
  const uiCardsOpen = () => !cards.hidden && !cards.classList.contains('leaving');
  function showActBanner(event) {
    if (hud.hidden) return;
    const model = uiActBannerModel(event);
    // 카드 창이 떠 있으면 창이 닫힌 뒤로 미룬다(실제 판은 2막·3막 시작과 같은 순간 막 선물 창이 열린다: 가운데 큰 글씨가 카드 제목을 덮지 않게)
    if (uiCardsOpen()) {
      run.bannerAct = model.act;
      run.bannerLater = { act: model.act, at: performance.now() };
      return;
    }
    run.bannerLater = null;
    clearTimeout(actTimer);
    actBanner.innerHTML = `<i class="ab-line" aria-hidden="true"></i><b class="ab-big">${uiEsc(model.big)}</b>${model.sub ? `<span class="ab-sub">${uiEsc(model.sub)}</span>` : ''}<i class="ab-line" aria-hidden="true"></i>`;
    actBanner.className = `act-banner act-${model.act}`;
    actBanner.setAttribute('aria-label', model.label);
    actBanner.hidden = false;
    hud.classList.add('act-on'); // 큰 글씨가 떠 있는 2초 동안 숨 고르기 줄은 물러난다(겹침 방지)
    run.bannerAct = model.act;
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

  // 미뤄 둔 막 큰 글씨: 카드 창이 모두 닫히면 띄운다(창이 너무 오래 열려 있었으면, 15초 넘게 지났으면 건너뛴다)
  function flushActBanner() {
    const later = run.bannerLater;
    if (!later || hud.hidden || uiCardsOpen()) return;
    run.bannerLater = null;
    if (performance.now() - later.at <= 15000) showActBanner({ act: later.act });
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
  function showNightCard(night, name) {
    const card = $('#night-card');
    if (!name) return;
    card.innerHTML = `<i class="nc-line" aria-hidden="true"></i><span class="nc-icon" aria-hidden="true">${icon(UI_NIGHT_ICON[night] || 'tree')}</span><span class="nc-name">${uiEsc(name)}</span><i class="nc-line" aria-hidden="true"></i>`;
    card.className = `night-card night-${night}`;
    card.hidden = false;
    uiRestart(card, 'show');
    clearTimeout(nightTimer);
    nightTimer = setTimeout(hideNightCard, UI_NIGHT_CARD_MS);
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
    const model = uiBannerModel(event);
    // 눈부신 귀환은 금빛 창이 두 번 열린다(창 제목에 1/2, 2/2).
    run.goldChain = model.gold ? { total: model.tier === 'dazzling' ? 2 : 1, shown: 0 } : run.goldChain;
    const sep = '<i class="bb-sep" aria-hidden="true">·</i>';
    const part = item => `<span class="bb-${item.cls}">${uiEsc(item.text)}</span>`;
    const subline = model.sub.length ? `<span class="bb-sub">${model.sub.map(part).join(sep)}</span>` : '';
    // 글꼴에 ♥가 없어 회복은 하트 아이콘, 등대 회복은 등대 아이콘을 앞에 붙인다
    const tagIcon = { heal: 'heart', repair: 'tower' };
    const tags = model.tags.map(item => `<span class="bb-tag ${item.cls}">${tagIcon[item.cls] ? `<i class="bb-ic" aria-hidden="true">${icon(tagIcon[item.cls])}</i>` : ''}${uiEsc(item.text)}</span>`).join('');
    const star = '<i class="bb-star" aria-hidden="true"></i>';
    banner.className = `bank-banner ${model.gold ? `gold ${model.tier}` : `tier-${model.size}`}${model.tier === 'quiet' ? ' idle' : ''}${event.record ? ' record' : ''}`;
    // 눈부신 귀환: 명판 둘레에 별이 번갈아 터진다(금빛과 한눈에 구분).
    const sparks = model.tier === 'dazzling' ? [1, 2, 3, 4].map(n => `<i class="bb-spark s${n}" aria-hidden="true"></i>`).join('') : '';
    banner.innerHTML = `<p class="bb-line">${model.gold ? star : ''}${model.main.map(part).join(sep)}${model.gold ? star : ''}</p>${subline || tags ? `<p class="bb-tags">${subline}${tags}</p>` : ''}${sparks}`;
    banner.hidden = false;
    run.goldBannerUntil = model.gold ? performance.now() + model.duration : 0;
    fitBanner(banner);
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
      run.bannerLater = { act: run.bannerAct || 1, at: performance.now() };
      hideActBanner();
    }
    const token = cardToken;
    if (opts && Number.isFinite(opts.rerolls)) run.rerolls = opts.rerolls;
    const gold = offer.some(card => card.gold);
    const gift = offer.find(card => uiCatOf(card) === 'gift');
    // 무기 카드의 "진화 준비!"는 짝 장비를 이미 가졌는지로 정한다(마지막 HUD 값)
    const ctx = { gear: new Set((lastHud && lastHud.items && Array.isArray(lastHud.items.gear) ? lastHud.items.gear : []).filter(g => g && g.level > 0).map(g => g.id)) };
    let head;
    // v0.21 막 선물(D5): actGift 사건 뒤 처음 열린 창(또는 코어가 창에 표시를 달아 줄 때)
    const actGift = !gold && Boolean(run.actGift || opts.actGift || offer.some(card => card && card.actGift));
    const giftAct = actGift ? (Number.isFinite(opts.actGift) ? opts.actGift : run.actGift === true ? run.breathAct : run.actGift || run.breathAct) : 0;
    if (actGift) run.actGift = false;
    if (gold) {
      const chain = run.goldChain;
      let order = '';
      let subline = '금빛 귀환 보상';
      if (chain && chain.shown < chain.total) {
        chain.shown += 1;
        if (chain.total > 1) {
          order = `<span class="gt-order">${chain.shown}/${chain.total}</span>`;
          subline = chain.shown === 1 ? '눈부신 귀환! 두 번 골라' : '하나 더 골라';
        }
      }
      head = `<p class="cards-title gold-title"><span class="gt-text"><i class="gt-star" aria-hidden="true"></i>금빛 등불${order}<i class="gt-star" aria-hidden="true"></i></span><span class="cards-sub gold-sub">${subline}</span></p>`;
    } else if (actGift) {
      head = uiActGiftHead(giftAct);
    } else {
      run.offers += 1;
      head = `<p class="cards-title">${gift ? '선물이 왔어!' : '레벨 업!'}</p>`;
    }
    // 첫 판의 첫 카드에서만: 레벨 칩(빛 막대)과 카드의 관계를 한 줄로 알려 준다.
    const teach = !gold && !actGift && run.firstNight && run.offers === 1;
    if (teach) uiRestart($('#lh-chip'), 'teach');
    cards.className = `cards${teach ? ' teach' : ''}${gold ? ' gold' : ''}${actGift ? ' act-gift' : ''}`;
    cards.setAttribute('role', 'group');
    cards.setAttribute('aria-label', gold ? '금빛 등불 고르기' : actGift ? uiFill(GROWTH_COPY.actBreak.giftAria, { act: uiGiftActName(giftAct) }) : '등불 카드 고르기');
    const reroll = gold ? '' : `<button class="reroll-btn" id="reroll-btn" type="button" hidden><i aria-hidden="true">${icon('reroll')}</i>다시 뽑기<b class="rr-n" aria-hidden="true">0</b></button>`;
    cards.innerHTML = `<div class="cards-head">${head}${reroll}</div>
      ${teach ? `<p class="cards-sub teach-sub"><span class="cs-tower" aria-hidden="true">${icon('mote')}</span>빛이 차면 하나씩 골라</p>` : ''}
      <div class="card-list count-${offer.length}">${offer.map((card, i) => uiCardMarkup(card, i, ctx)).join('')}</div>`;
    updateReroll();
    cards.hidden = false;
    uiRestart(cards, 'show');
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

  function hideCards() {
    cardToken += 1;
    clearTimeout(cardsLeaveTimer);
    clearTimeout(rerollTimer);
    // v0.21 막 선물을 고른 뒤 누리 한마디 · 미뤄 둔 막 큰 글씨(이어서 다른 카드 창이 열리면 그 창이 닫힌 뒤로 미룬다)
    if (run.nuriPending) setTimeout(sayBreathNuri, 380);
    if (run.bannerLater) setTimeout(flushActBanner, 380);
    if (!cards.hidden && cards.classList.contains('chosen') && !uiReducedMotion()) {
      cards.classList.add('leaving');
      cardsLeaveTimer = setTimeout(() => {
        cards.hidden = true;
        cards.innerHTML = '';
        cards.className = 'cards';
      }, 220);
      return;
    }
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
    chest.innerHTML = uiChestMarkup(data);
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
        sub.textContent = evo ? '진화!' : '';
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
    intro.className = id === 'weaver' ? 'exp-intro exp-weaver exp-thread' : `exp-intro exp-${id}`; // 다올은 빛실 그림(움직임)을 같이 쓴다
    intro.innerHTML = markup;
    intro.hidden = false;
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

  // 출발 단추 공통: 처음 하는 캐릭터(data-intro)면 설명 카드를 거치고, 아니면 바로 출발한다. started()가 참이면 아무것도 하지 않는다.
  function startFrom(button, started, start) {
    if (started()) return;
    const { night, path, experiment, difficulty } = button.dataset;
    const go = () => {
      if (started()) return;
      start();
      // v0.20 깊은 밤은 4번째 인자로(보통 밤은 예전처럼 세 인자)
      handlers.onStart(night, path, experiment || undefined, ...(difficulty ? [{ difficulty }] : []));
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
      if (event.code !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      closeCodex(origin);
    };
    addEventListener('keydown', codexKey, true);
    uiFocus(codex.querySelector('#codex-close'));
  }

  const openCodex = (profile, origin) => openPanel({ kind: 'codex', title: '도감', glyph: 'book', body: uiCodexView(profile), origin });
  const openAchieve = (profile, origin) => openPanel({ kind: 'achv', title: '도전 과제', glyph: 'trophy', body: uiAchieveView(profile), origin });
  // 캐릭터 정보: 무기 다섯(v0.21 봉인 · 전설 포함)과 진화. 다올·도담은 움직이는 설명 카드로 이어진다(설명 카드의 "출동"은 그 캐릭터로 출발)
  function openCharSheet(charId, origin, onIntro) {
    const char = uiCharById(charId);
    openPanel({ kind: `info:${char.id}`, title: `${char.name} 정보`, glyph: 'info', body: uiCharSheet(char, lastProfile), origin });
    const more = codex.querySelector('#info-intro');
    if (more && onIntro) more.addEventListener('click', () => {
      closeCodex();
      onIntro();
    });
  }

  // ── 소리 설정 스위치 ──
  function switchesBlock(settings) {
    return `<div class="switches">
      ${[['music', '음악'], ['sfx', '효과음'], ['shake', '화면 흔들림'], ['vibrate', '진동']].map(([key, label]) => `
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
    // 너울은 나루가 열렸거나 만난 뒤에만 마을 얼굴 줄에 선다(첫 실행 화면은 그대로 4명).
    const people = profile.met?.neoul ? UI_VILLAGE_ORDER : UI_VILLAGE_ORDER.filter(id => id !== 'neoul');
    const met = people.filter(id => profile.met?.[id]);
    const lit = profile.windows ?? windowsLit(profile.totalRescued);
    const soundOn = Boolean(profile.settings.music || profile.settings.sfx);
    const latest = [...people].reverse().find(id => profile.met?.[id]) || 'bori';
    const firstNight = !profile.runs;
    const houses = Array.from({ length: 4 }, (_, h) => `<span class="house">${Array.from({ length: 4 }, (_, w) => `<i class="${h * 4 + w < lit ? 'lit' : ''}"></i>`).join('')}</span>`).join('');
    // 첫 판은 언제나 피오의 튜토리얼 밤이다: 출동 단추 하나.
    if (!titleChar) titleChar = uiLastChar(profile);
    lastProfile = profile;
    // v0.20(M2) 고른 밤이 잠겼거나 깊은 밤이 아직이면 되돌린다. v0.21: 2탄은 보류("준비 중"), 깊은 밤은 마을 망루가 열린 뒤에만
    const towerOpen = uiVillageView(profile).buildings.tower;
    if (!uiStageOpen(profile, titleNight)) titleNight = 'orchard';
    for (const night of Object.keys(titleDeep)) if (!isDeepUnlocked(profile, night) || !towerOpen) titleDeep[night] = false;
    const giftOf = char => (char in titleGift ? titleGift[char] : uiGiftPick(profile, char));
    const startOpts = () => ({
      night: titleNight,
      deep: Boolean(titleDeep[titleNight]),
      gift: giftOf(titleChar),
      // 2탄이나 깊은 밤을 고를 수 있으면 출발 단추에 무엇으로 나가는지 작게 적는다
      showStage: uiStageOpen(profile, 'ferry') || (towerOpen && isDeepUnlocked(profile, 'orchard')),
    });
    // v0.21 "마을" 단추(첫 판 뒤): 가진 재화와, 새로 할 수 있는 게 있으면 금빛 점
    let canBuy = 0;
    try { canBuy = affordableCount(profile); } catch { canBuy = 0; }
    const shards = uiVillageView(profile).shards;
    const villageRow = firstNight ? '' : `<button class="title-village${canBuy ? ' has-buy' : ''}" id="title-village" type="button" aria-label="${uiEsc(canBuy ? uiFill(GROWTH_COPY.village.buttonAria, { n: canBuy }) : GROWTH_COPY.village.button)}">
          <i class="tv-icon" aria-hidden="true">${uiIconOr('building-village', 'house')}</i>
          <span class="tv-name" aria-hidden="true">${uiEsc(GROWTH_COPY.village.button)}</span>
          <span class="tv-shards" aria-hidden="true"><i>${uiShardIcon()}</i><b>${shards}</b></span>
          ${canBuy ? '<i class="vb-dot" aria-hidden="true"></i>' : ''}
          <i class="cr-chev" aria-hidden="true"></i>
        </button>`;
    const start = firstNight
      ? `<div class="start-block"><button class="primary start-button" id="start-btn" type="button" data-night="orchard" data-path="title">출동</button></div>
         <p class="first-tip"><b>화면을 끌어서</b> 피오를 움직여 봐.</p>`
      : `<section class="char-pick" id="char-pick" aria-labelledby="char-title">
          <h2 class="char-head" id="char-title">캐릭터<small>오늘은 누가 나갈까?</small></h2>
          <div class="char-tiles" id="char-tiles">${uiCharTiles(profile, titleChar)}</div>
          <div class="char-start" id="char-start">${uiStartBlock(profile, titleChar, startOpts())}</div>
        </section>
        ${uiStageTiles(profile, { night: titleNight, deep: titleDeep, towerOpen })}
        <div class="title-links" id="title-links">${uiCodexRow(profile)}${uiAchieveBtn(profile)}</div>`;
    closeIntro();
    closeCodex();
    closeVillage();
    screen.className = 'screen';
    screen.innerHTML = `<section class="title-screen${firstNight ? ' first' : ' returning has-char'}" aria-labelledby="title-logo">
      <button class="icon-button sound-btn" id="sound-btn" type="button" aria-pressed="${soundOn}" aria-label="소리">${icon(soundOn ? 'soundOn' : 'soundOff')}</button>
      <header class="title-top">
        <p class="eyebrow">AFTERLIGHT CARAVAN</p>
        <h1 class="logo" id="title-logo">새벽빛 구조대</h1>
        <p class="promise">주민을 줄줄이 이끌고 등대로!<br>맡기는 순간, 밤이 한꺼번에 터진다.</p>
      </header>
      <div class="title-bottom">
        <section class="village" aria-label="등대 마을">
          <div class="village-people">
            ${people.map(id => {
              const known = Boolean(profile.met?.[id]);
              return `<button class="villager${known ? ' met' : ''}${id === latest ? ' on' : ''}" type="button" data-villager="${id}" aria-pressed="${id === latest}" aria-label="${known ? NAMED_NAMES[id] : '아직 못 만난 주민'}">${faceSvg(id, known)}</button>`;
            }).join('')}
          </div>
          <p class="village-say" id="village-say" aria-live="polite"></p>
          <div class="village-lights" aria-label="창문 불빛 ${lit}/16">
            <span class="houses" aria-hidden="true">${houses}</span>
            <span class="lights-label">창문 <b>${lit}</b>/16 · 만난 주민 <b>${met.length}</b>/${people.length}</span>
          </div>
          ${villageRow}
        </section>
        ${start}
      </div>
    </section>`;

    const say = $('#village-say');
    const speak = id => {
      const known = Boolean(profile.met?.[id]);
      say.className = `village-say${known ? '' : ' unknown'}`;
      say.innerHTML = known ? `<b>${NAMED_NAMES[id]}</b>${UI_REMARKS[id][0]}` : UI_REMARKS[id][1];
      screen.querySelectorAll('[data-villager]').forEach(button => {
        const on = button.dataset.villager === id;
        button.classList.toggle('on', on);
        button.setAttribute('aria-pressed', String(on));
      });
    };
    speak(latest);
    screen.querySelectorAll('[data-villager]').forEach(button => button.addEventListener('click', () => speak(button.dataset.villager)));
    let started = false;
    const bindStart = () => {
      const button = $('#start-btn');
      if (button) button.addEventListener('click', () => startFrom(button, () => started, () => { started = true; }));
      // 캐릭터 정보(i): 무기 넷과 진화. 다올·도담은 시트에서 움직이는 설명 카드로(설명 카드의 "출동"은 고른 밤·깊은 밤 그대로)
      const info = $('#char-info');
      if (info) info.addEventListener('click', () => {
        if (started) return;
        const exp = uiCharById(titleChar).exp;
        openCharSheet(titleChar, info, exp ? () => openIntro(exp, () => {
          if (started) return;
          started = true;
          const deep = Boolean(titleDeep[titleNight]);
          handlers.onStart(titleNight, 'title', exp, ...(deep ? [{ difficulty: 'deep' }] : []));
        }, info) : null);
      });
      // 시작 선물: 누르면 고르기만(main이 저장), 고른 칸이 이름을 펼친다
      screen.querySelectorAll('#gift-row [data-gift]').forEach(chip => chip.addEventListener('click', () => {
        const id = chip.dataset.gift || null;
        titleGift[titleChar] = id;
        handlers.onStartGift?.(titleChar, id);
        renderStart();
        showToast(uiGiftLine(id, titleChar));
        uiFocus($(`#gift-row [data-gift="${id || ''}"]`));
      }));
    };
    const renderStart = () => {
      $('#char-start').innerHTML = uiStartBlock(profile, titleChar, startOpts());
      bindStart();
    };
    // 스테이지 칸: 열린 밤을 누르면 고른다. 달 단추는 그 밤의 깊은 밤을 켜고 끈다(그 밤도 함께 고른다)
    const bindStages = () => {
      screen.querySelectorAll('#stage-row [data-stage]').forEach(tile => tile.addEventListener('click', () => {
        titleNight = tile.dataset.stage;
        renderStages(`#stage-${titleNight}`);
      }));
      screen.querySelectorAll('#stage-row [data-deep]').forEach(pill => pill.addEventListener('click', () => {
        const night = pill.dataset.deep;
        titleDeep[night] = !titleDeep[night];
        titleNight = night;
        renderStages(`#deep-${night}`);
        showToast(titleDeep[night] ? '깊은 밤: 적이 세지고 구조 목표가 높아져' : '보통 밤');
      }));
    };
    const renderStages = focus => {
      const row = $('#stage-row');
      if (!row) return;
      row.outerHTML = uiStageTiles(profile, { night: titleNight, deep: titleDeep, towerOpen });
      bindStages();
      renderStart();
      if (focus) uiFocus($(focus));
    };
    bindStart();
    bindStages();
    const achvBtn = $('#achv-btn');
    if (achvBtn) achvBtn.addEventListener('click', () => openAchieve(profile, achvBtn));
    // v0.21 마을 단추: 마을 화면을 연다(사고 푸는 것은 마을 안에서)
    const villageBtn = $('#title-village');
    if (villageBtn) villageBtn.addEventListener('click', () => { if (!started) openVillage(profile); });
    // 캐릭터 칸: 누르면 고르기만 한다(출발은 아래 단추). 고른 캐릭터의 한 줄과 출발 단추가 바뀐다.
    screen.querySelectorAll('.char-tile').forEach(tile => tile.addEventListener('click', () => {
      titleChar = tile.dataset.char;
      screen.querySelectorAll('.char-tile').forEach(other => {
        const on = other === tile;
        other.classList.toggle('on', on);
        other.setAttribute('aria-pressed', String(on));
      });
      renderStart();
    }));
    const codexBtn = $('#codex-btn');
    if (codexBtn) codexBtn.addEventListener('click', () => openCodex(profile, codexBtn));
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
  // 사기·풀기는 main.js(handlers.onTrain · onUnseal)가 새 프로필을 만들고 저장한다. 장면 바뀜은 handlers.onVillage(true|false)로 알린다 ──
  function closeVillage() {
    if (!village) return;
    village.destroy();
    village = null;
  }

  function openVillage(profile) {
    if (!profile) return;
    closeIntro();
    closeCodex();
    closeVillage();
    lastProfile = profile;
    screen.className = 'screen village-on';
    village = uiVillageMount(screen, profile, {
      tab: villageMemo.tab,
      group: villageMemo.group,
      char: villageMemo.char || titleChar || 'pio',
      onTrain: id => (handlers.onTrain ? handlers.onTrain(id) : null),
      onUnseal: (char, id) => (handlers.onUnseal ? handlers.onUnseal(char, id) : null),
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
      // 망루의 깊은 밤 = 시작 화면 1탄 칸의 달 단추와 같은 값(망루를 나가면 출발 단추에 "깊은 밤"이 붙는다)
      deep: {
        get: () => Boolean(titleDeep.orchard),
        set: on => {
          titleDeep.orchard = Boolean(on);
          titleNight = 'orchard';
        },
      },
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
    screen.innerHTML = `<section class="sheet pause-sheet" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <header class="ps-head${achv ? ' tabs-3' : ''}">
        <h2 id="pause-title">잠깐 멈춤</h2>
        <div class="ps-tabs" role="tablist" aria-label="멈춤 화면">
          <button class="ps-tab" id="tab-bag" type="button" role="tab" aria-selected="${tab === 'bag'}" aria-controls="pane-bag"><i aria-hidden="true">${icon('bag')}</i>가방</button>
          ${achv ? `<button class="ps-tab" id="tab-achv" type="button" role="tab" aria-selected="false" aria-controls="pane-achv"><i aria-hidden="true">${icon('trophy')}</i>도전</button>` : ''}
          <button class="ps-tab" id="tab-set" type="button" role="tab" aria-selected="${tab === 'set'}" aria-controls="pane-set"><i aria-hidden="true">${icon('soundOn')}</i>설정</button>
        </div>
      </header>
      <div class="ps-pane bag-pane" id="pane-bag" role="tabpanel" aria-labelledby="tab-bag" tabindex="0"${tab === 'bag' ? '' : ' hidden'}>${uiBagView(lastHud, { found: run.sealFound })}</div>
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
    uiFocus($('#resume-btn'));
  }

  // ── 결과: 어떻게 끝났나 → 새로 발견 → 이번 판 가방 → 무기별 처치 → 상자·등롱 → 캐릭터 단추(주 단추) → 도감 → 마을로 + 질문.
  // 질문과 기록 복사는 오너 테스트의 유일한 사람 증거라 지우지 않고, 탭하면 펼쳐지는 한 줄로 접는다(펼치면 스크롤).
  function showResult(summary, lines, answers, village, result) {
    if (result && result.profile) lastProfile = result.profile;
    clearTimeout(achvCueTimer);
    closeIntro();
    closeCodex();
    closeVillage();
    hideChest();
    screen.className = 'screen dim result-dim';
    screen.innerHTML = uiResultMarkup({ summary, answers, village, result, lines });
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
        totalEl.textContent = `+${Math.round(target * t)}`;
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
    const surveySet = UI_SURVEY;
    const total = surveySet.length;
    const survey = $('#survey');
    const scroller = $('#result-scroll');
    const toggle = $('#survey-toggle');
    const refreshCount = () => {
      const n = uiSurveyAnswered(answers, surveySet);
      $('#survey-count').textContent = `${n}/${total}`;
      survey.classList.toggle('done', n === total);
      $('#survey-label').innerHTML = uiSurveyLabel(n, total);
      $('#survey-thanks').hidden = n < total;
    };
    refreshCount();
    const markScroll = () => scroller.classList.toggle('scrolls', scroller.scrollHeight > scroller.clientHeight + 1);
    markScroll();
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      $('#survey-body').hidden = !open;
      survey.classList.toggle('open', open);
      markScroll();
      // 펼친 질문이 보이도록 결과 안에서만 스크롤한다(scrollIntoView는 바깥 .app까지 밀 수 있다).
      if (open) {
        const delta = toggle.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 8;
        scroller.scrollTop += delta;
      }
    });
    // 예/아니오는 true/false로 저장한다.
    screen.querySelectorAll('.question').forEach(row => row.querySelectorAll('[data-answer]').forEach(button => button.addEventListener('click', () => {
      row.querySelectorAll('[data-answer]').forEach(other => other.setAttribute('aria-pressed', String(other === button)));
      const raw = button.dataset.answer;
      const value = row.dataset.kind === 'yn' ? raw === 'yes' : raw;
      answers[row.dataset.q] = value;
      handlers.onAnswer(row.dataset.q, value);
      refreshCount();
    })));
    // 캐릭터 단추: 탭 한 번에 1탄으로 출발(확인창 없음). 결과가 뜬 직후의 헛탭(쓰러지며 화면을 누르던 손가락)으로
    // 출발하지 않도록 0.6초 뒤에 켠다(켜지기 전에는 눌리지 않는다). 처음 하는 캐릭터면 설명 카드를 먼저 연다.
    const goButtons = [...screen.querySelectorAll('.result-screen [data-night][data-path]')];
    let started = false;
    goButtons.forEach(button => button.addEventListener('click', () => {
      if (!button.classList.contains('armed')) return;
      startFrom(button, () => started, () => { started = true; });
    }));
    clearTimeout(armTimer);
    armTimer = setTimeout(() => goButtons.forEach(button => button.classList.add('armed')), uiReducedMotion() ? 250 : UI_ARM_MS);
    // v0.21 마을로: 판을 정리하고(main의 시작 화면) 바로 마을 화면을 연다. 새로 할 수 있는 게 있으면 단추가 금빛 점으로 빛난다
    $('#village-btn').addEventListener('click', () => {
      handlers.onQuit();
      openVillage(lastProfile);
    });
    $('#copy-btn').addEventListener('click', () => {
      const text = handlers.getLog();
      const done = () => showToast('기록 복사 완료');
      const fallback = () => {
        const area = $('#copy-text');
        area.hidden = false;
        area.value = text;
        area.focus();
        area.select();
        let copied = false;
        try { copied = document.execCommand('copy'); } catch { copied = false; }
        showToast(copied ? '기록 복사 완료' : '길게 눌러 복사');
      };
      try {
        if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, fallback);
        else fallback();
      } catch {
        fallback();
      }
    });
    uiFocus($('#result-title'));
  }

  function clearScreen() {
    closeIntro();
    closeCodex();
    closeVillage();
    screen.className = 'screen';
    screen.innerHTML = '';
  }

  function showToast(text) {
    toast.textContent = text;
    toast.hidden = false;
    uiRestart(toast, 'pop');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 1800);
  }

  return {
    showHud(show) {
      hud.hidden = !show;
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
      bagStrip.innerHTML = '';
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
      run.bannerLater = null;
      run.nuriPending = false;
      run.hintQuiet = new Map();
      if (show) {
        for (const key of Object.keys(last)) delete last[key];
        run.offers = 0;
        run.goldChain = null;
        run.followAt = -1e9;
        run.follow = 0;
        run.nightDue = 0;
        run.bossNameDue = 0;
        run.rerolls = null;
        run.sealFound = new Set();
      }
    },
    // v0.21 이 판 캐릭터의 찾은 봉인 무기(growth.metaFor(...).found). showHud(true) 뒤에 부른다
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
      if (event.type === 'actChange') {
        showActBanner(event);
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
        if (actBanner.hidden || run.bannerAct !== run.breathAct) showActBanner({ act: run.breathAct });
        setTimeout(sayBreathNuri, UI_ACT_BANNER_MS + 300);
        return;
      }
      if (event.type === 'actGift') {
        markActGift(Number(event.act) || 0);
        return;
      }
      showAlert(uiEventAlert(event, { char: run.char }));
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
    showVillage: openVillage,
    villageOpen: () => (village ? village.tab() : null),
    // 설명 카드가 열려 있으면 그 실험 id(테스트·화면 검토용), 아니면 null.
    introOpen: () => (intro.hidden ? null : (intro.className.match(/exp-(weaver|builder|thread|graze)/) || [])[1] || null), // 다올은 exp-thread도 달고 있어 weaver를 먼저 본다
    codexOpen: () => !codex.hidden && panelKind === 'codex',
    // v0.20 열린 판: 'codex' | 'achv' | 'info:<캐릭터>' | null
    panelOpen: () => (codex.hidden ? null : panelKind),
  };
}
