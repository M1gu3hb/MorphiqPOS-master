import { useSyncExternalStore } from 'react'

import { deCorto, personaDe, ROLES, type Persona } from '~/data/personal'

import { cerrarSesion } from './datos/acceso'
import { MOTOR } from './datos/encendido'
import { soltarPanel } from './panel/estado'

// QUIÉN ENTRÓ. El POS abre con un PIN de cuatro dígitos (site/entrada.tsx) y, desde ahí, sabe quién lo usa: de su
// rol salen la pantalla a la que llega, las pantallas que ve en la navegación, quién atiende una mesa y quién hace el
// corte. Es interfaz, no seguridad: el candado de verdad del laboratorio es `middleware.js`, y esto ni lo reemplaza
// ni lo afloja. La persona vive en `sessionStorage`: recargar la pestaña no la saca; cerrarla, sí.
//
// Con el motor encendido el PIN y la sesión son del servidor (site/datos/acceso.ts). Lo de aquí sólo sirve para pintar de
// inmediato al recargar: si la cookie ya no vale, o es de otra persona, manda ella (site/datos/vigia.ts).
//
// Las fases son las de una puerta:
//   cerrada   · sólo la entrada; el POS no está montado.
//   entrando  · el PIN abrió: el POS se monta debajo mientras la entrada se vuelve la pantalla de destino.
//   dentro    · el POS.
//   saliendo  · lo mismo al revés: la entrada vuelve encima y el POS se va.

export type Fase = 'cerrada' | 'entrando' | 'dentro' | 'saliendo'

/** Dónde están las piezas del marco que la entrada comparte con el POS (rectángulos de la ventana). */
export type Sitios = {
  logo: DOMRect | null
  persona: DOMRect | null
  marca: DOMRect | null
  /** El lienzo de la pantalla: su tarjeta más grande a la vista (o, si no la hay, todo el contenido). */
  lienzo: DOMRect | null
}

type Estado = {
  persona: Persona | null
  fase: Fase
  /** Al salir: de dónde vuelve cada pieza. */
  sitios: Sitios | null
  /** Para el panel: al llegar a la entrada, este PIN se teclea solo (se vuelve a ver la entrada sin recargar). */
  repite: string | null
}

const CLAVE = 'morphiqpos-persona'

function guardada(): Persona | null {
  try {
    const v = sessionStorage.getItem(CLAVE)
    return MOTOR ? deLoGuardado(v) : personaDe(v)
  } catch {
    return null
  }
}
/** Con el motor no hay una lista de donde sacarla: se guarda la persona entera (sin PIN: la pantalla no lo conoce). */
function deLoGuardado(v: string | null): Persona | null {
  const p = JSON.parse(v ?? 'null') as Partial<Persona> | null
  if (!p || typeof p.id !== 'string' || typeof p.nombre !== 'string' || !p.nombre || typeof p.puesto !== 'string' || !p.rol || !(p.rol in ROLES)) return null
  return { id: p.id, nombre: p.nombre, ...deCorto(p.nombre), rol: p.rol, puesto: p.puesto, pin: '', mesero: p.rol === 'cocina' ? undefined : 0, ...(p.deTurno === true && { deTurno: true }) }
}
function guardar(p: Persona | null) {
  try {
    if (p) sessionStorage.setItem(CLAVE, MOTOR ? JSON.stringify(p) : p.id)
    else sessionStorage.removeItem(CLAVE)
  } catch {}
}

const inicial = typeof window === 'undefined' ? null : guardada()
let estado: Estado = { persona: inicial, fase: inicial ? 'dentro' : 'cerrada', sitios: null, repite: null }

const oyentes = new Set<() => void>()
const poner = (e: Partial<Estado>) => {
  estado = { ...estado, ...e }
  // La fase va en <html>: el CSS de la puerta (partes/entrada.css) esconde y enseña el POS con ella.
  const d = document.documentElement
  if (estado.fase === 'dentro') d.removeAttribute('data-puerta')
  else d.setAttribute('data-puerta', estado.fase)
  oyentes.forEach((o) => o())
}
if (typeof document !== 'undefined' && estado.fase !== 'dentro') document.documentElement.setAttribute('data-puerta', estado.fase)

export const puerta = () => estado
export const usePuerta = () =>
  useSyncExternalStore(
    (cb) => {
      oyentes.add(cb)
      return () => oyentes.delete(cb)
    },
    puerta,
    puerta,
  )
/** Quien entró (o `null` en la entrada). */
export const usePersona = () => usePuerta().persona
export const personaActual = () => estado.persona

/** El PIN abrió: el POS se monta debajo de la entrada. */
export function entrar(p: Persona) {
  guardar(p)
  poner({ persona: p, fase: 'entrando', sitios: null, repite: null })
}

/** La entrada terminó de volverse el POS. */
export function asentar() {
  if (estado.fase === 'entrando') poner({ fase: 'dentro' })
}

const rect = (sel: string) => document.querySelector(sel)?.getBoundingClientRect() ?? null

/** La caja de un elemento donde va a quedar, sin lo que su entrada lo desplaza o encoge en este cuadro. */
function cajaDeLayout(el: HTMLElement) {
  let x = 0
  let y = 0
  for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) {
    x += n.offsetLeft
    y += n.offsetTop
  }
  return new DOMRect(x - window.scrollX, y - window.scrollY, el.offsetWidth, el.offsetHeight)
}

/**
 * A dónde va la placa del teclado: a la tarjeta más grande de la pantalla que se ve en la ventana (el plano de
 * mesas, la cuenta, la venta del día). Sin tarjeta que valga, al contenido entero. Recortada a la ventana.
 */
function medirLienzo(): DOMRect | null {
  const principal = document.querySelector<HTMLElement>('main#contenido')
  if (!principal) return null
  const alto = window.innerHeight
  let mejor: DOMRect | null = null
  for (const el of principal.querySelectorAll<HTMLElement>('.a-cristal')) {
    const c = cajaDeLayout(el)
    if (c.top < 0 || c.top > alto * 0.7 || c.width * c.height < 60_000) continue
    if (!mejor || c.width * c.height > mejor.width * mejor.height) mejor = c
  }
  const c = mejor ?? principal.getBoundingClientRect()
  return new DOMRect(c.left, c.top, c.width, Math.max(96, Math.min(c.bottom, alto - 20) - c.top))
}

/** Mide las piezas del marco que viajan entre la entrada y el POS (`data-puerta-pieza`). */
export const medirSitios = (): Sitios => ({
  logo: rect('[data-puerta-pieza="logo"]'),
  persona: rect('[data-puerta-pieza="persona"]'),
  marca: rect('[data-puerta-pieza="marca"]') ?? rect('[data-nav] [aria-current="page"]'),
  lienzo: medirLienzo(),
})

/** Salir o cambiar de persona: vuelve la entrada. `repite`: su PIN se teclea solo al llegar (panel → «Repetir la entrada»). */
export function salir(repite = false) {
  if (estado.fase !== 'dentro' || !estado.persona) return
  cerrarSesion()
  volverALaEntrada(repite)
}

/** La cookie es de otra persona (entró en otra pestaña de este aparato): la pantalla pasa a ser suya. */
export function relevar(p: Persona) {
  if (estado.fase !== 'dentro') return
  guardar(p)
  poner({ persona: p })
}

/** La pantalla vuelve a la entrada con su animación. Sola, cuando la sesión ya no vale en el servidor: no hay qué cerrar. */
export function volverALaEntrada(repite = false) {
  if (estado.fase !== 'dentro' || !estado.persona) return
  guardar(null)
  const sitios = medirSitios()
  soltarPanel()
  poner({ fase: 'saliendo', sitios, repite: (repite && estado.persona.pin) || null })
}

/** La entrada ya cubrió todo: el POS se desmonta. */
export function cerrar() {
  if (estado.fase === 'saliendo') poner({ persona: null, fase: 'cerrada', sitios: null })
}

/** La entrada ya usó el PIN que debía teclear sola. */
export function repetido() {
  if (estado.repite) poner({ repite: null })
}
