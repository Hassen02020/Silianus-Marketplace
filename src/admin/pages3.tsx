// Pages : livraisons, promotions (coupons + campagnes), avis, réclamations, contenus, traductions, paramètres, audit, utilisateurs.
import { useState } from 'react'
import { governorates } from '../data'
import { dict } from '../i18n'
import { useAdmin } from './store'
import { translationGaps } from './api.ts'
import { ROLES } from './rbac.ts'
import { Badge, Card, CheckField, DataTable, Drawer, ErrorBox, SelectField, TextArea, TextField, download, fromMillimes, toInt, toMillimes, toNum, toneOf, useSubmit, type Col } from './kit'
import { useNames } from './pages1'
import type { AuditEntry, Campaign, Claim, ContentBlock, Coupon, Review } from './types.ts'

/* ---------- Livraisons ---------- */
export function Shipping() {
  const { db, ta, can, money, run, say } = useAdmin(); const n = useNames(); const [vals, setVals] = useState<Record<string, string>>({}); const edit = can('shipping.edit')
  const rows = governorates.map((g) => ({ id: g.id, fee: db.settings.fees[g.id] ?? 0 }))
  const save = (id: string) => { const r = run('shipping.setFee', { gov: id, fee: toMillimes(vals[id] ?? '') }); say(r.ok ? ta('ok_saved') : `${ta('err_' + r.code)} — ${r.message}`, r.ok ? 'ok' : 'err') }
  const cols: Col<(typeof rows)[number]>[] = [
    { key: 'gov', label: ta('f_gov'), text: (r) => n.gov(r.id), render: (r) => n.gov(r.id) },
    { key: 'fee', label: ta('f_fee'), num: true, render: (r) => money(r.fee) },
    ...(edit ? [{ key: 'edit', label: ta('actions'), render: (r: (typeof rows)[number]) => <div className="flex items-end gap-2"><label className="sr-only" htmlFor={'fee-' + r.id}>{ta('f_fee')} {n.gov(r.id)}</label><input id={'fee-' + r.id} inputMode="decimal" className="min-h-[40px] w-28 rounded-md border-[1.5px] border-line px-2" value={vals[r.id] ?? fromMillimes(r.fee)} onChange={(e) => setVals({ ...vals, [r.id]: e.target.value })} /><button type="button" className="btn btn-outline !min-h-[40px]" onClick={() => save(r.id)}>{ta('save')}</button></div> }] : []),
  ]
  return (<div><p className="mb-1 text-sm text-brown-soft">{ta('sh_note')}</p><p className="mb-3 text-sm font-semibold">{ta('sh_free')} : {money(db.settings.freeShippingFrom)}</p><DataTable rows={rows} cols={cols} id={(r) => r.id} caption={ta('s_livraisons')} searchable={false} /></div>)
}

/* ---------- Promotions ---------- */
interface CouponForm { code: string; type: 'percent' | 'fixed'; value: string; minSubtotal: string; validFrom: string; validTo: string; usageLimit: string; active: boolean; isNew: boolean }
export function Promotions() {
  const { db, ta, can, money, run, say } = useAdmin(); const n = useNames(); const edit = can('promotions.edit')
  const [cf, setCf] = useState<CouponForm | null>(null); const [cp, setCp] = useState<{ id: string; name: string; percent: string; from: string; to: string; categories: string[]; active: boolean } | null>(null); const { submit, errors, msg, reset } = useSubmit()
  const res = (r: ReturnType<typeof run>) => say(r.ok ? ta('ok_saved') : `${ta('err_' + r.code)} — ${r.message}`, r.ok ? 'ok' : 'err')
  const couponCols: Col<Coupon>[] = [
    { key: 'code', label: ta('f_code'), text: (c) => c.code, render: (c) => <strong>{c.code}</strong> },
    { key: 'val', label: ta('f_value'), render: (c) => (c.type === 'percent' ? `${c.value} %` : money(c.value)) },
    { key: 'valid', label: `${ta('f_from')} / ${ta('f_to')}`, render: (c) => `${c.validFrom} → ${c.validTo}` },
    { key: 'used', label: ta('f_used'), num: true, render: (c) => `${c.used}/${c.usageLimit}` },
    { key: 'st', label: ta('f_status'), render: (c) => <Badge tone={c.active ? 'ok' : 'mute'}>{c.active ? ta('active') : ta('inactive')}</Badge> },
    ...(edit ? [{ key: 'act', label: ta('actions'), render: (c: Coupon) => <div className="flex flex-wrap gap-1">
      <button type="button" className="btn btn-ghost !min-h-[36px]" onClick={() => { reset(); setCf({ code: c.code, type: c.type, value: c.type === 'percent' ? String(c.value) : fromMillimes(c.value), minSubtotal: fromMillimes(c.minSubtotal), validFrom: c.validFrom, validTo: c.validTo, usageLimit: String(c.usageLimit), active: c.active, isNew: false }) }}>{ta('edit')}</button>
      <button type="button" className="btn btn-ghost !min-h-[36px]" onClick={() => res(run('coupons.toggle', { code: c.code }))}>{ta('pr_toggle')}</button>
      <button type="button" className="btn btn-ghost !min-h-[36px] text-err" onClick={() => res(run('coupons.delete', { code: c.code }))}>{ta('delete')}</button></div> }] : []),
  ]
  const campCols: Col<Campaign>[] = [
    { key: 'name', label: ta('f_name'), text: (c) => c.name, render: (c) => c.name }, { key: 'pct', label: ta('f_value'), render: (c) => `${c.percent} %` },
    { key: 'cats', label: ta('pr_cats'), render: (c) => c.categories.map((x) => n.category(x)).join(', ') || '—' }, { key: 'valid', label: `${ta('f_from')} / ${ta('f_to')}`, render: (c) => `${c.from} → ${c.to}` },
    { key: 'st', label: ta('f_status'), render: (c) => <Badge tone={c.active ? 'ok' : 'mute'}>{c.active ? ta('active') : ta('inactive')}</Badge> },
    ...(edit ? [{ key: 'act', label: ta('actions'), render: (c: Campaign) => <div className="flex gap-1"><button type="button" className="btn btn-ghost !min-h-[36px]" onClick={() => { reset(); setCp({ id: c.id, name: c.name, percent: String(c.percent), from: c.from, to: c.to, categories: c.categories, active: c.active }) }}>{ta('edit')}</button><button type="button" className="btn btn-ghost !min-h-[36px]" onClick={() => res(run('campaigns.toggle', { id: c.id }))}>{ta('pr_toggle')}</button></div> }] : []),
  ]
  return (
    <div className="space-y-6"><p className="text-sm text-brown-soft">{ta('pr_note')}</p>
      <Card title={ta('pr_coupons')} actions={edit && <button type="button" className="btn btn-primary" onClick={() => { reset(); setCf({ code: '', type: 'percent', value: '', minSubtotal: '0', validFrom: '2026-12-12', validTo: '2027-12-31', usageLimit: '100', active: true, isNew: true }) }}>{ta('pr_new_coupon')}</button>}>
        <DataTable rows={db.coupons} cols={couponCols} id={(c) => c.code} caption={ta('pr_coupons')} searchable={false} /></Card>
      <Card title={ta('pr_campaigns')} actions={edit && <button type="button" className="btn btn-primary" onClick={() => { reset(); setCp({ id: '', name: '', percent: '10', from: '2026-12-20', to: '2027-01-10', categories: [], active: false }) }}>{ta('pr_new_campaign')}</button>}>
        <DataTable rows={db.campaigns} cols={campCols} id={(c) => c.id} caption={ta('pr_campaigns')} searchable={false} /></Card>
      {cf && <Drawer title={cf.isNew ? ta('pr_new_coupon') : cf.code} onClose={() => setCf(null)}><ErrorBox msg={msg} />
        <TextField label={ta('f_code')} value={cf.code} onChange={(v) => setCf({ ...cf, code: v })} disabled={!cf.isNew} error={errors.code} />
        <SelectField label={ta('f_type')} value={cf.type} onChange={(v) => setCf({ ...cf, type: v as 'percent' | 'fixed' })} options={[{ value: 'percent', label: ta('pr_percent') }, { value: 'fixed', label: ta('pr_fixed') }]} />
        <TextField label={cf.type === 'percent' ? '% (1–90)' : ta('pr_fixed')} value={cf.value} onChange={(v) => setCf({ ...cf, value: v })} error={errors.value} inputMode="decimal" />
        <TextField label={ta('f_min')} value={cf.minSubtotal} onChange={(v) => setCf({ ...cf, minSubtotal: v })} error={errors.minSubtotal} inputMode="decimal" />
        <TextField label={ta('f_from')} value={cf.validFrom} onChange={(v) => setCf({ ...cf, validFrom: v })} error={errors.validFrom} /><TextField label={ta('f_to')} value={cf.validTo} onChange={(v) => setCf({ ...cf, validTo: v })} error={errors.validTo} />
        <TextField label={ta('f_limit')} value={cf.usageLimit} onChange={(v) => setCf({ ...cf, usageLimit: v })} error={errors.usageLimit} inputMode="numeric" />
        <CheckField label={ta('active')} checked={cf.active} onChange={(v) => setCf({ ...cf, active: v })} />
        <button type="button" className="btn btn-primary" onClick={() => { const r = submit('coupons.save', { code: cf.code, type: cf.type, value: cf.type === 'percent' ? toInt(cf.value) : toMillimes(cf.value), minSubtotal: toMillimes(cf.minSubtotal), validFrom: cf.validFrom, validTo: cf.validTo, usageLimit: toInt(cf.usageLimit), active: cf.active }); if (r.ok) setCf(null) }}>{ta('save')}</button></Drawer>}
      {cp && <Drawer title={cp.id ? cp.name : ta('pr_new_campaign')} onClose={() => setCp(null)}><ErrorBox msg={msg} />
        <TextField label={ta('pr_name')} value={cp.name} onChange={(v) => setCp({ ...cp, name: v })} error={errors.name} /><TextField label="% (1–50)" value={cp.percent} onChange={(v) => setCp({ ...cp, percent: v })} error={errors.percent} inputMode="numeric" />
        <TextField label={ta('f_from')} value={cp.from} onChange={(v) => setCp({ ...cp, from: v })} error={errors.from} /><TextField label={ta('f_to')} value={cp.to} onChange={(v) => setCp({ ...cp, to: v })} error={errors.to} />
        <fieldset className="mb-3"><legend className="mb-1 text-sm font-semibold">{ta('pr_cats')}</legend>{db.categories.map((c) => <CheckField key={c.id} label={n.category(c.id)} checked={cp.categories.includes(c.id)} onChange={(v) => setCp({ ...cp, categories: v ? [...cp.categories, c.id] : cp.categories.filter((x) => x !== c.id) })} />)}</fieldset>
        <CheckField label={ta('active')} checked={cp.active} onChange={(v) => setCp({ ...cp, active: v })} />
        <button type="button" className="btn btn-primary" onClick={() => { const r = submit('campaigns.save', { id: cp.id || undefined, name: cp.name, percent: toInt(cp.percent), from: cp.from, to: cp.to, categories: cp.categories, active: cp.active }); if (r.ok) setCp(null) }}>{ta('save')}</button></Drawer>}
    </div>
  )
}

/* ---------- Avis ---------- */
export function Reviews() {
  const { db, ta, can, date, run, say } = useAdmin(); const n = useNames(); const edit = can('reviews.moderate')
  const mod = (id: string, decision: 'approve' | 'reject') => { const r = run('reviews.moderate', { id, decision }); say(r.ok ? ta('ok_saved') : `${ta('err_' + r.code)} — ${r.message}`, r.ok ? 'ok' : 'err') }
  const cols: Col<Review>[] = [
    { key: 'date', label: ta('f_date'), sort: (a, b) => a.at.localeCompare(b.at), render: (r) => date(r.at) }, { key: 'prod', label: ta('f_product'), text: (r) => n.product(r.slug), render: (r) => n.product(r.slug) },
    { key: 'author', label: ta('f_author'), text: (r) => r.author, render: (r) => r.author },
    { key: 'text', label: ta('f_text'), text: (r) => r.text, render: (r) => <span>{r.text}</span> },   // texte affiché en TEXTE (React échappe) : le HTML saisi reste inerte
    { key: 'st', label: ta('f_status'), text: (r) => ta('rv_' + r.status), render: (r) => <Badge tone={toneOf(r.status)}>{ta('rv_' + r.status)}</Badge> },
    ...(edit ? [{ key: 'act', label: ta('actions'), render: (r: Review) => r.status === 'pending' ? <div className="flex gap-1"><button type="button" className="btn btn-outline !min-h-[36px]" onClick={() => mod(r.id, 'approve')}>{ta('rv_approve')}</button><button type="button" className="btn btn-ghost !min-h-[36px] text-err" onClick={() => mod(r.id, 'reject')}>{ta('rv_reject')}</button></div> : null }] : []),
  ]
  return (<div><p className="mb-3 text-sm text-brown-soft">{ta('rv_demo')}</p><DataTable rows={db.reviews} cols={cols} id={(r) => r.id} caption={ta('s_avis')} filter={{ label: ta('f_status'), options: ['pending', 'approved', 'rejected'].map((s) => ({ value: s, label: ta('rv_' + s) })), test: (r, v) => r.status === v }} /></div>)
}

/* ---------- Réclamations ---------- */
export function Claims() {
  const { db, ta, can, date } = useAdmin(); const [sel, setSel] = useState<string | null>(null); const edit = can('claims.handle'); const { submit, errors, msg, reset } = useSubmit(); const [reply, setReply] = useState('')
  const cols: Col<Claim>[] = [
    { key: 'id', label: ta('f_id'), text: (c) => c.id, render: (c) => <button type="button" className="font-semibold underline" onClick={() => { reset(); setReply(''); setSel(c.id) }}>{c.id}</button> },
    { key: 'date', label: ta('f_date'), sort: (a, b) => a.at.localeCompare(b.at), render: (c) => date(c.at) }, { key: 'order', label: ta('s_commandes'), text: (c) => c.orderId, render: (c) => c.orderId },
    { key: 'subject', label: ta('f_subject'), text: (c) => c.subject, render: (c) => c.subject }, { key: 'st', label: ta('f_status'), text: (c) => ta('cl_' + c.status), render: (c) => <Badge tone={toneOf(c.status)}>{ta('cl_' + c.status)}</Badge> },
  ]
  const c = db.claims.find((x) => x.id === sel)
  return (<div><DataTable rows={db.claims} cols={cols} id={(x) => x.id} caption={ta('s_reclamations')} filter={{ label: ta('f_status'), options: ['open', 'in_progress', 'resolved', 'rejected'].map((s) => ({ value: s, label: ta('cl_' + s) })), test: (x, v) => x.status === v }} />
    {c && <Drawer title={`${c.id} — ${c.subject}`} onClose={() => setSel(null)}><ErrorBox msg={msg} />
      <p className="mb-3 flex items-center gap-2"><Badge tone={toneOf(c.status)}>{ta('cl_' + c.status)}</Badge><span className="text-sm text-brown-soft">{ta('s_commandes')} {c.orderId} · {db.customers.find((x) => x.id === c.customerId)?.name}</span></p>
      {c.reply && <p className="mb-3 rounded-md bg-olive-soft p-3 text-sm"><strong>{ta('f_reply')} :</strong> {c.reply}</p>}
      {edit && (c.status === 'open' || c.status === 'in_progress') && <div>
        <TextArea label={ta('cl_reply')} value={reply} onChange={setReply} error={errors.reply} rows={3} />
        <div className="flex flex-wrap gap-2">
          {c.status === 'open' && <button type="button" className="btn btn-primary" onClick={() => submit('claims.update', { id: c.id, status: 'in_progress' })}>{ta('cl_take')}</button>}
          {c.status === 'in_progress' && <button type="button" className="btn btn-primary" onClick={() => submit('claims.update', { id: c.id, status: 'resolved', reply })}>{ta('cl_resolve')}</button>}
          <button type="button" className="btn btn-outline" onClick={() => submit('claims.update', { id: c.id, status: 'rejected', reply })}>{ta('cl_reject')}</button>
        </div>
</div>}
    </Drawer>}</div>)
}

/* ---------- Contenus ---------- */
export function Contents() {
  const { db, ta, can, date } = useAdmin(); const [f, setF] = useState<{ key: string; fr: string; ar: string; status: 'draft' | 'published'; isNew: boolean } | null>(null); const { submit, errors, msg, reset } = useSubmit()
  const cols: Col<ContentBlock>[] = [
    { key: 'key', label: ta('f_key'), text: (c) => c.key, render: (c) => <code>{c.key}</code> }, { key: 'fr', label: ta('f_fr'), text: (c) => c.fr, render: (c) => c.fr }, { key: 'ar', label: ta('f_ar'), text: (c) => c.ar, render: (c) => <span dir="rtl">{c.ar}</span> },
    { key: 'st', label: ta('f_status'), render: (c) => <Badge tone={c.status === 'published' ? 'ok' : 'mute'}>{ta('c_' + c.status)}</Badge> }, { key: 'at', label: ta('f_date'), render: (c) => date(c.updatedAt) },
    { key: 'act', label: ta('actions'), render: (c) => <button type="button" className="btn btn-ghost !min-h-[36px]" onClick={() => { reset(); setF({ key: c.key, fr: c.fr, ar: c.ar, status: c.status, isNew: false }) }}>{ta('edit')}</button> },
  ]
  return (<div><p className="mb-3 text-sm text-brown-soft">{ta('ct_note')}</p>{can('content.edit') && <div className="mb-3"><button type="button" className="btn btn-primary" onClick={() => { reset(); setF({ key: '', fr: '', ar: '', status: 'draft', isNew: true }) }}>{ta('ct_new')}</button></div>}
    <DataTable rows={db.content} cols={cols} id={(c) => c.key} caption={ta('s_contenus')} />
    {f && <Drawer title={f.isNew ? ta('ct_new') : f.key} onClose={() => setF(null)}><ErrorBox msg={msg} />
      <TextField label={ta('f_key')} value={f.key} onChange={(v) => setF({ ...f, key: v })} disabled={!f.isNew} error={errors.key} /><TextArea label={ta('f_fr')} value={f.fr} onChange={(v) => setF({ ...f, fr: v })} error={errors.fr} /><TextArea label={ta('f_ar')} value={f.ar} onChange={(v) => setF({ ...f, ar: v })} error={errors.ar} dir="rtl" />
      <SelectField label={ta('f_status')} value={f.status} onChange={(v) => setF({ ...f, status: v as 'draft' | 'published' })} options={[{ value: 'draft', label: ta('c_draft') }, { value: 'published', label: ta('c_published') }]} />
      <button type="button" className="btn btn-primary" onClick={() => { const r = submit('content.save', { key: f.key, fr: f.fr, ar: f.ar, status: f.status }); if (r.ok) setF(null) }}>{ta('save')}</button></Drawer>}</div>)
}

/* ---------- Traductions ---------- */
export function Translations() {
  const { db, ta } = useAdmin(); const [all, setAll] = useState(false); const [sel, setSel] = useState<string | null>(null); const [val, setVal] = useState(''); const { submit, errors, msg, reset } = useSubmit()
  const gaps = translationGaps(db)
  const keys = Object.keys(dict.fr).map((key) => ({ key, fr: db.translations.fr[key] ?? dict.fr[key], ar: db.translations.ar[key] ?? dict.ar[key] ?? '', issue: gaps.find((g) => g.key === key)?.issue }))
  const rows = all ? keys : keys.filter((k) => k.issue)
  const cols: Col<(typeof keys)[number]>[] = [
    { key: 'key', label: ta('f_key'), text: (r) => r.key, render: (r) => <code>{r.key}</code> }, { key: 'fr', label: ta('f_fr'), text: (r) => r.fr, render: (r) => r.fr }, { key: 'ar', label: ta('f_ar'), text: (r) => r.ar, render: (r) => <span dir="rtl">{r.ar || '—'}</span> },
    { key: 'issue', label: ta('f_issue'), render: (r) => (r.issue ? <Badge tone="warn">{r.issue}</Badge> : <Badge tone="ok">OK</Badge>) },
    { key: 'act', label: ta('actions'), render: (r) => <button type="button" className="btn btn-ghost !min-h-[36px]" onClick={() => { reset(); setVal(r.ar); setSel(r.key) }}>{ta('tr_edit')}</button> },
  ]
  const cur = keys.find((k) => k.key === sel)
  return (<div><p className="mb-3 text-sm text-brown-soft">{ta('tr_note')}</p><div className="mb-3"><CheckField label={ta('tr_all')} checked={all} onChange={setAll} /><p className="text-sm font-semibold">{ta('tr_gaps')} : {gaps.length}</p></div>
    <DataTable rows={rows} cols={cols} id={(r) => r.key} caption={ta('s_traductions')} />
    {cur && <Drawer title={cur.key} onClose={() => setSel(null)}><ErrorBox msg={msg} /><p className="mb-3 text-sm"><strong>{ta('f_fr')} :</strong> {cur.fr}</p><TextArea label={ta('f_ar')} value={val} onChange={setVal} error={errors.value} dir="rtl" />
      <button type="button" className="btn btn-primary" onClick={() => { const r = submit('translations.save', { lang: 'ar', key: cur.key, value: val }); if (r.ok) setSel(null) }}>{ta('save')}</button></Drawer>}</div>)
}

/* ---------- Paramètres ---------- */
export function SettingsPage() {
  const { db, ta, can } = useAdmin(); const edit = can('settings.edit'); const { submit, errors, msg } = useSubmit()
  const [free, setFree] = useState(fromMillimes(db.settings.freeShippingFrom)); const [comm, setComm] = useState(String(db.settings.defaultCommission)); const [cod, setCod] = useState(db.settings.codEnabled)
  return (<div className="max-w-xl"><Card><ErrorBox msg={msg} />
    <TextField label={ta('se_free')} value={free} onChange={setFree} error={errors.freeShippingFrom} inputMode="decimal" disabled={!edit} /><TextField label={ta('se_default_comm')} value={comm} onChange={setComm} error={errors.defaultCommission} inputMode="decimal" disabled={!edit} />
    <CheckField label={ta('se_cod')} checked={cod} onChange={setCod} disabled={!edit} />
    <div className="mb-4 rounded-md bg-beige-soft p-3 text-sm"><p className="font-semibold">{ta('se_online')}</p><p>{ta('se_online_off')}</p></div>
    {edit && <button type="button" className="btn btn-primary" onClick={() => submit('settings.save', { freeShippingFrom: toMillimes(free), defaultCommission: toNum(comm), codEnabled: cod, onlinePaymentsEnabled: false })}>{ta('save')}</button>}</Card></div>)
}

/* ---------- Journal d'audit ---------- */
export function Audit() {
  const { db, ta, date, can, run, say } = useAdmin(); const [sel, setSel] = useState<AuditEntry | null>(null)
  const cols: Col<AuditEntry>[] = [
    { key: 'at', label: ta('f_date'), sort: (a, b) => a.at.localeCompare(b.at), render: (a) => date(a.at), text: (a) => a.at },
    { key: 'actor', label: ta('f_actor'), text: (a) => a.actorName, render: (a) => a.actorName }, { key: 'role', label: ta('role'), text: (a) => ta('r_' + a.role), render: (a) => ta('r_' + a.role) },
    { key: 'action', label: ta('f_action'), text: (a) => a.action + a.entityId, render: (a) => <button type="button" className="text-start font-semibold underline" onClick={() => setSel(a)}>{a.action}</button> },
    { key: 'entity', label: ta('f_entity'), text: (a) => a.entity + ' ' + a.entityId, render: (a) => `${a.entity} ${a.entityId}` },
    { key: 'res', label: ta('f_result'), render: (a) => <Badge tone={a.outcome === 'ok' ? 'ok' : 'err'}>{a.outcome === 'ok' ? ta('o_ok') : ta('o_denied')}</Badge> },
    { key: 'sum', label: ta('f_summary'), text: (a) => a.summary, render: (a) => a.summary },
  ]
  return (<div><p className="mb-3 text-sm text-brown-soft">{ta('au_note')}</p>{can('audit.view') && <div className="mb-3"><button type="button" className="btn btn-outline" onClick={() => { const r = run('audit.export'); if (r.ok) download('audit-demo.csv', String(r.data)); else say(r.message, 'err') }}>{ta('au_export')}</button></div>}
    <DataTable rows={[...db.audit].reverse()} cols={cols} id={(a) => a.id} caption={ta('s_audit')} filter={{ label: ta('f_result'), options: [{ value: 'ok', label: ta('o_ok') }, { value: 'denied', label: ta('o_denied') }], test: (a, v) => a.outcome === v }} />
    {sel && <Drawer title={sel.action} onClose={() => setSel(null)}><dl className="grid grid-cols-2 gap-2 text-sm"><dt>{ta('f_date')}</dt><dd>{date(sel.at)}</dd><dt>{ta('f_actor')}</dt><dd>{sel.actorName}</dd><dt>{ta('f_entity')}</dt><dd>{sel.entity} {sel.entityId}</dd><dt>{ta('f_summary')}</dt><dd>{sel.summary}</dd><dt>{ta('au_before')}</dt><dd className="break-words">{sel.before ?? '—'}</dd><dt>{ta('au_after')}</dt><dd className="break-words">{sel.after ?? '—'}</dd></dl></Drawer>}</div>)
}

/* ---------- Utilisateurs & rôles ---------- */
export function Users() {
  const { db, ta, can, run, say } = useAdmin(); const [sel, setSel] = useState<string | null>(null); const { submit, errors, msg, reset } = useSubmit(); const [role, setRole] = useState('admin'); const [sid, setSid] = useState(''); const [confirmReset, setConfirmReset] = useState(false)
  const cols: Col<(typeof db.users)[number]>[] = [
    { key: 'name', label: ta('f_name'), text: (u) => u.name, render: (u) => u.name }, { key: 'email', label: ta('f_email'), text: (u) => u.email, render: (u) => <bdi dir="ltr">{u.email}</bdi> },
    { key: 'role', label: ta('role'), text: (u) => ta('r_' + u.role), render: (u) => <Badge tone="mute">{ta('r_' + u.role)}</Badge> }, { key: 'seller', label: ta('f_seller'), render: (u) => u.sellerId ? db.sellers.find((s) => s.id === u.sellerId)?.name ?? u.sellerId : '—' },
    { key: 'st', label: ta('f_status'), render: (u) => <Badge tone={u.active ? 'ok' : 'err'}>{u.active ? ta('active') : ta('inactive')}</Badge> },
    { key: 'act', label: ta('actions'), render: (u) => <div className="flex gap-1"><button type="button" className="btn btn-ghost !min-h-[36px]" onClick={() => { reset(); setRole(u.role); setSid(u.sellerId ?? ''); setSel(u.id) }}>{ta('us_role')}</button>
      <button type="button" className="btn btn-ghost !min-h-[36px]" onClick={() => { const r = run('users.setActive', { id: u.id, active: !u.active }); say(r.ok ? ta('ok_saved') : `${ta('err_' + r.code)} — ${r.message}`, r.ok ? 'ok' : 'err') }}>{ta('us_toggle')}</button></div> },
  ]
  const u = db.users.find((x) => x.id === sel)
  return (<div className="space-y-6"><DataTable rows={db.users} cols={cols} id={(x) => x.id} caption={ta('s_utilisateurs')} />
    {u && <Drawer title={u.name} onClose={() => setSel(null)}><ErrorBox msg={msg} />
      <SelectField label={ta('role')} value={role} onChange={setRole} options={ROLES.map((r) => ({ value: r, label: ta('r_' + r) }))} error={errors.role} />
      {role === 'vendor' && <SelectField label={ta('us_seller')} value={sid} onChange={setSid} options={[{ value: '', label: '—' }, ...db.sellers.filter((s) => s.status === 'approved').map((s) => ({ value: s.id, label: s.name }))]} error={errors.sellerId} />}
      <button type="button" className="btn btn-primary" onClick={() => { const r = submit('users.setRole', { id: u.id, role, sellerId: sid || undefined }); if (r.ok) setSel(null) }}>{ta('save')}</button></Drawer>}
    {can('system.reset') && <Card title={ta('us_reset')}><p className="mb-3 text-sm text-brown-soft">{ta('us_reset_note')}</p>
      {!confirmReset ? <button type="button" className="btn btn-outline" onClick={() => setConfirmReset(true)}>{ta('us_reset')}</button> : <div className="flex gap-2"><button type="button" className="btn btn-accent" onClick={() => { const r = run('system.reset'); setConfirmReset(false); say(r.ok ? ta('ok_saved') : r.message, r.ok ? 'ok' : 'err') }}>{ta('us_reset_confirm')}</button><button type="button" className="btn btn-ghost" onClick={() => setConfirmReset(false)}>{ta('cancel')}</button></div>}</Card>}</div>)
}
