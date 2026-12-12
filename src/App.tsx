import { lazy, Suspense, useEffect, useRef } from 'react'
import { AppProvider, useApp } from './store'
import { matchRoute } from './router'
import { applyHead, buildHead } from './seo'
import { Footer, Header, Page, Toast } from './components/Layout'
import { ErrorBoundary } from './components/ErrorBoundary'
import Home from './pages/Home'
import Catalog from './pages/Catalog'
import Product from './pages/Product'
import Cart from './pages/Cart'
import OriginInfo from './pages/OriginInfo'

const AdminApp = lazy(() => import('./admin/AdminApp'))   // chunk séparé : le site public n'embarque pas une ligne du back-office
const adminShell = (lang: string) => <div className="p-10 text-center" role="status">{lang === 'ar' ? 'جارٍ تحميل لوحة الإدارة…' : 'Chargement du back-office…'}<noscript><p>{lang === 'ar' ? 'تتطلب لوحة الإدارة تفعيل JavaScript.' : 'Le back-office nécessite JavaScript.'}</p></noscript></div>

function NotFound() {
  const { t, href } = useApp()
  return <div className="wrap py-16 text-center"><h1 className="text-3xl">{t('nf_h')}</h1><p className="mt-2 text-brown-soft">{t('nf_p')}</p><a href={href('/')} className="btn btn-primary mt-6">{t('err_home')}</a></div>
}

export function Router() {
  const { path, query, lang } = useApp()
  const m = matchRoute(path)
  // <head> : titre, description, canonique, hreflang, Open Graph, robots, JSON-LD — recalculés à chaque changement de page ou de langue
  const head = buildHead({ lang, path, query })
  const headKey = JSON.stringify([head.title, head.description, head.canonical, head.robots])
  useEffect(() => { applyHead(head) }, [headKey])   // eslint-disable-line react-hooks/exhaustive-deps
  // Changement de PAGE : le focus passe au titre (H1) pour les lecteurs d'écran et la navigation clavier
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    const h1 = document.querySelector<HTMLElement>('main h1'); if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }) }
  }, [path])
  if (m.name === 'admin') return typeof document === 'undefined' ? adminShell(lang) : <Suspense fallback={adminShell(lang)}><AdminApp section={m.slug ?? null} /></Suspense>   // pas de SSR : coquille statique côté serveur, rendu client ensuite
  let view
  if (m.name === 'home') view = <Home />
  else if (m.name === 'shop') view = <Catalog />
  else if (m.name === 'cart') view = <Cart />
  else if (m.name === 'origin') view = <OriginInfo />
  else if (m.name === 'product') view = <Product key={path} slug={m.slug ?? ''} />
  else view = <NotFound />
  return <><Header /><Page>{view}</Page><Footer /><Toast /></>
}
export default function App({ initialUrl }: { initialUrl?: string }) { return <ErrorBoundary><AppProvider initialUrl={initialUrl}><Router /></AppProvider></ErrorBoundary> }
