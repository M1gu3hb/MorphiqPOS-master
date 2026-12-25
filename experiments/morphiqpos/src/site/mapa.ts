import type { Guias, Mesa } from '~/data/acomodo'
import * as reglas from '~/data/mapa'
import type { Cambio, EnMano, Mapa, No, Salon } from '~/data/mapa'
import type { Forma } from '~/data/salon'

import { CLAVE_DEL_MAPA } from './datos/estado'
import { abrirElMapa, cuandoSePierda, mandarLoQueFalta, mapaSinGuardar, porQueNoSeEdita } from './datos/guardar-mapa'
import { mapaEnEspera } from './datos/memoria'
import { exigir, latir, ponerMapa, sesion, useSesion } from './sesion'

// EL MAPA DE MESAS, EN VIVO (P06). Cada acción es un gesto: cambia el mapa, lo pone en la sesión al momento, lo guarda en
// este aparato y queda como un paso que se deshace. Las reglas están en data/mapa.ts; aquí sólo se guardan y se cuentan
// los pasos. Deshacer cambia el mapa y nada más: ni una cuenta, ni una comanda, ni un cobro. Con el motor no se guarda en el
// aparato sino en el servidor (datos/guardar-mapa.ts): se ve igual de rápido, y si no se pudo, regresa y se dice por qué.

export { comoSeLlama, deLaPestana } from '~/data/mapa'
export type { EnMano, Pestana, Salon, Seccion } from '~/data/mapa'
export { nombreDeMesa } from './sesion'

export type Hecho = { ok: true; n?: number; pestana?: string; seccion?: string } | No
export type MapaVivo = Salon & { puedeDeshacer: boolean; puedeRehacer: boolean; /** `false`: el cambio se ve, pero este aparato no lo pudo guardar. */ guardado: boolean }
export type Vista = { mesas: readonly Mesa[]; guias: Guias; seccion: string; n: number; /** `false`: ahí ya no hay hueco. Al soltarla la sección crece y cae abajo; al jalarla, se queda como estaba. */ cabe: boolean }

/** Cuántos pasos se pueden deshacer. Se olvidan al recargar. */
const PASOS = 50
/** Las flechas seguidas sobre una misma mesa son un solo paso si no se sueltan más que esto (ms). */
const SEGUIDAS = 800
/** `corre`: qué mesa se movió con las flechas, y cuándo. */
type Paso = { antes: Mapa; luego: Mapa; corre?: { id: string; cuando: number } }
let hechos: readonly Paso[] = []
let deshechos: readonly Paso[] = []
/** El mapa que este aparato no pudo guardar. */
let sinGuardar: Mapa | null = null

/** Con el motor: quién puede, qué falta por guardar, y que un cambio que no pasó no deje pasos que ya no existen. */
const motor = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? { abrir: abrirElMapa, mandar: mandarLoQueFalta, sinGuardar: mapaSinGuardar, porQueNo: porQueNoSeEdita, cuandoSePierda } : null
motor?.cuandoSePierda(() => {
  hechos = []
  deshechos = []
})
/** Se abrió el editor. */
export const empezarAEditar = () => void motor?.abrir()
/** Lo que el servidor todavía no guarda se dice, en vez de que se vea hecho y al recargar no esté. */
const faltaEnElServidor = (que: string): No | null => (motor ? { ok: false, porque: `${que} todavía no se guarda en el servidor.` } : null)
const noSePuede = (): No | null => (motor?.porQueNo() ? { ok: false, porque: motor.porQueNo() } : mapaEnEspera())

const SIN_MAPA: Mapa = { pestanas: [], secciones: [], mesas: [] }
const actual = (): Mapa => sesion().mapa ?? SIN_MAPA
const salon = (): Salon => reglas.salonDe(actual(), sesion().mesas, sesion().aparte)

// ─── Leer ───────────────────────────────────────────────────────────────────

let foto: { de: unknown[]; mapa: MapaVivo } | undefined
/** El mapa, con lo que pasa ahora en cada mesa. Trae también las de las secciones cerradas. */
export function mapa(): MapaVivo {
  const de = [sesion(), hechos, deshechos, motor ? motor.sinGuardar() : sinGuardar]
  if (!foto || foto.de.some((x, i) => x !== de[i])) foto = { de, mapa: { ...salon(), puedeDeshacer: hechos.length > 0, puedeRehacer: deshechos.length > 0, guardado: motor ? !motor.sinGuardar() : actual() !== sinGuardar } }
  return foto.mapa
}
export function useMapa(): MapaVivo {
  useSesion()
  return mapa()
}

// ─── Guardar ────────────────────────────────────────────────────────────────

function guardar(m: Mapa) {
  sinGuardar = null
  try {
    // El de siempre no se guarda: así, sin cambios, este aparato queda como nuevo.
    if (reglas.mismoMapa(m, reglas.MAPA_DE_SIEMPRE)) localStorage.removeItem(CLAVE_DEL_MAPA)
    else localStorage.setItem(CLAVE_DEL_MAPA, JSON.stringify(m))
  } catch {
    sinGuardar = m
  }
}

const NO_SE_GUARDO: No = { ok: false, porque: 'Este aparato no dejó guardar el mapa. Libera espacio e inténtalo otra vez.' }
export function reintentarGuardar(): Hecho {
  exigir('ponerMapa')
  if (motor) {
    void motor.mandar()
    return { ok: true }
  }
  guardar(actual())
  latir()
  return sinGuardar ? NO_SE_GUARDO : { ok: true }
}

/** Pone un mapa en la sesión y lo guarda. */
function poner(antes: Mapa, luego: Mapa) {
  if (!motor) guardar(luego)
  ponerMapa(antes, luego)
}

function hacer(regla: (s: Salon) => Cambio, conFlechas = false): Hecho {
  exigir('ponerMapa')
  const espera = noSePuede()
  if (espera) return espera
  const hoy = salon()
  const cambio = regla(hoy)
  if (!cambio.ok) return cambio
  const { salon: queda, atiende, ok: _, ...dice } = cambio
  // Al cambiar quién atiende se anota quién la tenía de verdad, para que deshacer se la regrese a esa persona.
  const antes = atiende ? reglas.mapaDe(hoy, actual(), atiende) : actual()
  return anotar(hoy, antes, reglas.mapaDe(queda, antes, atiende), dice, conFlechas ? hoy.mesas.find((m) => m.n === dice.n)?.id : undefined)
}

/** Un cambio ya decidido: queda como un paso, se pone y se guarda. Si todo sigue igual, no es un paso. */
function anotar(hoy: Salon, antes: Mapa, luego: Mapa, dice: Omit<Hecho & { ok: true }, 'ok'> = {}, corre?: string): Hecho {
  if (reglas.mismoMapa(antes, luego)) return { ok: true, ...dice }
  const estorba = reglas.seOcultaria(hoy, luego) ?? reglas.seQuedaSinSillas(hoy, luego)
  if (estorba) return estorba
  const ultimo = hechos.at(-1)
  const cuando = Date.now()
  const sigue = corre !== undefined && ultimo?.corre?.id === corre && ultimo.luego === antes && cuando - ultimo.corre.cuando < SEGUIDAS
  const desde = sigue ? ultimo.antes : antes
  const previos = sigue ? hechos.slice(0, -1) : hechos
  // Si con las flechas volvió a donde estaba, no hay nada que deshacer.
  hechos = reglas.mismoMapa(desde, luego) ? previos : [...previos, { antes: desde, luego, ...(corre !== undefined && { corre: { id: corre, cuando } }) }].slice(-PASOS)
  deshechos = []
  poner(antes, luego)
  return { ok: true, ...dice }
}

// ─── Deshacer ───────────────────────────────────────────────────────────────

function darPaso(de: Mapa, a: Mapa, alPoder: () => void): Hecho {
  exigir('ponerMapa')
  const espera = noSePuede()
  if (espera) return espera
  const antes = actual()
  const luego = reglas.alPaso(antes, de, a)
  const estorba = reglas.loQueNoCuadra(luego) ?? reglas.seOcultaria(salon(), luego) ?? reglas.seQuedaSinSillas(salon(), luego)
  if (estorba) return estorba
  alPoder()
  poner(antes, luego)
  return { ok: true }
}
export function deshacer(): Hecho {
  const paso = hechos.at(-1)
  if (!paso) return { ok: false, porque: 'No hay nada que deshacer.' }
  return darPaso(paso.luego, paso.antes, () => {
    hechos = hechos.slice(0, -1)
    deshechos = [...deshechos, paso]
  })
}
export function rehacer(): Hecho {
  const paso = deshechos.at(-1)
  if (!paso) return { ok: false, porque: 'No hay nada que rehacer.' }
  return darPaso(paso.antes, paso.luego, () => {
    deshechos = deshechos.slice(0, -1)
    hechos = [...hechos, paso]
  })
}

/** El mapa de siempre. Se puede deshacer. */
export function restablecerMapa(): Hecho {
  exigir('ponerMapa')
  return faltaEnElServidor('Volver al mapa de siempre') ?? mapaEnEspera() ?? anotar(salon(), actual(), reglas.MAPA_DE_SIEMPRE)
}

// ─── Mientras se arrastra: sólo mira ────────────────────────────────────────

export function verSoltar(que: EnMano, pestana: string, x: number, y: number): Vista {
  const s = salon()
  const v = reglas.alSoltar(s, que, pestana, x, y)
  return v ? { mesas: v.salon.mesas, guias: v.guias, seccion: v.seccion, n: v.n, cabe: v.cabe } : { mesas: s.mesas, guias: {}, seccion: '', n: typeof que === 'number' ? que : 0, cabe: false }
}
export function verJalar(n: number, w: number, h: number): Vista {
  const s = salon()
  return { ...reglas.alJalarla(s, n, w, h), guias: {}, seccion: s.mesas.find((m) => m.n === n)?.zona ?? '', n }
}

// ─── Mesas ──────────────────────────────────────────────────────────────────

/** Cae sola en el mejor hueco. Sin `cual`, con la forma y las sillas más usadas ahí. */
export const anadirMesa = (seccion: string, cual?: { forma: Forma; sillas: number }) => hacer((s) => reglas.anadirMesa(s, seccion, cual))
export const soltarMesa = (que: EnMano, pestana: string, x: number, y: number) => hacer((s) => reglas.soltarMesa(s, que, pestana, x, y))
/** Con las flechas, en puntos del plano: sin imán y sin recorrer a nadie. Varias seguidas se deshacen de una vez. */
export const correrMesa = (n: number, dx: number, dy: number) => hacer((s) => reglas.correrMesa(s, n, dx, dy), true)
export const jalarMesa = (n: number, w: number, h: number) => hacer((s) => reglas.jalarMesa(s, n, w, h))
export const ponerSillas = (n: number, sillas: number) => hacer((s) => reglas.ponerSillas(s, n, sillas))
/** Lados: 0 arriba, 1 derecha, 2 abajo, 3 izquierda. */
export const moverSillaDe = (n: number, de: number, a: number) => hacer((s) => reglas.moverSillaDe(s, n, de, a))
export const ponerForma = (n: number, forma: Forma) => hacer((s) => reglas.ponerForma(s, n, forma))
export const girarMesa = (n: number) => hacer((s) => reglas.girarMesa(s, n))
export const nombrarMesa = (n: number, texto: string) => hacer((s) => reglas.nombrarMesa(s, n, texto))
export const pasarASeccion = (n: number, seccion: string) => hacer((s) => reglas.pasarASeccion(s, n, seccion))
export const ponerQuienAtiende = (n: number, mesero: number) => faltaEnElServidor('A quién le toca cada mesa') ?? hacer((s) => reglas.ponerQuienAtiende(s, [n], mesero))
export const duplicarMesa = (n: number) => hacer((s) => reglas.duplicarMesa(s, n))
export const quitarMesa = (n: number) => hacer((s) => reglas.quitarMesa(s, n))
/** `null` si se puede quitar. */
export function porQueNoSeQuita(n: number): string | null {
  const { mesas } = mapa()
  const m = mesas.find((x) => x.n === n)
  return m ? reglas.porQueNoSeQuita(m, mesas) : null
}

// ─── Secciones y pisos ──────────────────────────────────────────────────────

export const acomodar = (secciones: readonly string[]) => hacer((s) => reglas.acomodarSecciones(s, secciones))
export const seccionNueva = (pestana: string) => hacer((s) => reglas.seccionNueva(s, pestana))
export const nombrarSeccion = (id: string, nombre: string) => hacer((s) => reglas.nombrarSeccion(s, id, nombre))
export const ponerQuienAtiendeSeccion = (id: string, mesero: number) => faltaEnElServidor('A quién le toca cada mesa') ?? hacer((s) => reglas.ponerQuienAtiende(s, s.mesas.filter((m) => m.zona === id).map((m) => m.n), mesero))
/** `false` la cierra: sus mesas dejan de estar en la sesión, y al abrirla vuelven igual. */
export const abrirSeccion = (id: string, abierta: boolean) => faltaEnElServidor('Cerrar una sección') ?? hacer((s) => reglas.abrirSeccion(s, id, abierta))
/** Se va con sus mesas. */
export const quitarSeccion = (id: string) => hacer((s) => reglas.quitarSeccion(s, id))
export const sacarSeccion = (id: string) => hacer((s) => reglas.sacarSeccion(s, id))
export const juntarSeccion = (id: string, pestana: string) => hacer((s) => reglas.juntarSeccion(s, id, pestana))
export const pisoNuevo = () => hacer(reglas.pisoNuevo)
export const nombrarPiso = (id: string, nombre: string) => hacer((s) => reglas.nombrarPiso(s, id, nombre))
