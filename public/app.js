import { groupDeals } from './group.js';
const $ = (id) => document.getElementById(id), PAGE = 36, HOUR = 36e5;
let games = [], shown = PAGE, chip = 'all', stamp = null;

const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k) => k != null)); return e; };
const money = (n, currency) => n === 0 ? 'Gratuit' : new Intl.NumberFormat('fr-FR', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).format(n);
const pct = (d) => `-${d.discount} %`;
const link = (cls, d, ...kids) => { const a = el('a', cls, ...kids); a.href = d.url; a.target = '_blank'; a.rel = 'noopener nofollow'; return a; };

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
  if (h < 48) return el('span', 'soon', h < 1 ? 'Finit dans moins d’une heure' : `Finit dans ${Math.floor(h)} h`);
  return el('span', 'note', 'Jusqu’au ' + new Date(d.endsAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }));
}
const price = (d) => el('span', 'price', el('b', '', money(d.price, d.currency)), el('s', '', money(d.oldPrice, d.currency)));
const rating = (d) => d.rating && d.reviews >= 50 ? `${d.rating} % d’avis positifs sur Steam` : null;

function card(d) {
  const main = link('', d, picture(d.image), el('h3', '', d.title), el('span', 'row', price(d), el('span', 'at', d.store)), rating(d) && el('span', 'note', rating(d)), ends(d));
  const c = el('article', 'card', el('span', 'tag', pct(d)), main);
  if (d.offers.length > 1) c.append(el('details', '', el('summary', '', `Comparer ${d.offers.length} magasins`), ...d.offers.map((o) => link('', o, el('span', '', o.store), el('b', '', money(o.price, o.currency))))));
  return c;
}
function gift(d) { return link('gift', d, picture(d.image), el('div', '', el('strong', '', d.title), el('span', '', `${d.store}, au lieu de ${money(d.oldPrice, d.currency)}`), ends(d))); }

const CHIPS = { all: ['Toutes', () => true], p75: ['-75 % et plus', (d) => d.discount >= 75], p90: ['-90 % et plus', (d) => d.discount >= 90], u5: ['Moins de 5 $', (d) => d.price < 5], good: ['Très bien notés', (d) => d.rating >= 85 && d.reviews >= 50], soon: ['Finit bientôt', (d) => d.endsAt && Date.parse(d.endsAt) - Date.now() < 72 * HOUR] };
const known = (a, b) => b.reviews - a.reviews || b.discount - a.discount;
const SORTS = { known, discount: (a, b) => b.discount - a.discount || known(a, b), price: (a, b) => a.price - b.price || known(a, b), rating: (a, b) => (b.reviews >= 50 ? b.rating : 0) - (a.reviews >= 50 ? a.rating : 0) || known(a, b) };

const live = () => games.filter((d) => !d.endsAt || Date.parse(d.endsAt) > Date.now());
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

function renderTop() {
  const all = live(), paid = all.filter((d) => d.price > 0), free = all.filter((d) => d.price === 0);
  $('headline').textContent = paid.length ? `${plural(paid.length, 'jeu').replace('jeus', 'jeux')} PC à moitié prix ou moins` : 'Les jeux PC à moitié prix ou moins';
  $('status').textContent = 'Mis à jour le ' + stamp.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const top = paid.filter((d) => (d.rating ?? 75) >= 75 && d.discount >= 60).sort(known)[0] ?? [...paid].sort(known)[0];
  $('feature').replaceChildren(...(top ? [link('big', top, el('span', 'burst', pct(top)), picture(top.image, true), el('span', 'info', el('h2', '', top.title, el('small', '', `Chez ${top.store}`)), price(top)))] : []));
  $('gratuits').hidden = !free.length;
  $('free').replaceChildren(...free.sort((a, b) => (Date.parse(a.endsAt) || Infinity) - (Date.parse(b.endsAt) || Infinity) || b.oldPrice - a.oldPrice).map(gift));
}
function renderGrid() {
  const q = $('q').value.trim().toLowerCase(), store = $('store').value;
  const list = live().filter((d) => (q ? d.title.toLowerCase().includes(q) : d.price > 0) && CHIPS[chip][1](d) && (!store || d.offers.some((o) => o.store === store))).sort(SORTS[$('sort').value]);
  $('grid').replaceChildren(...list.slice(0, shown).map(card));
  $('count').textContent = plural(list.length, 'jeu').replace('jeus', 'jeux');
  $('more').hidden = list.length <= shown;
  for (const b of $('chips').children) b.setAttribute('aria-pressed', b.dataset.k === chip);
  if (!list.length) {
    const reset = el('button', 'reset', 'Effacer les filtres'); reset.type = 'button';
    reset.onclick = () => { $('q').value = $('store').value = ''; chip = 'all'; renderGrid(); };
    $('grid').append(el('div', 'empty', el('p', '', 'Aucun jeu ne correspond à ces filtres.'), reset));
  }
}
async function load() {
  try {
    const r = await fetch('data/deals.json', { cache: 'no-cache' }); if (!r.ok) throw 0;
    const data = await r.json(), next = new Date(data.generatedAt);
    if (stamp && +next === +stamp) return;
    stamp = next; games = groupDeals(data.deals);
    const s = $('store'), was = s.value; s.length = 1;
    for (const name of [...new Set(data.deals.filter((d) => d.price > 0).map((d) => d.store))].sort()) s.add(new Option(name, name));
    s.value = was; if (s.selectedIndex < 0) s.value = '';
    renderTop(); renderGrid();
  } catch { if (!stamp) $('status').textContent = 'Impossible de charger les promos. Rechargez la page dans quelques minutes.'; }
}
for (const [k, [label]] of Object.entries(CHIPS)) { const b = el('button', '', label); b.type = 'button'; b.dataset.k = k; b.onclick = () => { chip = k; shown = PAGE; renderGrid(); }; $('chips').append(b); }
for (const id of ['q', 'store', 'sort']) $(id).addEventListener('input', () => { shown = PAGE; renderGrid(); });
$('filters').addEventListener('submit', (e) => e.preventDefault());
$('more').onclick = () => { shown += PAGE; renderGrid(); };
load(); setInterval(load, 10 * 60 * 1000);
