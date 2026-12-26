import { useEffect, useRef, useState } from 'react'
import { useRoute } from '../lib/store.jsx'
import { makeT, LANGS } from '../lib/i18n.js'
import Icon from './Icon.jsx'
import Recherche from './Recherche.jsx'
import { VUES_PALMARES } from './PalmaresNav.jsx'

/* Le site ne contient que les Flèches de France : le menu n'a que leurs pages. */
export const VUES = [
  ['presentation', 'nav.presentation'],
  ['carte', 'nav.carte'],
  ['annuaire', 'nav.palmares'],
  ['defis', 'nav.defis'],
  ['savoir', 'nav.savoir'],
]
export const INSCRIPTION = 'https://myaccount.audax-club-parisien.com'

/* l'onglet « Palmarès » couvre l'annuaire, les clubs et l'évolution annuelle */
const dansFleches = (vue, courante) => vue === courante || (vue === 'annuaire' && VUES_PALMARES.includes(courante))

function Langues({ lang, setLang }) {
  return (
    <div className="langues" role="group" aria-label={lang === 'en' ? 'Language' : 'Langue'}>
      {LANGS.map((l) => (
        <button key={l.code} type="button" lang={l.code} aria-pressed={lang === l.code} aria-label={l.nom} onClick={() => setLang(l.code)}>
          {l.code.toUpperCase()}
        </button>
      ))}
    </div>
  )
}

export default function Header({ lang, setLang, onSearch }) {
  const [route] = useRoute()
  const t = makeT(lang)
  const [ouvert, setOuvert] = useState(false)
  const [cherche, setCherche] = useState(false)
  const menuRef = useRef(null)
  const boutonRef = useRef(null)

  useEffect(() => setOuvert(false), [route.view, route.param])

  // Échap referme le menu, le focus revient sur son bouton
  useEffect(() => {
    if (!ouvert) return
    const surTouche = (e) => {
      if (e.key === 'Escape') {
        setOuvert(false)
        boutonRef.current?.focus()
      }
    }
    document.addEventListener('keydown', surTouche)
    menuRef.current?.querySelector('a')?.focus()
    return () => document.removeEventListener('keydown', surTouche)
  }, [ouvert])

  // « / » ouvre la recherche, sauf pendant une saisie
  useEffect(() => {
    const surTouche = (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.target.closest?.('input, textarea, select, [contenteditable]')) return
      e.preventDefault()
      setCherche(true)
    }
    document.addEventListener('keydown', surTouche)
    return () => document.removeEventListener('keydown', surTouche)
  }, [])

  return (
    <>
      <a
        className="evitement"
        href="#top"
        onClick={(e) => {
          // on ne touche pas au hash : il porte la route (#/vue)
          e.preventDefault()
          const cible = document.getElementById('top')
          cible?.focus?.()
          cible?.scrollIntoView({ block: 'start' })
        }}
      >
        {t('nav.skip')}
      </a>

      <header className="entete">
        <div className="wrap entete__in">
          <a className="entete__logo" href="#/presentation" aria-label={lang === 'en' ? 'Audax Club Parisien, Flèches de France, home' : 'Audax Club Parisien, Flèches de France, accueil'}>
            <img src="./assets/logo-acp-2022.webp" alt="" width="99" height="56" />
          </a>

          <nav className="entete__menu" aria-label={lang === 'en' ? 'Main menu' : 'Menu principal'}>
            {VUES.map(([vue, cle]) => (
              <a key={vue} href={`#/${vue}`} aria-current={dansFleches(vue, route.view) ? 'page' : undefined}>
                {t(cle)}
              </a>
            ))}
          </nav>

          <div className="entete__outils">
            <button type="button" className="entete__cherche" onClick={() => setCherche(true)}>
              <Icon name="search" size={18} />
              <span>{t('nav.search')}</span>
            </button>
            <Langues lang={lang} setLang={setLang} />
            <a className="btn btn--rouge" href={INSCRIPTION} target="_blank" rel="noreferrer">
              {lang === 'en' ? 'Sign up' : 'S’inscrire'}
            </a>
            <button
              ref={boutonRef}
              type="button"
              className="entete__burger"
              aria-expanded={ouvert}
              aria-controls="menu-mobile"
              onClick={() => setOuvert((v) => !v)}
            >
              {ouvert ? t('nav.close') : t('nav.menu')}
            </button>
          </div>
        </div>

        {ouvert && (
          <nav className="volet" id="menu-mobile" ref={menuRef} aria-label={lang === 'en' ? 'Main menu' : 'Menu principal'}>
            <div className="wrap">
              <ul className="volet__liste">
                {VUES.map(([vue, cle]) => (
                  <li key={vue}>
                    <a href={`#/${vue}`} aria-current={dansFleches(vue, route.view) ? 'page' : undefined} onClick={() => setOuvert(false)}>
                      {t(cle)}
                    </a>
                  </li>
                ))}
              </ul>
              <a className="btn btn--rouge" href={INSCRIPTION} target="_blank" rel="noreferrer">
                {lang === 'en' ? 'Sign up for a Flèche' : 'S’inscrire à une Flèche'}
              </a>
              <Langues lang={lang} setLang={setLang} />
            </div>
          </nav>
        )}
      </header>


      {cherche && <Recherche lang={lang} fermer={() => setCherche(false)} onSearch={onSearch} />}
    </>
  )
}
