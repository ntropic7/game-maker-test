// 테스트·화면 검토가 함께 쓰는 브라우저 도구: 저장소를 정적 서버로 열고 Chromium을 띄운다.
// claude.ai 아티팩트처럼 문서 뼈대를 씌우는 모드(wrapped)도 제공해 배포본과 같은 조건을 재현한다.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { chromium } from 'playwright';

export const root = resolve(new URL('..', import.meta.url).pathname);

const local = resolve(root, '.runtime-libs/usr/lib/x86_64-linux-gnu');
if (existsSync(local) && !(process.env.LD_LIBRARY_PATH || '').includes(local)) {
  process.env.LD_LIBRARY_PATH = process.env.LD_LIBRARY_PATH ? `${local}:${process.env.LD_LIBRARY_PATH}` : local;
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.flac': 'audio/flac', '.woff2': 'font/woff2',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp',
};

// claude.ai가 페이지에 씌우는 뼈대(문서 머리·body 시스템 글꼴 리셋)를 흉내 낸다.
const SKELETON_HEAD = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style></head><body>';

export async function startServer({ wrappedPage = null } = {}) {
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://local').pathname);
      if (wrappedPage && (pathname === '/' || pathname === '/index.html')) {
        const fragment = await readFile(resolve(root, wrappedPage), 'utf8');
        response.writeHead(200, { 'content-type': MIME['.html'] });
        response.end(`${SKELETON_HEAD}${fragment}</body></html>`);
        return;
      }
      const file = resolve(root, `.${pathname === '/' ? '/index.html' : pathname}`);
      if (!file.startsWith(`${root}/`)) throw new Error('outside');
      const data = await readFile(file);
      response.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      response.end(data);
    } catch {
      response.writeHead(404);
      response.end('not found');
    }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  return { server, url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise(done => server.close(done)) };
}

export async function launch({ width = 390, height = 844, wrappedPage = null } = {}) {
  const site = await startServer({ wrappedPage });
  const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
  page.on('console', message => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
  return {
    page,
    errors,
    url: site.url,
    async close() {
      await browser.close();
      await site.close();
    },
  };
}
