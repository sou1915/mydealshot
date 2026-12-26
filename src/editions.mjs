// What Steam sells on the page of a game: the game itself, its editions (Deluxe, Ultimate...) and its DLC. CheapShark leaves most of them out, so their Steam price is read at Steam.
// Kept as { pages: { appId: { at, sold: [[number, name]], dlc: [[number, name]] } }, missing: { name that Steam does not have: when }, prices: { name: [[number, US price, usual price]] } }.
import { decode, get, inParts } from './lib.mjs';
import { baseOf, sameGame } from '../public/offers.js';
import { PRICE_REGIONS } from '../public/regions.js';
const STORE = 'https://store.steampowered.com', AGAIN = 7 * 24 * 3600 * 1000;

// { sold, dlc }: [[number, name]], in the order of the page, without what is free or sold to companies. An option reads "Hogwarts Legacy: Digital Deluxe Edition - $59.99 $5.99".
const own = (title) => sameGame(title).split(' ').filter((w) => !/^(?:the|an?|of|to|in|on|for|\d+)$/.test(w));
export async function onPage(app, ask = get) {
  const [page, more] = await Promise.all([ask(`${STORE}/api/appdetails?appids=${app}&filters=packages&cc=us&l=english`), ask(`${STORE}/api/dlcforapp?appid=${app}&cc=us&l=english`)]);
  if (!page?.[app] || !more) throw new Error('Steam: page not read');
  const sold = (page[app].data?.package_groups ?? []).filter((g) => g.name === 'default').flatMap((g) => g.subs.map((s) => [s.packageid, decode(s.option_text.slice(0, s.option_text.lastIndexOf(' - ')))])).filter(([, name]) => !/commercial license$/i.test(name));
  // "Season Pass" alone could be anyone's: the name of the game goes before it. "Dying Light Standard Edition" would pass for the game.
  const { name: title = '', dlc = [] } = more, game = own(title);
  return { sold, dlc: dlc.filter((d) => d.price_overview && sameGame(d.name) !== sameGame(title)).map((d) => [d.id, own(d.name).some((w) => game.includes(w)) ? d.name.trim() : `${title} - ${d.name.trim()}`]) };
}
const pagesFor = async (words) => (await get(`${STORE}/api/storesearch/?term=${encodeURIComponent(words)}&l=english&cc=US`)).items.filter((i) => i.type === 'app');
const names = (list) => list.flatMap((p) => [...p.sold, ...p.dlc ?? []].map(([, name]) => sameGame(name)));
// { number: [price, usual price] } in hundredths of the country's money, for the editions that Steam sells there.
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
      const found = await page(id); if (names([found]).includes(name)) return [id, found];
    }
  }
}
// apps: the Steam numbers of the games to know. titles: the deals without a Steam number, whose page is found by name.
// A page is read once a week. When Steam stops answering, the pages already read are kept.
export async function readPages(apps, titles, saved = {}, failed = () => {}, { now = Date.now(), limit = 60, page = onPage, search = pagesFor } = {}) {
  const pages = { ...saved.pages }, missing = { ...saved.missing }, old = (at) => !(now - at < AGAIN), lost = new Map(titles.map((t) => [sameGame(t), t]));
  const needed = new Set([...apps.map(String), ...Object.keys(pages).filter((app) => names([pages[app]]).some((x) => lost.has(x)))]);
  for (const [app, p] of Object.entries(pages)) if (old(p.at) && !needed.has(app)) delete pages[app];
  for (const [name, at] of Object.entries(missing)) if (old(at)) delete missing[name];
  let asked = 0, errors = 0; // one page that fails does not stop the others, five do
  const attempt = async (job) => { if (errors > 4) return; try { asked++; await job(); } catch (e) { errors++; failed(e); } };
  const due = [...needed].filter((app) => old(pages[app]?.dlc && pages[app].at)).sort((a, b) => (pages[a]?.at ?? 0) - (pages[b]?.at ?? 0)).slice(0, limit);
  for (let i = 0; i < due.length; i += 6) await Promise.all(due.slice(i, i + 6).map((app) => attempt(async () => { pages[app] = { at: now, ...await page(app) }; })));
  const known = new Set([...names(Object.values(pages)), ...Object.keys(missing)]);
  let looked = 0;
  for (const [name, title] of lost) {
    if (known.has(name) || looked++ >= limit) continue;
    await attempt(async () => {
      const [app, found] = await find(title, pages, search, page) ?? []; if (!app) { missing[name] = now; return; }
      pages[app] = { at: now, ...found }; for (const x of names([found])) known.add(x);
    });
  }
  return { pages, missing, asked };
}
// What the pages sell, by name. us: { number of a game or DLC: [currency, price, usual price] }.
// The first thing a page sells, at the price of the game, is the game, whatever its name there ("NieR:Automata Game of the YoRHa Edition"): it keeps the game's number. An edition has its own: "sub/822364".
export async function priceList(pages, us, failed = () => {}, prices = pricesOf) {
  const editions = await prices([...new Set(Object.values(pages).flatMap((p) => p.sold.map(([id]) => id)))], 'US').catch((e) => { failed(e); return {}; }), out = {};
  const add = (title, row) => { const name = sameGame(title); if (!Object.hasOwn(out, name)) out[name] = []; if (!out[name].some((x) => x[0] === row[0])) out[name].push(row); };
  for (const [app, { sold, dlc = [] }] of Object.entries(pages)) {
    for (const [i, [id, title]] of sold.filter(([id]) => editions[id]).entries()) add(title, [i === 0 && editions[id].every((x, n) => x === us[app]?.[n + 1]) ? Number(app) : `sub/${id}`, ...editions[id]]);
    for (const [id, title] of dlc) if (us[id]) add(title, [id, ...us[id].slice(1)]);
  }
  return out;
}
// The price of the editions in each region, added to the prices of the games: { region: { p } }, 0 when Steam does not sell it there. Without an answer, the site shows the US price.
export async function editionsAbroad(editions, regions, failed = () => {}, prices = pricesOf) {
  const ids = editions.map((id) => id.slice(4)), rows = Object.entries(regions);
  try {
    for (let i = 0; ids.length && i < rows.length; i += 4) {
      await Promise.all(rows.slice(i, i + 4).map(async ([region, { p }]) => {
        const got = await prices(ids, PRICE_REGIONS[region].split(' ')[0]); if (!Object.keys(got).length) throw new Error(`Steam: no edition in ${region}`);
        for (const id of ids) p[`sub/${id}`] = got[id] ?? 0;
      }));
    }
  } catch (e) { failed(e); }
}
