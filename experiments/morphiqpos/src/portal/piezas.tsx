import type { CSSProperties } from 'react'

import type { Categoria } from '~/data/menu'

import { cx, vars } from './base'
import type { Foto, LineaVista, Persona } from './datos/tipos'

// La mesa y quién está en ella, vistas desde arriba: lo que comparten todas las vistas del portal.

export const Quien = ({ p, talla = 28 }: { p: Persona; talla?: number }) => (
  <span className="p-quien" data-categoria={p.cat} style={vars({ '--t': `${talla}px` })} aria-hidden>
    {p.inicial}
  </span>
)

/** Un platillo sobre la mesa: aro hueco mientras no sale; con comida cuando ya está pedido. */
export const Plato = ({ cat, cantidad = 1, estado, className }: { cat: Categoria; cantidad?: number; estado: 'por-pedir' | 'pedido' | 'listo'; className?: string }) => (
  <span className={cx('p-plato', className)} data-categoria={cat} data-estado={estado}>
    <span className="p-plato-comida" />
    {cantidad > 1 && <span className="p-plato-n">{cantidad}</span>}
  </span>
)

/** Las sillas de una mesa larga, como en el mapa: mitad arriba, mitad abajo. */
export const sillas = (n: number) => {
  const lado = Math.ceil(n / 2)
  return Array.from({ length: n }, (_, k) => {
    const abajo = k >= lado
    return { x: (((abajo ? k - lado : k) + 0.5) / lado) * 100, abajo }
  })
}
export const en = (x: number, abajo: boolean): CSSProperties => ({ left: `${7 + x * 0.86}%`, top: abajo ? '94.5%' : '5.5%' })

/**
 * La mesa del comensal: la misma del mapa del mesero. Cada silla se enciende con el color de quien ya abrió el código, y lo
 * que pide cae enfrente de su lugar. Es un dibujo: lo que dice va escrito abajo.
 */
export function MesaViva({ mesa, gente, lineas, yo, talla = 'grande', llama, className }: { mesa: Foto['mesa']; gente: readonly Persona[]; lineas: readonly LineaVista[]; yo: string | null; talla?: 'grande' | 'mini'; llama?: boolean; className?: string }) {
  const s = sillas(mesa.sillas)
  const mini = talla === 'mini'
  return (
    <span className={cx('p-mesa', className)} data-talla={talla} data-llama={llama ? '' : undefined} aria-hidden>
      <span className="p-mesa-onda" />
      {s.map((p, k) => {
        const quien = gente.find((g) => g.silla === k)
        return (
          <span key={k} className="p-silla" data-categoria={quien?.cat} data-suya={quien ? '' : undefined} data-yo={quien && quien.id === yo ? '' : undefined} style={en(p.x, p.abajo)}>
            {!mini && quien?.inicial}
          </span>
        )
      })}
      <span className="p-tabla">
        {gente.map((g) => {
          const silla = s[g.silla]
          const vistas = silla ? lineas.filter((l) => l.de === g.id).slice(mini ? -2 : -4) : []
          return vistas.length ? (
            <span key={g.id} className="p-lugar" data-lado={silla.abajo ? 'abajo' : 'arriba'} data-n={vistas.length} style={{ left: `${silla.x}%` }}>
              {vistas.map((l) => (
                <Plato key={l.id} cat={l.cat} cantidad={mini ? 1 : l.cantidad} estado={l.lista ? 'listo' : l.ronda ? 'pedido' : 'por-pedir'} />
              ))}
            </span>
          ) : null
        })}
      </span>
    </span>
  )
}
