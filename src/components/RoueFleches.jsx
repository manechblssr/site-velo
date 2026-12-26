import { pick } from '../lib/i18n.js'

/* Les 20 Flèches d'un fléchard, rangées comme sur la médaille du club : Paris
   au milieu, les villes autour dans l'ordre de la boussole. La médaille devient
   une roue : un rayon par Flèche, et sur la jante le métal de la meilleure
   formule. */
const PARIS = [48.8566, 2.3522]
const RAD = Math.PI / 180
const PAS = 18
const R = 312 // jante, bord extérieur
const r = 266 // jante, bord intérieur
const MOYEU = 46

function cap([lat, lon]) {
  const y = Math.sin((lon - PARIS[1]) * RAD) * Math.cos(lat * RAD)
  const x = Math.cos(PARIS[0] * RAD) * Math.sin(lat * RAD) - Math.sin(PARIS[0] * RAD) * Math.cos(lat * RAD) * Math.cos((lon - PARIS[1]) * RAD)
  return (Math.atan2(y, x) / RAD + 360) % 360
}

const pt = (rayon, deg) => `${(rayon * Math.cos(deg * RAD)).toFixed(2)} ${(rayon * Math.sin(deg * RAD)).toFixed(2)}`
const DEMI = PAS / 2 - 0.55
const SEGMENT = `M${pt(R, -DEMI)}A${R} ${R} 0 0 1 ${pt(R, DEMI)}L${pt(r, DEMI)}A${r} ${r} 0 0 0 ${pt(r, -DEMI)}Z`

export default function RoueFleches({ fleches, faits, lang, onFleche }) {
  const L = pick(lang)
  const villes = [...fleches].sort((a, b) => cap(a.coords) - cap(b.coords))
  const n = faits.size

  return (
    <svg
      className="roue"
      viewBox="-316 -316 632 632"
      role="img"
      aria-label={L(`${n} Flèches faites sur ${fleches.length}, le détail est dans le tableau des saisons.`, `${n} of ${fleches.length} Flèches ridden, listed by season in the table.`)}
    >
      {villes.map((f, i) => {
        const fait = faits.get(f.id)
        const deg = PAS / 2 + i * PAS
        const gauche = deg > 180
        return (
          <g
            key={f.id}
            className={`roue__fleche${fait ? ` est-faite metal--${fait.formule}` : ''}`}
            transform={`rotate(${deg - 90})`}
            onClick={fait && onFleche ? () => onFleche(f.id) : undefined}
          >
            <title>{fait ? `${f.nom} : ${fait.n}` : L(`${f.nom} : à faire`, `${f.nom}: still to ride`)}</title>
            <path className="roue__prise" d={`M0 0L${pt(R, -PAS / 2)}A${R} ${R} 0 0 1 ${pt(R, PAS / 2)}Z`} />
            <line className="roue__rayon" x1={MOYEU} x2={r} y1="0" y2="0" style={{ '--i': i }} />
            <path className="roue__jante" d={SEGMENT} />
            <text className="roue__ville" x={gauche ? -(r - 10) : r - 10} y="7.5" textAnchor={gauche ? 'start' : 'end'} transform={gauche ? 'rotate(180)' : undefined}>
              {f.nom}
            </text>
            {fait?.n > 1 && (
              <text className="roue__fois" transform={`translate(${(R + r) / 2} 0) rotate(${gauche ? 180 : 0})`} y="9" textAnchor="middle">
                {fait.n}
              </text>
            )}
          </g>
        )
      })}
      <circle className="roue__moyeu" r={MOYEU} />
      <text className="roue__paris" y="8.5" textAnchor="middle">Paris</text>
    </svg>
  )
}
