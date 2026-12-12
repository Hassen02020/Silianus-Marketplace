import { useEffect, useRef } from 'react'

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

/** Comportement de dialogue modal accessible :
 *  - le focus entre dans le dialogue et y reste (Tab / Maj+Tab bouclent) ;
 *  - l'arrière-plan (#root) est rendu inerte (clavier, pointeur et lecteurs d'écran) ;
 *  - Échap ferme ; à la fermeture le focus revient au déclencheur, sauf si l'app l'a déjà déplacé (navigation). */
export function useModal<T extends HTMLElement>(onClose: () => void) {
  const ref = useRef<T>(null)
  const closeRef = useRef(onClose); closeRef.current = onClose
  useEffect(() => {
    const el = ref.current; if (!el) return
    const opener = document.activeElement as HTMLElement | null
    const root = document.getElementById('root')
    root?.setAttribute('inert', '')
    const prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden'
    const items = () => [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((e) => e.getClientRects().length > 0)
    ;(el.querySelector<HTMLElement>('[data-autofocus]') ?? items()[0] ?? el).focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); closeRef.current(); return }
      if (e.key !== 'Tab') return
      const f = items(); if (!f.length) { e.preventDefault(); return }
      const first = f[0], last = f[f.length - 1], a = document.activeElement
      if (!el.contains(a)) { e.preventDefault(); first.focus() }
      else if (e.shiftKey && a === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      root?.removeAttribute('inert'); document.body.style.overflow = prevOverflow
      const a = document.activeElement
      if (opener && opener.isConnected && (!a || a === document.body)) opener.focus()
    }
  }, [])
  return ref
}
