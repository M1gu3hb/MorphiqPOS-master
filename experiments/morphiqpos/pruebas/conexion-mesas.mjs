// Las mesas del servidor de mentira (conexion-motor.mjs): las reglas del de verdad que la pantalla tiene que respetar. Contra el
// de verdad las recorren packages/app/src/mesas/*.integracion.ts y el guion del navegador.

const DIRECCION = ['dueno', 'administrador', 'gerente']
const DEL_PISO = [...DIRECCION, 'cajero', 'mesero']

const niega = (regla, mensaje) => {
  throw Object.assign(new Error(mensaje), { regla })
}
export const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

/** Una mesa ya acomodada en el mapa nuevo. */
export const mesaEn = (n, zonaId, x, y, mas = {}) => ({
  ...{ id: uuid(n), numero: n, nombre: null, zonaId, capacidad: 4, forma: 'cuadrada', tamano: 'mediana', x: 0, y: 0 },
  acomodo: { x, y, ancho: 11, alto: 11, giro: 0, sillas: [1, 1, 1, 1], banco: false },
  ...{ estado: 'libre', personas: 0, ocupadaDesde: null, atiende: null, unidaA: null, cuentaId: null, consumoCentavos: 0, cuentaEnMesa: false, reserva: null, fuera: null },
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
    de: (n) => t.mesas.find((m) => m.numero === n),
  }
  srv.mesas = t
  const una = (id) => t.mesas.find((m) => m.id === id) ?? niega('NO_EXISTE', 'Esa mesa ya no existe.')
  const manda = (m) => (m.unidaA ? una(m.unidaA) : m)
  const conCuenta = (cuentaId) => t.mesas.find((m) => m.cuentaId === cuentaId) ?? niega('ORDEN_NO_EDITABLE', 'Esa cuenta ya se cerró.')
  const persona = (id) => Object.values(srv.pines).find((p) => p.id === id && p.rol !== 'cocina') ?? niega('ACCESO_NO_ENCONTRADO', 'Esa persona no puede atender mesas aquí.')
  const libre = (m) => (m.estado !== 'libre' || m.fuera || m.unidaA ? niega('MESA_NO_DISPONIBLE', `La mesa ${m.numero} no está libre.`) : m)
  const VACIA = { estado: 'libre', personas: 0, ocupadaDesde: null, atiende: null, unidaA: null, cuentaId: null, consumoCentavos: 0, cuentaEnMesa: false, llamada: null }
  const salon = () => structuredClone({ pisos: t.pisos, zonas: t.zonas, mesas: t.mesas })
  const comando = (nombre, hace, roles = DEL_PISO) => ({ nombre, roles, hace })
  const cambios = new Map()

  srv.temas = {
    mesas: { hace: salon },
    equipo: { hace: (_, yo) => ({ equipo: Object.values(srv.pines).filter((p) => p.rol !== 'cocina').map(({ id, quien, rol }) => ({ id, nombre: quien, rol, eresTu: id === yo.id })) }) },
    mapa: { roles: DIRECCION, hace: () => ({ ...salon(), version: `v${t.version}`, siguienteNumero: Math.max(0, ...t.mesas.map((m) => m.numero)) + 1 }) },
    'abrir-mesa': comando('mesa.abrir', ({ mesaId, personas, meseroId }, yo) => {
      const m = manda(una(mesaId))
      const quien = meseroId ? persona(meseroId) : yo
      if (m.cuentaId) niega('MESA_YA_ABIERTA', m.atiende === yo.quien ? `La mesa ${m.numero} ya está abierta a tu nombre.` : `La mesa ${m.numero} ya la abrió ${m.atiende}.`)
      libre({ ...m, unidaA: null })
      Object.assign(m, { estado: 'esperando_orden', personas, atiende: quien.quien, ocupadaDesde: new Date().toISOString(), cuentaId: uuid(5000 + ++t.serie), reserva: null })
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
    'reservar-mesa': comando('mesa.reservar', ({ mesaId, hora, nombre, personas }) => {
      const m = libre(una(mesaId))
      if (m.reserva) niega('MESA_NO_DISPONIBLE', `La mesa ${m.numero} ya está reservada.`)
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
    'atender-mesa': comando('mesa.atender', ({ mesaId, hasta }) => {
      const m = una(mesaId)
      if (m.llamada && m.llamada.hasta <= hasta) m.llamada = null
      return {}
    }),
    'guardar-mapa': comando(
      'mapa.guardar',
      ({ version, pisos: ps = [], zonas: zs = [], mesas: ms = [], quitar = {} }) => {
        if (version !== `v${t.version}`) niega('CONFIGURACION_CONFLICTO', 'Otra persona cambió el mapa mientras lo editabas. Míralo como quedó y vuelve a hacer tu cambio.')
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
  }
  return t
}
