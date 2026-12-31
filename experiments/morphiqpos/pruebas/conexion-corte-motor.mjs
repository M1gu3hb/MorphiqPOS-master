// La caja del servidor de mentira (conexion-motor.mjs): lo cobrado, lo que entra y sale, contar, firmar, reabrir, las propinas y
// los ajustes de Cajas. Sólo lo que hace falta para ver qué hace la pantalla cuando la red falla: las cuentas de verdad las lleva el
// motor, y contra él corren conexion-corte.integracion.ts y el guion del navegador.

export const regla = (cual, dice, datos) => Object.assign(new Error(dice), { regla: cual, datos })
const suma = (l, de) => l.reduce((t, x) => t + de(x), 0)
const GERENCIA = ['dueno', 'administrador', 'gerente']
const DIRECCION = ['dueno', 'administrador']
export const REGLAS = { retiroCentavos: 50_000, pagan: 'ambos', cancela: 'pin', cocina: 0, comision: null, sale: 'ambos', costos: false, aCiegas: false }
const COLORES = ['#2f7d74', '#f2743a', '#f0b23c', '#4a6cf0']

/** Le pone a `s` (servidorDeMentira) los temas del corte. `s.corte` es lo que guarda; `cobra` anota un cobro ya hecho. */
export function conCorte(s) {
  const c = {
    reglas: { ...REGLAS },
    fondo: null,
    /** Las cajas: `activa` y si ya se conoce. */
    lugares: s.nombres.map((nombre, i) => ({ lugar: i + 1, nombre, color: null, fondo: s.fijos[i], activa: true })),
    orden: s.nombres.map((_, i) => i + 1),
    cobros: [],
    movs: [],
    conteos: {},
    cerradas: [],
    pendientes: [],
    /** Las tarjetas: las que nadie ha dicho si pasaron, y las que alguien firmó que no. */
    enLaTerminal: [],
    noPasaron: [],
    /** Con qué billetes se cambió, y cuántos hay de cada uno (nulo: algo quedó sin anotar y no se sabe). */
    anotarBilletes: true,
    cambiados: [],
    hay: null,
    /** Lo que se ha anotado de cada uno, como lo dice el corte. Nulo: nada. */
    billetes: null,
    descartadas: 0,
  }
  s.corte = c
  let n = 0
  const nuevo = (que) => `${que}-${++n}`
  /** Quién es la persona que autoriza, si mandó PIN. */
  const autoriza = (pin, quien, roles, cual) => {
    if (pin === undefined) {
      if (roles.includes(quien.rol) && cual !== 'siempre') return
      throw regla('PIN_DE_GERENCIA_REQUERIDO', 'Lo autoriza gerencia con su PIN.')
    }
    if (!roles.includes(s.pines[pin]?.rol)) throw regla('PIN_DE_GERENCIA_INVALIDO', 'Ese PIN no sirve para esto.')
  }
  const abierta = (id) => {
    const a = s.abiertas.find((x) => x.id === id)
    if (!a) throw regla('CAJA_NO_ABIERTA', 'Esa caja ya se cerró.')
    return a
  }
  const deCaja = (id) => ({ cobros: c.cobros.filter((x) => x.caja === id), movs: c.movs.filter((x) => x.caja === id) })
  const esperado = (a) => {
    const { cobros, movs } = deCaja(a.id)
    return a.fondo + suma(cobros.filter((x) => x.metodo === 'efectivo'), (x) => x.venta + x.propina) + suma(movs, (m) => m.monto)
  }
  const debe = (id) => suma(c.cobros.filter((x) => x.caja === id), (x) => x.propina) + suma(c.movs.filter((x) => x.caja === id && x.tipo === 'propina_entregada'), (m) => m.monto)

  function enPantalla(a, rol) {
    const { cobros, movs } = deCaja(a.id)
    const conteo = c.conteos[a.id] ?? null
    const aCiegas = !a.cierre && c.reglas.aCiegas && !DIRECCION.includes(rol) && !conteo
    const formas = ['efectivo', 'tarjeta', 'transferencia'].flatMap((metodo) => {
      const suyos = cobros.filter((x) => x.metodo === metodo)
      const [venta, propina] = [suma(suyos, (x) => x.venta), suma(suyos, (x) => x.propina)]
      return suyos.length ? [{ metodo, cobros: suyos.length, ventaCentavos: venta, propinaCentavos: propina, totalCentavos: venta + propina, devueltoCentavos: 0 }] : []
    })
    const ef = formas.find((f) => f.metodo === 'efectivo')
    return {
      id: a.id,
      nombre: s.nombres[a.lugar - 1],
      abrio: a.quien,
      abiertaEn: a.en,
      esDeOtroDia: false,
      aCiegas,
      corte: aCiegas
        ? null
        : {
            formasDePago: formas,
            ventaCentavos: suma(formas, (f) => f.ventaCentavos),
            iva: [],
            propinaCentavos: suma(formas, (f) => f.propinaCentavos),
            personas: [],
            propinas: [],
            cuentasCobradas: cobros.length,
            cuentasCanceladas: 0,
            cajon: [{ concepto: 'fondo', montoCentavos: a.fondo }, ...(ef ? [{ concepto: 'ventas', montoCentavos: ef.ventaCentavos }, { concepto: 'propinas', montoCentavos: ef.propinaCentavos }] : []), ...movs.map((m) => ({ concepto: m.tipo, montoCentavos: m.monto }))],
            esperadoCentavos: esperado(a),
            billetes: c.billetes,
          },
      conteo,
      movimientos: movs.map((m) => ({ id: m.id, tipo: m.tipo, montoCentavos: m.monto, motivo: m.motivo, quien: m.quien, autorizo: m.autorizo ?? null, hora: m.hora, deshecho: movs.some((x) => x.deshace === m.id), deshaceId: m.deshace ?? null })),
      sacadoSinPinCentavos: -suma(movs.filter((m) => m.monto < 0 && !m.autorizo && !movs.some((x) => x.deshace === m.id)), (m) => m.monto),
      cuentas: cobros.map((x) => ({ id: x.cuenta, folio: x.folio, totalCentavos: x.venta, cancelada: false })),
      devueltos: [],
      propinaPorEntregarCentavos: debe(a.id),
      propinaPorEntregarDe: [],
      propinaPorApartarCentavos: Math.max(0, debe(a.id)),
      cancelaciones: [],
      cierre: a.cierre ?? null,
      corregidos: [],
    }
  }

  const deAntes = s.ver
  s.ver = (aparato, rol, cajaId) => {
    const deLaCaja = rol !== 'mesero'
    const suya = cajaId ? [...s.abiertas, ...c.cerradas].find((a) => a.id === cajaId) : s.abiertas.find((a) => a.aparato === aparato)
    const ultima = [...c.cerradas].reverse().find((a) => a.aparato === aparato)
    const ciego = c.reglas.aCiegas && !DIRECCION.includes(rol)
    const base = deAntes(aparato, rol)
    const de = (lugar) => c.lugares.find((l) => l.lugar === lugar)
    return {
      ...base,
      caja: deLaCaja && suya ? enPantalla(suya, rol) : null,
      abiertas: base.abiertas.map((a) => ({ ...a, nombre: de(a.lugar).nombre, vieneDe: s.abiertas.find((x) => x.id === a.id).vieneDe ?? null, fondoCentavos: ciego ? null : a.fondoCentavos })),
      libres: c.orden.map(de).filter((l) => l.activa && !s.abiertas.some((a) => a.lugar === l.lugar)).map((l) => ({ lugar: l.lugar, nombre: l.nombre, color: l.color, dejadoCentavos: l.dejado ?? null, delEquipoCentavos: 0, abreConCentavos: l.fondo ?? c.fondo })),
      orden: c.orden.filter((l) => de(l).activa),
      fondoFijoCentavos: c.fondo,
      reglas: deLaCaja ? c.reglas : null,
      ultimoCorte: ultima ? { cajaId: ultima.id, folio: ultima.cierre.folio, cerradaEn: ultima.cierre.cerradaEn, dejadoCentavos: ultima.cierre.fondoDeMananaCentavos, delEquipoCentavos: 0 } : null,
    }
  }

  const negocio = () => {
    const una = ({ lugar, nombre, color, fondo }) => ({ lugar, nombre, color, fondoFijoCentavos: fondo ?? null })
    const de = c.orden.map((l) => c.lugares.find((x) => x.lugar === l))
    return { cajas: de.filter((l) => l.activa).map((l) => ({ ...una(l), abierta: s.abiertas.some((a) => a.lugar === l.lugar) })), quitadas: c.lugares.filter((l) => !l.activa).map(una), tope: 4, fondoFijoCentavos: c.fondo, reglas: c.reglas }
  }
  const puesta = (lugar) => {
    const l = c.lugares.find((x) => x.lugar === lugar && x.activa)
    if (!l) throw regla('CONFIGURACION_CONFLICTO', 'Esa caja ya se quitó.')
    return l
  }
  const dir = { roles: DIRECCION }
  const deLaCaja = { roles: [...GERENCIA, 'cajero'] }
  const mueve = (a, quien, { tipo, monto, motivo, ...mas }) => void c.movs.push({ id: nuevo('mov'), caja: a.id, tipo, monto, motivo, quien: quien.quien, hora: new Date().toISOString(), ...mas })

  s.temas = {
    ...s.temas,
    caja: { hace: ({ cajaId }, quien, en) => s.ver(en, quien.rol, cajaId) },
    'corte-completo': { ...deLaCaja, hace: ({ cajaId }) => ({ pendientes: c.pendientes, cancelado: [], descuentos: [], seQuedan: [], noPasaron: c.noPasaron, enLaTerminal: c.cerradas.some((a) => a.id === cajaId) ? [] : c.enLaTerminal }) },
    'tarjeta-no-paso': {
      nombre: 'cuenta.tarjeta_no_paso',
      roles: [...GERENCIA, 'cajero', 'mesero'],
      hace({ cuentaId, referencia, montoCentavos }, quien) {
        const suya = c.enLaTerminal.find((x) => x.referencia === referencia)
        c.enLaTerminal = c.enLaTerminal.filter((x) => x !== suya)
        if (c.siQuedo?.includes(referencia)) throw regla('TRANSICION_INVALIDA', 'Ese cobro sí quedó en la cuenta.')
        c.noPasaron.push({ folio: null, mesa: null, ...suya, cuentaId, referencia, centavos: montoCentavos, hora: new Date().toISOString(), quien: quien.quien })
        return {}
      },
    },
    'cambiar-billetes': {
      nombre: 'caja.cambiar_billetes',
      ...deLaCaja,
      hace({ cajaId, billetes: { entran, salen } }, quien) {
        if (!c.anotarBilletes) throw Object.assign(new Error('Aquí no se anota con qué billetes se paga.'), { codigo: 'SIN_PERMISO' })
        const a = abierta(cajaId)
        const vale = (l) => suma(l, (x) => x.denominacionCentavos * x.piezas)
        if (entran.length + salen.length === 0) throw regla('IMPORTE_INVALIDO', 'Di qué billetes entran y cuáles salen.')
        if (vale(entran) !== vale(salen)) throw regla('IMPORTE_INVALIDO', 'Lo que entra y lo que sale no valen lo mismo.')
        // A quien cuenta a ciegas no se le contesta: probando números sabría cuánto hay.
        if (!enPantalla(a, quien.rol).aCiegas) {
          if (vale(salen) > esperado(a)) throw regla('IMPORTE_INVALIDO', 'En la caja no hay tanto dinero para dar.')
          const falta = c.hay && salen.find((x) => x.piezas > (c.hay[x.denominacionCentavos] ?? 0))
          if (falta) throw regla('IMPORTE_INVALIDO', 'En la caja no hay tantos de esos para dar.', { denominacionCentavos: String(falta.denominacionCentavos), hay: c.hay[falta.denominacionCentavos] ?? 0 })
        }
        c.cambiados.push({ caja: a.id, entran, salen, quien: quien.quien })
        for (const [lista, signo] of [[entran, 1], [salen, -1]]) for (const x of lista) if (c.hay) c.hay[x.denominacionCentavos] = (c.hay[x.denominacionCentavos] ?? 0) + signo * x.piezas
        return enPantalla(a, quien.rol)
      },
    },
    propinas: {
      ...deLaCaja,
      hace: ({ cajaId }) => {
        const de = c.cobros.filter((x) => x.caja === cajaId && x.propina > 0)
        const gente = [...new Set(de.filter((x) => x.atendio).map((x) => x.atendio))]
        const propinas = gente.map((quien) => {
          const suyas = de.filter((x) => x.atendio === quien)
          const dadas = c.movs.filter((m) => m.caja === cajaId && m.a === quien)
          const [toca, entregado] = [suma(suyas, (x) => x.propina), -suma(dadas, (m) => m.monto)]
          return { para: 'persona', persona: { id: quien, nombre: quien }, cuentas: suyas.length, tocaCentavos: toca, de: [], entregadoCentavos: entregado, faltaCentavos: toca - entregado, ultimaEntregaId: dadas.at(-1)?.id ?? null }
        })
        const sinDueno = de.filter((x) => !x.atendio)
        const juntas = suma(sinDueno, (x) => x.propina)
        if (juntas) propinas.push({ para: 'sin_asignar', persona: null, cuentas: sinDueno.length, tocaCentavos: juntas, de: [], entregadoCentavos: 0, faltaCentavos: juntas, ultimaEntregaId: null })
        return { propinas, sinAsignar: sinDueno.map((x) => ({ cuentaId: x.cuenta, folio: x.folio, mesa: '1', hora: x.hora, centavos: x.propina })) }
      },
    },
    dia: {
      ...deLaCaja,
      hace: () => ({ fecha: '2026-12-25', cerrado: s.abiertas.length === 0, cajas: [...c.cerradas, ...s.abiertas].map((a) => ({ cajaId: a.id, nombre: s.nombres[a.lugar - 1], folio: a.cierre?.folio ?? null, cerradaEn: a.cierre?.cerradaEn ?? null, ventaCentavos: a.cierre ? suma(deCaja(a.id).cobros, (x) => x.venta) : null, propinaCentavos: a.cierre ? suma(deCaja(a.id).cobros, (x) => x.propina) : null, diferenciaCentavos: a.cierre?.diferenciaCentavos ?? null, retiradoCentavos: a.cierre?.retiradoCentavos ?? null })), formasDePago: [], ventaCentavos: suma(c.cobros, (x) => x.venta), propinaCentavos: suma(c.cobros, (x) => x.propina), personas: c.personas ?? [], propinas: [], cuentasCobradas: c.cobros.length, cuentasCanceladas: 0, diferenciaCentavos: 0, retiradoCentavos: 0 }),
    },
    equipo: { hace: (_, quien) => ({ equipo: Object.values(s.pines).map((p) => ({ id: p.id, nombre: p.quien, eresTu: p.id === quien.id })) }) },
    'mover-caja': {
      nombre: 'caja.mover',
      ...deLaCaja,
      hace({ cajaId, tipo, montoCentavos, motivo, pinDeGerencia }, quien) {
        const a = abierta(cajaId)
        const sale = !['entrada_cambio', 'deposito'].includes(tipo)
        if (sale && montoCentavos > esperado(a)) throw regla('EFECTIVO_INSUFICIENTE', 'No hay tanto en el cajón.')
        const lleva = enPantalla(a, 'dueno').sacadoSinPinCentavos
        const pide = sale && !GERENCIA.includes(quien.rol) && (tipo === 'propina_entregada' || lleva + montoCentavos >= (c.reglas.retiroCentavos ?? Infinity))
        if (pide || pinDeGerencia !== undefined) autoriza(pinDeGerencia, quien, GERENCIA)
        mueve(a, quien, { tipo, monto: sale ? -montoCentavos : montoCentavos, motivo, autorizo: pinDeGerencia && s.pines[pinDeGerencia].quien })
        return {}
      },
    },
    'deshacer-movimiento': {
      nombre: 'caja.deshacer',
      ...deLaCaja,
      hace({ cajaId, movimientoId, pinDeGerencia }, quien) {
        const a = abierta(cajaId)
        const m = c.movs.find((x) => x.id === movimientoId)
        if (c.movs.some((x) => x.deshace === movimientoId)) throw regla('MOVIMIENTO_YA_DESHECHO', 'Ese movimiento ya se deshizo.')
        if (m.monto > 0) autoriza(pinDeGerencia, quien, GERENCIA)
        mueve(a, quien, { tipo: m.tipo, monto: -m.monto, motivo: `Se deshizo: ${m.motivo}`, deshace: m.id, a: m.a })
        return {}
      },
    },
    'contar-caja': {
      nombre: 'caja.contar',
      ...deLaCaja,
      hace({ cajaId, contadoCentavos }, quien) {
        const a = abierta(cajaId)
        const diferenciaCentavos = contadoCentavos - esperado(a)
        c.conteos[cajaId] ??= { contadoCentavos, diferenciaCentavos, hora: new Date().toISOString() }
        const m = c.movs.find((x) => x.caja === cajaId && Math.abs(x.monto) === Math.abs(diferenciaCentavos))
        return { caja: enPantalla(a, quien.rol), diferenciaCentavos, cuadra: Math.abs(diferenciaCentavos) < 50, pistas: diferenciaCentavos && m ? [{ tipo: 'movimiento', centavos: Math.abs(diferenciaCentavos), movimientoId: m.id, motivo: m.motivo, dosVeces: false }] : [] }
      },
    },
    'cerrar-caja': {
      nombre: 'caja.cerrar',
      ...deLaCaja,
      hace({ cajaId, contadoCentavos, fondoDeMananaCentavos, motivo }, quien) {
        const a = abierta(cajaId)
        const debia = esperado(a)
        if (Math.abs(contadoCentavos - debia) >= 50 && !motivo) throw regla('MOTIVO_REQUERIDO', 'Di por qué no cuadra.')
        const fondo = Math.min(fondoDeMananaCentavos, contadoCentavos)
        a.cierre = { folio: `C-${c.cerradas.length + 1}`, cerradaEn: new Date().toISOString(), cerro: quien.quien, esperadoCentavos: debia, contadoCentavos, diferenciaCentavos: contadoCentavos - debia, motivo: motivo ?? null, delEquipoCentavos: 0, fondoDeMananaCentavos: fondo, retiradoCentavos: contadoCentavos - fondo, faltaParaElFondoCentavos: null, piezas: [] }
        s.abiertas = s.abiertas.filter((x) => x !== a)
        c.cerradas.push(a)
        c.lugares.find((l) => l.lugar === a.lugar).dejado = fondo
        return { caja: enPantalla(a, quien.rol), aviso: null, faltaAlEquipoCentavos: 0, dia: null }
      },
    },
    'reabrir-caja': {
      nombre: 'caja.reabrir',
      ...deLaCaja,
      hace({ cajaId, pinDeGerencia }, quien) {
        autoriza(pinDeGerencia, quien, ['dueno'], 'siempre')
        const a = c.cerradas.find((x) => x.id === cajaId)
        if (!a) throw regla('CORTE_NO_ENCONTRADO', 'Ese corte ya se reabrió.')
        if (s.abiertas.some((x) => x.aparato === a.aparato)) throw regla('CAJA_YA_ABIERTA', 'Ya se abrió otra después.')
        c.cerradas = c.cerradas.filter((x) => x !== a)
        delete a.cierre
        delete c.conteos[cajaId]
        s.abiertas.push(a)
        return {}
      },
    },
    'traer-caja': {
      nombre: 'caja.traer',
      ...deLaCaja,
      hace({ cajaId, aparatoId, pinDeGerencia }, quien, en) {
        autoriza(pinDeGerencia, quien, GERENCIA)
        const a = abierta(cajaId)
        if (a.aparato !== aparatoId) throw regla('CAJA_EN_OTRO_APARATO', 'Alguien más la acaba de traer.')
        a.vieneDe = a.aparato
        a.aparato = en
        return {}
      },
    },
    'devolver-caja': {
      nombre: 'caja.devolver',
      ...deLaCaja,
      hace({ cajaId, pinDeGerencia }, quien) {
        autoriza(pinDeGerencia, quien, GERENCIA)
        const a = abierta(cajaId)
        a.aparato = a.vieneDe
        a.vieneDe = null
        return {}
      },
    },
    'entregar-propinas': {
      nombre: 'propinas.entregar',
      ...deLaCaja,
      hace({ cajaId, entregas, pinDeGerencia }, quien) {
        autoriza(pinDeGerencia, quien, GERENCIA)
        const a = abierta(cajaId)
        if (suma(entregas, (e) => e.centavos) > esperado(a)) throw regla('EFECTIVO_INSUFICIENTE', 'No hay tanto en el cajón.')
        for (const e of entregas) mueve(a, quien, { tipo: 'propina_entregada', monto: -e.centavos, motivo: `Propina de ${e.a}`, a: e.a })
        return {}
      },
    },
    'dar-propina': {
      nombre: 'propinas.dar',
      ...deLaCaja,
      hace({ cuentas, a, pinDeGerencia }, quien) {
        autoriza(pinDeGerencia, quien, GERENCIA)
        for (const x of c.cobros) if (cuentas.includes(x.cuenta)) x.atendio = a
        return {}
      },
    },
    'arreglar-terminal': { nombre: 'caja.arreglar_terminal', ...deLaCaja, hace: ({ intentoId }) => ((c.pendientes = c.pendientes.filter((p) => p.intentoId !== intentoId)), {}) },

    // ── Configuración → Cajas ──
    cajas: { ...dir, hace: negocio },
    'agregar-caja': {
      nombre: 'caja.agregar',
      ...dir,
      hace({ nombre, color, lugar }) {
        const libres = [1, 2, 3, 4].filter((l) => !c.lugares.some((x) => x.lugar === l && x.activa))
        const cual = lugar ?? libres.find((l) => !c.lugares.some((x) => x.lugar === l)) ?? libres[0]
        const vuelve = lugar !== undefined && c.lugares.find((x) => x.lugar === lugar)
        if (vuelve) vuelve.activa = true
        else c.lugares = [...c.lugares.filter((x) => x.lugar !== cual), { lugar: cual, nombre: nombre ?? `Caja ${cual}`, color: color ?? null, fondo: null, activa: true }]
        s.nombres[cual - 1] = c.lugares.find((x) => x.lugar === cual).nombre
        c.orden = [...c.orden.filter((l) => l !== cual), cual]
        return negocio()
      },
    },
    'cambiar-caja': {
      nombre: 'caja.cambiar',
      ...dir,
      hace({ lugar, nombre, color, fondoFijoCentavos }) {
        const l = puesta(lugar)
        if (nombre !== undefined) s.nombres[lugar - 1] = l.nombre = nombre
        if (color !== undefined) l.color = color
        if (fondoFijoCentavos !== undefined) l.fondo = fondoFijoCentavos
        return negocio()
      },
    },
    'ordenar-cajas': { nombre: 'caja.ordenar', ...dir, hace: ({ lugares }) => ((c.orden = [...lugares, ...c.orden.filter((l) => !lugares.includes(l))]), negocio()) },
    'quitar-caja': {
      nombre: 'caja.quitar',
      ...dir,
      hace({ lugar }) {
        const l = puesta(lugar)
        if (s.abiertas.some((a) => a.lugar === lugar)) throw regla('CAJA_YA_ABIERTA', `«${l.nombre}» está abierta. Haz su corte y después quítala.`)
        l.activa = false
        return negocio()
      },
    },
    'fijar-fondo': { nombre: 'caja.fijar_fondo', ...dir, hace: ({ fondoFijoCentavos }) => ((c.fondo = fondoFijoCentavos), { fondoFijoCentavos }) },
    'fijar-reglas-de-caja': {
      nombre: 'caja.fijar_reglas',
      ...dir,
      hace({ pinDeGerencia, ...cambia }, quien) {
        if (['retiroCentavos', 'pagan', 'cancela'].some((k) => k in cambia)) autoriza(pinDeGerencia, quien, DIRECCION, 'siempre')
        c.reglas = { ...c.reglas, ...cambia }
        return c.reglas
      },
    },
  }

  return {
    c,
    esperado: (id = s.abiertas[0].id) => esperado(s.abiertas.find((a) => a.id === id)),
    /** Un cobro, en centavos. */
    cobra(venta, { metodo = 'efectivo', propina = 0, atendio = 'm', caja = s.abiertas[0].id } = {}) {
      const cuenta = nuevo('cuenta')
      c.cobros.push({ cuenta, folio: `B-${n}`, caja, metodo, venta, propina, atendio, hora: new Date().toISOString() })
      return cuenta
    },
  }
}
