import { useState } from 'react'

import { momento } from '~/momentos'
import type { Contesto, Quedo } from '~/site/se-guarda'
import { vars } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { Senal, useSenal } from '~/ui/senal'
import { Tarjeta } from '~/ui/tarjeta'

import { Estado, Seccion } from './marco'
import { SUGERIDOS } from './portal-dice'

// La señal de que se guardó (ui/senal.tsx), con las cuatro cosas que puede contestar el servidor.

/** Lo que tarda la red en la muestra (ms). */
const RED = { buena: 320, lenta: 3200 } as const
const tras = (ms: number, c: Contesto): Quedo => new Promise((di) => window.setTimeout(() => di(c), ms))

export function PiezasSenal({ i }: { i: number }) {
  const [cual, setCual] = useState(0)
  const senal = useSenal<number>()
  const cambia = (queda: () => Quedo) => {
    const nuevo = (cual + 1) % SUGERIDOS.length
    const antes = senal.antesDe('color') ?? cual
    momento('opcion')
    setCual(nuevo)
    senal.anota({ que: `Color ${SUGERIDOS[nuevo]!.nombre.toLowerCase()}`, clave: 'color', antes, deshacer: () => (setCual(antes), true), otra: () => tras(RED.buena, { como: 'si' }) }, queda())
  }
  return (
    <Seccion i={i} titulo="Señal de que se guardó" nota="Para lo que se guarda solo: sale cuando el servidor ya contestó, dice qué cambió y trae «Deshacer»; la muestra responde. Se pone donde no tape nada que se toque. Muchos toques seguidos son una sola, y si no se guardó se queda hasta que se cierre.">
      <Tarjeta i={i + 1} className="sn-pieza flex flex-wrap items-end gap-x-8 gap-y-6 p-6 sm:p-8">
        <i className="sn-muestra" style={vars({ '--de': SUGERIDOS[cual]!.hex })} aria-hidden />
        <Estado nombre="Quedó">
          <Boton tono="secundario" onClick={() => cambia(() => tras(RED.buena, { como: 'si' }))}>
            Cambiar el color
          </Boton>
        </Estado>
        <Estado nombre="Tarda en contestar">
          <Boton tono="secundario" onClick={() => cambia(() => tras(RED.lenta, { como: 'si' }))}>
            Con la red lenta
          </Boton>
        </Estado>
        <Estado nombre="Se guarda al volver">
          <Boton tono="secundario" onClick={() => cambia(() => tras(RED.buena, { como: 'espera', titulo: 'Todavía no se guarda', detalle: 'No hay conexión. Se guarda solo en cuanto vuelva.' }))}>
            Sin conexión
          </Boton>
        </Estado>
        <Estado nombre="No quedó">
          <Boton tono="secundario" onClick={() => cambia(() => tras(RED.buena, { como: 'no', titulo: 'No se guardó', detalle: 'Lo cambia quien dirige el negocio.' }))}>
            Que diga que no
          </Boton>
        </Estado>
        <Senal de={senal} muestra=".sn-muestra" panel=".sn-pieza" />
      </Tarjeta>
    </Seccion>
  )
}
