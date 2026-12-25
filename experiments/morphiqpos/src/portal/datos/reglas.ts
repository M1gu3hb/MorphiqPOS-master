import type { Categoria, Opciones } from '~/data/menu'

import { cambioEnLaCarta, faltaElegir, opcionesLimpias, precioDe } from './carta'
import { cuentaDe } from './cuenta'
import { inicialDe, TOPE } from './esquema'
import type { Ajustes, Aviso, Dice, Estado, Gesto, LineaGuardada, No, PersonaGuardada, Platillo, Ronda } from './tipos'

// LAS REGLAS DE LA MESA: cómo estaba + un gesto = cómo queda. No guardan ni dibujan nada, así que el día que conteste el
// servidor son las mismas. Quién hizo el gesto lo dice la puerta, y el precio lo dice la carta: nunca el teléfono.

export type Contexto = { ahora: number; carta: readonly Platillo[]; puede: Ajustes }
export type Paso = { estado: Estado; no: No | null }

export const mesaNueva = ({ n, ahora, visita, nombre = `Mesa ${n}`, sillas = 4, mesero = '', estado = 'abierta' as Estado['estado'] }: { n: number; ahora: number; visita: string; nombre?: string; sillas?: number; mesero?: string; estado?: Estado['estado'] }): Estado => ({
  v: 1, mesa: { n, nombre, sillas, mesero }, visita, estado, personas: [], lineas: [], rondas: [], llama: null, cuenta: null, delMesero: [], rebaja: 0, ivaAparte: 0, pagado: 0, dejan: null, intentos: [], toco: ahora,
})
/** Ya acabó, pagada o no: nada de lo que siga es de esta cuenta. */
export const termino = (e: Pick<Estado, 'estado'>) => e.estado === 'pagada' || e.estado === 'cerrada'

// ─── Quién se sienta ────────────────────────────────────────────────────────

/** Los colores, por orden de llegada: los seis de la carta. */
const COLORES: readonly Categoria[] = ['mar', 'brasa', 'postres', 'bebidas', 'entradas', 'tacos']
/** Las sillas, por orden de llegada: primero repartidas y luego los huecos. */
const SILLAS = [4, 0, 2, 3, 1, 5]

/** La siguiente persona de la mesa: su número, su silla y su color. */
function siguiente(e: Estado, id: string, ahora: number): PersonaGuardada {
  const k = e.personas.length
  const orden = [...SILLAS, ...Array.from({ length: e.mesa.sillas }, (_, i) => i)]
  const nombre = `Teléfono ${k + 1}`
  return {
    id, nombre, inicial: inicialDe(nombre), toco: ahora,
    cat: COLORES.find((c) => !e.personas.some((p) => p.cat === c)) ?? COLORES[k % COLORES.length],
    silla: orden.find((s) => s < e.mesa.sillas && !e.personas.some((p) => p.silla === s)) ?? -1,
  }
}
/** Un teléfono leyó el código: toma su silla y su color. Si ya era alguien de aquí, sigue siéndolo. */
export function entrar(e: Estado, id: string, ahora: number): Paso {
  if (e.personas.some((p) => p.id === id)) return { estado: mia(e, id, { toco: ahora }), no: null }
  if (termino(e)) return { estado: e, no: 'pagada' }
  if (e.personas.length >= TOPE.telefonos) return { estado: e, no: 'mesa-llena' }
  return { estado: { ...e, personas: [...e.personas, siguiente(e, id, ahora)], toco: ahora }, no: null }
}
/** Juntaron dos mesas: la gente de `b`, con su nombre y lo que llevaba, pasa a la cuenta `a`. */
export function junta(a: Estado, b: Estado, ahora: number): Estado {
  const con = b.personas.reduce((e, p) => {
    if (e.personas.some((x) => x.id === p.id)) return e
    const { toco: _, ...lugar } = siguiente(e, p.id, ahora)
    const suNombre = /^Teléfono \d+$/.test(p.nombre) ? {} : { nombre: p.nombre, inicial: p.inicial }
    return { ...e, personas: [...e.personas, { ...p, ...lugar, ...suNombre }] }
  }, a)
  return { ...con, lineas: [...a.lineas, ...b.lineas], rondas: [...a.rondas, ...b.rondas], llama: a.llama ?? b.llama, dice: { que: 'juntas', cuando: ahora }, toco: ahora }
}

// ─── Lo que hace la gente ───────────────────────────────────────────────────

const iguales = (a: Opciones, b: Opciones) => {
  const [x, y] = [a, b].map((o) => JSON.stringify(Object.entries(o).filter(([, v]) => v.length).sort()))
  return x === y
}
const mia = (e: Estado, quien: string, cambio: Partial<PersonaGuardada>) => ({ ...e, personas: e.personas.map((p) => (p.id === quien ? { ...p, ...cambio } : p)) })

function sumar(e: Estado, quien: string, g: Extract<Gesto, { que: 'sumar' }>, c: Contexto): Estado | No {
  const p = c.carta.find((x) => x.id === g.platillo)
  if (!p) return 'no-existe'
  if (p.agotado) return 'agotado'
  const opciones = opcionesLimpias(p, g.opciones)
  // Lo que se cobra por peso lo pide el mesero, que es quien lo pesa; y lo obligatorio va siempre elegido.
  if (p.peso || faltaElegir(p, opciones).length) return 'no-existe'
  const juntando = e.lineas.filter((l) => !l.ronda)
  const igual = juntando.find((l) => l.de === quien && l.platillo === p.id && (l.nota ?? '') === (g.nota ?? '') && iguales(l.opciones, opciones))
  if (igual ? igual.cantidad + g.cantidad > TOPE.cantidad : juntando.length >= TOPE.renglones || e.lineas.length >= TOPE.renglones * 4) return 'lleno'
  const nueva: LineaGuardada = { id: `l-${g.intento}`.slice(0, TOPE.id), de: quien, platillo: p.id, cantidad: g.cantidad, opciones, precio: precioDe(p, opciones), ...(g.nota && { nota: g.nota }) }
  return { ...e, dice: undefined, lineas: igual ? e.lineas.map((l) => (l === igual ? { ...l, cantidad: l.cantidad + g.cantidad } : l)) : [...e.lineas, nueva] }
}

/** Quita una pieza; la última se lleva el renglón. */
function quitar(e: Estado, quien: string, id: string): Estado | No {
  const l = e.lineas.find((x) => x.id === id)
  if (!l) return 'no-existe'
  if (l.de !== quien) return 'no-es-tuyo'
  if (l.ronda) return 'ya-salio'
  return { ...e, lineas: l.cantidad > 1 ? e.lineas.map((x) => (x === l ? { ...l, cantidad: l.cantidad - 1 } : x)) : e.lineas.filter((x) => x !== l) }
}

/** Sale lo de todos, al precio de ahora. Lo que se acabó, o ya se pide de otro modo, se queda a la vista. La alergia de cada quien va escrita en lo suyo. */
function pedir(e: Estado, g: Gesto, c: Contexto): Estado | No {
  const hay = (l: LineaGuardada) => !l.ronda && c.carta.find((p) => p.id === l.platillo && !p.agotado && !cambioEnLaCarta(p, l.opciones))
  if (!e.lineas.some((l) => !l.ronda)) return 'vacio'
  if (!e.lineas.some(hay)) return e.lineas.some((l) => !l.ronda && c.carta.some((p) => p.id === l.platillo && !p.agotado)) ? 'cambio' : 'agotado'
  if (e.rondas.length >= TOPE.renglones) return 'lleno'
  const id = `p-${g.intento}`.slice(0, TOPE.id)
  const lineas = e.lineas.map((l) => {
    const p = hay(l)
    if (!p) return l
    const alergia = e.personas.find((x) => x.id === l.de)?.alergia
    return { ...l, precio: precioDe(p, l.opciones), ronda: id, ...(alergia && { alergia }) }
  })
  return { ...e, lineas, cuenta: null, dice: undefined, rondas: [...e.rondas, { id, pidio: c.ahora, fase: 'enviando', hechas: [], ...(e.estado === 'sin-abrir' && { sinAbrir: true }) }] }
}

/** Lo mío que ya salió a la cocina sin mi alergia escrita. */
export const sinAlergia = (e: Estado, quien: string | null) => {
  const suya = e.personas.find((p) => p.id === quien)?.alergia
  return !!suya && e.lineas.some((l) => l.de === quien && l.alergia !== suya && e.rondas.some((r) => r.id === l.ronda && r.fase !== 'enviando'))
}
/** Va en lo que pida y en lo que el mesero todavía no manda. Si algo ya salió sin ella, la mesa llama: alguien tiene que ir. */
function alergica(e: Estado, quien: string, texto: string, c: Contexto): Estado {
  const alergia = texto || undefined
  const porMandar = (l: LineaGuardada) => l.de === quien && e.rondas.some((r) => r.id === l.ronda && r.fase === 'enviando')
  const con = { ...mia(e, quien, { alergia }), lineas: e.lineas.map((l) => (porMandar(l) ? { ...l, alergia } : l)) }
  return c.puede.llamar && !e.llama && sinAlergia(con, quien) ? { ...con, llama: { pidio: c.ahora } } : con
}

function calificar(e: Estado, quien: string, g: Extract<Gesto, { que: 'calificar' }>): Estado | No {
  if (e.estado !== 'pagada' || e.personas.find((p) => p.id === quien)?.nota) return 'no-se-puede'
  return mia(e, quien, { nota: g.nota, ...(g.comentario && { comentario: g.comentario }) })
}

function hace(e: Estado, quien: string, g: Gesto, c: Contexto): Estado | No {
  if (g.que === 'calificar') return calificar(e, quien, g)
  if (termino(e)) return 'pagada'
  switch (g.que) {
    case 'aqui':
      return e
    case 'nombre':
      return mia(e, quien, { nombre: g.nombre, inicial: inicialDe(g.nombre) })
    case 'llamar':
      return !c.puede.llamar ? 'no-se-puede' : g.si === !!e.llama ? e : { ...e, llama: g.si ? { pidio: c.ahora } : null }
    case 'cuenta':
      if (!c.puede.cuenta) return 'no-se-puede'
      if (!cuentaDe({ ...e, mesa: { abierta: e.estado === 'abierta' } }, quien, null, c.carta).renglones.length) return 'vacio'
      return { ...e, cuenta: { propina: c.puede.propina ? g.propina : null, pidio: c.ahora } }
  }
  if (!c.puede.pide) return 'no-se-puede'
  switch (g.que) {
    case 'sumar':
      return sumar(e, quien, g, c)
    case 'quitar':
      return quitar(e, quien, g.linea)
    case 'alergia':
      return alergica(e, quien, g.texto, c)
    case 'pedir':
      return pedir(e, g, c)
  }
}

/** Pidieron cuando la cuenta ya se cobraba: eso ni se cobró ni salió a cocina, y se les dice. */
function noEntro(e: Estado, cuales: (l: LineaGuardada) => boolean, ahora: number, tampoco: readonly string[] = []): Estado {
  const dichos = e.dice?.que === 'cobrada' ? (e.dice.platillos ?? []) : []
  const platillos = [...new Set([...dichos, ...e.lineas.filter(cuales).map((l) => l.platillo), ...tampoco])]
  return e.estado === 'pagada' && platillos.length ? { ...e, dice: { que: 'cobrada', platillos, cuando: ahora } } : e
}

/** El gesto de `quien` (lo dice la puerta). Repetido, ya quedó. */
export function aplica(antes: Estado, quien: string | null, g: Gesto, c: Contexto): Paso {
  const e = vence(antes, c.ahora)
  if (!c.puede.encendido) return { estado: e, no: 'no-se-puede' }
  if (e.intentos.includes(g.intento)) return { estado: e, no: null }
  if (!quien || !e.personas.some((p) => p.id === quien)) return { estado: e, no: termino(e) ? 'pagada' : 'mesa-llena' }
  const r = hace(e, quien, g, c)
  return typeof r === 'string' ? { estado: r === 'pagada' && (g.que === 'pedir' || g.que === 'sumar') ? noEntro(e, (l) => !l.ronda, c.ahora, g.que === 'sumar' ? [g.platillo] : []) : e, no: r } : { estado: { ...mia(r, quien, { toco: c.ahora }), intentos: [...e.intentos, g.intento].slice(-TOPE.intentos), toco: c.ahora }, no: null }
}

// ─── Lo que dice el punto de venta ──────────────────────────────────────────

const VA: Record<Ronda['fase'], number> = { enviando: 0, recibido: 1, encurso: 2, listo: 3 }

function parada(e: Estado, a: Extract<Aviso, { que: 'parada' }>): Estado {
  const r = e.rondas.find((x) => x.id === a.ronda)
  if (!r || VA[a.fase] < VA[r.fase]) return e
  const suyas = e.lineas.filter((l) => l.ronda === r.id).map((l) => l.id)
  const hechas = a.fase === 'listo' ? suyas : suyas.filter((id) => a.hechas.includes(id))
  if (a.fase === r.fase && hechas.join() === r.hechas.join()) return e
  return { ...e, rondas: e.rondas.map((x) => (x === r ? { ...r, fase: a.fase, hechas } : x)) }
}

function quedan(e: Estado, a: Extract<Aviso, { que: 'quedan' }>, ahora: number): Estado {
  if (!e.rondas.some((r) => r.id === a.ronda)) return e
  const [acabo, precios] = [new Set<string>(), new Set<string>()]
  let [cambio, corrigio] = [false, false]
  const lineas = e.lineas.flatMap((l) => {
    if (l.ronda !== a.ronda) return [l]
    const q = a.lineas[l.id]
    const cantidad = Math.min(l.cantidad, Math.max(0, q?.cantidad ?? 0))
    if (!q || !cantidad) {
      cambio = true
      if (a.acabo?.includes(l.id)) acabo.add(l.platillo)
      else corrigio = true
      return []
    }
    const toco = cantidad !== l.cantidad || !iguales(q.opciones, l.opciones) || (q.nota !== undefined && q.nota !== (l.nota ?? ''))
    if (!toco && q.precio === l.precio) return [l]
    cambio = true
    corrigio ||= toco
    if (!toco) precios.add(l.platillo)
    return [{ ...l, cantidad, precio: q.precio, ...(toco && { opciones: q.opciones, ...(q.nota !== undefined && { nota: q.nota || undefined }) }) }]
  })
  if (!cambio) return e
  const vacia = !lineas.some((l) => l.ronda === a.ronda)
  const que = acabo.size ? 'acabo' : vacia ? 'vacio' : corrigio ? 'cambio' : 'precio'
  const platillos = que === 'acabo' ? [...acabo] : que === 'precio' ? [...precios] : undefined
  const dice: Dice = { que, cuando: ahora, ...(platillos && { platillos }) }
  return { ...e, lineas, dice, ...(vacia && { rondas: e.rondas.filter((r) => r.id !== a.ronda) }) }
}

const yaLlego = <T extends { llego?: true } | null>(x: T, si: boolean): T => (x && si && !x.llego ? { ...x, llego: true } : x)

/** Devuelve el mismo estado si no cambió nada: así dos ventanas no se avisan sin parar. */
export function avisa(e: Estado, a: Aviso, ahora: number): Estado {
  switch (a.que) {
    case 'mesa': {
      // La que acabó, acabó: si la mesa se vuelve a usar es otra cuenta (`codigos.ts`).
      if (termino(e)) return e
      const mesa = { n: a.n ?? e.mesa.n, nombre: a.nombre ?? e.mesa.nombre, sillas: a.sillas ?? e.mesa.sillas, mesero: a.mesero ?? e.mesa.mesero }
      if (a.estado === e.estado && JSON.stringify(mesa) === JSON.stringify(e.mesa)) return e
      const seFueron = mesa.n !== e.mesa.n && e.estado === 'abierta'
      const queda: Estado = { ...e, mesa, estado: a.estado, ...(termino(a) && { llama: null }), ...(seFueron && { dice: { que: 'mudada', cuando: ahora } }), toco: ahora }
      // El punto de venta nunca lo tuvo: lo mandaron en el momento en que se cerraba la cuenta.
      const enElAire = e.rondas.filter((r) => r.fase === 'enviando' && !r.llego).map((r) => r.id)
      return noEntro(queda, (l) => !!l.ronda && enElAire.includes(l.ronda), ahora)
    }
    case 'llego': {
      const rondas = e.rondas.map((r) => yaLlego(r, a.rondas.includes(r.id)))
      const [llama, cuenta] = [yaLlego(e.llama, a.llama), yaLlego(e.cuenta, a.cuenta)]
      return llama === e.llama && cuenta === e.cuenta && rondas.every((r, k) => r === e.rondas[k]) ? e : { ...e, llama, cuenta, rondas }
    }
    case 'parada':
      return parada(e, a)
    case 'quedan':
      return quedan(e, a, ahora)
    case 'atendida':
      return e.llama ? { ...e, llama: null } : e
    case 'cuenta':
      return JSON.stringify([a.delMesero, a.rebaja, a.ivaAparte, a.pagado, a.dejan]) === JSON.stringify([e.delMesero, e.rebaja, e.ivaAparte, e.pagado, e.dejan]) ? e : { ...e, delMesero: a.delMesero, rebaja: a.rebaja, ivaAparte: a.ivaAparte, pagado: a.pagado, dejan: a.dejan }
  }
}

// ─── El tiempo ──────────────────────────────────────────────────────────────

/**
 * En una mesa sin abrir sólo está quien la tocó hace poco. Quien dejó de tocar ya no está, aunque su página siga abierta, y se va
 * con lo suyo, pedido o no: si no, lo verían los siguientes, y él a ellos. Lo pedido que nadie confirmó a tiempo también se borra.
 */
export function vence(e: Estado, ahora: number): Estado {
  if (e.estado !== 'sin-abrir') return e
  const paso = (cuando: number) => ahora - cuando > TOPE.sinConfirmar
  const personas = e.personas.filter((p) => !paso(p.toco))
  const tarde = e.rondas.filter((r) => r.fase === 'enviando' && paso(r.pidio)).map((r) => r.id)
  if (personas.length === e.personas.length && !tarde.length) return e
  if (!personas.length) return { ...e, personas, lineas: [], rondas: [], llama: null, cuenta: null, delMesero: [], rebaja: 0, pagado: 0, dejan: null, dice: undefined }
  const lineas = e.lineas.filter((l) => personas.some((p) => p.id === l.de) && !(l.ronda && tarde.includes(l.ronda)))
  const rondas = e.rondas.filter((r) => !tarde.includes(r.id) && lineas.some((l) => l.ronda === r.id))
  return { ...e, personas, lineas, rondas, ...(tarde.length && { dice: { que: 'sin-confirmar', cuando: ahora } }) }
}
/** Todos los que estaban dejaron de tocar. La que nadie ha estrenado no cuenta. */
const seFueron = (e: Estado, ahora: number) => e.personas.length > 0 && !vence(e, ahora).personas.length
/** Algo salió de aquí hace rato y nadie lo ha recibido. */
export const tarda = (e: Estado, ahora: number) => [e.llama, e.cuenta, ...e.rondas.filter((r) => r.fase === 'enviando')].some((x) => x && !x.llego && ahora - x.pidio > TOPE.tarda)
const DURAN: readonly Dice['que'][] = ['vacio', 'sin-confirmar', 'cobrada']
/** Lo que hay que decir todavía. Que se quedaron sin pedido se queda dicho hasta que pidan otra vez. */
export const loDicho = (e: Estado, ahora: number): Dice | null => (e.dice && (DURAN.includes(e.dice.que) || ahora - e.dice.cuando < TOPE.dicho) ? e.dice : null)

/**
 * La cuenta que ya nadie usa: el siguiente que lea el código estrena otra. Con el punto de venta abierto, él dice cuándo acaba
 * una; sólo se vence la mesa que nadie abrió. Sin él, la demostración empieza de nuevo sola.
 */
export function caduco(e: Estado, ahora: number, hayPos: boolean): boolean {
  if (seFueron(e, ahora)) return true
  if (hayPos) return e.estado === 'sin-abrir' && ahora - e.toco > TOPE.caduca
  return ahora - e.toco > (termino(e) ? TOPE.gracia : TOPE.caduca)
}
