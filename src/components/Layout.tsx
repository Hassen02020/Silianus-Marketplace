import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useApp } from '../store'
import { Bag, Check, Heart, Menu, Portal, Search, X } from '../ui'

export function Logo({ light }: { light?: boolean }) {
  return (
    <a href="#/" className={'block leading-none ' + (light ? 'text-beige' : 'text-olive')} aria-label="SILIANUS">
      <span className="font-serif text-xl font-bold tracking-[.12em] min-[400px]:text-2xl sm:text-[26px] sm:tracking-[.14em]">SILIANUS</span>
      <span lang="ar" dir="rtl" className="mt-1 block font-arhead text-[13px] text-terra-dark" style={light ? { color: '#D7C5A3' } : undefined}>من خيرات سليانة</span>
    </a>
  )
}

function SearchBox({ id }: { id: string }) {
  const { t, go, lang } = useApp()
  const [q, setQ] = useState('')
  return (
    <form role="search" className="relative flex-1" onSubmit={(e) => { e.preventDefault(); go('/catalogue' + (q.trim() ? '?q=' + encodeURIComponent(q.trim()) : '')) }}>
      <label htmlFor={id} className="sr-only">{t('search_label')}</label>
      <Search className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-brown-soft" />
      <input id={id} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search_ph')} enterKeyHint="search" dir={lang === 'ar' ? 'rtl' : 'ltr'}
        className="h-12 w-full rounded-full border-[1.5px] border-line bg-white ps-12 pe-4 text-base placeholder:text-brown-soft/80" />
    </form>
  )
}

export function Header() {
  const { t, lang, setLang, count, favs, path } = useApp()
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => setOpen(false), [path])
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus() } }
    document.addEventListener('keydown', k); document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = '' }
  }, [open])
  const links: [string, string][] = [['/catalogue', 'nav_shop'], ['/catalogue?origin=1', 'nav_terroir'], ['/', 'nav_producers'], ['/catalogue?cat=miel', 'nav_gifts']]
  return (
    <>
      <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }} className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">{t('skip')}</a>
      <div className="bg-terra-dark px-3 py-1.5 text-center text-xs font-semibold text-white">{t('banner')}</div>
      <header className="sticky top-0 z-30 border-b border-line bg-ivory/95 backdrop-blur">
        <div className="wrap flex h-[68px] items-center gap-1.5 min-[400px]:gap-3 lg:gap-6">
          <button ref={btn} className="btn btn-ghost -ms-2 !px-2 lg:hidden shrink-0" aria-label={t('menu')} aria-expanded={open} onClick={() => setOpen(true)}><Menu /></button>
          <Logo />
          <nav className="ms-4 hidden items-center gap-6 text-[15px] font-semibold lg:flex" aria-label="Principal">
            {links.map(([h, k]) => <a key={k} href={'#' + h} className="py-2 hover:text-terra-dark">{t(k)}</a>)}
          </nav>
          <div className="hidden flex-1 lg:block"><SearchBox id="s-desktop" /></div>
          <div className="ms-auto flex shrink-0 items-center lg:ms-0 lg:gap-1">
            <button className="btn btn-ghost !px-2 text-sm min-[400px]:!px-3" lang={lang === 'fr' ? 'ar' : 'fr'} onClick={() => setLang(lang === 'fr' ? 'ar' : 'fr')} aria-label={lang === 'fr' ? 'التبديل إلى العربية' : 'Passer en français'}>{t('lang_switch')}</button>
            <a href="#/catalogue?fav=1" className="btn btn-ghost relative !px-2 min-[400px]:!px-2.5" aria-label={t('fav')}><Heart />{favs.length > 0 && <span className="absolute -end-0.5 top-1 grid h-5 min-w-5 place-items-center rounded-full bg-terra-dark px-1 text-[11px] text-white">{favs.length}</span>}</a>
            <a href="#/panier" className="btn btn-ghost relative !px-2 min-[400px]:!px-2.5" aria-label={`${t('cart')} (${count})`}><Bag />{count > 0 && <span className="absolute -end-0.5 top-1 grid h-5 min-w-5 place-items-center rounded-full bg-olive px-1 text-[11px] text-ivory">{count}</span>}</a>
          </div>
        </div>
        <div className="wrap pb-3 lg:hidden"><SearchBox id="s-mobile" /></div>
      </header>
      {open && (
        <Portal><div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label={t('menu')}>
          <div className="absolute inset-0 bg-brown/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 start-0 flex w-[84%] max-w-sm animate-rise flex-col bg-ivory p-5 shadow-card">
            <div className="flex items-center justify-between"><Logo /><button className="btn btn-ghost !px-2" onClick={() => setOpen(false)} aria-label={t('close')} autoFocus><X /></button></div>
            <nav className="mt-6 flex flex-col" aria-label="Mobile">
              {links.map(([h, k]) => <a key={k} href={'#' + h} className="border-b border-line py-4 text-lg font-semibold">{t(k)}</a>)}
            </nav>
          </div>
        </div></Portal>
      )}
    </>
  )
}

export function Footer() {
  const { t } = useApp()
  return (
    <footer className="mt-16 bg-brown text-[#D9D2BF]">
      <div className="wrap py-12">
        <Logo light />
        <p className="mt-4 max-w-md text-sm">{t('footer_tag')}</p>
        <p className="mt-6 text-xs opacity-80">{t('f_legal')}</p>
        <p className="mt-2 text-xs font-semibold text-beige">{t('banner')}</p>
      </div>
    </footer>
  )
}

export function Toast() {
  const { toast, t } = useApp()
  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 lg:bottom-8">
      {toast && <div className="pointer-events-auto flex animate-rise items-center gap-3 rounded-lg bg-brown px-4 py-3 text-sm font-semibold text-ivory shadow-card"><Check width={18} height={18} />{toast}<a href="#/panier" className="underline">{t('see_cart')}</a></div>}
    </div>
  )
}

export const Page = ({ children }: { children: ReactNode }) => <main id="main" className="animate-fade" tabIndex={-1}>{children}</main>
