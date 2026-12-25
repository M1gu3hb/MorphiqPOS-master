import { turnoDe } from '~/data/horas'
import { leerNegocio } from '~/data/negocio'
import { CASA } from '~/portal/datos/ejemplo'
import { leerJson } from './disco'
import { GUARDADO_DE_FABRICA, leerEstilo } from '~/portal/estilos'

import { ajustesDeFabrica, leerAjustes } from './ajustes'
import type { Ajustes, Casa, Publicacion } from './tipos'

// LO QUE EL NEGOCIO GUARDÓ DE SUS RESERVACIONES. Lo escribe la configuración (site/reservas-en-linea.ts) y lo lee la página. Sin
// nada guardado vale lo de fábrica: apagada, con el horario de «El negocio» y la cara de su portal.

export const CLAVE_RESERVAS = 'morphiqpos-reservas'
const CLAVE_NEGOCIO = 'morphiqpos-negocio'
const CLAVE_LOGO = 'morphiqpos-negocio-logo'
const CLAVE_PORTAL = 'morphiqpos-portal'
/** La zona del restaurante de muestra. En el servidor, la del negocio. */
export const ZONA_DE_MUESTRA = 'America/Mexico_City'

export type Config = Readonly<{ ajustes: Ajustes; publicacion: Publicacion }>
type Disco = Pick<Storage, 'getItem'>

/** «La Mesa de Ana» → `la-mesa-de-ana`: lo que va en el enlace. */
export const enlaceDe = (nombre: string) =>
  nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'reservar'
export const esEnlace = (x: unknown): x is string => typeof x === 'string' && /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(x)

/** El negocio como lo ve quien reserva. */
export function negocioDe(d: Disco): Casa['negocio'] {
  const n = leerNegocio(leerJson(d, CLAVE_NEGOCIO), leerJson(d, CLAVE_LOGO))
  return { nombre: n.propio ? n.nombre : CASA.nombre, domicilio: n.domicilio, telefono: n.telefono, horario: n.horario, ...(n.propio && n.logo && { logo: { claro: n.logo.claro, oscuro: n.logo.oscuro } }) }
}
/** La cara de su portal: la que se usa mientras no ponga otra. */
export const caraDelPortal = (d: Disco) => leerEstilo((leerJson(d, CLAVE_PORTAL) as { guardado?: unknown } | null)?.guardado ?? GUARDADO_DE_FABRICA)

export function leerConfig(crudo: unknown, negocio: Pick<Casa['negocio'], 'nombre' | 'horario'>): Config {
  const c = (crudo && typeof crudo === 'object' ? crudo : {}) as { ajustes?: unknown; publicacion?: { estado?: unknown; enlace?: unknown } }
  const { abre, cierra } = turnoDe(negocio.horario)
  const fabrica = ajustesDeFabrica('llegan', { desde: abre, hasta: cierra })
  const estado = (['publicada', 'pausada'] as const).find((x) => x === c.publicacion?.estado) ?? 'apagada'
  return { ajustes: leerAjustes(c.ajustes, fabrica, (x) => (x && typeof x === 'object' ? leerEstilo(x) : null)), publicacion: { estado, enlace: esEnlace(c.publicacion?.enlace) ? c.publicacion.enlace : enlaceDe(negocio.nombre) } }
}
export const configDe = (d: Disco): Config => leerConfig(leerJson(d, CLAVE_RESERVAS), negocioDe(d))
