import type { Lang } from './i18n'
import type { Evidence, ProductOrigin } from './origin'
export interface Format { id: string; label: Record<Lang, string>; price: number; old?: number }
export interface Product {
  slug: string; cat: string; name: Record<Lang, string>; blurb: Record<Lang, string>; tone: string
  formats: Format[]; def: string; stock: number; producer: string; origin: ProductOrigin
  pop: number; added: number; rating: number; reviews: number
}
/** Quantité maximale par produit dans un panier (en plus du stock). */
export const MAX_QTY = 20
export const defFormat = (p: Product): Format => p.formats.find((f) => f.id === p.def) ?? p.formats[0]
export const findProduct = (slug: string): Product | undefined => products.find((p) => p.slug === slug)
/** Quantité maximale commandable pour un produit : le stock, plafonné à MAX_QTY (stock partagé entre formats). */
export const cap = (p: Product): number => Math.max(0, Math.min(p.stock, MAX_QTY))
export const categories = ['miel', 'huile', 'bsissa', 'hlow', 'khalta', 'tomates', 'herbes', 'epices', 'fruits', 'figues']
export const producers: Record<string, { name: Record<Lang, string>; area: Record<Lang, string>; blurb: Record<Lang, string> }> = {
  a: { name: { fr: 'Producteur exemple A', ar: 'المنتج التجريبي أ' }, area: { fr: 'Zone fictive', ar: 'منطقة وهمية' }, blurb: { fr: 'Apiculteur (profil fictif).', ar: 'مربي نحل (ملف وهمي).' } },
  b: { name: { fr: 'Producteur exemple B', ar: 'المنتج التجريبي ب' }, area: { fr: 'Zone fictive', ar: 'منطقة وهمية' }, blurb: { fr: 'Huilerie familiale (profil fictif).', ar: 'معصرة عائلية (ملف وهمي).' } },
  c: { name: { fr: 'Coopérative exemple C', ar: 'التعاونية التجريبية ج' }, area: { fr: 'Zone fictive', ar: 'منطقة وهمية' }, blurb: { fr: 'Groupe de femmes artisanes (profil fictif).', ar: 'مجموعة حرفيات (ملف وهمي).' } },
}
const f = (id: string, fr: string, ar: string, price: number, old?: number): Format => ({ id, label: { fr, ar }, price, old })

// ---- Justificatifs d'origine FICTIFS (demo: true) : aucun document réel, aucune origine réelle ----
const ev = (kind: Evidence['kind'], ref: string, issuedOn: string, fr: string, ar: string): Evidence => ({ kind, ref, issuedOn, issuer: { fr, ar }, demo: true })
const card = (n: string) => ev('producer_card', `DEMO-CP-${n}`, '2026-01-12', 'Registre fictif des producteurs', 'سجل المنتجين (وهمي)')
const mat = (n: string) => ev('raw_material', `DEMO-MP-${n}`, '2026-02-03', 'Déclaration fictive du producteur', 'تصريح وهمي من المنتج')
const loc = (n: string) => ev('local_attestation', `DEMO-AL-${n}`, '2026-02-20', 'Attestation fictive (CRDA/GDA, exemple)', 'شهادة وهمية (مثال)')
const san = (n: string) => ev('sanitary', `DEMO-AS-${n}`, '2026-03-05', 'Autorisation sanitaire fictive', 'ترخيص صحي وهمي')
const O = {
  full: (n: string, place: string, raw: 'mat' | 'loc' = 'mat'): ProductOrigin => ({ place, evidence: [card(n), raw === 'mat' ? mat(n) : loc(n), san(n)] }),
  partial: (n: string, place: string): ProductOrigin => ({ place, evidence: [card(n)] }),
  declaredOnly: (place: string): ProductOrigin => ({ place, evidence: [] }),
  none: (): ProductOrigin => ({ place: null, evidence: [] }),
}
export const products: Product[] = [
  { slug: 'miel-exemple-500', cat: 'miel', name: { fr: 'Miel (exemple)', ar: 'عسل (مثال)' }, blurb: { fr: 'Fiche de démonstration.', ar: 'صفحة للعرض التجريبي.' }, tone: '#C98F2B', formats: [f('250', '250 g', '250 غ', 22), f('500', '500 g', '500 غ', 38), f('1k', '1 kg', '1 كغ', 70)], def: '500', stock: 24, producer: 'a', origin: O.full('01', 'siliana', 'loc'), pop: 95, added: 3, rating: 4.7, reviews: 18 },
  { slug: 'miel-exemple-brut', cat: 'miel', name: { fr: 'Miel brut (exemple)', ar: 'عسل خام (مثال)' }, blurb: { fr: 'Fiche de démonstration.', ar: 'صفحة للعرض التجريبي.' }, tone: '#B27A1E', formats: [f('500', '500 g', '500 غ', 42, 49)], def: '500', stock: 6, producer: 'a', origin: O.partial('02', 'siliana'), pop: 70, added: 9, rating: 4.5, reviews: 9 },
  { slug: 'huile-exemple-1l', cat: 'huile', name: { fr: 'Huile d’olive vierge (exemple)', ar: 'زيت زيتون بكر (مثال)' }, blurb: { fr: 'Fiche de démonstration.', ar: 'صفحة للعرض التجريبي.' }, tone: '#7C8A3A', formats: [f('500', '500 ml', '500 مل', 18), f('1l', '1 L', '1 ل', 32, 36), f('5l', '5 L', '5 ل', 150)], def: '1l', stock: 40, producer: 'b', origin: O.full('03', 'siliana'), pop: 99, added: 5, rating: 4.8, reviews: 31 },
  { slug: 'bsissa-exemple', cat: 'bsissa', name: { fr: 'Bsissa (exemple)', ar: 'بسيسة (مثال)' }, blurb: { fr: 'Fiche de démonstration.', ar: 'صفحة للعرض التجريبي.' }, tone: '#B5533C', formats: [f('500', '500 g', '500 غ', 14.5)], def: '500', stock: 15, producer: 'c', origin: { place: 'siliana', evidence: [card('04'), san('04')] }, pop: 80, added: 2, rating: 4.4, reviews: 12 },
  { slug: 'hlow-exemple', cat: 'hlow', name: { fr: 'Assortiment de hlow (exemple)', ar: 'تشكيلة حلو تقليدي (مثال)' }, blurb: { fr: 'Fiche de démonstration.', ar: 'صفحة للعرض التجريبي.' }, tone: '#D08A52', formats: [f('s', 'Boîte 250 g', 'علبة 250 غ', 20), f('m', 'Boîte 500 g', 'علبة 500 غ', 36)], def: 's', stock: 0, producer: 'c', origin: O.none(), pop: 55, added: 1, rating: 4.6, reviews: 7 },
  { slug: 'khalta-exemple', cat: 'khalta', name: { fr: 'Khalta (exemple)', ar: 'خلطة (مثال)' }, blurb: { fr: 'Fiche de démonstration.', ar: 'صفحة للعرض التجريبي.' }, tone: '#8C5A3A', formats: [f('300', '300 g', '300 غ', 12)], def: '300', stock: 33, producer: 'c', origin: O.none(), pop: 48, added: 7, rating: 4.3, reviews: 5 },
  { slug: 'tomates-exemple', cat: 'tomates', name: { fr: 'Tomates séchées (exemple)', ar: 'طماطم مجففة (مثال)' }, blurb: { fr: 'Fiche de démonstration.', ar: 'صفحة للعرض التجريبي.' }, tone: '#A8402F', formats: [f('200', '200 g', '200 غ', 11)], def: '200', stock: 50, producer: 'c', origin: O.declaredOnly('siliana'), pop: 60, added: 4, rating: 4.2, reviews: 6 },
  { slug: 'romarin-exemple', cat: 'herbes', name: { fr: 'Romarin séché (exemple)', ar: 'إكليل الجبل المجفف (مثال)' }, blurb: { fr: 'Fiche de démonstration.', ar: 'صفحة للعرض التجريبي.' }, tone: '#5F7452', formats: [f('100', '100 g', '100 غ', 6)], def: '100', stock: 80, producer: 'b', origin: O.full('08', 'siliana'), pop: 40, added: 8, rating: 4.5, reviews: 4 },
  { slug: 'epices-exemple', cat: 'epices', name: { fr: 'Mélange d’épices (exemple)', ar: 'خليط توابل (مثال)' }, blurb: { fr: 'Fiche de démonstration.', ar: 'صفحة للعرض التجريبي.' }, tone: '#9B5B2A', formats: [f('150', '150 g', '150 غ', 9)], def: '150', stock: 60, producer: 'c', origin: O.none(), pop: 52, added: 6, rating: 4.1, reviews: 3 },
  { slug: 'figues-exemple', cat: 'figues', name: { fr: 'Figues séchées (exemple)', ar: 'تين مجفف (مثال)' }, blurb: { fr: 'Fiche de démonstration.', ar: 'صفحة للعرض التجريبي.' }, tone: '#6B3F5A', formats: [f('400', '400 g', '400 غ', 18), f('1k', '1 kg', '1 كغ', 40)], def: '400', stock: 4, producer: 'b', origin: O.full('10', 'siliana', 'loc'), pop: 88, added: 10, rating: 4.9, reviews: 22 },
  { slug: 'amandes-exemple', cat: 'fruits', name: { fr: 'Fruits secs (exemple)', ar: 'فواكه جافة (مثال)' }, blurb: { fr: 'Fiche de démonstration.', ar: 'صفحة للعرض التجريبي.' }, tone: '#B79266', formats: [f('300', '300 g', '300 غ', 24)], def: '300', stock: 21, producer: 'a', origin: O.full('11', 'kef'), pop: 45, added: 11, rating: 4.0, reviews: 2 },
  { slug: 'coffret-exemple', cat: 'miel', name: { fr: 'Coffret découverte (exemple)', ar: 'علبة اكتشاف (مثال)' }, blurb: { fr: 'Fiche de démonstration.', ar: 'صفحة للعرض التجريبي.' }, tone: '#354C35', formats: [f('std', 'Coffret', 'علبة', 85, 100)], def: 'std', stock: 12, producer: 'a', origin: O.full('12', 'siliana'), pop: 72, added: 12, rating: 4.8, reviews: 10 },
]
export const governorates: { id: string; fr: string; ar: string; fee: number }[] = [
  { id: 'siliana', fr: 'Siliana', ar: 'سليانة', fee: 6 }, { id: 'tunis', fr: 'Tunis', ar: 'تونس', fee: 7 }, { id: 'ariana', fr: 'Ariana', ar: 'أريانة', fee: 7 },
  { id: 'sousse', fr: 'Sousse', ar: 'سوسة', fee: 8 }, { id: 'sfax', fr: 'Sfax', ar: 'صفاقس', fee: 9 }, { id: 'kef', fr: 'Le Kef', ar: 'الكاف', fee: 8 }, { id: 'tozeur', fr: 'Tozeur', ar: 'توزر', fee: 12 },
]
export const reviewsDemo = [
  { n: { fr: 'Cliente exemple 1', ar: 'زبونة مثال 1' }, t: { fr: 'Avis fictif : emballage soigné et livraison rapide.', ar: 'رأي وهمي: تغليف جيد وتوصيل سريع.' } },
  { n: { fr: 'Client exemple 2', ar: 'زبون مثال 2' }, t: { fr: 'Avis fictif : l’origine est clairement indiquée.', ar: 'رأي وهمي: المصدر مذكور بوضوح.' } },
  { n: { fr: 'Cliente exemple 3', ar: 'زبونة مثال 3' }, t: { fr: 'Avis fictif : site simple à utiliser sur mobile.', ar: 'رأي وهمي: موقع سهل الاستعمال على الهاتف.' } },
]

/** Nom affichable d'un gouvernorat à partir de son identifiant. */
export const placeName = (id: string, lang: Lang): string => { const g = governorates.find((x) => x.id === id); return g ? (lang === 'ar' ? g.ar : g.fr) : id }
