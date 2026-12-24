export const MIN_DISCOUNT = 50;
const KEEP_STALE_MS = 24 * 3600 * 1000;

export async function get(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'deals-site/1.0' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return res.json();
}

export const httpsUrl = (u) => {
  try { return new URL(u).protocol === 'https:' ? new URL(u).href : null; } catch { return null; }
};

// The discount is always computed from the two prices, never taken from a title.
export function makeDeal({ source, id, title, store, category, price, oldPrice, currency = 'USD', url, image, endsAt, rating, reviews, appId }) {
  price = Number(price); oldPrice = Number(oldPrice);
  const link = httpsUrl(url);
  if (!title || !link || !Number.isFinite(price) || !Number.isFinite(oldPrice)) return null;
  if (price < 0 || oldPrice <= 0 || price >= oldPrice) return null;
  const end = endsAt ? new Date(endsAt) : null;
  return {
    id: `${source}:${id}`, source, title: String(title).trim(), store, category, price, oldPrice, currency,
    discount: Math.floor((1 - price / oldPrice) * 100 + 1e-9),
    url: link, image: httpsUrl(image),
    endsAt: end && !Number.isNaN(+end) ? end.toISOString() : null,
    rating: Number(rating) || null, reviews: Number(reviews) || 0, appId: Number(appId) || undefined,
  };
}

const key = (d) => `${d.store}|${d.title}`.toLowerCase().replace(/[^\p{L}\p{N}|]+/gu, '');

export function selectDeals(deals, now = Date.now(), min = MIN_DISCOUNT) {
  const best = new Map();
  for (const d of deals) {
    if (!d || d.discount < min || (d.endsAt && Date.parse(d.endsAt) <= now)) continue;
    const seen = best.get(key(d));
    if (!seen || d.price < seen.price || (d.price === seen.price && !seen.endsAt && d.endsAt)) best.set(key(d), d);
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
      if (fresh) all.push(...(previous.deals ?? []).filter((d) => d.source === s.name));
      status.push({ name: s.name, ok: false, error: e.message, updatedAt: old?.updatedAt ?? null });
    }
  }));
  status.sort((a, b) => a.name.localeCompare(b.name));
  return { generatedAt: new Date(now).toISOString(), sources: status, deals: selectDeals(all, now) };
}
