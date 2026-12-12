// Rôles et permissions. Module pur : une seule source de vérité, utilisée par l'API (application) ET l'interface (affichage).
import type { AdminUser, Perm, Role } from './types.ts'

export const ROLES: Role[] = ['super_admin', 'admin', 'catalog_manager', 'order_manager', 'commercial_manager', 'vendor']
export const ALL_PERMS: Perm[] = [
  'dashboard.view', 'orders.view', 'orders.update', 'orders.cancel', 'orders.refund', 'orders.export', 'customers.view',
  'products.view', 'products.edit', 'products.publish', 'products.origin', 'categories.edit', 'stock.view', 'stock.adjust',
  'sellers.view', 'sellers.review', 'sellers.commission', 'commissions.view', 'payouts.manage',
  'shipping.view', 'shipping.edit', 'promotions.view', 'promotions.edit', 'reviews.moderate', 'claims.handle',
  'content.edit', 'translations.edit', 'settings.view', 'settings.edit', 'audit.view', 'users.manage', 'system.reset',
]
const not = (...p: Perm[]) => ALL_PERMS.filter((x) => !p.includes(x))
export const MATRIX: Record<Role, Perm[]> = {
  super_admin: [...ALL_PERMS],
  admin: not('users.manage', 'system.reset'),
  catalog_manager: ['dashboard.view', 'products.view', 'products.edit', 'products.publish', 'products.origin', 'categories.edit', 'stock.view', 'stock.adjust', 'reviews.moderate', 'translations.edit', 'content.edit'],
  order_manager: ['dashboard.view', 'orders.view', 'orders.update', 'orders.cancel', 'orders.export', 'customers.view', 'shipping.view', 'shipping.edit', 'claims.handle', 'stock.view'],
  commercial_manager: ['dashboard.view', 'orders.view', 'customers.view', 'sellers.view', 'sellers.review', 'sellers.commission', 'commissions.view', 'payouts.manage', 'promotions.view', 'promotions.edit'],
  vendor: ['dashboard.view', 'orders.view', 'products.view', 'products.edit', 'stock.view', 'stock.adjust', 'commissions.view'],
}
/** Permissions dont l'effet est limité aux données du vendeur (isolation par ligne). */
export const OWN_SCOPE: Perm[] = ['dashboard.view', 'orders.view', 'products.view', 'products.edit', 'stock.view', 'stock.adjust', 'commissions.view']

export const can = (u: AdminUser | null | undefined, p: Perm): boolean => !!u && u.active && MATRIX[u.role].includes(p)
export const isScoped = (u: AdminUser): boolean => u.role === 'vendor'
/** Un vendeur n'accède qu'aux ressources de son propre producteur. */
export const ownsSeller = (u: AdminUser, sellerId: string): boolean => !isScoped(u) || (!!u.sellerId && u.sellerId === sellerId)

/** Sections de navigation : identifiant d'URL → permission requise pour la voir. */
export const SECTIONS: { id: string; perm: Perm }[] = [
  { id: 'tableau-de-bord', perm: 'dashboard.view' }, { id: 'commandes', perm: 'orders.view' }, { id: 'clients', perm: 'customers.view' },
  { id: 'produits', perm: 'products.view' }, { id: 'categories', perm: 'products.view' }, { id: 'stocks', perm: 'stock.view' },
  { id: 'producteurs', perm: 'sellers.view' }, { id: 'commissions', perm: 'commissions.view' }, { id: 'livraisons', perm: 'shipping.view' },
  { id: 'promotions', perm: 'promotions.view' }, { id: 'avis', perm: 'reviews.moderate' }, { id: 'reclamations', perm: 'claims.handle' },
  { id: 'contenus', perm: 'content.edit' }, { id: 'traductions', perm: 'translations.edit' }, { id: 'parametres', perm: 'settings.view' },
  { id: 'audit', perm: 'audit.view' }, { id: 'utilisateurs', perm: 'users.manage' },
]
export const sectionAllowed = (u: AdminUser | null, id: string): boolean => { const s = SECTIONS.find((x) => x.id === id); return !!s && can(u, s.perm) }
