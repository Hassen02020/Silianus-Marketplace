# SILIANUS — prototype interactif (données fictives)

Prototype front-end : Accueil, Catalogue, Fiche produit, Panier. FR (LTR) / AR (RTL).
**Toutes les données (produits, prix, producteurs, avis) sont fictives. Aucun paiement, aucune commande réelle, aucun appel réseau.**

## Lancer
```bash
cd /tmp/claude-0/s/278614493252/scratchpad/siliana-proto
pnpm install          # déjà fait dans cette session
pnpm dev              # http://localhost:5173
# ou version de production :
pnpm build && pnpm exec vite preview --port 4173   # http://localhost:4173
```
Pages (routage par hash) : `#/` · `#/catalogue` · `#/produit/huile-exemple-1l` · `#/panier`
Bouton de langue dans l'en-tête (FR ⇄ العربية). Code promo de démo : `DEMO10`.

## Tests (Playwright)
```bash
node ../proof/test.cjs     # nécessite le serveur preview sur :4173
```
