import { useId, type ReactNode } from 'react'

import { cx } from '~/ui/base'
import { Interruptor } from '~/ui/entradas'

// Las dos formas de un ajuste del portal: un grupo con su nombre y lo que lleva puesto, o un renglón que se prende.

export function Grupo({ titulo, lleva, nota, guardado, apagado, className, children }: { titulo: string; /** Lo elegido, dicho en palabras: las muestras van sin letrero. */ lleva?: string; nota?: string; guardado?: ReactNode; apagado?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={cx('pq-grupo', className)} data-apagado={apagado ? '' : undefined}>
      <span className="pq-rotulo">
        <span>
          {titulo}
          {lleva && <small>{lleva}</small>}
        </span>
        {guardado}
      </span>
      {children}
      {nota && <p>{nota}</p>}
    </div>
  )
}

export function Prende({ titulo, nota, activo, apagado, guardado, alCambiar }: { titulo: string; nota?: string; activo: boolean; apagado?: boolean; guardado?: ReactNode; alCambiar: (v: boolean) => void }) {
  const id = useId()
  return (
    <div className="pq-prende" data-apagado={apagado ? '' : undefined}>
      <label htmlFor={`${id}-i`}>
        <b id={id}>{titulo}</b>
        {nota && <small id={`${id}-n`}>{nota}</small>}
      </label>
      {guardado}
      <Interruptor id={`${id}-i`} activo={activo} alCambiar={alCambiar} rotulo={id} descrito={nota ? `${id}-n` : undefined} disabled={apagado} />
    </div>
  )
}
