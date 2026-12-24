import { DragDropVerticalIcon, ViewIcon, ViewOffSlashIcon } from '@hugeicons/core-free-icons'
import { useRef } from 'react'

import type { Categoria } from '~/data/menu'
import { varsDeSeccion, type Hex, type Tema } from '~/portal/colores'
import type { Colores } from '~/site/portal-qr'
import { Ico, vars } from '~/ui/base'
import { Desplegable, DesplegableBoton } from '~/ui/menus'

import { useOrdenDe } from './cajas-orden'
import { CajaDeColor } from './portal-paleta'

// EN QUÉ ORDEN SALE LA CARTA. El mismo renglón que se jala en «Cajas». Tocarlo lleva el teléfono a esa sección; su color se
// cambia en el cuadrito y el ojo la esconde sin borrarla.

export type SeccionDeCarta = { id: Categoria; nombre: string; platillos: number }
type Props = {
  secciones: readonly SeccionDeCarta[]
  fuera: ReadonlySet<Categoria>
  aqui: Categoria | null
  colores: Colores
  /** Con un color para todo, las secciones no llevan el suyo. */
  unColor: boolean
  tema: Tema
  alMover: (id: Categoria, a: number) => void
  alVer: (id: Categoria) => void
  alEsconder: (id: Categoria) => void
  /** `null`: el de siempre. */
  alPintar: (id: Categoria, hex: Hex | null) => void
}

export function Secciones({ secciones, fuera, aqui, colores, unColor, tema, alMover, alVer, alEsconder, alPintar }: Props) {
  const lista = useRef<HTMLUListElement>(null)
  const o = useOrdenDe(lista, secciones, (c, a) => alMover(c.id, a))
  return (
    <ul ref={lista} className="pq-secciones" aria-label="Secciones de la carta" data-un-color={unColor ? '' : undefined} data-ordenando={o.ordenando ? '' : undefined}>
      {secciones.map((s, i) => {
        const { id, nombre } = s
        const no = fuera.has(id)
        const suyo = colores[id] ?? null
        const lugar = o.lugar(id, i)
        return (
          <li key={id} data-caja={id} data-categoria={id} data-fuera={no ? '' : undefined} data-elegida={aqui === id && !no ? '' : undefined} {...lugar} style={{ ...(suyo && vars(varsDeSeccion(suyo, tema))), ...lugar.style }}>
            {!unColor && (
              <Desplegable>
                <DesplegableBoton redondo className="pq-tinte" aria-label={`Color de ${nombre}`} title={`Color de ${nombre}`} disabled={no}>
                  <i aria-hidden />
                </DesplegableBoton>
                <CajaDeColor titulo={nombre} valor={suyo} tema={tema} align="start" alPoner={(hex) => alPintar(id, hex)}>
                  {suyo && (
                    <button type="button" className="pq-de-siempre" onClick={() => alPintar(id, null)}>
                      Volver a su color de siempre
                    </button>
                  )}
                </CajaDeColor>
              </Desplegable>
            )}
            <button type="button" className="pq-seccion" disabled={no} onClick={() => alVer(id)}>
              <b>{nombre}</b>
              <span>{no ? 'No sale' : s.platillos}</span>
            </button>
            <button type="button" className="pq-ojo" aria-pressed={!no} aria-label={no ? `Enseñar ${nombre}` : `Esconder ${nombre}`} onClick={() => alEsconder(id)}>
              <Ico icon={no ? ViewOffSlashIcon : ViewIcon} size={18} />
            </button>
            <button type="button" className="pq-asa" aria-label={`Mover ${nombre}`} aria-keyshortcuts="ArrowUp ArrowDown" {...o.asa(s, i)}>
              <Ico icon={DragDropVerticalIcon} size={18} stroke={2} />
            </button>
          </li>
        )
      })}
    </ul>
  )
}
