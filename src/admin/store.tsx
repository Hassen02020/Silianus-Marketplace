// État du back-office : base de démonstration (localStorage), session (sessionStorage), exécution des actions via l'API simulée.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useApp } from '../store'
import { adict } from './i18n.ts'
import { exec, visible } from './api.ts'
import { can } from './rbac.ts'
import { seedDB } from './seed.ts'
import type { AdminUser, DB, Perm, Result } from './types.ts'

const DB_KEY = 'sil_admin_db_v1'; const SESSION_KEY = 'sil_admin_session'
const ARR = ['users', 'sellers', 'products', 'categories', 'customers', 'orders', 'stockMovements', 'coupons', 'campaigns', 'reviews', 'claims', 'content', 'audit'] as const

/** Charge la base mémorisée ; toute donnée absente, d'une autre version ou structurellement invalide est écartée au profit du jeu de démonstration. */
export function loadDB(): DB {
  let raw: string | null = null
  try { raw = localStorage.getItem(DB_KEY) } catch { return seedDB() }
  if (raw === null) return seedDB()
  const repair = (): DB => { const d = seedDB(); saveDB(d); return d }   // donnée présente mais invalide : on repart du jeu de démonstration ET on répare le stockage
  try {
    const d = JSON.parse(raw) as DB
    if (!d || d.version !== 1 || typeof d.seq !== 'number' || !d.settings || typeof d.settings !== 'object' || d.settings.onlinePaymentsEnabled !== false) return repair()
    for (const k of ARR) if (!Array.isArray(d[k])) return repair()
    if (!d.translations || typeof d.translations !== 'object' || !d.translations.fr || !d.translations.ar || !d.payouts || typeof d.payouts !== 'object') return repair()
    if (!d.users.some((u) => u.role === 'super_admin' && u.active)) return repair()
    return d
  } catch { return repair() }
}
const saveDB = (d: DB) => { try { localStorage.setItem(DB_KEY, JSON.stringify(d)) } catch { /* quota / mode privé : on continue en mémoire */ } }
const getSession = (): string | null => { try { return sessionStorage.getItem(SESSION_KEY) } catch { return null } }
const setSession = (id: string | null) => { try { if (id) sessionStorage.setItem(SESSION_KEY, id); else sessionStorage.removeItem(SESSION_KEY) } catch { /* ignore */ } }

interface Toast { text: string; kind: 'ok' | 'err' }
interface AdminCtx {
  db: DB; view: DB; user: AdminUser | null; ta: (k: string) => string; can: (p: Perm) => boolean
  login: (id: string) => void; logout: () => void
  run: (action: string, input?: unknown) => Result; toast: Toast | null; say: (text: string, kind?: Toast['kind']) => void
  money: (millimes: number) => string; date: (iso: string) => string
}
const C = createContext<AdminCtx>(null as never)
export const useAdmin = () => useContext(C)

export function AdminProvider({ children }: { children: ReactNode }) {
  const { lang } = useApp()
  const [db, setDb] = useState<DB>(loadDB)
  const [uid, setUid] = useState<string | null>(getSession)
  const [toast, setToast] = useState<Toast | null>(null)
  const dbRef = useRef(db); dbRef.current = db
  const user = useMemo(() => db.users.find((u) => u.id === uid && u.active) ?? null, [db, uid])
  const userRef = useRef(user); userRef.current = user
  const ta = useCallback((k: string) => adict[lang][k] ?? adict.fr[k] ?? k, [lang])
  const say = useCallback((text: string, kind: Toast['kind'] = 'ok') => setToast({ text, kind }), [])
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(null), 4200); return () => clearTimeout(id) }, [toast])
  useEffect(() => { if (uid && !user) setSession(null) }, [uid, user])
  useEffect(() => { const onStorage = (e: StorageEvent) => { if (e.key === DB_KEY) setDb(loadDB()) }; window.addEventListener('storage', onStorage); return () => window.removeEventListener('storage', onStorage) }, [])

  const run = useCallback((action: string, input?: unknown): Result => {
    const u = userRef.current
    if (!u) return { ok: false, code: 'forbidden', message: 'Non connecté', db: dbRef.current }
    const r = exec(dbRef.current, { user: u, now: new Date().toISOString() }, action, input ?? {})
    if (r.db !== dbRef.current) { dbRef.current = r.db; setDb(r.db); saveDB(r.db) }
    return r
  }, [])
  const login = useCallback((id: string) => { setSession(id); setUid(id) }, [])
  const logout = useCallback(() => { setSession(null); setUid(null) }, [])
  const view = useMemo(() => (user ? visible(db, user) : visible(db, { id: '', name: '', email: '', role: 'vendor', active: true })), [db, user])
  const money = useCallback((n: number) => new Intl.NumberFormat(lang === 'ar' ? 'ar-TN-u-nu-latn' : 'fr-TN', { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(n / 1000) + (lang === 'ar' ? ' د.ت' : ' TND'), [lang])
  const date = useCallback((iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso : new Intl.DateTimeFormat(lang === 'ar' ? 'ar-TN-u-nu-latn' : 'fr-FR', { dateStyle: 'medium', timeStyle: iso.length > 10 ? 'short' : undefined, timeZone: 'UTC' }).format(d) }, [lang])
  const value = useMemo<AdminCtx>(() => ({ db, view, user, ta, can: (p) => can(user, p), login, logout, run, toast, say, money, date }), [db, view, user, ta, login, logout, run, toast, say, money, date])
  return <C.Provider value={value}>{children}</C.Provider>
}
