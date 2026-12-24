// Small behaviours of the topic pages: local Steam prices, theme button, language menu, picture fallback.
import { COUNTRIES, countryName, countryOf, loadPlace, localize, rank } from './local.js?v=__V__';
import { TEXT, dateLocale, formatPercent } from './i18n.js?v=__V__';
import { compare, priceTag, rateLine, usNote } from './card.js?v=__V__';
const $ = (id) => document.getElementById(id), root = document.documentElement, { darkLabel, lightLabel } = document.body.dataset;
const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private browsing: lasts for this page only */ } };
const system = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : system.matches;
function show() { root.toggleAttribute('data-dark', isDark()); $('theme').setAttribute('aria-label', isDark() ? lightLabel : darkLabel); }
$('theme').onclick = () => { root.dataset.theme = isDark() ? 'light' : 'dark'; save('theme', root.dataset.theme); show(); };
system.addEventListener('change', show);
$('lang').addEventListener('change', (e) => { save('lang', e.target.selectedOptions[0].dataset.lang); location.href = e.target.value; });
function repair(img) { const alt = img.dataset.alt; if (alt) { delete img.dataset.alt; img.src = alt; } else img.remove(); }
for (const img of document.querySelectorAll('.pic img')) {
  img.addEventListener('error', () => repair(img));
  if (img.complete && !img.naturalWidth && img.currentSrc) repair(img);
}
show(); root.classList.remove('wait');

const lang = root.lang, t = TEXT[lang];
let country; try { country = localStorage.country; } catch { /* private browsing */ }
if (!COUNTRIES.includes(country)) country = countryOf(Intl.DateTimeFormat().resolvedOptions().timeZone);
const place = await loadPlace(country);
if (place.region !== 'us' || place.own !== 'USD') {
  const rate = rateLine(lang, t, place, (d) => new Date(d).toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'long', timeZone: 'UTC' }));
  $('where').textContent = [t.where(countryName(lang, country)), rate].filter(Boolean).join(' '); $('where').hidden = false;
  for (const card of document.querySelectorAll('.card')) {
    const list = JSON.parse(card.dataset.offers).map(([store, price, oldPrice, discount, url, appId]) => ({ store, price, oldPrice, discount, url, appId, currency: 'USD' }));
    const offers = localize(list, place).sort((a, b) => rank(a) - rank(b)), d = { ...offers[0], offers }, lead = card.querySelector('a');
    lead.href = d.url; card.querySelector('.at').textContent = d.store; card.querySelector('.tag').textContent = formatPercent(lang, d.discount);
    card.querySelector('.price').replaceWith(priceTag(lang, d, place));
    const note = usNote(lang, t, d), others = compare(lang, t, d);
    if (note) lead.append(note);
    if (others) card.querySelector('details').replaceWith(others);
  }
}
