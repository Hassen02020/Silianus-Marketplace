// Back-office SILIANUS — types du modèle de données (prototype, données fictives). Module pur.
import type { ProductOrigin } from '../origin.ts'
import type { EvidenceKind } from '../origin.ts'

export type Lang = 'fr' | 'ar'
export type Role = 'super_admin' | 'admin' | 'catalog_manager' | 'order_manager' | 'commercial_manager' | 'purchasing_manager'
export type Perm =
  | 'dashboard.view' | 'orders.view' | 'orders.update' | 'orders.cancel' | 'orders.refund' | 'orders.export' | 'customers.view'
  | 'products.view' | 'products.edit' | 'products.publish' | 'products.origin' | 'categories.edit' | 'stock.view' | 'stock.adjust'
  | 'suppliers.view' | 'suppliers.review' | 'purchases.view' | 'purchases.edit' | 'purchases.receive' | 'margins.view'
  | 'shipping.view' | 'shipping.edit' | 'promotions.view' | 'promotions.edit' | 'reviews.moderate' | 'claims.handle'
  | 'content.edit' | 'translations.edit' | 'settings.view' | 'settings.edit' | 'audit.view' | 'users.manage' | 'system.reset'
  | 'stock.writeoff' | 'formats.verify' | 'bundles.edit'   // R3 : alignées sur le backend privé (matrice validée) ; pas encore utilisées par une action du prototype

export interface AdminUser { id: string; name: string; email: string; role: Role; active: boolean }
// Modèle de REVENTE : SILIANUS achète à des fournisseurs qualifiés, stocke par lot, vend et expédie. Aucun vendeur tiers, aucune commission.
export type SupplierStatus = 'pending' | 'approved' | 'rejected' | 'suspended'
export interface Supplier {
  id: string; name: string; area: string; status: SupplierStatus; appliedOn: string
  docs: { kind: EvidenceKind; provided: boolean }[]; reviewNote?: string; reviewedBy?: string; reviewedOn?: string
}
export type ProductStatus = 'draft' | 'pending_review' | 'published' | 'archived'
export interface AFormat { id: string; labelFr: string; labelAr: string; price: number }   // price en millimes (entier)
export interface AProduct {
  slug: string; supplierId: string; category: string   // supplierId = fournisseur habituel (qualifié)
  nameFr: string; nameAr: string; status: ProductStatus
  stock: number; formats: AFormat[]; origin: ProductOrigin; updatedAt: string
}
export interface ACategory { id: string; nameFr: string; nameAr: string; active: boolean; order: number }
export type OrderStatus = 'new' | 'confirmed' | 'preparing' | 'shipped' | 'delivered' | 'cancelled' | 'returned'
export type PaymentStatus = 'pending' | 'collected' | 'refunded'
export interface OrderLine { slug: string; fmtId: string; qty: number; unit: number; cost: number }   // millimes ; cost = coût d'achat unitaire figé à la vente (valeur de DÉMONSTRATION)
export interface Order {
  id: string; createdAt: string; customerId: string; governorate: string; lines: OrderLine[]; discount: number; shipping: number
  status: OrderStatus; payment: { method: 'cod'; status: PaymentStatus }; history: { at: string; by: string; from: OrderStatus | null; to: OrderStatus }[]; note?: string
}
export interface Customer { id: string; name: string; phone: string; governorate: string; createdAt: string }
export type MovementReason = 'initial' | 'receipt' | 'order' | 'cancel' | 'return' | 'adjust'
export interface StockMovement { id: string; slug: string; delta: number; reason: MovementReason; orderId?: string; lotId?: string; by: string; at: string; note?: string }
/** Lot reçu d'un fournisseur : traçabilité (n° de lot, DLC), quantité restante, coût d'achat unitaire (millimes). Le stock d'un produit = somme des quantités restantes de ses lots. */
export interface Lot { id: string; lotNo: string; slug: string; supplierId: string; poId?: string; receivedOn: string; expiry: string; qtyReceived: number; qtyRemaining: number; unitCost: number }
export type PurchaseStatus = 'draft' | 'ordered' | 'partial' | 'received' | 'cancelled'
export interface PurchaseLine { slug: string; qty: number; unitCost: number; received: number }
export interface PurchaseOrder { id: string; supplierId: string; status: PurchaseStatus; createdAt: string; createdBy: string; orderedOn?: string; lines: PurchaseLine[]; note?: string }
export interface Coupon { code: string; type: 'percent' | 'fixed'; value: number; minSubtotal: number; validFrom: string; validTo: string; usageLimit: number; used: number; active: boolean }
export interface Campaign { id: string; name: string; percent: number; categories: string[]; from: string; to: string; active: boolean }
export type ReviewStatus = 'pending' | 'approved' | 'rejected'
export interface Review { id: string; slug: string; author: string; text: string; status: ReviewStatus; reply?: string; at: string }   // avis de DÉMONSTRATION
export type ClaimStatus = 'open' | 'in_progress' | 'resolved' | 'rejected'
export interface Claim { id: string; orderId: string; customerId: string; subject: string; status: ClaimStatus; reply?: string; at: string }
export interface ContentBlock { key: string; fr: string; ar: string; status: 'draft' | 'published'; updatedAt: string }
export interface Settings { storeName: string; currency: 'TND'; freeShippingFrom: number; codEnabled: boolean; onlinePaymentsEnabled: false; fees: Record<string, number> }
export interface AuditEntry {
  id: string; at: string; actorId: string; actorName: string; role: Role; action: string; entity: string; entityId: string
  outcome: 'ok' | 'denied'; summary: string; before?: string; after?: string
}
export interface DB {
  version: 2; users: AdminUser[]; suppliers: Supplier[]; purchaseOrders: PurchaseOrder[]; lots: Lot[]; products: AProduct[]; categories: ACategory[]; customers: Customer[]; orders: Order[]
  stockMovements: StockMovement[]; coupons: Coupon[]; campaigns: Campaign[]; reviews: Review[]; claims: Claim[]; content: ContentBlock[]
  translations: Record<Lang, Record<string, string>>; settings: Settings; audit: AuditEntry[]; seq: number
}
export interface Ctx { user: AdminUser; now: string }
export type Fail = { ok: false; code: 'forbidden' | 'invalid' | 'not_found' | 'conflict'; message: string; fields?: Record<string, string>; db: DB }
export type Ok<T = unknown> = { ok: true; data?: T; db: DB }
export type Result<T = unknown> = Ok<T> | Fail
