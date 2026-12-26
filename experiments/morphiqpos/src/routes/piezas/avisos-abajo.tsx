import { useEffect, useRef, useState } from 'react'

import { AVISOS, LOS_AVISOS, QUIENES, SUBE_EN } from '~/data/quien-se-entera'
import { useEnLinea } from '~/site/idavuelta'
import { PERFILES_SONIDO, setPersonal, usePrefs, type PerfilSonido } from '~/site/prefs'
import { oirMomento } from '~/sonido/gestor'
import { FAMILIA_IDS, FAMILIAS } from '~/sonido/mapa'
import { vars } from '~/ui/base'
import { Cambia } from '~/ui/cambia'
import { Boton, Segmentado } from '~/ui/controles'
import { Interruptor } from '~/ui/entradas'
import { Selector } from '~/ui/menus'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

import { oirUnTurno, type Estado } from './avisos-estado'
import { Enlazado } from './cajas-cifra'

// QUIÉN SE ENTERA, enorme, y debajo todos los avisos: al tocar uno, suena. En «Sonido», con qué voz suena todo.

const SUBE = SUBE_EN.map((m) => ({ value: String(m), label: m ? `Gerencia, en ${m} min` : 'Nadie más' }))

export function LaNota({ e: { nota, vivos, al } }: { e: Estado }) {
  const enLinea = useEnLinea()
  if (nota?.tipo === 'no' || !vivos.guardado) {
    const no = nota?.tipo === 'no' ? nota : null
    return (
      <p className="ac-nota" data-tiembla={no ? no.vez % 2 : undefined}>
        <b role="alert" key={no?.vez}>
          {no?.porque ?? 'No se guardó'}
        </b>{' '}
        {!vivos.guardado && (
          <Enlazado key="reintentar" alTocar={al.reintentar}>
            Reintentar
          </Enlazado>
        )}
      </p>
    )
  }
  const deshacer = nota && vivos.puedeDeshacer && <Enlazado alTocar={al.deshacer}>Deshacer</Enlazado>
  if (!enLinea) {
    return (
      <p className="ac-nota">
        <b role="status">Sin conexión. Se guarda al volver.</b> {deshacer}
      </p>
    )
  }
  return nota ? (
    <p className="ac-nota">
      {vivos.guardando ? 'Guardando…' : 'Guardado'} {deshacer}
    </p>
  ) : null
}

function Quien({ e }: { e: Estado }) {
  const { cual, regla, al } = e
  const { quienes, suben } = AVISOS[cual]
  const quien = QUIENES[regla.a].nombre
  const antes = `${AVISOS[cual].antes}${regla.a === 'meseros' ? 'n' : ''}`
  return (
    <>
      <p className="sr-only" role="status">{`${antes}: ${quien}`}</p>
      <p aria-hidden className="ac-antes">
        <span key={antes} className="a-cambia">
          {antes}
        </span>
      </p>
      <div aria-hidden className="ac-grande ac-palabra" style={vars({ '--letras': 11 })}>
        <Cambia key={quien}>{quien}</Cambia>
      </div>
      <div className="ac-pie av-pie">
        <Segmentado etiqueta="Quién se entera" opciones={quienes.map((q) => ({ value: q, label: QUIENES[q].nombre }))} valor={regla.a} alCambiar={al.aQuien} />
        {suben && regla.a !== 'nadie' && (
          <div className="av-sube">
            <span aria-hidden>Y si no va</span>
            <Selector etiqueta="Y si no va" opciones={SUBE} valor={String(regla.sube)} alCambiar={(v) => al.sube(Number(v))} />
          </div>
        )}
      </div>
      <LaNota e={e} />
    </>
  )
}
const VOCES = FAMILIA_IDS.map((f) => ({ value: f, label: FAMILIAS[f].nombre }))
function Voz({ e }: { e: Estado }) {
  const { familia } = e.vivos.voz
  return (
    <>
      <p className="sr-only" role="status">{`Los avisos suenan a ${FAMILIAS[familia].nombre}`}</p>
      <p aria-hidden className="ac-antes">
        Los avisos suenan a
      </p>
      <div aria-hidden className="ac-grande ac-palabra" style={vars({ '--letras': Math.max(9, FAMILIAS[familia].nombre.length) })}>
        <Cambia key={familia}>{FAMILIAS[familia].nombre}</Cambia>
      </div>
      <div className="ac-pie">
        <Segmentado etiqueta="A qué suenan los avisos" opciones={VOCES} valor={familia} alCambiar={e.al.familia} />
      </div>
      <LaNota e={e} />
    </>
  )
}
/** Al elegir cada sonido, «Sonido» se queda puesto atrás. */
const cara = (e: Estado) => (e.parte === 'avisos' ? 'avisos' : 'sonido')
export const Respuesta = ({ e }: { e: Estado }) => (
  <Suelta key={cara(e)} i={1} className="ac-dice">
    {e.parte === 'avisos' ? <Quien e={e} /> : <Voz e={e} />}
  </Suelta>
)

const Avisos = ({ e }: { e: Estado }) => (
  <ul>
    {LOS_AVISOS.map((id) => {
      const { a } = e.vivos.reglas[id]
      return (
        <li key={id} data-elegida={id === e.cual ? '' : undefined}>
          <button type="button" className="cj-fila av-fila" data-aviso={id} aria-pressed={id === e.cual} onClick={() => e.al.elegir(id)}>
            <i aria-hidden style={vars({ '--suyo': QUIENES[a].color })} data-nadie={a === 'nadie' ? '' : undefined} />
            <strong>{AVISOS[id].nombre}</strong>
            <span>{QUIENES[a].enLista}</span>
          </button>
        </li>
      )
    })}
  </ul>
)
const VOLUMEN: Readonly<Record<PerfilSonido, string>> = { apagado: 'Callado', suave: 'Suave', normal: 'Fuerte' }
function ComoSuena({ e }: { e: Estado }) {
  const { sonido } = usePrefs()
  const [suena, setSuena] = useState(false)
  const calla = useRef<(() => void) | null>(null)
  const aMano = Object.keys(e.vivos.voz.aMano).length
  useEffect(() => () => calla.current?.(), [])
  return (
    <>
      <div data-regla="volumen">
        <span aria-hidden>Este aparato</span>
        <Selector
          etiqueta="Cómo suena este aparato"
          opciones={PERFILES_SONIDO.map((v) => ({ value: v, label: VOLUMEN[v] }))}
          valor={sonido}
          alCambiar={(v) => {
            setPersonal('sonido', v)
            if (v !== 'apagado') oirMomento('llamada')
          }}
        />
      </div>
      <div data-regla="portal">
        <span aria-hidden>El celular del cliente</span>
        <Interruptor activo={e.vivos.voz.portal} alCambiar={e.al.portal} etiqueta="Que suene en el celular del cliente" />
      </div>
      <div data-regla="cada">
        <span>
          Cada sonido
          {aMano > 0 && <small>{aMano} a mano</small>}
        </span>
        <Boton tono="secundario" data-sonido="ninguno" onClick={() => e.al.ir('momentos')}>
          Elegir
        </Boton>
      </div>
      <div data-regla="turno">
        <span>Así suena un turno</span>
        <Boton
          tono="secundario"
          aria-pressed={suena}
          data-sonido="ninguno"
          onClick={() => {
            calla.current?.()
            calla.current = suena ? null : oirUnTurno(() => setSuena(false))
            setSuena(!suena)
          }}
        >
          {suena ? 'Parar' : 'Oír'}
        </Boton>
      </div>
    </>
  )
}
export const Abajo = ({ e }: { e: Estado }) => (
  <Tarjeta key={cara(e)} i={2} hueco="ac-lista-hueco cj-abajo" className={e.parte === 'avisos' ? 'cj-lista' : 'cj-reglas'}>
    {e.parte === 'avisos' ? <Avisos e={e} /> : <ComoSuena e={e} />}
  </Tarjeta>
)
