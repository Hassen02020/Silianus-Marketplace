// Métadonnées par page : titre, description, canonique, hreflang, Open Graph, robots, JSON-LD.
// Module sans effet de bord : sert au pré-rendu (chaîne HTML) ET à la mise à jour du <head> côté client.
import { dict, type Lang } from './i18n'
import { defFormat, findProduct } from './data'
import { buildUrl, matchRoute, type Loc } from './router'
import { ADMIN_TITLES } from './admin/titles'

/** Tant que les données sont fictives, le site ne doit JAMAIS être indexé. À passer à true uniquement avec des données réelles validées. */
export const INDEXABLE = false
const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {}
/** Domaine public (ex. https://exemple.tn), fourni au build via VITE_SITE_URL. Vide = URL relatives (aucun domaine inventé). */
export const SITE_URL = (env.VITE_SITE_URL ?? '').replace(/\/$/, '')

export interface Head {
  lang: Lang; dir: 'ltr' | 'rtl'; title: string; description: string; canonical: string
  alternates: { hreflang: string; href: string }[]; robots: string; og: Record<string, string>; jsonLd: object[]
}
const T = (lang: Lang, k: string) => dict[lang][k] ?? k

export function buildHead(loc: Loc): Head {
  const { lang, path, query } = loc; const m = matchRoute(path); const t = (k: string) => T(lang, k)
  const product = m.name === 'product' ? findProduct(m.slug ?? '') : undefined
  const cat = query.get('cat'); const place = query.get('place')
  let page: string, desc: string, type = 'website', canonPath = path
  switch (m.name) {
    case 'home': page = t('title_home'); desc = t('seo_home'); break
    case 'shop': page = place === 'siliana' ? t('terroir_h') : cat && dict.fr['c_' + cat] ? t('c_' + cat) : t('shop'); desc = t('seo_shop'); break
    case 'origin': page = t('org_h'); desc = t('seo_origin'); break
    case 'admin': page = (m.slug && ADMIN_TITLES[m.slug]?.[lang]) || (lang === 'ar' ? 'لوحة الإدارة' : 'Back-office'); desc = lang === 'ar' ? 'لوحة إدارة سليانوس (نموذج تجريبي، غير مفهرسة).' : 'Back-office SILIANUS (prototype de démonstration, non indexé).'; break
    case 'cart': page = t('cart'); desc = t('seo_cart'); break
    case 'product': if (product) { page = product.name[lang]; desc = `${product.blurb[lang]} ${t('seo_demo')}`; type = 'product' } else { page = t('not_found'); desc = t('seo_nf') } break
    default: page = t('nf_h'); desc = t('seo_nf')
  }
  const title = `${page} — ${t('title_suffix')}`
  const abs = (l: Lang) => SITE_URL + buildUrl(canonPath, l)
  const noindexRoute = m.name === 'cart' || m.name === 'notfound' || (m.name === 'product' && !product)
  const robots = !INDEXABLE || m.name === 'admin' ? 'noindex,nofollow' : noindexRoute ? 'noindex,follow' : 'index,follow'
  const canonical = abs(lang)
  const jsonLd: object[] = []
  if (product) {
    const f = defFormat(product)
    jsonLd.push({ '@context': 'https://schema.org', '@type': 'Product', name: product.name[lang], description: desc, sku: product.slug, url: canonical,
      offers: { '@type': 'Offer', price: f.price.toFixed(3), priceCurrency: 'TND', availability: product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', url: canonical } })   // pas d'aggregateRating : les avis sont fictifs
    jsonLd.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: t('crumb_home'), item: SITE_URL + buildUrl('/', lang) },
      { '@type': 'ListItem', position: 2, name: t('shop'), item: SITE_URL + buildUrl('/catalogue', lang) },
      { '@type': 'ListItem', position: 3, name: product.name[lang], item: canonical }] })
  }
  return {
    lang, dir: lang === 'ar' ? 'rtl' : 'ltr', title, description: desc, canonical,
    alternates: [{ hreflang: 'fr', href: abs('fr') }, { hreflang: 'ar', href: abs('ar') }, { hreflang: 'x-default', href: abs('fr') }],
    robots, jsonLd,
    og: { 'og:title': title, 'og:description': desc, 'og:type': type, 'og:url': canonical, 'og:site_name': 'SILIANUS', 'og:locale': lang === 'ar' ? 'ar_TN' : 'fr_TN', 'og:locale:alternate': lang === 'ar' ? 'fr_TN' : 'ar_TN' },
  }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** Balises <head> sous forme de chaîne (pré-rendu). Toutes portent data-seo pour être remplacées proprement côté client. */
export function renderHeadHtml(h: Head): string {
  const L: string[] = [`<title data-seo>${esc(h.title)}</title>`, `<meta data-seo name="description" content="${esc(h.description)}" />`, `<meta data-seo name="robots" content="${h.robots}" />`, `<link data-seo rel="canonical" href="${esc(h.canonical)}" />`]
  for (const a of h.alternates) L.push(`<link data-seo rel="alternate" hreflang="${a.hreflang}" href="${esc(a.href)}" />`)
  for (const [k, v] of Object.entries(h.og)) L.push(`<meta data-seo property="${k}" content="${esc(v)}" />`)
  for (const j of h.jsonLd) L.push(`<script data-seo type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`)
  return L.join('\n    ')
}
/** Met à jour le <head> du document (navigation côté client). */
export function applyHead(h: Head) {
  const d = document; d.querySelectorAll('[data-seo]').forEach((e) => e.remove()); d.title = h.title
  const add = (tag: string, attrs: Record<string, string>, text?: string) => { const e = d.createElement(tag); e.setAttribute('data-seo', ''); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text) e.textContent = text; d.head.appendChild(e) }
  add('meta', { name: 'description', content: h.description }); add('meta', { name: 'robots', content: h.robots }); add('link', { rel: 'canonical', href: h.canonical })
  for (const a of h.alternates) add('link', { rel: 'alternate', hreflang: a.hreflang, href: a.href })
  for (const [k, v] of Object.entries(h.og)) add('meta', { property: k, content: v })
  for (const j of h.jsonLd) add('script', { type: 'application/ld+json' }, JSON.stringify(j))
}
