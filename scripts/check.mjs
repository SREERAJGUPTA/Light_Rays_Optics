import { readFile, access, readdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const read = file => readFile(resolve(root, file), 'utf8');
const html = await read('index.html');
const files = ['sw.js'];
for (const dir of ['js', 'scripts']) for (const name of await readdir(resolve(root, dir))) if (/\.m?js$/.test(name)) files.push(`${dir}/${name}`);
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', resolve(root, file)], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`${file}: ${result.stderr || result.error}`);
  const source = await read(file);
  for (const match of source.matchAll(/(?:from\s*|import\s*\()\s*['"](\.\.?\/[^'"]+)['"]/g)) await access(resolve(root, dirname(file), match[1]));
}
for (const match of html.matchAll(/(?:src|href)="(\.\/[^"#]+)"/g)) await access(resolve(root, match[1]));
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
if (new Set(ids).size !== ids.length) throw new Error('Duplicate HTML IDs');
for (const match of html.matchAll(/(?:for|aria-controls|aria-labelledby|aria-describedby)="([^"]+)"/g)) {
  for (const id of match[1].split(' ')) if (!ids.includes(id)) throw new Error(`Missing accessible target: ${id}`);
}
const app = await read('js/app.js');
for (const match of app.matchAll(/\$\('([\w-]+)'\)/g)) if (!ids.includes(match[1])) throw new Error(`Missing app element ${match[1]}`);
if (/https?:\/\//.test(html)) {
  // SVG's namespace is a standard identifier, not a network request.
  const withoutNamespaces = html.replaceAll('http://www.w3.org/2000/svg', '');
  if (/(?:src|href)="https?:\/\//.test(withoutNamespaces)) throw new Error('Unexpected remote runtime dependency');
}
const manifest = JSON.parse(await read('assets/vendor/three/checksums.json'));
for (const [file, expected] of Object.entries(manifest.sha256)) {
  const bytes = await readFile(resolve(root, 'assets/vendor/three', file));
  if (createHash('sha256').update(bytes).digest('hex') !== expected) throw new Error(`Vendor checksum mismatch: ${file}`);
}
const worker = await read('sw.js');
const shell = worker.match(/const SHELL = \[([\s\S]*?)\];/)[1];
for (const match of shell.matchAll(/'(\.\/[^']*)'/g)) if (match[1] !== './') await access(resolve(root, match[1]));
console.log(`Checks passed: ${files.length} JavaScript files, ${ids.length} HTML IDs, local asset links, service-worker shell, and pinned Three.js checksums.`);
