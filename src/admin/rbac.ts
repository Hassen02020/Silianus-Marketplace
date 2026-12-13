// Rôles et permissions. Module pur : une seule source de vérité, utilisée par l'API (application) ET l'interface (affichage).
// Modèle de REVENTE : plus de rôle « vendeur », plus de commissions ni de reversements ; ajout de l'acheteur (achats, réceptions, lots).
import type { AdminUser, Perm, Role } from './types.ts'

export const ROLES: Role[] = ['super_admin', 'admin', 'catalog_manager', 'order_manager', 'commercial_manager', 'purchasing_manager']
export const ALL_PERMS: Perm[] = [
  'dashboard.view', 'orders.view', 'orders.update', 'orders.cancel', 'orders.refund', 'orders.export', 'customers.view',
  'products.view', 'products.edit', 'products.publish', 'products.origin', 'categories.edit', 'stock.view', 'stock.adjust',
  'suppliers.view', 'suppliers.review', 'purchases.view', 'purchases.edit', 'purchases.receive', 'margins.view',
  'shipping.view', 'shipping.edit', 'promotions.view', 'promotions.edit', 'reviews.moderate', 'claims.handle',
  'content.edit', 'translations.edit', 'settings.view', 'settings.edit', 'audit.view', 'users.manage', 'system.reset',
  'stock.writeoff', 'formats.verify', 'bundles.edit',   // R3 : alignées sur le backend (pertes/dommages ; vérification des formats ; coffrets)
]
const not = (...p: Perm[]) => ALL_PERMS.filter((x) => !p.includes(x))
export const MATRIX: Record<Role, Perm[]> = {
  super_admin: [...ALL_PERMS],
  admin: not('users.manage', 'system.reset'),
  catalog_manager: ['dashboard.view', 'products.view', 'products.edit', 'products.publish', 'products.origin', 'categories.edit', 'stock.view', 'stock.adjust', 'reviews.moderate', 'translations.edit', 'content.edit', 'formats.verify', 'bundles.edit'],
  order_manager: ['dashboard.view', 'orders.view', 'orders.update', 'orders.cancel', 'orders.export', 'customers.view', 'shipping.view', 'shipping.edit', 'claims.handle', 'stock.view'],
  commercial_manager: ['dashboard.view', 'orders.view', 'customers.view', 'products.view', 'suppliers.view', 'margins.view', 'promotions.view', 'promotions.edit'],
  purchasing_manager: ['dashboard.view', 'products.view', 'stock.view', 'stock.adjust', 'suppliers.view', 'suppliers.review', 'purchases.view', 'purchases.edit', 'purchases.receive', 'margins.view', 'stock.writeoff'],
}

export const can = (u: AdminUser | null | undefined, p: Perm): boolean => !!u && u.active && MATRIX[u.role].includes(p)

/** Sections de navigation : identifiant d'URL → permission requise pour la voir. */
export const SECTIONS: { id: string; perm: Perm }[] = [
  { id: 'tableau-de-bord', perm: 'dashboard.view' }, { id: 'commandes', perm: 'orders.view' }, { id: 'clients', perm: 'customers.view' },
  { id: 'produits', perm: 'products.view' }, { id: 'categories', perm: 'products.view' }, { id: 'stocks', perm: 'stock.view' },
  { id: 'fournisseurs', perm: 'suppliers.view' }, { id: 'achats', perm: 'purchases.view' }, { id: 'marges', perm: 'margins.view' }, { id: 'livraisons', perm: 'shipping.view' },
  { id: 'promotions', perm: 'promotions.view' }, { id: 'avis', perm: 'reviews.moderate' }, { id: 'reclamations', perm: 'claims.handle' },
  { id: 'contenus', perm: 'content.edit' }, { id: 'traductions', perm: 'translations.edit' }, { id: 'parametres', perm: 'settings.view' },
  { id: 'audit', perm: 'audit.view' }, { id: 'utilisateurs', perm: 'users.manage' },
]
export const sectionAllowed = (u: AdminUser | null, id: string): boolean => { const s = SECTIONS.find((x) => x.id === id); return !!s && can(u, s.perm) }
