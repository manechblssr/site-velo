/* Pages, actualités et agenda du club : lecture des fichiers préparés par
   scripts/importer-acp.mjs et importer-actu.mjs, et des articles en direct. */
import { useEffect, useState } from 'react'
import index from './acp-index.json'
import { RUBRIQUES } from './pages-acp.js'
import { enBlocs, estDuClub } from './contenu.js'

const SITE = 'https://www.audax-club-parisien.com'
const cache = new Map()

function lire(url, { delai = 12000, transforme = (x) => x } = {}) {
  if (!cache.has(url)) {
    const stop = new AbortController()
    const t = setTimeout(() => stop.abort(), delai)
    const p = fetch(url, { signal: stop.signal, credentials: 'omit' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json()
      })
      .then(transforme)
      .finally(() => clearTimeout(t))
    cache.set(url, p)
    p.catch(() => cache.delete(url))
  }
  return cache.get(url)
}

/** { etat: 'attente' | 'ok' | 'erreur', donnees } pour une lecture donnée. */
export function useLecture(cle, lecture) {
  const [s, setS] = useState({ cle, etat: 'attente', donnees: null })
  useEffect(() => {
    let vivant = true
    setS({ cle, etat: 'attente', donnees: null })
    lecture()
      .then((donnees) => vivant && setS({ cle, etat: 'ok', donnees }))
      .catch(() => vivant && setS({ cle, etat: 'erreur', donnees: null }))
    return () => {
      vivant = false
    }
  }, [cle]) // eslint-disable-line react-hooks/exhaustive-deps
  return s.cle === cle ? s : { cle, etat: 'attente', donnees: null }
}

const cleIndex = (rub, slug) => (slug ? `${rub}/${slug}` : rub)

/** Langues disponibles d'une page et dates de mise à jour. */
export const infosPage = (rub, slug) => index.pages[cleIndex(rub, slug)] ?? {}
export const trouverPage = (rub, slug) => RUBRIQUES[rub]?.pages.find((p) => p[0] === slug)

/** Page dans la langue demandée ; en français si elle n'existe pas en anglais. */
export function lirePage(rub, slug, lang) {
  const l = lang === 'en' && infosPage(rub, slug).en ? 'en' : 'fr'
  return lire(`./data/acp/${slug ? `${rub}--${slug}` : rub}.${l}.json`).then((p) => ({ ...p, langue: l }))
}

export const lireActualites = () => lire('./data/acp/actualites.json')
export const lireAgenda = () => lire('./data/acp/agenda.json')

/** Un article, lu directement sur le site du club. */
export const lireArticle = (id) =>
  lire(`${SITE}/wp-json/wp/v2/posts/${id}?_fields=id,date,link,title,content`, {
    transforme: (a) => {
      const doc = new DOMParser().parseFromString(a.content?.rendered ?? '', 'text/html')
      const { blocs, ecartees } = sansImagesTierces(enBlocs(doc.body, { lien: versIci }))
      return { lien: estDuClub(a.link) ? a.link : `${SITE}/?p=${Number(id)}`, blocs, ecartees }
    },
  })

/* De vieux articles vont chercher leurs photos chez Google ou Facebook, qui
   sauraient alors qui lit quoi. Elles restent sur le site officiel. */
function sansImagesTierces(blocs) {
  let ecartees = 0
  const propres = blocs.flatMap((b) => {
    if (b.k !== 'g') return [b]
    const i = b.i.filter((x) => estDuClub(x.src))
    ecartees += b.i.length - i.length
    return i.length ? [{ ...b, i }] : []
  })
  return { blocs: propres, ecartees }
}

/** Adresse du site du club → vue d'ici quand elle existe. */
export function versIci(url) {
  try {
    const u = new URL(url)
    if (!/(^|\.)audax-club-parisien\.com$/.test(u.hostname)) return url
    return index.adresses[u.pathname.replace(/\/+$/, '') || '/'] ?? url
  } catch {
    return url
  }
}

/** Titres du club sans émojis ni crochets décoratifs, sans tout en capitales. */
export function titrePropre(t) {
  const net = t
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f]/gu, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([:!?])\s*$/, ' $1')
    .trim()
  const lettres = net.replace(/[^\p{L}]/gu, '')
  const capitales = lettres.replace(/[^\p{Lu}]/gu, '').length
  if (lettres.length >= 8 && capitales / lettres.length > 0.8) {
    const bas = net.toLocaleLowerCase('fr').replace(/\b(acp|brm|pbp|bpf|ffct)\b/g, (m) => m.toUpperCase())
    return remettre(bas.charAt(0).toLocaleUpperCase('fr') + bas.slice(1))
  }
  return remettre(net.charAt(0).toLocaleUpperCase('fr') + net.slice(1))
}
const remettre = (s) =>
  s.replace(/audax club parisien/gi, 'Audax Club Parisien').replace(/paris-brest-paris/gi, 'Paris-Brest-Paris')

/* Dates : jour civil français, sans décalage de fuseau. */
const jour = (iso) => new Date(`${iso.slice(0, 10)}T12:00:00`)
const loc = (lang) => (lang === 'en' ? 'en-GB' : 'fr-FR')
export const dateLongue = (iso, lang, options = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  jour(iso).toLocaleDateString(loc(lang), options).replace(/^1 /, lang === 'en' ? '1 ' : '1er ')
export const heure = (iso, lang) => {
  const m = /T(\d\d):(\d\d)/.exec(iso)
  if (!m) return ''
  return lang === 'en' ? `${m[1]}:${m[2]}` : `${Number(m[1])} h${m[2] === '00' ? '' : ` ${m[2]}`}`
}

/** Événements à venir (la fin n'est pas passée). */
export const aVenir = (liste, maintenant = new Date()) => {
  const p = (n) => String(n).padStart(2, '0')
  const aujourdhui = `${maintenant.getFullYear()}-${p(maintenant.getMonth() + 1)}-${p(maintenant.getDate())}`
  return liste.filter((e) => (e.a || e.de).slice(0, 10) >= aujourdhui)
}
