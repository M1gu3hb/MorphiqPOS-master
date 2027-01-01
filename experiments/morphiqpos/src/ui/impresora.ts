import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { puente, type Ajustes, type CodigoDeError, type DocumentoCrudo, type DocumentoHtml, type Trabajo } from '~/site/puente'

import { aBase64, BYTES_DE_CORTE, ESC_T, hojaDePrueba, type Corte, type Hoja, type OpcionesEscpos, type PaginaDeCodigos } from './escpos'
import { traerImagenes } from './imagenes-papel'

// La impresora de tickets, como un estado con ida y vuelta. La vista (ui/impresion.tsx) sólo dibuja lo que
// la impresora confirma; nunca da un ticket por impreso porque la animación terminó.
//
//   lista ─imprimir→ enviando ─empezó→ imprimiendo ─terminó→ impreso ─imprimir→ enviando …
//                        └────────falló────────┴→ fallo ─reintentar→ enviando
//
// · `enviando`: el trabajo va en camino; la impresora todavía no mueve papel.
// · `imprimiendo`: la impresora aceptó el trabajo y está sacando papel.
// · `impreso`: cortó el papel; el ticket salió completo.
// · `fallo`: se detuvo y dice por qué (`sinConexion`, `tapaAbierta`, `sinPapel`). Si ya había papel afuera,
//   la vista lo regresa a la ranura; «Reintentar» manda el mismo trabajo otra vez.
//
// En el navegador la impresora es simulada y el panel elige qué contesta. Dentro de la app de Windows o de Android
// (`window.MorphiqApp`, site/puente.ts) imprime la de verdad: el trabajo lleva su papel en ESC/POS (ui/escpos.ts) y
// la app contesta cuando terminó. Otra `Impresora` se conecta pasándola a `useImpresora`: recibe el trabajo y llama
// `empezo`, `termino` o `fallo` cuando el aparato lo confirme.
// Un aviso que llega fuera de orden se ignora, y uno que llega sin `empezo` (impresoras que sólo avisan al
// final) también vale: la vista saca el papel y luego corta.

/**
 * Por qué se detuvo, en el orden en que la impresora lo descubre: no contesta, tiene la tapa abierta o se acabó el
 * rollo a medio ticket. `sinImpresora` sólo lo dice la app: no tiene una impresora elegida, o no la deja usar.
 */
export type FalloImpresora = 'sinConexion' | 'tapaAbierta' | 'sinPapel' | 'sinImpresora'
/** Los que se pueden simular desde el panel. */
export const FALLOS_IMPRESORA: readonly FalloImpresora[] = ['sinConexion', 'tapaAbierta', 'sinPapel']

export type FaseImpresora = 'lista' | 'enviando' | 'imprimiendo' | 'impreso' | 'fallo'

/**
 * Un ticket que se manda a imprimir. `ms` es lo que tarda el papel en salir: lo calcula quien lo dibuja (`msDeImpresion`).
 * `papel` es el mismo papel en ESC/POS para la impresora de verdad, y `copia`, el que la app guarda para reimprimir
 * sin internet (ya marcado como copia). Se arman sólo si hay a quién mandarlos.
 */
export type TrabajoImpresion = Readonly<{ id: string; ms: number; /** Cuántas veces sale el mismo papel. */ veces?: number; papel?: (o: OpcionesEscpos) => Hoja; copia?: { titulo: string; papel: (o: OpcionesEscpos) => Hoja } }>

export type EstadoImpresora = Readonly<{
  fase: FaseImpresora
  fallo: FalloImpresora | null
  trabajo: TrabajoImpresion | null
  /** 1 en el primer envío de un trabajo; sube con cada «Reintentar». */
  intento: number
  /**
   * La vista ya enseñó el desenlace: el ticket cayó completo o el papel volvió a la ranura. Una térmica de
   * verdad confirma antes de que el papel termine de salir en pantalla; mientras tanto la vista sigue diciendo
   * «Imprimiendo…» y el botón sigue ocupado. Sin vista, usa `fase` y no esto.
   */
  vistaLista: boolean
}>

/** Lo que la impresora contesta, cuando lo sabe. */
export type AvisosImpresora = {
  /** Aceptó el trabajo y empezó a sacar papel. */
  empezo(): void
  /** Cortó: el ticket salió completo. */
  termino(): void
  /** Se detuvo. */
  fallo(f: FalloImpresora): void
}

/** El contrato con el aparato: imprime y devuelve cómo cancelar (la vista se fue, o se mandó otro trabajo). */
export type Impresora = {
  nombre: string
  imprimir(trabajo: TrabajoImpresion, avisos: AvisosImpresora, intento: number): () => void
}

/** Lo que tarda en salir un papel de `renglones` de alto: una térmica real va más rápido, pero así se alcanza a leer. */
export const msDeImpresion = (renglones: number) => Math.round(420 + 76 * renglones)

// ─── La impresora simulada ──────────────────────────────────────────────────

/** Lo que contesta la impresora simulada: imprimir bien o uno de los fallos. Lo elige el panel. */
export type Simulacion = 'imprime' | FalloImpresora
export const SIMULACIONES: readonly Simulacion[] = ['imprime', ...FALLOS_IMPRESORA]

const CLAVE = 'morphiqpos-impresora'
const leer = (): Simulacion => {
  try {
    const v = localStorage.getItem(CLAVE)
    return SIMULACIONES.includes(v as Simulacion) ? (v as Simulacion) : 'imprime'
  } catch {
    return 'imprime'
  }
}
let simulacion: Simulacion | null = null
const oyentes = new Set<() => void>()
const actual = () => (simulacion ??= leer())

export function setSimulacion(v: Simulacion) {
  simulacion = v
  try {
    if (v === 'imprime') localStorage.removeItem(CLAVE)
    else localStorage.setItem(CLAVE, v)
  } catch {}
  oyentes.forEach((f) => f())
}
export const useSimulacion = () =>
  useSyncExternalStore(
    (f) => (oyentes.add(f), () => oyentes.delete(f)),
    actual,
    () => 'imprime' as Simulacion,
  )

// ─── El ancho del rollo ─────────────────────────────────────────────────────
// 80 mm (el de siempre en una barra) o 58 mm (las portátiles y las de mostrador chicas). Cambia el ancho del papel, y
// con él lo que cabe en un renglón. Se guarda con la impresora: es del aparato, no del gusto.

export type Papel = '80' | '58'
export const PAPELES: readonly Papel[] = ['80', '58']
const CLAVE_PAPEL = 'morphiqpos-papel'
let papel: Papel | null = null
const leerPapel = (): Papel => {
  try {
    return localStorage.getItem(CLAVE_PAPEL) === '58' ? '58' : '80'
  } catch {
    return '80'
  }
}
const papelActual = () => (papel ??= leerPapel())
/** El ancho del rollo elegido en el panel (fuera de React). */
export const papelElegido = papelActual
/** Con el motor el ancho es del negocio (site/datos/negocio-del-motor.ts): a quién avisarle que se cambió aquí. */
let alCambiar: (() => void) | null = null
export const alCambiarPapel = (f: () => void) => void (alCambiar = f)
/** `false`: este aparato no lo dejó guardar. */
export function setPapel(v: Papel): boolean {
  const bien = ponerPapel(v)
  alCambiar?.()
  return bien
}
export function ponerPapel(v: Papel): boolean {
  papel = v
  let bien = true
  try {
    if (v === '80') localStorage.removeItem(CLAVE_PAPEL)
    else localStorage.setItem(CLAVE_PAPEL, v)
  } catch {
    bien = false
  }
  oyentes.forEach((f) => f())
  return bien
}
export const usePapel = () =>
  useSyncExternalStore(
    (f) => (oyentes.add(f), () => oyentes.delete(f)),
    papelActual,
    () => '80' as Papel,
  )

/** Lo que tarda el trabajo en llegar y la impresora en contestar. */
const ENVIO = 650
/** Sin conexión, la espera dura lo que un POS aguanta antes de rendirse. */
const SIN_RESPUESTA = 2400

/**
 * La impresora de la barra, simulada: contesta lo que diga el panel. Al reintentar imprime bien, como si ya
 * se hubiera puesto el rollo o cerrado la tapa (así se ve la vuelta completa sin ir al panel).
 */
export const impresoraSimulada: Impresora = {
  nombre: 'Impresora de la barra',
  imprimir(t, a, intento) {
    const sim = intento > 1 ? 'imprime' : actual()
    const relojes: number[] = []
    const luego = (ms: number, f: () => void) => void relojes.push(window.setTimeout(f, ms))
    if (sim === 'imprime') {
      luego(ENVIO, a.empezo)
      luego(ENVIO + t.ms + 140, a.termino)
    } else if (sim === 'sinPapel') {
      // El rollo se acaba a medio ticket: ya hay papel afuera cuando avisa.
      luego(ENVIO, a.empezo)
      luego(ENVIO + t.ms * 0.46, () => a.fallo('sinPapel'))
    } else if (sim === 'tapaAbierta') luego(ENVIO * 0.7, () => a.fallo('tapaAbierta'))
    else luego(SIN_RESPUESTA, () => a.fallo('sinConexion'))
    return () => relojes.forEach((r) => window.clearTimeout(r))
  },
}

// ─── La impresora de la app ─────────────────────────────────────────────────

type Perfil = NonNullable<Ajustes['perfil']>
const numero = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? Math.round(v) : undefined)

/** Cómo se arma el papel para la impresora del perfil de la app (o, sin perfil, con el ancho del panel). */
export function opcionesDe(perfil: Perfil | null | undefined): OpcionesEscpos {
  const p = perfil ?? {}
  const papelMm = numero((p as Record<string, unknown>).papelMm, 40, 120)
  const angosto = papelMm ? papelMm < 70 : papelActual() === '58'
  const cabezal = numero((p as Record<string, unknown>).puntos, 200, 1000)
  const columnas = numero((p as Record<string, unknown>).columnas, 16, 64) ?? (cabezal ? Math.floor(cabezal / 12) : angosto ? 32 : 48)
  // Sin los puntos del cabezal, los de sus columnas (12 por letra), sin pasar de lo que imprime ese rollo.
  const puntos = cabezal ?? Math.min(columnas * 12, angosto ? 384 : 576)
  const corte = (p as Record<string, unknown>).corte
  const pagina = (p as Record<string, unknown>).paginaDeCodigos
  return {
    columnas,
    puntos,
    avance: numero((p as Record<string, unknown>).lineasAntesDelCorte, 0, 20) ?? 2,
    corte: corte === 'ninguno' || corte === false ? 'ninguno' : typeof corte === 'string' && corte in BYTES_DE_CORTE ? (corte as Corte) : undefined,
    pagina: typeof pagina === 'string' && pagina in ESC_T ? (pagina as PaginaDeCodigos) : undefined,
  }
}

/** Una impresora de Windows con controlador: el puente sólo le manda HTML. */
const conControlador = (perfil: Perfil | null | undefined) => perfil?.destino.conexion === 'driver'

/** Lo que se espera a las imágenes del papel (ms). Si no alcanzan a llegar, sale con el nombre en letras. */
const ESPERA_IMAGENES = 1200
/** Trae las imágenes que va a pedir el papel de esta impresora, antes de armarlo. Un ticket nunca se detiene por el logo. */
export const alistarPapel = (perfil: Perfil | null | undefined) =>
  Promise.race([traerImagenes({ paraHtml: conControlador(perfil) }), new Promise<void>((listo) => window.setTimeout(listo, ESPERA_IMAGENES))])

/**
 * Cómo va un papel a la impresora del perfil: HTML a las de driver de Windows (sólo aceptan eso), bytes ESC/POS a las
 * demás, en los bloques y con las pausas que el perfil sabe que aguanta. Lo usan los tickets y la prueba del panel.
 */
export function documentoPara(hoja: Hoja, perfil: Perfil | null | undefined, veces = 1): DocumentoCrudo | DocumentoHtml {
  const p = (perfil ?? {}) as Record<string, unknown>
  if (conControlador(perfil)) {
    const papelMm = numero(p.papelMm, 40, 120) ?? (papelActual() === '58' ? 58 : 80)
    return { tipo: 'html', html: hoja.html(papelMm, veces), anchoMm: papelMm }
  }
  // Cada copia lleva su corte: salen sueltas, no en una sola tira.
  const una = hoja.bytes()
  const bytes = veces > 1 ? new Uint8Array(una.length * veces) : una
  if (veces > 1) for (let i = 0; i < veces; i++) bytes.set(una, i * una.length)
  return { tipo: 'crudo', base64: aBase64(bytes), bloqueBytes: numero(p.bloqueBytes, 16, 65536), pausaMs: numero(p.pausaMs, 0, 5000) }
}

/** Lo que la app contesta, en los fallos que sabe enseñar la escena de impresión. */
const FALLO_DE: Record<CodigoDeError, FalloImpresora> = {
  SIN_PAPEL: 'sinPapel',
  TAPA_ABIERTA: 'tapaAbierta',
  DESCONECTADA: 'sinConexion',
  TIEMPO: 'sinConexion',
  CANCELADO: 'sinConexion',
  DESCONOCIDO: 'sinConexion',
  SIN_PERFIL: 'sinImpresora',
  NO_SOPORTADO: 'sinImpresora',
  SIN_PERMISO: 'sinImpresora',
  ORIGEN: 'sinImpresora',
}

/**
 * La impresora de la app de Windows o de Android. Manda el papel como bytes ESC/POS (o como HTML a las de driver de
 * Windows, que sólo aceptan eso) con el id del trabajo: la app recuerda los últimos 50 y no imprime dos veces el mismo,
 * pero un trabajo que falló sí se puede reintentar con su id. No avisa al empezar: sólo al terminar (la escena saca el
 * papel y luego corta).
 */
export const impresoraDeLaApp: Impresora = {
  nombre: 'Impresora de la app',
  imprimir(t, a) {
    const p = puente()
    let vivo = true
    if (!p) {
      window.setTimeout(() => vivo && a.fallo('sinImpresora'), 0)
      return () => void (vivo = false)
    }
    void (async () => {
      const perfil = (await p.ajustes().catch(() => null))?.perfil ?? null
      const o = opcionesDe(perfil)
      await alistarPapel(perfil)
      const documento = documentoPara((t.papel ?? hojaDePrueba)(o), perfil, t.veces)
      // La copia que la app guarda para reimprimir sin internet sólo puede ser bytes (el contrato no guarda HTML).
      const copia = t.copia && documento.tipo === 'crudo' ? documentoPara(t.copia.papel(o), perfil) : null
      const trabajo: Trabajo = { id: t.id, documento, recordar: t.copia && copia?.tipo === 'crudo' ? { titulo: t.copia.titulo, documento: copia } : undefined }
      const r = await p.imprimir(trabajo)
      if (!vivo) return
      if (r.ok) a.termino()
      else a.fallo(FALLO_DE[r.codigo ?? 'DESCONOCIDO'] ?? 'sinConexion')
    })().catch(() => vivo && a.fallo('sinConexion'))
    return () => void (vivo = false)
  },
}

// ─── El estado ──────────────────────────────────────────────────────────────

const LISTA: EstadoImpresora = { fase: 'lista', fallo: null, trabajo: null, intento: 0, vistaLista: true }
let serie = 0
// Los id no se repiten entre recargas: la app recuerda los últimos 50 y un id repetido no se imprime.
const SESION = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
/** Un trabajo nuevo: cada uno lleva su id para que los avisos de uno viejo no muevan al nuevo. */
export const trabajoNuevo = (ms: number, papeles?: Pick<TrabajoImpresion, 'papel' | 'copia' | 'veces'>): TrabajoImpresion => ({ id: `mp-${SESION}-${++serie}`, ms, ...papeles })

export type ControlImpresora = EstadoImpresora & {
  /** Hay un trabajo en camino o la vista todavía lo está enseñando: no se manda otro. */
  ocupada: boolean
  imprimir(trabajo: TrabajoImpresion): void
  reintentar(): void
  /** Deja la impresora en `lista` y cancela lo que iba en camino. */
  cerrar(): void
  /** Lo llama la vista (ui/impresion.tsx) cuando terminó de enseñar `impreso` o `fallo`. */
  vistaTermino(): void
}

/** La impresora de este aparato: la de la app si corre dentro de ella; si no, la simulada. */
export const impresoraDeAqui = (): Impresora => (puente() ? impresoraDeLaApp : impresoraSimulada)

export function useImpresora(impresora?: Impresora): ControlImpresora {
  const [estado, setEstado] = useState<EstadoImpresora>(LISTA)
  const cancelar = useRef<(() => void) | null>(null)
  const parar = () => {
    cancelar.current?.()
    cancelar.current = null
  }
  useEffect(() => parar, [])
  // Con una impresora de verdad, el logo del papel se trae desde que se puede imprimir: el primer ticket no lo espera.
  useEffect(() => {
    if (!impresora && puente()) void traerImagenes()
  }, [impresora])

  const mandar = useCallback(
    (trabajo: TrabajoImpresion, intento: number) => {
      parar()
      let vivo = true
      // Cada aviso sólo cuenta para su trabajo y su intento, y sólo desde las fases donde tiene sentido.
      const si = (de: readonly FaseImpresora[], a: (e: EstadoImpresora) => EstadoImpresora) =>
        setEstado((e) => (vivo && e.trabajo?.id === trabajo.id && e.intento === intento && de.includes(e.fase) ? a(e) : e))
      setEstado({ fase: 'enviando', fallo: null, trabajo, intento, vistaLista: false })
      const fin = (impresora ?? impresoraDeAqui()).imprimir(
        trabajo,
        {
          empezo: () => si(['enviando'], (e) => ({ ...e, fase: 'imprimiendo' })),
          termino: () => si(['enviando', 'imprimiendo'], (e) => ({ ...e, fase: 'impreso' })),
          fallo: (f) => si(['enviando', 'imprimiendo'], (e) => ({ ...e, fase: 'fallo', fallo: f })),
        },
        intento,
      )
      cancelar.current = () => {
        vivo = false
        fin()
      }
    },
    [impresora],
  )

  const { fase, vistaLista } = estado
  return {
    ...estado,
    ocupada: fase === 'enviando' || fase === 'imprimiendo' || ((fase === 'impreso' || fase === 'fallo') && !vistaLista),
    // Imprimir otra vez después de un fallo es reintentar el mismo ticket (cuenta como otro intento).
    imprimir: (t) => (estado.trabajo && fase === 'fallo' ? mandar(estado.trabajo, estado.intento + 1) : mandar(t, 1)),
    reintentar: () => {
      if (estado.trabajo && fase === 'fallo') mandar(estado.trabajo, estado.intento + 1)
    },
    cerrar: () => {
      parar()
      setEstado(LISTA)
    },
    vistaTermino: () => setEstado((e) => (e.fase === 'impreso' || e.fase === 'fallo' ? (e.vistaLista ? e : { ...e, vistaLista: true }) : e)),
  }
}
