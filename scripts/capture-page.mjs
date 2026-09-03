import { createServer } from 'node:http';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';
import { configureLocalBrowserLibraries } from './playwright-env.mjs';

const root = process.cwd();
const out = join(root, 'artifacts');
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png'
};
const server = createServer(async (request, response) => {
  const relative = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname)).replace(/^([.][.][\/])+/, '');
  const file = join(root, relative === '/' ? 'index.html' : relative);
  try {
    await stat(file);
    response.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream' });
    response.end(await readFile(file));
  } catch {
    response.writeHead(404);
    response.end('Not found');
  }
});
let useFileProtocol = false;

configureLocalBrowserLibraries(root);
try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
} catch (error) {
  if (error.code === 'EPERM') {
    useFileProtocol = true;
    console.log('로컬 포트가 제한되어 file:// 방식으로 캡처합니다.');
  } else throw error;
}

let browser;
try {
  if (!server.listening && !useFileProtocol) process.exit();
  await mkdir(out, { recursive: true });
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  const pageUrl = useFileProtocol ? new URL('../index.html', import.meta.url).href : `http://127.0.0.1:${server.address().port}`;
  await page.goto(pageUrl, { waitUntil: 'networkidle' });
  await page.evaluate(() => window.__afterlight.pause());

  await page.screenshot({ path: join(out, 'afterlight-v06-01-title.png') });
  await page.getByRole('button', { name: '게임 방법', exact: true }).click();
  await page.screenshot({ path: join(out, 'afterlight-v06-02-game-guide.png') });
  await page.getByRole('button', { name: '도움말 닫기' }).click();
  await page.getByRole('button', { name: '출동' }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(out, 'afterlight-v06-03-first-rescue.png') });

  await page.evaluate(() => {
    const state = window.__afterlight.getState();
    state.phase = 'tactic'; state.act = 2; state.banked = 3;
    window.__afterlight.step(0);
  });
  await page.screenshot({ path: join(out, 'afterlight-v06-04-tactic-choice.png') });
  await page.locator('[data-tactic="assault"]').click();
  await page.screenshot({ path: join(out, 'afterlight-v06-05-route-choice.png') });
  await page.locator('[data-route="bold"]').click();
  await page.evaluate(() => {
    const state = window.__afterlight.getState();
    state.carried = 6;
    state.history = Array.from({ length: 70 }, (_, index) => ({ x: .58 - index * .004, y: .72 - index * .003 }));
    window.__afterlight.step(20);
  });
  await page.screenshot({ path: join(out, 'afterlight-v06-06-risk-route.png') });

  await page.evaluate(() => {
    const state = window.__afterlight.getState();
    state.activePattern = { id: 'crossfire', remainingMs: 1700, totalMs: 1950 };
    window.__afterlight.step(0);
  });
  await page.screenshot({ path: join(out, 'afterlight-v06-07-crossfire-warning.png') });

  await page.evaluate(() => {
    const state = window.__afterlight.getState();
    state.act = 3; state.guideStep = 5; state.world.gateOpen = true;
    state.rescueSites = [
      { id: 'a', label: '가족 구조', x: .18, y: .4, count: 2, progressMs: 1200, complete: false },
      { id: 'b', label: '수리소 확보', x: .82, y: .4, count: 3, progressMs: 0, complete: false }
    ];
    state.hazards = [{ x: .5, y: .3, radius: .07, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' }];
    state.enemies = []; state.signals = []; state.carried = 0; state.trail = [];
    window.__afterlight.step(0);
  });
  await page.screenshot({ path: join(out, 'afterlight-v06-08-family-rescue.png') });

  await page.evaluate(() => {
    const state = window.__afterlight.getState();
    state.rescueSites = [
      { id: 'family-a', label: '가족 구조', x: .18, y: .4, count: 2, progressMs: 0, complete: false },
      { id: 'family-b', label: '수리소 확보', x: .82, y: .4, count: 3, progressMs: 0, complete: false }
    ];
    state.hazards = [
      { x: .2, y: .56, radius: .05, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' },
      { x: .8, y: .56, radius: .05, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' }
    ];
    state.player.x = .18; state.player.y = .4; state.player.invulnerableMs = 10000;
    for (let index = 0; index < 54; index++) window.__afterlight.step(50);
  });
  await page.screenshot({ path: join(out, 'afterlight-v06-09-family-safe-result.png') });

  await page.evaluate(() => {
    window.__afterlight.reset();
    window.__afterlight.start(0, true);
    const state = window.__afterlight.getState();
    state.act = 3; state.guideStep = 5; state.world.gateOpen = true;
    state.rescueSites = [
      { id: 'family-a', label: '가족 구조', x: .18, y: .4, count: 2, progressMs: 0, complete: false },
      { id: 'family-b', label: '수리소 확보', x: .82, y: .4, count: 3, progressMs: 0, complete: false }
    ];
    state.hazards = [
      { x: .2, y: .56, radius: .05, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' },
      { x: .8, y: .56, radius: .05, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' }
    ];
    state.enemies = []; state.signals = []; state.carried = 0; state.trail = [];
    state.player.x = .82; state.player.y = .4; state.player.invulnerableMs = 10000;
    for (let index = 0; index < 54; index++) window.__afterlight.step(50);
  });
  await page.screenshot({ path: join(out, 'afterlight-v06-10-repair-station-result.png') });
  await page.waitForTimeout(1500);

  await page.evaluate(() => {
    const state = window.__afterlight.getState();
    state.act = 4; state.bossSpawned = true; state.bossUnlocked = false;
    state.rescueSites = [
      { id: 's1', kind: 'seal', label: '왼쪽 불씨 기둥', x: .18, y: .38, count: 0, progressMs: 900, complete: false },
      { id: 's2', kind: 'seal', label: '오른쪽 불씨 기둥', x: .82, y: .38, count: 0, progressMs: 0, complete: false },
      { id: 's3', kind: 'seal', label: '아래쪽 불씨 기둥', x: .5, y: .78, count: 0, progressMs: 0, complete: false }
    ];
    state.enemies = [{ id: 'boss', type: 'boss', x: .5, y: .3, hp: 600, maxHp: 600, speed: 0, radius: .067, damage: 2, age: 0, attackMs: 9999, phase: 0, mode: 'recover', modeMs: 9999, targetX: 0, targetY: 0 }];
    window.__afterlight.step(0);
  });
  await page.screenshot({ path: join(out, 'afterlight-v06-11-boss-pillars.png') });

  await page.evaluate(() => {
    const state = window.__afterlight.getState();
    state.bossUnlocked = true; state.bossEnraged = true; state.bossFinale = true; state.world.dawn = .8;
    state.rescueSites = state.rescueSites.map(site => ({ ...site, complete: true, progressMs: 2500 }));
    state.enemies = [{ ...state.enemies[0], hp: 150, mode: 'rakewindup', modeMs: 700, targetX: -.35, targetY: .7 }];
    window.__afterlight.step(0);
  });
  await page.screenshot({ path: join(out, 'afterlight-v06-12-boss-finale.png') });

  await page.evaluate(() => {
    const state = window.__afterlight.getState();
    state.phase = 'gear'; state.banked = 14; state.kills = 31; state.routeChoice = 'bold';
    state.runMs = 214000; state.conditionId = 'spreading-fire'; state.tacticId = 'assault';
    state.profile.materials = 18; state.profile.rescued = ['누리'];
    window.__afterlight.step(0);
  });
  await page.screenshot({ path: join(out, 'afterlight-v06-13-nuri-rescued.png') });
  await page.locator('[data-gear="pike"]').click();
  await page.screenshot({ path: join(out, 'afterlight-v06-14-replay-record.png') });
  if (errors.length) throw new Error(`브라우저 오류: ${errors.join(' | ')}`);
  console.log('Afterlight Caravan v0.6 모바일 캡처 14장 완료');
} catch (error) {
  if (/Operation not permitted|sandbox_host_linux/.test(String(error?.message) + String(error?.log))) {
    console.error('캡처 중단: 이 실행 환경이 Chromium 프로세스를 차단했습니다. 일반 터미널에서는 npm run capture로 실행할 수 있습니다.');
    process.exitCode = 2;
  } else throw error;
} finally {
  await browser?.close();
  if (server.listening) await new Promise(resolve => server.close(resolve));
}
