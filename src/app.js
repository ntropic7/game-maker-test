import {
  SCENES,createProfile,loadProfile,saveProfile,createGameForProfile,getScene,getVisibleAnchors,getOutcome,
  startScene,commitAnchor,advanceGame,restartScene,goToNextScene,recordResultProfile
} from './game.js';
import {createAudioManager} from './audio.js';

const app=document.querySelector('#app'),canvas=document.createElement('canvas'),context=canvas.getContext('2d');
const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
const defaults={music:true,sfx:true,vibration:true};
const readJson=(key,fallback)=>{try{return{...fallback,...JSON.parse(localStorage.getItem(key))};}catch{return{...fallback};}};
const store=(key,value)=>{try{localStorage.setItem(key,value);return true;}catch{return false;}};
const settings=readJson('moment-menders-settings',defaults),audio=createAudioManager({musicEnabled:settings.music,sfxEnabled:settings.sfx});
const spritePaths={pio:'pio.svg',nuri:'nuri.svg',moa:'moa.svg'};
const sprites=Object.fromEntries(Object.entries(spritePaths).map(([id,file])=>{const image=new Image();image.src=`./assets/art/${file}`;return[id,image];}));
const nodeColors={spiral:'#8feaff',lantern:'#ffd76f',cart:'#ff9b75',gate:'#73d9ff',bell:'#ffe58d',bridge:'#d7b99a',kite:'#bca4ff',oven:'#ff9e70'};
const glyphs={spiral:'✦',lantern:'◈',cart:'▣',gate:'≋',bell:'◉',bridge:'⌒',kite:'◇',oven:'▤'};

function readProfile(){try{return loadProfile(localStorage.getItem('moment-menders-profile'));}catch{return createProfile();}}
let profile=readProfile(),state=createGameForProfile(profile),sceneImage=new Image(),decorImage=new Image();
let dragging=false,pointer={x:0,y:0},hoveredId=null,phaseTimer=0,lastNow=performance.now(),animationFrame=0,burst=[];

function template(){
  app.innerHTML=`<section class="game-shell">
    <header class="scene-head"><div class="scene-title"><small id="chapter">시간의 갈림길</small><strong id="scene-name"></strong></div><div class="head-actions"><span class="album-chip"><b id="album-count">0 / 9</b><small>순간 앨범</small></span><button class="icon-button" id="music" aria-label="음악 켜기 또는 끄기">${settings.music?'♫':'♩'}</button><button class="icon-button" id="sound" aria-label="효과음 켜기 또는 끄기">${settings.sfx?'🔊':'🔇'}</button></div></header>
    <div class="stage-wrap"><canvas class="game-canvas" aria-label="시간 매듭에서 원인 노드까지 한 획을 그어 장면을 바꾸는 게임"></canvas><div class="chapter-ribbon" id="ribbon"></div><div class="story-bubble" id="story"><img alt=""><div><b></b><span></span></div></div><div class="overlay" id="overlay"></div></div>
    <footer class="control-deck"><p class="instruction" id="instruction"></p><div class="choice-list" id="choice-list" aria-label="대체 연결 조작"></div></footer>
  </section>`;
  document.querySelector('.game-canvas').replaceWith(canvas);canvas.className='game-canvas';canvas.id='game-canvas';
  wireInput();wireSettings();resize();loadScene();renderOverlay();updateUi();
}

function loadScene(){
  const scene=getScene(state);sceneImage=new Image();sceneImage.src=`./assets/art/${scene.background}`;sceneImage.onload=draw;
  const decor={"lantern-market":'birthday-confetti.svg',"moon-fountain":'fountain-sparkle.svg',"wind-alley":'alley-wind.svg'}[scene.id];
  decorImage=new Image();decorImage.src=`./assets/decor/${decor}`;decorImage.onload=draw;audio.setScene(scene.id,state.leadAnchorId);
}

function wireSettings(){
  document.querySelector('#music').onclick=()=>{settings.music=!settings.music;audio.setEnabled({musicEnabled:settings.music,sfxEnabled:settings.sfx});store('moment-menders-settings',JSON.stringify(settings));document.querySelector('#music').textContent=settings.music?'♫':'♩';};
  document.querySelector('#sound').onclick=()=>{settings.sfx=!settings.sfx;audio.setEnabled({musicEnabled:settings.music,sfxEnabled:settings.sfx});store('moment-menders-settings',JSON.stringify(settings));document.querySelector('#sound').textContent=settings.sfx?'🔊':'🔇';};
}

function wireInput(){
  const point=event=>{const rect=canvas.getBoundingClientRect();return{x:(event.clientX-rect.left)/rect.width,y:(event.clientY-rect.top)/rect.height};};
  canvas.onpointerdown=event=>{
    if(state.phase!=='choosing')return;const next=point(event),origin=threadOrigin();
    if(distance(next,origin)>.15)return;
    event.preventDefault();void audio.unlock();audio.playSceneEvent('thread_start');dragging=true;pointer=next;hoveredId=null;canvas.setPointerCapture?.(event.pointerId);draw();
  };
  canvas.onpointermove=event=>{if(!dragging)return;pointer=point(event);hoveredId=nearestAnchor(pointer)?.id||null;draw();};
  const release=()=>{
    if(!dragging)return;dragging=false;const chosen=hoveredId;hoveredId=null;
    if(chosen)chooseAnchor(chosen);else audio.playSceneEvent('thread_cancel');draw();
  };
  canvas.onpointerup=release;canvas.onpointercancel=release;canvas.onlostpointercapture=release;
  addEventListener('blur',release);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')release();});
}

function chooseAnchor(anchorId){
  if(state.phase!=='choosing')return;const before=state;state=commitAnchor(state,anchorId);if(state===before)return;
  audio.playSceneEvent('anchor_committed',{anchorId});navigator.vibrate?.(settings.vibration?[18,22,32]:0);phaseTimer=state.reactionStep===1?1150:900;
  const anchor=getScene(state).anchors.find(item=>item.id===anchorId);burst.push({x:state.anchorPositions[anchorId].x,y:state.anchorPositions[anchorId].y,life:1,color:nodeColors[anchor.shape]});
  updateUi();
}

function nearestAnchor(point){
  let nearest=null,best=.13;for(const anchor of getVisibleAnchors(state)){const gap=distance(point,anchor);if(gap<best){best=gap;nearest=anchor;}}
  return nearest;
}
function distance(a,b){return Math.hypot(a.x-b.x,a.y-b.y);}
function threadOrigin(){
  const scene=getScene(state);if(!state.selectedAnchorIds.length)return scene.knot;
  const id=state.selectedAnchorIds.at(-1);return state.anchorPositions[id]||scene.knot;
}

function resize(){const rect=canvas.parentElement?.getBoundingClientRect();if(!rect)return;const ratio=Math.min(2,devicePixelRatio||1);canvas.width=Math.round(rect.width*ratio);canvas.height=Math.round(rect.height*ratio);context.setTransform(ratio,0,0,ratio,0,0);draw();}

function loop(now){
  const dt=Math.min(80,now-lastNow);lastNow=now;
  burst.forEach(item=>item.life-=dt/700);burst=burst.filter(item=>item.life>0);
  if((state.phase==='reacting'||state.phase==='finale')&&phaseTimer>0){
    phaseTimer-=dt;if(phaseTimer<=0){const before=state.phase;state=advanceGame(state);if(before==='reacting'&&state.phase==='choosing')audio.playSceneEvent('scene_shift');if(state.phase==='finale'){const outcome=getOutcome(state);audio.playSceneEvent('finale',{leadId:outcome?.leadAnchorId});phaseTimer=3000;}if(state.phase==='result'){profile=recordResultProfile(profile,state);store('moment-menders-profile',saveProfile(profile));renderOverlay();}updateUi();}
  }
  draw();animationFrame=requestAnimationFrame(loop);
}

function updateUi(){
  const scene=getScene(state),outcome=getOutcome(state),selected=state.selectedAnchorIds.map(id=>scene.anchors.find(item=>item.id===id));
  document.querySelector('#scene-name').textContent=`${scene.name} · ${scene.subtitle}`;document.querySelector('#album-count').textContent=`${Object.keys(profile.outcomeAlbum).length} / 9`;
  const ribbon=document.querySelector('#ribbon');ribbon.className=`chapter-ribbon ${state.phase==='reacting'?'reaction':state.phase==='finale'?'finale':''}`;
  ribbon.textContent=state.phase==='choosing'?(selected.length?'첫 연결이 장면을 바꿨어요 · 하나를 더 선택':'시간 매듭에서 마음 가는 원인 하나를 연결'):state.phase==='reacting'?(state.reactionStep===1?scene.firstEffects[state.leadAnchorId].reaction:'두 원인이 만나 새로운 순간을 만듭니다'):state.phase==='finale'?outcome?.name||'순간이 흐르기 시작합니다':scene.subtitle;
  const speaker=selected[0]||scene.anchors[0],story=document.querySelector('#story'),image=story.querySelector('img');image.src=`./assets/art/${speaker.character}.svg`;image.alt=`${speaker.character} 캐릭터`;story.querySelector('b').textContent=characterName(speaker.character);
  story.querySelector('span').textContent=state.phase==='choosing'?(selected.length?scene.firstEffects[state.leadAnchorId].reaction:'세 원인 모두 맞는 선택이에요. 먼저 보고 싶은 변화를 골라요.'):state.phase==='reacting'?(state.reactionStep===1?'배경과 다음 연결점이 실제로 움직이고 있어요.':'두 선택이 하나의 장면으로 이어져요.'):outcome?.variant?.line||scene.subtitle;
  document.querySelector('#instruction').textContent=state.phase==='choosing'?'빛나는 매듭에서 원인까지 끌어 놓기 · 아래 버튼으로도 선택 가능':state.phase==='reacting'?'장면이 바뀌는 중입니다':state.phase==='finale'?'내가 고른 두 원인의 연쇄 결과':state.phase==='result'?'다른 첫 선택으로 다시 보면 결과가 달라집니다':'';
  const choices=document.querySelector('#choice-list');choices.innerHTML=state.phase==='choosing'?getVisibleAnchors(state).map(anchor=>`<button data-anchor="${anchor.id}" style="--node-color:${nodeColors[anchor.shape]||'#9ceeff'}">${anchor.name} 연결</button>`).join(''):'';
  choices.querySelectorAll('[data-anchor]').forEach(button=>button.onclick=()=>{void audio.unlock();chooseAnchor(button.dataset.anchor);});
}

function renderOverlay(){
  const overlay=document.querySelector('#overlay'),scene=getScene(state);
  if(state.phase==='title'){
    overlay.innerHTML=`<div class="panel"><span class="eyebrow">MOMENT MENDERS · 새 코어</span><h1>시간의 갈림길</h1><p class="promise"><b>정답을 찾는 퍼즐이 아닙니다.</b>세 원인 중 보고 싶은 두 순간을 직접 이어 장면의 다음 1초를 만드세요.</p><div class="branch-preview">${scene.anchors.map(anchor=>`<span><i>${glyphs[anchor.shape]}</i><small>${anchor.name}<br>${anchor.description}</small></span>`).join('')}</div><button class="primary" id="start">${scene.name}의 시간을 잇기</button><p>점수·타이머·실패 없음 · 선택에 따라 다음 연결점과 피날레가 실제로 바뀝니다</p></div>`;
    document.querySelector('#start').onclick=()=>{void audio.unlock();state=startScene(state);overlay.innerHTML='';updateUi();};
  }else if(state.phase==='result'){
    const outcome=getOutcome(state),selected=state.selectedAnchorIds.map(id=>scene.anchors.find(anchor=>anchor.id===id));
    overlay.innerHTML=`<div class="panel"><div class="outcome-mark">✦</div><span class="eyebrow">당신이 만든 다음 순간</span><h2>${outcome.name}</h2><p class="outcome-copy">${outcome.description}<br><b>${outcome.variant.line}</b></p><div class="choice-path"><span>${selected[0].name}</span><i>→</i><span>${selected[1].name}</span></div>${albumGrid()}<button class="primary" id="alternate">다른 첫 선택으로 다시 보기</button><button class="secondary" id="next">다음 사건으로 가기</button></div>`;
    document.querySelector('#alternate').onclick=()=>{audio.playSceneEvent('page');state=restartScene(state);phaseTimer=0;overlay.innerHTML='';updateUi();};
    document.querySelector('#next').onclick=()=>{audio.playSceneEvent('page');state=goToNextScene(state);phaseTimer=0;loadScene();renderOverlay();updateUi();};
  }else overlay.innerHTML='';
}

function albumGrid(){return`<div class="album-grid">${SCENES.flatMap(scene=>scene.outcomes.map(outcome=>{const seen=Boolean(profile.outcomeAlbum[outcome.id]);return`<span class="${seen?'seen':''}"><b>${seen?'✦':'◇'}</b>${seen?outcome.name:'아직 보지 못한 순간'}</span>`;})).join('')}</div>`;}
function characterName(id){return{pio:'피오',nuri:'누리',moa:'모아'}[id]||'수선단';}

function draw(){
  const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height;if(!w||!h)return;const scene=getScene(state),progress=state.phase==='finale'?1-Math.max(0,phaseTimer)/3000:state.phase==='result'?1:0;
  context.clearRect(0,0,w,h);context.save();
  drawBackground(w,h,progress);drawSceneChanges(scene,w,h,progress);drawPermanentThreads(scene,w,h);drawCharacters(scene,w,h,progress);
  if(state.phase==='choosing'||state.phase==='reacting')drawAnchors(scene,w,h);
  if(dragging)drawLiveThread(w,h);drawBursts(w,h);if(state.phase==='finale'||state.phase==='result')drawFinale(scene,w,h,progress);context.restore();
}

function drawBackground(w,h,finale){
  if(sceneImage.complete&&sceneImage.naturalWidth){context.filter=finale?`grayscale(${.7*(1-finale)}) saturate(${.55+finale*.65}) brightness(${.66+finale*.32})`:'grayscale(.7) saturate(.55) brightness(.66)';context.drawImage(sceneImage,0,0,w,h);context.filter='none';}
  else{const gradient=context.createLinearGradient(0,0,0,h);gradient.addColorStop(0,'#42507a');gradient.addColorStop(1,'#10152a');context.fillStyle=gradient;context.fillRect(0,0,w,h);}
  context.fillStyle=`rgba(7,11,28,${.27*(1-finale)})`;context.fillRect(0,0,w,h);
  for(const id of state.selectedAnchorIds){const pos=state.anchorPositions[id],radius=Math.min(w,h)*(.31+finale*.12);context.save();context.beginPath();context.arc(pos.x*w,pos.y*h,radius,0,Math.PI*2);context.clip();if(sceneImage.complete&&sceneImage.naturalWidth){context.filter='saturate(1.2) brightness(1.04)';context.drawImage(sceneImage,0,0,w,h);context.filter='none';}context.fillStyle='rgba(255,205,103,.10)';context.fillRect(0,0,w,h);context.restore();}
}

function drawSceneChanges(scene,w,h,finale){
  const flags=state.sceneFlags,t=performance.now()*.001,still=reducedMotion?0:t;
  context.save();
  if(flags.fogShifted){context.fillStyle='rgba(225,244,255,.18)';for(let i=0;i<4;i++){context.beginPath();context.ellipse(w*(.62+i*.12+Math.sin(still+i)*.015),h*(.2+i*.08),w*.16,h*.055,0,0,Math.PI*2);context.fill();}}
  if(flags.paradeMoved||flags.paradeGathered||flags.residentsGathered){for(let i=0;i<5;i++)drawPerson(w*(.25+i*.12),h*(flags.paradeMoved?.33:.54)+Math.sin(still*2+i)*3,'#ffd27c');}
  if(flags.fruitBridgeBuilt||flags.vendorsArrived){for(let i=0;i<6;i++){context.fillStyle=i%2?'#f28b5d':'#ffd26f';context.fillRect(w*(.25+i*.09),h*(.48-i*.018),18,13);}}
  if(flags.canalOpened||flags.ducksMoved){context.strokeStyle='#72dcff';context.lineWidth=18;context.globalAlpha=.65;context.beginPath();context.moveTo(0,h*.57);context.quadraticCurveTo(w*.5,h*(.47+Math.sin(still)*.01),w,h*.58);context.stroke();}
  if(flags.bellRang){context.strokeStyle='#ffe48b';context.lineWidth=3;for(let i=0;i<3;i++){context.beginPath();context.arc(w*.52,h*.33,28+i*24+Math.sin(still*2)*3,0,Math.PI*2);context.stroke();}}
  if(flags.crossingBuilt||flags.dancersCrossed){for(let i=0;i<7;i++){context.fillStyle='#d9c6ae';context.beginPath();context.ellipse(w*(.2+i*.1),h*(.55-i*.015),28,13,-.1,0,Math.PI*2);context.fill();}}
  if(flags.windPathVisible||flags.birdsReturned){context.strokeStyle='#d6f6ff';context.lineWidth=6;context.setLineDash([13,12]);context.beginPath();context.moveTo(w*.08,h*.57);context.bezierCurveTo(w*.38,h*.25,w*.67,h*.5,w*.94,h*.2);context.stroke();context.setLineDash([]);}
  if(flags.bakeryOpened||flags.breadReady){const glow=context.createRadialGradient(w*.22,h*.43,5,w*.22,h*.43,w*.3);glow.addColorStop(0,'#ffd476aa');glow.addColorStop(1,'#ffaf5600');context.fillStyle=glow;context.fillRect(0,h*.18,w*.55,h*.55);}
  if(flags.darknessCleared||flags.nightStallsOpened){context.strokeStyle='#ffe28a';context.lineWidth=2;context.beginPath();context.moveTo(w*.08,h*.2);context.quadraticCurveTo(w*.5,h*.37,w*.94,h*.18);context.stroke();for(let i=0;i<7;i++){const x=w*(.12+i*.13),y=h*(.22+Math.sin(i)*.055);context.fillStyle='#ffd35f';context.beginPath();context.arc(x,y,7+finale*4,0,Math.PI*2);context.fill();}}
  context.restore();
}

function drawPerson(x,y,color){context.save();context.fillStyle=color;context.beginPath();context.arc(x,y-12,7,0,Math.PI*2);context.fill();context.fillRect(x-6,y-5,12,23);context.restore();}

function drawPermanentThreads(scene,w,h){
  if(!state.selectedAnchorIds.length)return;const points=[scene.knot,...state.selectedAnchorIds.map(id=>state.anchorPositions[id])];context.save();context.lineCap='round';context.lineJoin='round';context.shadowBlur=18;context.shadowColor='#8deaff';context.strokeStyle='#74e7ff';context.lineWidth=9;context.beginPath();points.forEach((point,index)=>index?context.lineTo(point.x*w,point.y*h):context.moveTo(point.x*w,point.y*h));context.stroke();context.shadowBlur=0;context.strokeStyle='#fff4ae';context.lineWidth=2.5;context.stroke();context.restore();
}

function drawCharacters(scene,w,h,finale){
  const chosen=state.selectedAnchorIds.map(id=>scene.anchors.find(anchor=>anchor.id===id));for(const [index,anchor] of chosen.entries()){const image=sprites[anchor.character],pos=state.anchorPositions[anchor.id],size=50+finale*16;if(image?.complete&&image.naturalWidth){context.save();context.translate(pos.x*w+(index?18:-18),pos.y*h-55-finale*18);context.beginPath();context.arc(0,0,size/2,0,Math.PI*2);context.clip();context.fillStyle='#304762';context.fillRect(-size/2,-size/2,size,size);context.drawImage(image,-size/2,-size/2,size,size);context.restore();context.strokeStyle='#ffe18a';context.lineWidth=3;context.beginPath();context.arc(pos.x*w+(index?18:-18),pos.y*h-55-finale*18,size/2+4,0,Math.PI*2);context.stroke();}}
}

function drawAnchors(scene,w,h){
  const visible=getVisibleAnchors(state),pulse=reducedMotion?0:Math.sin(performance.now()*.005)*3;for(const anchor of visible){const active=hoveredId===anchor.id,radius=active?43:37+pulse;context.save();context.translate(anchor.x*w,anchor.y*h);context.shadowBlur=active?28:15;context.shadowColor=nodeColors[anchor.shape]||'#9ceeff';context.fillStyle='rgba(13,25,47,.9)';context.strokeStyle=nodeColors[anchor.shape]||'#9ceeff';context.lineWidth=active?5:3;context.beginPath();context.arc(0,0,radius,0,Math.PI*2);context.fill();context.stroke();drawPictogram(anchor.shape,radius*.55);context.shadowBlur=0;context.fillStyle='#fff';context.font='800 12px Moment,sans-serif';context.textAlign='center';context.fillText(anchor.name,0,radius+18);if(anchor.moved){context.fillStyle='#ffe17a';context.font='700 9px Moment,sans-serif';context.fillText('장면 변화로 이동',0,radius+32);}context.restore();}
  const origin=threadOrigin();context.save();context.translate(origin.x*w,origin.y*h);context.shadowBlur=20;context.shadowColor='#ffe47a';context.fillStyle='#fff2a6';context.beginPath();context.arc(0,0,16+(reducedMotion?0:Math.sin(performance.now()*.006)*2),0,Math.PI*2);context.fill();context.strokeStyle='#79eaff';context.lineWidth=4;context.beginPath();context.arc(0,0,27,0,Math.PI*2);context.stroke();context.fillStyle='#17213a';context.font='800 9px Moment,sans-serif';context.textAlign='center';context.fillText('끌기',0,4);context.restore();
}

function drawPictogram(shape,size){context.save();context.strokeStyle='#fff4bd';context.fillStyle='#fff0a0';context.lineWidth=3;context.lineCap='round';if(shape==='spiral'){context.beginPath();for(let i=0;i<4;i++){const a=i*Math.PI/2;context.moveTo(0,0);context.lineTo(Math.cos(a)*size,Math.sin(a)*size);context.arc(Math.cos(a)*size*.58,Math.sin(a)*size*.58,size*.42,a+Math.PI,a+Math.PI*2);}context.stroke();}else if(shape==='lantern'){context.strokeRect(-size*.5,-size*.65,size,size*1.3);context.beginPath();context.moveTo(-size*.35,-size*.65);context.lineTo(0,-size);context.lineTo(size*.35,-size*.65);context.stroke();context.fillRect(-size*.2,-size*.2,size*.4,size*.5);}else if(shape==='cart'){context.strokeRect(-size*.8,-size*.55,size*1.45,size*.8);context.beginPath();context.arc(-size*.45,size*.5,size*.22,0,Math.PI*2);context.arc(size*.35,size*.5,size*.22,0,Math.PI*2);context.stroke();}else if(shape==='gate'){context.beginPath();context.moveTo(-size*.8,size*.7);context.lineTo(-size*.8,-size*.7);context.quadraticCurveTo(0,-size*1.1,size*.8,-size*.7);context.lineTo(size*.8,size*.7);context.stroke();}else if(shape==='bell'){context.beginPath();context.arc(0,-size*.15,size*.65,Math.PI,0);context.lineTo(size*.72,size*.55);context.lineTo(-size*.72,size*.55);context.closePath();context.stroke();context.beginPath();context.arc(0,size*.7,size*.15,0,Math.PI*2);context.fill();}else if(shape==='bridge'){context.beginPath();context.arc(0,size*.7,size*1.1,Math.PI,0);context.moveTo(-size,size*.7);context.lineTo(size,size*.7);context.stroke();}else if(shape==='kite'){context.rotate(Math.PI/4);context.strokeRect(-size*.55,-size*.55,size*1.1,size*1.1);context.rotate(-Math.PI/4);context.beginPath();context.moveTo(0,size*.8);context.quadraticCurveTo(size*.6,size*1.1,0,size*1.4);context.stroke();}else{context.strokeRect(-size*.75,-size*.7,size*1.5,size*1.4);context.beginPath();context.arc(0,size*.05,size*.42,Math.PI,0);context.stroke();}context.restore();}

function drawLiveThread(w,h){const origin=threadOrigin(),target=nearestAnchor(pointer)||pointer;context.save();context.lineCap='round';context.strokeStyle=hoveredId?'#ffe583':'#91edff';context.shadowBlur=18;context.shadowColor=context.strokeStyle;context.lineWidth=7;context.beginPath();context.moveTo(origin.x*w,origin.y*h);context.quadraticCurveTo((origin.x+target.x)*w/2+.06*w,(origin.y+target.y)*h/2,target.x*w,target.y*h);context.stroke();context.restore();}
function drawBursts(w,h){for(const item of burst){context.save();context.globalAlpha=item.life;context.strokeStyle=item.color;context.lineWidth=4;for(let i=0;i<3;i++){context.beginPath();context.arc(item.x*w,item.y*h,(1-item.life)*65+i*10,0,Math.PI*2);context.stroke();}context.restore();}}
function drawFinale(scene,w,h,progress){
  const outcome=getOutcome(state);context.save();
  if(decorImage.complete&&decorImage.naturalWidth){context.save();context.globalAlpha=.12+progress*.65;const size=Math.min(w,h)*(.38+progress*.12);context.translate(w/2,h*(.34-progress*.03));context.rotate(reducedMotion?0:(1-progress)*-.12);context.drawImage(decorImage,-size/2,-size/2,size,size);context.restore();}
  context.globalAlpha=.25+progress*.75;const time=reducedMotion?1:progress;
  if(/sky-parade|star-kite|lantern-flight/.test(outcome?.id||'')){
    for(let i=0;i<9;i++){const p=(time+i/9)%1,x=w*(.08+p*.84),y=h*(.65-Math.sin(p*Math.PI)*.48+i%2*.04);context.fillStyle=i%2?'#ffe27b':'#9cecff';context.save();context.translate(x,y);context.rotate(Math.PI/4);context.fillRect(-7,-7,14,14);context.restore();}
  }else if(/fruit-festival|warm-night-market|light-market/.test(outcome?.id||'')){
    for(let i=0;i<8;i++){const x=w*(.1+i*.115),y=h*(.3+Math.sin(i*1.7)*.08);context.fillStyle=i%3===0?'#ff8b6b':i%3===1?'#ffd96b':'#8ce8cf';context.beginPath();context.arc(x,y,8+progress*5,0,Math.PI*2);context.fill();context.fillStyle='#3a2740';context.fillRect(x-12,h*.63,24,44);}
  }else{
    context.strokeStyle='#a5edff';context.lineWidth=4;for(let ring=0;ring<4;ring++){context.globalAlpha=(.2+progress*.65)*(1-ring*.13);context.beginPath();context.arc(w*.5,h*.48,35+ring*38+time*12,0,Math.PI*2);context.stroke();}for(let i=0;i<6;i++)drawPerson(w*(.18+i*.13),h*(.59+Math.sin(i)*.025),i%2?'#ffe27c':'#9ceaff');
  }
  // 같은 조합도 첫 선택에 따라 주도 캐릭터의 위치와 색이 피날레 중심으로 이어진다.
  drawLeadSignature(scene,outcome,w,h,progress);
  context.restore();
}

function drawLeadSignature(scene,outcome,w,h,progress){
  if(!outcome)return;const anchor=scene.anchors.find(item=>item.id===outcome.leadAnchorId),pos=state.anchorPositions[outcome.leadAnchorId];if(!anchor||!pos)return;
  const color={pio:'#8feaff',nuri:'#ffad79',moa:'#d2afff'}[anchor.character]||'#ffe17a';
  context.save();context.globalAlpha=.35+progress*.65;context.strokeStyle=color;context.fillStyle=color;context.lineCap='round';context.lineWidth=4;
  context.beginPath();context.moveTo(pos.x*w,pos.y*h-42);context.quadraticCurveTo((pos.x*w+w*.5)/2,h*.22,w*.5,h*.34);context.stroke();
  context.translate(pos.x*w,pos.y*h-42);context.rotate(reducedMotion?0:progress*Math.PI);for(let ray=0;ray<8;ray++){context.rotate(Math.PI/4);context.beginPath();context.moveTo(25,0);context.lineTo(38+progress*10,0);context.stroke();}
  context.beginPath();for(let point=0;point<10;point++){const angle=-Math.PI/2+point*Math.PI/5,radius=point%2?8:17;const x=Math.cos(angle)*radius,y=Math.sin(angle)*radius;point?context.lineTo(x,y):context.moveTo(x,y);}context.closePath();context.fill();context.restore();
}

template();cancelAnimationFrame(animationFrame);animationFrame=requestAnimationFrame(loop);addEventListener('resize',resize);
globalThis.__momentMenders={getState:()=>state,choose:id=>{chooseAnchor(id);return state;},advance:()=>{state=advanceGame(state);updateUi();return state;}};
