import { Add01Icon } from '@hugeicons/core-free-icons'
import { useId, useState } from 'react'

import { costoDeRenglon, daLaVuelta, enPalabras, entender, type Almacen, type InsumoDelAlmacen, type Preparacion, type Renglon, type Unidad } from '~/data/almacen'
import { mxn } from '~/data/restaurante'
import { momento } from '~/momentos'
import { guardarInsumo, guardarPreparacion, idNuevo, insumoNuevo } from '~/site/almacen'

import { Envase } from '../almacen/envase'
import { cx, Ico } from '../base'
import type { Deshacer } from '../en-su-lugar'
import { CAMPO } from '../entradas'

/** Lo que se pone si no se dijo cuánto. Se corrige en el renglón. */
const DE_ENTRADA: Record<Unidad, string> = { g: '100', ml: '50', pieza: '1' }
const CABEN = 4

type Opcion = ({ de: 'insumo' } & InsumoDelAlmacen) | ({ de: 'preparacion' } & Preparacion)

/** Se escribe como se dice y Enter lo agrega. Lo que no existe se da de alta aquí mismo, sin costo hasta que se compre. */
export function AgregarRenglon({ a, en, ya, alAgregar, d }: { a: Almacen; /** La preparación que se está escribiendo: no puede llevarse a sí misma. */ en: string | null; ya: readonly Renglon[]; alAgregar: (r: Renglon) => void; d: Deshacer }) {
  const id = useId()
  const [texto, setTexto] = useState('')
  const [va, setVa] = useState(0)
  const puestos = new Set(ya.map((r) => r.id))
  const todo: readonly Opcion[] = [
    ...a.insumos.map((i) => ({ de: 'insumo' as const, ...i })),
    ...a.preparaciones.filter((p) => !en || !daLaVuelta(a, en, p.id)).map((p) => ({ de: 'preparacion' as const, ...p })),
  ].filter((x) => !puestos.has(x.id))
  const e = entender(texto, todo)
  const halla = e.halla.slice(0, CABEN)
  const nuevo = e.nombre.length >= 3 && !halla.some((x) => x.nombre.toLowerCase() === e.nombre.toLowerCase())
  const cuantas = halla.length + (nuevo ? 2 : 0)
  const elegida = Math.min(va, cuantas - 1)
  const renglon = (x: Pick<Opcion, 'de' | 'id' | 'unidad'>): Renglon => ({ de: x.de, id: x.id, cantidad: e.cantidad ?? DE_ENTRADA[x.unidad], mermaPb: 0, cuando: 'siempre' })
  const limpia = () => {
    setTexto('')
    setVa(0)
    momento('agregar')
  }
  const alta = (como: 'insumo' | 'preparacion') => {
    if (como === 'insumo') {
      const i = insumoNuevo(e.nombre, e.unidad ?? 'g')
      d.anota(guardarInsumo(i))
      alAgregar(renglon({ de: 'insumo', id: i.id, unidad: i.unidad }))
    } else {
      const p: Preparacion = { id: idNuevo('prep'), nombre: e.nombre.charAt(0).toUpperCase() + e.nombre.slice(1), unidad: e.unidad ?? 'g', rinde: '1000', renglones: [] }
      d.anota(guardarPreparacion(p))
      alAgregar(renglon({ de: 'preparacion', id: p.id, unidad: p.unidad }))
    }
    limpia()
  }
  const elige = (n: number) => {
    const x = halla[n]
    if (x) {
      alAgregar(renglon(x))
      limpia()
    } else if (nuevo) alta(n === halla.length ? 'insumo' : 'preparacion')
  }
  // Sólo si el cursor de verdad se mueve: la lista sale debajo de él, y estar ahí no es escoger.
  const fila = (n: number) => ({ id: `${id}-${n}`, role: 'option' as const, 'aria-selected': n === elegida, onPointerMove: (ev: React.PointerEvent) => (ev.movementX || ev.movementY) && n !== va && setVa(n), onMouseDown: (ev: React.MouseEvent) => ev.preventDefault(), onClick: () => elige(n), className: cx('a-opcion-insumo', n === elegida && 'a-opcion-puesta') })
  return (
    <div className="relative">
      <input
        type="text"
        role="combobox"
        aria-label="Agregar a la receta"
        aria-expanded={cuantas > 0 && texto !== ''}
        aria-controls={`${id}-lista`}
        aria-activedescendant={cuantas > 0 && texto ? `${id}-${elegida}` : undefined}
        autoComplete="off"
        value={texto}
        placeholder="200 g arrachera"
        onChange={(ev) => {
          setTexto(ev.target.value)
          setVa(0)
        }}
        onKeyDown={(ev) => {
          if (ev.key === 'ArrowDown') setVa(Math.min(elegida + 1, cuantas - 1))
          else if (ev.key === 'ArrowUp') setVa(Math.max(elegida - 1, 0))
          else if (ev.key === 'Enter' && texto) elige(elegida)
          else if (ev.key === 'Escape' && texto) {
            ev.stopPropagation()
            setTexto('')
          } else return
          ev.preventDefault()
        }}
        className={CAMPO}
      />
      {texto !== '' && cuantas > 0 && (
        <ul id={`${id}-lista`} role="listbox" aria-label="Lo que se puede agregar" className="a-asoma mt-1">
          {halla.map((x, n) => {
            const cuesta = costoDeRenglon(a, renglon(x))
            return (
              <li key={x.id} {...fila(n)}>
                <span className="a-renglon-envase">{x.de === 'insumo' ? <Envase i={x} /> : <Envase i={{ envase: 'frasco', color: '#a8794f', existencia: '3', lleno: '4' }} />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.9375rem] font-medium">{x.nombre}</span>
                  <span className="a-etiqueta block truncate">{x.de === 'preparacion' ? 'Se prepara aquí' : x.existencia === null ? 'Sin cuenta' : `Hay ${enPalabras(x.existencia, x.unidad)}`}</span>
                </span>
                <span className="shrink-0 text-right text-[0.875rem] tabular-nums">
                  {enPalabras(renglon(x).cantidad, x.unidad)}
                  <span className="block text-suave">{cuesta === null ? 'sin costo' : mxn(Number(cuesta) / 100)}</span>
                </span>
              </li>
            )
          })}
          {nuevo && (
            <>
              <li {...fila(halla.length)}>
                <span className="a-renglon-envase">
                  <Ico icon={Add01Icon} size={18} />
                </span>
                <span className="text-[0.9375rem]">
                  <span className="font-medium">«{e.nombre}»</span> se compra
                </span>
              </li>
              <li {...fila(halla.length + 1)}>
                <span className="a-renglon-envase">
                  <Ico icon={Add01Icon} size={18} />
                </span>
                <span className="text-[0.9375rem]">
                  <span className="font-medium">«{e.nombre}»</span> se prepara aquí
                </span>
              </li>
            </>
          )}
        </ul>
      )}
    </div>
  )
}
