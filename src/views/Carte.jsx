import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import Icon from '../components/Icon.jsx'
import Badge, { NOM, NOM_EN } from '../components/Badge.jsx'
import Planificateur from '../components/Planificateur.jsx'
import { makeT, pick, nomClub } from '../lib/i18n.js'
import { fmt, norm, nomComplet } from '../lib/data.js'

/*
   Carte interactive des 20 Flèches.
   - Une Flèche est une flèche : un trait droit de Paris à la ville d'arrivée.
   - La colonne montre la liste des 20, puis la Flèche choisie : délais,
     contrôles, départ décalé. Rien ne flotte au-dessus de la carte.
   - La légende sert de filtre. Quand on suit un fléchard, elle passe aux
     formules qu'il a obtenues.
*/

const PARIS = [48.8566, 2.3522]
const CENTRE_FRANCE = [46.6, 2.5]
const TUILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const CREDIT = '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>'

const DISTANCES = [
  { id: 'court', fr: 'Moins de 300 km', en: 'Under 300 km', test: (km) => km <= 300, couleur: '#7f8ad6' },
  { id: 'moyen', fr: '300 à 600 km', en: '300 to 600 km', test: (km) => km > 300 && km <= 600, couleur: '#0c4ea8' },
  { id: 'long', fr: 'Plus de 600 km', en: 'Over 600 km', test: (km) => km > 600, couleur: '#14234a' },
]
const distance = (km) => DISTANCES.find((d) => d.test(km))
const METAL = { O: '#9a6f06', A: '#5b667a', B: '#9a5228' }
const A_FAIRE = '#8d95b8'
const RANG = { O: 3, A: 2, B: 1 }

/* place du nom autour de l'arrivée : la mer est à gauche */
const PLACE = {
  CALAIS: 'g', DIEPPE: 'g', 'LE HAVRE': 'g', CHERBOURG: 'g', 'MONT ST MICHEL': 'g', BREST: 'b', NANTES: 'g', 'LA ROCHELLE': 'g',
  BORDEAUX: 'g', HENDAYE: 'b', LUCHON: 'b', PERPIGNAN: 'b', MARSEILLE: 'b', NICE: 'b',
}

/* Les noms des villes, comme sur une carte papier : chacun prend sa place
   préférée, sinon une autre qui est libre. S'il n'y en a pas, il attend que
   l'on zoome. Les villes lointaines passent d'abord, elles ont de l'air. */
const COTES = ['d', 'g', 'b', 'h']
const boite = { d: (x, y, l) => [x + 10, y - 10, x + 10 + l, y + 10], g: (x, y, l) => [x - 12 - l, y - 10, x - 12, y + 10], b: (x, y, l) => [x - l / 2, y + 10, x + l / 2, y + 30], h: (x, y, l) => [x - l / 2, y - 31, x + l / 2, y - 11] }
const touche = (a, b) => a[0] < b[2] + 3 && b[0] < a[2] + 3 && a[1] < b[3] && b[1] < a[3]
/* le trait de a vers b passe-t-il sur la boîte ? */
function traverse(a, b, [x1, y1, x2, y2]) {
  for (let k = 0.04; k < 0.97; k += 0.03) {
    const x = a.x + (b.x - a.x) * k
    const y = a.y + (b.y - a.y) * k
    if (x > x1 && x < x2 && y > y1 && y < y2) return true
  }
  return false
}
function placerNoms(map, traits) {
  const { x: L0, y: H0 } = map.getSize()
  const paris = map.latLngToContainerPoint(PARIS)
  const pris = [[paris.x - 10, paris.y - 14, paris.x + 64, paris.y + 12]]
  const cadre = map.getContainer().getBoundingClientRect()
  for (const e of map.getContainer().parentElement.querySelectorAll('.ct-outils, .ct-rejouer, .ct-legende, .ct-histoire')) {
    const b = e.getBoundingClientRect()
    pris.push([b.left - cadre.left, b.top - cadre.top, b.right - cadre.left, b.bottom - cadre.top])
  }
  const villes = [...traits].map(([id, r]) => ({ id, km: r.km, nom: r.pin.getElement()?.querySelector('.ct-nom'), p: map.latLngToContainerPoint(r.pin.getLatLng()) })).filter((v) => v.nom).sort((a, b) => b.km - a.km)
  const larges = villes.map((v) => v.nom.offsetWidth)
  const pointes = villes.map((v) => ({ id: v.id, b: [v.p.x - 6, v.p.y - 6, v.p.x + 6, v.p.y + 6] }))
  villes.forEach((v, i) => {
    const { x, y } = v.p
    const pref = PLACE[v.id] ?? 'd'
    const visible = x > 0 && x < L0 && y > 0 && y < H0
    let libre = null
    let moins = Infinity
    for (const c of COTES) {
      const b = boite[c](x, y, larges[i])
      if (visible && (b[0] < 4 || b[2] > L0 - 4)) continue
      if (pris.some((q) => touche(b, q)) || pointes.some((q) => q.id !== v.id && touche(b, q.b))) continue
      const gene = villes.filter((q) => traverse(paris, q.p, b)).length + (c === pref ? 0 : 1.5)
      if (gene < moins) [libre, moins] = [c, gene]
    }
    for (const c of COTES) v.nom.classList.toggle(`ct-nom--${c}`, c === (libre ?? pref))
    v.nom.classList.toggle('est-muet', !libre)
    if (libre) pris.push(boite[libre](x, y, larges[i]))
  })
}

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const reduit = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const PROJ = L.Projection.SphericalMercator

/* angle d'un trait à l'écran : 0 vers l'est, sens des aiguilles d'une montre */
function angle(a, b) {
  const p = PROJ.project(L.latLng(a))
  const q = PROJ.project(L.latLng(b))
  return (-Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI
}

export default function Carte({ lang, data, routeParam, onOpenFleche, onOpenParticipant }) {
  const t = makeT(lang)
  const tr = pick(lang)
  const NF = lang === 'en' ? NOM_EN : NOM
  const { fleches, participants, homologations } = data

  const [montre, setMontre] = useState({ court: true, moyen: true, long: true })
  const [formules, setFormules] = useState({ O: true, A: true, B: true, reste: true })
  const [calque, setCalque] = useState({ arrivees: true, departs: false })
  const [quest, setQuest] = useState('')
  const [sel, setSel] = useState(null) // fléchard suivi
  const [actif, setActif] = useState(null) // Flèche choisie
  const [survol, setSurvol] = useState(null)
  const [tri, setTri] = useState({ cle: 'km', sens: 1 })
  const [horsLigne, setHorsLigne] = useState(false)
  const [plein, setPlein] = useState(false)
  const [planif, setPlanif] = useState(null)
  const [histo, setHisto] = useState(null) // saison affichée quand on rejoue l'histoire
  const [lecture, setLecture] = useState(false)

  const scene = useRef(null)
  const colonne = useRef(null)
  const toile = useRef(null)
  const carte = useRef(null)
  const couches = useRef({})
  const traits = useRef(new Map())
  const agir = useRef({})

  /* ------------------------------------------------------------ données */
  const chrono = useMemo(() => {
    /* le classeur est complet depuis 1997 ; ce qui précède compte dans la première saison */
    const annees = [...new Set(homologations.map((h) => h.annee))].filter((y) => y >= 1997).sort((a, b) => a - b)
    const cumul = new Map()
    const courant = new Map()
    let total = 0
    for (const y of annees) {
      let saison = 0
      for (const h of homologations) {
        if (Math.max(h.annee, annees[0]) !== y) continue
        courant.set(h.dest, (courant.get(h.dest) ?? 0) + 1)
        saison += 1
      }
      total += saison
      cumul.set(y, { parFleche: new Map(courant), total, saison })
    }
    return { annees, cumul, max: Math.max(1, ...courant.values()) }
  }, [homologations])

  const resultats = useMemo(() => {
    const q = norm(quest)
    if (q.length < 2) return []
    return participants.filter((p) => norm(`${p.nom} ${p.prenom} ${p.club}`).includes(q)).slice(0, 8)
  }, [quest, participants])

  /* meilleure formule du fléchard suivi, Flèche par Flèche */
  const siennes = useMemo(() => {
    if (!sel) return null
    const m = new Map()
    for (const h of homologations) {
      if (h.pid !== sel.id) continue
      const cur = m.get(h.dest)
      if (!cur) m.set(h.dest, { formule: h.formule, annees: [h.annee] })
      else m.set(h.dest, { formule: (RANG[h.formule] ?? 0) > (RANG[cur.formule] ?? 0) ? h.formule : cur.formule, annees: [...cur.annees, h.annee] })
    }
    return m
  }, [sel, homologations])

  const visibles = useMemo(
    () =>
      fleches.filter((f) =>
        siennes ? formules[siennes.get(f.id)?.formule ?? 'reste'] : montre[distance(f.km).id],
      ),
    [fleches, siennes, formules, montre],
  )

  const liste = useMemo(() => {
    const cle = { nom: (f) => f.nom, km: (f) => f.km, dplus: (f) => f.dplus, total: (f) => f.stats.total }[tri.cle]
    return [...visibles].sort((a, b) => {
      const [x, y] = [cle(a), cle(b)]
      return tri.sens * (typeof x === 'string' ? x.localeCompare(y, 'fr') : x - y)
    })
  }, [visibles, tri])

  const couleurDe = (f) => {
    if (!siennes) return distance(f.km).couleur
    const e = siennes.get(f.id)
    return e ? METAL[e.formule] : A_FAIRE
  }
  const choisie = actif ? fleches.find((f) => f.id === actif) : null

  /* ------------------------------------------------------------ gestes */
  function cadrerScene() {
    const bloc = scene.current
    if (!bloc || document.fullscreenElement) return
    const entete = document.querySelector('.entete')?.getBoundingClientRect().bottom ?? 0
    const ecart = bloc.getBoundingClientRect().top - entete - 12
    if (Math.abs(ecart) > 4) window.scrollTo({ top: Math.max(0, window.scrollY + ecart), behavior: reduit() ? 'auto' : 'smooth' })
  }

  const marges = () => (toile.current?.clientWidth > 700 ? { paddingTopLeft: [130, 60], paddingBottomRight: [80, 60] } : { paddingTopLeft: [26, 74], paddingBottomRight: [38, 44] })
  const cadreFrance = () => L.latLngBounds([PARIS, ...fleches.map((f) => f.coords)])

  function choisir(id) {
    const map = carte.current
    const f = fleches.find((x) => x.id === id)
    if (!map || !f) return
    quitterHistoire()
    setActif(id)
    setSurvol(null)
    colonne.current?.scrollTo?.({ top: 0 })
    cadrerScene()
    map.flyToBounds(L.latLngBounds([PARIS, f.coords]), { ...marges(), paddingBottomRight: [80, 60], maxZoom: 9, animate: !reduit(), duration: 1.1, easeLinearity: 0.2 })
  }

  function toutVoir() {
    setActif(null)
    carte.current?.flyToBounds(cadreFrance(), { ...marges(), animate: !reduit(), duration: 0.8 })
  }

  /* les départs décalés tiennent tous autour de Paris : on s'en approche */
  function montrerDeparts() {
    const vus = !calque.departs
    setCalque((x) => ({ ...x, departs: vus }))
    if (!vus) return toutVoir()
    setActif(null)
    const points = fleches.map((f) => f.depart.coords).filter(Boolean)
    carte.current?.flyToBounds(L.latLngBounds(points).pad(0.25), { animate: !reduit(), duration: 1 })
  }

  function rejouer() {
    setActif(null)
    setSel(null)
    setHisto(chrono.annees[0])
    setLecture(true)
    carte.current?.flyToBounds(cadreFrance(), { ...marges(), animate: !reduit(), duration: 0.8 })
  }

  function quitterHistoire() {
    setLecture(false)
    setHisto(null)
  }

  function pleinEcran() {
    const el = scene.current
    if (document.fullscreenElement) document.exitFullscreen?.()
    else if (el?.requestFullscreen) el.requestFullscreen().catch(() => setPlein((v) => !v))
    else setPlein((v) => !v)
  }

  /* en plein écran, le reste du site est caché : on en sort avant d'ouvrir autre chose */
  function sortirPuis(suite) {
    if (document.fullscreenElement) document.exitFullscreen?.()
    setPlein(false)
    suite()
  }

  agir.current = { choisir, survol: setSurvol }

  const trier = (cle) => setTri((x) => (x.cle === cle ? { cle, sens: -x.sens } : { cle, sens: cle === 'nom' || cle === 'km' ? 1 : -1 }))

  useEffect(() => {
    const surPlein = () => setPlein(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', surPlein)
    return () => document.removeEventListener('fullscreenchange', surPlein)
  }, [])

  useEffect(() => {
    if (!plein || document.fullscreenElement) return
    const onKey = (e) => e.key === 'Escape' && setPlein(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [plein])

  /* ------------------------------------------------------------ la carte */
  useEffect(() => {
    if (!toile.current || carte.current) return
    const map = L.map(toile.current, {
      center: CENTRE_FRANCE, zoom: 6, minZoom: 5, maxZoom: 16, zoomSnap: 0.25, zoomControl: false, attributionControl: false, scrollWheelZoom: false,
    })
    carte.current = map
    L.control.attribution({ position: 'bottomright', prefix: false }).addTo(map)

    let vivant = true
    /* fond au repos : l'étranger et la mer s'effacent, la France porte la couleur */
    let echecs = 0
    const tuiles = L.tileLayer(TUILES, { maxZoom: 18, attribution: CREDIT, className: 'ct-tuiles' })
      .on('tileerror', () => {
        echecs += 1
        if (vivant && echecs > 5) setHorsLigne(true)
      })
      .on('tileload', () => {
        echecs = 0
        if (vivant) setHorsLigne(false)
      })
      .addTo(map)
    const enLigne = () => tuiles.redraw()
    window.addEventListener('online', enLigne)

    map.createPane('france').style.zIndex = 250
    fetch(`${import.meta.env.BASE_URL}data/france.geojson`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('france'))))
      .then((geo) => {
        if (!vivant) return
        /* un voile sur tout ce qui n'est pas la France */
        const contours = geo.features[0].geometry.coordinates.map((poly) => poly[0].map(([lo, la]) => [la, lo]))
        const monde = [[72, -40], [72, 60], [20, 60], [20, -40]]
        L.polygon([monde, ...contours], { pane: 'france', interactive: false, stroke: false, fillColor: '#eef0fb', fillOpacity: 0.62, fillRule: 'evenodd' }).addTo(map)
        L.polygon(contours.map((c) => [c]), { pane: 'france', interactive: false, color: '#8d97dc', weight: 1.5, fill: false }).addTo(map)
      })
      .catch(() => {})

    couches.current = { traits: L.layerGroup().addTo(map), departs: L.layerGroup().addTo(map), noms: L.layerGroup().addTo(map) }
    L.marker(PARIS, {
      icon: L.divIcon({ className: 'ct-paris', html: '<i></i><b>Paris</b>', iconSize: [16, 16], iconAnchor: [8, 8] }),
      interactive: false, keyboard: false, zIndexOffset: 1000,
    }).addTo(map)

    /* la molette zoome seulement après un clic sur la carte */
    const el = map.getContainer()
    map.on('click focus', () => map.scrollWheelZoom.enable())
    const couper = () => map.scrollWheelZoom.disable()
    el.addEventListener('mouseleave', couper)

    let frame = 0
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => map.invalidateSize({ animate: false }))
    })
    ro.observe(el)
    map.on('zoomend moveend resize', () => placerNoms(map, traits.current))
    document.fonts?.ready.then(() => vivant && placerNoms(map, traits.current))
    map.fitBounds(cadreFrance(), { ...marges(), animate: false })

    return () => {
      vivant = false
      window.removeEventListener('online', enLigne)
      el.removeEventListener('mouseleave', couper)
      cancelAnimationFrame(frame)
      ro.disconnect()
      map.remove()
      carte.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* les 20 traits et leurs noms */
  const premierDessin = useRef(true)
  useEffect(() => {
    const map = carte.current
    if (!map) return
    const { traits: gTraits, noms } = couches.current
    gTraits.clearLayers()
    noms.clearLayers()
    traits.current.clear()
    const entree = premierDessin.current && !reduit()
    premierDessin.current = false

    visibles.forEach((f, i) => {
      const e = siennes?.get(f.id)
      const aFaire = Boolean(siennes) && !e
      const couleur = couleurDe(f)
      const base = { color: couleur, weight: aFaire ? 1.5 : 3, opacity: aFaire ? 0.8 : 1, dashArray: aFaire ? '2 7' : null }
      const ligne = [PARIS, f.coords]
      const trait = L.polyline(ligne, { ...base, interactive: false, lineCap: 'butt', className: 'ct-trait' }).addTo(gTraits)
      if (entree) {
        const el = trait.getElement()
        el?.setAttribute('pathLength', '1')
        el?.style.setProperty('--d', `${i * 30}ms`)
        el?.classList.add('est-dessine')
        el?.addEventListener('animationend', () => {
          el.classList.remove('est-dessine')
          el.removeAttribute('pathLength')
        }, { once: true })
      }
      /* un reflet qui file de Paris vers la ville */
      const flux = aFaire ? null : L.polyline(ligne, { color: '#fff', weight: 1.6, opacity: 0.9, interactive: false, className: 'ct-flux' }).addTo(gTraits)
      flux?.getElement()?.setAttribute('pathLength', '1')
      flux?.getElement()?.style.setProperty('--duree', `${(3.4 + f.km / 220).toFixed(2)}s`)
      flux?.getElement()?.style.setProperty('--d', `${1200 + ((i * 397) % 2600)}ms`)

      const survole = (m) =>
        m
          .on('mouseover', () => agir.current.survol(f.id))
          .on('mouseout', () => agir.current.survol(null))
          .on('click', (ev) => {
            L.DomEvent.stop(ev)
            agir.current.choisir(f.id)
          })
      survole(L.polyline(ligne, { color: '#000', weight: 18, opacity: 0, className: 'ct-prise' })).addTo(gTraits)

      const pin = survole(
        L.marker(f.coords, {
          icon: L.divIcon({
            className: `ct-ville${aFaire ? ' est-a-faire' : ''}`,
            html: `<svg viewBox="-16 -8 18 16" style="transform:rotate(${angle(PARIS, f.coords).toFixed(1)}deg);color:${couleur}"><path d="M0 0L-15 -6.5L-11 0L-15 6.5Z" fill="currentColor"/></svg><span class="ct-nom ct-nom--${PLACE[f.id] ?? 'd'}">${esc(f.nom)} <i>${fmt(f.km)}</i></span>`,
            iconSize: [0, 0],
          }),
          title: `Paris-${f.nom}, ${fmt(f.km)} km`,
          alt: f.nom,
          riseOnHover: true,
        }),
      )
      pin.addTo(noms)
      traits.current.set(f.id, { trait, flux, pin, base, km: f.km })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibles, siennes, fleches, lang])

  /* départs décalés autour de Paris */
  useEffect(() => {
    const map = carte.current
    if (!map) return
    const g = couches.current.departs
    g.clearLayers()
    const communes = new Map()
    for (const f of fleches) {
      if (!f.depart.coords) continue
      const c = communes.get(f.depart.commune) ?? { coords: f.depart.coords, pour: [] }
      c.pour.push(f)
      communes.set(f.depart.commune, c)
    }
    const points = [...communes].map(([nom, c]) =>
      L.circleMarker(c.coords, { radius: 4, color: '#96283f', weight: 2, fillColor: '#fff', fillOpacity: 1, className: 'ct-depart' })
        .bindTooltip(`<b>${esc(nom)}</b><br>${c.pour.map((f) => `${esc(f.nom)}, ${fmt(f.depart.km)} km`).join('<br>')}`, { direction: 'top', className: 'ct-bulle' })
        .addTo(g),
    )
    const ajuster = () => {
      const z = map.getZoom()
      points.forEach((p) => p.setRadius(z >= 9 ? 7 : z >= 7.5 ? 5 : 3))
    }
    ajuster()
    map.on('zoomend', ajuster)
    return () => map.off('zoomend', ajuster)
  }, [fleches, lang])

  useEffect(() => {
    const map = carte.current
    if (!map) return
    for (const [g, vu] of [[couches.current.departs, calque.departs && histo === null], [couches.current.noms, calque.arrivees]]) {
      if (vu && !map.hasLayer(g)) g.addTo(map)
      if (!vu && map.hasLayer(g)) map.removeLayer(g)
    }
  }, [calque, histo])

  /* Flèche survolée ou choisie : elle passe en rouge, les autres reculent */
  const phare = survol ?? actif
  useEffect(() => {
    toile.current?.classList.toggle('a-un-phare', Boolean(phare))
    for (const [id, r] of traits.current) {
      const on = id === phare
      r.trait.getElement()?.classList.toggle('est-phare', on)
      r.flux?.getElement()?.classList.toggle('est-phare', on)
      r.pin.getElement()?.classList.toggle('est-phare', on)
      if (on) {
        r.trait.bringToFront()
        r.flux?.bringToFront()
      }
    }
  }, [phare, visibles, siennes, calque, lang])

  /* rejouer l'histoire : l'épaisseur du trait suit le nombre d'homologations */
  useEffect(() => {
    toile.current?.classList.toggle('est-histoire', histo !== null)
    const etat = histo === null ? null : chrono.cumul.get(histo)
    for (const [id, r] of traits.current) {
      const compte = r.pin.getElement()?.querySelector('.ct-nom i')
      const n = etat?.parFleche.get(id) ?? 0
      r.trait.setStyle(etat ? { weight: 1 + 13 * (n / chrono.max), opacity: n ? 1 : 0.3, dashArray: null } : r.base)
      if (compte) compte.textContent = fmt(etat ? n : r.km)
    }
    if (carte.current) placerNoms(carte.current, traits.current)
  }, [histo, chrono, visibles, siennes, calque, lang])

  useEffect(() => {
    if (!lecture) return
    const fin = chrono.annees[chrono.annees.length - 1]
    const id = window.setInterval(() => {
      setHisto((y) => {
        if (y === null || y >= fin) {
          setLecture(false)
          return y ?? fin
        }
        return chrono.annees.find((a) => a > y) ?? fin
      })
    }, 800)
    return () => window.clearInterval(id)
  }, [lecture, chrono])

  /* arrivée par un lien : #/carte/DIEPPE ou #/carte/pid=… */
  useEffect(() => {
    if (!routeParam) return
    if (routeParam.includes('pid=')) {
      const id = new URLSearchParams(routeParam).get('pid')
      const p = participants.find((x) => x.id === id)
      if (p) suivre(p)
      return
    }
    const id = decodeURIComponent(routeParam.includes('=') ? new URLSearchParams(routeParam).get('fleche') || '' : routeParam)
    if (!fleches.some((f) => f.id === id)) return
    const m = window.setTimeout(() => agir.current.choisir(id), 350)
    return () => window.clearTimeout(m)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeParam, fleches, participants])

  function suivre(p) {
    setQuest('')
    setActif(null)
    quitterHistoire()
    setFormules({ O: true, A: true, B: true, reste: true })
    setSel(p)
  }

  /* ------------------------------------------------------------ affichage */
  const etat = histo === null ? null : chrono.cumul.get(histo)
  const nbFaites = siennes?.size ?? 0
  const combien = (c) => (siennes ? [...siennes.values()].filter((e) => e.formule === c).length : 0)
  const enTete = (cle, texte, num) => (
    <th scope="col" className={num ? 'num' : undefined} aria-sort={tri.cle === cle ? (tri.sens > 0 ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => trier(cle)}>{texte}</button>
    </th>
  )

  return (
    <section className="section section--page ct" aria-labelledby="h-carte">
      <div className="wrap wrap--large">
        <header className="ct-tete">
          <h1 id="h-carte" className="t-h2">{t('view.carte')}</h1>
          <div className="ct-cherche">
            <label htmlFor="ct-q">{tr('Suivre un fléchard', 'Follow a rider')}</label>
            <input
              id="ct-q" type="search" value={quest} autoComplete="off" placeholder={tr('Son code, par exemple KR-482', 'Their code, for example KR-482')}
              onChange={(e) => setQuest(e.target.value)}
            />
            {resultats.length > 0 && (
              <ul className="ac-results">
                {resultats.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => suivre(p)}>
                      <b>{nomComplet(p)}</b>
                      <span>{[p.club && nomClub(p.club, lang), tr(`${p.distinctes} parcours sur 20`, `${p.distinctes} of 20 routes`)].filter(Boolean).join(', ')}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </header>

        <div className={`ct-scene${plein ? ' est-pleine' : ''}`} ref={scene}>
          <div className="ct-colonne" ref={colonne}>
            {sel && (
              <div className="ct-suivi">
                <p>
                  <b>{sel.prenom ? `${sel.prenom} ${sel.nom}` : sel.nom}</b>
                  {tr(`${nbFaites} parcours sur ${fleches.length}, ${fmt(sel.nb)} Flèches`, `${nbFaites} of ${fleches.length} routes, ${fmt(sel.nb)} Flèches`)}
                </p>
                <button type="button" className="lien" onClick={() => sortirPuis(() => onOpenParticipant(sel.id))}>{tr('Ouvrir sa fiche', 'Open their page')}</button>
                <button type="button" className="lien" onClick={() => setSel(null)}>{tr('Ne plus suivre', 'Stop following')}</button>
              </div>
            )}
            {choisie ? (
              <Detail
                f={choisie} e={siennes?.get(choisie.id)} lang={lang} NF={NF}
                onRetour={toutVoir} onPlan={() => sortirPuis(() => setPlanif(choisie.id))} onLaureats={() => sortirPuis(() => onOpenFleche(choisie.id))}
              />
            ) : (
              <table className="ct-liste">
                <caption className="sr-only">{tr('Les 20 Flèches, un clic ouvre le détail', 'The 20 Flèches, click one for details')}</caption>
                <thead>
                  <tr>
                    {enTete('nom', 'Flèche')}
                    {enTete('km', 'km', true)}
                    {enTete('dplus', tr('Dénivelé', 'Climbing'), true)}
                    {siennes ? <th scope="col" className="num">{tr('Formule', 'Formula')}</th> : enTete('total', tr('Faites', 'Rides'), true)}
                  </tr>
                </thead>
                <tbody>
                  {liste.map((f) => {
                    const e = siennes?.get(f.id)
                    return (
                      <tr
                        key={f.id} className={survol === f.id ? 'est-phare' : undefined} style={{ '--c': couleurDe(f) }}
                        onMouseEnter={() => setSurvol(f.id)} onMouseLeave={() => setSurvol(null)} onClick={() => choisir(f.id)}
                      >
                        <th scope="row">
                          <button type="button" onFocus={() => setSurvol(f.id)} onBlur={() => setSurvol(null)}>{f.nom}</button>
                        </th>
                        <td className="num">{fmt(f.km)}</td>
                        <td className="num">{fmt(f.dplus)} m</td>
                        <td className="num">
                          {!siennes ? fmt(f.stats.total) : e ? <Badge code={e.formule} /> : <span className="muted">{tr('à faire', 'to ride')}</span>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
            {!choisie && liste.length === 0 && <p className="ct-vide">{tr('Cochez au moins une ligne de la légende.', 'Tick at least one line of the legend.')}</p>}
          </div>

          <div className="ct-carte">
            <div ref={toile} className="ct-toile" role="application" aria-label={tr('Carte des 20 Flèches de France', 'Map of the 20 Flèches de France')} />

            <div className="ct-outils" role="group" aria-label={tr('Outils de la carte', 'Map tools')}>
              <Outil nom="plus" onClick={() => carte.current?.zoomIn(1)}>{tr('Zoomer', 'Zoom in')}</Outil>
              <Outil nom="minus" onClick={() => carte.current?.zoomOut(1)}>{tr('Dézoomer', 'Zoom out')}</Outil>
              <Outil nom="crosshair" onClick={toutVoir}>{tr('Voir toute la France', 'See the whole of France')}</Outil>
              <Outil nom={plein ? 'minimize' : 'maximize'} onClick={pleinEcran}>{plein ? tr('Quitter le plein écran', 'Exit full screen') : tr('Plein écran', 'Full screen')}</Outil>
            </div>

            {horsLigne && <p className="ct-avis" role="status">{tr('Le fond de carte ne répond pas, les Flèches restent utilisables.', 'The base map is not responding; the Flèches still work.')}</p>}

            {histo === null ? (
              <button type="button" className="btn btn--primary ct-rejouer" onClick={rejouer}>
                {tr('Rejouer', 'Replay')} <span>{tr(`${chrono.annees[0]} à ${chrono.annees[chrono.annees.length - 1]}`, `${chrono.annees[0]} to ${chrono.annees[chrono.annees.length - 1]}`)}</span>
              </button>
            ) : (
              <div className="ct-histoire" role="group" aria-label={tr('Les homologations saison par saison', 'Validated rides season by season')}>
                <b className="ct-histoire__an">{histo}</b>
                <p>
                  {tr(`${fmt(etat.total)} Flèches depuis ${chrono.annees[0]}, dont ${fmt(etat.saison)} cette saison`, `${fmt(etat.total)} Flèches since ${chrono.annees[0]}, ${fmt(etat.saison)} this season`)}
                </p>
                <input
                  type="range" aria-label={tr('Saison', 'Season')} aria-valuetext={String(histo)}
                  min={0} max={chrono.annees.length - 1} value={chrono.annees.indexOf(histo)}
                  onChange={(e) => {
                    setLecture(false)
                    setHisto(chrono.annees[Number(e.target.value)])
                  }}
                />
                <button
                  type="button" className="btn btn--primary"
                  onClick={() => {
                    if (!lecture && histo >= chrono.annees[chrono.annees.length - 1]) setHisto(chrono.annees[0])
                    setLecture((v) => !v)
                  }}
                >
                  {lecture ? 'Pause' : tr('Lecture', 'Play')}
                </button>
                <button type="button" className="btn btn--secondary" onClick={quitterHistoire}>{tr('Quitter', 'Exit')}</button>
              </div>
            )}

            {histo === null && (
              <fieldset className="ct-legende">
                <legend>{siennes ? tr('Meilleure formule', 'Best formula') : tr('Distance', 'Distance')}</legend>
                {siennes
                  ? ['O', 'A', 'B', 'reste'].map((c) => (
                      <Case key={c} couleur={METAL[c] ?? A_FAIRE} pointille={c === 'reste'} coche={formules[c]} onChange={() => setFormules((x) => ({ ...x, [c]: !x[c] }))}>
                        {c === 'reste' ? tr('À faire', 'To ride') : NF[c]} <span>{c === 'reste' ? fleches.length - nbFaites : combien(c)}</span>
                      </Case>
                    ))
                  : DISTANCES.map((d) => (
                      <Case key={d.id} couleur={d.couleur} coche={montre[d.id]} onChange={() => setMontre((x) => ({ ...x, [d.id]: !x[d.id] }))}>
                        {tr(d.fr, d.en)}
                      </Case>
                    ))}
                <Case couleur="#96283f" rond coche={calque.departs} onChange={montrerDeparts}>
                  {tr('Départs décalés', 'Alternative starts')}
                </Case>
                <Case coche={calque.arrivees} onChange={() => setCalque((x) => ({ ...x, arrivees: !x.arrivees }))}>
                  {tr('Villes d’arrivée', 'Finish towns')}
                </Case>
              </fieldset>
            )}
          </div>
        </div>

        <p className="note">
          {tr(
            'Les traits vont droit de Paris à la ville d’arrivée, le vrai parcours est sur OpenRunner. Une Flèche se fait dans le sens que vous voulez.',
            'The lines run straight from Paris to the finish town; the real route is on OpenRunner. You can ride a Flèche in either direction.',
          )}
        </p>
      </div>

      {planif && <Planificateur fleches={fleches} initialId={planif} onClose={() => setPlanif(null)} />}
    </section>
  )
}

function Outil({ nom, onClick, children }) {
  return (
    <button type="button" onClick={onClick} aria-label={children} title={children}>
      <Icon name={nom} size={20} />
    </button>
  )
}

/* une ligne de légende : le trait tel qu'il est sur la carte, et sa case */
function Case({ couleur, pointille, rond, coche, onChange, children }) {
  return (
    <label>
      <input type="checkbox" checked={coche} onChange={onChange} />
      {couleur && <i className={rond ? 'est-rond' : pointille ? 'est-pointille' : undefined} style={{ color: couleur }} />}
      {children}
    </label>
  )
}

function Detail({ f, e, lang, NF, onRetour, onPlan, onLaureats }) {
  const tr = pick(lang)
  const titre = useRef(null)
  useEffect(() => {
    titre.current?.focus({ preventScroll: true })
  }, [f.id])
  const ancien = f.hist?.km && f.hist.km !== f.km
  return (
    <article className="ct-detail" aria-labelledby="ct-titre">
      <button type="button" className="lien-retour" onClick={onRetour}>
        <Icon name="chevron-left" size={20} /> {tr('Les 20 Flèches', 'All 20 Flèches')}
      </button>
      <h2 id="ct-titre" ref={titre} tabIndex={-1}>Paris-{f.nom}</h2>
      <p className="ct-detail__km">{fmt(f.km)} km, {fmt(f.dplus)} m {tr('de dénivelé', 'of climbing')}</p>
      {e && (
        <p>
          {tr('Faite en', 'Ridden in')} {[...new Set(e.annees)].join(', ')}{tr(', meilleure formule ', ', best formula ')}<Badge code={e.formule} />.
        </p>
      )}
      <div className="ct-detail__actions">
        <button type="button" className="btn btn--primary" onClick={onPlan}>{tr('Calculer mes horaires', 'Work out my times')}</button>
        <button type="button" className="btn btn--secondary" onClick={onLaureats}>{tr('Voir les fléchards', 'See the riders')}</button>
      </div>

      <table className="ct-delais">
        <caption>{tr('Délais', 'Time limits')}</caption>
        <thead>
          <tr>
            <th scope="col">{tr('Départ', 'Start')}</th>
            {['O', 'A', 'B'].map((c) => <th key={c} scope="col" className="num"><Badge code={c} /></th>)}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Paris <span>{fmt(f.km)} km</span></th>
            {['O', 'A', 'B'].map((c) => <td key={c} className="num">{f.delais[c]}</td>)}
          </tr>
          <tr>
            <th scope="row">{f.depart.commune} <span>{fmt(f.depart.km)} km</span></th>
            {['O', 'A', 'B'].map((c) => <td key={c} className="num">{f.depart.delais?.[c] ?? '—'}</td>)}
          </tr>
          <tr>
            <th scope="row">{tr('Homologuées', 'Validated')}</th>
            {['O', 'A', 'B'].map((c) => <td key={c} className="num">{fmt(f.stats[c])}</td>)}
          </tr>
        </tbody>
      </table>

      {f.controles?.length > 0 && (
        <>
          <h3>{tr('Contrôles', 'Checkpoints')}</h3>
          <ol className="ct-controles">
            <li><span>0</span>Paris</li>
            {f.controles.map((c) => (
              <li key={`${c.nom}-${c.km}`} className={c.arrivee ? 'est-arrivee' : undefined}>
                <span>{fmt(c.km)}</span>{c.nom}{c.decale && <i> {tr('(départ décalé)', '(alternative start)')}</i>}
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="ct-detail__liens">
        <a href={f.openrunner} target="_blank" rel="noreferrer">{tr('Le tracé sur OpenRunner', 'The route on OpenRunner')}</a>
        <a href={f.pdf} target="_blank" rel="noreferrer">{tr('La feuille de route (PDF)', 'The route sheet (PDF)')}</a>
      </p>
      {ancien && <p className="note">{tr(`Avant la mise à jour du parcours : ${fmt(f.hist.km)} km et ${fmt(f.hist.dplus)} m.`, `Before the route was updated: ${fmt(f.hist.km)} km and ${fmt(f.hist.dplus)} m.`)}</p>}
    </article>
  )
}
