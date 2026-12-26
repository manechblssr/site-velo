import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/* Ce que la page a le droit de charger, et d'où. GitHub Pages ne permet pas
   d'envoyer ses propres en-têtes : la règle est donc écrite dans la page. Elle
   n'est posée qu'à la construction, Vite ayant besoin de scripts en ligne
   pendant le développement.
   - site du club : palmarès en direct, articles et leurs photos ;
   - OpenStreetMap : fond de la carte (et l'essai de connexion qui le précède). */
const CLUB = 'https://www.audax-club-parisien.com https://audax-club-parisien.com'
const TUILES = 'https://tile.openstreetmap.org'
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "style-src-elem 'self'",
  "style-src-attr 'unsafe-inline'",
  `img-src 'self' data: ${CLUB} ${TUILES}`,
  "font-src 'self' data:",
  `connect-src 'self' ${CLUB} ${TUILES}`,
  "base-uri 'none'",
  "form-action 'none'",
  'upgrade-insecure-requests',
].join('; ')
const politique = {
  name: 'politique-de-securite',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (html) => html.replace('<meta charset="utf-8" />', `<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />\n    <meta name="referrer" content="strict-origin-when-cross-origin" />`),
  },
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), politique],
  server: {
    port: 5173,
    host: '127.0.0.1',
    strictPort: true,
    /* prive/ contient les noms : ni surveillé, ni servi. */
    watch: { ignored: ['**/prive/**', '**/wordpress/**'] },
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/prive/**'] },
    /* « npm run wp » lancé à côté : le site lit ce WordPress local, comme il
       lira celui du club une fois en ligne. Éteint : palmarès embarqué. */
    proxy: {
      '/wp-json/fdf/v1/public': {
        target: 'http://127.0.0.1:9400',
        headers: { Cookie: 'playground_auto_login_already_happened=1' },
        configure: (proxy) => proxy.on('error', (_e, _q, r) => r.writeHead?.(503).end()),
      },
    },
  },
  preview: { port: 4173, host: '127.0.0.1', strictPort: true },
  build: { outDir: 'dist', chunkSizeWarningLimit: 1600 },
})
