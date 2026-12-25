// ES 모듈로 작성한 src/를 하나의 일반 스크립트(src/bundle.js)로 묶는다.
// 브라우저(개발 서버·claude.ai 아티팩트·file://)는 묶음 하나만 읽고, Node 테스트는 원본 모듈을 직접 import한다.
// 규칙: 모든 모듈이 한 스코프를 공유하므로 최상위 이름은 프로젝트 전체에서 겹치면 안 되고, import 별칭(as)과 default export는 쓰지 않는다.
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const entry = resolve(root, 'src/main.js');
const output = resolve(root, process.argv[2] || 'src/bundle.js');

const IMPORT = /^import\s*(?:\{([^}]*)\}\s*from\s*)?['"](\.{1,2}\/[^'"]+)['"];?[ \t]*$/gm;
const modules = new Map();
const order = [];

async function visit(file, stack = []) {
  if (order.includes(file)) return;
  if (stack.includes(file)) throw new Error(`순환 import: ${[...stack, file].map(f => relative(root, f)).join(' → ')}`);
  const source = await readFile(file, 'utf8');
  const deps = [];
  for (const match of source.matchAll(IMPORT)) {
    if (match[1] && /\bas\b/.test(match[1])) throw new Error(`${relative(root, file)}: import 별칭(as)은 묶음 스코프에서 쓸 수 없습니다.`);
    deps.push(resolve(dirname(file), match[2]));
  }
  if (/^export\s+default\b/m.test(source)) throw new Error(`${relative(root, file)}: default export는 쓰지 않습니다.`);
  for (const dep of deps) await visit(dep, [...stack, file]);
  modules.set(file, source);
  order.push(file);
}

await visit(entry);

// 한 스코프를 공유하므로 모듈 사이 최상위 이름 충돌을 막는다(strict 모드에서도 function 중복은 조용히 덮어써진다).
const owners = new Map();
for (const file of order) {
  const source = modules.get(file);
  for (const match of source.matchAll(/^(?:export\s+)?(?:async\s+)?(?:function\s*\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/gm)) {
    const name = match[1];
    if (owners.has(name) && owners.get(name) !== file) {
      throw new Error(`최상위 이름 충돌: ${name} (${relative(root, owners.get(name))} ↔ ${relative(root, file)})`);
    }
    owners.set(name, file);
  }
  // 한 줄에 여러 개를 선언하는 const {a, b} = ... 구조 분해도 확인한다.
  for (const match of source.matchAll(/^(?:export\s+)?(?:const|let)\s*\{([^}]*)\}\s*=/gm)) {
    for (const raw of match[1].split(',')) {
      const name = raw.split(':').pop().trim();
      if (!name) continue;
      if (owners.has(name) && owners.get(name) !== file) throw new Error(`최상위 이름 충돌: ${name}`);
      owners.set(name, file);
    }
  }
}

const body = order.map(file => {
  const code = modules.get(file)
    .replace(IMPORT, '')
    .replace(/^export\s*\{[^}]*\};?[ \t]*$/gm, '')
    .replace(/^export\s+(?=(?:async\s+)?function\b|const\b|let\b|class\b)/gm, '');
  return `// ── ${relative(root, file)} ──\n${code.trim()}\n`;
}).join('\n');

const banner = '// 자동 생성 파일입니다. src/ 아래 모듈을 고친 뒤 npm run build를 실행하세요.\n';
// 인물 그림을 다 받은 뒤 게임을 연다(main.js의 await)
await writeFile(output, `${banner}(async () => {\n'use strict';\n${body}\n})();\n`, 'utf8');
console.log(`${relative(root, output)} 생성 완료 (${order.length}개 모듈)`);
