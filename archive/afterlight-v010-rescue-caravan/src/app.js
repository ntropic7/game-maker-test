import {
  createProfile, loadProfile, saveProfile, createGame, startRun, setMove, stopMove,
  activateDash, activateBurst, stepGame, chooseRoute, chooseTactic, chooseUpgrade, chooseGear, chooseBurstMod, BURST_MODS, getSnapshot,
  STAGE1_ACTS, ROUTES, UPGRADES, GEARS, STORY, RUN_CONDITIONS, CONVOY_TACTICS, THREAT_PATTERNS, TUNING,
  CONTRACTS, TRAINING, trainingCost, buyTraining, selectContract, contractProgress, upgradeComparison, requestUpgrade, enterOutpost
} from './game.js';
import { createAudioManager } from './audio.js';
import { paintCharacter, paintWorld } from './illustration.js';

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
let shownAct = 0, chapterUntil = 0;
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
      <div class="coach" id="coach"><span class="coach-lantern" aria-hidden="true">✦</span><small id="coach-line"></small></div>
      <div class="combat-hud"><span>구조 <b id="carried">0</b></span><span>LV.<b id="level">1</b></span><span>점수 <b id="score">0</b></span><strong id="combo"></strong><i id="materials" hidden>0</i><i id="formation" hidden>0</i></div>
      <button class="dash-button" id="dash-button" aria-label="이동 방향으로 대시">${icon('dash')}<b id="dash-label">대시</b><span id="dash-cooldown">READY</span></button>
      <button id="burst-button" class="burst-button" aria-label="등불 폭발"><span>✦</span><b id="burst-name">등불 폭발</b><small id="burst-charge">충전 60%</small><i id="burst-meter"></i></button>
      <div id="chapter-banner" class="chapter-banner"></div>
      <div id="build-status" class="build-status"></div>
      <div class="toast" id="toast"></div><aside class="field-guide" id="field-guide" aria-label="게임 방법"></aside>
      <div class="overlay" id="overlay"></div><div class="joystick" id="joystick"><i></i></div>
    </section>
    <footer><button id="growth-button" class="growth-button" aria-label="성장 상태와 능력 선택" disabled>빛 조각을 모으면 능력을 고를 수 있어요</button><div class="xp" aria-label="성장 게이지"><b id="xp-bar"></b></div><div class="legend">
      <span><i class="person-mark"></i> 주민</span><span><i class="safe-mark"></i> 안전지대</span>
      <button id="guide" class="text-control" aria-label="도움말 열기" aria-pressed="false">?</button>
      <button id="music" aria-label="배경음악 켜기 또는 끄기" aria-pressed="true">음악 재생</button>
      <button id="sfx" aria-label="효과음 켜기 또는 끄기" aria-pressed="true">SFX</button>
    </div></footer>
  </section>`;

const canvas = document.querySelector('#game-canvas');
const ctx = canvas.getContext('2d');
const overlay = document.querySelector('#overlay');
const toast = document.querySelector('#toast');
const joystick = document.querySelector('#joystick');
const fieldGuide = document.querySelector('#field-guide');
function drawSprite(name, x, y, height, flip = false) {
  paintCharacter(ctx, name, x, y - height * .18, height * .8, state.runMs / 1000,
    name === 'pio' ? Math.hypot(state.move.x,state.move.y) > .1 : state.phase === 'playing');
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
  if(state.phase==='outpost')return `outpost:${state.profile.materials}:${JSON.stringify(state.profile.training)}:${state.profile.selectedContract}`;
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
  if(state.phase==='outpost'){
    overlay.innerHTML=`<div class="panel outpost-panel"><em>다음 출동 준비 · 부품 ${state.profile.materials}개</em><h2>구조 본부</h2><div class="base-actions"><button class="primary" data-action="start">준비하고 출동</button><button class="primary secondary" data-action="title">로비</button></div>
    <h3>영구 강화 · 출동이 끝나도 유지</h3><div class="training-grid">${TRAINING.map(item=>{const level=state.profile.training[item.id],cost=trainingCost(level);return `<button class="choice" data-training="${item.id}" ${level>=3||state.profile.materials<cost?'disabled':''}>${icon(item.icon)}<b>${item.name} ${level}/3</b><span>${item.detail}</span><small>${level>=3?'최대 강화':`부품 ${cost}개 · ${level} → ${level+1}단계`}</small></button>`;}).join('')}</div>
    <h3>추가 목표 · 달성하고 클리어하면 부품 +5</h3><p>선택하지 않아도 출동할 수 있어요.</p><div class="contract-list"><button data-contract="none" aria-pressed="${!state.profile.selectedContract}">추가 목표 없이 출동</button>${CONTRACTS.map(item=>`<button data-contract="${item.id}" aria-pressed="${state.profile.selectedContract===item.id}"><b>${item.name}${state.profile.completedContracts.includes(item.id)?' ✓':''}</b><span>${item.detail}</span></button>`).join('')}</div></div>`;
    return;
  }
  if (state.phase === 'workshop') {
    overlay.innerHTML = `<div class="panel workshop-panel"><em>구조 작전 3개 완료</em><h2>등불을 개조하세요</h2><p>정비공이 모은 부품으로 개조해 줄 거예요.<br>하나를 고르면 체력과 등불이 가득 찹니다.</p><div class="choices">${BURST_MODS.map(item=>`<button class="choice" data-mod="${item.id}">${icon(item.icon)}<b>${item.name}</b><span>${item.detail}</span><small>${item.result}</small></button>`).join('')}</div><p>다음: 불타는 마을에서 가족 구출</p></div>`;
    return;
  }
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
      <span>${item.detail}</span><strong class="upgrade-delta">${upgradeComparison(state,item.id).join(' → ')}</strong><small>${item.counter}</small></button>`).join('');
    overlay.innerHTML = `<div class="panel upgrade-panel"><em>${state.upgradeReason==='mission'?'작전 성공 보상':'경험치가 모여 레벨 업!'}</em><h2>능력 선택</h2><p>레벨업 보상으로 능력 하나를 강화하세요.<br>선택한 능력은 이번 출동 동안 유지됩니다.</p><div class="choices">${cards}</div></div>`;
    return;
  }
  if (state.phase === 'gear') {
    overlay.innerHTML = `<div class="panel rescue-panel"><em>구조 성공</em>
      <div class="ending-scene"><canvas id="ending-art" width="600" height="210" aria-label="피오와 누리가 다시 만난 과수원"></canvas></div>
      <h2>누리 구출 완료!</h2><p>${STORY.emberClear.text}</p>
      <h3>장비 하나를 선택하세요</h3><div class="choices gear-choices">
      ${GEARS.map(item => `<button class="choice" data-gear="${item.id}">${icon(upgradeIcon(item.id))}<b>${item.name}</b><span>${item.detail}</span><small>${item.counter}</small></button>`).join('')}</div></div>`;
    const ending=document.querySelector('#ending-art').getContext('2d');
    paintWorld(ending,600,210,{act:1},0);paintCharacter(ending,'pio',255,185,155);paintCharacter(ending,'nuri',375,188,108);
    ending.fillStyle='#fff2c9';ending.font='800 20px Afterlight';ending.textAlign='center';ending.fillText('이제 함께 돌아가자!',300,35);
    toast.className='toast';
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
    const contract=contractProgress(state),stars=1+(contract?.complete?1:0)+(state.runMs<=240000?1:0);
    overlay.innerHTML = `<div class="panel clear-panel"><em>STAGE CLEAR</em><div class="clear-stars">${'★ '.repeat(stars)}${'☆ '.repeat(3-stars)}</div><h2>불씨 과수원</h2>
      <div class="clear-grid"><span><b>${state.score.toLocaleString()}</b><small>점수</small></span><span><b>${state.banked}</b><small>구조</small></span><span><b>${Math.ceil(state.runMs / 1000)}초</b><small>시간</small></span></div>
      <p>클리어 ★ · 추가 목표 ${contract?.complete?'★':'☆'} · 4분 이내 ${state.runMs<=240000?'★':'☆'}</p><div class="run-recap"><b>이번 출동에서 얻은 부품 ${state.earnedMaterials??0}개</b><span>${contract?`${contract.name} ${Math.min(contract.value,contract.target)}/${contract.target} · ${state.contractReward?'보상 +5 획득':'미달성'}`:'추가 목표 없이 구조 완료'}</span><span>능력 ${state.upgrades.length}회 강화 · ${BURST_MODS.find(item=>item.id===state.burstMod)?.name||'기본 등불'}</span></div>
      <button class="primary" data-action="base">부품으로 다음 출동 준비</button><button class="primary secondary" data-action="replay">다시 도전</button><button class="guide-link" data-action="title">로비</button></div>`;
    return;
  }
  const returning = state.profile.tutorialComplete;
  overlay.innerHTML = `<div class="panel title-panel"><div class="title-art"><canvas id="title-illustration" width="700" height="400" aria-label="등불을 든 피오와 구조대"></canvas><span><em>AFTERLIGHT · 0.10</em><h1>새벽빛<br>구조대</h1></span></div>
    <div class="mission-card"><span><small>STAGE 1-1</small><b>불씨 과수원</b><em>누리를 구출하세요</em></span><strong>최고 ${state.profile.bestBanked}/12</strong></div>
    <p class="dialogue">“${STORY.intro.text}”<small>구조하고, 충전하고, 몰려오는 적을 한 번에!</small></p>
    <div class="new-promise"><span>① 초소 확보</span><span>② 등불 개조</span><span>③ 누리 구출</span></div>
    <button class="primary start-button" data-action="${returning ? 'start' : 'learn'}">출동</button>
    <button class="guide-link" data-action="base">구조 본부 · 영구 강화와 추가 목표</button>
    ${returning ? '<button class="guide-link" data-action="learn">훈련 다시 보기</button>' : ''}
    <button class="guide-link" data-action="guide">게임 방법</button></div>`;
  const title = document.querySelector('#title-illustration');
  if(title){const brush=title.getContext('2d');paintWorld(brush,700,400,{act:1},0);paintCharacter(brush,'medic',395,340,100);paintCharacter(brush,'scout',590,330,110);paintCharacter(brush,'pio',505,340,200);}
}

overlay.addEventListener('click', event => {
  const target = event.target.closest('button');
  if (!target || target.disabled) return;
  audio.resume();
  if (target.dataset.upgrade) state = chooseUpgrade(state, target.dataset.upgrade);
  else if(target.dataset.training){state=buyTraining(state,target.dataset.training);persist();}
  else if(target.dataset.contract){state=selectContract(state,target.dataset.contract);persist();}
  else if (target.dataset.mod) state = chooseBurstMod(state, target.dataset.mod);
  else if (target.dataset.tactic) state = chooseTactic(state, target.dataset.tactic);
  else if (target.dataset.route) state = chooseRoute(state, target.dataset.route);
  else if (target.dataset.gear) { state = chooseGear(state, target.dataset.gear); persist(); }
  else if (target.dataset.action === 'learn') state = startRun(state, 0, { guide: true });
  else if (target.dataset.action === 'start') state = startRun(state, 0, { guide: false });
  else if (target.dataset.action === 'retry') state = startRun(state, 0, { guide: true });
  else if (target.dataset.action === 'replay') state = startRun(state, 0, { guide: false });
  else if (target.dataset.action === 'title') state = { ...state, phase: 'title' };
  else if (target.dataset.action === 'base') state=enterOutpost(state);
  else if (target.dataset.action === 'guide') { guideOpen = true; renderGuide(); }
  if(['start','learn','retry','replay'].includes(target.dataset.action))eventCursor=0;
  handleEvents();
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
    <span><b>등불 폭발</b><small>구조와 처치로 충전하세요. 100%에서 누르면 적과 불길을 밀어냅니다.</small></span>
    <span><b>보급 상자</b><small>회복과 폭발 강화 중 한 곳만 챙길 수 있어요. 원하는 상자에 다가가세요.</small></span>
    <span><b>구조 작전</b><small>초소를 지키고, 파란 자재 3개로 다리를 수리한 뒤 움직이는 수레를 호위하세요. 3개 작전을 마치면 등불을 개조합니다.</small></span>
    <span><b>빛 조각</b><small>빛 조각을 줍거나 주민을 대피시키면 경험치를 얻습니다. 모이면 새 능력을 고릅니다.</small></span>
    <span><b>레벨업의 효과</b><small>레벨 숫자만으로 강해지지는 않아요. 모은 경험치로 능력을 선택하세요. 후반에는 아래의 능력 선택 버튼으로 강화합니다.</small></span>
    <span><b>붉은 경고</b><small>경고선이 보이면 옆으로 피하세요.</small></span></div>
    <section class="ability-list"><h3>이번 출동에서 고른 능력</h3>${UPGRADES.filter(item=>state.upgrades.includes(item.id)).map(item=>`<p>${item.name} ${state.upgrades.filter(id=>id===item.id).length}단계 · ${item.detail}</p>`).join('')||'<p>아직 고른 능력이 없어요.</p>'}</section>
    <div class="sound-levels"><label>배경음 크기 <input aria-label="배경음 크기" data-volume="music" type="range" min="0" max="100" value="${audio.diagnostics().musicVolume*100}"></label><label>효과음 크기 <input aria-label="효과음 크기" data-volume="sfx" type="range" min="0" max="100" value="${audio.diagnostics().effectVolume*100}"></label></div>
    <button class="primary guide-close">확인</button>` : '';
}

document.querySelector('#guide').addEventListener('click', () => { guideOpen = !guideOpen; renderGuide(); });
fieldGuide.addEventListener('click', event => { if (event.target.closest('.guide-close')) { guideOpen = false; renderGuide(); } });
fieldGuide.addEventListener('input',event=>{if(event.target.dataset.volume)audio.setVolume(event.target.dataset.volume,Number(event.target.value)/100);});
renderGuide();
document.querySelector('#music').addEventListener('click', event => {
  const status = audio.diagnostics();
  if(status.enabled && (status.paused || status.error)){audio.resume();audio.startMusic();updateHud();return;}
  const on = audio.toggleMusic(); event.currentTarget.textContent = on ? '♫' : '×';
  event.currentTarget.setAttribute('aria-pressed', String(on)); if (on) audio.startMusic(state.zoneIndex);
});
document.querySelector('#sfx').addEventListener('click', event => {
  const on = audio.toggleSfx(); event.currentTarget.textContent = on ? 'SFX' : '×'; event.currentTarget.setAttribute('aria-pressed', String(on));
});
document.querySelector('#dash-button').addEventListener('click', () => { audio.resume(); state = activateDash(state); handleEvents(); updateHud(); });
document.querySelector('#burst-button').addEventListener('click', () => { audio.resume(); state = activateBurst(state); handleEvents(); updateHud(); });
document.querySelector('#growth-button').addEventListener('click',()=>{state=requestUpgrade(state);handleEvents();updateHud();});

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
  if (event.code === 'KeyE' && state.phase === 'playing') { state = activateBurst(state); handleEvents(); updateHud(); return; }
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'].includes(event.key)) return;
  moveTarget = null; keys.add(event.key);
  const x = (keys.has('ArrowRight') || keys.has('d') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0);
  const y = (keys.has('ArrowDown') || keys.has('s') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('w') ? 1 : 0);
  state = setMove(state, x, y);
});
addEventListener('keyup', event => { keys.delete(event.key); if (!keys.size) state = stopMove(state); });

function showToast(text, type = '') {
  if(['gear','complete','gameover'].includes(state.phase))return;
  toast.textContent = text; toast.className = `toast show ${type}`; clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => { toast.className = 'toast'; }, 1300);
}
function handleEvents() {
  for (const event of state.events.slice(eventCursor)) {
    audio.play(event.type);
    if(event.type==='burst_ambush')showToast('적들이 몰려와요! 등불 폭발로 길을 여세요','danger');
    if(event.type==='upgrade_ready')showToast('능력 선택 준비 완료! 아래 버튼을 눌러 강화하세요.','power');
    if(event.type==='upgrade_chosen')showToast(`${UPGRADES.find(item=>item.id===event.id)?.name} 강화!`,'power');
    if(event.type==='contract_completed')showToast('추가 목표 달성! 클리어하면 부품 +5','good');
    if(event.type==='relay_wave')showToast(`${event.name} 습격 ${event.wave}/3 · 적을 물리치세요`,'danger');
    if(event.type==='relay_completed')showToast('작전 성공! 체력 +2 · 등불 충전 완료','good');
    if(event.type==='burst_modified')showToast(`${BURST_MODS.find(item=>item.id===event.id).name} 장착!`,'power');
    if(event.type==='captain_defeated')showToast('길이 열렸어요! 폭발 강화 · 등불 충전 완료','power');
    if (event.type === 'lantern_burst') showToast(`등불 폭발! 불길 ${event.extinguished}곳 제거`, 'power');
    if (event.type === 'supply_arrived') showToast('보급은 하나만! 회복 또는 폭발 강화를 챙기세요', 'good');
    if (event.type === 'supply_claimed') showToast(event.recovery ? '체력 +4 · 잠시 무적!' : event.power?'폭발 강화! 범위 증가 · 충전 +35':'등불 충전 +35', 'power');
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
  // 전투 직전의 경고가 구조 성공 화면 위에 남지 않도록 종료 상태에서 지운다.
  toast.hidden = state.phase !== 'playing';
  if (['gear', 'complete', 'gameover'].includes(state.phase)) toast.className = 'toast';
  const snapshot = getSnapshot(state), objective = snapshot.objective, dash = document.querySelector('#dash-button');
  const burst = document.querySelector('#burst-button');
  burst.hidden = state.phase !== 'playing'; burst.disabled = state.lanternCharge < 100;
  burst.classList.toggle('ready',state.lanternCharge >= 100);
  document.querySelector('#burst-charge').textContent = state.lanternCharge >= 100 ? '눌러서 터뜨리세요!' : `충전 ${Math.floor(state.lanternCharge)}%`;
  document.querySelector('#burst-name').textContent = state.burstMod ? BURST_MODS.find(item=>item.id===state.burstMod).name : state.burstPower ? `등불 폭발 +${state.burstPower}` : '등불 폭발';
  document.querySelector('#burst-meter').style.width = `${state.lanternCharge}%`;
  const music = audio.diagnostics();
  document.querySelector('#music').textContent = !music.enabled ? '음악 꺼짐' : music.error ? '음악 재시도' : music.paused ? '음악 재생' : '♫ 음악 켜짐';
  document.querySelector('#music').title = music.error || '배경음악 켜기 또는 끄기';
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
  const growth=document.querySelector('#growth-button'),contract=contractProgress(state);
  growth.disabled=state.phase!=='playing'||!state.readyUpgrades;
  growth.textContent=state.readyUpgrades?`능력 선택 ${state.readyUpgrades}개 · 눌러서 강화`:`경험치 ${state.xp}/${state.nextXp} → 능력 선택${contract?` · 추가 목표 ${Math.min(contract.value,contract.target)}/${contract.target}`:''}`;
  if(['title','outpost'].includes(state.phase))growth.textContent='출동 중 능력은 매번 새로 선택 · 본부 강화는 영구 유지';
  const build=document.querySelector('#build-status');build.hidden=state.phase!=='playing'||!state.lastUpgrade;
  build.textContent=state.lastUpgrade?`최근 강화 · ${UPGRADES.find(item=>item.id===state.lastUpgrade)?.name} ${state.upgrades.filter(id=>id===state.lastUpgrade).length}단계`:'';
  const seconds = Math.ceil(snapshot.timeRemainingMs / 1000);
  document.querySelector('#timer').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  document.querySelector('#objective').innerHTML = `<b>${objective.title}</b><span>${objective.detail}</span>`;
  const coach = document.querySelector('#coach'); coach.classList.toggle('show', Boolean(objective.tutorial) && state.phase === 'playing' && state.act < 4);
  document.querySelector('#coach-line').textContent = objective.tutorial?.line || '';
  if(state.lanternCharge>=100 && !state.burstsUsed && state.phase==='playing'){
    coach.classList.add('show');document.querySelector('#coach-line').textContent='등불이 가득 찼어요! 왼쪽 아래 폭발 버튼을 눌러 보세요.';
  }
  const banner=document.querySelector('#chapter-banner');
  if(state.phase==='playing' && shownAct!==state.act){shownAct=state.act;chapterUntil=performance.now()+2300;banner.innerHTML=`<small>${state.act} / 4</small><b>${['','과수원의 불빛','강 건너 갈림길','불타는 마을','마지막 구조'][state.act]}</b><span>${['','주민을 구하고 등불을 충전하세요','보급을 챙기며 길을 뚫으세요','고립된 가족이 기다리고 있어요','불꽃 기둥을 끄고 누리를 구하세요'][state.act]}</span>`;}
  banner.classList.toggle('show',state.phase==='playing' && performance.now()<chapterUntil);
  document.querySelectorAll('.act-track span').forEach(item => {
    const act = Number(item.dataset.act); item.classList.toggle('active', act === state.act); item.classList.toggle('done', act < state.act);
  });
  dash.classList.toggle('visible', state.phase === 'playing'); dash.classList.toggle('ready', snapshot.dashReady); dash.classList.toggle('threat', cutter || state.bossEnraged);
  dash.disabled = !snapshot.dashReady || state.phase !== 'playing';
  document.querySelector('#dash-cooldown').textContent = snapshot.dashReady ? 'READY' : `${Math.ceil(state.dashCooldownMs / 1000)}초`;
  document.querySelector('#dash-label').textContent = state.carried ? '빛줄기 대시' : '대시';
  audio.setIntensity({ phase:state.phase, act: state.act, formationTier: snapshot.formationTier, boss, enraged: state.bossEnraged, cutter, conditionId: state.conditionId, tacticId: state.tacticId, pattern: Boolean(state.activePattern) });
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
  paintWorld(ctx, width, height, state, time);
  for (const lane of [{ x: width * 0.24, lit: state.world.leftLit || state.act >= 3, color: '#8ff0d0' }, { x: width * 0.76, lit: state.world.rightLit || state.act >= 3, color: '#ffb56f' }]) {
    ctx.save(); ctx.globalAlpha = lane.lit ? 0.24 : 0.06; ctx.strokeStyle = lane.color; ctx.lineWidth = lane.lit ? 5 : 2; ctx.setLineDash(lane.lit ? [] : [8, 10]);
    ctx.beginPath(); ctx.moveTo(width * 0.5, height * 0.55); ctx.quadraticCurveTo(lane.x, height * 0.48, lane.x, height * 0.12); ctx.stroke();
    for (let index = 0; index < 4; index++) circle(lane.x + Math.sin(index) * 14, height * (0.24 + index * 0.13), lane.lit ? 5 : 3, lane.lit ? '#fff2a5' : '#5e5141');
    ctx.restore();
  }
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
  if(state.act===2)for(const relay of state.relays || []){
    const active=relay===state.relays.find(item=>!item.complete),x=relay.x*width,y=relay.y*height;
    ctx.save();ctx.globalAlpha=active||relay.complete?1:.35;
    if(active)for(const part of relay.parts||[])if(!part.collected){
      const px=part.x*width,py=part.y*height;ctx.fillStyle='#367fad';ctx.strokeStyle='#a6e9ff';ctx.lineWidth=3;ctx.fillRect(px-12,py-10,24,20);ctx.strokeRect(px-12,py-10,24,20);ctx.fillStyle='#fff';ctx.font='bold 11px Afterlight';ctx.textAlign='center';ctx.fillText('자재',px,py+4);
    }
    ctx.fillStyle=relay.complete?'#315f53':'#66553a';ctx.strokeStyle=relay.complete?'#8bedd2':'#ffe19a';ctx.lineWidth=3;
    if(active){ctx.beginPath();ctx.ellipse(x,y,width*.14,height*.14,0,0,Math.PI*2);ctx.fillStyle='#ffd16b18';ctx.fill();ctx.stroke();}
    ctx.fillStyle='#32444d';ctx.fillRect(x-17,y-12,34,30);ctx.fillStyle=relay.complete?'#88ffcf':'#ffc464';ctx.fillRect(x-10,y-6,20,15);
    ctx.beginPath();ctx.moveTo(x-23,y-12);ctx.lineTo(x,y-30);ctx.lineTo(x+23,y-12);ctx.closePath();ctx.fill();
    if(relay.mobile){circle(x-15,y+20,7,'#203443');circle(x+15,y+20,7,'#203443');}
    ctx.fillStyle='#152b38';ctx.fillRect(x-30,y+23,60,7);ctx.fillStyle='#99edc7';ctx.fillRect(x-30,y+23,60*relay.progressMs/TUNING.relayWorkMs,7);
    ctx.fillStyle='#fff4cc';ctx.font='bold 12px Afterlight';ctx.textAlign='center';ctx.fillText(relay.complete?'확보 완료':`${relay.id+1}. ${relay.name}`,x,y-37);ctx.restore();
  }
  if(state.supply)for(const crate of [{...state.supply,recovery:false},...(state.supply.alternative?[{...state.supply.alternative,recovery:true}]:[])]){
    const x=crate.x*width,y=crate.y*height;
    ctx.save();ctx.translate(x,y);ctx.shadowColor='#ffda77';ctx.shadowBlur=20;
    ctx.fillStyle=crate.recovery?'#398f7e':'#c88943';ctx.strokeStyle='#ffe2a0';ctx.lineWidth=3;ctx.beginPath();ctx.roundRect(-18,-15,36,29,5);ctx.fill();ctx.stroke();
    ctx.fillStyle='#ffe19a';ctx.fillRect(-3,-16,6,32);ctx.fillRect(-18,-5,36,5);
    ctx.shadowBlur=0;ctx.fillStyle='#fff7db';ctx.font='800 11px Afterlight';ctx.textAlign='center';ctx.fillText(crate.recovery?'회복 +4':'폭발 강화',0,-24);ctx.font='800 9px Afterlight';ctx.fillText(`${Math.ceil(state.supply.remainingMs/1000)}초 · 하나만 선택`,0,29);ctx.restore();
  }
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
    else { paintCharacter(ctx,'medic',x-10,y+8,30,time);paintCharacter(ctx,'scout',x+12,y+8,29,time); }
    ctx.fillStyle = '#16283a'; ctx.fillRect(x - radius, y + radius + 5, radius * 2, 7); ctx.fillStyle = site.complete ? '#8ff0d0' : '#ffd16f'; ctx.fillRect(x - radius, y + radius + 5, radius * 2 * site.progressMs / 2500, 7);
    ctx.fillStyle = '#fff'; ctx.font = '800 10px Afterlight'; ctx.textAlign = 'center';
    const siteName=site.kind==='seal'?'불꽃 기둥':site.label.includes('수리')?'수리소':'가족 구조';
    ctx.fillText(site.complete ? (site.kind === 'seal' ? '불꽃 제거' : '구조 완료') : siteName, x, y - radius - 12);
    if(!site.complete){ctx.font='400 8px Afterlight';ctx.fillText('원 안에서 구조',x,y-radius);}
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
    const spriteHeight = enemy.type === 'boss' ? Math.max(105, radius * 2.8) : enemy.captain ? 90 : Math.max(55, radius * 2.8);
    if(enemy.captain){ctx.fillStyle='#fff2ad';ctx.font='800 12px Afterlight';ctx.textAlign='center';ctx.fillText(enemy.mode==='captain-rest'?'지금 폭발! 피해 증가':'길목 대장',x,y-75);}
    if(enemy.captain && enemy.mode==='captain-windup'){ctx.strokeStyle='#ff946d';ctx.lineWidth=12;ctx.setLineDash([10,7]);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+enemy.targetX*width*.4,y+enemy.targetY*height*.4);ctx.stroke();ctx.setLineDash([]);}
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
  if(state.burstMs>0 && state.burstOrigin){
    const progress=1-state.burstMs/850, x=state.burstOrigin.x*width,y=state.burstOrigin.y*height;
    ctx.save();ctx.globalAlpha=1-progress;
    ctx.fillStyle='#fff3ae';ctx.globalAlpha=(1-progress)*.13;ctx.fillRect(0,0,width,height);ctx.globalAlpha=1-progress;
    // 충돌은 정규화한 맵 좌표를 쓰므로 세로 화면에서도 표시 범위를 같은 좌표로 그린다.
    const wave=(.32+state.burstPower*.025+(state.burstMod==='chain'?.1:0))*Math.min(1,progress*2.5);
    const burstColor=state.burstMod==='heal'?'#8affb7':state.burstMod==='quick'?'#91eaff':'#fff4be';
    ctx.fillStyle=burstColor+'22';ctx.strokeStyle=burstColor;ctx.lineWidth=8*(1-progress)+2;
    ctx.beginPath();ctx.ellipse(x,y,width*wave,height*wave,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    for(let i=0;i<18;i++){const angle=i*Math.PI/9,r=progress*width*.42;circle(x+Math.cos(angle)*r,y+Math.sin(angle)*r,3+(1-progress)*4,i%2?'#fff9d9':'#ffc76e');}
    const burstTitle=(BURST_MODS.find(item=>item.id===state.burstMod)?.name||'등불 폭발')+'!';
    ctx.font='800 24px Afterlight';ctx.textAlign='center';ctx.fillStyle=burstColor;ctx.strokeStyle='#5b523d';ctx.lineWidth=4;ctx.strokeText(burstTitle,x,y-55-progress*25);ctx.fillText(burstTitle,x,y-55-progress*25);ctx.restore();
  }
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
  audio: () => audio.diagnostics(),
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
  burst: () => { state = activateBurst(state); handleEvents(); updateHud(); draw(); return state; },
  showGuide: () => { guideOpen = true; renderGuide(); },
  reset: () => { storage.remove(); state = createGame(createProfile(), Date.now()); overlaySignature = ''; renderOverlay(); updateHud(); return state; }
};
