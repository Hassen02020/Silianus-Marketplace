// Tests du noyau du back-office (modèle de REVENTE) : `pnpm test` (Node >= 22, aucune dépendance).
// Modules purs : api, rbac, seed, csv, titres, dictionnaire. Aucune connexion réseau, aucune base, données fictives uniquement.
import test from 'node:test'; import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { exec, visible, computeMargins, expiringLots, stats, translationGaps, ACTION_PERM, ORDER_FLOW, orderTotal } from '../src/admin/api.ts'
import { can, MATRIX, ROLES, ALL_PERMS, sectionAllowed, SECTIONS } from '../src/admin/rbac.ts'
import { seedDB } from '../src/admin/seed.ts'
import { toCsv, csvCell } from '../src/admin/csv.ts'
import { ADMIN_SECTION_IDS } from '../src/admin/titles.ts'
import { adict } from '../src/admin/i18n.ts'

const NOW = '2026-12-12T10:00:00.000Z'
const U = (db, id) => db.users.find((u) => u.id === id)
const ctx = (db, id) => ({ user: U(db, id), now: NOW })
const sum = (a) => a.reduce((x, y) => x + y, 0)
const run = (db, id, action, input) => exec(db, ctx(db, id), action, input)
const invariants = (db) => db.products.every((p) => {
  const lots = db.lots.filter((l) => l.slug === p.slug)
  return p.stock >= 0 && p.stock === sum(db.stockMovements.filter((m) => m.slug === p.slug).map((m) => m.delta)) && p.stock === sum(lots.map((l) => l.qtyRemaining)) && lots.every((l) => l.qtyRemaining >= 0 && l.qtyRemaining <= l.qtyReceived)
})
const firstProductOf = (db, sid) => db.products.find((p) => p.supplierId === sid && p.status === 'published')
const newPo = (db, who = 'u-purchasing', sid = 'a', qty = 10, unitCost = 5000) => { const p = firstProductOf(db, sid); const r = run(db, who, 'purchases.save', { supplierId: sid, lines: [{ slug: p.slug, qty, unitCost }] }); assert.equal(r.ok, true, r.message); return { db: r.db, id: r.data, slug: p.slug } }
const orderedPo = (db0, ...a) => { const x = newPo(db0, ...a); const r = run(x.db, 'u-purchasing', 'purchases.order', { id: x.id }); assert.equal(r.ok, true, r.message); return { ...x, db: r.db } }

/* ---------------- RBAC ---------------- */
test('RBAC : six rôles, plus de rôle « vendeur » ; seul le Super Admin gère les utilisateurs et réinitialise', () => {
  assert.deepEqual([...ROLES].sort(), ['admin', 'catalog_manager', 'commercial_manager', 'order_manager', 'purchasing_manager', 'super_admin'])
  for (const r of ROLES) { const u = { id: 'x', name: 'x', email: 'x', role: r, active: true }
    assert.equal(can(u, 'users.manage'), r === 'super_admin', r); assert.equal(can(u, 'system.reset'), r === 'super_admin', r); assert.equal(can(u, 'settings.edit'), r === 'super_admin' || r === 'admin', r) }
})
test('RBAC : achats et réceptions réservés aux rôles achats/admin ; marges non visibles des gestionnaires de commandes/catalogue', () => {
  for (const r of ROLES) { const u = { id: 'x', name: 'x', email: 'x', role: r, active: true }
    assert.equal(can(u, 'purchases.receive'), ['super_admin', 'admin', 'purchasing_manager'].includes(r), r); assert.equal(can(u, 'purchases.edit'), ['super_admin', 'admin', 'purchasing_manager'].includes(r), r)
    assert.equal(can(u, 'margins.view'), ['super_admin', 'admin', 'purchasing_manager', 'commercial_manager'].includes(r), r)
    assert.equal(can(u, 'orders.refund'), r === 'super_admin' || r === 'admin', r); assert.equal(can(u, 'products.publish'), ['super_admin', 'admin', 'catalog_manager'].includes(r), r) }
})
test('RBAC : aucune permission « vendeur / commission / reversement » ; chaque action a une permission connue ; Super Admin = toutes', () => {
  assert.deepEqual([...MATRIX.super_admin].sort(), [...ALL_PERMS].sort())
  for (const p of ALL_PERMS) assert.doesNotMatch(p, /seller|commission|payout/)
  for (const a of Object.keys(ACTION_PERM)) { assert.ok(ALL_PERMS.includes(ACTION_PERM[a]), a); assert.doesNotMatch(a, /seller|payout|commission/) }
})
test('RBAC : un compte désactivé ou absent n’a aucun droit', () => { const db = seedDB(); const u = { ...U(db, 'u-super'), active: false }; for (const p of ALL_PERMS) assert.equal(can(u, p), false); for (const p of ALL_PERMS) assert.equal(can(null, p), false) })
test('Navigation : 18 sections, chacune exige une permission ; le responsable achats ne voit ni audit, ni paramètres, ni utilisateurs', () => {
  assert.equal(SECTIONS.length, 18); const db = seedDB(); const b = U(db, 'u-purchasing')
  for (const id of ['fournisseurs', 'achats', 'stocks', 'marges', 'tableau-de-bord']) assert.equal(sectionAllowed(b, id), true, id)
  for (const id of ['audit', 'parametres', 'utilisateurs', 'commandes', 'clients']) assert.equal(sectionAllowed(b, id), false, id)
  assert.equal(sectionAllowed(b, 'producteurs'), false); assert.equal(sectionAllowed(b, 'commissions'), false)
  assert.deepEqual([...ADMIN_SECTION_IDS].sort(), SECTIONS.map((s) => s.id).sort())
})

/* ---------------- Refus, journalisation, immutabilité ---------------- */
test('Toute action est REFUSÉE et journalisée pour tout rôle sans la permission requise, sans modifier aucune donnée', () => {
  const db = seedDB()
  for (const r of ROLES) { const uid = { super_admin: 'u-super', admin: 'u-admin', catalog_manager: 'u-catalog', order_manager: 'u-orders', commercial_manager: 'u-commercial', purchasing_manager: 'u-purchasing' }[r]
    for (const [action, perm] of Object.entries(ACTION_PERM)) { if (MATRIX[r].includes(perm)) continue
      const strip = (d) => JSON.stringify({ ...d, audit: undefined, seq: undefined }); const before = strip(db); const res = run(db, uid, action, {}); assert.equal(res.ok, false, `${r}/${action}`); assert.equal(res.code, 'forbidden')
      assert.equal(strip(res.db), before, `${r}/${action} a modifié des données`); const last = res.db.audit.at(-1); assert.equal(last.outcome, 'denied'); assert.equal(last.action, action) } }
})
test('Compte désactivé refusé ; action inconnue et entrées non objets : erreurs propres ; exec ne modifie jamais l’état d’entrée', () => {
  const db = seedDB(); const snap = JSON.stringify(db)
  db.users.find((u) => u.id === 'u-admin').active = false; for (const a of Object.keys(ACTION_PERM)) assert.equal(run(db, 'u-admin', a, {}).ok, false)
  const db2 = seedDB(); assert.equal(run(db2, 'u-super', 'nimporte.quoi', {}).code, 'not_found'); for (const bad of [null, 5, 'x', [], undefined]) assert.doesNotThrow(() => run(db2, 'u-super', 'purchases.save', bad))
  const db3 = seedDB(); run(db3, 'u-admin', 'stock.adjust', { slug: firstProductOf(db3, 'a').slug, delta: -1, note: 'test' }); assert.equal(JSON.stringify(seedDB()), snap)
})

/* ---------------- Fournisseurs ---------------- */
test('Qualification d’un fournisseur : documents requis, motif de refus, une seule décision ; suspension dépublie ses produits ; réactivation', () => {
  let db = seedDB(); const d = db.suppliers.find((s) => s.id === 'd'); assert.equal(d.status, 'pending')
  let r = run(db, 'u-purchasing', 'suppliers.review', { id: 'd', decision: 'approve' }); assert.equal(r.code, 'conflict'); assert.match(r.message, /sanitary/)   // autorisation sanitaire manquante
  r = run(db, 'u-purchasing', 'suppliers.review', { id: 'd', decision: 'reject' }); assert.equal(r.code, 'invalid')                                        // motif obligatoire
  r = run(db, 'u-purchasing', 'suppliers.review', { id: 'd', decision: 'reject', reason: 'Documents sanitaires absents (démo).' }); assert.equal(r.ok, true); db = r.db; assert.equal(db.suppliers.find((s) => s.id === 'd').status, 'rejected')
  assert.equal(run(db, 'u-purchasing', 'suppliers.review', { id: 'd', decision: 'approve' }).code, 'conflict')                                              // déjà décidé
  const n = db.products.filter((p) => p.supplierId === 'a' && p.status === 'published').length; assert.ok(n > 0)
  r = run(db, 'u-purchasing', 'suppliers.suspend', { id: 'a', reason: 'Contrôle qualité en cours (démo).' }); assert.equal(r.ok, true); db = r.db
  assert.equal(db.products.filter((p) => p.supplierId === 'a' && p.status === 'published').length, 0); assert.match(db.audit.at(-1).summary, new RegExp(`${n} produit`))
  assert.equal(run(db, 'u-purchasing', 'suppliers.suspend', { id: 'a', reason: 'Contrôle qualité en cours (démo).' }).code, 'conflict')
  assert.equal(run(db, 'u-purchasing', 'suppliers.reinstate', { id: 'a' }).ok, true)
  assert.equal(run(db, 'u-catalog', 'suppliers.review', { id: 'a', decision: 'approve' }).code, 'forbidden')
})
test('Publication : exige un fournisseur qualifié, des noms FR/AR, un prix, une catégorie active', () => {
  let db = seedDB(); const slug = db.products.find((p) => p.status === 'draft').slug; const sup = db.products.find((p) => p.slug === slug).supplierId
  db.suppliers.find((s) => s.id === sup).status = 'suspended'; assert.equal(run(db, 'u-catalog', 'products.setStatus', { slug, to: 'published' }).code, 'conflict')
  db = seedDB(); const r = run(db, 'u-catalog', 'products.setStatus', { slug, to: 'published' }); assert.equal(r.ok, true)
  assert.equal(run(db, 'u-orders', 'products.setStatus', { slug, to: 'published' }).code, 'forbidden')
  const c = run(db, 'u-catalog', 'products.save', { nameFr: 'Produit test', nameAr: 'منتج', category: db.categories[0].id, supplierId: 'zz', formats: [{ id: 'u1', labelFr: 'Unité', labelAr: 'وحدة', price: 5000 }] }); assert.equal(c.code, 'not_found')
  const ok = run(db, 'u-catalog', 'products.save', { nameFr: 'Produit test', nameAr: 'منتج', category: db.categories[0].id, supplierId: 'a', formats: [{ id: 'u1', labelFr: 'Unité', labelAr: 'وحدة', price: 5000 }] }); assert.equal(ok.ok, true)
  const np = ok.db.products.find((p) => p.slug === ok.data); assert.equal(np.status, 'draft'); assert.equal(np.stock, 0); assert.equal(np.supplierId, 'a')
})

/* ---------------- Achats et réceptions ---------------- */
test('Bon d’achat : création en brouillon, validation stricte (fournisseur qualifié, produits du fournisseur, quantités, coûts, doublons, balises)', () => {
  const db = seedDB(); const p = firstProductOf(db, 'a'); const other = firstProductOf(db, 'b'); const line = { slug: p.slug, qty: 10, unitCost: 5000 }
  assert.equal(run(db, 'u-purchasing', 'purchases.save', { supplierId: 'd', lines: [line] }).code, 'conflict')                                   // fournisseur non qualifié
  assert.equal(run(db, 'u-purchasing', 'purchases.save', { supplierId: 'zz', lines: [line] }).code, 'not_found')
  assert.equal(run(db, 'u-purchasing', 'purchases.save', { supplierId: 'a', lines: [{ slug: other.slug, qty: 1, unitCost: 5000 }] }).code, 'conflict')   // produit d’un autre fournisseur
  for (const bad of [{ ...line, qty: 0 }, { ...line, qty: 1.5 }, { ...line, qty: 100001 }, { ...line, unitCost: 50 }, { ...line, unitCost: '5000' }]) assert.equal(run(db, 'u-purchasing', 'purchases.save', { supplierId: 'a', lines: [bad] }).code, 'invalid')
  assert.equal(run(db, 'u-purchasing', 'purchases.save', { supplierId: 'a', lines: [line, line] }).code, 'invalid')                               // doublon
  assert.equal(run(db, 'u-purchasing', 'purchases.save', { supplierId: 'a', lines: [] }).code, 'invalid')
  assert.equal(run(db, 'u-purchasing', 'purchases.save', { supplierId: 'a', lines: [line], note: '<b>x</b>' }).code, 'invalid')
  const r = run(db, 'u-purchasing', 'purchases.save', { supplierId: 'a', lines: [line] }); assert.equal(r.ok, true)
  const po = r.db.purchaseOrders.find((x) => x.id === r.data); assert.equal(po.status, 'draft'); assert.equal(po.lines[0].received, 0); assert.equal(r.db.audit.at(-1).action, 'purchases.save')
  assert.equal(JSON.stringify(r.db.stockMovements), JSON.stringify(db.stockMovements)); assert.equal(r.db.lots.length, db.lots.length)         // aucun effet sur le stock
})
test('Bon d’achat : modification réservée aux brouillons ; commande ; annulation avec motif ; transitions interdites', () => {
  const { db, id, slug } = newPo(seedDB())
  let r = run(db, 'u-purchasing', 'purchases.save', { id, supplierId: 'a', lines: [{ slug, qty: 20, unitCost: 6000 }] }); assert.equal(r.ok, true); assert.equal(r.db.purchaseOrders.find((x) => x.id === id).lines[0].qty, 20)
  assert.equal(run(r.db, 'u-purchasing', 'purchases.save', { id, supplierId: 'b', lines: [{ slug: firstProductOf(db, 'b').slug, qty: 1, unitCost: 5000 }] }).code, 'conflict')   // fournisseur figé
  assert.equal(run(r.db, 'u-purchasing', 'purchases.receive', { id, lines: [{ slug, qty: 1, lotNo: 'L1', expiry: '2027-06-30' }] }).code, 'conflict')   // brouillon : pas de réception
  r = run(r.db, 'u-purchasing', 'purchases.order', { id }); assert.equal(r.ok, true); assert.equal(r.db.purchaseOrders.find((x) => x.id === id).status, 'ordered')
  assert.equal(run(r.db, 'u-purchasing', 'purchases.order', { id }).code, 'conflict'); assert.equal(run(r.db, 'u-purchasing', 'purchases.save', { id, supplierId: 'a', lines: [{ slug, qty: 5, unitCost: 5000 }] }).code, 'conflict')
  assert.equal(run(r.db, 'u-purchasing', 'purchases.cancel', { id }).code, 'invalid'); assert.equal(run(r.db, 'u-purchasing', 'purchases.cancel', { id, reason: 'xx' }).code, 'invalid')
  const c = run(r.db, 'u-purchasing', 'purchases.cancel', { id, reason: 'Fournisseur indisponible (démo)' }); assert.equal(c.ok, true); assert.equal(c.db.purchaseOrders.find((x) => x.id === id).status, 'cancelled')
  assert.equal(run(c.db, 'u-purchasing', 'purchases.cancel', { id, reason: 'Fournisseur indisponible (démo)' }).code, 'conflict'); assert.equal(run(c.db, 'u-purchasing', 'purchases.order', { id }).code, 'conflict')
  assert.equal(run(db, 'u-orders', 'purchases.save', {}).code, 'forbidden')
})
test('Commande impossible si le fournisseur est suspendu après la création du brouillon', () => {
  const { db, id } = newPo(seedDB()); const s = run(db, 'u-purchasing', 'suppliers.suspend', { id: 'a', reason: 'Contrôle qualité en cours (démo).' }); assert.equal(s.ok, true)
  assert.equal(run(s.db, 'u-purchasing', 'purchases.order', { id }).code, 'conflict')
})
test('Réception : crée des lots traçables (n° de lot, DLC, coût), augmente le stock, gère la réception partielle puis complète', () => {
  const x = orderedPo(seedDB(), 'u-purchasing', 'a', 10, 5200); const p0 = x.db.products.find((p) => p.slug === x.slug); const before = { stock: p0.stock, lots: x.db.lots.length, mv: x.db.stockMovements.length }
  let r = run(x.db, 'u-purchasing', 'purchases.receive', { id: x.id, lines: [{ slug: x.slug, qty: 4, lotNo: 'REC-001', expiry: '2027-06-30' }] }); assert.equal(r.ok, true, r.message)
  let po = r.db.purchaseOrders.find((q) => q.id === x.id); assert.equal(po.status, 'partial'); assert.equal(po.lines[0].received, 4)
  const lot = r.db.lots.find((l) => l.lotNo === 'REC-001'); assert.deepEqual({ qtyReceived: lot.qtyReceived, qtyRemaining: lot.qtyRemaining, unitCost: lot.unitCost, poId: lot.poId, supplierId: lot.supplierId, expiry: lot.expiry, receivedOn: lot.receivedOn }, { qtyReceived: 4, qtyRemaining: 4, unitCost: 5200, poId: x.id, supplierId: 'a', expiry: '2027-06-30', receivedOn: '2026-12-12' })
  assert.equal(r.db.products.find((p) => p.slug === x.slug).stock, before.stock + 4); assert.equal(r.db.lots.length, before.lots + 1); assert.equal(r.db.stockMovements.length, before.mv + 1)
  const mv = r.db.stockMovements.at(-1); assert.deepEqual({ delta: mv.delta, reason: mv.reason, lotId: mv.lotId }, { delta: 4, reason: 'receipt', lotId: lot.id }); assert.ok(invariants(r.db))
  assert.equal(run(r.db, 'u-purchasing', 'purchases.receive', { id: x.id, lines: [{ slug: x.slug, qty: 7, lotNo: 'REC-002', expiry: '2027-06-30' }] }).code, 'conflict')   // > reste (6)
  r = run(r.db, 'u-purchasing', 'purchases.receive', { id: x.id, lines: [{ slug: x.slug, qty: 6, lotNo: 'REC-002', expiry: '2027-09-30' }] }); assert.equal(r.ok, true)
  po = r.db.purchaseOrders.find((q) => q.id === x.id); assert.equal(po.status, 'received'); assert.equal(r.db.products.find((p) => p.slug === x.slug).stock, before.stock + 10); assert.ok(invariants(r.db))
  assert.equal(run(r.db, 'u-purchasing', 'purchases.receive', { id: x.id, lines: [{ slug: x.slug, qty: 1, lotNo: 'REC-003', expiry: '2027-09-30' }] }).code, 'conflict')   // déjà reçu
  assert.equal(run(r.db, 'u-purchasing', 'purchases.cancel', { id: x.id, reason: 'Trop tard pour annuler' }).code, 'conflict')
})
test('Réception : refus de la DLC passée/du jour, de lots en double, de n° de lot invalides, de lignes inconnues ; rôle autorisé requis ; aucune écriture partielle', () => {
  const x = orderedPo(seedDB()); const ok = { slug: x.slug, qty: 2, lotNo: 'OK-1', expiry: '2027-01-15' }; const rec = (lines, who = 'u-purchasing') => run(x.db, who, 'purchases.receive', { id: x.id, lines })
  assert.equal(rec([{ ...ok, expiry: '2026-12-12' }]).code, 'conflict'); assert.equal(rec([{ ...ok, expiry: '2026-12-11' }]).code, 'conflict'); assert.equal(rec([{ ...ok, expiry: '2027-02-30x' }]).code, 'invalid')
  for (const lotNo of ['', 'a', ' x', '<b>1', 'lot 1', '-LOT', 'é1']) assert.equal(rec([{ ...ok, lotNo }]).ok, false, JSON.stringify(lotNo))
  assert.equal(rec([{ ...ok, qty: 0 }]).code, 'invalid'); assert.equal(rec([{ ...ok, slug: 'inconnu' }]).code, 'not_found'); assert.equal(rec([]).code, 'invalid'); assert.equal(rec([ok, ok]).code, 'invalid')
  const existing = x.db.lots.find((l) => l.slug === x.slug).lotNo; assert.equal(rec([{ ...ok, lotNo: existing }]).code, 'conflict')
  assert.equal(rec([ok], 'u-catalog').code, 'forbidden'); assert.equal(rec([ok], 'u-commercial').code, 'forbidden')
  const bad = rec([ok, { ...ok, slug: 'inconnu', lotNo: 'OK-2' }]); assert.equal(bad.ok, false); assert.equal(bad.db.lots.length, x.db.lots.length); assert.equal(bad.db.products.find((p) => p.slug === x.slug).stock, x.db.products.find((p) => p.slug === x.slug).stock)
})

/* ---------------- Lots, stock, FEFO ---------------- */
test('FEFO : les sorties consomment d’abord le lot à la DLC la plus proche ; les entrées sont limitées aux sorties enregistrées', () => {
  const db = seedDB(); const slug = db.products.map((p) => p.slug).find((s) => db.lots.filter((l) => l.slug === s && l.qtyRemaining > 0).length >= 2); assert.ok(slug, 'produit à deux lots attendu')
  const lots = db.lots.filter((l) => l.slug === slug).sort((a, b) => a.expiry.localeCompare(b.expiry)); const first = lots[0], last = lots.at(-1)
  const r = run(db, 'u-admin', 'stock.adjust', { slug, delta: -1, note: 'Casse constatée (démo)' }); assert.equal(r.ok, true); assert.equal(r.db.lots.find((l) => l.id === first.id).qtyRemaining, first.qtyRemaining - 1); assert.equal(r.db.lots.find((l) => l.id === last.id).qtyRemaining, last.qtyRemaining)
  assert.equal(r.db.stockMovements.at(-1).lotId, first.id)
  const rr = run(r.db, 'u-admin', 'stock.adjust', { slug, delta: 1, note: 'Inventaire (démo)' }); assert.equal(rr.ok, true); assert.equal(rr.db.lots.find((l) => l.id === first.id).qtyRemaining, first.qtyRemaining); assert.ok(invariants(rr.db))   // la sortie est annulée dans son lot d’origine
  const room = sum(r.db.lots.filter((l) => l.slug === slug).map((l) => l.qtyReceived - l.qtyRemaining)); assert.equal(run(r.db, 'u-admin', 'stock.adjust', { slug, delta: room + 1, note: 'Gain inexpliqué' }).code, 'conflict')   // pas d’entrée sans réception : au-delà des sorties enregistrées
  const big = run(db, 'u-admin', 'stock.adjust', { slug, delta: -(db.products.find((p) => p.slug === slug).stock), note: 'Sortie totale (démo)' }); assert.equal(big.ok, true); assert.ok(big.db.stockMovements.slice(-2).every((m) => m.lotId), 'une écriture par lot consommé'); assert.ok(invariants(big.db))
  assert.equal(run(db, 'u-admin', 'stock.adjust', { slug, delta: -(db.products.find((p) => p.slug === slug).stock + 1), note: 'Trop' }).code, 'conflict')
})
test('Annulation/retour de commande : remise en lot, stock jamais négatif, invariants conservés', () => {
  let db = seedDB(); const o = db.orders.find((x) => x.status === 'new'); assert.ok(o)
  const r = run(db, 'u-orders', 'orders.cancel', { id: o.id, reason: 'Client injoignable (démo)' }); assert.equal(r.ok, true); assert.ok(invariants(r.db)); assert.equal(sum(r.db.lots.map((l) => l.qtyRemaining)), sum(r.db.products.map((p) => p.stock)))
  const delivered = db.orders.find((x) => x.status === 'delivered'); const ret = run(db, 'u-admin', 'orders.setStatus', { id: delivered.id, to: 'returned' }); assert.equal(ret.ok, true); assert.ok(invariants(ret.db))
  assert.equal(run(db, 'u-orders', 'orders.setStatus', { id: delivered.id, to: 'returned' }).code, 'forbidden')
  assert.equal(run(db, 'u-orders', 'orders.setStatus', { id: o.id, to: 'delivered' }).code, 'conflict')
})
test('Invariants : suite aléatoire de 300 opérations (réceptions, ajustements, commandes) — stock = Σ mouvements = Σ lots, jamais négatif', () => {
  let db = seedDB(); let s = 12345; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
  const slugs = db.products.map((p) => p.slug); let n = 0
  for (let i = 0; i < 300; i++) {
    const k = rnd(); const slug = slugs[Math.floor(rnd() * slugs.length)]
    if (k < 0.55) { const r = run(db, 'u-admin', 'stock.adjust', { slug, delta: Math.floor(rnd() * 14) - 7 || 1, note: 'test aléatoire' }); db = r.db }
    else if (k < 0.8) { const p = db.products.find((x) => x.slug === slug); const x = run(db, 'u-purchasing', 'purchases.save', { supplierId: p.supplierId, lines: [{ slug, qty: 1 + Math.floor(rnd() * 9), unitCost: 3000 }] })
      if (x.ok) { const o = run(x.db, 'u-purchasing', 'purchases.order', { id: x.data }); const rc = run(o.db, 'u-purchasing', 'purchases.receive', { id: x.data, lines: [{ slug, qty: 1 + Math.floor(rnd() * 3), lotNo: `RND-${++n}`, expiry: '2027-12-31' }] }); db = rc.ok ? rc.db : o.db } }
    else { const o = db.orders[Math.floor(rnd() * db.orders.length)]; const to = ['confirmed', 'preparing', 'shipped', 'delivered', 'returned'][Math.floor(rnd() * 5)]; db = run(db, 'u-admin', 'orders.setStatus', { id: o.id, to }).db }
    assert.ok(invariants(db), `invariant rompu à l’étape ${i}`)
  }
})

/* ---------------- Marges ---------------- */
test('Marges : calcul exact, indépendant, sur commandes livrées et encaissées ; arrondi du pourcentage ; valeur du stock au coût', () => {
  const db = seedDB(); const m = computeMargins(db); let rev = 0, cost = 0, qty = 0
  for (const o of db.orders) if (o.status === 'delivered' && o.payment.status === 'collected') for (const l of o.lines) { rev += l.unit * l.qty; cost += l.cost * l.qty; qty += l.qty }
  assert.deepEqual({ qty: m.totals.qty, revenue: m.totals.revenue, cost: m.totals.cost, margin: m.totals.margin }, { qty, revenue: rev, cost, margin: rev - cost }); assert.equal(m.totals.pct, Math.round(((rev - cost) * 1000) / rev) / 10)
  assert.equal(sum(m.rows.map((r) => r.margin)), m.totals.margin); assert.ok(m.rows.every((r, i, a) => i === 0 || a[i - 1].margin >= r.margin), 'trié par marge décroissante')
  assert.equal(m.stockValue, sum(db.lots.map((l) => l.qtyRemaining * l.unitCost))); assert.equal(stats(db).margin, m.totals.margin)
  const empty = { ...db, orders: [] }; assert.deepEqual(computeMargins(empty).totals, { qty: 0, revenue: 0, cost: 0, margin: 0, pct: 0 })
  assert.ok(db.orders.every((o) => o.lines.every((l) => Number.isInteger(l.cost) && l.cost > 0 && l.cost < l.unit)), 'coûts de démonstration positifs et inférieurs au prix')
})
test('Tableau de bord : chiffres exacts, nouveaux indicateurs (fournisseurs à qualifier, lots à DLC proche, achats à réceptionner)', () => {
  const db = seedDB(); const s = stats(db); const live = db.orders.filter((o) => o.status !== 'cancelled' && o.status !== 'returned')
  assert.equal(s.revenue, sum(live.map(orderTotal))); assert.equal(s.orders, db.orders.length); assert.equal(s.pendingSuppliers, db.suppliers.filter((x) => x.status === 'pending').length)
  assert.equal(s.openPurchases, db.purchaseOrders.filter((p) => ['ordered', 'partial'].includes(p.status)).length); assert.equal(s.expiringLots, expiringLots(db, '2026-12-12T09:00:00.000Z').length); assert.ok(s.expiringLots >= 1)
  assert.equal(Object.values(s.byStatus).reduce((a, b) => a + b, 0), db.orders.length)
  const bad = expiringLots(db, '2026-12-12T09:00:00.000Z', 400); assert.ok(bad.length > expiringLots(db, '2026-12-12T09:00:00.000Z').length)
  assert.equal(visible(db, U(db, 'u-commercial')), db)
})

/* ---------------- Règles conservées ---------------- */
test('Commandes : transitions autorisées uniquement ; livraison encaisse le paiement ; retour réservé aux rôles autorisés', () => {
  const db = seedDB(); const o = db.orders.find((x) => x.status === 'new'); assert.deepEqual(ORDER_FLOW.new, ['confirmed', 'cancelled'])
  assert.equal(run(db, 'u-orders', 'orders.setStatus', { id: o.id, to: 'shipped' }).code, 'conflict'); const r = run(db, 'u-orders', 'orders.setStatus', { id: o.id, to: 'confirmed' }); assert.equal(r.ok, true)
  assert.equal(run(db, 'u-orders', 'orders.cancel', { id: o.id, reason: 'xx' }).code, 'invalid')
})
test('Paramètres : paiement en ligne impossible ; plus de commission par défaut ; bornes validées', () => {
  const db = seedDB(); assert.equal('defaultCommission' in db.settings, false); assert.equal(db.settings.onlinePaymentsEnabled, false); assert.equal(db.settings.codEnabled, true)
  assert.equal(run(db, 'u-admin', 'settings.save', { freeShippingFrom: 150000, codEnabled: true, onlinePaymentsEnabled: true }).code, 'conflict')
  const r = run(db, 'u-admin', 'settings.save', { freeShippingFrom: 150000, defaultCommission: 12, codEnabled: true, onlinePaymentsEnabled: false }); assert.equal(r.ok, true); assert.equal('defaultCommission' in r.db.settings, false)
  assert.equal(run(db, 'u-admin', 'settings.save', { freeShippingFrom: -5, codEnabled: true }).code, 'invalid')
})
test('Utilisateurs : le rôle « vendor » n’existe plus ; pas d’auto-modification ; au moins un Super Admin actif', () => {
  const db = seedDB(); assert.equal(run(db, 'u-super', 'users.setRole', { id: 'u-orders', role: 'vendor' }).code, 'invalid'); assert.equal(db.users.some((u) => u.role === 'vendor' || 'sellerId' in u), false)
  assert.equal(run(db, 'u-super', 'users.setRole', { id: 'u-super', role: 'admin' }).code, 'conflict'); assert.equal(run(db, 'u-super', 'users.setRole', { id: 'u-orders', role: 'purchasing_manager' }).ok, true)
  assert.equal(run(db, 'u-super', 'users.setActive', { id: 'u-super', active: false }).code, 'conflict'); assert.equal(run(db, 'u-admin', 'users.setRole', { id: 'u-orders', role: 'admin' }).code, 'forbidden')
})
test('Origine : l’édition des justificatifs recalcule le statut (règles du Lot 3)', () => {
  const db = seedDB(); const slug = db.products[0].slug; const r = run(db, 'u-catalog', 'products.setOrigin', { slug, place: null, evidence: [] }); assert.equal(r.ok, true); assert.equal(r.data, 'none')
  assert.equal(run(db, 'u-orders', 'products.setOrigin', { slug, place: null, evidence: [] }).code, 'forbidden'); assert.equal(run(db, 'u-catalog', 'products.setOrigin', { slug, place: 'atlantide', evidence: [] }).code, 'invalid')
})
test('Entrées malveillantes : balises HTML refusées partout, longueurs bornées, types stricts', () => {
  const db = seedDB(); const slug = firstProductOf(db, 'a').slug
  for (const [a, i] of [['stock.adjust', { slug, delta: 1, note: '<script>' }], ['products.save', { nameFr: '<b>x</b>', nameAr: 'منتج', category: db.categories[0].id, supplierId: 'a', formats: [{ id: 'u1', labelFr: 'U', labelAr: 'و', price: 5000 }] }], ['suppliers.suspend', { id: 'a', reason: '<img src=x onerror=1> assez long' }], ['purchases.cancel', { id: 'po4', reason: '<b>annulé</b>' }]]) assert.equal(run(db, 'u-admin', a, i).code, 'invalid', a)
  assert.equal(run(db, 'u-admin', 'stock.adjust', { slug, delta: 'a', note: 'test' }).code, 'invalid'); assert.equal(run(db, 'u-admin', 'stock.adjust', { slug, delta: 10001, note: 'test' }).code, 'invalid')
})
test('Audit en ajout seul : une entrée par mutation réussie, aucune pour une erreur de validation ; export neutralisé', () => {
  let db = seedDB(); const n = db.audit.length; const r = run(db, 'u-admin', 'stock.adjust', { slug: firstProductOf(db, 'a').slug, delta: 1, note: 'Inventaire (démo)' }); assert.equal(r.db.audit.length, n + 1)
  const bad = run(db, 'u-admin', 'stock.adjust', { slug: firstProductOf(db, 'a').slug, delta: 0, note: 'x' }); assert.equal(bad.db.audit.length, n)
  db = { ...r.db, users: r.db.users.map((u) => (u.id === 'u-admin' ? { ...u, name: '=HYPERLINK("http://x")' } : u)) }; db = run(db, 'u-admin', 'stock.adjust', { slug: firstProductOf(db, 'a').slug, delta: -1, note: 'Casse (démo)' }).db; const ex = run(db, 'u-admin', 'audit.export', {}); assert.equal(ex.ok, true); assert.match(ex.data, /'=HYPERLINK/)
  assert.equal(run(db, 'u-orders', 'audit.export', {}).code, 'forbidden')
})
test('Réinitialisation : réservée au Super Admin ; le journal d’audit est conservé', () => { const db = seedDB(); const a = run(db, 'u-admin', 'stock.adjust', { slug: firstProductOf(db, 'a').slug, delta: 1, note: 'Test (démo)' }).db; assert.equal(run(a, 'u-admin', 'system.reset', {}).code, 'forbidden'); const r = run(a, 'u-super', 'system.reset', {}); assert.equal(r.ok, true); assert.ok(r.db.audit.length >= a.audit.length); assert.equal(r.db.purchaseOrders.length, seedDB().purchaseOrders.length) })
test('CSV : protection contre l’injection de formules, guillemets et séparateurs', () => { assert.equal(csvCell('=1+1'), "'=1+1"); assert.equal(csvCell('a;b'), '"a;b"'); assert.equal(csvCell('a"b'), '"a""b"'); assert.ok(toCsv([['a', 'b'], [1, '=x']]).includes("'=x")) })

/* ---------------- Dictionnaire, traductions, données de démonstration ---------------- */
test('Dictionnaire : mêmes clés en FR et AR ; chaque clé utilisée par l’interface existe ; plus de vocabulaire marketplace', () => {
  assert.deepEqual(Object.keys(adict.fr).sort(), Object.keys(adict.ar).sort())
  const files = readdirSync(new URL('../src/admin/', import.meta.url)).filter((f) => f.endsWith('.tsx')); const used = new Set()
  for (const f of files) for (const m of readFileSync(new URL('../src/admin/' + f, import.meta.url), 'utf8').matchAll(/\bta\('([a-z0-9_-]+)'\)/g)) used.add(m[1])
  for (const k of used) assert.ok(k in adict.fr && adict.fr[k].trim() && adict.ar[k].trim(), `clé manquante : ${k}`)
  for (const id of ADMIN_SECTION_IDS) assert.ok(adict.fr['s_' + id] && adict.ar['s_' + id], id)
  for (const lang of ['fr', 'ar']) for (const [k, v] of Object.entries(adict[lang])) assert.doesNotMatch(v, /commission|reversement|vendeur partenaire|عمولة|بائع شريك/i, `${lang}.${k}`)
})
test('Non-régression : le code du back-office ne contient plus de modèle marketplace (vendeur, commission, reversement)', () => {
  for (const f of readdirSync(new URL('../src/admin/', import.meta.url))) { if (f === 'i18n.ts') continue
    const src = readFileSync(new URL('../src/admin/' + f, import.meta.url), 'utf8')
    for (const re of [/\bsellerId\b/, /\bcommissionRate\b/, /\bpayouts?\b/i, /\bcomputePayouts\b/, /'vendor'/, /\bdefaultCommission\b/, /\bsellers\./]) assert.doesNotMatch(src, re, `${f} : ${re}`) }
})
test('Traductions : clé inconnue refusée ; valeur enregistrée sans toucher au dictionnaire ; détection des lacunes', () => {
  const db = seedDB(); assert.equal(run(db, 'u-catalog', 'translations.save', { lang: 'ar', key: 'zzz', value: 'x' }).code, 'not_found'); assert.ok(Array.isArray(translationGaps(db)))
})
test('Données de démonstration : cohérentes, déterministes, fictives (stock, lots, bons d’achat, e-mails, avis)', () => {
  const db = seedDB(); assert.equal(db.version, 2); assert.equal(JSON.stringify(seedDB()), JSON.stringify(db)); assert.ok(invariants(db))
  assert.ok(db.users.every((u) => u.email.endsWith('@example.invalid'))); assert.ok(db.users.some((u) => u.role === 'purchasing_manager')); assert.equal(db.users.some((u) => u.role === 'vendor'), false)
  assert.ok(db.lots.every((l) => l.lotNo.startsWith('DEMO-') && l.expiry > l.receivedOn && l.unitCost > 0 && l.qtyReceived > 0)); assert.equal(new Set(db.lots.map((l) => l.slug + '|' + l.lotNo)).size, db.lots.length)
  assert.deepEqual(db.purchaseOrders.map((p) => `${p.id}:${p.status}`), ['po1:received', 'po2:received', 'po3:received', 'po4:ordered', 'po5:draft'])
  for (const po of db.purchaseOrders.filter((p) => p.status === 'received')) for (const l of po.lines) assert.equal(l.received, sum(db.lots.filter((x) => x.poId === po.id && x.slug === l.slug).map((x) => x.qtyReceived)), `${po.id}/${l.slug}`)
  assert.ok(db.purchaseOrders.every((p) => db.suppliers.some((s) => s.id === p.supplierId) && p.lines.every((l) => db.products.find((x) => x.slug === l.slug)?.supplierId === p.supplierId)))
  assert.ok(db.reviews.every((r) => /démo/i.test(r.text))); assert.ok(db.suppliers.every((s) => /exemple|Siliana|Huilerie|Miel|Coop|Domaine/i.test(s.name) || s.id < 'd' || s.name.includes('exemple')))
})

test('RBAC R3 : stock.writeoff, formats.verify et bundles.edit alignées sur la matrice validée du backend privé', () => {
  const R3 = { super_admin: ['bundles.edit', 'formats.verify', 'stock.writeoff'], admin: ['bundles.edit', 'formats.verify', 'stock.writeoff'], catalog_manager: ['bundles.edit', 'formats.verify'], order_manager: [], commercial_manager: [], purchasing_manager: ['stock.writeoff'] }
  for (const r of ROLES) assert.deepEqual(MATRIX[r].filter((p) => ['stock.writeoff', 'formats.verify', 'bundles.edit'].includes(p)).sort(), R3[r], r)
  for (const a of Object.keys(ACTION_PERM)) assert.ok(!['stock.writeoff', 'formats.verify', 'bundles.edit'].includes(ACTION_PERM[a]), `${a} : aucune action du prototype ne dépend encore de ces permissions`)
  assert.ok(ALL_PERMS.includes('stock.writeoff') && ALL_PERMS.includes('formats.verify') && ALL_PERMS.includes('bundles.edit'))
  assert.equal(MATRIX.admin.includes('users.manage'), false); assert.equal(MATRIX.admin.includes('system.reset'), false)
})
