import { AppProvider, useApp } from './store'
import { Footer, Header, Page, Toast } from './components/Layout'
import Home from './pages/Home'
import Catalog from './pages/Catalog'
import Product from './pages/Product'
import Cart from './pages/Cart'

function Router() {
  const { path } = useApp()
  const view = path.startsWith('/produit/') ? <Product key={path} slug={decodeURIComponent(path.slice(9))} />
    : path === '/catalogue' ? <Catalog /> : path === '/panier' ? <Cart /> : <Home />
  return <><Header /><Page>{view}</Page><Footer /><Toast /></>
}
export default function App() { return <AppProvider><Router /></AppProvider> }
