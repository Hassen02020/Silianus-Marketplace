import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { initialLoc } from './store'

const root = document.getElementById('root')!
const app = <StrictMode><App /></StrictMode>
// Hydratation seulement si le HTML pré-rendu correspond EXACTEMENT à la page demandée (même langue, même chemin, pas de requête) ;
// sinon (requête de filtre, redirection de langue mémorisée, page 404…), rendu client classique : jamais d'écart d'hydratation.
const loc = initialLoc(); const key = `${loc.lang}:${loc.path}`
if (root.dataset.ssr === key && !window.location.search) hydrateRoot(root, app)
else { root.replaceChildren(); createRoot(root).render(app) }
