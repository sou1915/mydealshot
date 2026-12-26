// Price elements shared by the main page and the topic pages.
import { formatMoney, formatRate } from './i18n.js?v=__V__';
import { worth } from './local.js?v=__V__';
export const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k) => k != null)); return e; };
export const ltr = (e) => { e.dir = 'ltr'; return e; }; // prices and percentages keep their order inside Arabic text
export const link = (cls, d, ...kids) => { const a = el('a', cls, ...kids); a.href = d.url; a.target = '_blank'; a.rel = 'noopener nofollow'; return a; };
const round = (n) => Number(n.toPrecision(3));
export const money = (lang, n, d) => d.approx && n ? `≈ ${formatMoney(lang, round(n), d.currency)}` : formatMoney(lang, n, d.currency);

// Where the store does not charge in the country's own currency, the converted amount follows.
export function priceTag(lang, d, { own, rates }) {
  const extra = d.price > 0 && own !== d.currency && rates[own] ? ltr(el('small', '', `≈ ${formatMoney(lang, round(worth(d) * rates[own]), own)}`)) : null;
  const now = money(lang, d.price, d);
  return el('span', now.length > 10 ? 'price long' : 'price', ltr(el('b', '', now)), d.oldPrice > d.price ? ltr(el('s', '', formatMoney(lang, d.approx ? round(d.oldPrice) : d.oldPrice, d.currency))) : null, extra);
}
export const usNote = (lang, t, d) => !d.abroad || !d.price ? null : el('span', 'note', d.approx ? t.usPrice(`\u2066${formatMoney(lang, d.worth, 'USD')}\u2069`) : t.usPrice());
export function compare(lang, t, d) {
  if (d.offers.length < 2) return null;
  const note = d.offers.some((o) => o.approx) ? t.usConverted : d.offers.some((o) => o.local) && d.offers.some((o) => o.abroad) ? t.usOthers : null;
  return el('details', '', el('summary', '', t.compare(d.offers.length)), ...[...d.offers].sort((a, b) => worth(a) - worth(b)).map((o) => link('', o, el('span', '', o.store), ltr(el('b', '', money(lang, o.price, o))))), note && el('span', 'note', note));
}
// "1 $ = 10.3 MAD, rate of 24 December": the currency shown next to dollars, or the one US prices were converted to.
export function rateLine(lang, t, { pay, own, rates, date }, locale) {
  const to = own !== 'USD' && rates[own] ? own : pay;
  return to === 'USD' || !rates[to] ? '' : t.rate(`\u2066${formatMoney(lang, 1, 'USD', 0)} = ${formatRate(lang, rates[to], to)}\u2069`, new Date(date).toLocaleDateString(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' })); // the rate's own day, wherever the visitor is
}
