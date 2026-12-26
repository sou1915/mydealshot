import { get, makeDeal, patiently } from '../lib.mjs';
export const name = 'steam';
const KIND = ['app', 'sub', 'bundle'];
export const parse = (data) => (data?.specials?.items ?? []).map((i) => makeDeal({
  source: name, id: i.id, title: i.name, store: 'Steam',
  price: i.final_price / 100, oldPrice: i.original_price / 100 || NaN, currency: i.currency,
  url: `https://store.steampowered.com/${KIND[i.type] ?? 'app'}/${i.id}/`,
  image: i.header_image ?? i.large_capsule_image,
  endsAt: i.discount_expiration ? i.discount_expiration * 1000 : null, rating: i.rating, reviews: i.reviews, appId: i.type === 0 ? i.id : null,
}));
// Full-size artwork and review count for one game, or {} when Steam does not answer.
export async function details(appId) {
  try {
    const app = (await get(`https://store.steampowered.com/api/appdetails?appids=${appId}&filters=basic,recommendations&cc=us&l=en`))[appId]?.data;
    return { image: app?.header_image, reviews: app?.recommendations?.total, free: app?.is_free };
  } catch { return {}; }
}
export async function fetch() {
  const data = await patiently('https://store.steampowered.com/api/featuredcategories?cc=us&l=en');
  await Promise.all((data?.specials?.items ?? []).filter((i) => i.type === 0)
    .map(async (i) => { i.reviews = (await details(i.id)).reviews; }));
  return parse(data);
}
