/*
   Publication du palmarès : base privée → version publique.

   C'est la SEULE porte de sortie des données personnelles. Tout ce que le
   site affiche passe par construirePublication() ; ce qui n'y est pas ajouté
   explicitement ne sort pas. Le module WordPress (wordpress/src/snippet.php,
   fdf_construire_publication) suit les mêmes règles, et `npm run test:wp`
   vérifie que les deux donnent le même résultat.

   Règles, tant qu'une personne n'a pas validé son consentement :
   - elle n'apparaît que sous son code (XX-000), tiré au hasard, sans lien
     avec son nom ;
   - on publie ses Flèches : saison, destination, formule. Et son sexe, sans
     lequel les palmarès féminin et masculin n'existent plus ;
   - on publie son club, celui de sa dernière Flèche, si au moins SEUIL_CLUB
     personnes sous code le partagent : seul de son club, on est reconnu ;
   - on ne publie ni fédération, ni département, ni pays, ni âge, ni
     date exacte, ni n° d'homologation : les brochures annuelles du club
     donnent le nom en face du numéro, donc le numéro vaut le nom ;
   - les chiffres d'un club de moins de SEUIL_CLUB fléchards sont masqués, et
     ceux d'une saison où moins de SEUIL_CLUB membres ont roulé aussi : une
     ligne « 1 fléchard, 910 km » se recoupe avec un code.
*/

export const FORMAT_BASE = 'fdf-base-1'
export const FORMAT_PUBLIC = 1
export const SEUIL_CLUB = 3
export const MOTIF_CODE = /^[A-HJ-NP-Z]{2}-[0-9]{3}$/

const SANS_CLUB = '(sans club)'
const FORMULES = ['O', 'A', 'B']

const datePrecise = (r) => Boolean(r.date) && !r.date.endsWith('-01-01')
const cleDate = (r) => `${r.date || `${r.saison}-12-31`}|${String(r.num ?? 0).padStart(6, '0')}`
const jours = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)

function plus12Mois(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  const fin = new Date(Date.UTC(y + 1, m - 1, d))
  if (fin.getUTCMonth() !== m - 1) fin.setUTCDate(0) // 29 février → 28
  return fin.toISOString().slice(0, 10)
}

/** Tout ou rien : l'identité de qui a donné son accord, null sinon. */
export function identitePublique(p, licence, c) {
  if (!c || c.statut !== 'valide') return null
  const i = { nom: p.nom, prenom: p.prenom }
  if (licence.club) {
    i.club = licence.club
    if (licence.fede) i.fede = licence.fede
  }
  if (p.dept) i.dept = p.dept
  if (p.pays) i.pays = p.pays
  return i
}

/* La Complète express : les 20 Flèches en 12 mois au plus. Dates connues →
   fenêtre glissante ; éditions anciennes (année seule) → un même millésime. */
function express(rides, total) {
  if (new Set(rides.map((r) => r.fleche)).size < total) return null
  const datees = rides.filter(datePrecise).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  let best = null
  for (let i = 0; i < datees.length; i++) {
    const debut = datees[i].date
    const limite = plus12Mois(debut)
    const vues = new Set()
    for (let j = i; j < datees.length && datees[j].date < limite; j++) {
      vues.add(datees[j].fleche)
      if (vues.size === total) {
        const fin = datees[j].date
        if (!best || jours(debut, fin) < best.jours) best = { annee: Number(fin.slice(0, 4)), jours: jours(debut, fin) }
        break
      }
    }
  }
  if (best) return best
  const parSaison = new Map()
  for (const r of rides) {
    if (!parSaison.has(r.saison)) parSaison.set(r.saison, new Set())
    parSaison.get(r.saison).add(r.fleche)
  }
  const saison = [...parSaison].filter(([, s]) => s.size >= total).map(([a]) => a).sort((a, b) => a - b)[0]
  return saison ? { annee: saison, jours: null } : null
}

/**
 * @param base           { format, maj, flechards: [...], homologations: [...] }
 * @param fleches        [{ id, km }] : identifiants et km de référence, dans l'ordre d'affichage
 * @param consentements  Map ou objet code → { statut }
 */
export function construirePublication(base, fleches, consentements = {}) {
  const consent = consentements instanceof Map ? consentements : new Map(Object.entries(consentements))
  const rang = new Map(fleches.map((f, i) => [f.id, i]))
  const kmDe = new Map(fleches.map((f) => [f.id, f.km]))
  const rides = new Map(base.flechards.map((p) => [p.code, []]))
  for (const h of base.homologations) if (rang.has(h.fleche)) rides.get(h.code)?.push(h)

  /* fléchards, triés par code : l'ordre du classeur (alphabétique) suffirait
     à retrouver les noms */
  const flechards = []
  const laureats = []
  const clubDe = new Map() // code → club, pour les personnes sous code
  for (const p of [...base.flechards].sort((a, b) => (a.code < b.code ? -1 : 1))) {
    if (!MOTIF_CODE.test(p.code)) throw new Error(`Code fléchard invalide : ${p.code}`)
    const mes = rides.get(p.code)
    if (!mes.length) continue
    const dernier = mes.filter((r) => r.club).reduce((m, r) => (!m || cleDate(r) > cleDate(m) ? r : m), null)
    const ligne = {
      c: p.code,
      s: p.sexe === 'F' ? 'F' : 'H',
      f: mes
        .map((r) => [r.saison, rang.get(r.fleche), FORMULES.includes(r.formule) ? r.formule : 'B'])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0)),
    }
    const i = identitePublique(p, { club: dernier?.club ?? '', fede: dernier?.fede ?? '' }, consent.get(p.code))
    if (i) ligne.i = i
    else if (dernier) clubDe.set(p.code, dernier.club)
    flechards.push(ligne)
    const e = express(mes, fleches.length)
    if (e) laureats.push({ c: p.code, ...e })
  }
  laureats.sort((a, b) => a.annee - b.annee || (a.c < b.c ? -1 : 1))

  /* pionniers : premier lauréat de chaque duo Flèche × formule, par date de
     réalisation puis n° d'homologation. Seule la saison est publiée. */
  const pionniers = {}
  const premier = new Map()
  for (const [code, mes] of rides) {
    for (const r of mes) {
      if (!FORMULES.includes(r.formule)) continue
      const k = `${r.fleche}|${r.formule}`
      const cle = `${r.date || `${r.saison}-12-31`}|${r.num == null ? '9999999' : String(r.num).padStart(7, '0')}|${code}`
      const cur = premier.get(k)
      if (!cur || cle < cur.cle) premier.set(k, { cle, code, saison: r.saison })
    }
  }
  for (const f of fleches) {
    pionniers[f.id] = {}
    for (const fo of FORMULES) {
      const p = premier.get(`${f.id}|${fo}`)
      pionniers[f.id][fo] = p ? [p.code, p.saison] : null
    }
  }

  /* clubs : agrégats seulement, chiffres masqués sous le seuil */
  const agr = new Map()
  for (const [code, mes] of rides) {
    for (const r of mes) {
      const nom = r.club || SANS_CLUB
      let a = agr.get(nom)
      if (!a) agr.set(nom, (a = { nom, code: '', membres: new Set(), nb: 0, km: 0, O: 0, A: 0, B: 0, saisons: new Map() }))
      if (r.clubCode && (!a.code || r.clubCode < a.code)) a.code = r.clubCode
      const km = kmDe.get(r.fleche) || 0
      a.membres.add(code)
      a.nb += 1
      a.km += km
      a[FORMULES.includes(r.formule) ? r.formule : 'B'] += 1
      let s = a.saisons.get(r.saison)
      if (!s) a.saisons.set(r.saison, (s = { nb: 0, km: 0, membres: new Set() }))
      s.nb += 1
      s.km += km
      s.membres.add(code)
    }
  }
  const clubs = [...agr.values()]
    .sort((a, b) => (a.nom < b.nom ? -1 : a.nom > b.nom ? 1 : 0))
    .map((a) => {
      const ligne = { nom: a.nom, code: a.code, membres: a.membres.size }
      if (a.membres.size < SEUIL_CLUB) return ligne
      const saisons = [...a.saisons].sort((x, y) => x[0] - y[0]).map(([an, s]) => ({ an, ...s, masque: s.membres.size < SEUIL_CLUB }))
      /* une seule saison masquée se retrouverait par soustraction : on masque
         aussi la plus petite des autres */
      if (saisons.filter((s) => s.masque).length === 1) {
        const voisine = saisons.filter((s) => !s.masque).sort((x, y) => x.nb - y.nb || x.an - y.an)[0]
        if (voisine) voisine.masque = true
      }
      return {
        ...ligne,
        nb: a.nb,
        km: a.km,
        O: a.O,
        A: a.A,
        B: a.B,
        saisons: saisons.map((s) => (s.masque ? [s.an] : [s.an, s.nb, s.km])),
      }
    })

  /* club des personnes sous code : son rang dans la liste des clubs */
  const sousCode = new Map()
  for (const nom of clubDe.values()) sousCode.set(nom, (sousCode.get(nom) ?? 0) + 1)
  const rangClub = new Map(clubs.map((c, n) => [c.nom, n]))
  for (const ligne of flechards) {
    const nom = clubDe.get(ligne.c)
    if (nom && sousCode.get(nom) >= SEUIL_CLUB) ligne.k = rangClub.get(nom)
  }

  return {
    format: FORMAT_PUBLIC,
    maj: base.maj,
    seuil: SEUIL_CLUB,
    fleches: fleches.map((f) => f.id),
    flechards,
    pionniers,
    express: laureats,
    clubs,
  }
}

/* Dernier contrôle avant d'écrire quoi que ce soit dans public/ : la
   publication ne doit contenir aucun des champs interdits, et les seuls noms
   admis sont ceux des consentements validés. */
export function verifierPublication(pub, base, consentements = {}) {
  const erreurs = []
  const consent = consentements instanceof Map ? consentements : new Map(Object.entries(consentements))
  const racine = new Set(['format', 'maj', 'seuil', 'fleches', 'flechards', 'pionniers', 'express', 'clubs'])
  for (const k of Object.keys(pub)) if (!racine.has(k)) erreurs.push(`champ inattendu : ${k}`)
  const sousCode = new Map()
  for (const p of pub.flechards) if ('k' in p) sousCode.set(p.k, (sousCode.get(p.k) ?? 0) + 1)
  for (const [k, n] of sousCode) if (!pub.clubs[k] || n < pub.seuil) erreurs.push(`club ${k} affiché pour ${n} personne(s) sous code`)
  for (const p of pub.flechards) {
    for (const k of Object.keys(p)) if (!['c', 's', 'f', 'i', 'k'].includes(k)) erreurs.push(`${p.c} : champ inattendu ${k}`)
    if (!MOTIF_CODE.test(p.c)) erreurs.push(`code invalide ${p.c}`)
    if (p.i && consent.get(p.c)?.statut !== 'valide') erreurs.push(`${p.c} : identité publiée sans consentement`)
    for (const r of p.f) if (r.length !== 3) erreurs.push(`${p.c} : ligne de palmarès trop détaillée`)
  }
  for (const c of pub.clubs) if (c.membres < pub.seuil && 'nb' in c) erreurs.push(`club sous le seuil : ${c.nom}`)
  const sansConsent = JSON.stringify({ ...pub, clubs: [], flechards: pub.flechards.map(({ i: _i, ...p }) => p) })
  const mots = new Set(sansConsent.match(/"[^"]*"/g))
  for (const p of base.flechards) if (p.nom.length > 2 && mots.has(JSON.stringify(p.nom))) {
    if (!pub.fleches.includes(p.nom)) erreurs.push('un nom de famille figure dans la publication')
  }
  return erreurs
}
