import { ArrowLeft01Icon } from '@hugeicons/core-free-icons'

import { useAvisosDelNegocio, type AvisosVivos } from '~/site/avisos-del-negocio'
import { usePrefs } from '~/site/prefs'
import { Enlace } from '~/site/router'
import { Ico } from '~/ui/base'
import { Campana } from '~/ui/campana'
import { Segmentado } from '~/ui/controles'
import { Suelta } from '~/ui/tarjeta'

import { Abajo, Respuesta } from './piezas/avisos-abajo'
import { useEstado, type Estado } from './piezas/avisos-estado'
import { CadaSonido } from './piezas/sonidos'

// AVISOS Y SONIDO (P11). La misma forma que Cajas y Ventas, con una campana de recepción: se toca un aviso, se oye y se ve de
// quién es. Todo se guarda solo.

const PARTES = [
  { value: 'avisos', label: 'Avisos' },
  { value: 'sonido', label: 'Sonido' },
] as const
function Cabeza({ e }: { e?: Estado }) {
  return (
    <Suelta i={0} className="cj-cabeza">
      <Enlace a="configuracion" className="a-etiqueta cf-regreso">
        <Ico icon={ArrowLeft01Icon} size={17} />
        Configuración
      </Enlace>
      <h1 tabIndex={-1}>Avisos y sonido</h1>
      {e && <Segmentado etiqueta="Qué se cambia" talla="md" opciones={PARTES} valor={e.parte === 'avisos' ? 'avisos' : 'sonido'} alCambiar={e.al.ir} />}
    </Suelta>
  )
}
function Pantalla({ vivos }: { vivos: AvisosVivos }) {
  const e = useEstado(vivos)
  const { version } = usePrefs()
  const cada = e.parte === 'momentos'
  return (
    <>
      {/* Al elegir cada sonido, la campana se queda puesta atrás: al volver no se arma otra vez. */}
      <div className="av-fondo" data-atras={cada ? '' : undefined} inert={cada}>
        <div className="ac cj vc av" data-parte={e.parte} data-ligera={version === 'ligera' ? '' : undefined}>
          <figure className="ac-mostrador">
            <Campana es={e.es} />
            <button type="button" className="av-tocar" data-sonido="ninguno" aria-label="Tocar la campana" onClick={e.al.oir} />
          </figure>
          <Cabeza e={e} />
          <Respuesta e={e} />
          <Abajo e={e} />
        </div>
      </div>
      {cada && <CadaSonido e={e} />}
      <p role="status" className="sr-only">
        {e.dicho}
      </p>
    </>
  )
}
export default function Avisos() {
  const vivos = useAvisosDelNegocio()
  if (vivos) return <Pantalla vivos={vivos} />
  return (
    <div className="ac cj vc av">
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
