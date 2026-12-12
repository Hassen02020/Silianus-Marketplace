// Composants de base du back-office : tableau de données, tiroir modal accessible, champs de formulaire, badges, soumission d'actions.
import { useId, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useModal } from '../useModal'
import { useAdmin } from './store'
import type { Result } from './types.ts'

const TONES: Record<string, string> = { ok: 'bg-olive-soft text-ok', warn: 'bg-[#F6E8C8] text-warn', err: 'bg-[#F4DCD6] text-err', mute: 'bg-beige-soft text-brown-soft' }
export const Badge = ({ tone = 'mute', children }: { tone?: 'ok' | 'warn' | 'err' | 'mute'; children: ReactNode }) => <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONES[tone]}`}>{children}</span>
export const toneOf = (s: string): 'ok' | 'warn' | 'err' | 'mute' => (['delivered', 'collected', 'published', 'approved', 'resolved', 'verified', 'received', 'ok'].includes(s) ? 'ok' : ['new', 'pending', 'pending_review', 'open', 'in_progress', 'preparing', 'confirmed', 'shipped', 'ordered', 'partial'].includes(s) ? 'warn' : ['cancelled', 'returned', 'rejected', 'suspended', 'denied', 'refunded'].includes(s) ? 'err' : 'mute')

export function Card({ title, children, actions, className = '' }: { title?: ReactNode; children: ReactNode; actions?: ReactNode; className?: string }) {
  return <section className={`rounded-lg border border-line bg-white p-4 shadow-card ${className}`}>{(title || actions) && <div className="mb-3 flex flex-wrap items-center justify-between gap-2">{title && <h2 className="text-lg">{title}</h2>}{actions}</div>}{children}</section>
}

/* ---------- Tiroir modal (piège à focus, Échap, arrière-plan inerte) ---------- */
export function Drawer({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const { ta } = useAdmin(); const ref = useModal<HTMLDivElement>(onClose); const id = useId()
  return createPortal(
    <div className="fixed inset-0 z-50 flex" role="presentation">
      <div className="absolute inset-0 bg-brown/50" onClick={onClose} aria-hidden="true" />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id} className={`relative ms-auto flex h-full w-full ${wide ? 'max-w-3xl' : 'max-w-xl'} flex-col bg-ivory shadow-card outline-none`}>
        <div className="flex items-center justify-between gap-3 border-b border-line bg-white px-4 py-3">
          <h2 id={id} className="text-lg">{title}</h2>
          <button type="button" className="btn btn-ghost !min-h-[40px] !px-3" onClick={onClose} data-autofocus>{ta('close')}</button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>, document.body)
}

/* ---------- Soumission d'une action avec gestion des erreurs ---------- */
export function useSubmit() {
  const { run, say, ta } = useAdmin(); const [errors, setErrors] = useState<Record<string, string>>({}); const [msg, setMsg] = useState('')
  const submit = (action: string, input: unknown, okText?: string): Result => {
    const r = run(action, input)
    if (r.ok) { setErrors({}); setMsg(''); say(okText ?? ta('ok_saved')); return r }
    const m = `${ta('err_' + r.code)} — ${r.message}`; setErrors(r.fields ?? {}); setMsg(m); say(m, 'err'); return r
  }
  return { submit, errors, msg, reset: () => { setErrors({}); setMsg('') } }
}
export const ErrorBox = ({ msg }: { msg: string }) => (msg ? <p role="alert" className="mb-3 rounded-md border border-err bg-[#F4DCD6] px-3 py-2 text-sm text-err">{msg}</p> : null)

/* ---------- Champs ---------- */
const inputCls = 'min-h-[44px] w-full rounded-md border-[1.5px] border-line bg-white px-3 py-2 text-brown aria-[invalid=true]:border-err disabled:bg-beige-soft'
export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: (p: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode }) {
  const id = useId(); const eid = id + 'e'; const hid = id + 'h'
  return (
    <div className="mb-3">
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': [error ? eid : '', hint ? hid : ''].filter(Boolean).join(' ') || undefined })}
      {hint && <p id={hid} className="mt-1 text-xs text-brown-soft">{hint}</p>}
      {error && <p id={eid} role="alert" className="mt-1 text-sm text-err">{error}</p>}
    </div>
  )
}
export function TextField({ label, value, onChange, error, hint, type = 'text', disabled, inputMode, dir }: { label: string; value: string; onChange: (v: string) => void; error?: string; hint?: string; type?: string; disabled?: boolean; inputMode?: 'numeric' | 'decimal' | 'text'; dir?: 'ltr' | 'rtl' }) {
  return <Field label={label} error={error} hint={hint}>{(p) => <input {...p} type={type} dir={dir} inputMode={inputMode} className={inputCls} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} />}</Field>
}
export function TextArea({ label, value, onChange, error, rows = 3, dir }: { label: string; value: string; onChange: (v: string) => void; error?: string; rows?: number; dir?: 'ltr' | 'rtl' }) {
  return <Field label={label} error={error}>{(p) => <textarea {...p} rows={rows} dir={dir} className={inputCls} value={value} onChange={(e) => onChange(e.target.value)} />}</Field>
}
export function SelectField({ label, value, onChange, options, error, disabled }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; error?: string; disabled?: boolean }) {
  return <Field label={label} error={error}>{(p) => <select {...p} className={inputCls} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}</Field>
}
export function CheckField({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId()
  return <div className="mb-3 flex min-h-[44px] items-center gap-3"><input id={id} type="checkbox" className="h-5 w-5 accent-olive" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /><label htmlFor={id} className="text-sm font-semibold">{label}</label></div>
}
/** Saisie d'un montant en TND (virgule ou point) → millimes entiers. NaN si illisible (rejeté par l'API). */
export const toMillimes = (s: string): number => { const t = s.trim().replace(',', '.'); return /^\d+(\.\d{1,3})?$/.test(t) ? Math.round(parseFloat(t) * 1000) : NaN }
export const fromMillimes = (n: number): string => (n / 1000).toFixed(3).replace(/\.?0+$/, '')
export const toInt = (s: string): number => (/^-?\d+$/.test(s.trim()) ? parseInt(s.trim(), 10) : NaN)
export const toNum = (s: string): number => { const t = s.trim().replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(t) ? parseFloat(t) : NaN }

/* ---------- Tableau de données : recherche, filtre, tri, pagination, états vide ---------- */
export interface Col<T> { key: string; label: string; render: (r: T) => ReactNode; text?: (r: T) => string; sort?: (a: T, b: T) => number; num?: boolean }
export function DataTable<T>({ rows, cols, id, caption, filter, pageSize = 10, searchable = true }: {
  rows: T[]; cols: Col<T>[]; id: (r: T) => string; caption: string; pageSize?: number; searchable?: boolean
  filter?: { label: string; options: { value: string; label: string }[]; test: (r: T, v: string) => boolean }
}) {
  const { ta } = useAdmin(); const [q, setQ] = useState(''); const [f, setF] = useState(''); const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null); const [page, setPage] = useState(0)
  const sid = useId()
  const list = useMemo(() => {
    let r = rows; const n = q.trim().toLowerCase()
    if (filter && f) r = r.filter((x) => filter.test(x, f))
    if (n) r = r.filter((x) => cols.some((c) => (c.text ? c.text(x) : '').toLowerCase().includes(n)))
    const c = sort && cols.find((x) => x.key === sort.key); if (c?.sort && sort) r = [...r].sort((a, b) => c.sort!(a, b) * sort.dir)
    return r
  }, [rows, q, f, sort, cols, filter])
  const pages = Math.max(1, Math.ceil(list.length / pageSize)); const cur = Math.min(page, pages - 1); const slice = list.slice(cur * pageSize, cur * pageSize + pageSize)
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-end gap-3">
        {searchable && <div className="min-w-[200px] flex-1"><label htmlFor={sid} className="mb-1 block text-sm font-semibold">{ta('search')}</label><input id={sid} type="search" className={inputCls} value={q} onChange={(e) => { setQ(e.target.value); setPage(0) }} /></div>}
        {filter && <div className="min-w-[160px]"><label htmlFor={sid + 'f'} className="mb-1 block text-sm font-semibold">{filter.label}</label><select id={sid + 'f'} className={inputCls} value={f} onChange={(e) => { setF(e.target.value); setPage(0) }}><option value="">{ta('filter_all')}</option>{filter.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>}
      </div>
      <div role="region" aria-label={caption} tabIndex={0} className="overflow-x-auto rounded-md border border-line bg-white">
        <table className="w-full min-w-[560px] border-collapse text-start text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-beige-soft"><tr>{cols.map((c) => (
            <th key={c.key} scope="col" className="whitespace-nowrap px-3 py-2 text-start font-semibold" aria-sort={sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
              {c.sort ? <button type="button" className="inline-flex min-h-[32px] items-center gap-1 font-semibold" onClick={() => setSort(sort?.key === c.key ? (sort.dir === 1 ? { key: c.key, dir: -1 } : null) : { key: c.key, dir: 1 })}>{c.label}<span aria-hidden="true">{sort?.key === c.key ? (sort.dir === 1 ? '▲' : '▼') : '↕'}</span></button> : c.label}
            </th>))}</tr></thead>
          <tbody>
            {slice.length === 0 ? <tr><td colSpan={cols.length} className="px-3 py-8 text-center text-brown-soft">{rows.length === 0 ? ta('empty') : ta('none')}</td></tr>
              : slice.map((r) => <tr key={id(r)} className="border-t border-line align-top">{cols.map((c) => <td key={c.key} className={`px-3 py-2 ${c.num ? 'whitespace-nowrap tabular-nums' : ''}`}>{c.render(r)}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span aria-live="polite">{list.length} {ta('rows')} · {ta('page')} {cur + 1} {ta('of')} {pages}</span>
        <div className="flex gap-2"><button type="button" className="btn btn-outline !min-h-[40px]" disabled={cur === 0} onClick={() => setPage(cur - 1)}>{ta('prev')}</button><button type="button" className="btn btn-outline !min-h-[40px]" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>{ta('next')}</button></div>
      </div>
    </div>
  )
}

/** Télécharge un texte CSV (BOM UTF-8 pour Excel). */
export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = name; a.rel = 'noopener'
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
