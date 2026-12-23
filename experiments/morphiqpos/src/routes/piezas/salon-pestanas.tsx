import { Add01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'

import type { Pestana } from '~/site/mapa'
import { cx, Ico } from '~/ui/base'
import { Boton, Segmentado } from '~/ui/controles'

import { CampoNombre } from './salon-campo'
import { useRiel } from './salon-pisos'

// LOS PISOS, EN PESTAÑAS. Tocar otra vez la que se ve escribe su nombre; con un solo piso no hay pestañas que enseñar.

type Escribe = { texto: string; mal: boolean; alEscribir: (texto: string) => void; alGuardar: (texto: string) => boolean; alCancelar: () => void }

export function Pestanas({ pisos, valor, ranura, sobre, seVa, escribe, alCambiar, alNombrar, alNuevo, alPresionar }: { pisos: readonly Pestana[]; valor: string; /** El hueco que se abre para la sección que va en el dedo. */ ranura?: string; /** El piso al que caería. */ sobre?: string; /** El que se está juntando con el que se ve. */ seVa?: string; escribe?: Escribe; alCambiar: (id: string) => void; alNombrar: () => void; alNuevo: () => void; alPresionar: (e: PointerEvent<HTMLElement>, piso: string) => void }) {
  const hay = pisos.length > 1 || ranura !== undefined
  const riel = useRiel(hay ? valor : undefined)
  /** La pestaña donde empezó el toque, si ya era la que se ve. */
  const eraLaVista = useRef(false)
  const [lugar, setLugar] = useState<CSSProperties>()
  const pisoDe = (e: { target: EventTarget }) => {
    const boton = (e.target as Element).closest('[role=radio]')
    return boton ? pisos[[...riel.current!.querySelectorAll('[role=radio]')].indexOf(boton)]?.id : undefined
  }
  const texto = escribe?.texto
  // El campo va encima de su pestaña, que crece con lo que se escribe.
  useLayoutEffect(() => {
    const activa = riel.current?.querySelector<HTMLElement>('[role=radio][aria-checked=true]')
    if (texto === undefined || !activa || !riel.current) return
    activa.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    const [a, r] = [activa.getBoundingClientRect(), riel.current.getBoundingClientRect()]
    setLugar({ left: a.left - r.left + riel.current.scrollLeft, top: a.top - r.top, width: a.width, height: a.height })
  }, [texto, valor])

  // El hueco nuevo sale al final: que se vea.
  const conRanura = ranura !== undefined
  useEffect(() => {
    if (conRanura && riel.current) riel.current.scrollLeft = riel.current.scrollWidth
  }, [conRanura, riel])

  const alTocar = (e: MouseEvent) => {
    // Con el teclado no hay dónde empezó: vale la que está puesta.
    if (pisoDe(e) === valor && (e.detail === 0 || eraLaVista.current)) alNombrar()
  }
  return (
    <div className="sl-pestanas">
      {hay && (
        <span
          ref={riel}
          className="sl-pestanas-riel"
          onPointerDown={(e) => {
            const piso = pisoDe(e)
            eraLaVista.current = piso === valor
            if (piso) alPresionar(e, piso)
          }}
          onClick={alTocar}
        >
          <Segmentado
            etiqueta="Piso"
            talla="md"
            opciones={pisos.map((p) => ({ value: p.id, label: <span className={cx(p.id === seVa && 'opacity-30', p.id === sobre && 'sl-sobre', escribe && p.id === valor && 'sl-escrito')}>{escribe && p.id === valor ? escribe.texto : p.nombre}</span> }))}
            valor={valor}
            alCambiar={alCambiar}
          />
          {ranura !== undefined && (
            <span aria-hidden className="sl-ranura" data-sobre={sobre === 'nueva' ? '' : undefined}>
              {ranura}
            </span>
          )}
          {escribe && <CampoNombre de={pisos.find((p) => p.id === valor)?.nombre ?? ''} etiqueta="Nombre del piso" className="sl-pestana-nombre" style={lugar} mal={escribe.mal} alEscribir={escribe.alEscribir} alGuardar={escribe.alGuardar} alCancelar={escribe.alCancelar} />}
        </span>
      )}
      {hay ? (
        <button type="button" className="a-redondo" aria-label="Agregar un piso" onClick={alNuevo}>
          <Ico icon={Add01Icon} size={18} />
        </button>
      ) : (
        <Boton tono="secundario" antes={Add01Icon} onClick={alNuevo}>
          Piso
        </Boton>
      )}
    </div>
  )
}
