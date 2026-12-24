import { ArrowLeft01Icon } from '@hugeicons/core-free-icons'

import { useCatalogo, type CatalogoVivo } from '~/site/catalogo'
import { usePrefs } from '~/site/prefs'
import { Enlace } from '~/site/router'
import { Ico } from '~/ui/base'
import { BasculaConAlgo } from '~/ui/bascula-con-algo'
import { Segmentado } from '~/ui/controles'
import { Suelta } from '~/ui/tarjeta'

import { Abajo } from './piezas/catalogo-abajo'
import { Cifra } from './piezas/catalogo-cifra'
import { useEstado, type Estado, type Parte } from './piezas/catalogo-estado'

// CATÁLOGO E INSUMOS (P09). La misma forma que Cajas y Ventas: una respuesta enorme y, junto, lo que pasa con ella. Aquí, una
// báscula de cocina: se compra por caja o por costal y marca lo que gasta la receta. Todo se guarda solo.

const PARTES: readonly { value: Parte; label: string }[] = [
  { value: 'medidas', label: 'Medidas' },
  { value: 'motivos', label: 'Motivos' },
  { value: 'avisos', label: 'Avisos' },
]

function Cabeza({ e }: { e?: Estado }) {
  return (
    <Suelta i={0} className="cj-cabeza">
      <Enlace a="configuracion" className="a-etiqueta cf-regreso">
        <Ico icon={ArrowLeft01Icon} size={17} />
        Configuración
      </Enlace>
      <h1 tabIndex={-1}>Catálogo e insumos</h1>
      {e && <Segmentado etiqueta="Qué se cambia" talla="md" opciones={PARTES} valor={e.parte} alCambiar={e.al.ir} />}
    </Suelta>
  )
}

function Pantalla({ catalogo }: { catalogo: CatalogoVivo }) {
  const e = useEstado(catalogo)
  const { version } = usePrefs()
  return (
    <div className="ac cj vc ct" data-parte={e.parte} data-ligera={version === 'ligera' ? '' : undefined}>
      <figure className="ac-mostrador">
        <BasculaConAlgo es={e.es} />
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

export default function Catalogo() {
  const catalogo = useCatalogo()
  if (catalogo) return <Pantalla catalogo={catalogo} />
  return (
    <div className="ac cj vc ct">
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
