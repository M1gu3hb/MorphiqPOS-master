import { SquareLock02Icon } from '@hugeicons/core-free-icons'

import { Ico } from '~/ui/base'

import { Escena, Leyenda, type EscenaProps } from './escena'
import { Disco } from './palomita'

// Cerrar el turno, de la misma familia que el cobro continuo: el disco de cristal con el candado, rodeado por un
// aro de tramos (uno por cada cosa que se hace al cerrar: cuadrar el cajón, guardar el corte, imprimirlo,
// avisarle al dueño). Cada tramo se traza mientras se hace y la leyenda cambia con él; al terminar, el aro se
// recoge en el disco y el candado da paso a la palomita, que vuela al resultado (corte.tsx).

export type PasoCierre = { id: string; texto: string; sub?: string }

const C = 80
const R = 70
/** Un tramo del aro: el i-ésimo de n, con un hueco entre tramos; empieza arriba y va con las manecillas. */
function arco(i: number, n: number) {
  const hueco = n > 1 ? 0.09 : 0
  const a0 = -Math.PI / 2 + (i / n) * 2 * Math.PI + hueco
  const a1 = -Math.PI / 2 + ((i + 1) / n) * 2 * Math.PI - hueco
  const p = (a: number) => `${(C + R * Math.cos(a)).toFixed(2)} ${(C + R * Math.sin(a)).toFixed(2)}`
  return `M ${p(a0)} A ${R} ${R} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`
}

export function EscenaCorte({ fase, discoRef, pasos, paso, fin, subFin }: EscenaProps & { pasos: readonly PasoCierre[]; paso: number; fin: string; subFin?: string }) {
  const acabo = fase === 'pliega' || fase === 'listo' || fase === 'sale'
  const ahora = pasos[Math.min(Math.max(paso, 0), pasos.length - 1)]
  return (
    <Escena metodo="corte" fase={fase}>
      <div className="a-cobro-foco">
        <svg className="a-corte-aro" viewBox="0 0 160 160" fill="none" aria-hidden>
          {pasos.map((p, i) => (
            <g key={p.id} data-va={i === paso ? '' : undefined} data-hecho={i < paso || acabo ? '' : undefined}>
              <path className="a-corte-carril" d={arco(i, pasos.length)} />
              <path className="a-corte-tramo" d={arco(i, pasos.length)} pathLength={1} />
            </g>
          ))}
        </svg>
        <Disco ref={discoRef}>
          <span className="a-cobro-icono">
            <Ico icon={SquareLock02Icon} size={28} stroke={1.5} />
          </span>
        </Disco>
      </div>
      <Leyenda texto={acabo ? fin : (ahora?.texto ?? fin)} sub={acabo ? subFin : ahora?.sub} />
    </Escena>
  )
}
