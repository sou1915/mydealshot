export const NAMES = { fr: 'Français', ar: 'العربية', en: 'English', es: 'Español' };

// Languages of each region, main one first. The time zone gives the region without sending anything about the visitor.
const REGIONS = [
  [['ar', 'fr'], 'Africa/Casablanca Africa/El_Aaiun Africa/Algiers Africa/Tunis Africa/Nouakchott Africa/Djibouti Asia/Beirut'],
  [['ar'], 'Africa/Tripoli Africa/Cairo Africa/Khartoum Asia/Riyadh Asia/Dubai Asia/Qatar Asia/Kuwait Asia/Bahrain Asia/Muscat Asia/Aden Asia/Baghdad Asia/Amman Asia/Damascus Asia/Gaza Asia/Hebron'],
  [['fr'], 'Europe/Paris Europe/Brussels Europe/Luxembourg Europe/Monaco Africa/Abidjan Africa/Dakar Africa/Bamako Africa/Ouagadougou Africa/Lome Africa/Porto-Novo Africa/Niamey Africa/Douala Africa/Libreville Africa/Brazzaville Africa/Kinshasa Africa/Bangui Africa/Ndjamena Africa/Conakry Indian/Antananarivo Indian/Reunion Indian/Mayotte America/Guadeloupe America/Martinique America/Cayenne America/Port-au-Prince Pacific/Noumea Pacific/Tahiti'],
  [['es'], 'Europe/Madrid Atlantic/Canary Africa/Ceuta America/Mexico_City America/Monterrey America/Tijuana America/Cancun America/Merida America/Chihuahua America/Hermosillo America/Bogota America/Lima America/Santiago America/Caracas America/Buenos_Aires America/Guayaquil America/La_Paz America/Asuncion America/Montevideo America/Panama America/Costa_Rica America/Guatemala America/El_Salvador America/Tegucigalpa America/Managua America/Santo_Domingo America/Havana'],
];
// Among the region's languages, take the one the visitor's device prefers, else the region's main one.
export function detect(timeZone = '', preferred = []) {
  const wanted = preferred.map((l) => l.slice(0, 2).toLowerCase()).filter((l) => NAMES[l]);
  const region = timeZone.startsWith('America/Argentina/') ? ['es'] : REGIONS.find(([, zones]) => zones.split(' ').includes(timeZone))?.[0];
  if (region) return wanted.find((l) => region.includes(l)) ?? region[0];
  return wanted[0] ?? 'en';
}
export const dateLocale = (lang, timeZone = '') => ({ fr: 'fr-FR', en: 'en-GB', es: 'es-ES',
  ar: /Casablanca|El_Aaiun/.test(timeZone) ? 'ar-MA-u-nu-latn' : 'ar-EG-u-nu-latn' })[lang]; // Morocco has its own month names
const moneyLocale = (lang) => ({ fr: 'fr-FR', es: 'es-ES' })[lang] ?? 'en-US';
export const formatMoney = (lang, n, currency, digits = 2) => n === 0 ? TEXT[lang].free
  : new Intl.NumberFormat(moneyLocale(lang), { style: 'currency', currency, // "$" alone always means US dollars
    currencyDisplay: /USD|EUR|GBP/.test(currency) ? 'narrowSymbol' : 'symbol', minimumFractionDigits: currency !== 'USD' && Number.isInteger(n) ? 0 : digits, maximumFractionDigits: 2 }).format(n);
export const formatRate = (lang, n, currency) => new Intl.NumberFormat(moneyLocale(lang), { style: 'currency', currency, currencyDisplay: /EUR|GBP/.test(currency) ? 'narrowSymbol' : 'symbol', maximumSignificantDigits: 4 }).format(n);
export const formatPercent = (lang, n) => new Intl.NumberFormat(moneyLocale(lang), { style: 'percent' }).format(-n / 100);

const arGames = (n) => n === 1 ? 'لعبة واحدة' : n === 2 ? 'لعبتان' : n % 100 >= 3 && n % 100 <= 10 ? `${n} ألعاب` : `${n} لعبة`;

export const TEXT = {
  fr: {
    steamFor: 'Prix Steam pour', usPrice: (m) => m ? `Prix aux États-Unis : ${m}` : 'Prix aux États-Unis', usOthers: 'Autres magasins : prix aux États-Unis', where: (c) => `Prix Steam pour : ${c}. Autres magasins : prix aux États-Unis.`, usOnly: 'Prix aux États-Unis, en dollars.',
    usConverted: '≈ : prix aux États-Unis converti, hors taxes. Le magasin peut afficher un autre prix dans votre pays.', rate: (eq, d) => `${eq} au taux du ${d}`,
    ad: 'Publicité', genre: 'Genre', allGenres: 'Tous les genres', genres: { action: 'Action', adventure: 'Aventure', rpg: 'RPG', strategy: 'Stratégie', simulation: 'Simulation', sports: 'Sport', racing: 'Course', casual: 'Décontracté', indie: 'Indépendant', mmo: 'MMO' },
    title: 'MyDealShot, jeux PC à -50 % et plus', description: 'Les jeux PC à moitié prix ou moins, avec le meilleur prix trouvé pour chaque jeu, et les jeux gratuits du moment.',
    language: 'Langue', dark: 'Passer en mode sombre', light: 'Passer en mode clair',
    navFree: 'Gratuits', navDeals: 'Promos', games: (n) => `${n} ${n > 1 ? 'jeux' : 'jeu'}`,
    headline: (n) => n ? `${n} ${n > 1 ? 'jeux' : 'jeu'} PC à moitié prix ou moins` : 'Les jeux PC à moitié prix ou moins',
    tagline: 'Pour chaque jeu, le meilleur prix trouvé.', loading: 'Chargement des promos…', updated: (d) => `Mis à jour le ${d}`,
    failed: 'Impossible de charger les promos. Rechargez la page dans quelques minutes.',
    freeTitle: 'Gratuits en ce moment', dealsTitle: 'Toutes les promos', search: 'Chercher un jeu', store: 'Magasins', sort: 'Trier',
    known: 'Les plus connus', discount: 'Plus grosse remise', price: 'Prix le plus bas', rating: 'Mieux notés',
    all: 'Toutes', atLeast: (p) => `${p} et plus`, under: (m) => `Moins de ${m}`, good: 'Très bien notés', soon: 'Finit bientôt',
    more: 'Voir plus de promos', empty: 'Aucun jeu ne correspond à ces filtres.', reset: 'Effacer les filtres',
    compare: (n) => `Comparer ${n} magasins`, at: 'Chez', instead: ', au lieu de', free: 'Gratuit',
    positive: (n) => `${n} % d’avis positifs sur Steam`, until: (d) => `Jusqu’au ${d}`, hours: (h) => h < 1 ? 'Finit dans moins d’une heure' : `Finit dans ${h} h`,
    note: 'Prix Steam de votre pays ; pour les autres magasins, prix américain converti au taux du jour. Relevés automatiquement plusieurs fois par jour. Vérifiez le prix final chez le magasin avant d’acheter.',
    sources: 'Données :', independent: 'MyDealShot n’est affilié à aucun de ces sites.',
  },
  ar: {
    steamFor: 'أسعار Steam في', usPrice: (m) => m ? `السعر في الولايات المتحدة: ${m}` : 'السعر في الولايات المتحدة', usOthers: 'المتاجر الأخرى: الأسعار في الولايات المتحدة', where: (c) => `أسعار Steam في ${c}. المتاجر الأخرى: الأسعار في الولايات المتحدة.`, usOnly: 'الأسعار في الولايات المتحدة، بالدولار.',
    usConverted: '≈ : السعر الأمريكي بعد التحويل، دون الضرائب. قد يعرض المتجر سعرًا آخر في بلدك.', rate: (eq, d) => `${eq} بسعر صرف ${d}`,
    ad: 'إعلان', genre: 'النوع', allGenres: 'كل الأنواع', genres: { action: 'أكشن', adventure: 'مغامرات', rpg: 'تقمص أدوار', strategy: 'استراتيجية', simulation: 'محاكاة', sports: 'رياضة', racing: 'سباقات', casual: 'خفيفة', indie: 'مستقلة', mmo: 'جماعية ضخمة' },
    title: 'MyDealShot، ألعاب PC بخصم 50% أو أكثر', description: 'ألعاب PC بنصف السعر أو أقل، مع أفضل سعر وجدناه لكل لعبة، والألعاب المجانية حاليًا.',
    language: 'اللغة', dark: 'تفعيل الوضع الداكن', light: 'تفعيل الوضع الفاتح',
    navFree: 'مجانية', navDeals: 'العروض', games: (n) => n ? arGames(n) : 'لا توجد ألعاب',
    headline: (n) => n ? `${arGames(n)} للحاسوب بنصف السعر أو أقل` : 'ألعاب الحاسوب بنصف السعر أو أقل',
    tagline: 'أفضل سعر وجدناه لكل لعبة.', loading: 'جارٍ تحميل العروض…', updated: (d) => `آخر تحديث: ${d}`,
    failed: 'تعذّر تحميل العروض. أعد تحميل الصفحة بعد بضع دقائق.',
    freeTitle: 'مجانية الآن', dealsTitle: 'كل العروض', search: 'ابحث عن لعبة', store: 'المتاجر', sort: 'ترتيب',
    known: 'الأشهر', discount: 'أكبر خصم', price: 'أقل سعر', rating: 'الأعلى تقييمًا',
    all: 'الكل', atLeast: (p) => `خصم ${p.replace('-', '')} أو أكثر`, under: (m) => `أقل من ${m}`, good: 'تقييم ممتاز', soon: 'تنتهي قريبًا',
    more: 'عرض المزيد', empty: 'لا توجد لعبة تطابق هذه الفلاتر.', reset: 'مسح الفلاتر',
    compare: (n) => n === 2 ? 'قارن بين متجرين' : n <= 10 ? `قارن بين ${n} متاجر` : `قارن بين ${n} متجرًا`, at: 'لدى', instead: '، بدلًا من', free: 'مجانًا',
    positive: (n) => `${n}% تقييمات إيجابية على Steam`, until: (d) => `حتى ${d}`, hours: (h) => h < 1 ? 'ينتهي خلال أقل من ساعة' : `ينتهي خلال ${h} س`,
    note: 'أسعار Steam حسب بلدك، أما المتاجر الأخرى فبالسعر الأمريكي محوّلًا بسعر صرف اليوم. تُجمع آليًا عدة مرات في اليوم. تأكد من السعر النهائي في المتجر قبل الشراء.',
    sources: 'مصادر البيانات:', independent: 'موقع MyDealShot غير تابع لأي من هذه المواقع.',
  },
  en: {
    steamFor: 'Steam prices for', usPrice: (m) => m ? `US price: ${m}` : 'US price', usOthers: 'Other stores: US prices', where: (c) => `Steam prices for ${c}. Other stores: US prices.`, usOnly: 'US prices, in dollars.',
    usConverted: '≈ : US price converted, before tax. The store may show another price in your country.', rate: (eq, d) => `${eq} at the rate of ${d}`,
    ad: 'Ad', genre: 'Genre', allGenres: 'All genres', genres: { action: 'Action', adventure: 'Adventure', rpg: 'RPG', strategy: 'Strategy', simulation: 'Simulation', sports: 'Sports', racing: 'Racing', casual: 'Casual', indie: 'Indie', mmo: 'MMO' },
    title: 'MyDealShot, PC games at 50% off or more', description: 'PC games at half price or less, with the best price found for each one, plus the games that are free right now.',
    language: 'Language', dark: 'Switch to dark mode', light: 'Switch to light mode',
    navFree: 'Free', navDeals: 'Deals', games: (n) => `${n} ${n === 1 ? 'game' : 'games'}`,
    headline: (n) => n ? `${n} PC ${n === 1 ? 'game' : 'games'} at half price or less` : 'PC games at half price or less',
    tagline: 'The best price found for each game.', loading: 'Loading deals…', updated: (d) => `Updated ${d}`,
    failed: 'The deals could not be loaded. Reload the page in a few minutes.',
    freeTitle: 'Free right now', dealsTitle: 'All deals', search: 'Search for a game', store: 'Stores', sort: 'Sort',
    known: 'Best known', discount: 'Biggest discount', price: 'Lowest price', rating: 'Best rated',
    all: 'All', atLeast: (p) => `${p} or more`, under: (m) => `Under ${m}`, good: 'Highly rated', soon: 'Ending soon',
    more: 'Show more deals', empty: 'No game matches these filters.', reset: 'Clear filters',
    compare: (n) => `Compare ${n} stores`, at: 'At', instead: ', instead of', free: 'Free',
    positive: (n) => `${n}% positive reviews on Steam`, until: (d) => `Until ${d}`, hours: (h) => h < 1 ? 'Ends in under an hour' : `Ends in ${h} h`,
    note: 'Steam prices are those of your country; for other stores, the US price converted at the day’s rate. Collected automatically several times a day. Check the final price at the store before you buy.',
    sources: 'Data:', independent: 'MyDealShot is not affiliated with any of these sites.',
  },
  es: {
    steamFor: 'Precios de Steam para', usPrice: (m) => m ? `Precio en EE. UU.: ${m}` : 'Precio en EE. UU.', usOthers: 'Otras tiendas: precios en EE. UU.', where: (c) => `Precios de Steam para ${c}. Otras tiendas: precios en EE. UU.`, usOnly: 'Precios de EE. UU., en dólares.',
    usConverted: '≈ : precio de EE. UU. convertido, sin impuestos. La tienda puede mostrar otro precio en tu país.', rate: (eq, d) => `${eq} al cambio del ${d}`,
    ad: 'Publicidad', genre: 'Género', allGenres: 'Todos los géneros', genres: { action: 'Acción', adventure: 'Aventura', rpg: 'Rol', strategy: 'Estrategia', simulation: 'Simulación', sports: 'Deportes', racing: 'Carreras', casual: 'Casual', indie: 'Indie', mmo: 'MMO' },
    title: 'MyDealShot, juegos de PC al -50 % o más', description: 'Juegos de PC a mitad de precio o menos, con el mejor precio encontrado para cada uno, y los juegos gratis del momento.',
    language: 'Idioma', dark: 'Activar el modo oscuro', light: 'Activar el modo claro',
    navFree: 'Gratis', navDeals: 'Ofertas', games: (n) => `${n} ${n === 1 ? 'juego' : 'juegos'}`,
    headline: (n) => n ? `${n} ${n === 1 ? 'juego' : 'juegos'} de PC a mitad de precio o menos` : 'Juegos de PC a mitad de precio o menos',
    tagline: 'El mejor precio encontrado para cada juego.', loading: 'Cargando ofertas…', updated: (d) => `Actualizado el ${d}`,
    failed: 'No se pudieron cargar las ofertas. Recarga la página en unos minutos.',
    freeTitle: 'Gratis ahora mismo', dealsTitle: 'Todas las ofertas', search: 'Buscar un juego', store: 'Tiendas', sort: 'Ordenar',
    known: 'Más conocidos', discount: 'Mayor descuento', price: 'Precio más bajo', rating: 'Mejor valorados',
    all: 'Todas', atLeast: (p) => `${p} o más`, under: (m) => `Menos de ${m}`, good: 'Muy bien valorados', soon: 'Terminan pronto',
    more: 'Ver más ofertas', empty: 'Ningún juego coincide con estos filtros.', reset: 'Borrar filtros',
    compare: (n) => `Comparar ${n} tiendas`, at: 'En', instead: ', en lugar de', free: 'Gratis',
    positive: (n) => `${n} % de reseñas positivas en Steam`, until: (d) => `Hasta el ${d}`, hours: (h) => h < 1 ? 'Termina en menos de una hora' : `Termina en ${h} h`,
    note: 'Los precios de Steam son los de tu país; para las demás tiendas, el precio de EE. UU. convertido al cambio del día. Se recogen automáticamente varias veces al día. Comprueba el precio final en la tienda antes de comprar.',
    sources: 'Datos:', independent: 'MyDealShot no está afiliado a ninguno de estos sitios.',
  },
};
