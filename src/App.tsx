import { useEffect, useRef } from 'react'
import { AppProvider, safeDecode, useApp } from './store'
import { findProduct } from './data'
import { Footer, Header, Page, Toast } from './components/Layout'
import { ErrorBoundary } from './components/ErrorBoundary'
import Home from './pages/Home'
import Catalog from './pages/Catalog'
import Product from './pages/Product'
import Cart from './pages/Cart'
import OriginInfo from './pages/OriginInfo'

function NotFound() {
  const { t } = useApp()
  return <div className="wrap py-16 text-center"><h1 className="text-3xl">{t('nf_h')}</h1><p className="mt-2 text-brown-soft">{t('nf_p')}</p><a href="#/" className="btn btn-primary mt-6">{t('err_home')}</a></div>
}

function Router() {
  const { path, t, lang } = useApp()
  const slug = path.startsWith('/produit/') && path.length > 9 ? safeDecode(path.slice(9)) : ''
  const product = slug ? findProduct(slug) : undefined
  const title = path === '/' ? t('title_home') : path === '/catalogue' ? t('shop') : path === '/panier' ? t('cart') : path === '/origine' ? t('org_h') : slug ? (product ? product.name[lang] : t('not_found')) : t('nf_h')
  useEffect(() => { document.title = `${title} — ${t('title_suffix')}` }, [title, t])
  // Changement de PAGE : le focus passe au titre (H1) pour les lecteurs d'écran et la navigation clavier
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    const h1 = document.querySelector<HTMLElement>('main h1'); if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }) }
  }, [path])
  let view
  if (path === '/') view = <Home />
  else if (path === '/catalogue') view = <Catalog />
  else if (path === '/panier') view = <Cart />
  else if (path === '/origine') view = <OriginInfo />
  else if (path.startsWith('/produit/') && path.length > 9) view = <Product key={path} slug={safeDecode(path.slice(9))} />
  else view = <NotFound />
  return <><Header /><Page>{view}</Page><Footer /><Toast /></>
}
export default function App() { return <ErrorBoundary><AppProvider><Router /></AppProvider></ErrorBoundary> }
