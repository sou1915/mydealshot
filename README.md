# MyDealShot (mydealshot.net)

Collecte les promotions de jeux vidéo de 50% et plus, et les affiche sur un site statique mis à jour toutes les heures.

- `npm run update` : récupère les deals dans `public/data/deals.json`
- `npm start` : ouvre le site sur http://localhost:3000
- `npm test` : lance les tests

Mise en ligne : pousser sur GitHub, puis Settings > Pages > Source : **GitHub Actions**.
Le workflow `.github/workflows/update.yml` tourne deux fois par heure, car GitHub retarde ou saute parfois une exécution.

## Ajouter un magasin

Vérifier d'abord que son API, son flux ou son `robots.txt` autorise la collecte automatique. Ajouter un magasin : créer `src/sources/<nom>.mjs` avec `name` et `fetch()`, puis l'ajouter dans `src/update.mjs`.
