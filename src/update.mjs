import { readFile, writeFile, rename } from 'node:fs/promises';
import { collect } from './lib.mjs';
import { addGenres } from './genres.mjs';
import * as cheapshark from './sources/cheapshark.mjs';
import * as steam from './sources/steam.mjs';
import * as epic from './sources/epic.mjs';
import * as gamerpower from './sources/gamerpower.mjs';

const file = new URL('../public/data/deals.json', import.meta.url);
const previous = await readFile(file, 'utf8').then(JSON.parse).catch(() => ({}));
const result = await collect([cheapshark, steam, epic, gamerpower], previous);
for (const s of result.sources) console.log(`${s.ok ? 'OK  ' : 'FAIL'} ${s.name}${s.error ? ': ' + s.error : ''}`);
console.log(`${result.deals.length} deals at 50% or more`);
if (result.sources.every((s) => !s.ok)) { console.error('Every source failed; deals.json left unchanged.'); process.exit(1); }
const genreFile = new URL('../data/genres.json', import.meta.url);
const cache = await readFile(genreFile, 'utf8').then(JSON.parse).catch(() => ({}));
const g = await addGenres(result.deals, cache);
console.log(`genres known for ${g.known} of ${g.games} games (${g.asked} looked up)`);
await writeFile(genreFile, JSON.stringify(Object.fromEntries(Object.entries(cache).sort(([a], [b]) => a < b ? -1 : 1)), null, 1));
const tmp = new URL(file.href + '.tmp');
await writeFile(tmp, JSON.stringify(result, null, 1));
await rename(tmp, file);
