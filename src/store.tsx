import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { dict, fmtPrice, type Lang } from './i18n'
import { products } from './data'

export interface Line { slug: string; fmt: string; qty: number }
interface Ctx {
  lang: Lang; setLang: (l: Lang) => void; t: (k: string) => string; price: (n: number) => string
  path: string; query: URLSearchParams; go: (to: string) => void
  lines: Line[]; add: (slug: string, fmt: string, qty: number) => void; setQty: (slug: string, fmt: string, qty: number) => void; remove: (slug: string, fmt: string) => void; clear: () => void
  count: number; favs: string[]; toggleFav: (slug: string) => void
  toast: string | null; notify: (m: string) => void
}
const C = createContext<Ctx>(null as never)
export const useApp = () => useContext(C)
const load = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || '') as T } catch { return d } }

function parseHash() {
  const h = window.location.hash.replace(/^#/, '') || '/'
  const [p, q = ''] = h.split('?')
  return { path: p || '/', query: new URLSearchParams(q) }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangS] = useState<Lang>(() => (load<Lang>('sil_lang', 'fr') === 'ar' ? 'ar' : 'fr'))
  const [route, setRoute] = useState(parseHash)
  const [lines, setLines] = useState<Line[]>(() => load('sil_cart', []))
  const [favs, setFavs] = useState<string[]>(() => load('sil_favs', []))
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => { const f = () => { setRoute(parseHash()); window.scrollTo(0, 0) }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }, [])
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; localStorage.setItem('sil_lang', JSON.stringify(lang)) }, [lang])
  useEffect(() => { localStorage.setItem('sil_cart', JSON.stringify(lines)) }, [lines])
  useEffect(() => { localStorage.setItem('sil_favs', JSON.stringify(favs)) }, [favs])
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(null), 2600); return () => clearTimeout(id) }, [toast])

  const t = useCallback((k: string) => dict[lang][k] ?? k, [lang])
  const price = useCallback((n: number) => fmtPrice(n, lang), [lang])
  const go = useCallback((to: string) => { window.location.hash = to }, [])
  const notify = useCallback((m: string) => setToast(m), [])
  const valid = (s: string, f: string) => { const p = products.find((x) => x.slug === s); return !!p && p.formats.some((x) => x.id === f) }

  const value = useMemo<Ctx>(() => ({
    lang, setLang: setLangS, t, price, path: route.path, query: route.query, go, lines: lines.filter((l) => valid(l.slug, l.fmt)),
    add: (slug, fmt, qty) => setLines((ls) => { const i = ls.findIndex((l) => l.slug === slug && l.fmt === fmt); if (i >= 0) { const n = [...ls]; n[i] = { ...n[i], qty: Math.min(20, n[i].qty + qty) }; return n } return [...ls, { slug, fmt, qty }] }),
    setQty: (slug, fmt, qty) => setLines((ls) => ls.map((l) => (l.slug === slug && l.fmt === fmt ? { ...l, qty: Math.max(1, Math.min(20, qty)) } : l))),
    remove: (slug, fmt) => setLines((ls) => ls.filter((l) => !(l.slug === slug && l.fmt === fmt))),
    clear: () => setLines([]),
    count: lines.reduce((a, l) => a + l.qty, 0), favs, toggleFav: (s) => setFavs((f) => (f.includes(s) ? f.filter((x) => x !== s) : [...f, s])), toast, notify,
  }), [lang, t, price, route, go, lines, favs, toast, notify])
  return <C.Provider value={value}>{children}</C.Provider>
}
