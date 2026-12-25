import { useEffect, useId, useRef, type ReactNode } from 'react'

import { CampoCodigo, CampoTelefono } from './campos'
import { dice } from './pasos'
import { comoSeDice } from './telefono'
import { useComprobar, useFaltan, type AjustesDeComprobar } from './usa-comprobar'

export { CampoCodigo, CampoTelefono } from './campos'
export { useComprobar, useFaltan } from './usa-comprobar'

/** Lo que falta para pedir otro código, y el código de ejemplo cuando es la demostración. */
export function PedirOtro({ c }: { c: ReturnType<typeof useComprobar> }) {
  const faltan = useFaltan(c.envio?.otroEn ?? null)
  const ejemplo = c.envio?.ejemplo
  return (
    <div className="pu-otro">
      {ejemplo && c.paso === 'codigo' && !c.codigo && (
        <button type="button" className="pu-liga" onClick={() => c.escribeCodigo(ejemplo)}>
          Demostración: usar {ejemplo.slice(0, 3)} {ejemplo.slice(3)}
        </button>
      )}
      <button type="button" className="pu-liga" disabled={faltan > 0 || c.ocupado || c.paso === 'listo'} onClick={() => void c.pide()}>
        {faltan > 0 ? `Pedir otro en ${faltan} s` : 'Pedir otro código'}
      </button>
    </div>
  )
}

/**
 * El teléfono comprobado, armado: el campo, las seis casillas en el mismo lugar y un solo botón. `children` va entre el campo y
 * el botón (el aviso de privacidad, por ejemplo) y `arriba`, antes del campo (el nombre, si se pide de una vez); los dos se ven sólo
 * antes de pedir el código.
 */
export function Comprobar({ boton = 'Mandar código', arriba, children, ...ajustes }: AjustesDeComprobar & { boton?: string; arriba?: ReactNode; children?: ReactNode }) {
  const c = useComprobar(ajustes)
  const mal = useId()
  const codigo = useRef<HTMLInputElement>(null)
  const telefono = useRef<HTMLInputElement>(null)
  const antes = useRef(c.paso)
  useEffect(() => {
    if (antes.current === c.paso) return
    if (c.paso === 'codigo') codigo.current?.focus()
    if (c.paso === 'telefono') telefono.current?.focus()
    antes.current = c.paso
  }, [c.paso])
  const enCodigo = c.paso !== 'telefono'
  return (
    <form
      className="pu"
      data-paso={c.paso}
      aria-busy={c.ocupado || undefined}
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void (enCodigo ? c.comprueba() : c.pide())
      }}
    >
      {!enCodigo && arriba}
      {enCodigo ? (
        <CampoCodigo campo={codigo} valor={c.codigo} alCambiar={c.escribeCodigo} mal={!!c.mal} descrito={mal} ocupado={c.ocupado} listo={c.paso === 'listo'} etiqueta={`El código que llegó al ${comoSeDice(c.telefono)}`} />
      ) : (
        <CampoTelefono campo={telefono} valor={c.telefono} alCambiar={c.escribeTelefono} mal={!!c.mal} descrito={mal} ocupado={c.ocupado} />
      )}
      <p id={mal} role="alert" className="pu-mal">
        {c.mal && dice(c.mal)}
      </p>
      {enCodigo ? (
        <div className="pu-pie">
          <button type="button" className="pu-liga" disabled={c.ocupado || c.paso === 'listo'} onClick={c.cambiarTelefono}>
            Cambiar teléfono
          </button>
          <PedirOtro c={c} />
        </div>
      ) : (
        <>
          {children}
          <button type="submit" className="pu-boton" aria-disabled={!c.puedePedir || undefined}>
            <span key={String(c.ocupado)}>{c.ocupado ? 'Mandando' : boton}</span>
          </button>
        </>
      )}
    </form>
  )
}
