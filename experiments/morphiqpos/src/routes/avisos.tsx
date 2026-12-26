import { ArrowLeft01Icon } from '@hugeicons/core-free-icons'

import { REGRESO } from '~/site/configuracion'
import { useAvisosDelNegocio, usePorQueNoLlegan, type AvisosVivos } from '~/site/datos/avisos'
import { usePersona } from '~/site/persona'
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
      <Enlace a={REGRESO[0]} className="a-etiqueta cf-regreso">
        <Ico icon={ArrowLeft01Icon} size={17} />
        {REGRESO[1]}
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
  const porque = usePorQueNoLlegan()
  const yo = usePersona()?.id
  if (vivos) return <Pantalla key={yo} vivos={vivos} />
  return (
    <div className="ac cj vc av">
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
