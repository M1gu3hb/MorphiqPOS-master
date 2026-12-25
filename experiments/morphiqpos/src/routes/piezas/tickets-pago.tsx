import { Edit02Icon } from '@hugeicons/core-free-icons'
import { useState, type FormEvent } from 'react'

import { METODOS, type Metodo } from '~/data/caja'
import { mxn } from '~/data/restaurante'
import type { Venta } from '~/data/tickets'
import { useSesion } from '~/site/sesion'
import { turnoCerrado } from '~/site/tickets'
import { Boton, Segmentado } from '~/ui/controles'
import { CAMPO } from '~/ui/entradas'
import { Desplegable, DesplegableBoton, DesplegableCaja, DesplegableTitulo } from '~/ui/menus'

import { useCorregir, type Hecho } from './tickets-estado'

const FORMAS = (['efectivo', 'tarjeta', 'transferencia'] as const).map((value) => ({ value, label: METODOS[value].nombre }))
/** Lo escrito, al centavo. `null`: no es una propina. */
function leerPropina(texto: string) {
  const n = Number(texto.replace(/[$,\s]/g, '') || 0)
  return Number.isFinite(n) && n >= 0 && n < 1_000_000 ? Math.round(n * 100) / 100 : null
}

/** Se anotó en efectivo y fue con tarjeta, o la propina quedó mal: se corrige aquí, sin cancelar la venta ni cobrarla otra vez. */
export function CorregirPago({ v, alTerminar }: { v: Venta; alTerminar: (h: Hecho) => void }) {
  const s = useSesion()
  const c = useCorregir(v, alTerminar)
  const [abierto, setAbierto] = useState(false)
  /** La propina a medio escribir: no se guarda hasta decirlo, y al salir se olvida. */
  const [escrita, setEscrita] = useState<string | null>(null)
  if (!c) return turnoCerrado(v, s) ? <p className="ve-dice">Su turno ya hizo el corte: el pago ya no se cambia aquí.</p> : null
  const { pago, minima, corregir } = c
  const abrir = (si: boolean) => {
    setEscrita(null)
    setAbierto(si)
  }
  const propina = escrita === null ? pago.propina : leerPropina(escrita)
  const baja = propina !== null && propina < minima
  const vale = propina !== null && !baja
  const guardar = (metodo: Metodo = pago.metodo) => {
    if (!vale) return
    // Primero se quita la caja: la hoja del PIN no puede quedar debajo.
    abrir(false)
    void corregir({ metodo, propina })
  }
  return (
    <Desplegable open={abierto} onOpenChange={abrir}>
      <DesplegableBoton icono={Edit02Icon}>Corregir el pago</DesplegableBoton>
      <DesplegableCaja sobre="edge" align="start" className="ve-corregir">
        <DesplegableTitulo>Cómo pagó</DesplegableTitulo>
        <Segmentado etiqueta="Cómo pagó" talla="md" opciones={FORMAS} valor={pago.metodo} alCambiar={guardar} />
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            guardar()
          }}
        >
          <label>
            Propina
            <input className={CAMPO} inputMode="decimal" autoComplete="off" value={escrita ?? (pago.propina ? pago.propina.toFixed(2) : '')} placeholder="0" aria-invalid={!vale || undefined} onChange={(e) => setEscrita(e.currentTarget.value)} />
          </label>
          {!vale && (
            <p className="ve-no" role="status">
              {baja ? `Ya se entregaron ${mxn(minima)}. Para bajarla, primero deshaz esa entrega en Corte.` : 'Escribe sólo la cantidad.'}
            </p>
          )}
          <Boton talla="chico" disabled={!vale || propina === pago.propina} onClick={() => guardar()}>
            Guardar la propina
          </Boton>
        </form>
      </DesplegableCaja>
    </Desplegable>
  )
}
