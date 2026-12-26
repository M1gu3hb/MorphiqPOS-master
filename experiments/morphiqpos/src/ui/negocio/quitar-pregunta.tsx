import { Delete02Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { enLista } from '~/data/grupos'
import { GRUPOS, type GrupoId } from '~/data/menu'
import { momento } from '~/momentos'
import { editorDelMotor } from '~/site/carta'
import { despues } from '~/site/datos/gesto'

import { avisar } from '../aviso'
import { Continuo } from '../continuo'
import { Boton } from '../controles'
import type { Deshacer } from '../en-su-lugar'

/** Quitar la pregunta de todos. Si la hace más de un platillo, primero dice cuáles. Sólo con el motor. */
export function QuitarPregunta({ id, d }: { id: GrupoId; d: Deshacer }) {
  const [dudando, setDudando] = useState(false)
  const [va, setVa] = useState(false)
  const { nombre } = GRUPOS[id]
  const quienes = editorDelMotor().losQueUsan(id).map((p) => p.nombre)
  const quitar = () => {
    if (va) return
    setVa(true)
    despues(
      editorDelMotor().quitarGrupo(id),
      () => {
        momento('quitar')
        const vuelve = d.anota(() => void editorDelMotor().volverGrupo(id, nombre))
        avisar({ titulo: `Se quitó la pregunta: ${nombre}`, detalle: `Ya no se pregunta en ${quienes.length > 2 ? `${quienes.length} platillos` : enLista(quienes)}`, icono: Delete02Icon, accion: { texto: 'Deshacer', alHacer: vuelve } })
      },
      () => setVa(false),
    )
  }
  return (
    <Continuo>
      {dudando ? (
        <div key="dudando" role="group" aria-label={`Quitar la pregunta ${nombre}`} className="a-asoma py-2">
          <p className="text-[0.9375rem] text-pretty">
            La {quienes.length === 1 ? 'usa' : 'usan'} {enLista(quienes)}. Se deja de preguntar en {quienes.length === 1 ? 'él' : 'todos'}; lo que ya se pidió no cambia.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1">
            <Boton tono="fantasma" onClick={() => setDudando(false)}>
              Dejarla
            </Boton>
            <Boton tono="secundario" antes={Delete02Icon} cargando={va} onClick={quitar} data-sonido="ninguno">
              Quitarla
            </Boton>
          </div>
        </div>
      ) : (
        <Boton key="quitar" tono="fantasma" talla="chico" antes={Delete02Icon} cargando={va} onClick={quienes.length > 1 ? () => setDudando(true) : quitar} data-sonido="ninguno">
          Quitar esta pregunta
        </Boton>
      )}
    </Continuo>
  )
}
