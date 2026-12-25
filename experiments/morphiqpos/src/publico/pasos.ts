// EL TELÉFONO COMPROBADO, el paso a paso. Puro: ni pantalla ni red. Lo usan las páginas públicas (la tarjeta de cliente
// frecuente y las reservaciones en línea). Quien contesta es la `PuertaTelefono`: aquí, el ejemplo (`ejemplo.ts`); en el
// servidor, `telefono-codigo` y `telefono-comprobar` (firmas/comun-telefono.ts), con estos mismos nombres y topes.

import { limpiaTelefono, sirveTelefono } from './telefono'

const MINUTO = 60_000
/** El servidor los vuelve a revisar todos: del navegador no se cree nada. */
export const TOPES_CODIGO = { cifras: 6, dura: 10 * MINUTO, intentos: 5, otroEn: 30_000, porTelefonoHora: 3, porTelefonoDia: 6, porAparatoDia: 6, porRedHora: 20, porNegocioHora: 200 } as const

export type PorqueNo = 'telefono' | 'codigo-malo' | 'codigo-vencido' | 'espera' | 'robot' | 'sin-red' | 'fallo'
export type No = Readonly<{ ok: false; porque: PorqueNo; /** Segundos. */ espera?: number; /** Intentos que quedan. */ quedan?: number }>
export type R<T> = Readonly<{ ok: true } & T> | No

/** `vence` y `otroEn` son horas (ms). La respuesta es la misma exista o no ese teléfono, y esté bloqueado o no. */
export type Envio = Readonly<{ envio: string; /** Los últimos dos números. */ a: string; vence: number; otroEn: number; /** Sólo en la demostración: aquí no sale ningún mensaje. */ ejemplo?: string }>
export interface PuertaTelefono {
  /** `intento`: repetido, contesta lo mismo y no manda otro mensaje. `reto`: se revisa ANTES de mandar nada. */
  readonly codigo: (p: { telefono: string; reto: string; intento: string }) => Promise<R<Envio>>
  /** Deja el aparato comprobado en ese negocio. */
  readonly comprobar: (envio: string, codigo: string) => Promise<R<{ a: string }>>
}

export type Paso = Readonly<{ paso: 'telefono' | 'codigo' | 'listo'; telefono: string; codigo: string; envio: Envio | null; ocupado: boolean; mal: No | null }>
export const INICIO: Paso = { paso: 'telefono', telefono: '', codigo: '', envio: null, ocupado: false, mal: null }
export type Cambio =
  | { que: 'telefono' | 'codigo'; texto: string }
  | { que: 'pidiendo' | 'comprobando' | 'cambiar' | 'listo' }
  | { que: 'enviado'; envio: Envio }
  | { que: 'fallo'; no: No }

/** De un mensaje pegado entero saca sólo el código: «Tu código es 482 913.» */
export const limpiaCodigo = (texto: string) => texto.replace(/\D/g, '').slice(0, TOPES_CODIGO.cifras)

export function siguiente(s: Paso, c: Cambio): Paso {
  switch (c.que) {
    case 'telefono':
      return { ...s, telefono: limpiaTelefono(c.texto), mal: null }
    case 'codigo':
      return s.ocupado ? s : { ...s, codigo: limpiaCodigo(c.texto), mal: null }
    case 'pidiendo':
    case 'comprobando':
      return s.ocupado ? s : { ...s, ocupado: true, mal: null }
    case 'enviado':
      return { ...s, paso: 'codigo', envio: c.envio, codigo: '', ocupado: false, mal: null }
    case 'fallo':
      return { ...s, ocupado: false, mal: c.no, codigo: c.no.porque === 'sin-red' ? s.codigo : '' }
    case 'cambiar':
      return { ...INICIO, telefono: s.telefono }
    case 'listo':
      return { ...s, paso: 'listo', ocupado: false, mal: null }
  }
}

export const puedePedir = (s: Paso) => !s.ocupado && sirveTelefono(s.telefono)

/** Segundos. Más que esto ya no es esperar tantito. */
const LARGA = 300
const cuanto = (segundos: number) => {
  const m = Math.ceil(segundos / 60)
  return segundos < 60 ? `${segundos} segundos` : m < 60 ? `${m} minutos` : `${Math.ceil(m / 60)} horas`
}
/** La frase la pone la página; el servidor sólo manda `porque`. */
export function dice(no: No): string {
  switch (no.porque) {
    case 'telefono':
      return 'Revisa el número: son diez cifras.'
    case 'codigo-malo':
      return `Ese no es el código.${no.quedan ? ` Te ${no.quedan === 1 ? 'queda 1 intento' : `quedan ${no.quedan} intentos`}.` : ''}`
    case 'codigo-vencido':
      return 'Ese código ya no sirve. Pide otro.'
    case 'espera':
      return no.espera ? `Espera ${cuanto(no.espera)} para pedir otro código${no.espera > LARGA ? ', o pide ayuda directo en el negocio' : ''}.` : 'Espera un momento para pedir otro código.'
    case 'robot':
      return 'No pudimos comprobar tu navegador. Vuelve a intentar.'
    case 'sin-red':
      return 'Sin internet. Lo que escribiste sigue aquí.'
    case 'fallo':
      return 'No se pudo. Vuelve a intentar.'
  }
}
