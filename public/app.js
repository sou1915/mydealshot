import { groupDeals } from './group.js?v=__V__';
import { byName, searcher, tier, words, wordsOf } from './search.js?v=__V__';
import { TOPICS, gameTopic, pathOf } from './topics.js?v=__V__';
import { validAds, withAds } from './ads.js?v=__V__';
import { COUNTRIES, countryName, countryOf, loadPlace, localize, placeOf, worth } from './local.js?v=__V__';
import { compare, el, link, ltr, money, priceTag, rateLine, usNote } from './card.js?v=__V__';
import { NAMES, TEXT, detect, dateLocale, formatMoney, formatPercent } from './i18n.js?v=__V__';
const $ = (id) => document.getElementById(id), PAGE = 36, HOUR = 36e5, root = document.documentElement;
let ads = [], deals = [], games = [], shown = PAGE, chip = 'all', genre = '', stamp = null, failed = false, online = { key: '', state: 'short', deals: [] };

// Private browsing can refuse storage; the choice then lasts for this visit only.
const saved = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const params = new URLSearchParams(location.search), asked = params.get('lang'); // set by the links on the topic pages
$('q').value = params.get('q')?.slice(0, 80) ?? '';
let lang = [asked, saved('lang')].find((l) => Object.hasOwn(NAMES, l ?? '')) ?? detect(zone, navigator.languages), t = TEXT[lang];

let country = COUNTRIES.includes(saved('country')) ? saved('country') : countryOf(zone);
let place = { ...placeOf(country), rates: {} };

const percent = (n) => formatPercent(lang, n);
const isolate = (s) => `\u2066${s}\u2069`;
const day = (d, time) => new Date(d).toLocaleString(dateLocale(lang, zone), { day: 'numeric', month: 'long', ...(time && { hour: '2-digit', minute: '2-digit' }) });

function picture(url, eager) {
  const box = el('span', 'pic');
  if (!url) return box;
  const urls = [...new Set([url.replace('capsule_231x87', 'header'), url])]; // the larger Steam artwork, when it exists
  const front = new Image(), back = new Image();
  back.className = 'fill'; front.alt = back.alt = ''; front.decoding = 'async'; front.loading = back.loading = eager ? 'eager' : 'lazy';
  front.onload = () => { if (Math.abs(front.naturalWidth / front.naturalHeight - 460 / 215) < 0.5) front.style.objectFit = 'cover'; else { back.src = front.src; box.prepend(back); } };
  front.onerror = () => { urls.shift(); if (urls.length) front.src = urls[0]; else front.remove(); };
  front.src = urls[0]; box.append(front); return box;
}
function ends(d) {
  if (!d.endsAt) return null;
  const h = (Date.parse(d.endsAt) - Date.now()) / HOUR;
  if (h < 48) return el('span', 'soon', t.hours(Math.floor(h)));
  return el('span', 'note', t.until(day(d.endsAt)));
}
const price = (d) => priceTag(lang, d, place);
const rating = (d) => d.rating && d.reviews >= 50 ? t.positive(d.rating) : null;

function card(d, first) {
  const main = link('', d, picture(d.image), el('h3', '', d.title), el('span', 'row', price(d), el('span', 'at', d.store)), rating(d) && el('span', 'note', rating(d)), ends(d), usNote(lang, t, d), first ? el('span', 'reset', t.go) : null);
  const c = el('article', first ? 'card game' : 'card', d.discount ? ltr(el('span', 'tag', percent(d.discount))) : null, main);
  const others = compare(lang, t, d); if (others) { others.open = Boolean(first); c.append(others); }
  if (d.page) { const by = el('a', 'by', t.byCountry); by.href = pathOf(gameTopic(d.page), lang); c.append(by); }
  return c;
}
function adCard(a) {
  const img = new Image(); img.src = a.image; img.alt = a.text; img.loading = 'lazy'; img.width = img.height = 600;
  const link = el('a', '', img); link.href = a.url; link.target = '_blank'; link.rel = 'sponsored noopener';
  const c = el('aside', 'card ad', link, el('span', 'note', t.ad)); c.setAttribute('aria-label', t.ad);
  img.onerror = () => c.remove(); return c;
}
function gift(d) { return link('gift', d, picture(d.image), el('div', '', el('strong', '', d.title), el('span', '', `${isolate(d.store)}${t.instead} ${isolate(money(lang, d.oldPrice, d))}`), ends(d))); }

const CHIPS = {
  all: [() => t.all, () => true],
  p75: [() => t.atLeast(isolate(percent(75))), (d) => d.discount >= 75],
  p90: [() => t.atLeast(isolate(percent(90))), (d) => d.discount >= 90],
  u5: [() => t.under(isolate(formatMoney(lang, 5, 'USD', 0))), (d) => worth(d) < 5],
  good: [() => t.good, (d) => d.rating >= 85 && d.reviews >= 50],
  soon: [() => t.soon, (d) => d.endsAt && Date.parse(d.endsAt) - Date.now() < 72 * HOUR],
};
const known = (a, b) => b.reviews - a.reviews || b.discount - a.discount;
const SORTS = { known, discount: (a, b) => b.discount - a.discount || known(a, b), price: (a, b) => worth(a) - worth(b) || known(a, b), rating: (a, b) => (b.reviews >= 50 ? b.rating : 0) - (a.reviews >= 50 ? a.rating : 0) || known(a, b) };

const live = () => games.filter((d) => !d.endsAt || Date.parse(d.endsAt) > Date.now());

function renderTop() {
  const all = live(), paid = all.filter((d) => d.price > 0), free = all.filter((d) => d.price === 0);
  $('headline').textContent = t.headline(paid.length);
  $('status').textContent = t.updated(day(stamp, true));
  $('rate').textContent = rateLine(lang, t, place, dateLocale(lang, zone));
  const top = paid.filter((d) => (d.rating ?? 75) >= 75 && d.discount >= 60).sort(known)[0] ?? [...paid].sort(known)[0];
  $('feature').replaceChildren(...(top ? [link('big', top, ltr(el('span', 'burst', percent(top.discount))), picture(top.image, true), el('span', 'info', el('h2', '', top.title, el('small', '', `${t.at} ${isolate(top.store)}`)), price(top)))] : []));
  $('gratuits').hidden = !free.length;
  $('free').replaceChildren(...free.sort((a, b) => (Date.parse(a.endsAt) || Infinity) - (Date.parse(b.endsAt) || Infinity) || b.oldPrice - a.oldPrice).map(gift));
}
// Our own deals and what the stores answered, as one list: our deals win, they carry the end date and the genre.
function results(wanted) {
  const same = (d) => words(d.title).join(''), id = (d) => `${d.store}|${same(d)}`, answered = online.key === wanted.join(' ') ? online.deals : [], names = new Set(answered.map(same));
  const ours = deals.filter((d) => tier(d.title, wanted) >= 0 || names.has(same(d))), seen = new Set(ours.map(id));
  const near = { ...place, steam: place.steam && { ...place.steam, p: { ...place.steam.g, ...place.steam.p } } };
  const list = localize([...ours, ...answered.filter((d) => !seen.has(id(d)))], near).map((d) => d.local && d.source === 'search' ? { ...d, discount: Math.floor((1 - d.price / d.oldPrice) * 100 + 1e-9) } : d);
  return groupDeals(list).filter((d) => !d.endsAt || Date.parse(d.endsAt) > Date.now());
}
// While searching, the filters are folded away and do not count: the closest game comes first, with every store open.
function renderSearch(wanted) {
  const list = results(wanted).sort(byName(wanted)), busy = online.state === 'busy', broken = online.state === 'failed', again = el('button', 'reset', t.retry);
  $('count').textContent = busy ? t.searching : broken ? t.searchFailed : t.games(list.length); $('count').classList.toggle('busy', busy);
  $('hint').hidden = place.region === 'us' || !list.some((d) => d.offers.some((o) => o.store === 'Steam' && o.abroad && o.price));
  again.type = 'button'; again.onclick = () => search(true);
  $('grid').replaceChildren(...list.slice(0, shown).map((d, i) => card(d, !i)), ...(broken ? [el('div', 'empty', again)] : !list.length && !busy && online.state !== 'short' ? [el('div', 'empty', el('p', '', t.notFound))] : []));
  $('more').hidden = list.length <= shown;
}
function renderGrid() {
  const wanted = wordsOf($('q').value), searching = wanted.length > 0;
  root.classList.toggle('searching', searching); $('deals-title').textContent = searching ? t.results : t.dealsTitle;
  if (searching) return renderSearch(wanted);
  $('hint').hidden = true; $('count').classList.remove('busy');
  const store = $('store').value, found = live().filter((d) => d.price > 0 && CHIPS[chip][1](d) && (!store || d.offers.some((o) => o.store === store)));
  const list = found.filter((d) => !genre || d.genres.includes(genre)).sort(SORTS[$('sort').value]);
  for (const b of $('genres').children) { // counts follow the other filters; an empty genre is hidden unless selected
    const g = b.dataset.g, n = g ? found.filter((d) => d.genres.includes(g)).length : found.length;
    b.lastChild.textContent = n; b.hidden = Boolean(g) && !n && g !== genre; b.setAttribute('aria-pressed', g === genre);
  }
  $('grid').replaceChildren(...withAds(list.slice(0, shown).map((d) => card(d)), ads.map(adCard)));
  $('count').textContent = t.games(list.length);
  $('more').hidden = list.length <= shown;
  for (const b of $('chips').children) b.setAttribute('aria-pressed', b.dataset.k === chip);
  if (!list.length) {
    const reset = el('button', 'reset', t.reset); reset.type = 'button';
    reset.onclick = () => { $('store').value = ''; chip = 'all'; genre = ''; renderGrid(); };
    $('grid').append(el('div', 'empty', el('p', '', t.empty), reset));
  }
}
const lookUp = searcher((r) => { online = r; if (stamp || failed) renderGrid(); }, async () => { try { return await (await fetch('data/games.json')).json(); } catch { return {}; } });
function search(now) {
  const wanted = wordsOf($('q').value), q = wanted.length > 0, was = root.classList.contains('searching'), url = new URL(location.href); shown = PAGE;
  // The words stay in the address: the back button closes the search, or finds the results again.
  if (q) url.searchParams.set('q', $('q').value.trim()); else url.searchParams.delete('q');
  if (url.href !== location.href) history[q && !was ? 'pushState' : 'replaceState'](null, '', url);
  if (q !== was) { root.classList.toggle('searching', q); scrollTo({ top: 0, behavior: 'instant' }); } // the page above the results folds or comes back
  lookUp(wanted, now === true);
}
addEventListener('popstate', () => { $('q').value = new URLSearchParams(location.search).get('q') ?? ''; search(true); });
// Runs when the deals or the country change; an answer for a country no longer selected is dropped.
async function showPrices() {
  const asked = country, next = await loadPlace(asked);
  if (asked !== country) return;
  place = next; games = groupDeals(localize(deals, place)); renderTop(); renderGrid();
}
async function load() {
  try {
    const r = await fetch('data/deals.json', { cache: 'no-cache' }); if (!r.ok) throw 0;
    const data = await r.json(), next = new Date(data.generatedAt);
    if (stamp && +next === +stamp) return;
    stamp = next; failed = false; deals = data.deals;
    const s = $('store'), was = s.value; s.length = 1;
    for (const name of [...new Set(data.deals.filter((d) => d.price > 0).map((d) => d.store))].sort()) s.add(new Option(name, name));
    s.value = was; if (s.selectedIndex < 0) s.value = '';
    await showPrices();
  } catch { if (!stamp) { failed = true; $('status').textContent = t.failed; } }
}
function setLang(next) {
  lang = next; t = TEXT[lang]; root.lang = lang; root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = t.title; document.querySelector('meta[name=description]').content = t.description;
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t[e.dataset.t];
  $('q').placeholder = t.search;
  $('topics').replaceChildren(...TOPICS.map((x) => { const a = el('a', '', x.name[lang]); a.href = pathOf(x, lang); return a; }));
  for (const [id, key] of [['q', 'search'], ['store', 'store'], ['sort', 'sort'], ['lang', 'language']]) $(id).setAttribute('aria-label', t[key]);
  $('country').replaceChildren(...COUNTRIES.map((c) => [countryName(lang, c), c]).sort((a, b) => a[0].localeCompare(b[0], lang)).map(([name, c]) => new Option(name, c)));
  $('country').value = country;
  $('lang').value = lang; $('langcode').textContent = lang === 'ar' ? 'ع' : lang.toUpperCase();
  $('chips').replaceChildren(...Object.entries(CHIPS).map(([k, [label]]) => {
    const b = el('button', '', label()); b.type = 'button'; b.dataset.k = k;
    b.onclick = () => { chip = k; shown = PAGE; renderGrid(); }; return b;
  }));
  $('genres').setAttribute('aria-label', t.genre);
  $('genres').replaceChildren(...['', ...Object.keys(t.genres)].map((g) => {
    const b = el('button', '', g ? t.genres[g] : t.allGenres, el('span', '', '')); b.type = 'button'; b.dataset.g = g;
    b.onclick = () => { genre = genre === g ? '' : g; shown = PAGE; renderGrid(); }; return b;
  }));
  showTheme();
  if (stamp) { renderTop(); renderGrid(); } else { $('headline').textContent = t.headline(0); $('deals-title').textContent = t.dealsTitle; $('status').textContent = failed ? t.failed : t.loading; }
}
const system = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : system.matches;
function showTheme() {
  root.toggleAttribute('data-dark', isDark()); $('theme').setAttribute('aria-label', isDark() ? t.light : t.dark); $('theme').title = isDark() ? t.light : t.dark;
  document.querySelector('meta[name=theme-color]').content = isDark() ? '#38209a' : '#5a34d6';
}
$('theme').onclick = () => { root.dataset.theme = isDark() ? 'light' : 'dark'; save('theme', root.dataset.theme); showTheme(); };
system.addEventListener('change', showTheme);
for (const [code, name] of Object.entries(NAMES)) $('lang').add(new Option(name, code));
$('lang').addEventListener('change', () => { save('lang', $('lang').value); setLang($('lang').value); });
$('country').addEventListener('change', () => { country = $('country').value; save('country', country); if (stamp) showPrices(); });
for (const id of ['store', 'sort']) $(id).addEventListener('input', () => { shown = PAGE; renderGrid(); });
$('q').addEventListener('input', search);
$('find').addEventListener('submit', (e) => { e.preventDefault(); $('q').blur(); search(true); }); // hides the phone's keyboard
$('more').onclick = () => { shown += PAGE; renderGrid(); };
setLang(lang); root.classList.remove('wait');
// GitHub lets browsers keep a page for ten minutes. When a newer version is out, reload once to get it.
async function checkVersion() {
  try {
    const { version } = await (await fetch('version.json', { cache: 'no-store' })).json();
    if (version === '__V__' || sessionStorage.version === version) return;
    sessionStorage.version = version; location.reload();
  } catch { /* offline, or storage refused: keep the page as it is */ }
}
async function loadAds() {
  try { ads = validAds(await (await fetch('ads.json', { cache: 'no-cache' })).json()); } catch { ads = []; }
  if (ads.length && stamp) renderGrid();
}
if ($('q').value) search(true);
load(); loadAds(); checkVersion(); setInterval(load, 10 * 60 * 1000);
