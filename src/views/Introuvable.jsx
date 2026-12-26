import { pick } from '../lib/i18n.js'
import { Paysage } from '../components/Paysage.jsx'

export default function Introuvable({ lang }) {
  const L = pick(lang)
  return (
    <div className="perdu">
      <div className="wrap">
        <h1>{L('Cette page n’existe pas', 'This page does not exist')}</h1>
        <p>{L('Le lien est peut-être ancien. Repartez de l’accueil ou cherchez la page dans le menu.', 'The link may be out of date. Go back to the home page or use the menu.')}</p>
        <a className="btn btn--primary" href="#/accueil">{L('Revenir à l’accueil', 'Back to home')}</a>
      </div>
      <Paysage />
    </div>
  )
}
