import Agenda from '../components/Agenda.jsx'
import { aVenir, dateLongue, lireAgenda, useLecture } from '../lib/acp.js'
import { pick } from '../lib/i18n.js'

export default function Calendrier({ lang }) {
  const L = pick(lang)
  const { etat, donnees } = useLecture('agenda', lireAgenda)
  const liste = aVenir(donnees?.liste ?? [])
  const mois = Object.groupBy ? Object.groupBy(liste, (e) => e.de.slice(0, 7)) : liste.reduce((o, e) => ((o[e.de.slice(0, 7)] ??= []).push(e), o), {})
  return (
    <div className="wrap page page--seule">
      <div className="page__corps">
        <h1>{L('Calendrier', 'Calendar')}</h1>
        {etat === 'erreur' && <p className="avis">{L('Le calendrier ne s’est pas chargé. Rechargez la page.', 'The calendar did not load. Reload the page.')}</p>}
        {etat === 'ok' && !liste.length && <p>{L('Aucune date n’est annoncée pour l’instant.', 'No dates announced yet.')}</p>}
        {Object.entries(mois).map(([m, evs]) => (
          <section key={m} className="mois">
            <h2>{dateLongue(`${m}-01`, lang, { month: 'long', year: 'numeric' })}</h2>
            <Agenda liste={evs} lang={lang} complet />
          </section>
        ))}
        <aside className="apres-liste">
          <h2 className="titre-3">{L('Les brevets des autres clubs', 'Brevets run by other clubs')}</h2>
          <p>
            {L('L’ACP tient le calendrier mondial des BRM, avec une recherche par pays et par distance.', 'ACP keeps the worldwide BRM calendar, searchable by country and distance.')}
          </p>
          <div className="actions">
            <a className="btn btn--primary" href="https://brevets.audax-club-parisien.com/" target="_blank" rel="noreferrer">{L('Chercher un BRM', 'Find a BRM')}</a>
          </div>
        </aside>
        {donnees && (
          <p className="page__source">
            {L('Dates relevées sur le site du club le', 'Dates read from the club’s website on')} {dateLongue(donnees.maj, lang)}.{' '}
            <a href="https://www.audax-club-parisien.com/calendrier/" target="_blank" rel="noreferrer">{L('Voir le calendrier officiel', 'See the official calendar')}</a>
          </p>
        )}
      </div>
    </div>
  )
}
