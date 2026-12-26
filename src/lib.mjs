import { MIN_DISCOUNT, off } from '../public/offers.js';
const KEEP_STALE_MS = 24 * 3600 * 1000;

// pauses: how long to wait before each new try when the service is busy or does not answer.
export async function get(url, pauses = []) {
  for (let i = 0; ; i++) {
    let error, again = true;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'deals-site/1.0' }, signal: AbortSignal.timeout(20_000) });
      if (res.ok) return await res.json();
      error = new Error(`HTTP ${res.status} from ${new URL(url).host}`); again = res.status === 429 || res.status >= 500;
    } catch (e) { error = e; }
    if (!again || i >= pauses.length) throw error;
    await new Promise((done) => setTimeout(done, pauses[i]));
  }
}
export const patiently = (url) => get(url, [5000, 20_000]);
// A long list in several requests, a few at a time. Steam answers with an error when one weighs too much, which depends on the games: cut it in two, for the next lists as well.
export const inParts = (most, atOnce = 1) => async (ids, one) => {
  const all = {}, left = [...ids];
  await Promise.all(Array.from({ length: atOnce }, async () => {
    while (left.length) {
      const part = left.splice(0, most);
      try { Object.assign(all, await one(part)); }
      catch (e) { if (part.length < 30 || !e.message.startsWith('HTTP 5')) { left.length = 0; throw e; } most = Math.min(most, Math.ceil(part.length / 2)); left.unshift(...part); }
    }
  }));
  return all;
};
// Names inside Steam's HTML: "Heroes of Might &amp; Magic".
const ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
export const decode = (html) => html.replace(/&(?:#(\d+)|(amp|quot|apos|lt|gt|nbsp));/g, (_, code, name) => code ? String.fromCodePoint(code) : ENTITIES[name]);

export const httpsUrl = (u) => {
  try { return new URL(u).protocol === 'https:' ? new URL(u).href : null; } catch { return null; }
};

// The discount is always computed from the two prices, never taken from a title. A free offer may come without the game's usual price (0).
export function makeDeal({ source, id, title, store, price, oldPrice, currency = 'USD', url, image, endsAt, rating, reviews, appId, game }) {
  price = Number(price); oldPrice = Number(oldPrice);
  const link = httpsUrl(url);
  if (!title || !store || !link || !Number.isFinite(price) || !Number.isFinite(oldPrice) || currency !== 'USD') return null;
  if (price < 0 || oldPrice < 0 || (price > 0 && price >= oldPrice)) return null;
  const end = endsAt ? new Date(endsAt) : null;
  return {
    id: `${source}:${id}`, source, title: String(title).trim(), store, price, oldPrice, discount: price ? off(price, oldPrice) : 100,
    url: link, image: httpsUrl(image),
    endsAt: end && !Number.isNaN(+end) ? end.toISOString() : null,
    rating: Number(rating) || null, reviews: Number(reviews) || 0, appId: Number(appId) || undefined, game: game || undefined,
  };
}

const key = (d) => `${d.store}|${d.title}`.toLowerCase().replace(/[^\p{L}\p{N}|]+/gu, '');
const second = (d) => d.source === 'gamerpower'; // it repeats what the stores offer, with a rounded end date
// One deal per store and title: the cheapest, then the one read at the store itself. What it does not say is taken from the other.
export function selectDeals(deals, now = Date.now(), min = MIN_DISCOUNT) {
  const best = new Map();
  for (const d of deals) {
    if (!d || d.discount < min || (d.endsAt && Date.parse(d.endsAt) <= now)) continue;
    const seen = best.get(key(d));
    if (!seen) { best.set(key(d), d); continue; }
    const [a, b] = d.price < seen.price || (d.price === seen.price && (second(seen) > second(d) || (second(seen) === second(d) && !seen.endsAt && d.endsAt))) ? [d, seen] : [seen, d];
    best.set(key(d), a.price === b.price ? { ...b, ...Object.fromEntries(Object.entries(a).filter(([, v]) => v)) } : a);
  }
  return [...best.values()].sort((a, b) => b.discount - a.discount || b.oldPrice - a.oldPrice);
}

// A source that fails keeps its last good deals for up to 24 h, so one outage never empties the site.
export async function collect(sources, previous = {}, now = Date.now()) {
  const status = [];
  const all = [];
  await Promise.all(sources.map(async (s) => {
    try {
      // Parsers return null for entries that are not deals: zero deals is fine, zero entries means the format changed.
      const entries = await s.fetch();
      if (!entries.length) throw new Error('empty response');
      all.push(...entries.filter(Boolean));
      status.push({ name: s.name, ok: true, updatedAt: new Date(now).toISOString() });
    } catch (e) {
      const old = previous.sources?.find((x) => x.name === s.name);
      const fresh = old?.updatedAt && now - Date.parse(old.updatedAt) < KEEP_STALE_MS;
      if (fresh) all.push(...(previous.raw ?? previous.deals ?? []).filter((d) => d.source === s.name));
      status.push({ name: s.name, ok: false, error: e.message, updatedAt: old?.updatedAt ?? null });
    }
  }));
  status.sort((a, b) => a.name.localeCompare(b.name));
  return { generatedAt: new Date(now).toISOString(), sources: status, raw: selectDeals(all, now) };
}
