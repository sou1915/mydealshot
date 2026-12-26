// Small behaviours of the topic pages: local Steam prices, theme button, language menu, picture fallback.
import { COUNTRIES, countryName, countryOf, loadPlace, localize } from './local.js?v=__V__';
import { TEXT, formatMoney, formatPercent } from './i18n.js?v=__V__';
import { el, priceTag, rateLine, stores, usNote } from './card.js?v=__V__';
const $ = (id) => document.getElementById(id), root = document.documentElement, { darkLabel, lightLabel } = document.body.dataset;
const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private browsing: lasts for this page only */ } };
const system = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : system.matches;
function show() { root.toggleAttribute('data-dark', isDark()); $('theme').setAttribute('aria-label', isDark() ? lightLabel : darkLabel); document.querySelector('meta[name=theme-color]').content = isDark() ? '#38209a' : '#5a34d6'; }
$('theme').onclick = () => { root.dataset.theme = isDark() ? 'light' : 'dark'; save('theme', root.dataset.theme); show(); };
system.addEventListener('change', show);
$('lang').addEventListener('change', (e) => { save('lang', e.target.selectedOptions[0].dataset.lang); location.href = e.target.value; });
document.querySelector('.find').addEventListener('submit', (e) => { e.preventDefault(); const q = e.target.querySelector('input').value.trim(); if (q) location.href = `/?lang=${root.lang}&q=${encodeURIComponent(q)}`; });
function repair(img) { const alt = img.dataset.alt; if (alt) { delete img.dataset.alt; img.src = alt; } else img.remove(); }
for (const img of document.querySelectorAll('.pic img')) {
  img.addEventListener('error', () => repair(img));
  if (img.complete && !img.naturalWidth && img.currentSrc) repair(img);
}
show(); root.classList.remove('wait');

const lang = root.lang, t = TEXT[lang];
let country; try { country = localStorage.country; } catch { /* private browsing */ }
if (!COUNTRIES.includes(country)) country = countryOf(Intl.DateTimeFormat().resolvedOptions().timeZone);
const place = await loadPlace(country), sheet = document.querySelector('.sheet'), priced = document.querySelectorAll('.card[data-offers]');
if (sheet) { // page of one game: its price on Steam in this country is in the table, even when the game is not on sale
  const row = sheet.querySelector(`[data-r="${place.region}"]`), [currency, price, usual] = row?.dataset.p.split(',') ?? [];
  const game = JSON.parse(document.querySelector('.game').dataset.offers).find((o) => o[5]);
  place.steam = game ? { c: currency, p: { [game[5]]: row ? [Number(price), Number(usual)] : 0 } } : null; // no line for this country: Steam does not sell the game there
  const rate = place.own !== 'USD' && place.rates[place.own];
  for (const cell of rate ? sheet.querySelectorAll('td.own') : []) {
    const { u, p } = cell.parentElement.dataset, own = p.startsWith(place.own);
    if (u) cell.firstElementChild.textContent = own ? formatMoney(lang, p.split(',')[1] / 100, place.own) : `≈\u00a0${formatMoney(lang, Number((u * rate).toPrecision(3)), place.own)}`;
  }
  if (rate) for (const head of sheet.querySelectorAll('th.own')) head.textContent = place.own;
  if (row) {
    const mine = row.cloneNode(true); mine.className = 'mine';
    mine.querySelector('th').replaceChildren(countryName(lang, country), el('small', '', sheet.dataset.mine)); sheet.querySelector('tbody').prepend(mine);
  }
}
if (priced.length && (place.region !== 'us' || place.own !== 'USD')) {
  document.querySelector('.facts .us')?.remove();
  const rate = rateLine(lang, t, place);
  $('where').textContent = [t.where(countryName(lang, country)), rate].filter(Boolean).join(' '); $('where').hidden = false;
  for (const card of priced) {
    const offers = JSON.parse(card.dataset.offers).map(([store, price, oldPrice, discount, url, appId, endsAt]) => ({ store, price, oldPrice, discount, url, appId, endsAt }));
    const [d] = localize([{ checked: 'checked' in card.dataset, offers }], place), lead = card.querySelector('a');
    if (!d) continue;
    lead.href = d.url; card.querySelector('.at').textContent = d.store; card.querySelector('.tag').textContent = formatPercent(lang, d.discount); card.querySelector('.tag').hidden = !d.discount;
    card.querySelector('.price').replaceWith(priceTag(lang, d, place));
    const note = usNote(lang, t, d), others = stores(lang, t, d, { folded: !sheet }), old = card.querySelector('.stores,.only');
    if (note) lead.insertBefore(note, lead.querySelector('.reset'));
    if (others) { if (old) old.replaceWith(others); else lead.after(others); } else old?.remove();
  }
}
