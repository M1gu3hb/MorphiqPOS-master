import { Add01Icon, ArrowDown01Icon, Cancel01Icon } from '@hugeicons/core-free-icons'

import { GRUPOS, type Grupo, type GrupoId } from '~/data/menu'
import { momento } from '~/momentos'
import { ponerGrupo } from '~/site/carta'

import { Ico } from '../base'
import { Continuo } from '../continuo'
import { NumeroEnSuLugar, TextoEnSuLugar, type Deshacer } from '../en-su-lugar'

// Las opciones de un grupo (los extras, el término, lo que se quita). Son las mismas en todos los platillos que lo usan: se
// dice en cuántos, y se cambian una vez.

let serie = 0

export function OpcionesDelGrupo({ id, usan, abierto, alAbrir, d }: { id: GrupoId; usan: number; abierto: boolean; alAbrir: (a: boolean) => void; d: Deshacer }) {
  const g = GRUPOS[id]
  const conPrecio = g.modo === 'varias' && id !== 'sin'
  const pon = (opciones: Grupo['opciones'], defecto = g.defecto) => {
    d.anota(ponerGrupo(id, { ...g, opciones, defecto }))
    momento('opcion')
  }
  const cambia = (o: string, c: Partial<Grupo['opciones'][number]>) => pon(g.opciones.map((x) => (x.id === o ? { ...x, ...c } : x)))
  return (
    <div className="mt-2 border-t border-raya pt-1">
      <button type="button" aria-expanded={abierto} onClick={() => alAbrir(!abierto)} className="press flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 text-left">
        <span className="min-w-0 text-[0.875rem]">
          <span className="font-medium">{g.nombre}</span>
          <span className="text-suave"> · {g.opciones.map((o) => o.nombre).join(', ')}</span>
        </span>
        <Ico icon={ArrowDown01Icon} size={16} className={abierto ? 'shrink-0 rotate-180' : 'shrink-0'} />
      </button>
      <Continuo>
        {abierto && (
          <div key="opciones" className="pb-2">
            {usan > 1 && <p className="a-etiqueta mb-1">Cambia en los {usan} platillos que lo usan</p>}
            <Continuo como="ul">
              {g.opciones.map((o) => (
                <li key={o.id} className="flex min-h-11 items-center gap-2">
                  <TextoEnSuLugar valor={o.nombre} etiqueta={`Opción ${o.nombre}`} largo={28} alGuardar={(nombre) => cambia(o.id, { nombre })} className="flex-1 text-[0.9375rem]" />
                  {conPrecio && <NumeroEnSuLugar valor={o.precio ?? null} etiqueta={`Cuánto cuesta ${o.nombre}`} antes="+ $" decimales={2} alGuardar={(precio) => cambia(o.id, { precio })} className="text-[0.9375rem] tabular-nums" />}
                  <button type="button" aria-label={`Quitar ${o.nombre}`} disabled={g.opciones.length < 2} onClick={() => pon(g.opciones.filter((x) => x.id !== o.id), g.defecto === o.id ? g.opciones.find((x) => x.id !== o.id)?.id : g.defecto)} className="a-quita press grid size-11 shrink-0 cursor-pointer place-items-center text-suave">
                    <Ico icon={Cancel01Icon} size={15} />
                  </button>
                </li>
              ))}
            </Continuo>
            <button type="button" onClick={() => pon([...g.opciones, { id: `op-${++serie}`, nombre: 'Nueva', ...(conPrecio && { precio: 20 }) }])} className="press flex min-h-11 cursor-pointer items-center gap-2 text-[0.875rem] font-medium">
              <Ico icon={Add01Icon} size={16} /> Otra opción
            </button>
          </div>
        )}
      </Continuo>
    </div>
  )
}
