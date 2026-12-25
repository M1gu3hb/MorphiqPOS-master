import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { alCambiarPrefs, prefs } from './prefs'

// IDA Y VUELTA. En un restaurante casi nada lo termina el aparato que lo pide: la comanda la recibe la cocina, el
// ticket lo saca la impresora, el cobro lo aprueba el banco, el resumen lo entrega la red. Todo eso se cuenta con la
// misma familia de estados, y la pantalla nunca da algo por hecho porque una animación terminó: espera la respuesta.
//
//   quieta ─mandar→ enviando ─llegó→ recibido ─lo tomaron→ encurso ─terminó→ listo
//                       └────────────falló────────────┴→ fallo ─reintentar→ enviando (el mismo trabajo, no otro)
//
// · `enviando`: va en camino; el otro lado todavía no contesta.
// · `recibido`: llegó. La cocina tiene la comanda; la terminal tiene el cobro y espera la tarjeta.
// · `encurso`: alguien ya trabaja en eso. La cocina la tomó; la impresora saca papel; el banco autoriza.
// · `listo`: terminó. Lista para servir; ticket cortado; pago aprobado.
// · `fallo`: se detuvo y dice por qué. «Reintentar» manda el MISMO trabajo con su mismo id: quien lo recibe lo
//   reconoce y no lo hace dos veces (una comanda no se duplica, un cobro no se cobra doble).
//
// Quién la usa (un lado puede saltarse pasos: la impresora no distingue `recibido`):
//   · Cocina: la comanda vive en la sesión (site/sesion.ts) porque se ve desde tres pantallas; `faseDeComanda`.
//   · Impresora: ui/impresora.ts (ronda 4), `faseDeImpresora`.
//   · El recibo por correo y el resumen del corte: `useIdaVuelta` con su otro lado simulado.
//   · Terminal de tarjeta: el cobro vive en la sesión (site/en-terminal.ts), porque sigue aunque se salgan de Cobrar.
//   · La conexión de este aparato: `enLinea`; sin red, lo que se manda falla con `sinConexion` y sale solo al volver.
// Cómo se dibuja está en ui/idavuelta.tsx: el recorrido (origen · trazo punteado · receptor de vidrio) y la línea de
// estado con «Reintentar».

export type Fase = 'enviando' | 'recibido' | 'encurso' | 'listo' | 'fallo'
/** Sin nada en camino. */
export type FaseOQuieta = Fase | 'quieta'

export const CAMINO = ['enviando', 'recibido', 'encurso', 'listo'] as const
/** En qué paso del camino va (0–3); en fallo o quieta, -1. */
export const pasoDe = (f: FaseOQuieta) => (CAMINO as readonly string[]).indexOf(f)
/** Alguien espera una respuesta todavía. */
export const enCamino = (f: FaseOQuieta) => f === 'enviando' || f === 'recibido' || f === 'encurso'

// ─── Un trabajo con ida y vuelta, dentro de un componente ───────────────────

/** Lo que el otro lado contesta, cuando lo sabe. */
export type Respuestas<F extends string> = {
  recibido(): void
  encurso(): void
  listo(): void
  fallo(f: F): void
}
/** El otro lado: recibe el trabajo y contesta cuando sepa. Devuelve cómo dejar de esperarlo. */
export type OtroLado<T, F extends string> = (trabajo: T, r: Respuestas<F>, intento: number) => () => void

export type Vuelta<T, F extends string> = Readonly<{
  fase: FaseOQuieta
  fallo: F | null
  trabajo: T | null
  /** 1 en el primer envío de un trabajo; sube con cada «Reintentar». */
  intento: number
}>

export type ControlVuelta<T, F extends string> = Vuelta<T, F> & {
  /** Hay algo en camino: no se manda otro. */
  ocupada: boolean
  mandar(trabajo: T): void
  /** Manda otra vez el mismo trabajo (sólo desde `fallo`). */
  reintentar(): void
  /** Vuelve a `quieta` y deja de esperar lo que iba en camino. */
  cerrar(): void
}

export const QUIETA = { fase: 'quieta', fallo: null, trabajo: null, intento: 0 } as const

/**
 * Manda un trabajo y le pasa a `cambia` lo que el otro lado contesta. Cada respuesta sólo cuenta para su trabajo y su
 * intento, y sólo hacia adelante: una que llega tarde o fuera de orden se ignora. Devuelve cómo dejar de esperarlo.
 */
export function mandarA<T extends { id: string }, F extends string>(lado: OtroLado<T, F>, trabajo: T, intento: number, cambia: (f: (v: Vuelta<T, F>) => Vuelta<T, F>) => void): () => void {
  let vivo = true
  const si = (de: readonly Fase[], a: Partial<Vuelta<T, F>>) => cambia((v) => (vivo && v.trabajo?.id === trabajo.id && v.intento === intento && (de as readonly string[]).includes(v.fase) ? { ...v, ...a } : v))
  const fin = lado(
    trabajo,
    {
      recibido: () => si(['enviando'], { fase: 'recibido' }),
      encurso: () => si(['enviando', 'recibido'], { fase: 'encurso' }),
      listo: () => si(['enviando', 'recibido', 'encurso'], { fase: 'listo' }),
      fallo: (f) => si(['enviando', 'recibido', 'encurso'], { fase: 'fallo', fallo: f }),
    },
    intento,
  )
  return () => {
    vivo = false
    fin()
  }
}

/** Lleva un trabajo de ida y vuelta, mientras quien lo mandó siga en pantalla. */
export function useIdaVuelta<T extends { id: string }, F extends string>(lado: OtroLado<T, F>): ControlVuelta<T, F> {
  const [estado, setEstado] = useState<Vuelta<T, F>>(QUIETA)
  const cancelar = useRef<(() => void) | null>(null)
  const parar = () => {
    cancelar.current?.()
    cancelar.current = null
  }
  useEffect(() => parar, [])

  const enviar = useCallback(
    (trabajo: T, intento: number) => {
      parar()
      setEstado({ fase: 'enviando', fallo: null, trabajo, intento })
      cancelar.current = mandarA(lado, trabajo, intento, setEstado)
    },
    [lado],
  )

  return {
    ...estado,
    ocupada: enCamino(estado.fase),
    mandar: (t) => (estado.trabajo && estado.fase === 'fallo' && estado.trabajo.id === t.id ? enviar(estado.trabajo, estado.intento + 1) : enviar(t, 1)),
    reintentar: () => {
      if (estado.trabajo && estado.fase === 'fallo') enviar(estado.trabajo, estado.intento + 1)
    },
    cerrar: () => {
      parar()
      setEstado(QUIETA)
    },
  }
}

/** Relojes de un otro lado simulado: `luego(ms, f)` y la manera de cancelarlos todos. */
export function relojes() {
  const ids: number[] = []
  return {
    luego: (ms: number, f: () => void) => void ids.push(window.setTimeout(f, ms)),
    cancelar: () => ids.forEach((id) => window.clearTimeout(id)),
  }
}

// Los id de los trabajos no se repiten entre recargas: quien los recibe recuerda los últimos y no repite uno conocido.
const SESION = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
let serie = 0
/** Un id nuevo para un trabajo (`cobro`, `recibo`…): con él se reintenta sin duplicar. */
export const idDeTrabajo = (clase: string) => `${clase}-${SESION}-${++serie}`

// ─── La conexión de este aparato ────────────────────────────────────────────

const oyentes = new Set<() => void>()
let escucha = false
function suscribir(o: () => void) {
  if (!escucha && typeof window !== 'undefined') {
    escucha = true
    const avisa = () => oyentes.forEach((f) => f())
    window.addEventListener('online', avisa)
    window.addEventListener('offline', avisa)
    alCambiarPrefs(avisa)
  }
  oyentes.add(o)
  return () => void oyentes.delete(o)
}

/** ¿Hay red? La del navegador, o lo que diga el panel («Simular sin conexión»). */
export const hayRed = () => !(typeof navigator !== 'undefined' && navigator.onLine === false) && !prefs().sinConexion

// Con el motor encendido puede haber red y que el servidor no conteste: para quien atiende es lo mismo, sin conexión.
let contesta = true
/** Lo dice quien le pregunta al motor (site/datos/vigia.ts). En la demostración siempre contesta. */
export function ponerContesta(si: boolean) {
  if (si === contesta) return
  contesta = si
  oyentes.forEach((f) => f())
}
/** ¿Se puede mandar algo ahora mismo? */
export const enLinea = () => contesta && hayRed()
export const useEnLinea = () => useSyncExternalStore(suscribir, enLinea, () => true)
/** Avisa cuando cambia la conexión (o cualquier preferencia: quien escucha vuelve a preguntar `enLinea`). */
export const alCambiarConexion = suscribir

// ─── Tiempos de un envío simulado ───────────────────────────────────────────

/** Lo que tarda en llegar algo y en volver la respuesta, en una red de restaurante (ms). Se alcanza a ver el viaje. */
export const ENVIO = 1200
/** Lo que un POS aguanta sin respuesta antes de decirlo. */
export const SIN_RESPUESTA = 3200
/** Sin red se sabe casi de inmediato: no hay a quién esperar. */
export const SIN_RED = 380

// ─── Un envío simple ────────────────────────────────────────────────────────

export type FalloEnvioSimple = 'sinConexion'
/**
 * El otro lado de un mensaje que sale de aquí (el recibo por correo, el ticket o el resumen del corte por WhatsApp):
 * sólo contesta «entregado» o no contesta. De ejemplo: con red llega; sin red se sabe casi al instante.
 */
export const envioSimulado: OtroLado<{ id: string }, FalloEnvioSimple> = (_t, r) => {
  const k = relojes()
  if (enLinea()) k.luego(ENVIO, r.listo)
  else k.luego(SIN_RED, () => r.fallo('sinConexion'))
  return k.cancelar
}
