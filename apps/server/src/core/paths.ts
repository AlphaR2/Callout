// Files the server ships beside its code (migrations, fonts), found from the package root whether it runs from src/ (tsx,
// vitest) or from the dist/ bundle.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

function packageRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  while (!existsSync(join(dir, 'package.json'))) {
    const up = dirname(dir);
    if (up === dir) throw new Error('apps/server: package.json not found above ' + fileURLToPath(import.meta.url));
    dir = up;
  }
  return dir;
}
const ROOT = packageRoot();
export const pkgPath = (...p: string[]) => join(ROOT, ...p);
