import { comandaDe, enCocina, LLEGADAS } from '~/data/cocina'

import { avisaFuera } from './avisos-fuera'
import { esMia } from './cocina-avisa'
import { alCambiarConexion, enLinea, ENVIO, relojes, SIN_RED, SIN_RESPUESTA } from './idavuelta'
import { enPapeles, miEstacion, TODO } from './mi-estacion'
import { personaActual } from './persona'
import { prefs, type RitmoCocina } from './prefs'
import { rutaActual } from './router'
import { alCambiarSesion, entraComanda, falloEnvio, latir, llegoComanda, llegoSinAvisar, reintentarEnvio, rondaAbierta, sacarComanda, servirComanda, sesion, terminarPiezas, tomarComanda } from './sesion'

// EL OTRO LADO, SIMULADO. No hay servidor: esto hace de red, de cocina y del resto del salón, con tiempos de
// restaurante, para que el POS se vea y se sienta real. Sólo llama a las mismas acciones de la sesión que usaría
// una respuesta de verdad (`llegoComanda`, `falloEnvio`, `tomarComanda`, `sacarComanda`, `servirComanda`).
//
// · LA RED lleva cada comanda que sale y trae la respuesta. Qué contesta lo decide el panel («Cocina, terminal y red»):
//   recibe, no contesta, o recibe pero su respuesta se pierde. Sin conexión no sale: sale sola al volver la red.
// · LA COCINA trabaja mientras nadie la opera desde aquí (fuera de la pantalla de Cocina y sin un cocinero dentro):
//   toma la comanda, saca sus piezas una por una y la pone en el pase.
// · EL SALÓN: los demás meseros sirven lo suyo cuando sale, y, con Cocina abierta, mandan comandas nuevas.

/** Tiempos de la cocina y del salón (ms). «Demostración» deja ver un pedido completo en veinte segundos. */
const RITMOS: Record<RitmoCocina, { ver: number; pieza: number; sale: number; sirve: [number, number]; llega: number }> = {
  demo: { ver: 4500, pieza: 5500, sale: 2600, sirve: [9000, 16_000], llega: 13_000 },
  real: { ver: 20_000, pieza: 150_000, sale: 30_000, sirve: [40_000, 90_000], llega: 240_000 },
}
/** Lo que ya estaba en cocina al abrir no sale todo junto: la primera a los doce segundos, y una tras otra. */
const PRIMERA = 12_000
const ENTRE = 9000
const PASO = 400

const azar = (a: number, b: number) => a + Math.random() * (b - a)
const cerca = (ms: number) => ms * azar(0.8, 1.25)

/** ¿Alguien opera la cocina desde este aparato, o el modo automático está apagado? Entonces la simulada no toca nada. */
const cocinaEnMano = () => !prefs().modoAutomatico || rutaActual() === 'cocina' || personaActual()?.rol === 'cocina'

export function arrancarCocinaSimulada() {
  const r = relojes()
  /** Qué intento de cada comanda ya lleva la red. */
  const llevados = new Map<string, number>()
  /** Cuándo le toca el siguiente paso a cada comanda en cocina, y cuándo la sirven. */
  const toca = new Map<string, number>()
  const sirven = new Map<string, number>()
  let enMano = cocinaEnMano()
  let llegadas = 0
  let proximaLlegada = 0
  let latido = Date.now()

  // ── La red ──
  function red() {
    for (const c of sesion().cocina) {
      const e = c.envio
      if (e?.fase !== 'enviando' || llevados.get(c.id) === e.intento) continue
      llevados.set(c.id, e.intento)
      const { id } = c
      const { intento } = e
      const sigue = (f: () => void) => () => {
        const x = sesion().cocina.find((y) => y.id === id)
        if (x?.envio?.fase === 'enviando' && x.envio.intento === intento) f()
      }
      if (!enLinea()) {
        r.luego(SIN_RED, sigue(() => falloEnvio(id, 'sinConexion')))
        continue
      }
      // Reintentar siempre llega: lo que se prueba es que la misma comanda no se haga dos veces.
      const contesta = intento === 1 ? prefs().simCocina : 'recibe'
      if (contesta === 'recibe') r.luego(ENVIO, sigue(() => llegoComanda(id)))
      else {
        if (contesta === 'respuestaPerdida') r.luego(ENVIO * 0.6, sigue(() => llegoSinAvisar(id)))
        r.luego(SIN_RESPUESTA, sigue(() => falloEnvio(id, 'sinRespuesta')))
      }
    }
  }
  /** Al volver la red, lo que se quedó sin salir sale solo. */
  function alVolver() {
    if (!enLinea()) return
    for (const c of sesion().cocina) if (c.envio?.fase === 'fallo' && c.envio.fallo === 'sinConexion') reintentarEnvio(c.id)
  }

  // ── La cocina y el salón ──
  function paso() {
    const ahora = Date.now()
    const t = RITMOS[prefs().ritmoCocina]
    const mano = cocinaEnMano()
    // Al soltar la cocina, la simulada no hace de golpe todo lo que se le juntó: retoma una por una.
    if (enMano && !mano) {
      let k = 0
      for (const c of sesion().cocina) if (enCocina(c)) toca.set(c.id, ahora + 2500 + k++ * 1800)
    }
    enMano = mano
    // Con la vista por estación abierta, las demás siguen cocinando: la suya la lleva quien está aquí.
    const mia = mano && prefs().modoAutomatico && rutaActual() === 'cocina' && enPapeles() ? miEstacion() : TODO

    for (const c of sesion().cocina) {
      if (mia !== TODO && enCocina(c)) {
        const ajena = c.piezas.find((p) => !p.hecha && p.estacion !== mia)
        const cuando = toca.get(c.id)
        if (cuando === undefined) toca.set(c.id, ahora + cerca(t.pieza) * 2)
        else if (ajena && ahora >= cuando) {
          terminarPiezas(c.id, [ajena.id])
          toca.set(c.id, ahora + cerca(t.pieza) * 2)
        }
      } else if (enCocina(c) && !mano) {
        const cuando = toca.get(c.id)
        if (cuando === undefined) toca.set(c.id, ahora + cerca(c.vista ? t.pieza : t.ver))
        else if (ahora >= cuando) {
          const falta = c.piezas.find((p) => !p.hecha)
          if (!c.vista) {
            tomarComanda(c.id)
            toca.set(c.id, ahora + cerca(t.pieza))
          } else if (falta) {
            terminarPiezas(c.id, [falta.id])
            toca.set(c.id, ahora + (c.piezas.filter((p) => !p.hecha).length > 1 ? cerca(t.pieza) : t.sale))
          } else sacarComanda(c.id)
        }
      }
      // En el pase: la de otro mesero se la lleva él; la de quien está aquí lo espera.
      if (prefs().modoAutomatico && c.salio && !c.servida && !esMia(c)) {
        const cuando = sirven.get(c.id)
        if (cuando === undefined) sirven.set(c.id, ahora + azar(...t.sirve))
        else if (ahora >= cuando) {
          sirven.delete(c.id)
          servirComanda(c.id)
        }
      } else sirven.delete(c.id)
    }

    // Con Cocina abierta, los otros meseros siguen mandando (panel → «Otros meseros mandan comandas»).
    if (prefs().modoAutomatico && rutaActual() === 'cocina' && prefs().llegadas && llegadas < LLEGADAS.length) {
      if (!proximaLlegada) proximaLlegada = ahora + t.llega
      // Con la pantalla oculta no entran (nadie las ve), salvo que el aparato avise en segundo plano.
      else if (ahora >= proximaLlegada && (document.visibilityState === 'visible' || avisaFuera())) {
        const l = LLEGADAS[llegadas++]
        entraComanda(comandaDe(l.mesa, 0, l.recetas, { id: rondaAbierta(sesion(), l.mesa), tomada: false }))
        proximaLlegada = ahora + t.llega
      }
    } else proximaLlegada = 0

    // Los minutos de espera de las mesas se vuelven a contar dos veces por minuto.
    if (ahora - latido > 30_000) {
      latido = ahora
      latir()
    }
  }

  // Lo que ya estaba en cocina al abrir: escalonado, para que lo primero que pase se alcance a ver.
  const ahora = Date.now()
  sesion()
    .cocina.filter(enCocina)
    .forEach((c, k) => toca.set(c.id, ahora + PRIMERA + k * ENTRE))

  const sinSesion = alCambiarSesion(red)
  const sinConexion = alCambiarConexion(alVolver)
  const reloj = window.setInterval(paso, PASO)
  red()
  return () => {
    sinSesion()
    sinConexion()
    window.clearInterval(reloj)
    r.cancelar()
  }
}
