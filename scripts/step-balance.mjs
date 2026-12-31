// v0.27 스테이지 단계 난이도 재기(QA). 성장(meta-sim STAGES)과 단계(1~5)를 짝지어 좋은 봇이 새벽을 보는 비율과 보스전 길이를 낸다.
// 불씨 능력은 그 단계에 열려 있는 것(embers.emberOpenIds(단계 − 1)), 진화 갈래는 봇이 시드로 갈라 고른다.
// 봇은 완주 가능성과 수치 분포의 증거일 뿐 재미의 증거가 아니다.
//
// 사용법(무거운 실행은 .work/tools/browser-lock.sh로 감싼다):
//   node scripts/step-balance.mjs [--cells=0:1,early:1,early:2,mid:3,mid:4,end:5] [--chars=pio,daol,dodam] [--seeds=6] [--first=1]
//     [--workers=2] [--no-embers] [--no-forms] [--src=src] [--json=경로] [--powers] [--budget=100]
//     [--form=a|b|split:b,*:a]  진화 창에서 늘 첫째(a) · 둘째(b)만 고른다. 무기마다 따로도 된다(같은 시드로 갈래를 견줄 때)
//     [--open=greed]  열린 불씨 능력을 이것만으로 바꾼다(하나만 적으면 첫 창에서 꼭 그것: 능력끼리 같은 시드로 견줄 때)
//     [--log=경로.jsonl]  한 판 끝날 때마다 한 줄씩 덧붙인다(도는 중에도 --from으로 읽을 수 있다)
//     [--sharp[=15]]  오너처럼 잘 피하는 봇(scripts/sharp-bot.mjs, 숫자는 반응 시간 틱). v0.32부터 난이도는 이 봇으로 맞춘다:
//       기본 봇은 한 밤에 하트를 9개쯤 잃어서(오너는 3개) 그 봇에 맞추면 오너에게는 쉽다(테스트 #11)
//     [--evo=2]  한 판에 진화할 수 있는 수를 이것으로 못박는다(적지 않으면 그 성장 단계에서 산 만큼)
//   --budget = 이만큼(초) 지나면 새 판을 시작하지 않고 그때까지 것으로 표를 낸다. --from=a.json,b.json = 나눠 돌린 것을 합쳐 표만 다시 낸다
// 칸 = 성장단계:스테이지단계(성장단계는 meta-sim STAGES: none · 0 · early · mid · end)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync, mkdirSync, readFileSync, appendFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadCore, growthApi, stageProfile, playNight, CHARS, STAGES } from './meta-sim.mjs';
import { createSharpBot } from './sharp-bot.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => {
  const hit = process.argv.find(item => item === `--${name}` || item.startsWith(`--${name}=`));
  return hit === undefined ? fallback : hit.includes('=') ? hit.slice(name.length + 3) : true;
};
// --form=a | b | split:b,*:a(무기마다, *는 나머지)
const formArg = text => (typeof text === 'string' && text.includes(':') ? Object.fromEntries(text.split(',').map(part => part.split(':'))) : text);
const med = list => (list.length ? [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] : null);

async function worker() {
  const { jobs, src, embers, forms, form, open, until, draft, sharp, evo } = workerData;
  const base = await loadCore(resolve(ROOT, src));
  const core = sharp ? { ...base, bot: { ...base.bot, createBot: strategy => createSharpBot(base, strategy, { lag: sharp }) } } : base;
  const api = growthApi(base);
  const { emberOpenIds } = await import(pathToFileURL(resolve(ROOT, src, 'core/embers.js')).href).catch(() => ({ emberOpenIds: null }));
  for (const job of jobs) {
    if (Date.now() > until) break;
    const stage = STAGES[job.stage];
    const profile = stageProfile(api, job.stage === 'none' ? '0' : job.stage, job.char).profile;
    const meta = stage.meta === false ? null : api.metaFor(profile, job.char);
    const plan = job.seed % 2 === 1 ? { event: 'market', slot80: 'dodam' } : { event: 'grandkids', slot80: job.seed % 4 === 0 ? 'rang' : 'dodam' };
    const spec = { char: job.char, seed: job.seed, firstNight: false, ...plan, meta, step: job.step, difficulty: job.step === 5 ? 'deep' : 'normal', forms, form };
    if (emberOpenIds) spec.embers = embers ? { open: open || emberOpenIds(job.step - 1), avoid: [] } : null;
    // v0.28 주워 쓰는 판(기본). --no-draft면 v0.27 규칙. v0.36 무기와 진화 횟수는 그 성장 단계까지 산 만큼(meta-sim STAGES의 seals · arms · evo)
    if (draft && base.save.draftOptions) Object.assign(spec, { draft: { ...base.save.draftOptions(profile), avoid: [], ...(evo ? { evoMax: evo } : null) }, forms: false, start: draft === true ? undefined : String(draft) });
    const { rec } = playNight(core, api, spec);
    parentPort.postMessage({ ...job, rec });
  }
}

// v0.28 주워 쓰는 판: 진화 수와 시각, 창 간격, 처치 몫, 즉시 카드뿐인 창(0이어야 한다)
function kitTable(results) {
  const list = results.filter(r => r.rec.fusions);
  const long = list.filter(r => r.rec.time > 420);
  const nth = n => med(list.map(r => r.rec.fusions[n]).filter(Boolean).map(f => Math.round(f.t)));
  console.log(`진화 ${med(long.map(r => r.rec.fusions.length))}번(판마다 ${Math.min(...long.map(r => r.rec.fusions.length))}~${Math.max(...long.map(r => r.rec.fusions.length))}) · 시각 ${[0, 1, 2, 3, 4].map(n => nth(n) ?? '-').join(' · ')} · 창 간격 ${med(long.map(r => Math.round((r.rec.time / r.rec.windows.length) * 10) / 10))}초 · 즉시뿐인 창 ${list.reduce((n, r) => n + r.rec.windows.filter(w => w[3]).length, 0)} · 즉시 고름 ${med(long.map(r => r.rec.windows.filter(w => w[4]).length))}`);
  const share = {};
  const groups = { 무기: 0, 속성: 0, 불씨: 0, 등대: 0, 주민: 0, 진화한방: 0, 그밖: 0 };
  for (const r of long) {
    const rows = Object.entries(r.rec.byWeapon);
    const sum = rows.reduce((n, [, row]) => n + row.kills, 0) || 1;
    for (const [id, row] of rows) {
      const own = r.rec.items && r.rec.items[id];
      const e = share[id] || (share[id] = { n: 0, kills: 0 });
      e.n++;
      e.kills += row.kills / sum;
      groups[/^em-/.test(id) ? '불씨' : ['burst', 'cannon', 'flare'].includes(id) ? '등대' : id === 'villager' ? '주민' : id === 'fuse' ? '진화한방' : /^(thunder|flame|frost|venom|gust|blast)$/.test(id) ? '속성' : own ? '무기' : '그밖'] += row.kills / sum / long.length;
    }
  }
  console.log(`처치 몫 ${Object.entries(groups).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(' · ')}`);
  console.log(`가진 판의 몫 ${Object.entries(share).filter(([, e]) => e.n >= 2).sort((a, b) => b[1].kills / b[1].n - a[1].kills / a[1].n).map(([id, e]) => `${id} ${Math.round((e.kills / e.n) * 100)}%(${e.n})`).join(' · ')}`);
}

async function main() {
  const cells = String(arg('cells', '0:1,early:1,early:2,mid:3,mid:4,end:5')).split(',').map(cell => { const [stage, step] = cell.split(':'); return { stage, step: Number(step) }; });
  const chars = String(arg('chars', 'pio,daol,dodam')).split(',');
  const seeds = Number(arg('seeds', 6));
  const first = Number(arg('first', 1));
  const count = Number(arg('workers', 2));
  const jobs = [];
  for (let i = 0; i < seeds; i++) for (const cell of cells) for (const char of chars) jobs.push({ ...cell, char, seed: first + i });
  const started = Date.now();
  const from = arg('from', null);
  const results = from ? String(from).split(',').flatMap(file => {
    const text = readFileSync(resolve(ROOT, file), 'utf8');
    return file.endsWith('.jsonl') ? text.split('\n').filter(Boolean).map(row => JSON.parse(row)) : JSON.parse(text);
  }) : [];
  const log = arg('log', null);
  if (log) mkdirSync(dirname(resolve(ROOT, log)), { recursive: true });
  if (from) {
    cells.length = 0;
    for (const r of results) if (!cells.some(c => c.stage === r.stage && c.step === r.step)) cells.push({ stage: r.stage, step: r.step });
  }
  if (!from) await Promise.all(Array.from({ length: count }, (_, w) => new Promise((done, fail) => {
    const t = new Worker(fileURLToPath(import.meta.url), { workerData: { jobs: jobs.filter((_, i) => i % count === w), src: String(arg('src', 'src')), embers: !arg('no-embers', false), sharp: arg('sharp', false) === true ? 15 : Number(arg('sharp', 0)), forms: !arg('no-forms', false), draft: arg('no-draft', false) ? false : arg('start', true), form: formArg(arg('form', null)), open: arg('open', null) ? String(arg('open', '')).split(',') : null, evo: Number(arg('evo', 0)) || 0, until: started + Number(arg('budget', 100)) * 1000 } });
    t.on('message', r => {
      results.push(r);
      if (log) appendFileSync(resolve(ROOT, log), `${JSON.stringify(r)}\n`);
    });
    t.on('error', fail);
    t.on('exit', done);
  })));
  const line = (label, list) => {
    if (!list.length) return;
    const wins = list.filter(r => r.rec.result === 'dawn');
    const falls = list.filter(r => r.rec.result !== 'dawn');
    const act = n => falls.filter(r => (r.rec.act || r.rec.actEst) === n).length;
    const fight = kind => med(list.flatMap(r => r.rec.mids.filter(m => m.kind === kind && m.killedAt != null).map(m => Math.round(m.killedAt - m.at))));
    const beetle = med(wins.filter(r => r.rec.bossDefeatedAt != null && r.rec.bossAt != null).map(r => Math.round(r.rec.bossDefeatedAt - r.rec.bossAt)));
    console.log([label.padEnd(16), `새벽 ${wins.length}/${list.length}`.padEnd(11), `쓰러짐 1막 ${act(1)} 2막 ${act(2)} 3막 ${act(3)}`, `쓰러진 때 ${med(falls.map(r => Math.round(r.rec.time))) ?? '-'}`, `레벨 ${med(list.map(r => r.rec.level))}`, `잃은 하트 ${med(list.map(r => r.rec.heartsLost))}`, `구조 ${med(list.map(r => r.rec.banked))}/${list[0].rec.goal}`, `보스 ${fight('kingBurr') ?? '-'}·${fight('queenSpider') ?? '-'}·${beetle ?? '-'}초`, `처치 ${med(list.map(r => r.rec.kills))}`].join('  '));
  };
  for (const cell of cells) {
    const all = results.filter(r => r.stage === cell.stage && r.step === cell.step);
    line(`${cell.stage} ${cell.step}단계`, all);
    for (const char of chars) line(`  ${CHARS[char].name}`, all.filter(r => r.char === char));
  }
  if (results.some(r => r.rec.fusions)) kitTable(results);
  if (arg('powers', false)) {
    const map = new Map();
    for (const r of results) for (const id of r.rec.embers || []) { const e = map.get(id) || { n: 0, win: 0 }; e.n++; if (r.rec.result === 'dawn') e.win++; map.set(id, e); }
    console.log('능력별 새벽', [...map].sort((a, b) => b[1].win / b[1].n - a[1].win / a[1].n).map(([id, e]) => `${id} ${e.win}/${e.n}`).join(' · '));
  }
  console.log(`${results.length}${from ? '' : `/${jobs.length}`}판 ${Math.round((Date.now() - started) / 1000)}초`);
  const json = arg('json', null);
  if (json) {
    mkdirSync(dirname(resolve(ROOT, json)), { recursive: true });
    writeFileSync(resolve(ROOT, json), JSON.stringify(results));
  }
}

if (isMainThread) await main();
else await worker();
