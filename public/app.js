import { MIN_DISCOUNT, fileOf, isDeal, merge, sameGame, widest } from './offers.js?v=__V__';
import { searcher, sorted, tier, wordsOf } from './search.js?v=__V__';
import { TOPICS, gameTopic, pathOf } from './topics.js?v=__V__';
import { validAds, withAds } from './ads.js?v=__V__';
import { COUNTRIES, countryName, countryOf, loadPlace, localize, placeOf, seenFrom, worth } from './local.js?v=__V__';
import { el, link, ltr, money, priceTag, rateLine, stores, usNote } from './card.js?v=__V__';
import { NAMES, TEXT, detect, formatDate, formatMoney, formatPercent } from './i18n.js?v=__V__';
const $ = (id) => document.getElementById(id), PAGE = 36, HOUR = 36e5, root = document.documentElement;
// deals: the games as published; games: the same with the prices of the visitor's country; online: the answer to the search.
let ads = [], deals = [], games = [], made = new Map(), shown = PAGE, chip = 'all', genre = '', stamp = null, ready = false, failed = false, online = { key: '', state: 'short', games: [] };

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
const day = (d, time) => formatDate(lang, d, { day: 'numeric', month: 'long', ...(time && { hour: '2-digit', minute: '2-digit' }) }, zone);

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
const rating = (d) => d.rating && d.reviews >= 50 ? el('span', 'note', t.positive(d.rating)) : null;

// found: a search result, with every store's price in sight. The deals keep them behind a button.
function card(d, found) {
  const text = [el('h3', '', d.title), el('span', 'row', price(d), el('span', 'at', d.store))], notes = [rating(d), ends(d), usNote(lang, t, d)];
  const main = link('', d, picture(d.image), ...(found ? [el('div', 'what', ...text), el('div', 'notes', ...notes)] : [...text, ...notes]));
  const c = el('article', found ? 'card hit' : 'card', d.discount ? ltr(el('span', 'tag', percent(d.discount))) : null, main, stores(lang, t, d, found ? { brief: true } : { folded: true }));
  if (d.page) { const by = el('a', 'by', t.byCountry); by.href = pathOf(gameTopic(d.page), lang); c.append(by); }
  return c;
}
// A card that has not changed is kept as it is: its picture does not blink and its list stays open.
function cards(list, found) {
  made = new Map(list.map((d) => { const key = `${lang}${found}${d.endsAt ? Math.floor(Date.now() / HOUR) : ''}${JSON.stringify(d)}`; return [key, made.get(key) ?? card(d, found)]; }));
  return [...made.values()];
}
function adCard(a) {
  const img = new Image(); img.src = a.image; img.alt = a.text; img.loading = 'lazy'; img.width = img.height = 600;
  const link = el('a', '', img); link.href = a.url; link.target = '_blank'; link.rel = 'sponsored noopener';
  const c = el('aside', 'card ad', link, el('span', 'note', t.ad)); c.setAttribute('aria-label', t.ad);
  img.onerror = () => c.remove(); return c;
}
function gift(d) { return link('gift', d, picture(d.image), el('div', '', el('strong', '', d.title), el('span', '', isolate(d.store) + (d.oldPrice ? `${t.instead} ${isolate(money(lang, d.oldPrice, d))}` : '')), ends(d))); }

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
  if (!stamp) return;
  const all = live(), paid = all.filter((d) => d.price > 0), free = all.filter((d) => d.price === 0);
  $('headline').textContent = t.headline(paid.length);
  $('status').textContent = t.updated(day(stamp, true));
  $('rate').textContent = rateLine(lang, t, place, zone);
  const top = paid.filter((d) => (d.rating ?? 75) >= 75 && d.discount >= 60).sort(known)[0] ?? [...paid].sort(known)[0];
  $('feature').replaceChildren(...(top ? [link('big', top, ltr(el('span', 'burst', percent(top.discount))), picture(top.image, true), el('span', 'info', el('h2', '', top.title, el('small', '', `${t.at} ${isolate(top.store)}`)), price(top)))] : []));
  $('gratuits').hidden = !free.length;
  $('free').replaceChildren(...free.sort((a, b) => (Date.parse(a.endsAt) || Infinity) - (Date.parse(b.endsAt) || Infinity) || b.oldPrice - a.oldPrice).map(gift));
}
// Our own games and what the stores answered, as one list. Prices just read replace ours, which can be an hour old; ours bring the genre, the page and the free offers.
function results(wanted) {
  const fits = (g) => tier(g.title, wanted) >= 0, used = new Set();
  const answered = (online.key === wanted.join(' ') ? online.games : online.games.filter(fits)).map((a) => {
    const ours = deals.find((g) => g.ids.some((id) => a.ids.includes(id))); if (!ours) return a;
    used.add(ours);
    const offers = a.offers.map((o) => ({ ...o, endsAt: ours.offers.find((x) => x.store === o.store && x.price === o.price)?.endsAt }));
    return { ...a, genres: ours.genres, page: a.page ?? ours.page, image: widest([ours.image, a.image]), offers: [...ours.offers.filter((o) => !o.price), ...offers] };
  });
  return localize(merge([...answered, ...deals.filter((g) => !used.has(g) && fits(g))]), place);
}
// While searching, the filters are folded away and do not count: the closest game comes first.
function renderSearch(wanted) {
  const list = sorted(results(wanted), wanted), busy = online.state === 'busy', broken = online.state === 'failed', again = el('button', 'reset', t.retry);
  $('count').textContent = busy ? t.searching : broken ? t.searchFailed : t.games(list.length); $('count').classList.toggle('busy', busy);
  // What the prices are, said once for all the results.
  const offers = list.slice(0, shown).flatMap((d) => d.offers.filter((o) => o.price)), some = (test) => offers.some(test);
  const hints = [some((o) => o.approx) ? t.usConverted : some((o) => o.abroad) ? t.usOthers : null, some((o) => o.store === 'Steam' && o.abroad) ? t.steamHint : null].filter(Boolean);
  $('hint').replaceChildren(...hints.map((x) => el('span', '', x))); $('hint').hidden = !hints.length;
  again.type = 'button'; again.onclick = () => search(true);
  $('grid').replaceChildren(...cards(list.slice(0, shown), true), ...(broken ? [el('div', 'empty', again)] : !list.length && !busy && online.state !== 'short' ? [el('div', 'empty', el('p', '', t.notFound))] : []));
  $('more').hidden = list.length <= shown; $('more').textContent = t.moreResults;
}
function renderGrid() {
  const wanted = wordsOf($('q').value), searching = wanted.length > 0;
  root.classList.toggle('searching', searching); $('deals-title').textContent = searching ? t.results : t.dealsTitle;
  if (searching) return renderSearch(wanted);
  $('hint').hidden = true; $('count').classList.remove('busy'); $('more').textContent = t.more;
  if (!stamp) { $('grid').replaceChildren(); $('count').textContent = ''; $('more').hidden = true; return; } // the line at the top says why
  const store = $('store').value, found = (store ? live().flatMap((d) => seenFrom(store, d)) : live()).filter((d) => d.price > 0 && isDeal(d) && CHIPS[chip][1](d));
  const list = found.filter((d) => !genre || d.genres.includes(genre)).sort(SORTS[$('sort').value]);
  for (const b of $('genres').children) { // counts follow the other filters; an empty genre is hidden unless selected
    const g = b.dataset.g, n = g ? found.filter((d) => d.genres.includes(g)).length : found.length;
    b.lastChild.textContent = n; b.hidden = Boolean(g) && !n && g !== genre; b.setAttribute('aria-pressed', g === genre);
  }
  $('grid').replaceChildren(...withAds(cards(list.slice(0, shown), false), ads.map(adCard)));
  $('count').textContent = t.games(list.length);
  $('more').hidden = list.length <= shown;
  for (const b of $('chips').children) b.setAttribute('aria-pressed', b.dataset.k === chip);
  if (!list.length) {
    const reset = el('button', 'reset', t.reset); reset.type = 'button';
    reset.onclick = () => { $('store').value = ''; chip = 'all'; genre = ''; renderGrid(); };
    $('grid').append(el('div', 'empty', el('p', '', t.empty), reset));
  }
}
const read = (name, signal) => fetch(`data/${name}.json`, { signal }).then((r) => r.json()).catch(() => ({}));
const sold = async (titles, signal) => Object.assign({}, ...await Promise.all([...new Set(titles.map((x) => fileOf(sameGame(x))))].map((n) => read(`editions/${n}`, signal))));
const lookUp = searcher((r) => { online = r; if (ready) renderGrid(); }, async () => ({ known: await read('games'), sold }));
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
  place = next; ready = true; games = localize(deals, place).filter(isDeal);
  const s = $('store'), was = s.value; s.length = 1; // the stores that have at least one deal
  for (const name of [...new Set(games.flatMap((d) => d.offers.filter((o) => o.price > 0 && o.discount >= MIN_DISCOUNT).map((o) => o.store)))].sort()) s.add(new Option(name, name));
  s.value = was; if (s.selectedIndex < 0) s.value = '';
  renderTop(); renderGrid();
}
async function load() {
  try {
    const r = await fetch('data/deals.json', { cache: 'no-cache' }); if (!r.ok) throw 0;
    const data = await r.json(), next = new Date(data.generatedAt);
    if (stamp && +next === +stamp) return;
    deals = data.games; stamp = next; failed = false;
  } catch { if (stamp) return; failed = true; $('status').textContent = t.failed; }
  await showPrices();
}
function setLang(next) {
  lang = next; t = TEXT[lang]; root.lang = lang; root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = t.title; document.querySelector('meta[name=description]').content = t.description;
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t[e.dataset.t];
  $('q').placeholder = t.search; $('menu').setAttribute('aria-label', t.menu); $('topics').setAttribute('aria-label', t.also); $('go').setAttribute('aria-label', t.find);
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
  if (ready) { renderTop(); renderGrid(); }
  if (!stamp) { $('headline').textContent = t.headline(0); $('deals-title').textContent = t.dealsTitle; $('status').textContent = failed ? t.failed : t.loading; }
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
$('lang').addEventListener('change', () => {
  const url = new URL(location.href); url.searchParams.delete('lang'); history.replaceState(null, '', url); // or the next visit to this address would bring the old language back
  save('lang', $('lang').value); setLang($('lang').value);
});
$('country').addEventListener('change', () => { country = $('country').value; save('country', country); if (ready) showPrices(); });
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
