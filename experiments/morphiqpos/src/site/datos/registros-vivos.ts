import type { HechoDelDia, RegistrosEnPantalla, RegistrosIgual, RegistrosParaExportar } from '@morphiqpos/contracts'
import { useEffect, useSyncExternalStore } from 'react'

import { enTabla, type Suceso } from '~/data/registros'

import { personaActual } from '../persona'
import type { Hoja, RegistrosVivos } from '../registros'
import { FalloMotor, pedir, SERVIDOR, SIN_RESPUESTA } from './motor'
import { traducirHechos } from './traducir-registros'

// LO QUE PASÓ, DEL SERVIDOR: hoy y ayer. Sólo se lee. Viene de 60 en 60 y la pantalla dibuja el día entero, así que se trae completo la
// primera vez; después se pregunta con la huella de lo que ya se tiene, y sólo viaja lo nuevo. Trae nombres: no se guarda en el aparato.

/** Ayer ya casi no cambia: se vuelve a preguntar cada minuto. */
const CADA_AYER = 60_000
/** Páginas de un día, por si el servidor no acabara. Son tres mil. */
const TOPE = 50

type Dia = Suceso['dia']
type Leido = Readonly<{ dia: string; huella: string; inicia: string | null; hechos: readonly HechoDelDia[] }>
type Vivo = RegistrosVivos & Readonly<{ hoy?: Leido; ayer?: Leido }>

const NADA: Vivo = { sucesos: [], llego: { hoy: false, ayer: false } }
let vivo = NADA
/** De quién es lo que se tiene: a otra persona no se le enseña. */
let deQuien: string | undefined
let alAyer = -CADA_AYER
let pedidas = 0
let puestas = 0

const oyentes = new Set<() => void>()
const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
const loSuyo = () => (deQuien !== undefined && deQuien === personaActual()?.id ? vivo : NADA)
function poner(v: Vivo) {
  vivo = v
  oyentes.forEach((o) => o())
}
/** Lo pide quien lo abre, sin esperar a la siguiente vuelta. */
export function useRegistros(): RegistrosVivos {
  useEffect(() => void traerRegistros().catch(() => undefined), [])
  return useSyncExternalStore(suscribir, loSuyo, loSuyo)
}

// ─── Leer un día ────────────────────────────────────────────────────────────

/** Lo nuevo encima de lo que ya se tenía. Lo que alguien deshizo después queda dicho también en lo de antes. */
function encima(nuevos: readonly HechoDelDia[], antes: readonly HechoDelDia[]) {
  const ya = new Set(nuevos.map((h) => h.id))
  const deshizo = new Map(nuevos.flatMap((h) => (h.deshaceA ? [[h.deshaceA, h.id] as const] : [])))
  return [...nuevos, ...antes.filter((h) => !ya.has(h.id)).map((h) => (deshizo.has(h.id) ? { ...h, deshechoPor: deshizo.get(h.id)! } : h))]
}

/** `dia`: sin él, el de hoy, que lo dice el servidor. */
async function leer(dia: string | undefined, antes: Leido | undefined, sola: boolean): Promise<Leido> {
  const pide = async (mas: { despuesDe?: string; huella?: string }) => (await pedir<RegistrosEnPantalla | RegistrosIgual>('registros', { ...(dia && { dia }), ...mas }, { sola })).datos
  const primera = await pide(antes ? { huella: antes.huella } : {})
  if ('igual' in primera) return antes!
  const { huella, porCuarto, cuantos } = primera
  const deCual = primera.dia ?? dia ?? ''
  const son = Object.values(cuantos).reduce((t, n) => t + n, 0)
  let hechos = encima(primera.hechos, antes?.dia === deCual ? antes.hechos : [])
  // Si lo de antes ya no alcanza, o algo llegó tarde y quedó en medio, se trae entero.
  if (hechos.length !== son) {
    hechos = [...primera.hechos]
    let sigue = primera.siguiente
    for (let i = 1; sigue && i < TOPE; i++) {
      const otra = await pide({ despuesDe: sigue })
      if ('igual' in otra) break
      const ya = new Set(hechos.map((h) => h.id))
      hechos = [...hechos, ...otra.hechos.filter((h) => !ya.has(h.id))]
      sigue = otra.siguiente
    }
  }
  return { dia: deCual, huella, inicia: porCuarto[0]?.desde ?? null, hechos }
}
const ayerDe = (hoy: string) => {
  const f = new Date(`${hoy}T12:00:00Z`)
  f.setUTCDate(f.getUTCDate() - 1)
  return f.toISOString().slice(0, 10)
}

function porQueNoLlegan({ codigo, message }: FalloMotor) {
  if (codigo === SIN_RESPUESTA) return 'No hay conexión.'
  return codigo === SERVIDOR ? 'El servidor no los dio.' : message
}
const armar = (leidos: Pick<Vivo, 'hoy' | 'ayer'>): Vivo => ({
  ...leidos,
  sucesos: (['hoy', 'ayer'] as const).flatMap((cual) => (leidos[cual] ? traducirHechos(leidos[cual].hechos, { ...leidos[cual], cual }) : [])),
  llego: { hoy: !!leidos.hoy, ayer: !!leidos.ayer },
})

/** `cuando`: hasta cuándo aguanta sin moverle la pantalla a quien la toca. `sola`: nadie tocó nada (datos/motor.ts). */
export async function traerRegistros(cuando?: () => Promise<void>, sola = false): Promise<void> {
  const de = personaActual()?.id
  if (!de) return
  if (deQuien !== de) {
    vivo = NADA
    alAyer = -CADA_AYER
    deQuien = de
  }
  const turno = ++pedidas
  // Entró alguien más, o ya se puso uno que se pidió después: éste es de antes.
  const sirve = () => deQuien === de && personaActual()?.id === de && turno >= puestas
  const pon = async (leidos: Pick<Vivo, 'hoy' | 'ayer'>) => {
    await cuando?.()
    if (!sirve()) return false
    puestas = turno
    if (leidos.hoy !== vivo.hoy || leidos.ayer !== vivo.ayer || vivo.porque) poner(armar(leidos))
    return true
  }
  try {
    const hoy = await leer(undefined, vivo.hoy, sola)
    const cual = ayerDe(hoy.dia)
    const suAyer = vivo.ayer?.dia === cual ? vivo.ayer : undefined
    if (!(await pon({ hoy, ...(suAyer && { ayer: suAyer }) }))) return
    if (suAyer && performance.now() - alAyer < CADA_AYER) return
    const ayer = await leer(cual, suAyer, sola)
    if (await pon({ hoy, ayer })) alAyer = performance.now()
  } catch (e) {
    if (e instanceof FalloMotor && sirve() && !(vivo.hoy && vivo.ayer)) poner({ ...vivo, porque: porQueNoLlegan(e) })
    throw e
  }
}

// ─── Bajarlos ───────────────────────────────────────────────────────────────

/** Se le pide al servidor, que anota quién lo sacó y de qué día. `elige`: lo que se está viendo. */
export async function hojaDe(cual: Dia, _sucesos: readonly Suceso[], elige: (xs: readonly Suceso[]) => readonly Suceso[]): Promise<Hoja> {
  const leido = loSuyo()[cual]
  if (!leido) return { ok: false, porque: 'Todavía no llegan.' }
  try {
    const { datos } = await pedir<RegistrosParaExportar>('exportar-registros', { dia: leido.dia })
    const [a, m, d] = datos.dia.split('-')
    return { ok: true, tabla: enTabla(elige(traducirHechos([...datos.hechos].reverse(), { ...leido, cual })), `${d}/${m}/${a}`), fecha: `${d}-${m}-${a}` }
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    return { ok: false, porque: porQueNoLlegan(e) }
  }
}
