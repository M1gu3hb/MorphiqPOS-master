import { ArrowLeft01Icon, ArrowRight01Icon } from '@hugeicons/core-free-icons'

import { MOMENTOS } from '~/momentos'
import { BIBLIOTECA } from '~/sonido/biblioteca'
import { FAMILIAS } from '~/sonido/mapa'
import { Ico, vars } from '~/ui/base'
import { Boton } from '~/ui/controles'

import { BARRAS, type Oido, type Sonidos } from './sonidos-estado'

// EL VISOR: qué momento es, qué se está oyendo y su forma, que se enciende conforme suena. Abajo, ponerlo.

const QUIETA: readonly number[] = Array.from({ length: BARRAS }, () => 0)
function Onda({ oido }: { oido: Oido | null }) {
  const forma = oido?.forma ?? QUIETA
  const barras = forma.map((v, i) => <i key={i} style={vars({ '--v': v.toFixed(3) })} />)
  return (
    <div className="sn-onda" aria-hidden>
      <div>{barras}</div>
      {oido && (
        <div key={oido.vez} className="sn-onda-suena" style={vars({ '--dura': `${Math.max(0.16, oido.dura).toFixed(2)}s` })}>
          {barras}
        </div>
      )}
    </div>
  )
}
/** A la derecha del momento: regresar a lo puesto para comparar o, recién puesto, deshacer. */
function Comparar({ s }: { s: Sonidos }) {
  if (s.nuevo) {
    return (
      <button key="hoy" type="button" className="sn-hoy" data-sonido="ninguno" onClick={s.al.elSuyo} aria-label={`Hoy: ${BIBLIOTECA[s.actual].nombre}. Oír`}>
        Hoy: <b>{BIBLIOTECA[s.actual].nombre}</b>
      </button>
    )
  }
  if (!s.puesto) return null
  return (
    <button key="deshacer" type="button" className="sn-hoy" onClick={s.al.deshacer}>
      <b>Deshacer</b>
    </button>
  )
}
export function Visor({ s }: { s: Sonidos }) {
  const { nombre, nota } = BIBLIOTECA[s.ve]
  return (
    <div className="sn-visor" data-nuevo={s.nuevo ? '' : undefined}>
      <div className="sn-visor-arriba">
        <button type="button" className="a-redondo" data-sonido="ninguno" aria-label="El momento de antes" onClick={() => s.al.vecino(-1)}>
          <Ico icon={ArrowLeft01Icon} size={18} />
        </button>
        <button type="button" className="a-redondo" data-sonido="ninguno" aria-label="El momento que sigue" onClick={() => s.al.vecino(1)}>
          <Ico icon={ArrowRight01Icon} size={18} />
        </button>
        <h2 key={s.id}>{MOMENTOS[s.id].titulo}</h2>
        <Comparar s={s} />
      </div>
      <Onda oido={s.oido} />
      <div className="sn-dice">
        <p key={s.ve} className="sn-nombre" style={vars({ '--letras': Math.max(6, nombre.length) })}>
          {nombre}
        </p>
        <p className="sn-nota">{nota}</p>
      </div>
    </div>
  )
}
/** «Poner» y «Siguiente» son el mismo botón, en el mismo sitio: se elige de corrido sin mover el dedo. */
export function Mandos({ s }: { s: Sonidos }) {
  return (
    <div className="sn-mandos">
      {s.esAMano && (
        <Boton tono="secundario" data-sonido="ninguno" onClick={s.al.comoEstaba} title={`${BIBLIOTECA[s.deSiempre].nombre}, de ${FAMILIAS[s.familia].nombre}`}>
          Como estaba
        </Boton>
      )}
      <Boton tono={s.nuevo ? 'primario' : 'secundario'} className="sn-poner" data-sonido="ninguno" onClick={s.al.poner}>
        <span key={s.nuevo ? 'poner' : 'sigue'}>{s.nuevo ? 'Poner' : 'Siguiente'}</span>
      </Boton>
    </div>
  )
}
