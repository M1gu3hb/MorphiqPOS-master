import type { MapaDeMesas, MesaPorGuardar, PisoDelSalon, ZonaPorGuardar } from '@morphiqpos/contracts'

import { alPaso, loQueNoCuadra, mismoMapa, paraElServidor, type Mapa } from '~/data/mapa'
import { MESEROS } from '~/data/restaurante'
import { avisar } from '~/ui/aviso'

import { personaActual } from '../persona'
import { comando } from './comandos/comando'
import { latir } from './estado'
import { gestoDe, NoSePudo, NoSeSabe } from './gesto'
import { revisar } from './intentos'
import { armar, editar, enEdicion, guardaElMapa, llegoElMapa, mapaDelServidor, quedoComo, turnoNuevo } from './mapa-vivo'
import { empleoDe, llegoElEquipo, repintarSalon, traerEquipo } from './mesas-vivas'
import { FalloMotor, pedir, SERVIDOR, SIN_RESPUESTA } from './motor'
import { LA_CAMBIAN, soloLaVe } from './puestos'

// GUARDAR EL MAPA EN EL SERVIDOR. Cada cambio se ve al momento y se manda detrás, de uno en uno: lo que se siga moviendo mientras
// tanto va junto en el siguiente. Al servidor sólo le llega lo que cambió, con la versión del mapa que se tenía.
//
// Si otro aparato lo cambió primero, se trae el suyo, se le pone encima lo de aquí y se vuelve a mandar; si las dos cosas no
// caben juntas, se queda lo que ya estaba guardado y se dice. Si no hay red, lo de aquí se sigue viendo con «No se guardó», y
// se manda solo cuando vuelve.
//
// EL MAPA DE SIEMPRE: el que se marcó para regresar a él. El servidor no guarda cómo estaba antes de volver; aquí sí, y queda como un
// paso más que se deshace.

export type CambiosDelMapa = Readonly<{
  version: string
  pisos?: readonly PisoDelSalon[]
  zonas?: readonly ZonaPorGuardar[]
  mesas?: readonly MesaPorGuardar[]
  quitar?: Readonly<{ pisos?: readonly string[]; zonas?: readonly string[]; mesas?: readonly string[] }>
}>

/** Lo que el servidor tiene, con su versión. Nulo: hay que pedirlo antes de mandar. */
let base: Readonly<{ crudo: MapaDeMesas; mapa: Mapa }> | null = null
/** El mapa sobre el que se empezó a editar: de ahí sale qué se cambió aquí. */
let desde: Mapa | null = null
let mandando: Promise<void> | null = null
let sinGuardar = false
/** Su puesto no guarda el mapa: se le dice antes de que mueva algo. */
let noLeToca = ''
let alPerder = () => {}
/** Cuándo se marcó el mapa de siempre. Nulo: todavía ninguno. Sin decir: no se sabe, o no le toca. */
let deSiempre: string | null | undefined
/** Cómo estaba el mapa al pedir que volviera al de siempre, y si ya volvió. */
let regreso: Readonly<{ era: Mapa; volvio: boolean }> | null = null
let alVolver = (_era: Mapa, _es: Mapa) => {}
/** Veces seguidas que otro aparato puede ganarle antes de dejarlo para después. */
const VUELTAS = 4

export const mapaSinGuardar = () => sinGuardar
export const porQueNoSeEdita = () => (soloLaVe() ? `El mapa lo cambia ${LA_CAMBIAN}.` : noLeToca)
/** Lo que se hace si un cambio se pierde: los pasos por deshacer ya no son de este mapa. */
export const cuandoSePierda = (f: () => void) => void (alPerder = f)
/** Volvió al de siempre: cómo estaba y cómo quedó. */
export const cuandoVuelva = (f: typeof alVolver) => void (alVolver = f)
export const cualDeSiempre = () => deSiempre

/** Pide el mapa con su versión. Sólo lo contesta a quien puede guardarlo. */
export async function traerMapa() {
  const turno = turnoNuevo()
  const { datos } = await pedir<MapaDeMesas>('mapa')
  llegoElMapa(turno, datos)
  base = { crudo: datos, mapa: armar(datos) }
  const cambio = deSiempre !== (datos.deSiempre ?? null)
  deSiempre = datos.deSiempre ?? null
  if (regreso?.volvio) {
    const { era } = regreso
    regreso = null
    alVolver(era, base.mapa)
  }
  if (!repintarSalon() && cambio) latir()
}

/** Se abrió el editor: se sabe de una vez si a quien está le toca, y con qué versión se empieza. */
export async function abrirElMapa() {
  noLeToca = ''
  try {
    await traerMapa()
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    if (e.codigo === 'SIN_PERMISO') noLeToca = e.message
    // Lo demás se sabrá al guardar.
  }
}

/** Quien entra empieza sin lo que dejó a medias quien estaba; lo que se quedó sin red se manda solo al volver. */
export function empezarAGuardar(como: Guardar) {
  guardar = como
  guardaElMapa({
    olvida() {
      base = null
      desde = null
      sinGuardar = false
      noLeToca = ''
      deSiempre = undefined
      regreso = null
      alPerder()
    },
    contesta: () => void (sinGuardar && mandarLoQueFalta()),
  })
}

// ─── Qué cambió ─────────────────────────────────────────────────────────────

const dosCifras = (v: number) => Math.round(v * 100) / 100
const redonda = (m: MesaPorGuardar): MesaPorGuardar => {
  const { x, y, ancho, alto, giro, sillas, banco } = m.acomodo
  return { ...m, acomodo: { x: dosCifras(x), y: dosCifras(y), ancho: dosCifras(ancho), alto: dosCifras(alto), giro, sillas, banco } }
}
const enOrden = ({ id, numero, nombre, zonaId, capacidad, forma, acomodo }: Omit<MesaPorGuardar, 'acomodo'> & { acomodo?: MesaPorGuardar['acomodo'] | null }) =>
  JSON.stringify([id, numero, nombre, zonaId, capacidad, forma, acomodo && [acomodo.x, acomodo.y, acomodo.ancho, acomodo.alto, acomodo.giro, acomodo.sillas, acomodo.banco]])

/** Una nueva sin nadie no tiene nada que decir. */
const mismaPersona = (era: number | undefined, es: number) => era === es || (era === undefined && !!MESEROS[es]?.nadie)
function idDeFijo(mesero: number): string | null {
  if (MESEROS[mesero]?.nadie) return null
  const id = empleoDe(mesero)
  if (id) return id
  throw new NoSePudo('El mapa no se guardó', llegoElEquipo() ? `${MESEROS[mesero]?.nombre ?? 'Esa persona'} ya no está en el equipo.` : 'Todavía no llega la lista del equipo. Inténtalo otra vez.', 'SIN_EQUIPO')
}
/** Lo que aquí no se tocó de quién atiende queda como lo tiene el servidor: otra persona pudo cambiarlo mientras se movía la mesa. */
function conQuienes(quiere: Mapa, hay: Mapa, de: Mapa, a: Mapa): Mapa {
  const [estan, eran, son] = [hay, de, a].map((mapa) => new Map(mapa.mesas.map((m) => [m.id, m.mesero])))
  return { ...quiere, mesas: quiere.mesas.map((m) => (estan.has(m.id) && eran.get(m.id) === son.get(m.id) ? { ...m, mesero: estan.get(m.id)! } : m)) }
}

/** Lo que hay que mandar para que el servidor quede como `va`. `null`: ya está así. */
export function loQueCambio({ crudo, mapa: era }: { crudo: MapaDeMesas; mapa: Mapa }, va: Mapa): CambiosDelMapa | null {
  const queda = paraElServidor(va)
  const eran = new Map(era.mesas.map((m) => [m.id, m.mesero]))
  /** Sólo de las que cambiaron de persona: de las demás no se dice nada, y sigue quien estaba. */
  const quienes = new Map(va.mesas.flatMap((m) => (mismaPersona(eran.get(m.id), m.mesero) ? [] : [[m.id, idDeFijo(m.mesero)] as const])))
  const piso = (p: PisoDelSalon) => JSON.stringify([p.id, p.nombre, p.orden])
  const zona = (z: ZonaPorGuardar) => JSON.stringify([z.id, z.nombre, z.orden, z.pisoId])
  const hay = new Set([...(crudo.pisos ?? []).map(piso), ...crudo.zonas.map((z) => zona({ id: z.id, nombre: z.nombre, orden: z.orden ?? -1, pisoId: z.pisoId ?? null })), ...crudo.mesas.map(enOrden)])
  const nuevos = {
    pisos: queda.pisos.filter((p) => !hay.has(piso(p))),
    zonas: queda.zonas.filter((z) => !hay.has(zona(z))),
    mesas: queda.mesas.map(redonda).flatMap((m) => (quienes.has(m.id) ? [{ ...m, deFijoId: quienes.get(m.id) }] : hay.has(enOrden(m)) ? [] : [m])),
  }
  // Se quita lo que aquí se veía y ya no: un piso vacío que la pantalla no enseña se queda como está.
  const alla = new Set([...(crudo.pisos ?? []), ...crudo.zonas, ...crudo.mesas].map((x) => x.id))
  const seFue = (de: readonly { id: string }[], a: readonly { id: string }[]) => de.filter((x) => alla.has(x.id) && !a.some((y) => y.id === x.id)).map((x) => x.id)
  const quitar = conAlgo({ pisos: seFue(era.pestanas, va.pestanas), zonas: seFue(era.secciones, va.secciones), mesas: seFue(era.mesas, va.mesas) })
  const cambios = { ...conAlgo(nuevos), ...(Object.keys(quitar).length && { quitar }) }
  return Object.keys(cambios).length ? { version: crudo.version, ...cambios } : null
}
const conAlgo = <T extends Readonly<Record<string, readonly unknown[]>>>(de: T) => Object.fromEntries(Object.entries(de).filter(([, v]) => v.length)) as Partial<T>

// ─── La fila ────────────────────────────────────────────────────────────────

type Guardar = (cambios: CambiosDelMapa) => Promise<void>
let guardar: Guardar = async () => {}

/** Un cambio del editor. Se ve ya; lo que falte por guardar se manda detrás. */
export function cambiarMapa(antes: Mapa, luego: Mapa) {
  desde ??= antes
  editar(luego)
  repintarSalon()
  void mandarLoQueFalta()
}

/** «Reintentar», o que ya volvió la red. */
export async function mandarLoQueFalta() {
  if (enEdicion()) await (mandando ?? aSolas(loQueFalte))
}
async function loQueFalte() {
  decirGuardado(true)
  for (let vuelta = 0; enEdicion(); vuelta++) {
    const de = personaActual()
    try {
      if (vuelta > VUELTAS) throw new NoSePudo('El mapa no se guardó', 'Alguien más lo está cambiando.', SIN_RESPUESTA)
      if (await unaVuelta()) vuelta = -1
    } catch (e) {
      if (personaActual() === de) return alFallar(e)
      // Era de quien ya salió: lo que está moviendo quien entró no se borra, y se manda.
      vuelta = -1
    }
  }
}
/** El mapa lo cambia uno a la vez: quien llega mientras tanto espera a que termine. */
function aSolas(hacer: () => Promise<void>): Promise<void> {
  const esta = hacer().finally(() => {
    if (mandando === esta) mandando = null
  })
  return (mandando = esta)
}

/** `true`: se guardó algo; si mientras tanto se movió algo más, falta otra. */
async function unaVuelta(): Promise<boolean> {
  const de = personaActual()
  // Una que se quedó sin respuesta: hay que saber si pasó antes de comparar.
  if (gestoDe('ponerMapa', 'mapa')?.fase === 'nose') await revisar()
  if (!base || base.mapa !== mapaDelServidor()) await traerMapa()
  const hay = base!
  const va = enEdicion()
  if (!va) return false
  const quiere = !desde || mismoMapa(desde, hay.mapa) ? va : conQuienes(alPaso(hay.mapa, desde, va), hay.mapa, desde, va)
  const choca = loQueNoCuadra(quiere)
  if (choca) throw new NoSePudo('El mapa cambió en otro aparato', `Lo último de aquí no se guardó: ${choca.porque}`, 'CHOCA')
  if (!llegoElEquipo()) await traerEquipo()
  const cambios = loQueCambio(hay, quiere)
  if (!cambios) return yaEsta(va, quiere === va)
  try {
    await guardar(cambios)
  } catch (e) {
    // Otro aparato lo cambió primero, o ya había pasado lo de antes: con el mapa nuevo se vuelve a comparar.
    if (!(e instanceof NoSePudo) || !(e.regla === 'CONFIGURACION_CONFLICTO' || e.codigo === 'YA_HABIA_PASADO')) throw e
    base = null
    return false
  }
  // Se puso al día al guardarse; si esa respuesta se perdió, `base` sigue siendo la de antes y se vuelve a pedir. Y si ya está otra
  // persona, lo que hay en pantalla es suyo: se compara desde el principio.
  if (base === hay || personaActual() !== de) {
    base = null
    return false
  }
  return yaEsta(va, quiere === va)
}

/** `talCual`: el servidor tiene justo lo que aquí se ve, sin nada de otro aparato. */
function yaEsta(va: Mapa, talCual: boolean) {
  const sigue = enEdicion()
  if (talCual && base) {
    quedoComo(va)
    base = { ...base, mapa: va }
  }
  desde = sigue === va ? null : va
  if (sigue === va) {
    editar(null)
    repintarSalon()
  }
  return true
}

function alFallar(e: unknown) {
  const codigo = e instanceof NoSePudo || e instanceof NoSeSabe || e instanceof FalloMotor ? e.codigo : ''
  const sinRed = e instanceof NoSeSabe || [SIN_RESPUESTA, SERVIDOR, 'COMANDO_EN_CURSO'].includes(codigo)
  if (sinRed) return decirGuardado(false)
  if (!codigo) console.error(e)
  if (codigo === 'SIN_PERMISO' && e instanceof Error) noLeToca = e instanceof NoSePudo ? e.detalle : e.message
  // El servidor dijo que no: se ve lo que hay guardado y se dice por qué.
  base = null
  desde = null
  editar(null)
  alPerder()
  repintarSalon()
  decirGuardado(true)
  if (codigo === 'NO_AUTENTICADO') return
  const [titulo, detalle] = e instanceof NoSePudo ? [e.titulo, e.detalle] : ['El mapa no se guardó', e instanceof FalloMotor && e.message ? e.message : 'Vuelve a intentarlo.']
  avisar({ titulo, detalle, tono: 'alerta' })
}

function decirGuardado(si: boolean) {
  if (sinGuardar === !si) return
  sinGuardar = !si
  latir()
}

// ─── El mapa de siempre ─────────────────────────────────────────────────────

const marcar = /* @__PURE__ */ comando('marcarDeSiempre', {
  ruta: 'marcar-mapa-de-siempre',
  nombre: 'mapa.marcar_de_siempre',
  arma: (version: string) => ({ sobre: 'mapa', cuerpo: { version }, si: 'Éste quedó como el mapa de siempre', no: 'El mapa de siempre no cambió' }),
  luego: traerMapa,
})
const volver = /* @__PURE__ */ comando('volverAlDeSiempre', {
  ruta: 'volver-al-mapa-de-siempre',
  nombre: 'mapa.volver_al_de_siempre',
  arma: (version: string) => ({ sobre: 'mapa', cuerpo: { version }, si: 'El mapa volvió al de siempre', no: 'El mapa no volvió al de siempre' }),
  luego: () => {
    if (regreso) regreso = { ...regreso, volvio: true }
    return traerMapa()
  },
})

/** Con todo guardado y el mapa como está en el servidor. Si otra persona lo cambió, se trae el suyo: hay que verlo antes de repetir. */
async function conElMapa(no: string, hacer: (hay: NonNullable<typeof base>) => Promise<void>) {
  while (mandando) await mandando
  await mandarLoQueFalta()
  if (enEdicion()) throw new NoSePudo(no, 'Lo último que moviste todavía no se guarda.', SIN_RESPUESTA)
  try {
    await aSolas(async () => {
      try {
        if (!base || base.mapa !== mapaDelServidor()) await traerMapa()
      } catch (e) {
        if (!(e instanceof FalloMotor)) throw e
        throw new NoSePudo(no, e.message || 'No hay conexión.', e.codigo)
      }
      await hacer(base!)
    })
  } finally {
    // Lo que se movió mientras tanto.
    void mandarLoQueFalta()
  }
}
export const marcarDeSiempre = () => conElMapa('El mapa de siempre no cambió', ({ crudo }) => marcar(crudo.version))
export const volverAlDeSiempre = () =>
  conElMapa('El mapa no volvió al de siempre', async ({ crudo, mapa }) => {
    regreso = { era: mapa, volvio: false }
    try {
      await volver(crudo.version)
    } catch (e) {
      // Si no se sabe, el paso queda pendiente: al saberse que sí, se podrá deshacer.
      if (e instanceof NoSePudo) regreso = null
      throw e
    }
  })
