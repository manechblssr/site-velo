/*
   Titres des actualités et agenda du club, depuis ses flux publics.

     node scripts/importer-actu.mjs

   Tourne aussi chaque nuit dans GitHub Actions (deploy-pages.yml). On ne garde
   que l'essentiel : titre, date, rubrique, lieu. Le texte des articles est lu
   en direct sur le site du club, il n'est pas recopié ici. Si le site ne répond
   pas, les fichiers précédents restent en place.
*/
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseHTML } from 'linkedom'

const SITE = 'https://www.audax-club-parisien.com'
const DATA = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data', 'acp')
const texte = (s) => (parseHTML(`<html><body>${s}</body></html>`).document.body.textContent || '').replace(/\s+/g, ' ').trim()
const get = async (chemin) => {
  const r = await fetch(SITE + chemin, { signal: AbortSignal.timeout(60000) })
  if (!r.ok) throw new Error(`${r.status} ${chemin}`)
  return r
}

/* Titres qui portent le nom d'un fléchard sans accord. Le numéro de l'article
   suffit : le nom, lui, ne s'écrit pas ici. */
const ECARTES = new Set([678])

async function actualites() {
  const cats = await (await get('/wp-json/wp/v2/categories?per_page=100&_fields=id,name')).json()
  const nomCat = new Map(cats.map((c) => [c.id, texte(c.name).replace(/^(FR|EN)\s*-\s*/, '')]))
  const out = []
  for (let page = 1, total = 1; page <= total; page++) {
    const r = await get(`/wp-json/wp/v2/posts?per_page=100&page=${page}&_fields=id,date,slug,link,title,categories`)
    total = Number(r.headers.get('x-wp-totalpages')) || 1
    for (const p of await r.json()) {
      if (ECARTES.has(p.id)) continue
      const c = p.categories.map((x) => nomCat.get(x)).filter((x) => x && !/^(Non classé|Unclassified)$/.test(x))
      out.push({ id: p.id, d: p.date.slice(0, 10), t: texte(p.title.rendered), l: /\/en\//.test(p.link) ? 'en' : 'fr', ...(c.length ? { c } : {}) })
    }
  }
  if (out.length < 20) throw new Error(`${out.length} articles seulement`)
  return out
}

/* iCal → [{ id, t, de, a, lieu, c, u }], dates locales de Paris */
async function agenda() {
  const ics = (await (await get('/events.ics')).text()).replace(/\r?\n[ \t]/g, '').split(/\r?\n/)
  const out = []
  let e = null
  const propre = (v) => texte(v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1'))
  const date = (v) => v.replace(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d).*)?$/, (_m, a, m, j, h, mn) => `${a}-${m}-${j}${h ? `T${h}:${mn}` : ''}`)
  for (const l of ics) {
    if (l === 'BEGIN:VEVENT') e = {}
    else if (l === 'END:VEVENT') { if (e.t && e.de) out.push(e); e = null } else if (e) {
      const m = /^([A-Z-]+)(?:;[^:]*)?:(.*)$/.exec(l)
      if (!m) continue
      if (m[1] === 'UID') e.id = m[2].split('@')[0]
      if (m[1] === 'SUMMARY') e.t = propre(m[2])
      if (m[1] === 'DTSTART') e.de = date(m[2])
      if (m[1] === 'DTEND') e.a = date(m[2])
      if (m[1] === 'LOCATION') e.lieu = propre(m[2])
      if (m[1] === 'CATEGORIES') e.c = propre(m[2]).split(/\s*,\s*/)
      if (m[1] === 'URL' && m[2].startsWith(`${SITE}/`)) e.u = m[2]
    }
  }
  return out.sort((x, y) => x.de.localeCompare(y.de))
}

mkdirSync(DATA, { recursive: true })
for (const [nom, lire] of [['actualites', actualites], ['agenda', agenda]]) {
  try {
    const l = await lire()
    writeFileSync(join(DATA, `${nom}.json`), JSON.stringify({ maj: new Date().toISOString().slice(0, 10), liste: l }))
    console.log(`${nom} : ${l.length}`)
  } catch (err) {
    console.warn(`${nom} : fichier précédent gardé (${err.message})`)
  }
}
