import { ArrowLeft01Icon } from '@hugeicons/core-free-icons'

import { REGRESO } from '~/site/configuracion'
import { usePersonas, type PersonasVivas } from '~/site/datos/personas'
import { usePersona } from '~/site/persona'
import { usePrefs } from '~/site/prefs'
import { Enlace } from '~/site/router'
import { Ico } from '~/ui/base'
import { CredencialColgada } from '~/ui/credencial-colgada'
import { Suelta } from '~/ui/tarjeta'

import { useEstado } from './piezas/personas-estado'
import { Lista } from './piezas/personas-lista'
import { Relevo, useCasa } from './piezas/personas-relevo'
import { LaNota, Suya } from './piezas/personas-suya'

// PERSONAS Y PERMISOS (P10). El equipo a un lado y, colgando, la credencial de quien se está viendo: su color es su puesto y
// se encienden las pantallas que abre. Junto, en dónde está, su PIN y hasta dónde llega sola. En el teléfono, primero la lista.

const Cabeza = () => (
  <Suelta i={0} className="cj-cabeza ps-cabeza">
    <Enlace a={REGRESO[0]} className="a-etiqueta cf-regreso">
      <Ico icon={ArrowLeft01Icon} size={17} />
      {REGRESO[1]}
    </Enlace>
    <h1 tabIndex={-1}>Personas</h1>
  </Suelta>
)

function Pantalla({ vivas }: { vivas: PersonasVivas }) {
  const e = useEstado(vivas)
  const { version } = usePrefs()
  const casa = useCasa()
  return (
    <div ref={casa} className="ac cj ps" data-relevo="" data-ligera={version === 'ligera' ? '' : undefined} data-viendo={e.viendo ? '' : undefined} data-nueva={e.nueva ? '' : undefined}>
      <Cabeza />
      {/* En el teléfono, lo que se acaba de hacer se dice sobre la lista. */}
      {!e.viendo && e.nota && (
        <Relevo className="ps-nota-lista">
          <LaNota e={e} />
        </Relevo>
      )}
      <Lista e={e} />
      <section className="ps-persona" aria-label={e.nueva ? 'Alguien nuevo' : e.persona.nombre}>
        <button type="button" className="a-etiqueta cf-regreso ps-regreso" onClick={e.al.vuelve}>
          <Ico icon={ArrowLeft01Icon} size={17} />
          Personas
        </button>
        {/* Fuera de la foto del vidrio: como se mece, los menús y la tarjeta se quedarían con un reflejo viejo. */}
        <figure className="ps-cuelga" data-relevo="" data-glass-skip="">
          <CredencialColgada es={e.credencial} />
        </figure>
        <div className="ps-datos">
          <Suya e={e} />
        </div>
      </section>
      <p role="status" className="sr-only">
        {e.dicho}
      </p>
    </div>
  )
}

export default function Personas() {
  const vivas = usePersonas()
  const yo = usePersona()?.id
  // Con otra persona empieza de nuevo: ni el PIN a la vista ni lo que se estaba escribiendo son suyos.
  if (vivas?.personas.length) return <Pantalla key={yo} vivas={vivas} />
  return (
    <div className="ac cj ps">
      <Cabeza />
      {vivas?.porque ? (
        <p className="ps-hueco ps-abre" role="status">
          {vivas.porque}
        </p>
      ) : (
        <div className="ps-hueco ps-carga" role="status" aria-label="Cargando">
          <span className="a-hueso" />
          <span className="a-hueso" />
          <span className="a-hueso" />
          <span className="a-hueso" />
        </div>
      )}
    </div>
  )
}
