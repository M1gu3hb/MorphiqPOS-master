import { Delete02Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { enPalabras, type InsumoDelAlmacen, type Que, type Unidad } from '~/data/almacen'
import { mxn } from '~/data/restaurante'
import { momento } from '~/momentos'
import { anotarSalida, deshacerOperacion } from '~/site/almacen'

import { avisar } from '../aviso'
import { Boton } from '../controles'
import { Contador } from '../entradas'
import { Motivos } from '../motivos'

const POR_QUE = ['Se echó a perder', 'Se cayó', 'Se quemó', 'Lo comió el equipo'] as const
const DEL_EQUIPO = POR_QUE[3]
/** De a cuánto se suma y con cuánto se empieza, según cómo se mide. */
const PASO: Record<Unidad | 'platillo', { cada: number; empieza: number }> = {
  g: { cada: 100, empieza: 200 },
  ml: { cada: 100, empieza: 200 },
  pieza: { cada: 1, empieza: 1 },
  platillo: { cada: 1, empieza: 1 },
}

/** Se tiró o se lo comió el equipo: cuánto y por qué. Tocar el porqué lo anota; con eso son tres toques. */
export function Salio({ que, nombre, unidad, alListo }: { que: Que; nombre: string; unidad: InsumoDelAlmacen['unidad'] | 'platillo'; alListo: () => void }) {
  const paso = PASO[unidad]
  const [veces, setVeces] = useState(paso.empieza / paso.cada)
  const cuanto = String(veces * paso.cada)
  const anota = (porQue: string) => {
    // La receta de lo que se vende por peso es la de un kilo (o un litro).
    const van = 'platillo' in que && unidad !== 'platillo' ? String(Number(cuanto) / 1000) : cuanto
    const r = anotarSalida(que, van, porQue === DEL_EQUIPO ? 'consumo' : 'merma', porQue)
    momento('quitar')
    alListo()
    avisar({
      titulo: `${porQue}: ${unidad === 'platillo' ? `${cuanto} ${nombre}` : `${enPalabras(cuanto, unidad)} de ${nombre.toLowerCase()}`}`,
      detalle: r.valor === null ? undefined : `Se fueron ${mxn(r.valor / 100)}`,
      icono: Delete02Icon,
      accion: { texto: 'Deshacer', alHacer: () => void deshacerOperacion(r.operacion) },
    })
  }
  return (
    <div className="a-toca grid grid-cols-1 gap-5">
      <div className="flex items-center justify-between gap-4">
        <p className="text-[0.9375rem] font-medium">Cuánto</p>
        <div className="flex items-center gap-2">
          <Contador etiqueta={`Cuánto de ${nombre}`} valor={veces} alCambiar={setVeces} min={1} max={99} />
          {unidad !== 'platillo' && <span className="w-16 text-[0.9375rem] tabular-nums">{unidad === 'pieza' ? (veces === 1 ? 'pieza' : 'piezas') : enPalabras(cuanto, unidad)}</span>}
        </div>
      </div>
      <Motivos titulo="Qué pasó" opciones={POR_QUE} valor={null} alElegir={anota} />
      <Boton tono="fantasma" talla="chico" onClick={alListo} className="justify-self-start">
        No se tiró nada
      </Boton>
    </div>
  )
}
