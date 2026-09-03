import {
  BUILDINGS,WORLD,beginTrace,cancelTrace,createGame,createProfile,endTrace,getAvailableTargets,getChapterProgress,getChapterStage,getFractureWarning,getObjective,getSnapshot,
  loadProfile,moveTrace,saveProfile,startGame,stepGame
} from './game.js';
import {createAudioManager} from './audio.js';

const app=document.querySelector('#app'),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
const SAVE_KEY='moment-menders-chapter-v1',SETTINGS_KEY='moment-menders-settings';
const defaults={music:true,sfx:true,vibration:true};
const readSettings=()=>{try{return{...defaults,...JSON.parse(localStorage.getItem(SETTINGS_KEY))};}catch{return{...defaults};}};
const settings=readSettings(),audio=createAudioManager({musicEnabled:settings.music,sfxEnabled:settings.sfx});
const background=new Image();background.src=`./assets/art/${WORLD.background}`;
const portraits=Object.fromEntries(['pio','nuri','moa','resident-silhouette'].map(name=>{const image=new Image();image.src=`./assets/art/${name}.svg`;return[name,image];}));

function readProfile(){try{return loadProfile(localStorage.getItem(SAVE_KEY),Date.now());}catch{return createProfile();}}
let state=createGame(readProfile(),Date.now()),previous=performance.now(),frame=0,autoLoop=true,lastEventCount=0,saveAccumulator=0,toastUntil=0,restorationBeat={until:0,targetId:null};

const buildingById=id=>BUILDINGS.find(item=>item.id===id);
const routeByTarget=id=>state.routes.find(item=>item.targetId===id);
const portraitFor=id=>id==='bakery'?'nuri':id==='fountain'?'moa':id==='bell'?'resident-silhouette':'pio';

function template(){
  app.innerHTML=`<section class="game-shell">
    <header class="hud">
      <div class="brand"><small>MOMENT MENDERS · CHAPTER 1</small><strong>새벽 긴급 배달</strong><span id="growth-label">진행 0/5</span></div>
      <div class="resource"><i>✦</i><span><b id="sparks">0</b><small>시간빛</small></span></div>
      <div class="automation"><b id="auto-count">0</b><small>자동 길</small></div>
    </header>
    <div class="stage-wrap" id="stage">
      <canvas id="game-canvas" aria-label="세 자동 길을 가르치고 중계 봉인을 이어 새벽 우체국 긴급 배달을 완수하는 성장 게임"></canvas>
      <div class="objective" id="objective"><em>최종 목표 · 우체국 긴급 배달</em><b></b><span></span></div>
      <div class="toast" id="toast"></div>
      <div class="story" id="story"><img alt="주민 반응"><span></span></div>
      <div class="overlay" id="overlay"></div>
    </div>
    <footer>
      <div class="growth-track"><span id="growth-nodes"><i>1</i><i>2</i><i>3</i><i>4</i><i>5</i></span><b id="growth-fill"></b></div>
      <div class="footer-row"><span id="hint">● 시계심장에서 시작해 건물까지 한 번에 그으세요</span><button id="music" aria-label="음악 켜기 또는 끄기">${settings.music?'♫':'♩'}</button><button id="sound" aria-label="효과음 켜기 또는 끄기">${settings.sfx?'🔊':'🔇'}</button><button id="reset" aria-label="시장 새로 시작">↺</button></div>
    </footer>
  </section>`;
  document.querySelector('#game-canvas').replaceWith(canvas);canvas.id='game-canvas';wireInput();wireButtons();resize();renderOverlay();updateHud();draw();frame=requestAnimationFrame(loop);
}

function persist(){try{localStorage.setItem(SAVE_KEY,saveProfile(state,Date.now()));}catch{}}

function wireInput(){
  const getPoint=event=>{const box=canvas.getBoundingClientRect();return{x:(event.clientX-box.left)/box.width,y:(event.clientY-box.top)/box.height};};
  canvas.onpointerdown=event=>{if(state.phase!=='playing')return;event.preventDefault();void audio.unlock();canvas.setPointerCapture?.(event.pointerId);state=beginTrace(state,getPoint(event));handleEvents();draw();};
  canvas.onpointermove=event=>{if(state.phase==='playing'&&state.trace){state=moveTrace(state,getPoint(event));draw();}};
  canvas.onpointerup=event=>{if(!state.trace)return;state=moveTrace(state,getPoint(event));state=endTrace(state);handleEvents();persist();updateHud();draw();};
  canvas.onpointercancel=()=>{state=cancelTrace(state);draw();};canvas.onlostpointercapture=canvas.onpointercancel;
}

function wireButtons(){
  document.querySelector('#music').onclick=()=>toggle('music','♫','♩');document.querySelector('#sound').onclick=()=>toggle('sfx','🔊','🔇');
  document.querySelector('#reset').onclick=()=>showReset();
}

function toggle(key,on,off){settings[key]=!settings[key];audio.setEnabled({musicEnabled:settings.music,sfxEnabled:settings.sfx});localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));document.querySelector(key==='music'?'#music':'#sound').textContent=settings[key]?on:off;}

function renderOverlay(){
  const overlay=document.querySelector('#overlay');
  if(state.phase==='complete'){renderClearOverlay(overlay);return;}
  if(state.phase!=='title'){overlay.innerHTML='';return;}
  const returning=state.routes.length>0,offline=state.offlineEarnings?`<div class="offline"><b>주민들이 ${state.offlineSeconds}초 동안 길을 지켰어요</b><span>자동 운행으로 시간빛 +${state.offlineEarnings}</span></div>`:'';
  const progress=getChapterProgress(state);
  overlay.innerHTML=`<div class="panel"><span class="eyebrow">CHAPTER 1 · DAWN DELIVERY</span><h1>${returning?'긴급 배달을 이어서':'새벽이 오기 전<br>우체국을 깨워 주세요'}</h1><div class="chapter-goal"><b>이번 장의 끝</b><span>${WORLD.chapter.goal}</span><strong>${progress.completedSteps}/5 단계</strong></div><p>길을 설계하고, 기억점을 따라 주민에게 가르치세요. 세 자동 길의 봉인을 한 획으로 잇는 순간 1장이 끝납니다.</p>${offline}<div class="promise"><span><i>1</i><b>길 설계</b><small>빠른 길과 나비 우회 선택</small></span><span><i>2</i><b>자동화·위기</b><small>주문과 균열을 함께 처리</small></span><span><i>3</i><b>최종 배달</b><small>봉인 3개를 이어 우체국으로</small></span></div><button class="primary" id="start">${state.chapter.completed?'1장 결과 보기':returning?'긴급 배달 계속하기':'1장 시작하기'}</button><small>완료 조건: 달빵집 → 성장 선택 → 러시 → 세 자동 길 → 우체국</small></div>`;
  overlay.querySelector('#start').onclick=()=>{void audio.unlock();audio.setScene('lantern-market');state=startGame(state);lastEventCount=state.events.length-1;if(state.phase==='complete'){renderOverlay();return;}overlay.innerHTML='';flash('1/5 달빵집 길부터 설계하세요','guide');showStory('pio','피오: 누리가 모아에게 쓴 생일 초대장이에요. 새벽 첫차 전에 보내요!');updateHud();};
}

function renderClearOverlay(overlay){
  const choice=state.chapter.choice==='bell'?'종탑 · 모든 주문 25% 가속':'달빛 분수 · 첫 균열 자동 방어',badgeNames={'market-mender':'야시장 수선사','bell-runner':'종빛 배달단','moon-guardian':'달빛 수호단','butterfly-keeper':'시간나비 친구'};
  overlay.innerHTML=`<div class="panel clear-panel"><span class="eyebrow">CHAPTER CLEAR</span><h1>1장 완료<br>모아의 초대장 출발!</h1><p>누리가 쓴 생일 초대장이 새벽 첫차에 올랐습니다. 역전에서 기다리는 모아에게, 당신이 가르친 세 길의 빛이 함께 갑니다.</p><div class="clear-stats"><span><b>3</b><small>가르친 자동 길</small></span><span><b>${state.chapter.rushOrders}</b><small>준비한 주문</small></span><span><b>${state.chapter.totalMotes}</b><small>시간나비</small></span></div><div class="choice-recap"><b>내가 먼저 고른 성장</b><span>${choice}</span></div><div class="badge-list">${state.chapter.badges.map(id=>`<span>✦ ${badgeNames[id]||id}</span>`).join('')}</div><div class="next-chapter"><b>초대장이 도착한 뒤</b><span>${WORLD.chapter.next}</span></div><button class="primary" id="view-market">완성한 야시장 보기</button><button id="replay">1장 다시 하기</button></div>`;
  overlay.querySelector('#view-market').onclick=()=>{overlay.innerHTML='';};overlay.querySelector('#replay').onclick=()=>restartChapter();
}

function restartChapter(){localStorage.removeItem(SAVE_KEY);state=createGame(createProfile(),Date.now());lastEventCount=0;renderOverlay();updateHud();draw();}

function showReset(){
  const overlay=document.querySelector('#overlay');overlay.innerHTML=`<div class="panel compact"><h2>시장을 처음부터 키울까요?</h2><p>지금 만든 경로와 시간빛이 초기화됩니다.</p><div class="actions"><button id="cancel-reset">계속하기</button><button class="danger-button" id="confirm-reset">새로 시작</button></div></div>`;
  overlay.querySelector('#cancel-reset').onclick=()=>{renderOverlay();};overlay.querySelector('#confirm-reset').onclick=()=>restartChapter();
}

const eventCopy={
  trace_wrong_start:['시계심장에서 실을 잡아 주세요','warning'],trace_failed:['목표 경로를 다시 확인해 주세요','warning'],
  route_designed:['길 설계 완료 · 이제 기억점 3개를 따라 확인하세요','success'],training_confirmed:['확인 운행 성공 · 주민이 길을 배웠어요','success'],route_automated:['자동 길 완성 · 주민이 같은 궤적을 달립니다!','automation'],express_delivery:['직접 긴급 운행 · 편지 주문 즉시 처리','success'],
  mote_collected:['시간나비 회수 · 굽은 길의 보너스 시간빛!','success'],
  auto_delivery:['자동 주문 처리 · 편지 준비 진행','auto'],rush_started:['야시장 주문 시작 · 길을 가르치며 초대장을 준비해요','upgrade'],rush_milestone:['야시장 등불과 초대장이 한 단계 준비됐어요','automation'],route_broken:['길 하나가 잠시 쉬어요 · 빛은 잃지 않아요','warning'],route_repaired:['실을 돌봤어요 · 주민과 등불이 다시 움직여요','success'],
  fracture_blocked:['달빛 분수가 균열을 자동 방어했어요','shield'],upgrade_unlocked:['선택한 성장 효과가 러시에 적용됩니다','upgrade'],relay_ready:['세 중계 봉인 점등 · 우체국 준비 완료!','finale'],final_delivery:['긴급 편지가 새벽으로 출발합니다!','finale'],chapter_completed:['1장 완료 · 새벽 긴급 배달 성공!','finale']
};

function handleEvents(){
  const events=state.events.slice(lastEventCount);lastEventCount=state.events.length;
  for(const item of events){
    audio.playDistrictEvent?.(item.type,{...item,district:'market'});
    let copy=eventCopy[item.type];if(item.type==='express_delivery')copy=[`직접 운행 · 주문 +${item.rushAmount||1}`,'success'];if(item.type==='trace_failed'&&item.reason==='training')copy=['기억점 3개를 모두 지나 처음 설계한 길을 따라가세요','warning'];if(item.type==='trace_failed'&&item.reason==='final_seals')copy=[`중계 봉인 ${item.missing.length}개가 남았습니다`,'warning'];if(copy&&(item.type!=='auto_delivery'||performance.now()>toastUntil))flash(copy[0],copy[1]);
    if(['route_designed','training_confirmed','route_automated','rush_started','rush_milestone','route_broken','route_repaired','fracture_blocked','upgrade_unlocked','relay_ready','chapter_completed'].includes(item.type))react(item);
    if(['route_automated','rush_started','route_broken','route_repaired','upgrade_unlocked','relay_ready','chapter_completed'].includes(item.type))navigator.vibrate?.(settings.vibration?[20,35,20]:0);
    if(['route_repaired','fracture_blocked'].includes(item.type))restorationBeat={until:performance.now()+1800,targetId:item.targetId};if(item.type==='chapter_completed'){persist();setTimeout(()=>renderOverlay(),700);}
  }
  updateHud();
}

function react(item){
  const building=buildingById(item.targetId),name=building?.name||'시장';
  if(item.type==='route_designed')showStory(portraitFor(item.targetId),`${building?.resident||'주민'}: 좋아요! 빛나는 기억점을 따라 한 번만 가르쳐 주세요.`);
  if(item.type==='training_confirmed')showStory(portraitFor(item.targetId),`${building?.resident||'주민'}: 기억점 세 곳을 모두 배웠어요!`);
  if(item.type==='route_automated')showStory(portraitFor(item.targetId),`${building.resident}: 이제 이 길은 제가 달릴게요. 다음 건물을 부탁해요!`);
  if(item.type==='rush_started')showStory('pio','피오: 주문을 나르는 동안 초대장도 준비해요. 새 길을 가르쳐도 좋아요!');
  if(item.type==='rush_milestone'&&item.step===1)showStory('nuri','누리: 달빵 향을 편지에 담았어요. 모아가 금방 알아볼 거예요.');
  if(item.type==='rush_milestone'&&item.step===2)showStory('resident-silhouette','종지기: 새벽 첫차 시간에 맞춰 종빛 도장을 찍었어요.');
  if(item.type==='rush_milestone'&&item.step===3)showStory('pio','피오: 초대장 준비 완료! 이제 세 길의 봉인만 모으면 돼요.');
  if(item.type==='route_broken')showStory('pio','피오: 이 길만 잠시 쉬고 있어요. 잃는 건 없으니 천천히 실을 붙들어 주세요.');
  if(item.type==='route_repaired')showStory('pio','피오: 고마워요! 주민과 등불이 다시 따뜻하게 움직여요.');
  if(item.type==='upgrade_unlocked')showStory(portraitFor(item.targetId),item.upgrade==='speed'?'종지기: 종소리에 맞춰 모든 주민이 더 빨리 달려요!':'모아: 달빛 물결이 경로마다 첫 균열을 감싸요!');
  if(item.type==='fracture_blocked')showStory('moa','모아: 물결 매듭이 한 번은 스스로 길을 지켜 줄 거예요.');
  if(item.type==='relay_ready')showStory('nuri','누리: 세 길의 봉인이 켜졌어요. 모두 이어 우체국으로 보내요!');
  if(item.type==='chapter_completed')showStory('pio','피오: 첫 편지가 출발했어요. 새벽 긴급 배달 성공이에요!');
}

function flash(text,kind='guide'){const toast=document.querySelector('#toast');toast.textContent=text;toast.className=`toast show ${kind}`;toastUntil=performance.now()+1700;setTimeout(()=>{if(performance.now()>=toastUntil)toast.className='toast';},1750);}
function showStory(portrait,text){const story=document.querySelector('#story');story.querySelector('img').src=`./assets/art/${portrait}.svg`;story.querySelector('span').textContent=text;story.classList.add('show');setTimeout(()=>story.classList.remove('show'),3200);}

function updateHud(){
  const objective=getObjective(state),automated=state.routes.filter(route=>route.automated).length,progress=getChapterProgress(state);
  document.querySelector('#sparks').textContent=Math.floor(state.sparks);document.querySelector('#auto-count').textContent=automated;document.querySelector('#growth-label').textContent=`1장 진행 ${progress.completedSteps}/5`;
  document.querySelector('#growth-fill').style.width=`${progress.completedSteps/5*100}%`;[...document.querySelectorAll('#growth-nodes i')].forEach((node,index)=>node.classList.toggle('lit',index<progress.completedSteps));
  const box=document.querySelector('#objective'),letterStep=Math.floor(state.chapter.rushOrders/2);box.querySelector('em').textContent=getChapterStage(state)===3?`모아의 생일 초대장 · 준비 ${letterStep}/3`:'최종 목표 · 모아의 생일 초대장을 우체국으로';box.querySelector('b').textContent=objective.title;box.querySelector('span').textContent=objective.detail;box.classList.toggle('danger',Boolean(objective.danger));
  box.classList.toggle('warning',Boolean(objective.warning));
  document.querySelector('#hint').textContent=objective.danger?'X를 지나 끊긴 건물까지 다시 그으세요':objective.warning?'⚠ 현재 운행을 마칠지 수선을 준비할지 선택하세요':objective.training?'◆ 빛나는 기억점 1→2→3을 따라 확인 운행':objective.final?'★ 봉인 3개를 모두 지나 우체국까지 한 획':'● 시계심장에서 현재 목표까지 한 번에 그으세요';
}

function resize(){const box=canvas.parentElement?.getBoundingClientRect();if(!box)return;const ratio=Math.min(2,devicePixelRatio||1);canvas.width=Math.round(box.width*ratio);canvas.height=Math.round(box.height*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);draw();}

function loop(now){
  const dt=Math.min(80,Math.max(0,now-previous));previous=now;if(state.phase==='playing'){state=stepGame(state,dt);handleEvents();saveAccumulator+=dt;if(saveAccumulator>=1000){saveAccumulator=0;persist();}}draw();if(autoLoop)frame=requestAnimationFrame(loop);
}

function path(points,w,h){ctx.beginPath();points.forEach((p,index)=>index?ctx.lineTo(p.x*w,p.y*h):ctx.moveTo(p.x*w,p.y*h));}
function label(text,x,y,color='#fff'){ctx.font='800 11px Moment,sans-serif';ctx.textAlign='center';const width=Math.max(48,ctx.measureText(text).width+14);ctx.fillStyle='rgba(6,14,29,.9)';ctx.fillRect(x-width/2,y-13,width,20);ctx.fillStyle=color;ctx.fillText(text,x,y+2);}

function draw(){
  const box=canvas.getBoundingClientRect(),w=box.width,h=box.height;if(!w||!h)return;ctx.clearRect(0,0,w,h);drawBackground(w,h);drawRushMilestones(w,h);drawRoutes(w,h);drawMotes(w,h);drawTrainingMarkers(w,h);drawFinalSeals(w,h);drawBuildings(w,h);drawCouriers(w,h);drawRestorationBeat(w,h);drawTrace(w,h);
}

function drawBackground(w,h){
  const level=state.routes.filter(route=>route.automated).length;if(background.complete&&background.naturalWidth){ctx.filter=`saturate(${.55+level*.16}) brightness(${.48+level*.1})`;ctx.drawImage(background,0,0,w,h);ctx.filter='none';}else{const gradient=ctx.createLinearGradient(0,0,0,h);gradient.addColorStop(0,'#334362');gradient.addColorStop(1,'#101427');ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);}ctx.fillStyle=`rgba(7,10,25,${.46-level*.1})`;ctx.fillRect(0,0,w,h);
  if(level){ctx.globalAlpha=.16+level*.07;for(let index=0;index<12+level*5;index++){const x=(index*83+state.elapsedMs*.015)%w,y=(index*137)%h;ctx.fillStyle=index%2?'#ffe28a':'#8beee5';ctx.beginPath();ctx.arc(x,y,1.5+(index%3),0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;}
}

function drawRushMilestones(w,h){
  const lit=Math.floor(state.chapter.rushOrders/2),spots=[{x:.10,y:.34,color:'#ffd27a'},{x:.88,y:.67,color:'#ffb878'},{x:.63,y:.30,color:'#fff0a0'}];for(let index=0;index<lit;index++){const spot=spots[index],x=spot.x*w,y=spot.y*h,glow=ctx.createRadialGradient(x,y,2,x,y,42);glow.addColorStop(0,`${spot.color}cc`);glow.addColorStop(1,'rgba(255,210,110,0)');ctx.fillStyle=glow;ctx.beginPath();ctx.arc(x,y,42,0,Math.PI*2);ctx.fill();ctx.fillStyle=spot.color;ctx.strokeStyle='#fff0bc';ctx.lineWidth=2;ctx.fillRect(x-7,y-9,14,17);ctx.strokeRect(x-7,y-9,14,17);ctx.beginPath();ctx.moveTo(x-5,y-9);ctx.lineTo(x,y-15);ctx.lineTo(x+5,y-9);ctx.stroke();}}

function drawRestorationBeat(w,h){
  if(performance.now()>=restorationBeat.until)return;const building=buildingById(restorationBeat.targetId);if(!building)return;const ratio=1-(restorationBeat.until-performance.now())/1800,x=building.x*w,y=building.y*h,radius=32+ratio*85;ctx.save();ctx.globalAlpha=1-ratio;ctx.strokeStyle='#fff1a0';ctx.lineWidth=7*(1-ratio)+2;ctx.shadowBlur=22;ctx.shadowColor='#ffe083';ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.stroke();for(let index=0;index<8;index++){const angle=index*Math.PI/4+ratio,px=x+Math.cos(angle)*radius*.72,py=y+Math.sin(angle)*radius*.72;ctx.fillStyle=index%2?'#8ff0d0':'#ffe083';ctx.beginPath();ctx.arc(px,py,4*(1-ratio)+1,0,Math.PI*2);ctx.fill();}ctx.restore();}

function drawRoutes(w,h){
  const warning=getFractureWarning(state);
  for(const route of state.routes){const warned=warning?.targetId===route.targetId;ctx.save();path(route.points,w,h);ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=route.broken?'rgba(255,91,124,.35)':warned?'rgba(255,177,78,.38)':route.automated?'rgba(105,244,208,.26)':'rgba(255,214,105,.22)';ctx.lineWidth=18;ctx.stroke();path(route.points,w,h);ctx.strokeStyle=route.broken?'#ff6684':warned?'#ffb14e':route.automated?'#91f3d4':'#ffe17c';ctx.lineWidth=route.automated?5:4;if(route.broken||warned)ctx.setLineDash([10,9]);ctx.shadowBlur=route.automated?16:8;ctx.shadowColor=ctx.strokeStyle;ctx.stroke();ctx.setLineDash([]);ctx.shadowBlur=0;
    if(route.broken){const x=route.broken.point.x*w,y=route.broken.point.y*h;ctx.strokeStyle='#ff8b9f';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(x-17,y-17);ctx.lineTo(x+17,y+17);ctx.moveTo(x+17,y-17);ctx.lineTo(x-17,y+17);ctx.stroke();label('길을 붙들어 주세요',x,y-25,'#ffd0d8');}
    if(warned){const middle=route.points[Math.floor(route.points.length*.58)];label(`실이 느슨해져요 ${Math.ceil(warning.remainingMs/1000)}초`,middle.x*w,middle.y*h-25,'#ffe0ad');}
    ctx.restore();}
}

function drawMotes(w,h){const objective=getObjective(state);if(objective.training||objective.final)return;for(const [index,mote] of state.motes.entries()){const x=mote.x*w,y=mote.y*h,pulse=1+Math.sin(state.elapsedMs*.006+index)*.18;ctx.save();ctx.translate(x,y);ctx.scale(pulse,pulse);ctx.shadowBlur=18;ctx.shadowColor='#fff09a';ctx.fillStyle='#fff3a8';ctx.beginPath();ctx.ellipse(-6,0,7,4,-.5,0,Math.PI*2);ctx.ellipse(6,0,7,4,.5,0,Math.PI*2);ctx.fill();ctx.fillStyle='#8ff0d0';ctx.beginPath();ctx.arc(0,0,3,0,Math.PI*2);ctx.fill();ctx.restore();label('+1',x,y-15,'#fff2a0');}}

function drawTrainingMarkers(w,h){for(const marker of getSnapshot(state).trainingMarkers){const x=marker.x*w,y=marker.y*h,pulse=13+Math.sin(state.elapsedMs*.009+marker.index)*3;ctx.save();ctx.shadowBlur=18;ctx.shadowColor='#fff3a0';ctx.fillStyle='#192744';ctx.strokeStyle='#fff1a0';ctx.lineWidth=4;ctx.beginPath();ctx.arc(x,y,pulse,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='#fff7c2';ctx.font='900 13px Moment,sans-serif';ctx.textAlign='center';ctx.fillText(String(marker.index+1),x,y+5);ctx.restore();}}

function drawFinalSeals(w,h){for(const [index,seal] of getSnapshot(state).finalSeals.entries()){const x=seal.x*w,y=seal.y*h,pulse=18+Math.sin(state.elapsedMs*.008+index)*3;ctx.save();ctx.shadowBlur=24;ctx.shadowColor=index===0?'#ffd27d':index===1?'#fff1a0':'#8feeff';ctx.fillStyle='rgba(20,34,60,.9)';ctx.strokeStyle=ctx.shadowColor;ctx.lineWidth=5;ctx.beginPath();ctx.arc(x,y,pulse,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='#fff';ctx.font='900 14px Moment,sans-serif';ctx.textAlign='center';ctx.fillText(String(index+1),x,y+5);ctx.restore();label(seal.name,x,y-28,index===2?'#aaf4ff':'#fff0a0');}}

function drawBuildings(w,h){
  const available=getAvailableTargets(state),time=state.elapsedMs/1000,snapshot=getSnapshot(state),chapterStage=getChapterStage(state);
  for(const building of BUILDINGS){const x=building.x*w,y=building.y*h,route=routeByTarget(building.id),target=available.find(item=>item.id===building.id),restored=route?.automated,learning=route&&!restored,locked=building.id!=='heart'&&!target,pulse=1+Math.sin(time*4+building.x*7)*.04;ctx.save();ctx.translate(x,y);ctx.scale(pulse,pulse);ctx.globalAlpha=locked?.32:1;
    if(building.kind==='heart')drawHeart(0,0);else if(building.kind==='bakery')drawBakery(0,0,restored);else if(building.kind==='bell')drawBell(0,0,restored);else if(building.kind==='fountain')drawFountain(0,0,restored);else drawPost(0,0);ctx.restore();ctx.globalAlpha=1;
    if(building.id==='heart'){label('여기서 시작',x,y+48,'#fff0a0');continue;}
    const required=building.manualRequired,seconds=route?((snapshot.routeIntervals[building.id]||0)/1000).toFixed(1):0,effect=building.kind==='bell'?' · 특급+2·직접돌봄':building.kind==='fountain'?' · +1·자동보호':'',status=building.future?(chapterStage===5?'최종 목표 · 봉인 3개':state.chapter.completed?'1장 배달 완료':'최종 목표 · 5단계'):locked?'아직 잠김':route?.broken?'길을 돌봐 주세요':restored?`자동 ${seconds}초${effect}`:learning?route.manualRuns===1?'기억점 확인 필요':`길 설계 ${route.manualRuns}/${required}`:building.id==='bakery'?'무료 · 첫 설계':`빛 ${target.cost}${effect}`;label(building.name,x,y+45,restored?'#9bf0cf':building.future&&chapterStage>=5?'#ffe17b':locked?'#8da0b5':'#ffe17b');label(status,x,y+64,route?.broken?'#ffd0d8':restored?'#9bf0cf':target&&!target.affordable?'#ffb078':'#dce8ef');
    if(target&&!route){ctx.strokeStyle=target.affordable?'#ffe27c':'#8a7280';ctx.lineWidth=3;ctx.setLineDash([7,6]);ctx.beginPath();ctx.arc(x,y,43+Math.sin(time*4)*3,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);}
    if(restored&&portraits[portraitFor(building.id)]?.complete)ctx.drawImage(portraits[portraitFor(building.id)],x+23,y-16,28,28);
  }
}

function drawHeart(x,y){ctx.shadowBlur=22;ctx.shadowColor='#ffe27c';ctx.fillStyle='#fff0a0';ctx.strokeStyle='#fff8d0';ctx.lineWidth=4;ctx.beginPath();ctx.arc(x,y,25,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='#7d5a35';ctx.beginPath();ctx.arc(x,y,13,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#fff0a0';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-9);ctx.moveTo(x,y);ctx.lineTo(x+8,y+4);ctx.stroke();ctx.shadowBlur=0;}
function drawBakery(x,y,on){ctx.fillStyle=on?'#ffd789':'#34455a';ctx.strokeStyle=on?'#fff0b0':'#8394a5';ctx.lineWidth=3;ctx.fillRect(x-28,y-18,56,38);ctx.strokeRect(x-28,y-18,56,38);ctx.fillStyle=on?'#ff9b72':'#526174';ctx.beginPath();ctx.moveTo(x-35,y-18);ctx.lineTo(x,y-43);ctx.lineTo(x+35,y-18);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle=on?'#fff3b0':'#647386';ctx.beginPath();ctx.arc(x,y+4,11,Math.PI,0);ctx.fill();}
function drawBell(x,y,on){ctx.fillStyle=on?'#ffe384':'#3c4b61';ctx.strokeStyle=on?'#fff3b6':'#7f91a5';ctx.lineWidth=3;ctx.fillRect(x-21,y-27,42,48);ctx.strokeRect(x-21,y-27,42,48);ctx.beginPath();ctx.moveTo(x-28,y-27);ctx.lineTo(x,y-50);ctx.lineTo(x+28,y-27);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle=on?'#b16c46':'#59677a';ctx.beginPath();ctx.arc(x,y-8,10,Math.PI,0);ctx.fill();ctx.fillRect(x-2,y-8,4,13);}
function drawFountain(x,y,on){ctx.fillStyle=on?'rgba(121,232,255,.75)':'rgba(62,78,98,.8)';ctx.strokeStyle=on?'#9cf3ff':'#8394a8';ctx.lineWidth=4;ctx.beginPath();ctx.ellipse(x,y+10,34,15,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(x,y+4);ctx.quadraticCurveTo(x-20,y-20,x,y-36);ctx.quadraticCurveTo(x+20,y-20,x,y+4);ctx.fill();ctx.stroke();}
function drawPost(x,y){const ready=getChapterStage(state)>=5;ctx.fillStyle=ready?'#745d82':'#27364b';ctx.strokeStyle=ready?'#ffe08a':'#718197';ctx.lineWidth=3;ctx.fillRect(x-25,y-22,50,43);ctx.strokeRect(x-25,y-22,50,43);ctx.beginPath();ctx.moveTo(x-31,y-22);ctx.lineTo(x,y-43);ctx.lineTo(x+31,y-22);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle=ready?'#fff1b1':'#657589';ctx.fillRect(x-13,y-12,26,18);ctx.strokeRect(x-13,y-12,26,18);ctx.beginPath();ctx.moveTo(x-13,y-12);ctx.lineTo(x,y);ctx.lineTo(x+13,y-12);ctx.stroke();}

function drawCouriers(w,h){const snapshot=getSnapshot(state);for(const courier of snapshot.couriers){const x=courier.x*w,y=courier.y*h;ctx.shadowBlur=16;ctx.shadowColor='#9bf0d0';ctx.fillStyle='#eaffb4';ctx.strokeStyle='#7be9cf';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.shadowBlur=0;ctx.fillStyle='#183047';ctx.beginPath();ctx.arc(x-3,y-2,1.5,0,Math.PI*2);ctx.arc(x+3,y-2,1.5,0,Math.PI*2);ctx.fill();}}
function drawTrace(w,h){if(!state.trace)return;path(state.trace.points,w,h);ctx.strokeStyle='#fff7c2';ctx.lineWidth=6;ctx.lineCap='round';ctx.lineJoin='round';ctx.shadowBlur=20;ctx.shadowColor='#ffe06b';ctx.stroke();ctx.shadowBlur=0;const end=state.trace.points.at(-1);ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(end.x*w,end.y*h,11,0,Math.PI*2);ctx.stroke();}

template();addEventListener('resize',resize);addEventListener('beforeunload',persist);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){state=cancelTrace(state);persist();}});
globalThis.__momentMenders={
  getState:()=>state,getSnapshot:()=>getSnapshot(state),getObjective:()=>getObjective(state),getTargets:()=>getAvailableTargets(state),
  pause:()=>{autoLoop=false;cancelAnimationFrame(frame);return state;},step:ms=>{state=stepGame(state,ms);handleEvents();updateHud();draw();return state;},start:()=>{state=startGame(state);renderOverlay();return state;},reset:()=>{state=createGame(createProfile(),Date.now());return state;}
};
