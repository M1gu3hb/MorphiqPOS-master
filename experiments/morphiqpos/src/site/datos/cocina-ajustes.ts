import type { AjustesDeCocina } from '@morphiqpos/contracts'

import type { Cocina } from '~/data/estaciones'

import { alGuardarEstaciones, cocinaGuardada, ponerDelNegocio } from '../estaciones'
import { comando } from './comandos/comando'
import { negocioDe } from './cocina-traducir'
import { conAjustes } from './cocina-viva'
import { NoSePudo } from './gesto'
import { pedir, SIN_RESPUESTA } from './motor'

// CONFIGURACIÓN → COCINA, GUARDADA EN EL MOTOR. La pantalla cambia lo suyo al instante; aquí se compara con lo último que dijo el
// servidor y se manda sólo lo que cambió, junto y con su versión: si otra persona cambió lo mismo, el servidor lo dice.

/** Lo que se arrastra o se toca seguido va en un solo envío (ms). */
const JUNTA = 600

/** Lo último que dijo el servidor. */
let base: Readonly<{ negocio: Partial<Cocina>; version: number }> | null = null
let turno = 0
let porMandar = false
const deAjustes = (a: AjustesDeCocina): Partial<Cocina> => ({
  ...negocioDe(a),
  de: Object.fromEntries(a.categorias.map((c) => [c.id, c.estacionId])),
  partes: a.categorias.map(({ id, nombre, platillos, aparte }) => ({ id, nombre, platillos, aparte })),
  salenEn: a.salenEnMinutos,
})

const ponerLoGuardado = () => base && !porMandar && ponerDelNegocio(base.negocio)
export async function traerAjustes(): Promise<void> {
  const { datos } = await pedir<AjustesDeCocina>('ajustes-de-cocina')
  base = { negocio: deAjustes(datos), version: datos.version }
  ponerLoGuardado()
}
/** Lo que llega con las comandas no pisa lo que se está cambiando aquí. */
function llegoConLasComandas(n: ReturnType<typeof negocioDe>) {
  if (porMandar) return
  ponerDelNegocio(n)
  // Lo cambió otra persona: antes de guardar algo encima hay que ver cómo quedó.
  if (base && (Object.keys(n) as (keyof typeof n)[]).some((k) => JSON.stringify(n[k]) !== JSON.stringify(base!.negocio[k]))) base = null
}

type Cambio = Readonly<Record<string, unknown> & { que: string }>
/** Lo que hay que pedirle al motor para pasar de una a otra, en el orden en que cabe: primero se desocupa y luego se ocupa. */
export function diferencias(antes: Cocina, ahora: Cocina): readonly Cambio[] {
  const era = new Map(antes.estaciones.map((e) => [e.id, e]))
  const es = new Map(ahora.estaciones.map((e) => [e.id, e]))
  const general = ahora.estaciones.find((e) => e.general)?.id
  const nuevas = ahora.estaciones.filter((e) => !era.has(e.id))
  const movidas = Object.entries(ahora.de).filter(([c, e]) => antes.de[c] !== e)
  return [
    ...antes.estaciones.filter((e) => !es.has(e.id)).map(({ id }) => ({ que: 'quitar', id })),
    ...nuevas.map(({ id, nombre, color }) => ({ que: 'agregar', id, nombre, color, prepara: movidas.filter(([, e]) => e === id).map(([c]) => c) })),
    ...ahora.estaciones.flatMap(({ id, nombre, color }) => {
      const e = era.get(id)
      return e && (e.nombre !== nombre || e.color !== color) ? [{ que: 'estacion', id, ...(e.nombre !== nombre && { nombre }), ...(e.color !== color && { color }) }] : []
    }),
    // Lo de una nueva ya va con ella, y lo de una que se quita el motor lo pasa a la general.
    ...movidas.filter(([c, e]) => era.has(e) && !(e === general && !es.has(antes.de[c]!))).map(([categoriaId, estacionId]) => ({ que: 'prepara', categoriaId, estacionId })),
    ...(antes.ambar !== ahora.ambar || antes.roja !== ahora.roja ? [{ que: 'minutos', apurar: ahora.ambar, atrasada: ahora.roja }] : []),
    ...(antes.porEstacion !== ahora.porEstacion ? [{ que: 'vista', porEstacion: ahora.porEstacion }] : []),
  ]
}

const mandarAjustes = /* @__PURE__ */ comando('guardarEstaciones', {
  ruta: 'fijar-cocina',
  nombre: 'cocina.fijar_ajustes',
  arma: (version: number, cambios: readonly Cambio[]) => ({ sobre: 'cocina', cuerpo: { version, cambios }, si: 'La cocina se guardó', no: 'La cocina no se guardó' }),
  luego: traerAjustes,
})

/** Espera a que se deje de tocar y manda lo que cambió. `false`: después se tocó otra cosa y va con ésa. */
async function guardarAjustes(): Promise<boolean> {
  const mio = ++turno
  porMandar = true
  await new Promise<void>((listo) => window.setTimeout(listo, JUNTA))
  if (mio !== turno) return false
  try {
    if (!base) await traerAjustes()
    const cambios = diferencias({ ...cocinaGuardada(), ...base!.negocio }, cocinaGuardada())
    if (cambios.length) await mandarAjustes(base!.version, cambios)
  } catch (e) {
    // Sin red se queda como se dejó, para «Reintentar». Si el servidor dijo que no, se ve lo que de verdad hay.
    if (mio === turno && !(e instanceof NoSePudo && e.codigo === SIN_RESPUESTA)) {
      soltarAjustes()
      void traerAjustes().catch(() => undefined)
    }
    throw e
  }
  if (mio !== turno) return false
  porMandar = false
  ponerLoGuardado()
  return true
}
/** Se deja la pantalla, o no se pudo: lo que no se guardó no se queda pintado. */
export function soltarAjustes() {
  if (!porMandar) return
  turno++
  porMandar = false
  ponerLoGuardado()
}

/** Una vez, al abrir la página: Configuración → Cocina guarda aquí en vez de en el aparato. */
export function prepararAjustes() {
  conAjustes(llegoConLasComandas)
  alGuardarEstaciones({ guardar: guardarAjustes, traer: traerAjustes, soltar: soltarAjustes })
}
