// Maintainer utility only. The finished website already includes these files.
import { writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const directory = fileURLToPath(new URL('../assets/vendor/three/', import.meta.url));
await mkdir(directory, { recursive: true });
const files = {
  'three.module.min.js': 'build/three.module.min.js',
  'three.core.min.js': 'build/three.core.min.js',
  'OrbitControls.js': 'examples/jsm/controls/OrbitControls.js',
  'LICENSE': 'LICENSE',
};
const checksums = {};
for (const [name, path] of Object.entries(files)) {
  const url = `https://raw.githubusercontent.com/mrdoob/three.js/r180/${path}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length < 100) throw new Error(`Unexpectedly short download: ${name}`);
  await writeFile(join(directory, name), data);
  checksums[name] = createHash('sha256').update(data).digest('hex');
  console.log(`Downloaded ${name} (${data.length} bytes)`);
}
await writeFile(join(directory, 'checksums.json'), JSON.stringify({ release: 'r180', sha256: checksums }, null, 2) + '\n');
