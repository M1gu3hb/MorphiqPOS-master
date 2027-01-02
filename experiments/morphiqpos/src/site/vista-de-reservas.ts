import { useMemo, useSyncExternalStore } from 'react'

import { negocio } from '~/data/negocio'
import { entornoReal, type Entorno } from '~/portal/datos/almacen'
import { entornoDeMuestra } from '~/reservar/datos'
import { caraDelPortal } from '~/reservar/datos/config'
import type { ComoSeVe } from '~/reservar/datos/muestra'
import { mapaDe, planoDe } from '~/reservar/datos/plano'
import type { Plano } from '~/reservar/datos/tipos'

import { MOTOR } from './datos/encendido'
import { alCambiarSesion, CLAVE_DEL_MAPA } from './datos/estado'
import { hayImagenes } from './datos/hay-imagenes'
import { mapaDelServidor } from './datos/mapa-vivo'
import { puestoDelMotor } from './datos/puesto-del-motor'
import { seMandaCodigo } from './datos/reservas-del-motor'

// CON QUÉ SE ARMA LA VISTA PREVIA DE «RESERVAS EN LÍNEA». Es la página de verdad contestada en memoria: en la demostración, con lo de
// muestra; con el motor, con el nombre, el mapa, la cara y la hora de este negocio.

/** El que sale en la página de verdad: el que ya está en el servidor. */
export function logoQueSale() {
  const { logo } = negocio()
  return !MOTOR || (hayImagenes() && logo?.de) ? logo : null
}

/** Lo de este negocio, puesto donde la vista previa lo lee. */
function entornoDelNegocio(): Entorno {
  const t = entornoReal()
  const deAqui: Readonly<Record<string, () => unknown>> = {
    'morphiqpos-negocio': () => ({ ...negocio(), logo: undefined, propio: true }),
    'morphiqpos-negocio-logo': () => logoQueSale(),
    'morphiqpos-portal': () => ({ guardado: puestoDelMotor().guardado }),
    [CLAVE_DEL_MAPA]: () => mapaDelServidor(),
  }
  const disco = { getItem: (k: string) => (k in deAqui ? JSON.stringify(deAqui[k]()) : null), setItem: () => undefined, removeItem: () => undefined }
  return { ...t, disco: disco as unknown as Entorno['disco'] }
}
export const entornoDeLaVista = (): Entorno => (typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? entornoDelNegocio() : entornoDeMuestra())
/** Con el motor, sus mesas salen libres (quién viene no es de la configuración) y, si no hay quien mande el código, no se pide. */
export const comoSeVe = (): ComoSeVe => (MOTOR ? { vacia: true, sinCodigo: !seMandaCodigo() } : {})
/** La cara de su portal: la que se usa mientras no ponga otra. */
export const laCaraDelPortal = () => caraDelPortal(typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? entornoDelNegocio().disco : localStorage)

/** El mapa de sus mesas. Sin lo que se cerró por hoy: eso no cambia lo que se da en línea. */
const usePlanoDelMotor = (): Plano => {
  const mapa = useSyncExternalStore(alCambiarSesion, mapaDelServidor, mapaDelServidor)
  return useMemo(() => (mapa ? planoDe(mapa) : { pisos: [], zonas: [], mesas: [] }), [mapa])
}
const usePlanoDeMuestra = (): Plano => useMemo(() => planoDe(mapaDe(localStorage)), [])
export const usePlanoDeCasa: () => Plano = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? usePlanoDelMotor : usePlanoDeMuestra
