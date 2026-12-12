// Point d'entrée SERVEUR (pré-rendu statique) : produit le HTML initial de chaque page. Aucun accès à window/document.
import { renderToString } from 'react-dom/server'
import App from './App'
import { products } from './data'
import { buildUrl, parseUrl } from './router'
import { buildHead, renderHeadHtml } from './seo'
import { ADMIN_SECTION_IDS } from './admin/titles'
import type { Lang } from './i18n'

export function render(url: string) {
  const i = url.indexOf('?'); const loc = parseUrl(i >= 0 ? url.slice(0, i) : url, i >= 0 ? url.slice(i) : '')
  return { html: renderToString(<App initialUrl={url} />), head: renderHeadHtml(buildHead(loc)), lang: loc.lang, path: loc.path }
}
/** Pages à pré-rendre : accueil, catalogue, règles d'origine, panier et chaque fiche produit, en français et en arabe. */
export function routes(): string[] {
  const base = ['/', '/catalogue', '/origine', '/panier', ...products.map((p) => '/produit/' + p.slug)]
  return (['fr', 'ar'] as Lang[]).flatMap((l) => base.map((p) => buildUrl(p, l)))
}
/** Coquilles du back-office (sans contenu rendu côté serveur, sans hydratation, toujours noindex) : un lien direct /admin/<section> répond 200. */
export function adminRoutes(): string[] {
  const base = ['/admin', ...ADMIN_SECTION_IDS.map((s) => '/admin/' + s)]
  return (['fr', 'ar'] as Lang[]).flatMap((l) => base.map((p) => buildUrl(p, l)))
}
