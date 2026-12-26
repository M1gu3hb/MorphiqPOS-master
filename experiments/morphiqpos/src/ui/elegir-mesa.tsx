import { Table01Icon } from '@hugeicons/core-free-icons'
import { useState, type ReactNode } from 'react'

import { esDeLlevar } from '~/data/llevar'
import type { Mesa } from '~/data/salon'
import { armarOtra, atender, usePedidos } from '~/site/llevar'
import { navegar } from '~/site/router'

import { vars } from './base'
import { BolsasPorCobrar } from './llevar/por-cobrar'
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
  bolsas = false,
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
  /** También se eligen las bolsas por pagar. */
  bolsas?: boolean
  children: ReactNode
}) {
  const [abierto, setAbierto] = useState(false)
  const porPagar = usePedidos().filter((p) => !p.pagado && p.lineas.length > 0)
  return (
    <Desplegable open={abierto} onOpenChange={setAbierto}>
      <DesplegableBoton talla={talla} icono={Table01Icon} disabled={disabled} className={className}>
        {children}
      </DesplegableBoton>
      <DesplegableCaja sobre="edge" align="start" style={vars({ '--a-ancho': '23rem' })}>
        {/* `data-al-dia`: con esto abierto, lo que llega del servidor sí se ve (datos/menu-abierto.ts). */}
        <div className="px-1" data-al-dia="">
          <DesplegableTitulo>{titulo}</DesplegableTitulo>
          <DesplegableNota className="mt-1">{nota}</DesplegableNota>
        </div>
        {bolsas && (
          <BolsasPorCobrar
            pedidos={porPagar}
            valor={valor}
            alElegir={(p) => {
              atender(p)
              setAbierto(false)
            }}
            alPoner={() => {
              armarOtra()
              navegar('para-llevar')
            }}
          />
        )}
        <SelectorMesa
          className="a-elegir-mesa a-desplegable-cuerpo a-desliza"
          mesas={mesas.filter((m) => !esDeLlevar(m.n))}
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
