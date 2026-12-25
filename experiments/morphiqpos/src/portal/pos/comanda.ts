import { faseDeComanda } from '~/data/cocina'
import { cartaViva, opcionesConRetiradas, platillo, resumenDe, unitarioDe, type Linea } from '~/data/menu'
import { agregarAparte, cambiarCantidad, editarLinea, enviarACocina, hayDinero, lineasDe, llegoComanda, marcarDespues, sacarComanda, servirComanda, sesion, tomarComanda } from '~/site/sesion'

import { cartaDelMenu, opcionesLimpias } from '../datos/carta'
import type { Aviso, DelMesero, Estado, LineaGuardada, Queda, Ronda } from '../datos/tipos'

// EL PEDIDO DE LOS TELÉFONOS EN LA COMANDA: cómo entra, qué queda de él después de que el mesero lo revisa, y en qué va.

/** Un renglón del teléfono que ya es un renglón de la comanda. Lo igual se junta: varios pueden ser el mismo. */
type Metida = { ronda: string; linea: string; de: string; cantidad: number; alergia: string; /** Como se escribió en la comanda. */ nota: string }
/** Lo que pidieron y ya no había: no entró. */
export type Falto = { linea: string; platillo: string; cantidad: number; de: string }
/** Lo que el punto de venta sabe de una cuenta que tiene teléfonos. */
export type Mesada = {
  /** Los pedidos que ya le llegaron, y los que ya están en la comanda. */
  vistas: Set<string>
  rondas: Set<string>
  /** Por renglón de la comanda. */
  de: Map<string, readonly Metida[]>
  /** Los que el mesero ya vio y dejó para después: siguen en su orden, pero ya no están por confirmar. */
  dejados: Set<string>
  /** Los renglones que no salieron porque ya no había. */
  acabo: Set<string>
  /** De ésos, los que el mesero todavía no le dice a la mesa. */
  faltaron: readonly Falto[]
  /** Cuántos renglones suyos ya salieron a la cocina. */
  salieron: number
  /** La hicimos llamar y nadie la ha atendido; `llaman`: porque la gente llamó. */
  sono: boolean
  llaman: boolean
  /** Cuándo pidieron la cuenta que ya se avisó. */
  cuenta: number
}
export const mesadaNueva = (): Mesada => ({ vistas: new Set(), rondas: new Set(), de: new Map(), dejados: new Set(), acabo: new Set(), faltaron: [], salieron: 0, sono: false, llaman: false, cuenta: 0 })
/** Juntaron dos mesas con teléfonos: lo que se sabía de una pasa a la otra. */
export function sumaMesada(a: Mesada, b: Mesada) {
  for (const k of ['vistas', 'rondas', 'dejados', 'acabo'] as const) b[k].forEach((x) => a[k].add(x))
  a.faltaron = [...a.faltaron, ...b.faltaron]
  a.salieron += b.salieron
  b.de.forEach((x, l) => a.de.set(l, [...(a.de.get(l) ?? []), ...x]))
}

const SIN_ALERGIA = /Alergia: [^.]*\.?\s*/g
const conAlergia = (alergias: readonly string[], nota: string) => {
  const suyas = [...new Set(alergias.filter(Boolean))].join(', ')
  return [suyas && `Alergia: ${suyas.replaceAll('.', ',')}`, nota].filter(Boolean).join('. ')
}
/** La nota sin esas alergias, si las dice tal cual. Si alguien escribió otra cosa, se queda completa. */
export function sinAlergia(nota: string, alergias: readonly string[]) {
  const dicha = conAlergia(alergias, '')
  if (!dicha) return nota
  if (nota === dicha) return ''
  return nota.startsWith(`${dicha}. `) ? nota.slice(dicha.length + 2) : nota
}
const notaDe = (l: LineaGuardada) => conAlergia([l.alergia ?? ''], l.nota ?? '')

/**
 * Cómo quedó cada renglón: lo que el mesero quitó se descuenta del último que lo pidió; lo que puso de más es suyo. `tiene`: las
 * piezas que el teléfono todavía trae. Lo que ya olvidó (se lo bajaron o se lo quitaron) y volvió a la comanda, lo puso el mesero.
 */
export function reparte(n: number, s: Mesada, tiene?: ReadonlyMap<string, number>) {
  const quedan = new Map<string, Queda>()
  const demas: DelMesero[] = []
  for (const l of lineasDe(sesion(), n)) {
    let resta = l.cantidad
    const precio = unitarioDe(l)
    for (const x of s.de.get(l.id) ?? []) {
      const cantidad = Math.min(resta, x.cantidad, tiene ? (tiene.get(x.linea) ?? 0) : x.cantidad)
      // Lo de la alergia es de una persona: a los demás teléfonos no se les enseña.
      const nota = (l.nota ?? '') === x.nota ? undefined : (l.nota ?? '').replace(SIN_ALERGIA, '').trim()
      if (cantidad) quedan.set(x.linea, { cantidad, opciones: l.opciones, precio, ...(nota !== undefined && { nota }) })
      resta -= cantidad
    }
    if (resta > 0) demas.push({ nombre: platillo(l.platillo).nombre, cantidad: resta, importe: precio * resta })
  }
  return { quedan, demas }
}

const VA: Record<Ronda['fase'], number> = { enviando: 0, recibido: 1, encurso: 2, listo: 3 }
/** En qué va un pedido, según las comandas en que salió. */
export function paradaDe(n: number, r: Ronda, s: Mesada): Aviso {
  const { cocina } = sesion()
  const suyas = lineasDe(sesion(), n).filter((l) => s.de.get(l.id)?.some((x) => x.ronda === r.id))
  const salieron = suyas.filter((l) => l.enviada)
  const comandaDe = (ronda?: string) => cocina.find((c) => c.id === ronda)
  const fases = salieron.map((l): Ronda['fase'] => {
    const c = comandaDe(l.ronda)
    const f = c ? faseDeComanda(c) : 'listo'
    return f === 'fallo' ? 'enviando' : f
  })
  const menor = fases.reduce<Ronda['fase']>((a, b) => (VA[b] < VA[a] ? b : a), 'listo')
  const hechas = salieron.filter((l) => {
    const c = comandaDe(l.ronda)
    return !c || c.salio || c.piezas.find((p) => p.id === `${c.id}-${l.id}`)?.hecha
  })
  return {
    que: 'parada',
    ronda: r.id,
    fase: !salieron.length ? 'enviando' : menor === 'listo' && salieron.length < suyas.length ? 'encurso' : menor,
    hechas: hechas.flatMap((l) => s.de.get(l.id)!.filter((x) => x.ronda === r.id).map((x) => x.linea)),
  }
}

/** Manda sólo esos renglones, aunque estuvieran para después: lo que el mesero tenga a medias se queda con él. */
export function manda(n: number, ids: readonly string[]) {
  const quedan = lineasDe(sesion(), n).filter((l) => !l.enviada)
  const van = quedan.filter((l) => ids.includes(l.id))
  // Si todo está para después, mandar lo manda todo: aquí no puede pasar.
  if (!van.length) return null
  van.filter((l) => l.despues).forEach((l) => marcarDespues(n, l.id, false))
  const otros = quedan.filter((l) => !l.despues && !van.includes(l))
  otros.forEach((l) => marcarDespues(n, l.id, true))
  const salio = enviarACocina(n)
  otros.forEach((l) => marcarDespues(n, l.id, false))
  return salio
}

/** Un pedido entra a la comanda. `false`: hay que confirmarlo. `confirmado`: el mesero ya lo vio y dijo que sale. */
export function mete(n: number, e: Estado, r: Ronda, s: Mesada, directo: boolean, confirmado = false): boolean {
  s.rondas.add(r.id)
  const carta = cartaDelMenu()
  const ids: string[] = []
  const alMomento = r.fase !== 'enviando' || confirmado || (directo && !r.sinAbrir)
  // Lo igual va en un renglón, si los dos esperan lo mismo y el mesero no lo ha cambiado.
  const junta = (l: Linea) => ids.includes(l.id) || (!alMomento && porVer(l, s) && !l.despues && l.cantidad === s.de.get(l.id)!.reduce((a, x) => a + x.cantidad, 0))
  let sola = true
  for (const l of e.lineas.filter((x) => x.ronda === r.id)) {
    const p = carta.find((x) => x.id === l.platillo)
    // Se acabó mientras venía: no entra, y el teléfono dice qué fue.
    if (!p || (p.agotado && r.fase === 'enviando')) {
      s.acabo.add(l.id)
      if (cartaViva().some((x) => x.id === l.platillo)) s.faltaron = [...s.faltaron, { linea: l.id, platillo: l.platillo, cantidad: l.cantidad, de: l.de }]
      continue
    }
    const nota = notaDe(l)
    const antes = lineasDe(sesion(), n)
    // Lo que ya había salido vuelve con lo que costaba; lo que apenas llega va a la carta de ahora.
    // Un extra que se quitó de la carta mientras lo pedían se queda: lo leen el mesero y cocina, y se cobra.
    const ofrecia = { ...p, grupos: p.grupos?.map((g) => ({ ...g, opciones: opcionesConRetiradas(g.id) })) }
    agregarAparte(n, p.id, opcionesLimpias(ofrecia, l.opciones), l.cantidad, nota || undefined, antes.filter(junta).map((x) => x.id), r.fase === 'enviando' ? undefined : l.precio)
    const suya = lineasDe(sesion(), n).find((x) => !antes.includes(x))!
    // El mesero estaba anotando uno igual y puede ser el mismo: que lo vea él.
    if (antes.some((x) => !x.enviada && !s.de.has(x.id) && x.platillo === p.id && resumenDe(x) === resumenDe(suya))) sola = false
    s.de.set(suya.id, [...(s.de.get(suya.id) ?? []), { ronda: r.id, linea: l.id, de: l.de, cantidad: l.cantidad, alergia: l.alergia ?? '', nota }])
    ids.push(suya.id)
  }
  if (!ids.length) return true
  if (r.fase === 'enviando') return alMomento && (confirmado || sola) && !!manda(n, ids)
  // El punto de venta se volvió a abrir y esto ya iba en camino: regresa a donde estaba.
  const c = manda(n, ids)
  if (!c) return false
  llegoComanda(c.id)
  if (r.fase !== 'recibido') tomarComanda(c.id)
  if (r.fase === 'listo') (sacarComanda(c.id), servirComanda(c.id))
  return true
}

/** Alguien escribió su alergia después de pedir: se pone en lo suyo que todavía no sale, sin borrar lo que el mesero anotó. */
export function ponAlergias(n: number, e: Estado, s: Mesada) {
  for (const l of lineasDe(sesion(), n)) {
    const van = s.de.get(l.id)
    if (l.enviada || !van) continue
    const ahora = van.map((x) => ({ ...x, alergia: e.lineas.find((y) => y.id === x.linea)?.alergia ?? '' }))
    if (ahora.every((x, k) => x.alergia === van[k].alergia)) continue
    const nota = conAlergia(ahora.map((x) => x.alergia), sinAlergia(l.nota ?? '', van.map((x) => x.alergia)))
    editarLinea(n, l.id, l.opciones, nota || undefined)
    s.de.set(l.id, ahora.map((x, k) => ({ ...x, nota: (l.nota ?? '') === van[k].nota ? nota : x.nota })))
  }
}

/** Un renglón de la mesa que su mesero todavía no decide. */
export const porVer = (l: Linea, s: Mesada) => !l.enviada && s.de.has(l.id) && !s.dejados.has(l.id)
export const faltaConfirmar = (n: number, s: Mesada) => lineasDe(sesion(), n).some((l) => porVer(l, s))

/** Ya salió lo demás: lo que el mesero puso para después está decidido, no es un pedido nuevo. */
export const deja = (n: number, s: Mesada) => lineasDe(sesion(), n).filter((l) => l.despues && porVer(l, s)).forEach((l) => s.dejados.add(l.id))

/**
 * Lo que se acabó estando ya en la comanda se quita: no se cobra, no regresa solo si vuelve a haber, y el teléfono lo dice. Sólo
 * se quita lo que pidió la mesa: lo que el mesero le sumó a ese renglón es suyo. Con dinero de por medio no se quita nada solo:
 * alguien pudo pagarlo ya. Se queda en la cuenta, a la vista (`SeAcaboYaCobrado`), y lo decide una persona.
 */
export function quitaAcabados(n: number, s: Mesada) {
  for (const l of lineasDe(sesion(), n).filter((x) => porVer(x, s) && platillo(x.platillo).agotado)) {
    if (hayDinero(sesion(), n)) {
      s.dejados.add(l.id)
      continue
    }
    const suyas = s.de.get(l.id)!
    suyas.forEach((x) => s.acabo.add(x.linea))
    s.de.delete(l.id)
    cambiarCantidad(n, l.id, l.cantidad - suyas.reduce((a, x) => a + x.cantidad, 0))
  }
}
