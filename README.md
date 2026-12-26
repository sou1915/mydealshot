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

## Genres

`data/genres.json` garde les genres trouvés sur Steam. Un jeu sans genre peut y être complété à la main (`"genres": ["action"]`).

## Langues

Français, arabe, anglais, espagnol, portugais, allemand, turc et indonésien. La langue suit le pays du visiteur, puis son choix dans le menu.
Pour en ajouter une : `NAMES`, `COUNTRY_LANGS` et `TEXT` dans `public/i18n.js`, les adresses dans `public/topics.js`, les phrases dans `WORDS` (`src/pages.mjs`).
Un test signale tout texte oublié.

## Prix par pays

`src/regions.mjs` demande à Steam, à chaque mise à jour, le prix de chaque jeu dans ses 41 zones de prix hors États-Unis (`data/steam-prices.json`).
Le site montre celui du pays du visiteur, trouvé par le fuseau horaire ou choisi dans le menu. Rien n'est envoyé.
Les pays et leurs zones sont dans `public/regions.js`. CheapShark ne donne que le prix américain des autres magasins : le site le convertit au taux du jour et l'indique par « ≈ ».

`src/rates.mjs` récupère une fois par jour la valeur du dollar dans toutes les monnaies (`data/rates.json`, source libre
[exchange-api](https://github.com/fawazahmed0/exchange-api)). Sans taux de moins de 7 jours, le site revient au prix en dollars.
Le prix américain est hors taxes : un prix converti ne passe devant un prix Steam confirmé que s'il est nettement plus bas (`TAX` dans `public/local.js`).

## Pages pour Google

`src/pages.mjs` génère à chaque mise à jour une page HTML par sujet et par langue (`/fr/jeux-gratuits/`, `/en/rpg-games/`...),
ainsi que `sitemap.xml` et `robots.txt`. Les sujets et leurs adresses sont dans `public/topics.js` : ne pas changer une adresse déjà publiée.
Une page de moins de 4 jeux reste en ligne, mais sort du plan du site et demande à Google de ne pas l'indexer.

`public/google03cc51a739028369.html` prouve à Google Search Console que le site est à nous : ne pas le supprimer.

## Une page par jeu connu

`data/game-list.json` contient les jeux qui ont leur page, en promo ou non : numéro Steam (`id`), numéro CheapShark (`cheapshark`), adresse (`slug`, à ne jamais changer) et nom.
Adresses : `/fr/jeu/elden-ring/`, `/en/game/elden-ring/`, etc. Le code est dans `src/games.mjs` (données) et `src/game-page.mjs` (page), les textes dans `src/game-words.mjs`.

- Chaque page montre le meilleur prix du moment, les autres magasins, le prix le plus bas relevé par CheapShark et le prix Steam dans chaque pays. Dans le navigateur, le pays du visiteur passe en premier et les prix sont convertis dans sa monnaie.
- `data/game-prices.json` est réécrit à chaque mise à jour. Si CheapShark ou Steam ne répond pas, les derniers prix restent 48 heures, puis disparaissent ; une page sans prix n'est plus proposée à Google.
- `history` garde le meilleur prix américain à chaque changement, depuis le 26 décembre 2026. Il n'est pas encore affiché : il servira pour une courbe des prix.
- Une offre dont le prix normal n'est pas celui de Steam est écartée (autre édition). `since` écarte un prix record plus ancien que le jeu, par exemple pour Resident Evil 4, que CheapShark confond avec l'ancien.

Pour ajouter un jeu : chercher son numéro CheapShark avec `https://www.cheapshark.com/api/1.0/games?steamAppID=NUMÉRO_STEAM`, puis ajouter une ligne à la liste.

## Recherche dans tous les magasins

Le champ en haut du site trouve n'importe quel jeu PC, en promo ou non. Le navigateur du visiteur interroge directement CheapShark (`public/search.js`) : aucun serveur, et GitHub n'a rien à recalculer.
Seule la page principale a le droit de le faire (`connect-src` dans `public/index.html`) ; le champ des autres pages y renvoie avec `/?q=...`.

- Seuls les magasins de la liste `STORES` sont affichés. Pour en ajouter un, mettre son numéro CheapShark, et corriger le nombre de magasins dans les textes (`tagline`, `notFound`).
- `SHORT` traduit les abréviations des joueurs (gta, rdr2, re4...). Le site essaie aussi 5 et V, puis moins de mots.
- Le prix Steam du pays du visiteur est connu pour les promos et pour les jeux qui ont leur page. Pour les autres, c'est le prix américain converti, et le site le dit.
- Si CheapShark ne répond pas en 15 secondes, les promos déjà connues restent affichées avec un bouton pour réessayer.

## Logo et couleurs

Violet et vert citron ; toutes les couleurs (clair et sombre) sont en haut de `public/style.css`, plus `theme-color` dans `index.html`, `app.js` et `src/pages.mjs`.
`logo.svg` (en-tête), `icon.svg` (onglet), `shooter.svg` (le joueur et la cible), `preview-2.png` (1200 x 630, image des liens partagés).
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
