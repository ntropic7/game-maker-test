import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = path => readFile(resolve(root, path), 'utf8');

const game = (await read('src/game.js'))
  .replaceAll('export const ', 'const ')
  .replaceAll('export function ', 'function ');
const seeds = (await read('src/seeds.js'))
  .replace(/^import .*\n/, '')
  .replace('export const SEEDS', 'const SEEDS');
const progression = (await read('src/progression.js'))
  .replaceAll('export const ', 'const ')
  .replaceAll('export function ', 'function ');
const audio = (await read('src/audio.js'))
  .replaceAll('export class ', 'class ')
  .replaceAll('export const ', 'const ');
const app = (await read('src/app.js'))
  .replace(/^import \{[\s\S]*?\} from '\.\/game\.js';\n/, '')
  .replace(/^import \{ SEEDS \} from '\.\/seeds\.js';\n/, '')
  .replace(/^import \{ emptyProgress, evaluateRun, recordRun, parseProgress \} from '\.\/progression\.js';\n/, '');
const bundledApp = app.replace(/^import \{ createAudioManager \} from '\.\/audio\.js';\n/, '');

const banner = '// 자동 생성 파일입니다. game.js, seeds.js, progression.js, audio.js, app.js를 수정한 뒤 npm run build를 실행하세요.\n';
await writeFile(resolve(root, 'src/bundle.js'), `${banner}'use strict';\n${game}\n${seeds}\n${progression}\n${audio}\n${bundledApp}`, 'utf8');
