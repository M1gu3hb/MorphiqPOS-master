import { useSyncExternalStore } from 'react'

import { equipo, LARGO_PIN, PERSONAS, ponerEquipo, type Persona, type Rol } from '~/data/personal'

// El equipo del restaurante, vivo: la dueña ve quién está en turno, cambia un PIN, da de alta o de baja en «Negocio».
// Se guarda en este equipo (localStorage) para que el PIN nuevo sirva en la entrada la próxima vez. Es interfaz, no
// seguridad: el candado de verdad del laboratorio sigue siendo `middleware.js`.

const CLAVE = 'morphiqpos-equipo'
const ROLES_VALIDOS: readonly Rol[] = ['duena', 'caja', 'mesero', 'cocina']
const pinBien = (pin: unknown): pin is string => typeof pin === 'string' && new RegExp(`^\\d{${LARGO_PIN}}$`).test(pin)

function leer(): readonly Persona[] | null {
  try {
    const crudo: unknown = JSON.parse(localStorage.getItem(CLAVE) ?? 'null')
    if (!Array.isArray(crudo)) return null
    const lista = crudo.filter((p): p is Persona => !!p && typeof p.id === 'string' && typeof p.nombre === 'string' && typeof p.corto === 'string' && typeof p.iniciales === 'string' && typeof p.puesto === 'string' && ROLES_VALIDOS.includes(p.rol) && pinBien(p.pin))
    // Sin gerencia nadie podría autorizar, y dos personas con el mismo PIN no se distinguen: se vuelve al ejemplo.
    if (!lista.some((p) => p.rol === 'duena') || new Set(lista.map((p) => p.pin)).size !== lista.length) return null
    return lista
  } catch {
    return null
  }
}

const guardado = typeof localStorage === 'undefined' ? null : leer()
if (guardado) ponerEquipo(guardado)

const oyentes = new Set<() => void>()
const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
function poner(lista: readonly Persona[]) {
  ponerEquipo(lista)
  try {
    localStorage.setItem(CLAVE, JSON.stringify(lista))
  } catch {
    // Sin almacenamiento el cambio vive mientras dure la página.
  }
  oyentes.forEach((o) => o())
}

export const useEquipo = () => useSyncExternalStore(suscribir, equipo)

/** De quién es ese PIN, si ya lo usa alguien más. */
export const duenoDelPin = (pin: string, menos?: string) => equipo().find((p) => p.pin === pin && p.id !== menos) ?? null

/** Cambia el PIN de alguien. `false` si no son cuatro dígitos o ya es de otra persona. */
export function cambiarPin(id: string, pin: string) {
  if (!pinBien(pin) || duenoDelPin(pin, id)) return false
  poner(equipo().map((p) => (p.id === id ? { ...p, pin } : p)))
  return true
}

/** Cómo se le dice al puesto de alguien nuevo, sin suponer su género. */
export const PUESTOS: Record<Rol, string> = { mesero: 'Servicio', caja: 'Caja', cocina: 'Cocina', duena: 'Gerencia' }

let serie = 0
/** Alguien nuevo en el equipo. Devuelve su id, o `null` si el PIN no sirve. */
export function altaPersona({ nombre, rol, pin }: { nombre: string; rol: Rol; pin: string }) {
  const limpio = nombre.trim().replace(/\s+/g, ' ')
  if (limpio.length < 2 || !pinBien(pin) || duenoDelPin(pin)) return null
  const palabras = limpio.split(' ')
  const id = `p-${Date.now().toString(36)}-${++serie}`
  const persona: Persona = { id, nombre: limpio, corto: palabras[0], iniciales: (palabras[0][0] + (palabras[1]?.[0] ?? palabras[0][1] ?? '')).toUpperCase(), rol, puesto: PUESTOS[rol], pin }
  poner([...equipo(), persona])
  return id
}

/** Da de baja a alguien. La última persona de gerencia no se puede ir: alguien tiene que autorizar. */
export function bajaPersona(id: string) {
  const p = equipo().find((x) => x.id === id)
  if (!p || (p.rol === 'duena' && equipo().filter((x) => x.rol === 'duena').length === 1)) return null
  poner(equipo().filter((x) => x.id !== id))
  return p
}

/** Deshace una baja: vuelve a su lugar si su PIN sigue libre. */
export function reponerPersona(p: Persona, lugar: number) {
  if (equipo().some((x) => x.id === p.id) || duenoDelPin(p.pin)) return false
  const lista = [...equipo()]
  lista.splice(Math.min(lugar, lista.length), 0, p)
  poner(lista)
  return true
}

/** Vuelve al equipo de ejemplo (los PIN de prueba de siempre). */
export function equipoDeEjemplo() {
  ponerEquipo(PERSONAS)
  try {
    localStorage.removeItem(CLAVE)
  } catch {
    // nada que quitar
  }
  oyentes.forEach((o) => o())
}

/** Deshace «Equipo de ejemplo»: vuelve el equipo tal como estaba (sus PIN, altas y bajas). */
export function devolverEquipo(lista: readonly Persona[]) {
  poner(lista)
}
