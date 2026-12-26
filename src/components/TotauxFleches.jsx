import { TOTAL_AVANT_1997 } from '../lib/histoire.js'
import { fmt } from '../lib/data.js'
import { useL } from '../lib/i18n.js'

/** Homologations de chaque Flèche depuis 1954, avant et après l'informatisation. */
export default function TotauxFleches({ fleches }) {
  const L = useL()
  const lignes = fleches
    .map((f) => ({ f, avant: TOTAL_AVANT_1997[f.id] ?? 0, depuis: f.stats.total }))
    .sort((a, b) => b.avant + b.depuis - a.avant - a.depuis)
  const max = lignes[0].avant + lignes[0].depuis
  return (
    <table className="totaux">
      <caption className="sr-only">{L('Homologations par Flèche depuis 1954', 'Validated rides per Flèche since 1954')}</caption>
      <thead>
        <tr>
          <th scope="col">Flèche</th>
          <th scope="col" className="totaux__plan"><span className="sr-only">{L('Comparaison', 'Comparison')}</span></th>
          <th scope="col" className="num"><i className="est-lu" />{L('1954 à 1996', '1954 to 1996')}</th>
          <th scope="col" className="num"><i />{L('depuis 1997', 'since 1997')}</th>
          <th scope="col" className="num">Total</th>
        </tr>
      </thead>
      <tbody>
        {lignes.map(({ f, avant, depuis }) => (
          <tr key={f.id}>
            <th scope="row"><a href={`#/carte/${f.id}`}>{f.nom}</a></th>
            <td className="totaux__plan" aria-hidden="true">
              <span style={{ width: `${(avant / max) * 100}%` }} className="est-lu" />
              <span style={{ width: `${(depuis / max) * 100}%` }} />
            </td>
            <td className="num" data-l={L('1954 à 1996', '1954 to 1996')}>{fmt(avant)}</td>
            <td className="num" data-l={L('depuis 1997', 'since 1997')}>{fmt(depuis)}</td>
            <td className="num"><b>{fmt(avant + depuis)}</b></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
