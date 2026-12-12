// Pages : produits (+ origine), catégories, stocks (par lot), fournisseurs, achats et réceptions, marges et coûts. Modèle de REVENTE.
import { useState } from 'react'
import { governorates } from '../data'
import { EVIDENCE_KINDS, missingEvidence, originStatus } from '../origin'
import type { EvidenceKind } from '../origin'
import { useAdmin } from './store'
import { computeMargins, expiringLots } from './api.ts'
import { Badge, CheckField, DataTable, Drawer, ErrorBox, SelectField, TextArea, TextField, fromMillimes, toInt, toMillimes, toneOf, useSubmit, type Col } from './kit'
import { useNames, userName } from './pages1'
import type { AProduct, PurchaseOrder, Supplier } from './types.ts'

/* ---------- Produits ---------- */
interface FmtForm { id: string; labelFr: string; labelAr: string; price: string }
interface EvForm { kind: EvidenceKind; ref: string; issuedOn: string; issuerFr: string; issuerAr: string }
export function Products() {
  const { view, ta, can } = useAdmin(); const n = useNames(); const [sel, setSel] = useState<string | null>(null); const [creating, setCreating] = useState(false)
  const cols: Col<AProduct>[] = [
    { key: 'name', label: ta('f_product'), text: (p) => p.nameFr + ' ' + p.nameAr, sort: (a, b) => a.nameFr.localeCompare(b.nameFr), render: (p) => <button type="button" className="text-start font-semibold underline" onClick={() => setSel(p.slug)}>{n.lang === 'ar' ? p.nameAr : p.nameFr}</button> },
    { key: 'supplier', label: ta('f_supplier'), text: (p) => n.supplier(p.supplierId), render: (p) => n.supplier(p.supplierId) },
    { key: 'cat', label: ta('f_category'), text: (p) => n.category(p.category), render: (p) => n.category(p.category) },
    { key: 'status', label: ta('f_status'), text: (p) => ta('ps_' + p.status), render: (p) => <Badge tone={toneOf(p.status)}>{ta('ps_' + p.status)}</Badge> },
    { key: 'origin', label: ta('f_origin'), render: (p) => { const s = originStatus(p.origin); return <Badge tone={s === 'verified' ? 'ok' : s === 'pending' ? 'warn' : 'mute'}>{ta('os_' + s)}</Badge> } },
    { key: 'stock', label: ta('f_stock'), num: true, sort: (a, b) => a.stock - b.stock, render: (p) => p.stock },
  ]
  const open = view.products.find((p) => p.slug === sel)
  return (
    <div>
      {can('products.edit') && <div className="mb-3"><button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>{ta('p_new')}</button></div>}
      <DataTable rows={view.products} cols={cols} id={(p) => p.slug} caption={ta('s_produits')} filter={{ label: ta('f_status'), options: ['draft', 'pending_review', 'published', 'archived'].map((s) => ({ value: s, label: ta('ps_' + s) })), test: (p, v) => p.status === v }} />
      {creating && <ProductDrawer product={null} onClose={() => setCreating(false)} onCreated={(slug) => { setCreating(false); setSel(slug) }} />}
      {open && <ProductDrawer product={open} onClose={() => setSel(null)} />}
    </div>
  )
}
function ProductDrawer({ product: p, onClose, onCreated }: { product: AProduct | null; onClose: () => void; onCreated?: (slug: string) => void }) {
  const { view, ta, can } = useAdmin(); const n = useNames(); const { submit, errors, msg } = useSubmit()
  const [nameFr, setNameFr] = useState(p?.nameFr ?? ''); const [nameAr, setNameAr] = useState(p?.nameAr ?? ''); const [cat, setCat] = useState(p?.category ?? view.categories.find((c) => c.active)?.id ?? '')
  const [supplier, setSupplier] = useState(p?.supplierId ?? view.suppliers.find((s) => s.status === 'approved')?.id ?? '')
  const [fmts, setFmts] = useState<FmtForm[]>(p ? p.formats.map((f) => ({ id: f.id, labelFr: f.labelFr, labelAr: f.labelAr, price: fromMillimes(f.price) })) : [{ id: 'u1', labelFr: 'Unité', labelAr: 'وحدة', price: '' }])
  const editable = can('products.edit')
  const save = () => {
    const input = { slug: p?.slug, nameFr, nameAr, category: cat, supplierId: supplier, formats: fmts.map((f) => ({ id: f.id, labelFr: f.labelFr, labelAr: f.labelAr, price: toMillimes(f.price) })) }
    const r = submit('products.save', input); if (r.ok && !p && typeof r.data === 'string') onCreated?.(r.data)
  }
  const setStatus = (to: string) => submit('products.setStatus', { slug: p!.slug, to })
  const upd = (i: number, k: keyof FmtForm, v: string) => setFmts(fmts.map((f, j) => (j === i ? { ...f, [k]: v } : f)))
  return (
    <Drawer title={p ? (n.lang === 'ar' ? p.nameAr : p.nameFr) : ta('p_new')} onClose={onClose} wide>
      <ErrorBox msg={msg} />
      {p && <p className="mb-3 flex flex-wrap items-center gap-2"><Badge tone={toneOf(p.status)}>{ta('ps_' + p.status)}</Badge><span className="text-sm text-brown-soft">{ta('f_stock')} : {p.stock}</span></p>}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <TextField label={ta('p_name_fr')} value={nameFr} onChange={setNameFr} error={errors.nameFr} disabled={!editable} />
        <TextField label={ta('p_name_ar')} value={nameAr} onChange={setNameAr} error={errors.nameAr} disabled={!editable} dir="rtl" />
        <SelectField label={ta('f_category')} value={cat} onChange={setCat} disabled={!editable} options={view.categories.filter((c) => c.active || c.id === cat).map((c) => ({ value: c.id, label: n.lang === 'ar' ? c.nameAr : c.nameFr }))} error={errors.category} />
        {!p && <SelectField label={ta('f_supplier')} value={supplier} onChange={setSupplier} options={view.suppliers.filter((s) => s.status === 'approved').map((s) => ({ value: s.id, label: s.name }))} error={errors.supplierId} />}
      </div>
      <h3 className="mb-2 mt-2 text-base">{ta('f_formats')}</h3>
      {errors.formats && <p role="alert" className="mb-2 text-sm text-err">{errors.formats}</p>}
      {fmts.map((f, i) => (
        <fieldset key={i} className="mb-3 grid gap-x-3 rounded-md border border-line p-3 sm:grid-cols-4"><legend className="px-1 text-sm font-semibold">#{i + 1}</legend>
          <TextField label={ta('p_fmt_id')} value={f.id} onChange={(v) => upd(i, 'id', v)} error={errors[`formats.${i}.id`]} disabled={!editable || !!p} />
          <TextField label={ta('p_fmt_fr')} value={f.labelFr} onChange={(v) => upd(i, 'labelFr', v)} error={errors[`formats.${i}.labelFr`]} disabled={!editable} />
          <TextField label={ta('p_fmt_ar')} value={f.labelAr} onChange={(v) => upd(i, 'labelAr', v)} error={errors[`formats.${i}.labelAr`]} disabled={!editable} dir="rtl" />
          <TextField label={ta('f_price')} value={f.price} onChange={(v) => upd(i, 'price', v)} error={errors[`formats.${i}.price`]} inputMode="decimal" disabled={!editable} />
          {editable && !p && fmts.length > 1 && <button type="button" className="btn btn-ghost !min-h-[36px] justify-self-start text-err" onClick={() => setFmts(fmts.filter((_, j) => j !== i))}>{ta('p_remove')}</button>}
        </fieldset>))}
      {editable && !p && fmts.length < 6 && <button type="button" className="btn btn-ghost mb-3" onClick={() => setFmts([...fmts, { id: 'u' + (fmts.length + 1), labelFr: '', labelAr: '', price: '' }])}>{ta('p_add_fmt')}</button>}
      {editable && <div className="mb-4"><button type="button" className="btn btn-primary" onClick={save}>{ta('save')}</button></div>}
      {p && (
        <div className="mb-4 flex flex-wrap gap-2 border-t border-line pt-3">
          {can('products.edit') && p.status === 'draft' && <button type="button" className="btn btn-outline" onClick={() => setStatus('pending_review')}>{ta('p_submit')}</button>}
          {can('products.publish') && p.status !== 'published' && p.status !== 'archived' && <button type="button" className="btn btn-primary" onClick={() => setStatus('published')}>{ta('p_publish')}</button>}
          {can('products.edit') && (p.status === 'published' || p.status === 'pending_review') && <button type="button" className="btn btn-outline" onClick={() => setStatus('draft')}>{ta('p_unpublish')}</button>}
          {can('products.edit') && p.status !== 'archived' && <button type="button" className="btn btn-ghost" onClick={() => setStatus('archived')}>{ta('p_archive')}</button>}
        </div>)}
      {p && <OriginEditor product={p} />}
    </Drawer>
  )
}
function OriginEditor({ product: p }: { product: AProduct }) {
  const { ta, can } = useAdmin(); const { submit, errors, msg } = useSubmit(); const n = useNames()
  const [place, setPlace] = useState(p.origin.place ?? '')
  const [ev, setEv] = useState<EvForm[]>(p.origin.evidence.map((e) => ({ kind: e.kind, ref: e.ref, issuedOn: e.issuedOn, issuerFr: e.issuer.fr, issuerAr: e.issuer.ar })))
  const draft = { place: place || null, evidence: ev.map((e) => ({ kind: e.kind, ref: e.ref, issuedOn: e.issuedOn, issuer: { fr: e.issuerFr, ar: e.issuerAr } })) }
  const st = originStatus(draft); const miss = missingEvidence(draft); const editable = can('products.origin')
  const upd = (i: number, k: keyof EvForm, v: string) => setEv(ev.map((e, j) => (j === i ? { ...e, [k]: v } : e)))
  return (
    <section className="border-t border-line pt-3" aria-label={ta('p_origin')}>
      <h3 className="mb-1 text-base">{ta('p_origin')}</h3><p className="mb-2 text-sm text-brown-soft">{ta('p_origin_note')}</p>
      <ErrorBox msg={msg} />
      <p className="mb-3 flex flex-wrap items-center gap-2"><Badge tone={st === 'verified' ? 'ok' : st === 'pending' ? 'warn' : 'mute'}>{ta('os_' + st)}</Badge>{miss.length > 0 && <span className="text-sm text-brown-soft">{ta('sl_missing')} : {miss.map((m) => (m === 'place' ? ta('p_place') : m.split('|').map((k) => ta('ek_' + k)).join(' / '))).join(', ')}</span>}</p>
      <SelectField label={ta('p_place')} value={place} onChange={setPlace} disabled={!editable} error={errors.place} options={[{ value: '', label: '—' }, ...governorates.map((g) => ({ value: g.id, label: n.gov(g.id) }))]} />
      {ev.map((e, i) => (
        <fieldset key={i} className="mb-3 grid gap-x-3 rounded-md border border-line p-3 sm:grid-cols-2"><legend className="px-1 text-sm font-semibold">{ta('ek_' + e.kind)}</legend>
          <SelectField label={ta('p_ev_kind')} value={e.kind} onChange={(v) => upd(i, 'kind', v)} disabled={!editable} options={EVIDENCE_KINDS.map((k) => ({ value: k, label: ta('ek_' + k) }))} />
          <TextField label={ta('p_ev_ref')} value={e.ref} onChange={(v) => upd(i, 'ref', v)} disabled={!editable} error={errors[`evidence.${i}.ref`]} />
          <TextField label={ta('p_ev_date')} value={e.issuedOn} onChange={(v) => upd(i, 'issuedOn', v)} disabled={!editable} error={errors[`evidence.${i}.issuedOn`]} />
          <TextField label={ta('p_ev_issuer_fr')} value={e.issuerFr} onChange={(v) => upd(i, 'issuerFr', v)} disabled={!editable} error={errors[`evidence.${i}.issuerFr`]} />
          <TextField label={ta('p_ev_issuer_ar')} value={e.issuerAr} onChange={(v) => upd(i, 'issuerAr', v)} disabled={!editable} dir="rtl" error={errors[`evidence.${i}.issuerAr`]} />
          {editable && <button type="button" className="btn btn-ghost !min-h-[36px] justify-self-start text-err" onClick={() => setEv(ev.filter((_, j) => j !== i))}>{ta('p_remove')}</button>}
        </fieldset>))}
      {editable && <div className="flex flex-wrap gap-2"><button type="button" className="btn btn-ghost" onClick={() => setEv([...ev, { kind: 'producer_card', ref: '', issuedOn: '', issuerFr: '', issuerAr: '' }])}>{ta('p_add_ev')}</button>
        <button type="button" className="btn btn-primary" onClick={() => submit('products.setOrigin', { slug: p.slug, place: place || null, evidence: ev.map((e) => ({ kind: e.kind, ref: e.ref, issuedOn: e.issuedOn, issuerFr: e.issuerFr, issuerAr: e.issuerAr })) })}>{ta('save')}</button></div>}
    </section>
  )
}

/* ---------- Catégories ---------- */
export function Categories() {
  const { view, ta, can } = useAdmin(); const n = useNames(); const [edit, setEdit] = useState<{ id: string; nameFr: string; nameAr: string; active: boolean; order: string; isNew: boolean } | null>(null); const { submit, errors, msg, reset } = useSubmit()
  const cols: Col<(typeof view.categories)[number]>[] = [
    { key: 'order', label: ta('f_order'), num: true, sort: (a, b) => a.order - b.order, render: (c) => c.order },
    { key: 'id', label: ta('f_key'), text: (c) => c.id, render: (c) => <code>{c.id}</code> },
    { key: 'name', label: ta('f_name'), text: (c) => c.nameFr + c.nameAr, render: (c) => (n.lang === 'ar' ? c.nameAr : c.nameFr) },
    { key: 'status', label: ta('f_status'), render: (c) => <Badge tone={c.active ? 'ok' : 'mute'}>{c.active ? ta('active') : ta('inactive')}</Badge> },
    { key: 'count', label: ta('f_product'), num: true, render: (c) => view.products.filter((p) => p.category === c.id).length },
    ...(can('categories.edit') ? [{ key: 'act', label: ta('actions'), render: (c: (typeof view.categories)[number]) => <button type="button" className="btn btn-ghost !min-h-[36px]" onClick={() => { reset(); setEdit({ ...c, order: String(c.order), isNew: false }) }}>{ta('edit')}</button> }] : []),
  ]
  return (
    <div>
      {can('categories.edit') && <div className="mb-3"><button type="button" className="btn btn-primary" onClick={() => { reset(); setEdit({ id: '', nameFr: '', nameAr: '', active: true, order: String(view.categories.length + 1), isNew: true }) }}>{ta('create')}</button></div>}
      <DataTable rows={[...view.categories].sort((a, b) => a.order - b.order)} cols={cols} id={(c) => c.id} caption={ta('s_categories')} />
      {edit && <Drawer title={edit.isNew ? ta('create') : edit.id} onClose={() => setEdit(null)}>
        <ErrorBox msg={msg} />
        <TextField label={ta('f_key')} value={edit.id} onChange={(v) => setEdit({ ...edit, id: v })} disabled={!edit.isNew} error={errors.id} />
        <TextField label={ta('p_name_fr')} value={edit.nameFr} onChange={(v) => setEdit({ ...edit, nameFr: v })} error={errors.nameFr} />
        <TextField label={ta('p_name_ar')} value={edit.nameAr} onChange={(v) => setEdit({ ...edit, nameAr: v })} error={errors.nameAr} dir="rtl" />
        <TextField label={ta('f_order')} value={edit.order} onChange={(v) => setEdit({ ...edit, order: v })} error={errors.order} inputMode="numeric" />
        <CheckField label={ta('active')} checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} />
        <button type="button" className="btn btn-primary" onClick={() => { const r = submit('categories.save', { id: edit.id, nameFr: edit.nameFr, nameAr: edit.nameAr, active: edit.active, order: toInt(edit.order) }); if (r.ok) setEdit(null) }}>{ta('save')}</button>
      </Drawer>}
    </div>
  )
}

/* ---------- Stocks ---------- */
export function Stocks() {
  const { view, ta, can, date, db, money } = useAdmin(); const n = useNames(); const [slug, setSlug] = useState<string | null>(null); const [delta, setDelta] = useState(''); const [note, setNote] = useState(''); const { submit, errors, msg, reset } = useSubmit()
  const cols: Col<AProduct>[] = [
    { key: 'name', label: ta('f_product'), text: (p) => p.nameFr + p.nameAr, sort: (a, b) => a.nameFr.localeCompare(b.nameFr), render: (p) => (n.lang === 'ar' ? p.nameAr : p.nameFr) },
    { key: 'supplier', label: ta('f_supplier'), text: (p) => n.supplier(p.supplierId), render: (p) => n.supplier(p.supplierId) },
    { key: 'stock', label: ta('f_stock'), num: true, sort: (a, b) => a.stock - b.stock, render: (p) => <span className={p.stock < 8 ? 'font-bold text-err' : ''}>{p.stock}</span> },
    { key: 'act', label: ta('actions'), render: (p) => <button type="button" className="btn btn-ghost !min-h-[36px]" onClick={() => { reset(); setDelta(''); setNote(''); setSlug(p.slug) }}>{can('stock.adjust') ? ta('st_adjust') : ta('details')}</button> },
  ]
  const p = view.products.find((x) => x.slug === slug); const mv = view.stockMovements.filter((m) => m.slug === slug).slice().reverse(); const lots = view.lots.filter((l) => l.slug === slug).sort((a, b) => a.expiry.localeCompare(b.expiry)); const soon = new Set(expiringLots(view, '2026-12-12T09:00:00.000Z').map((l) => l.id))
  return (
    <div>
      <p className="mb-3 text-sm text-brown-soft">{ta('st_invariant')}</p>
      <DataTable rows={view.products} cols={cols} id={(x) => x.slug} caption={ta('s_stocks')} />
      {p && <Drawer title={`${ta('s_stocks')} — ${n.lang === 'ar' ? p.nameAr : p.nameFr}`} onClose={() => setSlug(null)}>
        <p className="mb-3 text-lg font-bold">{ta('f_stock')} : {p.stock}</p>
        {can('stock.adjust') && <div className="mb-4"><ErrorBox msg={msg} />
          <TextField label={ta('st_delta')} value={delta} onChange={setDelta} error={errors.delta} inputMode="numeric" />
          <TextField label={ta('st_note')} value={note} onChange={setNote} error={errors.note} />
          <button type="button" className="btn btn-primary" onClick={() => { const r = submit('stock.adjust', { slug: p.slug, delta: toInt(delta), note }); if (r.ok) { setDelta(''); setNote('') } }}>{ta('st_adjust')}</button></div>}
        <h3 className="mb-2 text-base">{ta('st_lots')}</h3><p className="mb-2 text-sm text-brown-soft">{ta('st_lot_note')}</p>
        <div className="mb-4 overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="px-2 py-1 text-start">{ta('f_lot')}</th><th className="px-2 py-1 text-start">{ta('f_expiry')}</th><th className="px-2 py-1 text-start">{ta('f_remaining')}</th><th className="px-2 py-1 text-start">{ta('f_unit_cost')}</th><th className="px-2 py-1 text-start">{ta('f_supplier')}</th></tr></thead>
          <tbody>{lots.map((l) => <tr key={l.id} className="border-t border-line"><td className="px-2 py-1"><bdi dir="ltr">{l.lotNo}</bdi></td><td className="px-2 py-1">{date(l.expiry)} {soon.has(l.id) && <Badge tone="warn">{ta('lot_soon')}</Badge>}</td><td className="px-2 py-1 tabular-nums">{l.qtyRemaining}/{l.qtyReceived}</td><td className="px-2 py-1 tabular-nums">{can('margins.view') ? money(l.unitCost) : '—'}</td><td className="px-2 py-1">{n.supplier(l.supplierId)}</td></tr>)}</tbody></table></div>
        <h3 className="mb-2 text-base">{ta('st_history')}</h3>
        <ul className="space-y-1 text-sm">{mv.map((m) => <li key={m.id} className="flex flex-wrap justify-between gap-2 border-b border-line py-1"><span>{date(m.at)} · {m.reason}{m.orderId ? ` ${m.orderId}` : ''}{m.note ? ` — ${m.note}` : ''}<span className="text-brown-soft"> ({userName(db, m.by)})</span></span><span className={`font-semibold tabular-nums ${m.delta < 0 ? 'text-err' : 'text-ok'}`}>{m.delta > 0 ? '+' : ''}{m.delta}</span></li>)}</ul>
      </Drawer>}
    </div>
  )
}

/* ---------- Fournisseurs ---------- */
export function Suppliers() {
  const { view, ta, date } = useAdmin(); const [sel, setSel] = useState<string | null>(null)
  const cols: Col<Supplier>[] = [
    { key: 'name', label: ta('f_name'), text: (s) => s.name, sort: (a, b) => a.name.localeCompare(b.name), render: (s) => <button type="button" className="text-start font-semibold underline" onClick={() => setSel(s.id)}>{s.name}</button> },
    { key: 'status', label: ta('f_status'), text: (s) => ta('ss_' + s.status), render: (s) => <Badge tone={toneOf(s.status)}>{ta('ss_' + s.status)}</Badge> },
    { key: 'docs', label: ta('f_docs'), render: (s) => `${s.docs.filter((d) => d.provided).length}/${s.docs.length}` },
    { key: 'products', label: ta('f_product'), num: true, render: (s) => view.products.filter((p) => p.supplierId === s.id).length },
    { key: 'applied', label: ta('f_applied'), sort: (a, b) => a.appliedOn.localeCompare(b.appliedOn), render: (s) => date(s.appliedOn) },
  ]
  const open = view.suppliers.find((s) => s.id === sel)
  return (<div><p className="mb-3 text-sm text-brown-soft">{ta('sp_note')}</p><DataTable rows={view.suppliers} cols={cols} id={(s) => s.id} caption={ta('s_fournisseurs')} filter={{ label: ta('f_status'), options: ['pending', 'approved', 'rejected', 'suspended'].map((s) => ({ value: s, label: ta('ss_' + s) })), test: (s, v) => s.status === v }} />{open && <SupplierDrawer supplier={open} onClose={() => setSel(null)} />}</div>)
}
function SupplierDrawer({ supplier: s, onClose }: { supplier: Supplier; onClose: () => void }) {
  const { ta, can, date, db } = useAdmin(); const { submit, errors, msg, reset } = useSubmit(); const [mode, setMode] = useState<'reject' | 'suspend' | null>(null); const [reason, setReason] = useState('')
  const review = can('suppliers.review')
  return (
    <Drawer title={s.name} onClose={onClose}>
      <ErrorBox msg={msg} />
      <p className="mb-3 flex flex-wrap items-center gap-2"><Badge tone={toneOf(s.status)}>{ta('ss_' + s.status)}</Badge><span className="text-sm text-brown-soft">{ta('f_applied')} : {date(s.appliedOn)}</span></p>
      <h3 className="mb-2 text-base">{ta('f_docs')}</h3>
      <ul className="mb-3 space-y-1 text-sm">{s.docs.map((d) => <li key={d.kind} className="flex justify-between border-b border-line py-1"><span>{ta('ek_' + d.kind)}</span><Badge tone={d.provided ? 'ok' : 'err'}>{d.provided ? ta('sl_provided') : ta('sl_absent')}</Badge></li>)}</ul>
      {s.reviewNote && <p className="mb-3 text-sm"><strong>{ta('note')} :</strong> {s.reviewNote}{s.reviewedBy && <span className="text-brown-soft"> ({userName(db, s.reviewedBy)}{s.reviewedOn ? `, ${date(s.reviewedOn)}` : ''})</span>}</p>}
      {review && (
        <div className="mb-4 border-t border-line pt-3">
          <div className="flex flex-wrap gap-2">
            {s.status === 'pending' && <><button type="button" className="btn btn-primary" onClick={() => submit('suppliers.review', { id: s.id, decision: 'approve' })}>{ta('sl_approve')}</button><button type="button" className="btn btn-outline" onClick={() => { reset(); setMode('reject') }}>{ta('sl_reject')}</button></>}
            {s.status === 'approved' && <button type="button" className="btn btn-outline" onClick={() => { reset(); setMode('suspend') }}>{ta('sl_suspend')}</button>}
            {s.status === 'suspended' && <button type="button" className="btn btn-primary" onClick={() => submit('suppliers.reinstate', { id: s.id })}>{ta('sl_reinstate')}</button>}
          </div>
          {mode && <div className="mt-3"><TextArea label={mode === 'reject' ? ta('sl_reject_reason') : ta('sl_suspend_reason')} value={reason} onChange={setReason} error={errors.reason} rows={2} />
            <div className="flex gap-2"><button type="button" className="btn btn-accent" onClick={() => { const r = submit(mode === 'reject' ? 'suppliers.review' : 'suppliers.suspend', mode === 'reject' ? { id: s.id, decision: 'reject', reason } : { id: s.id, reason }); if (r.ok) { setMode(null); setReason('') } }}>{ta('confirm')}</button><button type="button" className="btn btn-ghost" onClick={() => setMode(null)}>{ta('cancel')}</button></div></div>}
        </div>)}
    </Drawer>
  )
}

/* ---------- Achats et réceptions ---------- */
interface PoLineForm { slug: string; qty: string; cost: string }
const poTotal = (po: PurchaseOrder) => po.lines.reduce((a, l) => a + l.qty * l.unitCost, 0)
export function Purchases() {
  const { view, ta, can, money, date } = useAdmin(); const n = useNames(); const [sel, setSel] = useState<string | null>(null); const [creating, setCreating] = useState(false)
  const cols: Col<PurchaseOrder>[] = [
    { key: 'id', label: ta('f_id'), text: (po) => po.id, sort: (a, b) => a.id.localeCompare(b.id), render: (po) => <button type="button" className="text-start font-semibold underline" onClick={() => setSel(po.id)}>{po.id}</button> },
    { key: 'supplier', label: ta('f_supplier'), text: (po) => n.supplier(po.supplierId), render: (po) => n.supplier(po.supplierId) },
    { key: 'status', label: ta('f_status'), text: (po) => ta('po_' + po.status), render: (po) => <Badge tone={toneOf(po.status)}>{ta('po_' + po.status)}</Badge> },
    { key: 'lines', label: ta('f_lines'), num: true, render: (po) => po.lines.length },
    { key: 'total', label: ta('f_total_cost'), num: true, sort: (a, b) => poTotal(a) - poTotal(b), render: (po) => money(poTotal(po)) },
    { key: 'date', label: ta('f_date'), sort: (a, b) => a.createdAt.localeCompare(b.createdAt), render: (po) => date(po.createdAt) },
  ]
  const open = view.purchaseOrders.find((p) => p.id === sel)
  return (
    <div>
      <p className="mb-3 text-sm text-brown-soft">{ta('po_note')}</p>
      {can('purchases.edit') && <div className="mb-3"><button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>{ta('po_new')}</button></div>}
      <DataTable rows={[...view.purchaseOrders].sort((a, b) => b.createdAt.localeCompare(a.createdAt))} cols={cols} id={(p) => p.id} caption={ta('s_achats')} filter={{ label: ta('f_status'), options: ['draft', 'ordered', 'partial', 'received', 'cancelled'].map((s) => ({ value: s, label: ta('po_' + s) })), test: (p, v) => p.status === v }} />
      {creating && <PurchaseForm po={null} onClose={() => setCreating(false)} />}
      {open && <PurchaseDrawer po={open} onClose={() => setSel(null)} />}
    </div>
  )
}
function PurchaseForm({ po, onClose }: { po: PurchaseOrder | null; onClose: () => void }) {
  const { view, ta, can } = useAdmin(); const n = useNames(); const { submit, errors, msg } = useSubmit()
  const [supplier, setSupplier] = useState(po?.supplierId ?? view.suppliers.find((s) => s.status === 'approved')?.id ?? '')
  const [lines, setLines] = useState<PoLineForm[]>(po ? po.lines.map((l) => ({ slug: l.slug, qty: String(l.qty), cost: fromMillimes(l.unitCost) })) : [{ slug: '', qty: '', cost: '' }])
  const products = view.products.filter((p) => p.supplierId === supplier)
  const upd = (i: number, k: keyof PoLineForm, v: string) => setLines(lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)))
  const save = () => { const r = submit('purchases.save', { id: po?.id, supplierId: supplier, lines: lines.map((l) => ({ slug: l.slug, qty: toInt(l.qty), unitCost: toMillimes(l.cost) })) }); if (r.ok) onClose() }
  return (
    <Drawer title={po ? `${ta('po_edit')} ${po.id}` : ta('po_new')} onClose={onClose} wide>
      <ErrorBox msg={msg} />
      <SelectField label={ta('f_supplier')} value={supplier} onChange={(v) => { setSupplier(v); setLines([{ slug: '', qty: '', cost: '' }]) }} disabled={!!po} options={view.suppliers.filter((s) => s.status === 'approved').map((s) => ({ value: s.id, label: s.name }))} error={errors.supplierId} />
      <p className="mb-2 text-sm text-brown-soft">{ta('po_supplier_note')}</p>
      <h3 className="mb-2 text-base">{ta('f_lines')}</h3>
      {lines.map((l, i) => (
        <div key={i} className="mb-3 grid gap-x-3 rounded-md border border-line p-3 sm:grid-cols-3">
          <SelectField label={ta('f_product')} value={l.slug} onChange={(v) => upd(i, 'slug', v)} options={[{ value: '', label: '—' }, ...products.map((p) => ({ value: p.slug, label: n.lang === 'ar' ? p.nameAr : p.nameFr }))]} error={errors[`lines.${i}.slug`]} />
          <TextField label={ta('f_qty')} value={l.qty} onChange={(v) => upd(i, 'qty', v)} error={errors[`lines.${i}.qty`]} inputMode="numeric" />
          <TextField label={ta('f_unit_cost_tnd')} value={l.cost} onChange={(v) => upd(i, 'cost', v)} error={errors[`lines.${i}.unitCost`]} inputMode="decimal" />
          {lines.length > 1 && <button type="button" className="btn btn-ghost !min-h-[36px] justify-self-start sm:col-span-3" onClick={() => setLines(lines.filter((_, j) => j !== i))}>{ta('po_remove_line')}</button>}
        </div>))}
      {errors.lines && <p role="alert" className="mb-2 text-sm text-err">{errors.lines}</p>}
      <div className="flex flex-wrap gap-2"><button type="button" className="btn btn-ghost" onClick={() => setLines([...lines, { slug: '', qty: '', cost: '' }])}>{ta('po_add_line')}</button>
        {can('purchases.edit') && <button type="button" className="btn btn-primary" onClick={save}>{ta('save')}</button>}</div>
    </Drawer>
  )
}
function PurchaseDrawer({ po, onClose }: { po: PurchaseOrder; onClose: () => void }) {
  const { ta, can, money, date, db } = useAdmin(); const n = useNames(); const { submit, errors, msg, reset } = useSubmit()
  const [mode, setMode] = useState<'edit' | 'cancel' | 'receive' | null>(null); const [reason, setReason] = useState('')
  const [rcv, setRcv] = useState<Record<string, { qty: string; lotNo: string; expiry: string }>>(Object.fromEntries(po.lines.filter((l) => l.qty > l.received).map((l) => [l.slug, { qty: String(l.qty - l.received), lotNo: '', expiry: '' }])))
  const open = po.status === 'ordered' || po.status === 'partial'
  const doReceive = () => { const lines = Object.entries(rcv).filter(([, v]) => v.qty.trim() !== '' && v.qty.trim() !== '0').map(([slug, v]) => ({ slug, qty: toInt(v.qty), lotNo: v.lotNo, expiry: v.expiry })); const r = submit('purchases.receive', { id: po.id, lines }); if (r.ok) { setMode(null); onClose() } }
  if (mode === 'edit') return <PurchaseForm po={po} onClose={() => { setMode(null); onClose() }} />
  return (
    <Drawer title={`${ta('po_title')} ${po.id}`} onClose={onClose} wide>
      <ErrorBox msg={msg} />
      <p className="mb-3 flex flex-wrap items-center gap-2"><Badge tone={toneOf(po.status)}>{ta('po_' + po.status)}</Badge><span className="text-sm text-brown-soft">{n.supplier(po.supplierId)} · {date(po.createdAt)} ({userName(db, po.createdBy)})</span></p>
      <div className="mb-3 overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="px-2 py-1 text-start">{ta('f_product')}</th><th className="px-2 py-1 text-start">{ta('f_ordered')}</th><th className="px-2 py-1 text-start">{ta('f_received')}</th><th className="px-2 py-1 text-start">{ta('f_unit_cost')}</th></tr></thead>
        <tbody>{po.lines.map((l) => <tr key={l.slug} className="border-t border-line"><td className="px-2 py-1">{n.product(l.slug)}</td><td className="px-2 py-1 tabular-nums">{l.qty}</td><td className="px-2 py-1 tabular-nums">{l.received}</td><td className="px-2 py-1 tabular-nums">{money(l.unitCost)}</td></tr>)}</tbody></table></div>
      <p className="mb-3 text-sm font-semibold">{ta('f_total_cost')} : {money(poTotal(po))}</p>
      {po.note && <p className="mb-3 text-sm"><strong>{ta('note')} :</strong> {po.note}</p>}
      <div className="flex flex-wrap gap-2">
        {po.status === 'draft' && can('purchases.edit') && <><button type="button" className="btn btn-outline" onClick={() => setMode('edit')}>{ta('edit')}</button><button type="button" className="btn btn-primary" onClick={() => submit('purchases.order', { id: po.id })}>{ta('po_order')}</button></>}
        {open && can('purchases.receive') && <button type="button" className="btn btn-primary" onClick={() => { reset(); setMode('receive') }}>{ta('po_receive')}</button>}
        {(po.status === 'draft' || po.status === 'ordered') && can('purchases.edit') && <button type="button" className="btn btn-outline" onClick={() => { reset(); setMode('cancel') }}>{ta('po_cancel')}</button>}
      </div>
      {mode === 'cancel' && <div className="mt-3"><TextArea label={ta('po_cancel_reason')} value={reason} onChange={setReason} error={errors.reason} rows={2} />
        <div className="flex gap-2"><button type="button" className="btn btn-accent" onClick={() => { const r = submit('purchases.cancel', { id: po.id, reason }); if (r.ok) { setMode(null); setReason('') } }}>{ta('confirm')}</button><button type="button" className="btn btn-ghost" onClick={() => setMode(null)}>{ta('cancel')}</button></div></div>}
      {mode === 'receive' && <div className="mt-4 border-t border-line pt-3"><h3 className="mb-1 text-base">{ta('po_receive')}</h3><p className="mb-3 text-sm text-brown-soft">{ta('po_receive_note')}</p>
        {po.lines.filter((l) => l.qty > l.received).map((l, i) => { const v = rcv[l.slug]; if (!v) return null; const set = (k: 'qty' | 'lotNo' | 'expiry', x: string) => setRcv({ ...rcv, [l.slug]: { ...v, [k]: x } })
          return (<div key={l.slug} className="mb-3 grid gap-x-3 rounded-md border border-line p-3 sm:grid-cols-3"><p className="text-sm font-semibold sm:col-span-3">{n.product(l.slug)} — {ta('f_remaining')} : {l.qty - l.received}</p>
            <TextField label={ta('f_qty')} value={v.qty} onChange={(x) => set('qty', x)} error={errors[`lines.${i}.qty`]} inputMode="numeric" />
            <TextField label={ta('f_lot')} value={v.lotNo} onChange={(x) => set('lotNo', x)} error={errors[`lines.${i}.lotNo`]} dir="ltr" />
            <TextField label={ta('f_expiry_hint')} value={v.expiry} onChange={(x) => set('expiry', x)} error={errors[`lines.${i}.expiry`]} dir="ltr" /></div>) })}
        <div className="flex gap-2"><button type="button" className="btn btn-primary" onClick={doReceive}>{ta('confirm')}</button><button type="button" className="btn btn-ghost" onClick={() => setMode(null)}>{ta('cancel')}</button></div></div>}
    </Drawer>
  )
}

/* ---------- Marges et coûts ---------- */
export function Margins() {
  const { view, ta, money } = useAdmin(); const n = useNames(); const m = computeMargins(view)
  const cols: Col<(typeof m.rows)[number]>[] = [
    { key: 'p', label: ta('f_product'), text: (r) => n.product(r.slug), render: (r) => n.product(r.slug) },
    { key: 'qty', label: ta('f_qty'), num: true, sort: (a, b) => a.qty - b.qty, render: (r) => r.qty },
    { key: 'rev', label: ta('f_revenue'), num: true, sort: (a, b) => a.revenue - b.revenue, render: (r) => money(r.revenue) },
    { key: 'cost', label: ta('f_cost_total'), num: true, sort: (a, b) => a.cost - b.cost, render: (r) => money(r.cost) },
    { key: 'margin', label: ta('f_margin'), num: true, sort: (a, b) => a.margin - b.margin, render: (r) => <strong>{money(r.margin)}</strong> },
    { key: 'pct', label: ta('f_margin_pct'), num: true, sort: (a, b) => a.pct - b.pct, render: (r) => `${r.pct} %` },
  ]
  return (<div><p className="mb-3 text-sm text-brown-soft">{ta('mg_note')}</p>
    <p className="mb-1 text-sm font-semibold">{ta('f_revenue')} : {money(m.totals.revenue)} · {ta('f_cost_total')} : {money(m.totals.cost)} · {ta('f_margin')} : {money(m.totals.margin)} ({m.totals.pct} %)</p>
    <p className="mb-3 text-sm font-semibold">{ta('f_stock_value')} : {money(m.stockValue)}</p>
    <DataTable rows={m.rows} cols={cols} id={(r) => r.slug} caption={ta('s_marges')} /></div>)
}
