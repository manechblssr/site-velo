import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon.jsx'

/* Une page posée par-dessus le site (fléchard, club, horaires) : le focus reste
   dedans, Échap la ferme, ce qui est derrière ne défile plus. */
export default function PagePleine({ titre, retour, onClose, className = '', children }) {
  const box = useRef(null)
  const fermer = useRef(onClose)
  fermer.current = onClose

  useEffect(() => {
    const avant = document.activeElement
    box.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') fermer.current()
      if (e.key !== 'Tab' || !box.current) return
      const f = box.current.querySelectorAll('a[href], button:not([disabled]), input, select')
      if (!f.length) return
      const premier = f[0]
      const dernier = f[f.length - 1]
      if (e.shiftKey && (document.activeElement === premier || document.activeElement === box.current)) {
        e.preventDefault()
        dernier.focus()
      } else if (!e.shiftKey && document.activeElement === dernier) {
        e.preventDefault()
        premier.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      avant?.focus?.()
    }
  }, [])

  return createPortal(
    <div className={`fp ${className}`} role="dialog" aria-modal="true" aria-labelledby={titre} tabIndex={-1} ref={box}>
      <div className="fp__barre">
        <div className="wrap">
          <button type="button" className="lien-retour" onClick={onClose}>
            <Icon name="chevron-left" size={18} /> {retour}
          </button>
        </div>
      </div>
      {children}
    </div>,
    document.body,
  )
}
