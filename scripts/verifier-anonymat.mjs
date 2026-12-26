/*
   Vérifie que rien de ce qui part en ligne ne contient un nom de fléchard.

   Compare tous les fichiers de dist/ (ou d'un dossier donné) à la liste des
   personnes de prive/base-fleches.json : couples « NOM Prénom » dans les deux
   sens, et champs qui n'ont rien à faire dans une version publique.
   Sans la base privée (GitHub Actions), seuls les champs sont contrôlés.
*/
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, extname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..')
const CIBLES = process.argv.slice(2).length ? process.argv.slice(2) : ['dist']
const TEXTE = new Set(['.json', '.js', '.html', '.css', '.txt', '.svg', '.xml', '.geojson', '.md'])
/* Dirigeants, responsables et auteurs cités sur les pages officielles du club.
   La liste reste privée : elle dirait sinon lesquels ont roulé une Flèche. */
const fAdmis = join(RACINE, 'prive', 'noms-admis.json')
const ADMIS = existsSync(fAdmis) ? JSON.parse(readFileSync(fAdmis, 'utf8')) : []

const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9@.]+/g, ' ')
const fichiers = []
const parcourir = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f)
    if (statSync(p).isDirectory()) parcourir(p)
    else if (TEXTE.has(extname(f))) fichiers.push(p)
  }
}
CIBLES.forEach((c) => parcourir(join(RACINE, c)))

const erreurs = []
const fBase = join(RACINE, 'prive', 'base-fleches.json')
const admis = new Set(ADMIS.map(norm))
const personnes = existsSync(fBase)
  ? [...new Set(JSON.parse(readFileSync(fBase, 'utf8')).flechards.flatMap((p) => [norm(`${p.nom} ${p.prenom}`), norm(`${p.prenom} ${p.nom}`)]))]
      .map((x) => x.trim())
      .filter((x) => x.length > 7 && !admis.has(x))
  : []

for (const f of fichiers) {
  const brut = readFileSync(f, 'utf8')
  const nom = relative(RACINE, f)
  if (extname(f) === '.json' && /palmares/.test(f)) {
    for (const champ of ['"nom_famille"', '"prenom"', '"naissance"', '"dept"', '"date"', '"num"', '"email"', '"tel"']) {
      if (brut.includes(`${champ}:`)) erreurs.push(`${nom} : champ ${champ}`)
    }
  }
  const t = ` ${norm(brut)} `
  for (const p of personnes) if (t.includes(` ${p} `)) erreurs.push(`${nom} : le nom d'un fléchard (${p.length} caractères, commence par ${p.slice(0, 2)}…)`)
}
if (erreurs.length) {
  console.error(`Anonymat : ${erreurs.length} problème(s)\n${[...new Set(erreurs)].slice(0, 40).join('\n')}`)
  process.exit(1)
}
console.log(`Anonymat : ${fichiers.length} fichiers vérifiés${personnes.length ? ` contre ${personnes.length / 2} personnes` : ' (sans la base privée)'}, rien à signaler.`)
