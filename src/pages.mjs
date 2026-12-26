// Builds one plain HTML page per topic and language, plus the sitemap.
import { isDeal } from '../public/offers.js';
import { localize, placeOf } from '../public/local.js';
import { NAMES, TEXT, formatDate, formatMoney, formatPercent } from '../public/i18n.js';
import { TOPICS, gameTopic, pathOf } from '../public/topics.js';
import { esc, findBox, gameContent, gameLinks, offerData, pageOffers, storeList } from './game-page.mjs';
import { GAME_WORDS } from './game-words.mjs';
import { toSecond } from './dates.mjs';
export const SITE = 'https://mydealshot.net';
const LANGS = Object.keys(NAMES), MIN_GAMES = 4, MAX_CARDS = 60;

const known = (a, b) => b.reviews - a.reviews || b.discount - a.discount;
const RULES = { free: (d) => d.price === 0, under5: (d) => d.price > 0 && d.price < 5, off90: (d) => d.price > 0 && d.discount >= 90 };
const ruleOf = (topic) => topic ? RULES[topic.key] ?? ((d) => d.price > 0 && d.genres.includes(topic.key)) : (d) => d.price > 0;

const WORDS = {
  fr: { hub: 'Promos jeux PC', deals: 'en promo', month: (m) => ` (${m})`, app: 'Chercher et filtrer toutes les promos', none: 'Aucun jeu dans cette sélection pour le moment. Elle est mise à jour plusieurs fois par jour.',
    count: (n, x) => x === 'free' ? `${n} ${n > 1 ? 'jeux à récupérer gratuitement' : 'jeu à récupérer gratuitement'} en ce moment.` : `${n} ${n > 1 ? 'jeux sont' : 'jeu est'} en promo à -50 % ou plus en ce moment.`,
    star: (g, p, o) => `Le plus connu : ${g} à ${p} (${o}).`, cheap: (g, p) => `Le moins cher : ${g} à ${p}.`, rated: (g, r) => `Le mieux noté : ${g}, ${r} % d’avis positifs sur Steam.`, next: (g, d) => `Le prochain à expirer : ${g}, jusqu’au ${d}.`, worth: (g, p) => `Le plus cher d’habitude : ${g}, vendu ${p}.` },
  en: { hub: 'PC game deals', deals: 'on sale', month: (m) => ` (${m})`, app: 'Search and filter every deal', none: 'No game in this selection right now. It is updated several times a day.',
    count: (n, x) => x === 'free' ? `${n} ${n === 1 ? 'game' : 'games'} to claim for free right now.` : `${n} ${n === 1 ? 'game is' : 'games are'} at 50% off or more right now.`,
    star: (g, p, o) => `Best known: ${g} at ${p} (${o}).`, cheap: (g, p) => `Cheapest: ${g} at ${p}.`, rated: (g, r) => `Best rated: ${g}, with ${r}% positive reviews on Steam.`, next: (g, d) => `Next to expire: ${g}, until ${d}.`, worth: (g, p) => `Usually the most expensive: ${g}, sold for ${p}.` },
  es: { hub: 'Ofertas de juegos de PC', deals: 'en oferta', month: (m) => ` (${m})`, app: 'Buscar y filtrar todas las ofertas', none: 'No hay juegos en esta selección por ahora. Se actualiza varias veces al día.',
    count: (n, x) => x === 'free' ? `${n} ${n === 1 ? 'juego' : 'juegos'} para conseguir gratis ahora mismo.` : `${n} ${n === 1 ? 'juego está' : 'juegos están'} al -50 % o más ahora mismo.`,
    star: (g, p, o) => `El más conocido: ${g} por ${p} (${o}).`, cheap: (g, p) => `El más barato: ${g} por ${p}.`, rated: (g, r) => `El mejor valorado: ${g}, con un ${r} % de reseñas positivas en Steam.`, next: (g, d) => `El próximo en caducar: ${g}, hasta el ${d}.`, worth: (g, p) => `El más caro normalmente: ${g}, a ${p}.` },
  pt: { hub: 'Promoções de jogos de PC', deals: 'em promoção', month: (m) => ` (${m})`, app: 'Buscar e filtrar todas as promoções', none: 'Nenhum jogo nesta seleção no momento. Ela é atualizada várias vezes ao dia.',
    count: (n, x) => x === 'free' ? `${n} ${n === 1 ? 'jogo' : 'jogos'} para resgatar de graça agora.` : `${n} ${n === 1 ? 'jogo está' : 'jogos estão'} com 50% de desconto ou mais agora.`,
    star: (g, p, o) => `O mais conhecido: ${g} por ${p} (${o}).`, cheap: (g, p) => `O mais barato: ${g} por ${p}.`, rated: (g, r) => `O mais bem avaliado: ${g}, com ${r}% de análises positivas na Steam.`, next: (g, d) => `O próximo a acabar: ${g}, até ${d}.`, worth: (g, p) => `O mais caro normalmente: ${g}, vendido por ${p}.` },
  de: { hub: 'PC-Spiele-Angebote', deals: 'im Angebot', month: (m) => ` (${m})`, app: 'Alle Angebote durchsuchen und filtern', none: 'Zurzeit kein Spiel in dieser Auswahl. Sie wird mehrmals täglich aktualisiert.',
    count: (n, x) => x === 'free' ? `${n} ${n === 1 ? 'Spiel gibt' : 'Spiele gibt'} es gerade kostenlos.` : `${n} ${n === 1 ? 'Spiel ist' : 'Spiele sind'} gerade um 50 % oder mehr reduziert.`,
    star: (g, p, o) => `Am bekanntesten: ${g} für ${p} (${o}).`, cheap: (g, p) => `Am günstigsten: ${g} für ${p}.`, rated: (g, r) => `Am besten bewertet: ${g} mit ${r} % positiven Rezensionen auf Steam.`, next: (g, d) => `Läuft als Nächstes ab: ${g}, bis ${d}.`, worth: (g, p) => `Normalerweise am teuersten: ${g} für ${p}.` },
  tr: { hub: 'PC oyun indirimleri', deals: 'indirimde', month: (m) => ` (${m})`, app: 'Tüm indirimlerde ara ve filtrele', none: 'Şu an bu listede oyun yok. Liste günde birkaç kez güncellenir.',
    count: (n, x) => x === 'free' ? `Şu an ücretsiz alınabilen ${n} oyun var.` : `Şu an ${n} oyun %50 veya daha fazla indirimde.`,
    star: (g, p, o) => `En bilineni: ${g}, ${p} (${o}).`, cheap: (g, p) => `En ucuzu: ${g}, ${p}.`, rated: (g, r) => `En beğenileni: ${g}, Steam’de %${r} olumlu inceleme.`, next: (g, d) => `İlk sona erecek: ${g}, son gün ${d}.`, worth: (g, p) => `Normalde en pahalısı: ${g}, ${p}.` },
  id: { hub: 'Diskon game PC', deals: 'sedang diskon', month: (m) => ` (${m})`, app: 'Cari dan filter semua diskon', none: 'Saat ini tidak ada game dalam daftar ini. Daftar diperbarui beberapa kali sehari.',
    count: (n, x) => x === 'free' ? `${n} game bisa diklaim gratis saat ini.` : `${n} game sedang diskon 50% atau lebih.`,
    star: (g, p, o) => `Paling terkenal: ${g} seharga ${p} (${o}).`, cheap: (g, p) => `Termurah: ${g} seharga ${p}.`, rated: (g, r) => `Penilaian terbaik: ${g}, dengan ${r}% ulasan positif di Steam.`, next: (g, d) => `Berakhir paling cepat: ${g}, sampai ${d}.`, worth: (g, p) => `Biasanya paling mahal: ${g}, dijual ${p}.` },
  ar: { hub: 'عروض ألعاب PC', deals: 'بخصم', month: (m) => ` (${m})`, app: 'ابحث في كل العروض', none: 'لا توجد ألعاب في هذه القائمة حاليًا. يتم تحديثها عدة مرات في اليوم.',
    count: (n, x) => `${TEXT.ar.games(n)} ${x === 'free' ? 'متاحة مجانًا الآن.' : 'بخصم 50% أو أكثر الآن.'}`,
    star: (g, p, o) => `الأشهر: ${g} بسعر ${p} (${o}).`, cheap: (g, p) => `الأرخص: ${g} بسعر ${p}.`, rated: (g, r) => `الأعلى تقييمًا: ${g} بنسبة ${r}% من التقييمات الإيجابية على Steam.`, next: (g, d) => `أول لعبة ينتهي عرضها: ${g}، حتى ${d}.`, worth: (g, p) => `الأغلى عادةً: ${g}، وسعرها ${p}.` },
};

function card(d, lang, day) {
  const t = TEXT[lang], link = `href="${esc(d.url)}" target="_blank" rel="noopener nofollow"`;
  const big = d.image?.replace('capsule_231x87', 'header');
  const img = d.image ? `<img src="${esc(big)}"${big !== d.image ? ` data-alt="${esc(d.image)}"` : ''} alt="" loading="lazy" decoding="async"${/steamstatic|gamerpower|fanatical|epicgames/.test(d.image) ? ' class="wide"' : ''}>` : '';
  return `<article class="card" ${offerData(d)}><span class="tag" dir="ltr">${formatPercent(lang, d.discount)}</span><a ${link}><span class="pic">${img}</span><h2>${esc(d.title)}</h2>`
    + `<span class="row"><span class="price"><b dir="ltr">${esc(formatMoney(lang, d.price, d.currency))}</b>${d.oldPrice > d.price ? `<s dir="ltr">${esc(formatMoney(lang, d.oldPrice, d.currency))}</s>` : ''}</span><span class="at">${esc(d.store)}</span></span>`
    + (d.rating && d.reviews >= 50 ? `<span class="note">${esc(t.positive(d.rating))}</span>` : '') + (d.endsAt ? `<span class="note">${esc(t.until(day(d.endsAt)))}</span>` : '') + `</a>${storeList(lang, d, true)}${d.page ? `<a class="by" href="${pathOf(gameTopic(d.page, d.title), lang)}">${esc(t.byCountry)}</a>` : ''}</article>`;
}
function facts(list, topic, lang, day) {
  const w = WORDS[lang], b = (s) => `<bdi>${esc(s)}</bdi>`, money = (n, d) => b(formatMoney(lang, n, d.currency));
  if (!list.length) return [w.none];
  const out = [w.count(list.length, topic?.key)];
  if (topic?.key === 'free') {
    const next = list.filter((d) => d.endsAt).sort((x, y) => Date.parse(x.endsAt) - Date.parse(y.endsAt))[0], top = [...list].sort((x, y) => y.oldPrice - x.oldPrice)[0];
    if (next) out.push(w.next(b(next.title), day(next.endsAt)));
    return top.oldPrice ? [...out, w.worth(b(top.title), money(top.oldPrice, top))] : out;
  }
  const star = list[0], cheap = [...list].sort((x, y) => x.price - y.price || known(x, y))[0], rated = list.filter((d) => d.rating && d.reviews >= 500).sort((x, y) => y.rating - x.rating || known(x, y))[0];
  if (star.reviews) out.push(w.star(b(star.title), money(star.price, star), b(formatPercent(lang, star.discount))));
  if (cheap !== star) out.push(w.cheap(b(cheap.title), money(cheap.price, cheap)));
  if (rated && rated !== star && rated !== cheap) out.push(w.rated(b(rated.title), rated.rating));
  return out;
}
const alternates = (topic) => [...LANGS.map((l) => [l, SITE + pathOf(topic, l)]), ['x-default', topic ? SITE + pathOf(topic, 'en') : `${SITE}/`]];
export const hreflang = (topic) => alternates(topic).map(([l, u]) => `<link rel="alternate" hreflang="${l}" href="${u}">`).join('\n');
export const topicLinks = (lang, except) => [null, ...TOPICS].filter((x) => x !== except).map((x) => `<a href="${pathOf(x, lang)}">${esc(x ? x.name[lang] : WORDS[lang].hub)}</a>`).join('');

function selection(topic, lang, list, games, day, month) {
  const w = WORDS[lang], name = topic ? topic.name[lang] : w.hub, heading = topic && !RULES[topic.key] ? `${name} ${w.deals}` : name;
  const picture = topic && list.find((d) => /steamstatic|gamerpower/.test(d.image ?? ''))?.image, known = topic ? games.filter((g) => g.genres.includes(topic.key)) : games;
  return { heading, title: heading + w.month(month), text: facts(list, topic, lang, day), usd: topic?.key !== 'free' && list.length > 0, index: list.length >= MIN_GAMES, data: '',
    image: picture?.replace('capsule_231x87', 'header'), body: `<div id="grid">${list.slice(0, MAX_CARDS).map((d) => card(d, lang, day)).join('\n')}</div>
    <a class="reset" href="/?lang=${lang}#promos">${esc(w.app)}</a>\n    ${findBox(lang)}${known.length ? `\n    <h2 class="also">${esc(GAME_WORDS[lang].known)}</h2>\n    <nav class="topics" aria-label="${esc(GAME_WORDS[lang].known)}">${gameLinks(known, lang)}</nav>` : ''}` };
}
function page(topic, lang, { heading, title, text, usd, index, image, body, data, lost }, stamp, csp) {
  if (lang === 'fr') { const keep = (s) => s.replace(/ ([:;?!])/g, '\u00a0$1'); heading = keep(heading); text = text.map(keep); } // no line starts with a colon
  const t = TEXT[lang], w = WORDS[lang], plain = text.join(' ').replace(/<[^>]*>/g, '');
  const updated = formatDate(lang, stamp, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
  return `<!DOCTYPE html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
${csp}
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | MyDealShot</title>
<meta name="description" content="${plain}">
${!index ? '<meta name="robots" content="noindex,follow">\n' : ''}${lost ? '' : `<link rel="canonical" href="${SITE}${pathOf(topic, lang)}">\n${hreflang(topic)}\n`}<meta property="og:title" content="${esc(heading)}"><meta property="og:description" content="${plain}">
<meta property="og:url" content="${SITE}${pathOf(topic, lang)}"><meta property="og:type" content="website"><meta property="og:site_name" content="MyDealShot">
<meta property="og:image" content="${esc(image ?? `${SITE}/preview-2.png`)}"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#5a34d6">
<script src="/first.js?v=__V__"></script>
<link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="/style.css?v=__V__">
${data}</head>
<body data-dark-label="${esc(t.dark)}" data-light-label="${esc(t.light)}">
<header class="band hero short">
  <nav aria-label="${esc(t.menu)}">
    <a class="logo" href="/?lang=${lang}"><img src="/logo.svg?v=__V__" alt="" width="43" height="42">MyDealShot</a>
    <label class="ctl"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5.5 5 12.5 0 18M12 3c-5 5.5-5 12.5 0 18"/></svg><span aria-hidden="true">${lang === 'ar' ? 'ع' : lang.toUpperCase()}</span><select id="lang" aria-label="${esc(t.language)}">${LANGS.map((l) => `<option value="${pathOf(topic, l)}" data-lang="${l}"${l === lang ? ' selected' : ''}>${NAMES[l]}</option>`).join('')}</select></label>
    <button class="ctl" id="theme" type="button" aria-label="${esc(t.dark)}"><svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg><svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg></button>
  </nav>
  <h1>${esc(heading.replace(/ (?=(?:\d+|[IVX]+)(?!\S*\p{L}))/gu, '\u00a0'))}</h1>
  <p class="facts">${text.join(' ')}${usd ? ` ${esc(t.usOnly)}` : ''}</p>
  <p class="when">${esc(t.updated(updated))} UTC</p>
  <p class="when" id="where" hidden></p>
</header>
<main>
  <section class="band" id="promos">
    ${body}
    <h2 class="also">${esc(t.also)}</h2>
    <nav class="topics" aria-label="${esc(t.also)}">${topicLinks(lang, topic)}</nav>
  </section>
</main>
<footer class="band">
  <p>${esc(t.note)}</p>
  <p>${esc(t.sources)} <a href="https://www.cheapshark.com">CheapShark</a>, <a href="https://www.gamerpower.com">GamerPower</a>, <a href="https://store.steampowered.com">Steam</a>, <a href="https://store.epicgames.com">Epic Games</a></p>
  <p>${esc(t.independent)}</p>
  <p id="visits" hidden>${esc(t.visits)}</p>
  <p class="langs">${LANGS.filter((l) => l !== lang).map((l) => `<a href="${pathOf(topic, l)}" hreflang="${l}" lang="${l}">${NAMES[l]}</a>`).join(' ')}</p>
</footer>
<script type="module" src="/page.js?v=__V__"></script>
<script type="module" src="/visits.js?v=__V__"></script>
</body>
</html>
`;
}
const dealsIn = (data, now) => localize(data.games, placeOf('US'), now).filter(isDeal).sort(known); // US prices; page.js then shows those of the visitor's country
// What each page shows, without its words, under its English address: the games and prices of a list, or the prices of a game.
export const shownOn = (data, { list, prices }, now = Date.now()) => {
  const deals = dealsIn(data, now), games = list.filter((g) => prices[g.id]).map((g) => [gameTopic(g.slug, g.title), prices[g.id]]);
  return Object.fromEntries([...[null, ...TOPICS].map((topic) => [topic, deals.filter(ruleOf(topic)).slice(0, MAX_CARDS).map((d) => [d.title, d.price, d.store]).sort()]),
    ...games.map(([topic, g]) => [topic, [pageOffers(g).map((o) => [o.store, o.price]), Object.entries(g.steam ?? {}).map(([region, p]) => [region, ...p.slice(0, 3)]).sort(), g.low?.price]])].map(([topic, x]) => [pathOf(topic, 'en'), x]));
};
// known: { list, prices, rates } for the pages of the well-known games, and dates (src/dates.mjs).
export function renderPages(data, csp, now = Date.now(), { list: names = [], prices = {}, rates = {}, dates = {} } = {}) {
  const deals = dealsIn(data, now);
  const games = names.filter((g) => prices[g.id]).map((g) => ({ ...g, genres: prices[g.id].genres ?? [] }));
  const files = new Map(), urls = [], stamp = data.generatedAt;
  const add = (topic, lang, content) => {
    files.set(`${pathOf(topic, lang).slice(1)}index.html`, page(topic, lang, content, stamp, csp));
    if (content.index) urls.push([topic, SITE + pathOf(topic, lang)]);
  };
  const date = (lang, options) => (d) => formatDate(lang, d, { timeZone: 'UTC', month: 'long', ...options });
  for (const topic of [null, ...TOPICS]) {
    const list = deals.filter(ruleOf(topic));
    if (topic?.key === 'free') list.sort((a, b) => (Date.parse(a.endsAt) || Infinity) - (Date.parse(b.endsAt) || Infinity) || b.oldPrice - a.oldPrice);
    for (const lang of LANGS) add(topic, lang, selection(topic, lang, list, games, date(lang, { day: 'numeric' }), date(lang, { year: 'numeric' })(stamp)));
  }
  for (const item of games) {
    const topic = gameTopic(item.slug, item.title), alike = (g) => g.genres.filter((x) => item.genres.includes(x)).length;
    const related = games.filter((g) => g !== item).sort((a, b) => alike(b) - alike(a)).slice(0, 12), end = deals.find((d) => d.page === item.slug)?.offers.find((o) => o.store === 'Steam')?.endsAt;
    for (const lang of LANGS) {
      const w = GAME_WORDS[lang], until = end && TEXT[lang].until(date(lang, { day: 'numeric' })(end));
      const content = gameContent(item, prices[item.id], lang, { rates, related, until, day: date(lang, { day: 'numeric', year: 'numeric' }) });
      add(topic, lang, { ...content, heading: w.h1(item.title), title: w.title(item.title), image: prices[item.id].image });
    }
  }
  // What GitHub shows for an address that does not exist. Its link opens the main page, in the visitor's language.
  files.set('404.html', page(null, 'en', { heading: 'This page does not exist', title: 'Page not found', text: ['Search for the game you want, or see today’s deals.'], usd: false, index: false, lost: true, data: '',
    body: `${findBox('en')}<a class="reset" href="/">${esc(TEXT.en.dealsTitle)}</a>` }, stamp, csp));
  const entry = (topic, loc) => `<url><loc>${loc}</loc><lastmod>${dates[pathOf(topic, 'en')]?.[1] ?? toSecond(stamp)}</lastmod>${alternates(topic).map(([l, u]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${u}"/>`).join('')}</url>`;
  files.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${[entry(null, `${SITE}/`), ...urls.map(([t, u]) => entry(t, u))].join('\n')}\n</urlset>\n`);
  files.set('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  return files;
}
