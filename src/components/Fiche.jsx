import { useEffect, useMemo, useRef, useState } from 'react'
import Badge from './Badge.jsx'
import Icon from './Icon.jsx'
import { makeT, pick, nomClub } from '../lib/i18n.js'
import { fmt, fmtDate, nomComplet, downloadCSV, nomFormule, nomTranche } from '../lib/data.js'

/*
   Fiche palmarès d'un cycliste — tiroir latéral.
   En-tête d'identité + anneau de progression, chiffres clés, répartition
   des formules, puis deux onglets : la grille des 20 Flèches et la
   chronologie des homologations groupée par année.
*/

const RANG = { O: 3, A: 2, B: 1 }

function Anneau({ n, total, L }) {
  const r = 34
  const c = 2 * Math.PI * r
  const pct = Math.min(1, n / total)
  return (
    <div className="fx-ring" role="img" aria-label={L(`${n} flèches distinctes sur ${total}`, `${n} distinct Flèches out of ${total}`)}>
      <svg viewBox="0 0 80 80" width="88" height="88" aria-hidden="true">
        <circle cx="40" cy="40" r={r} className="fx-ring__bg" />
        <circle
          cx="40"
          cy="40"
          r={r}
          className="fx-ring__fg"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          style={{ '--c': c }}
        />
      </svg>
      <span className="fx-ring__txt">
        <b>{n}</b>
        <i>/ {total}</i>
      </span>
    </div>
  )
}

export default function Fiche({ lang, data, participant, onFleche, onClose }) {
  const t = makeT(lang)
  const L = pick(lang)
  const NOM = (c) => nomFormule(c, lang)
  const box = useRef(null)
  const retour = useRef(null)
  const [onglet, setOnglet] = useState('fleches')

  const { homologations, fleches, defis, meta } = data
  const p = participant

  const mes = useMemo(
    () =>
      homologations
        .filter((h) => h.pid === p.id)
        .sort((a, b) => a.annee - b.annee),
    [homologations, p.id],
  )

  const s = useMemo(() => {
    const parDest = new Map()
    const nbDest = new Map()
    let km = 0
    let dplus = 0
    const fo = { O: 0, A: 0, B: 0 }
    for (const h of mes) {
      km += h.km || 0
      dplus += h.dplus || 0
      if (fo[h.formule] !== undefined) fo[h.formule] += 1
      nbDest.set(h.dest, (nbDest.get(h.dest) ?? 0) + 1)
      const cur = parDest.get(h.dest)
      if (!cur || (RANG[h.formule] ?? 0) > (RANG[cur.formule] ?? 0)) parDest.set(h.dest, h)
    }
    const annees = [...new Set(mes.map((h) => h.annee))].sort()
    const parAnnee = new Map()
    for (const h of [...mes].reverse()) {
      if (!parAnnee.has(h.annee)) parAnnee.set(h.annee, [])
      parAnnee.get(h.annee).push(h)
    }
    return { km, dplus, fo, parDest, nbDest, nb: mes.length, annees, parAnnee }
  }, [mes])

  const manquantes = fleches.filter((f) => !s.parDest.has(f.id))
  const laComplete = p.complete
  const express = defis.express.find((e) => e.c === p.id)
  /* un code garde ses deux lettres, un nom donne ses initiales */
  const initiales = (p.anonyme ? p.code : nomComplet(p).split(/[\s-]+/).reverse().map((w) => w[0]).join('')).slice(0, 2).toUpperCase()
  const maxFo = Math.max(1, s.fo.O, s.fo.A, s.fo.B)

  /* modale : focus piégé, Escape, défilement de fond suspendu */
  useEffect(() => {
    retour.current = document.activeElement
    box.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'Tab' && box.current) {
        const f = box.current.querySelectorAll(
          'a[href], button:not([disabled]), input, select, [tabindex]:not([tabindex="-1"])',
        )
        if (!f.length) return
        const first = f[0]
        const last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      retour.current?.focus?.()
    }
  }, [onClose])

  const exportCSV = () =>
    downloadCSV(
      `palmares-${nomComplet(p).replace(/\s+/g, '-')}.csv`,
      [
        { label: L('Saison', 'Season'), value: (h) => h.annee },
        { label: L('Flèche', 'Flèche'), value: (h) => h.dest },
        { label: L('Distance (km)', 'Distance (km)'), value: (h) => h.km },
        { label: L('D+ (m)', 'Elevation gain (m)'), value: (h) => h.dplus },
        { label: L('Formule', 'Formula'), value: (h) => h.formule },
      ],
      mes,
    )

  const voirCarte = () => {
    onClose()
    window.location.hash = `#/carte/pid=${p.id}`
  }

  const nomFleche = (id) => fleches.find((f) => f.id === id)?.nom ?? id

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <div
        className="drawer fx"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fiche-titre"
        tabIndex={-1}
        ref={box}
      >
        <header className="fx-hero">
          <button type="button" className="fx-close" onClick={onClose} aria-label={t('nav.close')}>
            <Icon name="x" size={18} />
          </button>
          <div className="fx-hero__id">
            <span className="fx-avatar" aria-hidden="true">
              {initiales}
            </span>
            <div className="fx-hero__txt">
              <p className="fx-kicker">
                <Icon name="bike" size={14} />
                {L(p.sexe === 'F' ? 'Flécharde' : 'Fléchard', 'Flèches rider')}
                {p.premiereAnnee ? L(` depuis ${p.premiereAnnee}`, ` since ${p.premiereAnnee}`) : ''}
              </p>
              <h2 id="fiche-titre" className="fx-nom">
                {p.prenom ? <>{p.prenom} <span>{p.nom}</span></> : <span>{p.nom}</span>}
              </h2>
              <div className="fx-tags">
                {laComplete && (
                  <span className="fx-tag fx-tag--or">
                    <Icon name="trophy" size={13} /> {L('La Complète', 'The Complete')}
                  </span>
                )}
                {express && (
                  <span className="fx-tag fx-tag--or">
                    <Icon name="zap" size={13} /> {L('Complète express', 'Express Complete')} {express.annee}
                  </span>
                )}
                {s.nb === 1 && (
                  <span className="fx-tag">
                    <Icon name="sparkles" size={13} /> {L('Néophyte', 'First-timer')}
                  </span>
                )}
              </div>
            </div>
            <Anneau n={s.parDest.size} total={fleches.length} L={L} />
          </div>

          <ul className="fx-infos">
            {p.anonyme && (
              <li>
                <Icon name="eye-off" size={15} />
                <span>{L('Fléchard anonyme : son nom reste masqué tant qu’il n’a pas donné son accord.', 'Anonymous rider: the name stays hidden until they give their consent.')}</span>
              </li>
            )}
            {p.club && (
              <li>
                <Icon name="building" size={15} />
                <span>{[nomClub(p.club, lang), p.fede].filter(Boolean).join(' · ')}</span>
              </li>
            )}
            {p.tranche && nomTranche(p.tranche, lang) && (
              <li>
                <Icon name="users" size={15} />
                <span>{nomTranche(p.tranche, lang)}</span>
              </li>
            )}
          </ul>

          {express && (
            <div className="fx-express">
              <p className="fx-express__t">
                <Icon name="zap" size={15} />
                <b>
                  {L('Complète express — 20 Flèches en 12 mois', 'Express Complete — 20 Flèches in 12 months')}
                </b>
              </p>
              <p className="fx-express__d">
                {express.jours
                  ? L(`Bouclée en ${express.jours} jours, saison ${express.annee}.`, `Completed in ${express.jours} days, ${express.annee} season.`)
                  : L(`Dans la seule saison ${express.annee}.`, `Within the ${express.annee} season alone.`)}
              </p>
            </div>
          )}

          <div className="fx-actions">
            <button type="button" className="btn btn--primary btn--sm" onClick={voirCarte}>
              <Icon name="map" size={15} /> {L('Voir son parcours sur la carte', 'See their rides on the map')}
            </button>
            <button type="button" className="btn btn--secondary btn--sm" onClick={exportCSV}>
              <Icon name="download" size={15} /> {t('f.export')}
            </button>
          </div>
        </header>

        <div className="fx-body">
          <div className="fx-kpis">
            <div className="fx-kpi">
              <Icon name="medal" size={18} />
              <b>{fmt(s.nb)}</b>
              <span>{s.nb > 1 ? L('homologations', 'validated rides') : L('homologation', 'validated ride')}</span>
            </div>
            <div className="fx-kpi">
              <Icon name="ruler" size={18} />
              <b>{fmt(s.km)}</b>
              <span>{L('kilomètres', 'kilometres')}</span>
            </div>
            <div className="fx-kpi">
              <Icon name="mountain" size={18} />
              <b>{fmt(s.dplus)}</b>
              <span>{L('mètres de D+', 'metres climbed')}</span>
            </div>
            <div className="fx-kpi">
              <Icon name="calendar" size={18} />
              <b>
                {s.annees.length > 1
                  ? `${s.annees[0]}–${String(s.annees[s.annees.length - 1]).slice(2)}`
                  : s.annees[0] ?? '—'}
              </b>
              <span>
                {s.annees.length}{' '}
                {s.annees.length > 1 ? L('saisons', 'seasons') : L('saison', 'season')}
              </span>
            </div>
          </div>

          <div className="fx-fo" aria-label={L('Répartition des formules', 'Formula breakdown')}>
            {['O', 'A', 'B'].map((c) => (
              <div key={c} className={`fx-fo__row fx-fo__row--${c}`}>
                <Badge code={c} />
                <span className="fx-fo__bar">
                  <i style={{ width: `${(s.fo[c] / maxFo) * 100}%` }} />
                </span>
                <b>{s.fo[c]}</b>
              </div>
            ))}
          </div>

          <div className="fx-tabs" role="tablist" aria-label={L('Palmarès', 'Record')}>
            <button
              type="button"
              role="tab"
              id="fx-tab-fleches"
              aria-selected={onglet === 'fleches'}
              aria-controls="fx-panel"
              onClick={() => setOnglet('fleches')}
            >
              <Icon name="grid" size={15} /> {L('Les 20 Flèches', 'The 20 Flèches')}
              <span className="fx-tabs__n">{s.parDest.size}</span>
            </button>
            <button
              type="button"
              role="tab"
              id="fx-tab-chrono"
              aria-selected={onglet === 'chrono'}
              aria-controls="fx-panel"
              onClick={() => setOnglet('chrono')}
            >
              <Icon name="history" size={15} /> {L('Chronologie', 'Timeline')}
              <span className="fx-tabs__n">{s.nb}</span>
            </button>
          </div>

          <div
            id="fx-panel"
            role="tabpanel"
            aria-labelledby={onglet === 'fleches' ? 'fx-tab-fleches' : 'fx-tab-chrono'}
            className="fx-panel"
            key={onglet}
          >
            {onglet === 'fleches' ? (
              <>
                <div className="fx-grid">
                  {fleches.map((f, i) => {
                    const h = s.parDest.get(f.id)
                    const n = s.nbDest.get(f.id) ?? 0
                    return (
                      <button
                        key={f.id}
                        type="button"
                        style={{ '--i': i }}
                        className={`fx-cell${h ? ` fx-cell--ok fx-cell--${h.formule}` : ''}`}
                        onClick={() => h && onFleche(f.id)}
                        disabled={!h}
                        title={
                          h
                            ? L(
                                `${f.nom} — meilleure formule ${NOM(h.formule) ?? '—'}, ${n} fois`,
                                `${f.nom} — best formula ${NOM(h.formule) ?? '—'}, ${n} time${n > 1 ? 's' : ''}`,
                              )
                            : L(`${f.nom} — à réaliser`, `${f.nom} — still to ride`)
                        }
                      >
                        <span className="fx-cell__ico">
                          <Icon name={h ? 'check' : 'circle'} size={13} strokeWidth={h ? 3 : 2} />
                        </span>
                        <b>{f.nom}</b>
                        <span className="fx-cell__meta">
                          {h ? (
                            <>
                              {NOM(h.formule) ?? '—'} · {h.annee}
                              {n > 1 && <em>×{n}</em>}
                            </>
                          ) : (
                            `${fmt(f.km)} km`
                          )}
                        </span>
                      </button>
                    )
                  })}
                </div>
                {manquantes.length > 0 ? (
                  <p className="fx-note">
                    <Icon name="flag" size={14} />{' '}
                    {L(
                      `Encore ${manquantes.length} flèche${manquantes.length > 1 ? 's' : ''} pour La Complète.`,
                      `${manquantes.length} more Flèche${manquantes.length > 1 ? 's' : ''} to go for The Complete.`,
                    )}
                  </p>
                ) : (
                  <p className="fx-note fx-note--ok">
                    <Icon name="trophy" size={14} /> {L('Les 20 Flèches sont validées.', 'All 20 Flèches are validated.')}
                  </p>
                )}
              </>
            ) : (
              <ol className="fx-chrono">
                {[...s.parAnnee.entries()].map(([annee, liste]) => (
                  <li key={annee} className="fx-year">
                    <p className="fx-year__h">
                      <b>{annee}</b>
                      <span>
                        {liste.length} {liste.length > 1 ? L('flèches', 'Flèches') : L('flèche', 'Flèche')} ·{' '}
                        {fmt(liste.reduce((a, h) => a + (h.km || 0), 0))} km
                      </span>
                    </p>
                    <ul>
                      {liste.map((h, i) => (
                        <li key={`${h.dest}-${i}`} className={`fx-ev fx-ev--${h.formule}`}>
                          <span className="fx-ev__dot" aria-hidden="true" />
                          <div className="fx-ev__main">
                            <button type="button" className="fx-ev__nom" onClick={() => onFleche(h.dest)}>
                              {nomFleche(h.dest)}
                            </button>
                            <span className="fx-ev__meta">
                              <Icon name="ruler" size={12} /> {fmt(h.km)} km
                              <Icon name="mountain" size={12} /> {fmt(h.dplus)} m
                            </span>
                          </div>
                          <div className="fx-ev__side">
                            <Badge code={h.formule} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <p className="fx-foot">
            <Icon name="info" size={13} />{' '}
            {L(
              `Homologations enregistrées depuis 1997. Base du ${fmtDate(meta.build)}.`,
              `Validated rides recorded since 1997. Data as of ${fmtDate(meta.build)}.`,
            )}
          </p>
        </div>
      </div>
    </>
  )
}
