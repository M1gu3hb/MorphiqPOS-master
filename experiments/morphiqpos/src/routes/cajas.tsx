import { ArrowLeft01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useState } from 'react'

import { inicialesDe } from '~/data/cajas'
import type { Cajon, Escena } from '~/maqueta/cajones-pintado'
import { ajustesDelMotor } from '~/site/cajas'
import { REGRESO } from '~/site/configuracion'
import { MOTOR } from '~/site/datos/encendido'
import type { CajaViva } from '~/site/reglas-caja'
import { usePrefs } from '~/site/prefs'
import { Enlace } from '~/site/router'
import { Ico } from '~/ui/base'
import { Boton, Segmentado } from '~/ui/controles'
import { Mostrador } from '~/ui/mostrador'
import { Suelta } from '~/ui/tarjeta'

import { Cifra, TecladoDeCantidad, useTeclasDeCantidad } from './piezas/cajas-cifra'
import { enPesos, useEstado, type Estado, type Parte } from './piezas/cajas-estado'
import { Lista } from './piezas/cajas-lista'
import { LasReglas } from './piezas/cajas-reglas'

// CAJAS (P05, aprobada el 22-12-2026). La misma forma que «Abrir caja»: una sola respuesta enorme y, junto, el mostrador que
// la enseña. De entrada, sólo con cuánto abren y cuáles son; lo de retiros y corte se toca una vez y vive en su vista. Todo
// se guarda solo. Un solo botón negro: «Añadir caja».

const DEMAS: readonly { value: Parte; label: string }[] = [
  { value: 'retiros', label: 'Retiros' },
  { value: 'corte', label: 'Corte' },
]
const cajonDe = ({ id, nombre, color, turno }: CajaViva): Cajon => ({ id, nombre, color, ...(turno && { llave: inicialesDe(turno.quien) }) })

/** Lo mismo que dice la respuesta, en el mostrador: el cajón con ese dinero, el candado sobre los billetes o los dos tarros. */
function useEscena({ cajas, montoCentavos, reglas, parte, suya, pesos, escrita, nombre }: Estado): Escena {
  const cantidad = escrita ? Number(escrita.texto || 0) : pesos
  return useMemo(() => {
    const primera = suya ?? cajas[0]!
    const { llave: _, ...sinLlave } = cajonDe(primera)
    if (parte === 'corte') return { aqui: sinLlave, pila: [], cocina: reglas.cocina }
    if (parte === 'retiros') return { aqui: sinLlave, ...(cantidad > 0 && { fondo: enPesos(montoCentavos) }), pila: [], retiro: cantidad }
    return { aqui: cajonDe({ ...primera, nombre: nombre?.trim() || primera.nombre }), fondo: cantidad, pila: cajas.filter((c) => c.id !== primera.id).map(cajonDe) }
  }, [cajas, montoCentavos, reglas.cocina, parte, suya, cantidad, nombre])
}

/** Con el motor: hasta que lleguen no hay qué cambiar. */
function AlLlegar() {
  const [llego, setLlego] = useState(false)
  const [porque, setPorque] = useState<string | null>(null)
  const [vez, setVez] = useState(0)
  useEffect(() => ajustesDelMotor()?.ver(() => setLlego(true), setPorque), [vez])
  if (llego) return <LasCajas />
  return (
    <div className="ac cj" data-parte="abrir">
      <Suelta i={0} className="cj-cabeza">
        <Enlace a={REGRESO[0]} className="a-etiqueta cf-regreso">
          <Ico icon={ArrowLeft01Icon} size={17} />
          {REGRESO[1]}
        </Enlace>
        <h1 tabIndex={-1}>Cajas</h1>
      </Suelta>
      <Suelta i={1} className="ac-dice">
        <p className="ac-antes" role="status" aria-busy={porque === null}>
          {porque === null ? 'Trayendo las cajas' : porque || 'No se pudieron ver las cajas.'}
        </p>
        {porque !== null && (
          <div className="ac-pie">
            <Boton
              onClick={() => {
                setPorque(null)
                setVez((v) => v + 1)
              }}
            >
              Reintentar
            </Boton>
          </div>
        )}
      </Suelta>
    </div>
  )
}

export default function Cajas() {
  return MOTOR ? <AlLlegar /> : <LasCajas />
}

function LasCajas() {
  const e = useEstado()
  const { parte, escrita, sola, al } = e
  const { version } = usePrefs()
  const escena = useEscena(e)
  useTeclasDeCantidad(e)
  const alTocar = (id: string) => {
    if (parte === 'abrir' && !sola) al.elegir(id)
  }
  return (
    <div className="ac cj" data-parte={parte} data-teclado={escrita ? '' : undefined} data-ligera={version === 'ligera' ? '' : undefined}>
      <figure className="ac-mostrador">
        <Mostrador escena={escena} alTocar={alTocar} />
      </figure>
      <Suelta i={0} className="cj-cabeza">
        {parte === 'abrir' ? (
          <Enlace a={REGRESO[0]} className="a-etiqueta cf-regreso">
            <Ico icon={ArrowLeft01Icon} size={17} />
            {REGRESO[1]}
          </Enlace>
        ) : (
          <button type="button" className="a-etiqueta cf-regreso" onClick={() => al.ir('abrir')}>
            <Ico icon={ArrowLeft01Icon} size={17} />
            Cajas
          </button>
        )}
        <h1 tabIndex={-1}>{parte === 'abrir' ? 'Cajas' : 'Retiros y corte'}</h1>
        {parte !== 'abrir' && <Segmentado etiqueta="Qué se cambia" talla="md" opciones={DEMAS} valor={parte} alCambiar={al.ir} />}
      </Suelta>
      <Cifra e={e} />
      {escrita ? <TecladoDeCantidad e={e} /> : parte === 'abrir' ? <Lista e={e} /> : <LasReglas e={e} />}
      <p role="status" className="sr-only">
        {e.dicho}
      </p>
    </div>
  )
}
