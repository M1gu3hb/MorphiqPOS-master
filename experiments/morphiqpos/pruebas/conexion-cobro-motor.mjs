// El cobro en el servidor de mentira (conexion-orden-motor.mjs), con las reglas del de verdad que aquí importan: el total lo pone él y lo
// compara con el que la pantalla dijo; cobrar y cerrar es lo mismo; lo que ya cobró la terminal queda escrito aunque no entre a la cuenta;
// y una clave es de un solo cobro, la mande quien la mande. Al centavo contra el de verdad lo compara el guion de la entrega.
import { DE_LA_ORDEN, No, regla, servidorConCuentas } from './conexion-orden-motor.mjs'

const suma = (xs) => xs.reduce((a, b) => a + b, 0)
/** Parejo o por pesos: lo que sobra, un centavo a cada quien desde el que más pesa. Sólo para cuentas sin empates raros. */
function repartir(monto, pesos) {
  const son = suma(pesos) ? pesos : pesos.map(() => 1)
  const van = son.map((p) => Math.floor((p * monto) / suma(son)))
  const orden = son.map((p, i) => [(p * monto) % suma(son), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1])
  const sobran = monto - suma(van)
  for (let k = 0; k < sobran; k++) van[orden[k][1]]++
  return van
}
export const AJUSTES = {
  iva: { puntosBase: 1600, incluido: true },
  formasDePago: ['efectivo', 'tarjeta', 'transferencia'],
  cobran: 'piso',
  dividir: true,
  alDividir: 'iguales',
  anotarBilletes: false,
  propina: { activa: true, sugeridas: [10, 15, 20], puesta: null, elige: 'cliente' },
  cuentasAbiertas: 0,
  descuentos: { activos: true, topes: Object.fromEntries(['mesero', 'cajero', 'gerente', 'administrador'].map((q) => [q, { puntosBase: 1000, centavos: null }])) },
}

/** `servidorConCuentas` que además cobra. `ajustes`: los de Ventas y cobro, ya completos. */
export function servidorQueCobra(pines, ajustes = AJUSTES) {
  const s = servidorConCuentas(pines)
  let [serie, folios] = [0, 0]
  Object.assign(s, {
    ajustes: structuredClone(ajustes),
    /** Lo que la terminal ya cobró y la cuenta no tomó: sale en el corte, por aclarar. */
    sinAplicar: [],
    /** Las que alguien dijo que no pasaron. */
    noPasaron: [],
    /** Con una caja abierta basta, como en el de verdad si sólo hay una. */
    abreCaja(aparato = 'Caja', lugar = 1) {
      const id = `u-${s.abiertas.length + 1}`
      s.abiertas.push({ id, lugar, fondo: 150_000, quien: 'Dora Prueba', aparato, en: new Date().toISOString() })
      return id
    },
    /** Lo que entró de verdad en esa cuenta, sin lo devuelto. */
    entro: (cuentaId) => suma(s.cuentas.get(cuentaId).pagos.filter((p) => !p.devuelto).map((p) => p.montoCentavos + p.propinaCentavos)),
  })
  const porCobrar = (c) => ['confirmada', 'parcialmente_pagada'].includes(c.estado)
  const vigentes = (c) => c.pagos.filter((p) => !p.devuelto)
  const base = s.ver
  s.ver = (cuentaId, quien) => {
    const c = s.cuentas.get(cuentaId)
    const v = base(cuentaId)
    const { iva } = s.ajustes
    const neto = v.totalCentavos
    const impuestos = iva.incluido ? Math.round((neto * iva.puntosBase) / (10_000 + iva.puntosBase)) : Math.round((neto * iva.puntosBase) / 10_000)
    const total = iva.incluido ? neto : neto + impuestos
    const pagado = suma(vigentes(c).map((p) => p.montoCentavos))
    const abierta = porCobrar(c)
    return {
      ...v,
      mesas: abierta ? v.mesas : [],
      iva: { ...iva },
      impuestoIncluido: iva.incluido,
      impuestosCentavos: impuestos,
      totalCentavos: total,
      faltaCentavos: abierta ? total - pagado : 0,
      folio: c.folio ?? '',
      propinaElegida: c.propinaElegida ?? null,
      partes: (c.partes ?? []).map((p) => ({ ...p, faltaCentavos: p.pagada || !abierta ? 0 : p.totalCentavos - suma(vigentes(c).filter((x) => x.parte === p.indice).map((x) => x.montoCentavos)) })),
      pagos: c.pagos.map(({ cajaId, ...p }) => ({ ...p, sePuedeQuitar: !abierta || p.devuelto ? 'no' : p.metodo === 'efectivo' && !p.propinaCentavos && s.abiertas.some((a) => a.id === cajaId && (!quien || a.aparato === quien.aparato || s.abiertas.length === 1)) ? 'toque' : 'permiso' })),
    }
  }
  /** Lo que se mueva en una cuenta con pagos le quita la división, como allá. */
  const alMoverse = (ruta) => {
    const [comando, hacer] = s.hacen[ruta]
    s.hacen[ruta] = [comando, (cuerpo, ...x) => {
      const c = s.cuentas.get(cuerpo.cuentaId)
      const antes = c && s.ver(c.id).totalCentavos
      const r = hacer(cuerpo, ...x)
      if (c?.partes && s.ver(c.id).totalCentavos !== antes) c.partes = c.partes.filter((p) => p.pagada)
      return r
    }]
  }
  for (const ruta of ['guardar-renglones', 'cancelar-renglon', 'regresar-renglon', 'cortesia', 'descuento']) alMoverse(ruta)

  const laCaja = (cajaId) => {
    const caja = cajaId === undefined ? (s.abiertas.length === 1 ? s.abiertas[0] : undefined) : s.abiertas.find((a) => a.id === cajaId)
    if (caja) return caja
    throw s.abiertas.length ? regla('CAJA_SIN_ELEGIR', 'Hay más de una caja abierta: elige en cuál.') : regla('CAJA_CERRADA', 'No hay una caja abierta. Ábrela para cobrar.')
  }
  function cobrar({ cuentaId, totalCentavos, pagos, parte, abono, cajaId }, quien) {
    const c = s.cuentas.get(cuentaId)
    if (!c) throw new No('NO_ENCONTRADO', 'Esa cuenta no existe.')
    if (s.ajustes.cobran === 'caja' && quien.rol === 'mesero') throw regla('SOLO_LA_CAJA', 'Aquí sólo cobra la caja.')
    const otra = pagos.find((p) => !s.ajustes.formasDePago.includes(p.metodo))
    if (otra) throw regla('FORMA_DE_PAGO', `Este negocio no cobra con ${otra.metodo}.`)
    if (!porCobrar(c)) throw regla('ORDEN_NO_EDITABLE', 'Esa cuenta ya se cobró o se canceló.')
    if (pagos.some((p) => p.referencia && s.noPasaron.includes(p.referencia))) throw regla('TRANSICION_INVALIDA', 'Ya se había dicho que esa tarjeta no pasó.')
    const caja = laCaja(cajaId)
    if (c.paraLlevar && !abono) s.hacen['enviar-cocina'][1]({ cuentaId }, quien)
    if (s.vivos(cuentaId).some((r) => !r.enviado)) throw regla('CUENTA_CON_PENDIENTES', 'Hay algo sin mandar a cocina.')
    const suya = (c.partes ?? []).find((p) => p.indice === parte)
    if ((parte === undefined) !== !(c.partes ?? []).some((p) => !p.pagada) || suya?.pagada || (parte !== undefined && !suya)) throw regla('PARTE_NO_DISPONIBLE', 'Esa parte ya se pagó o la cuenta se dividió de otra forma.')
    const v = s.ver(cuentaId)
    const falta = parte === undefined ? v.faltaCentavos : v.partes.find((p) => p.indice === parte).faltaCentavos
    if (falta !== totalCentavos) throw regla('TOTAL_DESACTUALIZADO', 'La cuenta cambió. Vuelve a verla antes de cobrar.')
    const entra = suma(pagos.map((p) => p.montoCentavos))
    if (abono ? !entra || entra >= falta : entra !== falta) throw regla('PAGO_NO_CUADRA', 'Lo que se paga no es lo que falta.')
    if (pagos.some((p) => p.metodo === 'efectivo' && p.recibidoCentavos < p.montoCentavos + p.propinaCentavos)) throw regla('EFECTIVO_INSUFICIENTE', 'Con eso no alcanza.')
    const van = pagos.map((p) => ({ id: `pago-${++serie}`, parte: parte ?? null, metodo: p.metodo, montoCentavos: p.montoCentavos, propinaCentavos: p.propinaCentavos ?? 0, recibidoCentavos: p.recibidoCentavos ?? null, cambioCentavos: p.metodo === 'efectivo' ? p.recibidoCentavos - p.montoCentavos - (p.propinaCentavos ?? 0) : 0, referencia: p.referencia ?? null, cobro: quien.quien, cobradoEn: new Date(s.ahora()).toISOString(), devuelto: false, cajaId: caja.id }))
    c.pagos.push(...van)
    if (suya && !abono) suya.pagada = true
    const terminada = !abono && (c.partes ?? []).every((p) => p.pagada)
    if (van.length || terminada) c.folio ??= `C-${String(++folios).padStart(3, '0')}`
    if (terminada) {
      c.estado = 'pagada'
      for (const m of s.mesas) if (m.cuentaId === cuentaId) m.cuentaId = null
    } else if (van.length) c.estado = 'parcialmente_pagada'
    return { cuenta: s.ver(cuentaId, quien), cambioCentavos: suma(van.map((p) => p.cambioCentavos)), terminada }
  }
  Object.assign(s.leen, {
    'ajustes-de-venta': () => structuredClone(s.ajustes),
    caja: (_, { aparato, rol }) => s.verCaja(aparato, rol),
  })
  Object.assign(s.hacen, {
    cobrar: ['cuenta.cobrar', (cuerpo, quien) => {
      try {
        return cobrar(cuerpo, quien)
      } catch (e) {
        const porFuera = cuerpo.pagos.filter((p) => p.metodo !== 'efectivo')
        if (!(e instanceof No) || !porFuera.length) throw e
        s.sinAplicar.push(...porFuera)
        throw Object.assign(new No(e.codigo, `${e.message} Lo que ya cobró la terminal quedó anotado.`, e.regla), { datos: { quedoAnotado: true } })
      }
    }],
    'dividir-cuenta': ['cuenta.dividir', ({ cuentaId, personas, reparto = [] }) => {
      const c = s.abierta(cuentaId)
      if (s.vivos(cuentaId).some((r) => !r.enviado)) throw regla('CUENTA_CON_PENDIENTES', 'Hay algo sin mandar a cocina.')
      const pagaron = vigentes(c).length > 0
      if (pagaron && reparto.length) throw regla('DIVISION_INVALIDA', 'Ya pagaron algo: lo que falta se divide parejo.')
      const ultimo = pagaron ? Math.max(0, ...(c.partes ?? []).map((p) => p.indice)) : 0
      const quedan = pagaron ? (c.partes ?? []).filter((p) => p.pagada) : []
      // Lo que nadie dijo que es suyo va parejo en centavos enteros, y eso es lo que pesa cada quien: antes del IVA.
      const suyo = Array.from({ length: personas }, () => 0)
      let deTodos = 0
      for (const r of s.vivos(cuentaId)) {
        if (r.cortesia) continue
        const piezas = suyo.map((_, i) => suma(reparto.filter((x) => x.lineaId === r.id && x.persona === i + 1).map((x) => x.piezas)))
        piezas.forEach((k, i) => (suyo[i] += k * r.precioCentavos))
        deTodos += (r.cantidad - suma(piezas)) * r.precioCentavos
      }
      const comun = repartir(deTodos, suyo.map(() => 1))
      const pesos = suyo.map((x, i) => x + comun[i])
      c.partes = personas === 1 ? quedan : [...quedan, ...repartir(s.ver(cuentaId).faltaCentavos, pesos).map((totalCentavos, i) => ({ indice: ultimo + 1 + i, totalCentavos, pagada: false }))]
      return { cuenta: s.ver(cuentaId) }
    }],
    'fijar-ajustes-de-venta': ['venta.fijar_ajustes', ({ propina, descuentos, ...directo }, quien, pin) => {
      const deDireccion = (rol) => ['dueno', 'administrador'].includes(rol)
      if (!deDireccion(quien.rol)) throw new No('SIN_PERMISO', 'Tu puesto no tiene permiso para hacer esto.')
      if ((directo.iva || directo.cobran) && !deDireccion(s.pines[pin]?.rol)) throw regla('PIN_DE_GERENCIA_INVALIDO', 'Ese PIN no es de administración.')
      const era = s.ajustes
      s.ajustes = { ...era, ...directo, propina: { ...era.propina, ...propina }, descuentos: { ...era.descuentos, ...descuentos, topes: { ...era.descuentos.topes, ...descuentos?.topes } } }
      return structuredClone(s.ajustes)
    }],
    'tarjeta-no-paso': ['cuenta.tarjeta_no_paso', ({ cuentaId, referencia }) => {
      if (s.cuentas.get(cuentaId).pagos.some((p) => p.referencia === referencia)) throw regla('TRANSICION_INVALIDA', 'Ese cobro sí quedó en la cuenta.')
      s.noPasaron.push(referencia)
    }],
    'devolver-pago': ['cuenta.devolver_pago', ({ cuentaId, pagoId, motivo }, quien, pin) => {
      const c = s.cuentas.get(cuentaId)
      if (c?.estado !== 'parcialmente_pagada') throw regla('ORDEN_NO_EDITABLE', 'Esa cuenta ya se cobró: lo que toca es cancelar el cobro.')
      const pago = c.pagos.find((p) => p.id === pagoId)
      if (s.ver(cuentaId, quien).pagos.find((p) => p.id === pagoId).sePuedeQuitar !== 'toque') {
        s.conPin(quien, pin)
        if (!motivo) throw regla('MOTIVO_REQUERIDO', 'Falta el motivo.')
      }
      pago.devuelto = true
      const suya = (c.partes ?? []).find((p) => p.indice === pago.parte)
      if (suya) suya.pagada = false
      if (!vigentes(c).length) c.estado = 'confirmada'
      return { cuenta: s.ver(cuentaId, quien) }
    }],
    'cancelar-cobro': ['cuenta.cancelar_cobro', ({ cuentaId, motivo }, quien, pin) => {
      const c = s.cuentas.get(cuentaId)
      s.conPin(quien, pin)
      if (motivo.length < 4) throw new No('ENTRADA_INVALIDA', 'Falta el motivo.')
      const van = vigentes(c)
      if (!van.length && c.estado !== 'pagada') throw regla('TRANSICION_INVALIDA', 'Esa cuenta no tiene nada cobrado.')
      van.forEach((p) => (p.devuelto = true))
      Object.assign(c, c.estado === 'pagada' ? { estado: 'reembolsada' } : { estado: 'confirmada', partes: [] })
      return { cuenta: s.ver(cuentaId, quien), devuelto: van.map(({ metodo, montoCentavos, propinaCentavos }) => ({ metodo, montoCentavos, propinaCentavos })), enOtrasCajas: [], propinaYaEntregadaCentavos: 0 }
    }],
  })
  return s
}

/** Lo que además se mira desde las pruebas del cobro. */
export const DEL_COBRO = `${DE_LA_ORDEN}
    export * as cobrar from '~/site/datos/cobrar-vivo'
    export * as tarjeta from '~/site/datos/tarjeta-viva'
    export { cobroDe, porMandar, tomarCobro } from '~/site/cobro'
    export { ticketDelCobro } from '~/site/ticket-del-cobro'
    export { diceTarjeta, yaCobro, alSalirConTarjeta } from '~/site/dice-tarjeta'
    export { traerVenta } from '~/site/datos/ventas-vivas'
    export { mandarParaCobrar, quitarParaCobrar, propinaElegida } from '~/site/para-cobrar'
    export { ventas } from '~/data/ventas'
    export { devolverPago, cancelarCobro, dividirCuenta } from '~/site/datos/comandos/cobrar'
    import Cobrar from '~/routes/cobrar'
    export const enCobrar = () => renderToStaticMarkup(createElement(Cobrar))`
