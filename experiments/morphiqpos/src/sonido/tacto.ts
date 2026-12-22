import { MOMENTOS, type MomentoId, type Peso } from '~/momentos'
import { capacidades } from '~/site/capacidades'
import { prefs } from '~/site/prefs'

import { ganancia, sonidoDesbloqueado } from './gestor'

// EL TACTO: la cuarta voz de `momento()`, junto al sonido, al fondo y a la luz. Lo que pasa también se siente en la
// mano, por peso (PLAN-APP.md, paso 1.4):
//   1 · control (una tecla, una opción, un interruptor): 8 ms, apenas un roce.
//   2 · acción (agregar, mandar a cocina, abrir una mesa): 16 ms.
//   3 · hito (un cobro, una comanda que entra, un error): dos golpes, [12, 60, 24].
//   0 · de paso (tocar un botón, abrir, cerrar): nada. El dedo ya sintió la pantalla.
//
// Las reglas son las del sonido (sonido/gestor.ts): nada antes del primer toque, nada con la pestaña oculta, y de lo
// que se pide en el mismo instante sólo vibra lo que pesa más. Mientras vibra un hito, lo de menos no lo corta.
// Panel → «Este aparato» → «Vibración»: apagada, sólo con el sonido prendido (de fábrica: «respeta el silencio del
// sonido», como dice el plan) o siempre (para quien trabaja con el sonido apagado y quiere sentirlo).
//
// Android vibra con `navigator.vibrate`. El iPhone no deja vibrar a una página; desde iOS 18, cambiar un interruptor
// del sistema (`<input type="checkbox" switch>`) da un toque del motor háptico, y eso se usa: un toque por control o
// acción, dos por hito. Se crea fuera de la vista (`display: none` en <head>: no recibe foco ni lo roba) y se quita.

type Pesado = Exclude<Peso, 0>

const PATRONES: Record<Pesado, number[]> = { 1: [8], 2: [16], 3: [12, 60, 24] }
const dura = (p: number[]) => p.reduce((a, b) => a + b, 0)

let lote: Pesado | null = null
let ocupadoHasta = 0
let pesoEnCurso: Pesado = 1

const ahora = () => performance.now()

/** ¿Vibra con lo que tiene elegido este aparato? (Sin mirar el primer toque ni la pestaña.) */
export function vibraConLoElegido(): boolean {
  const v = prefs().vibracion
  return v === 'siempre' || (v === 'conSonido' && ganancia() > 0)
}

/** Pasó un momento: si toca, vibra. Nunca lanza. */
export function vibrar(id: MomentoId) {
  const peso = MOMENTOS[id].peso
  if (peso === 0 || !sonidoDesbloqueado() || typeof document === 'undefined' || document.hidden) return
  if (!vibraConLoElegido()) return
  if (!lote) window.setTimeout(soltar, 0)
  if (!lote || peso > lote) lote = peso
}

function soltar() {
  const peso = lote
  lote = null
  if (!peso || document.hidden) return
  // El toque que apaga la vibración (o el sonido, con «Con el sonido») ya no vibra: la preferencia se guarda después
  // de que el clic pidió su momento, igual que en gestor.ts.
  if (!vibraConLoElegido()) return
  const t = ahora()
  // Un hito que todavía vibra no lo corta un control.
  if (t < ocupadoHasta && peso < pesoEnCurso) return
  pesoEnCurso = peso
  ocupadoHasta = t + dura(PATRONES[peso]) + 30
  sentir(PATRONES[peso])
}

/** Vibra el patrón como sepa este aparato. Devuelve si había con qué. */
function sentir(patron: number[]): boolean {
  const c = capacidades()
  if (c.vibrar) {
    try {
      return navigator.vibrate(patron.length === 1 ? patron[0] : patron)
    } catch {
      return false
    }
  }
  if (!c.tactoIos) return false
  // Un toque por golpe del patrón (los silencios de en medio se respetan).
  let espera = 0
  for (let i = 0; i < patron.length; i += 2) {
    window.setTimeout(tocarInterruptor, espera)
    espera += patron[i] + (patron[i + 1] ?? 0)
  }
  return true
}

function tocarInterruptor() {
  const label = document.createElement('label')
  label.ariaHidden = 'true'
  label.style.display = 'none'
  const input = document.createElement('input')
  input.type = 'checkbox'
  input.setAttribute('switch', '')
  input.tabIndex = -1
  label.append(input)
  document.head.append(label)
  label.click()
  label.remove()
}

/** Para el panel: siente un peso ahora mismo, con lo elegido o sin mirarlo (el botón «Probar» es el gesto). */
export function probarVibracion(peso: Pesado = 3): boolean {
  ocupadoHasta = 0
  return sentir(PATRONES[peso])
}
