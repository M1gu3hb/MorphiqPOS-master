import { alSubir, anulados, foto, loQueFalta, loQueSuma, mismoDia, porRegla, seCanceloUnaLlena } from './libro'
import { DE_FABRICA, premiosDe } from './programa'
import type { Como, Contexto, Cuenta, Estado, Hecho, LoQueVio, Movimiento, No, PorqueNo, Programa, Quien, R, Tarjeta } from './tipos'

// QUIEN CONTESTA EN LA DEMOSTRACIÓN: cada comando recibe cómo está todo y contesta cómo queda. Revisa lo mismo y en el mismo orden
// que el servidor (firmas/FI.ts). Es un ejemplo del comando, no el comando.

const MINUTO = 60_000
const DIA = 24 * 60 * MINUTO
export const TOPES = {
  /** Una cuenta pagada hace más de esto ya no suma. */
  cuentaVieja: 3 * DIA,
  /** Lo que se tiene una tarjeta en la mano después de leer su código. */
  lectura: 3 * MINUTO,
  deshacer: 5 * MINUTO,
  /** A mano: lo que puede la caja sola, y lo más que puede con gerencia. */
  mano: { visitas: { sola: 1, tope: 3 }, puntos: { sola: 50, tope: 500 }, porPersonaDia: 5 },
  canjesDia: 3,
  hechos: 200,
} as const
export const VACIO: Estado = { programa: DE_FABRICA, tarjetas: [], movimientos: [], cuentas: [], lecturas: [], hechos: [] }

export type Sale<T = Hecho> = Readonly<{ estado: Estado; r: R<T> }>
const no = (estado: Estado, porque: PorqueNo, dato?: No['dato']): Sale<never> => ({ estado, r: dato === undefined ? { ok: false, porque } : { ok: false, porque, dato } })

const DEL_PISO = ['duena', 'caja', 'mesero']
const esGerencia = (q?: Quien | null) => q?.rol === 'duena'
const manda = (c: Contexto) => esGerencia(c.quien) || esGerencia(c.autoriza)
const autorizo = (c: Contexto) => (!esGerencia(c.quien) && esGerencia(c.autoriza) ? { autorizo: c.autoriza!.id } : {})
export const puedeCanjear = (p: Programa, q: Quien) => esGerencia(q) || (p.canjea === 'piso' ? DEL_PISO.includes(q.rol) : p.canjea === 'caja' && q.rol === 'caja')
/** La tarjeta de alguien que trabaja aquí: nunca responde su dueño. Sólo la dueña, si no hay nadie más de gerencia, y con su PIN. */
function deAqui(t: Tarjeta, c: Contexto): PorqueNo | null {
  if (!t.empleado) return null
  const responde = c.autoriza ?? c.quien
  if (c.unica && esGerencia(responde) && t.empleado === responde.id) return c.autoriza ? null : 'pide-permiso'
  if (t.empleado === c.quien.id || t.empleado === c.autoriza?.id) return 'es-tuya'
  return manda(c) ? null : 'pide-permiso'
}
const viva = (e: Estado, id: string): Tarjeta | null => e.tarjetas.find((t) => t.id === id && !t.borrada) ?? null

/** Pone lo nuevo y lo recuerda para ese intento. */
function guarda(e: Estado, clave: string, nuevos: readonly Movimiento[], ahora: number, gano: Hecho['gano'] = []): Sale {
  const estado = { ...e, movimientos: [...e.movimientos, ...nuevos] }
  const r: Hecho = { ok: true, movimiento: nuevos[0].id, cuanto: nuevos[0].cuanto, saldo: foto(estado, nuevos[0].tarjeta, ahora).saldo, gano }
  return { estado: { ...estado, hechos: [...e.hechos, { clave, r }].slice(-TOPES.hechos) }, r }
}
const repetido = (e: Estado, clave: string): Sale | null => {
  const ya = e.hechos.find((h) => h.clave === clave)
  return ya ? { estado: e, r: ya.r } : null
}

// ─── Sumar ──────────────────────────────────────────────────────────────────
/** Lo que se escribe al subir: primero lo que venció, luego lo sumado, y lo que con eso se ganó. */
function sube(e: Estado, c: Contexto, tarjeta: string, base: Pick<Movimiento, 'que' | 'cuanto'> & Partial<Movimiento>) {
  const { programa: p } = e
  const f = foto(e, tarjeta, c.ahora)
  const comun = { tarjeta, cuando: c.ahora, de: p.como, quien: base.quien ?? c.quien.id }
  const vencio: Movimiento[] = []
  if (f.vence !== null && c.ahora >= f.vence) {
    const antes = e.movimientos.filter((m) => m.tarjeta === tarjeta && m.de === p.como).reduce((s, m) => s + m.cuanto, 0)
    const id = c.id()
    vencio.push({ ...comun, id, grupo: id, que: 'caduca', cuanto: 0 - antes, quien: 'sistema' })
  }
  const id = c.id()
  const { gana, llena } = alSubir(p, f, base.cuanto, !vencio.length && seCanceloUnaLlena(e.movimientos.filter((m) => m.tarjeta === tarjeta), p.como))
  const ganados = gana.map((premio): Movimiento => ({ ...comun, id: c.id(), grupo: id, que: 'gana', cuanto: 0, premio }))
  const lleno: Movimiento[] = llena ? [{ ...comun, id: c.id(), grupo: id, que: 'llena', cuanto: -llena, sobre: ganados.at(-1)!.id }] : []
  return { nuevos: [{ ...comun, ...base, id, grupo: id } as Movimiento, ...ganados, ...lleno], vencio, gana }
}
function escribe(e: Estado, clave: string, c: Contexto, tarjeta: string, base: Parameters<typeof sube>[3]): Sale {
  const { nuevos, vencio, gana } = sube(e, c, tarjeta, base)
  return guarda({ ...e, movimientos: [...e.movimientos, ...vencio] }, clave, nuevos, c.ahora, gana)
}
const suCuenta = (e: Estado, folio: string) => {
  const no = anulados(e.movimientos)
  return e.movimientos.find((m) => (m.que === 'visita' || m.que === 'puntos') && m.cuenta === folio && !no.has(m.id)) ?? null
}
/** Las que se pueden sumar: pagadas hace poco y sin tarjeta. La última, primero. */
export const cuentasLibres = (e: Estado, ahora: number): readonly Cuenta[] =>
  e.cuentas.filter((c) => ahora - c.cuando <= TOPES.cuentaVieja && c.consumo > (c.devuelto ?? 0) && !suCuenta(e, c.folio)).sort((a, b) => b.cuando - a.cuando)

/** Lo que detiene sumar esa cuenta a esa tarjeta. La pantalla lo pregunta antes para no ofrecer lo que no se puede. */
export function puedeSumar(e: Estado, { tarjeta, cuenta }: { tarjeta: string; cuenta: string }, c: Pick<Contexto, 'ahora' | 'quien'>): No | null {
  const no = (porque: PorqueNo, dato?: No['dato']): No => ({ ok: false, porque, ...(dato === undefined ? {} : { dato }) })
  if (!e.programa.encendido) return no('apagado')
  const t = viva(e, tarjeta)
  if (!t) return no('sin-tarjeta')
  if (t.empleado && t.empleado === c.quien.id) return no('es-tuya')
  const q = e.cuentas.find((x) => x.folio === cuenta)
  if (!q || q.consumo <= (q.devuelto ?? 0)) return no('sin-cuenta')
  if (suCuenta(e, cuenta)) return no('cuenta-usada')
  if (c.ahora - q.cuando > TOPES.cuentaVieja) return no('cuenta-vieja')
  const nulos = anulados(e.movimientos)
  const hoy = e.movimientos.filter((m) => m.tarjeta === tarjeta && (m.que === 'visita' || m.que === 'puntos') && !nulos.has(m.id) && mismoDia(m.cuando, c.ahora)).length
  if (hoy >= e.programa.topes.porDia) return no('tope-dia', e.programa.topes.porDia)
  const s = loQueSuma(e.programa, q)
  return s.cuanto > 0 ? null : no('no-llega', loQueFalta(e.programa, s.consumo))
}
type Suma = { tarjeta: string; cuenta: string; como: Como; intento: string }
function sumaCuenta(e: Estado, p: Suma, c: Contexto, clave: string): Sale {
  const mal = puedeSumar(e, p, c)
  if (mal) return { estado: e, r: mal }
  const { cuanto, consumo, regla } = loQueSuma(e.programa, e.cuentas.find((x) => x.folio === p.cuenta)!)
  return escribe(e, clave, c, p.tarjeta, { que: e.programa.como === 'puntos' ? 'puntos' : 'visita', cuanto, consumo, regla, cuenta: p.cuenta, como: p.como })
}
export function sumar(e: Estado, p: Suma, c: Contexto): Sale {
  if (!DEL_PISO.includes(c.quien.rol)) return no(e, 'sin-permiso')
  const clave = `sumar:${p.intento}`
  return repetido(e, clave) ?? sumaCuenta(e, p, c, clave)
}
/** Quien escanea el código de su ticket. No dice por qué no: sería una forma de preguntar por cuentas ajenas. */
export function sumarConTicket(e: Estado, p: { tarjeta: string; pase: string; intento: string }, c: Pick<Contexto, 'ahora' | 'id'>): Sale {
  const clave = `ticket:${p.intento}`
  const ya = repetido(e, clave)
  if (ya) return ya
  const q = p.pase ? e.cuentas.find((x) => x.pase === p.pase) : null
  if (!q) return no(e, 'ticket')
  const s = sumaCuenta(e, { ...p, cuenta: q.folio, como: 'ticket' }, { ...c, quien: { id: 'cliente', rol: 'caja' }, autoriza: null }, clave)
  return s.r.ok || s.r.porque === 'tope-dia' || s.r.porque === 'no-llega' ? s : no(e, 'ticket')
}

/** Sin cuenta: con motivo, con tope y con el nombre de quien lo hizo. */
export function aMano(e: Estado, p: { tarjeta: string; cuanto: number; motivo: string; intento: string }, c: Contexto): Sale {
  if (!DEL_PISO.includes(c.quien.rol)) return no(e, 'sin-permiso')
  const clave = `mano:${p.intento}`
  const ya = repetido(e, clave)
  if (ya) return ya
  if (!e.programa.encendido) return no(e, 'apagado')
  const t = viva(e, p.tarjeta)
  if (!t) return no(e, 'sin-tarjeta')
  if (t.empleado && (t.empleado === c.quien.id || t.empleado === c.autoriza?.id)) return no(e, 'es-tuya')
  if (!Number.isInteger(p.cuanto) || p.cuanto < 1) return no(e, 'datos')
  const motivo = p.motivo.trim().slice(0, 140)
  if (motivo.length < 4) return no(e, 'falta-motivo')
  const tope = TOPES.mano[e.programa.como]
  if (p.cuanto > tope.tope) return no(e, 'tope-mano', tope.tope)
  const hoy = e.movimientos.filter((m) => m.que === 'mano' && mismoDia(m.cuando, c.ahora))
  const sola = c.quien.rol === 'caja' && !t.empleado && p.cuanto <= tope.sola && !hoy.some((m) => m.tarjeta === p.tarjeta) && hoy.filter((m) => m.quien === c.quien.id).length < TOPES.mano.porPersonaDia
  if (!sola && !manda(c)) return no(e, 'pide-permiso')
  return escribe(e, clave, c, p.tarjeta, { que: 'mano', cuanto: p.cuanto, motivo, ...(sola ? {} : autorizo(c)) })
}

// ─── Canjear ────────────────────────────────────────────────────────────────
/**
 * `premio`: el que ya se ganó (su movimiento) o, en puntos, el de la lista. `vio`: el saldo y el precio que tenía la pantalla; si alguno
 * ya es otro, se detiene. Pide el código que cambia, leído por esa misma persona hace menos de tres minutos y sin gastar, o el PIN de
 * gerencia. Un código, un canje: para otro premio, otro código.
 */
export function canjear(e: Estado, p: { tarjeta: string; premio: string; lectura?: string; vio: LoQueVio; intento: string }, c: Contexto): Sale {
  if (!DEL_PISO.includes(c.quien.rol)) return no(e, 'sin-permiso')
  const clave = `canjear:${p.intento}`
  const ya = repetido(e, clave)
  if (ya) return ya
  const { programa } = e
  if (!programa.encendido) return no(e, 'apagado')
  const t = viva(e, p.tarjeta)
  if (!t) return no(e, 'sin-tarjeta')
  const suyo = deAqui(t, c)
  if (suyo) return no(e, suyo)
  const lectura = e.lecturas.find((l) => l.id === p.lectura && l.tarjeta === p.tarjeta && l.quien === c.quien.id && !l.fijo && !l.gastada && c.ahora < l.hasta)
  if (!manda(c) && !(lectura && puedeCanjear(programa, c.quien))) return no(e, 'pide-permiso')
  const f = foto(e, p.tarjeta, c.ahora)
  const nulos = anulados(e.movimientos)
  const comun = { que: 'canje' as const, tarjeta: p.tarjeta, cuando: c.ahora, de: programa.como, quien: c.quien.id, como: lectura ? ('codigo' as const) : ('telefono' as const), ...autorizo(c) }
  const pon = (m: Partial<Movimiento>) => {
    const id = c.id()
    const lecturas = e.lecturas.map((l) => (l === lectura ? { ...l, gastada: true as const } : l))
    return guarda({ ...e, lecturas }, clave, [{ ...comun, id, grupo: id, cuanto: 0, ...m }], c.ahora)
  }
  const deHoy = e.movimientos.filter((m) => m.que === 'canje' && m.tarjeta === p.tarjeta && !nulos.has(m.id) && mismoDia(m.cuando, c.ahora)).length
  const gana = e.movimientos.find((m) => m.que === 'gana' && m.id === p.premio && m.tarjeta === p.tarjeta && !nulos.has(m.id))
  if (gana) {
    const otro = e.movimientos.find((m) => m.que === 'canje' && m.sobre === gana.id && !nulos.has(m.id))
    if (otro) return no(e, 'ya-canjeado', otro.cuando)
    const g = f.ganados.find((x) => x.id === gana.id)
    if (!g) return no(e, 'sin-premio')
    return deHoy >= TOPES.canjesDia && !manda(c) ? no(e, 'pide-permiso') : pon({ sobre: g.id, premio: g.premio })
  }
  const premio = programa.como === 'puntos' ? premiosDe(programa).find((x) => x.id === p.premio) : undefined
  if (!premio) return no(e, 'sin-premio')
  if (premio.en !== p.vio.en) return no(e, 'otro-precio', premio.en)
  if (f.saldo !== p.vio.saldo) return no(e, 'cambio', f.saldo)
  if (f.saldo < premio.en) return no(e, 'no-alcanza', premio.en - f.saldo)
  return deHoy >= TOPES.canjesDia && !manda(c) ? no(e, 'pide-permiso') : pon({ cuanto: -premio.en, premio })
}

// ─── Regresar y deshacer ────────────────────────────────────────────────────
/** Lo contrario de un grupo. Lo ya canjeado no se quita: la visita que lo dio se queda debiendo. */
function alReves(e: Estado, m: Movimiento, que: 'regresa' | 'deshace', c: Contexto, mas: Partial<Movimiento> = {}): readonly Movimiento[] {
  const nulos = anulados(e.movimientos)
  const usado = (id?: string) => e.movimientos.some((x) => x.que === 'canje' && x.sobre === id && !nulos.has(x.id))
  const grupo = c.id()
  return e.movimientos
    .filter((x) => x.grupo === m.id && !nulos.has(x.id) && !(x.que === 'gana' && usado(x.id)) && !(x.que === 'llena' && usado(x.sobre)))
    .map((x, i): Movimiento => {
      // Si ya se regresó una parte, falta el resto.
      const parte = e.movimientos.filter((y) => y.sobre === x.id && y.consumo).reduce((s, y) => s + y.cuanto, 0)
      return { id: i ? c.id() : grupo, grupo, tarjeta: x.tarjeta, cuando: c.ahora, que, de: x.de, cuanto: 0 - x.cuanto - parte, quien: c.quien.id, sobre: x.id, ...(x.cuenta ? { cuenta: x.cuenta } : {}), ...mas }
    })
}
/** Se había devuelto, completa o tanto que ya no sumaba, y ya no: lo que regresó vuelve a su tarjeta. No lo que quitó el personal, ni una cuenta que se cobró de nuevo. */
function vuelve(e: Estado, hoy: Cuenta, c: Contexto): Estado {
  if ((hoy.devuelto ?? 0) >= hoy.consumo) return e
  const era = e.movimientos.slice(hoy.desde ?? 0).filter((x) => (x.que === 'visita' || x.que === 'puntos') && x.cuenta === hoy.folio).at(-1)
  const regreso = era && e.movimientos.find((x) => x.que === 'regresa' && x.sobre === era.id && !x.consumo)
  if (!era?.regla || !regreso || !viva(e, era.tarjeta)) return e
  const consumo = Math.floor(((hoy.consumo - (hoy.devuelto ?? 0)) * era.consumo!) / hoy.consumo)
  const cuanto = porRegla(era.regla, consumo)
  if (cuanto <= 0) return e
  return escribe(e, `vuelve:${regreso.id}`, c, era.tarjeta, { que: era.que, cuanto, consumo, regla: era.regla, cuenta: hoy.folio, ...(era.como && { como: era.como }) }).estado
}
/**
 * La cuenta se canceló (`queda: 0`) o se devolvió una parte: cuenta lo que queda hoy, aunque sea más que la vez anterior. Lo llama Ventas y
 * nunca la detiene: apagada, borrada o sin nada que regresar, contesta que sí. Repetirlo no hace nada.
 */
export function devolver(e: Estado, p: { cuenta: string; queda: number }, c: Contexto): Sale<{ ok: true }> {
  const q = e.cuentas.find((x) => x.folio === p.cuenta)
  if (!Number.isInteger(p.queda) || p.queda < 0) return no(e, 'datos')
  if (!q) return { estado: e, r: { ok: true } }
  const cuenta = { ...q, devuelto: Math.max(0, q.consumo - p.queda) }
  const estado = { ...e, cuentas: e.cuentas.map((x) => (x === q ? cuenta : x)) }
  const m = suCuenta(e, p.cuenta)
  if (!m) return { estado: vuelve(estado, cuenta, c), r: { ok: true } }
  const yaRegreso = e.movimientos.filter((x) => x.sobre === m.id && x.consumo).reduce((s, x) => s + x.cuanto, 0)
  // Con la regla del día en que se sumó, no con la de hoy.
  const consumo = Math.floor(((cuenta.consumo - cuenta.devuelto) * m.consumo!) / q.consumo)
  const toca = porRegla(m.regla!, consumo)
  if (toca === 0) return { estado: { ...estado, movimientos: [...e.movimientos, ...alReves(e, m, 'regresa', c)] }, r: { ok: true } }
  const quita = toca - (m.cuanto + yaRegreso)
  if (quita === 0) return { estado, r: { ok: true } }
  const id = c.id()
  return { estado: { ...estado, movimientos: [...e.movimientos, { id, grupo: id, tarjeta: m.tarjeta, cuando: c.ahora, que: 'regresa', de: m.de, cuanto: quita, consumo: Math.max(1, consumo), quien: c.quien.id, sobre: m.id, cuenta: p.cuenta }] }, r: { ok: true } }
}
export function deshacer(e: Estado, p: { movimiento: string; intento: string }, c: Contexto): Sale {
  const clave = `deshacer:${p.intento}`
  const ya = repetido(e, clave)
  if (ya) return ya
  const m = e.movimientos.find((x) => x.id === p.movimiento)
  if (!m || !['visita', 'puntos', 'mano', 'canje'].includes(m.que)) return no(e, 'datos')
  const nulos = anulados(e.movimientos)
  if (nulos.has(m.id)) return no(e, 'ya-deshecho')
  // Un canje, siempre con gerencia: lo que se dio ya se fue. Y el premio vuelve a la tarjeta: tampoco eso lo responde su dueño.
  const t = m.que === 'canje' ? viva(e, m.tarjeta) : null
  const suyo = t && deAqui(t, c)
  if (suyo) return no(e, suyo)
  const esSuyo = m.que !== 'canje' && m.quien === c.quien.id && c.ahora - m.cuando < TOPES.deshacer
  if (!esSuyo && !manda(c)) return no(e, 'pide-permiso')
  const suyos = e.movimientos.filter((x) => x.grupo === m.id && x.que === 'gana').map((x) => x.id)
  if (e.movimientos.some((x) => x.que === 'canje' && suyos.includes(x.sobre ?? '') && !nulos.has(x.id))) return no(e, 'premio-usado')
  return guarda(e, clave, alReves(e, m, 'deshace', c, autorizo(c)), c.ahora)
}

// ─── Cuentas y borrado ──────────────────────────────────────────────────────
/** Cobrar avisa que una cuenta ya se pagó. La misma dos veces es una; la que se canceló y se volvió a cobrar, cuenta como nueva. */
export function anotaCuenta(e: Estado, c: Cuenta): Estado {
  const antes = e.cuentas.find((x) => x.folio === c.folio)
  if (antes && antes.consumo > (antes.devuelto ?? 0)) return e
  return { ...e, cuentas: [...e.cuentas.filter((x) => x !== antes), antes ? { ...c, desde: e.movimientos.length } : c] }
}
/** Lo pidió su dueño. Se va quién era; los movimientos se quedan, sin nombre, porque cuadran las cuentas del negocio. */
export function borrar(e: Estado, p: { tarjeta: string }, c: Pick<Contexto, 'ahora'>): Sale<{ ok: true }> {
  if (!viva(e, p.tarjeta)) return no(e, 'sin-tarjeta')
  const tarjetas = e.tarjetas.map((t): Tarjeta => (t.id === p.tarjeta ? { id: t.id, llave: '', secreto: '', nombre: '', telefono: '', alta: t.alta, borrada: c.ahora } : t))
  return { estado: { ...e, tarjetas, lecturas: e.lecturas.filter((l) => l.tarjeta !== p.tarjeta) }, r: { ok: true } }
}
