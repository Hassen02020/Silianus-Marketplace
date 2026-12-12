import { AppProvider, safeDecode, useApp } from './store'
import { Footer, Header, Page, Toast } from './components/Layout'
import { ErrorBoundary } from './components/ErrorBoundary'
import Home from './pages/Home'
import Catalog from './pages/Catalog'
import Product from './pages/Product'
import Cart from './pages/Cart'

function NotFound() {
  const { t } = useApp()
  return <div className="wrap py-16 text-center"><h1 className="text-3xl">{t('nf_h')}</h1><p className="mt-2 text-brown-soft">{t('nf_p')}</p><a href="#/" className="btn btn-primary mt-6">{t('err_home')}</a></div>
}

function Router() {
  const { path } = useApp()
  let view
  if (path === '/') view = <Home />
  else if (path === '/catalogue') view = <Catalog />
  else if (path === '/panier') view = <Cart />
  else if (path.startsWith('/produit/') && path.length > 9) view = <Product key={path} slug={safeDecode(path.slice(9))} />
  else view = <NotFound />
  return <><Header /><Page>{view}</Page><Footer /><Toast /></>
}
export default function App() { return <ErrorBoundary><AppProvider><Router /></AppProvider></ErrorBoundary> }
