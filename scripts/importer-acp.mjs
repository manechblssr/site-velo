/*
   Reprend les pages du site du club (audax-club-parisien.com) dans le nouveau.

     node scripts/importer-acp.mjs             lit le WordPress public du club
     node scripts/importer-acp.mjs --cache     repart de la dernière lecture (prive/acp)

   Écrit public/data/acp/*.json (texte en blocs, voir src/lib/contenu.js),
   public/acp/*.webp (photos réduites) et src/lib/acp-index.json (titres et
   correspondance des adresses). Rien n'est repris tel quel : ni HTML, ni script.
   Les téléphones et adresses personnels et les listes de participants restent
   sur le site du club, avec un lien.
*/
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseHTML } from 'linkedom'
import sharp from 'sharp'
import { ALIAS, RUBRIQUES, cheminPage } from '../src/lib/pages-acp.js'
import { enBlocs, estDuClub, texteBrut } from '../src/lib/contenu.js'

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..')
const SITE = 'https://www.audax-club-parisien.com'
const CACHE = join(RACINE, 'prive', 'acp')
const DATA = join(RACINE, 'public', 'data', 'acp')
const PHOTOS = join(RACINE, 'public', 'acp')
const enCache = process.argv.includes('--cache')

/* Captures d'écran où un nom flouté se devine encore : on le couvre d'une barre
   pleine. [x, y, largeur, hauteur] dans l'image réduite. */
const lignes = (ys, colonnes, h = 18) => ys.flatMap((y) => colonnes.map(([x, l]) => [x, y, l, h]))
const MASQUES = {
  'cap-2': [...lignes([350, 377], [[10, 50], [330, 76], [440, 52]], 17), ...lignes([511], [[10, 50], [330, 76], [440, 52]], 16)],
  'capture-brm-validated': lignes([229, 260, 414, 445, 476], [[12, 58], [366, 78], [510, 52]]),
}

async function lire(url, fichier, binaire) {
  const f = join(CACHE, fichier)
  if (existsSync(f) && (enCache || binaire)) return binaire ? readFileSync(f) : JSON.parse(readFileSync(f, 'utf8'))
  const r = await fetch(url, { headers: { 'User-Agent': 'fleches-de-france/import' }, signal: AbortSignal.timeout(60000) })
  if (!r.ok) throw new Error(`${r.status} ${url}`)
  const c = Buffer.from(await r.arrayBuffer())
  mkdirSync(dirname(f), { recursive: true })
  writeFileSync(f, c)
  return binaire ? c : JSON.parse(c.toString('utf8'))
}

/* ---------- adresses ---------- */
const toutes = Object.entries(RUBRIQUES).flatMap(([rub, r]) => r.pages.map(([slug, fr, en, tf, te]) => ({ rub, slug, fr, en, tf, te })))
const ids = [...new Set(toutes.flatMap((p) => [p.fr, p.en]).filter(Boolean))]
const pages = new Map()
for (let i = 0; i < ids.length; i += 20) {
  const lot = await lire(`${SITE}/wp-json/wp/v2/pages?per_page=20&include=${ids.slice(i, i + 20).join(',')}&_fields=id,link,title,modified,content`, `pages-${i / 20}.json`)
  lot.forEach((p) => pages.set(p.id, p))
}
const manquantes = ids.filter((i) => !pages.has(i))
if (manquantes.length) throw new Error(`Pages introuvables sur le site du club : ${manquantes.join(', ')}`)

const chemin = (url) => new URL(url).pathname.replace(/\/+$/, '') || '/'
const adresses = { ...ALIAS }
for (const p of toutes) for (const id of [p.fr, p.en]) if (id) adresses[chemin(pages.get(id).link)] = cheminPage(p.rub, p.slug)
const lien = (url) => {
  if (!/^https?:/.test(url) || !estDuClub(url)) return url
  const u = new URL(url)
  if (!/^(www\.)?audax-club-parisien\.com$/.test(u.hostname)) return url
  return adresses[chemin(url)] || url
}

/* ---------- ce qui ne se republie pas ---------- */
const TEL = /(?:(?:T[ée]l(?:\.|[ée]phone)?|Phone|Mob(?:ile)?)\s*\.?\s*:?\s*)?(?:\+33|\b0)\s?[1-9](?:[\s.-]?\d{2}){4}\b/gi
/* adresse postale d'une personne ; celle du club, rue Cardinet, reste */
const DOMICILE = /\n?[–-]?\s*(?!138)\d{1,3}\s?(?:bis|ter)?,?\s*(?:rue|avenue|av\.?|impasse|all[ée]e|chemin|place|boulevard|bd|route)\b[^\n]{3,60}?[\s,–-]*\n?\s*(?:F-)?\d{5}\s+[A-ZÉ][^\n–]*?(?=\n|–|$)/gi
/* messageries personnelles, sauf celles que le club donne pour s'inscrire */
const MAIL_PERSO = /[\w.+-]+@(?:gmail|orange|free|wanadoo|laposte|hotmail|yahoo|outlook|sfr|aol)\.\w+/gi
const MAILS_CLUB = ['cremiosz-acp@orange.fr', 'bcb84500@gmail.com']
const taire = (s) => {
  const t = s.replace(/ngg_shortcode_\d+_placeholder/g, '').replace(DOMICILE, '').replace(TEL, '').replace(MAIL_PERSO, (m) => (MAILS_CLUB.includes(m) ? m : ''))
  return t === s ? s : t.replace(/\n[\s–-]*(?=\n|$)/g, '').replace(/\s*–\s*$/, '').replace(/[ ]{2,}/g, ' ')
}
/* un lien mailto vide n'a plus de raison d'être */
const taireTexte = (t) => t.map((x) => (typeof x === 'string' ? taire(x) : { ...x, ...(x.b ? { b: taireTexte(x.b) } : {}), ...(x.i ? { i: taireTexte(x.i) } : {}), ...(x.t ? { t: taireTexte(x.t) } : {}) })).filter((x) => x !== '' && !(x.a && !texteBrut(x.t).trim()))

/* ---------- retouches propres à une page ---------- */
const SANS_LIEN = /^(En savoir plus|Adhérer|Sélectionnez un filtre pour afficher le calendrier|Select a filter.*|Image de freepik)$/i
/* palmarès d'une année glissés dans le texte : noms de participants */
const COUPES = { 2060: [/^CHALLENGE A\.C\.P\. :/, /^Results of previous years/] }
const nettoyer = (brute, page, lang) => {
  const url = page.link
  const out = []
  let liste = brute
  if (COUPES[page.id]) {
    const [de, a] = COUPES[page.id].map((r) => brute.findIndex((b) => Array.isArray(b.t) && r.test(texteBrut(b.t).trim())))
    if (de < 0 || a < de) throw new Error(`Page ${page.id} : passage à couper introuvable`)
    liste = [...brute.slice(0, de), ...brute.slice(a)]
  }
  for (let b of liste) {
    if (Array.isArray(b.t) && ['h', 'p', 'q'].includes(b.k)) {
      b = { ...b, t: taireTexte(b.t) }
      const s = texteBrut(b.t).trim()
      if (!s) continue
      if (/^(Sélectionnez un filtre|Select a filter)/i.test(s)) {
        out.push({ k: 'e', a: `${url}#calendrier-brm`, t: lang === 'en' ? 'Open the brevet calendar' : 'Ouvrir le calendrier des BRM' })
        continue
      }
      if (SANS_LIEN.test(s)) continue
    }
    if (b.k === 'l') b = { ...b, i: b.i.map((x) => ({ ...x, t: taireTexte(x.t) })) }
    /* liste de noms de participants : elle reste sur le site du club */
    if (b.k === 't' && (b.l.length > 200 || /\b(rider|nom et pr[ée]nom)\b/i.test((b.e || []).map((c) => texteBrut(c.t)).join(' ')) )) {
      b = { k: 'e', a: url, t: lang === 'en' ? `Full table on the club’s site (${b.l.length} rows)` : `Tableau complet sur le site du club (${b.l.length} lignes)` }
    }
    if (b.k === 'e' && !b.t) b = { ...b, t: titreEmbed(b.a, lang) }
    out.push(b)
  }
  /* sommaire de l'ancienne page (des ancres) : remplacé par le nôtre */
  const titres = new Set(out.filter((b) => b.k === 'h').map((b) => cle(texteBrut(b.t))))
  const premier = out.findIndex((b) => b.k === 'l')
  if (premier >= 0 && premier < 14) {
    const l = out[premier]
    const commun = l.i.filter((x) => { const c = cle(texteBrut(x.t)); return [...titres].some((t) => t && (t.includes(c) || c.includes(t))) }).length
    if (l.i.length > 2 && commun / l.i.length > 0.5) out.splice(premier, 1)
  }
  return out.filter((b, i) => b.k !== 'h' || (out[i + 1] && !(out[i + 1].k === 'h' && out[i + 1].n <= b.n)))
}
const cle = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '')
const titreEmbed = (a, lang) => {
  const en = lang === 'en'
  if (/map\.audax/.test(a)) return en ? 'Open the interactive map of brevets' : 'Ouvrir la carte interactive des BRM'
  if (/openrunner/.test(a)) return en ? 'See the route on OpenRunner' : 'Voir le parcours sur OpenRunner'
  if (/docs\.google/.test(a)) return en ? 'Open the list (Google Sheets)' : 'Ouvrir la liste (Google Sheets)'
  return en ? 'Open the page' : 'Ouvrir la page'
}

/* ---------- photos ---------- */
const photos = new Map()
/* l'original plutôt que la vignette « -1024x683 », quand il existe */
const sansTaille = (u) => u.replace(/-\d{2,4}x\d{2,4}(?=(?:-\d+)?\.\w+$)/, '')
async function photo(i) {
  if (photos.has(i.src)) return { ...i, ...photos.get(i.src) }
  let r = null
  for (const u of [...new Set([sansTaille(i.src), i.src])]) {
    try {
      const c = await lire(u, `img/${createHash('sha1').update(u).digest('hex').slice(0, 12)}`, true)
      const s = sharp(c, { animated: false })
      const m = await s.metadata()
      const nom = decodeURIComponent(u.split('/').pop()).replace(/\.\w+$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48)
      const f = `${nom}-${createHash('sha1').update(u).digest('hex').slice(0, 5)}.webp`
      const max = /logo/i.test(u) ? 320 : 1400
      let reduite = s.rotate().resize({ width: Math.min(max, m.width), withoutEnlargement: true })
      if (MASQUES[nom]) {
        const barres = MASQUES[nom].map(([x, y, l, h]) => ({ input: { create: { width: l, height: h, channels: 3, background: '#c9cfdd' } }, left: x, top: y }))
        reduite = sharp(await reduite.png().toBuffer()).composite(barres)
      }
      const o = await reduite.webp({ quality: 76 }).toBuffer({ resolveWithObject: true })
      writeFileSync(join(PHOTOS, f), o.data)
      r = { src: `./acp/${f}`, l: o.info.width, h: o.info.height }
      break
    } catch { /* on essaie la version suivante */ }
  }
  if (!r) console.warn(`  image perdue : ${i.src}`)
  photos.set(i.src, r)
  return r ? { ...i, ...r } : null
}

/* ---------- construction ---------- */
/* actualites.json et agenda.json viennent de importer-actu.mjs : on les laisse */
rmSync(PHOTOS, { recursive: true, force: true })
for (const d of [DATA, PHOTOS]) mkdirSync(d, { recursive: true })
for (const f of readdirSync(DATA)) if (/\.(fr|en)\.json$/.test(f)) rmSync(join(DATA, f))
const index = { pages: {}, adresses }
const entites = (s) => parseHTML(`<html><body>${s}</body></html>`).document.body.textContent
for (const p of toutes) {
  const entree = { }
  for (const [lang, id] of [['fr', p.fr], ['en', p.en]]) {
    if (!id) continue
    const page = pages.get(id)
    const { document } = parseHTML(`<html><body><main>${page.content.rendered}</main></body></html>`)
    let b = nettoyer(enBlocs(document.querySelector('main'), { lien }), page, lang)
    /* le titre de la page est déjà le nôtre : on n'en garde pas deux */
    const titre = lang === 'en' ? p.te : p.tf
    const c0 = b[0]?.k === 'h' ? cle(texteBrut(b[0].t)) : ''
    if (c0 && [titre, entites(page.title.rendered), 'Chronologie'].some((t) => cle(t).includes(c0) || c0.includes(cle(t)))) b = b.slice(1)
    b = (await Promise.all(b.map(async (x) => {
      if (x.k !== 'g') return x
      const i = (await Promise.all(x.i.map(photo))).filter(Boolean)
      return i.length ? { ...x, i } : null
    }))).filter(Boolean)
    const nom = [p.rub, p.slug].filter(Boolean).join('--')
    writeFileSync(join(DATA, `${nom}.${lang}.json`), JSON.stringify({ titre, source: page.link, maj: page.modified.slice(0, 10), blocs: b }))
    entree[lang] = { titre, maj: page.modified.slice(0, 10) }
  }
  index.pages[[p.rub, p.slug].filter(Boolean).join('/')] = entree
}
writeFileSync(join(RACINE, 'src', 'lib', 'acp-index.json'), `${JSON.stringify(index, null, 1)}\n`)
console.log(`${toutes.length} pages, ${[...photos.values()].filter(Boolean).length} images`)
