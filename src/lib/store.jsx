import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { loadAll, chargerDirect, buildIndex } from './data.js'
import { versClub } from './club.js'

const DataCtx = createContext(null)

/** Affiche le palmarès embarqué, puis le remplace par celui du club dès qu'il répond. */
export function DataProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null })

  useEffect(() => {
    let alive = true
    loadAll()
      .then((data) => {
        if (!alive) return null
        setState({ status: 'ready', data, error: null })
        return chargerDirect()
      })
      .then((direct) => alive && direct && setState({ status: 'ready', data: direct, error: null }))
      .catch((error) => alive && setState({ status: 'error', data: null, error }))
    return () => {
      alive = false
    }
  }, [])

  const value = useMemo(() => {
    if (state.status !== 'ready') return state
    const data = state.data
    // index participant → texte de recherche, et participant par id
    const searchIdx = buildIndex(data.participants)
    const byId = new Map(data.participants.map((p) => [p.id, p]))
    // flèche id → ligne d'homologations agrégées
    return { ...state, searchIdx, byId, flecheById: new Map(data.fleches.map((f) => [f.id, f])) }
  }, [state])

  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>
}

export function useData() {
  const ctx = useContext(DataCtx)
  if (!ctx) throw new Error('useData hors DataProvider')
  return ctx
}

/* Le site ne contient que les Flèches de France, et la page sur les données
   personnelles. Le reste est sur le site du club (club.js). */
const ROUTES = ['presentation', 'carte', 'annuaire', 'defis', 'savoir', 'clubs', 'evolution', 'confidentialite']

function parseHash() {
  const raw = window.location.hash.replace(/^#\/?/, '')
  const [view, ...rest] = raw.split('/')
  if (!view) return { view: 'presentation', param: '' }
  return { view: ROUTES.includes(view) ? view : 'introuvable', param: rest.join('/') || '' }
}

export function useRoute() {
  const [route, setRoute] = useState(parseHash)

  useEffect(() => {
    const onHash = () => {
      /* Seules les routes (#/vue) changent de vue. Une ancre interne
         (#top, lien d'évitement) doit laisser la vue intacte : sinon le
         lien « Aller au contenu » ramenait l'utilisateur sur la page
         d'accueil depuis n'importe quelle autre vue. */
      if (!window.location.hash.startsWith('#/')) return
      const club = versClub(window.location.hash, document.documentElement.lang)
      if (club) {
        window.location.replace(club)
        return
      }
      setRoute(parseHash())
      /* Toute navigation remonte en haut de page, y compris les liens qui
         assignent window.location.hash directement (carte, annuaire, défis
         depuis la présentation) sans passer par go(). */
      window.scrollTo({ top: 0, behavior: 'auto' })
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const go = (view, param = '') => {
    window.location.hash = `#/${view}${param ? `/${param}` : ''}`
    // même vue récliquée : pas de hashchange, on remonte quand même
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  return [route, go]
}
