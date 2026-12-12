# SILIANUS — prototype (données fictives)

Prototype front-end : accueil, catalogue, fiche produit, panier, règles de vérification de l'origine. Français (LTR) et arabe (RTL).
**Toutes les données (produits, prix, producteurs, justificatifs d'origine, avis) sont fictives.** Aucun paiement, aucune commande réelle, aucun appel réseau.

## Commandes
```bash
pnpm install
pnpm dev            # développement : http://localhost:5173 (Vite gère déjà le repli vers index.html)
pnpm build          # production : tsc + build client + build serveur + pré-rendu → dossier dist/
pnpm build:spa      # build client seul (sans pré-rendu)
pnpm exec vite preview   # ATTENTION : ne gère pas les URL pré-rendues ni la 404 ; voir « Hébergement »
```

## URL
| Français | Arabe | Page |
|---|---|---|
| `/` | `/ar` | Accueil |
| `/catalogue?cat=…&place=…&q=…` | `/ar/catalogue?…` | Catalogue et filtres |
| `/produit/<slug>` | `/ar/produit/<slug>` | Fiche produit |
| `/panier` | `/ar/panier` | Panier (jamais indexé) |
| `/origine` | `/ar/origine` | Règles de vérification de l'origine |

La langue fait partie de l'URL. Les anciennes URL `#/catalogue` sont redirigées vers l'URL propre ; une préférence « arabe » mémorisée dans le navigateur redirige `/…` vers `/ar/…` (côté client uniquement : les robots ne sont jamais redirigés).

## Pré-rendu et SEO
`pnpm build` écrit un `index.html` complet par page (32 pages : 16 en français, 16 en arabe) plus `404.html`. Sans JavaScript, la page est déjà lisible (contenu, titre, description, canonique, `hreflang`, Open Graph, JSON-LD produit). Avec JavaScript, React reprend la main (hydratation) ; si l'URL ne correspond pas exactement au HTML pré-rendu (filtre dans l'URL, redirection de langue, 404), la page est rendue côté client, jamais d'écart d'hydratation.

- **`INDEXABLE`** (`src/seo.ts`) vaut `false` : toutes les pages portent `noindex,nofollow`, `public/robots.txt` interdit l'exploration, aucun sitemap n'est produit. **Ne passer à `true` qu'avec des données réelles validées.**
- **`VITE_SITE_URL`** (variable de build, ex. `https://exemple.tn`) : domaine absolu des URL canoniques, `hreflang`, Open Graph et du sitemap (généré seulement si `INDEXABLE` et domaine connus). Vide : URL relatives, aucun domaine inventé.
- Le JSON-LD `Product` ne contient volontairement ni note ni avis.

## Hébergement (obligatoire)
Le site est statique mais exige un hébergeur qui :
1. sert `/chemin` → `/chemin/index.html` ;
2. répond aux chemins inconnus avec **`404.html` et le statut HTTP 404** (et non un repli 200 vers l'accueil, sans quoi les erreurs seraient indexables) ;
3. est servi à la racine du domaine (`base: '/'`).
Activer la compression gzip ou brotli (le JavaScript passe de ≈ 303 ko à ≈ 93 ko).

## Origine des produits (`src/origin.ts`)
Le statut « origine vérifiée » n'est **jamais saisi : il est calculé** à partir des justificatifs enregistrés. Règles proposées (à valider par un juriste et les autorités compétentes) : carte de producteur ou registre **et** (origine de la matière première **ou** attestation locale CRDA/GDA/SMSA) **et** autorisation sanitaire, avec un lieu de production déclaré. Le lieu n'est affiché que si l'origine est vérifiée ; aucune mention AOC/IGP/bio/label sans certificat complet et en cours de validité. Tests : `node --test` (voir ci-dessous).

## Tests
Les tests unitaires du modèle d'origine s'exécutent sans dépendance (Node ≥ 22) :
```bash
node --test ../lot3/origin.test.mjs
```
Les tests navigateur (Playwright, installé globalement, non déclaré dans `package.json`) sont dans les dossiers `lot1/`, `lot2/`, `lot3/` à côté du projet.

## Dépendances
Exécution : `react`, `react-dom` et 4 paquets de polices auto-hébergées. Aucune autre bibliothèque (UI, formulaires, icônes, dates) : les icônes sont des SVG internes, le routeur et la recherche sont internes.
