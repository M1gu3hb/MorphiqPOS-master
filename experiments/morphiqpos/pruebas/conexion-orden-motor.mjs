// Las cuentas del servidor de mentira (conexion-motor.mjs): la carta, la orden, cocina y los pedidos para llevar, con las reglas del de
// verdad que aquí importan: el precio lo pone él, cada renglón lleva su id, una clave se hace una sola vez y lo que baja la cuenta pide PIN.
import { servidorDeMentira, texto } from './conexion-motor.mjs'

const GERENCIA = ['dueno', 'administrador', 'gerente']
const si = (datos, reintento = false) => ({ ok: true, datos, correlationId: 'x', reintento })
export class No extends Error {
  constructor(codigo, mensaje, regla) {
    super(mensaje)
    Object.assign(this, { codigo, regla })
  }
}
export const regla = (codigo, mensaje) => new No('REGLA_DE_NEGOCIO', mensaje, codigo)

const pieza = { tipo: 'pieza' }
const grupo = (id, nombre, tipo, opciones, mas = {}) => ({ id, nombre, tipo, obligatorio: false, minimo: null, maximo: null, opciones, ...mas })
const TERMINO = grupo('g-termino', 'Término', 'unica', [{ id: 'o-medio', nombre: 'Medio', precioCentavos: 0 }, { id: 'o-bien', nombre: 'Bien cocido', precioCentavos: 0 }], { obligatorio: true, minimo: 1, maximo: 1 })
const EXTRAS = grupo('g-extras', 'Extras', 'multiple', [{ id: 'o-queso', nombre: 'Queso', precioCentavos: 2550 }, { id: 'o-aguacate', nombre: 'Aguacate', precioCentavos: 1800 }], { maximo: 2 })
const SIN = grupo('g-sin', 'Sin', 'multiple', [{ id: 'o-cebolla', nombre: 'Cebolla', precioCentavos: 0 }, { id: 'o-tortilla', nombre: 'Tortilla', precioCentavos: -500 }])
const VASO = grupo('g-vaso', 'Vaso', 'unica', [{ id: 'o-hielo', nombre: 'Con hielo', precioCentavos: 0 }, { id: 'o-tiempo', nombre: 'Al tiempo', precioCentavos: 0 }])
const platillo = (id, nombre, precioCentavos, mas = {}) => ({ id, nombre, descripcion: null, precioCentavos, vende: pieza, medidas: [], agotado: false, grupos: [], ...mas })

/** Una carta que la pantalla de muestra no tiene: si se colara un precio de allá, se notaría. */
export const cartaDePrueba = () => ({
  categorias: [
    { id: 'c-botanas', nombre: 'Botanas', platillos: [platillo('p-sopa', 'Sopa de fideo', 8350, { descripcion: 'Con caldo de la casa', grupos: [SIN] })] },
    { id: 'c-parrilla', nombre: 'A la parrilla', platillos: [platillo('p-filete', 'Filete', 31_500, { grupos: [TERMINO, EXTRAS, SIN] }), platillo('p-cabrito', 'Cabrito', 68_999, { vende: { tipo: 'peso', unidad: 'g', minimo: '250', sugeridas: ['500', '750'] } })] },
    { id: 'c-barra', nombre: 'Bebidas', platillos: [platillo('p-refresco', 'Refresco', 4200, { grupos: [VASO] }), platillo('p-mezcal', 'Mezcal', 9500, { medidas: [{ id: 'm-sencillo', nombre: 'Sencillo', precioCentavos: 9500 }, { id: 'm-doble', nombre: 'Doble', precioCentavos: 16_050 }] })] },
  ],
})

const GENERAL = { id: 'e-cocina', nombre: 'Cocina', color: '#f2743a' }
/** `servidorDeMentira` con dos mesas abiertas (1 y 2), una libre (3) y su carta. */
export function servidorConCuentas(pines) {
  const s = servidorDeMentira(pines)
  const verCaja = s.ver
  let serie = 0
  let reloj = Date.parse('2026-12-25T20:00:00Z')
  const nuevo = (k) => `${k}-${++serie}`
  Object.assign(s, {
    carta: cartaDePrueba(),
    cuentas: new Map(),
    /** Lo que se vende sin pasar por cocina, y los pedidos que cocina ya soltó. */
    sinCocina: new Set(),
    yaNo: new Set(),
    /** Cuántas veces se hizo de verdad cada comando. */
    veces: {},
    pasan: (minutos) => (reloj += minutos * 60_000),
    abrirCuenta(de) {
      const id = nuevo('cuenta')
      s.cuentas.set(id, { id, estado: 'confirmada', renglones: [], rondas: 0, descuento: null, pagos: [], abiertaEn: new Date(reloj).toISOString(), paraLlevar: null, ...de })
      return id
    },
    platillo: (id) => s.carta.categorias.flatMap((c) => c.platillos).find((p) => p.id === id),
    agotar: (id, agotado = true) => void Object.assign(s.platillo(id), { agotado }),
    vivos: (cuentaId) => s.cuentas.get(cuentaId).renglones.filter((r) => !r.cancelado),
    ver,
    /** Cocina: el estado de lo de esa ronda. */
    cocinar(cuentaId, ronda, estado) {
      for (const r of s.vivos(cuentaId)) if (r.ronda === ronda) r.estado = estado
      const c = s.cuentas.get(cuentaId)
      if (estado === 'listo') (c.listas ??= {})[ronda] = new Date(reloj).toISOString()
    },
    ahora: () => reloj,
  })
  s.mesas = [1, 2].map((numero) => ({ numero, cuentaId: s.abrirCuenta({ mesas: [numero] }) })).concat({ numero: 3, cuentaId: null })

  function cotizar(p, { medidaId, peso, cantidad, opciones }) {
    if (p.agotado) throw regla('PRODUCTO_AGOTADO', `${p.nombre} se agotó por hoy.`)
    const medida = medidaId === null ? p.medidas[0] : p.medidas.find((m) => m.id === medidaId)
    if (medidaId !== null && !medida) throw regla('OPCION_NO_VALIDA', 'Esa medida ya no está.')
    if ((p.vende.tipo === 'peso') !== (peso !== null)) throw regla('OPCION_NO_VALIDA', `${p.nombre}: el peso no va.`)
    if (peso !== null && (cantidad !== 1 || peso < Number(p.vende.minimo))) throw regla('OPCION_NO_VALIDA', 'Cada pesada va en su renglón.')
    let precio = medida?.precioCentavos ?? p.precioCentavos
    if (peso !== null) precio = Math.floor((precio * peso + 500) / 1000)
    const elegidas = p.grupos.flatMap((g) => {
      const suyas = g.opciones.filter((o) => opciones.includes(o.id))
      if (suyas.length < (g.minimo ?? 0)) throw regla('OPCION_OBLIGATORIA', `Falta elegir ${g.nombre.toLowerCase()} de ${p.nombre}.`)
      return suyas.length ? [{ grupoId: g.id, grupo: g.nombre, opciones: suyas }] : []
    })
    if (elegidas.flatMap((g) => g.opciones).length !== opciones.length) throw regla('OPCION_NO_VALIDA', 'Esa opción ya no está en la carta.')
    precio += elegidas.reduce((t, g) => t + g.opciones.reduce((x, o) => x + o.precioCentavos, 0), 0)
    return { precioCentavos: precio, opciones: elegidas, medida: medida ? { id: medida.id, nombre: medida.nombre } : null, peso: peso === null ? null : { cuanto: peso, unidad: p.vende.unidad } }
  }
  function ver(cuentaId) {
    const c = s.cuentas.get(cuentaId)
    if (!c) throw new No('NO_ENCONTRADO', 'Esa cuenta no existe.')
    const vivos = s.vivos(cuentaId)
    const suma = (rs) => rs.reduce((t, r) => t + r.precioCentavos * r.cantidad, 0)
    const [subtotal, cortesias] = [suma(vivos), suma(vivos.filter((r) => r.cortesia))]
    const base = subtotal - cortesias
    const d = c.descuento
    const monto = d ? Math.min(base, d.tipo === 'porcentaje' ? Math.floor((base * d.valor + 5000) / 10_000) : d.valor) : 0
    const total = base - monto
    const pagado = c.pagos.reduce((t, p) => t + p.montoCentavos, 0)
    return structuredClone({
      id: c.id, estado: c.estado, mesas: c.mesas ?? [], paraLlevar: c.paraLlevar, personas: 2, abiertaEn: c.abiertaEn, renglones: c.renglones.map((r) => ({ delAlmacen: 0, ...r, valorCentavos: r.precioCentavos * r.cantidad, importeCentavos: r.precioCentavos * r.cantidad })),
      subtotalCentavos: subtotal, cortesiasCentavos: cortesias, descuento: d && { ...d, montoCentavos: monto, topado: false }, iva: { puntosBase: 1600, incluido: true }, impuestosCentavos: 0, totalCentavos: total, partes: [], pagos: c.pagos, faltaCentavos: Math.max(0, total - pagado), anticipo: null, folio: '',
    })
  }
  const suRenglon = (c, id) => {
    const r = s.vivos(c.id).find((x) => x.id === id)
    if (!r) throw regla('LINEA_NO_ENCONTRADA', 'Ese platillo ya no está en la cuenta.')
    return r
  }
  const abierta = (cuentaId) => {
    const c = s.cuentas.get(cuentaId)
    if (!c || !['confirmada', 'parcialmente_pagada'].includes(c.estado)) throw regla('ORDEN_NO_EDITABLE', 'Esa cuenta ya se cerró.')
    return c
  }
  const conPin = ({ rol }, pin) => {
    if (GERENCIA.includes(rol)) return
    if (pin === undefined) throw regla('PIN_DE_GERENCIA_REQUERIDO', 'Lo autoriza gerencia con su PIN.')
    if (GERENCIA.includes(pines[pin]?.rol)) return
    s.malos++
    throw regla('PIN_DE_GERENCIA_INVALIDO', 'Ese PIN no es de gerencia.')
  }
  const comoEtiqueta = ({ nombre = null, telefono = null, prometida = null }) => ({ nombre, telefono, prometida: prometida && { hora: prometida, en: `2026-12-25T${String((Number(prometida.slice(0, 2)) + 6) % 24).padStart(2, '0')}:${prometida.slice(3)}:00.000Z` } })

  /** Un descuento de monto que pasa de la mitad de la cuenta se quita solo, y se guarda por si se deshace lo que la bajó. */
  const recalcular = (c) => {
    const base = s.vivos(c.id).reduce((t, r) => t + (r.cortesia ? 0 : r.precioCentavos * r.cantidad), 0)
    const { descuento: d } = c
    if (d?.tipo !== 'monto' || d.valor * 2 <= base) return
    Object.assign(c, { descuento: null, seFue: d })
  }
  const delPlatillo = (id) => {
    for (const c of s.cuentas.values()) for (const r of c.renglones) if (`pl-${r.id}` === id) return [c, r]
    throw regla('LINEA_NO_ENCONTRADA', 'Ese platillo ya no está en la comanda.')
  }
  const RANGO = { pendiente: 0, en_preparacion: 1, listo: 2, entregado: 3 }
  const HACEN = {
    'mover-platillos': ['cocina.mover', ({ platillos, hacia, hechoEn }) => {
      for (const id of platillos.flatMap((x) => x.ids)) {
        const [c, r] = delPlatillo(id)
        if (RANGO[hacia] > RANGO[r.estado]) r.estado = hacia
        if (r.estado === 'listo' && s.vivos(c.id).every((x) => x.ronda !== r.ronda || RANGO[x.estado] >= 2)) (c.listas ??= {})[r.ronda] = hechoEn
      }
      return { movidos: platillos.flatMap((x) => x.ids).map((id) => ({ id, estado: delPlatillo(id)[1].estado })), noSePudo: [] }
    }],
    'cancelacion-vista': ['cocina.enterada', ({ platillos }) => {
      for (const id of platillos) delPlatillo(id)[1].visto = true
      return { vistos: platillos }
    }],
    'regresar-renglon': ['orden.regresar', ({ cuentaId, lineaId }) => {
      const c = abierta(cuentaId)
      const r = c.renglones.find((x) => x.id === lineaId)
      if (!r) throw regla('LINEA_NO_ENCONTRADA', 'Ese platillo ya no está en la cuenta.')
      if (!r.cancelado) return
      Object.assign(r, { cancelado: null, estado: r.estaba })
      if (r.seLoLlevo && c.seFue) Object.assign(c, { descuento: c.seFue, seFue: null })
    }],
    'regresar-descuento': ['cuenta.regresar_descuento', ({ cuentaId }) => {
      const c = abierta(cuentaId)
      if (!c.seFue) throw regla('DESCUENTO_INVALIDO', 'Ya no hay un descuento que regresar.')
      c.descuento = c.seFue
      recalcular(c)
      if (!c.descuento) throw regla('DESCUENTO_INVALIDO', 'Con la cuenta como está, ese descuento ya no cabe. Ponlo otra vez.')
      c.seFue = null
    }],
    'pedir-cuenta': ['cuenta.pedir', ({ cuentaId, pedida }) => void (abierta(cuentaId).pedida = pedida)],
    'guardar-renglones': ['orden.guardar', ({ cuentaId, agregar = [], cambiar = [], quitar = [] }) => {
      const c = abierta(cuentaId)
      // Todo o nada, como en la base.
      const listos = agregar.map(({ productoId, cantidad, opciones, nota, vaDespues, medidaId, peso, paraLlevar }) => ({ id: nuevo('renglon'), productoId, nombre: s.platillo(productoId).nombre, cantidad, nota, vaDespues, paraLlevar, enviado: false, ronda: null, estado: 'pendiente', cancelado: null, cortesia: null, ...cotizar(s.platillo(productoId), { medidaId, peso, cantidad, opciones }) }))
      const cambios = cambiar.map(({ lineaId, vaDespues, nota, cantidad, paraLlevar, ...cotiza }) => {
        const r = suRenglon(c, lineaId)
        if (r.enviado) throw regla('LINEA_YA_ENVIADA', 'Ya salió a cocina.')
        const otra = Object.keys(cotiza).length ? cotizar(s.platillo(r.productoId), { medidaId: r.medida?.id ?? null, peso: r.peso?.cuanto ?? null, cantidad: cantidad ?? r.cantidad, opciones: r.opciones.flatMap((g) => g.opciones.map((o) => o.id)), ...cotiza }) : {}
        return [r, { ...(vaDespues !== undefined && { vaDespues }), ...(nota !== undefined && { nota }), ...(cantidad !== undefined && { cantidad }), ...(paraLlevar !== undefined && { paraLlevar }), ...otra }]
      })
      const fuera = quitar.map((id) => suRenglon(c, id))
      cambios.forEach(([r, x]) => Object.assign(r, x))
      c.renglones = [...c.renglones.filter((r) => !fuera.includes(r)), ...listos]
      recalcular(c)
    }],
    'enviar-cocina': ['orden.enviar', ({ cuentaId }, quien) => {
      const c = abierta(cuentaId)
      const quedan = s.vivos(cuentaId).filter((r) => !r.enviado)
      const salen = c.paraLlevar || !quedan.some((r) => !r.vaDespues) ? quedan : quedan.filter((r) => !r.vaDespues)
      if (!salen.length) return
      if (salen.every((r) => s.sinCocina.has(r.productoId))) return void salen.forEach((r) => Object.assign(r, { enviado: true, estado: 'entregado' }))
      c.rondas++
      ;(c.entraron ??= {})[c.rondas] = new Date(reloj).toISOString()
      ;(c.mandoLaDe ??= {})[c.rondas] = quien.id
      for (const r of salen) Object.assign(r, { enviado: true, vaDespues: false, ronda: c.rondas })
    }],
    'cancelar-renglon': ['orden.cancelar', ({ cuentaId, lineaId, piezas, motivo }, quien, pin) => {
      const c = abierta(cuentaId)
      const r = suRenglon(c, lineaId)
      conPin(quien, pin)
      const seVa = { cancelado: { motivo }, estaba: r.estado, estado: 'cancelado', visto: false }
      const habia = c.descuento
      let ido = r
      if ((piezas ?? r.cantidad) >= r.cantidad) Object.assign(r, seVa)
      else {
        r.cantidad -= piezas
        c.renglones.push((ido = { ...r, ...seVa, id: nuevo('renglon'), cantidad: piezas }))
      }
      recalcular(c)
      ido.seLoLlevo = !!habia && !c.descuento
    }],
    cortesia: ['cuenta.cortesia', ({ cuentaId, lineaId, cortesia }, quien, pin) => {
      const r = suRenglon(abierta(cuentaId), lineaId)
      conPin(quien, pin)
      r.cortesia = cortesia && { ...cortesia, autorizo: 'Dora' }
      recalcular(abierta(cuentaId))
    }],
    descuento: ['cuenta.descontar', ({ cuentaId, descuento }, quien, pin) => {
      const c = abierta(cuentaId)
      if (descuento?.valor > 1000) conPin(quien, pin)
      Object.assign(c, { descuento: descuento && { ...descuento, autorizo: 'Dora' }, seFue: null })
    }],
    'abrir-para-llevar': ['para_llevar.abrir', (datos) => void s.abrirCuenta({ paraLlevar: { numero: (s.numero = (s.numero ?? 0) + 1), ...comoEtiqueta(datos) } })],
    'cambiar-para-llevar': ['para_llevar.cambiar', ({ cuentaId, ...datos }) => {
      const c = abierta(cuentaId)
      const etiqueta = comoEtiqueta(datos)
      for (const k of Object.keys(datos)) c.paraLlevar[k] = etiqueta[k]
    }],
    'descartar-para-llevar': ['para_llevar.descartar', ({ cuentaId }) => {
      const c = s.cuentas.get(cuentaId)
      if (s.vivos(cuentaId).some((r) => r.enviado)) throw regla('ORDEN_NO_EDITABLE', 'Ya se mandó a cocina: cancela sus platillos antes de descartarlo.')
      c.estado = 'cancelada'
    }],
    'entregar-para-llevar': ['para_llevar.entregar', ({ cuentaId }) => {
      const c = s.cuentas.get(cuentaId)
      if (c.estado !== 'pagada') throw regla('TRANSICION_INVALIDA', 'Falta cobrarlo antes de entregarlo.')
      for (const r of s.vivos(cuentaId)) if (r.estado === 'listo') r.estado = 'entregado'
    }],
  }
  const LEEN = {
    // `paraLlevar`: la que se ofrece en una bolsa, si no es la misma.
    carta: ({ donde }) => structuredClone((donde === 'llevar' && s.paraLlevar) || s.carta),
    cuenta: ({ cuentaId }, quien) => s.ver(cuentaId, quien),
    mesas: () => ({ zonas: [], mesas: s.mesas.map(({ numero, cuentaId }) => ({ id: `m${numero}`, numero, nombre: null, zonaId: null, capacidad: 4, forma: 'cuadrada', tamano: 'mediana', x: numero * 10, y: 10, estado: !cuentaId ? 'libre' : s.cuentas.get(cuentaId).pedida ? 'cuenta_solicitada' : 'comiendo', personas: cuentaId ? 2 : 0, ocupadaDesde: cuentaId && new Date(reloj).toISOString(), atiende: s.atiende?.[numero] ?? null, unidaA: null, cuentaId, consumoCentavos: cuentaId ? ver(cuentaId).totalCentavos : 0, cuentaEnMesa: false, reserva: null, fuera: null })) }),
    'para-llevar': () => ({
      ahora: new Date(reloj).toISOString(),
      pedidos: [...s.cuentas.values()].filter((c) => c.paraLlevar && (['confirmada', 'parcialmente_pagada'].includes(c.estado) || (c.estado === 'pagada' && s.vivos(c.id).some((r) => r.estado !== 'entregado')))).map((c) => {
        const vivos = s.vivos(c.id)
        const enCocina = vivos.some((r) => r.enviado && ['pendiente', 'en_preparacion'].includes(r.estado))
        return { cuentaId: c.id, ...c.paraLlevar, estado: enCocina ? 'en_cocina' : !vivos.length || vivos.some((r) => !r.enviado) ? 'armando' : 'listo', pago: c.estado === 'pagada' ? 'pagado' : 'falta', totalCentavos: ver(c.id).totalCentavos, abiertoEn: c.abiertaEn, listoEn: Object.values(c.listas ?? {}).at(-1) ?? null, deOtroDia: !!c.deOtroDia }
      }),
    }),
    cocina: ({ huella }, quien) => {
      if (s.niegaCocina) throw new No('SIN_PERMISO', s.niegaCocina)
      const van = { estaciones: [{ ...GENERAL, general: true, orden: 0, enCurso: 0 }], minutos: { apurar: 8, atrasada: 14 }, porEstacion: false, comandas: s.enCocina(quien) }
      const suya = JSON.stringify(van)
      const ahora = new Date(reloj).toISOString()
      return huella === suya ? { igual: true, ahora } : { ...van, ahora, huella: suya }
    },
  }
  /** Una comanda por ronda. Lo cancelado sigue hasta que en cocina lo vean; `deMas`, lo que la prueba ponga encima. */
  s.enCocina = (quien) =>
    [...s.cuentas.values()]
      .flatMap((c) =>
        Object.entries(c.entraron ?? {}).map(([k, entro]) => {
          const suyos = c.renglones.filter((r) => r.ronda === Number(k) && !(r.cancelado && r.visto))
          const vivos = suyos.filter((r) => !r.cancelado)
          const todos = (n) => vivos.length > 0 && vivos.every((r) => RANGO[r.estado] >= n)
          return {
            id: `${c.id}-${k}`, pedidoId: `${c.id}:${k}`, cuentaId: c.id, ronda: Number(k), mesa: c.mesas?.[0] ?? null, estacion: GENERAL, atiende: null, esMia: quien?.id === c.mandoLaDe?.[k], cobrada: c.estado === 'pagada', estado: 'nuevo', entro,
            paraLlevar: c.paraLlevar && { numero: c.paraLlevar.numero, nombre: c.paraLlevar.nombre, prometida: c.paraLlevar.prometida },
            empezo: vivos.some((r) => r.estado !== 'pendiente') ? entro : null, salio: todos(2) ? (c.listas?.[k] ?? entro) : null, servida: todos(3) ? (c.listas?.[k] ?? entro) : null,
            platillos: suyos.map((r) => ({ id: `pl-${r.id}`, renglonId: r.id, nombre: r.nombre, cantidad: r.cantidad, opciones: r.opciones, nota: r.nota, medida: r.medida, peso: r.peso, paraLlevar: r.paraLlevar, estado: r.estado, igualA: r.nombre, tardaMinutos: null, listoEn: null, alergia: null, cancelado: r.cancelado && { quien: null, en: entro } })),
          }
        }),
      )
      .filter((c) => c.platillos.length && !s.yaNo.has(c.pedidoId))
      .concat(s.deMas ?? [])
  s.mas = (ruta, { pinDeGerencia, ...cuerpo }, quien) => {
    try {
      if (LEEN[ruta]) return si(LEEN[ruta](cuerpo, quien))
      if (ruta === 'intento') {
        const hecha = s.hechas.get(cuerpo.clave)
        // Una clave ajena no se aclara: sólo repetir lo mismo lo contesta.
        if (hecha && hecha.de !== quien.id) throw new No('NO_ENCONTRADO', 'No se encontró.')
        return si({ paso: hecha?.comando === cuerpo.comando })
      }
      if (!HACEN[ruta]) return undefined
      const [comando, hacer] = HACEN[ruta]
      if (!quien.clave) throw new No('IDEMPOTENCIA_REQUERIDA', 'Falta la clave.')
      const huella = JSON.stringify(cuerpo)
      const previa = s.hechas.get(quien.clave)
      if (previa) {
        if (previa.huella !== huella) throw new No('IDEMPOTENCIA_CONFLICTO', 'Los datos cambiaron a medio camino.')
        return si(previa.datos, true)
      }
      const datos = hacer(cuerpo, quien, pinDeGerencia) ?? {}
      s.hechas.set(quien.clave, { huella, datos, de: quien.id, comando })
      s.veces[ruta] = (s.veces[ruta] ?? 0) + 1
      return si(datos)
    } catch (e) {
      if (!(e instanceof No)) throw e
      return { ok: false, error: { codigo: e.codigo, mensaje: e.message, ...((e.regla || e.datos) && { datos: { regla: e.regla, ...e.datos } }) }, correlationId: 'x' }
    }
  }
  // Lo que le suma otro tema (conexion-cobro-motor.mjs).
  return Object.assign(s, { hacen: HACEN, leen: LEEN, verCaja, abierta, conPin })
}

/** Lo que además se mira desde las pruebas de la orden. */
export const DE_LA_ORDEN = `
    export { ponerRuta } from '~/site/router'
    export { traerMesas } from '~/site/datos/mesas-vivas'
    export { traerOrdenes, mandarLoFormado, hayPorGuardar, verCuenta } from '~/site/datos/ordenes-vivas'
    export { traerPedidos } from '~/site/datos/llevar-vivos'
    export { traerCocina, mandarToques } from '~/site/datos/cocina-viva'
    export { cartaViva, CATEGORIAS, GRUPOS, opcionesDe, faltaElegir, precioDe, unitarioDe, resumenDe, alternada, limitesDe } from '~/data/menu'
    export * as paraLlevar from '~/data/llevar'
    export * as repisa from '~/site/llevar'
    export { conGerencia } from '~/site/gerencia'
    import { Avisos } from '~/ui/aviso'
    export const avisos = () => renderToStaticMarkup(createElement(Avisos))`

/** Espera a que se cumpla, sin contar con cuánto tarda. */
export async function cuando(pasa, que = String(pasa)) {
  for (let i = 0; i < 400; i++) {
    if (pasa()) return
    await new Promise((listo) => setTimeout(listo, 2))
  }
  throw new Error(`No llegó: ${que}`)
}

/** Los avisos a la vista, sin la región que los repite para el lector de pantalla. */
export const dichoEn = (html) => texto(html.replace(/<p class="sr-only".*?<\/p>/gs, ''))
