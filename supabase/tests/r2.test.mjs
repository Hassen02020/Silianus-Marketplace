// Tests du lot R2 (fondations) : `cd supabase/tests && pnpm install && pnpm test` (Node >= 22). Base jetable en mémoire, données fictives.
import test from 'node:test'; import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { freshDb, as, anon, USERS } from './helpers.mjs'
import { MATRIX } from '../../src/admin/rbac.ts'

const sup = async (db, code) => (await db.query(`select id from suppliers where code = $1`, [code])).rows[0].id
const prod = async (db, slug) => (await db.query(`select id from products where slug = $1`, [slug])).rows[0].id
const count = async (db, sql, p) => (await db.query(sql, p)).rows[0].c
const FORMATS = (price = 5000) => JSON.stringify([{ code: 'u1', label_fr: 'Unité', label_ar: 'وحدة', price }])

test('Migration et seed fictif : chargement, comptages, aucune donnée réelle', async () => {
  const db = await freshDb()
  assert.equal(await count(db, 'select count(*)::int c from governorates'), 7); assert.equal(await count(db, 'select count(*)::int c from categories'), 10)
  assert.equal(await count(db, 'select count(*)::int c from suppliers'), 5); assert.equal(await count(db, 'select count(*)::int c from products'), 12)
  assert.ok(await count(db, 'select count(*)::int c from product_formats') >= 12); assert.equal(await count(db, 'select count(*)::int c from settings'), 1)
  assert.equal(await count(db, `select count(*)::int c from product_origin_evidence where not is_demo`), 0)
  const sql = readFileSync(new URL('../migrations/20261213000001_r2_fondations.sql', import.meta.url), 'utf8')
  assert.doesNotMatch(sql, /\b(seller|vendor|commission|payout)\w*/i, 'aucun vocabulaire marketplace'); assert.doesNotMatch(sql, /(postgres(ql)?:\/\/|eyJ[A-Za-z0-9_-]{10,}|service_role_key|password\s*[:=])/i, 'aucun secret')
})

test('Parité des droits : role_permissions == MATRIX de src/admin/rbac.ts (hors system.reset)', async () => {
  const db = await freshDb({ seed: false }); const rows = (await db.query('select role::text r, permission p from role_permissions order by 1,2')).rows
  const sql = {}; for (const { r, p } of rows) (sql[r] ??= []).push(p)
  const js = Object.fromEntries(Object.entries(MATRIX).map(([r, ps]) => [r, ps.filter((p) => p !== 'system.reset').sort()]))
  assert.deepEqual(Object.keys(sql).sort(), Object.keys(js).sort()); for (const r of Object.keys(js)) assert.deepEqual(sql[r].sort(), js[r], r)
  assert.equal(Object.keys(js).length, 6); assert.ok(!('vendor' in js))
})

test('Lecture : anonyme limité au catalogue publié sans supplier_id ; personnel selon ses permissions ; compte sans profil = rien', async () => {
  const db = await freshDb(); const a = anon(db)
  const pub = await a.q('select slug from products'); assert.ok(pub.length >= 9 && pub.length < 12, 'brouillons et revue exclus')
  await assert.rejects(a.q('select supplier_id from products')); await assert.rejects(a.q('select * from suppliers')); await assert.rejects(a.q('select * from audit_log')); await assert.rejects(a.q('select * from settings'))
  assert.equal((await a.q('select id from categories')).length, 10)
  assert.equal((await as(db, 'catalog').q('select id from suppliers')).length, 0, 'catalogue : pas de suppliers.view')
  assert.equal((await as(db, 'purchasing').q('select id from suppliers')).length, 5)
  assert.equal((await as(db, 'catalog').q('select id from products')).length, 12, 'products.view : tout le catalogue')
  assert.equal((await as(db, 'orders').q('select id from products')).length, 0); assert.equal((await as(db, 'nobody').q('select id from products')).length, 0); assert.equal((await as(db, 'nobody').q('select * from staff_profiles')).length, 0)
  assert.equal((await as(db, 'catalog').q('select * from audit_log')).length, 0); assert.equal((await as(db, 'catalog').q('select * from staff_profiles')).length, 1, 'chacun ne voit que son propre profil')
  assert.equal((await as(db, 'super').q('select * from staff_profiles')).length, 6)
})

test('Écriture directe impossible pour tous les rôles ; journal en ajout seul même pour le propriétaire', async () => {
  const db = await freshDb()
  for (const who of ['super', 'admin', 'catalog', 'purchasing']) for (const sql of ["insert into suppliers (code, name) values ('ZZ', 'Intrus')", "update products set status = 'published'", 'delete from categories', "update settings set cod_enabled = false", "insert into role_permissions values ('catalog_manager', 'users.manage')", "update staff_profiles set role = 'super_admin'"]) await assert.rejects(as(db, who).q(sql), undefined, `${who} : ${sql}`)
  await as(db, 'catalog').rpc('save_category', ['conserves', 'Conserves', 'معلبات', true, 11])   // le journal contient au moins une ligne (le déclencheur de ligne n'agit que sur des lignes existantes)
  await assert.rejects(db.query("update audit_log set summary = 'x'")); await assert.rejects(db.query('delete from audit_log')); await assert.rejects(db.query('truncate audit_log'))
})

test('Refus de droit : chaque fonction renvoie forbidden ET journalise le refus, sans rien modifier', async () => {
  const db = await freshDb(); const s = await sup(db, 'FA'), p = await prod(db, 'miel-exemple-500'); const before = await count(db, 'select count(*)::int c from audit_log where outcome = $1', ['denied'])
  const cases = [['orders', 'save_category', ['zz', 'Zz', 'زز', true, 5]], ['orders', 'save_supplier', [null, 'ZZ', 'Intrus', 'siliana']], ['catalog', 'set_supplier_document', [s, 'sanitary', true, 'DEMO-1', null, null]], ['catalog', 'suspend_supplier', [s, 'Contrôle en cours (démo).']], ['catalog', 'reinstate_supplier', [s]],
    ['orders', 'save_product', [null, 'zz-x', 'miel', s, 'Zz', 'زز', FORMATS()]], ['purchasing', 'set_product_status', [p, 'archived']], ['purchasing', 'set_product_origin', [p, 'siliana', '[]']], ['catalog', 'set_shipping_fee', ['siliana', 1000]], ['catalog', 'save_settings', [0, true, false]],
    ['admin', 'create_staff_profile', [USERS.nobody, 'Intrus', 'admin']], ['admin', 'set_staff_role', [USERS.orders, 'admin']], ['admin', 'set_staff_active', [USERS.orders, false]], ['catalog', 'review_supplier', [await sup(db, 'FD'), 'reject', 'Documents absents (démo).']]]
  for (const [who, fn, args] of cases) { const r = await as(db, who).rpc(fn, args); assert.deepEqual({ ok: r.ok, code: r.code }, { ok: false, code: 'forbidden' }, `${who}/${fn}`) }
  assert.equal(await count(db, 'select count(*)::int c from audit_log where outcome = $1', ['denied']), before + cases.length, 'un refus journalisé par appel')
  assert.equal(await count(db, "select count(*)::int c from suppliers where code in ('ZZ')"), 0)
  assert.equal(await count(db, "select count(*)::int c from products where status = 'archived'"), 0)
})

test('Catégories : création, modification, désactivation refusée si des produits publiés l’utilisent, validation', async () => {
  const db = await freshDb(); const c = as(db, 'catalog')
  assert.equal((await c.rpc('save_category', ['conserves', 'Conserves', 'معلبات', true, 11])).ok, true); assert.equal(await count(db, "select count(*)::int c from categories where id = 'conserves'"), 1)
  assert.equal((await c.rpc('save_category', ['conserves', 'Conserves bio', 'معلبات', false, 11])).ok, true); assert.equal(await count(db, "select count(*)::int c from categories where id = 'conserves' and not active"), 1)
  assert.match(await c.fails('save_category', ['miel', 'Miel', 'العسل', false, 1]), /produits publiés/)
  assert.match(await c.fails('save_category', ['Mauvais Id', 'Nom', 'اسم', true, 1]), /id/); assert.match(await c.fails('save_category', ['ok-id', '<b>x</b>', 'اسم', true, 1]), /< et >/); assert.match(await c.fails('save_category', ['ok-id', 'Nom', 'اسم', true, 100]), /position/)
})

test('Fournisseurs : création en attente, justificatifs, qualification (documents requis, motif, une décision), suspension dépublie, réactivation', async () => {
  const db = await freshDb(); const a = as(db, 'purchasing'); const fa = await sup(db, 'FA'), fd = await sup(db, 'FD')
  const n = (await a.rpc('save_supplier', [null, 'FN', 'Fournisseur exemple N', 'kef'])); assert.equal(n.ok, true); assert.equal(await count(db, 'select count(*)::int c from suppliers where id = $1 and status = $2', [n.id, 'pending']), 1)
  assert.match(await a.fails('review_supplier', [fd, 'approve']), /documents manquants/)                                  // FD : autorisation sanitaire absente
  assert.equal((await a.rpc('set_supplier_document', [fd, 'sanitary', true, 'DEMO-FD-SAN', null, null])).ok, true)
  assert.match(await a.fails('review_supplier', [fd, 'reject']), /motif/); assert.equal((await a.rpc('review_supplier', [fd, 'approve'])).ok, true)
  assert.match(await a.fails('review_supplier', [fd, 'approve']), /en attente/)                                           // une seule décision
  assert.match(await a.fails('set_supplier_document', [fd, 'sanitary', true, 'ab', null, null]), /référence/); assert.match(await a.fails('set_supplier_document', [fd, 'forest_lot', false, null, '2026-05-01', '2026-01-01']), /expiration/)
  const published = await count(db, "select count(*)::int c from products where supplier_id = $1 and status = 'published'", [fa]); assert.ok(published > 0)
  assert.match(await a.fails('suspend_supplier', [fa, 'court']), /10 et 300/); const r = await a.rpc('suspend_supplier', [fa, 'Contrôle qualité en cours (démo).']); assert.equal(r.unpublished, published)
  assert.equal(await count(db, "select count(*)::int c from products where supplier_id = $1 and status = 'published'", [fa]), 0)
  assert.match(await a.fails('suspend_supplier', [fa, 'Contrôle qualité en cours (démo).']), /qualifié/); assert.equal((await a.rpc('reinstate_supplier', [fa])).ok, true); assert.match(await a.fails('reinstate_supplier', [fa]), /suspendu/)
  assert.equal(await count(db, "select count(*)::int c from products where supplier_id = $1 and status = 'published'", [fa]), 0, 'produits à republier à la main')
})

test('Produits : création en brouillon, formats validés et remplacés, publication (droit, fournisseur qualifié, prix, catégorie), transitions', async () => {
  const db = await freshDb(); const c = as(db, 'catalog'); const fa = await sup(db, 'FA'), fd = await sup(db, 'FD')
  const r = await c.rpc('save_product', [null, 'produit-test', 'miel', fa, 'Produit test', 'منتج تجريبي', FORMATS()]); assert.equal(r.ok, true)
  assert.equal(await count(db, "select count(*)::int c from products where id = $1 and status = 'draft'", [r.id]), 1)
  for (const f of ['[]', JSON.stringify([...Array(7)].map((_, i) => ({ code: 'c' + i, label_fr: 'a', label_ar: 'ب', price: 5000 }))), JSON.stringify([{ code: 'a', label_fr: 'x', label_ar: 'ب', price: 5000 }, { code: 'a', label_fr: 'y', label_ar: 'ب', price: 6000 }]), FORMATS(50), FORMATS(10000001), JSON.stringify([{ code: 'A!', label_fr: 'x', label_ar: 'ب', price: 5000 }]), JSON.stringify([{ code: 'a', label_fr: '<i>', label_ar: 'ب', price: 5000 }])]) assert.ok(await c.fails('save_product', [null, 'zz-bad', 'miel', fa, 'Bad', 'سيء', f]), 'formats invalides refusés')
  assert.match(await c.fails('save_product', [null, 'Slug Invalide', 'miel', fa, 'Bad', 'سيء', FORMATS()]), /slug/); assert.match(await c.fails('save_product', [null, 'zz-cat', 'inconnue', fa, 'Bad', 'سيء', FORMATS()]), /catégorie/)
  await c.rpc('save_product', [r.id, null, 'huile', fa, 'Produit test 2', 'منتج 2', JSON.stringify([{ code: 'a', label_fr: 'A', label_ar: 'أ', price: 7000 }, { code: 'b', label_fr: 'B', label_ar: 'ب', price: 9000 }])])
  assert.equal(await count(db, 'select count(*)::int c from product_formats where product_id = $1', [r.id]), 2, 'formats remplacés')
  assert.match(await c.fails('set_product_status', [r.id, 'draft']), /inchangé/)
  assert.equal((await c.rpc('set_product_status', [r.id, 'pending_review'])).ok, true); assert.match(await c.fails('set_product_status', [r.id, 'pending_review']), /inchangé/)
  assert.equal((await as(db, 'purchasing').rpc('set_product_status', [r.id, 'published'])).code, 'forbidden', 'publier exige products.publish')
  assert.equal((await c.rpc('set_product_status', [r.id, 'published'])).ok, true)
  const bad = await c.rpc('save_product', [null, 'produit-fd', 'miel', fd, 'FD', 'ف د', FORMATS()]); assert.match(await c.fails('set_product_status', [bad.id, 'published']), /fournisseur non qualifié/)
  await db.exec("update categories set active = false where id = 'figues'"); const f = await c.rpc('save_product', [null, 'produit-inactif', 'miel', fa, 'Produit inactif', 'منتج غير نشط', FORMATS()]); await db.exec(`update products set category_id = 'figues' where id = '${f.id}'`)
  assert.match(await c.fails('set_product_status', [f.id, 'published']), /catégorie inactive/); assert.match(await c.fails('set_product_status', [r.id, 'pending_review']), /brouillon/)
})

test('Origine : justificatifs enregistrés, gouvernorat inconnu refusé, 12 maximum, balises refusées', async () => {
  const db = await freshDb(); const c = as(db, 'catalog'); const p = await prod(db, 'miel-exemple-500')
  const ev = (n) => JSON.stringify([...Array(n)].map((_, i) => ({ kind: 'sanitary', reference: 'DEMO-' + i + '-X', issued_on: '2026-03-05', issuer_fr: 'Émetteur fictif', issuer_ar: 'جهة وهمية' })))
  assert.equal((await c.rpc('set_product_origin', [p, 'siliana', ev(2)])).ok, true); assert.equal(await count(db, 'select count(*)::int c from product_origin_evidence where product_id = $1', [p]), 2)
  assert.ok(await c.fails('set_product_origin', [p, 'atlantide', ev(1)])); assert.match(await c.fails('set_product_origin', [p, 'siliana', ev(13)]), /12/); assert.match(await c.fails('set_product_origin', [p, 'siliana', JSON.stringify([{ kind: 'sanitary', reference: '<b>x</b>', issued_on: '2026-03-05', issuer_fr: 'Ok', issuer_ar: 'جهة' }])]), /< et >/)
  assert.equal(await count(db, 'select count(*)::int c from product_origin_evidence where product_id = $1', [p]), 2, 'échec = aucune écriture partielle')
  assert.equal((await c.rpc('set_product_origin', [p, null, '[]'])).ok, true); assert.equal(await count(db, 'select count(*)::int c from product_origin_evidence where product_id = $1', [p]), 0)
})

test('Livraison et paramètres : bornes, paiement en ligne impossible, ligne de réglages unique', async () => {
  const db = await freshDb(); const a = as(db, 'admin')
  assert.equal((await a.rpc('set_shipping_fee', ['siliana', 7500])).ok, true); assert.equal(await count(db, "select count(*)::int c from governorates where id = 'siliana' and shipping_fee = 7500"), 1)
  assert.match(await a.fails('set_shipping_fee', ['siliana', 100001]), /fee/); assert.match(await a.fails('set_shipping_fee', ['atlantide', 1000]), /introuvable/)
  assert.equal((await a.rpc('save_settings', [150000, true, false])).ok, true); assert.match(await a.fails('save_settings', [150000, true, true]), /paiement en ligne/); assert.match(await a.fails('save_settings', [-5, true, false]), /free_shipping_from/)
  await assert.rejects(db.query('update settings set online_payments_enabled = true')); await assert.rejects(db.query('insert into settings (id, store_name) values (false, $1)', ['x'])); assert.equal(await count(db, 'select count(*)::int c from settings'), 1)
  assert.equal((await as(db, 'commercial').rpc('set_shipping_fee', ['siliana', 1000])).code, 'forbidden'); assert.equal((await as(db, 'orders').rpc('set_shipping_fee', ['siliana', 7600])).ok, true, 'order_manager a shipping.edit')
})

test('Utilisateurs : profils pour comptes existants, pas d’auto-modification, au moins un Super Admin actif, rôles valides', async () => {
  const db = await freshDb(); const s = as(db, 'super'); await db.exec("insert into auth.users values ('00000000-0000-0000-0000-0000000000aa')")
  assert.equal((await s.rpc('create_staff_profile', ['00000000-0000-0000-0000-0000000000aa', 'Compte démo · Nouveau', 'order_manager'])).ok, true)
  assert.match(await s.fails('create_staff_profile', ['00000000-0000-0000-0000-0000000000bb', 'Fantôme', 'admin']), /introuvable/); assert.ok(await s.fails('create_staff_profile', [USERS.admin, 'Doublon', 'admin']), 'profil en double refusé')
  assert.ok(await s.fails('set_staff_role', [USERS.orders, 'vendor']), 'le rôle vendor n’existe plus'); assert.match(await s.fails('set_staff_role', [USERS.super, 'admin']), /propre rôle/); assert.match(await s.fails('set_staff_active', [USERS.super, false]), /propre compte/)
  assert.equal((await s.rpc('set_staff_role', [USERS.orders, 'purchasing_manager'])).ok, true); assert.equal((await s.rpc('set_staff_active', [USERS.orders, false])).ok, true)
  // Garde « dernier Super Admin » (ceinture et bretelles : seul un super admin a users.manage, donc inaccessible en usage normal) : on l'éprouve en donnant temporairement users.manage à admin
  await db.exec("insert into role_permissions values ('admin', 'users.manage')")
  assert.match(await as(db, 'admin').fails('set_staff_role', [USERS.super, 'admin']), /Super Admin actif/); assert.match(await as(db, 'admin').fails('set_staff_active', [USERS.super, false]), /Super Admin actif/)
})

test('Journal : une entrée « ok » par mutation réussie, aucune pour une erreur de validation ; aucune donnée personnelle ; lecture réservée', async () => {
  const db = await freshDb(); const c = as(db, 'catalog'); const n0 = await count(db, 'select count(*)::int c from audit_log')
  await c.rpc('save_category', ['conserves', 'Conserves', 'معلبات', true, 11]); assert.equal(await count(db, 'select count(*)::int c from audit_log'), n0 + 1)
  await c.fails('save_category', ['conserves', '<b>x</b>', 'معلبات', true, 11]); assert.equal(await count(db, 'select count(*)::int c from audit_log'), n0 + 1, 'validation en échec : rien journalisé')
  const e = (await db.query("select actor_id, actor_role::text r, action, outcome from audit_log order by id desc limit 1")).rows[0]; assert.deepEqual({ actor: e.actor_id, r: e.r, a: e.action, o: e.outcome }, { actor: USERS.catalog, r: 'catalog_manager', a: 'categories.save', o: 'ok' })
  assert.equal((await as(db, 'admin').q('select count(*)::int c from audit_log'))[0].c, n0 + 1); assert.equal((await as(db, 'orders').q('select count(*)::int c from audit_log'))[0].c, 0)
  assert.equal(await count(db, "select count(*)::int c from audit_log where before::text ~* '(phone|téléphone|adresse|@)' or after::text ~* '(phone|téléphone|adresse|@)'"), 0)
})
