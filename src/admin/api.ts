// Couche « API » SIMULÉE du back-office : chaque lecture/écriture passe ici. Elle applique les permissions, l'isolation des vendeurs,
// les règles métier et la validation, puis journalise. Module PUR (aucun accès au navigateur) : testé sous Node.
// ATTENTION : exécutée côté client, elle démontre le modèle de règles ; elle ne constitue PAS une sécurité. En production, ces mêmes
// règles doivent être appliquées par le serveur et par la base de données.
import { can, isScoped, ownsSeller } from './rbac.ts'
import { toCsv } from './csv.ts'
import { seedDB } from './seed.ts'
import { dict } from '../i18n.ts'
import { governorates } from '../data.ts'
import { EVIDENCE_KINDS, originStatus } from '../origin.ts'
import type { Evidence } from '../origin.ts'
import type { AProduct, AuditEntry, Coupon, Ctx, DB, Order, OrderStatus, Perm, ProductStatus, Result, Role } from './types.ts'

type Rec = Record<string, unknown>
type Fail = { __fail: true; code: 'forbidden' | 'invalid' | 'not_found' | 'conflict'; message: string; fields?: Record<string, string> }
const fail = (code: Fail['code'], message: string, fields?: Record<string, string>): never => { throw { __fail: true, code, message, fields } satisfies Fail }
const isFail = (e: unknown): e is Fail => typeof e === 'object' && e !== null && (e as Fail).__fail === true

/* ---------- Validation ---------- */
const str = (v: unknown, f: string, min: number, max: number): string => {
  if (typeof v !== 'string') return fail('invalid', `${f} : texte attendu`, { [f]: 'texte attendu' })
  const t = v.trim(); if (t.length < min || t.length > max) return fail('invalid', `${f} : entre ${min} et ${max} caractères`, { [f]: `entre ${min} et ${max} caractères` })
  if (/[<>]/.test(t)) return fail('invalid', `${f} : les caractères < et > sont interdits`, { [f]: 'caractères < > interdits' })
  return t
}
const int = (v: unknown, f: string, min: number, max: number): number => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) return fail('invalid', `${f} : entier entre ${min} et ${max}`, { [f]: `entier entre ${min} et ${max}` })
  return v
}
const num = (v: unknown, f: string, min: number, max: number): number => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) return fail('invalid', `${f} : nombre entre ${min} et ${max}`, { [f]: `nombre entre ${min} et ${max}` })
  return v
}
const isoDay = (v: unknown, f: string): string => { const t = str(v, f, 10, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || Number.isNaN(Date.parse(t))) fail('invalid', `${f} : date AAAA-MM-JJ`, { [f]: 'date AAAA-MM-JJ' }); return t }
const oneOf = <T extends string>(v: unknown, f: string, list: readonly T[]): T => { if (typeof v !== 'string' || !list.includes(v as T)) fail('invalid', `${f} : valeur non autorisée`, { [f]: 'valeur non autorisée' }); return v as T }
const rec = (v: unknown): Rec => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Rec) : fail('invalid', 'Données invalides'))
const slugify = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'produit'

/* ---------- Règles métier : transitions ---------- */
export const ORDER_FLOW: Record<OrderStatus, OrderStatus[]> = { new: ['confirmed', 'cancelled'], confirmed: ['preparing', 'cancelled'], preparing: ['shipped', 'cancelled'], shipped: ['delivered'], delivered: ['returned'], cancelled: [], returned: [] }
export const orderSubtotal = (o: Order) => o.lines.reduce((a, l) => a + l.unit * l.qty, 0)
export const orderTotal = (o: Order) => orderSubtotal(o) - o.discount + o.shipping

/* ---------- Actions : permission requise ---------- */
export const ACTION_PERM: Record<string, Perm> = {
  'orders.setStatus': 'orders.update', 'orders.cancel': 'orders.cancel', 'orders.export': 'orders.export',
  'products.save': 'products.edit', 'products.setStatus': 'products.edit', 'products.setOrigin': 'products.origin', 'stock.adjust': 'stock.adjust', 'categories.save': 'categories.edit',
  'sellers.review': 'sellers.review', 'sellers.suspend': 'sellers.review', 'sellers.reinstate': 'sellers.review', 'sellers.setCommission': 'sellers.commission', 'payouts.markPaid': 'payouts.manage',
  'shipping.setFee': 'shipping.edit', 'settings.save': 'settings.edit', 'coupons.save': 'promotions.edit', 'coupons.toggle': 'promotions.edit', 'coupons.delete': 'promotions.edit',
  'campaigns.save': 'promotions.edit', 'campaigns.toggle': 'promotions.edit', 'reviews.moderate': 'reviews.moderate', 'claims.update': 'claims.handle',
  'content.save': 'content.edit', 'translations.save': 'translations.edit', 'users.setRole': 'users.manage', 'users.setActive': 'users.manage', 'audit.export': 'audit.view', 'system.reset': 'system.reset',
}
interface Out { data?: unknown; entity: string; entityId: string; summary: string; before?: unknown; after?: unknown }
const snap = (v: unknown) => JSON.stringify(v)
const nextId = (db: DB, p: string) => `${p}${++db.seq}`
const must = <T,>(v: T | undefined, what: string): T => v ?? fail('not_found', `${what} introuvable`)
const product = (db: DB, slug: unknown) => must(db.products.find((p) => p.slug === slug), 'Produit')
const ownProduct = (db: DB, ctx: Ctx, slug: unknown): AProduct => { const p = product(db, slug); if (!ownsSeller(ctx.user, p.sellerId)) fail('forbidden', 'Ce produit appartient à un autre producteur'); return p }
const movement = (db: DB, ctx: Ctx, slug: string, delta: number, reason: DB['stockMovements'][number]['reason'], orderId?: string, note?: string) => {
  const p = product(db, slug); if (p.stock + delta < 0) fail('conflict', `Stock insuffisant : ${p.stock} en stock, ${delta} demandé`)
  p.stock += delta; db.stockMovements.push({ id: nextId(db, 'mv'), slug, delta, reason, orderId, by: ctx.user.id, at: ctx.now, note })
}
const activeSuperAdmins = (db: DB) => db.users.filter((u) => u.role === 'super_admin' && u.active).length

const H: Record<string, (db: DB, ctx: Ctx, i: Rec) => Out> = {
  'orders.setStatus': (db, ctx, i) => {
    const o = must(db.orders.find((x) => x.id === i.id), 'Commande'); const to = oneOf(i.to, 'to', ['confirmed', 'preparing', 'shipped', 'delivered', 'returned'] as const)
    if (!ORDER_FLOW[o.status].includes(to)) fail('conflict', `Transition interdite : ${o.status} → ${to}`)
    if (to === 'returned' && !can(ctx.user, 'orders.refund')) fail('forbidden', 'Le retour (remboursement) est réservé aux rôles autorisés')
    const from = o.status; o.status = to; o.history.push({ at: ctx.now, by: ctx.user.id, from, to })
    if (to === 'delivered') o.payment.status = 'collected'   // paiement à la livraison encaissé à la remise
    if (to === 'returned') { for (const l of o.lines) movement(db, ctx, l.slug, l.qty, 'return', o.id); if (o.payment.status === 'collected') o.payment.status = 'refunded' }
    return { entity: 'order', entityId: o.id, summary: `Statut ${from} → ${to}`, before: from, after: to }
  },
  'orders.cancel': (db, ctx, i) => {
    const o = must(db.orders.find((x) => x.id === i.id), 'Commande'); const reason = str(i.reason, 'reason', 5, 200)
    if (!ORDER_FLOW[o.status].includes('cancelled')) fail('conflict', `Annulation impossible depuis le statut ${o.status}`)
    const from = o.status; o.status = 'cancelled'; o.note = reason; o.history.push({ at: ctx.now, by: ctx.user.id, from, to: 'cancelled' })
    for (const l of o.lines) movement(db, ctx, l.slug, l.qty, 'cancel', o.id)
    return { entity: 'order', entityId: o.id, summary: `Annulée (${reason})`, before: from, after: 'cancelled' }
  },
  'orders.export': (db) => ({ data: toCsv([['commande', 'date', 'statut', 'paiement', 'gouvernorat', 'total_millimes'], ...db.orders.map((o) => [o.id, o.createdAt, o.status, o.payment.status, o.governorate, orderTotal(o)])]), entity: 'order', entityId: '*', summary: `Export CSV de ${db.orders.length} commandes` }),
  'products.save': (db, ctx, i) => {
    const nameFr = str(i.nameFr, 'nameFr', 2, 120), nameAr = str(i.nameAr, 'nameAr', 2, 120)
    const cat = must(db.categories.find((c) => c.id === i.category && c.active), 'Catégorie active')
    const fm = Array.isArray(i.formats) ? i.formats : fail('invalid', 'formats : liste attendue', { formats: 'liste attendue' }); if (fm.length < 1 || fm.length > 6) fail('invalid', 'formats : 1 à 6 formats', { formats: '1 à 6 formats' })
    const formats = fm.map((f: unknown, n: number) => { const r = rec(f); const id = str(r.id, `formats.${n}.id`, 1, 8); if (!/^[a-z0-9]+$/.test(id)) fail('invalid', `formats.${n}.id : a-z 0-9`, { [`formats.${n}.id`]: 'a-z 0-9' }); return { id, labelFr: str(r.labelFr, `formats.${n}.labelFr`, 1, 40), labelAr: str(r.labelAr, `formats.${n}.labelAr`, 1, 40), price: int(r.price, `formats.${n}.price`, 100, 10_000_000) } })
    if (new Set(formats.map((f) => f.id)).size !== formats.length) fail('invalid', 'formats : identifiants en double', { formats: 'identifiants en double' })
    if (i.slug) {
      const p = ownProduct(db, ctx, i.slug); const before = snap({ nameFr: p.nameFr, nameAr: p.nameAr, category: p.category, formats: p.formats })
      p.nameFr = nameFr; p.nameAr = nameAr; p.category = cat.id; p.formats = formats; p.updatedAt = ctx.now
      if (isScoped(ctx.user) && p.status === 'published') p.status = 'pending_review'   // une modification vendeur repasse en revue
      return { data: p.slug, entity: 'product', entityId: p.slug, summary: 'Produit modifié', before, after: snap({ nameFr, nameAr, category: cat.id, formats }) }
    }
    const sellerId = isScoped(ctx.user) ? ctx.user.sellerId ?? '' : str(i.sellerId, 'sellerId', 1, 20); must(db.sellers.find((s) => s.id === sellerId), 'Producteur')
    if (!ownsSeller(ctx.user, sellerId)) fail('forbidden', 'Création pour un autre producteur interdite')
    let slug = slugify(nameFr); let n = 2; while (db.products.some((p) => p.slug === slug)) slug = `${slugify(nameFr)}-${n++}`
    db.products.push({ slug, sellerId, category: cat.id, nameFr, nameAr, status: 'draft', stock: 0, formats, origin: { place: null, evidence: [] }, updatedAt: ctx.now })
    return { data: slug, entity: 'product', entityId: slug, summary: 'Produit créé (brouillon)', after: snap({ nameFr, nameAr, category: cat.id }) }
  },
  'products.setStatus': (db, ctx, i) => {
    const p = ownProduct(db, ctx, i.slug); const to = oneOf(i.to, 'to', ['draft', 'pending_review', 'published', 'archived'] as const)
    if (to === 'published' && !can(ctx.user, 'products.publish')) fail('forbidden', 'La publication est réservée aux rôles autorisés')
    if (to === p.status) fail('conflict', 'Statut inchangé')
    if (to === 'pending_review' && p.status !== 'draft') fail('conflict', 'Seul un brouillon peut être soumis à la revue')
    if (to === 'published') {
      const s = must(db.sellers.find((x) => x.id === p.sellerId), 'Producteur'); if (s.status !== 'approved') fail('conflict', `Publication impossible : producteur ${s.status === 'pending' ? 'non encore validé' : s.status}`)
      if (!p.nameFr.trim() || !p.nameAr.trim()) fail('conflict', 'Publication impossible : noms FR et AR requis')
      if (!p.formats.some((f) => f.price > 0)) fail('conflict', 'Publication impossible : aucun prix')
      if (!db.categories.some((c) => c.id === p.category && c.active)) fail('conflict', 'Publication impossible : catégorie inactive')
    }
    const from: ProductStatus = p.status; p.status = to; p.updatedAt = ctx.now
    return { entity: 'product', entityId: p.slug, summary: `Statut ${from} → ${to}`, before: from, after: to }
  },
  'products.setOrigin': (db, ctx, i) => {
    const p = product(db, i.slug); const place = i.place === null ? null : oneOf(i.place, 'place', governorates.map((g) => g.id))
    const raw = Array.isArray(i.evidence) ? i.evidence : fail('invalid', 'evidence : liste attendue')
    if (raw.length > 12) fail('invalid', 'evidence : 12 justificatifs maximum')
    const evidence: Evidence[] = raw.map((e: unknown, n: number) => { const r = rec(e); return { kind: oneOf(r.kind, `evidence.${n}.kind`, EVIDENCE_KINDS), ref: str(r.ref, `evidence.${n}.ref`, 3, 60), issuedOn: isoDay(r.issuedOn, `evidence.${n}.issuedOn`), issuer: { fr: str(r.issuerFr, `evidence.${n}.issuerFr`, 2, 80), ar: str(r.issuerAr, `evidence.${n}.issuerAr`, 2, 80) }, demo: true } })
    const before = originStatus(p.origin); p.origin = { place, evidence }; p.updatedAt = ctx.now; const after = originStatus(p.origin)
    return { data: after, entity: 'product', entityId: p.slug, summary: `Origine : ${before} → ${after} (${evidence.length} justificatifs)`, before, after }
  },
  'stock.adjust': (db, ctx, i) => {
    const p = ownProduct(db, ctx, i.slug); const delta = int(i.delta, 'delta', -10000, 10000); if (delta === 0) fail('invalid', 'delta : non nul', { delta: 'non nul' })
    const note = str(i.note, 'note', 3, 120); const before = p.stock; movement(db, ctx, p.slug, delta, 'adjust', undefined, note)
    return { entity: 'stock', entityId: p.slug, summary: `Ajustement ${delta > 0 ? '+' : ''}${delta} (${note})`, before, after: p.stock }
  },
  'categories.save': (db, _ctx, i) => {
    const nameFr = str(i.nameFr, 'nameFr', 2, 60), nameAr = str(i.nameAr, 'nameAr', 2, 60); const active = i.active === true; const order = int(i.order, 'order', 1, 99)
    const id = str(i.id, 'id', 2, 24); if (!/^[a-z0-9-]+$/.test(id)) fail('invalid', 'id : a-z 0-9 -', { id: 'a-z 0-9 -' })
    const c = db.categories.find((x) => x.id === id)
    if (c) { if (c.active && !active && db.products.some((p) => p.category === id && p.status === 'published')) fail('conflict', 'Désactivation impossible : des produits publiés utilisent cette catégorie'); const before = snap(c); Object.assign(c, { nameFr, nameAr, active, order }); return { entity: 'category', entityId: id, summary: 'Catégorie modifiée', before, after: snap(c) } }
    db.categories.push({ id, nameFr, nameAr, active, order }); return { entity: 'category', entityId: id, summary: 'Catégorie créée' }
  },
  'sellers.review': (db, ctx, i) => {
    const s = must(db.sellers.find((x) => x.id === i.id), 'Producteur'); const decision = oneOf(i.decision, 'decision', ['approve', 'reject'] as const)
    if (s.status !== 'pending') fail('conflict', 'Seule une candidature en attente peut être examinée')
    if (decision === 'approve') { const missing = (['producer_card', 'sanitary'] as const).filter((k) => !s.docs.some((d) => d.kind === k && d.provided)); if (missing.length) fail('conflict', `Validation impossible : documents manquants (${missing.join(', ')})`) }
    const reason = decision === 'reject' ? str(i.reason, 'reason', 10, 300) : i.reason ? str(i.reason, 'reason', 0, 300) : ''
    s.status = decision === 'approve' ? 'approved' : 'rejected'; s.reviewNote = reason || undefined; s.reviewedBy = ctx.user.id; s.reviewedOn = ctx.now
    return { entity: 'seller', entityId: s.id, summary: decision === 'approve' ? 'Candidature approuvée' : `Candidature refusée (${reason})`, before: 'pending', after: s.status }
  },
  'sellers.suspend': (db, ctx, i) => {
    const s = must(db.sellers.find((x) => x.id === i.id), 'Producteur'); const reason = str(i.reason, 'reason', 10, 300)
    if (s.status !== 'approved') fail('conflict', 'Seul un producteur approuvé peut être suspendu')
    s.status = 'suspended'; s.reviewNote = reason; s.reviewedBy = ctx.user.id; s.reviewedOn = ctx.now
    let n = 0; for (const p of db.products) if (p.sellerId === s.id && p.status === 'published') { p.status = 'draft'; n++ }   // plus aucun produit publié d'un producteur suspendu
    return { entity: 'seller', entityId: s.id, summary: `Suspendu (${reason}) ; ${n} produit(s) dépublié(s)`, before: 'approved', after: 'suspended' }
  },
  'sellers.reinstate': (db, ctx, i) => {
    const s = must(db.sellers.find((x) => x.id === i.id), 'Producteur'); if (s.status !== 'suspended') fail('conflict', 'Seul un producteur suspendu peut être réactivé')
    s.status = 'approved'; s.reviewedBy = ctx.user.id; s.reviewedOn = ctx.now; return { entity: 'seller', entityId: s.id, summary: 'Réactivé (produits à republier manuellement)', before: 'suspended', after: 'approved' }
  },
  'sellers.setCommission': (db, _ctx, i) => {
    const s = must(db.sellers.find((x) => x.id === i.id), 'Producteur'); const rate = num(i.rate, 'rate', 0, 40); if (Math.round(rate * 2) !== rate * 2) fail('invalid', 'rate : pas de 0,5', { rate: 'pas de 0,5' })
    const before = s.commissionRate; s.commissionRate = rate   // n'affecte que les ventes futures : chaque ligne de commande garde le taux appliqué à la vente
    return { entity: 'seller', entityId: s.id, summary: `Commission ${before} % → ${rate} % (ventes futures)`, before, after: rate }
  },
  'payouts.markPaid': (db, ctx, i) => {
    const key = str(i.key, 'key', 3, 40); const p = computePayouts(db).find((x) => x.key === key); if (!p) fail('not_found', 'Reversement introuvable')
    if (p!.net <= 0) fail('conflict', 'Montant net nul'); if (db.payouts[key]) fail('conflict', 'Déjà payé')
    db.payouts[key] = { paidAt: ctx.now, by: ctx.user.id }; return { entity: 'payout', entityId: key, summary: `Reversement payé : ${p!.net} millimes`, after: p!.net }
  },
  'shipping.setFee': (db, _ctx, i) => { const g = oneOf(i.gov, 'gov', governorates.map((x) => x.id)); const fee = int(i.fee, 'fee', 0, 100_000); const before = db.settings.fees[g]; db.settings.fees[g] = fee; return { entity: 'shipping', entityId: g, summary: `Frais ${before} → ${fee} millimes`, before, after: fee } },
  'settings.save': (db, _ctx, i) => {
    if (i.onlinePaymentsEnabled === true) fail('conflict', 'Le paiement en ligne ne peut pas être activé : aucun prestataire validé')
    const before = snap(db.settings); db.settings.freeShippingFrom = int(i.freeShippingFrom, 'freeShippingFrom', 0, 10_000_000); db.settings.defaultCommission = num(i.defaultCommission, 'defaultCommission', 0, 40); db.settings.codEnabled = i.codEnabled === true
    return { entity: 'settings', entityId: '-', summary: 'Paramètres modifiés', before, after: snap(db.settings) }
  },
  'coupons.save': (db, _ctx, i) => {
    const code = str(i.code, 'code', 3, 20).toUpperCase(); if (!/^[A-Z0-9_-]+$/.test(code)) fail('invalid', 'code : A-Z 0-9 _ -', { code: 'A-Z 0-9 _ -' })
    const type = oneOf(i.type, 'type', ['percent', 'fixed'] as const); const value = type === 'percent' ? int(i.value, 'value', 1, 90) : int(i.value, 'value', 100, 10_000_000)
    const c: Omit<Coupon, 'used'> = { code, type, value, minSubtotal: int(i.minSubtotal, 'minSubtotal', 0, 10_000_000), validFrom: isoDay(i.validFrom, 'validFrom'), validTo: isoDay(i.validTo, 'validTo'), usageLimit: int(i.usageLimit, 'usageLimit', 1, 100000), active: i.active === true }
    if (c.validTo < c.validFrom) fail('invalid', 'validTo : avant validFrom', { validTo: 'avant validFrom' })
    const ex = db.coupons.find((x) => x.code === code)
    if (ex) { if (c.usageLimit < ex.used) fail('conflict', 'Limite inférieure aux utilisations déjà enregistrées'); const before = snap(ex); Object.assign(ex, c); return { entity: 'coupon', entityId: code, summary: 'Coupon modifié', before, after: snap(ex) } }
    db.coupons.push({ ...c, used: 0 }); return { entity: 'coupon', entityId: code, summary: 'Coupon créé' }
  },
  'coupons.toggle': (db, _ctx, i) => { const c = must(db.coupons.find((x) => x.code === i.code), 'Coupon'); c.active = !c.active; return { entity: 'coupon', entityId: c.code, summary: c.active ? 'Activé' : 'Désactivé', after: c.active } },
  'coupons.delete': (db, _ctx, i) => { const c = must(db.coupons.find((x) => x.code === i.code), 'Coupon'); if (c.used > 0) fail('conflict', 'Suppression impossible : coupon déjà utilisé (désactivez-le)'); db.coupons = db.coupons.filter((x) => x !== c); return { entity: 'coupon', entityId: c.code, summary: 'Coupon supprimé' } },
  'campaigns.save': (db, ctx, i) => {
    const name = str(i.name, 'name', 3, 60), percent = int(i.percent, 'percent', 1, 50), from = isoDay(i.from, 'from'), to = isoDay(i.to, 'to'); if (to < from) fail('invalid', 'to : avant from', { to: 'avant from' })
    const cats = Array.isArray(i.categories) ? i.categories.map((c: unknown) => String(c)) : []; if (cats.some((c) => !db.categories.some((x) => x.id === c))) fail('invalid', 'categories : catégorie inconnue', { categories: 'catégorie inconnue' })
    const ex = db.campaigns.find((x) => x.id === i.id); if (ex) { Object.assign(ex, { name, percent, from, to, categories: cats, active: i.active === true }); return { entity: 'campaign', entityId: ex.id, summary: 'Campagne modifiée' } }
    const id = nextId(db, 'cp'); db.campaigns.push({ id, name, percent, from, to, categories: cats, active: i.active === true }); void ctx; return { entity: 'campaign', entityId: id, summary: 'Campagne créée' }
  },
  'campaigns.toggle': (db, _ctx, i) => { const c = must(db.campaigns.find((x) => x.id === i.id), 'Campagne'); c.active = !c.active; return { entity: 'campaign', entityId: c.id, summary: c.active ? 'Activée' : 'Désactivée', after: c.active } },
  'reviews.moderate': (db, _ctx, i) => {
    const r = must(db.reviews.find((x) => x.id === i.id), 'Avis'); const decision = oneOf(i.decision, 'decision', ['approve', 'reject'] as const); const before = r.status
    r.status = decision === 'approve' ? 'approved' : 'rejected'; if (i.reply) r.reply = str(i.reply, 'reply', 2, 300); return { entity: 'review', entityId: r.id, summary: `Avis ${before} → ${r.status}`, before, after: r.status }
  },
  'claims.update': (db, ctx, i) => {
    const c = must(db.claims.find((x) => x.id === i.id), 'Réclamation'); const to = oneOf(i.status, 'status', ['in_progress', 'resolved', 'rejected'] as const)
    const ok: Record<string, string[]> = { open: ['in_progress', 'rejected'], in_progress: ['resolved', 'rejected'], resolved: [], rejected: [] }
    if (!ok[c.status].includes(to)) fail('conflict', `Transition interdite : ${c.status} → ${to}`)
    if (to !== 'in_progress') c.reply = str(i.reply, 'reply', 5, 400); const from = c.status; c.status = to; void ctx
    return { entity: 'claim', entityId: c.id, summary: `Réclamation ${from} → ${to}`, before: from, after: to }
  },
  'content.save': (db, ctx, i) => {
    const key = str(i.key, 'key', 3, 40); if (!/^[a-z0-9.]+$/.test(key)) fail('invalid', 'key : a-z 0-9 .', { key: 'a-z 0-9 .' })
    const fr = str(i.fr, 'fr', 1, 500), ar = str(i.ar, 'ar', 1, 500); const status = oneOf(i.status, 'status', ['draft', 'published'] as const)
    const ex = db.content.find((x) => x.key === key); const before = ex ? snap(ex) : undefined
    if (ex) Object.assign(ex, { fr, ar, status, updatedAt: ctx.now }); else db.content.push({ key, fr, ar, status, updatedAt: ctx.now })
    return { entity: 'content', entityId: key, summary: ex ? 'Contenu modifié' : 'Contenu créé', before, after: snap({ fr, ar, status }) }
  },
  'translations.save': (db, _ctx, i) => {
    const lang = oneOf(i.lang, 'lang', ['fr', 'ar'] as const); const key = str(i.key, 'key', 1, 60); if (!(key in dict[lang])) fail('not_found', 'Clé de traduction inconnue')
    const value = str(i.value, 'value', 1, 300); const before = db.translations[lang][key] ?? dict[lang][key]; db.translations[lang][key] = value
    return { entity: 'translation', entityId: `${lang}:${key}`, summary: 'Traduction modifiée', before, after: value }
  },
  'users.setRole': (db, ctx, i) => {
    const u = must(db.users.find((x) => x.id === i.id), 'Utilisateur'); const role = oneOf(i.role, 'role', ['super_admin', 'admin', 'catalog_manager', 'order_manager', 'commercial_manager', 'vendor'] as readonly Role[])
    if (u.id === ctx.user.id) fail('conflict', 'Vous ne pouvez pas modifier votre propre rôle')
    if (u.role === 'super_admin' && role !== 'super_admin' && u.active && activeSuperAdmins(db) <= 1) fail('conflict', 'Il doit rester au moins un Super Admin actif')
    let sellerId: string | undefined; if (role === 'vendor') { sellerId = str(i.sellerId, 'sellerId', 1, 20); must(db.sellers.find((s) => s.id === sellerId && s.status === 'approved'), 'Producteur approuvé') }
    const before = u.role; u.role = role; u.sellerId = sellerId; return { entity: 'user', entityId: u.id, summary: `Rôle ${before} → ${role}`, before, after: role }
  },
  'users.setActive': (db, ctx, i) => {
    const u = must(db.users.find((x) => x.id === i.id), 'Utilisateur'); const active = i.active === true
    if (u.id === ctx.user.id) fail('conflict', 'Vous ne pouvez pas désactiver votre propre compte')
    if (u.role === 'super_admin' && u.active && !active && activeSuperAdmins(db) <= 1) fail('conflict', 'Il doit rester au moins un Super Admin actif')
    u.active = active; return { entity: 'user', entityId: u.id, summary: active ? 'Compte activé' : 'Compte désactivé', after: active }
  },
  'audit.export': (db) => ({ data: toCsv([['id', 'date', 'acteur', 'role', 'action', 'entite', 'id_entite', 'resultat', 'resume'], ...db.audit.map((a) => [a.id, a.at, a.actorName, a.role, a.action, a.entity, a.entityId, a.outcome, a.summary])]), entity: 'audit', entityId: '*', summary: `Export CSV de ${db.audit.length} entrées` }),
  'system.reset': () => ({ entity: 'system', entityId: '-', summary: 'Données de démonstration réinitialisées (journal d\'audit conservé)' }),
}

const log = (db: DB, ctx: Ctx, action: string, outcome: AuditEntry['outcome'], o: Partial<Out>, summary?: string) => {
  db.audit.push({ id: nextId(db, 'a'), at: ctx.now, actorId: ctx.user.id, actorName: ctx.user.name, role: ctx.user.role, action, entity: o.entity ?? action.split('.')[0], entityId: o.entityId ?? '-', outcome, summary: summary ?? o.summary ?? action, before: o.before === undefined ? undefined : String(o.before), after: o.after === undefined ? undefined : String(o.after) })
}

/** Point d'entrée unique de toute écriture. Ne modifie jamais `db0` ; retourne un nouvel état. */
export function exec(db0: DB, ctx: Ctx, action: string, input: unknown): Result {
  const db = structuredClone(db0); const perm = ACTION_PERM[action]
  if (!perm || !H[action]) return { ok: false, code: 'not_found', message: 'Action inconnue', db: db0 }
  const deny = (message: string): Result => { log(db, ctx, action, 'denied', {}, `Refusé : ${message}`); return { ok: false, code: 'forbidden', message, db } }
  if (!can(ctx.user, perm)) return deny(`permission ${perm} requise`)
  try {
    const out = H[action](db, ctx, rec(input ?? {}))
    if (action === 'system.reset') { const keep = db.audit; const fresh = seedDB(); fresh.audit = keep; fresh.seq = db.seq; log(fresh, ctx, action, 'ok', out); return { ok: true, db: fresh } }
    log(db, ctx, action, 'ok', out); return { ok: true, data: out.data, db }
  } catch (e) {
    if (!isFail(e)) throw e
    if (e.code === 'forbidden') return deny(e.message)
    return { ok: false, code: e.code, message: e.message, fields: e.fields, db: db0 }
  }
}

/* ---------- Lectures : isolation par rôle ---------- */
/** Vue du DB autorisée pour l'utilisateur : un vendeur ne voit que ses données, et jamais les données personnelles des clients. */
export function visible(db: DB, user: Ctx['user']): DB {
  if (!isScoped(user)) return db
  const sid = user.sellerId ?? '__none__'; const slugs = new Set(db.products.filter((p) => p.sellerId === sid).map((p) => p.slug))
  const orders = db.orders.filter((o) => o.lines.some((l) => l.sellerId === sid)).map((o) => ({ ...o, lines: o.lines.filter((l) => l.sellerId === sid), discount: 0, shipping: 0, payment: { ...o.payment }, customerId: '' }))
  return { ...db, users: [], sellers: db.sellers.filter((s) => s.id === sid), products: db.products.filter((p) => p.sellerId === sid), customers: [], orders, stockMovements: db.stockMovements.filter((m) => slugs.has(m.slug)), coupons: [], campaigns: [], reviews: [], claims: [], content: [], translations: { fr: {}, ar: {} }, audit: [], payouts: Object.fromEntries(Object.entries(db.payouts).filter(([k]) => k.startsWith(sid + '|'))) }
}

/* ---------- Calculs ---------- */
export interface Payout { key: string; sellerId: string; month: string; gross: number; commission: number; net: number; orders: number }
/** Reversements dus : commandes livrées ET encaissées, groupées par producteur et par mois de livraison. Commission = taux figé sur chaque ligne, arrondie par ligne. */
export function computePayouts(db: DB): Payout[] {
  const map = new Map<string, Payout>()
  for (const o of db.orders) {
    if (o.status !== 'delivered' || o.payment.status !== 'collected') continue
    const at = [...o.history].reverse().find((h) => h.to === 'delivered')?.at ?? o.createdAt; const month = at.slice(0, 7)
    for (const l of o.lines) { const k = `${l.sellerId}|${month}`; const p = map.get(k) ?? { key: k, sellerId: l.sellerId, month, gross: 0, commission: 0, net: 0, orders: 0 }; const g = l.unit * l.qty; p.gross += g; p.commission += Math.round((g * l.rate) / 100); p.net = p.gross - p.commission; map.set(k, p) }
  }
  for (const p of map.values()) p.orders = db.orders.filter((o) => o.status === 'delivered' && o.payment.status === 'collected' && [...o.history].reverse().find((h) => h.to === 'delivered')?.at.slice(0, 7) === p.month && o.lines.some((l) => l.sellerId === p.sellerId)).length
  return [...map.values()].sort((a, b) => (a.month === b.month ? a.sellerId.localeCompare(b.sellerId) : b.month.localeCompare(a.month)))
}
export interface Stats { revenue: number; orders: number; byStatus: Record<string, number>; avgBasket: number; pendingSellers: number; lowStock: number; pendingReviews: number; openClaims: number; weekly: { label: string; value: number }[]; top: { slug: string; qty: number; amount: number }[]; commission: number }
export function stats(dbFull: DB, user: Ctx['user'], now = '2026-12-12T09:00:00.000Z'): Stats {
  const db = visible(dbFull, user); const live = db.orders.filter((o) => o.status !== 'cancelled' && o.status !== 'returned')
  const amount = (o: Order) => (isScoped(user) ? o.lines.reduce((a, l) => a + l.unit * l.qty, 0) : orderTotal(o))
  const byStatus: Record<string, number> = {}; for (const o of db.orders) byStatus[o.status] = (byStatus[o.status] ?? 0) + 1
  const end = Date.parse(now); const weekly = Array.from({ length: 8 }, (_, k) => { const to = end - (7 - k) * 7 * 864e5, from = to - 7 * 864e5; return { label: new Date(to).toISOString().slice(5, 10), value: live.filter((o) => { const t = Date.parse(o.createdAt); return t > from && t <= to }).reduce((a, o) => a + amount(o), 0) } })
  const top = new Map<string, { slug: string; qty: number; amount: number }>(); for (const o of live) for (const l of o.lines) { const t = top.get(l.slug) ?? { slug: l.slug, qty: 0, amount: 0 }; t.qty += l.qty; t.amount += l.unit * l.qty; top.set(l.slug, t) }
  return { revenue: live.reduce((a, o) => a + amount(o), 0), orders: db.orders.length, byStatus, avgBasket: live.length ? Math.round(live.reduce((a, o) => a + amount(o), 0) / live.length) : 0, pendingSellers: db.sellers.filter((s) => s.status === 'pending').length, lowStock: db.products.filter((p) => p.status === 'published' && p.stock < 8).length, pendingReviews: db.reviews.filter((r) => r.status === 'pending').length, openClaims: db.claims.filter((c) => c.status === 'open' || c.status === 'in_progress').length, weekly, top: [...top.values()].sort((a, b) => b.amount - a.amount).slice(0, 5), commission: live.reduce((a, o) => a + o.lines.reduce((s, l) => s + Math.round((l.unit * l.qty * l.rate) / 100), 0), 0) }
}
/** Traductions : clés manquantes (vides) ou probablement non traduites (identiques au français) pour la langue arabe, overrides inclus. */
export function translationGaps(db: DB): { key: string; fr: string; ar: string; issue: 'missing' | 'same' }[] {
  const out: { key: string; fr: string; ar: string; issue: 'missing' | 'same' }[] = []
  for (const key of Object.keys(dict.fr)) { const fr = db.translations.fr[key] ?? dict.fr[key]; const ar = db.translations.ar[key] ?? dict.ar[key] ?? ''; if (!ar.trim()) out.push({ key, fr, ar, issue: 'missing' }); else if (ar === fr && /[A-Za-zÀ-ÿ]{4,}/.test(fr)) out.push({ key, fr, ar, issue: 'same' }) }
  return out
}
