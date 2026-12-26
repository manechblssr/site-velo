import { useLang } from '../lib/i18n.js'

export const NOM = { O: 'Or', A: 'Argent', B: 'Bronze' }
export const NOM_EN = { O: 'Gold', A: 'Silver', B: 'Bronze' }

/* Une formule s'écrit : le mot, dans l'encre de son métal. */
export default function Badge({ code }) {
  const lang = useLang()
  if (!NOM[code]) return <span className="muted">—</span>
  return <span className={`metal metal--${code}`}>{(lang === 'en' ? NOM_EN : NOM)[code]}</span>
}
