import { useState } from 'react'
import { useApp } from '../store'
import { producers, products } from '../data'
import { Heart, Jar, Minus, OriginBadge, Plus, Price, Star, Stock, jarVariant } from '../ui'
import { ProductCard } from '../components/ProductCard'

export default function Product({ slug }: { slug: string }) {
  const { t, lang, add, notify, favs, toggleFav } = useApp()
  const p = products.find((x) => x.slug === slug)
  const [fmt, setFmt] = useState(p?.formats[0].id || ''); const [qty, setQty] = useState(1); const [img, setImg] = useState(0)
  if (!p) return <div className="wrap py-16 text-center"><h1 className="text-3xl">{t('not_found')}</h1><a href="#/catalogue" className="btn btn-primary mt-6">{t('back_shop')}</a></div>
  const f = p.formats.find((x) => x.id === fmt) || p.formats[0]
  const fav = favs.includes(p.slug)
  const related = products.filter((x) => x.slug !== p.slug && (x.cat !== p.cat || x.producer === p.producer)).slice(0, 4)
  const tones = [p.tone, '#EDE5D3', '#D7C5A3']
  const out = p.stock === 0
  const addNow = () => { add(p.slug, f.id, qty); notify(t('added')) }
  const rows: [string, string][] = [['ingredients', t('demo_val')], ['allergens', t('demo_val')], ['storage', t('demo_val')], ['lot', 'LOT-DEMO-0001'], ['origin', p.origin === 'verified' ? t('origin_ok') : t('origin_pending')]]
  return (
    <div className="wrap py-6 pb-28 sm:py-10 lg:pb-10">
      <nav aria-label="Fil d’Ariane" className="text-sm text-brown-soft"><a href="#/" className="hover:underline">{t('crumb_home')}</a> / <a href="#/catalogue" className="hover:underline">{t('shop')}</a> / <a href={'#/catalogue?cat=' + p.cat} className="hover:underline">{t('c_' + p.cat)}</a></nav>
      <div className="mt-5 grid gap-8 lg:grid-cols-2 lg:gap-14">
        <div>
          <div className="card aspect-square overflow-hidden"><div className="h-full w-full" style={{ background: tones[img] === '#EDE5D3' ? '#EDE5D3' : undefined }}><Jar tone={tones[img]} variant={(jarVariant(p) + img) % 3} /></div></div>
          <div className="mt-3 flex gap-3" role="group" aria-label="Galerie">
            {[0, 1, 2].map((i) => <button key={i} onClick={() => setImg(i)} aria-pressed={img === i} aria-label={`Image ${i + 1}`} className={'h-20 w-20 overflow-hidden rounded-lg border-2 ' + (img === i ? 'border-olive' : 'border-line')}><Jar tone={tones[i]} label={false} variant={(jarVariant(p) + i) % 3} /></button>)}
          </div>
        </div>
        <div>
          <div className="flex flex-wrap gap-2"><Stock n={p.stock} /><OriginBadge o={p.origin} /></div>
          <h1 className="mt-3 text-3xl sm:text-4xl">{p.name[lang]}</h1>
          <p className="mt-1 font-arhead text-xl text-terra-dark" lang="ar" dir="rtl">{p.name.ar}</p>
          <div className="mt-2 flex items-center gap-2 text-sm text-brown-soft"><span className="flex text-terra" aria-hidden="true">{[0, 1, 2, 3, 4].map((s) => <Star key={s} width={16} height={16} />)}</span><bdi>{p.rating.toFixed(1)}</bdi> (<bdi>{p.reviews}</bdi>)</div>
          <div className="mt-4"><Price v={f.price} old={f.old} big /></div>
          <p className="mt-3 text-brown-soft">{p.blurb[lang]} {t('no_claims')}</p>
          <p className="mt-2 text-sm text-brown-soft">{t('by')} <a href={'#/catalogue?producer=' + p.producer} className="font-semibold text-olive underline">{producers[p.producer].name[lang]}</a></p>

          <fieldset className="mt-6"><legend className="mb-2 font-semibold">{t('format')}</legend>
            <div className="flex flex-wrap gap-2">{p.formats.map((x) => <button key={x.id} className="chip" aria-pressed={fmt === x.id} onClick={() => setFmt(x.id)}>{x.label[lang]}</button>)}</div>
          </fieldset>
          <div className="mt-6 hidden items-stretch gap-3 lg:flex">
            <Qty qty={qty} setQty={setQty} />
            <button className="btn btn-accent flex-1 !min-h-12 text-lg" disabled={out} onClick={addNow}>{out ? t('out_stock') : t('add')}</button>
            <button className="btn btn-outline !px-3" aria-pressed={fav} aria-label={fav ? t('fav_remove') : t('fav_add')} onClick={() => toggleFav(p.slug)}><Heart filled={fav} /></button>
          </div>
          <p className="mt-3 text-sm text-brown-soft">{t('delivery_info')}</p>

          <section className="mt-8" aria-labelledby="fi">
            <h2 id="fi" className="mb-2 text-xl">{t('food_info')}</h2>
            <div className="card divide-y divide-line">
              {rows.map(([k, v]) => <details key={k} className="group p-4" open={k === 'ingredients'}><summary className="flex min-h-6 cursor-pointer list-none items-center justify-between font-semibold"><span>{t(k)}</span><Plus width={18} height={18} className="transition-transform group-open:rotate-45" /></summary><p className="mt-2 text-brown-soft">{v}</p></details>)}
            </div>
          </section>
        </div>
      </div>

      <section className="mt-14" aria-labelledby="rel"><h2 id="rel" className="mb-6 text-2xl sm:text-3xl">{t('complementary')}</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{related.map((x) => <ProductCard key={x.slug} p={x} />)}</div></section>

      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-line bg-ivory/95 p-3 backdrop-blur lg:hidden">
        <div className="min-w-0"><Price v={f.price * qty} /></div>
        <Qty qty={qty} setQty={setQty} compact />
        <button className="btn btn-accent flex-1" disabled={out} onClick={addNow}>{out ? t('out_stock') : t('add')}</button>
      </div>
    </div>
  )
}
function Qty({ qty, setQty, compact }: { qty: number; setQty: (n: number) => void; compact?: boolean }) {
  const { t } = useApp()
  return (
    <div className="inline-flex items-center rounded-md border-[1.5px] border-line bg-white" role="group" aria-label={t('qty')}>
      <button className="grid h-11 w-11 place-items-center" onClick={() => setQty(Math.max(1, qty - 1))} aria-label={t('dec')}><Minus width={18} height={18} /></button>
      <output className={'text-center font-semibold ' + (compact ? 'w-6' : 'w-10')} aria-live="polite"><bdi>{qty}</bdi></output>
      <button className="grid h-11 w-11 place-items-center" onClick={() => setQty(Math.min(20, qty + 1))} aria-label={t('inc')}><Plus width={18} height={18} /></button>
    </div>
  )
}
