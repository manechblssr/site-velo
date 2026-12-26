/*
   Fabrique les données publiques du site à partir de l'export privé.

     node scripts/publier.mjs                     base privée + public/data/
     node scripts/publier.mjs --renouveler KR-482 donne un nouveau code (à faire
                                                  si quelqu'un retire son accord)
     node scripts/publier.mjs --base prive/fleches-sauvegarde-2026-12-26.json
                                                  part d'une sauvegarde du panneau
                                                  au lieu du classeur

   Entrée  : prive/donnees/*.json (scripts/build_data.py)
   Sorties : prive/codes.json     code attribué à chaque personne, stable d'une
                                  génération à l'autre
             prive/base-fleches.json   base complète, à importer dans WordPress
             public/data/palmares.json, fleches.json   ce que le site publie

   Le fichier public est toujours entièrement anonyme : les noms des personnes
   qui ont donné leur accord viennent en direct de WordPress, pour qu'un retrait
   d'accord prenne effet tout de suite.
*/
import { randomInt, createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FORMAT_BASE, MOTIF_CODE, construirePublication, verifierPublication } from './publication.mjs'

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..')
const PRIVE = join(RACINE, 'prive')
const PUBLIC = join(RACINE, 'public', 'data')
const lire = (f) => JSON.parse(readFileSync(f, 'utf8'))

/* Sans I ni O (confondus avec 1 et 0), et sans les paires qui se lisent mal. */
const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const EXCLUES = new Set(['AH', 'BZ', 'CC', 'CT', 'FN', 'HH', 'KK', 'KZ', 'LV', 'NS', 'PD', 'PQ', 'PT', 'SA', 'SD', 'SS', 'TG', 'WC', 'WW', 'ZB'])
export function nouveauCode(pris) {
  for (;;) {
    const l = LETTRES[randomInt(LETTRES.length)] + LETTRES[randomInt(LETTRES.length)]
    const code = `${l}-${String(randomInt(100, 1000))}`
    if (!EXCLUES.has(l) && !pris.has(code)) {
      pris.add(code)
      return code
    }
  }
}

/** Écrit public/data/palmares.json, après un dernier contrôle d'anonymat. */
function publier(base, fleches) {
  /* km de référence du journal (onglet Parcours) : ceux des palmarès, qui
     diffèrent du km 2026 des nouveaux parcours */
  const pub = construirePublication(base, fleches.map((f) => ({ id: f.id, km: f.hist.km })))
  const erreurs = verifierPublication(pub, base)
  if (erreurs.length) throw new Error(`Publication refusée :\n${[...new Set(erreurs)].join('\n')}`)
  mkdirSync(PUBLIC, { recursive: true })
  writeFileSync(join(PUBLIC, 'palmares.json'), JSON.stringify(pub))
  const ko = Math.round(JSON.stringify(pub).length / 1024)
  console.log(`Publié      : palmares.json ${ko} Ko, ${pub.flechards.length} fléchards, tous anonymes, ${pub.flechards.filter((p) => 'k' in p).length} avec leur club, ${pub.clubs.filter((c) => c.nb == null).length} clubs sous le seuil de ${pub.seuil}`)
}

function main() {
  const src = (f) => lire(join(PRIVE, 'donnees', `${f}.json`))
  const b = process.argv.indexOf('--base')
  if (b > 0) {
    const base = lire(process.argv[b + 1])
    if (base.format !== FORMAT_BASE) throw new Error('Ce fichier n’est pas une sauvegarde du panneau')
    return publier(base, lire(join(PUBLIC, 'fleches.json')).fleches)
  }
  const { meta, rows: participants } = src('participants')
  const { rows: homologations } = src('homologations')
  const { fleches } = src('fleches')

  const fCodes = join(PRIVE, 'codes.json')
  const codes = existsSync(fCodes) ? lire(fCodes) : {}
  const pris = new Set(Object.values(codes))
  const i = process.argv.indexOf('--renouveler')
  if (i > 0) {
    const ancien = process.argv[i + 1]
    const cle = Object.keys(codes).find((k) => codes[k] === ancien)
    if (!cle) throw new Error(`Code inconnu : ${ancien}`)
    codes[cle] = nouveauCode(pris)
    console.log(`${ancien} devient ${codes[cle]}`)
  }

  const ALIAS = { 'LE MONT SAINT MICHEL': 'MONT ST MICHEL', 'MONT SAINT MICHEL': 'MONT ST MICHEL' }
  const ids = new Set(fleches.map((f) => f.id))
  const parId = new Map()
  const flechards = participants.map((p) => {
    // empreinte de l'identité : codes.json seul ne permet pas de lire un nom
    const cle = createHash('sha256').update(`${p.nom.toUpperCase()}|${p.prenom}|${p.naissance}`).digest('hex').slice(0, 24)
    codes[cle] ??= nouveauCode(pris)
    parId.set(p.id, codes[cle])
    return {
      code: codes[cle], nom: p.nom, prenom: p.prenom, sexe: p.sexe === 'F' ? 'F' : 'H',
      dept: p.dept === '?' ? '' : p.dept, pays: p.pays,
    }
  })
  const base = {
    format: FORMAT_BASE,
    maj: meta.build,
    flechards: flechards.sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr')),
    homologations: homologations.map((h) => ({
      code: parId.get(h.pid), saison: h.annee, fleche: ids.has(h.dest) ? h.dest : ALIAS[h.dest], formule: h.formule,
      date: h.date || null, num: h.num ?? null, club: h.club, clubCode: h.code, fede: h.fede,
      med: h.med === '1' || h.med === '2' ? 1 : 0, grp: h.grp ? 1 : 0,
    })),
  }
  const perdues = base.homologations.filter((h) => !ids.has(h.fleche)).length
  if (perdues) throw new Error(`${perdues} homologations sans Flèche reconnue`)
  if (!flechards.every((p) => MOTIF_CODE.test(p.code))) throw new Error('code hors format')

  writeFileSync(fCodes, JSON.stringify(codes))
  writeFileSync(join(PRIVE, 'base-fleches.json'), JSON.stringify(base))
  mkdirSync(PUBLIC, { recursive: true })
  writeFileSync(join(PUBLIC, 'fleches.json'), JSON.stringify({
    fleches: fleches.map(({ stats: _s, palmares: _p, ...f }) => f),
  }))
  console.log(`Base privée : ${base.flechards.length} fléchards, ${base.homologations.length} homologations (prive/base-fleches.json)`)
  publier(base, fleches)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()
