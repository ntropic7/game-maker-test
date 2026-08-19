import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium, devices } from '@playwright/test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const artifactDir = resolve(root, 'artifacts');
await mkdir(artifactDir, { recursive: true });

const condaLibraryPath = process.env.CONDA_PREFIX ? resolve(process.env.CONDA_PREFIX, 'lib') : '';
const browser = await chromium.launch({
  headless: true,
  env: {
    ...process.env,
    LD_LIBRARY_PATH: [condaLibraryPath, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':')
  }
});
const context = await browser.newContext({ ...devices['iPhone 13'], locale: 'ko-KR' });
const page = await context.newPage();
const runtimeErrors = [];
page.on('pageerror', error => runtimeErrors.push(error.message));
page.on('console', message => { if (message.type() === 'error') runtimeErrors.push(message.text()); });
page.on('requestfailed', request => runtimeErrors.push(`${request.url()}: ${request.failure()?.errorText}`));

try {
  await page.goto(pathToFileURL(resolve(root, 'index.html')).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(artifactDir, 'haesol-debug.png'), fullPage: true });
  const initialCellCount = await page.locator('#board .cell').count();
  console.log(`Initial render: ${initialCellCount} cells, errors: ${runtimeErrors.join(' | ') || 'none'}`);
  assert.equal(initialCellCount, 54, '지도는 54칸이어야 한다');
  await page.screenshot({ path: resolve(artifactDir, 'haesol-help.png'), fullPage: true });

  if (await page.locator('#help-dialog[open]').count()) await page.locator('#help-dialog button[value="close"]').click();
  const firstFacilityCells = await page.locator('#board .cell.facility').evaluateAll(cells => cells.map(cell => [...cell.parentElement.children].indexOf(cell)));
  assert((await page.locator('#board .cell.available').count()) > 0, '추천 전에도 배치 가능 칸이 보여야 한다');
  assert.match(await page.locator('#placement-count').textContent(), /노란 시작점 [1-9]/, '현재 회전에 합법 위치 수가 보여야 한다');
  assert.equal(await page.locator('#offers .card').count(), 3, '작업 차량 부품함은 3칸이어야 한다');
  assert.equal(await page.locator('#next-cards .next-card').count(), 3, '다음 공급 3장이 항상 보여야 한다');
  assert.match(await page.locator('#offers').textContent(), /분배기/, '첫 공급 계획의 분배기 카드가 보여야 한다');
  assert.equal(await page.locator('#operator-portrait').getAttribute('class'), 'expression-calm', '작전 시작 표정은 평온해야 한다');
  assert.match(await page.locator('#fire-alert').textContent(), /화재 2칸 확산 경보/, '화재 목표와 남은 위기 시간이 보여야 한다');
  assert((await page.locator('#board .cell.fire').evaluateAll(cells => cells.every(cell => getComputedStyle(cell).animationName !== 'none'))), '화재 두 칸은 움직여야 한다');
  assert.equal(await page.locator('#music-toggle').getAttribute('aria-pressed'), 'true', '음악은 별도로 끌 수 있어야 한다');
  assert.equal(await page.locator('#sfx-toggle').getAttribute('aria-pressed'), 'true', '효과음은 별도로 끌 수 있어야 한다');
  await page.locator('#music-toggle').click();
  assert.equal(await page.locator('#music-toggle').getAttribute('aria-pressed'), 'false', '음악 끄기 상태가 반영되어야 한다');
  await page.locator('#music-toggle').click();
  const rerouteTurn = await page.locator('#turn-count').textContent();
  const beforeHand = await page.locator('#offers').textContent();
  await page.locator('#reroute').click();
  assert.notEqual(await page.locator('#offers').textContent(), beforeHand, '리라우트는 선택 카드와 다음 1을 교환한다');
  assert.equal(await page.locator('#turn-count').textContent(), rerouteTurn, '리라우트는 턴을 소모하지 않는다');
  assert.equal(await page.locator('#reroute').isDisabled(), true, '리라우트는 한 번만 가능하다');
  await page.locator('#retry').click();
  assert.equal(await page.locator('#supply-plan').textContent(), '공급 계획 B', '재도전은 다른 공급 계획을 보여야 한다');
  assert.equal(await page.locator('#reroute').isDisabled(), false, '새 작전에서는 리라우트를 다시 사용할 수 있어야 한다');
  await page.screenshot({ path: resolve(artifactDir, 'haesol-start.png'), fullPage: true });

  await page.locator('#board .cell.substation').click();
  assert((await page.locator('#placement-rules .fail').count()) > 0, '불가능한 위치는 실패 조건을 설명해야 한다');
  assert.match(await page.locator('#instruction').textContent(), /판정표에서 실패한 조건/);
  await page.screenshot({ path: resolve(artifactDir, 'haesol-invalid.png'), fullPage: true });

  await page.locator('#hint').click();
  assert.equal(await page.locator('#confirm').isEnabled(), true, '추천 위치는 확정 가능해야 한다');
  assert((await page.locator('#board .preview.valid').count()) > 0, '합법 미리보기가 보여야 한다');
  await page.screenshot({ path: resolve(artifactDir, 'haesol-preview.png'), fullPage: true });

  for (let turn = 0; turn < 7; turn++) {
    assert((await page.locator('#board .cell.available').count()) > 0, `${turn + 1}턴 추천 전 합법 위치`);
    if (turn > 0) await page.locator('#hint').click();
    await page.locator('#confirm').click();
    if (turn === 0) {
      assert.equal(await page.locator('#operator-portrait').getAttribute('class'), 'expression-alert', '첫 연결 뒤 미나는 집중 표정으로 바뀌어야 한다');
      assert.match(await page.locator('#event-toast').textContent(), /전력 연결/);
      assert((await page.locator('#board .power-pulse').count()) > 0, '새 전력 칸에 연결 펄스가 생겨야 한다');
      await page.screenshot({ path: resolve(artifactDir, 'haesol-connection-vfx.png'), fullPage: true });
    }
    if (turn === 1) {
      assert.equal(await page.locator('#operator-portrait').getAttribute('class'), 'expression-cheer', '소방서 구조 뒤 미나는 환호해야 한다');
      assert.equal(await page.locator('#board .cell.fire').count(), 0, '소방서 구조 뒤 화재가 제거되어야 한다');
      assert.match(await page.locator('#event-toast').textContent(), /화재 진압/);
      assert.equal(await page.locator('#event-vfx.fire-out').count(), 1, '화재 위치에 진압 연출이 생겨야 한다');
      await page.screenshot({ path: resolve(artifactDir, 'haesol-fire-out.png'), fullPage: true });
    }
  }
  await page.locator('#result:not([hidden])').waitFor();
  assert.equal(await page.locator('#result-title').textContent(), '해솔동 복구 성공!');
  assert.equal(await page.locator('#rescue-count').textContent(), '3 / 3');
  assert.equal(await page.locator('#result-stars').textContent(), '★ ★ ☆');
  assert.equal(await page.locator('#districts .district:not(:disabled)').count(), 2, '승리하면 다음 구역이 해금되어야 한다');
  assert.match(await page.locator('#next-preview').textContent(), /푸른시장 · 골든타임/);
  await page.screenshot({ path: resolve(artifactDir, 'haesol-win.png'), fullPage: true });
  await page.locator('#next-district').click();
  assert.equal(await page.locator('body').getAttribute('data-theme'), 'market');
  assert.equal(await page.locator('#mission-title').textContent(), '골든타임');
  assert.match(await page.locator('#operation-rule').textContent(), /위기 0이면 즉시 실패/);
  assert.match(await page.locator('#operation-rule').evaluate(el => getComputedStyle(el).backgroundImage), /market-rain/, '두 번째 구역은 시장 장식을 사용한다');
  assert.equal(await page.locator('#board .cell').count(), 54);
  assert((await page.locator('#board .cell.available').count()) > 0, '두 번째 구역도 추천 전 플레이 가능해야 한다');
  const secondFacilityCells = await page.locator('#board .cell.facility').evaluateAll(cells => cells.map(cell => [...cell.parentElement.children].indexOf(cell)));
  assert.notDeepEqual(secondFacilityCells, firstFacilityCells, '두 번째 구역은 시설 배치가 달라야 한다');
  await page.screenshot({ path: resolve(artifactDir, 'haesol-next-district.png'), fullPage: true });

  for (let turn = 0; turn < 6; turn++) {
    await page.locator('#hint').click();
    assert.equal(await page.locator('#confirm').isEnabled(), true, `푸른시장 ${turn + 1}턴 추천 위치`);
    await page.locator('#confirm').click();
  }
  await page.locator('#result:not([hidden])').waitFor();
  assert.equal(await page.locator('#result-title').textContent(), '푸른시장 복구 성공!');
  assert.match(await page.locator('#result-stars').textContent(), /★ ★/, '리라우트 없이 복구 별을 획득해야 한다');
  await page.screenshot({ path: resolve(artifactDir, 'market-win.png'), fullPage: true });
  await page.locator('#next-district').click();
  assert.equal(await page.locator('body').getAttribute('data-theme'), 'night');
  assert.match(await page.locator('#operation-rule').textContent(), /두 칸짜리 주택/);
  assert.equal(await page.locator('#board .cell.facility.cell-house').count(), 2, '별빛골목 주택은 두 칸을 막아야 한다');
  await page.locator('#retry').click();
  assert.equal(await page.locator('#supply-plan').textContent(), '공급 계획 B');
  for (let turn = 0; turn < 6; turn++) {
    await page.locator('#hint').click();
    assert.equal(await page.locator('#confirm').isEnabled(), true, `별빛골목 ${turn + 1}턴 추천 위치`);
    await page.locator('#confirm').click();
    if (turn === 0) {
      assert.equal(await page.locator('#facilities .facility-house.rescued').count(), 1, '공급 B에서는 주택을 가장 먼저 구조한다');
      assert.equal(await page.locator('#board .cell.facility.cell-house').count(), 0, '구조한 주택의 두 칸이 모두 열린다');
      await page.screenshot({ path: resolve(artifactDir, 'starlight-house-open.png'), fullPage: true });
    }
  }
  await page.locator('#result:not([hidden])').waitFor();
  assert.equal(await page.locator('#result-title').textContent(), '별빛골목 복구 성공!');
  assert.match(await page.locator('#result-stars').textContent(), /★ ★/, '주택 먼저 구조 보너스를 획득해야 한다');
  await page.screenshot({ path: resolve(artifactDir, 'starlight-win.png'), fullPage: true });
  assert.deepEqual(runtimeErrors, [], `브라우저 오류: ${runtimeErrors.join(' | ')}`);
  console.log('Browser flow OK: all 3 operations won, two supply plans exercised, fire/hospital/two-cell-house rules verified, 0 runtime errors');
} finally {
  await browser.close();
}
