import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';
import { configureLocalBrowserLibraries } from '../scripts/playwright-env.mjs';

function serve(root) {
  return createServer(async (request, response) => {
    const path = normalize(new URL(request.url, 'http://local').pathname).replace(/^([.][.][\/])+/, '');
    const file = join(root, path === '/' ? 'index.html' : path);
    try {
      await stat(file);
      const mime = {
        '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.wav':'audio/wav'
      };
      response.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream' });
      response.end(await readFile(file));
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
}

async function openGame(t, viewport = { width: 390, height: 844 }, pause = true) {
  configureLocalBrowserLibraries();
  const server = serve(process.cwd());
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
  } catch (error) {
    if (error.code === 'EPERM') {
      t.skip('로컬 포트 제한');
      return {};
    }
    throw error;
  }
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  await page.goto(`http://127.0.0.1:${server.address().port}`, { waitUntil: 'networkidle' });
  if (pause) await page.evaluate(() => window.__afterlight.pause());
  return { server, browser, page, errors };
}

const close = async ({ server, browser }) => {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
};

test('후반 경험치로 얻은 선택권을 직접 열고 능력 전후 수치와 획득 목록을 확인한다',async t=>{
  const env=await openGame(t,{width:360,height:640});if(!env.page)return;
  try{
    await env.page.getByRole('button',{name:'출동',exact:true}).click();
    await env.page.evaluate(()=>{const s=window.__afterlight.getState();s.act=3;s.xp=2;s.nextXp=3;s.drops=[{id:'test',x:s.player.x,y:s.player.y,age:0,value:2}];window.__afterlight.step(50);});
    assert.equal(await env.page.evaluate(()=>window.__afterlight.getState().phase),'playing');
    assert.match(await env.page.locator('#growth-button').textContent(),/능력 선택 1개/);
    await env.page.locator('#growth-button').click();assert.equal(await env.page.locator('.upgrade-delta').count(),3);
    const id=await env.page.locator('[data-upgrade]').first().getAttribute('data-upgrade');
    await env.page.locator('[data-upgrade]').first().click();
    assert.ok(await env.page.evaluate(id=>window.__afterlight.getState().upgrades.includes(id),id));
    assert.equal(await env.page.locator('#build-status').isVisible(),true);
    await env.page.locator('#guide').click();assert.ok((await env.page.locator('.ability-list').textContent()).includes('1단계'));
    assert.deepEqual(env.errors,[]);
  }finally{await close(env);}
});

test('본부 구매·추가 목표를 저장하고 새로 열어도 다음 출동 수치에 반영한다',async t=>{
  const env=await openGame(t,{width:360,height:640});if(!env.page)return;
  try{
    await env.page.evaluate(()=>{window.__afterlight.getState().profile.materials=12;});
    await env.page.locator('[data-action="base"]').click();
    await env.page.locator('[data-training="health"]').click();
    await env.page.locator('[data-contract="rescue"]').click();
    assert.equal(await env.page.evaluate(()=>window.__afterlight.getState().profile.materials),6);
    await env.page.reload({waitUntil:'networkidle'});await env.page.evaluate(()=>window.__afterlight.pause());
    await env.page.getByRole('button',{name:'출동',exact:true}).click();
    assert.equal(await env.page.evaluate(()=>window.__afterlight.getState().player.maxHp),13);
    assert.equal(await env.page.evaluate(()=>window.__afterlight.getState().contractId),'rescue');
    const box=await env.page.locator('#growth-button').boundingBox();assert.ok(box.y+box.height<=640);
    assert.deepEqual(env.errors,[]);
  }finally{await close(env);}
});

test('정비에서 세 개조가 작은 화면에 보이고 실제 클릭으로 다음 구조에 적용된다',async t=>{
  const env=await openGame(t,{width:360,height:640});if(!env.page)return;
  try{
    await env.page.getByRole('button',{name:'출동',exact:true}).click();
    await env.page.evaluate(()=>{const s=window.__afterlight.getState();s.phase='workshop';s.act=2;window.__afterlight.step(0);});
    assert.equal(await env.page.locator('[data-mod]').count(),3);
    for(const button of await env.page.locator('[data-mod]').all()){
      const bounds=await button.boundingBox();assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=360&&bounds.y+bounds.height<=640);
    }
    await env.page.locator('[data-mod="quick"]').click();
    assert.equal(await env.page.evaluate(()=>window.__afterlight.getState().burstMod),'quick');
    assert.equal(await env.page.evaluate(()=>window.__afterlight.getState().act),3);
    await env.page.locator('#burst-button').click();
    assert.equal(await env.page.evaluate(()=>window.__afterlight.getState().lanternCharge),35);
    assert.match(await env.page.locator('#burst-name').textContent(),/고속 충전/);
    assert.deepEqual(env.errors,[]);
  }finally{await close(env);}
});

test('정비·보스 음악은 실제 재생되며 음소거와 개별 음량이 장면 전환에도 유지된다',async t=>{
  const env=await openGame(t);if(!env.page)return;
  try{
    await env.page.getByRole('button',{name:'출동',exact:true}).click();
    await env.page.locator('#sfx').click();
    for(const [phase,act,track] of [['workshop',2,'rest'],['playing',4,'battle']]){
      await env.page.evaluate(({phase,act})=>{const s=window.__afterlight.getState();s.phase=phase;s.act=act;window.__afterlight.step(0);},{phase,act});
      await env.page.waitForTimeout(800);
      const audio=await env.page.evaluate(()=>window.__afterlight.audio());
      assert.equal(audio.track,track);assert.equal(audio.error,'');assert.ok(audio.time>.2);assert.ok(audio.rms>.01);
    }
    await env.page.locator('#music').click();
    await env.page.evaluate(()=>{const s=window.__afterlight.getState();s.phase='workshop';window.__afterlight.step(0);});
    await env.page.waitForTimeout(250);assert.equal((await env.page.evaluate(()=>window.__afterlight.audio())).paused,true);
    await env.page.locator('#guide').click();
    await env.page.locator('[data-volume="music"]').fill('23');await env.page.locator('[data-volume="sfx"]').fill('61');
    const levels=await env.page.evaluate(()=>window.__afterlight.audio());assert.equal(levels.musicVolume,.23);assert.equal(levels.effectVolume,.61);
    assert.deepEqual(env.errors,[]);
  }finally{await close(env);}
});

test('효과음을 꺼도 실제 WAV 음악 재생 시간과 음악 버스 신호가 증가한다',async t=>{
  const env=await openGame(t);
  if(!env.page)return;
  try{
    await env.page.getByRole('button',{name:'출동',exact:true}).click();
    await env.page.locator('#sfx').click();
    await env.page.waitForTimeout(1200);
    const first=await env.page.evaluate(()=>window.__afterlight.audio());
    await env.page.waitForTimeout(750);
    const second=await env.page.evaluate(()=>window.__afterlight.audio());
    assert.equal(second.context,'running');assert.equal(second.error,'');assert.equal(second.paused,false);
    assert.ok(second.time>first.time+.4);assert.ok(Math.max(first.rms,second.rms)>.015);
    await env.page.locator('#music').click();
    const muted=await env.page.evaluate(()=>window.__afterlight.audio());assert.equal(muted.paused,true);
    await env.page.locator('#music').click();await env.page.waitForTimeout(400);
    assert.equal((await env.page.evaluate(()=>window.__afterlight.audio())).paused,false);
    assert.deepEqual(env.errors,[]);
  }finally{await close(env);}
});

test('등불 폭발 버튼은 충전 후 클릭 가능하며 사용 뒤 재충전 상태로 돌아간다',async t=>{
  const env=await openGame(t);if(!env.page)return;
  try{
    await env.page.getByRole('button',{name:'출동',exact:true}).click();
    assert.equal(await env.page.locator('#burst-button').isEnabled(),false);
    await env.page.evaluate(()=>{const state=window.__afterlight.getState();state.lanternCharge=100;window.__afterlight.step(0);});
    await env.page.locator('#burst-button').click();
    const state=await env.page.evaluate(()=>({charge:window.__afterlight.getState().lanternCharge,used:window.__afterlight.getState().burstsUsed}));
    assert.equal(state.charge,0);assert.equal(state.used,1);
    assert.equal(await env.page.locator('#burst-button').isEnabled(),false);
    assert.deepEqual(env.errors,[]);
  }finally{await close(env);}
});

test('index.html 직접 실행에서도 출동과 음악 파일 재생이 가능하다',async t=>{
  const env=await openGame(t);if(!env.page)return;
  try{
    await env.page.goto(new URL('../index.html',import.meta.url).href,{waitUntil:'networkidle'});
    await env.page.getByRole('button',{name:'출동',exact:true}).click();
    await env.page.waitForTimeout(1000);
    const audio=await env.page.evaluate(()=>window.__afterlight.audio());
    assert.equal(audio.error,'');assert.equal(audio.paused,false);assert.ok(audio.time>.3);
    assert.equal(await env.page.locator('#burst-button').isVisible(),true);
    assert.deepEqual(env.errors,[]);
  }finally{await close(env);}
});

test('실제 캔버스 클릭으로 이동해 첫 주민을 구조한다',async t=>{
  const env=await openGame(t,{width:390,height:844},false);if(!env.page)return;
  try{
    await env.page.getByRole('button',{name:'출동',exact:true}).click();
    const box=await env.page.locator('#game-canvas').boundingBox();
    await env.page.mouse.click(box.x+box.width*.22,box.y+box.height*.73);
    await env.page.waitForFunction(()=>window.__afterlight.getState().carried>=1,{},{timeout:4000});
    const s=await env.page.evaluate(()=>({x:window.__afterlight.getState().player.x,charge:window.__afterlight.getState().lanternCharge}));
    assert.ok(s.x<.3);assert.ok(s.charge>=72);assert.deepEqual(env.errors,[]);
  }finally{await close(env);}
});

test('첫 화면은 캐릭터와 한 개의 스테이지 목표, 출동 버튼을 보여준다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    const text = await env.page.locator('.panel').innerText();
    for (const phrase of ['새벽빛', 'STAGE 1-1', '불씨 과수원', '누리를 구출하세요']) assert.match(text, new RegExp(phrase));
    assert.equal(await env.page.locator('.act-track span').count(), 4);
    assert.equal(await env.page.getByRole('button', { name: '출동' }).isVisible(), true);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('게임 방법은 그림과 익숙한 용어로 핵심 행동만 설명한다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    await env.page.getByRole('button', { name: '게임 방법', exact: true }).click();
    const guide = env.page.locator('#field-guide');
    assert.equal(await guide.isVisible(), true);
    const text = await guide.innerText();
    for (const phrase of ['주민 구조', '안전지대', '누리 구출', '자동 공격', '대시', '빛 조각', '붉은 경고']) assert.match(text, new RegExp(phrase));
    assert.equal(await guide.locator('.game-icon').count() >= 3, true);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('전체 안내 출동은 저장 여부와 무관하게 피오의 첫 행동 안내를 보여준다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    await env.page.getByRole('button', { name: '출동' }).click();
    const coach = env.page.locator('#coach');
    assert.equal(await coach.isVisible(), true);
    assert.match(await coach.innerText(), /주민 세 명/);
    assert.match(await env.page.locator('#objective').innerText(), /주민 구조 0\/3/);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('주민을 이은 대시는 연결선 전체로 적을 쓸고 전용 버튼과 보상을 보여준다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    await env.page.getByRole('button', { name: '출동' }).click();
    const result = await env.page.evaluate(() => {
      const state = window.__afterlight.getState();
      state.act = 2;
      state.player.x = .5; state.player.y = .72; state.move = { x: 0, y: -1 };
      state.player.hp = 8; state.player.maxHp = 9;
      state.carried = 3; state.residentEffects = ['medic', 'mechanic', 'scout'];
      state.history = Array.from({ length: 50 }, (_, index) => ({ x: .5 - index * .01, y: .72 }));
      state.enemies = [
        { id: 'a', type: 'chaser', x: .42, y: .72, hp: 7, maxHp: 7, radius: .025, speed: 0, damage: 0, age: 0, attackMs: 9999, phase: 0, mode: 'chase', modeMs: 0, targetX: 0, targetY: 0 },
        { id: 'b', type: 'chaser', x: .34, y: .72, hp: 7, maxHp: 7, radius: .025, speed: 0, damage: 0, age: 0, attackMs: 9999, phase: 0, mode: 'chase', modeMs: 0, targetX: 0, targetY: 0 },
        { id: 'c', type: 'chaser', x: .26, y: .72, hp: 7, maxHp: 7, radius: .025, speed: 0, damage: 0, age: 0, attackMs: 9999, phase: 0, mode: 'chase', modeMs: 0, targetX: 0, targetY: 0 }
      ];
      state.signals = []; state.dashCooldownMs = 0;
      window.__afterlight.dash(); window.__afterlight.step(20);
      const snapshot = window.__afterlight.getSnapshot();
      return {
        active: snapshot.trailStrikeActive,
        hits: snapshot.trailStrikeCount,
        enemies: window.__afterlight.getState().enemies.length,
        hp: window.__afterlight.getState().player.hp,
        cooldown: window.__afterlight.getState().dashCooldownMs
      };
    });
    assert.equal(await env.page.locator('#dash-label').innerText(), '빛줄기 대시');
    assert.equal(result.active, true);
    assert.equal(result.hits, 3);
    assert.equal(result.enemies, 0);
    assert.equal(result.hp, 9);
    assert.ok(result.cooldown < 4000);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('첫 귀환의 성장 선택에는 이름과 함께 서로 다른 그림·즉시 결과가 보인다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    await env.page.getByRole('button', { name: '출동' }).click();
    await env.page.evaluate(() => {
      const state = window.__afterlight.getState();
      state.player.x = .5; state.player.y = .52; state.carried = 3;
      state.trail = Array.from({ length: 3 }, () => ({ x: .5, y: .52 }));
      state.signals = [];
      window.__afterlight.step(20);
    });
    assert.equal(await env.page.locator('.choice').count(), 3);
    assert.equal(await env.page.locator('.choice .game-icon').count(), 3);
    const categories = await env.page.evaluate(() => window.__afterlight.getState().pendingChoices.map(id => {
      const attack = ['twin', 'pierce', 'bankshot'];
      const escort = ['orbit', 'trailguard', 'vital'];
      return attack.includes(id) ? 'attack' : escort.includes(id) ? 'escort' : 'mobility';
    }).sort());
    assert.deepEqual(categories, ['attack', 'escort', 'mobility']);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('2막 전에 세 호송 방식의 장점과 대가를 고르고 경로 보상을 비교한다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    await env.page.evaluate(() => {
      window.__afterlight.start(0, true);
      const state = window.__afterlight.getState();
      state.phase = 'tactic'; state.act = 2; state.banked = 3;
      window.__afterlight.step(0);
    });
    const tacticText = await env.page.locator('.tactic-panel').innerText();
    for (const phrase of ['대열 좁히기', '공격 강화', '안전 강화', '공격 속도 -12%', '이동 속도 -8%']) assert.match(tacticText, new RegExp(phrase));
    await env.page.locator('[data-tactic="assault"]').click();
    const cards = env.page.locator('.route-card');
    assert.equal(await cards.count(), 2);
    const text = await env.page.locator('.route-panel').innerText();
    for (const phrase of ['안전한 길', '위험한 지름길', 'HP +2', '부품 +2', '위험 증가']) assert.match(text, new RegExp(phrase.replace('+', '\\+')));
    await env.page.locator('[data-route="bold"]').click();
    assert.equal(await env.page.evaluate(() => window.__afterlight.getState().routeChoice), 'bold');
    assert.equal(await env.page.evaluate(() => window.__afterlight.getState().world.rightLit), true);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('3막 화면은 인물형 가족·불길·진행 게이지·열린 대문을 동시에 표시한다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    await env.page.evaluate(() => {
      window.__afterlight.start(0, true);
      const state = window.__afterlight.getState();
      state.act = 3; state.guideStep = 5; state.world.gateOpen = true; state.world.leftLit = true;
      state.rescueSites = [
        { id: 'a', label: '가족 우선 · 회복/방패', x: .18, y: .4, count: 2, progressMs: 900, complete: false },
        { id: 'b', label: '수리소부터 확보 · 속도/부품', x: .82, y: .4, count: 3, progressMs: 0, complete: false }
      ];
      state.hazards = [{ x: .5, y: .3, radius: .07, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' }];
      window.__afterlight.step(0);
    });
    assert.match(await env.page.locator('#objective').innerText(), /구조 지점 0\/2/);
    const pixels = await env.page.locator('#game-canvas').evaluate(canvas => {
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      return Array.from(data).filter((_, index) => index % 4 === 3 && data[index] > 0).length;
    });
    assert.ok(pixels > 10000);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('3막의 두 우선 선택은 선택 후 효과와 추가 위험을 화면에 각각 보여준다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    const choosePriority = async id => env.page.evaluate(priorityId => {
      window.__afterlight.reset();
      window.__afterlight.start(0, true);
      const state = window.__afterlight.getState();
      state.act = 3; state.guideStep = 5; state.world.gateOpen = true;
      state.rescueSites = [
        { id: 'family-a', label: '가족 우선 · 회복/방패', x: .18, y: .4, count: 2, progressMs: 0, complete: false },
        { id: 'family-b', label: '수리소부터 확보 · 속도/부품', x: .82, y: .4, count: 3, progressMs: 0, complete: false }
      ];
      state.hazards = [
        { x: .2, y: .56, radius: .05, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' },
        { x: .8, y: .56, radius: .05, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' }
      ];
      state.enemies = []; state.signals = []; state.carried = 0; state.trail = [];
      const site = state.rescueSites.find(item => item.id === priorityId);
      state.player.x = site.x; state.player.y = site.y; state.player.invulnerableMs = 10000;
      for (let index = 0; index < 54; index++) window.__afterlight.step(50);
      const result = window.__afterlight.getState();
      return {
        familyFirst: result.familyFirst,
        shieldReady: result.shieldReady,
        materials: result.profile.materials,
        spitters: result.enemies.filter(enemy => enemy.type === 'spitter').length,
        hazards: result.hazards.length
      };
    }, id);

    const safety = await choosePriority('family-a');
    assert.equal(safety.familyFirst, 'family-a');
    assert.equal(safety.shieldReady, true);
    assert.equal(safety.hazards, 1);
    assert.match(await env.page.locator('#objective').innerText(), /구조 지점 1\/2/);

    const speed = await choosePriority('family-b');
    assert.equal(speed.familyFirst, 'family-b');
    assert.equal(speed.materials, 2);
    assert.equal(speed.spitters, 2);
    assert.match(await env.page.locator('#objective').innerText(), /구조 지점 1\/2/);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('4막은 세 불꽃 기둥 목표를 먼저 보여주고 보스 안내와 혼동되지 않는다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    await env.page.evaluate(() => {
      window.__afterlight.start(0, true);
      const state = window.__afterlight.getState();
      state.act = 4; state.bossSpawned = true; state.bossUnlocked = false;
      state.rescueSites = [
        { id: 's1', kind: 'seal', label: '왼쪽 불씨 기둥', x: .18, y: .38, count: 0, progressMs: 0, complete: false },
        { id: 's2', kind: 'seal', label: '오른쪽 불씨 기둥', x: .82, y: .38, count: 0, progressMs: 0, complete: false },
        { id: 's3', kind: 'seal', label: '아래쪽 불씨 기둥', x: .5, y: .78, count: 0, progressMs: 0, complete: false }
      ];
      state.enemies = [{ id: 'boss', type: 'boss', x: .5, y: .3, hp: 600, maxHp: 600, speed: 0, radius: .067, damage: 2, age: 0, attackMs: 9999, phase: 0, mode: 'recover', modeMs: 9999, targetX: 0, targetY: 0 }];
      window.__afterlight.step(0);
    });
    const text = await env.page.locator('#objective').innerText();
    assert.match(text, /불꽃 기둥 끄기 0\/3/);
    assert.doesNotMatch(text, /훈련/);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('밤의 상황과 습격 예고는 HUD와 전장 경고로 즉시 구분된다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    await env.page.evaluate(() => {
      window.__afterlight.start(0, false, { conditionId: 'spreading-fire', seed: 9191 });
      const state = window.__afterlight.getState();
      state.act = 2;
      state.routeChoice = 'safe';
      state.patternOrder = ['crossfire'];
      state.patternIndex = 0;
      state.nextPatternAt = 0;
      state.signals = [];
      state.player.invulnerableMs = 10000;
      window.__afterlight.step(20);
    });
    const chip = env.page.locator('#condition-chip');
    assert.match(await chip.innerText(), /중앙에서 벗어나세요/);
    assert.equal(await chip.evaluate(element => element.classList.contains('warning')), true);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}x${viewport.height} 화면에서 핵심 UI가 잘리지 않고 버튼이 클릭된다`, async t => {
    const env = await openGame(t, viewport, false);
    if (!env.page) return;
    try {
      const box = await env.page.locator('#game-canvas').boundingBox();
      assert.ok(box.width > viewport.width - 30);
      assert.ok(box.height > 300);
      const bodySize = await env.page.locator('body').evaluate(element => ({ scroll: element.scrollHeight, client: element.clientHeight }));
      assert.ok(bodySize.scroll <= bodySize.client + 1, `body 높이 초과: ${JSON.stringify(bodySize)}`);
      await env.page.getByRole('button', { name: '출동' }).click();
      assert.equal(await env.page.evaluate(() => window.__afterlight.getState().phase), 'playing');
      assert.deepEqual(env.errors, []);
    } finally { await close(env); }
  });
}
