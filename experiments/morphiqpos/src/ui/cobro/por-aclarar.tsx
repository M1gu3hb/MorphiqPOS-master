import { mxn } from '~/data/restaurante'
import { laMesa } from '~/site/nombres'
import type { NoPaso, PorAclarar } from '~/site/sesion'

const lugar = (x: { mesa: number; lugar?: string }) => x.lugar ?? laMesa(x.mesa)

/** En Corte, lo que falta aclarar de la terminal: lo que el banco aprobó y no es de ninguna venta, y los cobros que alguien dijo que no pasaron. */
export function PorAclararDeLaTerminal({ aprobados, dichos }: { aprobados: readonly PorAclarar[]; dichos: readonly NoPaso[] }) {
  return (
    <>
      {aprobados.map((x, i) => (
        <p key={i} className="a-etiqueta mb-4 text-center text-pretty text-alerta">
          Por aclarar: {mxn(x.monto)} con tarjeta en {lugar(x)}, {x.hora}. {x.dijo ? `El banco lo aprobó tarde; ${x.dijo.quien} dijo a las ${x.dijo.hora} que no pasó.` : 'El banco lo aprobó y su cuenta ya no estaba.'} No va en la venta.
        </p>
      ))}
      {dichos.map((x) => (
        <p key={x.id} className="a-etiqueta mb-4 text-center text-pretty">
          {mxn(x.monto)} con tarjeta en {lugar(x)}: la terminal no contestó y {x.quien} dijo a las {x.hora} que no pasó.
        </p>
      ))}
    </>
  )
}
/** Lo mismo, para el papel del corte. */
export const enElPapel = (x: PorAclarar | NoPaso) => ({
  concepto: [x.lugar ?? `Mesa ${x.mesa}`, 'quien' in x ? `${x.quien} ${x.hora}` : x.dijo && `${x.dijo.quien} dijo que no`].filter(Boolean).join(', '),
  monto: x.monto,
})
