import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {extname,join,normalize} from 'node:path';
import {chromium} from 'playwright';
import {configureLocalBrowserLibraries} from '../scripts/playwright-env.mjs';

function serve(root){return createServer(async(request,response)=>{const path=normalize(new URL(request.url,'http://local').pathname).replace(/^([.][.][\\/])+/,'');const file=join(root,path==='/'?'index.html':path);try{await stat(file);response.writeHead(200,{'content-type':({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'})[extname(file)]||'application/octet-stream'});response.end(await readFile(file));}catch{response.writeHead(404);response.end();}});}

async function openGame(t){
  configureLocalBrowserLibraries();const server=serve(process.cwd());
  try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});}
  catch(error){if(error.code==='EPERM'){t.skip('실행 샌드박스가 로컬 포트 생성을 허용하지 않음');return{};}throw error;}
  const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));page.on('response',response=>{if(response.status()>=400)errors.push(`${response.status()} ${response.url()}`);});
  await page.goto(`http://127.0.0.1:${server.address().port}`,{waitUntil:'networkidle'});return{server,browser,page,errors};
}

async function dragToAnchor(page,anchorId){
  const box=await page.locator('#game-canvas').boundingBox(),data=await page.evaluate(id=>{const state=window.__momentMenders.getState(),origin=state.selectedAnchorIds.length?state.anchorPositions[state.selectedAnchorIds.at(-1)]:{x:.5,y:.86};return{origin,target:state.anchorPositions[id]};},anchorId);
  await page.mouse.move(box.x+box.width*data.origin.x,box.y+box.height*data.origin.y);await page.mouse.down();await page.mouse.move(box.x+box.width*data.target.x,box.y+box.height*data.target.y,{steps:14});await page.mouse.up();
}

test('실제 한 획 선택이 다음 연결점과 결과를 바꾸고 다른 선택·다음 장면으로 이어진다',async t=>{
  const{server,browser,page,errors}=await openGame(t);if(!page)return;
  try{
    const title=await page.locator('.panel').innerText();assert.match(title,/정답을 찾는 퍼즐이 아닙니다/);assert.doesNotMatch(title,/점수|타이머.*초/);
    await page.getByRole('button',{name:/시간을 잇기/}).click();
    const before=await page.evaluate(()=>structuredClone(window.__momentMenders.getState().anchorPositions));await dragToAnchor(page,'pinwheel');
    await page.waitForFunction(()=>{const state=window.__momentMenders.getState();return state.phase==='choosing'&&state.selectedAnchorIds.length===1;},null,{timeout:4000});
    const first=await page.evaluate(()=>window.__momentMenders.getState());assert.equal(first.sceneFlags.fogShifted,true);assert.notDeepEqual(first.anchorPositions,before);assert.equal(await page.locator('[data-anchor]').count(),2);
    await dragToAnchor(page,'signal');await page.getByRole('button',{name:'다른 첫 선택으로 다시 보기'}).waitFor({timeout:7000});
    const resultText=await page.locator('.panel').innerText();assert.match(resultText,/빛의 장터/);assert.match(resultText,/바람개비.*신호등/s);
    await page.getByRole('button',{name:'다른 첫 선택으로 다시 보기'}).click();await page.locator('[data-anchor="fruit-cart"]').click();await page.waitForFunction(()=>window.__momentMenders.getState().phase==='choosing',null,{timeout:4000});
    const alternate=await page.evaluate(()=>window.__momentMenders.getState());assert.equal(alternate.sceneFlags.fruitBridgeBuilt,true);assert.notDeepEqual(alternate.anchorPositions,first.anchorPositions);
    await page.locator('[data-anchor="signal"]').click();await page.getByRole('button',{name:'다음 사건으로 가기'}).waitFor({timeout:7000});assert.match(await page.locator('.panel').innerText(),/과일 축제/);
    await page.getByRole('button',{name:'다음 사건으로 가기'}).click();assert.match(await page.locator('#scene-name').innerText(),/달빛 분수길/);assert.deepEqual(errors,[]);
  }finally{await browser?.close();if(server?.listening)await new Promise(resolve=>server.close(resolve));}
});
