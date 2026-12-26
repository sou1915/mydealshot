// Price elements shared by the main page and the topic pages.
import { formatDate, formatMoney, formatRate } from './i18n.js?v=__V__';
import { worth } from './local.js?v=__V__';
import { STORES } from './offers.js?v=__V__';
export const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k) => k != null)); return e; };
export const ltr = (e) => { e.dir = 'ltr'; return e; }; // prices and percentages keep their order inside Arabic text
export const link = (cls, d, ...kids) => { const a = el('a', cls, ...kids); a.href = d.url; a.target = '_blank'; a.rel = 'noopener nofollow'; return a; };
const round = (n) => Number(n.toPrecision(3));
export const money = (lang, n, d) => d.approx && n ? `≈\u00a0${formatMoney(lang, round(n), d.currency)}` : formatMoney(lang, n, d.currency);

// Where the store does not charge in the country's own currency, the converted amount follows.
export function priceTag(lang, d, { own, rates }) {
  const extra = d.price > 0 && own !== d.currency && rates[own] ? ltr(el('small', '', `≈\u00a0${formatMoney(lang, round(worth(d) * rates[own]), own)}`)) : null;
  const now = money(lang, d.price, d);
  return el('span', now.length > 10 ? 'price long' : 'price', ltr(el('b', '', now)), d.oldPrice > d.price ? ltr(el('s', '', formatMoney(lang, d.approx ? round(d.oldPrice) : d.oldPrice, d.currency))) : null, extra);
}
export const usNote = (lang, t, d) => !d.abroad || !d.price ? null : el('span', 'note', d.approx ? t.usPrice(`\u2066${formatMoney(lang, d.worth, 'USD')}\u2069`) : t.usPrice());

// Why the first store is the one we show: `badge` goes next to its name, `note` under the list, `only` when no other store has the game.
export function reasons(t, d) {
  const [first, ...rest] = d.offers, sure = Boolean(first.local) && rest.some((o) => worth(o) < worth(first) - 0.005); // a converted price looks lower than Steam's real one
  const note = sure ? t.why : d.offers.some((o) => o.approx) ? t.usConverted : d.offers.some((o) => o.local) && d.offers.some((o) => o.abroad) ? t.usOthers : null;
  return { badge: rest.length ? (sure ? t.sure : t.cheapest) : null, note: rest.length ? note : null, only: rest.length || !d.checked || !first.price ? null : t.only(Object.keys(STORES).length - 1) };
}
// What every store asks. folded: behind a "compare" button, for the lists of deals. brief: the page explains US prices once, under all the results.
export function stores(lang, t, d, { folded, brief } = {}) {
  const { badge, note, only } = reasons(t, d);
  if (folded && d.offers.length < 2) return only && el('span', 'note only', only);
  const rows = d.offers.map((o, i) => link(i ? '' : 'best', o, el('span', '', o.store, i || !badge ? null : el('em', '', badge)), ltr(el('b', '', money(lang, o.price, o)))));
  const list = [...rows, only && el('span', 'note', only), note && (!brief || note === t.why) && el('span', 'note', note)].filter(Boolean);
  return folded ? el('details', 'stores', el('summary', '', t.compare(rows.length)), ...list) : el('div', 'stores', ...list);
}
// "1 $ = 10.3 MAD, rate of 24 December": the currency shown next to dollars, or the one US prices were converted to.
export function rateLine(lang, t, { pay, own, rates, date }, zone) {
  const to = own !== 'USD' && rates[own] ? own : pay;
  return to === 'USD' || !rates[to] ? '' : t.rate(`\u2066${formatMoney(lang, 1, 'USD', 0)} = ${formatRate(lang, rates[to], to)}\u2069`, formatDate(lang, date, { day: 'numeric', month: 'long', timeZone: 'UTC' }, zone)); // the rate's own day, wherever the visitor is
}
