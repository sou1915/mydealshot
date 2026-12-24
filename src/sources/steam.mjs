import { get, makeDeal } from '../lib.mjs';
export const name = 'steam';
export const parse = (data) => (data?.specials?.items ?? []).map((i) => makeDeal({
  source: name, id: i.id, title: i.name, store: 'Steam', category: 'Gaming',
  price: i.final_price / 100, oldPrice: i.original_price / 100, currency: i.currency,
  url: `https://store.steampowered.com/${i.type === 1 ? 'sub' : 'app'}/${i.id}/`,
  image: i.header_image ?? i.large_capsule_image,
  endsAt: i.discount_expiration ? i.discount_expiration * 1000 : null,
}));
export const fetch = async () => parse(await get('https://store.steampowered.com/api/featuredcategories?cc=us&l=en'));
