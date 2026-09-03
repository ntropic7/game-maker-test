import {
  DIFFICULTIES, TUNING, createProfile, createRunForProfile, startRun, stepRun, chooseUpgrade, getLayout, getAvailableResidents,
  getActiveHazards, getUpgradeOffers, hazardSample, setDifficulty, setThreadTarget, stopThread,
  resultGrade, recordRunProfile, loadProfile, saveProfile
} from './game.js';
import { createAudioManager } from './audio.js';

const app = document.querySelector('#app');
const canvas = document.createElement('canvas');
const context = canvas.getContext('2d');
const defaultSettings = {music:true,sfx:true,vibration:true};
function readSettings(){try{return{...defaultSettings,...JSON.parse(localStorage.getItem('moment-menders-settings'))};}catch{return{...defaultSettings};}}
// 사생활 보호 모드처럼 저장소 쓰기가 금지된 브라우저에서도 플레이 자체는 계속된다.
function store(key,value){try{localStorage.setItem(key,value);return true;}catch{return false;}}
const settings = readSettings();
const audio = createAudioManager({musicEnabled:settings.music,sfxEnabled:settings.sfx});
const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const spritePaths = {pio:'pio.svg',nuri:'nuri.svg',moa:'moa.svg',resident:'resident-silhouette.svg'};
const sprites = Object.fromEntries(Object.entries(spritePaths).map(([kind,path])=>{const image=new Image();image.src=`./assets/art/${path}`;return[kind,image];}));

function readProfile() {
  try { return loadProfile(localStorage.getItem('moment-menders-profile')); }
  catch { return createProfile(); }
}

let profile = readProfile();
let state = createRunForProfile(profile);
let frame = 0;
let previous = performance.now();
let trail = [];
let particles = [];
let rings = [];
let sceneImage = new Image();
let decorImage = new Image();
let lastEventCount = state.events.length;
let hitPulse = 0;
let hazardWarningKeys = new Set();

function template() {
  app.innerHTML = `<section class="game-shell">
    <header class="hud">
      <div class="score-block"><small id="district">등불 시장</small><strong id="score">0</strong><span id="combo-meter"></span><span id="star-meter" aria-label="별조각 진행"></span></div>
      <div class="wave" id="wave"><small>파동</small><b>1 / 3</b></div>
      <div class="timer"><span id="time">45</span><small>초</small></div>
    </header>
    <div class="stage-wrap">
      <canvas id="game-canvas" aria-label="시간의 실을 움직여 주민을 구조하고 균열을 피하는 게임"></canvas>
      <div class="top-message" id="message">첫 터치와 함께 시간이 시작됩니다</div>
      <div class="overlay" id="overlay"></div>
    </div>
    <footer><div class="progress" id="progress" aria-label="구조 진행"></div><div class="footer-row"><span id="status">푸른 고리 구조 · 붉은 균열 회피</span><button id="music" aria-label="음악 켜기 또는 끄기">${settings.music?'♫':'♩'}</button><button id="sound" aria-label="효과음 켜기 또는 끄기">${settings.sfx?'🔊':'🔇'}</button><button id="vibration" aria-label="진동 켜기 또는 끄기">${settings.vibration?'⌁':'—'}</button></div></footer>
  </section>`;
  document.querySelector('#game-canvas').replaceWith(canvas);
  canvas.id = 'game-canvas';
  resize(); wireInput(); renderOverlay(); updateHud();
}

function loadScene() {
  const layout=getLayout(state);
  sceneImage = new Image();
  sceneImage.src = `./assets/art/${layout.background}`;
  sceneImage.onload = draw;
  decorImage = new Image();decorImage.src=`./assets/decor/${layout.decor}`;decorImage.onload=draw;
  const scene = state.layoutId === 'wind-alley' ? 'alley' : state.layoutId === 'lantern-lane' ? 'birthday' : 'fountain';
  audio.setScene(scene); audio.setIntensity(state.wave);
}

function resize() {
  const rect = canvas.parentElement?.getBoundingClientRect();
  if (!rect) return;
  const ratio = Math.min(2,devicePixelRatio || 1);
  canvas.width = Math.round(rect.width*ratio); canvas.height = Math.round(rect.height*ratio);
  context.setTransform(ratio,0,0,ratio,0,0); draw();
}

function wireInput() {
  const point = event => {const rect=canvas.getBoundingClientRect();return{x:(event.clientX-rect.left)/rect.width,y:(event.clientY-rect.top)/rect.height};};
  canvas.onpointerdown = event => {
    if (state.phase !== 'running') return;
    event.preventDefault(); canvas.setPointerCapture?.(event.pointerId); void audio.unlock();
    state = setThreadTarget(state,point(event),true);
  };
  canvas.onpointermove = event => {
    if (state.phase === 'running' && state.inputActive) state=setThreadTarget(state,point(event),true);
  };
  const release = () => { state=stopThread(state); };
  canvas.onpointerup = release; canvas.onpointercancel = release; canvas.onlostpointercapture = release;
  addEventListener('blur',release);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')release();});
  document.querySelector('#sound').onclick = () => {
    settings.sfx=!settings.sfx;
    audio.setEnabled({musicEnabled:settings.music,sfxEnabled:settings.sfx});
    store('moment-menders-settings',JSON.stringify(settings));
    document.querySelector('#sound').textContent=settings.sfx?'🔊':'🔇';
  };
  document.querySelector('#music').onclick=()=>{settings.music=!settings.music;audio.setEnabled({musicEnabled:settings.music,sfxEnabled:settings.sfx});store('moment-menders-settings',JSON.stringify(settings));document.querySelector('#music').textContent=settings.music?'♫':'♩';};
  document.querySelector('#vibration').onclick=()=>{settings.vibration=!settings.vibration;store('moment-menders-settings',JSON.stringify(settings));document.querySelector('#vibration').textContent=settings.vibration?'⌁':'—';};
}

function loop(now) {
  const dt = Math.min(50,now-previous); previous=now;
  if (state.phase === 'running' || state.phase === 'finale') {
    const phaseBefore=state.phase;
    state=stepRun(state,{dtMs:dt});
    if (state.inputActive&&state.phase==='running') trail.push({...state.player,life:1});
    if (trail.length>70) trail.shift();
    trail.forEach(item=>item.life-=dt/520); particles.forEach(item=>item.life-=dt/item.duration);rings.forEach(item=>item.life-=dt/item.duration);
    trail=trail.filter(item=>item.life>0); particles=particles.filter(item=>item.life>0);rings=rings.filter(item=>item.life>0);hitPulse=Math.max(0,hitPulse-dt/260);
    handleHazardWarnings();handleEvents(); updateHud();
    if (phaseBefore!==state.phase&&(state.phase==='upgrade'||state.phase==='result')) renderOverlay();
  }
  draw(); frame=requestAnimationFrame(loop);
}

function handleHazardWarnings() {
  for(const hazard of getActiveHazards(state)){
    const speed=DIFFICULTIES[state.difficulty].hazardSpeed,cycle=Math.floor((state.elapsedMs*speed+(hazard.offsetMs||0))/3000),sample=hazardSample(hazard,state.elapsedMs,state.difficulty),key=`${state.wave}:${hazard.id}:${cycle}`;
    if(sample.telegraph&&!hazardWarningKeys.has(key)){hazardWarningKeys.add(key);audio.playRunEvent('warning',{motion:hazard.motion});}
  }
  if(hazardWarningKeys.size>12)hazardWarningKeys=new Set([...hazardWarningKeys].slice(-6));
}

function handleEvents() {
  const events=state.events.slice(lastEventCount); lastEventCount=state.events.length;
  for (const event of events) {
    if (event.type === 'resident_restored') {
      addBurst(event.residentId,'rescue'); audio.playRunEvent('rescue',{residentKind:event.kind,combo:event.combo});
      navigator.vibrate?.(settings.vibration ? (event.combo>=3?[18,24,38]:[16,24]) : 0);
      flash(event.combo>=3?`${event.combo} 콤보 · 길이 이어진다!`:`${event.combo} 콤보 · 구역이 깨어나요`);
    }
    if (event.type === 'star_route_offered') {audio.playRunEvent('star_offer');flash('선택 별조각 등장 · 놓쳐도 구조는 계속','star');}
    if (event.type === 'star_collected') {addBurst(null,'star');audio.playRunEvent('star',{stars:event.starsCollected});flash(`별조각 ${event.starsCollected}/3 · 우회 성공`,'star');}
    if (event.type === 'star_expired' && event.reason==='timeout') flash('별조각은 사라졌지만 구조는 계속','quiet');
    if (event.type === 'overdrive_started') {audio.playRunEvent('overdrive');navigator.vibrate?.(settings.vibration?[20,18,35]:0);flash('별빛 질주 4초 · 실이 빨라집니다!','overdrive');}
    if (event.type === 'overdrive_ended') flash('별빛 질주 종료 · 다시 안전하게','quiet');
    if (event.type === 'wave_cleared' && event.clean) flash(`완벽한 파동 +${event.bonus}`,'gold');
    if (event.type === 'wave_started') {audio.setIntensity(event.wave);audio.playRunEvent('wave');flash(`${event.wave}번째 파동 · 안전 경로가 달라집니다`,'wave');}
    if (event.type === 'upgrade_chosen') audio.playRunEvent('upgrade',{upgradeId:event.upgradeId});
    if (event.type === 'crack_hit') {hitPulse=reducedMotion?0:1;audio.playRunEvent('hit');navigator.vibrate?.(settings.vibration?70:0);flash('시간 균열 · 콤보가 끊겼어요','danger');}
    if (event.type === 'shield_blocked') {addBurst(null,'shield');audio.playRunEvent('shield');navigator.vibrate?.(settings.vibration?25:0);flash('보호막이 콤보를 지켰어요','gold');}
    if (event.type === 'finale_started') {const first=getLayout(state).residents.find(item=>item.id===state.rescueOrder[0]);audio.playFinale(first?.kind||'resident');flash('밤시장의 시간이 한꺼번에 흐릅니다','gold');}
    if (event.type === 'run_finished' && event.reason==='timeout') audio.playRunEvent('timeout');
  }
}

function addBurst(residentId,type) {
  const resident=getLayout(state).residents.find(item=>item.id===residentId),origin=resident||state.player;
  const count=reducedMotion?0:type==='shield'?10:type==='star'?12:14;
  for(let index=0;index<count;index++)particles.push({x:origin.x,y:origin.y,angle:index/count*Math.PI*2,speed:.025+index%3*.008,life:1,duration:460,type});
  if(particles.length>24)particles.splice(0,particles.length-24);
  if(type==='rescue'&&!reducedMotion)rings.push({x:origin.x,y:origin.y,life:1,duration:650});
}

function flash(text,type='good') {
  const node=document.querySelector('#message'); node.textContent=text; node.className=`top-message ${type}`;
  clearTimeout(flash.timer); flash.timer=setTimeout(()=>{if(state.phase==='running'){node.textContent=state.wave===1?'누른 채 실을 움직여 불빛을 깨우세요':'다음 불빛까지 콤보를 이어 보세요';node.className='top-message';}},1250);
}

function districtSeals() {
  return `<div class="district-seals" aria-label="구역 기록">${LAYOUT_SEALS().map(item=>`<span class="${item.cleared?'cleared':''}" title="${item.name}"><i>${item.cleared?'✦':'◇'}</i><small>${item.name}<br>${item.bestStars}/3 별</small></span>`).join('')}</div>`;
}
function LAYOUT_SEALS(){return ['lantern-lane','fountain-loop','wind-alley'].map(id=>{const layout={
  'lantern-lane':'등불 시장','fountain-loop':'분수길','wind-alley':'바람 골목'}[id],record=profile.districtRecords[id]||{};return{id,name:layout,cleared:Boolean(record.cleared),bestStars:record.bestStars||0};});}
function districtSummary(){const seals=LAYOUT_SEALS();return`<p class="district-summary">구역 기록 ${seals.filter(item=>item.cleared).length}/3 · 별 ${seals.reduce((sum,item)=>sum+item.bestStars,0)}/9</p>`;}

function renderOverlay() {
  const overlay=document.querySelector('#overlay'); if(!overlay)return;
  if (state.phase === 'title') {
    const layout=getLayout(state),mode=DIFFICULTIES[state.difficulty];
    const modes=profile.hasCompletedRun?`<div class="mode-picker" aria-label="길 난이도">${Object.values(DIFFICULTIES).map(item=>`<button data-mode="${item.id}" class="${item.id===state.difficulty?'selected':''}"><b>${item.name}</b><small>${Math.round(item.durationMs/1000)}초 · ${item.id==='relaxed'?'느린 균열':item.id==='arcade'?'빠른 기록 도전':'기본 속도'}</small></button>`).join('')}</div>`:`<p class="first-mode">첫 수선은 45초 표준 길 · 완주 후 세 길이 열립니다</p>`;
    overlay.innerHTML=`<div class="panel title-panel"><div class="thread-mark">∞</div><small>${layout.name} · ${layout.ruleName}</small><h1>시간의 실</h1><p class="promise">한 손가락으로 멈춘 시간을 다시 잇습니다.</p><div class="how"><b>① 주민 구조</b><span>누른 채 고리에서 1.2초 안정화</span><b>② 별조각 우회</b><span>파동마다 하나, 놓쳐도 계속 진행</span><b>③ 균열 예고 보기</b><span>구역마다 움직임과 안전 경로가 달라요</span></div>${modes}${districtSummary()}<button id="start">${Math.round(mode.durationMs/1000)}초 ${mode.name} 시작</button>${profile.bestScore?`<em>최고 기록 ${profile.bestScore.toLocaleString()}점</em>`:''}</div>`;
  } else if (state.phase === 'upgrade') {
    overlay.innerHTML=`<div class="panel upgrade-panel"><small>첫 파동 수선 완료</small><h2>어떤 실로 이어갈까요?</h2><div class="upgrade-grid">${getUpgradeOffers(state).map(item=>`<button data-upgrade="${item.id}"><i class="upgrade-preview ${item.id}">${item.icon}</i><span><b>${item.name}</b><small>${item.description}</small></span></button>`).join('')}</div><p>선택 즉시 2번째 파동이 시작됩니다.</p></div>`;
  } else if (state.phase === 'result') {
    const won=state.restoredIds.length===6,previousRecord=profile.districtRecords[state.layoutId]||{bestStars:0,bestCombo:0};
    profile=recordRunProfile(profile,state);
    store('moment-menders-profile',saveProfile(profile));
    const layout=getLayout(state),isRecord=state.starsCollected>previousRecord.bestStars||state.bestCombo>previousRecord.bestCombo;
    overlay.innerHTML=`<div class="panel result"><div class="result-icon">${won?'✦':'◷'}</div><small>${won?'밤시장의 시간이 돌아왔어요':'잇던 길은 그대로 남아 있어요'}</small><h2>${resultGrade(state)}</h2><strong>${state.score.toLocaleString()}점</strong><div class="result-stats"><span>${state.restoredIds.length}/6 구조</span><span>별 ${state.starsCollected}/3</span><span>최고 ${state.bestCombo} 콤보</span></div>${isRecord?'<b class="new-record">새 구역 기록!</b>':''}<p class="next-event">${won?layout.nextEvent:'놓친 별조각은 없어도 주민 구조는 이어집니다.'}</p>${isRecord?districtSeals():districtSummary()}<button id="retry">${won?'다음 사건 이어 보기':'같은 구역 다시 잇기'}</button></div>`;
  } else { overlay.innerHTML=''; return; }
  document.querySelectorAll('[data-mode]').forEach(button=>button.onclick=()=>{state=setDifficulty(state,button.dataset.mode);profile={...profile,preferredDifficulty:button.dataset.mode};store('moment-menders-profile',saveProfile(profile));renderOverlay();updateHud();});
  document.querySelector('#start')?.addEventListener('click',()=>{void audio.unlock();state=startRun(state);lastEventCount=state.events.length;overlay.innerHTML='';});
  document.querySelectorAll('[data-upgrade]').forEach(button=>button.onclick=()=>{state=chooseUpgrade(state,button.dataset.upgrade);handleEvents();updateHud();overlay.innerHTML='';});
  document.querySelector('#retry')?.addEventListener('click',()=>{profile.nextSeed=state.restoredIds.length===6?state.seed+1:state.seed;store('moment-menders-profile',saveProfile(profile));state=createRunForProfile(profile);trail=[];particles=[];rings=[];hazardWarningKeys=new Set();lastEventCount=state.events.length;loadScene();renderOverlay();updateHud();});
}

function updateHud() {
  const layout=getLayout(state),restored=new Set(state.restoredIds);
  document.querySelector('#district').textContent=`${layout.name} · ${layout.ruleName}`; document.querySelector('#score').textContent=state.score.toLocaleString();
  document.querySelector('#time').textContent=Math.ceil(state.remainingMs/1000); document.querySelector('#wave').innerHTML=`<small>파동</small><b>${state.wave} / 3</b>`;
  const comboPercent=state.combo ? Math.max(5,state.comboRemainingMs/5500*100) : 0;
  document.querySelector('#combo-meter').innerHTML=state.combo>1?`<b>${state.combo} COMBO</b><i style="--combo:${comboPercent}%"></i>`:'';
  const overdrivePercent=state.overdriveRemainingMs/TUNING.overdriveDurationMs*100;
  document.querySelector('#star-meter').innerHTML=state.overdriveRemainingMs?`<b>별빛 질주</b><i class="overdrive-gauge" style="--overdrive:${overdrivePercent}%"></i>`:`${[0,1,2].map(index=>`<i class="star-socket ${index<state.starsCollected?'on':''}">✦</i>`).join('')}`;
  document.querySelector('#progress').innerHTML=layout.residents.map(item=>`<i class="lantern ${restored.has(item.id)?'on':item.wave===state.wave?'ready':''}" title="${item.name}"><span></span></i>`).join('');
  document.querySelector('#status').textContent=state.overdriveRemainingMs?'✦ 별빛 질주 · 이동 속도 30% 증가':state.activeShard?'별조각은 선택 · 주민 구조가 우선':!state.clockStarted&&state.phase==='running'?'첫 터치 전에는 시간이 멈춰요':state.shield?'✦ 보호막 준비':state.upgradeChosen==='wide'?'◉ 넓은 실 적용':`${DIFFICULTIES[state.difficulty].name} · ${layout.ruleName}`;
}

function draw() {
  const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height;
  if(!w||!h)return;
  context.clearRect(0,0,w,h); context.save();
  if(hitPulse)context.translate((Math.random()-.5)*5*hitPulse,(Math.random()-.5)*5*hitPulse);
  const finaleProgress=state.phase==='finale'?(reducedMotion?1:1-state.finaleRemainingMs/2800):0;
  if(sceneImage.complete&&sceneImage.naturalWidth){context.filter=finaleProgress?`grayscale(${.72*(1-finaleProgress)}) saturate(${.55+finaleProgress*.65}) brightness(${.58+finaleProgress*.42})`:'grayscale(.72) saturate(.55) brightness(.58)';context.drawImage(sceneImage,0,0,w,h);context.filter='none';}
  else{const gradient=context.createLinearGradient(0,0,0,h);gradient.addColorStop(0,'#26355f');gradient.addColorStop(1,'#101326');context.fillStyle=gradient;context.fillRect(0,0,w,h);}
  context.fillStyle='rgba(8,13,32,.28)';context.fillRect(0,0,w,h);
  const layout=getLayout(state),restored=layout.residents.filter(item=>state.restoredIds.includes(item.id));
  for(const [index,item] of restored.entries()){const finalePulse=finaleProgress>index/6?Math.min(.1,(finaleProgress-index/6)*.25):0;context.save();context.beginPath();context.arc(item.x*w,item.y*h,Math.min(w,h)*(.23+finalePulse),0,Math.PI*2);context.clip();if(sceneImage.complete&&sceneImage.naturalWidth)context.drawImage(sceneImage,0,0,w,h);context.fillStyle=`rgba(255,194,82,${.13+finaleProgress*.14})`;context.fillRect(0,0,w,h);context.restore();}
  if(restored.length>1){context.beginPath();state.rescueOrder.map(id=>layout.residents.find(item=>item.id===id)).filter(Boolean).forEach((item,index)=>index?context.lineTo(item.x*w,item.y*h):context.moveTo(item.x*w,item.y*h));context.strokeStyle=`rgba(255,218,112,${.62+finaleProgress*.35})`;context.setLineDash(finaleProgress>.7?[]:[3,8]);context.lineWidth=3+finaleProgress*5;context.shadowBlur=10+finaleProgress*15;context.shadowColor='#ffd46d';context.stroke();context.setLineDash([]);}
  if(finaleProgress&&decorImage.complete&&decorImage.naturalWidth){const size=Math.min(w,h)*.42;context.save();context.globalAlpha=.18+finaleProgress*.72;context.drawImage(decorImage,w-size-12,18,size,size);context.restore();}
  getActiveHazards(state).forEach(hazard=>drawHazard(hazard,hazardSample(hazard,state.elapsedMs,state.difficulty),w,h,1-finaleProgress));
  if(state.activeShard)drawStarShard(state.activeShard,w,h);
  getAvailableResidents(state).forEach(item=>drawResident(item,w,h,false));
  restored.forEach(item=>drawResident(item,w,h,true));
  if(state.chargingResidentId){const item=layout.residents.find(resident=>resident.id===state.chargingResidentId),progress=Math.min(1,state.rescueChargeMs/1200);if(item){context.strokeStyle='#fff3a0';context.lineWidth=5;context.beginPath();context.arc(item.x*w,item.y*h,33,-Math.PI/2,-Math.PI/2+Math.PI*2*progress);context.stroke();}}
  if(state.phase==='running'&&state.elapsedMs<4000&&!state.restoredIds.length){const first=getAvailableResidents(state)[0];context.beginPath();context.moveTo(state.player.x*w,state.player.y*h);context.quadraticCurveTo((state.player.x+first.x)*w/2+.07*w,(state.player.y+first.y)*h/2,first.x*w,first.y*h);context.strokeStyle='rgba(159,237,255,.65)';context.setLineDash([7,9]);context.lineWidth=3;context.stroke();context.setLineDash([]);}
  if(trail.length>1){context.lineCap='round';context.lineJoin='round';context.beginPath();trail.forEach((point,index)=>index?context.lineTo(point.x*w,point.y*h):context.moveTo(point.x*w,point.y*h));if(state.overdriveRemainingMs){context.strokeStyle='#ffd75f';context.shadowBlur=25;context.shadowColor='#ffe06a';context.lineWidth=12*state.trailWidth;context.stroke();}context.strokeStyle='#76e8ff';context.shadowBlur=16;context.shadowColor='#5ee9ff';context.lineWidth=7*state.trailWidth;context.stroke();context.strokeStyle='#fff6b3';context.lineWidth=2.2*state.trailWidth;context.stroke();}
  drawParticles(w,h);
  const px=state.player.x*w,py=state.player.y*h;context.shadowBlur=22;context.shadowColor='#fff1a8';context.fillStyle='#fff5b6';context.beginPath();context.arc(px,py,9+state.trailWidth*2,0,Math.PI*2);context.fill();
  if(state.shield){context.strokeStyle='#9ef5ff';context.lineWidth=3;context.beginPath();context.arc(px,py,20+(reducedMotion?0:Math.sin(state.elapsedMs*.008)*2),0,Math.PI*2);context.stroke();}
  context.restore();
}

function drawHazard(hazard,sample,w,h,opacity=1) {
  const radius=sample.radius*w;context.save();context.globalAlpha=opacity*(sample.telegraph?.68:1);context.translate(sample.x*w,sample.y*h);context.shadowBlur=sample.telegraph?12:18;context.shadowColor='#ff426b';context.strokeStyle=sample.telegraph?'#ffb0be':'#ff6a89';context.fillStyle=sample.telegraph?'rgba(76,8,42,.05)':'rgba(76,8,42,.72)';context.lineWidth=sample.telegraph?4:3;if(sample.telegraph)context.setLineDash([8,5]);
  if(hazard.motion==='pulse'){
    context.beginPath();context.arc(0,0,radius,0,Math.PI*2);context.stroke();context.beginPath();context.arc(0,0,radius*.58,0,Math.PI*2);context.stroke();if(!sample.telegraph){context.beginPath();context.arc(0,0,radius*.36,0,Math.PI*2);context.fill();}
  }else if(hazard.motion==='sweep'){
    context.rotate(hazard.axis==='y'?Math.PI/2:0);context.beginPath();context.moveTo(radius*1.35,0);context.lineTo(-radius*.7,-radius*.65);context.lineTo(-radius*.45,0);context.lineTo(-radius*.7,radius*.65);context.closePath();context.stroke();context.fill();context.beginPath();context.moveTo(-radius*.8,0);context.lineTo(-radius*1.8,0);context.stroke();
  }else{
    context.rotate((reducedMotion?hazard.phase||0:state.elapsedMs*.001)+finaleFold(opacity));context.beginPath();for(let index=0;index<10;index++){const angle=index/10*Math.PI*2,radiusStep=radius*(index%2?.42:1);context.lineTo(Math.cos(angle)*radiusStep,Math.sin(angle)*radiusStep);}context.closePath();context.stroke();context.fill();context.beginPath();context.arc(0,0,radius*1.35,0,Math.PI*2);context.stroke();
  }
  context.restore();
}
function finaleFold(opacity){return(1-opacity)*Math.PI*.8;}

function drawStarShard(item,w,h) {
  const x=item.x*w,y=item.y*h,radius=Math.max(24,Math.min(w,h)*.055),life=item.remainingMs/DIFFICULTIES[state.difficulty].starLifeMs;
  context.save();context.translate(x,y);context.shadowBlur=reducedMotion?8:18;context.shadowColor='#ffd85e';context.fillStyle='#ffe47c';context.strokeStyle='#fff3b5';context.lineWidth=3;context.beginPath();for(let index=0;index<10;index++){const angle=-Math.PI/2+index*Math.PI/5,r=index%2?radius*.45:radius;context.lineTo(Math.cos(angle)*r,Math.sin(angle)*r);}context.closePath();context.fill();context.stroke();context.shadowBlur=0;context.strokeStyle='#8eeaff';context.lineWidth=4;context.beginPath();context.arc(0,0,radius+8,-Math.PI/2,-Math.PI/2+Math.PI*2*(reducedMotion?1:life));context.stroke();if(reducedMotion){context.fillStyle='#13213d';context.font='bold 12px sans-serif';context.textAlign='center';context.fillText(`${Math.ceil(item.remainingMs/1000)}초`,0,radius+23);}context.restore();
}

function drawResident(item,w,h,restored) {
  const x=item.x*w,y=item.y*h,size=restored?47:43,image=sprites[item.kind]||sprites.resident;
  context.save();context.translate(x,y);context.beginPath();context.arc(0,0,size/2,0,Math.PI*2);context.clip();context.fillStyle=restored?'#f3c46c':'#263752';context.fillRect(-size/2,-size/2,size,size);if(image.complete&&image.naturalWidth)context.drawImage(image,-size/2,-size/2,size,size);context.restore();
  context.strokeStyle=restored?'#ffd76e':'#8eeaff';context.lineWidth=restored?3:2;context.setLineDash(restored?[]:[5,5]);context.beginPath();context.arc(x,y,size/2+8+(restored||reducedMotion?0:Math.sin(state.elapsedMs*.006)*2),0,Math.PI*2);context.stroke();context.setLineDash([]);context.shadowBlur=restored?16:10;context.shadowColor=restored?'#ffd46b':'#7ddcff';
}

function drawParticles(w,h) {
  for(const particle of particles){const travel=(1-particle.life)*particle.speed,x=(particle.x+Math.cos(particle.angle)*travel)*w,y=(particle.y+Math.sin(particle.angle)*travel)*h;context.globalAlpha=Math.max(0,particle.life);context.fillStyle=particle.type==='shield'?'#a8f4ff':'#ffe17d';context.beginPath();context.arc(x,y,2+particle.life*3,0,Math.PI*2);context.fill();}context.globalAlpha=1;
  for(const ring of rings){const progress=1-ring.life;for(let index=0;index<3;index++){context.globalAlpha=Math.max(0,ring.life-index*.12);context.strokeStyle=['#7be9ff','#fff3c3','#ffd264'][index];context.lineWidth=3-index*.5;context.beginPath();context.arc(ring.x*w,ring.y*h,(20+progress*38+index*7),0,Math.PI*2);context.stroke();}}context.globalAlpha=1;
}

template();loadScene();cancelAnimationFrame(frame);frame=requestAnimationFrame(loop);addEventListener('resize',resize);

// 브라우저 자동 검증은 공개 UI 입력을 우선하며, 이 훅은 시간 종료 같은 결정론적 경계만 빠르게 검사한다.
globalThis.__momentMenders={getState:()=>state,step:ms=>{state=stepRun(state,{dtMs:ms});handleEvents();updateHud();if(state.phase!=='running')renderOverlay();return state;}};
