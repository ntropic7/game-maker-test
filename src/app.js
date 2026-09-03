import {
  createProfile, loadProfile, saveProfile, createGame, startRun, setMove, stopMove,
  activateDash, stepGame, chooseRoute, chooseTactic, chooseUpgrade, chooseGear, getSnapshot,
  STAGE1_ACTS, ROUTES, UPGRADES, GEARS, STORY, RUN_CONDITIONS, CONVOY_TACTICS, THREAT_PATTERNS
} from './game.js';
import { createAudioManager } from './audio.js';

const SAVE_KEY = 'afterlight-caravan-v2';
const app = document.querySelector('#app');
const audio = createAudioManager();
const storage = {
  get() { try { return localStorage.getItem(SAVE_KEY); } catch { return null; } },
  set(value) { try { localStorage.setItem(SAVE_KEY, value); return true; } catch { return false; } },
  remove() { try { localStorage.removeItem(SAVE_KEY); return true; } catch { return false; } }
};

let state = createGame(loadProfile(storage.get(), Date.now()), Date.now());
let last = performance.now();
let frame = 0;
let autoLoop = true;
let eventCursor = state.events.length;
let pointer = null;
let pointerMoved = false;
let moveTarget = null;
let guideOpen = false;
let overlaySignature = '';
const persist = () => storage.set(saveProfile(state, Date.now()));
const icon = name => `<span class="game-icon icon-${name}" aria-hidden="true"><i></i></span>`;
const upgradeIcon = id => ({
  twin: 'double-shot', pierce: 'pierce', orbit: 'guard-light', haste: 'boots',
  magnet: 'rescue-range', vital: 'heart', bankshot: 'return-wave',
  trailguard: 'tail-shield', pike: 'lantern-spear', ward: 'moss-shield'
})[id] || id;

app.innerHTML = `
  <section class="game-shell">
    <header class="hud game-hud">
      <div class="stage-id"><small>STAGE</small><strong id="chapter-name">1-1</strong></div>
      <div class="health"><span>HP</span><i><b id="hp-bar"></b></i><strong id="hp">12/12</strong></div>
      <div class="rescue-count"><span>♟</span><strong id="banked">0</strong><small>/12</small></div>
      <time id="timer">6:00</time>
    </header>
    <nav class="act-track" aria-label="스테이지 진행">
      ${STAGE1_ACTS.map(act => `<span data-act="${act.id}"><i></i><b>${act.short}</b></span>`).join('')}
    </nav>
    <section class="stage-wrap">
      <canvas id="game-canvas" aria-label="구조 전투 지역"></canvas>
      <div class="condition-chip" id="condition-chip"></div>
      <div class="objective" id="objective"></div>
      <div class="coach" id="coach"><img src="assets/art/afterlight/pio-rescuer-portrait.png" alt=""><small id="coach-line"></small></div>
      <div class="combat-hud"><span>구조 <b id="carried">0</b></span><span>LV.<b id="level">1</b></span><span>점수 <b id="score">0</b></span><strong id="combo"></strong><i id="materials" hidden>0</i><i id="formation" hidden>0</i></div>
      <button class="dash-button" id="dash-button" aria-label="이동 방향으로 대시">${icon('dash')}<b id="dash-label">대시</b><span id="dash-cooldown">READY</span></button>
      <div class="toast" id="toast"></div><aside class="field-guide" id="field-guide" aria-label="게임 방법"></aside>
      <div class="overlay" id="overlay"></div><div class="joystick" id="joystick"><i></i></div>
    </section>
    <footer><div class="xp" aria-label="성장 게이지"><b id="xp-bar"></b></div><div class="legend">
      <span><i class="person-mark"></i> 주민</span><span><i class="safe-mark"></i> 안전지대</span>
      <button id="guide" class="text-control" aria-label="도움말 열기" aria-pressed="false">?</button>
      <button id="music" aria-label="배경음악 켜기 또는 끄기" aria-pressed="true">♫</button>
      <button id="sfx" aria-label="효과음 켜기 또는 끄기" aria-pressed="true">SFX</button>
    </div></footer>
  </section>`;

const canvas = document.querySelector('#game-canvas');
const ctx = canvas.getContext('2d');
const overlay = document.querySelector('#overlay');
const toast = document.querySelector('#toast');
const joystick = document.querySelector('#joystick');
const fieldGuide = document.querySelector('#field-guide');
const stageArt = new Image();
stageArt.src = 'assets/art/afterlight/ember-orchard-stage-v2.png';
const characterAtlas = new Image();
const cleanAtlas = document.createElement('canvas');
let atlasReady = false;
characterAtlas.src = 'assets/art/afterlight/character-atlas-v1.png';
characterAtlas.addEventListener('load', () => {
  cleanAtlas.width = characterAtlas.naturalWidth;
  cleanAtlas.height = characterAtlas.naturalHeight;
  const atlasContext = cleanAtlas.getContext('2d', { willReadFrequently: true });
  atlasContext.drawImage(characterAtlas, 0, 0);
  const pixels = atlasContext.getImageData(0, 0, cleanAtlas.width, cleanAtlas.height);
  // 생성 시 포함된 밝은 체크무늬만 투명하게 바꿔 게임 화면에 자연스럽게 합성한다.
  for (let index = 0; index < pixels.data.length; index += 4) {
    const red = pixels.data[index], green = pixels.data[index + 1], blue = pixels.data[index + 2];
    if (red > 214 && green > 214 && blue > 214 && Math.max(red, green, blue) - Math.min(red, green, blue) < 13) pixels.data[index + 3] = 0;
  }
  atlasContext.putImageData(pixels, 0, 0);
  atlasReady = true;
});

const spriteCells = {
  pio: [0, 55, 313, 565], medic: [313, 55, 313, 565], mechanic: [627, 55, 313, 565], scout: [940, 55, 314, 565],
  chaser: [0, 640, 313, 520], spitter: [313, 640, 313, 520], dasher: [627, 640, 313, 520], boss: [940, 640, 314, 520], cutter: [0, 640, 313, 520]
};

function drawSprite(name, x, y, height, flip = false) {
  if (!atlasReady || !spriteCells[name]) return false;
  const [sx, sy, sw, sh] = spriteCells[name];
  const width = height * sw / sh;
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(cleanAtlas, sx, sy, sw, sh, -width / 2, -height * 0.88, width, height);
  ctx.restore();
  return true;
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resize();
addEventListener('resize', resize);

function getOverlaySignature() {
  if (state.phase === 'playing') return 'playing';
  if (state.phase === 'tactic') return `tactic:${state.conditionId}:${state.banked}`;
  if (state.phase === 'route') return `route:${state.banked}:${state.player.hp}`;
  if (state.phase === 'upgrade') return `upgrade:${state.pendingChoices.join(',')}:${state.upgrades.join(',')}`;
  if (state.phase === 'gear') return `gear:${state.profile.materials}`;
  if (state.phase === 'gameover') return `gameover:${state.runMs}:${state.banked}`;
  if (state.phase === 'complete') return `complete:${state.banked}:${state.kills}:${state.profile.gear}`;
  return `title:${state.profile.tutorialComplete}:${state.profile.clearedZones.join(',')}`;
}

function renderOverlay() {
  const signature = getOverlaySignature();
  if (signature === overlaySignature) return;
  overlaySignature = signature;
  if (state.phase === 'playing') { overlay.innerHTML = ''; return; }
  if (state.phase === 'tactic') {
    const condition = RUN_CONDITIONS.find(item => item.id === state.conditionId);
    overlay.innerHTML = `<div class="panel tactic-panel"><em>${condition.name}</em><h2>강화 효과 선택</h2><div class="choices tactic-choices">
      ${CONVOY_TACTICS.map(item => `<button class="choice" data-tactic="${item.id}">${icon(item.icon)}<b>${item.name}</b><span>${item.detail}</span><small>${item.tradeoff}</small></button>`).join('')}</div></div>`;
    return;
  }
  if (state.phase === 'route') {
    overlay.innerHTML = `<div class="panel route-panel"><em>갈림길</em><h2>경로 선택</h2><div class="route-choices">
      ${ROUTES.map(route => `<button class="route-card ${route.id}" data-route="${route.id}">${icon(route.icon)}
        <span><small>${route.badge}</small><b>${route.name}</b><em>${route.detail}</em></span>
        <strong>${route.id === 'safe' ? 'HP +2' : '부품 +2 · 위험 증가'}</strong></button>`).join('')}</div></div>`;
    return;
  }
  if (state.phase === 'upgrade') {
    const cards = state.pendingChoices.map(id => UPGRADES.find(item => item.id === id)).map(item => `
      <button class="choice" data-upgrade="${item.id}">${icon(upgradeIcon(item.id))}<b>${item.name}</b>
      <span>${item.detail}</span><small>${item.counter} · ${item.result}</small></button>`).join('');
    overlay.innerHTML = `<div class="panel upgrade-panel"><em>LEVEL UP!</em><h2>능력 선택</h2><div class="choices">${cards}</div></div>`;
    return;
  }
  if (state.phase === 'gear') {
    overlay.innerHTML = `<div class="panel rescue-panel"><em>NEW GEAR</em>
      <div class="ending-scene"><div class="nuri-figure">누리</div><div class="lit-orchard">불이 켜진 과수원</div></div>
      <h2>누리 구출 완료!</h2><p>${STORY.emberClear.text}</p>
      <h3>장비 하나를 선택하세요</h3><div class="choices gear-choices">
      ${GEARS.map(item => `<button class="choice" data-gear="${item.id}">${icon(upgradeIcon(item.id))}<b>${item.name}</b><span>${item.detail}</span><small>${item.counter}</small></button>`).join('')}</div></div>`;
    return;
  }
  if (state.phase === 'gameover') {
    const failure = [...state.events].reverse().find(event => event.type === 'run_failed');
    const cause = failure?.source === 'timeout' ? '6분 안에 구조를 마치지 못했습니다.' :
      failure?.source === 'fire' ? '불길 안에 너무 오래 머물렀습니다.' : '피오가 쓰러져 구조가 중단됐습니다.';
    overlay.innerHTML = `<div class="panel danger-panel"><em>MISSION FAILED</em><h2>${cause}</h2>
      <div class="failure-help"><span><b>불길</b><small>주황 원 밖으로 이동</small></span><span><b>후방 기습</b><small>분홍 경고 뒤 대시</small></span><span><b>보스 공격</b><small>빨강은 회피 · 분홍은 반격</small></span></div>
      <button class="primary" data-action="retry">다시 도전</button><button class="primary secondary" data-action="title">로비</button></div>`;
    return;
  }
  if (state.phase === 'complete') {
    overlay.innerHTML = `<div class="panel clear-panel"><em>STAGE CLEAR</em><div class="clear-stars">★ ★ ★</div><h2>불씨 과수원</h2>
      <div class="clear-grid"><span><b>${state.score.toLocaleString()}</b><small>점수</small></span><span><b>${state.banked}</b><small>구조</small></span><span><b>${Math.ceil(state.runMs / 1000)}초</b><small>시간</small></span></div>
      <p>${STORY.ending.text}</p><button class="primary" data-action="replay">다시 도전</button><button class="primary secondary" data-action="title">로비</button></div>`;
    return;
  }
  const returning = state.profile.tutorialComplete;
  overlay.innerHTML = `<div class="panel title-panel"><div class="title-art"><img src="assets/art/afterlight/pio-rescuer-portrait.png" alt="피오"><span><em>AFTERLIGHT</em><h1>새벽빛<br>구조대</h1></span></div>
    <div class="mission-card"><span><small>STAGE 1-1</small><b>불씨 과수원</b><em>누리를 구출하세요</em></span><strong>최고 ${state.profile.bestBanked}/12</strong></div>
    <p class="dialogue">“${STORY.intro.text}”<small>주민과 연결된 빛줄기로 적을 쓸어내세요.</small></p>
    <button class="primary start-button" data-action="${returning ? 'start' : 'learn'}">출동</button>
    ${returning ? '<button class="guide-link" data-action="learn">훈련 다시 보기</button>' : ''}
    <button class="guide-link" data-action="guide">게임 방법</button></div>`;
}

overlay.addEventListener('click', event => {
  const target = event.target.closest('button');
  if (!target || target.disabled) return;
  audio.resume();
  if (target.dataset.upgrade) state = chooseUpgrade(state, target.dataset.upgrade);
  else if (target.dataset.tactic) state = chooseTactic(state, target.dataset.tactic);
  else if (target.dataset.route) state = chooseRoute(state, target.dataset.route);
  else if (target.dataset.gear) { state = chooseGear(state, target.dataset.gear); persist(); }
  else if (target.dataset.action === 'learn') state = startRun(state, 0, { guide: true });
  else if (target.dataset.action === 'start') state = startRun(state, 0, { guide: false });
  else if (target.dataset.action === 'retry') state = startRun(state, 0, { guide: true });
  else if (target.dataset.action === 'replay') state = startRun(state, 0, { guide: false });
  else if (target.dataset.action === 'title') state = { ...state, phase: 'title' };
  else if (target.dataset.action === 'guide') { guideOpen = true; renderGuide(); }
  eventCursor = state.events.length;
  if (state.phase === 'playing') audio.startMusic(state.zoneIndex);
  overlaySignature = '';
  renderOverlay();
  updateHud();
});

function renderGuide() {
  fieldGuide.classList.toggle('open', guideOpen);
  document.querySelector('#guide').setAttribute('aria-pressed', String(guideOpen));
  fieldGuide.innerHTML = guideOpen ? `<button class="guide-close" aria-label="도움말 닫기">×</button>
    <em>HOW TO PLAY</em><h2>주민을 구하고 함께 탈출하세요</h2>
    <div class="guide-flow"><span>${icon('rescue-person')}<b>주민 구조</b><small>가까이 가면 뒤따라옵니다.</small></span><i>→</i>
    <span>${icon('safe-zone')}<b>안전지대</b><small>중앙의 초록 원으로 데려오세요.</small></span><i>→</i>
    <span>${icon('boss')}<b>누리 구출</b><small>불꽃 기둥을 끄고 보스를 처치하세요.</small></span></div>
    <div class="plain-guide"><span><b>자동 공격</b><small>가장 가까운 적을 자동으로 공격합니다.</small></span>
    <span><b>빛줄기 대시</b><small>주민 사이의 빛줄기가 닿은 적을 모두 공격합니다.</small></span>
    <span><b>빛 조각</b><small>모으면 레벨이 오르고 새 능력을 고릅니다.</small></span>
    <span><b>붉은 경고</b><small>경고선이 보이면 옆으로 피하세요.</small></span></div>
    <button class="primary guide-close">확인</button>` : '';
}

document.querySelector('#guide').addEventListener('click', () => { guideOpen = !guideOpen; renderGuide(); });
fieldGuide.addEventListener('click', event => { if (event.target.closest('.guide-close')) { guideOpen = false; renderGuide(); } });
renderGuide();
document.querySelector('#music').addEventListener('click', event => {
  const on = audio.toggleMusic(); event.currentTarget.textContent = on ? '♫' : '×';
  event.currentTarget.setAttribute('aria-pressed', String(on)); if (on) audio.startMusic(state.zoneIndex);
});
document.querySelector('#sfx').addEventListener('click', event => {
  const on = audio.toggleSfx(); event.currentTarget.textContent = on ? 'SFX' : '×'; event.currentTarget.setAttribute('aria-pressed', String(on));
});
document.querySelector('#dash-button').addEventListener('click', () => { audio.resume(); state = activateDash(state); handleEvents(); updateHud(); });

const pointerPosition = event => {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top, nx: (event.clientX - rect.left) / rect.width, ny: (event.clientY - rect.top) / rect.height };
};
function pointerVector(event) {
  const position = pointerPosition(event);
  const dx = position.x - pointer.x, dy = position.y - pointer.y, length = Math.hypot(dx, dy), scale = Math.min(length, 58);
  if (length > 7) { pointerMoved = true; moveTarget = null; }
  joystick.style.left = `${pointer.x}px`; joystick.style.top = `${pointer.y}px`; joystick.classList.add('show');
  joystick.querySelector('i').style.transform = `translate(${length ? dx / length * scale : 0}px,${length ? dy / length * scale : 0}px)`;
  state = setMove(state, dx, dy);
}
canvas.addEventListener('pointerdown', event => {
  if (state.phase !== 'playing' || guideOpen) return;
  canvas.setPointerCapture(event.pointerId);
  const position = pointerPosition(event); pointer = { x: position.x, y: position.y }; pointerMoved = false;
  moveTarget = { x: position.nx, y: position.ny }; joystick.style.left = `${pointer.x}px`; joystick.style.top = `${pointer.y}px`; joystick.classList.add('show');
  state = setMove(state, moveTarget.x - state.player.x, moveTarget.y - state.player.y);
});
canvas.addEventListener('pointermove', event => { if (canvas.hasPointerCapture(event.pointerId)) pointerVector(event); });
const release = event => {
  if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  if (pointerMoved) { moveTarget = null; state = stopMove(state); }
  pointer = null; pointerMoved = false; joystick.classList.remove('show'); joystick.querySelector('i').style.transform = '';
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

const keys = new Set();
addEventListener('keydown', event => {
  if (event.code === 'Space' && state.phase === 'playing') { event.preventDefault(); state = activateDash(state); handleEvents(); updateHud(); return; }
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'].includes(event.key)) return;
  moveTarget = null; keys.add(event.key);
  const x = (keys.has('ArrowRight') || keys.has('d') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0);
  const y = (keys.has('ArrowDown') || keys.has('s') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('w') ? 1 : 0);
  state = setMove(state, x, y);
});
addEventListener('keyup', event => { keys.delete(event.key); if (!keys.size) state = stopMove(state); });

function showToast(text, type = '') {
  toast.textContent = text; toast.className = `toast show ${type}`; clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => { toast.className = 'toast'; }, 1300);
}
function handleEvents() {
  for (const event of state.events.slice(eventCursor)) {
    audio.play(event.type);
    if (event.type === 'run_started') showToast(`지역 효과: ${RUN_CONDITIONS.find(item => item.id === event.conditionId)?.name}`, 'power');
    if (event.type === 'signal_collected') showToast(`주민 ${event.count}명 합류!`, 'good');
    if (event.type === 'resident_role_triggered') showToast(`${event.role} 합류! ${event.effect === 'medic' ? 'HP +2' : event.effect === 'mechanic' ? '대시 충전' : '경고 시간 증가'}`, 'good');
    if (event.type === 'formation_reached') showToast(`구조대 강화! 공격력 증가`, 'power');
    if (event.type === 'tactic_chosen') showToast(`${CONVOY_TACTICS.find(item => item.id === event.id)?.name} 선택`, 'power');
    if (event.type === 'route_chosen') showToast(event.routeId === 'bold' ? '불길 지름길 · 주민 6명, 부품 +2' : '과수원길 · 체력 2 회복', 'power');
    if (event.type === 'family_act_started') showToast('대문 개방 · 고립된 가족 두 곳을 구조하세요', 'boss');
    if (event.type === 'family_joined') showToast(`주민 ${event.count}명 합류! 안전지대로 이동`, 'good');
    if (event.type === 'family_priority_chosen') showToast(event.choice === 'safety' ? '가족 먼저 · 체력 회복, 방패, 불길 제거' : '수리소 먼저 · 이동 강화, 부품 +2, 원거리 적 추가', event.choice === 'safety' ? 'good' : 'power');
    if (event.type === 'signals_banked') showToast(`${event.amount}명 구조 완료! 부품 +${event.materials}`, 'good');
    if (event.type === 'cutter_arrived') showToast('후방 기습! 뒤쪽을 지키세요', 'danger');
    if (event.type === 'trail_cut') showToast(`주민 ${event.lost}명 이탈!`, 'danger');
    if (event.type === 'pattern_warned') showToast(`${THREAT_PATTERNS.find(item => item.id === event.patternId)?.name} 예고 · ${THREAT_PATTERNS.find(item => item.id === event.patternId)?.counter}`, 'danger');
    if (event.type === 'pattern_released') showToast(`${THREAT_PATTERNS.find(item => item.id === event.patternId)?.name} 시작`, 'boss');
    if (event.type === 'rescue_dash') showToast('대시!', 'power');
    if (event.type === 'trail_strike_started') showToast(`빛줄기 대시 · 주민 ${event.carried}명`, 'power');
    if (event.type === 'trail_strike_hit') showToast(`빛줄기 ${event.total} HIT!`, 'power');
    if (event.type === 'trail_combo') showToast(`${event.count}마리 동시 공격!${event.healed ? ' HP +1' : ''}`, 'good');
    if (event.type === 'training_ambush_started') showToast('첫 습격! 주민을 데리고 대시하세요', 'danger');
    if (event.type === 'light_collected') showToast(`빛 조각 +${event.amount}`, 'power');
    if (event.type === 'boss_arrived') showToast('보스 등장! 잿불 장수풍뎅이', 'boss');
    if (event.type === 'boss_charge_warned') showToast('빨간 선 = 피하세요', 'boss');
    if (event.type === 'boss_rake_warned') showToast('분홍 경고! 대시로 반격', 'danger');
    if (event.type === 'boss_countered') showToast('반격 성공 · 보스 기절!', 'power');
    if (event.type === 'boss_enraged') showToast('보스 격노! 뒤쪽을 조심하세요', 'boss');
    if (event.type === 'boss_finale') showToast('보스 3단계 · 불길과 빠른 연속 공격', 'boss');
  }
  eventCursor = state.events.length;
}

function updateHud() {
  const snapshot = getSnapshot(state), objective = snapshot.objective, dash = document.querySelector('#dash-button');
  const boss = state.enemies.some(enemy => enemy.type === 'boss'), cutter = state.enemies.some(enemy => enemy.type === 'cutter');
  const condition = snapshot.condition || RUN_CONDITIONS[0];
  const pattern = state.activePattern && THREAT_PATTERNS.find(item => item.id === state.activePattern.id);
  const conditionChip = document.querySelector('#condition-chip');
  conditionChip.className = `condition-chip ${pattern ? 'warning' : ''}`;
  conditionChip.innerHTML = pattern ? `<b>⚠ ${pattern.short}</b>` : `<b>${condition.name}</b>`;
  document.querySelector('#chapter-name').textContent = snapshot.zone.chapter;
  document.querySelector('#materials').textContent = state.profile.materials;
  document.querySelector('#hp').textContent = `${Math.ceil(state.player.hp)}/${state.player.maxHp}`;
  document.querySelector('#hp-bar').style.width = `${Math.max(0, state.player.hp / state.player.maxHp * 100)}%`;
  document.querySelector('#banked').textContent = state.banked; document.querySelector('#carried').textContent = state.carried;
  document.querySelector('#formation').textContent = snapshot.formationTier; document.querySelector('#level').textContent = state.level;
  document.querySelector('#score').textContent = state.score.toLocaleString();
  document.querySelector('#combo').textContent = state.combo > 1 ? `${state.combo} COMBO!` : '';
  document.querySelector('#xp-bar').style.width = `${Math.min(100, state.xp / state.nextXp * 100)}%`;
  const seconds = Math.ceil(snapshot.timeRemainingMs / 1000);
  document.querySelector('#timer').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  document.querySelector('#objective').innerHTML = `<b>${objective.title}</b><span>${objective.detail}</span>`;
  const coach = document.querySelector('#coach'); coach.classList.toggle('show', Boolean(objective.tutorial) && state.phase === 'playing' && state.act < 4);
  document.querySelector('#coach-line').textContent = objective.tutorial?.line || '';
  document.querySelectorAll('.act-track span').forEach(item => {
    const act = Number(item.dataset.act); item.classList.toggle('active', act === state.act); item.classList.toggle('done', act < state.act);
  });
  dash.classList.toggle('visible', state.phase === 'playing'); dash.classList.toggle('ready', snapshot.dashReady); dash.classList.toggle('threat', cutter || state.bossEnraged);
  dash.disabled = !snapshot.dashReady || state.phase !== 'playing';
  document.querySelector('#dash-cooldown').textContent = snapshot.dashReady ? 'READY' : `${Math.ceil(state.dashCooldownMs / 1000)}초`;
  document.querySelector('#dash-label').textContent = state.carried ? '빛줄기 대시' : '대시';
  audio.setIntensity({ act: state.act, formationTier: snapshot.formationTier, boss, enraged: state.bossEnraged, cutter, conditionId: state.conditionId, tacticId: state.tacticId, pattern: Boolean(state.activePattern) });
  renderOverlay();
}

function circle(x, y, radius, fill, stroke = '', width = 2) {
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}
function drawPerson(x, y, scale, color, label = '', glow = false) {
  ctx.save(); ctx.translate(x, y); if (glow) { ctx.shadowBlur = 18; ctx.shadowColor = '#ffe28a'; }
  circle(0, -scale * 0.72, scale * 0.3, '#f6d6b7', '#fff2ca', 1);
  ctx.fillStyle = color; ctx.strokeStyle = '#e9f8ff'; ctx.lineWidth = Math.max(1, scale * 0.1);
  ctx.beginPath(); ctx.roundRect(-scale * 0.45, -scale * 0.42, scale * 0.9, scale * 1.05, scale * 0.24); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-scale * 0.25, scale * 0.58); ctx.lineTo(-scale * 0.38, scale * 1.02); ctx.moveTo(scale * 0.25, scale * 0.58); ctx.lineTo(scale * 0.38, scale * 1.02); ctx.stroke();
  if (label) { ctx.font = '800 9px Afterlight'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff9d0'; ctx.fillText(label, 0, -scale * 1.25); }
  ctx.restore();
}
function drawEnvironment(width, height, time) {
  if (stageArt.complete) ctx.drawImage(stageArt, 0, 0, width, height);
  else { const gradient = ctx.createLinearGradient(0, 0, 0, height); gradient.addColorStop(0, '#0b1b29'); gradient.addColorStop(1, '#183b3a'); ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height); }
  ctx.fillStyle = state.act >= 4 ? '#2b130f42' : '#03101c72'; ctx.fillRect(0, 0, width, height);
  for (const lane of [{ x: width * 0.24, lit: state.world.leftLit || state.act >= 3, color: '#8ff0d0' }, { x: width * 0.76, lit: state.world.rightLit || state.act >= 3, color: '#ffb56f' }]) {
    ctx.save(); ctx.globalAlpha = lane.lit ? 0.82 : 0.18; ctx.strokeStyle = lane.color; ctx.lineWidth = lane.lit ? 9 : 4; ctx.setLineDash(lane.lit ? [] : [8, 10]);
    ctx.beginPath(); ctx.moveTo(width * 0.5, height * 0.55); ctx.quadraticCurveTo(lane.x, height * 0.48, lane.x, height * 0.12); ctx.stroke();
    for (let index = 0; index < 4; index++) circle(lane.x + Math.sin(index) * 14, height * (0.24 + index * 0.13), lane.lit ? 5 : 3, lane.lit ? '#fff2a5' : '#5e5141');
    ctx.restore();
  }
  if (state.world.gateOpen) { ctx.fillStyle = '#79e8c933'; ctx.fillRect(width * 0.1, height * 0.08, width * 0.8, 8); ctx.fillStyle = '#d8fff1'; ctx.font = '800 10px Afterlight'; ctx.textAlign = 'center'; ctx.fillText('과수원 대문 개방 · 가족 구조 구역', width * 0.5, height * 0.105); }
  else if (state.act === 2) { ctx.fillStyle = '#ffcf7a'; ctx.font = '800 10px Afterlight'; ctx.textAlign = 'center'; ctx.fillText('주민을 구하면 위쪽 대문이 열립니다', width * 0.5, height * 0.105); }
  if (state.world.dawn > 0) { const dawn = ctx.createLinearGradient(0, 0, 0, height * 0.75); dawn.addColorStop(0, `rgba(255,191,105,${0.42 * state.world.dawn})`); dawn.addColorStop(1, 'rgba(255,191,105,0)'); ctx.fillStyle = dawn; ctx.fillRect(0, 0, width, height); }
  for (let index = 0; index < 12; index++) { const x = (index * 97 + time * 11) % width, y = (index * 61 + time * 4) % height; ctx.globalAlpha = 0.3 + (index % 3) * 0.15; circle(x, y, 1.5 + index % 2, index % 2 ? '#ffb45d' : '#e5fff4'); }
  ctx.globalAlpha = 1;
}

function drawPatternWarning(width, height) {
  if (!state.activePattern) return;
  const id = state.activePattern.id;
  const pulse = 0.18 + Math.sin(state.runMs * 0.018) * 0.07;
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.lineWidth = Math.max(20, width * 0.08);
  ctx.strokeStyle = id === 'rear-raid' ? '#ff5faf' : id === 'crossfire' ? '#c98cff' : '#ff674f';
  ctx.setLineDash([18, 12]);
  if (id === 'rear-raid') {
    ctx.strokeRect(8, height * 0.18, width - 16, height * 0.7);
  } else if (id === 'crossfire') {
    ctx.beginPath(); ctx.moveTo(0, height * 0.22); ctx.lineTo(width, height * 0.78); ctx.moveTo(width, height * 0.22); ctx.lineTo(0, height * 0.78); ctx.stroke();
  } else {
    for (const x of [width * 0.22, width * 0.78]) { ctx.beginPath(); ctx.moveTo(x, height * 0.12); ctx.lineTo(x, height * 0.92); ctx.stroke(); }
  }
  ctx.restore();
}

function draw() {
  const rect = canvas.getBoundingClientRect(), width = rect.width, height = rect.height, time = state.runMs / 1000, snapshot = getSnapshot(state);
  const tierColor = ['#9fffe4', '#9fffe4', '#ffe28a', '#ffab72'][snapshot.formationTier];
  drawEnvironment(width, height, time);
  drawPatternWarning(width, height);
  for (const hazard of state.hazards) {
    const x = hazard.x * width, y = hazard.y * height, radius = hazard.radius * Math.min(width, height);
    ctx.save(); ctx.globalAlpha = 0.78; circle(x, y, radius, '#e4482d66', '#ffae62', 3);
    for (let index = 0; index < 5; index++) { ctx.fillStyle = index % 2 ? '#ffd36c' : '#ff6b3d'; ctx.beginPath(); ctx.moveTo(x + Math.sin(index * 1.3) * radius * 0.55, y + radius * 0.35); ctx.quadraticCurveTo(x + Math.sin(index) * radius * 0.7, y - radius, x + Math.cos(index) * radius * 0.3, y + radius * 0.25); ctx.fill(); }
    ctx.restore();
  }
  const safeX = width * 0.5, safeY = height * 0.52, safeRadius = Math.min(width, height) * 0.075;
  ctx.save(); ctx.shadowBlur = 28; ctx.shadowColor = '#8ff0d0'; circle(safeX, safeY, safeRadius, '#163f3b99', '#a9ffe2', 4); ctx.setLineDash([5, 5]); circle(safeX, safeY, safeRadius * 1.3, '#0000', '#a9ffe277', 2); ctx.setLineDash([]);
  ctx.fillStyle = '#effff8'; ctx.textAlign = 'center'; ctx.font = '800 11px Afterlight'; ctx.fillText('안전지대', safeX, safeY + 3); ctx.font = '700 8px Afterlight'; ctx.fillText(state.carried ? `${state.carried}명 구조` : '주민을 데려오세요', safeX, safeY + 16); ctx.restore();
  for (const site of state.rescueSites) {
    const x = site.x * width, y = site.y * height, radius = Math.min(width, height) * 0.07;
    circle(x, y, radius, site.complete ? '#1d5e4d99' : '#5d482599', site.complete ? '#8ff0d0' : '#ffd16f', 4);
    if (site.kind === 'seal') { ctx.fillStyle = site.complete ? '#8ff0d0' : '#ff9a5c'; ctx.beginPath(); ctx.moveTo(x, y - 20); ctx.quadraticCurveTo(x + 19, y, x, y + 18); ctx.quadraticCurveTo(x - 19, y, x, y - 20); ctx.fill(); ctx.fillStyle = '#fff2a1'; circle(x, y + 3, 6, '#fff2a1'); }
    else { drawPerson(x - 10, y + 3, 8, '#d78057'); drawPerson(x + 10, y + 3, 8, '#4b9aa0'); }
    ctx.fillStyle = '#16283a'; ctx.fillRect(x - radius, y + radius + 5, radius * 2, 7); ctx.fillStyle = site.complete ? '#8ff0d0' : '#ffd16f'; ctx.fillRect(x - radius, y + radius + 5, radius * 2 * site.progressMs / 2500, 7);
    ctx.fillStyle = '#fff'; ctx.font = '800 9px Afterlight'; ctx.textAlign = 'center'; ctx.fillText(site.complete ? (site.kind === 'seal' ? '불꽃 제거' : '구조 완료') : `${site.label} · 원 안에 머무르기`, x, y - radius - 7);
  }
  for (const signal of state.signals) { const x = signal.x * width, y = signal.y * height, pulse = 1 + Math.sin(time * 6 + signal.age * 0.002) * 0.08; circle(x, y, 20 * pulse, '#ffd66c2c', '#ffe897', 2); const kind = signal.effect === 'medic' ? 'medic' : signal.effect === 'mechanic' ? 'mechanic' : 'scout'; if (!drawSprite(kind, x, y + 17, 68 + pulse * 3)) drawPerson(x, y + 2, 9.5, '#4c9fa4', signal.role, true); ctx.fillStyle='#fff5bd';ctx.font='800 9px Afterlight';ctx.textAlign='center';ctx.fillText(signal.role,x,y-31); }
  if (state.trail.length) {
    const chain = [state.player, ...state.trail];
    ctx.save();
    ctx.strokeStyle = state.trailStrikeMs > 0 ? '#fff2a1' : tierColor;
    ctx.lineWidth = state.trailStrikeMs > 0 ? 10 + snapshot.formationTier * 2 : 3 + snapshot.formationTier;
    ctx.globalAlpha = state.trailStrikeMs > 0 ? 0.92 : 0.48;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowBlur = state.trailStrikeMs > 0 ? 30 : 10;
    ctx.shadowColor = state.trailStrikeMs > 0 ? '#ffe36f' : tierColor;
    ctx.beginPath();
    chain.forEach((point, index) => index ? ctx.lineTo(point.x * width, point.y * height) : ctx.moveTo(point.x * width, point.y * height));
    ctx.stroke();
    if (state.trailStrikeMs > 0) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      for (let index = 0; index < chain.length - 1; index++) {
        const start = chain[index], end = chain[index + 1];
        for (const amount of [.25, .58, .86]) {
          const x = (start.x + (end.x - start.x) * amount) * width;
          const y = (start.y + (end.y - start.y) * amount) * height;
          circle(x, y, 3 + Math.sin(time * 18 + index + amount * 4) * 1.5, '#fff8c8');
        }
      }
    }
    ctx.restore();
  }
  state.trail.slice().reverse().forEach((point, index) => { const kind = ['medic','mechanic','scout'][index % 3]; if (!drawSprite(kind, point.x * width, point.y * height + 12 + Math.sin(time * 7 + index) * 1.8, 48)) drawPerson(point.x * width, point.y * height, 7.5, '#4c9fa4', '', true); });
  for (const drop of state.drops) { const x=drop.x*width,y=drop.y*height,pulse=5+Math.sin(time*9+drop.age*.01)*2; ctx.save();ctx.shadowBlur=18;ctx.shadowColor='#82fff0';circle(x,y,pulse,'#dffff5','#ffffff',1);ctx.restore(); }
  for (const shot of state.projectiles) { ctx.save(); ctx.shadowBlur = 13; ctx.shadowColor = '#fff39a'; circle(shot.x * width, shot.y * height, 4, '#fff5a4'); ctx.restore(); }
  for (const shot of state.enemyShots) circle(shot.x * width, shot.y * height, 5, '#e97cff', '#ffd0ff', 1);
  for (const enemy of state.enemies) {
    const x = enemy.x * width, y = enemy.y * height, radius = enemy.radius * Math.min(width, height); ctx.save();
    const spriteHeight = enemy.type === 'boss' ? Math.max(105, radius * 2.8) : Math.max(55, radius * 2.8);
    if (enemy.type === 'boss') {
      if (['windup', 'rakewindup'].includes(enemy.mode)) { const rake = enemy.mode === 'rakewindup'; ctx.strokeStyle = rake ? '#ff5faf' : '#ff684f'; ctx.lineWidth = 8; ctx.setLineDash(rake ? [7, 6] : []); ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + enemy.targetX * width * 0.75, y + enemy.targetY * height * 0.75); ctx.stroke(); ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; ctx.font = '900 11px Afterlight'; ctx.textAlign = 'center'; ctx.fillText(rake ? '분홍 = 대시 반격' : '빨강 = 피하기', x, y - radius - 22); }
      ctx.shadowBlur = 26; ctx.shadowColor = '#ff6f55';
      if (!drawSprite('boss', x, y + radius, spriteHeight)) circle(x, y, radius, '#9b2738', '#ffb36f', 4);
      ctx.fillStyle = '#fff'; ctx.font = '900 10px Afterlight'; ctx.textAlign = 'center'; ctx.fillText(state.bossFinale ? '최종 단계 · 연속 공격' : state.bossEnraged ? '격노 · 후방 공격' : '돌진 공격', x, y + radius + 19);
    } else if (enemy.type === 'cutter') {
      ctx.shadowBlur = 18; ctx.shadowColor = '#ff5faf'; if (!drawSprite('cutter', x, y + radius, spriteHeight)) circle(x,y,radius,'#5a2141','#ff72b0',3);
      if (state.trail.length) { ctx.setLineDash([5, 5]); ctx.strokeStyle = '#ff5faf'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(state.trail.at(-1).x * width, state.trail.at(-1).y * height); ctx.stroke(); ctx.setLineDash([]); }
      ctx.fillStyle = '#ffe5f1'; ctx.font = '900 9px Afterlight'; ctx.textAlign = 'center'; ctx.fillText('후방 위험', x, y - radius - 10);
    } else if (enemy.type === 'spitter') { if(!drawSprite('spitter',x,y+radius,spriteHeight)) circle(x,y,radius,'#513d74','#e4a4ff',3); }
    else if (enemy.type === 'dasher') { if(!drawSprite('dasher',x,y+radius,spriteHeight)) circle(x,y,radius,'#873d31','#ffad72',3); }
    else { if(!drawSprite('chaser',x,y+radius,spriteHeight)) circle(x,y,radius,'#203e4b','#72c7c0',2); }
    ctx.fillStyle = '#1a2430'; ctx.fillRect(x - radius, y - radius - 10, radius * 2, 4); ctx.fillStyle = enemy.type === 'boss' ? '#ff9a6f' : '#ff6e76'; ctx.fillRect(x - radius, y - radius - 10, radius * 2 * enemy.hp / enemy.maxHp, 4); ctx.restore();
  }
  const playerX = state.player.x * width, playerY = state.player.y * height, playerRadius = Math.min(width, height) * 0.025;
  const moveLength = Math.hypot(state.move.x, state.move.y) || 1, directionX = state.move.x / moveLength, directionY = state.move.y / moveLength;
  ctx.save();
  if (state.dashMs > 0) { ctx.strokeStyle = '#fff3a0'; ctx.lineWidth = playerRadius * 1.3; ctx.globalAlpha = 0.45; for (let index = 1; index <= 4; index++) { ctx.beginPath(); ctx.moveTo(playerX - directionX * playerRadius * index * 1.5, playerY - directionY * playerRadius * index * 1.5); ctx.lineTo(playerX - directionX * playerRadius * (index - 0.7), playerY - directionY * playerRadius * (index - 0.7)); ctx.stroke(); } ctx.globalAlpha = 1; }
  ctx.shadowBlur = 24; ctx.shadowColor = tierColor; circle(playerX, playerY+5, playerRadius*.9, '#122b2a99', tierColor, 3); drawSprite('pio',playerX,playerY+playerRadius*1.4,78,state.move.x<0); ctx.restore();
}

function loop(now) {
  const dt = Math.min(50, now - last); last = now;
  if (autoLoop) {
    if (!guideOpen) {
      if (moveTarget && state.phase === 'playing') { const dx = moveTarget.x - state.player.x, dy = moveTarget.y - state.player.y; if (Math.hypot(dx, dy) < 0.025) { moveTarget = null; state = stopMove(state); } else state = setMove(state, dx, dy); }
      else if (state.phase !== 'playing') moveTarget = null;
      state = stepGame(state, dt); handleEvents(); updateHud();
    }
    draw(); if (['gear', 'complete', 'gameover'].includes(state.phase)) persist(); frame = requestAnimationFrame(loop);
  }
}
renderOverlay(); updateHud(); draw(); frame = requestAnimationFrame(loop);
addEventListener('beforeunload', persist);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { state = stopMove(state); audio.pause(); persist(); } else if (state.phase === 'playing') audio.resume(); });

globalThis.__afterlight = {
  getState: () => state, getSnapshot: () => getSnapshot(state),
  pause: () => { autoLoop = false; cancelAnimationFrame(frame); return state; },
  step: ms => { for (let passed = 0; passed < ms; passed += 50) state = stepGame(state, Math.min(50, ms - passed)); handleEvents(); updateHud(); draw(); return state; },
  start: (zoneIndex = 0, guide = true, options = {}) => { state = startRun(state, zoneIndex, { guide, ...options }); overlaySignature = ''; renderOverlay(); updateHud(); return state; },
  choose: id => { state = chooseUpgrade(state, id); overlaySignature = ''; renderOverlay(); return state; },
  route: id => { state = chooseRoute(state, id); overlaySignature = ''; renderOverlay(); return state; },
  tactic: id => { state = chooseTactic(state, id); overlaySignature = ''; renderOverlay(); return state; },
  gear: id => { state = chooseGear(state, id); overlaySignature = ''; renderOverlay(); return state; },
  setMove: (x, y) => { state = setMove(state, x, y); return state; },
  dash: () => { state = activateDash(state); handleEvents(); updateHud(); return state; },
  showGuide: () => { guideOpen = true; renderGuide(); },
  reset: () => { storage.remove(); state = createGame(createProfile(), Date.now()); overlaySignature = ''; renderOverlay(); updateHud(); return state; }
};
