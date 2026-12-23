import { useState } from 'react'

import { ReglaSinFin } from '~/ui/regla-sin-fin'
import { Tarjeta } from '~/ui/tarjeta'

import { Estado, Seccion } from './marco'

function Reglas({ i }: { i: number }) {
  const [meta, setMeta] = useState(65_000)
  const [grande, setGrande] = useState(2_000_000)
  const [chica, setChica] = useState(1_500)
  return (
    <Tarjeta i={i} className="grid gap-x-12 gap-y-9 p-6 sm:grid-cols-2 sm:p-8">
      <Estado nombre="Con el alfiler de ayer, en $62,140" className="w-full items-stretch">
        <ReglaSinFin className="text-[2.6rem]" etiqueta="Meta del día" valor={meta} alCambiar={setMeta} paso={500} marca={62_140} />
      </Estado>
      <Estado nombre="En millones" className="w-full items-stretch">
        <ReglaSinFin className="text-[2.6rem]" etiqueta="Meta del mes" valor={grande} alCambiar={setGrande} paso={500} />
      </Estado>
      <Estado nombre="Junto al cero, donde se acaba" className="w-full items-stretch">
        <ReglaSinFin className="text-[2.6rem]" etiqueta="Meta chica" valor={chica} alCambiar={setChica} paso={500} />
      </Estado>
      <Estado nombre="Deshabilitada" className="w-full items-stretch">
        <ReglaSinFin className="text-[2.6rem]" etiqueta="Meta, deshabilitada" valor={65_000} alCambiar={() => {}} paso={500} deshabilitado />
      </Estado>
    </Tarjeta>
  )
}

export function PiezaReglaSinFin({ i }: { i: number }) {
  return (
    <Seccion i={i} titulo="Regla sin fin" nota="Una cantidad que se desliza bajo una marca fija y no se acaba: sólo se detiene en cero. Despacio va de $500 en $500; con prisa se aleja y cada raya vale más. Tocar la cifra deja escribirla exacta.">
      <Reglas i={i + 1} />
    </Seccion>
  )
}
