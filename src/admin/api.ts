// Couche « API » SIMULÉE du back-office (modèle de REVENTE : fournisseurs, achats, réceptions, lots, marges) : chaque lecture/écriture passe ici.
// Elle applique les permissions, les règles métier et la validation, puis journalise. Module PUR (aucun accès au navigateur) : testé sous Node.
// ATTENTION : exécutée côté client, elle démontre le modèle de règles ; elle ne constitue PAS une sécurité. En production, ces mêmes
// règles doivent être appliquées par le serveur et par la base de données.
import { can } from './rbac.ts'
import { toCsv } from './csv.ts'
import { seedDB } from './seed.ts'
import { dict } from '../i18n.ts'
import { governorates } from '../data.ts'
import { EVIDENCE_KINDS, originStatus } from '../origin.ts'
import type { Evidence } from '../origin.ts'
import type { AuditEntry, Coupon, Ctx, DB, Lot, Order, OrderStatus, Perm, ProductStatus, PurchaseLine, Result, Role } from './types.ts'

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
  'suppliers.review': 'suppliers.review', 'suppliers.suspend': 'suppliers.review', 'suppliers.reinstate': 'suppliers.review',
  'purchases.save': 'purchases.edit', 'purchases.order': 'purchases.edit', 'purchases.cancel': 'purchases.edit', 'purchases.receive': 'purchases.receive',
  'shipping.setFee': 'shipping.edit', 'settings.save': 'settings.edit', 'coupons.save': 'promotions.edit', 'coupons.toggle': 'promotions.edit', 'coupons.delete': 'promotions.edit',
  'campaigns.save': 'promotions.edit', 'campaigns.toggle': 'promotions.edit', 'reviews.moderate': 'reviews.moderate', 'claims.update': 'claims.handle',
  'content.save': 'content.edit', 'translations.save': 'translations.edit', 'users.setRole': 'users.manage', 'users.setActive': 'users.manage', 'audit.export': 'audit.view', 'system.reset': 'system.reset',
}
interface Out { data?: unknown; entity: string; entityId: string; summary: string; before?: unknown; after?: unknown }
const snap = (v: unknown) => JSON.stringify(v)
const nextId = (db: DB, p: string) => `${p}${++db.seq}`
const must = <T,>(v: T | undefined, what: string): T => v ?? fail('not_found', `${what} introuvable`)
const product = (db: DB, slug: unknown) => must(db.products.find((p) => p.slug === slug), 'Produit')
const fefo = (a: Lot, b: Lot) => a.expiry.localeCompare(b.expiry) || a.receivedOn.localeCompare(b.receivedOn) || a.id.localeCompare(b.id)
/** Mouvement de stock au niveau du LOT. Sorties : premier périmé, premier sorti (FEFO), une écriture par lot consommé. Entrées (retour, annulation, ajustement positif) : limitées aux sorties enregistrées. Invariants : stock = Σ mouvements = Σ quantités restantes des lots. */
const movement = (db: DB, ctx: Ctx, slug: string, delta: number, reason: DB['stockMovements'][number]['reason'], orderId?: string, note?: string) => {
  const p = product(db, slug); if (!Number.isInteger(delta) || delta === 0) fail('invalid', 'Variation de stock invalide')
  if (p.stock + delta < 0) fail('conflict', `Stock insuffisant : ${p.stock} en stock, ${delta} demandé`)
  const lots = db.lots.filter((l) => l.slug === slug).sort(fefo)
  if (delta < 0) {
    let need = -delta
    for (const l of lots.filter((x) => x.qtyRemaining > 0)) { if (need === 0) break; const take = Math.min(l.qtyRemaining, need); l.qtyRemaining -= take; need -= take; db.stockMovements.push({ id: nextId(db, 'mv'), slug, delta: -take, reason, orderId, lotId: l.id, by: ctx.user.id, at: ctx.now, note }) }
    if (need > 0) fail('conflict', 'Lots insuffisants pour ce mouvement')
  } else {
    // Entrée (annulation, retour, ajustement positif) : uniquement dans la limite des sorties déjà enregistrées (qtyReceived − qtyRemaining) ;
    // lots de la commande d'origine d'abord, puis lot le plus récent. Toute augmentation réelle du stock passe par un bon d'achat et une réception.
    let need = delta; const used = orderId ? db.stockMovements.filter((m) => m.slug === slug && m.orderId === orderId && m.reason === 'order' && m.lotId).map((m) => m.lotId) : []
    const pref = [...lots].sort((a, b) => Number(used.includes(b.id)) - Number(used.includes(a.id)) || fefo(b, a))
    for (const l of pref) { if (need === 0) break; const put = Math.min(l.qtyReceived - l.qtyRemaining, need); if (put <= 0) continue; l.qtyRemaining += put; need -= put; db.stockMovements.push({ id: nextId(db, 'mv'), slug, delta: put, reason, orderId, lotId: l.id, by: ctx.user.id, at: ctx.now, note }) }
    if (need > 0) fail('conflict', `Entrée impossible : ${need} unité(s) au-delà des sorties enregistrées ; utilisez un bon d’achat et une réception`)
  }
  p.stock += delta
}
const activeSuperAdmins = (db: DB) => db.users.filter((u) => u.role === 'super_admin' && u.active).length

const poLines = (db: DB, supplierId: string, raw: unknown): PurchaseLine[] => {
  const arr = Array.isArray(raw) ? raw : fail('invalid', 'lines : liste attendue', { lines: 'liste attendue' }); if (arr.length < 1 || arr.length > 30) fail('invalid', 'lines : 1 à 30 lignes', { lines: '1 à 30 lignes' })
  const seen = new Set<string>()
  return arr.map((l: unknown, n: number) => {
    const r = rec(l); const slug = str(r.slug, `lines.${n}.slug`, 1, 60); const p = product(db, slug)
    if (p.supplierId !== supplierId) fail('conflict', `Le produit ${slug} n’est pas lié à ce fournisseur`)
    if (seen.has(slug)) fail('invalid', `lines.${n}.slug : doublon`, { [`lines.${n}.slug`]: 'doublon' }); seen.add(slug)
    return { slug, qty: int(r.qty, `lines.${n}.qty`, 1, 100000), unitCost: int(r.unitCost, `lines.${n}.unitCost`, 100, 10_000_000), received: 0 }
  })
}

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
      const p = product(db, i.slug); const before = snap({ nameFr: p.nameFr, nameAr: p.nameAr, category: p.category, formats: p.formats })
      p.nameFr = nameFr; p.nameAr = nameAr; p.category = cat.id; p.formats = formats; p.updatedAt = ctx.now
      return { data: p.slug, entity: 'product', entityId: p.slug, summary: 'Produit modifié', before, after: snap({ nameFr, nameAr, category: cat.id, formats }) }
    }
    const supplierId = str(i.supplierId, 'supplierId', 1, 20); must(db.suppliers.find((s) => s.id === supplierId), 'Fournisseur')
    let slug = slugify(nameFr); let n = 2; while (db.products.some((p) => p.slug === slug)) slug = `${slugify(nameFr)}-${n++}`
    db.products.push({ slug, supplierId, category: cat.id, nameFr, nameAr, status: 'draft', stock: 0, formats, origin: { place: null, evidence: [] }, updatedAt: ctx.now })
    return { data: slug, entity: 'product', entityId: slug, summary: 'Produit créé (brouillon)', after: snap({ nameFr, nameAr, category: cat.id }) }
  },
  'products.setStatus': (db, ctx, i) => {
    const p = product(db, i.slug); const to = oneOf(i.to, 'to', ['draft', 'pending_review', 'published', 'archived'] as const)
    if (to === 'published' && !can(ctx.user, 'products.publish')) fail('forbidden', 'La publication est réservée aux rôles autorisés')
    if (to === p.status) fail('conflict', 'Statut inchangé')
    if (to === 'pending_review' && p.status !== 'draft') fail('conflict', 'Seul un brouillon peut être soumis à la revue')
    if (to === 'published') {
      const s = must(db.suppliers.find((x) => x.id === p.supplierId), 'Fournisseur'); if (s.status !== 'approved') fail('conflict', `Publication impossible : fournisseur ${s.status === 'pending' ? 'non encore qualifié' : s.status}`)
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
    const p = product(db, i.slug); const delta = int(i.delta, 'delta', -10000, 10000); if (delta === 0) fail('invalid', 'delta : non nul', { delta: 'non nul' })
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
  'suppliers.review': (db, ctx, i) => {
    const s = must(db.suppliers.find((x) => x.id === i.id), 'Fournisseur'); const decision = oneOf(i.decision, 'decision', ['approve', 'reject'] as const)
    if (s.status !== 'pending') fail('conflict', 'Seule une demande de qualification en attente peut être examinée')
    if (decision === 'approve') { const missing = (['producer_card', 'sanitary'] as const).filter((k) => !s.docs.some((d) => d.kind === k && d.provided)); if (missing.length) fail('conflict', `Qualification impossible : documents manquants (${missing.join(', ')})`) }
    const reason = decision === 'reject' ? str(i.reason, 'reason', 10, 300) : i.reason ? str(i.reason, 'reason', 0, 300) : ''
    s.status = decision === 'approve' ? 'approved' : 'rejected'; s.reviewNote = reason || undefined; s.reviewedBy = ctx.user.id; s.reviewedOn = ctx.now
    return { entity: 'supplier', entityId: s.id, summary: decision === 'approve' ? 'Fournisseur qualifié' : `Qualification refusée (${reason})`, before: 'pending', after: s.status }
  },
  'suppliers.suspend': (db, ctx, i) => {
    const s = must(db.suppliers.find((x) => x.id === i.id), 'Fournisseur'); const reason = str(i.reason, 'reason', 10, 300)
    if (s.status !== 'approved') fail('conflict', 'Seul un fournisseur qualifié peut être suspendu')
    s.status = 'suspended'; s.reviewNote = reason; s.reviewedBy = ctx.user.id; s.reviewedOn = ctx.now
    let n = 0; for (const p of db.products) if (p.supplierId === s.id && p.status === 'published') { p.status = 'draft'; n++ }   // plus aucun produit publié d'un fournisseur suspendu
    return { entity: 'supplier', entityId: s.id, summary: `Suspendu (${reason}) ; ${n} produit(s) dépublié(s)`, before: 'approved', after: 'suspended' }
  },
  'suppliers.reinstate': (db, ctx, i) => {
    const s = must(db.suppliers.find((x) => x.id === i.id), 'Fournisseur'); if (s.status !== 'suspended') fail('conflict', 'Seul un fournisseur suspendu peut être réactivé')
    s.status = 'approved'; s.reviewedBy = ctx.user.id; s.reviewedOn = ctx.now; return { entity: 'supplier', entityId: s.id, summary: 'Réactivé (produits à republier manuellement)', before: 'suspended', after: 'approved' }
  },
  'purchases.save': (db, ctx, i) => {
    const supplierId = str(i.supplierId, 'supplierId', 1, 20); const s = must(db.suppliers.find((x) => x.id === supplierId), 'Fournisseur')
    if (s.status !== 'approved') fail('conflict', 'Bon d’achat impossible : fournisseur non qualifié')
    const lines = poLines(db, supplierId, i.lines); const note = i.note ? str(i.note, 'note', 2, 200) : undefined
    if (i.id) {
      const po = must(db.purchaseOrders.find((x) => x.id === i.id), 'Bon d’achat'); if (po.status !== 'draft') fail('conflict', 'Seul un brouillon peut être modifié')
      if (po.supplierId !== supplierId) fail('conflict', 'Le fournisseur d’un brouillon ne peut pas être changé')
      const before = snap(po.lines); po.lines = lines; po.note = note; return { data: po.id, entity: 'purchase', entityId: po.id, summary: `Brouillon modifié (${lines.length} ligne(s))`, before, after: snap(lines) }
    }
    const id = nextId(db, 'po'); db.purchaseOrders.push({ id, supplierId, status: 'draft', createdAt: ctx.now, createdBy: ctx.user.id, lines, note })
    return { data: id, entity: 'purchase', entityId: id, summary: `Bon d’achat créé (brouillon, ${lines.length} ligne(s))` }
  },
  'purchases.order': (db, ctx, i) => {
    const po = must(db.purchaseOrders.find((x) => x.id === i.id), 'Bon d’achat'); if (po.status !== 'draft') fail('conflict', 'Seul un brouillon peut être commandé')
    const s = must(db.suppliers.find((x) => x.id === po.supplierId), 'Fournisseur'); if (s.status !== 'approved') fail('conflict', 'Commande impossible : fournisseur non qualifié')
    if (po.lines.length < 1) fail('conflict', 'Bon d’achat vide'); po.status = 'ordered'; po.orderedOn = ctx.now
    return { entity: 'purchase', entityId: po.id, summary: 'Bon d’achat commandé au fournisseur', before: 'draft', after: 'ordered' }
  },
  'purchases.cancel': (db, _ctx, i) => {
    const po = must(db.purchaseOrders.find((x) => x.id === i.id), 'Bon d’achat'); const reason = str(i.reason, 'reason', 5, 200)
    if (po.status !== 'draft' && po.status !== 'ordered') fail('conflict', `Annulation impossible depuis le statut ${po.status}`)
    const from = po.status; po.status = 'cancelled'; po.note = reason; return { entity: 'purchase', entityId: po.id, summary: `Annulé (${reason})`, before: from, after: 'cancelled' }
  },
  'purchases.receive': (db, ctx, i) => {
    const po = must(db.purchaseOrders.find((x) => x.id === i.id), 'Bon d’achat'); if (po.status !== 'ordered' && po.status !== 'partial') fail('conflict', `Réception impossible depuis le statut ${po.status}`)
    const raw = Array.isArray(i.lines) ? i.lines : fail('invalid', 'lines : liste attendue', { lines: 'liste attendue' }); if (raw.length < 1 || raw.length > 30) fail('invalid', 'lines : 1 à 30 lignes', { lines: '1 à 30 lignes' })
    const today = ctx.now.slice(0, 10); const seen = new Set<string>(); const lots: Lot[] = []
    raw.forEach((l: unknown, n: number) => {
      const r = rec(l); const slug = str(r.slug, `lines.${n}.slug`, 1, 60); const line = must(po.lines.find((x) => x.slug === slug), 'Ligne du bon d’achat'); if (seen.has(slug)) fail('invalid', `lines.${n}.slug : doublon`, { [`lines.${n}.slug`]: 'doublon' }); seen.add(slug)
      const qty = int(r.qty, `lines.${n}.qty`, 1, 100000); if (qty > line.qty - line.received) fail('conflict', `Quantité supérieure au reste à recevoir pour ${slug} (${line.qty - line.received})`)
      const lotNo = str(r.lotNo, `lines.${n}.lotNo`, 2, 30); if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(lotNo)) fail('invalid', `lines.${n}.lotNo : A-Z a-z 0-9 . _ / -`, { [`lines.${n}.lotNo`]: 'A-Z a-z 0-9 . _ / -' })
      const expiry = isoDay(r.expiry, `lines.${n}.expiry`); if (expiry <= today) fail('conflict', `DLC dépassée ou du jour pour ${slug} : réception refusée`)
      if (db.lots.some((x) => x.slug === slug && x.lotNo === lotNo)) fail('conflict', `N° de lot déjà reçu pour ${slug}`)
      lots.push({ id: nextId(db, 'lot'), lotNo, slug, supplierId: po.supplierId, poId: po.id, receivedOn: today, expiry, qtyReceived: qty, qtyRemaining: qty, unitCost: line.unitCost })
    })
    for (const lot of lots) {
      const p = product(db, lot.slug); db.lots.push(lot); p.stock += lot.qtyReceived; po.lines.find((x) => x.slug === lot.slug)!.received += lot.qtyReceived
      db.stockMovements.push({ id: nextId(db, 'mv'), slug: lot.slug, delta: lot.qtyReceived, reason: 'receipt', lotId: lot.id, by: ctx.user.id, at: ctx.now, note: `${po.id} · lot ${lot.lotNo}` })
    }
    const from = po.status; po.status = po.lines.every((l) => l.received >= l.qty) ? 'received' : 'partial'
    return { data: lots.map((l) => l.id), entity: 'purchase', entityId: po.id, summary: `Réception de ${lots.length} lot(s) : ${from} → ${po.status}`, before: from, after: po.status }
  },
  'shipping.setFee': (db, _ctx, i) => { const g = oneOf(i.gov, 'gov', governorates.map((x) => x.id)); const fee = int(i.fee, 'fee', 0, 100_000); const before = db.settings.fees[g]; db.settings.fees[g] = fee; return { entity: 'shipping', entityId: g, summary: `Frais ${before} → ${fee} millimes`, before, after: fee } },
  'settings.save': (db, _ctx, i) => {
    if (i.onlinePaymentsEnabled === true) fail('conflict', 'Le paiement en ligne ne peut pas être activé : aucun prestataire validé')
    const before = snap(db.settings); db.settings.freeShippingFrom = int(i.freeShippingFrom, 'freeShippingFrom', 0, 10_000_000); db.settings.codEnabled = i.codEnabled === true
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
    const u = must(db.users.find((x) => x.id === i.id), 'Utilisateur'); const role = oneOf(i.role, 'role', ['super_admin', 'admin', 'catalog_manager', 'order_manager', 'commercial_manager', 'purchasing_manager'] as readonly Role[])
    if (u.id === ctx.user.id) fail('conflict', 'Vous ne pouvez pas modifier votre propre rôle')
    if (u.role === 'super_admin' && role !== 'super_admin' && u.active && activeSuperAdmins(db) <= 1) fail('conflict', 'Il doit rester au moins un Super Admin actif')
    const before = u.role; u.role = role; return { entity: 'user', entityId: u.id, summary: `Rôle ${before} → ${role}`, before, after: role }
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

/* ---------- Lectures ---------- */
/** Vue du DB autorisée pour l'utilisateur. Modèle de revente : plus d'isolation par vendeur ; les droits d'accès sont portés par les permissions des sections. */
export function visible(db: DB, user?: Ctx['user']): DB { void user; return db }

/* ---------- Calculs : marges, valeur de stock, tableau de bord ---------- */
export interface MarginRow { slug: string; qty: number; revenue: number; cost: number; margin: number; pct: number }
const pct1 = (margin: number, revenue: number) => (revenue > 0 ? Math.round((margin * 1000) / revenue) / 10 : 0)
/** Marge brute RÉALISÉE : commandes livrées ET encaissées. Marge = Σ (prix de vente − coût d'achat figé) × quantité. Les coûts de démonstration ne sont pas des coûts réels. */
export function computeMargins(db: DB): { rows: MarginRow[]; totals: Omit<MarginRow, 'slug'>; stockValue: number } {
  const map = new Map<string, MarginRow>()
  for (const o of db.orders) {
    if (o.status !== 'delivered' || o.payment.status !== 'collected') continue
    for (const l of o.lines) { const r = map.get(l.slug) ?? { slug: l.slug, qty: 0, revenue: 0, cost: 0, margin: 0, pct: 0 }; r.qty += l.qty; r.revenue += l.unit * l.qty; r.cost += l.cost * l.qty; map.set(l.slug, r) }
  }
  const rows = [...map.values()].map((r) => ({ ...r, margin: r.revenue - r.cost, pct: pct1(r.revenue - r.cost, r.revenue) })).sort((a, b) => b.margin - a.margin || a.slug.localeCompare(b.slug))
  const t = rows.reduce((a, r) => ({ qty: a.qty + r.qty, revenue: a.revenue + r.revenue, cost: a.cost + r.cost }), { qty: 0, revenue: 0, cost: 0 })
  return { rows, totals: { ...t, margin: t.revenue - t.cost, pct: pct1(t.revenue - t.cost, t.revenue) }, stockValue: db.lots.reduce((a, l) => a + l.qtyRemaining * l.unitCost, 0) }
}
/** Lots non vides dont la DLC est dépassée ou arrive dans `days` jours. */
export const expiringLots = (db: DB, now: string, days = 60): Lot[] => {
  const limit = new Date(Date.parse(now.slice(0, 10)) + days * 864e5).toISOString().slice(0, 10)
  return db.lots.filter((l) => l.qtyRemaining > 0 && l.expiry <= limit).sort((a, b) => a.expiry.localeCompare(b.expiry))
}
export interface Stats { revenue: number; orders: number; byStatus: Record<string, number>; avgBasket: number; pendingSuppliers: number; lowStock: number; pendingReviews: number; openClaims: number; expiringLots: number; openPurchases: number; weekly: { label: string; value: number }[]; top: { slug: string; qty: number; amount: number }[]; margin: number }
export function stats(db: DB, _user?: Ctx['user'], now = '2026-12-12T09:00:00.000Z'): Stats {
  const live = db.orders.filter((o) => o.status !== 'cancelled' && o.status !== 'returned')
  const byStatus: Record<string, number> = {}; for (const o of db.orders) byStatus[o.status] = (byStatus[o.status] ?? 0) + 1
  const end = Date.parse(now); const weekly = Array.from({ length: 8 }, (_, k) => { const to = end - (7 - k) * 7 * 864e5, from = to - 7 * 864e5; return { label: new Date(to).toISOString().slice(5, 10), value: live.filter((o) => { const t = Date.parse(o.createdAt); return t > from && t <= to }).reduce((a, o) => a + orderTotal(o), 0) } })
  const top = new Map<string, { slug: string; qty: number; amount: number }>(); for (const o of live) for (const l of o.lines) { const t = top.get(l.slug) ?? { slug: l.slug, qty: 0, amount: 0 }; t.qty += l.qty; t.amount += l.unit * l.qty; top.set(l.slug, t) }
  return { revenue: live.reduce((a, o) => a + orderTotal(o), 0), orders: db.orders.length, byStatus, avgBasket: live.length ? Math.round(live.reduce((a, o) => a + orderTotal(o), 0) / live.length) : 0, pendingSuppliers: db.suppliers.filter((s) => s.status === 'pending').length, lowStock: db.products.filter((p) => p.status === 'published' && p.stock < 8).length, pendingReviews: db.reviews.filter((r) => r.status === 'pending').length, openClaims: db.claims.filter((c) => c.status === 'open' || c.status === 'in_progress').length, expiringLots: expiringLots(db, now).length, openPurchases: db.purchaseOrders.filter((p) => p.status === 'ordered' || p.status === 'partial').length, weekly, top: [...top.values()].sort((a, b) => b.amount - a.amount).slice(0, 5), margin: computeMargins(db).totals.margin }
}
/** Traductions : clés manquantes (vides) ou probablement non traduites (identiques au français) pour la langue arabe, overrides inclus. */
export function translationGaps(db: DB): { key: string; fr: string; ar: string; issue: 'missing' | 'same' }[] {
  const out: { key: string; fr: string; ar: string; issue: 'missing' | 'same' }[] = []
  for (const key of Object.keys(dict.fr)) { const fr = db.translations.fr[key] ?? dict.fr[key]; const ar = db.translations.ar[key] ?? dict.ar[key] ?? ''; if (!ar.trim()) out.push({ key, fr, ar, issue: 'missing' }); else if (ar === fr && /[A-Za-zÀ-ÿ]{4,}/.test(fr)) out.push({ key, fr, ar, issue: 'same' }) }
  return out
}
