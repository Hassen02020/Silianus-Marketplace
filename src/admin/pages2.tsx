// Pages : produits (+ origine), catégories, stocks, producteurs, commissions & reversements.
import { useState } from 'react'
import { governorates } from '../data'
import { EVIDENCE_KINDS, missingEvidence, originStatus } from '../origin'
import type { EvidenceKind } from '../origin'
import { useAdmin } from './store'
import { computePayouts } from './api.ts'
import { Badge, CheckField, DataTable, Drawer, ErrorBox, SelectField, TextArea, TextField, fromMillimes, toInt, toMillimes, toNum, toneOf, useSubmit, type Col } from './kit'
import { useNames, userName } from './pages1'
import type { AProduct, Seller } from './types.ts'

/* ---------- Produits ---------- */
interface FmtForm { id: string; labelFr: string; labelAr: string; price: string }
interface EvForm { kind: EvidenceKind; ref: string; issuedOn: string; issuerFr: string; issuerAr: string }
export function Products() {
  const { view, ta, can } = useAdmin(); const n = useNames(); const [sel, setSel] = useState<string | null>(null); const [creating, setCreating] = useState(false)
  const cols: Col<AProduct>[] = [
    { key: 'name', label: ta('f_product'), text: (p) => p.nameFr + ' ' + p.nameAr, sort: (a, b) => a.nameFr.localeCompare(b.nameFr), render: (p) => <button type="button" className="text-start font-semibold underline" onClick={() => setSel(p.slug)}>{n.lang === 'ar' ? p.nameAr : p.nameFr}</button> },
    { key: 'seller', label: ta('f_seller'), text: (p) => n.seller(p.sellerId), render: (p) => n.seller(p.sellerId) },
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
  const { view, user, ta, can } = useAdmin(); const n = useNames(); const { submit, errors, msg } = useSubmit()
  const [nameFr, setNameFr] = useState(p?.nameFr ?? ''); const [nameAr, setNameAr] = useState(p?.nameAr ?? ''); const [cat, setCat] = useState(p?.category ?? view.categories.find((c) => c.active)?.id ?? '')
  const [seller, setSeller] = useState(p?.sellerId ?? view.sellers.find((s) => s.status === 'approved')?.id ?? '')
  const [fmts, setFmts] = useState<FmtForm[]>(p ? p.formats.map((f) => ({ id: f.id, labelFr: f.labelFr, labelAr: f.labelAr, price: fromMillimes(f.price) })) : [{ id: 'u1', labelFr: 'Unité', labelAr: 'وحدة', price: '' }])
  const editable = can('products.edit') && (!p || p.sellerId === user?.sellerId || user?.role !== 'vendor')
  const save = () => {
    const input = { slug: p?.slug, nameFr, nameAr, category: cat, sellerId: seller, formats: fmts.map((f) => ({ id: f.id, labelFr: f.labelFr, labelAr: f.labelAr, price: toMillimes(f.price) })) }
    const r = submit('products.save', input); if (r.ok && !p && typeof r.data === 'string') onCreated?.(r.data)
  }
  const setStatus = (to: string) => submit('products.setStatus', { slug: p!.slug, to })
  const upd = (i: number, k: keyof FmtForm, v: string) => setFmts(fmts.map((f, j) => (j === i ? { ...f, [k]: v } : f)))
  return (
    <Drawer title={p ? (n.lang === 'ar' ? p.nameAr : p.nameFr) : ta('p_new')} onClose={onClose} wide>
      <ErrorBox msg={msg} />
      {p && <p className="mb-3 flex flex-wrap items-center gap-2"><Badge tone={toneOf(p.status)}>{ta('ps_' + p.status)}</Badge><span className="text-sm text-brown-soft">{ta('f_stock')} : {p.stock}</span></p>}
      {user?.role === 'vendor' && <p className="mb-3 text-sm text-brown-soft">{ta('p_vendor_review')}</p>}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <TextField label={ta('p_name_fr')} value={nameFr} onChange={setNameFr} error={errors.nameFr} disabled={!editable} />
        <TextField label={ta('p_name_ar')} value={nameAr} onChange={setNameAr} error={errors.nameAr} disabled={!editable} dir="rtl" />
        <SelectField label={ta('f_category')} value={cat} onChange={setCat} disabled={!editable} options={view.categories.filter((c) => c.active || c.id === cat).map((c) => ({ value: c.id, label: n.lang === 'ar' ? c.nameAr : c.nameFr }))} error={errors.category} />
        {!p && user?.role !== 'vendor' && <SelectField label={ta('f_seller')} value={seller} onChange={setSeller} options={view.sellers.filter((s) => s.status === 'approved').map((s) => ({ value: s.id, label: s.name }))} error={errors.sellerId} />}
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
  const { view, ta, can, date, db } = useAdmin(); const n = useNames(); const [slug, setSlug] = useState<string | null>(null); const [delta, setDelta] = useState(''); const [note, setNote] = useState(''); const { submit, errors, msg, reset } = useSubmit()
  const cols: Col<AProduct>[] = [
    { key: 'name', label: ta('f_product'), text: (p) => p.nameFr + p.nameAr, sort: (a, b) => a.nameFr.localeCompare(b.nameFr), render: (p) => (n.lang === 'ar' ? p.nameAr : p.nameFr) },
    { key: 'seller', label: ta('f_seller'), text: (p) => n.seller(p.sellerId), render: (p) => n.seller(p.sellerId) },
    { key: 'stock', label: ta('f_stock'), num: true, sort: (a, b) => a.stock - b.stock, render: (p) => <span className={p.stock < 8 ? 'font-bold text-err' : ''}>{p.stock}</span> },
    { key: 'act', label: ta('actions'), render: (p) => <button type="button" className="btn btn-ghost !min-h-[36px]" onClick={() => { reset(); setDelta(''); setNote(''); setSlug(p.slug) }}>{can('stock.adjust') ? ta('st_adjust') : ta('details')}</button> },
  ]
  const p = view.products.find((x) => x.slug === slug); const mv = view.stockMovements.filter((m) => m.slug === slug).slice().reverse()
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
        <h3 className="mb-2 text-base">{ta('st_history')}</h3>
        <ul className="space-y-1 text-sm">{mv.map((m) => <li key={m.id} className="flex flex-wrap justify-between gap-2 border-b border-line py-1"><span>{date(m.at)} · {m.reason}{m.orderId ? ` ${m.orderId}` : ''}{m.note ? ` — ${m.note}` : ''}<span className="text-brown-soft"> ({userName(db, m.by)})</span></span><span className={`font-semibold tabular-nums ${m.delta < 0 ? 'text-err' : 'text-ok'}`}>{m.delta > 0 ? '+' : ''}{m.delta}</span></li>)}</ul>
      </Drawer>}
    </div>
  )
}

/* ---------- Producteurs ---------- */
export function Sellers() {
  const { view, ta, date } = useAdmin(); const [sel, setSel] = useState<string | null>(null)
  const cols: Col<Seller>[] = [
    { key: 'name', label: ta('f_name'), text: (s) => s.name, sort: (a, b) => a.name.localeCompare(b.name), render: (s) => <button type="button" className="text-start font-semibold underline" onClick={() => setSel(s.id)}>{s.name}</button> },
    { key: 'status', label: ta('f_status'), text: (s) => ta('ss_' + s.status), render: (s) => <Badge tone={toneOf(s.status)}>{ta('ss_' + s.status)}</Badge> },
    { key: 'rate', label: ta('f_rate'), num: true, sort: (a, b) => a.commissionRate - b.commissionRate, render: (s) => s.commissionRate },
    { key: 'docs', label: ta('f_docs'), render: (s) => `${s.docs.filter((d) => d.provided).length}/${s.docs.length}` },
    { key: 'applied', label: ta('f_applied'), sort: (a, b) => a.appliedOn.localeCompare(b.appliedOn), render: (s) => date(s.appliedOn) },
  ]
  const open = view.sellers.find((s) => s.id === sel)
  return (<div><DataTable rows={view.sellers} cols={cols} id={(s) => s.id} caption={ta('s_producteurs')} filter={{ label: ta('f_status'), options: ['pending', 'approved', 'rejected', 'suspended'].map((s) => ({ value: s, label: ta('ss_' + s) })), test: (s, v) => s.status === v }} />{open && <SellerDrawer seller={open} onClose={() => setSel(null)} />}</div>)
}
function SellerDrawer({ seller: s, onClose }: { seller: Seller; onClose: () => void }) {
  const { ta, can, date, db } = useAdmin(); const { submit, errors, msg, reset } = useSubmit(); const [mode, setMode] = useState<'reject' | 'suspend' | null>(null); const [reason, setReason] = useState(''); const [rate, setRate] = useState(String(s.commissionRate))
  const review = can('sellers.review')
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
            {s.status === 'pending' && <><button type="button" className="btn btn-primary" onClick={() => submit('sellers.review', { id: s.id, decision: 'approve' })}>{ta('sl_approve')}</button><button type="button" className="btn btn-outline" onClick={() => { reset(); setMode('reject') }}>{ta('sl_reject')}</button></>}
            {s.status === 'approved' && <button type="button" className="btn btn-outline" onClick={() => { reset(); setMode('suspend') }}>{ta('sl_suspend')}</button>}
            {s.status === 'suspended' && <button type="button" className="btn btn-primary" onClick={() => submit('sellers.reinstate', { id: s.id })}>{ta('sl_reinstate')}</button>}
          </div>
          {mode && <div className="mt-3"><TextArea label={mode === 'reject' ? ta('sl_reject_reason') : ta('sl_suspend_reason')} value={reason} onChange={setReason} error={errors.reason} rows={2} />
            <div className="flex gap-2"><button type="button" className="btn btn-accent" onClick={() => { const r = submit(mode === 'reject' ? 'sellers.review' : 'sellers.suspend', mode === 'reject' ? { id: s.id, decision: 'reject', reason } : { id: s.id, reason }); if (r.ok) { setMode(null); setReason('') } }}>{ta('confirm')}</button><button type="button" className="btn btn-ghost" onClick={() => setMode(null)}>{ta('cancel')}</button></div></div>}
        </div>)}
      {can('sellers.commission') && s.status !== 'rejected' && (
        <div className="border-t border-line pt-3"><h3 className="mb-1 text-base">{ta('sl_commission')}</h3><p className="mb-2 text-sm text-brown-soft">{ta('sl_commission_note')}</p>
          <TextField label={ta('f_rate')} value={rate} onChange={setRate} error={errors.rate} inputMode="decimal" />
          <button type="button" className="btn btn-primary" onClick={() => submit('sellers.setCommission', { id: s.id, rate: toNum(rate) })}>{ta('save')}</button></div>)}
    </Drawer>
  )
}

/* ---------- Commissions & reversements ---------- */
export function Commissions() {
  const { view, ta, money, can, run, say } = useAdmin(); const n = useNames()
  const rows = computePayouts(view); const paid = (k: string) => !!view.payouts[k]
  const cols: Col<(typeof rows)[number]>[] = [
    { key: 'month', label: ta('f_month'), sort: (a, b) => a.month.localeCompare(b.month), render: (r) => r.month },
    { key: 'seller', label: ta('f_seller'), text: (r) => n.seller(r.sellerId), render: (r) => n.seller(r.sellerId) },
    { key: 'orders', label: ta('f_orders'), num: true, render: (r) => r.orders },
    { key: 'gross', label: ta('f_gross'), num: true, sort: (a, b) => a.gross - b.gross, render: (r) => money(r.gross) },
    { key: 'comm', label: ta('f_commission'), num: true, render: (r) => money(r.commission) },
    { key: 'net', label: ta('f_net'), num: true, sort: (a, b) => a.net - b.net, render: (r) => <strong>{money(r.net)}</strong> },
    { key: 'status', label: ta('f_status'), render: (r) => <Badge tone={paid(r.key) ? 'ok' : 'warn'}>{paid(r.key) ? ta('pf_paid') : ta('pf_due')}</Badge> },
    ...(can('payouts.manage') ? [{ key: 'act', label: ta('actions'), render: (r: (typeof rows)[number]) => (paid(r.key) ? null : <button type="button" className="btn btn-outline !min-h-[36px]" onClick={() => { const x = run('payouts.markPaid', { key: r.key }); say(x.ok ? ta('ok_saved') : `${ta('err_' + x.code)} — ${x.message}`, x.ok ? 'ok' : 'err') }}>{ta('pf_pay')}</button>) }] : []),
  ]
  const tot = rows.reduce((a, r) => ({ gross: a.gross + r.gross, commission: a.commission + r.commission }), { gross: 0, commission: 0 })
  return (<div><p className="mb-3 text-sm text-brown-soft">{ta('pf_note')}</p><p className="mb-3 text-sm font-semibold">{ta('f_gross')} : {money(tot.gross)} · {ta('f_commission')} : {money(tot.commission)}</p><DataTable rows={rows} cols={cols} id={(r) => r.key} caption={ta('s_commissions')} /></div>)
}
