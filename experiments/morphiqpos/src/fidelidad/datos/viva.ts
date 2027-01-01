import type { CuentaPorSumar, EnlaceDeTarjeta, MovimientoDeTarjeta, PremioEnLaCuenta, TarjetaALaVista, TarjetaEncontrada, TarjetaHecha, TarjetaLeida as Leida } from '@morphiqpos/contracts'
import { useMemo, useSyncExternalStore } from 'react'

import { comando } from '~/site/datos/comandos/comando'
import { oir, porQueNoLlega } from '~/site/datos/contesta'
import { nombreDeMesa } from '~/site/datos/estado'
import { esDeGesto, NoSePudo } from '~/site/datos/gesto'
import { claveNueva } from '~/site/datos/intentos'
import { FalloMotor, pedir, type Accion } from '~/site/datos/motor'
import { anotarSiHayDescuento, enElServidor, releer } from '~/site/datos/ordenes-vivas'
import { alCambiarConexion, enLinea } from '~/site/idavuelta'
import { personaActual } from '~/site/persona'

import { DICE } from '../textos'

import type { DeAtender, EnCuenta } from './puerta'
import type { Encontrada } from './tarjetas'
import type { Cuenta, Hecho, No, PorqueNo, R } from './tipos'
import type { LoMio } from './vista'

// LA TARJETA EN LA MANO, CON EL SERVIDOR. Aquí no se suma nada: qué cuenta, cuánto y con el permiso de quién lo contesta él.
//
// · Se pide al buscar, al tomar una, al volver a la pestaña o a la conexión con ella en la mano, y después de cada cambio. Nunca por reloj.
// · Vive en memoria, sólo mientras se está enseñando y para quien la pidió. Nada de esto se escribe en el aparato: por eso ni el código
//   leído ni el nombre pasan por datos/intentos.ts.

/** Se deja de teclear este rato antes de buscar (ms). */
const AL_TECLEAR = 250

type DeAhora = Readonly<{
  de?: string
  tarjeta: LoMio | null
  cuentas: readonly Cuenta[]
  /** Lo que sumaría cada una, por su id. */
  suman: ReadonlyMap<string, number>
  halladas: readonly Encontrada[]
  buscando: boolean
  noBusco?: No
}>
const NADA: DeAhora = { tarjeta: null, cuentas: [], suman: /* @__PURE__ */ new Map(), halladas: [], buscando: false }
let v = NADA
const oyentes = /* @__PURE__ */ new Set<() => void>()
const yo = () => personaActual()?.id
/** Lo de la persona de antes no es de quien sigue. */
const deAhora = () => (v.de === yo() ? v : NADA)
function pon(c: Partial<DeAhora>) {
  if (!oyentes.size) return
  v = { ...deAhora(), ...c, de: yo() }
  oyentes.forEach((o) => o())
}

const alVolver = () => {
  const { tarjeta } = deAhora()
  // Si no llega, se queda lo que ya se veía.
  if (tarjeta && !document.hidden && enLinea()) void traerSuya(tarjeta.id).catch(callar)
}
const callar = (e: unknown) => {
  if (!(e instanceof FalloMotor)) throw e
}
let dejar: (() => void) | undefined
function suscribir(o: () => void) {
  if (!dejar) {
    let habia = enLinea()
    document.addEventListener('visibilitychange', alVolver)
    const sinConexion = alCambiarConexion(() => {
      const hay = enLinea()
      if (hay && !habia) alVolver()
      habia = hay
    })
    dejar = () => {
      document.removeEventListener('visibilitychange', alVolver)
      sinConexion()
    }
  }
  oyentes.add(o)
  return () => {
    oyentes.delete(o)
    if (oyentes.size) return
    dejar?.()
    dejar = undefined
    v = NADA
  }
}

// ─── Leer ───────────────────────────────────────────────────────────────────

/** Lo que contestó, o nulo si ya está otra persona. */
async function leer<T>(ruta: Accion, cuerpo: object = {}): Promise<T | null> {
  const de = yo()
  const { datos } = await pedir<T>(ruta, cuerpo)
  return yo() === de ? datos : null
}
const comoMia = ({ id, nombre, alta, avance, vence, historia, porRegresar }: TarjetaALaVista): LoMio => ({
  id,
  // Con éstos se hace su código: al punto de venta no llegan.
  llave: '',
  secreto: '',
  nombre,
  alta: Date.parse(alta),
  avance,
  vence: vence === null ? null : Date.parse(vence),
  historia: historia.map(({ premio, cuando, ...x }) => ({ ...x, cuando: Date.parse(cuando), ...(premio !== null && { premio }) })),
  ...(porRegresar && { porRegresar }),
})
const comoCuenta = ({ cuentaId, mesa, cuando, consumoCentavos }: CuentaPorSumar): Cuenta => ({ folio: cuentaId, mesa: mesa === null ? 'Para llevar' : nombreDeMesa(mesa), cuando: Date.parse(cuando), consumo: consumoCentavos, rebaja: 0, llevar: mesa === null, por: {}, pase: '' })

let tomas = 0
/** Esa tarjeta y las cuentas que se le pueden sumar, juntas: la pantalla no la enseña a medias. */
async function traerSuya(id: string) {
  const esta = ++tomas
  const [suya, cuentas] = await Promise.all([leer<TarjetaALaVista>('tarjeta', { tarjeta: id }), leer<readonly CuentaPorSumar[]>('cuentas-por-sumar')])
  if (esta !== tomas || !suya || !cuentas) return
  pon({ tarjeta: comoMia(suya), cuentas: cuentas.map(comoCuenta), suman: new Map(cuentas.map((c) => [c.cuentaId, c.suma])) })
}

/** Lo mismo que entiende el servidor: el teléfono completo, sus últimas cuatro o tres letras. Lo demás no se pregunta. */
function seBusca(texto: string) {
  const cifras = texto.replace(/\D/g, '').length
  return cifras ? cifras === 4 || cifras === 10 : (texto.match(/\p{L}/gu) ?? []).length >= 3
}
let reloj = 0
let busquedas = 0
function busca(texto: string) {
  window.clearTimeout(reloj)
  const esta = ++busquedas
  if (!seBusca(texto)) {
    if (v.halladas.length || v.buscando || v.noBusco) pon({ halladas: [], buscando: false, noBusco: undefined })
    return
  }
  pon({ buscando: true })
  reloj = window.setTimeout(async () => {
    try {
      const halladas = await leer<readonly TarjetaEncontrada[]>('buscar-tarjeta', { texto: texto.trim() })
      if (esta === busquedas && halladas) pon({ halladas, buscando: false, noBusco: undefined })
    } catch (e) {
      const noBusco = comoNo(e)
      if (esta === busquedas) pon({ halladas: [], buscando: false, noBusco })
    }
  }, AL_TECLEAR)
}

// ─── Por qué no ─────────────────────────────────────────────────────────────

const LO_DICE_AQUI = (porque: string | undefined): porque is PorqueNo => porque !== undefined && Object.hasOwn(DICE, porque)
/** Lo que dijo el servidor, con las palabras de la pantalla si las tiene y, si no, con las suyas. */
export function comoNo(e: unknown): No {
  if (e instanceof NoSePudo) return porque(e, e.dato, e.detalle)
  if (e instanceof FalloMotor) return porque(e, e.mas.dato, porQueNoLlega(e))
  if (esDeGesto(e)) return { ok: false, porque: 'fallo', frase: e.detalle, nose: true }
  throw e
}
function porque({ regla }: { regla?: string }, dato: string | number | undefined, frase: string): No {
  if (regla === 'PIN_DE_GERENCIA_REQUERIDO') return { ok: false, porque: 'pide-permiso' }
  if (regla === 'CLIENTE_YA_ESTA') return { ok: false, porque: 'ya-esta' }
  if (LO_DICE_AQUI(regla)) return { ok: false, porque: regla, ...(dato !== undefined && { dato }) }
  return { ok: false, porque: 'fallo', frase }
}

// ─── Lo que se le pide al servidor ──────────────────────────────────────────

const luego = () => {
  const { tarjeta } = deAhora()
  return tarjeta ? traerSuya(tarjeta.id) : undefined
}
type Oye = (datos: unknown) => void
type P<K extends keyof DeAtender> = Parameters<Extract<DeAtender[K], (...args: never[]) => unknown>>[0]
const conLectura = (lectura?: string) => (lectura ? { lectura } : {})

const sumar = /* @__PURE__ */ comando('sumarATarjeta', {
  ruta: 'sumar-a-tarjeta',
  nombre: 'fidelidad.sumar',
  arma: ({ tarjeta, cuenta, lectura }: P<'sumar'>, oye: Oye) => ({ sobre: cuenta, cuerpo: { tarjeta, cuentaId: cuenta, ...conLectura(lectura) }, si: 'La cuenta se sumó a la tarjeta', no: 'La cuenta no se sumó', contesta: oye }),
  luego,
})
const aMano = /* @__PURE__ */ comando('sumarAMano', {
  ruta: 'sumar-a-mano',
  nombre: 'fidelidad.sumar_a_mano',
  arma: ({ tarjeta, cuanto, motivo, intento }: P<'aMano'>, oye: Oye) => ({ sobre: intento, cuerpo: { tarjeta, cuanto, motivo: motivo.trim() }, si: 'Se sumó a mano en la tarjeta', no: 'No se sumó a mano', contesta: oye }),
  luego,
})
const canjear = /* @__PURE__ */ comando('canjearPremio', {
  ruta: 'canjear-premio',
  nombre: 'fidelidad.canjear',
  arma: ({ tarjeta, premio, lectura, vio, intento }: P<'canjear'>, oye: Oye) => ({ sobre: intento, cuerpo: { tarjeta, premio, vio, ...conLectura(lectura) }, si: 'El premio se entregó', no: 'El premio no se entregó', contesta: oye }),
  luego,
})
const enCuenta = /* @__PURE__ */ comando('usarPremioEnCuenta', {
  ruta: 'premio-en-la-cuenta',
  nombre: 'fidelidad.premio_en_cuenta',
  arma: ({ mesa, linea, platillo, tarjeta, premio, lectura, vio, intento }: P<'canjear'> & EnCuenta, oye: Oye) => {
    const { cuentaId, lineaId } = enElServidor(mesa, linea)
    return {
      sobre: intento,
      cuerpo: { cuentaId, lineaId, tarjeta, premio, vio, ...conLectura(lectura) },
      si: `${platillo} va por su tarjeta: no se cobra`,
      no: `${platillo} se sigue cobrando`,
      contesta: (datos: unknown) => oye((datos as PremioEnLaCuenta).tarjeta),
    }
  },
  luego: () => Promise.all([releer(), luego()]),
})
const deshacer = /* @__PURE__ */ comando('deshacerDeTarjeta', {
  ruta: 'deshacer-de-tarjeta',
  nombre: 'fidelidad.deshacer',
  arma: ({ movimiento }: P<'deshacer'>, oye: Oye) => ({ sobre: movimiento, cuerpo: { movimiento }, si: 'Se deshizo en la tarjeta', no: 'No se deshizo en la tarjeta', contesta: oye }),
  luego,
})
const cambiarEnlace = /* @__PURE__ */ comando('cambiarEnlaceDeTarjeta', {
  ruta: 'cambiar-enlace-de-tarjeta',
  nombre: 'fidelidad.cambiar_enlace',
  arma: (tarjeta: string) => ({ sobre: tarjeta, cuerpo: { tarjeta }, si: 'El enlace de la tarjeta cambió', no: 'El enlace de la tarjeta no cambió' }),
  // El nuevo lo pide quien lo cambió, para enseñarlo.
  luego: () => undefined,
})
type DeQuien = Readonly<{ cliente: string } | { nombre: string; telefono: string }>
const hacer = /* @__PURE__ */ comando('hacerTarjeta', {
  ruta: 'hacer-tarjeta',
  nombre: 'fidelidad.hacer',
  arma: (de: DeQuien, oye: Oye) => ({ sobre: 'cliente' in de ? de.cliente : 'nueva', cuerpo: de, si: 'La tarjeta quedó hecha', no: 'La tarjeta no se hizo', contesta: oye }),
  // Quien la pidió la trae enseguida; si sólo se supo después, se busca.
  luego: () => undefined,
})

/** El comando va primero y sin esperar a nada: así alcanza el PIN de quien autoriza (datos/gesto.ts → conPin). */
async function hecho(hace: (oye: Oye) => Promise<void>): Promise<R<Hecho>> {
  try {
    const m = await oir<MovimientoDeTarjeta>(hace)
    // Se perdió la respuesta y al preguntar resultó que sí pasó: la tarjeta que se ve ya lo tiene.
    if (!m) return { ok: false, porque: 'fallo', frase: 'Sí se hizo. Así quedó su tarjeta.' }
    return { ok: true, movimiento: m.movimiento, cuanto: m.cuanto, saldo: m.saldo, gano: m.gano.map((x) => ({ ...x, costo: 0 })) }
  } catch (e) {
    return comoNo(e)
  }
}
async function laDe(de: DeQuien): Promise<Readonly<{ ok: true; tarjeta: string }> | No> {
  try {
    const una = await oir<TarjetaHecha>((oye) => hacer(de, oye))
    return una ? { ok: true, tarjeta: una.tarjeta } : { ok: false, porque: 'fallo', frase: 'Ya quedó hecha. Búscala por su teléfono.' }
  } catch (e) {
    return comoNo(e)
  }
}
/** La trae a la mano, con sus cuentas. */
async function tomar(tarjeta: string): Promise<Readonly<{ ok: true; tarjeta: string }> | No> {
  try {
    await traerSuya(tarjeta)
    return { ok: true, tarjeta }
  } catch (e) {
    return comoNo(e)
  }
}
/** Va directo, sin quedar anotado en el aparato: el código dice de quién es la tarjeta, y a los segundos ya no sirve. */
async function leerCodigo(texto: string): Promise<Awaited<ReturnType<DeAtender['leer']>>> {
  try {
    const { datos } = await pedir<Leida>('leer-tarjeta', { texto: texto.trim() }, { clave: claveNueva() })
    return { ok: true, lectura: datos.lectura, tarjeta: datos.tarjeta, hasta: Date.parse(datos.hasta), fijo: datos.fijo }
  } catch (e) {
    return comoNo(e)
  }
}

const NO_LLEGA: No = { ok: false, porque: 'fallo', frase: 'Con las reglas de la tarjeta, esa cuenta no alcanza a sumar.' }
const puertaCon = (de: DeAhora): DeAtender => ({
  busca,
  buscando: de.buscando,
  noBusco: de.noBusco,
  buscar: () => de.halladas,
  leer: leerCodigo,
  async trae({ id, sinTarjeta }) {
    if (!sinTarjeta) return tomar(id)
    const suya = await laDe({ cliente: id })
    return suya.ok ? tomar(suya.tarjeta) : suya
  },
  async alta(datos) {
    const suya = await laDe(datos)
    return suya.ok ? tomar(suya.tarjeta) : suya
  },
  suelta() {
    tomas++
    pon({ tarjeta: null, cuentas: [], suman: NADA.suman })
  },
  async enlace(tarjeta) {
    try {
      const { datos } = await pedir<EnlaceDeTarjeta>('enlace-de-tarjeta', { tarjeta })
      return { ok: true, enlace: `${location.origin}/t#${datos.enlace}` }
    } catch (e) {
      return comoNo(e)
    }
  },
  async cambiaEnlace(tarjeta) {
    try {
      await cambiarEnlace(tarjeta)
      return { ok: true }
    } catch (e) {
      return comoNo(e)
    }
  },
  ver: (id) => (de.tarjeta?.id === id ? de.tarjeta : null),
  cuentas: () => de.cuentas,
  previo({ cuenta }) {
    const cuanto = de.suman.get(cuenta) ?? 0
    return { cuanto, no: cuanto ? null : NO_LLEGA }
  },
  sumar: (p) => hecho((oye) => sumar(p, oye)),
  aMano: (p) => hecho((oye) => aMano(p, oye)),
  canjear: (p) => hecho((oye) => canjear(p, oye)),
  enCuenta: (p) => hecho((oye) => (anotarSiHayDescuento(p.mesa, p.linea), enCuenta(p, oye))),
  deshacer: (p) => hecho((oye) => deshacer(p, oye)),
})

/** La puerta de quien atiende. Cambia cada vez que llega algo: quien la usa se vuelve a dibujar. */
export function usePuertaViva(): DeAtender {
  const de = useSyncExternalStore(suscribir, deAhora)
  return useMemo(() => puertaCon(de), [de])
}
