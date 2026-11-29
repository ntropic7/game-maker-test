import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { configureLocalBrowserLibraries } from './playwright-env.mjs';

configureLocalBrowserLibraries();
const root=process.cwd(),out=resolve('artifacts/v010');await mkdir(out,{recursive:true});
const server=createServer(async(req,res)=>{try{const path=resolve(root,'.'+new URL(req.url,'http://local').pathname.replace(/\/$/,'/index.html'));if(!path.startsWith(root+'/'))throw Error('path');const data=await readFile(path);res.writeHead(200,{'content-type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.wav':'audio/wav','.woff2':'font/woff2'})[extname(path)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404);res.end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`,{waitUntil:'networkidle'});
  await page.evaluate(()=>window.__afterlight.pause());
  await page.screenshot({path:resolve(out,'01-title.png')});
  await page.locator('[data-action="base"]').click();await page.locator('[data-contract="burst"]').click();await page.screenshot({path:resolve(out,'01b-base.png')});await page.locator('[data-action="title"]').click();
  await page.getByRole('button',{name:'게임 방법',exact:true}).click();await page.screenshot({path:resolve(out,'02-guide.png')});
  await page.getByRole('button',{name:'도움말 닫기'}).click();await page.getByRole('button',{name:'출동',exact:true}).click();
  await page.waitForTimeout(2600);
  await page.evaluate(()=>window.__afterlight.step(0));
  await page.screenshot({path:resolve(out,'03-orchard.png')});
  const captured=new Set(),report={frames:[],audio:await page.evaluate(()=>window.__afterlight.audio())};
  // 상태를 주입하지 않고 이동·대시·폭발·선택 API만으로 정상 진행한다. 시간만 빠르게 넘긴다.
  for(let iteration=0;iteration<5000;iteration++){
    const progress=await page.evaluate(()=>{
      const api=window.__afterlight;let s=api.getState();
      if(s.phase!=='playing')return{phase:s.phase,act:s.act};
      let target;
      if(s.supply && s.suppliesClaimed<2)target=s.supply;
      else if(s.act<=2 && s.signals.length)target=[...s.signals].sort((a,b)=>Math.hypot(a.x-s.player.x,a.y-s.player.y)-Math.hypot(b.x-s.player.x,b.y-s.player.y))[0];
      else if(s.act<=2)target={x:.5,y:.52};
      else if(s.act===3 || !s.bossUnlocked)target=s.rescueSites.find(site=>!site.complete)||{x:.5,y:.52};
      else target={x:.5+Math.cos(s.runMs/1500)*.3,y:.55+Math.sin(s.runMs/1500)*.28};
      const captain=s.enemies.find(e=>e.captain);
      if(captain&&!s.signals.length)target={x:.5+Math.cos(s.runMs/1400)*.3,y:.52+Math.sin(s.runMs/1400)*.28};
      const relay=s.act===2&&!captain&&!s.signals.length&&s.relays.find(item=>!item.complete);
      if(relay)target=relay.parts?.find(part=>!part.collected)||relay;
      const fire=s.hazards.find(h=>h.age>=h.warnMs && Math.hypot(h.x-s.player.x,h.y-s.player.y)<h.radius+.045);
      if(fire)target={x:s.player.x+(s.player.x-fire.x)*3,y:s.player.y+(s.player.y-fire.y)*3};
      api.setMove(target.x-s.player.x,target.y-s.player.y);
      const near=s.enemies.filter(e=>Math.hypot(e.x-s.player.x,e.y-s.player.y)<.31);
      let burst=false;
      if(s.lanternCharge>=100 && (near.length>=1 || fire)){api.burst();burst=true;}
      if(s.enemies.length && !s.dashCooldownMs){const boss=s.enemies.find(e=>e.type==='boss');if(boss&&['windup','rakewindup'].includes(boss.mode))api.setMove(-boss.targetY,boss.targetX);api.dash();}
      api.step(100);s=api.getState();
      return{phase:s.phase,act:s.act,task:s.act===2?s.relays.find(item=>!item.complete)?.id:null,relay:s.act===2&&s.relays.some(item=>item.progressMs>0&&!item.complete),captain:s.enemies.some(e=>e.captain),burst,supply:Boolean(s.supply),supplies:s.suppliesClaimed,time:s.runMs,bursts:s.burstsUsed,hp:s.player.hp};
    });
    if(progress.phase==='upgrade'){if(!captured.has('upgrade')){captured.add('upgrade');await page.screenshot({path:resolve(out,'03b-upgrade.png')});}await page.locator('[data-upgrade]').first().click();continue;}
    if(progress.phase==='playing'&&await page.locator('#growth-button').isEnabled()){await page.locator('#growth-button').click();await page.screenshot({path:resolve(out,'07b-late-upgrade.png')});continue;}
    if(progress.phase==='workshop'){await page.screenshot({path:resolve(out,'05c-workshop.png')});await page.locator('[data-mod="heal"]').click();continue;}
    if(progress.phase==='tactic'){await page.locator('[data-tactic="compact"]').click();continue;}
    if(progress.phase==='route'){await page.locator('[data-route="safe"]').click();continue;}
    const labels=[progress.burst?'04-burst':null,progress.captain?'04b-captain':null,progress.supply?'05-supply':null,progress.relay?'05b-relay':null,progress.task===1?'05d-materials':null,progress.task===2?'05e-cart':null,progress.act===3?'06-village':null,progress.act===4?'07-boss':null].filter(Boolean);
    for(const label of labels)if(!captured.has(label)){captured.add(label);await page.screenshot({path:resolve(out,`${label}.png`)});report.frames.push({label,...progress});}
    if(['gear','complete','gameover'].includes(progress.phase)){report.result=progress;await page.screenshot({path:resolve(out,'08-result.png')});if(progress.phase==='gear'){await page.locator('[data-gear="pike"]').click();await page.screenshot({path:resolve(out,'09-complete.png')});}break;}
  }
  report.final=await page.evaluate(()=>{const s=window.__afterlight.getState();return{phase:s.phase,time:s.runMs,kills:s.kills,bursts:s.burstsUsed,supplies:s.suppliesClaimed,banked:s.banked,relays:s.relays.filter(item=>item.complete).length,mod:s.burstMod,waves:s.events.filter(item=>item.type==='relay_wave').length,contractReward:s.contractReward,earned:s.earnedMaterials};});
  assert.equal(report.final.relays,3);assert.equal(report.final.waves,9);assert.equal(report.final.mod,'heal');
  report.errors=errors;
  assert.equal(await page.locator('#toast').isVisible(),false,'완료 화면에는 전투 경고가 남지 않아야 한다');
  assert.equal(report.final.contractReward,5,'추가 목표 보상이 실제 클리어에 반영되어야 한다');
  await page.locator('[data-action="base"]').click();
  const beforePurchase=await page.evaluate(()=>window.__afterlight.getState().profile.materials);
  await page.locator('[data-training="health"]').click();await page.locator('[data-contract="rescue"]').click();await page.screenshot({path:resolve(out,'10-earned-training.png')});
  assert.equal(await page.evaluate(()=>window.__afterlight.getState().profile.materials),beforePurchase-6);
  await page.locator('[data-action="start"]').click();
  report.nextRun=await page.evaluate(()=>{const s=window.__afterlight.getState();return{hp:s.player.maxHp,contract:s.contractId,level:s.level,upgrades:s.upgrades.length,training:s.profile.training.health};});
  assert.deepEqual(report.nextRun,{hp:13,contract:'rescue',level:1,upgrades:0,training:1});
  await page.screenshot({path:resolve(out,'11-next-run.png')});
  await writeFile(resolve(out,'review.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
  assert.equal(errors.length,0);assert.ok(['gear','complete'].includes(report.final.phase));assert.ok(report.final.bursts>0);assert.ok(report.final.supplies>0);
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
