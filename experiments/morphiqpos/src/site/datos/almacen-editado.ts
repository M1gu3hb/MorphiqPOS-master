import type { AlmacenMovido, CalendarioPorPagar, CompraRegistrada, Contado, Deshecho, FichaDeProveedor, GastoFijo, GastoRegistrado, InsumoEnInventario, MotivosDeMerma, MovimientosDeInsumo, OperacionHecha, PreparacionCorta, RecetaEnPantalla } from '@morphiqpos/contracts'

import { enPalabras, insumoDe, type Almacen, type Diferencia, type InsumoDelAlmacen, type Operacion, type Pago, type Preparacion, type Proveedor, type Renglon } from '~/data/almacen'
import { avisar } from '~/ui/aviso'

import { almacenVivo, conAlmacenDelMotor, PROVEEDOR_NUEVO, type EditorDelAlmacen, type GastoNuevo } from '../almacen'
import { personaActual } from '../persona'
import { sesion } from '../sesion'
import { alDia, anotarHecha, buscar, diaDelNegocio, elNuevo, horaDelServidor, idReal, loHecho, loLeido, marcarDeshecha, mirar, ponerNuevo, porEncima, prepararAlmacenVivo, quitarNuevos, recordarPagadas, type Cambio } from './almacen-vivo'
import { traerCajas } from './cajas-vivas'
import { alDiaLaCarta } from './carta-editada'
import { comando } from './comandos/comando'
import { aLaVista, conVuelta, decirLoQueQuedo, enFila, falta, formar, sinRepetir, yaNoEsLoQueVeia, type AlSaberse, type Contesta, type Lee, type Paro } from './fila'
import { NoSePudo, NoSeSabe } from './gesto'
import { aDia, cadaCuandoAlMotor, costoParaElMotor, deDia, documentosDe, pagoParaElMotor, proveedorDeFicha, proveedorParaElMotor, renglonDeRecetaParaElMotor, renglonesDe, renglonParaElMotor, subidasDe } from './traducir-almacen'

// ALMACÉN Y RECETAS, GUARDADOS EN EL MOTOR. Lo que se cuenta, se tira, se compra o se paga espera a que el servidor conteste: de ahí
// sale lo que se dice y con qué se deshace. Los datos de un insumo, de un proveedor o de una receta se ven de inmediato y se mandan
// de uno en uno (datos/fila.ts); antes de guardar se mira cómo están: si lo que se cambia no es nada de lo que ha visto quien lo
// cambia, no se guarda encima. El dinero que sale de una caja, quién puede y cuánto hay lo cuida el servidor.

const conDinero = () => Promise.all([alDia(), traerCajas()])
/** Lo que cuesta un platillo se ve en su ficha. */
const conLaCarta = () => Promise.all([alDia(), alDiaLaCarta()])

// ─── Los comandos ──────────────────────────────────────────────────────────

const compra = /* @__PURE__ */ comando('registrarCompra', {
  ruta: 'registrar-compra',
  nombre: 'compras.registrar',
  arma: (proveedor: string | null, cuerpo: object, contesta: Contesta) => ({ contesta, sobre: proveedor ?? 'nadie', cuerpo, si: 'La compra entró al almacén', no: 'La compra no entró al almacén' }),
  luego: conDinero,
})
const gasto = /* @__PURE__ */ comando('registrarGasto', {
  ruta: 'registrar-gasto',
  nombre: 'gastos.registrar',
  arma: (fijo: string | null, cuerpo: object, contesta: Contesta) => ({ contesta, sobre: fijo ?? 'otro', cuerpo, si: 'El gasto se anotó', no: 'El gasto no se anotó' }),
  luego: conDinero,
})
const gastoFijo = /* @__PURE__ */ comando('guardarGastoFijo', {
  ruta: 'guardar-gasto-fijo',
  nombre: 'gastos.guardar_fijo',
  arma: (cuerpo: object, contesta: Contesta) => ({ contesta, sobre: 'nuevo', cuerpo, si: 'El gasto quedó en los de siempre', no: 'El gasto no quedó en los de siempre' }),
  luego: alDia,
})
const pagar = /* @__PURE__ */ comando('pagarNotas', {
  ruta: 'pagar',
  nombre: 'compras.pagar',
  arma: (proveedor: string | null, cuerpo: object, contesta: Contesta) => ({ contesta, sobre: proveedor ?? 'nadie', cuerpo: { proveedorId: proveedor, ...cuerpo }, si: 'El pago se anotó', no: 'El pago no se anotó' }),
  luego: conDinero,
})
const vencimiento = /* @__PURE__ */ comando('moverVencimiento', {
  ruta: 'mover-vencimiento',
  nombre: 'compras.mover_vencimiento',
  arma: (documentoId: string, vence: string, antes: string) => ({ sobre: documentoId, cuerpo: { documentoId, vence, antes }, si: 'La nota vence otro día', no: 'La nota sigue venciendo el mismo día' }),
  luego: alDia,
})
const conteo = /* @__PURE__ */ comando('anotarConteo', {
  ruta: 'anotar-conteo',
  nombre: 'inventario.contar',
  arma: (insumoId: string, conto: string, hechoEn: string, contesta: Contesta) => ({ contesta, sobre: insumoId, cuerpo: { insumoId, partes: [{ presentacionId: null, cuantas: conto }], hechoEn }, si: 'El conteo se guardó', no: 'El conteo no se guardó' }),
  luego: alDia,
})
type QueSale = Readonly<{ tipo: 'insumo' | 'platillo'; id: string }>
const merma = /* @__PURE__ */ comando('anotarMerma', {
  ruta: 'registrar-merma',
  nombre: 'inventario.merma',
  arma: (que: QueSale, cantidad: string, motivoId: string, hechoEn: string, contesta: Contesta) => ({ contesta, sobre: que.id, cuerpo: { que, cantidad, nota: null, hechoEn, motivoId }, si: 'Lo que se tiró se anotó', no: 'Lo que se tiró no se anotó' }),
  luego: alDia,
})
const consumo = /* @__PURE__ */ comando('anotarConsumo', {
  ruta: 'registrar-consumo',
  nombre: 'inventario.consumo',
  arma: (que: QueSale, cantidad: string, hechoEn: string, contesta: Contesta) => ({ contesta, sobre: que.id, cuerpo: { que, cantidad, nota: null, hechoEn, para: 'personal' }, si: 'Lo que usó el equipo se anotó', no: 'Lo que usó el equipo no se anotó' }),
  luego: alDia,
})
const entrada = /* @__PURE__ */ comando('anotarEntrada', {
  ruta: 'registrar-entrada',
  nombre: 'inventario.entrada',
  arma: (insumoId: string, cantidad: string, hechoEn: string, contesta: Contesta) => ({ contesta, sobre: insumoId, cuerpo: { insumoId, cantidad, costoCentavos: null, nota: null, hechoEn }, si: 'Lo que llegó se anotó', no: 'Lo que llegó no se anotó' }),
  luego: alDia,
})
const deshacerla = /* @__PURE__ */ comando('deshacerDelAlmacen', {
  ruta: 'deshacer-operacion',
  nombre: 'inventario.deshacer',
  arma: (operacionId: string, contesta?: Contesta) => ({ contesta, sobre: operacionId, cuerpo: { operacionId }, si: 'Se deshizo', no: 'No se deshizo' }),
  luego: conDinero,
  unica: true,
})
const costo = /* @__PURE__ */ comando('ponerCosto', {
  ruta: 'poner-costo',
  nombre: 'recetas.poner_costo',
  arma: (insumoId: string, cuerpo: { centavos: number; por: string; antes: number | null }, contesta: Contesta) => ({ contesta, sobre: insumoId, cuerpo: { insumoId, ...cuerpo }, si: 'El costo se guardó', no: 'El costo no se guardó' }),
  luego: alDia,
})
export const guardarInsumo = /* @__PURE__ */ comando('guardarInsumo', {
  ruta: 'guardar-insumo',
  nombre: 'inventario.guardar_insumo',
  arma: (cuerpo: { id: string | null }, contesta?: Contesta) => ({ contesta, sobre: cuerpo.id ?? 'nuevo', cuerpo, si: 'El insumo se guardó', no: 'El insumo no se guardó' }),
  luego: alDia,
})
type DatosDeInsumo = Readonly<{ nombre: string; proveedorId: string | null; presentaciones: readonly Readonly<{ nombre: string; trae: string }>[] }>
/** Se manda completo: lo que no se toca, como está. */
export const cuerpoDeInsumo = (x: InsumoEnInventario, cambio: Partial<DatosDeInsumo>) => ({
  id: x.id,
  version: x.version,
  nombre: x.nombre,
  unidad: x.unidad,
  categoria: x.categoria,
  lugarId: x.lugar?.id ?? null,
  proveedorId: x.proveedor?.id ?? null,
  ...cambio,
  presentaciones: (cambio.presentaciones ?? x.presentaciones).map(({ nombre, trae }) => ({ nombre, trae })),
  minimo: x.minimo?.puesto === 'a_mano' ? x.minimo.cantidad : null,
  llevaCuenta: x.existencia !== null,
})
export const archivarInsumo = /* @__PURE__ */ comando('archivarInsumo', {
  ruta: 'archivar-insumo',
  nombre: 'inventario.archivar_insumo',
  arma: (id: string) => ({ sobre: id, cuerpo: { id }, si: 'El insumo se quitó', no: 'El insumo no se quitó' }),
  luego: alDia,
})
const guardarProveedor = /* @__PURE__ */ comando('guardarProveedor', {
  ruta: 'guardar-proveedor',
  nombre: 'proveedores.guardar',
  arma: (cuerpo: { id: string | null }, contesta?: Contesta) => ({ contesta, sobre: cuerpo.id ?? 'nuevo', cuerpo, si: 'El proveedor se guardó', no: 'El proveedor no se guardó' }),
  luego: alDia,
})
type DeQuien = Readonly<{ tipo: 'platillo' | 'preparacion'; id: string }>
const guardarReceta = /* @__PURE__ */ comando('guardarReceta', {
  ruta: 'guardar-receta',
  nombre: 'recetas.guardar',
  arma: (de: DeQuien, cuerpo: object) => ({ sobre: de.id, cuerpo: { de, ...cuerpo }, si: 'La receta se guardó', no: 'La receta no se guardó' }),
  luego: conLaCarta,
})
const guardarPreparacion = /* @__PURE__ */ comando('guardarPreparacion', {
  ruta: 'guardar-preparacion',
  nombre: 'recetas.guardar_preparacion',
  arma: (cuerpo: { id: string | null }) => ({ sobre: cuerpo.id ?? 'nueva', cuerpo, si: 'La preparación se guardó', no: 'La preparación no se guardó' }),
  luego: conLaCarta,
})

// ─── Lo que se hace ─────────────────────────────────────────────────────────

/** Lo manda cuando le toca y trae lo que contestó, si llegó. `false`: no se pudo, y ya se dijo. */
async function manda<T extends OperacionHecha>(que: string, al: AlSaberse, hacer: (contesta: Contesta, lee: Lee) => Promise<unknown>): Promise<{ dijo: T | null } | false> {
  let dijo: T | null = null
  const si = await enFila(que, al, (lee) => hacer((datos) => void (dijo = datos as T), lee))
  return si && { dijo }
}
const elNombre = (insumo: string) => insumoDe(almacenVivo(), insumo)?.nombre ?? 'un insumo'
/** Se queda a la vista como hecha en esta página: el motor la guarda, pero sus listas no traen con qué se deshace. */
function anotada(dijo: OperacionHecha | null, o: Omit<Operacion, 'id' | 'cuando' | 'quien' | 'movimientos'> & Partial<Pick<Operacion, 'movimientos' | 'cuando'>>, contado?: Diferencia): Operacion | null {
  if (!dijo) return null
  const hecha: Operacion = { cuando: Date.now(), quien: personaActual()?.nombre ?? '', movimientos: [], ...o, id: dijo.operacionId }
  anotarHecha(hecha, contado)
  return hecha
}
const quedo = (o: Operacion | null) => ({ almacen: almacenVivo(), operacion: o?.id ?? '' })
/** Ese folio, o el gasto de este mes, ya está anotado: no es un error, es una pregunta. */
const preguntaSiEsOtra = (e: Parameters<NonNullable<AlSaberse['no']>>[0]) => ('regla' in e && (e.regla === 'folio_repetido' || e.regla === 'fijo_repetido') ? ('detalle' in e ? e.detalle : e.message) : '')
/** De la caja de este aparato: ahí está quien paga. */
const cajaDeAqui = () => sesion().turno?.folio ?? null
const enDias = (desde: string, dias: number) => {
  const d = new Date(deDia(desde))
  return aDia(new Date(d.getFullYear(), d.getMonth(), d.getDate() + dias).getTime())
}

const alComprar: EditorDelAlmacen['compra'] = async (n, esOtra) => {
  const a = almacenVivo()
  const hoy = diaDelNegocio()
  const total = n.renglones.reduce((s, r) => s + r.total, 0)
  const debe = total - n.pagos.reduce((s, p) => s + p.centavos, 0)
  const cuerpo = {
    proveedor: n.proveedor ? { id: n.proveedor } : null,
    fecha: hoy,
    folio: n.folio ?? null,
    renglones: n.renglones.map((r) => {
      const i = insumoDe(a, r.insumo)!
      return renglonParaElMotor(r, i, loLeido().inventario?.insumos.find((x) => x.id === i.id)?.presentaciones ?? [], elNuevo(i.id) !== undefined)
    }),
    descuentoCentavos: 0,
    pagos: n.pagos.map((p) => pagoParaElMotor(p, cajaDeAqui())),
    venceEn: debe > 0 ? enDias(hoy, a.proveedores.find((p) => p.id === n.proveedor)?.credito ?? 0) : null,
    foto: null,
    aunqueSeRepita: esOtra,
  }
  let repetida = ''
  const de = a.proveedores.find((p) => p.id === n.proveedor)?.nombre
  const r = await manda<CompraRegistrada>(de ? `la compra de ${de}` : 'la compra', { titulo: 'La compra no entró al almacén', no: (e) => (repetida = preguntaSiEsOtra(e)) !== '' }, (contesta) => compra(n.proveedor, cuerpo, contesta))
  if (!r) return repetida ? { repetida } : false
  return { almacen: almacenVivo(), operacion: r.dijo?.operacionId ?? '', subieron: subidasDe(r.dijo?.cambios ?? []) }
}

const fijoLlamado = (dice: string) => loLeido().fijos?.find((f) => f.concepto.toLowerCase() === dice.toLowerCase())
async function guardarFijo(g: GastoNuevo): Promise<string | null> {
  if (g.fijo) return g.fijo
  if (!g.cada) return null
  // Si el gasto no pasó la vez pasada, éste ya se había quedado.
  const ya = fijoLlamado(g.dice)
  if (ya) return ya.id
  let id: string | undefined
  await gastoFijo({ id: null, concepto: g.dice, categoriaId: null, ultimoCentavos: g.total, cada: cadaCuandoAlMotor(g.cada) }, (datos) => void (id = (datos as GastoFijo).id))
  return id ?? fijoLlamado(g.dice)?.id ?? null
}
const alGastar: EditorDelAlmacen['gasto'] = async (g, esOtro) => {
  let repetida = ''
  const r = await manda<GastoRegistrado>(g.dice, { titulo: `No se anotó: ${g.dice}`, no: (e) => (repetida = preguntaSiEsOtra(e)) !== '' }, async (contesta) => {
    const fijoId = await guardarFijo(g)
    await gasto(fijoId, {
      concepto: g.dice,
      categoriaId: loLeido().fijos?.find((f) => f.id === fijoId)?.categoriaId ?? null,
      totalCentavos: g.total,
      fecha: diaDelNegocio(),
      pagos: g.pagos.map((p) => pagoParaElMotor(p, cajaDeAqui())),
      venceEn: g.vence === undefined ? null : aDia(g.vence),
      foto: null,
      fijoId,
      aunqueSeRepita: esOtro,
    }, contesta)
  })
  if (!r) return repetida ? { repetida } : false
  return { almacen: almacenVivo(), operacion: r.dijo?.operacionId ?? '' }
}

/** Una operación por proveedor: si una no pasa, se dice cuáles sí. */
const alPagar: EditorDelAlmacen['pago'] = async (abonos, pago) => {
  const { porPagar, proveedores } = almacenVivo()
  const nombre = (id: string | null) => proveedores.find((p) => p.id === id)?.nombre ?? porPagar.find((d) => d.proveedor === id && abonos.some((x) => x.id === d.id))?.dice ?? ''
  const de = abonos.map((x) => ({ ...x, nota: porPagar.find((d) => d.id === x.id) }))
  const grupos = [...new Set(de.map((x) => x.nota?.proveedor ?? null))].map((p) => ({ proveedor: p, suyos: de.filter((x) => (x.nota?.proveedor ?? null) === p) }))
  const hechas: Operacion[] = []
  const pagados: string[] = []
  const parte = (e: Parameters<NonNullable<AlSaberse['no']>>[0]) => {
    if (!pagados.length) return false
    const porque = 'detalle' in e ? e.detalle : e.message
    avisar(e instanceof NoSeSabe
      ? { titulo: `Se pagó a ${pagados.join(' y ')}`, detalle: `De lo demás no se sabe: ${porque}`, tono: 'alerta' }
      : { titulo: `Sólo se pagó a ${pagados.join(' y ')}`, detalle: `Lo demás no: ${porque}`, tono: 'alerta' })
    return true
  }
  const aQuienes = grupos.map((g) => nombre(g.proveedor)).join(' y ')
  const si = await enFila(`el pago a ${aQuienes}`, { titulo: `No se pagó: ${aQuienes}`, no: parte }, async () => {
    for (const { proveedor, suyos } of grupos) {
      const centavos = suyos.reduce((s, x) => s + x.centavos, 0)
      const esta: Pago = { ...pago, centavos }
      const son = suyos.map(({ id, centavos: c }) => ({ id, centavos: c }))
      let dijo: OperacionHecha | null = null
      // Antes de que llegue cómo quedó: las que se saldan ya no vienen y aquí se enseñan tachadas.
      recordarPagadas(suyos.flatMap((x) => (x.nota && x.centavos === x.nota.debe ? [x.nota] : [])))
      await pagar(proveedor, { documentos: son, pago: pagoParaElMotor(esta, cajaDeAqui()) }, (datos) => void (dijo = datos as OperacionHecha))
      pagados.push(nombre(proveedor))
      const o = anotada(dijo, { tipo: 'pago', dice: nombre(proveedor), total: centavos, pagos: [esta], abonos: son })
      if (o) hechas.push(o)
    }
  })
  return si && { ...quedo(hechas[0] ?? null), todas: hechas }
}

const miUltimoConteo = async (lee: Lee, insumoId: string, yo: string | undefined) => {
  const { movimientos } = await lee<MovimientosDeInsumo>('movimientos-de-insumo', { insumoId })
  const m = movimientos.find((x) => x.tipo === 'conteo' && !x.deshecho && x.quien?.id === yo)
  return m?.operacionId ? { operacionId: m.operacionId, diferencia: m.cantidad, diferenciaCentavos: m.valorCentavos, primero: Number(m.cantidad) === Number(m.quedo) } : null
}
type ComoSalio = Pick<Contado, 'operacionId' | 'diferencia' | 'diferenciaCentavos' | 'primero'>
const alContar: EditorDelAlmacen['conteo'] = async (insumo, conto, enVezDe) => {
  const hechoEn = horaDelServidor().toISOString()
  const yo = personaActual()?.id
  let recuperado: ComoSalio | null = null
  const r = await manda<Contado>(`el conteo de ${elNombre(insumo)}`, { titulo: 'El conteo no se guardó' }, async (contesta, lee) => {
    if (enVezDe) {
      await deshacerla(enVezDe)
      marcarDeshecha(enVezDe)
    }
    let llego = false
    await conteo(insumo, conto, hechoEn, (datos) => (contesta(datos), void (llego = true)))
    // Se guardó y se perdió la respuesta: cómo salió está en su historia, donde también está lo que contaron los demás.
    if (!llego) recuperado = await miUltimoConteo(lee, insumo, yo)
  })
  if (!r) return false
  const c = r.dijo ?? (recuperado as ComoSalio | null)
  const o = c && anotada({ operacionId: c.operacionId } as OperacionHecha, { tipo: 'conteo', dice: 'Conteo' }, { primero: c.primero, diferencia: c.diferencia ?? '0', valor: c.diferenciaCentavos })
  otroLoConto(r.dijo)
  return { ...quedo(o), diferencia: c?.diferencia ?? '0' }
}
/** Alguien más contó lo mismo hace rato y le salió otra cosa. */
function otroLoConto(c: Contado | null) {
  if (!c?.choca) return
  const i = insumoDe(almacenVivo(), c.insumoId)
  if (i) avisar({ titulo: `${c.choca.quien.nombre} contó ${enPalabras(c.choca.conto, i.unidad)} de ${i.nombre.toLowerCase()}`, detalle: 'Vale lo que acabas de contar.', tono: 'alerta' })
}

/** El motor lo quiere con su id. Si todavía no llegan, se piden: con el nombre diría que ese motivo ya no está. */
const elMotivo = async (dice: string, lee: Lee) => (loLeido().motivos ?? (await lee<MotivosDeMerma>('motivos-de-merma', {}))).motivos.find((m) => m.nombre === dice)?.id ?? dice
const alSacar: EditorDelAlmacen['salida'] = async (que, cantidad, tipo, dice) => {
  const de: QueSale = 'insumo' in que ? { tipo: 'insumo', id: que.insumo } : { tipo: 'platillo', id: que.platillo }
  const cuando = horaDelServidor()
  const r = await manda<AlmacenMovido>('insumo' in que ? `lo que salió de ${elNombre(que.insumo)}` : 'lo que salió', { titulo: 'No se anotó lo que salió' }, async (contesta, lee) => (tipo === 'consumo' ? consumo(de, cantidad, cuando.toISOString(), contesta) : merma(de, cantidad, await elMotivo(dice, lee), cuando.toISOString(), contesta)))
  if (!r) return false
  const valor = r.dijo?.valorCentavos == null ? null : Math.abs(r.dijo.valorCentavos)
  const o = anotada(r.dijo, { tipo, dice, cuando: cuando.getTime(), ...(valor !== null && { total: valor }), ...('insumo' in que ? { movimientos: [{ insumo: que.insumo, cantidad: `-${cantidad}`, valor }] } : { platillo: que.platillo }) })
  return { ...quedo(o), valor }
}
const alMeter: EditorDelAlmacen['entrada'] = async (insumo, cantidad, dice) => {
  const r = await manda<AlmacenMovido>(`lo que llegó de ${elNombre(insumo)}`, { titulo: 'No se anotó lo que llegó' }, (contesta) => entrada(insumo, cantidad, horaDelServidor().toISOString(), contesta))
  return r && quedo(anotada(r.dijo, { tipo: 'entrada', dice }))
}
/** Su caja ya se cortó y desde este aparato no hay cuál elegir: aquí no se pregunta, se dice desde dónde. */
const desdeUnaCaja: AlSaberse['no'] = (e) => {
  if (!('regla' in e) || e.regla !== 'CAJA_SIN_ELEGIR') return false
  avisar({ titulo: 'No se deshizo', detalle: 'La caja que lo pagó ya se cortó. Deshazlo desde la caja donde va a entrar el efectivo.', tono: 'alerta' })
  return true
}
const alDeshacer: EditorDelAlmacen['deshacer'] = async (id) => {
  const r = await manda<Deshecho>(`deshacer ${loHecho(id)?.dice ?? 'lo de hace rato'}`, { titulo: 'No se deshizo', no: desdeUnaCaja }, (contesta) => deshacerla(id, contesta))
  if (!r) return false
  if (loHecho(id)) marcarDeshecha(id)
  if (r.dijo?.dineroEn) avisar({ titulo: 'El efectivo volvió a la caja', detalle: `Entró en ${r.dijo.dineroEn}` })
  if (r.dijo?.seQuedaron.length) avisar({ titulo: `Revisa el costo de ${r.dijo.seQuedaron.map((x) => x.nombre).join(', ')}`, detalle: 'Cambió después de esa compra y no volvió al de antes.', tono: 'alerta' })
  return null
}

// ─── Lo que se escribe una vez ──────────────────────────────────────────────

/** Se ve de inmediato y se manda cuando le toca. */
function cambia(que: string, encima: Cambio, hacer: (lee: Lee) => Promise<unknown>, deQuienes?: Iterable<string>): Promise<Paro> {
  const capa = porEncima(encima)
  return formar(que, { si: capa.si, no: () => {
    capa.quita()
    void buscar()
  } }, hacer, deQuienes)
}
/** Lo que cambió entre lo que se veía y lo que se escribió. */
const loQueCambio = <T extends object>(antes: T, ahora: T) => Object.fromEntries(Object.entries(ahora).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(antes[k as keyof T]))) as Partial<T>
/** Lo mismo, pero como estaba: con eso se deshace. */
const comoEstaba = <T extends object>(antes: T, cambio: Partial<T>) => Object.fromEntries(Object.keys(cambio).map((k) => [k, antes[k as keyof T]])) as Partial<T>
const enLista = <T extends { id: string }>(l: readonly T[], id: string, cambio: Partial<T>) => l.map((x) => (x.id === id ? { ...x, ...cambio } : x))

// `veia`: lo que tiene que seguir habiendo; al deshacer, lo que uno puso. Sin eso vale cualquiera de lo que ha visto.

function alGuardarInsumo(i: InsumoDelAlmacen): ReturnType<EditorDelAlmacen['insumo']> {
  const antes = insumoDe(almacenVivo(), i.id)
  if (antes && !elNuevo(i.id)) return editarInsumo(antes, loQueCambio(antes, i))
  // Lo que se da de alta a media nota o a media receta se manda con ella.
  ponerNuevo(i)
  return () => quitarNuevos([i.id])
}
function editarInsumo(ahora: InsumoDelAlmacen, cambio: Partial<InsumoDelAlmacen>, veia?: Partial<InsumoDelAlmacen>): ReturnType<EditorDelAlmacen['insumo']> {
  const { id } = ahora
  const antes = comoEstaba(ahora, cambio)
  const vio = aLaVista(`insumo ${id}`, ahora)
  const valen: readonly Partial<InsumoDelAlmacen>[] = veia ? [veia] : vio
  const { costo: aComo, ...datos } = cambio
  let puso: string | undefined
  const como = cambia(ahora.nombre, (a) => ({ ...a, insumos: enLista(a.insumos, id, cambio) }), async (lee) => {
    const { insumo: x } = await lee<MovimientosDeInsumo>('movimientos-de-insumo', { insumoId: id })
    // Las dos se miran antes de guardar cualquiera.
    const otroCosto = aComo !== undefined && falta<InsumoDelAlmacen>({ costo: aComo }, valen, { costo: x.costo })
    const otrosDatos = falta<InsumoDelAlmacen>(datos, valen, { nombre: x.nombre, proveedor: x.proveedor?.id ?? null })
    if (!otroCosto && !otrosDatos) return alDia()
    if (otroCosto) {
      if (aComo === null) throw new NoSePudo('No se guardó', 'Ya tiene costo: cámbialo por el que sea.', 'SIN_COSTO')
      await costo(id, { ...costoParaElMotor(ahora, aComo), antes: x.costo }, (dijo) => void (puso = (dijo as OperacionHecha).operacionId))
    }
    if (!otrosDatos) return
    await guardarInsumo(cuerpoDeInsumo(x, { ...(datos.nombre !== undefined && { nombre: datos.nombre }), ...(datos.proveedor !== undefined && { proveedorId: datos.proveedor }) }))
  }, [`insumo ${id}`])
  return conVuelta(como, () => {
    const { costo: tenia, ...resto } = antes
    // El costo lo regresa el servidor: sólo si sigue siendo éste, y también a no tener.
    if (puso) void cambia(ahora.nombre, (a) => ({ ...a, insumos: enLista(a.insumos, id, { costo: tenia }) }), () => deshacerla(puso!))
    const falto = puso ? resto : antes
    if (Object.keys(falto).length) editarInsumo(insumoDe(almacenVivo(), id) ?? ahora, falto, cambio)
  })
}

function alGuardarProveedor(p: Proveedor): ReturnType<EditorDelAlmacen['proveedor']> {
  const antes = almacenVivo().proveedores.find((x) => x.id === p.id)
  return antes ? editarProveedor(antes, loQueCambio(antes, p)) : () => undefined
}
function editarProveedor(ahora: Proveedor, cambio: Partial<Proveedor>, veia?: Partial<Proveedor>): ReturnType<EditorDelAlmacen['proveedor']> {
  const { id } = ahora
  const vio = aLaVista(`proveedor ${id}`, ahora)
  const como = cambia(ahora.nombre, (a) => ({ ...a, proveedores: enLista(a.proveedores, id, cambio) }), async (lee) => {
    const f = await lee<FichaDeProveedor>('proveedor', { id })
    const esta = proveedorDeFicha(f)
    if (!falta<Proveedor>(cambio, veia ? [veia] : vio, esta)) return alDia()
    await guardarProveedor({ id, ...{ version: f.version, ...proveedorParaElMotor({ ...esta, ...cambio }) } })
  }, [`proveedor ${id}`])
  return conVuelta(como, () => void editarProveedor(almacenVivo().proveedores.find((x) => x.id === id) ?? ahora, comoEstaba(ahora, cambio), cambio))
}
const alAgregarProveedor: EditorDelAlmacen['proveedorNuevo'] = async () => {
  let nombre = ''
  let id: string | undefined
  const llamados = () => almacenVivo().proveedores
  const si = await enFila('el proveedor nuevo', { titulo: 'No se agregó el proveedor' }, () => {
    nombre = sinRepetir(PROVEEDOR_NUEVO, new Set(llamados().map((p) => p.nombre)))
    return guardarProveedor({ id: null, ...{ version: null, nombre, telefono: null, contacto: null, vieneLos: [], diasDeCredito: 0 } }, (datos) => void (id = (datos as FichaDeProveedor).id))
  })
  return si && (id ?? llamados().find((p) => p.nombre === nombre)?.id ?? '')
}

/** La que otra persona movió o pagó mientras tanto no se mueve encima. */
const alMoverVencimiento: EditorDelAlmacen['vencimiento'] = async (id, vence, veia) => {
  const vio = aLaVista(`nota ${id}`, almacenVivo().porPagar.find((d) => d.id === id)?.vence)
  const como = await cambia('cuándo vence', (a) => ({ ...a, porPagar: enLista(a.porPagar, id, { vence }) }), async (lee) => {
    const hay = documentosDe(await lee<CalendarioPorPagar>('por-pagar')).find((d) => d.id === id)
    // Sólo vienen las de los próximos 60 días: la que uno mismo mandó más lejos se regresa igual.
    if (!hay && veia === undefined) throw yaNoEsLoQueVeia()
    if (hay && !falta({ vence }, (veia === undefined ? vio : [veia]).map((x) => ({ vence: x })), { vence: hay.vence })) return alDia()
    await vencimiento(id, aDia(vence), aDia(hay?.vence ?? veia!))
  }, [`nota ${id}`])
  return como === 'si'
}

const llamado = (a: Almacen, r: Renglon) => (r.de === 'insumo' ? insumoDe(a, idReal(r.id))?.nombre : a.preparaciones.find((p) => p.id === idReal(r.id))?.nombre) ?? r.id
/** Con sus nombres: lo que se dio de alta en ella cambia de id al guardarse, y sigue siendo lo mismo. */
const comoSeLee = (a: Almacen, r: readonly Renglon[]) => JSON.stringify(r.map((x) => [x.de, llamado(a, x).toLowerCase(), Number(x.cantidad), x.mermaPb, x.cuando]))
const conIdReal = (r: readonly Renglon[]) => r.map((x) => ({ ...x, id: idReal(x.id) }))
const paraElMotor = (r: readonly Renglon[]) => conIdReal(r).map((x) => renglonDeRecetaParaElMotor(x, x.de === 'insumo' ? elNuevo(x.id) : undefined))

/** Lo que lleva y cuánto sale. Lo que no se toca se queda como esté. */
type Escrita = Readonly<{ renglones?: readonly Renglon[]; rinde?: string }>
async function guardarLaReceta(lee: Lee, de: DeQuien, quiere: Escrita, valen: readonly Escrita[]) {
  const esta = await lee<RecetaEnPantalla>('receta', de)
  const a = almacenVivo()
  const leida = ({ renglones, rinde }: Escrita) => ({ ...(renglones && { renglones: comoSeLee(a, renglones) }), ...(rinde !== undefined && { rinde: Number(rinde) }) })
  const hay = { renglones: renglonesDe(esta), rinde: esta.rinde }
  if (!falta<{ renglones: string; rinde: number }>(leida(quiere), valen.map(leida), leida(hay))) return conLaCarta()
  await guardarReceta(de, { version: esta.version, rinde: quiere.rinde ?? (de.tipo === 'platillo' ? '1' : hay.rinde), renglones: paraElMotor(quiere.renglones ?? hay.renglones) })
}
const laReceta = (platillo: string) => almacenVivo().recetas[platillo] ?? []
const queVio = (platillo: string) => aLaVista(`receta ${platillo}`, laReceta(platillo)).map((renglones) => ({ renglones }))
function ponerReceta(platillo: string, renglones: readonly Renglon[], veia?: readonly Renglon[]): ReturnType<EditorDelAlmacen['receta']> {
  const antes = laReceta(platillo)
  const vio = queVio(platillo)
  const como = cambia('la receta', (a) => ({ ...a, recetas: { ...a.recetas, [platillo]: conIdReal(renglones) } }), (lee) => guardarLaReceta(lee, { tipo: 'platillo', id: platillo }, { renglones }, veia ? [{ renglones: veia }] : vio), [`receta ${platillo}`])
  return conVuelta(como, () => void ponerReceta(platillo, antes, renglones))
}
const alCopiarReceta: EditorDelAlmacen['copiarReceta'] = (de, para) => {
  const antes = laReceta(para)
  const vio = queVio(para)
  let copiada: readonly Renglon[] | undefined
  const como = formar('la receta', {}, async (lee) => {
    copiada = renglonesDe(await lee<RecetaEnPantalla>('receta', { tipo: 'platillo', id: de }))
    await guardarLaReceta(lee, { tipo: 'platillo', id: para }, { renglones: copiada }, vio)
  }, [`receta ${para}`])
  return conVuelta(como, () => void ponerReceta(para, antes, copiada))
}

function alGuardarPreparacion(p: Preparacion): ReturnType<EditorDelAlmacen['preparacion']> {
  const antes = almacenVivo().preparaciones.find((x) => x.id === idReal(p.id))
  if (antes) return editarPreparacion(antes, loQueCambio(antes, { ...p, id: antes.id }))
  // Existe en cuanto se escribe en una receta: el renglón que la lleva va detrás en la fila.
  ponerNuevo(p)
  const listo = enFila(p.nombre, { no: () => quitarNuevos([p.id]) }, () => guardarPreparacion({ id: null, ...{ version: null, nombre: p.nombre, unidad: p.unidad, rinde: p.rinde } }))
  return Object.assign(() => undefined, { listo })
}
function editarPreparacion(ahora: Preparacion, cambio: Partial<Preparacion>, veia?: Partial<Preparacion>): ReturnType<EditorDelAlmacen['preparacion']> {
  const id = () => idReal(ahora.id)
  const vio = aLaVista(`preparacion ${ahora.id}`, ahora)
  const valen: readonly Partial<Preparacion>[] = veia ? [veia] : vio
  const { renglones, rinde, ...datos } = cambio
  const encima: Cambio = (a) => ({ ...a, preparaciones: enLista(a.preparaciones, id(), { ...cambio, ...(renglones && { renglones: conIdReal(renglones) }) }) })
  const como = cambia(ahora.nombre, encima, async (lee) => {
    // Lo que rinde va con su receta: así las dos cosas quedan juntas o ninguna.
    if (renglones || rinde) await guardarLaReceta(lee, { tipo: 'preparacion', id: id() }, { renglones, rinde }, valen)
    if (!Object.keys(datos).length) return
    const esta = (await lee<{ preparaciones: readonly PreparacionCorta[] }>('preparaciones', {})).preparaciones.find((x) => x.id === id())
    if (!esta) throw yaNoEsLoQueVeia()
    if (!falta<Preparacion>(datos, valen, { nombre: esta.nombre, unidad: esta.unidad })) return conLaCarta()
    await guardarPreparacion({ id: id(), ...{ version: esta.version, nombre: esta.nombre, unidad: esta.unidad, rinde: esta.rinde, ...datos } })
  }, [`preparacion ${ahora.id}`])
  return conVuelta(como, () => void editarPreparacion(almacenVivo().preparaciones.find((x) => x.id === id()) ?? ahora, comoEstaba(ahora, cambio), cambio))
}

/** Una vez, al abrir la página. */
export function prepararAlmacen() {
  prepararAlmacenVivo()
  conAlmacenDelMotor({
    compra: alComprar,
    gasto: alGastar,
    pago: alPagar,
    conteo: alContar,
    salida: alSacar,
    entrada: alMeter,
    vencimiento: alMoverVencimiento,
    deshacer: alDeshacer,
    receta: (platillo, renglones) => ponerReceta(platillo, renglones),
    copiarReceta: alCopiarReceta,
    insumo: alGuardarInsumo,
    preparacion: alGuardarPreparacion,
    proveedor: alGuardarProveedor,
    proveedorNuevo: alAgregarProveedor,
    mirar: (que) => {
      decirLoQueQuedo()
      return mirar(que)
    },
    idReal,
  })
}
