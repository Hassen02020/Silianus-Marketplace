// Pré-rendu statique : écrit un index.html COMPLET (contenu + <head> SEO) pour chaque page, en français et en arabe.
// Étapes : vite build (client) → vite build --ssr (serveur) → ce script. Aucune dépendance supplémentaire.
// Sans JavaScript (robots, partage de liens, aperçus), la page est déjà lisible ; avec JavaScript, React reprend la main (hydratation).
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const root = path.resolve(import.meta.dirname, '..')
const dist = path.join(root, 'dist')
const { render, routes, adminRoutes, INDEXABLE, SITE_URL } = await import(pathToFileURL(path.join(root, 'dist-ssr', 'entry-server.js')).href)
const template = fs.readFileSync(path.join(dist, 'index.html'), 'utf8')
if (!template.includes('<div id="root"></div>')) throw new Error('Gabarit inattendu : <div id="root"></div> introuvable')

function build(url, { hydrate = true } = {}) {
  const r = render(url)
  const html = template
    .replace(/<html[^>]*>/, `<html lang="${r.lang}" dir="${r.lang === 'ar' ? 'rtl' : 'ltr'}">`)
    .replace(/<title>[\s\S]*?<\/title>\s*/, '')
    .replace('</head>', `    ${r.head}\n  </head>`)
    .replace('<div id="root"></div>', `<div id="root"${hydrate ? ` data-ssr="${r.lang}:${r.path}"` : ''}>${r.html}</div>`)
  return { html, r }
}
const write = (file, content) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, content) }

const list = routes(); let n = 0
for (const url of list) {
  const clean = url.split('?')[0]
  const file = clean === '/' ? path.join(dist, 'index.html') : path.join(dist, clean, 'index.html')
  write(file, build(url).html); n++
}
let na = 0
for (const url of adminRoutes()) { write(path.join(dist, url, 'index.html'), build(url, { hydrate: false }).html); na++ }   // coquilles admin : pas de data-ssr → rendu client
write(path.join(dist, '404.html'), build('/404', { hydrate: false }).html)   // page d'erreur : à servir avec le statut HTTP 404

if (INDEXABLE && SITE_URL) {   // sitemap uniquement si le site est déclaré indexable ET que le domaine est connu
  const urls = list.filter((u) => !u.endsWith('/panier'))
  write(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${SITE_URL}${u}</loc></url>`).join('\n')}\n</urlset>\n`)
}
console.log(`pré-rendu : ${n} pages + ${na} coquilles admin + 404.html${INDEXABLE && SITE_URL ? ' + sitemap.xml' : ' (INDEXABLE=false : pas de sitemap, robots noindex)'}`)
