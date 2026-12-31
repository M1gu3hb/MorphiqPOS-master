import { Edit02Icon } from '@hugeicons/core-free-icons'
import { useState, type FormEvent } from 'react'

import { METODOS, type Metodo } from '~/data/caja'
import { mxn } from '~/data/restaurante'
import type { Venta } from '~/data/tickets'
import { Continuo } from '~/ui/continuo'
import { Boton, Segmentado } from '~/ui/controles'
import { CAMPO } from '~/ui/entradas'
import { Desplegable, DesplegableBoton, DesplegableCaja, DesplegableTitulo } from '~/ui/menus'
import { AUnToque } from '~/ui/motivos'

import { useCorregir, type Hecho } from './tickets-estado'

const FORMAS = (['efectivo', 'tarjeta', 'transferencia'] as const).map((value) => ({ value, label: METODOS[value].nombre }))
/** Lo escrito, al centavo. `null`: no es una propina. */
function leerPropina(texto: string) {
  const n = Number(texto.replace(/[$,\s]/g, '') || 0)
  return Number.isFinite(n) && n >= 0 && n < 1_000_000 ? Math.round(n * 100) / 100 : null
}

/** Se anotó en efectivo y fue con tarjeta, o la propina quedó mal: se corrige aquí, sin cancelar la venta ni cobrarla otra vez. */
export function CorregirPago({ v, alTerminar }: { v: Venta; alTerminar: (h: Hecho | null) => void }) {
  const c = useCorregir(v, alTerminar)
  const [abierto, setAbierto] = useState(false)
  /** La propina a medio escribir: no se guarda hasta decirlo, y al salir se olvida. */
  const [escrita, setEscrita] = useState<string | null>(null)
  if (c === null) return null
  if (typeof c === 'string') return <p className="ve-dice">{c}</p>
  const { pago, minima, corregir, entre } = c
  const abrir = (si: boolean) => {
    setEscrita(null)
    // Con varios, cada vez se dice cuál: tocar la forma ya lo corrige.
    if (si) entre?.escoger(null)
    setAbierto(si)
  }
  const suya = pago?.propina ?? 0
  const propina = escrita === null ? suya : leerPropina(escrita)
  const baja = propina !== null && propina < minima
  const vale = propina !== null && !baja
  const guardar = (metodo = pago?.metodo) => {
    if (!vale || !metodo) return
    // Primero se quita la caja: la hoja del PIN no puede quedar debajo.
    abrir(false)
    void corregir({ metodo, propina })
  }
  const elPago = pago && (
    <>
      <Segmentado etiqueta="Cómo pagó" talla="md" opciones={FORMAS} valor={pago.metodo} alCambiar={guardar} />
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          guardar()
        }}
      >
        <label>
          Propina
          <input className={CAMPO} inputMode="decimal" autoComplete="off" value={escrita ?? (suya ? suya.toFixed(2) : '')} placeholder="0" aria-invalid={!vale || undefined} onChange={(e) => setEscrita(e.currentTarget.value)} />
        </label>
        {!vale && (
          <p className="ve-no" role="status">
            {baja ? `Ya se entregaron ${mxn(minima)}. Para bajarla, primero deshaz esa entrega en Corte.` : 'Escribe sólo la cantidad.'}
          </p>
        )}
        <Boton talla="chico" disabled={!vale || propina === suya} onClick={() => guardar()}>
          Guardar la propina
        </Boton>
      </form>
    </>
  )
  return (
    <Desplegable open={abierto} onOpenChange={abrir}>
      <DesplegableBoton icono={Edit02Icon}>Corregir el pago</DesplegableBoton>
      <DesplegableCaja sobre="edge" align="start" className="ve-corregir">
        <DesplegableTitulo>{entre ? 'Cuál pago se corrige' : 'Cómo pagó'}</DesplegableTitulo>
        {entre ? (
          <>
            <AUnToque
              etiqueta="Cuál pago se corrige"
              opciones={entre.opciones}
              valor={entre.valor}
              alElegir={(cual) => {
                setEscrita(null)
                entre.escoger(cual)
              }}
            />
            <Continuo>
              {elPago && (
                <div key="pago" className="ve-corregir-pago">
                  {elPago}
                </div>
              )}
            </Continuo>
          </>
        ) : (
          elPago
        )}
      </DesplegableCaja>
    </Desplegable>
  )
}
