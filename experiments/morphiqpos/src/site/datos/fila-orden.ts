import type { Comanda } from '~/data/cocina'
import { platillo, resumenDe, unitarioDe, type Linea, type Opciones } from '~/data/menu'

// LO QUE SE LE HA HECHO A UNA CUENTA Y TODAVÍA NO DICE EL SERVIDOR. La pantalla no espera a nadie: lo que se toca se ve al momento, se
// forma aquí y se manda en ese orden, uno por uno (datos/ordenes-vivas.ts). Lo que se ve es siempre lo último que dijo el
// servidor con esta fila encima. Aquí no se manda nada: son cuentas puras.
//
// Un paso que ya salió no se toca: si se perdió la respuesta, se repite EXACTAMENTE igual y con su misma clave. Lo que cambie después
// va en otro paso. Lo formado antes de «Enviar a cocina» sale con esa comanda; lo de después, en la siguiente.

export type Cambio = Partial<Pick<Linea, 'cantidad' | 'opciones' | 'nota' | 'medida' | 'peso' | 'llevar' | 'despues'>>
type Que =
  | Readonly<{ que: 'agregar'; id: string; linea: Linea }>
  | Readonly<{ que: 'cambiar'; id: string; cambio: Cambio }>
  | Readonly<{ que: 'quitar'; id: string }>
  /** `id`: el de su ronda. `sobre`: el de esta comanda y de ninguna otra, ni después de recargar. `lineas`: las que salen. */
  | Readonly<{ que: 'enviar'; id: string; sobre: string; lineas: readonly string[]; comanda: Comanda }>
/** `cuerpo`: ya salió una vez, con esto. `hecho`: pasó, y falta volver a leer la cuenta. */
export type Paso = Que & Readonly<{ n: number; cuerpo?: object; hecho?: true; tropiezos?: number }>
export type Fila = readonly Paso[]

let serie = 0
const formar = (fila: Fila, paso: Que): Fila => [...fila, { ...paso, n: ++serie }]
export const cambiarPaso = (fila: Fila, n: number, cambio: Partial<Paso>): Fila => fila.map((p) => (p.n === n ? ({ ...p, ...cambio } as Paso) : p))
export const siguiente = (fila: Fila) => fila.find((p) => !p.hecho)

// ─── Dos renglones iguales ──────────────────────────────────────────────────

export const elegidas = (o: Opciones): readonly string[] => Object.values(o).flatMap((ids) => ids ?? [])
const juntas = (ids: readonly string[]) => [...ids].sort().join()
export const mismasOpciones = (a: Opciones, b: Opciones) => juntas(elegidas(a)) === juntas(elegidas(b))
/** Se pueden sumar en un renglón. Cada pesada es la suya. */
const iguales = (a: Linea, b: Linea) =>
  a.platillo === b.platillo && a.peso === undefined && b.peso === undefined && a.medida === b.medida && !a.llevar === !b.llevar && (a.nota ?? '') === (b.nota ?? '') && mismasOpciones(a.opciones, b.opciones)

/** De lo que se quiere, sólo lo que de verdad cambia. */
export function queCambia(l: Linea, quiero: Cambio): Cambio {
  const mismo = (k: keyof Cambio) => (k === 'opciones' ? mismasOpciones(l.opciones, quiero.opciones!) : (l[k] || undefined) === (quiero[k] || undefined))
  return Object.fromEntries(Object.entries(quiero).filter(([k]) => !mismo(k as keyof Cambio))) as Cambio
}
/** Al cambiarle esto, cuesta otra cosa. */
const seCotiza = (c: Cambio) => 'opciones' in c || 'medida' in c || 'peso' in c
const cambiada = (l: Linea, c: Cambio): Linea => ({ ...l, ...c, ...(seCotiza(c) && { unitario: undefined }), ...(Object.keys(c).some((k) => k !== 'cantidad' && k !== 'despues') && { dice: undefined }) })

// ─── Formar ─────────────────────────────────────────────────────────────────

/** El último paso de ese renglón que todavía se puede corregir: no ha salido, ni va antes de una comanda. */
const corregible = (fila: Fila, id: string, que: readonly Paso['que'][]) => fila.slice(fila.map((p) => p.que).lastIndexOf('enviar') + 1).filter((p) => p.id === id && !p.cuerpo && !p.hecho && que.includes(p.que)).at(-1)

/** `lineas`: lo que se ve ahora. `mia`: la agregó este aparato; a la que puso otra persona no se le suma. */
export function conOtra(fila: Fila, lineas: readonly Linea[], linea: Linea, mia: (id: string) => boolean): Fila {
  const igual = lineas.find((l) => !l.enviada && !l.aparte && mia(l.id) && iguales(l, linea))
  return igual ? conCambio(fila, igual, { cantidad: igual.cantidad + linea.cantidad }) : formar(fila, { que: 'agregar', id: linea.id, linea })
}
export function conCambio(fila: Fila, l: Linea, quiero: Cambio): Fila {
  const cambio = queCambia(l, quiero)
  if (!Object.keys(cambio).length) return fila
  const p = corregible(fila, l.id, ['agregar', 'cambiar'])
  if (p?.que === 'agregar') return cambiarPaso(fila, p.n, { linea: cambiada(p.linea, cambio) })
  if (p?.que === 'cambiar') return cambiarPaso(fila, p.n, { cambio: { ...p.cambio, ...cambio } })
  return formar(fila, { que: 'cambiar', id: l.id, cambio })
}
export function sinLinea(fila: Fila, id: string): Fila {
  const nunca = corregible(fila, id, ['agregar'])
  const queda = fila.filter((p) => p !== nunca && p !== corregible(fila, id, ['cambiar']))
  return nunca ? queda : formar(queda, { que: 'quitar', id })
}
/** «Deshacer» de haberla quitado. `null`: ya salió, así que hay que agregarla otra vez. */
export function sinQuitarla(fila: Fila, id: string): Fila | null {
  const p = corregible(fila, id, ['quitar'])
  return p ? fila.filter((x) => x !== p) : null
}
export const conEnvio = (fila: Fila, sobre: string, comanda: Comanda, lineas: readonly string[]): Fila => formar(fila, { que: 'enviar', id: comanda.id, sobre, lineas, comanda })

/** El servidor dijo que no a ese paso: sale de la fila con lo que colgaba de él, y ninguna comanda sale sin que alguien la revise. */
export function sinPaso(fila: Fila, no: Paso): Fila {
  const queda = fila.filter((p) => p.n !== no.n && (p.hecho || p.que !== 'enviar'))
  return no.que === 'agregar' ? queda.filter((p) => p.id !== no.id) : queda
}

// ─── Lo que se ve ───────────────────────────────────────────────────────────

export const comoQuedan = (base: readonly Linea[], fila: Fila): readonly Linea[] =>
  fila.reduce<readonly Linea[]>((lineas, p) => {
    if (p.que === 'agregar') return lineas.some((l) => l.id === p.id) ? lineas : [...lineas, p.linea]
    if (p.que === 'quitar') return lineas.filter((l) => l.id !== p.id)
    if (p.que === 'cambiar') return lineas.map((l) => (l.id === p.id && !l.enviada ? cambiada(l, p.cambio) : l))
    return lineas.map((l) => (p.lineas.includes(l.id) && !l.enviada ? { ...l, enviada: true, despues: undefined, ronda: p.id, unitario: unitarioDe(l), dice: resumenDe(l) } : l))
  }, base)

/** Lo que se le manda al motor de un renglón nuevo. */
export const comoSePide = (l: Linea) => ({
  productoId: l.platillo,
  cantidad: l.cantidad,
  opciones: elegidas(l.opciones),
  nota: l.nota?.trim() || null,
  vaDespues: !!l.despues,
  medidaId: medidaDe(l),
  peso: l.peso ?? null,
  paraLlevar: !!l.llevar,
})
const medidaDe = (l: Pick<Linea, 'platillo' | 'medida'>) => l.medida ?? platillo(l.platillo)?.medidas?.[0]?.id ?? null
/** Y de uno que cambia: sólo eso. Al darle otra medida, otro peso u otras opciones, el servidor lo vuelve a cotizar. */
export const comoSeCambia = (platilloId: string, c: Cambio) => ({
  ...('cantidad' in c && { cantidad: c.cantidad }),
  ...('opciones' in c && { opciones: elegidas(c.opciones ?? {}) }),
  ...('nota' in c && { nota: c.nota?.trim() || null }),
  ...('despues' in c && { vaDespues: !!c.despues }),
  ...('medida' in c && { medidaId: medidaDe({ platillo: platilloId, medida: c.medida }) }),
  ...(c.peso !== undefined && { peso: c.peso }),
  ...('llevar' in c && { paraLlevar: !!c.llevar }),
})
