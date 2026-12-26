/*
   Essai du module WordPress dans un WordPress jetable (npm run test:wp).

   Vérifie que la publication faite par le PHP est identique à celle de
   scripts/publication.mjs, que rien de privé ne sort sans compte ni lien, et
   que le parcours de consentement se comporte comme prévu.

   Par défaut sur un fléchard sur quarante, plus une partie de ceux qui ont fini
   les vingt Flèches. « npm run test:wp -- --complet » prend la base entière (6 minutes :
   PHP tourne ici dans Node, un vrai serveur met quelques secondes).
*/
import { spawn, execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MOTIF_CODE, construirePublication } from './publication.mjs'

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..')
const PORT = Number(process.env.FDF_TEST_PORT) || 9417 // réglable si un autre essai tourne déjà
const URL_WP = `http://127.0.0.1:${PORT}`
const API = `${URL_WP}/wp-json/fdf/v1/`
const lire = (...f) => JSON.parse(readFileSync(join(RACINE, ...f), 'utf8'))
const base = lire('prive', 'base-fleches.json')
if (!process.argv.includes('--complet')) {
  const dests = new Map()
  for (const h of base.homologations) dests.set(h.code, (dests.get(h.code) ?? new Set()).add(h.fleche))
  const complets = base.flechards.filter((p) => dests.get(p.code)?.size === 20)
  const gardes = new Set([...base.flechards.filter((_, i) => i % 40 === 0), ...complets.filter((_, i) => i % 12 === 0)].map((p) => p.code))
  base.flechards = base.flechards.filter((p) => gardes.has(p.code))
  base.homologations = base.homologations.filter((h) => gardes.has(h.code))
}
const refs = lire('public', 'data', 'fleches.json').fleches.map((f) => ({ id: f.id, km: f.hist.km }))

let ratés = 0
const verifier = (nom, ok, detail = '') => {
  if (!ok) ratés += 1
  console.log(`${ok ? '  ok   ' : '  ÉCHEC'} ${nom}${ok || !detail ? '' : `\n         ${detail}`}`)
}

const serveur = spawn(process.execPath, [join(RACINE, 'scripts', 'wp-local.mjs')], {
  env: { ...process.env, FDF_WP_PORT: String(PORT), FDF_WP_BASE: 'memoire' },
  stdio: 'ignore',
})
const arreter = () => {
  try {
    if (process.platform === 'win32') execSync(`taskkill /pid ${serveur.pid} /t /f`, { stdio: 'ignore' })
    else serveur.kill()
  } catch { /* déjà arrêté */ }
}

const ANONYME = 'playground_auto_login_already_happened=1'
let cookies = ''
let nonce = ''
async function appel(methode, chemin, corps, { anonyme = false, sansNonce = false } = {}) {
  const r = await fetch(API + chemin, {
    signal: AbortSignal.timeout(120000),
    method: methode,
    headers: {
      'Content-Type': 'application/json',
      Cookie: anonyme ? ANONYME : cookies,
      ...(anonyme || sansNonce ? {} : { 'X-WP-Nonce': nonce }),
    },
    body: corps ? JSON.stringify(corps) : undefined,
  })
  const texte = await r.text()
  let json = null
  try { json = JSON.parse(texte) } catch { /* réponse vide ou HTML */ }
  return { status: r.status, json, texte, entetes: r.headers }
}
const publique = async () => (await appel('GET', 'public', null, { anonyme: true })).json

/* Compare deux publications et montre le premier écart. */
function ecart(a, b, chemin = '') {
  if (JSON.stringify(a) === JSON.stringify(b)) return ''
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const e = ecart(a[k], b[k], `${chemin}.${k}`)
      if (e) return e
    }
    return `${chemin} : ordre des champs ${Object.keys(a)} / ${Object.keys(b)}`
  }
  return `${chemin} : ${JSON.stringify(a)} au lieu de ${JSON.stringify(b)}`
}

async function main() {
  process.stdout.write('Démarrage de WordPress…')
  const fin = Date.now() + 180000
  for (;;) {
    if (serveur.exitCode !== null) throw new Error('WordPress ne démarre pas')
    try {
      const r = await fetch(`${API}public`, { headers: { Cookie: ANONYME } })
      if (r.status === 404) break
    } catch { /* pas encore prêt */ }
    if (Date.now() > fin) throw new Error('WordPress ne répond pas')
    await new Promise((r) => setTimeout(r, 1000))
  }
  console.log(' prêt.')
  const co = await fetch(`${URL_WP}/`, { redirect: 'manual' })
  cookies = co.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
  nonce = await (await fetch(`${URL_WP}/wp-admin/admin-ajax.php?action=rest-nonce`, { headers: { Cookie: cookies } })).text()

  console.log('\nAccès')
  for (const [m, c] of [['POST', 'liste'], ['POST', 'fiche'], ['POST', 'flechard'], ['POST', 'homologation'], ['POST', 'homologation-supprimer'], ['POST', 'flechard-supprimer'], ['POST', 'importer'], ['POST', 'sauvegarde'], ['POST', 'journal'], ['POST', 'dossier'], ['POST', 'envoyer']]) {
    const a = await appel(m, `admin/${c}`, m === 'POST' ? {} : null, { anonyme: true })
    const b = await appel(m, `admin/${c}`, m === 'POST' ? {} : null, { sansNonce: true })
    verifier(`admin/${c.split('?')[0]} refusé sans compte, et sans jeton anti-CSRF`, a.status === 401 && b.status === 401, `${a.status} ${b.status}`)
  }

  console.log('\nImport')
  await appel('POST', 'admin/importer', { etape: 'debut' })
  const t0 = Date.now()
  for (let i = 0; i < base.flechards.length; i += 500) {
    const r = await appel('POST', 'admin/importer', { etape: 'lot', flechards: base.flechards.slice(i, i + 500) })
    if (r.status !== 200) throw new Error(r.texte)
  }
  for (let i = 0; i < base.homologations.length; i += 500) {
    const r = await appel('POST', 'admin/importer', { etape: 'lot', homologations: base.homologations.slice(i, i + 500) })
    if (r.status !== 200) throw new Error(r.texte)
  }
  const faux = await appel('POST', 'admin/importer', { etape: 'fin', nbFlechards: 1, nbHomologations: 1 })
  verifier('un import incomplet ne remplace rien', faux.status === 400 && (await publique()).code === 'fdf_vide')
  const ok = await appel('POST', 'admin/importer', { etape: 'fin', nbFlechards: base.flechards.length, nbHomologations: base.homologations.length })
  verifier(`base importée (${base.flechards.length} fléchards, ${base.homologations.length} homologations, ${Math.round((Date.now() - t0) / 1000)} s)`, ok.status === 200, ok.texte)

  console.log('\nPublication')
  const attendu = (b, c) => JSON.parse(JSON.stringify({ ...construirePublication(b, refs, c), maj: null }))
  const recu = async () => ({ ...(await publique()), maj: null })
  verifier('sans consentement : identique à celle du site', !ecart(await recu(), attendu(base, {})), ecart(await recu(), attendu(base, {})))
  const rep = await appel('GET', 'public', null, { anonyme: true })
  verifier('en-têtes : cache de 5 minutes, lisible par le site GitHub', rep.entetes.get('cache-control') === 'public, max-age=300' && rep.entetes.get('access-control-allow-origin') === '*', `${rep.entetes.get('cache-control')} ${rep.entetes.get('access-control-allow-origin')}`)

  const avec = base.flechards.filter((p) => base.homologations.some((h) => h.code === p.code && h.club && h.fede) && p.dept && p.pays).slice(0, 4).map((p) => p.code)
  const consent = {}
  for (const code of avec.slice(0, 3)) consent[code] = (await appel('POST', 'admin/dossier', { code, statut: 'valide' })).json.dossier
  verifier('avec trois accords : identique', !ecart(await recu(), attendu(base, consent)), ecart(await recu(), attendu(base, consent)))
  const identifies = (await publique()).flechards.filter((p) => p.i)
  verifier('seules ces trois personnes sont identifiées', identifies.length === 3)
  verifier('un accord montre nom, prénom, club, département et pays, rien d’autre', identifies.every((p) => Object.keys(p.i).join() === 'nom,prenom,club,fede,dept,pays'), JSON.stringify(identifies.map((p) => Object.keys(p.i))))
  verifier('aucune trace de l’âge', !/tranche|naissance|"age"/.test(JSON.stringify(await publique()) + (await appel('POST', 'admin/fiche', { code: avec[0] })).texte))

  const parClub = Object.values((await publique()).flechards.reduce((m, p) => (p.k === undefined ? m : { ...m, [p.k]: (m[p.k] ?? 0) + 1 }), {}))
  verifier('club affiché sous un code : jamais moins de trois personnes', parClub.length > 0 && Math.min(...parClub) >= 3, JSON.stringify(parClub))

  const retrait = await appel('POST', 'admin/dossier', { code: avec[0], statut: 'refuse' })
  const neuf = retrait.json.dossier.code
  const apres = await publique()
  verifier('accord retiré : le nom disparaît et le code change', MOTIF_CODE.test(neuf) && neuf !== avec[0] && !apres.flechards.some((p) => p.c === avec[0]) && !apres.flechards.find((p) => p.c === neuf).i)

  console.log('\nSaisie du palmarès')
  const cree = await appel('POST', 'admin/flechard', { nom: 'essai', prenom: 'Camille', sexe: 'F', pays: 'france', dept: '75' })
  const code = cree.json.flechard?.code
  verifier('fléchard ajouté avec un code neuf', MOTIF_CODE.test(code ?? '') && cree.json.flechard.nom === 'ESSAI')
  verifier('homonyme signalé', (await appel('POST', 'admin/flechard', { nom: 'Essai', prenom: 'Camille' })).status === 409)
  const ligne = { code, saison: 1962, fleche: 'NICE', formule: 'A', num: 12, club: 'Club d’essai' }
  const h = await appel('POST', 'admin/homologation', ligne)
  verifier('homologation de 1962 ajoutée', h.status === 200 && h.json.homologations.length === 1, h.texte)
  const vu = (await publique()).flechards.find((p) => p.c === code)
  verifier('elle est publiée aussitôt, sous le code', JSON.stringify(vu) === JSON.stringify({ c: code, s: 'F', f: [[1962, refs.findIndex((f) => f.id === 'NICE'), 'A']] }), JSON.stringify(vu))
  verifier('doublon signalé', (await appel('POST', 'admin/homologation', ligne)).status === 409)
  for (const [nom, mauvais] of [['saison 1950', { saison: 1950 }], ['Flèche inconnue', { fleche: 'TOKYO' }], ['formule X', { formule: 'X' }], ['30 février', { date: '1962-02-30' }], ['numéro négatif', { num: -4 }]]) {
    verifier(`refusé : ${nom}`, (await appel('POST', 'admin/homologation', { ...ligne, num: 13, forcer: true, ...mauvais })).status === 400)
  }
  const id = h.json.homologations[0].id
  const corr = await appel('POST', 'admin/homologation', { ...ligne, id, formule: 'O' })
  verifier('corrigée en Or', corr.json.homologations[0].formule === 'O')
  const sup = await appel('POST', 'admin/homologation-supprimer', { id })
  verifier('supprimée, et rendue au panneau pour pouvoir annuler', sup.json.homologations.length === 0 && sup.json.supprimee.num === 12)
  verifier('effacement refusé sans recopier le code', (await appel('POST', 'admin/flechard-supprimer', { code })).status === 400)
  verifier('fiche effacée', (await appel('POST', 'admin/flechard-supprimer', { code, confirmation: code })).status === 200 && (await appel('POST', 'admin/fiche', { code })).status === 404)

  console.log('\nConsentement par mail')
  const cible = avec[3]
  await appel('POST', 'admin/dossier', { code: cible, email: 'essai@example.org' })
  const envoi = await appel('POST', 'admin/envoyer', { codes: [cible] })
  verifier('mail envoyé', envoi.json.resultats[0].ok, envoi.texte)
  const boite = await (await fetch(`${URL_WP}/boite/`, { headers: { Cookie: cookies } })).text()
  const t = /#t=([A-Za-z0-9_-]{43})/.exec(boite)?.[1]
  verifier('le lien du mail contient un jeton', Boolean(t))
  verifier('le mail ne donne pas le code de la personne', !boite.includes(cible))
  verifier('le jeton ne figure pas dans les réponses du panneau', !(await appel('POST', 'admin/liste')).texte.includes(t))
  const moi = (chemin, corps) => appel('POST', `moi/${chemin}`, { t, email: 'essai@example.org', ...corps }, { anonyme: true })
  verifier('jeton inconnu refusé', (await moi('lire', { t: 'x'.repeat(43) })).status === 404)
  const mauvaise = await moi('lire', { email: 'autre@example.org' })
  verifier('mauvaise adresse : refus, sans le nom', mauvaise.status === 403 && !mauvaise.texte.includes(base.flechards.find((p) => p.code === cible).nom))
  verifier('choix refusé avant « c’est bien moi »', (await moi('choix', { decision: 'valide' })).status === 403)
  const avant = await moi('lire')
  verifier('bonne adresse : la personne voit son nom', avant.json.ident?.nom === base.flechards.find((p) => p.code === cible).nom)
  verifier('avant « c’est bien moi » : ni code, ni âge, ni département', !avant.texte.includes(cible) && Object.keys(avant.json.ident).join() === 'nom,prenom,club', avant.texte.slice(0, 200))
  verifier('réponses privées jamais mises en cache', /no-store/.test(avant.entetes.get('cache-control')) && avant.entetes.get('x-accel-expires') === '0')
  const confirme = await moi('confirmer', { moi: true })
  verifier('aucune réponse d’avance', confirme.json.statut === 'attente')
  verifier('la page annonce le club comme le palmarès le montre', confirme.json.ident.clubSousCode === ((await publique()).flechards.find((p) => p.c === cible).k !== undefined))
  for (let i = 0; i < 31; i++) await moi('lire', { t: String(i).padStart(43, 'z') })
  verifier('trop de jetons inconnus : bloqué', (await moi('lire', { t: 'y'.repeat(43) })).status === 429)
  verifier('un vrai lien marche encore derrière la même adresse', (await moi('lire')).status === 200)
  verifier('réponse inconnue refusée', (await moi('choix', { decision: 'pseudo' })).status === 400)
  verifier('accord enregistré et publié', (await moi('choix', { decision: 'valide' })).json.statut === 'valide' && Boolean((await publique()).flechards.find((p) => p.c === cible).i?.nom))
  const refus = await moi('choix', { decision: 'refuse' })
  verifier('refus : plus de nom, et un code neuf', refus.json.statut === 'refuse' && refus.json.code !== cible && !(await publique()).flechards.some((p) => p.c === cible))
  for (let i = 0; i < 5; i++) await moi('lire', { email: `faux${i}@example.org` })
  // 404 si le lien est inconnu, 429 si trop de jetons inconnus ont déjà été essayés
  verifier('après 5 adresses fausses, le lien ne marche plus', [404, 429].includes((await moi('lire')).status))

  const page = await fetch(`${URL_WP}/mon-consentement/`, { headers: { Cookie: ANONYME } })
  const csp = page.headers.get('content-security-policy') || ''
  verifier('page privée : aucun autre site, pas d’indexation, pas de cache', /default-src 'self'/.test(csp) && /noindex/.test(page.headers.get('x-robots-tag')) && page.headers.get('referrer-policy') === 'no-referrer' && /no-cache|no-store/.test(page.headers.get('cache-control')), csp)
  const panneau = await (await fetch(`${URL_WP}/panneau/`, { headers: { Cookie: ANONYME } })).text()
  verifier('panneau vide pour un visiteur', !panneau.includes('id="fdf-panneau"') && !/"nonce":/.test(panneau))

  const sauvegarde = await appel('POST', 'admin/sauvegarde')
  verifier('sauvegarde complète', sauvegarde.json.flechards.length === base.flechards.length && sauvegarde.json.homologations.length === base.homologations.length && !sauvegarde.texte.includes('token'))
}

try {
  await main()
  console.log(ratés ? `\n${ratés} vérification(s) en échec` : '\nTout est bon.')
} catch (e) {
  ratés += 1
  console.error(`\nArrêt : ${e.message}`)
} finally {
  arreter()
  process.exit(ratés ? 1 : 0)
}
