import { Add01Icon, Cancel01Icon } from '@hugeicons/core-free-icons'

import type { Medida, Platillo } from '~/data/menu'
import { momento } from '~/momentos'
import { editar } from '~/site/carta'

import { Ico } from '../base'
import { Continuo } from '../continuo'
import { NumeroEnSuLugar, TextoEnSuLugar, type Deshacer } from '../en-su-lugar'
import { cambiarPrecio } from './cambiar-precio'
import { nombreLibre } from './nombre-libre'

// CHICO, GRANDE, COPA, BOTELLA: cada una con su precio. Un platillo tiene un solo precio, o dos medidas o más. La primera es la de
// siempre: su precio es el que se ve en la tarjeta. Sólo con el motor: en la demostración no se pregunta.

const MAXIMO = 8

export function MedidasDelPlatillo({ p, d }: { p: Platillo; d: Deshacer }) {
  const son = p.medidas ?? []
  const pon = (medidas: readonly Medida[], precio = p.precio) => {
    // La que queda primero vale lo que el platillo: no lleva precio aparte.
    const listas = medidas.length > 1 ? medidas.map(({ id, nombre, precio: suyo }, i) => ({ id, nombre, ...(i > 0 && { precio: suyo ?? precio }) })) : undefined
    d.anota(editar(p.id, { medidas: listas, ...(precio !== p.precio && { precio }) }))
    momento('opcion')
  }
  const nueva = (nombre: string): Medida => ({ id: crypto.randomUUID(), nombre: nombreLibre(nombre, son.map((m) => m.nombre)), precio: p.precio })
  const quita = (m: Medida) => {
    const quedan = son.filter((x) => x.id !== m.id)
    pon(quedan, quedan[0]?.precio ?? p.precio)
  }
  if (p.peso) return null
  return (
    <fieldset>
      <legend className="text-[0.9375rem] font-medium">Medidas</legend>
      {son.length === 0 && <p className="a-etiqueta mt-0.5">Tiene un solo precio</p>}
      <Continuo como="ul" className="mt-1">
        {son.map((m, i) => (
          <li key={m.id} className="flex min-h-11 items-center gap-2">
            <TextoEnSuLugar valor={m.nombre} etiqueta={`Medida ${m.nombre}`} largo={28} alGuardar={(nombre) => pon(son.map((x) => (x.id === m.id ? { ...x, nombre } : x)))} className="flex-1 text-[0.9375rem]" />
            <NumeroEnSuLugar
              valor={i ? (m.precio ?? p.precio) : p.precio}
              etiqueta={`Precio de ${m.nombre}`}
              antes="$"
              decimales={2}
              alGuardar={(precio) => (i ? pon(son.map((x) => (x.id === m.id ? { ...x, precio } : x))) : cambiarPrecio(p, precio, d))}
              className="text-[0.9375rem] tabular-nums"
            />
            <button type="button" aria-label={`Quitar ${m.nombre}`} onClick={() => quita(m)} className="a-quita press grid size-11 shrink-0 cursor-pointer place-items-center text-suave">
              <Ico icon={Cancel01Icon} size={15} />
            </button>
          </li>
        ))}
      </Continuo>
      {son.length < MAXIMO && (
        <button type="button" onClick={() => pon(son.length ? [...son, nueva('Otra')] : [nueva('Chico'), nueva('Grande')])} className="press flex min-h-11 cursor-pointer items-center gap-2 text-[0.875rem] font-medium">
          <Ico icon={Add01Icon} size={16} /> {son.length ? 'Otra medida' : 'Chico y grande'}
        </button>
      )}
    </fieldset>
  )
}
