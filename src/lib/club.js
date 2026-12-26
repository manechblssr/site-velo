/* Tout ce qui n'est pas une page des Flèches de France se lit sur le site du
   club. Les anciennes adresses d'ici (#/notre-club, #/actualites/123…) y mènent.
   adresse d'ici → [page en français, page en anglais si elle existe] */
export const SITE_CLUB = 'https://www.audax-club-parisien.com'

const PAGES = {
  accueil: ['', '/en/welcomepage'],
  'notre-club': ['/notre-club', '/en/our-club'],
  organisations: ['/organisation', '/en/our-organizations'],
  'paris-brest-paris': ['/paris-brest-paris', '/en/paris-brest-paris-en'],
  actualites: ['/actualites', '/en/news'],
  calendrier: ['/calendrier'],
  'notre-club/presentation': ['/notre-club/presentation', '/en/our-club/presentation-en'],
  'notre-club/historique': ['/notre-club/historique', '/en/our-club/history'],
  'notre-club/mai-1921': ['/notre-club/historique/mai-1921-le-mois-a-lorigine-des-brevets-randonneurs'],
  'notre-club/brm-200-du-centenaire': ['/notre-club/historique/brm-200-du-centenaire'],
  'notre-club/brm-300-du-centenaire': ['/notre-club/historique/brm-200-du-centenaire-copy'],
  'notre-club/structure': ['/notre-club/structure', '/en/our-club/structure-en'],
  'notre-club/adhesion': ['/notre-club/adhesion', '/en/our-club/adhesion-en'],
  'notre-club/sorties-initiation': ['/notre-club/sorties-initiation', '/en/our-club/club-rides'],
  'notre-club/tenues': ['/notre-club/bonneterie-acp', '/en/our-club/bonneterie-acp-en'],
  'notre-club/recettes': ['/notre-club/recettes'],
  'organisations/brm-monde': ['/organisation/brm-monde', '/en/our-organizations/brm-world'],
  'organisations/brm-acp': ['/les-brm-de-laudax-club-parisien'],
  'organisations/relais-de-france': ['/organisation/relais-de-france', '/en/our-organizations/relais-de-france-en'],
  'organisations/tour-de-corse': ['/organisation/tour-de-corse', '/en/our-organizations/tour-de-corse-en'],
  'organisations/gravel-tourmagne': ['/brevet-gravel-du-tourmagne'],
  'organisations/fleche-velocio': ['/organisation/fleche-velocio', '/en/our-organizations/fleche-velocio-en'],
  'organisations/flechette-velocio': ['/organisation/flechette-velocio'],
  'organisations/traces-velocio': ['/organisation/trace-velocio', '/en/our-organizations/trace-velocio-en'],
  'organisations/fleches-nationales': ['/organisation/fleches-nationales', '/en/our-organizations/fleches-nationales'],
  'organisations/traces-nationales': ['/organisation/traces-nationales', '/en/our-organizations/traces-nationales-en'],
  'organisations/randonneur-5000': ['/organisation/randonneur-5000', '/en/our-organizations/randonneur-5000-en'],
  'organisations/randonneur-10000': ['/organisation/randonneur-10000', '/en/our-organizations/randonneur-10000-en'],
  'organisations/resultats': ['/resultats-de-nos-organisations'],
  'organisations/abandonnees': ['/organisation/organisations-abandonnees', '/en/our-organizations/former-organizations'],
  'organisations/super-randonnees': ['/organisation/super-randonnees', '/en/our-organizations/super-randonnees-en'],
  'paris-brest-paris/presentation': ['/paris-brest-paris', '/en/paris-brest-paris-en'],
  'paris-brest-paris/palmares': ['/palmares-du-paris-brest-paris', '/en/paris-brest-paris-palmares'],
  'paris-brest-paris/charles-terront': ['/charles-terront'],
  partenaires: ['/partenaires', '/en/partners'],
}

/** Page du club dans la langue demandée, en français à défaut. */
export function pageClub(cle, lang = 'fr') {
  const [fr, en] = PAGES[cle] ?? PAGES.accueil
  return `${SITE_CLUB}${(lang === 'en' && en) || fr}/`
}

/** Adresse du site du club pour une ancienne adresse d'ici ; null si la page est d'ici. */
export function versClub(hash, lang) {
  const chemin = hash.replace(/^#\/?/, '').replace(/\/+$/, '')
  const [rubrique, page] = chemin.split('/')
  if (!Object.hasOwn(PAGES, rubrique)) return null
  if (rubrique === 'actualites' && /^\d{1,9}$/.test(page ?? '')) return `${SITE_CLUB}/?p=${page}`
  return pageClub(Object.hasOwn(PAGES, chemin) ? chemin : rubrique, lang)
}
