// Tells Bing which pages this update has changed, once they are online: https://www.indexnow.org. Bing passes them on to Yandex and others. Google takes no part.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { toSecond } from './dates.mjs';
import { SITE } from './pages.mjs';
// Not a secret: the site shows it too, in public/<key>.txt, and so Bing knows that the message comes from the site.
export const KEY = 'c39ff63ba2b62631567c873b7a3d8e02';
export const changedAt = (sitemap, time) => [...sitemap.matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)</g)].filter(([, , at]) => at === time).map(([, url]) => url);
export async function tellBing(urls, send = fetch) {
  if (!urls.length) return 'no page has changed';
  const r = await send('https://www.bing.com/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8', 'User-Agent': 'deals-site/1.0' }, signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({ host: new URL(SITE).host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList: urls }) });
  if (!r.ok) throw new Error(`Bing did not take the ${urls.length} changed pages: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
  return `${urls.length} changed pages sent, HTTP ${r.status}`;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [sitemap, deals] = await Promise.all(['sitemap.xml', 'data/deals.json'].map((f) => readFile(new URL(`../dist/${f}`, import.meta.url), 'utf8')));
  await tellBing(changedAt(sitemap, toSecond(JSON.parse(deals).generatedAt))).then((said) => console.log(`Bing: ${said}`), (e) => { console.log(`::warning::${e.message}`); }); // the site itself is fine
}
