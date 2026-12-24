// The pages made for search engines: one address and one short name per language.
const T = (key, fr, en, es, ar) => ({ key, slug: { fr: fr[0], en: en[0], es: es[0], ar: en[0] }, name: { fr: fr[1], en: en[1], es: es[1], ar } });
export const TOPICS = [
  T('free', ['jeux-gratuits', 'Jeux gratuits'], ['free-games', 'Free games'], ['juegos-gratis', 'Juegos gratis'], 'ألعاب مجانية'),
  T('under5', ['jeux-pc-moins-de-5-dollars', 'Jeux PC à moins de 5 $'], ['pc-games-under-5-dollars', 'PC games under $5'], ['juegos-pc-menos-de-5-dolares', 'Juegos de PC por menos de 5 $'], 'ألعاب PC بأقل من 5 دولارات'),
  T('off90', ['jeux-pc-90-pourcent', 'Jeux PC à -90 %'], ['pc-games-90-percent-off', 'PC games at 90% off'], ['juegos-pc-90-por-ciento', 'Juegos de PC al -90 %'], 'ألعاب PC بخصم 90%'),
  T('action', ['jeux-action', 'Jeux d’action'], ['action-games', 'Action games'], ['juegos-accion', 'Juegos de acción'], 'ألعاب الأكشن'),
  T('adventure', ['jeux-aventure', 'Jeux d’aventure'], ['adventure-games', 'Adventure games'], ['juegos-aventura', 'Juegos de aventura'], 'ألعاب المغامرات'),
  T('rpg', ['jeux-rpg', 'Jeux RPG'], ['rpg-games', 'RPG games'], ['juegos-rol', 'Juegos de rol'], 'ألعاب تقمص الأدوار'),
  T('strategy', ['jeux-strategie', 'Jeux de stratégie'], ['strategy-games', 'Strategy games'], ['juegos-estrategia', 'Juegos de estrategia'], 'ألعاب الاستراتيجية'),
  T('simulation', ['jeux-simulation', 'Jeux de simulation'], ['simulation-games', 'Simulation games'], ['juegos-simulacion', 'Juegos de simulación'], 'ألعاب المحاكاة'),
  T('sports', ['jeux-sport', 'Jeux de sport'], ['sports-games', 'Sports games'], ['juegos-deportes', 'Juegos de deportes'], 'ألعاب الرياضة'),
  T('racing', ['jeux-course', 'Jeux de course'], ['racing-games', 'Racing games'], ['juegos-carreras', 'Juegos de carreras'], 'ألعاب السباقات'),
  T('casual', ['jeux-casual', 'Jeux décontractés'], ['casual-games', 'Casual games'], ['juegos-casual', 'Juegos casuales'], 'ألعاب خفيفة'),
  T('indie', ['jeux-independants', 'Jeux indépendants'], ['indie-games', 'Indie games'], ['juegos-indie', 'Juegos indie'], 'ألعاب مستقلة'),
];
export const pathOf = (topic, lang) => `/${lang}/${topic ? topic.slug[lang] + '/' : ''}`;
