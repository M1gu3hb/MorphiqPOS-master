import { Table01Icon } from '@hugeicons/core-free-icons'
import { useState, type ReactNode } from 'react'

import type { Mesa } from '~/data/salon'

import { vars } from './base'
import { SelectorMesa } from './mesa'
import { Desplegable, DesplegableBoton, DesplegableCaja, DesplegableNota, DesplegableTitulo } from './menus'

/**
 * «Cambiar mesa» / «Cobrar otra mesa»: el botón se despliega en una tarjeta de vidrio con la retícula de
 * mesas por zona (antes era una hoja). Elegir una cierra la tarjeta, que vuelve a ser el botón.
 */
export function ElegirMesa({
  titulo,
  nota,
  mesas,
  valor,
  puede,
  alElegir,
  talla,
  disabled,
  className,
  children,
}: {
  titulo: string
  nota: string
  mesas: readonly Mesa[]
  valor: number | null
  puede: (m: Mesa) => boolean
  alElegir: (n: number) => void
  talla?: 'normal' | 'chico'
  disabled?: boolean
  className?: string
  children: ReactNode
}) {
  const [abierto, setAbierto] = useState(false)
  return (
    <Desplegable open={abierto} onOpenChange={setAbierto}>
      <DesplegableBoton talla={talla} icono={Table01Icon} disabled={disabled} className={className}>
        {children}
      </DesplegableBoton>
      <DesplegableCaja sobre="edge" align="start" style={vars({ '--a-ancho': '23rem' })}>
        <div className="px-1">
          <DesplegableTitulo>{titulo}</DesplegableTitulo>
          <DesplegableNota className="mt-1">{nota}</DesplegableNota>
        </div>
        <SelectorMesa
          className="a-elegir-mesa a-desplegable-cuerpo a-desliza"
          mesas={mesas}
          valor={valor}
          puede={puede}
          alElegir={(n) => {
            alElegir(n)
            setAbierto(false)
          }}
        />
      </DesplegableCaja>
    </Desplegable>
  )
}
