import { makeT, pick } from '../lib/i18n.js'
import { MENU, VUES, lienMenu } from './Header.jsx'

const RESEAUX = [
  ['https://www.facebook.com/audaxclubparisien/', 'Facebook'],
  ['https://www.instagram.com/audaxclubparisien/', 'Instagram'],
  ['https://www.strava.com/clubs/audax-club-parisien-community', 'Strava'],
]

/* Le pied de page reprend le dos du maillot : fond grenat, deux bandes chair. */
export default function Footer({ lang }) {
  const t = makeT(lang)
  const L = pick(lang)
  return (
    <footer className="maillot pied">
      <div className="maillot__bandes" aria-hidden="true" />
      <div className="wrap pied__in">
        <div className="pied__club">
          <img src="./assets/logo-acp-blanc.png" alt="Audax Club Parisien Randonneur" width="150" height="89" loading="lazy" />
          <address>
            {L('Local du club', 'Club house')}
            <br />
            138 rue Cardinet, 75017 Paris
          </address>
          <p>
            {L('Permanence le lundi de 18 h à 20 h, hors vacances scolaires.', 'Open on Mondays from 6 to 8 pm, except during school holidays.')}
          </p>
        </div>
        <nav aria-label={L('Le club', 'The club')}>
          <h2>{L('Le club', 'The club')}</h2>
          <ul>
            {MENU.filter(([v]) => v !== 'presentation').map(([v, cle]) => (
              <li key={v}>
                <a href={lienMenu(v, lang)}>{t(cle)}</a>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Flèches de France">
          <h2>Flèches de France</h2>
          <ul>
            {VUES.map(([v, cle]) => (
              <li key={v}>
                <a href={`#/${v}`}>{t(cle)}</a>
              </li>
            ))}
            <li>
              <a href="./assets/Reglement-Fleches-de-France-20251223.pdf" target="_blank" rel="noreferrer">
                {L('Règlement (PDF)', 'Rules (PDF, in French)')}
              </a>
            </li>
            <li>
              <a href="./assets/Calculateur-fleches-v2.3.xlsx" download>
                {L('Calculateur de délais (Excel)', 'Time limit calculator (Excel)')}
              </a>
            </li>
          </ul>
        </nav>
        <div>
          <h2>{L('Nous écrire, nous suivre', 'Contact')}</h2>
          <ul>
            <li>
              <a className="pied__mail" href="mailto:fleches-et-relais-de-france@audax-club-parisien.com">
                fleches-et-relais-de-france
                <wbr />
                @audax-club-parisien.com
              </a>
            </li>
            {RESEAUX.map(([href, nom]) => (
              <li key={nom}>
                <a href={href} target="_blank" rel="noreferrer">{nom}</a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="wrap pied__bas">
        <span>© 2026 Audax Club Parisien</span>
        <a href="#/confidentialite">{t('nav.confidentialite')}</a>
        <a href="https://www.audax-club-parisien.com/" target="_blank" rel="noreferrer">
          {L('Site officiel du club', 'Official club website')}
        </a>
      </div>
    </footer>
  )
}
