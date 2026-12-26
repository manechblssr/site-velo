import { useEffect } from 'react'
import { dateLongue, lireActualites, lireArticle, titrePropre, useLecture } from '../lib/acp.js'
import { pick } from '../lib/i18n.js'
import Contenu, { Lien } from '../components/Contenu.jsx'
import Introuvable from './Introuvable.jsx'

function Article({ a, voisins, lang }) {
  const L = pick(lang)
  const { etat, donnees } = useLecture(`article-${a.id}`, () => lireArticle(a.id))
  const officiel = donnees?.lien ?? `https://www.audax-club-parisien.com/?p=${a.id}`
  const titre = titrePropre(a.t)
  useEffect(() => {
    document.title = `${titre} | Audax Club Parisien`
  }, [titre])
  return (
    <div className="wrap page page--article">
      <article className="page__corps" lang={a.l}>
        <p className="retour"><a href="#/actualites">{L('Toutes les actualités', 'All news')}</a></p>
        <h1 className="titre-article">{titre}</h1>
        <p className="page__date"><time dateTime={a.d}>{dateLongue(a.d, lang)}</time></p>
        {etat === 'attente' && <p className="page__attente" role="status">{L('Lecture de l’article sur le site du club…', 'Reading the article from the club’s website…')}</p>}
        {etat === 'erreur' && (
          <p className="avis">
            {L('Le site du club ne répond pas.', 'The club’s website is not responding.')}{' '}
            <a href={officiel} target="_blank" rel="noreferrer">{L('Essayer d’ouvrir l’article là-bas', 'Try opening the article there')}</a>
          </p>
        )}
        {donnees && <Contenu blocs={donnees.blocs} />}
        {donnees?.ecartees > 0 && (
          <p className="avis" lang={lang}>
            {L('Des photos de cet article sont hébergées par d’autres sites. Vous les verrez sur le site officiel.', 'Some photos in this article are hosted by other websites. You can see them on the official website.')}
          </p>
        )}
        {donnees && (
          <p className="page__source" lang={lang}>
            <Lien a={officiel}>{L('Voir l’article sur le site officiel', 'See the article on the official website')}</Lien>
          </p>
        )}
      </article>
      <nav className="voisins" aria-label={L('Autres actualités', 'More news')}>
        <h2>{L('À la même période', 'Around the same time')}</h2>
        <ul className="nouvelles">
          {voisins.map((v) => (
            <li key={v.id}>
              <a href={`#/actualites/${v.id}`}>{titrePropre(v.t)}</a>
              <time dateTime={v.d}>{dateLongue(v.d, lang)}</time>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

export default function Actualites({ lang, id }) {
  const L = pick(lang)
  const { etat, donnees } = useLecture('actus', lireActualites)
  const toutes = donnees?.liste ?? []

  if (id && etat === 'ok') {
    const a = toutes.find((x) => String(x.id) === id)
    if (!a) return <Introuvable lang={lang} />
    const memes = toutes.filter((x) => x.l === a.l)
    const i = memes.indexOf(a)
    const debut = Math.max(0, Math.min(i - 2, memes.length - 5))
    return <Article key={a.id} a={a} voisins={memes.slice(debut, debut + 5).filter((x) => x !== a)} lang={lang} />
  }

  const liste = toutes.filter((a) => a.l === lang)
  const annees = [...new Set(liste.map((a) => a.d.slice(0, 4)))]
  const vers = (e, an) => {
    e.preventDefault()
    document.getElementById(`an-${an}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  return (
    <div className="wrap page">
      <nav className="sommaire" aria-label={L('Années', 'Years')}>
        <h2>{L('Actualités', 'News')}</h2>
        <ul className="sommaire__annees">
          {annees.map((an) => <li key={an}><a href={`#an-${an}`} onClick={(e) => vers(e, an)}>{an}</a></li>)}
        </ul>
      </nav>
      <div className="page__corps">
        <h1>{L('Actualités', 'News')}</h1>
        {etat === 'erreur' && <p className="avis">{L('La liste ne s’est pas chargée. Rechargez la page.', 'The list did not load. Reload the page.')}</p>}
        {annees.map((an) => (
          <section key={an} id={`an-${an}`} className="annee">
            <h2>{an}</h2>
            <ul className="nouvelles">
              {liste.filter((a) => a.d.startsWith(an)).map((a) => (
                <li key={a.id}>
                  <a href={`#/actualites/${a.id}`}>{titrePropre(a.t)}</a>
                  <time dateTime={a.d}>{dateLongue(a.d, lang, { day: 'numeric', month: 'long' })}</time>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
