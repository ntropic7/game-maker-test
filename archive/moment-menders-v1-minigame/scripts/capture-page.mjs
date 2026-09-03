import { createServer } from 'node:http';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';
import { configureLocalBrowserLibraries } from './playwright-env.mjs';

const root = process.cwd();
configureLocalBrowserLibraries(root);
const screenshots = join(root, 'artifacts');
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.svg':'image/svg+xml', '.woff2':'font/woff2' };
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const relative = normalize(decodeURIComponent(url.pathname)).replace(/^([.][.][\\/])+/, '');
  const file = join(root, relative === '/' ? 'index.html' : relative);
  try { await stat(file); response.writeHead(200, {'content-type':mime[extname(file)] || 'application/octet-stream'}); response.end(await readFile(file)); }
  catch { response.writeHead(404); response.end('Not found'); }
});
let motionCaptureIndex=0;
async function completeScene(page) { while (!await page.getByRole('button',{name:/다음 장면으로|멈춤 지도 보기/}).count()) { if (await page.locator('.finale-live').count()) { await page.screenshot({path:join(screenshots,`finale-motion-${++motionCaptureIndex}.png`)}); await page.getByRole('button',{name:/다음 장면으로|멈춤 지도 보기/}).waitFor(); continue; } const assist=page.getByRole('button',{name:'접근성 버튼으로 동작 완성'}); if (await assist.count()) await assist.click(); else await page.locator('.flow-button:not([disabled])').first().click(); } }
await new Promise((resolve) => server.listen(4173, '127.0.0.1', resolve));
let browser;
try {
  await mkdir(screenshots, { recursive:true });
  browser = await chromium.launch({headless:true}); const page = await browser.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:1 });
  const errors=[]; page.on('pageerror', (error) => errors.push(error.message)); page.on('response',(response)=>{if(response.status()>=400)errors.push(`${response.status()} ${response.url()}`);});
  await page.goto('http://127.0.0.1:4173', {waitUntil:'networkidle'}); await page.screenshot({path:join(screenshots,'title.png')});
  await page.getByRole('button',{name:'새로 시작하기'}).click(); await page.screenshot({path:join(screenshots,'scene1.png')});
  // 보조 버튼도 접근 가능한 실제 UI 입력이며, 장면을 건너뛰지 않는다.
  await page.locator('.flow-button:not([disabled])').first().click(); await page.getByRole('button',{name:'접근성 버튼으로 동작 완성'}).click(); await page.screenshot({path:join(screenshots,'partial.png')});
  for (let scene=0; scene<3; scene++) { await completeScene(page); if (scene<2) { await page.getByRole('button',{name:'다음 장면으로'}).click(); await page.screenshot({path:join(screenshots,`scene${scene+2}.png`)}); } }
  await page.screenshot({path:join(screenshots,'finale.png')});
  await page.getByRole('button',{name:'멈춤 지도 보기'}).click(); await page.screenshot({path:join(screenshots,'map-ending.png')});
  await page.getByRole('button',{name:'처음부터 다시 보기'}).click(); await page.locator('.flow-button[data-flow="bell"]').click(); await page.getByRole('button',{name:'접근성 버튼으로 동작 완성'}).click(); while (!await page.locator('.finale-live').count()) { const assist=page.getByRole('button',{name:'접근성 버튼으로 동작 완성'}); if(await assist.count()) await assist.click(); else await page.locator('.flow-button:not([disabled])').first().click(); } await page.screenshot({path:join(screenshots,'lead-bell-finale-motion.png')});
  if (errors.length) throw new Error(`브라우저 오류: ${errors.join(' | ')}`);
  console.log('UI screenshots captured; runtime errors: 0');
} finally { await browser?.close(); await new Promise((resolve) => server.close(resolve)); }
