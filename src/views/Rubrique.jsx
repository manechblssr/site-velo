import { useEffect } from 'react'
import { RUBRIQUES, cheminPage } from '../lib/pages-acp.js'
import { infosPage, lirePage, trouverPage, useLecture, dateLongue } from '../lib/acp.js'
import { pick } from '../lib/i18n.js'
import Contenu, { Lien } from '../components/Contenu.jsx'
import Distances from '../components/Distances.jsx'
import Introuvable from './Introuvable.jsx'

/* Une phrase par page, tirée de son contenu, pour choisir sans ouvrir. */
const RESUMES = {
  'notre-club/presentation': ['171 adhérents, un local rue Cardinet et des sorties toute l’année.', '171 members, a club house in rue Cardinet and rides all year round.'],
  'notre-club/historique': ['Des Audax italiens de 1897 aux brevets à allure libre.', 'From the Italian Audax riders of 1897 to free-pace brevets.'],
  'notre-club/mai-1921': ['Le mois où l’ACP a choisi l’allure libre.', 'The month ACP chose free pace. In French.'],
  'notre-club/brm-200-du-centenaire': ['Sur les traces du premier brevet de 200 km, le 11 septembre 2021.', 'Retracing the first 200 km brevet, 11 September 2021. In French.'],
  'notre-club/brm-300-du-centenaire': ['Une nuit au plus près du tracé de 1922, les 11 et 12 juin 2022.', 'A night ride close to the 1922 route, 11 and 12 June 2022. In French.'],
  'notre-club/structure': ['Les deux documents à télécharger.', 'Both documents to download, in French.'],
  'notre-club/adhesion': ['En ligne ou par mail.', 'Online or by email.'],
  'notre-club/sorties-initiation': ['Ouvertes à tous, adhérents ou non, pour arriver à 200 km l’été.', 'Open to everyone, members or not, building up to 200 km by summer.'],
  'notre-club/tenues': ['Le maillot grenat et ses deux bandes, réservé aux membres.', 'The garnet jersey with its two bands, for members only.'],
  'notre-club/recettes': ['Barres de céréales, brownie, cake et houmous d’Elisabeth.', 'Elisabeth’s cereal bars, brownie, savoury cake and hummus. In French.'],
  'organisations/randonneur-5000': ['Distinction pour 5 000 km de brevets, créée en 1961.', 'Award for 5,000 km of brevets, created in 1961.'],
  'organisations/randonneur-10000': ['Distinction pour 10 000 km de brevets.', 'Award for 10,000 km of brevets.'],
  'organisations/brm-acp': ['Les 200, 300, 400 et 600 organisés par le club, et le Festival 200 Nanas.', 'The 200, 300, 400 and 600 km rides run by the club, and the 200 Nanas festival. In French.'],
  'organisations/resultats': ['Les brochures annuelles à télécharger.', 'The yearly brochures to download, in French.'],
  'organisations/abandonnees': ['Chanteloup, les raids et les autres épreuves d’autrefois.', 'Chanteloup, the raids and other events of the past.'],
  'organisations/super-randonnees': ['Comment Sophie Matter a imaginé les 600 km à 10 000 m de dénivelé.', 'How Sophie Matter came up with 600 km and 10,000 m of climbing.'],
  'paris-brest-paris/presentation': ['1 200 km en 90 heures au plus, tous les quatre ans depuis 1931.', '1,200 km in 90 hours at most, every four years; since 1931.'],
  'paris-brest-paris/palmares': ['Les listes de toutes les éditions, courses comprises.', 'Lists for every edition, including the races.'],
  'paris-brest-paris/charles-terront': ['La première course, gagnée en 1891.', 'The first race, won in 1891. In French.'],
}

const PHOTOS = {
  'notre-club': ['./acp/img-49981-73d91.webp', 1400, 1050, ['Départ du BRM 300 du centenaire, en juin 2022', 'Start of the centenary 300 km brevet, June 2022'], '50% 60%'],
}

function Sommaire({ rub, actif, lang, titre }) {
  const L = pick(lang)
  const r = RUBRIQUES[rub]
  const liens = (
    <ul>
      <li><a href={`#/${rub}`} aria-current={actif === '' ? 'page' : undefined}>{L('Vue d’ensemble', 'Overview')}</a></li>
      {r.pages.map(([slug, , , fr, en]) => (
        <li key={slug}>
          <a href={cheminPage(rub, slug)} aria-current={actif === slug ? 'page' : undefined}>{L(fr, en)}</a>
        </li>
      ))}
    </ul>
  )
  return (
    <>
      <nav className="sommaire" aria-label={L(...r.titre)}>
        <h2>{L(...r.titre)}</h2>
        {liens}
      </nav>
      {/* clé : le volet se referme quand on change de page */}
      <details className="sommaire-mobile" key={actif}>
        <summary>{L(...r.titre)} <span>{titre}</span></summary>
        <nav aria-label={L(...r.titre)}>{liens}</nav>
      </details>
    </>
  )
}

function Page({ rub, slug, lang }) {
  const L = pick(lang)
  const [, , , fr, en] = trouverPage(rub, slug)
  const infos = infosPage(rub, slug)
  const titre = L(fr, en)
  const { etat, donnees } = useLecture(`${rub}/${slug}/${lang}`, () => lirePage(rub, slug, lang))
  const enRetard = lang === 'en' && infos.en && infos.fr && infos.fr.maj > infos.en.maj
  const source = donnees?.source

  return (
    <article className="page__corps" lang={donnees?.langue}>
      <h1>{titre}</h1>
      {etat === 'attente' && <p className="page__attente" role="status">{L('Lecture de la page…', 'Loading the page…')}</p>}
      {etat === 'erreur' && (
        <p className="avis">
          {L('La page ne s’est pas chargée. Rechargez-la, ou lisez-la sur le', 'This page did not load. Reload it, or read it on the')}{' '}
          <a href="https://www.audax-club-parisien.com/" target="_blank" rel="noreferrer">{L('site officiel du club', 'club’s official website')}</a>.
        </p>
      )}
      {donnees && (
        <>
          {lang === 'en' && donnees.langue === 'fr' && <p className="avis" lang="en">The club has published this page in French only.</p>}
          {enRetard && (
            <p className="avis" lang="en">
              The French page was updated on {dateLongue(infos.fr.maj, 'en')}, after this translation. Prices and dates may have changed: check the French version.
            </p>
          )}
          <Contenu blocs={donnees.blocs} />
          <p className="page__source" lang={lang}>
            {L('Page mise à jour par le club le', 'Last updated by the club on')} {dateLongue(donnees.maj, lang)}.{' '}
            {source && <Lien a={source}>{L('Voir la page officielle', 'See the official page')}</Lien>}
          </p>
        </>
      )}
    </article>
  )
}

function Photo({ de: [src, l, h, legende, position], L }) {
  return (
    <figure className="rubrique-photo">
      <img src={src} width={l} height={h} alt="" style={{ objectPosition: position }} />
      <figcaption>{L(...legende)}</figcaption>
    </figure>
  )
}

function Ensemble({ rub, lang }) {
  const L = pick(lang)
  const r = RUBRIQUES[rub]
  const resumes = r.pages.filter(([slug]) => RESUMES[`${rub}/${slug}`])
  return (
    <div className="page__corps">
      <h1>{L(...r.titre)}</h1>
      {rub === 'notre-club' && <Photo de={PHOTOS[rub]} L={L} />}
      {rub === 'organisations' && (
        <>
          <p className="chapeau">
            {L(
              'Chaque épreuve a sa distance et son délai. Aucune n’est une course : on roule à son allure, sans assistance.',
              'Each event has its own distance and time limit. None of them is a race: you ride at your own pace, unsupported.',
            )}
          </p>
          <Distances lang={lang} />
          <h2 className="titre-2">{L('Brevets du club, distinctions et résultats', 'Club brevets, awards and results')}</h2>
        </>
      )}
      <ul className="entrees">
        {resumes.map(([slug, , , fr, en]) => (
          <li key={slug}>
            <a href={cheminPage(rub, slug)}>{L(fr, en)}</a>
            <p>{L(...RESUMES[`${rub}/${slug}`])}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function Rubrique({ rub, slug, lang }) {
  const L = pick(lang)
  const seule = RUBRIQUES[rub].pages.length === 1
  const page = trouverPage(rub, slug)
  const connue = seule ? slug === '' : slug === '' || page

  useEffect(() => {
    if (!connue) return
    const titre = page ? L(page[3], page[4]) : L(...RUBRIQUES[rub].titre)
    document.title = `${titre} | Audax Club Parisien`
  }, [rub, slug, lang]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!connue) return <Introuvable lang={lang} />
  if (seule) return <div className="wrap page page--seule"><Page rub={rub} slug="" lang={lang} /></div>
  return (
    <div className="wrap page">
      <Sommaire rub={rub} actif={slug} lang={lang} titre={slug ? L(page[3], page[4]) : L('Vue d’ensemble', 'Overview')} />
      {slug ? <Page key={slug} rub={rub} slug={slug} lang={lang} /> : <Ensemble rub={rub} lang={lang} />}
    </div>
  )
}
