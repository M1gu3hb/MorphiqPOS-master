import { Undo02Icon } from '@hugeicons/core-free-icons'

import type { Platillo } from '~/data/menu'
import { momento } from '~/momentos'
import { darDeBaja, editorDelMotor, useLoDeLaCarta } from '~/site/carta'
import { MOTOR } from '~/site/datos/encendido'

import { Boton } from '../controles'
import { Tarjeta } from '../tarjeta'

function Renglon({ nombre, que, alVolver }: { nombre: string; /** Si no es un platillo, qué es. */ que?: string; alVolver: () => void }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      {que ? (
        <span className="grid min-w-0">
          <span className="truncate text-[0.9375rem]">{nombre}</span>
          <span className="a-etiqueta">{que}</span>
        </span>
      ) : (
        <span className="min-w-0 truncate text-[0.9375rem]">{nombre}</span>
      )}
      <Boton
        tono="secundario"
        talla="chico"
        antes={Undo02Icon}
        onClick={() => {
          alVolver()
          momento('agregar')
        }}
        data-sonido="ninguno"
        aria-label={`Volver a poner ${nombre} en la carta`}
      >
        Volver
      </Boton>
    </li>
  )
}

/** Lo que se quitó, por si vuelve la temporada. Sin nada guardado no ocupa lugar. */
export function FueraDeLaCarta({ bajas }: { bajas: readonly Platillo[] }) {
  const { secciones, grupos } = useLoDeLaCarta().quitadas
  if (!bajas.length && !secciones.length && !grupos.length) return null
  return (
    <Tarjeta i={4} className="p-6 sm:p-7">
      <h2 className="a-etiqueta">Fuera de la carta</h2>
      <ul className="mt-2 divide-y divide-raya">
        {bajas.map((p) => (
          <Renglon key={p.id} nombre={p.nombre} alVolver={() => void darDeBaja(p.id, false)} />
        ))}
        {MOTOR && secciones.map((x) => <Renglon key={x.id} nombre={x.nombre} que="Sección" alVolver={() => void editorDelMotor().volverSeccion(x.id, x.nombre)} />)}
        {MOTOR && grupos.map((x) => <Renglon key={x.id} nombre={x.nombre} que="Pregunta" alVolver={() => void editorDelMotor().volverGrupo(x.id, x.nombre)} />)}
      </ul>
    </Tarjeta>
  )
}
