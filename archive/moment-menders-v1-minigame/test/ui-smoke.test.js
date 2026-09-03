import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';
import { configureLocalBrowserLibraries } from '../scripts/playwright-env.mjs';

function serve(root) { return createServer(async (request, response) => { const path = normalize(new URL(request.url, 'http://local').pathname).replace(/^([.][.][\\/])+/, ''); const file=join(root,path==='/'?'index.html':path); try { await stat(file); response.writeHead(200,{'content-type':({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'})[extname(file)]||'application/octet-stream'}); response.end(await readFile(file)); } catch { response.writeHead(404); response.end(); } }); }
async function completeScene(page) { while (!await page.getByRole('button',{name:/다음 장면으로|멈춤 지도 보기/}).count()) { if (await page.locator('.finale-live').count()) { await page.getByRole('button',{name:/다음 장면으로|멈춤 지도 보기/}).waitFor(); continue; } const assist=page.getByRole('button',{name:'접근성 버튼으로 동작 완성'}); if (await assist.count()) await assist.click(); else await page.locator('.flow-button:not([disabled])').first().click(); } }
test('세 장면 UI는 실제 접근성 대체 입력으로 지도까지 진행된다', async () => {
  configureLocalBrowserLibraries();
  const server=serve(process.cwd()); let browser;
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try { const port=server.address().port; browser=await chromium.launch({headless:true}); const page=await browser.newPage({viewport:{width:390,height:844}}); const errors=[]; page.on('pageerror',error=>errors.push(error.message)); page.on('response',response=>{if(response.status()>=400)errors.push(`${response.status()} ${response.url()}`);}); await page.goto(`http://127.0.0.1:${port}`); await page.getByRole('button',{name:'새로 시작하기'}).click(); assert.equal(await page.locator('.stage').count(),1); await page.locator('.flow-button:not([disabled])').first().click(); await page.getByRole('button',{name:'접근성 버튼으로 동작 완성'}).click(); await page.reload(); await page.getByRole('button',{name:'저장된 순간 이어하기'}).click(); assert.match(await page.locator('.flow-button.done').innerText(),/완료/); for(let i=0;i<3;i++){ await completeScene(page); if(i<2) await page.getByRole('button',{name:'다음 장면으로'}).click(); } await page.getByRole('button',{name:'멈춤 지도 보기'}).click(); assert.match(await page.locator('#app').innerText(),/멈춤 지도/); assert.deepEqual(errors,[]); } finally { await browser?.close(); await new Promise(resolve=>server.close(resolve)); }
});

test('첫 흐름을 바꾸면 피날레 문구와 리드 시각 레이어가 달라진다', async () => {
  configureLocalBrowserLibraries(); const server=serve(process.cwd()); let browser;
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try { browser=await chromium.launch({headless:true}); const page=await browser.newPage({viewport:{width:390,height:844}}); await page.goto(`http://127.0.0.1:${server.address().port}`); await page.getByRole('button',{name:'새로 시작하기'}).click(); await page.locator('.flow-button[data-flow="bell"]').click(); await page.getByRole('button',{name:'접근성 버튼으로 동작 완성'}).click(); while (!await page.locator('.finale-run').count()) { const assist=page.getByRole('button',{name:'접근성 버튼으로 동작 완성'}); if(await assist.count()) await assist.click(); else await page.locator('.flow-button:not([disabled])').first().click(); } assert.equal(await page.locator('.stage.lead-bell').count(),1); await page.getByRole('button',{name:'다음 장면으로'}).waitFor(); assert.match(await page.locator('.finish').innerText(),/종소리가 광장을 깨워요/); } finally { await browser?.close(); await new Promise(resolve=>server.close(resolve)); }
});
