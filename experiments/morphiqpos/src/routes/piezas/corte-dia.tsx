import { PrinterIcon } from '@hugeicons/core-free-icons'

import { cuadra } from '~/data/caja'
import { enDinero, mxn } from '~/data/restaurante'
import { cajaDe, useSesion } from '~/site/sesion'
import { cajasDelNegocio } from '~/site/cajas'
import { Boton } from '~/ui/controles'
import { Hoja as Impresa } from '~/ui/escpos'
import { msDeImpresion, trabajoNuevo, useImpresora } from '~/ui/impresora'
import { partesDelDia, renglonesDe } from '~/ui/papeles'
import { Tarjeta } from '~/ui/tarjeta'

/** El día se cierra solo, con la última caja: dice cuáles faltan o, si ya no falta ninguna, lo suma y lo imprime. */
export function ElDia({ fecha }: { fecha: string }) {
  const s = useSesion()
  const impresora = useImpresora()
  const abiertas = cajasDelNegocio().cajas.filter((c) => {
    const { turno } = cajaDe(s, c.id)
    return turno && !turno.dia
  })
  const cortes = (s.cortes ?? []).filter((c) => c.fecha === fecha)
  if (abiertas.length) return <p className="di-falta">El día se cierra cuando cierre {new Intl.ListFormat('es-MX').format(abiertas.map((c) => c.nombre))}.</p>
  // Con una sola caja, su corte ya es el del día.
  if (cortes.length < 2) return null
  const venta = Math.round(cortes.reduce((t, c) => t + c.venta * 100, 0)) / 100
  const imprimir = () => {
    // Lo que se debe ya viene sumado en el último corte de cada caja.
    const partes = partesDelDia(cortes.map((c) => ({ ...c, debe: c === cortes.filter((x) => x.id === c.id).at(-1) ? c.porDar.reduce((t, p) => t + p.monto, 0) : 0 })), fecha)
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
                {c.hora} · {c.quien}
              </small>
            </span>
            <span>{cuadra(c.diferencia) ? 'Cuadró' : `${c.diferencia < 0 ? 'Faltaron' : 'Sobraron'} ${enDinero(Math.abs(c.diferencia))}`}</span>
            <span className="tabular-nums">{mxn(c.venta)}</span>
          </li>
        ))}
      </ul>
      <Boton tono="secundario" antes={PrinterIcon} cargando={impresora.fase === 'enviando' || impresora.fase === 'imprimiendo'} onClick={() => (impresora.fallo ? impresora.reintentar() : imprimir())}>
        {impresora.fallo ? 'Imprimir otra vez' : 'Imprimir el día'}
      </Boton>
    </Tarjeta>
  )
}
