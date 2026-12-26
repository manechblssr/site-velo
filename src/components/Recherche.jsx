import { useEffect, useMemo, useRef, useState } from 'react'
import { makeT, pick } from '../lib/i18n.js'
import { norm, fmt, fmtKm } from '../lib/data.js'
import { useData } from '../lib/store.jsx'
import Icon from './Icon.jsx'

const VUES_CHERCHEES = [
  ['presentation', 'nav.presentation', 'reglement tarif delai inscription rules fee'],
  ['carte', 'nav.carte', 'plan trace parcours gpx openrunner map route'],
  ['annuaire', 'nav.annuaire', 'fleche homologation flechard resultats'],
  ['clubs', 'nav.clubs', 'club classement'],
  ['evolution', 'nav.evolution', 'statistiques annee graphique statistics'],
  ['defis', 'nav.defis', 'complete pionnier or argent bronze combine'],
  ['savoir', 'nav.savoir', 'histoire 1954 history'],
  ['confidentialite', 'nav.confidentialite', 'rgpd consentement anonyme code nom'],
]

/** Recherche dans le site : pages, Flèches, palmarès. */
export default function Recherche({ lang, fermer, onSearch }) {
  const L = pick(lang)
  const t = makeT(lang)
  const { data } = useData()
  const ref = useRef(null)
  const [q, setQ] = useState('')

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])

  const pages = useMemo(
    () => VUES_CHERCHEES.map(([vue, cle, mots]) => ({ href: `#/${vue}`, titre: t(cle), cle: norm(`${t(cle)} ${mots} fleches de france`) })),
    [lang], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const mots = norm(q).split(/\s+/).filter(Boolean)
  const contient = (cle) => mots.every((m) => cle.includes(m))
  const groupes = mots.length
    ? [
        [L('Pages', 'Pages'), pages.filter((p) => contient(p.cle)).slice(0, 7)],
        [
          L('Flèches', 'Flèches'),
          data.fleches
            .filter((f) => contient(norm(`fleche paris ${f.nom}`)))
            .slice(0, mots.join('') === 'fleche' ? 3 : 5)
            .map((f) => ({ href: `#/carte/${f.id}`, titre: `Paris-${f.nom}`, lieu: fmtKm(f.km) })),
        ],
      ].filter(([, liste]) => liste.length)
    : []

  const auPalmares = () => {
    onSearch(q.trim())
    fermer()
  }
  const envoyer = (e) => {
    e.preventDefault()
    const premier = groupes[0]?.[1][0]
    if (premier) {
      window.location.hash = premier.href
      fermer()
    } else if (mots.length) auPalmares()
  }
  // flèches haut et bas : d'un résultat à l'autre
  const deplacer = (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const cibles = [...ref.current.querySelectorAll('input, .recherche__res a, .recherche__res button')]
    const i = cibles.indexOf(document.activeElement)
    if (i < 0) return
    e.preventDefault()
    cibles[Math.max(0, Math.min(cibles.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))].focus()
  }

  return (
    <dialog
      ref={ref}
      className="recherche"
      aria-label={t('nav.search')}
      onClose={fermer}
      onKeyDown={deplacer}
      onClick={(e) => e.target === ref.current && ref.current.close()}
    >
      <form className="recherche__barre" role="search" onSubmit={envoyer}>
        <Icon name="search" size={20} />
        <label className="sr-only" htmlFor="q-site">{L('Rechercher dans le site', 'Search the site')}</label>
        <input
          id="q-site"
          type="search"
          autoFocus
          autoComplete="off"
          value={q}
          placeholder={L('Une page, une ville, un code de fléchard', 'A page, a town, a rider code')}
          onChange={(e) => setQ(e.target.value)}
        />
        <button type="button" className="btn btn--secondary" onClick={() => ref.current.close()}>{t('nav.close')}</button>
      </form>
      <div className="recherche__res" onClick={(e) => e.target.closest('a') && fermer()}>
        {groupes.map(([nom, liste]) => (
          <section key={nom}>
            <h2>{nom}</h2>
            <ul>
              {liste.map((r) => (
                <li key={r.href}>
                  <a href={r.href}>
                    <span>{r.titre}</span>
                    {r.lieu && <small>{r.lieu}</small>}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {mots.length > 0 && (
          <section>
            <h2>{t('nav.palmares')}</h2>
            <button type="button" className="recherche__palmares" onClick={auPalmares}>
              {L(`Chercher « ${q.trim()} » parmi les ${fmt(data.meta.participants)} fléchards`, `Search “${q.trim()}” among the ${fmt(data.meta.participants)} riders`)}
            </button>
          </section>
        )}
      </div>
    </dialog>
  )
}
