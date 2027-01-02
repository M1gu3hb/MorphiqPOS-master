import { useSyncExternalStore } from 'react'

import { leerNegocio, negocio, ponerNegocio, type Negocio } from '~/data/negocio'
import { CABEZA_PROPIA, PAPEL_TIENE, PAPELES_ID, type AjustesPapel, type RenglonPapel } from '~/data/papel'
import { NEGOCIO } from '~/data/restaurante'

import { MOTOR } from './datos/encendido'
import { hayImagenes } from './datos/hay-imagenes'
import { ajustesPapel, ponerFuera } from './papel-negocio'

// El negocio, vivo: lo que se cambia en «El negocio» se ve en el mismo instante en toda la app y se guarda solo en este
// equipo. Con el motor, el nombre, la dirección, el teléfono y la meta del día son del negocio (datos/negocio-del-motor.ts), también su logo y
// cómo se ven sus fotos donde el servidor guarda imágenes, y lo demás se queda en el aparato; quien lee no cambia.

/** Con el motor, aparte de lo que se probó en la demostración. */
const CLAVE = MOTOR ? 'morphiqpos-negocio-aparato' : 'morphiqpos-negocio'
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
    if (MOTOR) return { ...leerNegocio(datos, leeJson(CLAVE_LOGO)), propio: true }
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
/** `null`: con el motor, no quedó (o no se sabe) y ya se dijo por qué; a la vista está lo que hay. */
export type AlGuardar = (bien: boolean | null) => void
let alGuardar: AlGuardar | null = null

// ── Con el motor (datos/negocio-del-motor.ts) ──
const DEL_SERVIDOR = ['nombre', 'domicilio', 'telefono', 'metaDia'] as const
type DelServidor = (typeof DEL_SERVIDOR)[number]
/** Y esto, donde el servidor guarda imágenes. Aquí se recuerda de todos modos. */
const CON_IMAGENES = ['logo', 'logoConNombre', 'fotos'] as const
type ConImagenes = (typeof CON_IMAGENES)[number]
const sonDelServidor = (): readonly (keyof Negocio)[] => (hayImagenes() ? [...DEL_SERVIDOR, ...CON_IMAGENES] : DEL_SERVIDOR)
/** Lo que no se queda en este aparato. */
export const esDelNegocio = (k: keyof Negocio) => !MOTOR || sonDelServidor().includes(k)
const soloEstaAlla = (k: string) => (DEL_SERVIDOR as readonly string[]).includes(k)
/** Si ya trae el nombre va con el logo: es un solo dato. */
type QueToco = Exclude<DelServidor | ConImagenes, 'logoConNombre'>
let motor: Readonly<{ toco: (k: QueToco) => void; guardar: (listo?: AlGuardar) => void }> | null = null
export const alGuardarNegocio = (m: NonNullable<typeof motor>) => void (motor = m)
/** Como lo dijo el servidor: se ve, y no se vuelve a mandar. */
export function ponerDelNegocio(cambio: Partial<Pick<Negocio, DelServidor | ConImagenes | 'sucursal'>>) {
  const antes = negocio()
  if (Object.entries(cambio).every(([k, v]) => antes[k as keyof Negocio] === v)) return
  // Si no cabe en el aparato se ve igual, y al recargar se vuelve a traer.
  if (cambio.logo !== undefined) guardaLogo(cambio.logo)
  ponerNegocio({ ...antes, ...cambio })
  if (negocio().nombre.trim()) firme = comoEsta()
  avisa()
}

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
      localStorage.setItem(CLAVE, JSON.stringify(MOTOR ? Object.fromEntries(Object.entries(datos).filter(([k]) => k !== 'sucursal' && !soloEstaAlla(k))) : datos))
      enDisco = n
    } catch {
      bien = false
    }
  }
  if (motor && bien) motor.guardar(listo ?? undefined)
  else listo?.(bien)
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
    const { nombre, domicilio, telefono, metaDia, sucursal, fotos, logoConNombre } = negocio()
    ponerNegocio(MOTOR ? { ...otro, nombre, domicilio, telefono, metaDia, sucursal, ...(hayImagenes() && { fotos, logoConNombre }) } : otro)
    enDisco = negocio()
    logoEnDisco = otro.logo
    firme = comoEsta()
    avisa()
  })
}

/** Lo que, al ponerlo, hace suyo al negocio. */
const SUYO: readonly (keyof Negocio)[] = ['nombre', 'domicilio', 'telefono', 'correo', 'rfc', 'logo']

function aplica(n: Negocio, listo?: AlGuardar) {
  if (motor) for (const k of sonDelServidor()) if (n[k] !== negocio()[k]) motor.toco(k === 'logoConNombre' ? 'logo' : (k as QueToco))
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
/** El de antes no se entendía en el papel; éste sí, o ya no hay ninguno: deja de estar quitado. */
function vuelveAlPapel(antes: Negocio['logo'], logo: Negocio['logo']) {
  if (antes && !antes.seLee && logo?.seLee !== false) logoEnPapeles(() => true)
}
/** El que pusieron en otro aparato. Aquí nadie vio que en una tinta no se entiende: esos papeles llevan el nombre. */
export function ponerLogoDelNegocio(logo: Negocio['logo'], logoConNombre: boolean) {
  vuelveAlPapel(negocio().logo, logo)
  if (logo?.seLee === false) dejarSoloElNombre()
  ponerDelNegocio({ logo, logoConNombre })
}

/**
 * Cambia algo del negocio: se ve ya y se guarda al dejar de mover. La primera vez que pone algo suyo, el ticket y la
 * precuenta estrenan su cabeza completa, como se ve en la pantalla; lo que quite después en «Ticket y folios», se queda.
 */
export function cambiarNegocio(cambio: Partial<Negocio>, listo?: AlGuardar) {
  if (cambio.logo !== undefined && !guardaLogo(cambio.logo)) return listo?.(false)
  const antes = negocio()
  const estrena = !antes.propio && SUYO.some((k) => k in cambio && cambio[k] !== antes[k])
  if (estrena) {
    const { fuera } = ajustesPapel()
    const sin = (l: readonly RenglonPapel[]) => l.filter((r) => !CABEZA_PROPIA.includes(r))
    ponerFuera({ ...fuera, ticket: sin(fuera.ticket), precuenta: sin(fuera.precuenta) })
  }
  if (cambio.logo !== undefined) vuelveAlPapel(antes.logo, cambio.logo)
  aplica({ ...antes, ...cambio, propio: antes.propio || estrena }, listo)
}

/**
 * Regresa lo que cambió desde `a`. Los papeles vuelven a como estaban sólo si con eso ya no queda nada suyo: si mientras
 * tanto puso otro dato (también en otra pestaña), la cabeza se queda.
 */
export function deshacerNegocio(a: Antes, claves: readonly (keyof Negocio)[], listo?: AlGuardar) {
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
