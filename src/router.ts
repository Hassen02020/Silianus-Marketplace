// Routage par URL réelle (History API). Module pur : utilisable côté serveur (pré-rendu) et côté client.
// Français : /… (sans préfixe)   Arabe : /ar/…   La langue fait partie de l'URL (indispensable au référencement).
import type { Lang } from './i18n'

export interface Loc { lang: Lang; path: string; query: URLSearchParams }
export const AR_PREFIX = '/ar'
export const safeDecode = (s: string) => { try { return decodeURIComponent(s) } catch { return s } }

/** Analyse tolérante : n'échoue jamais, quelle que soit l'URL. */
export function parseUrl(pathname: string, search = ''): Loc {
  let p = pathname || '/'; let lang: Lang = 'fr'
  if (p === AR_PREFIX || p.startsWith(AR_PREFIX + '/')) { lang = 'ar'; p = p.slice(AR_PREFIX.length) || '/' }
  p = p.replace(/\/{2,}/g, '/').replace(/\/index\.html$/, '').replace(/\/+$/, '') || '/'
  let query: URLSearchParams; try { query = new URLSearchParams(search) } catch { query = new URLSearchParams() }
  return { lang, path: p, query }
}
/** Construit l'URL publique d'un chemin neutre (avec ou sans « ?requête ») dans une langue. */
export function buildUrl(to: string, lang: Lang): string {
  if (lang !== 'ar') return to
  const i = to.indexOf('?'); const p = i >= 0 ? to.slice(0, i) : to; const q = i >= 0 ? to.slice(i) : ''
  return (p === '/' ? AR_PREFIX : AR_PREFIX + p) + q
}
export type RouteName = 'home' | 'shop' | 'cart' | 'origin' | 'product' | 'admin' | 'notfound'
export interface Match { name: RouteName; slug?: string }
export function matchRoute(path: string): Match {
  if (path === '/admin') return { name: 'admin' }
  if (path.startsWith('/admin/') && !path.slice(7).includes('/')) return { name: 'admin', slug: safeDecode(path.slice(7)) }   // /admin/<section> : le back-office (chargé à la demande) décide si la section existe et si le rôle y a droit
  if (path === '/') return { name: 'home' }
  if (path === '/catalogue') return { name: 'shop' }
  if (path === '/panier') return { name: 'cart' }
  if (path === '/origine') return { name: 'origin' }
  if (path.startsWith('/produit/') && path.length > 9 && !path.slice(9).includes('/')) return { name: 'product', slug: safeDecode(path.slice(9)) }
  return { name: 'notfound' }
}
/** Chemin + requête (sans préfixe de langue) d'une Loc, pour changer de langue sur la même page. */
export const locToNeutral = (l: Loc) => l.path + (l.query.toString() ? '?' + l.query.toString() : '')
