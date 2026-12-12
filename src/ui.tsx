import { useEffect, useState, type ReactNode, type SVGProps } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from './store'
import { useModal } from './useModal'
import { placeName, type Product } from './data'
import { isDemo, originStatus, publicPlace, type ProductOrigin } from './origin'

type P = SVGProps<SVGSVGElement>
const I = ({ children, ...p }: P & { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>{children}</svg>
)
export const Search = (p: P) => <I {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></I>
export const Bag = (p: P) => <I {...p}><path d="M6 7h12l-1 13H7L6 7Z" /><path d="M9 7a3 3 0 0 1 6 0" /></I>
export const Heart = ({ filled, ...p }: P & { filled?: boolean }) => <I {...p} fill={filled ? 'currentColor' : 'none'}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /></I>
export const Menu = (p: P) => <I {...p}><path d="M4 7h16M4 12h16M4 17h16" /></I>
export const X = (p: P) => <I {...p}><path d="M6 6l12 12M18 6 6 18" /></I>
export const Chevron = (p: P) => <I {...p} className={'rtl:rotate-180 ' + (p.className || '')}><path d="m9 6 6 6-6 6" /></I>
export const Check = (p: P) => <I {...p}><path d="m5 12 4.5 4.5L19 7" /></I>
export const Plus = (p: P) => <I {...p}><path d="M12 5v14M5 12h14" /></I>
export const Minus = (p: P) => <I {...p}><path d="M5 12h14" /></I>
export const Trash = (p: P) => <I {...p}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></I>
export const Filter = (p: P) => <I {...p}><path d="M4 6h16M7 12h10M10 18h4" /></I>
export const Grid = (p: P) => <I {...p}><rect x="4" y="4" width="6" height="6" /><rect x="14" y="4" width="6" height="6" /><rect x="4" y="14" width="6" height="6" /><rect x="14" y="14" width="6" height="6" /></I>
export const List = (p: P) => <I {...p}><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></I>
export const Shield = (p: P) => <I {...p}><path d="M12 3 5 6v6c0 4.4 3 7.3 7 9 4-1.7 7-4.6 7-9V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></I>
export const Leaf = (p: P) => <I {...p}><path d="M5 19c0-9 5-14 15-14 0 10-5 15-14 15" /><path d="M5 19 13 11" /></I>
export const Truck = (p: P) => <I {...p}><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="17" r="1.5" /><circle cx="17" cy="17" r="1.5" /></I>
export const Star = (p: P) => <I {...p} fill="currentColor" strokeWidth="0"><path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7L12 3Z" /></I>

/** Placeholder product illustration (not a photo). */
export function Jar({ tone, label = true, variant = 0 }: { tone: string; label?: boolean; variant?: number }) {
  const { t } = useApp()
  const shapes = [
    <g key="a"><rect x="62" y="40" width="76" height="14" rx="4" fill="#292820" opacity=".85" /><rect x="52" y="54" width="96" height="104" rx="22" fill={tone} /><rect x="64" y="86" width="72" height="44" rx="6" fill="#F5F0E5" /><path d="M76 104h48M76 114h32" stroke="#354C35" strokeWidth="3" strokeLinecap="round" /></g>,
    <g key="b"><path d="M80 34h40v22l22 30v68a10 10 0 0 1-10 10H68a10 10 0 0 1-10-10V86l22-30Z" fill={tone} /><rect x="70" y="98" width="60" height="40" rx="6" fill="#F5F0E5" /><path d="M80 114h40M80 124h26" stroke="#354C35" strokeWidth="3" strokeLinecap="round" /></g>,
    <g key="c"><rect x="46" y="52" width="108" height="100" rx="16" fill={tone} /><path d="M46 80h108" stroke="#F5F0E5" strokeWidth="3" opacity=".6" /><rect x="64" y="96" width="72" height="40" rx="6" fill="#F5F0E5" /><path d="M76 112h48M76 122h30" stroke="#354C35" strokeWidth="3" strokeLinecap="round" /></g>,
  ]
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full" role="img" aria-label={t('demo_val')}>
      <rect width="200" height="200" fill="#EDE5D3" /><circle cx="100" cy="100" r="86" fill="#F5F0E5" />
      <ellipse cx="100" cy="166" rx="56" ry="8" fill="#292820" opacity=".1" />
      {shapes[variant % 3]}
      {label && <text x="100" y="190" textAnchor="middle" fontSize="9" fill="#5E5A4C" fontFamily="sans-serif">{t('img_fake')}</text>}
    </svg>
  )
}
export const jarVariant = (p: Product) => ({ miel: 0, huile: 1, bsissa: 2 } as Record<string, number>)[p.cat] ?? 2

export function Landscape() {
  const { t } = useApp()
  return (
    <svg viewBox="0 0 600 520" preserveAspectRatio="xMidYMid slice" className="h-full w-full" role="img" aria-label={t('photo_ph')}>
      <rect width="600" height="520" fill="#E9DDBF" /><circle cx="430" cy="130" r="54" fill="#D7C5A3" />
      <path d="M0 300C90 240 180 250 270 290s190 10 330-60v290H0Z" fill="#8E9A74" />
      <path d="M0 360C120 310 220 330 330 360s190 20 270-20v180H0Z" fill="#5F7452" />
      <path d="M0 430C140 390 250 420 360 440s170 0 240-24v104H0Z" fill="#354C35" />
      {[110, 190, 480, 540].map((x, i) => (
        <g key={x} transform={`translate(${x} ${330 + (i % 2) * 36})`}><rect x="-3" y="0" width="6" height="34" fill="#292820" opacity=".7" /><ellipse cx="0" cy="-6" rx="26" ry="20" fill="#7C8A3A" /><ellipse cx="-12" cy="-12" rx="14" ry="10" fill="#A3B060" opacity=".8" /></g>
      ))}
    </svg>
  )
}
export const Motif = () => <div className="motif" aria-hidden="true" />

export function Stock({ n }: { n: number }) {
  const { t } = useApp()
  if (n === 0) return <span className="badge bg-[#F1D9D4] text-err">{t('out_stock')}</span>
  if (n < 8) return <span className="badge bg-[#F3E6C8] text-warn">{t('low_stock')}</span>
  return <span className="badge bg-olive-soft text-ok">{t('in_stock')}</span>
}
export function OriginBadge({ o }: { o: ProductOrigin }) {
  const { t, lang } = useApp(); const st = originStatus(o); const place = publicPlace(o)
  if (st === 'verified') return <span className="badge bg-olive text-ivory"><Shield width={14} height={14} />{t('origin_ok')}{place ? ' · ' + placeName(place, lang) : ''}{isDemo(o) ? ' ' + t('demo_tag') : ''}</span>
  return <span className="badge bg-beige-soft text-brown-soft">{st === 'pending' ? t('origin_pending') : t('origin_none')}</span>
}
export const Price = ({ v, old, big }: { v: number; old?: number; big?: boolean }) => {
  const { price, t } = useApp()
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      {old && <span className="sr-only">{t('price_now')}</span>}
      <bdi className={'whitespace-nowrap font-bold text-olive ' + (big ? 'text-3xl' : 'text-lg')}>{price(v)}</bdi>
      {old && <><span className="sr-only">{t('price_was')}</span><del><bdi className="whitespace-nowrap text-sm text-brown-soft">{price(old)}</bdi></del></>}
    </span>
  )
}

/** Rend ses enfants directement dans <body> : les éléments position:fixed (tiroirs, barre d'achat)
 *  restent ainsi toujours relatifs au viewport, quel que soit le style des ancêtres.
 *  Rendu seulement APRÈS le montage : rien côté serveur (pas de `document`) ni au premier rendu client (hydratation identique). */
export const Portal = ({ children }: { children: ReactNode }) => {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return mounted ? createPortal(children, document.body) : null
}

/** Dialogue modal (menu mobile, filtres) : portail + piège à focus + arrière-plan inerte.
 *  Ne s'ouvre qu'après une interaction (donc jamais côté serveur) : portail direct, l'élément existe dès le premier rendu. */
export function Modal({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useModal<HTMLDivElement>(onClose)
  return createPortal(<div ref={ref} tabIndex={-1} className="fixed inset-0 z-40 outline-none lg:hidden" role="dialog" aria-modal="true" aria-label={label}>{children}</div>, document.body)
}
