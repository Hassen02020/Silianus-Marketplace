# SILIANUS — Base de données (lot R2 « fondations »)
**État : préparé, NON APPLIQUÉ.** Aucune base n'est créée ni connectée. Cette migration ne doit être appliquée qu'après la création d'une organisation et d'un projet Supabase **indépendants d'Easy2Book** (décision du propriétaire).

## Contenu
- `migrations/20261213000001_r2_fondations.sql` : 11 tables (référentiels, droits, fournisseurs, catalogue, journal d'audit, réglages), RLS avec refus par défaut, **13 fonctions d'écriture** (droit → validation → écriture → audit), droits par rôle (copie de `src/admin/rbac.ts`, sans `system.reset`).
- `seed.sql` : **données fictives de staging uniquement** (généré par `tools/gen_seed.mjs` depuis le prototype). Ne jamais appliquer en production.
- `tests/` : banc d'essai sur un PostgreSQL **jetable en mémoire** (PGlite) : 12 groupes de tests (parité des droits avec le front, lecture par rôle, écriture directe interdite, refus journalisés, règles métier des catégories/fournisseurs/produits/origine/paramètres/utilisateurs, journal en ajout seul).

## Règles
1. **Aucun secret** (mot de passe, clé, URL de connexion) dans ce dépôt, les migrations, les journaux ou le front. Clé `service_role` : jamais côté navigateur.
2. Écritures **uniquement par fonctions** ; aucune politique d'écriture ; refus de droit journalisé puis renvoyé comme résultat `{ok:false, code:'forbidden'}`.
3. Toute évolution des droits = nouvelle migration + mise à jour de `src/admin/rbac.ts` (le test de parité échoue sinon).
4. Montants en **millimes**. Dates : horloge du serveur.
5. Hors périmètre R2 (lots suivants) : achats, réceptions, lots, stock (R3), clients et commandes (R4), livraison/paiement/SAV (R5), B2B et factures (R6).

## Lancer les tests
```bash
cd supabase/tests && pnpm install --frozen-lockfile && pnpm test
node ../tools/gen_seed.mjs | diff - ../seed.sql    # le seed doit être à jour
```
## Avant toute application (liste de contrôle)
Organisation Supabase **neuve** et indépendante (e-mail SILIANUS, deux propriétaires) · région UE précise pour le staging, choix de production après avis juridique · authentification du personnel avec **MFA obligatoire** · plan et sauvegardes · dépôt privé pour le code backend si décidé · revue de chaque migration en PR.
