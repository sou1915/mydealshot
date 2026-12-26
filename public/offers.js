// What a game costs in each store. The update, the page builder and the search all use this file, so a game has the same prices everywhere.

// The only stores shown, by CheapShark number: well-known shops, no marketplace where people resell keys.
export const STORES = { 1: 'Steam', 2: 'GamersGate', 3: 'Green Man Gaming', 7: 'GOG', 13: 'Ubisoft Store', 15: 'Fanatical', 21: 'WinGameStore', 23: 'GameBillet', 25: 'Epic Games Store', 27: 'Gamesplanet', 30: 'IndieGala', 32: 'AllYouPlay', 35: 'DreamGame' };
export const MIN_DISCOUNT = 50;
export const off = (price, usual) => Math.max(0, Math.floor((1 - price / usual) * 100 + 1e-9)); // never rounded up
export const isDeal = (d) => d.price === 0 || d.discount >= MIN_DISCOUNT;

export const words = (s) => s.replace(/[™®©'’.]/g, '').replace(/(\d),(?=\d{3})/g, '$1').replace(/\b40k\b/gi, '40000').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const ROMAN = ['', '', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi'];
export const number = (w) => ROMAN.indexOf(w) > 1 ? String(ROMAN.indexOf(w)) : w; // "vii" is 7
export const otherWay = (w) => (/^\d+$/.test(w) && ROMAN[w]) || number(w); // 7 as "vii", "vii" as 7
// Copies for a Mac, or that only work in one part of the world.
export const elsewhere = (title) => /[([](?:mac|linux|eu|na|row|us\/ca|latam|ru|cis|asia|sea|emea|apac|cn|jp|kr|tr)\b[^)\]]*[)\]]/i.test(title);
// Stores do not write a name the same way. What does not make another product: where it is played, its year, and words such as "Digital Edition".
const TAGS = /[([](?:pc|steam|gog|epic|uplay|ubisoft|origin|ea app|microsoft store|windows|dlc|(?:19|20)\d\d|classic|retired|2d pixel remaster)\b[^)\]]*[)\]]|\bthe video ?game\b/gi, NOISE = /^(?:editi?ons?|digital|standard|pc|version|dlc|hd|and|biohazard)$/, NAMED = /^(?:sid meiers|tom clancys) /;
// "Hogwarts Legacy: Deluxe Edition" and "Hogwarts Legacy Digital Deluxe", "Resident Evil 2" and "RESIDENT EVIL 2 / BIOHAZARD RE:2": the same key. merge() then compares the usual prices.
export function sameGame(title) {
  const said = words(title.replace(TAGS, ' ')), japan = said.includes('biohazard'), list = said.filter((w, i) => said.indexOf(w) === i || (/^\d+$/.test(w) && !japan)); // a word said twice counts once, but "Space Marine 2: Season Pass 2" is not the first pass
  const kept = list.filter((w) => !NOISE.test(w) && !(japan && w === 're')).map((w) => w === 'x' ? w : number(w)), bare = kept.filter((w) => !/^(?:the|an?)$/.test(w));
  return (bare.length > 2 ? bare : kept.length ? kept : list).join(' ').replace(NAMED, '').replace(/(\d) classic$/, '$1'); // "The Forest" and "Forest" may be two games, longer names are not
}

// CheapShark drops apostrophes, dashes and some accents.
const NAMES = [[/\b(Assassin|Baldur|Dragon|Mirror|Demon|King)s (?=Creed|Gate|Dogma|Edge|Souls|Bounty)/g, '$1’s '], [/\b(Marvel|Sid Meier|Tom Clancy|Tony Hawk|Garry)s (?=\S)/g, '$1’s '],
  [/\b(Director|Developer|Collector)(s) (?=Cut|Edition)/gi, '$1’$2 '], [/\bNo Mans Sky\b/g, 'No Man’s Sky'], [/\bDont Starve\b/g, 'Don’t Starve'], [/\bYoure\b/g, 'You’re'], [/\bRagnark\b/g, 'Ragnarok'], [/\s+:/g, ':'], [/\s{2,}/g, ' ']];
export const tidy = (title) => NAMES.reduce((s, [from, to]) => s.replace(from, to), String(title)).trim();

const PARTS = /\b(?:editions?|bundle|collection|pack|deluxe|ultimate|complete|gold|premium|definitive|enhanced|legendary|anniversary|goty|trilogy|anthology|upgrade|pass|dlc|soundtrack|expansion)\b|\s[+&]\s/i;
export const near = (a, b) => Math.abs(a / b - 1) < 0.02;
const cents = (n) => Math.round(n * 100);
const cheapest = (a, b) => a.price - b.price || (b.store === 'Steam') - (a.store === 'Steam');

// What Steam sells under this name on the pages of its games: [[number, price, usual price]] in cents. The number is the game's, or the one of an edition, such as "sub/822364".
// These names are kept in 32 files, by first word: a search opens the few it needs.
export const FILES = 32, fileOf = (name) => [...name.split(' ')[0]].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 9973, 7) % FILES;
export const soldAs = (editions, title) => { const name = sameGame(title); return Object.hasOwn(editions, name) ? editions[name] : []; };
const atSteam = (id, price, usual) => ({ store: 'Steam', price: price / 100, usual: usual / 100, url: `https://store.steampowered.com/${Number(id) ? 'app/' : ''}${id}/`, appId: Number(id) || id });
// One game's offers, cheapest first, one per store.
// game: as CheapShark gives it, { info: { title, steamAppID }, deals: [{ storeID, dealID, price, retailPrice }] }.
// app: [price, usual price] of its Steam page in the US, in cents, read at Steam itself. Without it, Steam's price is the one CheapShark saw.
// sold: what soldAs() gives for its title. CheapShark leaves out most of the editions that Steam sells.
export function offersOf({ info, deals }, app, sold = []) {
  const found = new Map();
  for (const d of deals) {
    const store = STORES[d.storeID], price = Number(d.price), usual = Number(d.retailPrice);
    if (store && price >= 0 && usual > 0 && !(found.get(store)?.price <= price)) found.set(store, { store, price, usual, url: `https://www.cheapshark.com/redirect?dealID=${d.dealID}` });
  }
  // CheapShark sometimes takes a Steam bundle for the game: Steam's own price replaces it, unless the title is an edition sold apart. But when the other stores give the
  // usual price that CheapShark saw at Steam, its Steam number is the wrong one: "PEAK" leads to the small "Peak", "Final Fantasy IV" to the older version.
  const seen = found.get('Steam'), others = [...found.values()].filter((o) => o !== seen), like = (n) => others.filter((o) => near(cents(o.usual), n)).length;
  const right = app && seen && (near(cents(seen.usual), app[1]) || (PARTS.test(info.title) ? others.length > 0 && like(app[1]) === others.length : !like(cents(seen.usual)) || like(app[1]) > like(cents(seen.usual))));
  // The same name, at the usual price that CheapShark saw at Steam or that most of the other stores give: this very product. "Resident Evil 4 (2005)" shares its name with the new one, not its price.
  const against = (n) => Math.max(0, ...others.map((o) => cents(o.usual)).filter((x) => !near(x, n)).map(like));
  const fits = (n) => (seen && near(cents(seen.usual), n)) || like(n) > against(n) || (!seen && like(n) > 0 && like(n) === against(n));
  const same = sold.filter(([, , usual]) => fits(usual)).sort((a, b) => a[1] - b[1])[0];
  const page = right && same?.[1] === app[0] && !PARTS.test(info.title); // at the same price, the page of the game rather than the one of a package
  if (same || right) found.set('Steam', same && !page ? atSteam(...same) : atSteam(info.steamAppID, ...app));
  if (!found.size) return [];
  // The game's usual price is Steam's when it was read there, else the one most stores give, else the lowest: a discount is never made bigger than it is.
  const steam = found.get('Steam'), all = [...found.values()], end = steam ? cents(steam.usual) % 100 : 0, bundle = steam && !steam.appId && end > 90 && end < 99; // 49.98 is two games at 24.99
  const usuals = all.filter((o) => !(bundle && o === steam)).map((o) => o.usual), count = (n) => usuals.filter((x) => x === n).length, top = Math.max(0, ...usuals.map(count)), often = usuals.filter((n) => count(n) === top);
  const usual = steam?.appId || (!bundle && often.includes(steam?.usual)) ? steam.usual : often.length ? Math.min(...often) : steam.price;
  // Less than half the usual price of the others is an older game of the same name, such as Resident Evil 2 from 1998 at GOG. A price twice the usual one is a newer game, or a collection.
  return all.filter((o) => o.usual > usual * 0.45 && o.price < usual * 1.9).map(({ usual: own, ...o }) => { const oldPrice = Math.min(usual, own); return { ...o, oldPrice, discount: off(o.price, oldPrice) }; }).sort(cheapest);
}

// A game known from Steam alone. app: [price, usual price] in cents. about: [title, number of reviews, % positive, picture].
export const steamOnly = (id, app, [name, reviews, rating, image]) => {
  const title = tidy(name.replace(/[™®©]/g, ''));
  return { ids: [], title, image: image ?? null, rating, reviews, genres: [], checked: true, offers: offersOf({ info: { title, steamAppID: id }, deals: [{ storeID: 1, price: app[0] / 100, retailPrice: app[1] / 100 }] }, app) };
};

// Wide artwork first: it fills a card better than a box cover.
const WIDE = [/steamstatic\.com/, /gamerpower\.com/, /fanatical\.com/, /epicgames\.com/], place = (url) => { const i = WIDE.findIndex((re) => re.test(url)); return i < 0 ? WIDE.length : i; };
export const widest = (urls) => urls.filter(Boolean).sort((a, b) => place(a) - place(b))[0] ?? null;

// Games as the site shows them: { ids: CheapShark numbers, title, image, rating, reviews, genres, page, checked: every store was asked, offers }.
const usualOf = (g) => Math.max(0, ...g.offers.filter((o) => o.price > 0).map((o) => o.oldPrice));
const CUT = /\b(?:deluxe|ultimate|premium|gold|complete|definitive|legendary|goty)$/i; // "Back 4 Blood Ultimate": the word "Edition" is missing
function join(list, named = list) { // named: those that give the title
  const best = (all) => [...all].sort((a, b) => (b.reviews ?? 0) - (a.reviews ?? 0) || CUT.test(a.title) - CUT.test(b.title) || a.title.length - b.title.length)[0], lead = best(named), known = best(list);
  const usual = Math.min(...list.map(usualOf).filter(Boolean)), found = new Map();
  for (const o of list.flatMap((g) => g.offers)) { const seen = found.get(o.store); if (!seen || o.price < seen.price || (o.price === seen.price && !seen.appId)) found.set(o.store, o); }
  const offers = [...found.values()].map((o) => { const oldPrice = o.price > 0 ? Math.min(o.oldPrice, usual) : o.oldPrice; return { ...o, oldPrice, discount: o.price > 0 ? off(o.price, oldPrice) : 100 }; }).sort(cheapest);
  return { ...lead, ids: [...new Set(list.flatMap((g) => g.ids ?? []))], image: widest(list.map((g) => g.image)), rating: known.rating, reviews: known.reviews,
    genres: [...new Set(list.flatMap((g) => g.genres ?? []))], ...(list.some((g) => g.app) && { app: lead.app ?? list.find((g) => g.app).app }), page: list.find((g) => g.page)?.page, checked: list.some((g) => g.checked), offers };
}
// What can follow the name of a game when it is the same product under a longer name: "Essentials Edition", "Game of the YoRHa Edition", "(Season Pass)", "Expansion Pack".
const inBrackets = /[([][^)\]]*[)\]]/g, all = (list) => new RegExp(`^(?:(?:${list})(?: |$))+$`);
const EDITION = all('deluxe|ultimate|complete|gold|premium|definitive|enhanced|legendary|anniversary|goty|game of (?:the )?(?:year|yorha)|\\d+th|\\d+ year|celebration|essentials|starter|revolution|reloaded|remastered|special|bonus|(?:final|directors) cut'), PACK = all('pack|bundle|chapter|campaign|expansion|add on|content|unit|race');
function longer(short, title) {
  const key = sameGame(title), rest = key.startsWith(`${short} `) ? key.slice(short.length + 1) : '';
  return sameGame(title.replace(inBrackets, ' ')) === short || EDITION.test(rest) || PACK.test(rest) || (/ edition$/i.test(title) && /^\S+$/.test(rest)); // "Black Edition", but not "Payback Deluxe Edition"
}
export const relatives = (a, b) => sameGame(a) === sameGame(b) || longer(sameGame(a), b) || longer(sameGame(b), a);
// The name without its edition, as a list of words.
const STOP = /^(?:editions?|digital|standard|deluxe|ultimate|complete|gold|premium|definitive|enhanced|legendary|anniversary|goty|celebration|essentials|starter|revolution|reloaded|remastered|special|bonus|biohazard|dlc|hd|directors|final|pack|bundle|collection)$/;
export function baseOf(title) {
  const list = words(title.replace(inBrackets, ' ')), end = list.findIndex((w, i) => list.slice(0, i).join('').length > 4 && (STOP.test(w) || (w === 'game' && list[i + 1] === 'of') || (/^\d+$/.test(w) && list[i + 1] === 'year')));
  const base = end < 0 ? list : list.slice(0, end); while (base.length > 1 && /^(?:the|an?|and)$/.test(base[base.length - 1])) base.pop();
  return base;
}
// One entry per game: the same name with a usual price more than a quarter apart is another product. A free offer goes with the game it gives.
export function merge(games) {
  const names = new Map(), apart = (a, b, most) => a && b && Math.max(a, b) > Math.min(a, b) * most;
  for (const g of games) {
    const key = sameGame(g.title), usual = usualOf(g), list = names.get(key) ?? names.set(key, []).get(key), same = list.find((x) => !apart(usual, x.usual, 1.25));
    if (same) { same.games.push(g); same.usual ||= usual; } else list.push({ key, usual, games: [g] });
  }
  // Steam sells the "Essentials Edition" of Dying Light under the name of the game. An edition that costs the same as the game, and that no store sells beside it, is the game.
  const list = [...names.values()].flat(), sold = (x) => x.games.flatMap((g) => g.offers), beside = (x, y) => sold(x).some((a) => sold(y).some((b) => a.store === b.store && !(a.appId && a.appId === b.appId))), longest = [...list].sort((a, b) => b.key.length - a.key.length);
  for (const x of longest) {
    const base = x.usual && longest.find((y) => list.includes(y) && y !== x && y.usual && !apart(x.usual, y.usual, 1.02) && x.games.some((g) => longer(y.key, g.title)) && !beside(x, y));
    if (base) { base.named ??= [...base.games]; base.games.push(...x.games); list.splice(list.indexOf(x), 1); }
  }
  return list.map((x) => x.games.length > 1 ? join(x.games, x.named) : x.games[0]);
}
