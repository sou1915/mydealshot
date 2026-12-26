// Tells Bing which pages have changed: https://www.indexnow.org. Bing passes them on to Yandex and others. Google takes no part.
// It runs at each update, for the pages that the one before put online. What Bing does not take is sent again the next time: at first, it still has to read the key.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { SITE } from './pages.mjs';
// Not a secret: the site shows it too, in public/<key>.txt, and so Bing knows that the message comes from the site.
export const KEY = 'c39ff63ba2b62631567c873b7a3d8e02';
// told: the newest date of the pages that Bing has heard of.
export async function tellBing(told = '', ask = fetch) {
  const send = (url, headers, more) => ask(url, { headers: { 'User-Agent': 'deals-site/1.0', ...headers }, signal: AbortSignal.timeout(20_000), ...more });
  const map = await send(`${SITE}/sitemap.xml`); if (!map.ok) throw new Error(`Nothing for Bing: the sitemap answers HTTP ${map.status}`);
  const pages = [...(await map.text()).matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)</g)].map(([, url, at]) => ({ url, at })).filter((p) => p.at > told);
  if (!pages.length) return { told, said: 'no page has changed' };
  const r = await send('https://www.bing.com/indexnow', { 'Content-Type': 'application/json; charset=utf-8' }, { method: 'POST',
    body: JSON.stringify({ host: new URL(SITE).host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList: pages.map((p) => p.url) }) });
  if (!r.ok) throw new Error(`Bing did not take the ${pages.length} changed pages: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
  return { told: pages.map((p) => p.at).sort().at(-1), said: `${pages.length} changed pages sent, HTTP ${r.status}` };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = new URL('../data/bing.json', import.meta.url), { told } = await readFile(file, 'utf8').then(JSON.parse).catch(() => ({}));
  await tellBing(told).then(async (news) => { console.log(`Bing: ${news.said}`); if (news.told) await writeFile(file, `${JSON.stringify({ told: news.told })}\n`); }, (e) => console.log(`::warning::${e.message}`)); // the site itself is fine
}
