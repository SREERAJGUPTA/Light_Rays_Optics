import { mkdir, cp, rm } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const destination = resolve(root, 'dist');
// Only the known generated directory may be removed, never source or an ancestor.
if (relative(root, destination) !== 'dist') throw new Error('Unsafe build destination');
await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });
for (const path of ['index.html', 'sw.js', '.nojekyll', 'LICENSE', 'css', 'js', 'assets']) {
  await cp(resolve(root, path), resolve(destination, path), { recursive: true });
}
await mkdir(resolve(destination, 'docs'), { recursive: true });
await cp(resolve(root, 'docs/MODEL_CARD.md'), resolve(destination, 'docs/MODEL_CARD.md'));
console.log('Static deployment files written to dist/. No bundler or package installation required.');
