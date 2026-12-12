import { useState } from 'react'
import { useApp } from '../store'
import { governorates, products } from '../data'
import { Check, Jar, Minus, Plus, Trash, jarVariant } from '../ui'

const FREE_FROM = 150
/** Numéro tunisien à 8 chiffres (premier chiffre 2-9), avec ou sans +216 / 00216 / 216, séparateurs usuels tolérés. */
const normPhone = (raw: string): string | null => {
  let d = raw.replace(/[\s().-]/g, '')
  if (d.startsWith('+216')) d = d.slice(4); else if (d.startsWith('00216')) d = d.slice(5); else if (/^216\d{8}$/.test(d)) d = d.slice(3)
  return /^[2-9]\d{7}$/.test(d) ? d : null
}
export default function Cart() {
  const { t, lang, lines, setQty, remove, clear, room, price, promo, applyPromo, removePromo, href } = useApp()
  const [code, setCode] = useState(''); const [promoBad, setPromoBad] = useState(false)
  const [gov, setGov] = useState('siliana'); const [f, setF] = useState({ name: '', phone: '', address: '' })
  const [err, setErr] = useState<Record<string, string>>({}); const [done, setDone] = useState<string | null>(null)

  const rows = lines.map((l) => { const p = products.find((x) => x.slug === l.slug)!; const fm = p.formats.find((x) => x.id === l.fmt)!; return { l, p, fm } })
  const sub = rows.reduce((a, r) => a + r.fm.price * r.l.qty, 0)
  const disc = promo ? sub * 0.1 : 0
  const fee = (governorates.find((g) => g.id === gov) || governorates[0]).fee
  const ship = sub - disc >= FREE_FROM ? 0 : fee
  const total = sub - disc + (rows.length ? ship : 0)

  if (done) return (
    <div className="wrap py-16 text-center"><div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-olive text-ivory"><Check width={32} height={32} /></div>
      <h1 className="mt-5 text-3xl">{t('done_h')}</h1><p className="mx-auto mt-3 max-w-md text-brown-soft">{t('done_p')}</p>
      <p className="mt-3 text-sm">{t('done_ref')} : <bdi className="font-semibold">{done}</bdi></p><p className="mt-2 text-sm font-semibold text-terra-dark">{t('demo_note')}</p>
      <a href={href('/catalogue')} className="btn btn-primary mt-6" onClick={() => setDone(null)}>{t('continue_shop')}</a></div>)

  if (!rows.length) return (
    <div className="wrap py-16 text-center"><h1 className="text-3xl">{t('cart_empty_h')}</h1><p className="mt-2 text-brown-soft">{t('cart_empty_p')}</p><a href={href('/catalogue')} className="btn btn-primary mt-6">{t('continue_shop')}</a></div>)

  const submit = (e: React.FormEvent) => {
    e.preventDefault(); const er: Record<string, string> = {}
    if (!f.name.trim()) er.name = t('req_err')
    if (!normPhone(f.phone)) er.phone = t('phone_err')
    if (!f.address.trim()) er.address = t('req_err')
    setErr(er)
    if (!Object.keys(er).length) { setDone('DEMO-' + Math.random().toString(36).slice(2, 7).toUpperCase()); clear() }
  }
  const Field = ({ k, label, ...rest }: { k: 'name' | 'phone' | 'address'; label: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
    <div><label htmlFor={'f-' + k} className="mb-1.5 block text-sm font-semibold">{label}</label>
      <input id={'f-' + k} className={'field ' + (err[k] ? '!border-err' : '')} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} aria-invalid={!!err[k]} aria-describedby={err[k] ? 'e-' + k : undefined} {...rest} />
      {err[k] && <p id={'e-' + k} role="alert" className="mt-1 text-sm font-semibold text-err">{err[k]}</p>}</div>)

  return (
    <div className="wrap py-6 sm:py-10">
      <h1 className="mb-6 text-3xl sm:text-4xl">{t('cart_h')}</h1>
      <div className="grid gap-8 lg:grid-cols-[1fr_400px]">
        <div className="space-y-6">
          <ul className="card divide-y divide-line">
            {rows.map(({ l, p, fm }) => (
              <li key={l.slug + l.fmt} className="flex gap-3 p-3 sm:gap-4 sm:p-4">
                <a href={href('/produit/' + p.slug)} className="h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-beige-soft" tabIndex={-1} aria-hidden="true"><Jar tone={p.tone} label={false} variant={jarVariant(p)} /></a>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <a href={href('/produit/' + p.slug)} className="font-semibold hover:text-terra-dark">{p.name[lang]}</a>
                  <span className="text-sm text-brown-soft">{fm.label[lang]}</span>
                  {room(l.slug) <= 0 && <span role="status" className="text-xs font-semibold text-terra-dark">{t('stock_max')} : <bdi>{p.stock < 20 ? p.stock : 20}</bdi></span>}
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center rounded-md border-[1.5px] border-line bg-white" role="group" aria-label={t('qty')}>
                      <button className="grid h-11 w-11 place-items-center" onClick={() => setQty(l.slug, l.fmt, l.qty - 1)} aria-label={t('dec')}><Minus width={18} height={18} /></button>
                      <output className="w-8 text-center font-semibold"><bdi>{l.qty}</bdi></output>
                      <button className="grid h-11 w-11 place-items-center disabled:opacity-40" disabled={room(l.slug) <= 0} onClick={() => setQty(l.slug, l.fmt, l.qty + 1)} aria-label={t('inc')}><Plus width={18} height={18} /></button>
                    </div>
                    <bdi className="font-bold text-olive">{price(fm.price * l.qty)}</bdi>
                    <button className="btn btn-ghost !min-h-11 !px-3 text-err" onClick={() => remove(l.slug, l.fmt)} aria-label={`${t('remove')} — ${p.name[lang]}`}><Trash width={18} height={18} /><span className="hidden sm:inline">{t('remove')}</span></button>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <form id="checkout" onSubmit={submit} noValidate className="card space-y-4 p-4 sm:p-6">
            <h2 className="text-2xl">{t('checkout')}</h2>
            <Field k="name" label={t('name')} autoComplete="name" />
            <Field k="phone" label={t('phone')} type="tel" inputMode="tel" autoComplete="tel" placeholder="9X XXX XXX" dir="ltr" />
            <div><label htmlFor="gov" className="mb-1.5 block text-sm font-semibold">{t('gov')}</label>
              <select id="gov" className="field" value={gov} onChange={(e) => setGov(e.target.value)}>{governorates.map((g) => <option key={g.id} value={g.id}>{lang === 'ar' ? g.ar : g.fr}</option>)}</select></div>
            <Field k="address" label={t('address')} autoComplete="street-address" />
            <fieldset><legend className="mb-2 text-sm font-semibold">{t('pay')}</legend>
              <label className="flex min-h-12 items-center gap-3 rounded-md border-[1.5px] border-olive bg-olive-soft px-3"><input type="radio" name="pay" defaultChecked className="h-5 w-5 accent-olive" />{t('pay_cod')}</label>
              <label className="mt-2 flex min-h-12 items-center gap-3 rounded-md border-[1.5px] border-line px-3 text-brown-soft opacity-70"><input type="radio" name="pay" disabled className="h-5 w-5" />{t('pay_online')}</label>
            </fieldset>
          </form>
        </div>

        <aside className="card h-fit space-y-4 p-4 sm:p-6 lg:sticky lg:top-28" aria-label={t('summary')}>
          <h2 className="text-2xl">{t('summary')}</h2>
          <div><label htmlFor="promo" className="mb-1.5 block text-sm font-semibold">{t('promo_code')}</label>
            <div className="flex gap-2"><input id="promo" className="field" value={code} onChange={(e) => { setCode(e.target.value); setPromoBad(false) }} placeholder="DEMO10" dir="ltr" autoCapitalize="characters" />
              <button type="button" className="btn btn-outline" onClick={() => setPromoBad(!applyPromo(code))}>{t('promo_apply')}</button></div>
            {promo && <p role="status" className="mt-1.5 flex flex-wrap items-center gap-x-3 text-sm font-semibold text-ok">{t('promo_ok')}<button type="button" className="min-h-8 font-semibold text-brown-soft underline" onClick={() => { removePromo(); setCode('') }}>{t('promo_remove')}</button></p>}
            {promoBad && <p role="alert" className="mt-1.5 text-sm font-semibold text-err">{t('promo_bad')}</p>}</div>
          <dl className="space-y-2 border-t border-line pt-4">
            <div className="flex justify-between"><dt>{t('subtotal')}</dt><dd><bdi>{price(sub)}</bdi></dd></div>
            {disc > 0 && <div className="flex justify-between text-ok"><dt>{t('discount')}</dt><dd><bdi>-{price(disc)}</bdi></dd></div>}
            <div className="flex justify-between"><dt>{t('shipping')}</dt><dd>{ship === 0 ? t('free') : <bdi>{price(ship)}</bdi>}</dd></div>
            <div className="flex justify-between border-t border-line pt-3 text-xl font-bold"><dt>{t('total')}</dt><dd className="text-olive"><bdi>{price(total)}</bdi></dd></div>
          </dl>
          <p className="text-xs text-brown-soft">{t('ship_free_from')}</p>
          <button type="submit" form="checkout" className="btn btn-accent w-full !min-h-12 text-lg">{t('confirm')}</button>
          <p className="text-center text-xs font-semibold text-terra-dark">{t('demo_note')}</p>
        </aside>
      </div>
    </div>
  )
}
