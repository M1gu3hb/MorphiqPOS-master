import { Add01Icon, Delete02Icon, ViewIcon, ViewOffIcon } from '@hugeicons/core-free-icons'
import { useId, useRef, useState, type ReactNode } from 'react'

import { cuantos, MESAS_PROPUESTAS, PUESTOS_ARRANQUE, TOPE_MESAS, type Arranque } from '~/data/arranque'
import { LARGO } from '~/data/negocio'
import { nombreLimpio, type Rol } from '~/data/personal'
import { momento } from '~/momentos'
import { pon, quitaPersona, sumaPersona } from '~/site/arranque'
import { PUESTOS } from '~/site/equipo'
import { cx, Ico } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { Contador } from '~/ui/entradas'
import { Motivos } from '~/ui/motivos'

import type { Cambia } from '../arranque'

import { Grupo } from './portal-renglones'

// Los pasos cortos del primer arranque: el nombre, las mesas y la gente. Cada uno es una pregunta con lo obvio ya puesto.

export type DePaso = { a: Arranque; cambia: Cambia; guardado: (que: string) => ReactNode }

export function PasoNegocio({ a, cambia, guardado, alSeguir }: DePaso & { alSeguir: () => void }) {
  const id = useId()
  return (
    <form
      className="pa-pregunta"
      onSubmit={(e) => {
        e.preventDefault()
        alSeguir()
      }}
    >
      <label htmlFor={id}>¿Cómo se llama?</label>
      <input id={id} name="negocio" type="text" className="pa-grande" autoComplete="organization" spellCheck={false} maxLength={LARGO.nombre} value={a.nombre} placeholder="Tu restaurante" onChange={(e) => cambia('nombre', () => pon('negocio', { nombre: e.target.value }))} />
      <p>Va en el letrero, en el ticket y en el menú del QR.</p>
      {guardado('nombre')}
    </form>
  )
}

const SUGERIDAS = [4, MESAS_PROPUESTAS, 12, 20] as const
export function PasoMesas({ a, cambia, guardado }: DePaso) {
  const n = a.mesas
  const pone = (mesas: number) => cambia('mesas', () => pon('mesas', { mesas }))
  return (
    <div className="pa-pregunta">
      <h2>¿Cuántas mesas tienes?</h2>
      <Contador valor={n ?? 0} min={0} max={TOPE_MESAS} talla="grande" etiqueta="Mesas" alCambiar={pone} className="pa-contador" />
      <div className="pa-atajos">
        {SUGERIDAS.map((x) => (
          <button key={x} type="button" className={cx('a-pestana', n !== x && 'a-hundido')} aria-pressed={n === x} aria-label={cuantos(x, 'mesa', 'mesas')} onClick={() => pone(x)}>
            {x}
          </button>
        ))}
        <button type="button" className={cx('a-pestana', n !== 0 && 'a-hundido')} aria-pressed={n === 0} onClick={() => pone(0)}>
          Sólo mostrador
        </button>
      </div>
      <p>{n === 0 ? 'Las cuentas van por nombre, sin mapa de mesas.' : 'De cuatro lugares. En el mapa las acomodas y les cambias la forma.'}</p>
      {guardado('mesas')}
    </div>
  )
}

const DE_PUESTO = PUESTOS_ARRANQUE.map((r) => PUESTOS[r])
const rolDe = (puesto: string): Rol => PUESTOS_ARRANQUE.find((r) => PUESTOS[r] === puesto) ?? 'mesero'

export function PasoGente({ a, cambia, guardado }: DePaso) {
  const id = useId()
  const [nombre, setNombre] = useState('')
  const [puesto, setPuesto] = useState<string>(DE_PUESTO[0]!)
  const [ve, setVe] = useState<string | null>(null)
  const campo = useRef<HTMLInputElement>(null)
  const agrega = () => {
    if (nombreLimpio(nombre).length < 2) return campo.current?.focus()
    momento('entraTurno')
    cambia('gente', () => sumaPersona(nombre, rolDe(puesto)))
    setNombre('')
    campo.current?.focus()
  }
  return (
    <div className="pa-pregunta">
      <h2>¿Quién trabaja contigo?</h2>
      {a.gente.length > 0 && (
        <ul className="pa-gente">
          {a.gente.map((g) => (
            <li key={g.id}>
              <span>
                <b>{g.nombre}</b>
                <small>{ve === g.id ? `Entra con ${g.pin.split('').join(' ')}` : PUESTOS[g.rol]}</small>
              </span>
              <button type="button" className="a-redondo" aria-pressed={ve === g.id} aria-label={`Ver el PIN de ${g.nombre}`} onClick={() => setVe(ve === g.id ? null : g.id)}>
                <Ico icon={ve === g.id ? ViewOffIcon : ViewIcon} size={19} />
              </button>
              <button
                type="button"
                className="a-redondo"
                aria-label={`Quitar a ${g.nombre}`}
                onClick={() => {
                  momento('quitar')
                  cambia('gente', () => quitaPersona(g.id))
                }}
              >
                <Ico icon={Delete02Icon} size={19} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="pa-alta"
        onSubmit={(e) => {
          e.preventDefault()
          agrega()
        }}
      >
        <label htmlFor={id} className="sr-only">
          Nombre
        </label>
        <input ref={campo} id={id} name="persona" type="text" autoComplete="off" spellCheck={false} maxLength={40} className="pa-campo" placeholder="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <Motivos titulo="Puesto" opciones={DE_PUESTO} valor={puesto} alElegir={setPuesto} />
        <Boton type="submit" tono="secundario" antes={Add01Icon} data-sonido="ninguno">
          Agregar
        </Boton>
      </form>
      <Grupo titulo="Tú ya estás" className="pa-tu" nota="Eres gerencia: ves todo y autorizas descuentos y cancelaciones. A cada quien se le pone su PIN al agregarlo." guardado={guardado('gente')}>
        {null}
      </Grupo>
    </div>
  )
}
