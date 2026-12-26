import { rank as cost } from './local.js?v=__V__';
// Wide artwork first: it fills a card better than a box cover.
const WIDE = [/steamstatic\.com/, /gamerpower\.com/, /fanatical\.com/, /epicgames\.com/];
const rank = (url) => { const i = WIDE.findIndex((re) => re.test(url)); return i < 0 ? WIDE.length : i; };
const key = (d) => (d.base ?? d.currency) + d.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export function groupDeals(deals) {
  const groups = new Map();
  for (const d of deals) groups.set(key(d), [...(groups.get(key(d)) ?? []), d]);
  return [...groups.values()].map((list) => {
    const offers = [...list].sort((a, b) => cost(a) - cost(b));
    const images = list.map((d) => d.image).filter(Boolean).sort((a, b) => rank(a) - rank(b));
    return { ...offers[0], offers, image: images[0] ?? null,
      rating: Math.max(0, ...list.map((d) => d.rating ?? 0)) || null, reviews: Math.max(0, ...list.map((d) => d.reviews ?? 0)),
      genres: [...new Set(list.flatMap((d) => d.genres ?? []))], page: list.find((d) => d.page)?.page };
  });
}
