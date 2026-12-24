// Copies public/ to dist/ and stamps every asset address with a hash of the site's code,
// so a browser never mixes an old script or stylesheet with a new page.
import { createHash } from 'node:crypto';
import { cp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
const from = new URL('../public/', import.meta.url), to = new URL('../dist/', import.meta.url);
const files = (await readdir(from)).filter((f) => /\.(html|js|css)$/.test(f)).sort();
const text = Object.fromEntries(await Promise.all(files.map(async (f) => [f, await readFile(new URL(f, from), 'utf8')])));
const version = createHash('sha256').update(JSON.stringify(text)).digest('hex').slice(0, 12);
await rm(to, { recursive: true, force: true });
await cp(from, to, { recursive: true });
for (const f of files) await writeFile(new URL(f, to), text[f].replaceAll('__V__', version));
await writeFile(new URL('version.json', to), JSON.stringify({ version }));
console.log(`dist/ version ${version}`);
