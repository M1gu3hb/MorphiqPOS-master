import { Alert02Icon, CashierIcon, PackageIcon } from '@hugeicons/core-free-icons'

import { otroDia } from '~/data/cajas'
import { ALCANZA, POR_ACABARSE } from '~/data/insumos'
import { MOTOR } from '~/site/datos/encendido'
import { useCajas } from '~/site/reglas-caja'
import { BotonEnlace } from '~/ui/controles'
import { Desplegable, DesplegableBoton, DesplegableCaja, DesplegableTitulo } from '~/ui/menus'

/**
 * Lo que le toca atender a quien manda, bajo el titular del día: el corte que se quedó sin hacer, las cajas abiertas y
 * lo que se está acabando. Cada cosa lleva a donde se resuelve. Si no hay nada pendiente, no ocupa lugar.
 */
export function PorAtender() {
  const { cajas } = useCajas()
  const deOtroDia = cajas.filter((c) => c.turno?.dia)
  const abiertas = cajas.filter((c) => c.turno && !c.turno.dia)
  const insumos = MOTOR ? [] : POR_ACABARSE
  if (!deOtroDia.length && !abiertas.length && !insumos.length) return null
  return (
    <ul aria-label="Por atender" className="mt-4 flex flex-wrap gap-2">
      {deOtroDia.map((c) => (
        <li key={c.id}>
          <BotonEnlace a="corte" tono="secundario" talla="chico" antes={Alert02Icon}>
            Falta el corte de {c.nombre}, {otroDia(c.turno!.dia!, new Date()).corto}
          </BotonEnlace>
        </li>
      ))}
      {abiertas.length > 0 && (
        <li>
          <BotonEnlace a="corte" tono="secundario" talla="chico" antes={CashierIcon}>
            {abiertas.length === 1 ? `${abiertas[0].nombre} abierta` : `${abiertas.length} cajas abiertas`}
          </BotonEnlace>
        </li>
      )}
      {insumos.length > 0 && (
        <li>
          <Desplegable>
            <DesplegableBoton talla="chico" icono={PackageIcon}>
              {insumos.length === 1 ? '1 insumo bajo' : `${insumos.length} insumos bajos`}
            </DesplegableBoton>
            <DesplegableCaja align="start">
              <DesplegableTitulo>Por acabarse</DesplegableTitulo>
              <ul className="mt-2 divide-y divide-raya">
                {insumos.map((x) => (
                  <li key={x.id} className="flex items-baseline justify-between gap-4 py-2.5">
                    <span className="min-w-0">
                      <span className="block text-[0.9375rem] font-medium text-pretty">{x.nombre}</span>
                      <span className="a-etiqueta">{ALCANZA[x.alcanza]}</span>
                    </span>
                    <span className="shrink-0 text-[0.875rem] text-suave tabular-nums">{x.queda}</span>
                  </li>
                ))}
              </ul>
            </DesplegableCaja>
          </Desplegable>
        </li>
      )}
    </ul>
  )
}
