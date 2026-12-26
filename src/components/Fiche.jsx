import { useMemo } from 'react'
import PagePleine from './PagePleine.jsx'
import Badge, { NOM, NOM_EN } from './Badge.jsx'
import RoueFleches from './RoueFleches.jsx'
import { makeT, pick, nomClub } from '../lib/i18n.js'
import { fmt, fmtDate, nomComplet, downloadCSV, nomTranche } from '../lib/data.js'

/* La fiche d'un fléchard, sur toute la page : la roue des 20 Flèches d'un côté,
   son palmarès en une phrase de l'autre, puis ses saisons. */

const RANG = { O: 3, A: 2, B: 1 }
const METAUX = ['O', 'A', 'B']

export default function Fiche({ lang, data, participant, onFleche, onClose }) {
  const t = makeT(lang)
  const L = pick(lang)
  const { homologations, fleches, defis, meta } = data
  const p = participant

  const mes = useMemo(
    () => homologations.filter((h) => h.pid === p.id).sort((a, b) => a.annee - b.annee),
    [homologations, p.id],
  )

  const s = useMemo(() => {
    const faits = new Map()
    const fo = { O: 0, A: 0, B: 0 }
    const saisons = new Map()
    let km = 0
    let dplus = 0
    for (const h of mes) {
      km += h.km || 0
      dplus += h.dplus || 0
      if (fo[h.formule] !== undefined) fo[h.formule] += 1
      const cur = faits.get(h.dest)
      if (!cur) faits.set(h.dest, { formule: h.formule, n: 1 })
      else faits.set(h.dest, { formule: (RANG[h.formule] ?? 0) > (RANG[cur.formule] ?? 0) ? h.formule : cur.formule, n: cur.n + 1 })
      if (!saisons.has(h.annee)) saisons.set(h.annee, { O: [], A: [], B: [], km: 0 })
      const an = saisons.get(h.annee)
      ;(an[h.formule] ?? an.B).push(h.dest)
      an.km += h.km || 0
    }
    return { km, dplus, fo, faits, nb: mes.length, saisons: [...saisons].reverse() }
  }, [mes])

  const reste = fleches.filter((f) => !s.faits.has(f.id))
  const express = defis.express.find((e) => e.c === p.id)
  const colonnes = METAUX.filter((c) => s.fo[c])
  const nomFleche = (id) => fleches.find((f) => f.id === id)?.nom ?? id
  const premiere = mes[0]?.annee
  const derniere = mes[mes.length - 1]?.annee

  const exportCSV = () =>
    downloadCSV(
      `palmares-${nomComplet(p).replace(/\s+/g, '-')}.csv`,
      [
        { label: L('Saison', 'Season'), value: (h) => h.annee },
        { label: 'Flèche', value: (h) => nomFleche(h.dest) },
        { label: L('Distance (km)', 'Distance (km)'), value: (h) => h.km },
        { label: L('D+ (m)', 'Elevation gain (m)'), value: (h) => h.dplus },
        { label: L('Formule', 'Formula'), value: (h) => (lang === 'en' ? NOM_EN : NOM)[h.formule] },
      ],
      mes,
    )

  const quand = premiere === derniere ? L(`en ${premiere}`, `in ${premiere}`) : L(`de ${premiere} à ${derniere}`, `from ${premiere} to ${derniere}`)
  const s_ = s.nb > 1 ? 's' : ''

  return (
    <PagePleine titre="fiche-titre" retour={L('Retour au palmarès', 'Back to the records')} onClose={onClose}>

      <div className="wrap fp__corps">
        <header className="fp__tete">
          <h2 id="fiche-titre">{p.prenom ? `${p.prenom} ${p.nom}` : p.nom}</h2>
          <p className="fp__phrase">
            {L(
              `${fmt(s.nb)} Flèche${s_} homologuée${s_} ${quand}, soit ${fmt(s.km)} km et ${fmt(s.dplus)} m de dénivelé.`,
              `${fmt(s.nb)} Flèche${s_} validated ${quand}: ${fmt(s.km)} km and ${fmt(s.dplus)} m of climbing.`,
            )}
          </p>

          <dl className="fp__metaux">
            {METAUX.map((c) => (
              <div key={c} className={s.fo[c] ? undefined : 'est-nul'}>
                <dt><Badge code={c} /></dt>
                <dd>{s.fo[c]}</dd>
              </div>
            ))}
          </dl>

          <p>
            {p.complete ? (
              <>
                <b className="mention">{L('La Complète', 'The Complete')}</b>
                {L(' : les 20 parcours sont faits.', ': all 20 routes ridden.')}
                {express && (
                  <>
                    {' '}
                    {express.jours
                      ? L(`Dont 20 en ${express.jours} jours en ${express.annee}, une Complète express.`, `Including all 20 in ${express.jours} days in ${express.annee}, an Express Complete.`)
                      : L(`Dont 20 dans la seule saison ${express.annee}, une Complète express.`, `Including all 20 in the ${express.annee} season, an Express Complete.`)}
                  </>
                )}
              </>
            ) : (
              <>
                {L(`${s.faits.size} parcours sur ${fleches.length}. `, `${s.faits.size} of ${fleches.length} routes. `)}
                {reste.length <= 8
                  ? L(`Pour La Complète, il reste ${reste.map((f) => f.nom).join(', ')}.`, `Still to ride for The Complete: ${reste.map((f) => f.nom).join(', ')}.`)
                  : L(`Il en reste ${reste.length} pour La Complète.`, `${reste.length} still to ride for The Complete.`)}
              </>
            )}
          </p>

          {(p.club || (p.tranche && nomTranche(p.tranche, lang))) && (
            <p>{[p.club && nomClub(p.club, lang), p.fede, p.tranche && nomTranche(p.tranche, lang)].filter(Boolean).join(', ')}</p>
          )}
          {p.anonyme && (
            <p className="fp__code">
              {L('Ce fléchard apparaît sous un code tant qu’il n’a pas accepté que son nom soit affiché. ', 'This rider appears as a code until they agree to show their name. ')}
              <a href="#/confidentialite">{L('C’est vous ?', 'Is this you?')}</a>
            </p>
          )}

          <div className="fp__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                onClose()
                window.location.hash = `#/carte/pid=${p.id}`
              }}
            >
              {L('Voir ses Flèches sur la carte', 'See these Flèches on the map')}
            </button>
            <button type="button" className="btn btn--discret" onClick={exportCSV}>
              {t('f.export')}
            </button>
          </div>
        </header>

        <figure className="fp__roue">
          <RoueFleches fleches={fleches} faits={s.faits} lang={lang} onFleche={onFleche} />
          <figcaption>
            {L(
              'Les villes sont rangées comme sur la médaille des Flèches. La jante prend le métal de la meilleure formule obtenue, le chiffre compte les passages.',
              'Towns sit in the same order as on the Flèches medal. The rim takes the metal of the best formula achieved; the figure counts repeat rides.',
            )}
          </figcaption>
        </figure>

        <section className="fp__saisons" aria-labelledby="fiche-saisons">
          <h3 id="fiche-saisons" className="titre-2">{L('Saison par saison', 'Season by season')}</h3>
          <table className="saisons">
            <thead>
              <tr>
                <th scope="col">{L('Saison', 'Season')}</th>
                {colonnes.map((c) => (
                  <th key={c} scope="col"><Badge code={c} /></th>
                ))}
                <th scope="col" className="num">{L('Distance', 'Distance')}</th>
              </tr>
            </thead>
            <tbody>
              {s.saisons.map(([annee, an]) => (
                <tr key={annee}>
                  <th scope="row">{annee}</th>
                  {colonnes.map((c) => (
                    <td key={c} data-c={c} data-label={(lang === 'en' ? NOM_EN : NOM)[c]} className={an[c].length ? undefined : 'est-vide'}>
                      {an[c].map((id, i) => (
                        <span key={`${id}-${i}`}>
                          <button type="button" className="lien" onClick={() => onFleche(id)}>{nomFleche(id)}</button>
                          {i < an[c].length - 1 && ', '}
                        </span>
                      ))}
                    </td>
                  ))}
                  <td className="num">{fmt(an.km)} km</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="note">
            {L(`Homologations enregistrées depuis 1997, données du ${fmtDate(meta.build)}.`, `Validated rides recorded since 1997, data as of ${fmtDate(meta.build)}.`)}
          </p>
        </section>
      </div>
    </PagePleine>
  )
}
