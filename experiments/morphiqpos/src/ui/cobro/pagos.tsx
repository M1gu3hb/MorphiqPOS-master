import type { CobroCancelado, PagoEnPantalla, RenglonEnPantalla } from '@morphiqpos/contracts'
import { Cancel01Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import type { Billetes } from '~/data/billetes'
import { METODOS, MOTIVOS_TICKET, type Metodo } from '~/data/caja'
import { mxn } from '~/data/restaurante'
import { momento } from '~/momentos'
import { deRegreso, efectivoDe, loQueSeRegresa, type EnElCajon } from '~/site/datos/billetes-vivos'
import { cancelarCobro, devolverPago } from '~/site/datos/comandos/cobrar'
import type { CuentaViva } from '~/site/datos/estado'
import { NoSePudo } from '~/site/datos/gesto'
import type { SeVenden } from '~/site/datos/ventas-del-motor'
import { conGerencia } from '~/site/gerencia'
import { laMesa } from '~/site/nombres'
import { personaActual, usePersona } from '~/site/persona'
import { sesion } from '~/site/sesion'
import { avisar } from '~/ui/aviso'

import { Boton } from '../controles'
import { Hoja } from '../hoja'
import { Motivos } from '../motivos'
import { OtraVez, useOtraVez } from '../otra-vez'
import { ConQueRegresas, useRegreso } from './billetes-de-regreso'

// REGRESAR LO QUE YA SE COBRÓ, con el motor. Un solo pago, mientras a la cuenta le falte algo; o el cobro completo. El efectivo de esta caja se
// quita de un toque; lo demás lleva un porqué y el PIN de gerencia. Quién puede qué lo dice el servidor. Si se anotan billetes, también se
// regresan, y nunca detienen nada: si no suman, se regresa sin ellos.

type Motivo = (typeof MOTIVOS_TICKET)[number]
const COMO: Readonly<Record<string, string>> = { efectivo: 'en efectivo', tarjeta: 'con tarjeta', transferencia: 'por transferencia' }
const enPesos = (c: number) => mxn(c / 100)
const todo = (p: Pick<PagoEnPantalla, 'montoCentavos' | 'propinaCentavos'>) => p.montoCentavos + p.propinaCentavos
const juntos = (xs: readonly string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}` : (xs[0] ?? ''))
const caja = () => sesion().turno?.folio

/**
 * Al cancelar todo, de aquí sólo salen los que entraron en esta caja o en una que ya hizo su corte (vienen sin `caja`): lo de otra abierta se
 * cancela desde ella, y se dice antes. Si este aparato no tiene caja no se separan: el servidor dice cuál.
 */
export function losDeEstaCaja(pagos: readonly PagoEnPantalla[]) {
  const vivos = pagos.filter((p) => !p.devuelto)
  const salen = vivos.filter((p) => !p.caja || caja() === undefined || p.caja.id === caja())
  const otros = vivos.filter((p) => !salen.includes(p))
  const [sale, alla] = [salen, otros].map((son) => son.reduce((t, p) => t + todo(p), 0)) as [number, number]
  const cajas = [...new Set(otros.map((p) => p.caja!.nombre))]
  return { salen, sale, alla, aviso: otros.length > 0 && `${sale > 0 ? `De esta caja salen ${enPesos(sale)}. ` : ''}${enPesos(alla)} entraron en ${juntos(cajas)}: hasta regresarlos desde ${cajas.length > 1 ? 'ellas' : 'ella'}, la cuenta sigue cobrada.` }
}

/** Un pago fuera de la cuenta, de la caja donde entró; si ésa ya hizo su corte, de ésta. `motivo`: sin él, el efectivo de esta caja, que sale de un toque. `billetes`: de un toque, los mismos con que pagaron. */
export const regresarPago = (cuentaId: string, p: PagoEnPantalla, motivo?: string, billetes?: Billetes) =>
  devolverPago({ cuentaId, pagoId: p.id, cajaId: p.caja?.id ?? caja(), motivo, billetes: loQueSeRegresa(motivo ? billetes : deRegreso([p]), efectivoDe([p])) }, `${enPesos(todo(p))} ${COMO[p.metodo] ?? ''}`)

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

type PorCancelar = Readonly<{ cuentaId: string; dice: string; centavos: number; motivo: string; pagos: readonly PagoEnPantalla[]; seVenden: SeVenden; /** Con cuáles se regresa el efectivo. */ billetes?: Billetes }>
/** Cancela todo lo cobrado de esa cuenta, con el PIN de gerencia. `false`: se cerró la hoja sin hacerlo. */
export async function cancelarElCobro({ cuentaId, dice, centavos, motivo, pagos, seVenden, billetes }: PorCancelar): Promise<boolean> {
  let hecho: CobroCancelado | undefined
  let sinBilletes = false
  const { salen, alla } = losDeEstaCaja(pagos)
  const van = loQueSeRegresa(billetes, efectivoDe(salen))
  const cancelar = (con?: EnElCajon) => cancelarCobro({ cuentaId, motivo, cajaId: caja(), billetes: con, seVenden }, dice, (r) => (hecho = r as CobroCancelado))
  const si = await conGerencia({ que: `Cancelar el cobro de ${dice}`, cifra: -(centavos - alla) / 100, motivo }, personaActual()?.rol === 'duena', async () => {
    try {
      await cancelar(van)
    } catch (e) {
      // Mientras tanto la otra caja hizo su corte, y lo suyo ya sale de ésta: no suman. Se cancela sin ellos.
      if (!(van && e instanceof NoSePudo && e.regla === 'IMPORTE_INVALIDO')) throw e
      await cancelar()
      sinBilletes = true
    }
  })
  const detalle = `${(hecho && queFalta(hecho)) || motivo}${sinBilletes ? ' Los billetes no se anotaron.' : ''}`
  if (si) avisar({ titulo: `Se canceló el cobro de ${dice}`, detalle, tono: 'alerta', icono: Cancel01Icon })
  return si
}

/** «Cancelar el cobro», en su hoja: por qué, si lo que salió del almacén se puede volver a vender, y el PIN. */
export function HojaCancelarCobro({ abierta, alCerrar, alHacer, cuentaId, dice, centavos, pagos, renglones, texto }: { abierta: boolean; alCerrar: () => void; alHacer: () => void; cuentaId: string; dice: string; centavos: number; pagos: readonly PagoEnPantalla[]; renglones: readonly RenglonEnPantalla[]; texto: string }) {
  const [motivo, setMotivo] = useState<Motivo | null>(null)
  const { salen, aviso } = losDeEstaCaja(pagos)
  const regreso = useRegreso(salen)
  const { preguntas, alContestar, falta, seVenden } = useOtraVez(renglones)
  const [va, setVa] = useState(false)
  const cancelar = async (boton: HTMLElement) => {
    if (!motivo || falta || va) return
    setVa(true)
    try {
      if (!(await cancelarElCobro({ cuentaId, dice, centavos, motivo, pagos, seVenden, billetes: regreso?.billetes }))) return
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
          <Boton disabled={!motivo || falta || va} onClick={(e) => void cancelar(e.currentTarget)}>
            Cancelar y devolver
          </Boton>
        </>
      }
    >
      <p className="text-[0.9375rem] text-pretty">{aviso ? `${aviso}${salen.some((p) => p.metodo === 'tarjeta') ? ' Lo de tarjeta, cancélalo también en la terminal.' : ''}` : texto}</p>
      <OtraVez className="mt-5 text-left" preguntas={preguntas} alContestar={alContestar} />
      <Motivos className="mt-5" opciones={MOTIVOS_TICKET} valor={motivo} alElegir={setMotivo} />
      {regreso && <ConQueRegresas r={regreso} />}
    </Hoja>
  )
}

/** Lo que pide regresar uno que no sale de un toque: por qué y, si se anotan, con qué billetes. */
function PorQueSeRegresa({ p, va, alDejar, alRegresar }: { p: PagoEnPantalla; va: boolean; alDejar: () => void; alRegresar: (boton: HTMLElement, motivo: Motivo, billetes?: Billetes) => void }) {
  const [motivo, setMotivo] = useState<Motivo | null>(null)
  const regreso = useRegreso([p])
  return (
    <div className="mt-3 grid gap-3">
      <Motivos opciones={MOTIVOS_TICKET} valor={motivo} alElegir={setMotivo} />
      {regreso && <ConQueRegresas r={regreso} />}
      <div className="flex flex-wrap gap-2">
        <Boton tono="secundario" talla="chico" onClick={alDejar}>
          No regresar
        </Boton>
        <Boton talla="chico" disabled={!motivo || va} onClick={(e) => motivo && alRegresar(e.currentTarget, motivo, regreso?.billetes)}>
          Regresar {enPesos(todo(p))}
        </Boton>
      </div>
    </div>
  )
}

/** Lo que esta cuenta ya lleva pagado. Cada pago se puede regresar mientras falte algo por cobrar. `donde`: de qué cuenta, si no es la mesa que se está cobrando. */
export function HojaPagos({ abierta, alCerrar, mesa = 0, donde = laMesa(mesa), viva }: { abierta: boolean; alCerrar: () => void; mesa?: number; donde?: string; viva: Pick<CuentaViva, 'de'> }) {
  const [abierto, setAbierto] = useState<string | null>(null)
  const [va, setVa] = useState(false)
  const duena = usePersona()?.rol === 'duena'
  const { id: cuentaId, pagos } = viva.de
  const son = pagos.filter((p) => !p.devuelto && p.metodo !== 'anticipo')
  /** Si no entró en la de aquí, en cuál: de ella sale. */
  const enOtra = (p: PagoEnPantalla) => p.caja && p.caja.id !== caja() && (caja() !== undefined || son.some((x) => x.caja?.id !== p.caja!.id)) && p.caja.nombre
  const regresar = async (p: PagoEnPantalla, boton: HTMLElement, motivo?: Motivo, billetes?: Billetes) => {
    if (va) return
    if (p.sePuedeQuitar === 'permiso' && !motivo) return setAbierto(p.id)
    setVa(true)
    const cuanto = `${enPesos(todo(p))} ${COMO[p.metodo] ?? ''}`
    try {
      if (p.sePuedeQuitar === 'toque') await regresarPago(cuentaId, p)
      else if (!(await conGerencia({ que: `Regresar ${cuanto}, ${donde}`, cifra: -todo(p) / 100, motivo: motivo! }, duena, () => regresarPago(cuentaId, p, motivo!, billetes)))) return
      momento('cancelado', { desde: boton })
      avisar({ titulo: `Se regresaron ${cuanto}`, detalle: p.metodo === 'tarjeta' ? 'La cuenta los vuelve a deber. En la terminal también hay que cancelarlo.' : 'La cuenta los vuelve a deber.', tono: 'alerta', icono: Cancel01Icon })
      setAbierto(null)
      if (son.length === 1) alCerrar()
    } finally {
      setVa(false)
    }
  }
  return (
    <Hoja abierta={abierta} alCerrar={alCerrar} titulo="Lo que ya pagaron" nota={`${enPesos(son.reduce((t, p) => t + todo(p), 0))} en ${donde}`} pie={<Boton onClick={alCerrar}>Listo</Boton>}>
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
                  {enOtra(p) && ` · entró en ${enOtra(p)}`}
                </p>
              </div>
              {p.sePuedeQuitar !== 'no' && abierto !== p.id && (
                <Boton tono="secundario" talla="chico" disabled={va} onClick={(e) => void regresar(p, e.currentTarget)}>
                  Regresar
                </Boton>
              )}
            </div>
            {abierto === p.id && <PorQueSeRegresa p={p} va={va} alDejar={() => setAbierto(null)} alRegresar={(boton, motivo, billetes) => void regresar(p, boton, motivo, billetes)} />}
          </li>
        ))}
      </ul>
    </Hoja>
  )
}
