import { useApp } from '../store'
import type { Product } from '../data'
import { defFormat, producers } from '../data'
import { Heart, Jar, OriginBadge, Price, Stock, jarVariant, Plus } from '../ui'

export function ProductCard({ p, list }: { p: Product; list?: boolean }) {
  const { lang, t, favs, toggleFav, add, room, href } = useApp()
  const f = defFormat(p)
  const fav = favs.includes(p.slug)
  const canAdd = p.stock > 0 && room(p.slug) > 0
  return (
    <article className={'card group relative overflow-hidden transition-shadow duration-200 hover:shadow-lg ' + (list ? 'flex flex-row' : 'flex flex-col')}>
      <a href={href('/produit/' + p.slug)} className={'block ' + (list ? 'w-36 shrink-0 sm:w-48' : '')} aria-label={p.name[lang]} tabIndex={-1}>
        <div className="aspect-square bg-beige-soft"><Jar tone={p.tone} label={false} variant={jarVariant(p)} /></div>
      </a>
      {/* z-20 : le cœur doit rester au-dessus du lien étiré (after:inset-0) du titre, sinon le clic navigue vers la fiche */}
      <button onClick={() => toggleFav(p.slug)} aria-pressed={fav} aria-label={fav ? t('fav_remove') : t('fav_add')} className="absolute end-2 top-2 z-20 grid h-11 w-11 place-items-center rounded-full bg-white/90 text-olive shadow-sm hover:bg-white"><Heart filled={fav} /></button>
      {f.old && <span className="badge pointer-events-none absolute start-2 top-2 bg-terra-dark text-white">{t('promo')} <bdi>-{Math.round((1 - f.price / f.old) * 100)}%</bdi></span>}
      <div className="flex flex-1 flex-col gap-2 p-3.5 sm:p-4">
        <div className="flex flex-wrap gap-1.5"><Stock n={p.stock} /></div>
        <h3 className="font-sans text-[15px] font-semibold leading-snug sm:text-base" style={{ fontFamily: 'inherit', letterSpacing: 0 }}>
          <a href={href('/produit/' + p.slug)} className="after:absolute after:inset-0 hover:text-terra-dark focus-visible:outline-offset-0">{p.name[lang]}</a>
        </h3>
        <p className="text-[13px] text-brown-soft">{t('by')} {producers[p.producer].name[lang]}</p>
        {list && <div className="hidden sm:block"><OriginBadge o={p.origin} /></div>}
        <div className="mt-auto flex items-end justify-between gap-2 pt-1">
          <div className="min-w-0">
            <Price v={f.price} old={f.old} />
            {/* format auquel correspond le prix affiché ; c'est aussi celui que le bouton « + » ajoute */}
            <div className="text-[13px] text-brown-soft">{f.label[lang]}</div>
          </div>
          <button disabled={!canAdd} onClick={() => add(p.slug, f.id, 1)} className="btn btn-primary relative z-10 !min-h-11 !px-3" aria-label={`${t('add')} (${f.label[lang]}) — ${p.name[lang]}`}><Plus width={18} height={18} /></button>
        </div>
      </div>
    </article>
  )
}
