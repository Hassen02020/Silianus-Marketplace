import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../store'
import { categories, defFormat, producers, products } from '../data'
import { Filter, Grid, List, Portal, X } from '../ui'
import { ProductCard } from '../components/ProductCard'

const PAGE = 6
export default function Catalog() {
  const { t, lang, query, go, price, favs } = useApp()
  // Paramètres d'URL : toute valeur inconnue ou invalide est ignorée (jamais de clé brute affichée, jamais de liste vide par erreur)
  const rawCat = query.get('cat') || ''; const cat = categories.includes(rawCat) ? rawCat : ''
  const q = (query.get('q') || '').toLowerCase()
  const rawProd = query.get('producer') || ''; const prod = Object.prototype.hasOwnProperty.call(producers, rawProd) ? rawProd : ''
  const originOnly = query.get('origin') === '1'; const stockOnly = query.get('stock') === '1'; const favOnly = query.get('fav') === '1'
  const rawMax = Number(query.get('max')); const maxP = Number.isFinite(rawMax) && rawMax >= 10 && rawMax <= 200 ? rawMax : 200
  const rawSort = query.get('sort') || ''; const sort = ['pop', 'new', 'asc', 'desc'].includes(rawSort) ? rawSort : 'pop'
  const [view, setView] = useState<'grid' | 'list'>('grid'); const [shown, setShown] = useState(PAGE); const [drawer, setDrawer] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const set = (k: string, v: string) => { const n = new URLSearchParams(query); if (v) n.set(k, v); else n.delete(k); go('/catalogue' + (n.toString() ? '?' + n : '')) }
  useEffect(() => setShown(PAGE), [query])
  useEffect(() => {
    if (!drawer) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { setDrawer(false); opener.current?.focus() } }
    document.addEventListener('keydown', k); document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = '' }
  }, [drawer])

  const list = useMemo(() => {
    let l = products.filter((p) => (!cat || p.cat === cat) && (!prod || p.producer === prod) && (!originOnly || p.origin === 'verified') && (!stockOnly || p.stock > 0) && (!favOnly || favs.includes(p.slug)) && defFormat(p).price <= maxP
      && (!q || (p.name.fr + ' ' + p.name.ar + ' ' + t('c_' + p.cat)).toLowerCase().includes(q)))
    const by: Record<string, (a: typeof l[0], b: typeof l[0]) => number> = { pop: (a, b) => b.pop - a.pop, new: (a, b) => b.added - a.added, asc: (a, b) => defFormat(a).price - defFormat(b).price, desc: (a, b) => defFormat(b).price - defFormat(a).price }
    return l.sort(by[sort] || by.pop)
  }, [cat, prod, originOnly, stockOnly, favOnly, favs, maxP, q, sort, t])

  const Filters = (
    <div className="space-y-6">
      <fieldset><legend className="mb-2 font-semibold">{t('category')}</legend>
        <div className="flex flex-wrap gap-2">
          <button className="chip" aria-pressed={!cat} onClick={() => set('cat', '')}>{t('all')}</button>
          {categories.map((c) => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => set('cat', c)}>{t('c_' + c)}</button>)}
        </div>
      </fieldset>
      <div><label htmlFor="max" className="mb-2 flex justify-between font-semibold"><span>{t('price_max')}</span><bdi className="text-olive">{price(maxP)}</bdi></label>
        <input id="max" type="range" min={10} max={200} step={5} value={maxP} onChange={(e) => set('max', e.target.value === '200' ? '' : e.target.value)} className="h-11 w-full" /></div>
      <div className="space-y-1">
        {([['origin', originOnly, 'origin_only'], ['stock', stockOnly, 'in_stock_only']] as const).map(([k, v, l]) => (
          <label key={k} className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-olive" checked={v} onChange={(e) => set(k, e.target.checked ? '1' : '')} />{t(l)}</label>
        ))}
      </div>
      <div><label htmlFor="prod" className="mb-2 block font-semibold">{t('producer')}</label>
        <select id="prod" className="field" value={prod} onChange={(e) => set('producer', e.target.value)}><option value="">{t('any')}</option>{Object.entries(producers).map(([id, p]) => <option key={id} value={id}>{p.name[lang]}</option>)}</select></div>
      <button className="btn btn-outline w-full" onClick={() => go('/catalogue')}>{t('reset')}</button>
    </div>
  )

  return (
    <div className="wrap py-6 sm:py-10">
      <nav aria-label="Fil d’Ariane" className="text-sm text-brown-soft"><a href="#/" className="hover:underline">{t('crumb_home')}</a> / <span>{t('shop')}</span>{cat && <> / <span>{t('c_' + cat)}</span></>}</nav>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl sm:text-4xl">{cat ? t('c_' + cat) : t('shop')}</h1>
        <p className="text-brown-soft" aria-live="polite"><bdi>{list.length}</bdi> {t('results')}</p>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button ref={opener} className="btn btn-outline !min-h-11 lg:hidden" onClick={() => setDrawer(true)}><Filter width={18} height={18} />{t('filters')}</button>
        <div className="ms-auto flex items-center gap-2">
          <label htmlFor="sort" className="sr-only">{t('sort')}</label>
          <select id="sort" className="field !h-11 !w-auto" value={sort} onChange={(e) => set('sort', e.target.value)}>
            {['pop', 'new', 'asc', 'desc'].map((s) => <option key={s} value={s}>{t('sort')} : {t('sort_' + (s === 'pop' ? 'pop' : s))}</option>)}
          </select>
          <div className="hidden gap-1 sm:flex" role="group" aria-label="Affichage">
            <button className="chip !px-3" aria-pressed={view === 'grid'} onClick={() => setView('grid')} aria-label={t('grid')}><Grid width={18} height={18} /></button>
            <button className="chip !px-3" aria-pressed={view === 'list'} onClick={() => setView('list')} aria-label={t('list')}><List width={18} height={18} /></button>
          </div>
        </div>
      </div>
      <div className="mt-6 grid gap-8 lg:grid-cols-[270px_1fr]">
        <aside className="card hidden h-fit p-5 lg:block" aria-label={t('filters')}>{Filters}</aside>
        <div>
          {list.length === 0 ? (
            <div className="card p-10 text-center"><h2 className="text-2xl">{t('empty_h')}</h2><p className="mt-2 text-brown-soft">{t('empty_p')}</p><button className="btn btn-primary mt-5" onClick={() => go('/catalogue')}>{t('reset')}</button></div>
          ) : (
            <>
              <div className={view === 'list' ? 'grid gap-3 sm:gap-4' : 'grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3'}>{list.slice(0, shown).map((p) => <ProductCard key={p.slug} p={p} list={view === 'list'} />)}</div>
              {shown < list.length && <div className="mt-8 text-center"><button className="btn btn-outline" onClick={() => setShown((s) => s + PAGE)}>{t('more')} ({list.length - shown})</button></div>}
            </>
          )}
        </div>
      </div>
      {drawer && (
        <Portal>
          <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label={t('filters')}>
            <div className="absolute inset-0 bg-brown/50" onClick={() => setDrawer(false)} />
            <div className="absolute inset-x-0 bottom-0 flex max-h-[88vh] animate-rise flex-col rounded-t-2xl bg-ivory [@supports(height:1dvh)]:max-h-[88dvh]">
              <div className="flex shrink-0 items-center justify-between border-b border-line p-4"><h2 className="text-xl">{t('filters')}</h2><button className="btn btn-ghost !px-2" onClick={() => { setDrawer(false); opener.current?.focus() }} aria-label={t('close')} autoFocus><X /></button></div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{Filters}</div>
              <div className="shrink-0 border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"><button className="btn btn-primary w-full" onClick={() => { setDrawer(false); opener.current?.focus() }}>{t('show_results')} ({list.length})</button></div>
            </div>
          </div>
        </Portal>
      )}
    </div>
  )
}
