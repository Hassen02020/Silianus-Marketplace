import { useEffect, useState } from 'react'
import { useApp } from '../store'
import { categories, producers, products, reviewsDemo } from '../data'
import { Chevron, Jar, Landscape, Motif, Star, jarVariant } from '../ui'
import { ProductCard } from '../components/ProductCard'

const catTone: Record<string, string> = { miel: '#C98F2B', huile: '#7C8A3A', bsissa: '#B5533C', hlow: '#D08A52', khalta: '#8C5A3A', tomates: '#A8402F', herbes: '#5F7452', epices: '#9B5B2A', fruits: '#B79266', figues: '#6B3F5A' }

export default function Home() {
  const { t, lang, query, href } = useApp()
  const [mail, setMail] = useState(''); const [ok, setOk] = useState(false)
  // Lien « Producteurs » (#/?s=producteurs) : défile jusqu'à la section sur l'accueil
  useEffect(() => { if (query.get('s') === 'producteurs') document.getElementById('producteurs')?.scrollIntoView({ block: 'start' }) }, [query])
  const featured = [...products].sort((a, b) => b.pop - a.pop).slice(0, 4)
  const fresh = [...products].sort((a, b) => b.added - a.added).slice(0, 4)
  return (
    <>
      <section className="bg-olive-dark text-ivory">
        <div className="grid lg:grid-cols-[1.05fr_1fr]">
          <div className="wrap flex flex-col justify-center py-10 sm:py-16 lg:max-w-none lg:ps-[max(1.5rem,calc((100vw-1200px)/2))] lg:pe-12">
            <span className="tag !text-beige">{t('hero_tag')}</span>
            <h1 className="mt-3 text-4xl sm:text-5xl lg:text-[56px]">{t('hero_h')}</h1>
            <p className="mt-4 max-w-lg text-lg text-ivory/90">{t('hero_p')}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href={href('/catalogue')} className="btn btn-accent">{t('hero_cta1')}</a>
              <a href={href('/?s=producteurs')} className="btn border-[1.5px] border-ivory text-ivory hover:bg-ivory hover:text-olive-dark">{t('hero_cta2')}</a>
            </div>
          </div>
          <div className="relative h-56 sm:h-80 lg:h-auto lg:min-h-[520px]">
            <Landscape />
            <span className="absolute inset-x-0 bottom-2 text-center text-[11px] font-semibold text-ivory/90">{t('photo_ph')}</span>
          </div>
        </div>
      </section>
      <Motif />

      <section className="wrap py-12 sm:py-16" aria-labelledby="cats">
        <h2 id="cats" className="text-3xl sm:text-4xl">{t('cats')}</h2>
        <p className="mb-7 mt-2 text-brown-soft">{t('cats_sub')}</p>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {categories.map((c) => (
            <li key={c}>
              <a href={href('/catalogue?cat=' + c)} className="flex min-h-[72px] items-center gap-3 rounded-xl border border-line bg-white p-3 transition-colors duration-200 hover:border-olive">
                <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-beige-soft"><span className="block h-9 w-9" aria-hidden="true"><Jar tone={catTone[c]} label={false} variant={jarVariant({ cat: c } as never)} /></span></span>
                <span className="text-[15px] font-semibold leading-tight">{t('c_' + c)}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      {[['featured', featured], ['news', fresh]].map(([k, list], i) => (
        <section key={k as string} className={'py-12 ' + (i === 0 ? 'bg-beige-soft/60' : '')} aria-labelledby={k as string}>
          <div className="wrap">
            <div className="mb-7 flex items-end justify-between gap-4">
              <div><h2 id={k as string} className="text-3xl sm:text-4xl">{t(k as string)}</h2>{i === 0 && <p className="mt-2 text-brown-soft">{t('featured_sub')}</p>}</div>
              <a href={href('/catalogue')} className="inline-flex min-h-11 shrink-0 items-center gap-1 font-semibold text-olive hover:underline">{t('see_all')}<Chevron width={18} height={18} /></a>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{(list as typeof products).map((p) => <ProductCard key={p.slug} p={p} />)}</div>
          </div>
        </section>
      ))}

      <section className="bg-olive py-10 text-ivory" aria-labelledby="eng">
        <div className="wrap"><h2 id="eng" className="text-2xl sm:text-3xl">{t('eng_h')}</h2><p className="mt-2 max-w-2xl text-ivory/85">{t('eng_p')}</p><a href={href('/origine')} className="btn mt-4 border-[1.5px] border-ivory text-ivory hover:bg-ivory hover:text-olive-dark">{t('eng_link')}</a></div>
      </section>

      <section id="producteurs" className="wrap scroll-mt-40 py-12 sm:py-16" aria-labelledby="prod">
        <h2 id="prod" className="text-3xl sm:text-4xl">{t('producers')}</h2>
        <p className="mb-7 mt-2 text-brown-soft">{t('producers_sub')}</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {Object.entries(producers).map(([id, p]) => (
            <a key={id} href={href('/catalogue?producer=' + id)} className="card flex items-center gap-4 p-4 transition-colors hover:border-olive">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-olive font-serif text-xl text-beige">{id.toUpperCase()}</span>
              <span><b className="block">{p.name[lang]}</b><span className="text-sm text-brown-soft">{p.blurb[lang]}</span></span>
            </a>
          ))}
        </div>
      </section>

      <section className="bg-beige-soft/60 py-12 sm:py-16">
        <div className="wrap grid items-center gap-8 lg:grid-cols-2 lg:gap-14">
          <div className="relative h-64 overflow-hidden rounded-2xl sm:h-80"><Landscape /><span className="absolute inset-x-0 bottom-2 text-center text-[11px] font-semibold text-ivory/90">{t('photo_ph')}</span></div>
          <div><span className="tag">{t('story_tag')}</span><h2 className="mt-2 text-3xl sm:text-4xl">{t('story_h')}</h2><p className="mt-4 text-lg text-brown-soft">{t('story_p')}</p></div>
        </div>
      </section>

      <section className="wrap py-12 sm:py-16" aria-labelledby="rev">
        <h2 id="rev" className="text-3xl sm:text-4xl">{t('reviews')}</h2><p className="mb-7 mt-2 text-brown-soft">{t('reviews_note')}</p>
        <div className="grid gap-4 md:grid-cols-3">
          {reviewsDemo.map((r, i) => (
            <figure key={i} className="card p-5">
              <div className="flex text-terra" aria-label="5/5">{[0, 1, 2, 3, 4].map((s) => <Star key={s} width={18} height={18} />)}</div>
              <blockquote className="mt-3">{r.t[lang]}</blockquote><figcaption className="mt-3 text-sm font-semibold text-brown-soft">{r.n[lang]}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="wrap" aria-labelledby="nl">
        <form className="card flex flex-col gap-4 bg-olive p-6 text-ivory sm:flex-row sm:items-center sm:p-8" onSubmit={(e) => { e.preventDefault(); setOk(true) }}>
          <div className="sm:flex-1"><h2 id="nl" className="text-2xl">{t('newsletter_h')}</h2><p className="text-ivory/85">{ok ? t('subscribed') : t('newsletter_p')}</p></div>
          {!ok && <div className="flex flex-col gap-3 sm:w-[28rem] sm:flex-row">
            <label className="sr-only" htmlFor="nl-mail">{t('email')}</label>
            <input id="nl-mail" type="email" required inputMode="email" autoComplete="email" value={mail} onChange={(e) => setMail(e.target.value)} placeholder={t('email')} className="field flex-1" />
            <button className="btn btn-accent">{t('subscribe')}</button>
          </div>}
        </form>
      </section>
    </>
  )
}
