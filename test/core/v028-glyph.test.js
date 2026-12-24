// v0.28 글꼴에 없는 글자는 네모로 나온다. 글을 통째로 다시 쓰면서 새로 들어온 한글이 있을 수 있어, 배포하는 글꼴 두 벌(400 · 800)의 글자표를 직접 읽어 견준다.
// 글꼴은 WOFF2라 브로틀리로 풀고 cmap(글자 → 그림)만 읽는다. cmap은 WOFF2에서 모양이 바뀌지 않는 표다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';

const ROOT = new URL('../../', import.meta.url);
const TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

function fontChars(file) {
  const buf = readFileSync(new URL(file, ROOT));
  assert.equal(buf.toString('latin1', 0, 4), 'wOF2', file);
  const count = buf.readUInt16BE(12);
  const packed = buf.readUInt32BE(20);
  let at = 48;
  const varint = () => {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      const byte = buf[at++];
      value = value * 128 + (byte & 127);
      if (!(byte & 128)) return value;
    }
    throw new Error('길이 읽기 실패');
  };
  const tables = [];
  for (let i = 0; i < count; i++) {
    const flags = buf[at++];
    let tag = TAGS[flags & 63];
    if ((flags & 63) === 63) {
      tag = buf.toString('latin1', at, at + 4);
      at += 4;
    }
    const version = flags >> 6;
    const length = varint();
    const changed = tag === 'glyf' || tag === 'loca' ? version === 0 : version !== 0;
    tables.push({ tag, size: changed ? varint() : length });
  }
  const data = brotliDecompressSync(buf.subarray(at, at + packed));
  let offset = 0;
  let cmap = null;
  for (const table of tables) {
    if (table.tag === 'cmap') cmap = data.subarray(offset, offset + table.size);
    offset += table.size;
  }
  assert.ok(cmap, `${file}에 글자표가 없다`);
  const chars = new Set();
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const sub = cmap.subarray(cmap.readUInt32BE(4 + i * 8 + 4));
    const format = sub.readUInt16BE(0);
    if (format === 12) {
      for (let g = 0; g < sub.readUInt32BE(12); g++) {
        const start = sub.readUInt32BE(16 + g * 12);
        const end = sub.readUInt32BE(20 + g * 12);
        for (let c = start; c <= end; c++) chars.add(c);
      }
    } else if (format === 4) {
      const segs = sub.readUInt16BE(6) / 2;
      for (let s = 0; s < segs; s++) {
        const end = sub.readUInt16BE(14 + s * 2);
        const start = sub.readUInt16BE(16 + segs * 2 + s * 2);
        const delta = sub.readUInt16BE(16 + segs * 4 + s * 2);
        const rangeAt = 16 + segs * 6 + s * 2;
        const range = sub.readUInt16BE(rangeAt);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          const glyph = range === 0 ? (c + delta) & 0xffff : sub.readUInt16BE(rangeAt + range + (c - start) * 2);
          if (glyph) chars.add(c);
        }
      }
    }
  }
  return chars;
}

// 코드에 박힌 글(따옴표 안)만 모은다. 주석은 화면에 나가지 않는다
function shownText() {
  const found = new Map();
  const walk = dir => {
    for (const entry of readdirSync(new URL(dir, ROOT), { withFileTypes: true })) {
      const path = `${dir}${entry.name}`;
      if (entry.isDirectory()) walk(`${path}/`);
      else if (entry.name.endsWith('.js') && entry.name !== 'bundle.js') {
        for (const line of readFileSync(new URL(path, ROOT), 'utf8').split('\n')) {
          const code = line.replace(/(^|\s)\/\/.*$/, '');
          for (const part of code.match(/'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|"(?:[^"\\]|\\.)*"/g) || []) {
            for (const char of part) if (char > '\u007f' && !found.has(char)) found.set(char, `${path}: ${part.slice(0, 60)}`);
          }
        }
      }
    }
  };
  walk('src/');
  return found;
}

// 글꼴에 없지만 그림으로 바꿔 그리는 기호: 화살표(uiArrow) · 별(uiStarHtml). 하트는 입자 하나하나라 기기 글꼴로 그린다
const DRAWN = '→★♥';

test('화면에 나가는 글자는 모두 게임 글꼴에 있다(없으면 네모로 나온다)', () => {
  const text = shownText();
  assert.ok(text.size > 400, `글자를 모았다(${text.size}자)`);
  for (const file of ['assets/fonts/noto-sans-kr-400.woff2', 'assets/fonts/noto-sans-kr-800.woff2']) {
    const chars = fontChars(file);
    assert.ok(chars.size > 1000, `${file}: ${chars.size}자`);
    const missing = [...text].filter(([char]) => !chars.has(char.codePointAt(0)) && !DRAWN.includes(char));
    assert.deepEqual(missing.map(([char, where]) => `${char} (${where})`), [], file);
  }
});
