/*
   WordPress local, avec le vrai module (npm run wp).

     panneau        http://127.0.0.1:9400/panneau/
     mails envoyés  http://127.0.0.1:9400/boite/

   Tout reste sur cet ordinateur : la base est dans prive/wp-local/, jamais
   envoyée sur GitHub. Le site de développement (npm run dev) lit ce WordPress
   à la place de celui du club ; s'il est éteint, il affiche le palmarès
   embarqué. Le premier démarrage télécharge WordPress.
*/
import { spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const VERSION_CLI = '3.1.72'
const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..')
/* FDF_WP_BASE=memoire : rien n'est gardé, pour les tests. */
const base = process.env.FDF_WP_BASE || join(RACINE, 'prive', 'wp-local')
const enMemoire = base === 'memoire'
if (!enMemoire) {
  mkdirSync(base, { recursive: true })
  const source = join(RACINE, 'prive', 'base-fleches.json')
  if (existsSync(source)) copyFileSync(source, join(base, 'base-fleches.json'))
}

const args = [
  '-y', `@wp-playground/cli@${VERSION_CLI}`, 'server',
  `--port=${process.env.FDF_WP_PORT || 9400}`, '--login', '--php=8.2', '--workers=1',
  // journal SQLite en mémoire : sur disque, chaque page met plus de dix secondes
  '--define', 'SQLITE_JOURNAL_MODE', 'MEMORY',
  '--mount-dir', join(RACINE, 'wordpress', 'local', 'mu-plugins'), '/wordpress/wp-content/mu-plugins',
  ...(enMemoire ? [] : ['--mount-dir-before-install', base, '/wordpress/wp-content/database']),
]
const p = spawn('npx', args.map((a) => (a.includes(' ') ? `"${a}"` : a)), {
  stdio: 'inherit',
  shell: true,
  cwd: RACINE,
  env: { ...process.env, NODE_OPTIONS: `--import ${pathToFileURL(join(RACINE, 'scripts', 'ecoute-locale.mjs'))}` },
})
p.on('exit', (code) => process.exit(code ?? 0))
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => p.kill(s))
