// El almacén del servidor, de mentira, para probar la conexión: un libro de movimientos, notas, lo que se debe y recetas, con las
// reglas del de verdad que aquí importan (packages/app/src/inventario, compras y recetas).
const GERENCIA = ['dueno', 'administrador', 'gerente']
export const enDias = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function almacenDeMentira(srv) {
  const s = {
    insumos: [], libro: [], ops: new Map(), notas: [], fijos: [], proveedores: [], prep: [], recetas: new Map(), efectivo: {}, serie: 0,
    /** El día del negocio: después de medianoche sigue siendo el de anoche. */
    hoy: enDias(0),
    de: (id) => s.insumos.find((i) => i.id === id),
    hay: (id) => s.libro.filter((m) => m.insumoId === id).reduce((t, m) => t + m.cantidad, 0),
  }
  const id = (de) => `${de}-${++s.serie}`
  const no = (mensaje, regla, datos) => {
    throw Object.assign(new Error(mensaje), { regla, datos: datos ?? {} })
  }
  /** Lo que otra persona guarda justo antes de que llegue lo de uno. */
  const justoAntes = () => {
    const hace = s.justoAntes
    s.justoAntes = undefined
    hace?.()
  }
  const conflicto = (que) => no(`Alguien más cambió ${que} mientras lo editabas.`, 'CONFLICTO_ESTADO')
  s.pon = (i) => {
    s.insumos.push({ unidad: 'g', costo: null, minimo: null, proveedorId: null, presentaciones: [], contadoEn: null, version: 1, ...i })
    if (i.hay) s.libro.push({ id: id('mov'), insumoId: i.id, cantidad: i.hay, tipo: 'entrada', operacionId: null, cuando: new Date(Date.now() - 86_400_000).toISOString(), quien: null, texto: 'Lo que había' })
  }
  s.pon({ id: 'i-queso', nombre: 'Queso', costo: 180_000, proveedorId: 'v-lacteos', presentaciones: [{ id: 'pr-1', nombre: 'Pieza', trae: '2500' }], hay: 5_000 })
  s.pon({ id: 'i-leche', nombre: 'Leche', unidad: 'ml', costo: 24_000, proveedorId: 'v-lacteos', hay: 12_000 })
  s.pon({ id: 'i-tortilla', nombre: 'Tortilla', unidad: 'pieza', costo: 10_000, hay: 300 })
  s.proveedores.push({ id: 'v-lacteos', nombre: 'Lácteos', telefono: null, contacto: 'Con el de la camioneta', vieneLos: [1, 7], diasDeCredito: 15, version: 1 }, { id: 'v-verdura', nombre: 'Verdura', telefono: null, contacto: null, vieneLos: [], diasDeCredito: 0, version: 1 })
  s.prep.push({ id: 'x-salsa', nombre: 'Salsa verde', unidad: 'ml', rinde: '1000', version: 1 })
  s.recetas.set('preparacion x-salsa', { version: 1, rinde: '1000', renglones: [{ de: { tipo: 'insumo', id: 'i-leche' }, cantidad: '500', mermaPb: 0, cuando: 'siempre' }] })
  s.recetas.set('platillo p-taco', { version: 1, rinde: '1', renglones: [{ de: { tipo: 'insumo', id: 'i-queso' }, cantidad: '80', mermaPb: 0, cuando: 'siempre' }] })
  s.fijos.push({ id: 'f-renta', concepto: 'Renta', categoriaId: 'c-local', ultimoCentavos: 1_800_000, cada: { tipo: 'mes', dia: new Date().getDate() } })

  const uno = (i) => ({
    id: i.id, nombre: i.nombre, unidad: i.unidad, existencia: String(s.hay(i.id)), costo: i.costo, nivel: s.hay(i.id) > 0 ? 'bien' : 'nada', categoria: null, lugar: null, minimo: i.minimo, lleno: String(Math.max(1, s.hay(i.id))), gastoDiario: null, diasQueAlcanza: null,
    valorCentavos: i.costo === null ? null : Math.round((s.hay(i.id) * i.costo) / 10_000), loUsan: i.id === 'i-queso' ? [{ platilloId: 'p-taco', nombre: 'Taco de queso', alcanzaPara: Math.floor(s.hay(i.id) / 80) }] : [],
    proveedor: i.proveedorId ? { id: i.proveedorId, nombre: s.proveedores.find((p) => p.id === i.proveedorId).nombre } : null, presentaciones: i.presentaciones, gratis: false, contadoEn: i.contadoEn, version: i.version,
  })
  const mueve = (operacionId, tipo, lineas, quien, cuando, texto) => {
    for (const [insumoId, cantidad] of lineas) s.libro.push({ id: id('mov'), insumoId, cantidad, tipo, operacionId, cuando, quien, texto })
  }
  const opera = (deshaz, mas = {}) => {
    const operacionId = id('op')
    s.ops.set(operacionId, { deshaz, deshecha: false })
    return { operacionId, deshacer: { sinPinHasta: new Date().toISOString() }, ...mas }
  }
  /** El efectivo sale de la caja que se dice, si está abierta y le alcanza. */
  const saca = (pagos) => {
    for (const p of pagos) {
      if (p.forma !== 'efectivo') continue
      if (!srv.abiertas.some((a) => a.id === p.cajaId)) no('Esa caja ya no está abierta.', 'CAJA_CERRADA')
      s.efectivo[p.cajaId] ??= srv.abiertas.find((a) => a.id === p.cajaId).fondo
      if (s.efectivo[p.cajaId] < p.centavos) no('En la caja no hay tanto efectivo.', 'EFECTIVO_INSUFICIENTE')
    }
    for (const p of pagos) if (p.forma === 'efectivo') s.efectivo[p.cajaId] -= p.centavos
    return () => {
      for (const p of pagos) if (p.forma === 'efectivo') s.efectivo[p.cajaId] += p.centavos
    }
  }
  // De madrugada valen las dos: la del día de trabajo y la del calendario.
  const quePaso = (fecha) => fecha > enDias(0) && no('Esa fecha todavía no llega.', 'COMPRA_INVALIDA')
  const nuevo = (nombre, unidad) => {
    if (s.insumos.some((i) => i.nombre.toLowerCase() === nombre.toLowerCase())) no(`Ya hay ${nombre} en el almacén.`, 'INVENTARIO_INVALIDO')
    const i = id('i')
    s.pon({ id: i, nombre, unidad })
    return i
  }
  const quien = (q) => ({ id: q.id, nombre: q.quien })
  const corto = (i) => ({ id: i.id, nombre: i.nombre, unidad: i.unidad, existencia: String(s.hay(i.id)), costo: i.costo, nivel: 'bien' })
  const ficha = (p) => ({ ...p, debeCentavos: s.notas.filter((n) => n.proveedorId === p.id && !n.deshecho).reduce((t, n) => t + n.debe, 0), compradoEnNoventaDiasCentavos: 0, trae: [] })
  const receta = ({ tipo, id: cual }) => {
    const r = s.recetas.get(`${tipo} ${cual}`) ?? { version: 0, rinde: tipo === 'preparacion' ? s.prep.find((p) => p.id === cual).rinde : '1', renglones: [] }
    return {
      de: { tipo, id: cual, nombre: tipo === 'platillo' ? cual : s.prep.find((p) => p.id === cual).nombre }, rinde: r.rinde, version: r.version, costoCentavos: null, sinCosto: [], precioCentavos: null, margenPb: null, margenDeSuSeccionPb: null, alcanzaPara: null, seAcabaPrimero: null,
      renglones: r.renglones.map((x, n) => ({ id: `r-${n}`, cantidad: x.cantidad, mermaPb: x.mermaPb, cuando: x.cuando, costoCentavos: null, de: x.de.tipo === 'insumo' ? { tipo: 'insumo', insumo: corto(s.de(x.de.id)) } : { tipo: 'preparacion', preparacion: s.prep.find((p) => p.id === x.de.id) } })),
    }
  }
  const lineasDe = (que, cantidad) => (que.tipo === 'insumo' ? [[que.id, -Number(cantidad)]] : (s.recetas.get(`platillo ${que.id}`)?.renglones ?? no('Ese platillo no tiene receta.', 'SIN_RECETA')).map((r) => [r.de.id, -Number(r.cantidad) * Number(cantidad)]))
  const quita = (operacionId) => () => void (s.libro = s.libro.map((m) => (m.operacionId === operacionId ? { ...m, cantidad: 0, era: m.cantidad, deshecho: true } : m)))
  const registra = (tipo) => (e, q) => {
    const lineas = lineasDe(e.que, e.cantidad)
    if (tipo === 'merma' && !['mo-1', 'mo-2'].includes(e.motivoId)) no('Ese motivo ya no está.', 'INVENTARIO_INVALIDO')
    const r = opera(null, { valorCentavos: Math.round(lineas.reduce((t, [i, c]) => t + (c * (s.de(i).costo ?? 0)) / 10_000, 0)), quedo: [] })
    s.ops.get(r.operacionId).deshaz = quita(r.operacionId)
    s.ops.get(r.operacionId).hecho = { que: tipo, dice: `anotó que ${tipo === 'merma' ? 'se tiró' : 'el equipo usó'} ${e.cantidad} de ${e.que.id}`, motivo: tipo === 'merma' ? { 'mo-1': 'Se quemó', 'mo-2': 'Se cayó' }[e.motivoId] : null, cuando: e.hechoEn, quien: quien(q) }
    mueve(r.operacionId, tipo, lineas, quien(q), e.hechoEn, 'Se quemó')
    return r
  }
  const lee = (hace) => ({ roles: GERENCIA, hace: (...x) => structuredClone(hace(...x)) })
  const hace = (nombre, f) => ({ nombre, roles: GERENCIA, hace: (...x) => structuredClone(f(...x)) })
  Object.assign((srv.temas ??= {}), {
    inventario: lee(() => ({ ahora: new Date(Date.now() + (s.reloj ?? 0)).toISOString(), valorCentavos: s.insumos.reduce((t, i) => t + (uno(i).valorCentavos ?? 0), 0), sinCosto: s.insumos.filter((i) => i.costo === null).length, insumos: s.insumos.map(uno), porComprar: [{ proveedor: { id: 'v-lacteos', nombre: 'Lácteos', vieneEl: enDias(1) }, renglones: [{ insumoId: 'i-queso', nombre: 'Queso', presentacion: { id: 'pr-1', nombre: 'Pieza', trae: '2500' }, cuantas: '2', costoCentavos: 90_000, porque: { tipo: 'no_hay' } }], totalCentavos: 90_000 }] })),
    'movimientos-de-insumo': lee(({ insumoId }) => {
      let quedo = 0
      const m = s.libro.filter((x) => x.insumoId === insumoId).map((x) => ({ id: x.id, operacionId: x.operacionId, cuando: x.cuando, tipo: x.tipo, cantidad: String(x.era ?? x.cantidad), quedo: String((quedo += x.cantidad)), valorCentavos: null, quien: x.quien, de: { texto: x.texto, tipo: 'motivo', id: null }, deshecho: Boolean(x.deshecho) }))
      return { insumo: uno(s.de(insumoId)), movimientos: m.reverse(), sigue: null }
    }),
    'motivos-de-merma': lee(() => ({ motivos: [{ id: 'mo-1', nombre: 'Se quemó' }, { id: 'mo-2', nombre: 'Se cayó' }] })),
    registros: lee(() => ({ hechos: [...s.ops].flatMap(([k, o]) => (o.hecho ? [{ id: k, llego: null, familia: 'compra', detalle: null, autorizo: null, aparato: null, centavos: null, hilos: [], deshechoPor: o.deshecha ? 'x' : null, deshaceA: null, ojo: null, ...o.hecho }] : [])).reverse() })),
    'por-atender': lee(() => ({ insumos: s.insumos.filter((i) => s.hay(i.id) <= 100).map((i) => ({ insumoId: i.id, nombre: i.nombre, unidad: i.unidad, queda: String(s.hay(i.id)), alcanza: s.hay(i.id) > 0 ? 'hoy' : 'nada' })) })),
    'anotar-conteo': hace('inventario.contar', (e, q) => {
      const i = s.de(e.insumoId)
      const conto = e.partes.reduce((t, p) => t + Number(p.cuantas), 0)
      const debia = s.hay(i.id)
      const r = opera(null, { insumoId: i.id, conto: String(conto), primero: false, debia: String(debia), diferencia: String(conto - debia), diferenciaCentavos: Math.round(((conto - debia) * (i.costo ?? 0)) / 10_000), raro: false, choca: i.contadoPor && i.contadoPor.id !== q.id && i.conto !== conto ? { quien: i.contadoPor, conto: String(i.conto), en: i.contadoEn } : null })
      s.ops.get(r.operacionId).deshaz = quita(r.operacionId)
      mueve(r.operacionId, 'conteo', [[i.id, conto - debia]], quien(q), e.hechoEn, 'Conteo')
      Object.assign(i, { contadoEn: e.hechoEn, contadoPor: quien(q), conto })
      return r
    }),
    'registrar-merma': hace('inventario.merma', registra('merma')),
    'registrar-consumo': hace('inventario.consumo', registra('consumo')),
    'registrar-entrada': hace('inventario.entrada', (e, q) => {
      const r = opera(null, { valorCentavos: null, quedo: [] })
      s.ops.get(r.operacionId).deshaz = quita(r.operacionId)
      mueve(r.operacionId, 'entrada', [[e.insumoId, Number(e.cantidad)]], quien(q), e.hechoEn, 'Entrada')
      return r
    }),
    'deshacer-operacion': hace('inventario.deshacer', ({ operacionId }) => {
      const o = s.ops.get(operacionId) ?? no('Eso ya no está.', 'NO_SE_DESHACE')
      if (s.variasAbiertas) no('Hay más de una caja abierta: elige cuál.', 'CAJA_SIN_ELEGIR')
      if (o.deshecha) no('Eso ya se deshizo.', 'NO_SE_DESHACE')
      o.deshaz()
      o.deshecha = true
      return { ...opera(() => {}), dineroEn: s.cortada ?? null, seQuedaron: s.seQuedaron ?? [] }
    }),
    'poner-costo': hace('recetas.poner_costo', (e) => {
      justoAntes()
      const i = s.de(e.insumoId)
      if (e.antes !== undefined && e.antes !== i.costo) conflicto(`el costo de ${i.nombre}`)
      const [tenia, puso] = [i.costo, Math.round((e.centavos * 10_000) / Number(e.por))]
      Object.assign(i, { costo: puso, version: i.version + 1 })
      return opera(() => (i.costo === puso ? (i.costo = tenia) : no('Ese costo ya cambió después. Ponlo otra vez a mano.', 'NO_SE_DESHACE')))
    }),
    'guardar-insumo': hace('inventario.guardar_insumo', ({ id: cual, version, ...e }) => {
      const i = s.de(cual)
      if (i.version !== version) conflicto(i.nombre)
      Object.assign(i, { nombre: e.nombre, proveedorId: e.proveedorId, presentaciones: e.presentaciones, version: version + 1 })
      return uno(i)
    }),
    proveedores: lee(() => ({ ahora: '', proveedores: s.proveedores.map(ficha).map(({ id: i, nombre, telefono, vieneLos, debeCentavos }) => ({ id: i, nombre, telefono, vieneLos, debeCentavos })) })),
    proveedor: lee(({ id: cual }) => ficha(s.proveedores.find((p) => p.id === cual))),
    'guardar-proveedor': hace('proveedores.guardar', ({ id: cual, version, ...e }) => {
      if (s.proveedores.some((p) => p.id !== cual && p.nombre === e.nombre)) no(`Ya hay otro ${e.nombre}.`, 'PROVEEDOR_INVALIDO')
      if (cual === null) return s.proveedores.push({ id: id('v'), version: 1, ...e }), ficha(s.proveedores.at(-1))
      const p = s.proveedores.find((x) => x.id === cual)
      if (p.version !== version) conflicto(p.nombre)
      return ficha(Object.assign(p, e, { version: version + 1 }))
    }),
    'compras-y-gastos': lee(() => ({ esteMes: { comprasCentavos: 0, gastosCentavos: 0, mesPasadoCentavos: null }, tocanHoy: s.fijos, vienenHoy: [], sigue: null, ahora: '', papeles: s.notas.map((n) => ({ tipo: n.tipo, id: n.id, operacionId: n.operacionId, titulo: n.titulo, detalle: n.folio ? `Nota ${n.folio}` : 'Sin folio', fecha: n.fecha, totalCentavos: n.total, debeCentavos: n.debe, pago: 'nada', conFoto: false, deshecho: Boolean(n.deshecho) })).reverse() })),
    'registrar-compra': hace('compras.registrar', (e, q) => {
      const total = e.renglones.reduce((t, r) => t + r.totalCentavos, 0)
      const pagado = e.pagos.reduce((t, p) => t + p.centavos, 0)
      const provId = e.proveedor?.id ?? null
      quePaso(e.fecha)
      if (pagado > total) no('Se pagó de más.', 'COMPRA_INVALIDA')
      if (pagado < total && !e.venceEn) no('Falta cuándo se paga.', 'COMPRA_INVALIDA')
      if (e.folio && !e.aunqueSeRepita && s.notas.some((n) => !n.deshecho && n.folio === e.folio && n.proveedorId === provId)) no(`El folio ${e.folio} ya se anotó.`, 'INVENTARIO_INVALIDO', { motivo: 'folio_repetido' })
      const vuelve = saca(e.pagos)
      const cambios = []
      const lineas = e.renglones.map((r) => {
        const i = s.de(r.de.insumoId ?? nuevo(r.de.nuevo, r.de.unidad))
        const cuanto = Number(r.cuantas) * Number(r.presentacion?.trae ?? 1)
        const costo = Math.round((r.totalCentavos * 10_000) / cuanto)
        if (i.costo !== null && i.costo !== costo) cambios.push({ insumoId: i.id, nombre: i.nombre, antesCentavos: Math.round((i.costo * 1_000) / 10_000), ahoraCentavos: Math.round((costo * 1_000) / 10_000), por: '1000', platillos: i.id === 'i-queso' ? [{ id: 'p-taco', nombre: 'Taco de queso', margenAntesPb: 7_000, margenAhoraPb: 6_500, precioParaQuedarIgualCentavos: 1 }] : [] })
        Object.assign(i, { costo, version: i.version + 1 })
        return [i.id, cuanto]
      })
      const nota = { id: id('n'), tipo: 'compra', proveedorId: provId, titulo: s.proveedores.find((p) => p.id === provId)?.nombre ?? 'Sin proveedor', folio: e.folio, fecha: e.fecha, total, debe: total - pagado, vence: e.venceEn }
      const r = opera(null, { compraId: nota.id, totalCentavos: total, quedaADeberCentavos: nota.debe, cambios })
      s.ops.get(r.operacionId).deshaz = () => (quita(r.operacionId)(), vuelve(), Object.assign(nota, { deshecho: true, debe: 0 }))
      s.notas.push({ ...nota, operacionId: r.operacionId })
      const puesta = s.notas.at(-1)
      s.ops.get(r.operacionId).deshaz = () => (quita(r.operacionId)(), vuelve(), Object.assign(puesta, { deshecho: true, debe: 0 }))
      mueve(r.operacionId, 'compra', lineas, quien(q), new Date().toISOString(), nota.titulo)
      return r
    }),
    'gastos-fijos': lee(() => ({ fijos: s.fijos })),
    'guardar-gasto-fijo': hace('gastos.guardar_fijo', (e) => {
      if (s.fijos.some((f) => f.concepto === e.concepto)) no(`Ya hay otro ${e.concepto}.`, 'GASTO_INVALIDO')
      s.fijos.push({ ...e, id: id('f') })
      return s.fijos.at(-1)
    }),
    'registrar-gasto': hace('gastos.registrar', (e) => {
      if (e.concepto.trim().length < 3) no('Escribe qué se pagó.', 'GASTO_INVALIDO')
      quePaso(e.fecha)
      if (e.fijoId && !e.aunqueSeRepita && s.notas.some((n) => n.fijoId === e.fijoId && !n.deshecho)) no(`${e.concepto} ya se anotó este mes.`, 'INVENTARIO_INVALIDO', { motivo: 'fijo_repetido' })
      const vuelve = saca(e.pagos)
      const debe = e.totalCentavos - e.pagos.reduce((t, p) => t + p.centavos, 0)
      const r = opera(null, { gastoId: id('g'), quedaADeberCentavos: debe })
      const nota = { id: r.gastoId, tipo: 'gasto', proveedorId: null, titulo: e.concepto, folio: null, fecha: e.fecha, total: e.totalCentavos, debe, vence: e.venceEn, fijoId: e.fijoId, operacionId: r.operacionId }
      s.notas.push(nota)
      s.ops.get(r.operacionId).deshaz = () => (vuelve(), Object.assign(nota, { deshecho: true, debe: 0 }))
      return r
    }),
    'por-pagar': lee(() => {
      const docs = s.notas.filter((n) => n.debe > 0)
      return { hoy: s.hoy, debeCentavos: docs.reduce((t, n) => t + n.debe, 0), vencidoCentavos: 0, estaSemanaCentavos: 0, cajas: [], documentos: docs.map((n) => ({ id: n.id, proveedor: n.proveedorId ? { id: n.proveedorId, nombre: n.titulo } : null, concepto: n.folio ? `Nota ${n.folio}` : n.titulo, origen: { tipo: n.tipo, id: n.id }, totalCentavos: n.total, debeCentavos: n.debe, vence: n.vence, faltanDias: 0 })), pagadosEsteMes: [...s.ops].flatMap(([k, o]) => (o.pago ? [{ operacionId: k, ...o.pago, deshecho: o.deshecha }] : [])) }
    }),
    pagar: hace('compras.pagar', (e) => {
      const son = e.documentos.map((d) => ({ ...d, nota: s.notas.find((n) => n.id === d.id) }))
      if (son.some((d) => d.nota.proveedorId !== e.proveedorId)) no('Esas notas no son del mismo proveedor.', 'PAGO_INVALIDO')
      if (son.some((d) => d.nota.debe < d.centavos)) no('Esa nota ya se pagó.', 'PAGO_INVALIDO')
      const vuelve = saca([e.pago])
      for (const d of son) d.nota.debe -= d.centavos
      const r = opera(() => (vuelve(), son.forEach((d) => (d.nota.debe += d.centavos))), { debeCentavos: 0, saldados: [] })
      s.ops.get(r.operacionId).pago = { proveedor: son[0].nota.titulo, fecha: enDias(0), centavos: e.pago.centavos, pago: e.pago.forma }
      return r
    }),
    'mover-vencimiento': hace('compras.mover_vencimiento', (e) => {
      justoAntes()
      const n = s.notas.find((x) => x.id === e.documentoId)
      if (!n.debe) no('Eso ya no se debe.', 'PAGO_INVALIDO')
      if (e.antes !== undefined && e.antes !== n.vence) conflicto('cuándo vence')
      n.vence = e.vence
      return {}
    }),
    preparaciones: lee(() => ({ preparaciones: s.prep.map((p) => ({ ...p, costoDeLaTandaCentavos: null })) })),
    receta: lee(receta),
    'guardar-receta': hace('recetas.guardar', (e) => {
      const llave = `${e.de.tipo} ${e.de.id}`
      const antes = s.recetas.get(llave) ?? { version: 0 }
      if (antes.version !== e.version) conflicto('la receta')
      const renglones = e.renglones.map((r) => ({ ...r, de: r.de.tipo === 'nuevo' ? { tipo: 'insumo', id: nuevo(r.de.nombre, r.de.unidad) } : r.de }))
      if (renglones.some((r) => (r.de.tipo === 'insumo' ? !s.de(r.de.id) : !s.prep.some((p) => p.id === r.de.id)))) no('Ese ingrediente ya no está.', 'RECETA_INVALIDA')
      s.recetas.set(llave, { version: antes.version + 1, rinde: e.rinde, renglones })
      if (e.de.tipo === 'preparacion') s.prep.find((p) => p.id === e.de.id).rinde = e.rinde
      return receta(e.de)
    }),
    'guardar-preparacion': hace('recetas.guardar_preparacion', ({ id: cual, version, ...e }) => {
      if (cual === null) {
        if (s.prep.some((p) => p.nombre === e.nombre)) no(`Ya hay ${e.nombre}.`, 'RECETA_INVALIDA')
        s.prep.push({ id: id('x'), version: 1, ...e })
        return s.prep.at(-1)
      }
      const p = s.prep.find((x) => x.id === cual)
      if (p.version !== version) conflicto(p.nombre)
      const suya = s.recetas.get(`preparacion ${cual}`)
      if (suya) suya.rinde = e.rinde
      return Object.assign(p, e, { version: version + 1 })
    }),
  })
  return s
}
