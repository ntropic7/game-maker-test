import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = path => readFile(resolve(root,path),'utf8');

function wrapModule(source) {
  const names=[...source.matchAll(/^export\s+(?:const|function|class)\s+([A-Za-z_$][\w$]*)/gm)].map(match=>match[1]);
  const body=source.replace(/^export\s+/gm,'');
  return `const {${names.join(',')}}=(()=>{\n${body}\nreturn {${names.join(',')}};\n})();`;
}

const scenes=wrapModule(await read('src/scenes.js'));
const game=wrapModule((await read('src/game.js'))
  .replace(/^import \{[^}]+\} from '\.\/scenes\.js';\n/m,'')
  .replace(/^export \{[^}]+\} from '\.\/scenes\.js';\n/m,''));
const audio=wrapModule(await read('src/audio.js'));
const illustration=wrapModule(await read('src/illustration.js'));
const app=(await read('src/app.js'))
  .replace(/^import \{[\s\S]*?\} from '\.\/game\.js';\n/,'')
  .replace(/^import \{\s*createAudioManager\s*\} from '\.\/audio\.js';\n/,'')
  .replace(/^import \{[^}]+\} from '\.\/illustration\.js';\n/m,'');

const banner='// 자동 생성 파일입니다. src/scenes.js, src/game.js, src/audio.js, src/app.js 수정 뒤 npm run build를 실행하세요.\n';
await writeFile(resolve(root,'src/bundle.js'),`${banner}'use strict';\n${scenes}\n${game}\n${audio}\n${illustration}\n${app}`,'utf8');
console.log('src/bundle.js 생성 완료');
