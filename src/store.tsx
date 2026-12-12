import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { dict, fmtPrice, type Lang } from './i18n'
import { cap, findProduct, products } from './data'

export interface Line { slug: string; fmt: string; qty: number }
interface Ctx {
  lang: Lang; setLang: (l: Lang) => void; t: (k: string) => string; price: (n: number) => string
  path: string; query: URLSearchParams; go: (to: string) => void
  lines: Line[]; add: (slug: string, fmt: string, qty: number) => void; setQty: (slug: string, fmt: string, qty: number) => void; remove: (slug: string, fmt: string) => void; clear: () => void
  /** Quantité encore ajoutable pour ce produit (stock partagé entre tous ses formats). */
  room: (slug: string) => number
  /** Code promotionnel actif (persistant) ; seul DEMO10 est valide dans ce prototype. */
  promo: string | null; applyPromo: (code: string) => boolean; removePromo: () => void
  count: number; favs: string[]; toggleFav: (slug: string) => void
  toast: string | null; notify: (m: string) => void
}
const C = createContext<Ctx>(null as never)
export const useApp = () => useContext(C)

/* ---------- Stockage local : accès protégés + données assainies ---------- */
const safeGet = (k: string): string | null => { try { return localStorage.getItem(k) } catch { return null } }
const safeSet = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* quota / navigation privée : on continue en mémoire */ } }
const safeDel = (k: string) => { try { localStorage.removeItem(k) } catch { /* ignore */ } }
const readJSON = (k: string): unknown => { const raw = safeGet(k); if (raw == null) return undefined; try { return JSON.parse(raw) } catch { return undefined } }

/** Ne garde que des lignes de panier valides : produit et format connus, produit en stock, quantité entière >= 1,
 *  fusion des doublons, et plafond par produit = stock (partagé entre formats) borné à MAX_QTY. */
export function sanitizeLines(raw: unknown): Line[] {
  if (!Array.isArray(raw)) return []
  const merged = new Map<string, Line>()
  for (const it of raw) {
    if (!it || typeof it !== 'object') continue
    const { slug, fmt, qty } = it as Record<string, unknown>
    if (typeof slug !== 'string' || typeof fmt !== 'string' || typeof qty !== 'number' || !Number.isFinite(qty)) continue
    const p = findProduct(slug)
    if (!p || p.stock <= 0 || !p.formats.some((f) => f.id === fmt)) continue
    const q = Math.floor(qty); if (q < 1) continue
    const key = slug + '\u0000' + fmt; const prev = merged.get(key)
    merged.set(key, { slug, fmt, qty: (prev?.qty ?? 0) + q })
  }
  const used = new Map<string, number>(); const out: Line[] = []
  for (const l of merged.values()) {
    const p = findProduct(l.slug)!; const room = cap(p) - (used.get(l.slug) ?? 0); const q = Math.min(l.qty, room)
    if (q < 1) continue
    used.set(l.slug, (used.get(l.slug) ?? 0) + q); out.push({ ...l, qty: q })
  }
  return out
}
const sanitizeFavs = (raw: unknown): string[] => (Array.isArray(raw) ? [...new Set(raw.filter((s): s is string => typeof s === 'string' && products.some((p) => p.slug === s)))] : [])
const PROMO_CODE = 'DEMO10'
const sanitizePromo = (raw: unknown): string | null => (typeof raw === 'string' && raw.toUpperCase() === PROMO_CODE ? PROMO_CODE : null)
const sanitizeLang = (raw: unknown): Lang => (raw === 'ar' ? 'ar' : 'fr')
const usedOf = (lines: Line[], slug: string) => lines.reduce((a, l) => (l.slug === slug ? a + l.qty : a), 0)

export const readLang = (): Lang => sanitizeLang(readJSON('sil_lang'))
export const resetLocalData = () => { for (const k of ['sil_cart', 'sil_favs']) { try { localStorage.removeItem(k) } catch { /* ignore */ } } }

/* ---------- Routage par hash : lecture tolérante ---------- */
function parseHash() {
  let h = '/'
  try { h = window.location.hash.replace(/^#/, '') || '/' } catch { /* ignore */ }
  const i = h.indexOf('?'); const raw = i >= 0 ? h.slice(0, i) : h; const q = i >= 0 ? h.slice(i + 1) : ''
  let query: URLSearchParams; try { query = new URLSearchParams(q) } catch { query = new URLSearchParams() }
  return { path: raw.replace(/\/+$/, '') || '/', query }
}
export const safeDecode = (s: string) => { try { return decodeURIComponent(s) } catch { return s } }

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangS] = useState<Lang>(() => sanitizeLang(readJSON('sil_lang')))
  const [route, setRoute] = useState(parseHash)
  const [lines, setLinesS] = useState<Line[]>(() => sanitizeLines(readJSON('sil_cart')))
  const [favs, setFavs] = useState<string[]>(() => sanitizeFavs(readJSON('sil_favs')))
  const [promo, setPromo] = useState<string | null>(() => sanitizePromo(readJSON('sil_promo')))
  const [toast, setToast] = useState<string | null>(null)
  const pathRef = useRef(route.path)
  const linesRef = useRef(lines)
  const setLines = useCallback((n: Line[]) => { linesRef.current = n; setLinesS(n) }, [])

  useEffect(() => { const f = () => { const n = parseHash(); if (n.path !== pathRef.current) window.scrollTo(0, 0); pathRef.current = n.path; setRoute(n) }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }, [])
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; safeSet('sil_lang', JSON.stringify(lang)) }, [lang])
  useEffect(() => { safeSet('sil_cart', JSON.stringify(lines)) }, [lines])
  useEffect(() => { safeSet('sil_favs', JSON.stringify(favs)) }, [favs])
  useEffect(() => { if (promo) safeSet('sil_promo', JSON.stringify(promo)); else safeDel('sil_promo') }, [promo])
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(null), 2600); return () => clearTimeout(id) }, [toast])

  const t = useCallback((k: string) => dict[lang][k] ?? k, [lang])
  const price = useCallback((n: number) => fmtPrice(n, lang), [lang])
  const go = useCallback((to: string) => { window.location.hash = to }, [])
  const notify = useCallback((m: string) => setToast(m), [])

  const add = useCallback((slug: string, fmt: string, qty: number) => {
    const p = findProduct(slug); const cur = linesRef.current
    if (!p || !p.formats.some((f) => f.id === fmt) || p.stock <= 0) { setToast(t('out_stock')); return }
    const room = cap(p) - usedOf(cur, slug)
    if (room <= 0) { setToast(t('stock_reached')); return }
    const n = Math.min(Math.max(1, Math.floor(qty)), room)
    const i = cur.findIndex((l) => l.slug === slug && l.fmt === fmt)
    setLines(i >= 0 ? cur.map((l, j) => (j === i ? { ...l, qty: l.qty + n } : l)) : [...cur, { slug, fmt, qty: n }])
    setToast(n < qty ? `${t('stock_clamped')} (${cap(p)})` : t('added'))
  }, [t, setLines])
  const setQty = useCallback((slug: string, fmt: string, qty: number) => {
    const p = findProduct(slug); if (!p) return; const cur = linesRef.current
    const others = usedOf(cur, slug) - (cur.find((l) => l.slug === slug && l.fmt === fmt)?.qty ?? 0)
    const q = Math.max(1, Math.min(Math.floor(qty) || 1, cap(p) - others))
    setLines(cur.map((l) => (l.slug === slug && l.fmt === fmt ? { ...l, qty: q } : l)))
  }, [setLines])
  const remove = useCallback((slug: string, fmt: string) => setLines(linesRef.current.filter((l) => !(l.slug === slug && l.fmt === fmt))), [setLines])
  const clear = useCallback(() => { setLines([]); setPromo(null) }, [setLines])
  const applyPromo = useCallback((code: string) => { const ok = sanitizePromo(code.trim()); setPromo(ok); return ok !== null }, [])
  const removePromo = useCallback(() => setPromo(null), [])
  const room = useCallback((slug: string) => { const p = findProduct(slug); return p ? Math.max(0, cap(p) - usedOf(lines, slug)) : 0 }, [lines])

  const value = useMemo<Ctx>(() => ({
    lang, setLang: setLangS, t, price, path: route.path, query: route.query, go, lines, add, setQty, remove, clear, room, promo, applyPromo, removePromo,
    count: lines.reduce((a, l) => a + l.qty, 0), favs, toggleFav: (s) => setFavs((f) => (f.includes(s) ? f.filter((x) => x !== s) : [...f, s])), toast, notify,
  }), [lang, t, price, route, go, lines, add, setQty, remove, clear, room, promo, applyPromo, removePromo, favs, toast, notify])
  return <C.Provider value={value}>{children}</C.Provider>
}
