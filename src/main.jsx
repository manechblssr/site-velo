import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { versClub } from './lib/club.js'
import '@fontsource/anton/latin-400.css'
import '@fontsource/anton/latin-ext-400.css'
import '@fontsource-variable/jost/wght.css'
import '@fontsource-variable/jost/wght-italic.css'
import './styles.css'
import './site.css'
import './fleches.css'

const langue = () => {
  try {
    return localStorage.getItem('ff-lang')
  } catch {
    return null
  }
}

// une ancienne adresse d'une page du club : on y va sans charger le palmarès
const club = versClub(window.location.hash, langue())
if (club) window.location.replace(club)
else
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
