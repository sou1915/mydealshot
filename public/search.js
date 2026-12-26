// Finds any PC game, on sale or not, in the stores CheapShark compares. It runs in the visitor's browser.
const API = 'https://www.cheapshark.com/api/1.0/deals', WAIT = 15000;
// The only stores shown in the results, by CheapShark number: well-known shops, no marketplace where people resell keys.
export const STORES = { 1: 'Steam', 2: 'GamersGate', 3: 'GreenManGaming', 7: 'GOG', 13: 'Uplay', 15: 'Fanatical', 21: 'WinGameStore', 23: 'GameBillet', 25: 'Epic Games Store', 27: 'Gamesplanet', 30: 'IndieGala', 32: 'AllYouPlay', 35: 'DreamGame' };
// Short names players type, which the stores do not know. Those of two letters count only before a number: "re4", "ff 7".
const SHORT = { gta: 'grand theft auto', rdr: 'red dead redemption', cod: 'call of duty', gow: 'god of war', tlou: 'the last of us', nfs: 'need for speed', ets: 'euro truck simulator', dmc: 'devil may cry', dbd: 'dead by daylight', nms: 'no mans sky', ksp: 'kerbal space program', fifa: 'ea sports fc', kcd: 'kingdom come deliverance', poe: 'path of exile', bg: 'baldurs gate', ff: 'final fantasy', re: 'resident evil', ac: 'assassins creed', mk: 'mortal kombat', fh: 'forza horizon', fm: 'football manager', ds: 'dark souls' };
const ROMAN = ['', '', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];
const swap = (w) => ROMAN[w] || (ROMAN.indexOf(w) > 1 ? String(ROMAN.indexOf(w)) : w);

export const words = (s) => s.replace(/[™®©'’.]/g, '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
export function wordsOf(query) {
  const [first = '', ...rest] = words(query), [, name, number] = first.match(/^([a-z]+?)(\d*)$/) ?? [], full = Object.hasOwn(SHORT, name ?? '') ? SHORT[name] : null;
  return full && (name.length > 2 || /^\d/.test(number + (rest[0] ?? ''))) ? [...full.split(' '), ...(number ? [number] : []), ...rest] : [first, ...rest].filter(Boolean);
}
// 0: the very name; 1: starts with it; 2: found later, at the start of a word; -1: not there. "Hades" is not in "Shades", "spiderman" is in "Spider-Man".
export function tier(title, wanted) {
  const list = words(title), needle = wanted.join('');
  for (let i = 0; needle && i < list.length; i++) { const rest = list.slice(i).join(''); if (rest.startsWith(needle)) return i ? 2 : rest === needle ? 0 : 1; }
  return -1;
}
const shared = (title, wanted) => { const list = new Set(words(title)); return wanted.filter((w) => list.has(w) || list.has(swap(w))).length; };
export const byName = (wanted) => (a, b) => { const x = tier(a.title, wanted), y = tier(b.title, wanted); return (x < 0) - (y < 0) || shared(b.title, wanted) - shared(a.title, wanted) || x - y || b.reviews - a.reviews || b.discount - a.discount; };

const https = (u) => { try { return new URL(u).protocol === 'https:' ? u : null; } catch { return null; } };
// pages: { appId: [address of the game's page, US price on Steam in cents] }
export function parse(rows, pages = {}) {
  const best = new Map();
  for (const r of rows) {
    const store = STORES[r.storeID], price = Number(r.salePrice), oldPrice = Number(r.normalPrice), page = pages[r.steamAppID], key = `${store}|${r.gameID}`;
    if (!store || !r.title || !(price >= 0) || !(oldPrice > 0) || price > oldPrice || best.get(key)?.price <= price) continue;
    best.set(key, { id: r.dealID, source: 'search', title: r.title, store, price, oldPrice, currency: 'USD', discount: Math.floor((1 - price / oldPrice) * 100 + 1e-9), url: `https://www.cheapshark.com/redirect?dealID=${r.dealID}`, image: https(r.thumb),
      endsAt: null, rating: Number(r.steamRatingPercent) || null, reviews: Number(r.steamRatingCount) || 0, genres: [], page: page?.[0], appId: store === 'Steam' && page?.[1] === Math.round(price * 100) ? Number(r.steamAppID) : undefined }); // only then is Steam's price in the visitor's country known to be this game's
  }
  return [...best.values()];
}
async function ask(wanted, signal) {
  const r = await fetch(`${API}?title=${encodeURIComponent(wanted.join(' '))}&pageSize=60&sortBy=Reviews`, { signal });
  if (!r.ok) throw new Error(r.status); return r.json();
}
// CheapShark wants the words in a row: when nothing comes back, try 5 as V, then without the last words.
export async function findGames(wanted, { pages, signal, fetch: get = ask } = {}) {
  const roman = wanted.map(swap), tries = [wanted, roman, wanted.slice(0, -1), wanted.slice(0, -2)];
  for (const [i, t] of tries.entries()) {
    if (t.join('').length < 3 || (i === 1 && roman.join() === wanted.join())) continue;
    const found = parse(await get(t, signal), pages).filter((d) => tier(d.title, t) >= 0);
    if (found.length) return found;
  }
  return [];
}
// One search at a time; answers are kept for this visit.
export function searcher(show, pages) {
  const known = new Map(); let timer, control;
  return (wanted, now) => {
    const key = wanted.join(' '); clearTimeout(timer); control?.abort();
    if (wanted.join('').length < 3) return show({ key, state: 'short', deals: [] });
    if (known.has(key)) return show({ key, state: 'done', deals: known.get(key) });
    show({ key, state: 'busy', deals: [] });
    timer = setTimeout(async () => {
      const mine = control = new AbortController(), late = setTimeout(() => mine.abort('late'), WAIT);
      try { const deals = await findGames(wanted, { pages: await pages(), signal: mine.signal }); known.set(key, deals); if (mine === control && !mine.signal.aborted) show({ key, state: 'done', deals }); }
      catch { if (mine === control && (!mine.signal.aborted || mine.signal.reason === 'late')) show({ key, state: 'failed', deals: [] }); }
      finally { clearTimeout(late); }
    }, now ? 0 : 450);
  };
}
