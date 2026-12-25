import { useId, useState } from 'react'

import { gruposCon, GRUPOS, opcionesConRetiradas, opcionesDe, precioDe, type GrupoId, type Opciones, type Platillo } from '~/data/menu'
import { enDinero } from '~/data/restaurante'

import { cx, teclasRadio } from '../base'

// Cómo va un platillo: sus opciones por grupo (término, extras, sin…), cuántos y la nota para cocina. Lo usan
// «Personalizar» en la carta (antes de agregar) y la hoja de una línea de la comanda (antes de enviarla).

/** Lo que se elige: opciones por grupo, cantidad y nota. Empieza en lo de fábrica del platillo o en lo que se le pase. */
export function useEleccion(p: Platillo, inicial?: { opciones: Opciones; nota?: string }) {
  const [opciones, setOpciones] = useState<Opciones>(() => inicial?.opciones ?? opcionesDe(p))
  const [cantidad, setCantidad] = useState(1)
  const [nota, setNota] = useState(inicial?.nota ?? '')
  const alternar = (g: GrupoId, id: string) =>
    setOpciones((o) => {
      const tiene = o[g] ?? []
      if (GRUPOS[g].modo === 'una') return { ...o, [g]: [id] }
      return { ...o, [g]: tiene.includes(id) ? tiene.filter((x) => x !== id) : [...tiene, id] }
    })
  return { opciones, alternar, cantidad, setCantidad, nota, setNota, importe: precioDe(p, opciones) * cantidad }
}
export type Eleccion = ReturnType<typeof useEleccion>

/** Los grupos de opciones y la nota para cocina. */
export function Grupos({ p, e }: { p: Platillo; e: Eleccion }) {
  const idNota = useId()
  // Lo que ya estaba pedido y se quitó de la carta se sigue viendo aquí: si no, no habría cómo quitárselo a la línea.
  const [pedidas] = useState(e.opciones)
  return (
    <div className="grid gap-5">
      {gruposCon(p, pedidas).map((g) => {
        const grupo = GRUPOS[g]
        return (
          <fieldset key={g}>
            <legend className="flex w-full items-baseline justify-between gap-3">
              <span className="text-[0.9375rem] font-medium">{grupo.nombre}</span>
              <span className="a-etiqueta">{grupo.modo === 'una' ? 'Elige uno' : 'Los que quieras'}</span>
            </legend>
            {/* «Elige uno» es un grupo de radios (flechas para cambiar); «Los que quieras», botones que se alternan. */}
            <div role={grupo.modo === 'una' ? 'radiogroup' : undefined} aria-label={grupo.modo === 'una' ? grupo.nombre : undefined} className="mt-2.5 flex flex-wrap gap-2">
              {opcionesConRetiradas(g, pedidas[g] ?? []).map((o, j) => {
                const puesta = e.opciones[g]?.includes(o.id) ?? false
                const una = grupo.modo === 'una'
                const alguna = (e.opciones[g]?.length ?? 0) > 0
                const marca = una ? { role: 'radio', 'aria-checked': puesta, tabIndex: puesta || (!alguna && j === 0) ? 0 : -1, onKeyDown: teclasRadio } : { 'aria-pressed': puesta }
                return (
                  <button key={o.id} type="button" {...marca} onClick={() => e.alternar(g, o.id)} className={cx('a-pestana', !puesta && 'a-hundido')}>
                    {o.nombre}
                    {o.precio && <span className={cx('font-normal tabular-nums', puesta ? 'opacity-80' : 'text-suave')}>+{enDinero(o.precio)}</span>}
                  </button>
                )
              })}
            </div>
          </fieldset>
        )
      })}
      <div>
        <label htmlFor={idNota} className="text-[0.9375rem] font-medium">
          Nota para cocina
        </label>
        <input
          id={idNota}
          type="text"
          name="nota"
          value={e.nota}
          maxLength={60}
          autoComplete="off"
          onChange={(ev) => e.setNota(ev.target.value)}
          placeholder="Por ejemplo: alergia a la nuez…"
          className="a-hundido mt-2.5 block h-11 w-full rounded-control px-4 text-[0.9375rem] outline-offset-2 placeholder:text-suave"
        />
      </div>
    </div>
  )
}
