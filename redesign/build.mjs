// Copies only the public files to dist, so the server code is never published as pages.
import { cp, rm, mkdir } from 'node:fs/promises';

const PUBLIC = ['index.html', 'staff.html', '_redirects', 'css', 'js', 'img', 'fonts'];
const root = import.meta.dirname;

await rm(`${root}/dist`, { recursive: true, force: true });
await mkdir(`${root}/dist`);
for (const name of PUBLIC) await cp(`${root}/${name}`, `${root}/dist/${name}`, { recursive: true });
