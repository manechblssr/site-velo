import { useEffect, useMemo, useState } from 'react'
import { fmt } from '../lib/data.js'
import { pick } from '../lib/i18n.js'

/* Les 20 Flèches tracées à l'échelle depuis Paris. Même langage que le logo :
   la terre en lilas, le club en bleu, la Flèche choisie en rouge. */
const PARIS = [48.8566, 2.3522]
const K = Math.cos((46.6 * Math.PI) / 180)
const E = 62
const xy = ([lat, lon]) => [(lon + 5.4) * K * E + 34, (51.35 - lat) * E + 12]

/* place du nom autour de la ville, quand la direction de la Flèche ne suffit pas */
const NOMS = {
  DIEPPE: [-6, -12, 'end'], 'LE HAVRE': [-4, -16, 'end'], CHERBOURG: [-10, 10, 'end'], 'MONT ST MICHEL': [-12, -5, 'end'],
  CALAIS: [-9, 0, 'end'], LILLE: [10, 0, 'start'], CHARLEVILLE: [10, 0, 'start'], STRASBOURG: [8, -8, 'middle'],
  MONTBELIARD: [10, 6, 'start'], BELLEGARDE: [10, 6, 'start'], BRIANCON: [10, 4, 'start'], NICE: [8, 22, 'middle'],
  MARSEILLE: [-6, 24, 'middle'], PERPIGNAN: [10, 18, 'start'], LUCHON: [2, 24, 'middle'], HENDAYE: [-6, 22, 'middle'],
  BORDEAUX: [-14, 6, 'end'], 'LA ROCHELLE': [-14, 6, 'end'], NANTES: [-12, 10, 'end'], BREST: [6, 24, 'middle'],
}

export default function CarteFleches({ fleches, lang }) {
  const L = pick(lang)
  const [france, setFrance] = useState(null)
  useEffect(() => {
    let vivant = true
    fetch('./data/france.geojson')
      .then((r) => r.json())
      .then((g) => vivant && setFrance(g))
      .catch(() => {}) // sans le contour, les Flèches restent lisibles
    return () => {
      vivant = false
    }
  }, [])
  const terre = useMemo(() => {
    const g = france?.features?.[0]?.geometry
    if (!g) return ''
    return g.coordinates
      .map((poly) => poly.map((anneau) => 'M' + anneau.map(([lon, lat]) => xy([lat, lon]).map((n) => n.toFixed(1)).join(' ')).join('L') + 'Z').join(''))
      .join('')
  }, [france])
  const [px, py] = xy(PARIS)

  return (
    <svg className="mini-carte" viewBox="0 0 700 640" role="group" aria-label={L('Carte des 20 Flèches au départ de Paris', 'Map of the 20 Flèches from Paris')}>
      <path className="mini-carte__terre" d={terre} />
      {fleches.map((f) => {
        const [x, y] = xy(f.coords)
        const a = Math.atan2(y - py, x - px)
        const l = Math.hypot(x - px, y - py)
        const [dx, dy, ancre] = NOMS[f.id] ?? [10, 4, 'start']
        const deg = (a * 180) / Math.PI
        return (
          <a key={f.id} href={`#/carte/${f.id}`} aria-label={L(`Paris-${f.nom}, ${fmt(f.km)} km`, `Paris-${f.nom}, ${fmt(f.km)} km`)}>
            <line className="mini-carte__prise" x1={px + Math.cos(a) * 26} y1={py + Math.sin(a) * 26} x2={x} y2={y} />
            <g transform={`translate(${px} ${py}) rotate(${deg})`}>
              <line className="mini-carte__trait" x1="12" y1="0" x2={l - 9} y2="0" />
              <path className="mini-carte__pointe" d={`M${l} 0L${l - 14} -5.5L${l - 10.5} 0L${l - 14} 5.5Z`} />
            </g>
            <text x={x + dx} y={y + dy} textAnchor={ancre}>
              {f.nom}
              <tspan className="mini-carte__km" dx="5">{fmt(f.km)}</tspan>
            </text>
          </a>
        )
      })}
      <circle className="mini-carte__paris" cx={px} cy={py} r="7" />
    </svg>
  )
}
