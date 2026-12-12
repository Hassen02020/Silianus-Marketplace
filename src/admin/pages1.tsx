// Pages : tableau de bord, commandes, clients.
import { useState } from 'react'
import { useApp } from '../store'
import { placeName } from '../data'
import { useAdmin } from './store'
import { orderSubtotal, orderTotal, ORDER_FLOW, stats } from './api.ts'
import { Badge, Card, DataTable, Drawer, ErrorBox, TextArea, download, toneOf, useSubmit, type Col } from './kit'
import type { DB, Order, OrderStatus } from './types.ts'

export const useNames = () => {
  const { lang, href } = useApp(); const { db } = useAdmin()
  return {
    lang, href,
    product: (slug: string) => { const p = db.products.find((x) => x.slug === slug); return p ? (lang === 'ar' ? p.nameAr : p.nameFr) : slug },
    seller: (id: string) => db.sellers.find((s) => s.id === id)?.name ?? id,
    customer: (id: string) => db.customers.find((c) => c.id === id)?.name ?? '—',
    gov: (id: string) => placeName(id, lang),
    category: (id: string) => { const c = db.categories.find((x) => x.id === id); return c ? (lang === 'ar' ? c.nameAr : c.nameFr) : id },
  }
}
export const userName = (db: DB, id: string) => db.users.find((u) => u.id === id)?.name ?? (id === 'system' ? 'Système' : id)

/* ---------- Tableau de bord ---------- */
export function Dashboard() {
  const { db, user, ta, money } = useAdmin(); const n = useNames()
  if (!user) return null
  const s = stats(db, user); const max = Math.max(1, ...s.weekly.map((w) => w.value))
  const kpis: [string, string][] = [[ta('kpi_revenue'), money(s.revenue)], [ta('kpi_orders'), String(s.orders)], [ta('kpi_basket'), money(s.avgBasket)], [ta('kpi_commission'), money(s.commission)]]
  const todo: [string, number, string][] = [[ta('kpi_sellers'), s.pendingSellers, '/admin/producteurs'], [ta('kpi_lowstock'), s.lowStock, '/admin/stocks'], [ta('kpi_reviews'), s.pendingReviews, '/admin/avis'], [ta('kpi_claims'), s.openClaims, '/admin/reclamations']]
  return (
    <div className="space-y-4">
      {user.role === 'vendor' && <p className="rounded-md bg-olive-soft px-3 py-2 text-sm" role="note">{ta('scope_vendor')}</p>}
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">{kpis.map(([k, v]) => <li key={k} className="rounded-lg border border-line bg-white p-4 shadow-card"><p className="text-sm text-brown-soft">{k}</p><p className="mt-1 break-words text-xl font-bold tabular-nums">{v}</p></li>)}</ul>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={ta('weekly')}>
          <svg viewBox="0 0 320 150" className="h-auto w-full" role="img" aria-label={`${ta('weekly')} : ${s.weekly.map((w) => `${w.label} ${money(w.value)}`).join(', ')}`}>
            {s.weekly.map((w, i) => { const h = Math.round((w.value / max) * 100); return <g key={w.label}><rect x={10 + i * 38} y={120 - h} width="26" height={h} rx="3" fill="#354C35" /><text x={23 + i * 38} y="138" textAnchor="middle" fontSize="9" fill="#5E5A4C">{w.label}</text></g> })}
            <line x1="6" y1="120" x2="314" y2="120" stroke="#DCD2BB" />
          </svg>
        </Card>
        <Card title={ta('by_status')}>
          <ul className="space-y-1 text-sm">{(Object.keys(ORDER_FLOW) as OrderStatus[]).map((k) => <li key={k} className="flex items-center justify-between border-b border-line py-1"><Badge tone={toneOf(k)}>{ta('st_' + k)}</Badge><span className="font-semibold tabular-nums">{s.byStatus[k] ?? 0}</span></li>)}</ul>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={ta('top')}>
          {s.top.length === 0 ? <p className="text-sm text-brown-soft">{ta('empty')}</p> : <ol className="space-y-1 text-sm">{s.top.map((t) => <li key={t.slug} className="flex justify-between gap-3 border-b border-line py-1"><span>{n.product(t.slug)} <span className="text-brown-soft">×{t.qty}</span></span><span className="tabular-nums">{money(t.amount)}</span></li>)}</ol>}
        </Card>
        {user.role !== 'vendor' && <Card title={ta('todo')}>
          <ul className="space-y-1 text-sm">{todo.map(([k, v, to]) => <li key={k} className="flex items-center justify-between border-b border-line py-1"><a className="underline" href={n.href(to)}>{k}</a><Badge tone={v ? 'warn' : 'ok'}>{v}</Badge></li>)}</ul>
        </Card>}
      </div>
    </div>
  )
}

/* ---------- Commandes ---------- */
export function Orders() {
  const { view, ta, money, date, can, run, say } = useAdmin(); const n = useNames(); const [openId, setOpenId] = useState<string | null>(null)
  const total = (o: Order) => orderTotal(o)
  const cols: Col<Order>[] = [
    { key: 'id', label: ta('f_id'), text: (o) => o.id, sort: (a, b) => a.id.localeCompare(b.id), render: (o) => <button type="button" className="font-semibold underline" onClick={() => setOpenId(o.id)}>{o.id}</button> },
    { key: 'date', label: ta('f_date'), sort: (a, b) => a.createdAt.localeCompare(b.createdAt), render: (o) => date(o.createdAt), text: (o) => o.createdAt },
    { key: 'cust', label: ta('f_customer'), text: (o) => n.customer(o.customerId), render: (o) => n.customer(o.customerId) },
    { key: 'gov', label: ta('f_gov'), text: (o) => n.gov(o.governorate), render: (o) => n.gov(o.governorate) },
    { key: 'status', label: ta('f_status'), text: (o) => ta('st_' + o.status), render: (o) => <Badge tone={toneOf(o.status)}>{ta('st_' + o.status)}</Badge> },
    { key: 'pay', label: ta('f_payment'), render: (o) => <Badge tone={toneOf(o.payment.status)}>{ta('pay_' + o.payment.status)}</Badge> },
    { key: 'total', label: ta('f_total'), num: true, sort: (a, b) => total(a) - total(b), render: (o) => money(total(o)) },
  ]
  const open = view.orders.find((o) => o.id === openId)
  return (
    <div>
      {can('orders.export') && <div className="mb-3"><button type="button" className="btn btn-outline" onClick={() => { const r = run('orders.export'); if (r.ok) download('commandes-demo.csv', String(r.data)); else say(r.message, 'err') }}>{ta('o_export')}</button></div>}
      <DataTable rows={[...view.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt))} cols={cols} id={(o) => o.id} caption={ta('s_commandes')}
        filter={{ label: ta('f_status'), options: (Object.keys(ORDER_FLOW) as OrderStatus[]).map((s) => ({ value: s, label: ta('st_' + s) })), test: (o, v) => o.status === v }} />
      {open && <OrderDrawer order={open} onClose={() => setOpenId(null)} />}
    </div>
  )
}
function OrderDrawer({ order: o, onClose }: { order: Order; onClose: () => void }) {
  const { db, ta, money, date, can } = useAdmin(); const n = useNames(); const { submit, errors, msg, reset } = useSubmit(); const [reason, setReason] = useState(''); const [cancelling, setCancelling] = useState(false)
  const next = ORDER_FLOW[o.status].filter((s) => s !== 'cancelled' && (s !== 'returned' || can('orders.refund')))
  const canMove = can('orders.update') && next.length > 0
  const canCancel = can('orders.cancel') && ORDER_FLOW[o.status].includes('cancelled')
  return (
    <Drawer title={`${ta('s_commandes')} ${o.id}`} onClose={onClose} wide>
      <ErrorBox msg={msg} />
      <p className="mb-3 flex flex-wrap items-center gap-2"><Badge tone={toneOf(o.status)}>{ta('st_' + o.status)}</Badge><Badge tone={toneOf(o.payment.status)}>{ta('pay_' + o.payment.status)}</Badge><span className="text-sm text-brown-soft">{ta('o_cod')}</span></p>
      <dl className="mb-4 grid grid-cols-2 gap-2 text-sm"><dt className="text-brown-soft">{ta('f_customer')}</dt><dd>{n.customer(o.customerId)}</dd><dt className="text-brown-soft">{ta('f_gov')}</dt><dd>{n.gov(o.governorate)}</dd><dt className="text-brown-soft">{ta('f_date')}</dt><dd>{date(o.createdAt)}</dd>{o.note && <><dt className="text-brown-soft">{ta('note')}</dt><dd>{o.note}</dd></>}</dl>
      <h3 className="mb-2 text-base">{ta('o_lines')}</h3>
      <div className="mb-3 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-start"><th className="px-2 py-1 text-start">{ta('f_product')}</th><th className="px-2 py-1 text-start">{ta('f_qty')}</th><th className="px-2 py-1 text-start">{ta('f_unit')}</th><th className="px-2 py-1 text-start">{ta('f_rate')}</th></tr></thead>
        <tbody>{o.lines.map((l, i) => <tr key={i} className="border-t border-line"><td className="px-2 py-1">{n.product(l.slug)}</td><td className="px-2 py-1">{l.qty}</td><td className="px-2 py-1 tabular-nums">{money(l.unit)}</td><td className="px-2 py-1">{can('commissions.view') ? l.rate : '—'}</td></tr>)}</tbody></table></div>
      <dl className="mb-4 grid grid-cols-2 gap-1 text-sm tabular-nums"><dt>{ta('o_lines')}</dt><dd>{money(orderSubtotal(o))}</dd>{o.discount > 0 && <><dt>{ta('f_discount')}</dt><dd>−{money(o.discount)}</dd></>}<dt>{ta('f_shipping')}</dt><dd>{money(o.shipping)}</dd><dt className="font-bold">{ta('f_total')}</dt><dd className="font-bold">{money(orderTotal(o))}</dd></dl>
      {canMove || canCancel ? (
        <div className="mb-4 border-t border-line pt-3"><h3 className="mb-2 text-base">{ta('o_transition')}</h3>
          <div className="flex flex-wrap gap-2">{(canMove ? next : []).map((s) => <button key={s} type="button" className="btn btn-primary" onClick={() => submit('orders.setStatus', { id: o.id, to: s })}>{ta('st_' + s)}</button>)}
            {canCancel && !cancelling && <button type="button" className="btn btn-outline" onClick={() => { setCancelling(true); reset() }}>{ta('o_cancel')}</button>}</div>
          {cancelling && <div className="mt-3"><TextArea label={ta('o_cancel_reason')} value={reason} onChange={setReason} error={errors.reason} rows={2} />
            <div className="flex gap-2"><button type="button" className="btn btn-accent" onClick={() => { const r = submit('orders.cancel', { id: o.id, reason }); if (r.ok) { setCancelling(false); setReason('') } }}>{ta('confirm')}</button><button type="button" className="btn btn-ghost" onClick={() => setCancelling(false)}>{ta('cancel')}</button></div></div>}
        </div>) : <p className="mb-4 text-sm text-brown-soft">{ta('o_none_next')}</p>}
      <h3 className="mb-2 text-base">{ta('o_history')}</h3>
      <ol className="space-y-1 text-sm">{o.history.map((h, i) => <li key={i} className="border-b border-line py-1">{date(h.at)} — {h.from ? `${ta('st_' + h.from)} → ` : ''}{ta('st_' + h.to)} <span className="text-brown-soft">({userName(db, h.by)})</span></li>)}</ol>
    </Drawer>
  )
}

/* ---------- Clients ---------- */
export function Customers() {
  const { view, ta, money, date } = useAdmin(); const n = useNames()
  const rows = view.customers.map((c) => { const os = view.orders.filter((o) => o.customerId === c.id && o.status !== 'cancelled'); return { ...c, count: os.length, spent: os.reduce((a, o) => a + orderTotal(o), 0) } })
  const cols: Col<(typeof rows)[number]>[] = [
    { key: 'name', label: ta('f_name'), text: (c) => c.name, sort: (a, b) => a.name.localeCompare(b.name), render: (c) => c.name },
    { key: 'phone', label: ta('f_phone'), text: (c) => c.phone, render: (c) => <bdi dir="ltr">{c.phone}</bdi> },
    { key: 'gov', label: ta('f_gov'), text: (c) => n.gov(c.governorate), render: (c) => n.gov(c.governorate) },
    { key: 'since', label: ta('f_date'), render: (c) => date(c.createdAt), sort: (a, b) => a.createdAt.localeCompare(b.createdAt) },
    { key: 'count', label: ta('f_orders'), num: true, sort: (a, b) => a.count - b.count, render: (c) => c.count },
    { key: 'spent', label: ta('f_total'), num: true, sort: (a, b) => a.spent - b.spent, render: (c) => money(c.spent) },
  ]
  return <div><p className="mb-3 text-sm text-brown-soft">{ta('c_demo')}</p><DataTable rows={rows} cols={cols} id={(c) => c.id} caption={ta('s_clients')} /></div>
}
