// What Steam sells on the page of a game: the game itself and its editions (Deluxe, Ultimate...). CheapShark leaves most editions out, so their Steam price is read at Steam.
// Kept as { pages: { appId: { at, sold: [[number, name]] } }, missing: { name that Steam does not have: when }, prices: { name: [[number, US price, usual price]] } }.
import { decode, get, inParts } from './lib.mjs';
import { baseOf, sameGame } from '../public/offers.js';
import { PRICE_REGIONS } from '../public/regions.js';
const STORE = 'https://store.steampowered.com', AGAIN = 7 * 24 * 3600 * 1000;

// [[number, name]], in the order of the page, without what is sold to companies. An option reads "Hogwarts Legacy: Digital Deluxe Edition - $59.99 $5.99".
export async function onPage(app, ask = get) {
  const answer = (await ask(`${STORE}/api/appdetails?appids=${app}&filters=packages&cc=us&l=english`))?.[app]; if (!answer) throw new Error('Steam: page not read');
  return (answer.data?.package_groups ?? []).filter((g) => g.name === 'default').flatMap((g) => g.subs.map((s) => [s.packageid, decode(s.option_text.slice(0, s.option_text.lastIndexOf(' - ')))])).filter(([, name]) => !/commercial license$/i.test(name));
}
const pagesFor = async (words) => (await get(`${STORE}/api/storesearch/?term=${encodeURIComponent(words)}&l=english&cc=US`)).items.filter((i) => i.type === 'app');
// { number: [price, usual price] } in hundredths of the country's money, for what Steam sells there.
const parts = inParts(100);
export const pricesOf = (ids, country, ask = (url) => get(url, [3000])) => parts(ids, async (part) => Object.fromEntries((await ask(`${STORE}/actions/ajaxresolvepackages?packageids=${part.join(',')}&cc=${country}&l=english`))
  .filter((p) => p.final_price_cents > 0).map((p) => [p.packageid, [p.final_price_cents, Math.max(p.orig_price_cents ?? 0, p.final_price_cents)]])));

// The page that sells a title: looked up by the name of the game, then without its last word or two ("Battlefield 2042 Elite").
async function find(title, pages, search, page) {
  const name = sameGame(title), base = baseOf(title);
  for (let n = base.length; n > 0 && n > base.length - 3; n--) {
    const words = base.slice(0, n).join(' '), exact = (x) => [name, sameGame(words)].includes(sameGame(x.name));
    for (const { id } of [...await search(words)].sort((a, b) => exact(b) - exact(a)).slice(0, 2)) {
      if (pages[id]) continue; // already read: it does not sell it
      const sold = await page(id); if (sold.some(([, x]) => sameGame(x) === name)) return { id, sold };
    }
  }
}
// What a page sells first, at the price of the game, is the game, whatever its name there ("NieR:Automata Game of the YoRHa Edition"): it keeps the game's number. An edition has its own: "sub/822364".
function byName(pages, prices, us) {
  const out = {};
  for (const [app, { sold }] of Object.entries(pages)) {
    for (const [i, [id, title]] of sold.filter(([id]) => prices[id]).entries()) {
      const name = sameGame(title), game = i === 0 && prices[id].every((x, n) => x === us[app]?.[n + 1]), row = [game ? Number(app) : `sub/${id}`, ...prices[id]];
      if (!Object.hasOwn(out, name)) out[name] = [];
      if (!out[name].some((x) => x[0] === row[0])) out[name].push(row);
    }
  }
  return out;
}
// apps: the Steam numbers of the games to know. titles: the deals without a Steam number, whose page is found by name. us: { appId: [currency, price, usual price] }.
// A page is read once a week, the prices at every update. When Steam stops answering, the pages already read are kept.
export async function updateEditions(apps, titles, saved = {}, us = {}, failed = () => {}, { now = Date.now(), limit = 60, page = onPage, search = pagesFor, prices = pricesOf } = {}) {
  const pages = { ...saved.pages }, missing = { ...saved.missing }, old = (at) => !(now - at < AGAIN), lost = new Map(titles.map((t) => [sameGame(t), t]));
  const names = (list) => list.flatMap((p) => p.sold.map(([, name]) => sameGame(name))), needed = new Set([...apps.map(String), ...Object.keys(pages).filter((app) => names([pages[app]]).some((x) => lost.has(x)))]);
  for (const [app, p] of Object.entries(pages)) if (old(p.at) && !needed.has(app)) delete pages[app];
  for (const [name, at] of Object.entries(missing)) if (old(at)) delete missing[name];
  let asked = 0, errors = 0; // one page that fails does not stop the others, five do
  const attempt = async (job) => { if (errors > 4) return; try { asked++; await job(); } catch (e) { errors++; failed(e); } };
  const due = [...needed].filter((app) => old(pages[app]?.at)).sort((a, b) => (pages[a]?.at ?? 0) - (pages[b]?.at ?? 0)).slice(0, limit);
  for (let i = 0; i < due.length; i += 6) await Promise.all(due.slice(i, i + 6).map((app) => attempt(async () => { pages[app] = { at: now, sold: await page(app) }; })));
  const known = new Set([...names(Object.values(pages)), ...Object.keys(missing)]);
  let looked = 0;
  for (const [name, title] of lost) {
    if (known.has(name) || looked++ >= limit) continue;
    await attempt(async () => {
      const hit = await find(title, pages, search, page); if (!hit) { missing[name] = now; return; }
      pages[hit.id] = { at: now, sold: hit.sold }; for (const x of names([hit])) known.add(x);
    });
  }
  const ids = [...new Set(Object.values(pages).flatMap((p) => p.sold.map(([id]) => id)))];
  return { pages, missing, prices: byName(pages, await prices(ids, 'US').catch((e) => { failed(e); return {}; }), us), asked };
}
// The price of every edition in each region, added to the prices of the games: { region: { p } }, 0 when Steam does not sell it there. Without an answer, the site shows the US price.
export async function editionsAbroad(editions, regions, failed = () => {}, prices = pricesOf) {
  const ids = [...new Set(Object.values(editions).flat().flatMap(([id]) => typeof id === 'string' ? [id.slice(4)] : []))], rows = Object.entries(regions);
  try {
    for (let i = 0; ids.length && i < rows.length; i += 4) {
      await Promise.all(rows.slice(i, i + 4).map(async ([region, { p }]) => {
        const got = await prices(ids, PRICE_REGIONS[region].split(' ')[0]); if (!Object.keys(got).length) throw new Error(`Steam: no edition in ${region}`);
        for (const id of ids) p[`sub/${id}`] = got[id] ?? 0;
      }));
    }
  } catch (e) { failed(e); }
  return ids.length;
}
