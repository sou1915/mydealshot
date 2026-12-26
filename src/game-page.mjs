// The content of one game's page: best price, stores, and Steam's price in every country.
import { reasons } from '../public/card.js';
import { formatMoney, formatPercent, TEXT } from '../public/i18n.js';
import { off } from '../public/offers.js';
import { PRICE_REGIONS } from '../public/regions.js';
import { gameTopic, pathOf } from '../public/topics.js';
import { GAME_WORDS, OTHERS, ZONE_CODES, ZONE_NAMES } from './game-words.mjs';
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const TOP = 10;

// Every offer in US dollars, cheapest first; at the same price Steam comes first, its price being read at the source.
export function pageOffers(game, id) {
  const us = game.steam?.us, steam = us && { store: 'Steam', price: us[1] / 100, oldPrice: us[2] / 100, url: `https://store.steampowered.com/app/${id}/`, appId: id };
  return [steam, ...(game.offers ?? [])].filter(Boolean).map((o) => ({ ...o, currency: 'USD', discount: off(o.price, o.oldPrice) })).sort((a, b) => a.price - b.price);
}
// Every store's price, as card.js shows it in the browser.
export function storeList(lang, d, folded) {
  const t = TEXT[lang], { badge, only } = reasons(t, d), alone = only ? `<span class="note only">${esc(only)}</span>` : '';
  if (folded && d.offers.length < 2) return alone;
  const rows = d.offers.map((o, i) => `<a${i ? '' : ' class="best"'} href="${esc(o.url)}" target="_blank" rel="noopener nofollow"><span>${esc(o.store)}${i || !badge ? '' : `<em>${esc(badge)}</em>`}</span><b dir="ltr">${esc(formatMoney(lang, o.price, 'USD'))}</b></a>`).join('') + alone;
  return folded ? `<details class="stores"><summary>${esc(t.compare(d.offers.length))}</summary>${rows}</details>` : `<div class="stores">${rows}</div>`;
}
// What page.js needs to price the offers for the visitor's country.
export const offerData = (d) => `data-offers="${esc(JSON.stringify(d.offers.map((o) => [o.store, o.price, o.oldPrice, o.discount, o.url, o.appId, o.endsAt])))}"${d.checked ? ' data-checked' : ''}`;
// Steam's price in each region, cheapest first. Regions whose currency has no known rate come last, without a conversion.
export function world(game, lang, rates) {
  const names = new Intl.DisplayNames([lang], { type: 'region' }), upper = (s) => s[0].toLocaleUpperCase(lang) + s.slice(1);
  return Object.entries(game.steam ?? {}).filter(([region]) => PRICE_REGIONS[region]).map(([region, [currency, final, initial]]) => {
    const codes = PRICE_REGIONS[region].split(' '), shared = region in ZONE_CODES || region in ZONE_NAMES, rate = currency === 'USD' ? 1 : rates[currency];
    return { region, currency, final, initial, usd: rate ? final / 100 / rate : null, name: upper(ZONE_NAMES[region]?.[lang] ?? names.of(ZONE_CODES[region] ?? codes[0])),
      more: region === 'us' ? OTHERS[lang] : shared ? codes.map((c) => names.of(c)).sort((a, b) => a.localeCompare(b, lang)).join(lang === 'ar' ? '، ' : ', ') : '' };
  }).sort((a, b) => (a.usd ?? Infinity) - (b.usd ?? Infinity) || a.name.localeCompare(b.name, lang));
}
const about = (lang, usd) => `≈\u00a0${formatMoney(lang, usd, 'USD')}`;
function table(rows, lang) {
  const w = GAME_WORDS[lang], money = (r) => esc(formatMoney(lang, r.final / 100, r.currency));
  return `<table class="world"><thead><tr><th scope="col">${esc(w.country)}</th><th scope="col">${esc(w.price)}</th><th scope="col" class="own">USD</th></tr></thead><tbody>${rows.map((r) =>
    `<tr data-r="${r.region}" data-p="${r.currency},${r.final},${r.initial}"${r.usd ? ` data-u="${r.usd.toFixed(3)}"` : ''}><th scope="row">${esc(r.name)}${r.more ? `<small>${esc(r.more)}</small>` : ''}</th><td><b dir="ltr">${money(r)}</b>${r.final < r.initial ? `<small dir="ltr">${formatPercent(lang, off(r.final, r.initial))}</small>` : ''}</td><td class="own"><bdi dir="ltr">${r.usd ? esc(r.currency === 'USD' ? formatMoney(lang, r.usd, 'USD') : about(lang, r.usd)) : ''}</bdi></td></tr>`).join('')}</tbody></table>`;
}
export const gameLinks = (games, lang) => games.map((g) => `<a href="${pathOf(gameTopic(g.slug, g.title), lang)}">${esc(g.title)}</a>`).join('');

// The search box of the pages other than the main one: page.js sends the words to the main page.
export const findBox = (lang) => `<form class="find" role="search"><button aria-label="${esc(TEXT[lang].find)}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5 21 21"/></svg></button><input type="search" enterkeyhint="search" placeholder="${esc(TEXT[lang].search)}" aria-label="${esc(TEXT[lang].search)}" autocomplete="off" spellcheck="false"></form>`;

export function gameContent(item, game, lang, { rates, day, until, related }) {
  const t = TEXT[lang], w = GAME_WORDS[lang], b = (s) => `<bdi>${esc(s)}</bdi>`, n = (s) => `<bdi dir="ltr">${esc(s)}</bdi>`, usd = (x) => n(formatMoney(lang, x, 'USD'));
  const offers = pageOffers(game, item.id), rows = world(game, lang, rates), best = offers[0], priced = rows.filter((r) => r.usd), low = game.low, text = [];
  if (!best) text.push(esc(w.none));
  else {
    text.push(`<span class="us">${best.discount ? w.best(usd(best.price), b(best.store), n(formatPercent(lang, best.discount))) : w.usual(usd(best.price), b(best.store))}</span>`); // page.js drops it where prices differ
    text.push(esc(t.usOnly));
    if (low) text.splice(1, 0, low.price >= best.price ? w.record(usd(best.price)) : w.low(usd(low.price), b(day(low.date))));
  }
  const near = priced[0], far = priced.at(-1);
  if (priced.length > 1 && far.usd > near.usd * 1.02) text.push(w.ends(b(near.name), n(about(lang, near.usd)), b(far.name), n(about(lang, far.usd))));
  const lead = (inner) => best ? `<a href="${esc(best.url)}" target="_blank" rel="noopener nofollow">${inner}</a>` : `<div>${inner}</div>`;
  const all = { offers, checked: !game.missing }, card = `<article class="card game" ${offerData(all)}><span class="tag" dir="ltr"${best?.discount ? '' : ' hidden'}>${formatPercent(lang, best?.discount ?? 0)}</span>`
    + lead(`<span class="pic">${game.image ? `<img class="wide" src="${esc(game.image)}" alt="${esc(item.title)}" decoding="async">` : ''}</span>${best ? `<span class="row"><span class="price"><b dir="ltr">${esc(formatMoney(lang, best.price, 'USD'))}</b>${best.discount ? `<s dir="ltr">${esc(formatMoney(lang, best.oldPrice, 'USD'))}</s>` : ''}</span><span class="at">${esc(best.store)}</span></span>`
      + (until ? `<span class="note">Steam · ${esc(until)}</span>` : '') + `<span class="reset">${esc(t.go)}</span>` : ''}`) + `${best ? storeList(lang, all) : ''}</article>`;
  const countries = rows.length ? `<h2 class="also">${esc(w.world)}</h2><div class="sheet" data-mine="${esc(w.mine)}">${table(rows.slice(0, TOP), lang)}${rows.length > TOP ? `<details><summary>${esc(w.all(rows.length - TOP))}</summary>${table(rows.slice(TOP), lang)}</details>` : ''}</div><p class="note rule">${esc(w.rule)}</p>` : '';
  const data = best && { '@context': 'https://schema.org', '@type': 'Product', name: item.title, image: game.image, category: 'PC game',
    offers: { '@type': 'AggregateOffer', priceCurrency: 'USD', lowPrice: best.price, highPrice: offers.at(-1).price, offerCount: offers.length } };
  return { text, usd: false, index: Boolean(best), body: `${card}\n${countries}\n<h2 class="also">${esc(w.others)}</h2>${findBox(lang)}<nav class="topics" aria-label="${esc(w.others)}">${gameLinks(related, lang)}</nav>`,
    data: data ? `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>\n` : '' };
}
