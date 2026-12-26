import type { CobroCancelado, PagoEnPantalla } from '@morphiqpos/contracts'
import { Cancel01Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { METODOS, MOTIVOS_TICKET, type Metodo } from '~/data/caja'
import { mxn } from '~/data/restaurante'
import { momento } from '~/momentos'
import { cancelarCobro, devolverPago } from '~/site/datos/comandos/cobrar'
import type { CuentaViva } from '~/site/datos/estado'
import { conGerencia } from '~/site/gerencia'
import { laMesa } from '~/site/nombres'
import { personaActual, usePersona } from '~/site/persona'
import { sesion } from '~/site/sesion'
import { avisar } from '~/ui/aviso'

import { Boton } from '../controles'
import { Hoja } from '../hoja'
import { Motivos } from '../motivos'

// REGRESAR LO QUE YA SE COBRÓ, con el motor. Un solo pago, mientras a la cuenta le falte algo; o el cobro completo. El efectivo de esta caja se
// quita de un toque; lo demás lleva un porqué y el PIN de gerencia. Quién puede qué lo dice el servidor.

type Motivo = (typeof MOTIVOS_TICKET)[number]
const COMO: Readonly<Record<string, string>> = { efectivo: 'en efectivo', tarjeta: 'con tarjeta', transferencia: 'por transferencia' }
const enPesos = (c: number) => mxn(c / 100)
const todo = (p: Pick<PagoEnPantalla, 'montoCentavos' | 'propinaCentavos'>) => p.montoCentavos + p.propinaCentavos
const juntos = (xs: readonly string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}` : (xs[0] ?? ''))
const caja = () => sesion().turno?.folio

/** Un pago fuera de la cuenta. `motivo`: sin él, el efectivo de esta caja, que sale de un toque. */
export const regresarPago = (cuentaId: string, p: PagoEnPantalla, motivo?: string) => devolverPago({ cuentaId, pagoId: p.id, cajaId: caja(), motivo }, `${enPesos(todo(p))} ${COMO[p.metodo] ?? ''}`)

/** Lo que hay que hacer con el dinero, ya cancelado. */
function queFalta({ devuelto, enOtrasCajas, propinaYaEntregadaCentavos }: CobroCancelado) {
  return [
    devuelto.length > 0 && `Devuelve ${juntos(devuelto.map((d) => `${enPesos(todo(d))} ${COMO[d.metodo] ?? ''}`))}.`,
    enOtrasCajas.length > 0 && 'Lo demás se cobró en otra caja: se cancela desde ella.',
    propinaYaEntregadaCentavos > 0 && `${enPesos(propinaYaEntregadaCentavos)} de propina ya se le habían dado al equipo.`,
  ]
    .filter(Boolean)
    .join(' ')
}

/** Cancela todo lo cobrado de esa cuenta, con el PIN de gerencia. `false`: se cerró la hoja sin hacerlo. */
export async function cancelarElCobro({ cuentaId, dice, centavos, motivo }: { cuentaId: string; dice: string; centavos: number; motivo: string }): Promise<boolean> {
  let hecho: CobroCancelado | undefined
  const si = await conGerencia({ que: `Cancelar el cobro de ${dice}`, cifra: -centavos / 100, motivo }, personaActual()?.rol === 'duena', () => cancelarCobro({ cuentaId, motivo, cajaId: caja() }, dice, (r) => (hecho = r as CobroCancelado)))
  if (si) avisar({ titulo: `Se canceló el cobro de ${dice}`, detalle: hecho ? queFalta(hecho) || motivo : motivo, tono: 'alerta', icono: Cancel01Icon })
  return si
}

/** «Cancelar el cobro», en su hoja: por qué, y el PIN. */
export function HojaCancelarCobro({ abierta, alCerrar, alHacer, cuentaId, dice, centavos, texto }: { abierta: boolean; alCerrar: () => void; alHacer: () => void; cuentaId: string; dice: string; centavos: number; texto: string }) {
  const [motivo, setMotivo] = useState<Motivo | null>(null)
  const [va, setVa] = useState(false)
  const cancelar = async (boton: HTMLElement) => {
    if (!motivo || va) return
    setVa(true)
    try {
      if (!(await cancelarElCobro({ cuentaId, dice, centavos, motivo }))) return
      momento('cancelado', { desde: boton })
      alHacer()
    } finally {
      setVa(false)
    }
  }
  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      titulo="Cancelar el cobro"
      nota={`${enPesos(centavos)} de ${dice}`}
      pie={
        <>
          <Boton tono="secundario" onClick={alCerrar}>
            No cancelar
          </Boton>
          <Boton disabled={!motivo || va} onClick={(e) => void cancelar(e.currentTarget)}>
            Cancelar y devolver
          </Boton>
        </>
      }
    >
      <p className="text-[0.9375rem] text-pretty">{texto}</p>
      <Motivos className="mt-5" opciones={MOTIVOS_TICKET} valor={motivo} alElegir={setMotivo} />
    </Hoja>
  )
}

/** Lo que esta cuenta ya lleva pagado. Cada pago se puede regresar mientras falte algo por cobrar. */
export function HojaPagos({ abierta, alCerrar, mesa, viva }: { abierta: boolean; alCerrar: () => void; mesa: number; viva: CuentaViva }) {
  const [abierto, setAbierto] = useState<string | null>(null)
  const [motivo, setMotivo] = useState<Motivo | null>(null)
  const [va, setVa] = useState(false)
  const duena = usePersona()?.rol === 'duena'
  const { id: cuentaId, pagos } = viva.de
  const son = pagos.filter((p) => !p.devuelto && p.metodo !== 'anticipo')
  const regresar = async (p: PagoEnPantalla, boton: HTMLElement) => {
    if (va) return
    if (p.sePuedeQuitar === 'permiso' && abierto !== p.id) {
      setMotivo(null)
      return setAbierto(p.id)
    }
    if (p.sePuedeQuitar === 'permiso' && !motivo) return
    setVa(true)
    const cuanto = `${enPesos(todo(p))} ${COMO[p.metodo] ?? ''}`
    try {
      if (p.sePuedeQuitar === 'toque') await regresarPago(cuentaId, p)
      else if (!(await conGerencia({ que: `Regresar ${cuanto}, ${laMesa(mesa)}`, cifra: -todo(p) / 100, motivo: motivo! }, duena, () => regresarPago(cuentaId, p, motivo!)))) return
      momento('cancelado', { desde: boton })
      avisar({ titulo: `Se regresaron ${cuanto}`, detalle: p.metodo === 'tarjeta' ? 'La cuenta los vuelve a deber. En la terminal también hay que cancelarlo.' : 'La cuenta los vuelve a deber.', tono: 'alerta', icono: Cancel01Icon })
      setAbierto(null)
      if (son.length === 1) alCerrar()
    } finally {
      setVa(false)
    }
  }
  return (
    <Hoja abierta={abierta} alCerrar={alCerrar} titulo="Lo que ya pagaron" nota={`${enPesos(son.reduce((t, p) => t + todo(p), 0))} en ${laMesa(mesa)}`} pie={<Boton onClick={alCerrar}>Listo</Boton>}>
      <ul className="divide-y divide-raya">
        {son.map((p) => (
          <li key={p.id} className="py-3.5" data-pago={p.metodo}>
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[0.9375rem] font-medium tabular-nums">{enPesos(todo(p))}</p>
                <p className="a-etiqueta mt-0.5 tabular-nums">
                  {METODOS[p.metodo as Metodo]?.nombre ?? p.metodo}
                  {p.propinaCentavos > 0 && ` · propina ${enPesos(p.propinaCentavos)}`}
                  {p.cobro && ` · ${p.cobro}`}
                </p>
              </div>
              {p.sePuedeQuitar !== 'no' && abierto !== p.id && (
                <Boton tono="secundario" talla="chico" disabled={va} onClick={(e) => void regresar(p, e.currentTarget)}>
                  Regresar
                </Boton>
              )}
            </div>
            {abierto === p.id && (
              <div className="mt-3 grid gap-3">
                <Motivos opciones={MOTIVOS_TICKET} valor={motivo} alElegir={setMotivo} />
                <div className="flex flex-wrap gap-2">
                  <Boton tono="secundario" talla="chico" onClick={() => setAbierto(null)}>
                    No regresar
                  </Boton>
                  <Boton talla="chico" disabled={!motivo || va} onClick={(e) => void regresar(p, e.currentTarget)}>
                    Regresar {enPesos(todo(p))}
                  </Boton>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Hoja>
  )
}
