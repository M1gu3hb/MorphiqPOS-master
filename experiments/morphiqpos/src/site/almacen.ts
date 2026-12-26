import { useSyncExternalStore } from 'react'

import { comprar, contar, deshacer, gastar, gastoDeCocina, mandar, meter, moverVencimiento, noSeDeshace, pagar, regresar, sacar, veces, type Almacen, type Cantidad, type Firma, type GastoFijo, type InsumoDelAlmacen, type Nota, type Operacion, type Pago, type Preparacion, type Proveedor, type Que, type Renglon, type Subida, type Vistas } from '~/data/almacen'
import { almacenDeMuestra } from '~/data/almacen-muestra'
import { noPuedeSalir } from '~/data/caja'
import { esDeLlevar } from '~/data/llevar'
import type { Linea } from '~/data/menu'

import { MOTOR } from './datos/encendido'
import { cajaDe, cifrasDelTurno, type Sesion } from './datos/estado'
import { personaActual } from './persona'
import { alCambiarSesion, deshacerMovimiento, registrarMovimiento, sesion } from './sesion'

// El almacén, vivo: lo que se compra, se cuenta o se tira se ve al instante en Almacén, en las recetas y en la carta. Vive
// en memoria, como el turno. Lo que se puede hacer está en data/almacen.ts; aquí se guarda y se junta con el dinero de la caja.

const VACIO: Almacen = { insumos: [], recetas: {}, preparaciones: [], proveedores: [], operaciones: [], porPagar: [], fijos: [] }

/** El «ahora» del ejemplo es fijo, como en el resto del turno: las 19:40 de hoy. */
const AL_ABRIR = MOTOR ? 0 : new Date().setHours(19, 40, 0, 0)
const abrio = typeof performance === 'undefined' ? 0 : performance.now()
export const ahora = () => (MOTOR ? Date.now() : AL_ABRIR + Math.round(performance.now() - abrio))

/** El día en que va el negocio: lo que se compra, se debe y se paga se cuenta con él. */
export const diaDe = (a: Almacen) => a.servidor?.hoy ?? ahora()

let almacen: Almacen | undefined
/** Lo que cocina gastó antes de que alguien abriera el almacén: se le aplica al armarlo. */
let porAplicar: readonly ((a: Almacen) => Almacen)[] = []
/** Se arma hasta que alguien lo pide: quien no entra a Almacén no lo paga. */
export function almacenVivo(): Almacen {
  if (almacen) return almacen
  almacen = porAplicar.reduce((a, f) => f(a), MOTOR ? VACIO : almacenDeMuestra(AL_ABRIR))
  porAplicar = []
  return almacen
}
const oyentes = new Set<() => void>()
export const useAlmacen = () =>
  useSyncExternalStore((o) => {
    oyentes.add(o)
    return () => void oyentes.delete(o)
  }, almacenVivo)
function poner(a: Almacen) {
  almacen = a
  oyentes.forEach((o) => o())
}

// ─── Con el motor ──────────────────────────────────────────────────────────
// Lo que hay es lo que manda el servidor (datos/almacen-vivo.ts) y lo que se hace lo guarda él (datos/almacen-editado.ts): por eso
// contesta después. `false` es que no se pudo, y ya se dijo por qué. En la demostración nada de esto está: todo pasa aquí mismo.

export const ponerAlmacen = poner
export type VistaDelAlmacen = 'hay' | 'contar' | 'comprar' | 'pagar'
/** Qué se está viendo: de eso se pide lo que hace falta. */
export type QueSeMira = { readonly dia: true } | { readonly vista: VistaDelAlmacen } | { readonly insumo: string } | { readonly receta: string }
/** Lo que quedó hecho. `operacion` vacía: se guardó, pero se perdió la respuesta y no se sabe con cuál se deshace. */
type Hecha = { readonly almacen: Almacen; readonly operacion: string }
/** Parece la misma de antes: se dice, y se puede seguir. */
export type Repetida = { readonly repetida: string }
type NotaNueva = Omit<Nota, 'cuando' | 'quien'>
export type GastoNuevo = { readonly dice: string; readonly total: number; readonly pagos: readonly Pago[]; readonly vence?: number; readonly fijo?: string; /** Se queda en los de siempre. */ readonly cada?: GastoFijo['cada'] }
/** Lo que sabe tirar el motor: una tanda de salsa, todavía no. */
export type LoQueSale = Exclude<Que, { readonly preparacion: string }>
type Abonos = readonly { readonly id: string; readonly centavos: number }[]
type Vuelve = (() => void) & { readonly listo?: Promise<boolean> }
export type EditorDelAlmacen = Readonly<{
  compra: (n: NotaNueva, esOtra: boolean) => Promise<(Hecha & { readonly subieron: readonly Subida[] }) | Repetida | false>
  gasto: (g: GastoNuevo, esOtro: boolean) => Promise<Hecha | Repetida | false>
  /** Una operación por proveedor. */
  pago: (abonos: Abonos, pago: Pago) => Promise<(Hecha & { readonly todas: readonly Operacion[] }) | false>
  conteo: (insumo: string, conto: Cantidad, enVezDe?: string) => Promise<(Hecha & { readonly diferencia: Cantidad }) | false>
  salida: (que: LoQueSale, cantidad: Cantidad, tipo: 'merma' | 'consumo', dice: string) => Promise<(Hecha & { readonly valor: number | null }) | false>
  entrada: (insumo: string, cantidad: Cantidad, dice: string) => Promise<Hecha | false>
  /** `veia`: el día que tiene que seguir teniendo. Al deshacer, el que se le puso. */
  vencimiento: (id: string, vence: number, veia?: number) => Promise<boolean>
  deshacer: (id: string) => Promise<null | false>
  receta: (platillo: string, renglones: readonly Renglon[]) => Vuelve
  copiarReceta: (de: string, para: string) => Vuelve
  insumo: (i: InsumoDelAlmacen) => Vuelve
  preparacion: (p: Preparacion) => Vuelve
  proveedor: (p: Proveedor) => Vuelve
  proveedorNuevo: () => Promise<string | false>
  mirar: (que: QueSeMira) => () => void
  idReal: (id: string) => string
}>
let editor: EditorDelAlmacen | null = null
export const conAlmacenDelMotor = (e: EditorDelAlmacen) => {
  editor = e
}
/** Se está viendo eso. Devuelve cómo dejar de verlo. */
export const mirarAlmacen = (que: QueSeMira) => editor?.mirar(que)
/** Ya se puede enseñar. En la demostración, siempre. */
export const yaLlego = (a: Almacen, que: string) => !a.servidor || a.servidor.llego.has(que)
/** Lo que se dio de alta a media nota o a media receta tiene otro id en cuanto se guarda. */
export const idReal = (id: string) => editor?.idReal(id) ?? id

const firma = (dice: string, cuando = ahora()): Firma => ({ cuando, quien: personaActual()?.nombre ?? '', dice })
/** El efectivo que salió de la caja con cada operación, para regresarlo si se deshace. */
const deLaCaja = new Map<string, string>()

/** Por qué ese efectivo no puede salir de la caja de este aparato. `null`: sí puede. */
export function noSaleDeLaCaja(s: Sesion, centavos: number): string | null {
  if (s.aqui === null || !s.turno || s.turno.dia) return 'La caja de este aparato no está abierta'
  // Cuánto hay de verdad lo sabe el servidor: pudo salir desde otro aparato.
  if (MOTOR) return null
  return noPuedeSalir('', centavos / 100, { hay: cifrasDelTurno(s).debeHaber, debe: 0 })
}

/** Primero sale el efectivo y luego se anota: si la caja no lo tiene, no queda nada a medias y devuelve `null`. */
function pagando<R extends { almacen: Almacen; operacion: string }>(hace: () => R, concepto: string, pagos: readonly Pago[]): R | null {
  const deCaja = pagos.filter((p) => p.forma === 'efectivo').reduce((s, p) => s + p.centavos, 0)
  if (deCaja > 0 && noSaleDeLaCaja(sesion(), deCaja)) return null
  const r = hace()
  if (deCaja > 0) {
    const yo = personaActual()
    // Lo que saca la dueña queda autorizado por ella: no cuenta para el límite de los demás.
    const salida = registrarMovimiento(concepto, -deCaja / 100, yo?.corto ?? 'Caja', yo?.rol === 'duena' ? yo.corto : undefined)
    if (salida === null) return null
    deLaCaja.set(r.operacion, salida)
  }
  poner(r.almacen)
  return r
}
function hacer<R extends { almacen: Almacen; operacion: string }>(r: R): R {
  poner(r.almacen)
  return r
}
/** Si alguien ya regresó ese dinero desde la caja. */
const yaVolvio = (movimiento: string) => {
  const s = sesion()
  return [s.movimientos, ...Object.keys(s.otras).map((k) => cajaDe(s, k).movimientos)].some((l) => l.some((m) => m.deshace === movimiento))
}

/** `esOtra`: ya se avisó que ese folio está anotado y de verdad es otra nota. */
export const registrarCompra = (n: NotaNueva, esOtra = false) => {
  if (editor) return editor.compra(n, esOtra)
  const { cuando, quien } = firma('')
  const a = almacenVivo()
  return pagando(() => comprar(a, { ...n, cuando, quien }), `Compra: ${a.proveedores.find((p) => p.id === n.proveedor)?.nombre ?? 'sin proveedor'}`, n.pagos)
}
export const registrarGasto = (g: GastoNuevo, esOtro = false) => (editor ? editor.gasto(g, esOtro) : pagando(() => gastar(almacenVivo(), { ...g, ...firma(g.dice) }), g.dice, g.pagos))
export function registrarPago(abonos: Abonos, pago: Pago, dice: string) {
  if (editor) return editor.pago(abonos, pago)
  const { aqui, turno } = sesion()
  const suyo = aqui && turno ? { turno: { caja: aqui, folio: turno.folio } } : {}
  const r = pagando(() => pagar(almacenVivo(), abonos, pago, { ...firma(dice), ...suyo }), `Pago: ${dice}`, [pago])
  return r && { ...r, todas: r.almacen.operaciones.filter((o) => o.id === r.operacion) }
}
/** Un pago equivocado se deshace mientras siga abierto el turno en que se hizo. Si no había caja abierta, ese mismo día. */
export const sigueSuTurno = (s: Sesion, o: Operacion) =>
  o.turno ? cajaDe(s, o.turno.caja).turno?.folio === o.turno.folio : new Date(o.cuando).toDateString() === new Date(ahora()).toDateString()
/** `enVezDe`: el conteo que se corrige. Se deshace primero: lo que falta se compara con lo que debía haber, no con lo mal contado. */
export function anotarConteo(insumo: string, conto: Cantidad, cuando?: number, enVezDe?: string) {
  if (editor) return editor.conteo(insumo, conto, enVezDe)
  if (enVezDe) deshacerOperacion(enVezDe)
  return hacer(contar(almacenVivo(), insumo, conto, firma('Conteo', cuando)))
}
export const anotarSalida = (que: LoQueSale, cantidad: Cantidad, tipo: 'merma' | 'consumo', dice: string) => (editor ? editor.salida(que, cantidad, tipo, dice) : hacer(sacar(almacenVivo(), que, cantidad, tipo, firma(dice))))
export const anotarEntrada = (insumo: string, cantidad: Cantidad, dice: string) => (editor ? editor.entrada(insumo, cantidad, dice) : hacer(meter(almacenVivo(), insumo, cantidad, firma(dice))))
export const cambiarVencimiento = (id: string, vence: number, veia?: number) => (editor ? editor.vencimiento(id, vence, veia) : poner(moverVencimiento(almacenVivo(), id, vence)))

const pagoDeCaja = (a: Almacen, id: string) => Boolean(a.operaciones.find((o) => o.id === id)?.pagos?.some((p) => p.forma === 'efectivo'))
/** Deshace lo que sea y regresa el efectivo a la caja. Si no se puede, dice por qué. Con el motor, `false`: ya se dijo. */
export function deshacerOperacion(id: string): string | null | Promise<null | false> {
  const a = almacenVivo()
  const no = noSeDeshace(a, id)
  if (no) return no
  if (editor) return editor.deshacer(id)
  const o = a.operaciones.find((x) => x.id === id)!
  if (o.tipo === 'pago' && !sigueSuTurno(sesion(), o)) return 'El turno en que se pagó ya se cortó'
  const salida = deLaCaja.get(id)
  if (salida ? !yaVolvio(salida) && !deshacerMovimiento(salida, personaActual()?.corto) : pagoDeCaja(a, id)) return 'Ese dinero ya salió en el corte'
  deLaCaja.delete(id)
  poner(deshacer(a, id, ahora(), personaActual()?.nombre ?? ''))
  return null
}

// ─── Lo que se escribe una vez ──────────────────────────────────────────────

/** Cada uno devuelve cómo deshacerlo: regresa ese dato y nada más. */
export function ponerReceta(platillo: string, renglones: readonly Renglon[]): Vuelve {
  if (editor) return editor.receta(platillo, renglones)
  const antes = almacenVivo().recetas[platillo]
  const pon = (r: readonly Renglon[] | undefined) => {
    const a = almacenVivo()
    const { [platillo]: _, ...otras } = a.recetas
    poner({ ...a, recetas: r?.length ? { ...otras, [platillo]: r } : otras })
  }
  pon(renglones)
  return () => pon(antes)
}

/** Empieza con la de uno parecido. */
export const copiarReceta = (de: string, para: string): Vuelve => (editor ? editor.copiarReceta(de, para) : ponerReceta(para, almacenVivo().recetas[de]!))

type Listas = { insumos: InsumoDelAlmacen; preparaciones: Preparacion; proveedores: Proveedor }
function guardarEn<L extends keyof Listas>(lista: L, x: Listas[L]) {
  const antes = (almacenVivo()[lista] as readonly Listas[L][]).find((y) => y.id === x.id)
  const pon = (v: Listas[L] | undefined) => {
    const a = almacenVivo()
    const l = a[lista] as readonly Listas[L][]
    poner({ ...a, [lista]: v ? (l.some((y) => y.id === x.id) ? l.map((y) => (y.id === x.id ? v : y)) : [...l, v]) : l.filter((y) => y.id !== x.id) })
  }
  pon(x)
  return () => pon(antes)
}
export const guardarInsumo = (i: InsumoDelAlmacen): Vuelve => (editor ? editor.insumo(i) : guardarEn('insumos', i))
export const guardarPreparacion = (p: Preparacion): Vuelve => (editor ? editor.preparacion(p) : guardarEn('preparaciones', p))
export const guardarProveedor = (p: Proveedor): Vuelve => (editor ? editor.proveedor(p) : guardarEn('proveedores', p))
/** Uno por llenar. Devuelve cuál es. */
export function agregarProveedor(): string | Promise<string | false> {
  if (editor) return editor.proveedorNuevo()
  const p: Proveedor = { id: idNuevo('prov'), nombre: PROVEEDOR_NUEVO, telefono: null, contacto: null, pasa: [], credito: 0 }
  guardarProveedor(p)
  return p.id
}
export const PROVEEDOR_NUEVO = 'Proveedor nuevo'

let serie = 0
/** Para lo que se da de alta a media receta o a media nota: con el nombre basta. */
export const idNuevo = (de: string) => `${de}-n${++serie}`
/** Lo que se da de alta sin salir de donde se está: sin costo hasta que se compre. */
export const insumoNuevo = (nombre: string, unidad: InsumoDelAlmacen['unidad']): InsumoDelAlmacen => ({
  id: idNuevo('insumo'), nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1), unidad, existencia: '0', costo: null, minimo: null,
  presentacion: null, proveedor: null, lugar: 'secos', envase: unidad === 'ml' ? 'botella' : unidad === 'pieza' ? 'rejilla' : 'frasco', color: '#b9a58c', lleno: '1', contado: null,
})

// ─── Lo que gasta la cocina ─────────────────────────────────────────────────

const aplicar = (f: (a: Almacen) => Almacen) => {
  if (almacen) poner(f(almacen))
  else porAplicar = [...porAplicar, f]
}
const comoIba = new Map<string, Linea>()
const piezasDe = (cocina: Sesion['cocina']) =>
  cocina.flatMap((c) =>
    c.piezas.map((p) => {
      const linea = sesion().comandas[c.mesa]?.find((l) => `${c.id}-${l.id}` === p.id)
      // La línea se va al cancelarla: cómo iba se recuerda para poder regresarlo.
      if (linea) comoIba.set(p.id, linea)
      const l = comoIba.get(p.id)
      const porcion = l?.peso === undefined ? undefined : veces(String(l.peso), '0.001')
      return { ...p, opciones: l?.opciones, medida: l?.medida, porcion, canal: esDeLlevar(c.mesa) || l?.llevar ? ('llevar' as const) : ('aqui' as const) }
    }),
  )

/**
 * Cada platillo que se manda a cocina baja lo que lleva su receta; lo que se cancela sin cocinar vuelve. Lo que ya estaba en
 * cocina al abrir (`habia`) ya se gastó. Con el motor esto lo hace el servidor. Devuelve cómo dejar de escuchar.
 */
export function escucharCocina(habia = sesion().cocina): () => void {
  if (MOTOR) return () => undefined
  let vistas: Vistas = gastoDeCocina(new Map(), piezasDe(habia)).vistas
  let cocina = habia
  const revisa = () => {
    if (sesion().cocina === cocina) return
    cocina = sesion().cocina
    const piezas = piezasDe(cocina)
    // Lo que se va en bolsa gasta también su empaque.
    for (const canal of ['aqui', 'llevar'] as const) {
      const g = gastoDeCocina(vistas, piezas.filter((p) => p.canal === canal))
      vistas = g.vistas
      if (g.van.length) aplicar((a) => mandar(a, g.van, firma('Se mandó a cocina'), canal))
      if (g.vuelven.length) aplicar((a) => regresar(a, g.vuelven, firma('Se canceló sin cocinarse')))
    }
  }
  // Lo que se mandó mientras esto cargaba también cuenta.
  revisa()
  return alCambiarSesion(revisa)
}
