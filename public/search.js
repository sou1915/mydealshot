// Finds any PC game, on sale or not, with its price in every store CheapShark compares. It runs in the visitor's browser.
import { baseOf, elsewhere, merge, near, number, offersOf, otherWay, soldAs, steamOnly, tidy, widest, words } from './offers.js?v=__V__';
const API = 'https://www.cheapshark.com/api/1.0', WAIT = 15000, MOST = 50; // games shown for one search: 25 per request
// Short names players type, which the stores do not know. Those of two letters count only before a number: "re4", "ff 7", "ff xvi".
const SHORT = { gta: 'grand theft auto', rdr: 'red dead redemption', cod: 'call of duty', gow: 'god of war', tlou: 'the last of us', nfs: 'need for speed', ets: 'euro truck simulator', ats: 'american truck simulator', dmc: 'devil may cry', dbd: 'dead by daylight', nms: 'no mans sky', ksp: 'kerbal space program',
  fifa: 'ea sports fc', kcd: 'kingdom come deliverance', poe: 'path of exile', civ: 'civilization', aoe: 'age of empires', hoi: 'hearts of iron', mgs: 'metal gear solid', mhw: 'monster hunter w', tes: 'the elder scrolls', fnaf: 'five nights at freddys', gmod: 'garrys mod', csgo: 'counter strike', pvz: 'plants vs zombies', lis: 'life is strange',
  sot: 'sea of thieves', hzd: 'horizon zero dawn', hfw: 'horizon forbidden west', fnv: 'fallout new vegas', jwe: 'jurassic world evolution', bg: 'baldurs gate', ff: 'final fantasy', re: 'resident evil', ac: 'assassins creed', mk: 'mortal kombat', fh: 'forza horizon', fm: 'football manager', ds: 'dark souls', bf: 'battlefield', bo: 'black ops', mw: 'modern warfare',
  hl: 'half life', fs: 'farming simulator', sf: 'street fighter', fo: 'fallout', bl: 'borderlands', dl: 'dying light', eu: 'europa universalis', ck: 'crusader kings', mh: 'monster hunter', wd: 'watch dogs', cp: 'cyberpunk', cs: 'counter strike' };
const WHOLE = { l4d: 'left 4 dead', l4d2: 'left 4 dead 2', r6: 'rainbow six', fc3: 'far cry 3', fc4: 'far cry 4', fc5: 'far cry 5', fc6: 'far cry 6' };
const ALONE = { ark: 'ark survival' }; // too many names hold these letters
const has = Object.hasOwn, isNumber = (w) => /^\d/.test(number(w));

export function wordsOf(query) {
  const [first = '', ...rest] = words(query); if (!first) return [];
  if (has(WHOLE, first)) return [...WHOLE[first].split(' '), ...rest];
  if (!rest.length && has(ALONE, first)) return ALONE[first].split(' ');
  // "gta5" is "gta" and "5", "gtav" is "gta" and "v".
  const name = has(SHORT, first) ? first : Object.keys(SHORT).find((k) => first.startsWith(k) && (/^\d+$/.test(first.slice(k.length)) || ((k.length > 2 || k === 'ff') && isNumber(first.slice(k.length))))), end = name && first !== name ? [first.slice(name.length)] : [];
  return name && (name.length > 2 || isNumber([...end, ...rest][0] ?? '')) ? [...SHORT[name].split(' '), ...end, ...rest] : [first, ...rest];
}
// 0: the very name; 1: starts with it; 2: found later, at the start of a word; -1: not there. "Hades" is not in "Shades", "spiderman" is in "Spider-Man", "witcher" starts "The Witcher".
function find(list, needle) {
  const from = /^(?:the|a|an)$/.test(list[0]) && list.length > 1 ? 1 : 0;
  for (let i = 0; needle && i < list.length; i++) { const rest = list.slice(i).join(''); if (rest.startsWith(needle)) return i > from ? 2 : rest === needle ? 0 : 1; }
  return -1;
}
// Numbers count both ways: "gta 5" is in "Grand Theft Auto V".
export function tier(title, wanted) {
  const at = (name) => { const list = words(name); return [find(list, wanted.join('')), find(list.map(number), wanted.map(number).join(''))]; }, all = [...at(title), ...at(title.replace(/[([][^)\]]*[)\]]/g, ' '))].filter((n) => n >= 0); // "BioShock (2007)" is the very name too
  return all.length ? Math.min(...all) : -1;
}
const shared = (title, wanted) => { const list = new Set(words(title).map(number)); return wanted.filter((w) => list.has(number(w))).length; };
// What is sold beside a game, not the game.
const EXTRA = /\b(?:pack|bundle|kit|pass|credits|coins?|shark cards?|currency|points|upgrade|soundtrack|skins?|dlc|costumes?|cosmetics?|ranked access|retired)\b|\bedition and\b/i;
// The very name first, then the names with most of the words, the games before what goes with them, the best-known game. The editions of a game stay beside it.
export function sorted(list, wanted) {
  const fame = new Map(), rows = list.map((g) => { const base = baseOf(g.title).map(number).join(' '), at = tier(g.title, wanted); fame.set(base, Math.max(fame.get(base) ?? 0, g.reviews ?? 0)); return [g, base, at]; });
  const keys = rows.map(([g, base, at]) => [g, [at < 0, at > 0, -shared(g.title, wanted), EXTRA.test(g.title), -fame.get(base), base, g.title.length]]);
  return keys.sort(([, a], [, b]) => { const i = a.findIndex((x, n) => x !== b[n]); return i < 0 ? 0 : a[i] < b[i] ? -1 : 1; }).map(([g]) => g);
}

const https = (u) => { try { return new URL(u).protocol === 'https:' ? u : null; } catch { return null; } };
async function ask(path, signal) {
  const r = await fetch(`${API}/${path}`, { signal });
  if (!r.ok) throw new Error(r.status); return r.json();
}
// known: { appId: [US price on Steam in cents, usual price, name of the game's page, then for the games CheapShark does not place at Steam: title, number of reviews, % positive, picture] }
// editions: { name: [[number, price, usual price]] } that Steam sells, see src/editions.mjs.
function gameOf(c, full, known, editions) {
  const id = full.info.steamAppID ?? c.app, app = known[id], seen = full.deals.filter((d) => d.storeID === '1').sort((a, b) => a.price - b.price)[0], same = (p) => p && seen && near(seen.retailPrice * 100, p[1]);
  const moved = (p) => same(p) && Math.round(seen.price * 100) !== p[0]; // Steam's price changed since our last update: keep the newer one, without its price in other countries
  const offers = offersOf({ ...full, info: { ...full.info, title: c.title } }, moved(app) ? null : app, soldAs(editions, c.title).filter(([, ...p]) => !moved(p)));
  const page = known[offers.find((o) => o.appId)?.appId ?? (same(app) ? id : null)]?.[2];
  return { ids: [c.id], title: tidy(c.title), image: widest([...c.images, https(full.info.thumb)]), rating: c.rating, reviews: c.reviews, genres: [], page: page || undefined, checked: c.checked, offers };
}
// CheapShark wants the words in a row: when nothing comes back, try 5 as V, a short name in full, then without the last words.
// sold: gives the editions and DLC of these names, as in gameOf().
export async function findGames(wanted, { known = {}, sold = async () => ({}), signal, fetch: get = ask } = {}) {
  const roman = wanted.map(otherWay), [first, ...rest] = wanted, full = rest.length && first.length === 2 && has(SHORT, first) ? [[...SHORT[first].split(' '), ...rest]] : []; // "ac unity"
  const tries = [wanted, roman, ...full, wanted.slice(0, -1), wanted.slice(0, -2)], ours = Object.entries(known).filter(([, x]) => x[3] && tier(x[3], wanted) >= 0).map(([id, x]) => steamOnly(id, x, x.slice(3)));
  for (const [i, t] of tries.entries()) {
    if (t.join('').length < 2 || (i === 1 && roman.join() === wanted.join())) continue;
    // Two lists: offers, which say how well known a game is, and names, which has the games the first one leaves out.
    const title = encodeURIComponent(t.join(' ')), [offers, names] = await Promise.allSettled([get(`deals?title=${title}&pageSize=60&sortBy=Reviews`, signal), get(`games?title=${title}&limit=60`, signal)]);
    if (offers.status === 'rejected' && names.status === 'rejected') throw offers.reason;
    const found = new Map(), add = (id, name, app, thumb) => { const c = found.get(id) ?? { id, title: name, app, images: [], reviews: 0, rating: null, deals: [], checked: true }; c.images.push(https(thumb)); found.set(id, c); return c; };
    for (const r of offers.value ?? []) { const c = add(r.gameID, r.title, r.steamAppID, r.thumb); c.reviews = Number(r.steamRatingCount) || 0; c.rating = Number(r.steamRatingPercent) || null; c.deals.push({ storeID: r.storeID, dealID: r.dealID, price: r.salePrice, retailPrice: r.normalPrice }); }
    for (const r of names.value ?? []) add(r.gameID, r.external, r.steamAppID, r.thumb);
    const list = sorted([...found.values()].filter((c) => tier(c.title, t) >= 0 && !elsewhere(c.title)), t).slice(0, MOST), full = {};
    if (!list.length) continue;
    const [editions] = await Promise.all([sold(list.map((c) => c.title), signal), ...[0, 25].filter((n) => n < list.length).map(async (n) => {
      const part = list.slice(n, n + 25);
      try { Object.assign(full, await get(`games?ids=${part.map((c) => c.id).join(',')}`, signal)); }
      catch (e) { if (signal?.aborted) throw e; for (const c of part) c.checked = false; } // then only the offers already received are shown
    })]);
    const games = list.map((c) => gameOf(c, full[c.id] ?? { info: { steamAppID: c.app }, deals: c.deals }, known, editions)).filter((g) => g.offers.length);
    if (games.length) return merge([...ours, ...games]);
  }
  return ours;
}
// One search at a time; answers are kept for this visit. While a new one is on its way, the last answer stays: the page shows what still fits.
// data: gives { known, sold }.
export function searcher(show, data) {
  const done = new Map(); let timer, control, last = [];
  return (wanted, now) => {
    const key = wanted.join(' '); clearTimeout(timer); control?.abort();
    if (wanted.join('').length < 2) return show({ key, state: 'short', games: [] });
    if (done.has(key)) return show({ key, state: 'done', games: last = done.get(key) });
    show({ key, state: 'busy', games: last });
    timer = setTimeout(async () => {
      const mine = control = new AbortController(), late = setTimeout(() => mine.abort('late'), WAIT);
      try { const games = await findGames(wanted, { ...await data(), signal: mine.signal }); if (games.every((g) => g.checked)) done.set(key, games); if (mine === control && !mine.signal.aborted) show({ key, state: 'done', games: last = games }); }
      catch { if (mine === control && (!mine.signal.aborted || mine.signal.reason === 'late')) show({ key, state: 'failed', games: last }); }
      finally { clearTimeout(late); }
    }, now ? 0 : 450);
  };
}
