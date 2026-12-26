import { useMemo, useRef, useState } from 'react'

import { AVISOS, QUIENES, type Aviso, type Entera } from '~/data/quien-se-entera'
import type { ConCampana } from '~/maqueta/campana-pintada'
import { momento, type MomentoId } from '~/momentos'
import * as a from '~/site/datos/avisos'
import type { AvisosVivos, Hecho } from '~/site/datos/avisos'
import { tomarLugar, useLlegar, type LugarDeAvisos } from '~/site/lugar'
import { prefs } from '~/site/prefs'
import { oirMomento } from '~/sonido/gestor'
import type { Familia } from '~/sonido/mapa'

import { pasar } from './sonidos-estado'

// LO QUE SE ESTÁ HACIENDO EN AVISOS Y SONIDO (P11): qué aviso está en la campana y qué se dijo. Todo se guarda solo.

/** `momentos`: cada sonido, dentro de Sonido (sonidos.tsx). */
export type Parte = 'avisos' | 'sonido' | 'momentos'
export type Nota = Readonly<{ tipo: 'guardado' } | { tipo: 'no'; porque: string; vez: number }>
/** Con qué suena cada aviso: los mismos momentos de siempre. */
const SUENA: Readonly<Record<Aviso, MomentoId>> = { llama: 'llamada', cuenta: 'atencion', lista: 'listaServir', comanda: 'comandaNueva', acaba: 'agotado', corte: 'error' }
/** Un turno en ocho sonidos, y cada cuánto va el siguiente (ms). */
const TURNO: readonly MomentoId[] = ['abrirMesa', 'agregar', 'enviar', 'comandaNueva', 'comandaLista', 'llamada', 'cobro', 'turnoCerrado']
const ENTRE = 720

const aviso = (cual: Aviso) => ({ parte: 'avisos', cual, foco: `[data-aviso=${cual}]` }) as const
export const LUGARES: Readonly<Record<LugarDeAvisos, { parte: Parte; cual?: Aviso; foco: string }>> = {
  'mesa-llama': aviso('llama'),
  'platillo-listo': aviso('lista'),
  'insumo-acaba': aviso('acaba'),
  'corte-falta': aviso('corte'),
  'como-suena': { parte: 'sonido', foco: '.ac-pie [aria-checked=true]' },
  'sonido-del-cliente': { parte: 'sonido', foco: '[data-regla=portal] [role=switch]' },
  'cada-sonido': { parte: 'momentos', foco: '.sn-fila[aria-pressed=true]' },
  'mis-sonidos': { parte: 'momentos', foco: '.sn-copiar' },
}

export function useEstado(vivos: AvisosVivos) {
  const [pedido] = useState(() => tomarLugar(LUGARES))
  const [parte, setParte] = useState<Parte>(() => (pedido ? LUGARES[pedido].parte : 'avisos'))
  const [cual, setCual] = useState<Aviso>(() => (pedido && LUGARES[pedido].cual) || 'llama')
  const [toque, setToque] = useState(0)
  const [nota, setNota] = useState<Nota | null>(null)
  const [dicho, setDicho] = useState('')
  const vez = useRef(0)
  useLlegar(pedido ? LUGARES[pedido].foco : undefined)

  const decir = (texto: string) => setDicho((ya) => (ya === texto ? `${texto}\u00a0` : texto))
  const hacer = (cambia: () => Hecho, dice = 'Guardado'): boolean => {
    const antes = a.avisosVivos()
    const h = cambia()
    if (!h.ok) {
      momento('atencion')
      setNota({ tipo: 'no', porque: h.porque, vez: ++vez.current })
      return false
    }
    if (a.avisosVivos() === antes) return true
    setNota({ tipo: 'guardado' })
    decir(dice === 'Guardado' && a.avisosVivos()?.guardando ? 'Guardando' : dice)
    return true
  }
  /** Se aprieta la campana: suena, tiembla y el fondo hace su onda desde ella. */
  const toca = (id: MomentoId) => {
    setToque((n) => n + 1)
    momento(id, { desde: document.querySelector('.av .ac-mostrador canvas, .av .ac-mostrador svg') })
    // Con el aparato callado, aquí sí se oye: es para elegir.
    if (prefs().sonido === 'apagado') oirMomento(id)
  }
  const suena = (de: Aviso, quien: Entera) => (quien === 'nadie' ? momento('apagar') : toca(SUENA[de]))

  const { reglas } = vivos
  const al = {
    ir(p: Parte) {
      if (p === parte) return
      const cambia = () => {
        setParte(p)
        setNota(null)
      }
      if (p !== 'momentos' && parte !== 'momentos') {
        momento('opcion')
        return cambia()
      }
      momento(p === 'momentos' ? 'abrir' : 'cerrar')
      pasar(p === 'momentos' ? 'entra' : 'sale', cambia, () => {
        window.scrollTo(0, 0)
        if (p === 'sonido') document.querySelector<HTMLElement>('[data-regla=cada] button')?.focus({ preventScroll: true })
      })
    },
    /** Al elegir un aviso ya se oye. */
    elegir(de: Aviso) {
      setCual(de)
      setNota(null)
      suena(de, reglas[de].a)
    },
    oir: () => (parte !== 'avisos' ? toca('llamada') : suena(cual, reglas[cual].a)),
    aQuien(quien: Entera) {
      if (hacer(() => a.ponerRegla(cual, { a: quien }))) suena(cual, quien)
    },
    sube(minutos: number) {
      if (hacer(() => a.ponerRegla(cual, { sube: minutos }))) momento('opcion')
    },
    deshacer() {
      if (!hacer(a.deshacerAvisos, 'Deshecho')) return
      momento('deshacer')
      setNota(null)
    },
    reintentar: () => void hacer(a.reintentarAvisos),
    familia(f: Familia) {
      if (hacer(() => a.ponerVoz({ familia: f }))) toca('llamada')
    },
    portal(suena: boolean) {
      if (hacer(() => a.ponerVoz({ portal: suena }))) momento(suena ? 'encender' : 'apagar')
    },
  }

  const es = useMemo<ConCampana>(() => {
    if (parte !== 'avisos') return { quien: null, sube: null, toque }
    const { a: quien, sube } = reglas[cual]
    const va = AVISOS[cual].suben && sube > 0 && quien !== 'nadie'
    return { quien: quien === 'nadie' ? null : QUIENES[quien], sube: va ? { ...QUIENES.gerencia, abajo: `en ${sube} min` } : null, toque }
  }, [parte, reglas, cual, toque])
  return { vivos, parte, cual, regla: reglas[cual], nota, dicho, es, hacer, al }
}
export type Estado = ReturnType<typeof useEstado>

/** Un turno entero, de corrido. Contesta con qué callarlo. */
export function oirUnTurno(alTerminar: () => void) {
  const relojes = TURNO.map((id, i) => setTimeout(() => oirMomento(id), i * ENTRE))
  relojes.push(setTimeout(alTerminar, TURNO.length * ENTRE))
  return () => relojes.forEach(clearTimeout)
}
