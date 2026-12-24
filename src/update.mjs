import { readFile, writeFile, rename } from 'node:fs/promises';
import { collect } from './lib.mjs';
import * as cheapshark from './sources/cheapshark.mjs';
import * as steam from './sources/steam.mjs';
import * as epic from './sources/epic.mjs';
import * as gamerpower from './sources/gamerpower.mjs';
import * as ebay from './sources/ebay.mjs';

const file = new URL('../public/data/deals.json', import.meta.url);
const previous = await readFile(file, 'utf8').then(JSON.parse).catch(() => ({}));
const sources = [cheapshark, steam, epic, gamerpower, ebay].filter((s) => s.enabled?.() ?? true);
const result = await collect(sources, previous);
for (const s of result.sources) console.log(`${s.ok ? 'OK  ' : 'FAIL'} ${s.name}${s.error ? ': ' + s.error : ''}`);
console.log(`${result.deals.length} deals at 50% or more`);
if (result.sources.every((s) => !s.ok)) { console.error('Every source failed; deals.json left unchanged.'); process.exit(1); }
const tmp = new URL(file.href + '.tmp');
await writeFile(tmp, JSON.stringify(result, null, 1));
await rename(tmp, file);
