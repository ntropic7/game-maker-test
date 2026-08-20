import {createServer} from 'node:http';
import {mkdir,readFile,stat} from 'node:fs/promises';
import {extname,join,normalize} from 'node:path';
import {chromium} from 'playwright';
import {configureLocalBrowserLibraries} from './playwright-env.mjs';

const root=process.cwd(),out=join(root,'artifacts'),mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=createServer(async(request,response)=>{const relative=normalize(decodeURIComponent(new URL(request.url,'http://localhost').pathname)).replace(/^([.][.][\\/])+/,'');const file=join(root,relative==='/'?'index.html':relative);try{await stat(file);response.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'});response.end(await readFile(file));}catch{response.writeHead(404);response.end('Not found');}});

async function dragToAnchor(page,id){const box=await page.locator('#game-canvas').boundingBox(),data=await page.evaluate(anchorId=>{const state=window.__momentMenders.getState(),origin=state.selectedAnchorIds.length?state.anchorPositions[state.selectedAnchorIds.at(-1)]:{x:.5,y:.86};return{origin,target:state.anchorPositions[anchorId]};},id);await page.mouse.move(box.x+box.width*data.origin.x,box.y+box.height*data.origin.y);await page.mouse.down();await page.mouse.move(box.x+box.width*data.target.x,box.y+box.height*data.target.y,{steps:14});await page.mouse.up();}

configureLocalBrowserLibraries(root);
try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(4173,'127.0.0.1',resolve);});}
catch(error){if(error.code==='EPERM'){console.error('캡처 중단: 현재 실행 환경이 로컬 포트 생성을 막았습니다. 일반 터미널에서 npm run capture를 다시 실행하세요.');process.exitCode=2;}else throw error;}
let browser;
try{
  if(!server.listening)process.exit();await mkdir(out,{recursive:true});browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));page.on('response',response=>{if(response.status()>=400)errors.push(`${response.status()} ${response.url()}`);});
  await page.goto('http://127.0.0.1:4173',{waitUntil:'networkidle'});await page.screenshot({path:join(out,'v3-title.png')});await page.getByRole('button',{name:/시간을 잇기/}).click();await page.screenshot({path:join(out,'v3-three-causes.png')});
  await dragToAnchor(page,'pinwheel');await page.waitForFunction(()=>window.__momentMenders.getState().phase==='choosing',null,{timeout:4000});await page.screenshot({path:join(out,'v3-first-cause-shift.png')});
  await dragToAnchor(page,'signal');await page.getByRole('button',{name:'다른 첫 선택으로 다시 보기'}).waitFor({timeout:7000});await page.screenshot({path:join(out,'v3-light-market-result.png')});
  await page.getByRole('button',{name:'다른 첫 선택으로 다시 보기'}).click();await page.locator('[data-anchor="fruit-cart"]').click();await page.waitForFunction(()=>window.__momentMenders.getState().phase==='choosing',null,{timeout:4000});await page.locator('[data-anchor="signal"]').click();await page.getByRole('button',{name:'다음 사건으로 가기'}).waitFor({timeout:7000});await page.screenshot({path:join(out,'v3-fruit-festival-result.png')});
  if(errors.length)throw new Error(`브라우저 오류: ${errors.join(' | ')}`);console.log('v3 실제 포인터 모바일 캡처 완료: 첫 선택 전후와 서로 다른 두 결과');
}finally{await browser?.close();if(server.listening)await new Promise(resolve=>server.close(resolve));}
