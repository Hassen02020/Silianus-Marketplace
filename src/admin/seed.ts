// Jeu de données de DÉMONSTRATION du back-office : déterministe, fictif, dérivé des produits de la boutique.
// Aucune donnée réelle : comptes en @example.invalid, clients « démo », avis « démo », fournisseurs « exemple », lots « DEMO ».
// Coûts d'achat de DÉMONSTRATION : hypothèse unique et visible (60 % du prix de vente du format par défaut), à remplacer par les coûts réels des bons d'achat.
import { products as shop, governorates, categories as shopCategories, producers } from '../data.ts'
import { dict } from '../i18n.ts'
import type { ACategory, AProduct, Customer, DB, Lot, Order, OrderLine, OrderStatus, PurchaseOrder, Review, StockMovement, Supplier } from './types.ts'

export const TODAY = '2026-12-12T09:00:00.000Z'
const day = (ago: number, h = 10) => new Date(Date.UTC(2026, 11, 12 - ago, h, 0, 0)).toISOString()
let s = 20261212
const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]
const m = (tnd: number) => Math.round(tnd * 1000)
const plusDays = (n: number) => new Date(Date.UTC(2026, 11, 12 + n)).toISOString().slice(0, 10)
/** Hypothèse de démonstration : coût d'achat = 60 % du prix de vente (arrondi à 10 millimes). Ce n'est PAS un coût réel. */
const demoCost = (price: number) => Math.round((price * 0.6) / 10) * 10

export function seedDB(): DB {
  s = 20261212
  const settings: DB['settings'] = { storeName: 'SILIANUS (démo)', currency: 'TND', freeShippingFrom: m(150), codEnabled: true, onlinePaymentsEnabled: false, fees: Object.fromEntries(governorates.map((g) => [g.id, m(g.fee)])) }
  const categories: ACategory[] = shopCategories.map((id, i) => ({ id, nameFr: dict.fr['c_' + id], nameAr: dict.ar['c_' + id], active: true, order: i + 1 }))
  const suppliers: Supplier[] = [
    { id: 'a', name: producers.a.name.fr, area: 'siliana', status: 'approved', appliedOn: day(120), docs: ['producer_card', 'raw_material', 'sanitary'].map((k) => ({ kind: k as 'sanitary', provided: true })) },
    { id: 'b', name: producers.b.name.fr, area: 'siliana', status: 'approved', appliedOn: day(110), docs: ['producer_card', 'local_attestation', 'sanitary'].map((k) => ({ kind: k as 'sanitary', provided: true })) },
    { id: 'c', name: producers.c.name.fr, area: 'siliana', status: 'approved', appliedOn: day(95), docs: ['producer_card', 'raw_material', 'sanitary'].map((k) => ({ kind: k as 'sanitary', provided: true })) },
    { id: 'd', name: 'Fournisseur exemple D (qualification en cours)', area: 'kef', status: 'pending', appliedOn: day(6), docs: [{ kind: 'producer_card', provided: true }, { kind: 'raw_material', provided: true }, { kind: 'sanitary', provided: false }] },
    { id: 'e', name: 'Fournisseur exemple E (refusé)', area: 'tozeur', status: 'rejected', appliedOn: day(40), docs: [{ kind: 'producer_card', provided: false }, { kind: 'sanitary', provided: false }], reviewNote: 'Justificatifs absents (données de démonstration).', reviewedBy: 'u-purchasing', reviewedOn: day(30) },
  ]
  const prods: AProduct[] = shop.map((p) => ({
    slug: p.slug, supplierId: p.producer, category: p.cat, nameFr: p.name.fr, nameAr: p.name.ar,
    status: p.slug === 'hlow-exemple' ? 'draft' : p.slug === 'miel-exemple-brut' ? 'pending_review' : 'published', stock: p.stock,
    formats: p.formats.map((f) => ({ id: f.id, labelFr: f.label.fr, labelAr: f.label.ar, price: m(f.price) })), origin: JSON.parse(JSON.stringify(p.origin)), updatedAt: day(15),
  }))
  const customers: Customer[] = Array.from({ length: 18 }, (_, i) => ({ id: `c${String(i + 1).padStart(2, '0')}`, name: `Client démo ${String(i + 1).padStart(2, '0')}`, phone: `${pick(['2', '4', '5', '9'])}${String(Math.floor(rnd() * 1e7)).padStart(7, '0')}`, governorate: governorates[i % governorates.length].id, createdAt: day(60 + i) }))
  const sellable = prods.filter((p) => p.status === 'published' && p.stock > 0)
  const orders: Order[] = []; const movements: StockMovement[] = []; let mv = 0
  for (let i = 0; i < 36; i++) {
    const age = Math.round(52 - i * 1.4); const cust = pick(customers); const lines: OrderLine[] = []
    for (const p of [...new Set([pick(sellable), ...(rnd() > 0.5 ? [pick(sellable)] : []), ...(rnd() > 0.8 ? [pick(sellable)] : [])])]) {
      const f = pick(p.formats); lines.push({ slug: p.slug, fmtId: f.id, qty: 1 + Math.floor(rnd() * 2), unit: f.price, cost: demoCost(f.price) })
    }
    const sub = lines.reduce((a, l) => a + l.unit * l.qty, 0); const discount = rnd() > 0.75 ? Math.round(sub * 0.1) : 0
    const status: OrderStatus = i >= 34 ? 'new' : i >= 32 ? pick<OrderStatus>(['confirmed', 'preparing']) : i >= 29 ? pick<OrderStatus>(['preparing', 'shipped']) : rnd() > 0.88 ? 'cancelled' : rnd() > 0.92 ? 'returned' : 'delivered'
    const fee = settings.fees[cust.governorate]; const shipping = sub - discount >= settings.freeShippingFrom ? 0 : fee
    const id = `CMD-${String(1001 + i)}`; const at = day(Math.max(age, 0), 8 + (i % 9))
    const path: OrderStatus[] = ['new', 'confirmed', 'preparing', 'shipped', 'delivered']; const hist: Order['history'] = [{ at, by: 'system', from: null, to: 'new' }]
    if (status === 'cancelled') hist.push({ at: day(age - 1 < 0 ? 0 : age - 1), by: 'u-orders', from: 'new', to: 'cancelled' })
    else for (let k = 1; k <= path.indexOf(status === 'returned' ? 'delivered' : status); k++) hist.push({ at: day(Math.max(age - k, 0), 9 + k), by: 'u-orders', from: path[k - 1], to: path[k] })
    if (status === 'returned') hist.push({ at: day(Math.max(age - 6, 0)), by: 'u-orders', from: 'delivered', to: 'returned' })
    orders.push({ id, createdAt: at, customerId: cust.id, governorate: cust.governorate, lines, discount, shipping, status, payment: { method: 'cod', status: status === 'delivered' ? 'collected' : status === 'returned' ? 'refunded' : 'pending' }, history: hist })
    for (const l of lines) { movements.push({ id: `mv${++mv}`, slug: l.slug, delta: -l.qty, reason: 'order', orderId: id, by: 'system', at }); if (status === 'cancelled') movements.push({ id: `mv${++mv}`, slug: l.slug, delta: l.qty, reason: 'cancel', orderId: id, by: 'u-orders', at: day(Math.max(age - 1, 0)) }); if (status === 'returned') movements.push({ id: `mv${++mv}`, slug: l.slug, delta: l.qty, reason: 'return', orderId: id, by: 'u-orders', at: day(Math.max(age - 6, 0)) }) }
  }
  // Lots de démonstration : le stock initial de chaque produit est réparti en 1 ou 2 lots (DLC distinctes) ; la consommation nette des commandes est imputée FEFO.
  const lots: Lot[] = []; const purchaseOrders: PurchaseOrder[] = []; let lt = 0
  const poOfSupplier: Record<string, string> = { a: 'po1', b: 'po2', c: 'po3' }
  prods.forEach((p, pi) => {
    const net = movements.filter((x) => x.slug === p.slug).reduce((a, x) => a + x.delta, 0); const q0 = p.stock - net; if (q0 <= 0) return
    const def = shop[pi].formats.find((f) => f.id === shop[pi].def) ?? shop[pi].formats[0]; const unitCost = demoCost(m(def.price))
    const q1 = q0 >= 12 ? Math.floor(q0 / 2) : q0; const q2 = q0 - q1; const consumed = q0 - p.stock
    const l1: Lot = { id: `lot${++lt}`, lotNo: `DEMO-${pi + 1}-A`, slug: p.slug, supplierId: p.supplierId, receivedOn: plusDays(-70), expiry: plusDays(pi === 2 ? 45 : 150 + pi * 17), qtyReceived: q1, qtyRemaining: Math.max(0, q1 - consumed), unitCost }
    lots.push(l1); movements.unshift({ id: `mv${++mv}`, slug: p.slug, delta: q1, reason: 'initial', lotId: l1.id, by: 'system', at: day(70), note: `lot ${l1.lotNo}` })
    if (q2 > 0) {
      const poId = poOfSupplier[p.supplierId]
      const l2: Lot = { id: `lot${++lt}`, lotNo: `DEMO-${pi + 1}-B`, slug: p.slug, supplierId: p.supplierId, poId, receivedOn: plusDays(-35), expiry: plusDays(300 + pi * 13), qtyReceived: q2, qtyRemaining: q2 - Math.max(0, consumed - q1), unitCost }
      lots.push(l2); movements.unshift({ id: `mv${++mv}`, slug: p.slug, delta: q2, reason: poId ? 'receipt' : 'initial', lotId: l2.id, by: 'u-purchasing', at: day(35), note: poId ? `${poId} · lot ${l2.lotNo}` : `lot ${l2.lotNo}` })
    }
  })
  for (const [sid, poId] of Object.entries(poOfSupplier)) {
    const own = lots.filter((l) => l.poId === poId); if (!own.length) continue
    purchaseOrders.push({ id: poId, supplierId: sid, status: 'received', createdAt: day(40), createdBy: 'u-purchasing', orderedOn: day(38), lines: own.map((l) => ({ slug: l.slug, qty: l.qtyReceived, unitCost: l.unitCost, received: l.qtyReceived })), note: 'Bon d’achat de démonstration.' })
  }
  const firstOf = (sid: string) => prods.find((p) => p.supplierId === sid && p.status === 'published')
  const pa = firstOf('a'), pb = firstOf('b')
  if (pa) purchaseOrders.push({ id: 'po4', supplierId: 'a', status: 'ordered', createdAt: day(5), createdBy: 'u-purchasing', orderedOn: day(4), lines: [{ slug: pa.slug, qty: 20, unitCost: lots.find((l) => l.slug === pa.slug)?.unitCost ?? demoCost(pa.formats[0].price), received: 0 }], note: 'Commande de démonstration en attente de réception.' })
  if (pb) purchaseOrders.push({ id: 'po5', supplierId: 'b', status: 'draft', createdAt: day(1), createdBy: 'u-purchasing', lines: [{ slug: pb.slug, qty: 10, unitCost: lots.find((l) => l.slug === pb.slug)?.unitCost ?? demoCost(pb.formats[0].price), received: 0 }] })
  const used = (code: string) => (code === 'DEMO10' ? orders.filter((o) => o.discount > 0).length : 0)
  const reviews: Review[] = ['Emballage soigné (avis de démonstration).', 'Livraison rapide (avis de démonstration).', 'Produit conforme à la description (démonstration).', 'Texte à modérer <b>exemple</b> (démonstration).', 'Très bon rapport qualité/prix (démonstration).', 'Je n’ai pas reçu ma commande (démonstration).', 'Parfait (démonstration).', 'Merci (démonstration).']
    .map((text, i) => ({ id: `r${i + 1}`, slug: prods[i % prods.length].slug, author: `Client démo ${String(i + 1).padStart(2, '0')}`, text, status: i < 3 ? 'approved' : i === 5 ? 'rejected' : 'pending', at: day(30 - i * 3) }))
  const T = (k: string) => ({ fr: dict.fr[k], ar: dict.ar[k] })
  return {
    version: 2, seq: 1000, settings, reviews, categories, suppliers, purchaseOrders, lots, products: prods, customers, orders, stockMovements: movements, translations: { fr: {}, ar: {} },
    users: [
      { id: 'u-super', name: 'Compte démo · Super Admin', email: 'super@example.invalid', role: 'super_admin', active: true },
      { id: 'u-admin', name: 'Compte démo · Administrateur', email: 'admin@example.invalid', role: 'admin', active: true },
      { id: 'u-catalog', name: 'Compte démo · Gestionnaire catalogue', email: 'catalogue@example.invalid', role: 'catalog_manager', active: true },
      { id: 'u-orders', name: 'Compte démo · Gestionnaire commandes', email: 'commandes@example.invalid', role: 'order_manager', active: true },
      { id: 'u-commercial', name: 'Compte démo · Gestionnaire commercial', email: 'commercial@example.invalid', role: 'commercial_manager', active: true },
      { id: 'u-purchasing', name: 'Compte démo · Acheteur', email: 'acheteur@example.invalid', role: 'purchasing_manager', active: true },
    ],
    coupons: [
      { code: 'DEMO10', type: 'percent', value: 10, minSubtotal: 0, validFrom: '2026-01-01', validTo: '2027-12-31', usageLimit: 1000, used: used('DEMO10'), active: true },
      { code: 'ETE5', type: 'fixed', value: 5000, minSubtotal: m(50), validFrom: '2026-06-01', validTo: '2026-08-31', usageLimit: 200, used: 0, active: false },
    ],
    campaigns: [{ id: 'cp1', name: 'Soldes d’hiver (démo)', percent: 10, categories: ['miel', 'huile'], from: '2026-12-20', to: '2027-01-10', active: false }],
    claims: [
      { id: 'rc1', orderId: orders[30].id, customerId: orders[30].customerId, subject: 'Colis endommagé (démo)', status: 'open', at: day(3) },
      { id: 'rc2', orderId: orders[25].id, customerId: orders[25].customerId, subject: 'Produit manquant (démo)', status: 'in_progress', at: day(6) },
      { id: 'rc3', orderId: orders[10].id, customerId: orders[10].customerId, subject: 'Retard de livraison (démo)', status: 'resolved', reply: 'Remboursement des frais de livraison (démo).', at: day(25) },
    ],
    content: [
      { key: 'home.hero.title', ...T('hero_h'), status: 'published', updatedAt: day(20) },
      { key: 'home.hero.subtitle', ...T('hero_p'), status: 'published', updatedAt: day(20) },
      { key: 'home.story.title', ...T('story_h'), status: 'published', updatedAt: day(20) },
    ],
    audit: [{ id: 'a1', at: TODAY, actorId: 'system', actorName: 'Système', role: 'super_admin', action: 'system.seed', entity: 'db', entityId: '-', outcome: 'ok', summary: 'Jeu de données de démonstration initialisé' }],
  }
}
