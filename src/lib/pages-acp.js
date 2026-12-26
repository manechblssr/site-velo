/* Les pages du site du club, rangées comme dans son menu.
   [adresse, n° WordPress français, n° anglais, libellé du menu fr, en]
   Le contenu est tiré du WordPress par scripts/importer-acp.mjs. */
export const RUBRIQUES = {
  'notre-club': {
    titre: ['Notre club', 'Our club'],
    pages: [
      ['presentation', 32, 1990, 'Présentation', 'About the club'],
      ['historique', 28, 1981, 'Historique', 'History'],
      ['mai-1921', 3193, 0, 'Mai 1921, l’origine des brevets', 'May 1921, how brevets began'],
      ['brm-200-du-centenaire', 3109, 0, 'BRM 200 du centenaire', 'Centenary 200 km brevet'],
      ['brm-300-du-centenaire', 5372, 0, 'BRM 300 du centenaire', 'Centenary 300 km brevet'],
      ['structure', 30, 1985, 'Statuts et règlement intérieur', 'Statutes and by-laws'],
      ['adhesion', 34, 1994, 'Adhésion', 'Join us'],
      ['sorties-initiation', 2535, 2604, 'Sorties d’initiation', 'Introductory rides'],
      ['tenues', 36, 1999, 'Tenues', 'Club kit'],
      ['recettes', 10287, 0, 'Recettes des ravitos', 'Recipes from our food stops'],
    ],
  },
  organisations: {
    titre: ['Nos organisations', 'Our events'],
    pages: [
      ['brm-monde', 65, 1807, 'Brevets des Randonneurs Mondiaux', 'Brevets de Randonneurs Mondiaux'],
      ['brm-acp', 8089, 0, 'Les BRM de l’ACP', 'Brevets run by the club'],
      ['relais-de-france', 71, 2028, 'Relais de France', 'Relais de France'],
      ['tour-de-corse', 78, 2038, 'Tour de Corse', 'Tour de Corse'],
      ['gravel-tourmagne', 9650, 0, 'Brevet Gravel du Tourmagne', 'Tourmagne Gravel Brevet'],
      ['fleche-velocio', 82, 2060, 'Flèche Vélocio', 'Flèche Vélocio'],
      ['flechette-velocio', 86, 0, 'Fléchette Vélocio', 'Fléchette Vélocio'],
      ['traces-velocio', 91, 1915, 'Traces Vélocio', 'Traces Vélocio'],
      ['fleches-nationales', 84, 2054, 'Flèches Nationales', 'Flèches Nationales'],
      ['traces-nationales', 93, 1928, 'Traces Nationales', 'Traces Nationales'],
      ['randonneur-5000', 95, 1966, 'Randonneur 5000', 'Randonneur 5000'],
      ['randonneur-10000', 97, 1974, 'Randonneur 10000', 'Randonneur 10000'],
      ['resultats', 10782, 0, 'Résultats de nos organisations', 'Results of our events'],
      ['abandonnees', 2611, 2626, 'Organisations abandonnées', 'Former events'],
      ['super-randonnees', 80, 2068, 'Super Randonnées, l’histoire', 'Super Randonnées, the story'],
    ],
  },
  'paris-brest-paris': {
    titre: ['Paris-Brest-Paris', 'Paris-Brest-Paris'],
    pages: [
      ['presentation', 57, 1886, 'Présentation', 'About PBP'],
      ['palmares', 6667, 8732, 'Palmarès depuis 1891', 'Results since 1891'],
      ['charles-terront', 5650, 0, 'Charles Terront, 1891', 'Charles Terront, 1891'],
    ],
  },
  partenaires: {
    titre: ['Partenaires', 'Partners'],
    pages: [['', 186, 1872, 'Partenaires', 'Partners']],
  },
}

/* Pages de résultats de la Flèche Vélocio et du palmarès de PBP : elles ne
   contiennent qu'un tableur en ligne, on y mène directement. */
export const cheminPage = (rubrique, page) => `#/${rubrique}${page ? `/${page}` : ''}`

/* Anciennes adresses du site du club → vues d'ici. */
export const ALIAS = {
  '/': '#/accueil',
  '/en/welcomepage': '#/accueil',
  '/notre-club': '#/notre-club',
  '/en/our-club': '#/notre-club',
  '/organisation': '#/organisations',
  '/nos-organisations': '#/organisations',
  '/en/our-organizations': '#/organisations',
  '/organisation/fleches-de-france': '#/presentation',
  '/en/our-organizations/fleches-de-france-en': '#/presentation',
  '/les-fleches-de-france': '#/presentation',
  '/organisation/paris-brest-paris-randonneur': '#/paris-brest-paris',
  '/actualites': '#/actualites',
  '/en/news': '#/actualites',
  '/calendrier': '#/calendrier',
}
