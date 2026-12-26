// The pages made for search engines: one address and one short name per language.
const T = (key, fr, en, es, ar, more) => {
  const all = { fr, en, es, ar: [en[0], ar], ...more };
  return { key, slug: Object.fromEntries(Object.entries(all).map(([l, [slug]]) => [l, slug])), name: Object.fromEntries(Object.entries(all).map(([l, [, name]]) => [l, name])) };
};
export const TOPICS = [
  T('free', ['jeux-gratuits', 'Jeux gratuits'], ['free-games', 'Free games'], ['juegos-gratis', 'Juegos gratis'], 'ألعاب مجانية',
    { pt: ['jogos-gratis', 'Jogos grátis'], de: ['kostenlose-spiele', 'Kostenlose Spiele'], tr: ['ucretsiz-oyunlar', 'Ücretsiz oyunlar'], id: ['game-gratis', 'Game gratis'] }),
  T('under5', ['jeux-pc-moins-de-5-dollars', 'Jeux PC à moins de 5 $'], ['pc-games-under-5-dollars', 'PC games under $5'], ['juegos-pc-menos-de-5-dolares', 'Juegos de PC por menos de 5 $'], 'ألعاب PC بأقل من 5 دولارات',
    { pt: ['jogos-pc-menos-de-5-dolares', 'Jogos de PC por menos de 5 dólares'], de: ['pc-spiele-unter-5-dollar', 'PC-Spiele unter 5 Dollar'], tr: ['5-dolar-alti-pc-oyunlari', '5 dolar altı PC oyunları'], id: ['game-pc-di-bawah-5-dolar', 'Game PC di bawah 5 dolar'] }),
  T('off90', ['jeux-pc-90-pourcent', 'Jeux PC à -90 %'], ['pc-games-90-percent-off', 'PC games at 90% off'], ['juegos-pc-90-por-ciento', 'Juegos de PC al -90 %'], 'ألعاب PC بخصم 90%',
    { pt: ['jogos-pc-90-porcento', 'Jogos de PC com 90% de desconto'], de: ['pc-spiele-90-prozent', 'PC-Spiele mit 90 % Rabatt'], tr: ['yuzde-90-indirimli-pc-oyunlari', '%90 indirimli PC oyunları'], id: ['game-pc-diskon-90-persen', 'Game PC diskon 90%'] }),
  T('action', ['jeux-action', 'Jeux d’action'], ['action-games', 'Action games'], ['juegos-accion', 'Juegos de acción'], 'ألعاب الأكشن',
    { pt: ['jogos-acao', 'Jogos de ação'], de: ['action-spiele', 'Action-Spiele'], tr: ['aksiyon-oyunlari', 'Aksiyon oyunları'], id: ['game-aksi', 'Game aksi'] }),
  T('adventure', ['jeux-aventure', 'Jeux d’aventure'], ['adventure-games', 'Adventure games'], ['juegos-aventura', 'Juegos de aventura'], 'ألعاب المغامرات',
    { pt: ['jogos-aventura', 'Jogos de aventura'], de: ['abenteuer-spiele', 'Abenteuerspiele'], tr: ['macera-oyunlari', 'Macera oyunları'], id: ['game-petualangan', 'Game petualangan'] }),
  T('rpg', ['jeux-rpg', 'Jeux RPG'], ['rpg-games', 'RPG games'], ['juegos-rol', 'Juegos de rol'], 'ألعاب تقمص الأدوار',
    { pt: ['jogos-rpg', 'Jogos de RPG'], de: ['rollenspiele', 'Rollenspiele'], tr: ['rpg-oyunlari', 'RPG oyunları'], id: ['game-rpg', 'Game RPG'] }),
  T('strategy', ['jeux-strategie', 'Jeux de stratégie'], ['strategy-games', 'Strategy games'], ['juegos-estrategia', 'Juegos de estrategia'], 'ألعاب الاستراتيجية',
    { pt: ['jogos-estrategia', 'Jogos de estratégia'], de: ['strategiespiele', 'Strategiespiele'], tr: ['strateji-oyunlari', 'Strateji oyunları'], id: ['game-strategi', 'Game strategi'] }),
  T('simulation', ['jeux-simulation', 'Jeux de simulation'], ['simulation-games', 'Simulation games'], ['juegos-simulacion', 'Juegos de simulación'], 'ألعاب المحاكاة',
    { pt: ['jogos-simulacao', 'Jogos de simulação'], de: ['simulationsspiele', 'Simulationsspiele'], tr: ['simulasyon-oyunlari', 'Simülasyon oyunları'], id: ['game-simulasi', 'Game simulasi'] }),
  T('sports', ['jeux-sport', 'Jeux de sport'], ['sports-games', 'Sports games'], ['juegos-deportes', 'Juegos de deportes'], 'ألعاب الرياضة',
    { pt: ['jogos-esportes', 'Jogos de esportes'], de: ['sportspiele', 'Sportspiele'], tr: ['spor-oyunlari', 'Spor oyunları'], id: ['game-olahraga', 'Game olahraga'] }),
  T('racing', ['jeux-course', 'Jeux de course'], ['racing-games', 'Racing games'], ['juegos-carreras', 'Juegos de carreras'], 'ألعاب السباقات',
    { pt: ['jogos-corrida', 'Jogos de corrida'], de: ['rennspiele', 'Rennspiele'], tr: ['yaris-oyunlari', 'Yarış oyunları'], id: ['game-balapan', 'Game balapan'] }),
  T('casual', ['jeux-casual', 'Jeux décontractés'], ['casual-games', 'Casual games'], ['juegos-casual', 'Juegos casuales'], 'ألعاب خفيفة',
    { pt: ['jogos-casuais', 'Jogos casuais'], de: ['casual-spiele', 'Casual-Spiele'], tr: ['basit-eglence-oyunlari', 'Basit eğlence oyunları'], id: ['game-kasual', 'Game kasual'] }),
  T('indie', ['jeux-independants', 'Jeux indépendants'], ['indie-games', 'Indie games'], ['juegos-indie', 'Juegos indie'], 'ألعاب مستقلة',
    { pt: ['jogos-indie', 'Jogos indie'], de: ['indie-spiele', 'Indie-Spiele'], tr: ['bagimsiz-oyunlar', 'Bağımsız oyunlar'], id: ['game-indie', 'Game indie'] }),
];
// The page of one game, shaped like a topic so that the same functions build its addresses.
const GAME = { fr: 'jeu', en: 'game', es: 'juego', pt: 'jogo', de: 'spiel', tr: 'oyun', id: 'game', ar: 'game' };
export const gameTopic = (slug, title) => ({ key: 'game', slug: Object.fromEntries(Object.entries(GAME).map(([l, word]) => [l, `${word}/${slug}`])), name: Object.fromEntries(Object.keys(GAME).map((l) => [l, title])) });
export const pathOf = (topic, lang) => `/${lang}/${topic ? topic.slug[lang] + '/' : ''}`;
