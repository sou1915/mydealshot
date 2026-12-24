// Small behaviours of the topic pages: local Steam prices, theme button, language menu, picture fallback.
import { COUNTRIES, countryName, countryOf, localPrices } from './local.js?v=__V__';
import { TEXT, formatMoney, formatPercent } from './i18n.js?v=__V__';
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
const prices = await localPrices(country);
if (prices) {
  $('where').textContent = t.where(countryName(lang, country)); $('where').hidden = false;
  for (const card of document.querySelectorAll('.card')) {
    const lead = card.querySelector('a'), own = card.querySelector('.own'), at = card.querySelector('.at'), p = prices.p[card.dataset.app];
    if (!lead.querySelector('s') || card.querySelector('.price b').textContent === t.free) continue;
    const local = p && formatMoney(lang, p[0] / 100, prices.c);
    if (own && p) { own.querySelector('b').textContent = local; card.querySelector('summary').after(own); }
    // Steam leads the card if it already did, or if its local dollar price beats the others.
    if (p && (at.textContent === 'Steam' || (prices.c === 'USD' && p[0] / 100 < Number(card.dataset.worth)))) {
      if (own) lead.href = own.href;
      at.textContent = 'Steam'; card.querySelector('.price b').textContent = local; card.querySelector('.price s').textContent = formatMoney(lang, p[1] / 100, prices.c);
      card.querySelector('.tag').textContent = formatPercent(lang, Math.floor((1 - p[0] / p[1]) * 100 + 1e-9));
    } else { const note = document.createElement('span'); note.className = 'note'; note.textContent = t.usPrice; lead.append(note); }
  }
}
