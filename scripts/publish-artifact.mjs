// claude.ai 아티팩트 배포본을 만든다: 문서 뼈대 없는 페이지 조각 + 폰트를 data URI로 넣은 CSS + 번들 + 음악.
// claude.ai는 페이지에 문서 뼈대와 body{font:14px system-ui} 리셋을 씌우므로 body가 게임 글꼴을 물려받게 보정한다.
// 사용법: node scripts/publish-artifact.mjs <출력 폴더>  (먼저 npm run build)
import { mkdir, readFile, writeFile, copyFile, readdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] || resolve(root, 'artifacts/publish'));
await mkdir(resolve(out, 'src'), { recursive: true });
await mkdir(resolve(out, 'assets/audio'), { recursive: true });

let css = await readFile(resolve(root, 'src/style.css'), 'utf8');
for (const weight of ['400', '800']) {
  const from = `url('../assets/fonts/noto-sans-kr-${weight}.woff2')`;
  if (!css.includes(from)) throw new Error(`style.css에 ${from}이 없습니다`);
  const data = (await readFile(resolve(root, `assets/fonts/noto-sans-kr-${weight}.woff2`))).toString('base64');
  css = css.replace(from, `url(data:font/woff2;base64,${data})`);
}
await writeFile(resolve(out, 'src/style.css'), css);
await copyFile(resolve(root, 'src/bundle.js'), resolve(out, 'src/bundle.js'));
const tracks = (await readdir(resolve(root, 'assets/audio'))).filter(name => name.endsWith('.wav'));
for (const track of tracks) await copyFile(resolve(root, 'assets/audio', track), resolve(out, 'assets/audio', track));

const page = `<title>Afterlight Caravan</title>
<link rel="stylesheet" href="src/style.css">
<style>
  /* claude.ai 프레임: 상하 안전 여백 안에 한 화면 게임이 들어오게 하고, 뼈대의 body 시스템 글꼴 대신 게임 글꼴을 물려받는다. */
  :root { color-scheme: dark; }
  html, body { height: 100%; }
  body { font: inherit; background: #05090f; }
</style>
<main id="app" class="app">
  <section class="launch-help">
    <strong>Afterlight Caravan을 불러오는 중입니다.</strong>
    <p>잠시만 기다려 주세요.</p>
  </section>
</main>
<script defer src="src/bundle.js"></script>
`;
await writeFile(resolve(out, 'index.html'), page);
const files = { 'src/style.css': resolve(out, 'src/style.css'), 'src/bundle.js': resolve(out, 'src/bundle.js') };
for (const track of tracks) files[`assets/audio/${track}`] = { from: resolve(out, 'assets/audio', track), contentType: 'audio/wav' };
await writeFile(resolve(out, 'files.json'), JSON.stringify(files, null, 1));
console.log(`배포본: ${out}\n페이지: ${resolve(out, 'index.html')}\n파일 ${Object.keys(files).length}개 (files.json)`);
