import { Download04Icon, Upload04Icon } from '@hugeicons/core-free-icons'

import { elNombre } from '~/site/datos-del-negocio'
import { Ico, vars } from '~/ui/base'
import { Cambia } from '~/ui/cambia'
import { Boton, Segmentado } from '~/ui/controles'
import { Suelta } from '~/ui/tarjeta'

import { Enlazado } from './cajas-cifra'
import { LAS_COSAS, type Estado, type Grupo } from './datos-estado'

// LO QUE SE LLEVA, LO QUE ENTRA O LO QUE SE VA, enorme, con su botón. Uno solo por parte.

function LaNota({ e: { nota, vivos, al } }: { e: Estado }) {
  if (!nota) return null
  if (nota.tipo === 'no') {
    return (
      <p className="ac-nota" data-tiembla={nota.vez % 2}>
        <b role="alert" key={nota.vez}>
          {nota.porque}
        </b>
      </p>
    )
  }
  return (
    <p className="ac-nota" role="status">
      {nota.dice} {nota.deshace && vivos.puedeDeshacer && <Enlazado alTocar={al.deshacer}>Deshacer</Enlazado>}
    </p>
  )
}
function Dice({ antes, grande, letras }: { antes: string; grande: string; letras: number }) {
  return (
    <>
      <p className="sr-only" role="status">{`${antes} ${grande}`}</p>
      <p aria-hidden className="ac-antes">
        <span key={antes} className="a-cambia">
          {antes}
        </span>
      </p>
      <div aria-hidden className="ac-grande ac-palabra" style={vars({ '--letras': letras })}>
        <Cambia key={grande}>{grande}</Cambia>
      </div>
    </>
  )
}

function Sacar({ e }: { e: Estado }) {
  const { nombre } = LAS_COSAS.find((c) => c.id === e.cosa)!
  return (
    <>
      <Dice antes="Te llevas" grande={nombre} letras={12} />
      <div className="ac-pie">
        <Boton antes={Download04Icon} cargando={e.ocupado} data-sonido="ninguno" onClick={() => void e.al.sacar()}>
          {e.cosa === 'todo' ? 'Descargar respaldo' : 'Descargar para Excel'}
        </Boton>
      </div>
    </>
  )
}
const GRUPOS: Readonly<Record<Grupo, { nombre: string; antes: string }>> = {
  nuevos: { nombre: 'Nuevos', antes: 'Entran nuevos' },
  cambian: { nombre: 'Cambian', antes: 'Cambian de precio' },
  iguales: { nombre: 'Iguales', antes: 'Se quedan igual' },
  noEntran: { nombre: 'No entran', antes: 'No entran' },
}
function Traer({ e }: { e: Estado }) {
  const { traida, grupo, ocupado, al } = e
  if (!traida) {
    return (
      <>
        <Dice antes="Trae de Excel" grande="Tu carta" letras={9} />
        <div className="ac-pie">
          <label className="a-boton dt-archivo" data-tono="primario">
            <Ico icon={Upload04Icon} size={20} />
            Elegir archivo
            <input
              type="file"
              accept=".csv,.tsv,.txt,.json,text/csv,text/plain,application/json"
              onChange={(x) => {
                void al.leer(x.target.files?.[0])
                // Para poder elegir el mismo otra vez, ya corregido.
                x.target.value = ''
              }}
            />
          </label>
        </div>
      </>
    )
  }
  const entran = traida.nuevos.length + traida.cambian.length
  return (
    <>
      <Dice antes={GRUPOS[grupo].antes} grande={String(traida[grupo].length)} letras={4} />
      <div className="ac-pie dt-pie">
        <Segmentado
          etiqueta="Qué trae el archivo"
          opciones={(Object.keys(GRUPOS) as Grupo[]).filter((g) => traida[g].length).map((g) => ({ value: g, label: GRUPOS[g].nombre }))}
          valor={grupo}
          alCambiar={al.ver}
        />
        <div className="dt-botones">
          {entran > 0 && (
            <Boton cargando={ocupado} data-sonido="ninguno" onClick={() => void al.traer()}>
              {entran === 1 ? 'Traer 1' : `Traer los ${entran}`}
            </Boton>
          )}
          <Enlazado alTocar={al.dejar}>{entran ? 'Dejarlo' : 'Elegir otro'}</Enlazado>
        </div>
      </div>
    </>
  )
}
function Ceros({ e }: { e: Estado }) {
  const { vivos, nombre, ocupado, al } = e
  if (vivos.desde) {
    return (
      <>
        <Dice antes="Vende de verdad desde el" grande={vivos.desde} letras={12} />
        <p className="ac-nota">Lo vendido ya no se borra.</p>
      </>
    )
  }
  if (vivos.enCeros) {
    return (
      <>
        <Dice antes="Todo listo para abrir" grande="En ceros" letras={9} />
        <p className="ac-nota">{`El siguiente ticket es el ${vivos.siguiente}.`}</p>
      </>
    )
  }
  return (
    <>
      <Dice antes="Se van" grande={`${vivos.hay.ventas} ventas`} letras={11} />
      <form
        className="ac-pie dt-ceros"
        onSubmit={(x) => {
          x.preventDefault()
          void al.dejarEnCeros()
        }}
      >
        <label className="dt-nombre">
          <span>{`Escribe «${elNombre()}»`}</span>
          <input className="a-hundido" aria-label="Escribe el nombre del negocio para dejar en ceros" autoComplete="off" spellCheck={false} maxLength={80} value={nombre} onChange={(x) => al.escribir(x.target.value)} />
        </label>
        <Boton type="submit" cargando={ocupado} data-sonido="ninguno">
          Dejar en ceros
        </Boton>
      </form>
      {!e.nota && <p className="ac-nota">Antes se guarda un respaldo.</p>}
    </>
  )
}
const PARTES = { sacar: Sacar, traer: Traer, ceros: Ceros }
export function Respuesta({ e }: { e: Estado }) {
  const Suya = PARTES[e.parte]
  return (
    <Suelta key={e.parte} i={1} className="ac-dice">
      <Suya e={e} />
      <LaNota e={e} />
    </Suelta>
  )
}
