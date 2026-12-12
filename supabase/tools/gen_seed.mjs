// Génère supabase/seed.sql (STAGING UNIQUEMENT, données FICTIVES) à partir du jeu de démonstration du prototype. Déterministe.
// Usage : node supabase/tools/gen_seed.mjs > supabase/seed.sql   (Node >= 22)
import { createHash } from 'node:crypto'
import { seedDB } from '../../src/admin/seed.ts'
import { governorates } from '../../src/data.ts'
const uuid = (k) => { const h = createHash('md5').update('silianus-demo:' + k).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}` }
const q = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`)
const db = seedDB(); const out = []
out.push('-- SEED DE STAGING — DONNÉES FICTIVES (générées par supabase/tools/gen_seed.mjs). Ne jamais appliquer en production.')
out.push('insert into governorates (id, name_fr, name_ar, shipping_fee) values\n' + governorates.map((g) => `  (${q(g.id)}, ${q(g.fr)}, ${q(g.ar)}, ${g.fee * 1000})`).join(',\n') + '\non conflict do nothing;')
out.push('insert into categories (id, name_fr, name_ar, active, position) values\n' + db.categories.map((c) => `  (${q(c.id)}, ${q(c.nameFr)}, ${q(c.nameAr)}, ${c.active}, ${c.order})`).join(',\n') + '\non conflict do nothing;')
out.push("update settings set store_name = 'SILIANUS (démo)', free_shipping_from = " + db.settings.freeShippingFrom + ', cod_enabled = true;')
out.push('insert into suppliers (id, code, name, governorate_id, status, applied_on) values\n' + db.suppliers.map((s) => `  (${q(uuid('sup:' + s.id))}, ${q('F' + s.id.toUpperCase())}, ${q(s.name)}, ${q(s.area)}, ${q(s.status)}, ${q(s.appliedOn.slice(0, 10))})`).join(',\n') + ';')
const docs = db.suppliers.flatMap((s) => s.docs.map((d) => `  (${q(uuid('sup:' + s.id))}, ${q(d.kind)}, ${d.provided}, ${d.provided ? q('DEMO-' + s.id.toUpperCase() + '-' + d.kind) : 'null'})`))
out.push('insert into supplier_documents (supplier_id, kind, provided, reference) values\n' + docs.join(',\n') + ';')
out.push('insert into products (id, slug, category_id, supplier_id, name_fr, name_ar, status, origin_place) values\n' + db.products.map((p) => `  (${q(uuid('prod:' + p.slug))}, ${q(p.slug)}, ${q(p.category)}, ${q(uuid('sup:' + p.supplierId))}, ${q(p.nameFr)}, ${q(p.nameAr)}, ${q(p.status)}, ${q(p.origin.place)})`).join(',\n') + ';')
out.push('insert into product_formats (product_id, code, label_fr, label_ar, price, position) values\n' + db.products.flatMap((p) => p.formats.map((f, i) => `  (${q(uuid('prod:' + p.slug))}, ${q(f.id)}, ${q(f.labelFr)}, ${q(f.labelAr)}, ${f.price}, ${i + 1})`)).join(',\n') + ';')
const ev = db.products.flatMap((p) => p.origin.evidence.map((e) => `  (${q(uuid('prod:' + p.slug))}, ${q(e.kind)}, ${q(e.ref)}, ${q(e.issuedOn)}, ${q(e.issuer.fr)}, ${q(e.issuer.ar)}, true)`))
if (ev.length) out.push('insert into product_origin_evidence (product_id, kind, reference, issued_on, issuer_fr, issuer_ar, is_demo) values\n' + ev.join(',\n') + ';')
console.log(out.join('\n\n'))
