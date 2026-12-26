// CheapShark leaves out a few of the games Steam sells best, or does not know their number at Steam: Battlefield 6, PEAK. They are looked up once a week, so that the search finds them there too.
// The list itself tells which pages of Steam are worth reading, see editions.mjs.
// Kept as { at, top: { appId: number of reviews }, games: { appId: [name, number of reviews, % positive, picture, [CheapShark's numbers for this name]] } }.
import { decode, get } from './lib.mjs';
import { elsewhere, relatives } from '../public/offers.js';
import { questions } from './names.mjs';
import { bySteam, byTitle } from './sources/cheapshark.mjs';
import { details } from './sources/steam.mjs';
const AGAIN = 7 * 24 * 3600 * 1000;

// The rows of a page of Steam's own search: [{ id, title, reviews, rating }], paid games only.
export const read = (html) => html.split('<a href=').slice(1).flatMap((row) => {
  const [, id] = row.match(/data-ds-appid="(\d+)"/) ?? [], [, title] = row.match(/<span class="title">([^<]+)/) ?? [], [, rating, count] = row.match(/(\d+)% of the ([\d,]+) user reviews/) ?? [];
  return id && title && title !== 'EA Play' && /data-price-final="[1-9]/.test(row) ? [{ id: Number(id), title: decode(title).trim(), reviews: Number((count ?? '0').replaceAll(',', '')), rating: Number(rating) || null }] : [];
});
const page = (start) => get(`https://store.steampowered.com/search/results/?query=&start=${start}&count=100&category1=998&filter=globaltopsellers&infinite=1&cc=us&l=english`, [5000]).then((x) => read(x.results_html));
export async function bestSellers(saved = {}, { now = Date.now(), most = 1000, pause = 1200, ask = page, find = bySteam, search = byTitle, about = details } = {}) {
  if (saved.top && now - saved.at < AGAIN) return saved;
  const all = new Map(), known = new Set(), games = {}, wait = () => new Promise((done) => setTimeout(done, pause));
  for (let i = 0; i < most; i += 100) for (const g of await ask(i)) all.set(g.id, g);
  if (all.size < most / 5) throw new Error('Steam: best sellers not read');
  const ids = [...all.keys()]; for (let i = 0; i < ids.length; i += 60) { for (const d of await find(ids.slice(i, i + 60))) known.add(Number(d.steamAppID)); await wait(); }
  const lost = [...all.values()].filter((g) => !known.has(g.id)).sort((a, b) => b.reviews - a.reviews).slice(0, 40);
  for (const g of lost) {
    const { image = null, free } = await about(g.id); if (free) continue; // Counter-Strike 2 costs nothing: the price in the list is that of an extra
    const found = []; for (const q of questions(g.title)) { found.push(...await search(q)); await wait(); }
    games[g.id] = [g.title, g.reviews, g.rating, image, [...new Set(found.filter((r) => !elsewhere(r.external) && relatives(g.title, r.external)).map((r) => r.gameID))]];
  }
  // What sells most this week, and the well-known games of the weeks before.
  const top = Object.fromEntries([...Object.entries(saved.top ?? {}).filter(([, reviews]) => reviews >= 20_000), ...[...all.values()].map((g) => [g.id, g.reviews])]);
  return { at: now, top, games };
}
