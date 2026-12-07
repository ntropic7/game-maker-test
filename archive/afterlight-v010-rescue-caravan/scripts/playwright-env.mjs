import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

export function configureLocalBrowserLibraries(root = process.cwd()) {
  const local = resolve(root, '.runtime-libs/usr/lib/x86_64-linux-gnu');
  if (!existsSync(local)) return false;
  const existing = process.env.LD_LIBRARY_PATH;
  process.env.LD_LIBRARY_PATH = existing ? `${local}:${existing}` : local;
  return true;
}
