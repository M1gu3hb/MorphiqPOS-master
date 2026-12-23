import { useState } from 'react'

import { turnoDe, ventanaDe } from '~/data/horas'
import { RelojRuleta } from '~/ui/reloj-ruleta'
import { Tarjeta } from '~/ui/tarjeta'

import { Estado, Seccion } from './marco'

const TARDE = ventanaDe('13:00 a 23:00', { hora: 19, minuto: 40 })
const { abre, cierra } = turnoDe('8:00 a 23:00')
const TODO_EL_DIA = { desde: abre, hasta: cierra }

function Relojes({ i }: { i: number }) {
  const [noche, setNoche] = useState(20 * 60 + 30)
  const [dia, setDia] = useState(14 * 60 + 15)
  return (
    <Tarjeta i={i} className="flex flex-wrap items-start justify-around gap-8 p-6 sm:p-10">
      <Estado nombre="A las 19:40, con cierre a las 23:00" className="w-full max-w-[17.25rem] items-center gap-6">
        <RelojRuleta etiqueta="Hora de la reservación" valor={noche} alCambiar={setNoche} ventana={TARDE} />
      </Estado>
      <Estado nombre="Con todo el día por delante" className="w-full max-w-[17.25rem] items-center gap-6">
        <RelojRuleta etiqueta="Hora de la comida" valor={dia} alCambiar={setDia} ventana={TODO_EL_DIA} />
      </Estado>
      <Estado nombre="Deshabilitado: hoy ya cerró" className="w-full max-w-[13rem] items-center gap-6">
        <RelojRuleta etiqueta="Hora, deshabilitada" valor={23 * 60} alCambiar={() => {}} ventana={{ desde: 0, hasta: 0 }} deshabilitado />
      </Estado>
    </Tarjeta>
  )
}

export function PiezaRelojRuleta({ i }: { i: number }) {
  return (
    <Seccion i={i} titulo="Reloj de ruleta" nota="La hora en dos vueltas: primero la hora y, al detenerse, los minutos. Se empuja con el dedo, el mouse o su rueda; un toque trae la casilla. Lo que no se puede elegir va apagado y la rueda no se queda ahí. Con teclado, la hora y los minutos son dos sliders.">
      <Relojes i={i + 1} />
    </Seccion>
  )
}
