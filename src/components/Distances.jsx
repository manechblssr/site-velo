import { cheminPage } from '../lib/pages-acp.js'
import { fmt } from '../lib/data.js'
import { pick } from '../lib/i18n.js'

/* Les organisations du club placées sur une échelle de distance. Un point :
   distance fixe ; une barre : entre deux distances ; barre ouverte : au moins.
   Distances et délais viennent des pages du club. */
const O = (slug) => cheminPage('organisations', slug)
const EPREUVES = [
  { a: O('relais-de-france'), n: ['Relais de France', 'Relais de France'], de: 124, a2: 567, d: ['quand vous voulez', 'any time'] },
  { a: O('flechette-velocio'), n: ['Fléchette Vélocio', 'Fléchette Vélocio'], de: 150, a2: 250, d: ['12 h, équipes de jeunes', '12 h, youth teams'] },
  { a: '#/presentation', n: ['Flèches de France', 'Flèches de France'], de: 192, a2: 1024, d: ['quand vous voulez', 'any time'] },
  { a: O('brm-monde'), n: ['Brevets des Randonneurs Mondiaux', 'Brevets de Randonneurs Mondiaux'], pts: [200, 300, 400, 600, 1000], d: ['de 13 h 30 à 75 h', '13 h 30 to 75 h'] },
  { a: O('traces-velocio'), n: ['Traces Vélocio', 'Traces Vélocio'], de: 200, a2: 360, d: ['en équipe, nuit libre', 'in teams, night off allowed'] },
  { a: O('traces-nationales'), n: ['Traces Nationales', 'Traces Nationales'], de: 200, a2: 360, d: ['en équipe, nuit libre', 'in teams, night off allowed'] },
  { a: O('fleche-velocio'), n: ['Flèche Vélocio', 'Flèche Vélocio'], de: 360, ouvert: true, d: ['24 h, en équipe', '24 h, in teams'] },
  { a: O('fleches-nationales'), n: ['Flèches Nationales', 'Flèches Nationales'], de: 360, ouvert: true, d: ['24 h, en équipe', '24 h, in teams'] },
  { a: O('super-randonnees'), n: ['Super Randonnées', 'Super Randonnées'], pts: [600], d: ['quand vous voulez', 'any time'] },
  { a: O('gravel-tourmagne'), n: ['Brevet Gravel du Tourmagne', 'Tourmagne Gravel Brevet'], pts: [950], d: ['156 h', '156 h'] },
  { a: O('tour-de-corse'), n: ['Tour de Corse', 'Tour de Corse'], pts: [1007], d: ['quand vous voulez', 'any time'] },
  { a: '#/paris-brest-paris', n: ['Paris-Brest-Paris', 'Paris-Brest-Paris'], pts: [1200], d: ['90 h au plus', '90 h at most'] },
]
const MAX = 1250
const REPERES = [200, 400, 600, 800, 1000, 1200]
const pos = (km) => `${(km / MAX) * 100}%`

export default function Distances({ lang }) {
  const L = pick(lang)
  const enClair = (e) => {
    if (e.ouvert) return L(`${e.de} km au moins`, `${e.de} km or more`)
    if (e.de) return L(`${e.de} à ${fmt(e.a2)} km`, `${e.de} to ${fmt(e.a2)} km`)
    return e.pts.length > 1 ? `${e.pts.map((k) => fmt(k)).join(', ')} km` : `${fmt(e.pts[0])} km`
  }
  return (
    <div className="distances">
      <div className="distances__axe" aria-hidden="true">
        {REPERES.map((k) => <span key={k} style={{ left: pos(k) }}>{fmt(k)}{k === 1200 ? ' km' : ''}</span>)}
      </div>
      <ul>
        {EPREUVES.map((e) => (
          <li key={e.a}>
            <a href={e.a}>
              <span className="distances__nom">{L(...e.n)}</span>
              <span className="distances__plan" aria-hidden="true">
                {REPERES.map((k) => <i key={k} className="distances__repere" style={{ left: pos(k) }} />)}
                {e.pts?.map((k) => <i key={k} className="distances__point" style={{ left: pos(k) }} />)}
                {e.de && <i className={`distances__barre${e.ouvert ? ' est-ouverte' : ''}`} style={{ left: pos(e.de), width: pos((e.ouvert ? 560 : e.a2) - e.de) }} />}
              </span>
              <span className="distances__km">{enClair(e)}</span>
              <span className="distances__delai">{L(...e.d)}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
