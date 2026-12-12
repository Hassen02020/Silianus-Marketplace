import { Component, type ReactNode } from 'react'
import { dict } from '../i18n'
import { readLang, resetLocalData } from '../store'
import { buildUrl } from '../router'

/** Écran de secours : évite l'écran blanc si un rendu lève une exception.
 *  Volontairement autonome : n'utilise ni le contexte de l'app ni Intl, pour rester fonctionnel même si ceux-ci sont en cause. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidCatch(error: Error) { console.error('[SILIANUS] erreur de rendu interceptée :', error.message) }
  render() {
    if (!this.state.error) return this.props.children
    const lang = readLang(); const t = (k: string) => dict[lang][k] ?? k
    const retry = () => { window.location.assign(buildUrl('/', lang)) }   // rechargement complet : état neuf
    const reset = () => { resetLocalData(); retry() }
    return (
      <main role="alert" dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-6 py-16">
        <span className="font-serif text-2xl font-bold tracking-[.14em] text-olive">SILIANUS</span>
        <h1 className="text-3xl">{t('err_h')}</h1>
        <p className="text-brown-soft">{t('err_p')}</p>
        <div className="flex flex-wrap gap-3">
          <button className="btn btn-primary" onClick={retry}>{t('err_retry')}</button>
          <button className="btn btn-outline" onClick={reset}>{t('err_reset')}</button>
        </div>
      </main>
    )
  }
}
