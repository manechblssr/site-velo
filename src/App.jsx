import { useEffect, useState } from 'react'
import { DataProvider, useData, useRoute, VUES_FLECHES } from './lib/store.jsx'
import { makeT, LangContext } from './lib/i18n.js'
import { setLocale } from './lib/data.js'
import Header from './components/Header.jsx'
import Footer from './components/Footer.jsx'
import Accueil from './views/Accueil.jsx'
import Rubrique from './views/Rubrique.jsx'
import Actualites from './views/Actualites.jsx'
import Calendrier from './views/Calendrier.jsx'
import Confidentialite from './views/Confidentialite.jsx'
import Introuvable from './views/Introuvable.jsx'
import Presentation from './views/Presentation.jsx'
import Carte from './views/Carte.jsx'
import Annuaire from './views/Annuaire.jsx'
import Defis from './views/Defis.jsx'
import Clubs from './views/Clubs.jsx'
import Evolution from './views/Evolution.jsx'
import EnSavoirPlus from './views/EnSavoirPlus.jsx'

const TITRES = {
  accueil: 'nav.accueil', calendrier: 'nav.calendrier', actualites: 'nav.actualites', confidentialite: 'nav.confidentialite',
  presentation: 'nav.presentation', carte: 'nav.carte', annuaire: 'nav.annuaire', defis: 'nav.defis',
  savoir: 'nav.savoir', clubs: 'nav.clubs', evolution: 'nav.evolution',
}

function Shell() {
  const { status, data, error } = useData()
  const [route, go] = useRoute()
  const [lang, setLangState] = useState(() => {
    try {
      return localStorage.getItem('ff-lang') === 'en' ? 'en' : 'fr'
    } catch {
      return 'fr'
    }
  })
  setLocale(lang)
  const t = makeT(lang)
  const setLang = (l) => {
    setLangState(l)
    try {
      localStorage.setItem('ff-lang', l)
    } catch {
      /* stockage indisponible : la langue reste valable pour la session */
    }
  }
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  // les rubriques et les articles posent eux-mêmes leur titre
  useEffect(() => {
    const vue = TITRES[route.view]
    if (!vue) return
    const nom = t(vue)
    document.title =
      route.view === 'accueil'
        ? 'Audax Club Parisien'
        : VUES_FLECHES.includes(route.view)
          ? `${nom} | Flèches de France | Audax Club Parisien`
          : `${nom} | Audax Club Parisien`
  }, [route.view, route.param, lang]) // eslint-disable-line react-hooks/exhaustive-deps

  // recherche de l'en-tête → annuaire pré-rempli (#/annuaire/q=…)
  const onSearch = (q) => go('annuaire', q ? `q=${encodeURIComponent(q)}` : '')

  // carte → fiche d'une flèche dans l'annuaire (#/annuaire/fleche=…)
  const onOpenFleche = (id) => go('annuaire', `fleche=${encodeURIComponent(id)}`)

  // carte → fiche palmarès d'un participant (#/annuaire/pid=…)
  const onOpenParticipant = (pid) => go('annuaire', `pid=${pid}`)

  if (status === 'loading') {
    return (
      <div className="boot" role="status">
        <div className="boot__in">
          <span className="skeleton" style={{ width: 220 }} />
          <span className="skeleton" style={{ width: 320 }} />
          <p className="muted">{t('e.loading')}</p>
        </div>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="boot" role="alert">
        <div className="boot__in">
          <h1>{t('e.error')}</h1>
          <p className="muted">{String(error?.message ?? error)}</p>
          <p className="muted">
            {lang === 'en' ? 'Rebuild the data:' : 'Régénérez les données :'} npm run data
          </p>
        </div>
      </div>
    )
  }

  const rubrique = (rub) => <Rubrique rub={rub} slug={route.param} lang={lang} />
  const vues = {
    accueil: <Accueil lang={lang} data={data} />,
    'notre-club': rubrique('notre-club'),
    organisations: rubrique('organisations'),
    'paris-brest-paris': rubrique('paris-brest-paris'),
    partenaires: rubrique('partenaires'),
    calendrier: <Calendrier lang={lang} />,
    actualites: <Actualites lang={lang} id={route.param} />,
    confidentialite: <Confidentialite lang={lang} />,
    introuvable: <Introuvable lang={lang} />,
    presentation: <Presentation lang={lang} data={data} />,
    carte: (
      <Carte
        lang={lang}
        data={data}
        routeParam={route.param}
        onOpenFleche={onOpenFleche}
        onOpenParticipant={onOpenParticipant}
      />
    ),
    annuaire: <Annuaire lang={lang} data={data} routeParam={route.param} />,
    defis: <Defis lang={lang} data={data} routeParam={route.param} />,
    clubs: <Clubs lang={lang} data={data} />,
    evolution: <Evolution lang={lang} data={data} />,
    savoir: <EnSavoirPlus lang={lang} />,
  }

  return (
    <LangContext.Provider value={lang}>
      <Header lang={lang} setLang={setLang} onSearch={onSearch} />
      <main id="top" key={route.view} tabIndex={-1}>
        {vues[route.view]}
      </main>
      <Footer lang={lang} />
    </LangContext.Provider>
  )
}

export default function App() {
  return (
    <DataProvider>
      <Shell />
    </DataProvider>
  )
}
