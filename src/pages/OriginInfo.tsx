import { useApp } from '../store'
import { EVIDENCE_KINDS } from '../origin'

/** Règles de vérification de l'origine appliquées par le prototype (proposition, à faire valider). */
export default function OriginInfo() {
  const { t, href } = useApp()
  const required = ['producer_card', 'raw_material|local_attestation', 'sanitary']
  return (
    <div className="wrap max-w-3xl py-8 sm:py-12">
      <nav aria-label={t('breadcrumb')} className="text-sm text-brown-soft"><a href={href('/')} className="hover:underline">{t('crumb_home')}</a> / <span>{t('org_h')}</span></nav>
      <h1 className="mt-2 text-3xl sm:text-4xl">{t('org_h')}</h1>
      <p role="note" className="mt-4 rounded-lg border-[1.5px] border-terra-dark bg-beige-soft p-4 font-semibold text-brown">{t('org_banner')}</p>
      <section className="mt-8" aria-labelledby="def"><h2 id="def" className="text-2xl">{t('org_def_h')}</h2><p className="mt-2 text-brown-soft">{t('org_def_p')}</p>
        <ol className="mt-3 list-decimal space-y-2 ps-6">{required.map((r) => <li key={r}>{r.split('|').map((k) => t('ev_' + k)).join(' / ')}</li>)}</ol>
        <p className="mt-3 text-sm text-brown-soft">{EVIDENCE_KINDS.map((k) => t('ev_' + k)).join(' · ')}</p></section>
      <section className="mt-8" aria-labelledby="words"><h2 id="words" className="text-2xl">{t('org_words_h')}</h2><p className="mt-2 text-brown-soft">{t('org_words_p')}</p></section>
      <section className="mt-8" aria-labelledby="not"><h2 id="not" className="text-2xl">{t('org_not_h')}</h2><p className="mt-2 text-brown-soft">{t('org_not_p')}</p></section>
      <section className="mt-8" aria-labelledby="ctx"><h2 id="ctx" className="text-2xl">{t('org_ctx_h')}</h2><p className="mt-2 text-brown-soft">{t('org_ctx_p')}</p></section>
    </div>
  )
}
