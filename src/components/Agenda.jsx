import { dateLongue, heure } from '../lib/acp.js'
import { pick } from '../lib/i18n.js'

/* « Club House … » et les adresses complètes : on garde le nom du lieu et la ville. */
const lieuCourt = (l) => {
  if (!l) return ''
  if (/cardinet/i.test(l)) return '138 rue Cardinet, Paris 17e'
  const m = l.split(',').map((x) => x.trim()).filter((x) => x && !/^(france|\d{4,5}|île-de-france|seine-saint-denis)$/i.test(x))
  return [...new Set(m)].slice(0, 3).join(', ').replace(/PARIS/g, 'Paris')
}
const net = (t) => t.replace(/ Audax Club Parisien/i, '').replace(/^FESTIVAL 200 NANAS/, 'Festival 200 Nanas').replace(/ #(\d)/, ' n° $1').replace(/ 2027$/, '')

export default function Agenda({ liste, lang, complet = false }) {
  const L = pick(lang)
  return (
    <ol className={`agenda${complet ? ' agenda--complet' : ''}`}>
      {liste.map((e) => {
        const plusieurs = e.a && e.a.slice(0, 10) !== e.de.slice(0, 10)
        const h = heure(e.de, lang)
        return (
          <li key={e.id}>
            <time dateTime={e.de}>
              <b>{Number(e.de.slice(8, 10))}</b>
              {dateLongue(e.de, lang, { month: complet ? 'short' : 'long' })}
            </time>
            <div>
              <a href={e.u} target="_blank" rel="noreferrer">{net(e.t)}</a>
              <p>
                {dateLongue(e.de, lang, { weekday: 'long' })}
                {h && `${L(' à ', ' at ')}${h}`}
                {plusieurs && `${L(', jusqu’au ', ', until ')}${dateLongue(e.a, lang, { weekday: 'long', day: 'numeric', month: 'long' })}`}
                {e.lieu && <><br />{lieuCourt(e.lieu)}</>}
              </p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
