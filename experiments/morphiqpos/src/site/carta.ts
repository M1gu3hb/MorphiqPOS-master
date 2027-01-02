import { useSyncExternalStore } from 'react'

import { acomodar, type CambioDePrecios } from '~/data/carta-editar'
import { cartaViva, GRUPOS, ponerCarta, ponerOpciones, type Categoria, type DondeSeVe, type Grupo, type GrupoId, type Platillo } from '~/data/menu'

import type { Dice } from './datos/fila'

// La carta del turno. Es la misma para todos: cocina agota un platillo y el mesero lo ve apagado al instante; la
// dueña cambia un precio en «Negocio» y la carta de «Tomar orden» ya lo trae. Vive en memoria, como el turno.

const oyentes = new Set<() => void>()
const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
function poner(c: readonly Platillo[]) {
  ponerCarta(c)
  oyentes.forEach((o) => o())
}
const cambiar = (id: string, cambio: Partial<Platillo>) => poner(cartaViva().map((p) => (p.id === id ? { ...p, ...cambio } : p)))

// ─── Con el motor ───────────────────────────────────────────────────────────
// La carta es la que manda el servidor y, encima, lo que se acaba de tocar y todavía va en camino. Si no se guarda, se quita de
// encima y queda a la vista lo que de verdad hay. Quién manda cada cosa: datos/carta-editada.ts.

let delServidor: readonly Platillo[] = []
let encima: readonly Cambio[] = []
/** Sale otra carta. Se puede volver a hacer sobre la misma sin que cambie nada. */
export type Cambio = (c: readonly Platillo[]) => readonly Platillo[]
const pintar = () => poner(encima.reduce((c, hace) => hace(c), delServidor))
export const cartaDelServidor = () => delServidor
export function ponerCartaDelMotor(c: readonly Platillo[]) {
  delServidor = c
  pintar()
}
/** Se ve ya. `quita`: no se guardó, o lo del servidor ya lo trae. `asienta`: se guardó y todavía no llega cómo quedó. */
export function porEncima(hace: Cambio) {
  encima = [...encima, hace]
  pintar()
  const quita = () => {
    encima = encima.filter((x) => x !== hace)
    pintar()
  }
  return {
    quita,
    asienta: () => {
      delServidor = hace(delServidor)
      quita()
    },
  }
}
export const quitarLoDeEncima = () => {
  encima = []
  pintar()
}

/** Cómo deshacer lo que se hizo. `listo`: sólo con el motor, si se guardó o no (de por qué no, ya se avisó). */
export type Vuelve = (() => void) & { readonly listo?: Promise<boolean> }
export type EditorDelMotor = Readonly<{
  editar: (id: string, cambio: Partial<Omit<Platillo, 'id'>>) => Vuelve
  /** La dirección de una foto ya subida, o ninguna. `veia`: la que tenía quien la cambió. `dice`: quién cuenta por qué no quedó. */
  ponerFoto: (id: string, foto: string | undefined, veia: string | undefined, dice: Dice) => Promise<boolean>
  agotar: (id: string, agotado: boolean) => Promise<boolean>
  darDeBaja: (id: string, baja: boolean) => Promise<boolean>
  ponerPrecios: (precios: ReadonlyMap<string, number>, como: CambioDePrecios) => Vuelve
  mover: (id: string, antesDe: string | null) => Vuelve
  ponerGrupo: (id: GrupoId, g: Grupo) => Vuelve
  /** Sólo con el motor. `false`: no se pudo. */
  grupoNuevo: (platillo: string) => Promise<GrupoId | false>
  /** Quiénes la preguntan, con los que no salen en la lista. */
  losQueUsan: (id: GrupoId) => readonly Llamado[]
  quitarGrupo: (id: GrupoId) => Promise<boolean>
  volverGrupo: (id: string, nombre: string) => Promise<boolean>
  nombrarSeccion: (cual: Categoria, nombre: string) => Vuelve
  /** Antes de otra, o al final. */
  moverSeccion: (cual: Categoria, antesDe: Categoria | null) => Vuelve
  seccionNueva: (nombre: string) => Promise<Categoria | false>
  /** `pregunta`: tiene platillos y falta decir a cuál pasan. `quitada`: con qué regresarla. */
  quitarSeccion: (cual: Categoria, pasarA?: Categoria) => Promise<{ pregunta: string } | { quitada: string } | false>
  volverSeccion: (id: string, nombre: string) => Promise<boolean>
  /** Las medidas de todos, como están ahora: van a cambiar sus precios. */
  verMedidas: () => Promise<void>
  darDeAlta: (p: { nombre: string; categoria: Categoria; precio: number }) => Promise<string | false>
  mirar: (ficha: string | null) => () => void
}>
export type Llamado = Readonly<{ id: string; nombre: string }>
let editor: EditorDelMotor | null = null
export const conEditorDelMotor = (e: EditorDelMotor) => {
  editor = e
}
/** Lo que sólo se hace con el motor: sin él no se ofrece. */
export const editorDelMotor = (): EditorDelMotor => editor!
/** Se está viendo la carta para editarla, y la ficha de cuál. Devuelve cómo dejar de verla. */
export const mirarCarta = (ficha: string | null) => editor?.mirar(ficha)
export const agregarGrupo = (platillo: string): Promise<GrupoId | false> | false => editor?.grupoNuevo(platillo) ?? false

/** Lo que además de los platillos dice el servidor de la carta. En la demostración no se usa. */
export type LoDeLaCarta = Readonly<{ llego: boolean; /** Por qué no se puede ver. */ porque?: string; grupos: readonly GrupoId[]; estaciones: readonly { id: string; nombre: string }[]; /** Qué estación prepara cada sección. */ de: Readonly<Record<string, string>>; /** Lo que se quitó y puede volver, lo último primero. */ quitadas: Readonly<{ secciones: readonly Llamado[]; grupos: readonly Llamado[] }> }>
export const NO_HA_LLEGADO: LoDeLaCarta = { llego: false, grupos: [], estaciones: [], de: {}, quitadas: { secciones: [], grupos: [] } }
let suyo = NO_HA_LLEGADO
export const ponerLoDeLaCarta = (x: LoDeLaCarta) => {
  suyo = x
  oyentes.forEach((o) => o())
}
export const useLoDeLaCarta = () => useSyncExternalStore(suscribir, () => suyo)

// ────────────────────────────────────────────────────────────────────────────

/** La carta entera, con lo dado de baja: quien la pinta decide qué enseña. */
export const useCarta = () => useSyncExternalStore(suscribir, cartaViva)
/** Lo que se puede pedir hoy desde ahí: lo que sigue en la carta y no se escondió. */
export const enCarta = (c: readonly Platillo[], donde: DondeSeVe = 'orden') => c.filter((p) => !p.baja && !p.oculto?.includes(donde))

/** Lo que se quitó de la carta y puede volver. Lo que sólo conoce una cuenta vieja no es de la carta. */
export const fueraDeLaCarta = (c: readonly Platillo[]) => c.filter((p) => p.baja && !esDeUnaCuenta(p.id))
export const esDeUnaCuenta = (id: string) => id.startsWith('ya-no-')

/** Cambia un platillo y devuelve cómo deshacerlo. Deshacer sólo regresa esos datos: lo que se cambió después se queda. */
export function editar(id: string, cambio: Partial<Omit<Platillo, 'id'>>): Vuelve {
  if (editor) return editor.editar(id, cambio)
  const p = cartaViva().find((x) => x.id === id)
  const antes = Object.fromEntries(Object.keys(cambio).map((k) => [k, p?.[k as keyof Platillo]])) as Partial<Platillo>
  cambiar(id, cambio)
  return () => cambiar(id, antes)
}
/** Se acabó (o volvió a haber). */
export const agotar = (id: string, agotado: boolean) => (editor ? editor.agotar(id, agotado) : cambiar(id, { agotado: agotado || undefined }))
export const ponerPrecio = (id: string, precio: number) => cambiar(id, { precio })
/** Sale de la carta sin borrarse: las cuentas abiertas que lo traen lo siguen cobrando. */
export const darDeBaja = (id: string, baja: boolean) => (editor ? editor.darDeBaja(id, baja) : cambiar(id, { baja: baja || undefined }))

/** Varios precios de una vez. Devuelve cómo deshacerlos: el que alguien cambió después se queda como lo puso. `como`: de dónde salieron. */
export function ponerPrecios(precios: ReadonlyMap<string, number>, como: CambioDePrecios): Vuelve {
  if (editor) return editor.ponerPrecios(precios, como)
  const antes = new Map(cartaViva().filter((p) => precios.has(p.id)).map((p) => [p.id, p.precio]))
  const pon = (m: ReadonlyMap<string, number>) => poner(cartaViva().map((p) => (m.has(p.id) ? { ...p, precio: m.get(p.id)! } : p)))
  pon(precios)
  return () => pon(new Map(cartaViva().flatMap((p) => (antes.has(p.id) && p.precio === precios.get(p.id) ? [[p.id, antes.get(p.id)!] as const] : []))))
}
/** Lo acomoda antes de otro de su sección, o al final. Devuelve cómo deshacerlo. */
export function mover(id: string, antesDe: string | null): Vuelve {
  if (editor) return editor.mover(id, antesDe)
  const c = cartaViva()
  const sigue = c.slice(c.findIndex((p) => p.id === id) + 1).find((p) => p.categoria === c.find((x) => x.id === id)?.categoria)?.id ?? null
  poner(acomodar(c, id, antesDe))
  return () => poner(acomodar(cartaViva(), id, sigue))
}
export function verEn(id: string, donde: DondeSeVe, seVe: boolean) {
  const oculto = (cartaViva().find((p) => p.id === id)?.oculto ?? []).filter((d) => d !== donde)
  const queda = seVe ? oculto : [...oculto, donde]
  return editar(id, { oculto: queda.length ? queda : undefined })
}
/** Cambia unas opciones para todos los platillos que las usan. Devuelve cómo deshacerlo. */
export function ponerGrupo(id: GrupoId, g: Grupo): Vuelve {
  if (editor) return editor.ponerGrupo(id, g)
  const antes = GRUPOS[id]
  const pon = (x: Grupo) => {
    ponerOpciones(id, x)
    // La carta es otra: quien pinta precios con extras se entera.
    poner([...cartaViva()])
  }
  pon(g)
  return () => pon(antes)
}

let serie = 0
/** Un platillo nuevo, al final de su sección. Devuelve su id; con el motor, cuando ya lo tiene. */
export function darDeAlta(p: { nombre: string; categoria: Categoria; precio: number; nota: string }): string | Promise<string | false> {
  if (editor) return editor.darDeAlta(p)
  const id = `nuevo-${++serie}`
  poner([...cartaViva(), { ...p, id, marcas: ['nuevo'] }])
  return id
}
