// claude.ai 아티팩트 배포본을 만든다: 완전한 HTML 문서 + 폰트를 data URI로 넣은 CSS + 번들 + 음악.
// 2026-12-09부터 아티팩트 서버(publish_files)는 <!DOCTYPE html>로 시작하는 완전한 문서만 받는다(옛 방식은 뼈대 없는 조각을 claude.ai가 감쌌다).
// 글꼴은 Google Fonts 말고는 data URI만 허용돼 CSS 안에 넣는다. 서버에 보낼 목록은 manifest.json({as, path} 배열)에 쓴다.
// 사용법: node scripts/publish-artifact.mjs <출력 폴더>  (먼저 npm run build)
import { mkdir, readFile, writeFile, copyFile, readdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { flacToWav } from './flac.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] || resolve(root, 'artifacts/publish'));
await mkdir(resolve(out, 'src'), { recursive: true });
await mkdir(resolve(out, 'assets/audio'), { recursive: true });
await mkdir(resolve(out, 'assets/figures'), { recursive: true });

let css = await readFile(resolve(root, 'src/style.css'), 'utf8');
for (const weight of ['400', '800']) {
  const from = `url('../assets/fonts/noto-sans-kr-${weight}.woff2')`;
  if (!css.includes(from)) throw new Error(`style.css에 ${from}이 없습니다`);
  const data = (await readFile(resolve(root, `assets/fonts/noto-sans-kr-${weight}.woff2`))).toString('base64');
  css = css.replace(from, `url(data:font/woff2;base64,${data})`);
}
await writeFile(resolve(out, 'src/style.css'), css);
// 아티팩트 서버는 .flac을 내려받기 파일로 다뤄 공개 링크에서는 내주지 않는다. 배포본에서만 WAV로 풀어 넣고 주소도 바꾼다
const code = await readFile(resolve(root, 'src/bundle.js'), 'utf8');
await writeFile(resolve(out, 'src/bundle.js'), code.replace(/(assets\/audio\/[\w-]+)\.flac/g, '$1.wav'));
const tracks = [];
for (const name of (await readdir(resolve(root, 'assets/audio'))).filter(file => file.endsWith('.flac'))) {
  const track = name.replace('.flac', '.wav');
  await writeFile(resolve(out, 'assets/audio', track), flacToWav(await readFile(resolve(root, 'assets/audio', name))));
  tracks.push(track);
}
const sheets = (await readdir(resolve(root, 'assets/figures'))).filter(name => name.endsWith('.webp'));
for (const sheet of sheets) await copyFile(resolve(root, 'assets/figures', sheet), resolve(out, 'assets/figures', sheet));

const page = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">
<meta name="color-scheme" content="dark">
<title>Afterlight Caravan</title>
<meta name="claude:search" content="한 손으로 하는 세로형 액션 게임. 밤의 과수원에서는 몰려오는 벌레 떼 사이로 길 잃은 주민을 이끌어 등대로 데려가고, 갯마을에서는 배를 몰아 북쪽 바다로 나아가며 해적선을 들이받아 부순다. 사람을 구할수록 나룻배가 거북선까지 자란다. 마을마다 다섯 단계가 있고 막마다 보스가 나온다. 캐릭터 셋이 무기 스물여덟 가지와 속성 여섯 가지를 합쳐 진화시키고, 더 키우면 각성한다. 판이 끝나면 마을에서 훈련하고 무기를 사고 강화한다. 어두운 밤하늘과 금빛 등불의 그림체이며, 서바이벌 탄막 장르와 닮았다.">
<link rel="stylesheet" href="src/style.css">
<style>
  :root { color-scheme: dark; }
  html, body { height: 100%; margin: 0; }
  body { background: #05090f; }
</style>
</head>
<body>
<main id="app" class="app">
  <section class="launch-help">
    <strong>불러오는 중</strong>
    <p>오래 걸리면 새로고침해 주세요.</p>
  </section>
</main>
<script defer src="src/bundle.js"></script>
</body>
</html>
`;
await writeFile(resolve(out, 'index.html'), page);
const files = { 'src/style.css': resolve(out, 'src/style.css'), 'src/bundle.js': resolve(out, 'src/bundle.js') };
for (const track of tracks) files[`assets/audio/${track}`] = { from: resolve(out, 'assets/audio', track), contentType: 'audio/wav' };
for (const sheet of sheets) files[`assets/figures/${sheet}`] = { from: resolve(out, 'assets/figures', sheet), contentType: 'image/webp' };
await writeFile(resolve(out, 'files.json'), JSON.stringify(files, null, 1));
// publish_files용 목록: 페이지 + 모든 파일(as = 내보내는 경로, path = 절대 경로)
const manifest = [{ as: 'index.html', path: resolve(out, 'index.html') }, ...Object.entries(files).map(([as, src]) => ({ as, path: typeof src === 'string' ? src : src.from }))];
await writeFile(resolve(out, 'manifest.json'), JSON.stringify(manifest, null, 1));
console.log(`배포본: ${out}\n페이지: ${resolve(out, 'index.html')}\n파일 ${Object.keys(files).length}개 (files.json, manifest.json)`);
