import { useEffect, useRef, useState } from 'react'

import type { Comanda, Pieza } from '~/data/cocina'
import { completa } from '~/data/estacion'
import { momento } from '~/momentos'
import { alternarPieza, darseEnterado, regresarComanda, sacarComanda, sesion, terminarPiezas, tomarComanda } from '~/site/sesion'

// Lo que se toca en una estación. Un toque termina; mientras no pasa la gracia, otro toque lo regresa. Al acabarse, lo hecho se
// va del papel y, si con eso la mesa quedó completa, sale sola y el mesero lo sabe: nadie tiene que tocar «Sale».

const GRACIA = 5000
/** Lo que tarda en darse por vista una comanda colgada aquí. */
const VISTA = 3000

/** De dónde sale volando cada platillo al pase. */
export const salenDe = new Map<string, DOMRect>()

/**
 * La mesa que queda completa con lo que se terminó aquí sale sola, pasada la gracia desde el último toque; si se cambia de
 * pantalla, en ese momento. `tocar` cuenta desde ahora y `enGracia` dice si todavía se puede regresar sin buscarla. A quien
 * avisa le llega también lo del último toque: es lo que se deshace.
 */
export function useSalenSolas(alSalir?: (c: Comanda, ultimas: readonly string[]) => void) {
  const relojes = useRef(new Map<string, { reloj: number; ultimas: readonly string[] }>())
  const dice = useRef(alSalir)
  dice.current = alSalir
  const sacar = (id: string) => {
    const suyo = relojes.current.get(id)
    window.clearTimeout(suyo?.reloj)
    relojes.current.delete(id)
    const c = sesion().cocina.find((x) => x.id === id)
    if (!c || c.salio || !completa(c)) return
    momento('comandaLista')
    sacarComanda(id)
    dice.current?.(c, suyo?.ultimas ?? [])
  }
  useEffect(() => {
    const suyos = relojes.current
    return () => [...suyos.keys()].forEach(sacar)
  }, [])
  return {
    tocar(id: string, ultimas: readonly string[] = []) {
      window.clearTimeout(relojes.current.get(id)?.reloj)
      relojes.current.set(id, { reloj: window.setTimeout(() => sacar(id), GRACIA), ultimas })
    },
    enGracia: (id: string) => relojes.current.has(id),
  }
}

export function useToques() {
  const [hasta, setHasta] = useState<ReadonlyMap<string, number>>(new Map())
  const { tocar } = useSalenSolas()
  useEffect(() => {
    if (!hasta.size) return
    const reloj = window.setTimeout(
      () => {
        const ya = Date.now()
        setHasta(new Map([...hasta].filter(([, h]) => h > ya)))
      },
      Math.max(0, Math.min(...hasta.values()) - Date.now()) + 20,
    )
    return () => window.clearTimeout(reloj)
  }, [hasta])

  const terminar = (que: readonly { c: Comanda; p: Pieza; desde?: Element | null }[]) => {
    if (!que.length) return
    momento('tachar', { desde: que[0]!.desde })
    const h = Date.now() + GRACIA
    for (const { p, desde } of que) if (desde) salenDe.set(p.id, desde.getBoundingClientRect())
    for (const id of new Set(que.map((x) => x.c.id))) {
      terminarPiezas(id, que.filter((x) => x.c.id === id).map((x) => x.p.id))
      tocar(id)
    }
    setHasta((v) => new Map([...v, ...que.map((x) => [x.p.id, h] as const)]))
  }
  const regresar = (c: Comanda, p: Pieza) => {
    momento('deshacer')
    if (c.salio) regresarComanda(c.id)
    alternarPieza(c.id, p.id)
    setHasta((v) => new Map([...v].filter(([id]) => id !== p.id)))
  }
  const enterado = (c: Comanda, p: Pieza) => {
    momento('opcion')
    darseEnterado(c.id, p.id)
  }
  return { quedan: new Set(hasta.keys()) as ReadonlySet<string>, terminar, regresar, enterado }
}
export type Toques = ReturnType<typeof useToques>

/** Una comanda colgada un momento frente a quien cocina ya se vio: el mesero lee «En preparación» sin que nadie toque «Empezar». */
export function useVistas(comandas: readonly Comanda[]) {
  const nuevas = comandas.filter((c) => !c.vista && !c.salio).map((c) => c.id).join()
  useEffect(() => {
    if (!nuevas) return
    const reloj = window.setTimeout(() => document.visibilityState === 'visible' && nuevas.split(',').forEach(tomarComanda), VISTA)
    return () => window.clearTimeout(reloj)
  }, [nuevas])
}
