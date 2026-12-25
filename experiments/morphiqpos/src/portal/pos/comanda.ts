import { faseDeComanda } from '~/data/cocina'
import { opcionesConRetiradas, platillo, unitarioDe } from '~/data/menu'
import { agregar, editarLinea, enviarACocina, lineasDe, llegoComanda, marcarDespues, sacarComanda, servirComanda, sesion, tomarComanda } from '~/site/sesion'

import { cartaDelMenu, opcionesLimpias } from '../datos/carta'
import type { Aviso, DelMesero, Estado, LineaGuardada, Queda, Ronda } from '../datos/tipos'

// EL PEDIDO DE LOS TELÉFONOS EN LA COMANDA: cómo entra, qué queda de él después de que el mesero lo revisa, y en qué va.

/** Un renglón del teléfono que ya es un renglón de la comanda. Lo igual se junta: varios pueden ser el mismo. */
type Metida = { ronda: string; linea: string; de: string; cantidad: number; alergia: string; /** Como se escribió en la comanda. */ nota: string }
/** Lo que el punto de venta sabe de una cuenta que tiene teléfonos. */
export type Mesada = {
  /** Los pedidos que ya le llegaron, y los que ya están en la comanda. */
  vistas: Set<string>
  rondas: Set<string>
  /** Por renglón de la comanda. */
  de: Map<string, readonly Metida[]>
  /** Los renglones que no entraron porque ya no había. */
  acabo: Set<string>
  /** La hicimos llamar y nadie la ha atendido; `llaman`: porque la gente llamó. */
  sono: boolean
  llaman: boolean
  /** Cuándo pidieron la cuenta que ya se avisó. */
  cuenta: number
}
export const mesadaNueva = (): Mesada => ({ vistas: new Set(), rondas: new Set(), de: new Map(), acabo: new Set(), sono: false, llaman: false, cuenta: 0 })
/** Juntaron dos mesas con teléfonos: lo que se sabía de una pasa a la otra. */
export function sumaMesada(a: Mesada, b: Mesada) {
  for (const k of ['vistas', 'rondas', 'acabo'] as const) b[k].forEach((x) => a[k].add(x))
  b.de.forEach((x, l) => a.de.set(l, [...(a.de.get(l) ?? []), ...x]))
}

const SIN_ALERGIA = /Alergia: [^.]*\.?\s*/g
const conAlergia = (alergias: readonly string[], nota: string) => {
  const suyas = [...new Set(alergias.filter(Boolean))].join(', ')
  return [suyas && `Alergia: ${suyas.replaceAll('.', ',')}`, nota].filter(Boolean).join('. ')
}
const notaDe = (l: LineaGuardada) => conAlergia([l.alergia ?? ''], l.nota ?? '')

/** Cómo quedó cada renglón: lo que el mesero quitó se descuenta del último que lo pidió; lo que puso de más es suyo. */
export function reparte(n: number, s: Mesada) {
  const quedan = new Map<string, Queda>()
  const demas: DelMesero[] = []
  for (const l of lineasDe(sesion(), n)) {
    let resta = l.cantidad
    const precio = unitarioDe(l)
    for (const x of s.de.get(l.id) ?? []) {
      const cantidad = Math.min(resta, x.cantidad)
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

/** Manda sólo esos renglones: lo que el mesero tenga a medias se queda con él. */
function manda(n: number, ids: readonly string[]) {
  const otros = lineasDe(sesion(), n).filter((l) => !l.enviada && !l.despues && !ids.includes(l.id))
  otros.forEach((l) => marcarDespues(n, l.id, true))
  const salio = enviarACocina(n)
  otros.forEach((l) => marcarDespues(n, l.id, false))
  return salio
}

/** Un pedido entra a la comanda. `false`: hay que confirmarlo. */
export function mete(n: number, e: Estado, r: Ronda, s: Mesada, directo: boolean): boolean {
  s.rondas.add(r.id)
  const carta = cartaDelMenu()
  const ids: string[] = []
  let sola = true
  for (const l of e.lineas.filter((x) => x.ronda === r.id)) {
    const p = carta.find((x) => x.id === l.platillo)
    // Se acabó mientras venía: no entra, y el teléfono dice qué fue.
    if (!p || (p.agotado && r.fase === 'enviando')) {
      s.acabo.add(l.id)
      continue
    }
    const nota = notaDe(l)
    const antes = lineasDe(sesion(), n)
    // Lo que ya había salido vuelve con lo que costaba; lo que apenas llega va a la carta de ahora.
    // Un extra que se quitó de la carta mientras lo pedían se queda: lo leen el mesero y cocina, y se cobra.
    const ofrecia = { ...p, grupos: p.grupos?.map((g) => ({ ...g, opciones: opcionesConRetiradas(g.id) })) }
    agregar(n, p.id, opcionesLimpias(ofrecia, l.opciones), l.cantidad, nota || undefined, r.fase === 'enviando' ? undefined : l.precio)
    const suya = lineasDe(sesion(), n).find((x) => !antes.includes(x))!
    // Se juntó con uno igual que el mesero estaba anotando: que lo vea él.
    if (!s.de.has(suya.id) && antes.some((x) => x.id === suya.id)) sola = false
    s.de.set(suya.id, [...(s.de.get(suya.id) ?? []), { ronda: r.id, linea: l.id, de: l.de, cantidad: l.cantidad, alergia: l.alergia ?? '', nota }])
    ids.push(suya.id)
  }
  if (!ids.length) return true
  if (r.fase === 'enviando') return directo && !r.sinAbrir && sola && !!manda(n, ids)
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
    const nota = conAlergia(ahora.map((x) => x.alergia), (l.nota ?? '').replace(SIN_ALERGIA, '').trim())
    editarLinea(n, l.id, l.opciones, nota || undefined)
    s.de.set(l.id, ahora.map((x, k) => ({ ...x, nota: (l.nota ?? '') === van[k].nota ? nota : x.nota })))
  }
}

export const faltaConfirmar = (n: number, s: Mesada) => lineasDe(sesion(), n).some((l) => !l.enviada && s.de.has(l.id))
