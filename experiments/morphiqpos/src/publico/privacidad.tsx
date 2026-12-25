import { useId, useRef } from 'react'

import { avisoDe, type Aviso } from './aviso'
import { Hoja } from './hoja'

export { avisoDe, type Aviso } from './aviso'

/** El aviso, en una hoja que sube. La abre un renglón debajo del teléfono: «Aviso de privacidad». */
export function Privacidad({ className, ...aviso }: Aviso & { className?: string }) {
  const hoja = useRef<HTMLDialogElement>(null)
  const id = useId()
  return (
    <>
      <button type="button" className={`pu-liga pu-aviso ${className ?? ''}`} aria-haspopup="dialog" onClick={() => hoja.current?.showModal()}>
        Aviso de privacidad
      </button>
      <Hoja hoja={hoja} titulo={id}>
        <h2 id={id}>Tus datos</h2>
        {avisoDe(aviso).map((p) => (
          <section key={p.titulo}>
            <h3>{p.titulo}</h3>
            <p>{p.texto}</p>
          </section>
        ))}
        <button type="button" className="pu-boton" onClick={() => hoja.current?.close()}>
          Cerrar
        </button>
      </Hoja>
    </>
  )
}
