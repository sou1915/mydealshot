import { makeDeal, patiently } from '../lib.mjs';
export const name = 'epic';
export function parse(data, now = Date.now()) {
  return (data?.data?.Catalog?.searchStore?.elements ?? []).map((e) => {
    const offer = (e.promotions?.promotionalOffers ?? []).flatMap((p) => p.promotionalOffers ?? [])
      .find((o) => Date.parse(o.startDate) <= now && now < Date.parse(o.endDate));
    const p = e.price?.totalPrice;
    if (!offer || !p) return null;
    const unit = 10 ** (p.currencyInfo?.decimals ?? 2);
    const slug = e.offerMappings?.[0]?.pageSlug ?? e.catalogNs?.mappings?.[0]?.pageSlug ?? e.productSlug;
    return makeDeal({
      source: name, id: e.id, title: e.title, store: 'Epic Games Store', // some free games come with a usual price of 0
      price: p.discountPrice / unit, oldPrice: p.originalPrice / unit, currency: p.currencyCode,
      url: slug ? `https://store.epicgames.com/en-US/p/${slug}` : 'https://store.epicgames.com/en-US/free-games',
      image: (e.keyImages?.find((k) => k.type === 'OfferImageWide') ?? e.keyImages?.[0])?.url, endsAt: offer.endDate,
    });
  });
}
export const fetch = async () => parse(await patiently('https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=US'));
