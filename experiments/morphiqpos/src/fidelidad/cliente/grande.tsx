import type { ReactNode } from 'react'

import { vars } from '~/portal/base'

import { LETRAS, type LetraDeCara } from '../cara/letras'

/** Lo grande de la página, en la letra de la tarjeta y tan grande como quepa: un renglón si es corto, dos si no. `--letra-*` lo pone la página. */
export function Grande({ children, de: Que = 'h1', className = '' }: { children: string; de?: 'h1' | 'h2'; className?: string }): ReactNode {
  const larga = children.length > 15
  const palabra = Math.max(...children.split(/\s+/).map((x) => x.length))
  return (
    <Que className={`tc-grande ${className}`} data-larga={larga || undefined} style={vars({ '--letras': Math.max(palabra, larga ? children.length / 1.7 : children.length) })}>
      {children}
    </Que>
  )
}
/** La letra de la tarjeta, para toda la página. */
export function letraEnVars(id: LetraDeCara) {
  const { titulo: t, ancho } = LETRAS[id]
  return { '--letra': t.familia, '--letra-peso': t.peso, '--letra-aire': t.aire, '--letra-renglon': t.renglon, '--letra-ancho': ancho, '--letra-escala': t.escala, '--letra-caja': t.mayusculas ? 'uppercase' : 'none' } as const
}
