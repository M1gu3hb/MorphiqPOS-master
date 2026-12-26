import { ArrowLeft01Icon } from '@hugeicons/core-free-icons'
import { useEffect } from 'react'

import type { Parte } from '~/data/cuenta-de-cien'
import { abrirVentas } from '~/site/datos/ventas-vivas'
import { usePrefs } from '~/site/prefs'
import { Enlace } from '~/site/router'
import { useVentas, type VentasVivas } from '~/site/ventas'
import { Ico } from '~/ui/base'
import { Segmentado } from '~/ui/controles'
import { MesaConCuenta } from '~/ui/mesa-con-cuenta'
import { Suelta } from '~/ui/tarjeta'

import { Abajo } from './piezas/ventas-abajo'
import { Cifra } from './piezas/ventas-cifra'
import { useEstado, type Estado } from './piezas/ventas-estado'

// VENTAS Y COBRO (P03, aprobada el 23-12-2026). La misma forma que Cajas: una respuesta enorme y, junto, lo que pasa con ella.
// Aquí, una cuenta de $100 en papel: cada cosa que se elige acomoda sus renglones. Todo se guarda solo; el IVA, apagado de
// fábrica y hasta el final, se ve en el papel y se confirma.

const PARTES: readonly { value: Parte; label: string }[] = [
  { value: 'propina', label: 'Propina' },
  { value: 'descuento', label: 'Descuento' },
  { value: 'cobro', label: 'Cobro' },
  { value: 'iva', label: 'IVA' },
]

/** Para quien no ve el papel: la misma cuenta. */
const EnTabla = ({ renglones }: Pick<Estado, 'renglones'>) => (
  <table className="sr-only">
    <caption>Una cuenta de $100</caption>
    <tbody>
      {renglones.map((r) => (
        <tr key={r.id}>
          <th scope="row">{r.izq}</th>
          <td>{r.der}</td>
        </tr>
      ))}
    </tbody>
  </table>
)

function Cabeza({ e }: { e?: Estado }) {
  return (
    <Suelta i={0} className="cj-cabeza">
      <Enlace a="configuracion" className="a-etiqueta cf-regreso">
        <Ico icon={ArrowLeft01Icon} size={17} />
        Configuración
      </Enlace>
      <h1 tabIndex={-1}>Ventas y cobro</h1>
      {e && <Segmentado etiqueta="Qué se cambia" talla="md" opciones={PARTES} valor={e.parte} alCambiar={e.al.ir} />}
    </Suelta>
  )
}

function Pantalla({ ventas }: { ventas: VentasVivas }) {
  const e = useEstado(ventas)
  const { version } = usePrefs()
  return (
    <div className="ac cj vc" data-parte={e.parte} data-ligera={version === 'ligera' ? '' : undefined} data-confirma={e.pendiente?.iva ? '' : undefined}>
      <figure className="ac-mostrador">
        <MesaConCuenta renglones={e.renglones} escena={e.escena} />
        <EnTabla renglones={e.renglones} />
      </figure>
      <Cabeza e={e} />
      <Cifra e={e} />
      <Abajo e={e} />
      <p role="status" className="sr-only">
        {e.dicho}
      </p>
    </div>
  )
}

export default function VentasYCobro() {
  const ventas = useVentas()
  // Con el motor se piden al abrir, y al salir no se queda pintado lo que no se pudo guardar. Si no llegan, se piden solas cada tanto.
  useEffect(() => {
    if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return abrirVentas()
  }, [])
  if (ventas) return <Pantalla ventas={ventas} />
  return (
    <div className="ac cj vc">
      <figure className="ac-mostrador" />
      <Cabeza />
      <div className="ac-dice vc-carga" role="status" aria-label="Cargando">
        <span className="a-hueso" />
        <span className="a-hueso" />
        <span className="a-hueso" />
      </div>
    </div>
  )
}
