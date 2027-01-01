import { useEffect, useId, useState } from 'react'

import { momento } from '~/momentos'
import { limpiaTelefono, sirveTelefono } from '~/publico/telefono'
import { cx } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { CAMPO } from '~/ui/entradas'
import { Hoja } from '~/ui/hoja'

import type { Atiende } from './atiende'

// QUIEN VIENE POR PRIMERA VEZ: su nombre y su teléfono, y se queda con su tarjeta en la mano. Es la misma persona en Clientes: no se
// captura dos veces.

type Props = {
  abierta: boolean
  alCerrar: () => void
  /** Lo que se había buscado: ya es su nombre, o su teléfono. */
  buscado: string
  alta: NonNullable<Atiende['alta']>
}
export function ClienteNuevo({ abierta, alCerrar, buscado, alta }: Props) {
  const id = useId()
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [no, setNo] = useState<string | null>(null)
  const [va, setVa] = useState(false)
  useEffect(() => {
    if (!abierta) return
    const numeros = /^[\d\s]+$/.test(buscado)
    setNombre(numeros ? '' : buscado.trim())
    setTelefono(numeros ? buscado.trim() : '')
    setNo(null)
  }, [abierta])
  const suyo = limpiaTelefono(telefono)
  const listo = nombre.trim().length > 1 && sirveTelefono(suyo)
  const guardar = async () => {
    if (!listo || va) return
    setVa(true)
    setNo(null)
    const r = await alta({ nombre: nombre.trim(), telefono: suyo })
    setVa(false)
    // Si ya estaba, se cierra: sale en la lista de atrás.
    if (r.no && !r.yaEsta) return setNo(r.no)
    if (!r.no) momento('agregar')
    alCerrar()
  }
  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      titulo="Su tarjeta"
      nota="Con su teléfono la encuentras la próxima vez."
      pie={
        <Boton disabled={!listo} cargando={va} onClick={() => void guardar()}>
          Hacer su tarjeta
        </Boton>
      }
    >
      <form
        className="grid gap-5"
        onSubmit={(ev) => {
          ev.preventDefault()
          void guardar()
        }}
      >
        <div>
          <label htmlFor={`${id}-n`} className="text-[0.9375rem] font-medium">
            Nombre
          </label>
          <input id={`${id}-n`} type="text" name="nombre" autoComplete="off" spellCheck={false} value={nombre} maxLength={40} onChange={(ev) => setNombre(ev.target.value)} placeholder="Como le dicen aquí" className={cx(CAMPO, 'mt-2')} />
        </div>
        <div>
          <label htmlFor={`${id}-t`} className="text-[0.9375rem] font-medium">
            Teléfono
          </label>
          <input id={`${id}-t`} type="tel" name="telefono" inputMode="tel" autoComplete="off" spellCheck={false} value={telefono} maxLength={20} onChange={(ev) => (setTelefono(ev.target.value), setNo(null))} placeholder="10 dígitos" aria-describedby={`${id}-ta`} className={cx(CAMPO, 'mt-2 tabular-nums')} />
          <p id={`${id}-ta`} className="a-etiqueta mt-1.5">
            {suyo.length > 0 && !sirveTelefono(suyo) ? 'Son 10 dígitos.' : 'Sólo se usa para encontrarlo.'}
          </p>
        </div>
        {/* Para guardar con la tecla «Ir» del teléfono. */}
        <button type="submit" hidden />
        {no && (
          <p role="alert" className="tj-error">
            {no}
          </p>
        )}
      </form>
    </Hoja>
  )
}
