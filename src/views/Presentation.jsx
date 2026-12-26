import { useMemo } from 'react'
import Icon from '../components/Icon.jsx'
import CarteFleches from '../components/CarteFleches.jsx'
import { INSCRIPTION } from '../components/Header.jsx'
import { pick } from '../lib/i18n.js'
import { fmt } from '../lib/data.js'

/* Les 5 encarts de la page officielle, dans la rédaction du site de
   l'Audax Club Parisien. */

const ENCARTS = [
  {
    q: "C'est quoi ?",
    qe: 'What is it?',
    r: "20 parcours 100 % route, au départ ou à l'arrivée de Paris.",
    re: '20 all-road routes, starting from or finishing in Paris.',
  },
  {
    q: 'Quand ?',
    qe: 'When?',
    r: "Des randonnées permanentes : vous partez quand vous voulez, la flèche est ouverte toute l'année.",
    re: 'Permanent rides: set off whenever you like, every Flèche is open all year round.',
  },
  {
    q: 'Quel délai ?',
    qe: 'Time limits?',
    r: 'Trois formules pour valider votre flèche : Or, Argent ou Bronze.',
    re: 'Three formulas to validate your Flèche: Gold, Silver or Bronze.',
  },
  {
    q: "C'est combien ?",
    qe: 'How much?',
    r: 'Un tarif tout doux, et gratuit pour les mineurs.',
    re: 'A gentle fee, and free for under-18s.',
  },
  {
    q: "Où s'inscrire ?",
    qe: 'Where to sign up?',
    r: 'Uniquement en ligne sur myaccount.audax-club-parisien.com.',
    re: 'Online only, at myaccount.audax-club-parisien.com.',
  },
]

const TARIFS = [
  ['Licenciés FFCT', 'FFCT members', '6 €'],
  ['Non licenciés FFCT', 'Non-FFCT members', '9 €'],
  ['Mineurs', 'Under-18s', ['Gratuit', 'Free']],
  ['Envoi de la carte par la poste', 'Route card sent by post', '+3 €'],
]

const DEFS_CARDS = [
  {
    titre: 'La Complète',
    titreEn: 'The Complete',
    texte:
      'Valider les 20 Flèches de France. Depuis 1997, une centaine de cyclotouristes y sont parvenus sur le cycle complet.',
    texteEn:
      'Validate all 20 Flèches de France. Since 1997, over a hundred riders have completed the full cycle.',
    vue: 'complete',
  },
  {
    titre: 'La Complète express',
    titreEn: 'The Express Complete',
    texte:
      "Les 20 Flèches en une seule année des Flèches (du 1er octobre au 30 septembre), soit près de 11 200 km en douze mois.",
    texteEn:
      'All 20 Flèches within a single Flèches year (1 October to 30 September): nearly 11,200 km in twelve months.',
    vue: 'express',
  },
  {
    titre: 'Le combiné',
    titreEn: 'The combined',
    texte:
      'Couplage des Flèches de France avec les Relais de France : deux défis, un même carnet.',
    texteEn: 'The Flèches de France paired with the Relais de France: two challenges, one record book.',
    vue: 'combine',
  },
  {
    titre: 'Le pionnier',
    titreEn: 'The pioneer',
    texte:
      'Être le premier à homologuer une formule sur une flèche. Certaines combinaisons restent vierges depuis 1997.',
    texteEn:
      'Be the first to validate a given formula on a Flèche. Some combinations have stayed unachieved since 1997.',
    vue: 'pionnier',
  },
]

export default function Presentation({ lang, data }) {
  const L = pick(lang)
  const { fleches, defis } = data

  const vierges = useMemo(
    () => Object.values(defis.pionniers).flatMap((f) => Object.values(f)).filter((p) => !p).length,
    [defis],
  )

  return (
    <>
      <div className="wrap intro-fleches">
        <div>
          <h1 className="titre-1">{L('Les Flèches de France', 'The Flèches de France')}</h1>
          <blockquote>
            {L(
              "« Elles sortent du carquois de l'imagination, elles fusent à travers toute la France et piquent le sentiment de la découverte ! »",
              '“They fly from the quiver of the imagination, shoot across the whole of France and spark the thrill of discovery!”',
            )}
          </blockquote>
          <p>
            {L(
              `${fleches.length} parcours et ${fmt(fleches.reduce((s, f) => s + f.km, 0))} km en tout, proposés depuis 1954. Cliquez sur une Flèche pour voir ses délais, son tracé et sa feuille de route.`,
              `${fleches.length} routes and ${fmt(fleches.reduce((s, f) => s + f.km, 0))} km in all, on offer since 1954. Click a Flèche for its time limits, route and route sheet.`,
            )}
          </p>
          <div className="actions">
            <a className="btn btn--primary" href="#/carte">{L('Ouvrir la carte', 'Open the map')}</a>
            <a className="btn btn--secondary" href="#/annuaire">{L('Consulter le palmarès', 'Browse the records')}</a>
          </div>
        </div>
        <CarteFleches fleches={fleches} lang={lang} />
      </div>

      <div className="wrap page-cols">
        <div className="page-main">
          <section className="section section--dense bloc" aria-labelledby="h-encarts">
            <h2 id="h-encarts" className="titre-2">{L('En bref', 'At a glance')}</h2>
            <dl className="questions">
              {ENCARTS.map((e) => (
                <div key={e.q}>
                  <dt>{L(e.q, e.qe)}</dt>
                  <dd>{L(e.r, e.re)}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="section section--dense" aria-labelledby="h-tableau">
            <div className="section-head">
              <h2 id="h-tableau" className="titre-2">
                {L('Distances et délais 2026', '2026 distances and time limits')}
              </h2>
            </div>
            <div className="table-scroll">
              <table className="table-app table--20 table-app--mob table-app--mob-20">
                <caption className="sr-only">
                  {L('Tableau officiel des 20 Flèches de France 2026', 'Official table of the 20 Flèches de France 2026')}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Flèche</th>
                    <th scope="col" className="num">
                      Distance
                    </th>
                    <th scope="col" className="num">
                      D+
                    </th>
                    <th scope="col">{L('Délai Or', 'Gold limit')}</th>
                    <th scope="col">{L('Délai Argent', 'Silver limit')}</th>
                    <th scope="col">{L('Délai Bronze', 'Bronze limit')}</th>
                    <th scope="col">{L('Départ décalé', 'Alternative start')}</th>
                    <th scope="col" className="num">{L('Mise à jour', 'Updated')}</th>
                    <th scope="col">{L('Ressources', 'Resources')}</th>
                  </tr>
                </thead>
                <tbody>
                  {fleches.map((f) => {
                    /* toute la ligne mène à la carte avec la fiche de la flèche
                       ouverte ; les liens de ressources gardent leur action */
                    const versCarte = (e) => {
                      if (e.target.closest('a')) return
                      window.location.hash = `#/carte/${f.id}`
                    }
                    return (
                      <tr key={f.id} onClick={versCarte}>
                        <th scope="row">
                          <a
                            className="ref-nom"
                            href={`#/carte/${f.id}`}
                            title={L(`Voir ${f.nom} sur la carte`, `View ${f.nom} on the map`)}
                            onClick={(e) => {
                              e.preventDefault()
                              window.location.hash = `#/carte/${f.id}`
                            }}
                          >
                            <span className="ref-nom__ico" aria-hidden="true">
                              <Icon name="map-pin" size={14} />
                            </span>
                            {f.nom}
                          </a>
                        </th>
                        <td className="num" data-label="Distance">{fmt(f.km)} km</td>
                        <td className="num" data-label="D+">{fmt(f.dplus)} m</td>
                        <td data-label={L('Délai Or', 'Gold limit')}>{f.delais.O}</td>
                        <td data-label={L('Délai Argent', 'Silver limit')}>{f.delais.A}</td>
                        <td data-label={L('Délai Bronze', 'Bronze limit')}>{f.delais.B}</td>
                        <td className="cell-depart" data-label={L('Départ décalé', 'Alternative start')}>
                          {f.depart.commune}
                          <span className="hist"> {fmt(f.depart.km)} km</span>
                        </td>
                        <td className={`num${f.maj ? '' : ' cell-vide'}`} data-label={L('Mise à jour', 'Updated')}>{f.maj ?? ''}</td>
                        <td className="res res--ico">
                          <a
                            href={f.openrunner}
                            target="_blank"
                            rel="noreferrer"
                            title={L('Tracé OpenRunner', 'OpenRunner route')}
                            aria-label={L(`Tracé OpenRunner de ${f.nom}`, `OpenRunner route for ${f.nom}`)}
                          >
                            <Icon name="route" size={15} />
                          </a>
                          <a
                            href={f.pdf}
                            target="_blank"
                            rel="noreferrer"
                            title={L('Feuille de route (PDF)', 'Route sheet (PDF)')}
                            aria-label={L(`Feuille de route de ${f.nom} (PDF)`, `Route sheet for ${f.nom} (PDF)`)}
                          >
                            <Icon name="file-text" size={15} />
                          </a>
                          <span className="ref-go" aria-hidden="true">
                            <Icon name="chevron-right" size={16} />
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="section section--dense bloc" aria-labelledby="h-tarifs">
            <h2 id="h-tarifs" className="titre-2">{L('Les tarifs', 'Fees')}</h2>
            <div>
              <ul className="rows">
                {TARIFS.map(([libelle, en, prix]) => (
                  <li key={libelle}>
                    <span className="rows__name">{L(libelle, en)}</span>
                    <span className="rows__value">{Array.isArray(prix) ? L(...prix) : prix}</span>
                  </li>
                ))}
              </ul>
              <p className="note">
                {L(
                  'Tarifs 2026 publiés par le club. La médaille, facultative, se commande auprès du secrétariat.',
                  '2026 fees published by the club. The optional medal is ordered from the secretariat.',
                )}
              </p>
              <div className="actions">
                <a className="btn btn--rouge" href={INSCRIPTION} target="_blank" rel="noreferrer">
                  {L('S’inscrire à une Flèche', 'Sign up for a Flèche')}
                </a>
              </div>
            </div>
          </section>

          <section className="section section--dense bloc" aria-labelledby="h-defis">
            <h2 id="h-defis" className="titre-2">{L('Les défis', 'The challenges')}</h2>
            <div>
              <ul className="entrees">
                {DEFS_CARDS.map((d) => (
                  <li key={d.titre}>
                    <a href={`#/defis/${d.vue}`}>{L(d.titre, d.titreEn)}</a>
                    <p>{L(d.texte, d.texteEn)}</p>
                  </li>
                ))}
              </ul>
              <p className="note">
                {L(
                  `${defis.express.length} Complètes express ont été vérifiées à ce jour, et ${vierges} formules restent vierges.`,
                  `${defis.express.length} Express Completes have been verified so far, and ${vierges} formulas are still unachieved.`,
                )}
              </p>
            </div>
          </section>

          <section className="section section--dense bloc" aria-labelledby="h-reglement">
            <h2 id="h-reglement" className="titre-2">{L('Règlement et contact', 'Rules and contact')}</h2>
            <div className="contenu">
              <p>
                {L(
                  'Le règlement du 23 décembre 2025 fixe les délais, les homologations, les médailles et les défis.',
                  'The rules of 23 December 2025 cover time limits, validation, medals and challenges. They are in French.',
                )}
              </p>
              <ul className="docs">
                <li>
                  <a href="./assets/Reglement-Fleches-de-France-20251223.pdf" target="_blank" rel="noreferrer">{L('Règlement des Flèches de France', 'Flèches de France rules')}</a>
                  <small>PDF</small>
                </li>
                <li>
                  <a href="./assets/Calculateur-fleches-v2.3.xlsx" download>{L('Calculateur de délais', 'Time limit calculator')}</a>
                  <small>Excel</small>
                </li>
              </ul>
              <p>
                {L('Une question sur une homologation, une formule ou une médaille ? Écrivez à', 'A question about a validation, a formula or a medal? Write to')}{' '}
                <a href="mailto:fleches-et-relais-de-france@audax-club-parisien.com">fleches-et-relais-de-france@audax-club-parisien.com</a>.
              </p>
            </div>
          </section>
        </div>
      </div>
    </>
  )
}
