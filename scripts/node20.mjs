// Playwright는 Node 20 이상이 필요하다. 이 PC 기본 node가 18이어도 브라우저 테스트가 돌도록
// 설치된 Node 20+ 실행 파일(NODE20 환경변수 → nvm → VS Code 서버 내장 node 순)을 찾아 대신 실행한다.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [script, ...rest] = process.argv.slice(2);
if (!script) {
  console.error('사용법: node scripts/node20.mjs <script> [...args]');
  process.exit(2);
}

const major = version => Number(String(version).replace(/^v/, '').split('.')[0]);

if (major(process.version) >= 20) {
  process.argv = [process.argv[0], resolve(script), ...rest];
  await import(pathToFileURL(resolve(script)).href);
} else {
  const candidates = [];
  if (process.env.NODE20) candidates.push(process.env.NODE20);
  const nvm = join(homedir(), '.nvm/versions/node');
  if (existsSync(nvm)) for (const dir of readdirSync(nvm)) candidates.push(join(nvm, dir, 'bin/node'));
  const vscode = join(homedir(), '.vscode-server/bin');
  if (existsSync(vscode)) for (const dir of readdirSync(vscode)) candidates.push(join(vscode, dir, 'node'));
  const found = candidates
    .filter(path => existsSync(path))
    .map(path => ({ path, version: spawnSync(path, ['--version'], { encoding: 'utf8' }).stdout?.trim() }))
    .filter(item => item.version && major(item.version) >= 20)
    .sort((a, b) => major(b.version) - major(a.version))[0];
  if (!found) {
    console.error(`Node 20 이상이 필요합니다(현재 ${process.version}). NODE20 환경변수에 node 경로를 지정하세요.`);
    process.exit(1);
  }
  const result = spawnSync(found.path, [script, ...rest], { stdio: 'inherit' });
  process.exit(result.status ?? 1);
}
