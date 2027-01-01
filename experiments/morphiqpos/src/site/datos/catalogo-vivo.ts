import type { InsumoEnInventario, InventarioEnPantalla, MotivosDeMerma, PreguntaDelPulso, PulsoEnPantalla, ReporteDePeriodo } from '@morphiqpos/contracts'
import { useEffect, useSyncExternalStore } from 'react'

import type { UnidadBase } from '~/data/medidas'
import { MOTIVOS_DE_SIEMPRE } from '~/data/motivos'

import type { CatalogoVivo, Compra, Hecho, MotivoDelNegocio, ParaQue } from '../catalogo'
import { personaActual, usePersona } from '../persona'
import { alCambiarVenta, ventaGuardada, ventaSeSabe } from '../venta-guardada'
import { archivarInsumo, cuerpoDeInsumo, guardarInsumo } from './almacen-editado'
import { formar, porQueNoLlego, yaNoEsLoQueVeia } from './fila'
import { FalloMotor, pedir } from './motor'
import { soloLaVe } from './puestos'
import { abrirVentas, cambiarVenta, faltaGuardarVentas } from './ventas-vivas'

// CATÁLOGO E INSUMOS CON EL MOTOR. Nada de aquí es otra lista: cómo se compra cada cosa es del insumo, el mismo de Almacén; los motivos para
// cancelar, descontar e invitar van con «Ventas y cobro», y los de la merma son los que ya tiene el servidor. Cuántas veces se usó cada uno
// sale del reporte del mes, el de Negocio. Cambian de vez en cuando: se piden al entrar y al volver a la pestaña, juntos en una llamada.
//
// Se ve al instante y se manda en fila (datos/fila.ts). Lo que ya cambió otra persona no se pisa: lo cuida la versión del insumo.

/** Al volver a la pestaña, desde cuándo ya es viejo (ms). */
const VIEJO = 60_000

type Suyo = Pick<InsumoEnInventario, 'id' | 'nombre' | 'unidad' | 'presentaciones' | 'gastoDiario'>
type Presentaciones = Suyo['presentaciones']
type Leido = Readonly<{
  /** Vacío y `sinAlmacen`: el plan del negocio no trae inventario. */
  insumos?: readonly InsumoEnInventario[]
  sinAlmacen?: true
  merma?: MotivosDeMerma['motivos']
  /** Nulo: no se pudo saber. */
  noSeCobro?: ReporteDePeriodo['noSeCobro'] | null
}>
const NADA: Leido = {}
let leido = NADA
let porque: string | undefined
let deQuien: string | undefined
let al = -Infinity
type Capa = (son: readonly Suyo[]) => readonly Suyo[]
/** Lo que ya se ve y todavía va en camino. */
let capas: readonly Capa[] = []
/** Lo último que se hizo, y cómo se regresa. */
let vuelta: (() => Hecho) | null = null
/** Lo que se añadió en esta visita se queda arriba. */
let arriba: readonly string[] = []

const oyentes = new Set<() => void>()
let foto: { de: readonly unknown[]; son: CatalogoVivo | null } | undefined
const pintar = () => {
  foto = undefined
  oyentes.forEach((o) => o())
}
const suscribir = (o: () => void) => {
  oyentes.add(o)
  const suelta = alCambiarVenta(o)
  return () => {
    oyentes.delete(o)
    suelta()
  }
}
const no = (motivo: string) => ({ ok: false, porque: motivo }) as const
const igual = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' }) === 0

// ─── Lo que se ve ───────────────────────────────────────────────────────────

/** Por su nombre: al darlo de alta, el servidor le pone otro id y sigue siendo el mismo. */
const idDe = (insumo: string, empaque: string) => `${insumo}-${empaque}`.toLowerCase()
function compras(): readonly Compra[] {
  const son = capas
    .reduce((todos, hace) => hace(todos), (leido.insumos ?? []) as readonly Suyo[])
    .flatMap((i) => i.presentaciones.map((p): Compra => ({ id: idDe(i.nombre, p.nombre), insumoId: i.id, insumo: i.nombre, empaque: p.nombre, trae: p.trae, unidad: i.unidad, gastoDiario: i.gastoDiario })))
  const nuevas = arriba.flatMap((id) => son.find((c) => c.id === id) ?? [])
  return [...nuevas, ...son.filter((c) => !arriba.includes(c.id))]
}

const CLASE = { cancelar: 'cancelacion', descuento: 'descuento', cortesia: 'cortesia' } as const
type DeLaVenta = keyof typeof CLASE
/** Al cambiarle el nombre a uno, sigue siendo el mismo renglón. */
let ids: ReadonlyMap<string, string> = new Map()
const llave = (para: ParaQue, nombre: string) => `${para} ${nombre.toLowerCase()}`
const nombresDe = (para: DeLaVenta, v = ventaGuardada()): readonly string[] => v.motivos?.[para] ?? MOTIVOS_DE_SIEMPRE[para].map((m) => m.nombre)
function deLaVenta(para: DeLaVenta): readonly MotivoDelNegocio[] {
  const usados = leido.noSeCobro
  return nombresDe(para).map((nombre) => ({
    id: ids.get(llave(para, nombre)) ?? nombre.toLowerCase(),
    nombre,
    veces: usados ? usados.filter((x) => x.clase === CLASE[para] && igual(x.motivo, nombre)).reduce((s, x) => s + x.veces, 0) : null,
  }))
}
const LA_MERMA: readonly ParaQue[] = ['merma']
const TODAS: readonly ParaQue[] = ['merma', 'cancelar', 'descuento', 'cortesia']

/** Nulo: todavía no llega. */
function catalogoVivo(): CatalogoVivo | null {
  if (deQuien === undefined || deQuien !== personaActual()?.id || !leido.insumos || !ventaSeSabe()) return null
  const de = [leido, capas, arriba, ventaGuardada(), faltaGuardarVentas(), vuelta, soloLaVe()]
  if (!foto || foto.de.some((x, i) => x !== de[i])) {
    foto = {
      de,
      son: {
        compras: compras(),
        motivos: {
          merma: (leido.merma ?? []).map((m) => ({ id: m.id, nombre: m.nombre, veces: m.veces ?? null })),
          cancelar: deLaVenta('cancelar'),
          descuento: deLaVenta('descuento'),
          cortesia: deLaVenta('cortesia'),
        },
        avisos: { dias: 0, apagaLaCarta: false },
        puedeDeshacer: vuelta !== null,
        guardado: !faltaGuardarVentas(),
        fijos: soloLaVe() ? TODAS : LA_MERMA,
        ...(leido.sinAlmacen && { sinAlmacen: true }),
      },
    }
  }
  return foto.son
}

// ─── Lo que se pide ─────────────────────────────────────────────────────────

const NO_LO_TRAE = 'PAQUETE_NO_INCLUYE'
type Llego<T> = { datos: T } | { codigo: string; mensaje: string }
async function pideTodo(sola: boolean): Promise<void> {
  const de = deQuien
  al = performance.now()
  // Del primero del mes para acá. Por días hacia atrás: cuál es hoy lo dice el servidor.
  const pide: readonly PreguntaDelPulso[] = [
    { accion: 'inventario', cuerpo: {} },
    { accion: 'motivos-de-merma', cuerpo: { con: 'veces' } },
    { accion: 'reporte', cuerpo: { desde: 1 - new Date().getDate(), hasta: 0 } },
  ]
  try {
    const { datos } = await pedir<PulsoEnPantalla>('pulso', { pide }, { sola })
    if (deQuien !== de || datos.de !== de) return
    const [inventario, merma, reporte] = datos.van.map((va): Llego<unknown> => ('error' in va ? va.error : { datos: 'datos' in va ? va.datos : undefined }))
    const sinAlmacen = 'codigo' in inventario! && inventario.codigo === NO_LO_TRAE
    if ('codigo' in inventario! && !sinAlmacen) throw new FalloMotor(inventario.codigo, inventario.mensaje)
    leido = {
      insumos: 'datos' in inventario! ? (inventario.datos as InventarioEnPantalla).insumos : [],
      ...(sinAlmacen && { sinAlmacen }),
      ...('datos' in merma! && { merma: (merma.datos as MotivosDeMerma).motivos }),
      noSeCobro: 'datos' in reporte! ? (reporte.datos as ReporteDePeriodo).noSeCobro : null,
    }
    porque = undefined
  } catch (e) {
    if (deQuien !== de) return
    al = -Infinity
    if (!(e instanceof FalloMotor)) throw e
    porque = porQueNoLlego(e)
  }
  pintar()
}
/** Entró otra persona: lo de la anterior no se queda, ni su «Deshacer». */
function empezar() {
  const de = personaActual()?.id
  if (deQuien !== de) {
    leido = NADA
    porque = undefined
    deQuien = de
    capas = []
    ids = new Map()
  }
  vuelta = null
  arriba = []
  pintar()
  if (de) void pideTodo(false)
}
const reintentarLlegar = () => void pideTodo(false)

/** Se abrió la pantalla. Contesta con qué se suelta. */
function abrir(): () => void {
  empezar()
  const suelta = abrirVentas()
  // Si no llegó, al volver la conexión o la pestaña se pide otra vez.
  const alVolver = () => void (!document.hidden && performance.now() - al >= VIEJO && deQuien && pideTodo(true))
  document.addEventListener('visibilitychange', alVolver)
  window.addEventListener('online', alVolver)
  return () => {
    suelta()
    document.removeEventListener('visibilitychange', alVolver)
    window.removeEventListener('online', alVolver)
  }
}
function useCatalogo(): CatalogoVivo | null {
  const de = usePersona()?.id
  useEffect(abrir, [de])
  return useSyncExternalStore(suscribir, catalogoVivo, catalogoVivo)
}
/** Por qué no llega. */
const usePorQue = () => useSyncExternalStore(suscribir, () => (leido.insumos ? undefined : porque))

// ─── Cómo se compra ─────────────────────────────────────────────────────────

function ponInsumo(x: InsumoEnInventario) {
  const hay = leido.insumos ?? []
  leido = { ...leido, insumos: hay.some((i) => i.id === x.id) ? hay.map((i) => (i.id === x.id ? x : i)) : [x, ...hay] }
}
/** Se ve ya y se manda cuando le toca. Se cumple cuando se guardó; si no, dice por qué y se quita. */
async function manda(que: string, capa: Capa, hacer: () => Promise<unknown>, deshace: typeof vuelta): Promise<boolean> {
  capas = [...capas, capa]
  vuelta = deshace
  pintar()
  let mal: unknown
  const paro = await formar(que, { no: (e) => ((mal = e), true) }, hacer)
  capas = capas.filter((x) => x !== capa)
  if (paro !== 'si') {
    if (vuelta === deshace) vuelta = null
    void pideTodo(false)
  }
  pintar()
  if (mal) throw mal
  return paro === 'si'
}
const elInsumo = (nombre: string) => leido.insumos?.find((i) => igual(i.nombre, nombre))
/** Cambia cómo se compra uno que ya está. Lo demás del insumo se manda como lo tiene el servidor. */
function enSuInsumo(nombre: string, hace: (son: Presentaciones) => Presentaciones, deshace: () => Hecho): Hecho {
  const capa: Capa = (son) => son.map((i) => (igual(i.nombre, nombre) ? { ...i, presentaciones: hace(i.presentaciones) } : i))
  const va = manda(nombre, capa, async () => {
    const x = elInsumo(nombre)
    if (!x) throw yaNoEsLoQueVeia()
    let dijo = false
    await guardarInsumo(cuerpoDeInsumo(x, { presentaciones: hace(x.presentaciones) }), (datos) => {
      dijo = true
      ponInsumo(datos as InsumoEnInventario)
    })
    // Se perdió la respuesta, pero pasó: cómo quedó se pregunta.
    if (!dijo) await pideTodo(false)
  }, deshace)
  return { ok: true, va }
}
const suyo = (c: Compra) => (p: Presentaciones[number]) => igual(p.nombre, c.empaque)
const NUEVA = (empaque: string, trae: string) => ({ id: '', nombre: empaque, trae })

const trae = (c: Compra, cuanto: string): Hecho =>
  enSuInsumo(c.insumo, (son) => son.map((p) => (suyo(c)(p) ? { ...p, trae: cuanto } : p)), () => trae({ ...c, trae: cuanto }, c.trae))
function quita(c: Compra): Hecho {
  const estaba = compras().filter((x) => x.insumo === c.insumo).findIndex((x) => x.id === c.id)
  return enSuInsumo(c.insumo, (son) => son.filter((p) => !suyo(c)(p)), () => regresa(c, Math.max(0, estaba)))
}
/** La pone en su lugar; si ya está, no la repite. */
const regresa = (c: Compra, donde: number): Hecho =>
  enSuInsumo(c.insumo, (son) => (son.some(suyo(c)) ? son : [...son.slice(0, donde), NUEVA(c.empaque, c.trae), ...son.slice(donde)]), () => quita(c))

const CABEN = 12
function anade(que: Readonly<{ insumo: string; empaque: string; trae: string; unidad: UnidadBase }>): Hecho<{ id: string }> {
  // Puede estar en Almacén sin que se haya dicho cómo se compra.
  const ya = elInsumo(que.insumo)
  if (ya && ya.unidad !== que.unidad) return no(seCuentaEn(ya))
  if (ya && ya.presentaciones.length >= CABEN) return no(`${ya.nombre} ya se compra de ${CABEN} maneras. Quita una primero.`)
  const nombre = ya?.nombre ?? que.insumo
  const c: Compra = { ...que, id: idDe(nombre, que.empaque), insumoId: ya?.id ?? '', insumo: nombre, gastoDiario: ya?.gastoDiario ?? null }
  arriba = [c.id, ...arriba]
  // Al final: con la primera, Almacén sugiere cuánto pedir.
  const h = ya ? regresa(c, ya.presentaciones.length) : daDeAlta(c)
  return h.ok ? { ...h, id: c.id } : h
}
function daDeAlta(c: Compra): Hecho {
  const presentaciones = [NUEVA(c.empaque, c.trae)]
  const nuevo: Suyo = { id: '', nombre: c.insumo, unidad: c.unidad, presentaciones, gastoDiario: null }
  const capa: Capa = (son) => (son.some((i) => igual(i.nombre, c.insumo)) ? son : [nuevo, ...son])
  const cuerpo = { id: null, version: null, nombre: c.insumo, unidad: c.unidad, categoria: null, lugarId: null, proveedorId: null, presentaciones: [{ nombre: c.empaque, trae: c.trae }], minimo: null, llevaCuenta: true }
  const va = manda(c.insumo, capa, async () => {
    let dijo = false
    await guardarInsumo(cuerpo, (datos) => {
      dijo = true
      ponInsumo(datos as InsumoEnInventario)
    })
    if (!dijo) await pideTodo(false)
  }, () => daDeBaja(c))
  return { ok: true, va }
}
/** Sólo para deshacer el que se acaba de dar de alta: quitar cómo se compra uno no lo saca del inventario. */
function daDeBaja(c: Compra): Hecho {
  const va = manda(c.insumo, (son) => son.filter((i) => !igual(i.nombre, c.insumo)), async () => {
    const x = elInsumo(c.insumo)
    if (!x) return
    await archivarInsumo(x.id)
    leido = { ...leido, insumos: leido.insumos?.filter((i) => i.id !== x.id) }
  }, null)
  return { ok: true, va }
}
const EN = { g: 'kilos', ml: 'litros', pieza: 'piezas' } as const
const seCuentaEn = (i: Suyo) => `${i.nombre} se cuenta en ${EN[i.unidad]}.`

// ─── Los motivos ────────────────────────────────────────────────────────────

/** Los que acepta el servidor. */
const MOTIVOS = 12
const LETRAS = 3
function motivos(para: ParaQue, suyos: readonly MotivoDelNegocio[]): Hecho {
  if (para === 'merma') return no('Los de la merma no se cambian aquí.')
  if (suyos.length > MOTIVOS) return no(`Caben ${MOTIVOS}. Quita uno primero.`)
  if (suyos.some((m) => m.nombre.length < LETRAS)) return no('Escríbelo un poco más largo.')
  const antes = deLaVenta(para)
  ids = new Map([...ids, ...suyos.map((m) => [llave(para, m.nombre), m.id] as const)])
  const deshace = () => motivos(para, antes)
  vuelta = deshace
  const v = ventaGuardada()
  const va = cambiarVenta({ ...v, motivos: { ...{ cancelar: null, descuento: null, cortesia: null }, ...v.motivos, [para]: suyos.map((m) => m.nombre) } }).catch((e: unknown) => {
    if (vuelta === deshace && !faltaGuardarVentas()) vuelta = null
    pintar()
    throw e
  })
  pintar()
  return { ok: true, va }
}

/** El último cambio, uno solo. */
function deshacer(): Hecho {
  if (!vuelta) return no('No hay nada que deshacer.')
  const h = vuelta()
  vuelta = null
  pintar()
  return h
}

const useMotivos = (para: ParaQue): readonly string[] => {
  const v = useSyncExternalStore(alCambiarVenta, ventaGuardada)
  return para === 'merma' ? [] : nombresDe(para, v)
}

/** Sin el motor es `null`, y nada de esto queda en el armado. */
export const catalogoDelMotor =
  typeof __MOTOR__ !== 'undefined' && __MOTOR__
    ? {
        abrir,
        useCatalogo,
        catalogoVivo,
        usePorQue,
        reintentarLlegar,
        trae,
        anade,
        quita,
        motivos,
        deshacer,
        reintentar: (): Hecho => ({ ok: true, va: cambiarVenta(ventaGuardada()) }),
        useMotivos,
      }
    : null
