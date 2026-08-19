import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = process.argv[2];
if (!source) throw new Error('Usage: node scripts/optimize-art.mjs <source-image> [output-webp]');
const output = resolve(process.argv[3] || resolve(root, 'assets/art/operator-mina.webp'));
const targetWidth = Number(process.argv[4]) || 640;
const targetHeight = Number(process.argv[5]) || 480;
await mkdir(dirname(output), { recursive: true });
const condaLibraryPath = process.env.CONDA_PREFIX ? resolve(process.env.CONDA_PREFIX, 'lib') : '';
const browser = await chromium.launch({ headless:true, env:{...process.env,LD_LIBRARY_PATH:[condaLibraryPath,process.env.LD_LIBRARY_PATH].filter(Boolean).join(':')} });
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(resolve(source)).href);
  const data = await page.evaluate(async ({ targetWidth, targetHeight }) => {
    const image = document.querySelector('img');
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth; canvas.height = targetHeight;
    canvas.getContext('2d').drawImage(image, 0, 0, targetWidth, targetHeight);
    return canvas.toDataURL('image/webp', .78).split(',')[1];
  }, { targetWidth, targetHeight });
  await writeFile(output, Buffer.from(data, 'base64'));
  console.log(`Optimized art: ${output}`);
} finally { await browser.close(); }
