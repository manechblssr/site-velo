/* Contenu du site du club → blocs simples.

   Les pages et les actualités viennent du WordPress du club. On n'affiche
   jamais leur HTML : on en tire des blocs (titre, paragraphe, liste, tableau,
   image…) que src/components/Contenu.jsx dessine. Rien d'autre ne passe, ni
   script, ni style, ni adresse exotique.

   Utilisé à la construction (scripts/importer-acp.mjs, avec linkedom) et dans
   le navigateur (actualités lues en direct).

   Blocs   { k:'h', n, t } titre · { k:'p', t } paragraphe · { k:'q', t } citation
           { k:'l', o, i:[{ t, s? }] } liste · { k:'t', e, l } tableau
           { k:'g', i:[{ src, alt, l, h, t?, a? }] } images
           { k:'b', i:[{ a, t, d? }] } boutons et documents
           { k:'e', a, t } contenu à ouvrir ailleurs
   Texte   suite de chaînes et de { b } gras, { i } italique, { x } exposant, { a, t } lien */

const HOTE = /(^|\.)audax-club-parisien\.com$/

/** Adresse sûre, ou null. */
export function adresse(brute, base = 'https://www.audax-club-parisien.com/') {
  if (!brute) return null
  try {
    const u = new URL(brute.trim(), base)
    if (!['https:', 'http:', 'mailto:', 'tel:'].includes(u.protocol)) return null
    if (u.protocol === 'http:' && HOTE.test(u.hostname)) u.protocol = 'https:'
    if (HOTE.test(u.hostname) && u.port === '80') u.port = ''
    return u.href
  } catch {
    return null
  }
}
export const estDuClub = (url) => {
  try { return HOTE.test(new URL(url).hostname) } catch { return false }
}

/* Les pages du club signalent un document par une petite icône : c'est un lien, pas une photo. */
const ICONE = /\/(pdf|excel|word|map|doc|xls)[-\w]*\.(png|jpe?g|gif|webp)$/i
const TYPES = { pdf: 'PDF', xlsx: 'Excel', xls: 'Excel', ods: 'tableur', doc: 'Word', docx: 'Word', gpx: 'GPX', zip: 'ZIP' }
export const typeFichier = (url) => TYPES[/\.(\w{3,4})(?:[?#]|$)/.exec(url || '')?.[1]?.toLowerCase()] || (/docs\.google\.com\/spreadsheets/.test(url || '') ? 'tableur en ligne' : '')

const serre = (s) => s.replace(/[\s\u00a0]+/g, (m) => (m.includes('\u00a0') ? '\u00a0' : ' '))
export const texteBrut = (t) => (Array.isArray(t) ? t : [t]).map((x) => (typeof x === 'string' ? x : texteBrut(x.b ?? x.i ?? x.x ?? x.t ?? []))).join('')

function inline(noeud, opt, dedans = false) {
  const out = []
  for (const n of noeud.childNodes) {
    if (n.nodeType === 3) {
      const s = serre(n.textContent)
      if (s) out.push(s)
      continue
    }
    if (n.nodeType !== 1) continue
    const tag = n.tagName.toLowerCase()
    if (tag === 'br') out.push('\n')
    else if (['script', 'style', 'img', 'svg', 'iframe', 'object', 'figure'].includes(tag)) continue
    else {
      let t = inline(n, opt, true)
      if (!texteBrut(t).trim() && tag === 'a' && [...n.querySelectorAll('img')].some((i) => ICONE.test(i.getAttribute('src') || ''))) t = [typeFichier(n.getAttribute('href')) || 'Ouvrir']
      if (!t.length) continue
      if (tag === 'strong' || tag === 'b') out.push({ b: t })
      else if (tag === 'em' || tag === 'i') out.push({ i: t })
      else if (tag === 'sup') out.push({ x: t })
      else if (tag === 'a') out.push(...lien(n, t, opt))
      else out.push(...t)
    }
  }
  return propre(out, !dedans)
}

/* Lien, ou simple texte si l'adresse ne mène nulle part (ancre de l'ancienne page). */
function lien(n, t, opt) {
  const brut = n.getAttribute('href') || ''
  const a = brut.startsWith('#') ? null : adresse(brut)
  const vers = a && opt.lien(a)
  return vers ? [{ a: vers, t }] : t
}

/* Colle les morceaux voisins, enlève les blancs et sauts de ligne en trop.
   Au bord d'un morceau intérieur, l'espace compte : « <b>Nom </b>suite ». */
function propre(t, bords = true) {
  const out = []
  for (const x of t) {
    const d = out[out.length - 1]
    if (typeof x === 'string' && typeof d === 'string') out[out.length - 1] = d + x
    else if (x.b && d?.b) d.b = propre([...d.b, ...x.b], false)
    else out.push(x)
  }
  for (let i = 0; i < out.length; i++) if (typeof out[i] === 'string') out[i] = out[i].replace(/[ \u00a0]*\n[ \u00a0]*/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/ {2,}/g, ' ')
  if (bords) {
    rogner(out, 0, /^[\s\u00a0]+/)
    rogner(out, out.length - 1, /[\s\u00a0]+$/)
  }
  return out.filter((x) => x !== '')
}

function rogner(t, i, blanc) {
  if (typeof t[i] === 'string') t[i] = t[i].replace(blanc, '')
  else if (t[i]) {
    const c = ['b', 'i', 'x', 't'].find((k) => Array.isArray(t[i][k]))
    if (c) rogner(t[i][c], blanc.source.startsWith('^') ? 0 : t[i][c].length - 1, blanc)
  }
}

function image(img, opt, lien) {
  const src = adresse(img.getAttribute('data-src') || img.getAttribute('src'))
  if (!src) return null
  if (ICONE.test(src)) return lien ? { doc: opt.lien(lien) } : null
  const i = { src, alt: serre(img.getAttribute('alt') || '').trim() }
  const l = Number(img.getAttribute('width'))
  const h = Number(img.getAttribute('height'))
  if (l > 0 && h > 0) Object.assign(i, { l, h })
  if (lien && !/\.(jpe?g|png|gif|webp)(\?|$)/i.test(lien)) i.a = opt.lien(lien)
  return i
}

const titreDe = (url) => decodeURIComponent(url.split('/').pop() || '').replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').trim()

function blocs(el, opt, out) {
  let attente = []
  const vider = () => {
    const t = propre(attente)
    attente = []
    if (texteBrut(t).trim()) out.push({ k: 'p', t })
  }
  for (const n of el.childNodes) {
    if (n.nodeType === 3) {
      if (n.textContent.trim()) attente.push(serre(n.textContent))
      continue
    }
    if (n.nodeType !== 1) continue
    const tag = n.tagName.toLowerCase()
    const cls = n.getAttribute('class') || ''
    if (['script', 'style', 'svg', 'hr', 'noscript', 'form', 'meta'].includes(tag) || cls.includes('__overlay') || cls.includes('table-of-contents')) continue
    if (['strong', 'b', 'em', 'i', 'span', 'sup', 'u', 'mark', 'code', 'br'].includes(tag) && !n.querySelector('img, p, div')) {
      attente.push(...(tag === 'br' ? ['\n'] : inline({ childNodes: [n] }, opt)))
      continue
    }
    if (tag === 'a' && !n.querySelector('img, p, div, h2, h3, h4')) {
      if (/button/.test(cls)) {
        vider()
        const a = adresse(n.getAttribute('href'))
        const t = serre(n.textContent).trim()
        if (a && t && opt.lien(a)) out.push({ k: 'b', i: [{ a: opt.lien(a), t }] })
      } else attente.push(...inline({ childNodes: [n] }, opt))
      continue
    }
    vider()
    if (/^h[1-6]$/.test(tag)) {
      const t = inline(n, opt)
      if (texteBrut(t).trim()) out.push({ k: 'h', n: Math.min(4, Math.max(2, Number(tag[1]))), t: aplatirTitre(t) })
      n.querySelectorAll('img').forEach((i) => pousserImage(out, image(i, opt)))
    } else if (tag === 'p') {
      const t = inline(n, opt)
      if (texteBrut(t).trim()) out.push({ k: 'p', t })
      n.querySelectorAll('img').forEach((i) => { if (!ICONE.test(i.getAttribute('src') || '')) pousserImage(out, image(i, opt, adresse(i.closest('a')?.getAttribute('href')))) })
      n.querySelectorAll('iframe').forEach((f) => { const a = adresse(f.getAttribute('src')); if (a) out.push({ k: 'e', a, t: '' }) })
    } else if (tag === 'ul' || tag === 'ol') {
      const i = liste(n, opt)
      if (i.length) out.push({ k: 'l', o: tag === 'ol', i })
    } else if (tag === 'blockquote') {
      const t = inline(n, opt)
      if (texteBrut(t).trim()) out.push({ k: 'q', t })
    } else if (tag === 'table') {
      const t = tableau(n, opt)
      if (t) out.push(t)
    } else if (tag === 'iframe' || tag === 'object') {
      const a = adresse(n.getAttribute('src') || n.getAttribute('data'))
      if (tag === 'iframe' && a) out.push({ k: 'e', a, t: serre(n.getAttribute('title') || '').trim() })
    } else if (cls.includes('wp-block-file')) {
      const liens = [...n.querySelectorAll('a')].filter((a) => !/__button/.test(a.getAttribute('class') || ''))
      const l = liens[0] || n.querySelector('a')
      const a = adresse(l?.getAttribute('href'))
      if (a) out.push({ k: 'b', i: [{ a, t: serre(l.textContent).trim() || titreDe(a), d: true }] })
    } else if (tag === 'img') pousserImage(out, image(n, opt))
    else if (tag === 'figure' && n.querySelector('img') && !n.querySelector('table')) {
      const images = [...n.querySelectorAll('img')]
      const legende = n.querySelector('figcaption')
      images.forEach((i) => {
        const im = image(i, opt, adresse(i.closest('a')?.getAttribute('href')))
        const propreLegende = images.length > 1 ? i.closest('figure')?.querySelector('figcaption') : legende
        const t = propreLegende ? inline(propreLegende, opt) : []
        if (im && !im.doc && texteBrut(t).trim()) im.t = t
        pousserImage(out, im)
      })
    } else blocs(n, opt, out)
  }
  vider()
}

const aplatirTitre = (t) => propre(t.flatMap((x) => (typeof x === 'string' ? [x.replace(/\n/g, ' ')] : x.b ? aplatirTitre(x.b) : [x])))

function pousserImage(out, i) {
  if (!i) return
  const d = out[out.length - 1]
  if (i.doc) {
    /* « 2019 : » suivi d'une icône PDF devient le document « 2019 » */
    const titre = d?.k === 'p' && texteBrut(d.t).length < 90 && /:\s*$/.test(texteBrut(d.t)) ? texteBrut(d.t).replace(/\s*:\s*$/, '').trim() : ''
    if (titre) out.pop()
    out.push({ k: 'b', i: [{ a: i.doc, t: titre || titreDe(i.doc), d: true }] })
  } else if (d?.k === 'g') d.i.push(i)
  else out.push({ k: 'g', i: [i] })
}

function liste(ul, opt) {
  const i = []
  for (const li of ul.children) {
    if (li.tagName.toLowerCase() !== 'li') continue
    const sous = [...li.children].find((x) => /^(ul|ol)$/i.test(x.tagName))
    const t = propre([...li.childNodes].filter((x) => x !== sous).flatMap((x) => inline({ childNodes: [x] }, opt)))
    const e = { t }
    if (sous) e.s = liste(sous, opt)
    if (texteBrut(t).trim() || e.s?.length) i.push(e)
  }
  return i
}

function tableau(table, opt) {
  const lignes = [...table.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => ({
    t: inline(c, opt),
    ...(Number(c.getAttribute('colspan')) > 1 ? { c: Number(c.getAttribute('colspan')) } : {}),
  }))).filter((l) => l.some((c) => texteBrut(c.t).trim()))
  if (!lignes.length) return null
  const entete = table.querySelector('thead') || table.querySelector('tr')?.querySelector('th') ? lignes.shift() : null
  return { k: 't', e: entete, l: lignes }
}

const TIRET = /^\s*[–•·-](?=[\s\u00a0]+\S)[\s\u00a0]+/
const sansTiret = (t) => (typeof t[0] === 'string' ? [t[0].replace(TIRET, ''), ...t.slice(1)] : t[0]?.b ? [{ b: sansTiret(t[0].b) }, ...t.slice(1)] : t)
const estGras = (t) => t.length > 0 && t.every((x) => x.b || (typeof x === 'string' && !x.replace(/[\s:]+/g, '')))

/* Paragraphe à sauts de ligne : une ligne vide sépare deux paragraphes, et des
   lignes à tiret font une liste. */
function decouper(b) {
  if (b.k !== 'p') return [b]
  const lignes = [[]]
  for (const x of b.t) {
    if (typeof x !== 'string') { lignes[lignes.length - 1].push(x); continue }
    x.split('\n').forEach((s, i) => { if (i) lignes.push([]); if (s) lignes[lignes.length - 1].push(s) })
  }
  const tirets = lignes.filter((l) => TIRET.test(texteBrut(l))).length > 1
  const out = []
  let p = []
  const vider = () => { if (p.length) out.push({ k: 'p', t: propre(p) }); p = [] }
  for (const l of lignes) {
    if (!texteBrut(l).trim() || (tirets && TIRET.test(texteBrut(l)))) vider()
    if (!texteBrut(l).trim()) continue
    if (tirets && TIRET.test(texteBrut(l))) out.push({ k: 'p', t: l })
    else p.push(...(p.length ? ['\n'] : []), ...l)
  }
  vider()
  return out.filter((x) => texteBrut(x.t).trim())
}

/* « 2019 : PDF » ou un lien seul sur sa ligne : c'est un document ou un bouton. */
function enDocument(b) {
  const t = b.t.filter((x) => typeof x !== 'string' || x.trim())
  const l = t[t.length - 1]?.b?.length === 1 ? t[t.length - 1].b[0] : t[t.length - 1]
  if (!l?.a || /^mailto:|^tel:/.test(l.a)) return b
  const nom = texteBrut(l.t).trim()
  const type = typeFichier(l.a)
  if (t.length === 1 && !/^https?:|^www\./.test(nom) && nom.length < 110) return { k: 'b', i: [{ a: l.a, t: nom, ...(type ? { d: true } : {}) }] }
  const avant = texteBrut(t.slice(0, -1)).trim()
  if (type && nom === type && avant.length < 90) return { k: 'b', i: [{ a: l.a, t: avant.replace(/[\s.]*:$/, ''), d: true }] }
  return b
}

/* Remet en forme ce que l'éditeur du site a détourné : tirets tapés à la main,
   paragraphe tout en gras en guise de titre, tableau sans en-tête, boutons épars. */
function ranger(brute) {
  const out = []
  const liste = brute.flatMap(decouper)
  for (let b of liste) {
    const d = out[out.length - 1]
    if (b.k === 'p') b = enDocument(b)
    if (b.k === 'p' && TIRET.test(texteBrut(b.t))) {
      const i = { t: propre(sansTiret(b.t)) }
      if (d?.k === 'l' && d.tiret) { d.i.push(i); continue }
      b = { k: 'l', o: false, i: [i], tiret: true }
    } else if (b.k === 'p' && estGras(b.t) && texteBrut(b.t).length <= 80 && !/[.!?]$/.test(texteBrut(b.t).trim())) {
      b = { k: 'h', n: 4, t: aplatirTitre(b.t).map((x) => (typeof x === 'string' ? x.replace(/\s*:\s*$/, '') : x)) }
    } else if (b.k === 't' && !b.e && b.l.length > 2) {
      const [un, deux] = b.l
      const chiffres = (l) => l.filter((c) => /\d/.test(texteBrut(c.t))).length
      if (chiffres(un) === 0 && (chiffres(deux) > 0 || un.every((c) => !texteBrut(c.t).trim() || estGras(c.t)))) b = { ...b, e: un, l: b.l.slice(1) }
    }
    if (b.k === 'h') b.t = b.t.map((x, i) => (i === 0 && typeof x === 'string' ? x.replace(/^[\s\p{Extended_Pictographic}\uFE0F]+/u, '').replace(/^\s*\d+\s*[.)]\s*/, '') : x))
    if (b.k === 'b' && d?.k === 'b') d.i.push(...b.i)
    else out.push(b)
  }
  return out.map(({ tiret: _t, ...b }) => b)
}

/** Élément DOM contenant la page → blocs. `opt.lien` réécrit chaque lien (null : texte seul). */
export function enBlocs(racine, opt = {}) {
  const out = []
  blocs(racine, { lien: (a) => a, ...opt }, out)
  return ranger(out)
}
