// Las ventas del servidor de mentira (conexion-motor.mjs): encontrarlas, ver una, devolverla, deshacerlo, corregir cómo se pagó, regresar un
// pago de la que se sigue cobrando y decir que ya se regresó en la terminal. Sólo lo que hace falta para ver qué hace la pantalla cuando la red falla: los importes de verdad los
// reparte el motor, y contra él corre la caminata del guion.
import { regla } from './conexion-corte-motor.mjs'

const suma = (l, de) => l.reduce((t, x) => t + de(x), 0)
const GERENCIA = ['dueno', 'administrador', 'gerente']
const ESTADOS = ['abierta', 'cobrada', 'parte', 'devuelta', 'cancelada']
const EN_ORDEN = ['efectivo', 'tarjeta', 'transferencia', 'anticipo']
const POR_PAGINA = 40
const dos = (n) => String(n).padStart(2, '0')
const enDia = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
/** El día de trabajo sigue pasada la medianoche. */
export const elDia = (atras = 0) => {
  const d = new Date(Date.now() - 5 * 3_600_000)
  return enDia(new Date(d.getFullYear(), d.getMonth(), d.getDate() - atras))
}

/** Lo que no se le dice a quien le falta contar a ciegas su caja (packages/app/src/ventas/ver-ventas.ts). */
const SIN_DECIR = { propinaCentavos: null, devueltoCentavos: null, propinaDevueltaCentavos: null }

/** Le pone a `s` (servidorDeMentira) los temas de Ventas. `s.ventas` es lo que guarda; `cobra` anota una venta ya cobrada. `aCiegas`: a la caja le falta contar. `abiertas`: las que abrió aun así. */
export function conVentas(s) {
  const c = { todas: [], cajas: [{ id: 'caja-1', nombre: 'Caja 1', de: 'Mostrador', alcanza: true }], deshacer: true, aCiegas: false, abiertas: [] }
  s.ventas = c
  let n = 0
  const autoriza = (pin, quien, roles = GERENCIA) => {
    if (pin === undefined) {
      if (roles.includes(quien.rol)) return quien.quien
      throw regla('PIN_DE_GERENCIA_REQUERIDO', 'Lo autoriza gerencia con su PIN.')
    }
    if (!roles.includes(s.pines[pin]?.rol)) throw regla('PIN_DE_GERENCIA_INVALIDO', 'Ese PIN no sirve para esto.')
    return s.pines[pin].quien
  }
  /** Una venta. `platillos`: [nombre, piezas, centavos, salió del almacén]; en cero centavos, se invitó. `pagos`: [forma, centavos, propina, caja]. */
  c.cobra = (platillos, pagos, mas = {}) => {
    n++
    const v = { id: `venta-${n}`, folio: `MP-${n}`, estado: 'cobrada', mesas: [n % 14 || 14], cuando: new Date(Date.now() - 3_600_000 + n * 1000).toISOString(), dia: elDia(), atiende: 'Memo Prueba', cobro: 'Caro Prueba', version: 1, historia: [], devs: [], ...mas }
    v.renglones = platillos.map(([nombre, cantidad, importe, pregunta = false], i) => ({ id: `${v.id}-r${i}`, nombre, cantidad, importe, pregunta }))
    v.pagos = pagos.map(([metodo, monto, propina = 0, caja = 'caja-1'], i) => ({ id: `${v.id}-p${i}`, metodo, monto, propina, caja, entregada: 0 }))
    v.historia.push(...v.pagos.map((p) => ({ cuando: v.cuando, quien: v.cobro, autorizo: null, que: 'cobro', dice: p.metodo, centavos: p.monto + p.propina, operacionId: null, enLaTerminal: null })))
    c.todas.unshift(v)
    return v
  }
  const total = (v) => suma(v.renglones, (r) => r.importe)
  const cobrados = (v) => v.renglones.filter((r) => r.importe > 0)
  const vigentes = (v) => v.pagos.filter((p) => !p.devuelto)
  const vivas = (v) => v.devs.filter((d) => !d.deshecha)
  const piezasFuera = (v, id) => suma(vivas(v), (d) => d.piezas[id] ?? 0)
  const queda = (v, p) => ({ monto: p.monto - suma(vivas(v), (d) => d.de[p.id]?.monto ?? 0), propina: p.propina - suma(vivas(v), (d) => d.de[p.id]?.propina ?? 0) })
  const enLista = (v, coincide = []) => ({
    cuentaId: v.id,
    folio: v.estado === 'abierta' ? '' : v.folio,
    estado: v.estado,
    mesas: v.mesas,
    paraLlevar: v.paraLlevar ?? null,
    cuando: v.cuando,
    atiende: v.atiende,
    cobro: v.cobro,
    totalCentavos: total(v),
    propinaCentavos: suma(vigentes(v), (p) => p.propina),
    faltaCentavos: v.estado === 'abierta' ? total(v) - suma(vigentes(v), (p) => p.monto) : 0,
    devueltoCentavos: suma(vivas(v), (d) => d.consumo),
    propinaDevueltaCentavos: suma(vivas(v), (d) => d.propina),
    metodos: [...new Set(vigentes(v).map((p) => p.metodo))],
    dice: v.renglones.map((r) => (r.cantidad > 1 ? `${r.cantidad} ${r.nombre}` : r.nombre)).join(', '),
    coincide,
  })
  function sumar(suyas, dia) {
    const cobradas = suyas.filter((v) => ['cobrada', 'parte', 'devuelta'].includes(v.estado))
    const regresadas = dia === null ? [] : c.todas.flatMap((v) => vivas(v).filter((d) => d.dia === dia))
    return {
      cuantas: suyas.length,
      cobradoCentavos: suma(cobradas, total),
      propinaCentavos: suma(cobradas, (v) => suma(v.pagos, (p) => p.propina)),
      devueltoCentavos: suma(cobradas, (v) => suma(vivas(v), (d) => d.consumo)),
      propinaDevueltaCentavos: suma(cobradas, (v) => suma(vivas(v), (d) => d.propina)),
      regresadoEseDia: dia === null ? null : { consumoCentavos: suma(regresadas, (d) => d.consumo), propinaCentavos: suma(regresadas, (d) => d.propina) },
      porCobrarCentavos: 0,
      porEstado: Object.fromEntries(ESTADOS.map((e) => [e, suyas.filter((v) => v.estado === e).length])),
    }
  }
  const entera = (v) => {
    const quedan = v.pagos.map((p) => ({ p, ...queda(v, p) })).filter((x) => x.monto + x.propina > 0)
    const cobrada = v.estado === 'cobrada' || v.estado === 'parte'
    const ultima = vivas(v).at(-1)
    const renglones = v.renglones.map((r) => ({ id: r.id, productoId: null, nombre: r.nombre, cantidad: r.cantidad, precioCentavos: Math.round(r.importe / r.cantidad), valorCentavos: r.importe, importeCentavos: r.importe, opciones: [], nota: null, vaDespues: false, enviado: true, ronda: 1, estado: 'entregado', cancelado: null, cortesia: r.importe ? null : { motivo: 'Tardó mucho', autorizo: 'Dora Prueba' }, delAlmacen: r.pregunta && v.estado !== 'devuelta' ? r.cantidad - piezasFuera(v, r.id) : 0 }))
    // Mientras se sigue cobrando, el efectivo de esta caja sale de un toque; lo demás, con gerencia.
    const deQuien = (p) => c.cajas.find((x) => x.id === p.caja)
    const sePuedeQuitar = (p) => (v.estado !== 'abierta' || p.devuelto ? 'no' : p.metodo === 'efectivo' && deQuien(p)?.de === 'Mostrador' ? 'toque' : 'permiso')
    const pagos = v.pagos.map((p) => ({ id: p.id, parte: p.parte ?? null, metodo: p.metodo, montoCentavos: p.monto, propinaCentavos: p.propina, cobro: v.cobro, cobradoEn: p.cuando ?? v.cuando, devuelto: Boolean(p.devuelto), caja: deQuien(p) ? { id: p.caja, nombre: deQuien(p).nombre } : null, sePuedeQuitar: sePuedeQuitar(p) }))
    return {
      venta: enLista(v),
      cuenta: { id: v.id, estado: v.estado, mesaId: null, mesas: [], paraLlevar: null, personas: 2, nombre: null, atiende: v.atiende, abiertaEn: v.cuando, renglones, subtotalCentavos: total(v), cortesiasCentavos: 0, descuento: null, impuestosCentavos: 0, impuestoIncluido: true, iva: { puntosBase: 0, incluido: true }, totalCentavos: total(v), vecesImpresa: 0, partes: [], faltaCentavos: enLista(v).faltaCentavos, anticipo: null, folio: v.folio, pagos },
      cobradaEn: null,
      seDevuelve: cobrada ? true : { no: 'Ya se devolvió.' },
      porDevolver: cobrada ? cobrados(v).map((r) => ({ renglonId: r.id, cantidad: r.cantidad - piezasFuera(v, r.id), importeCentavos: r.importe, seGuarda: false, pregunta: r.pregunta })).filter((r) => r.cantidad > 0) : [],
      regresaPor: cobrada ? quedan.map(({ p, monto, propina }) => ({ pagoId: p.id, cajaId: c.cajas.some((x) => x.id === p.caja) || c.deAyer?.includes(p.caja) ? p.caja : null, metodo: p.metodo, quedaCentavos: monto, propinaQuedaCentavos: propina, propinaYaEntregadaCentavos: p.entregada, seCorrige: p.corrige ?? v.corrige ?? 'toque' })) : [],
      cajas: c.cajas.map(({ id, nombre, de, alcanza }) => ({ id, nombre, esTuya: de === 'Mostrador', alcanza })),
      seCorrige: v.corrige === 'no' ? { no: 'Su caja ya hizo el corte.' } : true,
      historia: v.historia.map((p) => ({ ...p, deshacer: ultima && p.operacionId === ultima.id ? (c.deshacer ? { sinPinHasta: new Date(Date.now() + 60_000).toISOString() } : { no: 'La caja de donde salió ya hizo su corte. Cóbrala otra vez.' }) : null })),
      telefono: null,
      version: v.version,
    }
  }
  const una = (id) => {
    const v = c.todas.find((x) => x.id === id)
    if (!v) throw regla('CUENTA_NO_ENCONTRADA', 'Esa venta no está.')
    return v
  }
  const estaIgual = (v, version) => {
    if (v.version !== version) throw Object.assign(new Error('Alguien más ya le hizo algo a esa venta.'), { codigo: 'CONFLICTO_ESTADO' })
  }
  const paso = (v, que, mas) => v.historia.push({ cuando: new Date().toISOString(), autorizo: null, dice: '', centavos: null, operacionId: null, enLaTerminal: null, que, ...mas })

  Object.assign(s.temas, {
    ventas: {
      hace: ({ busca = '', dia, estado, despuesDe, huella }, quien) => {
        const sueltas = busca || estado
        const cual = dia ?? (busca ? null : elDia())
        const suyas = c.todas.filter((v) => (cual === null || v.dia === cual || v.estado === 'abierta') && (!busca || `${v.folio} ${v.renglones.map((r) => r.nombre).join(' ')}`.toLowerCase().includes(busca.toLowerCase())))
        const vistas = suyas.filter((v) => !estado || v.estado === estado).toSorted((x, y) => (y.estado === 'abierta') - (x.estado === 'abierta') || (x.cuando < y.cuando ? 1 : -1))
        const desde = despuesDe ? Number(despuesDe) : 0
        const pagina = vistas.slice(desde, desde + POR_PAGINA)
        const datos = { alcance: GERENCIA.includes(quien.rol) ? 'todas' : 'hoy', dia: cual, ventas: pagina.map((v) => enLista(v, busca ? ['platillo'] : [])), siguiente: vistas.length > desde + POR_PAGINA ? String(desde + POR_PAGINA) : null, suman: sumar(suyas, sueltas ? null : cual) }
        if (c.aCiegas && !GERENCIA.includes(quien.rol)) {
          datos.ventas = datos.ventas.map((v) => ({ ...v, ...SIN_DECIR, totalCentavos: null, metodos: [] }))
          datos.suman = { ...datos.suman, ...SIN_DECIR, cobradoCentavos: null, regresadoEseDia: null }
        }
        const suHuella = String(JSON.stringify(datos).split('').reduce((h, x) => (h * 31 + x.charCodeAt(0)) | 0, 7))
        return huella === suHuella ? { igual: true } : { ...datos, huella: suHuella }
      },
    },
    venta: {
      hace: ({ cuentaId }, quien) => {
        const v = una(cuentaId)
        if (c.aCiegas && !GERENCIA.includes(quien.rol) && !['abierta', 'cancelada'].includes(v.estado) && !c.abiertas.includes(cuentaId)) throw regla('VENTA_POR_ABRIR', 'Cuánto fue se ve al contar la caja. Si la abres antes, queda anotado.')
        return entera(v)
      },
    },
    'abrir-venta': {
      nombre: 'ventas.abrir',
      hace: ({ cuentaId }) => {
        c.abiertas.push(cuentaId)
        return entera(una(cuentaId))
      },
    },
    'devolver-venta': {
      nombre: 'ventas.devolver',
      hace: ({ cuentaId, version, todo, renglones, propinaCentavos, por = [], cajaId, motivo, seVenden, pinDeGerencia }, quien) => {
        const autorizo = autoriza(pinDeGerencia, quien)
        const v = una(cuentaId)
        estaIgual(v, version)
        // Con `por` salen los que nombra, de la caja donde entró cada uno; sin él, sólo los de una.
        const nombrados = v.pagos.filter((p) => por.some((x) => x.pagoId === p.id))
        const deEsa = nombrados.length ? nombrados : v.pagos.filter((p) => p.caja === (cajaId ?? 'caja-1'))
        const ajena = nombrados.find((p) => p.caja !== cajaId && !c.cajas.some((x) => x.id === p.caja))
        if (ajena) throw regla('IMPORTE_INVALIDO', 'Ese pago entró en una caja de otro día.')
        const quedan = EN_ORDEN.flatMap((m) => deEsa.filter((p) => p.metodo === m)).map((p) => ({ p, ...queda(v, p) }))
        // Devuelta toda y pagada en varias: los platillos van con lo último que se cobró por ellos.
        const conPlatillos = !todo || v.pagos.every((p) => deEsa.includes(p) || queda(v, p).monto === 0)
        const piezas = Object.fromEntries(!conPlatillos ? [] : todo ? cobrados(v).map((r) => [r.id, r.cantidad - piezasFuera(v, r.id)]) : renglones.map((r) => [r.renglonId, r.cantidad]))
        const completa = cobrados(v).every((r) => piezasFuera(v, r.id) + (piezas[r.id] ?? 0) === r.cantidad)
        // Lo invitado deja de venderse con lo último que se cobró.
        if (completa) for (const r of v.renglones.filter((x) => !x.importe)) piezas[r.id] = r.cantidad
        const callado = v.renglones.find((r) => r.pregunta && piezas[r.id] && !seVenden.some((x) => x.renglonId === r.id))
        if (callado) throw regla('IMPORTE_INVALIDO', `Falta decir si se puede volver a vender: ${callado.nombre}.`)
        let falta = todo || completa ? suma(quedan, (x) => x.monto) : suma(v.renglones, (r) => Math.round((r.importe * (piezas[r.id] ?? 0)) / r.cantidad))
        let propina = todo ? suma(quedan, (x) => x.propina) : propinaCentavos
        const d = { id: `op-${++n}`, dia: elDia(), piezas, de: {}, consumo: falta, propina }
        if (nombrados.length && suma(por, (x) => x.centavos) !== falta + propina) throw regla('IMPORTE_INVALIDO', 'Lo que sale de cada pago no suma lo que se devuelve.')
        for (const x of quedan) {
          const suyo = por.find((y) => y.pagoId === x.p.id)?.centavos
          const monto = Math.min(falta, x.monto, suyo ?? falta)
          const suya = suyo === undefined ? Math.min(propina, x.propina) : suyo - monto
          if (suya > x.propina) throw regla('IMPORTE_INVALIDO', 'De ese pago ya no queda tanto.')
          falta -= monto
          propina -= suya
          d.de[x.p.id] = { monto, propina: suya }
        }
        v.devs.push(d)
        v.estado = completa ? 'devuelta' : 'parte'
        v.version++
        const fuera = deEsa.some((p) => p.metodo !== 'efectivo' && (d.de[p.id]?.monto ?? 0) + (d.de[p.id]?.propina ?? 0) > 0)
        paso(v, 'devolucion', { quien: quien.quien, autorizo, dice: `${completa ? 'Completa' : 'Una parte'}. ${motivo}`, centavos: d.consumo + d.propina, operacionId: d.id, enLaTerminal: fuera ? 'falta' : null })
        return { operacionId: d.id, venta: entera(v) }
      },
    },
    'deshacer-operacion': {
      nombre: 'inventario.deshacer',
      hace: ({ operacionId }) => {
        const v = c.todas.find((x) => x.devs.some((d) => d.id === operacionId))
        if (!c.deshacer) throw regla('YA_NO_SE_DESHACE', 'La caja de donde salió ya hizo su corte. Cóbrala otra vez.')
        v.devs.find((d) => d.id === operacionId).deshecha = true
        v.estado = vivas(v).length ? 'parte' : 'cobrada'
        v.version++
        paso(v, 'deshecho', { quien: 'Dora Prueba', dice: 'Se deshizo la devolución', operacionId })
        return {}
      },
    },
    'corregir-pago': {
      nombre: 'ventas.corregir_pago',
      hace: ({ cuentaId, pagoId, version, metodo, propinaCentavos, pinDeGerencia }, quien) => {
        const v = una(cuentaId)
        if (v.corrige === 'permiso') autoriza(pinDeGerencia, quien)
        estaIgual(v, version)
        const p = v.pagos.find((x) => x.id === pagoId)
        paso(v, 'correccion', { quien: quien.quien, dice: `De ${p.metodo} a ${metodo}`, operacionId: `op-${++n}` })
        Object.assign(p, { metodo, propina: propinaCentavos })
        v.version++
        return entera(v)
      },
    },
    'devolver-pago': {
      nombre: 'cuenta.devolver_pago',
      hace: ({ cuentaId, pagoId, motivo, cajaId, pinDeGerencia }, quien) => {
        const v = una(cuentaId)
        const p = vigentes(v).find((x) => x.id === pagoId)
        if (v.estado !== 'abierta' || !p) throw regla('TRANSICION_INVALIDA', 'Ese pago ya no está en la cuenta.')
        if (p.caja !== cajaId && c.cajas.some((x) => x.id === p.caja)) throw regla('IMPORTE_INVALIDO', 'Ese pago entró en otra caja: se regresa desde ella.')
        if (entera(v).cuenta.pagos.find((x) => x.id === pagoId).sePuedeQuitar !== 'toque') {
          autoriza(pinDeGerencia, quien)
          if (!motivo) throw regla('MOTIVO_REQUERIDO', 'Falta el motivo.')
        }
        p.devuelto = true
        v.version++
        return { cuenta: entera(v).cuenta }
      },
    },
    'terminal-regresada': {
      nombre: 'ventas.terminal_regresada',
      hace: ({ operacionId }) => {
        const v = c.todas.find((x) => x.historia.some((h) => h.operacionId === operacionId))
        v.historia.find((h) => h.operacionId === operacionId).enLaTerminal = 'hecho'
        return entera(v)
      },
    },
    reporte: { roles: GERENCIA, hace: () => c.reporte },
  })
  return c
}
