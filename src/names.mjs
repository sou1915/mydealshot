// CheapShark can give one game several numbers, one for each way the stores write its name: "Dying Light" at Steam, "Dying Light: Essentials Edition" elsewhere.
// Each game is looked up once, then again after a week. Kept as { number: { also: [the other numbers of the same game], at } }.
import { baseOf, elsewhere, merge, offersOf, otherWay, relatives } from '../public/offers.js';
import { byTitle, everyStore } from './sources/cheapshark.mjs';
const DAY = 24 * 3600 * 1000, AGAIN = 7 * DAY, FORGET = 45 * DAY;

// What to ask: the name without its edition, with numbers written both ways.
export function questions(title) {
  const base = baseOf(title); return [...new Set([base.join(' '), base.map(otherWay).join(' ')])];
}
// wanted: [{ id, title }]. CheapShark accepts about 55 requests a minute, hence the limit for one update and the pause. When it stops answering, what was found is kept.
export async function addNames(wanted, cache, failed, { now = Date.now(), limit = 40, pause = 1200, find = byTitle, stores = everyStore } = {}) {
  const all = new Map(wanted.map(({ id, title }) => [String(id), title])), todo = [...all].filter(([id]) => !(now - cache[id]?.at < AGAIN)).slice(0, limit), rows = new Map();
  try {
    for (const [id, title] of todo) {
      const found = [];
      for (const q of questions(title)) { found.push(...await find(q)); await new Promise((done) => setTimeout(done, pause)); }
      rows.set(id, [...new Set(found.filter((r) => r.gameID !== id && !elsewhere(r.external) && relatives(title, r.external)).map((r) => r.gameID))]);
    }
  } catch (e) { failed(e); }
  const several = [...rows].filter(([, list]) => list.length), shops = several.length ? await stores([...new Set(several.flat(2))], failed) : {};
  for (const [id, list] of rows) {
    if (list.length && !shops[id]) continue;
    const games = list.length ? [id, ...list].filter((x) => shops[x]).map((x) => ({ ids: [x], title: shops[x].info.title, offers: offersOf(shops[x]) })).filter((g) => g.offers.length) : [];
    cache[id] = { also: (merge(games).find((g) => g.ids.includes(id))?.ids ?? []).filter((x) => x !== id), at: now };
  }
  for (const [id, x] of Object.entries(cache)) if (!all.has(id) && now - x.at > FORGET) delete cache[id];
  return rows.size;
}
