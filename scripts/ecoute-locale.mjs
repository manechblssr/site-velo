/* Chargé avant le WordPress local : l'outil de WordPress écoute sur toutes les
   cartes réseau, donc n'importe qui sur le même Wi-Fi pourrait ouvrir le
   panneau. Ici, seul cet ordinateur peut s'y connecter. */
import net from 'node:net'

const ecouter = net.Server.prototype.listen
net.Server.prototype.listen = function (...args) {
  const o = args[0]
  if (typeof o === 'number' || /^\d+$/.test(String(o))) {
    const suite = args.slice(1).filter((a) => typeof a !== 'string')
    return ecouter.call(this, Number(o), '127.0.0.1', ...suite)
  }
  if (o && typeof o === 'object' && 'port' in o) return ecouter.call(this, { ...o, host: '127.0.0.1' }, ...args.slice(1))
  return ecouter.apply(this, args)
}
