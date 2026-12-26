import { pick } from '../lib/i18n.js'
import { Paysage } from '../components/Paysage.jsx'

export default function Introuvable({ lang }) {
  const L = pick(lang)
  return (
    <div className="perdu">
      <div className="wrap">
        <h1>{L('Cette page n’existe pas', 'This page does not exist')}</h1>
        <p>{L('Le lien est peut-être ancien. Cherchez la page dans le menu, ou repartez des Flèches de France.', 'The link may be out of date. Look for the page in the menu, or go back to the Flèches de France.')}</p>
        <a className="btn btn--primary" href="#/presentation">{L('Voir les Flèches de France', 'See the Flèches de France')}</a>
      </div>
      <Paysage />
    </div>
  )
}
