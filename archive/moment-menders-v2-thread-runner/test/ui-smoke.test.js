import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';
import { configureLocalBrowserLibraries } from '../scripts/playwright-env.mjs';

function serve(root) {
  return createServer(async (request,response)=>{
    const path=normalize(new URL(request.url,'http://local').pathname).replace(/^([.][.][\\/])+/,'');
    const file=join(root,path==='/'?'index.html':path);
    try {await stat(file);response.writeHead(200,{'content-type':({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'})[extname(file)]||'application/octet-stream'});response.end(await readFile(file));}
    catch {response.writeHead(404);response.end();}
  });
}

async function openGame(t) {
  configureLocalBrowserLibraries(); const server=serve(process.cwd());
  try {await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});}
  catch(error){if(error.code==='EPERM'){t.skip('실행 샌드박스가 로컬 포트 생성을 허용하지 않음');return{};}throw error;}
  const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));page.on('response',response=>{if(response.status()>=400)errors.push(`${response.status()} ${response.url()}`)});
  await page.goto(`http://127.0.0.1:${server.address().port}`,{waitUntil:'networkidle'});
  return {server,browser,page,errors};
}

async function dragToResident(page,residentId,expectedCount) {
  const box=await page.locator('#game-canvas').boundingBox();
  const point=await page.evaluate(id=>{const state=window.__momentMenders.getState();const layouts={
    'lantern-lane':{cat:[.52,.77],parade:[.84,.78],vendor:[.25,.57],musician:[.68,.48],baker:[.22,.23],child:[.76,.20]},
    'fountain-loop':{clock:[.38,.78],dog:[.14,.68],dancer:[.70,.66],duck:[.16,.32],courier:[.48,.19],gardener:[.80,.35]},
    'wind-alley':{gate:[.48,.82],bird:[.18,.63],cart:[.76,.61],kite:[.48,.39],lantern:[.19,.18],baker:[.74,.24]}
  };return layouts[state.layoutId][id];},residentId);
  await page.mouse.move(box.x+box.width*.5,box.y+box.height*.9);await page.mouse.down();
  await page.mouse.move(box.x+box.width*point[0],box.y+box.height*point[1],{steps:12});
  await page.waitForFunction(count=>window.__momentMenders.getState().restoredIds.length>=count,expectedCount,{timeout:7000});await page.mouse.up();
}

async function dragToActiveStar(page) {
  const box=await page.locator('#game-canvas').boundingBox(),data=await page.evaluate(()=>{const state=window.__momentMenders.getState();return{player:state.player,star:state.activeShard};});assert.ok(data.star);
  await page.mouse.move(box.x+box.width*data.player.x,box.y+box.height*data.player.y);await page.mouse.down();await page.mouse.move(box.x+box.width*data.star.x,box.y+box.height*data.star.y,{steps:10});await page.waitForFunction(()=>window.__momentMenders.getState().activeShard===null,{timeout:5000});await page.mouse.up();
}

test('실제 포인터로 멈춤, 3파동, 한 번의 업그레이드, 결과와 다음 구역을 완주한다',async t=>{
  const {server,browser,page,errors}=await openGame(t); if(!page)return;
  try {
    assert.match(await page.locator('.title-panel').innerText(),/별조각 우회/);await page.getByRole('button',{name:/표준 길 시작/}).click();
    const canvas=page.locator('#game-canvas'),box=await canvas.boundingBox();await page.mouse.move(box.x+box.width*.5,box.y+box.height*.9);await page.mouse.down();await page.mouse.move(box.x+box.width*.65,box.y+box.height*.7,{steps:4});await page.waitForTimeout(120);await page.mouse.up();
    const stopped=await page.evaluate(()=>window.__momentMenders.getState().player);await page.waitForTimeout(250);const after=await page.evaluate(()=>window.__momentMenders.getState().player);assert.ok(Math.hypot(stopped.x-after.x,stopped.y-after.y)<.003);
    await dragToResident(page,'cat',1);await dragToActiveStar(page);await dragToResident(page,'parade',2);
    assert.equal(await page.locator('[data-upgrade]').count(),2);await page.locator('[data-upgrade="wide"]').click();assert.match(await page.locator('#wave').innerText(),/2 \/ 3/);const upgradeStop=await page.evaluate(()=>window.__momentMenders.getState().player);await page.waitForTimeout(250);const upgradeAfter=await page.evaluate(()=>window.__momentMenders.getState().player);assert.ok(Math.hypot(upgradeStop.x-upgradeAfter.x,upgradeStop.y-upgradeAfter.y)<.003);
    await dragToResident(page,'vendor',3);await dragToActiveStar(page);await dragToResident(page,'musician',4);await dragToResident(page,'baker',5);await dragToActiveStar(page);assert.equal(await page.evaluate(()=>window.__momentMenders.getState().overdriveActivations),1);await dragToResident(page,'child',6);
    await page.getByRole('button',{name:'다음 사건 이어 보기'}).waitFor();assert.match(await page.locator('.result').innerText(),/6\/6 구조/);assert.match(await page.locator('.result').innerText(),/별 3\/3/);assert.equal(await page.locator('[data-upgrade]').count(),0);
    const before=await page.locator('#district').innerText();await page.getByRole('button',{name:'다음 사건 이어 보기'}).click();const afterDistrict=await page.locator('#district').innerText();assert.notEqual(afterDistrict,before);assert.equal(await page.locator('[data-mode]').count(),3);assert.deepEqual(errors,[]);
  } finally {await browser?.close();if(server?.listening)await new Promise(resolve=>server.close(resolve));}
});
