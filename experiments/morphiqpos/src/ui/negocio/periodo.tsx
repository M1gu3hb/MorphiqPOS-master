import { useState } from 'react'

import { LARGO_MAXIMO } from '~/data/reportes'

import { vars } from '../base'
import { aIso, Calendario, deIso } from '../calendario'
import { Desplegable, DesplegableBoton, DesplegableCaja, DesplegableTitulo } from '../menus'

export type Fechas = { desde: string; hasta: string }

const CORTA = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })
const mueve = (iso: string, dias: number) => {
  const d = deIso(iso)
  d.setDate(d.getDate() + dias)
  return aIso(d)
}
/** Para empezar: las dos semanas anteriores a hoy, que ni la semana ni el mes enseñan solas. */
export const DOS_SEMANAS = (): Fechas => ({ desde: mueve(aIso(new Date()), -13), hasta: aIso(new Date()) })

function Fecha({ dice, etiqueta, valor, min, max, alCambiar }: { dice: string; etiqueta: string; valor: string; min?: string; max: string; alCambiar: (iso: string) => void }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <Desplegable open={abierto} onOpenChange={setAbierto}>
      <DesplegableBoton talla="chico" aria-label={`${etiqueta}: ${CORTA.format(deIso(valor))}. Cambiarlo`}>
        <span className="font-normal text-suave">{dice}</span> {CORTA.format(deIso(valor))}
      </DesplegableBoton>
      <DesplegableCaja align="start" style={vars({ '--a-ancho': '22rem' })}>
        <DesplegableTitulo>{etiqueta}</DesplegableTitulo>
        <div className="a-desplegable-cuerpo a-desliza mt-2!">
          <Calendario
            etiqueta={etiqueta}
            valor={valor}
            min={min}
            max={max}
            alCambiar={(iso) => {
              alCambiar(iso)
              setAbierto(false)
            }}
          />
        </div>
      </DesplegableCaja>
    </Desplegable>
  )
}

/** De qué día a qué día. Si una pasa a la otra, la otra la sigue; y nunca más de tres meses de una vez. */
export function EntreFechas({ abierto, fechas: { desde, hasta }, alCambiar }: { abierto: boolean; fechas: Fechas; alCambiar: (f: Fechas) => void }) {
  const hoy = aIso(new Date())
  const lejos = (iso: string) => mueve(iso, 1 - LARGO_MAXIMO)
  return (
    <div data-abierto={abierto ? '' : undefined}>
      <div className="a-dobla" inert={!abierto}>
        <div>
          <div className="my-3 flex flex-wrap items-center gap-2">
            <Fecha dice="Del" etiqueta="Primer día" valor={desde} max={hoy} alCambiar={(d) => alCambiar({ desde: d, hasta: hasta < d ? d : hasta > mueve(d, LARGO_MAXIMO - 1) ? mueve(d, LARGO_MAXIMO - 1) : hasta })} />
            <Fecha dice="al" etiqueta="Último día" valor={hasta} max={hoy} alCambiar={(h) => alCambiar({ hasta: h, desde: desde > h ? h : desde < lejos(h) ? lejos(h) : desde })} />
          </div>
        </div>
      </div>
    </div>
  )
}
