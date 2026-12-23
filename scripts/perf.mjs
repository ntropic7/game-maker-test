// 성능 계측: 헤드리스 Chromium 390×844@2에서 밤의 물결·한밤 밀집·보스전 동안 __afterlight.fps()의 renderMs·simMs와
// 실제 rAF 프레임 간격(p50/p95/최대)을 잰다. CPU 스로틀 1×와 4×(설계 §11 기준) 두 번 돈다.
// v0.13: 밤 차원(--night orchard|ferry|both). 나루 체크포인트 = 처음 강 건너기·물결 1·풀린 배다리(배다리 닫힘)·물결 2·보스 직전·
// 해오라기전(입장 직후·한참 뒤). 설계 B10: 나루 p95 ≤ 12ms, 최대 < 50ms(미리 굽기 확인).
// 사용법: npm run build && node scripts/node20.mjs scripts/perf.mjs [--night both] [--throttle 1,4] [--json out.json]
// 주의: 헤드리스 소프트웨어 렌더링(SwiftShader 등)은 휴대폰 GPU·열·전력 조건과 다르다. 이 수치는 상대 비교용이며 기기 성능 증거가 아니다.
import { writeFile } from 'node:fs/promises';
import { launch } from './browser.mjs';

const opt = name => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : null);
const jsonOut = opt('json');
const NIGHT_ARG = opt('night') || 'both';
const THROTTLES = (opt('throttle') || '1,4').split(',').map(Number);
// v0.22 QA 2차: --infuse면 체크포인트마다 재기 직전에 빛 머금기를 켠다(금빛 탄·고리·설치물 불꽃이 그려지는 최악 경우, 설계 §13 성능)
const INFUSE = process.argv.includes('--infuse');
const SAMPLE_SECONDS = 4;
// 밤마다 판을 여는 방법과 체크포인트. 나루는 계획을 다 적어 start()로 연다(타이틀 버튼은 F16 때문에 과수원으로 간다).
const NIGHT_SETUP = {
  orchard: {
    start: null,
    // v0.21 10분 3막 장면표(NIGHT_BEATS, Core-R): 물결 1:00 포위 · 2:15 몰려옴 · 3:10 왕밤송이 · 3:40 2막(쉼표 10초) · 4:20 판 중 사건 · 5:10 돌진 띠 ·
    // 6:40 왕거미 · 7:20 3막(쉼표) · 7:30 멧돼지 떼·빛갉이 포위 · 7:50 섞임 · 8:20 큰 멧돼지 · 8:45 보스 직전 정점 · 9:00 보스. 설계 §11: 3막 최대 적에서 시뮬 ≤ 2ms
    checkpoints: [[63, 'wave 1 ring (t≈63s)'], [140, 'wave 2 surge (t≈140s)'], [200, 'midboss kingBurr (t≈200s)'], [270, 'act 2 event active (t≈270s)'], [315, 'wave 3 stream + wisps (t≈315s)'], [410, 'midboss queenSpider (t≈410s)'], [475, 'act 3 wave 4 mixed + boars (t≈475s)'], [525, 'act 3 peak before boss (t≈525s)'], [560, 'boss fight (t≈560s)']],
  },
  ferry: {
    start: { night: 'ferry', event: 'fogBridge', slot80: 'neoul', firstVisit: true, firstNight: false },
    checkpoints: [[60, 'ferry crossings (t≈60s)'], [121, 'ferry wave 1 (t≈121s)'], [150, 'fogBridge closed (t≈150s)'], [182, 'ferry wave 2 (t≈182s)'], [212, 'ferry peak before heron (t≈212s)'], [228, 'heron arrives (t≈228s)'], [255, 'heron fight (t≈255s)']],
  },
};

async function measure(page, label) {
  return page.evaluate(async ({ label, seconds }) => {
    const a = window.__afterlight;
    const frames = [];
    const render = [];
    const sim = [];
    const work = []; // 프레임마다 렌더 구간 원시값의 합(ms) — B10 "p95 ≤ 12ms, 최대 < 50ms"는 이 값으로 본다(rAF 간격은 헤드리스·공유 CPU 영향이 크다)
    let enemies = 0;
    let shots = 0;
    let particles = 0;
    let last = performance.now();
    const end = last + seconds * 1000;
    await new Promise(done => {
      const tick = now => {
        frames.push(now - last);
        last = now;
        const f = a.fps();
        render.push(f.renderMs);
        sim.push(f.simMs);
        if (a.state) {
          enemies = Math.max(enemies, a.state.enemies.length);
          shots = Math.max(shots, a.state.shots.length);
        }
        const stats = a.render();
        particles = Math.max(particles, stats.particles);
        if (stats.raw) work.push(Object.values(stats.raw).reduce((sum, v) => sum + (Number.isFinite(v) ? v : 0), 0));
        if (now < end && a.scene === 'night') requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });
    const q = (list, p) => { const s = [...list].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
    const r2 = v => (v == null ? null : Math.round(v * 100) / 100);
    frames.shift();
    return {
      label,
      night: a.state?.night?.id ?? null,
      t: Math.round(a.state?.t ?? -1),
      boss: a.state?.boss?.state ?? null,
      frames: frames.length,
      frameP50: r2(q(frames, 0.5)),
      frameP95: r2(q(frames, 0.95)),
      frameMax: r2(Math.max(...frames)),
      workP50: r2(q(work, 0.5)),
      workP95: r2(q(work, 0.95)),
      workMax: r2(work.length ? Math.max(...work) : null),
      renderMsP50: r2(q(render, 0.5)),
      renderMsMax: r2(Math.max(...render)),
      simMsP50: r2(q(sim, 0.5)),
      simMsMax: r2(Math.max(...sim)),
      peakEnemies: enemies,
      peakShots: shots,
      peakParticles: particles,
      fps: a.fps().value,
    };
  }, { label, seconds: SAMPLE_SECONDS });
}

async function session(throttle, night = 'orchard') {
  const setup = NIGHT_SETUP[night];
  const env = await launch({ width: 390, height: 844 });
  const { page } = env;
  const results = [];
  try {
    if (throttle > 1) {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
    }
    await page.goto(env.url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__afterlight);
    await page.evaluate(() => { window.__afterlight.resetProfile(); localStorage.setItem('afterlight-lantern-v1', JSON.stringify({ version: 1, runs: 1, tutorialDone: true })); });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__afterlight && document.querySelector('#start-btn'));
    await page.evaluate(() => window.__afterlight.setStory?.(false)); // v0.26부터 업데이트 뒤 한 번 이야기가 시작 화면을 덮는다
    // 기본 상한(렌더 배율 1.5)에 고정해 잰다. 실제 게임은 프레임이 밀리면 배율을 1까지 자동으로 낮춘다.
    await page.evaluate(dpr => window.__afterlight.lockQuality(dpr), Number(process.env.PERF_DPR || 1.5));
    const begin = () => page.evaluate(opts => { if (opts) window.__afterlight.start(opts); }, setup.start);
    if (setup.start) await begin();
    else await page.click('#start-btn');
    // timid는 적을 가장 많이 쌓는다(최대 부하). 판이 끝나지 않게 계측 중에는 하트를 건드리지 않고 봇 회피에 맡긴다.
    await page.evaluate(() => window.__afterlight.autoplay('timid'));
    const forwardTo = t => page.evaluate(target => {
      const a = window.__afterlight;
      for (let i = 0; i < 2000 && a.scene === 'night' && a.state.t < target; i++) a.fastForward(0.25);
      return a.scene;
    }, t);
    // 머금기를 켠 채로 잴 때: 판 시계 기준 60초 동안 켜 둔다(재는 4초를 넉넉히 덮는다)
    const infuse = () => (INFUSE ? page.evaluate(() => { const a = window.__afterlight; if (a.state) a.state.infusion = { until: a.state.t + 60, dur: 24, gold: false }; }) : null);
    await page.waitForTimeout(800);
    await infuse();
    results.push(await measure(page, 'early (t≈5s)'));
    for (const [t, label] of setup.checkpoints) {
      // 브라우저 판 시드는 시각 기반이라 봇이 먼저 쓰러질 수 있다. 그러면 새 판으로 같은 시각까지 다시 넘긴다(최대 4번).
      let scene = await forwardTo(t);
      for (let retry = 0; retry < 4 && (scene !== 'night' || (await page.evaluate(() => window.__afterlight.state.t)) > t + 15); retry++) {
        await page.evaluate(opts => { window.__afterlight.start(opts || undefined); window.__afterlight.autoplay('timid'); }, setup.start);
        scene = await forwardTo(t);
      }
      if (scene !== 'night') { results.push({ label, skipped: 'run ended before checkpoint' }); continue; }
      await page.waitForTimeout(300);
      await infuse();
      results.push(await measure(page, label));
    }
    return { throttle, night, results, errors: env.errors };
  } finally {
    await env.close();
  }
}

const report = [];
const nights = NIGHT_ARG === 'both' ? ['orchard', 'ferry'] : [NIGHT_ARG];
for (const throttle of THROTTLES) for (const night of nights) report.push(await session(throttle, night));
for (const { throttle, night, results, errors } of report) {
  console.log(`\n${night} · CPU throttle ${throttle}× — 390×844@2 headless`);
  console.table(results);
  if (errors.length) console.log('errors', errors);
}
// B10(나루): 체크포인트별 프레임 작업(렌더 원시 합) p95 ≤ 12ms, 최대 < 50ms. rAF 간격(frameP95)은 참고로 함께 적는다.
for (const { throttle, night, results } of report) {
  const measured = results.filter(r => r.workP95 != null);
  if (!measured.length) continue;
  const p95 = Math.max(...measured.map(r => r.workP95));
  const max = Math.max(...measured.map(r => r.workMax));
  const frameP95 = Math.max(...measured.map(r => r.frameP95));
  console.log(`B10 ${night} ${throttle}×: 프레임 작업 최악 체크포인트 p95 ${p95}ms (≤12 ${p95 <= 12 ? 'PASS' : 'FAIL'}) · 최대 ${max}ms (<50 ${max < 50 ? 'PASS' : 'FAIL'}) · 참고 rAF 간격 p95 ${frameP95}ms`);
}
if (jsonOut) await writeFile(jsonOut, JSON.stringify(report, null, 1));
