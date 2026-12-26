import { useEffect, useRef, useState } from 'react'
import { AVANT_1997 } from '../lib/histoire.js'
import { fmt } from '../lib/data.js'
import { useL } from '../lib/i18n.js'

const H = 320
const M = { h: 34, b: 34, g: 48, d: 8 }

/** Flèches homologuées par an depuis 1975. Avant 1997, valeurs lues sur un
    graphique du club : elles gardent une autre teinte et la mention « environ ». */
export default function GraphiqueAnnees({ annees }) {
  const L = useL()
  const ref = useRef(null)
  const [l, setL] = useState(900)
  const [vu, setVu] = useState(null)

  useEffect(() => {
    const o = new ResizeObserver(([e]) => setL(Math.max(280, Math.round(e.contentRect.width))))
    o.observe(ref.current)
    return () => o.disconnect()
  }, [])

  const points = [
    ...Object.entries(AVANT_1997).map(([an, n]) => ({ an: Number(an), n, lu: true })),
    ...annees.filter((a) => a.annee >= 1997).map((a) => ({ an: a.annee, n: a.nb })),
  ].sort((a, b) => a.an - b.an)
  const max = Math.max(...points.map((p) => p.n))
  const plafond = Math.ceil(max / 500) * 500
  const de = points[0].an
  const nb = points.at(-1).an - de + 1
  const pas = (l - M.g - M.d) / nb
  const larg = Math.min(24, Math.max(2, pas - 2))
  const x = (an) => M.g + (an - de) * pas + (pas - larg) / 2
  const y = (n) => H - M.b - (n / plafond) * (H - M.b - M.h)

  // deux valeurs écrites : le sommet et la dernière saison
  const sommet = points.reduce((a, b) => (b.n > a.n ? b : a))
  const ecrits = [sommet, points.at(-1)]
  const jalons = points.filter((p) => p.an % (l < 560 ? 10 : 5) === 0)

  const viser = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const an = de + Math.floor((e.clientX - r.left - M.g) / pas)
    setVu(points.find((p) => p.an === an) ?? null)
  }
  const auClavier = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Escape'].includes(e.key)) return
    e.preventDefault()
    if (e.key === 'Escape') return setVu(null)
    const i = vu ? points.indexOf(vu) + (e.key === 'ArrowRight' ? 1 : -1) : points.length - 1
    setVu(points[Math.max(0, Math.min(points.length - 1, i))])
  }

  return (
    <figure className="graphe">
      <ul className="graphe__legende">
        <li><i className="est-lu" />{L('1975 à 1996, lu sur un graphique du club (à 4 près)', '1975 to 1996, read off a club chart (within 4)')}</li>
        <li><i />{L('depuis 1997, palmarès informatisé', 'since 1997, computerised records')}</li>
      </ul>
      <div className="graphe__cadre" ref={ref}>
        <svg
          width={l}
          height={H}
          viewBox={`0 0 ${l} ${H}`}
          tabIndex={0}
          role="img"
          aria-label={L(
            `Flèches homologuées par an de ${de} à ${points.at(-1).an}. Sommet : ${fmt(sommet.n)} en ${sommet.an}. Dernière saison : ${fmt(points.at(-1).n)}. Le détail est dans les tableaux.`,
            `Validated Flèches per year from ${de} to ${points.at(-1).an}. Peak: ${fmt(sommet.n)} in ${sommet.an}. Latest season: ${fmt(points.at(-1).n)}. Full figures are in the tables.`,
          )}
          onPointerMove={viser}
          onPointerDown={viser}
          onPointerLeave={() => setVu(null)}
          onKeyDown={auClavier}
          onBlur={() => setVu(null)}
        >
          {Array.from({ length: plafond / 500 + 1 }, (_, i) => i * 500).map((v) => (
            <g key={v}>
              <line className="graphe__ligne" x1={M.g} x2={l - M.d} y1={y(v)} y2={y(v)} />
              <text className="graphe__axe" x={M.g - 10} y={y(v) + 5} textAnchor="end">{fmt(v)}</text>
            </g>
          ))}
          {points.map((p) => {
            const h = H - M.b - y(p.n)
            const r = Math.min(4, larg / 2, h)
            return (
              <path
                key={p.an}
                className={`graphe__barre${p.lu ? ' est-lu' : ''}${vu === p ? ' est-vu' : ''}`}
                d={`M${x(p.an)} ${H - M.b}v${-(h - r)}q0 ${-r} ${r} ${-r}h${larg - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`}
              />
            )
          })}
          {ecrits.map((p) => (
            <text key={p.an} className="graphe__valeur" x={Math.min(x(p.an) + larg / 2, l - 20)} y={y(p.n) - 9} textAnchor="middle">{fmt(p.n)}</text>
          ))}
          {jalons.map((p) => (
            <text key={p.an} className="graphe__axe" x={x(p.an) + larg / 2} y={H - 10} textAnchor="middle">{p.an}</text>
          ))}
        </svg>
        {vu && (
          <p className="graphe__bulle" role="status" style={{ left: Math.max(70, Math.min(l - 70, x(vu.an) + larg / 2)), top: y(vu.n) - 12 }}>
            <b>{vu.lu ? L('environ ', 'about ') : ''}{fmt(vu.n)}</b>
            {L('en', 'in')} {vu.an}
          </p>
        )}
      </div>
    </figure>
  )
}
