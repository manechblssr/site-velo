/* Données du palmarès.

   Le site lit deux fichiers fabriqués par scripts/publier.mjs :
   - fleches.json   : le référentiel des 20 Flèches ;
   - palmares.json  : les palmarès, chaque fléchard sous son code XX-000.
   Aucun nom, club ni date n'y figure. Les personnes qui ont donné leur accord
   arrivent en direct du WordPress du club (chargerDirect), avec les ajouts
   faits dans le panneau ; s'il ne répond pas, le fichier du site suffit. */

const BASE = new URL('data/', document.baseURI)

export const DIRECT = import.meta.env.DEV
  ? '/wp-json/fdf/v1/public'
  : 'https://www.audax-club-parisien.com/wp-json/fdf/v1/public'

const FORMAT = 1

async function lireJSON(url, options) {
  const r = await fetch(url, options)
  if (!r.ok) throw new Error(`${url} : HTTP ${r.status}`)
  return r.json()
}

let referentiel = null

/** Le référentiel et le palmarès embarqués dans le site. */
export async function loadAll() {
  const [ref, pub] = await Promise.all([
    lireJSON(new URL('fleches.json', BASE)),
    lireJSON(new URL('palmares.json', BASE)),
  ])
  // le classeur du club écrit les villes sans accent ; les identifiants, eux, ne bougent pas
  const ACCENTS = { MONTBELIARD: 'Montbéliard', BRIANCON: 'Briançon', 'MONT ST MICHEL': 'Mont-Saint-Michel' }
  referentiel = ref.fleches.map((f) => ({ ...f, nom: ACCENTS[f.id] ?? f.nom }))
  return deplier(pub, referentiel)
}

/** Le palmarès à jour, tel que le club le publie ; null s'il est injoignable. */
export async function chargerDirect() {
  const stop = new AbortController()
  const minuterie = setTimeout(() => stop.abort(), 8000)
  try {
    const pub = await lireJSON(DIRECT, { signal: stop.signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
    if (!publicationValide(pub)) return null
    return deplier(pub, referentiel)
  } catch {
    return null
  } finally {
    clearTimeout(minuterie)
  }
}

/* La réponse vient d'un autre site : on n'affiche que ce qui a exactement la
   forme attendue. */
const CODE = /^[A-HJ-NP-Z]{2}-[0-9]{3}$/
const court = (v, n = 190) => v === undefined || (typeof v === 'string' && v.length <= n)
const entier = (v) => Number.isInteger(v) && v >= 0
function publicationValide(p) {
  if (p?.format !== FORMAT || !Array.isArray(p.fleches) || !Array.isArray(p.flechards) || !Array.isArray(p.clubs)) return false
  if (!p.flechards.length || p.fleches.length !== referentiel.length) return false
  if (!referentiel.every((f, i) => p.fleches[i] === f.id)) return false
  if (!Array.isArray(p.express) || !p.express.every((x) => CODE.test(x.c) && entier(x.annee) && (x.jours === null || entier(x.jours)))) return false
  if (!p.pionniers || !Object.values(p.pionniers).every((f) => Object.values(f ?? {}).every((x) => x === null || (CODE.test(x[0]) && entier(x[1]))))) return false
  if (!p.clubs.every((c) => typeof c.nom === 'string' && court(c.nom) && court(c.code) && entier(c.membres) && (c.nb === undefined || (entier(c.nb) && entier(c.km) && Array.isArray(c.saisons))))) return false
  return p.flechards.every(
    (x) =>
      CODE.test(x.c) &&
      (x.s === 'F' || x.s === 'H') &&
      Array.isArray(x.f) &&
      x.f.every((r) => r[0] >= 1954 && r[0] <= 2100 && Number.isInteger(r[0]) && referentiel[r[1]] && ['O', 'A', 'B'].includes(r[2])) &&
      (!x.i || Object.values(x.i).every((v) => court(v))),
  )
}

/** Fichier compact → tables utilisées par les vues. */
export function deplier(pub, ref) {
  const participants = []
  const homologations = []
  const saisons = new Map()
  const parFleche = ref.map(() => ({ total: 0, O: 0, A: 0, B: 0, participants: 0 }))

  for (const x of pub.flechards) {
    const i = x.i ?? {}
    const p = {
      id: x.c,
      code: x.c,
      anonyme: !x.i,
      nom: i.nom ?? x.c,
      prenom: i.prenom ?? '',
      sexe: x.s,
      club: i.club ?? '',
      fede: i.fede ?? '',
      dept: i.dept ?? '',
      pays: i.pays ?? '',
      tranche: i.tranche ?? '',
      nb: x.f.length,
      km: 0,
      dplus: 0,
      O: 0,
      A: 0,
      B: 0,
      premiereAnnee: Infinity,
      derniereAnnee: 0,
    }
    const dests = new Set()
    for (const [annee, n, formule] of x.f) {
      const f = ref[n]
      const km = f.hist.km
      const dplus = f.hist.dplus
      homologations.push({ pid: x.c, annee, dest: f.id, formule, km, dplus })
      p.km += km
      p.dplus += dplus
      p[formule] += 1
      if (!dests.has(f.id)) {
        dests.add(f.id)
        parFleche[n].participants += 1
      }
      parFleche[n].total += 1
      parFleche[n][formule] += 1
      if (annee < p.premiereAnnee) p.premiereAnnee = annee
      if (annee > p.derniereAnnee) p.derniereAnnee = annee
      let s = saisons.get(annee)
      if (!s) saisons.set(annee, (s = { annee, nb: 0, km: 0, O: 0, A: 0, B: 0, nouveaux: 0, F: new Set(), H: new Set() }))
      s.nb += 1
      s.km += km
      s[formule] += 1
      s[x.s].add(x.c)
    }
    p.dests = [...dests]
    p.distinctes = dests.size
    p.complete = dests.size >= ref.length
    if (saisons.has(p.premiereAnnee)) saisons.get(p.premiereAnnee).nouveaux += 1
    participants.push(p)
  }

  const annees = [...saisons.values()]
    .sort((a, b) => a.annee - b.annee)
    .map(({ F, H, ...s }) => ({ ...s, femmes: F.size, hommes: H.size, participants: F.size + H.size }))

  const byId = new Map(participants.map((p) => [p.id, p]))
  const clubs = pub.clubs.map((c) => ({
    nom: c.nom,
    code: c.code,
    participants: c.membres,
    masque: c.nb === undefined,
    nb: c.nb ?? null,
    km: c.km ?? null,
    O: c.O ?? null,
    A: c.A ?? null,
    B: c.B ?? null,
    saisons: (c.saisons ?? []).map(([annee, nb, km]) => ({ annee, nb: nb ?? null, km: km ?? null })),
  }))
  for (const [cle, rang] of [['km', 'rangKm'], ['nb', 'rangNb']]) {
    ;[...clubs].filter((c) => !c.masque).sort((a, b) => b[cle] - a[cle]).forEach((c, i) => {
      c[rang] = i + 1
    })
  }

  return {
    meta: {
      build: pub.maj,
      homologations: homologations.length,
      participants: participants.length,
      clubs: clubs.length,
      annees: [annees[0].annee, annees[annees.length - 1].annee],
      seuilClub: pub.seuil,
      identifies: participants.filter((p) => !p.anonyme).length,
    },
    fleches: ref.map((f, i) => ({ ...f, stats: parFleche[i] })),
    participants,
    homologations,
    clubs,
    stats: { annees },
    defis: {
      complete: participants.filter((p) => p.complete),
      express: (pub.express ?? []).filter((e) => byId.has(e.c)).map((e) => ({ ...e, p: byId.get(e.c) })),
      pionniers: pub.pionniers ?? {},
    },
  }
}

/** Nom affiché : « DUPONT Jeanne », un pseudonyme, ou le code du fléchard. */
export const nomComplet = (p) => (p ? `${p.nom} ${p.prenom}`.trim() : '')

export function norm(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

/** Index de recherche : code du fléchard, et nom ou club s'il les a rendus publics. */
export function buildIndex(participants) {
  const map = new Map()
  for (const p of participants) {
    map.set(p.id, norm(`${p.nom} ${p.prenom} ${p.club} ${p.code}`))
  }
  return map
}

/* Langue d'affichage des nombres : réglée par l'application au changement
   de langue (espace fine en français, virgule en anglais). */
let LOCALE = 'fr-FR'
export function setLocale(lang) {
  LOCALE = lang === 'en' ? 'en-GB' : 'fr-FR'
}

export function fmt(n) {
  if (n === null || n === undefined || n === '' || Number.isNaN(n)) return '—'
  return new Intl.NumberFormat(LOCALE).format(n)
}

export function fmtKm(n) {
  return n === null || n === undefined ? '—' : `${fmt(n)} km`
}

export function fmtDate(iso) {
  if (!iso || typeof iso !== 'string') return '—'
  const [y, m, d] = iso.split('-')
  if (!y) return '—'
  return m && d ? `${d}/${m}/${y}` : y
}

export const FORMULES = [
  { code: 'O', nom: 'Or', en: 'Gold' },
  { code: 'A', nom: 'Argent', en: 'Silver' },
  { code: 'B', nom: 'Bronze', en: 'Bronze' },
]

export const TRANCHES = [
  { code: 'a', nom: '65 ans et plus', en: '65 and over' },
  { code: 'b', nom: '50 à 65 ans', en: '50 to 65' },
  { code: 'c', nom: '35 à 50 ans', en: '35 to 50' },
  { code: 'd', nom: '20 à 35 ans', en: '20 to 35' },
  { code: 'e', nom: 'moins de 20 ans', en: 'under 20' },
]

/** Nom d'une formule dans la langue courante. */
export function nomFormule(code, lang) {
  const f = FORMULES.find((x) => x.code === code)
  return f ? (lang === 'en' ? f.en : f.nom) : null
}

/** Libellé d'une tranche d'âge dans la langue courante. */
export function nomTranche(code, lang) {
  const t = TRANCHES.find((x) => x.code === code)
  return t ? (lang === 'en' ? t.en : t.nom) : null
}

function cell(v) {
  const brut = v === null || v === undefined ? '' : String(v)
  // un texte qui commence par = + - @ serait exécuté par le tableur
  const s = typeof v === 'string' && /^[=+\-@\t\r]/.test(brut) ? `'${brut}` : brut
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function downloadCSV(filename, columns, rows) {
  const head = columns.map((c) => cell(c.label)).join(';')
  const body = rows.map((r) => columns.map((c) => cell(c.value(r))).join(';')).join('\r\n')
  const blob = new Blob(['\ufeff', head, '\r\n', body], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
