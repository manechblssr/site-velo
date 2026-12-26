import { useRef } from 'react'

/* Le choix d'une formule : trois grands boutons, flèches du clavier comprises.
   choix : [[code, nom, détail], ...] */
export default function Podium({ label, valeur, onChange, choix }) {
  const boite = useRef(null)
  const surTouche = (e) => {
    const pas = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!pas) return
    e.preventDefault()
    const i = (choix.findIndex((c) => c[0] === valeur) + pas + choix.length) % choix.length
    onChange(choix[i][0])
    boite.current?.children[i]?.focus()
  }
  return (
    <div className="podium" role="radiogroup" aria-label={label} ref={boite} onKeyDown={surTouche}>
      {choix.map(([code, nom, detail]) => (
        <button key={code} type="button" role="radio" aria-checked={valeur === code} tabIndex={valeur === code ? 0 : -1} className={`metal--${code}`} onClick={() => onChange(code)}>
          <b>{nom}</b>
          <span>{detail}</span>
        </button>
      ))}
    </div>
  )
}
