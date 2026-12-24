// Value of one US dollar in each currency, published once a day (public domain): github.com/fawazahmed0/exchange-api
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { get } from './lib.mjs';
import { CURRENCIES } from '../public/regions.js';
const PACKAGE = 'https://registry.npmjs.org/@fawazahmed0/currency-api/latest', KEEP_MS = 7 * 24 * 3600 * 1000;

export function fileInTar(tar, name) {
  for (let i = 0; i + 512 <= tar.length;) {
    const path = tar.toString('utf8', i, i + 100).replace(/\0.*$/s, ''), size = parseInt(tar.toString('utf8', i + 124, i + 136), 8) || 0;
    if (path === name) return tar.toString('utf8', i + 512, i + 512 + size);
    i += 512 + Math.ceil(size / 512) * 512;
  }
  throw new Error(`${name} is missing`);
}
async function download({ tarball, integrity }) {
  const res = await fetch(tarball, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for the exchange rates`);
  const file = Buffer.from(await res.arrayBuffer());
  if (`sha512-${createHash('sha512').update(file).digest('base64')}` !== integrity) throw new Error('the exchange rates file is damaged');
  return JSON.parse(fileInTar(gunzipSync(file), 'package/v1/currencies/usd.min.json'));
}
// Downloads only when a new day is out. A currency that moved by more than half in one step is left out: more likely an error.
export async function updateRates(previous = {}, { now = Date.now(), latest = () => get(PACKAGE), load = download } = {}) {
  try {
    const { version, dist } = await latest();
    if (version === previous.version) return previous;
    const data = await load(dist), usd = {};
    for (const code of Object.keys(CURRENCIES)) {
      const n = data.usd?.[code.toLowerCase()], old = previous.usd?.[code];
      if (Number.isFinite(n) && n > 0 && !(old && (n / old > 1.5 || old / n > 1.5))) usd[code] = Number(n.toPrecision(6));
    }
    if (usd.USD !== 1 || Object.keys(usd).length < 100 || !/^\d{4}-\d\d-\d\d$/.test(data.date)) throw new Error('unexpected exchange rates');
    return { version, date: data.date, usd };
  } catch (e) {
    if (previous.date && now - Date.parse(previous.date) < KEEP_MS) return { ...previous, error: e.message };
    return { error: e.message };
  }
}
