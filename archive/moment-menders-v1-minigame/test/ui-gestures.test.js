import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';
import { configureLocalBrowserLibraries } from '../scripts/playwright-env.mjs';

const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.png':'image/png', '.svg':'image/svg+xml', '.woff2':'font/woff2' };
function serve(root) { return createServer(async (request,response)=>{ const path=normalize(new URL(request.url,'http://local').pathname).replace(/^([.][.][\\/])+/, ''); const file=join(root,path==='/'?'index.html':path); try { await stat(file); response.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'}); response.end(await readFile(file)); } catch { response.writeHead(404); response.end(); } }); }
async function dragTarget(page, locator=page.locator('.gesture-pad'), distance=150) { const box=await locator.boundingBox(); assert(box); const y=box.y+box.height/2; await page.mouse.move(box.x+12,y); await page.mouse.down(); await page.mouse.move(box.x+12+distance,y,{steps:8}); await page.mouse.up(); }

test('드래그·리듬·스와이프·길게 누르기가 실제 포인터 입력으로 동작한다', async()=>{
  configureLocalBrowserLibraries(); const server=serve(process.cwd()); let browser;
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    browser=await chromium.launch({headless:true}); const page=await browser.newPage({viewport:{width:390,height:844}}); const errors=[]; page.on('pageerror',error=>errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}`); await page.getByRole('button',{name:'새로 시작하기'}).click();
    await page.locator('.flow-button[data-flow="water"]').click(); await dragTarget(page,page.locator('.scene-object[data-stage-flow="water"]')); assert.match(await page.locator('.flow-button[data-flow="water"]').innerText(),/완료/);
    await page.locator('.flow-button[data-flow="bell"]').click(); await page.locator('.gesture-pad').click({clickCount:3,delay:90}); assert.match(await page.locator('.flow-button[data-flow="bell"]').innerText(),/완료/);
    await page.locator('.flow-button[data-flow="bird"]').click(); await dragTarget(page); await page.getByRole('button',{name:'다음 장면으로'}).click();
    await page.locator('.flow-button[data-flow="lantern"]').click(); const box=await page.locator('.scene-object[data-stage-flow="lantern"]').boundingBox(); assert(box); await page.mouse.move(box.x+box.width/2,box.y+box.height/2); await page.mouse.down(); await page.waitForTimeout(780); await page.mouse.up(); assert.match(await page.locator('.flow-button[data-flow="lantern"]').innerText(),/완료/);
    assert.deepEqual(errors,[]);
  } finally { await browser?.close(); await new Promise(resolve=>server.close(resolve)); }
});
