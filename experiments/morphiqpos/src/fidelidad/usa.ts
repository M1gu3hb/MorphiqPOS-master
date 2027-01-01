import { useMemo, useSyncExternalStore } from 'react'

import { equipo } from '~/data/personal'
import { MOTOR } from '~/site/datos/encendido'
import { NoSePudo } from '~/site/datos/gesto'
import { useFrecuentesDelMotor } from '~/site/frecuentes'
import { conGerencia } from '~/site/gerencia'
import { usePersona } from '~/site/persona'
import { pedirAutorizacion } from '~/ui/autorizar'

import { leerCara, type Guardado } from './cara/estilos'
import { almacen } from './datos/almacen'
import { DE_FABRICA } from './datos/programa'
import { puertaDelNegocio, type DeAtender, type DelNegocio } from './datos/puerta'
import type { Hecho, No, Programa, Quien } from './datos/tipos'
import { usePuertaViva } from './datos/viva'
import { dice } from './textos'

// La tarjeta de cliente frecuente en las pantallas del punto de venta: lo guardado y la puerta de quien entró.

export const useFrecuentes = () => useSyncExternalStore(almacen().oye, almacen().foto)
export function usePuertaDelNegocio(): DelNegocio {
  const yo = usePersona()
  const [id, rol] = [yo?.id ?? '', yo?.rol ?? 'cocina']
  const unica = equipo().filter((p) => p.rol === 'duena').length === 1
  return useMemo(() => puertaDelNegocio(almacen(), { id, rol }, unica), [id, rol, unica])
}

/** Lo que necesita quien atiende: si está encendida, qué se junta, cómo se ve y su puerta. */
export type EnServicio = Readonly<{ programa: Programa; cara: Guardado; puerta: DeAtender; /** Se le puede dar al cliente el enlace de la suya. */ enlaces: boolean; /** El servidor todavía no dice si está encendida. */ espera?: boolean }>
function useDeMuestra(): EnServicio {
  const { estado, cara } = useFrecuentes()
  const puerta = usePuertaDelNegocio()
  return { programa: estado.programa, cara, puerta, enlaces: false }
}
function useDelMotor(): EnServicio {
  const s = useFrecuentesDelMotor()
  const puerta = usePuertaViva()
  return useMemo(() => {
    // De las reglas, a quien atiende el servidor sólo le dice esto: lo demás lo aplica él.
    const programa: Programa = s ? { ...DE_FABRICA, encendido: s.encendido, como: s.como, enCobrar: s.enCobrar, canjea: s.canjea, visitas: { ...DE_FABRICA.visitas, cuantas: s.cuantas } } : DE_FABRICA
    return { programa, cara: leerCara(s?.cara ?? null), puerta, enlaces: s?.enlaces === true, espera: !s }
  }, [s, puerta])
}
export const useEnServicio: () => EnServicio = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? useDelMotor : useDeMuestra

type Asunto = Readonly<{ que: string; detalle?: string; motivo?: string }>
/** El PIN de gerencia, para lo que lo pide. Nulo: se arrepintió. */
async function pideGerencia(asunto: Asunto): Promise<Quien | null> {
  const firma = await pedirAutorizacion(asunto)
  const p = firma && equipo().find((x) => x.corto === firma.corto)
  return p ? { id: p.id, rol: p.rol } : null
}
type Hace<T> = (autoriza: Quien | null) => Promise<T | No>
/** Lo hace y, si pide permiso, lo pide y lo vuelve a hacer. Nulo: se arrepintió, y no pasó nada. */
export async function conPermiso<T extends Readonly<{ ok: true }> = Hecho>(asunto: Asunto, de: Programa['como'], hace: Hace<T>): Promise<T | No | null> {
  const r = await hace(null)
  if (r.ok || r.porque !== 'pide-permiso') return r
  if (!MOTOR) {
    const quien = await pideGerencia(asunto)
    return quien && hace(quien)
  }
  // El PIN viaja con lo que se pide y lo compara el servidor: si no pasa, se dice en la misma hoja.
  const queda: { es: T | No | null } = { es: null }
  const bien = await conGerencia(asunto, false, async () => {
    const otra = await hace(null)
    // Si se perdió la respuesta, quizá sí pasó: aunque cierren la hoja, no es lo mismo que arrepentirse.
    if (otra.ok || otra.nose) queda.es = otra
    if (!otra.ok) throw new NoSePudo('No se hizo', dice(otra, de), otra.porque)
  })
  return bien || !queda.es?.ok ? queda.es : null
}
export const nombreDe = (id: string) => (id === 'cliente' ? 'Con su ticket' : (equipo().find((p) => p.id === id)?.corto ?? 'Alguien'))
