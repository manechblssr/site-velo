import { useEffect, useRef, useState } from 'react'
import { useRoute } from '../lib/store.jsx'
import { pageClub } from '../lib/club.js'
import { makeT, LANGS } from '../lib/i18n.js'
import Icon from './Icon.jsx'
import Recherche from './Recherche.jsx'
import { VUES_PALMARES } from './PalmaresNav.jsx'

/* Le menu du club, dans l'ordre de son site. Seules les Flèches sont ici : les
   autres rubriques mènent au site du club. */
export const MENU = [
  ['notre-club', 'nav.club'],
  ['organisations', 'nav.orgas'],
  ['presentation', 'nav.fleches'],
  ['paris-brest-paris', 'nav.pbp'],
  ['calendrier', 'nav.calendrier'],
  ['actualites', 'nav.actualites'],
  ['partenaires', 'nav.partenaires'],
]

export const VUES = [
  ['presentation', 'nav.presentation'],
  ['carte', 'nav.carte'],
  ['annuaire', 'nav.palmares'],
  ['defis', 'nav.defis'],
  ['savoir', 'nav.savoir'],
]
export const INSCRIPTION = 'https://myaccount.audax-club-parisien.com'

export const lienMenu = (vue, lang) => (vue === 'presentation' ? '#/presentation' : pageClub(vue, lang))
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
          <a className="entete__logo" href={pageClub('accueil', lang)} aria-label={lang === 'en' ? 'Audax Club Parisien, club website' : 'Audax Club Parisien, site du club'}>
            <img src="./assets/logo-acp-2022.webp" alt="" width="99" height="56" />
          </a>

          <nav className="entete__menu" aria-label={lang === 'en' ? 'Main menu' : 'Menu principal'}>
            {MENU.map(([vue, cle]) => (
              <a key={vue} href={lienMenu(vue, lang)} aria-current={vue === 'presentation' ? 'true' : undefined}>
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
                {MENU.map(([vue, cle]) => (
                  <li key={vue}>
                    <a href={lienMenu(vue, lang)} aria-current={vue === 'presentation' ? 'true' : undefined} onClick={() => setOuvert(false)}>
                      {t(cle)}
                    </a>
                    {vue === 'presentation' && (
                      <ul>
                        {VUES.map(([v, c]) => (
                          <li key={v}>
                            <a href={`#/${v}`} aria-current={dansFleches(v, route.view) ? 'page' : undefined} onClick={() => setOuvert(false)}>
                              {t(c)}
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
              <Langues lang={lang} setLang={setLang} />
            </div>
          </nav>
        )}
      </header>

      <div className="bande">
        <div className="wrap bande__in">
          <nav aria-label="Flèches de France" className="bande__liens">
            {VUES.map(([vue, cle]) => (
              <a key={vue} href={`#/${vue}`} aria-current={dansFleches(vue, route.view) ? 'page' : undefined}>
                {t(cle)}
              </a>
            ))}
          </nav>
          <a className="btn btn--rouge" href={INSCRIPTION} target="_blank" rel="noreferrer">
            {lang === 'en' ? 'Sign up for a Flèche' : 'S’inscrire à une Flèche'}
          </a>
        </div>
      </div>

      {cherche && <Recherche lang={lang} fermer={() => setCherche(false)} onSearch={onSearch} />}
    </>
  )
}
