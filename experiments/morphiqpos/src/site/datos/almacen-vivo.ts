import type {
  CalendarioPorPagar, ComprasYGastos, FichaDeProveedor, GastoFijo, InventarioEnPantalla, MotivosDeMerma, MovimientosDeInsumo, PorAtender, PreparacionesEnPantalla, ProveedoresEnPantalla, RecetaEnPantalla, RegistrosEnPantalla,
} from '@morphiqpos/contracts'

import type { Almacen, DelServidor, Diferencia, InsumoDelAlmacen, Operacion, PorPagar, Preparacion } from '~/data/almacen'

import { ponerAlmacen, type QueSeMira, type VistaDelAlmacen } from '../almacen'
import { personaActual } from '../persona'
import { alSoltarFila, porQueNoLlega } from './fila'
import { alContestar, FalloMotor, pedir } from './motor'
import { aDia, conteosDe, deDia, documentosDe, fijoDelServidor, historiaDelServidor, papelesDe, preparacionDe, proveedorDelServidor, renglonesDe, seAcabaDe, tiradoDe, traducirInventario } from './traducir-almacen'

// EL ALMACÉN QUE MANDA EL MOTOR. Se pide sólo lo de la vista que alguien está viendo y se vuelve a pedir mientras la ve: lo que otra
// persona contó, compró o pagó se nota aquí sin tocar nada. Encima va lo que se acaba de escribir y todavía va en camino. Guardar es
// de almacen-editado.ts.

/** Cada cuánto se vuelve a pedir mientras se está viendo (ms). */
const CADA = 15_000
/** De cuántos proveedores a la vez se pide su ficha. */
const JUNTOS = 5

type Leido = Readonly<{
  porAtender?: PorAtender
  inventario?: InventarioEnPantalla
  proveedores?: ProveedoresEnPantalla
  /** Con quién se habla y cuánto fía no vienen en la lista. */
  fichas: ReadonlyMap<string, FichaDeProveedor>
  papeles?: ComprasYGastos
  fijos?: readonly GastoFijo[]
  porPagar?: CalendarioPorPagar
  motivos?: MotivosDeMerma
  registros?: RegistrosEnPantalla
  preparaciones?: PreparacionesEnPantalla
  /** Por «platillo x» o «preparacion x». */
  recetas: ReadonlyMap<string, RecetaEnPantalla>
  movimientos: ReadonlyMap<string, MovimientosDeInsumo>
}>
const NADA: Leido = { fichas: new Map(), recetas: new Map(), movimientos: new Map() }
let leido: Leido = NADA
export const loLeido = () => leido
let porque: string | undefined

/** Lo que se hizo en esta página: el motor lo guarda, pero no lo devuelve en ninguna lista con lo que hace falta para verlo aquí. */
let hechas: readonly Operacion[] = []
let conteos: Readonly<Record<string, Diferencia>> = {}
let saldadas: ReadonlyMap<string, PorPagar> = new Map()
/** Lo que se dio de alta a media nota o a media receta: existe en el servidor en cuanto ella se guarda, con otro id. */
let nuevos: ReadonlyMap<string, InsumoDelAlmacen | Preparacion> = new Map()
/** De ésos, los que todavía se ofrecen. */
let aLaVista: ReadonlySet<string> = new Set()
const esInsumo = (n: InsumoDelAlmacen | Preparacion): n is InsumoDelAlmacen => !('renglones' in n)
const mismoNombre = (a: string) => (x: { nombre: string }) => x.nombre.trim().toLowerCase() === a.trim().toLowerCase()
const yaGuardado = (n: InsumoDelAlmacen | Preparacion) => ('renglones' in n ? leido.preparaciones?.preparaciones : leido.inventario?.insumos)?.find(mismoNombre(n.nombre))
/** El que le puso el servidor, si ya se guardó. */
export const idReal = (id: string) => {
  const n = nuevos.get(id)
  return (n && yaGuardado(n)?.id) ?? id
}
/** El insumo que todavía no está en el servidor: se manda con su nombre. */
export const elNuevo = (id: string): InsumoDelAlmacen | undefined => {
  const n = nuevos.get(id)
  return n && esInsumo(n) && !yaGuardado(n) ? n : undefined
}

// ─── La hora ────────────────────────────────────────────────────────────────

let adelanto = 0
/** Cuándo pasó algo, con el reloj del servidor: con el de un aparato adelantado, lo que se cuenta no cuadraría con lo que se vendió. */
export const horaDelServidor = () => new Date(Math.round(Date.now() - adelanto))
/** «2026-12-26»: a la una de la mañana todavía es el día de anoche. El motor también recibe la nota con la fecha del calendario. */
export const diaDelNegocio = () => leido.porPagar?.hoy ?? aDia(horaDelServidor().getTime())

// ─── Lo que se ve ───────────────────────────────────────────────────────────

export type Cambio = (a: Almacen) => Almacen
let encima: readonly Cambio[] = []
/** Cuántas veces se ha guardado algo, y con cuál de ellas está al día lo que se ve. */
let guardadas = 0
let alDiaCon = 0

/** Los pagos de hoy: los de esta página saben a qué notas; de los demás sólo se sabe a quién y cuánto. */
function pagosDeHoy(hoy: number) {
  // De madrugada, lo de esta noche ya trae la fecha del calendario.
  const dia = diaDelNegocio()
  const mios = hechas.filter((o) => o.tipo === 'pago')
  const deshechos = new Set(leido.porPagar?.pagadosEsteMes.filter((p) => p.deshecho).map((p) => p.operacionId))
  const otros = (leido.porPagar?.pagadosEsteMes ?? []).filter((p) => p.fecha >= dia && !p.deshecho && !mios.some((o) => o.id === p.operacionId))
  return {
    pagos: [
      ...otros.map((p): Operacion => ({ id: p.operacionId, tipo: 'pago', cuando: hoy, quien: '', dice: p.proveedor, movimientos: [], total: p.centavos, pagos: [{ forma: p.pago, centavos: p.centavos }], abonos: [{ id: `pago-${p.operacionId}`, centavos: p.centavos }] })),
      ...mios.map((o) => (deshechos.has(o.id) && !o.deshecha ? { ...o, deshecha: hoy } : o)),
    ],
    notas: otros.map((p): PorPagar => ({ id: `pago-${p.operacionId}`, proveedor: null, dice: p.proveedor, total: p.centavos, debe: 0, vence: hoy })),
  }
}

const QUE_PIDE: Readonly<Record<VistaDelAlmacen, readonly (keyof Leido)[]>> = {
  hay: ['inventario', 'proveedores'],
  contar: ['inventario', 'motivos', 'registros'],
  comprar: ['inventario', 'proveedores', 'papeles', 'fijos', 'porPagar'],
  pagar: ['porPagar', 'proveedores'],
}

function armar(): Almacen {
  const hoy = Date.now()
  const inv = leido.inventario && traducirInventario(leido.inventario, hoy)
  const { pagos, notas } = pagosDeHoy(hoy)
  const documentos = leido.porPagar ? documentosDe(leido.porPagar) : []
  const de = (tipo: 'platillo' | 'preparacion') => [...leido.recetas].filter(([k]) => k.startsWith(tipo)).map(([, r]) => r)
  const conReceta = new Map(de('preparacion').map((r) => [r.de.id, r]))
  const porGuardar = [...nuevos.values()].filter((n) => aLaVista.has(n.id) && !yaGuardado(n))
  const conSuReceta = leido.inventario && leido.preparaciones ? de('platillo').map((r) => `receta ${r.de.id}`) : []
  const servidor: DelServidor = {
    llego: new Set([...(Object.keys(QUE_PIDE) as VistaDelAlmacen[]).filter((v) => QUE_PIDE[v].every((k) => leido[k] !== undefined)), ...conSuReceta]),
    ...(porque && { porque }),
    ...(inv?.servidor ?? { de: {}, lugares: [], vale: { centavos: 0, sinCosto: 0 }, comprar: [] }),
    ...(leido.porPagar && { hoy: deDia(leido.porPagar.hoy) }),
    seAcaba: leido.porAtender ? seAcabaDe(leido.porAtender) : [],
    historia: Object.fromEntries([...leido.movimientos].map(([id, m]) => [id, historiaDelServidor(m)])),
    // Lo que dice el servidor manda: cambia si se deshace uno de antes.
    conteos: Object.assign({ ...conteos }, ...[...leido.movimientos.values()].map(conteosDe)),
    debe: { total: leido.porPagar?.debeCentavos ?? 0, a: Object.fromEntries((leido.proveedores?.proveedores ?? []).map((p) => [p.id, p.debeCentavos])) },
    toca: new Set(leido.papeles?.tocanHoy.map((g) => g.id)),
    motivos: leido.motivos?.motivos.map((m) => m.nombre) ?? [],
    tirado: leido.registros ? tiradoDe(leido.registros) : [],
  }
  return {
    insumos: [...(inv?.insumos ?? []), ...porGuardar.filter(esInsumo)],
    recetas: Object.fromEntries(de('platillo').map((r) => [r.de.id, renglonesDe(r)])),
    preparaciones: [
      ...(leido.preparaciones?.preparaciones ?? []).map((p) => {
        const suya = conReceta.get(p.id)
        return suya ? preparacionDe(suya, p.unidad) : { id: p.id, nombre: p.nombre, unidad: p.unidad, rinde: p.rinde, renglones: [] }
      }),
      ...porGuardar.filter((n): n is Preparacion => !esInsumo(n)),
    ],
    proveedores: (leido.proveedores?.proveedores ?? []).map((p) => proveedorDelServidor(p, leido.fichas.get(p.id))),
    operaciones: [...(leido.papeles ? papelesDe(leido.papeles, diaDelNegocio()) : []), ...pagos, ...hechas.filter((o) => o.tipo !== 'pago')],
    porPagar: [...documentos, ...[...saldadas.values()].filter((d) => !documentos.some((x) => x.id === d.id)), ...notas],
    fijos: leido.fijos?.map(fijoDelServidor) ?? [],
    servidor,
  }
}
const pintar = () => ponerAlmacen(encima.reduce((a, hace) => hace(a), armar()))

/** Se ve ya. Cuando se sabe que se guardó, se quita al llegar cómo quedó; si no se guardó, se quita y queda lo que de verdad hay. */
export function porEncima(hace: Cambio) {
  encima = [...encima, hace]
  pintar()
  const con = guardadas
  const quita = () => {
    encima = encima.filter((x) => x !== hace)
    pintar()
  }
  return {
    quita,
    si: () => {
      if (alDiaCon === guardadas && guardadas > con) quita()
      else porQuitar = [...porQuitar, hace]
    },
  }
}
/** Se guardaron y todavía no llega cómo quedó. */
let porQuitar: readonly Cambio[] = []

export function anotarHecha(o: Operacion, conteo?: Diferencia) {
  hechas = [...hechas, o]
  if (conteo) conteos = { ...conteos, [o.id]: conteo }
  pintar()
}
export function marcarDeshecha(id: string) {
  hechas = hechas.map((o) => (o.id === id ? { ...o, deshecha: Date.now() } : o))
  pintar()
}
export const loHecho = (id: string) => hechas.find((o) => o.id === id)
export function recordarPagadas(son: readonly PorPagar[]) {
  saldadas = new Map([...saldadas, ...son.map((d) => [d.id, { ...d, debe: 0 }] as const)])
}
export function ponerNuevo(n: InsumoDelAlmacen | Preparacion) {
  nuevos = new Map([...nuevos, [n.id, n]])
  aLaVista = new Set([...aLaVista, n.id])
  pintar()
}
/** Ya no se ofrecen. Lo que va en camino con uno de ellos todavía sabe cómo se llama. */
export function quitarNuevos(ids: readonly string[] = [...aLaVista]) {
  if (!ids.some((id) => aLaVista.has(id))) return
  aLaVista = new Set([...aLaVista].filter((id) => !ids.includes(id)))
  pintar()
}

// ─── Lo que se pide ─────────────────────────────────────────────────────────

type Pone = (l: Leido) => Leido
type Opciones = Readonly<{ sola: boolean }>
const con = <K, V>(m: ReadonlyMap<K, V>, k: K, v: V): ReadonlyMap<K, V> => new Map([...m, [k, v]])

async function traerRecetas(platillo: string, o: Opciones): Promise<Pone> {
  const son = new Map<string, RecetaEnPantalla>()
  // Una preparación puede llevar otra: sin sus renglones no se sabe lo que cuesta.
  let faltan: readonly { tipo: 'platillo' | 'preparacion'; id: string }[] = [{ tipo: 'platillo', id: platillo }]
  while (faltan.length) {
    const r = await Promise.all(faltan.map(async (de) => [`${de.tipo} ${de.id}`, (await pedir<RecetaEnPantalla>('receta', de, o)).datos] as const))
    r.forEach(([k, v]) => son.set(k, v))
    const lleva = r.flatMap(([, v]) => v.renglones.flatMap((x) => (x.de.tipo === 'preparacion' ? [x.de.preparacion.id] : [])))
    faltan = [...new Set(lleva)].filter((id) => !son.has(`preparacion ${id}`)).map((id) => ({ tipo: 'preparacion', id }))
  }
  return (l) => ({ ...l, recetas: new Map([...l.recetas, ...son]) })
}

/** De quiénes ya se tiene la ficha en esta visita. */
let frescas = new Set<string>()
async function traerProveedores(o: Opciones): Promise<Pone> {
  const { datos } = await pedir<ProveedoresEnPantalla>('proveedores', {}, o)
  const faltan = datos.proveedores.map((p) => p.id).filter((id) => !frescas.has(id))
  const fichas: FichaDeProveedor[] = []
  for (let i = 0; i < faltan.length; i += JUNTOS) fichas.push(...(await Promise.all(faltan.slice(i, i + JUNTOS).map(async (id) => (await pedir<FichaDeProveedor>('proveedor', { id }, o)).datos))))
  return (l) => {
    fichas.forEach((f) => frescas.add(f.id))
    return { ...l, proveedores: datos, fichas: new Map([...l.fichas, ...fichas.map((f) => [f.id, f] as const)]) }
  }
}

/** Cada cosa que se pide. Las de una sola llevan cuál: «movimientos i1». */
async function pide(que: string, o: Opciones): Promise<Pone> {
  const [clave, id = ''] = que.split(' ')
  switch (clave) {
    case 'inventario': {
      const { datos } = await pedir<InventarioEnPantalla>('inventario', {}, o)
      // La suya, con milésimas: la del encabezado viene en segundos, y lo contado quedaría antes de lo que acaba de llegar.
      adelanto = Date.now() - Date.parse(datos.ahora)
      return (l) => ({ ...l, inventario: datos })
    }
    case 'porAtender': {
      const { datos } = await pedir<PorAtender>('por-atender', {}, o)
      return (l) => ({ ...l, porAtender: datos })
    }
    case 'proveedores':
      return traerProveedores(o)
    case 'papeles': {
      const { datos } = await pedir<ComprasYGastos>('compras-y-gastos', {}, o)
      return (l) => ({ ...l, papeles: datos })
    }
    case 'fijos': {
      const { datos } = await pedir<{ fijos: readonly GastoFijo[] }>('gastos-fijos', {}, o)
      return (l) => ({ ...l, fijos: datos.fijos })
    }
    case 'porPagar': {
      const { datos } = await pedir<CalendarioPorPagar>('por-pagar', {}, o)
      return (l) => ({ ...l, porPagar: datos })
    }
    case 'motivos': {
      const { datos } = await pedir<MotivosDeMerma>('motivos-de-merma', {}, o)
      return (l) => ({ ...l, motivos: datos })
    }
    case 'registros': {
      const { datos } = await pedir<RegistrosEnPantalla>('registros', { familias: ['compra'] }, o)
      return (l) => ({ ...l, registros: datos })
    }
    case 'preparaciones': {
      const { datos } = await pedir<PreparacionesEnPantalla>('preparaciones', {}, o)
      return (l) => ({ ...l, preparaciones: datos })
    }
    case 'movimientos': {
      const { datos } = await pedir<MovimientosDeInsumo>('movimientos-de-insumo', { insumoId: id }, o)
      return (l) => ({ ...l, movimientos: con(l.movimientos, id, datos) })
    }
    default:
      return traerRecetas(id, o)
  }
}

const miradas = new Set<QueSeMira>()
const loQueLleva = (q: QueSeMira): readonly string[] => ('dia' in q ? ['porAtender'] : 'vista' in q ? QUE_PIDE[q.vista] : 'insumo' in q ? [`movimientos ${q.insumo}`, 'motivos'] : ['inventario', 'preparaciones', `receta ${q.receta}`])
const haceFalta = () => [...new Set([...miradas].flatMap(loQueLleva))]

const llego = new Map<string, number>()
const puesta = new Map<string, number>()
let pedidas = 0
async function recoger(claves: readonly string[], sola: boolean): Promise<void> {
  const de = personaActual()?.id
  const turno = ++pedidas
  const van = guardadas
  const r = await Promise.allSettled(claves.map((c) => pide(c, { sola })))
  // Ya es de otra persona, o se guardó algo mientras venía.
  if (!de || personaActual()?.id !== de || van !== guardadas) return
  r.forEach((x, i) => {
    const clave = claves[i]!
    // Contestó después de una más nueva.
    if (x.status !== 'fulfilled' || (puesta.get(clave) ?? 0) > turno) return
    puesta.set(clave, turno)
    llego.set(clave, performance.now())
    leido = x.value(leido)
  })
  const mal = r.find((x) => x.status === 'rejected')
  if (mal && !(mal.reason instanceof FalloMotor)) throw mal.reason
  porque = mal ? porQueNoLlega(mal.reason as FalloMotor) : undefined
  if (!mal && haceFalta().every((c) => claves.includes(c))) {
    alDiaCon = van
    encima = encima.filter((x) => !porQuitar.includes(x))
    porQuitar = []
  }
  pintar()
  if (mal) throw mal.reason
}
const viejas = () => haceFalta().filter((c) => performance.now() - (llego.get(c) ?? -Infinity) >= CADA)
/** Mientras alguien lo ve. Lo llama datos/vigia.ts en cada vuelta. */
export async function traerAlmacen(sola = false): Promise<void> {
  const faltan = viejas()
  if (faltan.length) await buscar(faltan, sola)
}
/** Si no llega se sigue viendo lo que había; sin nada, la pantalla dice por qué. */
export const buscar = (claves = haceFalta(), sola = false): Promise<void> =>
  recoger(claves, sola).catch((e: unknown) => {
    if (!(e instanceof FalloMotor)) throw e
  })

/** Se guardó algo: lo que ya venía en camino es de antes. */
export async function alDia() {
  guardadas++
  llego.clear()
  await recoger(haceFalta(), false)
}

export function mirar(que: QueSeMira): () => void {
  miradas.add(que)
  if ('vista' in que) frescas = new Set()
  const faltan = viejas()
  if (faltan.length) void buscar(faltan)
  return () => {
    miradas.delete(que)
    // Lo que se dio de alta y no se llegó a guardar con su nota o su receta no se queda en la lista.
    if (!miradas.size) quitarNuevos()
  }
}

function soltar() {
  leido = NADA
  porque = undefined
  hechas = []
  conteos = {}
  saldadas = new Map()
  nuevos = new Map()
  aLaVista = new Set()
  encima = []
  porQuitar = []
  frescas = new Set()
  llego.clear()
  pintar()
}

/** Una vez, al abrir la página. */
export function prepararAlmacenVivo() {
  alSoltarFila(soltar)
  alContestar('guardar-proveedor', (datos) => {
    const f = datos as FichaDeProveedor
    leido = { ...leido, fichas: con(leido.fichas, f.id, f) }
  })
  pintar()
}
