import { useMemo, useState } from 'react'
import PagePleine from './PagePleine.jsx'
import Podium from './Podium.jsx'
import { fmt } from '../lib/data.js'
import { useLang, pick } from '../lib/i18n.js'

/* Les heures limites à chaque contrôle, calculées dans le navigateur à partir
   de fleches.json (délais officiels et km de l'onglet Etapes du calculateur). */

const FORMULES = [
  { code: 'O', nom: 'Or', en: 'Gold' },
  { code: 'A', nom: 'Argent', en: 'Silver' },
  { code: 'B', nom: 'Bronze', en: 'Bronze' },
]

/** « 15h15 », « 12h », « 307h » → minutes. */
function parseDelai(s) {
  const m = /^(\d+)h(?:(\d+))?$/.exec(String(s ?? '').trim())
  if (!m) return null
  return Number(m[1]) * 60 + Number(m[2] || 0)
}

const FORMATS = Object.fromEntries(
  [['fr', 'fr-FR'], ['en', 'en-GB']].map(([l, loc]) => [
    l,
    {
      jour: new Intl.DateTimeFormat(loc, { weekday: 'long', day: 'numeric', month: 'long' }),
      heure: new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit' }),
      nombre: new Intl.NumberFormat(loc, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    },
  ]),
)

function isoJour(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export default function Planificateur({ fleches, initialId, onClose }) {
  const lang = useLang()
  const L = pick(lang)
  const F = FORMATS[lang === 'en' ? 'en' : 'fr']

  const [flecheId, setFlecheId] = useState(initialId ?? fleches[0]?.id ?? '')
  const [formule, setFormule] = useState('O')
  const [date, setDate] = useState(isoJour())
  const [heure, setHeure] = useState('07:00')

  const fleche = useMemo(
    () => fleches.find((f) => f.id === flecheId) ?? fleches[0],
    [fleches, flecheId],
  )

  const plan = useMemo(() => {
    const brut = fleche?.delais?.[formule]
    const duree = parseDelai(brut)
    if (duree === null) return null
    const debut = new Date(`${date}T${heure || '07:00'}`)
    if (Number.isNaN(debut.getTime())) return null
    const fin = new Date(debut.getTime() + duree * 60000)
    const heures = duree / 60
    const allure = fleche.km / heures
    const jours = Math.ceil(heures / 24)
    const points = [
      { nom: 'Paris', km: 0, depart: true },
      ...(fleche.controles ?? []).map((c) => (c.arrivee ? { ...c, nom: fleche.nom, km: fleche.km } : c)),
    ]
    if (!points.at(-1).arrivee) points.push({ nom: fleche.nom, km: fleche.km, arrivee: true })
    return {
      duree,
      debut,
      fin,
      allure,
      jours,
      kmJour: fleche.km / jours,
      etapes: points.map((e, i) => ({
        ...e,
        troncon: i ? e.km - points[i - 1].km : 0,
        heure: new Date(debut.getTime() + duree * Math.min(1, e.km / fleche.km) * 60000),
      })),
    }
  }, [fleche, formule, date, heure])

  if (!fleche) return null

  const nuits = plan ? Math.max(0, plan.jours - 1) : 0
  /* les contrôles rangés par journée */
  const journees = []
  for (const e of plan?.etapes ?? []) {
    const cle = e.heure.toDateString()
    if (journees.at(-1)?.cle !== cle) journees.push({ cle, date: e.heure, etapes: [] })
    journees.at(-1).etapes.push(e)
  }

  return (
    <PagePleine titre="pl-titre" retour={L('Retour à la carte', 'Back to the map')} onClose={onClose} className="pl">

      <div className="wrap pl__corps">
        <form className="pl__choix" onSubmit={(e) => e.preventDefault()}>
          <h2 id="pl-titre">{L('Mes horaires', 'My schedule')}</h2>
          <div className="pl__champ">
            <label htmlFor="pl-fleche">Flèche</label>
            <select id="pl-fleche" value={flecheId} onChange={(e) => setFlecheId(e.target.value)}>
              {fleches.map((f) => (
                <option key={f.id} value={f.id}>{`Paris-${f.nom}, ${fmt(f.km)} km`}</option>
              ))}
            </select>
          </div>
          <div className="pl__champ">
            <label htmlFor="pl-date">{L('Départ le', 'Start date')}</label>
            <input id="pl-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="pl__champ">
            <label htmlFor="pl-heure">{L('à', 'at')}</label>
            <input id="pl-heure" type="time" value={heure} onChange={(e) => setHeure(e.target.value)} />
          </div>
          <Podium
            label={L('Formule', 'Formula')}
            valeur={formule}
            onChange={setFormule}
            choix={FORMULES.map((f) => [f.code, L(f.nom, f.en), fleche.delais[f.code]])}
          />
        </form>

        {!plan ? (
          <p className="pl__phrase">{L('Indiquez une date et une heure de départ.', 'Enter a start date and time.')}</p>
        ) : (
          <div className="pl__plan">
            <p className="pl__phrase" aria-live="polite">
              {L('À ', 'Reach ')}{fleche.nom}{L(' au plus tard ', ' no later than ')}
              <strong>{F.jour.format(plan.fin)}{L(' à ', ' at ')}{F.heure.format(plan.fin)}</strong>
            </p>
            <p>
              {L(
                `Il faut tenir ${F.nombre.format(plan.allure)} km/h de moyenne sur ${fmt(fleche.km)} km et ${fmt(fleche.dplus)} m de dénivelé, arrêts compris. `,
                `That means averaging ${F.nombre.format(plan.allure)} km/h over ${fmt(fleche.km)} km and ${fmt(fleche.dplus)} m of climbing, stops included. `,
              )}
              {plan.jours > 1
                ? L(
                    `Avec ${nuits} nuit${nuits > 1 ? 's' : ''} en route, cela fait au moins ${fmt(Math.round(plan.kmJour))} km par jour.`,
                    `With ${nuits} night${nuits > 1 ? 's' : ''} on the road, that is at least ${fmt(Math.round(plan.kmJour))} km a day.`,
                  )
                : L('Le parcours se fait d’une traite, sans dormir.', 'The route is ridden in one go, without sleeping.')}
            </p>

            <table className="pl__heures">
              <thead>
                <tr>
                  <th scope="col">{L('Au plus tard', 'No later than')}</th>
                  <th scope="col">{L('Contrôle', 'Checkpoint')}</th>
                  <th scope="col" className="num">Km</th>
                  <th scope="col" className="num">{L('Étape', 'Leg')}</th>
                </tr>
              </thead>
              {journees.map((j) => (
                <tbody key={j.cle}>
                  {journees.length > 1 && (
                    <tr>
                      <th colSpan={4} scope="rowgroup">{F.jour.format(j.date)}</th>
                    </tr>
                  )}
                  {j.etapes.map((e) => (
                    <tr key={`${e.nom}-${e.km}`} className={e.depart || e.arrivee ? 'est-bout' : ''}>
                      <td>{F.heure.format(e.heure)}</td>
                      <td>{e.nom}{e.decale && <i> {L('(départ décalé)', '(alternative start)')}</i>}</td>
                      <td className="num">{fmt(e.km)}</td>
                      <td className="num">{e.troncon ? fmt(e.troncon) : ''}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
            <p className="pl__note">
              {L(
                'Les heures intermédiaires supposent une allure régulière, elles servent de repère. Seule l’heure d’arrivée est contrôlée.',
                'The times in between assume a steady pace and are a guide. Only the finish time is checked.',
              )}
            </p>
            <div className="fp__actions">
              <a className="btn btn--primary" href={fleche.openrunner} target="_blank" rel="noreferrer">{L('Tracé sur OpenRunner', 'Route on OpenRunner')}</a>
              <a className="btn btn--secondary" href={fleche.pdf} target="_blank" rel="noreferrer">{L('Feuille de route (PDF)', 'Route sheet (PDF)')}</a>
              <a className="btn btn--ghost" href="./assets/Calculateur-fleches-v2.3.xlsx" download>{L('Calculateur Excel', 'Excel calculator')}</a>
            </div>
          </div>
        )}
      </div>
    </PagePleine>
  )
}
