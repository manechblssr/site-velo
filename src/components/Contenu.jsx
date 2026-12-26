import { useMemo } from 'react'
import { typeFichier } from '../lib/contenu.js'
import { versIci } from '../lib/acp.js'
import { useL } from '../lib/i18n.js'

/* Dessine les blocs de src/lib/contenu.js (pages et articles du club). */

const interne = (a) => a.startsWith('#/')

export function Lien({ a, children, className }) {
  const cible = versIci(a)
  if (interne(cible)) return <a className={className} href={cible}>{children}</a>
  if (cible.startsWith('mailto:')) return <a className={className} href={cible}>{children}</a>
  return <a className={className} href={cible} target="_blank" rel="noreferrer noopener">{children}</a>
}

function Texte({ t }) {
  if (t === null || t === undefined) return null
  if (typeof t === 'string') {
    if (!t.includes('\n')) return t
    return t.split('\n').flatMap((x, i) => (i ? [<br key={i} />, x] : [x]))
  }
  if (Array.isArray(t)) return t.map((x, i) => <Texte key={i} t={x} />)
  if (t.a) return <Lien a={t.a}><Texte t={t.t} /></Lien>
  if (t.b) return <strong><Texte t={t.b} /></strong>
  if (t.i) return <em><Texte t={t.i} /></em>
  if (t.x) return <sup><Texte t={t.x} /></sup>
  return null
}

function Liste({ b }) {
  const L = b.o ? 'ol' : 'ul'
  return (
    <L>
      {b.i.map((x, i) => (
        <li key={i}>
          <Texte t={x.t} />
          {x.s && [].concat(x.s).map((s, j) => <Liste key={j} b={s} />)}
        </li>
      ))}
    </L>
  )
}

function Tableau({ b }) {
  const large = Math.max(b.e?.length ?? 0, ...b.l.map((r) => r.length))
  return (
    <div className={`contenu__tab${large > 4 ? ' contenu__tab--large' : ''}`} tabIndex={0} role="group" aria-label="Tableau">
      <table>
        {b.e && (
          <thead>
            <tr>{b.e.map((c, i) => <th key={i} scope="col" colSpan={c.c}><Texte t={c.t} /></th>)}</tr>
          </thead>
        )}
        <tbody>
          {b.l.map((r, i) => (
            <tr key={i}>{r.map((c, j) => <td key={j} colSpan={c.c}><Texte t={c.t} /></td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Images({ b }) {
  // les logos et petites images gardent leur taille, les photos prennent la largeur
  const petites = b.i.every((x) => (x.l || 0) < 420)
  const n = b.i.length
  return (
    <div className={`contenu__images${petites ? ' contenu__images--petites' : ''}${n > 1 ? ' contenu__images--serie' : ''}${petites && n > 8 ? ' contenu__images--nombreuses' : ''}`}>
      {b.i.map((x, i) => {
        const img = <img src={x.src} alt={x.alt || ''} width={x.l || undefined} height={x.h || undefined} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
        return (
          <figure key={i} style={petites && x.l ? { maxWidth: x.l } : undefined}>
            {x.a ? <Lien a={x.a}>{img}</Lien> : img}
            {x.t && <figcaption><Texte t={x.t} /></figcaption>}
          </figure>
        )
      })}
    </div>
  )
}

function Documents({ b }) {
  const L = useL()
  return (
    <ul className="docs">
      {b.i.map((x, i) => {
        const type = x.d || typeFichier(x.a)
        const nom = { tableur: L('tableur', 'spreadsheet'), 'tableur en ligne': L('tableur en ligne', 'online sheet') }[type] ?? type
        return (
          <li key={i}>
            <Lien a={x.a}><Texte t={x.t} /></Lien>
            {nom && typeof nom === 'string' && <small>{nom}</small>}
          </li>
        )
      })}
    </ul>
  )
}

export default function Contenu({ blocs }) {
  const L = useL()
  /* les niveaux de titre du club sautent : on les ramène à h2, h3, h4 */
  const niveaux = useMemo(() => [...new Set(blocs.filter((b) => b.k === 'h').map((b) => b.n))].sort((a, b) => a - b), [blocs])
  return (
    <div className="contenu">
      {blocs.map((b, i) => {
        switch (b.k) {
          case 'h': {
            const H = `h${Math.min(4, 2 + niveaux.indexOf(b.n))}`
            return <H key={i}><Texte t={b.t} /></H>
          }
          case 'p': return <p key={i}><Texte t={b.t} /></p>
          case 'q': return <blockquote key={i}><Texte t={b.t} /></blockquote>
          case 'l': return <Liste key={i} b={b} />
          case 't': return <Tableau key={i} b={b} />
          case 'g': return <Images key={i} b={b} />
          case 'b': return <Documents key={i} b={b} />
          case 'e': return (
            <p key={i} className="contenu__ailleurs">
              <Lien a={b.a} className="btn btn--secondary"><Texte t={b.t || L('Ouvrir', 'Open')} /></Lien>
            </p>
          )
          default: return null
        }
      })}
    </div>
  )
}
