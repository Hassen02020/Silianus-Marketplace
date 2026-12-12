import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { dict, fmtPrice, type Lang } from './i18n'
import { cap, findProduct, products } from './data'
import { buildUrl, locToNeutral, parseUrl, safeDecode, type Loc } from './router'

export interface Line { slug: string; fmt: string; qty: number }
interface Ctx {
  lang: Lang; setLang: (l: Lang) => void; t: (k: string) => string; price: (n: number) => string
  path: string; query: URLSearchParams; go: (to: string) => void
  /** URL publique (avec préfixe de langue) d'un chemin neutre : href('/catalogue') → '/catalogue' (FR) ou '/ar/catalogue' (AR). */
  href: (to: string) => string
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

/** Langue de la page courante (lue dans l'URL) : utilisée par l'écran de secours, indépendant du contexte. */
export const readLang = (): Lang => (typeof window !== 'undefined' && (window.location.pathname === '/ar' || window.location.pathname.startsWith('/ar/')) ? 'ar' : 'fr')
export const resetLocalData = () => { for (const k of ['sil_cart', 'sil_favs']) { try { localStorage.removeItem(k) } catch { /* ignore */ } } }

/* ---------- Routage par URL réelle (History API) ---------- */
export { safeDecode }
const isBrowser = typeof window !== 'undefined'
const parseUrlString = (u: string): Loc => { const i = u.indexOf('?'); return parseUrl(i >= 0 ? u.slice(0, i) : u, i >= 0 ? u.slice(i) : '') }

/** Départ côté navigateur : ancienne URL « #/… » → URL propre ; préférence de langue arabe mémorisée → version /ar. */
export function initialLoc(): Loc {
  try {
    if (window.location.hash.startsWith('#/')) window.history.replaceState(null, '', window.location.hash.slice(1))
    let loc = parseUrl(window.location.pathname, window.location.search)
    if (loc.lang === 'fr' && sanitizeLang(readJSON('sil_lang')) === 'ar') { window.history.replaceState(null, '', buildUrl(locToNeutral(loc), 'ar')); loc = parseUrl(window.location.pathname, window.location.search) }
    return loc
  } catch { return parseUrl('/') }
}

export function AppProvider({ children, initialUrl }: { children: ReactNode; initialUrl?: string }) {
  const [route, setRoute] = useState<Loc>(() => (initialUrl !== undefined ? parseUrlString(initialUrl) : isBrowser ? initialLoc() : parseUrl('/')))
  // Panier, favoris et code promo : état VIDE au premier rendu (identique au HTML pré-rendu), rechargé depuis le stockage juste après.
  const [lines, setLinesS] = useState<Line[]>([])
  const [favs, setFavs] = useState<string[]>([])
  const [promo, setPromo] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const routeRef = useRef(route)
  const linesRef = useRef<Line[]>([])
  const setLines = useCallback((n: Line[]) => { linesRef.current = n; setLinesS(n) }, [])
  const lang = route.lang

  const apply = useCallback((n: Loc, scroll: boolean) => { if (scroll && n.path !== routeRef.current.path) window.scrollTo(0, 0); routeRef.current = n; setRoute(n) }, [])
  const push = useCallback((url: string) => { if (url === window.location.pathname + window.location.search) return; window.history.pushState(null, '', url); apply(parseUrl(window.location.pathname, window.location.search), true) }, [apply])

  useEffect(() => {
    const onPop = () => apply(parseUrl(window.location.pathname, window.location.search), false)
    const onHash = () => { if (window.location.hash.startsWith('#/')) { window.history.replaceState(null, '', window.location.hash.slice(1)); apply(parseUrl(window.location.pathname, window.location.search), true) } }
    const onClick = (e: MouseEvent) => {   // liens internes : navigation sans rechargement ; clic droit / Ctrl / nouvel onglet : comportement normal du navigateur
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null; if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return
      const h = a.getAttribute('href') || ''; if (!h.startsWith('/') || h.startsWith('//')) return
      e.preventDefault(); push(h)
    }
    window.addEventListener('popstate', onPop); window.addEventListener('hashchange', onHash); document.addEventListener('click', onClick)
    return () => { window.removeEventListener('popstate', onPop); window.removeEventListener('hashchange', onHash); document.removeEventListener('click', onClick) }
  }, [apply, push])
  useEffect(() => { setLines(sanitizeLines(readJSON('sil_cart'))); setFavs(sanitizeFavs(readJSON('sil_favs'))); setPromo(sanitizePromo(readJSON('sil_promo'))); setReady(true) }, [setLines])
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; safeSet('sil_lang', JSON.stringify(lang)) }, [lang])
  useEffect(() => { if (ready) safeSet('sil_cart', JSON.stringify(lines)) }, [ready, lines])
  useEffect(() => { if (ready) safeSet('sil_favs', JSON.stringify(favs)) }, [ready, favs])
  useEffect(() => { if (!ready) return; if (promo) safeSet('sil_promo', JSON.stringify(promo)); else safeDel('sil_promo') }, [ready, promo])
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(null), 2600); return () => clearTimeout(id) }, [toast])

  const t = useCallback((k: string) => dict[lang][k] ?? k, [lang])
  const price = useCallback((n: number) => fmtPrice(n, lang), [lang])
  const href = useCallback((to: string) => buildUrl(to, lang), [lang])
  const go = useCallback((to: string) => push(buildUrl(to, routeRef.current.lang)), [push])
  const setLang = useCallback((l: Lang) => { safeSet('sil_lang', JSON.stringify(l)); if (l !== routeRef.current.lang) push(buildUrl(locToNeutral(routeRef.current), l)) }, [push])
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
    lang, setLang, t, price, path: route.path, query: route.query, go, href, lines, add, setQty, remove, clear, room, promo, applyPromo, removePromo,
    count: lines.reduce((a, l) => a + l.qty, 0), favs, toggleFav: (s) => setFavs((f) => (f.includes(s) ? f.filter((x) => x !== s) : [...f, s])), toast, notify,
  }), [lang, t, price, route, go, href, setLang, lines, add, setQty, remove, clear, room, promo, applyPromo, removePromo, favs, toast, notify])
  return <C.Provider value={value}>{children}</C.Provider>
}
