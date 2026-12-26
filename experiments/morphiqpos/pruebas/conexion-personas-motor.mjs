// El equipo del negocio en el servidor de mentira (conexion-motor.mjs), con las reglas del de verdad que aquí importan: quién puede qué, el
// PIN de quien lo hace, un PIN que se contesta una sola vez, y a quien se da de baja se le cierra la sesión en todos los aparatos.

const MANDA = ['dueno', 'administrador', 'gerente']
const DIRECCION = ['dueno', 'administrador']
const DA = { dueno: ['dueno', 'administrador', 'gerente', 'cajero', 'mesero', 'cocina'], administrador: ['gerente', 'cajero', 'mesero', 'cocina'] }
const NOMBRES = { 'anadir-persona': 'persona.anadir', 'nombrar-persona': 'persona.nombrar', 'poner-puesto': 'persona.cambiar_puesto', 'dar-pin': 'persona.dar_pin', 'ver-pin': 'persona.ver_pin', 'baja-de-persona': 'persona.dar_de_baja', 'regresar-persona': 'persona.regresar', 'deshacer-persona': 'persona.deshacer' }
const no = (codigo, mensaje, datos) => ({ ok: false, error: { codigo, mensaje, ...(datos && { datos }) }, correlationId: 'x' })
const si = (datos, reintento = false) => ({ ok: true, datos, correlationId: 'x', reintento })
class Regla extends Error {
  constructor(regla, mensaje) {
    super(mensaje)
    this.regla = regla
  }
}

/** `aparatos`: donde hay sesiones que cerrar. */
export function conPersonas(srv, aparatos = []) {
  const e = (srv.equipo = {
    aparatos,
    gente: Object.values(srv.pines).map(({ id, quien, rol }) => ({ id, nombre: quien, puesto: rol, activa: true, ultima: new Date().toISOString() })),
    ultimo: null,
    serie: 0,
    /** Los PIN que se dieron, en orden. Son de esta prueba y de nadie más. */
    dados: [],
  })
  const suya = (id, fuera = false) => {
    const p = e.gente.find((x) => x.id === id)
    if (p && p.activa !== fuera) return p
    throw new Regla('ACCESO_NO_ENCONTRADO', fuera ? 'Esa persona ya está en el equipo.' : 'Esa persona ya no está en el equipo.')
  }
  const pinDe = (id) => Object.entries(srv.pines).find(([, p]) => p.id === id)?.[0]
  const cierra = (id) => e.aparatos.forEach((a) => a.sesion?.id === id && (a.sesion = null))
  const quitaPin = (id) => pinDe(id) && delete srv.pines[pinDe(id)]
  function ponPin(p, elegido) {
    if (elegido !== undefined) {
      if (new Set(elegido).size === 1) throw new Regla('PIN_QUE_SE_ADIVINA', 'Ése se adivina. Elige otro.')
      if (srv.pines[elegido] && srv.pines[elegido].id !== p.id) throw new Regla('PIN_REPETIDO', 'Ese PIN no se puede usar. Elige otro.')
    }
    const pin = elegido ?? String(7000 + ++e.serie)
    quitaPin(p.id)
    srv.pines[pin] = { id: p.id, quien: p.nombre, rol: p.puesto }
    e.dados.push(pin)
    return pin
  }
  const repetido = (nombre, menos) => {
    if (e.gente.some((p) => p.activa && p.id !== menos && p.nombre.toLowerCase() === nombre.toLowerCase())) throw new Regla('NOMBRE_DE_PERSONA_REPETIDO', 'Ya hay alguien con ese nombre. Ponle su apellido.')
  }
  const alcanza = (yo, p) => p.id === yo.id || DA[yo.rol].includes(p.puesto) || (yo.rol === 'dueno') || p.puesto === 'almacen'
  const puede = (yo, p, aSiMismo) => {
    if (p.id === yo.id && aSiMismo) throw new Regla('PUESTO_NO_OTORGABLE', aSiMismo)
    if (!alcanza(yo, p)) throw new Regla('PUESTO_NO_OTORGABLE', 'Con tu puesto no puedes cambiarle nada a esa persona.')
  }
  const conElSuyo = (pin, yo, siempre, ...puestos) => {
    if (pin === undefined && (siempre || puestos.some((p) => MANDA.includes(p)))) throw new Regla('PIN_DE_GERENCIA_REQUERIDO', 'Esto lleva tu PIN.')
    if (pin !== undefined && srv.pines[pin]?.id !== yo.id) throw new Regla('PIN_DE_GERENCIA_INVALIDO', 'Ese PIN no es el tuyo.')
  }
  const anota = (yo, deshace, conPin) => (e.ultimo = { cambio: String(++e.serie), de: yo.id, deshace: conPin ? null : deshace })
  const sale = (p) => {
    if (p.caja) throw new Regla('PERSONA_CON_CAJA_ABIERTA', `Primero hay que hacer el corte de su caja, ${p.caja}.`)
    p.activa = false
    quitaPin(p.id)
    cierra(p.id)
    return p.mesas ?? 0
  }
  const HACE = {
    'anadir-persona'(yo, { nombre, puesto }, { mio }) {
      if (!DA[yo.rol].includes(puesto)) throw new Regla('PUESTO_NO_OTORGABLE', 'Ese puesto no lo puedes dar.')
      conElSuyo(mio, yo, false, puesto)
      repetido(nombre)
      const p = { id: `p-${e.gente.length + 1}`, nombre, puesto, activa: true, ultima: null }
      e.gente.push(p)
      const pin = ponPin(p)
      anota(yo, () => sale(p), mio !== undefined)
      return { id: p.id, pin }
    },
    'nombrar-persona'(yo, { persona, nombre }) {
      const p = suya(persona)
      puede(yo, p)
      repetido(nombre, p.id)
      const antes = p.nombre
      const con = (n) => ((p.nombre = n), pinDe(p.id) && (srv.pines[pinDe(p.id)].quien = n), e.aparatos.forEach((a) => a.sesion?.id === p.id && (a.sesion = { ...a.sesion, quien: n })))
      con(nombre)
      anota(yo, () => con(antes))
      return null
    },
    'poner-puesto'(yo, { persona, puesto }, { mio }) {
      const p = suya(persona)
      puede(yo, p, 'Tu propio puesto no lo puedes cambiar.')
      if (!DA[yo.rol].includes(puesto)) throw new Regla('PUESTO_NO_OTORGABLE', 'Ese puesto no lo puedes dar.')
      conElSuyo(mio, yo, false, p.puesto, puesto)
      const antes = p.puesto
      const con = (n) => ((p.puesto = n), pinDe(p.id) && (srv.pines[pinDe(p.id)].rol = n), cierra(p.id))
      con(puesto)
      anota(yo, () => con(antes), mio !== undefined)
      return null
    },
    'dar-pin'(yo, { persona }, { mio, elegido }) {
      const p = suya(persona)
      puede(yo, p)
      conElSuyo(mio, yo, false, p.puesto)
      const pin = ponPin(p, elegido)
      if (p.id !== yo.id) cierra(p.id)
      anota(yo, null, true)
      return { id: p.id, pin }
    },
    'ver-pin'(yo, { persona }, { mio }) {
      const p = suya(persona)
      puede(yo, p)
      conElSuyo(mio, yo, true)
      return { id: p.id, pin: pinDe(p.id) }
    },
    'baja-de-persona'(yo, { persona }, { mio }) {
      const p = suya(persona)
      puede(yo, p, 'No te puedes dar de baja.')
      conElSuyo(mio, yo, false, p.puesto)
      const mesas = sale(p)
      anota(yo, () => ((p.activa = true), ponPin(p)), mio !== undefined)
      return { mesas }
    },
    'regresar-persona'(yo, { persona }, { mio }) {
      const p = suya(persona, true)
      puede(yo, p)
      conElSuyo(mio, yo, false, p.puesto)
      repetido(p.nombre)
      p.activa = true
      const pin = ponPin(p)
      anota(yo, () => sale(p), mio !== undefined)
      return { id: p.id, pin }
    },
    'deshacer-persona'(yo, { cambio }) {
      if (e.ultimo?.cambio !== cambio || e.ultimo.de !== yo.id || !e.ultimo.deshace) throw new Regla('CAMBIO_QUE_NO_SE_DESHACE', 'Ese cambio ya no se puede deshacer.')
      e.ultimo.deshace()
      e.ultimo = null
      return null
    },
  }
  const ver = (yo) => ({
    personas: e.gente.filter((p) => p.activa).map((p) => ({ id: p.id, nombre: p.nombre, puesto: p.puesto, conPin: pinDe(p.id) !== undefined, ultima: p.ultima, esYo: p.id === yo.id, seCambia: alcanza(yo, p) })),
    yaNoEstan: e.gente.filter((p) => !p.activa).map((p) => ({ id: p.id, nombre: p.nombre, puesto: p.puesto, seCambia: alcanza(yo, p) })),
    doy: DA[yo.rol],
    veoPin: true,
    seDeshace: e.ultimo?.de === yo.id && e.ultimo.deshace ? e.ultimo.cambio : null,
  })
  srv.mas = (ruta, cuerpo, { clave, id, rol }) => {
    if (ruta === 'intento' && Object.values(NOMBRES).includes(cuerpo.comando)) {
      const hecha = srv.hechas.get(cuerpo.clave)
      return si({ paso: hecha?.de === id })
    }
    const yo = { id, rol }
    if (ruta !== 'personas' && !(ruta in HACE)) return undefined
    if (!DIRECCION.includes(rol)) return no('SIN_PERMISO', 'Tu puesto no tiene permiso para hacer esto.')
    if (ruta === 'personas') return si(ver(yo))
    if (!clave) return no('IDEMPOTENCIA_REQUERIDA', 'Falta la clave.')
    // Como en el de verdad, los PIN se apartan de lo demás: no entran en la huella ni en lo que se guarda.
    const { pinDeGerencia: mio, pin: elegido, ...entrada } = cuerpo
    const huella = JSON.stringify(entrada)
    const previa = srv.hechas.get(clave)
    if (previa) return previa.huella === huella ? si(previa.datos, true) : no('IDEMPOTENCIA_CONFLICTO', 'Los datos cambiaron a medio camino.')
    try {
      const datos = HACE[ruta](yo, entrada, { mio, elegido })
      srv.hechas.set(clave, { huella, datos: datos && 'pin' in datos ? { ...datos, pin: null } : datos, de: id })
      return si(datos)
    } catch (x) {
      if (!x.regla) throw x
      return no('REGLA_DE_NEGOCIO', x.message, { regla: x.regla })
    }
  }
  return e
}
