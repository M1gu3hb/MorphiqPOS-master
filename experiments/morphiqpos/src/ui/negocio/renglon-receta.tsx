import { ArrowRight01Icon, Delete02Icon } from '@hugeicons/core-free-icons'

import { costoDeRenglon, enPalabras, insumoDe, type Almacen, type Renglon } from '~/data/almacen'
import { mxn } from '~/data/restaurante'

import { Envase } from '../almacen/envase'
import { cx, Ico } from '../base'
import { Boton } from '../controles'
import { NumeroEnSuLugar } from '../en-su-lugar'
import { Deslizador, FilaInterruptor } from '../entradas'

const LO_MAS_QUE_SE_PIERDE = 60

/** Un insumo de la receta, en su envase y con lo que queda de él. La cantidad se corrige ahí; lo demás, al tocarlo. */
export function RenglonDeReceta({ a, r, primero, abierto, alAbrir, alEntrar, alCambiar, alQuitar }: { a: Almacen; r: Renglon; /** Es el que se acaba primero. */ primero: boolean; abierto: boolean; alAbrir: (x: boolean) => void; alEntrar: () => void; alCambiar: (c: Partial<Renglon>) => void; alQuitar: () => void }) {
  const i = r.de === 'insumo' ? insumoDe(a, r.id) : undefined
  const prep = r.de === 'preparacion' ? a.preparaciones.find((p) => p.id === r.id) : undefined
  const nombre = i?.nombre ?? prep?.nombre ?? 'Ya no está'
  const unidad = i?.unidad ?? prep?.unidad ?? 'g'
  const cuesta = costoDeRenglon(a, r)
  const merma = Math.round(r.mermaPb / 100)
  const primerColor = insumoDe(a, prep?.renglones[0]?.id ?? '')
  const detalle = [
    prep ? prep.renglones.map((x) => insumoDe(a, x.id)?.nombre.toLowerCase()).filter(Boolean).slice(0, 3).join(', ') : i?.existencia == null ? 'sin cuenta' : `hay ${enPalabras(i.existencia, i.unidad)}`,
    merma > 0 && `se pierde ${merma} %`,
    r.cuando === 'llevar' && 'sólo para llevar',
  ]
  return (
    <li>
      <div className="flex min-h-[3.75rem] items-center gap-2 py-1.5 sm:gap-3">
        <button type="button" aria-expanded={abierto} aria-label={`Más de ${nombre}`} onClick={() => alAbrir(!abierto)} className="press flex min-w-0 flex-1 cursor-pointer items-center gap-3 self-stretch text-left">
          <span className="a-renglon-envase">{i ? <Envase i={i} /> : primerColor && <Envase i={{ envase: 'frasco', color: primerColor.color, existencia: '3', lleno: '4' }} />}</span>
          <span className="min-w-0">
            <span className="block text-[0.9375rem] leading-snug font-medium">{nombre}</span>
            <span className={cx('a-etiqueta block', primero && 'text-alerta')}>{detalle.filter(Boolean).join(' · ')}</span>
          </span>
        </button>
        <NumeroEnSuLugar valor={Number(r.cantidad)} etiqueta={`Cuánto lleva de ${nombre}`} despues={unidad === 'pieza' ? 'pza' : unidad} decimales={2} alGuardar={(n) => alCambiar({ cantidad: String(n) })} className="shrink-0 text-[0.9375rem] tabular-nums" />
        <span className="w-[4.25rem] shrink-0 text-right text-[0.9375rem] text-suave tabular-nums">{cuesta === null ? 'sin costo' : mxn(Number(cuesta) / 100)}</span>
      </div>
      {abierto && (
        <div className="a-asoma grid grid-cols-1 gap-3 pb-4 pl-[3.5rem]">
          {prep ? (
            <Boton tono="secundario" talla="chico" icono={ArrowRight01Icon} onClick={alEntrar} className="justify-self-start">
              Ver cómo se hace
            </Boton>
          ) : (
            <div>
              <p className="text-[0.875rem]">{merma === 0 ? 'No se pierde nada al limpiar' : `Al limpiar se pierde ${merma} %: salen ${enPalabras(String(Math.round((Number(r.cantidad) / (1 - merma / 100)) * 10) / 10), unidad)}`}</p>
              <Deslizador className="mt-2" etiqueta="Lo que se pierde al limpiar" texto={`${merma} por ciento`} min={0} max={LO_MAS_QUE_SE_PIERDE} valor={merma} alCambiar={(n) => alCambiar({ mermaPb: n * 100 })} />
            </div>
          )}
          <FilaInterruptor activo={r.cuando === 'llevar'} alCambiar={(v) => alCambiar({ cuando: v ? 'llevar' : 'siempre' })} titulo="Sólo si es para llevar" />
          <Boton tono="fantasma" talla="chico" antes={Delete02Icon} onClick={alQuitar} className="justify-self-start">
            Quitar de la receta
          </Boton>
        </div>
      )}
    </li>
  )
}
