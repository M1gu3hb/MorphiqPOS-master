import { avisar } from '~/ui/aviso'

import { preguntaAntes } from './antes-de-salir'
import { useDemostracion } from './datos/lado'
import { pasarAlOtro } from './datos/otro-negocio'
import type { DemostracionEnPantalla } from '@morphiqpos/contracts'
import { setPersonal, usePrefs } from './prefs'

// EL MODO AUTOMÁTICO, como lo ven el menú de Demostración y su sección del panel. Sin motor es una preferencia de este aparato y lo mueve
// `cocina-simulada.ts`. Con motor es en cuál de los dos negocios de la demostración se está (datos/lado.ts), y sus ventas son de verdad.

type ModoAutomatico = Readonly<{
  /** En un negocio de verdad no existe. */
  hay: boolean
  prendido: boolean
  cambiando: boolean
  /** Una línea: qué pasa ahora. */
  nota: string
  cambiar: (prendido: boolean) => void
}>

const NOTA = { si: 'Cocina y salón se mueven solos', no: 'Sólo se mueve lo que haces tú' } as const

function deEsteAparato(): ModoAutomatico {
  const { modoAutomatico: prendido } = usePrefs()
  return { hay: true, prendido, cambiando: false, nota: prendido ? NOTA.si : NOTA.no, cambiar: (si) => setPersonal('modoAutomatico', si) }
}

/** Por qué está en pausa, y qué hacer. */
export const EN_PAUSA: Readonly<Record<NonNullable<DemostracionEnPantalla['detenida']>, string>> = {
  sin_caja: 'En pausa: no le queda lugar para abrir su caja. Cierra una y sigue solo.',
  sin_carta: 'En pausa: la carta no tiene platillos que se puedan pedir.',
  sin_equipo: 'En pausa: falta quien atienda, cocine, cobre o autorice.',
  sin_mesas: 'En pausa: no hay mesas donde sentar a nadie.',
}

function delNegocio(): ModoAutomatico {
  const { lado, como, cambiando } = useDemostracion()
  const prendido = lado === 'viva'
  const comoVa = como?.detenida ? EN_PAUSA[como.detenida] : como?.seAtrasa ? 'Poniendo al día las ventas' : NOTA.si
  const nota = cambiando ? 'Cambiando de negocio…' : prendido ? comoVa : NOTA.no
  const pasar = async (si: boolean) => {
    const r = await pasarAlOtro(si ? 'viva' : 'mano')
    if (!r.ok) avisar({ titulo: si ? 'El modo automático no se prendió' : 'El modo automático no se apagó', detalle: r.porque, tono: 'alerta' })
  }
  const cambiar = (si: boolean) => {
    const seguir = () => void pasar(si)
    if (!preguntaAntes(seguir)) seguir()
  }
  return { hay: lado !== null, prendido, cambiando, nota, cambiar }
}

export const useModoAutomatico: () => ModoAutomatico = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? delNegocio : deEsteAparato
