import type { MiAparato } from '@morphiqpos/contracts'

import { FALLAS, type Falla } from '~/data/aparatos'

import { leerMiApp, miImpresora, miSistema, miTipo, probarLoMio } from '../este-aparato'
import { personaActual } from '../persona'
import { claveNueva } from './intentos'
import { pedir } from './motor'

// ESTE APARATO SE CUENTA SOLO: qué es, qué tiene conectado y cómo salió su última prueba. Lo dice al entrar y cuando algo cambia. Si tiene
// impresora, pregunta si desde otro le pidieron probarla, la prueba y contesta. No lo pide nadie con el dedo: no alarga la sesión.

type Prueba = 'impresora' | 'cajon'
type Hecha = Readonly<{ que: Prueba; cuando: string; paso: (typeof FALLAS)[Falla]['paso']; bien: boolean }>
/** Lo último que se contó, y quién estaba: con otra persona se cuenta otra vez. */
let dicho = ''
let ultima: Hecha | null = null
/** La que ya se hizo: aunque no se haya podido contestar, no se abre dos veces el cajón. */
let atendida = ''
let preguntando = false

/** Contesta si tiene impresora. */
async function contar(): Promise<boolean> {
  const app = await leerMiApp()
  const suya = miImpresora(app)
  const impresora = suya && { ...suya, nombre: suya.nombre.trim().slice(0, 60) || 'Impresora' }
  const cuerpo = { tipo: miTipo(app.plataforma), sistema: miSistema(app.plataforma), conectado: { impresora, cajon: impresora !== null && app.perfil?.cajon != null, prueba: ultima }, sinMandar: 0 }
  const esto = JSON.stringify([personaActual()?.id, cuerpo])
  if (esto !== dicho) {
    await pedir<MiAparato>('cuento-lo-mio', cuerpo, { sola: true, clave: claveNueva() })
    dicho = esto
  }
  return impresora !== null
}
const anotar = (que: Prueba, falla: Falla | null) => void (ultima = { que, cuando: new Date().toISOString(), paso: falla ? FALLAS[falla].paso : 'sale', bien: falla === null })

/** Se probó desde su propia pantalla: también se cuenta. */
export async function probeLoMio(que: Prueba): Promise<Falla | null> {
  const falla = await probarLoMio(que)
  anotar(que, falla)
  void contar().catch(() => undefined) // Si no llegó, sale en la siguiente vuelta del vigía.
  return falla
}

/** En cada vuelta del vigía. */
export async function atenderLoMio(): Promise<void> {
  if (preguntando) return
  preguntando = true
  try {
    if (!(await contar())) return
    const { datos } = await pedir<MiAparato | null>('mi-aparato', {}, { sola: true })
    const pide = datos?.prueba
    if (!pide || pide.cuando === atendida) return
    atendida = pide.cuando
    anotar(pide.que, await probarLoMio(pide.que))
    await contar()
  } finally {
    preguntando = false
  }
}
