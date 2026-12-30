import { PrinterIcon } from '@hugeicons/core-free-icons'

import { cuadra } from '~/data/caja'
import { enDinero, mxn } from '~/data/restaurante'
import { cajaDe, useSesion } from '~/site/sesion'
import { cajasDelNegocio } from '~/site/cajas'
import { useCorteVivo } from '~/site/datos/corte-vivo'
import { traducirDia } from '~/site/datos/traducir-corte'
import { Boton } from '~/ui/controles'
import { Hoja as Impresa } from '~/ui/escpos'
import { msDeImpresion, trabajoNuevo, useImpresora } from '~/ui/impresora'
import { partesDelDia, renglonesDe, type CobroDelDia, type CorteDelDia } from '~/ui/papeles'
import { Tarjeta } from '~/ui/tarjeta'

type LoDelDia = Readonly<{
  /** Las que siguen abiertas. */
  faltan: readonly string[]
  venta: number
  /** Aparte de la venta, lo que ya se había pagado al reservar. */
  anticipo?: number
  tickets?: number
  cortes: readonly (CorteDelDia & Readonly<{ hora: string }>)[]
  /** Sólo con el motor: lo que cobró cada quien. */
  personas?: readonly CobroDelDia[]
}>

/** Lo que se firmó en esta página. */
function useDeAqui(fecha: string): LoDelDia {
  const s = useSesion()
  const abiertas = cajasDelNegocio().cajas.filter((c) => {
    const { turno } = cajaDe(s, c.id)
    return turno && !turno.dia
  })
  const cortes = (s.cortes ?? []).filter((c) => c.fecha === fecha)
  return {
    faltan: abiertas.map((c) => c.nombre),
    venta: Math.round(cortes.reduce((t, c) => t + c.venta * 100, 0)) / 100,
    // Lo que se debe ya viene sumado en el último corte de cada caja.
    cortes: cortes.map((c) => ({ ...c, debe: c === cortes.filter((x) => x.id === c.id).at(-1) ? c.porDar.reduce((t, p) => t + p.monto, 0) : 0 })),
  }
}

/** Con el motor lo suma el servidor, con las cajas de todos los aparatos. */
function useDelMotor(): LoDelDia | null {
  const { cerrada } = useCorteVivo()
  if (!cerrada?.dia) return null
  const dia = traducirDia(cerrada.dia)
  const debe = cerrada.caja.propinaPorEntregarCentavos / 100
  return { ...dia, cortes: dia.cajas.map((c, i) => ({ ...c, quien: '', tickets: 0, debe: i === 0 ? debe : 0 })) }
}
const useDia: (fecha: string) => LoDelDia | null = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? useDelMotor : useDeAqui

/** El día se cierra solo, con la última caja: dice cuáles faltan o, si ya no falta ninguna, lo suma y lo imprime. */
export function ElDia({ fecha }: { fecha: string }) {
  const impresora = useImpresora()
  const dia = useDia(fecha)
  if (!dia) return null
  const { faltan, cortes, venta, anticipo, tickets } = dia
  // Si cobró una sola persona, es lo mismo que ya dice arriba.
  const personas = dia.personas && dia.personas.length > 1 ? dia.personas : []
  if (faltan.length) return <p className="di-falta">El día se cierra cuando cierre {new Intl.ListFormat('es-MX').format(faltan)}.</p>
  // Con una sola caja, su corte ya es el del día.
  if (cortes.length < 2) return null
  const imprimir = () => {
    const partes = partesDelDia(cortes, fecha, tickets, anticipo, personas)
    impresora.imprimir(trabajoNuevo(msDeImpresion(renglonesDe(partes)), { papel: (o) => new Impresa(partes, o) }))
  }
  return (
    <Tarjeta i={2} hueco="mt-4" className="di p-6 text-left sm:p-7">
      <h2>
        Día cerrado <span>{mxn(venta)}</span>
      </h2>
      <ul>
        {cortes.map((c) => (
          <li key={c.folio}>
            <span>
              <strong>{c.caja}</strong>
              <small>
                {[c.hora, c.quien].filter(Boolean).join(' · ')}
              </small>
            </span>
            <span>{cuadra(c.diferencia) ? 'Cuadró' : `${c.diferencia < 0 ? 'Faltaron' : 'Sobraron'} ${enDinero(Math.abs(c.diferencia))}`}</span>
            <span className="tabular-nums">{mxn(c.venta)}</span>
          </li>
        ))}
      </ul>
      {personas.length > 0 && (
        <>
          <h3 className="a-etiqueta">Lo que cobró cada quien{!!anticipo && ', con los anticipos'}</h3>
          <ul>
            {personas.map((p, i) => (
              <li key={i}>
                <span>
                  <strong>{p.nombre}</strong>
                  <small>{p.cuentas === 1 ? '1 cuenta' : `${p.cuentas} cuentas`}</small>
                </span>
                <span>{p.propina !== 0 && `Propina ${enDinero(p.propina)}`}</span>
                <span className="tabular-nums">{mxn(p.venta)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {!!anticipo && <p className="a-etiqueta">Y {mxn(anticipo)} de anticipos, que ya habían pagado al reservar.</p>}
      <Boton tono="secundario" antes={PrinterIcon} cargando={impresora.fase === 'enviando' || impresora.fase === 'imprimiendo'} onClick={() => (impresora.fallo ? impresora.reintentar() : imprimir())}>
        {impresora.fallo ? 'Imprimir otra vez' : 'Imprimir el día'}
      </Boton>
    </Tarjeta>
  )
}
