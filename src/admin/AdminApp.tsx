// Application back-office : connexion de démonstration, navigation par rôle, contrôle d'accès par section, mise en page responsive FR/AR.
import { useEffect, useState } from 'react'
import { useApp } from '../store'
import { AdminProvider, useAdmin } from './store'
import { sectionAllowed, SECTIONS } from './rbac.ts'
import { Drawer } from './kit'
import { Audit, Claims, Contents, Promotions, Reviews, SettingsPage, Shipping, Translations, Users } from './pages3'
import { Categories, Margins, Products, Purchases, Stocks, Suppliers } from './pages2'
import { Customers, Dashboard, Orders } from './pages1'

const PAGES: Record<string, () => React.JSX.Element | null> = {
  'tableau-de-bord': Dashboard, commandes: Orders, clients: Customers, produits: Products, categories: Categories, stocks: Stocks, fournisseurs: Suppliers, achats: Purchases, marges: Margins,
  livraisons: Shipping, promotions: Promotions, avis: Reviews, reclamations: Claims, contenus: Contents, traductions: Translations, parametres: SettingsPage, audit: Audit, utilisateurs: Users,
}

const who = (u: { name: string; role: string } | null, ta: (k: string) => string) => { if (!u) return null; const nm = u.name.replace('Compte démo · ', ''); const r = ta('r_' + u.role); return nm === r ? <strong>{r}</strong> : <>{nm} · <strong>{r}</strong></> }
function Banner() { const { ta } = useAdmin(); return <p role="note" data-testid="demo-banner" className="bg-terra-dark px-3 py-1.5 text-center text-xs font-semibold text-white sm:px-4 sm:py-2 sm:text-sm">{ta('demo')}</p> }

function Login() {
  const { db, ta, login } = useAdmin(); const { lang, setLang, href } = useApp()
  return (
    <div className="min-h-screen bg-ivory">
      <Banner />
      <main className="mx-auto max-w-xl px-4 py-8" id="admin-main">
        <div className="mb-4 flex items-center justify-between"><p className="font-serif text-lg font-bold text-olive">{ta('app')}</p><button type="button" className="btn btn-ghost" onClick={() => setLang(lang === 'fr' ? 'ar' : 'fr')}>{ta('lang_switch')}</button></div>
        <h1 className="mb-2 text-2xl">{ta('login_h')}</h1><p className="mb-4 text-brown-soft">{ta('login_p')}</p>
        <ul className="space-y-2">{db.users.filter((u) => u.active).map((u) => <li key={u.id}><button type="button" className="btn btn-outline w-full !justify-between text-start" onClick={() => login(u.id)} data-user={u.id}><span>{ta('login_btn')} <strong>{ta('r_' + u.role)}</strong></span><span className="text-xs font-normal">{u.name.replace('Compte démo · ', '')}</span></button></li>)}</ul>
        <p className="mt-6"><a className="underline" href={href('/')}>{ta('store')}</a></p>
      </main>
    </div>
  )
}

function Layout({ section }: { section: string | null }) {
  const { user, ta, logout, can, toast } = useAdmin(); const { lang, setLang, href } = useApp(); const [menu, setMenu] = useState(false)
  const allowed = SECTIONS.filter((s) => can(s.perm)); const first = allowed[0]?.id ?? null
  const cur = section ?? first; const known = cur !== null && cur in PAGES; const ok = known && sectionAllowed(user, cur)
  useEffect(() => { setMenu(false) }, [cur])
  const nav = (
    <nav aria-label={ta('menu')}><ul className="space-y-1">{allowed.map((s) => <li key={s.id}><a href={href('/admin/' + s.id)} aria-current={s.id === cur ? 'page' : undefined} className={`flex min-h-[44px] items-center rounded-md px-3 text-sm font-semibold ${s.id === cur ? 'bg-olive text-ivory' : 'hover:bg-beige-soft'}`}>{ta('s_' + s.id)}</a></li>)}</ul></nav>
  )
  const Page = ok && cur ? PAGES[cur] : null
  return (
    <div className="min-h-screen bg-ivory">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">{ta('skip')}</a>
      <Banner />
      <header className="flex flex-wrap items-center gap-x-1 gap-y-0 border-b border-line bg-white px-3 py-1.5 sm:gap-2 sm:py-2">
        <button type="button" className="btn btn-outline !min-h-[44px] !px-3 lg:hidden" onClick={() => setMenu(true)} aria-haspopup="dialog">{ta('menu')}</button>
        <span className="me-auto font-serif text-lg font-bold text-olive">{ta('app')}</span>
        <span className="hidden text-sm sm:inline" data-testid="whoami">{who(user, ta)}</span>
        <button type="button" className="btn btn-ghost !min-h-[44px] !px-3 text-sm sm:!px-5 sm:text-base" onClick={() => setLang(lang === 'fr' ? 'ar' : 'fr')}>{ta('lang_switch')}</button>
        <a className="btn btn-ghost !min-h-[44px] !px-3 text-sm sm:!px-5 sm:text-base" href={href('/')}>{ta('store')}</a>
        <button type="button" className="btn btn-outline !min-h-[44px] !px-3 text-sm sm:!px-5 sm:text-base" onClick={logout}>{ta('logout')}</button>
      </header>
      <div className="mx-auto flex max-w-[1400px] gap-4 px-3 py-4">
        <aside className="hidden w-60 shrink-0 lg:block">{nav}</aside>
        <main id="admin-main" className="min-w-0 flex-1" tabIndex={-1}>
          {Page ? <><h1 className="mb-4 text-2xl">{ta('s_' + cur)}</h1><Page /></>
            : known ? <div role="alert" data-testid="denied"><h1 className="mb-2 text-2xl">{ta('denied_h')}</h1><p className="mb-4">{ta('denied_p')}</p>{first && <a className="btn btn-primary" href={href('/admin/' + first)}>{ta('denied_back')}</a>}</div>
              : <div data-testid="admin-notfound"><h1 className="mb-2 text-2xl">{lang === 'ar' ? 'الصفحة غير موجودة' : 'Page introuvable'}</h1>{first && <a className="btn btn-primary" href={href('/admin/' + first)}>{ta('denied_back')}</a>}</div>}
        </main>
      </div>
      {menu && <Drawer title={ta('menu')} onClose={() => setMenu(false)}>{nav}</Drawer>}
      <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4">{toast && <p className={`pointer-events-auto max-w-lg rounded-md px-4 py-3 text-sm font-semibold text-white shadow-card ${toast.kind === 'ok' ? 'bg-olive' : 'bg-err'}`}>{toast.text}</p>}</div>
    </div>
  )
}

function Gate({ section }: { section: string | null }) {
  const { user } = useAdmin()
  return user ? <Layout section={section} /> : <Login />
}
export default function AdminApp({ section }: { section: string | null }) { return <AdminProvider><Gate section={section} /></AdminProvider> }
