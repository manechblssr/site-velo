import { useMemo, useState } from 'react'
import PalmaresNav from '../components/PalmaresNav.jsx'
import GraphiqueAnnees from '../components/GraphiqueAnnees.jsx'
import TotauxFleches from '../components/TotauxFleches.jsx'
import { AVANT_1997, HOMOLOGUEES_AVANT_1997, SOURCES } from '../lib/histoire.js'
import { fmt, fmtKm } from '../lib/data.js'
import { useL } from '../lib/i18n.js'

const COLS = [
  { key: 'annee', fr: 'Année', en: 'Year' },
  { key: 'nb', fr: 'Homologations', en: 'Validated rides' },
  { key: 'participants', fr: 'Fléchards', en: 'Riders' },
  { key: 'nouveaux', fr: 'Nouveaux', en: 'Newcomers' },
  { key: 'femmes', fr: 'Femmes', en: 'Women' },
  { key: 'hommes', fr: 'Hommes', en: 'Men' },
  { key: 'km', fr: 'Km', en: 'Km' },
  { key: 'O', fr: 'Or', en: 'Gold' },
  { key: 'A', fr: 'Argent', en: 'Silver' },
  { key: 'B', fr: 'Bronze', en: 'Bronze' },
]

export default function Evolution({ data }) {
  const L = useL()
  const annees = data.stats?.annees ?? []
  const [tri, setTri] = useState('annee')
  const [sens, setSens] = useState(1) // 1 : année croissante / nombre décroissant

  const liste = useMemo(() => {
    const out = [...annees]
    out.sort((a, b) => {
      const c = tri === 'annee' ? a.annee - b.annee : (b[tri] ?? 0) - (a[tri] ?? 0)
      return c * sens || a.annee - b.annee
    })
    return out
  }, [annees, tri, sens])

  /* Clic sur un en-tête : trie sur la colonne ; second clic : inverse. */
  const trierPar = (cle) => {
    if (cle === tri) setSens((x) => -x)
    else {
      setTri(cle)
      setSens(1)
    }
  }
  const enTete = ({ key, fr, en }) => {
    const actif = tri === key
    const croissant = key === 'annee' ? sens > 0 : sens < 0
    return (
      <th
        key={key}
        scope="col"
        className={`th-click${key === 'annee' ? ' th-click--left' : ' num'}${actif ? ' is-sorted' : ''}`}
        aria-sort={actif ? (croissant ? 'ascending' : 'descending') : 'none'}
      >
        <button
          type="button"
          className={`th-sort${actif ? ' is-active' : ''}`}
          onClick={() => trierPar(key)}
          title={L('Cliquer pour trier', 'Click to sort')}
        >
          {L(fr, en)}
          <span className="th-sort__ico" aria-hidden="true">
            {actif ? (croissant ? '▲' : '▼') : '↕'}
          </span>
        </button>
      </th>
    )
  }

  /* Têtes de classement : les 3 meilleures saisons pour chaque mesure. */
  const tetes = useMemo(() => {
    const top = (key) =>
      [...annees]
        .filter((a) => a[key])
        .sort((a, b) => b[key] - a[key] || a.annee - b.annee)
        .slice(0, 3)
        .map((a) => ({ nom: String(a.annee), v: a[key] }))
    return [
      [L('Plus d’homologations', 'Most validated rides'), top('nb'), fmt],
      [L('Plus de fléchards', 'Most riders'), top('participants'), fmt],
      [L('Plus de kilomètres', 'Most kilometres'), top('km'), fmtKm],
      [L('Plus de nouveaux', 'Most newcomers'), top('nouveaux'), fmt],
      [L('Plus de femmes', 'Most women'), top('femmes'), fmt],
      [L('Plus de flèches en or', 'Most gold Flèches'), top('O'), fmt],
    ]
  }, [annees, L])

  const total = (key) => annees.reduce((s, a) => s + (a[key] || 0), 0)

  return (
    <section className="section section--page" aria-labelledby="h-evolution">
      <div className="wrap">
        <PalmaresNav actif="evolution" />

        <div className="section-head section-head--row">
          <h1 id="h-evolution" className="t-h2">{L('Évolution annuelle', 'Year by year')}</h1>
        </div>

        <p className="chapeau">
          {L(
            `Environ ${fmt(Math.round((HOMOLOGUEES_AVANT_1997 + total('nb')) / 100) * 100)} Flèches ont été homologuées depuis 1954, dont ${fmt(HOMOLOGUEES_AVANT_1997)} avant 1997.`,
            `About ${fmt(Math.round((HOMOLOGUEES_AVANT_1997 + total('nb')) / 100) * 100)} Flèches have been validated since 1954, ${fmt(HOMOLOGUEES_AVANT_1997)} of them before 1997.`,
          )}
        </p>
        <GraphiqueAnnees annees={annees} />
        <p className="note">
          {L(
            'Le palmarès nominatif commence en 1997 : les listes plus anciennes sont dans les fichiers papier du club. Aucun chiffre annuel n’est connu entre 1954 et 1974.',
            'The rider-by-rider records start in 1997; older lists are in the club’s card files. No yearly figures are known between 1954 and 1974.',
          )}{' '}
          <a href={SOURCES[2008]} target="_blank" rel="noreferrer">{L('Brochure 2008 du club (PDF)', 'Club brochure, 2008 (PDF, in French)')}</a>
        </p>
        <details className="depli">
          <summary>{L('Voir les chiffres de 1975 à 1996', 'See the 1975 to 1996 figures')}</summary>
          <ul className="depli__annees">
            {Object.entries(AVANT_1997).map(([an, n]) => (
              <li key={an}><b>{an}</b> {fmt(n)}</li>
            ))}
          </ul>
        </details>

        <div className="section-head">
          <h2 className="titre-2">{L('Chaque Flèche depuis 1954', 'Each Flèche since 1954')}</h2>
        </div>
        <TotauxFleches fleches={data.fleches} />
        <p className="note">
          {L(
            'Les homologations de chaque Flèche sont numérotées à la suite depuis 1954. Le premier numéro de 1997 donne donc le total d’avant.',
            'Rides on each Flèche have been numbered in sequence since 1954, so the first number of 1997 gives the earlier total.',
          )}
        </p>

        <div className="section-head">
          <h2 className="titre-2">{L('Meilleures saisons depuis 1997', 'Best seasons since 1997')}</h2>
        </div>
        <div className="kpis kpis--records kpis--records-6">
          {tetes.map(([titre, top, format]) => (
            <div className="kpi" key={titre}>
              <b className="kpi__l">{titre}</b>
              <ol className="record-list">
                {top.map((x, i) => (
                  <li key={x.nom}>
                    <span className="record-rang">{i + 1}</span>
                    <span className="record-nom">{x.nom}</span>
                    <b className="record-v">{format(x.v)}</b>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>

        <div className="section-head">
          <h2 className="titre-2">{L('Saison par saison', 'Season by season')}</h2>
          <p className="muted palmares-hint">
            {L('Cliquez sur le haut d’une colonne pour la trier ; un second clic inverse l’ordre.', 'Click a column header to sort; click again to reverse.')}
          </p>
        </div>

        <div className="table-scroll">
          <table className="table-app table-app--evolution">
            <caption className="sr-only">{L('Statistiques annuelles des Flèches de France', 'Flèches de France yearly statistics')}</caption>
            <thead>
              <tr>{COLS.map(enTete)}</tr>
            </thead>
            <tbody>
              {liste.map((a) => (
                <tr key={a.annee}>
                  <th scope="row" className={tri === 'annee' ? 'is-sorted' : ''}>
                    {a.annee}
                  </th>
                  {COLS.slice(1).map(({ key }) => (
                    <td key={key} className={`num${tri === key ? ' is-sorted' : ''}`}>
                      {fmt(a[key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">{L('Total', 'Total')}</th>
                {COLS.slice(1).map(({ key }) => (
                  <td key={key} className="num">
                    {['participants', 'femmes', 'hommes'].includes(key) ? '—' : fmt(total(key))}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="note">
          {L(
            'Fléchards, femmes et hommes ne sont pas totalisés : un même cycliste roule souvent plusieurs saisons. Le total des nouveaux donne le nombre de cyclistes différents.',
            'Riders, women and men are not totalled: the same rider often rides several seasons. The newcomers total gives the number of distinct riders.',
          )}
        </p>
      </div>
    </section>
  )
}
