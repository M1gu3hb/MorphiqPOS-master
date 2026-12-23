import { useSyncExternalStore } from 'react'

import { leerNegocio, negocio, ponerNegocio, type Negocio } from '~/data/negocio'
import { CABEZA_PROPIA, PAPEL_TIENE, PAPELES_ID, type AjustesPapel, type RenglonPapel } from '~/data/papel'
import { NEGOCIO } from '~/data/restaurante'

import { ajustesPapel, ponerFuera } from './papel-negocio'

// El negocio, vivo: lo que se cambia en «El negocio» se ve en el mismo instante en toda la app y se guarda solo en este
// equipo. Cuando llegue el motor, `guardar` será un comando con permiso; quien lee no cambia.

const CLAVE = 'morphiqpos-negocio'
/** El logo va aparte: pesa, y así escribir el nombre no lo vuelve a guardar con cada letra. */
const CLAVE_LOGO = 'morphiqpos-negocio-logo'
/** Lo que se espera a que se deje de escribir antes de guardar (ms). */
const PAUSA = 450

const leeJson = (clave: string): unknown => {
  const v = localStorage.getItem(clave)
  return v ? JSON.parse(v) : null
}
function leer(): Negocio | null {
  try {
    const datos = leeJson(CLAVE)
    return datos ? leerNegocio(datos, leeJson(CLAVE_LOGO)) : null
  } catch {
    return null
  }
}
const guardado = typeof localStorage === 'undefined' ? null : leer()
if (guardado) ponerNegocio(guardado)

/** Se pide aquí y no en `data/negocio.ts`: así, quien lo lee siempre trae ya leído lo que se guardó. */
export { negocio }

const oyentes = new Set<() => void>()
const avisa = () => oyentes.forEach((o) => o())
export const useNegocio = () =>
  useSyncExternalStore((o) => {
    oyentes.add(o)
    return () => void oyentes.delete(o)
  }, negocio)

/** Dónde se está, para lo que nunca se desmonta: la cabecera y la barra. */
export const useSucursal = () => {
  useNegocio()
  return NEGOCIO.sucursal
}

/** Cómo estaba todo antes de un cambio, para deshacerlo. */
export type Antes = Readonly<{ negocio: Negocio; fuera: AjustesPapel['fuera'] }>
export const comoEsta = (): Antes => ({ negocio: negocio(), fuera: ajustesPapel().fuera })

let enDisco: Negocio = negocio()
let logoEnDisco = negocio().logo
/** Con el último nombre entero: si lo borran y no escriben otro, se vuelve aquí (y no a la letra en la que iban). */
let firme: Antes = comoEsta()
let reloj: ReturnType<typeof setTimeout> | undefined
let alGuardar: ((listo: boolean) => void) | null = null

/** El logo se guarda antes de ponerse, y solo: si no cabe, no se pone, y lo demás se sigue guardando. */
function guardaLogo(logo: Negocio['logo']): boolean {
  if (logo === logoEnDisco) return true
  try {
    if (logo) localStorage.setItem(CLAVE_LOGO, JSON.stringify(logo))
    else localStorage.removeItem(CLAVE_LOGO)
    logoEnDisco = logo
    return true
  } catch {
    return false
  }
}

/** Guarda lo que haya cambiado y avisa si se pudo. */
function guardar() {
  clearTimeout(reloj)
  reloj = undefined
  // Borró el nombre y todavía no escribe el otro: se guarda lo demás.
  const n = negocio().nombre.trim() ? negocio() : { ...negocio(), nombre: firme.negocio.nombre }
  const listo = alGuardar
  alGuardar = null
  let bien = true
  if (n !== enDisco) {
    const { logo: _, ...datos } = n
    try {
      localStorage.setItem(CLAVE, JSON.stringify(datos))
      enDisco = n
    } catch {
      bien = false
    }
  }
  listo?.(bien)
}

if (typeof window !== 'undefined') {
  // Se va la página con algo recién escrito: se guarda antes, y sin dejar el nombre vacío.
  window.addEventListener('pagehide', () => {
    cuidaNombre()
    if (reloj !== undefined) guardar()
  })
  // Otra pestaña cambió el negocio: ésta lo toma, para no guardar encima lo que tenía de antes.
  window.addEventListener('storage', (e) => {
    if ((e.key !== CLAVE && e.key !== CLAVE_LOGO) || reloj !== undefined) return
    const otro = leer()
    if (!otro) return
    ponerNegocio(otro)
    enDisco = otro
    logoEnDisco = otro.logo
    firme = comoEsta()
    avisa()
  })
}

/** Lo que, al ponerlo, hace suyo al negocio. */
const SUYO: readonly (keyof Negocio)[] = ['nombre', 'domicilio', 'telefono', 'correo', 'rfc', 'logo']

function aplica(n: Negocio, listo?: (bien: boolean) => void) {
  ponerNegocio(n)
  alGuardar = listo ?? null
  clearTimeout(reloj)
  reloj = setTimeout(guardar, PAUSA)
  avisa()
}

/** En sus papeles va el logo o sólo el nombre: en cada uno, lo que diga `va`. */
function logoEnPapeles(va: (fueraDeEse: keyof AjustesPapel['fuera']) => boolean) {
  const { fuera } = ajustesPapel()
  const de = (p: (typeof PAPELES_ID)[number]): readonly RenglonPapel[] => {
    if (!PAPEL_TIENE[p].includes('logo') || va(p) !== fuera[p].includes('logo')) return fuera[p]
    return va(p) ? fuera[p].filter((r) => r !== 'logo') : [...fuera[p], 'logo']
  }
  ponerFuera({ ticket: de('ticket'), precuenta: de('precuenta'), comanda: de('comanda'), corte: de('corte') })
}
/** En una tinta el logo no se entiende: los papeles llevan sólo el nombre. */
export const dejarSoloElNombre = () => logoEnPapeles(() => false)

/**
 * Cambia algo del negocio: se ve ya y se guarda al dejar de mover. La primera vez que pone algo suyo, el ticket y la
 * precuenta estrenan su cabeza completa, como se ve en la pantalla; lo que quite después en «Ticket y folios», se queda.
 */
export function cambiarNegocio(cambio: Partial<Negocio>, listo?: (bien: boolean) => void) {
  if (cambio.logo !== undefined && !guardaLogo(cambio.logo)) return listo?.(false)
  const antes = negocio()
  const estrena = !antes.propio && SUYO.some((k) => k in cambio && cambio[k] !== antes[k])
  if (estrena) {
    const { fuera } = ajustesPapel()
    const sin = (l: readonly RenglonPapel[]) => l.filter((r) => !CABEZA_PROPIA.includes(r))
    ponerFuera({ ...fuera, ticket: sin(fuera.ticket), precuenta: sin(fuera.precuenta) })
  }
  // El de antes no se entendía en el papel; éste sí, o ya no hay ninguno: deja de estar quitado.
  if (cambio.logo !== undefined && antes.logo && !antes.logo.seLee && cambio.logo?.seLee !== false) logoEnPapeles(() => true)
  aplica({ ...antes, ...cambio, propio: antes.propio || estrena }, listo)
}

/**
 * Regresa lo que cambió desde `a`. Los papeles vuelven a como estaban sólo si con eso ya no queda nada suyo: si mientras
 * tanto puso otro dato (también en otra pestaña), la cabeza se queda.
 */
export function deshacerNegocio(a: Antes, claves: readonly (keyof Negocio)[], listo?: (bien: boolean) => void) {
  const vuelve = Object.fromEntries(claves.map((k) => [k, a.negocio[k]])) as Partial<Negocio>
  if (vuelve.logo !== undefined && !guardaLogo(vuelve.logo)) return listo?.(false)
  const n: Negocio = { ...negocio(), ...vuelve }
  const nadaSuyo = !a.negocio.propio && SUYO.every((k) => n[k] === a.negocio[k])
  if (nadaSuyo) ponerFuera(a.fuera)
  else if (claves.includes('logo')) logoEnPapeles((p) => !a.fuera[p].includes('logo'))
  aplica({ ...n, propio: n.propio && !nadaSuyo }, listo)
}

/** Al entrar y al salir del nombre. Uno vacío no se queda: todo vuelve a como estaba al empezar. Dice si hizo falta. */
export function cuidaNombre(): boolean {
  if (negocio().nombre.trim()) {
    firme = comoEsta()
    return false
  }
  deshacerNegocio(firme, ['nombre'])
  return true
}
