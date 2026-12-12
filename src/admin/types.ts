// Back-office SILIANUS — types du modèle de données (prototype, données fictives). Module pur.
import type { ProductOrigin } from '../origin.ts'
import type { EvidenceKind } from '../origin.ts'

export type Lang = 'fr' | 'ar'
export type Role = 'super_admin' | 'admin' | 'catalog_manager' | 'order_manager' | 'commercial_manager' | 'vendor'
export type Perm =
  | 'dashboard.view' | 'orders.view' | 'orders.update' | 'orders.cancel' | 'orders.refund' | 'orders.export' | 'customers.view'
  | 'products.view' | 'products.edit' | 'products.publish' | 'products.origin' | 'categories.edit' | 'stock.view' | 'stock.adjust'
  | 'sellers.view' | 'sellers.review' | 'sellers.commission' | 'commissions.view' | 'payouts.manage'
  | 'shipping.view' | 'shipping.edit' | 'promotions.view' | 'promotions.edit' | 'reviews.moderate' | 'claims.handle'
  | 'content.edit' | 'translations.edit' | 'settings.view' | 'settings.edit' | 'audit.view' | 'users.manage' | 'system.reset'

export interface AdminUser { id: string; name: string; email: string; role: Role; sellerId?: string; active: boolean }
export type SellerStatus = 'pending' | 'approved' | 'rejected' | 'suspended'
export interface Seller {
  id: string; name: string; area: string; status: SellerStatus; commissionRate: number; appliedOn: string
  docs: { kind: EvidenceKind; provided: boolean }[]; reviewNote?: string; reviewedBy?: string; reviewedOn?: string
}
export type ProductStatus = 'draft' | 'pending_review' | 'published' | 'archived'
export interface AFormat { id: string; labelFr: string; labelAr: string; price: number }   // price en millimes (entier)
export interface AProduct {
  slug: string; sellerId: string; category: string; nameFr: string; nameAr: string; status: ProductStatus
  stock: number; formats: AFormat[]; origin: ProductOrigin; updatedAt: string
}
export interface ACategory { id: string; nameFr: string; nameAr: string; active: boolean; order: number }
export type OrderStatus = 'new' | 'confirmed' | 'preparing' | 'shipped' | 'delivered' | 'cancelled' | 'returned'
export type PaymentStatus = 'pending' | 'collected' | 'refunded'
export interface OrderLine { slug: string; fmtId: string; qty: number; unit: number; sellerId: string; rate: number }   // unit en millimes ; rate = commission % figée à la vente
export interface Order {
  id: string; createdAt: string; customerId: string; governorate: string; lines: OrderLine[]; discount: number; shipping: number
  status: OrderStatus; payment: { method: 'cod'; status: PaymentStatus }; history: { at: string; by: string; from: OrderStatus | null; to: OrderStatus }[]; note?: string
}
export interface Customer { id: string; name: string; phone: string; governorate: string; createdAt: string }
export type MovementReason = 'initial' | 'order' | 'cancel' | 'return' | 'adjust'
export interface StockMovement { id: string; slug: string; delta: number; reason: MovementReason; orderId?: string; by: string; at: string; note?: string }
export interface Coupon { code: string; type: 'percent' | 'fixed'; value: number; minSubtotal: number; validFrom: string; validTo: string; usageLimit: number; used: number; active: boolean }
export interface Campaign { id: string; name: string; percent: number; categories: string[]; from: string; to: string; active: boolean }
export type ReviewStatus = 'pending' | 'approved' | 'rejected'
export interface Review { id: string; slug: string; author: string; text: string; status: ReviewStatus; reply?: string; at: string }   // avis de DÉMONSTRATION
export type ClaimStatus = 'open' | 'in_progress' | 'resolved' | 'rejected'
export interface Claim { id: string; orderId: string; customerId: string; subject: string; status: ClaimStatus; reply?: string; at: string }
export interface ContentBlock { key: string; fr: string; ar: string; status: 'draft' | 'published'; updatedAt: string }
export interface Settings { storeName: string; currency: 'TND'; freeShippingFrom: number; defaultCommission: number; codEnabled: boolean; onlinePaymentsEnabled: false; fees: Record<string, number> }
export interface AuditEntry {
  id: string; at: string; actorId: string; actorName: string; role: Role; action: string; entity: string; entityId: string
  outcome: 'ok' | 'denied'; summary: string; before?: string; after?: string
}
export interface DB {
  version: 1; users: AdminUser[]; sellers: Seller[]; products: AProduct[]; categories: ACategory[]; customers: Customer[]; orders: Order[]
  stockMovements: StockMovement[]; coupons: Coupon[]; campaigns: Campaign[]; reviews: Review[]; claims: Claim[]; content: ContentBlock[]
  translations: Record<Lang, Record<string, string>>; settings: Settings; payouts: Record<string, { paidAt: string; by: string }>; audit: AuditEntry[]; seq: number
}
export interface Ctx { user: AdminUser; now: string }
export type Fail = { ok: false; code: 'forbidden' | 'invalid' | 'not_found' | 'conflict'; message: string; fields?: Record<string, string>; db: DB }
export type Ok<T = unknown> = { ok: true; data?: T; db: DB }
export type Result<T = unknown> = Ok<T> | Fail
