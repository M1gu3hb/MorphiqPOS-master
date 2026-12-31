import type { AjustesDeReservas, AjustesDeReservasGuardados } from '@morphiqpos/contracts'

import { leerEstilo } from '~/portal/estilos'
import { ajustesDeFabrica } from '~/reservar/datos/ajustes'
import { enlaceDe, type Config } from '~/reservar/datos/config'
import type { Ajustes, Publicacion } from '~/reservar/datos/tipos'
import { avisar } from '~/ui/aviso'

import { personaActual } from '../persona'
import { comando } from './comandos/comando'
import { esDeGesto, NoSePudo, NoSeSabe } from './gesto'
import { FalloMotor, pedir, SIN_RESPUESTA } from './motor'

// «RESERVAS EN LÍNEA», GUARDADO EN EL MOTOR: cómo se reserva y si la página está abierta. Es lo mismo que lee la página del negocio. La
// pantalla lo cambia al instante; aquí se manda junto y de uno en uno, y sólo encima de lo último que tiene el servidor.

/** Lo que se toca seguido va en un solo envío (ms). */
const JUNTA = 600
/** Cuántas direcciones parecidas se prueban si la suya ya la tiene otro negocio. */
const PARECIDAS = 9

type Llegado = Readonly<{ ajustes: Ajustes; version: number; estado: Publicacion['estado']; enlace: string | null; direccion: string | null; cobra: boolean; comprueba: boolean }>
type Cambios = Partial<Ajustes>
let llegado: Llegado | null = null
/** Lo que se cambió aquí y el servidor todavía no tiene, y de quién es: con la sesión de otra persona ni se ve ni sale. */
let mio: Readonly<{ de: string; cambios: Cambios }> | null = null
/** Por qué no se puede ver, si contestó que no. */
let porque: string | null = null
/** Lo último que se quiso guardar no se guardó. */
let fallo = false
let pedidas = 0
let puestas = 0

const oyen = new Set<() => void>()
export function oyeReservas(f: () => void) {
  oyen.add(f)
  return () => void oyen.delete(f)
}
const lo = () => (mio && mio.de === personaActual()?.id ? mio.cambios : null)

const APAGADAS: Config = { ajustes: /* @__PURE__ */ ajustesDeFabrica(), publicacion: { estado: 'apagada', enlace: '' } }
/** Lo último que se armó, y con qué. Con lo mismo, lo mismo: la pantalla compara por identidad. */
let vista: Readonly<{ de: Llegado; con: Cambios | null; config: Config }> | null = null
export function reservasDelMotor(): Config {
  if (!llegado) return APAGADAS
  const con = lo()
  if (vista?.de !== llegado || vista.con !== con) vista = { de: llegado, con, config: { ajustes: { ...llegado.ajustes, ...con }, publicacion: { estado: llegado.estado, enlace: llegado.enlace ?? '' } } }
  return vista.config
}
const avisa = () => oyen.forEach((f) => f())
export const llegaronLasReservas = () => llegado !== null
export const porqueNoHayReservas = () => porque
export const direccionDelMotor = () => llegado?.direccion ?? null
/** ¿Ya hay con quién cobrar en línea? Mientras no, nada de la configuración ofrece cobrar. */
export const seCobraEnLinea = () => llegado?.cobra === true
/** ¿Ya hay quien mande el código con que se comprueba el teléfono? */
export const seMandaCodigo = () => llegado?.comprueba === true
/** Falta que salga algo: el vigía lo repite. */
export const faltanLasReservas = () => lo() !== null
export const comoVaLoGuardado = (): 'guardado' | 'guardando' | 'no' => (lo() ? 'guardando' : fallo ? 'no' : 'guardado')

const deAlla = (a: AjustesDeReservas): Ajustes => ({ ...(a as unknown as Ajustes), cara: a.cara ? leerEstilo(a.cara) : null })
/** De su cara sólo va lo que la página usa: el orden de la carta es de su portal. Los textos, sin los signos que el servidor no recibe. */
export function paraAlla({ cara, textos, ...a }: Ajustes): AjustesDeReservas {
  const { orden: _, fuera: __, portada, ...demas } = cara?.cambios ?? {}
  const cambios = { ...demas, ...(portada !== undefined && !portada?.startsWith('data:') && { portada }) }
  const limpios = Object.fromEntries(Object.entries(textos).map(([cual, texto]) => [cual, texto.replace(/[<>]/g, '')]))
  return { ...a, textos: limpios, cara: cara ? { diseno: cara.diseno, cambios } : null } as unknown as AjustesDeReservas
}

function llego({ ajustes, ...d }: AjustesDeReservasGuardados) {
  // La misma versión es lo mismo: así no se mueve lo que se está escribiendo.
  llegado = { ...d, ajustes: llegado && llegado.version === d.version && d.version > 0 ? llegado.ajustes : deAlla(ajustes) }
  porque = null
}
async function pide(sola: boolean): Promise<void> {
  const turno = ++pedidas
  const { datos } = await pedir<AjustesDeReservasGuardados>('reservas-ajustes', {}, { sola })
  if (turno < puestas) return
  puestas = turno
  llego(datos)
}

export async function traerReservas(sola = false): Promise<void> {
  if (lo()) return void (await guarda())
  try {
    await pide(sola)
  } catch (e) {
    if (!(e instanceof FalloMotor) || e.codigo === SIN_RESPUESTA || llegado) throw e
    porque = e.message
  }
  avisa()
}

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
/** Lo que se tocó de `antes` a `nuevo`. */
export const loTocado = (antes: Ajustes, nuevo: Ajustes): Cambios => Object.fromEntries((Object.keys(nuevo) as (keyof Ajustes)[]).filter((k) => !igual(antes[k], nuevo[k])).map((k) => [k, nuevo[k]]))

const fijar = /* @__PURE__ */ comando('guardarReservas', {
  ruta: 'reservas-guardar-ajustes',
  nombre: 'reservas.guardar_ajustes',
  arma: (version: number, ajustes: Ajustes) => ({
    sobre: 'reservas',
    cuerpo: { version, ajustes: paraAlla(ajustes) },
    si: 'Cómo se reserva quedó guardado',
    no: 'Cómo se reserva no se guardó',
    contesta: (d) => {
      if (llegado) llegado = { ...llegado, ajustes: deAlla(paraAlla(ajustes)), version: (d as { version: number }).version }
    },
  }),
  luego: () => undefined,
})

/** Salió y se perdió la respuesta: antes de mandar otra vez se ve qué tiene el servidor. */
let enDuda = false
/** Se armó sobre algo que ya no es lo último: otra computadora guardó primero, o lo de antes sí había pasado. */
const YA_CAMBIO: readonly string[] = ['CONFLICTO_ESTADO', 'YA_HABIA_PASADO']

async function mandar(): Promise<void> {
  const van = mio
  if (!llegado || !van || !lo()) return
  if (enDuda) await pide(false)
  enDuda = false
  const conLoMio = () => ({ ...llegado!.ajustes, ...van.cambios })
  if (!igual(conLoMio(), llegado.ajustes)) {
    try {
      await fijar(llegado.version, conLoMio())
    } catch (e) {
      if (!(e instanceof NoSePudo) || !YA_CAMBIO.includes(e.codigo)) throw e
      // Se trae lo último y lo de aquí va encima, sólo en lo que se tocó.
      await pide(false)
      await fijar(llegado.version, conLoMio())
    }
  }
  // Lo que se siguió cambiando mientras iba sale en el que sigue.
  if (mio === van) mio = null
  fallo = false
  avisa()
}

let cola: Promise<void> = Promise.resolve()
let yaDicho = false
async function guarda(): Promise<void> {
  const va = cola.then(mandar)
  cola = va.catch(() => undefined)
  try {
    await va
    yaDicho = false
  } catch (e) {
    if (e instanceof NoSeSabe) enDuda = true
    if (enDuda || ((e instanceof NoSePudo || e instanceof FalloMotor) && e.codigo === SIN_RESPUESTA)) {
      if (!yaDicho) avisar({ titulo: 'Todavía no se guarda', detalle: 'No hay conexión. Deja abierta esta página: se guarda solo en cuanto vuelva.', tono: 'alerta' })
      yaDicho = true
      return
    }
    if (!esDeGesto(e)) throw e
    // Dijo que no: se ve lo que de verdad hay, y se dice por qué.
    mio = null
    fallo = true
    avisa()
    avisar({ titulo: e.titulo, detalle: e.detalle, tono: 'alerta' })
    await traerReservas().catch(() => undefined)
  }
}

let reloj = 0
export function guardaReservasEnElMotor(antes: Ajustes, nuevo: Ajustes): boolean {
  const quien = personaActual()?.id
  if (!quien || !llegado) return false
  mio = { de: quien, cambios: { ...lo(), ...loTocado(antes, nuevo) } }
  fallo = false
  avisa()
  window.clearTimeout(reloj)
  reloj = window.setTimeout(() => void guarda(), JUNTA)
  return true
}

// ─── Abrir y cerrar la página ───────────────────────────────────────────────

const ponerEnlace = /* @__PURE__ */ comando('ponerEnlaceDeReservas', {
  ruta: 'poner-enlace-publico',
  nombre: 'publico.poner_enlace',
  arma: (enlace: string) => ({ sobre: enlace, cuerpo: { enlace }, si: 'La dirección quedó puesta', no: 'La dirección no se pudo poner' }),
  luego: () => traerReservas(),
})
const NO = { publicada: 'La página no se abrió', pausada: 'La página no se pausó', apagada: 'La página no se apagó' } as const
const SI = { publicada: 'La página quedó abierta', pausada: 'La página quedó en pausa', apagada: 'La página quedó apagada' } as const
const publicar = /* @__PURE__ */ comando('publicarReservas', {
  ruta: 'reservas-publicar',
  nombre: 'reservas.publicar',
  arma: (si: boolean) => ({ sobre: 'reservas', cuerpo: { si }, si: SI[si ? 'publicada' : 'apagada'], no: NO[si ? 'publicada' : 'apagada'] }),
  luego: () => traerReservas(),
})
const pausar = /* @__PURE__ */ comando('pausarReservas', {
  ruta: 'reservas-pausar',
  nombre: 'reservas.pausar',
  arma: (si: boolean) => ({ sobre: 'reservas', cuerpo: { si }, si: SI[si ? 'pausada' : 'publicada'], no: NO[si ? 'pausada' : 'publicada'] }),
  luego: () => traerReservas(),
})

/** El que quiere y, si no se le puede dar (es de otro negocio, muy corto o de la aplicación), los que se le parecen. */
export const enlacesPara = (nombre: string): readonly string[] => {
  const suyo = enlaceDe(nombre).slice(0, 37).replace(/-+$/, '')
  return [suyo, ...Array.from({ length: PARECIDAS - 1 }, (_, i) => `${suyo}-${i + 2}`)]
}
const NO_SE_DA: readonly string[] = ['ENLACE_OCUPADO', 'ENTRADA_INVALIDA']
async function conEnlace(nombre: string): Promise<void> {
  const [ultimo, ...antes] = [...enlacesPara(nombre)].reverse()
  for (const enlace of antes.reverse()) {
    try {
      return await ponerEnlace(enlace)
    } catch (e) {
      if (!(e instanceof NoSePudo) || ![e.regla, e.codigo].some((x) => x && NO_SE_DA.includes(x))) throw e
    }
  }
  await ponerEnlace(ultimo)
}

/** Abrirla, pausarla o apagarla. Lo que falte por guardar va antes: se publica lo que se está viendo. */
export async function publicaEnElMotor(estado: Publicacion['estado'], nombre: string): Promise<void> {
  window.clearTimeout(reloj)
  if (lo()) {
    await guarda()
    if (lo() || fallo) throw new NoSePudo(NO[estado], 'Todavía no se guarda lo que cambiaste. Inténtalo otra vez.', SIN_RESPUESTA)
  }
  if (!llegado) throw new NoSePudo(NO[estado], 'Todavía no llega cómo se reserva. Inténtalo otra vez.', SIN_RESPUESTA)
  if (estado === 'pausada') return pausar(true)
  if (estado === 'apagada') return publicar(false)
  if (llegado.enlace === null) await conEnlace(nombre)
  return llegado.estado === 'pausada' ? pausar(false) : publicar(true)
}
