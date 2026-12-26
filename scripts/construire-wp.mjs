/*
   Assemble la partie WordPress à partir de wordpress/src/.

     npm run wp:construire

   Produit :
     wordpress/fleches-consentements.php     extrait à coller dans « Code Snippets »
     wordpress/page-panneau.html             code à coller dans la page du panneau
     wordpress/page-mon-consentement.html    code à coller dans la page privée
     wordpress/local/mu-plugins/             les mêmes, pour le WordPress local (npm run wp)
*/
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..')
const WP = join(RACINE, 'wordpress')
const lire = (nom) => readFileSync(join(WP, 'src', nom), 'utf8').replaceAll('\r\n', '\n')
const ecrire = (nom, texte) => writeFileSync(join(WP, nom), texte)

/* Référentiel : id, nom et km de référence des 20 Flèches, comme sur le site. */
const { fleches } = JSON.parse(readFileSync(join(RACINE, 'public', 'data', 'fleches.json'), 'utf8'))
const php = (s) => `'${String(s).replace(/[\\']/g, '\\$&')}'`
const FLECHES_PHP = `[\n${fleches.map((f) => `\t${php(f.id)} => [${php(f.nom)}, ${f.hist.km}],`).join('\n')}\n]`
const FLECHES_JS = JSON.stringify(fleches.map((f) => [f.id, f.nom]))

/* Chaque page n'emporte que ses règles : « § » devient l'identifiant du module,
   et les règles de l'autre page sont retirées. */
const CSS = lire('base.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*\n+/g, '\n').trim()
const POLICES = lire('polices.css').trim()
const styles = (id) => CSS.replaceAll('§', id).split('\n').filter((l) => !l.trim().startsWith(id === '#fdf-moi' ? '#fdf-panneau' : '#fdf-moi')).join('\n')
export function fragment(nom, polices = true) {
  const html = lire(nom)
    .replace('/*@@BASE@@*/', () => (polices ? POLICES + '\n' : '') + styles(nom === 'moi.html' ? '#fdf-moi' : '#fdf-panneau'))
    .replace('/*@@FLECHES@@*/[]', () => FLECHES_JS)
    .trimEnd()
  if (html.includes('\nFDF_HTML')) throw new Error(`${nom} ne doit pas contenir le marqueur FDF_HTML`)
  /* WordPress encode « & » en « &#038; » entre un « < » et le « > » suivant, même
     dans un <script> : « a < b && c » casse la page. Écrire « b > a && c ». */
  const script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'))
  for (let i = script.indexOf('<'); i >= 0; i = script.indexOf('<', i + 1)) {
    const fin = script.indexOf('>', i)
    if (script.slice(i, fin < 0 ? undefined : fin).includes('&')) {
      throw new Error(`${nom} : WordPress abîmerait ce passage : ${script.slice(i - 40, i + 60).replace(/\s+/g, ' ')}`)
    }
  }
  return html
}

export function module(local = false) {
  let texte = lire('snippet.php')
    .replace('/*@@FLECHES@@*/[]', () => FLECHES_PHP)
    .replace('/*@@POLICES@@*/', () => POLICES)
    .replace('/*@@PANNEAU@@*/', () => fragment('panneau.html', false))
    .replace('/*@@MOI@@*/', () => fragment('moi.html', false))
  if (local) texte = texte.replace(/const FDF_SITE_URL = '[^']*'/, "const FDF_SITE_URL = 'http://127.0.0.1:5173/'")
  if (texte.includes('@@')) throw new Error('un emplacement n’a pas été rempli')
  return texte
}

ecrire('fleches-consentements.php', module())
/* Dans l'éditeur de code de WordPress : un bloc « HTML personnalisé », où
   WordPress n'ajoute ni <p> ni <br>. */
for (const [nom, src] of [['page-panneau.html', 'panneau.html'], ['page-mon-consentement.html', 'moi.html']]) {
  ecrire(nom, `<!-- wp:html -->\n${fragment(src)}\n<!-- /wp:html -->\n`)
}
mkdirSync(join(WP, 'local', 'mu-plugins'), { recursive: true })
ecrire('local/mu-plugins/fdf-module.php', module(true))
ecrire('local/mu-plugins/fdf-local.php', lire('local.php'))
console.log('ok : wordpress/fleches-consentements.php, page-panneau.html, page-mon-consentement.html')
