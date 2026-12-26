# MyDealShot (mydealshot.net)

Collecte les promotions de jeux vidéo de 50% et plus, et les affiche sur un site statique mis à jour toutes les heures.

- `npm run update` : récupère les deals dans `public/data/deals.json`
- `npm start` : ouvre le site sur http://localhost:3000
- `npm test` : lance les tests
- `npm run build` : prépare le site publié dans `dist/`

Mise en ligne : pousser sur GitHub, puis Settings > Pages > Source : **GitHub Actions**.
Le workflow `.github/workflows/update.yml` tourne deux fois par heure, car GitHub retarde ou saute parfois une exécution.

## Mise à jour automatique

Deux mécanismes se complètent :
- l'horaire GitHub (deux fois par heure), que GitHub retarde ou saute parfois ;
- le job `next` : après chaque mise à jour, il attend le délai de l'environnement `hourly`, puis lance la suivante.
  Régler ce délai dans Settings > Environments > hourly > Wait timer : **45** minutes. Une exécution plus récente annule l'attente en cours.

## Le prix de chaque magasin

Chaque jeu montre le prix de tous les magasins comparés, et le premier est toujours celui que le site choisit. Les règles sont dans `public/offers.js`, utilisé par la mise à jour, les pages et la recherche : un jeu a donc les mêmes prix partout.

- `src/compare.mjs` demande à CheapShark tous les magasins de chaque jeu en promo. Si un autre magasin est moins cher, c'est lui qui passe devant ; une promo qui n'en est pas une disparaît.
- Le numéro Steam que donne CheapShark est parfois celui d'un autre produit (« PEAK » mène au petit « Peak »). Quand les autres magasins donnent un autre prix normal, `offersOf` ne lui fait pas confiance.
- Les magasins n'écrivent pas les noms de la même façon. `sameGame` et `merge` réunissent « Dying Light » et « Dying Light: Essentials Edition » quand le prix normal est le même et qu'aucun magasin ne vend les deux. `src/names.mjs` cherche ces autres noms une fois par semaine pour chaque jeu (`data/names.json`).
- CheapShark oublie quelques jeux que Steam vend beaucoup (Battlefield 6, PEAK). `src/bestsellers.mjs` les cherche une fois par semaine chez Steam (`data/best-sellers.json`). La liste des meilleures ventes y reste aussi (`top`) : elle dit quelles pages de Steam valent la peine d'être lues.
- CheapShark oublie aussi presque toutes les éditions (Deluxe, Ultimate...) et tous les DLC que Steam vend sur la page d'un jeu. `src/editions.mjs` lit une fois par semaine les pages des jeux du site et des mille meilleures ventes, et les prix à chaque mise à jour (`data/editions.json`). Une édition ou un DLC n'est retenu que s'il a le même nom et le prix normal que donnent la plupart des magasins. Les « bundles » de Steam, vendus à part, ne sont pas lus.
- Ces prix sont rangés par nom dans 32 petits fichiers (`data/editions/0.json` à `31.json`) : une recherche n'ouvre que ceux dont elle a besoin.
- `data/popular.json` : les numéros Steam de 150 jeux très connus, pour que la recherche connaisse leur prix Steam dans chaque pays.
- Un jeu sans autre prix affiche « Aucun prix trouvé dans les 12 autres magasins » : CheapShark ne connaît pas tous les prix, surtout ceux d'Epic Games Store.

## Genres

`data/genres.json` garde les genres trouvés sur Steam. Un jeu sans genre peut y être complété à la main (`"genres": ["action"]`).

## Langues

Français, arabe, anglais, espagnol, portugais, allemand, turc et indonésien. La langue suit le pays du visiteur, puis son choix dans le menu.
Pour en ajouter une : `NAMES`, `COUNTRY_LANGS` et `TEXT` dans `public/i18n.js`, les adresses dans `public/topics.js`, les phrases dans `WORDS` (`src/pages.mjs`).
Un test signale tout texte oublié.

## Prix par pays

`src/regions.mjs` demande à Steam, à chaque mise à jour, le prix de chaque jeu, et de ses éditions, dans ses 41 zones de prix hors États-Unis (`data/steam-prices.json`).
Pour la recherche, il fait de même avec les autres jeux des mille meilleures ventes et leurs éditions, un tiers des zones à la fois (`data/steam-more.json`).
Le site montre celui du pays du visiteur, trouvé par le fuseau horaire ou choisi dans le menu. Rien n'est envoyé.
Les pays et leurs zones sont dans `public/regions.js`. CheapShark ne donne que le prix américain des autres magasins : le site le convertit au taux du jour et l'indique par « ≈ ».

`src/rates.mjs` récupère une fois par jour la valeur du dollar dans toutes les monnaies (`data/rates.json`, source libre
[exchange-api](https://github.com/fawazahmed0/exchange-api)). Sans taux de moins de 7 jours, le site revient au prix en dollars.
Le prix américain est hors taxes : un prix converti ne passe devant un prix Steam confirmé que s'il est nettement plus bas (`TAX` dans `public/local.js`).

## Pages pour Google

`src/pages.mjs` génère à chaque mise à jour une page HTML par sujet et par langue (`/fr/jeux-gratuits/`, `/en/rpg-games/`...),
ainsi que `sitemap.xml` et `robots.txt`. Les sujets et leurs adresses sont dans `public/topics.js` : ne pas changer une adresse déjà publiée.
Une page de moins de 4 jeux reste en ligne, mais sort du plan du site et demande à Google de ne pas l'indexer.
`404.html` est la page que GitHub affiche pour une adresse qui n'existe pas.

`src/dates.mjs` retient depuis quand chaque page montre les mêmes jeux et les mêmes prix (`data/page-dates.json`). Le plan du site donne cette date, et non celle de la mise à jour : Google et Bing s'en servent pour savoir quelles pages relire. Une page change de date au plus une fois par jour.
À chaque mise à jour, `src/bing.mjs` envoie à Bing les adresses des pages en ligne qui ont changé ([IndexNow](https://www.indexnow.org)), sans compte. `data/bing.json` retient jusqu'à quelle date Bing est au courant : ce qu'il refuse est renvoyé à la mise à jour suivante. Bing transmet ces adresses aux autres moteurs qui participent, comme Yandex ; Google n'en fait pas partie.
La clé n'est pas un secret : c'est le nom et le contenu d'un fichier de `public/`, qui prouve que le message vient du site. Pour en changer, renommer ce fichier, mettre la nouvelle clé dedans et dans `src/bing.mjs`.

`public/google03cc51a739028369.html` prouve à Google Search Console que le site est à nous : ne pas le supprimer.

## Une page par jeu connu

`data/game-list.json` contient les jeux qui ont leur page, en promo ou non : numéro Steam (`id`), numéro CheapShark (`cheapshark`), adresse (`slug`, à ne jamais changer) et nom.
Adresses : `/fr/jeu/elden-ring/`, `/en/game/elden-ring/`, etc. Le code est dans `src/games.mjs` (données) et `src/game-page.mjs` (page), les textes dans `src/game-words.mjs`.

- Chaque page montre le meilleur prix du moment, les autres magasins, le prix le plus bas relevé par CheapShark et le prix Steam dans chaque pays. Dans le navigateur, le pays du visiteur passe en premier et les prix sont convertis dans sa monnaie.
- `data/game-prices.json` est réécrit à chaque mise à jour. Si CheapShark ou Steam ne répond pas, les derniers prix restent 48 heures, puis disparaissent ; une page sans prix n'est plus proposée à Google.
- `history` garde le meilleur prix américain à chaque changement, depuis le 26 décembre 2026. Il n'est pas encore affiché : il servira pour une courbe des prix.
- `since` écarte un prix record plus ancien que le jeu, par exemple pour Resident Evil 4, que CheapShark confond avec l'ancien.

Pour ajouter un jeu : chercher son numéro CheapShark avec `https://www.cheapshark.com/api/1.0/games?steamAppID=NUMÉRO_STEAM`, puis ajouter une ligne à la liste.

## Recherche dans tous les magasins

Le champ en haut du site trouve n'importe quel jeu PC, en promo ou non. Le navigateur du visiteur interroge directement CheapShark (`public/search.js`) : aucun serveur, et GitHub n'a rien à recalculer.
Seule la page principale a le droit de le faire (`connect-src` dans `public/index.html`) ; le champ des autres pages y renvoie avec `/?q=...`.

- Seuls les magasins de la liste `STORES` (`public/offers.js`) sont affichés. Pour en ajouter un, mettre son numéro CheapShark, et corriger le nombre de magasins dans les textes (`tagline`, `notFound`).
- Les résultats sont rangés ainsi : le nom exact, les noms qui ont le plus de mots cherchés, les jeux avant leurs extensions et packs, puis les plus connus. Les éditions d'un jeu restent à côté de lui.
- `SHORT` et `WHOLE` traduisent les abréviations des joueurs (gta, rdr2, re4, bf6, l4d2...). Le site essaie aussi 5 et V, puis moins de mots.
- Le prix Steam du pays du visiteur est connu pour les promos, pour les jeux qui ont leur page, pour ceux de `data/popular.json` et pour les mille meilleures ventes de Steam. Les éditions de tous ces jeux aussi. Pour les autres jeux et pour les DLC, c'est le prix américain converti, et le site le dit.
- Si CheapShark ne répond pas en 15 secondes, les promos déjà connues restent affichées avec un bouton pour réessayer.

## Logo et couleurs

Violet et vert citron ; toutes les couleurs (clair et sombre) sont en haut de `public/style.css`, plus `theme-color` dans `index.html`, `app.js`, `page.js` et `src/pages.mjs`.
`logo.svg` (en-tête), `icon.svg` (onglet), `apple-touch-icon.png` (écran d'accueil d'un téléphone), `shooter.svg` (le joueur et la cible), `preview-2.png` (1200 x 630, image des liens partagés).
Si `preview-2.png` change, lui donner un nouveau nom : Discord et WhatsApp gardent l'ancienne en mémoire.

## Visiteurs

`public/visits.js` compte les visites avec GoatCounter (gratuit, sans cookies). `CODE` est le nom du compte ; vide, rien n'est compté ni envoyé.
Les chiffres sont sur `https://CODE.goatcounter.com`. Un lien `https://mydealshot.net/?ref=discord` range la visite sous « discord ».
Pour ne pas compter ses propres visites, ouvrir une fois `https://mydealshot.net/#moi` sur chaque appareil (une deuxième fois pour annuler).

## Publicités

Trois emplacements carrés au maximum, dans `public/ads.json`. Une liste vide `[]` n'affiche rien.
Image carrée (600 x 600), en `https` ou déposée dans `public/ads/` :

```json
[{ "image": "ads/exemple.webp", "url": "https://exemple.com", "text": "Description de la pub" }]
```

## Ajouter un magasin

Vérifier d'abord que son API, son flux ou son `robots.txt` autorise la collecte automatique. Ajouter un magasin : créer `src/sources/<nom>.mjs` avec `name` et `fetch()`, puis l'ajouter dans `src/update.mjs`.
