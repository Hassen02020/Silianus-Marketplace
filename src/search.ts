import { dict } from './i18n'
import type { Product } from './data'

/** Normalisation pour la recherche : casse, accents, apostrophes typographiques, signes diacritiques arabes, variantes d'alif. */
export const norm = (s: string) =>
  s.toLowerCase().normalize('NFD')
    .replace(/[̀-ًͯ-ٰٟـ]/g, '')
    .replace(/[’‘ʼ`´]/g, "'")
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ').trim()

/** Texte indexé d'un produit : noms FR + AR et libellés de catégorie dans les deux langues. */
export const haystack = (p: Product) => norm([p.name.fr, p.name.ar, dict.fr['c_' + p.cat], dict.ar['c_' + p.cat]].join(' '))

/** Tous les mots de la requête doivent se trouver dans le produit (ordre indifférent). */
export const matches = (query: string, p: Product) => { const t = norm(query).split(' ').filter(Boolean); if (!t.length) return true; const h = haystack(p); return t.every((w) => h.includes(w)) }
