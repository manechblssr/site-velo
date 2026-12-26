import { Paysage, Coureur } from '../components/Paysage.jsx'
import Agenda from '../components/Agenda.jsx'
import CarteFleches from '../components/CarteFleches.jsx'
import Distances from '../components/Distances.jsx'
import { aVenir, dateLongue, lireActualites, lireAgenda, titrePropre, useLecture } from '../lib/acp.js'
import { fmt } from '../lib/data.js'
import { pick } from '../lib/i18n.js'

/* Le coureur sort de Paris une seule fois par visite. */
const dejaVu = (() => {
  try {
    const vu = sessionStorage.getItem('acp-depart')
    sessionStorage.setItem('acp-depart', '1')
    return Boolean(vu)
  } catch {
    return true
  }
})()

export default function Accueil({ lang, data }) {
  const L = pick(lang)
  const agenda = useLecture('agenda', lireAgenda)
  const actus = useLecture('actus', lireActualites)
  const prochains = aVenir(agenda.donnees?.liste ?? []).slice(0, 4)
  const nouvelles = (actus.donnees?.liste ?? []).filter((a) => a.l === lang).slice(0, 5)
  const { fleches, meta } = data
  const kms = fleches.map((f) => f.km)

  return (
    <div className="accueil">
      <section className={`heros${dejaVu ? '' : ' heros--depart'}`}>
        <Paysage />
        <div className="wrap heros__in">
          <Coureur />
          <h1>Audax <br />Club <br />Parisien</h1>
        </div>
      </section>

      <div className="wrap heros__suite">
        <p className="chapeau">
          {L(
            'Club de cyclotourisme longue distance, fondé à Paris le 30 novembre 1904. Nous homologuons les Brevets des Randonneurs Mondiaux dans près de 70 pays et nous organisons Paris-Brest-Paris Randonneur depuis 1931.',
            'A long-distance cycling club founded in Paris on 30 November 1904. We validate Brevets de Randonneurs Mondiaux in nearly 70 countries and have run Paris-Brest-Paris Randonneur since 1931.',
          )}
        </p>
        <div className="actions">
          <a className="btn btn--primary" href="#/organisations">{L('Choisir une distance', 'Pick a distance')}</a>
          <a className="btn btn--secondary" href="#/notre-club/adhesion">{L('Adhérer au club', 'Join the club')}</a>
        </div>
      </div>

      <div className="wrap accueil__deux">
        <section aria-labelledby="h-dates">
          <h2 id="h-dates" className="titre-2">{L('Prochaines dates', 'Coming up')}</h2>
          {prochains.length > 0 && <Agenda liste={prochains} lang={lang} />}
          {agenda.etat !== 'attente' && !prochains.length && (
            <p>{L('Aucune date n’est annoncée pour l’instant.', 'No dates announced yet.')}</p>
          )}
          <a className="suite" href="#/calendrier">{L('Tout le calendrier', 'Full calendar')}</a>
        </section>
        <section aria-labelledby="h-actus">
          <h2 id="h-actus" className="titre-2">{L('Actualités', 'News')}</h2>
          <ul className="nouvelles">
            {nouvelles.map((a) => (
              <li key={a.id}>
                <a href={`#/actualites/${a.id}`}>{titrePropre(a.t)}</a>
                <time dateTime={a.d}>{dateLongue(a.d, lang)}</time>
              </li>
            ))}
          </ul>
          <a className="suite" href="#/actualites">{L('Toutes les actualités', 'All news')}</a>
        </section>
      </div>

      <figure className="pleine-page">
        <img src="./acp/brevet-gravel-tourmagne-01-3310e.webp" alt={L('Trois randonneurs sur un chemin entre des tournesols et un champ moissonné', 'Three riders on a track between sunflowers and a harvested field')} width="1400" height="933" loading="lazy" />
        <figcaption className="wrap">
          <a href="#/organisations/gravel-tourmagne">{L('Le Brevet Gravel du Tourmagne', 'The Tourmagne Gravel Brevet')}</a>
          {L(', 950 km de Melun à Nîmes', ', 950 km from Melun to Nîmes')}
        </figcaption>
      </figure>

      <section className="wrap accueil__bloc" aria-labelledby="h-dist">
        <h2 id="h-dist" className="titre-2">{L('Nos organisations par distance', 'Our events by distance')}</h2>
        <Distances lang={lang} />
      </section>

      <section className="lilas" aria-labelledby="h-fleches">
        <div className="wrap accueil__fleches">
          <div>
            <h2 id="h-fleches" className="titre-1">{L('Les Flèches de France', 'The Flèches de France')}</h2>
            <p className="chapeau">
              {L(
                `Vingt parcours permanents relient Paris aux frontières et aux côtes, de ${fmt(Math.min(...kms))} à ${fmt(Math.max(...kms))} km. Vous partez le jour que vous voulez, dans un sens ou dans l’autre.`,
                `Twenty permanent routes link Paris to the borders and coasts, from ${fmt(Math.min(...kms))} to ${fmt(Math.max(...kms))} km. Start on any day, in either direction.`,
              )}
            </p>
            <p>
              {L(
                `Depuis 1997, ${fmt(meta.participants)} fléchards ont fait homologuer ${fmt(meta.homologations)} Flèches.`,
                `Since 1997, ${fmt(meta.participants)} riders have had ${fmt(meta.homologations)} Flèches validated.`,
              )}
            </p>
            <div className="actions">
              <a className="btn btn--primary" href="#/presentation">{L('Découvrir les Flèches', 'Discover the Flèches')}</a>
              <a className="btn btn--secondary" href="#/annuaire">{L('Consulter le palmarès', 'Browse the records')}</a>
            </div>
          </div>
          <CarteFleches fleches={fleches} lang={lang} />
        </div>
      </section>

      <section className="wrap accueil__pbp" aria-labelledby="h-pbp">
        <h2 id="h-pbp" className="titre-1">Paris-Brest-Paris</h2>
        <div>
          <p className="chapeau">
            {L(
              '1 200 km et plus de 10 000 m de dénivelé, à faire en 90 heures au plus. Tous les quatre ans, plus de 6 000 personnes partent des Yvelines vers la Bretagne.',
              '1,200 km and over 10,000 m of climbing, in 90 hours at most. Every four years, more than 6,000 people set off from Yvelines for Brittany.',
            )}
          </p>
          <p>{L('La prochaine édition a lieu en 2027.', 'The next edition is in 2027.')}</p>
          <div className="actions">
            <a className="btn btn--primary" href="#/paris-brest-paris/presentation">{L('Lire la présentation', 'Read about PBP')}</a>
            <a className="btn btn--secondary" href="https://www.paris-brest-paris.org/" target="_blank" rel="noreferrer">{L('Ouvrir le site de PBP', 'Open the PBP website')}</a>
          </div>
        </div>
      </section>

      <section className="accueil__club" aria-labelledby="h-local">
        <div className="wrap">
          <img src="./acp/brevet-gravel-tourmagne-05-ead43.webp" alt={L('Un randonneur en maillot du club, assis face au viaduc de Garabit', 'A rider in club kit sitting in front of the Garabit viaduct')} width="660" height="440" loading="lazy" />
          <div>
            <h2 id="h-local" className="titre-2">{L('Rencontrer le club', 'Meet the club')}</h2>
            <p>
              {L(
                'Le local est ouvert à tous, adhérents ou non, le lundi de 18 h à 20 h hors vacances scolaires, au 138 rue Cardinet, Paris 17e. Des sorties d’initiation mènent peu à peu jusqu’à 200 km.',
                'The club house is open to everyone, members or not, on Mondays from 6 to 8 pm except during school holidays, at 138 rue Cardinet, Paris 17. Introductory rides build up gradually to 200 km.',
              )}
            </p>
            <div className="actions">
              <a className="btn btn--primary" href="#/notre-club/sorties-initiation">{L('Voir les sorties d’initiation', 'See the introductory rides')}</a>
              <a className="btn btn--secondary" href="#/notre-club">{L('Découvrir le club', 'About the club')}</a>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
