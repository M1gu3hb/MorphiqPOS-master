import { ArrowLeft01Icon } from '@hugeicons/core-free-icons'

import { REGRESO } from '~/site/configuracion'
import { useDatosDelNegocio, usePorQueFaltan, type DatosVivos } from '~/site/datos/datos'
import { usePrefs } from '~/site/prefs'
import { Enlace } from '~/site/router'
import { Archivo } from '~/ui/archivo'
import { Ico } from '~/ui/base'
import { Segmentado } from '~/ui/controles'
import { Suelta } from '~/ui/tarjeta'

import { Abajo } from './piezas/datos-abajo'
import { Respuesta } from './piezas/datos-cifra'
import { useEstado, type Estado, type Parte } from './piezas/datos-estado'

// DATOS (P12). La misma forma que Cajas y Ventas, con la caja de archivo: se saca lo que se quiera, se trae la carta viendo antes
// qué cambia, y se deja en ceros viendo qué se va.

const PARTES: readonly { value: Parte; label: string }[] = [
  { value: 'sacar', label: 'Sacar' },
  { value: 'traer', label: 'Traer' },
  { value: 'ceros', label: 'En ceros' },
]
function Cabeza({ e }: { e?: Estado }) {
  return (
    <Suelta i={0} className="cj-cabeza">
      <Enlace a={REGRESO[0]} className="a-etiqueta cf-regreso">
        <Ico icon={ArrowLeft01Icon} size={17} />
        {REGRESO[1]}
      </Enlace>
      <h1 tabIndex={-1}>Datos</h1>
      {e && <Segmentado etiqueta="Qué se hace" talla="md" opciones={PARTES} valor={e.parte} alCambiar={e.al.ir} />}
    </Suelta>
  )
}
function Pantalla({ vivos }: { vivos: DatosVivos }) {
  const e = useEstado(vivos)
  const { version } = usePrefs()
  return (
    <div className="ac cj vc dt" data-parte={e.parte} data-ligera={version === 'ligera' ? '' : undefined}>
      <figure className="ac-mostrador">
        <Archivo es={e.es} />
      </figure>
      <Cabeza e={e} />
      <Respuesta e={e} />
      <Abajo e={e} />
    </div>
  )
}
export default function Datos() {
  const vivos = useDatosDelNegocio()
  const porque = usePorQueFaltan()
  if (vivos) return <Pantalla vivos={vivos} />
  return (
    <div className="ac cj vc dt">
      <figure className="ac-mostrador" />
      <Cabeza />
      {porque ? (
        <div className="ac-dice">
          <p className="ac-nota" role="status">
            {porque}
          </p>
        </div>
      ) : (
        <div className="ac-dice vc-carga" role="status" aria-label="Cargando">
          <span className="a-hueso" />
          <span className="a-hueso" />
          <span className="a-hueso" />
        </div>
      )}
    </div>
  )
}
