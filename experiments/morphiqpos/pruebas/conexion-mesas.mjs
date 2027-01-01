// Las mesas del servidor de mentira (conexion-motor.mjs): las reglas del de verdad que la pantalla tiene que respetar. Contra el
// de verdad las recorren packages/app/src/mesas/*.integracion.ts y el guion del navegador.

const DIRECCION = ['dueno', 'administrador']
const GERENCIA = [...DIRECCION, 'gerente']
const DE_LA_CAJA = [...GERENCIA, 'cajero']
const DEL_PISO = [...DE_LA_CAJA, 'mesero']
const TODOS = [...DEL_PISO, 'cocina']

const niega = (regla, mensaje, datos) => {
  throw Object.assign(new Error(mensaje), { regla, datos })
}
export const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

/** Una mesa ya acomodada en el mapa nuevo. */
export const mesaEn = (n, zonaId, x, y, mas = {}) => ({
  ...{ id: uuid(n), numero: n, nombre: null, zonaId, capacidad: 4, forma: 'cuadrada', tamano: 'mediana', x: 0, y: 0 },
  acomodo: { x, y, ancho: 11, alto: 11, giro: 0, sillas: [1, 1, 1, 1], banco: false },
  ...{ estado: 'libre', personas: 0, ocupadaDesde: null, atiende: null, unidaA: null, cuentaId: null, consumoCentavos: 0, cuentaEnMesa: false, reserva: null, fuera: null, deFijo: null },
  ...mas,
})
export const SALA = uuid(901)
export const PISO = uuid(801)

/** Le pone mesas al servidor de mentira. Dos pisos no hacen falta: las reglas del mapa se prueban en mapa-del-motor.test.mjs. */
export function conMesas(srv, { mesas, zonas = [{ id: SALA, nombre: 'Sala', orden: 0, pisoId: PISO }], pisos = [{ id: PISO, nombre: 'Piso 1', orden: 0 }] } = {}) {
  const t = {
    pisos,
    zonas,
    mesas: mesas ?? [mesaEn(1, SALA, 15, 15), mesaEn(2, SALA, 35, 15), mesaEn(3, SALA, 55, 15), mesaEn(4, SALA, 75, 15)],
    version: 1,
    serie: 0,
    /** El mapa de siempre, y cuándo se marcó. */
    siempre: null,
    /** A qué horas abre hoy, como `mesas`. Nulo: no ha puesto su horario. */
    abre: null,
    /** La lista de espera, con los que ya no están: `estado` y en qué mesa quedaron. */
    espera: [],
    negocio: { nombre: 'Prueba', direccion: null, telefono: null, papel: { mensaje: '¡Gracias por tu visita!', anchoMm: 80 }, horario: null },
    de: (n) => t.mesas.find((m) => m.numero === n),
  }
  srv.mesas = t
  const una = (id) => t.mesas.find((m) => m.id === id) ?? niega('NO_EXISTE', 'Esa mesa ya no existe.')
  const manda = (m) => (m.unidaA ? una(m.unidaA) : m)
  const conCuenta = (cuentaId) => t.mesas.find((m) => m.cuentaId === cuentaId) ?? niega('ORDEN_NO_EDITABLE', 'Esa cuenta ya se cerró.')
  const persona = (id) => Object.values(srv.pines).find((p) => p.id === id && p.rol !== 'cocina') ?? niega('ACCESO_NO_ENCONTRADO', 'Esa persona no puede atender mesas aquí.')
  const seccionDe = (m) => t.zonas.find((z) => z.id === m.zonaId)
  const abierta = (m) => (seccionDe(m)?.cerrada ? niega('MESA_NO_DISPONIBLE', `«${seccionDe(m).nombre}» está cerrada.`, { estado: 'cerrada' }) : m)
  const libre = (m) => (m.estado !== 'libre' || m.fuera || m.unidaA ? niega('MESA_NO_DISPONIBLE', `La mesa ${m.numero} no está libre.`) : abierta(m))
  /** A nombre de quién queda si nadie lo dice: del mesero que la abre; la de la caja o la gerencia, de quien la tiene de fijo. */
  const aNombreDe = (m, yo) => (DE_LA_CAJA.includes(yo.rol) && m.deFijo ? persona(m.deFijo.id) : yo)
  const abrir = (m, personas, quien) => Object.assign(m, { estado: 'esperando_orden', personas, atiende: quien.quien, ocupadaDesde: new Date().toISOString(), cuentaId: uuid(5000 + ++t.serie), reserva: null })
  const laMisma = (version) => version === `v${t.version}` || niega('CONFIGURACION_CONFLICTO', 'Otra persona cambió el mapa mientras lo editabas. Míralo como quedó y vuelve a hacer tu cambio.')
  const minutos = (hora) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3)) + (hora < '05:00' ? 1440 : 0)
  const enMapa = ({ id, numero, nombre, zonaId, capacidad, forma, tamano, x, y, acomodo, deFijo }) => ({ id, numero, nombre, zonaId, capacidad, forma, tamano, x, y, acomodo, deFijo })
  const enLista = (id) => t.espera.find((g) => g.id === id) ?? niega('GRUPO_YA_NO_ESPERA', 'Ese grupo ya no está en la lista.')
  const sentados = (g) => g.estado === 'sentado' && una(g.mesaId).cuentaId === g.cuentaId
  const VACIA = { estado: 'libre', personas: 0, ocupadaDesde: null, atiende: null, unidaA: null, cuentaId: null, consumoCentavos: 0, cuentaEnMesa: false, llamada: null }
  const salon = () => structuredClone({ pisos: t.pisos, zonas: t.zonas, mesas: t.mesas, abre: t.abre })
  const comando = (nombre, hace, roles = DEL_PISO) => ({ nombre, roles, hace })
  const cambios = new Map()

  srv.temas = {
    mesas: { hace: salon },
    equipo: { hace: (_, yo) => ({ equipo: Object.values(srv.pines).filter((p) => p.rol !== 'cocina').map(({ id, quien, rol }) => ({ id, nombre: quien, rol, eresTu: id === yo.id })) }) },
    mapa: { roles: DIRECCION, hace: () => ({ ...salon(), version: `v${t.version}`, siguienteNumero: Math.max(0, ...t.mesas.map((m) => m.numero)) + 1, deSiempre: t.siempre?.cuando ?? null }) },
    'abrir-mesa': comando('mesa.abrir', ({ mesaId, personas, meseroId }, yo) => {
      const m = manda(una(mesaId))
      const quien = meseroId ? persona(meseroId) : aNombreDe(m, yo)
      if (m.cuentaId) niega('MESA_YA_ABIERTA', m.atiende === yo.quien ? `La mesa ${m.numero} ya está abierta a tu nombre.` : `La mesa ${m.numero} ya la abrió ${m.atiende}.`)
      // A quien la esperaba no le cierra su sección.
      libre({ ...m, unidaA: null, ...(m.reserva && { zonaId: null }) })
      abrir(m, personas, quien)
      return { cuentaId: m.cuentaId, mesaId: m.id }
    }),
    'liberar-mesa': comando('mesa.liberar', ({ mesaId }) => {
      const m = manda(una(mesaId))
      if (m.consumoCentavos) niega('MESA_NO_LIBERABLE', 'Ya pidieron: cobra o cancela la cuenta.')
      for (const x of t.mesas) if (x === m || x.unidaA === m.id) Object.assign(x, VACIA)
      return {}
    }),
    'cambiar-mesa': comando('mesa.cambiar', ({ cuentaId, mesaId, deshacer }) => {
      const de = conCuenta(cuentaId)
      const a = una(mesaId)
      if (deshacer) {
        if (cambios.get(cuentaId) !== a.id || a.estado !== 'limpieza') niega('MESA_NO_DISPONIBLE', 'Ya no se puede deshacer: la mesa cambió.')
      } else if (a.reserva) niega('MESA_NO_DISPONIBLE', `La mesa ${a.numero} está reservada.`)
      else libre(a)
      const { estado, personas, ocupadaDesde, atiende, consumoCentavos, cuentaEnMesa } = de
      Object.assign(a, { estado, personas, ocupadaDesde, atiende, consumoCentavos, cuentaEnMesa, cuentaId })
      Object.assign(de, VACIA, !deshacer && { estado: 'limpieza' })
      cambios.set(cuentaId, deshacer ? null : de.id)
      return {}
    }),
    'pasar-mesa': comando('mesa.pasar', ({ cuentaId, meseroId }) => ((conCuenta(cuentaId).atiende = persona(meseroId).quien), {})),
    'unir-mesas': comando('mesa.unir', ({ mesas: ids, juntarCuentas }) => {
      const [m, ...otras] = [...new Set(ids.map((id) => manda(una(id))))]
      if (!otras.length) niega('UNION_DE_MESAS_INVALIDA', 'Esas mesas ya están unidas.')
      // Como el de verdad: lo invitado no suma, pero también es algo pedido.
      if (!juntarCuentas && m.cuentaId && otras.some((x) => x.cuentaId && (x.consumoCentavos || x.conPedido))) niega('UNION_DE_MESAS_INVALIDA', 'Las dos ya tienen cuenta. Confirma si se juntan.')
      for (const x of otras) {
        if (!x.cuentaId) libre(x)
        m.personas += x.personas
        m.consumoCentavos += x.consumoCentavos
        m.cuentaId ??= x.cuentaId
        Object.assign(x, VACIA, { unidaA: m.id })
      }
      for (const x of otras) Object.assign(x, { estado: m.estado, atiende: m.atiende })
      return {}
    }),
    'separar-mesas': comando('mesa.separar', ({ mesaId }) => {
      const m = manda(una(mesaId))
      for (const x of t.mesas) if (x.unidaA === m.id) Object.assign(x, VACIA)
      return {}
    }),
    'reservar-mesa': comando('mesa.reservar', ({ mesaId, hora, nombre, personas, fueraDeHorario }) => {
      const m = libre(una(mesaId))
      if (m.reserva) niega('MESA_NO_DISPONIBLE', `La mesa ${m.numero} ya está reservada.`)
      if (!fueraDeHorario && t.abre && !t.abre.some(({ desde, hasta }) => desde <= minutos(hora) && minutos(hora) < hasta)) niega('MESA_NO_DISPONIBLE', `A las ${hora} el negocio está cerrado.`, { fueraDeHorario: true, hora })
      m.reserva = { id: uuid(7000 + ++t.serie), hora, nombre, personas }
      return {}
    }),
    'mover-reserva': comando('mesa.mover_reserva', ({ mesaId, reservaId, haciaId }) => {
      const de = una(mesaId)
      const a = libre(una(haciaId))
      if (de.reserva?.id !== reservaId) niega('RESERVA_NO_VIGENTE', 'Esa reserva ya cambió.')
      ;[a.reserva, de.reserva] = [de.reserva, null]
      return {}
    }),
    'cancelar-reserva': comando('mesa.cancelar_reserva', ({ mesaId, reservaId }) => {
      const m = una(mesaId)
      if (m.reserva?.id !== reservaId) niega('RESERVA_NO_VIGENTE', 'Esa reserva ya cambió.')
      m.reserva = null
      return {}
    }),
    'mesa-fuera': comando('mesa.sacar_de_servicio', ({ mesaId, motivo }) => {
      const m = una(mesaId)
      if (m.cuentaId) niega('MESA_NO_DISPONIBLE', `La mesa ${m.numero} tiene gente.`)
      m.fuera = motivo
      return {}
    }),
    'mesa-en-servicio': comando('mesa.regresar_a_servicio', ({ mesaId }) => (Object.assign(una(mesaId), VACIA, { fuera: null }), {})),
    'pedir-cuenta': comando('cuenta.pedir', ({ cuentaId, pedida = true }) => (Object.assign(conCuenta(cuentaId), { estado: pedida ? 'cuenta_solicitada' : 'ocupada', ...(!pedida && { cuentaEnMesa: false }) }), {})),
    'llevar-cuenta': comando('cuenta.llevar', ({ cuentaId }) => ((conCuenta(cuentaId).cuentaEnMesa = true), {})),
    'atender-mesa': comando('mesa.atender', ({ mesaId, hasta }, yo) => {
      const m = una(mesaId)
      if (m.llamada && m.llamada.hasta <= hasta) m.llamada = null
      // La que se abrió sola se queda con el mesero que fue; la que ya es de alguien no cambia.
      if (m.cuentaId && yo.rol === 'mesero') m.atiende ??= yo.quien
      return {}
    }),
    'guardar-mapa': comando(
      'mapa.guardar',
      ({ version, pisos: ps = [], zonas: zs = [], mesas: ms = [], quitar = {} }) => {
        laMisma(version)
        const deFijo = new Map(ms.filter((m) => m.deFijoId !== undefined).map((m) => [m.id, m.deFijoId && { id: persona(m.deFijoId).id, nombre: persona(m.deFijoId).quien }]))
        ms = ms.map(({ deFijoId: _, ...m }) => ({ ...m, ...(deFijo.has(m.id) && { deFijo: deFijo.get(m.id) }) }))
        for (const id of quitar.mesas ?? []) if (una(id).cuentaId) niega('MESA_YA_ABIERTA', `La mesa ${una(id).numero} tiene la cuenta abierta. Se quita cuando la cobres.`)
        const poner = (lista, cosas, nuevo = {}) => [...lista.map((x) => ({ ...x, ...cosas.find((y) => y.id === x.id) })), ...cosas.filter((y) => !lista.some((x) => x.id === y.id)).map((y) => ({ ...nuevo, ...y }))]
        const sin = (lista, ids = []) => lista.filter((x) => !ids.includes(x.id))
        const orden = (lista) => [...lista].sort((a, b) => a.orden - b.orden)
        t.pisos = orden(sin(poner(t.pisos, ps), quitar.pisos))
        t.zonas = orden(sin(poner(t.zonas, zs), quitar.zonas))
        t.mesas = sin(poner(t.mesas, ms, mesaEn(0, null, 0, 0)), quitar.mesas).sort((a, b) => a.numero - b.numero)
        if (new Set(t.mesas.map((m) => m.numero)).size !== t.mesas.length) niega('MESA_NO_DISPONIBLE', 'Ese número ya lo tiene otra mesa.')
        t.version++
        return { version: `v${t.version}` }
      },
      DIRECCION,
    ),
    'cerrar-seccion': comando(
      'mapa.cerrar_seccion',
      ({ zonaId, cerrada }) => {
        const z = t.zonas.find((x) => x.id === zonaId) ?? niega('ZONA_NO_ENCONTRADA', 'Una de esas secciones no es de este mapa.')
        z.cerrada = cerrada
        const suyas = cerrada ? t.mesas.filter((m) => m.zonaId === zonaId) : []
        return { cerrada, quedan: suyas.flatMap((m) => (!['libre', 'limpieza'].includes(m.estado) ? [{ mesaId: m.id, numero: m.numero, nombre: m.nombre, porque: 'gente', hora: null }] : m.reserva ? [{ mesaId: m.id, numero: m.numero, nombre: m.nombre, porque: 'reserva', hora: m.reserva.hora }] : [])) }
      },
      GERENCIA,
    ),
    'marcar-mapa-de-siempre': comando(
      'mapa.marcar_de_siempre',
      ({ version }) => {
        laMisma(version)
        const { pisos: ps, zonas: zs, mesas: ms } = salon()
        t.siempre = { cuando: new Date().toISOString(), pisos: ps, zonas: zs, mesas: ms.map(enMapa) }
        return { deSiempre: t.siempre.cuando }
      },
      DIRECCION,
    ),
    'volver-al-mapa-de-siempre': comando(
      'mapa.volver_al_de_siempre',
      ({ version }) => {
        if (!t.siempre) niega('CONFIGURACION_INVALIDA', 'Todavía no has dicho cuál es el mapa de siempre.')
        laMisma(version)
        const s = structuredClone(t.siempre)
        const enUso = t.mesas.find((m) => m.cuentaId && !s.mesas.some((x) => x.id === m.id))
        if (enUso) niega('MESA_YA_ABIERTA', `La mesa ${enUso.numero} tiene la cuenta abierta. En el mapa de siempre no está.`, { numero: enUso.numero })
        const cerradas = new Set(t.zonas.filter((z) => z.cerrada).map((z) => z.id))
        t.pisos = s.pisos
        t.zonas = s.zonas.map((z) => ({ ...z, cerrada: cerradas.has(z.id) }))
        t.mesas = s.mesas.map((m) => ({ ...mesaEn(m.numero, m.zonaId, 0, 0), ...t.mesas.find((x) => x.id === m.id), ...m }))
        t.version++
        return { version: `v${t.version}`, siguienteNumero: Math.max(0, ...t.mesas.map((m) => m.numero)) + 1 }
      },
      DIRECCION,
    ),
    'lista-de-espera': { roles: DEL_PISO, hace: () => ({ grupos: t.espera.filter((g) => g.estado === 'esperando').map(({ id, nombre, personas, llego }) => ({ id, nombre, personas, llego })), ahora: new Date().toISOString() }) },
    'anotar-en-espera': comando('espera.anotar', ({ nombre, personas }) => {
      const g = { id: uuid(8000 + ++t.serie), nombre, personas, llego: new Date().toISOString(), estado: 'esperando' }
      t.espera.push(g)
      return { id: g.id }
    }),
    'sentar-de-espera': comando('espera.sentar', ({ id, mesaId }, yo) => {
      const m = manda(una(mesaId))
      const g = enLista(id)
      if (g.estado === 'abandono') niega('GRUPO_YA_NO_ESPERA', 'Ese grupo ya no está en la lista.')
      if (g.estado === 'sentado') niega('GRUPO_YA_NO_ESPERA', 'A ese grupo ya lo sentaron.')
      if (m.cuentaId) niega('MESA_YA_ABIERTA', `La mesa ${m.numero} ya la abrió ${m.atiende}.`)
      if (m.reserva) niega('MESA_NO_DISPONIBLE', `La mesa ${m.numero} está reservada.`)
      abrir(libre(m), g.personas, aNombreDe(m, yo))
      Object.assign(g, { estado: 'sentado', mesaId: m.id, cuentaId: m.cuentaId })
      return { cuentaId: m.cuentaId, mesaId: m.id }
    }),
    'quitar-de-espera': comando('espera.quitar', ({ id, regresar = false }) => {
      const g = enLista(id)
      if (sentados(g)) niega('GRUPO_YA_NO_ESPERA', 'A ese grupo ya lo sentaron.')
      g.estado = regresar ? 'esperando' : 'abandono'
      return { id }
    }),
    'regresar-a-la-espera': comando('espera.regresar', ({ id }) => {
      const g = enLista(id)
      if (g.estado === 'abandono') niega('GRUPO_YA_NO_ESPERA', 'Ese grupo ya no está en la lista.')
      if (g.estado === 'sentado') {
        const m = t.mesas.find((x) => x.cuentaId === g.cuentaId) ?? niega('GRUPO_YA_NO_ESPERA', 'A ese grupo ya lo sentaron.')
        if (m.consumoCentavos || m.conPedido) niega('MESA_NO_LIBERABLE', `La mesa ${m.numero} tiene una cuenta por cobrar.`)
        t.mesas.filter((x) => x === m || x.unidaA === m.id).forEach((x) => Object.assign(x, VACIA))
      }
      g.estado = 'esperando'
      return { id }
    }),
    cuenta: { roles: DEL_PISO, hace: ({ cuentaId }) => ({ id: cuentaId, nombre: conCuenta(cuentaId).nombreDeCuenta ?? null }) },
    'nombrar-cuenta': comando('cuenta.nombrar', ({ cuentaId, nombre }) => {
      const m = t.mesas.find((x) => x.cuentaId === cuentaId) ?? niega('ORDEN_NO_EDITABLE', 'Esa cuenta ya se cobró o se canceló.')
      m.nombreDeCuenta = nombre?.trim() || null
      return { id: cuentaId, nombre: m.nombreDeCuenta }
    }),
    negocio: { roles: TODOS, hace: () => structuredClone(t.negocio) },
    'guardar-negocio': comando(
      'negocio.guardar',
      ({ papel = {}, metaDiaCentavos, ...lo }) => {
        const [NO, LARGO] = [/[\p{C}\p{Zl}\p{Zp}<>]/u, { nombre: 60, direccion: 90, telefono: 24, mensaje: 48 }]
        const todo = { ...lo, ...papel }
        if (!Object.keys(todo).length && metaDiaCentavos === undefined) niega('ENTRADA', 'No dice qué cambia.')
        for (const [k, v] of Object.entries(todo)) if (k === 'anchoMm' ? ![58, 80].includes(v) : !(k in LARGO) || v.trim().length > LARGO[k] || NO.test(v) || (k === 'nombre' && !v.trim())) niega('ENTRADA', `No se entiende ${k}.`)
        const texto = (v) => v.trim() || null
        t.negocio = {
          ...t.negocio,
          ...(lo.nombre !== undefined && { nombre: lo.nombre.trim() }),
          ...(lo.direccion !== undefined && { direccion: texto(lo.direccion) }),
          ...(lo.telefono !== undefined && { telefono: texto(lo.telefono) }),
          ...(metaDiaCentavos !== undefined && { metaDiaCentavos }),
          papel: { mensaje: papel.mensaje === undefined ? t.negocio.papel.mensaje : (texto(papel.mensaje) ?? '¡Gracias por tu visita!'), anchoMm: papel.anchoMm ?? t.negocio.papel.anchoMm },
        }
        return structuredClone(t.negocio)
      },
      DIRECCION,
    ),
  }
  return t
}
