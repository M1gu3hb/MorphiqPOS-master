import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { subyacente, type Mesa } from '~/data/salon'
import { momento } from '~/momentos'
import type { DelLibro } from '~/reservar/datos/tipos'
import { comoEsta, estorbosAhora, mesaDelLibro, poneMesaDe, sePuedeDar, sientaReserva, useEnCamino, useLibroEnLinea } from '~/site/libro-en-linea'
import { laMesa, LaMesa } from '~/site/nombres'
import { useSalon } from '~/site/sesion'

import { Boton } from '../controles'
import { SelectorMesa } from '../mesa'

// YA LLEGARON. Si su mesa está lista, un toque la abre. Si no, se escoge otra ahí mismo, o se dice en cuál ya están sentados.

type Que = 'sentar' | 'poner'
type Como = 'lista' | 'con-gente'

/** Por qué no se sientan en la suya. */
function porque(m: Mesa | undefined, r: DelLibro): string {
  if (!m) return 'Todavía no tiene mesa.'
  const de = subyacente(m)
  const esta = de === 'limpiar' ? 'está por limpiar' : de === 'fuera' ? 'está fuera de servicio' : de === 'reservada' && m.reserva?.enLinea !== r.id ? 'está apartada para otros' : 'está ocupada'
  return `${LaMesa(m.n)} ${esta}.`
}

/** Los botones de quien se espera; `children`, los demás de su renglón. */
export function Sienta({ r, esHoy, children }: { r: DelLibro; esHoy: boolean; children?: ReactNode }) {
  const { mesas } = useSalon()
  // Lo que llegue mientras se escoge también cuenta: puede ser otra reserva para esa misma mesa.
  const libro = useLibroEnLinea(false)
  const manda = useEnCamino(r.id)
  const [que, ponQue] = useState<Que | null>(null)
  /** Lo último que se escogía: se queda escrito mientras se pliega. */
  const [vista, ponVista] = useState<Que | null>(null)
  const [elegida, ponElegida] = useState<{ n: number; como: Como } | null>(null)
  const caja = useRef<HTMLDivElement>(null)
  const pie = useRef<HTMLDivElement>(null)
  const suya = mesas.find((m) => m.n === mesaDelLibro(r))
  const lista = !!suya && comoEsta(suya, r) === 'lista'
  const llega = esHoy && r.estado === 'confirmada'
  const cuales = useMemo(() => {
    if (!vista) return new Map<number, Como>()
    const [estorba, da] = vista === 'sentar' ? [estorbosAhora(r), null] : [null, sePuedeDar(r.id)]
    return new Map(
      mesas.flatMap((m): [number, Como][] => {
        const cabe = m.sillas >= r.personas
        if (da) return cabe && da(m.n) ? [[m.n, 'lista']] : []
        const como = comoEsta(m, r)
        return como === 'con-gente' || (como === 'lista' && cabe && !estorba!(m.n)) ? [[m.n, como]] : []
      }),
    )
  }, [vista, mesas, r, libro])
  // Si mientras la mesa cambió, hay que volver a escogerla: el botón nunca dice otra cosa debajo del dedo.
  const va = elegida && cuales.get(elegida.n) === elegida.como ? elegida : null
  const hayLibre = [...cuales.values()].includes('lista')

  const abre = (a: Que | null) => {
    momento('opcion')
    ponElegida(null)
    ponQue(a)
    if (a) ponVista(a)
  }
  useEffect(() => {
    if (!que) return
    const t = setTimeout(() => caja.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 300)
    return () => clearTimeout(t)
  }, [que])
  // En un teléfono chico el botón queda abajo de las mesas: se acerca, para que se vea qué va a pasar.
  useEffect(() => {
    if (elegida) pie.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [elegida])
  const elige = (n: number) => {
    momento('opcion')
    ponElegida({ n, como: cuales.get(n)! })
  }
  const hace = async () => {
    if (!que) return lista ? void sientaReserva(r) : abre('sentar')
    if (!va) return caja.current?.querySelector<HTMLElement>('.a-mesa-ficha:not(:disabled)')?.focus()
    if (que === 'poner' ? await poneMesaDe(r.id, va.n) : await sientaReserva(r, va.n)) ponQue(null)
  }
  const dice = !que ? 'Sentar' : !va ? 'Escoge su mesa' : que === 'poner' ? `Ponerle ${laMesa(va.n)}` : va.como === 'lista' ? `Sentar en ${laMesa(va.n)}` : `Son los de ${laMesa(va.n)}`

  const explica =
    vista === 'poner'
      ? hayLibre
        ? 'Libres a esa hora:'
        : `No queda ninguna para ${r.personas} a esa hora.`
      : [!lista && porque(suya, r), hayLibre ? 'Escoge otra, o donde ya están sentados.' : `No hay otra libre para ${r.personas}. Si ya están sentados, toca su mesa.`].filter(Boolean).join(' ')

  return (
    <div ref={caja} data-abierto={que ? '' : undefined}>
      <div className="a-dobla" inert={!que}>
        <div className="-mx-4 px-4">
          {vista && (
            <>
              <p className="text-pretty">{explica}</p>
              <SelectorMesa className="mt-3 pb-4" mesas={mesas} valor={va?.n ?? null} puede={(m) => cuales.has(m.n)} alElegir={elige} />
            </>
          )}
        </div>
      </div>
      <div ref={pie} className="flex scroll-mb-10 flex-wrap items-center gap-2 empty:hidden">
        {(llega || que) && (
          <Boton aria-disabled={que && !va ? true : undefined} cargando={manda} onClick={() => void hace()}>
            {dice}
          </Boton>
        )}
        {(que || !suya || (llega && lista)) && (
          <Boton tono="secundario" aria-expanded={!!que} onClick={() => abre(que ? null : suya ? 'sentar' : 'poner')}>
            {que ? 'Cerrar' : suya ? 'En otra mesa' : 'Ponerle mesa'}
          </Boton>
        )}
        {!que && children}
      </div>
    </div>
  )
}
