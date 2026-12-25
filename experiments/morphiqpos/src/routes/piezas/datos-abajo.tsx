import { useState } from 'react'

import { mxn } from '~/data/restaurante'
import type { Cuantos } from '~/site/datos-del-negocio'
import { Boton } from '~/ui/controles'
import { Tarjeta } from '~/ui/tarjeta'

import { LAS_COSAS, type Estado } from './datos-estado'

// LO DEMÁS DE CADA PARTE: qué se puede sacar, lo que trae el archivo renglón por renglón, y qué se va y qué se queda.

const Cosas = ({ e: { vivos, cosa, al } }: { e: Estado }) => (
  <ul>
    {LAS_COSAS.map(({ id, nombre, una, varias }) => (
      <li key={id} data-elegida={id === cosa ? '' : undefined}>
        <button type="button" className="cj-fila dt-fila" data-cosa={id} aria-pressed={id === cosa} onClick={() => al.elegir(id)}>
          <strong>{nombre}</strong>
          <span>{id === 'todo' ? varias : `${vivos.hay[id]} ${vivos.hay[id] === 1 ? una : varias}`}</span>
        </button>
      </li>
    ))}
  </ul>
)

const EJEMPLO = [
  ['Nombre', 'Sección', 'Precio'],
  ['Taco de lengua', 'Tacos', '38'],
  ['Agua de jamaica', 'Bebidas', '45'],
]
/** Se pega de Excel tal cual; al pegar ya se revisa. */
function Pegar({ e }: { e: Estado }) {
  const [pegado, setPegado] = useState('')
  return (
    <form
      className="dt-pegar"
      onSubmit={(x) => {
        x.preventDefault()
        e.al.pegar(pegado)
      }}
    >
      <table aria-label="Así va la tabla">
        <tbody>
          {EJEMPLO.map((f, i) => (
            <tr key={f[0]}>{f.map((c) => (i ? <td key={c}>{c}</td> : <th key={c} scope="col">{c}</th>))}</tr>
          ))}
        </tbody>
      </table>
      <textarea
        className="a-hundido"
        aria-label="Pega aquí tu carta"
        placeholder="O pégala aquí"
        rows={2}
        value={pegado}
        onChange={(x) => setPegado(x.target.value)}
        onPaste={(x) => {
          const texto = x.clipboardData.getData('text/plain')
          if (!texto.includes('\n')) return
          x.preventDefault()
          e.al.pegar(texto)
        }}
      />
      {pegado.trim() && (
        <Boton type="submit" tono="secundario">
          Revisar
        </Boton>
      )}
    </form>
  )
}
/** Los primeros; una carta larga no se dibuja entera. */
const SE_VEN = 60
function Renglones({ e: { traida, grupo } }: { e: Estado }) {
  if (!traida) return null
  const filas: readonly { id: string; nombre: string; antes?: string; dice: string }[] =
    grupo === 'noEntran'
      ? traida.noEntran.map((p) => ({ id: `${p.renglon}`, nombre: p.nombre, dice: p.porque }))
      : grupo === 'cambian'
        ? traida.cambian.map((p) => ({ id: p.id, nombre: p.nombre, antes: mxn(p.antes), dice: mxn(p.precio) }))
        : traida[grupo].map((p) => ({ id: p.nombre, nombre: p.nombre, dice: mxn(p.precio) }))
  return (
    <ul className="dt-renglones" tabIndex={0} aria-label="Lo que trae el archivo">
      {filas.slice(0, SE_VEN).map((f) => (
        <li key={f.id}>
          <strong>{f.nombre}</strong>
          <span>
            {f.antes && <del>{f.antes}</del>} {f.dice}
          </span>
        </li>
      ))}
      {filas.length > SE_VEN && <li className="dt-mas">{`y ${filas.length - SE_VEN} más`}</li>}
    </ul>
  )
}
const VA: readonly { id: keyof Cuantos; nombre: string }[] = [{ id: 'ventas', nombre: 'Ventas' }, { id: 'abiertas', nombre: 'Cuentas abiertas' }, { id: 'cortes', nombre: 'Cortes de caja' }]
const QUEDA: readonly { id: keyof Cuantos; nombre: string }[] = [{ id: 'carta', nombre: 'La carta' }, { id: 'mesas', nombre: 'Las mesas' }, { id: 'equipo', nombre: 'El equipo' }, { id: 'clientes', nombre: 'Los clientes' }]
const QueQueda = ({ e: { vivos } }: { e: Estado }) => (
  <div className="dt-dos">
    {[{ titulo: 'Se va', filas: VA }, { titulo: 'Se queda', filas: QUEDA }].map(({ titulo, filas }) => (
      <section key={titulo} aria-label={titulo}>
        <h2>{titulo}</h2>
        <dl>
          {filas.map(({ id, nombre }) => (
            <div key={id}>
              <dt>{nombre}</dt>
              <dd>{vivos.hay[id]}</dd>
            </div>
          ))}
        </dl>
      </section>
    ))}
  </div>
)
export function Abajo({ e }: { e: Estado }) {
  if (e.parte === 'ceros' && (e.vivos.enCeros || e.vivos.desde)) return null
  return (
    <Tarjeta key={`${e.parte}${e.traida ? '-ya' : ''}`} i={2} hueco="ac-lista-hueco cj-abajo" className={e.parte === 'sacar' ? 'cj-lista' : 'cj-reglas dt-caja'}>
      {e.parte === 'sacar' ? <Cosas e={e} /> : e.parte === 'ceros' ? <QueQueda e={e} /> : e.traida ? <Renglones e={e} /> : <Pegar e={e} />}
    </Tarjeta>
  )
}
