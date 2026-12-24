// Official eBay Browse API. Needs EBAY_CLIENT_ID and EBAY_CLIENT_SECRET (free, developer.ebay.com).
import { get, makeDeal } from '../lib.mjs';
export const name = 'ebay';
export const enabled = () => Boolean(process.env.EBAY_CLIENT_ID && process.env.EBAY_CLIENT_SECRET);
const CATEGORIES = { 293: 'Tech', 58058: 'Tech', 15032: 'Tech', 1249: 'Gaming', 11450: 'Mode', 11700: 'Maison', 220: 'Jouets', 888: 'Sport' };

export const parse = (data, category) => (data?.itemSummaries ?? []).map((i) => {
  const old = i.marketingPrice?.originalPrice;
  if (!old || old.currency !== i.price?.currency) return null;
  return makeDeal({
    source: name, id: i.itemId, title: i.title, store: 'eBay', category, price: i.price.value, oldPrice: old.value,
    currency: i.price.currency, url: i.itemWebUrl, image: i.image?.imageUrl, endsAt: i.itemEndDate,
  });
});

export async function fetch() {
  const res = await globalThis.fetch('https://api.ebay.com/identity/v1/oauth2/token', {
    method: 'POST', signal: AbortSignal.timeout(20_000),
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: 'Basic ' + Buffer.from(`${process.env.EBAY_CLIENT_ID}:${process.env.EBAY_CLIENT_SECRET}`).toString('base64'),
    },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'https://api.ebay.com/oauth/api_scope' }),
  });
  if (!res.ok) throw new Error(`eBay sign-in failed: HTTP ${res.status}`);
  const { access_token } = await res.json();
  const filter = encodeURIComponent('buyingOptions:{FIXED_PRICE},conditions:{NEW}');
  const pages = await Promise.all(Object.entries(CATEGORIES).map(async ([id, category]) =>
    parse(await get(`https://api.ebay.com/buy/browse/v1/item_summary/search?category_ids=${id}&filter=${filter}&limit=200`, 'json', {
      Authorization: `Bearer ${access_token}`, 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_US',
    }), category)));
  return pages.flat();
}
