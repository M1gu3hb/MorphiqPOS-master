import { prefs } from '~/site/prefs'

// La voz del aparato: la de su sistema, en español. Lee comandas; los sonidos son de gestor.ts.

const laVoz = () => (typeof window === 'undefined' ? undefined : (window as { speechSynthesis?: SpeechSynthesis }).speechSynthesis)
export const tieneVoz = () => !!laVoz()

/** Lo dice; si ya venía hablando, espera su turno. `false`: este aparato no tiene voz. */
export function decir(texto: string, { ya = false }: { /** Calla lo anterior. */ ya?: boolean } = {}): boolean {
  const voz = laVoz()
  if (!voz) return false
  if (ya) voz.cancel()
  voz.speak(Object.assign(new SpeechSynthesisUtterance(texto), { lang: 'es-MX', rate: 0.98, volume: prefs().volumen / 100 }))
  return true
}
export const callar = () => laVoz()?.cancel()
