import type { CajasDelNegocio as DelMotor } from '@morphiqpos/contracts'

import { TOPE_CAJAS, type CajaDelNegocio, type CajasDelNegocio, type Reglas } from '~/data/cajas'
import { enDinero } from '~/data/restaurante'
import { avisar } from '~/ui/aviso'

import { alGuardarCajas, noSeGuardaron, ponerCajasDelMotor } from '../cajas'
import { conGerencia } from '../gerencia'
import { conAjustesDeCajas, ponerCajasOtraVez, traerCajas } from './cajas-vivas'
import { comando } from './comandos/comando'
import { esDeGesto, NoSePudo, NoSeSabe } from './gesto'
import { pedir, SIN_RESPUESTA } from './motor'
import { colorDeCaja, idDeCaja, traducirReglas } from './traducir'

// CONFIGURACIÓN → CAJAS, GUARDADA EN EL MOTOR. La pantalla cambia lo suyo al instante; aquí se compara con lo último que dijo el
// servidor y se manda sólo lo que cambió, una cosa a la vez y en orden. Lo del dinero (desde cuánto pide PIN un retiro, quién saca para
// pagar, quién cancela) lo autoriza la administración con su PIN: si se cierra la hoja, vuelve a como estaba.

/** Lo que se arrastra o se toca seguido va en un solo envío (ms). */
const JUNTA = 600
const ID = /^caja-(\d+)$/
const lugarDe = (id: string) => Number(ID.exec(id)?.[1])

/** Lo último que dijo el servidor. Sin ello no se cambia nada: no se sabría qué cambió. */
let base: CajasDelNegocio | null = null
/** Se están viendo en Cajas. */
let viendo = false
/** Cómo estaban y cómo se dejaron, y falta mandar. Lo seguido sobre las mismas cajas es una sola; agregar o quitar una, otra. */
let porMandar: readonly Readonly<{ era: CajasDelNegocio; es: CajasDelNegocio }>[] = []
let mandando = false
/** Sube al salir una persona: lo que conteste después de lo suyo ya no toca nada, ni sigue mandando con la sesión de quien entra. */
let turno = 0
/** Lo último no se pudo mandar: espera a «Reintentar». */
let espera = false
let reloj = 0

function deMotor({ cajas, quitadas, fondoFijoCentavos, reglas }: DelMotor): CajasDelNegocio {
  const una = (c: DelMotor['quitadas'][number]): CajaDelNegocio => ({
    id: idDeCaja(c.lugar, ''),
    nombre: c.nombre,
    color: colorDeCaja(c.color, c.lugar),
    ...(c.fondoFijoCentavos !== null && { montoCentavos: c.fondoFijoCentavos }),
  })
  return { cajas: cajas.map(una), quitadas: quitadas.map(una), montoCentavos: fondoFijoCentavos ?? 0, reglas: traducirReglas(reglas) }
}
const ponerLoGuardado = () => base && ponerCajasDelMotor(base.cajas, base.montoCentavos, base.reglas, base.quitadas)

async function traerLasDelNegocio() {
  base = deMotor((await pedir<DelMotor>('cajas')).datos)
  if (porMandar.length === 0) ponerLoGuardado()
}

/** El lugar que el servidor le va a dar a una nueva: el primero que nunca ha tenido caja o, si ya no hay, el de una quitada. */
export function lugarQueSigue(c: CajasDelNegocio): string {
  const libres = Array.from({ length: TOPE_CAJAS }, (_, i) => idDeCaja(i + 1, '')).filter((id) => !c.cajas.some((x) => x.id === id))
  return libres.find((id) => !c.quitadas.some((x) => x.id === id)) ?? libres[0] ?? ''
}

// ─── Lo que hay que pedir ───────────────────────────────────────────────────

const REGLAS: readonly (keyof Reglas)[] = ['retiroCentavos', 'pagan', 'cancela', 'cocina', 'comision', 'sale', 'costos', 'aCiegas']
const DE_LA_DIRECCION: ReadonlySet<keyof Reglas> = new Set(['retiroCentavos', 'pagan', 'cancela'])

type Paso =
  | Readonly<{ que: 'quitar'; id: string; nombre: string }>
  | Readonly<{ que: 'agregar'; caja: CajaDelNegocio; vuelve: boolean }>
  | Readonly<{ que: 'cambiar'; id: string; nombre: string; cambia: Readonly<Partial<{ nombre: string; color: string; fondoFijoCentavos: number | null }>> }>
  | Readonly<{ que: 'ordenar'; ids: readonly string[] }>
  | Readonly<{ que: 'fondo'; centavos: number }>
  | Readonly<{ que: 'reglas'; cambia: Partial<Reglas>; conPin: boolean }>

/** De cómo están en el servidor a como se dejaron, en el orden en que cabe: primero se desocupa y luego se ocupa. */
export function pasosPara(era: CajasDelNegocio, es: CajasDelNegocio): readonly Paso[] {
  const antes = new Map(era.cajas.map((c) => [c.id, c]))
  const quedan = era.cajas.filter((c) => es.cajas.some((x) => x.id === c.id))
  const nuevas = es.cajas.filter((c) => !antes.has(c.id))
  const deReglas = (suyas: readonly (keyof Reglas)[], conPin: boolean): Paso[] => {
    const cambia = Object.fromEntries(suyas.filter((k) => era.reglas[k] !== es.reglas[k]).map((k) => [k, es.reglas[k]])) as Partial<Reglas>
    return Object.keys(cambia).length ? [{ que: 'reglas', cambia, conPin }] : []
  }
  const cambios = es.cajas.flatMap((c): Paso[] => {
    const a = antes.get(c.id) ?? { ...c, montoCentavos: era.quitadas.find((q) => q.id === c.id)?.montoCentavos }
    const cambia = {
      ...(a.nombre !== c.nombre && { nombre: c.nombre }),
      ...(a.color !== c.color && { color: c.color }),
      ...(a.montoCentavos !== c.montoCentavos && { fondoFijoCentavos: c.montoCentavos ?? null }),
    }
    return Object.keys(cambia).length ? [{ que: 'cambiar', id: c.id, nombre: a.nombre, cambia }] : []
  })
  // El servidor pone las nuevas al final.
  const quedarian = [...quedan, ...nuevas].map((c) => c.id)
  const ids = es.cajas.map((c) => c.id)
  return [
    ...era.cajas.filter((c) => !quedan.includes(c)).map(({ id, nombre }): Paso => ({ que: 'quitar', id, nombre })),
    ...nuevas.map((caja): Paso => ({ que: 'agregar', caja, vuelve: era.quitadas.some((q) => q.id === caja.id && q.nombre === caja.nombre) })),
    ...cambios,
    ...(ids.join() !== quedarian.join() ? [{ que: 'ordenar', ids } as const] : []),
    ...(era.montoCentavos !== es.montoCentavos ? [{ que: 'fondo', centavos: es.montoCentavos } as const] : []),
    ...deReglas(REGLAS.filter((k) => DE_LA_DIRECCION.has(k)), true),
    ...deReglas(REGLAS.filter((k) => !DE_LA_DIRECCION.has(k)), false),
  ]
}

/** Lo que aquí se cambió (de `era` a `es`), puesto sobre lo que hay: lo que otra persona cambió mientras se queda como lo dejó. */
export function sobreLoQueHay(hay: CajasDelNegocio, era: CajasDelNegocio, es: CajasDelNegocio): CajasDelNegocio {
  const con = (cajas: readonly CajaDelNegocio[], id: string) => cajas.find((c) => c.id === id)
  const cajas = es.cajas.map((c): CajaDelNegocio => {
    const [a, b] = [con(era.cajas, c.id), con(hay.cajas, c.id)]
    if (!a || !b) return c
    const { montoCentavos } = a.montoCentavos === c.montoCentavos ? b : c
    return { id: c.id, nombre: a.nombre === c.nombre ? b.nombre : c.nombre, color: a.color === c.color ? b.color : c.color, ...(montoCentavos !== undefined && { montoCentavos }) }
  })
  const comoQuedarian = [...era.cajas.filter((c) => con(es.cajas, c.id)), ...es.cajas.filter((c) => !con(era.cajas, c.id))]
  const seMovieron = es.cajas.some((c, i) => c.id !== comoQuedarian[i]?.id)
  const lugar = (c: CajaDelNegocio) => hay.cajas.findIndex((x) => x.id === c.id) >>> 0
  return {
    cajas: seMovieron ? cajas : [...cajas].sort((a, b) => lugar(a) - lugar(b)),
    quitadas: es.quitadas,
    montoCentavos: era.montoCentavos === es.montoCentavos ? hay.montoCentavos : es.montoCentavos,
    reglas: { ...hay.reglas, ...Object.fromEntries(REGLAS.filter((k) => era.reglas[k] !== es.reglas[k]).map((k) => [k, es.reglas[k]])) },
  }
}

const luego = traerLasDelNegocio
const quitar = /* @__PURE__ */ comando('quitarCaja', {
  ruta: 'quitar-caja',
  nombre: 'caja.quitar',
  arma: (id: string, nombre: string) => ({ sobre: id, cuerpo: { lugar: lugarDe(id) }, si: `${nombre} se quitó`, no: `${nombre} no se quitó` }),
  luego,
})
const agregar = /* @__PURE__ */ comando('agregarCaja', {
  ruta: 'agregar-caja',
  nombre: 'caja.agregar',
  arma: ({ id, nombre, color }: CajaDelNegocio, vuelve: boolean) => ({ sobre: id, cuerpo: vuelve ? { lugar: lugarDe(id) } : { nombre, color }, si: `${nombre} se añadió`, no: `${nombre} no se añadió` }),
  luego,
})
const cambiar = /* @__PURE__ */ comando('cambiarCaja', {
  ruta: 'cambiar-caja',
  nombre: 'caja.cambiar',
  arma: (id: string, nombre: string, cambia: object) => ({ sobre: id, cuerpo: { lugar: lugarDe(id), ...cambia }, si: `${nombre} se guardó`, no: `${nombre} no se guardó` }),
  luego,
})
const ordenar = /* @__PURE__ */ comando('ordenarCajas', {
  ruta: 'ordenar-cajas',
  nombre: 'caja.ordenar',
  arma: (ids: readonly string[]) => ({ sobre: 'orden', cuerpo: { lugares: ids.map(lugarDe) }, si: 'El orden se guardó', no: 'El orden no se guardó' }),
  luego,
})
const fijarFondo = /* @__PURE__ */ comando('fijarFondo', {
  ruta: 'fijar-fondo',
  nombre: 'caja.fijar_fondo',
  arma: (fondoFijoCentavos: number) => ({ sobre: 'fondo', cuerpo: { fondoFijoCentavos }, si: 'Con cuánto abren se guardó', no: 'Con cuánto abren no se guardó' }),
  luego,
})
const fijarReglas = /* @__PURE__ */ comando('fijarReglas', {
  ruta: 'fijar-reglas-de-caja',
  nombre: 'caja.fijar_reglas',
  arma: (cambia: Partial<Reglas>) => ({ sobre: Object.keys(cambia).join(), cuerpo: cambia, si: 'La regla se guardó', no: 'La regla no se guardó' }),
  luego,
})

const DICE_PAGAN: Readonly<Record<Reglas['pagan'], string>> = { ambos: 'Caja y gerencia', caja: 'Sólo la caja', almacen: 'Sólo gerencia', gerencia: 'Sólo gerencia' }
/** Qué se autoriza, como se lee arriba del teclado. */
function asuntoDe({ retiroCentavos, pagan, cancela }: Partial<Reglas>) {
  if (retiroCentavos !== undefined) return { que: 'Cambiar desde cuánto pide PIN un retiro', detalle: retiroCentavos === 0 ? 'Siempre' : `Desde ${enDinero(retiroCentavos / 100)}` }
  if (pagan !== undefined) return { que: 'Cambiar quién saca para pagar', detalle: DICE_PAGAN[pagan] }
  return { que: 'Cambiar quién cancela lo enviado', detalle: cancela === 'gerencia' ? 'Sólo gerencia' : 'La caja, con PIN' }
}

/** `false`: se cerró la hoja del PIN. */
async function dar(p: Paso): Promise<boolean> {
  switch (p.que) {
    case 'quitar':
      await quitar(p.id, p.nombre)
      return true
    case 'agregar':
      await agregar(p.caja, p.vuelve)
      return true
    case 'cambiar':
      await cambiar(p.id, p.nombre, p.cambia)
      return true
    case 'ordenar':
      await ordenar(p.ids)
      return true
    case 'fondo':
      await fijarFondo(p.centavos)
      return true
    case 'reglas':
      return conGerencia({ ...asuntoDe(p.cambia), de: 'administracion' }, !p.conPin, () => fijarReglas(p.cambia))
  }
}

// ─── Mandarlo ───────────────────────────────────────────────────────────────

const lasMismas = (a: CajasDelNegocio, b: CajasDelNegocio) => a.cajas.length === b.cajas.length && a.cajas.every((c) => b.cajas.some((x) => x.id === c.id))

/** Lo que no se guardó no se queda pintado: se ve lo que de verdad hay. */
function regresar() {
  porMandar = []
  if (viendo) ponerLoGuardado()
  else soltar()
}

async function mandarTodo() {
  if (mandando) return
  mandando = true
  const de = turno
  try {
    while (porMandar.length > 0) {
      const va = porMandar[0]!
      if (!base) await traerLasDelNegocio()
      if (turno !== de) return
      const van = sobreLoQueHay(base!, va.era, va.es)
      for (const paso of pasosPara(base!, van)) {
        const seDio = await dar(paso)
        if (turno !== de) return
        if (!seDio) return regresar()
      }
      // Otra persona las cambió mientras: lo que sigue ya no se armó sobre lo que hay.
      if (!lasMismas(base!, van)) {
        avisar({ titulo: 'Las cajas cambiaron en otro aparato', detalle: 'Ya las ves como quedaron. Revisa y vuelve a hacer tu cambio.', tono: 'alerta' })
        return regresar()
      }
      porMandar = porMandar.filter((c) => c !== va)
    }
    if (viendo) ponerLoGuardado()
    else soltar()
  } catch (e) {
    if (turno !== de) return
    // Sin red, o sin saber si pasó, se queda como se dejó, para «Reintentar». Si el servidor dijo que no, se ve lo que hay.
    const falta = e instanceof NoSeSabe || (e instanceof NoSePudo && e.codigo === SIN_RESPUESTA)
    if (falta && viendo) {
      // Lo dice la misma pantalla, con «Reintentar».
      espera = true
      return noSeGuardaron()
    }
    regresar()
    if (viendo) void traerLasDelNegocio().catch(() => undefined)
    if (!esDeGesto(e)) throw e
    avisar({ titulo: e.titulo, detalle: e.detalle, tono: 'alerta' })
  } finally {
    if (turno === de) mandando = false
  }
}

/** Se cambió algo en la pantalla. Lo del PIN no espera: la hoja sale al tocar. */
function guardar(c: CajasDelNegocio) {
  if (!base) return regresar()
  espera = false
  const [ultima] = porMandar.slice(-1)
  // La que ya va en camino no se toca.
  const encima = ultima && lasMismas(ultima.es, c) && !(mandando && porMandar.length === 1)
  const era = encima ? ultima.era : (ultima?.es ?? base)
  porMandar = [...(encima ? porMandar.slice(0, -1) : porMandar), { era, es: c }]
  window.clearTimeout(reloj)
  const pidePin = pasosPara(era, c).some((p) => p.que === 'reglas' && p.conPin)
  reloj = window.setTimeout(() => void mandarTodo(), pidePin ? 0 : JUNTA)
}

/** Se salió de Cajas, o ya no hay nada que mandar: vuelven a mandar las que llegan con lo demás. */
function soltar() {
  if (viendo || porMandar.length > 0) return
  base = null
  ponerCajasOtraVez()
  void traerCajas(undefined, true).catch(() => undefined)
}

/** Mientras se ve la pantalla de Cajas. Lo que devuelve va al salir. */
function ver(alLlegar: () => void, alFallar: (porque: string) => void) {
  viendo = true
  traerLasDelNegocio().then(alLlegar, (e: unknown) => alFallar(e instanceof Error ? e.message : ''))
  return () => {
    viendo = false
    // Lo que se quedó esperando «Reintentar» no se guardó: no se queda pintado.
    if (espera) porMandar = []
    soltar()
  }
}

/** Una vez, al abrir la página: Configuración → Cajas guarda aquí en vez de en el aparato. */
export function prepararCajas() {
  alGuardarCajas({ guarda: guardar, falta: () => porMandar.length > 0, suId: lugarQueSigue, ver })
  conAjustesDeCajas(
    (pone) => {
      if (porMandar.length > 0) return
      if (!viendo) return pone()
      // Algo cambió en las cajas mientras se ven aquí: se pide con lo suyo, que en ésta no viene.
      void traerLasDelNegocio().catch(() => undefined)
    },
    () => {
      window.clearTimeout(reloj)
      turno++
      mandando = false
      porMandar = []
      espera = false
      base = null
    },
  )
}
