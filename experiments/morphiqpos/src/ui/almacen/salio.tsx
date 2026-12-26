import { Delete02Icon, PackageIcon } from '@hugeicons/core-free-icons'
import { useState, type ReactNode } from 'react'

import { enPalabras, veces as por, type InsumoDelAlmacen, type Unidad } from '~/data/almacen'
import { comoViene, vieneDeA } from '~/data/nota-compra'
import { mxn } from '~/data/restaurante'
import { momento } from '~/momentos'
import { anotarEntrada, anotarSalida, deshacerOperacion, useAlmacen, type LoQueSale } from '~/site/almacen'
import { despues } from '~/site/datos/gesto'

import { avisar } from '../aviso'
import { Boton } from '../controles'
import { Contador } from '../entradas'
import { Motivos } from '../motivos'

const POR_QUE = ['Se echó a perder', 'Se cayó', 'Se quemó', 'Lo comió el equipo'] as const
const DEL_EQUIPO = POR_QUE[3]
/** Del motor caben éstos: los primeros son los que más usa el negocio. */
const CABEN = 5
/** De a cuánto se suma y con cuánto se empieza, según cómo se mide. */
const PASO: Record<Unidad | 'platillo', { cada: number; empieza: number }> = {
  g: { cada: 100, empieza: 200 },
  ml: { cada: 100, empieza: 200 },
  pieza: { cada: 1, empieza: 1 },
  platillo: { cada: 1, empieza: 1 },
}

const Cuanto = ({ nombre, valor, alCambiar, dice }: { nombre: string; valor: number; alCambiar: (n: number) => void; dice: ReactNode }) => (
  <div className="flex items-center justify-between gap-4">
    <p className="text-[0.9375rem] font-medium">Cuánto</p>
    <div className="flex items-center gap-2">
      <Contador etiqueta={`Cuánto de ${nombre}`} valor={valor} alCambiar={alCambiar} min={1} max={99} />
      {dice}
    </div>
  </div>
)

/** Se tiró o se lo comió el equipo: cuánto y por qué. Tocar el porqué lo anota; con eso son tres toques. */
export function Salio({ que, nombre, unidad, alListo }: { que: LoQueSale; nombre: string; unidad: InsumoDelAlmacen['unidad'] | 'platillo'; alListo: () => void }) {
  const paso = PASO[unidad]
  const [veces, setVeces] = useState(paso.empieza / paso.cada)
  const cuanto = String(veces * paso.cada)
  const { servidor } = useAlmacen()
  /** Con el motor, el que se tocó, mientras contesta. */
  const [va, setVa] = useState<string | null>(null)
  const anota = (porQue: string) => {
    if (va) return
    setVa(porQue)
    // La receta de lo que se vende por peso es la de un kilo (o un litro).
    const van = 'platillo' in que && unidad !== 'platillo' ? String(Number(cuanto) / 1000) : cuanto
    despues(anotarSalida(que, van, porQue === DEL_EQUIPO ? 'consumo' : 'merma', porQue), (r) => {
      momento('quitar')
      alListo()
      avisar({
        titulo: `${porQue}: ${unidad === 'platillo' ? `${cuanto} ${nombre}` : `${enPalabras(cuanto, unidad)} de ${nombre.toLowerCase()}`}`,
        detalle: r.valor === null ? undefined : `Se fueron ${mxn(r.valor / 100)}`,
        icono: Delete02Icon,
        accion: r.operacion ? { texto: 'Deshacer', alHacer: () => void deshacerOperacion(r.operacion) } : undefined,
      })
    }, () => setVa(null))
  }
  return (
    <div className="a-toca grid grid-cols-1 gap-5">
      <Cuanto nombre={nombre} valor={veces} alCambiar={setVeces} dice={unidad !== 'platillo' && <span className="w-16 text-[0.9375rem] tabular-nums">{unidad === 'pieza' ? (veces === 1 ? 'pieza' : 'piezas') : enPalabras(cuanto, unidad)}</span>} />
      <Motivos titulo="Qué pasó" opciones={servidor ? [...servidor.motivos.slice(0, CABEN), DEL_EQUIPO] : POR_QUE} valor={va} alElegir={anota} />
      <Boton tono="fantasma" talla="chico" onClick={alListo} className="justify-self-start">
        No se tiró nada
      </Boton>
    </div>
  )
}

/** Llegó sin nota: un regalo, o lo que ya había y nadie anotó. Se cuenta como viene. */
export function Llego({ i, alListo }: { i: InsumoDelAlmacen; alListo: () => void }) {
  const [cuantas, setCuantas] = useState(1)
  const [va, setVa] = useState(false)
  const total = por(vieneDeA(i), String(cuantas))
  const anota = () => {
    setVa(true)
    despues(anotarEntrada(i.id, total, 'Llegó sin nota'), (r) => {
      momento('agregar')
      alListo()
      avisar({ titulo: `Llegó: ${enPalabras(total, i.unidad)} de ${i.nombre.toLowerCase()}`, icono: PackageIcon, accion: r.operacion ? { texto: 'Deshacer', alHacer: () => void deshacerOperacion(r.operacion) } : undefined })
    }, () => setVa(false))
  }
  return (
    <div className="a-toca grid grid-cols-1 gap-5">
      <Cuanto nombre={i.nombre} valor={cuantas} alCambiar={setCuantas} dice={<span className="min-w-16 text-[0.9375rem] tabular-nums">{comoViene(i, cuantas)}{i.presentacion && i.unidad !== 'pieza' && <span className="a-etiqueta block">{enPalabras(total, i.unidad)}</span>}</span>} />
      <Boton antes={PackageIcon} cargando={va} onClick={anota} data-sonido="ninguno">Esto llegó</Boton>
      <Boton tono="fantasma" talla="chico" onClick={alListo} className="justify-self-start">
        No llegó nada
      </Boton>
    </div>
  )
}
