import type { CaraDeTarjeta, CaraGuardada, ComoVaLaTarjeta, ProgramaDeTarjeta, ProgramaGuardado, RegistroDeTarjetas, RenglonDelRegistro } from '@morphiqpos/contracts'
import { useEffect, useMemo, useSyncExternalStore } from 'react'

import { useCarta } from '~/site/carta'
import { seccionesDeAlla, traerCarta } from '~/site/datos/carta-viva'
import { comando } from '~/site/datos/comandos/comando'
import { porQueNoLlega } from '~/site/datos/contesta'
import { traerFrecuentes } from '~/site/datos/frecuentes-vivos'
import { esDeGesto, NoSePudo } from '~/site/datos/gesto'
import { FalloMotor, pedir, SIN_RESPUESTA, type Accion } from '~/site/datos/motor'
import { useSoloLaVe } from '~/site/datos/puestos'
import { frecuentesDelMotor, ponerFrecuentesDelMotor } from '~/site/frecuentes'
import { alCambiarConexion, enLinea } from '~/site/idavuelta'
import { personaActual } from '~/site/persona'
import type { AlFinal, Contesto } from '~/site/se-guarda'
import { avisar } from '~/ui/aviso'

import type { Armar, DelRegistro, Todo } from '../armar'
import { leerCara, type Guardado } from '../cara/estilos'
import { DE_FABRICA } from './programa'
import type { Premio, Programa } from './tipos'
import type { ComoVa } from './vista'

// CONFIGURACIÓN → CLIENTE FRECUENTE, GUARDADA EN EL MOTOR: encenderla, sus reglas y cómo se ve. La pantalla lo cambia al instante; aquí se
// junta lo que se toca seguido y se manda de uno en uno, con su versión: si alguien más la cambió mientras tanto, no se le pisa.
//
// «Cómo va» se pide sólo al abrir esa pestaña. Nada pregunta por reloj.

/** Lo que se toca seguido va en un solo envío (ms). */
const JUNTA = 600

type DeAhora = Readonly<{
  de?: string
  programa: Programa | null
  cara: Guardado | null
  porque: string | null
  comoVa: ComoVa | null
  registro: readonly DelRegistro[]
  /** Desde dónde siguen los de antes. */
  sigue: string | null
  pregunta: Armar['pregunta']
}>
const NADA: DeAhora = { programa: null, cara: null, porque: null, comoVa: null, registro: [], sigue: null, pregunta: null }
let v = NADA
const oyentes = /* @__PURE__ */ new Set<() => void>()
const yo = () => personaActual()?.id
const deAhora = () => (v.de === yo() ? v : NADA)
function pon(c: Partial<DeAhora>) {
  if (!oyentes.size) return
  v = { ...deAhora(), ...c, de: yo() }
  oyentes.forEach((o) => o())
}

// ─── Leer ───────────────────────────────────────────────────────────────────

/** Lo último que dijo el servidor. */
type Llegado<T> = Readonly<{ es: T; version: number }>
let reglas: Llegado<Programa> | null = null
let diseno: Llegado<Guardado> | null = null
let guardando: Promise<unknown> = Promise.resolve()
/** Cada cambio de aquí: lo que se había pedido antes ya no dice cómo está. */
let cambios = 0
let lecturas = 0

const deReglas = ({ programa, version }: ProgramaGuardado): Llegado<Programa> => ({ es: { ...programa, fuera: programa.fuera as Programa['fuera'], caducaDesde: null }, version })
const deDiseno = ({ cara, version }: CaraGuardada): Llegado<Guardado> => ({ es: leerCara(cara), version })

async function traerLoPuesto() {
  const esta = ++lecturas
  const de = yo()
  await guardando
  const iban = cambios
  try {
    const [p, c] = await Promise.all([pedir<ProgramaGuardado>('programa-de-tarjeta'), pedir<CaraGuardada>('cara-de-tarjeta')])
    if (esta !== lecturas || iban !== cambios || yo() !== de) return
    reglas = deReglas(p.datos)
    diseno = deDiseno(c.datos)
    pon({ programa: reglas.es, cara: diseno.es, porque: null })
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    // Lo que ya se veía se queda.
    if (esta === lecturas && !deAhora().programa) pon({ porque: porQueNoLlega(e) })
  }
}

const comoEsta = ({ regaladoCentavos, consumidoCentavos, revisar, codigos: _, ...x }: ComoVaLaTarjeta): ComoVa => ({
  ...x,
  regalado: regaladoCentavos,
  consumido: consumidoCentavos,
  revisar: revisar.map(({ tarjeta, ...r }) => ({ ...r, ...(tarjeta !== null && { tarjeta }) })),
})
const quienFue = ({ quien, autorizo, como }: RenglonDelRegistro) => (quien === null ? (como === 'ticket' ? 'Con su ticket' : 'sistema') : autorizo && autorizo !== quien ? `${quien}, con permiso de ${autorizo}` : quien)
const comoRenglon = (r: RenglonDelRegistro): DelRegistro => ({
  id: r.id,
  cuando: Date.parse(r.cuando),
  que: r.que,
  de: r.de,
  cuanto: r.cuanto,
  tarjeta: r.nombre,
  quien: quienFue(r),
  ...(r.premio !== null && { premio: { nombre: r.premio } }),
  ...(r.motivo !== null && { motivo: r.motivo }),
})
let vaAbierta = false
let vueltas = 0
async function traerVa() {
  const esta = ++vueltas
  const de = yo()
  try {
    const [va, r] = await Promise.all([pedir<ComoVaLaTarjeta>('como-va-la-tarjeta'), pedir<RegistroDeTarjetas>('registro-de-tarjetas', { desde: null })])
    if (esta === vueltas && yo() === de) pon({ comoVa: comoEsta(va.datos), registro: r.datos.renglones.map(comoRenglon), sigue: r.datos.sigue, porque: null })
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    if (esta === vueltas && !deAhora().comoVa) pon({ porque: porQueNoLlega(e) })
  }
}
async function traerMas() {
  const { sigue: desde, registro } = deAhora()
  if (!desde) return
  const esta = ++vueltas
  const de = yo()
  try {
    const { datos } = await pedir<RegistroDeTarjetas>('registro-de-tarjetas', { desde })
    if (esta === vueltas && yo() === de) pon({ registro: [...registro, ...datos.renglones.map(comoRenglon)], sigue: datos.sigue })
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    avisar({ titulo: 'No llegaron los de antes', detalle: porQueNoLlega(e), tono: 'alerta' })
  }
}

const callar = (e: unknown) => {
  if (!(e instanceof FalloMotor)) throw e
}
const alVolver = () => {
  if (document.hidden || !enLinea()) return
  void traerLoPuesto()
  if (vaAbierta) void traerVa()
}
let dejar: (() => void) | undefined
function suscribir(o: () => void) {
  oyentes.add(o)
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
    void traerLoPuesto()
    // Viene de editar la carta: hay que volver a saber cómo se llaman allá sus secciones.
    if (!seccionesDeAlla().length) void traerCarta().catch(callar)
  }
  return () => {
    oyentes.delete(o)
    if (oyentes.size) return
    dejar?.()
    dejar = undefined
    // Se fue sin contestar: se queda como estaba.
    v.pregunta?.di(false)
    v = NADA
  }
}

// ─── Guardar ────────────────────────────────────────────────────────────────

/** Lo que el servidor no guarda, ni se ve: así escribirlo no detiene lo demás. */
const limpio = (s: string) => s.replace(/[\p{C}<>]/gu, '')
const suNombre = (x: Premio): Premio => ({ ...x, nombre: limpio(x.nombre).trim() || 'Premio' })
const paraAlla = ({ caducaDesde: _, ...p }: Programa) =>
  ({ ...p, visitas: { ...p.visitas, premios: p.visitas.premios.map(suNombre) }, puntos: { ...p.puntos, premios: p.puntos.premios.map(suNombre) } }) as ProgramaDeTarjeta
const suCara = ({ diseno: cual, cambios: c }: Guardado): CaraDeTarjeta => ({ diseno: cual, cambios: { ...c, ...(c.frase !== undefined && { frase: limpio(c.frase) }) } }) as CaraDeTarjeta

type Oye = (datos: unknown) => void
const guardarReglas = /* @__PURE__ */ comando('guardarProgramaDeTarjeta', {
  ruta: 'guardar-programa-de-tarjeta' satisfies Accion,
  nombre: 'fidelidad.guardar',
  arma: (p: Programa, version: number, enterado: boolean, oye: Oye) => ({ sobre: 'reglas', cuerpo: { programa: paraAlla(p), version, ...(enterado && { enterado }) }, si: 'Las reglas de la tarjeta se guardaron', no: 'Las reglas no se guardaron', contesta: oye }),
  luego: () => undefined,
})
const guardarDiseno = /* @__PURE__ */ comando('guardarCaraDeTarjeta', {
  ruta: 'guardar-cara-de-tarjeta' satisfies Accion,
  nombre: 'fidelidad.guardar_cara',
  arma: (g: Guardado, version: number, oye: Oye) => ({ sobre: 'cara', cuerpo: { cara: suCara(g), version }, si: 'El diseño de la tarjeta se guardó', no: 'El diseño no se guardó', contesta: oye }),
  luego: () => undefined,
})
const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Le cambia lo juntado a alguien: se dice a cuántos y se decide ahí. */
const pregunta = (frase: string) =>
  new Promise<boolean>((di) => {
    // Ya no está la pantalla para preguntarlo.
    if (!oyentes.size) return di(false)
    pon({ pregunta: { frase, di: (si) => (pon({ pregunta: null }), di(si)) } })
  })
async function mandarReglas(p: Programa): Promise<boolean> {
  const manda = async (enterado: boolean) => {
    let queda: ProgramaGuardado | undefined
    const { version } = reglas!
    await guardarReglas(p, version, enterado, (d) => (queda = d as ProgramaGuardado))
    // Se ve lo que se escribió, no como quedó recortado: si no, el campo brinca mientras se escribe.
    reglas = { es: p, version: queda?.version ?? version + 1 }
  }
  try {
    await manda(false)
  } catch (e) {
    if (!(e instanceof NoSePudo) || e.regla !== 'cambia-lo-juntado') throw e
    if (!(await pregunta(e.detalle))) return false
    await manda(true)
  }
  const s = frecuentesDelMotor()
  if (!s || s.encendido !== p.encendido) void traerFrecuentes()
  else ponerFrecuentesDelMotor({ ...s, enCobrar: p.enCobrar, como: p.como, canjea: p.canjea, cuantas: p.visitas.cuantas })
  return true
}
async function mandarDiseno(g: Guardado): Promise<boolean> {
  let queda: CaraGuardada | undefined
  const { version } = diseno!
  await guardarDiseno(g, version, (d) => (queda = d as CaraGuardada))
  diseno = { es: g, version: queda?.version ?? version + 1 }
  const s = frecuentesDelMotor()
  if (s) ponerFrecuentesDelMotor({ ...s, cara: suCara(g) })
  return true
}

const SIN_RED: Contesto = { como: 'no', titulo: 'No se guardó', detalle: 'No hay conexión. Inténtalo cuando vuelva.' }
/** Espera a que se deje de tocar, y a que acabe lo de antes. Lo que después se volvió a cambiar va con lo último. */
function porTurnos<T>(hay: () => Llegado<T> | null, manda: (x: T) => Promise<boolean>) {
  let turno = 0
  return (x: T): Promise<AlFinal> => {
    const mio = ++turno
    const de = yo()
    const antes = guardando
    const va = (async (): Promise<AlFinal> => {
      await new Promise((listo) => window.setTimeout(listo, JUNTA))
      await antes
      // Lo cambió alguien que ya no está: no sale a nombre de otra persona.
      if (mio !== turno || yo() !== de || !hay()) return null
      if (igual(hay()!.es, x)) return true
      try {
        if (await manda(x)) return true
        volver()
        return 'nada'
      } catch (e) {
        if (!esDeGesto(e)) throw e
        // Sin red se queda como se dejó, para «Reintentar».
        if (e instanceof NoSePudo && e.codigo === SIN_RESPUESTA) return SIN_RED
        // Dijo que no, o no se sabe: se ve lo que de verdad hay, y se dice por qué.
        turno++
        volver()
        window.setTimeout(() => void traerLoPuesto())
        return { como: 'no', titulo: e.titulo, detalle: e.detalle }
      }
    })()
    guardando = va.catch(() => undefined)
    return va
  }
}
const volver = () => {
  cambios++
  if (reglas && diseno) pon({ programa: reglas.es, cara: diseno.es })
}
const conReglas = /* @__PURE__ */ porTurnos(() => reglas, mandarReglas)
const conDiseno = /* @__PURE__ */ porTurnos(() => diseno, mandarDiseno)

async function guarda({ programa, cara }: Todo): Promise<AlFinal> {
  const { programa: p, cara: c } = deAhora()
  if (!p || !c || !reglas || !diseno) return 'nada'
  cambios++
  pon({ programa, cara })
  const son = await Promise.all([
    // También lo que ya se había cambiado y no salió: «Reintentar» es esto.
    ...(programa === p && igual(programa, reglas.es) ? [] : [conReglas(programa)]),
    ...(cara === c && igual(cara, diseno.es) ? [] : [conDiseno(cara)]),
  ])
  // Si algo no quedó, eso es lo que se dice.
  return son.find((x) => x !== true && x !== null) ?? (son.length > 0 && son.every((x) => x === null) ? null : true)
}

export function useArmarVivo(va: boolean): Armar {
  const de = useSyncExternalStore(suscribir, deAhora)
  const soloVe = useSoloLaVe()
  const carta = useCarta()
  const secciones = useMemo(() => seccionesDeAlla() as Armar['secciones'], [carta])
  useEffect(() => {
    vaAbierta = va
    if (va) void traerVa()
    return () => void (vaAbierta = false)
  }, [va])
  return useMemo(() => {
    const espera = !de.programa || !de.cara
    // Mientras llega, lo que ya se sabía: así la tarjeta no aparece con otro diseño.
    const s = espera ? frecuentesDelMotor() : null
    return {
      a: { programa: de.programa ?? (s ? { ...DE_FABRICA, encendido: s.encendido, como: s.como, visitas: { ...DE_FABRICA.visitas, cuantas: s.cuantas } } : DE_FABRICA), cara: de.cara ?? leerCara(s?.cara ?? null) },
      espera,
      porque: de.porque,
      soloVe,
      secciones,
      guarda,
      comoVa: de.comoVa,
      registro: de.registro,
      movimientos: [],
      deQuien: (tarjeta) => tarjeta || 'Una tarjeta borrada',
      quien: (x) => x,
      mas: de.sigue ? () => void traerMas() : null,
      pregunta: de.pregunta,
    }
  }, [de, soloVe, secciones])
}
